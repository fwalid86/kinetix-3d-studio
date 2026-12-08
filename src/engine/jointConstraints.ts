import * as THREE from 'three';
import { SceneNodeMeta, Vec3Tuple } from '../types/studio';

export interface JointRotationLimits {
  min: Vec3Tuple;
  max: Vec3Tuple;
}

export type LimbRole =
  | 'shoulder'
  | 'elbow'
  | 'wrist'
  | 'hip'
  | 'knee'
  | 'head'
  | 'torso'
  | 'none';

export interface AnimationSanityIssue {
  severity: 'warn' | 'info';
  code:
    | 'animation_hyperextension'
    | 'animation_twist_jump'
    | 'animation_backwards_facing'
    | 'animation_hinge_overrotate';
  nodeId: string;
  nodeName: string;
  message: string;
}

export type ForwardAxisId = '+z' | '-z' | '+x' | '-x';

export function computePathFacingYaw(
  dx: number,
  dz: number,
  forwardAxis: ForwardAxisId = '+z'
): number {
  const baseYaw = Math.atan2(dx, dz); // yaw for +Z forward
  switch (forwardAxis) {
    case '-z':
      return baseYaw + Math.PI;
    case '+x':
      return baseYaw - Math.PI / 2;
    case '-x':
      return baseYaw + Math.PI / 2;
    case '+z':
    default:
      return baseYaw;
  }
}

const FORWARD_AXIS_BY_ASSET: Record<string, ForwardAxisId> = {
  realistic_human: '+z',
  sports_coupe: '+z',
  cinema_camera: '+z',
  sailboat: '+z',
  explainer_arrow_3d: '+x',
};

const MECHANICAL_HINGE_RE =
  /\b(pintu|door|jendela|window|kap|hood|bagasi|trunk|tutup|lid|flap|palang|barrier|gerbang|gate|rahang|jaw)\b/i;

const round4 = (n: number): number => Number((Number.isFinite(n) ? n : 0).toFixed(4));

const CONTINUOUS_SPIN_RE =
  /roda|wheel|tire|ban|rotor|propeller|baling|blade|turbin|kipas|fan|gear|gir|cog|jarum|clock_hand|planet|orbit|turntable|spinner|roller|drum|pulley|katrol/i;

const SHOULDER_RE = /\b(bahu|shoulder|upper_?arm|lengan_?atas)\b|(?:lengan|arm)(?!.*(?:bawah|forearm|siku|elbow))/i;
const ELBOW_RE = /\b(siku|elbow|forearm|lengan_?bawah)\b/i;
const WRIST_RE = /\b(wrist|pergelangan|hand|tangan)\b(?!.*(?:lengan|arm))/i;
const HIP_RE = /\b(paha|thigh|hip|pinggul)\b/i;
const KNEE_RE = /\b(lutut|knee|betis|shin)\b/i;
const HEAD_RE = /\b(kepala|head|leher|neck)\b/i;
const TORSO_RE = /\b(torso|badan|dada|chest|spine|punggung|pinggang|waist)\b/i;

const _qTmp = new THREE.Quaternion();
const _eTmp = new THREE.Euler(0, 0, 0, 'XYZ');

/**
 * Wraps an angle delta into [-PI, PI] relative to a reference angle.
 */
export function wrapAngleNear(angle: number, reference: number): number {
  let a = Number.isFinite(angle) ? angle : 0;
  const r = Number.isFinite(reference) ? reference : 0;
  while (a - r > Math.PI) a -= Math.PI * 2;
  while (a - r < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Unwraps an XYZ Euler angle (including its gimbal-equivalent [x+pi, pi-y, z+pi] twin)
 * to minimize squared angular distance from `refEuler`.
 */
export function unwrapEulerClosestTo(
  euler: Vec3Tuple,
  refEuler: Vec3Tuple
): Vec3Tuple {
  const cand1: Vec3Tuple = [
    wrapAngleNear(euler[0], refEuler[0]),
    wrapAngleNear(euler[1], refEuler[1]),
    wrapAngleNear(euler[2], refEuler[2]),
  ];
  const cand2: Vec3Tuple = [
    wrapAngleNear(euler[0] + Math.PI, refEuler[0]),
    wrapAngleNear(Math.PI - euler[1], refEuler[1]),
    wrapAngleNear(euler[2] + Math.PI, refEuler[2]),
  ];

  const d1 =
    (cand1[0] - refEuler[0]) ** 2 +
    (cand1[1] - refEuler[1]) ** 2 +
    (cand1[2] - refEuler[2]) ** 2;
  const d2 =
    (cand2[0] - refEuler[0]) ** 2 +
    (cand2[1] - refEuler[1]) ** 2 +
    (cand2[2] - refEuler[2]) ** 2;

  const chosen = d2 < d1 ? cand2 : cand1;
  return [round4(chosen[0]), round4(chosen[1]), round4(chosen[2])];
}

/**
 * Converts a Three.js Quaternion to XYZ Euler unwrapped closest to `refEuler`.
 */
export function quatToClosestEuler(
  quat: THREE.Quaternion,
  refEuler: Vec3Tuple = [0, 0, 0]
): Vec3Tuple {
  _eTmp.setFromQuaternion(quat, 'XYZ');
  return unwrapEulerClosestTo([_eTmp.x, _eTmp.y, _eTmp.z], refEuler);
}

/**
 * Detects whether a pair of Euler keyframes represents an intentional continuous single-axis spin
 * (such as a wheel, propeller, rotor, gear, or turntable rotating > 190 deg around one primary axis).
 */
export function isSingleAxisSpinSegment(rA: Vec3Tuple, rB: Vec3Tuple): boolean {
  const dx = Math.abs(rB[0] - rA[0]);
  const dy = Math.abs(rB[1] - rA[1]);
  const dz = Math.abs(rB[2] - rA[2]);
  const spinThreshold = Math.PI * 1.05; // ~189 deg
  const minorMax = 0.35;

  if (dx > spinThreshold && dy < minorMax && dz < minorMax) return true;
  if (dy > spinThreshold && dx < minorMax && dz < minorMax) return true;
  if (dz > spinThreshold && dx < minorMax && dy < minorMax) return true;
  return false;
}

/**
 * Returns true if the node is intended to spin continuously (wheels, rotors, gears, turntables, etc.).
 */
export function isContinuousSpinNode(node: SceneNodeMeta): boolean {
  if (node.jointLimits) return false;
  if (node.assetKey === 'luxury_clock' || node.assetKey === 'wind_turbine') return true;
  if (CONTINUOUS_SPIN_RE.test(node.name)) return true;

  const kfs = [...node.keyframes]
    .filter((k) => Array.isArray(k.rotation))
    .sort((a, b) => a.time - b.time);
  for (let i = 0; i < kfs.length - 1; i++) {
    const rA = kfs[i].rotation!;
    const rB = kfs[i + 1].rotation!;
    if (isSingleAxisSpinSegment(rA, rB)) {
      return true;
    }
  }
  return false;
}

export function inferLimbRole(node: SceneNodeMeta): LimbRole {
  if (!node.parentId) return 'none';
  if (CONTINUOUS_SPIN_RE.test(node.name)) return 'none';
  const name = node.name.trim();
  if (ELBOW_RE.test(name)) return 'elbow';
  if (SHOULDER_RE.test(name)) return 'shoulder';
  if (WRIST_RE.test(name)) return 'wrist';
  if (KNEE_RE.test(name)) return 'knee';
  if (HIP_RE.test(name)) return 'hip';
  if (HEAD_RE.test(name)) return 'head';
  if (TORSO_RE.test(name)) return 'torso';
  return 'none';
}

export function inferArticulatedJointLimits(
  node: SceneNodeMeta,
  localBoneDir?: Vec3Tuple
): JointRotationLimits | null {
  if (node.jointLimits) {
    return {
      min: [
        Math.min(node.jointLimits.min[0], node.jointLimits.max[0]),
        Math.min(node.jointLimits.min[1], node.jointLimits.max[1]),
        Math.min(node.jointLimits.min[2], node.jointLimits.max[2]),
      ],
      max: [
        Math.max(node.jointLimits.min[0], node.jointLimits.max[0]),
        Math.max(node.jointLimits.min[1], node.jointLimits.max[1]),
        Math.max(node.jointLimits.min[2], node.jointLimits.max[2]),
      ],
    };
  }
  if (isContinuousSpinNode(node)) return null;

  const isHangingLimb = !localBoneDir || localBoneDir[1] < -0.35;
  const role = inferLimbRole(node);
  switch (role) {
    case 'shoulder':
      if (!isHangingLimb) return null;
      // Hanging -Y arm in +Z-forward rig: negative X lifts forward, positive X swings slightly back
      return {
        min: [-2.65, -1.45, -2.75],
        max: [0.85, 1.45, 2.75],
      };
    case 'elbow':
      if (!isHangingLimb) return null;
      // Forearm bends forward (-X) or inward (Z when raised), never hyperextends backward
      return {
        min: [-2.55, -1.25, -1.35],
        max: [0.28, 1.25, 1.35],
      };
    case 'wrist':
      return {
        min: [-1.4, -1.25, -1.15],
        max: [1.4, 1.25, 1.15],
      };
    case 'hip':
      if (!isHangingLimb) return null;
      return {
        min: [-2.05, -0.85, -1.25],
        max: [0.95, 0.85, 1.25],
      };
    case 'knee':
      if (!isHangingLimb) return null;
      // Knee bends backward (+X), never snaps forward
      return {
        min: [-0.15, -0.35, -0.35],
        max: [2.45, 0.35, 0.35],
      };
    case 'head':
      return {
        min: [-0.75, -1.35, -0.65],
        max: [0.75, 1.35, 0.65],
      };
    case 'torso':
      return {
        min: [-0.9, -1.05, -0.65],
        max: [1.05, 1.05, 0.65],
      };
    case 'none':
    default:
      return null;
  }
}

export function clampRotationToLimits(
  rot: Vec3Tuple,
  limits: JointRotationLimits
): Vec3Tuple {
  return [
    round4(Math.max(limits.min[0], Math.min(limits.max[0], rot[0]))),
    round4(Math.max(limits.min[1], Math.min(limits.max[1], rot[1]))),
    round4(Math.max(limits.min[2], Math.min(limits.max[2], rot[2]))),
  ];
}

/**
 * Infers the primary rest bone direction in local space from an Object3D's child geometry or child joints.
 * Defaults to (0, -1, 0) for hanging limbs.
 */
export function inferLocalBoneDirection(obj: THREE.Object3D | undefined): Vec3Tuple {
  if (!obj) return [0, -1, 0];
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  const box = new THREE.Box3();
  const mBox = new THREE.Box3();
  const rel = new THREE.Matrix4();
  let hasGeo = false;

  const walkGeo = (cur: THREE.Object3D, isRoot: boolean) => {
    if (!isRoot && (!cur.visible || cur.userData?.isHelperMesh)) return;
    const m = cur as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox) {
        rel.multiplyMatrices(inv, m.matrixWorld);
        mBox.copy(m.geometry.boundingBox).applyMatrix4(rel);
        box.union(mBox);
        hasGeo = true;
      }
    }
    for (const ch of cur.children) {
      walkGeo(ch, false);
    }
  };
  walkGeo(obj, true);

  if (hasGeo && !box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    if (center.lengthSq() > 1e-4) {
      center.normalize();
      return [round4(center.x), round4(center.y), round4(center.z)];
    }
  }

  // Fallback for bare joint groups: infer from child joint/object offsets
  const childOffset = new THREE.Vector3();
  let childCount = 0;
  for (const ch of obj.children) {
    if (!ch.visible || ch.userData?.isHelperMesh || ch.userData?.isAutoSocket) continue;
    if (ch.position.lengthSq() > 1e-4) {
      childOffset.add(ch.position);
      childCount++;
    }
  }
  if (childCount > 0 && childOffset.lengthSq() > 1e-4) {
    childOffset.normalize();
    return [round4(childOffset.x), round4(childOffset.y), round4(childOffset.z)];
  }
  return [0, -1, 0];
}

/**
 * Guards an anatomical limb rotation against physically impossible poses
 * (e.g. an arm raised over the shoulder and tilting backward behind the head/spine,
 * or an elbow/knee bending the wrong direction due to inverted sign or Euler order).
 */
export function guardLimbPose3D(
  rot: Vec3Tuple,
  role: LimbRole,
  localBoneDir: Vec3Tuple,
  refEuler?: Vec3Tuple
): Vec3Tuple {
  if (role === 'none') return rot;

  // Check hanging-limb geometry convention (primary axis pointing downward -Y)
  const isHangingLimb = localBoneDir[1] < -0.55;
  if (!isHangingLimb) {
    return rot;
  }

  if (role === 'shoulder') {
    const baseVec = new THREE.Vector3(localBoneDir[0], localBoneDir[1], localBoneDir[2]).normalize();
    const eul = new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ');
    const dir = baseVec.clone().applyEuler(eul).normalize();

    let fixed = false;
    // Case 1: Arm raised above horizontal (dir.y > 0.05) AND pointing noticeably behind head/back (dir.z < -0.22)
    // This commonly occurs from Rz(>90deg) + negative Rx, or from Rx < -180deg.
    if (dir.y > 0.05 && dir.z < -0.22) {
      if (dir.z < -0.35) {
        // Mirror Z forward so the raised arm stays naturally in front of the shoulder/face
        dir.z = Math.min(0.55, Math.abs(dir.z) * 0.55);
      } else {
        dir.z = -0.18;
      }
      dir.normalize();
      fixed = true;
    } else if (dir.y <= 0.05 && dir.z < -0.62) {
      // Case 2: Arm swinging > 38 deg behind the spine (often an inverted +Rx sign intended for forward raise)
      if (dir.z < -0.82) {
        dir.z = Math.abs(dir.z) * 0.78;
      } else {
        dir.z = -0.58;
      }
      dir.normalize();
      fixed = true;
    }

    if (fixed) {
      // Reconstruct clean minimal-twist rotation toward corrected 3D limb direction
      const swingQ = new THREE.Quaternion().setFromUnitVectors(baseVec, dir);
      // Preserve gentle axial Y twist within safe limits
      const safeYaw = THREE.MathUtils.clamp(rot[1], -0.9, 0.9);
      const yawQ = new THREE.Quaternion().setFromAxisAngle(baseVec, safeYaw);
      const combined = swingQ.multiply(yawQ);
      return quatToClosestEuler(combined, refEuler ?? [0, 0, 0]);
    }
  }

  if (role === 'elbow') {
    // If elbow is bent strongly backward (+X > 0.55), reflect to forward flexion (-X)
    if (rot[0] > 0.55) {
      return [round4(-Math.min(2.4, rot[0])), rot[1], rot[2]];
    }
  }

  if (role === 'knee') {
    // If knee is bent strongly forward (-X < -0.45), reflect to natural backward knee flexion (+X)
    if (rot[0] < -0.45) {
      return [round4(Math.min(2.35, -rot[0])), rot[1], rot[2]];
    }
  }

  return rot;
}

/**
 * Sanitizes a single rotation tuple for a node using joint limits, anatomical 3D limb guards,
 * and shortest-arc Euler unwrapping (unless the node is a continuous spinner).
 */
export function sanitizeJointRotation(
  rawRot: Vec3Tuple,
  node: SceneNodeMeta,
  prevRefRot?: Vec3Tuple,
  localBoneDir: Vec3Tuple = [0, -1, 0]
): Vec3Tuple {
  let rot: Vec3Tuple = [
    Number.isFinite(rawRot[0]) ? rawRot[0] : 0,
    Number.isFinite(rawRot[1]) ? rawRot[1] : 0,
    Number.isFinite(rawRot[2]) ? rawRot[2] : 0,
  ];

  const continuousSpin = isContinuousSpinNode(node);
  const role = inferLimbRole(node);
  const limits = inferArticulatedJointLimits(node, localBoneDir);

  // Unwrap against previous rotation first for non-spinning nodes so [-pi, pi] continuity holds
  if (!continuousSpin) {
    const ref = prevRefRot ?? [0, 0, 0];
    if (prevRefRot) {
      rot = unwrapEulerClosestTo(rot, ref);
    } else if (
      Math.abs(rot[0]) > Math.PI ||
      Math.abs(rot[1]) > Math.PI ||
      Math.abs(rot[2]) > Math.PI
    ) {
      rot = unwrapEulerClosestTo(rot, [0, 0, 0]);
    }
  }

  if (role !== 'none') {
    rot = guardLimbPose3D(rot, role, localBoneDir, prevRefRot);
  }

  if (limits) {
    rot = clampRotationToLimits(rot, limits);
  }

  return [round4(rot[0]), round4(rot[1]), round4(rot[2])];
}

/**
 * Sanitizes a node's base rotation and full chronological keyframe rotation sequence in-place
 * to prevent impossible hyperextensions, 180-deg gimbal flips, or backward-twisting limbs.
 */
export function sanitizeNodeRotationSequence(
  node: SceneNodeMeta,
  getObject?: (id: string) => THREE.Object3D | undefined
): void {
  const continuousSpin = isContinuousSpinNode(node);
  if (continuousSpin) return;

  const obj = getObject?.(node.id);
  const localBoneDir = inferLocalBoneDirection(obj);

  node.rotation = sanitizeJointRotation(node.rotation, node, undefined, localBoneDir);

  if (node.keyframes.length === 0) return;

  const sorted = [...node.keyframes].sort((a, b) => a.time - b.time);
  let prevRot: Vec3Tuple = [...node.rotation];
  for (const kf of sorted) {
    if (!kf.rotation) continue;
    kf.rotation = sanitizeJointRotation(kf.rotation, node, prevRot, localBoneDir);
    prevRot = kf.rotation;
  }
  node.keyframes = sorted;
}

/**
 * Runs rotation sanitization across all nodes in a scene.
 */
export function sanitizeAllArticulatedNodeAnimations(
  nodes: SceneNodeMeta[],
  getObject?: (id: string) => THREE.Object3D | undefined
): void {
  for (const node of nodes) {
    sanitizeNodeRotationSequence(node, getObject);
  }
}

/**
 * Inspects scene nodes and keyframes for unnatural joint hyperextensions or excessive twist jumps
 * so diagnostics & Visual QA can surface and repair them.
 */
export function runAnimationSanityDiagnostics(
  nodes: SceneNodeMeta[],
  _duration: number,
  getObject?: (id: string) => THREE.Object3D | undefined
): AnimationSanityIssue[] {
  const issues: AnimationSanityIssue[] = [];

  for (const node of nodes) {
    if (!node.visible || node.kind === 'camera' || node.kind === 'light') continue;
    if (isContinuousSpinNode(node)) continue;

    const role = inferLimbRole(node);
    const localBoneDir = inferLocalBoneDirection(getObject?.(node.id));
    const limits = inferArticulatedJointLimits(node, localBoneDir);
    const isHangingLimb = localBoneDir[1] < -0.55;

    const rotSamples: Array<{ timeLabel: string; rot: Vec3Tuple }> = [
      { timeLabel: 'pose dasar', rot: node.rotation },
      ...node.keyframes
        .filter((k) => Array.isArray(k.rotation))
        .map((k) => ({ timeLabel: `t=${k.time.toFixed(2)}s`, rot: k.rotation! })),
    ];

    let flaggedHyper = false;
    for (const sample of rotSamples) {
      if (flaggedHyper) break;
      const [rx, ry, rz] = sample.rot;

      if (limits) {
        const eps = 0.08;
        if (
          rx < limits.min[0] - eps ||
          rx > limits.max[0] + eps ||
          ry < limits.min[1] - eps ||
          ry > limits.max[1] + eps ||
          rz < limits.min[2] - eps ||
          rz > limits.max[2] + eps
        ) {
          issues.push({
            severity: 'warn',
            code: 'animation_hyperextension',
            nodeId: node.id,
            nodeName: node.name,
            message: `Sendi "${node.name}" pada ${sample.timeLabel} memiliki rotasi ekstrem (${rx.toFixed(2)}, ${ry.toFixed(2)}, ${rz.toFixed(2)}) melebihi batas wajar.`,
          });
          flaggedHyper = true;
          break;
        }
      }

      if (role === 'shoulder' && isHangingLimb) {
        const baseVec = new THREE.Vector3(localBoneDir[0], localBoneDir[1], localBoneDir[2]).normalize();
        const dir = baseVec.clone().applyEuler(new THREE.Euler(rx, ry, rz, 'XYZ')).normalize();
        if ((dir.y > 0.05 && dir.z < -0.28) || dir.z < -0.68) {
          issues.push({
            severity: 'warn',
            code: 'animation_hyperextension',
            nodeId: node.id,
            nodeName: node.name,
            message: `Lengan "${node.name}" pada ${sample.timeLabel} terangkat/terputar terlalu jauh ke belakang badan (z=${dir.z.toFixed(2)}).`,
          });
          flaggedHyper = true;
          break;
        }
      }
    }

    // Check consecutive keyframes for > 195 deg multi-axis twist jumps on articulated child parts
    if (node.parentId && node.keyframes.length >= 2) {
      const kfs = [...node.keyframes]
        .filter((k) => Array.isArray(k.rotation))
        .sort((a, b) => a.time - b.time);
      for (let i = 0; i < kfs.length - 1; i++) {
        const rA = kfs[i].rotation!;
        const rB = kfs[i + 1].rotation!;
        const maxDelta = Math.max(
          Math.abs(rB[0] - rA[0]),
          Math.abs(rB[1] - rA[1]),
          Math.abs(rB[2] - rA[2])
        );
        if (maxDelta > Math.PI * 1.08 && !isSingleAxisSpinSegment(rA, rB)) {
          issues.push({
            severity: 'warn',
            code: 'animation_twist_jump',
            nodeId: node.id,
            nodeName: node.name,
            message: `Sendi "${node.name}" melompat ${((maxDelta * 180) / Math.PI).toFixed(0)}° antara t=${kfs[i].time.toFixed(2)}s dan t=${kfs[i + 1].time.toFixed(2)}s (berpotensi memutar terbalik).`,
          });
          break;
        }
      }
    }

    // Check mechanical hinge parts (doors, hoods, lids, gates, jaws) for over-rotation (> 165 deg)
    if (!flaggedHyper && MECHANICAL_HINGE_RE.test(node.name) && !node.jointLimits) {
      const baseR = rotSamples[0].rot;
      for (const sample of rotSamples.slice(1)) {
        const maxSwing = Math.max(
          Math.abs(sample.rot[0] - baseR[0]),
          Math.abs(sample.rot[1] - baseR[1]),
          Math.abs(sample.rot[2] - baseR[2])
        );
        if (maxSwing > 2.88) {
          issues.push({
            severity: 'warn',
            code: 'animation_hinge_overrotate',
            nodeId: node.id,
            nodeName: node.name,
            message: `Engsel "${node.name}" berputar ${((maxSwing * 180) / Math.PI).toFixed(0)}° pada ${sample.timeLabel} (melebihi batas bukaan wajar engsel).`,
          });
          break;
        }
      }
    }

    // Check forward-oriented root assets for walking/driving backwards or sideways (anti-moonwalk)
    const fwdAxis = FORWARD_AXIS_BY_ASSET[node.assetKey];
    if (!node.parentId && fwdAxis && !node.lookAtTargetId) {
      const posKfs = [...node.keyframes]
        .filter((k) => Array.isArray(k.position))
        .sort((a, b) => a.time - b.time);
      const rotKfs = [...node.keyframes]
        .filter((k) => Array.isArray(k.rotation))
        .sort((a, b) => a.time - b.time);

      const getYawAt = (t: number): number => {
        if (rotKfs.length === 0) return node.rotation[1];
        if (t <= rotKfs[0].time) return rotKfs[0].rotation![1];
        const last = rotKfs[rotKfs.length - 1];
        if (t >= last.time) return last.rotation![1];
        for (let r = 0; r < rotKfs.length - 1; r++) {
          if (t >= rotKfs[r].time && t <= rotKfs[r + 1].time) {
            const span = Math.max(1e-4, rotKfs[r + 1].time - rotKfs[r].time);
            const alpha = (t - rotKfs[r].time) / span;
            const y0 = rotKfs[r].rotation![1];
            const y1 = wrapAngleNear(rotKfs[r + 1].rotation![1], y0);
            return y0 + (y1 - y0) * alpha;
          }
        }
        return node.rotation[1];
      };

      for (let i = 0; i < posKfs.length - 1; i++) {
        const pA = posKfs[i].position!;
        const pB = posKfs[i + 1].position!;
        const dx = pB[0] - pA[0];
        const dz = pB[2] - pA[2];
        const horizDist = Math.hypot(dx, dz);
        if (horizDist < 0.9) continue;
        const expectedYaw = computePathFacingYaw(dx, dz, fwdAxis);
        const midTime = (posKfs[i].time + posKfs[i + 1].time) * 0.5;
        const actualYaw = getYawAt(midTime);
        const errRad = Math.abs(wrapAngleNear(actualYaw, expectedYaw) - expectedYaw);
        if (errRad > 1.4) {
          const errDeg = Math.round((errRad * 180) / Math.PI);
          issues.push({
            severity: 'warn',
            code: 'animation_backwards_facing',
            nodeId: node.id,
            nodeName: node.name,
            message: `Objek "${node.name}" bergerak ${horizDist.toFixed(1)}m tetapi arah hadap melenceng ~${errDeg}° dari arah gerak (t=${posKfs[i].time.toFixed(1)}s–${posKfs[i + 1].time.toFixed(1)}s). Gunakan obj.autoAlignFacingToPath().`,
          });
          break;
        }
      }
    }
  }

  return issues.slice(0, 12);
}
