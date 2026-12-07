import * as THREE from 'three';
import { Keyframe, SceneNodeMeta, Vec3Tuple } from '../types/studio';
import { AiRelativeRelation } from '../types/aiDirector';

export interface ObjectWorldBoundsResult {
  min: Vec3Tuple;
  max: Vec3Tuple;
  center: Vec3Tuple;
  size: Vec3Tuple;
  worldPosition: Vec3Tuple;
  hasGeometry: boolean;
}

const round3 = (n: number): number => Number((Number.isFinite(n) ? n : 0).toFixed(3));

function traverseVisibleBoundsMeshes(
  root: THREE.Object3D,
  visit: (mesh: THREE.Mesh) => void
): void {
  const walk = (cur: THREE.Object3D, isRoot: boolean) => {
    if (!isRoot && !cur.visible) return;
    const m = cur as THREE.Mesh;
    if (m.isMesh && !m.userData?.isHelperMesh && m.geometry) {
      visit(m);
    }
    for (const ch of cur.children) {
      walk(ch, false);
    }
  };
  walk(root, true);
}

export function computeObjectWorldBounds(obj: THREE.Object3D): ObjectWorldBoundsResult {
  // Update both ancestors and descendants so parent group transforms are never stale
  obj.updateWorldMatrix(true, true);
  const worldPosVec = new THREE.Vector3();
  obj.getWorldPosition(worldPosVec);
  const worldPosition: Vec3Tuple = [
    round3(worldPosVec.x),
    round3(worldPosVec.y),
    round3(worldPosVec.z),
  ];

  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();
  let hasGeometry = false;

  traverseVisibleBoundsMeshes(obj, (m) => {
    if (!m.geometry.boundingBox) {
      m.geometry.computeBoundingBox();
    }
    if (!m.geometry.boundingBox) return;
    meshBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
    if (!meshBox.isEmpty()) {
      box.union(meshBox);
      hasGeometry = true;
    }
  });

  if (!hasGeometry || box.isEmpty()) {
    return {
      min: [...worldPosition],
      max: [...worldPosition],
      center: [...worldPosition],
      size: [0, 0, 0],
      worldPosition,
      hasGeometry: false,
    };
  }

  const centerVec = new THREE.Vector3();
  const sizeVec = new THREE.Vector3();
  box.getCenter(centerVec);
  box.getSize(sizeVec);

  return {
    min: [round3(box.min.x), round3(box.min.y), round3(box.min.z)],
    max: [round3(box.max.x), round3(box.max.y), round3(box.max.z)],
    center: [round3(centerVec.x), round3(centerVec.y), round3(centerVec.z)],
    size: [round3(sizeVec.x), round3(sizeVec.y), round3(sizeVec.z)],
    worldPosition,
    hasGeometry: true,
  };
}

export function setObjectWorldPosition(obj: THREE.Object3D, worldPos: Vec3Tuple): Vec3Tuple {
  if (obj.parent) {
    obj.parent.updateWorldMatrix(true, false);
    const localVec = obj.parent.worldToLocal(
      new THREE.Vector3(worldPos[0], worldPos[1], worldPos[2])
    );
    obj.position.copy(localVec);
  } else {
    obj.position.set(worldPos[0], worldPos[1], worldPos[2]);
  }
  obj.updateWorldMatrix(true, true);
  return [round3(obj.position.x), round3(obj.position.y), round3(obj.position.z)];
}

export function translateObjectByWorldDelta(
  obj: THREE.Object3D,
  deltaWorld: Vec3Tuple
): Vec3Tuple {
  obj.updateWorldMatrix(true, false);
  const currentWorld = new THREE.Vector3();
  obj.getWorldPosition(currentWorld);
  const nextWorld: Vec3Tuple = [
    currentWorld.x + deltaWorld[0],
    currentWorld.y + deltaWorld[1],
    currentWorld.z + deltaWorld[2],
  ];
  return setObjectWorldPosition(obj, nextWorld);
}

export function placeObjectOnFloor(obj: THREE.Object3D, floorY = 0): Vec3Tuple {
  const bounds = computeObjectWorldBounds(obj);
  const dy = bounds.hasGeometry ? floorY - bounds.min[1] : floorY - bounds.worldPosition[1];
  return translateObjectByWorldDelta(obj, [0, dy, 0]);
}

export interface SurfacePlacementOptions {
  worldX?: number;
  worldZ?: number;
  gap?: number;
  offset?: Vec3Tuple;
}

export function placeObjectOnSurface(
  obj: THREE.Object3D,
  surfaceTarget: THREE.Object3D,
  opts: SurfacePlacementOptions = {}
): Vec3Tuple {
  const objB = computeObjectWorldBounds(obj);
  const tgtB = computeObjectWorldBounds(surfaceTarget);
  const offset = opts.offset ?? [0, 0, 0];
  const gap = typeof opts.gap === 'number' && Number.isFinite(opts.gap) ? opts.gap : 0;

  const rayX =
    typeof opts.worldX === 'number' && Number.isFinite(opts.worldX)
      ? opts.worldX
      : objB.center[0] + (Number.isFinite(offset[0]) ? offset[0] : 0);
  const rayZ =
    typeof opts.worldZ === 'number' && Number.isFinite(opts.worldZ)
      ? opts.worldZ
      : objB.center[2] + (Number.isFinite(offset[2]) ? offset[2] : 0);

  const surfaceMeshes: THREE.Mesh[] = [];
  traverseVisibleBoundsMeshes(surfaceTarget, (m) => {
    surfaceMeshes.push(m);
  });

  let surfaceY = tgtB.max[1];
  if (surfaceMeshes.length > 0) {
    const rayOriginY = Math.max(tgtB.max[1], objB.max[1]) + 10;
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(rayX, rayOriginY, rayZ),
      new THREE.Vector3(0, -1, 0)
    );
    const hits = raycaster.intersectObjects(surfaceMeshes, false);
    if (hits.length > 0) {
      // Highest surface intersection under (rayX, rayZ)
      surfaceY = hits[0].point.y;
    }
  }

  const dx = rayX - objB.center[0];
  const dy = surfaceY + gap + (Number.isFinite(offset[1]) ? offset[1] : 0) - objB.min[1];
  const dz = rayZ - objB.center[2];
  return translateObjectByWorldDelta(obj, [dx, dy, dz]);
}

export function alignObjectToTarget(
  obj: THREE.Object3D,
  target: THREE.Object3D,
  axis: 'x' | 'y' | 'z' | 'xz' | 'xyz' = 'xz',
  mode: 'center' | 'min' | 'max' = 'center'
): Vec3Tuple {
  const objB = computeObjectWorldBounds(obj);
  const tgtB = computeObjectWorldBounds(target);

  const pickDelta = (idx: 0 | 1 | 2): number => {
    if (mode === 'min') return tgtB.min[idx] - objB.min[idx];
    if (mode === 'max') return tgtB.max[idx] - objB.max[idx];
    return tgtB.center[idx] - objB.center[idx];
  };

  const dx = axis === 'x' || axis === 'xz' || axis === 'xyz' ? pickDelta(0) : 0;
  const dy = axis === 'y' || axis === 'xyz' ? pickDelta(1) : 0;
  const dz = axis === 'z' || axis === 'xz' || axis === 'xyz' ? pickDelta(2) : 0;
  return translateObjectByWorldDelta(obj, [dx, dy, dz]);
}

export interface RelativePlacementOptions {
  relation: AiRelativeRelation;
  gap?: number;
  offset?: Vec3Tuple;
  align?: 'center' | 'min' | 'max' | 'floor';
}

export function placeObjectRelativeTo(
  obj: THREE.Object3D,
  target: THREE.Object3D,
  opts: RelativePlacementOptions
): Vec3Tuple {
  const objB = computeObjectWorldBounds(obj);
  const tgtB = computeObjectWorldBounds(target);

  const relation = opts.relation;
  const defaultGap =
    relation === 'on_top' ||
    relation === 'under' ||
    relation === 'center' ||
    relation === 'on_surface'
      ? 0
      : relation === 'above'
      ? 0.5
      : 0.25;
  const gap = typeof opts.gap === 'number' && Number.isFinite(opts.gap) ? opts.gap : defaultGap;
  const offset = opts.offset ?? [0, 0, 0];
  const offX = Number.isFinite(offset[0]) ? offset[0] : 0;
  const offY = Number.isFinite(offset[1]) ? offset[1] : 0;
  const offZ = Number.isFinite(offset[2]) ? offset[2] : 0;

  if (relation === 'on_surface') {
    let worldX = objB.center[0] + offX;
    let worldZ = objB.center[2] + offZ;
    if (opts.align === 'center') {
      worldX = tgtB.center[0] + offX;
      worldZ = tgtB.center[2] + offZ;
    } else if (opts.align === 'min') {
      worldX = tgtB.min[0] + offX;
      worldZ = tgtB.min[2] + offZ;
    } else if (opts.align === 'max') {
      worldX = tgtB.max[0] + offX;
      worldZ = tgtB.max[2] + offZ;
    }
    return placeObjectOnSurface(obj, target, {
      worldX,
      worldZ,
      gap,
      offset: [0, offY, 0],
    });
  }

  const align =
    opts.align ??
    (relation === 'on_top' ||
    relation === 'above' ||
    relation === 'under' ||
    relation === 'center'
      ? 'center'
      : 'floor');

  let dx = 0;
  let dy = 0;
  let dz = 0;

  const alignXZ = () => {
    if (align === 'min') {
      dx = tgtB.min[0] - objB.min[0];
      dz = tgtB.min[2] - objB.min[2];
    } else if (align === 'max') {
      dx = tgtB.max[0] - objB.max[0];
      dz = tgtB.max[2] - objB.max[2];
    } else {
      dx = tgtB.center[0] - objB.center[0];
      dz = tgtB.center[2] - objB.center[2];
    }
  };

  const alignLateral = (axis: 0 | 2): number => {
    if (align === 'min') return tgtB.min[axis] - objB.min[axis];
    if (align === 'max') return tgtB.max[axis] - objB.max[axis];
    return tgtB.center[axis] - objB.center[axis];
  };

  const alignYForSide = () => {
    if (align === 'center') {
      dy = tgtB.center[1] - objB.center[1];
    } else if (align === 'max') {
      dy = tgtB.max[1] - objB.max[1];
    } else {
      // 'floor' or 'min': align bottoms flush on the same supporting plane
      dy = tgtB.min[1] - objB.min[1];
    }
  };

  switch (relation) {
    case 'on_top':
    case 'above': {
      alignXZ();
      dy = tgtB.max[1] + gap - objB.min[1];
      break;
    }
    case 'under': {
      alignXZ();
      dy = tgtB.min[1] - gap - objB.max[1];
      break;
    }
    case 'right':
    case 'next_to': {
      dx = tgtB.max[0] + gap - objB.min[0];
      dz = alignLateral(2);
      alignYForSide();
      break;
    }
    case 'left': {
      dx = tgtB.min[0] - gap - objB.max[0];
      dz = alignLateral(2);
      alignYForSide();
      break;
    }
    case 'front': {
      dz = tgtB.max[2] + gap - objB.min[2];
      dx = alignLateral(0);
      alignYForSide();
      break;
    }
    case 'back': {
      dz = tgtB.min[2] - gap - objB.max[2];
      dx = alignLateral(0);
      alignYForSide();
      break;
    }
    case 'center': {
      dx = tgtB.center[0] - objB.center[0];
      dz = tgtB.center[2] - objB.center[2];
      dy = align === 'floor' ? tgtB.min[1] - objB.min[1] : tgtB.center[1] - objB.center[1];
      break;
    }
  }

  return translateObjectByWorldDelta(obj, [dx + offX, dy + offY, dz + offZ]);
}

const _aimBox = new THREE.Box3();
const _aimMeshBox = new THREE.Box3();

/**
 * Computes the world-space visual center of a target object for LookAt/camera framing
 * so tracking cameras aim at the middle of the character/object instead of its floor origin (Y=0).
 * Assumes world matrices under scene root are already up to date.
 */
export function computeObjectLookAtWorldPoint(
  targetObj: THREE.Object3D,
  out: THREE.Vector3 = new THREE.Vector3()
): THREE.Vector3 {
  _aimBox.makeEmpty();
  let hasGeo = false;
  traverseVisibleBoundsMeshes(targetObj, (m) => {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    if (!m.geometry.boundingBox) return;
    _aimMeshBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
    if (!_aimMeshBox.isEmpty()) {
      _aimBox.union(_aimMeshBox);
      hasGeo = true;
    }
  });
  if (hasGeo && !_aimBox.isEmpty()) {
    return _aimBox.getCenter(out);
  }
  return targetObj.getWorldPosition(out);
}

/**
 * Orients `obj` toward `targetWorld` respecting asset forward/beam axis conventions
 * (e.g., spot_light / directional_light shine along local -Y, while standard objects use +Z).
 */
export function orientObjectLookAt(
  obj: THREE.Object3D,
  targetWorld: THREE.Vector3,
  assetKey?: string
): void {
  obj.lookAt(targetWorld);
  if (assetKey === 'spot_light' || assetKey === 'directional_light') {
    obj.rotateX(-Math.PI / 2);
  }
}

export function remapLocalTransformBetweenParents(
  pos: Vec3Tuple,
  rot: Vec3Tuple,
  scl: Vec3Tuple,
  oldParentWorld: THREE.Matrix4,
  newParentWorldInv: THREE.Matrix4
): { position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple } {
  const localQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ')
  );
  const localMat = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    localQuat,
    new THREE.Vector3(scl[0], scl[1], scl[2])
  );
  const worldMat = new THREE.Matrix4().multiplyMatrices(oldParentWorld, localMat);
  const nextLocalMat = new THREE.Matrix4().multiplyMatrices(newParentWorldInv, worldMat);
  const outPos = new THREE.Vector3();
  const outQuat = new THREE.Quaternion();
  const outScl = new THREE.Vector3();
  nextLocalMat.decompose(outPos, outQuat, outScl);
  const outEuler = new THREE.Euler().setFromQuaternion(outQuat, 'XYZ');
  return {
    position: [round3(outPos.x), round3(outPos.y), round3(outPos.z)],
    rotation: [round3(outEuler.x), round3(outEuler.y), round3(outEuler.z)],
    scale: [round3(outScl.x), round3(outScl.y), round3(outScl.z)],
  };
}

export function remapNodeForParentChange(
  node: SceneNodeMeta,
  oldParentWorld: THREE.Matrix4,
  newParentWorld: THREE.Matrix4
): { position: Vec3Tuple; rotation: Vec3Tuple; scale: Vec3Tuple; keyframes: Keyframe[] } {
  if (Math.abs(newParentWorld.determinant()) < 1e-10) {
    return {
      position: [...node.position] as Vec3Tuple,
      rotation: [...node.rotation] as Vec3Tuple,
      scale: [...node.scale] as Vec3Tuple,
      keyframes: node.keyframes,
    };
  }
  const newParentWorldInv = new THREE.Matrix4().copy(newParentWorld).invert();
  const baseTf = remapLocalTransformBetweenParents(
    node.position,
    node.rotation,
    node.scale,
    oldParentWorld,
    newParentWorldInv
  );
  const remappedKeyframes = node.keyframes.map((kf) => {
    if (!kf.position && !kf.rotation && !kf.scale) return kf;
    const kfTf = remapLocalTransformBetweenParents(
      kf.position ?? node.position,
      kf.rotation ?? node.rotation,
      kf.scale ?? node.scale,
      oldParentWorld,
      newParentWorldInv
    );
    return {
      ...kf,
      position: kf.position ? kfTf.position : undefined,
      rotation: kf.rotation ? kfTf.rotation : undefined,
      scale: kf.scale ? kfTf.scale : undefined,
    };
  });
  return { ...baseTf, keyframes: remappedKeyframes };
}

