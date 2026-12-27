/** A blow, from the wind-up to what becomes of the one it lands on: both of them put where they are `beat` beats into the film. */
import { add, BLOWS, clamp, HIPS, mix, smooth, strike, sub, TAU } from './cast.js';
import { reach } from './limbs.js';
import { BEAT } from './score.js';

export const SHOULDER = [0, 0.42, 0.04];
export const spun = (p, y) => [p[0] * Math.cos(y) + p[2] * Math.sin(y), p[1], -p[0] * Math.sin(y) + p[2] * Math.cos(y)];
/** How long everything stops dead when it lands, in seconds. */
export const STOP = 0.075;

/** His face: `hard` he scowls, `yell` his mouth is open. */
export function face(k, hard, yell = 0) { for (const [S, m] of [['L', 1], ['R', -1]]) { k.move(`brow${S}`, -0.003 * hard * m, -0.0045 * hard, 0); k.turn(`brow${S}`, 0, 0, m * 0.16 * hard); k.turn(`lidUp${S}`, 0.16 * hard, 0, 0); } k.turn('jaw', 0.36 * yell, 0, 0); }

/** How far through its move a blow is, `u` seconds from landing. */
export function through(contact, u, wind, over = 0.5, top = 0) {
  // A heel that comes down has to go up first.
  if (top && u < 0) { const s = clamp(1 + u / wind); return s < 0.72 ? top * smooth(0, 0.72, s) : mix(top, contact, ((s - 0.72) / 0.28) ** 1.5); }
  if (u < 0) { const s = clamp(1 + u / wind); return contact * (s < 0.62 ? 0.58 * smooth(0, 0.62, s) : 0.58 + 0.42 * ((s - 0.62) / 0.38) ** 1.7); }
  return u < STOP ? contact : mix(contact, Math.min(0.95, contact + 0.5), smooth(0, 1, (u - STOP) / over));
}

/** What becomes of whoever is struck, `u` seconds after: how he is moved (back, up), turned and posed. */
export const BECOMES = {
  jolt: (v, f) => ({ back: 0.3 * f * (1 - Math.exp(-v / 0.12)), pose: { clip: 'hit', t: 0.08 + v / 0.8 } }),
  twirl: (v, f) => ({ back: 0.7 * f * (1 - Math.exp(-v / 0.25)), yaw: TAU * smooth(0, 0.62, v), pose: { clip: 'hit', t: 0.1 + v / 0.9 } }),
  stagger: (v, f) => ({ back: 0.75 * f * (1 - Math.exp(-v / 0.2)), pose: { clip: 'hit', t: 0.08 + v / 0.95 } }),
  spin: (v, f) => ({ back: 0.5 * f * (1 - Math.exp(-v / 0.2)), yaw: 2.6 * f * (1 - Math.exp(-v / 0.24)), roll: 0.35 * Math.exp(-v / 0.4) * smooth(0, 0.08, v), pose: { clip: 'hit', t: 0.08 + v / 1.4 } }),
  fold: (v, f) => ({ back: 0.9 * f * (1 - Math.exp(-v / 0.25)), up: Math.max(-0.12, 1.5 * v - 4.6 * v * v), pose: { clip: 'fly', flight: 'tumble', t: 0.1 }, mix: 0.85 }),
  rise: (v, f) => ({ back: 0.8 * f * v, up: 3.4 * f * v - 4.9 * v * v, pitch: 1.9 * v, pose: { clip: 'fly', flight: 'tumble', t: 0.16 + 0.9 * v } }),
  fly: (v, f) => ({ back: 6.5 * f * v, up: 1.7 * v - 3.2 * v * v, pitch: 0.9 * smooth(0, 0.4, v), pose: { clip: 'fly', flight: 'tumble', t: 0.12 + 0.7 * v } }),
  trip: (v) => ({ back: -0.25 * v, up: Math.max(-0.78, 0.7 * v - 4.4 * v * v), roll: 1.5 * smooth(0, 0.4, v), pose: { clip: 'fly', flight: 'tumble', t: 0.2 + 0.8 * v } }),
  gone: (v) => ({ back: 4 * v, up: 0.9 * v, pitch: 1.6 * v, yaw: 1.2 * v, pose: { clip: 'fly', flight: 'tumble', t: 0.14 + v }, mix: 0.8 }),
  slowly: (v) => ({ pitch: 0.16 * v, yaw: 0.35 * v, pose: { clip: 'hit', t: 0.1 + 0.12 * v } }),
  drop: (v) => ({ back: 0.15 * v, pitch: -0.25 * smooth(0, 0.15, v), pose: { clip: 'ko', t: 0.12 + Math.min(0.24, v * 0.7) } }),
};

export function createFight(cast) {
  const { A, S, meet, GUARD } = cast;
  /** Where hit `h` lands, and where its two stand (their hips) as it does: he who strikes over `at`, facing `yaw`. */
  function placed(h, { at = [0, 0, 0], yaw = 0, aloft = false } = {}) {
    const W = cast[h.by], m = meet(W, h.move, h.on, { aloft }), arm = /fist|palm/.test(m.using), rel = sub(m.touch, m.off), gap = m.off.slice();
    if (!aloft) gap[1] = 0;
    // An arm is raised or lowered to where the other's head is, and is so much the shorter.
    if (arm && !aloft) { const l = Math.hypot(...sub(m.touch, SHOULDER)), dy = rel[1] - SHOULDER[1]; gap[2] = SHOULDER[2] + Math.sqrt(Math.max(0.09, l * l * 0.96 - dy * dy - (m.touch[0] - SHOULDER[0]) ** 2)) - rel[2]; }
    const hips = add(at, [0, HIPS, 0]), other = add(hips, spun(gap, yaw));
    // Any other blow that would land low is leapt into.
    const leap = arm || aloft ? 0 : Math.max(0, rel[1] - m.touch[1]);
    return { hips, other, leap, spot: add(other, spun(rel, yaw)), m, arm: arm && !aloft, path: m.path.map((p, i, all) => add(hips, spun(add(p, sub(rel, sub(m.touch, gap)), i / (all.length - 1)), yaw))) };
  }

  /** Plays hit `h`. `before(u)` is what the one struck is doing until then; `back` how far off he who strikes comes from. */
  function blow(h, beat, { at, yaw = 0, aloft = false, wind = 0.3, back = 0.32, before = null, over = 0.5, slow = 1, from = null, early = 0.1, how = h.how, hold = false } = {}) {
    const W = cast[h.by], V = h.by === 'A' ? S : A, u = ((beat - h.beat) * BEAT) * slow, [contact] = BLOWS[h.move], p = placed(h, { at, yaw, aloft }), time = beat * BEAT, v = Math.max(0, u - STOP);
    const step = u < 0 ? (from ? smooth(-from, -0.06, u) : smooth(-wind, -0.02, u)) : 1, on = p.arm ? smooth(-early, -0.01, u) * (hold ? 1 : 1 - smooth(0.12, 0.34, u)) : 0;
    W.set(add(p.hips, spun([0, p.leap * smooth(-0.26, 0, u) * (1 - smooth(STOP, STOP + 0.36, u)), -back * (1 - step)], yaw)), [yaw], { ...strike(h.move, through(contact, u, wind, over, h.move === 'axe-kick' ? 0.375 : 0), time, aloft), tag: `${h.move}${on.toFixed(3)}${u.toFixed(3)}`, after: (k) => {
      face(k, 1, 0.9 * smooth(-0.15, 0, u) * (1 - smooth(0.1, 0.4, u)));
      if (on < 0.01) return;
      // The fist goes to him, not to where a fist goes.
      const S1 = p.m.using.at(-1), sign = S1 === 'L' ? 1 : -1, hand = k.pivots[k.index.get(`hand${S1}`)]; k.compute();
      const now = k.point(`hand${S1}`, hand), aim = W.inside(p.spot), elbow = k.point(`fore${S1}`, k.pivots[k.index.get(`fore${S1}`)]), way = sub(now, elbow), l = Math.hypot(...way), stop = add(aim, way.map((q) => q / l), -0.1);
      reach(k, 'arm', S1, mix(now, stop, on), h.move === 'hook' ? [sign, 0.3, 0] : h.move === 'uppercut' ? [sign * 0.3, -1, -0.3] : [sign * 0.8, -0.8, 0]);
    } });
    const idle = before?.(u) ?? { ...GUARD, time, gust: 0.3 }, { offset = [0, 0, 0], ...stance } = idle;
    if (u < 0 || h.air) { V.set(add(p.other, spun(offset, yaw)), [yaw + Math.PI], stance); return { ...p, u, v }; }
    const r = BECOMES[how](v * slow, h.force), snap = smooth(-0.02, 0.05, u);
    V.set(add(p.other, spun([0, r.up ?? 0, r.back ?? 0], yaw)), [yaw + Math.PI + (r.yaw ?? 0), r.pitch ?? 0, r.roll ?? 0], { time, gust: 0.8, ...r.pose, ...(snap < 1 ? { from: stance, mix: Math.max(0.35, snap) * (r.mix ?? 1) } : {}) });
    // While the fist stays on him, he is where the fist is.
    if (hold) { const y = [yaw + Math.PI + (r.yaw ?? 0), r.pitch ?? 0], pose = { time, gust: 0.8, ...r.pose }; V.set(p.other, y, pose); V.set(add(add(p.other, sub(p.spot, V.where(h.on))), spun([0, 0, 0.03], yaw)), y, pose); }
    return { ...p, u, v };
  }
  return { blow, placed };
}
