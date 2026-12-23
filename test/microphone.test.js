import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createClaudegear, createDrumKit, createMicrophone, MICROPHONE_COLORS, MICROPHONE_STANDS } from '../src/instruments/index.js';
import { createHuman, createInkMan, createRobot, createShonen, createZenithHero, singing } from '../src/people/index.js';
import { METALS } from '../src/props/metalglobe.js';

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} should be ${b} ± ${by}`);
const boxOf = (o) => { o.updateMatrixWorld(true); return new GFX.Box3().setFromObject(o); };

test('its real size, loose and on either stand', () => {
  const mic = createMicrophone(GFX, { wireless: false }), loose = boxOf(mic.group);
  near(mic.dimensions.length, 0.162, 1e-9, 'length');
  near(loose.max.y - loose.min.y, 0.166, 0.001, 'with its pins');
  near(loose.max.x - loose.min.x, 0.0519, 0.001, 'across the band');
  for (const stand of ['straight', 'boom']) {
    for (const height of [1.2, 1.6]) {
      mic.setStand(stand).setHeight(height);
      const box = boxOf(mic.group), ball = new GFX.Vector3(0, mic.station.ball, 0).applyMatrix4(mic.station.microphone.matrixWorld);
      near(box.min.y, 0, 0.006, `${stand} on the floor`);
      [0, height, 0].forEach((v, i) => near(ball.toArray()[i], v, 1e-6, `${stand}: the ball`));
    }
  }
  assert.equal(mic.setHeight(9).info.height, mic.station.range[1], 'only so high');
});

test('every part is sound geometry, and every choice can be made', () => {
  const mic = createMicrophone(GFX, { windscreen: '#aa3311' });
  for (const stand of MICROPHONE_STANDS) for (const wireless of [true, false, null]) {
    mic.setStand(stand).setWireless(wireless);
    mic.group.traverse((o) => {
      if (!o.isMesh) return;
      const { position, normal } = o.geometry.attributes, index = o.geometry.index.array;
      assert.ok(position.array.every(Number.isFinite), o.name);
      for (let k = 0; k < index.length; k += 5) { const i = index[k]; assert.ok(i < position.count); near(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)), 1, 0.02, `${o.name} normal`); }
    });
  }
  assert.equal(mic.setStand('none').info.wireless, true);
  assert.equal(mic.setStand('boom').info.wireless, false);
  for (const [name, hex] of Object.entries(MICROPHONE_COLORS)) assert.equal(mic.setColor(name).info.color, hex);
  for (const metal of ['black', ...Object.keys(METALS)]) assert.deepEqual([mic.setMetal(metal).info.metal, mic.setStandMetal(metal).info.standMetal], [metal, metal]);
  assert.equal(mic.setWindscreen(null).info.windscreen, null);
  assert.throws(() => mic.setStand('crane'), /no stand called crane/);
  assert.throws(() => mic.setColor('beige-ish'), /color must be/);
  assert.throws(() => mic.setMetal('cheese'), /no metal called cheese/);
});

test('singing opens the mouth on the notes and shuts it between them', () => {
  assert.ok(singing(6.8).jaw > 0.5, 'the last, long note');
  near(singing(5.9).jaw, 0, 1e-6, 'a breath');
  near(singing(1).jaw, singing(9).jaw, 0.05, 'the same each round');
});

const FIGURES = {
  man: () => createHuman(GFX), woman: () => createHuman(GFX, { sex: 'female' }), robot: () => createRobot(GFX), shonen: () => createShonen(GFX), ink: () => createInkMan(GFX), hero: () => createZenithHero(GFX, { name: 'vesper' }),
};
const within = (group) => (o) => { for (let p = o; p; p = p.parent) if (p === group) return true; return false; };
/** From the middle of the ball to between the lips, in millimeters. */
function gap(person, mic, scene) {
  scene.updateMatrixWorld(true);
  const k = person.skeleton, at = (n) => k.pivots[k.index.get(n)], lips = k.point('head', at('lipUpper').map((v, i) => (v + at('lipLower')[i]) / 2));
  const inMic = within(mic.group);
  let frame = null;
  person.group.traverse((o) => { if (o.isMesh && !frame && o.geometry.attributes.position.count > 100 && !inMic(o)) frame = o.parent; });
  const ball = new GFX.Vector3(0, mic.station.ball, 0).applyMatrix4(mic.station.microphone.matrixWorld);
  return new GFX.Vector3(...lips).applyMatrix4(frame.matrixWorld).distanceTo(ball) * 1000;
}
for (const [name, make] of Object.entries(FIGURES)) {
  test(`${name}: sings into it, from the hand and at a stand with a bass on`, async () => {
    const person = await make(), scene = new GFX.Group(), mic = createMicrophone(GFX);
    scene.add(person.group);
    person.group.position.set(1, 0, 2);
    person.pose({ clip: 'idle', time: 0 });
    person.singAt(mic);
    assert.equal(person.microphone, mic);
    const want = mic.station.clear * 1000;
    for (let time = 0; time < 8; time += 0.5) { person.pose({ clip: 'sing', time }); near(gap(person, mic, scene), want, 4, `in the hand at ${time}s`); }
    person.pose({ clip: 'idle', time: 0 });
    assert.ok(gap(person, mic, scene) > 300, 'and down at the side when not');

    const stood = createMicrophone(GFX, { stand: 'boom' });
    stood.group.position.set(-2, 0.4, 1);
    stood.group.rotation.y = 0.7;
    scene.add(stood.group);
    person.putOn(createClaudegear(GFX));
    person.singAt(stood);
    assert.equal(mic.group.parent, null, 'the other put down');
    for (let time = 0; time < 8; time += 0.5) { person.pose({ clip: 'sing', time }); near(gap(person, stood, scene), want, 14, `at the stand at ${time}s`); }
    person.leaveMic();
    assert.equal(person.microphone, null);
    assert.deepEqual(person.group.position.toArray(), [1, 0, 2], 'and back where it stood');
  });
}

test('one at a time, and not at the drums', () => {
  const [a, b] = [createHuman(GFX), createHuman(GFX)], mic = createMicrophone(GFX, { stand: 'straight' }), kit = createDrumKit(GFX), scene = new GFX.Group();
  scene.add(a.group, b.group, mic.group, kit.group);
  a.pose({ clip: 'sing', time: 0 }); b.pose({ clip: 'sing', time: 0 });
  a.singAt(mic); b.singAt(mic);
  assert.equal(a.microphone, null);
  assert.equal(b.microphone, mic);
  b.sitAt(kit);
  assert.equal(b.microphone, null);
  b.singAt(mic);
  assert.equal(b.kit, null);
  mic.setStand('none');
  assert.equal(b.microphone, null, 'taken off its stand from under him');
  assert.throws(() => a.singAt(kit), /microphone/);
});
