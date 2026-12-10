import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeLookAtOrbitLocalOffset,
  computeObjectDescendantPath,
  computeObjectLookAtWorldPoint,
  evaluateSceneLookAtConstraints,
  orientObjectLookAt,
  resolveObjectDescendantByPath,
  snapObjectsToWorldCursor,
  worldPointToObjectLocalSurface,
} from './spatialPlacement';
import { SceneNodeMeta } from '../types/studio';
import { DEFAULT_MATERIAL_CONFIG, applyPivotDeltaToObject } from './realisticModels';
import { SAMPLE_PROJECTS } from './sampleProjects';

function makeBoxObj(name: string, x: number, y: number, z: number) {
  const geo = new THREE.BoxGeometry(2, 2, 2);
  const mat = new THREE.MeshStandardMaterial();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.updateMatrixWorld(true);
  return mesh;
}

test('snapObjectsToWorldCursor moves single object origin directly to 3D cursor', () => {
  const box = makeBoxObj('Cube', -4, 1, 2);
  const map = new Map<string, THREE.Object3D>([['n1', box]]);
  const res = snapObjectsToWorldCursor(
    ['n1'],
    [{ id: 'n1', locked: false }],
    (id) => map.get(id),
    [3.5, 0.5, -1.25],
    'origin'
  );

  assert.equal(res.skippedLockedCount, 0);
  assert.equal(res.moved.length, 1);
  assert.deepEqual(res.moved[0].position, [3.5, 0.5, -1.25]);
  assert.deepEqual(box.position.toArray(), [3.5, 0.5, -1.25]);
});

test('snapObjectsToWorldCursor places bottom-center on 3D cursor in bottom mode', () => {
  // BoxGeometry(2, 2, 2) centered at (0, 3, 0) has minY = 2, maxY = 4
  const box = makeBoxObj('Cube', 0, 3, 0);
  const map = new Map<string, THREE.Object3D>([['n1', box]]);
  const res = snapObjectsToWorldCursor(
    ['n1'],
    [{ id: 'n1', locked: false }],
    (id) => map.get(id),
    [5, 1.5, -2],
    'bottom'
  );

  // Since half-height is 1, bottom at Y=1.5 puts center at Y=2.5
  assert.deepEqual(res.moved[0].position, [5, 2.5, -2]);
});

test('snapObjectsToWorldCursor converts world cursor to local coordinates for parented child', () => {
  const parent = new THREE.Group();
  parent.position.set(10, 0, -5);
  const child = makeBoxObj('ChildCube', 1, 2, 3);
  parent.add(child);
  parent.updateMatrixWorld(true);

  const map = new Map<string, THREE.Object3D>([
    ['parent', parent],
    ['child', child],
  ]);

  const res = snapObjectsToWorldCursor(
    ['child'],
    [
      { id: 'parent', locked: false },
      { id: 'child', parentId: 'parent', locked: false },
    ],
    (id) => map.get(id),
    [12, 4, -2],
    'origin'
  );

  assert.deepEqual(res.moved[0].position, [2, 4, 3]);
  const worldPos = new THREE.Vector3();
  child.getWorldPosition(worldPos);
  assert.deepEqual(worldPos.toArray(), [12, 4, -2]);
});

test('snapObjectsToWorldCursor preserves relative offset for multi-selection and avoids double-moving descendants', () => {
  const root = new THREE.Group();
  root.position.set(0, 1, 0);
  const childMesh = makeBoxObj('Child', 0, 0, 0);
  root.add(childMesh);

  const boxB = makeBoxObj('Other', 4, 1, 0);
  root.updateMatrixWorld(true);
  boxB.updateMatrixWorld(true);

  const map = new Map<string, THREE.Object3D>([
    ['root', root],
    ['child', childMesh],
    ['b', boxB],
  ]);

  // Combined center of root [-1..1] and boxB [3..5] is X=2, Y=1, Z=0
  const res = snapObjectsToWorldCursor(
    ['root', 'child', 'b'],
    [
      { id: 'root', locked: false },
      { id: 'child', parentId: 'root', locked: false },
      { id: 'b', locked: false },
    ],
    (id) => map.get(id),
    [6, 1, 4],
    'origin'
  );

  // Delta is (+4, 0, +4); only 'root' and 'b' should move, not 'child'
  assert.equal(res.moved.length, 2);
  const byId = new Map(res.moved.map((m) => [m.id, m.position]));
  assert.deepEqual(byId.get('root'), [4, 1, 4]);
  assert.deepEqual(byId.get('b'), [8, 1, 4]);
  assert.equal(byId.has('child'), false);
});

test('snapObjectsToWorldCursor skips locked objects', () => {
  const lockedBox = makeBoxObj('Locked', 1, 1, 1);
  const freeBox = makeBoxObj('Free', 3, 1, 1);
  const map = new Map<string, THREE.Object3D>([
    ['locked', lockedBox],
    ['free', freeBox],
  ]);

  const res = snapObjectsToWorldCursor(
    ['locked', 'free'],
    [
      { id: 'locked', locked: true },
      { id: 'free', locked: false },
    ],
    (id) => map.get(id),
    [0, 1, 0],
    'origin'
  );

  assert.equal(res.skippedLockedCount, 1);
  assert.equal(res.moved.length, 1);
  assert.equal(res.moved[0].id, 'free');
  assert.deepEqual(res.moved[0].position, [0, 1, 0]);
});

test('computeObjectLookAtWorldPoint tracks chosen surface point on rotated and moved target', () => {
  const box = makeBoxObj('TargetCube', 2, 1, 0);
  // Corner surface point on +X/+Y/+Z face of 2x2x2 cube at (2, 1, 0) is world (3, 2, 1)
  const localPt = worldPointToObjectLocalSurface(box, [3, 2, 1]);
  assert.deepEqual(localPt, [1, 1, 1]);

  // Rotate target 90 degrees around Y and translate it; surface point must move with surface
  box.position.set(5, 2, -1);
  box.rotation.set(0, Math.PI / 2, 0);
  box.updateMatrixWorld(true);

  const worldAim = computeObjectLookAtWorldPoint(box, new THREE.Vector3(), localPt);
  // Local (1, 1, 1) rotated +90 deg around Y becomes (1, 1, -1); + (5, 2, -1) = (6, 3, -2)
  assert.ok(Math.abs(worldAim.x - 6) < 1e-5);
  assert.ok(Math.abs(worldAim.y - 3) < 1e-5);
  assert.ok(Math.abs(worldAim.z - -2) < 1e-5);
});

test('computeObjectLookAtWorldPoint tracks articulated sub-mesh surface via meshPath', () => {
  const rigRoot = new THREE.Group();
  rigRoot.position.set(1, 0, 0);
  const armPivot = new THREE.Group();
  armPivot.position.set(0, 1, 0);
  const handMesh = makeBoxObj('Hand', 0, 1, 0);
  armPivot.add(handMesh);
  rigRoot.add(armPivot);
  rigRoot.updateMatrixWorld(true);

  const path = computeObjectDescendantPath(rigRoot, handMesh);
  assert.deepEqual(path, [0, 0]);
  assert.equal(resolveObjectDescendantByPath(rigRoot, path), handMesh);

  // Pick tip surface on handMesh at local (0, 1, 0) -> initial world (1, 3, 0)
  const localSurface = worldPointToObjectLocalSurface(rigRoot, [1, 3, 0], path);
  assert.deepEqual(localSurface, [0, 1, 0]);

  // Rotate armPivot 90 deg around Z -> hand tip swings horizontally from +Y(2) to -X(-2)
  armPivot.rotation.set(0, 0, Math.PI / 2);
  rigRoot.updateMatrixWorld(true);

  const worldAim = computeObjectLookAtWorldPoint(rigRoot, new THREE.Vector3(), localSurface, path);
  assert.ok(Math.abs(worldAim.x - (1 - 2)) < 1e-5);
  assert.ok(Math.abs(worldAim.y - 1) < 1e-5);
  assert.ok(Math.abs(worldAim.z - 0) < 1e-5);
});

test('LookAt surface point remains fixed in world space when target object pivot shifts', () => {
  // Case A: Single mesh root with pivot shifted by deltaLocal
  const box = makeBoxObj('MeshTarget', 4, 2, 1);
  const worldSpot: [number, number, number] = [5, 3, 2];
  const initialLocal = worldPointToObjectLocalSurface(box, worldSpot);

  const pivotDelta: [number, number, number] = [-1, -1, -1];
  const worldPivot = box.localToWorld(new THREE.Vector3(...pivotDelta));
  applyPivotDeltaToObject(box, pivotDelta);
  box.position.copy(worldPivot);
  box.updateMatrixWorld(true);

  const compensatedLocal: [number, number, number] = [
    initialLocal[0] - pivotDelta[0],
    initialLocal[1] - pivotDelta[1],
    initialLocal[2] - pivotDelta[2],
  ];
  const aimAfterPivotShift = computeObjectLookAtWorldPoint(
    box,
    new THREE.Vector3(),
    compensatedLocal
  );
  assert.ok(Math.abs(aimAfterPivotShift.x - worldSpot[0]) < 1e-5);
  assert.ok(Math.abs(aimAfterPivotShift.y - worldSpot[1]) < 1e-5);
  assert.ok(Math.abs(aimAfterPivotShift.z - worldSpot[2]) < 1e-5);

  // Case B: Group with child meshPath (no local-point compensation needed)
  const grp = new THREE.Group();
  grp.position.set(2, 0, 0);
  const child = makeBoxObj('Part', 0, 1, 0);
  grp.add(child);
  grp.updateMatrixWorld(true);

  const path = computeObjectDescendantPath(grp, child);
  const grpWorldSpot: [number, number, number] = [3, 2, 1];
  const childLocal = worldPointToObjectLocalSurface(grp, grpWorldSpot, path);

  const grpDelta: [number, number, number] = [0, 1, 0];
  const grpWorldPivot = grp.localToWorld(new THREE.Vector3(...grpDelta));
  applyPivotDeltaToObject(grp, grpDelta);
  grp.position.copy(grpWorldPivot);
  grp.updateMatrixWorld(true);

  const grpAimAfterShift = computeObjectLookAtWorldPoint(
    grp,
    new THREE.Vector3(),
    childLocal,
    path
  );
  assert.ok(Math.abs(grpAimAfterShift.x - grpWorldSpot[0]) < 1e-5);
  assert.ok(Math.abs(grpAimAfterShift.y - grpWorldSpot[1]) < 1e-5);
  assert.ok(Math.abs(grpAimAfterShift.z - grpWorldSpot[2]) < 1e-5);
});

test('facing_surface tracks the nearest facing side/edge of a rotating second cube', () => {
  // Cube 1 at (0, 1, -4) facing Cube 2 at (0, 1, 0) (2x2x2 cube)
  const cube1Pos = new THREE.Vector3(0, 1, -4);
  const cube2 = makeBoxObj('Cube2', 0, 1, 0);

  // At 0 deg rotation, closest surface point is center of front face at (0, 1, -1)
  const aim0 = computeObjectLookAtWorldPoint(cube2, new THREE.Vector3(), undefined, undefined, {
    surfaceMode: 'facing_surface',
    observerWorldPos: cube1Pos,
  });
  assert.ok(Math.abs(aim0.x - 0) < 1e-4);
  assert.ok(Math.abs(aim0.y - 1) < 1e-4);
  assert.ok(Math.abs(aim0.z - -1) < 1e-4);

  // Rotate Cube 2 by 45 deg around Y: front corner reaches Z = -sqrt(2) facing Cube 1
  cube2.rotation.set(0, Math.PI / 4, 0);
  cube2.updateMatrixWorld(true);
  const aim45 = computeObjectLookAtWorldPoint(cube2, new THREE.Vector3(), undefined, undefined, {
    surfaceMode: 'facing_surface',
    observerWorldPos: cube1Pos,
  });
  assert.ok(Math.abs(aim45.x - 0) < 1e-4);
  assert.ok(Math.abs(aim45.y - 1) < 1e-4);
  assert.ok(Math.abs(aim45.z - -Math.SQRT2) < 1e-4);

  // Rotate Cube 2 by 30 deg around Y: leading edge corner swings toward -X, -Z (staying on front facing side, never back)
  cube2.rotation.set(0, Math.PI / 6, 0);
  cube2.updateMatrixWorld(true);
  const aim30 = computeObjectLookAtWorldPoint(cube2, new THREE.Vector3(), undefined, undefined, {
    surfaceMode: 'facing_surface',
    observerWorldPos: cube1Pos,
  });
  assert.ok(aim30.z < -1.0, `Expected facing surface Z < -1, got ${aim30.z}`);
  assert.ok(Math.abs(aim30.y - 1) < 1e-4);

  // Rotate Cube 2 by 180 deg: new facing side is at Z = -1 (still facing Cube 1, never aiming at back Z = +1)
  cube2.rotation.set(0, Math.PI, 0);
  cube2.updateMatrixWorld(true);
  const aim180 = computeObjectLookAtWorldPoint(cube2, new THREE.Vector3(), undefined, undefined, {
    surfaceMode: 'facing_surface',
    observerWorldPos: cube1Pos,
  });
  assert.ok(Math.abs(aim180.x - 0) < 1e-4);
  assert.ok(Math.abs(aim180.y - 1) < 1e-4);
  assert.ok(Math.abs(aim180.z - -1) < 1e-4);
});

test('demo_lookat_permukaan_2m revolves Object 2 around Object 1 like the Moon while staying face-to-face at 2m', () => {
  const bp = SAMPLE_PROJECTS.find((p) => p.id === 'demo_lookat_permukaan_2m');
  assert.ok(bp, 'Expected demo_lookat_permukaan_2m in SAMPLE_PROJECTS');

  const k1Spec = bp.items.find((it) => it.refId === 'kubus_1');
  const k2Spec = bp.items.find((it) => it.refId === 'kubus_2');
  assert.ok(k1Spec && k2Spec, 'Expected kubus_1 and kubus_2 in demo_lookat_permukaan_2m');
  assert.equal(k2Spec.lookAtTargetRefId, 'kubus_1');
  assert.equal(k2Spec.lookAtSurfaceMode, 'surface_point');
  assert.equal(k2Spec.lookAtOrbitEnabled, true);
  assert.deepEqual(k2Spec.lookAtOrbitLocalOffset, [0, 0, 2]);
  assert.ok(Array.isArray(k2Spec.lookAtTargetLocalPoint), 'Expected lookAtTargetLocalPoint on kubus_2');

  const obj1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), new THREE.MeshStandardMaterial());
  obj1.geometry.translate(0, 0.6, 0);
  if (k1Spec.pivotOffset) applyPivotDeltaToObject(obj1, k1Spec.pivotOffset);
  obj1.position.set(...k1Spec.position);
  obj1.updateMatrixWorld(true);

  const obj2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), new THREE.MeshStandardMaterial());
  obj2.geometry.translate(0, 0.6, 0);
  if (k2Spec.pivotOffset) applyPivotDeltaToObject(obj2, k2Spec.pivotOffset);
  obj2.position.set(...k2Spec.position);
  obj2.updateMatrixWorld(true);

  const capturedOffset = computeLookAtOrbitLocalOffset(obj2, obj1);
  assert.deepEqual(capturedOffset, [0, 0, 2]);

  const objMap = new Map<string, THREE.Object3D>([
    ['k1', obj1],
    ['k2', obj2],
  ]);
  const nodes: SceneNodeMeta[] = [
    {
      id: 'k1',
      name: k1Spec.name,
      kind: 'primitive',
      assetKey: 'box',
      visible: true,
      locked: false,
      position: k1Spec.position,
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      material: { ...DEFAULT_MATERIAL_CONFIG },
      keyframes: [],
    },
    {
      id: 'k2',
      name: k2Spec.name,
      kind: 'primitive',
      assetKey: 'box',
      lookAtTargetId: 'k1',
      lookAtSurfaceMode: k2Spec.lookAtSurfaceMode,
      lookAtTargetLocalPoint: k2Spec.lookAtTargetLocalPoint,
      lookAtOrbitEnabled: k2Spec.lookAtOrbitEnabled,
      lookAtOrbitLocalOffset: capturedOffset,
      visible: true,
      locked: false,
      position: k2Spec.position,
      rotation: [0, Math.PI, 0],
      scale: [1, 1, 1],
      material: { ...DEFAULT_MATERIAL_CONFIG },
      keyframes: [],
    },
  ];

  // Rotate Object 1 by 90°, 180°, and 270°: Object 2 must orbit at exact 2m radius and stay facing Object 1's front face
  const cases: Array<{ yaw: number; expectedPos: [number, number, number]; expectedFwd: [number, number, number] }> = [
    { yaw: Math.PI * 0.5, expectedPos: [2, 0.6, 0], expectedFwd: [-1, 0, 0] },
    { yaw: Math.PI, expectedPos: [0, 0.6, -2], expectedFwd: [0, 0, 1] },
    { yaw: Math.PI * 1.5, expectedPos: [-2, 0.6, 0], expectedFwd: [1, 0, 0] },
  ];

  for (const c of cases) {
    obj1.rotation.set(0, c.yaw, 0);
    obj1.updateMatrixWorld(true);
    evaluateSceneLookAtConstraints(nodes, (id) => objMap.get(id));

    const pos2 = obj2.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(pos2.x - c.expectedPos[0]) < 1e-4, `Expected x=${c.expectedPos[0]}, got ${pos2.x}`);
    assert.ok(Math.abs(pos2.y - c.expectedPos[1]) < 1e-4, `Expected y=${c.expectedPos[1]}, got ${pos2.y}`);
    assert.ok(Math.abs(pos2.z - c.expectedPos[2]) < 1e-4, `Expected z=${c.expectedPos[2]}, got ${pos2.z}`);

    const dist = pos2.distanceTo(obj1.getWorldPosition(new THREE.Vector3()));
    assert.ok(Math.abs(dist - 2) < 1e-4, `Expected 2m orbit radius, got ${dist}`);

    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(obj2.quaternion).normalize();
    assert.ok(Math.abs(fwd.x - c.expectedFwd[0]) < 1e-4);
    assert.ok(Math.abs(fwd.y - c.expectedFwd[1]) < 1e-4);
    assert.ok(Math.abs(fwd.z - c.expectedFwd[2]) < 1e-4);
  }
});



