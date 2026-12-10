import * as THREE from 'three';
import {
  AudioClip,
  BlenderWorkspaceId,
  CameraViewMode,
  CompositingConfig,
  DEFAULT_COMPOSITING_CONFIG,
  DEFAULT_EFFECTS_CONFIG,
  DEFAULT_SUBTITLE_CONFIG,
  EnvironmentPreset,
  LIGHTING_PRESETS,
  ProceduralGeometrySpec,
  SceneEffectsConfig,
  SceneLightingConfig,
  SceneNodeMeta,
  ScreenPreviewId,
  StudioMode,
  StudioPluginDefinition,
  SubtitleConfig,
  SubtitleCue,
  Vec3Tuple,
  normalizeEnvironmentPreset,
  sanitizeLightingConfig,
} from '../types/studio';
import {
  DEFAULT_MATERIAL_CONFIG,
  applyMaterialConfigToObject,
  applyPivotDeltaToObject,
  buildBuiltinObject,
  buildPluginAssetObject,
} from './realisticModels';
import { createCustomBannerMesh } from './aiDirectorClient';
import { createSculptDemoObject } from './sculptDemoRig';
import {
  createAnimatedCounterObject,
  createCallout3DObject,
  createFlowArrow3DObject,
  createPieChart3DObject,
} from './explainerWidgets';
import {
  ExplainerDioramaId,
  buildExplainerDiorama,
  buildExplainerStoryProp,
  normalizeExplainerStoryPropId,
} from './explainerDioramas';
import { evaluateGeometryNodesGraph } from './geometryNodesEngine';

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
  compositingConfig?: CompositingConfig;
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
  obj.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const relPos = new THREE.Vector3();
  const relQuat = new THREE.Quaternion();
  const relScale = new THREE.Vector3();
  const relEuler = new THREE.Euler();

  const visitOwn = (cur: THREE.Object3D) => {
    const mesh = cur as THREE.Mesh;
    if (mesh.isMesh && !mesh.userData.isHelperMesh && mesh.geometry) {
      const pos = mesh.geometry.attributes.position as
        | THREE.BufferAttribute
        | THREE.InterleavedBufferAttribute
        | undefined;
      if (pos) {
        const uv = mesh.geometry.attributes.uv as
          | THREE.BufferAttribute
          | THREE.InterleavedBufferAttribute
          | undefined;
        const idx = mesh.geometry.index;
        const mat = mesh.material as THREE.MeshStandardMaterial | undefined;

        const positions: number[] = [];
        for (let i = 0; i < pos.count; i++) {
          positions.push(
            Number(pos.getX(i).toFixed(4)),
            Number(pos.getY(i).toFixed(4)),
            Number(pos.getZ(i).toFixed(4))
          );
        }
        let uvs: number[] | undefined;
        if (uv) {
          uvs = [];
          for (let i = 0; i < uv.count; i++) {
            uvs.push(Number(uv.getX(i).toFixed(4)), Number(uv.getY(i).toFixed(4)));
          }
        }

        let partPos: Vec3Tuple = [mesh.position.x, mesh.position.y, mesh.position.z];
        let partRot: Vec3Tuple = [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z];
        let partScale: Vec3Tuple = [mesh.scale.x, mesh.scale.y, mesh.scale.z];
        if (cur !== obj && cur.parent !== obj) {
          relMat.multiplyMatrices(invRoot, cur.matrixWorld);
          relMat.decompose(relPos, relQuat, relScale);
          relEuler.setFromQuaternion(relQuat, 'XYZ');
          partPos = [relPos.x, relPos.y, relPos.z];
          partRot = [relEuler.x, relEuler.y, relEuler.z];
          partScale = [relScale.x, relScale.y, relScale.z];
        }

        parts.push({
          positions,
          indices: idx ? Array.from(idx.array as ArrayLike<number>) : undefined,
          uvs,
          position: partPos,
          rotation: partRot,
          scale: partScale,
          color: mat?.color ? `#${mat.color.getHexString()}` : '#cbd5e1',
          roughness: mat?.roughness ?? 0.35,
          metalness: mat?.metalness ?? 0.15,
          emissive: mat?.emissive ? `#${mat.emissive.getHexString()}` : undefined,
          emissiveIntensity: typeof mat?.emissiveIntensity === 'number' ? mat.emissiveIntensity : undefined,
          doubleSided: mat?.side === THREE.DoubleSide,
        });
      }
    }
    for (const ch of cur.children) {
      if (ch.userData?.nodeId) continue;
      visitOwn(ch);
    }
  };
  visitOwn(obj);
  return parts;
}

function buildProceduralBufferGeometry(spec: ProceduralGeometrySpec): THREE.BufferGeometry | null {
  try {
    if (spec.type === 'lathe') {
      const pts = (Array.isArray(spec.points) ? spec.points : [])
        .filter((p) => Array.isArray(p) && p.length >= 2)
        .map(([r, y]) => new THREE.Vector2(Math.max(0, Number(r) || 0), Number(y) || 0));
      if (pts.length < 2) return null;
      const segments = Math.max(8, Math.min(64, Math.round(Number(spec.segments) || 28)));
      const geo = new THREE.LatheGeometry(pts, segments);
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      return geo;
    }

    if (spec.type === 'extrude') {
      const outline = (Array.isArray(spec.outline) ? spec.outline : []).filter(
        (p) => Array.isArray(p) && p.length >= 2
      );
      if (outline.length < 3) return null;
      const shape = new THREE.Shape();
      shape.moveTo(Number(outline[0][0]) || 0, Number(outline[0][1]) || 0);
      for (let i = 1; i < outline.length; i += 1) {
        shape.lineTo(Number(outline[i][0]) || 0, Number(outline[i][1]) || 0);
      }
      shape.closePath();

      const depth = Math.max(0.02, Number(spec.depth) || 0.4);
      const bevelEnabled = Boolean(spec.bevel);
      const bevelThickness = bevelEnabled ? Math.max(0.005, Number(spec.bevelThickness) || 0.03) : 0;
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled,
        bevelThickness,
        bevelSize: bevelThickness * 0.85,
        bevelSegments: bevelEnabled ? 3 : 1,
        curveSegments: 16,
      });
      if (spec.centerZ !== false) {
        geo.translate(0, 0, -depth / 2);
      }
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      return geo;
    }

    if (spec.type === 'tube') {
      const pts = (Array.isArray(spec.path) ? spec.path : [])
        .filter((p) => Array.isArray(p) && p.length >= 3)
        .map(([x, y, z]) => new THREE.Vector3(Number(x) || 0, Number(y) || 0, Number(z) || 0));
      if (pts.length < 2) return null;
      const curve = new THREE.CatmullRomCurve3(pts, Boolean(spec.closed));
      const tubularSegments = Math.max(8, Math.min(128, Math.round(Number(spec.tubularSegments) || 32)));
      const radius = Math.max(0.01, Number(spec.radius) || 0.1);
      const radialSegments = Math.max(6, Math.min(32, Math.round(Number(spec.radialSegments) || 14)));
      const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, Boolean(spec.closed));
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      return geo;
    }
  } catch {
    return null;
  }
  return null;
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
  if (meta.customPieChart || meta.assetKey === 'pie_chart_3d') {
    return createPieChart3DObject(meta.customPieChart ?? {}, maxAnisotropy);
  }
  if (meta.customBanner && meta.customBanner.title) {
    return createCustomBannerMesh(meta.customBanner, maxAnisotropy).object;
  }
  if (meta.assetKey === 'banner_2d') {
    return buildBuiltinObject('banner_2d', isSoftwareGl, maxAnisotropy).object;
  }
  const storyPropId = normalizeExplainerStoryPropId(meta.assetKey);
  if (storyPropId) {
    return buildExplainerStoryProp(storyPropId);
  }
  if (meta.assetKey.startsWith('diorama_') && (!serializedParts || serializedParts.length === 0)) {
    return buildExplainerDiorama(meta.assetKey as ExplainerDioramaId);
  }
  if (meta.sculptTimelineSpec) {
    return createSculptDemoObject(meta.sculptTimelineSpec, isSoftwareGl, maxAnisotropy);
  }

  if (meta.kind === 'imported' && meta.assetKey.startsWith('/models/') && !meta.hasCustomGeometry) {
    const grp = new THREE.Group();
    grp.name = meta.name || 'Model GLB';
    return grp;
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

  // Rebuild non-destructive Geometry Nodes graph when serializedParts is absent
  if (meta.geometryNodesConfig && (!serializedParts || serializedParts.length === 0)) {
    const evaluated = evaluateGeometryNodesGraph(meta.geometryNodesConfig);
    const mat = new THREE.MeshPhysicalMaterial({
      color: meta.material.color,
      roughness: meta.material.roughness,
      metalness: meta.material.metalness,
      clearcoat: meta.material.clearcoat,
      vertexColors: evaluated.hasVertexColor,
      side: meta.material.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(evaluated.geometry, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (
      meta.pivotOffset &&
      (Math.abs(meta.pivotOffset[0]) > 1e-5 ||
        Math.abs(meta.pivotOffset[1]) > 1e-5 ||
        Math.abs(meta.pivotOffset[2]) > 1e-5)
    ) {
      applyPivotDeltaToObject(mesh, meta.pivotOffset);
    }
    applyMaterialConfigToObject(mesh, meta.material, isSoftwareGl, maxAnisotropy, true);
    return mesh;
  }

  // Rebuild declarative procedural geometry from External AI JSON when serializedParts is not present
  if (meta.proceduralGeometry) {
    const procGeo = buildProceduralBufferGeometry(meta.proceduralGeometry);
    if (procGeo) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: meta.material.color,
        roughness: meta.material.roughness,
        metalness: meta.material.metalness,
        clearcoat: meta.material.clearcoat,
        side: meta.material.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
      const mesh = new THREE.Mesh(procGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (
        meta.pivotOffset &&
        (Math.abs(meta.pivotOffset[0]) > 1e-5 ||
          Math.abs(meta.pivotOffset[1]) > 1e-5 ||
          Math.abs(meta.pivotOffset[2]) > 1e-5)
      ) {
        applyPivotDeltaToObject(mesh, meta.pivotOffset);
      }
      applyMaterialConfigToObject(mesh, meta.material, isSoftwareGl, maxAnisotropy, true);
      return mesh;
    }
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

  if (
    meta.pivotOffset &&
    (Math.abs(meta.pivotOffset[0]) > 1e-5 ||
      Math.abs(meta.pivotOffset[1]) > 1e-5 ||
      Math.abs(meta.pivotOffset[2]) > 1e-5)
  ) {
    applyPivotDeltaToObject(obj, meta.pivotOffset);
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

const ACTIVE_SESSION_KEY = 'kinetix3d_active_session_v1';

export interface ActiveSessionState {
  version: 1;
  inEditor: boolean;
  sampleId?: string;
  savedProjectId?: string;
  projectTitle?: string;
  activeWorkspace?: BlenderWorkspaceId;
  studioMode?: StudioMode;
  currentTime?: number;
  selectedId?: string | null;
  showMotionPath?: boolean;
  showSafeZone?: boolean;
  project?: KinetixProjectData;
  updatedAt: string;
}

export function saveActiveSessionState(session: ActiveSessionState): boolean {
  try {
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
    return true;
  } catch {
    // Tier 2 fallback: strip heavy base64 audioClips/storyboard audio if storage quota is tight
    if (session.project) {
      try {
        const trimmedSession: ActiveSessionState = {
          ...session,
          project: {
            ...session.project,
            audioClips: [],
            storyboardScenes: session.project.storyboardScenes?.map((sc) => ({
              ...sc,
              audioClips: [],
            })),
          },
        };
        localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(trimmedSession));
        return true;
      } catch {
        // Tier 3 fallback: metadata pointer only (recovers sample project or saved project by ID)
        try {
          const metaOnly: ActiveSessionState = {
            version: 1,
            inEditor: session.inEditor,
            sampleId: session.sampleId,
            savedProjectId: session.savedProjectId,
            projectTitle: session.projectTitle,
            activeWorkspace: session.activeWorkspace,
            studioMode: session.studioMode,
            currentTime: session.currentTime,
            selectedId: session.selectedId,
            showMotionPath: session.showMotionPath,
            showSafeZone: session.showSafeZone,
            updatedAt: session.updatedAt,
          };
          localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(metaOnly));
          return true;
        } catch {
          return false;
        }
      }
    }
    return false;
  }
}

export function loadActiveSessionState(): ActiveSessionState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSessionState> | null;
    if (!parsed || parsed.version !== 1 || typeof parsed.inEditor !== 'boolean') {
      return null;
    }
    return parsed as ActiveSessionState;
  } catch {
    return null;
  }
}

export function clearActiveSessionState(): void {
  try {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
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

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const exactFenced = trimmed.match(/^```(?:json|jsonc|kinetix3d)?\s*\n?([\s\S]*?)\n?```$/i);
  if (exactFenced) return exactFenced[1].trim();

  // Tolerate LLM responses that add brief intro/outro prose around a ```json ... ``` block
  const innerFenced = trimmed.match(/```(?:json|jsonc|kinetix3d)?\s*\n([\s\S]*?)\n```/i);
  if (innerFenced) return innerFenced[1].trim();

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1).trim();
  }
  return trimmed;
}

function normalizeVec3(v: unknown, fallback: Vec3Tuple): Vec3Tuple {
  if (Array.isArray(v) && v.length >= 3) {
    const x = Number(v[0]);
    const y = Number(v[1]);
    const z = Number(v[2]);
    return [
      Number.isFinite(x) ? x : fallback[0],
      Number.isFinite(y) ? y : fallback[1],
      Number.isFinite(z) ? z : fallback[2],
    ];
  }
  return [...fallback] as Vec3Tuple;
}

function normalizeSerializedNodes(rawNodes: unknown, prefix = 'node'): SerializedProjectNode[] {
  if (!Array.isArray(rawNodes)) return [];
  return rawNodes
    .map((entry, idx): SerializedProjectNode | null => {
      if (!entry || typeof entry !== 'object') return null;
      const obj = entry as Record<string, unknown>;
      const rawMeta = (obj.meta && typeof obj.meta === 'object' ? obj.meta : obj) as Record<
        string,
        unknown
      >;
      const hasProceduralGeo = Boolean(
        rawMeta.proceduralGeometry && typeof rawMeta.proceduralGeometry === 'object'
      );
      if (!rawMeta.assetKey && !rawMeta.kind && !hasProceduralGeo) return null;
      const procType = hasProceduralGeo
        ? String((rawMeta.proceduralGeometry as Record<string, unknown>).type || 'mesh')
        : 'mesh';
      const assetKey =
        typeof rawMeta.assetKey === 'string' && rawMeta.assetKey.trim()
          ? rawMeta.assetKey
          : hasProceduralGeo
          ? `procedural_${procType}`
          : 'box';
      const kind = (typeof rawMeta.kind === 'string'
        ? rawMeta.kind
        : hasProceduralGeo
        ? 'custom_mesh'
        : assetKey === 'director_camera'
        ? 'camera'
        : assetKey.endsWith('_light')
        ? 'light'
        : assetKey === 'group'
        ? 'group'
        : 'primitive') as SceneNodeMeta['kind'];
      const id =
        typeof rawMeta.id === 'string' && rawMeta.id.trim()
          ? rawMeta.id
          : `${prefix}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
      const rawKfs = Array.isArray(rawMeta.keyframes) ? rawMeta.keyframes : [];
      const keyframes = rawKfs
        .filter((k): k is Record<string, unknown> => Boolean(k && typeof k === 'object'))
        .map((k, kIdx) => ({
          id: typeof k.id === 'string' && k.id.trim() ? k.id : `${id}_kf_${kIdx}`,
          time: Math.max(0, Number(k.time) || 0),
          ...(Array.isArray(k.position) ? { position: normalizeVec3(k.position, [0, 0, 0]) } : {}),
          ...(Array.isArray(k.rotation) ? { rotation: normalizeVec3(k.rotation, [0, 0, 0]) } : {}),
          ...(Array.isArray(k.scale) ? { scale: normalizeVec3(k.scale, [1, 1, 1]) } : {}),
          ...(typeof k.opacity === 'number' ? { opacity: k.opacity } : {}),
          ...(typeof k.emissiveIntensity === 'number'
            ? { emissiveIntensity: k.emissiveIntensity }
            : {}),
          ...(typeof k.color === 'string' ? { color: k.color } : {}),
          ...(typeof k.visible === 'boolean' ? { visible: k.visible } : {}),
          ...(Array.isArray(k.cameraTarget)
            ? { cameraTarget: normalizeVec3(k.cameraTarget, [0, 0.9, 0]) }
            : {}),
          ...(typeof k.cameraFov === 'number' ? { cameraFov: k.cameraFov } : {}),
          easing: (typeof k.easing === 'string' ? k.easing : 'easeInOut') as SceneNodeMeta['keyframes'][number]['easing'],
        }));

      const lookAtSurfaceMode =
        rawMeta.lookAtSurfaceMode === 'center' ||
        rawMeta.lookAtSurfaceMode === 'surface_point' ||
        rawMeta.lookAtSurfaceMode === 'facing_surface'
          ? rawMeta.lookAtSurfaceMode
          : undefined;
      const lookAtTargetLocalPoint = Array.isArray(rawMeta.lookAtTargetLocalPoint)
        ? normalizeVec3(rawMeta.lookAtTargetLocalPoint, [0, 0, 0])
        : undefined;
      const lookAtTargetMeshPath = Array.isArray(rawMeta.lookAtTargetMeshPath)
        ? rawMeta.lookAtTargetMeshPath
            .map((v) => Math.trunc(Number(v)))
            .filter((v) => Number.isFinite(v) && v >= 0)
        : undefined;

      const lookAtOrbitEnabled = rawMeta.lookAtOrbitEnabled === true ? true : undefined;
      const lookAtOrbitLocalOffset = Array.isArray(rawMeta.lookAtOrbitLocalOffset)
        ? normalizeVec3(rawMeta.lookAtOrbitLocalOffset, [0, 0, 2])
        : undefined;

      const meta: SceneNodeMeta = {
        ...(rawMeta as unknown as SceneNodeMeta),
        id,
        name: typeof rawMeta.name === 'string' && rawMeta.name.trim() ? rawMeta.name : assetKey,
        kind,
        assetKey,
        ...(hasProceduralGeo ? { hasCustomGeometry: true } : {}),
        ...(lookAtSurfaceMode ? { lookAtSurfaceMode } : {}),
        ...(lookAtTargetLocalPoint ? { lookAtTargetLocalPoint } : {}),
        ...(lookAtTargetMeshPath ? { lookAtTargetMeshPath } : {}),
        ...(lookAtOrbitEnabled ? { lookAtOrbitEnabled } : {}),
        ...(lookAtOrbitLocalOffset ? { lookAtOrbitLocalOffset } : {}),
        visible: typeof rawMeta.visible === 'boolean' ? rawMeta.visible : true,
        locked: typeof rawMeta.locked === 'boolean' ? rawMeta.locked : false,
        position: normalizeVec3(rawMeta.position, [0, 0, 0]),
        rotation: normalizeVec3(rawMeta.rotation, [0, 0, 0]),
        scale: normalizeVec3(rawMeta.scale, [1, 1, 1]),
        material: {
          ...DEFAULT_MATERIAL_CONFIG,
          ...(rawMeta.material && typeof rawMeta.material === 'object'
            ? (rawMeta.material as Partial<SceneNodeMeta['material']>)
            : {}),
        },
        keyframes,
      };
      return {
        meta,
        ...(Array.isArray(obj.serializedParts)
          ? { serializedParts: obj.serializedParts as SerializedMeshPart[] }
          : {}),
      };
    })
    .filter((item): item is SerializedProjectNode => item !== null);
}

function normalizeSubtitles(rawSubs: unknown, prefix = 'sub'): SubtitleCue[] {
  if (!Array.isArray(rawSubs)) return [];
  return rawSubs
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object' && typeof (s as Record<string, unknown>).text === 'string'))
    .map((s, idx) => {
      const startTime = Math.max(0, Number(s.startTime) || 0);
      const endTime = Math.max(startTime + 0.2, Number(s.endTime) || startTime + 2);
      return {
        id: typeof s.id === 'string' && s.id.trim() ? s.id : `${prefix}_${idx}`,
        startTime,
        endTime,
        text: String(s.text),
      };
    });
}

export function parseProjectJsonText(text: string): KinetixProjectData {
  const cleaned = stripJsonCodeFences(text);
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Isi JSON tidak valid.');
  }
  const hasNodes = Array.isArray(parsed.nodes);
  const hasStoryboard = Array.isArray(parsed.storyboardScenes) && parsed.storyboardScenes.length > 0;
  if (parsed.format !== 'kinetix3d-project' && !hasNodes && !hasStoryboard) {
    throw new Error('File bukan format project Kinetix 3D (.kinetix3d.json) yang valid.');
  }

  const nowIso = new Date().toISOString();
  const rootEnv = normalizeEnvironmentPreset(parsed.environmentPreset, 'studio_dark');

  const storyboardScenes: StoryboardSceneRecord[] | undefined = Array.isArray(parsed.storyboardScenes)
    ? parsed.storyboardScenes
        .filter((sc): sc is Record<string, unknown> => Boolean(sc && typeof sc === 'object'))
        .map((sc, sIdx) => {
          const scEnv = normalizeEnvironmentPreset(sc.environmentPreset, rootEnv);
          return {
            id: typeof sc.id === 'string' && sc.id.trim() ? sc.id : `scene_${sIdx + 1}`,
            title: typeof sc.title === 'string' && sc.title.trim() ? sc.title : `Scene ${sIdx + 1}`,
            duration: Math.max(1, Number(sc.duration) || Number(parsed.duration) || 8),
            narrationScript: typeof sc.narrationScript === 'string' ? sc.narrationScript : '',
            visualPrompt: typeof sc.visualPrompt === 'string' ? sc.visualPrompt : '',
            cameraViewMode: (sc.cameraViewMode === 'orbit' ? 'orbit' : 'director') as CameraViewMode,
            environmentPreset: scEnv,
            lightingConfig: sanitizeLightingConfig(
              sc.lightingConfig && typeof sc.lightingConfig === 'object'
                ? (sc.lightingConfig as Partial<SceneLightingConfig>)
                : undefined,
              scEnv
            ),
            effectsConfig: {
              ...DEFAULT_EFFECTS_CONFIG,
              ...(sc.effectsConfig && typeof sc.effectsConfig === 'object'
                ? (sc.effectsConfig as Partial<SceneEffectsConfig>)
                : {}),
            },
            showGrid:
              typeof sc.showGrid === 'boolean'
                ? sc.showGrid
                : scEnv === 'studio_dark' || scEnv === 'studio_light',
            nodes: normalizeSerializedNodes(sc.nodes, `sc${sIdx}`),
            audioClips: Array.isArray(sc.audioClips) ? (sc.audioClips as AudioClip[]) : [],
            subtitles: normalizeSubtitles(sc.subtitles, `sc${sIdx}_sub`),
            subtitleConfig: {
              ...DEFAULT_SUBTITLE_CONFIG,
              ...(sc.subtitleConfig && typeof sc.subtitleConfig === 'object'
                ? (sc.subtitleConfig as Partial<SubtitleConfig>)
                : {}),
            },
            updatedAt: typeof sc.updatedAt === 'string' ? sc.updatedAt : nowIso,
          };
        })
    : undefined;

  let nodes = normalizeSerializedNodes(parsed.nodes, 'obj');
  let activeStoryboardSceneId =
    typeof parsed.activeStoryboardSceneId === 'string' ? parsed.activeStoryboardSceneId : null;
  if (nodes.length === 0 && storyboardScenes && storyboardScenes.length > 0) {
    nodes = storyboardScenes[0].nodes;
    activeStoryboardSceneId = activeStoryboardSceneId ?? storyboardScenes[0].id;
  }

  return {
    format: 'kinetix3d-project',
    version: 1,
    id: typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id : `proj_${Date.now().toString(36)}`,
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : 'Project AI Eksternal',
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso,
    duration: Math.max(1, Number(parsed.duration) || storyboardScenes?.[0]?.duration || 8),
    cameraViewMode: (parsed.cameraViewMode === 'orbit' ? 'orbit' : 'director') as CameraViewMode,
    environmentPreset: rootEnv,
    lightingConfig:
      parsed.lightingConfig && typeof parsed.lightingConfig === 'object'
        ? sanitizeLightingConfig(parsed.lightingConfig as Partial<SceneLightingConfig>, rootEnv)
        : undefined,
    effectsConfig:
      parsed.effectsConfig && typeof parsed.effectsConfig === 'object'
        ? { ...DEFAULT_EFFECTS_CONFIG, ...(parsed.effectsConfig as Partial<SceneEffectsConfig>) }
        : undefined,
    compositingConfig:
      parsed.compositingConfig && typeof parsed.compositingConfig === 'object'
        ? { ...DEFAULT_COMPOSITING_CONFIG, ...(parsed.compositingConfig as Partial<CompositingConfig>) }
        : undefined,
    showGrid: typeof parsed.showGrid === 'boolean' ? parsed.showGrid : undefined,
    screenPreview: typeof parsed.screenPreview === 'string' ? (parsed.screenPreview as ScreenPreviewId) : undefined,
    audioClips: Array.isArray(parsed.audioClips) ? (parsed.audioClips as AudioClip[]) : [],
    subtitles: normalizeSubtitles(parsed.subtitles, 'sub'),
    subtitleConfig:
      parsed.subtitleConfig && typeof parsed.subtitleConfig === 'object'
        ? { ...DEFAULT_SUBTITLE_CONFIG, ...(parsed.subtitleConfig as Partial<SubtitleConfig>) }
        : undefined,
    storyboardScenes: storyboardScenes && storyboardScenes.length > 0 ? storyboardScenes : undefined,
    activeStoryboardSceneId,
    nodes,
  };
}
