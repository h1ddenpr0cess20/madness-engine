/**
 * Freshwater fish, at any size: bass, panfish, pike, catfish, trout, carp and the rest, each lofted from its own outline, scaled
 * and marked in its own colors, with rayed fins and a jaw that opens. They swim, thrash, and hang from a thumb. And a troll,
 * who is not a fish, but bites.
 *
 *     import { createFish } from 'madness-engine/fishing/fish';
 *
 *     const fish = createFish(GFX, 'largemouth', { length: 0.52 });
 *     scene.add(fish.group);
 *     fish.swim(dt, 1.4);            // how hard it swims: 0 hangs there
 *     fish.gape(0.8); fish.curl(0.5); // its mouth open, its body bent to one side
 *
 * It faces +z, its middle at the origin, `length` meters from nose to tail.
 */
import { clamp, lerp, smooth } from '../instruments/shape.js';
import { createTroll } from './troll.js';

/** Values along the body from `points` ([along, value]...), smooth between. */
function track(points) {
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) if (x <= points[i][0]) {
      const [x0, y0] = points[i - 1], [x1, y1] = points[i], h = x1 - x0, t = (x - x0) / h;
      const slope = (k) => (k <= 0 || k >= points.length - 1 ? 0 : (points[k + 1][1] - points[k - 1][1]) / (points[k + 1][0] - points[k - 1][0]));
      const m0 = i === 1 ? (y1 - y0) / h : slope(i - 1), m1 = i === points.length - 1 ? (y1 - y0) / h : slope(i);
      return (2 * t ** 3 - 3 * t * t + 1) * y0 + (t ** 3 - 2 * t * t + t) * h * m0 + (3 * t * t - 2 * t ** 3) * y1 + (t ** 3 - t * t) * h * m1;
    }
    return points[points.length - 1][1];
  };
}
function HASH(x, y) { let h = Math.imul(Math.floor(x) | 0, 374761393) ^ Math.imul(Math.floor(y) | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g);
  return (HASH(i, j) * (1 - s) + HASH(i + 1, j) * s) * (1 - t) + (HASH(i, j + 1) * (1 - s) + HASH(i + 1, j + 1) * s) * t;
}

/** Noise in finer and finer layers, 0 to 1. */
const cloud = (x, y) => (noise(x, y) * 4 + noise(x * 2.1 + 7, y * 2.1 + 3) * 2 + noise(x * 4.3 + 1, y * 4.3 + 9)) / 7;

// Everything is of a fish one long: along it from the nose (0) to the fork of the tail (1), heights and widths as shares of its length.
const BASS = { back: [[0, 0.026], [0.025, 0.044], [0.06, 0.067], [0.16, 0.115], [0.32, 0.155], [0.46, 0.150], [0.62, 0.105], [0.76, 0.055], [0.86, 0.044]], belly: [[0, -0.032], [0.025, -0.052], [0.07, -0.078], [0.18, -0.117], [0.34, -0.142], [0.50, -0.125], [0.64, -0.082], [0.76, -0.046], [0.86, -0.042]], wide: [[0, 0.030], [0.025, 0.040], [0.06, 0.051], [0.16, 0.071], [0.32, 0.080], [0.50, 0.066], [0.68, 0.036], [0.86, 0.013]] };
const PAN = { back: [[0, 0.024], [0.025, 0.046], [0.06, 0.080], [0.16, 0.165], [0.32, 0.235], [0.48, 0.215], [0.64, 0.125], [0.76, 0.060], [0.86, 0.050]], belly: [[0, -0.028], [0.025, -0.050], [0.07, -0.085], [0.18, -0.155], [0.34, -0.205], [0.50, -0.180], [0.64, -0.100], [0.76, -0.054], [0.86, -0.048]], wide: [[0, 0.024], [0.06, 0.043], [0.18, 0.066], [0.34, 0.070], [0.52, 0.050], [0.70, 0.026], [0.86, 0.012]] };
const LONG = { back: [[0, 0.008], [0.08, 0.032], [0.18, 0.062], [0.34, 0.080], [0.56, 0.080], [0.70, 0.062], [0.80, 0.036], [0.88, 0.032]], belly: [[0, -0.012], [0.08, -0.034], [0.18, -0.062], [0.34, -0.080], [0.56, -0.074], [0.70, -0.052], [0.80, -0.033], [0.88, -0.030]], wide: [[0, 0.018], [0.08, 0.034], [0.20, 0.046], [0.40, 0.052], [0.60, 0.044], [0.76, 0.024], [0.88, 0.011]] };
const TROUT = { back: [[0, 0.022], [0.03, 0.038], [0.06, 0.052], [0.16, 0.086], [0.34, 0.112], [0.52, 0.102], [0.68, 0.068], [0.80, 0.042], [0.88, 0.044]], belly: [[0, -0.022], [0.03, -0.036], [0.06, -0.050], [0.16, -0.083], [0.34, -0.108], [0.52, -0.096], [0.68, -0.062], [0.80, -0.040], [0.88, -0.042]], wide: [[0, 0.021], [0.06, 0.038], [0.18, 0.054], [0.36, 0.060], [0.56, 0.048], [0.74, 0.026], [0.88, 0.010]] };
const CAT = { back: [[0, 0.018], [0.06, 0.055], [0.18, 0.092], [0.30, 0.112], [0.48, 0.098], [0.66, 0.066], [0.80, 0.042], [0.88, 0.040]], belly: [[0, -0.024], [0.07, -0.055], [0.18, -0.088], [0.34, -0.112], [0.50, -0.090], [0.66, -0.056], [0.80, -0.036], [0.88, -0.034]], wide: [[0, 0.050], [0.05, 0.080], [0.16, 0.096], [0.30, 0.088], [0.50, 0.060], [0.70, 0.030], [0.88, 0.011]] };
const CARP = { back: [[0, 0.018], [0.025, 0.034], [0.06, 0.056], [0.16, 0.110], [0.32, 0.165], [0.48, 0.150], [0.66, 0.092], [0.78, 0.056], [0.87, 0.052]], belly: [[0, -0.034], [0.025, -0.046], [0.07, -0.064], [0.18, -0.100], [0.34, -0.128], [0.50, -0.116], [0.66, -0.074], [0.78, -0.050], [0.87, -0.048]], wide: [[0, 0.022], [0.06, 0.052], [0.18, 0.078], [0.34, 0.086], [0.52, 0.066], [0.70, 0.036], [0.87, 0.013]] };

// A fin: along the back ('top') or the belly ('low') from a to b, its height by how far along (as [along, height]...), swept back; its rays; its color's share of the fin color.
const SPINY = { on: 'top', a: 0.30, b: 0.51, high: [[0, 0.045], [0.25, 0.072], [0.6, 0.058], [1, 0.018]], sweep: 0.35, rays: 9, spiny: true }, SOFT = { on: 'top', a: 0.515, b: 0.68, high: [[0, 0.060], [0.3, 0.092], [0.8, 0.070], [1, 0.040]], sweep: 0.45, rays: 11 }, ANAL = { on: 'low', a: 0.60, b: 0.71, high: [[0, 0.050], [0.4, 0.074], [1, 0.030]], sweep: 0.5, rays: 9 };
const TAIL = { spread: 0.115, fork: 0.045, long: 0.14 }, PECTORAL = { at: [0.265, -0.45], long: 0.115, wide: 0.06 }, PELVIC = { at: [0.30, -0.93], long: 0.085, wide: 0.045 };

/** The fish: { label, latin, body, fins, tail, mouth: how far back its jaw goes, eye: [along, up, size], colors: back, side, belly, mark, fin, eye, mark(u, v, x): how much of the marking is at a point (along, up the side −1 to 1), usual: its length and most, meters }. */
export const FISH = Object.freeze({
  largemouth: { scales: 62, label: 'Largemouth Bass', latin: 'Micropterus nigricans', body: BASS, mouth: 0.155, eye: [0.105, 0.036, 0.0165], colors: { back: '#3f5a2c', side: '#8fa04e', belly: '#eee9cf', mark: '#26351f', fin: '#7c8248', eye: '#c9a13a' }, usual: [0.30, 0.68], fins: [SPINY, SOFT, ANAL],
    mark: (u, v) => smooth(0.30, 0.16, Math.abs(v - 0.02) + 0.42 * (cloud(u * 24, v * 2.5 + 2) - 0.5) + 0.05 * Math.sin(u * 80)) * smooth(0.10, 0.2, u) + 0.55 * smooth(0.56, 0.66, cloud(u * 34, v * 5 + 7)) * smooth(0.15, 0.5, v) + 0.3 * smooth(0.60, 0.68, cloud(u * 60, v * 9)) * smooth(-0.1, -0.3, v) * smooth(-0.75, -0.45, v) },
  smallmouth: { scales: 70, label: 'Smallmouth Bass', latin: 'Micropterus dolomieu', body: BASS, mouth: 0.115, eye: [0.100, 0.036, 0.0160], colors: { back: '#5a4422', side: '#a5833f', belly: '#ece0c0', mark: '#4a3517', fin: '#8a6a34', eye: '#c43d1f' }, usual: [0.28, 0.58], fins: [SPINY, SOFT, ANAL],
    mark: (u, v) => 0.8 * smooth(0.50, 0.70, 0.5 + 0.5 * Math.cos(u * 62 + cloud(u * 8, v * 2) * 5) + 0.35 * (cloud(u * 40, v * 6) - 0.5)) * smooth(-0.6, 0.05, v) * smooth(0.24, 0.30, u) + 0.8 * smooth(0.06, 0.03, Math.abs(v - 0.30 + (u - 0.1) * 5)) * smooth(0.24, 0.2, u) * smooth(0.10, 0.12, u) },
  spotted: { scales: 66, label: 'Spotted Bass', latin: 'Micropterus punctulatus', body: BASS, mouth: 0.125, eye: [0.100, 0.036, 0.0160], colors: { back: '#4b6236', side: '#a9b26a', belly: '#f1edd8', mark: '#2c3a22', fin: '#8d8f55', eye: '#c9772f' }, usual: [0.26, 0.5], fins: [SPINY, SOFT, ANAL],
    mark: (u, v) => Math.max(smooth(0.28, 0.14, Math.abs(v - 0.05) + 0.5 * (cloud(u * 26, v * 2 + 5) - 0.5)) * smooth(0.12, 0.2, u), 0.8 * smooth(0.55, 0.9, Math.cos(u * 220)) * smooth(0.30, 0.18, Math.abs(((v * 9 + 20) % 1) - 0.5)) * smooth(-0.2, -0.35, v) * smooth(-0.9, -0.75, v) * smooth(0.25, 0.3, u), 0.5 * smooth(0.56, 0.66, cloud(u * 34, v * 5 + 7)) * smooth(0.15, 0.5, v)) },
  bluegill: { scales: 42, label: 'Bluegill', latin: 'Lepomis macrochirus', body: PAN, mouth: 0.065, eye: [0.105, 0.045, 0.0230], colors: { back: '#3c5550', side: '#6f8f6a', belly: '#e8a13c', mark: '#24413f', fin: '#5a6c52', eye: '#8a2f1f' }, usual: [0.15, 0.28], fins: [{ ...SPINY, a: 0.27, b: 0.50, high: [[0, 0.05], [0.4, 0.085], [1, 0.075]] }, { ...SOFT, a: 0.50, b: 0.70, high: [[0, 0.08], [0.5, 0.13], [1, 0.06]] }, { ...ANAL, a: 0.54, b: 0.72, high: [[0, 0.06], [0.5, 0.11], [1, 0.05]] }],
    mark: (u, v) => Math.max(0.55 * smooth(0.45, 0.8, 0.5 + 0.5 * Math.cos(u * 74 + cloud(u * 10, v * 3) * 1.6)) * smooth(-0.55, 0.1, v) * smooth(0.25, 0.32, u), 1.5 * smooth(0.030, 0.024, Math.hypot(u - 0.258, (v - 0.13) * 0.17))) },
  crappie: { scales: 40, label: 'Black Crappie', latin: 'Pomoxis nigromaculatus', body: PAN, mouth: 0.095, eye: [0.095, 0.042, 0.0220], colors: { back: '#38443a', side: '#c3c9b4', belly: '#f2f0e4', mark: '#262e28', fin: '#8f9684', eye: '#d6b84a' }, usual: [0.2, 0.42], fins: [{ ...SOFT, a: 0.38, b: 0.68, high: [[0, 0.05], [0.4, 0.14], [0.8, 0.13], [1, 0.05]], rays: 15 }, { ...ANAL, a: 0.42, b: 0.72, high: [[0, 0.05], [0.4, 0.13], [0.8, 0.12], [1, 0.05]], rays: 15 }],
    mark: (u, v) => smooth(0.525, 0.585, cloud(u * 36, v * 6)) * smooth(-0.95, -0.3, v) * smooth(0.10, 0.24, u) },
  pike: { scales: 110, label: 'Northern Pike', latin: 'Esox lucius', body: LONG, mouth: 0.135, eye: [0.115, 0.030, 0.0110], colors: { back: '#35482a', side: '#5e7a3c', belly: '#ece8cd', mark: '#d9dc9a', fin: '#a5743a', eye: '#d8bf3f' }, usual: [0.6, 1.25], fins: [{ ...SOFT, a: 0.70, b: 0.82, high: [[0, 0.04], [0.4, 0.085], [1, 0.05]] }, { ...ANAL, a: 0.72, b: 0.82, high: [[0, 0.03], [0.5, 0.07], [1, 0.04]] }],
    mark: (u, v) => smooth(0.72, 0.62, Math.hypot(((u * 34 + (Math.floor(v * 7 + 20) % 2) * 0.5 + HASH(Math.floor(v * 7 + 20), 4) * 0.4) % 1) - 0.5, (((v * 7 + 20) % 1) - 0.5) * 1.5) * 2 + 0.35 * (cloud(u * 60, v * 9) - 0.5)) * smooth(-0.75, -0.3, v) * smooth(0.95, 0.6, v) * smooth(0.14, 0.24, u) },
  walleye: { scales: 84, label: 'Walleye', latin: 'Sander vitreus', body: LONG, mouth: 0.11, eye: [0.088, 0.030, 0.0160], colors: { back: '#5a5626', side: '#b79a45', belly: '#f3eeda', mark: '#3b3a1c', fin: '#a08a45', eye: '#e9efe6' }, usual: [0.4, 0.85], fins: [{ ...SPINY, a: 0.27, b: 0.47, high: [[0, 0.05], [0.3, 0.095], [1, 0.02]], rays: 12 }, { ...SOFT, a: 0.52, b: 0.70 }, ANAL],
    mark: (u, v) => 0.75 * smooth(0.50, 0.62, cloud(u * 17, v * 2.4 + 9) + 0.12 * v) * smooth(-0.35, 0.3, v) * smooth(0.12, 0.2, u) + 0.35 * smooth(0.55, 0.65, cloud(u * 80, v * 12)) },
  catfish: { scales: 0, label: 'Channel Catfish', latin: 'Ictalurus punctatus', body: CAT, mouth: 0.055, eye: [0.105, 0.040, 0.0090], whiskers: true, colors: { back: '#4c5358', side: '#8d9496', belly: '#eeece2', mark: '#2b3034', fin: '#6f7679', eye: '#c8b25a' }, usual: [0.45, 1.05], tail: { spread: 0.115, fork: 0.075, long: 0.15 }, fins: [{ ...SPINY, a: 0.30, b: 0.37, high: [[0, 0.11], [0.4, 0.10], [1, 0.03]], rays: 6, spiny: false }, { ...SOFT, a: 0.70, b: 0.75, high: [[0, 0.03], [0.6, 0.045], [1, 0.02]], rays: 0 }, { ...ANAL, a: 0.54, b: 0.76, high: [[0, 0.04], [0.4, 0.075], [1, 0.045]], rays: 16 }],
    mark: (u, v) => 0.95 * smooth(0.30, 0.20, Math.hypot(((u * 46) % 1) - 0.3 - 0.4 * HASH(u * 46, v * 7 + 20), ((v * 7 + 20) % 1) - 0.3 - 0.4 * HASH(v * 7 + 20, u * 46 + 60))) * (HASH(u * 46 + 9, v * 7 + 20) > 0.66 ? 1 : 0) * smooth(-0.55, 0, v) * smooth(0.24, 0.32, u) + 0.22 * smooth(0.45, 0.6, cloud(u * 20, v * 4)) },
  trout: { scales: 130, label: 'Rainbow Trout', latin: 'Oncorhynchus mykiss', body: TROUT, mouth: 0.095, eye: [0.075, 0.026, 0.0130], colors: { back: '#5a6b48', side: '#c9cbb8', belly: '#f3efe6', mark: '#2a2f2a', band: '#d8637a', fin: '#a3a084', eye: '#d9c06a' }, usual: [0.32, 0.75], fins: [{ ...SOFT, a: 0.40, b: 0.53 }, { ...SOFT, a: 0.735, b: 0.765, high: [[0, 0.02], [0.6, 0.032], [1, 0.012]], rays: 0 }, ANAL], tail: { spread: 0.105, fork: 0.03, long: 0.13 },
    mark: (u, v) => 0.95 * smooth(0.30, 0.22, Math.hypot(((u * 58 + HASH(Math.floor(u * 58), Math.floor(v * 9 + 20)) * 0) % 1) - 0.25 - 0.5 * HASH(Math.floor(u * 58), Math.floor(v * 9 + 20)), (((v * 9 + 20) % 1) - 0.25 - 0.5 * HASH(Math.floor(v * 9 + 20), Math.floor(u * 58) + 50)) * 1.1)) * (HASH(Math.floor(u * 58) + 9, Math.floor(v * 9 + 20)) > 0.42 - 0.3 * v ? 1 : 0) * smooth(-0.35, 0.05, v), band: (u, v) => smooth(0.34, 0.08, Math.abs(v + 0.02)) * smooth(0.10, 0.2, u) },
  carp: { scales: 34, label: 'Common Carp', latin: 'Cyprinus carpio', body: CARP, mouth: 0.045, eye: [0.090, 0.028, 0.0110], barbels: true, colors: { back: '#6b5424', side: '#c39a45', belly: '#efdca4', mark: '#5f4718', fin: '#a8642c', eye: '#d9b23a' }, usual: [0.45, 0.95], tail: { spread: 0.125, fork: 0.06, long: 0.15 }, fins: [{ ...SOFT, a: 0.36, b: 0.70, high: [[0, 0.09], [0.2, 0.085], [0.6, 0.05], [1, 0.04]], rays: 18 }, { ...ANAL, a: 0.64, b: 0.72 }],
    mark: () => 0 },
  goldfish: { scales: 28, label: 'Goldfish', latin: 'Carassius auratus', body: CARP, mouth: 0.04, eye: [0.090, 0.030, 0.0180], colors: { back: '#e2592b', side: '#f58a2c', belly: '#ffd98a', mark: '#fff3d6', fin: '#f7a44a', eye: '#2a1c14' }, usual: [0.12, 0.4], tail: { spread: 0.19, fork: 0.08, long: 0.24 }, fins: [{ ...SOFT, a: 0.36, b: 0.70, high: [[0, 0.12], [0.3, 0.12], [1, 0.05]], rays: 14 }, ANAL],
    mark: (u, v) => 0.85 * smooth(0.52, 0.60, cloud(u * 7 + 3, v * 1.6)) },
  troll: { label: 'Internet Troll', latin: 'Trollus anonymus', troll: true, usual: [0.3, 0.6], colors: { back: '#6c8f4a', side: '#84a85a', belly: '#b7c98a', mark: '#4e6b38', fin: '#e06fb0', eye: '#f2d53c' } },
});
/** Its weight for its length (meters), in pounds, about. */
export const poundsOf = (kind, length) => { const { body, troll } = FISH[kind]; if (troll) return 14 * length ** 1.5; const deep = track(body.back)(0.36) - track(body.belly)(0.36), wide = track(body.wide)(0.34) * 2; return 1250 * deep * wide * length ** 3; };

const inSRGB = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a, b, t) => { const k = clamp(t); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
/** The back edge of its gill cover, by how far round from the back (0) to the belly (1). */
const gillEdge = (r) => 0.244 - 0.075 * (r - 0.52) ** 2 * 4 - 0.012 * Math.cos(r * 9);

/** How far its flesh runs on into its tail fin. */
const ROOT = 0.055;
const skins = new WeakMap();
/**
 * Its skin, painted a point at a time: from nose to tail across, from the ridge of its back to its belly down. Colors, scales
 * (each with its own light edge and shade), lateral line, gill cover and cheek; and the same in relief. Kept for the next one like it.
 */
function paintSkin(GFX, kind, spec) {
  let known = skins.get(GFX);
  if (!known) skins.set(GFX, (known = new Map()));
  const id = JSON.stringify([kind, spec.colors]);
  if (known.has(id)) return known.get(id);
  const W = 1024, H = 384, color = new Uint8Array(W * H * 4), relief = new Uint8Array(W * H * 4), end = spec.body.back.at(-1)[0] + ROOT;
  const [back, side, belly, mark, iris] = ['back', 'side', 'belly', 'mark', 'eye'].map((k) => inSRGB(spec.colors[k])), band = spec.colors.band && inSRGB(spec.colors.band), white = [250, 246, 232], ink = blend(mark, [20, 16, 14], 0.5);
  const crown = blend(back, [16, 20, 18], 0.35), deep = track(spec.body.back), low = track(spec.body.belly), M = spec.mouth;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x / (W - 1)) * end, r = y / (H - 1), v = Math.cos(r * Math.PI), tone = cloud(u * 46, r * 16), fine = noise(u * 420, r * 130);
    // The wash: dark along the back, its side's color down to a pale belly, clouded where they meet.
    const w = v + 0.22 * (tone - 0.5);
    let q = w > 0.1 ? blend(blend(side, back, smooth(0.12, 0.66, w)), crown, 0.8 * smooth(0.72, 1, w)) : blend(side, belly, smooth(0.02, -0.52, w));
    q = blend(q, white, 0.18 * smooth(0.10, -0.05, Math.abs(w + 0.10)) + 0.10 * (fine - 0.5));
    if (band) q = blend(q, band, 0.85 * spec.band(u, v) * (0.75 + 0.5 * (tone - 0.3)));
    q = blend(q, mark, 0.92 * clamp(spec.mark(u, v)));
    let h = 0.5;
    const gill = gillEdge(r), high = deep(u) - low(u), behind = smooth(gill, gill + 0.012, u);
    // Scales, in rows that keep their size as the body narrows, each lapping the next.
    if (spec.scales) {
      const step = 0.62 / spec.scales, a = u / step, b = (r * high * 1.32) / step, on = behind * smooth(0.02, 0.10, r) * (1 - 0.65 * smooth(0.80, 0.97, r));
      const cell = (i, j) => { const cx = i + (j & 1 ? 0.5 : 0) + 0.5, cy = j * 0.5 + 0.5, dx = a - cx, dy = b - cy; return [Math.hypot(dx * 1.02, dy * 1.0), dx, i * 7 + j * 131]; };
      // (The scale on top here is the foremost one that reaches: they lap like shingles, their round edges toward the tail.)
      let best = null, front = Infinity;
      const j0 = Math.floor(b * 2);
      for (let j = j0 - 2; j <= j0 + 1; j++) { const i0 = Math.floor(a - (j & 1 ? 0.5 : 0)); for (let i = i0 - 1; i <= i0 + 1; i++) { const c = cell(i, j); const cx = i + (j & 1 ? 0.5 : 0); if (c[0] < 0.72 && cx < front) { front = cx; best = c; } } }
      if (best) {
        const [d, dx, seed] = best, rim = smooth(0.52, 0.70, d), own = HASH(seed, 5) - 0.5, big = clamp(60 / spec.scales, 0.45, 1.5);
        q = blend(q, blend(q, ink, 0.62), rim * on * Math.min(0.85, 0.55 * big));
        q = blend(q, white, (0.20 * smooth(0.55, 0.30, d) * smooth(-0.2, 0.45, dx) + 0.10 * own) * on * Math.min(1, big));
        h += (0.30 * (1 - d / 0.72) - 0.26 * rim) * on;
      }
    }
    // The lateral line, arched over the fin and straight to the tail: a row of pores.
    if (kind !== 'goldfish') { const line = 0.44 - 0.055 * Math.sin(Math.PI * clamp((u - 0.22) / 0.5)), d = Math.abs(r - line) * high; q = blend(q, ink, 0.5 * smooth(0.0034, 0.0012, d) * smooth(0.35, 0.7, 0.5 + 0.5 * Math.cos((u / 0.0075) * Math.PI)) * behind); }
    // The head: a gill cover with its dark edge and the plate in front of it, faint worm-lines on the cheek, a brow, a nostril.
    if (u < 0.30) {
      const e = u - gill, pre = 0.165 - 0.05 * (r - 0.55) ** 2 * 4, on = smooth(0.16, 0.26, r) * smooth(0.98, 0.88, r);
      q = blend(q, ink, 0.75 * smooth(0.0065, 0.0010, Math.abs(e)) * on + 0.45 * smooth(0.028, 0, e) * (e > 0 ? 1 : 0) * on);
      q = blend(q, white, 0.28 * smooth(0.016, 0.004, Math.abs(e + 0.012)) * on);
      q = blend(q, ink, 0.34 * smooth(0.0045, 0.001, Math.abs(u - pre)) * smooth(0.3, 0.42, r) * smooth(0.95, 0.85, r));
      const cheek = smooth(gill, gill - 0.02, u) * smooth(0.25, 0.4, r);
      q = blend(q, ink, 0.16 * cheek * smooth(0.10, 0.02, Math.abs(cloud(u * 60, r * 22) - 0.5)));
      h += 0.34 * smooth(0.012, -0.004, e) * on - 0.10 * smooth(0.005, 0, Math.abs(u - pre));
      const nose = Math.hypot((u - spec.eye[0] * 0.52) * 1.3, (r - 0.23) * high * 1.4);
      q = blend(q, [18, 15, 14], 0.85 * smooth(0.0052, 0.0032, nose));
      const socket = Math.hypot(u - spec.eye[0], (Math.acos(clamp((spec.eye[1] - (deep(u) + low(u)) / 2) / Math.max(1e-4, high / 2), -1, 1)) / Math.PI - r) * high * 1.45) / spec.eye[2];
      q = blend(q, ink, 0.55 * smooth(1.45, 1.0, socket)); q = blend(q, iris, 0.12 * smooth(2.1, 1.3, socket));
      // Lips, pale along the jaw.
      if (u < M && r > 0.5) q = blend(q, white, 0.12);
    }
    const o = (y * W + x) * 4, g = 0.94 + 0.12 * fine;
    color[o] = clamp(q[0] * g, 0, 255); color[o + 1] = clamp(q[1] * g, 0, 255); color[o + 2] = clamp(q[2] * g, 0, 255); color[o + 3] = 255;
    relief[o] = relief[o + 1] = relief[o + 2] = clamp(h) * 255; relief[o + 3] = 255;
  }
  const map = new GFX.DataTexture(color, W, H), bump = new GFX.DataTexture(relief, W, H);
  map.colorSpace = GFX.SRGBColorSpace;
  for (const t of [map, bump]) { t.wrapS = t.wrapT = GFX.ClampToEdgeWrapping; t.magFilter = GFX.LinearFilter; t.minFilter = GFX.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; }
  const made = { map, bump };
  known.set(id, made);
  return made;
}

/** One ray of a fin and the web beside it, root (0) to tip (1): the ray parts in two as it goes, and the web is notched between tips. */
function finMap(GFX) {
  let known = skins.get(GFX);
  if (!known) skins.set(GFX, (known = new Map()));
  if (known.has('fin')) return known.get('fin');
  const W = 64, H = 256, data = new Uint8Array(W * H * 4), relief = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = y / (H - 1), k = Math.abs(((x + 0.5) / W + 0.5) % 1 - 0.5) * 2, fork = 0.20 * smooth(0.45, 0.95, t), d = Math.abs(k - fork), thin = lerp(0.20, 0.07, t);
    const bone = smooth(thin, thin * 0.35, d) * (0.82 + 0.18 * smooth(0.2, 0.5, Math.abs(((t * 34) % 1) - 0.5))), web = 176 + 26 * noise(x / 5, y / 9) - 26 * t, v = lerp(web, 252, bone) - 50 * smooth(thin * 1.9, thin, d) * (1 - bone);
    const cut = t > 0.93 + 0.07 * Math.cos(Math.min(1, Math.abs(k - fork) * 1.6) * Math.PI) * 0.9 ? 0 : 255, o = (y * W + x) * 4;
    data.set([v, v, v, cut], o); relief.set([90 + 150 * bone, 90 + 150 * bone, 90 + 150 * bone, 255], o);
  }
  const map = new GFX.DataTexture(data, W, H), bump = new GFX.DataTexture(relief, W, H);
  map.colorSpace = GFX.SRGBColorSpace;
  for (const m of [map, bump]) { m.wrapS = GFX.RepeatWrapping; m.wrapT = GFX.ClampToEdgeWrapping; m.magFilter = GFX.LinearFilter; m.minFilter = GFX.LinearMipmapLinearFilter; m.generateMipmaps = true; m.anisotropy = 8; m.needsUpdate = true; }
  const made = { map, bump };
  known.set('fin', made);
  return made;
}

/** Points being gathered for one material: where each is, its color, its place on a map, and how much of the jaw's turning it takes. */
class Flesh {
  constructor() { this.pos = []; this.col = []; this.uv = []; this.jaw = []; this.idx = []; }
  /** A sheet over rows of { p, c, t, j } (point, color, texture place, share of the jaw). `closed` joins each row round; `out` faces it away from the middle of its rows. */
  sheet(rows, { closed = false, out = false } = {}) {
    const m = rows[0].length, at = rows.map((r) => r.map(({ p, c = [1, 1, 1], t = [0, 0], j = 0 }) => { this.pos.push(...p); this.col.push(...c); this.uv.push(...t); this.jaw.push(j); return this.jaw.length - 1; })), from = this.idx.length;
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (closed ? m : m - 1); j++) { const k = (j + 1) % m; this.idx.push(at[i][j], at[i][k], at[i + 1][k], at[i][j], at[i + 1][k], at[i + 1][j]); }
    if (!out) return;
    let facing = 0;
    const P = this.pos, middle = rows.map((r) => [0, 1, 2].map((a) => r.reduce((s, q) => s + q.p[a], 0) / m));
    for (let i = from; i < this.idx.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => { const o = this.idx[i + k] * 3; return [P[o], P[o + 1], P[o + 2]]; }), e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => c[k] - a[k]), w = middle[Math.floor(((i - from) / (this.idx.length - from)) * (rows.length - 1))];
      facing += (e[1] * f[2] - e[2] * f[1]) * (a[0] - w[0]) + (e[2] * f[0] - e[0] * f[2]) * (a[1] - w[1]) + (e[0] * f[1] - e[1] * f[0]) * (a[2] - w[2]);
    }
    if (facing * (out === 'in' ? -1 : 1) < 0) for (let i = from; i < this.idx.length; i += 3) [this.idx[i + 1], this.idx[i + 2]] = [this.idx[i + 2], this.idx[i + 1]];
  }
  /** A tube along `path` of [x, y, z, radius]. */
  tube(path, c, around = 10, j = 0) {
    this.sheet(path.map(([x, y, z, r], i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, w = [0, 1, 2].map((k) => (b[k] - a[k]) / l);
      const n = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], e = [n[1] * w[2] - n[2] * w[1], n[2] * w[0] - n[0] * w[2], n[0] * w[1] - n[1] * w[0]], el = Math.hypot(...e), s = e.map((v) => v / el), t = [w[1] * s[2] - w[2] * s[1], w[2] * s[0] - w[0] * s[2], w[0] * s[1] - w[1] * s[0]];
      return Array.from({ length: around }, (_, k) => { const q = (k / around) * 2 * Math.PI, u = Math.cos(q) * r, v = Math.sin(q) * r; return { p: [x + s[0] * u + t[0] * v, y + s[1] * u + t[1] * v, z + s[2] * u + t[2] * v], c, j }; });
    }), { closed: true, out: true });
  }
  geometry(GFX) {
    const g = new GFX.BufferGeometry(), P = this.pos, N = new Float32Array(P.length);
    // Smooth across every join: the points that lie on one another share one normal.
    const same = new Map(), of = new Uint32Array(P.length / 3);
    for (let i = 0; i < of.length; i++) { const k = `${Math.round(P[i * 3] * 2e5)},${Math.round(P[i * 3 + 1] * 2e5)},${Math.round(P[i * 3 + 2] * 2e5)}`; if (!same.has(k)) same.set(k, i); of[i] = same.get(k); }
    for (let i = 0; i < this.idx.length; i += 3) {
      const [a, b, c] = [this.idx[i] * 3, this.idx[i + 1] * 3, this.idx[i + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (const v of [a, b, c]) { const o = of[v / 3] * 3; for (let k = 0; k < 3; k++) N[o + k] += n[k]; }
    }
    const normal = new Float32Array(P.length);
    for (let i = 0; i < of.length; i++) { const o = of[i] * 3, l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; for (let k = 0; k < 3; k++) normal[i * 3 + k] = N[o + k] / l; }
    g.setAttribute('position', new GFX.BufferAttribute(Float32Array.from(P), 3));
    g.setAttribute('normal', new GFX.BufferAttribute(normal, 3));
    g.setAttribute('uv', new GFX.BufferAttribute(Float32Array.from(this.uv), 2));
    g.setAttribute('color', new GFX.BufferAttribute(Float32Array.from(this.col), 3));
    g.setIndex(new GFX.BufferAttribute(Uint16Array.from(this.idx), 1));
    return g;
  }
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t));

function shapeFish(spec, c) {
  const back = track(spec.body.back), belly = track(spec.body.belly), wide = track(spec.body.wide), end = spec.body.back.at(-1)[0], M = spec.mouth;
  const skin = new Flesh(), mouth = new Flesh(), fins = new Flesh(), eyes = new Flesh();
  const z = (u) => 0.5 - u;
  /** The point of its skin at `u` along and `r` round (0 its back, 1 its belly), on side `s`; its gill cover and brow stand out a little. */
  const shell = (u, r, s, off = 0) => {
    const hi = back(u), lo = belly(u), mid = (hi + lo) / 2, sin = Math.sin(r * Math.PI), cos = Math.cos(r * Math.PI);
    const e = u - gillEdge(r), cover = 0.0055 * smooth(-0.10, -0.01, e) * smooth(0.010, 0, e) * smooth(0.16, 0.34, r) * smooth(1, 0.86, r);
    const brow = 0.0045 * smooth(1.9, 1.05, Math.hypot(u - spec.eye[0], mid + cos * (hi - mid) - spec.eye[1]) / spec.eye[2]);
    const w = wide(u) + (cover + brow) + off, h = (hi - lo) / 2 + off * 0.6;
    return [s * w * sin ** 0.94, mid + cos * h, z(u)];
  };
  // Where its mouth is cut: a line falling from its nose to the hinge, by how far round from its back that is.
  const drop = 0.020 + 0.012 * (M / 0.15), cutY = (u) => lerp(belly(0) * 0.25, belly(0) * 0.25 - drop, clamp(u / M) ** 1.25);
  const cutR = (u) => { const hi = back(u), lo = belly(u), mid = (hi + lo) / 2; return Math.acos(clamp((cutY(u) - mid) / ((hi - lo) / 2), -0.96, 0.96)) / Math.PI; };
  const at = (u, r) => [clamp(u / (end + ROOT)), r];

  // The body behind the mouth, whole.
  const ROUND = 40, us = [];
  for (let i = 0; i <= 26; i++) us.push(lerp(M, 0.275, i / 26));
  for (let i = 1; i <= 54; i++) us.push(lerp(0.275, end, i / 54));
  const whole = us.map((u) => Array.from({ length: ROUND * 2 + 1 }, (_, i) => { const k = i / ROUND - 1, r = Math.abs(k), p = shell(u, r, Math.sign(k) || 1); return { p, t: at(u, r) }; }));
  // (Its root of the tail, closed to an edge.)
  const last = whole[whole.length - 1];
  for (const [w, h, d] of [[0.82, 1.0, 0.010], [0.55, 1.03, 0.022], [0.28, 1.08, 0.036], [0, 1.12, 0.050]]) whole.push(last.map(({ p, t }) => { const bow = d * (1 - 0.35 * Math.cos(t[1] * 2 * Math.PI)); return { p: [p[0] * w, p[1] * h, p[2] - bow], t: at(end + bow, t[1]), c: mix([1, 1, 1], [0.8, 0.8, 0.76], d / 0.05) }; }));
  skin.sheet(whole, { out: true });
  // In front of the hinge: the head above the cut, the jaw below it, each rounding over to a lip.
  const FRONT = 24, fore = Array.from({ length: FRONT + 1 }, (_, i) => M * (i / FRONT) ** 1.35), top = [], jaw = [], roof = [], floor = [];
  const under = 0.012 * (M / 0.13), pink = c('#e3a692'), throat = c('#3a1715'), lip = mix(mix(c(spec.colors.belly), c(spec.colors.side), 0.4), c('#e3a692'), 0.2);
  for (const u of fore) {
    const cut = cutR(u), t = u / M, blunt = Math.sqrt(clamp(u / 0.012 + 0.0)), full = 0.35 + 0.65 * Math.min(1, blunt), ahead = under * (1 - t) ** 2;
    const nose = ([x, y, zz]) => [x * full, lerp(cutY(u), y, 0.35 + 0.65 * Math.min(1, blunt)), zz];
    const chin = ([x, y, zz]) => [x * full, lerp(cutY(u), y, 0.45 + 0.55 * Math.min(1, blunt)) - 0.0015, zz + ahead];
    const N = 28, A = Array.from({ length: N * 2 + 1 }, (_, i) => { const k = i / N - 1, r = Math.abs(k) * cut, full2 = 0.0022 * smooth(cut - 0.10, cut - 0.02, r) * (1 - t); return { p: nose(shell(u, r, Math.sign(k) || 1, full2)), t: at(u, r) }; });
    const B = Array.from({ length: N * 2 + 1 }, (_, i) => { const k = i / N - 1, r = 1 - Math.abs(k) * (1 - cut), full2 = 0.0026 * smooth(cut + 0.12, cut + 0.02, r) * (1 - t); return { p: chin(shell(u, r, Math.sign(k) || 1, full2)), t: at(u, r), j: 1 }; });
    top.push(A); jaw.push(B);
    // Inside: a vaulted roof and a hollow floor, paling to the lips and dark at the throat.
    const inner = (row, up, j) => {
      const [l, rr] = [row[0].p, row[row.length - 1].p], high = up * Math.min(Math.abs(up > 0 ? row[N].p[1] - l[1] : row[N].p[1] - l[1]) * 0.72, 0.045) * smooth(0, 0.35, t + 0.12);
      return Array.from({ length: 21 }, (_, i) => { const k = i / 10 - 1, e = 1 - k * k; return { p: [lerp(l[0], rr[0], i / 20) * (1 - 0.10 * e), l[1] + high * Math.sqrt(e) + up * -0.0004, l[2] - 0.004 * e * (1 - t)], c: mix(mix(lip, pink, smooth(0, 0.35, e)), throat, smooth(0.35, 1, t) * smooth(0.05, 0.5, e)), j }; });
    };
    roof.push(inner(A, 1, 0)); floor.push(inner(B, -1, 1));
  }
  const close = (rows, zz) => { const r0 = rows[0], mid = [0, r0.reduce((s, q) => s + q.p[1], 0) / r0.length, r0[0].p[2] + zz]; return r0.map((q) => ({ ...q, p: [lerp(q.p[0], 0, 0.75), lerp(q.p[1], mid[1], 0.6), mid[2]] })); };
  top.unshift(close(top, 0.0022)); jaw.unshift(close(jaw, 0.0022));
  const tip = (rows) => rows.unshift(rows[0].map((q) => ({ ...q, p: [0, rows[0].reduce((s, o) => s + o.p[1], 0) / rows[0].length, q.p[2] + 0.0008] })));
  tip(top); tip(jaw);
  skin.sheet(top, { out: true }); skin.sheet(jaw, { out: true });
  // (The insides are seen from the mouth's own middle.)
  mouth.sheet(roof); mouth.sheet(floor);
  // The throat, and the web of skin at each corner of the mouth, that opens with it.
  const gullet = Array.from({ length: 33 }, (_, i) => ({ ...whole[0][Math.round((i / 32) * ROUND * 2)] }));
  mouth.sheet([gullet.map((q) => ({ p: [q.p[0] * 0.97, q.p[1] * 0.97, q.p[2] + 0.0006], c: throat })), gullet.map((q) => ({ p: [q.p[0] * 0.1, cutY(M) + (q.p[1] - cutY(M)) * 0.1, q.p[2] - 0.012], c: c('#160807') }))]);
  for (const s of [0, 1]) {
    const pick = (rows, i) => { const r = rows[i + 2]; return (s ? r[r.length - 1] : r[0]).p; }, from = Math.floor(FRONT * 0.84), web = [];
    for (let i = from; i <= FRONT; i++) { const a = pick(top, i), b = pick(jaw, i), m = [0, 1, 2].map((k) => (a[k] + b[k]) / 2 * (k ? 1 : 0.93)), shade = mix(pink, throat, 0.25); web.push([{ p: a, c: shade, j: 0 }, { p: m, c: mix(shade, throat, 0.4), j: 0.5 }, { p: b, c: shade, j: 1 }]); }
    mouth.sheet(web);
  }
  // Its lip plate: from the nose along the mouth to its corner, laid over the cheek.
  if (!spec.whiskers) for (const s of [1, -1]) {
    const rows = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16, u = lerp(0.004, M * 1.04, t), cut = cutR(Math.min(u, M)), h = 0.030 * (0.25 + 0.75 * smooth(0, 0.85, t)) * (M / 0.15) * Math.sqrt(clamp((1 - t) * 9)); rows.push(Array.from({ length: 9 }, (_, j) => { const k = j / 8, r = cut + (0.10 - k) * h / Math.max(0.03, back(u) - belly(u)), p = shell(u, r, s, 0.0032 * Math.sin(Math.PI * k) + 0.0006); return { p, t: at(Math.max(u, 0.02), r), j: 0.16 * t }; })); }
    skin.sheet(rows, { out: false });
    const n = skin.idx.length - 16 * 8 * 6; if (s < 0) for (let i = n; i < skin.idx.length; i += 3) [skin.idx[i + 1], skin.idx[i + 2]] = [skin.idx[i + 2], skin.idx[i + 1]];
  }
  // Eyes: a clear dome, its iris flecked round a pupil that comes to a point toward the nose.
  const [eu, ev, er] = spec.eye, gold = c(spec.colors.eye), rim = c(spec.colors.mark), jet = c('#080706');
  for (const s of [1, -1]) {
    const mid = (back(eu) + belly(eu)) / 2, r = Math.acos(clamp((ev - mid) / ((back(eu) - belly(eu)) / 2), -1, 1)) / Math.PI, p = shell(eu, r, s), a = shell(eu + 0.01, r, s), b = shell(eu, r + 0.02, s);
    const e = [0, 1, 2].map((k) => a[k] - p[k]), f = [0, 1, 2].map((k) => b[k] - p[k]); let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) * (n[0] * s < 0 ? -1 : 1); n = n.map((v) => v / l);
    const fwd = [0, 0, 1], d = n[2], ax = fwd.map((v, k) => v - n[k] * d), al = Math.hypot(...ax), X = ax.map((v) => v / al), Y = [n[1] * X[2] - n[2] * X[1], n[2] * X[0] - n[0] * X[2], n[0] * X[1] - n[1] * X[0]];
    const rows = [];
    for (let i = 0; i <= 25; i++) { const q = i / 25, th = q * 1.45; rows.push(Array.from({ length: 44 }, (_, j) => { const w = (j / 44) * 2 * Math.PI, cx = Math.cos(w), cy = Math.sin(w), rr = Math.sin(th) * er, h = (Math.cos(th) - Math.cos(1.25)) * er * 0.62; const pupil = 0.44; const col = q < pupil ? jet : q <= pupil + 0.045 ? mix(gold, [1, 0.95, 0.7], 0.6) : mix(mix(gold, rim, 0.15 + 0.5 * noise(j * 0.9, i * 0.6)), rim, smooth(0.72, 0.92, q)); return { p: [0, 1, 2].map((k) => p[k] + X[k] * cx * rr + Y[k] * cy * rr + n[k] * h), c: col }; })); }
    eyes.sheet(rows, { closed: true, out: false });
    // (Each is laid to face the way its skin does.)
    const from = eyes.idx.length - 25 * 44 * 6, P = eyes.pos, [i0, i1, i2] = eyes.idx.slice(from + 44 * 6 * 4, from + 44 * 6 * 4 + 3).map((v) => P.slice(v * 3, v * 3 + 3)), g = [0, 1, 2].map((k) => i1[k] - i0[k]), h = [0, 1, 2].map((k) => i2[k] - i0[k]);
    if ((g[1] * h[2] - g[2] * h[1]) * n[0] + (g[2] * h[0] - g[0] * h[2]) * n[1] + (g[0] * h[1] - g[1] * h[0]) * n[2] < 0) for (let i = from; i < eyes.idx.length; i += 3) [eyes.idx[i + 1], eyes.idx[i + 2]] = [eyes.idx[i + 2], eyes.idx[i + 1]];
  }

  // Fins: webs on rays, thick at the root, rippled a little, each ray and web a turn of one map.
  const fin = c(spec.colors.fin), dark = mix(fin, c(spec.colors.mark), 0.55), pale = mix(fin, [1, 0.96, 0.85], 0.30), root = c(spec.colors.side);
  const web = (k, spot = 0) => mix(mix(mix(root, fin, smooth(0, 0.22, k)), pale, 0.55 * smooth(0.25, 0.8, k)), dark, 0.30 * smooth(0.80, 1, k) + spot);
  const spots = (x, k) => (spec.scales && /pike|walleye|trout|crappie|small|carp/.test(spec.label.toLowerCase()) ? 0.7 * smooth(0.56, 0.64, cloud(x * 1.6, k * 9 + 3)) : 0);
  const HIGH = 12;
  for (const f of spec.fins) {
    const rays = Math.max(3, f.rays), n = rays * 4, high = track(f.high), rows = [], s = f.on === 'top' ? 1 : -1, bare = !f.rays;
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = lerp(f.a, f.b, t), g = Math.abs(((t * rays) % 1) - 0.5) * 2, h = high(t) * (f.spiny ? 1 - 0.20 * (1 - g) ** 1.0 * smooth(0, 0.1, t) : 1) * (i === 0 ? 0.55 : 1), y0 = f.on === 'top' ? back(u) - 0.007 : belly(u) + 0.007;
      rows.push(Array.from({ length: HIGH + 1 }, (_, j) => { const k = j / HIGH, arc = k ** 1.15; return { p: [0.0032 * Math.sin(t * rays * 1.3 + k * 2) * k, y0 + s * h * Math.sin(Math.min(1, k) * 1.45) / Math.sin(1.45), z(u + f.sweep * h * arc)], c: bare ? mix(root, c(spec.colors.back), 0.5) : web(k, spots(t * rays, k)), t: [t * rays, f.spiny || bare ? k * 0.90 : k] }; }));
    }
    fins.sheet(rows);
  }
  const T = spec.tail ?? TAIL, R = 17, tail = [];
  for (let i = 0; i <= R * 4; i++) {
    const t = (i / (R * 4)) * 2 - 1, q = Math.abs(t), y0 = t * (t > 0 ? back(end) : -belly(end)) * 0.94, y1 = t * T.spread, long = T.long * (1 - 0.35 * q ** 7) - T.fork * (1 - q ** 1.5);
    tail.push(Array.from({ length: 17 }, (_, j) => { const k = j / 16; return { p: [0.003 * Math.sin(t * 9 + k * 3) * k, lerp(y0, y1, k ** 0.72), z(end - 0.022 + (long + 0.022) * k)], c: web(k, spots(t * R, k)), t: [(i / 4), k] }; }));
  }
  fins.sheet(tail);
  // The paired ones, cupped fans that lie back along the body.
  for (const [f, droop, spread, rays] of [[PECTORAL, 0.42, 1.25, 12], [PELVIC, 0.95, 1.05, 7]]) for (const s of [1, -1]) {
    const [u, v] = f.at, r = Math.acos(v) / Math.PI, p = shell(u, r, s, -0.002), rows = [];
    for (let i = 0; i <= rays * 3; i++) {
      const t = i / (rays * 3), a = (t - 0.42) * spread, long = f.long * (1 - 0.42 * t ** 1.4) * (0.90 + 0.10 * Math.sin(Math.PI * t));
      rows.push(Array.from({ length: 11 }, (_, j) => { const k = j / 10, d = long * k, along = d * Math.cos(a), across = d * Math.sin(a) + (t - 0.5) * 0.020, flare = 0.52 * along - 0.9 * along * along / f.long * 0.35 + 0.10 * f.long * Math.sin(Math.PI * t) * k; return { p: [p[0] + s * flare * (droop > 0.7 ? 0.45 : 1), p[1] - across * (1 - droop * 0.35) - along * droop * 0.62, p[2] - along * (droop > 0.7 ? 0.72 : 0.88) + across * droop * 0.4], c: web(k, spots(t * rays, k)), t: [t * rays, k] }; }));
    }
    fins.sheet(rows);
  }
  if (spec.whiskers || spec.barbels) {
    const list = spec.whiskers ? [[0.040, 0.004, 0.24, 1.0], [0.030, -0.030, 0.13, 0.5], [0.014, -0.032, 0.10, 0.4], [0.018, 0.030, 0.08, 0.6]] : [[0.020, -0.018, 0.045, 0.6], [0.012, -0.012, 0.028, 0.6]];
    for (const [x, y, long, out] of list) for (const s of [1, -1]) skin.tube(Array.from({ length: 18 }, (_, i) => { const t = i / 17; return [s * (x + 0.012 + long * 0.55 * out * Math.sin(t * 1.9)), y - long * 0.28 * t * t + 0.012 * Math.sin(t * 5) * t, z(0.020 + long * 0.85 * t ** 1.5), 0.0052 * (1 - 0.86 * t)]; }), [0.55, 0.55, 0.55], 10, y < 0 ? 0.7 : 0);
  }
  return { parts: { skin, mouth, fins, eyes }, hinge: [0, cutY(M), z(M)] };
}

/** Builds a fish: see above. `colors` changes any of its kind's own. */
export function createFish(GFX, kind = 'largemouth', { length, colors = {} } = {}) {
  const base = FISH[kind];
  if (!base) throw new RangeError(`fish: no '${kind}' (${Object.keys(FISH).join(', ')})`);
  for (const [k, v] of Object.entries(colors)) { if (!(k in base.colors)) throw new RangeError(`fish: no color '${k}' (${Object.keys(base.colors).join(', ')})`); if (!/^#[\da-f]{6}$/i.test(v)) throw new TypeError(`fish: ${k} must be a six-digit hex color`); }
  const spec = { ...base, colors: { ...base.colors, ...colors } }, long = length ?? lerp(...base.usual, 0.35);
  if (!(long > 0)) throw new RangeError('fish: its length is in meters');
  if (spec.troll) return createTroll(GFX, { spec, kind, length: long, pounds: poundsOf(kind, long) });
  const c = (hex) => { const q = new GFX.Color(hex); return [q.r, q.g, q.b]; };
  const { parts, hinge } = shapeFish(spec, c), { map, bump } = paintSkin(GFX, kind, spec), web = finMap(GFX), white = () => new GFX.Color('#ffffff');
  const materials = {
    skin: new GFX.MeshPhysicalMaterial({ name: 'fish skin', color: white(), map, bumpMap: bump, bumpScale: 1.6, roughness: 0.42, metalness: 0.08, clearcoat: 0.7, clearcoatRoughness: 0.18, vertexColors: true }),
    mouth: new GFX.MeshStandardMaterial({ name: 'fish mouth', color: white(), roughness: 0.35, vertexColors: true, side: GFX.DoubleSide }),
    fins: new GFX.MeshStandardMaterial({ name: 'fish fins', color: white(), map: web.map, bumpMap: web.bump, bumpScale: 1, roughness: 0.42, vertexColors: true, side: GFX.DoubleSide, alphaTest: 0.5 }),
    eyes: new GFX.MeshPhysicalMaterial({ name: 'fish eyes', color: white(), roughness: 0.12, vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.03 }),
  };
  const group = new GFX.Group(), body = new GFX.Group();
  group.name = spec.label;
  body.scale.setScalar(long);
  group.add(body);
  const bends = Object.entries(parts).map(([name, flesh]) => {
    const g = flesh.geometry(GFX), m = new GFX.Mesh(g, materials[name]);
    m.name = `fish ${name}`; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    body.add(m);
    const { position: at, normal: way } = g.attributes;
    return { at, way, rest: Float32Array.from(at.array), was: Float32Array.from(way.array), jaw: flesh.jaw };
  });

  let phase = HASH(long * 1000, 3) * 6, effort = 0, bent = 0, open = 0.015;
  /** How far to the side the body is at z. */
  const side = (zz) => { const u = 0.5 - zz; return (0.010 + 0.075 * effort) * (0.25 + u * u * 1.6) * Math.sin(phase - u * 5.2) + bent * 0.55 * (u - 0.28) ** 2 * (u > 0.28 ? 1 : 0.5); };
  // (Worked out along the body once each time and read off for every point.)
  const STEPS = 128, off = new Float32Array(STEPS + 2), cosine = new Float32Array(STEPS + 2), sine = new Float32Array(STEPS + 2), Z0 = -0.75, Z1 = 0.6;
  function lay() {
    for (let i = 0; i <= STEPS + 1; i++) { const zz = Z0 + ((Z1 - Z0) * i) / STEPS, d = side(zz), slope = (side(zz + 0.01) - d) / 0.01, l = Math.sqrt(1 + slope * slope); off[i] = d; cosine[i] = 1 / l; sine[i] = slope / l; }
    for (const { at, way, rest, was, jaw } of bends) {
      const P = at.array, N = way.array;
      for (let i = 0, v = 0; i < rest.length; i += 3, v++) {
        const x = rest[i], nx = was[i];
        let y = rest[i + 1], zz = rest[i + 2], ny = was[i + 1], nz = was[i + 2];
        if (jaw[v]) { const a = open * 0.92 * jaw[v], c1 = Math.cos(a), s1 = Math.sin(a), dy = y - hinge[1], dz = zz - hinge[2]; y = hinge[1] + dy * c1 - dz * s1; zz = hinge[2] + dy * s1 + dz * c1; [ny, nz] = [ny * c1 - nz * s1, ny * s1 + nz * c1]; }
        const f = clamp(((zz - Z0) / (Z1 - Z0)) * STEPS, 0, STEPS), k = f | 0, t = f - k, d = off[k] + (off[k + 1] - off[k]) * t, co = cosine[k] + (cosine[k + 1] - cosine[k]) * t, si = sine[k] + (sine[k + 1] - sine[k]) * t;
        // (Turned as well as moved, so that it does not shear.)
        P[i] = d + x * co; P[i + 1] = y; P[i + 2] = zz - x * si;
        N[i] = nx * co + nz * si; N[i + 1] = ny; N[i + 2] = nz * co - nx * si;
      }
      at.needsUpdate = way.needsUpdate = true;
    }
  }
  lay();
  return {
    group, kind, label: spec.label, length: long, pounds: poundsOf(kind, long), materials: Object.values(materials),
    /** Swims for `dt` seconds, `hard` as it likes: 0 hangs, 1 cruises, 3 runs. */
    swim(dt, hard = 0.4) { effort += (Math.min(1.6, hard) - effort) * Math.min(1, dt * 6); phase += dt * (2.2 + hard * 8.5); lay(); },
    /** Bends it to one side, −1 to 1. */
    curl(v) { bent = v; lay(); },
    /** Opens its mouth, 0 to 1. */
    gape(v) { open = v; lay(); },
    /** Its lip, in its own space: where a hook sits, and a thumb. */
    lip: [0, -0.012 * long, 0.49 * long],
    // (Its maps are kept, for the next one of its kind.)
    dispose() { group.traverse((o) => o.geometry?.dispose()); for (const m of Object.values(materials)) m.dispose(); group.parent?.remove(group); },
  };
}
