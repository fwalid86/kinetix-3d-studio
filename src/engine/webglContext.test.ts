import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWebGLRendererWithFallback,
  isSoftwareWebGLRendererString,
  isWebGLContextLost,
  probeWebGLCapabilities,
} from './webglContext';

test('isSoftwareWebGLRendererString detects software renderers and allows hardware GPUs', () => {
  assert.equal(
    isSoftwareWebGLRendererString('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'),
    true
  );
  assert.equal(isSoftwareWebGLRendererString('llvmpipe (LLVM 15.0.7, 256 bits)'), true);
  assert.equal(isSoftwareWebGLRendererString('Microsoft Basic Render Driver'), true);
  assert.equal(isSoftwareWebGLRendererString('ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Max, Unspecified Version)'), false);
  assert.equal(isSoftwareWebGLRendererString('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0, D3D11)'), false);
});

test('probeWebGLCapabilities reports unavailable cleanly when webgl2 context returns null', () => {
  const fakeDoc = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => null,
    }),
  } as unknown as Document;

  const caps = probeWebGLCapabilities(fakeDoc);
  assert.equal(caps.available, false);
  assert.equal(caps.isSoftwareGl, true);
  assert.match(caps.reason ?? '', /WebGL2 context/i);
});

test('createWebGLRendererWithFallback succeeds immediately on primary config', () => {
  let calls = 0;
  const res = createWebGLRendererWithFallback((opts) => {
    calls++;
    assert.equal(opts.antialias, true);
    assert.equal(opts.powerPreference, 'high-performance');
    assert.equal(opts.preserveDrawingBuffer, true);
    return { id: 'primary' };
  }, false);

  assert.equal(calls, 1);
  assert.deepEqual(res, {
    renderer: { id: 'primary' },
    usedFallback: false,
    errorMessage: null,
  });
});

test('createWebGLRendererWithFallback falls back when primary context creation fails', () => {
  const seenOpts: Array<{ antialias?: boolean; powerPreference?: string; preserveDrawingBuffer?: boolean }> = [];
  const res = createWebGLRendererWithFallback((opts) => {
    seenOpts.push(opts);
    if (seenOpts.length < 3) {
      throw new Error('THREE.WebGLRenderer: Error creating WebGL context.');
    }
    return { id: 'low-power-fallback' };
  }, false);

  assert.equal(seenOpts.length, 3);
  assert.equal(seenOpts[1].antialias, false);
  assert.equal(seenOpts[2].powerPreference, 'low-power');
  assert.equal(seenOpts[2].preserveDrawingBuffer, false);
  assert.deepEqual(res, {
    renderer: { id: 'low-power-fallback' },
    usedFallback: true,
    errorMessage: null,
  });
});

test('createWebGLRendererWithFallback returns null cleanly without throwing when WebGL is blocked', () => {
  const res = createWebGLRendererWithFallback(() => {
    throw new Error(
      'THREE.WebGLRenderer: A WebGL context could not be created. Reason: Web page caused context loss and was blocked'
    );
  }, true);

  assert.equal(res.renderer, null);
  assert.equal(res.usedFallback, true);
  assert.match(res.errorMessage ?? '', /context loss and was blocked/i);
});

test('isWebGLContextLost safely inspects missing or lost contexts', () => {
  assert.equal(isWebGLContextLost(null), true);
  assert.equal(isWebGLContextLost(undefined), true);
  assert.equal(isWebGLContextLost({ isContextLost: () => true }), true);
  assert.equal(isWebGLContextLost({ isContextLost: () => false }), false);
});
