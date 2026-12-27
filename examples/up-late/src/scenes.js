/**
 * The director: for a beat, what he is doing and which views of it are on the page. Each scene is ({ t (0 to 1 through it), b (beats into it), s (the time, seconds), at (the scene in the
 * score), tall }) to { views, clock, dark, jolt, special }. A view is a camera { at, look, fov, roll } and a place { x, y, k }, with a `state` for him; `tall` has other numbers for a page that stands up.
 */
import { clamp, swell } from './him.js';
import { ease, hash, mix } from './montage.js';
import { clockAt, SECOND } from './score.js';

const all = (at, ...kinds) => at.lands.filter((e) => kinds.includes(e.kind)), last = (at, beat, ...kinds) => all(at, ...kinds).findLast((e) => e.beat <= beat + 1e-6), sec = (e) => e.beat * SECOND;
/** What is on, and for how long it has been. */
function set(at, beat) { const c = last(at, beat, 'click') ?? all(at, 'click')[0], off = last(at, beat, 'off'); return { tv: c?.channel ?? 'movie', since: c ? beat * SECOND - sec(c) : 9, ...(off && { off: beat * SECOND - sec(off) }) }; }
/** His hand goes up for each drag, so that it is there on the beat; it burns while he draws on it. */
const drags = (at) => (s) => { let up = 0, burn = 0; for (const e of all(at, 'drag')) { const t = s - sec(e); up = Math.max(up, swell(t, -0.75, 0.75, 1.0, 0.8)); burn = Math.max(burn, swell(t, 0.05, 0.30, 0.60, 0.45)); } return { drag: up, burn }; };
const breaths = (at, more) => all(at, 'out').map((e, i) => ({ born: sec(e), seed: at.seed + i * 1.7, ...more }));
const click = (at) => (s) => all(at, 'click').reduce((v, e) => Math.max(v, swell(s - sec(e), -0.09, 0.09, 0.05, 0.14)), 0);
const sent = (at, beat, name = 'desk') => { let text = ''; for (const e of at.lands) if (e.beat <= beat + 1e-6) { if (e.kind === 'key' && e.key.length === 1) text += e.key; if (e.kind === 'back') text = text.slice(0, -1); } void name; return text; };
/** The key that is going down or coming up: he is on it before it is heard. */
const tapping = (at) => (s) => { const e = all(at, 'key', 'back').reduce((v, q) => (Math.abs(s - sec(q)) < Math.abs(s - (v ? sec(v) : 1e9)) ? q : v), null); if (!e) return {}; const t = s - sec(e); return Math.abs(t) > 0.4 ? {} : { tap: { key: e.key, down: swell(t, -0.09, 0.08, 0.05, 0.10) } }; };

// ———————————————————————————————————————————————— what he is doing
const couch = ({ at, beat, s }, more) => { const f = drags(at), c = click(at), then = (q) => ({ ...f(q), click: c(q) }); return { act: 'tv', s, lamp: 0.42, ...set(at, beat), ...then(s), then, out: breaths(at), id: `c${at.from}`, ...more }; };
const floor = ({ at, beat, s }, more) => { const f = drags(at), then = (q) => ({ ...f(q), flick: all(at, 'flick').reduce((v, e) => Math.max(v, swell(q - sec(e), -0.10, 0.08, 0.02, 0.18)), 0) }); return { act: 'floor', s, lamp: 0.42, ...set(at, beat), ...then(s), then, id: `f${at.from}`, ...more }; };
const desk = ({ at, beat, s }, more) => { const then = tapping(at); return { act: 'desk', s, lamp: 0.40, ...then(s), then, pc: { text: sent(at, beat), clock: `${clockAt(beat)} AM` }, id: `d${at.from}`, ...more }; };
const bed = ({ at, s }, more) => { const then = (q) => { const T = all(at, 'toss').map(sec), was = T.findLast((v) => v <= q + 1e-4), next = T.find((v) => v > q); const up = was === undefined ? 9 : q - was; return { up: up > 1.02 && next !== undefined ? q - next : up, air: 0.98, wait: 0.42 }; }; return { act: 'ball', s, lamp: 0.85, ...then(s), then, id: `b${at.from}`, ...more }; };
const cold = ({ at, s }, more) => { const then = (q) => { let open = 0; for (const e of all(at, 'door')) open = ease(clamp((q - sec(e) + 0.05) / 0.50)); for (const e of all(at, 'shut')) if (q > sec(e) - 0.42) open = 1 - ease(clamp((q - sec(e) + 0.42) / 0.42)); return { open, sigh: 0 }; }; return { act: 'fridge', s, lamp: 0.26, ...then(s), then, id: `r${at.from}`, ...more }; };
const standing = ({ at, s }, more) => { const f = drags(at), then = (q) => { const g = f(q), puff = all(at, 'out', 'ring').reduce((v, e) => Math.max(v, swell(q - sec(e), -0.10, 0.10, e.kind === 'ring' ? 0.12 : 0.8, 0.2)), 0); return { ...g, puff }; }; return { act: 'stand', s, lamp: 1, ...then(s), then, out: breaths(at), id: `s${at.from}`, ...more }; };
/** The lighter: two sparks that come to nothing, a flame, and the lid. */
const strike = ({ at, s }, more) => {
  const light = all(at, 'light')[0], snap = all(at, 'snap')[0], L = light ? sec(light) : 1e9, S = snap ? sec(snap) : 1e9, flame = s < L || s >= S ? 0 : clamp((s - L) / 0.10) * (1 - 0.25 * swell(s - L, 0.5, 0.2, 0.3, 0.2));
  const spark = all(at, 'spark').some((e) => s >= sec(e) - 1e-4 && s - sec(e) < 0.13), then = (q) => ({ near: 1 - ease(clamp((q - S - 0.1) / 0.9)), snap: clamp((q - S + 0.10) / 0.08), burn: q > L ? swell(q - L, 0.55, 0.25, 0.7, 0.6) : 0 });
  return { act: 'strike', s, lamp: 0.05, ...then(s), then, flame: spark ? 0.34 : flame, unlit: s < L + 0.55, litAt: L + 0.55, id: `k${at.from}`, ...more };
};

/** One view: a camera and a place. */
const FACE = { at: [0.40, 0.03, 0.86], look: [0.02, 0.01, 0.03], fov: 28, on: 'head' };
const PLAN = { at: [0, 3.25, 0.03], look: [0, 0.3, 0], fov: 42 };
/** How far the picture in the television has come out: from the room he is in, to the room he is watching. */
const BEHIND = { at: [-0.62, 1.24, -1.62], look: [-0.62, 1.24, 0], fov: 46, x: -0.06, y: 0.08, k: 1.25, tall: { k: 0.80, x: 0.22, y: 0 } };

export const DIRECT = {
  // Nothing. Then not quite nothing.
  spark: (c) => { const { t, b } = c, st = strike(c), near = b >= 4 || c.short; return { views: [!near ? { state: st, at: [0.55, 1.36, 1.35], look: [-0.02, 1.40, 0.12], fov: 30, x: 0.34, y: -0.10, k: 0.55, tall: { x: 0.1 } } : { state: st, at: [mix(0.24, 0.18, t), 1.375, mix(0.90, 0.78, t)], look: [-0.015, 1.390, 0.10], fov: 32, roll: -0.05, x: -0.16, y: 0.02, k: 1.08, tall: { x: 0, k: 0.8 } }], dark: near ? 0.35 : 0.7 }; },
  // He is very small, and so is the television.
  corner: (c) => ({ views: [{ state: couch(c), at: [-3.6, 1.15, 0.80 + 0.12 * c.t], look: [0, 0.80, 1.20], fov: 34, x: -0.42, y: -0.52, k: 0.42, tall: { x: c.short ? -0.02 : -0.12, y: c.short ? -0.22 : -0.55, k: c.short ? 0.31 : 0.30 } }], clock: true }),
  face: (c) => ({ views: [{ state: couch(c, { lamp: 0.25 }), ...FACE, at: [mix(-0.34, -0.26, c.t), 0.0, mix(0.80, 0.70, c.t)], roll: -0.05, x: 0.26, y: -0.05, k: 1.05, tall: { x: 0.04, k: 0.62 } }] }),
  // On every beat: his thumb, his eye, what is on, and himself from in there.
  flip: (c) => { const i = Math.min(3, Math.floor(c.b)), st = couch(c); return { views: [[
    { state: st, at: [0.62, 0.98, 0.90], look: [0.20, 0.69, 0.34], fov: 26, roll: 0.10, x: -0.1, k: 1.05, tall: { k: 0.6 } },
    { state: { ...st, lamp: 0.2 }, on: 'head', at: [0.12, 0.01, 0.46], look: [0.034, 0.003, 0.05], fov: 17, x: 0.05, y: 0, k: 1, tall: { k: 0.55 } },
    { state: st, at: [-0.42, 0.62, 1.10], look: [0, 0.82, 2.3], fov: 44, roll: -0.09, x: 0.12, y: 0.04, k: 1.05, tall: { k: 0.62 } },
    { state: st, at: [0.62, 0.52, 1.62], look: [-0.10, 0.90, 0], fov: 46, roll: 0.09, x: 0.02, k: 1.1, tall: { k: 0.66 } },
  ][i]] }; },
  // It takes him a bar to write it. It takes half of one to think better of it.
  desk: (c) => { const { b, t } = c, st = desk(c), z = t * 0.06; return { views: [b < 1.5 ? { state: st, at: [mix(2.6, 2.5, t), 1.45, 1.1], look: [0, 0.95, 0.35], fov: 30, x: 0.30, y: -0.16, k: 0.72, tall: { x: 0.05, k: 0.42 } }
    : b < 3 ? { state: st, at: [-0.36, 1.06, 0.62], look: [0.045, 0.765, 0.42], fov: 34, roll: -0.10, x: 0, k: 1.05, tall: { k: 0.6 } }
      : b < 6 ? { state: { ...st, alone: false }, at: [0.03, 1.050, 0.395 + z], look: [0, 1.043, 0.735], fov: 46, roll: 0.02, k: 1.0, tall: { k: 0.42 } }
        : { state: st, at: [-0.10, 1.09, 0.70], look: [0.03, 1.165, 0.12], fov: 44, roll: 0.05, x: 0.12, y: -0.02, k: 1, tall: { k: 0.62, x: 0.06 } }] }; },
  droste: (c) => ({ views: [], special: 'droste', turns: c.t * 2, view: { state: couch(c, { lamp: 0.75, smoke: 1.3 }), ...BEHIND } }),
  // Straight down. The ball comes all the way up.
  ball: (c) => { const st = bed(c); return { views: [c.b < 4 ? { state: st, ...PLAN, roll: mix(-0.32, -0.20, c.t), x: 0.16, y: -0.02, k: 0.95, tall: { x: 0, k: 0.86 } } : { state: st, at: [mix(-0.16, -0.20, c.t), 1.90, -0.30], look: [-0.10, 0.45, -0.33], fov: 52, roll: mix(0.42, 0.62, c.t), x: -0.06, k: 1, tall: { k: 0.8 } }] }; },
  fridge: (c) => { const { b, t } = c, st = cold(c); return { views: [b < 1.9 || b >= 6.3 ? { state: st, at: [1.35, 1.25, -1.55], look: [-0.04, 0.98, 0.45], fov: 40, x: b < 6 ? -0.36 : 0.30, y: -0.10, k: 0.80, tall: { x: 0, k: 0.52 } }
    : b < 4.6 ? { state: st, at: [mix(0.10, 0.06, t), 1.47, 1.12], look: [0.10, 1.41, 0], fov: 60, roll: 0.03, x: 0.05, k: 1, tall: { x: 0.22, k: 0.66 } }
      : { state: st, on: 'head', at: [0.13, -0.10, 0.62], look: [0.0, 0.02, 0.03], fov: 34, roll: -0.08, x: -0.24, k: 1, tall: { x: 0, k: 0.62 } }], dark: st.open < 0.05 ? 0.55 : 0 }; },
  // They come right past.
  rings: (c) => ({ views: [{ state: standing(c, { out: [], smoke: 1.5, loops: all(c.at, 'ring').map((e, i) => ({ born: sec(e), seed: i + 1.3, speed: 1.05, size: 0.022, grow: 0.30, life: 4.2 })) }), on: 'head', at: [0.03, -0.07, mix(1.15, 0.95, c.t)], look: [0, -0.045, 0.1], fov: 50, roll: 0.10 * Math.sin(c.s * 0.6), k: 1, tall: { k: 0.7 } }] }),
  low: (c) => ({ views: [{ state: floor(c), at: [0.50, 0.09, 1.92], look: [-0.04, 0.60, 0.70], fov: 52, roll: -0.12, x: -0.08, y: -0.02, k: 1.15, tall: { k: 0.66 } }] }),
  // One breath, seen as a doctor would show it to you.
  mirror: (c) => { const q = c.s * 0.10; return { special: 'mirror', views: [{ state: standing(c, { back: 0.6, smoke: 1.5 }), on: 'head', at: [0.95 * Math.cos(q) + 0.1, 0.0, 0.62], look: [0, -0.015, 0.14], fov: 38, x: mix(-0.10, -0.20, c.t), k: 1.05, tall: { k: 0.62, x: mix(-0.34, -0.46, c.t) } }] }; },
  // Everywhere he could be, he is.
  three: (c) => ({ clock: true, views: [
    { state: couch(c, { id: `c3${c.at.from}`, bare: true }), at: [-0.95, 0.95, 2.45], look: [0, 0.60, 0.25], fov: 36, x: -0.58, y: 0.34, k: 0.62, tall: { x: -0.1, y: 0.62, k: 0.30 } },
    { state: desk(c, { id: `d3${c.at.from}` }), at: [2.3, 1.4, 1.35], look: [0, 0.80, 0.35], fov: 36, x: 0.0, y: -0.42, k: 0.58, tall: { x: 0.10, y: 0.02, k: 0.30 } },
    { state: bed(c, { up: 9, lamp: 0.6 }), ...PLAN, roll: 0.5, x: 0.64, y: 0.22, k: 0.62, tall: { x: 0, y: -0.58, k: 0.34 } },
  ].slice(0, 1 + Math.min(2, Math.floor(c.b))) }),
  cutup: (c) => { const i = Math.min(7, Math.floor(c.b * 2)), m = c.at.side; return { views: [[
    () => ({ state: couch(c, { lamp: 0.2 }), on: 'head', at: [0.12 * m, -0.02, 0.44], look: [0.03 * m, 0, 0.05], fov: 18, k: 1, tall: { k: 0.55 } }),
    () => ({ state: desk(c), at: [0.42, 0.93, 0.70], look: [0.02, 0.775, 0.44], fov: 24, roll: 0.16, k: 1.1, tall: { k: 0.6 } }),
    () => ({ state: bed(c), at: [-0.10, 2.05, -0.20], look: [-0.12, 0.4, -0.30], fov: 58, roll: -0.5, k: 1, tall: { k: 0.8 } }),
    () => ({ state: couch(c), at: [0.10, 0.76, 1.42], look: [0, 0.80, 2.3], fov: 32, roll: -0.05, k: 1, tall: { k: 0.55 } }),
    () => ({ state: cold(c), at: [0.10, 1.47, 1.12], look: [0.10, 1.40, 0], fov: 62, k: 1, tall: { k: 0.72 } }),
    () => ({ state: strike(c, { lamp: 0.05, unlit: true }), at: [-0.32, 1.38, 0.66], look: [-0.01, 1.41, 0.12], fov: 32, roll: 0.10, k: 1.1, tall: { k: 0.7 } }),
    () => ({ state: desk(c), at: [0.12, 1.08, 0.70], look: [0.03, 1.160, 0.12], fov: 40, roll: -0.12, k: 1, tall: { k: 0.62 } }),
    () => ({ state: floor(c), at: [0.05, 0.12, 2.1], look: [0, 0.60, 0.7], fov: 54, roll: -0.12, k: 1.15, tall: { k: 0.66 } }),
  ][i]()] }; },
  smoke: (c) => ({ views: [{ state: couch(c, { smoke: 1.3 }), ...FACE, at: [mix(0.72, 0.58, c.t) * c.at.side, 0.02, 0.62], look: [0, -0.03, 0.10], fov: 32, x: -0.24 * c.at.side, k: 1, tall: { x: 0, k: 0.62 } }] }),
  slump: (c) => ({ views: [{ state: desk(c, (({ from, to }, taps) => { const then = (q) => ({ ...taps(q), slump: ease(clamp((q / SECOND - from) / (to - from) * 3)) }); return { ...then(c.s), then, id: `u${from}` }; })(c.at, tapping(c.at))), at: [-1.05, 1.12, 1.05], look: [0, 1.04, 0.15], fov: 32, roll: 0.06, x: 0.20, k: 1, tall: { k: 0.6, x: 0 } }] }),
  // The coal, as big as a house; then him, and he breathes it all out at you.
  hush: (c) => { const { b, t } = c; return { dark: 0.4, views: [b < 4.6 ? { state: standing(c, { lamp: 0.22, smoke: 1.2 }), on: 'mouth', at: [mix(0.30, 0.25, t), -0.03, 0.17], look: [-0.02, -0.004, 0.030], fov: 30, x: mix(0.02, 0.06, t), y: -0.06, k: 1, tall: { x: -0.1, k: 0.66 } }
    : { state: standing(c, { lamp: 1, back: 0.35, smoke: 1.6, out: breaths(c.at, { force: 1.25 }) }), on: 'head', at: [-0.10, -0.06, mix(1.15, 0.92, t)], look: [0, -0.04, 0.10], fov: 34, x: 0.10, y: 0, k: 1, tall: { x: 0, k: 0.62 } }] }; },
  // And off.
  out: (c) => { const { b } = c, long = c.at.to - c.at.from, off = last(c.at, c.beat, 'off'), st = couch(c, { sink: 1, nod: 0.6, id: `o${c.at.from}` }); return { clock: b < long - 1, dark: off ? 0.75 : 0, views: [{ state: { ...st, lamp: off ? 0.05 : 0.34 }, at: [-3.6, 1.15, 0.85], look: [0, 0.80, 1.20], fov: 34, x: 0.36, y: -0.50, k: 0.36, tall: { x: 0.0, y: c.short ? -0.22 : -0.5, k: c.short ? 0.34 : 0.28 } }], fade: clamp((b - long + 1.4) / 0.9) }; },
};
/** Where a scene cuts within itself, beats. */
export const INNER = { spark: [4], flip: [1, 2, 3], desk: [1.5, 3, 6], ball: [4], fridge: [1.9, 4.6, 6.3], three: [1, 2], cutup: [0.5, 1, 1.5, 2, 2.5, 3, 3.5], hush: [4.6] };

/** What is on the page at `beat`. */
export function plan(score, beat, { tall = false } = {}) {
  const at = score.sceneAt(beat), b = beat - at.from, made = DIRECT[at.name]({ at, beat, b, s: beat * SECOND, t: clamp(b / (at.to - at.from)), tall, short: score.cut === 'reel' }), stand = (v) => (tall && v.tall ? { ...v, ...v.tall } : v);
  // (No camera of his is quite still.)
  const drift = (v, i) => { const q = beat * 0.21 + i * 2.1; return { ...v, x: (v.x ?? 0) + 0.006 * Math.sin(q), y: (v.y ?? 0) + 0.006 * Math.cos(q * 0.83), k: v.k ?? 1, roll: (v.roll ?? 0) + 0.006 * Math.sin(q * 0.7) }; };
  return { ...made, at, views: made.views.map((v, i) => drift(stand(v), i)), ...(made.view && { view: stand(made.view) }) };
}
/** Before anything has been pressed: he is there, and he can wait. */
export const waiting = (wall, tall) => ({ at: null, clock: true, views: [{ state: { act: 'tv', s: wall, lamp: 0.42, tv: 'movie', since: 9, id: 'wait' }, at: [-1.75, 0.98, 1.9], look: [0, 0.72, 0.2], fov: 38, x: tall ? 0 : 0.24, y: -0.08, k: tall ? 0.58 : 0.85 }] });
export { hash };
