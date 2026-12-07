import * as THREE from 'three';
import { Vec3Tuple } from '../types/studio';

const round4 = (n: number): number => Number((Number.isFinite(n) ? n : 0).toFixed(4));

export interface TwoBoneIkResult {
  ok: boolean;
  upperRotation: Vec3Tuple;
  lowerRotation: Vec3Tuple;
  endWorldPosition: Vec3Tuple;
  targetError: number;
}

/**
 * Computes analytical 2-bone Inverse Kinematics in world space for any parent->child joint chain
 * (e.g. Shoulder -> Elbow -> Wrist/Hand, or Hip -> Knee -> Ankle/Foot).
 * Preserves parent transforms and mutates `upperJoint.rotation` and `lowerJoint.rotation`
 * to match the solved local XYZ Euler angles.
 */
export function solveTwoBoneIK(
  upperJoint: THREE.Object3D,
  lowerJoint: THREE.Object3D,
  endOrLength: THREE.Object3D | number,
  targetWorldPos: Vec3Tuple,
  poleWorldHint?: Vec3Tuple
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
    // Infer bone2 axis from lowerJoint's first visible child mesh if present (works for horizontal/custom mechanical arms)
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
  const minReach = Math.abs(len1 - len2) + 0.002;
  const maxReach = len1 + len2 - 0.002;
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
    // Fallback bend direction perpendicular to target vector (prefer backward/upward natural elbow)
    const fallbackAxis = Math.abs(unitAT.z) < 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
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

  // Compute Upper Joint local rotation in its parent space
  const parentWorldMat = upperJoint.parent ? upperJoint.parent.matrixWorld : new THREE.Matrix4();
  const parentWorldQuat = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  parentWorldMat.decompose(_p, parentWorldQuat, _s);
  const parentQuatInv = parentWorldQuat.clone().invert();

  const upperDirInParent = upperDirWorld.clone().applyQuaternion(parentQuatInv).normalize();
  const bendDirInParent = bendDir.clone().applyQuaternion(parentQuatInv).normalize();

  // Build orthonormal basis for upperJoint so localBone1Dir maps to upperDirInParent
  // and keep local twist aligned cleanly with the bend plane
  const alignQuat1 = new THREE.Quaternion().setFromUnitVectors(localBone1Dir, upperDirInParent);
  // Stabilize twist around upperDirInParent using current local Z or X reference
  const refLocal = Math.abs(localBone1Dir.z) < 0.85 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  const curTwistAxis = refLocal.clone().applyQuaternion(alignQuat1);
  const curTwistOrtho = curTwistAxis.clone().addScaledVector(upperDirInParent, -curTwistAxis.dot(upperDirInParent));
  const desiredTwistOrtho = bendDirInParent.clone().addScaledVector(upperDirInParent, -bendDirInParent.dot(upperDirInParent));
  let finalUpperQuat = alignQuat1;
  if (curTwistOrtho.lengthSq() > 1e-6 && desiredTwistOrtho.lengthSq() > 1e-6) {
    curTwistOrtho.normalize();
    desiredTwistOrtho.normalize();
    const twistFix = new THREE.Quaternion().setFromUnitVectors(curTwistOrtho, desiredTwistOrtho);
    finalUpperQuat = twistFix.multiply(alignQuat1);
  }

  const upperEuler = new THREE.Euler().setFromQuaternion(finalUpperQuat, 'XYZ');
  upperJoint.rotation.set(upperEuler.x, upperEuler.y, upperEuler.z);
  upperJoint.updateWorldMatrix(true, false);

  // Compute Lower Joint local rotation in upperJoint's updated world space
  const upperWorldQuat = new THREE.Quaternion();
  upperJoint.matrixWorld.decompose(_p, upperWorldQuat, _s);
  const upperQuatInv = upperWorldQuat.clone().invert();
  const lowerDirInUpper = lowerDirWorld.clone().applyQuaternion(upperQuatInv).normalize();

  const lowerQuat = new THREE.Quaternion().setFromUnitVectors(localBone2Dir, lowerDirInUpper);
  const lowerEuler = new THREE.Euler().setFromQuaternion(lowerQuat, 'XYZ');
  lowerJoint.rotation.set(lowerEuler.x, lowerEuler.y, lowerEuler.z);
  lowerJoint.updateWorldMatrix(true, true);

  let actualEndWorld = new THREE.Vector3();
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
 * Rotates `obj` in its parent's frame so its `localForwardAxis` points directly toward `targetWorldPos`.
 */
export function aimObjectAxisAtWorld(
  obj: THREE.Object3D,
  targetWorldPos: Vec3Tuple,
  localForwardAxis: Vec3Tuple = [0, 0, 1]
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

  const q = new THREE.Quaternion().setFromUnitVectors(fwd, dirLocal);
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  obj.rotation.set(e.x, e.y, e.z);
  obj.updateWorldMatrix(true, true);
  return [round4(obj.rotation.x), round4(obj.rotation.y), round4(obj.rotation.z)];
}
