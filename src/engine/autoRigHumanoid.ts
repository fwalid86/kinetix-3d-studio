import * as THREE from 'three';
import { HumanRigRefs, applyCharacterRigAnimation } from './characterAnimation';
import { CharacterActionId, StudioMaterialConfig } from '../types/studio';
import { GlbFrontAxis } from './glbLibraryClient';

export interface AutoRigOptions {
  frontAxis?: GlbFrontAxis;
  initialAction?: CharacterActionId;
  initialSpeed?: number;
  initialTime?: number;
}

export interface AutoRigResult {
  ok: boolean;
  meshCount: number;
  vertexCount: number;
  detectedPose: 't-pose' | 'a-pose' | 'arms-down';
  height: number;
  rig: HumanRigRefs;
}

export interface SplitPartEntry {
  name: string;
  mesh: THREE.Mesh;
  center: [number, number, number];
  materialConfig: Partial<StudioMaterialConfig>;
}

const BONE_IDX = {
  bodyRoot: 0,
  upperBody: 1,
  head: 2,
  armL: 3,
  forearmL: 4,
  handL: 5,
  armR: 6,
  forearmR: 7,
  handR: 8,
  legL: 9,
  kneeL: 10,
  footL: 11,
  legR: 12,
  kneeR: 13,
  footR: 14,
} as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function pointSegmentDistance(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  if (abLenSq < 1e-8) {
    return Math.hypot(apx, apy, apz);
  }
  const t = clamp((apx * abx + apy * aby + apz * abz) / abLenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  return Math.hypot(px - cx, py - cy, pz - cz);
}

export function collectOwnRenderableMeshes(rootObj: THREE.Object3D): THREE.Mesh[] {
  const list: THREE.Mesh[] = [];
  const walk = (cur: THREE.Object3D, isRoot: boolean) => {
    if (!isRoot && cur.userData?.nodeId) return;
    const m = cur as THREE.Mesh;
    if (m.isMesh && !m.userData?.isHelperMesh && m.geometry) {
      list.push(m);
    }
    for (const ch of cur.children) {
      walk(ch, false);
    }
  };
  walk(rootObj, true);
  return list;
}

function extractMaterialSummary(mat: THREE.Material | THREE.Material[]): Partial<StudioMaterialConfig> {
  const primary = Array.isArray(mat) ? mat[0] : mat;
  if (!primary) return {};
  const std = primary as THREE.MeshStandardMaterial;
  const out: Partial<StudioMaterialConfig> = {};
  if (std.color && typeof std.color.getHexString === 'function') {
    out.color = `#${std.color.getHexString()}`;
  }
  if (typeof std.roughness === 'number' && Number.isFinite(std.roughness)) {
    out.roughness = clamp(std.roughness, 0.04, 1);
  }
  if (typeof std.metalness === 'number' && Number.isFinite(std.metalness)) {
    out.metalness = clamp(std.metalness, 0, 1);
  }
  if (std.emissive && typeof std.emissive.getHexString === 'function') {
    out.emissive = `#${std.emissive.getHexString()}`;
  }
  if (typeof std.emissiveIntensity === 'number' && Number.isFinite(std.emissiveIntensity)) {
    out.emissiveIntensity = std.emissiveIntensity;
  }
  if (typeof std.opacity === 'number' && Number.isFinite(std.opacity)) {
    out.opacity = clamp(std.opacity, 0.05, 1);
  }
  const phys = primary as THREE.MeshPhysicalMaterial;
  if (typeof phys.clearcoat === 'number' && Number.isFinite(phys.clearcoat)) {
    out.clearcoat = clamp(phys.clearcoat, 0, 1);
  }
  if (typeof phys.transmission === 'number' && Number.isFinite(phys.transmission)) {
    out.transmission = clamp(phys.transmission, 0, 1);
  }
  out.wireframe = Boolean(std.wireframe);
  out.flatShading = Boolean(std.flatShading);
  out.doubleSided = primary.side === THREE.DoubleSide;
  return out;
}

function cloneMaterialSafely(mat: THREE.Material | THREE.Material[]): THREE.Material | THREE.Material[] {
  if (Array.isArray(mat)) {
    return mat.map((m) => (m && typeof m.clone === 'function' ? m.clone() : m));
  }
  return mat && typeof mat.clone === 'function' ? mat.clone() : mat;
}

/**
 * Automatically converts any static upright humanoid mesh/multi-mesh into a smooth
 * 15-bone SkinnedMesh rigged with HumanRigRefs so walk/run/idle/wave/talk/celebrate work.
 */
export function autoRigStaticHumanoid(
  hostObj: THREE.Object3D,
  options?: AutoRigOptions
): AutoRigResult | null {
  if (!hostObj) return null;

  // If already auto-rigged, restore original static meshes first so re-rigging is idempotent
  if (hostObj.userData.__autoRigApplied) {
    removeAutoRigHumanoid(hostObj);
  }

  const origMeshes = collectOwnRenderableMeshes(hostObj);
  if (origMeshes.length === 0) return null;

  hostObj.updateMatrixWorld(true);
  const invHost = new THREE.Matrix4().copy(hostObj.matrixWorld).invert();

  // Optional front-axis alignment into +Z forward for models exported facing -Z/+X/-X
  const frontAxis: GlbFrontAxis = options?.frontAxis ?? '+z';
  const yawFix =
    frontAxis === '-z'
      ? Math.PI
      : frontAxis === '+x'
      ? -Math.PI / 2
      : frontAxis === '-x'
      ? Math.PI / 2
      : 0;
  const frontMat = new THREE.Matrix4().makeRotationY(yawFix);

  // Clone geometries transformed into hostObj's local space (+Z aligned)
  const preparedMeshes: Array<{
    name: string;
    geometry: THREE.BufferGeometry;
    material: THREE.Material | THREE.Material[];
  }> = [];

  const bounds = new THREE.Box3();
  const tmpV = new THREE.Vector3();
  const sampleVerts: Array<[number, number, number]> = [];
  let totalVertices = 0;

  for (const origMesh of origMeshes) {
    const geo = origMesh.geometry.clone();
    // Strip stale skin attributes if any
    if (geo.getAttribute('skinIndex')) geo.deleteAttribute('skinIndex');
    if (geo.getAttribute('skinWeight')) geo.deleteAttribute('skinWeight');

    const relMat = new THREE.Matrix4().multiplyMatrices(invHost, origMesh.matrixWorld);
    if (yawFix !== 0) {
      relMat.premultiply(frontMat);
    }
    geo.applyMatrix4(relMat);
    if (!geo.getAttribute('normal')) {
      geo.computeVertexNormals();
    }
    geo.computeBoundingBox();

    const posAttr = geo.getAttribute('position');
    if (!posAttr || posAttr.count === 0) {
      geo.dispose();
      continue;
    }

    totalVertices += posAttr.count;
    const step = Math.max(1, Math.floor(posAttr.count / 6000));
    for (let i = 0; i < posAttr.count; i++) {
      tmpV.fromBufferAttribute(posAttr, i);
      bounds.expandByPoint(tmpV);
      if (i % step === 0 && sampleVerts.length < 18000) {
        sampleVerts.push([tmpV.x, tmpV.y, tmpV.z]);
      }
    }

    preparedMeshes.push({
      name: origMesh.name || `Mesh_${preparedMeshes.length + 1}`,
      geometry: geo,
      material: cloneMaterialSafely(origMesh.material),
    });
  }

  if (preparedMeshes.length === 0 || bounds.isEmpty()) {
    preparedMeshes.forEach((p) => p.geometry.dispose());
    return null;
  }

  const size = new THREE.Vector3();
  const boxCenter = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(boxCenter);

  const H = Math.max(0.1, size.y);
  const minY = bounds.min.y;
  const centerX = boxCenter.x;
  const centerZ = boxCenter.z;

  // Analyze leg separation in lower body [0.10H .. 0.44H]
  let legAbsXSum = 0;
  let legSampleCount = 0;
  for (const [vx, vy] of sampleVerts) {
    const t = (vy - minY) / H;
    if (t >= 0.1 && t <= 0.44) {
      const ax = Math.abs(vx - centerX);
      if (ax > 0.015 * H) {
        legAbsXSum += ax;
        legSampleCount += 1;
      }
    }
  }
  const legHalfSpan = clamp(
    legSampleCount > 8 ? legAbsXSum / legSampleCount : 0.1 * H,
    0.055 * H,
    0.22 * H
  );

  // Analyze arm span & T-pose vs A-pose vs Arms-down in upper body [0.42H .. 0.88H]
  let armMaxAbsX = 0;
  for (const [vx, vy] of sampleVerts) {
    const t = (vy - minY) / H;
    if (t >= 0.42 && t <= 0.88) {
      const ax = Math.abs(vx - centerX);
      if (ax > armMaxAbsX) armMaxAbsX = ax;
    }
  }

  let outerYSum = 0;
  let outerYCount = 0;
  let innerCoreMaxX = 0;
  for (const [vx, vy] of sampleVerts) {
    const t = (vy - minY) / H;
    const ax = Math.abs(vx - centerX);
    if (t >= 0.42 && t <= 0.88 && ax > Math.max(0.18 * H, armMaxAbsX * 0.65)) {
      outerYSum += vy;
      outerYCount += 1;
    }
    if (t >= 0.56 && t <= 0.7 && ax < 0.22 * H) {
      if (ax > innerCoreMaxX) innerCoreMaxX = ax;
    }
  }

  const avgOuterY = outerYCount > 4 ? outerYSum / outerYCount : minY + 0.58 * H;
  const avgOuterT = (avgOuterY - minY) / H;

  const pelvisY = minY + 0.5 * H;
  const chestBaseY = minY + 0.52 * H;
  const neckY = minY + 0.81 * H;
  const hipY = minY + 0.49 * H;
  const kneeY = minY + 0.27 * H;
  const ankleY = minY + 0.06 * H;
  const shoulderY = minY + 0.77 * H;

  const shoulderHalfX = clamp(
    innerCoreMaxX > 0.08 * H ? innerCoreMaxX * 0.82 : 0.125 * H,
    0.09 * H,
    0.18 * H
  );

  let detectedPose: 't-pose' | 'a-pose' | 'arms-down' = 'arms-down';
  let elbowAbsX = shoulderHalfX + 0.03 * H;
  let elbowY = minY + 0.61 * H;
  let wristAbsX = shoulderHalfX + 0.04 * H;
  let wristY = minY + 0.47 * H;
  let armDropAngleZ = 0;

  if (armMaxAbsX > 0.26 * H && avgOuterT > 0.71) {
    detectedPose = 't-pose';
    wristAbsX = clamp(armMaxAbsX * 0.84, shoulderHalfX + 0.14 * H, armMaxAbsX);
    wristY = clamp(avgOuterY, minY + 0.68 * H, minY + 0.84 * H);
    elbowAbsX = (shoulderHalfX + wristAbsX) * 0.5;
    elbowY = (shoulderY + wristY) * 0.5;
    armDropAngleZ = Math.atan2(elbowAbsX - shoulderHalfX, -(elbowY - shoulderY));
  } else if (armMaxAbsX > 0.21 * H && avgOuterT > 0.48) {
    detectedPose = 'a-pose';
    wristAbsX = clamp(armMaxAbsX * 0.86, shoulderHalfX + 0.1 * H, armMaxAbsX);
    wristY = clamp(avgOuterY, minY + 0.46 * H, minY + 0.71 * H);
    elbowAbsX = (shoulderHalfX + wristAbsX) * 0.5;
    elbowY = (shoulderY + wristY) * 0.5;
    armDropAngleZ = Math.atan2(elbowAbsX - shoulderHalfX, -(elbowY - shoulderY));
  } else {
    detectedPose = 'arms-down';
    armDropAngleZ = 0;
  }

  // Joint coordinates in hostObj local space
  const jShoulderL: [number, number, number] = [centerX - shoulderHalfX, shoulderY, centerZ];
  const jElbowL: [number, number, number] = [centerX - elbowAbsX, elbowY, centerZ];
  const jWristL: [number, number, number] = [centerX - wristAbsX, wristY, centerZ];

  const jShoulderR: [number, number, number] = [centerX + shoulderHalfX, shoulderY, centerZ];
  const jElbowR: [number, number, number] = [centerX + elbowAbsX, elbowY, centerZ];
  const jWristR: [number, number, number] = [centerX + wristAbsX, wristY, centerZ];

  const jHipL: [number, number, number] = [centerX - legHalfSpan, hipY, centerZ];
  const jKneeL: [number, number, number] = [centerX - legHalfSpan, kneeY, centerZ];
  const jAnkleL: [number, number, number] = [centerX - legHalfSpan, ankleY, centerZ];

  const jHipR: [number, number, number] = [centerX + legHalfSpan, hipY, centerZ];
  const jKneeR: [number, number, number] = [centerX + legHalfSpan, kneeY, centerZ];
  const jAnkleR: [number, number, number] = [centerX + legHalfSpan, ankleY, centerZ];

  const jHeadTop: [number, number, number] = [centerX, minY + H, centerZ];
  const jFootSoleL: [number, number, number] = [centerX - legHalfSpan, minY, centerZ + 0.06 * H];
  const jFootSoleR: [number, number, number] = [centerX + legHalfSpan, minY, centerZ + 0.06 * H];

  // Assign smooth anatomical skin weights for every vertex across all prepared meshes
  const shoulderBoundary = shoulderHalfX * 0.88;
  const transitionHalf = 0.038 * H;

  for (const pm of preparedMeshes) {
    const geo = pm.geometry;
    const posAttr = geo.getAttribute('position');
    const count = posAttr.count;
    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const dx = vx - centerX;
      const absDx = Math.abs(dx);
      const t = (vy - minY) / H;

      // Accumulate candidate weights into 15 bone slots
      const w = new Float32Array(15);

      const isArmRegion =
        detectedPose === 'arms-down'
          ? t >= 0.42 && t <= 0.85 && absDx > shoulderBoundary
          : t >= 0.44 && t <= 0.90 && absDx > shoulderBoundary;

      if (isArmRegion) {
        const isLeft = dx < 0;
        const shoulder = isLeft ? jShoulderL : jShoulderR;
        const elbow = isLeft ? jElbowL : jElbowR;
        const wrist = isLeft ? jWristL : jWristR;
        const idxArm = isLeft ? BONE_IDX.armL : BONE_IDX.armR;
        const idxFore = isLeft ? BONE_IDX.forearmL : BONE_IDX.forearmR;
        const idxHand = isLeft ? BONE_IDX.handL : BONE_IDX.handR;

        // Soft blend with upperBody right at shoulder seam
        const armBlend = smoothstep(shoulderBoundary, shoulderBoundary + transitionHalf * 1.4, absDx);
        w[BONE_IDX.upperBody] = (1 - armBlend) * 0.85;

        const dArm = pointSegmentDistance(vx, vy, vz, shoulder[0], shoulder[1], shoulder[2], elbow[0], elbow[1], elbow[2]);
        const dFore = pointSegmentDistance(vx, vy, vz, elbow[0], elbow[1], elbow[2], wrist[0], wrist[1], wrist[2]);
        const wristTipX = isLeft ? wrist[0] - 0.1 * H : wrist[0] + 0.1 * H;
        const wristTipY = detectedPose === 'arms-down' ? wrist[1] - 0.1 * H : wrist[1];
        const dHand = pointSegmentDistance(vx, vy, vz, wrist[0], wrist[1], wrist[2], wristTipX, wristTipY, wrist[2]);

        const sigma = Math.max(0.025 * H, 0.03);
        const wA = Math.exp(-(dArm * dArm) / (2 * sigma * sigma));
        const wF = Math.exp(-(dFore * dFore) / (2 * sigma * sigma));
        const wH = Math.exp(-(dHand * dHand) / (2 * sigma * sigma));
        const armSum = wA + wF + wH + 1e-6;
        w[idxArm] = armBlend * (wA / armSum);
        w[idxFore] = armBlend * (wF / armSum);
        w[idxHand] = armBlend * (wH / armSum);
      } else if (t < 0.52) {
        // Legs + Pelvis region: strictly partition Left (dx <= 0) vs Right (dx > 0) to avoid leg webbing
        const isLeft = dx <= 0;
        const idxLeg = isLeft ? BONE_IDX.legL : BONE_IDX.legR;
        const idxKnee = isLeft ? BONE_IDX.kneeL : BONE_IDX.kneeR;
        const idxFoot = isLeft ? BONE_IDX.footL : BONE_IDX.footR;

        if (t >= 0.45) {
          // Hip-to-pelvis blend
          const pelvisW = smoothstep(0.45, 0.52, t);
          w[BONE_IDX.bodyRoot] = pelvisW;
          w[idxLeg] = 1 - pelvisW;
        } else if (t >= 0.29) {
          w[idxLeg] = 1;
        } else if (t >= 0.24) {
          // Smooth knee bend zone
          const thighW = smoothstep(0.24, 0.30, t);
          w[idxLeg] = thighW;
          w[idxKnee] = 1 - thighW;
        } else if (t >= 0.08) {
          w[idxKnee] = 1;
        } else if (t >= 0.04) {
          // Ankle transition
          const shinW = smoothstep(0.04, 0.085, t);
          w[idxKnee] = shinW;
          w[idxFoot] = 1 - shinW;
        } else {
          w[idxFoot] = 1;
        }
        // Subtle safety distance hint for foot/sole
        void jHipL;
        void jKneeL;
        void jAnkleL;
        void jHeadTop;
        void jFootSoleL;
        void jFootSoleR;
      } else if (t >= 0.79) {
        // Neck & Head region
        const headW = smoothstep(0.78, 0.84, t);
        w[BONE_IDX.head] = headW;
        w[BONE_IDX.upperBody] = 1 - headW;
      } else {
        // Torso / Chest / Waist
        const upperW = smoothstep(0.50, 0.58, t);
        w[BONE_IDX.upperBody] = upperW;
        w[BONE_IDX.bodyRoot] = 1 - upperW;
      }

      // Pick top 4 bone weights & normalize so sum === 1
      const ranked: Array<{ idx: number; weight: number }> = [];
      for (let b = 0; b < 15; b++) {
        if (w[b] > 1e-4) {
          ranked.push({ idx: b, weight: w[b] });
        }
      }
      if (ranked.length === 0) {
        ranked.push({ idx: BONE_IDX.bodyRoot, weight: 1 });
      }
      ranked.sort((a, b) => b.weight - a.weight);
      const top4 = ranked.slice(0, 4);
      let sum = 0;
      for (const item of top4) sum += item.weight;
      if (sum <= 1e-6) sum = 1;

      for (let k = 0; k < 4; k++) {
        const entry = top4[k];
        skinIndices[i * 4 + k] = entry ? entry.idx : 0;
        skinWeights[i * 4 + k] = entry ? entry.weight / sum : 0;
      }
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  }

  // Backup existing direct children of hostObj cleanly so Auto-Rig can be undone / turned off
  const originalChildren = [...hostObj.children];
  hostObj.userData.__autoRigOriginalChildren = originalChildren;
  for (const ch of originalChildren) {
    hostObj.remove(ch);
  }

  // Build 15-bone hierarchy + clean world-axis wrapper pivots for T-pose/A-pose arms
  const bodyRoot = new THREE.Bone();
  bodyRoot.name = 'autoRig_bodyRoot';
  bodyRoot.position.set(centerX, pelvisY, centerZ);
  hostObj.add(bodyRoot);

  const upperBody = new THREE.Bone();
  upperBody.name = 'autoRig_upperBody';
  upperBody.position.set(0, chestBaseY - pelvisY, 0);
  bodyRoot.add(upperBody);

  const head = new THREE.Bone();
  head.name = 'autoRig_head';
  head.position.set(0, neckY - chestBaseY, 0);
  upperBody.add(head);

  // Left Arm chain
  const armL = new THREE.Group();
  armL.name = 'autoRig_armL_pivot';
  armL.position.set(jShoulderL[0] - centerX, jShoulderL[1] - chestBaseY, jShoulderL[2] - centerZ);
  upperBody.add(armL);

  const armRestDropL = new THREE.Group();
  armL.add(armRestDropL);

  const armBoneL = new THREE.Bone();
  armBoneL.name = 'autoRig_armL';
  armRestDropL.add(armBoneL);

  const forearmRestUndoL = new THREE.Group();
  forearmRestUndoL.position.set(
    jElbowL[0] - jShoulderL[0],
    jElbowL[1] - jShoulderL[1],
    jElbowL[2] - jShoulderL[2]
  );
  armBoneL.add(forearmRestUndoL);

  const forearmL = new THREE.Group();
  forearmL.name = 'autoRig_forearmL_pivot';
  forearmRestUndoL.add(forearmL);

  const forearmRestDropL = new THREE.Group();
  forearmL.add(forearmRestDropL);

  const forearmBoneL = new THREE.Bone();
  forearmBoneL.name = 'autoRig_forearmL';
  forearmRestDropL.add(forearmBoneL);

  const handRestUndoL = new THREE.Group();
  handRestUndoL.position.set(
    jWristL[0] - jElbowL[0],
    jWristL[1] - jElbowL[1],
    jWristL[2] - jElbowL[2]
  );
  forearmBoneL.add(handRestUndoL);

  const handL = new THREE.Group();
  handL.name = 'autoRig_handL_pivot';
  handRestUndoL.add(handL);

  const handRestDropL = new THREE.Group();
  handL.add(handRestDropL);

  const handBoneL = new THREE.Bone();
  handBoneL.name = 'autoRig_handL';
  handRestDropL.add(handBoneL);

  // Right Arm chain
  const armR = new THREE.Group();
  armR.name = 'autoRig_armR_pivot';
  armR.position.set(jShoulderR[0] - centerX, jShoulderR[1] - chestBaseY, jShoulderR[2] - centerZ);
  upperBody.add(armR);

  const armRestDropR = new THREE.Group();
  armR.add(armRestDropR);

  const armBoneR = new THREE.Bone();
  armBoneR.name = 'autoRig_armR';
  armRestDropR.add(armBoneR);

  const forearmRestUndoR = new THREE.Group();
  forearmRestUndoR.position.set(
    jElbowR[0] - jShoulderR[0],
    jElbowR[1] - jShoulderR[1],
    jElbowR[2] - jShoulderR[2]
  );
  armBoneR.add(forearmRestUndoR);

  const forearmR = new THREE.Group();
  forearmR.name = 'autoRig_forearmR_pivot';
  forearmRestUndoR.add(forearmR);

  const forearmRestDropR = new THREE.Group();
  forearmR.add(forearmRestDropR);

  const forearmBoneR = new THREE.Bone();
  forearmBoneR.name = 'autoRig_forearmR';
  forearmRestDropR.add(forearmBoneR);

  const handRestUndoR = new THREE.Group();
  handRestUndoR.position.set(
    jWristR[0] - jElbowR[0],
    jWristR[1] - jElbowR[1],
    jWristR[2] - jElbowR[2]
  );
  forearmBoneR.add(handRestUndoR);

  const handR = new THREE.Group();
  handR.name = 'autoRig_handR_pivot';
  handRestUndoR.add(handR);

  const handRestDropR = new THREE.Group();
  handR.add(handRestDropR);

  const handBoneR = new THREE.Bone();
  handBoneR.name = 'autoRig_handR';
  handRestDropR.add(handBoneR);

  // Left Leg chain
  const legL = new THREE.Bone();
  legL.name = 'autoRig_legL';
  legL.position.set(jHipL[0] - centerX, jHipL[1] - pelvisY, jHipL[2] - centerZ);
  bodyRoot.add(legL);

  const kneeL = new THREE.Bone();
  kneeL.name = 'autoRig_kneeL';
  kneeL.position.set(jKneeL[0] - jHipL[0], jKneeL[1] - jHipL[1], jKneeL[2] - jHipL[2]);
  legL.add(kneeL);

  const footL = new THREE.Bone();
  footL.name = 'autoRig_footL';
  footL.position.set(jAnkleL[0] - jKneeL[0], jAnkleL[1] - jKneeL[1], jAnkleL[2] - jKneeL[2]);
  kneeL.add(footL);

  // Right Leg chain
  const legR = new THREE.Bone();
  legR.name = 'autoRig_legR';
  legR.position.set(jHipR[0] - centerX, jHipR[1] - pelvisY, jHipR[2] - centerZ);
  bodyRoot.add(legR);

  const kneeR = new THREE.Bone();
  kneeR.name = 'autoRig_kneeR';
  kneeR.position.set(jKneeR[0] - jHipR[0], jKneeR[1] - jHipR[1], jKneeR[2] - jHipR[2]);
  legR.add(kneeR);

  const footR = new THREE.Bone();
  footR.name = 'autoRig_footR';
  footR.position.set(jAnkleR[0] - jKneeR[0], jAnkleR[1] - jKneeR[1], jAnkleR[2] - jKneeR[2]);
  kneeR.add(footR);

  // Sockets so handheld props/hats also work on auto-rigged characters
  const handRSocket = new THREE.Group();
  handRSocket.name = 'socket_handR';
  handBoneR.add(handRSocket);
  const handLSocket = new THREE.Group();
  handLSocket.name = 'socket_handL';
  handBoneL.add(handLSocket);
  const headSocket = new THREE.Group();
  headSocket.name = 'socket_head';
  headSocket.position.set(0, Math.max(0.15, (minY + H) - neckY), 0);
  head.add(headSocket);
  const backSocket = new THREE.Group();
  backSocket.name = 'socket_back';
  backSocket.position.set(0, 0.18 * H, -0.1 * H);
  upperBody.add(backSocket);
  const chestSocket = new THREE.Group();
  chestSocket.name = 'socket_chest';
  chestSocket.position.set(0, 0.18 * H, 0.1 * H);
  upperBody.add(chestSocket);

  const bones: THREE.Bone[] = [
    bodyRoot,
    upperBody,
    head,
    armBoneL,
    forearmBoneL,
    handBoneL,
    armBoneR,
    forearmBoneR,
    handBoneR,
    legL,
    kneeL,
    footL,
    legR,
    kneeR,
    footR,
  ];

  // Create SkinnedMesh(es) directly under hostObj in rest pose, then bind skeleton
  const rigContainer = new THREE.Group();
  rigContainer.name = 'autoRig_skinnedContainer';
  hostObj.add(rigContainer);

  hostObj.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();

  const createdMeshes: THREE.SkinnedMesh[] = [];
  for (const pm of preparedMeshes) {
    const sm = new THREE.SkinnedMesh(pm.geometry, pm.material);
    sm.name = pm.name;
    sm.castShadow = true;
    sm.receiveShadow = true;
    rigContainer.add(sm);
    sm.updateMatrixWorld(true);
    sm.bind(skeleton, sm.matrixWorld);
    createdMeshes.push(sm);
  }

  const rigRefs: HumanRigRefs = {
    bodyRoot,
    upperBody,
    head,
    armL,
    forearmL,
    handL,
    armR,
    forearmR,
    handR,
    legL,
    kneeL,
    footL,
    legR,
    kneeR,
    footR,
    baseBodyY: bodyRoot.position.y,
    strideScale: clamp(H / 1.8, 0.35, 3.0),
    armRestDropZ: armDropAngleZ,
    armRestDropL,
    forearmRestUndoL,
    forearmRestDropL,
    handRestUndoL,
    handRestDropL,
    armRestDropR,
    forearmRestUndoR,
    forearmRestDropR,
    handRestUndoR,
    handRestDropR,
    sockets: {
      handR: handRSocket,
      handL: handLSocket,
      head: headSocket,
      back: backSocket,
      chest: chestSocket,
    },
  };

  hostObj.userData.humanRig = rigRefs;
  hostObj.userData.__autoRigApplied = true;
  hostObj.userData.__autoRigContainer = rigContainer;
  hostObj.userData.__autoRigRootBone = bodyRoot;
  hostObj.userData.__autoRigSkeleton = skeleton;
  hostObj.userData.__autoRigMeshes = createdMeshes;

  if (options?.initialAction) {
    applyCharacterRigAnimation(
      hostObj,
      options.initialAction,
      options.initialSpeed ?? 1,
      options.initialTime ?? 0
    );
  }

  return {
    ok: true,
    meshCount: createdMeshes.length,
    vertexCount: totalVertices,
    detectedPose,
    height: Number(H.toFixed(2)),
    rig: rigRefs,
  };
}

export function removeAutoRigHumanoid(hostObj: THREE.Object3D): boolean {
  if (!hostObj || !hostObj.userData.__autoRigApplied) return false;

  const rigContainer = hostObj.userData.__autoRigContainer as THREE.Object3D | undefined;
  const rootBone = hostObj.userData.__autoRigRootBone as THREE.Object3D | undefined;
  const skeleton = hostObj.userData.__autoRigSkeleton as THREE.Skeleton | undefined;
  const skinnedMeshes = hostObj.userData.__autoRigMeshes as THREE.SkinnedMesh[] | undefined;

  if (skinnedMeshes) {
    for (const sm of skinnedMeshes) {
      sm.geometry?.dispose?.();
      const mats = Array.isArray(sm.material) ? sm.material : [sm.material];
      mats.forEach((m) => m?.dispose?.());
    }
  }
  skeleton?.dispose?.();
  if (rigContainer && rigContainer.parent === hostObj) hostObj.remove(rigContainer);
  if (rootBone && rootBone.parent === hostObj) hostObj.remove(rootBone);

  const origChildren = hostObj.userData.__autoRigOriginalChildren as THREE.Object3D[] | undefined;
  if (Array.isArray(origChildren)) {
    for (const ch of origChildren) {
      hostObj.add(ch);
    }
  }

  delete hostObj.userData.humanRig;
  delete hostObj.userData.__autoRigApplied;
  delete hostObj.userData.__autoRigContainer;
  delete hostObj.userData.__autoRigRootBone;
  delete hostObj.userData.__autoRigSkeleton;
  delete hostObj.userData.__autoRigMeshes;
  delete hostObj.userData.__autoRigOriginalChildren;
  return true;
}

function readAttrToFloat32Array(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  targetItemSize = attr.itemSize
): Float32Array {
  const count = attr.count;
  const out = new Float32Array(count * targetItemSize);
  for (let i = 0; i < count; i++) {
    const base = i * targetItemSize;
    if (targetItemSize >= 1) out[base] = attr.getX(i);
    if (targetItemSize >= 2) out[base + 1] = attr.getY(i);
    if (targetItemSize >= 3) out[base + 2] = attr.getZ(i);
    if (targetItemSize >= 4) out[base + 3] = attr.getW(i);
  }
  return out;
}

function unpackGeometryToStandardFloat32(geo: THREE.BufferGeometry): void {
  const standardAttrs: Array<{ name: string; expectedSize?: number }> = [
    { name: 'position', expectedSize: 3 },
    { name: 'normal', expectedSize: 3 },
    { name: 'uv', expectedSize: 2 },
    { name: 'uv1', expectedSize: 2 },
    { name: 'color' },
  ];
  const keepNames = new Set(standardAttrs.map((a) => a.name));

  for (const attrName of Object.keys(geo.attributes)) {
    if (!keepNames.has(attrName)) {
      // Remove tangent / bone / custom interleaved or quantized attributes that break applyMatrix4 or winding flips
      geo.deleteAttribute(attrName);
      continue;
    }
    const attr = geo.getAttribute(attrName);
    if (!attr) continue;
    const isInterleaved = Boolean((attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute);
    const isNormalized = Boolean(attr.normalized);
    const isFloat32 = !isInterleaved && attr.array instanceof Float32Array;
    if (isInterleaved || isNormalized || !isFloat32) {
      const targetSize =
        attrName === 'position' || attrName === 'normal'
          ? 3
          : attrName === 'uv' || attrName === 'uv1'
          ? 2
          : Math.max(1, Math.min(4, attr.itemSize));
      const floatArr = readAttrToFloat32Array(attr, targetSize);
      geo.setAttribute(attrName, new THREE.BufferAttribute(floatArr, targetSize, false));
    }
  }
}

/**
 * Splits a single BufferGeometry into disconnected triangle components ("Loose Parts").
 * Useful when a GLB/FBX/OBJ model has multiple parts baked into one single mesh.
 */
export function splitGeometryByLooseParts(
  sourceGeo: THREE.BufferGeometry,
  maxParts = 40
): THREE.BufferGeometry[] {
  const srcIndex = sourceGeo.index;
  const srcIndexCount = srcIndex ? srcIndex.count : sourceGeo.getAttribute('position')?.count ?? 0;
  const srcTriCount = Math.floor(srcIndexCount / 3);
  const srcTriMatIdx = new Int32Array(srcTriCount);
  if (sourceGeo.groups && sourceGeo.groups.length > 0) {
    for (const grp of sourceGeo.groups) {
      const mIdx = grp.materialIndex ?? 0;
      const startTri = Math.floor(grp.start / 3);
      const endTri = Math.min(srcTriCount, Math.ceil((grp.start + grp.count) / 3));
      for (let t = startTri; t < endTri; t++) {
        srcTriMatIdx[t] = mIdx;
      }
    }
  }

  const geo = srcIndex ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  unpackGeometryToStandardFloat32(geo);
  const posAttr = geo.getAttribute('position');
  if (!posAttr || posAttr.count < 3) {
    geo.dispose();
    return [];
  }
  const triCount = Math.floor(posAttr.count / 3);
  if (triCount <= 1) {
    geo.dispose();
    return [];
  }

  // Union-Find over triangles connected by shared indices and/or welded vertices
  const parent = new Int32Array(triCount);
  for (let i = 0; i < triCount; i++) parent[i] = i;

  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    let cur = x;
    while (cur !== r) {
      const nxt = parent[cur];
      parent[cur] = r;
      cur = nxt;
    }
    return r;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  if (srcIndex) {
    const idxOwner = new Map<number, number>();
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const origIdx = srcIndex.getX(t * 3 + k);
        const prevTri = idxOwner.get(origIdx);
        if (prevTri === undefined) {
          idxOwner.set(origIdx, t);
        } else {
          union(prevTri, t);
        }
      }
    }
  }

  geo.computeBoundingBox();
  const bboxSize = new THREE.Vector3();
  if (geo.boundingBox && !geo.boundingBox.isEmpty()) {
    geo.boundingBox.getSize(bboxSize);
  }
  const maxDim = Math.max(bboxSize.x, bboxSize.y, bboxSize.z, 1e-4);
  const weldScale = Math.max(10, Math.min(1e7, 1e4 / maxDim));

  const vertOwner = new Map<string, number>();
  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const vi = t * 3 + k;
      const key = `${Math.round(posAttr.getX(vi) * weldScale)}_${Math.round(
        posAttr.getY(vi) * weldScale
      )}_${Math.round(posAttr.getZ(vi) * weldScale)}`;
      const prevTri = vertOwner.get(key);
      if (prevTri === undefined) {
        vertOwner.set(key, t);
      } else {
        union(prevTri, t);
      }
    }
  }

  const groups = new Map<number, number[]>();
  for (let t = 0; t < triCount; t++) {
    const root = find(t);
    let arr = groups.get(root);
    if (!arr) {
      arr = [];
      groups.set(root, arr);
    }
    arr.push(t);
  }

  if (groups.size <= 1) {
    geo.dispose();
    return [];
  }

  // Sort largest parts first, cap at maxParts by merging tiny extra fragments into last bucket
  const sortedBuckets = Array.from(groups.values()).sort((a, b) => b.length - a.length);
  const finalBuckets: number[][] = sortedBuckets.slice(0, maxParts);
  if (sortedBuckets.length > maxParts) {
    const tail = finalBuckets[finalBuckets.length - 1];
    for (let i = maxParts; i < sortedBuckets.length; i++) {
      for (const tri of sortedBuckets[i]) tail.push(tri);
    }
  }

  const normAttr = geo.getAttribute('normal');
  const uvAttr = geo.getAttribute('uv');
  const uv1Attr = geo.getAttribute('uv1');
  const colorAttr = geo.getAttribute('color');

  const hasGroups = Boolean(sourceGeo.groups && sourceGeo.groups.length > 0);
  const resultGeos: THREE.BufferGeometry[] = [];
  for (const tris of finalBuckets) {
    const orderedTris = hasGroups
      ? [...tris].sort((a, b) => (srcTriMatIdx[a] ?? 0) - (srcTriMatIdx[b] ?? 0))
      : tris;
    const vCount = orderedTris.length * 3;
    const pArr = new Float32Array(vCount * 3);
    const nArr = normAttr ? new Float32Array(vCount * 3) : null;
    const uArr = uvAttr ? new Float32Array(vCount * 2) : null;
    const u1Arr = uv1Attr ? new Float32Array(vCount * 2) : null;
    const cItemSize = colorAttr ? Math.max(1, Math.min(4, colorAttr.itemSize)) : 0;
    const cArr = colorAttr ? new Float32Array(vCount * cItemSize) : null;

    let cursor = 0;
    for (const t of orderedTris) {
      for (let k = 0; k < 3; k++) {
        const srcVi = t * 3 + k;
        pArr[cursor * 3] = posAttr.getX(srcVi);
        pArr[cursor * 3 + 1] = posAttr.getY(srcVi);
        pArr[cursor * 3 + 2] = posAttr.getZ(srcVi);
        if (nArr && normAttr) {
          nArr[cursor * 3] = normAttr.getX(srcVi);
          nArr[cursor * 3 + 1] = normAttr.getY(srcVi);
          nArr[cursor * 3 + 2] = normAttr.getZ(srcVi);
        }
        if (uArr && uvAttr) {
          uArr[cursor * 2] = uvAttr.getX(srcVi);
          uArr[cursor * 2 + 1] = uvAttr.getY(srcVi);
        }
        if (u1Arr && uv1Attr) {
          u1Arr[cursor * 2] = uv1Attr.getX(srcVi);
          u1Arr[cursor * 2 + 1] = uv1Attr.getY(srcVi);
        }
        if (cArr && colorAttr) {
          const dstBase = cursor * cItemSize;
          if (cItemSize >= 1) cArr[dstBase] = colorAttr.getX(srcVi);
          if (cItemSize >= 2) cArr[dstBase + 1] = colorAttr.getY(srcVi);
          if (cItemSize >= 3) cArr[dstBase + 2] = colorAttr.getZ(srcVi);
          if (cItemSize >= 4) cArr[dstBase + 3] = colorAttr.getW(srcVi);
        }
        cursor += 1;
      }
    }

    const partGeo = new THREE.BufferGeometry();
    partGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    if (nArr) partGeo.setAttribute('normal', new THREE.BufferAttribute(nArr, 3));
    else partGeo.computeVertexNormals();
    if (uArr) partGeo.setAttribute('uv', new THREE.BufferAttribute(uArr, 2));
    if (u1Arr) partGeo.setAttribute('uv1', new THREE.BufferAttribute(u1Arr, 2));
    if (cArr && cItemSize > 0) partGeo.setAttribute('color', new THREE.BufferAttribute(cArr, cItemSize));
    if (hasGroups && orderedTris.length > 0) {
      let runStart = 0;
      let runMat = srcTriMatIdx[orderedTris[0]] ?? 0;
      for (let ti = 1; ti < orderedTris.length; ti++) {
        const mIdx = srcTriMatIdx[orderedTris[ti]] ?? 0;
        if (mIdx !== runMat) {
          partGeo.addGroup(runStart * 3, (ti - runStart) * 3, runMat);
          runStart = ti;
          runMat = mIdx;
        }
      }
      partGeo.addGroup(runStart * 3, (orderedTris.length - runStart) * 3, runMat);
    }
    partGeo.computeBoundingBox();
    partGeo.computeBoundingSphere();
    resultGeos.push(partGeo);
  }

  geo.dispose();
  return resultGeos;
}

function flipGeometryWinding(geo: THREE.BufferGeometry): void {
  const idx = geo.getIndex();
  if (idx) {
    const arr = idx.array;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      const tmp = arr[i + 1];
      (arr as Uint16Array | Uint32Array)[i + 1] = arr[i + 2];
      (arr as Uint16Array | Uint32Array)[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  } else {
    for (const attrName of Object.keys(geo.attributes)) {
      const attr = geo.getAttribute(attrName);
      if (!attr || (attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) continue;
      if (!('array' in attr) || !attr.array) continue;
      const itemSize = attr.itemSize;
      const arr = attr.array as Float32Array;
      for (let i = 0; i + 2 < attr.count; i += 3) {
        const b1 = (i + 1) * itemSize;
        const b2 = (i + 2) * itemSize;
        for (let k = 0; k < itemSize; k++) {
          const tmp = arr[b1 + k];
          arr[b1 + k] = arr[b2 + k];
          arr[b2 + k] = tmp;
        }
      }
      attr.needsUpdate = true;
    }
  }
}

function bakeMeshLocalGeometry(m: THREE.Mesh): THREE.BufferGeometry {
  const geo = m.geometry.clone();
  const skinned = m as THREE.SkinnedMesh;
  const hasSkeleton =
    Boolean(skinned.isSkinnedMesh) &&
    Boolean(skinned.skeleton) &&
    Array.isArray(skinned.skeleton.bones) &&
    skinned.skeleton.bones.length > 0 &&
    Boolean(geo.getAttribute('skinIndex')) &&
    Boolean(geo.getAttribute('skinWeight'));
  const hasMorphs = Boolean(m.morphTargetInfluences && m.morphTargetInfluences.length > 0);

  if (hasSkeleton || hasMorphs) {
    let skinIndexAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    let skinWeightAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    let bones: THREE.Bone[] = [];

    if (hasSkeleton) {
      bones = skinned.skeleton.bones;
      // Ensure any skeleton bones outside m's immediate subtree also have fresh world matrices
      for (const bone of bones) {
        if (!bone) continue;
        let top: THREE.Object3D = bone;
        while (top.parent) top = top.parent;
        top.updateMatrixWorld(true);
      }
      skinned.updateMatrixWorld(true);
      skinned.skeleton.update();
      skinIndexAttr = m.geometry.getAttribute('skinIndex');
      skinWeightAttr = m.geometry.getAttribute('skinWeight');
    }

    const canApplyVertexSkin = (vi: number): boolean => {
      if (!hasSkeleton || !skinIndexAttr || !skinWeightAttr) return false;
      const w0 = skinWeightAttr.getX(vi);
      const w1 = skinWeightAttr.getY(vi);
      const w2 = skinWeightAttr.getZ(vi);
      const w3 = skinWeightAttr.getW(vi);
      if (Math.abs(w0) + Math.abs(w1) + Math.abs(w2) + Math.abs(w3) <= 1e-6) return false;
      if (w0 !== 0 && !bones[skinIndexAttr.getX(vi)]) return false;
      if (w1 !== 0 && !bones[skinIndexAttr.getY(vi)]) return false;
      if (w2 !== 0 && !bones[skinIndexAttr.getZ(vi)]) return false;
      if (w3 !== 0 && !bones[skinIndexAttr.getW(vi)]) return false;
      return true;
    };

    const posAttr = geo.getAttribute('position');
    if (posAttr) {
      const bakedPos = new Float32Array(posAttr.count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < posAttr.count; i++) {
        if (canApplyVertexSkin(i)) {
          m.getVertexPosition(i, v);
        } else {
          // Un-skinned / zero-weight vertex: evaluate morphs if present, without collapsing to (0,0,0)
          THREE.Mesh.prototype.getVertexPosition.call(m, i, v);
        }
        bakedPos[i * 3] = Number.isFinite(v.x) ? v.x : 0;
        bakedPos[i * 3 + 1] = Number.isFinite(v.y) ? v.y : 0;
        bakedPos[i * 3 + 2] = Number.isFinite(v.z) ? v.z : 0;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(bakedPos, 3));
    }

    const normAttr = geo.getAttribute('normal');
    if (hasSkeleton && normAttr) {
      const bakedNorm = new Float32Array(normAttr.count * 3);
      const n4 = new THREE.Vector4();
      const n3 = new THREE.Vector3();
      for (let i = 0; i < normAttr.count; i++) {
        if (canApplyVertexSkin(i)) {
          n4.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i), 0);
          skinned.applyBoneTransform(i, n4);
          n3.set(n4.x, n4.y, n4.z);
        } else {
          n3.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
        }
        if (Number.isFinite(n3.x) && Number.isFinite(n3.y) && Number.isFinite(n3.z) && n3.lengthSq() > 1e-10) {
          n3.normalize();
        } else {
          n3.set(0, 1, 0);
        }
        bakedNorm[i * 3] = n3.x;
        bakedNorm[i * 3 + 1] = n3.y;
        bakedNorm[i * 3 + 2] = n3.z;
      }
      geo.setAttribute('normal', new THREE.BufferAttribute(bakedNorm, 3));
    }
  }

  if (geo.getAttribute('skinIndex')) geo.deleteAttribute('skinIndex');
  if (geo.getAttribute('skinWeight')) geo.deleteAttribute('skinWeight');
  if (geo.morphAttributes) geo.morphAttributes = {};
  unpackGeometryToStandardFloat32(geo);
  return geo;
}

function applyTransformToGeometry(geo: THREE.BufferGeometry, mat: THREE.Matrix4): void {
  unpackGeometryToStandardFloat32(geo);
  geo.applyMatrix4(mat);
  if (mat.determinant() < 0) {
    flipGeometryWinding(geo);
  }
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
}

function bakeInstancedMeshCombinedGeometry(
  inst: THREE.InstancedMesh,
  baseLocalGeo: THREE.BufferGeometry,
  invRoot: THREE.Matrix4
): THREE.BufferGeometry | null {
  const count = Math.min(inst.count, 1000);
  if (count <= 0) return null;

  const srcGeo = baseLocalGeo.index ? baseLocalGeo.toNonIndexed() : baseLocalGeo.clone();
  unpackGeometryToStandardFloat32(srcGeo);
  const srcPos = srcGeo.getAttribute('position');
  if (!srcPos || srcPos.count === 0) {
    srcGeo.dispose();
    return null;
  }
  const srcNorm = srcGeo.getAttribute('normal');
  const srcUv = srcGeo.getAttribute('uv');
  const srcUv1 = srcGeo.getAttribute('uv1');
  const srcColor = srcGeo.getAttribute('color');
  const hasInstColor = Boolean(inst.instanceColor);
  const vPerInst = srcPos.count;
  const totalVerts = vPerInst * count;

  const pArr = new Float32Array(totalVerts * 3);
  const nArr = srcNorm ? new Float32Array(totalVerts * 3) : null;
  const uArr = srcUv ? new Float32Array(totalVerts * 2) : null;
  const u1Arr = srcUv1 ? new Float32Array(totalVerts * 2) : null;
  const cArr = srcColor || hasInstColor ? new Float32Array(totalVerts * 3) : null;

  const instMat = new THREE.Matrix4();
  const relMat = new THREE.Matrix4();
  const normalMat = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const instCol = new THREE.Color(1, 1, 1);

  for (let idx = 0; idx < count; idx++) {
    inst.getMatrixAt(idx, instMat);
    relMat.multiplyMatrices(invRoot, inst.matrixWorld).multiply(instMat);
    normalMat.getNormalMatrix(relMat);
    if (hasInstColor) {
      inst.getColorAt(idx, instCol);
    }
    const baseOffset = idx * vPerInst;
    for (let vi = 0; vi < vPerInst; vi++) {
      const dst = baseOffset + vi;
      v.set(srcPos.getX(vi), srcPos.getY(vi), srcPos.getZ(vi)).applyMatrix4(relMat);
      pArr[dst * 3] = v.x;
      pArr[dst * 3 + 1] = v.y;
      pArr[dst * 3 + 2] = v.z;
      if (nArr && srcNorm) {
        n.set(srcNorm.getX(vi), srcNorm.getY(vi), srcNorm.getZ(vi))
          .applyMatrix3(normalMat)
          .normalize();
        nArr[dst * 3] = n.x;
        nArr[dst * 3 + 1] = n.y;
        nArr[dst * 3 + 2] = n.z;
      }
      if (uArr && srcUv) {
        uArr[dst * 2] = srcUv.getX(vi);
        uArr[dst * 2 + 1] = srcUv.getY(vi);
      }
      if (u1Arr && srcUv1) {
        u1Arr[dst * 2] = srcUv1.getX(vi);
        u1Arr[dst * 2 + 1] = srcUv1.getY(vi);
      }
      if (cArr) {
        const cr = srcColor ? srcColor.getX(vi) : 1;
        const cg = srcColor ? srcColor.getY(vi) : 1;
        const cb = srcColor ? srcColor.getZ(vi) : 1;
        cArr[dst * 3] = cr * instCol.r;
        cArr[dst * 3 + 1] = cg * instCol.g;
        cArr[dst * 3 + 2] = cb * instCol.b;
      }
    }
  }

  srcGeo.dispose();
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
  if (nArr) merged.setAttribute('normal', new THREE.BufferAttribute(nArr, 3));
  else merged.computeVertexNormals();
  if (uArr) merged.setAttribute('uv', new THREE.BufferAttribute(uArr, 2));
  if (u1Arr) merged.setAttribute('uv1', new THREE.BufferAttribute(u1Arr, 2));
  if (cArr) merged.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Extracts all sub-meshes (or loose parts if single-mesh) from a model into independent centered meshes
 * positioned in rootObj's local space.
 */
export function buildSplitModelParts(
  rootObj: THREE.Object3D,
  baseName: string
): SplitPartEntry[] {
  const ownMeshes = collectOwnRenderableMeshes(rootObj);
  if (ownMeshes.length === 0) return [];

  let topRoot: THREE.Object3D = rootObj;
  while (topRoot.parent) topRoot = topRoot.parent;
  topRoot.updateMatrixWorld(true);

  const rootDet = rootObj.matrixWorld.determinant();
  if (!Number.isFinite(rootDet) || Math.abs(rootDet) < 1e-12) return [];
  const invRoot = new THREE.Matrix4().copy(rootObj.matrixWorld).invert();
  const entries: SplitPartEntry[] = [];

  const finalizeMeshEntry = (
    name: string,
    localGeo: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[]
  ) => {
    localGeo.computeBoundingBox();
    if (!localGeo.boundingBox || localGeo.boundingBox.isEmpty()) {
      localGeo.dispose();
      return;
    }
    const center = new THREE.Vector3();
    localGeo.boundingBox.getCenter(center);
    if (!Number.isFinite(center.x) || !Number.isFinite(center.y) || !Number.isFinite(center.z)) {
      localGeo.dispose();
      return;
    }
    localGeo.translate(-center.x, -center.y, -center.z);
    localGeo.computeBoundingBox();
    localGeo.computeBoundingSphere();

    const rawClonedMat = cloneMaterialSafely(material);
    const clonedMat =
      Array.isArray(rawClonedMat) && (!localGeo.groups || localGeo.groups.length === 0)
        ? rawClonedMat[0] ?? new THREE.MeshStandardMaterial()
        : rawClonedMat;
    const partMesh = new THREE.Mesh(localGeo, clonedMat);
    partMesh.name = name;
    partMesh.castShadow = true;
    partMesh.receiveShadow = true;
    entries.push({
      name,
      mesh: partMesh,
      center: [
        Number(center.x.toFixed(4)),
        Number(center.y.toFixed(4)),
        Number(center.z.toFixed(4)),
      ],
      materialConfig: extractMaterialSummary(clonedMat),
    });
  };

  const hasMultiInstance = ownMeshes.some(
    (m) => (m as THREE.InstancedMesh).isInstancedMesh && (m as THREE.InstancedMesh).count > 1
  );

  if (ownMeshes.length >= 2 || hasMultiInstance) {
    ownMeshes.forEach((m, idx) => {
      const rawName = (m.name || '').trim();
      const cleanName =
        rawName && !/^mesh_?\d*$/i.test(rawName)
          ? rawName.slice(0, 48)
          : `${baseName}_Bagian_${idx + 1}`;
      const baseLocalGeo = bakeMeshLocalGeometry(m);

      if ((m as THREE.InstancedMesh).isInstancedMesh) {
        const inst = m as THREE.InstancedMesh;
        if (inst.count <= 0) {
          baseLocalGeo.dispose();
          return;
        }
        if (inst.count <= 32) {
          const instMat = new THREE.Matrix4();
          const instCol = new THREE.Color();
          for (let ii = 0; ii < inst.count; ii++) {
            inst.getMatrixAt(ii, instMat);
            const relMat = new THREE.Matrix4()
              .multiplyMatrices(invRoot, m.matrixWorld)
              .multiply(instMat);
            const geo = baseLocalGeo.clone();
            applyTransformToGeometry(geo, relMat);
            let instMaterial = m.material;
            if (inst.instanceColor) {
              inst.getColorAt(ii, instCol);
              const tinted = cloneMaterialSafely(m.material);
              const mats = Array.isArray(tinted) ? tinted : [tinted];
              mats.forEach((mt) => {
                const std = mt as THREE.MeshStandardMaterial;
                if (std?.color) std.color.multiply(instCol);
              });
              instMaterial = tinted;
            }
            finalizeMeshEntry(
              inst.count === 1 ? cleanName : `${cleanName}_${ii + 1}`,
              geo,
              instMaterial
            );
          }
          baseLocalGeo.dispose();
          return;
        }
        const combined = bakeInstancedMeshCombinedGeometry(inst, baseLocalGeo, invRoot);
        baseLocalGeo.dispose();
        if (combined) {
          const matCopy = cloneMaterialSafely(m.material);
          if (inst.instanceColor) {
            const mats = Array.isArray(matCopy) ? matCopy : [matCopy];
            mats.forEach((mt) => {
              const std = mt as THREE.MeshStandardMaterial;
              if (std) {
                std.vertexColors = true;
                std.needsUpdate = true;
              }
            });
          }
          finalizeMeshEntry(cleanName, combined, matCopy);
        }
        return;
      }

      const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, m.matrixWorld);
      applyTransformToGeometry(baseLocalGeo, relMat);
      finalizeMeshEntry(cleanName, baseLocalGeo, m.material);
    });
    return entries;
  }

  // Single mesh: try splitting by disconnected triangle islands (loose parts)
  const single = ownMeshes[0];
  const localSingleGeo = bakeMeshLocalGeometry(single);
  const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, single.matrixWorld);
  let singleMat = single.material;
  if ((single as THREE.InstancedMesh).isInstancedMesh) {
    const inst = single as THREE.InstancedMesh;
    if (inst.count <= 0) {
      localSingleGeo.dispose();
      return [];
    }
    const instMat = new THREE.Matrix4();
    inst.getMatrixAt(0, instMat);
    relMat.multiply(instMat);
    if (inst.instanceColor) {
      const instCol = new THREE.Color();
      inst.getColorAt(0, instCol);
      const tinted = cloneMaterialSafely(single.material);
      const mats = Array.isArray(tinted) ? tinted : [tinted];
      mats.forEach((mt) => {
        const std = mt as THREE.MeshStandardMaterial;
        if (std?.color) std.color.multiply(instCol);
      });
      singleMat = tinted;
    }
  }
  applyTransformToGeometry(localSingleGeo, relMat);

  const looseParts = splitGeometryByLooseParts(localSingleGeo, 64);
  localSingleGeo.dispose();

  if (looseParts.length <= 1) {
    looseParts.forEach((g) => g.dispose());
    return [];
  }

  looseParts.forEach((partGeo, idx) => {
    finalizeMeshEntry(`${baseName}_Bagian_${idx + 1}`, partGeo, singleMat);
  });
  return entries;
}
