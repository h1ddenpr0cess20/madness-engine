/**
 * The director. A round is always the same sixteen bars of him, but never the same pictures of it: each part has a few scenes that suit it, and every
 * round is cast from those. The first is directed by hand. A scene gives views (montage.js has what one is) and says how full the page is of threads.
 */
import { clamp01, ease, flip, hash, mix } from './montage.js';
import { BARS, PARTS, ROUND } from './score.js';

const v = (at, look, fov, more = {}) => ({ at, look, fov, roll: 0, x: 0, y: 0, k: 1, ...more });
const around = (a, d, y, look, fov, more) => v([Math.sin(a) * d, y, Math.cos(a) * d], look, fov, more);
/** Each: ({ t (0 to 1), beat (into it), m (which side), tall, seed, cuts }) to { views, effect, tide, ... }. */
export const SCENES = {
  // ——— Alone: small, off to one side, most of the page not drawn on.
  far: ({ t, m, tall }) => ({ views: [around(0.35 + 0.2 * t, 4, 0.9, [0, 0.86, 0], 34, { x: tall ? 0.1 * m : m * mix(0.66, 0.60, t), y: tall ? -0.45 : -0.40, k: tall ? 0.36 : 0.40 })], smoke: 1 }),
  above: ({ t, m, tall }) => ({ views: [v([0.02, 5.2, 0.3], [0, 0.8, 0], 34, { roll: m * mix(0.3, 0.9, t), x: tall ? 0 : m * mix(-0.5, -0.4, t), y: 0.25, k: 0.55 })] }),
  ember: ({ t, m, tall }) => ({ views: [flip(v([-0.36, 1.375, 0.44], [0.0, 1.475, 0.07], 24, { x: tall ? 0 : 0.36, y: -0.10, k: mix(1.05, 1.2, t), aim: 'mouth', roll: 0.06 }), m)], smoke: 1 }),
  eyes: ({ t, m, tall }) => ({ views: [v([m * mix(0.10, 0.02, t), 1.46, 0.62], [0, 1.545, 0.05], 30, { x: tall ? 0 : m * mix(-0.34, -0.30, t), y: 0.02, k: tall ? 0.8 : 1.15, aim: 'eyes' })], smoke: tall ? 0 : 1 }),
  back: ({ t, m, tall }) => ({ views: [v([m * 0.9, 1.75, -2.1], [0, 1.0, 0], 40, { x: tall ? 0 : m * mix(-0.5, -0.38, t), y: -0.1, k: 0.8 })], smoke: 1 }),
  // ——— Walk and rage: what he does, and what it does to the page.
  sole: ({ t, m, tall }) => ({ views: [flip(v([0.30, 0.05, 0.60], [0.10, 0.30, 0.05], 88, { roll: mix(0.16, 0.05, t), x: tall ? 0 : 0.12, y: -0.10, k: tall ? 1.0 : 1.5 }), m)], tide: 0.05 }),
  low: ({ t, m, tall }) => ({ views: [flip(v([mix(0.75, 0.40, ease(t)), 0.35, 1.35], [0, 1.16, 0], 66, { roll: mix(-0.20, 0.06, t), x: tall ? 0 : 0.24, y: tall ? -0.05 : -0.06, k: tall ? 0.95 : 1.35 }), m)], tide: 0.10 }),
  whole: ({ t, m, tall }) => ({ views: [around(m * mix(0.5, 0.2, t), 3.6, 1.05, [0, 0.9, 0], 34, { x: tall ? 0 : m * mix(-0.30, -0.18, t), k: 0.82 })], tide: 0.05 }),
  tiny: ({ t, m, tall }) => ({ views: [around(m * 0.4, 5, 1.2, [0, 0.86, 0], 30, { x: tall ? 0.1 * m : m * mix(-0.35, 0.35, t), y: -0.55, k: 0.42 })] }),
  under: ({ t, m, tall }) => ({ views: [v([m * mix(0.5, -0.1, t), -0.62, mix(0.80, 0.42, t)], [0, 0.62, 0.05], 74, { roll: m * mix(-0.4, 0.3, t), x: tall ? 0 : m * -0.16, k: tall ? 1.1 : 1.65 })], tide: 0.12 }),
  cutup: ({ beat, m, tall, seed, cuts }) => {
    const i = cuts.filter((c) => c <= beat + 1e-6).length, from = [0, ...cuts][i], u = beat - from, s = (seed + i) % 2 ? 1 : -1;
    const list = [v([0.40, 0.04, 1.0], [-0.08, 0.34, 0], 60, { y: -0.45, x: 0.12 }), v([-1.15, 1.30, 1.25], [-0.25, 1.24, 0.1], 44, { x: -0.30, k: 1.1 }), v([0.2, 1.42, 0.70], [0, 1.5, 0.03], 34, { x: 0.34, aim: 'eyes', k: 1.1 }), around(0.5, 3.8, 1.0, [0, 0.9, 0], 34, { x: -0.52, y: -0.2, k: 0.55 }), v([0.7, 0.3, 1.5], [0, 1.1, 0], 64, { roll: -0.2, x: 0.1, k: 1.25 }), v([0.05, 3.0, 0.5], [0, 1.0, 0.05], 44, { roll: 0.5, x: -0.2 })];
    const w = flip(list[(seed + i * 5) % list.length], s * m); return { views: [{ ...w, x: tall ? 0 : w.x, k: w.k * (1 + 0.03 * u) }], cut: i, tide: 0.12 };
  },
  prints: ({ beat, from, m, tall }) => { const now = Math.min(3, Math.floor(beat + 1e-6)), one = (i) => ({ ...around([-0.9, 0.15, 0.7, -0.35][i] * m, 3.4, [1.0, 0.45, 1.2, 0.35][i], [0, 0.9, 0], 36, tall ? { x: m * (i % 2 ? 0.34 : -0.34), y: 0.66 - 0.44 * i, k: 0.36 } : { x: m * (-0.75 + 0.5 * i), y: i % 2 ? 0.10 : -0.12, k: 0.78 }), ...(i < now ? { beat: from + i + 0.98, id: i } : {}) }); return { views: Array.from({ length: now + 1 }, (_, i) => one(i)), cut: now, tide: 0.05 }; },
  three: ({ beat, m, tall }) => ({ views: [v([-0.95, 1.32, 1.05], [-0.22, 1.24, 0.1], 40), v([0.40, 0.04, 1.0], [-0.08, 0.30, 0], 56), v([0.16, 1.45, 0.72], [0, 1.52, 0.03], 32, { aim: 'eyes' })].map((w, i) => ({ ...flip(w, m), ...(tall ? { x: 0, y: 0.62 - 0.62 * i, k: 0.5 } : { x: m * (i - 1) * 0.66, y: [0.20, -0.30, 0.14][i], k: 0.74 }), clip: tall ? [0, i / 3, 1, 1 / 3] : [(m > 0 ? i : 2 - i) / 3, 0, 1 / 3, 1] })).filter((_, i) => beat >= i * 0.999), cut: Math.min(2, Math.floor(beat + 1e-6)), tide: 0.05 }),
  // ——— Tricks.
  // (Twice a beat a picture of him is let go, and falls past the eye.)
  tunnel: ({ t, beat, from, m, tall }) => {
    const count = beat * 2, now = Math.floor(count + 1e-6), into = count - now, k = tall ? 0.22 : 0.30, at = (b, big) => around(m * mix(0.7, -0.6, b / 4), 3.4, 0.55, [0, 0.9, 0], 36, { k: k * big }), LARGE = 3.2, views = [];
    for (let i = 5; i >= 1; i--) if (now - i > -5) views.push({ ...at((now - i) / 2, LARGE), beat: from + (now - i) / 2 + 0.499, id: 't', grow: (1.62 ** (i - 1 + into) * 1.25) / LARGE }); void t; return { views: [...views, at(beat, 1)], tide: 0.04 };
  },
  mirror: ({ t, m, tall }) => ({ views: [flip(v([0.9, 0.55, 1.5], [0, 1.05, 0], 58, { x: mix(tall ? -0.2 : -0.42, tall ? 0.1 : -0.02, ease(t)), k: tall ? 0.7 : 1.05, roll: 0.08 }), m)], effect: 'mirror', tide: 0.16 }),
  hall: ({ t, m, tall }) => ({ views: [flip(v([0.8, 0.3, 1.8], [0, 1.0, 0], 58, { x: tall ? -0.1 : mix(-0.42, -0.30, t), y: -0.1, k: tall ? 0.7 : 0.95 }), m)], effect: 'hall', side: m, tide: 0.04 }),
  wheel: ({ t, m, tall }) => ({ views: [around(m * mix(-0.6, 0.6, t), 3.4, 0.9, [0, 0.9, 0], 36, { y: tall ? 0.26 : 0.52, k: tall ? 0.24 : 0.44 })], effect: 'wheel', tide: 0.10 }),
  // ——— Bound: by the wrists, to both edges of the page.
  strung: ({ t, m, tall }) => ({ views: [v([m * mix(0.12, 0, t), mix(0.95, 1.15, t), mix(3.4, 2.05, ease(t))], [0, 1.08, 0], 36, { y: -0.04, k: tall ? 0.62 : 0.95 })], tide: 0.42 * t ** 1.6, bound: 1 }),
  noose: ({ t, m, tall }) => ({ views: t < 0.5 ? [v([m * 0.3, 3.2, 1.1], [0, 1.15, 0], 44, { k: tall ? 0.6 : 0.95, roll: m * 0.1 })] : [v([m * -0.16, 1.30, mix(1.5, 1.0, t)], [0, 1.44, 0], 42, { k: tall ? 0.8 : 1.05 })], cut: t < 0.5 ? 0 : 1, tide: 0.45 * t ** 1.6, bound: 1 }),
  // ——— Torn: he lets go of it all at once, and the page is the picture it was made after, and he is only where the threads are not.
  tear: ({ t, m, tall }) => ({ views: [v([m * 0.30, 0.72, mix(1.30, 1.75, ease(t))], [0, 1.32, 0], 62, { roll: m * mix(0.10, 0.0, t), y: -0.04, k: tall ? 0.72 : 1.12 })], tide: mix(0.12, 0.35, t) }),
  woven: ({ t, m, tall }) => { const u = ease(clamp01(t * 1.15)); return { views: [v([m * mix(0.05, 0.24, u), 1.50, 0.75], [0, 1.52, 0.02], 34, { x: tall ? 0 : m * mix(0.02, 0.10, u), y: 0.04, k: mix(3.2, tall ? 0.72 : 1.05, u), aim: 'eyes' })], tide: 1, woven: mix(1, 0.94, u) }; },
  wovenWhole: ({ t, m, tall }) => ({ views: [v([m * mix(1.0, 0.4, t), 0.35, 1.8], [0, 1.0, 0], 60, { roll: m * mix(0.12, -0.05, t), y: -0.06, k: tall ? 0.8 : 1.1 })], tide: 1, woven: 1 }),
  flood: ({ t, m, tall }) => ({ views: [flip(v([0.6, 0.25, 1.8], [0, 1.02, 0], 62, { roll: mix(-0.10, 0.06, t), x: tall ? 0 : 0.1, y: -0.08, k: tall ? 0.8 : 1.1 }), m)], tide: 0.92 }),
  // ——— Gone.
  gone: ({ beat, t, m, tall }) => ({ views: [around(0.3, 4, 0.9, [0, 0.86, 0], 34, { x: tall ? 0 : m * -0.02, y: -0.10, k: mix(0.30, 0.28, t) })], tide: 0.9 * Math.exp(-beat / 0.32), smoke: 1, quiet: 1 }),
};
/** Which scenes suit which part: each a way to fill its bars, as [name, bars]. */
const CASTS = {
  alone: [[['far', 2], ['ember', 1], ['eyes', 1]], [['above', 1], ['back', 1], ['eyes', 2]], [['ember', 1], ['far', 2], ['back', 1]], [['back', 2], ['eyes', 1], ['ember', 1]]],
  walk: [[['sole', 1], ['low', 1]], [['whole', 1], ['sole', 1]], [['three', 1], ['tiny', 1]], [['tiny', 1], ['low', 1]]],
  rage: [[['cutup', 1], ['prints', 1], ['tunnel', 1], ['under', 1]], [['low', 1], ['mirror', 1], ['cutup', 1], ['tiny', 1]], [['three', 1], ['hall', 1], ['whole', 1], ['cutup', 1]], [['under', 1], ['wheel', 1], ['cutup', 1], ['prints', 1]]],
  bound: [[['strung', 2]], [['noose', 2]]],
  torn: [[['tear', 1], ['woven', 2]], [['tear', 1], ['wovenWhole', 1], ['flood', 1]], [['tear', 1], ['flood', 1], ['woven', 1]]],
  gone: [[['gone', 1]]],
};

export function createDirector(score) {
  const reels = new Map();
  /** The scenes of round `n`: [{ name, from (in beats), long, seed }]. */
  function reel(n) {
    if (!reels.has(n)) { let bar = n * BARS; const out = []; for (const [part] of PARTS) { const casts = CASTS[part], i = n === 0 && score.seed === 0 ? 0 : (n + score.seed + Math.floor(hash(score.seed * 7 + part.length) * casts.length)) % casts.length; for (const [name, bars] of casts[i]) { out.push({ name, from: bar * 4, long: bars * 4, seed: n * 40 + out.length + score.seed * 13 }); bar += bars; } } reels.set(n, out); if (reels.size > 8) reels.delete(reels.keys().next().value); }
    return reels.get(n);
  }
  return {
    reel, cuts: (rounds = 1) => Array.from({ length: rounds }, (_, n) => reel(n).map((s) => s.from)).flat(),
    plan(beat, { tall = false } = {}) {
      const n = Math.max(0, Math.floor(beat / ROUND + 1e-9)), scenes = reel(n), i = Math.max(0, scenes.findLastIndex((s) => s.from <= beat + 1e-6)), s = scenes[i], into = beat - s.from;
      const made = SCENES[s.name]({ t: clamp01(into / s.long), beat: into, from: s.from, m: i % 2 ? 1 : -1, tall, seed: s.seed, cuts: score.accents(s.from).filter((b) => b < s.long) });
      return { effect: null, tide: 0, woven: 0, smoke: 0, bound: 0, side: 1, ...made, name: s.name, from: s.from, scene: `${n}/${i}`, cut: `${n}/${i}/${made.cut ?? ''}` };
    },
  };
}
