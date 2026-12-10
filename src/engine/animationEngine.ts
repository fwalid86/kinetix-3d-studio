import * as THREE from 'three';
import { EasingType, Keyframe, SceneNodeMeta, Vec3Tuple } from '../types/studio';
import {
  clampRotationToLimits,
  isSingleAxisSpinSegment,
  quatToClosestEuler,
} from './jointConstraints';

export function evaluateCubicBezier(
  t: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const cx = Math.max(0, Math.min(1, t));
  if (cx === 0 || cx === 1) return cx;
  const p1x = Math.max(0, Math.min(1, x1));
  const p2x = Math.max(0, Math.min(1, x2));

  const sampleX = (u: number) =>
    3 * (1 - u) * (1 - u) * u * p1x + 3 * (1 - u) * u * u * p2x + u * u * u;
  const sampleDX = (u: number) =>
    3 * (1 - u) * (1 - u) * p1x + 6 * (1 - u) * u * (p2x - p1x) + 3 * u * u * (1 - p2x);
  const sampleY = (u: number) =>
    3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;

  // Newton-Raphson iterations first
  let u = cx;
  for (let i = 0; i < 5; i++) {
    const err = sampleX(u) - cx;
    if (Math.abs(err) < 1e-4) return sampleY(u);
    const dx = sampleDX(u);
    if (Math.abs(dx) < 1e-5) break;
    u = Math.max(0, Math.min(1, u - err / dx));
  }
  // Bisection fallback for steep curves
  let lo = 0;
  let hi = 1;
  u = cx;
  for (let i = 0; i < 10; i++) {
    const sx = sampleX(u);
    if (Math.abs(sx - cx) < 1e-4) break;
    if (sx < cx) lo = u;
    else hi = u;
    u = (lo + hi) * 0.5;
  }
  return sampleY(u);
}

export function evaluateEasing(
  t: number,
  easing: EasingType,
  cubicBezier?: [number, number, number, number]
): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'easeIn':
      return x * x * x;
    case 'easeOut':
      return 1 - Math.pow(1 - x, 3);
    case 'easeInOut':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      let v = x;
      if (v < 1 / d1) return n1 * v * v;
      if (v < 2 / d1) {
        v -= 1.5 / d1;
        return n1 * v * v + 0.75;
      }
      if (v < 2.5 / d1) {
        v -= 2.25 / d1;
        return n1 * v * v + 0.9375;
      }
      v -= 2.625 / d1;
      return n1 * v * v + 0.984375;
    }
    case 'elastic': {
      if (x === 0 || x === 1) return x;
      const c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
    }
    case 'custom': {
      const [x1, y1, x2, y2] = cubicBezier ?? [0.25, 0.1, 0.25, 1];
      return evaluateCubicBezier(x, x1, y1, x2, y2);
    }
    case 'linear':
    default:
      return x;
  }
}

function lerpTuple(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _rotEulerA = new THREE.Euler(0, 0, 0, 'XYZ');
const _rotEulerB = new THREE.Euler(0, 0, 0, 'XYZ');
const _rotQuatA = new THREE.Quaternion();
const _rotQuatB = new THREE.Quaternion();
const _pathEulerYXZ = new THREE.Euler(0, 0, 0, 'YXZ');
const _pathEulerXYZ = new THREE.Euler(0, 0, 0, 'XYZ');
const _pathQuat = new THREE.Quaternion();
const _axisOffsetQuat = new THREE.Quaternion();
const _axisOffsetEuler = new THREE.Euler(0, 0, 0, 'XYZ');

function getForwardYawOffset(node: SceneNodeMeta): number {
  const axis =
    node.pathForwardAxis ??
    (node.assetKey === 'sports_coupe' || node.assetKey === 'traktor_sawah' ? '+x' : '+z');
  if (axis === '+x') return -Math.PI / 2;
  if (axis === '-x') return Math.PI / 2;
  if (axis === '-z') return Math.PI;
  return 0;
}

/**
 * Interpolates between two XYZ Euler rotations using shortest-arc Quaternion SLERP
 * to eliminate gimbal flips and backward 300-deg arm/joint spins, while preserving
 * explicit single-axis multi-turn spins for wheels, rotors, propellers, and turntables.
 */
export function interpolateRotationEuler(
  rA: Vec3Tuple,
  rB: Vec3Tuple,
  alpha: number
): Vec3Tuple {
  if (isSingleAxisSpinSegment(rA, rB)) {
    return lerpTuple(rA, rB, alpha);
  }
  const t = Math.max(-0.35, Math.min(1.35, alpha));
  _rotEulerA.set(rA[0], rA[1], rA[2], 'XYZ');
  _rotEulerB.set(rB[0], rB[1], rB[2], 'XYZ');
  _rotQuatA.setFromEuler(_rotEulerA);
  _rotQuatB.setFromEuler(_rotEulerB);
  _rotQuatA.slerp(_rotQuatB, t);
  const clampedT = Math.max(0, Math.min(1, t));
  return quatToClosestEuler(_rotQuatA, lerpTuple(rA, rB, clampedT));
}

export interface EvaluatedTransform {
  position: Vec3Tuple;
  rotation: Vec3Tuple;
  scale: Vec3Tuple;
  opacity?: number;
  emissiveIntensity?: number;
  color?: string;
  hasMaterialTrack?: boolean;
  visible?: boolean;
  cameraTarget?: Vec3Tuple;
  cameraFov?: number;
  travelDistance?: number;
  steerAngle?: number;
}

function findChannelBracket<T>(
  kfs: Keyframe[],
  time: number,
  getVal: (k: Keyframe) => T | undefined
):
  | { kind: 'none' }
  | { kind: 'single'; value: T }
  | {
      kind: 'segment';
      prevIdx: number;
      prevVal: T;
      nextVal: T;
      alpha: number;
      channelKfs: Array<{ kf: Keyframe; val: T }>;
    } {
  const channelKfs: Array<{ kf: Keyframe; val: T }> = [];
  for (const kf of kfs) {
    const val = getVal(kf);
    if (val !== undefined) {
      channelKfs.push({ kf, val });
    }
  }
  if (channelKfs.length === 0) return { kind: 'none' };
  if (channelKfs.length === 1 || time <= channelKfs[0].kf.time) {
    return { kind: 'single', value: channelKfs[0].val };
  }
  const last = channelKfs[channelKfs.length - 1];
  if (time >= last.kf.time) {
    return { kind: 'single', value: last.val };
  }
  let prevIdx = 0;
  for (let i = 0; i < channelKfs.length - 1; i++) {
    if (time >= channelKfs[i].kf.time && time <= channelKfs[i + 1].kf.time) {
      prevIdx = i;
      break;
    }
  }
  const prevEntry = channelKfs[prevIdx];
  const nextEntry = channelKfs[prevIdx + 1];
  const span = Math.max(0.0001, nextEntry.kf.time - prevEntry.kf.time);
  const rawAlpha = (time - prevEntry.kf.time) / span;
  const alpha = evaluateEasing(rawAlpha, nextEntry.kf.easing || 'easeInOut', nextEntry.kf.cubicBezier);
  return {
    kind: 'segment',
    prevIdx,
    prevVal: prevEntry.val,
    nextVal: nextEntry.val,
    alpha,
    channelKfs,
  };
}

function evaluateVec3Channel(
  kfs: Keyframe[],
  time: number,
  fallback: Vec3Tuple,
  getVal: (k: Keyframe) => Vec3Tuple | undefined,
  useSmoothCurve = false
): Vec3Tuple {
  const br = findChannelBracket(kfs, time, getVal);
  if (br.kind === 'none') return fallback;
  if (br.kind === 'single') return br.value;
  if (useSmoothCurve && br.channelKfs.length >= 3) {
    const pA = br.prevVal;
    const pB = br.nextVal;
    const segSq =
      (pB[0] - pA[0]) * (pB[0] - pA[0]) +
      (pB[1] - pA[1]) * (pB[1] - pA[1]) +
      (pB[2] - pA[2]) * (pB[2] - pA[2]);
    if (segSq < 1e-8) {
      // Hold segment: avoid Catmull-Rom overshoot loop out and back
      return pA;
    }
    const u = Math.max(0, Math.min(1, (br.prevIdx + br.alpha) / (br.channelKfs.length - 1)));
    const pts = br.channelKfs.map(
      (entry) => new THREE.Vector3(entry.val[0], entry.val[1], entry.val[2])
    );
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    const sp = curve.getPoint(u);
    return [sp.x, sp.y, sp.z];
  }
  return lerpTuple(br.prevVal, br.nextVal, br.alpha);
}

function evaluateScalarChannel(
  kfs: Keyframe[],
  time: number,
  fallback: number,
  getVal: (k: Keyframe) => number | undefined
): number {
  const br = findChannelBracket(kfs, time, getVal);
  if (br.kind === 'none') return fallback;
  if (br.kind === 'single') return br.value;
  return br.prevVal + (br.nextVal - br.prevVal) * br.alpha;
}

export function evaluateNodeAtTime(node: SceneNodeMeta, time: number): EvaluatedTransform {
  const kfs = [...node.keyframes].sort((a, b) => a.time - b.time);
  const defaultTarget = node.cameraTarget ?? [0, 0.9, 0];
  const defaultFov = node.cameraFov ?? 45;

  const hasMaterialTrack = kfs.some(
    (k) => k.opacity !== undefined || k.emissiveIntensity !== undefined || k.color !== undefined
  );

  if (kfs.length === 0) {
    const baseRot = node.jointLimits
      ? clampRotationToLimits(node.rotation, node.jointLimits)
      : node.rotation;
    return {
      position: node.position,
      rotation: baseRot,
      scale: node.scale,
      opacity: node.material.opacity,
      emissiveIntensity: node.material.emissiveIntensity,
      color: node.material.color,
      hasMaterialTrack: false,
      visible: node.visible,
      cameraTarget: defaultTarget,
      cameraFov: defaultFov,
    };
  }

  const useSmooth = node.kind === 'camera' || Boolean(node.smoothPath);
  const finalPos = evaluateVec3Channel(kfs, time, node.position, (k) => k.position, useSmooth);
  const finalScale = evaluateVec3Channel(kfs, time, node.scale, (k) => k.scale, false);
  const finalTarget =
    node.kind === 'camera'
      ? evaluateVec3Channel(kfs, time, defaultTarget, (k) => k.cameraTarget, true)
      : defaultTarget;
  const finalFov =
    node.kind === 'camera'
      ? evaluateScalarChannel(kfs, time, defaultFov, (k) => k.cameraFov)
      : defaultFov;

  const rotBr = findChannelBracket(kfs, time, (k) => k.rotation);
  let finalRot: Vec3Tuple =
    rotBr.kind === 'none'
      ? node.rotation
      : rotBr.kind === 'single'
      ? rotBr.value
      : interpolateRotationEuler(rotBr.prevVal, rotBr.nextVal, rotBr.alpha);

  let travelDistance = 0;
  let steerAngle = 0;
  const posKfs = kfs.filter((k) => k.position !== undefined);

  if (posKfs.length >= 2) {
    const tMin = posKfs[0].time;
    const tMax = posKfs[posKfs.length - 1].time;
    const tClamped = Math.max(tMin, Math.min(tMax, time));

    // Accumulate deterministic arc distance along path for rolling wheels
    if (node.assetKey === 'truk_kargo' || node.assetKey === 'traktor_sawah' || node.assetKey === 'sports_coupe') {
      const steps = 20;
      const dtSpan = tClamped - tMin;
      if (dtSpan > 0.001) {
        let prevP = evaluateVec3Channel(kfs, tMin, node.position, (k) => k.position, useSmooth);
        for (let s = 1; s <= steps; s++) {
          const st = tMin + (dtSpan * s) / steps;
          const curP = evaluateVec3Channel(kfs, st, node.position, (k) => k.position, useSmooth);
          travelDistance += Math.hypot(curP[0] - prevP[0], curP[2] - prevP[2]);
          prevP = curP;
        }
      }
    }

    if (node.autoOrientPath && node.kind !== 'camera' && tMax - tMin > 0.01) {
      const eps = Math.min(0.06, (tMax - tMin) * 0.12);
      const tA = Math.max(tMin, Math.min(tMax - eps, tClamped - eps));
      const tB = Math.min(tMax, Math.max(tMin + eps, tClamped + eps));
      const pA = evaluateVec3Channel(kfs, tA, node.position, (k) => k.position, useSmooth);
      const pB = evaluateVec3Channel(kfs, tB, node.position, (k) => k.position, useSmooth);
      const tx = pB[0] - pA[0];
      const ty = pB[1] - pA[1];
      const tz = pB[2] - pA[2];
      const horiz = Math.hypot(tx, tz);
      if (horiz > 1e-4 || Math.abs(ty) > 1e-4) {
        const yaw = horiz > 1e-4 ? Math.atan2(tx, tz) : finalRot[1];
        const pitch = node.autoBank ? -Math.atan2(ty, Math.max(0.08, horiz)) : 0;

        // Compute horizontal turn rate between (pA->pMid) and (pMid->pB) for wheel steer & aerial roll banking
        const tMid = (tA + tB) * 0.5;
        const pMid = evaluateVec3Channel(kfs, tMid, node.position, (k) => k.position, useSmooth);
        const h1 = Math.hypot(pMid[0] - pA[0], pMid[2] - pA[2]);
        const h2 = Math.hypot(pB[0] - pMid[0], pB[2] - pMid[2]);
        let turnRate = 0;
        if (h1 > 1e-4 && h2 > 1e-4) {
          const y1 = Math.atan2(pMid[0] - pA[0], pMid[2] - pA[2]);
          const y2 = Math.atan2(pB[0] - pMid[0], pB[2] - pMid[2]);
          const dYaw = Math.atan2(Math.sin(y2 - y1), Math.cos(y2 - y1));
          turnRate = dYaw / Math.max(0.02, (tB - tA) * 0.5);
        }
        steerAngle = Math.max(-0.5, Math.min(0.5, turnRate * 0.42));
        const roll = node.autoBank ? Math.max(-0.52, Math.min(0.52, -turnRate * 0.34)) : 0;

        _pathEulerYXZ.set(pitch, yaw, roll, 'YXZ');
        _pathQuat.setFromEuler(_pathEulerYXZ);
        const yawOff = getForwardYawOffset(node);
        if (Math.abs(yawOff) > 1e-4) {
          _axisOffsetEuler.set(0, yawOff, 0, 'XYZ');
          _axisOffsetQuat.setFromEuler(_axisOffsetEuler);
          _pathQuat.multiply(_axisOffsetQuat);
        }
        _pathEulerXYZ.setFromQuaternion(_pathQuat, 'XYZ');
        finalRot = [_pathEulerXYZ.x, _pathEulerXYZ.y, _pathEulerXYZ.z];
      }
    }
  }

  if (node.jointLimits) {
    finalRot = clampRotationToLimits(finalRot, node.jointLimits);
  }

  const finalOpacity = Math.max(
    0,
    Math.min(1, evaluateScalarChannel(kfs, time, node.material.opacity, (k) => k.opacity))
  );
  const finalEmissive = Math.max(
    0,
    evaluateScalarChannel(
      kfs,
      time,
      node.material.emissiveIntensity,
      (k) => k.emissiveIntensity
    )
  );

  const colBr = findChannelBracket(kfs, time, (k) => k.color);
  let finalColor = node.material.color;
  if (colBr.kind === 'single') {
    finalColor = colBr.value;
  } else if (colBr.kind === 'segment') {
    if (colBr.prevVal === colBr.nextVal) {
      finalColor = colBr.prevVal;
    } else {
      _colA.set(colBr.prevVal);
      _colB.set(colBr.nextVal);
      _colA.lerp(_colB, Math.max(0, Math.min(1, colBr.alpha)));
      finalColor = `#${_colA.getHexString()}`;
    }
  }

  const visBr = findChannelBracket(kfs, time, (k) => k.visible);
  const finalVisible =
    visBr.kind === 'none'
      ? node.visible
      : visBr.kind === 'single'
      ? visBr.value
      : visBr.prevVal;

  return {
    position: finalPos,
    rotation: finalRot,
    scale: finalScale,
    opacity: finalOpacity,
    emissiveIntensity: finalEmissive,
    color: finalColor,
    hasMaterialTrack,
    visible: finalVisible,
    cameraTarget: finalTarget,
    cameraFov: finalFov,
    travelDistance,
    steerAngle,
  };
}

export type MotionPresetId =
  | 'turntable'
  | 'hover_float'
  | 'bounce_pop'
  | 'pendulum'
  | 'orbit_path'
  | 'pop_in_elastic'
  | 'pop_out_shrink'
  | 'slide_in_left'
  | 'slide_in_right'
  | 'drop_squash'
  | 'pulse_highlight'
  | 'walk_a_to_b'
  | 'drive_turn_curve'
  | 'fly_passby'
  | 'fly_orbit'
  | 'cam_cinematic_orbit'
  | 'cam_dolly_zoom'
  | 'cam_crane_sweep';

export function generateMotionPresetKeyframes(
  node: SceneNodeMeta,
  preset: MotionPresetId,
  duration: number,
  startTime = 0
): Keyframe[] {
  const [px, py, pz] = node.position;
  const [rx, ry, rz] = node.rotation;
  const [sx, sy, sz] = node.scale;
  const tgt = node.cameraTarget ?? [0, 0.9, 0];
  const [tx, ty, tz] = tgt;
  const t0 = Math.max(0, Number(startTime.toFixed(2)));
  const span = Math.max(0.3, duration);
  const mkId = (i: number) => `kf_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;

  if (preset === 'pop_in_elastic') {
    const seg = Math.min(0.95, Math.max(0.45, span));
    return [
      {
        id: mkId(0),
        time: t0,
        position: [px, py, pz],
        rotation: [rx, ry, rz],
        scale: [0.001, 0.001, 0.001],
        opacity: 0,
        easing: 'linear',
      },
      {
        id: mkId(1),
        time: Number((t0 + seg * 0.62).toFixed(2)),
        position: [px, py + 0.14, pz],
        rotation: [rx, ry, rz],
        scale: [sx * 1.14, sy * 1.14, sz * 1.14],
        opacity: 1,
        easing: 'custom',
        cubicBezier: [0.34, 1.56, 0.64, 1],
      },
      {
        id: mkId(2),
        time: Number((t0 + seg).toFixed(2)),
        position: [px, py, pz],
        rotation: [rx, ry, rz],
        scale: [sx, sy, sz],
        opacity: 1,
        easing: 'easeOut',
      },
    ];
  }

  if (preset === 'pop_out_shrink') {
    const seg = Math.min(0.85, Math.max(0.4, span));
    return [
      {
        id: mkId(0),
        time: t0,
        position: [px, py, pz],
        rotation: [rx, ry, rz],
        scale: [sx, sy, sz],
        opacity: 1,
        easing: 'easeInOut',
      },
      {
        id: mkId(1),
        time: Number((t0 + seg * 0.28).toFixed(2)),
        position: [px, py + 0.08, pz],
        rotation: [rx, ry, rz],
        scale: [sx * 1.1, sy * 1.1, sz * 1.1],
        opacity: 1,
        easing: 'easeOut',
      },
      {
        id: mkId(2),
        time: Number((t0 + seg).toFixed(2)),
        position: [px, py, pz],
        rotation: [rx, ry, rz],
        scale: [0.001, 0.001, 0.001],
        opacity: 0,
        easing: 'easeIn',
      },
    ];
  }

  if (preset === 'slide_in_left' || preset === 'slide_in_right') {
    const offsetX = preset === 'slide_in_left' ? -3.4 : 3.4;
    const tiltZ = preset === 'slide_in_left' ? -0.14 : 0.14;
    const seg = Math.min(1.05, Math.max(0.5, span));
    return [
      {
        id: mkId(0),
        time: t0,
        position: [px + offsetX, py, pz],
        rotation: [rx, ry, rz + tiltZ],
        scale: [sx * 0.85, sy * 0.85, sz * 0.85],
        opacity: 0,
        easing: 'linear',
      },
      {
        id: mkId(1),
        time: Number((t0 + seg * 0.72).toFixed(2)),
        position: [px - offsetX * 0.04, py, pz],
        rotation: [rx, ry, rz - tiltZ * 0.25],
        scale: [sx, sy, sz],
        opacity: 1,
        easing: 'easeOut',
      },
      {
        id: mkId(2),
        time: Number((t0 + seg).toFixed(2)),
        position: [px, py, pz],
        rotation: [rx, ry, rz],
        scale: [sx, sy, sz],
        opacity: 1,
        easing: 'easeInOut',
      },
    ];
  }

  if (preset === 'drop_squash') {
    const seg = Math.min(1.1, Math.max(0.55, span));
    return [
      {
        id: mkId(0),
        time: t0,
        position: [px, py + 2.6, pz],
        rotation: [rx, ry, rz],
        scale: [sx * 0.88, sy * 1.18, sz * 0.88],
        opacity: 0,
        easing: 'linear',
      },
      {
        id: mkId(1),
        time: Number((t0 + seg * 0.55).toFixed(2)),
        position: [px, py, pz],
        rotation: [rx, ry, rz],
        scale: [sx * 1.18, sy * 0.78, sz * 1.18],
        opacity: 1,
        easing: 'easeIn',
      },
      {
        id: mkId(2),
        time: Number((t0 + seg * 0.78).toFixed(2)),
        position: [px, py + 0.22, pz],
        rotation: [rx, ry, rz],
        scale: [sx * 0.95, sy * 1.07, sz * 0.95],
        opacity: 1,
        easing: 'easeOut',
      },
      {
        id: mkId(3),
        time: Number((t0 + seg).toFixed(2)),
        position: [px, py, pz],
        rotation: [rx, ry, rz],
        scale: [sx, sy, sz],
        opacity: 1,
        easing: 'easeInOut',
      },
    ];
  }

  if (preset === 'pulse_highlight') {
    const seg = Math.min(1.3, Math.max(0.6, span));
    const baseEmissive = node.material?.emissiveIntensity ?? 0;
    return [
      {
        id: mkId(0),
        time: t0,
        position: [px, py, pz],
        rotation: [rx, ry, rz],
        scale: [sx, sy, sz],
        emissiveIntensity: baseEmissive,
        easing: 'easeInOut',
      },
      {
        id: mkId(1),
        time: Number((t0 + seg * 0.45).toFixed(2)),
        position: [px, py + 0.18, pz],
        rotation: [rx, ry, rz],
        scale: [sx * 1.22, sy * 1.22, sz * 1.22],
        emissiveIntensity: Math.max(0.65, baseEmissive + 0.55),
        easing: 'easeOut',
      },
      {
        id: mkId(2),
        time: Number((t0 + seg).toFixed(2)),
        position: [px, py, pz],
        rotation: [rx, ry, rz],
        scale: [sx, sy, sz],
        emissiveIntensity: baseEmissive,
        easing: 'easeInOut',
      },
    ];
  }

  if (preset === 'cam_cinematic_orbit') {
    const r = Math.max(4.5, Math.hypot(px - tx, pz - tz));
    return [
      { id: mkId(0), time: 0, position: [tx + r, Math.max(0.6, ty + 0.4), tz], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 48, easing: 'easeInOut' },
      { id: mkId(1), time: Number((duration * 0.25).toFixed(2)), position: [tx, Math.max(0.8, ty + 1.9), tz + r * 0.85], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 38, easing: 'easeInOut' },
      { id: mkId(2), time: Number((duration * 0.5).toFixed(2)), position: [tx - r, Math.max(0.6, ty + 0.2), tz], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 45, easing: 'easeInOut' },
      { id: mkId(3), time: Number((duration * 0.75).toFixed(2)), position: [tx, Math.max(0.8, ty + 2.7), tz - r * 0.9], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 54, easing: 'easeInOut' },
      { id: mkId(4), time: duration, position: [tx + r, Math.max(0.6, ty + 0.4), tz], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 48, easing: 'easeInOut' },
    ];
  }

  if (preset === 'cam_dolly_zoom') {
    const dx = px - tx;
    const dz = pz - tz;
    const len = Math.hypot(dx, dz);
    const dirX = len > 0.2 ? dx / len : 0.56;
    const dirZ = len > 0.2 ? dz / len : 0.82;
    return [
      { id: mkId(0), time: 0, position: [tx + dirX * 3.8, Math.max(0.7, ty + 0.45), tz + dirZ * 3.8], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 58, easing: 'easeInOut' },
      { id: mkId(1), time: Number((duration * 0.5).toFixed(2)), position: [tx + dirX * 7.4, Math.max(0.9, ty + 0.75), tz + dirZ * 7.4], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 28, easing: 'easeInOut' },
      { id: mkId(2), time: duration, position: [tx + dirX * 3.8, Math.max(0.7, ty + 0.45), tz + dirZ * 3.8], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 58, easing: 'easeInOut' },
    ];
  }

  if (preset === 'cam_crane_sweep') {
    return [
      { id: mkId(0), time: 0, position: [tx - 5.2, Math.max(0.6, ty + 0.1), tz + 4.2], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 46, easing: 'easeInOut' },
      { id: mkId(1), time: Number((duration * 0.45).toFixed(2)), position: [tx + 0.4, Math.max(1.5, ty + 3.5), tz + 1.5], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 52, easing: 'easeInOut' },
      { id: mkId(2), time: duration, position: [tx + 5.2, Math.max(0.7, ty + 0.3), tz - 3.6], rotation: [0, 0, 0], scale: [1, 1, 1], cameraTarget: [tx, ty, tz], cameraFov: 40, easing: 'easeInOut' },
    ];
  }

  if (preset === 'turntable') {
    return [
      { id: mkId(0), time: 0, position: [px, py, pz], rotation: [rx, ry, rz], scale: [sx, sy, sz], easing: 'linear' },
      { id: mkId(1), time: duration, position: [px, py, pz], rotation: [rx, ry + Math.PI * 2, rz], scale: [sx, sy, sz], easing: 'linear' },
    ];
  }

  if (preset === 'hover_float') {
    return [
      { id: mkId(0), time: 0, position: [px, py, pz], rotation: [rx, ry, rz], scale: [sx, sy, sz], easing: 'easeInOut' },
      { id: mkId(1), time: Number((duration * 0.5).toFixed(2)), position: [px, py + 0.65, pz], rotation: [rx + 0.06, ry + 0.3, rz], scale: [sx, sy, sz], easing: 'easeInOut' },
      { id: mkId(2), time: duration, position: [px, py, pz], rotation: [rx, ry, rz], scale: [sx, sy, sz], easing: 'easeInOut' },
    ];
  }

  if (preset === 'bounce_pop') {
    return [
      { id: mkId(0), time: 0, position: [px, py + 1.8, pz], rotation: [rx, ry, rz], scale: [sx * 0.25, sy * 0.25, sz * 0.25], easing: 'easeOut' },
      { id: mkId(1), time: Number((duration * 0.4).toFixed(2)), position: [px, py, pz], rotation: [rx, ry, rz], scale: [sx * 1.12, sy * 0.88, sz * 1.12], easing: 'bounce' },
      { id: mkId(2), time: Number((duration * 0.65).toFixed(2)), position: [px, py, pz], rotation: [rx, ry, rz], scale: [sx, sy, sz], easing: 'easeInOut' },
    ];
  }

  if (preset === 'pendulum') {
    return [
      { id: mkId(0), time: 0, position: [px, py, pz], rotation: [rx, ry, rz - 0.55], scale: [sx, sy, sz], easing: 'easeInOut' },
      { id: mkId(1), time: Number((duration * 0.5).toFixed(2)), position: [px, py, pz], rotation: [rx, ry, rz + 0.55], scale: [sx, sy, sz], easing: 'easeInOut' },
      { id: mkId(2), time: duration, position: [px, py, pz], rotation: [rx, ry, rz - 0.55], scale: [sx, sy, sz], easing: 'easeInOut' },
    ];
  }

  if (preset === 'walk_a_to_b') {
    const seg = Math.max(2.6, Math.min(6.0, span));
    return [
      { id: mkId(0), time: t0, position: [px, py, pz], scale: [sx, sy, sz], easing: 'easeInOut' },
      { id: mkId(1), time: Number((t0 + seg * 0.45).toFixed(2)), position: [px + 2.4, py, pz + 0.85], scale: [sx, sy, sz], easing: 'linear' },
      { id: mkId(2), time: Number((t0 + seg).toFixed(2)), position: [px + 5.2, py, pz - 0.55], scale: [sx, sy, sz], easing: 'easeOut' },
    ];
  }

  if (preset === 'drive_turn_curve') {
    const seg = Math.max(3.2, Math.min(7.0, span));
    return [
      { id: mkId(0), time: t0, position: [px - 3.6, py, pz + 1.8], scale: [sx, sy, sz], easing: 'easeInOut' },
      { id: mkId(1), time: Number((t0 + seg * 0.35).toFixed(2)), position: [px - 0.8, py, pz + 1.5], scale: [sx, sy, sz], easing: 'linear' },
      { id: mkId(2), time: Number((t0 + seg * 0.68).toFixed(2)), position: [px + 1.4, py, pz - 0.9], scale: [sx, sy, sz], easing: 'linear' },
      { id: mkId(3), time: Number((t0 + seg).toFixed(2)), position: [px + 4.4, py, pz - 1.4], scale: [sx, sy, sz], easing: 'easeOut' },
    ];
  }

  if (preset === 'fly_passby') {
    const seg = Math.max(3.4, Math.min(7.5, span));
    return [
      { id: mkId(0), time: t0, position: [px - 5.2, Math.max(0.25, py), pz + 2.2], scale: [sx, sy, sz], easing: 'easeIn' },
      { id: mkId(1), time: Number((t0 + seg * 0.34).toFixed(2)), position: [px - 1.2, py + 2.1, pz + 0.8], scale: [sx, sy, sz], easing: 'linear' },
      { id: mkId(2), time: Number((t0 + seg * 0.68).toFixed(2)), position: [px + 2.2, py + 2.75, pz - 1.1], scale: [sx, sy, sz], easing: 'linear' },
      { id: mkId(3), time: Number((t0 + seg).toFixed(2)), position: [px + 5.8, py + 3.1, pz + 1.6], scale: [sx, sy, sz], easing: 'easeOut' },
    ];
  }

  if (preset === 'fly_orbit') {
    const r = Math.max(3.2, Math.hypot(px, pz));
    const flyY = Math.max(2.2, py + 1.8);
    const theta0 = Math.hypot(px, pz) > 0.3 ? Math.atan2(pz, px) : 0;
    const seg = Math.max(4.0, span);
    const fpt = (frac: number, altBoost: number): Keyframe => {
      const a = theta0 + frac * Math.PI * 2;
      return {
        id: mkId(Math.round(frac * 4)),
        time: Number((t0 + seg * frac).toFixed(2)),
        position: [Number((r * Math.cos(a)).toFixed(3)), flyY + altBoost, Number((r * Math.sin(a)).toFixed(3))],
        scale: [sx, sy, sz],
        easing: 'linear',
      };
    };
    return [fpt(0, 0), fpt(0.25, 0.45), fpt(0.5, 0.1), fpt(0.75, -0.25), fpt(1, 0)];
  }

  // orbit_path: start from object's current polar angle so t=0 does not jump/teleport
  const distXZ = Math.hypot(px, pz);
  const r = Math.max(1.8, distXZ);
  const theta0 = distXZ > 0.2 ? Math.atan2(pz, px) : 0;
  const pt = (frac: number, yBoost: number): Keyframe => {
    const a = theta0 + frac * Math.PI * 2;
    return {
      id: mkId(Math.round(frac * 4)),
      time: Number((duration * frac).toFixed(2)),
      position: [Number((r * Math.cos(a)).toFixed(3)), py + yBoost, Number((r * Math.sin(a)).toFixed(3))],
      rotation: [rx, -a, rz],
      scale: [sx, sy, sz],
      easing: 'linear',
    };
  };
  return [pt(0, 0), pt(0.25, 0.35), pt(0.5, 0), pt(0.75, 0.35), pt(1, 0)];
}

export function buildMotionPathLine(node: SceneNodeMeta): THREE.Line | null {
  if (node.keyframes.length < 2) return null;
  const sorted = [...node.keyframes].sort((a, b) => a.time - b.time);
  const startT = sorted[0].time;
  const endT = sorted[sorted.length - 1].time;
  if (endT - startT < 0.01) return null;

  const samples = 64;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = startT + ((endT - startT) * i) / samples;
    const ev = evaluateNodeAtTime(node, t);
    pts.push(new THREE.Vector3(ev.position[0], ev.position[1] + 0.05, ev.position[2]));
  }

  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: node.kind === 'camera' ? '#38bdf8' : '#f59e0b',
    transparent: true,
    opacity: 0.85,
  });
  return new THREE.Line(geo, mat);
}
