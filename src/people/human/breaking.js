/**
 * Breaking (the `dance` clip's `toprock`, `six-step`, `coffee-grinder`, `flare`, `backspin`, `windmill`, `worm`,
 * `baby-freeze` and `air-freeze`).
 *
 * What a breaker's weight is on does not slide, so these are made from the floor up: his hands and feet are put at
 * spots on the floor, his trunk where it belongs between them, and the arms and legs bent to reach (sling/reach.js).
 * Spots are in meters for a man whose hips are 0.925 m up, and scaled to whoever dances. `b` goes round 0..2π once a loop.
 *
 * Round him, directions are an angle from straight behind him, going by his left (π/2), the front (π) and his right.
 */

import { ease, hump, pos } from '../../motion.js';
import { ARM, LEG, elbowOf, legOf, reachLimb } from '../sling/reach.js';
import { add, applied, basis, cross, dot, eulerOf, handsOf, mat, mul, scaled, sub, transpose, turn, unit } from '../sling/hand.js';

const TAU = Math.PI * 2;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const SIDES = [['L', 1], ['R', -1]];
const lerp = (p, q, f) => p.map((v, j) => v + (q[j] - v) * f);
const wrap = (a) => a - Math.round(a / TAU) * TAU;
/** 1 while angle `a` is within `half` of `mid`, eased off over `soft` more. */
const near = (a, mid, half, soft) => 1 - ease((Math.abs(wrap(a - mid)) - half) / soft);
/** The way `a` round him, level. */
const heading = (a, up = 0) => [Math.sin(a) * Math.cos(up), Math.sin(up), -Math.cos(a) * Math.cos(up)];
const turned = (x, y = 0, z = 0) => mul(mul(turn(Z, z), turn(Y, y)), turn(X, x));
/** The least turn that stands him along `u` rather than straight up. */
function leaning(u) {
  const axis = cross(Y, u), s = Math.hypot(...axis);
  return s < 1e-6 ? turn(X, 0) : turn(unit(axis), Math.atan2(s, u[1]));
}

const readers = new WeakMap();
/** What reaches: his arms and legs as they are at rest, and how much bigger or smaller he is than the man the spots are for. */
function limbs(k) {
  if (!readers.has(k)) readers.set(k, handsOf(k));
  const hands = readers.get(k)();
  return { hands, legs: { L: legOf(k, 'L'), R: legOf(k, 'R') }, size: k.pivots[k.index.get('hips')][1] / 0.925 };
}
const set = (k, bone, r) => k.bone(bone).rot.splice(0, 3, ...r);

/** The trunk: turned `R`, its shoulders' middle at `shoulders` (or its hips at `hips`), the back bent by `spine` and `chest`, the head by `head` (half of it the neck's). */
function trunk(k, me, { R, shoulders = null, hips = null, spine = [0, 0, 0], chest = [0, 0, 0], head = [0, 0, 0] }) {
  // (Not breathing: his arms are holding him up.)
  k.bone('chest').scale.fill(1);
  for (const [S] of SIDES) k.bone(`clavicle${S}`).rot.fill(0);
  k.bone('root').rot.fill(0); k.bone('root').move.fill(0);
  set(k, 'hips', eulerOf(R)); set(k, 'spine', spine); set(k, 'chest', chest);
  set(k, 'neck', head.map((v) => v / 2)); set(k, 'head', head.map((v) => v / 2));
  const H = k.bone('hips').move, pivot = k.pivots[k.index.get('hips')];
  if (hips) H.splice(0, 3, ...sub(scaled(hips, me.size), pivot));
  else {
    H.fill(0); k.compute();
    const at = scaled(add(k.point('armL', me.hands.L.shoulder), k.point('armR', me.hands.R.shoulder)), 0.5);
    H.splice(0, 3, ...sub(scaled(shoulders, me.size), at));
  }
  k.compute();
}
/** Foot `S` with the ball of it `lift` over the floor at [x, z], turned out `yaw`, up on its toes by `toe`; the knee toward `pole`. */
function step(k, me, S, [x, z], { lift = 0, yaw = 0, toe = 0, pole = heading(Math.PI), amount = 1 } = {}) {
  const ball = k.pivots[k.index.get(`toes${S}`)], R = turned(toe, yaw), n = me.size;
  reachLimb(k, me.legs[S], { R, p: sub([x * n, ball[1] + lift * n, z * n], applied(R, ball)) }, { kind: LEG, pole, amount });
  set(k, `toes${S}`, [-toe * (1 - ease(lift / 0.06)), 0, 0]);
  k.compute();
}
/** Leg `S` thrown out in the air along `way`, `bend` (0..1) of its length folded away at the knee, which points toward `pole`, the toes pointed. */
function kick(k, me, S, way, { bend = 0, pole, point = 0.55, amount = 1 }) {
  const leg = me.legs[S], hips = mat(k, 'hips'), hip = applied(hips.R, leg.shoulder, hips.p);
  const ankle = add(hip, scaled(unit(way), (leg.upper + leg.lower) * (0.995 - bend)));
  const { elbow: knee, hit } = elbowOf(leg, hip, ankle, pole), down = unit(sub(hit, knee));
  // (The foot goes on the way the knee bends: across the hinge from the shin.)
  const f = bend > 0.02 ? unit(sub(knee, scaled(add(hip, hit), 0.5))) : pole, front = unit(sub(f, scaled(down, dot(f, down))));
  const R = mul(basis(cross(scaled(down, -1), front), scaled(down, -1), front), turn(X, point));
  reachLimb(k, leg, { R, p: sub(hit, applied(R, leg.wrist)) }, { kind: LEG, pole, amount });
  set(k, `toes${S}`, [0, 0, 0]);
  k.compute();
}
/** Palm `S` flat on the floor (the wrist over [x, z]), the fingers pointing `yaw` round from the front to his left; the elbow toward `pole`. */
function palm(k, me, S, [x, z], { yaw = 0, pole = [0, 0, -1], lift = 0, amount = 1 } = {}) {
  if (amount <= 0) return;
  const hand = me.hands[S], m = S === 'L' ? 1 : -1, along = [Math.sin(yaw), 0, Math.cos(yaw)], down = [0, -1, 0], n = me.size;
  const R = mul(basis(along, scaled(cross(down, along), m), down), transpose(hand.axes));
  reachLimb(k, hand, { R, p: sub([x * n, (0.052 + lift) * n, z * n], applied(R, hand.wrist)) }, { kind: ARM, pole, amount });
  k.compute();
}
/** Arm `S` free: the wrist off [out, up, forward] of the shoulder as his chest has it (in arms' lengths), the elbow toward `pole` (so too). */
function wave(k, me, S, [out, up, fwd], pole = [0.4, -1, -0.4], amount = 1) {
  const m = S === 'L' ? 1 : -1, arm = me.hands[S], chest = mat(k, 'chest'), long = arm.upper + arm.lower, mine = ([a, b, c]) => applied(chest.R, [m * a, b, c]);
  const shoulder = applied(chest.R, arm.shoulder, chest.p), wrist = add(shoulder, scaled(mine([out, up, fwd]), long));
  // (Neither the hand nor the elbow through the floor, however low his shoulder is.)
  const low = 1 - ease((shoulder[1] - 0.12) / 0.3), toward = add(mine(pole), [0, 2.2 * low, 0]);
  wrist[1] = Math.max(wrist[1], 0.15);
  const { elbow, hit } = elbowOf(arm, shoulder, wrist, toward), along = unit(sub(hit, elbow)), over = unit(sub(toward, scaled(along, dot(toward, along))));
  const flat = scaled(over, 1), index = scaled(cross(flat, along), m);
  const R = mul(basis(along, index, flat), transpose(arm.axes));
  reachLimb(k, arm, { R, p: sub(hit, applied(R, arm.wrist)) }, { kind: ARM, pole: toward, amount });
  k.compute();
}

/** Hand `S` lifted until none of it is through the floor (on its way down it can dip there), the hand itself turned as it is. */
function clear(k, me, S, pole) {
  const tip = k.pivots[k.index.get(`middle3${S}`)], now = mat(k, `hand${S}`), low = Math.min(k.point(`hand${S}`, me.hands[S].wrist)[1] - 0.04, k.point(`middle3${S}`, tip)[1] - 0.03);
  if (low >= 0) return;
  reachLimb(k, me.hands[S], { R: now.R, p: add(now.p, [0, -low, 0]) }, { kind: ARM, pole });
  k.compute();
}

/**
 * Where a foot is at count `c` of `counts`: `marks` are the spots it lands on, [count, x, z, yaw], the last foot-fall
 * held until `quick` counts before the next, when it is picked up `high` and swung there. Spots given by how far round
 * they are (rather than x) are `full` further on each time about.
 */
function footfall(c, counts, marks, quick = 0.6, high = 0.09, full = 0) {
  let i = marks.length - 1;
  while (i >= 0 && marks[i][0] > c) i--;
  const last = i === marks.length - 1, here = [...marks.at(i)], next = [...marks[last ? 0 : i + 1]];
  if (i < 0) here[1] -= full;
  if (last) { next[0] += counts; next[1] += full; }
  const t = (c - next[0] + quick) / quick, f = ease(t), up = t > 0 ? hump(Math.min(1, t)) : 0;
  return { at: lerp(here.slice(1, 3), next.slice(1, 3), f), yaw: (here[3] ?? 0) + ((next[3] ?? 0) - (here[3] ?? 0)) * f, lift: high * up, toe: 0.5 * up };
}
const put = (k, me, S, f, more) => step(k, me, S, f.at, { lift: f.lift, yaw: f.yaw, toe: f.toe, ...more });

export const BREAKING = {
  // Toprock, the breaker's upright opening (the Indian step): a foot stepped across in front as the arms are flung wide,
  // and back home as they cross on his chest, then the other, bouncing on every beat.
  toprock: {
    period: 2, hands: 'loose', ground: 'spots',
    move(k, b) {
      const me = limbs(k), c = (b / TAU) * 4;
      const R = footfall(c, 4, [[0, 0.1, 0.32, 0.25], [1, -0.17, -0.06, -0.35]], 0.55, 0.12);
      const L = footfall(c, 4, [[2, -0.1, 0.32, -0.25], [3, 0.17, -0.06, 0.35]], 0.55, 0.12);
      // Open on counts 0 and 2 (over the foot that crossed), shut on 1 and 3.
      const open = 0.5 + 0.5 * Math.cos(b * 2), side = Math.cos(b), bounce = 0.5 + 0.5 * Math.cos(b * 4);
      const crossR = open * pos(side), crossL = open * pos(-side);
      trunk(k, me, {
        R: turned(0.1 + 0.06 * open, 0.4 * side * open, -0.05 * side * open), hips: [0.03 * side * open, 0.875 - 0.045 * bounce, 0.09 * open - 0.01],
        spine: [0.06, -0.1 * side * open, 0], chest: [0.05 - 0.1 * open, -0.2 * side * open, 0], head: [0.12 * bounce - 0.08, -0.15 * side * open, 0],
      });
      // (The foot left behind comes up on its toes as the weight goes over the other.)
      put(k, me, 'L', L, { toe: L.toe + 0.55 * crossR, pole: [0.25, 0, 1] });
      put(k, me, 'R', R, { toe: R.toe + 0.55 * crossL, pole: [-0.25, 0, 1] });
      for (const [S, m] of SIDES) {
        const shut = [-0.12, -0.2 + 0.05 * m, 0.5], wide = [0.86, 0.02 + 0.12 * m * side, 0.18];
        wave(k, me, S, lerp(shut, wide, open), [0.5, -0.8, -0.2]);
      }
    },
  },
  // The six-step, breaking's footwork: down low on his hands while his feet run a circle round them in six steps, the
  // chest over the floor when they are behind him and up to the ceiling when they are in front; a hand is lifted to let them by.
  'six-step': {
    period: 2.4, hands: 'flat', ground: 'spots',
    move(k, b) {
      const me = limbs(k), c = (b / TAU) * 6;
      // The feet go round on an arc (their marks are how far round he has them, in degrees, and how far out), a little wider in the air.
      const round = (marks) => {
        const f = footfall(c, 6, marks, 0.9, 0.07, 360), turn = (f.at[0] * Math.PI) / 180, r = f.at[1] + f.lift * 1.2, [x, , z] = heading(turn);
        // (The toes point away from him in front, and at him behind.)
        return { ...f, at: [x * r, z * r], yaw: 0.7 * Math.sin(turn) };
      };
      const R = round([[0, 118, 0.68], [2, 204, 0.64], [4, 344, 0.68]]), L = round([[1, 108, 0.58], [3, 242, 0.64], [5, 376, 0.62]]);
      const a = b + 1.05, d = heading(a), side = Math.sin(a) ** 2;
      const S = add(scaled(d, -0.09), [0, 0.54 + 0.05 * side, 0]), H = add(scaled(d, 0.22), [0, 0.27, 0]);
      trunk(k, me, { R: leaning(unit(sub(S, H))), shoulders: S, spine: [0.12, 0, 0], chest: [0.06, 0, 0], head: [-0.35 * Math.cos(a) - 0.1, 0, 0] });
      const front = applied(mat(k, 'hips').R, Z);
      for (const [Q, f, m] of [['L', L, 1], ['R', R, -1]]) put(k, me, Q, f, { toe: Math.max(f.toe, 0.5 + 0.2 * Math.cos(a)), pole: add(add(scaled(front, 0.4), scaled(d, 0.5)), [m * 0.8, 1, 0]) });
      for (const [Q, m] of SIDES) {
        const by = near(a, (m * Math.PI) / 2, 0.4, 0.85);
        wave(k, me, Q, [0.75, 0.45, 0.2], [0.3, -1, -0.2]);
        palm(k, me, Q, [m * 0.24, 0], { yaw: m * 0.9, pole: [m * 0.6, 0.2, -0.7], amount: 1 - by });
      }
    },
  },
  // The coffee grinder (the helicopter): squatting over one foot, hands down in front, the other leg swept right round
  // him along the floor, the hands lifted to let it by and the foot he is on hopped over it.
  'coffee-grinder': {
    period: 1.4, hands: 'flat', ground: 'spots',
    move(k, b) {
      const me = limbs(k), a = Math.PI * 1.5 - b, d = heading(a);
      // Over the leg as it comes in from his left and goes round behind.
      const hop = near(a, 0.9, 0.55, 0.7), lean = [-d[0] * 0.05, 0, -d[2] * 0.05];
      const S = add([0, 0.52 + 0.03 * hop, 0.2], lean), H = add([0, 0.35 + 0.05 * hop, -0.13], scaled(lean, -1));
      trunk(k, me, { R: leaning(unit(sub(S, H))), shoulders: S, spine: [0.15, 0.12 * d[0], 0], chest: [0.1, 0.1 * d[0], 0], head: [-0.6, 0.25 * d[0], 0] });
      step(k, me, 'L', [0.09, -0.08], { lift: 0.16 * hop, toe: 0.75, yaw: 0.3, pole: [0.5, 0.35, 0.8] });
      const [x, , z] = scaled(d, 0.7);
      step(k, me, 'R', [x - 0.04, z - 0.1], { lift: 0.012, yaw: 0.8 * d[0], toe: 0.15 + 0.45 * pos(-d[2]), pole: add([0, 1, 0], scaled(d, 0.2)) });
      for (const [Q, m] of SIDES) {
        const by = near(a, Math.PI - m * 0.3, 0.3, 0.6);
        wave(k, me, Q, [0.6, 0, 0.7], [0.7, -0.6, -0.3]);
        palm(k, me, Q, [m * 0.23, 0.3], { yaw: m * 0.35, pole: [m * 0.7, 0.2, -0.6], amount: 1 - by });
      }
    },
  },
  // Flares: up on his hands, one and then the other, his legs swung round him in a wide V, each in turn waiting high
  // while the other is thrown under and past it.
  flare: {
    period: 1.1, hands: 'flat', ground: 'spots',
    move(k, b) {
      const me = limbs(k), d = heading(b), side = Math.sin(b) ** 2, front = 0.5 - 0.5 * Math.cos(b);
      const S = add(scaled(d, -0.12), [0, 0.5 + 0.13 * side + 0.03 * front, 0]), H = add(scaled(d, 0.28), [0, 0.62 + 0.06 * side - 0.1 * front, 0]);
      const R = leaning(unit(sub(S, H)));
      trunk(k, me, { R, shoulders: S, spine: [0.05 + 0.2 * front, 0, 0], chest: [0.05, 0, 0], head: [-0.7 + 1.0 * front, 0, 0] });
      const facing = applied(R, Z);
      for (const [Q, m] of SIDES) {
        const a = b + m * 0.93 * Math.cos(b), up = 0.2 + 0.18 * front + m * 0.62 * Math.sin(b);
        kick(k, me, Q, heading(a, up), { pole: add(facing, [0, 0.3, 0]) });
      }
      for (const [Q, m] of SIDES) {
        const by = near(b, (m * Math.PI) / 2, 0.3, 0.95);
        wave(k, me, Q, [0.62, -0.05, 0.5], [0.5, -1, -0.2]);
        palm(k, me, Q, [m * 0.2, 0], { yaw: m * 1.1, pole: [m * 0.7, 0.1, -0.6], amount: 1 - by });
      }
    },
  },
  // The backspin: balled up on his shoulders and spun, the legs thrown wide to wind it up and drawn in to go faster.
  backspin: {
    period: 2.4, hands: 'fist', ground: 'body', center: 'chest',
    move(k, b) {
      const me = limbs(k), wide = Math.pow(0.5 + 0.5 * Math.cos(b), 2);
      const spin = -(b * 4 - 1.1 * Math.sin(b)), R = mul(turn(Y, spin), turned(-1.98 + 0.12 * wide));
      trunk(k, me, { R, hips: [0, 0.5, 0], spine: [0.45, 0, 0], chest: [0.35, 0, 0], head: [0.75, 0, 0] });
      const at = (v) => applied(turn(Y, spin), v);
      for (const [Q, m] of SIDES) {
        const out = [m * (0.12 + 0.8 * wide), 0.8, 0.25 - 0.2 * wide];
        kick(k, me, Q, at(out), { bend: 0.52 * (1 - wide), pole: at([m * 0.3, 0.1, -1]), point: 0.4 });
        wave(k, me, Q, lerp([-0.1, -0.35, 0.55], [0.75, -0.2, 0.3], wide), [0.9, -0.5, 0]);
      }
    },
  },
  // The windmill: rolled round and round over his shoulders, back and chest by the swing of his legs in a wide V, the
  // hips always up off the floor, the hands put down to push off as he comes over his front.
  windmill: {
    period: 1.2, hands: 'flat', ground: 'body', center: 'chest', arms: false,
    move(k, b) {
      const me = limbs(k), over = 0.5 - 0.5 * Math.cos(b);
      const R = mul(turn(Y, -b), mul(turned(-1.86 - 0.32 * over), turn(Y, b)));
      trunk(k, me, { R, hips: [0, 0.5, 0], spine: [0.22 - 0.3 * over, 0, 0], chest: [0.18 - 0.25 * over, 0, 0], head: [0.75 - 0.75 * over, 0.5 * Math.sin(b), 0] });
      const mine = (v) => applied(R, v), lead = Math.sin(b);
      for (const [Q, m] of SIDES) {
        // One leg swung down past the floor as the other goes over the top.
        kick(k, me, Q, mine([m * 0.84, -0.9, 0.62 * (1 - over) - 0.02 - 0.13 * m * lead]), { pole: mine([0, 0.2, 1]) });
        wave(k, me, Q, [0.05, -0.2, 0.55], [1, -1, -0.5]);
      }
    },
    // Laid on the floor first: then the hands to it.
    after(k, b) {
      const me = limbs(k), chest = mat(k, 'chest'), n = me.size;
      for (const [Q, m] of SIDES) {
        const p = applied(chest.R, me.hands[Q].shoulder, chest.p), out = applied(chest.R, [m, 0, 0]);
        wave(k, me, Q, [0.05, -0.2, 0.55], [1, -1, -0.5]);
        const on = near(b, Math.PI, 0.3, 0.95), flat = Math.atan2(chest.R[0][1], chest.R[2][1]);
        palm(k, me, Q, [(p[0] + out[0] * 0.14) / n, (p[2] + out[2] * 0.14) / n], { yaw: flat, pole: add(scaled(out, 0.7), [0, 1, 0]), amount: on });
        clear(k, me, Q, add(scaled(out, 0.7), [0, 1, 0]));
      }
    },
  },
  // The worm: face down on the floor, hands planted, a ripple going up him from the feet to the head: the legs
  // flicked up, the hips after them, and then the chest pushed up off the floor as the hips come down.
  worm: {
    period: 1.6, hands: 'flat', ground: 'body', center: 'chest', arms: false,
    move(k, b) {
      const me = limbs(k), swell = (lag) => (0.5 + 0.5 * Math.cos(b - lag)) ** 1.5;
      const legs = swell(0), hips = swell(1.3), chest = swell(2.7);
      trunk(k, me, { R: turned(Math.PI / 2 + 0.42 * hips - 0.5 * chest + 0.12 * legs), hips: [0, 0.3, 0], spine: [0.35 * hips - 0.3 * chest - 0.12 * legs, 0, 0], chest: [-0.1 - 0.25 * chest, 0, 0], head: [-0.5 - 0.25 * chest, 0, 0] });
      for (const [Q, m] of SIDES) {
        set(k, `thigh${Q}`, [0.32 * legs - 0.95 * hips + 0.42 * chest, 0, m * 0.06]);
        set(k, `shin${Q}`, [0.12 + 0.75 * legs + 0.1 * hips, 0, 0]); set(k, `foot${Q}`, [1.05, 0, 0]); set(k, `toes${Q}`, [0, 0, 0]);
      }
      k.compute();
    },
    after(k) {
      const me = limbs(k);
      for (const [Q, m] of SIDES) palm(k, me, Q, [m * 0.27, 0.2], { yaw: m * 0.15, pole: [m * 0.6, 0.7, -0.6] });
    },
  },
  // The baby freeze: tipped over on his hands and the side of his head, an elbow under his hip, the legs folded up in
  // the air, and changed over on the beat.
  'baby-freeze': {
    period: 4, hands: 'flat', ground: 'spots',
    move(k, b) {
      const me = limbs(k), u = (b / TAU) * 2, change = u < 1 ? ease(u / 0.14) : 1 - ease((u - 1) / 0.14), pulse = Math.sin(b * 4) * 0.012;
      trunk(k, me, { R: mul(leaning(unit([0.2, -0.42, 0.88])), turn(Y, -0.35)), shoulders: [0.05, 0.27, 0.24], spine: [0.12, 0, 0.12], chest: [0.05, 0, 0.1], head: [-0.15, 0.75, 0.1] });
      const A = { L: [[0.35, 0.8, -0.2], 0.42, [0.5, 0.3, 0.8]], R: [[-0.35, 0.75, -0.75], 0.12, [-0.3, 0.6, 0.6]] };
      const B = { L: [[0.35, 0.95, -0.45], 0.06, [0.4, 0.3, 0.8]], R: [[-0.45, 0.35, -0.1], 0.48, [-0.5, 0.5, 0.8]] };
      for (const [Q] of SIDES) kick(k, me, Q, add(lerp(A[Q][0], B[Q][0], change), [0, pulse, 0]), { bend: A[Q][1] + (B[Q][1] - A[Q][1]) * change + pulse, pole: lerp(A[Q][2], B[Q][2], change) });
      palm(k, me, 'R', [-0.13, 0.0], { yaw: -0.9, pole: [-0.2, 0.5, -0.9] });
      palm(k, me, 'L', [0.32, 0.36], { yaw: 0.5, pole: [0.7, 0.6, -0.4] });
    },
  },
  // The air freeze: upside down on one straight arm, the hips thrown out over it, one leg cocked and the other kicked
  // long, and the two changed over on the beat; the free hand out for balance.
  'air-freeze': {
    period: 4, hands: 'flat', ground: 'spots',
    move(k, b) {
      const me = limbs(k), u = (b / TAU) * 2, change = u < 1 ? ease(u / 0.14) : 1 - ease((u - 1) / 0.14), sway = Math.sin(b * 2) * 0.03;
      // (His back to the front, upside down; then tipped over the hand he is on.)
      const R = mul(turn(Z, 0.42 + sway), mul(turn(Y, 0.5), turned(Math.PI - 0.12)));
      trunk(k, me, { R, shoulders: [0.12, 0.6, 0], spine: [-0.1, 0, -0.18], chest: [-0.05, 0, -0.12], head: [-0.75, 0, 0] });
      const facing = applied(R, Z);
      const A = { L: [[0.85, 0.75, 0.15], 0.04], R: [[-0.55, 0.5, 0.35], 0.42] }, B = { L: [[0.35, 0.65, 0.45], 0.42], R: [[-0.75, 0.9, 0], 0.04] };
      for (const [Q, m] of SIDES) kick(k, me, Q, lerp(A[Q][0], B[Q][0], change), { bend: A[Q][1] + (B[Q][1] - A[Q][1]) * change, pole: add(facing, [m * 0.5, 0.6, 0]) });
      palm(k, me, 'R', [0, 0], { yaw: Math.PI - 0.4, pole: add(scaled(facing, -1), [-0.3, 0, 0]) });
      wave(k, me, 'L', [0.85, 0.15 + sway, 0.25], [0.2, -0.6, -0.6]);
    },
  },
};
