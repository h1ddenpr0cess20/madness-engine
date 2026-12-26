/**
 * The director: for a beat, what he is doing and which views of it are on the page. Each scene is ({ t (0 to 1 through it), b (beats into it), beat, at (the scene in the score), tall, aspect })
 * to { state, views, ... }. A view may have a `state` of its own, be a `flat` shape in one ink, or be `still` (nothing drawn over it). He faces +z; the bag hangs in front of him there.
 */
import { ease, mix } from './montage.js';
import { sceneAt } from './score.js';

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

/** The plan for a beat: { views, scene, page (its color) } and what is behind him (`rays`, `sunrise`, `sun`). `spot(blows, i)` is where a blow lands. */
export function plan(beat, { aspect, spot }) {
  const tall = aspect < 1, at = sceneAt(beat), b = Math.max(0, beat - at.from), t = Math.min(1, b / (at.to - at.from)), made = DIRECT[at.name]({ t, b, beat, at, tall, aspect, spot });
  const views = made.views.map((v) => ({ x: 0, y: 0, k: 1, roll: 0, state: made.state, ...v, ...(tall ? { x: v.x ? v.x * 0.35 : 0, ...v.tall } : {}) }));
  return { ...made, views, scene: at.name, page: at.page };
}
/** When the picture cuts inside a scene, in beats into it. */
export const INNER = { floor: [4], split: [2, 4], combo: [0.5, 1.5, 2, 3], ring: [4], prints: [1, 2, 3], kick: [2], frenzy: [0.5, 1, 1.5, 2, 2.5, 3, 3.5], hush: [2], finish: [4] };
