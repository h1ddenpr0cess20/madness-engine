import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer, FOOTBALL_ARMORS, FOOTBALL_GEAR } from 'madness-engine/people';
import { ARMOR_GEAR } from '../src/people/football/armor.js';
import { METALS } from 'madness-engine/weapons';

const worn = (player) => { const list = []; player.group.traverse((o) => { if (o.isMesh && o.visible) list.push(o); }); return list; };
const PLATE = ['helm', 'cuirass', 'pauldrons', 'armPlate', 'legPlate'];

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
