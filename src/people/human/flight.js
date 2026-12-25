/**
 * Flying: the `fly` clip, one of `FLIGHTS` at a time (`state.flight`, or `style.flight`).
 *
 * Some are held for as long as they are wanted and moved by `time`, the rest are made once, over `t` (0..1). They pose
 * him in the air over his own spot: carrying him through it, and turning him the way he goes, is the game's. Turns are
 * absolute, as the stances' are (martial.js): the hips pitched forward (+x) lay him out flat, face down, head first.
 */

import { smoothKeys } from './curve.js';

const legs = (l, r) => ({
  thighL: [l[0], 0, 0.03], shinL: [l[1], 0, 0], footL: [l[2], 0, 0],
  thighR: [r[0], 0, -0.03], shinR: [r[1], 0, 0], footR: [r[2], 0, 0],
});
const trunk = (hips, spine, chest, neck, head) => ({ hips, spine, chest, neck, head });
const arms = (armL, foreL, armR, foreR, more = {}) => ({ armL, foreL, handL: [0, 0, 0], armR, foreR, handR: [0, 0, 0], ...more });

/** Upright in the air, one knee drawn up, toes down, the arms a little out and the chest open. */
const HOVER = {
  ...trunk([0.05, 0, 0], [-0.04, 0, 0], [-0.08, 0, 0], [0.06, 0, 0], [0.04, 0, 0]),
  ...legs([-0.5, 0.95, 0.75], [0.04, 0.16, 0.85]),
  ...arms([0.12, 0, 0.12], [-0.42, -0.2, 0], [0.12, 0, -0.12], [-0.42, 0.2, 0]),
};
/** Flat out, both arms ahead. */
const CRUISE = {
  ...trunk([1.34, 0, 0], [-0.06, 0, 0], [-0.12, 0, 0], [-0.5, 0, 0], [-0.55, 0, 0]),
  ...legs([0.06, 0.05, 1.0], [0.1, 0.14, 1.0]),
  ...arms([-2.75, 0, -0.1], [-0.1, 0, 0], [-2.75, 0, 0.1], [-0.1, 0, 0]),
};
/** One fist out in front, the other cocked at the ribs, a knee drawn up: straight at somebody. */
const CHARGE = {
  ...trunk([1.18, 0.3, 0], [-0.04, 0.12, 0], [-0.1, 0.16, 0], [-0.46, -0.3, 0], [-0.5, -0.22, 0]),
  ...legs([-0.55, 1.15, 0.9], [0.08, 0.1, 1.0]),
  ...arms([0.55, 0, 0.1], [-2.0, -0.2, 0], [-2.65, 0, 0.12], [-0.06, 0, 0]),
};
/** Arms swept back along the sides, as fast as he goes. */
const DIVE = {
  ...trunk([1.5, 0, 0], [0, 0, 0], [-0.08, 0, 0], [-0.4, 0, 0], [-0.42, 0, 0]),
  ...legs([0.05, 0.04, 1.05], [0.05, 0.04, 1.05]),
  ...arms([0.3, 0, 0.0], [-0.08, 0, 0], [0.3, 0, 0.0], [-0.08, 0, 0]),
};
/** Pulling up: leaned back against his own speed, the legs thrown ahead and the arms wide. */
const BRAKE = {
  ...trunk([-0.42, 0, 0], [0.14, 0, 0], [0.12, 0, 0], [0.16, 0, 0], [0.12, 0, 0]),
  ...legs([-0.75, 0.75, 0.35], [-0.35, 0.7, 0.45]),
  ...arms([-0.35, 0, 0.75], [-0.6, -0.3, 0], [-0.35, 0, -0.75], [-0.6, 0.3, 0]),
};
/** Down on one knee and a fist, the other arm thrown out behind. */
const KNELT = {
  '@hips': [0, -0.5, 0],
  ...trunk([0.62, 0.12, 0], [0.24, 0, 0], [0.2, 0.05, 0], [0.12, 0, 0], [0.2, 0, 0]),
  thighL: [-1.95, 0.1, 0.12], shinL: [1.75, 0, 0], footL: [-0.42, 0, 0],
  thighR: [-0.72, 0, -0.16], shinR: [1.98, 0, 0], footR: [0.3, 0, 0],
  ...arms([0.75, 0, 0.75], [-0.35, 0, 0], [-1.02, 0, -0.08], [-0.12, 0, 0]),
};
const STAND = {
  '@hips': [0, 0, 0],
  ...trunk([0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]),
  ...legs([-0.03, 0.05, -0.02], [0.03, 0.05, -0.08]),
  ...arms([0.05, 0, -0.42], [-0.3, 0, 0], [0.05, 0, 0.42], [-0.3, 0, 0]),
};
const CROUCH = {
  '@hips': [0, -0.33, 0],
  ...trunk([0.42, 0, 0], [0.2, 0, 0], [0.12, 0, 0], [-0.25, 0, 0], [-0.25, 0, 0]),
  ...legs([-1.4, 1.75, -0.77], [-1.2, 1.7, -0.92]),
  ...arms([0.75, 0, 0.15], [-0.5, 0, 0], [0.75, 0, -0.15], [-0.5, 0, 0]),
};
/** Straight up, a fist overhead. */
const SOAR = {
  '@hips': [0, 0, 0],
  ...trunk([0.12, 0, 0], [-0.06, 0, 0], [-0.12, 0, 0], [-0.16, 0, 0], [-0.2, 0, 0]),
  ...legs([-0.5, 1.0, 0.85], [0.08, 0.08, 1.0]),
  ...arms([0.2, 0, 0.0], [-0.35, 0, 0], [-2.85, 0, 0.12], [-0.06, 0, 0]),
};
/** Struck out of the air: folded round the blow, limbs trailing. */
const FOLDED = {
  ...trunk([-0.35, 0.1, 0], [0.5, 0, 0], [0.42, 0, 0], [0.3, 0, 0], [0.35, 0.1, 0]),
  ...legs([-1.25, 0.45, 0.5], [-1.0, 0.6, 0.5]),
  ...arms([-1.25, 0, 0.2], [-0.35, 0, 0], [-1.2, 0, -0.25], [-0.45, 0, 0]),
};
const SPRAWLED = {
  ...trunk([-1.25, 0.15, 0.1], [-0.18, 0, 0], [-0.2, 0, 0], [-0.2, 0.1, 0], [-0.25, 0.1, 0]),
  ...legs([-0.35, 0.7, 0.6], [0.15, 0.5, 0.6]),
  ...arms([-0.4, 0, 1.15], [-0.5, 0, 0], [-0.2, 0, -1.25], [-0.6, 0, 0]),
};

/**
 * Each: `pose`, held, with how much it sways (`sway`), or `keys`, made once; the shape of the hands; and `stream`, how far
 * from hanging straight down a cape is blown out along him (0..1).
 */
export const FLIGHT_DATA = {
  hover: { pose: HOVER, sway: 1, hands: 'loose', stream: 0 },
  cruise: { pose: CRUISE, sway: 0.35, hands: 'fist', stream: 1 },
  charge: { pose: CHARGE, sway: 0.25, hands: 'fist', stream: 1 },
  dive: { pose: DIVE, sway: 0.2, hands: 'blade', stream: 1 },
  brake: { pose: BRAKE, sway: 0.5, hands: 'open', stream: 0.4 },
  launch: { keys: [[0, STAND], [0.4, CROUCH], [0.5, CROUCH], [0.72, SOAR], [1, SOAR]], hands: 'fist', stream: 0.5 },
  land: { keys: [[0, HOVER], [0.22, { ...HOVER, ...legs([-0.55, 0.7, 0.1], [-0.3, 0.8, 0.3]) }], [0.36, KNELT], [0.66, KNELT], [1, STAND]], hands: 'fist', stream: 0 },
  tumble: { keys: [[0, FOLDED], [0.16, FOLDED], [0.6, SPRAWLED], [1, SPRAWLED]], hands: 'open', stream: 0.7 },
};
export const FLIGHTS = Object.freeze(Object.keys(FLIGHT_DATA));

const named = (state, style) => FLIGHT_DATA[state.flight ?? style.flight] ?? FLIGHT_DATA.hover;
export const flightHands = (state, style = {}) => named(state, style).hands;
/** How far a cape is blown out along him, 0 to 1. */
export const streamOf = (state = {}, style = {}) => (state.clip === 'fly' ? named(state, style).stream : 0);

function set(k, pose) {
  for (const [bone, v] of Object.entries(pose)) {
    const to = bone.startsWith('@') ? k.bone(bone.slice(1)).move : k.bone(bone).rot;
    for (let a = 0; a < 3; a++) to[a] = v[a];
  }
}

/** Poses him flying, `T` seconds on, or `t` of the way through. `state.bank` leans him into a turn (radians, + to his left). */
export function fly(k, t, T, state = {}, style = {}) {
  const { pose, keys, sway = 0 } = named(state, style);
  set(k, pose ?? smoothKeys(keys, Math.min(1, Math.max(0, t))));
  if (sway) {
    const slow = Math.sin(T * 1.9) * sway, late = Math.sin(T * 1.9 - 0.9) * sway;
    k.move('hips', 0, 0.035 * slow, 0);
    k.turn('hips', 0.02 * late, 0, 0.015 * Math.sin(T * 1.1) * sway);
    k.turn('chest', -0.02 * slow, 0, 0);
    for (const [S, m] of [['L', 1], ['R', -1]]) {
      k.turn(`arm${S}`, 0.03 * late, 0, m * 0.04 * late);
      k.turn(`shin${S}`, 0.06 * Math.sin(T * 1.9 - 1.4 + m * 0.5) * sway, 0, 0);
    }
  }
  if (state.bank) k.turn('hips', 0, 0, state.bank);
}

/** Lets the legs hang as they do in the air, for a blow struck there from the waist up. */
export function hangLegs(k) {
  set(k, legs([-0.42, 0.85, 0.7], [0.12, 0.35, 0.8]));
}
