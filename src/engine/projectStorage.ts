import * as THREE from 'three';
import {
  AudioClip,
  CameraViewMode,
  EnvironmentPreset,
  SceneEffectsConfig,
  SceneLightingConfig,
  SceneNodeMeta,
  ScreenPreviewId,
  StudioPluginDefinition,
  SubtitleConfig,
  SubtitleCue,
  Vec3Tuple,
} from '../types/studio';
import {
  applyMaterialConfigToObject,
  buildBuiltinObject,
  buildPluginAssetObject,
} from './realisticModels';
import { createCustomBannerMesh } from './aiDirectorClient';
import {
  createAnimatedCounterObject,
  createCallout3DObject,
  createFlowArrow3DObject,
} from './explainerWidgets';

export interface SerializedMeshPart {
  positions: number[];
  indices?: number[];
  uvs?: number[];
  position: Vec3Tuple;
  rotation: Vec3Tuple;
  scale: Vec3Tuple;
  color: string;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
  doubleSided: boolean;
}

export interface SerializedProjectNode {
  meta: SceneNodeMeta;
  serializedParts?: SerializedMeshPart[];
}

export interface StoryboardSceneRecord {
  id: string;
  title: string;
  duration: number;
  narrationScript: string;
  visualPrompt: string;
  cameraViewMode: CameraViewMode;
  environmentPreset: EnvironmentPreset;
  lightingConfig: SceneLightingConfig;
  effectsConfig?: SceneEffectsConfig;
  showGrid: boolean;
  nodes: SerializedProjectNode[];
  audioClips: AudioClip[];
  subtitles: SubtitleCue[];
  subtitleConfig: SubtitleConfig;
  updatedAt: string;
}

export interface KinetixProjectData {
  format: 'kinetix3d-project';
  version: 1;
  id: string;
  title: string;
  updatedAt: string;
  duration: number;
  cameraViewMode: CameraViewMode;
  environmentPreset?: EnvironmentPreset;
  lightingConfig?: SceneLightingConfig;
  effectsConfig?: SceneEffectsConfig;
  showGrid?: boolean;
  screenPreview?: ScreenPreviewId;
  audioClips?: AudioClip[];
  subtitles?: SubtitleCue[];
  subtitleConfig?: SubtitleConfig;
  storyboardScenes?: StoryboardSceneRecord[];
  activeStoryboardSceneId?: string | null;
  nodes: SerializedProjectNode[];
}

const STORAGE_KEY = 'kinetix_saved_projects_v1';

export function serializeObjectParts(obj: THREE.Object3D): SerializedMeshPart[] {
  const parts: SerializedMeshPart[] = [];
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isHelperMesh || !mesh.geometry) return;
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) return;

    const uv = mesh.geometry.attributes.uv as THREE.BufferAttribute | undefined;
    const idx = mesh.geometry.index;
    const mat = mesh.material as THREE.MeshStandardMaterial | undefined;

    parts.push({
      positions: Array.from(pos.array as ArrayLike<number>, (v) => Number(v.toFixed(4))),
      indices: idx ? Array.from(idx.array as ArrayLike<number>) : undefined,
      uvs: uv ? Array.from(uv.array as ArrayLike<number>, (v) => Number(v.toFixed(4))) : undefined,
      position: [mesh.position.x, mesh.position.y, mesh.position.z],
      rotation: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z],
      scale: [mesh.scale.x, mesh.scale.y, mesh.scale.z],
      color: mat?.color ? `#${mat.color.getHexString()}` : '#cbd5e1',
      roughness: mat?.roughness ?? 0.35,
      metalness: mat?.metalness ?? 0.15,
      emissive: mat?.emissive ? `#${mat.emissive.getHexString()}` : undefined,
      emissiveIntensity: typeof mat?.emissiveIntensity === 'number' ? mat.emissiveIntensity : undefined,
      doubleSided: mat?.side === THREE.DoubleSide,
    });
  });
  return parts;
}

export function rebuildObjectFromProjectNode(
  item: SerializedProjectNode,
  plugins: StudioPluginDefinition[],
  isSoftwareGl: boolean,
  maxAnisotropy: number
): THREE.Object3D {
  const { meta, serializedParts } = item;

  if (meta.kind === 'group') {
    const grp = new THREE.Group();
    grp.name = meta.name || 'Grup';
    return grp;
  }

  // Rebuild dynamic 2D typography banners & 3D explainer widgets with CanvasTexture intact
  if (meta.customCallout || meta.assetKey === 'callout_3d') {
    return createCallout3DObject(meta.customCallout ?? {}, maxAnisotropy);
  }
  if (meta.customCounter || meta.assetKey === 'counter_3d') {
    return createAnimatedCounterObject(meta.customCounter ?? {}, maxAnisotropy);
  }
  if (meta.customFlowArrow || meta.assetKey === 'flow_arrow_3d') {
    return createFlowArrow3DObject(meta.customFlowArrow ?? {}, maxAnisotropy);
  }
  if (meta.customBanner && meta.customBanner.title) {
    return createCustomBannerMesh(meta.customBanner, maxAnisotropy).object;
  }
  if (meta.assetKey === 'banner_2d') {
    return buildBuiltinObject('banner_2d', isSoftwareGl, maxAnisotropy).object;
  }

  // Prefer serialized custom/edited/imported geometry when available
  if (
    serializedParts &&
    serializedParts.length > 0 &&
    (meta.hasCustomGeometry ||
      meta.kind === 'custom_mesh' ||
      meta.kind === 'shape2d' ||
      meta.kind === 'imported')
  ) {
    if (serializedParts.length === 1) {
      const p = serializedParts[0];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.positions), 3));
      if (p.uvs && p.uvs.length > 0) {
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.uvs), 2));
      }
      if (p.indices && p.indices.length > 0) {
        geo.setIndex(p.indices);
      }
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();

      const mat = new THREE.MeshPhysicalMaterial({
        color: meta.material.color,
        roughness: meta.material.roughness,
        metalness: meta.material.metalness,
        clearcoat: meta.material.clearcoat,
        side: meta.material.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      applyMaterialConfigToObject(mesh, meta.material, isSoftwareGl, maxAnisotropy, true);
      return mesh;
    }

    const grp = new THREE.Group();
    serializedParts.forEach((p) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.positions), 3));
      if (p.uvs && p.uvs.length > 0) {
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.uvs), 2));
      }
      if (p.indices && p.indices.length > 0) {
        geo.setIndex(p.indices);
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshPhysicalMaterial({
        color: p.color,
        roughness: p.roughness,
        metalness: p.metalness,
        emissive: p.emissive ? new THREE.Color(p.emissive) : new THREE.Color('#000000'),
        emissiveIntensity: p.emissiveIntensity ?? 0,
        side: p.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(p.position[0], p.position[1], p.position[2]);
      m.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]);
      m.scale.set(p.scale[0], p.scale[1], p.scale[2]);
      m.castShadow = true;
      m.receiveShadow = true;
      grp.add(m);
    });
    return grp;
  }

  // Otherwise rebuild from plugin or built-in asset catalog
  let obj: THREE.Object3D;
  if (meta.assetKey.startsWith('plugin:')) {
    const [, pluginId, pAssetKey] = meta.assetKey.split(':');
    const pl = plugins.find((p) => p.id === pluginId);
    const assetDef = pl?.assets.find((a) => a.key === pAssetKey);
    obj = assetDef
      ? buildPluginAssetObject(assetDef, maxAnisotropy).object
      : buildBuiltinObject('box', isSoftwareGl, maxAnisotropy).object;
  } else {
    obj = buildBuiltinObject(meta.assetKey, isSoftwareGl, maxAnisotropy).object;
  }

  if (meta.kind !== 'camera' && meta.kind !== 'light') {
    applyMaterialConfigToObject(
      obj,
      meta.material,
      isSoftwareGl,
      maxAnisotropy,
      meta.kind !== 'realistic'
    );
  }
  return obj;
}

export function loadSavedProjectsList(): KinetixProjectData[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && p.format === 'kinetix3d-project' && Array.isArray(p.nodes));
  } catch {
    return [];
  }
}

export function saveProjectToBrowserStorage(project: KinetixProjectData): { ok: boolean; error?: string } {
  try {
    const list = loadSavedProjectsList().filter((p) => p.id !== project.id);
    const next = [project, ...list];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Penyimpanan browser penuh. Gunakan tombol Download .kinetix3d.json untuk menyimpan ke disk.',
    };
  }
}

export function deleteProjectFromBrowserStorage(id: string): KinetixProjectData[] {
  const next = loadSavedProjectsList().filter((p) => p.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota issues on delete
  }
  return next;
}

const AUTOSAVE_KEY = 'kinetix3d_autosave_draft_v1';

export function saveAutosaveDraft(project: KinetixProjectData): boolean {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(project));
    return true;
  } catch {
    return false;
  }
}

export function loadAutosaveDraft(): KinetixProjectData | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.format === 'kinetix3d-project' && Array.isArray(parsed.nodes) && parsed.nodes.length > 0) {
      return parsed as KinetixProjectData;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearAutosaveDraft(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // ignore
  }
}

export function downloadProjectJson(project: KinetixProjectData) {
  const safeName = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'kinetix-project';
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.kinetix3d.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseProjectJsonText(text: string): KinetixProjectData {
  const parsed = JSON.parse(text) as KinetixProjectData;
  if (!parsed || parsed.format !== 'kinetix3d-project' || !Array.isArray(parsed.nodes)) {
    throw new Error('File bukan format project Kinetix 3D (.kinetix3d.json) yang valid.');
  }
  return parsed;
}
