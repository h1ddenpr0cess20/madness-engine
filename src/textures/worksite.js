/**
 * What rough places are built of: masonry, metal, wood, cloth and ground that has been left out in the weather. Each is painted as what it is
 * made of (every brick fired differently, every board its own piece of a tree, rust that starts where the paint has gone), not as noise with a
 * color on it, and each has three maps in the same pixels: its color, its relief, and how it takes the light (wet mud shines, dry does not;
 * bare steel does, the rust on it does not).
 *
 *     import { worksiteTexture, paintWorksite, WORKSITE } from 'madness-engine/textures/worksite';
 *     const { map, normal, rough } = worksiteTexture(GFX, 'brick');   // three textures, one tile across
 *     WORKSITE.brick.tile                                            // how many meters that tile is
 *     paintWorksite('rust', { size: 1024 });                         // { size, color, height, rough }: the pixels, with no canvas
 *
 * They all wrap. Those that something is painted or made in (`paint`, `enamel`, `steel`, `rust`, `rubber`, `cloth`, `canvas`, `bark`, `timber`) are pale, to be
 * multiplied by a color of your own.
 */
import { canvas, texture } from './painters.js';
import { clamp, hash, lerp, prng, ramp, wander } from './pixel-kit.js';

const TAU = Math.PI * 2, wrap = (x, n) => ((x % n) + n) % n;

/** Smooth noise that wraps: `fx` by `fy` cells to the tile, `octaves` of it, from 0 to 1 about 0.5. */
function noise(n, fx, fy, octaves, seed, gain = 0.5) {
  const out = new Float32Array(n * n); let sum = 0;
  for (let o = 0, a = 1; o < octaves; o++, a *= gain) {
    const gx = Math.max(1, Math.round(fx * 2 ** o)), gy = Math.max(1, Math.round(fy * 2 ** o)); if (gx > n && gy > n) break; sum += a;
    const xs = new Int32Array(n), xe = new Int32Array(n), xt = new Float32Array(n); for (let x = 0; x < n; x++) { const f = x / n * gx, i = Math.floor(f), t = f - i; xs[x] = i % gx; xe[x] = (i + 1) % gx; xt[x] = t * t * t * (t * (t * 6 - 15) + 10); }
    for (let y = 0; y < n; y++) { const f = y / n * gy, j = Math.floor(f), t0 = f - j, t = t0 * t0 * t0 * (t0 * (t0 * 6 - 15) + 10), a0 = new Float32Array(gx), S = seed + o * 101; for (let i = 0; i < gx; i++) a0[i] = lerp(hash(i, j % gy, S), hash(i, (j + 1) % gy, S), t); for (let x = 0; x < n; x++) out[y * n + x] += a * (a0[xs[x]] + (a0[xe[x]] - a0[xs[x]]) * xt[x]); }
  }
  // Finer than there are pixels to show it: its mean.
  if (!sum) return out.fill(0.5); for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
/** Cells round scattered points, wrapping: the nearest one's distance (in cells), how much farther the next is, and which it is (0 to 1). */
function cells(n, g, seed, jitter = 0.9, gy = g) {
  const d = new Float32Array(n * n), edge = new Float32Array(n * n), id = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * g, v = y / n * gy, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, k = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const I = wrap(i + p, g), J = wrap(j + q, gy), X = i + p + 0.5 + (hash(I, J, seed) - 0.5) * jitter - u, Y = j + q + 0.5 + (hash(I, J, seed + 7) - 0.5) * jitter - v, r = X * X + Y * Y; if (r < a) { b = a; a = r; k = hash(I, J, seed + 13); } else if (r < b) b = r; }
    const m = y * n + x; d[m] = Math.sqrt(a); edge[m] = Math.sqrt(b) - d[m]; id[m] = k;
  }
  return { d, edge, id };
}
/** Scratches and cracks: a mask of `count` wandering lines. */
function lines(n, seed, count, { length = 0.4, width = 1.2, depth = 1, branch = 0, wobble = 0.34 } = {}) {
  const m = new Float32Array(n * n), r = prng(seed); for (let i = 0; i < count; i++) wander(m, n, r, r() * n, r() * n, r() * TAU, n * length * (0.4 + r()), width * n / 1024 * (0.6 + r() * 0.8), depth * (0.5 + r() * 0.5), branch, wobble); return m;
}
/** Splits in wood: `count` of them, along the grain (u) as near as makes no difference, opening in the middle and closing at both ends. */
function checks(n, seed, count, length, width) {
  const m = new Float32Array(n * n), r = prng(seed);
  for (let c = 0; c < count; c++) { const L = Math.floor(n * length * (0.35 + r())), x0 = Math.floor(r() * n), y0 = r() * n, a = (r() - 0.5) * 0.05, p = r() * 9, w = width * n / 1024 * (0.6 + r()), k = 0.55 + r() * 0.45; for (let i = 0; i < L; i++) { const t = i / L, W = w * Math.sin(Math.PI * t) ** 0.6, y = y0 + i * a + (Math.sin(i * 0.021 + p) + 0.4 * Math.sin(i * 0.07 + p * 2)) * n * 0.0016; for (let j = Math.floor(y - W - 1); j <= y + W + 1; j++) { const v = clamp(W + 0.5 - Math.abs(j - y)) * k, q = wrap(j, n) * n + (x0 + i) % n; if (v > m[q]) m[q] = v; } } }
  return m;
}
/** What has run down from where it starts: `src` smeared down the tile, twice round so that it wraps. */
function runs(n, src, keep) { const out = new Float32Array(n * n); for (let x = 0; x < n; x++) { let v = 0; for (let y = 0; y < n * 2; y++) { const i = (y % n) * n + x; v = Math.max(src[i], v * keep); out[i] = v; } } return out; }

/** The pixels being painted; `each(i, x, y, u, v)` is asked for [r, g, b, height, roughness], 0 to 255 and 0 to 1. */
function paint(n, each) {
  const color = new Uint8ClampedArray(n * n * 4), height = new Float32Array(n * n), rough = new Uint8ClampedArray(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, [r, g, b, h, q] = each(i, x, y, x / n, y / n); color[4 * i] = r; color[4 * i + 1] = g; color[4 * i + 2] = b; color[4 * i + 3] = 255; height[i] = h; rough[i] = clamp(q) * 255; }
  return { size: n, color, height, rough };
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const pick = (list, t) => { const f = clamp(t) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(f)); return mix(list[i], list[i + 1], f - i); };

/** Courses of units in mortar: how far in from its edge a point is (meters), and which unit it is in. `rows` of [height], units `w` long, each course moved along by `shift`. */
function courses(n, tile, rows, per, seed, joint, wobble) {
  const inside = new Float32Array(n * n), id = new Float32Array(n * n), across = new Float32Array(n * n), up = new Float32Array(n * n), wx = noise(n, 24, 24, 3, seed + 3), wy = noise(n, 24, 24, 3, seed + 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, X = x / n * tile + (wx[i] - 0.5) * wobble, Y = y / n * tile + (wy[i] - 0.5) * wobble, H = tile / rows, r = Math.floor(Y / H), row = wrap(r, rows), W = tile / per, sh = (row % 2) * 0.5 * W, c = Math.floor((X + sh) / W), a = X + sh - c * W, b = Y - r * H, j = joint / 2;
    const ax = Math.min(a, W - a) - j, by = Math.min(b, H - b) - j, cr = 0.006; inside[i] = ax < cr && by < cr ? cr - Math.hypot(cr - ax, cr - by) : Math.min(ax, by); id[i] = hash(wrap(c, per), row, seed + 21); across[i] = a / W; up[i] = b / H;
  }
  return { inside, id, across, up };
}

function brick(n, k = 1) {
  // (`k` nine-tenths of a meter to a tile: on a long wall a small one is seen to come round again.)
  const T = 0.9 * k, C = courses(n, T, 12 * k, 4 * k, 5, 0.011, 0.005), fine = noise(n, 220 * k, 220 * k, 2, 11), mid = noise(n, 30 * k, 30 * k, 4, 12), big = noise(n, 3 * k, 3 * k, 4, 13), pits = cells(n, 110 * k, 14), chips = noise(n, 46 * k, 46 * k, 3, 15), crack = lines(n, 16, 5, { length: 0.35, width: 1.3, branch: 1 }), FIRED = [[92, 44, 34], [126, 58, 42], [146, 70, 50], [158, 84, 60], [116, 50, 40], [84, 46, 42]];
  return paint(n, (i, x, y) => {
    const id = C.id[i], gone = id > 0.93 ? 0.35 : 0, worn = ramp(0.0, 0.011, C.inside[i] - (chips[i] > 0.6 ? (chips[i] - 0.6) * 0.09 : 0)), pit = ramp(0.36, 0.1, pits.d[i]) * (pits.id[i] > 0.72 ? 1 : 0), g = hash(x, y, 3) - 0.5, soot = ramp(0.52, 0.76, big[i]);
    let face = times(pick(FIRED, id), 0.8 + 0.36 * mid[i] + 0.16 * (fine[i] - 0.5) + g * 0.07 - pit * 0.3); const pale = ramp(0.6, 0.8, mid[i]) * (id * 7 % 1) * 0.5; face = mix(face, [190, 170, 152], pale * 0.55); const mortar = times([150, 142, 130], 0.72 + 0.34 * mid[i] + g * 0.2 + (fine[i] - 0.5) * 0.35);
    let c = mix(mortar, face, worn); c = mix(c, times(c, 0.42), soot * (k > 1 ? 0.34 : 0.62)); c = times(c, 1 - crack[i] * 0.7); return [...c, lerp(0.28 + 0.1 * fine[i] + 0.06 * mid[i], 0.74 + 0.07 * (id - 0.5) + 0.12 * (mid[i] - 0.5) + 0.05 * fine[i] - pit * 0.16 - gone * 0.6, worn) - crack[i] * 0.35, 0.9 - worn * 0.08 + g * 0.06];
  });
}
function block(n) {
  const C = courses(n, 1.2, 6, 3, 25, 0.01, 0.003), pits = cells(n, 150, 26), holes = cells(n, 60, 27), mid = noise(n, 14, 14, 4, 28), big = noise(n, 3, 2, 4, 29), damp = runs(n, noise(n, 26, 5, 3, 30).map((v) => ramp(0.66, 0.8, v)), 0.9965), crack = lines(n, 31, 3, { length: 0.5, width: 1.6, branch: 1 });
  return paint(n, (i, x, y) => {
    const on = ramp(0, 0.007, C.inside[i]), g = hash(x, y, 5) - 0.5, pit = ramp(0.34, 0.08, pits.d[i]) * (pits.id[i] > 0.45 ? 1 : 0), hole = ramp(0.3, 0.12, holes.d[i]) * (holes.id[i] > 0.86 ? 1 : 0); let c = times(mix([150, 148, 142], [166, 160, 148], C.id[i]), 0.78 + 0.24 * mid[i] + 0.12 * (C.id[i] - 0.5) + g * 0.12 - pit * 0.26 - hole * 0.45);
    c = mix(times([128, 124, 116], 0.84 + g * 0.2), c, on); c = mix(c, [74, 70, 60], damp[i] * 0.34 + ramp(0.55, 0.8, big[i]) * 0.3); c = times(c, 1 - crack[i] * 0.72); return [...c, lerp(0.4, 0.8 + 0.05 * (C.id[i] - 0.5) + 0.05 * mid[i], on) - pit * 0.16 - hole * 0.3 + g * 0.03 - crack[i] * 0.4, 0.94 - damp[i] * 0.2];
  });
}
/** Cut stone: courses of ashlar, tooled, their arrises worn. */
function stone(n) {
  const C = courses(n, 2, 4, 2, 41, 0.009, 0.004), tool = noise(n, 150, 34, 2, 42), mid = noise(n, 9, 9, 5, 43), bed = noise(n, 3, 26, 4, 44), fine = noise(n, 260, 260, 2, 45), chips = noise(n, 26, 26, 4, 46), pits = cells(n, 90, 47), streak = runs(n, noise(n, 60, 6, 3, 48).map((v) => ramp(0.67, 0.8, v)), 0.997), crack = lines(n, 49, 4, { length: 0.4, width: 1.4, branch: 1 });
  return paint(n, (i, x, y) => {
    const id = C.id[i], on = ramp(0, 0.01, C.inside[i] - (chips[i] > 0.62 ? (chips[i] - 0.62) * 0.2 : 0)), pit = ramp(0.32, 0.1, pits.d[i]) * (pits.id[i] > 0.95 ? 0.8 : 0), g = hash(x, y, 6) - 0.5; let c = times(pick([[158, 148, 130], [176, 166, 146], [166, 152, 130], [148, 142, 130]], id), 0.76 + 0.26 * mid[i] + 0.16 * (bed[i] - 0.5) + 0.1 * (tool[i] - 0.5) + 0.12 * (fine[i] - 0.5) + g * 0.05 - pit * 0.3);
    c = mix(times([112, 104, 92], 0.8 + 0.4 * fine[i]), c, on); c = mix(c, [62, 58, 50], streak[i] * 0.42 + ramp(0.56, 0.78, mid[i] * 0.5 + bed[i] * 0.5) * 0.25); c = times(c, 1 - crack[i] * 0.75); return [...c, lerp(0.4 + 0.1 * fine[i], 0.74 + 0.05 * (id - 0.5) + 0.12 * (tool[i] - 0.5) + 0.14 * (mid[i] - 0.5) + 0.04 * fine[i], on) - pit * 0.2 - crack[i] * 0.4, 0.88 + 0.1 * (fine[i] - 0.5)];
  });
}
const RUST = [[42, 24, 18], [78, 40, 24], [112, 56, 30], [140, 76, 40], [164, 100, 58]];
/** Where the coat has gone and the rust is, 0 to 1: patches with a hard, flaking edge, and what has run down out of them. */
function flaking(n, seed, amount) { const a = noise(n, 7, 7, 6, seed, 0.62), b = noise(n, 60, 60, 3, seed + 1), at = 1 - amount, bare = a.map((v, i) => ramp(at, at + 0.025, v * 0.86 + b[i] * 0.14)); return { bare, lip: a.map((v, i) => ramp(at - 0.02, at, v * 0.86 + b[i] * 0.14) * (1 - bare[i])), run: runs(n, bare.map((v, i) => v * ramp(0.45, 0.7, b[i])), 0.991) }; }
/** A coat of paint on steel, pale to take a color: chalked, scuffed, scratched, and through to the rust in places. */
function coat(n) {
  const F = flaking(n, 61, 0.312), mid = noise(n, 6, 6, 5, 63), peel = noise(n, 130, 130, 2, 64), where = noise(n, 5, 3, 4, 68), smear = runs(n, noise(n, 90, 7, 3, 65).map((v) => ramp(0.68, 0.86, v)), 0.986 ** (1024 / n)), grime = smear.map((v, i) => v * 0.55 * ramp(0.42, 0.7, where[i]) + 0.45 * ramp(0.5, 0.75, where[i]) * mid[i]), scr = lines(n, 66, 46, { length: 0.12, width: 0.8, wobble: 0.05 }), rusty = noise(n, 40, 40, 4, 67);
  return paint(n, (i, x, y) => { const g = hash(x, y, 8) - 0.5; let c = times([232, 230, 226], 0.87 + 0.15 * mid[i] + g * 0.025); c = mix(c, [120, 108, 94], grime[i] * 0.3); c = mix(c, [150, 92, 58], F.run[i] * 0.34); c = mix(c, [176, 174, 170], scr[i] * 0.55); c = mix(c, times(c, 0.68), F.lip[i] * 0.5); const r = pick(RUST, rusty[i] * 1.2 - 0.1).map((v) => v * 1.25); c = mix(c, r, F.bare[i]); return [...c, lerp(0.7 + 0.05 * peel[i] - scr[i] * 0.06 + F.lip[i] * 0.04, 0.42 + 0.2 * rusty[i], F.bare[i]), lerp(0.42 + 0.2 * mid[i] + grime[i] * 0.2, 0.92, F.bare[i])]; });
}
/** Bare steel, rolled and handled: fine lines along it, dull stains, a first bloom of rust. */
function steel(n) {
  const roll = noise(n, 5, 420, 2, 71), mid = noise(n, 6, 6, 5, 72), bloom = noise(n, 9, 9, 6, 73, 0.62), scr = lines(n, 74, 60, { length: 0.16, width: 0.7, wobble: 0.04 }), dents = noise(n, 11, 11, 2, 75), speck = cells(n, 90, 76);
  return paint(n, (i, x, y) => { const g = hash(x, y, 9) - 0.5, r = ramp(0.62, 0.8, bloom[i]), s = ramp(0.22, 0.08, speck.d[i]) * (speck.id[i] > 0.86 ? 1 : 0); let c = times([214, 216, 218], 0.82 + 0.2 * mid[i] + 0.1 * (roll[i] - 0.5) + g * 0.04); c = mix(c, [246, 246, 246], scr[i] * 0.4); c = mix(c, [148, 98, 66], clamp(r * 0.62 + s * 0.6)); return [...c, 0.6 + 0.05 * (roll[i] - 0.5) + 0.14 * (dents[i] - 0.5) - scr[i] * 0.05 + r * 0.05 * bloom[i] + s * 0.05, 0.34 + 0.24 * mid[i] + 0.08 * (roll[i] - 0.5) + r * 0.4 + s * 0.3]; });
}
/** Rusted right over: scale coming off in leaves, pits under it. */
function rust(n) {
  const a = noise(n, 5, 5, 6, 81, 0.58), b = noise(n, 34, 34, 5, 82, 0.6), leaf = noise(n, 11, 11, 5, 83, 0.6), pits = cells(n, 80, 84), run = runs(n, noise(n, 50, 6, 3, 85).map((v) => ramp(0.64, 0.8, v)), 0.996), TONES = [[96, 70, 58], [150, 104, 76], [198, 142, 100], [224, 172, 124], [238, 200, 156]];
  return paint(n, (i, x, y) => { const g = hash(x, y, 10) - 0.5, off = ramp(0.52, 0.535, leaf[i]), lip = ramp(0.495, 0.52, leaf[i]) * (1 - off), pit = ramp(0.36, 0.08, pits.d[i]) * (pits.id[i] > 0.6 ? 1 : 0); let c = pick(TONES, 0.2 + 0.75 * (a[i] * 0.45 + b[i] * 0.55) - off * 0.22); c = times(c, 0.95 + g * 0.16 - pit * 0.3 * off + lip * 0.18); c = mix(c, [86, 58, 46], run[i] * 0.34); return [...c, 0.62 + 0.2 * (b[i] - 0.5) - off * 0.13 - pit * off * 0.12 + g * 0.02, 0.95 - lip * 0.12]; });
}
function rubber(n) {
  const mid = noise(n, 7, 7, 5, 91), fine = noise(n, 300, 300, 1, 92), check = cells(n, 34, 93), scr = lines(n, 94, 40, { length: 0.1, width: 0.9 });
  return paint(n, (i, x, y) => { const g = hash(x, y, 11) - 0.5, crack = ramp(0.05, 0.01, check.edge[i]) * ramp(0.5, 0.7, mid[i]); const c = mix(times([222, 220, 214], 0.8 + 0.22 * mid[i] + g * 0.05 - crack * 0.4), [255, 248, 236], scr[i] * 0.4); return [...c, 0.6 + 0.08 * (fine[i] - 0.5) + 0.06 * mid[i] - crack * 0.18, 0.82 + 0.12 * (mid[i] - 0.5)]; });
}
/** Sheet iron in waves, galvanized once: its crystals still show between the streaks. */
function corrugated(n) {
  const spang = cells(n, 44, 101), mid = noise(n, 5, 5, 5, 102), bloom = noise(n, 9, 5, 6, 103, 0.62), W = 10, dent = noise(n, 5, 5, 3, 104), src = bloom.map((v, i) => { const y = Math.floor(i / n) / n; return ramp(0.66, 0.74, v + (y < 0.04 || y > 0.98 ? 0.14 : 0)); }), run = runs(n, src, 0.9955);
  return paint(n, (i, x, y, u, v) => {
    const w = 0.5 + 0.5 * Math.cos(u * W * TAU), r = clamp(src[i] + run[i] * 0.6), g = hash(x, y, 12) - 0.5, lap = v < 0.012 ? 1 : 0; let sx = wrap(u * W + 0.5, 2) - 0.5, sy = wrap(v + 0.03, 0.5) - 0.06; const sd = Math.hypot(sx / W, sy) / 0.0075, screw = sd < 1 ? Math.sqrt(1 - sd * sd) : 0, ring = sd >= 1 && sd < 1.7 ? 1 : 0;
    let c = times([176, 180, 182], 0.76 + 0.12 * (spang.id[i] - 0.5) + 0.2 * mid[i] + 0.1 * w + g * 0.04); c = mix(c, times(pick(RUST, 0.35 + 0.6 * bloom[i]), 1.1), r * 0.86); if (screw) c = times([150, 146, 140], 0.7 + 0.4 * screw); else if (ring) c = times(c, 0.55); if (lap) c = times(c, 0.35); c = times(c, 0.7 + 0.3 * ramp(0, 0.35, w)); return [...c, 0.12 + 0.62 * w + 0.1 * (dent[i] - 0.5) + screw * 0.2 - lap * 0.1 + r * 0.02 * bloom[i], 0.42 + 0.14 * spang.id[i] + r * 0.48];
  });
}
/** Tread plate: raised lozenges, bright where boots have been. */
function plate(n) {
  const mid = noise(n, 6, 6, 5, 111), bloom = noise(n, 8, 8, 6, 112, 0.62), fine = noise(n, 200, 200, 2, 113), scr = lines(n, 114, 50, { length: 0.14, width: 0.8, wobble: 0.05 }), N = 14;
  return paint(n, (i, x, y, u, v) => {
    const f = u * N, k = v * N, a = Math.floor(f), b = Math.floor(k), p = f - a - 0.5, q = k - b - 0.5, s = (a + b) % 2 ? 1 : -1, L = (p + s * q) * Math.SQRT1_2, M = (p - s * q) * Math.SQRT1_2, d = 1 - Math.abs(M) / (0.105 * Math.sqrt(Math.max(0, 1 - (L / 0.47) ** 2)) + 1e-4), up = Math.abs(L) < 0.47 ? ramp(0, 0.6, d) : 0, g = hash(x, y, 13) - 0.5, r = ramp(0.56, 0.7, bloom[i]) * (1 - up * 0.75), worn = up * ramp(0.35, 0.65, mid[i]);
    let c = times([128, 130, 134], 0.72 + 0.3 * mid[i] + g * 0.06); c = mix(c, [206, 208, 210], worn * 0.7 + scr[i] * 0.3); c = mix(c, pick(RUST, 0.3 + 0.6 * bloom[i]), r * 0.8); if (!up) c = times(c, 0.86); return [...c, 0.4 + 0.42 * up + 0.05 * (fine[i] - 0.5) - scr[i] * 0.05, 0.56 - worn * 0.24 + r * 0.38];
  });
}
/** Bar grating, over the dark. */
function grate(n) {
  const mid = noise(n, 6, 6, 5, 121), bloom = noise(n, 12, 12, 5, 122, 0.6), N = 24, M = 8;
  return paint(n, (i, x, y, u, v) => { const a = Math.abs(wrap(u * N, 1) - 0.5) * 2, b = Math.abs(wrap(v * M, 1) - 0.5) * 2, bar = ramp(0.68, 0.76, a), rod = ramp(0.86, 0.92, b), on = Math.max(bar, rod), g = hash(x, y, 14) - 0.5, r = ramp(0.52, 0.68, bloom[i]); let c = mix(times([150, 152, 154], 0.7 + 0.4 * mid[i] + g * 0.06), times(pick(RUST, 0.3 + 0.7 * bloom[i]), 1.05), r * 0.8); c = mix([10, 9, 8], times(c, bar > rod ? 1 : 0.7), on); return [...c, on * (bar > 0.5 ? 0.9 : 0.72) + 0.03 * mid[i], lerp(1, 0.5 + r * 0.4, on)]; });
}
/** Wood seen along the grain (it runs along u): `rings` lines of growth to the tile, bent round `knots`. */
function figure(n, seed, rings, knots) {
  const r = prng(seed), K = Array.from({ length: knots }, () => [r(), r(), 0.012 + r() * 0.016]), slow = noise(n, 2, 7, 3, seed + 1), pore = noise(n, 16, 330, 2, seed + 2), fiber = noise(n, 5, 120, 3, seed + 3), ring = new Float32Array(n * n), knot = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, u = x / n, v = y / n; let at = v * rings + (slow[i] - 0.5) * 5, near = 0; for (const [a, b, s] of K) { let dx = u - a, dy = v - b; dx -= Math.round(dx); dy -= Math.round(dy); const d = Math.hypot(dx * 0.42, dy) / s; if (d < 6) { const pull = Math.exp(-d * 0.75); at += Math.sign(dy) * pull * 1.6 * (rings / 14); if (d < 1.25) near = Math.max(near, 1 - d / 1.25); } } const f = wrap(at, 1); ring[i] = f < 0.78 ? f / 0.78 : 1 - (f - 0.78) / 0.22; knot[i] = near; }
  return { ring, knot, pore, fiber, slow };
}
/** A sawn or hewn timber that has stood outdoors, pale to take a color: silvered, checked along the grain. */
function timber(n) {
  const F = figure(n, 131, 13, 4), mid = noise(n, 4, 9, 4, 132), check = checks(n, 133, 22, 0.42, 1.9), fine = checks(n, 134, 110, 0.16, 0.7);
  return paint(n, (i, x, y) => { const g = hash(x, y, 15) - 0.5, late = F.ring[i] ** 2.2, k = F.knot[i], cr = Math.max(check[i], fine[i] * 0.6); let c = mix([222, 206, 180], [152, 124, 94], late * 0.62); c = times(c, 0.84 + 0.26 * (F.fiber[i] - 0.3) + 0.2 * (F.pore[i] - 0.5) + g * 0.04); c = mix(c, [186, 182, 174], ramp(0.45, 0.75, mid[i]) * 0.5); c = mix(c, [82, 54, 36], ramp(0, 0.6, k) * 0.75); c = times(c, 1 - cr * 0.78); return [...c, 0.62 + 0.14 * late + 0.12 * (F.fiber[i] - 0.5) + 0.06 * (F.pore[i] - 0.5) - cr * 0.5 + ramp(0, 0.5, k) * 0.05, 0.86 - late * 0.06]; });
}
/** Boards laid side by side (they run along u), each from another tree, nailed down. */
function planks(n) {
  const B = 7, figs = [figure(n, 141, 34, 6), figure(n, 151, 26, 5), figure(n, 161, 42, 4)], mid = noise(n, 5, 5, 5, 142), wx = noise(n, 6, 30, 2, 143), scuff = lines(n, 144, 50, { length: 0.1, width: 1 }), split = checks(n, 145, 16, 0.2, 1.3), butt = Array.from({ length: B }, (_, b) => hash(b, 3, 146));
  return paint(n, (i, x, y, u, v) => {
    const f = v * B, b = Math.floor(f) % B, t = f - Math.floor(f), F = figs[b % 3], shift = Math.floor(butt[b] * n), j = y * n + (x + shift) % n, id = hash(b, 9, 147), edge = Math.min(t, 1 - t) - 0.018 - (wx[i] - 0.5) * 0.02, along = wrap(u - butt[b] + 0.5, 1) - 0.5, gap = ramp(0.03, 0, edge) + ramp(0.0022, 0.0008, Math.abs(along)), on = 1 - clamp(gap), late = F.ring[j] ** 2, k = F.knot[j];
    const nx = Math.abs(Math.abs(along) - 0.016), ny = Math.min(Math.abs(t - 0.22), Math.abs(t - 0.78)) / B, nd = Math.hypot(nx, ny) / 0.0034, nail = nd < 1 ? 1 : 0, halo = ramp(5, 1, nd); let c = mix([188, 160, 122], [118, 84, 54], late * 0.6); c = times(c, 0.74 + 0.34 * id + 0.24 * (F.fiber[j] - 0.5) + 0.16 * (F.pore[j] - 0.5) + (hash(x, y, 16) - 0.5) * 0.04); c = mix(c, [142, 134, 122], ramp(0.42, 0.72, mid[i]) * 0.55); c = mix(c, [58, 36, 24], ramp(0, 0.6, k) * 0.8); c = mix(c, [206, 186, 156], scuff[i] * 0.3); c = mix(c, [64, 48, 38], halo * 0.45); if (nail) c = [70, 64, 60]; c = times(c, 1 - split[i] * 0.75);
    c = mix([14, 11, 9], c, on); return [...c, on * (0.7 + 0.08 * (id - 0.5) + 0.07 * late + 0.08 * (F.fiber[j] - 0.5) - nail * 0.08 - split[i] * 0.3 + ramp(0.12, 0, edge) * -0.05), 0.82 - ramp(0.5, 0.7, mid[i]) * 0.06 + (nail ? -0.3 : 0)];
  });
}
/** A sheet peeled off a log: broad flames of grain, football-shaped patches where the knots were. */
function plywood(n) {
  const slow = noise(n, 1, 3, 3, 171), fiber = noise(n, 6, 260, 2, 172), mid = noise(n, 4, 4, 5, 173), r = prng(174), patch = Array.from({ length: 5 }, () => [r(), r()]), damp = noise(n, 3, 3, 5, 175);
  return paint(n, (i, x, y, u, v) => { let f = wrap(v * 5 + slow[i] * 9, 1), late = f < 0.7 ? f / 0.7 : 1 - (f - 0.7) / 0.3, cut = 0, on = 0; for (const [a, b] of patch) { const dx = Math.abs(wrap(u - a + 0.5, 1) - 0.5) / 0.045, dy = Math.abs(wrap(v - b + 0.5, 1) - 0.5) / 0.014, d = dx * dx + dy; if (d < 1) { on = 1; cut = Math.max(cut, ramp(0.86, 0.97, d)); } } if (on) late = 0.3 + 0.2 * fiber[i]; let c = mix([214, 182, 136], [176, 132, 84], late * 0.55); c = times(c, 0.86 + 0.22 * (fiber[i] - 0.4) + 0.14 * (mid[i] - 0.5)); c = mix(c, [132, 112, 88], ramp(0.52, 0.7, damp[i]) * 0.4); c = times(c, 1 - cut * 0.5); return [...c, 0.62 + 0.1 * (fiber[i] - 0.5) + 0.04 * late - cut * 0.2, 0.84]; });
}
/** Corrugated board: its flutes just showing, scuffed at random, taped once along the middle (which runs along u), damp in places. */
function cardboard(n) {
  const flute = noise(n, 3, 170, 1, 261), pulp = noise(n, 90, 260, 2, 262), mid = noise(n, 5, 5, 5, 263), damp = noise(n, 3, 3, 5, 264), scr = lines(n, 265, 44, { length: 0.13, width: 1, wobble: 0.08 }), fleck = cells(n, 120, 266), crease = lines(n, 267, 7, { length: 0.3, width: 3, wobble: 0.1 }), wr = noise(n, 60, 8, 3, 268);
  return paint(n, (i, x, y, u, v) => { const g = hash(x, y, 23) - 0.5, tape = ramp(0.034, 0.0325, Math.abs(v - 0.5)), edge = tape * ramp(0.029, 0.0325, Math.abs(v - 0.5)); let c = times([186, 146, 102], 0.86 + 0.16 * (pulp[i] - 0.5) + 0.1 * (flute[i] - 0.5) + 0.18 * (mid[i] - 0.4) + g * 0.04); if (fleck.d[i] < 0.13 && fleck.id[i] > 0.7) c = times(c, 0.8); c = mix(c, [214, 182, 142], scr[i] * 0.45); c = mix(c, [124, 92, 62], ramp(0.56, 0.7, damp[i]) * 0.42); c = times(c, 1 - crease[i] * 0.2); if (tape) c = mix(c, times([170, 120, 66], 0.9 + 0.3 * wr[i] - edge * 0.25), tape * 0.9); return [...c, 0.6 + 0.07 * (flute[i] - 0.5) + 0.05 * (pulp[i] - 0.5) - crease[i] * 0.2 + tape * (0.05 + 0.06 * (wr[i] - 0.5)), lerp(0.9, 0.34 + 0.2 * wr[i], tape)]; });
}
/** Threads over and under, `per` to the tile; pale, to be dyed. */
function weave(n, per, seed, { slub = 0.35, wrinkle = 0.3, stain = 0.4, fade = 0.2 } = {}) {
  const a = noise(n, per, 9, 1, seed), b = noise(n, 9, per, 1, seed + 1), fold = noise(n, 3, 4, 4, seed + 2), big = noise(n, 4, 4, 5, seed + 3), crease = lines(n, seed + 4, 14, { length: 0.45, width: 5, wobble: 0.12 }), P = Math.PI * per;
  return paint(n, (i, x, y, u, v) => { const s = Math.sin(u * P * 2), t = Math.sin(v * P * 2), w = Math.cos(u * P) * Math.cos(v * P) > 0 ? 1 : 0, up = w ? Math.abs(Math.cos(u * P)) : Math.abs(Math.cos(v * P)), thread = w ? a[i] : b[i]; void s; void t; let c = times([226, 222, 212], 0.74 + 0.2 * up + slub * 0.4 * (thread - 0.5) + fade * (fold[i] - 0.5) + (hash(x, y, 17) - 0.5) * 0.05 - crease[i] * 0.05); c = mix(c, [128, 112, 88], ramp(0.55, 0.78, big[i]) * stain * 0.6); return [...c, 0.45 + 0.09 * up + 0.05 * thread + wrinkle * 0.7 * (fold[i] - 0.5) + crease[i] * wrinkle * 0.12, 0.95]; });
}
/** Sheet metal in riveted panels, painted: tanks, trailers and machines. */
function hull(n) {
  const F = flaking(n, 201, 0.33), mid = noise(n, 5, 5, 5, 202), dent = noise(n, 7, 7, 2, 203), grime = runs(n, noise(n, 60, 5, 3, 204).map((v) => ramp(0.64, 0.8, v)), 0.997), scr = lines(n, 205, 50, { length: 0.12, width: 0.9, wobble: 0.05 }), rusty = noise(n, 40, 40, 4, 206), N = 2;
  return paint(n, (i, x, y, u, v) => {
    const p = wrap(u * N + (Math.floor(v * N) % 2) * 0.5, 1), q = wrap(v * N, 1), ex = Math.min(p, 1 - p) / N, ey = Math.min(q, 1 - q) / N, e = Math.min(ex, ey), seam = ramp(0.0022, 0.0012, e), R = 24, rx = Math.abs(wrap(p * R, 1) - 0.5) / (R * N), ry = Math.abs(wrap(q * R, 1) - 0.5) / (R * N), d = Math.min(Math.hypot(rx, ey - 0.011), Math.hypot(ry, ex - 0.011)) / 0.0036, rivet = d < 1 ? Math.sqrt(1 - d * d) : 0, foot = d >= 1 && d < 1.6 ? 1 : 0, id = hash(Math.floor(u * N + (Math.floor(v * N) % 2) * 0.5) % N, Math.floor(v * N), 207);
    let c = times([196, 198, 198], 0.84 + 0.12 * (id - 0.5) + 0.2 * (mid[i] - 0.4) + (hash(x, y, 18) - 0.5) * 0.03); c = mix(c, [98, 88, 76], grime[i] * 0.42); c = mix(c, [150, 92, 58], F.run[i] * 0.4); c = mix(c, [226, 226, 224], scr[i] * 0.4 + rivet * 0.12); c = mix(c, pick(RUST, rusty[i]).map((k) => k * 1.15), F.bare[i]); c = times(c, 1 - seam * 0.75 - foot * 0.3); return [...c, 0.55 + 0.16 * (dent[i] - 0.5) + rivet * 0.2 - seam * 0.3 - F.bare[i] * 0.03 + 0.03 * (id - 0.5), lerp(0.44 + 0.16 * mid[i] + grime[i] * 0.2, 0.92, F.bare[i])];
  });
}
function marble(n) {
  const a = noise(n, 3, 3, 6, 211), b = noise(n, 5, 5, 5, 212), c0 = noise(n, 2, 2, 5, 213), scr = lines(n, 214, 40, { length: 0.1, width: 0.7, wobble: 0.05 }), N = 3;
  return paint(n, (i, x, y, u, v) => { const vein = (f, w) => ramp(w, 0, Math.abs(f - 0.5)), k = clamp(vein(a[i], 0.02) * 0.8 + vein(b[i], 0.012) * 0.45 + vein(c0[i], 0.05) * 0.3), p = wrap(u * N, 1), q = wrap(v * N, 1), j = ramp(0.006, 0.003, Math.min(p, 1 - p, q, 1 - q)), id = hash(Math.floor(u * N), Math.floor(v * N), 215); let c = times([222, 218, 210], 0.86 + 0.12 * c0[i] + 0.07 * (id - 0.5)); c = mix(c, [112, 110, 112], k * 0.75); c = mix(c, [150, 146, 140], scr[i] * 0.3); c = mix(c, [74, 70, 64], j); return [...c, 0.6 - j * 0.2 - scr[i] * 0.02 + 0.02 * (id - 0.5), 0.2 + 0.2 * b[i] + scr[i] * 0.3 + j * 0.6]; });
}
/** Stones pressed into the ground, in three sizes: how high they stand, and which each is. */
function stones(n, sizes, seed) { const h = new Float32Array(n * n), id = new Float32Array(n * n), shade = new Float32Array(n * n); sizes.forEach(([g, share, tall], s) => { const C = cells(n, g, seed + s * 31, 0.75), lobes = noise(n, g * 2, g * 2, 2, seed + s * 31 + 5); for (let i = 0; i < h.length; i++) { if (C.id[i] > share) continue; const R = 0.24 + 0.16 * wrap(C.id[i] * 97, 1), d = C.d[i] / (R * (0.75 + 0.5 * lobes[i])), up = d < 1 ? tall * Math.sqrt(1 - d * d) ** 0.8 : 0; if (up > h[i]) { h[i] = up; id[i] = wrap(C.id[i] * 413, 1); } if (d >= 1 && d < 1.45) shade[i] = Math.max(shade[i], 1 - (d - 1) / 0.45); } }); return { h, id, shade }; }
const PEBBLES = [[96, 84, 70], [132, 120, 104], [112, 104, 96], [150, 138, 118], [88, 80, 74]];
function dirt(n) {
  const S = stones(n, [[18, 0.12, 0.3], [40, 0.2, 0.2], [90, 0.3, 0.1]], 221), big = noise(n, 3, 3, 5, 222), clod = noise(n, 34, 34, 5, 223, 0.6), fine = noise(n, 240, 240, 2, 224), crack = cells(n, 11, 225), straw = lines(n, 226, 70, { length: 0.028, width: 0.9, wobble: 0.06 });
  return paint(n, (i, x, y) => { const g = hash(x, y, 19) - 0.5, on = S.h[i] > 0 ? 1 : 0, cr = ramp(0.05, 0.012, crack.edge[i]) * ramp(0.5, 0.62, big[i]) * (1 - on), tone = 0.62 + 0.34 * clod[i] + 0.22 * big[i] + 0.2 * (fine[i] - 0.5) + g * 0.12; let c = times(mix([128, 100, 72], [104, 82, 62], big[i]), tone); if (on) c = times(pick(PEBBLES, S.id[i]), 0.66 + S.h[i] * 1.5 + g * 0.1); else { c = times(c, 1 - S.shade[i] * 0.42 - cr * 0.6); c = mix(c, [176, 154, 108], straw[i] * 0.7); } return [...c, 0.36 + 0.22 * clod[i] + 0.12 * big[i] + 0.05 * fine[i] + S.h[i] * 0.9 - cr * 0.18 + straw[i] * 0.04, 0.97 - on * 0.1]; });
}
/** Churned and wet: it stands in ridges, with water in what is lowest. */
function mud(n) {
  const churn = noise(n, 9, 9, 5, 231, 0.56), ridge = noise(n, 15, 15, 4, 232), big = noise(n, 3, 3, 4, 233), S = stones(n, [[26, 0.1, 0.16], [60, 0.16, 0.09]], 234), fine = noise(n, 200, 200, 2, 235);
  return paint(n, (i, x, y) => { const r = 1 - Math.abs(ridge[i] * 2 - 1), h = 0.5 * churn[i] + 0.22 * r + 0.28 * big[i], wet = ramp(0.485, 0.43, h), pool = ramp(0.435, 0.415, h), g = hash(x, y, 20) - 0.5; let c = times([112, 88, 64], 0.5 + 0.75 * h + 0.16 * (fine[i] - 0.5) + g * 0.07); if (S.h[i] > 0) c = times(pick(PEBBLES, S.id[i]), 0.6 + S.h[i] * 2); c = times(c, 1 - wet * 0.42); c = mix(c, [52, 44, 36], pool * 0.7); return [...c, lerp(0.1 + h * 0.9 + S.h[i] * 0.6 + 0.03 * fine[i], 0.485, pool), lerp(0.86 - wet * 0.42, 0.08, pool)]; });
}
/** Old snow: wind crust, small drifts across it, a glitter of ice, dirt where it has been walked. */
function snow(n) {
  const drift = noise(n, 3, 7, 4, 241), crust = noise(n, 22, 22, 4, 242, 0.55), fine = noise(n, 260, 260, 2, 243), lumps = stones(n, [[30, 0.1, 0.16], [70, 0.14, 0.08]], 244), big = noise(n, 3, 3, 4, 245);
  return paint(n, (i, x, y) => { const g = hash(x, y, 21), h = 0.45 * drift[i] + 0.2 * crust[i], low = ramp(0.36, 0.24, h), sparkle = g > 0.9965 ? 1 : 0; let c = mix([238, 243, 250], [196, 210, 230], low * 0.5 + 0.2 * (1 - crust[i])); c = times(c, 0.93 + 0.08 * fine[i] + 0.06 * lumps.h[i] - lumps.shade[i] * 0.07 + (g - 0.5) * 0.02); c = mix(c, [206, 200, 190], ramp(0.62, 0.8, big[i]) * 0.3); if (sparkle) c = [255, 255, 255]; return [...c, 0.2 + h + 0.05 * fine[i] + lumps.h[i] * 0.5, sparkle ? 0.12 : 0.7 + 0.16 * crust[i]]; });
}
/** Bark in long plates with the splits between them (it runs along u, as timber does), pale to take a color. */
function bark(n) {
  const w = noise(n, 5, 9, 3, 251), P = cells(n, 7, 252, 0.95, 22), S = cells(n, 22, 253, 0.95, 60), fine = noise(n, 40, 180, 3, 254), mid = noise(n, 5, 5, 4, 255), moss = noise(n, 5, 5, 5, 256);
  return paint(n, (i, x, y) => { const j = wrap(y + Math.round((w[i] - 0.5) * n * 0.09), n) * n + x, deep = ramp(0.15, 0.0, P.edge[j]), step = ramp(0.12, 0.02, S.edge[j]) * 0.45, h = (1 - deep) * (0.6 + 0.22 * P.id[j] + 0.1 * S.id[j]) - step * 0.2 + 0.12 * (fine[i] - 0.5); let c = times(mix([206, 190, 170], [168, 148, 126], P.id[j]), 0.56 + 0.52 * h + 0.24 * (fine[i] - 0.5) + 0.2 * (mid[i] - 0.5) + (hash(x, y, 22) - 0.5) * 0.06); c = times(c, 1 - deep * 0.62 - step * 0.35); c = mix(c, [150, 160, 128], ramp(0.6, 0.76, moss[i]) * 0.45 * (1 - deep)); return [...c, clamp(0.12 + h * 0.85), 0.95]; });
}

/** Cracks as things crack: along the edges of plates that wander, wide here, closed there, and only where `where` says. `width` in shares of a tile. */
function breaks(n, g, seed, width, where) {
  const wx = noise(n, g * 2, g * 2, 6, seed + 1, 0.42), wy = noise(n, g * 2, g * 2, 6, seed + 2, 0.42), thick = noise(n, g * 4, g * 4, 3, seed + 3), out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, w = where ? where[i] : 1; if (w <= 0) continue; const u = x / n * g + (wx[i] - 0.5) * 0.7, v = y / n * g + (wy[i] - 0.5) * 0.7, I = Math.floor(u), J = Math.floor(v), P = []; let a = 9, ax = 0, ay = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const A = wrap(I + p, g), B = wrap(J + q, g), X = I + p + 0.5 + (hash(A, B, seed) - 0.5) * 0.9 - u, Y = J + q + 0.5 + (hash(A, B, seed + 7) - 0.5) * 0.9 - v, r = X * X + Y * Y; P.push([X, Y]); if (r < a) { a = r; ax = X; ay = Y; } }
    let e = 9; for (const [X, Y] of P) { const dx = X - ax, dy = Y - ay, l = Math.hypot(dx, dy); if (l > 1e-6) e = Math.min(e, ((X + ax) * dx + (Y + ay) * dy) / (2 * l)); }
    const W = width * g * (0.35 + 1.3 * thick[i]) * w; out[i] = ramp(W + 0.7 * g / n, W - 0.7 * g / n, e) * ramp(0, 0.25, w);
  }
  return out;
}
/** Concrete out of its forms: the ghosts of the boards, holes where air was caught, what the rain has washed down it, hairlines, and spalls with the stones showing. */
function concrete(n) {
  const big = noise(n, 3, 3, 6, 301, 0.55), mid = noise(n, 14, 14, 5, 302, 0.6), fine = noise(n, 200, 200, 2, 303), air = cells(n, 70, 304), pin = cells(n, 190, 305), lift = noise(n, 2, 26, 3, 306), wash = runs(n, noise(n, 90, 5, 3, 307).map((v) => ramp(0.62, 0.82, v)), 0.9982), stoneAt = cells(n, 96, 308), spall = noise(n, 6, 6, 6, 309, 0.6), crack = breaks(n, 2, 310, 0.0008, noise(n, 3, 3, 4, 311).map((v) => ramp(0.5, 0.62, v)));
  return paint(n, (i, x, y) => {
    const g = hash(x, y, 24) - 0.5, off = ramp(0.665, 0.68, spall[i]), lip = ramp(0.655, 0.668, spall[i]) * (1 - off), hole = ramp(0.2, 0.07, air.d[i] / (0.45 + air.id[i])) * (air.id[i] > 0.93 ? 1 : 0), pit = ramp(0.3, 0.1, pin.d[i]) * (pin.id[i] > 0.86 ? 0.7 : 0), rock = ramp(0.52, 0.3, stoneAt.d[i]);
    let c = times(mix([164, 160, 152], [146, 141, 132], mid[i]), 0.86 + 0.24 * (big[i] - 0.2) + 0.14 * (lift[i] - 0.5) + 0.1 * (fine[i] - 0.5) + g * 0.07); c = mix(c, [104, 98, 88], wash[i] * 0.34); c = mix(c, [188, 184, 176], ramp(0.56, 0.74, lift[i]) * 0.22);
    if (off > 0) c = mix(c, times(mix([128, 120, 108], pick(PEBBLES, stoneAt.id[i]), rock), 0.86 + g * 0.16 + 0.2 * (fine[i] - 0.5)), off); c = times(c, (1 - hole * 0.62) * (1 - pit * 0.3) * (1 - crack[i] * 0.72) * (1 - lip * 0.12));
    return [...c, 0.8 + 0.05 * (lift[i] - 0.5) + 0.05 * (mid[i] - 0.5) + 0.03 * (fine[i] - 0.5) - off * (0.34 - rock * 0.2) - hole * 0.3 - pit * 0.1 - crack[i] * 0.4, 0.86 + 0.1 * (mid[i] - 0.5) + off * 0.08 - wash[i] * 0.06];
  });
}
/** A floor that was troweled and has been walked on since: polished in the lanes, dusty beside them, with its scuffs and hairlines. */
function slab(n) {
  const big = noise(n, 2, 2, 6, 321, 0.55), cloud = noise(n, 9, 9, 6, 322, 0.62), fine = noise(n, 240, 240, 2, 323), arcs = lines(n, 324, 90, { length: 0.16, width: 0.8, wobble: 0.03 }), pin = cells(n, 120, 325), crack = breaks(n, 2, 326, 0.0007, noise(n, 2, 2, 4, 327).map((v) => ramp(0.5, 0.6, v))), spill = noise(n, 5, 5, 6, 328, 0.58);
  return paint(n, (i, x, y) => { const g = hash(x, y, 25) - 0.5, pit = ramp(0.26, 0.1, pin.d[i]) * (pin.id[i] > 0.93 ? 1 : 0), wet = ramp(0.62, 0.72, spill[i]); let c = times([158, 155, 148], 0.8 + 0.22 * big[i] + 0.2 * (cloud[i] - 0.4) + 0.06 * (fine[i] - 0.5) + g * 0.04); c = mix(c, [92, 86, 76], wet * 0.26); c = mix(c, [186, 182, 174], arcs[i] * 0.24); c = times(c, (1 - pit * 0.4) * (1 - crack[i] * 0.7)); return [...c, 0.8 + 0.06 * (cloud[i] - 0.5) + 0.02 * (fine[i] - 0.5) - arcs[i] * 0.03 - pit * 0.2 - crack[i] * 0.45, 0.6 + 0.3 * (cloud[i] - 0.3) - wet * 0.16 + arcs[i] * 0.08]; });
}
/** A road that has had its winters: its stones worn bare in the binder, its skin cracked like a dry lake bed, and dust in the cracks. */
function asphalt(n) {
  const A = cells(n, 150, 331, 0.95), B = cells(n, 74, 332, 0.95), big = noise(n, 3, 3, 6, 333, 0.55), mid = noise(n, 16, 16, 5, 334, 0.6), bad = noise(n, 3, 3, 4, 335), net = breaks(n, 9, 336, 0.0016, bad.map((v) => ramp(0.42, 0.54, v))), long = breaks(n, 2, 337, 0.0022, noise(n, 3, 3, 3, 338).map((v) => ramp(0.4, 0.55, v))), GRIT = [[70, 68, 66], [98, 94, 88], [126, 120, 110], [84, 82, 84], [146, 140, 130]];
  return paint(n, (i, x, y) => {
    const g = hash(x, y, 26) - 0.5, a = ramp(0.48, 0.22, A.d[i]), b = ramp(0.42, 0.24, B.d[i]) * (B.id[i] > 0.6 ? 1 : 0), worn = 0.35 + 0.65 * ramp(0.35, 0.65, mid[i]), up = Math.max(a * 0.8, b), stoneC = pick(GRIT, b > a * 0.8 ? wrap(B.id[i] * 13, 1) : A.id[i]), k = Math.max(net[i] * 0.85, long[i]);
    let c = times([58, 57, 57], 0.84 + 0.3 * (mid[i] - 0.4) + g * 0.16); c = mix(c, times(stoneC, 0.72 + 0.4 * up), up * worn * 0.78); c = times(c, 0.84 + 0.34 * (big[i] - 0.1)); c = mix(c, [118, 108, 94], ramp(0.52, 0.76, big[i]) * 0.2); c = mix(c, times([40, 36, 32], 1 + g * 0.3), k); return [...c, 0.62 + 0.2 * up * worn + 0.08 * (mid[i] - 0.5) - k * 0.5 + g * 0.02, 0.88 - up * worn * 0.14 + k * 0.1];
  });
}
/** Loose stone, three sizes of it, packed. */
function gravel(n) {
  const L = [[30, 341], [58, 342], [110, 343]].map(([g, s]) => cells(n, g, s, 0.95)), lobe = noise(n, 90, 90, 3, 344), big = noise(n, 3, 3, 5, 345), fine = noise(n, 260, 260, 2, 346), TONES = [[122, 114, 102], [150, 142, 130], [104, 100, 96], [168, 158, 142], [132, 118, 100], [92, 88, 84]];
  return paint(n, (i, x, y) => { const g = hash(x, y, 27) - 0.5; let h = 0.04, c = times([74, 66, 56], 0.7 + 0.4 * fine[i]); L.forEach((C, s) => { const share = [0.4, 0.75, 1][s]; if (C.id[i] > share) return; const t = Math.min(1, C.edge[i] / 0.42 + (lobe[i] - 0.5) * 0.3); if (t <= 0.04) return; const dome = Math.sqrt(1 - (1 - clamp(t)) ** 2), up = [0.3, 0.16, 0.05][s] + [0.62, 0.42, 0.28][s] * dome * (0.75 + 0.25 * wrap(C.id[i] * 31, 1)); if (up > h) { h = up; c = times(pick(TONES, wrap(C.id[i] * 57, 1)), (0.5 + 0.56 * dome) * (0.9 + 0.24 * (fine[i] - 0.5) + g * 0.08)); } }); c = times(c, 0.84 + 0.3 * big[i]); return [...c, h, 0.88 + 0.08 * (fine[i] - 0.5)]; });
}
/** Small stone setts, laid by hand and driven over since: each with a round top, some low, with grit and moss between them. */
function setts(n) {
  const T = 1.6, C = courses(n, T, 14, 12, 351, 0.012, 0.014), mid = noise(n, 9, 9, 5, 352), fine = noise(n, 230, 230, 2, 353), moss = noise(n, 5, 5, 5, 354, 0.6), pock = cells(n, 130, 355), TONES = [[112, 106, 102], [134, 126, 116], [98, 96, 98], [146, 134, 120], [120, 108, 98]];
  return paint(n, (i, x, y) => { const g = hash(x, y, 28) - 0.5, id = C.id[i], t = clamp(C.inside[i] / 0.024), dome = Math.sqrt(1 - (1 - t) ** 2), on = ramp(0, 0.004, C.inside[i]), low = id > 0.9 ? 0.2 : (id * 9 % 1) * 0.08, pit = ramp(0.34, 0.1, pock.d[i]) * (pock.id[i] > 0.7 ? 1 : 0); let c = times(pick(TONES, id * 17 % 1), 0.6 + 0.34 * dome + 0.2 * (mid[i] - 0.4) + 0.12 * (fine[i] - 0.5) + g * 0.06 - pit * 0.18); const joint = mix(times([84, 74, 60], 0.7 + 0.5 * fine[i]), times([74, 82, 44], 0.7 + 0.5 * fine[i]), ramp(0.48, 0.6, moss[i])); c = mix(joint, c, on); return [...c, lerp(0.14 + 0.08 * fine[i], 0.42 + 0.46 * dome - low + 0.05 * (fine[i] - 0.5) - pit * 0.06, on), 0.92 - on * dome * 0.22]; });
}
/** Grass that nobody waters, trodden: every blade of it laid down one over another, the straw among the green, and the earth where there is none. */
function turf(n) {
  const D = dirt(n), h = new Float32Array(n * n), col = new Float32Array(n * n * 3), live = noise(n, 4, 4, 5, 361), thick = noise(n, 5, 5, 5, 362, 0.6), lay = noise(n, 5, 5, 3, 363), r = prng(364), STRAW = [[150, 128, 78], [178, 156, 104], [126, 104, 64], [196, 178, 128]], GREEN = [[70, 84, 38], [92, 104, 50], [58, 72, 34], [112, 116, 62]];
  for (let i = 0; i < h.length; i++) { h[i] = 0.16 * D.height[i]; for (let k = 0; k < 3; k++) col[3 * i + k] = D.color[4 * i + k] * 0.82; }
  const N = Math.round(52000 * (n / 1024) ** 2 * 1.0);
  for (let b = 0; b < N; b++) {
    const x0 = r() * n, y0 = r() * n, at = Math.floor(y0) * n + Math.floor(x0); if (r() > ramp(0.32, 0.5, thick[at]) + 0.05) continue;
    const c = pick(r() < 0.24 + 0.62 * ramp(0.4, 0.62, live[at]) ? GREEN : STRAW, r()), z0 = 0.2 + 0.5 * (b / N) + r() * 0.1, L = n * (0.012 + 0.022 * r()), wide = (0.75 + r() * 0.75) * n / 1024; let a = lay[at] * TAU * 2 + (r() - 0.5) * 3.4, x = x0, y = y0; const bend = (r() - 0.5) * 3 / L;
    for (let s = 0; s < L; s += 0.7) { const t = s / L, W = wide * (1 - t * 0.8), up = z0 + 0.22 * Math.sin(Math.PI * (0.15 + 0.7 * t)), nx = -Math.sin(a), ny = Math.cos(a); for (let q = -W; q <= W; q += 0.6) { const j = wrap(Math.round(y + ny * q), n) * n + wrap(Math.round(x + nx * q), n), z = up - Math.abs(q) / (W + 0.3) * 0.06; if (z > h[j]) { h[j] = z; const k = (0.62 + 0.42 * z + 0.2 * t) * (1 - Math.abs(q) / (W + 1) * 0.35) * (0.9 + 0.2 * live[at]); col[3 * j] = c[0] * k; col[3 * j + 1] = c[1] * k; col[3 * j + 2] = c[2] * k; } } x += Math.cos(a) * 0.7; y += Math.sin(a) * 0.7; a += bend * 0.7; }
  }
  return paint(n, (i) => [col[3 * i], col[3 * i + 1], col[3 * i + 2], h[i], 0.94]);
}
/** Plaster and stucco on a wall: floated by hand, stained from above, fallen away here and there to the lath of brick behind. */
function plaster(n) {
  const B = brick(n), F = noise(n, 5, 5, 6, 371, 0.6), sweep = noise(n, 12, 20, 4, 372), fine = noise(n, 230, 230, 2, 373), big = noise(n, 3, 3, 5, 374), wash = runs(n, noise(n, 80, 5, 3, 375).map((v) => ramp(0.62, 0.8, v)), 0.998), crack = breaks(n, 4, 376, 0.0009, noise(n, 3, 3, 4, 377).map((v) => ramp(0.46, 0.58, v)));
  return paint(n, (i, x, y) => { const g = hash(x, y, 29) - 0.5, off = ramp(0.672, 0.682, F[i]), lip = ramp(0.655, 0.673, F[i]) * (1 - off); let c = times([212, 204, 188], 0.82 + 0.16 * big[i] + 0.12 * (sweep[i] - 0.4) + 0.07 * (fine[i] - 0.5) + g * 0.03); c = mix(c, [116, 104, 86], wash[i] * 0.2); c = times(c, (1 - crack[i] * 0.6) * (1 - lip * 0.1)); c = mix(c, [B.color[4 * i] * 0.92, B.color[4 * i + 1] * 0.92, B.color[4 * i + 2] * 0.92], off); return [...c, lerp(0.86 + 0.08 * (sweep[i] - 0.5) + 0.03 * (fine[i] - 0.5) - crack[i] * 0.3, 0.3 * B.height[i], off), 0.9]; });
}

/** The paint on a machine somebody looks after: hard and even, with the skin of a sprayed coat; chips down to the primer and the steel, scuffs, dust, and rubbed places. */
function enamel(n) {
  const mid = noise(n, 4, 4, 5, 301), peel = noise(n, 210, 210, 2, 302), big = noise(n, 9, 9, 5, 303, 0.6), chip = cells(n, 58, 304, 1), ragged = noise(n, 190, 190, 3, 305), scr = lines(n, 306, 70, { length: 0.07, width: 0.5, wobble: 0.004 }), scuff = lines(n, 307, 20, { length: 0.12, width: 2.2, wobble: 0.004 }), dust = noise(n, 3, 5, 5, 308);
  return paint(n, (i, x, y) => {
    const g = hash(x, y, 30) - 0.5, id = chip.id[i], r = id > 0.9 + 0.09 * (1 - ramp(0.5, 0.66, big[i])) ? 0.1 + 0.3 * wrap(id * 41, 1) * ramp(0.42, 0.64, big[i]) : 0, d = r - chip.d[i] - (ragged[i] - 0.5) * 0.7, off = r ? ramp(0, 0.02, d) : 0, deep = r ? ramp(0.05, 0.075, d) : 0, dusty = ramp(0.5, 0.76, dust[i]);
    let c = times([234, 233, 230], 0.93 + 0.08 * mid[i] + g * 0.012); c = mix(c, [168, 162, 150], dusty * 0.2); c = mix(c, [96, 94, 92], scuff[i] * 0.22); c = mix(c, [250, 250, 248], scr[i] * 0.3); c = mix(c, [142, 122, 108], off); c = mix(c, [92, 86, 82], deep);
    return [...c, 0.7 + 0.035 * (peel[i] - 0.5) - scr[i] * 0.05 - off * 0.2 - deep * 0.12, lerp(0.26 + 0.12 * mid[i] + dusty * 0.24 + scuff[i] * 0.2 + scr[i] * 0.12, 0.7, off)];
  });
}
/** Each: how many meters its tile is, how deep its relief is there (meters from its lowest to its highest), and what paints it. */
export const WORKSITE = Object.freeze({
  brick: { tile: 2.7, deep: 0.012, make: (n) => brick(n, 3) }, block: { tile: 1.2, deep: 0.01, make: block }, stone: { tile: 2, deep: 0.022, make: stone }, marble: { tile: 1.8, deep: 0.003, make: marble },
  paint: { tile: 1.1, deep: 0.0022, make: coat }, enamel: { tile: 1.6, deep: 0.0022, make: enamel }, steel: { tile: 0.8, deep: 0.002, make: steel }, rust: { tile: 0.9, deep: 0.007, make: rust }, rubber: { tile: 0.7, deep: 0.004, make: rubber },
  corrugated: { tile: 0.9, deep: 0.022, make: corrugated }, plate: { tile: 0.7, deep: 0.005, make: plate }, grate: { tile: 0.8, deep: 0.018, make: grate }, hull: { tile: 2.4, deep: 0.012, make: hull },
  timber: { tile: 0.9, deep: 0.009, make: timber }, planks: { tile: 1.05, deep: 0.011, make: planks }, plywood: { tile: 1.8, deep: 0.004, make: plywood }, bark: { tile: 1, deep: 0.03, make: bark },
  cardboard: { tile: 0.8, deep: 0.003, make: cardboard }, canvas: { tile: 0.6, deep: 0.02, make: (n) => weave(n, 128, 181) }, cloth: { tile: 0.36, deep: 0.009, make: (n) => weave(n, 170, 191, { slub: 0.2, wrinkle: 0.26, stain: 0.16, fade: 0.14 }) },
  concrete: { tile: 3, deep: 0.012, make: concrete }, slab: { tile: 3, deep: 0.004, make: slab }, plaster: { tile: 2.4, deep: 0.02, make: plaster }, setts: { tile: 1.6, deep: 0.03, make: setts },
  asphalt: { tile: 3, deep: 0.014, make: asphalt }, gravel: { tile: 1.6, deep: 0.035, make: gravel }, turf: { tile: 2.2, deep: 0.05, make: turf },
  dirt: { tile: 2.4, deep: 0.05, make: dirt }, mud: { tile: 2.6, deep: 0.11, make: mud }, snow: { tile: 2.6, deep: 0.07, make: snow },
});
/** The pixels of `name`: `{ size, color, height, rough }`, RGBA, floats (0 to 1) and gray bytes. */
export function paintWorksite(name, { size = 1024 } = {}) { const w = WORKSITE[name]; if (!Object.hasOwn(WORKSITE, name)) throw new Error(`worksite: no surface "${name}" (${Object.keys(WORKSITE).join(', ')})`); return w.make(size); }
/** Which way each pixel of a relief faces, as a normal map's bytes (green up): `height` in `[0, 1]`, `deep` and `tile` in meters. */
export function normalsOf(height, size, deep, tile) {
  const out = new Uint8ClampedArray(size * size * 4), k = deep / tile * size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const a = height[y * size + (x + 1) % size] - height[y * size + (x + size - 1) % size], b = height[((y + 1) % size) * size + x] - height[((y + size - 1) % size) * size + x], X = -a * k, Y = b * k, l = Math.hypot(X, Y, 1), i = 4 * (y * size + x); out[i] = (X / l * 0.5 + 0.5) * 255; out[i + 1] = (Y / l * 0.5 + 0.5) * 255; out[i + 2] = (1 / l * 0.5 + 0.5) * 255; out[i + 3] = 255; }
  return out;
}
const kept = new WeakMap();
/** The three textures of `name`: `{ map, normal, rough }` (its roughness in green, as an ORM map has it), kept for the next that asks. All null without a document. */
export function worksiteTexture(GFX, name, { size = 1024 } = {}) {
  if (!Object.hasOwn(WORKSITE, name)) throw new Error(`worksite: no surface "${name}" (${Object.keys(WORKSITE).join(', ')})`);
  if (typeof document === 'undefined') return { map: null, normal: null, rough: null }; let all = kept.get(GFX); if (!all) kept.set(GFX, all = new Map()); const key = `${name} ${size}`;
  if (!all.has(key)) { const p = paintWorksite(name, { size }), { deep, tile } = WORKSITE[name], orm = new Uint8ClampedArray(size * size * 4); for (let i = 0; i < size * size; i++) { orm[4 * i] = 255; orm[4 * i + 1] = p.rough[i]; orm[4 * i + 2] = 255; orm[4 * i + 3] = 255; } const on = (data, srgb) => { const [c, g] = canvas(size); g.putImageData(new ImageData(data, size, size), 0, 0); return texture(GFX, c, { srgb, wrap: true }); }; all.set(key, { map: on(p.color, true), normal: on(normalsOf(p.height, size, deep, tile), false), rough: on(orm, false) }); }
  return all.get(key);
}
