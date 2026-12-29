/**
 * What is on the page. While he works there is always a whole man on it to follow, seen from where the move is best seen; the cuts are round him,
 * and never in the middle of a repetition. While you rest, anything may happen.
 *
 * `plan(seg, beat, ...)` is worked out from the segment and the beat alone: { views, effect, scene, from, long, words, ... }. A view is
 * { round, up (degrees), roll, fov, far, rect, of ('all', 'muscle', 'face' or 'hands'), at (where in the move; now, unless said), flat }.
 */
import { clamp, ease, hash, mix, pick } from './util.js';

/** Where he stands on the page, and where the words are. */
export function layout(aspect) {
  const tall = aspect < 0.95;
  return tall ? { tall, man: { x: 0.08, y: 0.29, w: 0.84, h: 0.55, low: true }, all: { x: 0.04, y: 0.26, w: 0.92, h: 0.64 } }
    : { tall, man: { x: 0.36, y: 0.1, w: 0.56, h: 0.78, low: true }, all: { x: 0.03, y: 0.08, w: 0.94, h: 0.82 } };
}
const part = ({ x, y, w, h }, u, v, a, b, low = true) => ({ x: x + w * u, y: y + h * v, w: w * a, h: h * b, low });

/** Whether what works most can be seen close up: not what he sits on, nor a middle that is behind his knees. */
const shown = (move) => { const most = Object.entries(move.works).sort((p, q) => q[1] - p[1])[0]?.[0]; return Boolean(most) && !['glutes', 'hipflexors', 'adductors'].includes(most) && !(move.place === 'seat' && ['abs', 'obliques', 'lowerback'].includes(most)); };
/** Where a close-up is taken from: past the plates of a barbell, which hide him from the side, and from behind for what is behind. */
const BEHIND = ['hams', 'glutes', 'lowerback', 'upperback', 'lats', 'traps'], close = (a, move) => (move?.kit !== 'barbell' ? a.round : BEHIND.includes(Object.entries(move.works).sort((p, q) => q[1] - p[1])[0][0]) ? 148 : 30);
/** Scenes to work to. `make({ t (0 to 1), move, side (1 or -1), seed, room, tall })`. */
const WORK = {
  plain: { size: 'big', make: ({ t, a, room }) => ({ views: [{ ...a, round: a.round + mix(-3, 3, t), rect: room.man }] }) },
  two: { size: 'many', make: ({ a, t, room, tall }) => { const other = Math.abs(((a.round % 180) + 180) % 180 - 90) < 45 ? 8 : 82; return { views: tall ? [{ ...a, rect: part(room.man, 0, 0.36, 1, 0.64) }, { ...a, round: other, up: 3, rect: part(room.man, 0.18, 0, 0.64, 0.32) }] : [{ ...a, rect: part(room.man, 0.4, 0, 0.6, 1) }, { ...a, round: other + mix(-3, 3, t), up: 3, rect: part(room.man, -0.02, 0.32, 0.4, 0.68) }] }; } },
  muscle: { size: 'big', make: ({ a, t, room, tall, side, move }) => ({ panel: true, views: [{ ...a, round: close(a, move) + side * mix(-12, 4, t), of: 'muscle', rect: tall ? { x: 0.02, y: 0.27, w: 0.96, h: 0.4 } : { x: 0.37, y: 0.02, w: 0.36, h: 0.92 } }, { ...a, rect: tall ? part(room.man, 0.2, 0.7, 0.6, 0.3) : { x: 0.77, y: 0.42, w: 0.2, h: 0.46, low: true } }] }) },
  phases: { size: 'many', make: ({ a, room, tall }) => ({ still: true, views: [...(tall ? [0.5] : [0.25, 0.5]).map((at, i) => ({ ...a, at, echo: i, rect: tall ? part(room.man, 0.24, 0, 0.52, 0.36) : part({ ...room.man, x: 0.3, w: 0.66 }, i * 0.26, 0.42, 0.24, 0.58) })), { ...a, rect: tall ? part(room.man, 0, 0.42, 1, 0.58) : part({ ...room.man, x: 0.3, w: 0.66 }, 0.52, 0, 0.48, 1) }] }) },
  round: { size: 'big', make: ({ a, t, room, side }) => ({ views: [{ ...a, round: a.round + side * mix(-34, 34, t), up: a.up + mix(2, 12, ease(t)), rect: room.man }] }) },
  low: { size: 'big', make: ({ a, t, room, side }) => ({ views: [{ ...a, round: a.round + side * mix(8, 22, t), up: -7, far: 3.4, fov: 52, rect: { ...room.man, y: room.man.y - 0.02 } }] }) },
  high: { size: 'big', make: ({ a, t, room, side }) => ({ views: [{ ...a, round: a.round + side * mix(-10, 14, t), up: mix(38, 50, t), rect: { ...room.man, low: false } }] }) },
  row: { size: 'many', make: ({ a, room, tall, t }) => ({ copies: tall ? 2 : 3, views: [{ ...a, rect: tall ? part(room.man, 0.18, 0.5, 0.64, 0.5) : part({ ...room.man, x: 0.34, w: 0.62 }, 0.0, 0.34 - 0.03 * t, 0.36, 0.62) }] }) },
  small: { size: 'small', make: ({ a, t, room, side, tall }) => ({ views: [{ ...a, round: a.round + side * mix(-6, 6, t), rect: tall ? part(room.man, 0.28, 0.42, 0.5, 0.42) : part(room.man, side > 0 ? 0.55 : 0.2, 0.44, 0.4, 0.46) }] }) },
};
const HOLD = ['plain', 'round', 'muscle', 'two', 'round', 'small', 'high'], SETS = ['two', 'muscle', 'phases', 'low', 'row', 'round', 'small', 'high', 'plain'];

/** Where he may begin, down an upright page: lower as a session starts and ends, when there is more to read above him. */
const high = (move, y) => (move ? y : Math.max(y, 0.38));
/** Scenes to rest to: he shows what is next, and the page plays. Only the first is always there. */
const REST = {
  corner: { size: 'small', make: ({ a, t, tall, side, seed, move }) => ({ views: [{ ...a, round: a.round + side * mix(-20, 20, t), rect: tall ? { x: pick([0.12, 0.5], seed), y: pick([high(move, 0.34), 0.6], seed, 1), w: 0.38, h: 0.26 } : { x: pick([0.44, 0.76], seed), y: pick([0.2, 0.5], seed, 1), w: 0.2, h: 0.32 } }] }) },
  hero: { size: 'big', make: ({ a, t, side, tall, move }) => ({ views: [{ ...a, round: a.round + side * mix(-24, 6, t), up: -16, far: 2.5, fov: 64, roll: side * mix(0.16, -0.05, t), rect: tall ? { x: 0.02, y: high(move, 0.27), w: 0.96, h: move ? 0.58 : 0.5 } : { x: 0.4, y: 0.04, w: 0.56, h: 0.87 } }] }) },
  tunnel: { size: 'many', trippy: true, make: ({ a, beat, t, side, tall }) => ({ effect: 'tunnel', side, count: beat, middle: tall ? [0.5, 0.56] : [0.64, 0.5], views: [{ ...a, round: a.round + t * 90, up: 12, rect: tall ? { x: 0.3, y: 0.44, w: 0.4, h: 0.24 } : { x: 0.5, y: 0.3, w: 0.28, h: 0.4 } }] }) },
  hall: { size: 'many', trippy: true, make: ({ a, t, side, tall, move }) => ({ effect: 'hall', middle: tall ? [side > 0 ? 0.96 : 0.04, 0.4] : [side > 0 ? 0.965 : 0.35, 0.42], views: [{ ...a, round: a.round + side * mix(-10, 20, t), up: 2, rect: tall ? { x: side > 0 ? 0.04 : 0.36, y: high(move, 0.3), w: 0.6, h: move ? 0.54 : 0.48 } : { x: side > 0 ? 0.35 : 0.65, y: 0.1, w: 0.31, h: 0.78 } }] }) },
  mirror: { size: 'many', trippy: true, make: ({ a, t, seed, tall }) => ({ effect: 'mirror', middle: tall ? [0.5, 0.5] : [0.66, 0.5], views: [{ ...a, round: pick([-70, -90, 90, 60], seed) + t * 30, up: pick([-6, 4, 20], seed, 2), rect: tall ? { x: 0.52, y: 0.3, w: 0.44, h: 0.54 } : { x: 0.675, y: 0.12, w: 0.295, h: 0.76 } }] }) },
  wheel: { size: 'many', trippy: true, make: ({ a, t, side, tall }) => ({ effect: 'wheel', turn: side * t * 1.5, middle: tall ? [0.5, 0.57] : [0.67, 0.5], views: [{ ...a, round: a.round + t * 60, up: 4, rect: tall ? { x: 0.38, y: 0.345, w: 0.24, h: 0.13 } : { x: 0.6, y: 0.05, w: 0.14, h: 0.3 } }] }) },
  above: { size: 'small', trippy: true, make: ({ a, t, side, tall }) => ({ views: [{ ...a, round: a.round + side * t * 80, up: 84, roll: side * t * 0.9, rect: tall ? { x: 0.2, y: 0.4, w: 0.6, h: 0.36 } : { x: 0.46, y: 0.22, w: 0.4, h: 0.56 } }] }) },
  under: { size: 'big', trippy: true, make: ({ a, t, side, tall, move }) => ({ bare: true, views: [{ ...a, round: a.round + side * t * 50, up: -38, far: 3, fov: 56, roll: side * mix(-0.4, 0.5, t), rect: tall ? { x: 0.05, y: high(move, 0.28), w: 0.9, h: move ? 0.56 : 0.48 } : { x: 0.38, y: 0.04, w: 0.58, h: 0.86 } }] }) },
  prints: { size: 'many', make: ({ a, beat, tall, move }) => ({ still: true, step: Math.min(3, Math.floor(beat / 2)), views: [0, 1, 2, 3].slice(0, 1 + Math.min(3, Math.floor(beat / 2))).map((i) => ({ ...a, round: a.round + (i - 1.5) * 34, at: i / 4, echo: i, full: true, rect: tall ? { x: i % 2 ? 0.52 : 0.08, y: high(move, 0.3) + (move ? 0.3 : 0.26) * (i >> 1), w: 0.4, h: move ? 0.27 : 0.24, low: true } : { x: 0.36 + 0.155 * i, y: i % 2 ? 0.2 : 0.4, w: 0.15, h: 0.42, low: true } })) }) },
  face: { size: 'big', make: ({ a, t, side, tall, move }) => ({ panel: true, views: [{ ...a, at: 0, of: 'face', round: side * mix(50, 24, t), up: mix(-6, 4, t), rect: tall ? { x: 0.05, y: high(move, 0.3), w: 0.9, h: 0.5 } : { x: 0.46, y: 0.02, w: 0.46, h: 0.92 } }] }) },
  muscle: { size: 'big', make: ({ a, t, side, tall, move }) => ({ panel: true, views: [{ ...a, of: 'muscle', round: close(a, move) + side * mix(-24, 6, t), rect: tall ? { x: 0.02, y: 0.28, w: 0.96, h: 0.6 } : { x: 0.42, y: 0.02, w: 0.52, h: 0.92 } }] }) },
  row: { size: 'many', make: ({ a, tall }) => ({ copies: tall ? 2 : 3, views: [{ ...a, rect: tall ? { x: 0.1, y: 0.56, w: 0.46, h: 0.34, low: true } : { x: 0.36, y: 0.4, w: 0.19, h: 0.46, low: true } }] }) },
};
const RESTS = Object.keys(REST);
export const HELD = { director: 'Director', plain: 'Best view', two: 'Two sides', muscle: 'Close on the muscle', round: 'Going round', low: 'From below', high: 'From above', small: 'Far off' };

/** The scenes of a segment: [{ name, from, long }] in beats, its cuts on bar lines, and between repetitions while he works. */
export function scenesOf(seg, { trippy = true, held = 'director' } = {}) {
  const list = [], put = (name, from, long, set) => list.push({ name, set, from, long }), { beats, seed, cycle = 4 } = seg;
  if (seg.kind === 'intro' || seg.kind === 'done') { let b = 0, i = 0; const deck = ['hero', 'corner', 'face', 'hall', 'prints', 'under', 'tunnel']; while (b < beats) { const long = Math.min(8, beats - b); put(seg.kind === 'intro' ? ['corner', 'hero'][i] ?? 'face' : pick(deck.filter((n) => (trippy || !REST[n].trippy) && n !== list.at(-1)?.name), seed, i), b, long, REST); b += long; i++; } return list; }
  if (held !== 'director') { put(held, 0, beats, WORK); return list; }
  if (seg.kind === 'ready') {
    if (seg.change) { put('plain', 0, beats, WORK); return list; }
    // It ends where the work begins: seen plainly, and in his place.
    const plain = beats >= 16 ? 8 : 4; let b = 0, was = null;
    while (b < beats - plain) { const long = Math.min(beats - plain - b, beats > 40 ? 8 : beats > 20 ? pick([4, 8], seed, b) : 4), left = RESTS.filter((n) => n !== was && !(n === 'muscle' && !shown(seg.move)) && !(seg.move.down > 0 && ['under', 'hero'].includes(n)) && !list.slice(-6).some((s) => s.name === n) && (trippy || !REST[n].trippy) && REST[n].size !== REST[was]?.size && !(long < 8 && ['prints', 'wheel', 'above'].includes(n))); was = pick(left.length ? left : ['corner', 'hero'], seed, b, 9); put(was, b, long, REST); b += long; }
    put('plain', b, beats - b, WORK); return list;
  }
  const deck = seg.kind === 'hold' ? HOLD : SETS, unit = Math.max(8, Math.ceil(8 / cycle) * cycle, cycle); let b = 0, i = 0, was = 'plain';
  while (b < beats) {
    let long = i === 0 ? Math.max(unit, 16) : seg.kind === 'hold' ? unit : unit * pick([1, 1, 2], seed, i, 4); if (unit >= 16) long = unit; if (beats - b - long < unit * 0.9) long = beats - b;
    const used = list.map((s) => s.name), left = deck.filter((n) => n !== was && WORK[n].size !== WORK[was].size && used.lastIndexOf(n) < used.length - 4 && !(n === 'muscle' && !shown(seg.move)) && !(n === 'phases' && (seg.move.still || seg.kind === 'hold')) && !(n === 'low' && seg.move.down > 0));
    const name = i === 0 ? 'plain' : pick(left.length ? left : deck.filter((n) => n !== was), seed, i, 11); put(name, b, long, WORK); was = name; b += long; i++;
  }
  return list;
}

export function createDirector() {
  const cache = new WeakMap();
  return function plan(seg, beat, { aspect, trippy = true, held = 'director' }) {
    let made = cache.get(seg); const key = `${trippy}${held}`; if (made?.key !== key) { made = { key, list: scenesOf(seg, { trippy, held }) }; cache.set(seg, made); }
    const { list } = made; let i = list.length - 1; while (i > 0 && list[i].from > beat + 1e-6) i--; const s = list[i], into = beat - s.from, t = clamp(into / s.long), seed = seg.seed + i * 7, side = hash(seed, 5) < 0.5 ? 1 : -1, room = layout(aspect);
    const [round, up] = seg.move?.angle ?? [18, 3], a = { round: seg.other ? -round : round, up, fov: 28, far: 7.5, roll: 0, of: 'all' };
    const { views, ...more } = s.set[s.name].make({ t, beat: into, move: seg.move, a, side, seed, room, tall: room.tall });
    return { side, effect: null, ...more, name: s.name, trippy: Boolean(s.set[s.name].trippy), scene: `${seg.at}/${i}`, from: s.from, long: s.long, into, t, room, views };
  };
}
