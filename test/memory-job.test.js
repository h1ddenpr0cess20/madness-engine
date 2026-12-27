import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudio, hz } from '../examples/memory-job/src/band.js';
import { allCuts, BEAT, HITS, LENGTH, SCENES, sceneAt } from '../examples/memory-job/src/score.js';
import { record } from '../examples/memory-job/src/tune.js';
import { MOVES } from '../src/people/index.js';

const RATE = 12000;

test('nobody throws the same blow twice, and each is one the heroes know', () => {
  const moves = HITS.filter((h) => h.move).map((h) => h.move);
  assert.ok(moves.length >= 18); assert.equal(new Set(moves).size, moves.length, 'a blow is thrown twice');
  for (const m of moves) assert.ok(MOVES.includes(m), `${m} is not a blow`);
});

test('the scenes follow one another without a gap, and are cut in order', () => {
  SCENES.forEach((s, i) => { assert.ok(s.to > s.from); assert.equal(s.to, SCENES[i + 1]?.from ?? LENGTH); });
  assert.equal(new Set(SCENES.map((s) => s.name)).size, SCENES.length); assert.equal(sceneAt(0).name, 'slot'); assert.equal(sceneAt(LENGTH - 0.01).name, 'coda');
  const cuts = allCuts(); cuts.forEach((c, i) => assert.ok(i === 0 || c > cuts[i - 1], `the cut at ${c} is out of order`));
  HITS.forEach((h, i) => assert.ok(h.beat < LENGTH && (i === 0 || h.beat > HITS[i - 1].beat), `the hit at ${h.beat} is out of order`));
});

test('the band holds its breath before the last blow, which is the loudest thing in it, and never clips', () => {
  const [L, R] = record(RATE), sp = BEAT * RATE;
  const loud = (from, to) => { let e = 0; const a = Math.round(from * sp), b = Math.round(to * sp); for (let i = a; i < b; i++) e += L[i] ** 2 + R[i] ** 2; return 10 * Math.log10(e / (b - a) / 2 + 1e-9); };
  assert.ok(L.length >= LENGTH * sp); assert.ok(L.every(Number.isFinite) && R.every(Number.isFinite));
  assert.ok(L.every((v) => Math.abs(v) < 0.95) && R.every((v) => Math.abs(v) < 0.95), 'it clips');
  const last = loud(116, 117); for (let b = 0; b < LENGTH; b++) if (b !== 116) assert.ok(loud(b, b + 1) < last, `beat ${b} is louder than the last blow`);
  assert.ok(loud(115.7, 115.95) < last - 15, 'nothing is held back for it'); assert.ok(loud(45, 47) < loud(40, 44) - 12, 'he catches it in no silence');
});

test('the guitar is in tune', () => {
  for (const n of [40, 52, 64, 76]) {
    const S = createStudio(48000, 2), P = 48000 / hz(n); S.guitar(0, n, 1.5, 1, { wet: 0 }); const g = S.bus.guitar[0]; let best = 0, at = 0;
    for (let lag = P * 7.6; lag < P * 8.4; lag += 0.25) { let s = 0; const k = Math.floor(lag), u = lag - k; for (let i = 9600; i < 19200; i++) s += g[i] * (g[i + k] * (1 - u) + g[i + k + 1] * u); if (s > best) { best = s; at = lag / 8; } }
    assert.ok(Math.abs(1200 * Math.log2(P / at)) < 5, `${n} is ${1200 * Math.log2(P / at)} cents out`);
  }
});
