import * as THREE from 'three';
import {
  SculptBrushMode,
  SculptTimelineDemoSpec,
  StudioMaterialConfig,
} from '../types/studio';
import {
  applyGrabSculptDelta,
  applySculptBrush,
  createGrabSculptSession,
  smoothGeometry,
} from './modelerGeometry';
import {
  DEFAULT_MATERIAL_CONFIG,
  applyMaterialConfigToObject,
} from './realisticModels';

interface SculptBakedSnapshot {
  positions: Float32Array;
  normals: Float32Array;
  color: THREE.Color;
  roughness: number;
  subsurface: number;
  subsurfaceColor: THREE.Color;
  sheen: number;
}

interface BakedStrokeTrack {
  startPoint: THREE.Vector3;
  endPoint: THREE.Vector3;
  normal: THREE.Vector3;
  radius: number;
  mirrorX: boolean;
  mode: SculptBrushMode;
}

interface BakedStageTrack {
  startTime: number;
  endTime: number;
  brushMode: SculptBrushMode;
  strokes: BakedStrokeTrack[];
}

export interface SculptDemoRigState {
  clayMesh: THREE.Mesh;
  snapshots: SculptBakedSnapshot[];
  stages: BakedStageTrack[];
  stylusGroup: THREE.Group;
  stylusGlowMat: THREE.MeshStandardMaterial;
  primaryRing: THREE.Mesh;
  primaryRingMat: THREE.MeshBasicMaterial;
  mirrorRing: THREE.Mesh;
  mirrorRingMat: THREE.MeshBasicMaterial;
}

const _vStart = new THREE.Vector3();
const _vEnd = new THREE.Vector3();
const _vNrm = new THREE.Vector3();
const _vQuat = new THREE.Quaternion();
const _upZ = new THREE.Vector3(0, 0, 1);
const _upY = new THREE.Vector3(0, 1, 0);
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _tmpCol = new THREE.Color();

function brushAccentHex(mode: SculptBrushMode): number {
  switch (mode) {
    case 'grab':
      return 0xf59e0b; // amber
    case 'clay':
    case 'inflate':
      return 0x10b981; // emerald
    case 'carve':
    case 'crease':
      return 0xf43f5e; // rose
    case 'pinch':
    case 'flatten':
    case 'smooth':
    default:
      return 0x38bdf8; // cyan
  }
}

/**
 * Generates an anatomical Loomis clay head ovoid base mesh (non-indexed, clean normals & UVs)
 * with consistent vertex topology across all animated sculpt stages.
 */
export function createHeadClayBaseGeometry(): THREE.BufferGeometry {
  const base = new THREE.SphereGeometry(0.84, 42, 32);
  const nonIdx = base.toNonIndexed();
  base.dispose();

  const pos = nonIdx.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ny = Math.max(-1, Math.min(1, y / 0.84));

    // Proportion into human cranium + jawline egg facing +Z
    x *= 0.84;
    y *= 1.16;
    z *= 0.94;

    if (ny < 0) {
      const jawT = Math.min(1, -ny);
      x *= 1 - 0.28 * Math.pow(jawT, 1.32);
      if (z > 0) {
        z += 0.065 * jawT * (1 - jawT * 0.35);
      }
    } else if (z < 0) {
      // Back cranium fullness
      z -= 0.08 * ny;
    }

    // Raise so bottom rests cleanly near local y = 0.05 (center face around y = 1.02)
    y += 1.02;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  nonIdx.computeVertexNormals();
  nonIdx.computeBoundingBox();
  nonIdx.computeBoundingSphere();
  return nonIdx;
}

function snapPointToSurface(
  geo: THREE.BufferGeometry,
  probeMesh: THREE.Mesh,
  hintPoint: THREE.Vector3,
  hintNormal: THREE.Vector3
): { point: THREE.Vector3; normal: THREE.Vector3 } {
  const nrm =
    hintNormal.lengthSq() > 1e-6
      ? hintNormal.clone().normalize()
      : new THREE.Vector3(0, 0, 1);

  _rayOrigin.copy(hintPoint).addScaledVector(nrm, 1.4);
  _rayDir.copy(nrm).negate();
  _raycaster.set(_rayOrigin, _rayDir);
  const hits = _raycaster.intersectObject(probeMesh, false);
  if (hits.length > 0) {
    const hitNrm = hits[0].face
      ? hits[0].face.normal.clone().normalize()
      : nrm.clone();
    return { point: hits[0].point.clone(), normal: hitNrm };
  }

  // Fallback: nearest vertex
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const nrmAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
  let bestDistSq = Infinity;
  let bestIdx = 0;
  const v = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const dSq = v.distanceToSquared(hintPoint);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  const bestPt = new THREE.Vector3().fromBufferAttribute(posAttr, bestIdx);
  const bestNrm = nrmAttr
    ? new THREE.Vector3().fromBufferAttribute(nrmAttr, bestIdx).normalize()
    : nrm.clone();
  return { point: bestPt, normal: bestNrm };
}

function snapshotGeometryAndMaterial(
  geo: THREE.BufferGeometry,
  color: THREE.Color,
  roughness: number,
  subsurface: number,
  subsurfaceColor: THREE.Color,
  sheen: number
): SculptBakedSnapshot {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  return {
    positions: new Float32Array(pos.array as Float32Array),
    normals: new Float32Array(nrm.array as Float32Array),
    color: color.clone(),
    roughness,
    subsurface,
    subsurfaceColor: subsurfaceColor.clone(),
    sheen,
  };
}

function buildStylusVisualizer(): {
  stylusGroup: THREE.Group;
  stylusGlowMat: THREE.MeshStandardMaterial;
  primaryRing: THREE.Mesh;
  primaryRingMat: THREE.MeshBasicMaterial;
  mirrorRing: THREE.Mesh;
  mirrorRingMat: THREE.MeshBasicMaterial;
} {
  const stylusGroup = new THREE.Group();
  stylusGroup.name = 'SculptStylusDemo';

  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.65,
  });
  const stylusGlowMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.15,
    roughness: 0.25,
    metalness: 0.2,
  });
  const nibMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
    metalness: 0.85,
  });

  // Tip cone touches local (0, 0, 0) and shaft extends upward along +Y
  const nibGeo = new THREE.ConeGeometry(0.032, 0.14, 16);
  const nib = new THREE.Mesh(nibGeo, nibMat);
  nib.position.y = 0.07;
  nib.userData.isHelperMesh = true;
  stylusGroup.add(nib);

  const collarGeo = new THREE.CylinderGeometry(0.038, 0.034, 0.07, 16);
  const collar = new THREE.Mesh(collarGeo, stylusGlowMat);
  collar.position.y = 0.17;
  collar.userData.isHelperMesh = true;
  stylusGroup.add(collar);

  const barrelGeo = new THREE.CylinderGeometry(0.044, 0.038, 0.62, 16);
  const barrel = new THREE.Mesh(barrelGeo, barrelMat);
  barrel.position.y = 0.51;
  barrel.userData.isHelperMesh = true;
  stylusGroup.add(barrel);

  const ringGeo = new THREE.TorusGeometry(1, 0.045, 10, 36);
  const primaryRingMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.9,
    depthTest: true,
  });
  const primaryRing = new THREE.Mesh(ringGeo, primaryRingMat);
  primaryRing.userData.isHelperMesh = true;

  const mirrorRingMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.52,
    depthTest: true,
  });
  const mirrorRing = new THREE.Mesh(ringGeo.clone(), mirrorRingMat);
  mirrorRing.userData.isHelperMesh = true;

  stylusGroup.visible = false;
  primaryRing.visible = false;
  mirrorRing.visible = false;

  return {
    stylusGroup,
    stylusGlowMat,
    primaryRing,
    primaryRingMat,
    mirrorRing,
    mirrorRingMat,
  };
}

/**
 * Builds an animated progressive-sculpting 3D object whose vertices smoothly morph
 * through each sculpting brush stage over the timeline, complete with an animated
 * 3D sculpting stylus, Mirror-X brush ring, and live Clay -> SSS Skin shader blending.
 */
export function createSculptDemoObject(
  spec: SculptTimelineDemoSpec,
  isSoftwareGl = false,
  maxAnisotropy = 4
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'SculptDemoStageRoot';

  const workingGeo = createHeadClayBaseGeometry();
  const hasAnySssStage =
    (spec.baseMaterial.subsurface ?? 0) > 0.001 ||
    spec.stages.some((st) => (st.materialTarget?.subsurface ?? 0) > 0.001);
  const baseMatCfg: StudioMaterialConfig = {
    ...DEFAULT_MATERIAL_CONFIG,
    color: spec.baseMaterial.color,
    roughness: spec.baseMaterial.roughness,
    metalness: spec.baseMaterial.metalness,
    clearcoat: spec.baseMaterial.clearcoat ?? 0,
    subsurface: hasAnySssStage ? Math.max(0.01, spec.baseMaterial.subsurface ?? 0) : 0,
    subsurfaceColor: spec.baseMaterial.subsurfaceColor ?? '#e05344',
    sheen: spec.baseMaterial.sheen ?? 0,
    texturePreset: 'none',
  };

  const clayMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(baseMatCfg.color),
    roughness: baseMatCfg.roughness,
    metalness: baseMatCfg.metalness,
    clearcoat: baseMatCfg.clearcoat,
  });
  const clayMesh = new THREE.Mesh(workingGeo.clone(), clayMat);
  clayMesh.name = 'SculptClayMesh';
  clayMesh.castShadow = true;
  clayMesh.receiveShadow = true;
  applyMaterialConfigToObject(clayMesh, baseMatCfg, isSoftwareGl, maxAnisotropy, true);
  if (hasAnySssStage && (spec.baseMaterial.subsurface ?? 0) <= 0.001) {
    const sssU = clayMesh.material.userData?.__kxSssUniforms as
      | { uKxSssStrength: { value: number } }
      | undefined;
    if (sssU) sssU.uKxSssStrength.value = 0;
  }
  root.add(clayMesh);

  let curColor = new THREE.Color(baseMatCfg.color);
  let curRough = baseMatCfg.roughness;
  let curSss = spec.baseMaterial.subsurface ?? 0;
  let curSssColor = new THREE.Color(baseMatCfg.subsurfaceColor ?? '#e05344');
  let curSheen = baseMatCfg.sheen ?? 0;

  const snapshots: SculptBakedSnapshot[] = [
    snapshotGeometryAndMaterial(workingGeo, curColor, curRough, curSss, curSssColor, curSheen),
  ];

  // Probe mesh wraps workingGeo so raycast surface snapping matches exact morphed surface
  const probeMesh = new THREE.Mesh(workingGeo);
  const bakedStages: BakedStageTrack[] = [];

  for (const stage of spec.stages) {
    const strokeTracks: BakedStrokeTrack[] = [];

    for (const st of stage.strokes) {
      const hintPt = new THREE.Vector3(st.point[0], st.point[1], st.point[2]);
      const hintNrm = new THREE.Vector3(st.normal[0], st.normal[1], st.normal[2]).normalize();
      const snapped =
        st.snapToSurface === false
          ? { point: hintPt, normal: hintNrm }
          : snapPointToSurface(workingGeo, probeMesh, hintPt, hintNrm);

      const startPoint = snapped.point.clone();
      let endPoint = snapped.point.clone();

      if (st.mode === 'grab' && st.grabDelta) {
        const delta = new THREE.Vector3(st.grabDelta[0], st.grabDelta[1], st.grabDelta[2]);
        const sess = createGrabSculptSession(
          workingGeo,
          snapped.point,
          snapped.point,
          snapped.normal,
          st.radius,
          Boolean(st.mirrorX)
        );
        if (sess) {
          endPoint = snapped.point.clone().add(delta);
          applyGrabSculptDelta(workingGeo, sess, endPoint);
        }
      } else {
        const reps = Math.max(1, st.repeat ?? 1);
        for (let r = 0; r < reps; r++) {
          applySculptBrush(
            workingGeo,
            snapped.point,
            snapped.normal,
            st.mode,
            st.radius,
            st.strength,
            Boolean(st.mirrorX)
          );
        }
      }

      strokeTracks.push({
        startPoint,
        endPoint,
        normal: snapped.normal,
        radius: st.radius,
        mirrorX: Boolean(st.mirrorX),
        mode: st.mode,
      });
    }

    if (stage.smoothAfter) {
      const iters = Math.max(1, stage.smoothAfter.iterations ?? 1);
      for (let k = 0; k < iters; k++) {
        smoothGeometry(workingGeo, stage.smoothAfter.factor);
      }
    }

    if (stage.materialTarget) {
      curColor = new THREE.Color(stage.materialTarget.color);
      if (stage.materialTarget.roughness !== undefined) {
        curRough = stage.materialTarget.roughness;
      }
      if (stage.materialTarget.subsurface !== undefined) {
        curSss = stage.materialTarget.subsurface;
      }
      if (stage.materialTarget.subsurfaceColor !== undefined) {
        curSssColor = new THREE.Color(stage.materialTarget.subsurfaceColor);
      }
      if (stage.materialTarget.sheen !== undefined) {
        curSheen = stage.materialTarget.sheen;
      }
    }

    snapshots.push(
      snapshotGeometryAndMaterial(workingGeo, curColor, curRough, curSss, curSssColor, curSheen)
    );
    bakedStages.push({
      startTime: stage.startTime,
      endTime: stage.endTime,
      brushMode: stage.brushMode,
      strokes: strokeTracks,
    });
  }

  workingGeo.dispose();

  const {
    stylusGroup,
    stylusGlowMat,
    primaryRing,
    primaryRingMat,
    mirrorRing,
    mirrorRingMat,
  } = buildStylusVisualizer();

  root.add(stylusGroup);
  root.add(primaryRing);
  root.add(mirrorRing);

  const rigState: SculptDemoRigState = {
    clayMesh,
    snapshots,
    stages: bakedStages,
    stylusGroup,
    stylusGlowMat,
    primaryRing,
    primaryRingMat,
    mirrorRing,
    mirrorRingMat,
  };
  root.userData.sculptDemoRig = rigState;
  updateSculptDemoRig(root, 0);
  return root;
}

export function setSculptDemoHelpersVisible(obj: THREE.Object3D, visible: boolean): void {
  const rig = obj.userData?.sculptDemoRig as SculptDemoRigState | undefined;
  if (!rig) return;
  if (!visible) {
    rig.stylusGroup.visible = false;
    rig.primaryRing.visible = false;
    rig.mirrorRing.visible = false;
  }
}

/**
 * Deterministically evaluates sculpted vertex positions, normals, SSS skin material blending,
 * and 3D stylus/Mirror-X target rings at any timeline time `t`.
 */
export function updateSculptDemoRig(obj: THREE.Object3D, time: number): void {
  const rig = obj.userData?.sculptDemoRig as SculptDemoRigState | undefined;
  if (!rig || rig.snapshots.length === 0) return;

  const { snapshots, stages, clayMesh } = rig;
  let snapA = snapshots[0];
  let snapB = snapshots[0];
  let alpha = 0;
  let activeStage: BakedStageTrack | null = null;
  let stageLocalT = 0;

  for (let i = 0; i < stages.length; i++) {
    const st = stages[i];
    if (time < st.startTime) {
      snapA = snapshots[i];
      snapB = snapshots[i];
      alpha = 0;
      break;
    }
    if (time <= st.endTime) {
      const span = Math.max(0.001, st.endTime - st.startTime);
      const rawT = Math.max(0, Math.min(1, (time - st.startTime) / span));
      alpha = rawT * rawT * (3 - 2 * rawT);
      snapA = snapshots[i];
      snapB = snapshots[i + 1] ?? snapshots[i];
      activeStage = st;
      stageLocalT = rawT;
      break;
    }
    if (i === stages.length - 1) {
      const last = snapshots[snapshots.length - 1];
      snapA = last;
      snapB = last;
      alpha = 0;
    }
  }

  // Blend positions & normals cleanly in-place (zero GC)
  const posAttr = clayMesh.geometry.attributes.position as THREE.BufferAttribute;
  const nrmAttr = clayMesh.geometry.attributes.normal as THREE.BufferAttribute | undefined;
  const posArr = posAttr.array as Float32Array;
  const nrmArr = nrmAttr ? (nrmAttr.array as Float32Array) : null;
  const aPos = snapA.positions;
  const bPos = snapB.positions;
  const aNrm = snapA.normals;
  const bNrm = snapB.normals;

  if (alpha <= 1e-4 || snapA === snapB) {
    posArr.set(aPos);
    if (nrmArr) nrmArr.set(aNrm);
  } else if (alpha >= 1 - 1e-4) {
    posArr.set(bPos);
    if (nrmArr) nrmArr.set(bNrm);
  } else {
    const inv = 1 - alpha;
    const len = posArr.length;
    for (let i = 0; i < len; i += 3) {
      posArr[i] = aPos[i] * inv + bPos[i] * alpha;
      posArr[i + 1] = aPos[i + 1] * inv + bPos[i + 1] * alpha;
      posArr[i + 2] = aPos[i + 2] * inv + bPos[i + 2] * alpha;
      if (nrmArr) {
        const nx = aNrm[i] * inv + bNrm[i] * alpha;
        const ny = aNrm[i + 1] * inv + bNrm[i + 1] * alpha;
        const nz = aNrm[i + 2] * inv + bNrm[i + 2] * alpha;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nrmArr[i] = nx / nLen;
        nrmArr[i + 1] = ny / nLen;
        nrmArr[i + 2] = nz / nLen;
      }
    }
  }
  posAttr.needsUpdate = true;
  if (nrmAttr) nrmAttr.needsUpdate = true;

  // Blend material & Subsurface Scattering uniforms smoothly
  const mat = clayMesh.material as THREE.MeshPhysicalMaterial;
  _tmpCol.copy(snapA.color).lerp(snapB.color, alpha);
  mat.color.copy(_tmpCol);
  mat.roughness = snapA.roughness + (snapB.roughness - snapA.roughness) * alpha;
  mat.sheen = snapA.sheen + (snapB.sheen - snapA.sheen) * alpha;
  const sssVal = snapA.subsurface + (snapB.subsurface - snapA.subsurface) * alpha;
  const sssUniforms = mat.userData?.__kxSssUniforms as
    | {
        uKxSssStrength: { value: number };
        uKxSssColor: { value: THREE.Color };
      }
    | undefined;
  if (sssUniforms) {
    sssUniforms.uKxSssStrength.value = sssVal;
    sssUniforms.uKxSssColor.value.copy(snapA.subsurfaceColor).lerp(snapB.subsurfaceColor, alpha);
  }

  // Update animated 3D Stylus + Primary / Mirror-X Target Rings
  if (activeStage && activeStage.strokes.length > 0) {
    const strokes = activeStage.strokes;
    const scaled = stageLocalT * strokes.length;
    const sIdx = Math.min(strokes.length - 1, Math.floor(scaled));
    const subT = Math.min(1, Math.max(0, scaled - sIdx));
    const cur = strokes[sIdx];
    const smoothSub = subT * subT * (3 - 2 * subT);

    _vStart.copy(cur.startPoint);
    _vEnd.copy(cur.endPoint);
    _vStart.lerp(_vEnd, smoothSub);
    _vNrm.copy(cur.normal).normalize();

    // Gentle side-to-side brush oscillation for non-grab brushes so sculpting feels alive
    if (cur.mode !== 'grab') {
      const sway = Math.sin(subT * Math.PI * 3) * Math.min(0.06, cur.radius * 0.25);
      _vStart.x += sway;
    }

    const accent = brushAccentHex(cur.mode);
    rig.stylusGlowMat.color.setHex(accent);
    rig.stylusGlowMat.emissive.setHex(accent);
    rig.primaryRingMat.color.setHex(accent);
    rig.mirrorRingMat.color.setHex(accent);

    // Orient stylus shaft along surface normal + slight tilt
    _vQuat.setFromUnitVectors(_upY, _vNrm);
    rig.stylusGroup.visible = true;
    rig.stylusGroup.position.copy(_vStart).addScaledVector(_vNrm, 0.02);
    rig.stylusGroup.quaternion.copy(_vQuat);

    // Orient primary ring tangent to clay surface
    _vQuat.setFromUnitVectors(_upZ, _vNrm);
    rig.primaryRing.visible = true;
    rig.primaryRing.position.copy(_vStart).addScaledVector(_vNrm, 0.015);
    rig.primaryRing.quaternion.copy(_vQuat);
    rig.primaryRing.scale.setScalar(Math.max(0.06, cur.radius * 0.85));

    if (cur.mirrorX && Math.abs(_vStart.x) > 0.025) {
      _vNrm.x = -_vNrm.x;
      _vQuat.setFromUnitVectors(_upZ, _vNrm);
      rig.mirrorRing.visible = true;
      rig.mirrorRing.position.set(-_vStart.x, _vStart.y, _vStart.z).addScaledVector(_vNrm, 0.015);
      rig.mirrorRing.quaternion.copy(_vQuat);
      rig.mirrorRing.scale.setScalar(Math.max(0.06, cur.radius * 0.85));
    } else {
      rig.mirrorRing.visible = false;
    }
  } else {
    rig.stylusGroup.visible = false;
    rig.primaryRing.visible = false;
    rig.mirrorRing.visible = false;
  }
}
