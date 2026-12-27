/**
 * The lights. What color each lamp is, how it kicks, where a moving head looks and when the strobe goes are the games' own (their lightshow), in
 * the colors of the venue. Only where the lamps hang is new: they are hung round the camera, not the room, so that every view of him is lit:
 * colored light from behind and above through the haze, and one lamp to a side so that the stone can be seen.
 */
import { colorAt, levelAt, spotTarget, strobeAt } from 'madness-engine/scenery/lightshow.rocknroller';
import { axes } from './camera.js';

const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** A color of paint as light. */
export const light = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2); };
const linear = (c) => c.map((v) => v ** 2.2), scaled = (c, k) => c.map((v) => v * k), max = (c) => Math.max(...c);
/** Paler stays pale, but nothing goes to white: gels, not bulbs. */
const gel = (c) => { const m = max(c) || 1; return c.map((v) => (v / m) ** 1.25); };

/** Where the lamps of each cue hang: [right, up, toward the camera] in radii of him, what they are aimed at, half their spread, how strong they are. */
const HANGS = {
  lantern: [{ at: [0, 5.2, -0.9], spread: 0.27, k: 2.3, warm: true, swing: 1, haze: 0.7 }, { at: [-3.4, 1.6, -3.2], spread: 0.3, k: 0.35 }],
  pars: [-3.9, -1.35, 1.35, 3.9].map((x, i) => ({ at: [x, 4.2, -2.6], to: [x * 0.12, 0, 0], spread: 0.19, k: 1.05, i })).concat({ at: [2.6, 2.6, 3.2], spread: 0.34, k: 0.6, i: 1, quiet: true }),
  heads: [[-4.4, 3.4, -2], [4.4, 3.4, -2], [-3, -3.6, -2.4], [3, -3.6, -2.4]].map((at, i) => ({ at, spread: 0.13, k: 1.5, i, head: true })).concat({ at: [-2.4, 3, 3], spread: 0.36, k: 0.42, i: 2, quiet: true }),
  foot: [{ at: [-2.6, -4.2, 0.6], spread: 0.24, k: 1.35, i: 0 }, { at: [2.9, -4, -0.8], spread: 0.24, k: 1.35, i: 1 }, { at: [-2, 2.4, 3.2], spread: 0.36, k: 0.4, i: 2, quiet: true }, { at: [0.4, 4.8, -2.6], spread: 0.17, k: 0.8, i: 2 }],
  cross: [{ at: [-4.6, 0.9, 0.5], spread: 0.2, k: 1.9, i: 0 }, { at: [4.6, -0.5, -0.9], spread: 0.18, k: 1.7, i: 1 }, { at: [0.8, 3.4, 2.4], spread: 0.36, k: 0.4, i: 1, quiet: true }],
  // A lamp raking along him from the side, for his grain.
  rake: [{ at: [-3.4, 1.5, 0.2], spread: 0.34, k: 3, i: 0, haze: 0.2 }, { at: [3.2, -0.6, -1.6], spread: 0.3, k: 1.5, i: 1 }],
  // A ring of lamps behind him, turned on the house.
  crown: [0, 1, 2, 3, 4, 5].map((i) => ({ round: (i / 6) * Math.PI * 2, spread: 0.2, k: 0.8, i })).concat({ at: [-1.6, 2.6, 3.4], spread: 0.36, k: 1.1, i: 1, quiet: true }),
  // All from one place under him, opening like a hand.
  fan: [-2, -1, 0, 1, 2].map((n) => ({ at: [n * 0.12, -4.4, -1.6], to: [n * 1.5, 0, 0], spread: 0.085, k: 2.1, i: n + 2 })).concat({ at: [2.4, 2.4, 3], spread: 0.36, k: 0.55, i: 1, quiet: true }),
  // The last lamp left on.
  ghost: [{ at: [-4.6, 2.6, 0.8], spread: 0.2, k: 3, warm: true, haze: 0.3 }],
  eclipse: [{ at: [0, 0.1, -4.2], spread: 0.56, k: 2.6, i: 0, burst: true }, { at: [-3.6, 2.6, -2.2], spread: 0.16, k: 0.75, i: 1 }, { at: [3.6, -2.4, -2.2], spread: 0.16, k: 0.75, i: 2 }],
  dawn: [{ at: [-1.2, 1.7, -3.4], spread: 0.42, k: 1.5, i: 0, rise: true }, { at: [3.4, 2.6, -1], spread: 0.3, k: 0.4, i: 1, quiet: true }],
  phase: [{ at: [0, 0.5, 4], spread: 0.3, k: 2.1, i: 0, phase: true, haze: 0.22 }],
  flash: [{ at: [-3.8, 2.6, -2.6], spread: 0.2, k: 0.55, i: 0 }, { at: [3.8, 2.6, -2.6], spread: 0.2, k: 0.55, i: 1 }],
  laser: [{ at: [-3.6, 3.2, -2], spread: 0.18, k: 0.3, i: 0 }, { at: [3.6, 3.2, 1.6], spread: 0.3, k: 0.16, i: 2, quiet: true }],
  ball: [{ at: [-3.4, 3.4, 1.6], spread: 0.3, k: 0.42, i: 0, quiet: true }, { at: [3.8, 2.4, -2.4], spread: 0.2, k: 0.95, i: 1 }, { at: [-3.6, -1.8, -2.4], spread: 0.2, k: 0.6, i: 2 }],
};
export const CUES = Object.keys(HANGS);
export const LAMPS = 7;

/**
 * The lights of a `cue` on him at `at`, seen by `view`, at a beat: { lamps: [{ at, dir, spread, color, haze }], wash, gobo }. `gobo` is what is drawn on
 * him in light: { kind: `drawn`: 'spiral', 'dots', 'contour', 'rings' or null, axis, turn, color, second, rings: [{ age, k }] }.
 */
export function rigOf({ cue, venue, score, beat, t = 0, view, at, power = 1, flashing = true, kicks = true, shift = 0, drawn = null, tall = false }) {
  const { mood, tempo } = venue, rig = mood.look.rig, look = view.look, [r, u, b] = axes({ ...view, roll: 0 }), out = [], heat = score ? score.heat(beat) : 0.55, second = 60 / tempo;
  const kick = score && kicks ? score.feel('kick', beat, 0.13) : 0, sharp = score && kicks ? score.feel('sharp', beat, 0.1) : 0, crash = score && kicks ? score.feel('crash', beat, 0.45) : 0;
  const place = ([x, y, z]) => add(add(add(at, r, x), u, y), b, z), colorOf = (i) => {
    // (A rig that never changes color still has all of its colors up, a lamp of each.)
    const n = rig.colors.length, turned = rig.colors.map((_, j) => rig.colors[(j + i) % n]);
    return gel(linear(colorAt({ ...rig, colors: turned, shift: rig.program === 'rainbow' ? i * 1.7 : 0 }, beat)));
  };
  // (The strobe is for one scene, and never more than the games' three flashes a second.)
  const flash = score && cue === 'flash' ? (flashing ? strobeAt({ cycle: 4, on: 4 }, beat, tempo) : 0.3) : 0;
  for (const h of HANGS[cue]) {
    const i = (h.i ?? 1) + shift; let from = h.at, to = h.to ?? [0, 0, 0];
    if (h.swing) from = [Math.sin(beat * 0.39) * 1.1, h.at[1], h.at[2] + 0.4 * Math.cos(beat * 0.31)];
    if (h.rise) from = [h.at[0] + 0.8 * t, h.at[1] * (0.35 + 0.9 * t), h.at[2]];
    if (h.phase) { const a = 2.9 - 5.4 * t; from = [Math.sin(a) * 4, h.at[1], Math.cos(a) * 4]; }
    if (h.round !== undefined) { const a = h.round + beat * 0.12; from = [Math.cos(a) * (tall ? 1.5 : 2.5), Math.sin(a) * (tall ? 2.6 : 2.1) + 0.2, -3]; to = [Math.cos(a) * 1.5, Math.sin(a) * 1.2, 3]; }
    // A head wanders as it does in the games, but always comes back over him.
    if (h.head) { const [x, z] = spotTarget({ x: 0, z: 0, shift: i, radius: 0.85 }, beat * 1.6); to = [x, z, 0]; }
    const c = h.warm ? gel(light(mood.light.lantern.color)) : colorOf(i), hit = h.warm ? 0.9 + 0.12 * kick : h.quiet ? 0.85 + 0.35 * sharp : 0.5 + 0.35 * levelAt(rig, beat) + 0.75 * kick + (i % 2 ? 0.55 * sharp : 0) + 0.7 * crash;
    const p = place(from);
    out.push({ at: p, dir: unit(sub(place(to), p)), spread: h.spread * (1 + 0.1 * kick), color: scaled(c, h.k * hit * heat * power), haze: h.haze ?? (h.quiet ? 0.1 : 1), rays: h.burst ? 1 : 0 });
  }
  if (flash > 0) { const p = place([1.6, 3.4, 3.6]); out.push({ at: p, dir: unit(sub(at, p)), spread: 0.4, color: scaled([0.92, 0.96, 1], 2.6 * flash * power), haze: 0.06 }); }
  const main = colorOf(shift), other = colorOf(shift + 1), side = add(add(scaled(u, 0.82), b, 0.5), r, 0.28);
  return {
    lamps: out.slice(0, LAMPS), look,
    wash: { sky: scaled(light(mood.light.hemisphere.sky), 0.018 * power * heat), ground: scaled(light(mood.light.hemisphere.ground), 0.03 * power * heat) },
    gobo: {
      kind: drawn, axis: drawn === 'contour' ? unit([0.35, 1, 0.2]) : cue === 'laser' ? unit(add(scaled(b, 1), u, 0.35)) : unit(side), turn: beat * (cue === 'laser' ? 0.25 : 0.12) + 0.05 * kick,
      color: scaled(main, (cue === 'laser' ? 1.5 + 1.2 * kick : 1.5 + 0.8 * sharp) * heat * power), second: scaled(other, (1.2 + sharp) * heat * power),
      // A ring of laser is let go at each kick, and runs down him.
      rings: score && drawn === 'rings' ? score.recent('kick', beat, 3).map((e) => ({ age: e.age, k: e.level * Math.exp(-e.age / (0.55 * Math.max(0.6, second))) * heat * power })) : [],
    },
  };
}
