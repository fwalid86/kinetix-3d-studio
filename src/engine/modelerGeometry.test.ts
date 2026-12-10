import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyGrabSculptDelta,
  applySculptBrush,
  buildLoftBufferGeometry,
  buildParametricSurfaceGeometry,
  createGrabSculptSession,
  extrudeFaces,
  extrudeFacesWithInfo,
  flipFaceNormals,
  getClusterIdsForFaces,
  getVertexClusters,
  insetFaces,
  loopCutGeometry,
  subdivideLocalBrushArea,
  subdivideSmoothGeometry,
  transformClusterGroup,
  validateAndRepairMeshTopology,
} from './modelerGeometry';
import { applyScaleAwareBoxUv } from './uvEditorEngine';
import { buildBuiltinObject } from './realisticModels';

test('buildLoftBufferGeometry generates watertight outward-wound vase/fuselage mesh with UVs', () => {
  const geo = buildLoftBufferGeometry(
    [
      { y: 0.0, rx: 0.35, rz: 0.35 },
      { y: 0.45, rx: 0.62, rz: 0.52 },
      { y: 0.95, rx: 0.25, rz: 0.22, offsetZ: 0.08 },
      { y: 1.35, rx: 0.38, rz: 0.34, offsetZ: 0.05 },
    ],
    { radialSegments: 24, smoothSpline: true, closedCaps: true }
  );

  const report = validateAndRepairMeshTopology(geo, { autoRepair: false });
  assert.equal(report.valid, true, `Expected valid loft, issues: ${JSON.stringify(report.issues)}`);
  assert.equal(report.nonFiniteValues, 0);
  assert.ok(report.triangleCount > 200, `Expected smooth interpolated triangles, got ${report.triangleCount}`);
  assert.ok(report.signedVolume > 0.2, `Expected positive outward volume, got ${report.signedVolume}`);
  assert.ok(geo.attributes.uv, 'Expected UV attribute');
  assert.ok(geo.attributes.normal, 'Expected normal attribute');
  assert.ok(report.boundsSize[1] > 1.2 && report.boundsSize[0] > 1.0);
});

test('buildLoftBufferGeometry auto-fixes winding when profiles are ordered top-to-bottom', () => {
  const geoTopDown = buildLoftBufferGeometry(
    [
      { y: 1.5, radius: 0.2 },
      { y: 0.75, radius: 0.55 },
      { y: 0.0, radius: 0.4 },
    ],
    { radialSegments: 18, closedCaps: true }
  );
  const report = validateAndRepairMeshTopology(geoTopDown, { autoRepair: false });
  assert.equal(report.valid, true);
  assert.ok(report.signedVolume > 0.1, `Expected outward volume even for top-down profiles, got ${report.signedVolume}`);
});

test('buildLoftBufferGeometry supports custom 3D polygon cross-section loops', () => {
  const geo = buildLoftBufferGeometry(
    [
      [
        [0.4, 0, 0],
        [0, 0, 0.3],
        [-0.4, 0, 0],
        [0, 0, -0.3],
      ],
      [
        [0.2, 0.9, 0],
        [0, 0.9, 0.18],
        [-0.2, 0.9, 0],
        [0, 0.9, -0.18],
      ],
    ],
    { radialSegments: 16, closedCaps: true, groundToFloor: true }
  );
  const report = validateAndRepairMeshTopology(geo, { autoRepair: false });
  assert.equal(report.valid, true);
  assert.ok(report.triangleCount >= 64);
  geo.computeBoundingBox();
  assert.ok(Math.abs(geo.boundingBox!.min.y) < 1e-4, 'Expected groundToFloor minY ~ 0');
});

test('buildParametricSurfaceGeometry constructs torus and sphere with positive outward volume', () => {
  const torusGeo = buildParametricSurfaceGeometry(
    (u, v) => {
      const a = u * Math.PI * 2;
      const b = v * Math.PI * 2;
      const R = 1.0;
      const r = 0.32;
      return [
        (R + r * Math.cos(b)) * Math.cos(a),
        r * Math.sin(b),
        (R + r * Math.cos(b)) * Math.sin(a),
      ];
    },
    32,
    20,
    { groundToFloor: true }
  );

  const report = validateAndRepairMeshTopology(torusGeo, { autoRepair: false });
  assert.equal(report.valid, true);
  assert.equal(report.nonFiniteValues, 0);
  assert.ok(report.signedVolume > 1.0, `Expected positive torus volume (~2*pi^2*R*r^2 ~ 2.0), got ${report.signedVolume}`);

  const uv = torusGeo.attributes.uv;
  assert.ok(uv);
  for (let i = 0; i < uv.count; i++) {
    assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1);
    assert.ok(uv.getY(i) >= 0 && uv.getY(i) <= 1);
  }
});

test('buildParametricSurfaceGeometry sanitizes NaN/error samples safely', () => {
  const waveGeo = buildParametricSurfaceGeometry(
    (u, v) => {
      if (Math.abs(u - 0.5) < 0.05 && Math.abs(v - 0.5) < 0.05) {
        return [NaN, Infinity, -Infinity];
      }
      const x = (u - 0.5) * 2;
      const z = (v - 0.5) * 2;
      return [x, Math.sin(x * 3) * 0.25, z];
    },
    16,
    16,
    { checkWinding: false }
  );
  const report = validateAndRepairMeshTopology(waveGeo, { autoRepair: false, checkWinding: false });
  assert.equal(report.nonFiniteValues, 0);
  assert.ok(report.triangleCount === 16 * 16 * 2);
});

test('validateAndRepairMeshTopology detects and repairs inverted winding, missing UVs/normals, and NaN vertices', () => {
  const rawBox = new THREE.BoxGeometry(1, 1, 1);
  const invertedBox = flipFaceNormals(rawBox);
  invertedBox.deleteAttribute('uv');
  invertedBox.deleteAttribute('normal');

  const pos = invertedBox.attributes.position as THREE.BufferAttribute;
  const checkBefore = validateAndRepairMeshTopology(invertedBox, { autoRepair: false });
  assert.equal(checkBefore.valid, false);
  assert.ok(checkBefore.issues.some((i) => i.code === 'inverted_winding'));
  assert.ok(checkBefore.issues.some((i) => i.code === 'missing_normals'));
  assert.ok(checkBefore.issues.some((i) => i.code === 'missing_uvs'));

  // Inject NaN vertex and auto-repair everything
  const savedX = pos.getX(0);
  pos.setX(0, Number.NaN);
  pos.needsUpdate = true;

  const repaired = validateAndRepairMeshTopology(invertedBox, { autoRepair: true });
  assert.equal(repaired.replacedNonFinite, 1);
  assert.equal(repaired.repairedNormals, true);
  assert.equal(repaired.generatedUvs, true);
  assert.ok(Number.isFinite(pos.getX(0)));

  // Restore clean vertex & verify winding repair on clean closed mesh
  const cleanInverted = flipFaceNormals(new THREE.BoxGeometry(1, 1, 1));
  const cleanRepair = validateAndRepairMeshTopology(cleanInverted, { autoRepair: true });
  assert.equal(cleanRepair.repairedWinding, true);
  assert.ok(cleanRepair.signedVolume > 0.9, `Expected repaired signedVolume ~1.0, got ${cleanRepair.signedVolume}`);
  assert.equal(cleanRepair.valid, true);
  void savedX;
});

function getFaceIndicesByNormal(
  geo: THREE.BufferGeometry,
  predicate: (normal: THREE.Vector3) => boolean
): number[] {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  const pos = nonIdx.attributes.position as THREE.BufferAttribute;
  const triCount = Math.floor(pos.count / 3);
  const out: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const bi = t * 3;
    a.fromBufferAttribute(pos, bi);
    b.fromBufferAttribute(pos, bi + 1);
    c.fromBufferAttribute(pos, bi + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac).normalize();
    if (predicate(n)) out.push(t);
  }
  return out;
}

test('extrudeFacesWithInfo extrudes selected quad without drifting untouched sides or opposite islands', () => {
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const plusXFaces = getFaceIndicesByNormal(box, (n) => n.x > 0.9);
  assert.equal(plusXFaces.length, 2);

  const singleResult = extrudeFacesWithInfo(box, plusXFaces, 0.5);
  assert.equal(singleResult.capFaceIndices.length, 2);

  const singlePos = singleResult.geometry.attributes.position as THREE.BufferAttribute;
  const singleUv = singleResult.geometry.attributes.uv as THREE.BufferAttribute;
  assert.ok(singleUv, 'Extruded geometry should preserve UV attribute');

  for (const capIdx of singleResult.capFaceIndices) {
    for (let k = 0; k < 3; k++) {
      const vi = capIdx * 3 + k;
      assert.ok(Math.abs(singlePos.getX(vi) - 1.0) < 1e-4, `Expected cap x ~ 1.0, got ${singlePos.getX(vi)}`);
    }
  }
  for (let i = 0; i < singleUv.count; i++) {
    const u = singleUv.getX(i);
    const v = singleUv.getY(i);
    assert.ok(Number.isFinite(u) && u >= 0 && u <= 1);
    assert.ok(Number.isFinite(v) && v >= 0 && v <= 1);
  }

  singleResult.geometry.computeBoundingBox();
  assert.ok(Math.abs(singleResult.geometry.boundingBox!.min.x + 0.5) < 1e-4, 'Opposite -X side must remain at -0.5');
  assert.ok(Math.abs(singleResult.geometry.boundingBox!.max.x - 1.0) < 1e-4, 'Extruded +X side must reach +1.0');

  // Selecting both +X and -X opposite faces should extrude each island outward independently
  const oppositeFaces = getFaceIndicesByNormal(box, (n) => Math.abs(n.x) > 0.9);
  assert.equal(oppositeFaces.length, 4);
  const bothGeo = extrudeFaces(box, oppositeFaces, 0.5);
  bothGeo.computeBoundingBox();
  assert.ok(Math.abs(bothGeo.boundingBox!.min.x + 1.0) < 1e-4, 'Expected -X island to extrude to -1.0');
  assert.ok(Math.abs(bothGeo.boundingBox!.max.x - 1.0) < 1e-4, 'Expected +X island to extrude to +1.0');
  assert.ok(Math.abs(bothGeo.boundingBox!.min.y + 0.5) < 1e-4, 'Expected Y bounds unchanged on opposite extrude');
  assert.ok(Math.abs(bothGeo.boundingBox!.max.y - 0.5) < 1e-4, 'Expected Y bounds unchanged on opposite extrude');
});

test('insetFaces keeps each selected face island coplanar on its own face plane', () => {
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const oppositeFaces = getFaceIndicesByNormal(box, (n) => Math.abs(n.x) > 0.9);
  assert.equal(oppositeFaces.length, 4);

  const insetGeo = insetFaces(box, oppositeFaces, 0.25);
  const pos = insetGeo.attributes.position as THREE.BufferAttribute;
  const plusXInsetTris = getFaceIndicesByNormal(insetGeo, (n) => n.x > 0.9);

  // Original +X cap had 2 triangles; after inset there should be at least the 2 inset cap triangles at x=0.5 with |y|<=0.38
  let foundShrunkPlusXCap = false;
  for (const t of plusXInsetTris) {
    let maxAbsY = 0;
    let allOnPlane = true;
    for (let k = 0; k < 3; k++) {
      const vi = t * 3 + k;
      if (Math.abs(pos.getX(vi) - 0.5) > 1e-4) allOnPlane = false;
      maxAbsY = Math.max(maxAbsY, Math.abs(pos.getY(vi)));
    }
    if (allOnPlane && maxAbsY < 0.4) {
      foundShrunkPlusXCap = true;
    }
  }
  assert.equal(foundShrunkPlusXCap, true, 'Expected +X inset faces to shrink within x=0.5 plane rather than toward origin');
});

test('transformClusterGroup applies conjugated pivot rotation without double-offset and snaps pure translations', () => {
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const clusters = getVertexClusters(box);
  const basePositions = clusters.map((c) => c.position.clone());
  const plusXFaces = getFaceIndicesByNormal(box, (n) => n.x > 0.9);
  const activeClusterIds = getClusterIdsForFaces(box, clusters, plusXFaces);
  assert.equal(activeClusterIds.length, 4);

  // Rotate +X face clusters by 90 deg around pivot P = (0.5, 0, 0) using conjugated deltaMatrixLocal = T(P)*Ry(pi/2)*T(-P)
  const pivotLocal = new THREE.Vector3(0.5, 0, 0);
  const rotMat = new THREE.Matrix4()
    .makeTranslation(pivotLocal.x, pivotLocal.y, pivotLocal.z)
    .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))
    .multiply(new THREE.Matrix4().makeTranslation(-pivotLocal.x, -pivotLocal.y, -pivotLocal.z));

  transformClusterGroup(box, clusters, basePositions, activeClusterIds, pivotLocal, rotMat, 0, false, 0.25);

  for (const cid of activeClusterIds) {
    const bp = basePositions[cid];
    const p = clusters[cid].position;
    // Rotation around (0.5, 0, 0) in XZ maps (0.5, y, z) -> (0.5 + z, y, -0)
    const expectedX = 0.5 + bp.z;
    const expectedZ = 0;
    assert.ok(Math.abs(p.x - expectedX) < 1e-4, `Expected rotated x=${expectedX}, got ${p.x}`);
    assert.ok(Math.abs(p.y - bp.y) < 1e-4, `Expected rotated y=${bp.y}, got ${p.y}`);
    assert.ok(Math.abs(p.z - expectedZ) < 1e-4, `Expected rotated z=${expectedZ}, got ${p.z}`);
  }

  // Now verify pure translation snapping at snapStep = 0.25
  const base2 = clusters.map((c) => c.position.clone());
  const transMat = new THREE.Matrix4().makeTranslation(0.37, -0.14, 0.61);
  transformClusterGroup(box, clusters, base2, activeClusterIds, pivotLocal, transMat, 0, false, 0.25);

  for (const cid of activeClusterIds) {
    const bp = base2[cid];
    const p = clusters[cid].position;
    assert.ok(Math.abs((p.x - bp.x) - 0.25) < 1e-4, `Expected snapped dx=0.25, got ${p.x - bp.x}`);
    assert.ok(Math.abs((p.y - bp.y) - (-0.25)) < 1e-4, `Expected snapped dy=-0.25, got ${p.y - bp.y}`);
    assert.ok(Math.abs((p.z - bp.z) - 0.5) < 1e-4, `Expected snapped dz=0.5, got ${p.z - bp.z}`);
  }
});

test('extrudeFacesWithInfo emits non-collapsing side-wall UVs even when boundary edges sit at v=1', () => {
  const box = new THREE.BoxGeometry(1.2, 1.2, 1.2).toNonIndexed();
  const topFaces = getFaceIndicesByNormal(box, (n) => n.y > 0.9);
  assert.equal(topFaces.length, 2);

  const origTriCount = Math.floor(box.attributes.position.count / 3);
  const res = extrudeFacesWithInfo(box, topFaces, 0.8);
  const uv = res.geometry.attributes.uv as THREE.BufferAttribute;
  const totalTris = Math.floor(res.geometry.attributes.position.count / 3);
  assert.ok(totalTris > origTriCount, 'Expected newly added side-wall triangles');

  for (let t = origTriCount; t < totalTris; t++) {
    const i0 = t * 3;
    const i1 = t * 3 + 1;
    const i2 = t * 3 + 2;
    const u0 = uv.getX(i0);
    const v0 = uv.getY(i0);
    const u1 = uv.getX(i1);
    const v1 = uv.getY(i1);
    const u2 = uv.getX(i2);
    const v2 = uv.getY(i2);
    const uvArea = Math.abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0));
    assert.ok(uvArea > 0.01, `Expected non-collapsed wall UV area for tri ${t}, got ${uvArea}`);
  }
});

test('applyScaleAwareBoxUv preserves uniform texel density across non-uniformly scaled box faces', () => {
  const box = new THREE.BoxGeometry(1.2, 1.2, 1.2);
  applyScaleAwareBoxUv(box, [6, 0.5, 3], 1.2);

  const uv = box.attributes.uv as THREE.BufferAttribute;
  const topTris = getFaceIndicesByNormal(box, (n) => n.y > 0.9);
  const frontTris = getFaceIndicesByNormal(box, (n) => n.z > 0.9);
  const rightTris = getFaceIndicesByNormal(box, (n) => n.x > 0.9);

  const uvSpan = (tris: number[]) => {
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        minU = Math.min(minU, uv.getX(vi));
        maxU = Math.max(maxU, uv.getX(vi));
        minV = Math.min(minV, uv.getY(vi));
        maxV = Math.max(maxV, uv.getY(vi));
      }
    }
    return { du: maxU - minU, dv: maxV - minV };
  };

  const topSpan = uvSpan(topTris);
  const frontSpan = uvSpan(frontTris);
  const rightSpan = uvSpan(rightTris);

  assert.ok(Math.abs(topSpan.du - 6) < 1e-4 && Math.abs(topSpan.dv - 3) < 1e-4);
  assert.ok(Math.abs(frontSpan.du - 6) < 1e-4 && Math.abs(frontSpan.dv - 0.5) < 1e-4);
  assert.ok(Math.abs(rightSpan.du - 3) < 1e-4 && Math.abs(rightSpan.dv - 0.5) < 1e-4);
});

test('2D shape and extruded star primitives normalize initial UVs into [0..1]', () => {
  for (const key of ['triangle_2d', 'rounded_rect_2d', 'star_2d'] as const) {
    const built = buildBuiltinObject(key, false, 4);
    const mesh = built.object as THREE.Mesh;
    const uv = mesh.geometry.attributes.uv as THREE.BufferAttribute;
    assert.ok(uv && uv.count > 0, `${key} should have UV attribute`);
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      assert.ok(u >= -1e-4 && u <= 1 + 1e-4, `${key} U out of [0,1]: ${u}`);
      assert.ok(v >= -1e-4 && v <= 1 + 1e-4, `${key} V out of [0,1]: ${v}`);
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    assert.ok(maxU - minU > 0.9 && maxV - minV > 0.9, `${key} UVs should span [0..1]`);
  }
});

test('subdivideSmoothGeometry multiplies triangles x4 and rounds out sharp box corners', () => {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const smoothed = subdivideSmoothGeometry(box, 0.52);
  const triCount = Math.floor(smoothed.attributes.position.count / 3);
  assert.equal(triCount, 12 * 4);

  const report = validateAndRepairMeshTopology(smoothed, { autoRepair: false });
  assert.equal(report.valid, true, `Expected valid smooth subdiv mesh: ${JSON.stringify(report.issues)}`);
  // Corner relaxation should shrink the sharp +/-0.5 cube corner radius inward slightly
  smoothed.computeBoundingBox();
  assert.ok(smoothed.boundingBox!.max.x < 0.495, 'Expected smooth subdivision to round sharp corners inward');
});

test('loopCutGeometry slices mesh watertight along X/Y/Z while preserving winding and UVs', () => {
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const axis of ['x', 'y', 'z'] as const) {
    const cut = loopCutGeometry(box, axis, 0.1);
    const triCount = Math.floor(cut.attributes.position.count / 3);
    assert.ok(triCount > 12, `Expected loopCutGeometry(${axis}) to add triangles, got ${triCount}`);

    const report = validateAndRepairMeshTopology(cut, { autoRepair: false });
    assert.equal(report.valid, true, `Expected watertight loop cut along ${axis}: ${JSON.stringify(report.issues)}`);
    assert.ok(Math.abs(report.signedVolume - 1.0) < 1e-3, `Expected volume ~1.0 after ${axis} cut, got ${report.signedVolume}`);
    assert.ok(cut.attributes.uv, 'Expected UVs preserved after loopCutGeometry');
  }
});

test('subdivideLocalBrushArea performs crack-free red-green local subdivision only near brush center', () => {
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  const baseTriCount = Math.floor((sphere.index ? sphere.index.count : sphere.attributes.position.count) / 3);
  const center = new THREE.Vector3(0, 0, 1);
  const sub = subdivideLocalBrushArea(sphere, center, 0.55, 36000);
  assert.ok(sub !== null, 'Expected local subdivision to refine coarse sphere triangles');

  const subTriCount = Math.floor(sub.attributes.position.count / 3);
  assert.ok(subTriCount > baseTriCount && subTriCount < baseTriCount * 4, `Expected partial refinement, got ${subTriCount} vs base ${baseTriCount}`);

  const report = validateAndRepairMeshTopology(sub, { autoRepair: false });
  assert.equal(report.valid, true, `Expected crack-free watertight local subdiv: ${JSON.stringify(report.issues)}`);
});

test('createGrabSculptSession + applyGrabSculptDelta pulls vertices along drag delta with optional Mirror X', () => {
  const sphere = new THREE.SphereGeometry(1, 16, 12).toNonIndexed();
  const hitLocal = new THREE.Vector3(0.45, 0, Math.sqrt(1 - 0.45 * 0.45));
  const session = createGrabSculptSession(
    sphere,
    hitLocal,
    hitLocal.clone(),
    new THREE.Vector3(0, 0, -1),
    0.5,
    true
  );
  assert.ok(session !== null);
  assert.ok(session.primaryHits.length > 0);
  assert.ok(session.mirrorHits.length > 0);

  const dragged = hitLocal.clone().add(new THREE.Vector3(0.15, 0.05, 0.25));
  applyGrabSculptDelta(sphere, session, dragged);

  sphere.computeBoundingBox();
  assert.ok(sphere.boundingBox!.max.z > 1.15, 'Expected Grab sculpt to pull +Z surface outward');
});

test('applySculptBrush supports clay, crease, and pinch modes safely', () => {
  for (const mode of ['clay', 'crease', 'pinch'] as const) {
    const sphere = new THREE.SphereGeometry(1, 16, 12).toNonIndexed();
    const beforePos = new Float32Array(sphere.attributes.position.array as Float32Array);
    applySculptBrush(
      sphere,
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, 1),
      mode,
      0.55,
      0.08,
      false
    );
    const afterPos = sphere.attributes.position.array as Float32Array;
    let maxDiff = 0;
    for (let i = 0; i < afterPos.length; i++) {
      assert.ok(Number.isFinite(afterPos[i]), `Expected finite vertex coordinate for ${mode}`);
      maxDiff = Math.max(maxDiff, Math.abs(afterPos[i] - beforePos[i]));
    }
    assert.ok(maxDiff > 1e-4, `Expected ${mode} sculpt brush to displace vertices`);
  }
});



