import assert from 'node:assert/strict';
import test from 'node:test';
import * as GFX from '../src/gfx/index.js';
import { MIST_FLOATS, MIST_GLSL, mistWGSL, packMist, settleWGSL } from '../src/gfx/mist.js';
import { pictureOf, tintOf } from '../src/gfx/picture.js';
import { LAMP_SHADOWS, Renderer } from '../src/gfx/renderer.js';
import { SHUTTER_GLSL, shutterWGSL } from '../src/gfx/shutter.js';
import { programSources } from '../src/gfx/shaders/glsl.js';
import { MAX_POINT_LIGHTS, depthWGSL, moduleSource } from '../src/gfx/shaders/wgsl.js';
import { FRAME, WebGPUBackend } from '../src/gfx/webgpu.js';
import { createRain, createSpray, lampsOf, lightOn, puffTexels } from '../src/rain.js';
import { overcastAt } from '../src/textures/skies/overcast.js';

const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what ?? ''} ${a} is about ${b}`);
const eye = () => { const c = new GFX.PerspectiveCamera(50, 1.6, 0.1, 500); c.position.set(0, 2, 10); c.lookAt(0, 1, 0); c.updateProjectionMatrix(); c.updateMatrixWorld(); return c; };

function recorder() {
  const log = [], put = (name) => (...a) => { log.push([name, ...a]); return { name }; };
  const backend = { maxLamps: 32, setSize() {}, beginFrame() {}, endFrame() {}, syncGeometry() {}, syncAttribute() {}, keepFrame() {}, beginPass: put('pass'), beginShadowPass: put('shadow'), beginDepthPass: put('depth'), shadowTile: put('tile'), drawDepth: put('drawDepth'), draw: put('draw'), endPass: put('end'), occlude: put('occlude'), beginMirrors: put('mirrors') };
  const renderer = new Renderer(backend, { width: 800, height: 500, style: {} }), scene = new GFX.Scene();
  const box = (material = {}) => { const m = new GFX.Mesh(new GFX.BoxGeometry(1, 1, 1), new GFX.MeshStandardMaterial(material)); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const spot = (x, power = 50) => { const l = new GFX.SpotLight('#ffffff', power, 20, 0.6, 0.4, 2); l.position.set(x, 5, 0); l.castShadow = true; scene.add(l, l.target); return l; };
  return { renderer, scene, log, box, spot, all: (name) => log.filter(([n]) => n === name) };
}

test('a picture without the new parts asks nothing new of a backend', () => {
  const { renderer, scene, all, box } = recorder(); box(); scene.fog = new GFX.FogExp2('#445566', 0.02);
  renderer.picture = { occlusion: false }; renderer.render(scene, eye());
  assert.deepEqual([all('depth').length, all('mirrors').length, all('shadow').length], [0, 0, 0]);
  const { key, params } = all('draw')[0][1];
  for (const k of ['wet', 'mirror', 'lampShadows']) assert.ok(!(k in key), k);
  assert.ok(!('wet' in params)); assert.equal(all('pass')[0][1].picture.mist, undefined);
});

test('the grade, the shutter and the lens are kept within reason', () => {
  const p = pictureOf({ motion: 7, fringe: -2, sharpen: 0.4, shadows: '#4060ff', reflections: { distance: 1e9 } });
  assert.deepEqual([p.motion, p.fringe, p.sharpen], [1, 0, 0.4]);
  assert.equal(p.reflections.distance, 1e4); assert.equal(pictureOf({ reflections: false }).reflections, null);
  assert.deepEqual(p.highlights, [1, 1, 1]); assert.ok(p.shadows[2] > p.shadows[0]);
  const [r, g, b] = tintOf('#c8a070'); near(0.2126 * r + 0.7152 * g + 0.0722 * b, 1, 1e-6, 'a tint is as light as it was');
});

test('what reflects is drawn last of what is solid, over a copy of the rest, and only where there is a picture', () => {
  const { renderer, scene, log, box, all } = recorder(); box({ reflects: true, name: 'floor' }); box({ name: 'wall' });
  renderer.render(scene, eye()); assert.equal(all('mirrors').length, 0);
  log.length = 0; renderer.picture = {}; renderer.render(scene, eye());
  const main = log.slice(log.findIndex(([n]) => n === 'pass')).filter(([n]) => n === 'draw' || n === 'mirrors').map(([n, c]) => (n === 'draw' ? c.material.name : n));
  assert.deepEqual(main.slice(-3), ['wall', 'mirrors', 'floor']);
  assert.deepEqual(all('draw').map(([, c]) => Boolean(c.key.mirror)), [false, true]);
  log.length = 0; renderer.picture = { reflections: false }; renderer.render(scene, eye()); assert.equal(all('mirrors').length, 0);
});

test('spots that cast shadows share one map, a quarter each, the ones that matter most first', () => {
  const { renderer, scene, all, box, spot } = recorder(); renderer.shadowMap.enabled = true; box();
  const far = spot(400); for (let i = 0; i < LAMP_SHADOWS; i++) spot(i - 2);
  renderer.render(scene, eye());
  assert.equal(all('shadow').length, 1); assert.equal(all('shadow')[0][3], 'lamps'); assert.equal(all('tile').length, LAMP_SHADOWS);
  const { frame } = all('pass')[0][1], shades = frame.point.filter((p) => p.shade).map((p) => p.shade[0]).sort();
  assert.deepEqual(shades, [0, 1, 2, 3]); assert.equal(frame.point.find((p) => Math.abs(p.position[0]) > 300).shade, undefined);
  assert.equal(all('draw')[0][1].key.lampShadows, true); far.castShadow = false;
  // What the lamp shines at is in the middle of its own quarter, nearer than the far side of its reach.
  const cam = eye(), m = new GFX.Matrix4().fromArray([...frame.lampShadow.matrices.slice(0, 16)]), lamp = frame.point.find((p) => p.shade?.[0] === 0);
  const world = new GFX.Vector3(...lamp.position).applyMatrix4(cam.matrixWorld), v = new GFX.Vector3(world.x * 0.5, 2.5, 0).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(m);
  near(v.x, 0.25, 1e-3); near(v.y, 0.25, 1e-3); assert.ok(v.z > 0 && v.z < 1);
});

test('the shutter knows where each thing was in the picture before, and forgets when it stops being asked', () => {
  const { renderer, scene, log, all, box } = recorder(), m = box(), cam = eye(); renderer.picture = { motion: 0.5, occlusion: false };
  const shoot = () => { log.length = 0; renderer.render(scene, cam); return all('drawDepth')[0][1].moved; };
  assert.equal(shoot() && all('depth')[0][1].moves, true); let a = shoot(); assert.deepEqual([...a.now], [...a.before]);
  m.position.x = 1; a = shoot(); assert.notDeepEqual([...a.now], [...a.before]); a = shoot(); assert.deepEqual([...a.now], [...a.before]);
  renderer.picture = {}; renderer.render(scene, cam); m.position.x = 5; renderer.picture = { motion: 0.5 }; a = shoot(); assert.deepEqual([...a.now], [...a.before], 'no streak from long ago');
  assert.equal(all('pass')[0][1].picture.moved.sky.length, 16);
});

test('mist takes the light where it is told to, and its row of numbers fits the shaders', () => {
  const { renderer, scene, all, box, spot } = recorder(); box(); spot(0); renderer.shadowMap.enabled = true; renderer.clock = 2;
  scene.fog = Object.assign(new GFX.FogExp2('#101418', 0.03), { lit: 0.8 }); renderer.picture = {}; renderer.render(scene, eye());
  const { picture: { mist }, frame } = all('pass')[0][1], row = packMist(mist, frame.camera.projectionMatrix, [800, 500]);
  assert.equal(row.length, MIST_FLOATS); assert.ok(row.every(Number.isFinite)); near(row[24], 0.03, 1e-6); near(row[27], 0.8, 1e-6); assert.equal(row[35], 1);
  assert.deepEqual(mist.drift, [1, 0, 0.4]);
  assert.match(MIST_GLSL.mist, new RegExp(`m\\[ ${MIST_FLOATS / 4} \\]`)); assert.match(mistWGSL(''), new RegExp(`array<vec4f, ${MIST_FLOATS / 4}>`));
  const wgsl = mistWGSL('') + settleWGSL('') + shutterWGSL('');
  for (const name of Object.keys({ ...MIST_GLSL, ...SHUTTER_GLSL })) assert.match(wgsl, new RegExp(`fn ${name}\\(`));
});

test('wet, mirroring and lamp-shadowed materials have it in both languages, and dry ones have none of it', () => {
  const key = { kind: 'standard', output: 'linear', numDir: 1, numPoint: 3, numHemi: 1, numSpots: 2, numDirShadows: 0, alphaTest: 0 }, all = { ...key, wet: true, mirror: true, lampShadows: true };
  for (const [said, words] of [[programSources(all)[1], [/#define USE_WATER/, /#define USE_MIRROR/, /#define USE_LAMP_SHADOWS/]], [moduleSource(all), [/fn waterRings/, /fn mirrored/, /fn lampShadow/]]]) for (const w of words) assert.match(said, w);
  assert.doesNotMatch(programSources(key)[1], /#define USE_(WATER|MIRROR|LAMP_SHADOWS)/); assert.doesNotMatch(moduleSource(key), /mirrored\(|waterRings\(|lampShadow\(/);
  assert.match(depthWGSL(true, true, true), /beforeMatrix/); assert.doesNotMatch(depthWGSL(true, true), /beforeMatrix/);
});

test('WebGPU has room for every lamp, and says which shadow is whose', () => {
  assert.equal(MAX_POINT_LIGHTS, 32);
  const camera = eye(), lamp = (i) => ({ position: [i, 0, 0], color: [1, 1, 1], distance: 5, decay: 2, cone: [0, 1, 0, 0.5, 0.7], ...(i === 3 ? { shade: [2, 0.9, 0.01, 0.3] } : {}) });
  const f = WebGPUBackend.prototype._packFrame.call({}, { camera: { viewMatrix: camera.matrixWorldInverse.elements, projectionMatrix: camera.projectionMatrix.elements, position: [0, 0, 0] }, ambient: [0, 0, 0], directional: [], point: Array.from({ length: 32 }, (_, i) => lamp(i)), hemi: [], shadow: null, transmission: null, fog: null, lampShadow: { matrices: new Float32Array(64), size: 2048, radius: 2 }, time: 4, mirror: null }, false, 100);
  assert.equal(f[FRAME.pointPosition + 31 * 4], 31); assert.equal(f[FRAME.whole + 3 * 4 + 1], 3); assert.equal(f[FRAME.whole + 4 * 4 + 1], 0); near(f[FRAME.lampNear + 2], 0.3, 1e-6);
  assert.deepEqual([...f.slice(FRAME.lampShape, FRAME.lampShape + 3)], [2048, 2, 4]);
});

// ---------------------------------------------------------------- rain

test('a drop is bright in a beam, brightest toward the lamp, and dark out of it', () => {
  const scene = new GFX.Scene(), l = new GFX.SpotLight('#ffffff', 100, 20, 0.5, 0.3, 2); l.position.set(0, 5, 0); scene.add(l, l.target); scene.updateMatrixWorld();
  const lamps = lampsOf(scene), at = (x, y, z, e) => lightOn(lamps, x, y, z, ...e, [0, 0, 0])[0];
  assert.equal(lamps.length, 1); assert.equal(at(4, 4, 0, [0, 0, 9]), 0);
  assert.ok(at(0, 2, 0, [0, -5, 0.1]) > at(0, 2, 0, [0, 9, 0.1]) * 5, 'most of it goes on the way it was going');
  l.visible = false; assert.equal(lampsOf(scene).length, 0);
});

test('rain falls round the camera wherever it goes, not through the ground, nor under a roof', () => {
  const scene = new GFX.Scene(), cam = eye(); cam.position.set(300, 1.7, -80); cam.updateMatrixWorld();
  const rain = createRain(GFX, scene, { drops: 400, splashes: 40, ground: 0, under: (x) => x > 300 }), g = rain.mesh.geometry;
  for (let i = 0; i < 40; i++) rain.update(1 / 60, cam);
  const p = g.attributes.position.array, used = g.drawRange.count / 6; assert.ok(used > 100 && used <= 400 + 120);
  for (let i = 0; i < used * 4; i++) { assert.ok(p[i * 3] < 300.6 && p[i * 3] > 270 && p[i * 3 + 1] > -0.05, `${p.slice(i * 3, i * 3 + 3)}`); }
  assert.ok(g.attributes.color.array.every(Number.isFinite));
  rain.amount = 0; for (let i = 0; i < 40; i++) rain.update(1 / 60, cam); assert.equal(g.drawRange.count, 0);
  rain.dispose(); assert.equal(scene.children.length, 0);
});

test('spray spreads, thins and is gone', () => {
  const scene = new GFX.Scene(), cam = eye(), spray = createSpray(GFX, scene, { most: 10 }), g = spray.mesh.geometry;
  spray.emit({ at: [0, 0, 0], count: 30, life: 0.5 }); spray.update(0.05, cam); assert.equal(g.drawRange.count, 60, 'no more than there is room for');
  spray.update(0.3, cam); assert.ok(g.attributes.color.array[3] < 0.35); for (let i = 0; i < 10; i++) spray.update(0.1, cam); assert.equal(g.drawRange.count, 0);
  const t = puffTexels(32); assert.equal(t[3], 0); assert.ok(t[(16 * 32 + 16) * 4 + 3] > 90);
});

test('the overcast sky glows along the horizon toward town, and closes up where the map does', () => {
  const flat = { cloud: () => 0.5, haze: () => 0.5 }, sum = (c) => c[0] + c[1] + c[2];
  assert.ok(sum(overcastAt(flat, 0.5, 0.49)) > sum(overcastAt(flat, 0, 0.49)) && sum(overcastAt(flat, 0, 0.49)) > sum(overcastAt(flat, 0.5, 0.1)));
  assert.deepEqual(overcastAt(flat, 0, 0.3).map(Math.round), overcastAt(flat, 1, 0.3).map(Math.round));
});
