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
}

export function evaluateNodeAtTime(node: SceneNodeMeta, time: number): EvaluatedTransform {
  const kfs = [...node.keyframes].sort((a, b) => a.time - b.time);
  const defaultTarget = node.cameraTarget ?? [0, 0.9, 0];
  const defaultFov = node.cameraFov ?? 45;

  const hasMaterialTrack = kfs.some(
    (k) => k.opacity !== undefined || k.emissiveIntensity !== undefined || k.color !== undefined
  );

  if (kfs.length === 0) {
    return {
      position: node.position,
      rotation: node.rotation,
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

  if (time <= kfs[0].time) {
    return {
      position: kfs[0].position ?? node.position,
      rotation: kfs[0].rotation ?? node.rotation,
      scale: kfs[0].scale ?? node.scale,
      opacity: kfs[0].opacity ?? node.material.opacity,
      emissiveIntensity: kfs[0].emissiveIntensity ?? node.material.emissiveIntensity,
      color: kfs[0].color ?? node.material.color,
      hasMaterialTrack,
      visible: kfs[0].visible ?? node.visible,
      cameraTarget: kfs[0].cameraTarget ?? defaultTarget,
      cameraFov: kfs[0].cameraFov ?? defaultFov,
    };
  }

  const last = kfs[kfs.length - 1];
  if (time >= last.time) {
    return {
      position: last.position ?? node.position,
      rotation: last.rotation ?? node.rotation,
      scale: last.scale ?? node.scale,
      opacity: last.opacity ?? node.material.opacity,
      emissiveIntensity: last.emissiveIntensity ?? node.material.emissiveIntensity,
      color: last.color ?? node.material.color,
      hasMaterialTrack,
      visible: last.visible ?? node.visible,
      cameraTarget: last.cameraTarget ?? defaultTarget,
      cameraFov: last.cameraFov ?? defaultFov,
    };
  }

  // Find bracketing keyframes
  let prevIdx = 0;
  for (let i = 0; i < kfs.length - 1; i++) {
    if (time >= kfs[i].time && time <= kfs[i + 1].time) {
      prevIdx = i;
      break;
    }
  }
  const prev = kfs[prevIdx];
  const next = kfs[prevIdx + 1];

  const span = Math.max(0.0001, next.time - prev.time);
  const rawAlpha = (time - prev.time) / span;
  const alpha = evaluateEasing(rawAlpha, next.easing || 'easeInOut', next.cubicBezier);

  const pA = prev.position ?? node.position;
  const pB = next.position ?? pA;
  const rA = prev.rotation ?? node.rotation;
  const rB = next.rotation ?? rA;
  const sA = prev.scale ?? node.scale;
  const sB = next.scale ?? sA;

  const opA = prev.opacity ?? node.material.opacity;
  const opB = next.opacity ?? opA;
  const emA = prev.emissiveIntensity ?? node.material.emissiveIntensity;
  const emB = next.emissiveIntensity ?? emA;
  const cA = prev.color ?? node.material.color;
  const cB = next.color ?? cA;
  let finalColor = cA;
  if (cA !== cB) {
    _colA.set(cA);
    _colB.set(cB);
    _colA.lerp(_colB, Math.max(0, Math.min(1, alpha)));
    finalColor = `#${_colA.getHexString()}`;
  }

  const tA = prev.cameraTarget ?? defaultTarget;
  const tB = next.cameraTarget ?? tA;
  const fA = prev.cameraFov ?? defaultFov;
  const fB = next.cameraFov ?? fA;

  // Smooth Catmull-Rom spline interpolation for cameras or objects with smoothPath enabled (>= 3 keyframes)
  let finalPos = lerpTuple(pA, pB, alpha);
  let finalTarget = lerpTuple(tA, tB, alpha);

  if ((node.kind === 'camera' || node.smoothPath) && kfs.length >= 3) {
    // Map segment [prevIdx -> prevIdx+1] to CatmullRomCurve3's uniform index parameter i / (N - 1)
    // so non-uniform keyframe timestamps hit exact keyframe coordinates at every keyframe time.
    const u = Math.max(0, Math.min(1, (prevIdx + alpha) / (kfs.length - 1)));

    const posSegSq =
      (pB[0] - pA[0]) * (pB[0] - pA[0]) +
      (pB[1] - pA[1]) * (pB[1] - pA[1]) +
      (pB[2] - pA[2]) * (pB[2] - pA[2]);
    if (posSegSq < 1e-8) {
      // Hold segment: avoid Catmull-Rom overshoot loop out and back
      finalPos = pA;
    } else {
      let runningPos = node.position;
      const posPts = kfs.map((k) => {
        if (k.position) runningPos = k.position;
        return new THREE.Vector3(runningPos[0], runningPos[1], runningPos[2]);
      });
      const posCurve = new THREE.CatmullRomCurve3(posPts, false, 'catmullrom', 0.5);
      const sp = posCurve.getPoint(u);
      finalPos = [sp.x, sp.y, sp.z];
    }

    if (node.kind === 'camera') {
      const tgtSegSq =
        (tB[0] - tA[0]) * (tB[0] - tA[0]) +
        (tB[1] - tA[1]) * (tB[1] - tA[1]) +
        (tB[2] - tA[2]) * (tB[2] - tA[2]);
      if (tgtSegSq < 1e-8) {
        finalTarget = tA;
      } else {
        let runningTgt = defaultTarget;
        const tgtPts = kfs.map((k) => {
          if (k.cameraTarget) runningTgt = k.cameraTarget;
          return new THREE.Vector3(runningTgt[0], runningTgt[1], runningTgt[2]);
        });
        const tgtCurve = new THREE.CatmullRomCurve3(tgtPts, false, 'catmullrom', 0.5);
        const st = tgtCurve.getPoint(u);
        finalTarget = [st.x, st.y, st.z];
      }
    }
  }

  let finalRot = interpolateRotationEuler(rA, rB, alpha);
  if (node.jointLimits) {
    finalRot = clampRotationToLimits(finalRot, node.jointLimits);
  }

  return {
    position: finalPos,
    rotation: finalRot,
    scale: lerpTuple(sA, sB, alpha),
    opacity: opA + (opB - opA) * alpha,
    emissiveIntensity: emA + (emB - emA) * alpha,
    color: finalColor,
    hasMaterialTrack,
    visible: prev.visible ?? node.visible,
    cameraTarget: finalTarget,
    cameraFov: fA + (fB - fA) * alpha,
  };
}

export type MotionPresetId =
  | 'turntable'
  | 'hover_float'
  | 'bounce_pop'
  | 'pendulum'
  | 'orbit_path'
  | 'cam_cinematic_orbit'
  | 'cam_dolly_zoom'
  | 'cam_crane_sweep';

export function generateMotionPresetKeyframes(
  node: SceneNodeMeta,
  preset: MotionPresetId,
  duration: number
): Keyframe[] {
  const [px, py, pz] = node.position;
  const [rx, ry, rz] = node.rotation;
  const [sx, sy, sz] = node.scale;
  const tgt = node.cameraTarget ?? [0, 0.9, 0];
  const [tx, ty, tz] = tgt;
  const mkId = (i: number) => `kf_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;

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
