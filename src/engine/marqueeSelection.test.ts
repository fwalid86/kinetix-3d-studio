import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdaptiveEditHandleSizes,
  isProjectedBoxInMarquee,
  mergeMultiSelectIds,
  normalizeMarqueeRect,
  screenRectToNdcBounds,
  segmentIntersectsRect2D,
} from './marqueeSelection';

test('normalizeMarqueeRect handles any drag direction', () => {
  const r = normalizeMarqueeRect(320, 240, 120, 80);
  assert.deepEqual(r, {
    left: 120,
    top: 80,
    right: 320,
    bottom: 240,
    width: 200,
    height: 160,
  });
});

test('screenRectToNdcBounds converts CSS pixels to WebGL NDC coordinates', () => {
  const rect = normalizeMarqueeRect(250, 100, 750, 300);
  const ndc = screenRectToNdcBounds(rect, {
    left: 0,
    top: 0,
    width: 1000,
    height: 400,
  });
  assert.ok(Math.abs(ndc.minX - -0.5) < 1e-6);
  assert.ok(Math.abs(ndc.maxX - 0.5) < 1e-6);
  assert.ok(Math.abs(ndc.minY - -0.5) < 1e-6);
  assert.ok(Math.abs(ndc.maxY - 0.5) < 1e-6);
});

test('segmentIntersectsRect2D catches edges crossing marquee even with endpoints outside', () => {
  const bounds = { minX: -0.2, maxX: 0.2, minY: -0.2, maxY: 0.2 };
  assert.equal(segmentIntersectsRect2D(-0.8, -0.8, 0.8, 0.8, bounds), true);
  assert.equal(segmentIntersectsRect2D(-0.8, 0.5, 0.8, 0.5, bounds), false);
  assert.equal(segmentIntersectsRect2D(-0.1, 0, 0.1, 0, bounds), true);
});

test('isProjectedBoxInMarquee selects normal props and ignores huge background floor unless centered', () => {
  const marquee = { minX: 0.1, maxX: 0.5, minY: 0.1, maxY: 0.5 };

  // Normal prop centered inside marquee
  assert.equal(
    isProjectedBoxInMarquee(
      [
        { x: 0.2, y: 0.2, z: 0.3 },
        { x: 0.4, y: 0.4, z: 0.3 },
      ],
      { x: 0.3, y: 0.3, z: 0.3 },
      marquee
    ),
    true
  );

  // Huge ground slab covering whole screen whose center is far below marquee
  assert.equal(
    isProjectedBoxInMarquee(
      [
        { x: -1.4, y: -1.2, z: 0.5 },
        { x: 1.4, y: -1.2, z: 0.5 },
        { x: 1.4, y: 1.1, z: 0.5 },
        { x: -1.4, y: 1.1, z: 0.5 },
      ],
      { x: 0, y: -0.5, z: 0.5 },
      marquee
    ),
    false
  );
});

test('mergeMultiSelectIds handles replace, add, and subtract modes cleanly', () => {
  assert.deepEqual(mergeMultiSelectIds(['a', 'b'], ['b', 'c'], 'replace'), ['b', 'c']);
  assert.deepEqual(mergeMultiSelectIds(['a', 'b'], ['b', 'c'], 'add'), ['a', 'b', 'c']);
  assert.deepEqual(mergeMultiSelectIds(['a', 'b', 'c'], ['b'], 'subtract'), ['a', 'c']);
});

test('computeAdaptiveEditHandleSizes keeps wireframe handles slim and clamped', () => {
  const cubeProfile = computeAdaptiveEditHandleSizes(1.2);
  const tinyProfile = computeAdaptiveEditHandleSizes(0.1);
  const hugeProfile = computeAdaptiveEditHandleSizes(50);

  assert.ok(cubeProfile.vertexRadius < 0.016);
  assert.ok(cubeProfile.selectedEdgeRadius <= 0.005);
  assert.ok(cubeProfile.edgeHitRadius > cubeProfile.selectedEdgeRadius);
  assert.equal(tinyProfile.vertexRadius, 0.006);
  assert.equal(hugeProfile.vertexRadius, 0.015);
  assert.ok(cubeProfile.cageOpacityEdge < 0.2);
});
