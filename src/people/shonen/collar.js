/**
 * The gi's collar, from the end of one lapel round the back of the neck to the end of the other: the figures' data has
 * the lapels alone, cut off beside the neck. A band folded over, standing a little against the neck behind and lying on
 * the shoulders, its seams running on from the lapels'. Made from the figure's own gi, at rest, as the track suit is
 * (tracksuit.js).
 */
import { calm, carriedBy } from './tracksuit.js';
import { normalsOf, sheet } from './solids.js';

const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * The skin of the shoulders beside the neck (`body`, changed in place; the chest, bone `chest`, carries it), which stood
 * as a ledge between the neck and the lapels' ends, sunk under the cloth: the neck goes on down through it.
 */
export function sinkShoulders(body, neck, k, chest) {
  const { position: P, skinIndex: I, skinWeight: W } = body;
  for (let v = 0; v < body.count; v++) {
    if (I[v * 4] !== chest || W[v * 4] < 0.99) continue;
    const x = P[v * 3], z = P[v * 3 + 2] - neck[2], y = P[v * 3 + 1] - neck[1];
    if (y < 0 || y > 0.06 * k) continue;
    P[v * 3 + 1] -= 0.02 * k * ease(0.6, 1.0, Math.abs(Math.atan2(x, z))) * (1 - ease(0.1 * k, 0.13 * k, Math.hypot(x, z)));
  }
}

/** The collar and its seams, as rest data, for a figure whose parts are `parts` (by name) and neck's joint is at `neck`. */
export function foldCollar(parts, neck, k) {
  const { gi, lapel, body } = parts, COLS = 57, FROM = 0.92, zc = neck[2] - 0.004 * k;
  const angle = (i) => mix(FROM, 2 * Math.PI - FROM, i / (COLS - 1));
  // How high the cloth lies at (x, z).
  const tris = [];
  for (const { position: P, index: T } of [gi, lapel]) {
    for (let i = 0; i < T.length; i += 3) {
      const t = [0, 1, 2].map((j) => [P[T[i + j] * 3], P[T[i + j] * 3 + 1], P[T[i + j] * 3 + 2]]);
      if (t.every((p) => p[1] > neck[1] - 0.06 * k && Math.hypot(p[0], p[2] - zc) < 0.16 * k)) tris.push(t);
    }
  }
  const height = (x, z) => {
    let best = -Infinity;
    for (const [A, B, C] of tris) {
      const D = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]);
      if (Math.abs(D) < 1e-14) continue;
      const u = ((B[2] - C[2]) * (x - C[0]) + (C[0] - B[0]) * (z - C[2])) / D, v = ((C[2] - A[2]) * (x - C[0]) + (A[0] - C[0]) * (z - C[2])) / D, w = 1 - u - v;
      if (u > -1e-6 && v > -1e-6 && w > -1e-6) best = Math.max(best, u * A[1] + v * B[1] + w * C[1]);
    }
    return best;
  };
  // The neck's radius round it, just above the collar.
  const round = new Float64Array(24);
  for (let v = 0; v < body.count; v++) {
    const [x, y, z] = [body.position[v * 3], body.position[v * 3 + 1] - neck[1], body.position[v * 3 + 2] - zc];
    if (y < 0.036 * k || y > 0.056 * k) continue;
    const r = Math.hypot(x, z), j = Math.round((Math.atan2(x, z) / (2 * Math.PI)) * 24 + 24) % 24;
    if (r < 0.075 * k) round[j] = Math.max(round[j], r);
  }
  const smooth = (row, n) => { let r = row; for (let i = 0; i < n; i++) r = r.map((v, j) => 0.5 * v + 0.25 * (r[Math.max(0, j - 1)] + r[Math.min(r.length - 1, j + 1)])); return r; };
  const neckR = smooth(Array.from({ length: COLS }, (_, i) => { const j = ((angle(i) / (2 * Math.PI)) * 24) % 24, a = Math.floor(j); return mix(round[a] || 0.056 * k, round[(a + 1) % 24] || 0.056 * k, j - a); }), 6);
  // Across the band, from the neck out: the cloth's height under each point of it, smoothed along its length.
  const ACROSS = 7, back = (i) => Math.sin(Math.PI * (i / (COLS - 1))) ** 0.8;
  const inner = (i) => neckR[i] + 0.0035 * k, outer = (i) => mix(0.092, 0.079, back(i)) * k;
  const under = [];
  for (let j = 0; j < ACROSS; j++) {
    under[j] = Array.from({ length: COLS }, (_, i) => { const r = mix(inner(i), outer(i), j / (ACROSS - 1)), a = angle(i); return height(Math.sin(a) * r, zc + Math.cos(a) * r); });
  }
  for (let i = 0; i < COLS; i++) for (let j = ACROSS - 2; j >= 0; j--) if (!Number.isFinite(under[j][i])) under[j][i] = under[j + 1][i] + 0.001 * k;
  const lies = under.map((row) => smooth(row.map((v) => (Number.isFinite(v) ? v : neck[1] + 0.03 * k)), 8));
  // A point of it: `t` across (0 at the neck, 1 at its outer edge), `lift` off its own surface.
  const at = (i, t, lift = 0, drop = 0) => {
    const a = angle(i), f = t * (ACROSS - 1), j = Math.min(ACROSS - 2, Math.floor(f)), r = mix(inner(i), outer(i), t);
    const stand = (0.004 + 0.012 * back(i)) * (1 - ease(0, 0.75, t)) + 0.0042 * Math.sqrt(Math.max(0, 1 - t ** 6));
    return [Math.sin(a) * r, mix(lies[j][i], lies[j + 1][i], f - j) + stand * k + lift - drop, zc + Math.cos(a) * r];
  };
  const rows = [[0, 0.022], [0, 0.004], [0.05, 0.0008], [0.12, 0], [0.3, 0], [0.5, 0], [0.7, 0], [0.86, 0], [0.95, 0.0006], [1, 0.001], [1, 0.010]];
  // (Its two ends sink into the lapels, so there is no cut edge.)
  const sunk = (i) => 0.006 * k * (1 - ease(0, 0.045, Math.min(i, COLS - 1 - i) / (COLS - 1)));
  const up = () => [0, 1, 0], out = [];
  const add = (name, material, { position, index }, soft) => {
    const own = normalsOf(position, index);
    out.push({ name, material, count: position.length / 3, position, normal: soft ? calm(own, index, 5, 0.35) : own, index: Uint16Array.from(index), ...carriedBy([[gi]], position), uv: null, shape: undefined, delta: null, eyes: null });
  };
  add('collar', 'gi', sheet(rows.length, COLS, (j, i) => at(i, rows[j][0], 0, rows[j][1] * k + sunk(i)), false, up), true);
  for (const [t, name] of [[0.1, 'collar seam'], [0.8, 'collar edge seam']]) add(name, 'selvedge', sheet(3, COLS, (j, i) => at(i, t + (j - 1) * 0.026, 0.0009 * k, sunk(i)), false, up), false);
  return out;
}
