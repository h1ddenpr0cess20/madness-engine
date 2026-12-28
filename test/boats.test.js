import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { customFields } from '../src/gfx/shaders/wgsl.js';
import { customUniform } from '../src/gfx/webgl.js';
import { fights } from './helpers/surfaces.js';
import { BOATS, BOAT_GEAR, BOAT_PALETTES, BOAT_SCHEMES, MOTOR_MAKES, createBoat } from '../src/vehicles/boats.js';

const KINDS = Object.keys(BOATS);
const run = (boat, secs, input) => { for (let t = 0; t < secs; t += 1 / 30) boat.update(1 / 30, input); };

for (const kind of KINDS) {
  test(`${kind}: it is built, colored, and laid out for fishing`, async () => {
    const boat = await createBoat(GFX, kind), { INFO, PARTS } = await import(`../src/vehicles/boats/${kind}.js`);
    boat.group.updateMatrixWorld(true);
    const size = new GFX.Box3().setFromObject(boat.group).getSize(new GFX.Vector3());
    assert.ok(size.z >= INFO.length * 0.97 && size.x >= INFO.beam * 0.9, 'as long and as wide as it says');
    boat.group.traverse((o) => { if (o.isMesh) for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) assert.fail(`${o.name} has a point nowhere`); });
    assert.ok(boat.spots.length > 0, 'somewhere to fish from');
    // Nothing stands where he does: no seat, post or console within a leg's breadth of a place to stand, nor behind the wheel.
    const standing = [...boat.spots.filter((s) => !s.sit).map((s) => s.at), ...(INFO.helm.stand ? [[INFO.helm.seat[0], INFO.helm.floor, INFO.helm.seat[2]]] : [])];
    for (const [x, y, z] of standing) for (const p of PARTS) {
      if (!/seat|leaning post|cooler|table|console|crate/.test(p.name)) continue;
      // (A part may be one on each side, so it is looked at by its points.)
      const pos = boat.group.getObjectByName(p.name)?.geometry.attributes.position;
      for (let i = 0; pos && i < pos.count; i++) assert.ok(!(Math.hypot(pos.getX(i) - x, pos.getZ(i) - z) < 0.12 && pos.getY(i) > y + 0.06 && pos.getY(i) < y + 1.6), `${p.name} is where he stands at ${[x, y, z]}`);
    }
  });
}

test('a boat takes any palette, scheme, make of motor and extras, and says what it is', async () => {
  const boat = await createBoat(GFX, 'bass');
  for (const palette of Object.keys(BOAT_PALETTES)) assert.equal(boat.set({ palette }).design.palette, palette);
  for (const scheme of BOAT_SCHEMES) boat.set({ scheme });
  for (const make of Object.keys(MOTOR_MAKES)) assert.equal(boat.set({ motor: { make } }).design.motor.make, make);
  boat.set({ motor: { count: 2, hp: 300, blades: 4 } });
  assert.equal(boat.motors.length, 2);
  for (const piece of boat.gear) { assert.ok(piece in BOAT_GEAR); boat.set({ gear: { [piece]: false } }); }
  assert.throws(() => boat.set({ palette: 'nope' }), RangeError);
});

test('it goes where it is steered, says how fast, and goes faster with a bigger motor', async () => {
  const boat = await createBoat(GFX, 'bass', { motor: { hp: 150 } });
  assert.equal(boat.mph, 0);
  const slow = boat.topSpeed;
  boat.place(0, 0, 0);
  run(boat, 6, { throttle: 1 });
  assert.ok(boat.state.z > 20 && Math.abs(boat.state.x) < 0.5, 'straight ahead');
  assert.ok(Math.abs(boat.mph - boat.state.speed * 2.23694) < 1e-9 && boat.mph > 15, 'its speed is read as it is now');
  const heading = boat.state.heading;
  run(boat, 1, { throttle: 0.6, steer: 1 });
  assert.ok(boat.state.heading > heading, 'to port');
  boat.set({ motor: { hp: 300 } });
  assert.ok(boat.topSpeed > slow * 1.1, `${boat.topSpeed} is faster than ${slow}`);
});

test('a hand-steered motor has its tiller where the hand can follow it', async () => {
  const jon = await createBoat(GFX, 'jon'), bass = await createBoat(GFX, 'bass');
  assert.equal(bass.tiller, null);
  jon.steerTo(0, 0); const ahead = jon.tiller; jon.steerTo(1, 0); const over = jon.tiller;
  assert.ok(Math.abs(ahead[0]) < 0.05 && Math.abs(over[0] - ahead[0]) > 0.08);
  assert.ok(Math.hypot(...ahead.map((v, i) => v - jon.helm.seat[i])) < 0.6, 'within reach of the seat');
});

test('a hand-written material is given its Vector4 uniforms, on both backends', () => {
  const uniforms = { four: { value: new GFX.Vector4(1, 2, 3, 4) }, two: { value: new GFX.Vector2(5, 6) } };
  assert.deepEqual(customFields({ uniforms }), [['four', 'vec4f'], ['two', 'vec2f']]);
  assert.deepEqual(customUniform(uniforms.four.value), [[1, 2, 3, 4], 'v4']);
  assert.deepEqual(customUniform(uniforms.two.value), [[5, 6], 'v2']);
});

for (const kind of KINDS) {
  test(`${kind}: no paint, lettering or rail fights with the hull for the same place, in any scheme`, async () => {
    const boat = await createBoat(GFX, kind, { name: 'Reel Talk' });
    for (const scheme of BOAT_SCHEMES) {
      boat.set({ scheme });
      const found = fights(boat.group, { wanted: (o) => /^(hull|paint|boat name|rub rail|gunwale|fence|stern deck|frame)/.test(o.name) });
      assert.deepEqual(found.map((f) => `${f.parts}: ${(f.area * 1e4).toFixed(1)} cm² at ${f.at.map((v) => v.toFixed(2))}`), [], scheme);
    }
  });
}

/** What is seen along `axis` (from its high end, or -1 its low) at (a, b) on the other two: how far along the nearest face turned that way is, and of what, or null. */
function seen(parts, axis, way, a, b) {
  const [i, j] = [0, 1, 2].filter((k) => k !== axis);
  let best = null;
  for (const { name, points, index } of parts) for (let t = 0; t < index.length; t += 3) {
    const p = points[index[t]], q = points[index[t + 1]], r = points[index[t + 2]];
    if (Math.max(p[i], q[i], r[i]) < a || Math.min(p[i], q[i], r[i]) > a || Math.max(p[j], q[j], r[j]) < b || Math.min(p[j], q[j], r[j]) > b) continue;
    const side = (u, v) => (v[i] - u[i]) * (b - u[j]) - (v[j] - u[j]) * (a - u[i]), w = [side(q, r), side(r, p), side(p, q)], all = w[0] + w[1] + w[2];
    // (A face is drawn from its front alone: turned the other way, it is a hole. Of x, y, z, the y is the other way round.)
    if (Math.abs(all) < 1e-12 || (axis === 1 ? -all : all) * way < 0 || w.some((v) => v / all < -1e-6)) continue;
    const at = (w[0] * p[axis] + w[1] * q[axis] + w[2] * r[axis]) / all;
    if (!best || at * way > best.at * way) best = { name, at };
  }
  return best;
}

for (const kind of ['bass', 'deepv', 'center', 'drift', 'canoe', 'kayak']) {
  test(`${kind}: the lake is not seen through it, from above or from ahead`, async () => {
    const boat = await createBoat(GFX, kind), parts = [];
    boat.group.updateMatrixWorld(true);
    boat.group.traverse((o) => {
      if (!o.isMesh || !/^(hull|deck|carpet|floor|liner|inside|bow|stern deck|gunwale|rub rail)/.test(o.name)) return;
      const { position } = o.geometry.attributes, v = new GFX.Vector3();
      parts.push({ name: o.name, index: o.geometry.index.array, points: Array.from({ length: position.count }, (_, i) => v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).toArray()) });
    });
    // The sheer: how wide the hull is at its widest, along it.
    const hull = parts.filter((p) => /^hull/.test(p.name)).flatMap((p) => p.points), front = Math.max(...hull.map((p) => p[2])), back = Math.min(...hull.map((p) => p[2]));
    const line = [...new Set(hull.map((p) => p[2].toFixed(3)))].map(Number).sort((a, b) => a - b).map((z) => [z, Math.max(...hull.filter((p) => Math.abs(p[2] - z) < 2e-3).map((p) => Math.abs(p[0])))]);
    const wide = (z) => { const n = line.findIndex((p) => p[0] >= z), [p, q] = [line[Math.max(0, n - 1)], line[n]]; return q[0] === p[0] ? q[1] : p[1] + (q[1] - p[1]) * (z - p[0]) / (q[0] - p[0]); };
    const holes = [];
    for (let k = 0; k < 90; k++) {
      // (Closer together toward the bow, where it narrows.)
      const z = front - 0.004 - (front - back - 0.03) * (k / 89) ** 1.6, w = Math.max(0, wide(z) - 0.006);
      for (let n = 0; n <= 20; n++) { const x = w * (n / 10 - 1) + 3e-4; if (!seen(parts, 1, 1, x, z)) holes.push(`from above at ${x.toFixed(3)}, ${z.toFixed(3)}`); }
    }
    const stem = hull.filter((p) => p[2] > front - 0.05).map((p) => p[1]), low = Math.min(...stem) + 0.01, high = Math.max(...stem) - 0.01;
    for (let k = 0; k <= 24; k++) for (const x of [-0.012, -0.006, -0.002, 0.0003, 0.002, 0.006, 0.012]) {
      const y = low + (high - low) * k / 24, hit = seen(parts, 2, 1, x, y);
      if (!hit || !/^(hull|deck|gunwale|rub rail)/.test(hit.name) || hit.at < front - 0.16) holes.push(`from ahead at ${x}, ${y.toFixed(3)}: ${hit ? `${hit.name} at ${hit.at.toFixed(2)}` : 'nothing'}`);
    }
    assert.deepEqual(holes, []);
  });
}
