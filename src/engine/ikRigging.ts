import * as THREE from 'three';
import { Vec3Tuple } from '../types/studio';
import {
  JointRotationLimits,
  clampRotationToLimits,
  quatToClosestEuler,
} from './jointConstraints';

const round4 = (n: number): number => Number((Number.isFinite(n) ? n : 0).toFixed(4));

export interface TwoBoneIkResult {
  ok: boolean;
  upperRotation: Vec3Tuple;
  lowerRotation: Vec3Tuple;
  endWorldPosition: Vec3Tuple;
  targetError: number;
}

export interface TwoBoneIkOptions {
  upperRefEuler?: Vec3Tuple;
  lowerRefEuler?: Vec3Tuple;
  upperLimits?: JointRotationLimits | null;
  lowerLimits?: JointRotationLimits | null;
}

function safeSwingQuaternion(
  fromUnit: THREE.Vector3,
  toUnit: THREE.Vector3,
  fallbackAxis: THREE.Vector3
): THREE.Quaternion {
  const dot = fromUnit.dot(toUnit);
  if (dot > 0.99999) {
    return new THREE.Quaternion();
  }
  if (dot < -0.9995) {
    const axis = fallbackAxis.clone();
    if (axis.lengthSq() < 1e-6) {
      axis.set(1, 0, 0);
    } else {
      axis.normalize();
    }
    return new THREE.Quaternion().setFromAxisAngle(axis, Math.PI);
  }
  return new THREE.Quaternion().setFromUnitVectors(fromUnit, toUnit);
}

/**
 * Computes analytical 2-bone Inverse Kinematics in world space for any parent->child joint chain
 * (e.g. Shoulder -> Elbow -> Wrist/Hand, or Hip -> Knee -> Ankle/Foot).
 * Uses minimal-twist swing transport and Euler continuity unwrapping so limbs never
 * suddenly twist 180 deg backward or suffer gimbal-lock flips across keyframes.
 */
export function solveTwoBoneIK(
  upperJoint: THREE.Object3D,
  lowerJoint: THREE.Object3D,
  endOrLength: THREE.Object3D | number,
  targetWorldPos: Vec3Tuple,
  poleWorldHint?: Vec3Tuple,
  options?: TwoBoneIkOptions
): TwoBoneIkResult {
  const fallback: TwoBoneIkResult = {
    ok: false,
    upperRotation: [round4(upperJoint.rotation.x), round4(upperJoint.rotation.y), round4(upperJoint.rotation.z)],
    lowerRotation: [round4(lowerJoint.rotation.x), round4(lowerJoint.rotation.y), round4(lowerJoint.rotation.z)],
    endWorldPosition: [targetWorldPos[0], targetWorldPos[1], targetWorldPos[2]],
    targetError: 0,
  };

  if (lowerJoint.parent !== upperJoint) {
    return fallback;
  }

  upperJoint.parent?.updateWorldMatrix(true, false);
  upperJoint.updateWorldMatrix(true, true);

  const upperPos = new THREE.Vector3();
  const lowerPos = new THREE.Vector3();
  upperJoint.getWorldPosition(upperPos);
  lowerJoint.getWorldPosition(lowerPos);

  const localBone1 = lowerJoint.position.clone();
  const len1 = upperPos.distanceTo(lowerPos);
  if (len1 < 1e-4 || localBone1.lengthSq() < 1e-8) {
    return fallback;
  }
  const localBone1Dir = localBone1.clone().normalize();

  let len2 = 0.28;
  let localBone2Dir = new THREE.Vector3(0, -1, 0);
  let endObj: THREE.Object3D | null = null;

  if (typeof endOrLength === 'number') {
    len2 = Math.max(0.02, Math.abs(endOrLength));
    const invLower = new THREE.Matrix4().copy(lowerJoint.matrixWorld).invert();
    const childBox = new THREE.Box3();
    const mBox = new THREE.Box3();
    const relMat = new THREE.Matrix4();
    let hasChildGeo = false;
    lowerJoint.traverse((ch) => {
      const m = ch as THREE.Mesh;
      if (m.isMesh && !m.userData?.isHelperMesh && m.geometry) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) {
          relMat.multiplyMatrices(invLower, m.matrixWorld);
          mBox.copy(m.geometry.boundingBox).applyMatrix4(relMat);
          childBox.union(mBox);
          hasChildGeo = true;
        }
      }
    });
    if (hasChildGeo && !childBox.isEmpty()) {
      const center = new THREE.Vector3();
      childBox.getCenter(center);
      if (center.lengthSq() > 1e-6) {
        localBone2Dir.copy(center).normalize();
      }
    }
  } else if (endOrLength) {
    endObj = endOrLength;
    const endPos = new THREE.Vector3();
    endObj.getWorldPosition(endPos);
    const measured = lowerPos.distanceTo(endPos);
    if (measured > 1e-4) {
      len2 = measured;
    }
    if (endObj.parent === lowerJoint && endObj.position.lengthSq() > 1e-8) {
      localBone2Dir = endObj.position.clone().normalize();
    } else {
      const invLower = new THREE.Matrix4().copy(lowerJoint.matrixWorld).invert();
      const endInLower = endPos.clone().applyMatrix4(invLower);
      if (endInLower.lengthSq() > 1e-8) {
        localBone2Dir = endInLower.normalize();
      }
    }
  }

  const target = new THREE.Vector3(targetWorldPos[0], targetWorldPos[1], targetWorldPos[2]);
  const toTarget = target.clone().sub(upperPos);
  const rawDist = toTarget.length();
  const minReach = Math.abs(len1 - len2) + 0.005;
  const maxReach = len1 + len2 - 0.005;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist > 1e-5 ? rawDist : maxReach));
  const unitAT = rawDist > 1e-5 ? toTarget.clone().normalize() : new THREE.Vector3(0, -1, 0);

  // Law of cosines for triangle (len1, len2, dist)
  const cosA = THREE.MathUtils.clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const angleA = Math.acos(cosA);

  // Determine orthogonal bend direction from pole hint or current elbow direction
  const bendDir = new THREE.Vector3();
  if (poleWorldHint) {
    const poleVec = new THREE.Vector3(poleWorldHint[0], poleWorldHint[1], poleWorldHint[2]).sub(upperPos);
    bendDir.copy(poleVec).addScaledVector(unitAT, -poleVec.dot(unitAT));
  }
  if (bendDir.lengthSq() < 1e-6) {
    const curBone1 = lowerPos.clone().sub(upperPos);
    bendDir.copy(curBone1).addScaledVector(unitAT, -curBone1.dot(unitAT));
  }
  if (bendDir.lengthSq() < 1e-6) {
    // Fallback bend direction perpendicular to target vector (natural downward/backward elbow)
    const fallbackAxis = Math.abs(unitAT.y) < 0.88 ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 0, -1);
    bendDir.copy(fallbackAxis).addScaledVector(unitAT, -fallbackAxis.dot(unitAT));
  }
  bendDir.normalize();

  // planeNormal = unitAT x bendDir => (planeNormal x unitAT) = bendDir
  const planeNormal = new THREE.Vector3().crossVectors(unitAT, bendDir);
  if (planeNormal.lengthSq() < 1e-8) {
    planeNormal.set(1, 0, 0);
  } else {
    planeNormal.normalize();
  }

  const upperDirWorld = unitAT.clone().applyAxisAngle(planeNormal, angleA).normalize();
  const solvedElbowWorld = upperPos.clone().addScaledVector(upperDirWorld, len1);
  const solvedEndWorld = upperPos.clone().addScaledVector(unitAT, dist);
  const lowerDirWorld = solvedEndWorld.clone().sub(solvedElbowWorld).normalize();

  // Compute Upper Joint local rotation in its parent space using minimal-twist swing transport
  const parentWorldMat = upperJoint.parent ? upperJoint.parent.matrixWorld : new THREE.Matrix4();
  const parentWorldQuat = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  parentWorldMat.decompose(_p, parentWorldQuat, _s);
  const parentQuatInv = parentWorldQuat.clone().invert();

  const upperDirInParent = upperDirWorld.clone().applyQuaternion(parentQuatInv).normalize();
  const planeNormalInParent = planeNormal.clone().applyQuaternion(parentQuatInv).normalize();

  const prevUpperRef: Vec3Tuple = options?.upperRefEuler ?? [
    upperJoint.rotation.x,
    upperJoint.rotation.y,
    upperJoint.rotation.z,
  ];
  const prevUpperQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(prevUpperRef[0], prevUpperRef[1], prevUpperRef[2], 'XYZ')
  );
  const curDirInParent = localBone1Dir.clone().applyQuaternion(prevUpperQuat).normalize();
  const swingUpper = safeSwingQuaternion(curDirInParent, upperDirInParent, planeNormalInParent);
  const finalUpperQuat = swingUpper.multiply(prevUpperQuat);

  let upperEuler = quatToClosestEuler(finalUpperQuat, prevUpperRef);
  if (options?.upperLimits) {
    upperEuler = clampRotationToLimits(upperEuler, options.upperLimits);
  }
  upperJoint.rotation.set(upperEuler[0], upperEuler[1], upperEuler[2]);
  upperJoint.updateWorldMatrix(true, false);

  // Compute Lower Joint local rotation in upperJoint's updated world space
  const upperWorldQuat = new THREE.Quaternion();
  upperJoint.matrixWorld.decompose(_p, upperWorldQuat, _s);
  const upperQuatInv = upperWorldQuat.clone().invert();
  const lowerDirInUpper = lowerDirWorld.clone().applyQuaternion(upperQuatInv).normalize();
  const planeNormalInUpper = planeNormal.clone().applyQuaternion(upperQuatInv).normalize();

  const prevLowerRef: Vec3Tuple = options?.lowerRefEuler ?? [
    lowerJoint.rotation.x,
    lowerJoint.rotation.y,
    lowerJoint.rotation.z,
  ];
  const prevLowerQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(prevLowerRef[0], prevLowerRef[1], prevLowerRef[2], 'XYZ')
  );
  const curDir2InUpper = localBone2Dir.clone().applyQuaternion(prevLowerQuat).normalize();
  const swingLower = safeSwingQuaternion(curDir2InUpper, lowerDirInUpper, planeNormalInUpper);
  const finalLowerQuat = swingLower.multiply(prevLowerQuat);

  let lowerEuler = quatToClosestEuler(finalLowerQuat, prevLowerRef);
  if (options?.lowerLimits) {
    lowerEuler = clampRotationToLimits(lowerEuler, options.lowerLimits);
  }
  lowerJoint.rotation.set(lowerEuler[0], lowerEuler[1], lowerEuler[2]);
  lowerJoint.updateWorldMatrix(true, true);

  const actualEndWorld = new THREE.Vector3();
  if (endObj) {
    endObj.getWorldPosition(actualEndWorld);
  } else {
    lowerJoint.getWorldPosition(actualEndWorld);
    actualEndWorld.addScaledVector(lowerDirWorld, len2);
  }

  return {
    ok: true,
    upperRotation: [round4(upperJoint.rotation.x), round4(upperJoint.rotation.y), round4(upperJoint.rotation.z)],
    lowerRotation: [round4(lowerJoint.rotation.x), round4(lowerJoint.rotation.y), round4(lowerJoint.rotation.z)],
    endWorldPosition: [round4(actualEndWorld.x), round4(actualEndWorld.y), round4(actualEndWorld.z)],
    targetError: round4(actualEndWorld.distanceTo(target)),
  };
}

/**
 * Rotates `obj` in its parent's frame so its `localForwardAxis` points directly toward `targetWorldPos`,
 * preserving twist & Euler continuity relative to `obj`'s current rotation.
 */
export function aimObjectAxisAtWorld(
  obj: THREE.Object3D,
  targetWorldPos: Vec3Tuple,
  localForwardAxis: Vec3Tuple = [0, 0, 1],
  refEuler?: Vec3Tuple
): Vec3Tuple {
  obj.parent?.updateWorldMatrix(true, false);
  obj.updateWorldMatrix(true, false);

  const originWorld = new THREE.Vector3();
  obj.getWorldPosition(originWorld);
  const targetWorld = new THREE.Vector3(targetWorldPos[0], targetWorldPos[1], targetWorldPos[2]);
  const dirWorld = targetWorld.sub(originWorld);
  if (dirWorld.lengthSq() < 1e-8) {
    return [round4(obj.rotation.x), round4(obj.rotation.y), round4(obj.rotation.z)];
  }
  dirWorld.normalize();

  const parentWorldQuat = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  if (obj.parent) {
    obj.parent.matrixWorld.decompose(_p, parentWorldQuat, _s);
  }
  const dirLocal = dirWorld.clone().applyQuaternion(parentWorldQuat.invert()).normalize();
  const fwd = new THREE.Vector3(localForwardAxis[0], localForwardAxis[1], localForwardAxis[2]);
  if (fwd.lengthSq() < 1e-8) fwd.set(0, 0, 1);
  fwd.normalize();

  const ref: Vec3Tuple = refEuler ?? [obj.rotation.x, obj.rotation.y, obj.rotation.z];
  const prevQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(ref[0], ref[1], ref[2], 'XYZ')
  );
  const curFwd = fwd.clone().applyQuaternion(prevQuat).normalize();
  const fallbackAxis = Math.abs(curFwd.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const swing = safeSwingQuaternion(curFwd, dirLocal, fallbackAxis);
  const q = swing.multiply(prevQuat);
  const solved = quatToClosestEuler(q, ref);
  obj.rotation.set(solved[0], solved[1], solved[2]);
  obj.updateWorldMatrix(true, true);
  return solved;
}
