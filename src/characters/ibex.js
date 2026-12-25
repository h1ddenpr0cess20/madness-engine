import { coat } from '../models/skins.js';
import { quadruped } from './quadruped.js';
import { pos } from '../motion.js';

/**
 * The Ibex: the wild goat of the Alps, at home on a cliff a chamois would
 * think twice about. Gray-brown, a pale belly, dark down the front of the
 * legs, a little beard, and the horns: great ridged scimitars sweeping up
 * and back, a ring for every year. It has seen rocks come down the
 * mountain before, and it has opinions. About 0.75 tiles tall to the horns.
 */

const HIDE = coat({ over: '#8a7258', under: '#e0d4c0', vary: 0.12, freq: 14, edge: [-0.3, 0.1] });
const EYE = '#b08a3a';
const DARK = coat({ over: '#4a3a2a', under: '#3a2a1e', vary: 0.1, freq: 18 });
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/**
 * The ibex's coat as it is in summer: gray-brown over the back, a dark
 * stripe along the flank dividing it from the pale belly, the fronts of
 * the legs dark and their backs light, a pale patch under the tail, the
 * chin and the throat dark under the beard.
 */
const IBEX = (p, n) => {
  let c = HIDE(p, n);
  const dark = DARK(p, n), pale = [0.86, 0.82, 0.74];
  const flank = smooth(0.022, 0.006, Math.abs(p[1] - 0.235)) * smooth(0.4, 0.8, Math.abs(n[0])) * smooth(0.16, 0.12, Math.abs(p[2]));
  c = blend(c, dark, flank * 0.85);
  if (p[1] < 0.22) c = blend(c, n[2] > 0 ? dark : blend(c, pale, 0.35), smooth(0.0, 0.6, Math.abs(n[2])) * 0.8);
  c = blend(c, pale, smooth(-0.3, -0.75, n[1]) * smooth(0.26, 0.2, p[1]));
  c = blend(c, pale, smooth(-0.13, -0.17, p[2]) * smooth(0.2, 0.6, -n[2]) * 0.8);
  return c;
};
const HORN = { color: coat({ over: '#5a4a3a', under: '#3a3026', vary: 0.15, freq: 30 }), mat: 'horn', bone: 'head' };

export default quadruped({
  name: 'ibex',
  scale: 1.5,
  hip: 0.29,
  len: 0.14,
  girth: [0.07, 0.08],
  stance: 0.044,
  leg: [0.032, 0.02, 0.016],
  neck: { len: 0.1, rise: 1.0, r: 0.042 },
  head: { r: 0.042, snout: 0.05, sr: 0.022, drop: 0.55 },
  tail: { len: 0.045, rise: 0.9, r: 0.013, tip: 0.008 },
  ears: { kind: 'small', size: 0.9 },
  feet: 'hoof',
  eye: { look: [0.82, 0.12, 0.56], pupil: 'bar', size: 0.22 },
  paint: { body: IBEX, head: IBEX, snout: IBEX, legs: IBEX, feet: '#2a2018', tail: DARK, ears: HIDE, inner: '#b8a890', countershade: 0.3, nose: '#2a2018', eye: EYE },
  style: { rate: 10, wag: 0.3, attack: 'butt', after(k, { clip }, T) {
    // Chewing, always.
    if (clip === 'idle' || clip === 'walk') k.turn('jaw', pos(Math.sin(T * 6)) * 0.12, 0, 0);
  } },
  extras(s, P, { Hd }) {
    // The beard, under the chin.
    // Grown from under the chin, rooted in it, hanging down and a little back, a tuft at its end.
    const chin = [0, P.S1[1] - Hd.sr * 0.95, P.S1[2] - Hd.sr * 0.9];
    s.limb([0, chin[1] + Hd.sr * 0.35, chin[2] + 0.004], [0, chin[1] - 0.03, chin[2] - 0.008], 0.009, 0.006, { color: DARK, mat: 'fur', bone: 'jaw', k: 0.008, bump: [0.0012, 160] });
    s.limb([0, chin[1] - 0.03, chin[2] - 0.008], [0, chin[1] - 0.046, chin[2] - 0.006], 0.006, 0.0025, { color: DARK, mat: 'fur', bone: 'jaw', k: 0.004 });
    // A dark stripe down the spine.
    s.limb([0, 0.37, 0.12], [0, 0.37, -0.15], 0.012, 0.01, { color: DARK, mat: 'fur', bone: 'trunk', k: 0.03 });
    s.part('kit', () => {
      // The horns: up from the brow and round backward, thinning, with a ridge for every year.
      for (const m of [1, -1]) {
        const pts = [];
        for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * 2.3;
          pts.push([m * (Hd.r * 0.35 + i * 0.004), P.H[1] + Hd.r * 0.5 + Math.sin(a) * 0.1, P.H[2] + Hd.r * 0.15 - (1 - Math.cos(a)) * 0.07]);
        }
        for (let i = 0; i < 8; i++) s.limb(pts[i], pts[i + 1], 0.017 - i * 0.0016, 0.017 - (i + 1) * 0.0016, { ...HORN, k: 0.004 });
        for (let i = 1; i < 8; i++) s.sphere(pts[i], 0.019 - i * 0.0018, { ...HORN, k: 0.003 });
      }
    });
  },
});
