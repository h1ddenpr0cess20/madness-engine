/**
 * Half a minute to show it by, upright: reel.html, photographed by scripts/training-montage/film.mjs. Its scenes are in a chosen order, not dealt, and cut on the beat;
 * he, the page, the scenes and the music are those of the real thing. Words keep to the middle, clear of what the apps lay over the top and the foot.
 */
import '@fontsource-variable/archivo/index.css';
import { look, REST, WORK } from './director.js';
import { createFilm } from './film.js';
import { LIST, MOVES } from './moves.js';
import { clamp, ease, mix } from './util.js';

const BPM = 120, KEEP = 0.075, low = (rect) => ({ ...rect, low: true });
/** A scene of its own: one view of him, in `rect`, drifting `by` degrees. */
const own = (rect, more = {}, by = 10, all = {}) => ({ own: { make: ({ a, t }) => ({ ...all, views: [{ ...a, ...more, round: (more.round ?? a.round) + mix(-by, by, t), rect }] }) } });
const TINY = low({ x: 0.36, y: 0.5, w: 0.28, h: 0.17 }), FULL = low({ x: 0.04, y: 0.31, w: 0.92, h: 0.5 }), KIT = low({ x: 0.06, y: 0.33, w: 0.88, h: 0.47 });
const swing = (from, to, long = 1) => (beat) => mix(from, to, ease(clamp(beat / long)));

/** What there is to see: [move, beats, page, scene, words, more]. */
const SHOTS = [
  ['seatedcat', 4, 'silver', own(TINY, {}, 4), 'You sat all day.', { kind: 'hold', at: (b) => b / 4, size: 0.1 }],
  ['jacks', 4, 'deep', own({ x: 0.04, y: 0.3, w: 0.92, h: 0.52 }, { of: 'face', round: 34, up: 2 }, 5, { panel: false }), 'Get up.', { kind: 'ready', at: () => 0, size: 0.24 }],
  ['jacks', 4, 'sun', own({ x: 0, y: 0.32, w: 1, h: 0.6 }, { up: -16, far: 2.6, fov: 62 }, 12), 'Full Range', { size: 0.29, under: true }],
  ['dbpress', 4, 'sky', { own: WORK.two }, 'Every rep', { size: 0.2 }],
  ['dbcurls', 4, 'lilac', { own: REST.muscle }, 'Feel it here', { size: 0.17, from: 0.4 }],
  ['dbrows', 2, 'leaf', own(KIT, {}, 6), 'Dumbbells', { from: 0 }],
  ['bardeadlifts', 2, 'sun', own({ x: 0, y: 0.32, w: 1, h: 0.58 }, { round: 24, up: -10, far: 3, fov: 56 }, 8), 'Barbell', { from: 0.5 }],
  ['swings', 2, 'deep', own(low({ x: 0.28, y: 0.42, w: 0.44, h: 0.27 }), {}, 6), 'Kettlebell', { from: 0 }],
  ['barpushups', 2, 'silver', own(KIT, { up: 12 }, 6), 'Push-up bars', { from: 0 }],
  ['rollouts', 2, 'sky', own(KIT, {}, 6), 'Ab wheel', { at: swing(0.05, 0.42, 1.8) }],
  ['crushes', 2, 'lilac', own({ x: 0.05, y: 0.33, w: 0.9, h: 0.46 }, { of: 'muscle' }, 14, { panel: true }), 'Gripper', { from: 0 }],
  ['neck', 2, 'leaf', own({ x: 0.1, y: 0.32, w: 0.8, h: 0.46 }, { of: 'bust' }, 7), 'Neck', { at: swing(0.35, 1, 1.6), kind: 'work' }],
  ['chairtwist', 2, 'silver', own(low({ x: 0.2, y: 0.4, w: 0.6, h: 0.36 }), {}, 14), 'Back', { at: swing(0.2, 1, 1.6), kind: 'work' }],
  ['standhip', 2, 'sun', own(FULL, {}, 8), 'Hips', { at: swing(0.35, 1, 1.6), kind: 'work' }],
  ['downdog', 2, 'deep', own(low({ x: 0.06, y: 0.42, w: 0.88, h: 0.34 }), {}, 18), 'Everything', { at: swing(0.5, 1, 1.6), kind: 'work' }],
  ['jumpsquats', 4, 'sky', { own: { ...REST.tunnel, make: (o) => ({ ...REST.tunnel.make(o), effect: 'tunnel' }) } }, 'Never repeats', { size: 0.13, patch: true }],
  ['boxer', 4, 'silver', { own: { ...REST.wheel, make: (o) => { const q = REST.wheel.make(o); return { ...q, middle: [0.5, 0.62] }; } } }, `${LIST.length} moves`, { size: 0.17 }],
  ['burpees', 4, 'sun', own({ x: 0, y: 0.29, w: 1, h: 0.6 }, { up: -20, far: 2.7, fov: 62 }, 16), 'Go.', { size: 0.42, under: true, at: swing(0.6, 0.86, 3.4) }],
  ['childs', 8, 'silver', own(low({ x: 0.33, y: 0.53, w: 0.34, h: 0.12 }), {}, 5), 'Full Range', { kind: 'hold', at: swing(0.7, 1, 5), size: 0.2, say: 'Endless workouts and stretches to follow along with' }],
];
let from = 0;
const SEGS = SHOTS.map(([id, beats, page, set, words, more], i) => { const move = MOVES[id], seg = { kind: 'work', bpm: BPM, beats, at: (from * 60) / BPM, long: (beats * 60) / BPM, block: 1, session: 0, page, seed: 11 + i, move, cycle: move.beats ?? 4, reps: 1, index: 4 + Math.min(3, i >> 2), count: 8, hush: true, held: Boolean(more.at), words, set, more }; from += beats; return seg; });
const LONG = (from * 60) / BPM, at = (t) => SEGS.findLast((s) => s.at <= t + 1e-9) ?? SEGS[0], END = { at: Infinity };
const sessions = { at, session: () => ({ from: 0, long: LONG, segs: SEGS }), next: (s) => SEGS[SEGS.indexOf(s) + 1] ?? END };

/** Every scene is a segment of its own; where in the move he is may be said. */
function direct(seg, beat, { aspect }) {
  const plan = look({ name: 'own', set: seg.set, from: 0, long: seg.beats }, seg, beat, { aspect, side: 1 }), { at: where, from: start } = seg.more, t = where ? where(beat) : start !== undefined ? (start + beat / seg.cycle) % 1 : undefined;
  return { ...plan, trippy: false, scene: `${seg.at}`, views: plan.views.map((v) => (t === undefined || v.at !== undefined ? v : { ...v, at: t })) };
}
const words = { behind: (o) => o.seg.more.under && say(o), front: (o) => !o.seg.more.under && say(o) };
function say({ g, text, sized, W, H, P, seg, beat }) {
  const M = W * KEEP, wide = W - 2 * M, s = sized(seg.words, wide, W * (seg.more.size ?? 0.2), 640, 2), top = H * 0.145; if (seg.more.patch) { g.fillStyle = P.paper; g.fillRect(0, 0, W, H * 0.265); }
  // The words come up as the scene begins, and are there to be read by the second beat.
  const up = seg.kind === 'hold' ? 1 : ease(clamp(beat / 0.35)), y = text(P.ink, seg.words, M, top + s * 0.76 + (1 - up) * s * 0.25, s, { weight: 640, width: wide, lead: 0.95 });
  if (seg.more.say) text(P.ink, seg.more.say, M, y - s * 0.32, W * 0.05, { weight: 480, width: wide * 0.86, lead: 1.2, alpha: ease(clamp((beat - 1) / 1.5)) });
}

const canvas = document.getElementById('page'), k = Math.min(3, globalThis.devicePixelRatio || 1); canvas.width = Math.round(innerWidth * k); canvas.height = Math.round(innerHeight * k);
await Promise.all([480, 500, 640].map((w) => document.fonts.load(`${w} 40px "Archivo Variable"`)));
const film = await createFilm(canvas, { sessions, seconds: LONG, direct, words }); globalThis.film = film;
if (!new URLSearchParams(location.search).has('still')) { const t0 = performance.now(); (function go() { film.draw(((performance.now() - t0) / 1000) % LONG); requestAnimationFrame(go); })(); }
