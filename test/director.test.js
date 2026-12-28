import assert from 'node:assert/strict';
import test from 'node:test';
import { createDirector, gathering, SHOTS, shotAt } from '../src/director.js';

const a = { x: 0, z: 0, yaw: 0 }, b = { x: 0.4, z: 2, yaw: Math.PI, eyes: 1.8 }, pair = { on: a, to: b, all: [a, b] };
/** Which side of the line from a to b something is on. */
const sideOf = ([x, , z]) => Math.sign((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x));

test('every shot is somewhere, above the floor, and looking at whoever it is of', () => {
  const d = createDirector({ random: () => 0.7 }).open(1);
  for (const kind of Object.keys(SHOTS)) {
    const shot = d.cover(kind, pair);
    for (const t of [0, 1, 4, 99]) {
      const { eye, to, fov, focus } = shotAt(shot, t);
      assert.ok([...eye, ...to, fov, focus].every(Number.isFinite), kind);
      assert.ok(eye[1] > 0.2 && fov > 10 && fov < 70 && focus > 0.8, kind);
      // The one it is of is inside the picture, up and down and across (at 16 by 9).
      const f = to.map((v, i) => v - eye[i]), l = Math.hypot(...f), g = [a.x - eye[0], 1.65 - eye[1], a.z - eye[2]], m = Math.hypot(...g);
      const off = Math.acos(Math.min(1, (f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / l / m)) * 180 / Math.PI;
      assert.ok(off < fov * 0.8, `${kind} at ${t}: ${off.toFixed(1)} off, ${fov}`);
    }
  }
  assert.throws(() => d.cover('sideways', pair));
});

test('two people talking are both shot from one side of the line', () => {
  for (const s of [1, -1]) {
    const d = createDirector({ random: () => 0 }).open(s), back = { on: b, to: a, all: [a, b] };
    const first = sideOf(d.cover('close', pair).eye);
    for (const kind of ['over', 'single', 'tight', 'low', 'two', 'group']) for (const who of [pair, back]) assert.equal(sideOf(d.cover(kind, who).eye), first, `${kind}, ${who === pair ? 'a' : 'b'}`);
  }
});

test('it finds a way round what is in the way', () => {
  const free = createDirector({ random: () => 0 }).open(1).cover('close', pair), d = createDirector({ random: () => 0, clear: (eye) => (Math.hypot(eye[0] - free.eye[0], eye[2] - free.eye[2]) < 0.2 ? 1 : 0) }).open(1), other = d.cover('close', pair);
  assert.equal(other.blocked, 0);
  assert.ok(Math.hypot(other.eye[0] - free.eye[0], other.eye[2] - free.eye[2]) >= 0.2);
  assert.equal(createDirector({ clear: () => 1 }).cover('two', pair).blocked, 1, 'and where there is none, takes the best there is');
});

test('a shot is clear only if it is still clear where it ends up', () => {
  const asked = [], d = createDirector({ random: () => 0, clear: (eye) => { asked.push(eye); return 0; } }).open(1), shot = d.cover('single', pair);
  assert.ok(shot.eye2 && asked.includes(shot.eye2));
  const ends = createDirector({ random: () => 0, clear: (eye) => (eye === asked[1] || eye[0] > 1e6 ? 1 : 0) }).open(1).cover('single', pair);
  assert.equal(ends.blocked, 0);
});

test('where there is no clear look over a shoulder, it goes in closer', () => {
  const d = createDirector({ random: () => 0, clear: (eye) => (Math.hypot(eye[0], eye[2]) > 1.8 ? 0.7 : 0) }).open(1), shot = d.cover('over', pair);
  assert.deepEqual([shot.kind, shot.blocked, d.last.kind], ['close', 0, 'close']);
});

test('a scene opens on everybody, comes close for what is short, and never holds the same shot of the same one', () => {
  const d = createDirector().open(1), take = (index, words, on = a, to = b) => { const kind = d.pick({ index, count: 9, words, on, to }); d.cover(kind, { on, to, all: [a, b] }); return kind; };
  assert.equal(take(0, 'Trucks at the breach, all of them.'), 'group');
  assert.equal(take(1, 'Who said so? What is your name?', b, a), 'over');
  assert.equal(take(2, '…'), 'tight');
  let was = take(4, 'One long thing, and then another long thing.');
  for (let i = 5; i < 8; i++) { const now = take(i, 'And still going on about the one long thing.'); assert.notEqual(now, was); was = now; }
});

test('a shot starts at its eye, ends at its second, and holds; an orbit keeps its distance', () => {
  const shot = { eye: [0, 1, 0], eye2: [2, 1, 0], to: [0, 1, 5], seconds: 4, fov: 30, fov2: 40 };
  assert.deepEqual(shotAt(shot, 0).eye, [0, 1, 0]);
  assert.deepEqual(shotAt(shot, 9).eye, [2, 1, 0]);
  assert.equal(shotAt(shot, 2).fov, 35);
  const o = createDirector().open(1).cover('orbit', { on: a }), far = (t) => { const { eye } = shotAt(o, t); return Math.hypot(eye[0], eye[2]); };
  assert.ok(Math.abs(far(0) - far(5)) < 1e-9);
  assert.equal(gathering([a]).r, 0.6);
});
