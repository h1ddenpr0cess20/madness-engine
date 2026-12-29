/**
 * The director: which views are on the page at a beat, and where on it. A view is a camera { at, look, fov (degrees, up and down), roll } and a place
 * { x, y (its middle, in half pages right and up of the page's), k (its size) }. Worked wholly from the seed and the beat.
 */
import { BAR, TURN } from './roster.js';
import { clamp01, ease, hash, mix, pick, TAU } from './sums.js';

/** (t: 0 to 1, m: 1 or -1, the side) to a camera about a subject of radius 1 at the origin, facing +z. */
export const SHOTS = {
  front: (t, m) => ({ at: [m * mix(-0.9, 0.9, t), 0, 3.4], fov: 38, roll: 0 }),
  low: (t, m) => ({ at: [m * mix(1.4, 0.5, ease(t)), -0.85, mix(1.9, 1.5, t)], look: [0, 0.1, 0], fov: 66, roll: m * mix(-0.22, 0.1, t) }),
  worm: (t, m) => ({ at: [m * mix(0.9, -0.3, t), -2.4, mix(1.1, 0.2, t)], fov: 54, roll: m * mix(-0.5, 0.7, t) }),
  well: (t) => ({ at: [0.01, -3.3, 0.02], fov: 42, roll: mix(0, TAU * 0.35, t) }),
  bird: (t, m) => ({ at: [0.01, 3.4, 0.02], fov: 38, roll: m * mix(0.2, 1.5, t) }),
  behind: (t, m) => ({ at: [m * mix(0.95, 0.35, t), mix(0.6, 1.2, t), -2], look: [0, 0, 0.3], fov: 60, roll: m * 0.12 }),
  side: (t, m) => ({ at: [m * 3.2, mix(-0.4, 0.1, t), 0], fov: 38, roll: 0 }),
  orbit: (t, m) => { const a = m * (0.5 + t * TAU * 0.6); return { at: [Math.sin(a) * 3, mix(-0.7, 0.8, ease(t)), Math.cos(a) * 3], fov: 42, roll: m * 0.1 * Math.sin(t * TAU) }; },
  vertigo: (t) => { const d = mix(6, 1.8, ease(t)); return { at: [0.1, -0.3, d], fov: (2 * Math.atan(1.25 / d) * 360) / TAU, roll: 0 }; },
  /** On the road in front of them with the widest lens there is, so that whichever foot is ahead is the biggest thing in the world. */
  strut: (t, m) => ({ at: [m * mix(0.34, 0.16, t), -0.86, mix(1.22, 1.06, t)], look: [0, -0.1, 0], fov: 96, roll: m * mix(0.12, -0.06, t) }),
  // The rest are for what has a trailer: the middle of it all is well behind the middle of the cab.
  nose: (t, m) => ({ at: [m * mix(0.95, 0.6, t), mix(-0.36, -0.3, t), mix(2.2, 1.75, t)], look: [0, 0.02, -0.4], fov: 62, roll: m * mix(-0.1, 0.05, t) }),
  long: (t, m) => ({ at: [m * 6, mix(-0.2, 0.2, t), -1], look: [0, 0, -1], fov: 40, roll: 0 }),
  map: (t, m) => ({ at: [0.01, 6.4, -1], look: [0, 0, -1.02], fov: 42, roll: m * mix(0.5, 1.5, t) }),
  under: (t, m) => ({ at: [m * mix(0.25, -0.2, t), -1.25, mix(1.5, -3.6, ease(t))], look: [0, 0, mix(1.1, -3.2, ease(t))], fov: 74, roll: m * mix(0.25, -0.35, t) }),
  below: (t, m) => ({ at: [0.01, -5.2, -1.1], look: [0, 0, -1.12], fov: 48, roll: m * mix(0.3, 1.7, t) }),
  tail: (t, m) => ({ at: [m * mix(0.95, 0.5, t), mix(-0.34, 0.1, t), -5.3], look: [0, 0, -2.6], fov: 56, roll: m * -0.08 }),
  swing: (t, m) => { const a = m * (0.7 + t * TAU * 0.42); return { at: [Math.sin(a) * 4.2, mix(-0.3, 1.5, ease(t)), -0.8 + Math.cos(a) * 4.6], look: [0, 0, -0.7], fov: 50, roll: 0 }; },
};
const LONG = { small: ['long', 'swing', 'map', 'below'], whole: ['nose', 'low', 'nose', 'tail', 'nose'], flat: 'long', trick: ['nose', 'long', 'swing', 'below'], hall: ['nose', 'tail'], spin: ['long', 'map'] };
/** How each kind of thing is best seen: small, big, passing by, and in a trick. */
export const SEEN = {
  person: { small: ['side', 'front', 'orbit', 'bird', 'worm'], whole: ['strut', 'low', 'strut', 'behind', 'worm'], flat: 'side', trick: ['strut', 'orbit', 'worm', 'low'], hall: ['front', 'low', 'vertigo'], spin: ['side', 'worm', 'orbit'] },
  rig: LONG, truck: { ...LONG, small: ['long', 'swing', 'map'], trick: ['nose', 'long', 'swing', 'tail'] },
  car: { small: ['side', 'orbit', 'bird', 'front'], whole: ['low', 'nose', 'behind', 'low'], flat: 'side', trick: ['orbit', 'low', 'bird', 'behind'], hall: ['front', 'low', 'behind'], spin: ['side', 'orbit', 'bird'] },
  animal: { small: ['side', 'front', 'orbit'], whole: ['strut', 'low', 'behind', 'low'], flat: 'side', trick: ['strut', 'orbit', 'worm'], hall: ['front', 'low', 'vertigo'], spin: ['side', 'orbit'] },
};

/**
 * Each: { bars, size ('small', 'big' or 'many': neighbors differ), trippy, make({ t, beat, side, seed, tall, cuts, parts, seen, kind, shot }) } to
 * { views, effect, cut }.
 */
export const SCENES = {
  corner: { bars: 2, size: 'small', make: ({ t, side, seed, tall, seen, shot }) => ({ views: [shot(pick(seen.small, seed), t, tall ? { x: side * mix(-0.25, 0.1, t), y: pick([-0.5, 0.45], seed + 1), k: 0.42 } : { x: side * mix(-0.66, -0.52, t), y: pick([-0.35, 0.32, 0], seed + 1), k: 0.4 })] }) },
  void: { bars: 2, size: 'small', make: ({ t, side, seed, seen, shot }) => ({ views: [shot(pick(seen.small, seed), t, { x: side * mix(0.32, -0.3, t), y: mix(-0.12, 0.16, t), k: mix(0.2, 0.42, t * t) })] }) },
  /** Next to nothing: small, and staying where it is. */
  still: { bars: 1, size: 'small', make: ({ t, side, seed, tall, seen, shot }) => ({ views: [shot(pick(seen.small, seed), 0.5 + 0.06 * t, { x: side * (tall ? 0.3 : 0.68), y: pick([-0.55, 0.5], seed + 1), k: 0.27 })] }) },
  /** From a speck to all there is, straight at the camera, and faster and faster. */
  oncoming: { bars: 2, size: 'big', not: ['person', 'animal'], make: ({ t, side, seen, shot }) => ({ views: [shot(seen.hall[0], 0.3 + 0.4 * t, { x: side * mix(0.5, 0.05, t), y: mix(0.3, 0, t), k: 0.07 * 30 ** (t ** 1.7) })] }) },
  /** Into the X. */
  cross: { bars: 2, size: 'big', only: ['rig'], make: ({ t, side, parts, shot }) => ({ views: [shot(parts.includes('part:sign') ? 'part:sign' : 'part:driver', 1 - t, { k: 0.45 * 6 ** ease(t), x: side * mix(0.3, 0, t) })] }) },
  /** Across the page the way they are going, and off it. */
  pass: { bars: 2, size: 'small', make: ({ t, side, seed, kind, tall, seen, shot }) => { const far = kind === 'rig' || kind === 'truck' ? 1.75 : 1.25; return { views: [shot(seen.flat, 0.5, { x: side * mix(far, -far, t), y: tall ? 0 : pick([-0.4, 0, 0.3], seed), k: tall ? 0.5 : 0.62 }, side)] }; } },
  hero: { bars: 1, size: 'big', make: ({ t, side, seed, tall, seen, shot }) => ({ views: [shot(pick(seen.whole, seed), t, { x: tall ? 0 : side * 0.2, k: tall ? 0.85 : 1.1 })] }) },
  stare: { bars: 2, size: 'big', make: ({ t, side, seed, tall, seen, shot }) => ({ views: [shot(pick(seen.whole, seed + 3), t, { x: tall ? 0 : side * -0.18, k: tall ? 0.8 : 1 })] }) },
  close: { bars: 1, size: 'big', make: ({ t, side, seed, tall, parts, shot }) => ({ views: [shot(pick(parts, seed), t, { x: tall ? 0 : side * -0.3 })] }) },
  /** A cut on every accent, in and out by turns, and the sign is changed behind it each time. */
  cutup: { bars: 1, size: 'big', make: ({ beat, cuts, seed, tall, parts, seen, shot }) => {
    const i = cuts.filter((c) => c <= beat + 1e-6).length, from = cuts[i - 1] ?? 0, to = cuts[i] ?? 4, n = seed * 7 + i, name = i % 2 ? pick(seen.whole, n) : parts[(seed + (i >> 1)) % parts.length];
    return { views: [shot(name, clamp01((beat - from) / (to - from)) * 0.5, { x: tall ? 0 : (i % 2 ? 1 : -1) * mix(0.05, 0.4, hash(n + 3)), y: mix(-0.1, 0.1, hash(n + 5)), k: mix(0.75, 1.15, hash(n + 9)) }, i % 2 ? 1 : -1)], cut: i, swap: i % 2 === 1 };
  } },
  three: { bars: 2, size: 'many', not: ['rig'], make: ({ t, beat, side, seed, tall, parts, seen, shot }) => ({ views: [parts[seed % parts.length], pick(seen.whole, seed), parts[(seed + 1) % parts.length]]
    .map((name, i) => shot(name, t, tall ? { x: side * [0.3, -0.25, 0.2][i], y: 0.62 * (1 - i), k: 0.42 } : { x: side * (i - 1) * 0.62, y: [0.14, -0.12, 0.1][i], k: 0.62 })).filter((_, i) => beat >= i) }) },
  giant: { bars: 2, size: 'big', make: ({ t, side, seed, tall, parts, seen, shot }) => ({ views: [shot(pick(parts, seed), t * 0.6, { x: tall ? 0 : side * -0.4, y: tall ? 0.4 : 0, k: tall ? 0.75 : 1.2 }), shot(seen.flat, t, { x: side * (tall ? 0.1 : 0.6), y: tall ? -0.62 : -0.52, k: 0.3 }, side)] }) },
  prints: { bars: 1, size: 'many', make: ({ beat, side, seed, kind, tall, seen, shot }) => {
    const i = Math.min(3, Math.floor(beat)), u = i / 3, name = [seen.small[0], pick(seen.whole, seed), seen.small[1], pick(seen.whole, seed + 1)][i];
    return { views: [shot(name, 0.3 + 0.3 * (beat - i), tall ? { x: side * (i % 2 ? 0.3 : -0.3), y: mix(0.58, -0.6, u), k: 0.34 } : { x: side * mix(-0.7, 0.7, u), y: i % 2 ? 0.2 : -0.16, k: kind === 'person' ? 0.68 : 0.52 })], effect: 'prints', cut: i };
  } },
  /** Traffic: rows and rows of the same one, each lane the other way from the last. */
  lanes: { bars: 2, size: 'many', trippy: true, make: ({ beat, seed, kind, tall, seen, shot }) => { const long = kind === 'rig' || kind === 'truck', rows = (long ? [5, 7] : [3, 4])[seed % 2] + (tall ? 2 : 0); return { views: [shot(seen.flat, 0.5, { k: tall && long ? 0.4 : 0.85 }, 1)], effect: 'lanes', rows, cell: long ? [tall ? 1.02 : 0.98, tall ? 0.115 : 0.3] : kind === 'car' ? [tall ? 1.9 : 0.8, 0.5] : kind === 'animal' ? [tall ? 1.4 : 0.8, 0.8] : [tall ? 0.7 : 0.4, 0.9], run: beat / 8 }; } },
  hall: { bars: 2, size: 'many', trippy: true, make: ({ t, side, seed, seen, shot }) => ({ views: [shot(pick(seen.hall, seed), t, { x: side * mix(-0.3, 0.05, t), y: -0.08, k: 0.8 })], effect: 'hall' }) },
  tunnel: { bars: 2, size: 'many', trippy: true, make: ({ t, beat, seed, seen, shot }) => ({ views: [shot(pick(seen.trick, seed), t, { k: 0.55 })], effect: 'tunnel', count: beat }) },
  mirror: { bars: 2, size: 'many', trippy: true, make: ({ t, seed, seen, shot }) => ({ views: [shot(pick(seen.trick, seed), t, { x: mix(-0.36, 0.1, t), k: 0.9 })], effect: 'mirror' }) },
  wheel: { bars: 2, size: 'many', trippy: true, make: ({ t, side, seed, kind, tall, seen, shot }) => { const long = kind === 'rig' || kind === 'truck'; return { views: [shot(pick(seen.spin, seed), t, tall ? { y: 0.32, k: long ? 0.16 : 0.24 } : { y: 0.56, k: long ? 0.3 : 0.4 })], effect: 'wheel', turn: side * t * 1.6 }; } },
};
/** What a turn may open with, what may be in the middle of it, and what it goes out on. */
const OPEN = ['corner', 'void', 'pass', 'pass'], MIDDLE = ['hero', 'stare', 'close', 'giant', 'three', 'prints', 'cutup', 'lanes', 'hall', 'tunnel', 'mirror', 'wheel', 'corner', 'pass', 'close', 'hero', 'still', 'oncoming', 'cross', 'void'], LAST = ['cutup', 'close', 'hero', 'cutup'];

/** The scenes of turn `turn`, in order, filling it exactly: [[name, bars]]. A trick or two in each, if tricks are wanted. */
export function dealScenes(seed, turn, kind, trippy = true) {
  const n = seed * 3.7 + turn * 41.3, list = [pick(OPEN, n)], barsOf = (s) => SCENES[s].bars, able = MIDDLE.filter((s) => !SCENES[s].not?.includes(kind) && (SCENES[s].only?.includes(kind) ?? true) && (trippy || !SCENES[s].trippy));
  let left = TURN - 1 - barsOf(list[0]), tricks = 0;
  while (left > 0) {
    const last = SCENES[list.at(-1)], cost = able.map((s, i) => {
      const it = SCENES[s]; if (it.bars > left) return 99;
      return (list.includes(s) ? 6 : 0) + (s === 'prints' ? 1.5 : 0) + (last.size === it.size ? 5 : 0) + (last.trippy && it.trippy ? 5 : 0) + (it.trippy ? (tricks ? 3 : -1) : 0) + (left === it.bars && it.size === 'big' ? 4 : 0) + 3 * hash(n + list.length * 7.9 + i * 1.7);
    }), s = able[cost.indexOf(Math.min(...cost))];
    list.push(s); left -= barsOf(s); if (SCENES[s].trippy) tricks++;
  }
  list.push(pick(LAST, n + 9));
  return list.map((s) => [s, barsOf(s)]);
}

/** A camera by its name, about `subject` { center, radius, parts: { name: { at, radius, from (the way to it from outside), fov, roll } } }. */
function camera(name, t, m, { center, radius, parts }) {
  if (!name.startsWith('part:')) { const c = SHOTS[name](t, m), out = (p) => p.map((v, i) => center[i] + v * radius); return { ...c, at: out(c.at), look: out(c.look ?? [0, 0, 0]) }; }
  const p = parts[name.slice(5)], fov = p.fov ?? 44, [x, y, z] = p.from ?? [0, 0, 1], len = Math.hypot(x, y, z), a = mix(-0.28, 0.12, t) * m;
  // Comes in a little, and round a little.
  const d = (mix(1.35, 1.1, t) * p.radius) / Math.tan((fov * TAU) / 720), dir = [(x * Math.cos(a) + z * Math.sin(a)) / len, y / len, (z * Math.cos(a) - x * Math.sin(a)) / len];
  return { at: p.at.map((v, i) => v + dir[i] * d), look: p.at, fov, roll: m * (p.roll ?? mix(0.12, 0.02, t)) };
}

/**
 * What is on the page at `beat`: { name, scene (its number), cut (changes at every cut), effect, views, side, swap }. `subject` is who has the turn (film.js); `accents(bar)`
 * are the beats in a bar a cut may fall on; `only` holds one shot, by name, instead of all this.
 */
export function direct({ seed, beat, subject, tall = false, trippy = true, accents = () => [1, 2, 3], only = null }) {
  const bar = Math.floor(beat / BAR + 1e-9), turn = Math.floor(bar / TURN), kind = subject.kind, seen = SEEN[kind], parts = Object.keys(subject.parts).map((p) => `part:${p}`);
  const shotFor = (side) => (what, t, place = {}, m = side) => ({ shot: what, ...camera(what, t, m, subject), x: 0, y: 0, k: 1, ...place });
  if (only) { const phrase = Math.floor(bar / 4), side = phrase % 2 ? 1 : -1; return { name: only, scene: phrase, cut: `held ${phrase}`, effect: null, side, views: [shotFor(side)(only === 'part' ? parts[phrase % parts.length] : only, (beat - phrase * 16) / 16, { k: only === 'part' ? 0.9 : 0.8 })] }; }
  const list = dealScenes(seed, turn, kind, trippy); let from = turn * TURN, i = 0; while (bar >= from + list[i][1]) from += list[i++][1];
  const [name, bars] = list[i], scene = turn * 16 + i, n = Math.floor(hash(seed * 0.31 + scene * 1.7) * 1e5), side = hash(n * 5 + 2) < 0.5 ? 1 : -1, into = beat - from * BAR;
  const made = SCENES[name].make({ t: clamp01(into / (bars * BAR)), beat: into, side, seed: n + 1, tall, cuts: accents(bar), parts, seen, kind, shot: shotFor(side) });
  return { effect: null, side, ...made, name, scene, cut: `${scene}/${made.cut ?? ''}` };
}
/** Where the scenes begin, up to `beats`: for a contact sheet. */
export function cutsOf(seed, beats, kindOf, trippy = true) { const out = []; for (let turn = 0, bar = 0; bar * BAR < beats; turn++) for (const [name, bars] of dealScenes(seed, turn, kindOf(turn), trippy)) { if (bar * BAR < beats) out.push({ beat: bar * BAR, name, turn }); bar += bars; } return out; }

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Its right, up and back. */
function axes({ at, look, roll = 0 }) {
  const back = unit(sub(at, look)), r = unit(cross(Math.abs(back[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], back)), u = cross(back, r), c = Math.cos(roll), s = Math.sin(roll);
  return [r.map((v, i) => v * c + u[i] * s), u.map((v, i) => v * c - r[i] * s), back];
}
/** The view matrix, by columns. */
export function viewOf(view) { const [r, u, b] = axes(view); return [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, view.at), -dot(u, view.at), -dot(b, view.at), 1]; }
/** The projection, by columns: an ordinary lens, its picture moved to (x, y) and made k times as big. */
export function projectionOf({ fov, x = 0, y = 0, k = 1 }, aspect, near, far) {
  const f = k / Math.tan((fov * TAU) / 720);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, -x, -y, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}
/** A point to [x, y (pixels, down), how many pixels a meter is there, how far off], or null if it is behind the camera. */
export function lens(view, width, height) {
  const [r, u, b] = axes(view), f = ((view.k ?? 1) * height) / 2 / Math.tan((view.fov * TAU) / 720), cx = (width / 2) * (1 + (view.x ?? 0)), cy = (height / 2) * (1 - (view.y ?? 0));
  return (p) => { const d = sub(p, view.at), z = -dot(b, d); return z < 0.03 ? null : [cx + (f * dot(r, d)) / z, cy - (f * dot(u, d)) / z, f / z, z]; };
}
