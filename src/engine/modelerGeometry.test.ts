import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildLoftBufferGeometry,
  buildParametricSurfaceGeometry,
  flipFaceNormals,
  validateAndRepairMeshTopology,
} from './modelerGeometry';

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
