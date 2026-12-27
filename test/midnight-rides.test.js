import assert from 'node:assert/strict';
import test from 'node:test';
import { createMontage, lens, projectionOf, viewOf } from '../examples/midnight-rides/src/montage.js';
import { createScore } from '../examples/midnight-rides/src/score.js';

const view = (n) => ({ at: [n, 1, 6], look: [0, 1, 0], fov: 30 }), reel = [['a', 2], ['b', 1]];
const scenes = { a: ({ b, seed }) => ({ views: [view(seed)], cut: Math.floor(b / 2) }), b: ({ side }) => ({ views: [view(side)] }) };

test('a beat always gives the same picture, whatever was asked for before it', () => {
  const m = createMontage({ reel, scenes }), beats = [0, 3.9, 8, 11.99, 12, 31.5], first = beats.map((b) => m.plan(b));
  assert.equal(m.beats, 12); assert.deepEqual(m.cuts, [0, 8]); assert.deepEqual(first.map((p) => p.name), ['a', 'a', 'b', 'b', 'a', 'a']);
  assert.deepEqual([...beats].reverse().map((b) => m.plan(b)).reverse(), first);
});

test('played in pieces, everything in the score is heard once', () => {
  const score = createScore({ bpm: 120, pattern: (bar) => [{ beat: 0, kind: 'kick' }, { beat: 1.5, kind: 'snare' }, ...(bar % 2 ? [{ beat: 3.75, kind: 'kick' }] : [])] });
  const whole = score.between(0, 32), pieces = []; for (let b = 0; b < 32; b += 0.37) pieces.push(...score.between(b, Math.min(32, b + 0.37)));
  assert.ok(whole.length > 16); assert.deepEqual(pieces, whole);
});

test('what is drawn by hand falls where the renderer puts it', () => {
  const v = { at: [3, 2, 5], look: [0, 1, 0], fov: 32, roll: 0.3, x: -0.4, y: 0.2, k: 0.7 }, point = [0.4, 1.3, -0.6, 1], W = 1600, H = 900;
  const by = (m, p) => [0, 1, 2, 3].map((r) => p.reduce((n, q, c) => n + m[c * 4 + r] * q, 0)), clip = by(projectionOf(v, W / H, 0.05, 90), by(viewOf(v), point)), [x, y] = lens(v, W, H)(point);
  assert.ok(Math.abs(x - (W / 2) * (1 + clip[0] / clip[3])) < 1e-6); assert.ok(Math.abs(y - (H / 2) * (1 - clip[1] / clip[3])) < 1e-6);
});
