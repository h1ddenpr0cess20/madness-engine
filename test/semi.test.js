import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import {
  ENGINE_COLORS, SEMI_BRIGHTWORK, SEMI_CHOICES, SEMI_FINISHES, SEMI_GEAR, SEMI_INTERIORS, SEMI_PALETTES, SEMI_SCHEMES, SEMI_SURFACES, TRAILER_SURFACES, TRAILERS, createSemi,
} from '../src/vehicles/semi.js';
import { JACKKNIFE } from '../src/vehicles/semi/handling.js';
import { fights } from './helpers/surfaces.js';

const run = (semi, secs, input) => { for (let t = 0; t < secs - 1e-9; t += 1 / 30) semi.update(1 / 30, input); };
const boxOf = (o) => new GFX.Box3().setFromObject(o);
const parts = (semi, name) => { const out = []; semi.group.traverse((o) => { if (o.isMesh && o.userData.parts?.includes(name)) out.push(o); }); return out; };
const shown = (semi, name) => parts(semi, name).some((o) => o.visible);

test('it is the size of the real thing, on the ground, and all there', async () => {
  const semi = await createSemi(GFX, { trailer: { kind: 'none' } });
  semi.group.updateMatrixWorld(true);
  const { min, max } = boxOf(semi.group);
  assert.ok(Math.abs(min.y) < 0.02, `its tires are on the ground (${min.y})`);
  assert.ok(max.y > 3.9 && max.y < 4.12, `${max.y} m tall, under 13 ft 6 in`);
  assert.ok(max.z - min.z > 8 && max.z - min.z < 9, `${max.z - min.z} m long`);
  assert.equal(semi.info.wheelbase, 5.8);
  assert.equal(semi.wheels.steer.length + semi.wheels.drive.length, 6);
  for (const name of ['block', 'turbocharger', 'radiator', 'transmission', 'drive shafts', 'fifth wheel', 'steering wheel', 'seats', 'bunk', 'brake valves', 'fuel tanks', 'windshield']) assert.ok(shown(semi, name), name);
  semi.group.traverse((o) => { if (o.isMesh) for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) assert.fail(`${o.name} has a point nowhere`); });
  for (const kind of ['van', 'reefer', 'flatbed']) {
    await semi.set({ trailer: { kind } }).ready;
    semi.group.updateMatrixWorld(true);
    const box = boxOf(semi.trailer);
    assert.ok(Math.abs(box.max.x - box.min.x - 2.59) < 0.12, `${kind}: 102 in wide (${box.max.x - box.min.x})`);
    assert.ok(box.max.y < 4.13 && box.min.y > -0.02, `${kind}: 13 ft 6 in at most`);
    assert.ok(semi.length > 21 && semi.length < 23, `${kind}: ${semi.length} m, all told`);
    assert.equal(semi.wheels.trailer.length, 4);
  }
});

test('it takes any of what it can have, says what it is, and refuses what it cannot', async () => {
  const semi = await createSemi(GFX);
  for (const [key, table] of Object.entries({ palette: SEMI_PALETTES, scheme: SEMI_SCHEMES, finish: SEMI_FINISHES, brightwork: SEMI_BRIGHTWORK, interior: SEMI_INTERIORS, ...SEMI_CHOICES })) for (const v of Array.isArray(table) ? table : Object.keys(table)) assert.equal(semi.set({ [key]: v }).design[key], v);
  for (const color of Object.keys(ENGINE_COLORS)) semi.set({ engine: { color } });
  for (const k of SEMI_GEAR) for (const v of [true, false]) assert.equal(semi.set({ gear: { [k]: v } }).design.gear[k], v);
  semi.set({ gear: { stacks: true, fairings: false } });
  assert.ok(shown(semi, 'stacks') && shown(semi, 'open steps') && !shown(semi, 'side fairings'));
  semi.set({ colors: { body: '#123456' } });
  assert.equal(semi.design.colors.body, '#123456');
  assert.deepEqual(semi.set({ palette: 'plum' }).design.colors, {}, 'a palette is put on whole');
  const before = semi.design;
  assert.throws(() => semi.set({ palette: 'forest', grille: 'nope' }), RangeError);
  assert.throws(() => semi.set({ engine: { hp: 5 } }), RangeError);
  assert.throws(() => semi.set({ colors: { body: 'red' } }), TypeError);
  assert.throws(() => semi.set({ gear: { visor: 'yes' } }), TypeError);
  assert.throws(() => semi.set({ nothing: 1 }), RangeError);
  assert.deepEqual(semi.design, before, 'and nothing of it was put on');
});

test('every surface it is made of has a color of its own', async () => {
  for (const name of ['body', 'engine', 'chassis', 'interior', 'wheels', 'trailer', 'flatbed']) {
    const { PARTS } = await import(`../src/vehicles/semi/${name}.js`);
    for (const p of PARTS) assert.ok(p.material in SEMI_SURFACES || p.material in TRAILER_SURFACES, `${name}: ${p.name} is ${p.material}`);
  }
});

test('the hood tilts ahead, the doors swing out, and the trailer folds its own back along its sides', async () => {
  const semi = await createSemi(GFX), at = (joint) => { semi.group.updateMatrixWorld(true); return boxOf(joint); };
  const hood = at(semi.joints.hood).max.z, door = at(semi.joints['door left']).max.x;
  semi.open({ hood: 1, left: 1, right: 1, gates: 1 });
  assert.ok(at(semi.joints.hood).max.z > hood + 0.5 && at(semi.joints.hood).min.y > 0, 'ahead, and clear of the ground');
  assert.ok(at(semi.joints['door left']).max.x > door + 0.4 && at(semi.joints['door right']).min.x < -door - 0.4);
  const gate = semi.trailer.getObjectByName('gate left'), box = at(gate);
  assert.ok(box.min.x > 1.15 && box.max.x < 1.6 && box.max.z > -14.2, 'flat along the side');
  semi.open({ hood: 0, left: 0, right: 0, gates: 0 });
  assert.ok(Math.abs(at(semi.joints.hood).max.z - hood) < 1e-6);
  assert.throws(() => semi.open({ trunk: 1 }), RangeError);
});

test('it pulls away through its gears, stops, backs up, and steers its trailer after it', async () => {
  const semi = await createSemi(GFX, { trailer: { payload: 20000 } }), bob = await createSemi(GFX, { trailer: { kind: 'none' } });
  run(semi, 20, { throttle: 1 }); run(bob, 20, { throttle: 1 });
  assert.ok(semi.mph > 25 && semi.mph < 55, `${semi.mph} mph after 20 s, loaded`);
  assert.ok(bob.mph > semi.mph + 10, 'and faster with nothing behind it');
  assert.ok(semi.state.gear > 5 && semi.state.rpm > 700 && semi.state.rpm < 2100, `${semi.gearName} at ${semi.state.rpm}`);
  assert.ok(Math.abs(semi.state.x) < 1e-6 && semi.state.z > 100);
  run(semi, 120, { throttle: 1 });
  assert.ok(semi.state.speed <= semi.topSpeed + 0.1, 'it is governed');
  run(semi, 20, { brake: 1, handbrake: true });
  assert.equal(Math.abs(semi.mph) < 0.01, true);
  run(semi, 4, { brake: 0.5 });
  assert.ok(semi.state.speed < -0.5 && semi.gearName === 'R', 'then it backs');
  semi.place(0, 0, 0);
  run(semi, 12, { throttle: 0.2, steer: 0.35 });
  assert.ok(semi.state.heading > 0.3 && semi.state.x > 0, 'to the left');
  assert.ok(semi.state.bend > 0.1 && semi.state.bend < JACKKNIFE, 'the trailer cuts the corner behind it');
  assert.ok(semi.trailer.rotation.y < 0);
  assert.ok(semi.joints['knuckle left'].rotation.y > semi.joints['knuckle right'].rotation.y, 'the inside wheel is turned further');
  run(semi, 60, { throttle: 0.2, steer: 0 });
  assert.ok(Math.abs(semi.state.bend) < 0.02, 'and straightens out');
  run(semi, 60, { throttle: 0.3, steer: 1 });
  assert.ok(semi.state.bend <= JACKKNIFE + 1e-9 && semi.state.speed > 0, 'round and round, it never folds past the cab');
  semi.place(0, 0, 0, 0.05);
  run(semi, 9, { brake: 0.6 });
  assert.ok(semi.state.bend > 0.08, 'backed, a trailer that is a little out goes further out');
});

test('the trailer can be left standing, and taken again', async () => {
  const semi = await createSemi(GFX), where = () => { semi.group.updateMatrixWorld(true); return new GFX.Vector3().setFromMatrixPosition(semi.trailer.matrixWorld); };
  semi.place(3, 4, 0.5, 0.2);
  const stood = where();
  assert.ok(semi.uncouple() && !semi.coupled);
  assert.ok(where().distanceTo(stood) < 1e-6);
  assert.ok(boxOf(semi.trailer.getObjectByName('legs')).min.y < 0.02, 'on its legs');
  run(semi, 4, { throttle: 0.3 });
  assert.ok(where().distanceTo(stood) < 1e-6, 'it stays');
  assert.equal(semi.couple(), false, 'too far off');
  run(semi, 2, { brake: 1, handbrake: true });
  for (let i = 0; i < 400 && !semi.couple(0.4); i++) run(semi, 1 / 30, { brake: 0.4 });
  assert.ok(semi.coupled, 'backed under it');
  assert.ok(where().distanceTo(stood) < 1e-6 && Math.abs(semi.state.bend - 0.2) < 1e-6);
});

test('its lamps do what they are told, and brake by themselves', async () => {
  const semi = await createSemi(GFX), lit = (k) => semi.materials[k].emissiveIntensity > 1;
  semi.lights({ park: true, low: true, turn: 'left' });
  assert.ok(lit('low beam') && lit('marker lamp') && !lit('high beam') && lit('turn lamp left') && !lit('turn lamp right'));
  semi.lights(false).lights({ turn: null });
  assert.ok(!lit('low beam') && !lit('tail lamp'));
  semi.state.speed = 10;
  run(semi, 0.5, { brake: 1 });
  assert.ok(lit('tail lamp'));
  assert.throws(() => semi.lights({ disco: true }), RangeError);
  const top = () => { semi.group.updateMatrixWorld(true); return boxOf(semi.joints['wiper left']).max.y; }, parked = top();
  semi.state.speed = 0;
  semi.wipers(true);
  run(semi, 0.7);
  assert.ok(top() > parked + 0.2, 'the wipers go up the glass');
  semi.wipers(false);
  run(semi, 3);
  assert.equal(semi.joints['wiper left'].quaternion.w, 1, 'and back down when they are done');
});

test('for a truck only seen going by, the cab and the engine can be left out', async () => {
  const semi = await createSemi(GFX, { cabin: false, drivetrain: false, trailer: { kind: 'none' } });
  assert.equal(semi.driver, null);
  assert.equal(parts(semi, 'seats').length + parts(semi, 'block').length, 0);
  run(semi, 1, { throttle: 1 });
  semi.set({ palette: 'canary' }).dispose();
});

const FULL = {
  'as it comes': {}, 'dressed up': { grille: 'mesh', bumper: 'chrome', wheels: 'aero', screens: 'gauges', bunk: 'down', gear: { fairings: false, stacks: true, visor: true, bullbar: true }, trailer: { kind: 'reefer', tail: true } },
  'with lumber': { grille: 'billet', bumper: 'black', wheels: 'steel', trailer: { kind: 'flatbed', load: 'lumber' } }, 'with coils': { grille: 'black', trailer: { kind: 'flatbed', load: 'coils' } },
};
for (const [name, design] of Object.entries(FULL)) {
  test(`${name}, no two of its surfaces fight for the same place`, async () => {
    const semi = await createSemi(GFX, { apart: true, ...design });
    assert.deepEqual(fights(semi.group).filter((f) => f.area > 25e-4).map((f) => `${f.parts}: ${(f.area * 1e4).toFixed(0)} cm² at ${f.at.map((v) => v.toFixed(2))}`), []);
  });
}

test('there is a trailer for every kind it says', () => assert.deepEqual(Object.keys(TRAILERS), ['van', 'reefer', 'flatbed', 'none']));

test('every mirror looks back, toward whoever drives it', async () => {
  const semi = await createSemi(GFX, { trailer: { kind: 'none' }, apart: true }), glass = {}, housing = {};
  semi.group.updateMatrixWorld(true);
  semi.group.traverse((o) => {
    const [, which, of] = (o.isMesh && o.name.match(/^((?:hood )?mirror)s?( glass| heads)?$/)) || [];
    if (!which || !(of || o.material === semi.materials['mirror cap'])) return;
    const z = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld).z;
    if (of === ' glass') glass[which] = z; else if (o.material === semi.materials['mirror cap']) housing[which] = z;
  });
  assert.deepEqual(Object.keys(glass).sort(), ['hood mirror', 'mirror']);
  for (const [which, z] of Object.entries(glass)) assert.ok(z < housing[which] - 0.02, `${which}: glass at ${z}, housing at ${housing[which]}`);
});

test('its headlamps light the road when they are told to', async () => {
  const semi = await createSemi(GFX, { trailer: { kind: 'none' } }), lit = () => { let sum = 0; semi.group.traverse((o) => { if (o.isPointLight) sum += o.intensity; }); return sum; };
  semi.lights({ low: true, beams: true });
  const low = lit();
  assert.ok(low > 0);
  semi.lights({ high: true });
  assert.ok(lit() > low);
  semi.lights({ low: false, high: false });
  assert.equal(lit(), 0);
});
