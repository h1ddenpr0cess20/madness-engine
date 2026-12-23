import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createRod } from '../src/fishing/index.js';
import { atHelm, createAngling } from '../src/people/angling.js';
import { FINGERS } from '../src/people/shonen/data.js';
import { boneMatrix, fistRound, wrapShape, wristBend } from '../src/people/shonen/grip.js';
import { createShonen } from '../src/people/shonen.js';

const WEAR = { look: { uniform: 'angler', hairstyle: 'cropped' }, gear: { cap: true, glasses: true, whistle: true } };
const angler = () => { const j = createShonen(GFX); j.customize(WEAR); return j; };
const POSES = {
  reel: { pitch: 0.42 }, high: { pitch: 1.2, lean: 0.9, bend: 0.4 }, left: { pitch: 0.8, yaw: 0.72, lean: 0.8 }, right: { pitch: 0.8, yaw: -0.72, lean: 0.8 },
  fore: { pitch: 0.9, work: 'fore' }, windup: { pitch: 2.25, work: 'butt' }, cast: { pitch: 0.3, work: 'off', reach: 0.8 }, seated: { pitch: 0.6, seat: 0.4 },
};
const HELMS = {
  wheel: { seat: 0.375, wheel: { at: [-0.07, 0.53, 0.883], tilt: 0.42, r: 0.18 }, throttle: [-0.345, 0.58, 0.818] },
  center: { seat: null, wheel: { at: [0, 0.92, 0.52], tilt: 0.62, r: 0.19 }, throttle: [0.38, 1.04, 0.63] }, tiller: { seat: 0.59, tiller: [-0.16, 0.6, -0.26] },
};

/** `root`'s meshes named `re`, as points and triangles where they are now. */
function solid(root, re) {
  const T = [], P = [], v = new GFX.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || !re.test(o.name)) return;
    const p = o.geometry.attributes.position, i0 = P.length;
    for (let i = 0; i < p.count; i++) P.push(v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(o.matrixWorld).toArray());
    const index = o.geometry.index?.array;
    for (let i = 0; i < (index?.length ?? p.count); i++) T.push(P[i0 + (index ? index[i] : i)]);
  });
  return { T, P };
}
/** How many times mesh triangles `T` wind round `p`: about 1 inside, 0 outside. */
function winding(T, p) {
  let w = 0;
  const at = (q) => [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  for (let i = 0; i < T.length; i += 3) {
    const a = at(T[i]), b = at(T[i + 1]), c = at(T[i + 2]), la = Math.hypot(...a), lb = Math.hypot(...b), lc = Math.hypot(...c), dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    w += Math.atan2(a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]), la * lb * lc + dot(a, b) * lc + dot(a, c) * lb + dot(b, c) * la);
  }
  return Math.abs(w / (2 * Math.PI));
}
/** The points of `P` (every `step`th) inside `T`. */
const inside = (T, P, step) => P.filter((p, i) => i % step === 0 && winding(T, p) > 0.5).length;

for (const type of ['casting', 'spinning', 'spincast', 'fly']) {
  test(`${type}: nothing he holds, nor his hands, passes into his body; and his wrists are no further bent than wrists go`, () => {
    const j = angler(), rod = createRod(GFX, { type, hand: 'left' }), an = createAngling(j, rod);
    for (const [name, pose] of Object.entries(POSES)) {
      an.pose({ time: 1, ...pose });
      const jacket = solid(j.group, /^track jacket$/).T, near = (P) => P.filter((p) => Math.abs(p[0]) < 0.3 && Math.abs(p[2]) < 0.3);
      assert.ok(jacket.length > 1000, 'his sweatshirt was found');
      assert.equal(inside(jacket, near(solid(j.group, /^hands$/).P), 9), 0, `${name}: a hand is in his body`);
      assert.equal(inside(jacket, near(solid(rod.group, /^rod /).P), 5), 0, `${name}: the rod is in his body`);
      for (const S of ['L', 'R']) { const w = wristBend(j.skeleton, S); assert.ok(Math.abs(w.bend) < 0.8 && Math.abs(w.side) < 0.6 && Math.abs(w.turn) < 1.1, `${name}: wrist ${S} ${JSON.stringify(w)}`); }
    }
  });
}

test('at each helm his wrists are easy, and his hands clear of him', () => {
  const j = angler();
  for (const [name, helm] of Object.entries(HELMS)) for (const steer of [-1, 0, 1]) {
    atHelm(j, { ...helm, steer, time: 1 });
    assert.equal(inside(solid(j.group, /^track jacket$/).T, solid(j.group, /^hands$/).P, 9), 0, `${name} ${steer}: a hand is in his body`);
    for (const S of ['L', 'R']) { const w = wristBend(j.skeleton, S); assert.ok(Math.abs(w.bend) < 0.8 && Math.abs(w.side) < 0.6 && Math.abs(w.turn) < 1.1, `${name} ${steer}: wrist ${S} ${JSON.stringify(w)}`); }
  }
});

test('his thumb closes over a grip, and slides along as the grip turns', () => {
  const wrist = angler().skeleton, at = wrist.pivots[wrist.index.get('handL')];
  for (const radius of [0.009, 0.013, 0.017]) {
    const f = fistRound(FINGERS, at, radius);
    let was = null;
    for (let slant = 0; slant <= 0.6; slant += 0.02) {
      const { thumb, thumbTurn } = wrapShape(FINGERS, f, slant, { over: true }), now = [...thumbTurn, ...thumb];
      assert.ok(Math.hypot(...thumbTurn) > 0.1, `${radius} at ${slant.toFixed(2)}: the thumb is brought round`);
      assert.ok(thumb.every((v) => v > -0.35 && v < 1.1), `${radius} at ${slant.toFixed(2)}: bent as a thumb bends (${thumb})`);
      if (was) assert.ok(Math.max(...now.map((v, i) => Math.abs(v - was[i]))) < 0.2, `${radius} at ${slant.toFixed(2)}: the thumb jumped`);
      was = now;
    }
  }
});

test('his arms follow the rod smoothly', () => {
  const j = angler(), an = createAngling(j, createRod(GFX, { hand: 'left' })), names = ['armL', 'foreL', 'armR', 'foreR', 'handR'];
  let was = null;
  for (let i = 0; i <= 40; i++) {
    an.pose({ time: 1, pitch: 0.8, yaw: -0.7 + 1.4 * (i / 40), lean: 0.6 });
    const now = names.map((n) => boneMatrix(j.skeleton, j.skeleton.index.get(n)));
    if (was) now.forEach((M, k) => {
      const A = was[k], L = Math.hypot(A[0], A[4], A[8]) * Math.hypot(M[0], M[4], M[8]), trace = [0, 1, 2, 4, 5, 6, 8, 9, 10].reduce((t, q) => t + A[q] * M[q], 0) / L;
      assert.ok(Math.acos(Math.min(1, (trace - 1) / 2)) < 0.25, `${names[k]} jumped at step ${i}`);
    });
    was = now;
  }
});
