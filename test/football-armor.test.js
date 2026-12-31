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

for (const [figure, position] of [['male', 'Quarterback'], ['male', 'Lineman'], ['female', 'Receiver']]) {
  test(position + ' knee caps clear the raised pad and follow a bent knee', async () => {
    const player = await createFootballPlayer(GFX, { figure });
    player.setPosition(position).setArmor('Full');
    player.livePose({ clip: 'idle', after: (s) => s.reset() });
    const meshes = worn(player), sk = player.skeleton;
    for (const [side, name] of [['L', 'left'], ['R', 'right']]) {
      const joint = sk.pivots[sk.index.get('shin' + side)];
      const shell = meshes.find(m => m.name === name + ' poleyn');
      const pad = meshes.find(m => m.name === 'pants');
      function profile(mesh, band) {
        const a = mesh.geometry.attributes.position.array;
        let high = -Infinity;
        for (let i = 0; i < a.length; i += 3) {
          if (Math.abs(a[i] - joint[0]) < 0.044 && Math.floor((a[i + 1] - joint[1] + 0.1) * 50) === band) high = Math.max(high, a[i + 2]);
        }
        return high;
      }
      for (let j = 2; j <= 8; j++) {
        const gap = profile(shell, j) - profile(pad, j);
        assert.ok(gap > 0.005 && gap < 0.055, name + ' pad band ' + j + ' clearance ' + gap);
      }
      const { skinIndex, skinWeight } = shell.userData.surface;
      for (const bone of ['thigh', 'shin']) assert.ok(skinIndex.some((b, i) => b === sk.index.get(bone + side) && skinWeight[i] > 0.1));
    }
    for (const t of [0.1, 0.35, 0.6, 0.85]) {
      player.livePose({ clip: 'run', t });
      for (const mesh of meshes.filter(m => m.name.includes('poleyn'))) assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    }
    player.dispose();
  });
}
