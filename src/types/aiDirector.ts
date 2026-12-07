import {
  CameraViewMode,
  CharacterActionId,
  EasingType,
  EnvironmentPreset,
  MeshOperationId,
  ProceduralTextureId,
  SceneLightingConfig,
  ScreenPreviewId,
  Vec3Tuple,
} from './studio';
import { MotionPresetId } from '../engine/animationEngine';

export type AiActionScope = 'auto' | 'new_project' | 'current_project';

export type AiGenerationStyle = 'auto' | 'script_rig' | 'fast_json';

export interface AiKeyframeSpec {
  time: number;
  position?: Vec3Tuple;
  rotation?: Vec3Tuple; // radians
  scale?: Vec3Tuple;
  visible?: boolean;
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
  easing: EasingType;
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
  | 'center';

export interface AiRelativePlacementSpec {
  targetId?: string;
  targetName?: string;
  relation: AiRelativeRelation;
  gap?: number;
  offset?: Vec3Tuple;
  align?: 'center' | 'min' | 'max' | 'floor';
}

export interface AiSpawnObjectSpec {
  name: string;
  assetKey?: string;
  parentName?: string;
  pivotOffset?: Vec3Tuple;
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
  meshOps?: MeshOperationId[];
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
  pivotOffset?: Vec3Tuple;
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
  meshOps?: MeshOperationId[];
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

export interface AiScenePlan {
  designBlueprint?: string;
  reply: string;
  mode: 'replace_scene' | 'modify_scene' | 'chat_only';
  projectTitle?: string;
  duration?: number;
  environment?: EnvironmentPreset;
  lighting?: Partial<SceneLightingConfig>;
  showGrid?: boolean;
  screenPreview?: ScreenPreviewId;
  cameraViewMode?: CameraViewMode;
  autoPlay?: boolean;
  scriptCode?: string;
  spawnObjects?: AiSpawnObjectSpec[];
  updateObjects?: AiUpdateObjectSpec[];
  deleteObjects?: AiDeleteObjectSpec[];
  selectTargetName?: string;
  focusSelected?: boolean;
}

export interface AiSceneContextNode {
  id: string;
  name: string;
  kind: string;
  assetKey: string;
  parentId?: string;
  visible: boolean;
  position: Vec3Tuple;
  worldPosition?: Vec3Tuple;
  worldBounds?: {
    min: Vec3Tuple;
    max: Vec3Tuple;
    center: Vec3Tuple;
    size: Vec3Tuple;
  };
  rotation: Vec3Tuple;
  scale: Vec3Tuple;
  color: string;
  keyframeCount: number;
  characterAction?: CharacterActionId;
  characterSpeed?: number;
}

export interface AiSceneContext {
  projectTitle: string;
  duration: number;
  currentTime: number;
  environmentPreset: EnvironmentPreset;
  screenPreview: ScreenPreviewId;
  cameraViewMode: CameraViewMode;
  cursor3D: Vec3Tuple;
  selectedId: string | null;
  selectedIds?: string[];
  nodes: AiSceneContextNode[];
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  summary?: string;
  error?: boolean;
  retryPrompt?: string;
  retryScope?: AiActionScope;
  retryStyle?: AiGenerationStyle;
  retryAttempt?: number;
  timestamp: number;
}

export interface AiPromptHistoryEntry {
  text: string;
  timestamp: number;
  scope?: AiActionScope;
}
