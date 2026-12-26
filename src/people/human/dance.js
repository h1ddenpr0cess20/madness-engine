import { ease, hump, mag, pos, stepLeg } from '../../motion.js';
import { BREAKING } from './breaking.js';
import { plant } from './martial.js';

/**
 * Dances: the `dance` clip, `style.dance` (or `state.dance`) naming one. Each is a loop of exactly
 * `period` seconds of the clip's `time` (a `speed` in the state plays it faster or slower), driven by one
 * beat `b` that goes round 0..2π once in the loop, so it begins again where it ended. The feet are kept
 * on the floor as in the fighting stances (`plant`).
 *
 * Bones are turned as the rig's own (x forward −, y turns to his left +, z swings the left limb out +),
 * on top of the arms hanging easy.
 */

const TAU = Math.PI * 2;
/** Both arms, from the rest A-pose: set to `L` and `R` ([arm, fore] each of [x, y, z]), the right the left's mirror unless given. */
function arms(k, L, R = null) {
  const mirrored = (v) => [v[0], -v[1], -v[2]];
  const r = R ?? L.map(mirrored);
  for (const [S, [a, f]] of [['L', L], ['R', r]]) {
    for (let i = 0; i < 3; i++) { k.bone(`arm${S}`).rot[i] = a[i]; k.bone(`fore${S}`).rot[i] = f[i]; }
  }
}
/** The turn (as a 3×3 matrix) by `angle` about unit `axis`. */
function axisTurn([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}
const mul3 = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
/**
 * Points arm `S` (the upper arm, from the shoulder to the elbow) along `[out, up, forward]` as his chest sees it, `out`
 * being away from his side (so the same numbers make the same shape with either arm), by the least turn from how it
 * hangs, then rolled `twist` about itself (turning the elbow's bend out from forward); the forearm is bent `bend`.
 */
function aim(k, S, [out, up, fwd], bend = 0, twist = 0) {
  const m = S === 'L' ? 1 : -1, P = (n) => k.pivots[k.index.get(n)];
  const a = P(`arm${S}`), e = P(`fore${S}`), rest = unit([e[0] - a[0], e[1] - a[1], e[2] - a[2]]), dir = unit([m * out, up, fwd]);
  const axis = [rest[1] * dir[2] - rest[2] * dir[1], rest[2] * dir[0] - rest[0] * dir[2], rest[0] * dir[1] - rest[1] * dir[0]];
  const sin = Math.hypot(...axis), cos = rest[0] * dir[0] + rest[1] * dir[1] + rest[2] * dir[2];
  const R = mul3(axisTurn(dir, -m * twist), sin < 1e-6 ? axisTurn([1, 0, 0], 0) : axisTurn(unit(axis), Math.atan2(sin, cos)));
  k.bone(`arm${S}`).rot.splice(0, 3, Math.atan2(R[2][1], R[2][2]), Math.asin(Math.max(-1, Math.min(1, -R[2][0]))), Math.atan2(R[1][0], R[0][0]));
  k.bone(`fore${S}`).rot.splice(0, 3, -bend, 0, 0);
}
/** A leg: thigh forward `c`, knee bent `knee`, spread `out`, the foot kept flat (or tipped `toe`, toes down). */
function leg(k, S, { c = 0, knee = 0.1, out = 0, toe = 0, yaw = 0 }) {
  const m = S === 'L' ? 1 : -1;
  k.bone(`thigh${S}`).rot.splice(0, 3, -c, m * yaw, m * out);
  k.bone(`shin${S}`).rot.splice(0, 3, knee, 0, 0);
  k.bone(`foot${S}`).rot.splice(0, 3, c - knee + toe, 0, 0);
}

/** Where beat `b` is in a loop of `n` poses, each snapped on over the first `sharp` of its share: [pose index, next pose index, how far over]. */
function snap(b, n, sharp = 0.12) {
  const u = (b / TAU) * n, i = Math.floor(u) % n;
  return [i, (i + 1) % n, ease((u - Math.floor(u)) / sharp)];
}
const lerp = (p, q, f) => p.map((v, j) => v + (q[j] - v) * f);
/** The arms set from two poses `A` and `B` ({ L, R }, each [arm, fore]), `f` of the way from one to the other. */
function armsBetween(k, A, B, f) {
  for (const S of ['L', 'R']) {
    const a = lerp(A[S][0], B[S][0], f), fo = lerp(A[S][1], B[S][1], f);
    for (let j = 0; j < 3; j++) { k.bone(`arm${S}`).rot[j] = a[j]; k.bone(`fore${S}`).rot[j] = fo[j]; }
  }
}
/** A copy of every bone's pose. */
const snapshot = (k) => k.pose.map((p) => [...p.rot, ...p.move, ...p.scale]);
function restore(k, shot) {
  k.pose.forEach((p, i) => { const v = shot[i]; for (let j = 0; j < 3; j++) { p.rot[j] = v[j]; p.move[j] = v[3 + j]; p.scale[j] = v[6 + j]; } });
}
/**
 * A routine: `parts` ([share of the loop, move(k, f)]) danced one after another, `f` going 0..1 through each, and
 * cross-faded over `fade` of the loop where one gives way to the next, so the pose never jumps.
 */
function routine(k, b, parts, fade = 0.05) {
  const u = round(b), n = parts.length, total = parts.reduce((t, [w]) => t + w, 0);
  const width = parts.map(([w]) => w / total), starts = [];
  width.reduce((at, w) => (starts.push(at), at + w), 0);
  let i = n - 1;
  while (i > 0 && u < starts[i]) i--;
  const base = snapshot(k);
  const pose = (j, f) => { restore(k, base); parts[j][1](k, Math.max(0, Math.min(1, f))); return snapshot(k); };
  const f = (u - starts[i]) / width[i], end = starts[i] + width[i];
  let j = -1, g = 0, m = 0;
  if (end - u < fade / 2) { j = (i + 1) % n; g = (u - end) / width[j]; m = ease((u - end + fade / 2) / fade); }
  else if (u - starts[i] < fade / 2) { j = (i + n - 1) % n; g = 1 + (u - starts[i]) / width[j]; m = ease((starts[i] + fade / 2 - u) / fade); }
  if (j < 0 || m <= 0) { restore(k, base); parts[i][1](k, f); return; }
  const A = pose(i, f), B = pose(j, g);
  restore(k, A.map((v, q) => v.map((x, r) => x + (B[q][r] - x) * m)));
}
/** `b` as how far round the loop it is (0..1), shifted on by `off` of a loop. */
const round = (b, off = 0) => (((b / TAU + off) % 1) + 1) % 1;

/** A point of bone `name`, `off` from its pivot (in the rest pose), where it is now. */
const at = (k, name, off = [0, 0, 0]) => { const p = k.pivots[k.index.get(name)]; return k.point(name, [p[0] + off[0], p[1] + off[1], p[2] + off[2]]); };
/**
 * Points on the outside of him that could be what he is on when he is down on the floor: the soles, knees, hips and
 * backside, back and chest, shoulders, elbows, hands and the head (top, back and face), each where it is now.
 */
export function bodyPoints(k, arms = true) {
  const head = k.pivots[k.index.get('head')][1], s = head / 1.58, shoulder = k.pivots[k.index.get('armL')];
  const P = [
    at(k, 'head', [0, 0.22 * s, 0]), at(k, 'head', [0, 0.1 * s, -0.1 * s]), at(k, 'head', [0, 0.08 * s, 0.11 * s]),
    at(k, 'head', [0.08 * s, 0.1 * s, 0]), at(k, 'head', [-0.08 * s, 0.1 * s, 0]),
    at(k, 'chest', [0, 0.1 * s, 0.13 * s]), at(k, 'chest', [0, 0.1 * s, -0.13 * s]), at(k, 'spine', [0, 0, 0.12 * s]), at(k, 'spine', [0, 0, -0.12 * s]),
    at(k, 'hips', [0, -0.05 * s, -0.14 * s]), at(k, 'hips', [0, -0.05 * s, 0.12 * s]),
    // (The front and back of the rib cage, under the shoulders whatever height a figure's chest bends at.)
    ...[1, 0, -1].flatMap((m) => [0.15, -0.15].map((z) => k.point('chest', [m * 0.1 * s, shoulder[1] - 0.09 * s, shoulder[2] + z * s]))),
  ];
  for (const S of ['L', 'R']) {
    const m = S === 'L' ? 1 : -1;
    const foot = k.pivots[k.index.get(`foot${S}`)], toes = k.pivots[k.index.get(`toes${S}`)];
    P.push(
      at(k, `arm${S}`, [m * 0.04 * s, 0.05 * s, 0]), at(k, `arm${S}`, [m * 0.07 * s, -0.02 * s, 0]), at(k, `arm${S}`, [m * 0.03 * s, -0.03 * s, 0.075 * s]), at(k, `arm${S}`, [m * 0.03 * s, -0.03 * s, -0.075 * s]),
      ...(arms ? [at(k, `fore${S}`, [0, 0, -0.04 * s]), at(k, `hand${S}`), at(k, `middle3${S}`)] : []), at(k, `shin${S}`, [0, 0, 0.06 * s]), at(k, `thigh${S}`, [m * 0.06 * s, -0.1 * s, 0]),
      k.point(`foot${S}`, [foot[0], 0, foot[2] - 0.05]), k.point(`toes${S}`, [toes[0], 0, toes[2] + 0.045]),
    );
  }
  return P;
}
/** How high the lowest of those points is. */
export const lowest = (k, arms = true) => Math.min(...bodyPoints(k, arms).map((p) => p[1]));
/**
 * Lays him on the floor by whatever of him is lowest (not only the feet), with bone `center` kept over the
 * spot he dances on. `arms` false: not by his arms, which are put where they go after. */
function groundBody(k, center = 'chest', arms = true) {
  k.compute();
  const c = at(k, center);
  k.move('root', -c[0], -lowest(k, arms), -c[2]);
  k.compute();
}
export const DANCE_DATA = {
  // Disco, the full strut under the mirror ball, in four parts: the famous point (the right hand thrown up high to the
  // sky and slung down across to the floor, the left on the hip, the hip cocked); rolling the forearms round each other
  // while stepping side to side; the fingers jabbed up overhead one hand after the other, the knees popping in; and a
  // spin on one foot that ends back pointing at the sky.
  disco: {
    period: 6, hands: 'point',
    move(k, b) {
      // Where the right arm points: up high and out to his right, and down across him to the floor by his left foot.
      const UP = [0.5, 0.9, 0.25], DOWN = [-0.45, -0.8, 0.45], HIP = [[0.35, -0.2, 0.55], [-1.6, -0.6, 0]];
      const lean = (k, side, knee = 0.5) => {
        // The weight on the left leg, the right knee popped in and the hip slung out over the left.
        k.move('hips', 0.07 * side, 0, 0);
        k.turn('hips', 0, 0.12 * side, -0.16 * side);
        k.turn('spine', 0, 0, 0.12 * side); k.turn('chest', -0.06, 0, 0.08 * side);
        leg(k, 'L', { c: 0.05, knee: 0.12, out: 0.12 });
        leg(k, 'R', { c: 0.2, knee, out: 0.1, yaw: 0.35, toe: 0.25 });
      };
      routine(k, b, [
        [2, (k, f) => {
          // Up, down, up, down, up: the arm thrown, the chin after it.
          const d = 0.5 - 0.5 * Math.cos(f * TAU * 2);
          arms(k, HIP);
          aim(k, 'R', lerp(UP, DOWN, d), 0.05);
          lean(k, 1, 0.45 + 0.25 * d);
          k.turn('head', -0.35 + 0.75 * d, -0.35 + 0.6 * d, 0);
        }],
        [1.5, (k, f) => {
          // Rolling the forearms round each other in front of the chest, stepping out to his left and back, then to his right.
          const roll = f * TAU * 4, side = Math.sin(f * TAU * 2);
          arms(k, [[-1.0 + 0.22 * Math.sin(roll), -0.6, 0.3], [-1.55, -0.5, 0]], [[-1.0 - 0.22 * Math.sin(roll), 0.6, -0.3], [-1.55, 0.5, 0]]);
          k.turn('armL', 0, 0, 0.2 * Math.cos(roll)); k.turn('armR', 0, 0, 0.2 * Math.cos(roll));
          k.move('hips', 0.1 * side, 0, 0);
          k.turn('hips', 0, 0.15 * side, -0.12 * side); k.turn('chest', 0, -0.12 * side, 0.08 * side);
          leg(k, 'L', { c: 0.08, knee: 0.3 + 0.15 * pos(-side), out: 0.3 * pos(side) + 0.05 });
          leg(k, 'R', { c: 0.08, knee: 0.3 + 0.15 * pos(side), out: 0.3 * pos(-side) + 0.05 });
          k.turn('head', 0.08 * mag(Math.sin(roll)), 0.25 * side, 0);
        }],
        [1.5, (k, f) => {
          // The fingers jabbed up to the ceiling, left, right, left, right, the knee on that side popping in.
          const v = f * 4, i = Math.floor(Math.min(3.999, v)), up = ease((v - i) / 0.3) * (1 - ease((v - i - 0.7) / 0.3)), S = i % 2 ? 'R' : 'L';
          for (const T of ['L', 'R']) { const f = T === S ? up : 0; aim(k, T, lerp([0.55, -0.35, 0.75], [0.15, 1, 0.12], f), 1.9 * (1 - f) + 0.05); }
          const side = S === 'L' ? 1 : -1;
          k.move('hips', -0.05 * side * up, 0, 0);
          k.turn('hips', 0, 0, 0.12 * side * up); k.turn('chest', -0.05, 0.1 * side * up, -0.08 * side * up);
          for (const T of ['L', 'R']) leg(k, T, { c: 0.1, knee: 0.25 + (T === S ? 0.35 * up : 0), out: 0.12, yaw: T === S ? 0.4 * up : 0 });
          k.turn('head', -0.25 * up, 0.3 * side * up, 0);
        }],
        [1, (k, f) => {
          // The spin: round once on the left foot, the right knee tucked up, arms flung out and back into the point.
          const turn = ease(Math.min(1, f / 0.8));
          k.turn('root', 0, (TAU * turn) % TAU, 0);
          const open = hump(Math.min(1, f / 0.8));
          arms(k, [lerp(HIP[0], [-0.2, 0, 1.5], open), lerp(HIP[1], [-0.3, 0, 0], open)]);
          aim(k, 'R', lerp(UP, [1, 0.1, 0.1], open), 0.05 + 0.25 * open);
          leg(k, 'L', { c: 0.05, knee: 0.12, out: 0.05 });
          leg(k, 'R', { c: 0.2 + 0.5 * open, knee: 0.5 + 0.9 * open, out: 0.1, yaw: 0.35 * (1 - open), toe: 0.25 + 0.3 * open });
          k.turn('hips', 0, 0, -0.16 * (1 - open)); k.move('hips', 0.07 * (1 - open), 0, 0);
          k.turn('head', -0.35 * (1 - open), -0.35 * (1 - open), 0);
        }],
      ], 0.03);
    },
  },
  // The twist: down low on bent knees, the hips wrung one way and the shoulders the other, the hands out front and swinging.
  twist: {
    period: 1, hands: 'open',
    move(k, b) {
      const s = Math.sin(b), dip = 0.5 + 0.12 * Math.sin(b * 2);
      leg(k, 'L', { c: 0.25, knee: dip + 0.1, out: 0.12 });
      leg(k, 'R', { c: 0.25, knee: dip + 0.1, out: 0.12 });
      k.turn('hips', 0.1, 0.55 * s, 0);
      k.turn('spine', 0.05, -0.2 * s, 0);
      k.turn('chest', 0.05, -0.35 * s, 0);
      k.turn('head', -0.1, -0.2 * s, 0);
      arms(k, [[-0.8, 0.1, 0.4], [-1.3, -0.5, 0]], [[-0.8, -0.1, -0.4], [-1.3, 0.5, 0]]);
      k.turn('armL', 0, -0.3 * s, 0); k.turn('armR', 0, -0.3 * s, 0);
    },
  },
  // The robot: stiff, and in jerks from one square pose to the next, the head turning in quarter steps, the knees locked.
  robot: {
    period: 4, hands: 'open',
    move(k, b) {
      const POSES = [
        { L: [[0, 0, 1.45], [-1.57, 0, 0]], R: [[0, 0, -0.1], [0, 0, 0]], head: 0.6 },
        { L: [[-1.57, 0, 0.1], [0, 0, 0]], R: [[-1.57, 0, -0.1], [-1.57, 0, 0]], head: 0 },
        { L: [[0, 0, 0.1], [0, 0, 0]], R: [[0, 0, -1.45], [-1.57, 0, 0]], head: -0.6 },
        { L: [[-1.57, 0, 0.1], [-1.57, 0, 0]], R: [[-1.57, 0, -0.1], [0, 0, 0]], head: 0 },
      ];
      const u = (b / TAU) * 4, i = Math.floor(u) % 4, f = ease((u - Math.floor(u)) / 0.12), A = POSES[i], B = POSES[(i + 1) % 4];
      const mix = (p, q) => p.map((v, j) => v + (q[j] - v) * f);
      // Each half-turn the pose snaps on, not slides.
      for (const S of ['L', 'R']) {
        const a = mix(A[S][0], B[S][0]), fo = mix(A[S][1], B[S][1]);
        for (let j = 0; j < 3; j++) { k.bone(`arm${S}`).rot[j] = a[j]; k.bone(`fore${S}`).rot[j] = fo[j]; }
      }
      k.turn('head', 0, A.head + (B.head - A.head) * f, 0);
      k.turn('chest', 0, 0.12 * (A.head + (B.head - A.head) * f), 0);
      leg(k, 'L', { c: 0, knee: 0.04 }); leg(k, 'R', { c: 0, knee: 0.04 });
      // A step in place on the beat, the leg locked straight.
      const step = Math.floor(u * 2) % 2 ? 1 : 0;
      const phase = (u * 2) % 1;
      leg(k, step ? 'L' : 'R', { c: -0.35 * ease(phase / 0.24) * ease((1 - phase) / 0.24), knee: 0.04 });
    },
  },
  // The moonwalk: the feet glide back flat while the heels lift to carry each across in turn, the body easy and leaning back a little, one hand to the hat.
  moonwalk: {
    period: 1.6, hands: 'relaxed',
    move(k, b) {
      for (const [S, off] of [['L', 0], ['R', Math.PI]]) {
        // Half of it gliding back on the flat foot; half with the heel up, the toes dragging forward.
        const { swing, lift } = stepLeg((b + off) / TAU, 0.5);
        leg(k, S, { c: -0.25 * swing, knee: 0.12 + 0.28 * lift, toe: 0.55 * lift });
      }
      k.turn('spine', -0.06, 0, 0); k.turn('chest', -0.04, 0, 0);
      k.turn('hips', 0, 0.06 * Math.sin(b), 0);
      arms(k, [[0.12, 0, 0.2], [-0.3, 0, 0]], [[-0.7, 0.3, -0.25], [-2.1, 0.5, 0]]);
      k.turn('head', 0, 0.05 * Math.sin(b), 0);
    },
  },
  // A step-touch: a step out to one side and the other foot brought to it, then back, the hips swinging with it, the arms loose and bent, swinging the way he steps.
  sidestep: {
    period: 2, hands: 'relaxed',
    move(k, b) {
      const s = Math.sin(b), out = pos(s), back = pos(-s);
      // Stepping to his left on one half, to his right on the other: the leading foot out, the other brought up beside it.
      leg(k, 'L', { c: 0.05, knee: 0.3 + 0.12 * back, out: 0.28 * out });
      leg(k, 'R', { c: 0.05, knee: 0.3 + 0.12 * out, out: 0.28 * back });
      k.move('hips', 0.1 * s, 0, 0);
      k.turn('hips', 0, 0.12 * s, -0.1 * s);
      k.turn('spine', 0, -0.08 * s, 0.1 * s); k.turn('chest', 0, -0.1 * s, 0.06 * s);
      k.turn('head', 0, 0.12 * s, 0);
      arms(k, [[-0.35 + 0.2 * s, 0.15, 0.3], [-1.3 + 0.2 * s, -0.3, 0]], [[-0.35 - 0.2 * s, -0.15, -0.3], [-1.3 - 0.2 * s, 0.3, 0]]);
    },
  },
  // The bounce: down on the beat and up off it on loose knees, the shoulders rolling, the fists pumping, the head nodding.
  bounce: {
    period: 1, hands: 'fist',
    move(k, b) {
      const s = Math.sin(b), d = 0.5 + 0.5 * Math.cos(b * 2);
      leg(k, 'L', { c: 0.15, knee: 0.25 + 0.4 * d, out: 0.12 }); leg(k, 'R', { c: 0.15, knee: 0.25 + 0.4 * d, out: 0.12 });
      k.turn('hips', 0, 0.1 * s, 0.05 * s);
      k.turn('spine', 0.08 + 0.06 * d, -0.06 * s, 0); k.turn('chest', 0.05, -0.12 * s, 0);
      k.turn('head', 0.1 * d - 0.05, 0.1 * s, 0);
      arms(k, [[-0.5 - 0.35 * pos(s), 0, 0.3], [-1.4, -0.4, 0]], [[-0.5 - 0.35 * pos(-s), 0, -0.3], [-1.4, 0.4, 0]]);
    },
  },
  // The sprinkler: one hand behind the head, the other arm held straight out and ticked round from his side to the front in
  // jerks, then swept back in one go, bobbing on every tick.
  sprinkler: {
    period: 2, hands: 'blade',
    move(k, b) {
      const u = round(b), TICKS = 6, out = 0.75;
      // Ticking round (in steps, each snapped on) until `out` of the loop, then swept straight back.
      let sweep, tick = 0;
      if (u < out) { const v = (u / out) * TICKS, i = Math.floor(v); sweep = (i + ease((v - i) / 0.25)) / TICKS; tick = hump((v - i) / 0.7); } else sweep = 1 - ease((u - out) / (1 - out));
      arms(k, [[-0.4, -0.3, 2.1], [-2.3, 0.3, 0]], [[-0.15 - 1.35 * sweep, -0.2 * sweep, -1.45 + 1.2 * sweep], [-0.05, 0, 0]]);
      const bob = 0.12 * tick;
      leg(k, 'L', { c: 0.12, knee: 0.3 + bob, out: 0.08 }); leg(k, 'R', { c: 0.12, knee: 0.3 + bob, out: 0.08 });
      k.turn('hips', 0.05, -0.25 * sweep, 0);
      k.turn('chest', 0, -0.25 * sweep, 0);
      k.turn('head', 0.05, -0.35 * sweep, 0.05);
    },
  },
  // The Charleston: one foot kicked out in front and then tapped back behind, the knees loose and the heels swiveling
  // on the other, the arms swinging straight against the kick with the hands spread.
  charleston: {
    period: 1, hands: 'open',
    move(k, b) {
      const s = Math.sin(b), c2 = Math.cos(b * 2), fwd = pos(s), back = pos(-s);
      // His left foot goes forward on one half and behind on the other; his right bends and swivels under him.
      leg(k, 'L', { c: 0.85 * fwd - 0.35 * back, knee: 0.1 + 0.9 * back + 0.05 * fwd, toe: 0.35 * back + 0.2 * fwd, yaw: -0.3 * c2 });
      leg(k, 'R', { c: 0.08, knee: 0.3 + 0.12 * (1 - c2) / 2, yaw: 0.3 * c2, out: 0.04 });
      k.turn('hips', 0.04, 0.1 * c2, 0);
      k.turn('spine', 0.06 - 0.05 * s, 0, 0); k.turn('chest', 0, 0.06 * s, 0);
      k.turn('head', -0.04 * s, -0.1 * s, 0);
      arms(k, [[0.9 * s - 0.2, 0, 0.35], [-0.15, 0, 0]], [[0.9 * s - 0.2, 0, -0.35], [-0.15, 0, 0]]);
    },
  },
  // The running man: one knee lifted high while the foot he stands on slides back, then the lifted foot comes down in front
  // and slides back in its turn, so he runs and stays where he is; the fists pump at his chest.
  'running-man': {
    period: 1, hands: 'fist',
    move(k, b) {
      for (const [S, off] of [['L', 0], ['R', 0.5]]) {
        // Up: from behind, the knee brought high, then the foot set down in front; and slid back under him to behind.
        const { swing, lift } = stepLeg(round(b, off) + 0.5, 0.5);
        leg(k, S, { c: -0.3 * swing + 0.85 * lift, knee: 0.25 + 1.25 * lift, toe: 0.15 * lift });
      }
      const s = Math.sin(b * 2);
      k.turn('spine', 0.08, 0, 0); k.turn('chest', 0.04, 0.06 * Math.sin(b), 0);
      k.turn('head', -0.04 + 0.05 * s, 0, 0);
      const pump = Math.sin(b);
      arms(k, [[-0.75 - 0.3 * pump, 0, 0.25], [-1.6, -0.3, 0]], [[-0.75 + 0.3 * pump, 0, -0.25], [-1.6, 0.3, 0]]);
    },
  },
  // Vogue: sharp poses struck on the beat, a hand framing the face, the arms making a box round the head, the hips
  // popped to one side and the chin turned to the other.
  vogue: {
    period: 4, hands: 'blade',
    move(k, b) {
      const POSES = [
        // The left forearm laid flat over the head, the right hand standing by the cheek.
        { L: [[-0.3, 0, 2.5], [-1.7, 0, 0]], R: [[-1.0, 0.3, -0.35], [-2.3, 0.6, 0]], hip: 1, head: -0.45 },
        // The same, the other way round.
        { L: [[-1.0, -0.3, 0.35], [-2.3, -0.6, 0]], R: [[-0.3, 0, -2.5], [-1.7, 0, 0]], hip: -1, head: 0.45 },
        // Both hands crossed before the face.
        { L: [[-1.3, -0.6, 0.2], [-1.9, -0.3, 0]], R: [[-1.3, 0.6, -0.2], [-1.9, 0.3, 0]], hip: 0, head: 0 },
        // One arm thrown straight up, the other hand on the hip.
        { L: [[-0.1, 0, 2.9], [-0.05, 0, 0]], R: [[0.35, 0.2, -0.55], [-1.6, 0.6, 0]], hip: -1, head: 0.3 },
      ];
      const [i, j, f] = snap(b, POSES.length), A = POSES[i], B = POSES[j];
      armsBetween(k, A, B, f);
      const hip = A.hip + (B.hip - A.hip) * f, head = A.head + (B.head - A.head) * f;
      k.move('hips', 0.06 * hip, 0, 0);
      k.turn('hips', 0, 0, -0.14 * hip);
      k.turn('spine', 0, 0, 0.1 * hip); k.turn('chest', -0.04, 0, 0.06 * hip);
      k.turn('head', -0.08, head, 0);
      leg(k, 'L', { c: 0.05, knee: 0.12 + 0.25 * pos(-hip), out: 0.06, yaw: 0.15 });
      leg(k, 'R', { c: 0.05, knee: 0.12 + 0.25 * pos(hip), out: 0.06, yaw: 0.15 });
    },
  },
  // The swim: the arms reaching over in turn in a crawl stroke, the body rolling with each, sinking down and up on the knees.
  swim: {
    period: 2, hands: 'blade',
    move(k, b) {
      for (const [S, off, m] of [['L', 0, 1], ['R', Math.PI, -1]]) {
        const a = b + off, reach = 0.5 - 0.5 * Math.cos(a);
        // Forward and up over the head, then pulled down and back through to the hip.
        k.bone(`arm${S}`).rot.splice(0, 3, -0.2 - 2.3 * reach + 0.3 * Math.sin(a), 0, m * (0.35 + 0.2 * reach));
        k.bone(`fore${S}`).rot.splice(0, 3, -0.3 - 0.6 * pos(Math.sin(a)), m * -0.3, 0);
      }
      const s = Math.sin(b), sink = 0.5 - 0.5 * Math.cos(b * 2);
      leg(k, 'L', { c: 0.2, knee: 0.3 + 0.35 * sink, out: 0.1 }); leg(k, 'R', { c: 0.2, knee: 0.3 + 0.35 * sink, out: 0.1 });
      k.turn('hips', 0.05, 0.1 * s, 0.06 * s);
      k.turn('spine', 0.12, -0.12 * s, 0); k.turn('chest', 0.05, -0.18 * s, -0.08 * s);
      k.turn('head', -0.1, 0.3 * s, 0);
    },
  },
  // Headbanging: the head and chest thrown down and up hard twice a loop, feet wide and knees bent, playing air guitar
  // (the left hand up the neck, the right strumming at the hip).
  headbang: {
    period: 1, hands: 'loose',
    move(k, b) {
      const d = Math.pow(0.5 - 0.5 * Math.cos(b * 2), 1.5), strum = Math.sin(b * 4);
      leg(k, 'L', { c: 0.15, knee: 0.35 + 0.15 * d, out: 0.2 }); leg(k, 'R', { c: 0.15, knee: 0.35 + 0.15 * d, out: 0.2 });
      k.turn('hips', 0.1, 0.15, 0);
      k.turn('spine', 0.1 + 0.15 * d, 0, 0); k.turn('chest', 0.05 + 0.2 * d, -0.1, 0);
      k.turn('neck', 0.15 + 0.4 * d, 0, 0); k.turn('head', -0.15 + 0.35 * d, 0, 0);
      arms(k, [[-0.9, -0.4, 0.55], [-1.0, -0.3, 0]], [[-0.25 - 0.15 * strum, 0.3, -0.35], [-1.5, 0.6, 0]]);
      k.turn('handR', 0.35 * strum, 0, 0);
    },
  },
  // Salsa, the basic step: forward on his left and rock back, together, a beat held; back on his right and rock forward,
  // together, a beat held; the hips rolling over whichever foot has his weight, the arms up and bent as if holding a partner.
  salsa: {
    period: 2, hands: 'relaxed',
    move(k, b) {
      // Eight counts; each step in two of them (step and rock) and the feet together for the next two.
      const n = round(b) * 8, fwd = hump(Math.min(1, n / 3)), back = hump(Math.max(0, Math.min(1, (n - 4) / 3)));
      const weight = Math.sin(b * 2 - 0.4);
      leg(k, 'L', { c: 0.05 + 0.35 * fwd + 0.08 * back, knee: 0.22 + 0.15 * pos(-weight), out: 0.04 });
      leg(k, 'R', { c: 0.05 - 0.08 * fwd - 0.35 * back, knee: 0.22 + 0.15 * pos(weight), out: 0.04 });
      k.move('hips', 0.05 * weight, 0, 0.04 * (fwd - back));
      k.turn('hips', 0, 0.12 * weight, -0.14 * weight);
      k.turn('spine', 0, -0.06 * weight, 0.1 * weight); k.turn('chest', -0.03, -0.06 * weight, 0.06 * weight);
      k.turn('head', 0, 0.08 * weight, 0);
      arms(k, [[-0.35, 0.2, 0.55], [-1.6 + 0.1 * weight, -0.4, 0]], [[-0.35, -0.2, -0.55], [-1.6 - 0.1 * weight, 0.4, 0]]);
    },
  },
  // The cabbage patch: fists together in front of the chest, stirring round and round, the shoulders and hips rolling round
  // after them on bent knees.
  'cabbage-patch': {
    period: 1, hands: 'fist',
    move(k, b) {
      const s = Math.sin(b), c = Math.cos(b);
      leg(k, 'L', { c: 0.2, knee: 0.45 + 0.08 * c, out: 0.1 }); leg(k, 'R', { c: 0.2, knee: 0.45 - 0.08 * c, out: 0.1 });
      k.move('hips', 0.04 * c, 0, 0.03 * s);
      k.turn('hips', 0.08, 0.12 * s, -0.08 * c);
      k.turn('spine', 0.1 + 0.06 * s, 0.1 * c, 0.08 * c); k.turn('chest', 0.03 * s, 0.15 * c, 0.06 * c);
      k.turn('head', -0.08 - 0.04 * s, -0.1 * c, 0);
      arms(k, [[-1.0 - 0.3 * s, -0.5 + 0.3 * c, 0.25], [-1.3, -0.6, 0]], [[-1.0 - 0.3 * s, 0.5 + 0.3 * c, -0.25], [-1.3, 0.6, 0]]);
    },
  },
  // The shimmy: the shoulders shaken fast, one forward and the other back, the arms out low with the hands open,
  // leaning back a little and sinking slowly down and up.
  shimmy: {
    period: 2, hands: 'open',
    move(k, b) {
      const shake = Math.sin(b * 8), sink = 0.5 - 0.5 * Math.cos(b);
      leg(k, 'L', { c: 0.12, knee: 0.2 + 0.55 * sink, out: 0.14 }); leg(k, 'R', { c: 0.12, knee: 0.2 + 0.55 * sink, out: 0.14 });
      k.turn('spine', -0.04 + 0.1 * sink, 0.06 * shake, 0); k.turn('chest', -0.06, 0.2 * shake, 0);
      k.turn('clavicleL', 0, 0.08 * shake, 0); k.turn('clavicleR', 0, 0.08 * shake, 0);
      k.turn('head', 0.05, -0.12 * shake, 0.04 * Math.sin(b));
      arms(k, [[-0.25, 0.1, 0.75], [-0.6, -0.2, 0]]);
    },
  },
  // The headspin: upside down on the crown of his head, the legs straight up in a wide V, spun round twice a loop, the
  // arms out for balance.
  headspin: {
    period: 1, hands: 'open', ground: 'body', center: 'head',
    move(k, b) {
      k.turn('root', Math.PI, b * 2, 0);
      k.turn('hips', 0.08 * Math.sin(b * 2), 0, 0.05 * Math.cos(b * 2));
      leg(k, 'L', { c: 0, knee: 0.04, out: 0.45, toe: 0.6 }); leg(k, 'R', { c: 0, knee: 0.04, out: 0.45, toe: 0.6 });
      k.turn('head', 0.2, 0, 0); k.turn('neck', 0.1, 0, 0);
      arms(k, [[-0.3, 0, 1.2], [-0.3, 0, 0]]);
    },
  },
  // The Cossack (the prisiadka): squatting right down on his heels, kicking one leg out straight in front and then the
  // other, the arms folded across his chest, upright as a soldier.
  cossack: {
    period: 1, hands: 'fist',
    move(k, b) {
      for (const [S, off] of [['L', 0], ['R', 0.5]]) {
        const out = hump(Math.min(1, round(b, -off) / 0.5));
        leg(k, S, { c: 1.55 - 0.25 * out, knee: 2.4 - 2.35 * out, out: 0.25 - 0.1 * out, toe: -0.3 * out });
      }
      k.turn('hips', -0.35, 0, 0); k.turn('spine', -0.05, 0, 0); k.turn('chest', -0.1, 0, 0);
      k.turn('head', 0.05, 0.15 * Math.sin(b), 0);
      arms(k, [[-1.4, -0.4, 0.2], [-2.2, -1.1, 0]]);
    },
  },
  // The can-can: high kicks, left and right, the foot flung up to the height of the head, a knee lifted in between, one
  // hand flinging out the skirt and the other on the hip.
  'can-can': {
    period: 1.6, hands: 'loose',
    move(k, b) {
      // Each foot: the knee up, then the kick.
      for (const [S, off] of [['L', 0], ['R', 0.5]]) {
        const u = round(b, -off), knee = hump(Math.min(1, u / 0.25)), kick = hump(Math.max(0, Math.min(1, (u - 0.2) / 0.3)));
        leg(k, S, { c: 0.9 * knee + 1.9 * kick, knee: 1.5 * knee * (1 - kick) + 0.05, out: 0.05, toe: 0.5 * kick });
      }
      const s = Math.sin(b);
      k.turn('spine', -0.05, 0, 0); k.turn('chest', -0.08, 0.1 * s, 0);
      k.turn('head', -0.1, -0.25 * s, 0.1 * s);
      arms(k, [[-0.5 - 0.3 * s, 0, 1.0 + 0.2 * s], [-0.3, 0, 0]], [[0.35, 0.2, -0.55], [-1.6, 0.6, 0]]);
    },
  },
  // The chicken: hands tucked in the armpits flapping the elbows four times, then wiggling down and back up on bent
  // knees, the head pecking all the while.
  chicken: {
    period: 3, hands: 'loose',
    move(k, b) {
      const u = round(b), flapping = u < 0.5, flap = flapping ? hump((u * 8) % 1) : 0, wiggle = flapping ? 0 : hump((u - 0.5) / 0.5);
      arms(k, [[0.2, 0.3, 0.25 + 0.9 * flap], [-2.5, -0.4, 0]]);
      const w = Math.sin(b * 12) * ease(wiggle * 2);
      leg(k, 'L', { c: 0.35, knee: 0.3 + 1.2 * wiggle, out: 0.2, yaw: 0.25 }); leg(k, 'R', { c: 0.35, knee: 0.3 + 1.2 * wiggle, out: 0.2, yaw: 0.25 });
      k.turn('hips', 0.1 + 0.3 * wiggle, 0.25 * w, 0);
      k.turn('spine', 0.15 + 0.1 * wiggle, -0.1 * w, 0);
      const peck = pos(Math.sin(b * 8));
      k.turn('neck', 0.35 * peck, 0, 0); k.turn('head', -0.2 * peck, 0, 0);
    },
  },
  // An Irish jig: the arms held stiff and straight down the sides, the back upright, and the feet kicked up behind and
  // out in front in quick turns, never both off the floor.
  jig: {
    period: 1, hands: 'fist',
    move(k, b) {
      for (const [S, off] of [['L', 0], ['R', 0.5]]) {
        const u = round(b, -off), up = hump(u * 2) ** 2;
        // Up behind on the first beat, out in front on the next.
        const front = ease((u - 0.16) / 0.18);
        leg(k, S, { c: (0.75 * front - 0.15) * up, knee: 0.1 + (1.4 - 1.2 * front) * up, toe: 0.7 * up, out: 0.02 });
      }
      k.turn('spine', -0.04, 0, 0); k.turn('head', -0.05, 0, 0);
      arms(k, [[0, 0, 0.06], [0, 0, 0]]);
    },
  },
  ...BREAKING,
};

/** Whether, in `state`, he is dancing with his weight on his palms: they are where the dance has put them, and to be left there. */
export const onHands = (state, style = {}) => state.clip === 'dance' && DANCE_DATA[state.dance ?? style.dance]?.hands === 'flat';

export const DANCES = Object.freeze(Object.keys(DANCE_DATA));

/** Poses `name` at clip time `T` (seconds). */
export function dance(k, name, T, speed = 1, drift = 0) {
  const data = DANCE_DATA[name] ?? DANCE_DATA.bounce;
  const b = ((T * Math.max(0, speed) + drift) * TAU) / data.period % TAU + (T * Math.max(0, speed) + drift < 0 ? TAU : 0);
  data.move(k, b);
  if (data.ground === 'body') groundBody(k, data.center, data.arms);
  // (Danced on spots on the floor, his hands and feet are on them already.)
  else if (data.ground === 'spots') k.compute();
  else plant(k);
  data.after?.(k, b);
  // (Moving his arms rolls his shoulders, which he may be lying on: down again, and the hands put back.)
  if (data.arms === false) { groundBody(k, data.center, false); data.after(k, b); }
}
