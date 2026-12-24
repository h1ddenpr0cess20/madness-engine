import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createSpaceman, SPACEMAN_COLORS, SPACEMAN_GEAR, SPACEMAN_POSITIONS, SPACEMAN_TEAMS } from 'madness-engine/people';
import { createBaseballBat } from 'madness-engine/weapons';

const meshesOf = (it) => { const meshes = []; it.group.traverse((o) => { if (o.isMesh) meshes.push(o); }); return meshes; };
const sound = (it, when) => {
  for (const { name, geometry } of meshesOf(it)) {
    assert.ok(geometry.attributes.position.count > 0, `${when}: ${name} is empty`);
    for (const k of ['position', 'normal']) assert.ok(geometry.attributes[k].array.every(Number.isFinite), `${when}: ${name} has a broken ${k}`);
  }
};

test('teams and positions name only gear and colors that exist, and what is unknown is refused', async () => {
  for (const [team, colors] of Object.entries(SPACEMAN_TEAMS)) assert.deepEqual(Object.keys(colors).filter((k) => k !== 'Hair').sort(), Object.keys(SPACEMAN_COLORS).sort(), team);
  for (const { gear } of Object.values(SPACEMAN_POSITIONS)) for (const [k, v] of Object.entries(gear)) assert.ok(SPACEMAN_GEAR[k].includes(v), `${k} ${v}`);
  await assert.rejects(createSpaceman(GFX, { team: 'Martians' }), RangeError);
  await assert.rejects(createSpaceman(GFX, { gear: { Visor: 'Plaid' } }), RangeError);
});

for (const figure of ['male', 'female']) {
  test(`the ${figure} spaceman is whole in every choice of gear, and swings a bat`, async () => {
    const it = await createSpaceman(GFX, { figure });
    sound(it, 'at rest');
    for (const [k, values] of Object.entries(SPACEMAN_GEAR)) for (const v of [...values].reverse()) { it.setGear({ [k]: v }); assert.equal(it.gear[k], v); sound(it, `${k} ${v}`); }
    const bat = createBaseballBat(GFX);
    it.hold(bat);
    for (const t of [0, 0.3, 0.396, 0.62, 1]) { it.pose({ clip: 'attack', attack: 'swing', t }); sound(it, `swing ${t}`); }
    assert.equal(it.held('R'), bat);
    const glow = meshesOf(it).find((m) => m.name === 'pack lights').material;
    it.setColors({ Glow: '#00ff88' });
    assert.ok(glow.emissive.g > glow.emissive.r, 'what is lit is lit in its own color');
    const again = await createSpaceman(GFX, JSON.parse(JSON.stringify(it.design)));
    assert.deepEqual(again.design, it.design);
    it.dispose(); again.dispose();
  });
}
