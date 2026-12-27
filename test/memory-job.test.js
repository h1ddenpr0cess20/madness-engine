import assert from 'node:assert/strict';
import test from 'node:test';
import { BANK, hz, record } from '../examples/memory-job/src/band.js';
import { FIGHTS, makeFight, MOVES, partOf, read, tidy } from '../examples/memory-job/src/fights.js';
import { createScore } from '../examples/memory-job/src/score.js';
import { compose, MUSIC } from '../examples/memory-job/src/tune.js';
import { MOVES as KNOWN } from '../src/people/index.js';

const HOUR = 9000, landed = (score, to) => { score.sceneAt(to); return score.scenes.flatMap((s) => s.lands).filter((h) => h.kind === 'blow' && h.beat < to); };
const story = (score, n) => score.scenes.filter((s) => s.round.n === n).map((s) => `${s.name} ${s.swap ?? ''} ${s.shots.map((q) => `${q.cam}${q.hits.map((h) => h.by + h.move)}`)}`).join(' / ');

test('every blow is one the heroes know, in every fight', () => {
  for (const m of Object.keys(MOVES)) assert.ok(KNOWN.includes(m), `${m} is not a blow`);
  for (const f of FIGHTS) assert.deepEqual(makeFight(f).moves, f.moves, `${f.name} asks for something else`);
});

test('it goes on for an hour without a gap, and no round is like another', () => {
  for (const f of FIGHTS) {
    const score = createScore({ seed: 4, fight: partOf(makeFight(f)) }); score.sceneAt(HOUR); let end = 0;
    for (const s of score.scenes) { assert.equal(s.from, end); assert.equal((s.to - s.from) % 4, 0); end = s.to; for (const h of s.lands) assert.ok(h.beat >= s.from && h.beat < s.to, `${s.name} lands something outside itself`); }
    const rounds = new Set(score.scenes.map((s) => s.round.n)), told = new Set([...rounds].map((n) => story(score, n))); assert.ok(rounds.size > 50); assert.equal(told.size, rounds.size, `${f.name} is told the same way twice`);
    score.scenes.forEach((s, i) => { const next = score.scenes[i + 1]; if (next && s.name === next.name) assert.ok(s.name === 'bout' || s.name === 'cutup', `${s.name} twice running`); });
    if (!f.steps) { const hits = landed(score, HOUR); hits.forEach((h, i) => { if (i && hits[i - 1].by === h.by && h.scene.name !== 'pinwheel' && hits[i - 1].scene.name !== 'pinwheel') assert.notEqual(h.move, hits[i - 1].move, 'the same blow twice running'); }); }
  }
});

test('the same seed is the same fight, another is another, and either of them may win', () => {
  const tell = (seed) => { const s = createScore({ seed }); s.sceneAt(900); return [0, 1, 2, 3].map((n) => story(s, n)).join(); };
  assert.equal(tell(9), tell(9)); assert.notEqual(tell(9), tell(10));
  const s = createScore({ seed: 2 }); s.sceneAt(HOUR); assert.deepEqual([...new Set(s.scenes.map((q) => q.round.wins))].sort(), ['A', 'S']);
});

test('what is written on the grid is what lands, from the bar it is asked for', () => {
  assert.equal(tidy('j?x| cH'), 'j..cH...........'); assert.equal(read('................'), null);
  const score = createScore({ seed: 3 }); score.sceneAt(60); score.change(partOf(makeFight({ steps: 'j.c..H..S.......' })), 32, { same: true });
  const want = { 0: 'Ajab', 2: 'Across', 5: 'Shook', 8: 'Sside-kick' }, hits = landed(score, 600).filter((h) => h.beat >= 32 && ['bout', 'cutup', 'wide', 'giant', 'dark', 'fall'].includes(h.scene.name)); assert.ok(hits.length > 60);
  for (const h of hits) assert.equal(h.by + h.move, want[((h.beat - h.scene.round.from) % 8) * 2]);
  score.prune(500); assert.ok(score.sceneAt(500).from <= 500);
});

test('the music is written for as long as it is wanted, in notes the band has, and two rounds have two tunes', () => {
  for (const music of Object.keys(MUSIC)) {
    const score = createScore({ seed: 6 });
    for (let b = 0; b < 1200; b += 4) for (const [x, what, { n, k = 1 }] of compose(score, b, music)) { assert.ok(x >= b - 1e-6 && x < b + 4); assert.ok(BANK[what], `${what}?`); assert.ok(k > 0 && k < 3); if (BANK[what].from !== undefined) assert.ok(n > 18 && n < 104, `${music}: ${what} at ${n}`); }
  }
  const score = createScore({ seed: 6 }), tune = (n) => { const s = score.scenes.filter((q) => q.round.n === n && q.phase === 1 && !q.trick), { from } = s[0]; return compose(score, from, 'surf').filter(([, w]) => !/smack|whoosh|clack/.test(w)).map(([x, w, p]) => `${(x - from).toFixed(2)}${w}${p.n}`).join(); };
  score.sceneAt(1200); assert.notEqual(tune(0), tune(1)); assert.notEqual(tune(1), tune(2));
  // What lands is heard, and nothing else is, if that is all that is wanted.
  const first = score.scenes.find((s) => s.name === 'bout' && s.lands.some((h) => !h.air)), hit = first.lands.find((h) => !h.air), bar = Math.floor(hit.beat / 4) * 4;
  assert.ok(compose(score, bar, 'none').some(([x, w]) => w === 'smack' && x === hit.beat)); assert.ok(compose(score, bar, 'none').every(([, w]) => /smack|whoosh|clack|boom|rattle/.test(w)));
});

test('every note the band has is sound, not too loud, and in tune', () => {
  const RATE = 24000, bank = {}; record(RATE, (name, i, sides) => { (bank[name] ??= [])[i] = sides; });
  for (const [name, { takes }] of Object.entries(BANK)) { assert.equal(bank[name].length, takes.length); for (const [L, R] of bank[name]) { let most = 0; for (let i = 0; i < L.length; i++) most = Math.max(most, Math.abs(L[i]), Math.abs(R[i])); assert.ok(most > 0.05 && most < 1.3, `${name}: ${most}`); } }
  for (const name of ['guitar', 'bass', 'vibes']) BANK[name].takes.forEach((_, i) => {
    const n = BANK[name].from + i * BANK[name].by; if (n > 76) return; const [x] = bank[name][i], P = (RATE / hz(n)) * 4; let best = -1, at = 0;
    for (let lag = P * 0.97; lag < P * 1.03; lag += 0.05) { const k = Math.floor(lag), u = lag - k; let s = 0; for (let j = 4800; j < 12000; j++) s += x[j] * (x[j + k] * (1 - u) + x[j + k + 1] * u); if (s > best) { best = s; at = lag; } }
    assert.ok(Math.abs(1200 * Math.log2(P / at)) < 15, `${name} ${n} is ${(1200 * Math.log2(P / at)).toFixed(0)} cents out`);
  });
});
