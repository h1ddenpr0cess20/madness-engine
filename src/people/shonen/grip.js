/**
 * The shonen fighter's grip on a weapon: where it sits in his fist, worked out from his own fingers (how far they
 * curl to close round a grip that thick, and the hole they leave), and the arm that reaches a second hand to it.
 *
 * Matrices here are 3×4, row-major, as the rig's (see models/rig.js): a bone's takes rest-pose points to posed ones.
 */
import { GRIP_THUMB, SHONEN_HANDS } from './hands.js';

// ———————————————————————————————————————————————— small vector and matrix sums

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const mirror = (p, S) => (S === 'L' ? p.slice() : [-p[0], p[1], p[2]]);

/** A turn by `angle` about the unit `axis` (Rodrigues), row-major 3×3. */
function axisTurn(axis, angle) {
  const [x, y, z] = axis, c = Math.cos(angle), s = Math.sin(angle), C = 1 - c;
  return [
    c + x * x * C, x * y * C - z * s, x * z * C + y * s,
    y * x * C + z * s, c + y * y * C, y * z * C - x * s,
    z * x * C - y * s, z * y * C + x * s, c + z * z * C,
  ];
}

/** The least turn taking unit vector `a` to unit vector `b`. */
function between(a, b) {
  const axis = cross(a, b), s = len(axis), c = dot(a, b);
  if (s < 1e-9) return c > 0 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : axisTurn(unit(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])), Math.PI);
  return axisTurn(mul(axis, 1 / s), Math.atan2(s, c));
}

const mul3 = (A, B) => {
  const out = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  return out;
};
const tr3 = (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
const apply3 = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];

/** Bone `b`'s matrix (3×4) from the skeleton's. */
export function boneMatrix(skeleton, b) {
  const o = b * 12, M = skeleton.matrices;
  return Array.from(M.subarray(o, o + 12));
}

/** The turn (3×3) in a 3×4 matrix, its columns made unit and square to one another (any scale taken out). */
function turnOf(M) {
  const x = unit([M[0], M[4], M[8]]);
  let y = [M[1], M[5], M[9]];
  y = unit(sub(y, mul(x, dot(x, y))));
  const z = cross(x, y);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** Where 3×4 matrix M takes point p. */
export function applyMatrix(M, p) {
  return [
    M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3],
    M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7],
    M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11],
  ];
}

/** A · B, both 3×4 (each an affine map). */
export function compose(A, B) {
  const out = new Array(12);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      out[r * 4 + c] = A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0);
    }
  }
  return out;
}

/** The inverse of a 3×4 affine matrix. */
export function invert(M) {
  const [a, b, c, , d, e, f, , g, h, i] = M;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const r = [
    A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
    C / det, -(a * h - b * g) / det, (a * e - b * d) / det,
  ];
  const t = [M[3], M[7], M[11]];
  const rt = apply3(r, t);
  return [r[0], r[1], r[2], -rt[0], r[3], r[4], r[5], -rt[1], r[6], r[7], r[8], -rt[2]];
}

/** The rig's Euler angles (x, y, z; R = Rz·Ry·Rx) of a turn. */
function eulerOf(R) {
  return [Math.atan2(R[7], R[8]), Math.asin(-Math.max(-1, Math.min(1, R[6]))), Math.atan2(R[3], R[0])];
}

/** How far turn R twists about the unit `axis` (its twist, the rest of it a swing off the axis). */
function twistAbout(R, axis) {
  const w = Math.sqrt(Math.max(0, 1 + R[0] + R[4] + R[8])) / 2;
  const v = w > 1e-6
    ? [(R[7] - R[5]) / (4 * w), (R[2] - R[6]) / (4 * w), (R[3] - R[1]) / (4 * w)]
    : [Math.sqrt(Math.max(0, 1 + R[0] - R[4] - R[8])) / 2, Math.sqrt(Math.max(0, 1 - R[0] + R[4] - R[8])) / 2, Math.sqrt(Math.max(0, 1 - R[0] - R[4] + R[8])) / 2];
  return 2 * Math.atan2(dot(v, axis), w);
}

// ———————————————————————————————————————————————— the fist

const FINGER_ROW = ['index', 'middle', 'ring', 'pinky'];
// How far a finger's middle line lies from the grip it closes on: half the finger's thickness.
const PAD = 0.0085;

/** Finger `name`'s joints (the left hand's, at rest) with its three joints curled by `amounts` about its curl axis. */
function curled(fingers, name, amounts) {
  const { joints, curl } = fingers[name];
  const out = [joints[0]];
  let total = 0, p = joints[0];
  for (let j = 0; j < 3; j++) {
    total += amounts[j];
    p = add(p, apply3(axisTurn(curl, total), sub(joints[j + 1], joints[j])));
    out.push(p);
  }
  return out;
}

/** The circle through points P (least squares), in the plane square to unit `axis`: its middle and radius. */
function circleThrough(P, axis) {
  const u = unit(Math.abs(axis[0]) < 0.9 ? cross(axis, [1, 0, 0]) : cross(axis, [0, 1, 0])), v = cross(axis, u);
  const q = P.map((p) => [dot(p, u), dot(p, v)]);
  // x² + y² + D x + E y + F = 0
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  for (const [x, y] of q) {
    const r = [x, y, 1], t = -(x * x + y * y);
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += r[i] * r[j]; b[i] += r[i] * t; }
  }
  const det = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
  const d = det(A);
  const [D, E, F] = [0, 1, 2].map((k) => det(A.map((row, i) => row.map((x, j) => (j === k ? b[i] : x)))) / d);
  const cu = -D / 2, cv = -E / 2;
  const depth = dot(P[0], axis);
  return { middle: add(add(mul(u, cu), mul(v, cv)), mul(axis, depth)), radius: Math.sqrt(Math.max(0, cu * cu + cv * cv - F)) };
}

/**
 * His fist round a grip `radius` thick (the left hand's, at rest; the right's is its mirror): the hand shape
 * (SHONEN_HANDS' fist, its fingers curled only as far as closes them on the grip), where the grip's middle is, the
 * way its axis runs (forward, out of the thumb's side of the fist) and the way the fingers point (`down`, from the
 * wrist to the knuckles).
 */
export function fistRound(fingers, wrist, radius) {
  const fist = SHONEN_HANDS.fist;
  const hole = (s) => {
    const amounts = fist.fingers.map((a) => a * s);
    return FINGER_ROW.map((name) => circleThrough(curled(fingers, name, amounts), fingers[name].curl));
  };
  // The least curl (of the fist's) whose fingers' middle lines close round the grip, a finger's half-thickness out.
  let s = 1;
  for (let t = 0.5; t <= 1.0001; t += 0.01) {
    if (hole(t)[1].radius - PAD <= radius) { s = t; break; }
  }
  const circles = hole(s);
  // The grip's line: through the index, middle and ring fingers' circles (the little finger's is the smaller).
  const [ci, cm, cr] = circles.map((c) => c.middle);
  const along = unit(sub(ci, cr));
  const middle = mul(add(add(ci, cm), cr), 1 / 3);
  const knuckles = mul(FINGER_ROW.reduce((a, n) => add(a, fingers[n].joints[0]), [0, 0, 0]), 1 / 4);
  let down = sub(knuckles, wrist);
  down = unit(sub(down, mul(along, dot(down, along))));
  const shape = { fingers: fist.fingers.map((a) => a * s), thumb: GRIP_THUMB.map((a) => a * Math.min(1, 0.4 + 0.6 * s)) };
  return { shape, middle, along, down, curl: s, radius };
}

/** How far each finger (but the thumb) curls, closed on fist `f`'s grip turned `slant` across the palm. */
function fingersRound(fingers, f, slant) {
  const fist = SHONEN_HANDS.fist;
  const along = slant ? apply3(axisTurn([1, 0, 0], slant), f.along) : f.along;
  const off = (p) => { const d = sub(p, f.middle); return len(sub(d, mul(along, dot(d, along)))); };
  const clear = f.radius + PAD;
  const each = {};
  for (const name of FINGER_ROW) {
    let best = 0.3;
    for (let s = 0.3; s <= 1.2001; s += 0.02) {
      const J = curled(fingers, name, fist.fingers.map((a) => a * s));
      if (Math.min(off(J[1]), off(J[2]), off(J[3])) < clear - 0.0005) break;
      best = s;
    }
    each[name] = fist.fingers.map((a) => a * best);
  }
  return each;
}

/**
 * The hand shape that closes fist `f` (fistRound's) on its grip turned `slant` across the palm (see heldRest): each
 * finger curled as far as it goes before it would press into the grip, a finger's half-thickness off it (the little
 * finger, shorter and set higher, less than the rest; across a slanted grip, each as far as it is from it). The thumb goes
 * across it as far as clears it, behind a weapon's guard; or, `over` (a rod, a wheel: nothing before the hand to run into), is
 * closed right over it from the other side, onto the fingers.
 */
export function wrapShape(fingers, f, slant = 0, { over = false } = {}) {
  const each = fingersRound(fingers, f, slant);
  if (over) return { ...f.shape, ...thumbAt(fingers, f, slant), each };
  // The thumb, which lies along the palm at rest (where the grip now is), turned across the grip only as far as
  // takes its pad clear round it.
  const along = slant ? apply3(axisTurn([1, 0, 0], slant), f.along) : f.along;
  const off = (p) => { const d = sub(p, f.middle); return len(sub(d, mul(along, dot(d, along)))); };
  let thumb = 1;
  for (let s = 0; s <= 1.6001; s += 0.02) {
    const J = curled(fingers, 'thumb', GRIP_THUMB.map((a) => a * s));
    if (Math.min(off(J[2]), off(J[3])) >= f.radius + PAD - 0.0005) { thumb = s; break; }
  }
  return { ...f.shape, thumb: GRIP_THUMB.map((a) => a * thumb), each };
}

// Half the thumb's thickness.
const THUMB = 0.0095;

/** The thumb's joints (the left hand's, at rest) with its root turned by `turn` (axis times angle) and its joints curled by `amounts`. */
function thumbed(fingers, turn, amounts) {
  const { joints, curl } = fingers.thumb, angle = len(turn), out = [joints[0]];
  let R = angle > 1e-9 ? axisTurn(mul(turn, 1 / angle), angle) : [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let j = 0; j < 3; j++) { R = mul3(R, axisTurn(curl, amounts[j])); out.push(add(out[j], apply3(R, sub(joints[j + 1], joints[j])))); }
  return out;
}

/** How near segments p1–q1 and p2–q2 come. */
function apart(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b, cl = (v) => Math.max(0, Math.min(1, v));
  let s = den > 1e-12 ? cl((b * f - c * e) / den) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = cl(-c / a); } else if (t > 1) { t = 1; s = cl((b - c) / a); }
  return len(sub(add(p1, mul(d1, s)), add(p2, mul(d2, t))));
}

/**
 * The thumb closed over the grip of fist `f`, turned `slant` across the palm: brought round it from the other side to the fingers,
 * its pad down on the grip or on the fingers already round it, and through neither. Found by trying, from `from` on.
 */
function closeThumb(fingers, f, slant, each, from) {
  const along = slant ? apply3(axisTurn([1, 0, 0], slant), f.along) : f.along, across = (p) => { const d = sub(p, f.middle); return sub(d, mul(along, dot(d, along))); };
  const F = FINGER_ROW.slice(0, 3).map((n) => curled(fingers, n, each[n])), palm = unit(across(mul(add(fingers.index.joints[0], fingers.thumb.joints[0]), 0.5)));
  const clear = f.radius + THUMB;
  const cost = (x) => {
    const J = thumbed(fingers, x, x.slice(3)), tip = add(J[2], mul(sub(J[3], J[2]), 0.8)), way = unit(sub(J[3], J[2]));
    let c = 0;
    for (const [i, t, w] of [[0, 0.6, 1], [1, 0, 1], [1, 0.5, 1], [2, 0, 1], [2, 0.5, 1], [2, 1, 1]]) { const d = clear - len(across(add(J[i], mul(sub(J[i + 1], J[i]), t)))); if (d > 0) c += w * (d * 1000) ** 2; }
    let rest = len(across(tip)) - clear;
    for (const P of F) for (let i = 1; i < 3; i++) for (let j = 1; j < 3; j++) { const d = apart(J[j], J[j + 1], P[i], P[i + 1]) - THUMB - PAD; if (d < 0) c += 0.6 * (d * 1000) ** 2; if (j === 2) rest = Math.min(rest, d); }
    // The pad down on something; the tip round on the open side of the hand; lying a little forward along the grip.
    c += 0.5 * (Math.max(0, rest) * 1000) ** 2 + 14 * (1 + dot(unit(across(tip)), palm)) + 12 * (dot(way, along) - 0.45) ** 2;
    // (No joint bent back, or further than a thumb's goes.)
    for (const [i, lo, hi] of [[3, -0.2, 0.5], [4, 0.05, 0.85], [5, 0.05, 0.95]]) c += 60 * (Math.max(0, lo - x[i]) ** 2 + Math.max(0, x[i] - hi) ** 2);
    return c + 3 * dot(x.slice(0, 3), x.slice(0, 3));
  };
  let best = null, least = Infinity;
  for (const x0 of from) {
    let x = x0.slice(), at = cost(x);
    for (let step = 0.3; step > 0.002; step *= 0.6) for (let go = 0; go < 8; go++) {
      let moved = false;
      for (let i = 0; i < 6; i++) for (const q of [step, -step]) { const y = x.slice(); y[i] += q; const c = cost(y); if (c < at - 1e-6) { at = c; x = y; moved = true; } }
      if (!moved) break;
    }
    if (at < least) { least = at; best = x; }
  }
  return best;
}

const SLANTS = 8, SLANT = 0.1, thumbs = new WeakMap();
/** Thumb shape { thumb, thumbTurn } round fist `f`'s grip at `slant`: worked out once a fist for a few slants, and read between them. */
function thumbAt(fingers, f, slant) {
  let all = thumbs.get(f);
  if (!all) {
    all = [];
    const { thumb, thumbTurn } = SHONEN_HANDS.fist, starts = [[...thumbTurn, ...thumb.map((v) => v * 0.6)], [-0.5, 0, 0, 0.2, 0.5, 0.5], [0, -0.5, 0, 0.2, 0.5, 0.5], [0, 0, 0.5, 0.2, 0.5, 0.5], [0, 0, -0.5, 0.2, 0.5, 0.5]];
    // (Each from the one before, so that the thumb slides as the grip turns, and never jumps.)
    for (let i = 0; i < SLANTS; i++) all.push(closeThumb(fingers, f, i * SLANT, fingersRound(fingers, f, i * SLANT), i ? [all[i - 1]] : starts));
    thumbs.set(f, all);
  }
  const at = Math.max(0, Math.min(SLANTS - 1.001, slant / SLANT)), i = Math.floor(at), x = all[i].map((v, n) => v + (all[i + 1][n] - v) * (at - i));
  return { thumbTurn: x.slice(0, 3), thumb: x.slice(3) };
}

/** `x` moved downhill on `cost`, a coordinate at a time, from steps of `from` down to 0.002. */
function settle(cost, x, from = 0.3) {
  let at = cost(x);
  for (let step = from; step > 0.002; step *= 0.6) for (let go = 0; go < 10; go++) {
    let moved = false;
    for (let i = 0; i < x.length; i++) for (const q of [step, -step]) { const y = x.slice(); y[i] += q; const c = cost(y); if (c < at - 1e-6) { at = c; x = y; moved = true; } }
    if (!moved) break;
  }
  return { x, at };
}
/** How far point `q` is from segment p–r. */
const nearest = (q, p, r) => { const d = sub(r, p), t = Math.max(0, Math.min(1, dot(sub(q, p), d) / dot(d, d))); return len(sub(q, add(p, mul(d, t)))); };
const past = (v, lo, hi) => Math.max(0, lo - v, v - hi) ** 2;

/** Each finger closed on fist `f`'s grip a joint at a time, as a hand closes hard on something: the outer ones go on after the first has met it, so that all of each finger lies on it. */
function fingersFirm(fingers, f, slant, from) {
  const along = slant ? apply3(axisTurn([1, 0, 0], slant), f.along) : f.along, off = (p) => { const d = sub(p, f.middle); return len(sub(d, mul(along, dot(d, along)))); }, clear = f.radius + PAD, each = {};
  for (const name of FINGER_ROW) {
    const cost = (x) => {
      const J = curled(fingers, name, x); let c = 0;
      for (const i of [0, 1, 2]) for (const t of [0.5, 1]) { const d = (off(add(J[i], mul(sub(J[i + 1], J[i]), t))) - clear) * 1000; if (d < 0) c += 6 * d * d; else if (i) c += (t === 1 ? 0.25 : 0.12) * d * d; }
      return c + 2e4 * (past(x[0], 0, 1.5) + past(x[1], 0.15, 1.75) + past(x[2], 0.15, 1.15)) + 20 * (x[2] - 0.6 * x[1]) ** 2;
    };
    each[name] = (from ? [from[name]] : [0.2, 0.6, 1]).map((k) => settle(cost, from ? k : f.shape.fingers.map((v) => v * k), 0.1)).reduce((a, b) => (b.at < a.at ? b : a)).x;
  }
  return each;
}
/** And the thumb, brought over from the other side and bent down onto the fingers, or the grip in front of them. */
function thumbFirm(fingers, f, slant, each, from) {
  const along = slant ? apply3(axisTurn([1, 0, 0], slant), f.along) : f.along, across = (p) => { const d = sub(p, f.middle); return sub(d, mul(along, dot(d, along))); };
  const F = FINGER_ROW.map((n) => curled(fingers, n, each[n])), palm = unit(across(mul(add(fingers.index.joints[0], fingers.thumb.joints[0]), 0.5))), clear = f.radius + THUMB;
  const cost = (x) => {
    const J = thumbed(fingers, x, x.slice(3)); let c = 0;
    for (const [i, t] of [[0, 0.6], [1, 0], [1, 0.5], [2, 0], [2, 0.5], [2, 1]]) { const d = (clear - len(across(add(J[i], mul(sub(J[i + 1], J[i]), t))))) * 1000; if (d > 0) c += 3 * d * d; }
    // How far its pad is off what is under it: the grip, or a finger on it.
    for (const t of [0.5, 0.95]) { const q = add(J[2], mul(sub(J[3], J[2]), t)); let d = len(across(q)) - clear; for (const P of F) for (let i = 0; i < 3; i++) d = Math.min(d, nearest(q, P[i], P[i + 1]) - THUMB - PAD); c += 0.7 * (Math.max(0, d) * 1000) ** 2; }
    for (const P of F) for (let i = 0; i < 3; i++) for (let j = 1; j < 3; j++) { const d = (apart(J[j], J[j + 1], P[i], P[i + 1]) - THUMB - PAD) * 1000; if (d < 0) c += 1.5 * d * d; }
    const tip = unit(across(J[3]));
    // (The tip round on the open side of the hand; bent the way a thumb bends, and its root no further than it goes.)
    c += 40 * (1 + dot(tip, palm)) + 4000 * (past(x[3], -0.25, 0.6) + past(x[4], 0.15, 0.95) + past(x[5], 0.2, 1.1)) + 2000 * past(len(x.slice(0, 3)), 0, 0.95);
    return c + 3 * dot(x.slice(0, 3), x.slice(0, 3));
  };
  return from.map((x) => settle(cost, x)).reduce((a, b) => (b.at < a.at ? b : a)).x;
}
const firms = new WeakMap();
/** The hand's shape shut hard round fist `f`'s grip at `slant` (a weapon's, swung): worked out once a fist for a few slants, and read between them. */
export function firmShape(fingers, f, slant = 0) {
  let all = firms.get(f);
  if (!all) {
    all = []; const { thumb, thumbTurn } = SHONEN_HANDS.fist, starts = [];
    for (const a of [-0.7, -0.3, 0.2]) for (const b of [-0.6, 0, 0.6]) for (const c of [-0.3, 0.3]) starts.push([a, b, c, 0.2, 0.7, 0.7]);
    starts.push([...thumbTurn, ...thumb.map((v) => v * 0.6)]);
    for (let i = 0; i < SLANTS; i++) { const each = fingersFirm(fingers, f, i * SLANT, all[i - 1]?.each); all.push({ each, thumb: thumbFirm(fingers, f, i * SLANT, each, i ? [all[i - 1].thumb] : starts) }); }
    firms.set(f, all);
  }
  const at = Math.max(0, Math.min(SLANTS - 1.0001, slant / SLANT)), i = Math.floor(at), mixed = (a, b) => a.map((v, k) => v + (b[k] - v) * (at - i)), x = mixed(all[i].thumb, all[i + 1].thumb);
  return { ...f.shape, thumbTurn: x.slice(0, 3), thumb: x.slice(3), each: Object.fromEntries(FINGER_ROW.map((n) => [n, mixed(all[i].each[n], all[i + 1].each[n])])) };
}

/**
 * The rest matrix (3×4) of a thing held in hand `S`'s fist `f` (fistRound's, the left hand's): its own +y along the
 * grip, its +x (a blade's edge) the way the fingers point, so the knuckles lead; the point `y` up its grip in the fist's
 * middle; at its own `scale`. `slant` turns the grip across the palm about the hand's x (see createShonen's hold).
 */
export function heldRest(f, S, y, scale = [1, 1, 1], slant = 0) {
  const along = mirror(f.along, S), down = mirror(f.down, S), c = mirror(f.middle, S);
  const side = unit(cross(along, down)), width = cross(side, along), z = mul(side, -1);
  // T(c) · basis · T(0, −y, 0) · S(scale)
  let R = [width[0], along[0], z[0], width[1], along[1], z[1], width[2], along[2], z[2]];
  let t = sub(c, mul(along, y));
  if (slant) {
    const X = axisTurn([1, 0, 0], slant);
    R = mul3(X, R);
    t = add(c, apply3(X, sub(t, c)));
  }
  return [
    R[0] * scale[0], R[1] * scale[1], R[2] * scale[2], t[0],
    R[3] * scale[0], R[4] * scale[1], R[5] * scale[2], t[1],
    R[6] * scale[0], R[7] * scale[1], R[8] * scale[2], t[2],
  ];
}

// ———————————————————————————————————————————————— the arm that reaches it

/** How arm `S` would have to lie for its hand's matrix to be `target`, its elbow swung `swivel` radians round from where the pose has it. */
function armTo(skeleton, S, target, swivel = 0) {
  const ia = skeleton.index.get(`arm${S}`), ifo = skeleton.index.get(`fore${S}`), ih = skeleton.index.get(`hand${S}`);
  const s0 = skeleton.pivots[ia], e0 = skeleton.pivots[ifo], w0 = skeleton.pivots[ih];
  const Ma = boneMatrix(skeleton, ia), Mf = boneMatrix(skeleton, ifo), Mp = boneMatrix(skeleton, skeleton.parents[ia]);
  const s = applyMatrix(Ma, s0), e = applyMatrix(Mf, e0), axis = unit(sub(w0, e0)), a = len(sub(e0, s0)), b = len(sub(w0, e0));
  const Ra = turnOf(Ma), Rp = turnOf(Mp), carried = mul3(tr3(Ra), turnOf(Mf));
  return (target_ = target, swing = swivel) => {
    const wT = applyMatrix(target_, w0), toward = sub(wT, s), u = unit(toward), far = len(toward);
    const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, far));
    const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    // The elbow out the way the pose has it bent (or down and out, if the arm was straight at the target).
    let pole = sub(e, s);
    pole = sub(pole, mul(u, dot(pole, u)));
    if (len(pole) < 1e-4) pole = sub([S === 'L' ? 0.5 : -0.5, -1, -0.2], mul(u, dot([S === 'L' ? 0.5 : -0.5, -1, -0.2], u)));
    const v = swing ? apply3(axisTurn(u, S === 'L' ? swing : -swing), unit(pole)) : unit(pole);
    const eT = add(s, mul(add(mul(u, cosA), mul(v, sinA)), a));
    // The upper arm: the least turn from where it points now to where it must.
    const Ra2 = mul3(between(unit(sub(e, s)), unit(sub(eT, s))), Ra);
    // The forearm, carried with it, then the least turn to point at the wrist.
    let Rf2 = mul3(Ra2, carried);
    Rf2 = mul3(between(unit(apply3(Rf2, axis)), unit(sub(wT, eT))), Rf2);
    const Rh = mul3(tr3(Rf2), turnOf(target_));
    return { ia, ifo, ih, Rp, Ra2, Rf2, Rh, axis, twist: twistAbout(Rh, axis), elbow: eT, hand: wT, shoulder: s, short: Math.max(0, far - (a + b)) };
  };
}

/**
 * Turns arm `S` (the upper arm, the forearm and the hand) so that the hand's matrix becomes `target` (3×4, rest
 * points to posed), `amount` of the way from the pose it has: the wrist to where the target has it (the elbow bent
 * as far as that takes, out the way the pose had it, or swung `swivel` radians out and up from there), the hand turned to
 * match, the forearm taking half its twist. The skeleton is worked out again after.
 */
export function reachHand(skeleton, S, target, amount = 1, swivel = 0) {
  const { ia, ifo, ih, Rp, Ra2, Rf2: straight, Rh: whole, axis, twist } = armTo(skeleton, S, target, swivel)();
  // The hand as the target has it; half its twist about the forearm taken by the forearm.
  const half = axisTurn(axis, 0.5 * twist), Rf2 = mul3(straight, half), Rh = mul3(tr3(half), whole);
  const set = (b, R) => {
    const rot = skeleton.pose[b].rot, to = eulerOf(R);
    for (let k = 0; k < 3; k++) {
      // (The short way round from the pose's angle.)
      let dk = to[k] - rot[k];
      dk -= 2 * Math.PI * Math.round(dk / (2 * Math.PI));
      rot[k] += dk * amount;
    }
  };
  set(ia, mul3(tr3(Rp), Ra2));
  set(ifo, mul3(tr3(Ra2), Rf2));
  set(ih, Rh);
  skeleton.compute();
}

/** How far a wrist goes before it is uncomfortable (radians): bent toward the palm or the back of the hand, toward the little finger, toward the thumb, and turned over with the forearm. */
const EASY = Object.freeze({ bend: 0.80, little: 0.50, thumb: 0.30, turn: 1.15 });
/** How a wrist is bent, by the hand's turn `Rh` in the forearm's space, whose axis is `axis`: { bend, side (+ toward the little finger), turn }. */
function wristOf(Rh, axis, twist) {
  // The forearm as the hand sees it.
  const f = apply3(tr3(Rh), axis);
  return { bend: Math.atan2(f[0], dot(f, axis)), side: Math.atan2(f[2] - axis[2], dot(f, axis)), turn: twist };
}

/** How far the arm `r` (armTo's) is inside him: at the elbow, and halfway down the forearm, sleeve and all. */
const sleeveIn = (inside, { elbow, hand }) => (inside ? inside(elbow, 0.060) + inside(add(mul(elbow, 0.75), mul(hand, 0.25)), 0.058) + inside(mul(add(elbow, hand), 0.5), 0.054) + inside(add(mul(elbow, 0.2), mul(hand, 0.8)), 0.042) : 0);

/**
 * How a hand takes a grip without putting its wrist out: rolled round it, the grip slanted across the palm, and the elbow swung
 * out, by whatever leaves the wrist easiest, as near to the way it was asked for as that allows. `make(roll, slant)` gives the
 * hand's matrix; `inside(p, r)`, if given, how far a ball is in his body. Gives { roll, slant, swivel }.
 */
export function easeWrist(skeleton, S, make, { slant = 0.3, inside = null } = {}) {
  const arm = armTo(skeleton, S, make(0, slant)), m = S === 'L' ? 1 : -1, over = (v, most) => { const q = Math.abs(v) / most; return q * q * (1 + q * q); };
  const cost = ([roll, sl, swivel]) => {
    const r = arm(make(roll, sl), swivel), w = wristOf(r.Rh, r.axis, r.twist), out = m * (r.elbow[0] - r.shoulder[0]);
    return over(w.bend, EASY.bend) + over(w.side, w.side > 0 ? EASY.little : EASY.thumb) + over(w.turn, EASY.turn)
      // (An elbow neither through his ribs nor up like a wing.)
      + 150 * sleeveIn(inside, r) + 20 * Math.max(0, 0.005 - out) + 3.5 * Math.max(0, r.elbow[1] - r.shoulder[1] + 0.13) + 0.10 * swivel * swivel
      + 0.10 * (1 - Math.cos(roll)) + 0.25 * (sl - 0.35) ** 2 + 40 * r.short;
  };
  let best = null, least = Infinity;
  for (const roll of [0, 0.8, -0.8, 1.6, -1.6, 2.6]) for (const swivel of [0.1, 0.8, 1.4]) { const x = [roll, 0.4, swivel], c = cost(x); if (c < least) { least = c; best = x; } }
  const low = [-Math.PI, 0, -0.5], high = [Math.PI, 0.62, 1.9];
  for (let step = 0.4; step > 0.004; step *= 0.5) for (let go = 0; go < 3; go++) {
    let moved = false;
    for (let i = 0; i < 3; i++) for (const q of [step, -step]) { const x = best.slice(); x[i] = Math.min(high[i], Math.max(low[i], x[i] + q)); const c = cost(x); if (c < least - 1e-7) { least = c; best = x; moved = true; } }
    if (!moved) break;
  }
  return { roll: best[0], slant: best[1], swivel: best[2] };
}

/**
 * How a hand takes something small enough to lie any way in its fingers (a reel's knob, pinched): straight on from the forearm,
 * palm turned down `turn`, whatever way the thing itself points, so that a crank can go round and round in it. `at` is where, `fist`
 * fistRound's. Gives { target, swivel }, for reachHand.
 */
export function pinchWrist(skeleton, S, fist, at, { turn = 0.6, swivel = 0.45, inside = null } = {}) {
  const c = mirror(fist.middle, S), put = (R) => { const t = sub(at, apply3(R, c)); return [R[0], R[1], R[2], t[0], R[3], R[4], R[5], t[1], R[6], R[7], R[8], t[2]]; };
  const start = turnOf(boneMatrix(skeleton, skeleton.index.get(`fore${S}`))), arm = armTo(skeleton, S, put(start), swivel);
  // (Where the wrist is goes by how the hand lies, and that by where the wrist is: gone round till they agree.)
  const lay = (sw) => { let R = start, r = null; for (let i = 0; i < 12; i++) { r = arm(put(R), sw); R = mul3(r.Rf2, axisTurn(r.axis, S === 'L' ? turn : -turn)); } return { target: put(R), swivel: sw, deep: sleeveIn(inside, r) }; };
  // The elbow swung out as far as clears him, and no further.
  let best = lay(swivel);
  if (best.deep <= 0) return best;
  let low = swivel;
  for (let sw = swivel + 0.15; sw < 1.9; sw += 0.15) {
    const next = lay(sw);
    if (next.deep < best.deep) best = next;
    if (next.deep > 0) { low = sw; continue; }
    let high = sw;
    for (let i = 0; i < 7; i++) { const mid = (low + high) / 2; if (lay(mid).deep > 0) low = mid; else high = mid; }
    return lay(high);
  }
  return best;
}

/** How arm `S`'s wrist is bent as the skeleton is posed: { bend, side, turn } (radians; see EASY for what is easy). */
export function wristBend(skeleton, S) {
  const f = skeleton.index.get(`fore${S}`), h = skeleton.index.get(`hand${S}`), axis = unit(sub(skeleton.pivots[h], skeleton.pivots[f])), Rh = mul3(tr3(turnOf(boneMatrix(skeleton, f))), turnOf(boneMatrix(skeleton, h)));
  return wristOf(Rh, axis, twistAbout(Rh, axis));
}

/**
 * Brings hand `S` (its whole arm, by reachHand) in front of him, as a swordsman does to take the grip in both: across
 * his chest until `p` (a posed point that goes with the hand) is over the middle of his shoulders, and, given the way
 * the blade points (`heading`, a unit vector), turned about his chest's upright through `p` until it points straight
 * ahead of him. `amount` of the way.
 */
export function centerOn(skeleton, S, p, heading = null, amount = 1) {
  const C = boneMatrix(skeleton, skeleton.index.get('chest'));
  const across = unit([C[0], C[4], C[8]]), up = unit([C[1], C[5], C[9]]), ahead = cross(across, up);
  const l = skeleton.index.get('armL'), r = skeleton.index.get('armR');
  const at = (b) => applyMatrix(boneMatrix(skeleton, b), skeleton.pivots[b]);
  const mid = mul(add(at(l), at(r)), 0.5);
  const to = sub(p, mul(across, dot(sub(p, mid), across)));
  let turn = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (heading) {
    const a = dot(heading, across), f = dot(heading, ahead);
    if (Math.hypot(a, f) > 1e-3) {
      // (Whichever way round takes the heading's across to nothing, ahead.)
      const phi = Math.atan2(a, f);
      turn = [phi, -phi].map((x) => axisTurn(up, x)).sort((A, B) => Math.abs(dot(apply3(A, heading), across)) - Math.abs(dot(apply3(B, heading), across)))[0];
    }
  }
  // T(to) · turn · T(−p) · hand
  const M = boneMatrix(skeleton, skeleton.index.get(`hand${S}`));
  const R = mul3(turn, [M[0], M[1], M[2], M[4], M[5], M[6], M[8], M[9], M[10]]);
  const t = add(to, apply3(turn, sub([M[3], M[7], M[11]], p)));
  reachHand(skeleton, S, [R[0], R[1], R[2], t[0], R[3], R[4], R[5], t[1], R[6], R[7], R[8], t[2]], amount);
}

/**
 * How thick a held thing's grip is: the radius round its axis (its y) of most of what is in the middle half of
 * `bounds` (wrapping and all), measured off its meshes in its own frame; `fallback` if it can't be.
 */
export function gripRadius(GFX, object, bounds, fallback = 0.015) {
  if (!bounds) return fallback;
  const span = bounds.top - bounds.bottom, lo = bounds.bottom + span * 0.25, hi = bounds.top - span * 0.25;
  object.updateMatrixWorld(true);
  const inv = new GFX.Matrix4().copy(object.matrixWorld).invert(), M = new GFX.Matrix4(), v = new GFX.Vector3();
  const r = [];
  object.traverse((o) => {
    const pos = o.isMesh ? o.geometry?.attributes?.position : null;
    if (!pos) return;
    M.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(M);
      if (v.y < lo || v.y > hi) continue;
      const d = Math.hypot(v.x, v.z);
      if (d < 0.05) r.push(d);
    }
  });
  if (r.length < 8) return fallback;
  r.sort((x, y) => x - y);
  return Math.min(0.035, Math.max(0.008, r[Math.floor(r.length * 0.9)]));
}
