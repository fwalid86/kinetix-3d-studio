export type EasingType =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'bounce'
  | 'elastic'
  | 'custom';

export type Vec3Tuple = [number, number, number];

export type LookAtSurfaceMode = 'center' | 'surface_point' | 'facing_surface';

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
  uvRepeatX?: number;
  uvRepeatY?: number;
  uvOffsetX?: number;
  uvOffsetY?: number;
  uvRotationDeg?: number;
  bumpScale?: number;
  uvAutoScale?: boolean;
  subsurface?: number; // 0..1 skin/organic subsurface scattering
  subsurfaceColor?: string;
  sheen?: number; // 0..1 velvety grazing sheen
  celShading?: boolean; // 2D cartoon / anime cel-shading stepped lighting
  celBands?: number; // 2..5 quantized tone bands
  celRim?: number; // 0..1 crisp cartoon rim highlight
  outlineWidth?: number; // 0..0.08 inverted-hull ink outline width
  outlineColor?: string; // ink outline hex color
}

export type ProceduralTextureId =
  | 'none'
  | 'brushed_metal'
  | 'carbon_fiber'
  | 'wood_grain'
  | 'marble'
  | 'grid_tech'
  | 'checker'
  | 'voronoi_cells'
  | 'brick_masonry'
  | 'hex_scales'
  | 'terrazzo'
  | 'circuit_board'
  | 'concrete_plaster'
  | 'fabric_weave'
  | 'water_ripples'
  | 'lava_plasma'
  | 'bark_organic';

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
  assetPath?: string;
  parentId?: string;
  parentSocket?: ObjectSocketId;
  pivotOffset?: Vec3Tuple;
  lookAtTargetId?: string;
  lookAtSurfaceMode?: LookAtSurfaceMode;
  lookAtTargetLocalPoint?: Vec3Tuple;
  lookAtTargetMeshPath?: number[];
  lookAtOrbitEnabled?: boolean;
  lookAtOrbitLocalOffset?: Vec3Tuple;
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
  assetMaxDim?: number;
  animationClips?: string[];
  activeClip?: string;
  animationSpeed?: number;
  characterAction?: CharacterActionId;
  characterSpeed?: number;
  lipSyncEnabled?: boolean;
  autoRigHumanoid?: boolean;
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
  autoOrientPath?: boolean;
  autoBank?: boolean;
  pathForwardAxis?: '+z' | '+x' | '-z' | '-x';
  jointLimits?: {
    min: Vec3Tuple;
    max: Vec3Tuple;
  };
  proceduralGeometry?: ProceduralGeometrySpec;
  geometryNodesConfig?: GeometryNodesGraphConfig;
  customCallout?: Callout3DConfig;
  customCounter?: Counter3DConfig;
  customFlowArrow?: FlowArrow3DConfig;
  customPieChart?: PieChart3DConfig;
  sculptTimelineSpec?: SculptTimelineDemoSpec;
}

export type ProceduralGeometrySpec =
  | {
      type: 'lathe';
      /** Profil 2D [radius, y] dari bawah ke atas */
      points: Array<[number, number]>;
      segments?: number;
    }
  | {
      type: 'extrude';
      /** Kontur poligon 2D [x, y] */
      outline: Array<[number, number]>;
      depth: number;
      bevel?: boolean;
      bevelThickness?: number;
      centerZ?: boolean;
    }
  | {
      type: 'tube';
      /** Titik jalur 3D [x, y, z] minimal 2 titik */
      path: Vec3Tuple[];
      radius: number;
      tubularSegments?: number;
      radialSegments?: number;
      closed?: boolean;
    };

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

export interface PieChart3DSlice {
  label: string;
  value: number;
  color: string;
}

export type PieChartHighlightMode = 'auto_cycle' | 'manual' | 'none';

export interface PieChart3DConfig {
  title: string;
  slices: PieChart3DSlice[];
  startTime: number;
  drawDuration: number;
  highlightMode: PieChartHighlightMode;
  highlightDuration: number;
  activeSliceIndex: number;
  donutRatio: number; // 0 = full pie, 0.25..0.72 = donut hole
  showPercentages: boolean;
  showLegend: boolean;
  accentColor: string;
  bgColor: string;
  textColor: string;
  billboard: boolean;
}

export type HumanSocketId = 'handR' | 'handL' | 'head' | 'back' | 'chest';

export type UniversalSocketId =
  | 'top'
  | 'bottom'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'center'
  | 'top_front'
  | 'top_back'
  | 'bottom_front'
  | 'bottom_back';

export type ObjectSocketId = HumanSocketId | UniversalSocketId | (string & {});

export type CharacterActionId =
  | 'none'
  | 'idle'
  | 'walk'
  | 'run'
  | 'wave'
  | 'talk'
  | 'point'
  | 'celebrate'
  | 'think'
  | 'work';

export type CameraViewMode = 'orbit' | 'director';

export type OrbitPivotMode = 'free' | 'selected' | 'cursor' | 'origin';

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

export function normalizeEnvironmentPreset(
  raw: unknown,
  fallback: EnvironmentPreset = 'studio_dark'
): EnvironmentPreset {
  if (typeof raw !== 'string') return fallback;
  const key = raw.trim().toLowerCase();
  if (key in LIGHTING_PRESETS) return key as EnvironmentPreset;
  if (key === 'dark' || key === 'studio' || key === 'dark_studio') return 'studio_dark';
  if (key === 'light' || key === 'white' || key === 'light_studio') return 'studio_light';
  if (key === 'daylight' || key === 'day' || key === 'outdoor' || key === 'sunny') return 'daylight_world';
  if (key === 'sunset' || key === 'dusk' || key === 'golden_hour') return 'sunset_world';
  if (key === 'night' || key === 'midnight' || key === 'space') return 'night_world';
  return fallback;
}

export function sanitizeLightingConfig(
  raw: Partial<SceneLightingConfig> | null | undefined,
  env: unknown = 'studio_dark'
): SceneLightingConfig {
  const safeEnv = normalizeEnvironmentPreset(env);
  const base = LIGHTING_PRESETS[safeEnv] ?? LIGHTING_PRESETS.studio_dark;
  if (!raw || typeof raw !== 'object') return { ...base };
  const num = (v: unknown, fb: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
  const str = (v: unknown, fb: string) => (typeof v === 'string' && v.trim() ? v : fb);
  const bool = (v: unknown, fb: boolean) => (typeof v === 'boolean' ? v : fb);
  return {
    exposure: num(raw.exposure, base.exposure),
    envIntensity: num(raw.envIntensity, base.envIntensity),
    shadowsEnabled: bool(raw.shadowsEnabled, base.shadowsEnabled),
    keyColor: str(raw.keyColor, base.keyColor),
    keyIntensity: num(raw.keyIntensity, base.keyIntensity),
    sunElevation: num(raw.sunElevation, base.sunElevation),
    sunAzimuth: num(raw.sunAzimuth, base.sunAzimuth),
    hemiSkyColor: str(raw.hemiSkyColor, base.hemiSkyColor),
    hemiGroundColor: str(raw.hemiGroundColor, base.hemiGroundColor),
    hemiIntensity: num(raw.hemiIntensity, base.hemiIntensity),
    rimColor: str(raw.rimColor, base.rimColor),
    rimIntensity: num(raw.rimIntensity, base.rimIntensity),
    fogEnabled: bool(raw.fogEnabled, base.fogEnabled),
    fogColor: str(raw.fogColor, base.fogColor),
    fogDensity: num(raw.fogDensity, base.fogDensity),
  };
}

export type StudioMode = 'animate' | 'model_edit' | 'sculpt' | 'poly_draw';

export type EditSubMode = 'vertex' | 'edge' | 'face';

export type PolyDrawOutputMode = 'tube' | 'wall' | 'polygon' | 'lathe';

export type TransformMode = 'translate' | 'rotate' | 'scale';

export type TransformSpace = 'world' | 'local' | 'normal';

export type SculptBrushMode =
  | 'inflate'
  | 'carve'
  | 'flatten'
  | 'smooth'
  | 'grab'
  | 'crease'
  | 'pinch'
  | 'clay';

export type MeshOperationId =
  | 'subdivide'
  | 'subdivide_smooth'
  | 'subdivide_local'
  | 'loop_cut_x'
  | 'loop_cut_y'
  | 'loop_cut_z'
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
  assetPath?: string;
  startTime: number; // seconds on timeline
  duration: number; // decoded clip duration in seconds
  volume: number; // 0..1.5
  muted: boolean;
  autoDuck?: boolean; // when kind === 'bgm', automatically lower volume while voiceover plays
  duckLevel?: number; // 0.05..0.8 multiplier during voiceover (default 0.22)
  provider?: TtsProviderId | 'upload' | 'sfx_builtin' | 'sfx_bundled' | 'bgm_builtin' | 'online_sfx' | 'url_import';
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

export type BlenderWorkspaceId =
  | 'layout'
  | 'explainer'
  | 'modeling'
  | 'sculpting'
  | 'uv_editing'
  | 'texture_paint'
  | 'shading'
  | 'animation'
  | 'rendering'
  | 'compositing'
  | 'geometry_nodes'
  | 'scripting';

export interface CompositingConfig {
  enabled: boolean;
  bloom: number; // 0 .. 1
  exposure: number; // 0.5 .. 1.8
  contrast: number; // 0.6 .. 1.6
  saturation: number; // 0 .. 2.0
  temperature: number; // -1 .. 1 (cool .. warm)
  vignette: number; // 0 .. 1
  dofStrength: number; // 0 .. 1
}

export const DEFAULT_COMPOSITING_CONFIG: CompositingConfig = {
  enabled: false,
  bloom: 0.25,
  exposure: 1.0,
  contrast: 1.04,
  saturation: 1.05,
  temperature: 0,
  vignette: 0.2,
  dofStrength: 0,
};

export type TexturePaintToolMode = 'draw' | 'erase' | 'fill';

export interface TexturePaintBrushConfig {
  mode: TexturePaintToolMode;
  color: string;
  radius: number; // px on 512x512 canvas (4 .. 64)
  opacity: number; // 0.05 .. 1.0
  hardness: number; // 0.1 .. 1.0
  showUvOverlay: boolean;
}

export const DEFAULT_TEXTURE_PAINT_BRUSH: TexturePaintBrushConfig = {
  mode: 'draw',
  color: '#f59e0b',
  radius: 18,
  opacity: 0.9,
  hardness: 0.75,
  showUvOverlay: true,
};

export type GeometryNodeBaseShape =
  | 'cube'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'plane'
  | 'icosahedron'
  | 'torus_knot'
  | 'terrain'
  | 'gear'
  | 'helix'
  | 'crystal'
  | 'arch';

export type GeometryNodeNoiseType = 'trig' | 'fbm' | 'ridged' | 'voronoi';

export type GeometryNodeArrayMode = 'radial' | 'linear' | 'grid' | 'spiral' | 'phyllotaxis';

export interface GeometryNodesGraphConfig {
  baseShape: GeometryNodeBaseShape;
  shapeDetail?: number; // 0.25..2.0 resolution multiplier
  subdivideEnabled: boolean;
  subdivideLevel: 1 | 2;
  noiseEnabled: boolean;
  noiseType?: GeometryNodeNoiseType;
  noiseSeed?: number;
  noiseAmp: number;
  noiseFreq: number;
  twistEnabled: boolean;
  twistAngle: number; // degrees -360..360
  taperEnabled: boolean;
  taperAmount: number; // -0.8..1.2
  bendEnabled: boolean;
  bendAngle: number; // degrees -180..180
  bendAxis?: 'x' | 'z';
  waveEnabled?: boolean;
  waveAmp?: number;
  waveFreq?: number;
  waveAxis?: 'x' | 'z' | 'radial';
  spherifyEnabled?: boolean;
  spherifyAmount?: number; // -0.5..1.0
  radialArrayEnabled: boolean;
  arrayMode?: GeometryNodeArrayMode;
  radialCount: number; // 1..24
  radialRadius: number; // 0.2..6.0
  arraySpacing?: number;
  arrayGridCols?: number;
  arrayHeightStep?: number;
  arrayJitter?: number;
  arraySeed?: number;
  solidifyEnabled: boolean;
  solidifyThickness: number; // 0.02..0.35
  smoothEnabled: boolean;
  smoothIterations: number; // 1..4
  vertexGradientEnabled?: boolean;
  gradientColorLow?: string;
  gradientColorHigh?: string;
}

export const DEFAULT_GEOMETRY_NODES_CONFIG: GeometryNodesGraphConfig = {
  baseShape: 'cube',
  shapeDetail: 1,
  subdivideEnabled: true,
  subdivideLevel: 1,
  noiseEnabled: false,
  noiseType: 'trig',
  noiseSeed: 1337,
  noiseAmp: 0.14,
  noiseFreq: 2.2,
  twistEnabled: true,
  twistAngle: 90,
  taperEnabled: false,
  taperAmount: 0.35,
  bendEnabled: false,
  bendAngle: 45,
  bendAxis: 'z',
  waveEnabled: false,
  waveAmp: 0.16,
  waveFreq: 2.6,
  waveAxis: 'x',
  spherifyEnabled: false,
  spherifyAmount: 0.45,
  radialArrayEnabled: false,
  arrayMode: 'radial',
  radialCount: 6,
  radialRadius: 1.4,
  arraySpacing: 1.4,
  arrayGridCols: 3,
  arrayHeightStep: 0.28,
  arrayJitter: 0,
  arraySeed: 1337,
  solidifyEnabled: false,
  solidifyThickness: 0.08,
  smoothEnabled: false,
  smoothIterations: 1,
  vertexGradientEnabled: false,
  gradientColorLow: '#1e3a8a',
  gradientColorHigh: '#38bdf8',
};

export interface SculptDemoStrokeStep {
  mode: SculptBrushMode;
  point: Vec3Tuple;
  normal: Vec3Tuple;
  radius: number;
  strength: number;
  mirrorX?: boolean;
  repeat?: number;
  grabDelta?: Vec3Tuple;
  snapToSurface?: boolean;
}

export interface SculptDemoStageSpec {
  id: string;
  label: string;
  startTime: number;
  endTime: number;
  brushMode: SculptBrushMode;
  smoothAfter?: { factor: number; iterations?: number };
  strokes: SculptDemoStrokeStep[];
  materialTarget?: {
    color: string;
    roughness?: number;
    subsurface?: number;
    subsurfaceColor?: string;
    sheen?: number;
  };
}

export interface SculptTimelineDemoSpec {
  baseGeometry: 'head_clay_sphere';
  baseMaterial: {
    color: string;
    roughness: number;
    metalness: number;
    clearcoat?: number;
    subsurface?: number;
    subsurfaceColor?: string;
    sheen?: number;
  };
  stages: SculptDemoStageSpec[];
}

