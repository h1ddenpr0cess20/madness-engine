/** Ways he stands, kneels and lies, and holds his arms, that the moves are made from. Meters and degrees, as in posture.js. */
import { EASE, posture } from './posture.js';

export const DEG = Math.PI / 180, sin = (d) => Math.sin(d * DEG), cos = (d) => Math.cos(d * DEG);
export const wide = (x, yaw = 10, more = {}) => ({ ball: [x, 0, 0.175], pitch: 0, yaw, ...more });
export const stand = (said = {}) => posture(said);

// ——— Ways to hold the arms.
export const DOWN = EASE.arms, HIPS = { at: [0.2, 0.98, 0.03], on: 'hips', run: [-0.55, -0.45, 0.6], face: [-1, 0.1, -0.15], elbow: [1, 0.1, -0.45], grip: 0.25 };
export const CLASP = { at: [0.035, 1.42, 0.31], on: 'chest', run: [-0.45, 0.75, 0.3], face: [-0.9, -0.1, -0.35], elbow: [0.6, -1, 0.05], grip: 0.75 };
export const AHEAD = { at: [0.12, 1.5, 0.72], on: 'chest', run: [-0.1, 0, 1], face: [-1, -0.2, 0], elbow: [0.5, -1, 0], grip: 0.1 };
export const NAPE = { at: [0.075, 1.8, -0.085], on: 'head', run: [-0.9, 0.35, -0.3], face: [-0.25, 0, 1], elbow: [1, 0.15, 0.05], grip: 0.15 };
export const UP = { at: [0.2, 2.2, 0.03], run: [0, 1, 0.05], face: [-1, 0, 0.1], elbow: [0.7, 0, 0.5], grip: 0.05 };
/** On the way up overhead, or down from there: out in front, or out to the side, as an arm goes. */
export const FRONT = { at: [0.25, 1.5, 0.52], run: [0, 0.2, 1], face: [-1, 0, 0], elbow: [0.7, -0.5, 0], grip: 0.05 }, ASIDE = { at: [0.74, 1.48, 0.1], run: [1, 0.15, 0.1], face: [0, 0, 1], elbow: [0.3, -0.5, -1], grip: 0.05 };
export const FISTS = { at: [0.13, 1.55, 0.3], on: 'chest', run: [-0.15, 0.85, 0.35], face: [-0.8, 0, -0.55], elbow: [0.6, -1, 0.1], grip: 1 };

// ——— Hands and feet on the floor.
export const flat = (x, z, more = {}) => ({ at: [x, 0, z], run: [0.05, 0, 1], face: [0, -1, 0], elbow: [0.75, 0.35, -0.8], grip: -0.2, ...more });
export const top = (x, y, z, more = {}) => ({ ankle: [x, y, z], pitch: 172, yaw: 0, ...more });
/** Straight from his shoulders, `high` off the floor, to the balls of his feet, `apart` to either side at `z`; `sag` lifts or drops his hips. */
export function plank(high, { apart = 0.11, z = -1, sag = 0, ...said } = {}) {
  const ankle = 0.176, a = Math.asin((high - ankle) / 1.45) / DEG;
  return posture({ hips: [0, ankle + 0.97 * sin(a) + sag, z + 0.055 + 0.97 * cos(a)], tilt: [90 - a], spine: [sag * 90], head: [-14], legs: { ball: [apart, 0, z], pitch: 76, yaw: 0 }, ...said });
}
export const shoulders = (high, z = -1) => z + 0.055 + 1.45 * Math.cos(Math.asin((high - 0.176) / 1.45));
/** The same from his knees. */
export function kneeling(high, said = {}) {
  const a = Math.asin((high - 0.14) / 0.93) / DEG, z = -0.5;
  return posture({ hips: [0, 0.14 + 0.455 * sin(a), z + 0.455 * cos(a)], tilt: [90 - a], head: [-14], legs: { ankle: [0.1, 0.2, z - 0.42], pitch: 150, yaw: 0, knee: [0, -1, 0.3] }, ...said });
}
export const FOUR = { hips: [0, 0.53, 0], tilt: [82], spine: [0], head: [-12], legs: top(0.11, 0.075, -0.5, { knee: [0, -1, 0.2] }), arms: flat(0.21, 0.5, { elbow: [0.5, 0, -1] }) };
export const four = (said = {}) => posture({ ...FOUR, ...said });
/** On his back, his feet flat; `knees` how near his feet are. */
export const BACK = { hips: [0, 0.115, 0], tilt: [-90], spine: [4], head: [4], legs: { ball: [0.13, 0, 0.62], pitch: 0, yaw: 0, knee: [0, 1, 0] }, arms: { at: [0.42, 0.012, -0.12], run: [0.15, 0, 1], face: [0, -1, 0], elbow: [1, 0.2, 0], grip: 0.05 } };
export const back = (said = {}) => posture({ ...BACK, ...said });
/** Both legs in the air off his back, their knees and shins at a table's angle. */
export const TABLE = { ankle: [0.11, 0.52, 0.62], pitch: -20, yaw: 0, knee: [0, 1, 0] };
export const SEAT = { hips: [0, 0.215, 0], tilt: [-6], spine: [6], head: [0], legs: { ankle: [0.12, 0.105, 0.86], pitch: -82, yaw: 4, knee: [0, 1, 0] }, arms: { at: [0.15, 0.31, 0.34], run: [-0.1, -0.15, 1], face: [0, -1, 0], elbow: [1, 0, -0.7], grip: 0.08 } };
export const seat = (said = {}) => posture({ ...SEAT, ...said });
export const KNEEL = { ankle: [0.1, 0.075, -0.45], pitch: 172, yaw: 0, knee: [0, -0.3, 1] };

/** There and back: from `a` to `b` in `down` beats, a wait there, and back in `up`. */
export const rep = (a, b, down, rest, up, top_ = 0) => { const n = down + rest + up + top_; return { beats: n, keys: [[0, a], [down, b], ...(rest ? [[down + rest, b]] : []), ...(top_ ? [[n - top_, a]] : [])] }; };

// ——— The strength of him.
export const squat = (low, arms = { at: [0.13, 1.5 - low * 0.42, 0.68 - low * 0.06], run: [-0.1, 0, 1], face: [-1, -0.2, 0], elbow: [0.5, -1, 0], grip: 0.05 }, w = 0.2) => stand({ hips: [0, 1.066 - low * 0.47, 0.006 - low * 0.235], tilt: [low * 38], spine: [-low * 6], head: [-low * 26], legs: wide(w, 22), ...(arms && { arms }) });
export const lunge = (low, back_ = 0.66) => stand({ hips: [0, 1.055 - low * 0.42, -0.12 * low - 0.1], tilt: [low * 9], footL: { ball: [0.13, 0, 0.175], pitch: 0, yaw: 3 }, footR: { ball: [-0.13, 0, 0.175 - back_], pitch: 30 + low * 28, yaw: -2 }, arms: HIPS });
export const CROUCH = posture({ hips: [0, 0.6, -0.34], tilt: [86], spine: [14], head: [-20], legs: { ball: [0.15, 0, 0.1], pitch: 32, yaw: 12, knee: [0.45, 0.2, 1] }, arms: flat(0.22, 0.42, { elbow: [0.6, 0, -1] }) });
export const PLANK = plank(0.665, { arms: flat(0.24, shoulders(0.665)) }), FORE = { at: [0.13, 0, 0.74], run: [-0.35, 0, 1], face: [0, -1, 0], elbow: [0.3, -1, -0.5], grip: 0.6 };
export const LOW = plank(0.375, { arms: { ...FORE, at: [0.13, 0.02, shoulders(0.375) + 0.36] } });
export const push = (x, elbow, low = 0.27) => [plank(0.665, { arms: flat(x, shoulders(0.665) - 0.02) }), plank(low, { head: [-20], arms: flat(x, shoulders(0.665) - 0.02, { elbow }) })];
export const PIKE = (low) => posture({ hips: [0, 0.9 - 0.06 * low, -0.14 + 0.1 * low], tilt: [134 + 6 * low], spine: [0], head: [low * -14], legs: { ball: [0.12, 0, -0.62], pitch: 34, yaw: 0, knee: [0, 0, 1] }, arms: flat(0.25, 0.44 - 0.02, { elbow: [0.7, 0.4, -0.5] }) });
export const side = (y, hips_, over) => posture({ hips: [hips_, y, 0], tilt: [0, 0, over], head: [0, 0, 6], footL: { ankle: [hips_ + 0.97 * cos(90 - Math.abs(over)) * 0.98 + 0.02, 0.22, 0.05], pitch: -8, yaw: 0, knee: [0, 0, 1] }, footR: { ankle: [hips_ + 0.97 * cos(90 - Math.abs(over)) * 0.98 + 0.02, 0.1, -0.03], pitch: -8, yaw: 0, knee: [0, 0, 1] }, handR: { at: [-0.36, 0.02, 0.3], run: [0.1, 0, 1], face: [0, -1, 0], elbow: [0, -1, -0.3], grip: 0.6 }, handL: HIPS });
