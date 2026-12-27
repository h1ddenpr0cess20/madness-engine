/** The montage. The song says which scenes: a verse is small and close, a chorus is all of them at once, and a solo belongs to whoever plays it. */
import { MARKS, RISER } from './band.js';
import { clamp01, ease, hash, mix } from './montage.js';

const TAU = 2 * Math.PI, ALL = ['voice', 'lead', 'rhythm', 'bass', 'drums'], STRINGS = ['lead', 'rhythm', 'bass'];
/** From where somebody stands (their left +x, ahead +z) to the stage. */
const world = (who, [x, y, z]) => { const { at, turn } = MARKS[who], c = Math.cos(turn), s = Math.sin(turn); return [at[0] + x * c + z * s, y + (who === 'drums' ? RISER : 0), at[1] - x * s + z * c]; };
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
  low: (t, m) => ({ at: [m * mix(1.35, 0.45, ease(t)), 0.05, mix(1.75, 1.35, t)], look: [0.02, 0.84, -0.25], fov: 64, roll: m * mix(-0.2, 0.1, t) }),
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
  return { ...v, roll: v.roll ?? 0, at: world(who, v.at), look: world(who, v.look), who, show: [who], ...place };
}
/** All of them, from out front, and a little to the side from which the singer hides nobody. */
const stage = (t, m, place = {}) => ({ at: [1.05 + m * mix(-0.75, 0.75, t), mix(0.4, 1.0, t), 6.3], look: [-0.25, 1.02, 0.2], fov: 36, roll: m * mix(-0.05, 0.03, t), who: 'voice', show: ALL, ...place });
const crane = (t, m) => ({ at: [1.0 + m * mix(0.8, -0.6, ease(t)), mix(3.6, 0.5, ease(t)), mix(7.0, 5.4, t)], look: [-0.25, 0.95, 0.1], fov: 38, roll: m * 0.06, who: 'voice', show: ALL });
const pit = (t, m) => ({ at: [1.1 + m * mix(0.7, -0.4, t), 0.10, mix(4.6, 4.1, t)], look: [-0.25, 1.15, 0.2], fov: 54, roll: m * mix(0.12, -0.04, t), who: 'voice', show: ALL });
const back = (t, m) => ({ at: [m * mix(-1.6, 0.8, t), mix(1.9, 2.5, t), -4.2], look: [-0.2, 1.0, 1.2], fov: 46, roll: 0, who: 'drums', show: ALL });
export { stage };

export const REEL = [
  ['tiny', 1], ['hook', 1], ['stagein', 2],
  ['corner', 2], ['close', 1], ['bassline', 1], ['three', 2], ['pan', 2],
  ['prints', 1], ['kitclose', 1], ['tunnel', 2],
  ['drop', 2], ['sing', 1], ['cutup', 1], ['mirror', 1], ['pit', 2], ['fill', 1],
  ['solo', 2], ['frets', 1], ['wheel', 1], ['duel', 2], ['hall', 1], ['away', 1],
];
const of = (list, n) => list[Math.floor(hash(n * 3.7 + 1.3) * list.length) % list.length];
export const SCENES = {
  tiny: ({ t, side, tall }) => ({ views: [stage(t, side, { x: side * mix(0.42, 0.30, t), y: tall ? -0.4 : -0.36, k: 0.36 })] }),
  hook: ({ t, side, lap }) => ({ views: [shot('lead', of(['frets', 'neck', 'pick'], lap), t, side, { x: side * -0.24, tall: { x: 0, k: 0.8 } })] }),
  stagein: ({ t, side }) => ({ views: [{ ...crane(1 - t, side), tall: { x: 0, k: 0.44 } }] }),
  // Her alone, small, and all that dark beside her.
  corner: ({ t, side, seed }) => ({ views: [shot('voice', of(['side', 'full', 'orbit'], seed), t, side, { x: side * mix(-0.62, -0.46, t), y: of([-0.16, -0.05], seed + 1), k: 0.62, tall: { x: side * 0.1, y: -0.3, k: 0.55 } })] }),
  close: ({ t, side }) => ({ views: [shot('voice', 'face', t, side, { x: side * 0.34, k: 1.1, tall: { x: 0, k: 0.85 } })] }),
  bassline: ({ t, side, lap }) => ({ views: [shot('bass', of(['pick', 'neck', 'frets', 'low'], lap + 2), t, side, { x: side * -0.18, tall: { x: 0, k: 0.8 } })] }),
  three: ({ t, b, side, lap, tall }) => {
    const who = [['rhythm', 'pick'], ['bass', 'full'], ['drums', 'hands'], ['voice', 'face']], n = lap % 2, set = [who[(n + 3) % 4], who[n], who[n + 1]];
    return { views: set.map(([w, s], i) => shot(w, s, t, side, tall ? { x: 0, y: 0.62 - i * 0.62, k: 0.42 } : { x: side * (-0.64 + i * 0.64), y: [0.12, -0.1, 0.1][i], k: 0.72 })).filter((_, i) => b >= i) };
  },
  // One slow travel along all of them.
  pan: ({ t, side }) => ({ views: [{ at: [-0.25 + side * mix(2.8, -2.8, t), 1.15, 4.2], look: [-0.25 + side * mix(2.2, -2.2, t), 1.05, 0], fov: 42, roll: 0, who: 'voice', show: ALL, tall: { x: 0, k: 0.9 } }] }),
  // Each of them left on the page, one a beat.
  prints: ({ b, side, lap, tall }) => { const i = Math.min(3, Math.floor(b)), who = ['rhythm', 'bass', 'lead', 'voice'][(i + lap) % 4], u = i / 3; return { views: [shot(who, of(['full', 'low', 'side'], i + lap), 0.3 + 0.3 * (b - i), side, tall ? { x: side * (i % 2 ? 0.35 : -0.35), y: mix(0.68, -0.68, u), k: 0.36 } : { x: side * mix(-0.74, 0.74, u), y: i % 2 ? 0.06 : -0.10, k: 0.76 })], effect: 'prints', cut: i }; },
  kitclose: ({ t, side, lap }) => ({ views: [shot('drums', of(['hands', 'behind', 'front'], lap), t, side)] }),
  tunnel: ({ b, t, side }) => ({ views: [shot('voice', 'orbit', t, side, { k: 0.72, tall: { k: 0.5 } })], effect: 'tunnel', side, count: b * 2 }),
  // Everything.
  drop: ({ t, side }) => ({ views: [{ ...stage(t, side), k: mix(1.24, 1.08, ease(clamp01(t * 6))), y: 0.04, tall: { x: 0, k: 0.46 } }] }),
  sing: ({ t, side }) => ({ views: [shot('voice', 'low', t, side, { x: side * 0.16, k: 1.15, tall: { x: 0, k: 0.8 } }), shot('drums', 'front', t, side, { x: side * -0.66, y: 0.26, k: 0.36, tall: { x: 0.3, y: 0.66, k: 0.3 } })].reverse() }),
  // A hard cut every beat, to somebody else.
  cutup: ({ b, seed, tall }) => { const i = Math.min(3, Math.floor(b)), who = ['drums', 'lead', 'bass', 'rhythm'][(i + seed) % 4], m = hash(seed + i) < 0.5 ? 1 : -1; return { views: [shot(who, of(['low', 'pick', 'face', 'worm', 'behind'], seed * 5 + i), (b - i) * 0.4, m, { x: tall ? 0 : m * mix(0, 0.34, hash(seed + i + 3)), k: mix(0.95, 1.2, hash(seed + i + 9)) })], cut: i }; },
  mirror: ({ t, side, lap }) => ({ views: [shot(of(['rhythm', 'lead', 'bass'], lap), 'low', t, side, { x: mix(-0.40, -0.16, t), k: 0.95 })], effect: 'mirror' }),
  pit: ({ t, side, lap }) => ({ views: [{ ...(lap % 2 ? back : pit)(t, side), tall: { x: 0, k: 0.44 } }] }),
  fill: ({ t, side, lap }) => ({ views: [shot('drums', of(['bird', 'low', 'kick'], lap), t, side)] }),
  solo: ({ t, side, lap }) => ({ views: [shot('lead', of(['low', 'orbit', 'worm'], lap), t, side, { x: side * -0.12, k: 1.18, tall: { x: 0, k: 0.9 } })] }),
  frets: ({ t, side }) => ({ views: [shot('lead', 'frets', t, side, { k: 1.15, tall: { k: 0.9 } })] }),
  wheel: ({ t, side, lap }) => ({ views: [shot(STRINGS[lap % 3], 'full', t, side, { y: 0.50, k: 0.46, tall: { y: 0.36, k: 0.3 } })], effect: 'wheel', turn: side * t * 1.1 }),
  // The two guitars, back to back across the page.
  duel: ({ t, side, tall }) => ({ views: [shot('lead', 'low', t, -side, tall ? { x: 0, y: 0.48, k: 0.6 } : { x: side * -0.44, k: 1 }), shot('rhythm', 'low', t, side, tall ? { x: 0, y: -0.5, k: 0.6 } : { x: side * 0.44, k: 1 })] }),
  hall: ({ t, side, lap }) => ({ views: [shot('lead', of(['full', 'orbit'], lap), t, side, { x: side * mix(-0.34, -0.05, t), y: -0.06, k: 0.95 })], effect: 'hall', side }),
  away: ({ t, side }) => ({ views: [{ ...crane(1 - t, side), k: mix(0.8, 0.42, ease(t)), y: mix(0, -0.2, t), tall: { x: 0, k: mix(0.44, 0.30, t) } }] }),
};
export const CAMERAS = Object.freeze({ auto: 'Montage', all: 'The whole band', voice: 'Vocals', lead: 'Lead guitar', rhythm: 'Rhythm guitar', bass: 'Bass', drums: 'Drums' });
/** One player, or all of them, and the camera going slowly to and fro. */
export function watch(camera, beat, tall) {
  const t = 0.5 - 0.5 * Math.cos((beat / 32) * TAU), k = tall ? 0.46 : 1.08, v = camera === 'all' ? { ...stage(t, 1), k } : { ...shot(camera, camera === 'drums' ? 'front' : 'full', t, 1), k: tall ? 0.9 : 1.15 };
  return { name: camera, scene: camera, cut: camera, effect: null, side: 1, b: beat, views: [{ x: 0, y: 0, ...v }] };
}
