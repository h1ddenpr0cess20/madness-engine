import assert from 'node:assert/strict';
import { test } from 'node:test';

import { activePad, deadZone, PAD, PAD_LABELS, padFamily, padLabel, readPad, rumble, TRIGGER } from '../src/gamepad.js';

const pad = ({ index = 0, pressed = [], values = {}, axes = [0, 0, 0, 0], id = '' } = {}) => ({
  index, id, connected: true, axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: values[i] ?? (pressed.includes(i) ? 1 : 0) })),
});

test('buttons are named by place, the same on every family of pad', () => {
  assert.equal(PAD.south, 0);
  assert.equal(PAD.start, 9);
  assert.equal(PAD.rs, 11);
  assert.equal(padLabel('south', 'xbox'), 'A');
  assert.equal(padLabel('south', 'playstation'), '✕');
  assert.equal(padLabel('south', 'nintendo'), 'B');
  assert.equal(padLabel('rt', 'playstation'), 'R2');
  assert.equal(PAD_LABELS.generic.west, 'X', 'an unknown pad is called by the Xbox names');
});

test('the family is told from the pad\'s id', () => {
  assert.equal(padFamily('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), 'xbox');
  assert.equal(padFamily('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'playstation');
  assert.equal(padFamily('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'nintendo');
  assert.equal(padFamily('8BitDo something'), 'generic');
});

test('the dead zone is round, and the push rises from nothing at its edge to full before the rim', () => {
  assert.deepEqual(deadZone(0.1, 0.1), [0, 0]);
  const [x, y] = deadZone(0.5, 0);
  assert.ok(x > 0 && x < 0.5 && y === 0, `${x}`);
  assert.ok(Math.abs(Math.hypot(...deadZone(0.7, 0.7)) - 1) < 1e-9, 'full on the diagonal');
  const [a, b] = deadZone(0.3, 0.4);
  assert.ok(Math.abs(Math.atan2(b, a) - Math.atan2(0.4, 0.3)) < 1e-9, 'the direction is kept');
});

test('a pad is read through the rules: triggers by how far in, sticks with y up', () => {
  const r = readPad(pad({ values: { [PAD.rt]: TRIGGER + 0.1, [PAD.lt]: TRIGGER - 0.1 }, pressed: [PAD.west], axes: [0, -1, 0, 0] }));
  assert.equal(r.held('rt'), true);
  assert.equal(r.held('lt'), false);
  assert.equal(r.held('west'), true);
  assert.equal(r.held(PAD.north), false);
  assert.ok(r.left[1] > 0.99, 'pushed up is +y');
  const none = readPad(null);
  assert.equal(none.held('south'), false);
  assert.deepEqual(none.left, [0, 0]);
});

test('the pad played with is the one touched last', () => {
  const a = pad({ index: 0 }), b = pad({ index: 1 });
  assert.equal(activePad([a, b]), a, 'the first, until one is touched');
  b.buttons[PAD.south] = { pressed: true, value: 1 };
  assert.equal(activePad([a, b]), b);
  b.buttons[PAD.south] = { pressed: false, value: 0 };
  assert.equal(activePad([a, b]), b, 'and it stays the one when let go');
  assert.equal(activePad([null, { ...a, connected: false }]), null);
});

test('rumble shakes a pad that can, and is a no-op on one that cannot', () => {
  let played = null;
  const p = pad();
  p.vibrationActuator = { playEffect: (kind, o) => { played = { kind, ...o }; return Promise.resolve(); } };
  assert.equal(rumble(p, { strong: 2, duration: 90 }), true);
  assert.equal(played.kind, 'dual-rumble');
  assert.equal(played.strongMagnitude, 1);
  assert.equal(played.duration, 90);
  assert.equal(rumble(pad()), false);
  assert.equal(rumble(null), false);
});
