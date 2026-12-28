import test from 'node:test';
import assert from 'node:assert/strict';
import { approach, blendTurn, pacer, pos, spring, stepLeg } from '../src/motion.js';
import { Skeleton } from '../src/models/rig.js';
import { moveHuman } from '../src/people/human/motion.js';
import { bones } from '../src/people/human/skeleton.js';

const near = (a, b, e, note) => assert.ok(Math.abs(a - b) <= e, `${note ?? ''} ${a} is not within ${e} of ${b}`);

test('springs and easing get to the same place at any frame rate', () => {
  const run = (fps) => {
    const s = { p: 0, v: 3 };
    let v = 0;
    for (let i = 0; i < fps; i++) { spring(s, 70, 6, 1 / fps, 1); v = approach(v, 1, 4, 1 / fps); }
    return [s.p, s.v, v];
  };
  const slow = run(20), fast = run(240);
  slow.forEach((x, i) => near(x, fast[i], 1e-9));
});

test('a turn is blended the short way round', () => {
  const [x, y, z] = blendTurn([0, 0, 0], [Math.PI * 2 + 0.4, 0, 0], 0.5);
  // (0.2, or as much and a whole turn: the same.)
  near(Math.cos(x), Math.cos(0.2), 1e-6); near(Math.sin(x), Math.sin(0.2), 1e-6); near(y, 0, 1e-6); near(z, 0, 1e-6);
});

test('a leg goes back at one speed while it is down, and lifts only to come forward', () => {
  for (let u = 0; u < 0.5; u += 0.05) { near(stepLeg(u + 0.04).swing - stepLeg(u).swing, 0.08 / 0.55, 1e-9); assert.equal(stepLeg(u).lift, 0); }
  assert.ok(stepLeg(0.775).lift > 0.9);
  near(stepLeg(1 - 1e-6).swing, stepLeg(0).swing, 1e-4);
  assert.ok(pos(-1) === 0 && pos(1) === 1);
});

/** The furthest a thigh turns in one frame of `clip`, a minute in, the speed going from `a` to `b` over four seconds. */
function thighStep(clip, a, b) {
  const k = new Skeleton(bones('male')), pace = pacer();
  let last, most = 0;
  for (let i = 0; i < 240; i++) {
    k.reset();
    moveHuman(k, pace({ clip, t: 0, time: 60 + i / 60, speed: a + ((b - a) * i) / 240 }));
    const now = k.bone('thighL').rot[0];
    if (last !== undefined) most = Math.max(most, Math.abs(now - last));
    last = now;
  }
  return most;
}

test('a change of speed does not throw a walk out of step', () => {
  for (const clip of ['walk', 'run']) assert.ok(thighStep(clip, 0.8, 1.2) <= thighStep(clip, 1.2, 1.2) * 1.02, clip);
});

test('a steady speed is posed by its state alone', () => {
  const pace = pacer();
  for (let i = 0; i < 100; i++) { const state = { clip: 'walk', time: 5 + i / 60, speed: 1.3 }; assert.equal(pace(state), state); }
  // Going back in time starts afresh.
  pace({ clip: 'walk', time: 7, speed: 0.7 });
  const again = { clip: 'walk', time: 1, speed: 2 };
  assert.equal(pace(again), again);
});

test('a planted foot stays where it is put', () => {
  for (const clip of ['walk', 'run']) {
    const k = new Skeleton(bones('male')), at = k.pivots[k.index.get('footL')], path = [];
    for (let i = 0; i < 400; i++) { k.reset(); moveHuman(k, { clip, time: i / 400, t: 0 }); k.compute(); path.push(k.point('footL', at)); }
    // While it is flat on the ground (its ankle at its lowest) it goes back at one speed: the ground's.
    const low = Math.min(...path.map((p) => p[1])), speeds = [];
    for (let i = 1; i < path.length; i++) if (path[i][1] < low + 0.0005 && path[i - 1][1] < low + 0.0005) speeds.push((path[i][2] - path[i - 1][2]) * 400);
    assert.ok(speeds.length > 20, `${clip}: ${speeds.length} frames flat`);
    speeds.sort((a, b) => a - b);
    const mid = speeds[speeds.length >> 1];
    assert.ok(mid < 0, clip);
    near(speeds[Math.floor(speeds.length * 0.1)], mid, Math.abs(mid) * 0.1, clip);
    near(speeds[Math.floor(speeds.length * 0.9)], mid, Math.abs(mid) * 0.1, clip);
  }
});
