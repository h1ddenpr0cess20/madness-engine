import assert from 'node:assert/strict';
import test from 'node:test';
import { BEATS, beatsOf, createScore, LENGTH, SCENES, SECOND } from '../examples/day-off/src/score.js';
import { TAPES } from '../examples/day-off/src/tapes.js';

const evening = (seed, beats) => { const score = createScore({ seed }), scenes = []; for (let b = 0; b < beats;) { const at = score.sceneAt(b); scenes.push(at); b = at.to; } return scenes; };
const plain = (scenes) => JSON.stringify(scenes, (key, v) => (key === 'scene' ? undefined : v));

test('an evening is the same every time it is made from the same seed, and another from another', () => {
  assert.equal(plain(evening(7, 200)), plain(evening(7, 200))); assert.notEqual(plain(evening(7, 200)), plain(evening(8, 200)));
});

test('scenes follow one another with no gap, on bar lines, and what is heard in one is inside it', () => {
  for (const seed of [0, 3, 7]) { let last = 0; for (const at of evening(seed, 400)) {
    assert.equal(at.from, last); assert.equal(at.from % BEATS, 0, `${at.name} comes in on a bar`); last = at.to;
    for (const e of at.lands) assert.ok(e.beat >= at.from - 1e-6 && e.beat < at.to, `${e.kind} in ${at.name}`);
  } }
});

test('every chore gets done, and after it he sits down', () => {
  const made = evening(0, LENGTH); assert.equal(made.at(-1).to, LENGTH); assert.equal(made.at(-1).name, 'rest'); assert.deepEqual(new Set(made.map((s) => s.name)), new Set(Object.keys(SCENES)));
});

test('asking for another evening starts one there, at the dishes', () => {
  const score = createScore({ seed: 2 }); score.sceneAt(10); score.skip(12); const at = score.sceneAt(12); assert.equal(at.from, 12); assert.equal(at.name, 'stare'); for (const e of score.near(6, 6)) assert.ok(e.beat < 12 || e.beat >= at.from);
});

test('there are tapes to play, each with a name of its own', () => { assert.ok(TAPES.length > 2); assert.equal(new Set(TAPES.map((t) => t.name)).size, TAPES.length); });

test('the reel is under forty seconds, begins with the couch over his head, and what is heard in it is inside its scenes', () => {
  const beats = beatsOf('reel'), score = createScore({ cut: 'reel' }), scenes = []; for (let b = 0; b < beats; b = scenes.at(-1).to) scenes.push(score.sceneAt(b));
  assert.equal(scenes.at(-1).to, beats); assert.ok(beats * SECOND < 40); assert.equal(scenes[0].name, 'couch'); assert.equal(scenes.at(-1).name, 'trash');
  for (const at of scenes) for (const e of at.lands) assert.ok(e.beat >= at.from && e.beat < at.to, `${e.kind} in ${at.name}`);
});
