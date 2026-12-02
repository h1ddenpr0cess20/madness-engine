/**
 * Keyed motion played as one smooth curve. Easing each stretch between two keys on its own
 * (smoothstep) stops every bone dead at every key, so a swing went wind-up, stop, strike, stop,
 * follow-through, stop: a puppet's jerks. Here the keys are joined by a monotone cubic (Fritsch and
 * Carlson's, with Fritsch and Butland's weighted tangents, as PCHIP has them): it goes through every
 * key, carries its speed through a key it passes on the way somewhere, and comes to rest only where
 * the motion turns back, where two keys hold the same pose, and at the ends. It never overshoots a
 * key, so no joint is ever turned further than a key says.
 */

/** The tangent at key `i` of `n` keys, for values `y` at times `x` (read with `at(i)`). */
function slope(x, at, i, n) {
  if (i === 0 || i === n - 1) return 0;
  const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i];
  if (h0 <= 0 || h1 <= 0) return 0;
  const d0 = (at(i) - at(i - 1)) / h0, d1 = (at(i + 1) - at(i)) / h1;
  if (d0 * d1 <= 0) return 0;
  const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
  return (w0 + w1) / (w0 / d0 + w1 / d1);
}

/**
 * Where in keys at times `times` (ascending) time `t` falls: `{ i, s, h }`, the key before it, how
 * far on to the next (0..1) and the stretch's length; clamped to the first and last stretch.
 */
export function span(times, t) {
  const n = times.length;
  if (n < 2) return { i: 0, s: 0, h: 1 };
  let i = 0;
  while (i < n - 2 && t > times[i + 1]) i++;
  const h = times[i + 1] - times[i];
  const s = h > 0 ? Math.min(1, Math.max(0, (t - times[i]) / h)) : 1;
  return { i, s, h };
}

/**
 * The value at `{ i, s, h }` (from `span`) of the curve through the keys' values, one number a
 * key: `at(k)` is key k's value.
 */
export function along(times, at, { i, s, h }) {
  const n = times.length;
  if (n < 2) return at(0);
  const y0 = at(i), y1 = at(i + 1);
  const m0 = slope(times, at, i, n) * h, m1 = slope(times, at, i + 1, n) * h;
  const s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * y1 + (s3 - s2) * m1;
}

/**
 * Every bone of `keys` ([[t, { bone: [x, y, z] }], ...], each key giving every bone it moves) at
 * time `t`, as `{ bone: [x, y, z] }`; `fill(bone)` is what a key that leaves a bone out has it at.
 */
export function smoothKeys(keys, t, fill = () => [0, 0, 0]) {
  const times = keys.map(([u]) => u);
  const where = span(times, t);
  const bones = new Set();
  for (const [, pose] of keys) for (const b of Object.keys(pose)) bones.add(b);
  const out = {};
  for (const bone of bones) {
    const values = keys.map(([, pose]) => pose[bone] ?? fill(bone));
    out[bone] = [0, 1, 2].map((a) => along(times, (k) => values[k][a], where));
  }
  return out;
}
