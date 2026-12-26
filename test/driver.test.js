import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createDrumKit } from '../src/instruments/index.js';
import { holdOf } from '../src/people/driver.js';
import { createAccountant, createHero, createHuman, createInkMan, createPaintGuy, createRobot, createSenatorBanhammer, createShonen } from '../src/people/index.js';
import { createSemi } from '../src/vehicles/semi.js';

const FIGURES = {
  man: () => createHuman(GFX), woman: () => createHuman(GFX, { sex: 'female' }), robot: () => createRobot(GFX), shonen: () => createShonen(GFX), 'ink man': () => createInkMan(GFX),
  hero: () => createHero(GFX, { figure: 'male' }), heroine: () => createHero(GFX, { figure: 'female' }),
};
/** Bone `name`'s joint of `person`, in the space of `seat`. */
const jointAt = (person, name, seat) => {
  const { skeleton: k, group: root } = person;
  root.updateWorldMatrix(true, false); seat.group.updateWorldMatrix(true, false);
  return seat.group.worldToLocal(root.localToWorld(new GFX.Vector3(...k.point(name, k.pivots[k.index.get(name)])))).toArray();
};
const scened = (semi, ...people) => { const scene = new GFX.Group(); scene.add(semi.group, ...people.map((p) => p.group)); return scene; };
const run = (semi, secs, input) => { for (let t = 0; t < secs - 1e-9; t += 1 / 30) semi.update(1 / 30, input); };
const truck = () => createSemi(GFX, { drivetrain: false, trailer: { kind: 'none' } });
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

/** How far round the wheel from its top a point is (to the left), how far from its middle, and how far off its plane. */
function round({ at, way }, p) {
  const d = p.map((v, i) => v - at[i]), off = d.reduce((s, v, i) => s + v * way[i], 0), y = [0, -way[2], way[1]], up = d[1] * y[1] + d[2] * y[2];
  return { angle: Math.atan2(d[0], up), r: Math.hypot(d[0], up), off };
}

for (const [name, make] of Object.entries(FIGURES)) {
  test(`${name}: drives: sat in the seat, both hands on the wheel, and the right foot goes to what is pressed`, async () => {
    const semi = await truck(), person = await make(), seat = semi.seats.driver;
    // (Wherever the truck is.)
    semi.place(12, -7, 0.8);
    scened(semi, person);
    person.pose({ clip: 'idle', time: 0 });
    person.sitAt(semi);
    assert.equal(person.kit, seat);
    const pose = () => person.pose({ clip: 'sit', time: 1 }), hands = () => ['L', 'R'].map((S) => round(seat.wheel, jointAt(person, `hand${S}`, seat)));
    pose();
    const [L, R] = hands(), hips = jointAt(person, 'hips', seat), head = jointAt(person, 'head', seat);
    assert.ok(L.angle > 0.7 && L.angle < 1.8 && R.angle < -0.7 && R.angle > -1.8, `hands at ${L.angle.toFixed(2)} and ${R.angle.toFixed(2)}, on the upper half`);
    for (const h of [L, R]) assert.ok(h.r > 0.17 && h.r < 0.36 && Math.abs(h.off) < 0.16, `a wrist ${h.r.toFixed(3)} from the middle of the wheel and ${h.off.toFixed(3)} over it`);
    assert.ok(hips[1] > seat.top && hips[1] < seat.top + 0.26 && Math.abs(hips[0]) < 0.02, `hips ${(hips[1] - seat.top).toFixed(3)} over the cushion`);
    assert.ok(head[1] > 1.1 && head[1] < 1.45 && head[2] < 0.12, `a head at ${head.map((v) => v.toFixed(2))}`);
    const foot = () => jointAt(person, 'footR', seat), near = (p, key) => Math.abs(p[0] - seat.pedals[key].at[0]);
    run(semi, 1, { throttle: 1 }); pose();
    const gas = foot();
    assert.ok(near(gas, 'throttle') < 0.04 && gas[1] > 0.04 && gas[1] < 0.25, `the foot on the throttle, ${gas.map((v) => v.toFixed(2))}`);
    semi.state.speed = 15;
    run(semi, 0.6, { brake: 1 }); pose();
    const brake = foot();
    assert.ok(near(brake, 'brake') < 0.04, `the foot on the brake, ${brake.map((v) => v.toFixed(2))}`);
    // As the wheel is turned its hands go round with it, and are never both off it.
    semi.place(0, 0, 0);
    for (const steer of [0.5, -1, 0]) for (let i = 0; i < 45; i++) {
      semi.update(1 / 30, { steer }); pose();
      for (const h of hands()) assert.ok(h.r > 0.12 && h.r < 0.42 && Math.abs(h.off) < 0.24, `turned ${seat.now.turn.toFixed(2)}: a wrist ${h.r.toFixed(3)} from the middle, ${h.off.toFixed(3)} over it`);
    }
    // Out on the road by the door, upright.
    person.getUp();
    assert.equal(person.kit, null);
    person.group.updateMatrixWorld(true);
    const stood = semi.group.worldToLocal(new GFX.Vector3().setFromMatrixPosition(person.group.matrixWorld));
    assert.ok(Math.abs(stood.x - 2) < 0.02 && Math.abs(stood.y) < 0.02 && stood.z > 3.5, `${stood.toArray()}`);
  });
}

test('a hand goes round with the wheel, takes a new hold, and the other has it while it does', () => {
  for (let by = -8; by < 8; by += 0.01) {
    const l = holdOf('L', by), r = holdOf('R', by);
    assert.ok(!(l.off > 0 && r.off > 0), `both off at ${by}`);
    for (const S of ['L', 'R']) {
      const a = holdOf(S, by), b = holdOf(S, by + 1e-4);
      assert.ok(Math.abs(b.round - a.round) < 0.002, 'no jump');
      if (!a.off && !b.off) assert.ok(Math.abs(b.round - a.round - 1e-4) < 1e-9, 'with the wheel');
      assert.ok(Math.abs(a.round) < 1.2);
    }
  }
  assert.equal(Math.abs(holdOf('L', 0).round) + Math.abs(holdOf('R', 0).round) < 1e-9, true);
});

test('the wheel in the hands turns the way the hands go', async () => {
  const semi = await truck(), man = createHuman(GFX), seat = semi.seats.driver, wheel = semi.joints['steering wheel'];
  scened(semi, man);
  man.sitAt(semi);
  const at = () => { man.pose({ clip: 'sit', time: 1 }); return jointAt(man, 'handR', seat); };
  const a = round(seat.wheel, at()).angle, spoke = unit([0, -seat.wheel.way[2], seat.wheel.way[1]]), top = () => round({ at: [0, 0, 0], way: seat.wheel.way }, new GFX.Vector3(...spoke).applyQuaternion(wheel.quaternion).toArray()).angle;
  semi.state.steer = 0.02; semi.update(0);
  const turned = round(seat.wheel, at()).angle - a;
  assert.ok(Math.abs(top() - 0.18) < 1e-6 && turned > 0.1 && turned < 0.26, `the rim ${top()}, the hand ${turned}`);
});

test('two sit in it; one to a seat; and nobody drives, plays and drums at once', async () => {
  const semi = await truck(), [a, b] = [createHuman(GFX), createHuman(GFX, { sex: 'female' })], kit = createDrumKit(GFX);
  scened(semi, a, b).add(kit.group);
  for (const p of [a, b]) p.pose({ clip: 'sit', time: 0 });
  a.sitAt(semi); b.sitAt(semi.seats.passenger);
  assert.equal(a.kit, semi.seats.driver);
  assert.equal(b.kit, semi.seats.passenger);
  // The passenger's hands on the knees.
  for (const S of ['L', 'R']) {
    const hand = jointAt(b, `hand${S}`, semi.seats.passenger), knee = jointAt(b, `shin${S}`, semi.seats.passenger), hip = jointAt(b, `thigh${S}`, semi.seats.passenger);
    assert.ok(hand[1] > Math.min(knee[1], hip[1]) && hand[1] < hip[1] + 0.25 && hand[2] > hip[2], `${hand.map((v) => v.toFixed(2))}`);
  }
  b.sitAt(semi);
  assert.equal(a.kit, null, 'put out of it');
  assert.equal(b.kit, semi.seats.driver);
  b.sitAt(kit);
  assert.equal(b.kit, kit);
  b.sitAt(semi);
  assert.equal(b.kit, semi.seats.driver);
  // A wave takes one hand off the wheel.
  b.pose({ clip: 'wave', t: 0.5, time: 1 });
  const r = round(semi.seats.driver.wheel, jointAt(b, 'handR', semi.seats.driver)), l = round(semi.seats.driver.wheel, jointAt(b, 'handL', semi.seats.driver));
  assert.ok(l.r < 0.36 && Math.abs(l.off) < 0.16 && (r.r > 0.36 || Math.abs(r.off) > 0.2));
  b.getUp();
});

test('a truck built without its cabin has no seat to sit in', async () => {
  const semi = await createSemi(GFX, { cabin: false, drivetrain: false, trailer: { kind: 'none' } });
  assert.equal(semi.seats, null);
  assert.throws(() => createHuman(GFX).sitAt(semi), /cabin/);
});

/** The materials `semi` is shown in, and how many lines are drawn round it. */
const shownIn = (semi) => { const own = new Set(Object.values(semi.materials)); let its = 0, others = 0, lines = 0; semi.group.traverse((o) => { if (!o.isMesh) return; if (o.name.endsWith(' ink')) lines += o.visible; else if (own.has(o.material)) its++; else others++; }); return { its, others, lines }; };

test('the truck is drawn in the style of who is in it, all of it, and in its own when they get out', async () => {
  const semi = await createSemi(GFX), plain = shownIn(semi);
  for (const [art, make] of Object.entries({ cel: createShonen, ink: createInkMan, watercolor: createPaintGuy, pen: createAccountant })) {
    const person = make(GFX);
    scened(semi, person);
    person.sitAt(semi);
    assert.equal(semi.art, art);
    const now = shownIn(semi);
    assert.ok(now.its < 12 && now.lines > 150, `${art}: ${JSON.stringify(now)}`);
    // (What it is changed to while it is drawn is drawn too.)
    semi.set({ grille: 'mesh', palette: 'forest' });
    person.pose({ clip: 'sit', time: 1 });
    assert.ok(shownIn(semi).its < 12);
    semi.set({ grille: 'chrome' });
    person.getUp();
    assert.equal(semi.art, null);
    const after = shownIn(semi);
    assert.ok(after.others === plain.others && after.lines === 0, `${art}: ${JSON.stringify(after)}`);
  }
});

test('with people of different styles in it, it is drawn in its own', async () => {
  const semi = await truck(), plain = shownIn(semi), { driver, passenger } = semi.seats, cel = createShonen(GFX), ink = createInkMan(GFX), man = createHuman(GFX), cel2 = createShonen(GFX);
  scened(semi, cel, ink, man, cel2);
  const own = () => { const now = shownIn(semi); assert.ok(semi.art === null && now.others === plain.others && now.lines === 0, JSON.stringify(now)); };
  const drawn = (art) => { const now = shownIn(semi); assert.ok(semi.art === art && now.its < 12 && now.lines > 100, `${semi.art} ${JSON.stringify(now)}`); };
  man.pose({ clip: 'sit', time: 0 });
  cel.sitAt(driver); drawn('cel');
  ink.sitAt(passenger); own();
  ink.getUp(); cel.pose({ clip: 'sit', time: 1 }); drawn('cel');
  man.sitAt(passenger); own();
  // (Whoever takes the seat puts the other out of it.)
  cel2.sitAt(passenger); cel.pose({ clip: 'sit', time: 1 }); drawn('cel');
  // Drawn alike until one of them is drawn another way.
  cel2.setDrawing('manga'); cel.pose({ clip: 'sit', time: 1 }); own();
  cel.setDrawing('manga'); cel.pose({ clip: 'sit', time: 1 }); drawn('manga');
  // The first gets out: the other has it.
  cel.getUp(); cel2.pose({ clip: 'sit', time: 1 }); drawn('manga');
  cel2.getUp(); own();
  // Two who are different people, drawn by the same pen.
  const [a, b] = [createAccountant(GFX), createSenatorBanhammer(GFX)];
  scened(semi, a, b);
  a.sitAt(driver); b.sitAt(passenger); a.pose({ clip: 'sit', time: 1 }); drawn('pen');
  b.sitAt(driver); b.pose({ clip: 'sit', time: 1 }); drawn('pen');
  b.getUp(); own();
});
