import assert from 'node:assert/strict';
import test from 'node:test';
import { BEATS, count, CUTS, EVENTS, feel, LENGTH, owed, SCENES, sceneAt, SECONDS } from '../examples/past-due/src/score.js';

test('scenes follow one another with no gap, on bar lines, and what lands in one is inside it', () => {
  let last = 0;
  for (const at of SCENES) { assert.equal(at.from, last); assert.equal(at.from % BEATS, 0, at.name); last = at.to; for (const e of at.lands) assert.ok(e.beat >= at.from && e.beat < at.to, `${e.kind} in ${at.name}`); }
  assert.equal(last, LENGTH); assert.equal(SECONDS, 60);
});

test('it is cut in order, never on the same moment twice', () => { for (let i = 1; i < CUTS.length; i++) assert.ok(CUTS[i] > CUTS[i - 1], `the cut at ${CUTS[i]}`); });

test('what he owes only ever goes up', () => { let was = 0; for (let b = 0; b <= LENGTH; b += 0.05) { const now = owed(b); assert.ok(Number.isSafeInteger(now) && now > was, `at ${b}`); was = now; } });

test('it has an end: his lights go off, the till rings, and past that it stays where it is', () => {
  assert.deepEqual(EVENTS.slice(-2).map((e) => e.kind), ['off', 'ring']); assert.equal(sceneAt(LENGTH).name, 'dark'); assert.equal(sceneAt(LENGTH * 3).name, 'dark');
});

test('a blow is felt when it lands and not before, and is counted once', () => {
  const e = EVENTS.find((q) => q.kind === 'kick'); assert.equal(feel(['kick'], e.beat - 0.01, 0.1), 0); assert.equal(feel(['kick'], e.beat, 0.1), 1); assert.ok(feel(['kick'], e.beat + 2, 0.1) < 0.01);
  assert.equal(count(['kick'], e.beat - 0.01), 0); assert.equal(count(['kick'], LENGTH), 1);
});
