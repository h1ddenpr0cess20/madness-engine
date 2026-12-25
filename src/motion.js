/**
 * What everything that moves is moved with: easing that comes out the same at any frame rate, springs that cannot
 * blow up, corners rounded off, turns blended the short way round, and legs that walk with their feet on the floor.
 *
 *     value = approach(value, target, 6, dt);      // the same after a second at 30, 60 or 144 frames of it
 *     spring(s, 175, 10.5, dt, target);            // s: { p, v }
 *     blendTurn(from, to, mix, out);               // two of a bone's `rot`s
 */

const TAU = Math.PI * 2;

/** 0 to 1 as `x` goes 0 to 1, starting and stopping gently. */
export const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** `Math.max(0, x)` with its corner rounded off, over `e` either side of it: nothing below, and `x` itself above. */
export const pos = (x, e = 0.12) => (x <= -e ? 0 : x >= e ? x : ((x + e) * (x + e)) / (4 * e));
/** `Math.abs(x)` with its corner rounded off over about `e`; still 0 at 0 and 1 at 1. */
export const mag = (x, e = 0.12) => (Math.sqrt(x * x + e * e) - e) / (Math.sqrt(1 + e * e) - e);
/** Up to 1 and back as `u` goes 0 to 1, as `Math.sin(Math.PI * u)` but leaving 0 and coming back to it gently. */
export const hump = (u) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 1.5);

/** A knock's shape as `u` goes 0 to 1: there almost at once, most of it at a third of the way, and gone gently. */
export const jolt = (u) => hump(u <= 0 ? 0 : u ** 0.65);

/**
 * `wave` (-1..1, as a sine gives) held at each of `n` steps either side of the middle and turned quickly from one to the
 * next, over `width` of a step: `Math.round(wave * n)`, but a turn of the head and not a jump. A robot's or a bird's look.
 */
export function stepped(wave, n, width = 0.3) {
  const x = wave * n + 0.5, i = Math.floor(x), f = x - i;
  return i - 1 + ease(0.5 + f / width) + (f > 1 - width / 2 ? ease((f - 1) / width + 0.5) : 0);
}

/** How much of the way to go in `dt` seconds, closing on something at `rate` a second. */
export const share = (rate, dt) => 1 - Math.exp(-rate * Math.max(0, dt));
/** `value` moved toward `target` at `rate` a second: as far in one long frame as in the short ones it would have been. */
export const approach = (value, target, rate, dt) => value + (target - value) * share(rate, dt);

/**
 * A damped spring `s` ({ p, v }) of stiffness `k` and damping `c`, pulled to `to` for `dt` seconds: worked out
 * exactly rather than a step at a time, so it swings the same at any frame rate and a long frame cannot throw it.
 */
export function spring(s, k, c, dt, to = 0) {
  if (!(dt > 0)) return s.p;
  const x = s.p - to, v = s.v, a = c / 2, d = k - a * a, fade = Math.exp(-a * dt);
  // How it goes round (under-damped), or its slow and fast parts (over-damped), as one pair of terms; alike at the change-over.
  const w = Math.sqrt(Math.abs(d));
  const C = d > 0 ? Math.cos(w * dt) : Math.cosh(w * dt);
  const S = w * dt < 1e-4 ? dt : (d > 0 ? Math.sin(w * dt) : Math.sinh(w * dt)) / w;
  s.p = to + fade * (x * C + (v + a * x) * S);
  s.v = fade * (v * C - (k * x + a * v) * S);
  return s.p;
}

// ———————————————————————————————————————————————— turns

/** A bone's turn (`rot`, made Rz·Ry·Rx) as a quaternion. */
function quatOf([x, y, z]) {
  const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2);
  return [cz * cy * sx - sz * sy * cx, cz * sy * cx + sz * cy * sx, sz * cy * cx - cz * sy * sx, cz * cy * cx + sz * sy * sx];
}
const nearest = (a, to) => a + TAU * Math.round((to - a) / TAU);
/** Quaternion x, y, z, w as a bone's turn, into `out`: of the ways it can be written, the one nearest the turn `by`. */
function turnOf(x, y, z, w, by, out) {
  const l = Math.hypot(x, y, z, w) || 1;
  x /= l; y /= l; z /= l; w /= l;
  const [bx, by1, bz] = by, ry = Math.asin(Math.max(-1, Math.min(1, 2 * (w * y - x * z))));
  const rx = Math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + y * y)), rz = Math.atan2(2 * (x * y + w * z), 1 - 2 * (y * y + z * z));
  // The same turn is written two ways, and either with whole turns added.
  const one = [nearest(rx, bx), nearest(ry, by1), nearest(rz, bz)], two = [nearest(rx + Math.PI, bx), nearest(Math.PI - ry, by1), nearest(rz + Math.PI, bz)];
  const far = (r) => Math.abs(r[0] - bx) + Math.abs(r[1] - by1) + Math.abs(r[2] - bz);
  const best = far(two) < far(one) ? two : one;
  out[0] = best[0]; out[1] = best[1]; out[2] = best[2];
  return out;
}

/**
 * Turns bone turn `rot` on, the shortest way, so that what it had pointing along `from` points along `to` (directions in
 * the bone's parent). `held(angle)` may let it go only some of the way.
 */
export function pointTurn(rot, from, to, held) {
  const u = Math.hypot(...from) || 1, v = Math.hypot(...to) || 1;
  const x = (from[1] * to[2] - from[2] * to[1]) / (u * v), y = (from[2] * to[0] - from[0] * to[2]) / (u * v), z = (from[0] * to[1] - from[1] * to[0]) / (u * v);
  const s = Math.hypot(x, y, z), c = (from[0] * to[0] + from[1] * to[1] + from[2] * to[2]) / (u * v);
  if (s < 1e-9) return rot;
  let angle = Math.atan2(s, c);
  if (held) angle = held(angle);
  const n = Math.sin(angle / 2) / s, ax = x * n, ay = y * n, az = z * n, aw = Math.cos(angle / 2), [bx, by, bz, bw] = quatOf(rot);
  return turnOf(aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz, rot, rot);
}

/**
 * The turn `mix` of the way from bone turn `a` to `b` ([x, y, z] each, as a bone's `rot`), into `out`: straight there at
 * one speed. Blending the three angles each on its own swings a limb out on a detour, and the long way round when one has
 * gone past half a turn. The angles come out as near `b`'s as they can be written, so what reads them reads no jump.
 */
export function blendTurn(a, b, mix, out = [0, 0, 0]) {
  if (mix <= 0 || mix >= 1) { const v = mix <= 0 ? a : b; out[0] = v[0]; out[1] = v[1]; out[2] = v[2]; return out; }
  const p = quatOf(a), q = quatOf(b);
  let dot = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3];
  const sign = dot < 0 ? -1 : 1;
  dot = Math.min(1, dot * sign);
  let s = 1 - mix, t = mix;
  if (dot < 0.9999) { const w = Math.acos(dot), n = Math.sin(w); s = Math.sin(s * w) / n; t = Math.sin(t * w) / n; }
  t *= sign;
  return turnOf(p[0] * s + q[0] * t, p[1] * s + q[1] * t, p[2] * s + q[2] * t, p[3] * s + q[3] * t, b, out);
}

/** The pose of `skeleton` set `mix` of the way on to what it is from `from`: nine numbers a bone, its turn, move and scale. */
export function blendPose(skeleton, from, mix) {
  skeleton.pose.forEach((p, b) => {
    const o = b * 9;
    blendTurn([from[o], from[o + 1], from[o + 2]], p.rot, mix, p.rot);
    for (let a = 0; a < 3; a++) {
      p.move[a] = from[o + 3 + a] + (p.move[a] - from[o + 3 + a]) * mix;
      p.scale[a] = from[o + 6 + a] + (p.scale[a] - from[o + 6 + a]) * mix;
    }
  });
}

// ———————————————————————————————————————————————— walking

/**
 * The value at `u` (0..1, going round) of the smooth curve through `keys` ([[u, value], ...], from 0, the first
 * coming round again at 1): it carries its speed through a key and turns back only where the keys do.
 */
export function around(keys, u) {
  const n = keys.length, at = (j) => { const i = ((j % n) + n) % n; return [keys[i][0] + Math.floor(j / n), keys[i][1]]; };
  u -= Math.floor(u);
  let i = 0;
  while (i < n - 1 && u >= keys[i + 1][0]) i++;
  const slope = (j) => {
    const [x0, y0] = at(j - 1), [x1, y1] = at(j), [x2, y2] = at(j + 1), h0 = x1 - x0, h1 = x2 - x1, d0 = (y1 - y0) / h0, d1 = (y2 - y1) / h1;
    return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  };
  const [x1, y1] = at(i), [x2, y2] = at(i + 1), h = x2 - x1, s = (u - x1) / h, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * y1 + (s3 - 2 * s2 + s) * h * slope(i) + (3 * s2 - 2 * s3) * y2 + (s3 - s2) * h * slope(i + 1);
}

/**
 * One leg of any gait, `turns` round its stride (whole turns; 0 is its foot touching down): `swing`, -1 set down in front
 * to 1 picked up behind, going back at one speed while it is on the ground, which is for `duty` of the stride; and `lift`,
 * 0 on the ground to 1 as it is brought forward, for the bend that clears it.
 */
export function stepLeg(turns, duty = 0.55) {
  const u = turns - Math.floor(turns);
  if (u < duty) return { swing: (2 * u) / duty - 1, lift: 0 };
  const q = (u - duty) / (1 - duty), q2 = q * q, q3 = q2 * q, m = (2 * (1 - duty)) / duty;
  return { swing: 1 - 2 * (3 * q2 - 2 * q3) + m * (2 * q3 - 3 * q2 + q), lift: q < 0.42 ? ease(q / 0.42) : ease((1 - q) / 0.58) };
}

/**
 * Keeps a gait in step as `speed` changes. A clip's place in its stride is its `time` times its `speed`, so on its own a
 * change of speed a minute in puts the legs somewhere else altogether. Give it each state as it is posed: it comes back
 * with `drift`, the strides (in seconds at speed 1) to add to `T * speed` to go on from where the last one was. While the
 * speed holds there is none, and the pose is the state's alone. `least` is the slowest the clips go, whatever they are told.
 */
export function pacer(least = 0.5) {
  let at = NaN, clip, gone = 0, held = 0, before = 0;
  const pace = (speed = 1) => Math.max(least, speed);
  return (state) => {
    const T = (state.time ?? 0) + (state.seed ?? 0), f = pace(state.speed), passed = T - at;
    const was = clip, left = held;
    if (state.clip !== clip || !(passed >= 0 && passed < 0.5)) { gone = T * f; clip = state.clip; } else gone += passed * f;
    at = T;
    const off = gone - T * f;
    held = Math.abs(off) < 1e-6 ? 0 : off;
    // (The clip he is leaving, in a crossfade, goes on as it was too.)
    const { from } = state;
    if (was !== clip) before = left;
    const tail = before && from && typeof from === 'object' && from.drift === undefined ? { from: { ...from, drift: before } } : null;
    return held || tail ? { ...state, drift: held, ...tail } : state;
  };
}

/** A leg's hip, knee and ankle at rest, read once off skeleton `k` (its own joints, so any build's legs fit). */
const measured = new WeakMap();
function legsOf(k) {
  let legs = measured.get(k);
  if (!legs) {
    const P = (n) => k.pivots[k.index.get(n)];
    legs = {};
    for (const S of ['L', 'R']) {
      const toes = k.index.has(`toes${S}`) ? P(`toes${S}`) : null;
      const hip = P(`thigh${S}`), knee = P(`shin${S}`), ankle = P(`foot${S}`), a = [knee[1] - hip[1], knee[2] - hip[2]], b = [ankle[1] - knee[1], ankle[2] - knee[2]];
      legs[S] = {
        x: hip[0], y: hip[1], z: hip[2] - ankle[2], ankle: ankle[1], ball: toes && toes[2] - ankle[2], la: Math.hypot(...a), lb: Math.hypot(...b),
        // Which way each half hangs at rest: 0 straight down, + forward.
        a: Math.atan2(a[1], -a[0]), b: Math.atan2(b[1], -b[0]),
      };
    }
    legs.hips = P('hips');
    legs.length = legs.L.la + legs.L.lb;
    measured.set(k, legs);
  }
  return legs;
}

/**
 * Walks (or runs) the legs of `k`, a skeleton with `hips`, `thighL`, `shinL`, `footL` and the right's: each foot is set
 * down ahead, stays where it is on the ground while the body goes over it (so it goes back at one steady speed, and
 * does not slide), rolls off its toes, and is brought forward again; the hips ride at a height the legs reach the
 * ground from. The legs' joints are worked out from where the feet are, not the other way about.
 *
 * `phase` is in radians, a stride of both legs being 2π: the left leg swings forward through 0 and is under him at π.
 * `gait`:
 *   ahead, behind   how far in front of the hip a foot is set down, and how far behind it is picked up, in leg lengths
 *   duty     the share of the stride each foot is on the ground (over a half walks, under a half runs)
 *   lift     how high the swinging foot is carried, in leg lengths; `early` how soon in the swing it is highest (0..1)
 *   pitch    the foot's tip (+ toes down) round the stride: keys for `around`, 0 being its touching down
 *   ride     how high the hips ride: 1 is with the legs at their full length
 *   bob      how far the hips rise and fall, in leg lengths (up over the planted foot walking, up in the air running)
 *   heel, ball   how far behind and ahead of the ankle the foot rolls on (the ball, on a foot with toes, is where they bend)
 *   yaw, lean    the turns already given to the hips, about y and x
 */
export function walkLegs(k, phase, gait) {
  const { ahead, behind, duty, lift, early = 0.5, pitch, ride, bob, heel, ball, yaw = 0, lean = 0 } = gait;
  const legs = legsOf(k), length = legs.length;
  const over = 0.5 + 0.5 * Math.cos(phase * 2), y = legs.L.ankle + length * (ride - bob + bob * (duty > 0.5 ? over : 1 - over));
  k.bone('hips').move[1] += y - legs.L.y;
  const out = {};
  for (const [S, off] of [['L', 0], ['R', 0.5]]) {
    const leg = legs[S];
    // Round the stride from touching down.
    let u = phase / TAU - 0.5 + off + (duty * ahead) / (ahead + behind);
    u -= Math.floor(u);
    const down = u < duty, s = ahead * length, far = (ahead + behind) * length, q = down ? 0 : (u - duty) / (1 - duty);
    let z, up = 0;
    if (down) z = s - (far * u) / duty;
    else {
      // From behind to in front, leaving the ground and meeting it at the ground's own speed.
      const m = (-far * (1 - duty)) / duty, q2 = q * q, q3 = q2 * q;
      z = s - far * (2 * q3 - 3 * q2 + 1) + m * (2 * q3 - 3 * q2 + q);
      up = lift * length * (q < early ? ease(q / early) : ease((1 - q) / (1 - early)));
    }
    // The foot tips about its heel or the ball of it, whichever is down.
    const tip = around(pitch, u), c = Math.cos(tip), n = Math.sin(tip), r = tip > 0 ? leg.ball ?? ball : -heel;
    const ankleY = leg.ankle * c + r * n + up, ankleZ = z + r - r * c + leg.ankle * n;
    // From where the hip joint is, the hips having turned.
    const dy = ankleY - y, dz = ankleZ - (-leg.x * Math.sin(yaw) + leg.z + (leg.y - legs.hips[1]) * Math.sin(lean));
    // (The knee closes on straight and does not slam into it.)
    const room = 0.999 - Math.hypot(dy, dz) / length, D = length * (0.999 - 0.5 * (room + Math.sqrt(room * room + 0.0002)));
    const A = Math.acos(Math.max(-1, Math.min(1, (leg.la ** 2 + D * D - leg.lb ** 2) / (2 * leg.la * D))));
    const K = Math.acos(Math.max(-1, Math.min(1, (leg.la ** 2 + leg.lb ** 2 - D * D) / (2 * leg.la * leg.lb))));
    const thigh = Math.atan2(dz, -dy) + A, shin = thigh - (Math.PI - K), t = leg.a - thigh, all = leg.b - shin;
    k.turn(`thigh${S}`, t - lean, -yaw, 0);
    k.turn(`shin${S}`, all - t, 0, 0);
    k.turn(`foot${S}`, tip - all, 0, 0);
    out[S] = { u, down, tip, swing: q, thigh: t };
  }
  return out;
}

/** A foot's tip round a walk's stride: down on the heel, flat, rolled up onto the toes, and the toes lifted to swing through. */
export const WALK_PITCH = [[0, -0.24], [0.1, 0], [0.34, 0], [0.5, 0.23], [0.61, 0.64], [0.7, 0.5], [0.82, 0], [0.93, -0.2]];
/** Round a run's: down nearly flat, off the toes, and the foot trailed behind the knee. */
export const RUN_PITCH = [[0, -0.05], [0.06, 0], [0.16, 0], [0.37, 0.5], [0.52, 0.8], [0.78, 0.1], [0.93, -0.08]];
