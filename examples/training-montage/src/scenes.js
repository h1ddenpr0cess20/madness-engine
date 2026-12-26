/**
 * The director: for a beat, what he is doing and which views of it are on the page. Each scene is ({ t (0 to 1 through it), b (beats into it), beat, at (the scene in the score), tall, aspect })
 * to { state, views, ... }. A view may have a `state` of its own, be a `flat` shape in one ink, or be `still` (nothing drawn over it). He faces +z; the bag hangs in front of him there.
 */
import { ease, hash, mix } from './montage.js';

const bagged = (at, beat, more) => ({ drill: 'bag', beat, blows: at.lands.filter((e) => e.move), ...more });
const SIDE = { at: [3.6, 0.95, 0.35], look: [0, 1, 0.35], fov: 36 };

/** Close on where a blow lands, from the side `m`. */
const near = (p, m, wide = 1) => ({ at: [p[0] + m * 0.95 * wide, p[1] - 0.12, p[2] - 0.05], look: [p[0], p[1] + 0.05, p[2] - 0.12], fov: 46, roll: m * 0.12 });

export const DIRECT = {
  alone: ({ t, beat, at }) => ({ state: bagged(at, beat), views: [{ at: [3.4, 1.3, 1.6], look: [0, 1.1, 0.4], fov: 36, x: mix(-0.66, -0.56, t), y: -0.42, k: 0.3, tall: { x: -0.2, y: -0.5, k: 0.3 } }] }),
  eyes: ({ t, beat }) => ({ state: { drill: 'guard', beat, alone: true }, views: [{ at: [mix(0.42, 0.3, t), 1.5, 1.12], look: [0.0, 1.62, 0.1], fov: mix(34, 29, t), roll: 0.06, x: 0.3, y: 0.04, tall: { x: 0.1, k: 0.62 } }] }),
  first: ({ t, beat, at }) => ({ state: bagged(at, beat), views: [{ at: [mix(1.9, 1.6, t), 0.12, mix(1.5, 1.75, t)], look: [0, 1.24, 0.4], fov: 68, roll: mix(0.2, 0.12, t), x: 0.04, k: 1.5, tall: { k: 0.8 } }] }),
  miles: ({ t, beat }) => ({ state: { drill: 'run', beat }, views: [{ ...SIDE, look: [0, 1, 0], at: [3.6, 0.8, 0.5], x: mix(1.12, -1.12, t), y: -0.16, k: 0.72, tall: { x: mix(1.3, -1.3, t), k: 0.5 } }] }),
  floor: ({ b, t, beat }) => ({ state: { drill: 'push', beat }, views: [b < 4
    ? { at: [mix(1.35, 1.05, t * 2), 0.08, 1.7], look: [0, 0.36, 0.25], fov: 62, roll: -0.14, x: -0.1, k: 1.55, tall: { k: 0.75 } }
    // His face comes down at the lens.
    : { at: [mix(0.24, 0.1, t * 2 - 1), 0.07, 1.78], look: [0, 0.4, 0.5], fov: 62, roll: 0.1, x: 0.14, k: 1.25, tall: { x: 0, k: 0.72 } }] }),
  split: ({ b, beat, at, tall }) => ({ views: [
    { state: { drill: 'rope', beat }, at: [1.2, 0.35, 2.6], look: [0, 1, 0], fov: 50, roll: 0.05, x: -0.66, y: 0.02, k: 0.86, tall: { x: -0.35, y: 0.55, k: 0.48 } },
    { state: { drill: 'push', beat: beat + 1 }, at: [0.25, 0.22, 2.35], look: [0, 0.38, 0.4], fov: 46, roll: -0.08, x: 0.02, y: -0.4, k: 0.8, tall: { x: 0.2, y: -0.05, k: 0.42 } },
    { state: bagged(at, beat), at: [-1.7, 0.7, 1.9], look: [0, 1.12, 0.4], fov: 56, roll: -0.07, x: 0.6, y: 0.08, k: 0.92, tall: { x: 0.05, y: -0.6, k: 0.46 } },
  ].filter((_, i) => b >= i * 2 || (tall && i === 0)) }),
  combo: ({ b, beat, at, spot }) => {
    const i = [0.5, 1.5, 2, 3].filter((c) => b >= c).length, state = bagged(at, beat);
    return { state, views: [[
      () => ({ ...near(spot(state.blows, 0), 1), x: -0.3, k: 0.95 }),
      () => ({ at: [-2.1, 0.2, 1.5], look: [0, 1.2, 0.3], fov: 62, roll: -0.2, x: 0.16, k: 1.45, tall: { k: 0.8 } }),
      () => ({ at: [0.25, 2.9, 0.1], look: [0, 1.2, 0.36], fov: 50, roll: 0.7, x: -0.25, k: 1.25, tall: { k: 0.8 } }),
      () => ({ ...near(spot(state.blows, 3), -1, 0.85), at: [-1.15, 1.05, 0.75], x: 0.1, k: 0.95 }),
      () => ({ at: [-1.55, 0.05, 1.15], look: [0, 1.02, 0.35], fov: 78, roll: -0.28, x: 0.08, k: 1.5, tall: { k: 0.8 } }),
    ][i]()] };
  },
  ring: ({ b, t, beat }) => ({ state: { drill: 'rope', beat }, views: [b < 4
    ? { at: [mix(-0.35, 0.3, t * 2), 0.04, 1.62], look: [0, 0.98, 0], fov: 82, roll: mix(0.12, -0.1, t * 2), k: 1.2, tall: { k: 0.72 } }
    : { at: [0.02, -2.2, 0.32], look: [0, 0.8, 0.02], fov: 58, roll: mix(0, 1.9, t * 2 - 1), x: 0.12, k: 1.9, tall: { x: 0, k: 1.1 } }] }),
  // Every half beat he leaves his shape behind, and it falls toward the eye, turning: the newest is the smallest.
  tunnel: ({ b, t, beat, at }) => {
    const now = Math.floor(b * 2 + 1e-6), into = b * 2 - now, view = { at: [mix(-0.7, 0.7, t), 0.3, 2.9], look: [0, 0.98, 0], fov: 46, k: 0.42 }, small = 0.8;
    const left = Array.from({ length: Math.min(6, now + 1) }, (_, i) => ({ ...view, state: { drill: 'run', beat: at.from + (now - i) / 2 }, k: view.k * 1.5 ** (i + into), roll: 0.11 * (i + into), tall: { k: view.k * small * 1.5 ** (i + into) }, flat: (now - i) % 4 })).reverse();
    return { state: { drill: 'run', beat }, views: [...left, { ...view, tall: { k: view.k * small } }] };
  },
  // One a beat, and each stays where it was.
  prints: ({ b, beat, at }) => { const now = Math.min(3, Math.floor(b + 1e-6)), hit = (to) => bagged(at, to, { hold: true, alone: true }); return { state: hit(beat), views: [
    { ...SIDE, at: [3.4, 1.1, 0.3] }, { at: [2.6, 0.2, 0.9], look: [0, 1, 0.3], fov: 48, roll: 0.1 }, { at: [-2.4, 0.4, 1.4], look: [0, 1.05, 0.2], fov: 48, roll: -0.08 }, { at: [2.2, 0.15, 1.7], look: [0, 1, 0.2], fov: 52, roll: 0.12 },
  ].slice(0, now + 1).map((v, i) => ({ ...v, x: mix(-0.72, 0.7, i / 3), y: i % 2 ? 0.16 : -0.14, k: 0.84, tall: { x: i % 2 ? 0.3 : -0.3, y: mix(0.68, -0.68, i / 3), k: 0.38 }, ...(i < now && { state: hit(at.from + i + 0.98), still: true }) })) }; },
  kick: ({ b, t, beat, at }) => ({ state: bagged(at, beat), views: [b < 2
    ? { at: [-1.75, 0.02, mix(1.45, 1.25, t * 2)], look: [0, 1.12, 0.4], fov: 74, roll: -0.24, x: 0.02, k: 1.6, tall: { k: 0.8 } }
    : { at: [mix(1.9, 1.5, t * 2 - 1), 0.5, 2.0], look: [0, 1.05, 0.35], fov: 56, roll: 0.16, x: -0.1, k: 1.3, tall: { k: 0.7 } }] }),
  // Six of him, running round the sun.
  sun: ({ t, beat, tall, aspect }) => { const turn = -t * 2.1, far = tall ? 0.34 : 0.61; return { state: { drill: 'run', beat }, turn, sun: true, views: Array.from({ length: 6 }, (_, i) => { const a = turn + (i / 6) * 2 * Math.PI, on = { x: (far * Math.sin(a)) / aspect, y: far * Math.cos(a), k: tall ? 0.23 : 0.42 }; return { at: [3.6, 0.9, 0.3], look: [0, 0.96, 0], fov: 36, roll: a, ...on, tall: on }; }) }; },
  onearm: ({ t, beat }) => ({ state: { drill: 'push', beat, one: true, rate: 2 }, views: [
    { at: [mix(-0.95, -0.8, t), 0.05, 1.15], look: [0, 0.3, 0.42], fov: 66, roll: 0.16, x: -0.28, k: 1.15, tall: { x: 0, y: 0.35, k: 0.7 } }, { at: [3.2, 1.5, 1.2], look: [0, 0.3, 0], fov: 38, x: 0.68, y: -0.62, k: 0.36, tall: { x: 0.3, y: -0.6, k: 0.26 } }] }),
  // What the bag sees.
  target: ({ t, beat, at }) => ({ state: bagged(at, beat, { alone: true }), views: [{ at: [0, 1.36, 1.2], look: [0, 1.4, 0], fov: mix(76, 88, t), roll: mix(-0.06, 0.08, t), y: -0.04, tall: { k: 0.8 } }] }),
  frenzy: ({ b, beat, at, spot }) => {
    const i = Math.min(7, Math.floor(b * 2 + 1e-6)), blows = at.lands.filter((e) => e.move), cut = at.from + i / 2, by = (n) => ({ drill: 'bag', beat, blows: [blows[n]] });
    return { ...[
      () => ({ state: by(0), views: [{ at: [1.75, 0.15, 1.6], look: [0, 1.15, 0.35], fov: 66, roll: 0.22, x: 0.1, k: 1.5, tall: { k: 0.8 } }] }),
      () => ({ state: { drill: 'push', beat: beat - cut, rate: 2 }, views: [{ at: [0.5, 0.12, 1.45], look: [0, 0.36, 0.5], fov: 58, roll: -0.2, x: -0.3, k: 1.1 }] }),
      () => ({ state: by(1), views: [{ at: [0.2, 3, 0.2], look: [0, 1.2, 0.36], fov: 48, roll: -0.8, x: 0.3, k: 1.0, tall: { k: 0.7 } }] }),
      () => ({ state: { drill: 'rope', beat: beat - cut, rate: 2 }, views: [{ at: [0.9, 0.06, 1.7], look: [0, 0.75, 0], fov: 76, roll: 0.2, x: -0.2, k: 1.7, tall: { k: 0.9 } }] }),
      () => ({ state: by(2), views: [{ ...near(spot([blows[2]], 0), 1, 0.9), x: 0.25, k: 1.2 }] }),
      () => ({ state: { drill: 'run', beat: beat - cut }, views: [{ at: [0.6, 0.02, 2.1], look: [0, 0.95, 0], fov: 66, roll: -0.16, x: -0.4, k: 0.8 }] }),
      () => ({ state: by(3), views: [{ at: [1.5, 0.3, 1.95], look: [0, 1.05, 0.35], fov: 62, roll: 0.2, x: 0.12, k: 1.4, tall: { k: 0.8 } }] }),
      () => ({ state: by(4), views: [{ at: [-1.5, 0.02, 1.2], look: [0, 1.02, 0.35], fov: 82, roll: -0.3, x: 0.05, k: 1.75, tall: { k: 0.9 } }] }),
    ][i]() };
  },
  hush: ({ b, t, beat, at }) => ({ state: { drill: 'finish', beat: beat - at.to }, views: [b < 2
    ? { at: [mix(0.72, 0.6, t * 2), 1.42, 0.92], look: [0.02, 1.5, 0], fov: 34, roll: 0.1, x: -0.3, k: 1.05, tall: { x: 0, k: 0.7 } }
    : { ...SIDE, x: 0, y: -0.06, k: mix(0.2, 0.225, t * 2 - 1) }] }),
  finish: ({ b, t, beat, at }) => ({ state: { drill: 'finish', beat: beat - at.from }, rays: b < 4 ? 1 : 0.6, views: [b < 4
    ? { at: [mix(1.85, 2.15, ease(t * 2)), 0.55, mix(1.2, 1.35, t * 2)], look: [0, 1.15, 0.3], fov: 64, roll: mix(-0.2, -0.12, t * 2), x: 0.04, y: -0.14, k: 1.4, tall: { k: 0.8 } }
    : { at: [-0.75, 1.62, -1.75], look: [0.12, 1.35, 3], fov: 60, roll: 0.08, x: -0.05, k: 1.35, tall: { k: 0.9 } }] }),
  champion: ({ t, beat, at }) => ({ state: { drill: 'champion', beat: beat - at.from, caped: true }, sunrise: t, views: [{ at: [mix(0.75, -0.35, ease(t)), 0.02, 2.5], look: [0, 1.22, 0], fov: 60, roll: mix(0.08, -0.02, t), k: mix(1.35, 1.02, ease(t)), y: -0.06, tall: { k: 0.72 } }] }),
  home: ({ t, b, beat }) => ({ state: { drill: 'rest', beat, caped: true, fallen: (b - 4) * 0.5 }, views: [{ at: [1.1, 0.9, 5], look: [0.4, 0.95, 0], fov: 36, x: mix(0.56, 0.52, t), y: -0.44, k: 0.27, tall: { x: 0.1, y: -0.5, k: 0.27 } }] }),
};

// ——— The nights he makes up: any drill, in any of these, from either side.

/** Where a drill is about: its middle, and how high a picture of all of him is. */
const ABOUT = { bag: [0, 1, 0.35], shadow: [0, 1, 0.2], guard: [0, 1, 0.35], run: [0, 0.98, 0], rope: [0, 1.02, 0], push: [0, 0.32, 0.1], onearm: [0, 0.32, 0.1], squat: [0, 0.85, 0] };
const onFloor = (d) => d === 'push' || d === 'onearm', put = (v, more) => ({ ...v, ...more, tall: { ...v.tall, ...more.tall } });
/** The other side of him, and of the page. */
const flip = (v, m) => (m > 0 ? v : { ...v, at: [-v.at[0], v.at[1], v.at[2]], look: [-v.look[0], v.look[1], v.look[2]], roll: -(v.roll ?? 0), x: -(v.x ?? 0), tall: { ...v.tall, x: -(v.tall?.x ?? 0) } });
const pick = (list, n) => list[Math.floor(hash(n) * list.length) % list.length];

/** All of him, plainly: from the side, from in front to one side, from low in front, from above. He is about two thirds of the page high at k 1. */
const WIDE = [
  (d) => ({ at: [3.6, ABOUT[d][1], ABOUT[d][2]], look: ABOUT[d], fov: 36 }), (d, t) => ({ at: [mix(2.3, 2.7, t), 0.45, 2.7], look: ABOUT[d], fov: 36 }),
  (d, t) => ({ at: [mix(1.6, 1.1, t), 0.14, 3.1], look: ABOUT[d], fov: 38, roll: 0.05 }), (d, t) => ({ at: [mix(2.2, 1.8, t), 2.7, 2], look: ABOUT[d], fov: 38, roll: -0.08 }),
];
/** Lying on the floor by him, with a short lens: he fills the page. */
const LOW = {
  bag: [(t) => ({ at: [mix(1.9, 1.6, t), 0.12, mix(1.5, 1.75, t)], look: [0, 1.24, 0.4], fov: 68, roll: 0.17, x: 0.04, k: 1.5 }), (t) => ({ at: [-1.75, 0.04, mix(1.45, 1.25, t)], look: [0, 1.12, 0.4], fov: 74, roll: -0.24, x: 0.02, k: 1.55 }), (t) => ({ at: [mix(1.9, 1.6, t), 0.5, 2], look: [0, 1.05, 0.35], fov: 56, roll: 0.16, x: -0.1, k: 1.25 })],
  shadow: [(t) => ({ at: [mix(0.9, 0.6, t), 0.08, 1.9], look: [0, 1.12, 0.2], fov: 66, roll: 0.14, k: 1.25 }), (t) => ({ at: [0.1, 1.05, mix(2.3, 1.9, t)], look: [0, 1.3, 0], fov: 58, roll: -0.08, k: 1.2 })],
  run: [(t) => ({ at: [mix(0.75, 0.5, t), 0.04, 2.05], look: [0, 0.98, 0], fov: 64, roll: -0.16, x: -0.12, k: 1.1 }), (t) => ({ at: [mix(1.5, 1.25, t), 0.1, 1.2], look: [0, 0.95, 0], fov: 70, roll: 0.16, k: 1.2 })],
  rope: [(t) => ({ at: [mix(-0.35, 0.3, t), 0.04, 1.62], look: [0, 0.98, 0], fov: 82, roll: mix(0.12, -0.1, t), k: 1.2 }), () => ({ at: [0.9, 0.06, 1.7], look: [0, 0.85, 0], fov: 76, roll: 0.2, x: -0.1, k: 1.35 })],
  push: [(t) => ({ at: [mix(1.35, 1.05, t), 0.08, 1.7], look: [0, 0.42, 0.25], fov: 62, roll: -0.14, x: -0.1, y: -0.1, k: 1.3 }), () => ({ at: [0.5, 0.12, 1.55], look: [0, 0.36, 0.45], fov: 58, roll: -0.2, x: -0.2, k: 1.1 })],
  squat: [(t) => ({ at: [mix(0.8, 0.5, t), 0.06, 1.9], look: [0, 0.85, 0], fov: 66, roll: 0.12, k: 1.2 }), (t) => ({ at: [1.6, 0.5, mix(1.3, 1.6, t)], look: [0, 0.85, 0], fov: 58, roll: -0.12, k: 1.15 })],
};
LOW.guard = LOW.shadow; LOW.onearm = LOW.push;
/** His face, wherever it has got to (`face`: the camera goes with it). */
const FACE = [(t) => ({ face: true, at: [mix(0.72, 0.6, t), 1.42, 0.92], look: [0.02, 1.52, 0.08], fov: 36, roll: 0.1, x: -0.3, k: 1.05, tall: { x: 0, k: 0.7 } }), (t) => ({ face: true, at: [mix(0.34, 0.22, t), 1.36, 1.15], look: [0, 1.52, 0.08], fov: 34, roll: -0.08, x: 0.3, k: 1, tall: { x: 0, k: 0.7 } })];
const CLOSE = {
  bag: [FACE[0]], shadow: FACE, guard: FACE,
  run: [...FACE, (t) => ({ at: [mix(1.3, 1.1, t), 0.16, 0.7], look: [0, 0.34, 0], fov: 58, roll: 0.12, x: -0.2, k: 1.1, tall: { x: 0, k: 0.7 } })],
  rope: [...FACE, (t) => ({ at: [mix(0.8, 0.6, t), 0.1, 1.05], look: [0, 0.22, 0], fov: 60, roll: -0.14, x: 0.15, k: 1.15, tall: { x: 0, k: 0.75 } })],
  push: [(t) => ({ at: [mix(0.24, 0.1, t), 0.07, 1.78], look: [0, 0.4, 0.5], fov: 62, roll: 0.1, x: 0.14, k: 1.25, tall: { x: 0, k: 0.72 } })],
  squat: [() => ({ at: [0.66, 1.0, 1.25], look: [0, 1.15, 0.1], fov: 52, roll: 0.1, x: -0.25, k: 1.05, tall: { x: 0, k: 0.7 } })],
};
CLOSE.onearm = CLOSE.push;
const TOP = (d, t, n = 0) => ({ at: [0.25, onFloor(d) ? 2.6 : 3, ABOUT[d][2] - 0.2], look: ABOUT[d], fov: 50, roll: mix(0.5, 0.9, t) + 6.28 * Math.floor(hash(n) * 3) / 3, x: -0.15, k: onFloor(d) ? 1 : 1.25, tall: { x: 0, k: 0.75 } });
const WORM = (d, t) => ({ at: [0.02, -2.4, ABOUT[d][2] + 0.2], look: [0, 0.8, ABOUT[d][2]], fov: 54, roll: mix(0, 1.6, t), k: 1.3 });
const low = (d, t, n) => { const v = pick(LOW[d], n)(t); return { ...v, tall: { k: v.k * 0.55 } }; }, wide = (d, t, n) => WIDE[Math.floor(hash(n) * 4) % 4](d, t), close = (d, t, n) => pick(CLOSE[d], n)(t);

/** What he is doing at `beat` of the scene `at`. */
function doing(at, beat, alone = false) {
  const d = at.drill, air = d === 'shadow', blows = at.lands.filter((e) => e.move);
  if (d === 'bag' || air) return blows.length ? { drill: 'bag', beat, blows, alone: air || alone } : { drill: 'guard', beat, alone: air || alone };
  return { drill: d, ...(d === 'onearm' && { drill: 'push', one: true, rate: 2 }), beat };
}
/** When a cut-up cuts, in beats into the scene: on what lands, half a beat apart at least, or on the beats. */
export const cutsOf = (at) => { const b = at.lands.filter((e) => e.move).map((e) => e.beat - at.from).filter((c) => c > 0.4); return b.length > 1 ? b : [1, 2, 3]; };

/** ({ t, b, beat, at, d (the drill), n (a number of its own), aspect }) to { views, ... }, for his right side; the left is made from it. */
const MADE = {
  open: ({ t, d, n }) => ({ views: [put(wide(d, t, n), { x: mix(-0.66, -0.56, t), y: -0.42, k: 0.32, tall: { x: -0.2, y: -0.5, k: 0.3 } })] }),
  corner: ({ t, d, n }) => ({ views: [put(wide(d, t, n), { x: mix(-0.72, -0.58, t), y: pick([-0.36, 0.34, 0], n + 1), k: 0.42, tall: { x: mix(-0.25, 0.1, t), y: pick([-0.5, 0.45], n + 1), k: 0.36 } })] }),
  hero: ({ t, d, n }) => ({ views: [low(d, t, n)] }), low: ({ t, d, n }) => ({ views: [low(d, t, n + 0.5)] }),
  close: ({ t, d, n }) => ({ views: [close(d, t, n)] }), top: ({ t, d, n }) => ({ views: [TOP(d, t, n)] }),
  cutup: ({ b, d, n, at, spot, state }) => {
    const cuts = cutsOf(at), i = cuts.filter((c) => c <= b + 1e-6).length, from = cuts[i - 1] ?? 0, to = cuts[i] ?? 4, t = Math.min(1, (b - from) / (to - from)) * 0.5, q = n * 7 + i, blow = state.blows && i && at.drill === 'bag' && state.blows.findIndex((e) => Math.abs(e.beat - at.from - from) < 1e-6);
    const kind = (Math.floor(hash(n) * 5) + i * 2) % 5, v = kind === 0 ? TOP(d, t, q) : kind === 1 ? close(d, t, q) : kind === 2 ? put(wide(d, t, q), { x: mix(-0.4, 0.4, hash(q + 3)), k: 0.8, tall: { x: 0, k: 0.5 } }) : kind === 3 && blow !== false && blow >= 0 ? { ...near(spot(state.blows, blow), 1), x: -0.2, k: 0.95 } : low(d, t, q);
    return { views: [flip(v, hash(q) < 0.5 ? 1 : -1)] };
  },
  // His face, huge, and all of him, small, by it.
  giant: ({ t, d, n, tall }) => ({ views: [put(close(d, t * 0.6, n), { x: -0.42, y: 0, k: 1.3, tall: { x: 0, y: -0.06, k: 1.05 } }), put(wide(d, t, n + 5), { x: 0.62, y: -0.4, k: 0.36 })].slice(0, tall ? 1 : 2) }),
  // Three views, each in on its beat.
  three: ({ b, t, d, n, tall }) => ({ views: [put((tall ? wide : close)(d, t, n), { x: -0.64, y: 0.12, k: 0.68, tall: { x: -0.3, y: 0.64, k: 0.38 } }), put(wide(d, t, n + 3), { x: 0, y: -0.12, k: 0.66, tall: { x: 0.3, y: 0, k: 0.38 } }), put(low(d, t, n + 7), { x: 0.66, y: 0.1, k: 0.62, tall: { x: -0.2, y: -0.64, k: 0.38 } })].filter((_, i) => b >= i) }),
  pan: ({ t, d }) => ({ views: [put(WIDE[0](d, t), { at: [3.4, 0.6, ABOUT[d][2] + mix(-1, 1, t)], x: mix(1.15, -1.15, t), y: -0.08, k: 0.92, tall: { x: mix(1.3, -1.3, t), k: 0.5 } })] }),
  void: ({ t, d, at, beat }) => ({ state: doing(at, beat, true), views: [put(WORM(d, t), { x: mix(0.4, -0.3, t), y: mix(-0.1, 0.14, t), k: mix(0.5, 1.2, t * t), tall: { x: 0, k: mix(0.4, 0.8, t * t) } })] }),
  // Every half beat he leaves his shape behind, and it falls toward the eye.
  fall: ({ b, beat, d, n, t, at, tall }) => {
    const now = Math.floor(b * 2 + 1e-6), into = b * 2 - now, view = { ...WIDE[1 + (Math.floor(n) % 2)](d, t), k: 0.42 }, k = view.k * (tall ? 0.8 : 1), s = 1.5;
    return { state: doing(at, beat, true), views: [...Array.from({ length: Math.min(6, now + 1) }, (_, i) => ({ ...view, state: doing(at, at.from + (now - i) / 2, true), k: k * s ** (i + into), roll: (view.roll ?? 0) + 0.11 * (i + into), flat: (now - i) % 4, tall: {} })).reverse(), { ...view, k, tall: {} }] };
  },
  // Six of him about the sun.
  wheel: ({ t, d, tall, aspect, at, beat }) => { const turn = -t * 2.1, far = tall ? 0.34 : 0.61; return { state: doing(at, beat, true), turn, sun: true, views: Array.from({ length: 6 }, (_, i) => { const a = turn + (i / 6) * 2 * Math.PI, on = { x: (far * Math.sin(a)) / aspect, y: far * Math.cos(a), k: tall ? 0.23 : 0.4 }; return { ...WIDE[0](d, t), roll: a, ...on, tall: on }; }) }; },
  // Up the page, each a quarter of a beat behind the one before.
  stairs: ({ t, d, beat, at }) => { const c = 6; return { views: Array.from({ length: c }, (_, i) => { const u = i / (c - 1); return { ...WIDE[1](d, t), state: doing(at, Math.max(at.from, beat - (c - 1 - i) * 0.25)), still: i < c - 1, x: mix(0.8, -0.42, u ** 0.8) + mix(0.05, -0.05, t), y: mix(0.62, -0.16, u ** 0.8), k: mix(0.14, 1, u ** 1.5), tall: { x: mix(0.7, -0.15, u), y: mix(0.72, -0.35, u), k: mix(0.1, 0.55, u ** 1.4) } }; }) }; },
  // He goes up against himself.
  mirror: ({ t, d }) => { const v = put(WIDE[0](d, t), { at: [3.3, 0.35, ABOUT[d][2] + 0.5], x: -mix(0.5, 0.42, t), y: -0.06, k: 0.94, roll: 0.06, tall: { x: -0.32, y: 0.42, k: 0.5 } }), w = flip(v, -1); return { views: [v, { ...w, tall: { ...w.tall, y: -0.42 } }] }; },
  // One a beat, and each stays where it was.
  stamps: ({ b, d, n, at, beat }) => { const now = Math.min(3, Math.floor(b + 1e-6)); return { state: doing(at, beat, true), views: Array.from({ length: now + 1 }, (_, i) => ({ ...put(wide(d, 0.5, n + i * 3.3), { x: mix(-0.72, 0.7, i / 3), y: i % 2 ? 0.16 : -0.14, k: 0.78, tall: { x: i % 2 ? 0.3 : -0.3, y: mix(0.68, -0.68, i / 3), k: 0.36 } }), ...(i < now && { state: doing(at, at.from + i + 0.98, true), still: true }) })) }; },
};

/** One camera, held, in place of the montage. */
export const ANGLES = { auto: 'Montage', front: 'Front', side: 'Side', floor: 'On the floor', above: 'Above', under: 'Under him', face: 'Face', orbit: 'Orbit' };
function held(angle, d, beat) {
  const t = 0.5 - 0.5 * Math.cos((beat / 32) * 2 * Math.PI), a = (beat / 32) * 2 * Math.PI, c = ABOUT[d] ?? ABOUT.bag;
  return { ...{ front: () => ({ at: [mix(-1.1, 1.1, t), 0.7, 3.5], look: c, fov: 38, k: 0.95 }), side: () => ({ ...WIDE[0](d, t), k: 0.9 }), floor: () => low(d, t, 1), above: () => TOP(d, t), under: () => WORM(d, t), face: () => close(d, t, 1), orbit: () => ({ at: [Math.sin(a) * 3.4, mix(0.3, 1.6, t), c[2] + Math.cos(a) * 3.4], look: c, fov: 38, k: 0.95 }) }[angle]() };
}

/** The plan for a beat of `score`: { views, at (its scene), page (its color) } and what is behind him (`rays`, `sunrise`, `sun`). `spot(blows, i)` is where a blow lands. */
export function plan(score, beat, { aspect, spot, angle = 'auto' }) {
  const tall = aspect < 1, at = score.sceneAt(beat), b = Math.max(0, beat - at.from), t = Math.min(1, b / (at.to - at.from)), made = MADE[at.name], state = made && doing(at, beat);
  let { views, ...more } = made ? { state, ...made({ t, b, beat, at, tall, aspect, spot, state, d: at.drill, n: at.seed }) } : DIRECT[at.name]({ t, b, beat, at, tall, aspect, spot });
  // (The bag would be between him and a lens that near.)
  if (made) views = views.map((v) => ({ ...flip(v, at.side), ...(v.face && { state: { ...state, alone: true } }) }));
  if (angle !== 'auto') { const s = more.state ?? views[0].state, d = { finish: 'bag', champion: 'run', rest: 'run', bag: s.alone ? 'shadow' : 'bag' }[s.drill] ?? s.drill; views = [held(angle, d, beat)]; more = { ...more, sun: false, state: views[0].face || angle === 'under' ? { ...s, alone: true } : s }; }
  return { ...more, at, page: at.page, views: views.map((v) => ({ x: 0, y: 0, k: 1, roll: 0, state: more.state, ...v, ...(tall ? { x: v.x ? v.x * 0.35 : 0, k: (v.k ?? 1) > 0.9 ? v.k * 0.6 : v.k ?? 0.6, ...v.tall } : {}) })) };
}
/** Before he starts, and after: small, off to one side, and the camera goes slowly round. */
export function waiting(beat, aspect) {
  const s = beat * 0.5, state = { drill: 'guard', beat }, tall = aspect < 1;
  return { state, page: 'night', at: null, views: [{ state, at: [Math.sin(s * 0.16) * 2.6 + 0.6, 0.6 + 0.4 * Math.sin(s * 0.11), 3], look: [0, 1.02, 0.35], fov: 38, roll: 0, x: tall ? 0 : -0.4, y: -0.04, k: tall ? 0.6 : 0.86 }] };
}
/** When the picture cuts inside a scene, in beats into it. */
export const INNER = { floor: [4], split: [2, 4], combo: [0.5, 1.5, 2, 3], ring: [4], prints: [1, 2, 3], kick: [2], frenzy: [0.5, 1, 1.5, 2, 2.5, 3, 3.5], hush: [2], finish: [4] };
