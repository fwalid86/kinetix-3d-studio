import {
  BlenderWorkspaceId,
  CameraViewMode,
  CharacterActionId,
  CompositingConfig,
  EasingType,
  EditSubMode,
  EnvironmentPreset,
  GeometryNodesGraphConfig,
  ObjectSocketId,
  MeshOperationId,
  ProceduralTextureId,
  SceneEffectsConfig,
  SceneLightingConfig,
  ScreenPreviewId,
  SculptBrushMode,
  StudioMode,
  SubtitleConfig,
  TransformMode,
  TtsProviderId,
  Vec3Tuple,
} from './studio';
import { MotionPresetId } from '../engine/animationEngine';
import { UvProjectionMode } from '../engine/uvEditorEngine';

export type AiActionScope = 'auto' | 'new_project' | 'current_project';

export type AiGenerationStyle = 'auto' | 'script_rig' | 'fast_json';

export type AiModelPreference = 'auto' | 'gemini_lite' | 'free_alt';

export type AiSpecialtyMode = 'auto' | 'procedural' | 'designer' | 'animator';

export type MaterialPresetId =
  | 'chrome'
  | 'gold'
  | 'glass'
  | 'carbon'
  | 'wood'
  | 'neon'
  | 'marble_gold'
  | 'brick'
  | 'terrazzo'
  | 'circuit'
  | 'concrete'
  | 'water'
  | 'lava'
  | 'bark'
  | 'hex_cyber';

export type CompositingPresetId = 'neutral' | 'cinema_warm' | 'neon_bloom' | 'noir' | 'reset';

export type GeometryNodesPresetId =
  | 'twisted_pillar'
  | 'radial_crystal_crown'
  | 'organic_asteroid'
  | 'wave_ribbon_shell'
  | 'procedural_terrain'
  | 'precision_gear'
  | 'phyllotaxis_tower'
  | 'voronoi_crystal'
  | 'spiral_stairs'
  | 'helix_coil';

export type CameraPresetId = 'perspective' | 'front' | 'top' | 'side' | 'cinematic';

export type AiFaceSelector =
  | 'all'
  | 'top'
  | 'bottom'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | number[];

export type AiMeshOpSpec =
  | MeshOperationId
  | {
      op: MeshOperationId;
      faceSelector?: AiFaceSelector;
      distance?: number;
      ratio?: number;
      offset?: number;
      amount?: number;
      angle?: number;
      strength?: number;
      frequency?: number;
      vertexIds?: number[];
    };

export interface AiSculptStrokeSpec {
  brush: SculptBrushMode;
  point: Vec3Tuple;
  radius?: number;
  strength?: number;
  mirrorX?: boolean;
  normal?: Vec3Tuple;
  worldSpace?: boolean;
}

export interface AiUvOpSpec {
  projection?: UvProjectionMode;
  pack?: boolean;
  packPadding?: number;
  fit?: boolean;
  fitPadding?: number;
  preserveAspect?: boolean;
}

export interface AiTexturePaintStrokeSpec {
  u0: number;
  v0: number;
  u1?: number;
  v1?: number;
  color?: string;
  radius?: number;
  opacity?: number;
  hardness?: number;
  mode?: 'draw' | 'erase' | 'fill';
}

export interface AiGeometryNodesSpec extends Partial<GeometryNodesGraphConfig> {
  preset?: GeometryNodesPresetId;
  applyToTargetName?: string;
  spawnNew?: boolean;
  name?: string;
}

export interface AiKeyframeSpec {
  time: number;
  position?: Vec3Tuple;
  rotation?: Vec3Tuple; // radians
  scale?: Vec3Tuple;
  opacity?: number;
  emissiveIntensity?: number;
  color?: string;
  visible?: boolean;
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
  easing: EasingType;
  cubicBezier?: [number, number, number, number];
}

export interface AiMaterialPatch {
  color?: string;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  transmission?: number;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  wireframe?: boolean;
  flatShading?: boolean;
  doubleSided?: boolean;
  texturePreset?: ProceduralTextureId;
  uvRepeatX?: number;
  uvRepeatY?: number;
  uvOffsetX?: number;
  uvOffsetY?: number;
  uvRotationDeg?: number;
  bumpScale?: number;
  uvAutoScale?: boolean;
}

export interface AiCompositePartSpec {
  geometry: 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'capsule';
  args?: number[];
  position?: Vec3Tuple;
  rotation?: Vec3Tuple;
  scale?: Vec3Tuple;
  color?: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export interface AiSketchSpec {
  mode: 'extrude' | 'lathe' | 'plane';
  points: Array<{ x: number; y: number }>; // normalized around -2..2
  depth?: number;
  bevel?: boolean;
  segments?: number;
}

export interface AiBannerSpec {
  title: string;
  subtitle?: string;
  bgColor?: string;
  bgColorEnd?: string;
  accentColor?: string;
  textColor?: string;
  width?: number;
  height?: number;
}

export type AiRelativeRelation =
  | 'on_top'
  | 'under'
  | 'left'
  | 'right'
  | 'front'
  | 'back'
  | 'above'
  | 'next_to'
  | 'center'
  | 'on_surface';

export interface AiRelativePlacementSpec {
  targetId?: string;
  targetName?: string;
  relation: AiRelativeRelation;
  gap?: number;
  offset?: Vec3Tuple;
  align?: 'center' | 'min' | 'max' | 'floor';
}

export type PivotAnchorMode = 'top' | 'bottom' | 'center' | 'left' | 'right' | 'front' | 'back';

export interface AiSpawnObjectSpec {
  name: string;
  assetKey?: string;
  maxDim?: number;
  activeClip?: string;
  animationSpeed?: number;
  autoRigHumanoid?: boolean;
  parentName?: string;
  parentSocket?: ObjectSocketId;
  pivotOffset?: Vec3Tuple;
  pivotAnchor?: PivotAnchorMode;
  jointLimits?: { min: Vec3Tuple; max: Vec3Tuple };
  lookAtTargetName?: string;
  smoothPath?: boolean;
  customParts?: AiCompositePartSpec[];
  customSketch?: AiSketchSpec;
  customBanner?: AiBannerSpec;
  position?: Vec3Tuple;
  localPosition?: Vec3Tuple;
  worldPosition?: Vec3Tuple;
  relativePlacement?: AiRelativePlacementSpec;
  snapToFloor?: boolean;
  floorY?: number;
  rotation?: Vec3Tuple; // radians
  scale?: Vec3Tuple;
  material?: AiMaterialPatch;
  materialPreset?: MaterialPresetId;
  characterAction?: CharacterActionId;
  characterSpeed?: number;
  lightColor?: string;
  lightIntensity?: number;
  lightDistance?: number;
  lightAngle?: number;
  lightPenumbra?: number;
  lightCastShadow?: boolean;
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
  keyframes?: AiKeyframeSpec[];
  motionPreset?: MotionPresetId;
  meshOps?: AiMeshOpSpec[];
  sculptStrokes?: AiSculptStrokeSpec[];
  uvOp?: AiUvOpSpec;
  paintFill?: string;
  paintStrokes?: AiTexturePaintStrokeSpec[];
  geometryNodes?: AiGeometryNodesSpec;
  locked?: boolean;
  useCursorPosition?: boolean;
}

export interface AiUpdateObjectSpec {
  targetId?: string;
  targetName?: string;
  matchAll?: boolean;
  targetSelected?: boolean;
  name?: string;
  parentName?: string;
  parentSocket?: ObjectSocketId;
  pivotOffset?: Vec3Tuple;
  pivotAnchor?: PivotAnchorMode;
  jointLimits?: { min: Vec3Tuple; max: Vec3Tuple };
  lookAtTargetName?: string;
  smoothPath?: boolean;
  visible?: boolean;
  locked?: boolean;
  position?: Vec3Tuple;
  localPosition?: Vec3Tuple;
  worldPosition?: Vec3Tuple;
  relativePlacement?: AiRelativePlacementSpec;
  snapToFloor?: boolean;
  floorY?: number;
  useCursorPosition?: boolean;
  rotation?: Vec3Tuple;
  scale?: Vec3Tuple;
  material?: AiMaterialPatch;
  materialPreset?: MaterialPresetId;
  characterAction?: CharacterActionId;
  characterSpeed?: number;
  lightColor?: string;
  lightIntensity?: number;
  lightDistance?: number;
  lightAngle?: number;
  lightPenumbra?: number;
  lightCastShadow?: boolean;
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
  keyframes?: AiKeyframeSpec[];
  motionPreset?: MotionPresetId;
  meshOps?: AiMeshOpSpec[];
  sculptStrokes?: AiSculptStrokeSpec[];
  uvOp?: AiUvOpSpec;
  paintFill?: string;
  paintStrokes?: AiTexturePaintStrokeSpec[];
  geometryNodes?: AiGeometryNodesSpec;
}

export interface AiDeleteObjectSpec {
  targetId?: string;
  targetName?: string;
  matchAll?: boolean;
  targetKind?: string;
  targetAssetKey?: string;
  targetSelected?: boolean;
  deleteAll?: boolean;
}

export interface AiDuplicateObjectSpec {
  targetId?: string;
  targetName?: string;
  targetSelected?: boolean;
  offset?: Vec3Tuple;
  newName?: string;
}

export interface AiJoinObjectsSpec {
  targetId?: string;
  targetName?: string;
  otherIds?: string[];
  otherNames?: string[];
  targetSelected?: boolean;
}

export interface AiUngroupObjectSpec {
  targetId?: string;
  targetName?: string;
  targetSelected?: boolean;
}

export interface AiSfxSpec {
  id: string;
  startTime?: number;
  volume?: number;
}

export interface AiBgmSpec {
  style?: 'uplifting_ambient' | 'tech_pulse';
  startTime?: number;
  duration?: number;
  volume?: number;
  autoDuck?: boolean;
  duckLevel?: number;
}

export interface AiTtsVoiceoverSpec {
  text: string;
  startTime?: number;
  voice?: string;
  provider?: TtsProviderId;
  volume?: number;
}

export type AiStudioActionId =
  | 'undo_scene'
  | 'redo_scene'
  | 'undo_geo'
  | 'capture_png'
  | 'open_video_export';

export interface AiScenePlan {
  designBlueprint?: string;
  reply: string;
  mode: 'replace_scene' | 'modify_scene' | 'chat_only';
  projectTitle?: string;
  duration?: number;
  environment?: EnvironmentPreset;
  lighting?: Partial<SceneLightingConfig>;
  effects?: Partial<SceneEffectsConfig>;
  compositing?: Partial<CompositingConfig> & { preset?: CompositingPresetId };
  geometryNodes?: AiGeometryNodesSpec;
  showGrid?: boolean;
  showMotionPath?: boolean;
  showSafeZone?: boolean;
  screenPreview?: ScreenPreviewId;
  cameraViewMode?: CameraViewMode;
  cameraPreset?: CameraPresetId;
  workspace?: BlenderWorkspaceId;
  studioMode?: StudioMode;
  editSubMode?: EditSubMode;
  transformMode?: TransformMode;
  cursor3D?: Vec3Tuple;
  mirrorX?: boolean;
  snapGrid?: boolean;
  loopPlayback?: boolean;
  autoKey?: boolean;
  zenMode?: boolean;
  autoPlay?: boolean;
  scriptCode?: string;
  spawnObjects?: AiSpawnObjectSpec[];
  updateObjects?: AiUpdateObjectSpec[];
  deleteObjects?: AiDeleteObjectSpec[];
  duplicateObjects?: AiDuplicateObjectSpec[];
  joinObjects?: AiJoinObjectsSpec[];
  ungroupObjects?: AiUngroupObjectSpec[];
  subtitleConfig?: Partial<SubtitleConfig>;
  subtitles?: Array<{ startTime: number; endTime: number; text: string }>;
  sfx?: AiSfxSpec[];
  bgm?: AiBgmSpec[];
  ttsVoiceovers?: AiTtsVoiceoverSpec[];
  actions?: AiStudioActionId[];
  selectTargetName?: string;
  focusSelected?: boolean;
}

export interface AiSpatialBoundsSummary {
  min: Vec3Tuple;
  max: Vec3Tuple;
  center: Vec3Tuple;
  size: Vec3Tuple;
}

export interface AiSceneContextSubPart {
  name: string;
  localPosition: Vec3Tuple;
  worldPosition: Vec3Tuple;
  size: Vec3Tuple;
}

export interface AiSceneContextKeyframeSummary {
  time: number;
  position?: Vec3Tuple;
  rotation?: Vec3Tuple;
  scale?: Vec3Tuple;
}

export interface AiSceneContextNode {
  id: string;
  name: string;
  kind: string;
  assetKey: string;
  parentId?: string;
  parentName?: string;
  parentSocket?: ObjectSocketId;
  sockets?: string[];
  childrenNames?: string[];
  lookAtTargetId?: string;
  lookAtTargetName?: string;
  visible: boolean;
  locked?: boolean;
  position: Vec3Tuple;
  worldPosition?: Vec3Tuple;
  localBounds?: AiSpatialBoundsSummary;
  worldBounds?: AiSpatialBoundsSummary;
  pivotOffset?: Vec3Tuple;
  rotation: Vec3Tuple;
  worldRotation?: Vec3Tuple;
  scale: Vec3Tuple;
  worldScale?: Vec3Tuple;
  color: string;
  keyframeCount: number;
  keyframes?: AiSceneContextKeyframeSummary[];
  subParts?: AiSceneContextSubPart[];
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
  characterAction?: CharacterActionId;
  characterSpeed?: number;
}

export interface AiStoryboardSceneObjectSummary {
  id: string;
  name: string;
  kind: string;
  assetKey: string;
  parentName?: string;
  position: Vec3Tuple;
  worldPosition: Vec3Tuple;
  rotation: Vec3Tuple;
  scale: Vec3Tuple;
  worldBounds?: AiSpatialBoundsSummary;
  keyframeCount: number;
}

export interface AiStoryboardSceneSummary {
  id: string;
  title: string;
  isActive: boolean;
  duration: number;
  environmentPreset: EnvironmentPreset;
  nodeCount: number;
  sceneBounds?: AiSpatialBoundsSummary;
  nodes: AiStoryboardSceneObjectSummary[];
}

export interface AiSceneContext {
  projectTitle: string;
  duration: number;
  currentTime: number;
  environmentPreset: EnvironmentPreset;
  screenPreview: ScreenPreviewId;
  cameraViewMode: CameraViewMode;
  activeWorkspace?: BlenderWorkspaceId;
  studioMode?: StudioMode;
  editSubMode?: EditSubMode;
  transformMode?: TransformMode;
  compositingEnabled?: boolean;
  cursor3D: Vec3Tuple;
  selectedId: string | null;
  selectedIds?: string[];
  totalNodesCount?: number;
  sceneBounds?: AiSpatialBoundsSummary;
  nodes: AiSceneContextNode[];
  storyboardScenes?: AiStoryboardSceneSummary[];
}

export interface AiReferenceSource {
  title: string;
  uri: string;
}

export interface AiImportedModelSummary {
  id: string;
  name: string;
  url: string;
  format?: string;
  defaultMaxDim?: number;
  clipCount?: number;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  summary?: string;
  modelUsed?: string;
  usedFallback?: boolean;
  referenceSources?: AiReferenceSource[];
  importedModels?: AiImportedModelSummary[];
  repairNotes?: string[];
  sourcePrompt?: string;
  error?: boolean;
  retryPrompt?: string;
  retryScope?: AiActionScope;
  retryStyle?: AiGenerationStyle;
  retryModelPreference?: AiModelPreference;
  retryAttempt?: number;
  timestamp: number;
}

export interface AiPromptHistoryEntry {
  text: string;
  timestamp: number;
  scope?: AiActionScope;
}
