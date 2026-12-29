/** Which muscle is under each point of him, worked out once on him standing at rest, and set alight for whatever he is doing. */
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], clamp = (v) => Math.min(1, Math.max(0, v));

/** Each: [from, to, how wide, the way it faces, how nearly]. Meters, on his left; the engine's hero, 1.91 m tall. */
export const ZONES = {
  neck: [[0.03, 1.70, 0.0], [0.055, 1.60, 0.0], 0.062], traps: [[0.03, 1.58, -0.05], [0.15, 1.565, -0.01], 0.062, [0, 0.7, -0.7], 0.1],
  delts: [[0.215, 1.545, 0.015], [0.275, 1.43, 0.005], 0.082, [0.8, 0.3, 0], -0.2], chest: [[0.06, 1.435, 0.12], [0.155, 1.45, 0.08], 0.082, [0, 0, 1], 0.1],
  biceps: [[0.265, 1.40, 0.05], [0.29, 1.29, 0.045], 0.052, [0, 0, 1], 0], triceps: [[0.265, 1.42, -0.035], [0.292, 1.29, -0.04], 0.058, [0.2, 0, -1], 0], forearms: [[0.3, 1.21, 0.01], [0.335, 1.05, 0.03], 0.062],
  upperback: [[0.045, 1.49, -0.13], [0.12, 1.42, -0.12], 0.092, [0, 0, -1], 0.1], lats: [[0.14, 1.36, -0.08], [0.11, 1.22, -0.08], 0.085, [0.4, 0, -1], 0.05], lowerback: [[0.03, 1.22, -0.12], [0.035, 1.09, -0.12], 0.062, [0, 0, -1], 0.1],
  abs: [[0.03, 1.32, 0.13], [0.03, 1.08, 0.12], 0.068, [0, 0, 1], 0.3], obliques: [[0.14, 1.27, 0.03], [0.15, 1.09, 0.03], 0.07, [1, 0, 0.2], 0.25],
  glutes: [[0.085, 0.97, -0.1], [0.09, 0.9, -0.11], 0.105, [0.1, 0, -1], 0.05], hipflexors: [[0.125, 1.01, 0.08], [0.13, 0.9, 0.09], 0.055, [0, 0, 1], 0.1],
  quads: [[0.115, 0.85, 0.08], [0.12, 0.64, 0.08], 0.085, [0.1, 0, 1], -0.1], hams: [[0.11, 0.82, -0.06], [0.12, 0.61, -0.04], 0.08, [0, 0, -1], 0.05], adductors: [[0.05, 0.86, 0.02], [0.075, 0.68, 0.03], 0.058, [-1, 0, 0], 0.05],
  calves: [[0.12, 0.47, -0.045], [0.12, 0.27, -0.03], 0.075, [0, 0, -1], -0.15],
};
const names = Object.keys(ZONES);

/** For a surface at rest: of each point, how much each muscle has of it and how far out from the middle of it that is. */
export function mapped({ position: P, normal: N }) {
  const n = P.length / 3, own = [];
  for (let i = 0; i < n; i++) {
    const p = [Math.abs(P[3 * i]), P[3 * i + 1], P[3 * i + 2]], q = [N[3 * i] * Math.sign(P[3 * i] || 1), N[3 * i + 1], N[3 * i + 2]], of = [];
    names.forEach((name, k) => {
      const [a, b, r, way, least] = ZONES[name], d = sub(b, a), t = clamp(dot(sub(p, a), d) / dot(d, d)), far = Math.hypot(...sub(p, add(a, d, t))) / r; if (far > 1.35) return;
      const faces = way ? clamp((dot(q, way) / Math.hypot(...way) - least) / 0.35) : 1, held = clamp((1.3 - far) / 0.5) * faces;
      if (held > 0.02) of.push(k, held, Math.min(1, far));
    });
    of.left = P[3 * i] > 0; own.push(of);
  }
  return own;
}
/** Colors for `own`, given how hard each muscle works: heat, nothing, and how far out from the middle of the muscle it is. `side` is the only one of him that works. `plain` is a surface with a picture of its own. */
export function lit(own, works, array, plain = false, side = null) {
  const hard = names.map((n) => works[n] ?? 0), up = (v) => v ** 2.2;
  own.forEach((of, i) => {
    const less = !side || of.left === (side === 'L') ? 1 : 0; let heat = 0, ring = 1; for (let j = 0; j < of.length; j += 3) { const h = hard[of[j]] * of[j + 1] * less; if (h > heat) { heat = h; ring = of[j + 2]; } }
    // (The press takes the eye's curve off again.)
    if (plain) { array[3 * i] = array[3 * i + 1] = 1; array[3 * i + 2] = up(1 - 0.9 * heat); } else { array[3 * i] = up(heat); array[3 * i + 1] = 0; array[3 * i + 2] = up(ring); }
  });
}
