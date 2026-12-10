export type FarmerMotionPhase =
  | 'persiapan'
  | 'angkat'
  | 'hantam'
  | 'tarik'
  | 'istirahat';

export interface FarmerKeyframePoint {
  time: number;
  value: number;
  easing: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
}

export interface ClodTrajectoryPoint {
  time: number;
  x: number;
  y: number;
  z: number;
  rot: number;
  visible: boolean;
  easing: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
}

export interface FarmerKinematicState {
  time: number;
  torsoRx: number;
  torsoRy: number;
  headRx: number;
  headRy: number;
  shoulderRx: number;
  elbowRx: number;
  leftShoulderRx: number;
  leftElbowRx: number;
  hoeWorldAngleRad: number;
  moundScaleX: number;
  moundScaleY: number;
  clod1: { x: number; y: number; rot: number; visible: boolean };
  clod2: { x: number; y: number; rot: number; visible: boolean };
  riceSwayRad: number;
  waterFlowPulse: number;
  phase: FarmerMotionPhase;
  phaseLabel: string;
  phaseDescription: string;
  cycleNumber: 0 | 1 | 2 | 3;
  activeSfx: { kind: 'whoosh' | 'impact' | 'ding'; label: string } | null;
  activeSubtitle: string | null;
}

export interface FarmerSimulationParams {
  bendScale?: number; // 0.7..1.3 (default 1.0)
  swingScale?: number; // 0.7..1.3 (default 1.0)
}

export interface TutorialPhaseMarker {
  time: number;
  label: string;
  shortLabel: string;
  phase: FarmerMotionPhase;
}

export interface TutorialStepSpec {
  id: string;
  stepNumber: number;
  title: string;
  workspaceLabel: string;
  durationHint: string;
  previewTime: number;
  showRigByDefault: boolean;
  summary: string;
  instructions: string[];
  keySpecs: Array<{ item: string; property: string; value: string }>;
  scriptSnippet: string;
  tip: string;
}

export interface TutorialQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const TUTORIAL_ROUTE_PATH = '/tutorial-petani-sawah';
export const TUTORIAL_DURATION_SEC = 10;

export const TUTORIAL_PHASE_MARKERS: TutorialPhaseMarker[] = [
  { time: 0.0, label: 'Siap Mencangkul', shortLabel: 'Siap', phase: 'persiapan' },
  { time: 0.95, label: 'Angkat Cangkul (1)', shortLabel: 'Angkat 1', phase: 'angkat' },
  { time: 1.48, label: 'Hantam Lumpur (1)', shortLabel: 'Hantam 1', phase: 'hantam' },
  { time: 3.98, label: 'Hantam Lumpur (2)', shortLabel: 'Hantam 2', phase: 'hantam' },
  { time: 6.48, label: 'Hantam Lumpur (3)', shortLabel: 'Hantam 3', phase: 'hantam' },
  { time: 8.1, label: 'Istirahat Senja', shortLabel: 'Istirahat', phase: 'istirahat' },
];

const TORSO_RX_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: 0.18, easing: 'easeInOut' },
  { time: 0.95, value: -0.14, easing: 'easeInOut' },
  { time: 1.48, value: 0.56, easing: 'easeIn' },
  { time: 1.88, value: 0.46, easing: 'easeOut' },
  { time: 2.5, value: 0.16, easing: 'easeInOut' },
  { time: 3.45, value: -0.15, easing: 'easeInOut' },
  { time: 3.98, value: 0.58, easing: 'easeIn' },
  { time: 4.38, value: 0.46, easing: 'easeOut' },
  { time: 5.0, value: 0.16, easing: 'easeInOut' },
  { time: 5.95, value: -0.14, easing: 'easeInOut' },
  { time: 6.48, value: 0.56, easing: 'easeIn' },
  { time: 6.88, value: 0.44, easing: 'easeOut' },
  { time: 8.0, value: 0.02, easing: 'easeInOut' },
  { time: 9.2, value: 0.05, easing: 'easeInOut' },
  { time: 10.0, value: 0.18, easing: 'easeInOut' },
];

const TORSO_RY_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: 0, easing: 'easeInOut' },
  { time: 0.95, value: 0.05, easing: 'easeInOut' },
  { time: 1.48, value: -0.04, easing: 'easeIn' },
  { time: 2.5, value: 0, easing: 'easeInOut' },
  { time: 3.45, value: 0.06, easing: 'easeInOut' },
  { time: 3.98, value: -0.05, easing: 'easeIn' },
  { time: 5.0, value: 0, easing: 'easeInOut' },
  { time: 5.95, value: 0.05, easing: 'easeInOut' },
  { time: 6.48, value: -0.04, easing: 'easeIn' },
  { time: 8.0, value: -0.1, easing: 'easeInOut' },
  { time: 9.2, value: 0.06, easing: 'easeInOut' },
  { time: 10.0, value: 0, easing: 'easeInOut' },
];

const HEAD_RX_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: 0.06, easing: 'easeInOut' },
  { time: 0.95, value: 0.22, easing: 'easeInOut' },
  { time: 1.48, value: -0.08, easing: 'easeInOut' },
  { time: 3.45, value: 0.22, easing: 'easeInOut' },
  { time: 3.98, value: -0.08, easing: 'easeInOut' },
  { time: 5.95, value: 0.22, easing: 'easeInOut' },
  { time: 6.48, value: -0.08, easing: 'easeInOut' },
  { time: 8.1, value: -0.04, easing: 'easeInOut' },
  { time: 9.2, value: -0.02, easing: 'easeInOut' },
  { time: 10.0, value: 0.06, easing: 'easeInOut' },
];

const HEAD_RY_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: 0, easing: 'easeInOut' },
  { time: 6.48, value: 0, easing: 'easeInOut' },
  { time: 8.1, value: 0.25, easing: 'easeInOut' },
  { time: 9.2, value: -0.18, easing: 'easeInOut' },
  { time: 10.0, value: 0, easing: 'easeInOut' },
];

const SHOULDER_R_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: -0.72, easing: 'easeInOut' },
  { time: 0.95, value: -2.22, easing: 'easeInOut' },
  { time: 1.48, value: -1.14, easing: 'easeIn' },
  { time: 1.88, value: -0.88, easing: 'easeOut' },
  { time: 2.5, value: -0.72, easing: 'easeInOut' },
  { time: 3.45, value: -2.26, easing: 'easeInOut' },
  { time: 3.98, value: -1.16, easing: 'easeIn' },
  { time: 4.38, value: -0.88, easing: 'easeOut' },
  { time: 5.0, value: -0.72, easing: 'easeInOut' },
  { time: 5.95, value: -2.22, easing: 'easeInOut' },
  { time: 6.48, value: -1.14, easing: 'easeIn' },
  { time: 6.88, value: -0.85, easing: 'easeOut' },
  { time: 8.1, value: -0.38, easing: 'easeInOut' },
  { time: 10.0, value: -0.72, easing: 'easeInOut' },
];

const ELBOW_R_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: -0.52, easing: 'easeInOut' },
  { time: 0.95, value: -0.66, easing: 'easeInOut' },
  { time: 1.48, value: -0.34, easing: 'easeIn' },
  { time: 1.88, value: -0.46, easing: 'easeOut' },
  { time: 2.5, value: -0.52, easing: 'easeInOut' },
  { time: 3.45, value: -0.68, easing: 'easeInOut' },
  { time: 3.98, value: -0.34, easing: 'easeIn' },
  { time: 4.38, value: -0.46, easing: 'easeOut' },
  { time: 5.0, value: -0.52, easing: 'easeInOut' },
  { time: 5.95, value: -0.66, easing: 'easeInOut' },
  { time: 6.48, value: -0.34, easing: 'easeIn' },
  { time: 6.88, value: -0.46, easing: 'easeOut' },
  { time: 8.1, value: -0.65, easing: 'easeInOut' },
  { time: 10.0, value: -0.52, easing: 'easeInOut' },
];

const SHOULDER_L_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: -0.62, easing: 'easeInOut' },
  { time: 0.95, value: -2.05, easing: 'easeInOut' },
  { time: 1.48, value: -1.05, easing: 'easeIn' },
  { time: 1.88, value: -0.8, easing: 'easeOut' },
  { time: 2.5, value: -0.62, easing: 'easeInOut' },
  { time: 3.45, value: -2.08, easing: 'easeInOut' },
  { time: 3.98, value: -1.06, easing: 'easeIn' },
  { time: 4.38, value: -0.8, easing: 'easeOut' },
  { time: 5.0, value: -0.62, easing: 'easeInOut' },
  { time: 5.95, value: -2.05, easing: 'easeInOut' },
  { time: 6.48, value: -1.05, easing: 'easeIn' },
  { time: 6.88, value: -0.78, easing: 'easeOut' },
  { time: 8.1, value: -0.12, easing: 'easeInOut' },
  { time: 10.0, value: -0.62, easing: 'easeInOut' },
];

const ELBOW_L_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: -0.55, easing: 'easeInOut' },
  { time: 0.95, value: -0.72, easing: 'easeInOut' },
  { time: 1.48, value: -0.36, easing: 'easeIn' },
  { time: 1.88, value: -0.48, easing: 'easeOut' },
  { time: 2.5, value: -0.55, easing: 'easeInOut' },
  { time: 3.45, value: -0.74, easing: 'easeInOut' },
  { time: 3.98, value: -0.36, easing: 'easeIn' },
  { time: 4.38, value: -0.48, easing: 'easeOut' },
  { time: 5.0, value: -0.55, easing: 'easeInOut' },
  { time: 5.95, value: -0.72, easing: 'easeInOut' },
  { time: 6.48, value: -0.36, easing: 'easeIn' },
  { time: 6.88, value: -0.48, easing: 'easeOut' },
  { time: 8.1, value: -0.45, easing: 'easeInOut' },
  { time: 10.0, value: -0.55, easing: 'easeInOut' },
];

const MOUND_SCALE_X_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: 0.52, easing: 'easeOut' },
  { time: 1.48, value: 0.52, easing: 'easeOut' },
  { time: 1.62, value: 0.62, easing: 'easeOut' },
  { time: 3.98, value: 0.6, easing: 'easeOut' },
  { time: 4.12, value: 0.68, easing: 'easeOut' },
  { time: 6.48, value: 0.66, easing: 'easeOut' },
  { time: 6.62, value: 0.74, easing: 'easeOut' },
  { time: 10.0, value: 0.74, easing: 'easeOut' },
];

const MOUND_SCALE_Y_KEYS: FarmerKeyframePoint[] = [
  { time: 0, value: 0.13, easing: 'easeOut' },
  { time: 1.48, value: 0.13, easing: 'easeOut' },
  { time: 1.62, value: 0.16, easing: 'easeOut' },
  { time: 3.98, value: 0.16, easing: 'easeOut' },
  { time: 4.12, value: 0.19, easing: 'easeOut' },
  { time: 6.48, value: 0.19, easing: 'easeOut' },
  { time: 6.62, value: 0.22, easing: 'easeOut' },
  { time: 10.0, value: 0.22, easing: 'easeOut' },
];

const CLOD_1_KEYS: ClodTrajectoryPoint[] = [
  { time: 0, x: 0.02, y: 0.16, z: 1.24, rot: 0, visible: false, easing: 'linear' },
  { time: 1.47, x: 0.02, y: 0.16, z: 1.24, rot: 0, visible: false, easing: 'linear' },
  { time: 1.48, x: 0.02, y: 0.16, z: 1.24, rot: 0, visible: true, easing: 'easeOut' },
  { time: 1.72, x: 0.24, y: 0.56, z: 1.46, rot: 1.4, visible: true, easing: 'easeInOut' },
  { time: 2.02, x: 0.42, y: 0.11, z: 1.62, rot: 2.8, visible: true, easing: 'easeIn' },
  { time: 2.08, x: 0.42, y: 0.11, z: 1.62, rot: 2.8, visible: false, easing: 'linear' },
  { time: 3.97, x: 0.02, y: 0.16, z: 1.24, rot: 0, visible: false, easing: 'linear' },
  { time: 3.98, x: 0.02, y: 0.16, z: 1.24, rot: 0, visible: true, easing: 'easeOut' },
  { time: 4.22, x: 0.28, y: 0.62, z: 1.42, rot: 1.5, visible: true, easing: 'easeInOut' },
  { time: 4.52, x: 0.48, y: 0.11, z: 1.56, rot: 3.1, visible: true, easing: 'easeIn' },
  { time: 4.58, x: 0.48, y: 0.11, z: 1.56, rot: 3.1, visible: false, easing: 'linear' },
  { time: 6.47, x: 0.02, y: 0.16, z: 1.24, rot: 0, visible: false, easing: 'linear' },
  { time: 6.48, x: 0.02, y: 0.16, z: 1.24, rot: 0, visible: true, easing: 'easeOut' },
  { time: 6.72, x: 0.22, y: 0.58, z: 1.48, rot: 1.8, visible: true, easing: 'easeInOut' },
  { time: 7.02, x: 0.39, y: 0.11, z: 1.68, rot: 3.2, visible: true, easing: 'easeIn' },
  { time: 7.08, x: 0.39, y: 0.11, z: 1.68, rot: 3.2, visible: false, easing: 'linear' },
];

const CLOD_2_KEYS: ClodTrajectoryPoint[] = [
  { time: 0, x: -0.08, y: 0.16, z: 1.22, rot: 0, visible: false, easing: 'linear' },
  { time: 1.48, x: -0.08, y: 0.16, z: 1.22, rot: 0, visible: false, easing: 'linear' },
  { time: 1.49, x: -0.08, y: 0.16, z: 1.22, rot: 0, visible: true, easing: 'easeOut' },
  { time: 1.74, x: -0.32, y: 0.48, z: 1.38, rot: -1.2, visible: true, easing: 'easeInOut' },
  { time: 2.04, x: -0.52, y: 0.11, z: 1.52, rot: -2.4, visible: true, easing: 'easeIn' },
  { time: 2.1, x: -0.52, y: 0.11, z: 1.52, rot: -2.4, visible: false, easing: 'linear' },
  { time: 3.98, x: -0.08, y: 0.16, z: 1.22, rot: 0, visible: false, easing: 'linear' },
  { time: 3.99, x: -0.08, y: 0.16, z: 1.22, rot: 0, visible: true, easing: 'easeOut' },
  { time: 4.24, x: -0.36, y: 0.54, z: 1.44, rot: -1.5, visible: true, easing: 'easeInOut' },
  { time: 4.54, x: -0.56, y: 0.11, z: 1.6, rot: -2.8, visible: true, easing: 'easeIn' },
  { time: 4.6, x: -0.56, y: 0.11, z: 1.6, rot: -2.8, visible: false, easing: 'linear' },
  { time: 6.48, x: -0.08, y: 0.16, z: 1.22, rot: 0, visible: false, easing: 'linear' },
  { time: 6.49, x: -0.08, y: 0.16, z: 1.22, rot: 0, visible: true, easing: 'easeOut' },
  { time: 6.74, x: -0.3, y: 0.5, z: 1.36, rot: -1.3, visible: true, easing: 'easeInOut' },
  { time: 7.04, x: -0.48, y: 0.11, z: 1.54, rot: -2.6, visible: true, easing: 'easeIn' },
  { time: 7.1, x: -0.48, y: 0.11, z: 1.54, rot: -2.6, visible: false, easing: 'linear' },
];

const SFX_CUES: Array<{ time: number; kind: 'whoosh' | 'impact' | 'ding'; label: string }> = [
  { time: 1.15, kind: 'whoosh', label: 'SFX: Ayunan Cangkul 1' },
  { time: 1.48, kind: 'impact', label: 'SFX: Hantam Lumpur 1' },
  { time: 3.65, kind: 'whoosh', label: 'SFX: Ayunan Cangkul 2' },
  { time: 3.98, kind: 'impact', label: 'SFX: Hantam Lumpur 2' },
  { time: 6.15, kind: 'whoosh', label: 'SFX: Ayunan Cangkul 3' },
  { time: 6.48, kind: 'impact', label: 'SFX: Hantam Lumpur 3' },
  { time: 8.1, kind: 'ding', label: 'SFX: Istirahat Senja' },
];

const SUBTITLE_CUES: Array<{ startTime: number; endTime: number; text: string }> = [
  {
    startTime: 0.2,
    endTime: 3.2,
    text: 'Menjelang senja di sawah, petani mengolah petak lumpur dengan cangkul tradisional.',
  },
  {
    startTime: 3.4,
    endTime: 6.8,
    text: 'Setiap ayunan membalik tanah subur agar gembur dan siap ditanami bibit padi.',
  },
  {
    startTime: 7.1,
    endTime: 9.8,
    text: 'Air irigasi mengalir jernih menyapa sawah yang mulai tertata rapi.',
  },
];

export function applyEasing(t: number, easing: FarmerKeyframePoint['easing']): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'easeIn':
      return x * x * x;
    case 'easeOut':
      return 1 - Math.pow(1 - x, 3);
    case 'easeInOut':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'linear':
    default:
      return x;
  }
}

export function sampleScalarKeys(keys: FarmerKeyframePoint[], time: number): number {
  if (keys.length === 0) return 0;
  if (time <= keys[0].time) return keys[0].value;
  if (time >= keys[keys.length - 1].time) return keys[keys.length - 1].value;

  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time;
      if (span <= 1e-6) return b.value;
      const rawT = (time - a.time) / span;
      const easedT = applyEasing(rawT, b.easing);
      return a.value + (b.value - a.value) * easedT;
    }
  }
  return keys[keys.length - 1].value;
}

function sampleClodKeys(
  keys: ClodTrajectoryPoint[],
  time: number
): { x: number; y: number; rot: number; visible: boolean } {
  if (keys.length === 0) return { x: 0, y: 0, rot: 0, visible: false };
  if (time <= keys[0].time) {
    return { x: keys[0].x, y: keys[0].y, rot: keys[0].rot, visible: keys[0].visible };
  }
  const last = keys[keys.length - 1];
  if (time >= last.time) {
    return { x: last.x, y: last.y, rot: last.rot, visible: last.visible };
  }

  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (time >= a.time && time <= b.time) {
      if (!a.visible || !b.visible) {
        return { x: a.x, y: a.y, rot: a.rot, visible: false };
      }
      const span = b.time - a.time;
      const rawT = span <= 1e-6 ? 1 : (time - a.time) / span;
      const alpha = applyEasing(rawT, b.easing);
      return {
        x: a.x + (b.x - a.x) * alpha,
        y: a.y + (b.y - a.y) * alpha,
        rot: a.rot + (b.rot - a.rot) * alpha,
        visible: true,
      };
    }
  }
  return { x: last.x, y: last.y, rot: last.rot, visible: false };
}

export function classifyFarmerPhase(time: number): {
  phase: FarmerMotionPhase;
  phaseLabel: string;
  phaseDescription: string;
  cycleNumber: 0 | 1 | 2 | 3;
} {
  const t = Math.max(0, Math.min(TUTORIAL_DURATION_SEC, time));
  if (t >= 7.1) {
    return {
      phase: 'istirahat',
      phaseLabel: 'Istirahat Senja',
      phaseDescription:
        'Pinggang menegak santai, tangan kiri bertolak pinggang, dan kepala menoleh memandang petak sawah.',
      cycleNumber: 0,
    };
  }

  const cycleNumber: 1 | 2 | 3 = t < 2.5 ? 1 : t < 5.0 ? 2 : 3;
  const localT = t - (cycleNumber - 1) * 2.5;

  if (localT < 0.35) {
    return {
      phase: 'persiapan',
      phaseLabel: 'Persiapan Posisi',
      phaseDescription:
        'Petani memasang kuda-kuda dengan lutut stabil di lumpur dan kedua tangan menggenggam gagang cangkul.',
      cycleNumber,
    };
  }
  if (localT < 1.15) {
    return {
      phase: 'angkat',
      phaseLabel: 'Angkat Cangkul',
      phaseDescription:
        'Bahu kanan berotasi ke atas (Rx -2.22 rad) dan pinggang sedikit menegak untuk mengumpulkan tenaga ayunan.',
      cycleNumber,
    };
  }
  if (localT < 1.65) {
    return {
      phase: 'hantam',
      phaseLabel: 'Hantam Lumpur',
      phaseDescription:
        'Pinggang membungkuk cepat (easeIn, Rx +0.56 rad) menghentakkan mata besi cangkul menembus tanah basah.',
      cycleNumber,
    };
  }
  return {
    phase: 'tarik',
    phaseLabel: 'Tarik & Gemburkan Tanah',
    phaseDescription:
      'Cangkul ditarik mundur (easeOut) membalik bongkahan lumpur sebelum kembali ke pose siap berikutnya.',
    cycleNumber,
  };
}

export function evaluateFarmerHoeingState(
  rawTime: number,
  params: FarmerSimulationParams = {}
): FarmerKinematicState {
  const time = Math.max(0, Math.min(TUTORIAL_DURATION_SEC, rawTime));
  const bendScale = Math.max(0.7, Math.min(1.3, params.bendScale ?? 1.0));
  const swingScale = Math.max(0.7, Math.min(1.3, params.swingScale ?? 1.0));

  const baseTorsoRx = sampleScalarKeys(TORSO_RX_KEYS, time);
  const torsoRx = Math.max(-0.35, Math.min(0.82, baseTorsoRx * bendScale));
  const torsoRy = sampleScalarKeys(TORSO_RY_KEYS, time);
  const headRx = sampleScalarKeys(HEAD_RX_KEYS, time);
  const headRy = sampleScalarKeys(HEAD_RY_KEYS, time);

  const restShoulderR = -0.72;
  const rawShoulderR = sampleScalarKeys(SHOULDER_R_KEYS, time);
  const shoulderRx = Math.max(
    -2.65,
    Math.min(-0.15, restShoulderR + (rawShoulderR - restShoulderR) * swingScale)
  );
  const elbowRx = sampleScalarKeys(ELBOW_R_KEYS, time);

  const restShoulderL = -0.62;
  const rawShoulderL = sampleScalarKeys(SHOULDER_L_KEYS, time);
  const leftShoulderRx = Math.max(
    -2.45,
    Math.min(0.05, restShoulderL + (rawShoulderL - restShoulderL) * swingScale)
  );
  const leftElbowRx = sampleScalarKeys(ELBOW_L_KEYS, time);

  const hoeWorldAngleRad = torsoRx + shoulderRx + elbowRx + 1.44;
  const moundScaleX = sampleScalarKeys(MOUND_SCALE_X_KEYS, time);
  const moundScaleY = sampleScalarKeys(MOUND_SCALE_Y_KEYS, time);
  const clod1 = sampleClodKeys(CLOD_1_KEYS, time);
  const clod2 = sampleClodKeys(CLOD_2_KEYS, time);
  const riceSwayRad = Math.sin((time / 5.0) * Math.PI * 2) * 0.055;
  const waterFlowPulse = 0.5 + 0.5 * Math.sin((time / 2.5) * Math.PI * 2);

  const phaseInfo = classifyFarmerPhase(time);
  const matchedSfx = SFX_CUES.find((cue) => Math.abs(time - cue.time) <= 0.2);
  const matchedSub = SUBTITLE_CUES.find((sub) => time >= sub.startTime && time <= sub.endTime);

  return {
    time,
    torsoRx,
    torsoRy,
    headRx,
    headRy,
    shoulderRx,
    elbowRx,
    leftShoulderRx,
    leftElbowRx,
    hoeWorldAngleRad,
    moundScaleX,
    moundScaleY,
    clod1,
    clod2,
    riceSwayRad,
    waterFlowPulse,
    ...phaseInfo,
    activeSfx: matchedSfx ? { kind: matchedSfx.kind, label: matchedSfx.label } : null,
    activeSubtitle: matchedSub ? matchedSub.text : null,
  };
}

export const FARMER_TUTORIAL_STEPS: TutorialStepSpec[] = [
  {
    id: 'step_1_environment',
    stepNumber: 1,
    title: 'Menata Lingkungan Sawah, Pematang & Irigasi',
    workspaceLabel: 'Layout & Sculpting',
    durationHint: '2 menit',
    previewTime: 0.0,
    showRigByDefault: false,
    summary:
      'Bangun panggung sawah berlapis: petak lumpur yang dipahat halus, petak air irigasi, pematang rumput, gubuk bambu, dan pencahayaan senja.',
    instructions: [
      'Aktifkan preset lingkungan sunset_world agar bayangan hangat senja langsung membingkai sawah.',
      'Buat Hamparan Dasar Sawah, lalu tambahkan Petak Sawah Kerja (Lumpur) memakai box yang disubdivide dan diberi noise + smooth agar permukaannya bergelombang alami.',
      'Tambahkan Petak Sawah Air (Irigasi) dengan tekstur water_ripples di sisi kanan, serta 4 Pematang Sawah di sekeliling petak kerja.',
      'Lengkapi latar dengan Pancuran Irigasi Bambu, Gubuk Sawah Bambu, dan beberapa Rumpun Padi.',
    ],
    keySpecs: [
      { item: 'Preset Langit', property: 'environment', value: 'sunset_world' },
      { item: 'Petak Lumpur', property: 'texturePreset / sculpt', value: 'voronoi_cells · noise 0.025' },
      { item: 'Petak Irigasi', property: 'texturePreset / roughness', value: 'water_ripples · 0.12' },
      { item: 'Posisi Petani', property: 'farmer_root.position', value: '[-0.28, 0.06, 0.20]' },
    ],
    scriptSnippet: `kx.setEnvironment('sunset_world');
kx.setShowGrid(false);
const lumpur = kx.add('box', {
  name: 'Petak Sawah Kerja',
  position: [-0.2, -0.04, 0.9],
  scale: [3.8, 0.12, 3.6],
  color: '#5b3a20',
  texturePreset: 'voronoi_cells',
  roughness: 0.72,
});`,
    tip: 'Matikan grid lantai (kx.setShowGrid(false)) untuk scene alam terbuka agar lumpur dan air irigasi tampak alami.',
  },
  {
    id: 'step_2_rigging',
    stepNumber: 2,
    title: 'Menyusun Hierarki Rigging Petani (Parent–Child)',
    workspaceLabel: 'Layout · Hierarki',
    durationHint: '3 menit',
    previewTime: 0.95,
    showRigByDefault: true,
    summary:
      'Susun sendi tubuh petani secara berjenjang agar saat pinggang membungkuk, dada, kepala ber-caping, dan kedua lengan ikut bergerak serentak tanpa copot.',
    instructions: [
      'Buat node induk Petani Sawah (Induk) di lantai lumpur, lalu pasang Sepatu Lumpur & Kaki Kiri/Kanan langsung di bawah induk agar kaki tertanam kokoh.',
      'Buat group Engsel Pinggang Petani pada posisi [0, 0.92, -0.01] sebagai anak dari induk. Semua badan atas masuk ke engsel ini.',
      'Di dalam Engsel Pinggang, buat Baju & Badan, Sarung Ikat Pinggang, Handuk Leher, dan Engsel Kepala Petani (+ Caping Bambu).',
      'Pasang Sendi Bahu Kanan [0.28, 0.62, 0.02] -> Sendi Siku Kanan [0, -0.36, 0] dan pasang sisi kiri secara simetris.',
    ],
    keySpecs: [
      { item: 'Induk Karakter', property: 'farmer_root', value: 'pos [-0.28, 0.06, 0.20]' },
      { item: 'Engsel Pinggang', property: 'farmer_torso_pivot', value: 'pos [0, 0.92, -0.01]' },
      { item: 'Engsel Kepala', property: 'farmer_head_grp', value: 'pos [0, 0.77, 0.02]' },
      { item: 'Bahu & Siku', property: 'arm_r -> forearm_r', value: 'offset siku [0, -0.36, 0]' },
    ],
    scriptSnippet: `const root = kx.addJoint('Petani_Induk', null, [-0.28, 0.06, 0.2]);
const pinggang = kx.addJoint('Engsel_Pinggang', root, [0, 0.92, -0.01]);
const bahuR = kx.addJoint('Sendi_Bahu_Kanan', pinggang, [0.28, 0.62, 0.02]);
const sikuR = kx.addJoint('Sendi_Siku_Kanan', bahuR, [0, -0.36, 0]);
// Semua mesh lengan memakai pivotAnchor: 'top' agar berputar dari bahu/siku!`,
    tip: 'Aktifkan sakelar "Tampilkan Tulang & Poros Sendi" di panel simulasi untuk melihat titik poros pinggang, bahu, dan siku.',
  },
  {
    id: 'step_3_hoe_assembly',
    stepNumber: 3,
    title: 'Merakit Cangkul & Mengikatnya ke Tangan Kanan',
    workspaceLabel: 'Modeling · Socket',
    durationHint: '2 menit',
    previewTime: 1.48,
    showRigByDefault: true,
    summary:
      'Satukan gagang kayu, leher besi, dan mata cangkul dalam 1 grup tunggal (cangkul_root), lalu ikat langsung ke Sendi Siku Kanan pada posisi telapak tangan.',
    instructions: [
      'Buat group Cangkul Petani (Induk) sebagai anak dari Sendi Siku Kanan pada posisi [0, -0.35, 0] dan rotasi awal [1.44, -0.12, 0].',
      'Tambahkan Gagang Kayu Cangkul (cylinder dengan texturePreset: wood_grain) sejajar sumbu Z sepanjang 1.0 meter.',
      'Pasang Leher Besi dan Mata Besi Cangkul (box metalness: 0.84) di ujung gagang z = 1.02 dengan kemiringan bilah Rx = 0.16 rad.',
      'Karena cangkul menjadi anak dari siku kanan, setiap ayunan pinggang, bahu, dan siku otomatis membawa cangkul tanpa perlu keyframe terpisah.',
    ],
    keySpecs: [
      { item: 'Induk Cangkul', property: 'parentRefId', value: 'farmer_forearm_r' },
      { item: 'Titik Genggam', property: 'cangkul_root.position', value: '[0, -0.35, 0]' },
      { item: 'Sudut Cangkul', property: 'cangkul_root.rotation', value: '[1.44, -0.12, 0] rad' },
      { item: 'Mata Besi', property: 'pos / metalness', value: '[0, -0.02, 1.02] · 0.84' },
    ],
    scriptSnippet: `const cangkul = kx.group('Cangkul_Petani', []);
cangkul.setParent(sikuR, false);
cangkul.setPosition(0, -0.35, 0);
cangkul.setRotation(1.44, -0.12, 0);
// Tambahkan gagang kayu (z=0.36) dan mata besi (z=1.02) ke parent: cangkul`,
    tip: 'Jangan pernah menempelkan cangkul ke pinggang atau root—selalu tempel ke sendi ujung lengan agar cangkul tidak melayang saat diayunkan.',
  },
  {
    id: 'step_4_hoeing_keyframes',
    stepNumber: 4,
    title: 'Menyusun Keyframe 4-Fase Gerakan Mencangkul',
    workspaceLabel: 'Animation · Timeline',
    durationHint: '4 menit',
    previewTime: 0.95,
    showRigByDefault: true,
    summary:
      'Bagi 1 siklus cangkul (2.5 detik) menjadi 4 pose kunci dengan kurva easing berbeda: Angkat (easeInOut), Hantam (easeIn), Tarik (easeOut), lalu ulangi 3 kali.',
    instructions: [
      'Fase 1 — Siap (0.00s): Pinggang condong +0.18 rad, Bahu Kanan -0.72 rad, Siku -0.52 rad.',
      'Fase 2 — Angkat Cangkul (0.95s): Pinggang menegak -0.14 rad, Bahu Kanan terangkat ke -2.22 rad (easeInOut) untuk ancang-ancang.',
      'Fase 3 — Hantam Lumpur (1.48s): Gunakan easing easeIn agar percepatan turun terasa berat! Pinggang membungkuk +0.56 rad, Bahu -1.14 rad.',
      'Fase 4 — Tarik & Istirahat: Tarik cangkul (1.88s–2.50s, easeOut), ulangi pada 3.45s & 5.95s, lalu transisi ke pose Istirahat Senja (8.10s–10.0s).',
    ],
    keySpecs: [
      { item: '0.95s (Angkat)', property: 'Pinggang / Bahu Rx', value: '-0.14 / -2.22 rad (easeInOut)' },
      { item: '1.48s (Hantam)', property: 'Pinggang / Bahu Rx', value: '+0.56 / -1.14 rad (easeIn)' },
      { item: '1.88s (Tarik)', property: 'Pinggang / Bahu Rx', value: '+0.46 / -0.88 rad (easeOut)' },
      { item: '8.10s (Istirahat)', property: 'Pinggang / Kepala Ry', value: '+0.02 / +0.25 rad' },
    ],
    scriptSnippet: `pinggang
  .keyframe(0.0,  { rotation: [0.18, 0, 0], easing: 'easeInOut' })
  .keyframe(0.95, { rotation: [-0.14, 0.05, 0], easing: 'easeInOut' })
  .keyframe(1.48, { rotation: [0.56, -0.04, 0], easing: 'easeIn' })
  .keyframe(1.88, { rotation: [0.46, 0, 0], easing: 'easeOut' })
  .keyframe(2.50, { rotation: [0.16, 0, 0], easing: 'easeInOut' });`,
    tip: 'Rahasia hantaman yang bertenaga adalah memakai easing "easeIn" menuju titik benturan (1.48s) sehingga cangkul makin cepat saat menyentuh lumpur.',
  },
  {
    id: 'step_5_secondary_motion',
    stepNumber: 5,
    title: 'Animasi Sekunder: Cipratan Lumpur & Padi Bergoyang',
    workspaceLabel: 'Animation · Sekunder',
    durationHint: '3 menit',
    previewTime: 1.72,
    showRigByDefault: false,
    summary:
      'Berikan reaksi fisik pada lingkungan: gundukan lumpur membesar setiap benturan, 2 bongkahan lumpur terpental parabola, dan rumpun padi bergoyang tertiup angin.',
    instructions: [
      'Di titik benturan (1.48s, 3.98s, 6.48s), besarkan skala Gundukan Lumpur Cangkulan secara bertahap dari [0.52, 0.13, 0.44] ke [0.74, 0.22, 0.62].',
      'Animasikan 2 Bongkahan Lumpur Terlempar: set visible: false sebelum benturan, aktifkan visible: true tepat di 1.48s, naik ke puncak [y=0.56] di 1.72s, lalu jatuh ke tanah di 2.02s.',
      'Tambahkan ayunan halus pada 6 Rumpun Padi (rotasi ±0.05 rad setiap 2.5 detik dengan easeInOut) dan denyut Kucuran Air Irigasi.',
    ],
    keySpecs: [
      { item: 'Gundukan Lumpur', property: 'scale (0s -> 6.62s)', value: '0.52 -> 0.74m lebar' },
      { item: 'Bongkahan 1 (Puncak)', property: 't=1.72s position', value: '[0.24, 0.56, 1.46] · visible' },
      { item: 'Bongkahan 2 (Puncak)', property: 't=1.74s position', value: '[-0.32, 0.48, 1.38] · visible' },
      { item: 'Rumpun Padi', property: 'rotasi siklus', value: '±0.05 rad tiap 2.5s' },
    ],
    scriptSnippet: `bongkahan1
  .keyframe(1.47, { position: [0.02, 0.16, 1.24], visible: false })
  .keyframe(1.48, { position: [0.02, 0.16, 1.24], visible: true, easing: 'easeOut' })
  .keyframe(1.72, { position: [0.24, 0.56, 1.46], rotation: [1.4, 0.8, 0.5], easing: 'easeInOut' })
  .keyframe(2.02, { position: [0.42, 0.11, 1.62], rotation: [2.8, 1.5, 1.1], easing: 'easeIn' });`,
    tip: 'Sinkronkan kemunculan cipratan tanah 1 frame (0.01s) setelah mata cangkul menyentuh lumpur agar terasa responsif.',
  },
  {
    id: 'step_6_camera_audio_export',
    stepNumber: 6,
    title: 'Kamera Sinematik, SFX Ayunan, Subtitle & Export Video',
    workspaceLabel: 'Audio & Sub · Export',
    durationHint: '3 menit',
    previewTime: 8.1,
    showRigByDefault: false,
    summary:
      'Sempurnakan hasil akhir dengan gerakan kamera melingkar, suara ayunan (whoosh) & hantaman lumpur (impact), BGM senja, 3 subtitle naratif, lalu render ke MP4/WebM.',
    instructions: [
      'Tambahkan Kamera Sawah Senja: mulai dari [2.75, 1.85, 3.85] FOV 44°, zoom masuk ke [1.85, 1.35, 2.85] FOV 38° saat mencangkul, pindah ke kiri [-2.15, 1.65, 3.15], lalu tarik jauh saat istirahat senja.',
      'Pasang SFX whoosh di 1.15s, 3.65s, 6.15s (saat cangkul mulai turun) dan SFX impact di 1.48s, 3.98s, 6.48s (tepat saat menyentuh tanah).',
      'Tambahkan BGM uplifting_ambient (volume 0.42) dan 3 baris subtitle (0.2s–9.8s) di panel Audio & Sub.',
      'Aktifkan mode Director Camera, periksa pratinjau penuh 10 detik, lalu klik Export Video (MP4/WebM).',
    ],
    keySpecs: [
      { item: 'Kamera Director', property: 'FOV / durasi', value: '38°–46° · 10.0 detik' },
      { item: 'SFX Ayunan', property: 'whoosh timestamps', value: '1.15s · 3.65s · 6.15s' },
      { item: 'SFX Benturan', property: 'impact timestamps', value: '1.48s · 3.98s · 6.48s' },
      { item: 'Subtitle', property: '3 segmen narasi', value: '0.2s–3.2s · 3.4s–6.8s · 7.1s–9.8s' },
    ],
    scriptSnippet: `kx.setDuration(10);
kx.addSfx('whoosh', 1.15, 0.72);
kx.addSfx('impact', 1.48, 0.88);
kx.addBgm('uplifting_ambient', { volume: 0.42, autoDuck: true });
kx.addSubtitle(0.2, 3.2, 'Menjelang senja di sawah, petani mengolah petak lumpur...');
kx.setCameraMode('director');
kx.play();`,
    tip: 'Pastikan mode kamera diset ke Director sebelum menekan Export Video agar pergerakan kamera sinematik ikut terekam.',
  },
];

export const FARMER_QUIZ_QUESTIONS: TutorialQuizQuestion[] = [
  {
    id: 'q1_hierarchy',
    question:
      'Mengapa grup "Cangkul Petani (Induk)" harus dijadikan child dari Sendi Siku Kanan (farmer_forearm_r), bukan sejajar di root scene?',
    options: [
      'Agar cangkul otomatis mengikuti ayunan pinggang, bahu, dan siku tanpa membuat keyframe cangkul terpisah',
      'Supaya warna material besi cangkul tidak berubah saat preset senja aktif',
      'Karena Three.js tidak mengizinkan lebih dari 5 objek berada di root scene',
    ],
    correctIndex: 0,
    explanation:
      'Benar! Dalam hierarki parent-child, rotasi pada pinggang -> bahu -> siku langsung mewariskan transformasi ke telapak tangan dan cangkul.',
  },
  {
    id: 'q2_easing',
    question:
      'Kurva easing apa yang paling tepat digunakan pada keyframe saat cangkul menghantam lumpur (dari t=0.95s ke t=1.48s)?',
    options: [
      'easeOut (melambat di akhir sebelum menyentuh tanah)',
      'easeIn (mempercepat ayunan ke bawah hingga titik benturan)',
      'linear tanpa perubahan kecepatan sama sekali',
    ],
    correctIndex: 1,
    explanation:
      'Tepat! Gravitasi dan tenaga ayunan membuat gerakan semakin cepat menjelang benturan, sehingga easeIn memberi rasa hantaman yang mantap.',
  },
  {
    id: 'q3_secondary',
    question:
      'Kapan waktu terbaik untuk memunculkan Bongkahan Lumpur Terlempar dan memicu SFX "impact"?',
    options: [
      'Di t=0.95s saat cangkul masih di atas kepala',
      'Tepat di t=1.48s, 3.98s, dan 6.48s saat mata cangkul menyentuh lumpur',
      'Setelah petani selesai bekerja di t=9.50s',
    ],
    correctIndex: 1,
    explanation:
      'Tepat! Aksi sekunder (cipratan lumpur) dan audio impact harus sinkron persis dengan momen kontak mata cangkul ke tanah.',
  },
];

export function computeQuizScore(
  answers: Record<string, number>
): { answeredCount: number; correctCount: number; totalCount: number } {
  const totalCount = FARMER_QUIZ_QUESTIONS.length;
  let answeredCount = 0;
  let correctCount = 0;
  for (const q of FARMER_QUIZ_QUESTIONS) {
    if (typeof answers[q.id] === 'number') {
      answeredCount += 1;
      if (answers[q.id] === q.correctIndex) {
        correctCount += 1;
      }
    }
  }
  return { answeredCount, correctCount, totalCount };
}

export function isTutorialLocation(
  pathname: string,
  search: string,
  hash: string
): boolean {
  const cleanPath = pathname.replace(/\/+$/, '').toLowerCase();
  if (cleanPath === TUTORIAL_ROUTE_PATH) return true;
  try {
    const params = new URLSearchParams(search);
    const page = (params.get('page') || '').trim().toLowerCase();
    if (page === 'tutorial-petani-sawah' || page === 'tutorial') return true;
  } catch {
    // ignore malformed search
  }
  const cleanHash = hash.replace(/^#\/?/, '').toLowerCase();
  return cleanHash === 'tutorial-petani-sawah';
}
