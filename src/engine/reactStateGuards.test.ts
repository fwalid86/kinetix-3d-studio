import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areFrameDimsEqual,
  areNumberSetsEqual,
  areUvCoordsClose,
  areWebglCapsEqual,
  isVec3Close,
} from './reactStateGuards';

test('areNumberSetsEqual compares set contents regardless of insertion order', () => {
  const s1 = new Set([1, 2, 3]);
  const s2 = new Set([3, 1, 2]);
  const s3 = new Set([1, 2, 4]);
  const s4 = new Set([1, 2]);

  assert.equal(areNumberSetsEqual(s1, s1), true);
  assert.equal(areNumberSetsEqual(s1, s2), true);
  assert.equal(areNumberSetsEqual(s1, s3), false);
  assert.equal(areNumberSetsEqual(s1, s4), false);
  assert.equal(areNumberSetsEqual(new Set(), new Set()), true);
});

test('areFrameDimsEqual checks exact width and height equality', () => {
  assert.equal(areFrameDimsEqual({ w: 960, h: 600 }, { w: 960, h: 600 }), true);
  assert.equal(areFrameDimsEqual({ w: 960, h: 600 }, { w: 961, h: 600 }), false);
  assert.equal(areFrameDimsEqual({ w: 960, h: 600 }, { w: 960, h: 601 }), false);
});

test('areWebglCapsEqual compares software GL flag and anisotropy limit', () => {
  assert.equal(
    areWebglCapsEqual({ isSoftwareGl: true, maxAniso: 4 }, { isSoftwareGl: true, maxAniso: 4 }),
    true
  );
  assert.equal(
    areWebglCapsEqual({ isSoftwareGl: true, maxAniso: 4 }, { isSoftwareGl: false, maxAniso: 4 }),
    false
  );
  assert.equal(
    areWebglCapsEqual({ isSoftwareGl: true, maxAniso: 4 }, { isSoftwareGl: true, maxAniso: 8 }),
    false
  );
});

test('isVec3Close enforces squared distance tolerance', () => {
  assert.equal(isVec3Close([0, 0.9, 0], [0, 0.9001, 0]), true);
  assert.equal(isVec3Close([0, 0.9, 0], [0.02, 0.9, 0]), false);
  assert.equal(isVec3Close([1, 2, 3], [1, 2, 3], 0), true);
});

test('areUvCoordsClose handles null and floating-point jitter', () => {
  assert.equal(areUvCoordsClose(null, null), true);
  assert.equal(areUvCoordsClose({ u: 0.5, v: 0.5 }, null), false);
  assert.equal(areUvCoordsClose({ u: 0.5, v: 0.5 }, { u: 0.5001, v: 0.4999 }), true);
  assert.equal(areUvCoordsClose({ u: 0.5, v: 0.5 }, { u: 0.51, v: 0.5 }), false);
});
