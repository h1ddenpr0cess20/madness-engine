/**
 * The director. A song is 52 bars, and there is a scene for every part of it: none comes twice, no angle is used twice, and there is never more
 * than one of him on the page. What is hypnotic about it has to come from the light.
 *
 * A scene is { bars, cue (rig.js), make({ t (0 to 1 through it), beat (into it), side (1 or -1), pose, tall }) }, giving { view, and what is to be
 * otherwise than usual: pose, cue, granite }. Distances are in radii of him.
 */
import { FORM_LENGTH } from 'madness-engine/music/theory';
import { clamp01, ease, hash, mix } from './camera.js';

const TAU = 2 * Math.PI;
/** A camera on a sphere about him: round (0 is in front), up, how far. */
const from = (round, up, far) => [Math.sin(round) * Math.cos(up) * far, Math.sin(up) * far, Math.cos(round) * Math.cos(up) * far];
const V = (at, more = {}) => ({ at, look: [0, 0, 0], fov: 40, roll: 0, x: 0, y: 0, k: 1, ...more });

/** The angles of the fast cuts: close and whole by turns, each from somewhere new. `n` counts them through the song. */
export function cutOf(n, u, side, tall) {
  const close = n % 2 === 0, round = n * 2.39996 + 0.4, up = [-0.75, 0.2, 0.95, -0.2, 0.55, -1.15, 1.3][n % 7], far = close ? 1.95 + 0.5 * hash(n + 3) : 3.6 + 1.6 * hash(n + 4), m = (n >> 1) % 2 ? side : -side;
  return {
    cue: ['cross', 'pars', 'foot', 'heads'][(n * 3 + (n >> 2)) % 4],
    view: V(from(round + 0.12 * u * m, up, far - 0.15 * u), { fov: close ? 58 : 36, roll: m * mix(0.1, 0.5, hash(n + 7)), x: tall ? 0 : m * mix(0.12, 0.5, hash(n + 9)), y: mix(-0.18, 0.2, hash(n + 5)), k: close ? 1.15 : mix(0.55, 0.95, hash(n + 2)) }),
  };
}

export const SCENES = {
  // ——— Quiet.
  ember: { bars: 2, cue: 'lantern', make: ({ t, side, tall }) => ({ view: V([side * 0.7, -0.35, 5], { fov: 38, x: side * (tall ? 0.2 : mix(0.62, 0.54, t)), y: -0.42, k: 0.36 }) }) },
  horizon: { bars: 2, cue: 'dawn', make: ({ t, side }) => ({ view: V([0, 0.7, 3.2], { fov: 34, x: side * -0.16, y: mix(-2.3, -1.95, t), k: 2.5, roll: side * mix(-0.16, -0.05, t) }) }) },
  far: { bars: 2, cue: 'ghost', make: ({ t, side, tall }) => ({ view: V(from(side * 0.9, 0.3, 6.5), { fov: 36, x: side * (tall ? 0.1 : mix(0.44, 0.5, t)), y: mix(0.4, 0.46, t), k: 0.24 }) }) },
  phases: { bars: 2, cue: 'phase', make: ({ t, side, tall }) => ({ view: V(from(side * 2.1, 0.12, 4), { fov: 36, x: tall ? 0 : side * 0.42, y: 0.06, k: mix(0.66, 0.74, t) }) }) },
  // ——— The verses.
  grain: { bars: 1, cue: 'rake', make: ({ t, side, pose, tall }) => ({ view: V([side * mix(-0.75, 0.2, t), 0.62 + pose.y, tall ? 2.3 : 1.6], { look: [side * mix(-0.1, 0.5, t), 0.1 + pose.y, 0.3], fov: 50, roll: side * -0.35 }) }) },
  giant: { bars: 1, cue: 'pars', drawn: 'rings', make: ({ t, side, tall }) => ({ view: V([side * mix(1.5, 0.9, ease(t)), -1.15, 2], { look: [0, 0.18, 0], fov: 68, roll: side * mix(-0.24, -0.06, t), x: tall ? 0 : side * -0.2, k: tall ? 1 : 1.3 }) }) },
  crossing: { bars: 2, cue: 'heads', make: ({ t, side, pose }) => ({ view: V([0, 0.15, 5], { fov: 38, x: side * mix(-1.05, 1.0, t), y: -0.1, k: 0.62 }), pose: { ...pose, yaw: side * 1.57, pitch: side * t * 9 } }) },
  // He comes at the camera from far off, and over it on the bar line.
  rollover: { bars: 1, cue: 'pars', make: ({ t, pose }) => { const z = mix(-15, 3.3, t ** 1.7); return { view: V([0.12, -0.55, 4.3], { look: [0, -0.1, 0], fov: 62 }), pose: { ...pose, y: Math.abs(Math.sin(t ** 1.7 * 13)) * 0.45 * (1 - t), z, yaw: 0, lean: 0, pitch: z / 0.93, squash: 0 } }; } },
  eclipse: { bars: 2, cue: 'eclipse', make: ({ t, pose }) => ({ view: V([0, 0, 4.4], { fov: 38, k: mix(0.62, 1.12, ease(t)), y: 0.02, roll: mix(0, 0.5, t) }), pose: { ...pose, y: pose.y * 0.3 } }) },
  edge: { bars: 2, cue: 'cross', make: ({ t, side, tall }) => ({ view: V(from(side * -0.8, 0.5, 3.6), { fov: 40, x: side * mix(-1.02, -0.9, t), y: tall ? 0.3 : 0, k: 2 }) }) },
  ballroom: { bars: 2, cue: 'ball', drawn: 'dots', make: ({ t, side, pose }) => ({ view: V(from(side * (0.4 + t * 0.8), 0.75, 3.1), { fov: 44, roll: side * mix(0.2, -0.3, t), x: side * 0.12, k: 1.05 }), pose: { ...pose, y: pose.y * 0.4 } }) },
  // From where the lantern hangs, swinging with it.
  lookdown: { bars: 1, cue: 'heads', make: ({ t, side }) => ({ view: V([Math.sin(t * TAU * 0.5) * side * 0.9, 4.6, 0.3], { fov: 40, roll: side * mix(0.7, 1.6, t), x: side * 0.3, k: 0.8 }) }) },
  // From one corner to the next, a bounce to a beat.
  ricochet: { bars: 1, cue: 'heads', make: ({ beat, side, pose, tall }) => {
    const spots = [[-0.72, -0.5], [-0.28, 0.5], [0.2, -0.45], [0.68, 0.42], [1.2, -0.6]], i = Math.min(3, Math.floor(beat)), u = beat - i, a = spots[i], b = spots[i + 1], w = tall ? 0.6 : 1;
    return { view: V([0, 0.2, 5], { fov: 38, x: side * w * mix(a[0], b[0], u), y: mix(a[1], b[1], u), k: 0.4 }), pose: { ...pose, y: 0, squash: 0.2 * Math.exp(-u * 7) * Math.cos(u * 12), pitch: beat * 2.6, yaw: side * 0.8 } };
  } },
  // He drops on the camera, and is there on the bar line.
  underfoot: { bars: 1, cue: 'foot', make: ({ t, side, pose }) => ({ view: V([0.05, -1.75, 0.35], { look: [0, 6, 0], fov: 74, roll: side * mix(0.2, 0.9, t) }), pose: { ...pose, y: mix(9.5, 0.1, t ** 1.9), pitch: t * 6, squash: 0 } }) },
  // ——— The choruses.
  slam: { bars: 1, cue: 'foot', ring: true, make: ({ t, side, tall }) => ({ view: V([side * 2.2, 0.75, mix(2.7, 2.3, t)], { look: [0, -0.1, 0], fov: 52, roll: side * 0.1, x: tall ? 0 : side * 0.18, y: -0.06, k: 1.2 }) }) },
  spiral: { bars: 2, cue: 'laser', drawn: 'spiral', make: ({ t, side, pose }) => ({ view: V([0.02, mix(0.5, -0.3, t), mix(3.5, 2.75, ease(t))], { fov: 42, roll: side * mix(0, 1.1, t) }), pose: { ...pose, y: pose.y * 0.25 } }) },
  orbit: { bars: 2, cue: 'pars', make: ({ t, side }) => ({ view: V(from(side * (0.5 + t * TAU * 0.7), mix(-0.55, 0.5, ease(t)), 3), { fov: 46, roll: side * 0.14 * Math.sin(t * TAU), x: side * mix(0.25, -0.25, t) }) }) },
  vertigo: { bars: 2, cue: 'heads', make: ({ t }) => { const d = mix(9, 1.75, ease(t)); return { view: V([0.1, -0.25, d], { fov: (2 * Math.atan(1.42 / d) * 360) / TAU }) }; } },
  // Round him a hand's breadth off, like a moon.
  skim: { bars: 2, cue: 'laser', drawn: 'contour', make: ({ t, side, pose }) => { const a = side * t * 3.4 + 1, at = from(a, 0.25 * Math.sin(t * 5), 1.62), to = from(a + side * 0.95, 0.05, 0.95); return { view: V([at[0], at[1] + pose.y, at[2]], { look: [to[0], to[1] + pose.y, to[2]], fov: 70, roll: side * -0.3 }) }; } },
  headbang: { bars: 1, cue: 'cross', make: ({ t, side, pose }) => ({ view: V([side * 3.1, mix(-0.1, 0.1, t), 0.2], { fov: 38, x: side * -0.24, k: 1.12 }), pose: { ...pose, yaw: 0 } }) },
  halo: { bars: 2, cue: 'fan', make: ({ t, side }) => ({ view: V([0.02, 4.2, 0.05], { fov: 36, x: side * mix(0.42, -0.34, t), y: mix(0.25, -0.2, t), k: mix(0.36, 0.6, t), roll: side * t * 1.8 }) }) },
  pendulum: { bars: 2, cue: 'pars', make: ({ beat, side }) => { const s = Math.sin((beat * Math.PI) / 2); return { view: V([side * 2.1 * s, -0.95 + 0.6 * s * s, 2.5], { fov: 56, roll: side * -0.5 * s, y: 0.05 }) }; } },
  bow: { bars: 1, cue: 'crown', make: ({ t, side, tall }) => ({ view: V([side * 0.3, -0.5, 3.6], { look: [0, 0.1, 0], fov: mix(46, 52, t), roll: side * 0.1, x: tall ? 0 : side * -0.12 }) }) },
  // ——— The solo, and the last chorus.
  spin: { bars: 1, cue: 'cross', make: ({ t, side, pose }) => ({ view: V(from(side * -0.6, -0.42, 2.5), { fov: 54, x: side * -0.15, roll: side * -0.2 }), pose: { ...pose, pitch: pose.pitch + 10 * t * t, yaw: pose.yaw + 5 * t } }) },
  dive: { bars: 2, cue: 'cross', make: ({ t, side, pose }) => { const d = mix(12, 1.28, ease(t) ** 0.7), a = side * (2.6 + t * 1.3); return { view: V([Math.sin(a) * d, 0.35 * d * (1 - t) + 0.25 + pose.y * t, Math.cos(a) * d], { look: [0, 0.2 * t + pose.y * t, 0], fov: 52, roll: side * t * 0.9 }) }; } },
  // The same view, held; it is the stone that is cut.
  quarry: { bars: 1, cue: 'pars', make: ({ beat, side, t }) => ({ view: V(from(side * 0.35, 0.28, 3.3), { fov: 42, k: mix(1, 1.12, t), roll: side * -0.08 }), granite: ['white', 'pink', 'black', 'green'][Math.min(3, Math.floor(beat + 1e-6))], shift: Math.floor(beat + 1e-6) }) },
  freeze: { bars: 1, cue: 'flash', make: ({ beat, side, tall }) => { const i = Math.floor(beat + 1e-6); return { view: V(from(side * (1.9 + i * 0.5), -0.1 - 0.25 * i, 3.4 - 0.35 * i), { fov: 44, x: tall ? 0 : side * [0.4, -0.3, 0.18, 0][Math.min(3, i)], roll: side * 0.15 * i }), cut: i }; } },
  capsize: { bars: 2, cue: 'foot', make: ({ t, side }) => ({ view: V([side * -1.4, 1.2, 2.7], { fov: 50, roll: side * Math.PI * ease(t), y: mix(0.1, -0.1, t), k: 1.05 }) }) },
  wings: { bars: 1, cue: 'pars', make: ({ t, side, tall }) => ({ view: V([side * mix(-1.2, -0.7, t), 0.9, -2.3], { look: [0, 0.1, 0.4], fov: 62, roll: side * -0.12, x: tall ? 0 : side * 0.3 }) }) },
  encore: { bars: 2, cue: 'fan', make: ({ t, side, pose }) => ({ view: V([side * mix(0.8, 0, t), -0.5, 4.2], { fov: 40, x: side * mix(0.5, 0, ease(t)), y: mix(-0.3, 0, ease(t)), k: mix(0.3, 1.3, t ** 1.6), roll: side * mix(0.2, -0.1, t) }), pose: { ...pose, y: pose.y * 0.4 } }) },
};
for (const n of [1, 2, 3, 4, 5]) SCENES[`cuts${n}`] = { bars: 1, cuts: true };

/** A song's scenes, part by part. Each part ends on its fill, which is where the fast cuts are. */
export const SONG = [
  ['ember', 'horizon'],
  ['grain', 'giant', 'crossing', 'eclipse', 'cuts1', 'rollover'],
  ['slam', 'spiral', 'orbit', 'vertigo', 'cuts2'],
  ['edge', 'ballroom', 'lookdown', 'ricochet', 'cuts3', 'underfoot'],
  ['headbang', 'skim', 'halo', 'pendulum', 'cuts4'],
  ['far', 'phases'],
  ['spin', 'dive', 'bow'],
  ['quarry', 'freeze', 'capsize', 'wings', 'encore', 'cuts5'],
];

/** The next time round the song the scenes of a part come in another order (its first and its last keep their places), on the other side of the page. */
function reelOf(lap) {
  return SONG.flatMap((part, p) => {
    if (part.length < 4 || !lap) return part;
    const middle = part.slice(1, -1), turn = 1 + ((lap - 1 + p) % (middle.length - 1 || 1)); return [part[0], ...middle.slice(turn), ...middle.slice(0, turn), part.at(-1)];
  });
}

/**
 * `reel` is [[name, bars, venue id], ...] for a film with its own order; without one it is the song, over and over.
 * `scenes(beats)` gives them from the top, and `plan(beat, ...)` what is to be seen at a beat.
 */
export function createDirector({ score, reel = null, seed = 0 }) {
  const laps = new Map();
  function lapOf(lap) {
    if (!laps.has(lap)) { let bar = lap * FORM_LENGTH, n = 0; laps.set(lap, (reel ?? reelOf(lap + seed).map((name) => [name])).map(([name, bars = SCENES[name].bars, venue = null], i) => { const s = { name, venue, from: bar * 4, to: (bar + bars) * 4, number: lap * 100 + i, first: n }; bar += bars; if (SCENES[name].cuts) { s.cuts = [0, ...score.accents(s.from / 4)]; n += s.cuts.length; } return s; })); }
    return laps.get(lap);
  }
  const sceneAt = (beat) => { const list = lapOf(reel ? 0 : Math.floor(beat / (FORM_LENGTH * 4) + 1e-9)); return list.find((s) => beat < s.to - 1e-6) ?? list.at(-1); };
  return {
    sceneAt,
    /** When the picture is cut, in beats, up to `beats`. */
    cuts(beats) { const out = []; for (let b = 0; b < beats;) { const s = sceneAt(b); out.push(...(s.cuts ?? (s.name === 'freeze' ? [0, 1, 2, 3] : [0])).map((c) => s.from + c)); if (s.to <= b) break; b = s.to; } return out.filter((b) => b < beats); },
    plan(beat, { pose, tall = false }) {
      const s = sceneAt(beat), scene = SCENES[s.name], into = beat - s.from, side = (s.number + Math.floor(s.number / 100) + seed) % 2 ? 1 : -1, t = clamp01(into / (s.to - s.from));
      if (!s.cuts) return { cue: scene.cue, drawn: scene.drawn, ring: scene.ring, pose, t, ...scene.make({ t, beat: into, side, pose, tall }), scene: s };
      const i = s.cuts.filter((c) => c <= into + 1e-6).length - 1, to = s.cuts[i + 1] ?? 4;
      return { pose, t, shift: i, cut: i, ...cutOf(s.first + i, clamp01((into - s.cuts[i]) / (to - s.cuts[i])), side, tall), scene: s };
    },
  };
}
