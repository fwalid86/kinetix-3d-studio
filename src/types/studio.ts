export type EasingType =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'bounce'
  | 'elastic'
  | 'custom';

export type Vec3Tuple = [number, number, number];

export interface Keyframe {
  id: string;
  time: number; // seconds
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
  cubicBezier?: [number, number, number, number]; // [x1, y1, x2, y2] when easing === 'custom'
}

export interface StudioMaterialConfig {
  color: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  transmission: number;
  opacity: number;
  emissive: string;
  emissiveIntensity: number;
  wireframe: boolean;
  flatShading: boolean;
  doubleSided: boolean;
  texturePreset: ProceduralTextureId;
}

export type ProceduralTextureId =
  | 'none'
  | 'brushed_metal'
  | 'carbon_fiber'
  | 'wood_grain'
  | 'marble'
  | 'grid_tech'
  | 'checker';

export type NodeKind =
  | 'realistic'
  | 'primitive'
  | 'shape2d'
  | 'custom_mesh'
  | 'imported'
  | 'plugin'
  | 'light'
  | 'camera'
  | 'group';

export interface SceneNodeMeta {
  id: string;
  name: string;
  kind: NodeKind;
  assetKey: string;
  parentId?: string;
  pivotOffset?: Vec3Tuple;
  lookAtTargetId?: string;
  visible: boolean;
  locked: boolean;
  position: Vec3Tuple;
  rotation: Vec3Tuple;
  scale: Vec3Tuple;
  material: StudioMaterialConfig;
  keyframes: Keyframe[];
  lightIntensity?: number;
  lightColor?: string;
  lightDistance?: number;
  lightAngle?: number;
  lightPenumbra?: number;
  lightCastShadow?: boolean;
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
  hasCustomGeometry?: boolean;
  animationClips?: string[];
  activeClip?: string;
  characterAction?: CharacterActionId;
  characterSpeed?: number;
  lipSyncEnabled?: boolean;
  customBanner?: {
    title: string;
    subtitle?: string;
    bgColor?: string;
    bgColorEnd?: string;
    accentColor?: string;
    textColor?: string;
    width?: number;
    height?: number;
  };
  smoothPath?: boolean;
  customCallout?: Callout3DConfig;
  customCounter?: Counter3DConfig;
  customFlowArrow?: FlowArrow3DConfig;
}

export interface Callout3DConfig {
  title: string;
  subtitle?: string;
  accentColor: string;
  bgColor: string;
  textColor: string;
  billboard: boolean;
  pointerEnabled?: boolean;
}

export interface Counter3DConfig {
  label: string;
  startValue: number;
  endValue: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  startTime: number;
  endTime: number;
  accentColor: string;
  bgColor: string;
  textColor: string;
  billboard: boolean;
}

export type FlowArrowStyleId = 'chevron' | 'dots' | 'dashed';

export interface FlowArrow3DConfig {
  length: number; // 0.8 .. 10
  thickness: number; // 0.15 .. 1.2
  color: string;
  bgColor: string;
  speed: number; // -4 .. 4 cycles/sec (negative reverses flow)
  style: FlowArrowStyleId;
  showHead: boolean;
  label?: string;
}

export type CharacterActionId =
  | 'none'
  | 'idle'
  | 'walk'
  | 'run'
  | 'wave'
  | 'talk'
  | 'point'
  | 'celebrate'
  | 'think';

export type CameraViewMode = 'orbit' | 'director';

export type EnvironmentPreset =
  | 'studio_dark'
  | 'studio_light'
  | 'daylight_world'
  | 'sunset_world'
  | 'night_world';

export interface SceneLightingConfig {
  exposure: number;
  envIntensity: number;
  shadowsEnabled: boolean;
  keyColor: string;
  keyIntensity: number;
  sunElevation: number; // degrees 5..85
  sunAzimuth: number; // degrees 0..360
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  fogEnabled: boolean;
  fogColor: string;
  fogDensity: number;
}

export const LIGHTING_PRESETS: Record<EnvironmentPreset, SceneLightingConfig> = {
  daylight_world: {
    exposure: 1.08,
    envIntensity: 0.9,
    shadowsEnabled: true,
    keyColor: '#fff6e3',
    keyIntensity: 2.75,
    sunElevation: 48,
    sunAzimuth: 40,
    hemiSkyColor: '#cfeaff',
    hemiGroundColor: '#4d7c4f',
    hemiIntensity: 1.15,
    rimColor: '#93c5fd',
    rimIntensity: 0.65,
    fogEnabled: true,
    fogColor: '#c6e3f7',
    fogDensity: 0.0042,
  },
  sunset_world: {
    exposure: 1.05,
    envIntensity: 0.72,
    shadowsEnabled: true,
    keyColor: '#fdba74',
    keyIntensity: 2.6,
    sunElevation: 20,
    sunAzimuth: 115,
    hemiSkyColor: '#fda4af',
    hemiGroundColor: '#262d3d',
    hemiIntensity: 0.92,
    rimColor: '#818cf8',
    rimIntensity: 0.85,
    fogEnabled: true,
    fogColor: '#8c4962',
    fogDensity: 0.0048,
  },
  night_world: {
    exposure: 0.95,
    envIntensity: 0.35,
    shadowsEnabled: true,
    keyColor: '#93c5fd',
    keyIntensity: 1.15,
    sunElevation: 38,
    sunAzimuth: 215,
    hemiSkyColor: '#1e3a8a',
    hemiGroundColor: '#0b1120',
    hemiIntensity: 0.55,
    rimColor: '#38bdf8',
    rimIntensity: 1.1,
    fogEnabled: true,
    fogColor: '#0c162b',
    fogDensity: 0.0062,
  },
  studio_dark: {
    exposure: 1.08,
    envIntensity: 1.0,
    shadowsEnabled: true,
    keyColor: '#fff5e6',
    keyIntensity: 2.2,
    sunElevation: 48,
    sunAzimuth: 45,
    hemiSkyColor: '#bae6fd',
    hemiGroundColor: '#1e293b',
    hemiIntensity: 0.65,
    rimColor: '#60a5fa',
    rimIntensity: 0.85,
    fogEnabled: true,
    fogColor: '#0f1218',
    fogDensity: 0.018,
  },
  studio_light: {
    exposure: 1.12,
    envIntensity: 1.2,
    shadowsEnabled: true,
    keyColor: '#ffffff',
    keyIntensity: 2.1,
    sunElevation: 55,
    sunAzimuth: 35,
    hemiSkyColor: '#f8fafc',
    hemiGroundColor: '#cbd5e1',
    hemiIntensity: 1.25,
    rimColor: '#e0f2fe',
    rimIntensity: 0.7,
    fogEnabled: true,
    fogColor: '#e2e8f0',
    fogDensity: 0.012,
  },
};

export type StudioMode = 'animate' | 'model_edit' | 'sculpt' | 'poly_draw';

export type EditSubMode = 'vertex' | 'edge' | 'face';

export type PolyDrawOutputMode = 'tube' | 'wall' | 'polygon' | 'lathe';

export type TransformMode = 'translate' | 'rotate' | 'scale';

export type SculptBrushMode = 'inflate' | 'carve' | 'flatten' | 'smooth';

export type MeshOperationId =
  | 'subdivide'
  | 'smooth'
  | 'noise'
  | 'twist'
  | 'taper'
  | 'bend'
  | 'solidify'
  | 'mirror_x'
  | 'bevel'
  | 'extrude_face'
  | 'inset_face'
  | 'poke_face'
  | 'subdivide_faces'
  | 'delete_face'
  | 'delete_vertices'
  | 'dissolve_vertices'
  | 'merge_vertices'
  | 'delete_edges'
  | 'collapse_edges'
  | 'flip_normals'
  | 'center_pivot';

export type ScreenPreviewId =
  | 'full'
  | 'desktop_16_9'
  | 'laptop_16_10'
  | 'tablet_portrait'
  | 'phone_portrait'
  | 'phone_landscape'
  | 'social_9_16'
  | 'square_1_1';

export interface ScreenPreviewPreset {
  id: ScreenPreviewId;
  label: string;
  width: number;
  height: number;
  isMobileFrame?: boolean;
}

export const SCREEN_PREVIEW_PRESETS: ScreenPreviewPreset[] = [
  { id: 'full', label: 'Full Studio', width: 0, height: 0 },
  { id: 'desktop_16_9', label: 'Desktop 16:9', width: 1920, height: 1080 },
  { id: 'laptop_16_10', label: 'Laptop 16:10', width: 1440, height: 900 },
  { id: 'tablet_portrait', label: 'Tablet 3:4', width: 768, height: 1024 },
  { id: 'phone_portrait', label: 'HP Portrait', width: 390, height: 844, isMobileFrame: true },
  { id: 'phone_landscape', label: 'HP Landscape', width: 844, height: 390, isMobileFrame: true },
  { id: 'social_9_16', label: 'Reels / Shorts 9:16', width: 1080, height: 1920, isMobileFrame: true },
  { id: 'square_1_1', label: 'Square 1:1', width: 1080, height: 1080 },
];

export interface AssetCatalogItem {
  key: string;
  name: string;
  category: 'realistic' | 'primitive' | 'shape2d' | 'light' | 'camera' | 'imported' | 'plugin';
  description: string;
  pluginId?: string;
}

export interface StudioPluginAssetDef {
  key: string;
  name: string;
  description: string;
  type?: 'composite' | 'primitive';
  // Declarative JSON parts or runtime generator string
  parts?: Array<{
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
  }>;
}

export interface StudioPluginDefinition {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  enabled: boolean;
  builtIn?: boolean;
  assets: StudioPluginAssetDef[];
  sourceCode?: string;
}

export type StoryboardTransitionType =
  | 'none'
  | 'fade_black'
  | 'white_flash'
  | 'slide_left'
  | 'zoom_cut';

export interface VideoExportConfig {
  format: 'mp4' | 'webm';
  fps: 24 | 30 | 60;
  resolution: '720p' | '1080p' | 'match_preview';
  cleanRender: boolean;
  includeAudio?: boolean;
  burnSubtitles?: boolean;
  exportScope?: 'active' | 'storyboard';
  fadeTransition?: boolean;
  transitionType?: StoryboardTransitionType;
  transitionDuration?: number; // total transition duration in seconds (0.15..0.60)
}

export type TtsProviderId =
  | 'edge_free'
  | 'gemini_lite'
  | 'gemini_pro'
  | 'openai_paid'
  | 'elevenlabs_paid';

export type AudioTrackKind = 'voiceover' | 'bgm' | 'sfx';

export interface AudioClip {
  id: string;
  name: string;
  kind: AudioTrackKind;
  dataUrl: string; // data:audio/mp3;base64,... or data:audio/wav;base64,...
  startTime: number; // seconds on timeline
  duration: number; // decoded clip duration in seconds
  volume: number; // 0..1.5
  muted: boolean;
  autoDuck?: boolean; // when kind === 'bgm', automatically lower volume while voiceover plays
  duckLevel?: number; // 0.05..0.8 multiplier during voiceover (default 0.22)
  provider?: TtsProviderId | 'upload' | 'sfx_builtin';
  voiceName?: string;
  sourceText?: string;
}

export type SubtitleStyleId = 'karaoke_bold' | 'box_modern' | 'classic_outline';

export interface SubtitleCue {
  id: string;
  startTime: number; // seconds
  endTime: number; // seconds
  text: string;
}

export interface SubtitleConfig {
  enabled: boolean;
  style: SubtitleStyleId;
  fontSize: number; // 24..72 px (normalized to 1080 height)
  yPercent: number; // 10..90 vertical position from top
  accentColor: string;
  textColor: string;
}

export const DEFAULT_SUBTITLE_CONFIG: SubtitleConfig = {
  enabled: true,
  style: 'karaoke_bold',
  fontSize: 44,
  yPercent: 74,
  accentColor: '#fbbf24',
  textColor: '#ffffff',
};

export type ParticlePresetId = 'none' | 'dust' | 'rain' | 'snow' | 'sparks' | 'confetti' | 'bubbles' | 'smoke';

export interface SceneEffectsConfig {
  particlePreset: ParticlePresetId;
  particleIntensity: number; // 0.2 .. 2.0
  cameraShake: number; // 0 .. 1.0
  cameraShakeSpeed: number; // 1 .. 15
  contactShadow?: boolean;
  contactShadowOpacity?: number; // 0.1 .. 0.85
  dofEnabled?: boolean;
  dofStrength?: number; // 0 .. 1.0 (subtle cinematic edge/background soft focus + vignette)
}

export const DEFAULT_EFFECTS_CONFIG: SceneEffectsConfig = {
  particlePreset: 'none',
  particleIntensity: 1.0,
  cameraShake: 0,
  cameraShakeSpeed: 6,
  contactShadow: false,
  contactShadowOpacity: 0.42,
  dofEnabled: false,
  dofStrength: 0.45,
};
