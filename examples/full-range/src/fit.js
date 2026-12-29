/**
 * What there is to put right in each move so that nothing goes through anything: how far he is lifted, and how each hand is moved and each elbow swung, all through it.
 * It is worked out beforehand for the whole of a move at once (scripts/full-range/fit.mjs) and read off a curve, so that it comes and goes as smoothly as the move does.
 */
import { FITS } from './fits.js';

export const CHANNELS = 15, SCALE = [1000, 1000, 1000, ...[0, 1].flatMap(() => [1000, 1000, 1000, 100, 100, 100])];
export const nameOf = (move, other) => (other && move.other ? `${move.id}~` : move.id);
/** The value at `x`, in samples, of the smooth curve that `v` pulls along; `round` if its end runs into its beginning. */
export function along(v, x, round) {
  const n = v.length, i = Math.floor(x), u = x - i, at = (j) => v[round ? ((j % n) + n) % n : Math.min(n - 1, Math.max(0, j))], w = 1 - u;
  return (at(i - 1) * w ** 3 + at(i) * (3 * u ** 3 - 6 * u * u + 4) + at(i + 1) * (3 * w ** 3 - 6 * w * w + 4) + at(i + 2) * u ** 3) / 6;
}
/** The fit of `table`, { channel: [whole numbers...] }, at `t`. */
export function read(table, t, round) {
  const out = new Array(CHANNELS).fill(0); for (const [c, v] of Object.entries(table)) out[c] = along(v, round ? t * v.length : Math.min(1, Math.max(0, t)) * (v.length - 1), round) / SCALE[c]; return out;
}
/** That of `move` at `t`, or null if it has not been worked out. */
export function fitOf(move, t, other = false) { const table = move && FITS[nameOf(move, other)]; return table ? read(table, t, !move.stretch) : null; }
