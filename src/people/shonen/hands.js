/**
 * The shonen fighter's hands: how far each finger is curled past the way it rests as sculpted (its bind pose, a
 * hand at ease, softly curled), at each of its three joints, in radians. A fist closes them all the way; open
 * straightens them (curls them back past the rest).
 */
export const SHONEN_HANDS = Object.freeze({
  relaxed: { fingers: [0.04, 0.06, 0.04], thumb: [0.04, 0.05, 0.04] },
  fist: { fingers: [1.30, 1.40, 0.95], thumb: [0.55, 0.65, 0.55] },
  open: { fingers: [-0.22, -0.34, -0.20], thumb: [-0.05, -0.06, -0.04] },
});

const FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'];

/** Euler (x, y, z) of a turn by `angle` about the unit `axis`, in the rig's order (R = Rz·Ry·Rx). */
function euler(axis, angle) {
  const [x, y, z] = axis, c = Math.cos(angle), s = Math.sin(angle), C = 1 - c;
  const r20 = z * x * C - y * s, r21 = z * y * C + x * s, r22 = c + z * z * C;
  const r10 = y * x * C + z * s, r00 = c + x * x * C;
  return [Math.atan2(r21, r22), Math.asin(-Math.max(-1, Math.min(1, r20))), Math.atan2(r10, r00)];
}

/**
 * Curls the fingers of skeleton `k` into `shape` (a key of SHONEN_HANDS, or { fingers, thumb }, and `each`, a
 * finger's own curls by name, for any that curl other than the rest), each about its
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
        const e = euler(axis, amounts[j]);
        k.turn(`${name}${j + 1}${S}`, e[0], e[1], e[2]);
      }
    }
  }
}
