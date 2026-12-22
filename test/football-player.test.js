import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer, FOOTBALL_COLORS, FOOTBALL_FIGURES, FOOTBALL_GEAR, FOOTBALL_POSITIONS, FOOTBALL_TEAMS } from 'madness-engine/people';
import { createFootball } from '../src/props/football.js';

const meshesOf = (player) => {
  const meshes = [];
  player.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  return meshes;
};
const named = (player, name) => meshesOf(player).filter((m) => m.visible && m.name === name);

function sound(player, when) {
  for (const { name, geometry } of meshesOf(player)) {
    const { position, normal } = geometry.attributes;
    assert.ok(position.count > 0, `${when}: ${name} is empty`);
    assert.equal(normal.count, position.count, `${when}: ${name}`);
    assert.ok(position.array.every(Number.isFinite), `${when}: ${name} has a point nowhere`);
    assert.ok(normal.array.every(Number.isFinite), `${when}: ${name} has a normal nowhere`);
    assert.ok(geometry.index.array.every((i) => i < position.count), `${when}: ${name} has a face of points it has not`);
  }
}

test('teams and positions name only gear and colors that exist, and what is unknown is refused', async () => {
  assert.deepEqual(FOOTBALL_FIGURES, ['male', 'female']);
  for (const [team, colors] of Object.entries(FOOTBALL_TEAMS)) assert.deepEqual(Object.keys(colors).sort(), Object.keys(FOOTBALL_COLORS).sort(), team);
  for (const [position, { gear }] of Object.entries(FOOTBALL_POSITIONS)) for (const [k, v] of Object.entries(gear)) assert.ok(FOOTBALL_GEAR[k].includes(v), `${position}: ${k} ${v}`);
  await assert.rejects(createFootballPlayer(GFX, { figure: 'robot' }), RangeError);
  await assert.rejects(createFootballPlayer(GFX, { team: 'Nobody' }), RangeError);
});

for (const figure of FOOTBALL_FIGURES) {
  test(`the ${figure} player is dressed, moves, and takes every position's build and gear`, async () => {
    const player = await createFootballPlayer(GFX, { figure, nameplate: 'Rivera' });
    assert.equal(player.design.nameplate, 'RIVERA');
    for (const piece of ['belt', 'pants', 'collar']) assert.ok(named(player, piece).length, piece);
    const belt = named(player, 'belt')[0].geometry.attributes.position.array, still = belt.slice();
    for (const clip of ['run', 'jump', 'knockdown', 'roundhouse']) {
      player.pose({ clip, time: player.duration(clip) * 0.47 });
      sound(player, clip);
    }
    assert.ok(belt.some((v, i) => Math.abs(v - still[i]) > 0.05), 'the gear goes with him');
    for (const position of Object.keys(FOOTBALL_POSITIONS)) {
      player.setPosition(position);
      sound(player, position);
      assert.equal(player.number, FOOTBALL_POSITIONS[position].number);
    }
    player.dispose();
  });
}

test('changes rebuild only what they touch, are refused whole, and survive saving', async () => {
  const player = await createFootballPlayer(GFX);
  const all = () => new Set(meshesOf(player));
  let before = all(), belt = named(player, 'belt')[0];

  player.setColors({ Belt: '#ABCDEF' });
  assert.equal(player.colors.Belt, '#abcdef');
  assert.equal(named(player, 'belt')[0].material.color.getHexString(), 'abcdef');
  assert.deepEqual(all(), before, 'dyed as they are');

  player.setGear({ Gloves: 'None' });
  assert.notDeepEqual(all(), before);
  assert.equal(named(player, 'belt')[0], belt, 'the belt has nothing to do with the gloves');

  for (const [k, values] of Object.entries(FOOTBALL_GEAR)) {
    if (['Jersey', 'Jersey stripes', 'Pads'].includes(k)) continue;
    player.setGear({ [k]: values.at(-1) });
  }
  sound(player, 'the last of each');
  player.setGear({ Jersey: 'None', Pads: 'Skill' });
  sound(player, 'bare pads');

  const design = player.design;
  before = all();
  for (const patch of [
    { gear: { Helmet: 'Straw' } }, { gear: { Gloves: 'Full', Hat: 'Gloss' } }, { colors: { Belt: 'red' } }, { colors: { Cape: '#000000' } },
    { number: 100 }, { number: 1.5 }, { nameplate: 'FAR TOO LONG A NAME' }, { features: { Muscle: 9 } }, { figure: 'female' },
    { number: 5, gear: { Helmet: 'Matte' }, eyes: 'plaid' }, { cape: true },
  ]) assert.throws(() => player.customize(patch), RangeError, JSON.stringify(patch));
  assert.throws(() => player.setGear(null), TypeError);
  assert.throws(() => player.setTeam('toString'), RangeError);
  assert.throws(() => player.setPosition('Goalkeeper'), RangeError);
  assert.deepEqual(player.design, design);
  assert.deepEqual(all(), before);

  const again = await createFootballPlayer(GFX, JSON.parse(JSON.stringify(design)));
  assert.deepEqual(again.design, design);
  assert.deepEqual(meshesOf(again).map((m) => [m.name, m.geometry.attributes.position.count]).sort(), meshesOf(player).map((m) => [m.name, m.geometry.attributes.position.count]).sort());
  again.dispose();

  player.reset();
  assert.deepEqual(player.design, player.defaults);
  player.dispose();
});

test('he holds a football, and is gone when disposed of', async () => {
  const player = await createFootballPlayer(GFX), scene = new GFX.Group(), ball = createFootball(GFX);
  scene.add(player.group);
  player.hold(ball);
  player.pose({ clip: 'idle' });
  assert.ok(player.held('R'));
  player.release('R');
  assert.ok(!player.held('R'));
  player.dispose();
  assert.ok(!scene.children.includes(player.group));
});
