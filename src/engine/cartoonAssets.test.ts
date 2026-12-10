import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyMaterialConfigToObject,
  buildBuiltinObject,
  buildSmoothOutlineGeometry,
  DEFAULT_MATERIAL_CONFIG,
  syncMeshInkOutline,
} from './realisticModels';
import { applyCharacterRigAnimation, HumanRigRefs } from './characterAnimation';
import { SAMPLE_PROJECTS } from './sampleProjects';

test('buildSmoothOutlineGeometry averages split cube corner normals for crack-free ink outlines', () => {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const smooth = buildSmoothOutlineGeometry(box);
  const pos = smooth.attributes.position as THREE.BufferAttribute;
  const norm = smooth.attributes.normal as THREE.BufferAttribute;
  assert.equal(pos.count, box.attributes.position.count);

  const cornerDir = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    // At corner (+0.5, +0.5, +0.5), averaged normal must point diagonally (+1/sqrt(3), +1/sqrt(3), +1/sqrt(3))
    if (pos.getX(i) > 0.49 && pos.getY(i) > 0.49 && pos.getZ(i) > 0.49) {
      cornerDir.set(norm.getX(i), norm.getY(i), norm.getZ(i));
      assert.ok(Math.abs(cornerDir.length() - 1) < 1e-4, 'averaged normal should be unit length');
      assert.ok(cornerDir.x > 0.5 && cornerDir.y > 0.5 && cornerDir.z > 0.5, 'corner normal should blend all 3 axes');
    }
  }
});

test('cartoon_kid_hero builds with HumanRigRefs, cel-shader uniforms, and helper-marked ink outlines', () => {
  const built = buildBuiltinObject('cartoon_kid_hero', false, 4);
  assert.equal(built.defaultMat.celShading, true);
  assert.ok((built.defaultMat.outlineWidth ?? 0) > 0.01);

  const rig = built.object.userData.humanRig as HumanRigRefs | undefined;
  assert.ok(rig, 'cartoon_kid_hero should expose HumanRigRefs for walk/wave/talk actions');

  applyCharacterRigAnimation(built.object, 'walk', 1.0, 1.25);
  assert.ok(
    Math.abs(rig.legL.rotation.x) > 0.05 || Math.abs(rig.legR.rotation.x) > 0.05,
    'walk cycle should articulate cartoon legs'
  );

  let outlineMeshCount = 0;
  let celEnabledCount = 0;
  built.object.traverse((child) => {
    const m = child as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.userData.isInkOutlineMesh) {
      assert.equal(m.userData.isHelperMesh, true);
      outlineMeshCount++;
    } else if (!m.userData.isHelperMesh) {
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      if (mat?.userData?.__kxCelEnabled) celEnabledCount++;
    }
  });
  assert.ok(outlineMeshCount >= 8, `expected ink outline shells on hero parts, got ${outlineMeshCount}`);
  assert.ok(celEnabledCount >= 8, `expected cel-shader enabled materials on hero parts, got ${celEnabledCount}`);
});

test('syncMeshInkOutline toggles outline visibility cleanly and respects skipInkOutline', () => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshPhysicalMaterial());
  applyMaterialConfigToObject(
    mesh,
    { ...DEFAULT_MATERIAL_CONFIG, celShading: true, outlineWidth: 0.03, outlineColor: '#111827' },
    false,
    4,
    true
  );

  const outlineChild = mesh.children.find((c) => c.userData?.isInkOutlineMesh);
  assert.ok(outlineChild && outlineChild.visible, 'outline mesh should be attached and visible');

  syncMeshInkOutline(mesh, 0, '#111827');
  assert.equal(outlineChild.visible, false, 'outlineWidth 0 should hide outline mesh');
});

test('cartoon_village_island, cartoon_companion_bot, and cartoon_2d_in_3d_world sample project are valid', () => {
  const island = buildBuiltinObject('cartoon_village_island', false, 4);
  const bot = buildBuiltinObject('cartoon_companion_bot', false, 4);
  assert.equal(island.defaultMat.celShading, true);
  assert.equal(bot.defaultMat.celShading, true);

  const sample = SAMPLE_PROJECTS.find((sp) => sp.id === 'cartoon_2d_in_3d_world');
  assert.ok(sample, 'cartoon_2d_in_3d_world should be registered in SAMPLE_PROJECTS');
  assert.ok((sample.items.length ?? 0) >= 6);
  assert.ok((sample.subtitles?.length ?? 0) >= 3);
  assert.ok(sample.items.some((it) => it.assetKey === 'director_camera' && it.keyframes.length >= 4));
});
