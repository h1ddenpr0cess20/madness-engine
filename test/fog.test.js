import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { Renderer } from '../src/gfx/renderer.js';
import { FRAME, WebGPUBackend } from '../src/gfx/webgpu.js';
import fogWGSL from '../src/gfx/shaders/wgsl/chunks/fog.wgsl.js';
import fogGLSL from '../src/gfx/shaders/glsl/chunks/fog.glsl.js';
import standardWGSL from '../src/gfx/shaders/wgsl/standard.wgsl.js';
import frameWGSL from '../src/gfx/shaders/wgsl/chunks/frame.wgsl.js';
import standardFrag from '../src/gfx/shaders/glsl/standard.frag.glsl.js';

test('a scene has no fog until it is given one, and a fog is a color and a density', () => {
  const scene = new GFX.Scene();
  assert.equal(scene.fog, null);
  const fog = new GFX.FogExp2('#c8d6e8', 0.05);
  assert.equal(fog.density, 0.05);
  assert.equal(fog.color.getHexString(), 'c8d6e8');
  assert.ok(fog.isFogExp2);
  assert.equal(new GFX.FogExp2().density, 0.02);
});

test('the renderer hands the fog to the backends with the rest of the frame, and nothing when there is none', () => {
  const scene = new GFX.Scene();
  const camera = new GFX.PerspectiveCamera(60, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const context = { scene, camera, env: null, shadow: null, lighting: { ambient: [0, 0, 0], directional: [], point: [], hemi: [], numDirShadows: 0 } };
  assert.equal(Renderer.prototype._frame_.call({}, context, 'srgb', null).fog, null);
  scene.fog = new GFX.FogExp2('#ff8000', 0.07);
  const frame = Renderer.prototype._frame_.call({}, context, 'srgb', null);
  assert.ok(Math.abs(frame.fog.density - 0.07) < 1e-9);
  // (As every color is held here: in linear light.)
  assert.deepEqual(frame.fog.color, [scene.fog.color.r, scene.fog.color.g, scene.fog.color.b]);
  assert.ok(frame.fog.color[0] > frame.fog.color[1] && frame.fog.color[2] === 0);
});

/** How many floats the frame struct takes, by WGSL's rules for what lies where. */
function frameFloats(source) {
  const COUNT = { MAX_DIR_LIGHTS: 8, MAX_POINT_LIGHTS: 32, MAX_HEMI_LIGHTS: 4, 4: 4 }, SIZE = { f32: [1, 1], vec2f: [2, 2], vec3f: [3, 4], vec4f: [4, 4], mat4x4f: [16, 4] };
  let at = 0;
  for (const [, type] of source.replace(/\/\/.*/g, '').matchAll(/\w+: (\w+(?:<\w+, \w+>)?),/g)) {
    const array = /^array<(\w+), (\w+)>$/.exec(type), [size, align] = array ? [SIZE[array[1]][0] * COUNT[array[2]], 4] : SIZE[type];
    at = Math.ceil(at / align) * align + size;
  }
  return Math.ceil(at / 4) * 4;
}

test('WebGPU packs the fog after the lights, in the room the frame struct gives it', () => {
  const camera = new GFX.PerspectiveCamera(60, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const frame = { camera: { viewMatrix: camera.matrixWorldInverse.elements, projectionMatrix: camera.projectionMatrix.elements, position: [0, 0, 0] }, ambient: [0, 0, 0], directional: [], point: [], hemi: [], shadow: null, transmission: null, fog: { color: [0.25, 0.5, 0.75], density: 0.04, base: 2, falloff: 0.3 } };
  const f = WebGPUBackend.prototype._packFrame.call({}, frame, false, 100);
  assert.equal(f.length, FRAME.floats);
  assert.deepEqual([...f.slice(FRAME.fogShape, FRAME.fogShape + 2)].map((v) => +v.toFixed(3)), [2, 0.3], 'and how low it lies');
  assert.deepEqual([...f.slice(FRAME.fog, FRAME.fog + 4)].map((v) => +v.toFixed(3)), [0.25, 0.5, 0.75, 0.04]);
  assert.match(frameWGSL, /fogColor: vec3f,\s+fogDensity: f32,\s+(\/\/[^\n]*\s+)?transmissionBounds: vec4f,/, 'and the transmission\'s bounds after them');
  assert.equal(frameFloats(frameWGSL), f.length, 'the struct is as long as what is packed');
  const without = WebGPUBackend.prototype._packFrame.call({}, { ...frame, fog: null }, false, 100);
  assert.equal(without[FRAME.fog + 3], 0, 'no fog is a density of nothing');
});

test('lit materials fade into the fog in both shading languages', () => {
  assert.match(standardWGSL, /mix\(outgoingLight, u_frame\.fogColor, fogAmount\(-in\.viewPosition\)\)/);
  assert.match(fogWGSL, /much = u_frame\.fogDensity \* length\(p\);/);
  assert.match(standardFrag, /mix\( outgoingLight, fogColor, fogAmount\( - vViewPosition \) \)/);
  assert.match(fogGLSL, /uniform float fogDensity;/);
  assert.match(fogGLSL, /far = length\( p \), much = fogDensity \* far;/);
  for (const chunk of [fogWGSL, fogGLSL]) assert.match(chunk, /return 1\.0 - exp\( ?- ?much ?\);/, 'as thick at any height as ever, but for a falloff');
});
