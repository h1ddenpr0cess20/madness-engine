import { add, cross, dot, lerp, mix, sub, unit } from './body.js';
import { clamp, smooth } from './cloth.js';
import { about, back, times, turn } from './limbs.js';

/**
 * How much room what an athlete wears takes up, so his arms stay outside it: a hero's clips are made for a hero's waist, not
 * for shoulder pads and a heavier build. The trunk is taken as a stack of sections, up to the collar, and each thigh as a post,
 * each as far out all round, a step at a time, as the clothes are now.
 */
const ROWS = 48, ROUND = 24, DOWN = 10, ABOUT = 16;

/** A table of how far out a surface is, `rows` along by `cols` round: `put` its points in, `done()`, and read it anywhere between. */
function profile(rows, cols, wraps) {
  let R = new Float64Array((rows + 1) * (cols + 1));
  const at = (r, c) => r * (cols + 1) + c, round = (c) => (wraps ? (c + cols) % cols : Math.abs(c) > cols ? 2 * cols - c : Math.abs(c));
  return {
    put(r, c, far) { r = Math.round(r); c = Math.round(c); if (r >= 0 && r <= rows && c >= 0 && c <= cols) { const i = at(r, wraps ? c % cols : c); R[i] = Math.max(R[i], far); } },
    done() {
      // (Where there is none of it, as far as there is on the way round to either side; then evened out.)
      for (let r = 0; r <= rows; r++) {
        const row = Array.from({ length: cols + 1 }, (_, c) => R[at(r, round(c))]);
        if (!row.some(Boolean)) { if (r) for (let c = 0; c <= cols; c++) R[at(r, c)] = R[at(r - 1, c)]; continue; }
        for (let c = 0; c <= cols; c++) {
          if (row[c]) { R[at(r, c)] = row[c]; continue; }
          let a = 1, b = 1;
          while (!row[round(c - a)] && a < cols) a++;
          while (!row[round(c + b)] && b < cols) b++;
          const p = row[round(c - a)], q = row[round(c + b)];
          R[at(r, c)] = p && q ? mix(p, q, a / (a + b)) : p || q;
        }
      }
      const was = R;
      R = was.map((v, i) => { const r = Math.floor(i / (cols + 1)), c = i % (cols + 1); return Math.max(v, (was[at(Math.max(0, r - 1), c)] + was[at(Math.min(rows, r + 1), c)] + was[at(r, round(c - 1))] + was[at(r, round(c + 1))]) / 4); });
    },
    read(r, c) {
      const i = Math.min(rows - 1, Math.max(0, Math.floor(r))), j = Math.min(cols - 1, Math.max(0, Math.floor(c))), u = Math.min(1, Math.max(0, r - i)), v = Math.min(1, Math.max(0, c - j));
      return mix(mix(R[at(i, j)], R[at(i, j + 1)], v), mix(R[at(i + 1, j)], R[at(i + 1, j + 1)], v), u);
    },
  };
}

/**
 * @param {object} limbs createLimbs(k)'s.
 * @param {object} k The skeleton.
 * @param {number[]} least How far the arm's own surface is from its bones, in meters: at the elbow, the wrist and the knuckles.
 * @param {object} options `measured`: the elbow and the forearm are taken as thick as they are, with what is on them, where that is more.
 */
export function createRoom(limbs, k, least, { measured = false } = {}) {
  const { letter, id, pivot, through, worldTurn, setTurn, hands } = limbs, A = pivot('armL'), s = A[1] / 1.524, lo = pivot('hips')[1] - 0.1 * s, hi = A[1] + 0.12 * s;
  const T = pivot('thighL'), K = pivot('shinL'), middle = pivot('chest')[2];
  // (How thick the arm is at the elbow, the wrist and the knuckles, and at 0.35 and 0.7 of the way down the forearm.)
  let sections = null, posts = null, thick = least, along = [mix(least[0], least[1], 0.35), mix(least[0], least[1], 0.7)];
  const rowOf = (y) => (y - lo) / (hi - lo) * ROWS, turnOf = (x, z) => Math.atan2(Math.abs(x), z) / Math.PI * ROUND;
  /** Where on the left thigh, at rest: { t: how far down it, out: how far from its middle, about: which way round }. */
  function onThigh(x, y, z) {
    const t = (T[1] - y) / (T[1] - K[1]), dx = x - mix(T[0], K[0], t), dz = z - mix(T[2], K[2], t);
    return { t, out: Math.hypot(dx, dz), about: (Math.atan2(dx, dz) / (2 * Math.PI) + 1) % 1 * ABOUT };
  }

  /** Measures the clothes: `surfaces`, each as an outfit's pieces are at rest; `arms`, the bones that are the arms'. */
  function fit(surfaces, arms) {
    sections = profile(ROWS, ROUND, false);
    posts = profile(DOWN, ABOUT, true);
    const thighs = new Set(['thighL', 'thighR'].map(id)), E = pivot('foreL'), low = sub(pivot('handL'), E), long = Math.hypot(...low), girths = [0, 0.35, 0.7].map(() => []);
    for (const { position: P, skinIndex: I, skinWeight: W } of surfaces) {
      for (let i = 0; i < P.length / 3; i++) {
        let arm = 0, thigh = 0;
        for (let b = 0; b < 4; b++) { const w = W[4 * i + b], bone = I[4 * i + b]; if (arms.has(bone)) arm += w; else if (thighs.has(bone)) thigh += w; }
        const [x, y, z] = [Math.abs(P[3 * i]), P[3 * i + 1], P[3 * i + 2]];
        if (measured && arm > 0.95) {
          const d = sub([x, y, z], E), t = dot(d, low) / long ** 2;
          [0, 0.35, 0.7].forEach((u, n) => { if (Math.abs(t - u) < 0.1) girths[n].push(Math.hypot(...add(d, low, -t))); });
        }
        if (arm > 0.3) continue;
        sections.put(rowOf(y), turnOf(x, z - middle), Math.hypot(x, z - middle));
        if (thigh > 0.6) { const { t, out, about } = onThigh(x, y, z); posts.put(t * DOWN, about, out); }
      }
    }
    sections.done();
    posts.done();
    // (All but the odd fold of it, and no more than half as thick again.)
    const [elbow, ...rest] = girths.map((g, n) => { const was = [least[0], mix(least[0], least[1], 0.35), mix(least[0], least[1], 0.7)][n]; return clamp(g.sort((a, b) => a - b)[Math.floor(g.length * 0.95)] ?? 0, was, was * 1.5); });
    thick = [elbow, least[1], least[2]];
    along = rest;
  }

  /** Where `p` is at rest, if it goes with `bone`. (Which may be a little bigger than at rest, as he breathes.) */
  function unmoved(p, bone) {
    const M = k.matrices, o = id(bone) * 12, d = [p[0] - M[o + 3], p[1] - M[o + 7], p[2] - M[o + 11]];
    return [0, 1, 2].map((c) => { const a = M[o + c], b = M[o + 4 + c], e = M[o + 8 + c]; return (a * d[0] + b * d[1] + e * d[2]) / (a * a + b * b + e * e); });
  }
  /** Where `p` is at rest, if it is the trunk's. */
  function atRest(p) {
    const unturned = (bone) => unmoved(p, bone), spine = unturned('spine'), y = spine[1], up = smooth(pivot('spine')[1] + 0.02, pivot('chest')[1] + 0.03, y), down = smooth(pivot('spine')[1] + 0.02, pivot('hips')[1], y);
    return up ? lerp(spine, unturned('chest'), up) : down ? lerp(spine, unturned('hips'), down) : spine;
  }
  /** How far out of the trunk a point is that is at (x, y, z) at rest. */
  function beyond([x, y, z]) {
    const r = rowOf(y), dz = z - middle;
    // (Over the top of it, as far as it is up from there.)
    return r < 0 || r > ROWS + 4 ? 1 : Math.max(Math.hypot(x, dz) - sections.read(r, turnOf(x, dz)), y - hi);
  }
  /** How far out of the trunk a point is, nearly; less than nothing in it. */
  function trunk(p) {
    let least = beyond(atRest(p));
    // The top of each shoulder goes up and round with its collarbone.
    for (const m of [1, -1]) {
      const q = unmoved(p, `clavicle${letter(m)}`), of = smooth(0.25 * A[0], 0.6 * A[0], q[0] * m) * smooth(A[1] - 0.12 * s, A[1] - 0.05 * s, q[1]);
      if (of > 0) least = Math.min(least, beyond(q) + 0.2 * s * (1 - of));
    }
    return least;
  }
  /** How far out of the nearer thigh. */
  function thigh(p) {
    let least = 1;
    for (const m of [1, -1]) {
      const [x, y, z] = unmoved(p, `thigh${letter(m)}`), { t, out, about } = onThigh(x * m, y, z);
      if (t > 0.05 && t < 1.08) least = Math.min(least, out - posts.read(t * DOWN, about));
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

  // (Out to the ends of the fingers, past their last joints; and the middle joints a fist is widest at.)
  const TIPS = Object.fromEntries(['L', 'R'].map((S) => [S, [...['index', 'middle', 'ring', 'pinky', 'thumb'].map((f) => { const p = pivot(`${f}3${S}`); return [id(`${f}3${S}`), add(p, sub(p, pivot(`${f}2${S}`)), 0.75)]; }), ...['middle2', 'pinky2'].map((n) => [id(n + S), pivot(n + S)])]]));
  const joints = (S, m) => ['arm', 'fore', 'hand'].map((n) => through(id(n + S), pivot(n + S))).concat([through(id(`hand${S}`), add(pivot(`middle1${S}`), hands[m].run, 0.02 * s))], TIPS[S].map(([bone, p]) => through(bone, p)));
  /** Points down an arm from the elbow, and how thick it is there. */
  const samples = ([, elbow, wrist, knuckles, ...tips]) => [[elbow, thick[0]], [lerp(elbow, wrist, 0.35), along[0]], [lerp(elbow, wrist, 0.7), along[1]], [wrist, thick[1]], [knuckles, thick[2]], ...tips.map((p) => [p, thick[2] * 0.45])];

  /** Turns bone `i` by what takes the direction `a` to `b`. */
  function swing(i, a, b) {
    const n = cross(a, b), l = Math.hypot(...n);
    if (l > 1e-7) setTurn(i, times(about(unit(n), Math.atan2(l, dot(a, b))), worldTurn(i)));
  }

  /** The hand and its fingers go with the forearm. */
  const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((n) => f + n));
  function carry(S) { k.computeBone(id(`hand${S}`)); for (const f of FINGERS) k.computeBone(id(f + S)); }

  /**
   * Moves the arm on side `m` out of what he wears, whatever clip it is in. Whatever of it is in pushes the elbow and the wrist
   * out, each by its share, and they are drawn back to where the bones reach, over and over; then the bones are turned to them.
   */
  function clear(m) {
    const S = letter(m), start = joints(S, m), [shoulder, , , , ...tips] = start, points = samples(start);
    if (!points.some(([p, r]) => outside(p) < r)) return;
    let [, elbow, wrist] = start;
    const upper = Math.hypot(...sub(elbow, shoulder)), lower = Math.hypot(...sub(wrist, elbow));
    const at0 = worldTurn(id(`fore${S}`)), low0 = unit(sub(wrist, elbow)), hand = [start[3], ...tips].map((p) => back(at0, sub(p, wrist)));
    /** What turns `a` to `b`. */
    const swung = (a, b) => { const n = cross(a, b), l = Math.hypot(...n); return l > 1e-7 ? about(unit(n), Math.atan2(l, dot(a, b))) : null; };
    for (let round = 0; round < 24; round++) {
      const D = swung(low0, unit(sub(wrist, elbow))), R = D ? times(D, at0) : at0, held = hand.map((v) => add(wrist, turn(R, v)));
      let worst = 0;
      const push = [null, null], most = [0, 0];
      const shove = (p, r, u) => {
        const o = into(p, r);
        if (!o) return;
        worst = Math.max(worst, o.deep);
        const l = o.deep / (u * u + (1 - u) ** 2);
        for (const [n, share] of [[0, 1 - u], [1, u]]) if (l * share > most[n]) { most[n] = l * share; push[n] = o.way; }
      };
      shove(elbow, thick[0], 0);
      [0.35, 0.7].forEach((u, n) => shove(lerp(elbow, wrist, u), along[n], u));
      shove(wrist, thick[1], 1);
      held.forEach((p, n) => shove(p, n ? thick[2] * 0.45 : thick[2], 1));
      if (worst < 0.0008) break;
      if (push[0]) elbow = add(elbow, push[0], most[0]);
      if (push[1]) wrist = add(wrist, push[1], most[1]);
      for (let n = 0; n < 4; n++) {
        elbow = add(shoulder, unit(sub(elbow, shoulder)), upper);
        const d = sub(wrist, elbow), l = Math.hypot(...d), over = (l - lower) / 2 / l;
        elbow = add(elbow, d, over);
        wrist = add(wrist, d, -over);
      }
      elbow = add(shoulder, unit(sub(elbow, shoulder)), upper);
      wrist = add(elbow, unit(sub(wrist, elbow)), lower);
    }
    swing(id(`arm${S}`), unit(sub(start[1], shoulder)), unit(sub(elbow, shoulder)));
    k.computeBone(id(`fore${S}`));
    k.computeBone(id(`hand${S}`));
    const [, bent, end] = joints(S, m);
    swing(id(`fore${S}`), unit(sub(end, bent)), unit(sub(wrist, elbow)));
    carry(S);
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
    for (const [p, r, share] of [[elbow, thick[0], 1], [lerp(elbow, wrist, 0.35), along[0], 1], [lerp(elbow, wrist, 0.7), along[1], 0.5]]) cost += share * (Math.max(0, r - outside(p)) / 0.009) ** 2;
    return cost;
  }
  return {
    fit, into, crowding,
    /** (`laid`: how far his hands are to lying on his thighs, 0..1, as in the `slouch` clip.) */
    clear(sides = [1, -1], laid = 0) { if (sections) for (const m of sides) { clear(m); if (laid) rest(m, laid); } },
    get ready() { return Boolean(sections); },
    /** How far into him the arm on side `m` is, at worst. */
    depth(m) { k.compute(); return Math.max(0, ...samples(joints(letter(m), m)).map(([p, r]) => r - outside(p))); },
    /** The worst of that, and the way out of it: { deep, way }, or null if he is clear of it. */
    worst(m) { let worst = null; for (const [p, r] of samples(joints(letter(m), m))) { const o = into(p, r); if (o && o.deep > (worst?.deep ?? 0)) worst = o; } return worst; },
  };
}
