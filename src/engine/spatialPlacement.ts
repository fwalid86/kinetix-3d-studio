import * as THREE from 'three';
import { Keyframe, LookAtSurfaceMode, SceneNodeMeta, Vec3Tuple } from '../types/studio';
import { AiRelativeRelation } from '../types/aiDirector';
import { validateAndRepairMeshTopology } from './modelerGeometry';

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
  visit: (mesh: THREE.Mesh) => void,
  excludeSubtree?: THREE.Object3D
): void {
  const walk = (cur: THREE.Object3D, isRoot: boolean) => {
    if (excludeSubtree && cur === excludeSubtree) return;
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

export function computeObjectWorldBounds(
  obj: THREE.Object3D,
  excludeSubtree?: THREE.Object3D
): ObjectWorldBoundsResult {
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

  traverseVisibleBoundsMeshes(
    obj,
    (m) => {
      if (!m.geometry.boundingBox) {
        m.geometry.computeBoundingBox();
      }
      if (!m.geometry.boundingBox) return;
      meshBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
      if (!meshBox.isEmpty()) {
        box.union(meshBox);
        hasGeometry = true;
      }
    },
    excludeSubtree
  );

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
  const tgtB = computeObjectWorldBounds(surfaceTarget, obj);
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
  traverseVisibleBoundsMeshes(
    surfaceTarget,
    (m) => {
      surfaceMeshes.push(m);
    },
    obj
  );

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
  const tgtB = computeObjectWorldBounds(target, obj);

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
  const tgtB = computeObjectWorldBounds(target, obj);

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
 * Computes the child-index path from `root` down to `descendant`.
 * Returns `[]` if `descendant === root`, or `undefined` if `root` is not an ancestor.
 */
export function computeObjectDescendantPath(
  root: THREE.Object3D,
  descendant: THREE.Object3D
): number[] | undefined {
  if (descendant === root) return [];
  const reversed: number[] = [];
  let cur: THREE.Object3D | null = descendant;
  while (cur && cur !== root) {
    const parent: THREE.Object3D | null = cur.parent;
    if (!parent) return undefined;
    const idx = parent.children.indexOf(cur);
    if (idx < 0) return undefined;
    reversed.push(idx);
    cur = parent;
  }
  if (cur !== root) return undefined;
  return reversed.reverse();
}

/**
 * Resolves a descendant `THREE.Object3D` under `root` by child-index path.
 * Falls back to `root` if any index in `path` is missing.
 */
export function resolveObjectDescendantByPath(
  root: THREE.Object3D,
  path?: number[]
): THREE.Object3D {
  if (!path || path.length === 0) return root;
  let cur: THREE.Object3D = root;
  for (let i = 0; i < path.length; i += 1) {
    const idx = path[i];
    if (!Number.isInteger(idx) || idx < 0 || idx >= cur.children.length) {
      return root;
    }
    cur = cur.children[idx];
  }
  return cur;
}

/**
 * Converts a world-space point into the local coordinate space of `targetObj`
 * (or its descendant at `meshPath`).
 */
export function worldPointToObjectLocalSurface(
  targetObj: THREE.Object3D,
  worldPoint: Vec3Tuple,
  meshPath?: number[]
): Vec3Tuple {
  const anchorObj = resolveObjectDescendantByPath(targetObj, meshPath);
  anchorObj.updateWorldMatrix(true, false);
  const local = anchorObj.worldToLocal(
    new THREE.Vector3(worldPoint[0], worldPoint[1], worldPoint[2])
  );
  return [local.x, local.y, local.z];
}

const _surfTri = new THREE.Triangle();
const _surfClosest = new THREE.Vector3();
const _surfBest = new THREE.Vector3();
const _surfCenter = new THREE.Vector3();
const _surfDir = new THREE.Vector3();
const _surfLocalObs = new THREE.Vector3();
const _surfLocalClamp = new THREE.Vector3();
const _surfRaycaster = new THREE.Raycaster();

/**
 * Computes the nearest point on the visible outer surface of `targetObj` facing `observerWorldPos`.
 * Uses exact world-space triangle closest-point for low/mid-poly meshes (cubes, primitives, props),
 * and raycast + local bounding-box clamping fallback for high-poly models.
 */
export function computeClosestSurfaceWorldPoint(
  targetObj: THREE.Object3D,
  observerWorldPos: THREE.Vector3,
  out: THREE.Vector3 = new THREE.Vector3()
): THREE.Vector3 {
  const meshes: THREE.Mesh[] = [];
  let totalTris = 0;
  _aimBox.makeEmpty();

  traverseVisibleBoundsMeshes(targetObj, (m) => {
    m.updateWorldMatrix(true, false);
    const posAttr = m.geometry.getAttribute('position') as
      | THREE.BufferAttribute
      | THREE.InterleavedBufferAttribute
      | undefined;
    if (!posAttr || posAttr.count < 3) return;
    meshes.push(m);
    const idx = m.geometry.getIndex();
    totalTris += idx ? Math.floor(idx.count / 3) : Math.floor(posAttr.count / 3);
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    if (m.geometry.boundingBox) {
      _aimMeshBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
      if (!_aimMeshBox.isEmpty()) _aimBox.union(_aimMeshBox);
    }
  });

  if (meshes.length === 0) {
    return targetObj.getWorldPosition(out);
  }

  let bestDistSq = Infinity;
  let found = false;

  if (totalTris <= 2000) {
    for (let mi = 0; mi < meshes.length; mi += 1) {
      const m = meshes[mi];
      const posAttr = m.geometry.getAttribute('position') as
        | THREE.BufferAttribute
        | THREE.InterleavedBufferAttribute;
      const idx = m.geometry.getIndex();
      const mat = m.matrixWorld;
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(posAttr.count / 3);
      for (let ti = 0; ti < triCount; ti += 1) {
        const i0 = idx ? idx.getX(ti * 3) : ti * 3;
        const i1 = idx ? idx.getX(ti * 3 + 1) : ti * 3 + 1;
        const i2 = idx ? idx.getX(ti * 3 + 2) : ti * 3 + 2;
        _surfTri.a.fromBufferAttribute(posAttr, i0).applyMatrix4(mat);
        _surfTri.b.fromBufferAttribute(posAttr, i1).applyMatrix4(mat);
        _surfTri.c.fromBufferAttribute(posAttr, i2).applyMatrix4(mat);
        _surfTri.closestPointToPoint(observerWorldPos, _surfClosest);
        const dSq = _surfClosest.distanceToSquared(observerWorldPos);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          _surfBest.copy(_surfClosest);
          found = true;
        }
      }
    }
    if (found) {
      return out.copy(_surfBest);
    }
  }

  // High-poly fallback: raycast toward visual center, then local bounding-box clamp
  if (!_aimBox.isEmpty()) {
    _aimBox.getCenter(_surfCenter);
    _surfDir.subVectors(_surfCenter, observerWorldPos);
    if (_surfDir.lengthSq() > 1e-8) {
      _surfDir.normalize();
      _surfRaycaster.set(observerWorldPos, _surfDir);
      const hits = _surfRaycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        return out.copy(hits[0].point);
      }
    }
  }

  for (let mi = 0; mi < meshes.length; mi += 1) {
    const m = meshes[mi];
    if (!m.geometry.boundingBox) continue;
    _surfLocalObs.copy(observerWorldPos);
    m.worldToLocal(_surfLocalObs);
    m.geometry.boundingBox.clampPoint(_surfLocalObs, _surfLocalClamp);
    _surfLocalClamp.applyMatrix4(m.matrixWorld);
    const dSq = _surfLocalClamp.distanceToSquared(observerWorldPos);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      _surfBest.copy(_surfLocalClamp);
      found = true;
    }
  }

  if (found) {
    return out.copy(_surfBest);
  }
  return !_aimBox.isEmpty() ? _aimBox.getCenter(out) : targetObj.getWorldPosition(out);
}

/**
 * Computes the world-space LookAt target point on `targetObj`.
 * - `'facing_surface'`: tracks the nearest facing outer surface relative to `observerWorldPos`.
 * - `'surface_point'` (or explicit `localSurfacePoint` when not `'center'`): tracks a pinned spot
 *   on the target (or descendant at `meshPath`), independent of pivot shifts.
 * - `'center'`: tracks the visual bounding-box center (also independent of pivot shifts).
 */
export function computeObjectLookAtWorldPoint(
  targetObj: THREE.Object3D,
  out: THREE.Vector3 = new THREE.Vector3(),
  localSurfacePoint?: Vec3Tuple,
  meshPath?: number[],
  options?: {
    surfaceMode?: LookAtSurfaceMode;
    observerWorldPos?: THREE.Vector3;
  }
): THREE.Vector3 {
  if (options?.surfaceMode === 'facing_surface' && options.observerWorldPos) {
    return computeClosestSurfaceWorldPoint(targetObj, options.observerWorldPos, out);
  }
  if (
    options?.surfaceMode !== 'center' &&
    Array.isArray(localSurfacePoint) &&
    localSurfacePoint.length >= 3 &&
    Number.isFinite(localSurfacePoint[0]) &&
    Number.isFinite(localSurfacePoint[1]) &&
    Number.isFinite(localSurfacePoint[2])
  ) {
    const anchorObj = resolveObjectDescendantByPath(targetObj, meshPath);
    anchorObj.updateWorldMatrix(true, false);
    return out
      .set(localSurfacePoint[0], localSurfacePoint[1], localSurfacePoint[2])
      .applyMatrix4(anchorObj.matrixWorld);
  }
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

const _orbitObsPos = new THREE.Vector3();
const _orbitTgtPos = new THREE.Vector3();
const _orbitTgtQuat = new THREE.Quaternion();
const _orbitTgtQuatInv = new THREE.Quaternion();
const _orbitOffset = new THREE.Vector3();
const _evalTargetA = new THREE.Vector3();
const _evalPosB = new THREE.Vector3();

/**
 * Computes `observerObj`'s offset relative to `targetObj` in `targetObj`'s
 * unscaled rotated world orientation frame, so orbiting stays at an exact circular radius
 * even if `targetObj` is scaled non-uniformly.
 */
export function computeLookAtOrbitLocalOffset(
  observerObj: THREE.Object3D,
  targetObj: THREE.Object3D
): Vec3Tuple {
  observerObj.updateWorldMatrix(true, false);
  targetObj.updateWorldMatrix(true, false);
  observerObj.getWorldPosition(_orbitObsPos);
  targetObj.getWorldPosition(_orbitTgtPos);
  targetObj.getWorldQuaternion(_orbitTgtQuat);
  _orbitTgtQuatInv.copy(_orbitTgtQuat).invert();
  _orbitOffset.subVectors(_orbitObsPos, _orbitTgtPos).applyQuaternion(_orbitTgtQuatInv);
  return [
    Number(_orbitOffset.x.toFixed(5)),
    Number(_orbitOffset.y.toFixed(5)),
    Number(_orbitOffset.z.toFixed(5)),
  ];
}

/**
 * Moves `observerObj` in world space so it revolves with `targetObj`'s rotation
 * at the given `localOffset` in `targetObj`'s unscaled orientation frame.
 */
export function applyLookAtOrbitPosition(
  observerObj: THREE.Object3D,
  targetObj: THREE.Object3D,
  localOffset: Vec3Tuple
): void {
  targetObj.updateWorldMatrix(true, false);
  targetObj.getWorldPosition(_orbitTgtPos);
  targetObj.getWorldQuaternion(_orbitTgtQuat);
  _orbitOffset
    .set(localOffset[0], localOffset[1], localOffset[2])
    .applyQuaternion(_orbitTgtQuat)
    .add(_orbitTgtPos);
  setObjectWorldPosition(observerObj, [_orbitOffset.x, _orbitOffset.y, _orbitOffset.z]);
}

/**
 * Evaluates LookAt constraints in two passes:
 * 1) Repositions any observers with `lookAtOrbitEnabled` so they revolve around their target.
 * 2) Orients all LookAt observers toward their target surface/point/center.
 */
export function evaluateSceneLookAtConstraints(
  nodes: SceneNodeMeta[],
  resolveObject: (id: string) => THREE.Object3D | undefined,
  options?: {
    skipOrbitIds?: Set<string>;
    onOriented?: (node: SceneNodeMeta, worldTarget: THREE.Vector3) => void;
  }
): void {
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (
      !n.lookAtTargetId ||
      n.lookAtTargetId === n.id ||
      !n.lookAtOrbitEnabled ||
      !n.lookAtOrbitLocalOffset ||
      n.parentId === n.lookAtTargetId ||
      options?.skipOrbitIds?.has(n.id)
    ) {
      continue;
    }
    const o = resolveObject(n.id);
    const tObj = resolveObject(n.lookAtTargetId);
    if (!o || !tObj) continue;
    applyLookAtOrbitPosition(o, tObj, n.lookAtOrbitLocalOffset);
  }

  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (!n.lookAtTargetId || n.lookAtTargetId === n.id) continue;
    const o = resolveObject(n.id);
    const tObj = resolveObject(n.lookAtTargetId);
    if (!o || !tObj) continue;
    o.updateWorldMatrix(true, false);
    o.getWorldPosition(_evalPosB);
    computeObjectLookAtWorldPoint(
      tObj,
      _evalTargetA,
      n.lookAtTargetLocalPoint,
      n.lookAtTargetMeshPath,
      {
        surfaceMode: n.lookAtSurfaceMode,
        observerWorldPos: _evalPosB,
      }
    );
    if (_evalTargetA.distanceToSquared(_evalPosB) < 1e-6) continue;
    orientObjectLookAt(o, _evalTargetA, n.assetKey);
    o.updateMatrixWorld(true);
    options?.onOriented?.(n, _evalTargetA);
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

export type UniversalAnchorName =
  | 'top'
  | 'bottom'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'center'
  | 'top_front'
  | 'top_back'
  | 'bottom_front'
  | 'bottom_back';

const UNIVERSAL_ANCHOR_SET = new Set<string>([
  'top',
  'bottom',
  'front',
  'back',
  'left',
  'right',
  'center',
  'top_front',
  'top_back',
  'bottom_front',
  'bottom_back',
]);

function pickBoundsAnchorPoint(
  min: Vec3Tuple,
  max: Vec3Tuple,
  center: Vec3Tuple,
  anchor: string
): Vec3Tuple {
  switch (anchor) {
    case 'top':
      return [center[0], max[1], center[2]];
    case 'bottom':
      return [center[0], min[1], center[2]];
    case 'front':
      return [center[0], center[1], max[2]];
    case 'back':
      return [center[0], center[1], min[2]];
    case 'left':
      return [min[0], center[1], center[2]];
    case 'right':
      return [max[0], center[1], center[2]];
    case 'top_front':
      return [center[0], max[1], max[2]];
    case 'top_back':
      return [center[0], max[1], min[2]];
    case 'bottom_front':
      return [center[0], min[1], max[2]];
    case 'bottom_back':
      return [center[0], min[1], min[2]];
    case 'center':
    default:
      return [center[0], center[1], center[2]];
  }
}

function getAnchorOutwardNormal(anchor: string): Vec3Tuple {
  switch (anchor) {
    case 'top':
      return [0, 1, 0];
    case 'bottom':
      return [0, -1, 0];
    case 'front':
      return [0, 0, 1];
    case 'back':
      return [0, 0, -1];
    case 'left':
      return [-1, 0, 0];
    case 'right':
      return [1, 0, 0];
    case 'top_front':
      return [0, 0.7071, 0.7071];
    case 'top_back':
      return [0, 0.7071, -0.7071];
    case 'bottom_front':
      return [0, -0.7071, 0.7071];
    case 'bottom_back':
      return [0, -0.7071, -0.7071];
    default:
      return [0, 0, 0];
  }
}

/**
 * Computes an anchor point in `parentRoot`'s local space using only its intrinsic geometry
 * (skipping helper meshes and auto-socket subtrees so attached props never shift the socket).
 */
export function computeUniversalSocketLocalPoint(
  parentRoot: THREE.Object3D,
  anchor: string
): Vec3Tuple {
  parentRoot.updateWorldMatrix(true, true);
  const invParent = new THREE.Matrix4().copy(parentRoot.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const meshBox = new THREE.Box3();
  const totalBox = new THREE.Box3();
  let hasGeometry = false;

  const walk = (cur: THREE.Object3D, isRoot: boolean) => {
    if (!isRoot) {
      if (!cur.visible) return;
      if (cur.userData?.isAutoSocket) return;
    }
    const m = cur as THREE.Mesh;
    if (m.isMesh && !m.userData?.isHelperMesh && m.geometry) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox) {
        relMat.multiplyMatrices(invParent, m.matrixWorld);
        meshBox.copy(m.geometry.boundingBox).applyMatrix4(relMat);
        if (!meshBox.isEmpty()) {
          totalBox.union(meshBox);
          hasGeometry = true;
        }
      }
    }
    for (const ch of cur.children) {
      walk(ch, false);
    }
  };
  walk(parentRoot, true);

  if (!hasGeometry || totalBox.isEmpty()) {
    return [0, 0, 0];
  }
  const c = new THREE.Vector3();
  totalBox.getCenter(c);
  return pickBoundsAnchorPoint(
    [round3(totalBox.min.x), round3(totalBox.min.y), round3(totalBox.min.z)],
    [round3(totalBox.max.x), round3(totalBox.max.y), round3(totalBox.max.z)],
    [round3(c.x), round3(c.y), round3(c.z)],
    anchor.toLowerCase()
  );
}

/**
 * Registers or updates a named custom attachment socket on ANY Three.js object.
 */
export function registerObjectSocket(
  parentRoot: THREE.Object3D,
  socketName: string,
  localPos: Vec3Tuple,
  localRot: Vec3Tuple = [0, 0, 0]
): THREE.Group {
  const store = (parentRoot.userData.customSockets ??= {}) as Record<string, THREE.Group>;
  let sock = store[socketName];
  if (!sock) {
    sock = new THREE.Group();
    sock.name = `socket_${socketName}`;
    store[socketName] = sock;
  }
  sock.userData.isAutoSocket = false;
  sock.userData.isCustomSocket = true;
  if (sock.parent !== parentRoot) {
    parentRoot.add(sock);
  }
  sock.position.set(localPos[0], localPos[1], localPos[2]);
  sock.rotation.set(localRot[0], localRot[1], localRot[2]);
  sock.updateMatrixWorld(true);
  return sock;
}

/**
 * Resolves an attachment socket on ANY object in priority order:
 * 1. Humanoid rig sockets (`handR`, `handL`, `head`, `back`, `chest`)
 * 2. Explicitly registered `userData.customSockets[socketName]` or cached auto-socket
 * 3. Named child sub-part / joint inside `parentRoot`
 * 4. Universal bounding-box anchor (`top`, `bottom`, `front`, `back`, `left`, `right`, `center`, ...)
 */
export function resolveObjectSocketGroup(
  parentRoot: THREE.Object3D,
  socketName: string
): THREE.Object3D | undefined {
  if (!socketName || typeof socketName !== 'string') return undefined;
  const trimmed = socketName.trim();
  if (!trimmed) return undefined;

  const humanRig = parentRoot.userData?.humanRig as
    | { sockets?: Record<string, THREE.Group> }
    | undefined;
  if (humanRig?.sockets?.[trimmed]) {
    return humanRig.sockets[trimmed];
  }

  const customSockets = parentRoot.userData?.customSockets as
    | Record<string, THREE.Group>
    | undefined;
  const existingCustom = customSockets?.[trimmed];
  if (existingCustom) {
    if (existingCustom.parent !== parentRoot) {
      parentRoot.add(existingCustom);
    }
    if (existingCustom.userData?.isAutoSocket) {
      const pt = computeUniversalSocketLocalPoint(parentRoot, trimmed.toLowerCase());
      existingCustom.position.set(pt[0], pt[1], pt[2]);
      existingCustom.updateMatrixWorld(true);
    }
    return existingCustom;
  }

  // Search named sub-parts/joints inside parentRoot (exact then normalized)
  const norm = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, '');
  const targetNorm = norm(trimmed);
  let exactMatch: THREE.Object3D | undefined;
  let fuzzyMatch: THREE.Object3D | undefined;

  const searchSubPart = (cur: THREE.Object3D, isRoot: boolean) => {
    if (exactMatch) return;
    if (!isRoot) {
      if (cur.userData?.isHelperMesh || cur.userData?.isAutoSocket) return;
      if (cur.name === trimmed) {
        exactMatch = cur;
        return;
      }
      if (!fuzzyMatch && cur.name && norm(cur.name) === targetNorm) {
        fuzzyMatch = cur;
      }
    }
    for (const ch of cur.children) {
      searchSubPart(ch, false);
      if (exactMatch) return;
    }
  };
  searchSubPart(parentRoot, true);
  if (exactMatch || fuzzyMatch) {
    return exactMatch ?? fuzzyMatch;
  }

  // Universal geometric anchor socket for ANY object
  const lower = trimmed.toLowerCase();
  if (UNIVERSAL_ANCHOR_SET.has(lower)) {
    const pt = computeUniversalSocketLocalPoint(parentRoot, lower);
    const store = (parentRoot.userData.customSockets ??= {}) as Record<string, THREE.Group>;
    const autoSock = new THREE.Group();
    autoSock.name = `socket_${lower}`;
    autoSock.userData.isAutoSocket = true;
    autoSock.position.set(pt[0], pt[1], pt[2]);
    parentRoot.add(autoSock);
    autoSock.updateMatrixWorld(true);
    store[trimmed] = autoSock;
    return autoSock;
  }

  return undefined;
}

export function listAvailableObjectSockets(parentRoot: THREE.Object3D): string[] {
  const names = new Set<string>();
  const humanRig = parentRoot.userData?.humanRig as
    | { sockets?: Record<string, THREE.Group> }
    | undefined;
  if (humanRig?.sockets) {
    for (const k of Object.keys(humanRig.sockets)) names.add(k);
  }
  const customSockets = parentRoot.userData?.customSockets as
    | Record<string, THREE.Group>
    | undefined;
  if (customSockets) {
    for (const [k, grp] of Object.entries(customSockets)) {
      if (!grp?.userData?.isAutoSocket) names.add(k);
    }
  }
  return Array.from(names);
}

/**
 * Moves `obj` in world space so `obj`'s anchor (`top|bottom|front|back|left|right|center|...`)
 * snaps flush against `target`'s anchor (+ outward gap + optional world offset).
 */
export function connectObjectAnchors(
  obj: THREE.Object3D,
  target: THREE.Object3D,
  objAnchor: UniversalAnchorName | string = 'bottom',
  targetAnchor: UniversalAnchorName | string = 'top',
  gap = 0,
  offset: Vec3Tuple = [0, 0, 0]
): Vec3Tuple {
  const objB = computeObjectWorldBounds(obj);
  const tgtB = computeObjectWorldBounds(target, obj);
  const objPt = pickBoundsAnchorPoint(objB.min, objB.max, objB.center, String(objAnchor).toLowerCase());
  const tgtPt = pickBoundsAnchorPoint(tgtB.min, tgtB.max, tgtB.center, String(targetAnchor).toLowerCase());
  const n = getAnchorOutwardNormal(String(targetAnchor).toLowerCase());
  const g = Number.isFinite(gap) ? gap : 0;
  const offX = Number.isFinite(offset[0]) ? offset[0] : 0;
  const offY = Number.isFinite(offset[1]) ? offset[1] : 0;
  const offZ = Number.isFinite(offset[2]) ? offset[2] : 0;

  return translateObjectByWorldDelta(obj, [
    tgtPt[0] + n[0] * g + offX - objPt[0],
    tgtPt[1] + n[1] * g + offY - objPt[1],
    tgtPt[2] + n[2] * g + offZ - objPt[2],
  ]);
}

export interface SpatialDiagnosticIssue {
  severity: 'warn' | 'info';
  code:
    | 'detached_child'
    | 'center_pivot_hinge'
    | 'orphan_component'
    | 'inverted_hand_prop'
    | 'floating_root'
    | 'sunk_below_floor'
    | 'overlapping_objects'
    | 'child_overlap'
    | 'mesh_topology_error'
    | 'mesh_topology_warning'
    | 'empty_scene';
  nodeId?: string;
  nodeName?: string;
  message: string;
}

const HINGE_NAMED_PART_RE =
  /\b(lengan|arm|bahu|shoulder|siku|elbow|kaki|leg|paha|thigh|lutut|knee|betis|shin|pintu|door|jendela|window|kap|hood|bagasi|trunk|tutup|lid|sayap|wing|ekor|tail|boom|jib|crane|rahang|jaw|flap|palang|barrier|gerbang|gate|belalai|neck|leher)\b/i;

const SPIN_PART_EXEMPT_RE =
  /roda|wheel|tire|ban|rotor|propeller|baling|blade|turbin|kipas|fan|gear|gir|cog|jarum|spinner|roller|drum|pulley|katrol/i;

const ORPHAN_COMPONENT_NAME_RE =
  /\b(mata|blade|bilah|besi|ujung|tip|gagang|handle|pegangan|grip|kepala_?(?:palu|cangkul|kapak|sekop|bor|robot)|hammer_?head|hoe_?head|axe_?head|roda|wheel|ban|tire|knop|knob|lensa|lens|sirip|fin|baling|propeller|cakar|claw|paruh|beak|tanduk|horn|tutup|lid|cap|topi|hat|caping|helm|helmet|visor|bumper|knalpot|exhaust|spion|mirror|stang|handlebar|pedal)\b/i;

const FLYING_OR_ELEVATED_RE =
  /awan|cloud|sun|matahari|moon|bulan|star|bintang|drone|pesawat|helikopter|heli|burung|bird|lamp|lampu|light|cam|kamera|callout|counter|banner|title|judul|text|teks|balon|roket|rocket|planet|ufo|butterfly|kupu|sign|papan/i;

const GROUND_OR_TERRAIN_RE =
  /terrain|tanah|ground|floor|lantai|lahan|petak|kebun|sawah|ladang|taman|gundukan|trotoar|lapangan|halaman|pekarangan|teras|lintasan|water|air|sea|laut|ocean|river|sungai|oasis|pond|kolam|road|jalan|sand|pasir|grass|rumput|soil|dirt|mud|field|plot|patch|meadow|lawn|yard|stage_plinth|world_terrain|panggung|helipad|plinth/i;

const FLAT_PLATFORM_EXTRA_RE =
  /alas|platform|podium|stage|deck|slab|pad|meja|table|desk|pedestal|base|karpet|tikar|rug|mat|carpet|counter|shelf|bench|rak|bangku|kursi|bale|sofa|kasur|bed|dock|dermaga/i;

const ARCHITECTURAL_OR_STRUCTURE_RE =
  /dinding|tembok|wall|atap|roof|pintu|door|jendela|window|pagar|fence|tiang|pillar|column|balok|beam|tangga|stair|jembatan|bridge|kusen|frame|pondasi|foundation|cerobong|chimney|balkon|balcony|kanopi|canopy|gazebo|arch|gerbang|gate/i;

function getAncestorChain(node: SceneNodeMeta, nodeById: Map<string, SceneNodeMeta>): Set<string> {
  const set = new Set<string>();
  let cur = node.parentId;
  while (cur && !set.has(cur)) {
    set.add(cur);
    cur = nodeById.get(cur)?.parentId;
  }
  return set;
}

function areHierarchyRelated(
  a: SceneNodeMeta,
  b: SceneNodeMeta,
  nodeById: Map<string, SceneNodeMeta>
): boolean {
  if (a.id === b.id) return true;
  if (a.parentId && a.parentId === b.parentId) return true;
  const ancA = getAncestorChain(a, nodeById);
  if (ancA.has(b.id)) return true;
  const ancB = getAncestorChain(b, nodeById);
  if (ancB.has(a.id)) return true;
  for (const id of ancA) {
    if (ancB.has(id)) return true;
  }
  return false;
}

function isHugeTerrainBounds(node: SceneNodeMeta, b: ObjectWorldBoundsResult): boolean {
  if (node.assetKey === 'world_terrain') return true;
  if (GROUND_OR_TERRAIN_RE.test(node.name) && b.size[0] >= 18 && b.size[2] >= 18) {
    return true;
  }
  // Wide flat slabs/floors (>= 7x7m footprint and <= 2.0m tall) behave as immovable terrain/floors
  return b.size[0] >= 7.0 && b.size[2] >= 7.0 && b.size[1] <= 2.0;
}

function isFlatBasePlatform(node: SceneNodeMeta, b: ObjectWorldBoundsResult): boolean {
  if (node.assetKey === 'stage_plinth') return true;
  const isBaseName =
    GROUND_OR_TERRAIN_RE.test(node.name) ||
    GROUND_OR_TERRAIN_RE.test(node.assetKey) ||
    FLAT_PLATFORM_EXTRA_RE.test(node.name);
  if (isBaseName && b.size[1] <= 1.6 && b.size[0] >= 0.8 && b.size[2] >= 0.8) {
    return true;
  }
  // Geometrically wide flat base/pad even if named generically
  const minXZ = Math.min(b.size[0], b.size[2]);
  const areaXZ = b.size[0] * b.size[2];
  return b.size[1] <= 0.75 && minXZ >= 1.0 && areaXZ >= Math.max(1.6, b.size[1] * 3.5);
}

function hasHorizontalFootprintOverlap(
  a: ObjectWorldBoundsResult,
  b: ObjectWorldBoundsResult
): boolean {
  const aCenterInB =
    a.center[0] >= b.min[0] &&
    a.center[0] <= b.max[0] &&
    a.center[2] >= b.min[2] &&
    a.center[2] <= b.max[2];
  if (aCenterInB) return true;
  const ox = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]);
  const oz = Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]);
  if (ox <= 0 || oz <= 0) return false;
  const areaA = Math.max(0.01, a.size[0] * a.size[2]);
  const areaB = Math.max(0.01, b.size[0] * b.size[2]);
  return ox * oz >= 0.35 * Math.min(areaA, areaB);
}

function computeBoxOverlap(
  a: ObjectWorldBoundsResult,
  b: ObjectWorldBoundsResult
): { ox: number; oy: number; oz: number } {
  const ox = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]);
  const oy = Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
  const oz = Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]);
  return { ox, oy, oz };
}

export interface ResolveOverlapsOptions {
  minGap?: number;
  maxIterations?: number;
  movableNodeIds?: Set<string>;
  protectedNodeIds?: Set<string>;
  shiftKeyframes?: boolean;
}

export interface ResolveOverlapsResult {
  movedCount: number;
  movedIds: string[];
  movedNames: string[];
}

const isTreeCanopyAsset = (node: SceneNodeMeta): boolean =>
  node.assetKey === 'realistic_tree_hd' || node.assetKey === 'pine_diorama';

function distanceFromCenterXZToBox(
  cx: number,
  cz: number,
  box: ObjectWorldBoundsResult
): number {
  const dx = Math.max(0, box.min[0] - cx, cx - box.max[0]);
  const dz = Math.max(0, box.min[2] - cz, cz - box.max[2]);
  return Math.hypot(dx, dz);
}

/**
 * Automatically separates overlapping root 3D objects using real Box3 world bounds
 * while preserving parent-child assemblies, architectural parts, vertical stacking on platforms, and terrain.
 */
export function resolveSceneOverlaps(
  nodes: SceneNodeMeta[],
  getObject: (id: string) => THREE.Object3D | undefined,
  opts: ResolveOverlapsOptions = {}
): ResolveOverlapsResult {
  const minGap =
    typeof opts.minGap === 'number' && Number.isFinite(opts.minGap)
      ? Math.max(0.05, opts.minGap)
      : 0.35;
  const maxIterations = Math.max(1, Math.min(8, opts.maxIterations ?? 4));
  const shouldShiftKeyframes = opts.shiftKeyframes !== false;

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const candidates = nodes.filter(
    (n) => !n.parentId && n.visible && n.kind !== 'camera' && n.kind !== 'light'
  );
  if (candidates.length < 2) {
    return { movedCount: 0, movedIds: [], movedNames: [] };
  }

  const movedIdsSet = new Set<string>();

  const applyDeltaToNode = (node: SceneNodeMeta, obj: THREE.Object3D, delta: Vec3Tuple) => {
    const nextPos = translateObjectByWorldDelta(obj, delta);
    node.position = nextPos;
    if (shouldShiftKeyframes && node.keyframes.length > 0) {
      node.keyframes = node.keyframes.map((kf) => ({
        ...kf,
        position: kf.position
          ? [
              round3(kf.position[0] + delta[0]),
              round3(kf.position[1] + delta[1]),
              round3(kf.position[2] + delta[2]),
            ]
          : undefined,
      }));
    }
    movedIdsSet.add(node.id);
  };

  for (let iter = 0; iter < maxIterations; iter++) {
    let anyMovedThisPass = false;

    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const a = candidates[i];
        const b = candidates[j];
        if (areHierarchyRelated(a, b, nodeById)) continue;
        if (
          ARCHITECTURAL_OR_STRUCTURE_RE.test(a.name) &&
          ARCHITECTURAL_OR_STRUCTURE_RE.test(b.name)
        ) {
          continue;
        }

        const objA = getObject(a.id);
        const objB = getObject(b.id);
        if (!objA || !objB) continue;

        const ba = computeObjectWorldBounds(objA);
        const bb = computeObjectWorldBounds(objB);
        if (!ba.hasGeometry || !bb.hasGeometry) continue;
        if (isHugeTerrainBounds(a, ba) || isHugeTerrainBounds(b, bb)) continue;
        if (a.kind === 'shape2d' && b.kind === 'shape2d') continue;

        const { ox, oy, oz } = computeBoxOverlap(ba, bb);
        if (ox <= 0.02 || oy <= 0.015 || oz <= 0.02) continue;

        const aProtected = Boolean(opts.protectedNodeIds?.has(a.id));
        const bProtected = Boolean(opts.protectedNodeIds?.has(b.id));
        const aCanMove =
          !a.locked && !aProtected && (!opts.movableNodeIds || opts.movableNodeIds.has(a.id));
        const bCanMove =
          !b.locked && !bProtected && (!opts.movableNodeIds || opts.movableNodeIds.has(b.id));

        const tryResolvePlatformPair = (
          upper: SceneNodeMeta,
          upperObj: THREE.Object3D,
          upperB: ObjectWorldBoundsResult,
          upperCanMove: boolean,
          base: SceneNodeMeta,
          baseB: ObjectWorldBoundsResult
        ): 'lifted' | 'preserve' | 'none' => {
          if (upper.kind === 'shape2d') return 'none';
          if (!isFlatBasePlatform(base, baseB)) return 'none';
          if (!hasHorizontalFootprintOverlap(upperB, baseB)) return 'none';
          if (upperB.max[1] <= baseB.max[1] + 0.04) return 'none';

          // Shallow grounded trees/foliage whose roots dip slightly below Y=0 should stay put on ground pads
          if (isTreeCanopyAsset(upper) && upperB.min[1] >= -0.35 && upperB.min[1] >= baseB.min[1] - 0.35) {
            return 'preserve';
          }

          const minReasonableY = Math.min(-0.15, baseB.min[1] - 0.12);
          const maxEmbedDepth = Math.min(1.2, baseB.size[1] + 0.15);
          if (
            upperB.min[1] >= minReasonableY &&
            upperB.min[1] >= baseB.max[1] - maxEmbedDepth &&
            upperB.min[1] < baseB.max[1]
          ) {
            if (upperCanMove) {
              const dy = round3(baseB.max[1] - upperB.min[1]);
              if (Math.abs(dy) > 0.015) {
                applyDeltaToNode(upper, upperObj, [0, dy, 0]);
                return 'lifted';
              }
            }
            return 'preserve';
          }
          // Even if protected/locked, never push a flat base platform out from under an upper object
          return 'preserve';
        };

        const resAB = tryResolvePlatformPair(a, objA, ba, aCanMove, b, bb);
        if (resAB === 'lifted') {
          anyMovedThisPass = true;
          continue;
        }
        if (resAB === 'preserve') continue;

        const resBA = tryResolvePlatformPair(b, objB, bb, bCanMove, a, ba);
        if (resBA === 'lifted') {
          anyMovedThisPass = true;
          continue;
        }
        if (resBA === 'preserve') continue;

        // Non-platform overlaps ignore minor grazing (< 0.14m on any axis)
        if (ox <= 0.14 || oy <= 0.14 || oz <= 0.14) continue;

        // Trees have wide canopies; only treat as colliding if the other object enters the trunk zone (~0.65m)
        if (isTreeCanopyAsset(a) && !isTreeCanopyAsset(b)) {
          if (distanceFromCenterXZToBox(ba.center[0], ba.center[2], bb) > 0.65) continue;
        } else if (isTreeCanopyAsset(b) && !isTreeCanopyAsset(a)) {
          if (distanceFromCenterXZToBox(bb.center[0], bb.center[2], ba) > 0.65) continue;
        }

        if (!aCanMove && !bCanMove) continue;

        // If one object is clearly resting mostly on top of a non-platform solid (e.g. crate/stump/mound),
        // gently lift vertically rather than shoving it sideways off the support.
        const aAboveB =
          ba.max[1] > bb.max[1] + 0.15 &&
          ba.min[1] >= bb.max[1] - Math.min(0.28, bb.size[1] * 0.45) &&
          hasHorizontalFootprintOverlap(ba, bb);
        if (aAboveB && a.kind !== 'shape2d') {
          if (aCanMove) {
            const dy = round3(bb.max[1] - ba.min[1]);
            if (dy > 0.01) {
              applyDeltaToNode(a, objA, [0, dy, 0]);
              anyMovedThisPass = true;
            }
          }
          continue;
        }
        const bAboveA =
          bb.max[1] > ba.max[1] + 0.15 &&
          bb.min[1] >= ba.max[1] - Math.min(0.28, ba.size[1] * 0.45) &&
          hasHorizontalFootprintOverlap(bb, ba);
        if (bAboveA && b.kind !== 'shape2d') {
          if (bCanMove) {
            const dy = round3(ba.max[1] - bb.min[1]);
            if (dy > 0.01) {
              applyDeltaToNode(b, objB, [0, dy, 0]);
              anyMovedThisPass = true;
            }
          }
          continue;
        }

        // Shallow intentional grazing contact (< 0.22m on smallest overlap axis) when not stacked at center
        if (Math.min(ox, oy, oz) < 0.22 && (aProtected || bProtected)) {
          continue;
        }

        // Choose which object to move (prefer shape2d, smaller/non-platform, or later object)
        let moveA = false;
        if (aCanMove && !bCanMove) {
          moveA = true;
        } else if (!aCanMove && bCanMove) {
          moveA = false;
        } else if (a.kind === 'shape2d' && b.kind !== 'shape2d') {
          moveA = true;
        } else if (b.kind === 'shape2d' && a.kind !== 'shape2d') {
          moveA = false;
        } else if (isFlatBasePlatform(a, ba) && !isFlatBasePlatform(b, bb)) {
          moveA = false;
        } else if (isFlatBasePlatform(b, bb) && !isFlatBasePlatform(a, ba)) {
          moveA = true;
        } else {
          const footprintA = ba.size[0] * ba.size[2];
          const footprintB = bb.size[0] * bb.size[2];
          moveA = footprintA < footprintB * 0.65;
        }

        const mover = moveA ? a : b;
        const moverObj = moveA ? objA : objB;
        const moverB = moveA ? ba : bb;
        const anchorB = moveA ? bb : ba;

        if (mover.kind === 'shape2d') {
          // Pull label/callout out in front (+Z) or above shorter props so it stays readable
          if (anchorB.size[1] <= 5.5) {
            const dy = round3(anchorB.max[1] + 0.35 - moverB.min[1]);
            applyDeltaToNode(mover, moverObj, [0, dy, 0]);
          } else {
            const dz = round3(anchorB.max[2] + minGap + 0.35 - moverB.min[2]);
            applyDeltaToNode(mover, moverObj, [0, 0, dz]);
          }
          anyMovedThisPass = true;
          continue;
        }

        // Horizontal separation along minimal penetration axis
        let dx = 0;
        let dz = 0;
        if (ox <= oz) {
          const dirX = moverB.center[0] >= anchorB.center[0] ? 1 : -1;
          dx = round3(dirX * (ox + minGap));
        } else {
          const dirZ = moverB.center[2] >= anchorB.center[2] ? 1 : -1;
          dz = round3(dirZ * (oz + minGap));
        }
        if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01) {
          applyDeltaToNode(mover, moverObj, [dx, 0, dz]);
          anyMovedThisPass = true;
        }
      }
    }

    if (!anyMovedThisPass) break;
  }

  const movedIds = Array.from(movedIdsSet);
  return {
    movedCount: movedIds.length,
    movedIds,
    movedNames: movedIds.map((id) => nodeById.get(id)?.name ?? id),
  };
}

/**
 * Inspects live Three.js bounding boxes & parent-child hierarchy across ALL object types
 * (vehicles, machines, architecture, furniture, robots, animals, props, AND humans)
 * to catch disconnected parts, floating roots, floor-sinking objects, or Box3 overlaps right after build.
 */
export function runSpatialIntegrityDiagnostics(
  nodes: SceneNodeMeta[],
  getObject: (id: string) => THREE.Object3D | undefined
): SpatialDiagnosticIssue[] {
  if (nodes.length === 0) {
    return [{ severity: 'info', code: 'empty_scene', message: 'Scene kosong (0 objek).' }];
  }

  const issues: SpatialDiagnosticIssue[] = [];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const boundsCache = new Map<string, ObjectWorldBoundsResult>();

  const getCachedBounds = (id: string): ObjectWorldBoundsResult | null => {
    if (boundsCache.has(id)) return boundsCache.get(id)!;
    const obj = getObject(id);
    if (!obj) return null;
    const b = computeObjectWorldBounds(obj);
    boundsCache.set(id, b);
    return b;
  };

  const boxDistance = (a: ObjectWorldBoundsResult, b: ObjectWorldBoundsResult): number => {
    const dx = Math.max(0, a.min[0] - b.max[0], b.min[0] - a.max[0]);
    const dy = Math.max(0, a.min[1] - b.max[1], b.min[1] - a.max[1]);
    const dz = Math.max(0, a.min[2] - b.max[2], b.min[2] - a.max[2]);
    return Math.hypot(dx, dy, dz);
  };

  const hasPositionKeyframes = (node: SceneNodeMeta): boolean =>
    node.keyframes.some((k) => Array.isArray(k.position));

  for (const node of nodes) {
    if (!node.visible || node.kind === 'camera' || node.kind === 'light') continue;
    const obj = getObject(node.id);
    if (!obj) continue;

    const b = getCachedBounds(node.id);
    if (!b || !b.hasGeometry) continue;

    // 1. Check parent-child attachment gap for ANY child object (meshes, sub-assemblies, child groups)
    if (node.parentId) {
      const parentNode = nodeById.get(node.parentId);
      const parentObj = getObject(node.parentId);
      if (parentNode && parentObj && !hasPositionKeyframes(node)) {
        const siblings = nodes.filter(
          (other) =>
            other.id !== node.id &&
            other.parentId === node.parentId &&
            other.kind !== 'camera' &&
            other.kind !== 'light' &&
            other.visible
        );
        let minGap = Infinity;
        for (const sib of siblings) {
          const sb = getCachedBounds(sib.id);
          if (!sb || !sb.hasGeometry) continue;
          minGap = Math.min(minGap, boxDistance(b, sb));
        }
        // Measure distance to target socket (if attached via socket) or parent world pivot origin
        const socketTarget = node.parentSocket
          ? resolveObjectSocketGroup(parentObj, node.parentSocket)
          : undefined;
        const anchorObj = socketTarget ?? parentObj;
        const anchorOrigin = new THREE.Vector3();
        anchorObj.updateWorldMatrix(true, false);
        anchorObj.getWorldPosition(anchorOrigin);
        const dxO = Math.max(0, b.min[0] - anchorOrigin.x, anchorOrigin.x - b.max[0]);
        const dyO = Math.max(0, b.min[1] - anchorOrigin.y, anchorOrigin.y - b.max[1]);
        const dzO = Math.max(0, b.min[2] - anchorOrigin.z, anchorOrigin.z - b.max[2]);
        const gapToAnchorOrigin = Math.hypot(dxO, dyO, dzO);

        // Measure distance to parent's own intrinsic geometry (excluding child SceneNodes) when not socketed
        let gapToParentSelf = Infinity;
        if (!socketTarget) {
          parentObj.updateWorldMatrix(true, true);
          const ownBox = new THREE.Box3();
          const mBox = new THREE.Box3();
          let hasOwnGeo = false;
          const walkOwn = (cur: THREE.Object3D, isRoot: boolean) => {
            if (!isRoot && (!cur.visible || cur.userData?.nodeId)) return;
            const m = cur as THREE.Mesh;
            if (m.isMesh && !m.userData?.isHelperMesh && m.geometry) {
              if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
              if (m.geometry.boundingBox) {
                mBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
                if (!mBox.isEmpty()) {
                  ownBox.union(mBox);
                  hasOwnGeo = true;
                }
              }
            }
            for (const ch of cur.children) walkOwn(ch, false);
          };
          walkOwn(parentObj, true);
          if (hasOwnGeo && !ownBox.isEmpty()) {
            const c = new THREE.Vector3();
            const s = new THREE.Vector3();
            ownBox.getCenter(c);
            ownBox.getSize(s);
            gapToParentSelf = boxDistance(b, {
              min: [ownBox.min.x, ownBox.min.y, ownBox.min.z],
              max: [ownBox.max.x, ownBox.max.y, ownBox.max.z],
              center: [c.x, c.y, c.z],
              size: [s.x, s.y, s.z],
              worldPosition: [c.x, c.y, c.z],
              hasGeometry: true,
            });
          }
        }

        const rawMaxDim = Math.max(b.size[0], b.size[1], b.size[2]);
        const parentB = getCachedBounds(parentNode.id);
        const parentMaxDim = parentB?.hasGeometry
          ? Math.max(parentB.size[0], parentB.size[1], parentB.size[2])
          : Infinity;
        const parentIsJointPivotOnly =
          !node.parentSocket &&
          parentNode.kind === 'group' &&
          !Number.isFinite(gapToParentSelf);
        const isCompactCompositeGroup =
          !node.parentSocket &&
          parentNode.kind === 'group' &&
          Number.isFinite(minGap) &&
          (Boolean(parentNode.parentSocket) || parentMaxDim <= 2.6);

        const effectiveGap = node.parentSocket
          ? gapToAnchorOrigin
          : parentIsJointPivotOnly
            ? Math.min(gapToAnchorOrigin, minGap)
            : isCompactCompositeGroup
              ? minGap
              : Math.min(minGap, gapToAnchorOrigin, gapToParentSelf);

        const sockLower = String(node.parentSocket ?? '').toLowerCase();
        const maxAllowedGap = node.parentSocket
          ? sockLower === 'handr' || sockLower === 'handl'
            ? 0.09
            : sockLower === 'head' || sockLower === 'chest' || sockLower === 'back'
              ? 0.16
              : 0.28
          : isCompactCompositeGroup
            ? Math.max(0.032, Math.min(0.22, rawMaxDim * 0.24))
            : Math.max(0.16, Math.min(0.28, Math.max(rawMaxDim, 0.4) * 0.35));

        if (Number.isFinite(effectiveGap) && effectiveGap > maxAllowedGap) {
          issues.push({
            severity: 'warn',
            code: 'detached_child',
            nodeId: node.id,
            nodeName: node.name,
            message: `Bagian "${node.name}" (anak dari "${parentNode.name}"${
              node.parentSocket ? `, socket "${node.parentSocket}"` : ''
            }) berjarak ~${effectiveGap.toFixed(2)}m dari ${
              isCompactCompositeGroup ? 'bagian sebelahnya' : 'induk/socket'
            } — rapatkan dengan connectTo() atau attachToHand()/attachToSocket().`,
          });
        }
      }

      // 1b. Detect rotating hinge/limb/door/wing parts whose pivot is stuck at the geometric center
      const rotKfs = node.keyframes.filter((k) => Array.isArray(k.rotation));
      const hasMeaningfulRotAnim =
        rotKfs.length >= 2 &&
        rotKfs.some((k) => {
          const r0 = rotKfs[0].rotation!;
          const r = k.rotation!;
          return (
            Math.abs(r[0] - r0[0]) > 0.22 ||
            Math.abs(r[1] - r0[1]) > 0.22 ||
            Math.abs(r[2] - r0[2]) > 0.22
          );
        });
      if (
        hasMeaningfulRotAnim &&
        node.kind !== 'group' &&
        HINGE_NAMED_PART_RE.test(node.name) &&
        !SPIN_PART_EXEMPT_RE.test(node.name)
      ) {
        const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
        const localBox = new THREE.Box3();
        const mBox = new THREE.Box3();
        const rel = new THREE.Matrix4();
        let hasLocal = false;
        traverseVisibleBoundsMeshes(obj, (m) => {
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          if (!m.geometry.boundingBox) return;
          rel.multiplyMatrices(inv, m.matrixWorld);
          mBox.copy(m.geometry.boundingBox).applyMatrix4(rel);
          if (!mBox.isEmpty()) {
            localBox.union(mBox);
            hasLocal = true;
          }
        });
        if (hasLocal && !localBox.isEmpty()) {
          const lSize = new THREE.Vector3();
          const lCenter = new THREE.Vector3();
          localBox.getSize(lSize);
          localBox.getCenter(lCenter);
          const maxL = Math.max(lSize.x, lSize.y, lSize.z);
          if (maxL > 0.25 && lCenter.length() < maxL * 0.12) {
            issues.push({
              severity: 'warn',
              code: 'center_pivot_hinge',
              nodeId: node.id,
              nodeName: node.name,
              message: `Bagian berengsel "${node.name}" berotasi di pusat tengah mesh (bukan di ujung engsel) — berisiko copot saat berputar. Gunakan shiftPivot('top'|'bottom'|'left'|'right'|'back') atau kx.addJoint().`,
            });
          }
        }
      }

      // 1c. Detect any elongated prop attached to handR/handL that points mostly upward or rises past head height in 'work' pose
      if (
        (node.parentSocket === 'handR' || node.parentSocket === 'handL') &&
        parentNode?.assetKey === 'realistic_human' &&
        parentNode.characterAction === 'work'
      ) {
        const sockObj = parentObj ? resolveObjectSocketGroup(parentObj, node.parentSocket) : undefined;
        const maxToolDim = Math.max(b.size[0], b.size[1], b.size[2]);
        if (sockObj && maxToolDim >= 0.55 && b.size[1] >= maxToolDim * 0.55) {
          const sockWorld = new THREE.Vector3();
          sockObj.updateWorldMatrix(true, false);
          sockObj.getWorldPosition(sockWorld);
          const parentBounds = getCachedBounds(parentNode.id);
          const aboveHand = Math.max(0, b.max[1] - sockWorld.y);
          const belowHand = Math.max(0, sockWorld.y - b.min[1]);
          const totalH = Math.max(0.01, b.size[1]);
          const risesNearHead =
            Boolean(parentBounds?.hasGeometry) &&
            b.max[1] >= parentBounds!.max[1] - 0.12 &&
            belowHand / totalH < 0.35;
          if (aboveHand / totalH > 0.65 || risesNearHead) {
            issues.push({
              severity: 'warn',
              code: 'inverted_hand_prop',
              nodeId: node.id,
              nodeName: node.name,
              message: `Prop memanjang "${node.name}" di socket "${node.parentSocket}" terarah terbalik ke atas (${Math.round(
                (aboveHand / totalH) * 100
              )}% berada di atas tangan). Panggil ulang attachToHand(karakter, '${
                node.parentSocket === 'handL' ? 'left' : 'right'
              }', 'tool_down') tanpa rotasi manual agar ujung fungsional otomatis mengarah ke bawah-depan.`,
            });
          }
        }
      }
    }

    // 1d. Detect small ungrouped component meshes left as root objects near a composite group or socketed character
    if (
      !node.parentId &&
      node.kind !== 'group' &&
      node.kind !== 'shape2d' &&
      !hasPositionKeyframes(node) &&
      !nodes.some((ch) => ch.parentId === node.id) &&
      ORPHAN_COMPONENT_NAME_RE.test(node.name)
    ) {
      const maxDim = Math.max(b.size[0], b.size[1], b.size[2]);
      const vol = b.size[0] * b.size[1] * b.size[2];
      if (maxDim <= 0.75 && vol <= 0.16) {
        const nearbyAssembly = nodes.find((other) => {
          if (other.id === node.id || !other.visible) return false;
          if (other.kind === 'camera' || other.kind === 'light' || other.kind === 'shape2d') {
            return false;
          }
          const isAssemblyLike =
            other.kind === 'group' ||
            other.assetKey === 'realistic_human' ||
            Boolean(other.parentSocket) ||
            nodes.some((c) => c.parentId === other.id);
          if (!isAssemblyLike) return false;
          const ob = getCachedBounds(other.id);
          if (!ob || !ob.hasGeometry) return false;
          const distXZ = Math.hypot(b.center[0] - ob.center[0], b.center[2] - ob.center[2]);
          return distXZ <= 2.2;
        });
        if (nearbyAssembly) {
          issues.push({
            severity: 'warn',
            code: 'orphan_component',
            nodeId: node.id,
            nodeName: node.name,
            message: `Komponen kecil "${node.name}" berdiri sendiri di root dekat "${nearbyAssembly.name}" (tidak tergabung ke grup/induknya). Gabungkan dengan connectTo() + kx.group() atau setParent() agar tidak terlepas.`,
          });
        }
      }
    }

    // 2. Check root objects floating unexpectedly above floor Y=0 or sunk below floor
    if (
      !node.parentId &&
      node.kind !== 'shape2d' &&
      !GROUND_OR_TERRAIN_RE.test(node.name) &&
      !GROUND_OR_TERRAIN_RE.test(node.assetKey)
    ) {
      if (hasPositionKeyframes(node)) {
        // Also catch animated non-flying root objects that sink significantly below floor Y=0 or float above it
        const posKfs = node.keyframes.filter((k) => Array.isArray(k.position));
        if (posKfs.length > 0 && !FLYING_OR_ELEVATED_RE.test(node.name)) {
          const baseOffsetY = b.min[1] - b.worldPosition[1];
          let lowestMinY = Infinity;
          for (const k of posKfs) {
            lowestMinY = Math.min(lowestMinY, k.position![1] + baseOffsetY);
          }
          if (lowestMinY < -0.55) {
            issues.push({
              severity: 'warn',
              code: 'sunk_below_floor',
              nodeId: node.id,
              nodeName: node.name,
              message: `Objek bergerak "${node.name}" terperosok di bawah lantai saat animasi (minY terendah=${lowestMinY.toFixed(2)}m).`,
            });
          } else if (lowestMinY > 0.35 && b.min[1] > 0.35) {
            issues.push({
              severity: 'warn',
              code: 'floating_root',
              nodeId: node.id,
              nodeName: node.name,
              message: `Objek bergerak "${node.name}" melayang di atas lantai (minY=${b.min[1].toFixed(2)}m).`,
            });
          }
        }
      } else if (
        b.min[1] > 0.25 &&
        !FLYING_OR_ELEVATED_RE.test(node.name) &&
        !FLYING_OR_ELEVATED_RE.test(node.assetKey)
      ) {
        // Check whether node is resting atop another visible supporting object (flat or sloped/raycasted surface)
        const objMeshesRayOrigin = new THREE.Vector3(b.center[0], b.min[1] + 0.06, b.center[2]);
        const downDir = new THREE.Vector3(0, -1, 0);
        const supportRaycaster = new THREE.Raycaster(objMeshesRayOrigin, downDir, 0, 0.14);
        const isSupportedByOther = nodes.some((other) => {
          if (other.id === node.id || !other.visible || other.kind === 'camera' || other.kind === 'light') {
            return false;
          }
          const ob = getCachedBounds(other.id);
          if (!ob || !ob.hasGeometry) return false;
          if (!hasHorizontalFootprintOverlap(b, ob)) return false;
          if (Math.abs(b.min[1] - ob.max[1]) <= 0.08) return true;
          if (b.min[1] >= ob.min[1] - 0.08 && b.min[1] <= ob.max[1] + 0.08) {
            const otherObj = getObject(other.id);
            if (!otherObj) return false;
            const meshes: THREE.Mesh[] = [];
            traverseVisibleBoundsMeshes(otherObj, (m) => meshes.push(m));
            if (meshes.length > 0 && supportRaycaster.intersectObjects(meshes, false).length > 0) {
              return true;
            }
          }
          return false;
        });
        if (!isSupportedByOther) {
          issues.push({
            severity: 'warn',
            code: 'floating_root',
            nodeId: node.id,
            nodeName: node.name,
            message: `Objek "${node.name}" melayang dengan dasar minY=${b.min[1].toFixed(2)}m di atas lantai.`,
          });
        }
      } else if (b.max[1] < -0.05 || b.min[1] < -0.6) {
        issues.push({
          severity: 'warn',
          code: 'sunk_below_floor',
          nodeId: node.id,
          nodeName: node.name,
          message: `Objek "${node.name}" terperosok di bawah lantai (minY=${b.min[1].toFixed(2)}m, maxY=${b.max[1].toFixed(2)}m).`,
        });
      }
    }
  }

  // 3. Check 3D Box3 intersections between independent root objects
  const rootSolidCandidates = nodes.filter(
    (n) => !n.parentId && n.visible && n.kind !== 'camera' && n.kind !== 'light'
  );
  for (let i = 0; i < rootSolidCandidates.length; i++) {
    for (let j = i + 1; j < rootSolidCandidates.length; j++) {
      const a = rootSolidCandidates[i];
      const b = rootSolidCandidates[j];
      if (areHierarchyRelated(a, b, nodeById)) continue;
      if (a.kind === 'shape2d' && b.kind === 'shape2d') continue;
      if (hasPositionKeyframes(a) && hasPositionKeyframes(b)) continue;
      if (
        ARCHITECTURAL_OR_STRUCTURE_RE.test(a.name) &&
        ARCHITECTURAL_OR_STRUCTURE_RE.test(b.name)
      ) {
        continue;
      }

      const ba = getCachedBounds(a.id);
      const bb = getCachedBounds(b.id);
      if (!ba || !bb || !ba.hasGeometry || !bb.hasGeometry) continue;
      if (isHugeTerrainBounds(a, ba) || isHugeTerrainBounds(b, bb)) continue;

      // Ignore labels above/beside unless genuinely trapped inside a large solid object
      if (a.kind === 'shape2d' && (bb.size[0] < 1.2 || bb.size[1] < 1.2 || bb.size[2] < 1.2)) continue;
      if (b.kind === 'shape2d' && (ba.size[0] < 1.2 || ba.size[1] < 1.2 || ba.size[2] < 1.2)) continue;

      if (isTreeCanopyAsset(a) && !isTreeCanopyAsset(b)) {
        if (distanceFromCenterXZToBox(ba.center[0], ba.center[2], bb) > 0.65) continue;
      } else if (isTreeCanopyAsset(b) && !isTreeCanopyAsset(a)) {
        if (distanceFromCenterXZToBox(bb.center[0], bb.center[2], ba) > 0.65) continue;
      }

      const { ox, oy, oz } = computeBoxOverlap(ba, bb);
      if (ox > 0.14 && oy > 0.14 && oz > 0.14) {
        // Ignore shallow root embed on flat platforms or exact raycasted surface resting on sloped geometry
        const aOnB =
          isFlatBasePlatform(b, bb) &&
          hasHorizontalFootprintOverlap(ba, bb) &&
          ba.max[1] > bb.max[1] + 0.1 &&
          ba.min[1] >= -0.35;
        const bOnA =
          isFlatBasePlatform(a, ba) &&
          hasHorizontalFootprintOverlap(bb, ba) &&
          bb.max[1] > ba.max[1] + 0.1 &&
          bb.min[1] >= -0.35;
        if (aOnB || bOnA) continue;

        const isFlushOnSurface = (upperB: ObjectWorldBoundsResult, lowerObj: THREE.Object3D): boolean => {
          const ray = new THREE.Raycaster(
            new THREE.Vector3(upperB.center[0], upperB.min[1] + 0.04, upperB.center[2]),
            new THREE.Vector3(0, -1, 0),
            0,
            0.09
          );
          const meshes: THREE.Mesh[] = [];
          traverseVisibleBoundsMeshes(lowerObj, (m) => meshes.push(m));
          return meshes.length > 0 && ray.intersectObjects(meshes, false).length > 0;
        };
        const objA = getObject(a.id);
        const objB = getObject(b.id);
        if (
          (objB && ba.max[1] > bb.min[1] && hasHorizontalFootprintOverlap(ba, bb) && isFlushOnSurface(ba, objB)) ||
          (objA && bb.max[1] > ba.min[1] && hasHorizontalFootprintOverlap(bb, ba) && isFlushOnSurface(bb, objA))
        ) {
          continue;
        }

        issues.push({
          severity: 'warn',
          code: 'overlapping_objects',
          nodeId: b.id,
          nodeName: b.name,
          message: `Objek "${a.name}" dan "${b.name}" saling tembus/berdempetan (${ox.toFixed(2)}m × ${oy.toFixed(2)}m × ${oz.toFixed(2)}m).`,
        });
      }
    }
  }

  // 4. Severe internal sibling mesh penetration inside composite groups (e.g. inverted tilted panel jammed through body)
  const childrenByParent = new Map<string, SceneNodeMeta[]>();
  for (const node of nodes) {
    if (!node.parentId || !node.visible) continue;
    if (node.kind === 'camera' || node.kind === 'light' || node.kind === 'shape2d' || node.kind === 'group') {
      continue;
    }
    if (GROUND_OR_TERRAIN_RE.test(node.name) || GROUND_OR_TERRAIN_RE.test(node.assetKey)) continue;
    const parentNode = nodeById.get(node.parentId);
    if (!parentNode || parentNode.assetKey === 'realistic_human') continue;
    const arr = childrenByParent.get(node.parentId) ?? [];
    arr.push(node);
    childrenByParent.set(node.parentId, arr);
  }

  let childOverlapCount = 0;
  for (const [parentId, siblings] of childrenByParent.entries()) {
    if (siblings.length < 2 || siblings.length > 28 || childOverlapCount >= 3) continue;
    const parentName = nodeById.get(parentId)?.name ?? 'grup';
    for (let i = 0; i < siblings.length && childOverlapCount < 3; i++) {
      const a = siblings[i];
      const ba = getCachedBounds(a.id);
      if (!ba || !ba.hasGeometry) continue;
      const maxA = Math.max(ba.size[0], ba.size[1], ba.size[2]);
      const volA = ba.size[0] * ba.size[1] * ba.size[2];
      if (maxA < 0.16 || volA < 0.004) continue;

      for (let j = i + 1; j < siblings.length && childOverlapCount < 3; j++) {
        const b = siblings[j];
        const bb = getCachedBounds(b.id);
        if (!bb || !bb.hasGeometry) continue;
        const maxB = Math.max(bb.size[0], bb.size[1], bb.size[2]);
        const volB = bb.size[0] * bb.size[1] * bb.size[2];
        if (maxB < 0.16 || volB < 0.004) continue;

        const { ox, oy, oz } = computeBoxOverlap(ba, bb);
        if (ox <= 0.08 || oy <= 0.08 || oz <= 0.08) continue;

        const overlapVol = ox * oy * oz;
        const minVol = Math.min(volA, volB);
        if (overlapVol / minVol < 0.52) continue;

        // Skip benign resting cases where one sits mostly above the other
        if (ba.min[1] >= bb.max[1] - 0.09 || bb.min[1] >= ba.max[1] - 0.09) continue;

        // Skip near-identical concentric shells/frames (same center within 2.5cm)
        const cDist = Math.hypot(
          ba.center[0] - bb.center[0],
          ba.center[1] - bb.center[1],
          ba.center[2] - bb.center[2]
        );
        if (cDist < 0.025) continue;

        childOverlapCount++;
        issues.push({
          severity: 'warn',
          code: 'child_overlap',
          nodeId: volA <= volB ? a.id : b.id,
          nodeName: volA <= volB ? a.name : b.name,
          message: `Di dalam "${parentName}", bagian "${a.name}" dan "${b.name}" saling menembus dalam (${Math.round(
            (overlapVol / minVol) * 100
          )}% volume). Periksa tanda rotasi atau rapatkan dengan connectTo().`,
        });
      }
    }
  }

  // 5. Mesh topology sanity check on custom / sculpted / procedural meshes
  let topoCheckCount = 0;
  for (const node of nodes) {
    if (topoCheckCount >= 16 || issues.length >= 14) break;
    if (!node.visible || node.kind === 'camera' || node.kind === 'light') continue;
    if (node.kind !== 'custom_mesh' && node.kind !== 'shape2d' && !node.hasCustomGeometry) continue;
    const obj = getObject(node.id);
    if (!obj) continue;
    topoCheckCount++;

    const meshes: THREE.Mesh[] = [];
    const collectOwn = (cur: THREE.Object3D, isRoot: boolean) => {
      if (!isRoot && (!cur.visible || cur.userData?.nodeId)) return;
      const m = cur as THREE.Mesh;
      if (m.isMesh && !m.userData?.isHelperMesh && m.geometry) {
        meshes.push(m);
      }
      for (const ch of cur.children) collectOwn(ch, false);
    };
    collectOwn(obj, true);

    for (const m of meshes.slice(0, 4)) {
      const report = validateAndRepairMeshTopology(m.geometry, {
        autoRepair: false,
        checkWinding: node.material?.doubleSided !== true && node.kind !== 'shape2d',
        ensureUvs: false,
      });
      const firstWarn = report.issues.find((it) => it.severity === 'warn');
      if (firstWarn) {
        issues.push({
          severity: 'warn',
          code:
            firstWarn.code === 'empty_geometry' || firstWarn.code === 'non_finite_vertex'
              ? 'mesh_topology_error'
              : 'mesh_topology_warning',
          nodeId: node.id,
          nodeName: node.name,
          message: `Topologi mesh "${node.name}": ${firstWarn.message}`,
        });
        break;
      }
    }
  }

  // 6. Detect incomplete custom humanoid rigs (torso/pelvis/shoulder built without legs or missing opposite arm)
  const torsoLikeNodes = nodes.filter(
    (n) =>
      n.visible &&
      n.assetKey !== 'realistic_human' &&
      /\b(torso|badan|pinggul|pelvis)\b/i.test(n.name)
  );
  if (torsoLikeNodes.length > 0 && !nodes.some((n) => n.visible && n.assetKey === 'realistic_human')) {
    const hasLegPart = nodes.some(
      (n) =>
        n.visible &&
        /\b(paha|thigh|lutut|knee|betis|shin|kaki|leg|foot|feet|ankle|telapak|sepatu|boot)\b/i.test(
          n.name
        )
    );
    const hasRightArm = nodes.some((n) => n.visible && /\b(bahu_?kanan|lengan.*kanan|arm.*right|right.*arm)\b/i.test(n.name));
    const hasLeftArm = nodes.some((n) => n.visible && /\b(bahu_?kiri|lengan.*kiri|arm.*left|left.*arm)\b/i.test(n.name));
    const sampleTorso = torsoLikeNodes[0];
    const tb = getCachedBounds(sampleTorso.id);
    if (!hasLegPart && tb && tb.min[1] > 0.35) {
      issues.push({
        severity: 'warn',
        code: 'floating_root',
        nodeId: sampleTorso.id,
        nodeName: sampleTorso.name,
        message: `Rig karakter ("${sampleTorso.name}") belum memiliki kaki hingga lantai Y=0 (torso melayang di Y=${tb.min[1].toFixed(2)}m) — wajib tambahkan Paha, Lutut, Betis, dan Telapak Kiri & Kanan.`,
      });
    } else if ((hasRightArm && !hasLeftArm) || (hasLeftArm && !hasRightArm)) {
      issues.push({
        severity: 'warn',
        code: 'detached_child',
        nodeId: sampleTorso.id,
        nodeName: sampleTorso.name,
        message: `Rig karakter ("${sampleTorso.name}") baru memiliki satu lengan — lengkapi kedua sisi Bahu/Siku/Tangan Kiri & Kanan.`,
      });
    }
  }

  return issues.slice(0, 14);
}

export type CursorSnapAlignMode = 'origin' | 'bottom' | 'center';

export interface CursorSnapInputItem {
  id: string;
  obj: THREE.Object3D;
  meta: Pick<SceneNodeMeta, 'id' | 'parentId' | 'locked'>;
}

export interface CursorSnapMovedItem {
  id: string;
  position: Vec3Tuple;
  rotation: Vec3Tuple;
  scale: Vec3Tuple;
}

export interface CursorSnapResult {
  moved: CursorSnapMovedItem[];
  skippedLockedCount: number;
}

export function snapObjectsToWorldCursor(
  selectedIds: string[],
  allNodes: Array<Pick<SceneNodeMeta, 'id' | 'parentId' | 'locked'>>,
  resolveObject: (id: string) => THREE.Object3D | undefined,
  cursor3D: Vec3Tuple,
  alignMode: CursorSnapAlignMode = 'origin'
): CursorSnapResult {
  const uniqueIds = Array.from(new Set(selectedIds));
  if (uniqueIds.length === 0) {
    return { moved: [], skippedLockedCount: 0 };
  }

  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
  const selSet = new Set(uniqueIds);

  // Exclude descendants whose ancestor is also selected so parent-child pairs aren't double-shifted
  const topIds = uniqueIds.filter((id) => {
    let cur = nodeMap.get(id)?.parentId;
    const seen = new Set<string>([id]);
    while (cur && !seen.has(cur)) {
      if (selSet.has(cur)) return false;
      seen.add(cur);
      cur = nodeMap.get(cur)?.parentId;
    }
    return true;
  });

  let skippedLockedCount = 0;
  const items: CursorSnapInputItem[] = [];
  for (const id of topIds) {
    const meta = nodeMap.get(id);
    const obj = resolveObject(id);
    if (!meta || !obj) continue;
    if (meta.locked) {
      skippedLockedCount += 1;
      continue;
    }
    items.push({ id, obj, meta });
  }

  if (items.length === 0) {
    return { moved: [], skippedLockedCount };
  }

  const targetCursor: Vec3Tuple = [
    round3(cursor3D[0]),
    round3(cursor3D[1]),
    round3(cursor3D[2]),
  ];

  const extractMoved = (id: string, obj: THREE.Object3D, nextPos: Vec3Tuple): CursorSnapMovedItem => ({
    id,
    position: nextPos,
    rotation: [round3(obj.rotation.x), round3(obj.rotation.y), round3(obj.rotation.z)],
    scale: [round3(obj.scale.x), round3(obj.scale.y), round3(obj.scale.z)],
  });

  if (alignMode === 'origin' && items.length === 1) {
    const item = items[0];
    const nextPos = setObjectWorldPosition(item.obj, targetCursor);
    return {
      moved: [extractMoved(item.id, item.obj, nextPos)],
      skippedLockedCount,
    };
  }

  // Compute combined world bounds across top-level targets for bottom, center, or multi-object keep-offset
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let hasBounds = false;
  const fallbackSum = new THREE.Vector3();
  const tmpWorld = new THREE.Vector3();

  for (const item of items) {
    const b = computeObjectWorldBounds(item.obj);
    if (b.hasGeometry) {
      minX = Math.min(minX, b.min[0]);
      minY = Math.min(minY, b.min[1]);
      minZ = Math.min(minZ, b.min[2]);
      maxX = Math.max(maxX, b.max[0]);
      maxY = Math.max(maxY, b.max[1]);
      maxZ = Math.max(maxZ, b.max[2]);
      hasBounds = true;
    }
    item.obj.updateWorldMatrix(true, false);
    item.obj.getWorldPosition(tmpWorld);
    fallbackSum.add(tmpWorld);
  }

  let anchorWorld: Vec3Tuple;
  if (hasBounds) {
    const cx = (minX + maxX) * 0.5;
    const cy = alignMode === 'bottom' ? minY : (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    anchorWorld = [cx, cy, cz];
  } else {
    fallbackSum.divideScalar(items.length);
    anchorWorld = [fallbackSum.x, fallbackSum.y, fallbackSum.z];
  }

  const deltaWorld: Vec3Tuple = [
    targetCursor[0] - anchorWorld[0],
    targetCursor[1] - anchorWorld[1],
    targetCursor[2] - anchorWorld[2],
  ];

  const moved = items.map((item) => {
    const nextPos = translateObjectByWorldDelta(item.obj, deltaWorld);
    return extractMoved(item.id, item.obj, nextPos);
  });

  return { moved, skippedLockedCount };
}



