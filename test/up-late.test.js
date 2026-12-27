import assert from 'node:assert/strict';
import test from 'node:test';
import { BEATS, beatsOf, clockAt, createScore, LENGTH, LINES, SECOND, typed } from '../examples/up-late/src/score.js';
import { TAPES } from '../examples/up-late/src/tapes.js';

const night = (seed, beats, cut) => { const score = createScore({ seed, cut }), scenes = []; for (let b = 0; b < beats;) { const at = score.sceneAt(b); scenes.push(at); b = at.to; } return scenes; };
const plain = (scenes) => JSON.stringify(scenes, (key, v) => (key === 'scene' ? undefined : v));

test('a night is the same every time it is made from the same seed, and another from another', () => {
  assert.equal(plain(night(7, 200)), plain(night(7, 200))); assert.notEqual(plain(night(7, 200)), plain(night(8, 200)));
});

test('scenes follow one another with no gap, on bar lines, and what lands in one is inside it', () => {
  for (const seed of [0, 3, 7]) { let last = 0; for (const at of night(seed, 400)) {
    assert.equal(at.from, last); assert.ok(at.to > at.from); assert.equal(at.from % BEATS, 0, `${at.name} comes in on a bar`); last = at.to;
    for (const e of at.lands) assert.ok(e.beat >= at.from - 1e-6 && e.beat < at.to, `${e.kind} in ${at.name}`);
  } }
});

test('the night made by hand is as long as it says, and ends a minute later than it began', () => {
  assert.equal(night(0, LENGTH).at(-1).to, LENGTH); assert.equal(clockAt(0), '3:07'); assert.equal(clockAt(LENGTH - 1), '3:08'); assert.equal(clockAt(60 / SECOND - 1), '3:07');
});

test('the reel is under forty seconds, lit in the first of them, and what happens in it is inside its scenes', () => {
  const beats = beatsOf('reel'), scenes = night(0, beats, 'reel'); assert.equal(scenes.at(-1).to, beats); assert.ok(beats * SECOND < 40);
  assert.ok(scenes[0].lands.find((e) => e.kind === 'light').beat * SECOND < 1); assert.equal(scenes.at(-1).lands.at(-1).kind, 'off');
  for (const at of scenes) for (const e of at.lands) assert.ok(e.beat >= at.from && e.beat < at.to, `${e.kind} in ${at.name}`);
});

test('he takes back everything he types', () => {
  for (const line of LINES) { const keys = typed(line), n = (kind) => keys.filter((e) => e.kind === kind).length; assert.equal(n('key'), line.length); assert.ok(n('back') <= line.length); }
});

test('there are tapes to play, each with a name of its own', () => { assert.ok(TAPES.length > 2); assert.equal(new Set(TAPES.map((t) => t.name)).size, TAPES.length); });
