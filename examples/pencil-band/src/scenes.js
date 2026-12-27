/** The montage. The song says which scenes: a verse is small and close, a chorus is all of them at once, and a solo belongs to whoever plays it. */
import { marksAt, MARKS, RISER } from './band.js';
import { clamp01, ease, hash, mix } from './montage.js';
import { NAMES, worldAt } from './worlds.js';

const TAU = 2 * Math.PI, ALL = ['voice', 'lead', 'rhythm', 'bass', 'drums'], STRINGS = ['lead', 'rhythm', 'bass'];
/** Where they all are, for the scene being made. */
let now = MARKS;
/** From where somebody stands (their left +x, ahead +z) to the stage. */
const world = (who, [x, y, z]) => { const { at, turn } = now[who], c = Math.cos(turn), s = Math.sin(turn); return [at[0] + x * c + z * s, y + (who === 'drums' ? RISER : 0), at[1] - x * s + z * c]; };
/** (t: 0 to 1 through it, m: 1 or -1, which side) to { at, look, fov, roll }, from where they stand. */
const BODY = {
  full: (t, m) => ({ at: [m * mix(-0.8, 0.8, t), 0.85, 4.1], look: [0, 0.92, 0], fov: 32 }),
  low: (t, m) => ({ at: [m * mix(0.95, 0.35, ease(t)), 0.12, mix(1.9, 1.55, t)], look: [0, 1.02, 0], fov: 56, roll: m * mix(-0.2, 0.08, t) }),
  worm: (t, m) => ({ at: [m * mix(0.7, -0.2, t), -1.3, mix(1.3, 0.7, t)], look: [0, 0.95, 0], fov: 48, roll: m * mix(-0.4, 0.5, t) }),
  bird: (t, m) => ({ at: [0.02, 4.3, 0.5], look: [0, 0.8, 0.05], fov: 32, roll: m * mix(0.1, 1.2, t) }),
  side: (t, m) => ({ at: [m * 3.4, mix(0.5, 1.1, t), 0.7], look: [0, 0.95, 0.05], fov: 33 }),
  behind: (t, m) => ({ at: [m * mix(1.1, 0.5, t), mix(1.2, 1.7, t), -2.2], look: [0, 1.0, 0.2], fov: 46, roll: m * 0.08 }),
  orbit: (t, m) => { const a = m * (-0.7 + t * 1.8); return { at: [Math.sin(a) * 3.2, mix(0.35, 1.5, ease(t)), Math.cos(a) * 3.2], look: [0, 0.95, 0], fov: 38, roll: m * 0.08 * Math.sin(t * TAU) }; },
  vertigo: (t) => { const d = mix(6, 1.7, ease(t)); return { at: [0.1, 0.9, d], look: [0, 0.98, 0], fov: (2 * Math.atan(1.05 / d) * 180) / Math.PI }; },
  face: (t, m) => ({ at: [m * mix(0.42, 0.18, t), mix(1.36, 1.46, t), 1.15], look: [0, 1.47, 0.05], fov: 28, roll: m * mix(0.14, 0.02, t) }),
};
const NECK = {
  // The hand on the frets; the one with the pick; along the neck from its end; and over his shoulder.
  frets: (t, m) => ({ at: [mix(0.95, 0.7, t), mix(1.30, 1.45, t), 1.0], look: [0.27, 1.07, 0.16], fov: 32, roll: -0.12 * m }),
  pick: (t, m) => ({ at: [mix(-0.55, -0.2, t), mix(0.80, 1.0, t), 1.05], look: [-0.08, 0.98, 0.16], fov: 32, roll: 0.16 * m }),
  neck: (t) => ({ at: [mix(1.45, 1.25, t), 1.42, mix(0.62, 0.42, t)], look: [0.05, 1.08, 0.12], fov: 42, roll: 0.1 }),
  over: (t, m) => ({ at: [0.55, 1.75, mix(-0.35, -0.2, t)], look: [0.18, 1.02, 0.35], fov: 46, roll: 0.12 * m }),
};
const KIT = {
  front: (t, m) => ({ at: [m * mix(-0.9, 0.9, t), 0.75, 3.3], look: [-0.05, 0.75, -0.1], fov: 38 }),
  low: (t, m) => ({ at: [m * mix(1.5, 0.6, ease(t)), 0.62, mix(2.3, 1.9, t)], look: [0.0, 0.80, -0.2], fov: 48, roll: m * mix(-0.2, 0.1, t) }),
  bird: (t, m) => ({ at: [0.02, 4.1, -0.08], look: [0, 0.5, -0.1], fov: 36, roll: m * mix(0.2, 1.4, t) }),
  behind: (t, m) => ({ at: [m * mix(0.95, 0.35, t), mix(1.3, 1.85, t), -1.75], look: [0, 0.72, 0.2], fov: 60, roll: m * 0.12 }),
  hands: (t, m) => ({ at: [m * mix(0.35, -0.2, t), 1.62, 0.36], look: [0.06, 0.72, -0.24], fov: 50, roll: m * mix(-0.3, 0.12, t) }),
  face: (t, m) => ({ at: [mix(0.3, 0.06, t) * m, mix(1.05, 1.16, t), 0.62], look: [0.05, 1.24, -0.45], fov: 40, roll: m * mix(0.16, 0.02, t) }),
  kick: (t, m) => ({ at: [-0.125 + m * mix(0.55, 0.05, t), 0.14, mix(1.5, 1.1, t)], look: [-0.1, 0.6, 0], fov: 84, roll: m * 0.12 }),
  orbit: (t, m) => { const a = m * (0.5 + t * TAU * 0.5); return { at: [Math.sin(a) * 3, mix(0.3, 1.5, ease(t)), Math.cos(a) * 3 - 0.1], look: [-0.05, 0.75, -0.1], fov: 42, roll: m * 0.08 }; },
};
const LIKE = { full: 'front', worm: 'low', side: 'front', vertigo: 'front', frets: 'hands', pick: 'hands', neck: 'behind', over: 'behind' };
export function shot(who, name, t, m = 1, place = {}) {
  const key = who === 'drums' ? (KIT[name] ? name : LIKE[name]) : NECK[name] && who === 'voice' ? 'face' : name, v = (who === 'drums' ? KIT[key] : NECK[key] ?? BODY[key])(t, m);
  return { ...v, ...(key === 'face' && { aim: true }), roll: v.roll ?? 0, at: world(who, v.at), look: world(who, v.look), who, show: [who], ...place };
}
/** All of them, from out front, and a little to the side from which the singer hides nobody. */
const stage = (t, m, place = {}) => ({ at: [1.05 + m * mix(-0.75, 0.75, t), mix(0.4, 1.0, t), 6.3], look: [-0.25, 1.02, 0.2], fov: 36, roll: m * mix(-0.05, 0.03, t), who: 'voice', show: ALL, ...place });
const crane = (t, m) => ({ at: [1.0 + m * mix(0.8, -0.6, ease(t)), mix(3.6, 0.5, ease(t)), mix(7.0, 5.4, t)], look: [-0.25, 0.95, 0.1], fov: 38, roll: m * 0.06, who: 'voice', show: ALL });
const pit = (t, m) => ({ at: [1.1 + m * mix(0.7, -0.4, t), 0.10, mix(4.6, 4.1, t)], look: [-0.25, 1.15, 0.2], fov: 54, roll: m * mix(0.12, -0.04, t), who: 'voice', show: ALL });
const back = (t, m) => ({ at: [m * mix(-1.6, 0.8, t), mix(1.9, 2.5, t), -4.2], look: [-0.2, 1.0, 1.2], fov: 46, roll: 0, who: 'drums', show: ALL });
export { stage };

const of = (list, n) => list[Math.floor(hash(n * 3.7 + 1.3) * list.length) % list.length];
export const SCENES = {
  tiny: ({ t, side, tall }) => ({ views: [stage(t, side, { x: side * mix(0.42, 0.30, t), y: tall ? -0.4 : -0.36, k: 0.36 })] }),
  hook: ({ t, side, seed: lap }) => ({ views: [shot('lead', of(['frets', 'neck', 'pick'], lap), t, side, { x: side * -0.24, tall: { x: 0, k: 0.8 } })] }),
  stagein: ({ t, side }) => ({ views: [{ ...crane(1 - t, side), tall: { x: -0.04, k: 0.40 } }] }),
  // Her alone, small, and all that dark beside her.
  corner: ({ t, side, seed }) => ({ views: [shot('voice', of(['side', 'full', 'orbit'], seed), t, side, { x: side * mix(-0.62, -0.46, t), y: of([-0.16, -0.05], seed + 1), k: 0.62, tall: { x: side * 0.1, y: -0.3, k: 0.55 } })] }),
  close: ({ t, side }) => ({ views: [shot('voice', 'face', t, side, { x: side * 0.34, k: 1.1, tall: { x: 0, k: 0.85 } })] }),
  bassline: ({ t, side, seed: lap }) => ({ views: [shot('bass', of(['pick', 'neck', 'frets', 'low'], lap + 2), t, side, { x: side * -0.18, tall: { x: 0, k: 0.8 } })] }),
  three: ({ t, b, side, seed, tall }) => {
    const who = [['rhythm', 'pick'], ['bass', 'full'], ['drums', 'hands'], ['voice', 'face']], n = seed % 2, set = [who[(n + 3) % 4], who[n], who[n + 1]];
    const bands = (i) => { const y = i / 3, z = (i + 1) / 3, lean = 0.018 * side; return { x: 0, y: 0.667 - i * 0.667, k: 0.5, clip: [[0, i ? y + lean + 0.004 : 0], [1, i ? y - lean + 0.004 : 0], [1, i < 2 ? z - lean - 0.004 : 1], [0, i < 2 ? z + lean - 0.004 : 1]], world: i === 1 ? undefined : of(NAMES, seed + i * 3) }; };
    return { gutter: tall ? '#0d0b14' : undefined, views: set.map(([w, s], i) => { const v = shot(w, s, t, side, tall ? bands(i) : { x: side * (-0.64 + i * 0.64), y: [0.12, -0.1, 0.1][i], k: 0.72 }); return tall ? { ...v, tall: { x: v.x, y: v.y, k: v.k } } : v; }).filter((_, i) => b >= i) };
  },
  // One slow travel along all of them.
  pan: ({ t, side }) => ({ views: [{ at: [-0.25 + side * mix(2.8, -2.8, t), 1.15, 4.2], look: [-0.25 + side * mix(2.2, -2.2, t), 1.05, 0], fov: 42, roll: 0, who: 'voice', show: ALL, tall: { x: 0, k: 0.9 } }] }),
  // Each of them left on the page, one a beat.
  prints: ({ b, side, seed: lap, tall }) => { const i = Math.min(3, Math.floor(b)), who = ['rhythm', 'bass', 'lead', 'voice'][(i + lap) % 4], u = i / 3; return { views: [shot(who, of(['full', 'low', 'side'], i + lap), 0.3 + 0.3 * (b - i), side, tall ? { x: side * (i % 2 ? 0.35 : -0.35), y: mix(0.68, -0.68, u), k: 0.36 } : { x: side * mix(-0.74, 0.74, u), y: i % 2 ? 0.06 : -0.10, k: 0.76 })], effect: 'prints', cut: i }; },
  kitclose: ({ t, side, seed: lap }) => ({ views: [shot('drums', of(['hands', 'behind', 'front'], lap), t, side)] }),
  tunnel: ({ b, t, side }) => ({ views: [shot('voice', 'orbit', t, side, { k: 0.72, tall: { k: 0.5 } })], effect: 'tunnel', side, count: b * 2 }),
  // Everything.
  drop: ({ t, side }) => ({ views: [{ ...stage(t, side), k: mix(1.24, 1.08, ease(clamp01(t * 6))), y: 0.04, tall: { x: -0.04, k: 0.40 } }] }),
  sing: ({ t, side }) => ({ views: [shot('voice', 'low', t, side, { x: side * 0.16, k: 1.15, tall: { x: 0, k: 0.8 } }), shot('drums', 'front', t, side, { x: side * -0.66, y: 0.26, k: 0.36, tall: { x: 0.3, y: 0.66, k: 0.3 } })].reverse() }),
  // A hard cut every beat, to somebody else.
  cutup: ({ b, seed, tall }) => { const i = Math.min(3, Math.floor(b)), who = ['drums', 'lead', 'bass', 'rhythm'][(i + seed) % 4], m = hash(seed + i) < 0.5 ? 1 : -1; return { views: [shot(who, of(['low', 'pick', 'full', 'worm', 'behind'], seed * 5 + i), (b - i) * 0.4, m, { x: tall ? 0 : m * mix(0, 0.34, hash(seed + i + 3)), k: mix(0.95, 1.2, hash(seed + i + 9)) })], cut: i }; },
  mirror: ({ t, side, seed: lap }) => ({ views: [shot(of(['rhythm', 'lead', 'bass'], lap), 'low', t, side, { x: mix(-0.40, -0.16, t), k: 0.95 })], effect: 'mirror' }),
  pit: ({ t, side, seed: lap }) => ({ views: [{ ...(lap % 2 ? back : pit)(t, side), tall: { x: -0.04, k: 0.40 } }] }),
  fill: ({ t, side, seed: lap }) => ({ views: [shot('drums', of(['bird', 'low', 'kick'], lap), t, side)] }),
  solo: ({ t, side, seed: lap }) => ({ views: [shot('lead', of(['low', 'orbit', 'worm'], lap), t, side, { x: side * -0.12, k: 1.18, tall: { x: 0, k: 0.9 } })] }),
  frets: ({ t, side }) => ({ views: [shot('lead', 'frets', t, side, { k: 1.15, tall: { k: 0.9 } })] }),
  wheel: ({ t, side, seed: lap }) => ({ views: [shot(STRINGS[lap % 3], 'full', t, side, { y: 0.50, k: 0.46, tall: { y: 0.36, k: 0.3 } })], effect: 'wheel', turn: side * t * 1.1 }),
  // The two guitars, back to back across the page.
  duel: ({ t, side, tall }) => ({ views: [shot('lead', 'low', t, -side, tall ? { x: 0, y: 0.48, k: 0.6 } : { x: side * -0.44, k: 1 }), shot('rhythm', 'low', t, side, tall ? { x: 0, y: -0.5, k: 0.6 } : { x: side * 0.44, k: 1 })] }),
  hall: ({ t, side, seed: lap }) => ({ views: [shot('lead', of(['full', 'orbit'], lap), t, side, { x: side * mix(-0.34, -0.05, t), y: -0.06, k: 0.95 })], effect: 'hall', side }),
  away: ({ t, side }) => ({ views: [{ ...crane(1 - t, side), k: mix(0.8, 0.42, ease(t)), y: mix(0, -0.2, t), tall: { x: 0, k: mix(0.44, 0.30, t) } }] }),
  // ——— Pages of a manga: a panel a beat, everybody in a world of their own.
  panels: ({ t, b, bars, seed, side, tall, here }) => {
    const layout = LAYOUTS[Math.floor(hash(seed * 1.9) * LAYOUTS.length)], first = Math.floor(hash(seed * 2.7) * 5), step = (bars * 4 - 2) / layout.length;
    return { gutter: seed % 2 ? '#f8f4ea' : '#0d0b14', views: layout.map((four, i) => {
      const who = ALL[(first + i * 2) % 5], clip = tall ? four.map(([x, y]) => [y, x]) : side > 0 ? four : four.map(([x, y]) => [1 - x, y]), xs = clip.map((p) => p[0]), ys = clip.map((p) => p[1]), wide = Math.max(...xs) - Math.min(...xs), high = Math.max(...ys) - Math.min(...ys), cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
      const kind = of(who === 'drums' ? ['front', 'hands', 'face', 'low'] : who === 'voice' ? ['face', 'low', 'side', 'full'] : ['pick', 'frets', 'low', 'face', 'full'], seed * 3 + i), place = { x: cx * 2 - 1, y: 1 - cy * 2, k: Math.max(high, wide * (tall ? 0.6 : 1.1)) * 1.12 };
      return { ...shot(who, kind, clamp01(t - (i * step) / (bars * 4) * 0.5), hash(seed + i * 7) < 0.5 ? 1 : -1, place), clip, tall: place, world: i % 2 ? of(NAMES, seed * 5 + i * 11) : here, from: i * step };
    }).filter((v) => b >= v.from) };
  },
  // A strip of film going by.
  ribbon: ({ t, side, seed, tall }) => { const n = 6, w = tall ? 0.72 : 0.36, run = mix(0.95, 1 - n * w * 0.80, t); return { gutter: '#0d0b14', views: Array.from({ length: n }, (_, i) => { const x0 = side > 0 ? run + i * w : 1 - run - (i + 1) * w, who = ALL[(i + seed) % 5], place = { x: (x0 + w / 2) * 2 - 1, y: 0, k: tall ? 0.52 : 0.76 }; return { ...shot(who, of(['full', 'low', 'face', 'side'], seed + i * 3), t, i % 2 ? 1 : -1, place), tall: place, clip: [[x0 + 0.008, tall ? 0.24 : 0.10], [x0 + w - 0.008, tall ? 0.24 : 0.10], [x0 + w - 0.008, tall ? 0.76 : 0.90], [x0 + 0.008, tall ? 0.76 : 0.90]], world: of(NAMES, seed + i * 5), x0 }; }).filter((v) => v.x0 < 1 && v.x0 + w > 0) }; },
  // Their eyes, cut in over whoever is playing.
  eyes: ({ t, b, seed, side, tall }) => { const who = [ALL[seed % 5], ALL[(seed + 2) % 5]], band = (y, h) => [[0, y + 0.05 * side], [1, y - 0.05 * side], [1, y + h - 0.05 * side], [0, y + h + 0.05 * side]], eye = (w, i) => { const y = i ? 0.60 : 0.14, h = tall ? 0.16 : 0.25, v = shot(w, 'face', t, i ? side : -side, { x: mix(-0.1, 0.1, t) * (i ? 1 : -1), y: 1 - 2 * (y + h / 2), k: tall ? 1.3 : 2.1, clip: band(y, h) }); return { ...v, tall: { x: v.x, y: v.y, k: v.k }, world: 'speed' }; }; return { views: [shot(ALL[(seed + 1) % 5], 'low', t, side, { k: 1.1, tall: { k: 0.8 } }), ...who.map(eye).filter((_, i) => b >= 1 + i)] }; },
  // Half of one of them and half of another.
  halves: ({ t, seed, side }) => { const a = ALL[seed % 4], b = ALL[(seed + 1 + (seed >> 2) % 2) % 4], zig = [[0.5, 0], [0.55, 0.2], [0.46, 0.4], [0.54, 0.6], [0.45, 0.8], [0.5, 1]], place = { x: 0, y: 0, k: 1.15 }, one = (w, left, name) => ({ ...shot(w, 'face', t, side, place), at: undefined, clip: left ? [[0, 0], ...zig, [0, 1]] : [[1, 0], ...zig, [1, 1]], tall: { x: 0, k: 0.85 }, world: name }), set = (v, w) => ({ ...v, at: shot(w, 'face', 0.5, side * 0.4).at, look: shot(w, 'face', 0.5).look }); return { views: [set(one(a, true, of(['wheel', 'dots', 'sunset'], seed)), a), set(one(b, false, of(['rain', 'moon', 'space'], seed + 1)), b)] }; },
  // Only their shapes, but for the beats that count.
  silhouette: ({ t, b, seed, side, tall }) => { const all = hash(seed * 4.1) < 0.4, ink = Math.floor(b * 2) % 4 === 2 ? null : '#14101f', v = all ? pit(t, side) : shot(ALL[seed % 5], of(['full', 'low', 'side'], seed), t, side, { x: side * 0.2 }); return { world: of(['sunset', 'wheel', 'dots', 'moon', 'rings'], seed * 1.3), views: [{ ...v, ink, tall: { x: 0, k: all ? 0.40 : 0.8 } }], cut: `${Boolean(ink)}`, keep: tall }; },
  // As it was drawn: the lines first, and the color coming in after.
  sketch: ({ t, seed, side }) => ({ world: 'blank', views: [{ ...(hash(seed * 2.2) < 0.35 ? { ...stage(t, side), tall: { x: -0.04, k: 0.40 } } : shot(ALL[seed % 5], of(['full', 'low', 'orbit', 'face'], seed), t, side, { k: 1.05, tall: { k: 0.8 } })), pour: clamp01((t - 0.18) / 0.6) }] }),
  // A crowd of the one of them.
  march: ({ b, t, seed, side, tall }) => ({ views: [{ ...shot(ALL[seed % 4], 'full', 0.5, side), x: 0, y: 0, k: tall ? 0.2 : 0.36, tall: { x: 0, k: 0.2 } }], effect: 'march', shift: b * 0.16 * side, grow: mix(1.25, 0.9, ease(t)), high: tall ? 0.21 : 0.38 }),
  // The words, as they are sung.
  words: ({ t, side, seed }) => ({ views: [shot('voice', of(['low', 'side', 'full'], seed), t, side, { x: side * -0.52, y: -0.08, k: 0.95, tall: { x: 0, y: -0.42, k: 0.55 } })], words: true }),
  // Somebody's face as big as the page, and all of them before it.
  giant: ({ t, side, seed }) => ({ views: [{ ...shot(ALL[seed % 4], 'face', t, side, { x: side * mix(0.36, 0.24, t), k: 1.75, tall: { x: 0, y: 0.3, k: 1.1 } }), ghost: true }, { ...stage(t, -side), y: -0.24, k: 0.74, tall: { x: 0, y: -0.42, k: 0.42 } }] }),
  // From the floor, over everybody's heads.
  crowd: ({ t, side }) => ({ views: [{ ...stage(t, side), y: 0.17, k: 0.88, tall: { x: -0.04, y: -0.30, k: 0.42 } }], crowd: true }),
  // Right round them.
  carousel: ({ t, side, seed }) => { const a = side * t * TAU * 0.85 + hash(seed) * TAU, d = 5.6; return { views: [{ at: [-0.2 + Math.sin(a) * d, mix(0.5, 2.6, 0.5 - 0.5 * Math.cos(t * TAU)), 0.3 + Math.cos(a) * d], look: [-0.2, 0.95, 0.3], fov: 40, roll: side * 0.08 * Math.sin(t * TAU), who: 'voice', show: ALL, tall: { x: -0.04, k: 0.40 } }] }; },
  // Straight down on them, turning.
  above: ({ t, side, seed }) => ({ world: of(['rings', 'dots', 'stage', 'paper'], seed), views: [{ at: [-0.2, 7.9, 0.45], look: [-0.2, 0, 0.4], fov: 42, roll: side * mix(-0.5, 0.9, t), who: 'voice', show: ALL, tall: { x: 0, k: 0.55 } }] }),
  // From under the front of the stage, for when they leave it.
  leap: ({ t, side }) => ({ views: [{ at: [side * mix(0.9, 0.3, t), 0.06, 4.6], look: [0, 1.25, 0.6], fov: 58, roll: side * mix(0.16, -0.05, t), who: 'voice', show: ['voice', 'lead', 'rhythm', 'bass'], tall: { x: 0, k: 0.5 } }] }),
  // Two of them, near one another.
  pair: ({ t, side, seed }) => { const [a, b] = of([['voice', 'lead'], ['voice', 'bass'], ['lead', 'rhythm'], ['lead', 'bass']], seed), [p, q] = [now[a].at, now[b].at], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d = Math.max(2.1, Math.hypot(p[0] - q[0], p[1] - q[1]) * 1.35), w = side * mix(-0.5, 0.4, t); return { views: [{ at: [mid[0] + Math.sin(w) * d, mix(0.9, 1.3, t), mid[1] + Math.cos(w) * d + 0.4], look: [mid[0], 1.18, mid[1]], fov: 44, roll: side * 0.06, who: a, show: [a, b], tall: { x: 0, k: 0.62 } }] }; },
  kickin: ({ t, side }) => ({ world: 'rings', views: [shot('drums', 'kick', t, side, { k: mix(1, 1.5, ease(t)), tall: { k: 0.8 } })] }),
};
/** Panels, as four corners each: across and down the page, 0 to 1. */
const G = 0.012, LAYOUTS = [
  [[[0, 0], [0.56, 0], [0.46, 0.55], [0, 0.55]], [[0.58, 0], [1, 0], [1, 0.40], [0.51, 0.40]], [[0.505, 0.43], [1, 0.43], [1, 1], [0.40, 1]], [[0, 0.58], [0.455, 0.58], [0.375, 1], [0, 1]]],
  [[[0, 0], [1, 0], [1, 0.36], [0, 0.46]], [[0, 0.49], [0.5, 0.44], [0.42, 1], [0, 1]], [[0.525, 0.437], [1, 0.39], [1, 1], [0.445, 1]]],
  [[[0, 0], [0.30, 0], [0.20, 1], [0, 1]], [[0.32, 0], [0.56, 0], [0.46, 1], [0.22, 1]], [[0.58, 0], [0.82, 0], [0.72, 1], [0.48, 1]], [[0.84, 0], [1, 0], [1, 1], [0.74, 1]]],
  [[[0, 0], [0.42, 0], [0.34, 1], [0, 1]], [[0.44, 0], [1, 0], [1, 0.31], [0.415, 0.31]], [[0.413, 0.335], [1, 0.335], [1, 0.655], [0.387, 0.655]], [[0.385, 0.68], [1, 0.68], [1, 1], [0.36, 1]]],
  [[[0, 0], [0.62, 0], [0.40, 1], [0, 1]], [[0.64, 0], [1, 0], [1, 0.52], [0.527, 0.52]], [[0.521, 0.55], [1, 0.55], [1, 1], [0.42, 1]]],
].map((page) => page.map((four) => four.map(([x, y]) => [mix(G, 1 - G, x), mix(G * 1.6, 1 - G * 1.6, y)])));

/** What each part of a song may be shown as, and whether a scene likes one bar or two. Those of `open` begin the loud parts, so that everybody is there for it. */
const POOLS = {
  intro: { all: ['tiny', 'hook', 'stagein', 'ribbon', 'sketch', 'above', 'march', 'silhouette', 'crowd', 'panels'] },
  verse: { all: ['corner', 'close', 'bassline', 'three', 'pan', 'prints', 'kitclose', 'panels', 'words', 'sketch', 'halves', 'pair', 'eyes', 'silhouette', 'ribbon', 'carousel'] },
  build: { all: ['tunnel', 'kitclose', 'panels', 'fill', 'eyes', 'close', 'cutup', 'kickin', 'march', 'halves'] },
  chorus: { open: ['drop', 'crowd', 'leap', 'pit', 'giant', 'above'], all: ['sing', 'cutup', 'mirror', 'pit', 'fill', 'panels', 'crowd', 'carousel', 'leap', 'words', 'giant', 'above', 'silhouette', 'pair', 'prints', 'drop'] },
  solo: { open: ['solo', 'giant', 'leap', 'sketch'], all: ['frets', 'wheel', 'duel', 'hall', 'carousel', 'sketch', 'panels', 'eyes', 'march', 'pair', 'solo', 'halves', 'away', 'ribbon', 'cutup'] },
};
const LONG = new Set(['stagein', 'corner', 'three', 'pan', 'tunnel', 'panels', 'ribbon', 'carousel', 'sketch', 'words', 'duel', 'solo', 'drop', 'giant', 'crowd', 'above', 'pair', 'leap']);
/**
 * The director. A song has no fixed run of shots: each part of it, each time round, is cast from what it has gone longest without, so that a scene comes back only once the
 * others have had their turn, and in another order. The same song always gets the same film.
 */
export function direct(arr) {
  const own = arr.name.split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, arr.song.seed ?? 7), reel = [], last = new Map(), bars = arr.round / 4; let made = 0;
  function more() {
    const { part, bars: long } = arr.where(made * 4), pool = POOLS[part], end = made + long; let first = true;
    while (made < end) {
      const n = reel.length, list = first && pool.open ? pool.open : pool.all, name = list.map((k, i) => [k, Math.min(40, n - (last.get(k) ?? -30 - 10 * hash(own + i))) + 7 * hash(own * 1.7 + n * 3.1 + i * 5.3)]).sort((a, b) => b[1] - a[1])[0][0];
      // (Nobody changes places while they are being looked at.)
      const left = (long > 4 && end - made > long / 2 ? end - long / 2 : end) - made, b = Math.min(left, LONG.has(name) || (arr.bpm > 150 && hash(own + n * 2.3) < 0.5) ? 2 : 1); reel.push({ name, from: made, bars: b, i: n }); last.set(name, n); made += b; first = false;
    }
  }
  const fit = ({ tall, ...v }) => ({ y: 0, ...v, x: (v.x ?? 0) * 0.45, k: (v.k ?? 1) * 0.6, ...tall });
  function plan(beat, { tall = false } = {}) {
    beat = Math.max(0, beat); const bar = Math.floor(beat / 4 + 1e-9); while (made <= bar) more(); let i = reel.length - 1; while (reel[i].from > bar) i--;
    const { name, from, bars: long } = reel[i], b = beat - from * 4, side = hash(own + i * 1.3) < 0.5 ? 1 : -1, seed = Math.floor(hash(own * 0.7 + i * 2.9) * 997), here = worldAt(arr, beat); now = marksAt(arr, from * 4 + 0.01);
    const out = SCENES[name]({ t: clamp01(b / (long * 4)), b, beat, bars: long, side, seed, tall, here, lap: arr.where(beat).lap }); now = MARKS;
    return { effect: null, side, world: here, ...out, views: out.views.map((v) => (tall ? fit(v) : { x: 0, y: 0, k: 1, ...v })), name, scene: i, b, bars: long, cut: `${i}/${out.cut ?? ''}` };
  }
  return { plan, bars, get cuts() { while (made < bars) more(); return reel.filter((r) => r.from < bars).map((r) => r.from * 4); }, get reel() { return reel; }, to(bar) { while (made < bar) more(); return reel; } };
}
export const CAMERAS = Object.freeze({ auto: 'Montage', all: 'The whole band', voice: 'Vocals', lead: 'Lead guitar', rhythm: 'Rhythm guitar', bass: 'Bass', drums: 'Drums' });
/** One player, or all of them, and the camera going slowly to and fro. */
export function watch(camera, arr, beat, tall) {
  now = marksAt(arr, beat);
  const t = 0.5 - 0.5 * Math.cos((beat / 32) * TAU), k = tall ? 0.46 : 1.08, v = camera === 'all' ? { ...stage(t, 1), k } : { ...shot(camera, camera === 'drums' ? 'front' : 'full', t, 1), k: tall ? 0.9 : 1.15 };
  now = MARKS; return { name: camera, world: worldAt(arr, beat), scene: camera, cut: camera, effect: null, side: 1, b: beat, views: [{ x: 0, y: 0, ...v }] };
}
