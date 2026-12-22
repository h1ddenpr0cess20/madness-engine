import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { HOCKEY_STICK_CURVES, HOCKEY_STICK_DIMENSIONS, HOCKEY_STICK_LENGTHS, HOCKEY_STICK_PALETTES, HOCKEY_STICK_SHOOTS, HOCKEY_STICK_TAPES, PUCK_DIMENSIONS, PUCK_PALETTES, createHockeyStick, createPuck } from '../src/props/index.js';

const boxOf = (o) => { o.updateMatrixWorld(true); return new GFX.Box3().setFromObject(o); };
const sound = (group, when) => group.traverse((o) => {
  if (!o.isMesh) return;
  for (const k of ['position', 'normal']) assert.ok(o.geometry.attributes[k].array.every(Number.isFinite), `${when}: ${o.name} ${k}`);
});

test('a puck is regulation: three inches across, one thick, six ounces', () => {
  const puck = createPuck(GFX), size = boxOf(puck.group).getSize(new GFX.Vector3());
  assert.ok(Math.abs(size.x - 0.0762) < 1e-3 && Math.abs(size.z - 0.0762) < 1e-3 && Math.abs(size.y - 0.0254) < 1e-3);
  assert.ok(PUCK_DIMENSIONS.mass > 0.155 && PUCK_DIMENSIONS.mass < 0.171);
  for (const name of Object.keys(PUCK_PALETTES)) puck.setPalette(name);
  sound(puck.group, 'puck');
  assert.throws(() => createPuck(GFX, { palette: 'glow' }), RangeError);
  assert.throws(() => puck.setColors({ rubber: 'black' }), TypeError);
  puck.dispose();
});

test('a stick comes to its length with its blade on the ice, curved for the side it shoots from', () => {
  const stick = createHockeyStick(GFX);
  assert.equal(stick.length, HOCKEY_STICK_DIMENSIONS.length);
  for (const shoots of HOCKEY_STICK_SHOOTS) for (const curve of Object.keys(HOCKEY_STICK_CURVES)) {
    stick.setShoots(shoots).setCurve(curve);
    sound(stick.group, `${shoots} ${curve}`);
    const { toe, up, forehand, puck } = stick.ice, dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
    assert.ok(Math.abs(dot(toe, up)) < 1e-9 && Math.abs(dot(toe, forehand)) < 1e-9);
    assert.ok(dot(puck, forehand) > 0, 'the puck lies on the forehand');
  }
  stick.setShoots('right');
  const right = stick.ice.forehand[2];
  assert.equal(stick.setShoots('left').ice.forehand[2], -right);
  for (const tape of HOCKEY_STICK_TAPES) { stick.setTape(tape); sound(stick.group, tape); }
  for (const name of Object.keys(HOCKEY_STICK_PALETTES)) stick.setPalette(name);
  for (const length of Object.values(HOCKEY_STICK_LENGTHS)) assert.equal(stick.setLength(length).length, length);
  assert.throws(() => stick.setLength(2), RangeError);
  assert.throws(() => stick.setShoots('up'), RangeError);
  assert.throws(() => createHockeyStick(GFX, { palette: 'plaid' }), RangeError);
  assert.throws(() => createHockeyStick(GFX, { colors: { shaft: 'red' } }), TypeError);
  stick.dispose();
});
