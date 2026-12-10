import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyBendAxisDeform,
  applySpherifyDeform,
  applyWaveDeform,
  buildProceduralArchGeometry,
  buildProceduralCrystalGeometry,
  buildProceduralGearGeometry,
  buildProceduralHelixGeometry,
  buildProceduralLSystemTreeGeometry,
  buildProceduralSweepGeometry,
  buildProceduralTerrainGeometry,
  createSeededRng,
  fbm2D,
  noise2D,
  ridgedFbm2D,
  sampleTerrainHeight,
  voronoi2D,
} from './procedural3d';
import {
  GEOMETRY_NODES_PRESETS,
  evaluateGeometryNodesGraph,
} from './geometryNodesEngine';
import { DEFAULT_GEOMETRY_NODES_CONFIG, SceneNodeMeta } from '../types/studio';
import { executeStudioScript } from './scriptEngine';

function assertCleanGeometry(geo: THREE.BufferGeometry, label: string, expectColor = false) {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  const norm = geo.attributes.normal as THREE.BufferAttribute | undefined;
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  assert.ok(pos && pos.count >= 12, `${label}: expected position vertices, got ${pos?.count}`);
  assert.ok(norm && norm.count === pos.count, `${label}: expected normals matching position count`);
  assert.ok(uv && uv.count === pos.count, `${label}: expected UVs matching position count`);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(
      Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
      `${label}: non-finite vertex at ${i}`
    );
  }
  if (expectColor) {
    const col = geo.attributes.color as THREE.BufferAttribute | undefined;
    assert.ok(col && col.count === pos.count, `${label}: expected vertex color attribute`);
  }
}

test('createSeededRng produces deterministic sequences in [0, 1)', () => {
  const a = createSeededRng(2026);
  const b = createSeededRng(2026);
  const c = createSeededRng(9999);
  const seqA = Array.from({ length: 8 }, () => a());
  const seqB = Array.from({ length: 8 }, () => b());
  const seqC = Array.from({ length: 8 }, () => c());
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
  for (const v of seqA) {
    assert.ok(v >= 0 && v < 1);
  }
});

test('noise2D, fbm2D, ridgedFbm2D, and voronoi2D stay within mathematical bounds', () => {
  for (let i = -20; i <= 20; i++) {
    const x = i * 0.37;
    const y = i * -0.53;
    const n = noise2D(x, y, 42);
    const f = fbm2D(x, y, { octaves: 4, seed: 42 });
    const r = ridgedFbm2D(x, y, { octaves: 4, seed: 42 });
    const v = voronoi2D(x, y, { seed: 42 });
    assert.ok(n >= -1 && n <= 1, `noise2D out of range: ${n}`);
    assert.ok(f >= -1 && f <= 1, `fbm2D out of range: ${f}`);
    assert.ok(r >= 0 && r <= 1, `ridgedFbm2D out of range: ${r}`);
    assert.ok(v.f1 >= 0 && v.f1 <= v.f2 + 1e-6, `voronoi f1 <= f2 violated`);
    assert.ok(v.edge >= 0, `voronoi edge >= 0 violated`);
  }
});

test('sampleTerrainHeight matches vertices produced by buildProceduralTerrainGeometry', () => {
  const opts = {
    sizeX: 12,
    sizeZ: 12,
    segmentsX: 12,
    segmentsZ: 12,
    height: 3.2,
    frequency: 0.25,
    octaves: 4,
    seed: 777,
    vertexColors: true,
  };
  const geo = buildProceduralTerrainGeometry(opts);
  assertCleanGeometry(geo, 'Terrain', true);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < Math.min(pos.count, 50); i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const sampled = sampleTerrainHeight(x, z, opts);
    assert.ok(Math.abs(y - sampled) < 1e-4, `Vertex Y (${y}) should match sampleTerrainHeight (${sampled})`);
  }
  geo.dispose();
});

test('procedural geometry builders (Gear, Helix, Arch, Crystal, Sweep, LSystemTree) build valid BufferGeometry', () => {
  const gear = buildProceduralGearGeometry({ teeth: 18, outerRadius: 1.1, thickness: 0.24 });
  assertCleanGeometry(gear, 'Gear');
  gear.dispose();

  const helix = buildProceduralHelixGeometry({ turns: 3, doubleHelix: true, radius: 0.7, height: 2.6 });
  assertCleanGeometry(helix, 'DoubleHelix');
  helix.dispose();

  const arch = buildProceduralArchGeometry({ span: 2.5, height: 2.8, pointed: true });
  assertCleanGeometry(arch, 'Arch');
  arch.dispose();

  const crystal = buildProceduralCrystalGeometry({ sides: 6, clusters: 4, seed: 55 });
  assertCleanGeometry(crystal, 'CrystalCluster');
  crystal.dispose();

  const sweep = buildProceduralSweepGeometry(
    [
      [-0.2, -0.2],
      [0.2, -0.2],
      [0.2, 0.2],
      [-0.2, 0.2],
    ],
    [
      [0, 0, 0],
      [0.8, 0.9, 0.3],
      [0.2, 1.8, -0.4],
      [1.1, 2.5, 0],
    ],
    { steps: 24, twistDeg: 90, taperEnd: 0.45 }
  );
  assertCleanGeometry(sweep, 'Sweep');
  sweep.dispose();

  const tree = buildProceduralLSystemTreeGeometry({ seed: 101, depth: 3, branches: 3 });
  assertCleanGeometry(tree, 'LSystemTree', true);
  tree.dispose();
});

test('procedural deformers (Wave, Spherify, BendAxis) mutate geometry safely without NaNs', () => {
  const box = new THREE.BoxGeometry(1, 2, 1, 6, 8, 6);
  applyWaveDeform(box, { amp: 0.15, freq: 2.5, axis: 'x', phase: 0 });
  applySpherifyDeform(box, 0.35);
  applyBendAxisDeform(box, Math.PI / 6, 'z');
  assertCleanGeometry(box, 'DeformedBox');
  box.dispose();
});

test('evaluateGeometryNodesGraph handles all new procedural shapes, arrays, and vertex gradients', () => {
  const shapes = ['terrain', 'gear', 'helix', 'crystal', 'arch', 'icosahedron'] as const;
  for (const baseShape of shapes) {
    const res = evaluateGeometryNodesGraph({
      ...DEFAULT_GEOMETRY_NODES_CONFIG,
      baseShape,
      shapeDetail: 2,
      noiseEnabled: true,
      noiseType: 'fbm',
      noiseAmp: 0.08,
      waveEnabled: true,
      waveAmp: 0.06,
      spherifyEnabled: true,
      spherifyAmount: 0.2,
      vertexGradientEnabled: true,
      gradientColorLow: '#0f172a',
      gradientColorHigh: '#38bdf8',
    });
    assertCleanGeometry(res.geometry, `GeoNode_${baseShape}`, true);
    assert.equal(res.hasVertexColor, true);
    assert.ok(res.triangleCount > 0);
    res.geometry.dispose();
  }

  for (const mode of ['radial', 'linear', 'grid', 'spiral', 'phyllotaxis'] as const) {
    const res = evaluateGeometryNodesGraph({
      ...DEFAULT_GEOMETRY_NODES_CONFIG,
      baseShape: 'crystal',
      radialArrayEnabled: true,
      arrayMode: mode,
      radialCount: 6,
      radialRadius: 1.4,
      arraySpacing: 1.0,
      arrayGridCols: 3,
      arrayJitter: 0.1,
    });
    assertCleanGeometry(res.geometry, `GeoNodeArray_${mode}`);
    assert.ok(res.triangleCount > 24);
    res.geometry.dispose();
  }

  assert.equal(GEOMETRY_NODES_PRESETS.length, 10);
  for (const preset of GEOMETRY_NODES_PRESETS) {
    const res = evaluateGeometryNodesGraph(preset.config);
    assertCleanGeometry(res.geometry, `Preset_${preset.id}`, res.hasVertexColor);
    res.geometry.dispose();
  }
});

test('scriptEngine supports handle.add() Three.js style and procedural/animation overloads', () => {
  const objs = new Map<string, THREE.Object3D>();
  const scene = new THREE.Scene();
  let committed: SceneNodeMeta[] = [];

  const res = executeStudioScript(
    `
    const ter = kx.addTerrain({ width: 12, depth: 12, segX: 8, segZ: 8, amplitude: 1.5, ridge: true });
    const nFbm = kx.fbm(0.5, 0.5, 3, 2, 0.5, 42);
    const nVor = kx.voronoi(0.5, 0.5, 42);
    const vine = kx.addSweep([[0,0,0],[0.2,0.5,0.2],[0,1,0]], 0.08);
    const tree = kx.addTree({ iterations: 2, angleDeg: 28, trunkHeight: 2.0, foliageColor: '#22c55e' });

    const flower = kx.group('Bunga', []);
    const stem = kx.addCustomMesh(new THREE.CylinderGeometry(0.03, 0.04, 0.4, 8), { position: [0, 0.2, 0] });
    const petalMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.4 })
    );
    petalMesh.position.set(0.1, 0.4, 0);
    flower.add(stem, petalMesh);
    flower.add('sphere', { name: 'Putik', position: [0, 0.42, 0], scale: [0.06, 0.06, 0.06] });

    const scattered = kx.scatterOn(ter, (i, pos) => {
      const f = kx.group('Bunga_' + i, []);
      f.add('cylinder', { position: [0, 0.15, 0], scale: [0.04, 0.3, 0.04] });
      f.add('sphere', { position: [0, 0.32, 0], scale: [0.1, 0.1, 0.1] });
      return f;
    }, { count: 3, alignToNormal: true, scaleRange: [0.8, 1.2], maxSlopeDeg: 45 });

    kx.stagger(scattered, (item, idx, t) => {
      item.animateWave({ axis: 'z', amp: 0.15, cycles: 2, startTime: t, endTime: t + 1.5 });
      item.animateSpring('scale', [1, 1, 1], { fromValue: [0.1, 0.1, 0.1], startTime: t, endTime: t + 0.8, oscillations: 2 });
    }, 0.1);

    vine.animateSquashBounce({ height: 1.2, startTime: 0, endTime: 2.5, bounces: 2 });
    if (!Number.isFinite(nFbm) || !Number.isFinite(nVor?.f1) || !tree.id || scattered.length !== 3) {
      throw new Error('Unexpected procedural result');
    }
    `,
    {
      initialNodes: [],
      selectedIds: [],
      duration: 6,
      isSoftwareGl: true,
      maxAniso: 1,
      clearViewport: () => {
        objs.clear();
        scene.clear();
      },
      registerObject: (id, obj) => {
        obj.userData.nodeId = id;
        objs.set(id, obj);
        scene.add(obj);
      },
      removeObject: (id) => {
        const o = objs.get(id);
        if (o) o.parent?.remove(o);
        objs.delete(id);
      },
      getObject: (id) => objs.get(id),
      setObjectParent: (childId, parentId, preserveWorld) => {
        const ch = objs.get(childId);
        if (!ch) return null;
        const targetParent = parentId ? objs.get(parentId) ?? scene : scene;
        if (preserveWorld) targetParent.attach(ch);
        else targetParent.add(ch);
        ch.updateWorldMatrix(true, false);
        return {
          position: [ch.position.x, ch.position.y, ch.position.z],
          rotation: [ch.rotation.x, ch.rotation.y, ch.rotation.z],
          scale: [ch.scale.x, ch.scale.y, ch.scale.z],
        };
      },
      shiftObjectPivotToWorld: () => null,
      getObjectLocalBounds: () => ({ min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5], center: [0, 0, 0] }),
      syncLightProps: () => {},
      commitNodes: (nodes) => {
        committed = nodes;
      },
      setDuration: () => {},
      setCurrentTime: () => {},
      setIsPlaying: () => {},
      setEnvironment: () => {},
      setCameraViewMode: () => {},
      setScreenPreview: () => {},
      setEffectsConfig: () => {},
      addAudioClip: () => {},
      addSubtitle: () => {},
      clearSubtitles: () => {},
      requestRender: () => {},
    }
  );

  assert.equal(res.ok, true, res.errorMessage);
  const flowerNode = committed.find((n) => n.name === 'Bunga');
  assert.ok(flowerNode, 'expected Bunga group node');
  const flowerChildren = committed.filter((n) => n.parentId === flowerNode.id);
  assert.equal(flowerChildren.length, 3, 'expected 3 children attached via flower.add()');
});

