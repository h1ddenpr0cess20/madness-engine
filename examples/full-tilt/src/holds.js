/** The swords: what they measure, and where they are held. Sums alone. */
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
export const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** The sword: how far up it his fist is, where its blade begins and ends, and half as wide as it is (m). */
export const SWORD = { fist: 0.289, from: 0.366, to: 1.524, half: 0.044, pommel: 0 };
/** Where the right shoulder of each is in the saddle, in his machine's own space. */
export const SHOULDER = { black: [-0.16, 1.25, -0.365], white: [-0.175, 1.24, -0.555] };
/** How far each is to the side of the middle of the road: they pass right hand to right hand. */
export const LANE = 1.05;

/**
 * Where the sword is: { from (his fist, from his right shoulder), dir (from it to the point), edge (which way it cuts) }, all in the machine's own space (its right is -x,
 * ahead is +z). From the shoulder, since the two machines seat him differently and his arm is as long on both.
 */
export const HOLDS = {
  /** Stood on his thigh, as he waits. */
  up: { from: [-0.19, -0.14, 0.30], dir: [-0.17, 0.97, 0.14], edge: [0, -0.14, 0.97] },
  /** On his shoulder. */
  shoulder: { from: [-0.07, -0.17, 0.25], dir: [-0.10, 0.70, -0.70], edge: [0, 0.70, 0.70] },
  /** Let hang behind, its point just off the road. */
  drag: { from: [-0.27, -0.35, 0.06], dir: [-0.34, -0.67, -0.66], edge: [0, -0.70, 0.71] },
  /** Laid along the machine, pointed at the other man. */
  level: { from: [-0.34, -0.26, 0.16], dir: [-0.09, 0.06, 1], edge: [0, 1, -0.06] },
  /** Back over his head. */
  high: { from: [-0.16, 0.34, 0.22], dir: [-0.22, 0.62, -0.75], edge: [0, 0.75, 0.62] },
  /** Held up to be seen, his arm out so that it is not in front of his face. */
  raised: { from: [-0.34, 0.26, 0.12], dir: [-0.22, 0.97, 0.06], edge: [0, -0.06, 0.97] },
  /** As it meets the other: out to his right, and ahead. */
  hit: { from: [-0.36, -0.06, 0.25], dir: [-0.62, 0.50, 0.60], edge: [0.70, 0, 0.72] },
  /** And after, thrown back the way it came. */
  thrown: { from: [-0.40, 0.06, 0.02], dir: [-0.74, 0.50, -0.45], edge: [-0.5, 0, 0.86] },
};
/** Part of the way from one hold to another. */
export const between = (a, b, t) => ({ from: lerp(a.from, b.from, t), dir: unit(lerp(a.dir, b.dir, t)), edge: unit(lerp(a.edge, b.edge, t)) });
