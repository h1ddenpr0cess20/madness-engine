/**
 * The night over a town: low cloud, wall to wall, lit from under by everything down there. Brightest and warmest along the horizon, more so toward the middle
 * of town, and going up a dull slate with the shapes of the cloud just showing in it. A sky for rain, fog and wet streets, and as soft as a sky can be for
 * what shines to reflect.
 */
import { canvas, fractal } from '../painters.js';

export const OVERCAST = Object.freeze({ zenith: [15, 18, 25], cloud: [34, 37, 47], glow: [116, 78, 50], ground: [9, 9, 11] });

const clamp = (v) => Math.min(1, Math.max(0, v)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** The sky's color at (u, v) of the map, 0 to 1 across and from the top down: `town` is which way round the middle of it is, and `bright` how much of it there is. */
export function overcastAt({ cloud, haze }, u, v, { town = 0.5, bright = 1, colors = OVERCAST } = {}) {
  const up = Math.sin((0.5 - v) * Math.PI);
  if (up < 0) return mix(mix(colors.cloud, colors.glow, 0.35 * bright), colors.ground, clamp(-up * 9));
  // The cloud is a ceiling: its shapes crowd together toward the horizon. (Read round and across, so that it closes up where the map does.)
  const deck = clamp((cloud(u, 0.32 / (up + 0.16)) * 0.65 + haze(u, v * 2) * 0.35 - 0.34) * 2.6), toward = 0.5 + 0.5 * Math.cos((u - town) * Math.PI * 2);
  const glow = Math.exp(-up * 5.5) * (0.35 + 0.65 * toward * toward) * bright * (0.72 + 0.4 * deck);
  return mix(mix(colors.zenith, colors.cloud, deck * (0.55 + 0.45 * Math.exp(-up * 1.5))), colors.glow, clamp(glow));
}

/** The painted night, an equirectangular canvas `width` across; null without a canvas. */
export function paintSky(width = 2048, { random = Math.random, ...how } = {}) {
  if (typeof document === 'undefined') return null;
  const height = width / 2, [c, ctx] = canvas(width, height);
  if (!ctx) return null;
  const seed = 1 + Math.floor(random() * 1e6), noises = { cloud: fractal(seed, 5, 6), haze: fractal(seed + 9, 3, 3) }, image = ctx.createImageData(width, height), d = image.data;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const rgb = overcastAt(noises, x / width, (y + 0.5) / height, how), i = (y * width + x) * 4, grain = (random() + random() - 1) * 1.1;
    d[i] = rgb[0] + grain; d[i + 1] = rgb[1] + grain; d[i + 2] = rgb[2] + grain; d[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return c;
}
