import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer, FOOTBALL_ARMORS, FOOTBALL_GEAR } from 'madness-engine/people';
import { ARMOR_GEAR } from '../src/people/football/armor.js';
import { METALS } from 'madness-engine/weapons';

const worn = (player) => { const list = []; player.group.traverse((o) => { if (o.isMesh && o.visible) list.push(o); }); return list; };
const PLATE = ['helm', 'cuirass', 'pauldrons', 'armPlate', 'legPlate'];

// Where a ray through (x, y) meets the outside of a piece, looking along the Z or X axis.
// Use the actual triangles. The fabric and the plate have different spacing between vertices.
function depth({ position: p, index }, x, y, side, axis = 2) {
  const across = 2 - axis;
  let outside = -Infinity;
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
    const bx = p[b + across] - p[a + across], by = p[b + 1] - p[a + 1], cx = p[c + across] - p[a + across], cy = p[c + 1] - p[a + 1];
    const dx = x - p[a + across], dy = y - p[a + 1], det = bx * cy - by * cx;
    if (!det) continue;
    const u = (dx * cy - dy * cx) / det, v = (dy * bx - dx * by) / det;
    if (u >= 0 && v >= 0 && u + v <= 1) outside = Math.max(outside, side * ((1 - u - v) * p[a + axis] + u * p[b + axis] + v * p[c + axis]));
  }
  return outside;
}

function checkFit(player) {
  const { pivots, index } = player.skeleton, meshes = worn(player);
  const joint = (name) => pivots[index.get(name)];
  const check = (plate, cloth, from, to, t, side) => {
    const [x, y] = joint(from).map((v, i) => v + t * (joint(to)[i] - v));
    const at = (name) => depth(meshes.find((m) => m.name === name).userData.surface, x, y, side);
    const gap = at(plate) - at(cloth);
    assert.ok(Number.isFinite(gap) && gap > 0.003, `${plate} over ${cloth} at ${t} has ${gap * 1000} mm of clearance`);
  };
  if (player.gear.Pads === 'Lineman') {
    const y = joint('hips')[1] + 0.2;
    const width = (name) => depth(meshes.find((m) => m.name === name).userData.surface, 0.01, y, 1, 0);
    const gap = width('breastplate') - width('jersey');
    assert.ok(Number.isFinite(gap) && gap > 0.003, `breastplate over the ribs has ${gap * 1000} mm of clearance`);
  }
  for (const t of [0.23, 0.25, 0.29]) check('breastplate', 'jersey', 'hips', 'armL', t, -1);
  for (const t of [0.39, 0.47, 0.56]) check('left cuisse', 'pants', 'thighL', 'shinL', t, 1);
  for (const t of [0.46, 0.59]) check('left greave', 'socks', 'shinL', 'footL', t, -1);
}

test('every suit names only armor that exists, and all of it is gear', () => {
  for (const [slot, choices] of Object.entries(ARMOR_GEAR)) { assert.deepEqual(FOOTBALL_GEAR[slot], choices, slot); assert.equal(choices[0], 'None', slot); }
  for (const [suit, gear] of Object.entries(FOOTBALL_ARMORS)) for (const [slot, choice] of Object.entries(gear)) assert.ok(ARMOR_GEAR[slot]?.includes(choice), `${suit}: ${slot} ${choice}`);
});

for (const figure of ['male', 'female']) {
  test(`the ${figure} player goes out in plate, and moves in it`, async () => {
    const player = await createFootballPlayer(GFX, { figure });
    assert.ok(!worn(player).some((m) => PLATE.includes(m.userData.part)), 'no plate till it is put on');
    for (const suit of Object.keys(FOOTBALL_ARMORS)) {
      player.setArmor(suit);
      player.pose({ clip: 'run', time: 0.3 });
      for (const { name, geometry } of worn(player)) {
        const { position, normal } = geometry.attributes;
        assert.ok(position.count && position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), `${suit}: ${name}`);
        assert.ok(geometry.index.array.every((i) => i < position.count), `${suit}: ${name} has a face of points it has not`);
      }
    }
    player.setArmor('Full');
    const parts = new Set(worn(player).map((m) => m.userData.part));
    for (const part of PLATE) assert.ok(parts.has(part), part);
    assert.ok(!parts.has('helmet'), 'a helm goes on in place of the helmet');
    player.setPosition(figure === 'male' ? 'Lineman' : 'Receiver');
    checkFit(player);
    player.setArmor('None');
    assert.ok(worn(player).some((m) => m.userData.part === 'helmet'), 'and the helmet is back when it comes off');
    player.dispose();
  });
}

test('it is made of any of the metals, and of nothing else', async () => {
  const player = await createFootballPlayer(GFX);
  for (const metal of Object.keys(METALS)) player.setArmor('Half', { metal, trim: 'iron' });
  assert.throws(() => player.setArmor('Half', { metal: 'cheese' }), RangeError);
  assert.throws(() => player.setArmor('Pajamas'), RangeError);
  player.dispose();
});
