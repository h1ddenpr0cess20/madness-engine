import { clamp, eulerOf, handOf, mat, mul, slerped, solveFingers, turn, unit, cross, dot, sub, add, scaled, applied, transpose, basis } from './sling/hand.js';
import { elbowOf, reachLimb } from './sling/reach.js';
import { createStrap } from './sling/strap.js';
import { TEMPO } from './human/motion.js';
import { between as around } from '../instruments/part.js';

/**
 * An instrument worn on a strap, and the hands on it: what `man.putOn(guitar)` puts on. It works from a figure's skeleton and
 * the surfaces of its skin and clothes alone, so every one of the library's people wears one the same way.
 *
 * The instrument (`thing.sling`, see instruments/claudecaster) hangs in front of the waist from the left shoulder, the neck to
 * the player's left, and is pushed out until its back lies on whatever is worn there. The arms are then worked out from the
 * hands: the left fretting a chord, the right with a pick over the strings, or (`played: 'fingers'`, a bass) plucking them. `play` moves both, to `state.part`
 * (instruments/part.js's `createPart`) or, with none, to a riff of its own; in the clips that need the
 * hands for something else they leave it, by as much as the clip is blended in.
 */
const TORSO = new Set(['hips', 'spine', 'chest', 'clavicleL', 'clavicleR']);
const LEGS = new Set(['thighL', 'thighR']), ARMS = new Set(['armL', 'armR']);
/** What a point of him is on: the trunk, a thigh, or the top of an arm, which only the strap goes over. */
const TRUNK = 0, LEG = 1, SLEEVE = 2;
/** The clips that leave the hands on the instrument. In any other they do what the clip has them do. */
export const PLAYED = new Set(['idle', 'walk', 'run', 'jump', 'leap', 'talk', 'yell', 'sit', 'slouch', 'play', 'sing']);

/** How it hangs, in shares of the height of the wearer's trunk (hips to neck) and radians. */
const HANG = Object.freeze({ x: -0.1, y: 0.17, rise: 0.36, forward: 0.13, back: 0.1, clear: 0.004, legs: 0.03, lift: 0.2 });

/** The chords of its riff, four beats to each: the fret of the first finger, and where each finger comes down, [string, frets past it]. */
const MAJOR = { index: [0, 0], middle: [3, 1], ring: [1, 2], pinky: [2, 2] }, MINOR = { index: [0, 0], middle: null, ring: [1, 2], pinky: [2, 2] }, MAJOR_A = { index: [1, 0], middle: null, ring: [2, 2], pinky: null };
// A minor, C, G and D: barre chords, all within reach of the fifth fret.
const RIFF = Object.freeze([[5, MINOR], [8, MAJOR], [3, MAJOR], [5, MAJOR_A]].map(([fret, shape]) => Object.freeze({ fret, shape })));
/** The strum, eighth by eighth: how hard each is played (down on the beats, up between them). */
const STRUM = [1, 0.45, 0.8, 0.7, 0.35, 0.75, 0.9, 0.6];

// The same four roots for a bass: the first finger on the root, the third on its fifth and the little one on its octave.
const box = (string) => ({ index: [string, 0], middle: null, ring: [string + 1, 2], pinky: [string + 2, 2] });
const BASS_LINE = Object.freeze([[5, 0], [8, 0], [3, 0], [5, 1]].map(([fret, string]) => Object.freeze({ fret, root: string, shape: box(string) })));
/** What it plays in each bar: when, in beats, and how many strings up from the root. */
const BAR = [[0, 0], [1, 0], [1.5, 2], [2.5, 0], [3, 1], [3.5, 2]];
/** Every note of the round, the first two fingers taking turns. */
const PLUCKS = Object.freeze(BASS_LINE.flatMap(({ root }, bar) => BAR.map(([beat, up], i) => Object.freeze({ beat: bar * 4 + beat, string: root + up, finger: i % 2 ? 'middle' : 'index' }))));

/** Whether `s` moves the hands over the strings: `play`, and the dance that was air guitar until there was one to play. */
export const playing = (s) => s?.clip === 'play' || s?.clip === 'sing' || (s?.clip === 'dance' && s.dance === 'headbang');

const round = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** Which way each elbow points. */
const poleOf = {
  L: (up, left, front) => add(add(scaled(up, -1), scaled(left, 0.45)), scaled(front, 0.1)),
  R: (up, left, front, forward = -0.5) => add(add(scaled(left, -1), scaled(up, -0.12)), scaled(front, forward)),
};

/** How much each hand is on the instrument in `state`: { L, R }, 0 to 1. */
export function handsOn(state, held, frozen) {
  const on = (s) => {
    const clip = s?.clip ?? 'idle';
    if (clip === 'wave') { const waving = s.hand ?? (held.R ? 'L' : 'R'); return { L: waving === 'L' ? 0 : 1, R: waving === 'L' ? 1 : 0 }; }
    const v = PLAYED.has(clip) || playing(s) ? 1 : 0;
    return { L: v, R: v };
  };
  const now = on(state), mix = state.from ? clamp(state.mix ?? 1) : 1;
  const was = mix >= 1 ? null : state.from === 'frozen' ? frozen : on(state.from);
  if (was) for (const S of ['L', 'R']) now[S] = was[S] + (now[S] - was[S]) * mix;
  for (const S of ['L', 'R']) if (held[S]) now[S] = 0;
  return now;
}

/** The instrument's back as a table of heights over its body, so that a few thousand points can be tried against it every frame. */
const backs = new WeakMap();
function backOf(sling) {
  if (backs.has(sling)) return backs.get(sling);
  const { outline, backAt } = sling;
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), step = 0.004;
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.ceil((Math.max(...xs) - x0) / step) + 1, h = Math.ceil((Math.max(...ys) - y0) / step) + 1;
  const z = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) z[j * w + i] = backAt(x0 + i * step, y0 + j * step) ?? Infinity;
  const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? Infinity : z[j * w + i]);
  const look = (x, y) => {
    // Between the four heights round it, so that it does not go in steps as he moves under it; at the edge, the nearest.
    const u = (x - x0) / step, v = (y - y0) / step, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    const mean = (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
    return Number.isFinite(mean) ? mean : at(Math.round(u), Math.round(v));
  };
  backs.set(sling, look);
  return look;
}

/** The instrument's own measurements, `k` times the size. */
function sized(s, k) {
  const by = (p) => p.map((v) => v * k), at = (o) => ({ at: by(o.at), dir: o.dir });
  if (k === 1) return s;
  return {
    horn: at(s.horn), end: at(s.end), middle: by(s.middle), outline: s.outline.map(by), backAt: (x, y) => { const z = s.backAt(x / k, y / k); return z === null || z === undefined ? z : z * k; },
    strings: s.strings, played: s.played, string: (i, y) => by(s.string(i, y / k)), fretted: (i, n) => by(s.fretted(i, n)), neckBack: (n) => by(s.neckBack(n)), top: s.top * k,
  };
}

/**
 * `skeleton` the wearer's, `parent` the group his own meshes are in, `surfaces()` the meshes he shows, each
 * { position, skinIndex, skinWeight } at rest, the `index` of the triangles drawn and `posed`, the positions they are drawn at
 * (and, if a shape can change in place, a `version` that counts the changes). `scale()` is how much `parent` is scaled by.
 * Every pose, `pose` is called once the skeleton is worked out and `lay` once those surfaces are.
 */
export function createSling(GFX, { skeleton, parent, surfaces, scale = () => 1, instrumentFit = {} }) {
  let worn = null, seen = [], cloth = null, hands = null, chords = null, back = null, stand = null, steep = HANG.rise;
  const strap = createStrap(GFX), fit = instrumentFit.fretting;

  /** The skin and cloth the instrument and its strap can touch: the trunk's points and edges, and the thighs' points. */
  function measure() {
    // It is the size it is, on someone tall or short.
    const k = 1 / scale();
    if (worn.size !== k) {
      Object.assign(worn, { size: k, sling: sized(worn.thing.sling, k) });
      const look = backOf(worn.thing.sling);
      back = (x, y) => look(x / k, y / k) * k;
      cloth = null;
    }
    const now = surfaces().filter((s) => s?.position);
    if (cloth && now.length === seen.length && now.every((s, i) => s.version === seen[i].version && s.position === seen[i].position && s.index === seen[i].index)) return;
    seen = now;
    const names = skeleton.names, neck = skeleton.pivots[skeleton.index.get('neck')][1], joint = skeleton.pivots[skeleton.index.get('armL')][0], knee = skeleton.pivots[skeleton.index.get('shinL')][1];
    const points = [], legs = [], edges = [], weights = [], bones = [], from = [];
    for (const [m, { position: P, skinIndex: I, skinWeight: W, index }] of now.entries()) {
      const at = new Map(), pick = (v) => {
        if (at.has(v)) return at.get(v);
        let torso = 0, leg = 0, arm = 0;
        for (let k = 0; k < 4; k++) {
          const n = names[I[v * 4 + k]], w = W[v * 4 + k];
          if (TORSO.has(n) || (n === 'neck' && P[v * 3 + 1] < neck)) torso += w; else if (ARMS.has(n) && Math.abs(P[v * 3]) < joint * 1.35) arm += w; else if (LEGS.has(n)) leg += w;
        }
        let id = -1;
        if (torso + arm > 0.5 || (leg > 0.5 && P[v * 3 + 1] > knee + 0.06)) {
          id = weights.length / 4;
          points.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
          for (let k = 0; k < 4; k++) { bones.push(I[v * 4 + k]); weights.push(W[v * 4 + k]); }
          legs.push(torso + arm <= 0.5 ? LEG : arm > torso ? SLEEVE : TRUNK);
          from.push(m, v);
        }
        at.set(v, id);
        return id;
      };
      for (let t = 0; t < index.length; t += 3) {
        const [a, b, c] = [pick(index[t]), pick(index[t + 1]), pick(index[t + 2])];
        for (const [p, q] of [[a, b], [b, c], [c, a]]) if (p >= 0 && q >= 0 && p < q && legs[p] !== LEG && legs[q] !== LEG) edges.push(p, q);
      }
    }
    cloth = { rest: Float32Array.from(points), bones: Uint16Array.from(bones), weights: Float32Array.from(weights), legs, from, edges: Uint32Array.from(edges), at: new Float32Array(points.length) };
    hands = { L: handOf(skeleton, 'L'), R: handOf(skeleton, 'R') };
    if (fit) hands.L.limits = fit.limits;
    chords = new Map();
    learnt = null;
    // Where his shoulder and elbow are from the instrument as he stands at rest, for the reach of his hand.
    const pose = skeleton.pose.map((q) => [q.rot.slice(), q.move.slice(), q.scale.slice()]);
    skeleton.reset().compute();
    follow();
    // The neck held up steeper, by someone whose arm would not come to the first fret of it otherwise.
    const { L } = hands, first = worn.sling.fretted(worn.sling.strings - 1, 1), arm = (L.upper + L.lower) * 0.9;
    for (steep = HANG.rise; steep < 0.85; steep += 0.04) { const h = hang(); if (Math.hypot(...sub(applied(h.R, first, h.p), L.shoulder)) < arm) break; }
    const { R, p, up, left, front } = hang(), local = (v) => applied(transpose(R), v);
    stand = { shoulder: local(sub(hands.L.shoulder, p)), pole: local(poleOf.L(up, left, front)) };
    skeleton.pose.forEach((q, i) => ['rot', 'move', 'scale'].forEach((k, j) => { for (let a = 0; a < 3; a++) q[k][a] = pose[i][j][a]; }));
    skeleton.compute();
    for (const c of riffOf()) fretting(c);
  }

  /** Those points where the skeleton has them now. */
  function follow() {
    const { rest: P, bones, weights, at } = cloth, M = skeleton.matrices;
    for (let v = 0, n = P.length / 3; v < n; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      let a = 0, b = 0, c = 0;
      for (let k = 0; k < 4; k++) {
        const w = weights[v * 4 + k], o = bones[v * 4 + k] * 12;
        if (w <= 0) continue;
        a += w * (M[o] * x + M[o + 1] * y + M[o + 2] * z + M[o + 3]);
        b += w * (M[o + 4] * x + M[o + 5] * y + M[o + 6] * z + M[o + 7]);
        c += w * (M[o + 8] * x + M[o + 9] * y + M[o + 10] * z + M[o + 11]);
      }
      at[v * 3] = a; at[v * 3 + 1] = b; at[v * 3 + 2] = c;
    }
  }

  /** Where it hangs, as { R (its axes, in columns), p }, the thighs lifting it when they come up under it. */
  function hang() {
    const spine = mat(skeleton, 'spine'), chest = mat(skeleton, 'chest'), pivot = (n) => skeleton.pivots[skeleton.index.get(n)];
    const trunk = pivot('neck')[1] - pivot('hips')[1];
    const both = (d) => unit(add(applied(spine.R, d), applied(chest.R, d)));
    // It hangs from the shoulder, so it leans less than the trunk does.
    let up = both([0, 1, 0]);
    up = unit(add(up, [0, 0.7 * Math.max(0, up[1]), 0]));
    const ahead = both([0, 0, 1]), front = unit(sub(ahead, scaled(up, dot(ahead, up)))), left = cross(up, front);
    const neck = unit(add(add(scaled(left, Math.cos(steep)), scaled(up, Math.sin(steep))), scaled(front, HANG.forward)));
    // Its face a little up, as it lies on the belly.
    const face = add(front, scaled(up, HANG.back)), z = unit(sub(face, scaled(neck, dot(face, neck)))), x = cross(neck, z);
    const R = [0, 1, 2].map((r) => [x[r], neck[r], z[r]]);
    const middle = worn.sling.middle, hips = pivot('hips');
    const anchor = applied(spine.R, [HANG.x * trunk, hips[1] + HANG.y * trunk, 0], spine.p);
    let p = sub(anchor, applied(R, middle));

    /** How far out along its own z it has to go to clear him, raised by `rise`: [for the trunk, for the thighs]. */
    const push = (rise, only) => {
      const at = cloth.at, legs = cloth.legs, o = add(p, scaled(up, rise)), far = [-Infinity, -Infinity];
      for (let v = 0; v < legs.length; v++) {
        // (Not by the arms, which are not where they will be until the hands are on it.)
        if (legs[v] === SLEEVE || (only !== undefined && legs[v] !== only)) continue;
        const a = at[v * 3] - o[0], b = at[v * 3 + 1] - o[1], c = at[v * 3 + 2] - o[2];
        const h = back(a * x[0] + b * x[1] + c * x[2], a * neck[0] + b * neck[1] + c * neck[2]);
        if (h === Infinity) continue;
        const d = a * z[0] + b * z[1] + c * z[2] - h;
        if (d > far[legs[v]]) far[legs[v]] = d;
      }
      return far;
    };
    let rise = 0, [trunkOut, legsOut] = push(0);
    if (legsOut > trunkOut + HANG.legs) {
      // Sitting, or a knee brought up: it rides up on the thighs instead of being shoved out by them.
      let lo = 0, hi = HANG.lift * trunk * 2;
      for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (push(m, LEG)[1] > trunkOut + HANG.legs) lo = m; else hi = m; }
      rise = hi;
      [trunkOut, legsOut] = push(rise);
    }
    const out = Math.max(trunkOut, Math.min(legsOut, trunkOut + 0.12));
    p = add(add(p, scaled(up, rise)), scaled(z, (Number.isFinite(out) ? out : 0) + HANG.clear));
    return { R, p, up, front, left };
  }

  const riffOf = () => (worn.sling.played === 'fingers' ? BASS_LINE : RIFF);

  /** The left hand on chord `c` in the instrument's frame, its fingers bent to their strings: worked out once a chord. */
  function fretting(chord) {
    const { fret, shape } = chord, key = `${fret} ${Object.values(shape).join('/')}`;
    if (chords.has(key)) return chords.get(key);
    const s = worn.sling, last = s.strings - 1, hand = hands.L, at = s.fretted(last, fret), thumbAt = s.neckBack(Math.min(fret + 1, 14));
    const top = at[2], edge = Math.abs(at[0]) + 0.004;
    const along = unit([-0.66, -0.08, 0.75]), palm = unit(sub([-0.75, 0, -0.66], scaled(along, dot([-0.75, 0, -0.66], along))));
    const targets = Object.fromEntries(Object.entries(shape).map(([f, to]) => {
      const p = s.fretted(to ? to[0] : last - 2, fret + (to ? to[1] : 1));
      // (A finger with nothing to do waits a little over the strings.)
      return [f, [p[0], p[1], p[2] + (to && !to[2] ? (fit?.pad ?? 0.0055) : to ? 0.013 : 0.018)]];
    }));
    targets.thumb = [thumbAt[0] - 0.004, thumbAt[1] - 0.006, thumbAt[2] - (fit?.back ?? 0.0075)];
    // Kept out of the neck: a knuckle's thickness round its section.
    const inside = (p) => {
      const across = edge + (fit?.sideClearance ?? 0.007) - Math.abs(p[0]);
      const under = top + (fit?.topClearance ?? 0.004) - p[2], over = p[2] - (thumbAt[2] - (fit?.backClearance ?? 0.0065));
      return across > 0 && under > 0 && over > 0 ? Math.min(across, under, over) : 0;
    };
    // The hand is moved and turned about a first guess until all five come to their places at once.
    // (For a part, the thumb gives way to the fingers, and stops where the neck does; those with nothing to do are seen to last.)
    const written = Object.values(shape).some((to) => to?.[2]) || Boolean(chord.part), { thumb, ...rest } = targets, busy = Object.fromEntries(Object.entries(rest).filter(([f]) => !shape[f]?.[2]));
    const held = ([x, y, z, pitch, roll, tilt], start, fine) => {
      const tilted = mul(mul(turn(palm, pitch), turn(along, roll)), turn(cross(palm, along), tilt)), a = applied(tilted, along), b = applied(tilted, palm);
      const R = mul(basis(a, cross(b, a), b), transpose(hand.axes)), p = sub([edge + x, at[1] + y, top + z], applied(R, hand.root.index));
      // A knuckle or the palm in the neck counts too, and a hand turned far from the way hands are.
      const knuckles = ['index', 'middle', 'ring', 'pinky'].reduce((n, f) => n + inside(applied(R, hand.root[f], p)) ** 2, 0);
      let found;
      if (!written) found = solveFingers(hand, { R, p }, targets, inside, start, fine);
      else {
        const a = solveFingers(hand, { R, p }, fine ? rest : busy, inside, start, fine), b = solveFingers(hand, { R, p }, { thumb }, inside, start, fine);
        found = { bends: { ...a.bends, ...b.bends }, angles: { ...a.angles, ...b.angles }, cost: a.cost + 0.15 * b.cost };
      }
      // The wrist bent no more than it has to be, from where the elbow hangs.
      const wrist = applied(R, hand.wrist, p), { elbow } = elbowOf(hand, stand.shoulder, wrist, stand.pole);
      const bent = Math.max(0, Math.acos(clamp(dot(a, unit(sub(wrist, elbow))), -1, 1)) - 0.6);
      return { R, p, ...found, cost: found.cost + 6 * knuckles + 6e-5 * bent * bent };
    };
    let v = [0.014, 0.006, -0.012, 0, 0, 0], best = held(v);
    for (let step = 1; step > 0.2;) {
      let moved = false;
      for (let i = 0; i < 6; i++) for (const d of [step, -step]) {
        const next = v.slice();
        next[i] += d * (i < 3 ? 0.008 : 0.16);
        const tried = held(next, best.angles);
        if (tried.cost < best.cost) { best = tried; v = next; moved = true; break; }
      }
      if (!moved) step /= 2;
    }
    best = held(v, written ? null : best.angles, true);
    if (fit) {
      best.p[0] += fit.palm;
      best.bends.thumb = hand.turns('thumb', fit.thumb);
    }
    chords.set(key, best);
    return best;
  }

  /** The right hand with its pick at `across` the strings (meters, down toward the high one), the hand `lift` over them (its point is 20.5 mm lower), as { R, p, bends }. */
  function picking(across, tilt, lift, up = 0.118, exact = false) {
    const hand = hands.R, s = worn.sling;
    hand.pick ??= (() => {
      const R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], p = [0, 0, 0];
      const bends = hand.curled({ index: [0.62, 0.95, 0.5], middle: [0.8, 0.95, 0.5], ring: [0.86, 1, 0.5], pinky: [0.86, 1, 0.5] });
      const tip = hand.tip('index', bends), beside = hand.point('index', bends, 0.35);
      // The thumb's pad laid against the side of the first finger, the pick between them.
      const to = add(beside, add(scaled(hand.axis.index, 0.013), scaled(hand.axis.palm, 0.003)));
      const thumb = instrumentFit.pickingThumb ? hand.turns('thumb', instrumentFit.pickingThumb)
        : solveFingers(hand, { R, p }, { thumb: to }, () => 0).bends.thumb;
      return { bends: { ...bends, thumb }, at: add(scaled(tip, 0.55), scaled(to, 0.45)) };
    })();
    const c = Math.cos(tilt), t = Math.sin(tilt), a = [0.76, 0.6, -0.26];
    const along = unit([a[0] * c - a[1] * t, a[0] * t + a[1] * c, a[2]]), facing = [0.1, 0, -1], palm = unit(sub(facing, scaled(along, dot(facing, along))));
    const R = mul(basis(along, cross(along, palm), palm), transpose(hand.axes));
    // (`exact`: its point is `across`, not the fingers over it; it leans a little.)
    if (exact) across -= palm[0] * 0.0205;
    const [low, high] = [s.string(0, up), s.string(s.strings - 1, up)], over = [(low[0] + high[0]) / 2 + across, low[1], (low[2] + high[2]) / 2 + lift];
    return { R, p: sub(over, applied(R, hand.pick.at)), bends: hand.pick.bends, pick: over };
  }

  /**
   * The right hand plucking string `i` with its first two fingers, the thumb set down beside the lowest string: { R, p } and, for
   * each finger, how it is bent before the note (`ready`, behind the string), after it (`through`, come to rest) and on its way back (`over`).
   */
  function plucking(i) {
    const hand = hands.R, s = worn.sling;
    hand.plucks ??= [];
    if (hand.plucks[i]) return hand.plucks[i];
    const along = unit([0.88, 0.24, -0.4]), facing = [-0.36, 0, -1], palm = unit(sub(facing, scaled(along, dot(facing, along))));
    const R = mul(basis(along, cross(along, palm), palm), transpose(hand.axes)), mid = s.string(i, 0.1), low = s.string(0, 0.1);
    const start = hand.curled({ index: [0.5, 0.75, 0.35], middle: [0.55, 0.85, 0.4], ring: [0.62, 1, 0.5], pinky: [0.62, 1.05, 0.5] });
    const tips = { index: hand.tip('index', start), middle: hand.tip('middle', start) }, middle = scaled(add(tips.index, tips.middle), 0.5);
    // (It follows the string it is on most of the way, and stretches for the rest; each finger takes the string where it falls.)
    const across = low[0] + (mid[0] - low[0]) * 0.72 + 0.006, p = sub([across, mid[1], low[2] + 0.001], applied(R, middle)), held = { R, p };
    const at = Object.fromEntries(Object.entries(tips).map(([f, tip]) => [f, s.string(i, 0.1 + applied(R, tip, p)[1] - mid[1])]));
    const turnsTo = (f, d) => solveFingers(hand, held, { [f]: add(at[f], d) }, () => 0).angles[f];
    const fingers = Object.fromEntries(['index', 'middle'].map((f) => [f, { ready: turnsTo(f, [0.0065, 0, 0.0035]), through: turnsTo(f, [-0.0085, 0, 0.0045]), over: turnsTo(f, [0.004, 0, 0.0135]) }]));
    const thumb = solveFingers(hand, held, { thumb: [low[0] - 0.012, low[1] + 0.022, low[2] + 0.002] }, () => 0).bends.thumb;
    return (hand.plucks[i] = { R, p, fingers, bends: { ring: start.ring, pinky: start.pinky, thumb } });
  }
  /** The right hand with its pick at `beat` of `part`, as { R, p, bends }: across each string it plays as that sounds, and back over them for the next. */
  function strumming({ strokes, round: long }, beat) {
    const s = worn.sling, x = (i) => s.string(i, 0.118)[0], middle = (x(0) + x(s.strings - 1)) / 2, half = Math.abs(x(1) - x(0)) / 2;
    /** One stroke: from beside its first string to beside its last, and on a little; `reach` is how long there is for it either side. */
    const path = ({ low, high, stroke, force }, room) => {
      const way = stroke === 'down' ? 1 : -1, [a, b] = way > 0 ? [low, high] : [high, low], from = x(a) - way * half, to = x(b) + way * (half + (high > low ? 0.012 * force : 0));
      // (At one speed, so that it is on the first string on the beat.)
      const speed = Math.max(Math.abs(to - from) / Math.min(0.16, room * 0.6), 0.1);
      return { from, to, before: half / speed, after: (Math.abs(to - from) - half) / speed };
    };
    const { last, next, since, until } = around(strokes, beat, long), gap = since + until, a = path(last, gap), b = path(next, gap), up = (n) => 0.118 - (n.mute ? 0.03 : 0);
    let across, lift = 0, t = 1;
    if (since <= a.after) { across = a.from + ((a.to - a.from) * (since + a.before)) / (a.before + a.after); t = 0; } else if (until <= b.before) across = b.from + ((b.to - b.from) * (b.before - until)) / (b.before + b.after); else {
      t = round((since - a.after) / (gap - a.after - b.before));
      across = a.to + (b.from - a.to) * t;
      // Up over any strings on the way.
      const passes = Array.from({ length: s.strings }, (_, i) => x(i)).some((v) => (v - a.to) * (v - b.from) < 0);
      lift = (passes ? 0.012 : 0.002) * Math.sin(Math.PI * t) ** 0.6;
    }
    return picking(across - middle, ((across - middle) / 0.036) * 0.16, 0.0175 + lift, up(last) + (up(next) - up(last)) * t, true);
  }

  /** The right hand at `beat` of the line (or waiting, `still`), as { R, p, bends }. */
  function line(beat, still, plucks = PLUCKS, long = 16) {
    const hand = hands.R, mixed = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), before = (list) => around(list, beat, long);
    if (still) { const h = plucking(1); return { ...h, bends: { ...h.bends, index: hand.turns('index', h.fingers.index.ready), middle: hand.turns('middle', h.fingers.middle.ready) } }; }
    const { last, next, since, until } = before(plucks), a = plucking(last.string), b = plucking(next.string), over = round((since / (since + until) - 0.2) / 0.6);
    const bends = { ...a.bends, thumb: a.bends.thumb.map((J, i) => turnOf(slerped(eulerOf(J), b.bends.thumb[i], over))) };
    // Each finger goes by its own notes: the other's in between do not start it over.
    for (const f of ['index', 'middle']) {
      const own = plucks.filter((q) => q.finger === f);
      if (!own.length) { bends[f] = hand.turns(f, plucking(last.string).fingers[f].over); continue; }
      const n = before(own), quick = Math.min(1, (n.since + n.until) / 0.5);
      // (The times of it are for notes half a beat apart or more; it is all quicker for quicker ones.)
      n.since /= quick; n.until /= quick;
      const from = plucking(n.last.string).fingers[f], to = plucking(n.next.string).fingers[f];
      const v = n.until < 0.07 ? mixed(to.ready, to.through, round(1 - n.until / 0.07) * 0.6) : n.until < 0.24 ? mixed(to.over, to.ready, round((0.24 - n.until) / 0.17))
        : n.since < 0.05 ? mixed(mixed(from.ready, from.through, 0.6), from.through, n.since / 0.05) : n.since < 0.22 ? mixed(from.through, from.over, round((n.since - 0.05) / 0.17)) : mixed(from.over, to.over, round((n.since - 0.22) / (n.since + n.until - 0.46)));
      bends[f] = hand.turns(f, v);
    }
    return { R: a.R, p: mixed(a.p, b.p, over), bends };
  }

  const reach = (S, to, bends, pole, amount) => reachLimb(skeleton, hands[S], to, { bends, pole, amount });

  function place(object, R, p) {
    const k = worn.size;
    object.matrix.set(R[0][0] * k, R[0][1] * k, R[0][2] * k, p[0], R[1][0] * k, R[1][1] * k, R[1][2] * k, p[1], R[2][0] * k, R[2][1] * k, R[2][2] * k, p[2], 0, 0, 0, 1);
    object.matrixWorldNeedsUpdate = true;
  }

  /** `amount` of the way from one hold of side `S`'s hand to another, moved and turned about its knuckles. */
  function between(S, a, b, amount) {
    if (amount <= 0 || a === b) return a;
    if (amount >= 1) return b;
    const turned = (A, B) => turnOf(slerped(eulerOf(A), B, amount)), R = turned(a.R, b.R), { index, pinky } = hands[S].root, knuckles = scaled(add(index, pinky), 0.5);
    const from = applied(a.R, knuckles, a.p), to = applied(b.R, knuckles, b.p);
    return {
      R, p: sub(add(from, scaled(sub(to, from), amount)), applied(R, knuckles)),
      bends: Object.fromEntries(Object.entries(a.bends).map(([f, joints]) => [f, joints.map((J, i) => turned(J, b.bends[f][i]))])),
    };
  }

  /** Where side `S`'s hand is at `beat` of `part`. */
  function partly(S, part, beat) {
    if (part.strings !== worn.sling.strings) throw new TypeError(`this part is for ${part.strings} strings, and a ${worn.thing.name} has ${worn.sling.strings}`);
    // (All its holds the first time, before a note of it, not each in the middle of the tune.)
    if (learnt !== part) { part.holds.forEach(fretting); learnt = part; }
    if (S === 'R') return worn.sling.played === 'fingers' ? line(beat, false, part.plucks, part.round) : strumming(part, beat);
    const { last, next, since, until } = around(part.holds, beat, part.round), a = fretting(last), b = fretting(next), away = Math.hypot(...sub(b.p, a.p));
    // (The further it has to go, the sooner it leaves.)
    const window = Math.min(0.34 + 1.2 * away, (since + until) * (away > 0.12 ? 0.65 : 0.5)), over = round(1 - until / window);
    if (over <= 0 || a === b) {
      // Held, and shaken along the string if it is to be.
      const much = last.shake > 0 ? Math.min(1, Math.max(0, (since - 0.25) / 0.3)) * Math.min(1, Math.max(0, (last.shake - since) / 0.15), until / window) : 0;
      return much > 0 ? { ...a, p: add(a.p, [0, 0.0022 * much * Math.sin(since * 17), 0]) } : a;
    }
    const h = between('L', a, b, over), far = Math.min(1, away / 0.02);
    return { ...h, p: add(h.p, [0, 0, Math.min(fit?.slideLift ?? Infinity, 0.002 + 0.004 * far) * Math.sin(Math.PI * over)]) };
  }
  let learnt = null;

  /** Where side `S`'s hand is on the instrument in `state` by itself, in the instrument's frame: { R, p, bends }. */
  function holdOf(S, state) {
    const { part } = state;
    if (part && playing(state)) return partly(S, part, ((state.time ?? 0) + (state.seed ?? 0)) * TEMPO);
    const still = !playing(state), beat = still ? 0 : ((state.time ?? 0) + (state.seed ?? 0)) * TEMPO;
    if (S === 'L') {
      const riff = riffOf(), bar = Math.floor(beat / 4), at = ((bar % riff.length) + riff.length) % riff.length, slide = round((beat / 4 - bar - 0.9) / 0.1);
      if (slide <= 0) return fretting(riff[at]);
      // On to the next chord: up off the strings, along the neck and down again.
      const h = between('L', fretting(riff[at]), fretting(riff[(at + 1) % riff.length]), slide);
      return { ...h, p: add(h.p, [0, 0, (fit?.slideLift ?? 0.006) * Math.sin(Math.PI * slide)]) };
    }
    if (worn.sling.played === 'fingers') return line(beat, still);
    const eighth = beat * 2, n = Math.floor(eighth), hard = (i) => STRUM[((i % 8) + 8) % 8];
    const force = hard(n) + (hard(n + 1) - hard(n)) * round(eighth - n), swing = still ? 0 : -Math.cos(eighth * Math.PI);
    return picking(still ? -0.034 : swing * (0.022 + 0.014 * force), swing * 0.16, still ? 0.024 : 0.0175);
  }

  /** Both hands' holds in `state`, on from those of the state it is crossfading from by as much as each had a hand `on` it. */
  function holdsOf(state, on) {
    const mix = state.from ? clamp(state.mix ?? 1) : 1, out = { L: null, R: null };
    const now = handsOn({ ...state, from: null }, {}, null);
    for (const S of ['L', 'R']) {
      if (on[S] <= 0) continue;
      const was = mix >= 1 ? null : state.from === 'frozen' ? frozenHolds?.[S] : handsOn({ ...state.from, from: null }, {}, null)[S] > 0 ? holdOf(S, state.from) : null;
      if (!was) out[S] = holdOf(S, state);
      else out[S] = now[S] > 0 ? between(S, was, holdOf(S, state), clamp((now[S] * mix) / on[S])) : was;
    }
    return out;
  }

  /** Lays the instrument against him as he is posed (his matrices worked out), and his hands on it; `held` which hands have something else in them. */
  function pose(state = {}, held = {}) {
    if (!worn) return;
    measure();
    follow();
    const G = hang(), { R, p } = G;
    place(worn.object, R, p);
    const inWorld = (h) => ({ R: mul(R, h.R), p: applied(R, h.p, p) }), on = handsOn(state, held, frozenOn), holds = holdsOf(state, on);
    for (const S of ['L', 'R']) if (on[S] > 0) reach(S, inWorld(holds[S]), holds[S].bends, poleOf[S](G.up, G.left, G.front, instrumentFit.elbowForward), on[S]);
    lastOn = on;
    lastHolds = holds;
    skeleton.compute();
    if (worn.pick) {
      worn.pick.visible = on.R > 0.5;
      if (on.R > 0 && hands.R.pick) {
        // In the fingers, wherever the arm has left them.
        const H = mat(skeleton, 'handR'), local = hands.R.pick.at, a = applied(H.R, hands.R.axis.index), q = applied(H.R, local, H.p);
        const down = applied(H.R, hands.R.axis.palm), y = scaled(down, -1), z0 = unit(sub(a, scaled(y, dot(a, y)))), x0 = cross(y, z0);
        place(worn.pick, basis(x0, y, z0), add(q, scaled(down, 0.004)));
      }
    }
    laid = { R, p };
  }
  let laid = null, lastOn = null, frozenOn = null, lastHolds = null, frozenHolds = null;

  /** Pulls the strap taut over him, once his skin and clothes have been moved to the pose. */
  function lay() {
    if (!worn || !laid) return;
    const { R, p } = laid, { at, from } = cloth;
    for (let i = 0, k = 0; i < from.length; i += 2) {
      const P = seen[from[i]].posed, v = from[i + 1] * 3;
      at[k++] = P[v]; at[k++] = P[v + 1]; at[k++] = P[v + 2];
    }
    const { horn, end } = worn.sling, pivot = (n) => skeleton.pivots[skeleton.index.get(n)], neck = pivot('neck'), joint = pivot('armL'), collar = mat(skeleton, 'clavicleL');
    // Over the shoulder where it is flattest, between the neck and the joint.
    const over = applied(collar.R, [neck[0] + (joint[0] - neck[0]) * 0.56, neck[1], joint[2]], collar.p);
    strap.lay({
      points: cloth.at, edges: cloth.edges, over,
      from: { at: applied(R, horn.at, p), dir: applied(R, horn.dir) }, to: { at: applied(R, end.at, p), dir: applied(R, end.dir) },
      color: worn.thing.info.strap,
    });
  }
  const turnOf = (e) => {
    const [x, y, z] = e;
    return mul(mul(turn([0, 0, 1], z), turn([0, 1, 0], y)), turn([1, 0, 0], x));
  };

  /** Takes off what is worn, and gives it back as it was. */
  function take() {
    if (!worn) return null;
    const { thing, object, pick } = worn;
    if (worn.tremolo) worn.tremolo.rotation.z = worn.angle;
    parent.remove(object, strap.mesh);
    if (pick) parent.remove(pick);
    object.matrixAutoUpdate = true;
    worn = null;
    return thing;
  }

  return {
    get thing() { return worn?.thing ?? null; },
    /** What it has put in the scene (the instrument, its strap and the pick), for a figure drawn in a style of its own. */
    get objects() { return worn ? [worn.object, strap.mesh, worn.pick].filter(Boolean) : []; },
    put(thing) {
      take();
      const object = thing.group;
      object.matrixAutoUpdate = false;
      parent.add(object, strap.mesh);
      const pick = thing.pick ?? null;
      if (pick) { pick.matrixAutoUpdate = false; parent.add(pick); }
      const tremolo = instrumentFit.tremoloAngle == null ? null : object.getObjectByName('tremolo arm');
      worn = { thing, object, pick, sling: null, size: 0, tremolo, angle: tremolo?.rotation.z };
      if (tremolo) tremolo.rotation.z = instrumentFit.tremoloAngle;
      lastOn = frozenOn = lastHolds = frozenHolds = null;
    },
    take,
    /** Whether `what` (a name, or the thing itself) is what is worn. */
    is: (what) => Boolean(worn) && (what === worn.thing || what === worn.thing.name),
    pose,
    lay,
    /** Keeps how far the hands are on it now, to crossfade from (`from: 'frozen'`). */
    freeze() { frozenOn = lastOn; frozenHolds = lastHolds; },
    dispose() { take(); strap.dispose(); },
  };
}

/** Whether `thing` is an instrument to be worn on a strap. */
export const isInstrument = (thing) => Boolean(thing && typeof thing === 'object' && thing.kind === 'instrument' && thing.sling);
