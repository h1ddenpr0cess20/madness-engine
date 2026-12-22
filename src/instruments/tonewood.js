/**
 * Tonewoods: the timbers electric guitars are built from, painted at the scale of an instrument, where `textures/wood` is
 * a meter of board to a repeat. One repeat is `TONEWOOD_SPAN` (400 mm), grain along v, and it tiles both ways.
 *
 *     const { map, bump } = tonewood(GFX, 'swamp ash');
 *
 * Each is its color between the rings (`light`) and in them (`dark`), how many rings cross a span and how strongly they show, its pores
 * (open and long in ash and mahogany, none to see in maple), the drift of color through it, and the curl of a figured board (`flame`).
 * `figure` is how far the rings wander across the board, 0.62 unless it is cut on the quarter.
 */
import { fractal, pixels, texture } from '../textures/painters.js';

export const TONEWOOD_SPAN = 0.4;

export const TONEWOODS = Object.freeze({
  alder: { light: [222, 180, 134], dark: [196, 146, 100], rings: 9, late: 0.35, pores: 0.12, drift: 0.35, seed: 211 },
  'swamp ash': { light: [231, 203, 160], dark: [172, 126, 78], rings: 17, figure: 0.4, late: 0.95, pores: 0.75, drift: 0.2, seed: 223 },
  mahogany: { light: [172, 100, 66], dark: [118, 58, 38], rings: 7, late: 0.28, pores: 0.8, drift: 0.5, seed: 227 },
  walnut: { light: [142, 100, 68], dark: [78, 50, 34], rings: 9, late: 0.6, pores: 0.5, drift: 0.7, seed: 229 },
  koa: { light: [192, 126, 66], dark: [112, 62, 30], rings: 18, figure: 0.4, late: 0.5, pores: 0.4, drift: 0.6, flame: 0.28, seed: 233 },
  maple: { light: [238, 208, 160], dark: [218, 180, 128], rings: 7, late: 0.3, pores: 0.04, drift: 0.25, seed: 239 },
  'flame maple': { light: [240, 208, 156], dark: [214, 170, 114], rings: 7, late: 0.22, pores: 0.04, drift: 0.2, flame: 0.75, seed: 241 },
  'roasted maple': { light: [186, 126, 76], dark: [146, 90, 50], rings: 8, late: 0.4, pores: 0.06, drift: 0.35, flame: 0.12, seed: 251 },
  birch: { light: [236, 212, 172], dark: [206, 172, 126], rings: 8, late: 0.22, pores: 0.03, drift: 0.45, flame: 0.12, seed: 271 },
  bubinga: { light: [158, 82, 58], dark: [96, 40, 32], rings: 15, figure: 0.3, late: 0.55, pores: 0.35, drift: 0.5, flame: 0.1, seed: 277 },
  hickory: { light: [236, 208, 164], dark: [206, 168, 118], rings: 11, figure: 0.3, late: 0.4, pores: 0.3, drift: 0.3, seed: 281 },
  okoume: { light: [204, 142, 104], dark: [164, 100, 70], rings: 9, late: 0.3, pores: 0.45, drift: 0.45, flame: 0.1, seed: 283 },
  jatoba: { light: [160, 88, 54], dark: [110, 54, 34], rings: 12, figure: 0.3, late: 0.4, pores: 0.4, drift: 0.4, seed: 293 },
  wenge: { light: [86, 62, 46], dark: [34, 24, 20], rings: 42, figure: 0.12, late: 0.8, pores: 0.3, drift: 0.2, seed: 307 },
  rosewood: { light: [104, 64, 46], dark: [50, 29, 23], rings: 22, figure: 0.16, late: 0.75, pores: 0.95, drift: 0.8, seed: 257 },
  'pau ferro': { light: [150, 102, 68], dark: [88, 54, 36], rings: 24, figure: 0.16, late: 0.6, pores: 0.5, drift: 0.6, seed: 263 },
  ebony: { light: [44, 38, 36], dark: [22, 19, 19], rings: 16, figure: 0.08, late: 0.4, pores: 0.3, drift: 0.5, seed: 269 },
});

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function paint(GFX, species) {
  if (typeof document === 'undefined' || !GFX?.CanvasTexture) return { map: null, bump: null };
  const p = TONEWOODS[species], S = 1024;
  // (Each stretched along the grain by reading it fast across and slowly along; whole multiples, so that they still tile.)
  const bend = fractal(p.seed, 2, 3), spread = fractal(p.seed + 1, 5, 2), drift = fractal(p.seed + 2, 3, 3);
  const fiber = fractal(p.seed + 3, 8, 2), pore = fractal(p.seed + 4, 12, 1), curl = fractal(p.seed + 5, 3, 3), broken = fractal(p.seed + 6, 9, 2);
  const flame = p.flame ?? 0, relief = new Float32Array(S * S);
  const map = pixels(S, (u, v) => {
    // The rings: even lines across the board, drawn out into cathedrals where the cut runs along them.
    const wander = bend(u, v) - 0.5;
    const phase = (u * p.rings + wander * p.rings * (p.figure ?? 0.62) + (spread(u, v) - 0.5) * 0.9) % 1;
    const at = phase < 0 ? phase + 1 : phase;
    // Each darkens slowly through the season's growth and stops short at the winter.
    const ring = step(0.35, 0.9, at) * (1 - step(0.93, 1, at)) * p.late;
    const f = fiber(u * 24, v + wander * 0.05) - 0.5;
    const open = step(0.62, 0.8, pore(u * 26, v * 3)) * p.pores * (0.35 + 0.65 * Math.min(1, ring * 1.6 + 0.2));
    // Curl: bands across the grain that catch the light, wavering and broken from one edge of the board to the other.
    const wave = flame ? Math.sin((v * 34 + (curl(u, v) - 0.5) * 5) * 2 * Math.PI) * (0.45 + 0.55 * step(0.3, 0.65, broken(u * 2, v))) : 0;
    let c = mix(p.light, p.dark, Math.min(1, ring + p.drift * 0.6 * step(0.42, 0.75, drift(u * 2, v))));
    const tone = 1 + f * 0.15 - open * 0.36 + wave * flame * 0.13;
    c = c.map((x) => Math.max(0, Math.min(255, x * tone)));
    relief[Math.min(S - 1, Math.floor(v * S)) * S + Math.min(S - 1, Math.floor(u * S))] = 150 + f * 30 - open * 110 - ring * 14;
    return c;
  });
  const bump = pixels(S, (u, v) => { const h = relief[Math.min(S - 1, Math.floor(v * S)) * S + Math.min(S - 1, Math.floor(u * S))]; return [h, h, h]; });
  return { map: texture(GFX, map, { wrap: true }), bump: texture(GFX, bump, { srgb: false, wrap: true }) };
}

const caches = new WeakMap();
/** The color and bump maps of `species`, painted once per renderer (null where there is no canvas). */
export function tonewood(GFX, species) {
  if (!Object.hasOwn(TONEWOODS, species)) throw new Error(`no tonewood called ${species}; choose ${Object.keys(TONEWOODS).join(', ')}`);
  let cache = caches.get(GFX);
  if (!cache) caches.set(GFX, (cache = new Map()));
  if (!cache.has(species)) cache.set(species, paint(GFX, species));
  return cache.get(species);
}
