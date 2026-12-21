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

/**
 * The hand shape that closes fist `f` (fistRound's) on its grip turned `slant` across the palm (see heldRest): each
 * finger curled as far as it goes before it would press into the grip, a finger's half-thickness off it (the little
 * finger, shorter and set higher, less than the rest; across a slanted grip, each as far as it is from it).
 */
export function wrapShape(fingers, f, slant = 0) {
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
  // The thumb, which lies along the palm at rest (where the grip now is), turned across the grip only as far as
  // takes its pad clear round it.
  let thumb = 1;
  for (let s = 0; s <= 1.6001; s += 0.02) {
    const J = curled(fingers, 'thumb', GRIP_THUMB.map((a) => a * s));
    if (Math.min(off(J[2]), off(J[3])) >= clear - 0.0005) { thumb = s; break; }
  }
  return { ...f.shape, thumb: GRIP_THUMB.map((a) => a * thumb), each };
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

/**
 * Turns arm `S` (the upper arm, the forearm and the hand) so that the hand's matrix becomes `target` (3×4, rest
 * points to posed), `amount` of the way from the pose it has: the wrist to where the target has it (the elbow bent
 * as far as that takes, out the way the pose had it), the hand turned to match, the forearm taking half its twist.
 * The skeleton is worked out again after.
 */
export function reachHand(skeleton, S, target, amount = 1) {
  const ia = skeleton.index.get(`arm${S}`), ifo = skeleton.index.get(`fore${S}`), ih = skeleton.index.get(`hand${S}`);
  const s0 = skeleton.pivots[ia], e0 = skeleton.pivots[ifo], w0 = skeleton.pivots[ih];
  const Ma = boneMatrix(skeleton, ia), Mf = boneMatrix(skeleton, ifo);
  const Mp = boneMatrix(skeleton, skeleton.parents[ia]);
  const s = applyMatrix(Ma, s0), e = applyMatrix(Mf, e0);
  const wT = applyMatrix(target, w0);
  const a = len(sub(e0, s0)), b = len(sub(w0, e0));
  const toward = sub(wT, s), u = unit(toward);
  const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, len(toward)));
  const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  // The elbow out the way the pose has it bent (or down and out, if the arm was straight at the target).
  let pole = sub(e, s);
  pole = sub(pole, mul(u, dot(pole, u)));
  if (len(pole) < 1e-4) pole = sub([S === 'L' ? 0.5 : -0.5, -1, -0.2], mul(u, dot([S === 'L' ? 0.5 : -0.5, -1, -0.2], u)));
  const v = unit(pole);
  const eT = add(s, mul(add(mul(u, cosA), mul(v, sinA)), a));
  // The upper arm: the least turn from where it points now to where it must.
  const Ra = turnOf(Ma), Rp = turnOf(Mp), Rf = turnOf(Mf);
  const Ra2 = mul3(between(unit(sub(e, s)), unit(sub(eT, s))), Ra);
  // The forearm, carried with it, then the least turn to point at the wrist.
  let Rf2 = mul3(Ra2, mul3(tr3(Ra), Rf));
  Rf2 = mul3(between(unit(apply3(Rf2, sub(w0, e0))), unit(sub(wT, eT))), Rf2);
  // The hand as the target has it; half its twist about the forearm taken by the forearm.
  let Rh = mul3(tr3(Rf2), turnOf(target));
  const axis = unit(sub(w0, e0));
  const half = axisTurn(axis, 0.5 * twistAbout(Rh, axis));
  Rf2 = mul3(Rf2, half);
  Rh = mul3(tr3(half), Rh);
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
