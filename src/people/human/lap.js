import { skinDual } from '../../models/rig.js';
import { armDepth } from './clearance.js';
import { THIGH_REST } from './martial.js';
import { moveHuman, slouched } from './motion.js';

/**
 * What a figure's hands are laid on, sitting or kneeling (martial.js's handsOnThighs: `style.thigh` and `style.lap`): how
 * high its trousers (`cloth`, the rest data of what is on its legs) stand over the line from the hip to the knee as it sits
 * in seiza (the hip's fold bunches them), every tenth of the way down it and a little past the knee, across the breadth a
 * hand lying on it covers; and so how far over that line the knuckles lie there, with as much again as its hand (in `hands`)
 * is thick below them. Worked out once, posing it so; the left side (it is the same both sides). It can be measured sitting
 * another way (`sit`, a state, and its `style`), from only what of the `cloth` is `on` its legs (told the bone each point goes
 * with most, the data and the point), and with its cloth moved another way than with its bones alone (`skin`).
 */
export function lapOf(cloth, hands, skeleton, { sit = { clip: 'stance', t: 0, time: 0 }, style = { stance: 'seiza' }, on = () => true, skin = (d, P, N) => skinDual(d, skeleton, P, N) } = {}) {
  const at = (n) => skeleton.pivots[skeleton.index.get(n)];
  const topBone = (d, v) => { let b = 0; for (let j = 1; j < 4; j++) if (d.skinWeight[v * 4 + j] > d.skinWeight[v * 4 + b]) b = j; return d.skinIndex[v * 4 + b]; };
  skeleton.reset();
  moveHuman(skeleton, sit, style);
  skeleton.compute();
  const hip = skeleton.point('thighL', at('thighL')), knee = skeleton.point('shinL', at('shinL'));
  const run = [0, 1, 2].map((i) => knee[i] - hip[i]), len = Math.hypot(...run), t = run.map((v) => v / len);
  // (Thirteen heights, from the hip to a fifth past the knee.)
  const thigh = new Array(13).fill(-Infinity), step = 1.2 / (thigh.length - 1);
  for (const d of cloth) {
    const P = new Float32Array(d.position.length), N = new Float32Array(d.position.length);
    skin(d, P, N);
    for (let v = 0; v < d.count; v++) {
      if (!on(skeleton.names[topBone(d, v)], d, v)) continue;
      const e = [P[v * 3] - hip[0], P[v * 3 + 1] - hip[1], P[v * 3 + 2] - hip[2]], a = e[0] * t[0] + e[1] * t[1] + e[2] * t[2];
      const side = e[0] - a * t[0];
      if (side < -0.09 || side > 0.06) continue;
      const i = Math.round(a / len / step);
      if (i >= 0 && i < thigh.length) thigh[i] = Math.max(thigh[i], e[1] - a * t[1]);
    }
  }
  for (let i = 0; i < thigh.length; i++) if (!Number.isFinite(thigh[i])) thigh[i] = i ? thigh[i - 1] : 0;
  skeleton.reset();
  skeleton.compute();
  // How far the hand reaches below its knuckles, palm down: across it, square to the wrist-to-knuckle line and the
  // knuckles' row (the thumb too).
  const mine = new Set(['handL', 'thumb1L', 'thumb2L', 'thumb3L'].map((n) => skeleton.index.get(n)));
  const wr = at('handL'), kn = at('middle1L'), along = [0, 1, 2].map((i) => kn[i] - wr[i]);
  const row = [0, 1, 2].map((i) => at('index1L')[i] - at('pinky1L')[i]);
  const n0 = [along[1] * row[2] - along[2] * row[1], along[2] * row[0] - along[0] * row[2], along[0] * row[1] - along[1] * row[0]];
  const nl = Math.hypot(...n0), normal = n0.map((v) => v / nl);
  let below = 0;
  for (let v = 0; v < hands.count; v++) {
    if (!mine.has(topBone(hands, v))) continue;
    const e = [0, 1, 2].map((i) => hands.position[v * 3 + i] - kn[i]);
    below = Math.max(below, e[0] * normal[0] + e[1] * normal[1] + e[2] * normal[2]);
  }
  const k = THIGH_REST / step, i0 = Math.min(thigh.length - 2, Math.floor(k));
  return { thigh, lap: thigh[i0] + (thigh[i0 + 1] - thigh[i0]) * (k - i0) + below };
}

/**
 * How far out past its shoulders a figure's elbows go (meters) for its arms to be clear of `body` (clearance.js's `measure`) as it
 * sits with its hands on its thighs: as the `slouch` clip has them, or as much further as it takes. `style` has its lap and thigh.
 */
export function elbowsOf(body, skeleton, style = {}) {
  let out = 0.2;
  for (; out < 0.6; out += 0.05) {
    skeleton.reset();
    moveHuman(skeleton, { clip: 'slouch' }, { ...style, elbows: out });
    skeleton.compute();
    const deep = armDepth(skeleton, body, { spots: true });
    if (['L', 'R'].every((S) => deep[S].every((d, i) => body.arms[S].spots[i].lies || d < 0.002))) break;
  }
  skeleton.reset();
  skeleton.compute();
  return out;
}

/** How far a figure's hands are to lying on its thighs (0..1) in `state`, `mix` of the way on from the state `from`. */
export const laidIn = (state, from, mix) => slouched(state) * mix + slouched(from) * (1 - mix);

/** `body` (clearance.js's `measure`) with the hands of `sides` `laid` (0..1) on his thighs: what lies on him then may be that far into it. */
export function laidOn(body, laid, sides) {
  if (!laid) return body;
  const arms = { ...body.arms };
  for (const S of sides) arms[S] = { ...arms[S], spots: arms[S].spots.map((s) => (s.lies ? { ...s, allow: s.allow + 0.3 * laid } : s)) };
  return { ...body, arms };
}
