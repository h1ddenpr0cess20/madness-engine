import { clamp } from './cloth.js';
import { add, cross, dot, lerp, sub, unit } from './body.js';

/**
 * An athlete's arms and legs, turned to put a hand or a foot where a play wants it, no further than a wrist goes.
 * Everything is in the skeleton's own frame: he faces +z, his left toward +x. `m` is a side: 1 left, −1 right.
 */

/** `v` less what of it is along `n`, of length one. */
export const square = (v, n) => unit(add(v, n, -dot(v, n)));

// Turns are [x, y, z]: where the three axes go.
export const turn = (R, v) => [0, 1, 2].map((i) => R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2]);
export const back = (R, v) => R.map((axis) => dot(axis, v));
export const times = (A, B) => B.map((axis) => turn(A, axis));
/** The turn that takes frame `a` to frame `b`. */
export const between = (a, b) => [0, 1, 2].map((i) => [0, 1, 2].map((r) => a.reduce((s, axis, k) => s + axis[i] * b[k][r], 0)));
/** A frame from a direction and another it is to have on its second axis. */
export const frame = (d, side) => { const x = unit(d), y = square(side, x); return [x, y, cross(x, y)]; };
export const about = (axis, angle) => {
  const c = Math.cos(angle), s = Math.sin(angle), rodrigues = (v) => add(add(v.map((x) => x * c), cross(axis, v), s), axis, dot(axis, v) * (1 - c));
  return [rodrigues([1, 0, 0]), rodrigues([0, 1, 0]), rodrigues([0, 0, 1])];
};
/** Euler angles for Rz·Ry·Rx, as the rig turns. */
export const euler = (R) => [Math.atan2(R[1][2], R[2][2]), Math.asin(clamp(-R[0][2], -1, 1)), Math.atan2(R[0][1], R[0][0])];
export const ofEuler = ([x, y, z]) => times(times(about([0, 0, 1], z), about([0, 1, 0], y)), about([1, 0, 0], x));

/** Part way (`t`) from turn `A` to turn `B`, the short way round. */
export function part(A, B, t) {
  const D = between(A, B), angle = Math.acos(clamp((D[0][0] + D[1][1] + D[2][2] - 1) / 2, -1, 1));
  if (angle < 1e-6) return B;
  let axis = [D[1][2] - D[2][1], D[2][0] - D[0][2], D[0][1] - D[1][0]];
  if (Math.hypot(...axis) < 1e-5) axis = [0, 1, 2].map((i) => Math.sqrt(Math.max(0, (D[i][i] + 1) / 2)));
  return times(about(unit(axis), angle * t), A);
}

/** Through keys [[t, value], ...], a smooth curve that slows at none of them. */
export function along(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [p, a, b, q] = [keys[i - 1] ?? keys[i], keys[i], keys[i + 1], keys[i + 2] ?? keys[i + 1]], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1);
  const slope = (l, r) => (r[0] - l[0] ? (n) => (r[1][n] - l[1][n]) / (r[0] - l[0]) * h : () => 0), m0 = slope(p, b), m1 = slope(a, q);
  const u2 = u * u, u3 = u2 * u;
  return a[1].map((v, n) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m0(n) + (3 * u2 - 2 * u3) * b[1][n] + (u3 - u2) * m1(n));
}

const FINGERS = ['index', 'middle', 'ring', 'pinky'];
/** How far a wrist goes, in radians: bent back, bent in, to either side; and how far the forearm turns over. */
const WRIST = Object.freeze({ back: 0.95, front: 0.75, side: 0.32, over: 1.35 });
/** `x`, held within ±`most`: as it is up to most of the way, then ever slower. */
const within = (x, most) => { const a = Math.abs(x) / most; return a < 0.75 ? x : Math.sign(x) * most * (0.75 + 0.25 * Math.tanh((a - 0.75) / 0.25)); };

/** The elbow's angles that are weighed: how far either way of where it is asked for (radians), in how many steps, what cost is little, and how sharply dearer ones are left out. */
const MOST = 0.9, SWEEP = 4, WARM = 8, SHARP = 1.5;

/** The limbs of `skeleton`. */
export function createLimbs(k) {
  let room = null;
  const id = (name) => k.index.get(name), pivot = (name) => k.pivots[id(name)];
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

  /** The hand turned by `end` on a forearm turned by `R` that runs along `low`, its elbow toward `side`: how far it is turned over about its length, then where its fingers run and how far that is bent. */
  function strain(R, low, side, end) {
    const D = times(end, [0, 1, 2].map((i) => R.map((axis) => axis[i]))), run = turn(D, low), hinge = cross(low, run), bend = Math.atan2(Math.hypot(...hinge), dot(low, run));
    const unbent = times(about(bend > 1e-6 ? unit(hinge) : low, -bend), D), mark = square(side, low), marked = turn(unbent, mark);
    return { over: Math.atan2(dot(cross(mark, marked), low), dot(mark, marked)), run, bend };
  }

  /**
   * Puts hand `m` where `turned(fore)`, given the way the forearm runs, says it is turned and `at(R)`, given how it is
   * turned, says its wrist is: { fore } and the elbow's side are found together, the elbow going out of the way of `pole`
   * as far as it takes for the forearm not to be wrung.
   */
  function reach(m, at, turned, pole) {
    const S = letter(m), blade = id(`clavicle${S}`), up = sub(pivot(`fore${S}`), pivot(`arm${S}`)), down = sub(pivot(`hand${S}`), pivot(`fore${S}`)), l1 = Math.hypot(...up), l2 = Math.hypot(...down);
    // The shoulder goes along with an arm at full stretch.
    k.pose[blade].rot.fill(0);
    k.computeBone(blade);
    let A = through(blade, pivot(`arm${S}`));
    const aim = at(worldTurn(id('chest'))), root = through(blade, pivot(`clavicle${S}`)), short = Math.hypot(...sub(aim, A)) - 0.86 * (l1 + l2);
    if (short > 0) {
      const from = unit(sub(A, root)), to = unit(sub(add(A, unit(sub(aim, A)), 0.065 * Math.tanh(short / 0.065)), root)), hinge = cross(from, to), l = Math.hypot(...hinge);
      if (l > 1e-6) { setTurn(blade, times(about(unit(hinge), Math.atan2(l, dot(from, to))), worldTurn(blade))); A = through(blade, pivot(`arm${S}`)); }
    }
    let R = null, fore = unit(sub(aim, A));
    for (let i = 0; i < 6; i++) {
      R = turned(fore);
      const bent = elbow(m, A, at(R), l1, l2, pole, R);
      fore = unit(add(fore, bent.low, i ? 1 : 3));
    }
    // (Where the wrist will not go, the fist still does: the hand is moved to have it there.)
    let end = R;
    for (let i = 0; i < 5; i++) end = limb([`arm${S}`, `fore${S}`, `hand${S}`], at(end), pole, R, [0, 0, -1], m);
    return end;
  }

  /**
   * Where the elbow goes, of arm `m` from `A` to `to`: toward `pole`, or as near that as leaves it and the forearm clear of
   * what he wears, and the forearm not wrung by a hand turned by `end`. { side, low (the way the forearm runs), angle }.
   */
  function elbow(m, A, to, l1, l2, pole, end) {
    const down = sub(pivot(`hand${letter(m)}`), pivot(`fore${letter(m)}`)), way = sub(to, A), d = clamp(Math.hypot(...way), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998), u = unit(way);
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), wrist = add(A, u, d), middle = add(A, u, x), straight = square(pole, u), aside = cross(u, straight);
    const placed = (angle) => { const side = add(straight.map((v) => v * Math.cos(angle)), aside, Math.sin(angle)), at = add(middle, side, h); return { side, at, low: unit(sub(wrist, at)) }; };
    const price = (angle) => {
      const { side, at, low } = placed(angle), { over, bend } = end ? strain(between(frame(down, [0, 0, -1]), frame(low, side)), low, side, end) : { over: 0, bend: 0 };
      return 0.3 * angle * angle + (Math.max(0, Math.abs(over) - 0.85) / 0.17) ** 2 + (Math.max(0, bend - 0.6) / 0.2) ** 2 + (room?.ready ? room.crowding(at, wrist) : 0);
    };
    // The mean of the angles, each for as much as it is cheap: he goes from one way round to another through what is between, never at a jump.
    let sum = 0, angle = 0;
    for (let n = -SWEEP; n <= SWEEP; n++) { const a = n * MOST / SWEEP, c = price(a), w = (1 + c / WARM) ** -SHARP; sum += w; angle += w * a; }
    angle /= sum;
    return { ...placed(angle), angle };
  }

  /**
   * The turns of the thumb of hand `m` that lay its last joint at `over` and its tip at `tip`, points in the hand's rest
   * frame, its bones no nearer to what it goes round than `outside` (see `curl`) and `gap` say.
   */
  function thumb(m, over, tip, outside, gap = 0.012) {
    const S = letter(m), joints = [1, 2, 3].map((n) => pivot(`thumb${n}${S}`)), bend = unit(cross(sub(joints[2], joints[0]), hands[m].palm)), long = unit(sub(joints[1], joints[0])), fold = cross(bend, long);
    joints.push(add(joints[2], sub(joints[2], joints[1]), 0.85));
    const turned = ([a, b, c, d, e]) => { const A = times(times(about(fold, b), about(bend, a)), about(long, c)), B = times(A, about(bend, d)); return [A, B, times(B, about(bend, e))]; };
    const price = (v) => {
      const T = turned(v), at = [joints[0]];
      T.forEach((R, n) => at.push(add(at[n], turn(R, sub(joints[n + 1], joints[n])))));
      let cost = Math.hypot(...sub(at[3], tip)) ** 2 + 0.5 * Math.hypot(...sub(at[2], over)) ** 2;
      for (const p of [lerp(at[1], at[2], 0.5), at[2], lerp(at[2], at[3], 0.5), at[3]]) cost += 6 * Math.max(0, gap - outside(p)) ** 2;
      // (No further than a thumb goes.)
      const far = [[-0.6, 0.9], [-0.9, 0.9], [-0.9, 0.9], [-0.1, 0.9], [-0.1, 1.2]];
      v.forEach((x, i) => { cost += 0.02 * Math.max(0, far[i][0] - x, x - far[i][1]) ** 2 + 2e-6 * x * x; });
      return cost;
    };
    let v = [0, 0, 0, 0.3, 0.3], least = price(v);
    for (let step = 0.4; step > 0.01; step *= 0.6) {
      for (let again = true, n = 0; again && n < 12; n++) {
        again = false;
        for (let i = 0; i < 5; i++) for (const d of [step, -step]) { const w = v.slice(); w[i] += d; const c = price(w); if (c < least) { v = w; least = c; again = true; } }
      }
    }
    let before = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    return Object.fromEntries(turned(v).map((R, n) => { const e = euler(R.map((axis) => back(before, axis))); before = R; return [`thumb${n + 1}${S}`, e]; }));
  }

  const fists = new Map();
  /** Closes hand `m` into a fist, the thumb across the fingers. */
  function fist(m, amount = 1) {
    const S = letter(m), rest = hands[m];
    for (const finger of FINGERS) {
      const joints = [1, 2, 3].map((n) => pivot(`${finger}${n}${S}`)), axis = unit(cross(sub(joints[2], joints[0]), rest.palm));
      let before = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      [1.3, 1.65, 0.95].forEach((angle, n) => {
        const R = times(before, about(axis, angle * amount)), r = k.pose[id(`${finger}${n + 1}${S}`)].rot;
        [r[0], r[1], r[2]] = euler(R.map((v) => back(before, v)));
        before = R;
      });
    }
    if (!fists.has(m)) {
      // Over the middle bones of the first two fingers, which now stand out from the palm.
      const one = pivot(`index1${S}`), two = pivot(`middle1${S}`), s = pivot('armL')[1] / 1.524, front = (p, down, out) => add(add(p, rest.run, -down * s), rest.palm, out * s);
      fists.set(m, thumb(m, front(one, 0.03, 0.05), front(two, 0.022, 0.054), () => 1));
    }
    for (const [name, e] of Object.entries(fists.get(m))) k.pose[id(name)].rot.splice(0, 3, ...e.map((v) => v * amount));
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
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), side = m ? elbow(m, from, to, l1, l2, pole, end).side : square(pole, u);
    const joint = add(add(from, u, x), side, h), tip = add(from, u, d);
    setTurn(a, between(frame(sub(B, A), restPole), frame(sub(joint, from), side)));
    const low = unit(sub(tip, joint)), R = between(frame(sub(C, B), restPole), frame(low, side));
    if (m && end) {
      const { over, run, bend } = strain(R, low, side, end), turned = within(over, WRIST.over), bent = (to3, angle) => about(angle > 1e-6 ? unit(cross(low, to3)) : low, angle);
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

  /** `p`, moved out of what he wears till a ball of radius `r` there is clear of it. */
  function outOf(p, r) {
    for (let n = 0; n < 8 && room?.ready; n++) { const o = room.into(p, r); if (!o || o.deep < 5e-4) break; p = add(p, o.way, o.deep); }
    return p;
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

  /**
   * The turns of every finger of hand `m`, closed joint by joint from open until each meets what it holds: `outside(p)` is
   * how far a point, in the hand's rest frame, is off that. `pads`: how thick the thumb and the fingers are over the bone.
   * A joint that meets nothing is left a little bent; or with `close`, as near to it as it comes.
   */
  function curl(m, outside, { pads = [0.0135, 0.0105], most = 1.35, spread = 1, close = false } = {}) {
    const S = letter(m), rest = hands[m], fit = {};
    for (const finger of ['thumb', ...FINGERS]) {
      const joints = [1, 2, 3].map((n) => pivot(`${finger}${n}${S}`));
      joints.push(add(joints[2], sub(joints[2], joints[1]), 0.85));
      const axis = unit(cross(sub(joints[3], joints[0]), rest.palm)), first = finger === 'thumb' ? -0.7 : -0.35, gap = finger === 'thumb' ? pads[0] : pads[1];
      let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], at = joints[0];
      // The fingers fan a little over it.
      const fan = spread * { thumb: 0, index: 0.13, middle: 0.03, ring: -0.06, pinky: -0.16 }[finger];
      if (fan) R = about(rest.palm, fan * Math.sign(dot(cross(rest.palm, rest.run), sub(pivot(`index1${S}`), pivot(`pinky1${S}`)))));
      let before = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      for (let n = 0; n < 3; n++) {
        const bone = sub(joints[n + 1], joints[n]), end = (angle) => add(at, turn(times(R, about(axis, angle)), bone));
        // From open, closed until the far end of the bone would touch.
        let angle = first;
        while (angle < most && outside(end(angle + 0.03)) > gap) angle += 0.03;
        if (angle >= most - 0.01) { angle = 0.55; if (close) { let least = Infinity; for (let a = first; a < most; a += 0.03) { const d = outside(end(a)); if (d < least) { least = d; angle = a; } } } }
        R = times(R, about(axis, angle));
        at = end(0);
        fit[`${finger}${n + 1}${S}`] = euler(R.map((v) => back(before, v)));
        before = R;
      }
    }
    return fit;
  }

  /** Has the elbows keep out of what he wears: `it`, createRoom's (room.js). */
  const keepOut = (it) => { room = it; };
  return { keepOut, outOf, letter, id, pivot, hands, worldTurn, through, setTurn, limb, reach, fist, thumb, curl, eased, stand };
}
