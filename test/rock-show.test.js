import assert from 'node:assert/strict';
import test from 'node:test';
import { FORM, FORM_LENGTH } from '../src/music/theory.js';
import { rigOf, LAMPS } from '../examples/rock-show/src/rig.js';
import { createDirector, SCENES, SONG } from '../examples/rock-show/src/scenes.js';
import { createScore } from '../examples/rock-show/src/score.js';
import { VENUES } from '../examples/rock-show/src/venues.js';

const scores = VENUES.map((v) => createScore(v));

test('there are the thirty venues of the three games, and the drums of every one of their songs are heard', () => {
  assert.equal(VENUES.length, 30);
  for (const { events, venue } of scores) {
    const n = (...kinds) => events.filter((e) => kinds.includes(e.kind)).length;
    assert.ok(n('kick') > 100, `${venue.id}: ${n('kick')} kicks`); assert.ok(n('snare', 'rim', 'brush') > 50, `${venue.id}: snares`); assert.ok(n('crash') >= 8, `${venue.id}: crashes`);
    assert.ok(events.every((e) => e.beat >= 0 && e.beat < FORM_LENGTH * 4 && e.level > 0), venue.id);
  }
});

test('the drums are heard where the band plays them', () => {
  const { events } = scores[VENUES.findIndex((v) => v.id === 'stadium')], bar = (kind) => events.filter((e) => e.kind === kind && e.beat >= 16 && e.beat < 20).map((e) => e.beat - 16);
  assert.deepEqual(bar('kick'), [0, 1, 2, 3]); assert.deepEqual(bar('snare'), [1, 3]); assert.deepEqual(bar('crash'), [0]);
});

test('he is off the ground just before a slam, and down on the beat of it', () => {
  for (const s of scores) for (const d of s.downs) {
    assert.ok(Math.abs(s.pose(d.beat).y) < 0.07, `${s.venue.id} ${d.beat}: ${s.pose(d.beat).y}`);
    if (d.beat > 0) assert.ok(s.pose(d.beat - 0.4).y > 0.1, `${s.venue.id} ${d.beat}: still down`);
  }
});

test('no scene comes twice in a song, every part is filled, and no two pictures are from the same place', () => {
  const names = SONG.flat(); assert.equal(new Set(names).size, names.length); assert.deepEqual([...names].sort(), Object.keys(SCENES).sort());
  SONG.forEach((part, i) => assert.equal(part.reduce((n, name) => n + SCENES[name].bars, 0), FORM[i][1], FORM[i][0]));
  for (const score of scores) {
    const director = createDirector({ score }), cuts = director.cuts(FORM_LENGTH * 4), seen = new Set();
    for (const b of cuts) { const { view } = director.plan(b + 0.01, { pose: score.pose(b + 0.01) }); for (const v of [...view.at, ...view.look, view.fov, view.roll, view.x, view.y, view.k]) assert.ok(Number.isFinite(v)); const key = [...view.at, view.x, view.y, view.k].map((v) => v.toFixed(2)).join(); assert.ok(!seen.has(key), `${score.venue.id}: ${key} twice`); seen.add(key); }
    assert.ok(seen.size > 40);
  }
});

test('later laps have the same scenes in another order', () => {
  const director = createDirector({ score: scores[0] }), lap = (n) => { const out = []; for (let b = n * 208; b < (n + 1) * 208;) { const s = director.sceneAt(b); out.push(s.name); b = s.to; } return out; };
  assert.notDeepEqual(lap(0), lap(1)); assert.deepEqual([...lap(0)].sort(), [...lap(1)].sort());
});

test('every cue lights him in every venue, with no more lamps than are drawn', () => {
  const view = { at: [0, 0, 4], look: [0, 0, 0], fov: 40, roll: 0 };
  for (const score of scores) for (const [name, { cue }] of Object.entries(SCENES)) {
    if (!cue) continue;
    const { lamps } = rigOf({ cue, venue: score.venue, score, beat: 50, t: 0.5, view, at: [0, 0, 0] });
    assert.ok(lamps.length > 0 && lamps.length <= LAMPS, name); assert.ok(lamps.every((l) => [...l.at, ...l.dir, ...l.color].every(Number.isFinite)), `${score.venue.id} ${name}`);
  }
});
