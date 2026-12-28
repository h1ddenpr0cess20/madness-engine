import { mirror } from './skeleton.js';

/**
 * Carrying things in the hands that are not held by a grip: a ball on the
 * palm, a coin between thumb and forefinger, a book open in both hands.
 *
 * Each is a place to bring a hand to, and ways to turn it, set relative to
 * the chest (so the hand follows the body, standing or sitting); `reach`
 * turns the arm, forearm and hand as little as gets the hand there, starting
 * from where it was a moment ago, so the arm moves smoothly from frame to
 * frame.
 */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The hand of side `m` (1 left, −1 right) at rest, for a figure's `joints`
 * and `fingers`: the middle of the palm, the way the palm faces, the way
 * the fingers run, and the tips of the thumb and forefinger.
 */
export function handFrame(joints, fingers, m) {
  const wrist = mirror(joints.wrist, m);
  const root = (f) => mirror(fingers[f].joints[0], m);
  const knuckle = root('middle');
  const along = norm(sub(knuckle, wrist));
  // The palm faces across the knuckles from the back of the hand: toward the thigh at rest (−x for the left).
  let palm = norm(cross(along, sub(root('index'), root('pinky'))));
  if (palm[0] * m > 0) palm = palm.map((v) => -v);
  const center = [0, 1, 2].map((a) => wrist[a] * 0.45 + knuckle[a] * 0.55 + palm[a] * 0.012);
  return { center, palm, along, indexTip: mirror(fingers.index.joints[3], m), thumbTip: mirror(fingers.thumb.joints[3], m) };
}

/** One bone's local matrix (3×4 rows), as Skeleton.compute makes it with no move or squash: T(p)·R·T(−p). */
function local(rot, p, out) {
  const cx = Math.cos(rot[0]), sx = Math.sin(rot[0]), cy = Math.cos(rot[1]), sy = Math.sin(rot[1]), cz = Math.cos(rot[2]), sz = Math.sin(rot[2]);
  const r = [
    cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
    sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
    -sy, cy * sx, cy * cx,
  ];
  for (let i = 0; i < 3; i++) {
    out[i * 4] = r[i * 3]; out[i * 4 + 1] = r[i * 3 + 1]; out[i * 4 + 2] = r[i * 3 + 2];
    out[i * 4 + 3] = p[i] - (r[i * 3] * p[0] + r[i * 3 + 1] * p[1] + r[i * 3 + 2] * p[2]);
  }
  return out;
}
/** A · B, both 3×4 rows. */
function compose(A, B, out) {
  for (let r = 0; r < 3; r++) {
    const a0 = A[r * 4], a1 = A[r * 4 + 1], a2 = A[r * 4 + 2], a3 = A[r * 4 + 3];
    out[r * 4] = a0 * B[0] + a1 * B[4] + a2 * B[8];
    out[r * 4 + 1] = a0 * B[1] + a1 * B[5] + a2 * B[9];
    out[r * 4 + 2] = a0 * B[2] + a1 * B[6] + a2 * B[10];
    out[r * 4 + 3] = a0 * B[3] + a1 * B[7] + a2 * B[11] + a3;
  }
  return out;
}
const at = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3], M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7], M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11]];
const turned = (M, d) => [M[0] * d[0] + M[1] * d[1] + M[2] * d[2], M[4] * d[0] + M[5] * d[1] + M[6] * d[2], M[8] * d[0] + M[9] * d[1] + M[10] * d[2]];

/** Side `S`'s arm, forearm and hand: which bones of `skeleton` they are, and the hand's world matrix for any three turns of them, the rest as posed. */
function armOf(skeleton, S) {
  const bones = [`arm${S}`, `fore${S}`, `hand${S}`].map((n) => skeleton.index.get(n)), parent = skeleton.parents[bones[0]];
  const P = skeleton.matrices.slice(parent * 12, parent * 12 + 12), pivots = bones.map((b) => skeleton.pivots[b]);
  const L = new Float64Array(12), W = new Float64Array(12), T = new Float64Array(12);
  const handMatrix = (rots) => {
    compose(P, local(rots[0], pivots[0], L), W);
    compose(W, local(rots[1], pivots[1], L), T);
    return compose(T, local(rots[2], pivots[2], L), W);
  };
  return { bones, handMatrix };
}

/**
 * Turns side `S`'s arm, forearm and hand of `skeleton` (its matrices worked
 * out for the pose) so the hand's rest-pose point `point` comes to the
 * world point `to`, and each of `dirs` ([rest direction, world direction,
 * weight]) turns as near that way as it will, the arm kept near the pose it
 * had (and the elbow from bending backward). `from` is the turns found last
 * time (to start from them); returns the turns it found.
 */
export function reach(skeleton, S, { point, to, dirs = [] }, from = null) {
  const { bones, handMatrix: matrixOf } = armOf(skeleton, S);
  const start = bones.map((b) => skeleton.pose[b].rot.slice());
  const rots = from ? from.map((r) => r.slice()) : start.map((r) => r.slice());
  const handMatrix = () => matrixOf(rots);
  const cost = () => {
    const H = handMatrix();
    const p = at(H, point);
    let c = (p[0] - to[0]) ** 2 + (p[1] - to[1]) ** 2 + (p[2] - to[2]) ** 2;
    for (const [d, want, w] of dirs) c += w * (1 - dot(norm(turned(H, d)), want));
    // Near the clip's pose; the elbow bends only one way (its x turn negative), and the wrist only so far.
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) c += 0.0004 * (rots[b][a] - start[b][a]) ** 2;
    c += 0.05 * Math.max(0, rots[1][0] - 0.05) ** 2 + 0.02 * Math.max(0, Math.hypot(...rots[2]) - 1.0) ** 2;
    return c;
  };
  let best = cost(), step = from ? 0.04 : 0.25;
  for (let it = 0; it < 60 && step > 0.0015; it++) {
    let moved = false;
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
      for (const d of [step, -step]) {
        rots[b][a] += d;
        const c = cost();
        if (c < best) { best = c; moved = true; break; }
        rots[b][a] -= d;
      }
    }
    if (!moved) step *= 0.5;
  }
  bones.forEach((b, i) => { const r = skeleton.pose[b].rot; r[0] = rots[i][0]; r[1] = rots[i][1]; r[2] = rots[i][2]; });
  return rots;
}

/**
 * As `reach`, but the arm is settled into the best place there is, not left at the first good enough: for something held at the end of a long
 * stick, where a hair's difference in the wrist from one frame to the next is seen a meter off. It starts from the turns the bones have
 * (which should not be a clip's, but always the same ones), and returns those it finds. (Newton's steps, damped, on what it is out by.)
 */
export function settle(skeleton, S, { point, to, dirs = [] }) {
  const { bones, handMatrix } = armOf(skeleton, S), start = bones.flatMap((b) => skeleton.pose[b].rot.slice(0, 3)), N = 9;
  const miss = (x) => {
    const H = handMatrix([x.slice(0, 3), x.slice(3, 6), x.slice(6, 9)]), out = sub(at(H, point), to);
    for (const [d, want, w] of dirs) { const v = norm(turned(H, d)), k = Math.sqrt(w / 2); out.push((v[0] - want[0]) * k, (v[1] - want[1]) * k, (v[2] - want[2]) * k); }
    for (let i = 0; i < N; i++) out.push(0.02 * (x[i] - start[i]));
    // The elbow bends only one way, and the wrist only so far.
    out.push(0.22 * Math.max(0, x[3] - 0.05), 0.14 * Math.max(0, Math.hypot(x[6], x[7], x[8]) - 1));
    return out;
  };
  const size = (r) => r.reduce((s, v) => s + v * v, 0);
  let x = start.slice(), r = miss(x), best = size(r), damp = 1e-3;
  for (let it = 0; it < 24; it++) {
    const J = Array.from({ length: N }, (_, i) => { const y = x.slice(); y[i] += 1e-5; return miss(y).map((v, k) => (v - r[k]) / 1e-5); });
    const A = J.map((a) => J.map((b) => a.reduce((s, v, k) => s + v * b[k], 0))), g = J.map((a) => a.reduce((s, v, k) => s + v * r[k], 0));
    let moved = 0;
    for (let go = 0; go < 6; go++) {
      const step = solve(A.map((row, i) => row.map((v, j) => v + (i === j ? damp : 0))), g), y = x.map((v, i) => v - Math.max(-0.5, Math.min(0.5, step[i]))), q = miss(y), c = size(q);
      if (c <= best) { moved = Math.max(...y.map((v, i) => Math.abs(v - x[i]))); x = y; r = q; best = c; damp = Math.max(1e-7, damp * 0.2); break; }
      damp *= 8;
    }
    if (moved < 1e-6) break;
  }
  bones.forEach((b, i) => { for (let a = 0; a < 3; a++) skeleton.pose[b].rot[a] = x[i * 3 + a]; });
  return [x.slice(0, 3), x.slice(3, 6), x.slice(6, 9)];
}
/** The x for which A·x = b (A symmetric and positive: no pivots needed). */
function solve(A, b) {
  const n = b.length, x = b.slice();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; x[j] -= f * x[i]; }
  for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) x[i] -= A[i][k] * x[k]; x[i] /= A[i][i]; }
  return x;
}

/** The world matrix (3×4 rows) of bone `name` in `skeleton`, and a rest point and direction through it. */
export const boneAt = (skeleton, name) => skeleton.matrices.slice(skeleton.index.get(name) * 12, skeleton.index.get(name) * 12 + 12);
export { at as apply, turned as turn, norm, cross, sub, dot };

/**
 * Where a book is held open to be read (its world matrix, columns: across,
 * its pages' face, up the page; and its middle), from the chest's matrix
 * `C` and the eyes' world point `eyes`: `ahead` in front of the chest at
 * `below` under the eyes (rest), its pages turned to face the eyes.
 */
export function bookPlace(C, eyesRest, eyes, { ahead = 0.3, below = 0.3 } = {}) {
  const middle = at(C, [0, eyesRest[1] - below, eyesRest[2] + ahead]);
  const face = norm(sub(eyes, middle));
  let across = norm(turned(C, [1, 0, 0]));
  across = norm(sub(across, face.map((v) => v * dot(across, face))));
  const up = cross(across, face);
  return { middle, across, face, up };
}
