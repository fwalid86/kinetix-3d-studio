import * as THREE from 'three';
import {
  AudioClip,
  Callout3DConfig,
  CameraViewMode,
  CharacterActionId,
  Counter3DConfig,
  EasingType,
  EnvironmentPreset,
  FlowArrow3DConfig,
  Keyframe,
  PieChart3DConfig,
  PieChart3DSlice,
  SceneEffectsConfig,
  SceneNodeMeta,
  ScreenPreviewId,
  StudioMaterialConfig,
  SubtitleCue,
  Vec3Tuple,
  normalizeEnvironmentPreset,
} from '../types/studio';
import {
  BUILTIN_ASSET_CATALOG,
  DEFAULT_MATERIAL_CONFIG,
  applyMaterialConfigToObject,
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
import { BuiltinSfxId, generateProceduralSfx } from './proceduralSfx';
import { AiRelativeRelation } from '../types/aiDirector';
import {
  computeObjectWorldBounds,
  placeObjectOnFloor,
  placeObjectRelativeTo,
  setObjectWorldPosition,
} from './spatialPlacement';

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
  color?: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  clearcoat?: number;
  opacity?: number;
  doubleSided?: boolean;
  wireframe?: boolean;
  visible?: boolean;
  locked?: boolean;
  parent?: string | ScriptNodeHandle | null;
  lookAtTarget?: string | ScriptNodeHandle | null;
  pivotOffset?: Vec3Tuple;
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
  callout?: Partial<Callout3DConfig>;
  counter?: Partial<Counter3DConfig>;
  flowArrow?: Partial<FlowArrow3DConfig>;
  pieChart?: Partial<PieChart3DConfig>;
}

export interface ScriptKeyframeOptions {
  position?: Vec3Tuple;
  rotation?: Vec3Tuple;
  scale?: Vec3Tuple;
  opacity?: number;
  emissiveIntensity?: number;
  color?: string;
  easing?: EasingType;
  visible?: boolean;
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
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
  placeNextTo: (
    target: string | ScriptNodeHandle,
    side?: AiRelativeRelation,
    gap?: number,
    align?: 'center' | 'min' | 'max' | 'floor'
  ) => ScriptNodeHandle;
  setRotation: (x: number, y: number, z: number) => ScriptNodeHandle;
  setScale: (x: number, y?: number, z?: number) => ScriptNodeHandle;
  setColor: (hex: string) => ScriptNodeHandle;
  setMaterial: (patch: Partial<StudioMaterialConfig>) => ScriptNodeHandle;
  setVisible: (visible: boolean) => ScriptNodeHandle;
  setLocked: (locked: boolean) => ScriptNodeHandle;
  setParent: (parent: string | ScriptNodeHandle | null, preserveWorld?: boolean) => ScriptNodeHandle;
  setLookAt: (target: string | ScriptNodeHandle | null) => ScriptNodeHandle;
  shiftPivot: (mode: 'top' | 'center' | 'bottom' | Vec3Tuple) => ScriptNodeHandle;
  setAction: (action: CharacterActionId, speed?: number) => ScriptNodeHandle;
  setCamera: (target: Vec3Tuple, fov?: number) => ScriptNodeHandle;
  keyframe: (time: number, opts?: ScriptKeyframeOptions) => ScriptNodeHandle;
  clearKeyframes: () => ScriptNodeHandle;
  remove: () => void;
}

export interface ScriptHostContext {
  initialNodes: SceneNodeMeta[];
  selectedIds: string[];
  isSoftwareGl: boolean;
  maxAniso: number;
  clearViewport: () => void;
  registerObject: (id: string, obj: THREE.Object3D) => void;
  removeObject: (id: string) => void;
  getObject: (id: string) => THREE.Object3D | undefined;
  setObjectParent: (
    childId: string,
    parentId: string | null,
    preserveWorld?: boolean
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
  setCameraViewMode: (mode: CameraViewMode) => void;
  setScreenPreview: (preview: ScreenPreviewId) => void;
  setEffectsConfig: (patch: Partial<SceneEffectsConfig>) => void;
  addAudioClip: (clip: AudioClip) => void;
  addSubtitle: (cue: SubtitleCue) => void;
  clearSubtitles: () => void;
  requestRender: () => void;
}

export interface ScriptExecutionResult {
  ok: boolean;
  durationMs: number;
  logs: ScriptLogEntry[];
  createdCount: number;
  removedCount: number;
  totalNodes: number;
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
];

export const SCRIPT_API_DOCS: Array<{ sig: string; desc: string }> = [
  { sig: 'kx.clear()', desc: 'Hapus semua objek di scene aktif' },
  { sig: "kx.add('box', { name, position, rotation, scale, color, ... })", desc: 'Tambah aset bawaan & kembalikan handle objek' },
  { sig: 'kx.addCustomMesh(THREE.BufferGeometry, opts?)', desc: 'Buat objek dari geometri Three.js prosedural' },
  { sig: 'kx.addCamera({ position, cameraTarget, cameraFov })', desc: 'Tambah Kamera Dinamis (director_camera)' },
  { sig: "kx.addLight('point_light', { position, lightColor, lightIntensity })", desc: 'Tambah lampu studio (point/spot/directional/area)' },
  { sig: 'kx.addCallout(title, subtitle?, opts?)', desc: 'Tambah Label Callout 3D billboard' },
  { sig: 'kx.addCounter(label, start, end, opts?)', desc: 'Tambah Counter Angka Animasi' },
  { sig: 'kx.addFlowArrow({ length, color, style, speed, label })', desc: 'Tambah Panah Alur Animasi (chevron/dots/dashed)' },
  { sig: 'kx.addPieChart(title, slices?, opts?)', desc: 'Tambah Diagram Lingkar Animasi (Pie/Donut + sorot tiap bagian)' },
  { sig: 'kx.setSubtitles([{ startTime, endTime, text }])', desc: 'Ganti seluruh daftar subtitle sekaligus' },
  { sig: 'kx.group(name, [obj1, obj2, ...])', desc: 'Kelompokkan objek dalam 1 grup hierarki' },
  { sig: 'obj.setPosition(x,y,z) / setWorldPosition(x,y,z) / setRotation / setScale', desc: 'Ubah transform lokal atau dunia secara fluent (chaining)' },
  { sig: 'obj.placeOnFloor(y?) / obj.placeOnTopOf(target, gap?) / obj.placeNextTo(target, side?, gap?)', desc: 'Tempelkan posisi objek presisi berdasar bounding box 3D' },
  { sig: 'obj.getWorldBounds() / obj.getWorldPosition()', desc: 'Baca koordinat dunia & ukuran Box3 aktual objek' },
  { sig: 'obj.setLookAt(targetOrNull) / obj.shiftPivot("top" | "center" | "bottom")', desc: 'Arahkan (+Z) menatap target & pindah engsel/pivot' },
  { sig: 'obj.keyframe(time, { position, rotation, scale, color, opacity, emissiveIntensity, easing })', desc: 'Sisipkan keyframe transform & material' },
  { sig: 'kx.get(idOrName) / kx.list() / kx.selected()', desc: 'Cari dan baca objek yang sudah ada di scene' },
  { sig: 'kx.remove(idOrName) / kx.removeAll(name)', desc: 'Hapus satu atau banyak objek (beserta isi grupnya)' },
  { sig: "kx.setEnvironment('studio_dark' | 'daylight_world' | 'night_world')", desc: 'Ubah lingkungan & pencahayaan' },
  { sig: "kx.setPreview('social_9_16' | 'desktop_16_9' | 'full')", desc: 'Ubah rasio layar preview' },
  { sig: "kx.addSfx('whoosh'|'pop'|'ding'|'tick'|'impact'|'swoosh', t, vol)", desc: 'Sisipkan SFX prosedural di timeline' },
  { sig: 'kx.setDuration(s) / kx.setTime(s) / kx.play() / kx.pause()', desc: 'Kontrol timeline & pemutaran' },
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
  }));
  let workingSelected: string[] = [...host.selectedIds];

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
    const kf: Keyframe = {
      id: makeId('kf'),
      time: t,
      position: opts.position ? toVec3(opts.position, node.position) : ([...node.position] as Vec3Tuple),
      rotation: opts.rotation ? toVec3(opts.rotation, node.rotation) : ([...node.rotation] as Vec3Tuple),
      scale: opts.scale ? toVec3(opts.scale, node.scale) : ([...node.scale] as Vec3Tuple),
      opacity: typeof opts.opacity === 'number' ? Math.max(0, Math.min(1, opts.opacity)) : undefined,
      emissiveIntensity:
        typeof opts.emissiveIntensity === 'number' ? Math.max(0, opts.emissiveIntensity) : undefined,
      color: typeof opts.color === 'string' ? opts.color : undefined,
      easing: opts.easing ?? 'easeInOut',
      visible: opts.visible,
      cameraTarget: opts.cameraTarget
        ? toVec3(opts.cameraTarget, node.cameraTarget ?? [0, 0.9, 0])
        : node.kind === 'camera' && node.cameraTarget
        ? ([...node.cameraTarget] as Vec3Tuple)
        : undefined,
      cameraFov:
        typeof opts.cameraFov === 'number'
          ? opts.cameraFov
          : node.kind === 'camera'
          ? node.cameraFov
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
          ? { ...n, lookAtTargetId: undefined }
          : n
      );
    workingSelected = workingSelected.filter((sid) => !toRemove.has(sid));
  };

  const applyPositionWithKeyframeShift = (id: string, nextLocalPos: Vec3Tuple) => {
    const node = workingNodes.find((n) => n.id === id);
    if (!node) return;
    const dx = nextLocalPos[0] - node.position[0];
    const dy = nextLocalPos[1] - node.position[1];
    const dz = nextLocalPos[2] - node.position[2];
    node.position = nextLocalPos;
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
        const pos = toVec3([x, y, z], node?.position ?? [0, 0, 0]);
        if (obj) {
          obj.position.set(pos[0], pos[1], pos[2]);
          obj.updateMatrixWorld(true);
        }
        applyPositionWithKeyframeShift(id, pos);
        return handle;
      },
      setWorldPosition(x, y, z) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        const wp = toVec3([x, y, z], node?.position ?? [0, 0, 0]);
        if (obj) {
          const nextLocal = setObjectWorldPosition(obj, wp);
          applyPositionWithKeyframeShift(id, nextLocal);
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
        obj.updateMatrixWorld(true);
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
        const nextLocal = placeObjectOnFloor(obj, Number(floorY) || 0);
        applyPositionWithKeyframeShift(id, nextLocal);
        return handle;
      },
      placeOnTopOf(target, gap = 0, offset = [0, 0, 0]) {
        const obj = host.getObject(id);
        const rawTid = resolveId(target);
        const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
        const tgtObj = tid ? host.getObject(tid) : undefined;
        if (!obj || !tgtObj || tid === id) return handle;
        const nextLocal = placeObjectRelativeTo(obj, tgtObj, {
          relation: 'on_top',
          gap,
          offset: toVec3(offset, [0, 0, 0]),
          align: 'center',
        });
        applyPositionWithKeyframeShift(id, nextLocal);
        return handle;
      },
      placeNextTo(target, side = 'right', gap = 0.25, align = 'floor') {
        const obj = host.getObject(id);
        const rawTid = resolveId(target);
        const tid = rawTid ? (findNode(rawTid)?.id ?? rawTid) : null;
        const tgtObj = tid ? host.getObject(tid) : undefined;
        if (!obj || !tgtObj || tid === id) return handle;
        const nextLocal = placeObjectRelativeTo(obj, tgtObj, {
          relation: side,
          gap,
          align,
        });
        applyPositionWithKeyframeShift(id, nextLocal);
        return handle;
      },
      setRotation(x, y, z) {
        const node = workingNodes.find((n) => n.id === id);
        const obj = host.getObject(id);
        const rot = toVec3([x, y, z], node?.rotation ?? [0, 0, 0]);
        if (node) node.rotation = rot;
        if (obj) {
          obj.rotation.set(rot[0], rot[1], rot[2]);
          obj.updateMatrixWorld(true);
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
          obj.updateMatrixWorld(true);
        }
        return handle;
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
      setParent(parent, preserveWorld = true) {
        const raw = resolveId(parent);
        const pid = raw ? (findNode(raw)?.id ?? raw) : null;
        const node = workingNodes.find((n) => n.id === id);
        if (!node || pid === id) return handle;
        const tf = host.setObjectParent(id, pid, preserveWorld);
        node.parentId = pid ?? undefined;
        if (tf) {
          node.position = tf.position;
          node.rotation = tf.rotation;
          node.scale = tf.scale;
        }
        return handle;
      },
      setLookAt(target) {
        const raw = resolveId(target);
        const tid = raw ? (findNode(raw)?.id ?? raw) : null;
        const node = workingNodes.find((n) => n.id === id);
        if (!node || tid === id) return handle;
        node.lookAtTargetId = tid ?? undefined;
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
              : localB.center;
          obj.updateMatrixWorld(true);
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
        return handle;
      },
      setAction(action, speed) {
        const node = workingNodes.find((n) => n.id === id);
        if (node) {
          node.characterAction = action;
          if (typeof speed === 'number') node.characterSpeed = speed;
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
      clearKeyframes() {
        const node = workingNodes.find((n) => n.id === id);
        if (node) node.keyframes = [];
        return handle;
      },
      remove() {
        removeById(id);
      },
    };
    return handle;
  };

  const addAsset = (assetKey: string, opts: ScriptAddOptions = {}): ScriptNodeHandle => {
    if (workingNodes.length >= MAX_SCRIPT_OBJECTS) {
      throw new Error(`Batas maksimum ${MAX_SCRIPT_OBJECTS} objek per scene tercapai.`);
    }
    const cat = BUILTIN_ASSET_CATALOG.find((c) => c.key === assetKey);
    const built = buildBuiltinObject(assetKey, host.isSoftwareGl, host.maxAniso);
    const id = makeId('scr');
    const kind: SceneNodeMeta['kind'] = cat?.category ?? 'primitive';
    const pos = toVec3(opts.localPosition ?? opts.position ?? opts.worldPosition, [0, 0, 0]);
    const rot = toVec3(opts.rotation, [0, 0, 0]);
    const scale = toVec3(opts.scale, [1, 1, 1]);

    built.object.position.set(pos[0], pos[1], pos[2]);
    built.object.rotation.set(rot[0], rot[1], rot[2]);
    built.object.scale.set(scale[0], scale[1], scale[2]);
    built.object.visible = opts.visible ?? true;

    const mat: StudioMaterialConfig = {
      ...built.defaultMat,
      ...(opts.color !== undefined ? { color: opts.color } : {}),
      ...(opts.roughness !== undefined ? { roughness: opts.roughness } : {}),
      ...(opts.metalness !== undefined ? { metalness: opts.metalness } : {}),
      ...(opts.emissive !== undefined ? { emissive: opts.emissive } : {}),
      ...(opts.emissiveIntensity !== undefined ? { emissiveIntensity: opts.emissiveIntensity } : {}),
      ...(opts.clearcoat !== undefined ? { clearcoat: opts.clearcoat } : {}),
      ...(opts.opacity !== undefined ? { opacity: opts.opacity } : {}),
      ...(opts.doubleSided !== undefined ? { doubleSided: opts.doubleSided } : {}),
      ...(opts.wireframe !== undefined ? { wireframe: opts.wireframe } : {}),
    };

    const hasMatOverride =
      opts.color !== undefined ||
      opts.roughness !== undefined ||
      opts.metalness !== undefined ||
      opts.emissive !== undefined ||
      opts.emissiveIntensity !== undefined ||
      opts.clearcoat !== undefined ||
      opts.opacity !== undefined ||
      opts.doubleSided !== undefined ||
      opts.wireframe !== undefined;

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
      customCallout,
      customCounter,
      customFlowArrow,
      customPieChart,
    };

    if (opts.pivotOffset) {
      const pv = toVec3(opts.pivotOffset, [0, 0, 0]);
      applyPivotDeltaToObject(built.object, pv);
      node.pivotOffset = pv;
    }

    if (kind === 'light') host.syncLightProps(built.object, node);
    host.registerObject(id, built.object);
    workingNodes.push(node);
    createdCount += 1;

    if (opts.parent) {
      const rawPid = resolveId(opts.parent);
      const pid = rawPid ? (findNode(rawPid)?.id ?? rawPid) : null;
      if (pid && pid !== id) {
        const useWorldPos = Boolean(opts.worldPosition && !opts.localPosition);
        if (useWorldPos && opts.worldPosition) {
          const wp = toVec3(opts.worldPosition, pos);
          built.object.position.set(wp[0], wp[1], wp[2]);
        }
        const tf = host.setObjectParent(id, pid, useWorldPos);
        node.parentId = pid;
        if (tf) {
          node.position = tf.position;
          node.rotation = tf.rotation;
          node.scale = tf.scale;
        }
      }
    }

    if (opts.placeOnFloor || opts.groundToFloor) {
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

  const addCustomMesh = (
    geometry: THREE.BufferGeometry,
    opts: ScriptAddOptions = {}
  ): ScriptNodeHandle => {
    if (workingNodes.length >= MAX_SCRIPT_OBJECTS) {
      throw new Error(`Batas maksimum ${MAX_SCRIPT_OBJECTS} objek per scene tercapai.`);
    }
    if (!geometry || !(geometry instanceof THREE.BufferGeometry)) {
      throw new Error('addCustomMesh membutuhkan THREE.BufferGeometry yang valid.');
    }
    if (!geometry.attributes.normal) {
      geometry.computeVertexNormals();
    }
    geometry.computeBoundingBox();
    if (opts.groundToFloor && geometry.boundingBox) {
      geometry.translate(0, -geometry.boundingBox.min.y, 0);
      geometry.computeBoundingBox();
    }
    geometry.computeBoundingSphere();

    const matCfg: StudioMaterialConfig = {
      ...DEFAULT_MATERIAL_CONFIG,
      color: opts.color ?? '#38bdf8',
      roughness: opts.roughness ?? 0.35,
      metalness: opts.metalness ?? 0.2,
      emissive: opts.emissive ?? '#000000',
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      clearcoat: opts.clearcoat ?? 0,
      opacity: opts.opacity ?? 1,
      doubleSided: opts.doubleSided ?? false,
      wireframe: opts.wireframe ?? false,
    };

    const threeMat = new THREE.MeshPhysicalMaterial({
      color: matCfg.color,
      roughness: matCfg.roughness,
      metalness: matCfg.metalness,
      clearcoat: matCfg.clearcoat,
      wireframe: matCfg.wireframe,
      transparent: matCfg.opacity < 0.99,
      opacity: matCfg.opacity,
      side: matCfg.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(geometry, threeMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const pos = toVec3(opts.localPosition ?? opts.position ?? opts.worldPosition, [0, 0, 0]);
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
        const useWorldPos = Boolean(opts.worldPosition && !opts.localPosition);
        if (useWorldPos && opts.worldPosition) {
          const wp = toVec3(opts.worldPosition, pos);
          mesh.position.set(wp[0], wp[1], wp[2]);
        }
        const tf = host.setObjectParent(id, pid, useWorldPos);
        node.parentId = pid;
        if (tf) {
          node.position = tf.position;
          node.rotation = tf.rotation;
          node.scale = tf.scale;
        }
      }
    }
    if (opts.placeOnFloor) {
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
    items: Array<string | ScriptNodeHandle> = []
  ): ScriptNodeHandle => {
    const groupId = makeId('grp');
    const grpObj = new THREE.Group();
    grpObj.name = name || 'Grup Script';

    const childIds = items
      .map((it) => resolveId(it))
      .filter((cid): cid is string => Boolean(cid) && workingNodes.some((n) => n.id === cid));

    // Place group pivot at centroid of children (matching Ctrl+G behavior)
    const center = new THREE.Vector3();
    if (childIds.length > 0) {
      let count = 0;
      const tmp = new THREE.Vector3();
      for (const cid of childIds) {
        const o = host.getObject(cid);
        if (o) {
          o.updateWorldMatrix(true, false);
          o.getWorldPosition(tmp);
          center.add(tmp);
          count += 1;
        }
      }
      if (count > 0) center.divideScalar(count);
    }

    grpObj.position.copy(center);
    host.registerObject(groupId, grpObj);

    const grpNode: SceneNodeMeta = {
      id: groupId,
      name: name || 'Grup Script',
      kind: 'group',
      assetKey: 'group',
      visible: true,
      locked: false,
      position: [center.x, center.y, center.z],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      material: { ...DEFAULT_MATERIAL_CONFIG },
      keyframes: [],
    };
    workingNodes.push(grpNode);
    createdCount += 1;

    for (const cid of childIds) {
      const tf = host.setObjectParent(cid, groupId, true);
      const ch = workingNodes.find((n) => n.id === cid);
      if (ch) {
        ch.parentId = groupId;
        if (tf) {
          ch.position = tf.position;
          ch.rotation = tf.rotation;
          ch.scale = tf.scale;
        }
      }
    }

    workingSelected = [groupId];
    return makeHandle(groupId);
  };

  const kx = {
    clear() {
      removedCount += workingNodes.length;
      host.clearViewport();
      workingNodes = [];
      workingSelected = [];
    },
    add: addAsset,
    addCustomMesh,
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
    group: createGroup,
    get(idOrName: string): ScriptNodeHandle | null {
      const found = findNode(idOrName);
      return found ? makeHandle(found.id) : null;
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
      host.setDuration(Math.max(1, Math.min(180, Number(sec) || 6)));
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
    setEnvironment(preset: EnvironmentPreset) {
      host.setEnvironment(normalizeEnvironmentPreset(preset));
    },
    setCameraMode(mode: CameraViewMode) {
      host.setCameraViewMode(mode);
    },
    setPreview(preview: ScreenPreviewId) {
      host.setScreenPreview(preview);
    },
    setEffects(patch: Partial<SceneEffectsConfig>) {
      host.setEffectsConfig(patch);
    },
    addSfx(sfxId: BuiltinSfxId, startTime = 0, volume = 0.85) {
      const sfx = generateProceduralSfx(sfxId);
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

    host.commitNodes(workingNodes, workingSelected);
    host.requestRender();

    const durationMs = Math.max(0.1, Number((performance.now() - startPerf).toFixed(1)));
    pushLog('success', [
      `Selesai dalam ${durationMs} ms (+${createdCount} dibuat, -${removedCount} dihapus, total ${workingNodes.length} objek).`,
    ]);

    return {
      ok: true,
      durationMs,
      logs,
      createdCount,
      removedCount,
      totalNodes: workingNodes.length,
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
