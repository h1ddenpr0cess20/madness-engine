import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { BAT_DIMENSIONS, BAT_SPEC, createBaseballBat, HANDS, RANGE, reachOf, strikingRange } from '../src/weapons/index.js';
import { WOOD_FINISHES, WOOD_SPECIES } from '../src/textures/wood.js';
import { createHuman } from '../src/people/index.js';

const boxOf = (object) => { object.updateMatrixWorld(true); return new GFX.Box3().setFromObject(object); };

test('a baseball bat is built at real size, standing on the butt of its knob with the barrel up', () => {
  const bat = createBaseballBat(GFX);
  assert.equal(BAT_DIMENSIONS.unit, 'm');
  assert.equal(BAT_SPEC.hands, HANDS.TWO);
  assert.equal(bat.dimensions.overallLength, 0.864, '34 inches');
  assert.equal(bat.dimensions.barrelDiameter, 0.0635, 'a 2½ inch barrel');
  const box = boxOf(bat.group);
  assert.ok(Math.abs(box.min.y) < 1e-6, 'nothing below the butt');
  assert.ok(Math.abs(box.max.y - 0.864) < 1e-4, 'and the end is 34 inches up');
  const width = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  assert.ok(Math.abs(width - 0.0635) < 0.002, `the widest part is the barrel (${(width * 1000).toFixed(1)} mm)`);
  assert.equal(bat.group.name, 'baseball bat display');
});

test('it is a two-handed weapon of medium reach, and weighs what a 34 inch bat does', () => {
  const bat = createBaseballBat(GFX);
  assert.deepEqual({ ...bat.handling }, { hands: 'two-handed', range: 'medium' });
  assert.equal(strikingRange(reachOf(bat.dimensions)), RANGE.MEDIUM);
  assert.ok(Math.abs(bat.dimensions.reach - 0.614) < 1e-9);
  assert.equal(bat.info.Hands, 'Two-handed');
  assert.match(bat.info.Range, /^Medium, 0\.61 m reach$/);
  // Light for pine, heavy for oak: 22 to 40 ounces, 31 for the ash it is made of by default.
  for (const species of Object.keys(WOOD_SPECIES)) {
    const oz = createBaseballBat(GFX, { species }).mass * 35.274;
    assert.ok(oz > 22 && oz < 40, `${species}: ${oz.toFixed(1)} oz`);
  }
});

test('the hands take the tape: the grip is on the handle, a second grip is a hand below the first', () => {
  const bat = createBaseballBat(GFX);
  const g = bat.gripBounds, h = bat.handleBounds;
  assert.ok(g.bottom >= h.bottom - 0.02 && g.top <= h.top, 'the grip is on the taped handle');
  assert.equal(typeof bat.secondGrip, 'number');
  assert.ok(bat.secondGrip > 0.05 && bat.secondGrip < 0.15);
  assert.ok(bat.barrelBounds.bottom > h.top, 'the barrel is above the handle');
  assert.ok(bat.sweetSpot > bat.barrelBounds.bottom && bat.sweetSpot < 0.864);
  assert.ok(Object.isFrozen(bat.gripBounds) && Object.isFrozen(bat.dimensions));
});

test('the barrel end is a flat face with a tight edge, and cupped', () => {
  const bat = createBaseballBat(GFX);
  const p = bat.endFace.geometry.attributes.position;
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < p.count; i++) { low = Math.min(low, p.getY(i)); high = Math.max(high, p.getY(i)); }
  assert.ok(Math.abs(high - 0.864) < 1e-6, 'the face is at the end');
  assert.ok(Math.abs(high - low - BAT_DIMENSIONS.cupDepth) < 1e-4, 'dished by the cup depth');
  // The side's last rows: the radius falls from the barrel's to the face's over a few millimeters (a flat end, not a dome).
  const s = bat.body.geometry.attributes.position;
  let rim = 0, near = 0;
  for (let i = 0; i < s.count; i++) {
    const y = s.getY(i), r = Math.hypot(s.getX(i), s.getZ(i));
    if (y > 0.8639) rim = Math.max(rim, r);
    if (y > 0.8639 - 0.004 && y < 0.8639) near = Math.max(near, r);
  }
  assert.ok(rim > 0.026, `the flat end is nearly the barrel's width (${(rim * 1000).toFixed(1)} mm)`);
  assert.ok(near > rim, 'and the edge rounds off in a few millimeters');
});

test('the wood, the stain and the tape are customizable at creation and afterwards', () => {
  const bat = createBaseballBat(GFX, { species: 'maple', finish: 'raw', stain: '#2a1a12', gripColor: '#aa1122', threadColor: '#eeeeee', label: 'Slugger' });
  assert.equal(bat.species, 'maple');
  assert.equal(bat.finish, 'raw');
  assert.equal(bat.stain, '#2a1a12');
  assert.equal(bat.gripColor, '#aa1122');
  assert.equal(bat.threadColor, '#eeeeee');
  assert.equal(bat.labelText, 'Slugger');
  assert.equal(bat.woodMaterial.name, 'raw maple');
  assert.equal(bat.woodMaterial.color.getHexString(), '2a1a12', 'the stain tints the wood');
  assert.equal(bat.tape.material.color.getHexString(), 'aa1122');
  const before = bat.woodMaterial;
  bat.setWood('ash', 'lacquered');
  assert.notEqual(bat.woodMaterial, before);
  assert.equal(bat.woodMaterial.name, 'lacquered ash');
  assert.equal(bat.body.material, bat.woodMaterial);
  assert.equal(bat.woodMaterial.color.getHexString(), '2a1a12', 'the stain stays when the wood changes');
  bat.setStain(null);
  assert.equal(bat.woodMaterial.color.getHexString(), 'ffffff', 'null is the bare wood');
  bat.setGripColor('#00aa44');
  assert.equal(bat.tape.material.color.getHexString(), '00aa44');
  assert.equal(bat.gripColor, '#00aa44');
  assert.equal(bat.threadColor, '#eeeeee', 'an explicit finishing tape color stays');
  bat.setThreadColor('#111111');
  assert.equal(bat.threadColor, '#111111');
  assert.ok(bat.info.Wood.includes('ash'));
});

test('the finishing tape follows the grip tape unless it was chosen', () => {
  const bat = createBaseballBat(GFX, { gripColor: '#141414' });
  const first = bat.threadColor;
  assert.match(first, /^#[0-9a-f]{6}$/i);
  bat.setGripColor('#f4e6c0');
  assert.notEqual(bat.threadColor, first, 'a new tape gets a finishing wrap to go with it');
});

test('bad choices are refused', () => {
  assert.throws(() => createBaseballBat(GFX, { species: 'balsa' }), /no wood called/);
  assert.throws(() => createBaseballBat(GFX, { finish: 'gloss' }), /finish/i);
  assert.throws(() => createBaseballBat(GFX, { gripColor: 'red' }), /hex/i);
  assert.throws(() => createBaseballBat(GFX, { stain: 'brown' }), /hex/i);
  assert.throws(() => createBaseballBat(GFX, { wear: 2 }), RangeError);
  const bat = createBaseballBat(GFX);
  assert.throws(() => bat.setWood('balsa'), /no wood called/);
  assert.throws(() => bat.setWood('ash', 'gloss'), /finish/i);
  assert.throws(() => bat.setStain('brown'), /hex/i);
  assert.throws(() => bat.setWear(-1), RangeError);
  assert.ok(WOOD_FINISHES.includes('lacquered'));
});

test('a man holds it by the tape in both hands, the right above the left', () => {
  const man = createHuman(GFX, { detail: 0.5 });
  const bat = createBaseballBat(GFX);
  man.hold(bat);
  man.setStyle({ stance: 'batter', armed: 'R' });
  man.pose({ clip: 'stance', time: 0 });
  const e = bat.group.matrix.elements;
  const along = (p) => (p[0] - e[12]) * e[4] + (p[1] - e[13]) * e[5] + (p[2] - e[14]) * e[6];
  const right = along(man.point('handR', [-0.283, 0.79, 0.04])), left = along(man.point('handL', [0.283, 0.79, 0.04]));
  assert.ok(right > left, `the top hand is the right (${right.toFixed(2)} above ${left.toFixed(2)})`);
  assert.ok(left > 0.02 && right < 0.3, 'both are on the handle');
  man.release('R');
});

test('dispose frees the textures and geometry without throwing, and twice', () => {
  const bat = createBaseballBat(GFX);
  bat.dispose();
  assert.doesNotThrow(() => bat.dispose());
});
