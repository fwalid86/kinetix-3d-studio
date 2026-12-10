import * as THREE from 'three';
import {
  AudioClip,
  BlenderWorkspaceId,
  Callout3DConfig,
  CameraViewMode,
  CharacterActionId,
  CompositingConfig,
  Counter3DConfig,
  EasingType,
  EditSubMode,
  EnvironmentPreset,
  FlowArrow3DConfig,
  ObjectSocketId,
  Keyframe,
  PieChart3DConfig,
  PieChart3DSlice,
  PolyDrawOutputMode,
  ProceduralTextureId,
  SceneEffectsConfig,
  SceneLightingConfig,
  SceneNodeMeta,
  ScreenPreviewId,
  SculptBrushMode,
  StudioMaterialConfig,
  StudioMode,
  SubtitleConfig,
  SubtitleCue,
  TexturePaintBrushConfig,
  TransformMode,
  Vec3Tuple,
  normalizeEnvironmentPreset,
} from '../types/studio';
import {
  BUILTIN_ASSET_CATALOG,
  DEFAULT_MATERIAL_CONFIG,
  applyMaterialConfigToObject,
  applyPivotAnchorToObject,
  applyPivotDeltaToObject,
  buildBuiltinObject,
  getObjectLocalBounds,
} from './realisticModels';
import {
  DEFAULT_CALLOUT_CONFIG,
  DEFAULT_COUNTER_CONFIG,
  DEFAULT_FLOW_ARROW_CONFIG,
  DEFAULT_PIE_CHART_CONFIG,
  clonePieChartConfig,
  updateAnimatedCounterAtTime,
  updateCallout3DTexture,
  updateFlowArrowAtTime,
  updatePieChart3DAtTime,
} from './explainerWidgets';
import {
  BuiltinSfxId,
  ProceduralBgmStyle,
  generateProceduralBgm,
  generateProceduralSfx,
} from './proceduralSfx';
import { DEFAULT_BUNDLED_SFX_CATALOG } from './defaultSfxPack';
import {
  AiFaceSelector,
  AiGeometryNodesSpec,
  AiRelativeRelation,
  CameraPresetId,
  CompositingPresetId,
  GeometryNodesPresetId,
  MaterialPresetId,
  PivotAnchorMode,
} from '../types/aiDirector';
import {
  UniversalAnchorName,
  alignObjectToTarget,
  computeObjectWorldBounds,
  connectObjectAnchors,
  listAvailableObjectSockets,
  placeObjectOnFloor,
  placeObjectOnSurface,
  placeObjectRelativeTo,
  registerObjectSocket,
  remapNodeForParentChange,
  resolveSceneOverlaps,
  runSpatialIntegrityDiagnostics,
  setObjectWorldPosition,
  translateObjectByWorldDelta,
} from './spatialPlacement';
import {
  TwoBoneIkResult,
  aimObjectAxisAtWorld,
  solveTwoBoneIK,
} from './ikRigging';
import {
  ForwardAxisId,
  JointRotationLimits,
  computePathFacingYaw,
  inferArticulatedJointLimits,
  inferLocalBoneDirection,
  isContinuousSpinNode,
  isSingleAxisSpinSegment,
  runAnimationSanityDiagnostics,
  sanitizeAllArticulatedNodeAnimations,
  sanitizeJointRotation,
  wrapAngleNear,
} from './jointConstraints';
import {
  LoftBuildOptions,
  LoftProfileInput,
  ParametricSurfaceFn,
  ParametricSurfaceOptions,
  Point2D,
  SketchBuildMode,
  SketchBuildOptions,
  buildGeometryFrom2DSketch,
  buildGeometryFrom3DPoints,
  buildLoftBufferGeometry,
  buildParametricSurfaceGeometry,
  findEditableMesh,
  mergeObjectsToGeometry,
  validateAndRepairMeshTopology,
} from './modelerGeometry';
import { UvProjectionMode, ensureUvAttribute } from './uvEditorEngine';
import { evaluateGeometryNodesGraph } from './geometryNodesEngine';
import {
  MotionPresetId,
  evaluateNodeAtTime,
  generateMotionPresetKeyframes,
} from './animationEngine';
import {
  COMPOSITING_LOOK_MAP,
  MATERIAL_PRESET_MAP,
  applySculptStrokeToObject,
  applyStudioMeshOp,
  applyTexturePaintToObject,
  applyUvOpToObject,
  cloneOwnObject3D,
  resolveGeometryNodesConfig,
} from './studioAutomationHelpers';
import { MeshOperationId } from '../types/studio';
import { autoRigStaticHumanoid } from './autoRigHumanoid';
import {
  ProceduralArchOptions,
  ProceduralCrystalOptions,
  ProceduralGearOptions,
  ProceduralHelixOptions,
  ProceduralLSystemTreeOptions,
  ProceduralSweepOptions,
  ProceduralTerrainOptions,
  buildProceduralArchGeometry,
  buildProceduralCrystalGeometry,
  buildProceduralGearGeometry,
  buildProceduralHelixGeometry,
  buildProceduralLSystemTreeGeometry,
  buildProceduralSweepGeometry,
  buildProceduralTerrainGeometry,
  createSeededRng,
  fbm2D,
  noise2D,
  noise3D,
  sampleTerrainHeight,
  voronoi2D,
} from './procedural3d';

export interface ScriptLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
  timestamp: string;
}

export interface SavedUserScript {
  id: string;
  name: string;
  code: string;
  updatedAt: string;
}

export interface ScriptPreset {
  id: string;
  name: string;
  description: string;
  code: string;
}

export interface ScriptAddOptions {
  name?: string;
  position?: Vec3Tuple;
  localPosition?: Vec3Tuple;
  worldPosition?: Vec3Tuple;
  groundToFloor?: boolean;
  placeOnFloor?: boolean;
  floorY?: number;
  rotation?: Vec3Tuple;
  scale?: Vec3Tuple;
  /** Target exact dimensions in meters [widthX, heightY, depthZ] (or uniform number). Automatically divides by the asset's intrinsic base size (e.g. box=1.2m, cylinder=1.4m, sphere=1.5m, capsule=1.6m). */
  size?: Vec3Tuple | number;
  color?: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  clearcoat?: number;
  transmission?: number;
  opacity?: number;
  doubleSided?: boolean;
  wireframe?: boolean;
  flatShading?: boolean;
  texturePreset?: ProceduralTextureId;
  uvRepeatX?: number;
  uvRepeatY?: number;
  uvOffsetX?: number;
  uvOffsetY?: number;
  uvRotationDeg?: number;
  bumpScale?: number;
  uvAutoScale?: boolean;
  materialPreset?: MaterialPresetId;
  visible?: boolean;
  locked?: boolean;
  parent?: string | ScriptNodeHandle | null;
  parentSocket?: ObjectSocketId;
  lookAtTarget?: string | ScriptNodeHandle | null;
  pivotOffset?: Vec3Tuple;
  pivotAnchor?: PivotAnchorMode;
  jointLimits?: { min?: Vec3Tuple; max?: Vec3Tuple };
  limits?: { min?: Vec3Tuple; max?: Vec3Tuple };
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
  characterAction?: CharacterActionId;
  characterSpeed?: number;
  lipSyncEnabled?: boolean;
  lightColor?: string;
  lightIntensity?: number;
  lightDistance?: number;
  lightAngle?: number;
  lightCastShadow?: boolean;
  smoothPath?: boolean;
  relativeTo?: string | ScriptNodeHandle | null;
  relation?: AiRelativeRelation;
  gap?: number;
  align?: 'center' | 'min' | 'max' | 'floor';
  offset?: Vec3Tuple;
  callout?: Partial<Callout3DConfig>;
  counter?: Partial<Counter3DConfig>;
  flowArrow?: Partial<FlowArrow3DConfig>;
  pieChart?: Partial<PieChart3DConfig>;
}

export interface ScriptKeyframeOptions {
  position?: Vec3Tuple;
  deltaPosition?: Vec3Tuple;
  rotation?: Vec3Tuple;
  deltaRotation?: Vec3Tuple;
  scale?: Vec3Tuple;
  opacity?: number;
  emissiveIntensity?: number;
  color?: string;
  easing?: EasingType;
  cubicBezier?: [number, number, number, number];
  visible?: boolean;
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
}

export interface ScriptMeshOpOptions {
  faceSelector?: AiFaceSelector;
  distance?: number;
  ratio?: number;
  offset?: number;
  amount?: number;
  angle?: number;
  strength?: number;
  frequency?: number;
  vertexIds?: number[];
  autoCenter?: boolean;
}

export interface ScriptSculptOptions {
  radius?: number;
  strength?: number;
  mirrorX?: boolean;
  normal?: Vec3Tuple;
  worldSpace?: boolean;
}

export interface ScriptPaintStrokeOptions {
  color?: string;
  radius?: number;
  opacity?: number;
  hardness?: number;
  mode?: 'draw' | 'erase' | 'fill';
}

export interface ScriptNodeHandle {
  readonly id: string;
  readonly name: string;
  readonly assetKey: string;
  readonly object: THREE.Object3D | undefined;
  readonly meta: SceneNodeMeta | undefined;
  setPosition: (x: number, y: number, z: number) => ScriptNodeHandle;
  setWorldPosition: (x: number, y: number, z: number) => ScriptNodeHandle;
  getWorldPosition: () => Vec3Tuple;
  getWorldBounds: () => { min: Vec3Tuple; max: Vec3Tuple; center: Vec3Tuple; size: Vec3Tuple } | null;
  placeOnFloor: (floorY?: number) => ScriptNodeHandle;
  placeOnTopOf: (target: string | ScriptNodeHandle, gap?: number, offset?: Vec3Tuple) => ScriptNodeHandle;
  placeOnSurface: (
    target: string | ScriptNodeHandle,
    worldX?: number,
    worldZ?: number,
    gap?: number
  ) => ScriptNodeHandle;
  placeNextTo: (
    target: string | ScriptNodeHandle,
    side?: AiRelativeRelation,
    gap?: number,
    align?: 'center' | 'min' | 'max' | 'floor'
  ) => ScriptNodeHandle;
  alignWith: (
    target: string | ScriptNodeHandle,
    axis?: 'x' | 'y' | 'z' | 'xz' | 'xyz',
    mode?: 'center' | 'min' | 'max'
  ) => ScriptNodeHandle;
  setRotation: (x: number, y: number, z: number) => ScriptNodeHandle;
  setScale: (x: number, y?: number, z?: number) => ScriptNodeHandle;
  setSize: (w: number, h?: number, d?: number) => ScriptNodeHandle;
  setColor: (hex: string) => ScriptNodeHandle;
  setMaterial: (patch: Partial<StudioMaterialConfig>) => ScriptNodeHandle;
  applyMaterialPreset: (preset: MaterialPresetId) => ScriptNodeHandle;
  setVisible: (visible: boolean) => ScriptNodeHandle;
  setLocked: (locked: boolean) => ScriptNodeHandle;
  setParent: (
    parent: string | ScriptNodeHandle | null,
    preserveWorld?: boolean,
    socket?: ObjectSocketId
  ) => ScriptNodeHandle;
  add: (
    ...items: Array<string | ScriptNodeHandle | THREE.Object3D | ScriptAddOptions>
  ) => ScriptNodeHandle;
  addSocket: (
    socketName: string,
    localPosition: Vec3Tuple,
    localRotation?: Vec3Tuple
  ) => ScriptNodeHandle;
  getSockets: () => string[];
  connectTo: (
    target: string | ScriptNodeHandle,
    myAnchor?: UniversalAnchorName | string,
    targetAnchor?: UniversalAnchorName | string,
    gap?: number,
    offset?: Vec3Tuple
  ) => ScriptNodeHandle;
  attachToSocket: (
    target: string | ScriptNodeHandle,
    socket: ObjectSocketId,
    localOffset?: Vec3Tuple,
    localRotation?: Vec3Tuple
  ) => ScriptNodeHandle;
  attachToHand: (
    humanTarget: string | ScriptNodeHandle,
    side?: 'right' | 'left',
    localOffsetOrGrip?: Vec3Tuple | 'tool_down' | 'upright' | 'forward' | 'hold_center',
    localRotation?: Vec3Tuple,
    grip?: 'tool_down' | 'upright' | 'forward' | 'hold_center'
  ) => ScriptNodeHandle;
  aimAtWorld: (
    targetWorldPos: Vec3Tuple,
    localForwardAxis?: Vec3Tuple,
    opts?: { keyframeTime?: number; easing?: EasingType }
  ) => ScriptNodeHandle;
  setLookAt: (target: string | ScriptNodeHandle | null) => ScriptNodeHandle;
  autoAlignFacingToPath: (forwardAxis?: ForwardAxisId) => ScriptNodeHandle;
  shiftPivot: (mode: PivotAnchorMode | Vec3Tuple) => ScriptNodeHandle;
  setJointLimits: (limits: { min?: Vec3Tuple; max?: Vec3Tuple } | null) => ScriptNodeHandle;
  setAction: (action: CharacterActionId, speed?: number) => ScriptNodeHandle;
  setCamera: (target: Vec3Tuple, fov?: number) => ScriptNodeHandle;
  keyframe: (time: number, opts?: ScriptKeyframeOptions) => ScriptNodeHandle;
  moveBy: (
    time: number,
    delta: Vec3Tuple,
    opts?: Omit<ScriptKeyframeOptions, 'position' | 'deltaPosition'>
  ) => ScriptNodeHandle;
  applyMotionPreset: (preset: MotionPresetId, durationSec?: number) => ScriptNodeHandle;
  animateSwing: (
    axis: 'x' | 'y' | 'z',
    minDeg: number,
    maxDeg: number,
    opts?: {
      cycles?: number;
      startTime?: number;
      duration?: number;
      easing?: EasingType;
      relative?: boolean;
    }
  ) => ScriptNodeHandle;
  animateRoll: (
    axis: 'x' | 'y' | 'z',
    distanceMeters: number,
    radiusMeters?: number,
    opts?: { startTime?: number; duration?: number }
  ) => ScriptNodeHandle;
  animateFollowPath: (
    points3D: Vec3Tuple[],
    opts?: {
      startTime?: number;
      duration?: number;
      steps?: number;
      alignYaw?: boolean;
      forwardAxis?: ForwardAxisId;
      bankFactor?: number;
      easing?: EasingType;
    }
  ) => ScriptNodeHandle;
  animateSpring: (
    prop: 'position' | 'rotation' | 'scale',
    to: Vec3Tuple,
    opts?: {
      from?: Vec3Tuple;
      startTime?: number;
      duration?: number;
      frequency?: number;
      damping?: number;
      samples?: number;
    }
  ) => ScriptNodeHandle;
  animateSquashBounce: (opts?: {
    height?: number;
    startTime?: number;
    duration?: number;
    bounces?: number;
    damping?: number;
    squash?: number;
    anticipation?: number;
  }) => ScriptNodeHandle;
  animateWave: (opts?: {
    axis?: 'x' | 'y' | 'z';
    amp?: number;
    freq?: number;
    phase?: number;
    startTime?: number;
    duration?: number;
    samples?: number;
  }) => ScriptNodeHandle;
  heightAt?: (x: number, z: number) => number;
  setSmoothPath: (enabled: boolean) => ScriptNodeHandle;
  clearKeyframes: () => ScriptNodeHandle;
  meshOp: (op: MeshOperationId, opts?: ScriptMeshOpOptions) => ScriptNodeHandle;
  sculpt: (brush: SculptBrushMode, point: Vec3Tuple, opts?: ScriptSculptOptions) => ScriptNodeHandle;
  projectUv: (mode: UvProjectionMode) => ScriptNodeHandle;
  packUv: (padding?: number) => ScriptNodeHandle;
  fitUv: (padding?: number, preserveAspect?: boolean) => ScriptNodeHandle;
  paintFill: (color: string) => ScriptNodeHandle;
  paintStroke: (
    u0: number,
    v0: number,
    u1?: number,
    v1?: number,
    opts?: ScriptPaintStrokeOptions
  ) => ScriptNodeHandle;
  paintReset: () => ScriptNodeHandle;
  applyGeometryNodes: (cfgOrPreset: GeometryNodesPresetId | AiGeometryNodesSpec) => ScriptNodeHandle;
  duplicate: (offset?: Vec3Tuple, newName?: string) => ScriptNodeHandle | null;
  joinWith: (others: string | ScriptNodeHandle | Array<string | ScriptNodeHandle>) => ScriptNodeHandle;
  remove: () => void;
}

export interface ScriptHostContext {
  initialNodes: SceneNodeMeta[];
  selectedIds: string[];
  duration?: number;
  cursor3D?: Vec3Tuple;
  isSoftwareGl: boolean;
  maxAniso: number;
  clearViewport: () => void;
  registerObject: (id: string, obj: THREE.Object3D) => void;
  removeObject: (id: string) => void;
  getObject: (id: string) => THREE.Object3D | undefined;
  setObjectParent: (
    childId: string,
    parentId: string | null,
    preserveWorld?: boolean,
    socket?: ObjectSocketId
  ) => { position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple } | null;
  shiftObjectPivotToWorld: (
    id: string,
    worldPoint: Vec3Tuple
  ) => { position: Vec3Tuple; pivotDelta: Vec3Tuple } | null;
  getObjectLocalBounds: (
    id: string
  ) => { min: Vec3Tuple; max: Vec3Tuple; center: Vec3Tuple } | null;
  syncLightProps: (obj: THREE.Object3D, node: SceneNodeMeta) => void;
  commitNodes: (nodes: SceneNodeMeta[], selectedIds: string[]) => void;
  setDuration: (sec: number) => void;
  setCurrentTime: (sec: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setEnvironment: (preset: EnvironmentPreset) => void;
  setLightingConfig?: (patch: Partial<SceneLightingConfig>) => void;
  setCompositingConfig?: (patch: Partial<CompositingConfig>) => void;
  setGeometryNodesConfig?: (cfg: AiGeometryNodesSpec) => void;
  setWorkspace?: (ws: BlenderWorkspaceId) => void;
  setStudioMode?: (mode: StudioMode) => void;
  setEditSubMode?: (sub: EditSubMode) => void;
  setTransformMode?: (mode: TransformMode) => void;
  setCameraViewMode: (mode: CameraViewMode) => void;
  setCameraPreset?: (preset: CameraPresetId) => void;
  focusObject?: (id: string) => void;
  setCursor3D?: (pos: Vec3Tuple) => void;
  setMirrorX?: (enabled: boolean) => void;
  setSnapGrid?: (enabled: boolean) => void;
  setShowGrid?: (enabled: boolean) => void;
  setShowMotionPath?: (enabled: boolean) => void;
  setShowSafeZone?: (enabled: boolean) => void;
  setLoopPlayback?: (enabled: boolean) => void;
  setAutoKey?: (enabled: boolean) => void;
  setZenMode?: (enabled: boolean) => void;
  setSculptBrushState?: (patch: { brush?: SculptBrushMode; radius?: number; strength?: number }) => void;
  setPaintBrushState?: (patch: Partial<TexturePaintBrushConfig>) => void;
  setScreenPreview: (preview: ScreenPreviewId) => void;
  setEffectsConfig: (patch: Partial<SceneEffectsConfig>) => void;
  addAudioClip: (clip: AudioClip) => void;
  addBundledSfx?: (sfxId: string, startTime?: number, volume?: number) => boolean;
  setSubtitleConfig?: (patch: Partial<SubtitleConfig>) => void;
  addSubtitle: (cue: SubtitleCue) => void;
  clearSubtitles: () => void;
  loadGlbModel?: (
    nodeId: string,
    url: string,
    options?: {
      maxDim?: number;
      clip?: string;
      speed?: number;
      loop?: boolean;
      autoRigHumanoid?: boolean;
      characterAction?: CharacterActionId;
      characterSpeed?: number;
    }
  ) => void;
  capturePng?: () => void;
  openVideoExport?: () => void;
  requestRender: () => void;
}

export interface ScriptDiagnosticSummary {
  severity: 'warn' | 'info';
  code: string;
  nodeId?: string;
  nodeName?: string;
  message: string;
}

export interface ScriptExecutionResult {
  ok: boolean;
  durationMs: number;
  logs: ScriptLogEntry[];
  createdCount: number;
  removedCount: number;
  totalNodes: number;
  calledResolveOverlaps?: boolean;
  protectedNodeIds?: string[];
  topologySummary?: {
    customMeshCount: number;
    repairedCount: number;
    totalTriangles: number;
    warningCount: number;
  };
  diagnostics?: ScriptDiagnosticSummary[];
  errorMessage?: string;
  errorLine?: number;
}

const STORAGE_KEY = 'kinetix_user_scripts_v1';

const MAX_SCRIPT_OBJECTS = 400;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function nowTimeLabel(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function formatArg(val: unknown): string {
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val instanceof Error) return val.message;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function toVec3(v: unknown, fallback: Vec3Tuple): Vec3Tuple {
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

function resolveId(target: string | ScriptNodeHandle | null | undefined): string | null {
  if (!target) return null;
  if (typeof target === 'string') return target;
  return target.id;
}

export function loadSavedScripts(): SavedUserScript[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s) => s && typeof s.id === 'string' && typeof s.code === 'string');
  } catch {
    return [];
  }
}

export function saveSavedScripts(scripts: SavedUserScript[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scripts));
  } catch {
    // ignore storage quota errors
  }
}

export const SCRIPT_PRESETS: ScriptPreset[] = [
  {
    id: 'parallax_sunset',
    name: 'Animasi Paralaks Senja (Side-Scroll)',
    description: 'Paralaks mulus searah 5 kecepatan berbeda (awan, gunung, bukit, pinus, marka & lampu depan)',
    code: `// Animasi Paralaks Side-Scrolling 5-Layer (kecepatan beda per kedalaman)
kx.clear();
kx.setEnvironment('sunset_world');
const dur = 8;
kx.setDuration(dur);

// Helper menggeser objek secara linear searah ke kiri
function scrollLayer(obj, x0, y, z, shiftX, rot = [0, 0, 0]) {
  obj.keyframe(0, { position: [x0, y, z], rotation: rot, easing: 'linear' });
  obj.keyframe(dur, { position: [x0 - shiftX, y, z], rotation: rot, easing: 'linear' });
}

// Jalan & dataran
kx.add('box', { name: 'Jalan', position: [0, -0.06, 0], scale: [80, 0.12, 4.4], color: '#1b1e29', roughness: 0.85 });
kx.add('box', { name: 'Trotoar', position: [0, -0.02, -2.5], scale: [80, 0.18, 0.9], color: '#2b2538', roughness: 0.9 });
kx.add('box', { name: 'Dataran', position: [0, -0.18, -14], scale: [110, 0.14, 26], color: '#2a1f36', roughness: 0.96 });

// LAYER 1 (Paling Jauh, geser super lambat: 1 - 2 unit)
const sun = kx.add('sphere', {
  name: 'Matahari',
  position: [4.6, 6.2, -26],
  scale: [4.2, 4.2, 0.4],
  color: '#fef08a',
  emissive: '#fb923c',
  emissiveIntensity: 1.85,
});
scrollLayer(sun, 4.6, 6.2, -26, 1.0);

const awan1 = kx.add('sphere', { name: 'Awan_1', position: [-5.5, 8.2, -22], scale: [5.4, 0.85, 0.6], color: '#fed7aa', emissive: '#fdba74', emissiveIntensity: 0.35 });
scrollLayer(awan1, -5.5, 8.2, -22, 2.0);
const awan2 = kx.add('sphere', { name: 'Awan_2', position: [11.2, 7.6, -23], scale: [6.2, 0.95, 0.6], color: '#fecdd3', emissive: '#fda4af', emissiveIntensity: 0.3 });
scrollLayer(awan2, 11.2, 7.6, -23, 2.2);

// LAYER 2 (Gunung Jauh, geser lambat: 3.8 unit)
[[-9, 3.2, -17.5, 13, 6.8, '#7a4b6b'], [2.5, 4.3, -18.2, 15.5, 8.8, '#87516e'], [14.8, 3.5, -17.2, 14, 7.4, '#704464']].forEach((m, i) => {
  const g = kx.add('cone', { name: \`Gunung_\${i + 1}\`, position: [m[0], m[1], m[2]], scale: [m[3], m[4], 1.8], color: m[5], roughness: 0.96 });
  scrollLayer(g, m[0], m[1], m[2], 3.8);
});

// LAYER 3 (Bukit & Turbin, geser sedang: 9 unit)
[[-2, -0.3, -11.2, 12, 3.4, '#472d4c'], [13.5, -0.2, -11.5, 13, 3.8, '#3f2847']].forEach((b, i) => {
  const bk = kx.add('sphere', { name: \`Bukit_\${i + 1}\`, position: [b[0], b[1], b[2]], scale: [b[3], b[4], 2.2], color: b[5], roughness: 0.96 });
  scrollLayer(bk, b[0], b[1], b[2], 9.0);
});
scrollLayer(kx.add('wind_turbine', { name: 'Turbin_1', scale: [0.65, 0.65, 0.65] }), 1.5, 1.5, -10.4, 9.0);
scrollLayer(kx.add('lighthouse', { name: 'Mercusuar', scale: [0.58, 0.58, 0.58] }), 11.8, 1.6, -10.6, 9.0);

// LAYER 4 (Pinus Tepi Jalan, geser cepat: 18 unit)
[-6, 1, 8, 15, 22, 29].forEach((x, i) => {
  const z = i % 2 === 0 ? -4.1 : -4.8;
  const s = i % 2 === 0 ? 1.1 : 0.9;
  const p = kx.add('pine_diorama', { name: \`Pinus_\${i + 1}\`, scale: [s, s * 1.12, s] });
  scrollLayer(p, x, 0, z, 18.0, [0, i * 0.8, 0]);
});

// Marka jalan melesat (28 unit)
[-8, -2, 4, 10, 16, 22, 28, 34].forEach((x, i) => {
  const mk = kx.add('box', { name: \`Marka_\${i + 1}\`, scale: [2.4, 0.02, 0.18], color: '#fef3c7', emissive: '#fde68a', emissiveIntensity: 0.4 });
  scrollLayer(mk, x, 0.01, 0.1, 28.0);
});

// SUBJEK UTAMA: Mobil diam di frame samping dengan suspensi memantul halus
const mobil = kx.add('sports_coupe', { name: 'Mobil_Utama', position: [-1.5, 0.04, 0], rotation: [0, Math.PI / 2, 0], scale: [0.95, 0.95, 0.95] });
for (let t = 0; t <= dur; t += 2) {
  const bob = t % 4 === 0 ? 0.035 : 0.075;
  mobil.keyframe(t, { position: [-1.4 + (t % 4 === 0 ? -0.15 : 0.25), bob, 0], rotation: [0, Math.PI / 2, t % 4 === 0 ? 0.008 : -0.009], easing: 'easeInOut' });
}

// LAYER 5 (Foreground paling dekat, melesat paling cepat: 38 unit)
[-4, 10, 24, 38].forEach((x, i) => {
  const l = kx.add('street_lamp', { name: \`Lampu_FG_\${i + 1}\`, scale: [1.15, 1.15, 1.15] });
  scrollLayer(l, x, 0, 3.1, 38.0, [0, Math.PI, 0]);
});

// Kamera Side-View Stabil
const cam = kx.addCamera({ name: 'Kamera_Paralaks', position: [0, 1.55, 8.8], cameraTarget: [0, 1.65, -2], cameraFov: 38 });
cam.keyframe(0, { position: [0, 1.52, 8.8], cameraTarget: [0, 1.65, -2], cameraFov: 38 });
cam.keyframe(4, { position: [0, 1.68, 8.5], cameraTarget: [0.2, 1.72, -2], cameraFov: 37 });
cam.keyframe(8, { position: [0, 1.52, 8.8], cameraTarget: [0, 1.65, -2], cameraFov: 38 });

kx.setCameraMode('director');
kx.setTime(0);
kx.play();
print('Paralaks side-scrolling 5 kecepatan siap!');
`,
  },
  {
    id: 'wave_grid',
    name: 'Grid Kubus Gelombang (Animasi)',
    description: 'Membuat 5×5 kubus prosedural dengan animasi gelombang & gradasi warna',
    code: `// Grid Kubus Gelombang 5x5 — tekan Ctrl+Enter untuk menjalankan
kx.clear();
kx.setEnvironment('studio_dark');
kx.setDuration(6);

const size = 5;
const gap = 1.25;
const offset = ((size - 1) * gap) / 2;
const groupItems = [];

for (let gx = 0; gx < size; gx++) {
  for (let gz = 0; gz < size; gz++) {
    const x = gx * gap - offset;
    const z = gz * gap - offset;
    const dist = Math.hypot(x, z);
    const hue = Math.round(28 + dist * 28) % 360;
    const color = '#' + new THREE.Color().setHSL(hue / 360, 0.85, 0.56).getHexString();

    const cube = kx.add('box', {
      name: \`Kubus_\${gx}_\${gz}\`,
      position: [x, 0.5, z],
      scale: [0.85, 0.85, 0.85],
      color,
      roughness: 0.25,
      metalness: 0.35,
    });

    // Keyframe gelombang naik-turun
    for (let step = 0; step <= 6; step++) {
      const t = step;
      const h = 0.7 + Math.sin(t * 1.05 - dist * 0.9) * 0.55;
      cube.keyframe(t, {
        position: [x, h * 0.6 + 0.3, z],
        scale: [0.85, Math.max(0.25, h * 1.4), 0.85],
        rotation: [0, (t / 6) * Math.PI * 0.5, 0],
        easing: 'easeInOut',
      });
    }
    groupItems.push(cube);
  }
}

kx.group('Gelombang_Kubus', groupItems);
const cam = kx.addCamera({
  name: 'Kamera Wave',
  position: [7.5, 6.2, 7.5],
  cameraTarget: [0, 0.8, 0],
  cameraFov: 44,
});
cam.keyframe(0, { position: [7.5, 6.2, 7.5], cameraTarget: [0, 0.8, 0] });
cam.keyframe(3, { position: [-6.5, 5.4, 8.2], cameraTarget: [0, 0.9, 0] });
cam.keyframe(6, { position: [7.5, 6.2, 7.5], cameraTarget: [0, 0.8, 0] });

kx.setCameraMode('director');
kx.setTime(0);
kx.play();
print('Berhasil membuat', groupItems.length, 'kubus gelombang!');
`,
  },
  {
    id: 'spiral_stairs',
    name: 'Tangga Spiral Arsitektur',
    description: '24 anak tangga melingkar + tiang tengah + lampu sorot',
    code: `// Tangga Spiral 3D Prosedural
kx.clear();
kx.setEnvironment('studio_dark');
kx.setDuration(6);

const steps = 24;
const radius = 1.65;
const stepHeight = 0.24;

// Tiang pusat
kx.add('cylinder', {
  name: 'Tiang_Pusat',
  position: [0, (steps * stepHeight) / 2, 0],
  scale: [0.42, steps * stepHeight * 0.72, 0.42],
  color: '#94a3b8',
  metalness: 0.85,
  roughness: 0.22,
});

const anakTangga = [];
for (let i = 0; i < steps; i++) {
  const angle = i * 0.34;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const y = i * stepHeight + 0.15;
  const color = '#' + new THREE.Color().setHSL(0.08 + (i / steps) * 0.48, 0.78, 0.55).getHexString();

  const s = kx.add('box', {
    name: \`Tangga_\${i + 1}\`,
    position: [x, y, z],
    rotation: [0, -angle, 0],
    scale: [2.1, 0.14, 0.68],
    color,
    roughness: 0.3,
    metalness: 0.25,
  });
  anakTangga.push(s);
}

kx.group('Tangga_Spiral', anakTangga);
kx.addLight('point_light', {
  name: 'Lampu Puncak',
  position: [0, steps * stepHeight + 1.8, 0],
  lightColor: '#fbbf24',
  lightIntensity: 8,
});

kx.setCameraMode('orbit');
print('Tangga spiral selesai:', steps, 'anak tangga.');
`,
  },
  {
    id: 'data_chart_reels',
    name: 'Infografis Grafik Data 9:16',
    description: 'Buat grafik batang 3D langsung dari array data + Callout & Counter',
    code: `// Generator Infografis Grafik Batang 9:16 Reels
kx.clear();
kx.setEnvironment('studio_dark');
kx.setPreview('social_9_16');
kx.setDuration(6);

const data = [
  { label: '2022', nilai: 28, warna: '#64748b' },
  { label: '2023', nilai: 45, warna: '#38bdf8' },
  { label: '2024', nilai: 68, warna: '#a78bfa' },
  { label: '2025', nilai: 92, warna: '#34d399' },
];

// Alas papan
kx.add('box', {
  name: 'Alas_Grafik',
  position: [0, 0.08, 0],
  scale: [5.4, 0.16, 1.8],
  color: '#1e293b',
  roughness: 0.4,
  metalness: 0.5,
});

data.forEach((item, i) => {
  const x = (i - (data.length - 1) / 2) * 1.2;
  const maxH = (item.nilai / 100) * 3.4;

  const bar = kx.add('box', {
    name: \`Bar_\${item.label}\`,
    position: [x, 0.2, 0],
    scale: [0.75, 0.1, 0.75],
    color: item.warna,
    roughness: 0.22,
    metalness: 0.3,
  });

  const tStart = 0.4 + i * 0.5;
  bar.keyframe(0, { position: [x, 0.2, 0], scale: [0.75, 0.08, 0.75] });
  bar.keyframe(tStart, { position: [x, 0.2, 0], scale: [0.75, 0.08, 0.75] });
  bar.keyframe(tStart + 0.9, {
    position: [x, maxH / 2 + 0.16, 0],
    scale: [0.75, maxH, 0.75],
    easing: 'easeOut',
  });

  kx.addSfx('pop', tStart, 0.65);
});

kx.addCounter('PERTUMBUHAN 2025', 28, 92, {
  position: [0, 4.35, 0],
  suffix: '%',
  startTime: 0.5,
  endTime: 3.4,
  accentColor: '#34d399',
});

kx.addCallout('NAIK +228%', 'Data dibuat otomatis lewat Script', {
  position: [1.8, 3.35, 0.55],
  scale: [0.68, 0.68, 0.68],
  accentColor: '#fbbf24',
});

const cam = kx.addCamera({
  position: [0, 2.8, 7.4],
  cameraTarget: [0, 2.0, 0],
  cameraFov: 44,
});
cam.keyframe(0, { position: [-1.4, 2.3, 7.6], cameraTarget: [0, 1.9, 0] });
cam.keyframe(6, { position: [1.4, 3.0, 6.8], cameraTarget: [0, 2.2, 0] });

kx.setCameraMode('director');
kx.play();
print('Infografis dibuat dari', data.length, 'baris data + SFX pop!');
`,
  },
  {
    id: 'dna_helix',
    name: 'Helix DNA 3D (Berputar)',
    description: 'Untai ganda DNA dengan bola atom & penghubung dalam grup berputar',
    code: `// Untai Ganda DNA 3D Prosedural
kx.clear();
kx.setEnvironment('night_world');
kx.setDuration(8);

const pairs = 18;
const radius = 1.15;
const pitch = 0.28;
const parts = [];

for (let i = 0; i < pairs; i++) {
  const a = i * 0.45;
  const y = i * pitch + 0.4;
  const x1 = Math.cos(a) * radius;
  const z1 = Math.sin(a) * radius;
  const x2 = -x1;
  const z2 = -z1;

  parts.push(
    kx.add('sphere', {
      name: \`AtomA_\${i}\`,
      position: [x1, y, z1],
      scale: [0.24, 0.24, 0.24],
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.6,
    }),
    kx.add('sphere', {
      name: \`AtomB_\${i}\`,
      position: [x2, y, z2],
      scale: [0.24, 0.24, 0.24],
      color: '#fb7185',
      emissive: '#e11d48',
      emissiveIntensity: 0.6,
    }),
    kx.add('cylinder', {
      name: \`Ikatan_\${i}\`,
      position: [0, y, 0],
      rotation: [0, -a, Math.PI / 2],
      scale: [0.09, radius * 1.45, 0.09],
      color: i % 2 === 0 ? '#fbbf24' : '#34d399',
      roughness: 0.3,
    })
  );
}

const dna = kx.group('DNA_Helix', parts);
dna.keyframe(0, { rotation: [0, 0, 0] });
dna.keyframe(8, { rotation: [0, Math.PI * 2, 0], easing: 'linear' });

kx.setEffects({ particlePreset: 'dust', particleIntensity: 0.8 });
kx.setTime(0);
kx.play();
print('DNA Helix dibuat dengan', parts.length, 'komponen!');
`,
  },
  {
    id: 'custom_mesh_torus',
    name: 'Mesh Geometri Custom (THREE)',
    description: 'Membuat permukaan gelombang 3D langsung dari THREE.PlaneGeometry',
    code: `// Membuat Mesh Geometri Custom (mirip bmesh di Blender)
kx.clear();
kx.setEnvironment('studio_dark');

const geo = new THREE.PlaneGeometry(8, 8, 36, 36);
geo.rotateX(-Math.PI / 2);

const pos = geo.attributes.position;
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i);
  const z = pos.getZ(i);
  const r = Math.hypot(x, z);
  const y = Math.cos(r * 1.6) * Math.exp(-r * 0.22) * 1.4 + 0.8;
  pos.setY(i, y);
}
geo.computeVertexNormals();

kx.addCustomMesh(geo, {
  name: 'Gelombang_Riak_Air',
  color: '#38bdf8',
  roughness: 0.18,
  metalness: 0.55,
  doubleSided: true,
});

print('Mesh custom dibuat dengan', pos.count, 'vertex!');
`,
  },
  {
    id: 'blender_bpy_style',
    name: 'Contoh Gaya Blender (bpy.ops)',
    description: 'Sintaks ringan mirip Blender Python API untuk membuat objek cepat',
    code: `// Alias gaya Blender (bpy.ops.mesh)
kx.clear();
kx.setEnvironment('studio_dark');

bpy.ops.mesh.primitive_cube_add({
  name: 'Alas_Cube',
  location: [0, 0.25, 0],
  scale: [4, 0.4, 4],
  color: '#334155',
});

bpy.ops.mesh.primitive_uv_sphere_add({
  name: 'Bola_Emas',
  location: [0, 1.35, 0],
  scale: [1, 1, 1],
  color: '#f59e0b',
  metalness: 0.9,
  roughness: 0.15,
});

for (let i = 0; i < 6; i++) {
  const a = (i / 6) * Math.PI * 2;
  bpy.ops.mesh.primitive_cone_add({
    name: \`Pilar_\${i + 1}\`,
    location: [Math.cos(a) * 1.5, 0.95, Math.sin(a) * 1.5],
    scale: [0.35, 0.9, 0.35],
    color: '#38bdf8',
  });
}

print('Total objek di scene:', kx.list().length);
print('Daftar aset tersedia:', kx.assets().slice(0, 8).join(', '), '...');
`,
  },
  {
    id: 'procedural_terrain_biome',
    name: 'Bioma Pegunungan & Hutan Prosedural',
    description: 'Terrain Ridged FBM + danau water PBR + scatter pohon L-System & kristal di lereng bukit',
    code: `// Bioma Pegunungan, Danau & Hutan L-System Prosedural
kx.clear();
kx.setEnvironment('daylight_world');
kx.setDuration(8);

// 1. Medan Ridged FBM dengan pewarnaan elevasi otomatis
const terrain = kx.addTerrain({
  name: 'Pegunungan_Utama',
  sizeX: 22,
  sizeZ: 22,
  segmentsX: 56,
  segmentsZ: 56,
  height: 4.2,
  frequency: 0.16,
  noiseType: 'ridged',
  islandFalloff: 0.45,
  seed: 2025,
  colorLow: '#2d5a3c',
  colorMid: '#64748b',
  colorHigh: '#f8fafc',
  roughness: 0.88,
});

// 2. Permukaan danau reflektif dengan tekstur riak air
kx.add('plane_2d', {
  name: 'Danau_Kaca',
  position: [0, 0.42, 0],
  scale: [12.5, 1, 12.5],
  materialPreset: 'water',
  uvRepeatX: 4,
  uvRepeatY: 4,
});

// 3. Sebar 14 pohon L-System prosedural hanya di lereng landai di atas permukaan air
const trees = kx.scatterOn(
  terrain,
  14,
  (i, pos, _n, rng) => {
    const t = kx.addTree({
      name: \`Pohon_LSystem_\${i + 1}\`,
      seed: 100 + i * 37,
      height: 1.8 + rng() * 1.4,
      branches: 3,
      depth: 3,
      leafColor: i % 3 === 0 ? '#15803d' : '#22c55e',
    });
    return t;
  },
  { seed: 777, minSlopeY: 0.78, margin: 1.5, alignNormal: false }
);

// 4. Stagger goyang angin halus tiap pohon
kx.stagger(trees, 0.15, (tree, i) => {
  tree.animateWave({ axis: 'z', amp: 0.04, freq: 1.2, phase: i * 0.7, duration: 8 });
});

// 5. Sebar 6 gugus kristal di dekat puncak
kx.scatterOn(
  terrain,
  6,
  (i) =>
    kx.addCrystal({
      name: \`Kristal_\${i + 1}\`,
      clusters: 3,
      height: 0.85,
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.55,
      roughness: 0.15,
    }),
  { seed: 999, alignNormal: true, margin: 3 }
);

const cam = kx.addCamera({
  name: 'Kamera_Bioma',
  position: [13, 8.5, 14],
  cameraTarget: [0, 1.8, 0],
  cameraFov: 44,
});
cam.keyframe(0, { position: [13, 8.5, 14], cameraTarget: [0, 1.8, 0] });
cam.keyframe(8, { position: [-10, 7.2, 15], cameraTarget: [0, 2.0, 0], easing: 'easeInOut' });
kx.setCameraMode('director');
kx.play();
print('Bioma prosedural selesai dibuat dengan', kx.list().length, 'objek.');
`,
  },
  {
    id: 'procedural_gear_helix',
    name: 'Mekanik Gear Train & Menara Helix',
    description: 'Roda gigi bertaut rasio presisi, menara double-helix, dan pola array phyllotaxis',
    code: `// Mekanik Roda Gigi & Patung Kinetik Prosedural
kx.clear();
kx.setEnvironment('studio_dark');
kx.setDuration(6);

// Alas plinth hex cyber
kx.add('cylinder', {
  name: 'Alas_Mekanik',
  position: [0, 0.15, 0],
  size: [6.8, 0.3, 6.8],
  materialPreset: 'hex_cyber',
  uvRepeatX: 3,
  uvRepeatY: 3,
});

// Gear 1 (18 gigi, krom)
const g1 = kx.addGear({
  name: 'Gear_Utama',
  teeth: 18,
  outerRadius: 1.2,
  innerRadius: 0.96,
  thickness: 0.28,
  position: [-1.02, 1.55, 0],
  materialPreset: 'chrome',
});
g1.keyframe(0, { rotation: [0, 0, 0], easing: 'linear' });
g1.keyframe(6, { rotation: [0, 0, Math.PI * 2], easing: 'linear' });

// Gear 2 (12 gigi, emas — rasio putar -1.5x berlawanan arah!)
const g2 = kx.addGear({
  name: 'Gear_Penggerak',
  teeth: 12,
  outerRadius: 0.84,
  innerRadius: 0.64,
  thickness: 0.28,
  position: [0.82, 1.55, 0],
  rotation: [0, 0, Math.PI / 12],
  materialPreset: 'gold',
});
g2.keyframe(0, { rotation: [0, 0, Math.PI / 12], easing: 'linear' });
g2.keyframe(6, { rotation: [0, 0, Math.PI / 12 - Math.PI * 3], easing: 'linear' });

// Double Helix di tengah belakang
const helix = kx.addHelix({
  name: 'Double_Helix',
  radius: 0.72,
  height: 3.8,
  turns: 3.5,
  tubeRadius: 0.08,
  doubleHelix: true,
  taperTop: 0.65,
  position: [0, 0.3, -2.0],
  color: '#38bdf8',
  emissive: '#0284c7',
  emissiveIntensity: 0.45,
});
helix.keyframe(0, { rotation: [0, 0, 0], easing: 'linear' });
helix.keyframe(6, { rotation: [0, Math.PI * 2, 0], easing: 'linear' });

// Pola Fibonacci Phyllotaxis di sekeliling alas
const nodeUnit = kx.addCrystal({
  name: 'Pilar_Phyllo',
  radius: 0.14,
  height: 0.6,
  sides: 6,
  color: '#fbbf24',
  metalness: 0.85,
  roughness: 0.2,
});
kx.addArray(nodeUnit, {
  mode: 'phyllotaxis',
  count: 14,
  spacing: 0.55,
  heightStep: 0.04,
  alignToCenter: true,
});
nodeUnit.remove();

kx.addCamera({
  name: 'Kamera_Mekanik',
  position: [4.2, 3.2, 6.2],
  cameraTarget: [0, 1.5, -0.5],
  cameraFov: 42,
});
kx.setCameraMode('director');
kx.play();
`,
  },
  {
    id: 'disney_12_principles_bounce',
    name: 'Animasi 12 Prinsip (Squash & Follow-Through)',
    description: 'Lompatan bola ber-volume konstan (anticipation, squash-stretch) + stagger wave pilar',
    code: `// Demo 12 Prinsip Animasi: Anticipation, Squash & Stretch, Follow-Through & Arcs
kx.clear();
kx.useStandardUnits();
kx.setEnvironment('studio_light');
kx.setDuration(4);

// Panggung bersih
kx.add('box', {
  name: 'Panggung',
  position: [0, -0.05, 0],
  scale: [12, 0.1, 8],
  materialPreset: 'terrazzo',
  uvRepeatX: 3,
  uvRepeatY: 2,
});

// Karakter bola utama dengan pivot dasar agar squash menekan tepat di lantai Y=0
const hero = kx.add('sphere', {
  name: 'Karakter_Bola',
  position: [0, 0, 0],
  scale: [0.85, 0.85, 0.85],
  pivotAnchor: 'bottom',
  color: '#f59e0b',
  roughness: 0.18,
  clearcoat: 0.9,
});
hero.animateSquashBounce({
  height: 2.4,
  startTime: 0.2,
  duration: 3.0,
  bounces: 3,
  damping: 0.58,
  squash: 0.32,
  anticipation: 0.25,
});

// Secondary Action / Stagger Follow-Through pada pilar belakang
const pillars = [];
for (let i = 0; i < 7; i++) {
  const x = (i - 3) * 1.1;
  const p = kx.add('capsule', {
    name: \`Pilar_\${i + 1}\`,
    position: [x, 0.55, -2.4],
    scale: [0.35, 1.1, 0.35],
    color: '#0ea5e9',
    roughness: 0.28,
  });
  pillars.push(p);
}
kx.stagger(pillars, 0.12, (p, _i, t0) => {
  p.animateSpring('scale', [0.35, 1.65, 0.35], {
    from: [0.35, 1.1, 0.35],
    startTime: t0 + 0.3,
    duration: 1.5,
    frequency: 3.6,
    damping: 0.38,
  });
});

kx.addSfx('pop', 0.45, 0.7);
kx.addSfx('pop', 1.45, 0.55);
kx.addSfx('ding', 2.2, 0.45);

kx.addCamera({
  name: 'Kamera_Animasi',
  position: [3.2, 2.2, 6.2],
  cameraTarget: [0, 1.1, -0.5],
  cameraFov: 40,
});
kx.setCameraMode('director');
kx.play();
`,
  },
];

export const SCRIPT_API_DOCS: Array<{ sig: string; desc: string }> = [
  { sig: 'kx.clear()', desc: 'Hapus semua objek di scene aktif' },
  { sig: "kx.add('box', { name, position, rotation, size: [w,h,d], scale, color, texturePreset, bumpScale, uvRepeatX/Y, materialPreset, ... })", desc: 'Tambah aset bawaan dengan PBR, bump map & UV tiling presisi' },
  { sig: 'kx.rng(seed) / kx.noise2D(x,y,seed) / kx.noise3D(x,y,z,seed) / kx.fbm(x,y,opts) / kx.voronoi(x,y,opts)', desc: 'PRNG deterministik & fungsi noise prosedural (FBM, Voronoi F1/F2/edge)' },
  { sig: "kx.addTerrain({ sizeX, sizeZ, height, frequency, noiseType:'fbm'|'ridged'|'voronoi', terraceSteps, islandFalloff, seed })", desc: 'Buat medan 3D prosedural dengan vertex gradient & metode .heightAt(x, z)' },
  { sig: 'kx.addGear(opts) / kx.addHelix(opts) / kx.addArch(opts) / kx.addCrystal(opts) / kx.addTree(opts)', desc: 'Generator 3D prosedural: roda gigi, helix/DNA, lengkungan, kristal, & pohon L-System' },
  { sig: 'kx.addSweep(profile2D, path3D, { twistDeg, taperStart, taperEnd, steps, closedCaps })', desc: 'Sapukan profil 2D sepanjang kurva 3D (parallel-transport bebas puntir liar)' },
  { sig: "kx.addArray(obj, { mode:'radial'|'linear'|'grid'|'spiral'|'phyllotaxis', count, radius, spacing, cols, heightStep, jitter })", desc: 'Gandakan objek dalam pola prosedural radial, grid, spiral, atau Fibonacci' },
  { sig: 'kx.scatterOn(surfaceObj, count, builderOrAssetKey, { seed, alignNormal, minScale, maxScale, minSlopeY, margin })', desc: 'Sebar objek tepat di puncak permukaan/terrain tanpa melayang atau miring berlebih' },
  { sig: 'kx.addCustomMesh(THREE.BufferGeometry, opts?)', desc: 'Buat objek dari geometri Three.js prosedural (dengan validasi & perbaikan topologi otomatis)' },
  { sig: 'kx.addLoft(profiles, opts?)', desc: 'Bangun mesh organik mulus dari 2+ penampang profil ([{ y, rx, rz, offsetX, offsetZ }] atau loop titik 3D)' },
  { sig: 'kx.addParametricSurface((u,v)=>[x,y,z], segU?, segV?, opts?)', desc: 'Bangun mesh permukaan matematis parametrik f(u,v)->[x,y,z] lengkap dengan UV & normal' },
  { sig: "kx.addSketch('extrude3d'|'lathe3d'|'tube3d'|'shape2d', [{x,y}], opts?)", desc: 'Buat mesh dari profil sketsa 2D ke 3D' },
  { sig: "kx.addPolyPen([[x,y,z], ...], 'tube'|'wall'|'polygon'|'lathe', param?, opts?)", desc: 'Bangun mesh langsung dari titik garis 3D' },
  { sig: "kx.addGeometryNodes('procedural_terrain'|'precision_gear'|'phyllotaxis_tower'|'voronoi_crystal'|..., opts?)", desc: 'Buat objek prosedural via Geometry Nodes (13 shape + 10 preset)' },
  { sig: 'kx.addCamera({ position, cameraTarget, cameraFov })', desc: 'Tambah Kamera Dinamis (director_camera)' },
  { sig: "kx.addLight('point_light', { position, lightColor, lightIntensity })", desc: 'Tambah lampu studio (point/spot/directional/area)' },
  { sig: 'kx.addCallout(title, subtitle?, opts?)', desc: 'Tambah Label Callout 3D billboard' },
  { sig: 'kx.addCounter(label, start, end, opts?)', desc: 'Tambah Counter Angka Animasi' },
  { sig: 'kx.addFlowArrow({ length, color, style, speed, label })', desc: 'Tambah Panah Alur Animasi (chevron/dots/dashed)' },
  { sig: 'kx.addPieChart(title, slices?, opts?)', desc: 'Tambah Diagram Lingkar Animasi (Pie/Donut + sorot tiap bagian)' },
  { sig: 'kx.group(name, [obj1, obj2, ...], { pivot? }) / kx.addJoint(name, parent, [x,y,z], { limits? }) / kx.ungroup(group)', desc: 'Kelompokkan, buat engsel/sendi artikulasi (dengan batas sudut opsional), atau pisahkan grup' },
  { sig: 'kx.duplicate(target, offset?, newName?) / obj.duplicate(offset?, newName?)', desc: 'Duplikat objek beserta child & keyframe-nya' },
  { sig: 'obj.setPosition(x,y,z) / setWorldPosition(x,y,z) / setRotation / setScale', desc: 'Ubah transform lokal atau dunia secara fluent (chaining)' },
  { sig: 'obj.placeOnFloor(y?) / obj.placeOnTopOf(target, gap?) / obj.placeOnSurface(target, x?, z?, gap?) / obj.placeNextTo(target, side?, gap?) / obj.alignWith(target, axis?, mode?)', desc: 'Tempelkan posisi objek presisi berdasar bounding box 3D & raycast permukaan' },
  { sig: 'kx.resolveOverlaps({ minGap?, maxIterations? }) / kx.checkSpatialIssues()', desc: 'Pisahkan otomatis objek root yang saling tembus (Box3) & cek anomali posisi/engsel' },
  { sig: 'obj.getWorldBounds() / obj.getWorldPosition()', desc: 'Baca koordinat dunia & ukuran Box3 aktual objek' },
  { sig: "obj.setMaterial({ ... }) / obj.applyMaterialPreset('chrome'|'gold'|'glass'|'carbon'|'wood'|'neon'|'water'|'brick'|'circuit'|...)", desc: 'Atur shader PBR, 17 tekstur + bump prosedural, UV repeat/rotasi, atau 15 preset cepat' },
  { sig: "obj.meshOp('extrude_face'|'inset_face'|'poke_face'|'bevel'|'solidify'|'twist'|..., opts?)", desc: 'Operasi pemodelan Edit Mesh & Modifier langsung via script' },
  { sig: "obj.sculpt('inflate'|'carve'|'flatten'|'smooth', [x,y,z], { radius, strength, mirrorX })", desc: 'Pahat permukaan mesh secara terprogram' },
  { sig: "obj.projectUv('box'|'planar_xy'|'planar_xz'|'cylindrical'|'spherical') / obj.packUv() / obj.fitUv()", desc: 'Unwrap, rapikan pulau UV & fit ke area 0..1' },
  { sig: "obj.paintFill('#hex') / obj.paintStroke(u0,v0,u1,v1, { color, radius, mode }) / obj.paintReset()", desc: 'Lukis langsung ke tekstur UV objek' },
  { sig: 'obj.applyGeometryNodes(cfgOrPreset)', desc: 'Terapkan graph Geometry Nodes non-destruktif ke mesh objek ini' },
  { sig: 'obj.setLookAt(targetOrNull) / obj.shiftPivot("top"|"bottom"|"center"|"left"|"right"|"front"|"back"|[x,y,z]) / obj.setJointLimits({ min, max })', desc: 'Arahkan (+Z) menatap target, pindah engsel/pivot, & batasi sudut rotasi sendi' },
  { sig: "obj.connectTo(target, myAnchor?, targetAnchor?, gap?, offset?)", desc: 'Tempelkan sisi/titik jangkar (top/bottom/front/back/left/right) objek ini ke objek lain tanpa celah' },
  { sig: "obj.addSocket(name, localPos, localRot?) / obj.attachToSocket(target, socket, offset?, rot?) / obj.attachToHand(human, 'right'|'left', offset?, rot?)", desc: 'Buat socket kustom & tempelkan anak ke socket objek manapun (top/bottom/front/handR/nama sub-part)' },
  { sig: 'kx.solveIK(upperJoint, lowerJoint, endOrLen, targetWorld, poleHint?, opts?) / obj.aimAtWorld(targetWorld, fwdAxis?, opts?)', desc: 'Hitung rotasi sendi 2-tulang (lengan robot/ekskavator/kaki/manusia) & arahkan prop tepat ke target' },
  { sig: 'kx.addConnector(pointA, pointB, { radius?, shape?, width?, depth?, name?, parent?, color?, ... })', desc: 'Buat batang/kolom/pipa/kabel/balok lurus tepat menghubungkan 2 titik atau 2 objek tanpa hitung sudut manual' },
  { sig: 'kx.buildStack(name, [part1, part2, ...], { gap?, placeOnFloor? }) / kx.mirrorSymmetry(target, "x"|"z", opts?)', desc: 'Tumpuk part berurutan dari bawah ke atas tanpa celah, atau cerminkan objek secara simetris' },
  { sig: 'kx.useStandardUnits(true?)', desc: 'Aktifkan mode primitif standar Three.js (1×1×1 m, origin tengah kecuali pivotAnchor diisi)' },
  { sig: 'kx.attachHinge(part, parent, side, { axis?, minDeg?, maxDeg?, gap? }) / kx.autoHeal()', desc: 'Pasang engsel 1 baris (tempel + pivot + batas sudut), dan perbaiki otomatis posisi/arah/celah scene' },
  { sig: "obj.keyframe(t, { position, deltaPosition, rotation, deltaRotation, scale, ... }) / obj.moveBy(t, [dx,dy,dz], opts?)", desc: 'Sisipkan keyframe transform/delta relatif, material & kurva Cubic-Bezier' },
  { sig: "obj.animateSquashBounce(opts) / obj.animateSpring(prop, to, opts) / obj.animateFollowPath(pts, opts) / obj.animateWave(opts) / kx.stagger(list, step, fn)", desc: 'Animasi 12-prinsip prosedural: squash-and-stretch volume konstan, pegas overshooting, jalur + banking, gelombang & stagger' },
  { sig: "obj.applyMotionPreset(...) / obj.animateSwing(axis, minDeg, maxDeg, opts?) / obj.animateRoll(axis, dist, radius?)", desc: 'Generate keyframe preset gerak, ayunan derajat, & putaran roda sesuai jarak tempuh' },
  { sig: 'kx.get(idOrName) / kx.list() / kx.selected() / kx.remove(target) / kx.removeAll(name)', desc: 'Cari, pilih, dan hapus objek di scene' },
  { sig: "kx.setEnvironment(preset) / kx.setLighting({ keyIntensity, fogEnabled, shadowsEnabled, ... })", desc: 'Atur atmosfer langit & pencahayaan studio detail' },
  { sig: "kx.setCompositing({ enabled, bloom, contrast, saturation, vignette, ... }) / kx.setCompositingLook('cinema_warm'|'neon_bloom'|'noir')", desc: 'Atur Post-Processing Node Compositor' },
  { sig: "kx.setWorkspace('layout'|'modeling'|'sculpting'|'compositing'|...) / kx.setCameraPreset('perspective'|'front'|'top'|'side'|'cinematic')", desc: 'Pindah workspace & sudut kamera viewport' },
  { sig: 'kx.setCursor(x,y,z) / kx.setMirrorX(bool) / kx.setSnapGrid(bool) / kx.setShowGrid(bool) / kx.setSafeZone(bool)', desc: 'Kontrol 3D Cursor, simetri, grid & safe-zone' },
  { sig: "kx.addSfx(id, t, vol) / kx.addBundledSfx(id, t, vol) / kx.addBgm('uplifting_ambient'|'tech_pulse', opts?)", desc: 'Sisipkan SFX prosedural, 45+ SFX bawaan, & BGM auto-ducking' },
  { sig: 'kx.setSubtitles(cues) / kx.addSubtitle(s, e, text) / kx.setSubtitleConfig({ style, fontSize, yPercent })', desc: 'Atur cue & tampilan subtitle video' },
  { sig: 'kx.setDuration(s) / kx.setTime(s) / kx.play() / kx.pause() / kx.stop() / kx.setLoop(bool) / kx.setAutoKey(bool)', desc: 'Kontrol penuh timeline & pemutaran' },
  { sig: 'kx.capturePng() / kx.openVideoExport()', desc: 'Ambil snapshot PNG atau buka modal export video' },
  { sig: 'bpy.ops.mesh.primitive_cube_add({ location, rotation, scale })', desc: 'Alias familiar bergaya Blender' },
];

export function executeStudioScript(
  code: string,
  host: ScriptHostContext
): ScriptExecutionResult {
  const startPerf = performance.now();
  const logs: ScriptLogEntry[] = [];
  let createdCount = 0;
  let removedCount = 0;
  let topologyCustomMeshCount = 0;
  let topologyRepairedCount = 0;
  let topologyTotalTriangles = 0;
  let topologyWarningCount = 0;

  const pushLog = (level: ScriptLogEntry['level'], args: unknown[]) => {
    if (logs.length >= 200) return;
    logs.push({
      id: makeId('log'),
      level,
      message: args.map(formatArg).join(' '),
      timestamp: nowTimeLabel(),
    });
  };

  // Work on a mutable copy of nodes during script execution, then commit once at the end
  let workingNodes: SceneNodeMeta[] = host.initialNodes.map((n) => ({
    ...n,
    position: [...n.position] as Vec3Tuple,
    rotation: [...n.rotation] as Vec3Tuple,
    scale: [...n.scale] as Vec3Tuple,
    material: { ...n.material },
    keyframes: n.keyframes.map((k) => ({ ...k })),
    ...(n.geometryNodesConfig ? { geometryNodesConfig: { ...n.geometryNodesConfig } } : {}),
  }));
  let workingSelected: string[] = [...host.selectedIds];
  let currentDuration = Math.max(1, Number(host.duration) || 8);
  const explicitlyPositionedIds = new Set<string>();
  let calledResolveOverlaps = false;
  let standardUnitsMode = false;

  const normalizeJointLimits = (
    raw?: { min?: Vec3Tuple; max?: Vec3Tuple } | null
  ): JointRotationLimits | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const minV = toVec3(raw.min, [-Math.PI, -Math.PI, -Math.PI]);
    const maxV = toVec3(raw.max, [Math.PI, Math.PI, Math.PI]);
    return {
      min: [
        Math.min(minV[0], maxV[0]),
        Math.min(minV[1], maxV[1]),
        Math.min(minV[2], maxV[2]),
      ],
      max: [
        Math.max(minV[0], maxV[0]),
        Math.max(minV[1], maxV[1]),
        Math.max(minV[2], maxV[2]),
      ],
    };
  };

  const findNode = (idOrName: string): SceneNodeMeta | undefined => {
    const exactId = workingNodes.find((n) => n.id === idOrName);
    if (exactId) return exactId;
    const exactName = workingNodes.find((n) => n.name === idOrName);
    if (exactName) return exactName;
    const lower = idOrName.trim().toLowerCase();
    if (!lower) return undefined;
    return (
      workingNodes.find((n) => n.name.trim().toLowerCase() === lower) ??
      workingNodes.find((n) => n.name.toLowerCase().includes(lower))
    );
  };

  const upsertKeyframe = (id: string, time: number, opts: ScriptKeyframeOptions = {}) => {
    const node = workingNodes.find((n) => n.id === id);
    if (!node) return;
    const t = Math.max(0, Number(Number(time).toFixed(3)) || 0);

    // Anchor t=0 to the object's initial placed state if the first keyframe is added at t > 0
    if (node.keyframes.length === 0 && t > 0.01) {
      node.keyframes.push({
        id: makeId('kf'),
        time: 0,
        position: [...node.position] as Vec3Tuple,
        rotation: [...node.rotation] as Vec3Tuple,
        scale: [...node.scale] as Vec3Tuple,
        visible: node.visible,
        easing: 'easeInOut',
        cameraTarget: node.kind === 'camera' && node.cameraTarget ? ([...node.cameraTarget] as Vec3Tuple) : undefined,
        cameraFov: node.kind === 'camera' ? node.cameraFov : undefined,
      });
    }

    const sortedPrev = [...node.keyframes]
      .filter((k) => k.time < t - 0.009)
      .sort((a, b) => a.time - b.time);
    const prevKf = sortedPrev.length > 0 ? sortedPrev[sortedPrev.length - 1] : undefined;
    const basePos: Vec3Tuple = prevKf?.position ? [...prevKf.position] : [...node.position];
    const baseRot: Vec3Tuple = prevKf?.rotation ? [...prevKf.rotation] : [...node.rotation];
    const baseScale: Vec3Tuple = prevKf?.scale ? [...prevKf.scale] : [...node.scale];

    let resolvedPos: Vec3Tuple = basePos;
    if (opts.position) {
      resolvedPos = toVec3(opts.position, basePos);
    } else if (opts.deltaPosition) {
      const dp = toVec3(opts.deltaPosition, [0, 0, 0]);
      resolvedPos = [
        Number((basePos[0] + dp[0]).toFixed(3)),
        Number((basePos[1] + dp[1]).toFixed(3)),
        Number((basePos[2] + dp[2]).toFixed(3)),
      ];
    }

    let resolvedRot: Vec3Tuple = baseRot;
    if (opts.rotation) {
      resolvedRot = toVec3(opts.rotation, baseRot);
    } else if (opts.deltaRotation) {
      const dr = toVec3(opts.deltaRotation, [0, 0, 0]);
      resolvedRot = [
        Number((baseRot[0] + dr[0]).toFixed(4)),
        Number((baseRot[1] + dr[1]).toFixed(4)),
        Number((baseRot[2] + dr[2]).toFixed(4)),
      ];
    }

    if (
      !isSingleAxisSpinSegment(baseRot, resolvedRot) &&
      !isContinuousSpinNode(node)
    ) {
      const localBoneDir = inferLocalBoneDirection(host.getObject(id));
      resolvedRot = sanitizeJointRotation(resolvedRot, node, baseRot, localBoneDir);
    }

    const kf: Keyframe = {
      id: makeId('kf'),
      time: t,
      position: resolvedPos,
      rotation: resolvedRot,
      scale: opts.scale ? toVec3(opts.scale, baseScale) : baseScale,
      opacity: typeof opts.opacity === 'number' ? Math.max(0, Math.min(1, opts.opacity)) : undefined,
      emissiveIntensity:
        typeof opts.emissiveIntensity === 'number' ? Math.max(0, opts.emissiveIntensity) : undefined,
      color: typeof opts.color === 'string' ? opts.color : undefined,
      easing: opts.easing ?? 'easeInOut',
      cubicBezier:
        opts.cubicBezier && opts.cubicBezier.length === 4
          ? (opts.cubicBezier.map((v) => Number(v)) as [number, number, number, number])
          : undefined,
      visible: opts.visible,
      cameraTarget: opts.cameraTarget
        ? toVec3(opts.cameraTarget, prevKf?.cameraTarget ?? node.cameraTarget ?? [0, 0.9, 0])
        : node.kind === 'camera' && (prevKf?.cameraTarget ?? node.cameraTarget)
        ? ([...(prevKf?.cameraTarget ?? node.cameraTarget)!] as Vec3Tuple)
        : undefined,
      cameraFov:
        typeof opts.cameraFov === 'number'
          ? opts.cameraFov
          : node.kind === 'camera'
          ? prevKf?.cameraFov ?? node.cameraFov
          : undefined,
    };
    const next = node.keyframes.filter((k) => Math.abs(k.time - t) > 0.009);
    next.push(kf);
    next.sort((a, b) => a.time - b.time);
    node.keyframes = next;
  };

  const removeById = (id: string) => {
    const exists = workingNodes.some((n) => n.id === id);
    if (!exists) return;
    // Remove descendants as well
    const toRemove = new Set<string>([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const n of workingNodes) {
        if (n.parentId && toRemove.has(n.parentId) && !toRemove.has(n.id)) {
          toRemove.add(n.id);
          grew = true;
        }
      }
    }
    toRemove.forEach((rid) => {
      host.removeObject(rid);
      removedCount += 1;
    });
    workingNodes = workingNodes
      .filter((n) => !toRemove.has(n.id))
      .map((n) =>
        n.lookAtTargetId && toRemove.has(n.lookAtTargetId)
          ? {
              ...n,
              lookAtTargetId: undefined,
              lookAtSurfaceMode: undefined,
              lookAtTargetLocalPoint: undefined,
              lookAtTargetMeshPath: undefined,
              lookAtOrbitEnabled: undefined,
              lookAtOrbitLocalOffset: undefined,
            }
          : n
      );
    workingSelected = workingSelected.filter((sid) => !toRemove.has(sid));
  };

  const applyPositionWithKeyframeShift = (
    id: string,
    nextLocalPos: Vec3Tuple,
    prevLiveLocal?: Vec3Tuple
  ) => {
    const node = workingNodes.find((n) => n.id === id);
    if (!node) return;
    const basePrev =
      prevLiveLocal && node.keyframes.length > 0 ? prevLiveLocal : node.position;
    const dx = nextLocalPos[0] - basePrev[0];
    const dy = nextLocalPos[1] - basePrev[1];
    const dz = nextLocalPos[2] - basePrev[2];
    if (prevLiveLocal && node.keyframes.length > 0) {
      node.position = [
        Number((node.position[0] + dx).toFixed(3)),
        Number((node.position[1] + dy).toFixed(3)),
        Number((node.position[2] + dz).toFixed(3)),
      ];
    } else {
      node.position = nextLocalPos;
    }
    if (
      node.keyframes.length > 0 &&
      (Math.abs(dx) > 1e-4 || Math.abs(dy) > 1e-4 || Math.abs(dz) > 1e-4)
    ) {
      node.keyframes = node.keyframes.map((k) => ({
        ...k,
        position: k.position
          ? ([
              Number((k.position[0] + dx).toFixed(3)),
              Number((k.position[1] + dy).toFixed(3)),
              Number((k.position[2] + dz).toFixed(3)),
            ] as Vec3Tuple)
          : undefined,
      }));
    }
  };

  const captureObjLocal = (obj: THREE.Object3D): Vec3Tuple => [
    obj.position.x,
    obj.position.y,
    obj.position.z,
  ];

  const makeHandle = (id: string): ScriptNodeHandle => {
    const handle: ScriptNodeHandle = {
      get id() {
        return id;
      },
      get name() {
        return workingNodes.find((n) => n.id === id)?.name ?? '';
      },
      get assetKey() {
        return workingNodes.find((n) => n.id === id)?.assetKey ?? '';
      },
      get object() {
        return host.getObject(id);
      },
      get meta() {
        return workingNodes.find((n) => n.id === id);
      },
      setPosition(x, y, z) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        const prevLive = obj ? captureObjLocal(obj) : undefined;
        const pos = toVec3([x, y, z], node?.position ?? [0, 0, 0]);
        if (obj) {
          obj.position.set(pos[0], pos[1], pos[2]);
          obj.updateWorldMatrix(true, true);
        }
        applyPositionWithKeyframeShift(id, pos, prevLive);
        return handle;
      },
      setWorldPosition(x, y, z) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        const wp = toVec3([x, y, z], node?.position ?? [0, 0, 0]);
        if (obj) {
          const prevLive = captureObjLocal(obj);
          const nextLocal = setObjectWorldPosition(obj, wp);
          applyPositionWithKeyframeShift(id, nextLocal, prevLive);
        } else {
          applyPositionWithKeyframeShift(id, wp);
        }
        return handle;
      },
      getWorldPosition() {
        const obj = host.getObject(id);
        if (!obj) {
          return workingNodes.find((n) => n.id === id)?.position ?? [0, 0, 0];
        }
        obj.updateWorldMatrix(true, false);
        const v = new THREE.Vector3();
        obj.getWorldPosition(v);
        return [
          Number(v.x.toFixed(3)),
          Number(v.y.toFixed(3)),
          Number(v.z.toFixed(3)),
        ];
      },
      getWorldBounds() {
        const obj = host.getObject(id);
        if (!obj) return null;
        const b = computeObjectWorldBounds(obj);
        return {
          min: b.min,
          max: b.max,
          center: b.center,
          size: b.size,
        };
      },
      placeOnFloor(floorY = 0) {
        const obj = host.getObject(id);
        if (!obj) return handle;
        const prevLive = captureObjLocal(obj);
        const nextLocal = placeObjectOnFloor(obj, Number(floorY) || 0);
        applyPositionWithKeyframeShift(id, nextLocal, prevLive);
        return handle;
      },
      placeOnTopOf(target, gap = 0, offset = [0, 0, 0]) {
        const obj = host.getObject(id);
        const rawTid = resolveId(target);
        const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
        const tgtObj = tid ? host.getObject(tid) : undefined;
        if (!obj || !tgtObj || tid === id) return handle;
        const prevLive = captureObjLocal(obj);
        const nextLocal = placeObjectRelativeTo(obj, tgtObj, {
          relation: 'on_top',
          gap,
          offset: toVec3(offset, [0, 0, 0]),
          align: 'center',
        });
        applyPositionWithKeyframeShift(id, nextLocal, prevLive);
        explicitlyPositionedIds.add(id);
        return handle;
      },
      placeOnSurface(target, worldX, worldZ, gap = 0) {
        const obj = host.getObject(id);
        const rawTid = resolveId(target);
        const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
        const tgtObj = tid ? host.getObject(tid) : undefined;
        if (!obj || !tgtObj || tid === id) return handle;
        const prevLive = captureObjLocal(obj);
        const nextLocal = placeObjectOnSurface(obj, tgtObj, {
          worldX: typeof worldX === 'number' && Number.isFinite(worldX) ? worldX : undefined,
          worldZ: typeof worldZ === 'number' && Number.isFinite(worldZ) ? worldZ : undefined,
          gap: Number.isFinite(gap) ? gap : 0,
        });
        applyPositionWithKeyframeShift(id, nextLocal, prevLive);
        explicitlyPositionedIds.add(id);
        return handle;
      },
      placeNextTo(target, side = 'right', gap = 0.25, align = 'floor') {
        const obj = host.getObject(id);
        const rawTid = resolveId(target);
        const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
        const tgtObj = tid ? host.getObject(tid) : undefined;
        if (!obj || !tgtObj || tid === id) return handle;
        const prevLive = captureObjLocal(obj);
        const nextLocal = placeObjectRelativeTo(obj, tgtObj, {
          relation: side,
          gap,
          align,
        });
        applyPositionWithKeyframeShift(id, nextLocal, prevLive);
        explicitlyPositionedIds.add(id);
        return handle;
      },
      alignWith(target, axis = 'xz', mode = 'center') {
        const obj = host.getObject(id);
        const rawTid = resolveId(target);
        const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
        const tgtObj = tid ? host.getObject(tid) : undefined;
        if (!obj || !tgtObj || tid === id) return handle;
        const prevLive = captureObjLocal(obj);
        const nextLocal = alignObjectToTarget(obj, tgtObj, axis, mode);
        applyPositionWithKeyframeShift(id, nextLocal, prevLive);
        explicitlyPositionedIds.add(id);
        return handle;
      },
      setRotation(x, y, z) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        const rawRot = toVec3([x, y, z], node?.rotation ?? [0, 0, 0]);
        const rot =
          node && !isContinuousSpinNode(node)
            ? sanitizeJointRotation(rawRot, node, undefined, inferLocalBoneDirection(obj))
            : rawRot;
        if (node) node.rotation = rot;
        if (obj) {
          obj.rotation.set(rot[0], rot[1], rot[2]);
          obj.updateWorldMatrix(true, true);
        }
        return handle;
      },
      setScale(x, y, z) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        const sy = y === undefined ? x : y;
        const sz = z === undefined ? x : z;
        const sc = toVec3([x, sy, sz], node?.scale ?? [1, 1, 1]);
        if (node) node.scale = sc;
        if (obj) {
          obj.scale.set(sc[0], sc[1], sc[2]);
          obj.updateWorldMatrix(true, true);
        }
        return handle;
      },
      setSize(w, h, d) {
        const obj = host.getObject(id);
        if (!obj) return handle;
        const th = h === undefined ? w : h;
        const td = d === undefined ? w : d;
        const target = toVec3([w, th, td], [1, 1, 1]);
        const prev = obj.scale.clone();
        obj.scale.set(1, 1, 1);
        obj.updateMatrixWorld(true);
        const lb = getObjectLocalBounds(obj);
        obj.scale.copy(prev);
        if (!lb) return handle;
        const bx = Math.abs(lb.max[0] - lb.min[0]);
        const by = Math.abs(lb.max[1] - lb.min[1]);
        const bz = Math.abs(lb.max[2] - lb.min[2]);
        const sx = bx > 1e-4 ? Math.max(0.001, Number((target[0] / bx).toFixed(5))) : prev.x;
        const sy = by > 1e-4 ? Math.max(0.001, Number((target[1] / by).toFixed(5))) : prev.y;
        const sz = bz > 1e-4 ? Math.max(0.001, Number((target[2] / bz).toFixed(5))) : prev.z;
        return handle.setScale(sx, sy, sz);
      },
      setColor(hex) {
        return handle.setMaterial({ color: hex });
      },
      setMaterial(patch) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (node && obj) {
          node.material = { ...node.material, ...patch };
          if (node.kind !== 'camera' && node.kind !== 'light' && node.kind !== 'group') {
            applyMaterialConfigToObject(obj, node.material, host.isSoftwareGl, host.maxAniso, true);
          }
        }
        return handle;
      },
      applyMaterialPreset(preset) {
        const patch = MATERIAL_PRESET_MAP[preset];
        if (patch) return handle.setMaterial(patch);
        return handle;
      },
      setVisible(visible) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (node) node.visible = Boolean(visible);
        if (obj) obj.visible = Boolean(visible);
        return handle;
      },
      setLocked(locked) {
        const node = workingNodes.find((n) => n.id === id);
        if (node) node.locked = Boolean(locked);
        return handle;
      },
      setParent(parent, preserveWorld = true, socket) {
        const raw = resolveId(parent);
        const pid = raw ? (findNode(raw)?.id ?? raw) : null;
        const node = workingNodes.find((n) => n.id === id);
        if (!node || pid === id) return handle;
        const oldParentObj =
          host.getObject(id)?.parent ?? (node.parentId ? host.getObject(node.parentId) : undefined);
        oldParentObj?.updateWorldMatrix(true, false);
        const oldParentWorld = oldParentObj ? oldParentObj.matrixWorld.clone() : new THREE.Matrix4();

        const resolvedSocket = pid ? socket : undefined;
        const tf = host.setObjectParent(id, pid, preserveWorld, resolvedSocket);
        node.parentId = pid ?? undefined;
        node.parentSocket = resolvedSocket;
        if (tf) {
          node.position = tf.position;
          node.rotation = tf.rotation;
          node.scale = tf.scale;
        }
        if (preserveWorld && !resolvedSocket && node.keyframes.length > 0) {
          const newParentObj = pid ? host.getObject(pid) : host.getObject(id)?.parent;
          newParentObj?.updateWorldMatrix(true, false);
          const newParentWorld = newParentObj ? newParentObj.matrixWorld.clone() : new THREE.Matrix4();
          const remapped = remapNodeForParentChange(node, oldParentWorld, newParentWorld);
          node.keyframes = remapped.keyframes;
        }
        return handle;
      },
      add(...items) {
        const attachThreeObject = (threeObj: THREE.Object3D, parentId: string): ScriptNodeHandle | null => {
          const asMesh = threeObj as THREE.Mesh;
          if (asMesh.isMesh && asMesh.geometry) {
            const rawMat = Array.isArray(asMesh.material) ? asMesh.material[0] : asMesh.material;
            const stdMat = rawMat as THREE.MeshStandardMaterial | undefined;
            const matOpts: Partial<ScriptAddOptions> = {};
            if (stdMat) {
              if (stdMat.color?.isColor) matOpts.color = `#${stdMat.color.getHexString()}`;
              if (typeof stdMat.roughness === 'number') matOpts.roughness = stdMat.roughness;
              if (typeof stdMat.metalness === 'number') matOpts.metalness = stdMat.metalness;
              if (stdMat.emissive?.isColor && stdMat.emissiveIntensity > 0) {
                matOpts.emissive = `#${stdMat.emissive.getHexString()}`;
                matOpts.emissiveIntensity = stdMat.emissiveIntensity;
              }
              if (typeof stdMat.opacity === 'number' && stdMat.opacity < 1) matOpts.opacity = stdMat.opacity;
              if (typeof stdMat.flatShading === 'boolean') matOpts.flatShading = stdMat.flatShading;
              if (stdMat.side === THREE.DoubleSide) matOpts.doubleSided = true;
              if (typeof stdMat.wireframe === 'boolean') matOpts.wireframe = stdMat.wireframe;
            }
            return addCustomMesh(asMesh.geometry.clone(), {
              name: asMesh.name || 'Child_Mesh',
              parent: parentId,
              position: [asMesh.position.x, asMesh.position.y, asMesh.position.z],
              rotation: [asMesh.rotation.x, asMesh.rotation.y, asMesh.rotation.z],
              scale: [asMesh.scale.x, asMesh.scale.y, asMesh.scale.z],
              visible: asMesh.visible,
              ...matOpts,
            });
          }
          const grp = createGroup(threeObj.name || 'SubGroup', [], {
            pivot: [threeObj.position.x, threeObj.position.y, threeObj.position.z],
          });
          grp.setRotation(threeObj.rotation.x, threeObj.rotation.y, threeObj.rotation.z);
          grp.setScale(threeObj.scale.x, threeObj.scale.y, threeObj.scale.z);
          grp.setVisible(threeObj.visible);
          grp.setParent(parentId, false);
          for (const ch of threeObj.children) {
            attachThreeObject(ch, grp.id);
          }
          return grp;
        };

        if (items.length >= 1 && typeof items[0] === 'string' && !findNode(items[0])) {
          const second = items[1];
          const childOpts =
            second &&
            typeof second === 'object' &&
            !('id' in second) &&
            !('isObject3D' in second && Boolean((second as { isObject3D?: unknown }).isObject3D))
              ? (second as ScriptAddOptions)
              : {};
          return addAsset(items[0], { ...childOpts, parent: id });
        }

        for (const item of items) {
          if (!item) continue;
          if (typeof item === 'object' && 'id' in item && 'setParent' in item) {
            const h = item as ScriptNodeHandle;
            if (typeof h.setParent === 'function' && h.id !== id) {
              h.setParent(id, false);
            }
          } else if (typeof item === 'string') {
            const found = findNode(item);
            if (found && found.id !== id) makeHandle(found.id).setParent(id, false);
          } else if (typeof item === 'object' && (item as THREE.Object3D).isObject3D) {
            attachThreeObject(item as THREE.Object3D, id);
          }
        }
        return handle;
      },
      addSocket(socketName, localPosition, localRotation = [0, 0, 0]) {
        const obj = host.getObject(id);
        if (obj && typeof socketName === 'string' && socketName.trim()) {
          registerObjectSocket(
            obj,
            socketName.trim(),
            toVec3(localPosition, [0, 0, 0]),
            toVec3(localRotation, [0, 0, 0])
          );
        }
        return handle;
      },
      getSockets() {
        const obj = host.getObject(id);
        return obj ? listAvailableObjectSockets(obj) : [];
      },
      connectTo(target, myAnchor = 'bottom', targetAnchor = 'top', gap = 0, offset = [0, 0, 0]) {
        const obj = host.getObject(id);
        const rawTid = resolveId(target);
        const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
        const tgtObj = tid ? host.getObject(tid) : undefined;
        if (!obj || !tgtObj || tid === id) return handle;
        const prevLive = captureObjLocal(obj);
        const nextLocal = connectObjectAnchors(
          obj,
          tgtObj,
          myAnchor,
          targetAnchor,
          gap,
          toVec3(offset, [0, 0, 0])
        );
        applyPositionWithKeyframeShift(id, nextLocal, prevLive);
        explicitlyPositionedIds.add(id);
        return handle;
      },
      attachToSocket(target, socket, localOffset, localRotation) {
        const raw = resolveId(target);
        const pid = raw ? (findNode(raw)?.id ?? raw) : null;
        const node = workingNodes.find((n) => n.id === id);
        if (!node || !pid || pid === id) return handle;
        const hasExplicitOffset = Array.isArray(localOffset);
        let off = toVec3(localOffset, [0, 0, 0]);
        const rot = toVec3(localRotation, [0, 0, 0]);
        const obj = host.getObject(id);

        // When no explicit localOffset is provided, flush-seat the child's own local bounding box
        // against standard surface/humanoid sockets so centered geometries never sink halfway inside.
        if (!hasExplicitOffset && obj) {
          const lb = host.getObjectLocalBounds(id) ?? getObjectLocalBounds(obj);
          if (lb) {
            const sx = obj.scale.x || 1;
            const sy = obj.scale.y || 1;
            const sz = obj.scale.z || 1;
            const sockKey = String(socket).toLowerCase();
            if (sockKey === 'top') {
              off = [-lb.center[0] * sx, -lb.min[1] * sy, -lb.center[2] * sz];
            } else if (sockKey === 'bottom') {
              off = [-lb.center[0] * sx, -lb.max[1] * sy, -lb.center[2] * sz];
            } else if (sockKey === 'front' || sockKey === 'chest') {
              off = [-lb.center[0] * sx, -lb.center[1] * sy, -lb.min[2] * sz];
            } else if (sockKey === 'back') {
              off = [-lb.center[0] * sx, -lb.center[1] * sy, -lb.max[2] * sz];
            } else if (sockKey === 'right') {
              off = [-lb.min[0] * sx, -lb.center[1] * sy, -lb.center[2] * sz];
            } else if (sockKey === 'left') {
              off = [-lb.max[0] * sx, -lb.center[1] * sy, -lb.center[2] * sz];
            } else if (sockKey === 'head') {
              // Seat any headgear/accessory cleanly on crown above hair volume so hair never clips through shallow peaks
              const scaledH = (lb.max[1] - lb.min[1]) * Math.abs(sy);
              const crownClearance = scaledH < 0.26 ? 0.008 : 0.002;
              off = [-lb.center[0] * sx, -lb.min[1] * sy + crownClearance, -lb.center[2] * sz];
            }
            off = [
              Number(off[0].toFixed(3)),
              Number(off[1].toFixed(3)),
              Number(off[2].toFixed(3)),
            ];
          }
        }

        host.setObjectParent(id, pid, false, socket);
        node.parentId = pid;
        node.parentSocket = socket;
        node.position = off;
        node.rotation = rot;
        if (obj) {
          obj.position.set(off[0], off[1], off[2]);
          obj.rotation.set(rot[0], rot[1], rot[2]);
          obj.updateWorldMatrix(true, true);
        }
        explicitlyPositionedIds.add(id);
        return handle;
      },
      attachToHand(
        humanTarget,
        side = 'right',
        localOffsetOrGrip,
        localRotation,
        gripArg
      ) {
        const socket: ObjectSocketId = side === 'left' ? 'handL' : 'handR';
        const isGripString = typeof localOffsetOrGrip === 'string';
        const explicitGrip = isGripString ? localOffsetOrGrip : gripArg;
        let resolvedGrip = explicitGrip;
        const explicitOffset =
          !isGripString && Array.isArray(localOffsetOrGrip)
            ? toVec3(localOffsetOrGrip, [0, 0, 0])
            : undefined;
        const explicitRot = Array.isArray(localRotation)
          ? toVec3(localRotation, [0, 0, 0])
          : undefined;

        const obj = host.getObject(id);
        const rawHuman = resolveId(humanTarget);
        const humanNode = rawHuman ? findNode(rawHuman) : undefined;

        // Pure-geometry general analyzer: finds principal axis (X/Y/Z), detects which end is
        // wider/heavier (functional head) vs slimmer (grip shaft) across single OR multi-mesh groups,
        // and computes the exact center of the slim handle slice so palms never float off-axis.
        const analyzeProp = (targetObj: THREE.Object3D) => {
          targetObj.updateWorldMatrix(true, true);
          const invWorld = targetObj.matrixWorld.clone().invert();
          const sx = Math.abs(targetObj.scale.x) || 1;
          const sy = Math.abs(targetObj.scale.y) || 1;
          const sz = Math.abs(targetObj.scale.z) || 1;
          const scales: [number, number, number] = [sx, sy, sz];

          const overall = new THREE.Box3();
          const v = new THREE.Vector3();
          const meshes: THREE.Mesh[] = [];
          targetObj.traverse((child) => {
            if (!child.visible || child.userData?.isStudioHelper) return;
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              const posAttr = mesh.geometry?.getAttribute?.('position');
              if (posAttr && posAttr.count > 0) {
                meshes.push(mesh);
                if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
                const bb = mesh.geometry.boundingBox;
                if (bb && !bb.isEmpty()) {
                  const toLocal = invWorld.clone().multiply(mesh.matrixWorld);
                  for (let cx = 0; cx < 2; cx++) {
                    for (let cy = 0; cy < 2; cy++) {
                      for (let cz = 0; cz < 2; cz++) {
                        v.set(
                          cx ? bb.max.x : bb.min.x,
                          cy ? bb.max.y : bb.min.y,
                          cz ? bb.max.z : bb.min.z
                        ).applyMatrix4(toLocal);
                        overall.expandByPoint(v);
                      }
                    }
                  }
                }
              }
            }
          });
          if (overall.isEmpty()) return null;

          const minArr: [number, number, number] = [overall.min.x, overall.min.y, overall.min.z];
          const maxArr: [number, number, number] = [overall.max.x, overall.max.y, overall.max.z];
          const spanArr: [number, number, number] = [
            maxArr[0] - minArr[0],
            maxArr[1] - minArr[1],
            maxArr[2] - minArr[2],
          ];
          const scaledSpan: [number, number, number] = [
            spanArr[0] * sx,
            spanArr[1] * sy,
            spanArr[2] * sz,
          ];
          const centerArr: [number, number, number] = [
            (minArr[0] + maxArr[0]) * 0.5,
            (minArr[1] + maxArr[1]) * 0.5,
            (minArr[2] + maxArr[2]) * 0.5,
          ];

          const axisIdx: 0 | 1 | 2 =
            scaledSpan[1] >= scaledSpan[0] && scaledSpan[1] >= scaledSpan[2]
              ? 1
              : scaledSpan[0] >= scaledSpan[2]
                ? 0
                : 2;
          const perpA: 0 | 1 | 2 = axisIdx === 0 ? 1 : 0;
          const perpB: 0 | 1 | 2 = axisIdx === 2 ? 1 : 2;
          const majorSpan = scaledSpan[axisIdx];
          const minorSpan = Math.max(scaledSpan[perpA], scaledSpan[perpB]);
          const isElongated = majorSpan > Math.max(minorSpan, 0.05) * 1.6 && majorSpan >= 0.35;

          const loCut = minArr[axisIdx] + spanArr[axisIdx] * 0.32;
          const hiCut = maxArr[axisIdx] - spanArr[axisIdx] * 0.32;
          let loMinA = Infinity, loMaxA = -Infinity, loMinB = Infinity, loMaxB = -Infinity;
          let hiMinA = Infinity, hiMaxA = -Infinity, hiMinB = Infinity, hiMaxB = -Infinity;
          let loCount = 0;
          let hiCount = 0;

          for (const mesh of meshes) {
            const posAttr = mesh.geometry.getAttribute('position');
            const toLocal = invWorld.clone().multiply(mesh.matrixWorld);
            const step = Math.max(1, Math.floor(posAttr.count / 256));
            for (let i = 0; i < posAttr.count; i += step) {
              v.fromBufferAttribute(posAttr, i).applyMatrix4(toLocal);
              const c: [number, number, number] = [v.x, v.y, v.z];
              if (c[axisIdx] <= loCut) {
                loCount++;
                if (c[perpA] < loMinA) loMinA = c[perpA];
                if (c[perpA] > loMaxA) loMaxA = c[perpA];
                if (c[perpB] < loMinB) loMinB = c[perpB];
                if (c[perpB] > loMaxB) loMaxB = c[perpB];
              }
              if (c[axisIdx] >= hiCut) {
                hiCount++;
                if (c[perpA] < hiMinA) hiMinA = c[perpA];
                if (c[perpA] > hiMaxA) hiMaxA = c[perpA];
                if (c[perpB] < hiMinB) hiMinB = c[perpB];
                if (c[perpB] > hiMaxB) hiMaxB = c[perpB];
              }
            }
          }

          const loW = loCount > 0 ? (loMaxA - loMinA) * scales[perpA] : 0;
          const loD = loCount > 0 ? (loMaxB - loMinB) * scales[perpB] : 0;
          const hiW = hiCount > 0 ? (hiMaxA - hiMinA) * scales[perpA] : 0;
          const hiD = hiCount > 0 ? (hiMaxB - hiMinB) * scales[perpB] : 0;
          const loScore = loW * loD + 0.25 * Math.max(loW, loD);
          const hiScore = hiW * hiD + 0.25 * Math.max(hiW, hiD);

          let heavySign: -1 | 0 | 1 = 0;
          if (loScore > hiScore * 1.25 && loCount > 0) heavySign = -1;
          else if (hiScore > loScore * 1.25 && hiCount > 0) heavySign = 1;

          const loCenterA = loCount > 0 ? (loMinA + loMaxA) * 0.5 : centerArr[perpA];
          const loCenterB = loCount > 0 ? (loMinB + loMaxB) * 0.5 : centerArr[perpB];
          const hiCenterA = hiCount > 0 ? (hiMinA + hiMaxA) * 0.5 : centerArr[perpA];
          const hiCenterB = hiCount > 0 ? (hiMinB + hiMaxB) * 0.5 : centerArr[perpB];

          // Sample exact perpendicular cross-section center right at any coordinate along axisIdx
          // so the palm locks dead-center onto the actual grip surface even on curved/tapered/L-shaped props
          const sampleSliceCenter = (
            targetCoord: number,
            fallbackA: number,
            fallbackB: number
          ): [number, number] => {
            const halfBand = Math.max(0.04, spanArr[axisIdx] * 0.11);
            let sMinA = Infinity,
              sMaxA = -Infinity,
              sMinB = Infinity,
              sMaxB = -Infinity;
            let sCount = 0;
            for (const mesh of meshes) {
              const posAttr = mesh.geometry.getAttribute('position');
              const toLocal = invWorld.clone().multiply(mesh.matrixWorld);
              const step = Math.max(1, Math.floor(posAttr.count / 320));
              for (let i = 0; i < posAttr.count; i += step) {
                v.fromBufferAttribute(posAttr, i).applyMatrix4(toLocal);
                const c: [number, number, number] = [v.x, v.y, v.z];
                if (Math.abs(c[axisIdx] - targetCoord) <= halfBand) {
                  sCount++;
                  if (c[perpA] < sMinA) sMinA = c[perpA];
                  if (c[perpA] > sMaxA) sMaxA = c[perpA];
                  if (c[perpB] < sMinB) sMinB = c[perpB];
                  if (c[perpB] > sMaxB) sMaxB = c[perpB];
                }
              }
            }
            if (sCount > 0) {
              return [(sMinA + sMaxA) * 0.5, (sMinB + sMaxB) * 0.5];
            }
            return [fallbackA, fallbackB];
          };

          return {
            minArr,
            maxArr,
            spanArr,
            centerArr,
            axisIdx,
            perpA,
            perpB,
            majorSpan,
            isElongated,
            heavySign,
            loW,
            loD,
            hiW,
            hiD,
            loCenterA,
            loCenterB,
            hiCenterA,
            hiCenterB,
            sampleSliceCenter,
            sx: targetObj.scale.x || 1,
            sy: targetObj.scale.y || 1,
            sz: targetObj.scale.z || 1,
          };
        };

        const propInfo = obj ? analyzeProp(obj) : null;

        if (!resolvedGrip && !explicitRot && propInfo?.isElongated) {
          resolvedGrip = humanNode?.characterAction === 'work' ? 'tool_down' : 'upright';
        }

        if (obj) {
          obj.userData.__autoHandGrip = {
            side,
            explicitGrip: explicitGrip ?? undefined,
            explicitOffset: explicitOffset ?? undefined,
            hasExplicitRot: Boolean(explicitRot),
          };
        }

        if (resolvedGrip && obj && propInfo) {
          const {
            minArr,
            maxArr,
            spanArr,
            centerArr,
            axisIdx,
            perpA,
            perpB,
            majorSpan,
            heavySign,
            loW,
            loD,
            hiW,
            hiD,
            loCenterA,
            loCenterB,
            hiCenterA,
            hiCenterB,
            sampleSliceCenter,
            sx,
            sy,
            sz,
          } = propInfo;

          const absScales: [number, number, number] = [
            Math.abs(sx) || 1,
            Math.abs(sy) || 1,
            Math.abs(sz) || 1,
          ];

          // Expected cumulative wrist pitch around character X axis for procedural character actions
          const act = humanNode?.characterAction ?? 'idle';
          const armPitch =
            act === 'work'
              ? -1.88
              : act === 'point' || act === 'talk'
                ? -1.35
                : act === 'wave' || act === 'celebrate'
                  ? -2.55
                  : -0.15;

          // Align primary shaft axis AND roll around that axis so asymmetric protruding heads
          // (or flat wide heads) always face the right functional direction (never flipped upside-down!)
          const computeRotForTargetDir = (
            fromAxis: 0 | 1 | 2,
            fromSign: -1 | 1,
            desiredCharDir: THREE.Vector3,
            desiredSideChar: THREE.Vector3,
            gripPt: Vec3Tuple,
            alignWideHoriz = false
          ): Vec3Tuple => {
            const xAxis = new THREE.Vector3(1, 0, 0);
            const desiredSock = desiredCharDir
              .clone()
              .normalize()
              .applyAxisAngle(xAxis, -armPitch)
              .normalize();

            let qAlign: THREE.Quaternion;
            if (fromAxis === 1 && Math.abs(desiredSock.x) < 1e-4) {
              const rx =
                fromSign === 1
                  ? Math.atan2(desiredSock.z, desiredSock.y)
                  : Math.atan2(-desiredSock.z, -desiredSock.y);
              qAlign = new THREE.Quaternion().setFromAxisAngle(xAxis, rx);
            } else {
              const fromVec = new THREE.Vector3(
                fromAxis === 0 ? fromSign : 0,
                fromAxis === 1 ? fromSign : 0,
                fromAxis === 2 ? fromSign : 0
              );
              qAlign = new THREE.Quaternion().setFromUnitVectors(fromVec, desiredSock);
            }

            // Detect asymmetric protrusion at the functional end relative to the grip shaft centerline
            const headCenterA = fromSign === -1 ? loCenterA : hiCenterA;
            const headCenterB = fromSign === -1 ? loCenterB : hiCenterB;
            const offA = (headCenterA - gripPt[perpA]) * absScales[perpA];
            const offB = (headCenterB - gripPt[perpB]) * absScales[perpB];
            const perpOffsetLen = Math.hypot(offA, offB);

            let localSideVec: THREE.Vector3 | null = null;
            let targetSideCharVec: THREE.Vector3 | null = null;

            if (perpOffsetLen >= 0.015) {
              const sArr: [number, number, number] = [0, 0, 0];
              sArr[perpA] = offA / perpOffsetLen;
              sArr[perpB] = offB / perpOffsetLen;
              localSideVec = new THREE.Vector3(sArr[0], sArr[1], sArr[2]);
              targetSideCharVec = desiredSideChar;
            } else if (alignWideHoriz) {
              // Symmetric flat/wide functional head (e.g. T-shape): align wider span horizontally across character X
              const hW = fromSign === -1 ? loW : hiW;
              const hD = fromSign === -1 ? loD : hiD;
              if (hW > hD * 1.4 && hW > 0.08) {
                const sArr: [number, number, number] = [0, 0, 0];
                sArr[perpA] = 1;
                localSideVec = new THREE.Vector3(sArr[0], sArr[1], sArr[2]);
                targetSideCharVec = new THREE.Vector3(1, 0, 0);
              } else if (hD > hW * 1.4 && hD > 0.08) {
                const sArr: [number, number, number] = [0, 0, 0];
                sArr[perpB] = 1;
                localSideVec = new THREE.Vector3(sArr[0], sArr[1], sArr[2]);
                targetSideCharVec = new THREE.Vector3(1, 0, 0);
              }
            }

            let finalQ = qAlign;
            if (localSideVec && targetSideCharVec) {
              const curSide = localSideVec.clone().applyQuaternion(qAlign);
              curSide.addScaledVector(desiredSock, -curSide.dot(desiredSock));
              const tgtSide = targetSideCharVec
                .clone()
                .normalize()
                .applyAxisAngle(xAxis, -armPitch);
              tgtSide.addScaledVector(desiredSock, -tgtSide.dot(desiredSock));

              if (curSide.lengthSq() > 1e-5 && tgtSide.lengthSq() > 1e-5) {
                curSide.normalize();
                tgtSide.normalize();
                const cross = new THREE.Vector3().crossVectors(curSide, tgtSide);
                const rollAngle = Math.atan2(cross.dot(desiredSock), curSide.dot(tgtSide));
                const qRoll = new THREE.Quaternion().setFromAxisAngle(desiredSock, rollAngle);
                finalQ = qRoll.multiply(qAlign);
              }
            }

            const e = new THREE.Euler().setFromQuaternion(finalQ, 'XYZ');
            return [Number(e.x.toFixed(4)), Number(e.y.toFixed(4)), Number(e.z.toFixed(4))];
          };

          const buildGripPoint = (heavyEndSign: -1 | 1, handleFraction: number): Vec3Tuple => {
            const pt: Vec3Tuple = [centerArr[0], centerArr[1], centerArr[2]];
            if (heavyEndSign === -1) {
              // Wide/functional end near min -> grip near max (slim handle side)
              const gCoord = maxArr[axisIdx] - spanArr[axisIdx] * handleFraction;
              const [cA, cB] = sampleSliceCenter(gCoord, hiCenterA, hiCenterB);
              pt[axisIdx] = gCoord;
              pt[perpA] = cA;
              pt[perpB] = cB;
            } else {
              // Wide/functional end near max -> grip near min (slim handle side)
              const gCoord = minArr[axisIdx] + spanArr[axisIdx] * handleFraction;
              const [cA, cB] = sampleSliceCenter(gCoord, loCenterA, loCenterB);
              pt[axisIdx] = gCoord;
              pt[perpA] = cA;
              pt[perpB] = cB;
            }
            return pt;
          };

          let rot: Vec3Tuple = explicitRot ?? [0, 0, 0];
          let gripLocalPt: Vec3Tuple = [centerArr[0], centerArr[1], centerArr[2]];
          delete obj.userData.__twoHandSupportLocal;

          // Proportional rear overhang (keeps ~10–13cm stub behind palm regardless of prop length so it never hits face/hat/chest)
          const downFrac = Math.min(0.16, Math.max(0.07, 0.11 / Math.max(0.35, majorSpan)));
          const uprightFrac = Math.min(0.22, Math.max(0.09, 0.13 / Math.max(0.35, majorSpan)));
          const forwardFrac = Math.min(0.22, Math.max(0.09, 0.13 / Math.max(0.35, majorSpan)));

          if (resolvedGrip === 'tool_down') {
            // Orient wide/functional end down-forward AND roll any asymmetric protrusion downward toward ground (-Y)
            const endSign: -1 | 1 = heavySign !== 0 ? heavySign : -1;
            gripLocalPt = buildGripPoint(endSign, downFrac);
            rot =
              explicitRot ??
              computeRotForTargetDir(
                axisIdx,
                endSign,
                new THREE.Vector3(0, -0.82, 0.57),
                new THREE.Vector3(0, -1, -0.25),
                gripLocalPt,
                true
              );
            // Record a second support grip point ~22cm further along the shaft for automatic two-hand IK
            if (propInfo.isElongated && majorSpan >= 0.52) {
              const supportFrac = Math.min(
                0.56,
                downFrac + Math.min(0.28, 0.22 / Math.max(0.45, majorSpan))
              );
              obj.userData.__twoHandSupportLocal = buildGripPoint(endSign, supportFrac);
            }
          } else if (resolvedGrip === 'upright') {
            // Orient wide/functional end straight up AND roll any asymmetric protrusion forward (+Z)
            const endSign: -1 | 1 = heavySign !== 0 ? heavySign : 1;
            gripLocalPt = buildGripPoint(endSign, uprightFrac);
            rot =
              explicitRot ??
              computeRotForTargetDir(
                axisIdx,
                endSign,
                new THREE.Vector3(0, 0.96, 0.28),
                new THREE.Vector3(0, 0, 1),
                gripLocalPt,
                false
              );
          } else if (resolvedGrip === 'forward') {
            // Orient wide/functional end straight forward AND roll any asymmetric protrusion upright (+Y)
            const endSign: -1 | 1 = heavySign !== 0 ? heavySign : 1;
            gripLocalPt = buildGripPoint(endSign, forwardFrac);
            rot =
              explicitRot ??
              computeRotForTargetDir(
                axisIdx,
                endSign,
                new THREE.Vector3(0, 0, 1),
                new THREE.Vector3(0, 1, 0),
                gripLocalPt,
                false
              );
          } else {
            gripLocalPt = [centerArr[0], centerArr[1], centerArr[2]];
            rot = explicitRot ?? [0, 0, 0];
          }

          const gripVec = new THREE.Vector3(
            gripLocalPt[0] * sx,
            gripLocalPt[1] * sy,
            gripLocalPt[2] * sz
          ).applyEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ'));
          const baseOff: Vec3Tuple = [
            Number((-gripVec.x).toFixed(3)),
            Number((-gripVec.y).toFixed(3)),
            Number((-gripVec.z).toFixed(3)),
          ];
          const finalOff: Vec3Tuple = explicitOffset
            ? [
                Number((baseOff[0] + explicitOffset[0]).toFixed(3)),
                Number((baseOff[1] + explicitOffset[1]).toFixed(3)),
                Number((baseOff[2] + explicitOffset[2]).toFixed(3)),
              ]
            : baseOff;
          return handle.attachToSocket(humanTarget, socket, finalOff, rot);
        }

        return handle.attachToSocket(
          humanTarget,
          socket,
          explicitOffset ?? [0, 0, 0],
          explicitRot ?? [0, 0, 0]
        );
      },
      aimAtWorld(targetWorldPos, localForwardAxis = [0, 0, 1], opts = {}) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        const target = toVec3(targetWorldPos, [0, 0, 0]);
        const fwd = toVec3(localForwardAxis, [0, 0, 1]);
        const solvedRot = aimObjectAxisAtWorld(obj, target, fwd);
        if (typeof opts.keyframeTime === 'number' && Number.isFinite(opts.keyframeTime)) {
          upsertKeyframe(id, opts.keyframeTime, {
            rotation: solvedRot,
            easing: opts.easing ?? 'easeInOut',
          });
        } else {
          node.rotation = solvedRot;
        }
        return handle;
      },
      setLookAt(target) {
        const raw = resolveId(target);
        const tid = raw ? (findNode(raw)?.id ?? raw) : null;
        const node = workingNodes.find((n) => n.id === id);
        if (!node || tid === id) return handle;
        node.lookAtTargetId = tid ?? undefined;
        node.lookAtSurfaceMode = undefined;
        node.lookAtTargetLocalPoint = undefined;
        node.lookAtTargetMeshPath = undefined;
        node.lookAtOrbitEnabled = undefined;
        node.lookAtOrbitLocalOffset = undefined;
        return handle;
      },
      autoAlignFacingToPath(forwardAxis?: ForwardAxisId) {
        const node = workingNodes.find((n) => n.id === id);
        if (!node) return handle;
        const resolvedAxis: ForwardAxisId =
          forwardAxis ?? (node.assetKey === 'explainer_arrow_3d' ? '+x' : '+z');
        const posKfs = [...node.keyframes]
          .filter((k) => Array.isArray(k.position))
          .sort((a, b) => a.time - b.time);
        if (posKfs.length < 2) return handle;

        let prevYaw = node.rotation[1];
        let appliedFirst = false;
        for (let i = 0; i < posKfs.length; i++) {
          let dx = 0;
          let dz = 0;
          if (i < posKfs.length - 1) {
            dx = posKfs[i + 1].position![0] - posKfs[i].position![0];
            dz = posKfs[i + 1].position![2] - posKfs[i].position![2];
          }
          if (Math.hypot(dx, dz) < 0.05 && i > 0) {
            dx = posKfs[i].position![0] - posKfs[i - 1].position![0];
            dz = posKfs[i].position![2] - posKfs[i - 1].position![2];
          }
          if (Math.hypot(dx, dz) < 0.05) continue;
          const rawYaw = computePathFacingYaw(dx, dz, resolvedAxis);
          const yaw = Number(
            (appliedFirst ? wrapAngleNear(rawYaw, prevYaw) : wrapAngleNear(rawYaw, 0)).toFixed(4)
          );
          prevYaw = yaw;
          const existingRot = posKfs[i].rotation ?? node.rotation;
          posKfs[i].rotation = [existingRot[0], yaw, existingRot[2]];
          if (!appliedFirst) {
            node.rotation = [node.rotation[0], yaw, node.rotation[2]];
            const obj = host.getObject(id);
            if (obj) {
              obj.rotation.y = yaw;
              obj.updateMatrixWorld(true);
            }
            appliedFirst = true;
          }
        }
        return handle;
      },
      shiftPivot(mode) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        let targetWorld: Vec3Tuple;
        if (Array.isArray(mode)) {
          targetWorld = toVec3(mode, node.position);
        } else {
          const localB = host.getObjectLocalBounds(id) ?? getObjectLocalBounds(obj);
          if (!localB) return handle;
          const localPt: Vec3Tuple =
            mode === 'top'
              ? [localB.center[0], localB.max[1], localB.center[2]]
              : mode === 'bottom'
              ? [localB.center[0], localB.min[1], localB.center[2]]
              : mode === 'left'
              ? [localB.min[0], localB.center[1], localB.center[2]]
              : mode === 'right'
              ? [localB.max[0], localB.center[1], localB.center[2]]
              : mode === 'front'
              ? [localB.center[0], localB.center[1], localB.max[2]]
              : mode === 'back'
              ? [localB.center[0], localB.center[1], localB.min[2]]
              : localB.center;
          obj.updateWorldMatrix(true, true);
          const wp = new THREE.Vector3(localPt[0], localPt[1], localPt[2]).applyMatrix4(obj.matrixWorld);
          targetWorld = [wp.x, wp.y, wp.z];
        }
        const oldPos: Vec3Tuple = [obj.position.x, obj.position.y, obj.position.z];
        const res = host.shiftObjectPivotToWorld(id, targetWorld);
        if (!res) return handle;
        const dPos: Vec3Tuple = [
          res.position[0] - oldPos[0],
          res.position[1] - oldPos[1],
          res.position[2] - oldPos[2],
        ];
        const prevPivot = node.pivotOffset ?? [0, 0, 0];
        node.position = res.position;
        node.pivotOffset = [
          Number((prevPivot[0] + res.pivotDelta[0]).toFixed(4)),
          Number((prevPivot[1] + res.pivotDelta[1]).toFixed(4)),
          Number((prevPivot[2] + res.pivotDelta[2]).toFixed(4)),
        ];
        node.keyframes = node.keyframes.map((k) => ({
          ...k,
          position: k.position
            ? ([
                Number((k.position[0] + dPos[0]).toFixed(3)),
                Number((k.position[1] + dPos[1]).toFixed(3)),
                Number((k.position[2] + dPos[2]).toFixed(3)),
              ] as Vec3Tuple)
            : undefined,
        }));
        const childShift = res.pivotDelta;
        if (
          Math.abs(childShift[0]) > 1e-5 ||
          Math.abs(childShift[1]) > 1e-5 ||
          Math.abs(childShift[2]) > 1e-5
        ) {
          for (const ch of workingNodes) {
            if (ch.parentId !== id || ch.parentSocket) continue;
            ch.position = [
              Number((ch.position[0] - childShift[0]).toFixed(3)),
              Number((ch.position[1] - childShift[1]).toFixed(3)),
              Number((ch.position[2] - childShift[2]).toFixed(3)),
            ];
            if (ch.keyframes.length > 0) {
              ch.keyframes = ch.keyframes.map((k) => ({
                ...k,
                position: k.position
                  ? ([
                      Number((k.position[0] - childShift[0]).toFixed(3)),
                      Number((k.position[1] - childShift[1]).toFixed(3)),
                      Number((k.position[2] - childShift[2]).toFixed(3)),
                    ] as Vec3Tuple)
                  : undefined,
              }));
            }
          }
        }
        return handle;
      },
      setJointLimits(limits) {
        const node = workingNodes.find((n) => n.id === id);
        if (node) {
          node.jointLimits = normalizeJointLimits(limits);
        }
        return handle;
      },
      setAction(action, speed) {
        const node = workingNodes.find((n) => n.id === id);
        if (node) {
          node.characterAction = action;
          if (typeof speed === 'number') node.characterSpeed = speed;
          // Re-align any auto-gripped hand props if setAction() was called after attachToHand()
          const attachedProps = workingNodes.filter(
            (n) =>
              n.parentId === id && (n.parentSocket === 'handR' || n.parentSocket === 'handL')
          );
          for (const childNode of attachedProps) {
            const childObj = host.getObject(childNode.id);
            const meta = childObj?.userData?.__autoHandGrip as
              | {
                  side: 'right' | 'left';
                  explicitGrip?: 'tool_down' | 'upright' | 'forward' | 'hold_center';
                  explicitOffset?: Vec3Tuple;
                  hasExplicitRot?: boolean;
                }
              | undefined;
            if (meta && !meta.hasExplicitRot) {
              const childHandle = makeHandle(childNode.id);
              if (meta.explicitOffset) {
                childHandle.attachToHand(id, meta.side, meta.explicitOffset, undefined, meta.explicitGrip);
              } else {
                childHandle.attachToHand(id, meta.side, meta.explicitGrip);
              }
            }
          }
        }
        return handle;
      },
      setCamera(target, fov) {
        const node = workingNodes.find((n) => n.id === id);
        if (node) {
          node.cameraTarget = toVec3(target, [0, 0.9, 0]);
          if (typeof fov === 'number') node.cameraFov = fov;
        }
        return handle;
      },
      keyframe(time, opts) {
        upsertKeyframe(id, time, opts);
        return handle;
      },
      moveBy(time, delta, opts = {}) {
        upsertKeyframe(id, time, { ...opts, deltaPosition: delta });
        return handle;
      },
      animateSwing(axis, minDeg, maxDeg, opts = {}) {
        const node = workingNodes.find((n) => n.id === id);
        if (!node) return handle;
        const axisIdx = axis === 'x' ? 0 : axis === 'z' ? 2 : 1;
        const startT = Math.max(0, opts.startTime ?? 0);
        const span = Math.max(0.4, opts.duration ?? Math.max(1, currentDuration - startT));
        const cycles = Math.max(1, Math.min(20, Math.round(opts.cycles ?? Math.max(1, span / 2))));
        const easing: EasingType = opts.easing ?? 'easeInOut';
        const minR = (minDeg * Math.PI) / 180;
        const maxR = (maxDeg * Math.PI) / 180;
        const base: Vec3Tuple = [node.rotation[0], node.rotation[1], node.rotation[2]];
        const isSymmetricDelta =
          Math.abs(base[axisIdx]) > 0.05 &&
          minDeg < 0 &&
          maxDeg > 0 &&
          Math.abs(minDeg + maxDeg) < 0.01;
        const useRelative = opts.relative ?? isSymmetricDelta;
        const offsetR = useRelative ? base[axisIdx] : 0;
        const steps = cycles * 2;
        for (let i = 0; i <= steps; i++) {
          const t = Number((startT + (span * i) / steps).toFixed(2));
          const rot: Vec3Tuple = [base[0], base[1], base[2]];
          rot[axisIdx] = Number((offsetR + (i % 2 === 0 ? minR : maxR)).toFixed(4));
          handle.keyframe(t, { rotation: rot, easing });
        }
        return handle;
      },
      animateRoll(axis, distanceMeters, radiusMeters, opts = {}) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node) return handle;
        const axisIdx = axis === 'x' ? 0 : axis === 'z' ? 2 : 1;
        let radius = typeof radiusMeters === 'number' && radiusMeters > 0.01 ? radiusMeters : 0;
        if (!radius && obj) {
          const wb = computeObjectWorldBounds(obj);
          if (wb.hasGeometry) {
            const perp =
              axisIdx === 0
                ? Math.max(wb.size[1], wb.size[2])
                : axisIdx === 1
                  ? Math.max(wb.size[0], wb.size[2])
                  : Math.max(wb.size[0], wb.size[1]);
            radius = Math.max(0.05, perp * 0.5);
          }
        }
        radius = radius || 0.35;
        const totalAngle = distanceMeters / radius;
        const startT = Math.max(0, opts.startTime ?? 0);
        const span = Math.max(0.2, opts.duration ?? Math.max(1, currentDuration - startT));
        const base: Vec3Tuple = [node.rotation[0], node.rotation[1], node.rotation[2]];
        const endRot: Vec3Tuple = [base[0], base[1], base[2]];
        endRot[axisIdx] = Number((base[axisIdx] + totalAngle).toFixed(4));
        handle.keyframe(Number(startT.toFixed(2)), { rotation: base, easing: 'linear' });
        handle.keyframe(Number((startT + span).toFixed(2)), { rotation: endRot, easing: 'linear' });
        return handle;
      },
      applyMotionPreset(preset, durationSec) {
        const node = workingNodes.find((n) => n.id === id);
        if (!node) return handle;
        const dur = Math.max(1, Number(durationSec) || currentDuration);
        const kfs = generateMotionPresetKeyframes(node, preset, dur);
        if (kfs.length > 0) node.keyframes = kfs;
        return handle;
      },
      animateFollowPath(
        points3D,
        opts: {
          startTime?: number;
          endTime?: number;
          duration?: number;
          steps?: number;
          alignYaw?: boolean;
          forwardAxis?: ForwardAxisId;
          alignForward?: ForwardAxisId;
          bankFactor?: number;
          bankAmount?: number;
          easing?: EasingType;
        } = {}
      ) {
        const node = workingNodes.find((n) => n.id === id);
        if (!node || !Array.isArray(points3D) || points3D.length < 2) return handle;
        const pts = points3D.map((p) => {
          const v = toVec3(p, [0, 0, 0]);
          return new THREE.Vector3(v[0], v[1], v[2]);
        });
        const curve = new THREE.CatmullRomCurve3(pts, false);
        const startT = Math.max(0, opts.startTime ?? 0);
        const dur = Math.max(
          0.4,
          opts.duration ??
            (opts.endTime !== undefined ? opts.endTime - startT : Math.max(1, currentDuration - startT))
        );
        const steps = Math.max(3, Math.min(24, Math.round(opts.steps ?? Math.max(6, pts.length * 2))));
        const alignYaw = opts.alignYaw !== false;
        const forwardAxis: ForwardAxisId = opts.forwardAxis ?? opts.alignForward ?? '+z';
        const rawBank = opts.bankFactor ?? opts.bankAmount;
        const bankFactor = typeof rawBank === 'number' && Number.isFinite(rawBank) ? rawBank : 0.25;
        const easing: EasingType = opts.easing ?? 'linear';
        node.smoothPath = true;

        let prevYaw = node.rotation[1];
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const t = Number((startT + u * dur).toFixed(3));
          const posV = curve.getPointAt(u);
          const tanV = curve.getTangentAt(u);
          let rot: Vec3Tuple = [...node.rotation];
          if (alignYaw && Math.hypot(tanV.x, tanV.z) > 0.02) {
            const rawYaw = computePathFacingYaw(tanV.x, tanV.z, forwardAxis);
            const yaw = Number((i === 0 ? wrapAngleNear(rawYaw, 0) : wrapAngleNear(rawYaw, prevYaw)).toFixed(4));
            let roll = 0;
            if (Math.abs(bankFactor) > 0.001 && i > 0 && i < steps) {
              const prevTan = curve.getTangentAt(Math.max(0, u - 0.08));
              const crossY = prevTan.x * tanV.z - prevTan.z * tanV.x;
              roll = Math.max(-0.55, Math.min(0.55, crossY * bankFactor * 4));
            }
            prevYaw = yaw;
            rot = [rot[0], yaw, Number(roll.toFixed(4))];
          }
          handle.keyframe(t, {
            position: [Number(posV.x.toFixed(3)), Number(posV.y.toFixed(3)), Number(posV.z.toFixed(3))],
            rotation: rot,
            easing: i === 0 ? 'easeOut' : i === steps ? 'easeIn' : easing,
          });
        }
        return handle;
      },
      animateSpring(
        prop,
        toVal,
        opts: {
          from?: Vec3Tuple;
          fromValue?: Vec3Tuple;
          startTime?: number;
          endTime?: number;
          duration?: number;
          frequency?: number;
          oscillations?: number;
          damping?: number;
          overshoot?: number;
          samples?: number;
        } = {}
      ) {
        const node = workingNodes.find((n) => n.id === id);
        if (!node) return handle;
        const toV = toVec3(toVal, prop === 'scale' ? [1, 1, 1] : [0, 0, 0]);
        const fromSource = opts.from ?? opts.fromValue;
        const fromV = fromSource
          ? toVec3(fromSource, toV)
          : ([...node[prop]] as Vec3Tuple);
        const startT = Math.max(0, opts.startTime ?? 0);
        const dur = Math.max(
          0.3,
          opts.duration ?? (opts.endTime !== undefined ? opts.endTime - startT : 1.4)
        );
        const freq =
          opts.frequency ??
          (typeof opts.oscillations === 'number' && opts.oscillations > 0
            ? (opts.oscillations / Math.max(0.4, dur)) * 1.8
            : 3.2);
        const omega = freq * Math.PI * 2;
        const damping = Math.max(0.15, Math.min(2.5, opts.damping ?? 0.45));
        const samples = Math.max(5, Math.min(18, Math.round(opts.samples ?? 9)));

        for (let i = 0; i <= samples; i++) {
          const u = i / samples;
          const t = Number((startT + u * dur).toFixed(3));
          const env = i === samples ? 0 : Math.exp(-damping * u * 6) * Math.cos(omega * u * 0.45);
          const v: Vec3Tuple = [
            Number((toV[0] + (fromV[0] - toV[0]) * env).toFixed(4)),
            Number((toV[1] + (fromV[1] - toV[1]) * env).toFixed(4)),
            Number((toV[2] + (fromV[2] - toV[2]) * env).toFixed(4)),
          ];
          handle.keyframe(t, { [prop]: v, easing: 'easeInOut' });
        }
        return handle;
      },
      animateSquashBounce(
        opts: {
          height?: number;
          startTime?: number;
          endTime?: number;
          duration?: number;
          bounces?: number;
          damping?: number;
          squash?: number;
          anticipation?: number;
          basePos?: Vec3Tuple;
        } = {}
      ) {
        const node = workingNodes.find((n) => n.id === id);
        if (!node) return handle;
        const basePos: Vec3Tuple = opts.basePos ? toVec3(opts.basePos, node.position) : [...node.position];
        const baseScale: Vec3Tuple = [...node.scale];
        const startT = Math.max(0, opts.startTime ?? 0);
        const dur = Math.max(
          0.6,
          opts.duration ??
            (opts.endTime !== undefined ? opts.endTime - startT : Math.max(1.2, currentDuration - startT))
        );
        const bounces = Math.max(1, Math.min(6, Math.round(opts.bounces ?? 3)));
        const damping = Math.max(0.25, Math.min(0.85, opts.damping ?? 0.56));
        const squashAmt = Math.max(0.05, Math.min(0.45, opts.squash ?? 0.28));
        const anticDur = Math.max(0, Math.min(0.5, opts.anticipation ?? 0.22));
        const height0 = Math.max(0.2, Number(opts.height) || 2.0);

        const volScale = (syMult: number): Vec3Tuple => {
          const clampedY = Math.max(0.45, Math.min(1.65, syMult));
          const xzMult = 1 / Math.sqrt(clampedY);
          return [
            Number((baseScale[0] * xzMult).toFixed(4)),
            Number((baseScale[1] * clampedY).toFixed(4)),
            Number((baseScale[2] * xzMult).toFixed(4)),
          ];
        };

        let cursorT = startT;
        handle.keyframe(cursorT, { position: basePos, scale: baseScale, easing: 'easeInOut' });
        if (anticDur > 0.05) {
          cursorT += anticDur;
          handle.keyframe(Number(cursorT.toFixed(3)), {
            position: basePos,
            scale: volScale(1 - squashAmt),
            easing: 'easeOut',
          });
        }

        const activeDur = Math.max(0.4, dur - anticDur);
        let totalWeight = 0;
        const weights: number[] = [];
        for (let b = 0; b < bounces; b++) {
          const w = Math.pow(damping, b * 0.65);
          weights.push(w);
          totalWeight += w;
        }

        for (let b = 0; b < bounces; b++) {
          const segDur = (activeDur * weights[b]) / totalWeight;
          const h = height0 * Math.pow(damping, b);
          const impactSquash = Math.max(0.04, squashAmt * Math.pow(damping, b * 0.8));

          const tLaunch = cursorT + segDur * 0.08;
          const tApex = cursorT + segDur * 0.5;
          const tLand = cursorT + segDur * 0.92;
          const tImpact = cursorT + segDur;

          handle.keyframe(Number(tLaunch.toFixed(3)), {
            position: [basePos[0], Number((basePos[1] + h * 0.22).toFixed(3)), basePos[2]],
            scale: volScale(1 + impactSquash * 0.85),
            easing: 'easeOut',
          });
          handle.keyframe(Number(tApex.toFixed(3)), {
            position: [basePos[0], Number((basePos[1] + h).toFixed(3)), basePos[2]],
            scale: volScale(1 + impactSquash * 0.15),
            easing: 'easeInOut',
          });
          handle.keyframe(Number(tLand.toFixed(3)), {
            position: [basePos[0], Number((basePos[1] + h * 0.12).toFixed(3)), basePos[2]],
            scale: volScale(1 + impactSquash * 0.7),
            easing: 'easeIn',
          });
          handle.keyframe(Number(tImpact.toFixed(3)), {
            position: basePos,
            scale: volScale(1 - impactSquash),
            easing: 'easeOut',
          });
          cursorT = tImpact;
        }

        handle.keyframe(Number((cursorT + 0.14).toFixed(3)), {
          position: basePos,
          scale: baseScale,
          easing: 'easeOut',
        });
        return handle;
      },
      animateWave(
        opts: {
          axis?: 'x' | 'y' | 'z';
          amp?: number;
          freq?: number;
          cycles?: number;
          phase?: number;
          startTime?: number;
          endTime?: number;
          duration?: number;
          samples?: number;
        } = {}
      ) {
        const node = workingNodes.find((n) => n.id === id);
        if (!node) return handle;
        const axisIdx = opts.axis === 'x' ? 0 : opts.axis === 'z' ? 2 : 1;
        const amp = Number.isFinite(opts.amp) ? opts.amp! : 0.22;
        const startT = Math.max(0, opts.startTime ?? 0);
        const dur = Math.max(
          0.5,
          opts.duration ??
            (opts.endTime !== undefined ? opts.endTime - startT : Math.max(1, currentDuration - startT))
        );
        const freq = Math.max(
          0.1,
          Number(opts.freq) || (opts.cycles ? Number(opts.cycles) / Math.max(0.4, dur) : 1.0)
        );
        const phase = Number(opts.phase) || 0;
        const samples = Math.max(4, Math.min(20, Math.round(opts.samples ?? Math.max(6, Math.round(dur * freq * 3)))));
        const basePos: Vec3Tuple = [...node.position];
        const baseRot: Vec3Tuple = [...node.rotation];
        const useRot = opts.axis === 'z' || opts.axis === 'x';

        for (let i = 0; i <= samples; i++) {
          const u = i / samples;
          const t = Number((startT + u * dur).toFixed(3));
          const wave = Math.sin(u * freq * Math.PI * 2 + phase) * amp;
          if (useRot) {
            const rot: Vec3Tuple = [...baseRot];
            rot[axisIdx] = Number((baseRot[axisIdx] + wave).toFixed(4));
            handle.keyframe(t, { rotation: rot, easing: 'easeInOut' });
          } else {
            const pos: Vec3Tuple = [...basePos];
            pos[1] = Number((basePos[1] + wave).toFixed(4));
            handle.keyframe(t, { position: pos, easing: 'easeInOut' });
          }
        }
        return handle;
      },
      heightAt(x, z) {
        const obj = host.getObject(id);
        const sampler = obj?.userData?.__proceduralTerrainSampler as
          | ((lx: number, lz: number) => number)
          | undefined;
        if (obj && sampler) {
          obj.updateWorldMatrix(true, false);
          const inv = obj.matrixWorld.clone().invert();
          const pt = new THREE.Vector3(x, 0, z).applyMatrix4(inv);
          const localH = sampler(pt.x, pt.z);
          const worldPt = new THREE.Vector3(pt.x, localH, pt.z).applyMatrix4(obj.matrixWorld);
          return Number(worldPt.y.toFixed(4));
        }
        if (obj) {
          const rc = new THREE.Raycaster(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
          const hits = rc.intersectObject(obj, true);
          if (hits.length > 0) return Number(hits[0].point.y.toFixed(4));
        }
        return 0;
      },
      setSmoothPath(enabled) {
        const node = workingNodes.find((n) => n.id === id);
        if (node) node.smoothPath = Boolean(enabled);
        return handle;
      },
      clearKeyframes() {
        const node = workingNodes.find((n) => n.id === id);
        if (node) node.keyframes = [];
        return handle;
      },
      meshOp(op, opts = {}) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        const res = applyStudioMeshOp(obj, { op, ...opts }, Boolean(opts.autoCenter));
        if (res.modified) node.hasCustomGeometry = true;
        if (res.resetPivot) node.pivotOffset = undefined;
        return handle;
      },
      sculpt(brush, point, opts = {}) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        if (applySculptStrokeToObject(obj, { brush, point, ...opts })) {
          node.hasCustomGeometry = true;
        }
        return handle;
      },
      projectUv(mode) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        if (applyUvOpToObject(obj, { projection: mode })) {
          node.hasCustomGeometry = true;
        }
        return handle;
      },
      packUv(padding = 0.025) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        if (applyUvOpToObject(obj, { pack: true, packPadding: padding })) {
          node.hasCustomGeometry = true;
        }
        return handle;
      },
      fitUv(padding = 0.02, preserveAspect = false) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        if (applyUvOpToObject(obj, { fit: true, fitPadding: padding, preserveAspect })) {
          node.hasCustomGeometry = true;
        }
        return handle;
      },
      paintFill(color) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        applyTexturePaintToObject(obj, node.material.color, host.maxAniso, {
          fillColor: color,
          material: node.material,
        });
        return handle;
      },
      paintStroke(u0, v0, u1, v1, opts = {}) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        applyTexturePaintToObject(obj, node.material.color, host.maxAniso, {
          strokes: [{ u0, v0, u1, v1, ...opts }],
          material: node.material,
        });
        return handle;
      },
      paintReset() {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        if (!node || !obj) return handle;
        applyTexturePaintToObject(obj, node.material.color, host.maxAniso, {
          reset: true,
          material: node.material,
        });
        return handle;
      },
      applyGeometryNodes(cfgOrPreset) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        const mesh = findEditableMesh(obj ?? null);
        if (!node || !mesh) return handle;
        const resolved = resolveGeometryNodesConfig(cfgOrPreset);
        const evaluated = evaluateGeometryNodesGraph(resolved);
        ensureUvAttribute(evaluated.geometry);
        mesh.geometry.dispose();
        mesh.geometry = evaluated.geometry;
        node.hasCustomGeometry = true;
        node.geometryNodesConfig = { ...resolved };
        if (evaluated.hasVertexColor) {
          node.material = { ...node.material, color: '#ffffff' };
        }
        applyMaterialConfigToObject(obj!, node.material, host.isSoftwareGl, host.maxAniso, true);
        host.setGeometryNodesConfig?.(resolved);
        return handle;
      },
      duplicate(offset = [1.1, 0, 0.8], newName) {
        return duplicateById(id, offset, newName);
      },
      joinWith(others) {
        const primaryNode = workingNodes.find((n) => n.id === id);
        const primaryObj = host.getObject(id);
        const primaryMesh = findEditableMesh(primaryObj ?? null);
        if (!primaryNode || !primaryObj || !primaryMesh) return handle;
        const arr = Array.isArray(others) ? others : [others];
        const otherIds: string[] = [];
        const otherObjs: THREE.Object3D[] = [];
        for (const it of arr) {
          const raw = resolveId(it);
          const found = raw ? findNode(raw) : undefined;
          if (!found || found.id === id || otherIds.includes(found.id)) continue;
          const oObj = host.getObject(found.id);
          if (oObj && findEditableMesh(oObj)) {
            otherIds.push(found.id);
            otherObjs.push(oObj);
          }
        }
        if (otherObjs.length === 0) return handle;
        const merged = mergeObjectsToGeometry(primaryObj, otherObjs, primaryMesh);
        ensureUvAttribute(merged);
        primaryMesh.geometry.dispose();
        primaryMesh.geometry = merged;
        if (primaryObj !== primaryMesh) {
          const toDetach: THREE.Object3D[] = [];
          const walkOwn = (cur: THREE.Object3D, isRoot: boolean) => {
            if (!isRoot && cur.userData?.nodeId) return;
            if (!isRoot && cur !== primaryMesh) {
              const m = cur as THREE.Mesh;
              if (m.isMesh && !m.userData?.isHelperMesh) {
                toDetach.push(cur);
              }
            }
            for (const ch of cur.children) walkOwn(ch, false);
          };
          walkOwn(primaryObj, true);
          toDetach.forEach((child) => child.parent?.remove(child));
        }
        primaryNode.hasCustomGeometry = true;
        for (const oid of otherIds) {
          removeById(oid);
        }
        return handle;
      },
      remove() {
        removeById(id);
      },
    };
    return handle;
  };

  const SAFE_LOCAL_GLB_URL_RE = /^\/models\/(?:user\/)?[a-zA-Z0-9_-]{1,80}\.(glb|gltf|fbx|obj|stl|ply)$/i;

  const addModel = (
    rawUrl: string,
    opts: ScriptAddOptions & {
      maxDim?: number;
      targetMaxDim?: number;
      clip?: string;
      animationClip?: string;
      speed?: number;
      loop?: boolean;
      autoRig?: boolean | 'humanoid';
      autoRigHumanoid?: boolean;
      action?: CharacterActionId;
    } = {}
  ): ScriptNodeHandle => {
    if (workingNodes.length >= MAX_SCRIPT_OBJECTS) {
      throw new Error(`Batas maksimum ${MAX_SCRIPT_OBJECTS} objek per scene tercapai.`);
    }
    const cleanUrl = String(rawUrl || '').trim();
    if (!SAFE_LOCAL_GLB_URL_RE.test(cleanUrl)) {
      pushLog('warn', [
        `URL model 3D tidak valid atau tidak diizinkan: "${cleanUrl}". Hanya path lokal /models/*.glb|fbx|obj|gltf|stl|ply atau /models/user/* yang diizinkan.`,
      ]);
      return addAsset('group', { ...opts, name: opts.name || 'Model_Invalid' });
    }

    const id = makeId('glb');
    const hostGroup = new THREE.Group();
    const pos = toVec3(opts.position ?? opts.worldPosition, [0, 0, 0]);
    const rot = toVec3(opts.rotation, [0, 0, 0]);
    const scale = toVec3(opts.scale, [1, 1, 1]);
    hostGroup.position.set(pos[0], pos[1], pos[2]);
    hostGroup.rotation.set(rot[0], rot[1], rot[2]);
    hostGroup.scale.set(scale[0], scale[1], scale[2]);
    hostGroup.visible = opts.visible ?? true;

    const rawMaxDim = opts.maxDim ?? opts.targetMaxDim ?? 2.2;
    const maxDim =
      typeof rawMaxDim === 'number' && Number.isFinite(rawMaxDim)
        ? Math.max(0.1, Math.min(50, rawMaxDim))
        : 2.2;
    const clipName =
      typeof (opts.clip ?? opts.animationClip) === 'string' &&
      (opts.clip ?? opts.animationClip)!.trim()
        ? (opts.clip ?? opts.animationClip)!.trim().slice(0, 80)
        : undefined;
    const speed =
      typeof opts.speed === 'number' && Number.isFinite(opts.speed)
        ? Math.max(-5, Math.min(5, opts.speed))
        : 1;
    const loop = opts.loop !== false;

    const fallbackLabel =
      cleanUrl
        .split('/')
        .pop()
        ?.replace(/\.(glb|gltf|fbx|obj|stl|ply)$/i, '')
        .replace(/^glb_[a-f0-9]+_/i, '')
        .replace(/[_-]+/g, ' ')
        .trim() || 'Model_3D';

    const wantAutoRig = Boolean(
      opts.autoRigHumanoid || opts.autoRig === true || opts.autoRig === 'humanoid'
    );
    const charAct: CharacterActionId | undefined =
      opts.characterAction ?? opts.action ?? (wantAutoRig ? 'walk' : undefined);
    const charSpeed =
      typeof opts.characterSpeed === 'number' && Number.isFinite(opts.characterSpeed)
        ? Math.max(0.2, Math.min(3.0, opts.characterSpeed))
        : wantAutoRig
        ? speed
        : undefined;

    const node: SceneNodeMeta = {
      id,
      name: opts.name || fallbackLabel,
      kind: 'imported',
      assetKey: cleanUrl,
      visible: opts.visible ?? true,
      locked: opts.locked ?? false,
      position: pos,
      rotation: rot,
      scale,
      material: { ...DEFAULT_MATERIAL_CONFIG },
      keyframes: [],
      assetMaxDim: maxDim,
      activeClip: clipName,
      animationSpeed: speed,
      ...(wantAutoRig ? { autoRigHumanoid: true } : {}),
      ...(charAct ? { characterAction: charAct } : {}),
      ...(charSpeed !== undefined ? { characterSpeed: charSpeed } : {}),
      smoothPath: opts.smoothPath ? true : undefined,
    };

    host.registerObject(id, hostGroup);
    workingNodes.push(node);
    createdCount += 1;
    explicitlyPositionedIds.add(id);

    if (opts.parent) {
      const rawPid = resolveId(opts.parent);
      const pid = rawPid ? (findNode(rawPid)?.id ?? rawPid) : null;
      if (pid && pid !== id) {
        const tf = host.setObjectParent(id, pid, Boolean(opts.worldPosition && !opts.position), opts.parentSocket);
        node.parentId = pid;
        if (opts.parentSocket) node.parentSocket = opts.parentSocket;
        if (tf) {
          node.position = tf.position;
          node.rotation = tf.rotation;
          node.scale = tf.scale;
        }
      }
    }

    if (opts.lookAtTarget) {
      const rawTid = resolveId(opts.lookAtTarget);
      const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
      if (tid && tid !== id) {
        node.lookAtTargetId = tid;
      }
    }

    host.loadGlbModel?.(id, cleanUrl, {
      maxDim,
      clip: clipName,
      speed,
      loop,
      autoRigHumanoid: wantAutoRig,
      characterAction: charAct,
      characterSpeed: charSpeed,
    });
    workingSelected = [id];
    return makeHandle(id);
  };

  const addAsset = (rawAssetKey: string | THREE.Object3D, opts: ScriptAddOptions = {}): ScriptNodeHandle => {
    if (workingNodes.length >= MAX_SCRIPT_OBJECTS) {
      throw new Error(`Batas maksimum ${MAX_SCRIPT_OBJECTS} objek per scene tercapai.`);
    }
    if (rawAssetKey && typeof rawAssetKey === 'object' && (rawAssetKey as THREE.Object3D).isObject3D) {
      const o3 = rawAssetKey as THREE.Object3D;
      const m = o3 as THREE.Mesh;
      if (m.isMesh && m.geometry) {
        return addCustomMesh(m, opts);
      }
      const grp = createGroup(opts.name || o3.name || 'Group_Mesh', [], {
        pivot: opts.position ?? [o3.position.x, o3.position.y, o3.position.z],
      });
      if (opts.rotation) grp.setRotation(opts.rotation[0], opts.rotation[1], opts.rotation[2]);
      if (opts.scale) grp.setScale(opts.scale[0], opts.scale[1], opts.scale[2]);
      if (opts.parent) grp.setParent(opts.parent, Boolean(opts.worldPosition && !opts.position), opts.parentSocket);
      for (const ch of o3.children) grp.add(ch);
      return grp;
    }
    const rawTrimmed = String(rawAssetKey || '').trim();
    if (rawTrimmed.startsWith('/models/') && rawTrimmed.toLowerCase().endsWith('.glb')) {
      return addModel(rawTrimmed, opts as Parameters<typeof addModel>[1]);
    }
    const keyLower = rawTrimmed.toLowerCase();
    const aliasMap: Record<string, string> = {
      cube: 'box',
      cuboid: 'box',
      rect: 'box',
      block: 'box',
      slab: 'box',
      plank: 'box',
      ball: 'sphere',
      orb: 'sphere',
      ellipsoid: 'sphere',
      tube: 'cylinder',
      rod: 'cylinder',
      pillar: 'cylinder',
      pole: 'cylinder',
      disc: 'cylinder',
      disk: 'cylinder',
      pyramid: 'cone',
      donut: 'torus',
      plane: 'plane_2d',
      quad: 'plane_2d',
      circle: 'circle_2d',
      ring: 'ring_2d',
      pill: 'capsule',
      empty: 'group',
      null: 'group',
      pivot: 'group',
      joint: 'group',
      container: 'group',
      root: 'group',
      rig: 'group',
      node: 'group',
    };
    const mappedKey = aliasMap[keyLower] ?? String(rawAssetKey || '').trim();
    const cat = BUILTIN_ASSET_CATALOG.find((c) => c.key === mappedKey);
    let assetKey = mappedKey;
    if (!cat && mappedKey !== 'group') {
      pushLog('warn', [
        `assetKey "${rawAssetKey}" tidak dikenal di katalog — dibuat sebagai group kosong (gunakan primitif valid: box, sphere, cylinder, cone, torus, capsule, icosahedron).`,
      ]);
      assetKey = 'group';
    }
    const built = buildBuiltinObject(assetKey, host.isSoftwareGl, host.maxAniso);
    const id = makeId('scr');
    const kind: SceneNodeMeta['kind'] =
      assetKey === 'group' ? 'group' : (cat?.category ?? 'primitive');
    const hasExplicitLocalPos =
      opts.localPosition !== undefined || opts.position !== undefined;
    const hasExplicitPos = hasExplicitLocalPos || opts.worldPosition !== undefined;
    const defaultObjPos: Vec3Tuple =
      opts.parent && opts.parentSocket
        ? [0, 0, 0]
        : [
            Number(built.object.position.x.toFixed(3)),
            Number(built.object.position.y.toFixed(3)),
            Number(built.object.position.z.toFixed(3)),
          ];
    const pos = hasExplicitPos
      ? opts.parent && opts.parentSocket && !hasExplicitLocalPos
        ? [0, 0, 0] as Vec3Tuple
        : toVec3(opts.localPosition ?? opts.position ?? opts.worldPosition, [0, 0, 0])
      : defaultObjPos;
    const rot = toVec3(opts.rotation, [0, 0, 0]);
    const rawScale = toVec3(opts.scale, [1, 1, 1]);
    const isStandardPrimitive =
      standardUnitsMode && kind === 'primitive' && assetKey !== 'group';
    let scale: Vec3Tuple = rawScale;
    if (opts.size !== undefined || isStandardPrimitive) {
      const targetSize: Vec3Tuple =
        opts.size !== undefined
          ? typeof opts.size === 'number' && Number.isFinite(opts.size)
            ? [opts.size, opts.size, opts.size]
            : toVec3(opts.size, [1, 1, 1])
          : rawScale;
      built.object.scale.set(1, 1, 1);
      built.object.updateMatrixWorld(true);
      const lb = getObjectLocalBounds(built.object);
      if (lb) {
        const bx = Math.abs(lb.max[0] - lb.min[0]);
        const by = Math.abs(lb.max[1] - lb.min[1]);
        const bz = Math.abs(lb.max[2] - lb.min[2]);
        scale = [
          bx > 1e-4 ? Math.max(0.001, Number((targetSize[0] / bx).toFixed(5))) : rawScale[0],
          by > 1e-4 ? Math.max(0.001, Number((targetSize[1] / by).toFixed(5))) : rawScale[1],
          bz > 1e-4 ? Math.max(0.001, Number((targetSize[2] / bz).toFixed(5))) : rawScale[2],
        ];
      }
    }

    built.object.position.set(pos[0], pos[1], pos[2]);
    built.object.rotation.set(rot[0], rot[1], rot[2]);
    built.object.scale.set(scale[0], scale[1], scale[2]);
    built.object.visible = opts.visible ?? true;

    const presetPatch = opts.materialPreset ? MATERIAL_PRESET_MAP[opts.materialPreset] : undefined;
    const mat: StudioMaterialConfig = {
      ...built.defaultMat,
      ...(presetPatch ?? {}),
      ...(opts.color !== undefined ? { color: opts.color } : {}),
      ...(opts.roughness !== undefined ? { roughness: opts.roughness } : {}),
      ...(opts.metalness !== undefined ? { metalness: opts.metalness } : {}),
      ...(opts.emissive !== undefined ? { emissive: opts.emissive } : {}),
      ...(opts.emissiveIntensity !== undefined ? { emissiveIntensity: opts.emissiveIntensity } : {}),
      ...(opts.clearcoat !== undefined ? { clearcoat: opts.clearcoat } : {}),
      ...(opts.transmission !== undefined ? { transmission: opts.transmission } : {}),
      ...(opts.opacity !== undefined ? { opacity: opts.opacity } : {}),
      ...(opts.doubleSided !== undefined ? { doubleSided: opts.doubleSided } : {}),
      ...(opts.wireframe !== undefined ? { wireframe: opts.wireframe } : {}),
      ...(opts.flatShading !== undefined ? { flatShading: opts.flatShading } : {}),
      ...(opts.texturePreset !== undefined ? { texturePreset: opts.texturePreset } : {}),
      ...(opts.uvRepeatX !== undefined ? { uvRepeatX: opts.uvRepeatX } : {}),
      ...(opts.uvRepeatY !== undefined ? { uvRepeatY: opts.uvRepeatY } : {}),
      ...(opts.uvOffsetX !== undefined ? { uvOffsetX: opts.uvOffsetX } : {}),
      ...(opts.uvOffsetY !== undefined ? { uvOffsetY: opts.uvOffsetY } : {}),
      ...(opts.uvRotationDeg !== undefined ? { uvRotationDeg: opts.uvRotationDeg } : {}),
      ...(opts.bumpScale !== undefined ? { bumpScale: opts.bumpScale } : {}),
      ...(opts.uvAutoScale !== undefined
        ? { uvAutoScale: opts.uvAutoScale }
        : opts.uvRepeatX !== undefined || opts.uvRepeatY !== undefined
        ? { uvAutoScale: false }
        : {}),
    };

    const hasMatOverride =
      Boolean(presetPatch) ||
      opts.color !== undefined ||
      opts.roughness !== undefined ||
      opts.metalness !== undefined ||
      opts.emissive !== undefined ||
      opts.emissiveIntensity !== undefined ||
      opts.clearcoat !== undefined ||
      opts.transmission !== undefined ||
      opts.opacity !== undefined ||
      opts.doubleSided !== undefined ||
      opts.wireframe !== undefined ||
      opts.flatShading !== undefined ||
      opts.texturePreset !== undefined ||
      opts.uvRepeatX !== undefined ||
      opts.uvRepeatY !== undefined ||
      opts.uvOffsetX !== undefined ||
      opts.uvOffsetY !== undefined ||
      opts.uvRotationDeg !== undefined ||
      opts.bumpScale !== undefined ||
      opts.uvAutoScale !== undefined;

    if (
      hasMatOverride &&
      kind !== 'camera' &&
      kind !== 'light' &&
      assetKey !== 'callout_3d' &&
      assetKey !== 'counter_3d' &&
      assetKey !== 'flow_arrow_3d' &&
      assetKey !== 'pie_chart_3d' &&
      assetKey !== 'banner_2d'
    ) {
      applyMaterialConfigToObject(built.object, mat, host.isSoftwareGl, host.maxAniso, true);
    }

    const customCallout: Callout3DConfig | undefined =
      assetKey === 'callout_3d' || opts.callout
        ? { ...DEFAULT_CALLOUT_CONFIG, ...(opts.callout ?? {}) }
        : undefined;
    const customCounter: Counter3DConfig | undefined =
      assetKey === 'counter_3d' || opts.counter
        ? { ...DEFAULT_COUNTER_CONFIG, ...(opts.counter ?? {}) }
        : undefined;
    const customFlowArrow: FlowArrow3DConfig | undefined =
      assetKey === 'flow_arrow_3d' || opts.flowArrow
        ? { ...DEFAULT_FLOW_ARROW_CONFIG, ...(opts.flowArrow ?? {}) }
        : undefined;
    const customPieChart: PieChart3DConfig | undefined =
      assetKey === 'pie_chart_3d' || opts.pieChart
        ? clonePieChartConfig(opts.pieChart)
        : undefined;

    if (customCallout) updateCallout3DTexture(built.object, customCallout);
    if (customCounter) updateAnimatedCounterAtTime(built.object, customCounter, 0);
    if (customFlowArrow) updateFlowArrowAtTime(built.object, customFlowArrow, 0);
    if (customPieChart) updatePieChart3DAtTime(built.object, customPieChart, 0);

    const node: SceneNodeMeta = {
      id,
      name: opts.name || cat?.name || assetKey,
      kind,
      assetKey,
      visible: opts.visible ?? true,
      locked: opts.locked ?? false,
      position: pos,
      rotation: rot,
      scale,
      material: mat,
      keyframes: [],
      lightColor: kind === 'light' ? opts.lightColor ?? opts.color ?? mat.color : undefined,
      lightIntensity: kind === 'light' ? opts.lightIntensity ?? 4 : undefined,
      lightDistance: kind === 'light' ? opts.lightDistance ?? 25 : undefined,
      lightAngle: assetKey === 'spot_light' ? opts.lightAngle ?? 36 : undefined,
      lightCastShadow: kind === 'light' ? opts.lightCastShadow ?? (assetKey !== 'area_light') : undefined,
      cameraTarget: kind === 'camera' ? toVec3(opts.cameraTarget, [0, 0.9, 0]) : undefined,
      cameraFov: kind === 'camera' ? opts.cameraFov ?? 45 : undefined,
      characterAction: assetKey === 'realistic_human' ? opts.characterAction ?? 'idle' : undefined,
      characterSpeed: assetKey === 'realistic_human' ? opts.characterSpeed ?? 1 : undefined,
      lipSyncEnabled: assetKey === 'realistic_human' ? Boolean(opts.lipSyncEnabled) : undefined,
      smoothPath: opts.smoothPath ? true : undefined,
      jointLimits: normalizeJointLimits(opts.jointLimits ?? opts.limits),
      customCallout,
      customCounter,
      customFlowArrow,
      customPieChart,
    };

    if (opts.pivotOffset) {
      const pv = toVec3(opts.pivotOffset, [0, 0, 0]);
      applyPivotDeltaToObject(built.object, pv);
      node.pivotOffset = pv;
    } else if (opts.pivotAnchor) {
      const pv = applyPivotAnchorToObject(built.object, opts.pivotAnchor);
      if (pv) node.pivotOffset = pv;
    } else if (isStandardPrimitive && !opts.placeOnFloor) {
      const pv = applyPivotAnchorToObject(built.object, 'center');
      if (pv) node.pivotOffset = pv;
    }

    if (kind === 'light') host.syncLightProps(built.object, node);
    host.registerObject(id, built.object);
    workingNodes.push(node);
    createdCount += 1;

    if (opts.parent) {
      const rawPid = resolveId(opts.parent);
      const pid = rawPid ? (findNode(rawPid)?.id ?? rawPid) : null;
      if (pid && pid !== id) {
        const useWorldPos = Boolean(opts.worldPosition && !hasExplicitLocalPos);
        if (useWorldPos && opts.worldPosition) {
          const wp = toVec3(opts.worldPosition, pos);
          built.object.position.set(wp[0], wp[1], wp[2]);
        }
        const tf = host.setObjectParent(id, pid, useWorldPos, opts.parentSocket);
        node.parentId = pid;
        if (opts.parentSocket) node.parentSocket = opts.parentSocket;
        if (tf) {
          node.position = tf.position;
          node.rotation = tf.rotation;
          node.scale = tf.scale;
        }
      }
    }

    let placedVerticallyRelative = false;
    if (opts.relativeTo) {
      const rawRel = resolveId(opts.relativeTo);
      const relId = rawRel ? (findNode(rawRel)?.id ?? rawRel) : null;
      const relObj = relId ? host.getObject(relId) : undefined;
      if (relObj && relId !== id) {
        const rel = opts.relation ?? 'on_top';
        node.position = placeObjectRelativeTo(built.object, relObj, {
          relation: rel,
          gap: opts.gap,
          offset: opts.offset ? toVec3(opts.offset, [0, 0, 0]) : undefined,
          align: opts.align,
        });
        explicitlyPositionedIds.add(id);
        placedVerticallyRelative =
          rel === 'on_top' ||
          rel === 'above' ||
          rel === 'under' ||
          rel === 'on_surface' ||
          rel === 'center';
      }
    }

    if ((opts.placeOnFloor || opts.groundToFloor) && !placedVerticallyRelative && !node.parentId) {
      node.position = placeObjectOnFloor(built.object, opts.floorY ?? 0);
    }

    if (opts.lookAtTarget) {
      const rawTid = resolveId(opts.lookAtTarget);
      const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
      if (tid && tid !== id) {
        node.lookAtTargetId = tid;
      }
    }

    workingSelected = [id];
    return makeHandle(id);
  };

  const duplicateById = (
    rootId: string,
    offset: Vec3Tuple = [1.1, 0, 0.8],
    newName?: string
  ): ScriptNodeHandle | null => {
    const rootMeta = workingNodes.find((n) => n.id === rootId);
    if (!rootMeta) return null;
    if (workingNodes.length >= MAX_SCRIPT_OBJECTS) {
      throw new Error(`Batas maksimum ${MAX_SCRIPT_OBJECTS} objek per scene tercapai.`);
    }

    const byId = new Map(workingNodes.map((n) => [n.id, n]));
    const orderedToClone: SceneNodeMeta[] = [];
    const queued = new Set<string>([rootId]);
    const queue = [rootId];
    while (queue.length > 0) {
      const cid = queue.shift()!;
      const meta = byId.get(cid);
      if (!meta) continue;
      orderedToClone.push(meta);
      for (const n of workingNodes) {
        if (n.parentId === cid && !queued.has(n.id)) {
          queued.add(n.id);
          queue.push(n.id);
        }
      }
    }

    const idMap = new Map<string, string>();
    for (const orig of orderedToClone) {
      idMap.set(orig.id, makeId(orig.kind === 'group' ? 'grp' : 'dup'));
    }

    const safeOff = toVec3(offset, [1.1, 0, 0.8]);
    let newRootId: string | null = null;

    for (const orig of orderedToClone) {
      const newId = idMap.get(orig.id)!;
      const isRoot = orig.id === rootId;
      const mappedParentId =
        orig.parentId && idMap.has(orig.parentId) ? idMap.get(orig.parentId) : orig.parentId;
      const nextPos: Vec3Tuple = isRoot
        ? [
            Number((orig.position[0] + safeOff[0]).toFixed(3)),
            Number((orig.position[1] + safeOff[1]).toFixed(3)),
            Number((orig.position[2] + safeOff[2]).toFixed(3)),
          ]
        : [...orig.position];

      const clonedKfs = orig.keyframes.map((kf) => ({
        ...kf,
        id: makeId('kf'),
        position: kf.position ? ([...kf.position] as Vec3Tuple) : undefined,
        rotation: kf.rotation ? ([...kf.rotation] as Vec3Tuple) : undefined,
        scale: kf.scale ? ([...kf.scale] as Vec3Tuple) : undefined,
        cameraTarget: kf.cameraTarget ? ([...kf.cameraTarget] as Vec3Tuple) : undefined,
      }));

      const clonedMeta: SceneNodeMeta = {
        ...orig,
        id: newId,
        parentId: mappedParentId,
        lookAtTargetId:
          orig.lookAtTargetId && idMap.has(orig.lookAtTargetId)
            ? idMap.get(orig.lookAtTargetId)
            : orig.lookAtTargetId,
        lookAtTargetLocalPoint: orig.lookAtTargetLocalPoint
          ? ([...orig.lookAtTargetLocalPoint] as Vec3Tuple)
          : undefined,
        lookAtTargetMeshPath: orig.lookAtTargetMeshPath
          ? [...orig.lookAtTargetMeshPath]
          : undefined,
        name: isRoot ? newName?.trim() || `${orig.name} (Salinan)` : orig.name,
        position: nextPos,
        rotation: [...orig.rotation],
        scale: [...orig.scale],
        material: { ...orig.material },
        keyframes: clonedKfs,
        ...(orig.geometryNodesConfig ? { geometryNodesConfig: { ...orig.geometryNodesConfig } } : {}),
      };

      const origObj = host.getObject(orig.id);
      let newObj: THREE.Object3D;
      if (orig.kind === 'group') {
        const g = new THREE.Group();
        g.name = clonedMeta.name;
        newObj = g;
      } else if (origObj) {
        newObj = cloneOwnObject3D(origObj);
      } else {
        newObj = buildBuiltinObject(orig.assetKey, host.isSoftwareGl, host.maxAniso).object;
      }

      newObj.position.set(nextPos[0], nextPos[1], nextPos[2]);
      newObj.rotation.set(clonedMeta.rotation[0], clonedMeta.rotation[1], clonedMeta.rotation[2]);
      newObj.scale.set(clonedMeta.scale[0], clonedMeta.scale[1], clonedMeta.scale[2]);
      newObj.visible = clonedMeta.visible;
      if (clonedMeta.kind === 'light') host.syncLightProps(newObj, clonedMeta);
      host.registerObject(newId, newObj);
      if (mappedParentId) {
        host.setObjectParent(newId, mappedParentId, false, clonedMeta.parentSocket);
      }
      workingNodes.push(clonedMeta);
      createdCount += 1;
      if (isRoot) newRootId = newId;
    }

    if (newRootId) {
      workingSelected = [newRootId];
      return makeHandle(newRootId);
    }
    return null;
  };

  const addCustomMesh = (
    geometryInput: THREE.BufferGeometry | THREE.Object3D,
    opts: ScriptAddOptions = {}
  ): ScriptNodeHandle => {
    if (workingNodes.length >= MAX_SCRIPT_OBJECTS) {
      throw new Error(`Batas maksimum ${MAX_SCRIPT_OBJECTS} objek per scene tercapai.`);
    }
    if (
      geometryInput &&
      typeof geometryInput === 'object' &&
      (geometryInput as THREE.Object3D).isObject3D
    ) {
      const o3 = geometryInput as THREE.Object3D;
      const asMesh = o3 as THREE.Mesh;
      if (asMesh.isMesh && asMesh.geometry) {
        const rawMat = Array.isArray(asMesh.material) ? asMesh.material[0] : asMesh.material;
        const stdMat = rawMat as THREE.MeshStandardMaterial | undefined;
        const mergedOpts: ScriptAddOptions = {
          name: asMesh.name || 'Custom Mesh',
          position: [asMesh.position.x, asMesh.position.y, asMesh.position.z],
          rotation: [asMesh.rotation.x, asMesh.rotation.y, asMesh.rotation.z],
          scale: [asMesh.scale.x, asMesh.scale.y, asMesh.scale.z],
          ...(stdMat?.color?.isColor ? { color: `#${stdMat.color.getHexString()}` } : {}),
          ...(typeof stdMat?.roughness === 'number' ? { roughness: stdMat.roughness } : {}),
          ...(typeof stdMat?.metalness === 'number' ? { metalness: stdMat.metalness } : {}),
          ...opts,
        };
        return addCustomMesh(asMesh.geometry.clone(), mergedOpts);
      }
      const grp = createGroup(opts.name || o3.name || 'Group_Mesh', [], {
        pivot: opts.position ?? [o3.position.x, o3.position.y, o3.position.z],
      });
      if (opts.rotation) grp.setRotation(opts.rotation[0], opts.rotation[1], opts.rotation[2]);
      if (opts.scale) grp.setScale(opts.scale[0], opts.scale[1], opts.scale[2]);
      if (opts.parent) grp.setParent(opts.parent, Boolean(opts.worldPosition && !opts.position), opts.parentSocket);
      for (const ch of o3.children) grp.add(ch);
      return grp;
    }
    const geometry = geometryInput as THREE.BufferGeometry;
    if (!geometry || !(geometry instanceof THREE.BufferGeometry)) {
      throw new Error('addCustomMesh membutuhkan THREE.BufferGeometry yang valid.');
    }
    const topoReport = validateAndRepairMeshTopology(geometry, {
      autoRepair: true,
      checkWinding: opts.doubleSided !== true,
      ensureUvs: true,
    });
    if (topoReport.triangleCount === 0) {
      throw new Error('Geometri mesh kustom kosong atau tidak memiliki triangle yang valid.');
    }
    topologyCustomMeshCount += 1;
    topologyTotalTriangles += topoReport.triangleCount;
    if (topoReport.repairedWinding || topoReport.replacedNonFinite > 0) {
      topologyRepairedCount += 1;
    }
    if (!topoReport.valid) {
      topologyWarningCount += 1;
      const warnMsg = topoReport.issues.find((i) => i.severity === 'warn')?.message;
      if (warnMsg) {
        pushLog('warn', [`Topologi "${opts.name || 'Custom Mesh'}": ${warnMsg}`]);
      }
    }
    ensureUvAttribute(geometry);
    geometry.computeBoundingBox();
    if (opts.groundToFloor && !opts.pivotAnchor && geometry.boundingBox) {
      geometry.translate(0, -geometry.boundingBox.min.y, 0);
      geometry.computeBoundingBox();
    }
    if (opts.pivotAnchor && geometry.boundingBox) {
      const bb = geometry.boundingBox;
      const c = new THREE.Vector3();
      bb.getCenter(c);
      let ax = c.x;
      let ay = c.y;
      let az = c.z;
      switch (opts.pivotAnchor) {
        case 'top':
          ay = bb.max.y;
          break;
        case 'bottom':
          ay = bb.min.y;
          break;
        case 'left':
          ax = bb.min.x;
          break;
        case 'right':
          ax = bb.max.x;
          break;
        case 'front':
          az = bb.max.z;
          break;
        case 'back':
          az = bb.min.z;
          break;
        case 'center':
        default:
          break;
      }
      geometry.translate(-ax, -ay, -az);
      geometry.computeBoundingBox();
    }
    geometry.computeBoundingSphere();

    const hasVertexColor = Boolean(geometry.attributes.color);
    const presetPatch = opts.materialPreset ? MATERIAL_PRESET_MAP[opts.materialPreset] : undefined;
    const matCfg: StudioMaterialConfig = {
      ...DEFAULT_MATERIAL_CONFIG,
      ...(presetPatch ?? {}),
      color: opts.color ?? presetPatch?.color ?? (hasVertexColor ? '#ffffff' : '#38bdf8'),
      roughness: opts.roughness ?? presetPatch?.roughness ?? 0.35,
      metalness: opts.metalness ?? presetPatch?.metalness ?? 0.2,
      emissive: opts.emissive ?? presetPatch?.emissive ?? '#000000',
      emissiveIntensity: opts.emissiveIntensity ?? presetPatch?.emissiveIntensity ?? 0,
      clearcoat: opts.clearcoat ?? presetPatch?.clearcoat ?? 0,
      transmission: opts.transmission ?? presetPatch?.transmission ?? 0,
      opacity: opts.opacity ?? presetPatch?.opacity ?? 1,
      doubleSided: opts.doubleSided ?? false,
      wireframe: opts.wireframe ?? false,
      flatShading: opts.flatShading ?? false,
      texturePreset: opts.texturePreset ?? presetPatch?.texturePreset ?? 'none',
      ...(opts.uvRepeatX !== undefined ? { uvRepeatX: opts.uvRepeatX } : {}),
      ...(opts.uvRepeatY !== undefined ? { uvRepeatY: opts.uvRepeatY } : {}),
      ...(opts.uvOffsetX !== undefined ? { uvOffsetX: opts.uvOffsetX } : {}),
      ...(opts.uvOffsetY !== undefined ? { uvOffsetY: opts.uvOffsetY } : {}),
      ...(opts.uvRotationDeg !== undefined ? { uvRotationDeg: opts.uvRotationDeg } : {}),
      ...(opts.bumpScale !== undefined ? { bumpScale: opts.bumpScale } : {}),
      ...(opts.uvAutoScale !== undefined
        ? { uvAutoScale: opts.uvAutoScale }
        : opts.uvRepeatX !== undefined || opts.uvRepeatY !== undefined
        ? { uvAutoScale: false }
        : {}),
    };

    const threeMat = new THREE.MeshPhysicalMaterial({
      color: matCfg.color,
      roughness: matCfg.roughness,
      metalness: matCfg.metalness,
      clearcoat: matCfg.clearcoat,
      transmission: matCfg.transmission,
      wireframe: matCfg.wireframe,
      flatShading: matCfg.flatShading,
      vertexColors: hasVertexColor,
      transparent: matCfg.opacity < 0.99 || matCfg.transmission > 0.02,
      opacity: matCfg.opacity,
      side: matCfg.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(geometry, threeMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    applyMaterialConfigToObject(mesh, matCfg, host.isSoftwareGl, host.maxAniso, true);

    const hasExplicitLocalCustom =
      opts.localPosition !== undefined || opts.position !== undefined;
    const pos: Vec3Tuple =
      opts.parent && opts.parentSocket && !hasExplicitLocalCustom
        ? [0, 0, 0]
        : toVec3(opts.localPosition ?? opts.position ?? opts.worldPosition, [0, 0, 0]);
    const rot = toVec3(opts.rotation, [0, 0, 0]);
    const scale = toVec3(opts.scale, [1, 1, 1]);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.visible = opts.visible ?? true;

    const id = makeId('mesh');
    const node: SceneNodeMeta = {
      id,
      name: opts.name || 'Custom Mesh',
      kind: 'custom_mesh',
      assetKey: 'custom_script_mesh',
      hasCustomGeometry: true,
      visible: opts.visible ?? true,
      locked: opts.locked ?? false,
      position: pos,
      rotation: rot,
      scale,
      material: matCfg,
      keyframes: [],
      smoothPath: opts.smoothPath ? true : undefined,
      jointLimits: normalizeJointLimits(opts.jointLimits ?? opts.limits),
    };
    if (opts.pivotOffset) {
      const pv = toVec3(opts.pivotOffset, [0, 0, 0]);
      applyPivotDeltaToObject(mesh, pv);
      node.pivotOffset = pv;
    }
    host.registerObject(id, mesh);
    workingNodes.push(node);
    createdCount += 1;
    if (opts.parent) {
      const rawPid = resolveId(opts.parent);
      const pid = rawPid ? (findNode(rawPid)?.id ?? rawPid) : null;
      if (pid && pid !== id) {
        const useWorldPos = Boolean(opts.worldPosition && !hasExplicitLocalCustom);
        if (useWorldPos && opts.worldPosition) {
          const wp = toVec3(opts.worldPosition, pos);
          mesh.position.set(wp[0], wp[1], wp[2]);
        }
        const tf = host.setObjectParent(id, pid, useWorldPos, opts.parentSocket);
        node.parentId = pid;
        if (opts.parentSocket) node.parentSocket = opts.parentSocket;
        if (tf) {
          node.position = tf.position;
          node.rotation = tf.rotation;
          node.scale = tf.scale;
        }
      }
    }
    let placedVerticallyRelative = false;
    if (opts.relativeTo) {
      const rawRel = resolveId(opts.relativeTo);
      const relId = rawRel ? (findNode(rawRel)?.id ?? rawRel) : null;
      const relObj = relId ? host.getObject(relId) : undefined;
      if (relObj && relId !== id) {
        const rel = opts.relation ?? 'on_top';
        node.position = placeObjectRelativeTo(mesh, relObj, {
          relation: rel,
          gap: opts.gap,
          offset: opts.offset ? toVec3(opts.offset, [0, 0, 0]) : undefined,
          align: opts.align,
        });
        explicitlyPositionedIds.add(id);
        placedVerticallyRelative =
          rel === 'on_top' ||
          rel === 'above' ||
          rel === 'under' ||
          rel === 'on_surface' ||
          rel === 'center';
      }
    }
    if (opts.placeOnFloor && !placedVerticallyRelative && !node.parentId) {
      node.position = placeObjectOnFloor(mesh, opts.floorY ?? 0);
    }
    if (opts.lookAtTarget) {
      const rawTid = resolveId(opts.lookAtTarget);
      const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
      if (tid && tid !== id) {
        node.lookAtTargetId = tid;
      }
    }
    workingSelected = [id];
    return makeHandle(id);
  };

  const createGroup = (
    name: string,
    items: Array<string | ScriptNodeHandle> = [],
    opts: { pivot?: PivotAnchorMode | Vec3Tuple } = {}
  ): ScriptNodeHandle => {
    const groupId = makeId('grp');
    const grpObj = new THREE.Group();
    grpObj.name = name || 'Grup Script';

    const rawChildIds = Array.from(
      new Set(
        items
          .map((it) => resolveId(it))
          .filter((cid): cid is string => Boolean(cid) && workingNodes.some((n) => n.id === cid))
      )
    );
    const rawChildSet = new Set(rawChildIds);
    const byId = new Map(workingNodes.map((n) => [n.id, n]));
    const childIds = rawChildIds.filter((cid) => {
      let cur = byId.get(cid)?.parentId;
      const seen = new Set<string>();
      while (cur && !seen.has(cur)) {
        if (rawChildSet.has(cur)) return false;
        seen.add(cur);
        cur = byId.get(cur)?.parentId;
      }
      return true;
    });

    // Place group pivot according to opts.pivot (default: bottom-center of children's combined world Box3)
    const anchorPos = new THREE.Vector3();
    if (Array.isArray(opts.pivot)) {
      const pv = toVec3(opts.pivot, [0, 0, 0]);
      anchorPos.set(pv[0], pv[1], pv[2]);
    } else if (childIds.length > 0) {
      let minX = Infinity;
      let minY = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let maxZ = -Infinity;
      let hasBounds = false;
      const fallbackSum = new THREE.Vector3();
      let fallbackCount = 0;
      const tmp = new THREE.Vector3();

      for (const cid of childIds) {
        const o = host.getObject(cid);
        if (!o) continue;
        const b = computeObjectWorldBounds(o);
        if (b.hasGeometry) {
          minX = Math.min(minX, b.min[0]);
          minY = Math.min(minY, b.min[1]);
          minZ = Math.min(minZ, b.min[2]);
          maxX = Math.max(maxX, b.max[0]);
          maxY = Math.max(maxY, b.max[1]);
          maxZ = Math.max(maxZ, b.max[2]);
          hasBounds = true;
        }
        o.getWorldPosition(tmp);
        fallbackSum.add(tmp);
        fallbackCount += 1;
      }

      if (hasBounds) {
        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;
        const cz = (minZ + maxZ) * 0.5;
        const pMode = opts.pivot ?? 'bottom';
        const px = pMode === 'left' ? minX : pMode === 'right' ? maxX : cx;
        const py = pMode === 'bottom' ? minY : pMode === 'top' ? maxY : cy;
        const pz = pMode === 'back' ? minZ : pMode === 'front' ? maxZ : cz;
        anchorPos.set(
          Number(px.toFixed(3)),
          Number(py.toFixed(3)),
          Number(pz.toFixed(3))
        );
      } else if (fallbackCount > 0) {
        fallbackSum.divideScalar(fallbackCount);
        anchorPos.copy(fallbackSum);
      }
    }

    grpObj.position.copy(anchorPos);
    grpObj.updateMatrixWorld(true);
    host.registerObject(groupId, grpObj);

    const grpNode: SceneNodeMeta = {
      id: groupId,
      name: name || 'Grup Script',
      kind: 'group',
      assetKey: 'group',
      visible: true,
      locked: false,
      position: [anchorPos.x, anchorPos.y, anchorPos.z],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      material: { ...DEFAULT_MATERIAL_CONFIG },
      keyframes: [],
    };
    workingNodes.push(grpNode);
    createdCount += 1;

    const grpWorld = grpObj.matrixWorld.clone();
    for (const cid of childIds) {
      const ch = workingNodes.find((n) => n.id === cid);
      const oldParentObj =
        host.getObject(cid)?.parent ?? (ch?.parentId ? host.getObject(ch.parentId) : undefined);
      oldParentObj?.updateWorldMatrix(true, false);
      const oldParentWorld = oldParentObj ? oldParentObj.matrixWorld.clone() : new THREE.Matrix4();

      const tf = host.setObjectParent(cid, groupId, true);
      if (ch) {
        ch.parentId = groupId;
        ch.parentSocket = undefined;
        if (ch.keyframes.length > 0) {
          const remapped = remapNodeForParentChange(ch, oldParentWorld, grpWorld);
          ch.position = remapped.position;
          ch.rotation = remapped.rotation;
          ch.scale = remapped.scale;
          ch.keyframes = remapped.keyframes;
        } else if (tf) {
          ch.position = tf.position;
          ch.rotation = tf.rotation;
          ch.scale = tf.scale;
        }
      }
    }

    workingSelected = [groupId];
    return makeHandle(groupId);
  };

  let localCursor3D: Vec3Tuple = host.cursor3D ? [...host.cursor3D] : [0, 0, 0];

  const kx = {
    clear() {
      removedCount += workingNodes.length;
      host.clearViewport();
      workingNodes = [];
      workingSelected = [];
    },
    useStandardUnits(enabled = true) {
      standardUnitsMode = Boolean(enabled);
      return kx;
    },
    add: addAsset,
    addModel,
    addCustomMesh,
    addSketch(
      mode: SketchBuildMode = 'extrude3d',
      points: Point2D[] = [],
      opts: ScriptAddOptions & Partial<SketchBuildOptions> = {}
    ) {
      const {
        smoothSpline,
        extrudeDepth,
        bevelSize,
        bevelThickness,
        latheSegments,
        tubeRadius,
        ...baseOpts
      } = opts;
      const geo = buildGeometryFrom2DSketch(points, {
        mode,
        smoothSpline: smoothSpline ?? mode === 'lathe3d',
        extrudeDepth: extrudeDepth ?? 0.35,
        bevelSize: bevelSize ?? 0.03,
        bevelThickness: bevelThickness ?? 0.03,
        latheSegments: latheSegments ?? 32,
        tubeRadius: tubeRadius ?? 0.12,
      });
      return addCustomMesh(geo, {
        name: opts.name || `Sketch_${mode}`,
        doubleSided: mode === 'shape2d',
        ...baseOpts,
      });
    },
    addPolyPen(
      points3d: Vec3Tuple[] = [],
      outputMode: PolyDrawOutputMode = 'tube',
      param = 0.2,
      opts: ScriptAddOptions = {}
    ) {
      const vecs = (Array.isArray(points3d) ? points3d : []).map((p) => {
        const v = toVec3(p, [0, 0, 0]);
        return new THREE.Vector3(v[0], v[1], v[2]);
      });
      const geo = buildGeometryFrom3DPoints(vecs, outputMode, param);
      return addCustomMesh(geo, {
        name: opts.name || `PolyPen_${outputMode}`,
        doubleSided: outputMode === 'wall',
        ...opts,
      });
    },
    addLoft(
      profiles: LoftProfileInput[] = [],
      opts: ScriptAddOptions & LoftBuildOptions = {}
    ) {
      const {
        radialSegments,
        longitudinalSteps,
        closedCaps,
        smoothSpline,
        center,
        groundToFloor,
        ...baseOpts
      } = opts;
      const geo = buildLoftBufferGeometry(profiles, {
        radialSegments,
        longitudinalSteps,
        closedCaps,
        smoothSpline,
        center,
        groundToFloor,
      });
      return addCustomMesh(geo, {
        name: opts.name || 'Loft_Mesh',
        doubleSided: closedCaps === false ? (opts.doubleSided ?? true) : opts.doubleSided,
        ...baseOpts,
      });
    },
    addParametricSurface(
      fnUV: ParametricSurfaceFn,
      segU = 32,
      segV = 24,
      opts: ScriptAddOptions & ParametricSurfaceOptions = {}
    ) {
      if (typeof fnUV !== 'function') {
        throw new Error('addParametricSurface membutuhkan fungsi (u, v) => [x, y, z].');
      }
      const { checkWinding, center, groundToFloor, ...baseOpts } = opts;
      const geo = buildParametricSurfaceGeometry(fnUV, segU, segV, {
        checkWinding,
        center,
        groundToFloor,
      });
      return addCustomMesh(geo, {
        name: opts.name || 'Parametric_Mesh',
        doubleSided: opts.doubleSided ?? true,
        ...baseOpts,
      });
    },
    addGeometryNodes(
      cfgOrPreset: GeometryNodesPresetId | AiGeometryNodesSpec,
      opts: ScriptAddOptions = {}
    ) {
      const resolved = resolveGeometryNodesConfig(cfgOrPreset);
      const evaluated = evaluateGeometryNodesGraph(resolved);
      host.setGeometryNodesConfig?.(resolved);
      const handle = addCustomMesh(evaluated.geometry, {
        name: opts.name || `GeoNodes_${resolved.baseShape}`,
        color: opts.color ?? (evaluated.hasVertexColor ? '#ffffff' : '#14b8a6'),
        roughness: opts.roughness ?? 0.28,
        metalness: opts.metalness ?? 0.25,
        ...opts,
      });
      const node = workingNodes.find((n) => n.id === handle.id);
      if (node) node.geometryNodesConfig = { ...resolved };
      return handle;
    },
    rng(seed = 1337) {
      return createSeededRng(seed);
    },
    noise2D(x: number, y: number, seed = 1337) {
      return noise2D(x, y, seed);
    },
    noise3D(x: number, y: number, z: number, seed = 1337) {
      return noise3D(x, y, z, seed);
    },
    fbm(
      x: number,
      y: number,
      octavesOrOpts: number | { octaves?: number; lacunarity?: number; gain?: number; seed?: number } = {},
      lacunarity?: number,
      gain?: number,
      seed?: number
    ) {
      const opts =
        typeof octavesOrOpts === 'number'
          ? { octaves: octavesOrOpts, lacunarity, gain, seed }
          : octavesOrOpts;
      return fbm2D(x, y, opts);
    },
    voronoi(
      x: number,
      y: number,
      seedOrOpts: number | { jitter?: number; seed?: number } = {},
      jitter?: number
    ) {
      const opts =
        typeof seedOrOpts === 'number'
          ? { seed: seedOrOpts, jitter }
          : seedOrOpts;
      return voronoi2D(x, y, opts);
    },
    addTerrain(
      opts: Omit<ScriptAddOptions & ProceduralTerrainOptions, 'islandFalloff'> & {
          width?: number;
          depth?: number;
          segX?: number;
          segZ?: number;
          amplitude?: number;
          ridge?: boolean;
          terraced?: boolean | number;
          islandFalloff?: number | boolean;
        } = {}
    ) {
      const {
        sizeX,
        sizeZ,
        width,
        depth,
        segmentsX,
        segmentsZ,
        segX,
        segZ,
        height,
        amplitude,
        frequency,
        octaves,
        seed,
        noiseType,
        ridge,
        terraceSteps,
        terraced,
        islandFalloff,
        vertexColors,
        colorLow,
        colorMid,
        colorHigh,
        ...baseOpts
      } = opts;
      const tOpts: ProceduralTerrainOptions = {
        sizeX: sizeX ?? width,
        sizeZ: sizeZ ?? depth,
        segmentsX: segmentsX ?? segX,
        segmentsZ: segmentsZ ?? segZ,
        height: height ?? amplitude,
        frequency,
        octaves,
        seed,
        noiseType: noiseType ?? (ridge ? 'ridged' : undefined),
        terraceSteps:
          terraceSteps ??
          (terraced === true ? 6 : typeof terraced === 'number' ? terraced : undefined),
        islandFalloff:
          typeof islandFalloff === 'boolean' ? (islandFalloff ? 0.65 : 0) : islandFalloff,
        vertexColors,
        colorLow,
        colorMid,
        colorHigh,
      };
      const geo = buildProceduralTerrainGeometry(tOpts);
      const handle = addCustomMesh(geo, {
        name: opts.name || 'Terrain_Prosedural',
        color: opts.color ?? (vertexColors === false ? '#4d7c4f' : '#ffffff'),
        roughness: opts.roughness ?? 0.9,
        metalness: opts.metalness ?? 0.02,
        ...baseOpts,
      });
      const obj = host.getObject(handle.id);
      if (obj) {
        obj.userData.__proceduralTerrainSampler = (lx: number, lz: number) =>
          sampleTerrainHeight(lx, lz, tOpts);
      }
      return handle;
    },
    addGear(
      opts: ScriptAddOptions &
        ProceduralGearOptions & {
          pitchRadius?: number;
          moduleSize?: number;
        } = {}
    ) {
      const {
        teeth,
        outerRadius,
        pitchRadius,
        moduleSize,
        innerRadius,
        boreRadius,
        thickness,
        bevelSize,
        ...baseOpts
      } = opts;
      const derivedOuter =
        outerRadius ??
        (typeof pitchRadius === 'number'
          ? pitchRadius * 1.12
          : typeof moduleSize === 'number'
            ? moduleSize * ((teeth ?? 16) * 0.5 + 1)
            : undefined);
      const geo = buildProceduralGearGeometry({
        teeth,
        outerRadius: derivedOuter,
        innerRadius,
        boreRadius,
        thickness,
        bevelSize,
      });
      return addCustomMesh(geo, {
        name: opts.name || `Gear_${teeth ?? 16}T`,
        color: opts.color ?? '#94a3b8',
        metalness: opts.metalness ?? 0.85,
        roughness: opts.roughness ?? 0.25,
        ...baseOpts,
      });
    },
    addHelix(
      opts: ScriptAddOptions &
        ProceduralHelixOptions & {
          pitch?: number;
          tubularSegments?: number;
        } = {}
    ) {
      const {
        radius,
        height,
        pitch,
        turns,
        tubeRadius,
        doubleHelix,
        taperTop,
        segments,
        tubularSegments,
        radialSegments,
        ...baseOpts
      } = opts;
      const derivedHeight =
        height ?? (typeof pitch === 'number' ? pitch * (turns ?? 4) : undefined);
      const geo = buildProceduralHelixGeometry({
        radius,
        height: derivedHeight,
        turns,
        tubeRadius,
        doubleHelix,
        taperTop,
        segments: segments ?? tubularSegments,
        radialSegments,
      });
      return addCustomMesh(geo, {
        name: opts.name || 'Helix_Prosedural',
        color: opts.color ?? '#38bdf8',
        roughness: opts.roughness ?? 0.25,
        metalness: opts.metalness ?? 0.4,
        ...baseOpts,
      });
    },
    addArch(opts: ScriptAddOptions & ProceduralArchOptions = {}) {
      const { span, height, depth, thickness, segments, pointed, ...baseOpts } = opts;
      const geo = buildProceduralArchGeometry({
        span,
        height,
        depth,
        thickness,
        segments,
        pointed,
      });
      return addCustomMesh(geo, {
        name: opts.name || 'Lengkungan_Arch',
        color: opts.color ?? '#cbd5e1',
        roughness: opts.roughness ?? 0.72,
        ...baseOpts,
      });
    },
    addCrystal(
      opts: ScriptAddOptions &
        ProceduralCrystalOptions & {
          pointRatio?: number;
          clusterCount?: number;
        } = {}
    ) {
      const {
        radius,
        height,
        sides,
        tipHeight,
        pointRatio,
        seed,
        clusters,
        clusterCount,
        ...baseOpts
      } = opts;
      const derivedTip =
        tipHeight ??
        (typeof pointRatio === 'number' ? pointRatio * (height ?? 1.8) : undefined);
      const geo = buildProceduralCrystalGeometry({
        radius,
        height,
        sides,
        tipHeight: derivedTip,
        seed,
        clusters: clusters ?? clusterCount,
      });
      return addCustomMesh(geo, {
        name: opts.name || 'Kristal_Prosedural',
        color: opts.color ?? '#67e8f9',
        roughness: opts.roughness ?? 0.14,
        metalness: opts.metalness ?? 0.12,
        clearcoat: opts.clearcoat ?? 0.85,
        flatShading: opts.flatShading ?? true,
        ...baseOpts,
      });
    },
    addSweep(
      arg0: Array<[number, number] | { x: number; y: number }> | Vec3Tuple[],
      arg1: Vec3Tuple[] | number | Array<[number, number] | { x: number; y: number }>,
      opts: ScriptAddOptions & ProceduralSweepOptions & { tubularSegments?: number; radialSegments?: number } = {}
    ) {
      const { steps, tubularSegments, radialSegments, closed, closedCaps, twistDeg, taperStart, taperEnd, ...baseOpts } = opts;
      const isArg0Vec3Path =
        Array.isArray(arg0) &&
        arg0.length > 0 &&
        Array.isArray(arg0[0]) &&
        arg0[0].length >= 3;
      let profile2D: Array<[number, number] | { x: number; y: number }>;
      let path3D: Vec3Tuple[];
      if (isArg0Vec3Path && !Array.isArray(arg1)) {
        path3D = arg0 as Vec3Tuple[];
        const rad = typeof arg1 === 'number' && Number.isFinite(arg1) && arg1 > 0.002 ? arg1 : 0.12;
        const sides = Math.max(6, Math.min(24, Math.round(radialSegments ?? 12)));
        profile2D = Array.from({ length: sides }, (_, idx) => {
          const a = (idx / sides) * Math.PI * 2;
          return [Math.cos(a) * rad, Math.sin(a) * rad] as [number, number];
        });
      } else if (
        isArg0Vec3Path &&
        Array.isArray(arg1) &&
        arg1.length > 0 &&
        (!Array.isArray(arg1[0]) || arg1[0].length === 2)
      ) {
        path3D = arg0 as Vec3Tuple[];
        profile2D = arg1 as Array<[number, number] | { x: number; y: number }>;
      } else {
        profile2D = arg0 as Array<[number, number] | { x: number; y: number }>;
        path3D = (Array.isArray(arg1) ? arg1 : []) as Vec3Tuple[];
      }
      const geo = buildProceduralSweepGeometry(profile2D, path3D, {
        steps: steps ?? tubularSegments,
        closed,
        closedCaps,
        twistDeg,
        taperStart,
        taperEnd,
      });
      return addCustomMesh(geo, {
        name: opts.name || 'Sweep_Mesh',
        ...baseOpts,
      });
    },
    addTree(
      opts: ScriptAddOptions &
        ProceduralLSystemTreeOptions & {
          iterations?: number;
          angleDeg?: number;
          trunkHeight?: number;
          foliageColor?: string;
        } = {}
    ) {
      const {
        seed,
        height,
        trunkHeight,
        trunkRadius,
        branches,
        depth,
        iterations,
        spreadDeg,
        angleDeg,
        droop,
        leafClusters,
        barkColor,
        leafColor,
        foliageColor,
        leafMode,
        ...baseOpts
      } = opts;
      const geo = buildProceduralLSystemTreeGeometry({
        seed,
        height: height ?? trunkHeight,
        trunkRadius,
        branches,
        depth: depth ?? iterations,
        spreadDeg: spreadDeg ?? angleDeg,
        droop,
        leafClusters,
        barkColor,
        leafColor: leafColor ?? foliageColor,
        leafMode,
      });
      return addCustomMesh(geo, {
        name: opts.name || 'Pohon_LSystem',
        color: opts.color ?? '#ffffff',
        roughness: opts.roughness ?? 0.85,
        metalness: opts.metalness ?? 0.0,
        flatShading: opts.flatShading ?? true,
        ...baseOpts,
      });
    },
    addLSystem(
      opts: ScriptAddOptions &
        ProceduralLSystemTreeOptions & {
          iterations?: number;
          angleDeg?: number;
          trunkHeight?: number;
          foliageColor?: string;
        } = {}
    ) {
      return kx.addTree(opts);
    },
    addArray(
      template:
        | string
        | ScriptNodeHandle
        | ((idx: number, pos: Vec3Tuple, rotY: number) => ScriptNodeHandle | null | undefined),
      opts: {
        mode?: 'radial' | 'linear' | 'grid' | 'spiral' | 'phyllotaxis';
        count?: number;
        radius?: number;
        spacing?: number;
        cols?: number;
        heightStep?: number;
        jitter?: number;
        seed?: number;
        center?: Vec3Tuple;
        alignToCenter?: boolean;
        namePrefix?: string;
      } = {}
    ) {
      const isBuilder = typeof template === 'function';
      const rawId = isBuilder ? null : resolveId(template);
      const src = rawId ? findNode(rawId) : undefined;
      if (!isBuilder && !src) return [];
      const count = Math.max(1, Math.min(48, Math.round(opts.count ?? 6)));
      const mode = opts.mode ?? 'radial';
      const radius = opts.radius ?? 2.2;
      const spacing = opts.spacing ?? 1.4;
      const cols = Math.max(2, Math.round(opts.cols ?? Math.ceil(Math.sqrt(count))));
      const heightStep = opts.heightStep ?? 0.25;
      const jitter = opts.jitter ?? 0;
      const rng = createSeededRng(opts.seed ?? 1337);
      const center = toVec3(
        opts.center,
        src ? [src.position[0], src.position[1], src.position[2]] : [0, 0, 0]
      );
      const golden = Math.PI * (3 - Math.sqrt(5));
      const out: ScriptNodeHandle[] = [];

      for (let i = 0; i < count; i++) {
        let tx = center[0];
        let ty = center[1];
        let tz = center[2];
        let ry = src ? src.rotation[1] : 0;
        if (mode === 'linear') {
          tx += (i - (count - 1) * 0.5) * spacing;
        } else if (mode === 'grid') {
          const rows = Math.ceil(count / cols);
          const col = i % cols;
          const row = Math.floor(i / cols);
          tx += (col - (cols - 1) * 0.5) * spacing;
          tz += (row - (rows - 1) * 0.5) * spacing;
        } else if (mode === 'spiral') {
          const a = (i / Math.max(4, count * 0.5)) * Math.PI * 2;
          tx += Math.cos(a) * radius;
          tz += Math.sin(a) * radius;
          ty += i * heightStep;
          if (opts.alignToCenter !== false) ry = -a;
        } else if (mode === 'phyllotaxis') {
          const a = i * golden;
          const r = Math.sqrt(i + 0.5) * (spacing * 0.65);
          tx += Math.cos(a) * r;
          tz += Math.sin(a) * r;
          ty += i * heightStep;
          if (opts.alignToCenter !== false) ry = -a;
        } else {
          const a = (i / count) * Math.PI * 2;
          tx += Math.cos(a) * radius;
          tz += Math.sin(a) * radius;
          if (opts.alignToCenter !== false) ry = -a;
        }

        if (jitter > 0.001) {
          tx += (rng() - 0.5) * jitter;
          tz += (rng() - 0.5) * jitter;
        }

        const rx = src ? src.rotation[0] : 0;
        const rz = src ? src.rotation[2] : 0;
        const dup = isBuilder
          ? (template as (idx: number, pos: Vec3Tuple, rotY: number) => ScriptNodeHandle | null | undefined)(
              i,
              [Number(tx.toFixed(3)), Number(ty.toFixed(3)), Number(tz.toFixed(3))],
              Number(ry.toFixed(4))
            )
          : duplicateById(
              src!.id,
              [0, 0, 0],
              `${opts.namePrefix || src!.name}_${i + 1}`
            );
        if (dup) {
          dup.setPosition(Number(tx.toFixed(3)), Number(ty.toFixed(3)), Number(tz.toFixed(3)));
          dup.setRotation(rx, Number(ry.toFixed(4)), rz);
          explicitlyPositionedIds.add(dup.id);
          out.push(dup);
        }
      }
      return out;
    },
    scatterOn(
      surfaceTarget: string | ScriptNodeHandle,
      arg1:
        | number
        | string
        | ((
            idx: number,
            pos: Vec3Tuple,
            normal: Vec3Tuple,
            rng: () => number
          ) => ScriptNodeHandle | null | undefined),
      arg2?:
        | string
        | ((
            idx: number,
            pos: Vec3Tuple,
            normal: Vec3Tuple,
            rng: () => number
          ) => ScriptNodeHandle | null | undefined)
        | {
            count?: number;
            seed?: number;
            alignNormal?: boolean;
            alignToNormal?: boolean;
            minScale?: number;
            maxScale?: number;
            scaleRange?: [number, number];
            minSlopeY?: number;
            maxSlopeDeg?: number;
            margin?: number;
            randomYaw?: boolean;
          },
      arg3: {
        seed?: number;
        alignNormal?: boolean;
        alignToNormal?: boolean;
        minScale?: number;
        maxScale?: number;
        scaleRange?: [number, number];
        minSlopeY?: number;
        maxSlopeDeg?: number;
        margin?: number;
        randomYaw?: boolean;
      } = {}
    ) {
      type ScatterBuilder =
        | string
        | ((
            idx: number,
            pos: Vec3Tuple,
            normal: Vec3Tuple,
            rng: () => number
          ) => ScriptNodeHandle | null | undefined);
      type ScatterOpts = {
        count?: number;
        seed?: number;
        alignNormal?: boolean;
        alignToNormal?: boolean;
        minScale?: number;
        maxScale?: number;
        scaleRange?: [number, number];
        minSlopeY?: number;
        maxSlopeDeg?: number;
        margin?: number;
        randomYaw?: boolean;
      };
      let count = 12;
      let builderOrAssetKey: ScatterBuilder;
      let opts: ScatterOpts;
      if (typeof arg1 === 'number') {
        count = arg1;
        builderOrAssetKey = (arg2 as ScatterBuilder) ?? 'box';
        opts = arg3 ?? {};
      } else {
        builderOrAssetKey = arg1;
        opts = (typeof arg2 === 'object' && arg2 !== null ? arg2 : {}) as ScatterOpts;
        count = typeof opts.count === 'number' ? opts.count : 12;
      }

      const rawId = resolveId(surfaceTarget);
      const surfNode = rawId ? findNode(rawId) : undefined;
      const surfObj = surfNode ? host.getObject(surfNode.id) : undefined;
      if (!surfObj) return [];

      surfObj.updateWorldMatrix(true, true);
      const tris: Array<{
        a: THREE.Vector3;
        b: THREE.Vector3;
        c: THREE.Vector3;
        n: THREE.Vector3;
        area: number;
      }> = [];
      const va = new THREE.Vector3();
      const vb = new THREE.Vector3();
      const vc = new THREE.Vector3();
      const e1 = new THREE.Vector3();
      const e2 = new THREE.Vector3();
      const nrm = new THREE.Vector3();
      const bounds = computeObjectWorldBounds(surfObj);
      const margin = Math.max(0, Number(opts.margin) || 0);
      const minSlopeY =
        typeof opts.minSlopeY === 'number' && Number.isFinite(opts.minSlopeY)
          ? opts.minSlopeY
          : typeof opts.maxSlopeDeg === 'number' && Number.isFinite(opts.maxSlopeDeg)
            ? Math.cos((Math.max(0, Math.min(89, opts.maxSlopeDeg)) * Math.PI) / 180)
            : 0.45;

      surfObj.traverse((child) => {
        if (!child.visible || child.userData?.isHelperMesh) return;
        const m = child as THREE.Mesh;
        if (!m.isMesh || !m.geometry?.attributes?.position) return;
        const posAttr = m.geometry.attributes.position as THREE.BufferAttribute;
        const idxAttr = m.geometry.index;
        const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
        for (let t = 0; t < triCount; t++) {
          const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
          const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
          va.fromBufferAttribute(posAttr, i0).applyMatrix4(m.matrixWorld);
          vb.fromBufferAttribute(posAttr, i1).applyMatrix4(m.matrixWorld);
          vc.fromBufferAttribute(posAttr, i2).applyMatrix4(m.matrixWorld);
          e1.subVectors(vb, va);
          e2.subVectors(vc, va);
          nrm.crossVectors(e1, e2);
          const doubleArea = nrm.length();
          if (doubleArea < 1e-6) continue;
          nrm.divideScalar(doubleArea);
          if (nrm.y < minSlopeY) continue;
          const cx = (va.x + vb.x + vc.x) / 3;
          const cz = (va.z + vb.z + vc.z) / 3;
          if (
            margin > 0 &&
            (cx < bounds.min[0] + margin ||
              cx > bounds.max[0] - margin ||
              cz < bounds.min[2] + margin ||
              cz > bounds.max[2] - margin)
          ) {
            continue;
          }
          tris.push({
            a: va.clone(),
            b: vb.clone(),
            c: vc.clone(),
            n: nrm.clone(),
            area: doubleArea * 0.5,
          });
        }
      });

      if (tris.length === 0) return [];
      const cdf = new Float64Array(tris.length);
      let acc = 0;
      for (let i = 0; i < tris.length; i++) {
        acc += tris[i].area;
        cdf[i] = acc;
      }

      const rng = createSeededRng(opts.seed ?? 1337);
      const safeCount = Math.max(1, Math.min(80, Math.round(count)));
      const up = new THREE.Vector3(0, 1, 0);
      const alignNormal = opts.alignNormal ?? opts.alignToNormal ?? false;
      const scaleLo = opts.minScale ?? opts.scaleRange?.[0];
      const scaleHi = opts.maxScale ?? opts.scaleRange?.[1];
      const out: ScriptNodeHandle[] = [];

      for (let i = 0; i < safeCount; i++) {
        const pick = rng() * acc;
        let lo = 0;
        let hi = tris.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (cdf[mid] < pick) lo = mid + 1;
          else hi = mid;
        }
        const tri = tris[lo];
        let r1 = Math.sqrt(rng());
        let r2 = rng();
        if (r1 + r2 > 1) {
          r1 = 1 - r1;
          r2 = 1 - r2;
        }
        const pt = tri.a
          .clone()
          .multiplyScalar(1 - r1 - r2)
          .addScaledVector(tri.b, r1)
          .addScaledVector(tri.c, r2);
        const posTuple: Vec3Tuple = [
          Number(pt.x.toFixed(3)),
          Number(pt.y.toFixed(3)),
          Number(pt.z.toFixed(3)),
        ];
        const nTuple: Vec3Tuple = [
          Number(tri.n.x.toFixed(3)),
          Number(tri.n.y.toFixed(3)),
          Number(tri.n.z.toFixed(3)),
        ];

        const spawned =
          typeof builderOrAssetKey === 'function'
            ? builderOrAssetKey(i, posTuple, nTuple, rng)
            : addAsset(builderOrAssetKey, { name: `Scatter_${i + 1}` });
        if (!spawned) continue;

        if (scaleLo !== undefined || scaleHi !== undefined) {
          const sLo = scaleLo ?? 0.8;
          const sHi = scaleHi ?? 1.25;
          const s = Number((sLo + rng() * (sHi - sLo)).toFixed(3));
          const curS = spawned.meta?.scale ?? [1, 1, 1];
          spawned.setScale(curS[0] * s, curS[1] * s, curS[2] * s);
        }

        if (alignNormal) {
          const q = new THREE.Quaternion().setFromUnitVectors(up, tri.n);
          const qSpin = new THREE.Quaternion().setFromAxisAngle(tri.n, rng() * Math.PI * 2);
          q.premultiply(qSpin);
          const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
          spawned.setRotation(e.x, e.y, e.z);
        } else if (opts.randomYaw !== false) {
          const curR = spawned.meta?.rotation ?? [0, 0, 0];
          spawned.setRotation(curR[0], Number((rng() * Math.PI * 2).toFixed(3)), curR[2]);
        }

        const spObj = host.getObject(spawned.id);
        if (spObj) {
          spObj.position.set(posTuple[0], posTuple[1], posTuple[2]);
          spObj.updateWorldMatrix(true, true);
          const wb = computeObjectWorldBounds(spObj);
          const dy = posTuple[1] - wb.min[1];
          spawned.setWorldPosition(posTuple[0], Number((posTuple[1] + dy).toFixed(3)), posTuple[2]);
        } else {
          spawned.setWorldPosition(posTuple[0], posTuple[1], posTuple[2]);
        }
        explicitlyPositionedIds.add(spawned.id);
        out.push(spawned);
      }
      return out;
    },
    stagger<T>(
      items: T[],
      stepOrFn: number | ((item: T, idx: number, startTime: number) => void) = 0.12,
      maybeFnOrStep?: ((item: T, idx: number, startTime: number) => void) | number
    ): T[] {
      const fn =
        typeof stepOrFn === 'function'
          ? stepOrFn
          : typeof maybeFnOrStep === 'function'
            ? maybeFnOrStep
            : undefined;
      const rawStep =
        typeof stepOrFn === 'number'
          ? stepOrFn
          : typeof maybeFnOrStep === 'number'
            ? maybeFnOrStep
            : 0.12;
      if (!Array.isArray(items) || typeof fn !== 'function') return items ?? [];
      const step = Math.max(0.01, Number(rawStep) || 0.12);
      items.forEach((item, idx) => fn(item, idx, Number((idx * step).toFixed(3))));
      return items;
    },
    addCamera(opts: ScriptAddOptions = {}) {
      return addAsset('director_camera', {
        name: 'Kamera Script',
        position: [4, 2.5, 6],
        cameraTarget: [0, 1, 0],
        cameraFov: 45,
        ...opts,
      });
    },
    addLight(
      type: 'point_light' | 'spot_light' | 'directional_light' | 'area_light' = 'point_light',
      opts: ScriptAddOptions = {}
    ) {
      return addAsset(type, { position: [0, 4, 2], ...opts });
    },
    addCallout(
      title: string,
      subtitle = '',
      opts: ScriptAddOptions & Partial<Callout3DConfig> = {}
    ) {
      const { accentColor, bgColor, textColor, billboard, pointerEnabled, ...baseOpts } = opts;
      return addAsset('callout_3d', {
        name: opts.name || `Callout: ${title.slice(0, 18)}`,
        position: opts.position ?? [0, 2, 0],
        ...baseOpts,
        callout: {
          title,
          subtitle,
          ...(accentColor ? { accentColor } : {}),
          ...(bgColor ? { bgColor } : {}),
          ...(textColor ? { textColor } : {}),
          ...(billboard !== undefined ? { billboard } : {}),
          ...(pointerEnabled !== undefined ? { pointerEnabled } : {}),
        },
      });
    },
    addCounter(
      label: string,
      startValue: number,
      endValue: number,
      opts: ScriptAddOptions & Partial<Counter3DConfig> = {}
    ) {
      const {
        prefix,
        suffix,
        decimals,
        startTime,
        endTime,
        accentColor,
        bgColor,
        textColor,
        billboard,
        ...baseOpts
      } = opts;
      return addAsset('counter_3d', {
        name: opts.name || `Counter: ${label.slice(0, 18)}`,
        position: opts.position ?? [0, 2.8, 0],
        ...baseOpts,
        counter: {
          label,
          startValue,
          endValue,
          ...(prefix !== undefined ? { prefix } : {}),
          ...(suffix !== undefined ? { suffix } : {}),
          ...(decimals !== undefined ? { decimals } : {}),
          ...(startTime !== undefined ? { startTime } : {}),
          ...(endTime !== undefined ? { endTime } : {}),
          ...(accentColor ? { accentColor } : {}),
          ...(bgColor ? { bgColor } : {}),
          ...(textColor ? { textColor } : {}),
          ...(billboard !== undefined ? { billboard } : {}),
        },
      });
    },
    addFlowArrow(opts: ScriptAddOptions & Partial<FlowArrow3DConfig> = {}) {
      const { length, thickness, color, bgColor, speed, style, showHead, label, ...baseOpts } = opts;
      return addAsset('flow_arrow_3d', {
        name: opts.name || (label ? `Alur: ${label.slice(0, 18)}` : 'Panah Alur Animasi'),
        position: opts.position ?? [0, 1.2, 0],
        ...baseOpts,
        flowArrow: {
          ...(length !== undefined ? { length } : {}),
          ...(thickness !== undefined ? { thickness } : {}),
          ...(color ? { color } : {}),
          ...(bgColor ? { bgColor } : {}),
          ...(speed !== undefined ? { speed } : {}),
          ...(style ? { style } : {}),
          ...(showHead !== undefined ? { showHead } : {}),
          ...(label !== undefined ? { label } : {}),
        },
      });
    },
    addPieChart(
      title: string,
      slices?: PieChart3DSlice[],
      opts: ScriptAddOptions & Partial<PieChart3DConfig> = {}
    ) {
      const {
        startTime,
        drawDuration,
        highlightMode,
        highlightDuration,
        activeSliceIndex,
        donutRatio,
        showPercentages,
        showLegend,
        accentColor,
        bgColor,
        textColor,
        billboard,
        ...baseOpts
      } = opts;
      return addAsset('pie_chart_3d', {
        name: opts.name || `Diagram: ${title.slice(0, 18)}`,
        position: opts.position ?? [0, 1.4, 0],
        ...baseOpts,
        pieChart: {
          title,
          slices: Array.isArray(slices) && slices.length > 0 ? slices : DEFAULT_PIE_CHART_CONFIG.slices,
          ...(startTime !== undefined ? { startTime } : {}),
          ...(drawDuration !== undefined ? { drawDuration } : {}),
          ...(highlightMode !== undefined ? { highlightMode } : {}),
          ...(highlightDuration !== undefined ? { highlightDuration } : {}),
          ...(activeSliceIndex !== undefined ? { activeSliceIndex } : {}),
          ...(donutRatio !== undefined ? { donutRatio } : {}),
          ...(showPercentages !== undefined ? { showPercentages } : {}),
          ...(showLegend !== undefined ? { showLegend } : {}),
          ...(accentColor ? { accentColor } : {}),
          ...(bgColor ? { bgColor } : {}),
          ...(textColor ? { textColor } : {}),
          ...(billboard !== undefined ? { billboard } : {}),
        },
      });
    },
    addJoint(
      name: string,
      parentOrOpts?:
        | string
        | ScriptNodeHandle
        | null
        | {
            parent?: string | ScriptNodeHandle | null;
            parentSocket?: ObjectSocketId;
            position?: Vec3Tuple;
            localPosition?: Vec3Tuple;
            worldPosition?: Vec3Tuple;
            rotation?: Vec3Tuple;
            axis?: 'x' | 'y' | 'z';
            minDeg?: number;
            maxDeg?: number;
            limits?: { min?: Vec3Tuple; max?: Vec3Tuple };
            jointLimits?: { min?: Vec3Tuple; max?: Vec3Tuple };
            visible?: boolean;
            locked?: boolean;
          },
      positionArg?: Vec3Tuple,
      optsArg?: {
        parentSocket?: ObjectSocketId;
        worldPosition?: Vec3Tuple;
        rotation?: Vec3Tuple;
        axis?: 'x' | 'y' | 'z';
        minDeg?: number;
        maxDeg?: number;
        limits?: { min?: Vec3Tuple; max?: Vec3Tuple };
        jointLimits?: { min?: Vec3Tuple; max?: Vec3Tuple };
        visible?: boolean;
        locked?: boolean;
      }
    ): ScriptNodeHandle {
      if (workingNodes.length >= MAX_SCRIPT_OBJECTS) {
        throw new Error(`Batas maksimum ${MAX_SCRIPT_OBJECTS} objek per scene tercapai.`);
      }
      const isObjOpts =
        Boolean(parentOrOpts) &&
        typeof parentOrOpts === 'object' &&
        !('setPosition' in (parentOrOpts as object)) &&
        !Array.isArray(parentOrOpts);
      const objOpts = isObjOpts
        ? (parentOrOpts as {
            parent?: string | ScriptNodeHandle | null;
            parentSocket?: ObjectSocketId;
            position?: Vec3Tuple;
            localPosition?: Vec3Tuple;
            worldPosition?: Vec3Tuple;
            rotation?: Vec3Tuple;
            axis?: 'x' | 'y' | 'z';
            minDeg?: number;
            maxDeg?: number;
            limits?: { min?: Vec3Tuple; max?: Vec3Tuple };
            jointLimits?: { min?: Vec3Tuple; max?: Vec3Tuple };
            visible?: boolean;
            locked?: boolean;
          })
        : undefined;
      const parentRef = isObjOpts
        ? objOpts?.parent
        : (parentOrOpts as string | ScriptNodeHandle | null | undefined);
      const parentSocket = optsArg?.parentSocket ?? objOpts?.parentSocket;
      const hasExplicitLocalJoint =
        positionArg !== undefined ||
        objOpts?.localPosition !== undefined ||
        objOpts?.position !== undefined;
      const worldPosJoint = optsArg?.worldPosition ?? objOpts?.worldPosition;
      const pos = toVec3(
        positionArg ?? objOpts?.localPosition ?? objOpts?.position ?? worldPosJoint,
        [0, 0, 0]
      );
      const rot = toVec3(optsArg?.rotation ?? objOpts?.rotation, [0, 0, 0]);
      const hingeAxis = optsArg?.axis ?? objOpts?.axis;
      const minDeg = optsArg?.minDeg ?? objOpts?.minDeg;
      const maxDeg = optsArg?.maxDeg ?? objOpts?.maxDeg;
      let rawLimits =
        optsArg?.jointLimits ?? optsArg?.limits ?? objOpts?.jointLimits ?? objOpts?.limits;
      if (!rawLimits && (hingeAxis === 'x' || hingeAxis === 'y' || hingeAxis === 'z')) {
        const lo = ((typeof minDeg === 'number' && Number.isFinite(minDeg) ? minDeg : -120) * Math.PI) / 180;
        const hi = ((typeof maxDeg === 'number' && Number.isFinite(maxDeg) ? maxDeg : 120) * Math.PI) / 180;
        const minR = Math.min(lo, hi);
        const maxR = Math.max(lo, hi);
        rawLimits = {
          min: [hingeAxis === 'x' ? minR : 0, hingeAxis === 'y' ? minR : 0, hingeAxis === 'z' ? minR : 0],
          max: [hingeAxis === 'x' ? maxR : 0, hingeAxis === 'y' ? maxR : 0, hingeAxis === 'z' ? maxR : 0],
        };
      }
      const jointLimits = normalizeJointLimits(rawLimits);
      const visible = optsArg?.visible ?? objOpts?.visible ?? true;
      const locked = optsArg?.locked ?? objOpts?.locked ?? false;

      const jointId = makeId('jnt');
      const jointObj = new THREE.Group();
      jointObj.name = name || 'Sendi';
      jointObj.position.set(pos[0], pos[1], pos[2]);
      jointObj.rotation.set(rot[0], rot[1], rot[2]);
      jointObj.visible = visible;
      jointObj.updateMatrixWorld(true);
      host.registerObject(jointId, jointObj);

      const node: SceneNodeMeta = {
        id: jointId,
        name: name || 'Sendi',
        kind: 'group',
        assetKey: 'group',
        visible,
        locked,
        position: pos,
        rotation: rot,
        scale: [1, 1, 1],
        material: { ...DEFAULT_MATERIAL_CONFIG },
        keyframes: [],
        jointLimits,
      };
      workingNodes.push(node);
      createdCount += 1;

      if (parentRef) {
        const rawPid = resolveId(parentRef);
        const pid = rawPid ? (findNode(rawPid)?.id ?? rawPid) : null;
        if (pid && pid !== jointId) {
          const useWorldJoint = Boolean(worldPosJoint && !hasExplicitLocalJoint);
          const tf = host.setObjectParent(jointId, pid, useWorldJoint, parentSocket);
          node.parentId = pid;
          if (parentSocket) node.parentSocket = parentSocket;
          if (tf) {
            node.position = tf.position;
            node.rotation = tf.rotation;
            node.scale = tf.scale;
          }
        }
      }

      workingSelected = [jointId];
      return makeHandle(jointId);
    },
    solveIK(
      upperJointTarget: string | ScriptNodeHandle,
      lowerJointTarget: string | ScriptNodeHandle,
      endOrLength: string | ScriptNodeHandle | number,
      targetWorldPos: Vec3Tuple,
      poleWorldHint?: Vec3Tuple,
      opts: { keyframeTime?: number; easing?: EasingType } = {}
    ): TwoBoneIkResult {
      const upperRaw = resolveId(upperJointTarget);
      const lowerRaw = resolveId(lowerJointTarget);
      const upperId = upperRaw ? (findNode(upperRaw)?.id ?? upperRaw) : null;
      const lowerId = lowerRaw ? (findNode(lowerRaw)?.id ?? lowerRaw) : null;
      const upperObj = upperId ? host.getObject(upperId) : undefined;
      const lowerObj = lowerId ? host.getObject(lowerId) : undefined;
      const upperNode = upperId ? workingNodes.find((n) => n.id === upperId) : undefined;
      const lowerNode = lowerId ? workingNodes.find((n) => n.id === lowerId) : undefined;

      if (!upperObj || !lowerObj || !upperNode || !lowerNode) {
        return {
          ok: false,
          upperRotation: [0, 0, 0],
          lowerRotation: [0, 0, 0],
          endWorldPosition: toVec3(targetWorldPos, [0, 0, 0]),
          targetError: 0,
        };
      }

      let resolvedEnd: THREE.Object3D | number = 0.28;
      if (typeof endOrLength === 'number') {
        resolvedEnd = endOrLength;
      } else {
        const endRaw = resolveId(endOrLength);
        const endId = endRaw ? (findNode(endRaw)?.id ?? endRaw) : null;
        const endObj = endId ? host.getObject(endId) : undefined;
        if (endObj) resolvedEnd = endObj;
      }

      const getRefEulerForTime = (n: SceneNodeMeta, t?: number): Vec3Tuple => {
        if (typeof t === 'number' && Number.isFinite(t) && n.keyframes.length > 0) {
          const prev = [...n.keyframes]
            .filter((k) => k.time < t - 0.009 && Array.isArray(k.rotation))
            .sort((a, b) => a.time - b.time);
          if (prev.length > 0 && prev[prev.length - 1].rotation) {
            return [...prev[prev.length - 1].rotation!] as Vec3Tuple;
          }
        }
        return [...n.rotation] as Vec3Tuple;
      };

      const target = toVec3(targetWorldPos, [0, 0, 0]);
      const pole = poleWorldHint ? toVec3(poleWorldHint, [0, 0, -1]) : undefined;
      const upperBoneDir = inferLocalBoneDirection(upperObj);
      const lowerBoneDir = inferLocalBoneDirection(lowerObj);

      // Temporarily evaluate animated ancestor transforms at opts.keyframeTime so world-space IK
      // matches moving characters, vehicles, or cranes at that exact moment in the timeline.
      const savedAncestors: Array<{
        obj: THREE.Object3D;
        pos: THREE.Vector3;
        rot: THREE.Euler;
        scl: THREE.Vector3;
      }> = [];
      const hasKfTime = typeof opts.keyframeTime === 'number' && Number.isFinite(opts.keyframeTime);
      if (hasKfTime) {
        const seenAnc = new Set<string>();
        let curPid = upperNode.parentId;
        while (curPid && !seenAnc.has(curPid)) {
          seenAnc.add(curPid);
          const ancNode = workingNodes.find((n) => n.id === curPid);
          const ancObj = host.getObject(curPid);
          if (ancNode && ancObj && ancNode.keyframes.length > 0) {
            savedAncestors.push({
              obj: ancObj,
              pos: ancObj.position.clone(),
              rot: ancObj.rotation.clone(),
              scl: ancObj.scale.clone(),
            });
            const ev = evaluateNodeAtTime(ancNode, opts.keyframeTime!);
            ancObj.position.set(ev.position[0], ev.position[1], ev.position[2]);
            ancObj.rotation.set(ev.rotation[0], ev.rotation[1], ev.rotation[2]);
            ancObj.scale.set(ev.scale[0], ev.scale[1], ev.scale[2]);
          }
          curPid = ancNode?.parentId;
        }
        if (savedAncestors.length > 0) {
          upperObj.parent?.updateWorldMatrix(true, true);
        }
      }

      let res: TwoBoneIkResult;
      try {
        res = solveTwoBoneIK(upperObj, lowerObj, resolvedEnd, target, pole, {
          upperRefEuler: getRefEulerForTime(upperNode, opts.keyframeTime),
          lowerRefEuler: getRefEulerForTime(lowerNode, opts.keyframeTime),
          upperLimits: inferArticulatedJointLimits(upperNode, upperBoneDir) ?? undefined,
          lowerLimits: inferArticulatedJointLimits(lowerNode, lowerBoneDir) ?? undefined,
        });
      } finally {
        if (savedAncestors.length > 0) {
          for (const s of savedAncestors) {
            s.obj.position.copy(s.pos);
            s.obj.rotation.copy(s.rot);
            s.obj.scale.copy(s.scl);
          }
          upperObj.parent?.updateWorldMatrix(true, true);
        }
      }

      if (res.ok) {
        if (hasKfTime) {
          const easing = opts.easing ?? 'easeInOut';
          upsertKeyframe(upperNode.id, opts.keyframeTime!, {
            rotation: res.upperRotation,
            easing,
          });
          upsertKeyframe(lowerNode.id, opts.keyframeTime!, {
            rotation: res.lowerRotation,
            easing,
          });
        } else {
          upperNode.rotation = res.upperRotation;
          lowerNode.rotation = res.lowerRotation;
        }
      }
      return res;
    },
    addSocket(
      target: string | ScriptNodeHandle,
      socketName: string,
      localPosition: Vec3Tuple,
      localRotation: Vec3Tuple = [0, 0, 0]
    ) {
      const raw = resolveId(target);
      const tid = raw ? (findNode(raw)?.id ?? raw) : null;
      const obj = tid ? host.getObject(tid) : undefined;
      if (obj && typeof socketName === 'string' && socketName.trim()) {
        registerObjectSocket(
          obj,
          socketName.trim(),
          toVec3(localPosition, [0, 0, 0]),
          toVec3(localRotation, [0, 0, 0])
        );
      }
      return tid ? makeHandle(tid) : null;
    },
    addConnector(
      pointA:
        | Vec3Tuple
        | string
        | ScriptNodeHandle
        | { target: string | ScriptNodeHandle; anchor?: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back' | 'center' },
      pointB:
        | Vec3Tuple
        | string
        | ScriptNodeHandle
        | { target: string | ScriptNodeHandle; anchor?: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back' | 'center' },
      opts: ScriptAddOptions & {
        radius?: number;
        radiusTop?: number;
        radiusBottom?: number;
        radialSegments?: number;
        shape?: 'cylinder' | 'box';
        width?: number;
        depth?: number;
      } = {}
    ) {
      const resolveWorldPoint = (
        pt:
          | Vec3Tuple
          | string
          | ScriptNodeHandle
          | { target: string | ScriptNodeHandle; anchor?: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back' | 'center' }
      ): THREE.Vector3 => {
        if (Array.isArray(pt)) {
          const v = toVec3(pt, [0, 0, 0]);
          return new THREE.Vector3(v[0], v[1], v[2]);
        }
        const isSpecObj =
          pt && typeof pt === 'object' && 'target' in pt && !('id' in pt);
        const ref = isSpecObj ? pt.target : (pt as string | ScriptNodeHandle);
        const anchor = isSpecObj ? pt.anchor ?? 'center' : 'center';
        const rawId = resolveId(ref);
        const nid = rawId ? (findNode(rawId)?.id ?? rawId) : null;
        const targetObj = nid ? host.getObject(nid) : undefined;
        if (!targetObj) return new THREE.Vector3(0, 0, 0);
        const wb = computeObjectWorldBounds(targetObj);
        if (!wb.hasGeometry) {
          return new THREE.Vector3(wb.worldPosition[0], wb.worldPosition[1], wb.worldPosition[2]);
        }
        const cx = wb.center[0];
        const cy = wb.center[1];
        const cz = wb.center[2];
        if (anchor === 'top') return new THREE.Vector3(cx, wb.max[1], cz);
        if (anchor === 'bottom') return new THREE.Vector3(cx, wb.min[1], cz);
        if (anchor === 'left') return new THREE.Vector3(wb.min[0], cy, cz);
        if (anchor === 'right') return new THREE.Vector3(wb.max[0], cy, cz);
        if (anchor === 'front') return new THREE.Vector3(cx, cy, wb.max[2]);
        if (anchor === 'back') return new THREE.Vector3(cx, cy, wb.min[2]);
        return new THREE.Vector3(cx, cy, cz);
      };

      const a = resolveWorldPoint(pointA);
      const b = resolveWorldPoint(pointB);
      const delta = b.clone().sub(a);
      const len = Math.max(0.01, delta.length());
      const dir = delta.lengthSq() > 1e-8 ? delta.clone().normalize() : new THREE.Vector3(0, 1, 0);
      const mid = a.clone().add(b).multiplyScalar(0.5);

      const qWorld = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      let finalQuat = qWorld;
      if (opts.parent) {
        const rawPid = resolveId(opts.parent);
        const pid = rawPid ? (findNode(rawPid)?.id ?? rawPid) : null;
        const parentObj = pid ? host.getObject(pid) : undefined;
        if (parentObj) {
          parentObj.updateWorldMatrix(true, false);
          const parentWorldQ = new THREE.Quaternion();
          parentObj.getWorldQuaternion(parentWorldQ);
          finalQuat = parentWorldQ.invert().multiply(qWorld);
        }
      }
      const rotEuler = new THREE.Euler().setFromQuaternion(finalQuat, 'XYZ');

      const isBox = opts.shape === 'box';
      const r = typeof opts.radius === 'number' && opts.radius > 0 ? opts.radius : 0.03;
      const geo = isBox
        ? new THREE.BoxGeometry(
            typeof opts.width === 'number' && opts.width > 0 ? opts.width : r * 2,
            len,
            typeof opts.depth === 'number' && opts.depth > 0 ? opts.depth : r * 2
          )
        : new THREE.CylinderGeometry(
            typeof opts.radiusTop === 'number' && opts.radiusTop >= 0 ? opts.radiusTop : r,
            typeof opts.radiusBottom === 'number' && opts.radiusBottom >= 0 ? opts.radiusBottom : r,
            len,
            typeof opts.radialSegments === 'number' && opts.radialSegments >= 3
              ? Math.min(48, Math.round(opts.radialSegments))
              : 14
          );

      const {
        radius: _r,
        radiusTop: _rt,
        radiusBottom: _rb,
        radialSegments: _rs,
        shape: _sh,
        width: _w,
        depth: _d,
        ...restOpts
      } = opts;

      return addCustomMesh(geo, {
        name: restOpts.name || 'Connector',
        ...restOpts,
        worldPosition: [
          Number(mid.x.toFixed(4)),
          Number(mid.y.toFixed(4)),
          Number(mid.z.toFixed(4)),
        ],
        rotation: [
          Number(rotEuler.x.toFixed(4)),
          Number(rotEuler.y.toFixed(4)),
          Number(rotEuler.z.toFixed(4)),
        ],
        groundToFloor: false,
        placeOnFloor: false,
      });
    },
    group: createGroup,
    ungroup(groupTarget: string | ScriptNodeHandle) {
      const raw = resolveId(groupTarget);
      const groupNode = raw ? findNode(raw) : undefined;
      if (!groupNode || groupNode.kind !== 'group') return [];
      const children = workingNodes.filter((n) => n.parentId === groupNode.id);
      const nextParentId = groupNode.parentId ?? null;
      const grpObj = host.getObject(groupNode.id);
      grpObj?.updateWorldMatrix(true, true);
      const oldGroupWorld = grpObj ? grpObj.matrixWorld.clone() : new THREE.Matrix4();
      const nextParentObj = nextParentId ? host.getObject(nextParentId) : null;
      nextParentObj?.updateWorldMatrix(true, true);
      const nextParentWorld = nextParentObj ? nextParentObj.matrixWorld.clone() : new THREE.Matrix4();
      const hasValidInv = Math.abs(nextParentWorld.determinant()) > 1e-10;
      const nextParentInv = hasValidInv ? nextParentWorld.clone().invert() : new THREE.Matrix4();
      const releasedHandles: ScriptNodeHandle[] = [];
      for (const ch of children) {
        const prevPos = [...ch.position] as Vec3Tuple;
        const prevRot = [...ch.rotation] as Vec3Tuple;
        const prevScl = [...ch.scale] as Vec3Tuple;
        const tf = host.setObjectParent(ch.id, nextParentId, true);
        ch.parentId = nextParentId ?? undefined;
        ch.parentSocket = undefined;
        if (tf) {
          ch.position = tf.position;
          ch.rotation = tf.rotation;
          ch.scale = tf.scale;
        }
        if (hasValidInv && ch.keyframes.length > 0) {
          ch.keyframes = ch.keyframes.map((kf) => {
            if (!kf.position && !kf.rotation && !kf.scale) return kf;
            const p = kf.position ?? prevPos;
            const r = kf.rotation ?? prevRot;
            const s = kf.scale ?? prevScl;
            const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'XYZ'));
            const localMat = new THREE.Matrix4().compose(
              new THREE.Vector3(p[0], p[1], p[2]),
              q,
              new THREE.Vector3(s[0], s[1], s[2])
            );
            const worldMat = new THREE.Matrix4().multiplyMatrices(oldGroupWorld, localMat);
            const nextLocal = new THREE.Matrix4().multiplyMatrices(nextParentInv, worldMat);
            const oP = new THREE.Vector3();
            const oQ = new THREE.Quaternion();
            const oS = new THREE.Vector3();
            nextLocal.decompose(oP, oQ, oS);
            const oE = new THREE.Euler().setFromQuaternion(oQ, 'XYZ');
            return {
              ...kf,
              ...(kf.position ? { position: [Number(oP.x.toFixed(3)), Number(oP.y.toFixed(3)), Number(oP.z.toFixed(3))] as Vec3Tuple } : {}),
              ...(kf.rotation ? { rotation: [Number(oE.x.toFixed(3)), Number(oE.y.toFixed(3)), Number(oE.z.toFixed(3))] as Vec3Tuple } : {}),
              ...(kf.scale ? { scale: [Number(oS.x.toFixed(3)), Number(oS.y.toFixed(3)), Number(oS.z.toFixed(3))] as Vec3Tuple } : {}),
            };
          });
        }
        releasedHandles.push(makeHandle(ch.id));
      }
      host.removeObject(groupNode.id);
      removedCount += 1;
      workingNodes = workingNodes
        .filter((n) => n.id !== groupNode.id)
        .map((n) =>
          n.lookAtTargetId === groupNode.id
            ? {
                ...n,
                lookAtTargetId: undefined,
                lookAtSurfaceMode: undefined,
                lookAtTargetLocalPoint: undefined,
                lookAtTargetMeshPath: undefined,
                lookAtOrbitEnabled: undefined,
                lookAtOrbitLocalOffset: undefined,
              }
            : n
        );
      workingSelected = children.map((c) => c.id);
      return releasedHandles;
    },
    duplicate(target: string | ScriptNodeHandle, offset: Vec3Tuple = [1.1, 0, 0.8], newName?: string) {
      const raw = resolveId(target);
      const found = raw ? findNode(raw) : undefined;
      return found ? duplicateById(found.id, offset, newName) : null;
    },
    join(
      primaryTarget: string | ScriptNodeHandle,
      otherTargets: string | ScriptNodeHandle | Array<string | ScriptNodeHandle>
    ) {
      const raw = resolveId(primaryTarget);
      const found = raw ? findNode(raw) : undefined;
      if (!found) return null;
      return makeHandle(found.id).joinWith(otherTargets);
    },
    autoRigHumanoid(
      target: string | ScriptNodeHandle,
      opts: { action?: CharacterActionId; speed?: number } = {}
    ) {
      const raw = resolveId(target);
      const found = raw ? findNode(raw) : undefined;
      if (!found) return null;
      found.autoRigHumanoid = true;
      found.characterAction = opts.action ?? found.characterAction ?? 'walk';
      found.characterSpeed =
        typeof opts.speed === 'number' && Number.isFinite(opts.speed)
          ? Math.max(0.2, Math.min(3.0, opts.speed))
          : found.characterSpeed ?? 1;
      const obj = host.getObject(found.id);
      if (obj && obj.children.length > 0) {
        autoRigStaticHumanoid(obj, {
          initialAction: found.characterAction,
          initialSpeed: found.characterSpeed,
        });
      }
      return makeHandle(found.id);
    },
    get(idOrName: string): ScriptNodeHandle | null {
      const found = findNode(idOrName);
      return found ? makeHandle(found.id) : null;
    },
    getBounds(target: string | ScriptNodeHandle) {
      const raw = resolveId(target);
      const found = raw ? findNode(raw) : undefined;
      const obj = found ? host.getObject(found.id) : undefined;
      if (!obj) return null;
      const b = computeObjectWorldBounds(obj);
      return {
        min: b.min,
        max: b.max,
        center: b.center,
        size: b.size,
        worldPosition: b.worldPosition,
      };
    },
    list(): ScriptNodeHandle[] {
      return workingNodes.map((n) => makeHandle(n.id));
    },
    selected(): ScriptNodeHandle[] {
      return workingSelected
        .filter((sid) => workingNodes.some((n) => n.id === sid))
        .map((sid) => makeHandle(sid));
    },
    select(items: string | ScriptNodeHandle | Array<string | ScriptNodeHandle>) {
      const arr = Array.isArray(items) ? items : [items];
      workingSelected = arr
        .map((it) => resolveId(it))
        .filter((id): id is string => Boolean(id) && workingNodes.some((n) => n.id === id));
    },
    remove(target: string | ScriptNodeHandle | Array<string | ScriptNodeHandle>) {
      const items = Array.isArray(target) ? target : [target];
      for (const item of items) {
        const raw = resolveId(item);
        if (!raw) continue;
        const found = findNode(raw);
        if (found) removeById(found.id);
      }
    },
    delete(target: string | ScriptNodeHandle | Array<string | ScriptNodeHandle>) {
      kx.remove(target);
    },
    removeAll(targetOrName: string | ScriptNodeHandle | Array<string | ScriptNodeHandle>) {
      if (Array.isArray(targetOrName)) {
        kx.remove(targetOrName);
        return;
      }
      const raw = resolveId(targetOrName);
      if (!raw) return;
      const lower = raw.trim().toLowerCase();
      const matches = workingNodes.filter(
        (n) =>
          n.id === raw ||
          n.name.trim().toLowerCase() === lower ||
          n.name.toLowerCase().includes(lower)
      );
      for (const m of matches) {
        removeById(m.id);
      }
    },
    keyframe(target: string | ScriptNodeHandle, time: number, opts?: ScriptKeyframeOptions) {
      const raw = resolveId(target);
      if (!raw) return;
      const found = findNode(raw);
      if (found) upsertKeyframe(found.id, time, opts);
    },
    setDuration(sec: number) {
      currentDuration = Math.max(1, Math.min(180, Number(sec) || 6));
      host.setDuration(currentDuration);
    },
    setTime(sec: number) {
      host.setCurrentTime(Math.max(0, Number(sec) || 0));
    },
    play() {
      host.setIsPlaying(true);
    },
    pause() {
      host.setIsPlaying(false);
    },
    stop() {
      host.setIsPlaying(false);
      host.setCurrentTime(0);
    },
    setLoop(enabled: boolean) {
      host.setLoopPlayback?.(Boolean(enabled));
    },
    setAutoKey(enabled: boolean) {
      host.setAutoKey?.(Boolean(enabled));
    },
    setMotionPath(enabled: boolean) {
      host.setShowMotionPath?.(Boolean(enabled));
    },
    setEnvironment(preset: EnvironmentPreset) {
      host.setEnvironment(normalizeEnvironmentPreset(preset));
    },
    setLighting(patch: Partial<SceneLightingConfig>) {
      if (patch && typeof patch === 'object') {
        host.setLightingConfig?.(patch);
      }
    },
    setCompositing(patch: Partial<CompositingConfig>) {
      if (patch && typeof patch === 'object') {
        host.setCompositingConfig?.(patch);
      }
    },
    setCompositingLook(preset: CompositingPresetId) {
      const cfg = COMPOSITING_LOOK_MAP[preset];
      if (cfg) host.setCompositingConfig?.(cfg);
    },
    setWorkspace(ws: BlenderWorkspaceId) {
      host.setWorkspace?.(ws);
    },
    setStudioMode(mode: StudioMode) {
      host.setStudioMode?.(mode);
    },
    setEditSubMode(sub: EditSubMode) {
      host.setEditSubMode?.(sub);
    },
    setTransformMode(mode: TransformMode) {
      host.setTransformMode?.(mode);
    },
    setCameraMode(mode: CameraViewMode) {
      host.setCameraViewMode(mode);
    },
    setCameraPreset(preset: CameraPresetId) {
      host.setCameraViewMode('orbit');
      host.setCameraPreset?.(preset);
    },
    focus(target: string | ScriptNodeHandle) {
      const raw = resolveId(target);
      const found = raw ? findNode(raw) : undefined;
      if (found) host.focusObject?.(found.id);
    },
    setCursor(x: number, y: number, z: number) {
      localCursor3D = toVec3([x, y, z], [0, 0, 0]);
      host.setCursor3D?.(localCursor3D);
    },
    getCursor(): Vec3Tuple {
      return [...localCursor3D];
    },
    setMirrorX(enabled: boolean) {
      host.setMirrorX?.(Boolean(enabled));
    },
    setSnapGrid(enabled: boolean) {
      host.setSnapGrid?.(Boolean(enabled));
    },
    setShowGrid(enabled: boolean) {
      host.setShowGrid?.(Boolean(enabled));
    },
    setSafeZone(enabled: boolean) {
      host.setShowSafeZone?.(Boolean(enabled));
    },
    setZenMode(enabled: boolean) {
      host.setZenMode?.(Boolean(enabled));
    },
    setSculptBrush(patch: { brush?: SculptBrushMode; radius?: number; strength?: number }) {
      host.setSculptBrushState?.(patch);
    },
    setPaintBrush(patch: Partial<TexturePaintBrushConfig>) {
      host.setPaintBrushState?.(patch);
    },
    setPreview(preview: ScreenPreviewId) {
      host.setScreenPreview(preview);
    },
    setEffects(patch: Partial<SceneEffectsConfig>) {
      host.setEffectsConfig(patch);
    },
    capturePng() {
      host.capturePng?.();
    },
    openVideoExport() {
      host.openVideoExport?.();
    },
    addSfx(sfxId: BuiltinSfxId | string, startTime = 0, volume = 0.85) {
      const builtinSet = new Set<string>(['whoosh', 'pop', 'ding', 'tick', 'impact', 'swoosh']);
      if (builtinSet.has(String(sfxId))) {
        const sfx = generateProceduralSfx(sfxId as BuiltinSfxId);
        host.addAudioClip({
          id: makeId('sfx'),
          name: sfx.name,
          kind: 'sfx',
          dataUrl: sfx.dataUrl,
          startTime: Math.max(0, Number(startTime) || 0),
          duration: sfx.duration,
          volume: Math.max(0, Math.min(1.5, Number(volume) || 0.85)),
          muted: false,
          provider: 'sfx_builtin',
        });
        return;
      }
      if (host.addBundledSfx?.(String(sfxId), startTime, volume)) {
        return;
      }
      pushLog('warn', [`SFX "${sfxId}" tidak ditemukan di katalog prosedural/bundled.`]);
    },
    addBundledSfx(sfxId: string, startTime = 0, volume = 0.85) {
      const ok = host.addBundledSfx?.(String(sfxId), startTime, volume);
      if (!ok) {
        pushLog('warn', [`Bundled SFX "${sfxId}" tidak ditemukan. Cek kx.bundledSfxList().`]);
      }
      return Boolean(ok);
    },
    bundledSfxList() {
      return DEFAULT_BUNDLED_SFX_CATALOG.map((s) => ({
        id: s.id,
        label: s.label,
        category: s.category,
        duration: s.duration,
      }));
    },
    addBgm(
      style: ProceduralBgmStyle = 'uplifting_ambient',
      opts: {
        startTime?: number;
        duration?: number;
        volume?: number;
        autoDuck?: boolean;
        duckLevel?: number;
      } = {}
    ) {
      const bgm = generateProceduralBgm(style, opts.duration ?? Math.min(30, currentDuration));
      host.addAudioClip({
        id: makeId('bgm'),
        name: bgm.name,
        kind: 'bgm',
        dataUrl: bgm.dataUrl,
        startTime: Math.max(0, Number(opts.startTime) || 0),
        duration: bgm.duration,
        volume: Math.max(0, Math.min(1.5, Number(opts.volume) || 0.55)),
        muted: false,
        provider: 'bgm_builtin',
        autoDuck: opts.autoDuck ?? true,
        duckLevel: opts.duckLevel ?? 0.22,
      });
    },
    setSubtitleConfig(patch: Partial<SubtitleConfig>) {
      if (patch && typeof patch === 'object') {
        host.setSubtitleConfig?.(patch);
      }
    },
    addSubtitle(startTime: number, endTime: number, text: string) {
      const st = Math.max(0, Number(startTime) || 0);
      const en = Math.max(st + 0.2, Number(endTime) || st + 1.5);
      host.addSubtitle({
        id: makeId('sub'),
        startTime: st,
        endTime: en,
        text: String(text || '').trim(),
      });
    },
    clearSubtitles() {
      host.clearSubtitles();
    },
    setSubtitles(cues: Array<{ startTime: number; endTime: number; text: string }>) {
      host.clearSubtitles();
      if (!Array.isArray(cues)) return;
      for (const c of cues) {
        if (!c || !String(c.text || '').trim()) continue;
        const st = Math.max(0, Number(c.startTime) || 0);
        const en = Math.max(st + 0.2, Number(c.endTime) || st + 1.5);
        host.addSubtitle({
          id: makeId('sub'),
          startTime: st,
          endTime: en,
          text: String(c.text).trim(),
        });
      }
    },
    resolveOverlaps(opts: { minGap?: number; maxIterations?: number } = {}) {
      calledResolveOverlaps = true;
      const res = resolveSceneOverlaps(workingNodes, (id) => host.getObject(id), {
        minGap: opts.minGap ?? 0.35,
        maxIterations: opts.maxIterations ?? 4,
        protectedNodeIds: explicitlyPositionedIds,
      });
      if (res.movedCount > 0) {
        pushLog('info', [
          `resolveOverlaps: ${res.movedCount} objek dirapikan (${res.movedNames.join(', ')})`,
        ]);
      }
      return res;
    },
    checkSpatialIssues() {
      return [
        ...runSpatialIntegrityDiagnostics(workingNodes, (id) => host.getObject(id)),
        ...runAnimationSanityDiagnostics(workingNodes, currentDuration, (id) =>
          host.getObject(id)
        ),
      ];
    },
    buildStack(
      name: string,
      items: Array<string | ScriptNodeHandle>,
      opts: { gap?: number; position?: Vec3Tuple; placeOnFloor?: boolean; floorY?: number } = {}
    ) {
      const gap = typeof opts.gap === 'number' && Number.isFinite(opts.gap) ? opts.gap : 0;
      const validIds: string[] = [];
      for (const item of items) {
        const raw = resolveId(item);
        const nid = raw ? (findNode(raw)?.id ?? raw) : null;
        if (nid && findNode(nid)) validIds.push(nid);
      }
      if (validIds.length === 0) return createGroup(name, [], { pivot: 'bottom' });
      for (let i = 1; i < validIds.length; i++) {
        makeHandle(validIds[i]).placeOnTopOf(validIds[i - 1], gap);
      }
      const grp = createGroup(name, validIds, { pivot: 'bottom' });
      if (grp && Array.isArray(opts.position)) {
        grp.setWorldPosition(opts.position[0], opts.position[1], opts.position[2]);
      }
      if (grp && opts.placeOnFloor !== false) {
        grp.placeOnFloor(opts.floorY ?? 0);
      }
      return grp;
    },
    mirrorSymmetry(
      target: string | ScriptNodeHandle,
      axis: 'x' | 'z' = 'x',
      opts: { center?: number; name?: string; parent?: string | ScriptNodeHandle } = {}
    ) {
      const raw = resolveId(target);
      const srcNode = raw ? findNode(raw) : undefined;
      const srcObj = srcNode ? host.getObject(srcNode.id) : undefined;
      if (!srcNode || !srcObj) return null;
      const center = typeof opts.center === 'number' && Number.isFinite(opts.center) ? opts.center : 0;
      const autoName =
        opts.name ||
        (srcNode.name.includes('Kiri')
          ? srcNode.name.replace('Kiri', 'Kanan')
          : srcNode.name.includes('Kanan')
            ? srcNode.name.replace('Kanan', 'Kiri')
            : srcNode.name.includes('Left')
              ? srcNode.name.replace('Left', 'Right')
              : srcNode.name.includes('Right')
                ? srcNode.name.replace('Right', 'Left')
                : `${srcNode.name}_Mirror`);
      const dup = duplicateById(srcNode.id, [0, 0, 0], autoName);
      if (!dup) return null;
      const dupNode = findNode(dup.id);
      if (!dupNode) return dup;
      const useLocal = Boolean(srcNode.parentId && !opts.parent);
      if (useLocal) {
        const p: Vec3Tuple = [...srcNode.position];
        if (axis === 'x') p[0] = Number((2 * center - p[0]).toFixed(4));
        else p[2] = Number((2 * center - p[2]).toFixed(4));
        dup.setPosition(p[0], p[1], p[2]);
      } else {
        const wp = makeHandle(srcNode.id).getWorldPosition();
        if (axis === 'x') wp[0] = Number((2 * center - wp[0]).toFixed(4));
        else wp[2] = Number((2 * center - wp[2]).toFixed(4));
        dup.setWorldPosition(wp[0], wp[1], wp[2]);
      }
      const r: Vec3Tuple = [...srcNode.rotation];
      if (axis === 'x') {
        dup.setRotation(r[0], Number((-r[1]).toFixed(4)), Number((-r[2]).toFixed(4)));
      } else {
        dup.setRotation(Number((-r[0]).toFixed(4)), Number((-r[1]).toFixed(4)), r[2]);
      }
      if (opts.parent) dup.setParent(opts.parent, true);
      explicitlyPositionedIds.add(dup.id);
      return dup;
    },
    attachHinge(
      part: string | ScriptNodeHandle,
      parent: string | ScriptNodeHandle,
      side: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back',
      opts: { axis?: 'x' | 'y' | 'z'; minDeg?: number; maxDeg?: number; gap?: number } = {}
    ) {
      const rawPart = resolveId(part);
      const rawParent = resolveId(parent);
      const partNode = rawPart ? findNode(rawPart) : undefined;
      const parentNode = rawParent ? findNode(rawParent) : undefined;
      if (!partNode || !parentNode || partNode.id === parentNode.id) return null;
      const oppositeMap: Record<typeof side, typeof side> = {
        top: 'bottom',
        bottom: 'top',
        left: 'right',
        right: 'left',
        front: 'back',
        back: 'front',
      };
      const myAnchor = oppositeMap[side];
      const h = makeHandle(partNode.id);
      h.connectTo(parentNode.id, myAnchor, side, opts.gap ?? 0);
      h.shiftPivot(myAnchor);
      h.setParent(parentNode.id, true);
      const defaultAxis: 'x' | 'y' | 'z' =
        side === 'left' || side === 'right' ? 'y' : 'x';
      const ax = opts.axis ?? defaultAxis;
      const minR = ((opts.minDeg ?? -90) * Math.PI) / 180;
      const maxR = ((opts.maxDeg ?? 90) * Math.PI) / 180;
      h.setJointLimits({
        min: [ax === 'x' ? minR : -0.1, ax === 'y' ? minR : -0.1, ax === 'z' ? minR : -0.1],
        max: [ax === 'x' ? maxR : 0.1, ax === 'y' ? maxR : 0.1, ax === 'z' ? maxR : 0.1],
      });
      return h;
    },
    autoHeal(opts: { resolveOverlaps?: boolean; silent?: boolean } = {}) {
      const actions: string[] = [];
      const initialIssues = [
        ...runSpatialIntegrityDiagnostics(workingNodes, (id) => host.getObject(id)),
        ...runAnimationSanityDiagnostics(workingNodes, currentDuration, (id) =>
          host.getObject(id)
        ),
      ].filter((i) => i.severity === 'warn');

      const seenFix = new Set<string>();
      for (const issue of initialIssues) {
        const nid = issue.nodeId;
        if (!nid) continue;
        const fixKey = `${issue.code}:${nid}`;
        if (seenFix.has(fixKey)) continue;
        seenFix.add(fixKey);

        const node = findNode(nid);
        const obj = host.getObject(nid);
        if (!node || !obj) continue;

        if (issue.code === 'floating_root' || issue.code === 'sunk_below_floor') {
          if (node.parentId) continue;
          const wb = computeObjectWorldBounds(obj);
          if (!wb.hasGeometry) continue;
          // Jangan angkat pelat lantai lebar yang permukaan atasnya memang sengaja rata di Y = 0
          if (
            issue.code === 'sunk_below_floor' &&
            Math.abs(wb.max[1]) <= 0.035 &&
            wb.size[1] <= 0.3 &&
            Math.max(wb.size[0], wb.size[2]) >= 2.0
          ) {
            continue;
          }
          let deltaY = -wb.min[1];
          const posKfs = node.keyframes.filter((k) => Array.isArray(k.position));
          if (issue.code === 'sunk_below_floor' && posKfs.length > 0) {
            const baseOffsetY = wb.min[1] - wb.worldPosition[1];
            let lowest = wb.min[1];
            for (const kf of posKfs) {
              const cand = kf.position![1] + baseOffsetY;
              if (cand < lowest) lowest = cand;
            }
            deltaY = lowest < 0 ? -lowest : 0;
          }
          if (Math.abs(deltaY) >= 0.02 && Math.abs(deltaY) <= 12) {
            const nextPos = translateObjectByWorldDelta(obj, [0, deltaY, 0]);
            node.position = nextPos;
            for (const kf of posKfs) {
              kf.position = [
                kf.position![0],
                Number((kf.position![1] + deltaY).toFixed(4)),
                kf.position![2],
              ];
            }
            actions.push(`Rapatkan "${node.name}" ke lantai Y=0`);
          }
        } else if (issue.code === 'animation_backwards_facing') {
          makeHandle(node.id).autoAlignFacingToPath();
          actions.push(`Arahkan "${node.name}" searah jalur gerak`);
        } else if (issue.code === 'inverted_hand_prop') {
          if (node.parentId && (node.parentSocket === 'handR' || node.parentSocket === 'handL')) {
            const side = node.parentSocket === 'handL' ? 'left' : 'right';
            makeHandle(node.id).attachToHand(node.parentId, side, 'tool_down');
            actions.push(`Balik & rapikan genggaman "${node.name}"`);
          }
        } else if (issue.code === 'detached_child' && node.parentId) {
          const parentNode = findNode(node.parentId);
          if (!parentNode) continue;
          if (node.parentSocket === 'handR' || node.parentSocket === 'handL') {
            const side = node.parentSocket === 'handL' ? 'left' : 'right';
            const grip = parentNode.characterAction === 'work' ? 'tool_down' : 'upright';
            makeHandle(node.id).attachToHand(parentNode.id, side, grip);
            actions.push(`Tempelkan ulang "${node.name}" ke tangan`);
          } else if (
            node.parentSocket === 'head' ||
            node.parentSocket === 'back' ||
            node.parentSocket === 'chest' ||
            node.parentSocket === 'top' ||
            node.parentSocket === 'bottom'
          ) {
            makeHandle(node.id).attachToSocket(parentNode.id, node.parentSocket);
            actions.push(`Rapatkan "${node.name}" ke socket ${node.parentSocket}`);
          } else if (parentNode.kind === 'group') {
            // Pull floating sub-part flush onto its parent joint origin (if parent is a joint with no own mesh)
            // or onto its nearest sibling inside a composite group.
            const cb = computeObjectWorldBounds(obj);
            if (!cb.hasGeometry) continue;
            const parentObj = host.getObject(parentNode.id);
            let parentHasOwnMesh = false;
            if (parentObj) {
              const checkOwn = (cur: THREE.Object3D, isRoot: boolean) => {
                if (!isRoot && (!cur.visible || cur.userData?.nodeId)) return;
                if ((cur as THREE.Mesh).isMesh && !cur.userData?.isHelperMesh) {
                  parentHasOwnMesh = true;
                  return;
                }
                for (const ch of cur.children) checkOwn(ch, false);
              };
              checkOwn(parentObj, true);
            }
            const siblings = workingNodes.filter(
              (s) =>
                s.id !== node.id &&
                s.parentId === parentNode.id &&
                s.visible &&
                s.kind !== 'camera' &&
                s.kind !== 'light' &&
                s.kind !== 'shape2d'
            );
            let bestDist = Infinity;
            let bestDelta: Vec3Tuple | null = null;
            for (const sib of siblings) {
              const sibObj = host.getObject(sib.id);
              if (!sibObj) continue;
              const sb = computeObjectWorldBounds(sibObj);
              if (!sb.hasGeometry) continue;
              const dx = cb.max[0] < sb.min[0] ? sb.min[0] - cb.max[0] : cb.min[0] > sb.max[0] ? sb.max[0] - cb.min[0] : 0;
              const dy = cb.max[1] < sb.min[1] ? sb.min[1] - cb.max[1] : cb.min[1] > sb.max[1] ? sb.max[1] - cb.min[1] : 0;
              const dz = cb.max[2] < sb.min[2] ? sb.min[2] - cb.max[2] : cb.min[2] > sb.max[2] ? sb.max[2] - cb.min[2] : 0;
              const d = Math.hypot(dx, dy, dz);
              if (d > 0.025 && d < 1.2 && d < bestDist) {
                bestDist = d;
                bestDelta = [dx, dy, dz];
              }
            }
            if (!bestDelta && parentObj && !parentHasOwnMesh) {
              const jOrig = new THREE.Vector3();
              parentObj.updateWorldMatrix(true, false);
              parentObj.getWorldPosition(jOrig);
              const dx = jOrig.x < cb.min[0] ? jOrig.x - cb.min[0] : jOrig.x > cb.max[0] ? jOrig.x - cb.max[0] : 0;
              const dy = jOrig.y < cb.min[1] ? jOrig.y - cb.min[1] : jOrig.y > cb.max[1] ? jOrig.y - cb.max[1] : 0;
              const dz = jOrig.z < cb.min[2] ? jOrig.z - cb.min[2] : jOrig.z > cb.max[2] ? jOrig.z - cb.max[2] : 0;
              const d = Math.hypot(dx, dy, dz);
              if (d > 0.04 && d < 1.2) {
                bestDist = d;
                bestDelta = [dx, dy, dz];
              }
            }
            if (bestDelta) {
              const nextPos = translateObjectByWorldDelta(obj, bestDelta);
              node.position = nextPos;
              actions.push(`Rapatkan celah "${node.name}" (${bestDist.toFixed(2)}m)`);
            }
          }
        } else if (issue.code === 'center_pivot_hinge' && node.parentId) {
          const parentObj = host.getObject(node.parentId);
          const cb = computeObjectWorldBounds(obj);
          if (parentObj && cb.hasGeometry) {
            const pPos = new THREE.Vector3();
            parentObj.updateWorldMatrix(true, false);
            parentObj.getWorldPosition(pPos);
            const candidates: Array<{ anchor: PivotAnchorMode; pt: [number, number, number] }> = [
              { anchor: 'top', pt: [cb.center[0], cb.max[1], cb.center[2]] },
              { anchor: 'bottom', pt: [cb.center[0], cb.min[1], cb.center[2]] },
              { anchor: 'left', pt: [cb.min[0], cb.center[1], cb.center[2]] },
              { anchor: 'right', pt: [cb.max[0], cb.center[1], cb.center[2]] },
              { anchor: 'front', pt: [cb.center[0], cb.center[1], cb.max[2]] },
              { anchor: 'back', pt: [cb.center[0], cb.center[1], cb.min[2]] },
            ];
            candidates.sort(
              (u, w) =>
                Math.hypot(u.pt[0] - pPos.x, u.pt[1] - pPos.y, u.pt[2] - pPos.z) -
                Math.hypot(w.pt[0] - pPos.x, w.pt[1] - pPos.y, w.pt[2] - pPos.z)
            );
            makeHandle(node.id).shiftPivot(candidates[0].anchor);
            actions.push(`Geser pivot engsel "${node.name}" ke ${candidates[0].anchor}`);
          }
        } else if (
          issue.code === 'animation_twist_jump' ||
          issue.code === 'animation_hinge_overrotate'
        ) {
          const rotKfs = node.keyframes
            .filter((k) => Array.isArray(k.rotation))
            .sort((a, b) => a.time - b.time);
          const maxHingeRad = (150 * Math.PI) / 180;
          let changed = false;
          for (let i = 0; i < rotKfs.length; i++) {
            const r: Vec3Tuple = [...rotKfs[i].rotation!];
            if (i > 0 && issue.code === 'animation_twist_jump') {
              const prev = rotKfs[i - 1].rotation!;
              for (let ax = 0; ax < 3; ax++) {
                let diff = r[ax] - prev[ax];
                if (Math.abs(diff) > Math.PI) {
                  diff -= Math.PI * 2 * Math.round(diff / (Math.PI * 2));
                  r[ax] = Number((prev[ax] + diff).toFixed(4));
                  changed = true;
                }
              }
            }
            if (issue.code === 'animation_hinge_overrotate') {
              for (let ax = 0; ax < 3; ax++) {
                if (Math.abs(r[ax]) > maxHingeRad) {
                  r[ax] = Number((Math.sign(r[ax]) * maxHingeRad).toFixed(4));
                  changed = true;
                }
              }
            }
            rotKfs[i].rotation = r;
          }
          if (changed) actions.push(`Haluskan sudut rotasi "${node.name}"`);
        }
      }

      if (
        opts.resolveOverlaps === true &&
        initialIssues.some((i) => i.code === 'overlapping_objects')
      ) {
        const res = resolveSceneOverlaps(workingNodes, (id) => host.getObject(id), {
          minGap: 0.35,
          maxIterations: 4,
          protectedNodeIds: explicitlyPositionedIds,
        });
        if (res.movedCount > 0) {
          actions.push(`Pisahkan ${res.movedCount} objek tumpang-tindih`);
        }
      }

      const remainingWarnings = [
        ...runSpatialIntegrityDiagnostics(workingNodes, (id) => host.getObject(id)),
        ...runAnimationSanityDiagnostics(workingNodes, currentDuration, (id) =>
          host.getObject(id)
        ),
      ].filter((i) => i.severity === 'warn');

      if (!opts.silent && actions.length > 0) {
        pushLog('success', [`Auto-Heal: ${actions.length} perbaikan (${actions.join('; ')})`]);
      } else if (!opts.silent && remainingWarnings.length === 0) {
        pushLog('info', ['Auto-Heal: Scene sudah rapi, tidak ada masalah spasial.']);
      }

      return {
        fixedCount: actions.length,
        actions,
        remainingWarnings,
      };
    },
    deg(degrees: number) {
      return (degrees * Math.PI) / 180;
    },
    assets() {
      return BUILTIN_ASSET_CATALOG.map((a) => a.key);
    },
  };

  // Lightweight Blender `bpy` style alias for familiarity
  const mapBlenderOpts = (
    opts: ScriptAddOptions & { location?: Vec3Tuple; size?: number } = {}
  ): ScriptAddOptions => ({
    ...opts,
    position: opts.location ?? opts.position,
    scale:
      opts.scale ??
      (typeof opts.size === 'number' ? ([opts.size, opts.size, opts.size] as Vec3Tuple) : undefined),
  });

  const bpy = {
    ops: {
      mesh: {
        primitive_cube_add: (opts = {}) => addAsset('box', mapBlenderOpts(opts)),
        primitive_uv_sphere_add: (opts = {}) => addAsset('sphere', mapBlenderOpts(opts)),
        primitive_ico_sphere_add: (opts = {}) => addAsset('icosahedron', mapBlenderOpts(opts)),
        primitive_cylinder_add: (opts = {}) => addAsset('cylinder', mapBlenderOpts(opts)),
        primitive_cone_add: (opts = {}) => addAsset('cone', mapBlenderOpts(opts)),
        primitive_torus_add: (opts = {}) => addAsset('torus', mapBlenderOpts(opts)),
        primitive_plane_add: (opts = {}) => addAsset('plane_2d', mapBlenderOpts(opts)),
        primitive_circle_add: (opts = {}) => addAsset('circle_2d', mapBlenderOpts(opts)),
      },
      object: {
        delete: (target?: string | ScriptNodeHandle) => {
          if (target) kx.remove(target);
          else workingSelected.slice().forEach((sid) => removeById(sid));
        },
        select_all: () => {
          workingSelected = workingNodes.map((n) => n.id);
        },
        duplicate: (offset?: Vec3Tuple) => {
          const out: ScriptNodeHandle[] = [];
          for (const sid of workingSelected.slice()) {
            const h = duplicateById(sid, offset);
            if (h) out.push(h);
          }
          return out;
        },
        join: () => {
          if (workingSelected.length >= 2) {
            return kx.join(workingSelected[0], workingSelected.slice(1));
          }
          return null;
        },
        mode_set: (opts: { mode?: 'OBJECT' | 'EDIT' | 'SCULPT' | 'TEXTURE_PAINT' } = {}) => {
          const m = opts.mode?.toUpperCase();
          if (m === 'EDIT') host.setStudioMode?.('model_edit');
          else if (m === 'SCULPT') host.setStudioMode?.('sculpt');
          else if (m === 'TEXTURE_PAINT') host.setWorkspace?.('texture_paint');
          else host.setStudioMode?.('animate');
        },
      },
      transform: {
        translate: (opts: { value?: Vec3Tuple } = {}) => {
          const delta = toVec3(opts.value, [0, 0, 0]);
          for (const sid of workingSelected) {
            const node = workingNodes.find((n) => n.id === sid);
            if (!node) continue;
            makeHandle(sid).setPosition(
              node.position[0] + delta[0],
              node.position[1] + delta[1],
              node.position[2] + delta[2]
            );
          }
        },
      },
    },
    data: {
      get objects() {
        return kx.list();
      },
    },
  };

  const sandboxConsole = {
    log: (...args: unknown[]) => pushLog('info', args),
    info: (...args: unknown[]) => pushLog('info', args),
    warn: (...args: unknown[]) => pushLog('warn', args),
    error: (...args: unknown[]) => pushLog('error', args),
  };

  const preprocessScriptCompat = (raw: string): string => {
    // Convert Python-style # full-line comments, import bpy/math lines, and standalone True/False/None tokens outside strings
    return raw
      .split('\n')
      .map((line) => {
        const trimmed = line.trim();
        if (/^(import\s+(?:bpy|math|kx|random)\b|from\s+math\s+import\b)/.test(trimmed)) {
          return `// ${line}`;
        }
        if (trimmed.startsWith('#')) {
          return line.replace(/^(\s*)#/, '$1//');
        }
        return line;
      })
      .join('\n')
      .replace(/(['"`])((?:\\.|(?!\1).)*)\1|\b(True|False|None)\b/g, (full, q, inner, kw) => {
        if (q) return full;
        if (kw === 'True') return 'true';
        if (kw === 'False') return 'false';
        if (kw === 'None') return 'null';
        return full;
      });
  };

  const compiledCode = preprocessScriptCompat(code);

  try {
    // Shadow browser globals so user scripts run against the clean Kinetix API
    const runner = new Function(
      'kx',
      'kinetix',
      'bpy',
      'THREE',
      'math',
      'print',
      'log',
      'console',
      'window',
      'document',
      'fetch',
      'localStorage',
      'sessionStorage',
      `"use strict";\n${compiledCode}`
    );

    runner(
      kx,
      kx,
      bpy,
      THREE,
      Math,
      sandboxConsole.log,
      sandboxConsole.log,
      sandboxConsole,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined
    );

    sanitizeAllArticulatedNodeAnimations(workingNodes, (id) => host.getObject(id));
    for (const n of workingNodes) {
      const obj = host.getObject(n.id);
      if (obj && n.kind !== 'camera') {
        obj.rotation.set(n.rotation[0], n.rotation[1], n.rotation[2]);
      }
    }

    host.commitNodes(workingNodes, workingSelected);
    host.requestRender();

    const durationMs = Math.max(0.1, Number((performance.now() - startPerf).toFixed(1)));
    pushLog('success', [
      `Selesai dalam ${durationMs} ms (+${createdCount} dibuat, -${removedCount} dihapus, total ${workingNodes.length} objek).`,
    ]);

    const diagnostics: ScriptDiagnosticSummary[] = [
      ...runSpatialIntegrityDiagnostics(workingNodes, (id) => host.getObject(id)),
      ...runAnimationSanityDiagnostics(workingNodes, currentDuration, (id) => host.getObject(id)),
    ].slice(0, 12);

    return {
      ok: true,
      durationMs,
      logs,
      createdCount,
      removedCount,
      totalNodes: workingNodes.length,
      calledResolveOverlaps,
      protectedNodeIds: Array.from(explicitlyPositionedIds),
      ...(topologyCustomMeshCount > 0
        ? {
            topologySummary: {
              customMeshCount: topologyCustomMeshCount,
              repairedCount: topologyRepairedCount,
              totalTriangles: topologyTotalTriangles,
              warningCount: topologyWarningCount,
            },
          }
        : {}),
      diagnostics,
    };
  } catch (err: unknown) {
    // Commit any partial valid mutations? Better to still sync workingNodes so scene & state never diverge
    host.commitNodes(workingNodes, workingSelected);
    host.requestRender();

    const msg = err instanceof Error ? err.message : String(err);
    let errorLine: number | undefined;
    if (err instanceof Error) {
      const ffLine = (err as Error & { lineNumber?: number }).lineNumber;
      const stack = err.stack || '';
      const m =
        stack.match(/<anonymous>:(\d+):\d+/) ||
        stack.match(/Function:(\d+):\d+/) ||
        stack.match(/eval:(\d+):\d+/);
      const rawLine = m ? Number(m[1]) : typeof ffLine === 'number' ? ffLine : undefined;
      if (rawLine && Number.isFinite(rawLine)) {
        // new Function wraps with header + "use strict"; (typically 3 lines offset in V8/SpiderMonkey)
        const totalLines = Math.max(1, code.split('\n').length);
        const adjusted = Math.max(1, Math.min(totalLines, rawLine - 3));
        errorLine = adjusted;
      }
    }
    pushLog('error', [
      errorLine ? `Error (baris ~${errorLine}): ${msg}` : `Error: ${msg}`,
    ]);
    return {
      ok: false,
      durationMs: Math.max(0.1, Number((performance.now() - startPerf).toFixed(1))),
      logs,
      createdCount,
      removedCount,
      totalNodes: workingNodes.length,
      errorMessage: msg,
      errorLine,
    };
  }
}
