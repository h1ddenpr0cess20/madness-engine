import assert from 'node:assert/strict';
import test from 'node:test';
import * as GFX from '../src/gfx/index.js';
import { depthTerms, LENS_DEFAULTS, LENS_GLSL, LENS_WGSL, lensLevels, lensOf, TAPS } from '../src/gfx/lens.js';
import { Renderer } from '../src/gfx/renderer.js';

test('a lens that comes to nothing is none, and what is asked for is kept within reason', () => {
  assert.equal(lensOf(null), null);
  assert.equal(lensOf({}), null);
  assert.equal(lensOf({ bloom: 0, focus: null }), null);
  assert.equal(lensOf({ focus: 3, blur: 0 }), null);
  assert.equal(lensOf({ focus: 3 }, { orthographic: true }), null);
  const lens = lensOf({ bloom: 99, spread: 40, focus: 3, blur: NaN });
  assert.deepEqual([lens.bloom, lens.spread, lens.focus, lens.blur], [4, 7, 3, LENS_DEFAULTS.blur]);
});

test('the spill is halved as often as asked, and never to nothing', () => {
  assert.deepEqual(lensLevels(1920, 1080, 3), [[960, 540], [480, 270], [240, 135]]);
  assert.deepEqual(lensLevels(9, 9, 7), [[4, 4], [2, 2]]);
  assert.deepEqual(lensLevels(1, 1, 5), []);
});

test('a depth turns back into the distance it came from', () => {
  const camera = new GFX.PerspectiveCamera(40, 1.6, 0.3, 700);
  camera.updateProjectionMatrix();
  const p = camera.projectionMatrix.elements, [a, b] = depthTerms(p);
  for (const d of [0.4, 2, 30, 600]) { const depth = ((p[10] * -d + p[14]) / d + 1) / 2; assert.ok(Math.abs(b / (2 * depth - 1 + a) - d) < d * 1e-3, `${d}`); }
});

test('the renderer hands a lens to the canvas pass, and takes captures without', () => {
  const passes = [], backend = { setSize() {}, beginFrame() {}, endFrame() {}, beginPass: (p) => passes.push(p), endPass() {}, draw() {}, keepFrame() {} };
  const renderer = new Renderer(backend, { width: 100, height: 100, style: {} }), scene = new GFX.Scene(), camera = new GFX.PerspectiveCamera();
  renderer.render(scene, camera);
  assert.ok(!('lens' in passes.at(-1)));
  renderer.lens = { bloom: 0.5 };
  renderer.render(scene, camera);
  assert.equal(passes.at(-1).lens.bloom, 0.5);
  renderer.capture(scene, camera, new GFX.FrameTexture());
  assert.ok(!('lens' in passes.at(-1)));
});

test('both sets of shaders look round a point as often', () => {
  assert.ok(LENS_GLSL.finish.includes(`i <= ${TAPS}`) && LENS_WGSL.includes(`i <= ${TAPS}`));
});
