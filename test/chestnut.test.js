import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from '../src/gfx/index.js';
import { BOWS, CLIPS, DANCES, MOVES, STANCES, createChestnut, chestnutPortrait } from '../src/people/index.js';
import { BONES } from '../src/people/chestnut/data.js';
import { BONES as INK } from '../src/people/ink/data.js';
import { createKatana } from '../src/weapons/katana.js';

test('Chestnut keeps the ink skeleton, with pivots fitted to his own face', () => {
  const names = (a) => a.map(([name, parent]) => [name, parent]);
  assert.deepEqual(names(BONES), names(INK));
  for (const [i, [name, , at]] of INK.entries()) {
    if (!/^(eye|jaw|lip|tongue|brow|lid)/.test(name)) assert.deepEqual(BONES[i][2], at);
  }
  const actor = createChestnut(GFX);
  for (const { data: d } of actor.parts) {
    assert.ok(d.count > 0 && d.count < 65536);
    assert.ok(d.index.every((i) => i < d.count), d.name);
    assert.ok(d.skinIndex.every((i) => i < BONES.length), d.name);
    for (let j = 0; j < d.count * 4; j += 4) {
      const w = d.skinWeight;
      assert.ok(Math.abs(w[j] + w[j + 1] + w[j + 2] + w[j + 3] - 1) < 0.0001, d.name);
    }
  }
});

test('Chestnut poses every movement family and can transition from a held pose', () => {
  const actor = createChestnut(GFX);
  const poses = [
    ...CLIPS.map((clip) => ({ clip })),
    ...MOVES.map((attack) => ({ clip: 'attack', attack })),
    ...STANCES.map((stance) => ({ clip: 'stance', stance })),
    ...DANCES.map((dance) => ({ clip: 'dance', dance })),
    ...Object.keys(BOWS).map((bow) => ({ clip: 'bow', bow })),
  ];
  for (const pose of poses) {
    actor.pose({ ...pose, time: 0.31, t: 0.47 });
    assert.ok(actor.skeleton.matrices.every(Number.isFinite), JSON.stringify(pose));
  }
  actor.pose({ clip: 'idle', adjust: chestnutPortrait });
  for (const p of actor.parts) assert.ok(p.position.array.every(Number.isFinite), p.name);
  actor.freeze();
  actor.pose({ clip: 'run', from: 'frozen', time: 0.2, mix: 0.5 });
  const sword = createKatana(GFX);
  actor.hold(sword, { hand: 'R' });
  actor.pose({ clip: 'attack', attack: 'slash', t: 0.57 });
  assert.ok(actor.held('R'));
  actor.release('R');
  assert.ok(!actor.held('R'));
});

test('Blink, speech and expression move the lids, lips and tongue independently of the glasses', () => {
  const actor = createChestnut(GFX), k = actor.skeleton;
  actor.pose({ clip: 'idle', time: 1.07 });
  for (const key of ['eyeL', 'lidUpR', 'lidLowL']) assert.ok(k.bone(key).scale[1] < 0.05);
  actor.pose({ clip: 'yell', time: 0.28 });
  assert.ok(k.bone('jaw').rot[0] > 0);
  assert.ok(k.bone('lipUpper').move[1] > 0);
  assert.ok(k.bone('tongue').move[1] > 0);
  assert.ok(k.bone('browR').move[1] < 0);
  const glasses = actor.parts.find((p) => p.name === 'spectacles');
  for (let i = 0; i < glasses.data.count; i++) assert.equal(glasses.data.skinIndex[i * 4], k.index.get('head'));
});

test('Chestnut gathers the hem and lifts the tail while kneeling, then returns to the portrait', () => {
  const actor = createChestnut(GFX);
  const mesh = (name) => actor.parts.find((p) => p.name === name).position.array;
  const portrait = () => actor.pose({ clip: 'idle', adjust: chestnutPortrait });
  portrait();
  const before = ['shirt', 'shirt placket', 'tail', 'tail locks'].map((name) => [name, mesh(name).slice()]);
  actor.pose({ clip: 'stance', stance: 'seiza' });
  const bottom = (name) => Math.min(...mesh(name).filter((_, i) => i % 3 === 1));
  // The dock is lower than the toes but between them. Check the actual
  // vertex positions, including the swept tips beyond the shoe backs.
  const tail = mesh('tail');
  for (const side of ['left', 'right']) {
    const sole = mesh('sole ' + side);
    let gap2 = Infinity;
    for (let i = 0; i < tail.length; i += 3) {
      for (let j = 0; j < sole.length; j += 3) {
        const dx = sole[j] - tail[i], dy = sole[j + 1] - tail[i + 1], dz = sole[j + 2] - tail[i + 2];
        gap2 = Math.min(gap2, dx * dx + dy * dy + dz * dz);
      }
    }
    assert.ok(gap2 > 0.012 ** 2, side);
  }
  const hem = bottom('shirt') - actor.point('hips', actor.skeleton.pivots[actor.skeleton.index.get('hips')])[1];
  assert.ok(hem > 0);
  portrait();
  for (const [name, positions] of before) assert.deepEqual(mesh(name), positions, name);
});
