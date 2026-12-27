import './helpers/engine-by-name.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { finely, leads, PAPERS, PENCILS } from '../src/crosshatch.js';
import { inkOf } from '../src/print.js';
import { BARS, createScore, PARTS, ROUND, roundOf } from '../examples/crosshatch/src/score.js';
import { createDirector, SCENES } from '../examples/crosshatch/src/scenes.js';
import { moveAt, STRIKE } from '../examples/crosshatch/src/moves.js';

const numbers = (v, found = []) => { if (typeof v === 'number') found.push(v); else if (v && typeof v === 'object') Object.values(v).forEach((x) => numbers(x, found)); return found; };

test('every pencil and paper is a color the press can take, and a shader can leave a pencil out', () => {
  for (const hex of [...Object.values(PENCILS), ...Object.values(PAPERS).map((p) => p.paper)]) assert.ok(inkOf(hex).every((v) => v >= 0 && v <= 1), hex);
  assert.equal(leads().split('\n').length, 6); assert.ok(!/ORANGE/.test(leads(['orange'])));
});

test('a small page is drawn bigger than it is shown, and a big one as it is', () => {
  assert.equal(finely(640, 400), 2); assert.equal(finely(1920, 1080), 1440 / 1080); assert.equal(finely(3840, 2160), 1); assert.equal(finely(0, 0), 2);
});

test('a page is the same every time it is made from its seed, and another from another', () => {
  const list = (seed) => JSON.stringify(createScore(seed).between(0, 2 * ROUND)); assert.equal(list(4), list(4)); assert.notEqual(list(4), list(5));
});

test('what happens in a round is inside it and in order, and its end is left to be quiet', () => {
  for (const seed of [0, 1, 6]) for (const n of [0, 1, 3]) {
    const events = roundOf(n, seed); let last = n * ROUND; for (const e of events) { assert.ok(e.beat >= last && e.beat < (n + 1) * ROUND, `${e.kind} at ${e.beat}`); last = e.beat; }
    assert.ok(events.filter((e) => e.beat >= (n + 1) * ROUND - 4).length <= 3);
  }
});

test('cuts are on bar lines, and every scene of a round is one there is', () => {
  for (const seed of [0, 2, 5]) { const director = createDirector(createScore(seed)); let to = 0; for (const n of [0, 1, 2]) for (const s of director.reel(n)) { assert.ok(SCENES[s.name], s.name); assert.equal(s.from, to); assert.equal(s.from % 4, 0); to = s.from + s.long; } assert.equal(to, 3 * ROUND); }
  assert.equal(PARTS.at(-1)[2], BARS);
});

test('every scene can be planned at any beat, wide or tall, and he can be held at any of them', () => {
  for (const seed of [0, 1]) { const score = createScore(seed), director = createDirector(score); for (let beat = 0; beat < 2 * ROUND; beat += 0.25) {
    for (const tall of [false, true]) { const plan = director.plan(beat, { tall }); assert.ok(Object.values(plan).some(Array.isArray), plan.name); assert.ok(numbers(plan).every(Number.isFinite), `${plan.name} at ${beat}`); }
    assert.ok(numbers(moveAt(score, beat)).every(Number.isFinite), `him at ${beat}`);
  } }
});

test('his foot is down on every kick, and his hand is out on every snare he swings at', () => {
  for (const seed of [0, 3]) { const score = createScore(seed); for (const e of score.between(0, 2 * ROUND)) {
    if (e.kind === 'kick') assert.equal(moveAt(score, e.beat).foot[e.foot].up, 0, `kick at ${e.beat}`);
    // (The soft one that leads in is nobody's swing.)
    if (e.kind === 'snare' && e.force > 0.6) { const [x, y, z] = moveAt(score, e.beat)[e.hand].at; assert.ok(Math.hypot(Math.abs(x) - Math.abs(STRIKE[0]), y - STRIKE[1], z - STRIKE[2]) < 0.05, `snare at ${e.beat}: ${[x, y, z]}`); }
  } }
});
