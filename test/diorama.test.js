import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { cornersOf, handFit, isHandheld, isPerson, JOINTS, letGo, nearestJoint, putTo, restOn, seatFit, standOn, turnedBy, usesOf } from 'madness-engine/diorama';
import { createDrumKit, createMicrophone, createClaudecaster } from 'madness-engine/instruments';
import { createHero, createHuman, createInkMan, createPaintGuy, createRobot, createShonen } from 'madness-engine/people';
import { boxOf, createSeat, measureSeats, ownCorners, seatsOf, topAt } from 'madness-engine/people/seat';
import { makePrintable, PLINTHS } from 'madness-engine/printable';
import { createBook } from '../src/props/book.js';
import { createBowlingBall } from '../src/props/bowling-ball.js';
import { createParkBench } from '../src/props/park-bench.js';
import { createWoodChair } from '../src/props/wood-chair.js';
import { createMotorcycle, MOTORCYCLES } from '../src/vehicles/motorcycles.js';
import { createKatana } from '../src/weapons/katana.js';

const material = () => new GFX.MeshStandardMaterial();
const box = (size, at, parent) => { const m = new GFX.Mesh(new GFX.BoxGeometry(...size), material()); m.position.set(...at); parent?.add(m); return m; };
/** Bone `name`'s joint of `person`, in the frame of `seat`'s place. */
const jointAt = (person, name, seat) => {
  const { skeleton: k, group: root } = person;
  root.updateWorldMatrix(true, false); seat.group.updateWorldMatrix(true, false);
  return seat.group.worldToLocal(root.localToWorld(new GFX.Vector3(...k.point(name, k.pivots[k.index.get(name)])))).toArray();
};

test('a chair has one seat with a back, a park bench two side by side, leaning back as it does', () => {
  const chair = createWoodChair(GFX, { kind: 'dining' }), [seat, ...more] = seatsOf(GFX, chair.group);
  assert.equal(more.length, 0);
  assert.ok(Math.abs(seat.top - chair.seatSurface.y) < 0.02, `the seat's top at ${seat.top}`);
  assert.ok(seat.back.z < -0.15 && seat.back.z > -0.3, `its back ${seat.back.z} behind the middle`);
  const bench = createParkBench(GFX), seats = seatsOf(GFX, bench.group);
  assert.equal(seats.length, 2);
  assert.ok(seats[0].group.position.x < -0.1 && seats[1].group.position.x > 0.1, 'one each side');
  for (const s of seats) {
    assert.ok(Math.abs(s.top - 0.48) < 0.02, `a slat's top at ${s.top}`);
    assert.ok(Math.abs(s.back.lean - 0.22) < 0.05, `the back leans ${s.back.lean}`);
  }
  assert.equal(seatsOf(GFX, bench.group), seats, 'made once');
});

test('what has no flat top over its middle has nowhere to sit; a prop can say where it is sat on', () => {
  const spire = new GFX.Mesh(new GFX.ConeGeometry(0.3, 1, 24), material()), group = new GFX.Group();
  group.add(spire);
  assert.deepEqual(measureSeats(ownCorners(GFX, group)), []);
  const crate = new GFX.Group();
  box([0.5, 0.4, 0.5], [0, 0.2, 0], crate);
  crate.userData.seats = [{ at: [0, 0.4, 0], back: null, out: [0, 0, 0.6] }];
  const [seat] = seatsOf(GFX, crate);
  assert.equal(seat.top, 0.4);
  assert.equal(seat.group.parent, crate);
  assert.ok(topAt(ownCorners(GFX, crate), 0, 0) > 0.39);
});

for (const [name, make] of Object.entries({ hero: () => createHero(GFX, { figure: 'female' }), man: () => createHuman(GFX), robot: () => createRobot(GFX) })) {
  test(`${name}: sits on a chair wherever it is turned, the hips on the seat and the feet on the floor, and gets up in front of it`, async () => {
    const scene = new GFX.Group(), chair = createWoodChair(GFX, { kind: 'armchair' }), person = await make();
    chair.group.position.set(3, 0, -2);
    chair.group.rotation.y = 1.1;
    scene.add(chair.group, person.group);
    person.pose({ clip: 'idle', time: 0 });
    const [use] = usesOf(GFX, chair, { person });
    assert.equal(use.how, 'sit');
    putTo(GFX, person, chair, use);
    const [seat] = seatsOf(GFX, chair.group);
    assert.equal(person.kit, seat);
    person.pose({ clip: 'sit', time: 1 });
    const hips = jointAt(person, 'hips', seat), feet = ['L', 'R'].map((S) => jointAt(person, `foot${S}`, seat));
    assert.ok(hips[1] > seat.top && hips[1] < seat.top + 0.26 && Math.abs(hips[0]) < 0.03, `hips ${(hips[1] - seat.top).toFixed(3)} over the seat`);
    for (const f of feet) assert.ok(f[1] > 0 && f[1] < 0.16 && f[2] > 0.1, `an ankle at ${f.map((v) => v.toFixed(2))}, on the floor in front`);
    letGo(GFX, person, chair, use);
    assert.equal(person.kit, null);
    person.group.updateMatrixWorld(true);
    const stood = chair.group.worldToLocal(new GFX.Vector3().setFromMatrixPosition(person.group.matrixWorld));
    assert.ok(stood.z > 0.3 && Math.abs(stood.y) < 0.02, `stood at ${stood.toArray().map((v) => v.toFixed(2))}`);
  });
}

test('two people sit on one bench; a third taking a seat that is taken puts the one on it off', async () => {
  const scene = new GFX.Group(), bench = createParkBench(GFX), a = await createHero(GFX, { figure: 'male' }), b = await createHero(GFX, { figure: 'female' });
  scene.add(bench.group, a.group, b.group);
  for (const p of [a, b]) p.pose({ clip: 'idle', time: 0 });
  putTo(GFX, a, bench, { how: 'sit', seat: 0 });
  putTo(GFX, b, bench, { how: 'sit', seat: 1 });
  assert.ok(a.kit && b.kit && a.kit !== b.kit);
  putTo(GFX, b, bench, { how: 'sit', seat: 0 });
  assert.equal(b.kit, seatsOf(GFX, bench.group)[0]);
  assert.equal(a.kit, null, 'the first was put off it');
});

test('what each thing can be put to: ridden, played, sung into, held, sat or stood on', async () => {
  const person = await createHero(GFX, { figure: 'male' }), kinds = (thing) => usesOf(GFX, thing, { person }).map((u) => u.how);
  const bike = await createMotorcycle(GFX, Object.keys(MOTORCYCLES)[0]);
  assert.deepEqual(kinds(bike), ['ride']);
  assert.deepEqual(kinds(createDrumKit(GFX)), ['drums']);
  assert.deepEqual(kinds(createClaudecaster(GFX)), ['play']);
  assert.deepEqual(kinds(createMicrophone(GFX)), ['sing']);
  const katana = createKatana(GFX);
  assert.deepEqual(kinds(katana), ['hold', 'hold']);
  assert.ok(isHandheld(katana));
  assert.deepEqual(kinds(createParkBench(GFX)), ['sit', 'sit', 'stand']);
  const podium = new GFX.Group();
  box([1.2, 0.3, 1], [0, 0.15, 0], podium);
  assert.deepEqual(kinds(podium), ['sit', 'stand']);
  assert.ok(isPerson(person));
  assert.deepEqual(usesOf(GFX, person, { person: await createHero(GFX, { figure: 'female' }) }), [], 'nobody is put to a person');
  // A katana in the hand, then on the bike.
  person.pose({ clip: 'idle', time: 0 });
  putTo(GFX, person, katana, { how: 'hold', hand: 'R' });
  assert.equal(person.held('R'), katana);
  letGo(GFX, person, katana, { how: 'hold', hand: 'R' });
  assert.equal(person.held('R'), null);
  putTo(GFX, person, bike, { how: 'ride' });
  assert.equal(person.riding, bike);
  letGo(GFX, person, bike, { how: 'ride' });
  assert.equal(person.riding, null);
});

test('a seat too small for its sitter says how much bigger it would have to be', async () => {
  const person = await createHero(GFX, { figure: 'male' }), chair = createWoodChair(GFX, { kind: 'dining' });
  const fits = seatFit(GFX, person, chair, { how: 'sit', seat: 0 });
  assert.ok(fits > 0.8 && fits < 1.25, `a real chair fits: ${fits}`);
  chair.group.scale.setScalar(0.4);
  assert.ok(seatFit(GFX, person, chair, { how: 'sit', seat: 0 }) > 2, 'one shrunk does not');
});

test('a thing comes to rest on the top of what is under it, and one stands in the middle of a top', () => {
  const table = new GFX.Group();
  box([1.2, 0.04, 0.8], [0, 0.74, 0], table);
  for (const x of [-0.55, 0.55]) for (const z of [-0.35, 0.35]) box([0.05, 0.72, 0.05], [x, 0.36, z], table);
  table.position.set(1, 0, 1);
  const cup = box([0.1, 0.12, 0.1], [1.1, 2, 0.9]);
  assert.ok(Math.abs(restOn(cup, [cornersOf(table)]) - 0.76) < 1e-3);
  assert.equal(restOn(cup, [cornersOf(table)], { below: 0.5 }), 0, 'not up onto what is over it');
  const away = box([0.1, 0.12, 0.1], [5, 0.06, 5]);
  assert.equal(restOn(away, [cornersOf(table)]), 0, 'on the floor, with nothing under it');
  const [x, y, z] = standOn(table);
  assert.ok(Math.abs(x - 1) < 1e-3 && Math.abs(y - 0.76) < 1e-3 && Math.abs(z - 1) < 1e-3);
});

test('a seat of furniture stands its sitter up where it says', () => {
  const parent = new GFX.Group(), seat = createSeat(GFX, parent, { at: [1, 0.5, 0], turn: Math.PI / 2, out: [1, 0, 0.8] });
  assert.equal(seat.kind, 'seat');
  assert.ok(Math.abs(seat.top - 0.5) < 1e-9);
  // (Out is in the place's own frame, which is turned.)
  const p = new GFX.Vector3(...seat.out).applyMatrix4(seat.group.updateWorldMatrix(true, false) ?? seat.group.matrixWorld);
  assert.ok(Math.abs(p.x - 1) < 1e-6 && Math.abs(p.z - 0.8) < 1e-6, `${p.toArray()}`);
});

test('a plinth under a scene of separate things makes it one piece to print', () => {
  const scene = new GFX.Group();
  box([0.2, 1, 0.2], [-1, 0.5, 0], scene);
  box([0.3, 0.3, 0.3], [1, 0.15, 0.6], scene);
  box([0.4, 0.2, 0.2], [0, 0.1, -0.5], scene);
  const flat = makePrintable(scene, { size: 60, step: 0.6, base: 'flat' });
  assert.equal(flat.report.pieces, 3);
  for (const shape of PLINTHS) {
    const solid = makePrintable(scene, { size: 60, step: 0.6, base: 'plinth', plinth: { shape } }), r = solid.report;
    assert.equal(solid.base, 'plinth');
    assert.equal(r.pieces, 1, `${shape}: one piece`);
    assert.ok(r.watertight && r.outward, `${shape}: closed`);
    assert.ok(r.size[0] > 60 + 2 * 3, `${shape}: wider than what is on it, by its margin`);
    assert.ok(r.notes.some((n) => /one plinth/.test(n)));
  }
  assert.throws(() => makePrintable(scene, { size: 60, step: 0.6, base: 'plinth', plinth: { shape: 'star' } }), /plinth is/);
  assert.throws(() => makePrintable(scene, { size: 60, step: 0.6, base: 'stage' }), /Base is/);
});

test('somebody sat on a chair prints as one piece with it, on a plinth', async () => {
  const scene = new GFX.Group(), person = await createHero(GFX, { figure: 'male' }), chair = createWoodChair(GFX, { kind: 'dining' }), stool = createWoodChair(GFX, { kind: 'stool' });
  stool.group.position.set(-0.9, 0, 0.1);
  scene.add(chair.group, stool.group, person.group);
  person.pose({ clip: 'idle', time: 0 });
  putTo(GFX, person, chair, { how: 'sit', seat: 0 });
  person.pose({ clip: 'sit', time: 1 });
  const { report } = makePrintable(scene, { size: 60, step: 0.4, base: 'plinth' });
  assert.equal(report.pieces, 1);
  assert.equal(report.floating, 0);
});

test('a book is read open in both hands, or carried shut in one', async () => {
  const person = await createHero(GFX, { figure: 'female' }), book = createBook(GFX, { pageCount: 40 });
  const uses = usesOf(GFX, book, { person });
  assert.deepEqual(uses.map((u) => [u.how, u.hand, u.open]), [['hold', 'R', true], ['hold', 'R', false], ['hold', 'L', false]]);
  person.pose({ clip: 'idle', time: 0 });
  putTo(GFX, person, book, uses[0]);
  assert.equal(person.held('R'), book, 'open, it is in the right hand and the left');
  letGo(GFX, person, book, uses[0]);
  assert.equal(person.held('R'), null);
  putTo(GFX, person, book, uses[2]);
  assert.equal(person.held('L'), book, 'shut, in the left');
  letGo(GFX, person, book, uses[2]);
  assert.equal(person.held('L'), null);
});

test('what is shown big on its shelf is held at the size the viewer holds it, and what is real size as it is', () => {
  const size = (thing) => { const g = new GFX.Group(); g.add(thing.group); const { lo, hi } = boxOf(cornersOf(g)); return hi.map((v, k) => v - lo[k]); };
  const book = createBook(GFX, { pageCount: 40 }), long = (s, f) => Math.max(...s) * f;
  const b = size(book);
  assert.ok(Math.abs(long(b, handFit(book, b)) - 0.2) < 1e-6, 'a book 20 cm high');
  const ball = createBowlingBall(GFX), s = size(ball);
  assert.ok(Math.abs(long(s, handFit(ball, s)) - 0.216) < 1e-6, 'a bowling ball at its real size');
  // (A coin, as the coins say they are held, at its shelf's size and at its own.)
  const coin = { holdAs: 'pinch' };
  assert.ok(Math.abs(long([0.6, 0.6, 0.05], handFit(coin, [0.6, 0.6, 0.05])) - 0.025) < 1e-6, 'a coin 25 mm across');
  assert.equal(handFit(coin, [0.025, 0.025, 0.004]), 1, 'one already that size is left so');
  assert.match(readFileSync(new URL('../src/props/coin.js', import.meta.url), 'utf8'), /holdAs: 'pinch'/);
  assert.equal(handFit(createKatana(GFX), [0.05, 1, 0.03]), 1, 'a katana is made at its real size');
});

test('a pose set by hand is degrees turned at each joint, and nothing when nothing is turned', () => {
  assert.equal(turnedBy({}), null);
  assert.equal(turnedBy({ head: [0, 0, 0] }), null);
  const rot = { head: [0.1, 0, 0], armR: [0, 0, 0] }, skeleton = { index: new Map([['head', 0], ['armR', 1]]), bone: (name) => ({ rot: rot[name] }) };
  turnedBy({ head: [90, 0, 0], armR: [0, -45, 30], wing: [10, 0, 0] })(skeleton);
  assert.ok(Math.abs(rot.head[0] - (0.1 + Math.PI / 2)) < 1e-9, 'added to what the pose had');
  assert.deepEqual(rot.armR.map((v) => +v.toFixed(6)), [0, +(-Math.PI / 4).toFixed(6), +(Math.PI / 6).toFixed(6)]);
  for (const [name] of JOINTS) assert.ok(/^(head|neck|chest|spine|hips|(clavicle|arm|fore|hand|thigh|shin|foot)[LR])$/.test(name), name);
});

for (const [name, make] of [['hero', () => createHero(GFX, { figure: 'male' })], ['human', () => createHuman(GFX)], ['robot', () => createRobot(GFX)], ['ink man', () => createInkMan(GFX)], ['shonen', () => createShonen(GFX)], ['paint guy', () => createPaintGuy(GFX)]]) {
  test(`${name}: a joint turned by hand turns standing, sat on a chair, and with a sword in that hand`, async () => {
    const person = await make(), room = new GFX.Group(), chair = createWoodChair(GFX, { kind: 'dining' });
    room.add(person.group, chair.group);
    chair.group.position.set(2, 0, 0);
    const hand = () => { const k = person.skeleton; person.group.updateWorldMatrix(true, false); return new GFX.Vector3(...k.point('handR', k.pivots[k.index.get('handR')])).applyMatrix4(person.group.matrixWorld); };
    const raise = turnedBy({ armR: [0, 0, 80] });
    person.pose({ clip: 'idle', time: 0.5 }); const stood = hand();
    person.pose({ clip: 'idle', time: 0.5, adjust: raise }); const raised = hand();
    assert.ok(stood.distanceTo(raised) > 0.3, `the right hand moved ${stood.distanceTo(raised).toFixed(2)} m standing`);
    assert.ok(raised.y > stood.y + 0.2, 'the arm raised');
    // (Picked by where it is: a click by the raised hand picks the hand.)
    assert.equal(nearestJoint(GFX, person, raised.toArray()), 'handR');
    putTo(GFX, person, chair, { how: 'sit', seat: 0 });
    person.pose({ clip: 'sit', time: 0.5 }); const sat = hand();
    person.pose({ clip: 'sit', time: 0.5, adjust: raise }); const satRaised = hand();
    assert.ok(sat.distanceTo(satRaised) > 0.3, `the right hand moved ${sat.distanceTo(satRaised).toFixed(2)} m sitting`);
    letGo(GFX, person, chair, { how: 'sit', seat: 0 });
    if (typeof person.hold !== 'function') return;
    const sword = createKatana(GFX);
    person.hold(sword, { hand: 'R' });
    const blade = () => boxOf(cornersOf(sword.group)).lo[1];
    person.pose({ clip: 'idle', time: 0.5 }); const low = blade();
    person.pose({ clip: 'idle', time: 0.5, adjust: raise }); const high = blade();
    assert.ok(high > low + 0.2, `the sword went up with the hand (${low.toFixed(2)} → ${high.toFixed(2)})`);
  });
}

test('the scene builder saves the pose set by hand and gives it to every figure it poses', () => {
  const builder = readFileSync(new URL('../examples/asset-viewer/src/scene-builder.js', import.meta.url), 'utf8');
  const catalog = readFileSync(new URL('../examples/asset-viewer/src/catalog.js', import.meta.url), 'utf8');
  assert.match(builder, /adjust: turnedBy\(e\.turns\)/);
  assert.match(builder, /turns: e\.person \? turnsOf\(e\.turns\)/);
  assert.match(catalog, /loop: true, adjust \}/);
});
