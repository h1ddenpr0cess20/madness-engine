import { add, cross, dot, lerp, mix, sub, unit } from './body.js';
import { smooth } from './cloth.js';
import { about, times } from './limbs.js';

/**
 * How much room what an athlete wears takes up, so his arms stay outside it: a hero's clips are made for a hero's waist, not
 * for shoulder pads and a heavier build. The trunk is taken as a stack of rounded sections and each thigh as a tapered post,
 * both measured from the clothes as they are now.
 */
const ROWS = 44, POWER = 2.5;

/**
 * @param {object} limbs createLimbs(k)'s.
 * @param {object} k The skeleton.
 * @param {number[]} thick How far the arm's own surface is from its bones, in meters: at the elbow, the wrist and the knuckles.
 */
export function createRoom(limbs, k, thick) {
  const { letter, id, pivot, through, worldTurn, setTurn, hands } = limbs, A = pivot('armL'), s = A[1] / 1.524, lo = pivot('hips')[1] - 0.1 * s, hi = A[1] + 0.02 * s;
  let rows = null, legs = null;

  /** Measures the clothes: `surfaces`, each as an outfit's pieces are at rest; `arms`, the bones that are the arms'. */
  function fit(surfaces, arms) {
    rows = Array.from({ length: ROWS + 1 }, () => [0, 0, 0]);
    legs = [0, 0];
    const points = [], thighs = new Set(['thighL', 'thighR'].map(id)), T = pivot('thighL'), K = pivot('shinL'), middle = pivot('chest')[2];
    for (const { position: P, skinIndex: I, skinWeight: W } of surfaces) {
      for (let i = 0; i < P.length / 3; i++) {
        let arm = 0, thigh = 0;
        for (let b = 0; b < 4; b++) { const w = W[4 * i + b], bone = I[4 * i + b]; if (arms.has(bone)) arm += w; else if (thighs.has(bone)) thigh += w; }
        if (arm > 0.2) continue;
        const [x, y, z] = [Math.abs(P[3 * i]), P[3 * i + 1], P[3 * i + 2]], r = Math.round((y - lo) / (hi - lo) * ROWS);
        if (r >= 0 && r <= ROWS) { const q = rows[r]; points.push([r, x, z - middle]); q[0] = Math.max(q[0], x); if (x < 0.1 * s) { q[1] = Math.max(q[1], z - middle); q[2] = Math.max(q[2], middle - z); } }
        if (thigh > 0.6 && y < T[1] - 0.06 * s && y > K[1] + 0.04 * s) {
          const t = (T[1] - y) / (T[1] - K[1]), c = lerp(T, K, t), out = Math.hypot(x - c[0], z - c[2]);
          if (x - c[0] > 0.8 * Math.abs(z - c[2])) legs[t < 0.5 ? 0 : 1] = Math.max(legs[t < 0.5 ? 0 : 1], out);
        }
      }
    }
    for (let r = 1; r <= ROWS; r++) if (!rows[r][0]) rows[r] = rows[r - 1].slice();
    // (Squarer than its section in places: grown till all of it is in.)
    const grow = rows.map(() => 1);
    for (const [r, x, z] of points) { const [w, front, behind] = rows[r]; grow[r] = Math.max(grow[r], Math.min(1.2, (Math.pow(x / w, POWER) + Math.pow(Math.abs(z) / (z > 0 ? front : behind), POWER)) ** (1 / POWER))); }
    rows.forEach((q, r) => { for (let a = 0; a < 3; a++) q[a] *= a ? grow[r] : Math.sqrt(grow[r]); });
    for (let n = 0; n < 2; n++) { const was = rows.map((q) => q.slice()); for (let r = 1; r < ROWS; r++) rows[r] = rows[r].map((v, a) => (was[r - 1][a] + 2 * v + was[r + 1][a]) / 4); }
  }

  /** Where `p` is at rest, if it is the trunk's. */
  function atRest(p) {
    const back = (bone) => { const M = k.matrices, o = id(bone) * 12, d = [p[0] - M[o + 3], p[1] - M[o + 7], p[2] - M[o + 11]]; return [0, 1, 2].map((c) => M[o + c] * d[0] + M[o + 4 + c] * d[1] + M[o + 8 + c] * d[2]); };
    const spine = back('spine'), y = spine[1], up = smooth(pivot('spine')[1] + 0.02, pivot('chest')[1] + 0.03, y), down = smooth(pivot('spine')[1] + 0.02, pivot('hips')[1], y);
    return up ? lerp(spine, back('chest'), up) : down ? lerp(spine, back('hips'), down) : spine;
  }
  /** How far out of the trunk a point is, nearly; less than nothing in it. */
  function trunk(p) {
    const [x, y, z] = atRest(p), f = (y - lo) / (hi - lo) * ROWS;
    if (f < 0 || f > ROWS) return 1;
    const r = Math.min(ROWS - 1, Math.floor(f)), [w, front, behind] = lerp(rows[r], rows[r + 1], f - r), dz = z - pivot('chest')[2], d = dz > 0 ? front : behind, ax = Math.abs(x);
    const q = (Math.pow(ax / w, POWER) + Math.pow(Math.abs(dz) / d, POWER)) ** (1 / POWER), l = Math.hypot(ax, dz);
    // (Fading at the top, where the arms join it.)
    return (q < 1e-3 ? -Math.min(w, d) : l * (1 - 1 / q)) + 0.2 * s * smooth(hi - 0.09 * s, hi, y) * smooth(w * 0.45, w * 0.8, ax);
  }
  /** How far out of the nearer thigh. */
  function thigh(p) {
    let least = 1;
    for (const S of ['L', 'R']) {
      const a = through(id(`thigh${S}`), pivot(`thigh${S}`)), b = through(id(`shin${S}`), pivot(`shin${S}`)), d = sub(b, a), t = dot(sub(p, a), d) / dot(d, d);
      if (t > 0.05 && t < 1) least = Math.min(least, Math.hypot(...sub(p, add(a, d, t))) - mix(legs[0], legs[1], t));
    }
    return least;
  }
  const outside = (p) => Math.min(trunk(p), thigh(p));
  /** How far a ball of radius `r` at `p` is into him, and the way out. */
  function into(p, r) {
    const deep = r - outside(p);
    if (deep <= 0) return null;
    const e = 0.004, n = [0, 1, 2].map((a) => { const q = p.slice(), o = p.slice(); q[a] += e; o[a] -= e; return outside(q) - outside(o); });
    return { deep, way: Math.hypot(...n) > 1e-7 ? unit(n) : [Math.sign(p[0]) || 1, 0, 0] };
  }

  const joints = (S, m) => ['arm', 'fore', 'hand'].map((n) => through(id(n + S), pivot(n + S))).concat([through(id(`hand${S}`), add(pivot(`middle1${S}`), hands[m].run, 0.02 * s))], ['index3', 'pinky3', 'thumb3'].map((n) => through(id(n + S), pivot(n + S))));
  /** Points down an arm from the elbow, and how thick it is there. */
  const samples = ([, elbow, wrist, knuckles, ...tips]) => [[elbow, thick[0]], [lerp(elbow, wrist, 0.35), mix(thick[0], thick[1], 0.35)], [lerp(elbow, wrist, 0.7), mix(thick[0], thick[1], 0.7)], [wrist, thick[1]], [knuckles, thick[2]], ...tips.map((p) => [p, thick[2] * 0.55])];

  /** Turns bone `i` by what takes the direction `a` to `b`. */
  function swing(i, a, b) {
    const n = cross(a, b), l = Math.hypot(...n);
    if (l > 1e-7) setTurn(i, times(about(unit(n), Math.atan2(l, dot(a, b))), worldTurn(i)));
  }

  /** The hand and its fingers go with the forearm. */
  const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((n) => f + n));
  function carry(S) { k.computeBone(id(`hand${S}`)); for (const f of FINGERS) k.computeBone(id(f + S)); }

  /** Swings the arm on side `m` out of what he wears, whatever clip it is in: from the shoulder, then from the elbow. */
  function clear(m) {
    const S = letter(m);
    for (let round = 0; round < 8; round++) {
      let j = joints(S, m), moved = 0;
      const [shoulder, elbow] = j, out = into(elbow, thick[0]);
      if (out) { moved = out.deep; swing(id(`arm${S}`), unit(sub(elbow, shoulder)), unit(sub(add(elbow, out.way, out.deep * 1.05), shoulder))); k.computeBone(id(`fore${S}`)); carry(S); j = joints(S, m); }
      let worst = null;
      for (const [p, r] of samples(j).slice(1)) { const o = into(p, r); if (o && o.deep > (worst?.deep ?? 0)) worst = { ...o, p }; }
      if (worst) {
        moved = Math.max(moved, worst.deep);
        swing(id(`fore${S}`), unit(sub(worst.p, j[1])), unit(sub(add(worst.p, worst.way, worst.deep * 1.05), j[1])));
        carry(S);
      }
      if (moved < 0.001) break;
    }
  }
  /** Lets the hand on side `m` down at the wrist onto the thigh it is laid over, `much` of the way (0..1): kept clear of him, the forearm has carried it up. */
  function rest(m, much) {
    const S = letter(m), hand = id(`hand${S}`), was = k.pose[hand].rot.slice();
    const run = () => { const [, , wrist, knuckles] = joints(S, m); return unit(sub(knuckles, wrist)); };
    // (Its knuckles and the tips of its fingers: those out past the knee are over nothing.)
    const above = () => { const gaps = samples(joints(S, m)).slice(4).map(([p, r]) => thigh(p) - r).filter((gap) => gap < 0.5); return gaps.length ? Math.min(...gaps) : 0; };
    const from = run();
    let to = from;
    for (let round = 0; round < 8 && dot(from, to) > Math.cos(0.7); round++) {
      const gap = above();
      if (Math.abs(gap) < 0.0003) break;
      to = unit(add(to, [0, -1, 0], gap / (0.2 * s)));
      swing(hand, run(), to);
      carry(S);
    }
    if (much >= 1 || to === from) return;
    k.pose[hand].rot.splice(0, 3, ...was);
    carry(S);
    swing(hand, from, unit(lerp(from, to, much)));
    carry(S);
  }
  /** What it costs to have an elbow at `elbow` and the forearm from it to `wrist`: nothing, outside what he wears. */
  function crowding(elbow, wrist) {
    let cost = 0;
    for (const [p, r, share] of [[elbow, thick[0], 1], [lerp(elbow, wrist, 0.35), mix(thick[0], thick[1], 0.35), 1], [lerp(elbow, wrist, 0.7), mix(thick[0], thick[1], 0.7), 0.5]]) cost += share * (Math.max(0, r + 0.004 - outside(p)) / 0.009) ** 2;
    return cost;
  }
  return {
    fit, into, crowding,
    /** (`laid`: how far his hands are to lying on his thighs, 0..1, as in the `slouch` clip.) */
    clear(sides = [1, -1], laid = 0) { if (rows) for (const m of sides) { clear(m); if (laid) rest(m, laid); } },
    get ready() { return Boolean(rows); },
    /** How far into him the arm on side `m` is, at worst. */
    depth(m) { k.compute(); return Math.max(0, ...samples(joints(letter(m), m)).map(([p, r]) => r - outside(p))); },
  };
}
