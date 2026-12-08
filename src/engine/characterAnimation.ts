import * as THREE from 'three';
import { CharacterActionId, HumanSocketId } from '../types/studio';

export interface HumanRigRefs {
  bodyRoot: THREE.Object3D;
  upperBody: THREE.Object3D;
  head: THREE.Object3D;
  armL: THREE.Object3D;
  forearmL: THREE.Object3D;
  handL?: THREE.Object3D;
  armR: THREE.Object3D;
  forearmR: THREE.Object3D;
  handR?: THREE.Object3D;
  legL: THREE.Object3D;
  kneeL: THREE.Object3D;
  footL: THREE.Object3D;
  legR: THREE.Object3D;
  kneeR: THREE.Object3D;
  footR: THREE.Object3D;
  baseBodyY: number;
  strideScale?: number;
  armRestDropZ?: number;
  armRestDropL?: THREE.Object3D;
  forearmRestUndoL?: THREE.Object3D;
  forearmRestDropL?: THREE.Object3D;
  handRestUndoL?: THREE.Object3D;
  handRestDropL?: THREE.Object3D;
  armRestDropR?: THREE.Object3D;
  forearmRestUndoR?: THREE.Object3D;
  forearmRestDropR?: THREE.Object3D;
  handRestUndoR?: THREE.Object3D;
  handRestDropR?: THREE.Object3D;
  sockets?: Partial<Record<HumanSocketId, THREE.Group>>;
}

/**
 * Applies smooth procedural skeletal/pivot animation to a rigged realistic_human model
 * at any exact timeline time `t` (works deterministically for scrubbing & video export).
 */
function applyLipSyncOverlay(rig: HumanRigRefs, time: number, lipSyncAmp: number) {
  if (lipSyncAmp <= 0.005) return;
  const amp = Math.max(0, Math.min(1, lipSyncAmp));
  const nod = Math.sin(time * 9.2) * 0.068 * amp + amp * 0.045;
  const yaw = Math.sin(time * 3.7 + 0.6) * 0.075 * amp;
  const roll = Math.cos(time * 5.1) * 0.038 * amp;

  rig.head.rotation.x += nod;
  rig.head.rotation.y += yaw;
  rig.head.rotation.z += roll;
  rig.upperBody.rotation.x += amp * 0.022;
  rig.bodyRoot.position.y += Math.abs(Math.sin(time * 7.5)) * 0.007 * amp;

  // Gentle speaking squash/stretch pulse on head mouth region if present
  const mouth = rig.head.getObjectByName('human_mouth');
  if (mouth) {
    mouth.scale.y = 1 + amp * 1.45;
  }
}

export function applyCharacterRigAnimation(
  obj: THREE.Object3D,
  action: CharacterActionId | undefined,
  speed = 1.0,
  time = 0,
  lipSyncAmp = 0
): void {
  const rig = obj.userData.humanRig as HumanRigRefs | undefined;
  if (!rig) return;

  const act = action ?? 'none';

  // Reset to clean neutral standing pose
  rig.bodyRoot.position.y = rig.baseBodyY;
  rig.bodyRoot.rotation.set(0, 0, 0);
  rig.upperBody.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);

  const mouth = rig.head.getObjectByName('human_mouth');
  if (mouth) {
    mouth.scale.y = 1;
  }

  rig.armL.rotation.set(0, 0, -0.14);
  rig.forearmL.rotation.set(-0.18, 0, 0);
  rig.handL?.rotation.set(0, 0, 0);
  rig.armR.rotation.set(0, 0, 0.14);
  rig.forearmR.rotation.set(-0.18, 0, 0);
  rig.handR?.rotation.set(0, 0, 0);

  rig.legL.rotation.set(0, 0, 0);
  rig.kneeL.rotation.set(0, 0, 0);
  rig.footL.rotation.set(0, 0, 0);
  rig.legR.rotation.set(0, 0, 0);
  rig.kneeR.rotation.set(0, 0, 0);
  rig.footR.rotation.set(0, 0, 0);

  const isAutoRigged = rig.armRestDropZ !== undefined;
  const drop = act === 'none' ? 0 : rig.armRestDropZ ?? 0;
  if (rig.armRestDropL) rig.armRestDropL.rotation.z = drop;
  if (rig.forearmRestUndoL) rig.forearmRestUndoL.rotation.z = -drop;
  if (rig.forearmRestDropL) rig.forearmRestDropL.rotation.z = drop;
  if (rig.handRestUndoL) rig.handRestUndoL.rotation.z = -drop;
  if (rig.handRestDropL) rig.handRestDropL.rotation.z = drop;
  if (rig.armRestDropR) rig.armRestDropR.rotation.z = -drop;
  if (rig.forearmRestUndoR) rig.forearmRestUndoR.rotation.z = drop;
  if (rig.forearmRestDropR) rig.forearmRestDropR.rotation.z = -drop;
  if (rig.handRestUndoR) rig.handRestUndoR.rotation.z = drop;
  if (rig.handRestDropR) rig.handRestDropR.rotation.z = -drop;

  if (act === 'none') {
    if (isAutoRigged) {
      rig.armL.rotation.set(0, 0, 0);
      rig.forearmL.rotation.set(0, 0, 0);
      rig.armR.rotation.set(0, 0, 0);
      rig.forearmR.rotation.set(0, 0, 0);
    }
    applyLipSyncOverlay(rig, time, lipSyncAmp);
    return;
  }

  const spd = Math.max(0.2, Math.min(3.0, speed));
  const vScale = rig.strideScale ?? 1;

  if (act === 'idle') {
    const breath = Math.sin(time * 2.1 * spd);
    const sway = Math.sin(time * 0.9 * spd);
    rig.bodyRoot.position.y = rig.baseBodyY + breath * 0.008 * vScale;
    rig.upperBody.rotation.x = breath * 0.018;
    rig.upperBody.rotation.z = sway * 0.016;
    rig.head.rotation.y = Math.sin(time * 0.65 * spd) * 0.14;
    rig.head.rotation.x = Math.cos(time * 1.05 * spd) * 0.03;
    rig.armL.rotation.z = -0.14 - breath * 0.02;
    rig.armR.rotation.z = 0.14 + breath * 0.02;
    rig.armL.rotation.x = sway * 0.03;
    rig.armR.rotation.x = -sway * 0.03;
    applyLipSyncOverlay(rig, time, lipSyncAmp);
    return;
  }

  if (act === 'wave') {
    const breath = Math.sin(time * 2.2 * spd);
    const wave = Math.sin(time * 6.5 * spd);
    rig.bodyRoot.position.y = rig.baseBodyY + breath * 0.009;
    rig.upperBody.rotation.z = -0.05 + wave * 0.025;
    rig.head.rotation.z = 0.07 - wave * 0.03;
    rig.head.rotation.y = Math.sin(time * 1.2 * spd) * 0.08;

    // Right arm raised & waving naturally in front of shoulder/face (+X after Rz>pi/2 keeps arm forward +Z)
    rig.armR.rotation.set(0.24, -0.14, 2.32 + wave * 0.14);
    rig.forearmR.rotation.set(0.18, 0, 0.34 + wave * 0.36);
    rig.handR?.rotation.set(0, 0, wave * 0.22);

    // Left arm relaxed
    rig.armL.rotation.set(0.06, 0, -0.18);
    rig.forearmL.rotation.set(-0.28, 0, 0);
    applyLipSyncOverlay(rig, time, lipSyncAmp);
    return;
  }

  if (act === 'walk') {
    // Natural human stride (~1.05 full left-right cycles per second at speed 1)
    const phase = time * 1.05 * spd * Math.PI * 2;
    const sL = Math.sin(phase);
    const sR = Math.sin(phase + Math.PI);

    // Keep vertical passing stance foot planted at baseBodyY and drop slightly on wide stride
    const strideDrop = Math.abs(sL) * 0.048 * vScale;
    rig.bodyRoot.position.y = rig.baseBodyY + (1 - Math.abs(sL)) * 0.014 * vScale - strideDrop;
    // Slight forward lean & gentle pelvic roll
    rig.bodyRoot.rotation.z = sL * 0.032;
    rig.bodyRoot.rotation.y = sL * 0.055;

    // Counter-rotating shoulders/chest for natural gait
    rig.upperBody.rotation.x = 0.055;
    rig.upperBody.rotation.y = -sL * 0.11;
    rig.upperBody.rotation.z = -sL * 0.025;
    rig.head.rotation.y = sL * 0.055;
    rig.head.rotation.x = -0.03 + Math.cos(phase * 2) * 0.018;

    // Hip flexion (negative X swings leg forward in Three.js +Z forward human model)
    rig.legL.rotation.x = -sL * 0.54;
    rig.legR.rotation.x = -sR * 0.54;

    // Knee flexion (positive X bends shin backward naturally; clamped >= 0.04)
    const kneeBendL = Math.max(0.04, Math.sin(phase - 0.95) * 0.78 + 0.18);
    const kneeBendR = Math.max(0.04, Math.sin(phase + Math.PI - 0.95) * 0.78 + 0.18);
    rig.kneeL.rotation.x = kneeBendL;
    rig.kneeR.rotation.x = kneeBendR;

    // Subtle ankle heel-strike & toe-off pitch
    rig.footL.rotation.x = -Math.cos(phase) * 0.16 - kneeBendL * 0.18;
    rig.footR.rotation.x = -Math.cos(phase + Math.PI) * 0.16 - kneeBendR * 0.18;

    // Counter-phase arm swing
    rig.armL.rotation.x = sL * 0.46;
    rig.armR.rotation.x = sR * 0.46;
    rig.armL.rotation.z = -0.12;
    rig.armR.rotation.z = 0.12;
    rig.forearmL.rotation.x = -0.22 - Math.max(0, -sL) * 0.42;
    rig.forearmR.rotation.x = -0.22 - Math.max(0, -sR) * 0.42;
    applyLipSyncOverlay(rig, time, lipSyncAmp);
    return;
  }

  if (act === 'run') {
    const phase = time * 1.65 * spd * Math.PI * 2;
    const sL = Math.sin(phase);
    const sR = Math.sin(phase + Math.PI);

    const bounce = Math.abs(Math.cos(phase)) * 0.095 * vScale;
    rig.bodyRoot.position.y = rig.baseBodyY + bounce - 0.03 * vScale;
    rig.bodyRoot.rotation.z = sL * 0.045;
    rig.bodyRoot.rotation.y = sL * 0.08;

    rig.upperBody.rotation.x = 0.18;
    rig.upperBody.rotation.y = -sL * 0.18;
    rig.head.rotation.x = -0.11;
    rig.head.rotation.y = sL * 0.09;

    rig.legL.rotation.x = -sL * 0.92;
    rig.legR.rotation.x = -sR * 0.92;

    const kneeBendL = Math.max(0.12, Math.sin(phase - 1.05) * 1.25 + 0.35);
    const kneeBendR = Math.max(0.12, Math.sin(phase + Math.PI - 1.05) * 1.25 + 0.35);
    rig.kneeL.rotation.x = kneeBendL;
    rig.kneeR.rotation.x = kneeBendR;

    rig.footL.rotation.x = -Math.cos(phase) * 0.24 - kneeBendL * 0.12;
    rig.footR.rotation.x = -Math.cos(phase + Math.PI) * 0.24 - kneeBendR * 0.12;

    rig.armL.rotation.x = Math.min(0.62, Math.max(-0.92, sL * 0.78));
    rig.armR.rotation.x = Math.min(0.62, Math.max(-0.92, sR * 0.78));
    rig.armL.rotation.z = -0.16;
    rig.armR.rotation.z = 0.16;
    rig.forearmL.rotation.x = -0.95 - Math.max(0, -sL) * 0.45;
    rig.forearmR.rotation.x = -0.95 - Math.max(0, -sR) * 0.45;
    applyLipSyncOverlay(rig, time, lipSyncAmp);
    return;
  }

  if (act === 'talk') {
    const t = time * spd;
    const breath = Math.sin(t * 2.2);
    const gestA = Math.sin(t * 4.4);
    const gestB = Math.cos(t * 3.1 + 0.8);
    rig.bodyRoot.position.y = rig.baseBodyY + breath * 0.01;
    rig.upperBody.rotation.x = 0.04 + Math.sin(t * 1.9) * 0.028;
    rig.upperBody.rotation.y = Math.sin(t * 1.3) * 0.09;
    rig.upperBody.rotation.z = Math.cos(t * 1.7) * 0.025;
    rig.head.rotation.x = Math.sin(t * 3.6) * 0.075;
    rig.head.rotation.y = Math.sin(t * 1.6) * 0.14;
    rig.head.rotation.z = Math.cos(t * 2.1) * 0.045;

    // Alternating expressive open-hand presenter gestures
    rig.armR.rotation.set(-0.62 + gestA * 0.24, -0.15, 0.36 + Math.abs(gestA) * 0.16);
    rig.forearmR.rotation.set(-0.95 - gestA * 0.28, 0, -0.18 + gestB * 0.16);
    rig.handR?.rotation.set(gestA * 0.18, 0, -0.15);
    rig.armL.rotation.set(-0.54 + gestB * 0.22, 0.15, -0.34 - Math.abs(gestB) * 0.14);
    rig.forearmL.rotation.set(-0.88 - gestB * 0.26, 0, 0.18 - gestA * 0.14);
    rig.handL?.rotation.set(gestB * 0.18, 0, 0.15);
    applyLipSyncOverlay(rig, time, lipSyncAmp);
    return;
  }

  if (act === 'point') {
    const t = time * spd;
    const pulse = Math.sin(t * 3.8);
    rig.bodyRoot.position.y = rig.baseBodyY + Math.sin(t * 2.0) * 0.008;
    rig.upperBody.rotation.y = -0.18;
    rig.upperBody.rotation.x = 0.04;
    rig.head.rotation.y = 0.12 + Math.sin(t * 1.4) * 0.06;
    rig.head.rotation.x = -0.06 + pulse * 0.02;

    // Right arm extended forward & slightly up pointing at a subject/chart
    rig.armR.rotation.set(-1.38 + pulse * 0.07, -0.22, 0.58 + pulse * 0.04);
    rig.forearmR.rotation.set(-0.14 + pulse * 0.05, 0, -0.08);
    rig.handR?.rotation.set(-0.08 + pulse * 0.04, 0, 0);

    // Left arm balanced casually
    rig.armL.rotation.set(0.12, 0, -0.24);
    rig.forearmL.rotation.set(-0.48, 0, 0.12);
    applyLipSyncOverlay(rig, time, lipSyncAmp);
    return;
  }

  if (act === 'celebrate') {
    const t = time * spd;
    const hop = Math.abs(Math.sin(t * 4.8)) * 0.11;
    const pump = Math.sin(t * 4.8);
    rig.bodyRoot.position.y = rig.baseBodyY + hop;
    rig.bodyRoot.rotation.z = Math.sin(t * 2.4) * 0.04;
    rig.upperBody.rotation.x = -0.08 + pump * 0.05;
    rig.head.rotation.x = -0.14 + pump * 0.06;
    rig.head.rotation.z = Math.sin(t * 2.4) * 0.08;

    // Both arms raised high pumping in excitement (positive X keeps raised arms forward +Z, not behind head)
    rig.armR.rotation.set(0.24, -0.1, 2.42 + pump * 0.16);
    rig.forearmR.rotation.set(0.18, 0, 0.24 + Math.max(0, pump) * 0.2);
    rig.handR?.rotation.set(0, 0, pump * 0.2);
    rig.armL.rotation.set(0.24, 0.1, -(2.42 + pump * 0.16));
    rig.forearmL.rotation.set(0.18, 0, -(0.24 + Math.max(0, pump) * 0.2));
    rig.handL?.rotation.set(0, 0, -pump * 0.2);

    // Subtle knee spring
    const knee = Math.max(0, -pump) * 0.28;
    rig.legL.rotation.x = -knee * 0.5;
    rig.legR.rotation.x = -knee * 0.5;
    rig.kneeL.rotation.x = knee;
    rig.kneeR.rotation.x = knee;
    applyLipSyncOverlay(rig, time, lipSyncAmp);
    return;
  }

  if (act === 'think') {
    const t = time * spd;
    const sway = Math.sin(t * 1.1);
    rig.bodyRoot.position.y = rig.baseBodyY + Math.sin(t * 1.8) * 0.006;
    rig.upperBody.rotation.z = sway * 0.03;
    rig.upperBody.rotation.y = 0.08;
    rig.head.rotation.z = 0.14 + sway * 0.03;
    rig.head.rotation.x = 0.08 + Math.cos(t * 0.9) * 0.03;
    rig.head.rotation.y = -0.1 + Math.sin(t * 0.7) * 0.08;

    // Right hand raised thoughtfully near chin
    rig.armR.rotation.set(-1.18, -0.35, 0.26);
    rig.forearmR.rotation.set(-1.68, 0.15, -0.38);
    rig.handR?.rotation.set(-0.22, 0, 0);

    // Left arm folded across waist
    rig.armL.rotation.set(-0.42, 0.45, -0.18);
    rig.forearmL.rotation.set(-1.25, 0, 0.55);
  }

  if (act === 'work') {
    const t = time * spd;
    const swing = Math.sin(t * 3.6);
    const strike = Math.max(-1, Math.min(1, swing * 1.15));
    // Sturdy wide working stance with torso leaning with the tool swing
    rig.bodyRoot.position.y = rig.baseBodyY - 0.045 - Math.max(0, -strike) * 0.025;
    rig.upperBody.rotation.set(0.24 - strike * 0.16, -0.06 + strike * 0.05, 0);
    rig.head.rotation.set(0.18 - strike * 0.08, 0.04, 0);

    // Legs braced for working swing
    rig.legL.rotation.set(-0.26, 0, -0.06);
    rig.kneeL.rotation.set(0.32, 0, 0);
    rig.footL.rotation.set(-0.06, 0, 0);
    rig.legR.rotation.set(0.18, 0, 0.06);
    rig.kneeR.rotation.set(0.24, 0, 0);
    rig.footR.rotation.set(-0.22, 0, 0);

    const sockR = rig.sockets?.handR;
    const sockL = rig.sockets?.handL;
    const propInR = sockR?.children.find((c) => c.visible && !c.userData?.isStudioHelper);
    const propInL = sockL?.children.find((c) => c.visible && !c.userData?.isStudioHelper);
    const leftHoldsOnly = Boolean(propInL && !propInR);

    // Keep primary hand slightly toward centerline so the secondary hand reaches any elongated shaft comfortably
    const baseSwingRx = Math.max(-1.48, Math.min(-0.56, -1.08 - strike * 0.4));
    const baseForeRx = -0.78 + strike * 0.2;
    const baseHandRx = -0.16 - strike * 0.1;

    if (leftHoldsOnly) {
      rig.armL.rotation.set(baseSwingRx, 0.22, -0.06);
      rig.forearmL.rotation.set(baseForeRx, 0, 0.06);
      rig.handL?.rotation.set(baseHandRx, 0, 0);
      rig.armR.rotation.set(baseSwingRx + 0.08, -0.24, 0.1);
      rig.forearmR.rotation.set(baseForeRx + 0.08, 0, -0.1);
      rig.handR?.rotation.set(baseHandRx, 0, 0);
    } else {
      rig.armR.rotation.set(baseSwingRx, -0.22, 0.06);
      rig.forearmR.rotation.set(baseForeRx, 0, -0.06);
      rig.handR?.rotation.set(baseHandRx, 0, 0);
      rig.armL.rotation.set(baseSwingRx + 0.08, 0.24, -0.1);
      rig.forearmL.rotation.set(baseForeRx + 0.08, 0, 0.1);
      rig.handL?.rotation.set(baseHandRx, 0, 0);
    }

    // Real-time analytical 2-bone IK: snap the free hand onto the second grip point along ANY elongated handheld prop
    const activeProp = leftHoldsOnly ? propInL : propInR && !propInL ? propInR : undefined;
    const supportLocal = activeProp?.userData?.__twoHandSupportLocal as
      | [number, number, number]
      | undefined;
    if (activeProp && Array.isArray(supportLocal) && supportLocal.length >= 3) {
      const supportArm = leftHoldsOnly ? rig.armR : rig.armL;
      const supportFore = leftHoldsOnly ? rig.forearmR : rig.forearmL;
      const supportHand = leftHoldsOnly ? rig.handR : rig.handL;
      const supportSock = leftHoldsOnly ? sockR : sockL;
      const isSupportLeft = !leftHoldsOnly;

      rig.upperBody.updateMatrixWorld(true);
      const targetWorld = _ikTmpTarget
        .set(supportLocal[0], supportLocal[1], supportLocal[2])
        .applyMatrix4(activeProp.matrixWorld);
      _ikInvUpper.copy(rig.upperBody.matrixWorld).invert();
      const tgt = targetWorld.applyMatrix4(_ikInvUpper);

      const shoulder = _ikTmpShoulder.copy(supportArm.position);
      const dVec = _ikTmpDVec.copy(tgt).sub(shoulder);
      const rawDist = dVec.length();
      const L1 = Math.max(0.08, supportFore.position.length());
      const L2 = Math.max(
        0.08,
        (supportHand ? supportHand.position.length() : 0.24) +
          (supportSock ? supportSock.position.length() : 0.04)
      );

      if (rawDist > 0.02) {
        const clampedD = Math.max(
          Math.abs(L1 - L2) + 0.02,
          Math.min(L1 + L2 - 0.012, rawDist)
        );
        const dirST = _ikTmpDirST.copy(dVec).divideScalar(rawDist);
        const cosA = Math.max(
          -1,
          Math.min(1, (L1 * L1 + clampedD * clampedD - L2 * L2) / (2 * L1 * clampedD))
        );
        const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

        // Anatomically natural outward-down-back elbow pole in upperBody space
        const bendDir = _ikTmpBend
          .set(isSupportLeft ? -0.58 : 0.58, -0.55, -0.6)
          .normalize();
        bendDir.addScaledVector(dirST, -bendDir.dot(dirST));
        if (bendDir.lengthSq() < 1e-5) {
          bendDir.set(isSupportLeft ? -1 : 1, 0, 0);
        } else {
          bendDir.normalize();
        }

        const elbow = _ikTmpElbow
          .copy(shoulder)
          .addScaledVector(dirST, L1 * cosA)
          .addScaledVector(bendDir, L1 * sinA);

        const uDir = _ikTmpUDir.copy(elbow).sub(shoulder).normalize();
        _ikQUpper.setFromUnitVectors(_ikNegY, uDir);
        supportArm.quaternion.copy(_ikQUpper);

        const fDir = _ikTmpFDir.copy(tgt).sub(elbow).normalize();
        _ikQUpperInv.copy(_ikQUpper).invert();
        fDir.applyQuaternion(_ikQUpperInv).normalize();
        _ikQLower.setFromUnitVectors(_ikNegY, fDir);
        supportFore.quaternion.copy(_ikQLower);
        supportHand?.rotation.set(-0.08, 0, 0);
      }
    }
  }
  applyLipSyncOverlay(rig, time, lipSyncAmp);
}

const _ikNegY = new THREE.Vector3(0, -1, 0);
const _ikInvUpper = new THREE.Matrix4();
const _ikTmpTarget = new THREE.Vector3();
const _ikTmpShoulder = new THREE.Vector3();
const _ikTmpDVec = new THREE.Vector3();
const _ikTmpDirST = new THREE.Vector3();
const _ikTmpBend = new THREE.Vector3();
const _ikTmpElbow = new THREE.Vector3();
const _ikTmpUDir = new THREE.Vector3();
const _ikTmpFDir = new THREE.Vector3();
const _ikQUpper = new THREE.Quaternion();
const _ikQUpperInv = new THREE.Quaternion();
const _ikQLower = new THREE.Quaternion();
