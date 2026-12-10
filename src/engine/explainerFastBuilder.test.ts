import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  EXPLAINER_SVG_ICONS,
  EXPLAINER_PROP_KITS,
  STORY_SVG_ICONS,
  parseSvgPathDataToPolygons,
  parseSvgMarkupToOutlines,
  buildExplainerPropKit,
  computeAutoLayoutTransforms,
  buildStaggerEntranceKeyframes,
  buildAutoCameraFocusKeyframes,
  segmentExplainerScript,
} from './explainerFastBuilder';
import {
  EXPLAINER_DIORAMAS,
  EXPLAINER_STORY_PROPS,
  buildExplainerDiorama,
  buildExplainerStoryProp,
  computeBulkDuplicateTransforms,
  buildStoryboardScenesFromScript,
  updateExplainerDynamicRig,
} from './explainerDioramas';
import { evaluateNodeAtTime, generateMotionPresetKeyframes } from './animationEngine';
import { DEFAULT_MATERIAL_CONFIG } from './realisticModels';
import { SceneNodeMeta } from '../types/studio';

function makeDummyNode(id: string, pos: [number, number, number] = [0, 0, 0]): SceneNodeMeta {
  return {
    id,
    name: `Obj ${id}`,
    kind: 'primitive',
    assetKey: 'box',
    visible: true,
    locked: false,
    position: pos,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    material: { ...DEFAULT_MATERIAL_CONFIG },
    keyframes: [],
  };
}

test('parseSvgPathDataToPolygons parses M/L/H/V/C/Q/Z commands cleanly', () => {
  const polys = parseSvgPathDataToPolygons('M 0 0 L 10 0 H 12 V 10 C 12 14 6 16 0 10 Z');
  assert.equal(polys.length, 1);
  assert.ok(polys[0].length >= 8);
  assert.deepEqual(polys[0][0], [0, 0]);
});

test('all 16 built-in EXPLAINER_SVG_ICONS parse into valid normalized outlines', () => {
  assert.equal(EXPLAINER_SVG_ICONS.length, 16);
  for (const icon of EXPLAINER_SVG_ICONS) {
    const layers = parseSvgMarkupToOutlines(icon.svg, icon.defaultColor, 1.4);
    assert.ok(layers.length >= 1, `Icon ${icon.id} must yield >= 1 layer`);
    for (const layer of layers) {
      assert.ok(layer.points.length >= 3, `Icon ${icon.id} layer must have >= 3 points`);
      for (const [x, y] of layer.points) {
        assert.ok(Number.isFinite(x) && Number.isFinite(y), `Icon ${icon.id} has non-finite coords`);
        assert.ok(y >= -0.001, `Icon ${icon.id} bottom should sit near Y>=0, got ${y}`);
      }
    }
  }
});

test('all 6 EXPLAINER_PROP_KITS build multi-part THREE.Group meshes (>= 4 meshes)', () => {
  assert.equal(EXPLAINER_PROP_KITS.length, 6);
  for (const kit of EXPLAINER_PROP_KITS) {
    const group = buildExplainerPropKit(kit.id);
    assert.ok(group.children.length >= 4, `Kit ${kit.id} should have >= 4 parts`);
  }
});

test('explainer motion presets produce valid keyframes and evaluate smoothly', () => {
  const node = makeDummyNode('n1', [1, 0, 2]);
  const presets = [
    'pop_in_elastic',
    'pop_out_shrink',
    'slide_in_left',
    'slide_in_right',
    'drop_squash',
    'pulse_highlight',
  ] as const;

  for (const p of presets) {
    const kfs = generateMotionPresetKeyframes(node, p, 1.0, 1.5);
    assert.ok(kfs.length >= 3, `Preset ${p} should produce >= 3 keyframes`);
    assert.equal(kfs[0].time, 1.5);
    const mid = evaluateNodeAtTime({ ...node, keyframes: kfs }, 1.85);
    for (const v of [...mid.position, ...mid.scale, ...mid.rotation]) {
      assert.ok(Number.isFinite(v), `Preset ${p} produced NaN transform`);
    }
  }
});

test('buildStaggerEntranceKeyframes offsets start times sequentially', () => {
  const nodes = [makeDummyNode('a'), makeDummyNode('b'), makeDummyNode('c')];
  const map = buildStaggerEntranceKeyframes(nodes, {
    preset: 'pop_in_elastic',
    startTime: 0.5,
    stepDelay: 0.4,
    animDuration: 0.8,
  });
  assert.equal(map.a[0].time, 0.5);
  assert.equal(map.b[0].time, 0.9);
  assert.equal(map.c[0].time, 1.3);
});

test('computeAutoLayoutTransforms grounds objects and spaces them without NaN', () => {
  const inputs = [
    { id: '1', position: [3, 2, 1] as [number, number, number], boundsMinY: 1.5, sizeX: 1, sizeZ: 1 },
    { id: '2', position: [-2, 0, 4] as [number, number, number], boundsMinY: -0.5, sizeX: 1, sizeZ: 1 },
    { id: '3', position: [0, 1, 0] as [number, number, number], boundsMinY: 0, sizeX: 1, sizeZ: 1 },
  ];

  const row = computeAutoLayoutTransforms(inputs, 'row_x', 2.5);
  assert.equal(row.length, 3);
  assert.equal(row[0].position[0], -2.5);
  assert.equal(row[1].position[0], 0);
  assert.equal(row[2].position[0], 2.5);
  assert.equal(row[0].position[1], 0.5); // grounded to floor Y=0
  assert.equal(row[1].position[1], 0.5);

  const stairs = computeAutoLayoutTransforms(inputs, 'staircase', 2.0);
  assert.ok(stairs[1].position[1] > stairs[0].position[1]);
  assert.ok(stairs[2].position[1] > stairs[1].position[1]);

  const arc = computeAutoLayoutTransforms(inputs, 'arc_circle', 2.4);
  assert.equal(arc.length, 3);
  assert.ok(arc[0].position[0] < arc[1].position[0]);
  assert.ok(arc[1].position[0] < arc[2].position[0]);
});

test('buildAutoCameraFocusKeyframes builds monotonic cameraTarget & position keyframes', () => {
  const kfs = buildAutoCameraFocusKeyframes([
    { nodeId: 'a', center: [-3, 1, 0], radius: 1.4, startTime: 0, holdDuration: 2.5 },
    { nodeId: 'b', center: [3, 1.5, 0], radius: 1.8, startTime: 2.5, holdDuration: 3.0 },
  ]);
  assert.ok(kfs.length >= 4);
  for (let i = 1; i < kfs.length; i++) {
    assert.ok(kfs[i].time >= kfs[i - 1].time, 'Camera keyframes must be monotonic in time');
  }
  assert.deepEqual(kfs[0].cameraTarget, [-3, 1, 0]);
  assert.deepEqual(kfs[kfs.length - 1].cameraTarget, [3, 1.5, 0]);
});

test('segmentExplainerScript splits multi-line and single-paragraph scripts into timed cues', () => {
  const multi = segmentExplainerScript(
    'Langkah pertama, air dipompa dari sumur.\nLangkah kedua, air disaring ke tangki bersih.\nHasilnya siap diminum!',
    { startTime: 0.2, gapSeconds: 0.2 }
  );
  assert.equal(multi.length, 3);
  assert.equal(multi[0].startTime, 0.2);
  assert.ok(multi[1].startTime > multi[0].endTime);
  assert.ok(multi[2].startTime > multi[1].endTime);

  const para = segmentExplainerScript(
    'Perusahaan ini tumbuh sangat cepat dalam lima tahun terakhir karena inovasi digital. Kini ribuan pelanggan baru bergabung setiap bulan dari seluruh kota besar di Indonesia.',
    { startTime: 0 }
  );
  assert.equal(para.length, 2);
});

test('SVG parser handles S/s, T/t, elliptical arcs A/a, <ellipse>, and <polyline>', () => {
  const arcPolys = parseSvgPathDataToPolygons('M 2 10 A 8 8 0 0 1 18 10 S 22 18 14 20 T 2 10 Z');
  assert.equal(arcPolys.length, 1);
  assert.ok(arcPolys[0].length >= 12);
  for (const [x, y] of arcPolys[0]) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
  }

  const shapeLayers = parseSvgMarkupToOutlines(
    '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="8" ry="5"/><polyline points="4,18 12,14 20,18 20,21 4,21"/></svg>',
    '#10b981',
    1.5
  );
  assert.ok(shapeLayers.length >= 2);
});

test('all 12 built-in STORY_SVG_ICONS parse cleanly into normalized 3D-ready outlines', () => {
  assert.equal(STORY_SVG_ICONS.length, 12);
  for (const icon of STORY_SVG_ICONS) {
    const layers = parseSvgMarkupToOutlines(icon.svg, icon.defaultColor, 1.4);
    assert.ok(layers.length >= 1, `Story icon ${icon.id} must yield >= 1 layer`);
    for (const layer of layers) {
      assert.ok(layer.points.length >= 3, `Story icon ${icon.id} layer needs >= 3 pts`);
    }
  }
});

test('all 5 thematic dioramas and 8 story props build grounded multi-part PBR groups', () => {
  assert.equal(EXPLAINER_DIORAMAS.length, 5);
  for (const d of EXPLAINER_DIORAMAS) {
    const grp = buildExplainerDiorama(d.id);
    assert.ok(grp.children.length >= 4, `Diorama ${d.id} should have >= 4 meshes`);
    grp.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(grp);
    assert.ok(Math.abs(box.min.y) < 0.05, `Diorama ${d.id} must be grounded near Y=0`);
  }

  assert.equal(EXPLAINER_STORY_PROPS.length, 13);
  for (const p of EXPLAINER_STORY_PROPS) {
    const grp = buildExplainerStoryProp(p.id);
    assert.ok(grp.children.length >= 4, `Story prop ${p.id} should have >= 4 meshes`);
    grp.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(grp);
    assert.ok(Math.abs(box.min.y) < 0.05, `Story prop ${p.id} must be grounded near Y=0`);
  }
});

test('computeBulkDuplicateTransforms computes deterministic grid, line, and scatter placements', () => {
  const grid = computeBulkDuplicateTransforms({
    origin: [0, 0, 0],
    pattern: 'grid',
    rows: 3,
    cols: 4,
    spacing: 1.2,
    organicVariation: true,
    seed: 123,
  });
  assert.equal(grid.length, 11); // 3x4 minus original at (0,0)

  const line = computeBulkDuplicateTransforms({
    origin: [1, 0, 2],
    pattern: 'line',
    count: 5,
    spacing: 1.5,
  });
  assert.equal(line.length, 4);
  assert.equal(line[0].position[0], 2.5);

  const scatter = computeBulkDuplicateTransforms({
    origin: [0, 0, 0],
    pattern: 'scatter',
    count: 8,
    radius: 3.5,
    seed: 77,
  });
  assert.equal(scatter.length, 7);
  for (const tf of scatter) {
    for (const v of tf.position) assert.ok(Number.isFinite(v));
    assert.ok(tf.scaleFactor >= 0.84 && tf.scaleFactor <= 1.16);
  }
});

test('buildStoryboardScenesFromScript splits multi-babak rice farming script and detects sawah diorama', () => {
  const script = `Babak 1: Olah Tanah Sawah
Petani menyiapkan petak sawah dengan cangkul dan traktor bajak.

Babak 2: Tanam Bibit Padi
Bibit padi muda ditanam berbaris rapi di lahan terasering berair.

Babak 3: Panen Gabah
Rumpun padi menguning siap dipanen menjadi beras berkualitas.`;

  const drafts = buildStoryboardScenesFromScript(script);
  assert.equal(drafts.length, 3);
  assert.equal(drafts[0].title, 'Olah Tanah Sawah');
  assert.equal(drafts[0].suggestedDiorama, 'diorama_sawah');
  assert.equal(drafts[1].title, 'Tanam Bibit Padi');
  assert.equal(drafts[2].title, 'Panen Gabah');
  assert.ok(drafts[0].duration >= 3);
  assert.ok(drafts[0].cues.length >= 1);
});

test('dynamic rigged vehicles & disaster effects animate deterministically and path autoOrientPath+autoBank aligns turning & flying', () => {
  const heli = buildExplainerStoryProp('helikopter_terbang');
  updateExplainerDynamicRig(heli, 1.5);
  const heliRig = heli.userData.explainerAnimRig as { rotorMain: THREE.Object3D; rotorTail: THREE.Object3D };
  assert.ok(Math.abs(heliRig.rotorMain.rotation.y) > 10);
  assert.ok(Math.abs(heliRig.rotorTail.rotation.x) > 10);

  const truck = buildExplainerStoryProp('truk_kargo');
  updateExplainerDynamicRig(truck, 1.2, 4.0, 0.35);
  const truckRig = truck.userData.explainerAnimRig as { wheels: THREE.Object3D[]; steerPivots: THREE.Object3D[] };
  assert.equal(truckRig.wheels.length, 6);
  assert.ok(Math.abs(truckRig.wheels[0].rotation.x) > 5);
  assert.ok(Math.abs(truckRig.steerPivots[0].rotation.y - 0.35) < 0.01);

  const volcano = buildExplainerStoryProp('gunung_meletus');
  updateExplainerDynamicRig(volcano, 0.8);
  const volcanoRig = volcano.userData.explainerAnimRig as { plumePuffs: THREE.Mesh[]; lavaBombs: THREE.Mesh[] };
  assert.equal(volcanoRig.plumePuffs.length, 8);
  assert.equal(volcanoRig.lavaBombs.length, 8);

  const blast = buildExplainerStoryProp('ledakan_jamur');
  updateExplainerDynamicRig(blast, 2.2);
  const blastRig = blast.userData.explainerAnimRig as { shockwave: THREE.Mesh; capGroup: THREE.Group };
  assert.ok(blastRig.shockwave.scale.x > 1);
  assert.ok(blastRig.capGroup.position.y > 1.5);

  // Verify curved flight & turning path auto-orientation + banking
  const planeNode: SceneNodeMeta = {
    ...makeDummyNode('plane_1', [0, 0, 0]),
    assetKey: 'pesawat_terbang',
    smoothPath: true,
    autoOrientPath: true,
    autoBank: true,
  };
  planeNode.keyframes = generateMotionPresetKeyframes(planeNode, 'fly_orbit', 5.0, 0);
  const evA = evaluateNodeAtTime(planeNode, 0.5);
  const evB = evaluateNodeAtTime(planeNode, 2.5);
  assert.notEqual(Number(evA.rotation[1].toFixed(2)), Number(evB.rotation[1].toFixed(2)));
  assert.ok(Math.abs(evA.rotation[2]) > 0.01 || Math.abs(evA.rotation[0]) > 0.01);

  const truckNode: SceneNodeMeta = {
    ...makeDummyNode('truck_1', [0, 0, 0]),
    assetKey: 'truk_kargo',
    smoothPath: true,
    autoOrientPath: true,
    autoBank: false,
  };
  truckNode.keyframes = generateMotionPresetKeyframes(truckNode, 'drive_turn_curve', 4.0, 0);
  const tvMid = evaluateNodeAtTime(truckNode, 2.0);
  assert.ok((tvMid.travelDistance ?? 0) > 1.0);
});

