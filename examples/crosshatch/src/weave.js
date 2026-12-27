/**
 * The threads. Each column of the page, and each row, has a few strands, and each strand is a pencil line held at one end: orange from the bottom, olive
 * and white from the top, teal from the right, violet from the left, and navy in the middle, where they all cross. What he does drives them. They are
 * worked out anew for every picture, from the beat alone, and handed to pencils.js as two tables.
 */
import { SECOND } from './score.js';
import { hash, mix } from './montage.js';

/** Threads in a table, strands to a thread, and how far apart they are in units (a 720th of the page's shorter side). */
export const THREADS = 1024, STRANDS = 4, PITCH = 3;
const LEAD = { navy: 0, violet: 1, olive: 2, white: 3, teal: 4, orange: 5 };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
/** Shot out, held a moment, and let go. */
const reachOf = (age, long) => (age < 0 ? 0 : 1 - (1 - clamp(age / 0.07)) ** 3) * Math.exp(-Math.max(0, age - 0.10) / long);
// (A thread's own numbers, the same for as long as it is on the page.)
const N = 6, own = Array.from({ length: N }, (_, s) => Float32Array.from({ length: THREADS }, (_, i) => hash(i * 1.37 + s * 71.3 + 5))), broad = Float32Array.from({ length: THREADS }, (_, i) => { const a = i / 13, k = Math.floor(a), u = a - k; return mix(hash(k + 900), hash(k + 901), u * u * (3 - 2 * u)); });

export function createWeave() {
  const warp = new Float32Array(THREADS * STRANDS * 4), weft = new Float32Array(THREADS * STRANDS * 4);
  const put = (set, i, s, fixed, free, press, lead) => { const o = (s * THREADS + i) * 4; if (press > set[o + 2]) { set[o] = fixed; set[o + 1] = free; set[o + 2] = press; set[o + 3] = LEAD[lead]; } };
  /**
   * `wide` and `high`: the page in units. `marks`: where things are on it, in units: { x, y (the middle of him), footL, footR, handL, handR } as [x, y].
   * `tide`, 0 to 1: how full the page is of itself, whatever he does. `much` scales what he does to it.
   */
  function weave(score, beat, { wide, high, marks, tide = 0, much = 1, bound = 0, from = 0 }) {
    warp.fill(0); weft.fill(0); const cols = Math.min(THREADS, Math.ceil(wide / PITCH)), rows = Math.min(THREADS, Math.ceil(high / PITCH)), sec = (e) => (beat - e.beat) / SECOND, big = Math.min(wide, high);
    if (much > 0) for (const e of score.between(Math.max(from, beat - 3.2), beat + 1e-6)) {
      const age = sec(e), f = e.force * much;
      if (e.kind === 'kick') { // Orange, up from under his sole.
        const at = marks[`foot${e.foot}`], reach = reachOf(age, 0.60), spread = big * 0.26 * f, gone = Math.min(1, reach * 1.6); if (at && reach > 0.02) for (let i = 0; i < cols; i++) { const x = (i + 0.5) * PITCH - at[0], near = Math.exp(-((x / spread) ** 2)); if (own[(e.id * 5) % N][i] < near * 0.85) put(warp, i, 0, high + 9, high - high * reach * (0.45 + 0.75 * near) * (0.40 + 0.80 * own[(e.id + 2) % N][i]), 0.35 + 0.65 * gone, own[1][i] < 0.86 ? 'orange' : 'olive'); }
      } else if (e.kind === 'snare') { // Teal from the right, violet from the left: from the edge to his hand, and past it.
        const at = marks[`hand${e.hand}`], reach = reachOf(age, 0.48), spread = big * 0.17 * f; if (at && reach > 0.02) { const right = at[0] >= marks.x; for (let i = 0; i < rows; i++) { const y = (i + 0.5) * PITCH - at[1], near = Math.exp(-((y / spread) ** 2)); if (own[(e.id * 5 + 1) % N][i] < near * 0.85) { const long = wide * reach * (0.35 + 0.65 * near) * (0.35 + 0.75 * own[(e.id + 3) % N][i]); put(weft, i, right ? 0 : 1, right ? wide + 9 : -9, right ? wide - long : long, 0.4 + 0.6 * Math.min(1, reach * 1.6), right ? (own[2][i] < 0.9 ? 'teal' : 'white') : own[2][i] < 0.7 ? 'violet' : 'navy'); } } }
      } else if (e.kind === 'pluck') { // One string, let down from the top.
        const at = Math.floor((0.12 + 0.76 * hash(e.id * 1.9)) * cols), fall = 1 - Math.exp(-age / 0.16), hold = Math.exp(-Math.max(0, age - 0.5) / 0.5); for (let j = -1; j <= 1; j++) { const i = at + j, sway = age < 0.8 && j ? Math.sin(age * 70) * Math.exp(-age / 0.2) : 0; if (i >= 0 && i < cols && (j === 0 || Math.sign(sway) === j)) put(warp, i, 1, -9, high * fall * hold * (0.55 + 0.6 * hash(e.id)), j ? 0.5 * Math.abs(sway) : 0.95 * Math.min(1, e.force + 0.2), hash(e.id * 3.1) < 0.35 ? 'orange' : 'olive'); }
      } else if (e.kind === 'tear' || (e.kind === 'crash' && !e.last)) { // Out from him, every way.
        const reach = reachOf(age, 0.7); for (let i = 0; i < cols; i++) { const x = Math.abs((i + 0.5) * PITCH - marks.x) / wide; if (own[3][i] < 0.75) { put(warp, i, 0, high + 9, high - high * reach * (0.75 - x * 0.6) * (0.4 + own[0][i]), 1, 'orange'); put(warp, i, 1, -9, high * reach * (0.6 - 0.4 * x) * (0.3 + own[4][i]), 1, own[1][i] < 0.6 ? 'olive' : 'white'); } }
        for (let i = 0; i < rows; i++) if (own[4][i] < 0.75) { put(weft, i, 0, wide + 9, wide - wide * reach * 0.55 * (0.3 + own[2][i]), 1, 'teal'); put(weft, i, 1, -9, wide * reach * 0.5 * (0.3 + own[5][i]), 1, 'violet'); }
      }
    }
    if (bound > 0) for (const [S, m] of [['handL', 1], ['handR', -1]]) { // By the wrists, to both edges.
      const at = marks[S]; if (!at) continue; const right = at[0] >= marks.x; void m; const pull = 0.5 + 0.5 * score.feel('pull', beat, 0.12); for (let j = -9; j <= 9; j++) { const i = Math.round(at[1] / PITCH) + j, near = 1 - Math.abs(j) / 10; if (i < 0 || i >= rows || own[5][i] > 0.30 + 0.7 * near ** 2) continue; const end = right ? wide + 9 : -9; put(weft, i, 2, mix(end, at[0] + (right ? -6 : 6), Math.min(1, bound * 1.2)), end, (0.55 + 0.45 * near) * pull ** 0.3, right ? (j % 3 ? 'teal' : 'white') : j % 3 ? 'violet' : 'orange'); }
    }
    if (tide > 0) { // The page with nobody on it: the old picture.
      const live = 1 + 0.10 * score.feel('kick', beat, 0.15), cross = 1 + 0.10 * score.feel('snare', beat, 0.15), t = beat / SECOND, here = (s, i, share) => smooth(0, 0.18, share * tide ** 0.8 * 1.15 - own[s][i]);
      for (let i = 0; i < cols; i++) {
        const x = ((i + 0.5) * PITCH) / wide, a = own[2][i], b = own[4][i], c = broad[i], drift = 0.02 * Math.sin(t * 0.7 + i * 0.21), mid = Math.exp(-(((x - 0.56) / 0.27) ** 2));
        put(warp, i, 0, high + 9, high * (1 - (0.10 + 0.30 * smooth(0.0, 0.5, x) * (0.3 + 0.9 * b) + 0.16 * (a > 0.8 ? 1 : 0) + drift) * live), here(0, i, 0.22 + 0.50 * smooth(0.1, 0.9, x) + 0.35 * (c - 0.4)), 'orange');
        const left = 1 - smooth(0.02, 0.62, x); put(warp, i, 1, -9, high * (0.20 + 0.50 * left * (0.35 + 0.9 * a) + drift), here(1, i, 0.12 + 0.68 * left), a < 0.32 + 0.3 * (0.2 - x) ? 'white' : 'olive');
        put(warp, i, 2, high * (0.02 + 0.10 * a), high * (0.62 + 0.36 * b), here(3, i, 0.24 + 0.72 * mid), 'navy');
        put(warp, i, 3, -9, high * (0.12 + 0.55 * smooth(0.62, 1, x) * (0.4 + 0.7 * b)), here(5, i, 0.75 * smooth(0.66, 0.98, x)), a < 0.75 ? 'teal' : 'olive');
      }
      for (let i = 0; i < rows; i++) {
        const y = ((i + 0.5) * PITCH) / high, a = own[1][i], b = own[3][i], c = broad[(i + 400) % THREADS], drift = 0.02 * Math.sin(t * 0.6 + i * 0.27), mid = Math.exp(-(((y - 0.47) / 0.24) ** 2));
        put(weft, i, 0, wide + 9, wide * (1 - (0.14 + 0.26 * (0.2 + b) + 0.12 * (a > 0.86 ? 1 : 0) + drift) * cross), here(0, i, (0.30 + 0.30 * smooth(0.95, 0.3, y) + 0.4 * (c - 0.4)) * (1 - 0.6 * smooth(0.75, 1, y))), 'teal');
        put(weft, i, 1, -9, wide * (0.22 + 0.26 * a + drift), here(2, i, 0.10 + 0.72 * Math.exp(-(((y - 0.66) / 0.16) ** 2))), 'violet');
        put(weft, i, 2, wide * (0.03 + 0.18 * a), wide * (0.66 + 0.30 * b), here(4, i, 0.18 + 0.70 * mid), 'navy');
        put(weft, i, 3, -9, wide * (0.20 + 0.24 * b), here(5, i, 0.50 * smooth(0.55, 0.05, y)), a < 0.4 ? 'white' : 'olive');
      }
    }
    return { warp, weft };
  }
  return { weave };
}
