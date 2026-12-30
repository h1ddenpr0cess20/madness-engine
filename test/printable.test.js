import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import * as GFX from 'madness-engine/gfx';
import { checkSolid, crc32, DETAIL, gather, makePrintable, modelXML, PLATE, simplify, smooth, SMOOTHING, solidify, surface, to3MF, toSTL } from 'madness-engine/printable';
import { createClaudecaster, createClaudegear } from 'madness-engine/instruments';
import { createHero } from 'madness-engine/people';
import { chair } from '../src/props/chair.js';
import { parse, thingOf } from '../scripts/print-model.mjs';

/** (Most tests need no finer grid than standard, and it is quicker.) */
const print = (object, options = {}) => makePrintable(object, { detail: 'standard', ...options });
const material = () => new GFX.MeshStandardMaterial();
const mesh = (geometry, at = [0, 0, 0]) => { const m = new GFX.Mesh(geometry, material()); m.position.set(...at); return m; };
const group = (...parts) => { const g = new GFX.Group(); for (const p of parts) g.add(p); return g; };
const near = (a, b, within, what) => assert.ok(Math.abs(a - b) <= within, `${what}: ${a} is not within ${within} of ${b}`);
const closed = (solid) => { const c = checkSolid(solid); assert.ok(c.watertight, 'every edge has two triangles'); assert.ok(c.outward, 'it faces out'); return c; };
/** A sphere turned inside out: what a hollow in a solid is. */
const inward = (r) => { const g = new GFX.SphereGeometry(r, 32, 24), i = g.index.array; for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; return g; };

test('a box comes out closed, its longest side the size asked, flat on the middle of the plate', () => {
  const solid = print(group(mesh(new GFX.BoxGeometry(2, 1, 1), [0, 0.5, 0])), { size: 60, wall: 0 });
  const c = closed(solid);
  near(c.size[0], 60, 0.5, 'width');
  near(c.size[1], 30, 0.5, 'depth');
  near(c.size[2], 30 - solid.step, 0.5, 'height, less the bottom cut flat');
  near(c.min[2], 0, 1e-4, 'its bottom on the plate');
  near((c.min[0] + c.max[0]) / 2, PLATE.width / 2, 0.01, 'its middle over the plate\'s');
  near(c.volume, 60 * 30 * (30 - solid.step), 60 * 30 * 30 * 0.02, 'its volume');
  assert.equal(c.pieces, 1);
  assert.equal(solid.base, 'flat');
  assert.ok(c.triangles < 20000, `a box needs few triangles: ${c.triangles}`);
});

test('parts that pass through one another are one solid, and the engine\'s y up is the printer\'s z', () => {
  // A post standing up, a ball through it to the front (+z, the printer's -y).
  const solid = print(group(mesh(new GFX.BoxGeometry(0.2, 1, 0.2), [0, 0.5, 0]), mesh(new GFX.SphereGeometry(0.2, 24, 16), [0, 0.6, 0.15])), { size: 50, base: 'flat' });
  const c = closed(solid);
  assert.equal(c.pieces, 1);
  near(c.size[2], 50, 1, 'tall, up z');
  const front = Math.min(...Array.from({ length: solid.vertices.length / 3 }, (_, i) => solid.vertices[3 * i + 1]));
  assert.ok(PLATE.depth / 2 - front > 10, 'the ball is toward the printer\'s front, -y');
});

test('an open sheet is given the wall thickness', () => {
  const sheet = mesh(new GFX.PlaneGeometry(1, 1));
  sheet.rotation.x = -Math.PI / 2;
  const solid = print(group(sheet), { size: 40, wall: 1, base: 'none' }), c = closed(solid);
  near(c.size[2], 1, 0.25, 'its thickness');
  near(c.size[0], 41, 0.3, 'its width (and half the wall each side)');
});

test('a hollow closed inside is filled, so the slicer sees one solid', () => {
  const solid = print(group(mesh(new GFX.SphereGeometry(1, 48, 32), [0, 1, 0]), mesh(inward(0.6), [0, 1, 0])), { size: 40, step: 0.25, wall: 0, base: 'none' });
  const c = closed(solid);
  assert.equal(c.pieces, 1, 'no inner surface left');
  near(c.volume, (4 / 3) * Math.PI * 20 ** 3, 0.04 * (4 / 3) * Math.PI * 20 ** 3, 'the whole ball');
});

test('what is hidden, a glow, or writes no depth is left out', () => {
  const hidden = mesh(new GFX.BoxGeometry(1, 1, 1), [5, 0, 0]); hidden.visible = false;
  const glow = mesh(new GFX.BoxGeometry(1, 1, 1), [-5, 0, 0]); glow.material.blending = GFX.AdditiveBlending;
  const decal = mesh(new GFX.BoxGeometry(1, 1, 1), [0, 5, 0]); decal.material.depthWrite = false;
  const lashes = mesh(new GFX.BoxGeometry(1, 1, 1), [0, -5, 0]); lashes.name = 'body / Brows and lashes';
  const { corners, meshes } = gather(group(mesh(new GFX.BoxGeometry(1, 1, 1)), hidden, glow, decal, lashes));
  assert.equal(corners.length, 12 * 9);
  assert.equal(meshes.length, 1);
});

test('the names and numbers printed on instruments are left out, not the sheets they are drawn on', () => {
  for (const [make, printed] of [[createClaudecaster, 7], [createClaudegear, 1]]) {
    const { group: made } = make(GFX), inks = [];
    // (They are shown only where there is a canvas to draw them on: here, as if there were.)
    made.traverse((o) => { if (o.isMesh && o.material.polygonOffset) { o.material.visible = true; inks.push(o.name); } });
    assert.equal(inks.length, printed, inks.join(', '));
    const { meshes, skipped } = gather(made);
    for (const name of inks) {
      assert.ok(!meshes.includes(name), `${name} is not printed`);
      assert.ok(skipped.some((s) => s.name === name), `${name} is left out`);
    }
  }
});

test('the copies of an instanced mesh are each printed', () => {
  const many = new GFX.InstancedMesh(new GFX.BoxGeometry(1, 1, 1), material(), 4);
  many.add(-2, 0.5, 0); many.add(2, 0.5, 0, Math.PI / 4, 1.5);
  const solid = print(group(many), { size: 60, base: 'flat' }), c = closed(solid);
  assert.equal(c.pieces, 2);
});

test('what stands on little of itself gets a stand; what stands on its whole bottom is cut flat', () => {
  // A pole on a small foot with a wide top: it would fall over.
  const lollipop = group(mesh(new GFX.CylinderGeometry(0.05, 0.05, 1, 16), [0, 0.5, 0]), mesh(new GFX.SphereGeometry(0.35, 24, 16), [0, 1.2, 0]));
  const tall = print(lollipop, { size: 80 });
  closed(tall);
  assert.equal(tall.base, 'stand');
  const rim = Math.max(...Array.from({ length: tall.vertices.length / 3 }, (_, i) => (tall.vertices[3 * i + 2] < 1 ? Math.hypot(tall.vertices[3 * i] - 128, tall.vertices[3 * i + 1] - 128) : 0)));
  assert.ok(rim > 8, `the stand reaches out ${rim} mm, past the foot`);
  assert.equal(tall.report.pieces, 1, 'the pole stands in the stand');
  assert.equal(print(group(mesh(new GFX.BoxGeometry(1, 1, 1), [0, 0.5, 0])), { size: 30 }).base, 'flat');
});

test('fewer triangles keep the shape and keep it closed', () => {
  const field = new Float32Array(40 ** 3);
  for (let z = 0; z < 40; z++) for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) field[x + 40 * y + 1600 * z] = Math.hypot(x - 19.7, y - 20.2, z - 19.9) - 14;
  const raw = surface(field, [40, 40, 40]), few = simplify({ vertices: raw.positions, triangles: raw.triangles }, { tolerance: 0.05 });
  const a = closed({ vertices: raw.positions, triangles: raw.triangles }), b = closed(few);
  assert.ok(b.triangles < a.triangles / 3, `${a.triangles} to ${b.triangles}`);
  near(b.volume, a.volume, a.volume * 0.01, 'its volume');
  near(a.volume, (4 / 3) * Math.PI * 14 ** 3, 0.02 * (4 / 3) * Math.PI * 14 ** 3, 'a ball, as the field says');
});

/** How rough a surface is: the mean distance of a vertex from the middle of its neighbors, in mm. */
function roughness({ vertices: v, triangles: t }) {
  const V = v.length / 3, sum = new Float64Array(V * 3), n = new Uint32Array(V);
  for (let i = 0; i < t.length; i += 3) for (let j = 0; j < 3; j++) for (const k of [1, 2]) { const a = t[i + j], b = t[i + ((j + k) % 3)]; n[a]++; for (let c = 0; c < 3; c++) sum[3 * a + c] += v[3 * b + c]; }
  let total = 0;
  for (let a = 0; a < V; a++) total += Math.hypot(...[0, 1, 2].map((c) => sum[3 * a + c] / n[a] - v[3 * a + c]));
  return total / V;
}

test('smoothing takes out the grid\'s steps, keeps it closed and its size, and leaves the bottom flat', () => {
  // A slab turned off the grid's axes, so that its crisp edges and faces step through the grid.
  const slab = mesh(new GFX.BoxGeometry(1, 0.3, 0.6), [0, 0.5, 0]);
  slab.rotation.set(0.35, 0.5, 0.2);
  const made = (smoothing) => print(group(slab), { size: 40, step: 0.25, base: 'flat', tolerance: 0, smoothing });
  const rough = made('off'), smooth_ = made('high');
  const a = closed(rough), b = closed(smooth_);
  assert.ok(roughness(smooth_) < roughness(rough) * 0.8, `${roughness(rough)} to ${roughness(smooth_)}`);
  near(b.volume, a.volume, a.volume * 0.02, 'its volume');
  for (let k = 0; k < 3; k++) near(b.size[k], a.size[k], 0.4, `its size along ${'xyz'[k]}`);
  const flat = (s) => Array.from({ length: s.vertices.length / 3 }, (_, i) => s.vertices[3 * i + 2]).filter((z) => z < 0.01).length;
  assert.ok(flat(smooth_) > 0 && flat(smooth_) === flat(rough), 'the cut bottom has not moved');
  assert.equal(smooth_.smoothing, 'high');
  assert.throws(() => made('silky'), /off, low, medium, high/);
});

test('smoothing moves vertices only, and holds what is locked', () => {
  const ball = surface(Float32Array.from({ length: 24 ** 3 }, (_, i) => Math.hypot((i % 24) - 11.6, (Math.floor(i / 24) % 24) - 12.1, Math.floor(i / 576) - 11.9) - 8), [24, 24, 24]);
  const before = Float32Array.from(ball.positions), held = (v) => before[3 * v + 2] < 6;
  smooth(ball.positions, ball.triangles, { rounds: SMOOTHING.high, locked: held });
  closed({ vertices: ball.positions, triangles: ball.triangles });
  let moved = 0;
  for (let v = 0; v < before.length / 3; v++) {
    const d = Math.hypot(...[0, 1, 2].map((k) => ball.positions[3 * v + k] - before[3 * v + k]));
    if (held(v)) assert.equal(d, 0); else if (d > 0) moved++;
  }
  assert.ok(moved > 0);
});

test('finer detail is a finer grid, and keeps more of the shape', () => {
  // A rod lying down: long, so that the grid is long, and round, so that a coarse grid shows.
  const rod = mesh(new GFX.CylinderGeometry(0.05, 0.05, 1, 64), [0, 0.05, 0]);
  rod.rotation.z = Math.PI / 2;
  const [standard, finest] = ['standard', 'finest'].map((detail) => print(group(rod), { size: 100, detail, base: 'none', wall: 0, smoothing: 'off' }));
  near(standard.step, 100 / DETAIL.standard, 1e-9, 'the standard step');
  near(finest.step, 100 / DETAIL.finest, 1e-9, 'the finest step');
  const exact = Math.PI * 5 ** 2 * 100;
  assert.ok(Math.abs(finest.report.volume - exact) < Math.abs(standard.report.volume - exact), `nearer the true volume: ${standard.report.volume}, ${finest.report.volume} of ${exact}`);
  assert.throws(() => print(group(rod), { detail: 'extreme' }), /standard, fine, finest/);
});

test('bits too small to print on their own are left out', () => {
  const solid = print(group(mesh(new GFX.BoxGeometry(1, 1, 1), [0, 0.5, 0]), mesh(new GFX.BoxGeometry(0.005, 0.005, 0.005), [2, 0.5, 0])), { size: 60, base: 'none' });
  assert.equal(checkSolid(solid).pieces, 1);
  assert.equal(solid.crumbs, 1);
});

/** A flat card, `size` across, lying level, its texture's alpha `alpha(u, v)` (0 to 1) on a `n` texel square, cut at a half. */
function card(alpha, n = 128) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = 4 * (y * n + x); data[o] = data[o + 1] = data[o + 2] = 200; data[o + 3] = 255 * alpha((x + 0.5) / n, (y + 0.5) / n); }
  const map = new GFX.DataTexture(data, n, n), m = new GFX.Mesh(new GFX.PlaneGeometry(1, 1), new GFX.MeshStandardMaterial({ map, alphaTest: 0.5 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.3;
  return m;
}

test('a card cut out by its texture prints as its cutout, not its square', () => {
  const disc = card((u, v) => (Math.hypot(u - 0.5, v - 0.5) < 0.4 ? 1 : 0));
  const { cutouts } = gather(group(disc));
  assert.ok(cutouts && cutouts.masks.length === 1 && [...cutouts.cut].every((k) => k === 0));
  const solid = print(group(disc), { size: 40, base: 'none', wall: 0.8, foliage: { close: 0, open: 0 } }), c = closed(solid);
  // A disc 80% of the card across, made 0.8 mm thick: π (16 + 0.4)² × 0.8, against 40.8² × 0.8 for the square.
  near(c.size[0], 0.8 * 40 + 0.8, 0.6, 'its width, the disc\'s');
  near(c.volume, Math.PI * 16.4 ** 2 * 0.8, 0.12 * Math.PI * 16.4 ** 2 * 0.8, 'its volume, a disc\'s');
  // What the texture leaves see-through is nothing at all.
  const none = card(() => 0);
  assert.throws(() => print(group(none), { size: 40, base: 'none' }), /nothing solid/);
});

test('a spray of needles prints as the outline of the spray, gaps between them closed', () => {
  // Needles 1% of the card wide, 3% apart: at 40 mm, 0.4 mm wide and 0.8 mm apart.
  const comb = card((u, v) => (Math.abs(v - 0.5) < 0.35 && ((u * 100) % 3) < 1 ? 1 : 0), 512);
  const [each, spray] = [{ close: 0, open: 0 }, { close: 1.2, open: 0 }].map((foliage) => print(group(comb), { size: 40, base: 'none', wall: 0.4, foliage, smoothing: 'off' }));
  closed(spray);
  assert.ok(checkSolid(each).pieces > 20, `each needle its own: ${checkSolid(each).pieces}`);
  assert.equal(checkSolid(spray).pieces, 1, 'one spray');
});

test('what floats free near the rest is fastened on by a strut', () => {
  // A cube on the plate and a little one floating 1.5 mm off its side (at 30 mm, 0.05 is 1.5 mm).
  const parts = () => group(mesh(new GFX.BoxGeometry(1, 1, 1), [0, 0.5, 0]), mesh(new GFX.BoxGeometry(0.1, 0.1, 0.1), [0.6, 0.8, 0]));
  const loose = print(parts(), { size: 30, step: 0.25, fasten: 0 }), held = print(parts(), { size: 30, step: 0.25 });
  assert.deepEqual([loose.report.pieces, loose.report.floating], [2, 1]);
  assert.deepEqual([held.report.pieces, held.report.floating], [1, 0]);
  assert.equal(held.struts, 1);
  assert.ok(held.report.notes.some((n) => /strut/.test(n)));
  closed(held);
  // Too far (the gap, less the wall it is filled out by, is 0.7 mm), it is left as it is.
  assert.equal(print(parts(), { size: 30, step: 0.25, fasten: 0.25 }).report.pieces, 2);
});

test('a budget makes its triangles fewer', () => {
  const ball = group(mesh(new GFX.SphereGeometry(0.5, 48, 32), [0, 0.5, 0]));
  const all = print(ball, { size: 20, base: 'flat' }), few = print(ball, { size: 20, base: 'flat', budget: all.report.triangles / 3 });
  closed(few);
  assert.ok(few.report.triangles < all.report.triangles * 0.6, `${all.report.triangles} to ${few.report.triangles}`);
});

test('nothing solid is refused', () => {
  assert.throws(() => print(group()), /nothing solid/);
  assert.throws(() => solidify(new Float32Array(9)), /no size/);
});

test('STL is 50 bytes a triangle, its normals out', () => {
  const solid = print(group(mesh(new GFX.BoxGeometry(1, 1, 1), [0, 0.5, 0])), { size: 20 }), bytes = toSTL(solid);
  const view = new DataView(bytes.buffer), T = solid.triangles.length / 3;
  assert.equal(view.getUint32(80, true), T);
  assert.equal(bytes.length, 84 + 50 * T);
  // The first triangle's normal, against its corners and the middle.
  const f = (k) => view.getFloat32(84 + 4 * k, true), n = [f(0), f(1), f(2)], at = [f(3), f(4), f(5)], mid = [128, 128, 10];
  assert.ok(n[0] * (at[0] - mid[0]) + n[1] * (at[1] - mid[1]) + n[2] * (at[2] - mid[2]) > 0);
});

/** The files of a zip, opened by its central directory. */
function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), end = bytes.length - 22, files = {};
  assert.equal(v.getUint32(end, true), 0x06054b50);
  let o = v.getUint32(end + 16, true);
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    assert.equal(v.getUint32(o, true), 0x02014b50);
    const method = v.getUint16(o + 10, true), crc = v.getUint32(o + 16, true), packed = v.getUint32(o + 20, true), length = v.getUint16(o + 28, true), at = v.getUint32(o + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(o + 46, o + 46 + length)), start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const body = bytes.subarray(start, start + packed), data = method === 8 ? new Uint8Array(inflateRawSync(body)) : body;
    assert.equal(crc32(data), crc, name);
    files[name] = new TextDecoder().decode(data);
    o += 46 + length;
  }
  return files;
}

test('3MF is a zip of a model in millimeters, squeezed or not', async () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const solid = print(group(mesh(new GFX.BoxGeometry(1, 1, 1), [0, 0.5, 0])), { size: 20 });
  for (const squeeze of [true, false]) {
    const files = unzip(await to3MF(solid, { name: 'a <box>', squeeze }));
    assert.deepEqual(Object.keys(files).sort(), ['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels']);
    const model = files['3D/3dmodel.model'];
    assert.equal(model, modelXML(solid, { name: 'a <box>' }));
    assert.match(model, /unit="millimeter"/);
    assert.match(model, /name="a &lt;box&gt;"/);
    assert.equal(model.match(/<vertex /g).length, solid.vertices.length / 3);
    assert.equal(model.match(/<triangle /g).length, solid.triangles.length / 3);
    assert.match(files['_rels/.rels'], /Target="\/3D\/3dmodel.model"/);
  }
});

test('the hero, posed, prints as one closed figure on a stand, without lashes', async () => {
  const hero = await createHero(GFX, { figure: 'male' });
  hero.pose({ clip: 'stance', t: 0.3, time: 0.3 });
  const solid = print(hero.group, { height: 80, step: 0.5 }), r = solid.report;
  assert.ok(r.watertight && r.outward);
  near(r.size[2], 80 + 3, 2, 'its height, with its stand');
  assert.equal(r.base, 'stand');
  assert.equal(r.pieces, 1);
  assert.ok(r.skipped.some((s) => /lash/i.test(s.name)));
  assert.ok(r.triangles < 250000, `${r.triangles} triangles`);
  hero.dispose();
});

test('the command line takes a sculpted definition and its options', async () => {
  const object = await thingOf(chair, { bake: 0.5 });
  assert.ok(object.isObject3D);
  const args = parse(['src/props/chair.js', 'chair', '--size', '80', '--base', 'flat', '--stl', '--detail', 'finest', '--smoothing', 'low', '--bake', '1.5']);
  assert.deepEqual(args.positional, ['src/props/chair.js', 'chair']);
  assert.equal(args.size, 80);
  assert.equal(args.stl, true);
  assert.deepEqual([args.detail, args.smoothing, args.bake], ['finest', 'low', 1.5]);
  assert.deepEqual([parse([]).detail, parse([]).smoothing, parse([]).bake], ['fine', 'medium', 2]);
  assert.throws(() => parse(['--detail', 'ultra']), /--detail/);
  assert.throws(() => parse(['--smoothing', 'silky']), /--smoothing/);
  assert.throws(() => parse(['--base', 'pedestal']), /auto, stand, flat or none/);
  assert.throws(() => parse(['--size', 'big']), /number/);
  await assert.rejects(thingOf(42), /not a model/);
});
