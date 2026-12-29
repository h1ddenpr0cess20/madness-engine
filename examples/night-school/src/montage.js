/**
 * The montage: which views of the one subject are on the page at a beat. Worked wholly from the beat, so the same beat always gives the same
 * picture. It draws nothing: a view is a camera { at, look, fov (degrees, up and down), roll } and a place on the page { x, y (its middle, in
 * half pages right and up of the page's), k (its size) }. Use `projectionOf` and `viewOf` with a 3D renderer, or `lens` to project points.
 */
const TAU = 2 * Math.PI;
export const mix = (a, b, t) => a + (b - a) * t, clamp01 = (t) => Math.min(1, Math.max(0, t)), ease = (t) => t * t * (3 - 2 * t);
/** 0 to 1, always the same for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export const pick = (list, n) => list[Math.floor(hash(n) * list.length) % list.length];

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
};

/** Each: { bars, size ('small', 'big' or 'many': neighbors differ), trippy, make({ t, beat, side, seed, tall, cuts, parts, shot }) } to { views, effect, cut }; add your own. */
export const SCENES = {
  corner: { bars: 2, size: 'small', make: ({ t, side, seed, tall, shot }) => ({ views: [shot(pick(['side', 'front', 'orbit'], seed), t, tall ? { x: side * mix(-0.25, 0.1, t), y: pick([-0.5, 0.45], seed + 1), k: 0.42 } : { x: side * mix(-0.74, -0.58, t), y: pick([-0.35, 0.32, 0], seed + 1), k: 0.4 })] }) },
  void: { bars: 2, size: 'small', make: ({ t, side, seed, shot }) => ({ views: [shot(pick(['well', 'bird', 'orbit', 'worm'], seed), t, { x: side * mix(0.32, -0.3, t), y: mix(-0.12, 0.16, t), k: mix(0.24, 0.42, t * t) })] }) },
  pan: { bars: 2, size: 'big', make: ({ t, side, shot }) => ({ views: [shot('front', t, { x: side * mix(-1.05, 1.05, t), y: -0.08 })] }) },
  hero: { bars: 1, size: 'big', make: ({ t, side, seed, tall, shot }) => ({ views: [shot(pick(['low', 'low', 'worm'], seed), t, { x: tall ? 0 : side * 0.22, k: tall ? 1 : 1.25 })] }) },
  close: { bars: 1, size: 'big', make: ({ t, side, seed, tall, parts, shot }) => ({ views: [shot(pick(parts, seed), t, { x: tall ? 0 : side * -0.42 })] }) },
  cutup: { bars: 1, size: 'big', make: ({ beat, cuts, seed, tall, parts, shot }) => {
    const i = cuts.filter((c) => c <= beat + 1e-6).length, from = cuts[i - 1] ?? 0, to = cuts[i] ?? 4, n = seed * 7 + i;
    // (Close and whole by turns, so that every cut is a change of size.)
    const whole = ['low', 'bird', 'worm', 'behind'], name = i % 2 ? whole[(seed + (i >> 1)) % whole.length] : parts[(seed + (i >> 1)) % parts.length];
    return { views: [shot(name, clamp01((beat - from) / (to - from)) * 0.5, { x: tall ? 0 : (i % 2 ? 1 : -1) * mix(0.05, 0.5, hash(n + 3)), y: mix(-0.12, 0.12, hash(n + 5)), k: mix(0.75, 1.2, hash(n + 9)) }, i % 2 ? 1 : -1)], cut: i };
  } },
  three: { bars: 2, size: 'many', make: ({ t, beat, side, seed, tall, parts, shot }) => ({ views: [parts[seed % parts.length], 'low', parts[(seed + 1) % parts.length]]
    .map((name, i) => shot(name, t, tall ? { x: side * [0.3, -0.25, 0.2][i], y: 0.62 * (1 - i), k: 0.44 } : { x: side * (i - 1) * 0.62, y: [0.18, -0.16, 0.14][i], k: 0.68 })).filter((_, i) => beat >= i) }) },
  giant: { bars: 2, size: 'big', make: ({ t, side, seed, tall, parts, shot }) => ({ views: [shot(pick(parts, seed), t * 0.6, { x: tall ? 0 : side * -0.42, y: tall ? 0.4 : 0, k: tall ? 0.8 : 1.3 }), shot('orbit', t, { x: side * (tall ? 0.3 : 0.62), y: tall ? -0.6 : -0.42, k: 0.32 }, -side)] }) },
  prints: { bars: 1, size: 'many', make: ({ beat, side, seed, tall, shot }) => {
    const i = Math.min(3, Math.floor(beat)), u = i / 3, name = pick([['side', 'low', 'front', 'behind'], ['front', 'worm', 'bird', 'low']], seed)[i];
    return { views: [shot(name, 0.3 + 0.3 * (beat - i), tall ? { x: side * (i % 2 ? 0.35 : -0.35), y: mix(0.68, -0.68, u), k: 0.34 } : { x: side * mix(-0.74, 0.74, u), y: i % 2 ? 0.24 : -0.2, k: 0.5 })], effect: 'prints', cut: i };
  } },
  hall: { bars: 2, size: 'many', trippy: true, make: ({ t, side, seed, shot }) => ({ views: [shot(pick(['low', 'front', 'vertigo'], seed), t, { x: side * mix(-0.3, 0.05, t), y: -0.08, k: 0.85 })], effect: 'hall' }) },
  tunnel: { bars: 2, size: 'many', trippy: true, make: ({ t, beat, seed, shot }) => ({ views: [shot(pick(['worm', 'orbit', 'well', 'low'], seed), t, { k: 0.6 })], effect: 'tunnel', count: beat * 2 }) },
  mirror: { bars: 2, size: 'many', trippy: true, make: ({ t, seed, shot }) => ({ views: [shot(pick(['low', 'worm', 'behind', 'side'], seed), t, { x: mix(-0.36, 0.1, t), k: 0.9 })], effect: 'mirror' }) },
  wheel: { bars: 2, size: 'many', trippy: true, make: ({ t, side, seed, tall, shot }) => ({ views: [shot(pick(['worm', 'orbit', 'side'], seed), t, tall ? { y: 0.32, k: 0.2 } : { y: 0.62, k: 0.36 })], effect: 'wheel', turn: side * t * 1.6 }) },
};
/** What is dealt each time round: one in four or so is a trick. The first opens every round, so let it be small and quiet. */
export const DECK = ['corner', 'hero', 'prints', 'tunnel', 'close', 'pan', 'cutup', 'mirror', 'three', 'void', 'hero', 'three', 'hall', 'giant', 'prints', 'wheel'];

/**
 * `center` and `radius` are the subject's; `parts` { name: { at, radius, from (the way to it from outside), fov, roll } } are what is worth a close look.
 * `deck` is names of scenes, or [name, bars] to hold one for longer or less. It is dealt in a new order each time round, without end, from `seed`;
 * `fixed` keeps its own order. `trippy: false` leaves out the tricks.
 */
export function createMontage({ center = [0, 0, 0], radius = 1, parts = {}, deck = DECK, fixed = false, seed = 0, trippy = true, beatsPerBar = 4, scenes = SCENES }) {
  const pool = deck.map((r) => (Array.isArray(r) ? r : [r, scenes[r].bars])).filter(([n]) => trippy || !scenes[n].trippy), names = Object.keys(parts).map((n) => `part:${n}`);
  if (!names.length) names.push('low', 'behind');
  const lap = pool.reduce((n, [, bars]) => n + bars, 0), dealt = new Map();
  /** The scenes of round `r`, in order: neighbors differ in name and size, no two tricks together, and the last goes with the first of the next. */
  function deal(r) {
    if (fixed) return pool;
    let list = dealt.get(r); if (list) return list;
    const left = pool.slice(1); list = [pool[0]];
    const clash = ([a], [b]) => (a === b ? 9 : 0) + (scenes[a].size && scenes[a].size === scenes[b].size ? 5 : 0) + (scenes[a].trippy && scenes[b].trippy ? 5 : 0);
    while (left.length) {
      // (What there is most of goes sooner, or it would be left over, in a row, at the end.)
      const many = (s) => left.filter((q) => scenes[q[0]].size === scenes[s[0]].size).length / left.length;
      const cost = left.map((s, i) => clash(list.at(-1), s) - 4 * many(s) + 2 * hash(seed * 3.7 + r * 41.3 + list.length * 7.9 + i * 1.7) + (left.length === 1 ? clash(s, pool[0]) : 0));
      list.push(...left.splice(cost.indexOf(Math.min(...cost)), 1));
    }
    if (dealt.size > 8) dealt.clear();
    dealt.set(r, list); return list;
  }
  const out = (p) => p.map((v, i) => center[i] + v * radius);
  function camera(name, t, m) {
    if (!name.startsWith('part:')) { const c = SHOTS[name](t, m); return { ...c, at: out(c.at), look: out(c.look ?? [0, 0, 0]) }; }
    const p = parts[name.slice(5)], fov = p.fov ?? 44, [x, y, z] = p.from ?? [0, 0, 1], len = Math.hypot(x, y, z), a = mix(-0.28, 0.12, t) * m;
    // Comes in a little, and round a little.
    const d = (mix(1.35, 1.1, t) * p.radius) / Math.tan((fov * TAU) / 720), dir = [(x * Math.cos(a) + z * Math.sin(a)) / len, y / len, (z * Math.cos(a) - x * Math.sin(a)) / len];
    return { at: p.at.map((v, i) => v + dir[i] * d), look: p.at, fov, roll: m * (p.roll ?? mix(0.16, 0.02, t)) };
  }
  return {
    /** The scenes from the start up to `beats`: [{ beat, name }]. */
    cuts(beats) { const all = []; for (let b = 0, i = 0; b < beats; i++) { const [name, bars] = deal(Math.floor(i / pool.length))[i % pool.length]; all.push({ beat: b, name }); b += bars * beatsPerBar; } return all; },
    /** { name, scene (its number), cut (changes at every cut), effect, views }. `accents` (bar) gives the beats in that bar a cut may fall on. */
    plan(beat, { tall = false, accents = () => [1, 2, 3] } = {}) {
      beat = Math.max(0, beat);
      const bar = Math.floor(beat / beatsPerBar + 1e-9), round = Math.floor(bar / lap), list = deal(round);
      let from = round * lap, i = 0;
      while (bar >= from + list[i][1]) from += list[i++][1];
      const [name, bars] = list[i], scene = round * list.length + i, n = seed + scene, side = hash(n * 5 + 2) < 0.5 ? 1 : -1, into = beat - from * beatsPerBar;
      // (Those cut inside the bar start over at each.)
      const each = ['cutup', 'prints'].includes(name), local = bar - from;
      const shot = (what, t, place = {}, m = side) => ({ shot: what, ...camera(what, t, m), x: 0, y: 0, k: 1, ...place });
      const made = scenes[name].make({ t: clamp01(into / (bars * beatsPerBar)), beat: each ? into - local * beatsPerBar : into, side, seed: n + 1 + (each ? local * 31 : 0), tall, cuts: accents(bar), parts: names, shot });
      return { effect: null, side, ...made, name, scene, cut: `${scene}/${each ? `${local}/${made.cut}` : ''}` };
    },
  };
}

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Its right, up and back. */
function axes({ at, look, roll = 0 }) {
  const back = unit(sub(at, look)), r = unit(cross(Math.abs(back[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], back)), u = cross(back, r), c = Math.cos(roll), s = Math.sin(roll);
  return [r.map((v, i) => v * c + u[i] * s), u.map((v, i) => v * c - r[i] * s), back];
}
/** The view matrix, by columns. */
export function viewOf(view) { const [r, u, b] = axes(view); return [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, view.at), -dot(u, view.at), -dot(b, view.at), 1]; }
/** The projection, by columns, for clip depths -1 to 1: an ordinary lens, its picture moved to (x, y) and made k times as big. */
export function projectionOf({ fov, x = 0, y = 0, k = 1 }, aspect, near, far) {
  const f = k / Math.tan((fov * TAU) / 720);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, -x, -y, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}
/** A point to [x, y (pixels, down), how many pixels a unit is there, how far off], or null if it is behind the camera. `zoom` 0.05 is 5% nearer. */
export function lens(view, width, height, zoom = 0) {
  const [r, u, b] = axes(view), f = ((view.k ?? 1) * (1 + zoom) * height) / 2 / Math.tan((view.fov * TAU) / 720), cx = (width / 2) * (1 + (view.x ?? 0)), cy = (height / 2) * (1 - (view.y ?? 0));
  return (p) => { const d = sub(p, view.at), z = -dot(b, d); return z < 0.01 ? null : [cx + (f * dot(r, d)) / z, cy - (f * dot(u, d)) / z, f / z, z]; };
}
