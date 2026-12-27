import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTS, DEFENSES, landing, makeDefense, partOf, read, STEPS, tidy } from '../examples/past-due/src/defenses.js';
import { BEATS, createScore, cutsOf, HITS, isFight, REEL_LENGTH } from '../examples/past-due/src/score.js';

const make = (n = 0, seed = 5, more) => createScore({ seed, defense: partOf(DEFENSES[n]), ...more });
/** Scenes with no gap between them, what lands in each inside it and in order, and no cut twice. */
function sound(score, what = '') {
  let last = score.scenes[0].from;
  for (const s of score.scenes) {
    assert.equal(s.from, last, `${what} ${s.name} at ${s.from}`); assert.ok(s.to > s.from, `${what} ${s.name}`); last = s.to; let was = -1;
    for (const e of s.lands) { assert.ok(e.beat >= s.from && e.beat < s.to && e.beat >= was, `${what} ${e.kind} at ${e.beat} in ${s.name}`); was = e.beat; }
    const cuts = cutsOf(s); for (let i = 1; i < cuts.length; i++) assert.ok(cuts[i] > cuts[i - 1]);
  }
}

test('a siege has no end, and every seed and defense is sound', () => {
  for (let n = 0; n < DEFENSES.length; n++) for (const seed of [1, 2, 77]) { const score = make(n, seed); score.sceneAt(1200); assert.ok(score.scenes.at(-1).to > 1200); sound(score, `${DEFENSES[n].name} ${seed}`); for (const s of score.scenes) assert.equal(s.from % BEATS, 0); }
});

test('it does not come round again: no two waves are the same, and the same seed is the same siege', () => {
  const says = (score) => { score.sceneAt(1500); const waves = new Map(); for (const s of score.scenes) waves.set(s.wave.n, `${waves.get(s.wave.n) ?? ''} ${s.name}${s.lands.map((e) => `${e.act ?? e.kind}${e.beat - s.wave.from}`)}`); return [...waves.values()].slice(0, -1); };
  const waves = says(make(0, 9)); assert.ok(waves.length >= 10); assert.equal(new Set(waves).size, waves.length); assert.deepEqual(says(make(0, 9)), waves); assert.notDeepEqual(says(make(0, 10)), waves);
});

test('no scene is cut to itself', () => { const score = make(0, 3); score.sceneAt(1500); score.scenes.reduce((a, b) => { assert.notEqual(a.name, b.name, `at ${b.from}`); return b; }); });

test('what he owes only ever goes up, also through what he is told to do', () => {
  const score = make(); let was = 0;
  for (let b = 0; b <= 300; b += 0.1) { if (Math.abs(b % 13) < 0.05) score.strike('hook', Math.ceil(b + 1)); if (Math.abs(b - 90) < 0.05) score.slam(92); const now = score.owed(b); assert.ok(Number.isSafeInteger(now) && now > was, `at ${b}`); was = now; }
});

test('he does what he is told, when he is told, in whatever scene that is', () => {
  for (const act of Object.keys(ACTS)) for (let beat = 0.5; beat < 130; beat += 3.5) {
    const score = make(0, 4); score.sceneAt(beat + 8); const at = score.strike(act, beat), e = score.near(at, 0.01).find((q) => q.act === act);
    assert.ok(e?.asked, `${act} at ${beat}`); assert.ok(at - beat <= 2); assert.ok(isFight(e.scene.name)); assert.equal(score.near(at, 0.01).length, 1); assert.equal(score.sceneAt(at), e.scene); sound(score, `${act} ${beat}`);
  }
});

test('one after another he does them all, and nothing of his own between', () => {
  const score = make(0, 6), acts = ['shot', 'jab', 'cross', 'hook', 'swing', 'uppercut']; acts.forEach((act, i) => score.strike(act, 30 + i / 2));
  assert.deepEqual(score.near(31.25, 1.3).filter((e) => HITS.includes(e.kind)).map((e) => e.act), acts); sound(score);
});

test('he comes down on them when he is told to, and the next wave is on the bar', () => {
  for (const beat of [3, 41.5, 60]) { const score = make(0, 8); assert.equal(score.slam(beat), beat); assert.equal(score.sceneAt(beat).name, 'blast'); assert.equal(score.sceneAt(beat + 1).lands[0].kind, 'blast'); assert.equal(score.slam(beat + 1), null); score.sceneAt(beat + 200); sound(score); for (const s of score.scenes) if (s.from > beat) assert.equal(s.from % BEATS, 0); }
});

test('his orders are kept to, bar after bar, and changed at a bar', () => {
  const score = createScore({ seed: 2, defense: partOf(makeDefense({ steps: 'g...c.......u...' })) }); score.sceneAt(300);
  for (const s of score.scenes.filter((q) => isFight(q.name))) for (const e of s.lands) assert.equal({ 0: 'shot', 2: 'cross', 6: 'uppercut' }[(e.beat - s.wave.from) % 8], e.act);
  const before = score.scenes.filter((s) => s.to <= 40).map((s) => s.name); score.change(partOf(makeDefense({ steps: 'b.......' })), 40, { same: true }); score.sceneAt(160); sound(score);
  assert.deepEqual(score.scenes.filter((s) => s.to <= 40).map((s) => s.name).slice(0, before.length), before); assert.ok(score.near(60, 8).filter((e) => HITS.includes(e.kind)).every((e) => e.act === 'swing'));
});

test('a blow is felt when it lands and not before, and is counted once, also when the past is forgotten', () => {
  const score = make(1, 3); score.sceneAt(80); const e = score.scenes.flatMap((s) => s.lands).find((q) => q.kind === 'shot');
  assert.equal(score.feel(['shot'], e.beat - 0.01, 0.1), 0); assert.equal(score.feel(['shot'], e.beat, 0.1), 1); assert.equal(score.count(['shot'], e.beat - 0.01), 0); assert.equal(score.count(['shot'], e.beat + 0.45), 1);
  score.sceneAt(1000); const [n, owed] = [score.count(['shot'], 990), score.owed(990)]; score.prune(990); assert.ok(score.scenes[0].from > 0); assert.equal(score.count(['shot'], 990), n); assert.equal(score.owed(990), owed);
});

test('the reel is the length it says, and starts with the gun', () => { const score = make(0, 1, { cut: 'reel' }); score.sceneAt(REEL_LENGTH - 1); assert.equal(score.sceneAt(0).name, 'barrel'); assert.equal(score.sceneAt(REEL_LENGTH - 0.1).name, 'after'); assert.equal(score.sceneAt(REEL_LENGTH - 0.1).to, REEL_LENGTH); assert.ok(REEL_LENGTH / 2 <= 40); sound(score); });

test('orders are read from anything, and made safe', () => {
  assert.equal(tidy('G|x g').length, STEPS); assert.equal(tidy('gjchursb'), 'gjchursb........'); assert.equal(read(''), null); assert.equal(read('g').bars, 1); assert.equal(read('.........g').bars, 2);
  assert.deepEqual(makeDefense(null), { name: 'Untitled', bpm: 120, ways: ['mixed'], steps: '' }); assert.equal(makeDefense({ bpm: 9999, ways: ['constructor'], steps: 7 }).bpm, 150);
  for (const d of DEFENSES) assert.deepEqual(makeDefense(d), { name: d.name, bpm: d.bpm, ways: d.ways, steps: d.steps }); assert.equal(landing('jab', 3).kind, 'blow');
});
