import { directionAt } from './hdr.js';

/**
 * A clear sky worked out from the air: sunlight scattered once on its way down, blue off the air itself and white off the haze in it, so that noon is deep overhead,
 * and an evening goes orange along the horizon by itself. It is a picture with the whole range of light in it (gfx/hdr.js), for `renderer.picture`.
 *
 *     stage.setAtmosphere({ height: 12, turn: 200, haze: 1.5 });
 */
const EARTH = 6371e3, AIR = 6471e3, BLUE = [5.8e-6, 13.5e-6, 33.1e-6], OZONE = [0.65e-6, 1.88e-6, 0.085e-6], HAZE = 2.1e-6 * 2, G = 0.76;

/** How far along (o, d) a ball of radius `r` round the Earth's middle is left, or entered from outside. */
const reach = (oy, dy, r) => { const b = oy * dy, c = oy * oy - r * r, h = b * b - c; return h < 0 ? -1 : -b + Math.sqrt(h); };

/** The way to a sun `height` degrees up and `turn` degrees round. */
export const sunAt = (height, turn) => { const a = (height * Math.PI) / 180, b = (turn * Math.PI) / 180; return [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)]; };

/** How much air, haze and ozone there is between height `h` above the ground and space along a way `cos` from straight up. */
function depths(h, cos) {
  const oy = EARTH + h, total = [0, 0, 0], ground = oy * oy * (1 - cos * cos) < EARTH * EARTH && cos < 0; if (ground) return null;
  const long = reach(oy, cos, AIR), n = 12; let before = 0;
  for (let i = 0; i < n; i++) { const next = long * ((i + 1) / n) ** 2, t = (before + next) / 2, up = Math.sqrt(oy * oy + t * t + 2 * oy * t * cos) - EARTH, step = next - before; total[0] += Math.exp(-up / 8000) * step; total[1] += Math.exp(-up / 1200) * step; total[2] += Math.max(0, 1 - Math.abs(up - 25000) / 15000) * step; before = next; }
  return total;
}
const through = ([air, haze, ozone], much) => BLUE.map((b, c) => Math.exp(-(b * air + HAZE * much * 1.1 * haze + OZONE[c] * ozone)));

/** What color the sun is once it is through the air, 1 for each before it is. */
export const sunlight = (direction, haze = 1) => { const d = depths(10, Math.max(-0.02, direction[1])); return d ? through(d, haze) : [0, 0, 0]; };

/**
 * @param options  `height` the sun's, in degrees over the horizon, and `turn` the way round it is; `haze` how much there is (1 a clear day, 5 a thick one);
 *   `ground` the color of what is below the horizon; `strength` how bright all of it is; `width` in pixels
 * @returns { width, height, data, sun: { direction, color } }: the sun itself is not in the picture, but is a light to be set beside it
 */
export function paintAtmosphere({ height: up = 35, turn = 120, haze = 1, ground = [0.16, 0.14, 0.12], strength = 4, width = 256 } = {}) {
  const height = width / 2, data = new Float32Array(width * height * 4), sun = sunAt(up, turn), rows = 14, wash = [0, 0, 0], light = sunlight(sun, haze);
  for (let y = height - 1; y >= 0; y--) for (let x = 0; x < width; x++) {
    const d = directionAt((x + 0.5) / width, (y + 0.5) / height), i = (y * width + x) * 4; data[i + 3] = 1; if (d[1] < 0) continue;
    const cos = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2], rayleigh = (3 / (16 * Math.PI)) * (1 + cos * cos), mie = ((3 / (8 * Math.PI)) * (1 - G * G) * (1 + cos * cos)) / ((2 + G * G) * (1 + G * G - 2 * G * cos) ** 1.5);
    const oy = EARTH + 10, long = reach(oy, d[1], AIR), seen = [0, 0, 0], sum = [0, 0, 0]; let before = 0;
    for (let k = 0; k < rows; k++) {
      const next = long * ((k + 1) / rows) ** 2, t = (before + next) / 2, step = next - before; before = next;
      const px = d[0] * t, py = oy + d[1] * t, pz = d[2] * t, r = Math.hypot(px, py, pz), h = Math.max(0, r - EARTH), air = Math.exp(-h / 8000) * step, dust = Math.exp(-h / 1200) * step;
      seen[0] += air / 2; seen[1] += dust / 2; const o3 = Math.max(0, 1 - Math.abs(h - 25000) / 15000) * step; seen[2] += o3 / 2;
      const down = depths(h, (px * sun[0] + py * sun[1] + pz * sun[2]) / r);
      if (down) { const left = through([seen[0] + down[0], seen[1] + down[1], seen[2] + down[2]], haze); for (let c = 0; c < 3; c++) sum[c] += left[c] * (BLUE[c] * air * rayleigh + HAZE * haze * dust * mie); }
      // (Light that has been scattered more than once, near enough: from everywhere, and paler.)
      const past = through(seen, haze), low = Math.max(0, sun[1] + 0.12); for (let c = 0; c < 3; c++) sum[c] += past[c] * (BLUE[c] * air + HAZE * haze * dust) * 0.022 * low * (0.6 + 0.4 * light[c]);
      seen[0] += air / 2; seen[1] += dust / 2; seen[2] += o3 / 2;
    }
    for (let c = 0; c < 3; c++) { data[i + c] = sum[c] * strength; wash[c] += (data[i + c] * d[1] * 2) / (width * height / 2) * (Math.PI / 2) * Math.hypot(d[0], d[2]); }
  }
  // Below: the ground, lit by the sun and the sky, going into the haze where they meet.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const v = (y + 0.5) / height; if (v >= 0.5) continue; const i = (y * width + x) * 4, edge = (Math.ceil(height / 2) * width + x) * 4, far = Math.exp(-(0.5 - v) * 26);
    for (let c = 0; c < 3; c++) data[i + c] = ground[c] * (wash[c] + (light[c] * strength * Math.max(0, sun[1])) / Math.PI) * (1 - far) + data[edge + c] * far;
  }
  return { width, height, data, sun: { direction: sun, color: light.map((v) => v * strength) } };
}
