/** Deadhead: it never comes round again, everybody gets a turn, and the same seed is the same night. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { CAST, pageOf, TURN, whoHas } from '../examples/deadhead/src/roster.js';
import { dealScenes } from '../examples/deadhead/src/scenes.js';
import { createScore } from '../examples/deadhead/src/score.js';

const turnsOf = (seed, n) => {
  const score = createScore(seed, (turn) => whoHas(seed, turn));
  return Array.from({ length: n }, (_, turn) => {
    const who = whoHas(seed, turn), from = turn * TURN * 4;
    return { who, page: pageOf(seed, turn), scenes: dealScenes(seed, turn, CAST[who].kind), music: JSON.stringify(score.between(from, from + TURN * 4).map((e) => ({ ...e, beat: e.beat - from }))) };
  });
};

test('no turn is played twice, and the same seed deals the same', () => {
  const turns = turnsOf(4711, 300);
  assert.equal(new Set(turns.map((t) => t.music)).size, turns.length);
  assert.deepEqual(turnsOf(4711, 40), turns.slice(0, 40));
  assert.notDeepEqual(turnsOf(4712, 40).map((t) => t.who), turns.slice(0, 40).map((t) => t.who));
});

test('all of the cast have a turn before anybody has a second, and each turn is filled', () => {
  const turns = turnsOf(3, CAST.length * 6);
  for (let round = 0; round < 6; round++) assert.equal(new Set(turns.slice(round * CAST.length, (round + 1) * CAST.length).map((t) => t.who)).size, CAST.length);
  turns.forEach((t, i) => {
    assert.equal(t.scenes.reduce((sum, [, bars]) => sum + bars, 0), TURN);
    if (i) { assert.notEqual(t.who, turns[i - 1].who); assert.notEqual(t.page.paper, turns[i - 1].page.paper); }
  });
});
