import assert from 'node:assert/strict';
import test from 'node:test';
import { HOLDS, LANE, SHOULDER, SWORD, unit } from '../examples/full-tilt/src/holds.js';
import { BEATS, beatsOf, createScore, LENGTH, SCENES, SECOND } from '../examples/full-tilt/src/score.js';
import { MEET, PACE, STRUCK, tilt } from '../examples/full-tilt/src/tilt.js';

const film = (seed, beats, cut) => { const score = createScore({ seed, cut }), scenes = []; for (let b = 0; b < beats;) { const at = score.sceneAt(b); scenes.push(at); b = at.to; } return scenes; };
/** Where on the road the edge of his sword is, `d` up it from his fist, with his machine upright. */
function edgeOf(name, him, d) {
  const dir = unit(him.hold.dir), edge = unit(him.hold.edge), p = SHOULDER[name].map((v, i) => v + him.hold.from[i] + dir[i] * d + edge[i] * SWORD.half), c = Math.cos(him.heading), s = Math.sin(him.heading);
  return [him.x + p[0] * c + p[2] * s, p[1], him.z - p[0] * s + p[2] * c];
}
const near = (a, b, by, what) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < by, `${what}: ${a} and ${b}`));

test('the blades meet edge to edge, on the blade of each, at the moment they are heard to', () => {
  const at = tilt(0); assert.ok(STRUCK + SWORD.fist > SWORD.from && STRUCK + SWORD.fist < SWORD.to);
  for (const name of ['black', 'white']) { assert.ok(Math.abs(at[name].lean) < 1e-9); near(edgeOf(name, at[name], STRUCK), MEET, 0.002, name); }
});

test('they come from either end of the road, in lanes of their own, right hand to right hand', () => {
  const a = tilt(-1), b = tilt(1); assert.ok(a.black.z < -PACE / 2 && a.white.z > PACE / 2 && b.black.z > PACE / 2 && b.white.z < -PACE / 2);
  for (const t of [a, b]) { assert.equal(t.black.x, LANE); assert.equal(t.white.x, -LANE); }
});

test('no hold stretches his arm to its end, or folds it up', () => { for (const [name, h] of Object.entries(HOLDS)) { const far = Math.hypot(...h.from); assert.ok(far > 0.25 && far < 0.5, `${name}: ${far}`); } });

test('a tilt is the same every time it is made from the same seed, and another from another', () => {
  const plain = (scenes) => scenes.map((s) => [s.name, s.from, s.seed, ...s.lands.map((e) => e.beat)].join());
  assert.deepEqual(plain(film(7, 200)), plain(film(7, 200))); assert.notDeepEqual(plain(film(7, 200)), plain(film(8, 200)));
});

test('scenes follow one another with no gap, on bar lines, and what is heard in one is inside it', () => {
  for (const [seed, cut] of [[0, 'film'], [0, 'reel'], [3], [7]]) { let last = 0; for (const at of film(seed, 400, cut)) {
    assert.equal(at.from, last); assert.equal(at.from % BEATS, 0, `${at.name} comes in on a bar`); last = at.to;
    for (const e of at.lands) assert.ok(e.beat >= at.from - 1e-6 && e.beat < at.to, `${e.kind} in ${at.name}`);
  } }
});

test('every tilt has one clash in it, with a breath before it and quiet after', () => {
  for (const seed of [0, 2, 9]) { const names = film(seed, 500).map((s) => s.name); names.forEach((n, i) => { if (n !== 'clash') return; assert.equal(names[i - 1], 'breath'); if (i + 3 < names.length) assert.ok(names.slice(i, i + 4).includes('silence')); }); assert.ok(names.filter((n) => n === 'clash').length > 2); }
  for (const s of film(1, 600)) assert.ok(SCENES[s.name]);
});

test('the film and the reel each end on the next tilt beginning, the reel in under forty seconds', () => {
  for (const [cut, beats] of [['film', LENGTH], ['reel', beatsOf('reel')]]) { const made = film(0, beats, cut); assert.equal(made.at(-1).to, beats); assert.equal(made.at(-1).name, 'again'); }
  assert.ok(beatsOf('reel') * SECOND < 40);
});
