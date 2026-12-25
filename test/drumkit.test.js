import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import {
  createClaudecaster, createDrumKit, createGroove, CYMBAL_FINISHES, DRUM_COLORS, DRUM_FINISHES, DRUMS, FRONT_HEADS, HEADS, KIT_SIZES, SHELL_WOODS, SNARE_METALS, STICKS,
} from '../src/instruments/index.js';
import { HITS, kickDown } from '../src/instruments/drumkit/groove.js';
import { createHero, createHuman, createInkMan, createRobot, createShonen } from '../src/people/index.js';
import { METALS } from '../src/props/metalglobe.js';

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} should be ${b} ± ${by}`);
const boxOf = (o) => { o.updateMatrixWorld(true); return new GFX.Box3().setFromObject(o); };
const partsOf = (thing) => { const out = []; thing.group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

function sound(mesh) {
  const { position, normal } = mesh.geometry.attributes, index = mesh.geometry.index.array;
  assert.ok(index.length > 0 && index.length % 3 === 0, mesh.name);
  assert.ok(position.array.every(Number.isFinite), `${mesh.name} positions`);
  let top = 0;
  for (const i of index) if (i > top) top = i;
  assert.ok(top < position.count, `${mesh.name} index`);
  for (let k = 0; k < index.length; k += 7) { const i = index[k]; near(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)), 1, 0.02, `${mesh.name} normal ${i}`); }
}

const placeOf = (o) => { o.updateWorldMatrix(true, false); return new GFX.Vector3().setFromMatrixPosition(o.matrixWorld); };

test('five pieces at their real sizes, standing on the floor', () => {
  const kit = createDrumKit(GFX), box = boxOf(kit.group);
  assert.equal(DRUMS.length, 5);
  assert.deepEqual(kit.info.drums, { kick: [22, 16], snare: [14, 6.5], tom1: [12, 8], tom2: [13, 9], floor: [16, 16] });
  near(box.min.y, 0, 0.004, 'on the floor');
  assert.ok(box.max.y > 1 && box.max.y < 1.4, `${box.max.y} m high`);
  assert.ok(box.max.x - box.min.x > 1.2 && box.max.x - box.min.x < 2, `${box.max.x - box.min.x} m wide`);
});

for (const size of Object.keys(KIT_SIZES)) {
  test(`${size}: every part is sound geometry`, () => { for (const mesh of partsOf(createDrumKit(GFX, { size }))) sound(mesh); });
}

test('every choice, and an error that lists them for one there is not', () => {
  const kit = createDrumKit(GFX), parts = partsOf(kit).length;
  for (const [name, { hex, finish }] of Object.entries(DRUM_COLORS)) { const { info } = kit.setColor(name); assert.deepEqual([info.color, info.finish], [hex, finish], name); }
  for (const f of DRUM_FINISHES) assert.equal(kit.setFinish(f).info.finish, f);
  const each = [['setShellWood', 'shellWood', SHELL_WOODS], ['setHeads', 'heads', HEADS], ['setFrontHead', 'frontHead', FRONT_HEADS], ['setSnare', 'snare', { matching: 1, ...SNARE_METALS }],
    ['setHardware', 'hardware', METALS], ['setCymbals', 'cymbals', CYMBAL_FINISHES], ['setSticks', 'sticks', STICKS], ['setSize', 'size', KIT_SIZES]];
  for (const [setter, key, table] of each) {
    for (const name of Object.keys(table)) assert.equal(kit[setter](name).info[key], name);
    assert.throws(() => kit[setter]('cheese'), /called cheese; choose/, setter);
  }
  assert.equal(partsOf(kit.setSize('rock')).length, parts, 'nothing left behind by a change');
  assert.throws(() => kit.setColor('beige-ish'), /color/);
  assert.ok(kit.setShellWood('bubinga').info.shellMass > kit.setShellWood('mahogany').info.shellMass);
});

test('the groove can be played by two hands and two feet', () => {
  for (const limb of ['L', 'R', 'kick', 'hihat']) {
    const beats = HITS.filter((h) => h.limb === limb).map((h) => h.beat);
    for (let i = 1; i < beats.length; i++) assert.ok(beats[i] - beats[i - 1] >= 0.25, `${limb} at ${beats[i]}`);
  }
  near(kickDown(0), 1, 1e-6, 'the pedal is down on the one');
});

const FIGURES = {
  man: () => createHuman(GFX), woman: () => createHuman(GFX, { sex: 'female' }), robot: () => createRobot(GFX), shonen: () => createShonen(GFX), ink: () => createInkMan(GFX), hero: () => createHero(GFX, { figure: 'male' }),
};
for (const [name, make] of Object.entries(FIGURES)) {
  test(`${name}: sits down at it, feet on the pedals, and every hit lands`, async () => {
    const person = await make(), kit = createDrumKit(GFX), scene = new GFX.Group();
    // (Wherever the kit is put.)
    kit.group.position.set(2, 0.3, -1);
    kit.group.rotation.y = 0.8;
    scene.add(person.group, kit.group);
    person.group.position.set(-1, 0, 0.5);
    person.pose({ clip: 'idle', time: 0 });
    person.sitAt(kit);
    assert.equal(person.kit, kit);
    const { seat } = kit.info, [low, high] = kit.dimensions.seatHeight;
    assert.ok(seat >= low && seat <= high, `a throne at ${seat} m`);
    for (const h of HITS.filter((q) => q.limb === 'L' || q.limb === 'R')) {
      person.pose({ clip: 'play', time: h.beat / 2 });
      scene.updateMatrixWorld(true);
      const to = new GFX.Vector3(...kit.station.struck[h.on].at).applyMatrix4(kit.group.matrixWorld), miss = placeOf(kit.station.sticks[h.limb]).distanceTo(to);
      assert.ok(miss < 0.025, `the ${h.limb} stick is ${(miss * 1000).toFixed(0)} mm from the ${h.on} at beat ${h.beat}`);
    }
    const k = person.skeleton, foot = k.point('footR', k.pivots[k.index.get('footR')]), pedal = new GFX.Vector3(...kit.station.pedal('kick').at).applyMatrix4(kit.group.matrixWorld);
    const ankle = person.group.localToWorld(new GFX.Vector3(...foot)).distanceTo(pedal);
    assert.ok(ankle < 0.25, `the right ankle is ${ankle.toFixed(2)} m from the pedal`);
    person.getUp();
    assert.equal(person.kit, null);
    assert.deepEqual(person.group.position.toArray().map((v) => Math.round(v * 1e6) / 1e6), [-1, 0, 0.5], 'and gets up where he was');
  });
}

test('one seat: the next to sit down has it, and a guitar and a kit are not played together', () => {
  const [a, b] = [createHuman(GFX), createHuman(GFX)], kit = createDrumKit(GFX), guitar = createClaudecaster(GFX), scene = new GFX.Group();
  scene.add(a.group, b.group, kit.group);
  a.pose({ clip: 'idle', time: 0 }); b.pose({ clip: 'idle', time: 0 });
  a.sitAt(kit); b.sitAt(kit);
  assert.equal(a.kit, null);
  assert.equal(b.kit, kit);
  b.putOn(guitar);
  assert.equal(b.kit, null);
  assert.equal(b.instrument, guitar);
  b.sitAt(kit);
  assert.equal(b.instrument, null);
  assert.throws(() => a.sitAt(guitar), /drum kit/);
});

test('a crossfade at the kit moves the hands without a jump, and a pose is the same however it is come to', () => {
  const man = createHuman(GFX), kit = createDrumKit(GFX), scene = new GFX.Group();
  scene.add(man.group, kit.group);
  man.sitAt(kit);
  const hand = () => man.skeleton.point('handR', man.skeleton.pivots[man.skeleton.index.get('handR')]), apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const to = { clip: 'play', time: 1.1 };
  man.pose(to);
  const end = hand();
  man.pose({ clip: 'wave', t: 0.5, time: 1 }); man.freeze();
  let was = hand();
  for (let i = 0; i <= 40; i++) {
    man.pose({ ...to, from: 'frozen', mix: i / 40 });
    assert.ok(apart(was, hand()) < 0.12, `a jump of ${apart(was, hand()).toFixed(3)} m at ${i / 40}`);
    was = hand();
  }
  man.pose(to);
  assert.ok(apart(end, hand()) < 1e-6);
});

test('any groove can be played: every hit lands, and a limb with nothing to do waits', () => {
  const man = createShonen(GFX), kit = createDrumKit(GFX), scene = new GFX.Group();
  scene.add(man.group, kit.group);
  man.sitAt(kit);
  const on = ['ride', 'floor', 'tom2', 'tom1', 'snare', 'hihat', 'crash'];
  const groove = createGroove({ round: 7, hits: [...on.map((k, i) => ({ limb: 'R', on: k, beat: i })), { limb: 'kick', on: 'kick', beat: 2 }, { limb: 'hihat', on: 'hihat', beat: 6 }] });
  // (Far round the loop too.)
  for (const h of groove.limbs.R) for (const lap of [0, 7 * 40]) {
    man.pose({ clip: 'play', time: (h.beat + lap) / 2, groove });
    scene.updateMatrixWorld(true);
    const miss = placeOf(kit.station.sticks.R).distanceTo(new GFX.Vector3(...kit.station.struck[h.on].at));
    assert.ok(miss < 0.025, `the ${h.on}: ${(miss * 1000).toFixed(0)} mm`);
  }
  const still = [0.5, 3.5].map((beat) => { man.pose({ clip: 'play', time: beat / 2, groove }); return placeOf(kit.station.sticks.L); });
  assert.ok(still[0].distanceTo(still[1]) < 0.02, 'the left hand waits');
  near(groove.kickDown(2), 1, 1e-6, 'the kick is down');
  // From one groove to another, the hands go over without a jump.
  const empty = createGroove({ round: 4 }), at = (mix) => { man.pose({ clip: 'play', time: 1.5, groove, leaving: { groove: empty, mix } }); return placeOf(kit.station.sticks.R); };
  let was = at(0);
  for (let i = 1; i <= 20; i++) { const now = at(i / 20); assert.ok(was.distanceTo(now) < 0.15, `a jump of ${was.distanceTo(now).toFixed(2)} m`); was = now; }
});

test('the hats open for an open hit, across the end of the round, and shut on the next', () => {
  const groove = createGroove({ round: 4, hits: [{ limb: 'R', on: 'hihat', beat: 3.5, open: true }, { limb: 'R', on: 'hihat', beat: 0 }] });
  assert.ok(groove.hatOpen(3.5) > 0.9 && groove.hatOpen(3.75) > 0.9);
  assert.equal(groove.hatOpen(0), 0);
  assert.equal(groove.hatOpen(2), 0);
  const over = createGroove({ round: 4, hits: [{ limb: 'R', on: 'hihat', beat: 0, open: true }] });
  assert.ok(over.hatOpen(3.95) > 0.4, 'the foot is up before the one');
});

test('a groove nobody could play is refused', () => {
  assert.throws(() => createGroove({ round: 4, hits: [{ limb: 'L', on: 'kick', beat: 0 }] }), /cannot play kick/);
  assert.throws(() => createGroove({ round: 4, hits: [{ limb: 'L', on: 'snare', beat: 4 }] }), /round of 4/);
  assert.throws(() => createGroove({ round: 0 }), /round/);
});
