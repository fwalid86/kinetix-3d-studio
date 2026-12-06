import JSZip from 'jszip';
import * as THREE from 'three';
import {
  AudioClip,
  DEFAULT_EFFECTS_CONFIG,
  DEFAULT_SUBTITLE_CONFIG,
  LIGHTING_PRESETS,
} from '../types/studio';
import { importThreeAssetFromFile } from './assetLoaders';
import { DEFAULT_MATERIAL_CONFIG } from './realisticModels';
import {
  KinetixProjectData,
  SerializedMeshPart,
  SerializedProjectNode,
  parseProjectJsonText,
} from './projectStorage';

const MODEL_EXTENSIONS = new Set(['glb', 'gltf', 'obj', 'fbx', 'stl', 'ply', 'svg']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'webm', 'aac']);

function serializeLoadedModelToParts(root: THREE.Object3D): SerializedMeshPart[] {
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isHelperMesh || !mesh.geometry) return;
    if (!mesh.geometry.attributes.position) return;
    meshes.push(mesh);
  });

  if (meshes.length === 0) return [];

  const parts: SerializedMeshPart[] = [];
  const bakeIntoGeometry = meshes.length === 1;

  for (const mesh of meshes) {
    const geom = mesh.geometry.clone();
    if (bakeIntoGeometry) {
      geom.applyMatrix4(mesh.matrixWorld);
    }

    const pos = geom.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) continue;
    const uv = geom.attributes.uv as THREE.BufferAttribute | undefined;
    const idx = geom.index;
    const matRaw = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = matRaw as THREE.MeshStandardMaterial | undefined;

    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1, 1, 1);
    const e = new THREE.Euler();
    if (!bakeIntoGeometry) {
      mesh.matrixWorld.decompose(p, q, s);
      e.setFromQuaternion(q);
    }

    parts.push({
      positions: Array.from(pos.array as ArrayLike<number>, (v) => Number(v.toFixed(4))),
      indices: idx ? Array.from(idx.array as ArrayLike<number>) : undefined,
      uvs: uv ? Array.from(uv.array as ArrayLike<number>, (v) => Number(v.toFixed(4))) : undefined,
      position: bakeIntoGeometry ? [0, 0, 0] : [p.x, p.y, p.z],
      rotation: bakeIntoGeometry ? [0, 0, 0] : [e.x, e.y, e.z],
      scale: bakeIntoGeometry ? [1, 1, 1] : [s.x, s.y, s.z],
      color: mat?.color ? `#${mat.color.getHexString()}` : '#cbd5e1',
      roughness: typeof mat?.roughness === 'number' ? mat.roughness : 0.35,
      metalness: typeof mat?.metalness === 'number' ? mat.metalness : 0.15,
      emissive: mat?.emissive ? `#${mat.emissive.getHexString()}` : undefined,
      emissiveIntensity: typeof mat?.emissiveIntensity === 'number' ? mat.emissiveIntensity : undefined,
      doubleSided: mat?.side === THREE.DoubleSide,
    });
    geom.dispose();
  }

  return parts;
}

export interface ZipImportResult {
  project: KinetixProjectData;
  importedAssetsCount: number;
  importedAudioCount: number;
}

function normalizeZipPath(raw: string): string {
  return raw
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .trim();
}

function getExtension(path: string): string {
  const clean = path.split('?')[0].split('#')[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

function getBasename(path: string): string {
  const parts = normalizeZipPath(path).split('/');
  return parts[parts.length - 1] || path;
}

function isIgnoredZipEntry(name: string, dir: boolean): boolean {
  if (dir) return true;
  const norm = normalizeZipPath(name);
  if (!norm) return true;
  if (norm.startsWith('__MACOSX/') || norm.includes('/__MACOSX/')) return true;
  if (getBasename(norm).startsWith('._')) return true;
  return false;
}

function findZipEntry(
  entries: Map<string, JSZip.JSZipObject>,
  requestedPath: string,
  rootPrefix = ''
): JSZip.JSZipObject | null {
  const norm = normalizeZipPath(requestedPath);
  if (!norm) return null;

  const candidates = [
    norm,
    rootPrefix ? `${rootPrefix}${norm}` : '',
    `assets/${norm}`,
    rootPrefix ? `${rootPrefix}assets/${norm}` : '',
  ].filter(Boolean);

  for (const cand of candidates) {
    const exact = entries.get(cand);
    if (exact) return exact;
  }

  const lowerCandidates = candidates.map((c) => c.toLowerCase());
  for (const [key, val] of entries.entries()) {
    if (lowerCandidates.includes(key.toLowerCase())) {
      return val;
    }
  }

  const targetBase = getBasename(norm).toLowerCase();
  for (const [key, val] of entries.entries()) {
    if (getBasename(key).toLowerCase() === targetBase) {
      return val;
    }
  }

  return null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function audioMimeFromExt(ext: string): string {
  switch (ext) {
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
    case 'm4a':
      return 'audio/mp4';
    case 'aac':
      return 'audio/aac';
    case 'webm':
      return 'audio/webm';
    default:
      return 'audio/mpeg';
  }
}

async function decodeAudioDuration(buffer: ArrayBuffer, fallback = 5): Promise<number> {
  if (typeof window === 'undefined') return fallback;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return fallback;
  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    if (Number.isFinite(decoded.duration) && decoded.duration > 0.05) {
      return Number(decoded.duration.toFixed(2));
    }
    return fallback;
  } catch {
    return fallback;
  } finally {
    if (ctx) {
      ctx.close().catch(() => undefined);
    }
  }
}

function getNodeAssetRefPath(node: SerializedProjectNode): string | null {
  const { meta } = node;
  if (typeof meta.assetPath === 'string' && meta.assetPath.trim()) {
    return meta.assetPath.trim();
  }
  const ak = typeof meta.assetKey === 'string' ? meta.assetKey.trim() : '';
  if (ak && MODEL_EXTENSIONS.has(getExtension(ak))) {
    return ak;
  }
  return null;
}

async function resolveNodesAssetsFromZip(
  nodes: SerializedProjectNode[],
  entries: Map<string, JSZip.JSZipObject>,
  rootPrefix: string,
  cache: Map<string, { parts: SerializedMeshPart[]; clips: string[] }>
): Promise<{ nodes: SerializedProjectNode[]; count: number }> {
  let importedCount = 0;
  const resolvedNodes: SerializedProjectNode[] = [];

  for (const item of nodes) {
    const refPath = getNodeAssetRefPath(item);
    if (!refPath || (item.serializedParts && item.serializedParts.length > 0)) {
      resolvedNodes.push(item);
      continue;
    }

    const entry = findZipEntry(entries, refPath, rootPrefix);
    if (!entry) {
      resolvedNodes.push(item);
      continue;
    }

    const cacheKey = normalizeZipPath(entry.name);
    let cached = cache.get(cacheKey);
    if (!cached) {
      const buffer = await entry.async('arraybuffer');
      const fileName = getBasename(entry.name);
      const assetFile = new File([buffer], fileName);
      const loaded = await importThreeAssetFromFile(assetFile);
      const parts = serializeLoadedModelToParts(loaded.object);
      const clips = loaded.clips.map((c, i) => c.name || `Clip_${i + 1}`);
      cached = { parts, clips };
      cache.set(cacheKey, cached);
    }

    if (cached.parts.length > 0) {
      importedCount += 1;
      const shouldPreserveFirstPartColor =
        cached.parts.length === 1 &&
        item.meta.material.color.toLowerCase() === DEFAULT_MATERIAL_CONFIG.color.toLowerCase();

      resolvedNodes.push({
        meta: {
          ...item.meta,
          kind: 'imported',
          hasCustomGeometry: true,
          assetPath: refPath,
          material: shouldPreserveFirstPartColor
            ? {
                ...item.meta.material,
                color: cached.parts[0].color,
                roughness: cached.parts[0].roughness,
                metalness: cached.parts[0].metalness,
              }
            : item.meta.material,
          ...(cached.clips.length > 0
            ? {
                animationClips: cached.clips,
                activeClip: item.meta.activeClip ?? cached.clips[0],
              }
            : {}),
        },
        serializedParts: cached.parts,
      });
    } else {
      resolvedNodes.push(item);
    }
  }

  return { nodes: resolvedNodes, count: importedCount };
}

async function resolveAudioClipsFromZip(
  clips: AudioClip[] | undefined,
  entries: Map<string, JSZip.JSZipObject>,
  rootPrefix: string
): Promise<{ clips: AudioClip[]; count: number }> {
  if (!Array.isArray(clips) || clips.length === 0) {
    return { clips: [], count: 0 };
  }

  let count = 0;
  const resolved: AudioClip[] = [];

  for (const clip of clips) {
    if (clip.dataUrl && clip.dataUrl.startsWith('data:')) {
      resolved.push(clip);
      continue;
    }

    const refPath = clip.assetPath?.trim() || clip.name?.trim() || '';
    const entry = refPath ? findZipEntry(entries, refPath, rootPrefix) : null;
    if (!entry) {
      resolved.push(clip);
      continue;
    }

    const ext = getExtension(entry.name);
    if (!AUDIO_EXTENSIONS.has(ext)) {
      resolved.push(clip);
      continue;
    }

    const buffer = await entry.async('arraybuffer');
    const mime = audioMimeFromExt(ext);
    const dataUrl = `data:${mime};base64,${arrayBufferToBase64(buffer)}`;
    const duration =
      Number.isFinite(clip.duration) && clip.duration > 0.1
        ? clip.duration
        : await decodeAudioDuration(buffer, 5);

    count += 1;
    resolved.push({
      ...clip,
      dataUrl,
      duration,
      assetPath: refPath,
      provider: clip.provider ?? 'upload',
    });
  }

  return { clips: resolved, count };
}

export async function importProjectZipBundle(file: File): Promise<ZipImportResult> {
  const zip = await JSZip.loadAsync(file);
  const entries = new Map<string, JSZip.JSZipObject>();

  zip.forEach((relativePath, entry) => {
    if (!isIgnoredZipEntry(relativePath, entry.dir)) {
      entries.set(normalizeZipPath(relativePath), entry);
    }
  });

  if (entries.size === 0) {
    throw new Error('File ZIP kosong.');
  }

  // Locate project JSON (prefer *.kinetix3d.json, then project.json / manifest.json, then any *.json)
  const jsonKeys = Array.from(entries.keys()).filter((k) => getExtension(k) === 'json');
  jsonKeys.sort((a, b) => {
    const score = (k: string) => {
      const lower = k.toLowerCase();
      if (lower.endsWith('.kinetix3d.json')) return 0;
      if (getBasename(lower) === 'project.json') return 1;
      if (getBasename(lower) === 'manifest.json') return 2;
      return 3 + k.split('/').length;
    };
    return score(a) - score(b);
  });

  // Fallback when ZIP contains raw 3D models/audio without a JSON manifest
  if (jsonKeys.length === 0) {
    const modelKeys = Array.from(entries.keys())
      .filter((k) => MODEL_EXTENSIONS.has(getExtension(k)))
      .slice(0, 24);

    if (modelKeys.length === 0) {
      throw new Error(
        'File .kinetix3d.json maupun aset 3D (.glb/.obj/.fbx/.stl) tidak ditemukan di dalam ZIP.'
      );
    }

    const builtNodes: SerializedProjectNode[] = [];
    const spacing = 3.2;
    const startX = -((modelKeys.length - 1) * spacing) / 2;

    for (let i = 0; i < modelKeys.length; i += 1) {
      const key = modelKeys[i];
      const entry = entries.get(key)!;
      const buffer = await entry.async('arraybuffer');
      const modelFile = new File([buffer], getBasename(key));
      const loaded = await importThreeAssetFromFile(modelFile);
      const parts = serializeLoadedModelToParts(loaded.object);
      const clips = loaded.clips.map((c, idx) => c.name || `Clip_${idx + 1}`);

      builtNodes.push({
        meta: {
          id: `zip_model_${i + 1}`,
          name: loaded.name || getBasename(key),
          kind: 'imported',
          assetKey: `imported:${getBasename(key)}`,
          assetPath: key,
          hasCustomGeometry: true,
          visible: true,
          locked: false,
          position: [Number((startX + i * spacing).toFixed(2)), 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          material: {
            ...DEFAULT_MATERIAL_CONFIG,
            ...(parts.length === 1
              ? {
                  color: parts[0].color,
                  roughness: parts[0].roughness,
                  metalness: parts[0].metalness,
                }
              : {}),
          },
          keyframes: [],
          ...(clips.length > 0 ? { animationClips: clips, activeClip: clips[0] } : {}),
        },
        serializedParts: parts,
      });
    }

    const camDistance = Math.max(6.5, modelKeys.length * 2.8);
    builtNodes.push({
      meta: {
        id: 'zip_cam_1',
        name: 'Kamera Utama',
        kind: 'camera',
        assetKey: 'director_camera',
        visible: true,
        locked: false,
        position: [0, 2.4, camDistance],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        material: { ...DEFAULT_MATERIAL_CONFIG },
        cameraTarget: [0, 1.1, 0],
        cameraFov: 44,
        keyframes: [],
      },
    });

    const baseTitle = file.name.replace(/\.zip$/i, '').replace(/\.kinetix3d$/i, '') || 'ZIP 3D Import';
    return {
      project: {
        format: 'kinetix3d-project',
        version: 1,
        id: `proj_${Date.now().toString(36)}`,
        title: baseTitle,
        updatedAt: new Date().toISOString(),
        duration: 8,
        cameraViewMode: 'director',
        environmentPreset: 'studio_dark',
        lightingConfig: { ...LIGHTING_PRESETS.studio_dark },
        effectsConfig: { ...DEFAULT_EFFECTS_CONFIG },
        subtitleConfig: { ...DEFAULT_SUBTITLE_CONFIG },
        nodes: builtNodes,
      },
      importedAssetsCount: modelKeys.length,
      importedAudioCount: 0,
    };
  }

  let project: KinetixProjectData | null = null;
  let rootPrefix = '';

  for (const jsonKey of jsonKeys) {
    try {
      const jsonText = await entries.get(jsonKey)!.async('string');
      project = parseProjectJsonText(jsonText);
      const slashIdx = jsonKey.lastIndexOf('/');
      rootPrefix = slashIdx >= 0 ? jsonKey.slice(0, slashIdx + 1) : '';
      break;
    } catch {
      // try next JSON file
    }
  }

  if (!project) {
    throw new Error('Tidak ditemukan file JSON project Kinetix 3D yang valid di dalam ZIP.');
  }

  const assetCache = new Map<string, { parts: SerializedMeshPart[]; clips: string[] }>();
  let totalAssets = 0;
  let totalAudio = 0;

  const rootNodesRes = await resolveNodesAssetsFromZip(project.nodes, entries, rootPrefix, assetCache);
  totalAssets += rootNodesRes.count;

  const rootAudioRes = await resolveAudioClipsFromZip(project.audioClips, entries, rootPrefix);
  totalAudio += rootAudioRes.count;

  const resolvedStoryboard = project.storyboardScenes
    ? await Promise.all(
        project.storyboardScenes.map(async (sc) => {
          const scNodesRes = await resolveNodesAssetsFromZip(sc.nodes, entries, rootPrefix, assetCache);
          totalAssets += scNodesRes.count;
          const scAudioRes = await resolveAudioClipsFromZip(sc.audioClips, entries, rootPrefix);
          totalAudio += scAudioRes.count;
          return {
            ...sc,
            nodes: scNodesRes.nodes,
            audioClips: scAudioRes.clips,
          };
        })
      )
    : undefined;

  return {
    project: {
      ...project,
      nodes: rootNodesRes.nodes,
      audioClips: rootAudioRes.clips,
      ...(resolvedStoryboard ? { storyboardScenes: resolvedStoryboard } : {}),
    },
    importedAssetsCount: totalAssets,
    importedAudioCount: totalAudio,
  };
}

function extFromAudioDataUrl(dataUrl: string): string {
  const m = dataUrl.match(/^data:audio\/([a-z0-9.+-]+);/i);
  const sub = m?.[1]?.toLowerCase() || 'mp3';
  if (sub === 'mpeg') return 'mp3';
  if (sub === 'mp4') return 'm4a';
  if (sub === 'x-wav') return 'wav';
  return sub;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  try {
    const b64 = dataUrl.slice(commaIdx + 1);
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  } catch {
    return null;
  }
}

export async function exportProjectZipBundle(project: KinetixProjectData): Promise<void> {
  const zip = new JSZip();
  const assetsFolder = zip.folder('assets');

  const extractAudioClips = (clips: AudioClip[] | undefined, prefix: string): AudioClip[] => {
    if (!Array.isArray(clips)) return [];
    return clips.map((clip, idx) => {
      if (!clip.dataUrl || !clip.dataUrl.startsWith('data:') || !assetsFolder) {
        return clip;
      }
      const bytes = dataUrlToUint8Array(clip.dataUrl);
      if (!bytes) return clip;
      const ext = extFromAudioDataUrl(clip.dataUrl);
      const safeClipName =
        (clip.name || `${prefix}_audio_${idx + 1}`)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '') || `audio_${idx + 1}`;
      const fileName = `${prefix}_${idx + 1}_${safeClipName}.${ext}`;
      assetsFolder.file(fileName, bytes);
      return {
        ...clip,
        dataUrl: '',
        assetPath: `assets/${fileName}`,
      };
    });
  };

  const packagedProject: KinetixProjectData = {
    ...project,
    audioClips: extractAudioClips(project.audioClips, 'main'),
    ...(project.storyboardScenes
      ? {
          storyboardScenes: project.storyboardScenes.map((sc, sIdx) => ({
            ...sc,
            audioClips: extractAudioClips(sc.audioClips, `scene${sIdx + 1}`),
          })),
        }
      : {}),
  };

  zip.file('project.kinetix3d.json', JSON.stringify(packagedProject, null, 2));

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const safeName = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'kinetix-project';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.kinetix3d.zip`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
