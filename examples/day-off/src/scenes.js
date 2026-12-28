/**
 * The director: for a beat, what he is doing and which views of it are on the page. Each scene is ({ t (0 to 1 through it), b (beats into it), beat, at (the scene in the score) }) to
 * { views, page, ... }. A view is a camera { at, look, fov, roll } and a place { x, y, k } with a `state` for him; `tall` has other numbers for a page that stands up. `on` a bone: the camera goes with it.
 */
import { SECOND, STRIDE, smooth, swell } from './captain.js';
import { ease, mix } from './montage.js';
import { WASHER } from './things.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** The papers he is drawn on: what color, and how much of its own weave is in it. */
export const PAGES = { gray: ['#9c9b96', 0], slate: ['#67717f', 0], dusk: ['#5d5972', 0], midnight: ['#343a56', 0], kraft: ['#a98c66', 0], cream: ['#ddd2ba', 0], dusty: ['#57545c', 0.55] };

/** Where the blade is, on its way down the glass: a stripe to a beat, from the top. Upright there are two stripes, longer, and two strokes to each. */
const GLASS = { at: [0, 1.55, 1.92], look: [0, 1.55, 0], fov: 46 }, WIDE = { stripes: [-0.725, -0.242, 0.242, 0.725], high: 2.12, low: 0.98 }, TALL = { stripes: [-0.25, 0.25], high: 2.40, low: 0.72 };
export function wiping(b, tall = false) {
  const { stripes, high, low } = tall ? TALL : WIDE, n = stripes.length, per = 4 / n, i = clamp(Math.floor((b - 1) / per), 0, n - 1), into = b - 1 - i * per, stroke = clamp(Math.floor(into), 0, per - 1), down = b < 1 ? 0 : (stroke + ease(clamp((into - stroke) / 0.80))) / per, back = i < n - 1 ? smooth(per - 0.18, per, into) : 0;
  return { n, i: b < 1 ? -1 : i, x: mix(stripes[i], stripes[Math.min(n - 1, i + 1)], back), y: mix(mix(high, low, down), high, back), rest: smooth(5.0, 5.9, b), at: down };
}

const WHEEL = (n, turn, far, k, tall, aspect, view) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * 2 * Math.PI; return { ...view, roll: -a, x: (far * Math.sin(a)) / (tall ? 1 : aspect), y: far * Math.cos(a) * (tall ? aspect : 1), k, tall: {} }; });

export const DIRECT = {
  // He is very small, and there are a great many dishes.
  stare: ({ t, b }) => ({ views: [{ state: { act: 'stare', b, look: smooth(1.5, 3, b), sigh: swell(b, 5.4, 0.9, 0.5, 1) }, at: [mix(1.3, 1.0, t), 1.5, 6], look: [0.75, 1, 0], fov: 32, x: mix(0.40, 0.36, t), y: -0.40, k: 0.50, tall: { x: 0, y: -0.45, k: 0.36 } }] }),
  // What he sees.
  scrub: ({ t, b }) => ({ views: [{ state: { act: 'dishes', b }, at: [mix(-0.16, -0.08, t), 1.86, 0.30], look: [-0.06, 1.20, 0.46], fov: 40, roll: mix(0.20, 0.08, t), x: -0.16, y: 0, k: 1.05, tall: { x: 0, k: 0.62 } }] }),
  tower: ({ t, b }) => ({ views: [{ state: { act: 'dishes', b, sway: 1.3 }, light: [-0.4, 0.15, 0.85], at: [mix(0.98, 0.86, t), 0.98, 1.30], look: [0.22, 1.60, 0.42], fov: 62, roll: mix(-0.16, -0.08, t), x: 0.02, y: 0.02, k: 1.1, tall: { k: 0.7 } }] }),
  shine: ({ t, b }) => ({ views: [{ state: { act: 'dishes', b, shine: smooth(0, 0.95, b), alone: true }, at: [mix(-1.02, -0.96, t), 1.62, mix(0.10, 0.20, t)], look: [0.0, 1.58, 0.24], fov: 38, roll: -0.04, x: -0.12, y: 0, k: 1, tall: { x: 0, k: 0.62 } }], ting: { thing: 'dish', d: [0, 0.10, -0.02], size: 0.16 } }),
  // Where he has been, the page is clean.
  stripes: ({ t, b, tall }) => ({ wipe: true, views: [{ state: { act: 'vacuum', b, far: (tall ? -2.90 : -3.95) + STRIDE * b, gone: b }, at: [-6, 1.15, 0], look: [0, 1.0, 0], fov: 25, x: 0, y: mix(-0.10, -0.10, t), k: 1, tall: { k: 0.6, y: -0.1 } }] }),
  // What the dust sees.
  nozzle: ({ t, b }) => ({ views: [{ state: { act: 'vacuum', b }, at: [mix(-0.30, -0.40, t), 0.05, 1.42], look: [-0.14, 0.78, 0.20], fov: 80, roll: mix(0.12, 0.03, t), x: 0.10, y: -0.02, k: 1.28, tall: { x: 0, k: 0.75 } }] }),
  // The cat has not noticed.
  couch: ({ t, b }) => { const state = { act: 'couch', b }; return { views: [b < 5 ? { state, at: [mix(1.0, 0.7, t), 0.75, 5.2], look: [0.25, 1.52, 0.1], fov: 40, roll: 0.02, x: mix(-0.16, -0.10, t), y: 0.02, k: 1, tall: { x: 0, k: 0.68 } }
    : { state, at: [mix(0.75, 0.86, t), 3.05, 1.25], look: [0.62, 2.93, -0.25], fov: 34, x: 0.14, y: -0.10, k: 1, tall: { x: -0.30, k: 0.50 } }] }; },
  // Only the ends of things.
  bits: ({ b }) => { const i = Math.min(3, Math.floor(b)); return { cut: i, steam: i === 1, views: [[
    { state: { act: 'dishes', b }, at: [0.25, 1.52, 0.80], look: [-0.05, 1.24, 0.46], fov: 34, roll: -0.14, x: -0.12, k: 1, tall: { k: 0.6 } },
    { state: { act: 'iron', b }, at: [-0.85, 1.12, 1.10], look: [-0.04, 1.06, 0.48], fov: 36, roll: 0.08, x: 0.24, k: 1, tall: { x: 0, k: 0.6 } },
    { state: { act: 'dust', b, alone: true }, at: [-0.80, 1.75, 1.05], look: [-0.16, 1.58, 0.45], fov: 40, roll: -0.10, x: -0.20, k: 1, tall: { x: 0, k: 0.62 } },
    { state: { act: 'wash', b, spin: b / 4 }, on: 'head', at: [0.10, 0.03, 0.62], look: [0.0, 0.035, 0.05], fov: 22, roll: 0.06, x: 0.02, k: 1, tall: { k: 0.6 } },
  ][i]] }; },
  wash: ({ t, b, beat }) => ({ views: [{ state: { act: 'wash', b, spin: beat / 6, shake: 0.5, look: 0 }, at: [mix(0.30, 0.12, t), 0.72, 3.6], look: [0, 0.80, 0.2], fov: 38, x: mix(-0.40, -0.34, t), y: -0.06, k: 0.98, tall: { x: 0, k: 0.55 } }] }),
  // It is very nearly done.
  whirl: ({ t, b, beat, tall, aspect }) => { const spin = beat / 6, big = mix(0.30, 0.40, ease(t)) * (tall ? 0.56 : 1); return { views: [
    ...WHEEL(6, -t * 1.1, tall ? 0.65 : 0.68, tall ? 0.22 : 0.42, tall, aspect, { state: { act: 'dust', b, alone: true }, at: [-3.4, 1.15, 1.5], look: [0, 1.02, 0.1], fov: 36 }),
    { state: { act: 'wash', b: 0, spin }, clip: big * 1.03, at: [0, WASHER.door[0], 3], look: [0, WASHER.door[0], 0], fov: 9, roll: 0, x: 0, y: 0, k: (big * 1.11) / (WASHER.door[1] / (2.69 * Math.tan((4.5 * Math.PI) / 180))), tall: {} },
  ] }; },
  // Two flicks to the beat, and it is a big place.
  world: ({ t, b }) => ({ dusting: true, views: [b < 4 ? { state: { act: 'dust', b, turn: 2.55 }, at: [-9.5, 1.6, 1.6], look: [0, 1.25, 1.6], fov: 32, roll: mix(-0.10, 0.02, t * 2), x: 0.16, y: -0.04, k: 0.86, tall: { x: 0.2, k: 0.46 } }
    : { state: { act: 'dust', b, turn: 2.55 }, at: [-1.75, mix(1.75, 1.62, t), 0.10], look: [-0.10, 1.46, 0.42], fov: 44, roll: 0.10, x: 0.10, y: 0, k: 1, tall: { x: 0, k: 0.62 } }] }),
  window: ({ b, tall }) => { const w = wiping(b, tall); return { suds: w, views: [{ state: { act: 'window', b, x: w.x, y: w.y, rest: w.rest, look: swell(b, 6.2, 0.4, 0.8, 0.5) }, ...GLASS, x: 0, y: 0, k: 1, still: true, tall: { k: 0.62 } }] }; },
  iron: ({ t, b }) => { const state = { act: 'iron', b }; return { steam: true, views: [b < 4 ? { state, at: [mix(-1.6, -1.45, t), 1.30, 2.9], look: [0, 1.03, 0.35], fov: 36, x: 0.30, y: -0.04, k: 0.92, tall: { x: 0.05, k: 0.56 } }
    : { state, at: [mix(1.35, 1.25, t), 1.10, 1.25], look: [0.02, 1.22, 0.30], fov: 44, roll: mix(0.08, 0.02, t * 2 - 1), x: -0.18, k: 1, tall: { x: 0, k: 0.6 } }] }; },
  // Whoever has the other end is very good at it.
  fold: ({ t, b }) => { const near = smooth(4.4, 6, b), wall = 1.5; return { mirror: true, views: [{ state: { act: 'fold', b, near, wall }, at: [-4.6, mix(2.5, 2.1, t), wall], look: [0, 1.02, wall], fov: 32, x: 0, y: -0.02, k: mix(1.0, 1.12, near), still: true, tall: { k: 0.50 } }] }; },
  bulb: ({ t, b }) => { const lit = b >= 4 ? 1 : 0; return { lit: lit ? 1 : 0, page: lit ? 'cream' : 'midnight', since: b - 4, views: [!lit ? { state: { act: 'bulb', b, lit }, at: [mix(0.75, 0.62, t), 1.25, 2.6], look: [-0.05, 1.70, 0.1], fov: 42, roll: -0.05, x: 0.16, y: 0, k: 1, tall: { x: 0, k: 0.6 } }
    : { state: { act: 'bulb', b, lit, done: smooth(5.4, 6.8, b) }, at: [0.4, 2.0, 6.2], look: [-0.05, 1.45, 0], fov: 32, x: mix(0.03, 0.0, t), y: 0.08, k: 0.86, tall: { k: 0.5 } }] }; },
  // Out it goes.
  trash: ({ t, b, tall }) => ({ ting: b > 5 ? { page: tall ? [0.30, 0.52] : [0.30, 0.72], size: tall ? 0.09 : 0.055 } : null, views: [b < 3.6 ? { state: { act: 'trash', b, t: b - 3 }, at: [mix(-1.0, -0.8, t), 0.75, 3.7], look: [-0.10, 1.12, 0.1], fov: 42, roll: 0.03, x: -0.18, y: 0, k: 1, tall: { x: 0, k: 0.62 } }
    : { state: { act: 'trash', b, t: b - 3 }, at: [0.5, 1.2, 9], look: [0, 1.0, 0], fov: 26, x: -0.30, y: -0.62, k: 0.36, tall: { x: -0.1, y: -0.30, k: 0.3 } }] }),
  rest: ({ t, b }) => ({ fade: smooth(10.9, 11.95, b), views: [b < 4 ? { state: { act: 'rest', b, sip: swell(b, 1.8, 0.8, 0.5, 0.8) }, at: [mix(0.75, 0.62, t), 1.10, 2.6], look: [0.05, 0.74, 0.1], fov: 40, x: 0.04, y: 0.07, k: 0.92, tall: { x: 0.06, k: 0.48 } }
    : { state: { act: 'rest', b, heard: swell(b, 5.15, 0.35, 1.6, 1.4) + 0.75 * swell(b, 8.2, 0.4, 9, 1) }, at: [0.9, 1.2, 6.5], look: [0, 0.6, 0], fov: 30, x: mix(-0.44, -0.40, t), y: -0.52, k: 0.38, tall: { x: 0, y: -0.5, k: 0.32 } }] }),
};
/** Where a scene cuts within itself, beats. */
export const INNER = { couch: [5], bits: [1, 2, 3], world: [4], iron: [4], bulb: [4], trash: [3.6], rest: [4] };

/** What is on the page at `beat`. */
export function plan(score, beat, aspect = 16 / 9) {
  const tall = aspect < 1, at = score.sceneAt(beat), b = beat - at.from, made = DIRECT[at.name]({ at, beat, b, t: clamp(b / (at.to - at.from)), tall, aspect });
  // (Nobody who holds a camera at this hour is quite still.)
  const views = made.views.map((v, i) => { const w = tall ? { ...v, ...v.tall } : v, q = beat * 0.23 + i * 2.1, by = v.still || made.views.length > 2 ? 0 : 1; return { ...w, k: w.k ?? 1, x: (w.x ?? 0) + 0.006 * by * Math.sin(q), y: (w.y ?? 0) + 0.007 * by * Math.cos(q * 0.83), roll: (w.roll ?? 0) + 0.006 * by * Math.sin(q * 0.7) }; });
  // (He may be turned about, left for right. The world may not.)
  return { ...made, at, side: at.name === 'world' ? 1 : at.side, page: made.page ?? at.page, views };
}
/** Before anything has been pressed: he can wait. So can they. */
export const waiting = (wall, aspect) => ({ at: null, side: 1, page: 'dusk', views: [{ state: { act: 'stare', b: wall / SECOND, look: 0.6 + 0.4 * Math.sin(wall * 0.3) }, at: [1.1, 1.4, 5.4], look: [0.6, 1.0, 0], fov: 34, x: aspect < 1 ? 0 : 0.10, y: -0.06, k: aspect < 1 ? 0.5 : 0.82 }] });
