import assert from 'node:assert/strict';
import test from 'node:test';
import { fitCascades, splitsOf } from '../src/gfx/cascades.js';
import { directionAt, half, hdrTexture, parseHDR, splitSun } from '../src/gfx/hdr.js';
import * as GFX from '../src/gfx/index.js';
import { CURVES, pictureOf, TONES, whiteOf } from '../src/gfx/picture.js';
import { PICTURE_GLSL, PICTURE_WGSL, depthWGSL } from '../src/gfx/picture-shaders.js';
import { Renderer } from '../src/gfx/renderer.js';
import { paintAtmosphere, sunlight } from '../src/gfx/atmosphere.js';

const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what ?? ''} ${a} is about ${b}`);

test('no picture is none, and one is made whole and kept within reason', () => {
  assert.equal(pictureOf(null), null);
  const p = pictureOf({ exposure: -4, bloom: 9, spread: 40, tone: 'sepia', contrast: NaN, occlusion: { radius: 2 } });
  assert.deepEqual([p.exposure, p.bloom, p.spread, p.tone, p.contrast, p.focus], [0, 1, 8, 'agx', 1, null]);
  assert.deepEqual(p.occlusion, { radius: 2, strength: 1.2 });
  assert.equal(pictureOf({ occlusion: false }).occlusion, null);
  const flat = pictureOf({ focus: 3 }, { orthographic: true });
  assert.deepEqual([flat.focus, flat.occlusion], [null, null]);
});

test('every curve keeps a gray gray, never gets darker as the light gets brighter, and stays on the screen', () => {
  for (const tone of TONES) {
    let last = -1;
    for (let stops = -8; stops <= 8; stops += 0.25) {
      const c = CURVES[tone](Array(3).fill(0.18 * 2 ** stops));
      near(c[0], c[2], 0.004, tone);
      assert.ok(c[1] >= last - 1e-6 && c[1] <= 1.0001 && c[1] >= -1e-6, `${tone} at ${stops} stops: ${last} to ${c[1]}`);
      last = c[1];
    }
  }
  // A light far past white goes toward white, where cut off it would go to yellow.
  const hot = [8, 2.5, 0.5];
  assert.deepEqual(CURVES.none(hot), [1, 1, 0.5]);
  assert.ok(CURVES.agx(hot)[2] > CURVES.agx(hot.map((v) => v / 16))[2] * 3);
});

test('a warmer balance is no brighter', () => {
  for (const [t, g] of [[1, 0], [-1, 0], [0, 1], [0.5, -1]]) { const w = whiteOf(t, g); near(0.2126 * w[0] + 0.7152 * w[1] + 0.0722 * w[2], 1, 1e-9); }
  assert.ok(whiteOf(1, 0)[0] > whiteOf(1, 0)[2]);
});

test('both languages do the same passes', () => {
  const wgsl = PICTURE_WGSL + depthWGSL(true) + depthWGSL(false);
  for (const name of Object.keys(PICTURE_GLSL)) assert.match(wgsl, new RegExp(`fn ${name}\\(`));
});

// ---------------------------------------------------------------- cascades

const camera = (x = 0, y = 2, z = 10) => { const c = new GFX.PerspectiveCamera(50, 1.6, 0.1, 500); c.position.set(x, y, z); c.lookAt(x, 1, z - 10); c.updateProjectionMatrix(); c.updateMatrixWorld(); return c; };
const SUN = new GFX.Vector3(0.4, 0.8, 0.3).normalize();

test('the slices end where the shadows do, each farther than the last', () => {
  const s = splitsOf(0.2, 100, 4);
  near(s[3], 100, 1e-9); assert.ok(s.every((v, i) => v > (s[i - 1] ?? 0.2)));
});

test('what the camera sees in a slice lands in its own tile of the map', () => {
  const eye = camera(), slices = fitCascades(eye, SUN, { cascades: 4, distance: 90, size: 512 }), inverse = new GFX.Matrix4().copy(eye.projectionMatrix).invert();
  assert.equal(slices.length, 4);
  slices.forEach((slice, i) => {
    const from = i ? slices[i - 1].split : eye.near;
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const d of [from, (from + slice.split) / 2, slice.split]) {
      const ray = new GFX.Vector3(x, y, 1).applyMatrix4(inverse); ray.multiplyScalar(-d / ray.z);
      const at = ray.applyMatrix4(slice.matrix), u = at.x * 1024 - slice.tile[0], v = at.y * 1024 - slice.tile[1];
      assert.ok(u >= 1 && u <= 511 && v >= 1 && v <= 511 && at.z >= 0 && at.z <= 1, `slice ${i} at ${d}: ${u}, ${v}, ${at.z}`);
    }
  });
});

test('a shadow does not swim: a camera that moves moves the map by whole texels, and one that turns leaves its scale be', () => {
  const at = (cam) => { const [s] = fitCascades(cam, SUN, { cascades: 2, distance: 60, size: 512 }), p = new GFX.Vector3(1, 0, 2).applyMatrix4(new GFX.Matrix4().multiplyMatrices(s.projection, s.view)); return [p.x * 256, p.y * 256, s.texel]; };
  const [x, y, texel] = at(camera());
  for (const step of [0.013, 0.31, 2.7]) { const [a, b, t] = at(camera(step, 2, 10 + step * 2)); assert.equal(t, texel); near(a - x, Math.round(a - x), 1e-3); near(b - y, Math.round(b - y), 1e-3); }
  const turned = camera(); turned.lookAt(9, 0, 9); turned.updateMatrixWorld(); near(at(turned)[2], texel, 1e-9);
});

// ---------------------------------------------------------------- the renderer

function recorder(more = {}) {
  const log = [], put = (name) => (...a) => { log.push([name, ...a]); return { name }; };
  const backend = { setSize() {}, beginFrame() {}, endFrame() {}, syncGeometry() {}, syncAttribute() {}, keepFrame() {}, beginPass: put('pass'), beginShadowPass: put('shadow'), beginDepthPass: put('depth'), shadowTile: put('tile'), drawDepth: put('drawDepth'), draw: put('draw'), endPass: put('end'), occlude: put('occlude'), beginMirrors: put('mirrors'), ...more };
  const renderer = new Renderer(backend, { width: 800, height: 500, style: {} });
  const scene = new GFX.Scene(), mesh = new GFX.Mesh(new GFX.BoxGeometry(1, 1, 1), new GFX.MeshStandardMaterial());
  mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  return { renderer, scene, log, all: (name) => log.filter(([n]) => n === name) };
}

test('a picture has the scene drawn in linear light, its depths first, and a capture is taken without one', () => {
  const { renderer, scene, all, log } = recorder();
  renderer.render(scene, camera());
  assert.equal(all('depth').length, 0); assert.ok(!('picture' in all('pass')[0][1]));
  assert.equal(all('draw')[0][1].key.output, 'srgb'); assert.ok(!('occluded' in all('draw')[0][1].key));
  log.length = 0; renderer.picture = { bloom: 0.2 }; renderer.lens = { bloom: 1 }; renderer.render(scene, camera());
  const [, pass] = all('pass')[0], [, draw] = all('draw')[0];
  assert.deepEqual(log.slice(0, 4).map(([n]) => n), ['depth', 'drawDepth', 'end', 'occlude']);
  assert.equal(pass.picture.bloom, 0.2); assert.ok(!('lens' in pass)); assert.equal(pass.frame.open.name, 'occlude');
  assert.equal(draw.key.output, 'linear'); assert.equal(draw.key.occluded, true);
  log.length = 0; renderer.capture(scene, camera(), new GFX.FrameTexture());
  assert.ok(!('picture' in all('pass')[0][1])); assert.equal(all('depth').length, 0);
});

test('a light with cascades draws what is in each slice, tile by tile, and one without is drawn as ever', () => {
  const { renderer, scene, all, log } = recorder(), sun = new GFX.DirectionalLight(0xffffff, 2);
  sun.position.set(4, 8, 3); sun.castShadow = true; scene.add(sun, sun.target); renderer.shadowMap.enabled = true;
  renderer.render(scene, camera());
  assert.equal(all('tile').length, 0); assert.ok(!('cascades' in all('draw')[0][1].key));
  log.length = 0; Object.assign(sun.shadow, { cascades: 3, softness: 0.01 }); sun.shadow.mapSize.set(256, 256); renderer.render(scene, camera());
  assert.deepEqual(all('shadow')[0][2], [512, 512]); assert.deepEqual(all('tile').map(([, t]) => t), [[0, 0, 256, 256], [256, 0, 256, 256], [0, 256, 256, 256]]);
  assert.ok(all('drawDepth').length >= 1); assert.equal(all('draw')[0][1].key.cascades, 3);
});

test('of more lamps than a backend takes the ones that matter most are kept, and a spot knows which way it shines', () => {
  const { renderer, scene, all } = recorder({ maxLamps: 3 });
  const lamp = (x, i) => { const l = new GFX.PointLight(0xffffff, i); l.position.set(x, 2, 0); scene.add(l); return l; };
  lamp(0, 1); lamp(1, 9); lamp(400, 20); lamp(2, 5);
  const spot = new GFX.SpotLight(0xffffff, 50, 0, 0.5, 0.5); spot.position.set(0, 5, 0); spot.target.position.set(0, 0, 0); scene.add(spot, spot.target);
  const eye = camera(0, 0, 10); eye.lookAt(0, 0, 0); eye.updateMatrixWorld(); renderer.render(scene, eye);
  const { frame } = all('pass')[0][1];
  assert.equal(frame.point.length, 3); assert.equal(frame.numSpots, 1);
  assert.deepEqual(frame.point.map((p) => p.color[0]), [50, 9, 5]);
  const [x, y, z, edge, whole] = frame.point[0].cone;
  near(x, 0, 1e-6); near(y, 1, 1e-6); near(z, 0, 1e-6); near(edge, Math.cos(0.5), 1e-9); assert.ok(whole > edge);
});

// ---------------------------------------------------------------- pictures with the whole range of light

test('a number goes into 16 bits and comes back as near as they hold it', () => {
  const back = (h) => { const e = (h >> 10) & 31, m = h & 1023, s = h & 0x8000 ? -1 : 1; return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : (m / 1024) * 2 ** -14); };
  for (const v of [0, 1, -2, 0.333, 1e-5, 6e-8, 0.99999, 1234.5, 65504]) near(back(half(v)), v, Math.max(3e-8, Math.abs(v) / 2047), `${v}`);
  assert.equal(back(half(Infinity)), 65504); assert.equal(half(NaN), 0);
});

/** A .hdr of `rows` (from the top) of [r, g, b, e] texels, run-length encoded or not. */
function hdrFile(rows, packed) {
  const w = rows[0].length, out = [...new TextEncoder().encode(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${rows.length} +X ${w}\n`)];
  for (const row of rows) {
    if (!packed) { out.push(...row.flat()); continue; }
    out.push(2, 2, w >> 8, w & 255);
    for (let c = 0; c < 4; c++) { const same = row.every((p) => p[c] === row[0][c]); if (same) out.push(128 + w, row[0][c]); else out.push(w, ...row.map((p) => p[c])); }
  }
  return Uint8Array.from(out).buffer;
}

test('a .hdr file is read, packed or not, the right way up', () => {
  const top = Array.from({ length: 8 }, (_, i) => [128, i * 10, 0, 132]), low = Array.from({ length: 8 }, () => [128, 64, 32, 129]);
  for (const packed of [false, true]) {
    const p = parseHDR(hdrFile([top, low], packed));
    assert.deepEqual([p.width, p.height], [8, 2]); assert.deepEqual([...p.data.slice(0, 4)], [1, 0.5, 0.25, 1]);
    assert.deepEqual([...p.data.slice(8 * 4 + 12, 8 * 4 + 16)], [8, 30 / 16, 0, 1]);
  }
  assert.throws(() => parseHDR(new TextEncoder().encode('PNG\n').buffer), /not a Radiance/);
  assert.throws(() => parseHDR(hdrFile([top, low], true).slice(0, 70)), /cut short/);
  const t = hdrTexture(parseHDR(hdrFile([top, low], true))); assert.ok(t.image.data instanceof Uint16Array); assert.equal(t.image.data.length, 64);
});

test('the sun comes out of a picture as a light from where it was', () => {
  const width = 64, height = 32, data = new Float32Array(width * height * 4).fill(0.5), x = 40, y = 24; data.set([5000, 4000, 3000, 1], (y * width + x) * 4);
  const { direction, color, picture } = splitSun({ width, height, data }), want = directionAt((x + 0.5) / width, (y + 0.5) / height);
  direction.forEach((v, i) => near(v, want[i], 1e-6)); assert.ok(color[0] > color[2] && color[2] > 0);
  assert.ok(Math.max(...picture.data) <= 24.001); assert.equal(data[(y * width + x) * 4], 5000);
  assert.equal(splitSun({ width: 2, height: 1, data: new Float32Array(8) }).direction, null);
});

test('the sky is blue at noon, orange where the sun goes down, and dark after', () => {
  const sky = (height) => { const p = paintAtmosphere({ height, turn: 0, width: 64 }); return { ...p, at: (u, v) => { const i = (Math.floor(v * p.height) * p.width + Math.floor(u * p.width)) * 4; return [...p.data.slice(i, i + 3)]; } }; };
  const noon = sky(60), dusk = sky(2), night = sky(-8), lum = (c) => c[0] + c[1] + c[2];
  assert.ok(noon.data.every((v) => Number.isFinite(v) && v >= 0));
  const over = noon.at(0, 0.98), west = dusk.at(0.5, 0.52), sun = noon.sun.color;
  assert.ok(over[2] > over[0] * 2); assert.ok(west[0] > west[2] * 3); assert.ok(lum(night.at(0, 0.98)) < lum(over) * 0.02);
  assert.ok(sun[0] > sun[2] && sun[2] > sun[0] * 0.6); assert.ok(dusk.sun.color[0] > dusk.sun.color[2] * 5); assert.deepEqual(night.sun.color, [0, 0, 0]);
  assert.ok(sunlight([0, 1, 0], 5)[1] < sunlight([0, 1, 0], 1)[1]);
});

test('a shader that writes the screen\'s own colors is brought to linear light under a picture, and one that asks is left alone', async () => {
  const { programSources } = await import('../src/gfx/shaders/glsl.js'), { shown } = await import('../src/gfx/shaders/wgsl.js');
  const glsl = { vertex: 'void main() {}', fragment: 'void main() { gl_FragColor = vec4(1.0); }' }, key = { kind: 'custom', output: 'linear' };
  assert.ok(!programSources(key, { glsl })[1].includes('shownMain')); assert.ok(programSources({ ...key, shown: true }, { glsl })[1].includes('shownMain();'));
  const w = shown('struct V { @location(0) uv: vec2f };\n@fragment\nfn fs(in: V) -> @location(0) vec4f { return vec4f(1.0); }');
  assert.match(w, /fn shownFs\(in: V\) -> vec4f/); assert.match(w, /shownFs\(in\);/); assert.equal(w.match(/@fragment/g).length, 1);
  const { renderer, scene, all } = recorder(), put = (fragment) => scene.add(new GFX.Mesh(new GFX.BoxGeometry(1, 1, 1), new GFX.ShaderMaterial({ uniforms: {}, glsl: { vertex: '', fragment }, wgsl: '' })));
  put('gl_FragColor = vec4(1.0);'); put('gl_FragColor = vec4(OUTPUT_SRGB ? 1.0 : 0.5);');
  renderer.picture = {}; renderer.render(scene, camera());
  assert.deepEqual(all('draw').map(([, d]) => d.key).filter((k) => k.kind === 'custom').map((k) => Boolean(k.shown)), [true, false]);
});
