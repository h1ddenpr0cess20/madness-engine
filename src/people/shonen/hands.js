/**
 * The shonen fighter's hands: how far each finger is curled past the way it rests as sculpted (its bind pose, a
 * hand at ease, softly curled), at each of its three joints, in radians. A fist closes them all the way; open
 * straightens them (curls them back past the rest).
 *
 * The thumb lies along the palm at rest, and its curl swings it out of the palm's plane: in a fist, curled alone, it
 * stood up out of the fist. So the fist first turns the thumb's root across the palm (`thumbTurn`, a turn as an
 * axis times its angle in radians, the left hand's), and then bends its outer two joints over the curled index and
 * middle fingers, its pad on their middle segments (fitted to this hand: scripts/shonen/thumbfit.mjs).
 */
export const SHONEN_HANDS = Object.freeze({
  relaxed: { fingers: [0.04, 0.06, 0.04], thumb: [0.04, 0.05, 0.04] },
  fist: { fingers: [1.30, 1.40, 0.95], thumb: [0, 1.30, 0.99], thumbTurn: [-0.5687, -0.4562, 0.0932] },
  open: { fingers: [-0.22, -0.34, -0.20], thumb: [-0.05, -0.06, -0.04] },
  flat: { fingers: [0, 0, 0], thumb: [0, 0, 0] },
  // (A cigarette between the first two, parted by it.)
  smoke: { fingers: [0.42, 0.55, 0.35], each: { index: [0.10, 0.22, 0.16], middle: [0.12, 0.26, 0.18] }, spread: { index: 0.085, middle: -0.085, ring: -0.05, pinky: -0.03 }, thumb: [0.10, 0.20, 0.15] },
});

/** How far the thumb curls round a weapon's grip, at most, about its own curl axis (people/shonen/grip.js). */
export const GRIP_THUMB = Object.freeze([0.55, 0.65, 0.55]);

const FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'];

/** The matrix (rows) of a turn by `angle` about the unit `axis`. */
function turnMatrix([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle), C = 1 - c;
  return [
    [c + x * x * C, x * y * C - z * s, x * z * C + y * s],
    [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
    [z * x * C - y * s, z * y * C + x * s, c + z * z * C],
  ];
}

/** Euler (x, y, z) of turn matrix `R`, in the rig's order (R = Rz·Ry·Rx). */
const eulerOf = (R) => [Math.atan2(R[2][1], R[2][2]), Math.asin(-Math.max(-1, Math.min(1, R[2][0]))), Math.atan2(R[1][0], R[0][0])];

/** Euler (x, y, z) of a turn by `angle` about the unit `axis`, in the rig's order (R = Rz·Ry·Rx). */
const euler = (axis, angle) => eulerOf(turnMatrix(axis, angle));

/** A·B, of 3×3 matrices. */
const times = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));

/**
 * Curls the fingers of skeleton `k` into `shape` (a key of SHONEN_HANDS, or { fingers, thumb }, and `each`, a
 * finger's own curls by name, for any that curl other than the rest; `spread`, how far a finger is parted forward from the others), each about its
 * own curl axis (`fingers`, the left hand's, as the rig records them; the right's mirrored). `hand` 'L', 'R' or
 * both (null).
 */
export function curlFingers(k, fingers, shape = 'relaxed', hand = null) {
  const h = typeof shape === 'string' ? SHONEN_HANDS[shape] ?? SHONEN_HANDS.relaxed : shape;
  for (const S of hand ? [hand] : ['L', 'R']) {
    for (const name of FINGER_NAMES) {
      const curl = fingers[name].curl;
      // The right hand's axis mirrored (a turn's axis is a pseudo-vector: mirrored in x, its y and z turn about).
      const axis = S === 'L' ? curl : [curl[0], -curl[1], -curl[2]];
      const amounts = name === 'thumb' ? h.thumb : h.each?.[name] ?? h.fingers;
      for (let j = 0; j < 3; j++) {
        let e = euler(axis, amounts[j]);
        if (name === 'thumb' && j === 0 && h.thumbTurn) {
          // The root turned across the palm first, then curled (the right hand's turn mirrored as its axis is).
          const t = S === 'L' ? h.thumbTurn : [h.thumbTurn[0], -h.thumbTurn[1], -h.thumbTurn[2]];
          const angle = Math.hypot(...t);
          if (angle > 0) e = eulerOf(times(turnMatrix(t.map((v) => v / angle), angle), turnMatrix(axis, amounts[j])));
        }
        // (Parted from the rest, about the way its curl is square to: forward of straight, or back.)
        const apart = j === 0 ? h.spread?.[name] : 0;
        if (apart) e = eulerOf(times(turnMatrix([1, 0, 0], -apart), turnMatrix(axis, amounts[j])));
        k.turn(`${name}${j + 1}${S}`, e[0], e[1], e[2]);
      }
    }
  }
}
