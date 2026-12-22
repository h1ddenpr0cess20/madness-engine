import { clamp, smooth } from './cloth.js';

/**
 * A football player and his football (props/football.js): how he carries it, and the plays he makes with it.
 *
 * The ball is what is placed; the hands are then put on it. Each hold says where the ball is and where on it each palm
 * goes, the arms are turned to bring the palms there, and every finger is closed until it meets the leather. So the
 * same grips fit either figure, any build and either hand. It all goes over whatever clip he is in: he can run, talk
 * or fall down with the ball tucked away.
 *
 * Everything here is in the skeleton's own frame: he faces +z, his left toward +x. `m` is a side: 1 left, −1 right.
 */

/** Ways to hold it: tucked under the arm, ready to pass in both hands, or by the laces in one, the arm swinging free. */
export const FOOTBALL_HOLDS = Object.freeze(['tuck', 'ready', 'grip']);

/**
 * The plays: how long each takes, the fraction of it at which the ball leaves the hand or comes to it, and how fast it is
 * going then (m/s, [toward his left, up, ahead]).
 */
export const FOOTBALL_PLAYS = Object.freeze({
  throw: Object.freeze({ seconds: 1.5, release: 0.5, velocity: Object.freeze([0, 3.4, 16]) }),
  catch: Object.freeze({ seconds: 1.5, catch: 0.42, velocity: Object.freeze([0, -2.6, -13]) }),
});
/** How fast a spiral turns, radians a second. */
const SPIN = 56;
const GRAVITY = 9.81;

const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const mix = (a, b, t) => a + (b - a) * t;
const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
/** `v` less what of it is along `n`, of length one. */
const square = (v, n) => unit(add(v, n, -dot(v, n)));

// Turns are [x, y, z]: where the three axes go.
const turn = (R, v) => [0, 1, 2].map((i) => R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2]);
const back = (R, v) => R.map((axis) => dot(axis, v));
const times = (A, B) => B.map((axis) => turn(A, axis));
/** The turn that takes frame `a` to frame `b`. */
const between = (a, b) => [0, 1, 2].map((i) => [0, 1, 2].map((r) => a.reduce((s, axis, k) => s + axis[i] * b[k][r], 0)));
/** A frame from a direction and another it is to have on its second axis. */
const frame = (d, side) => { const x = unit(d), y = square(side, x); return [x, y, cross(x, y)]; };
const about = (axis, angle) => {
  const c = Math.cos(angle), s = Math.sin(angle), rodrigues = (v) => add(add(v.map((x) => x * c), cross(axis, v), s), axis, dot(axis, v) * (1 - c));
  return [rodrigues([1, 0, 0]), rodrigues([0, 1, 0]), rodrigues([0, 0, 1])];
};
/** Euler angles for Rz·Ry·Rx, as the rig turns. */
const euler = (R) => [Math.atan2(R[1][2], R[2][2]), Math.asin(clamp(-R[0][2], -1, 1)), Math.atan2(R[0][1], R[0][0])];
const ofEuler = ([x, y, z]) => times(times(about([0, 0, 1], z), about([0, 1, 0], y)), about([1, 0, 0], x));

/** Part way (`t`) from turn `A` to turn `B`, the short way round. */
function part(A, B, t) {
  const D = between(A, B), angle = Math.acos(clamp((D[0][0] + D[1][1] + D[2][2] - 1) / 2, -1, 1));
  if (angle < 1e-6) return B;
  let axis = [D[1][2] - D[2][1], D[2][0] - D[0][2], D[0][1] - D[1][0]];
  if (Math.hypot(...axis) < 1e-5) axis = [0, 1, 2].map((i) => Math.sqrt(Math.max(0, (D[i][i] + 1) / 2)));
  return times(about(unit(axis), angle * t), A);
}

/** Through keys [[t, value], ...], a smooth curve that slows at none of them. */
function along(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [p, a, b, q] = [keys[i - 1] ?? keys[i], keys[i], keys[i + 1], keys[i + 2] ?? keys[i + 1]], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1);
  const slope = (l, r) => (r[0] - l[0] ? (n) => (r[1][n] - l[1][n]) / (r[0] - l[0]) * h : () => 0), m0 = slope(p, b), m1 = slope(a, q);
  const u2 = u * u, u3 = u2 * u;
  return a[1].map((v, n) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m0(n) + (3 * u2 - 2 * u3) * b[1][n] + (u3 - u2) * m1(n));
}

/**
 * Where a palm goes on the ball, in its own frame (+z its nose, +y its laces): how far toward the nose, how far round
 * from the side the hand is on (up, toward the laces), and which way the fingers run, from straight round it (0) to
 * along it toward the nose (π/2). For the left hand; the right's is its mirror.
 */
const GRIPS = Object.freeze({
  // Behind the middle, the fingertips over the laces.
  pass: { z: 0, round: 0.1, run: 0.7 },
  // The other hand, against the far side of it.
  support: { z: 0.003, round: -0.1, run: 0.9 },
  // Over the nose, the forearm along the ball behind it.
  tuck: { z: 0.045, round: 0, run: 1.75 },
  // Either side of the near end of a ball coming in.
  catch: { z: -0.03, round: 0, run: 0.5 },
});
/** Where the ball is for each hold, from the shoulder (and the clothes: `out` or `ahead` of them), its nose and laces, and where the elbows point. */
const PLACES = Object.freeze({
  tuck: { out: 0.045, up: -0.178, ahead: 0.14, nose: [0, 0.24, 0.97], laces: [0.35, 0.8, -0.6], pole: [0.17, -0.38, -0.9] },
  ready: { out: 0.015, up: -0.06, ahead: 0.144, nose: [0.08, 0.06, 0.8], laces: [0, 1, -0.2], pole: [0.28, -0.92, -0.27], other: [0.44, -0.48, -0.76] },
  catch: { out: 0, up: -0.07, ahead: 0.298, pole: [0.4, -0.9, 0.06] },
});
/** How far a wrist goes, in radians: bent back, bent in, to either side; and how far the forearm turns over. */
const WRIST = Object.freeze({ back: 0.95, front: 0.75, side: 0.32, over: 1.35 });
/** `x`, held within ±`most`: as it is up to most of the way, then ever slower. */
const within = (x, most) => { const a = Math.abs(x) / most; return a < 0.75 ? x : Math.sign(x) * most * (0.75 + 0.25 * Math.tanh((a - 0.75) / 0.25)); };

export function createBallHandling(GFX, { skeleton: k, body, girth }) {
  const id = (name) => k.index.get(name), pivot = (name) => k.pivots[id(name)];
  let ball = null, how = 'tuck', hand = -1, frozen = null, shown = null, inHands = false;
  const letter = (m) => (m > 0 ? 'L' : 'R');

  // Each hand at rest: the middle of its palm, the way the palm faces, the way its fingers run.
  const hands = Object.fromEntries([1, -1].map((m) => {
    const S = letter(m), wrist = pivot(`hand${S}`), knuckle = pivot(`middle1${S}`), run = unit(sub(knuckle, wrist));
    let palm = unit(cross(run, sub(pivot(`index1${S}`), pivot(`pinky1${S}`))));
    if (palm[0] * m > 0) palm = palm.map((v) => -v);
    return [m, { palm, run, across: cross(palm, run), frame: frame(run, palm), at: add(lerp(wrist, knuckle, 0.62), palm, 0.013) }];
  }));

  // ———————————————————————————————————————————————— turning the bones

  const parentOf = (i) => k.parents[i];
  const worldTurn = (i) => { const M = k.matrices, o = i * 12; return [0, 1, 2].map((c) => unit([M[o + c], M[o + 4 + c], M[o + 8 + c]])); };
  const through = (i, p) => { const M = k.matrices, o = i * 12; return [0, 1, 2].map((r) => M[o + r * 4] * p[0] + M[o + r * 4 + 1] * p[1] + M[o + r * 4 + 2] * p[2] + M[o + r * 4 + 3]); };
  /** Turns bone `i` so what was so at rest is turned by `R` in all. */
  function setTurn(i, R) {
    // (Its parent's turn undone first.)
    const P = worldTurn(parentOf(i)), r = k.pose[i].rot;
    [r[0], r[1], r[2]] = euler(R.map((axis) => back(P, axis)));
    k.computeBone(i);
  }

  /**
   * Bends a limb of three bones so the third's joint comes to `to`, its middle joint toward `pole`, and the third is
   * turned by `end`. With `m`, it is that arm: the wrist goes no further than one does (WRIST), and the forearm takes up
   * most of its turning over, as its two bones do. Returns how the third is turned.
   */
  function limb(names, to, pole, end, restPole, m = 0) {
    const [a, b, c] = names.map(id), [A, B, C] = [a, b, c].map((i) => k.pivots[i]);
    for (const i of [b, c]) k.pose[i].move.fill(0);
    const from = through(parentOf(a), add(A, k.pose[a].move)), l1 = Math.hypot(...sub(B, A)), l2 = Math.hypot(...sub(C, B));
    const way = sub(to, from), d = clamp(Math.hypot(...way), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998), u = unit(way);
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), side = square(pole, u);
    const elbow = add(add(from, u, x), side, h), tip = add(from, u, d);
    setTurn(a, between(frame(sub(B, A), restPole), frame(sub(elbow, from), side)));
    const low = unit(sub(tip, elbow)), R = between(frame(sub(C, B), restPole), frame(low, side));
    if (m && end) {
      // The hand from the forearm: turned over about its length, then bent.
      const D = times(end, [0, 1, 2].map((i) => R.map((axis) => axis[i]))), run = turn(D, low), hinge = cross(low, run), bend = Math.atan2(Math.hypot(...hinge), dot(low, run));
      const bent = (to3, angle) => about(angle > 1e-6 ? unit(cross(low, to3)) : low, angle), unbent = times(about(bend > 1e-6 ? unit(hinge) : low, -bend), D);
      const mark = square(side, low), marked = turn(unbent, mark), over = Math.atan2(dot(cross(mark, marked), low), dot(mark, marked)), turned = within(over, WRIST.over);
      const O = times(about(low, turned), R), palm = turn(O, hands[m].palm), across = turn(O, hands[m].across), far = Math.hypot(dot(run, palm), dot(run, across)) || 1;
      const inward = bend * dot(run, palm) / far, aside = bend * dot(run, across) / far;
      const i = within(inward, inward < 0 ? WRIST.back : WRIST.front), j = within(aside, WRIST.side), angle = Math.hypot(i, j);
      end = times(bent(add(palm.map((v) => v * i), across, j), angle), O);
      setTurn(b, times(about(low, turned * 0.7), R));
    } else setTurn(b, R);
    if (end) setTurn(c, end);
    else { k.pose[c].rot.fill(0); k.computeBone(c); }
    return end;
  }

  // ———————————————————————————————————————————————— the hands on the ball

  const size = () => 1 / body.scale.x;
  const radius = (z) => (ball ? ball.radiusAt(z / size()) : 0.085 * (1 - (z / 0.1413) ** 2) ** 0.72) * size();
  const LENGTH = 0.1413;
  /** How far outside the ball a point of its own frame is, nearly. */
  function outside(p) {
    const L = LENGTH * size(), z = clamp(p[2], -L * 0.985, L * 0.985), r = radius(z), slope = (radius(z + 1e-4) - radius(z - 1e-4)) / 2e-4;
    return (Math.hypot(p[0], p[1]) - r) / Math.hypot(1, slope) + Math.max(0, Math.abs(p[2]) - L);
  }
  /** Where the hand on side `m` is when it has the ball at { at, turn } by `grip`: { turn, wrist, rel } (rel: the ball in the hand's rest frame). */
  function handOn({ at, turn: B }, grip, m) {
    const s = size(), z = grip.z * s, r = radius(z), slope = (radius(z + 1e-4) - radius(z - 1e-4)) / 2e-4;
    const out = [m * Math.cos(grip.round), Math.sin(grip.round), 0], spot = [out[0] * r, out[1] * r, z], n = unit([out[0], out[1], -slope]);
    const palm = n.map((v) => -v), round = [-m * Math.sin(grip.round), Math.cos(grip.round), 0], run = square([0, 1, 2].map((i) => round[i] * Math.cos(grip.run) + (i === 2 ? Math.sin(grip.run) : 0)), n), rest = hands[m];
    // The hand's rest frame in the ball's, then in the world's.
    const inBall = between(rest.frame, frame(run, palm)), R = times(B, inBall), S = letter(m);
    const contact = add(at, turn(B, spot));
    return { turn: R, wrist: add(contact, turn(R, sub(pivot(`hand${S}`), rest.at))), spot, inBall };
  }

  /** Every finger's turns for a grip, closed joint by joint until each meets the ball. */
  const fits = new Map();
  function fingersOn(name, m) {
    const key = `${name}${m}${size().toFixed(4)}`;
    if (fits.has(key)) return fits.get(key);
    const { spot, inBall } = handOn({ at: [0, 0, 0], turn: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, GRIPS[name], m), rest = hands[m], S = letter(m), fit = {};
    const toBall = (p) => add(turn(inBall, sub(p, rest.at)), spot);
    for (const finger of ['thumb', ...FINGERS]) {
      const joints = [1, 2, 3].map((n) => pivot(`${finger}${n}${S}`));
      joints.push(add(joints[2], sub(joints[2], joints[1]), 0.85));
      const axis = unit(cross(sub(joints[3], joints[0]), rest.palm)), first = finger === 'thumb' ? -0.7 : -0.35, gap = finger === 'thumb' ? 0.0135 : 0.0105;
      let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], at = joints[0];
      // The fingers fan a little over the leather.
      const fan = { thumb: 0, index: 0.13, middle: 0.03, ring: -0.06, pinky: -0.16 }[finger];
      if (fan) R = about(rest.palm, fan * Math.sign(dot(cross(rest.palm, rest.run), sub(pivot(`index1${S}`), pivot(`pinky1${S}`)))));
      let before = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      for (let n = 0; n < 3; n++) {
        const bone = sub(joints[n + 1], joints[n]), end = (angle) => add(at, turn(times(R, about(axis, angle)), bone));
        // From open, closed until the far end of the bone would touch.
        let angle = first;
        while (angle < 1.35 && outside(toBall(end(angle + 0.03))) > gap) angle += 0.03;
        if (angle >= 1.34) angle = 0.55;
        R = times(R, about(axis, angle));
        at = end(0);
        fit[`${finger}${n + 1}${S}`] = euler(R.map((v) => back(before, v)));
        before = R;
      }
    }
    fits.set(key, fit);
    return fit;
  }

  /** Puts the hand on side `m` on the ball, as much as `amount`, its elbow toward `pole`. Returns where the ball is in that hand, if the wrist would not go all the way. */
  function take(place, grip, m, pole, amount = 1, shape = GRIPS[grip]) {
    if (amount <= 0) return place;
    const S = letter(m), names = [`arm${S}`, `fore${S}`, `hand${S}`], fit = fingersOn(grip, m), on = handOn(place, shape, m);
    let held;
    eased([...names, ...Object.keys(fit)], amount, () => {
      held = limb(names, on.wrist, pole, on.turn, [0, 0, -1], m);
      for (const [name, e] of Object.entries(fit)) { const r = k.pose[id(name)].rot; [r[0], r[1], r[2]] = e; }
    });
    const H = times(held, [0, 1, 2].map((i) => on.inBall.map((axis) => axis[i])));
    return { at: add(add(on.wrist, turn(held, sub(hands[m].at, pivot(`hand${S}`)))), turn(H, on.spot), -1), turn: H };
  }
  /** What `change` makes of the bones `names`, blended with how they were. */
  function eased(names, amount, change) {
    const was = amount < 1 ? names.map((n) => k.pose[id(n)].rot.slice()) : null;
    change();
    if (!was) return;
    names.forEach((n, i) => {
      const r = k.pose[id(n)].rot;
      [r[0], r[1], r[2]] = euler(part(ofEuler(was[i]), ofEuler(r), amount));
      k.computeBone(id(n));
    });
  }

  // ———————————————————————————————————————————————— where the ball is

  /** The ball turned so its nose goes along `nose`, its laces up toward `laces`. */
  const aimed = (nose, laces) => { const z = unit(nose), y = square(laces, z); return [cross(y, z), y, z]; };
  const onChest = ({ at, turn: R }) => { const c = id('chest'); return { at: through(c, at), turn: times(worldTurn(c), R) }; };
  const shoulder = (m) => pivot(`arm${letter(m)}`);

  const mirrored = ([x, y, z], m) => [x * m, y, z];
  function tucked(m) {
    const A = shoulder(m), s = A[1] / 1.524, P = PLACES.tuck, y = A[1] + P.up * s;
    const out = Math.max(girth(y).side + P.out * size(), Math.abs(A[0]) + 0.01);
    return onChest({ at: [m * out, y, A[2] + P.ahead * s], turn: aimed(mirrored(P.nose, m), mirrored(P.laces, m)) });
  }
  function readied(m) {
    const A = shoulder(m), s = A[1] / 1.524, P = PLACES.ready, y = A[1] + P.up * s;
    return onChest({ at: [m * P.out, y, girth(y).front + P.ahead * s], turn: aimed(mirrored(P.nose, m), mirrored(P.laces, m)) });
  }
  const poles = Object.fromEntries([['tuck', PLACES.tuck, 'pole'], ['ready', PLACES.ready, 'pole'], ['other', PLACES.ready, 'other'], ['catch', PLACES.catch, 'pole']].map(([name, P, key]) => [name, (m) => mirrored(P[key], m)]));

  function holding(m) {
    if (how === 'grip') {
      const S = letter(m), fit = fingersOn('pass', m), { spot, inBall } = handOn({ at: [0, 0, 0], turn: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, GRIPS.pass, m);
      for (const [name, e] of Object.entries(fit)) { const r = k.pose[id(name)].rot; [r[0], r[1], r[2]] = e; }
      const H = id(`hand${S}`), R = times(worldTurn(H), [0, 1, 2].map((i) => inBall.map((axis) => axis[i])));
      return { at: add(through(H, hands[m].at), turn(R, spot), -1), turn: R };
    }
    const place = take(how === 'tuck' ? tucked(m) : readied(m), how === 'tuck' ? 'tuck' : 'pass', m, poles[how](m));
    if (how === 'ready') take(place, 'support', -m, poles.other(-m));
    return place;
  }

  // ———————————————————————————————————————————————— the plays

  /** Turns the hips and what is above them, and plants the feet where they were but for `steps` ({ [side]: [across, up, ahead, heel up] }). */
  function stand({ sink = 0, shift = 0, yaw = 0, twist = 0, lean = 0, steps = {} }) {
    k.compute();
    const feet = [1, -1].map((m) => { const f = id(`foot${letter(m)}`); return { m, at: through(f, k.pivots[f]), turn: worldTurn(f) }; });
    k.move('hips', 0, sink, shift).turn('hips', lean * 0.25, yaw).turn('spine', lean * 0.4, twist * 0.45).turn('chest', lean * 0.35, twist * 0.55);
    k.turn('neck', -lean * 0.4, -(yaw + twist) * 0.45).turn('head', -lean * 0.3, -(yaw + twist) * 0.4);
    k.compute();
    for (const { m, at, turn: R } of feet) {
      const S = letter(m), [x = 0, y = 0, z = 0, heel = 0] = steps[m] ?? [];
      limb([`thigh${S}`, `shin${S}`, `foot${S}`], add(at, [x * m, y, z]), [m * 0.12, 0, 1], times(about([1, 0, 0], heel), R), [0, 0, 1]);
    }
    k.compute();
  }

  // The throw, by a right-hander as he sees it: the ball from his shoulder ([out, up, ahead]), its nose, its laces, and the way the elbow points.
  const THROW = [
    [0.17, [0.15, -0.03, 0.05, 0.45, 0.35, 0.8, 0, 1, -0.3, 0.8, -0.8, -0.35]],
    [0.33, [0.13, 0.2, -0.13, 0.62, 0.3, 0.72, -0.2, 1, -0.3, 1, -0.25, -0.05]],
    [0.41, [0.14, 0.31, -0.04, 0.35, 0.25, 0.9, -0.1, 1, -0.25, 1, -0.2, 0.25]],
    [0.5, [0.07, 0.44, 0.27, 0.05, 0.22, 1, 0, 1, -0.2, 0.9, -0.3, 0.2]],
    [0.57, [0.02, 0.27, 0.45, 0.95, 0.25, 0.1, 0, 0.45, 0.9, 0.9, 0.1, 0.1]],
    [0.68, [-0.22, -0.2, 0.42, 0.45, 0.85, 0.3, -0.35, -0.5, 0.8, 0.8, 0.15, -0.1]],
    [0.86, [-0.2, -0.36, 0.26, 0.4, 0.8, 0.35, -0.35, -0.5, 0.8, 0.7, -0.4, -0.4]],
  ];

  function throwing(m, t) {
    const { release, seconds, velocity } = FOOTBALL_PLAYS.throw;
    const one = (keys) => along(keys.map(([a, v]) => [a, [v]]), t)[0], home = smooth(0.8, 1, t);
    const lead = along([[0, [0, 0, 0.1]], [0.2, [0, 0, 0.1]], [0.31, [0.02, 0.09, 0.2]], [0.42, [0.03, 0, 0.36]], [0.8, [0.03, 0, 0.36]], [0.9, [0.01, 0.05, 0.2]], [1, [0, 0, 0.1]]], t);
    const rear = along([[0, [0, 0, -0.16, 0]], [0.42, [0.02, 0, -0.17, 0.1]], [0.52, [0, 0.035, -0.13, 0.55]], [0.68, [0, 0.07, 0.0, 0.7]], [0.82, [0, 0.03, -0.06, 0.35]], [1, [0, 0, -0.16, 0]]], t);
    stand({
      sink: one([[0, -0.03], [0.3, -0.055], [0.5, -0.07], [0.7, -0.06], [1, -0.03]]), shift: one([[0, -0.03], [0.25, -0.08], [0.5, 0.11], [0.7, 0.17], [1, -0.03]]),
      yaw: m * one([[0, 0.35], [0.3, 0.55], [0.46, 0], [0.62, -0.3], [0.8, -0.2], [1, 0.35]]), twist: m * one([[0, 0.2], [0.34, 0.55], [0.5, -0.12], [0.64, -0.5], [0.8, -0.3], [1, 0.2]]),
      lean: one([[0, 0.04], [0.32, -0.12], [0.5, 0.14], [0.66, 0.42], [0.8, 0.3], [1, 0.04]]), steps: { [-m]: lead, [m]: rear },
    });
    const up = one([[0, 0], [0.33, 0.28], [0.5, 0.4], [0.66, 0.05], [1, 0]]);
    k.turn(`clavicle${letter(m)}`, 0, 0, m * up);
    k.compute();
    const ready = readied(m), S = through(id(`clavicle${letter(m)}`), shoulder(m)), s = shoulder(m)[1] / 1.524;
    const v = along(THROW, t), sided = (a) => [v[a] * m, v[a + 1], v[a + 2]];
    const swung = { at: add(S, sided(0), s), turn: aimed(sided(3), sided(6)) }, off = Math.max(1 - smooth(0.04, 0.17, t), home);
    const aim = { at: lerp(swung.at, ready.at, off), turn: part(swung.turn, ready.turn, off) };
    const place = take(aim, 'pass', m, lerp(sided(9), poles.ready(m), off));
    // The other hand stays with it until it goes back, then points the way, then pulls in.
    const O = through(id(`clavicle${letter(-m)}`), shoulder(-m)), free = letter(-m);
    const reachTo = along([[0.1, [0.02, -0.08, 0.3]], [0.32, [0.08, 0.0, 0.47]], [0.5, [0.05, -0.2, 0.2]], [0.66, [0.08, -0.26, 0.08]], [0.9, [0.02, -0.22, 0.2]]], t);
    limb([`arm${free}`, `fore${free}`, `hand${free}`], add(O, [reachTo[0] * -m, reachTo[1], reachTo[2]], s), [-m * 0.7, -0.8, -0.4], null, [0, 0, -1]);
    take(place, 'support', -m, poles.other(-m), Math.max(1 - smooth(0.08, 0.2, t), home));
    if (t < release) return { place, held: true };
    return { place: flown('throw', m, (t - release) * seconds, velocity), held: false };
  }

  /** Where the ball is `dt` seconds after it left the hand (or before it comes to it). */
  function flown(play, m, dt, velocity) {
    const from = play === 'throw' ? leaving[m] : arriving(m);
    const at = add(from.at, [velocity[0], velocity[1] - GRAVITY / 2 * dt, velocity[2]], dt * size());
    // (Either end may be called its nose: the far one, coming or going.)
    const nose = [velocity[0], velocity[1] - GRAVITY * dt, velocity[2]].map((v) => v * Math.sign(velocity[2])), first = play === 'throw' ? smooth(0, 0.08, dt) : 1;
    const path = aimed(nose, from.turn[1]), R = play === 'throw' ? part(from.turn, path, first) : path;
    // (A right-hander's spiral turns clockwise, seen from behind.)
    return { at, turn: times(about(R[2], -m * SPIN * dt), R) };
  }
  /** Where the ball is as it leaves the hand, worked out as the throw is first seen to pass there. */
  const leaving = {};
  function arriving(m) {
    const eye = pivot('eyeL'), s = eye[1] / 1.8, P = PLACES.catch;
    return { at: [m * P.out * s, eye[1] + P.up * s, eye[2] + P.ahead * s], turn: aimed(FOOTBALL_PLAYS.catch.velocity.map((v) => -v), [0, 1, 0]) };
  }

  function catching(m, t) {
    const play = FOOTBALL_PLAYS.catch, at = play.catch, give = smooth(at - 0.04, at + 0.12, t), up = smooth(0.04, at - 0.08, t) * (1 - smooth(0.7, 0.95, t));
    stand({ sink: -0.05 * up - 0.03 * give * up, shift: 0.02 * up - 0.05 * give * up, lean: 0.12 * up, twist: m * 0.3 * smooth(at, 0.7, t) * (1 - smooth(0.75, 1, t)), steps: { [m]: [0.02 * up, 0, -0.12 * up, 0], [-m]: [0.02 * up, 0, 0.1 * up] } });
    // Out to meet it, both hands; in to the chest; and away under the arm.
    const there = arriving(m), away = tucked(m), A = readied(m), k1 = smooth(at, 0.62, t), k2 = smooth(0.56, 0.84, t);
    const chestward = { at: lerp(there.at, A.at, k1), turn: there.turn }, aim = { at: lerp(chestward.at, away.at, k2), turn: part(there.turn, away.turn, smooth(at + 0.06, 0.84, t)) };
    const turnedTo = smooth(at + 0.06, 0.8, t), g = GRIPS.catch, h = GRIPS.tuck, amount = smooth(0.02, at - 0.1, t);
    const shape = { z: mix(g.z, h.z, turnedTo), round: mix(g.round, h.round, turnedTo), run: mix(g.run, h.run, turnedTo) };
    const inHand = take(aim, 'tuck', m, lerp(poles.catch(m), poles.tuck(m), k2), amount, shape), own = smooth(at, at + 0.1, t);
    const place = { at: lerp(aim.at, inHand.at, own), turn: part(aim.turn, inHand.turn, own) };
    take(place, 'catch', -m, poles.catch(-m), amount * (1 - smooth(0.58, 0.8, t)));
    if (t >= at) return { place, held: true };
    return { place: flown('catch', m, (t - at) * play.seconds, play.velocity), held: false };
  }

  // ———————————————————————————————————————————————— what the player calls

  const matrix = new GFX.Matrix4();
  function lay({ at, turn: R }) {
    const s = size(), M = ball.group.matrix;
    M.set(R[0][0], R[1][0], R[2][0], at[0], R[0][1], R[1][1], R[2][1], at[1], R[0][2], R[1][2], R[2][2], at[2], 0, 0, 0, 1);
    M.multiply(matrix.makeScale(s, s, s));
    ball.group.matrixWorldNeedsUpdate = true;
  }

  /** The skeleton, posed by a clip, given the ball or the play it is in (`play`, at `t`). `blend`: how far he is from how he was when frozen. */
  function pose(play, t, blend = 1) {
    if (!ball && !play) return;
    k.compute();
    if (play === 'throw' && !leaving[hand]) {
      // Where it leaves the hand is where the swing has it at that moment.
      const was = k.pose.map((p) => [p.rot.slice(), p.move.slice()]);
      leaving[hand] = throwing(hand, FOOTBALL_PLAYS.throw.release - 1e-9).place;
      k.pose.forEach((p, i) => { was[i][0].forEach((v, a) => { p.rot[a] = v; }); was[i][1].forEach((v, a) => { p.move[a] = v; }); });
      k.compute();
    }
    let place;
    inHands = true;
    if (play) ({ place, held: inHands } = play === 'throw' ? throwing(hand, t) : catching(hand, t));
    else place = holding(hand);
    if (blend < 1 && frozen) {
      k.pose.forEach((p, i) => {
        [p.rot[0], p.rot[1], p.rot[2]] = euler(part(ofEuler(frozen.rots[i]), ofEuler(p.rot), blend));
        for (let a = 0; a < 3; a++) p.move[a] = mix(frozen.moves[i][a], p.move[a], blend);
      });
      if (frozen.place && frozen.held && inHands) place = { at: lerp(frozen.place.at, place.at, blend), turn: part(frozen.place.turn, place.turn, blend) };
    }
    shown = place;
    if (ball) lay(place);
  }

  return {
    pose,
    get ball() { return ball; },
    get how() { return how; },
    get hand() { return letter(hand); },
    /** Whether hand `S` is on the ball. */
    uses: (S) => Boolean(ball) && (S === letter(hand) || how === 'ready'),
    /** Whether the ball is in his hands, or in the air. */
    get held() { return Boolean(ball) && inHands; },
    freeze() { frozen = { rots: k.pose.map((p) => p.rot.slice()), moves: k.pose.map((p) => p.move.slice()), place: ball && shown, held: inHands }; },
    take(thing, S, as) {
      ball = thing;
      hand = S === 'L' ? 1 : -1;
      how = as;
      delete leaving[1]; delete leaving[-1];
      thing.group.matrixAutoUpdate = false;
      body.add(thing.group);
    },
    /** His build has changed: what is worked out from it is again. */
    refit() { delete leaving[1]; delete leaving[-1]; },
    /** Lets go of it: it is left, out of the scene, placed in the world where he had it. */
    drop() {
      const thing = ball;
      if (!thing) return null;
      thing.group.updateWorldMatrix(true, false);
      const at = thing.group.matrixWorld.clone();
      body.remove(thing.group);
      at.decompose(thing.group.position, thing.group.quaternion, thing.group.scale);
      thing.group.scale.set(1, 1, 1);
      thing.group.matrixAutoUpdate = true;
      ball = null;
      return thing;
    },
  };
}

/** Whether `thing` is a football (props/football.js). */
export const isFootball = (thing) => typeof thing?.radiusAt === 'function' && Boolean(thing.dimensions?.longCircumference);
