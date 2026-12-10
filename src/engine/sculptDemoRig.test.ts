import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SAMPLE_PROJECTS } from './sampleProjects';
import { validateAndRepairMeshTopology } from './modelerGeometry';
import {
  SculptDemoRigState,
  createHeadClayBaseGeometry,
  createSculptDemoObject,
  setSculptDemoHelpersVisible,
  updateSculptDemoRig,
} from './sculptDemoRig';

test('createHeadClayBaseGeometry produces valid watertight anatomical head ovoid', () => {
  const geo = createHeadClayBaseGeometry();
  const report = validateAndRepairMeshTopology(geo, { autoRepair: false });
  assert.equal(report.valid, true, `Expected valid clay head topology: ${JSON.stringify(report.issues)}`);
  assert.equal(report.nonFiniteValues, 0);
  assert.ok(report.signedVolume > 1.2, `Expected positive head volume, got ${report.signedVolume}`);
  geo.dispose();
});

test('sculpting_process_demo rig bakes 5 progressive sculpting stages, animates stylus + Mirror-X rings, and blends to SSS skin', () => {
  const bp = SAMPLE_PROJECTS.find((p) => p.id === 'sculpting_process_demo');
  assert.ok(bp, 'Expected sculpting_process_demo in SAMPLE_PROJECTS');

  const heroItem = bp.items.find((it) => it.sculptTimelineSpec);
  assert.ok(heroItem?.sculptTimelineSpec, 'Expected hero item with sculptTimelineSpec');

  const obj = createSculptDemoObject(heroItem.sculptTimelineSpec, false, 4);
  const rig = obj.userData.sculptDemoRig as SculptDemoRigState;
  assert.ok(rig, 'Expected sculptDemoRig attached to object userData');
  assert.equal(rig.snapshots.length, heroItem.sculptTimelineSpec.stages.length + 1);

  const clayMesh = rig.clayMesh;
  clayMesh.geometry.computeBoundingBox();
  const baseMaxZ = clayMesh.geometry.boundingBox!.max.z;

  // t = 0: Base clay block, stylus hidden, SSS = 0
  updateSculptDemoRig(obj, 0);
  assert.equal(rig.stylusGroup.visible, false);
  assert.equal(rig.primaryRing.visible, false);
  const sssUniforms = (clayMesh.material as THREE.MeshPhysicalMaterial).userData
    .__kxSssUniforms as { uKxSssStrength: { value: number } };
  assert.ok(sssUniforms, 'Expected pre-installed __kxSssUniforms');
  assert.equal(sssUniforms.uKxSssStrength.value, 0);

  // t = 3.2: Stage 1 (Grab) should pull nose bridge/tip forward (+Z) with visible stylus
  updateSculptDemoRig(obj, 3.2);
  clayMesh.geometry.computeBoundingBox();
  const stage1MaxZ = clayMesh.geometry.boundingBox!.max.z;
  assert.ok(stage1MaxZ > baseMaxZ + 0.08, `Expected Grab stage to pull nose +Z (${stage1MaxZ} > ${baseMaxZ})`);
  assert.equal(rig.stylusGroup.visible, true);
  assert.equal(rig.primaryRing.visible, true);

  // t = 6.5: Stage 2 (Clay & Inflate Mirror X) should show symmetrical mirrorRing
  updateSculptDemoRig(obj, 6.5);
  assert.equal(rig.stylusGroup.visible, true);
  assert.equal(rig.mirrorRing.visible, true);

  // t = 16.5: Stage 5 finished -> SSS Skin shader enabled, stylus hidden, final sculpted topology valid
  updateSculptDemoRig(obj, 16.5);
  assert.equal(rig.stylusGroup.visible, false);
  assert.ok(sssUniforms.uKxSssStrength.value > 0.5, `Expected SSS skin active at t=16.5, got ${sssUniforms.uKxSssStrength.value}`);
  const finalReport = validateAndRepairMeshTopology(clayMesh.geometry, { autoRepair: false });
  assert.equal(finalReport.valid, true, `Expected valid final sculpted geometry: ${JSON.stringify(finalReport.issues)}`);

  setSculptDemoHelpersVisible(obj, false);
  assert.equal(rig.stylusGroup.visible, false);
});
