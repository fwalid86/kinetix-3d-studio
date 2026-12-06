import * as THREE from 'three';
import { Vec3Tuple } from '../types/studio';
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

export function computeObjectWorldBounds(obj: THREE.Object3D): ObjectWorldBoundsResult {
  obj.updateMatrixWorld(true);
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

  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (!m.isMesh || m.userData?.isHelperMesh || !m.geometry) return;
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
    obj.parent.updateMatrixWorld(true);
    const localVec = obj.parent.worldToLocal(
      new THREE.Vector3(worldPos[0], worldPos[1], worldPos[2])
    );
    obj.position.copy(localVec);
  } else {
    obj.position.set(worldPos[0], worldPos[1], worldPos[2]);
  }
  obj.updateMatrixWorld(true);
  return [round3(obj.position.x), round3(obj.position.y), round3(obj.position.z)];
}

export function translateObjectByWorldDelta(
  obj: THREE.Object3D,
  deltaWorld: Vec3Tuple
): Vec3Tuple {
  obj.updateMatrixWorld(true);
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
    relation === 'on_top' || relation === 'under' || relation === 'center'
      ? 0
      : relation === 'above'
      ? 0.5
      : 0.25;
  const gap = typeof opts.gap === 'number' && Number.isFinite(opts.gap) ? opts.gap : defaultGap;
  const offset = opts.offset ?? [0, 0, 0];
  const align = opts.align ?? (relation === 'on_top' || relation === 'above' || relation === 'under' || relation === 'center' ? 'center' : 'floor');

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
      dz = tgtB.center[2] - objB.center[2];
      alignYForSide();
      break;
    }
    case 'left': {
      dx = tgtB.min[0] - gap - objB.max[0];
      dz = tgtB.center[2] - objB.center[2];
      alignYForSide();
      break;
    }
    case 'front': {
      dz = tgtB.max[2] + gap - objB.min[2];
      dx = tgtB.center[0] - objB.center[0];
      alignYForSide();
      break;
    }
    case 'back': {
      dz = tgtB.min[2] - gap - objB.max[2];
      dx = tgtB.center[0] - objB.center[0];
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

  return translateObjectByWorldDelta(obj, [
    dx + (Number.isFinite(offset[0]) ? offset[0] : 0),
    dy + (Number.isFinite(offset[1]) ? offset[1] : 0),
    dz + (Number.isFinite(offset[2]) ? offset[2] : 0),
  ]);
}
