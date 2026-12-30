/**
 * The whole range of light, from the scene to the screen. Without this the renderer draws straight to what a screen can show, and whatever is brighter than white
 * is cut off at it. With it the scene is drawn in floats, in linear light, and then exposed, spilled, graded and brought down to the screen by a film's curve:
 *
 *     renderer.picture = {};                                        // the defaults
 *     renderer.picture = { auto: 0.6, bloom: 0.08, tone: 'agx' };   // the eye half gets used to the dark
 *     renderer.picture = null;                                      // straight to the canvas, as ever
 *
 * It takes the place of `renderer.lens` (its `focus`, `range` and `blur` are here too). Colors do not come out as they do without it: that is what the curve is
 * for. Both backends draw it (webgl-picture.js, webgpu-picture.js) from the shaders in picture-shaders.js. A `capture` is always taken without it.
 */

import { Color } from './math.js';

export const TONES = Object.freeze(['agx', 'aces', 'neutral', 'none']);

export const PICTURE_DEFAULTS = Object.freeze({
  /** How much light is let in: 2 is a stop more. */
  exposure: 1,
  /** How far the eye gets used to the light there is: 0 not at all, 1 wholly, so that night is as bright as day. */
  auto: 0,
  /** How fast, in parts a second; and the most it opens or closes, in stops. */
  speed: 1.6, stops: 3,
  /** How what is brighter than the screen is brought within it: 'agx' (soft, colors go to white as film's do), 'aces' (hard and rich), 'neutral' (colors as they are painted, only the brightest pressed), 'none' (cut off). */
  tone: 'agx',
  /** How much of the light spills round what is bright, and how far: how many times the picture is halved. */
  bloom: 0.05, spread: 6,
  /** What is shut in is darker: { radius (in world units), strength, }, true for the defaults, or false for none. */
  occlusion: true,
  /** The grade: 1 as it is for the first two; warmer than 0 or cooler; greener than 0 or pinker. */
  contrast: 1, saturation: 1, temperature: 0, tint: 0,
  /** How dark the corners go, and how much grain there is. */
  vignette: 0, grain: 0,
  /** What the dark and the bright parts are tinted (colors; null for none), without getting lighter or darker: teal and orange, moonlight and sodium. */
  shadows: null, highlights: null,
  /** How far the colors come apart toward the corners, as through a cheap lens; and how much finer edges are drawn. */
  fringe: 0, sharpen: 0,
  /** Whether what has `material.reflects` reflects the picture: true for the defaults, { distance (how far off), strength, thickness (how deep what is reflected is taken to be) }, or false. */
  reflections: true,
  /** How long the shutter is open, as a part of a frame: 0.5 is film's. What moves past the camera is blurred by it, and what goes along with it is not. */
  motion: 0,
  /** As the lens's: how far off what is sharp is (null for everything), how far round it is too, and how soft the softest gets. */
  focus: null, range: 0.35, blur: 0.011,
});

/** How many places round a point are looked at for its blur. */
export const TAPS_FOCUS = 48;

export const REFLECTION_DEFAULTS = Object.freeze({ distance: 60, strength: 1, thickness: 0.6 });
export const OCCLUSION_DEFAULTS = Object.freeze({ radius: 0.6, strength: 1.2 });

const within = (v, lo, hi, or) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);

/** `settings` made whole and kept within reason, or null for none. An orthographic camera has no focus, and no occlusion. */
export function pictureOf(settings, { orthographic = false } = {}) {
  if (!settings) return null;
  const s = { ...PICTURE_DEFAULTS, ...settings }, D = PICTURE_DEFAULTS;
  const o = s.occlusion && !orthographic ? { ...OCCLUSION_DEFAULTS, ...(s.occlusion === true ? {} : s.occlusion) } : null;
  const r = s.reflections && !orthographic ? { ...REFLECTION_DEFAULTS, ...(s.reflections === true ? {} : s.reflections) } : null, R = REFLECTION_DEFAULTS;
  const reflections = r && { distance: within(r.distance, 0.1, 1e4, R.distance), strength: within(r.strength, 0, 1, R.strength), thickness: within(r.thickness, 0.001, 100, R.thickness) };
  const blur = within(s.blur, 0, 0.05, D.blur);
  const occlusion = o && { radius: within(o.radius, 0.01, 100, OCCLUSION_DEFAULTS.radius), strength: within(o.strength, 0, 4, OCCLUSION_DEFAULTS.strength) };
  return {
    exposure: within(s.exposure, 0, 1e4, D.exposure), auto: within(s.auto, 0, 1, D.auto), speed: within(s.speed, 0.01, 100, D.speed), stops: within(s.stops, 0, 12, D.stops),
    tone: TONES.includes(s.tone) ? s.tone : D.tone,
    bloom: within(s.bloom, 0, 1, D.bloom), spread: Math.round(within(s.spread, 1, 8, D.spread)),
    occlusion: occlusion?.strength > 0 ? occlusion : null,
    contrast: within(s.contrast, 0, 3, 1), saturation: within(s.saturation, 0, 3, 1), white: whiteOf(within(s.temperature, -1, 1, 0), within(s.tint, -1, 1, 0)),
    vignette: within(s.vignette, 0, 1, 0), grain: within(s.grain, 0, 1, 0),
    shadows: tintOf(s.shadows), highlights: tintOf(s.highlights), fringe: within(s.fringe, 0, 1, 0), sharpen: within(s.sharpen, 0, 1, 0),
    reflections: reflections?.strength > 0 ? reflections : null, motion: orthographic ? 0 : within(s.motion, 0, 1, 0),
    focus: orthographic || !(s.focus > 0) || !(blur > 0) ? null : s.focus, range: within(s.range, 0, Infinity, D.range), blur,
  };
}

/** A color as what to multiply by to be tinted with it, as light as before. */
export function tintOf(color) {
  if (color === null || color === undefined) return [1, 1, 1];
  const c = color.isColor ? color : new Color(color), y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return y > 1e-4 ? [c.r / y, c.g / y, c.b / y].map((v) => Math.min(4, v)) : [1, 1, 1];
}

/** What each color is multiplied by to be warmer (`temperature` over 0) or cooler, and pinker (`tint` over 0) or greener, without getting lighter or darker. */
export function whiteOf(temperature, tint) {
  const w = [1 + 0.28 * temperature + 0.08 * tint, 1 - 0.16 * tint, 1 - 0.32 * temperature + 0.08 * tint], y = 0.2126 * w[0] + 0.7152 * w[1] + 0.0722 * w[2];
  return w.map((v) => v / y);
}

/** The curves, here as numbers: what the shaders do, for a test or a color picker. `color` is linear, and so is what comes back, 0 to 1. */
export const CURVES = Object.freeze({
  none: (c) => c.map((v) => Math.min(1, Math.max(0, v))),
  // (Khronos's: anything under 0.76 is left as it is but for the little a surface reflects.)
  neutral(color) {
    const start = 0.8 - 0.04, x = Math.min(...color), offset = x < 0.08 ? x - 6.25 * x * x : 0.04, c = color.map((v) => v - offset), peak = Math.max(...c);
    if (peak < start) return c;
    const d = 1 - start, top = 1 - (d * d) / (peak + d - start), g = 1 - 1 / (0.15 * (peak - top) + 1);
    return c.map((v) => ((v * top) / peak) * (1 - g) + top * g);
  },
  // (Stephen Hill's fit of the Academy's.)
  aces(color) {
    const v = times(ACES_IN, color.map((x) => x / 0.6)).map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
    return CURVES.none(times(ACES_OUT, v));
  },
  // (Troy Sobotka's, by Benjamin Wrensch's fit.)
  agx(color) {
    const v = times(AGX_IN, times(TO_2020, color)).map((x) => { const e = Math.min(1, Math.max(0, (Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.499999)), e2 = e * e, e4 = e2 * e2; return 15.5 * e4 * e2 - 40.14 * e4 * e + 31.96 * e4 - 6.868 * e2 * e + 0.4298 * e2 + 0.1191 * e - 0.00232; });
    return CURVES.none(times(FROM_2020, times(AGX_OUT, v).map((x) => Math.max(0, x) ** 2.2)));
  },
});

/** Matrices by columns, as both shading languages have them. */
const times = (m, [x, y, z]) => [0, 1, 2].map((r) => m[r] * x + m[3 + r] * y + m[6 + r] * z);
export const ACES_IN = [0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777];
export const ACES_OUT = [1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602];
export const AGX_IN = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
export const AGX_OUT = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];
export const TO_2020 = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956];
export const FROM_2020 = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
