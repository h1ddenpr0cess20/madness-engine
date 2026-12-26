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
