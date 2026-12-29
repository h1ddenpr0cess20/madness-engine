/**
 * The grove's textures, painted pixel by pixel in plain JavaScript (the same in node and the page): for each kind
 * of tree its bark, a tile that repeats every way (a color map and a relief for its bump), and its foliage, a 2 by 2
 * atlas of what grows at the ends of its twigs, on a clear ground for alpha-tested cards.
 *
 * Bark is grown from noise and cells that repeat seamlessly: the pine's thick plates and their deep fissures, the
 * cherry's glossy skin banded with lenticels, the fukugi's fine furrows, the banyan's smooth pale gray, the
 * Castanopsis' dark seams and its lichen.
 *
 * Foliage is drawn leaf by leaf (needle by needle, flower by flower): each leaf a true outline, shaded across its fold,
 * its midrib and veins paler than its blade, darker at its rim, a gloss where it bends to the light, and a soft shadow
 * thrown on what is under it. Painted in the leaves' own colors. Edges are anti-aliased (the alpha is how much of the
 * pixel is covered) and the clear ground takes the color of the leaves round it, so a mip level that mixes in a clear
 * pixel does not darken a leaf's edge.
 */

/** A seeded random number generator: 0 to 1, the same each time for a seed. */
export function random(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A hex color as [r, g, b], 0 to 1. */
export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ———————————————————————————————————————————————— a sheet to paint on

/** Pixels, color and coverage, painted over one another. */
export class Sheet {
  constructor(w, h = w) {
    this.w = w; this.h = h;
    this.c = new Float32Array(w * h * 3);
    this.a = new Float32Array(w * h);
    this.box = [0, 0, w, h];
    this._scratch = null;
  }

  /** Per-pixel working space for a stroke (left zeroed by whoever used it). */
  scratch() {
    const n = this.w * this.h;
    return (this._scratch ??= { cover: new Float32Array(n), along: new Float32Array(n), across: new Float32Array(n) });
  }

  /** Paints only inside [x0, y0, x1, y1) from now on (a square of an atlas). */
  clip(x0, y0, x1, y1) { this.box = [Math.max(0, x0), Math.max(0, y0), Math.min(this.w, x1), Math.min(this.h, y1)]; }

  /** Lays `rgb` over pixel `i` by `cover`. */
  over(i, rgb, cover) {
    if (cover <= 0) return;
    const A = this.a[i], a = Math.min(1, cover), out = a + A * (1 - a), k = a / out, j = i * 3;
    this.c[j] += (rgb[0] - this.c[j]) * k;
    this.c[j + 1] += (rgb[1] - this.c[j + 1]) * k;
    this.c[j + 2] += (rgb[2] - this.c[j + 2]) * k;
    this.a[i] = out;
  }

  /** Darkens what is painted at pixel `i` by `k` (0 none, 1 black), leaving its coverage: a shadow on it. */
  shade(i, k) {
    if (k <= 0 || this.a[i] <= 0) return;
    const j = i * 3, m = 1 - Math.min(1, k);
    this.c[j] *= m; this.c[j + 1] *= m; this.c[j + 2] *= m;
  }

  /** Runs `fn(x, y, i)` over the pixels of the box [x0, y0, x1, y1] (pixel centers), inside the clip. */
  each(x0, y0, x1, y1, fn) {
    const [cx0, cy0, cx1, cy1] = this.box;
    const ax = Math.max(cx0, Math.floor(x0)), ay = Math.max(cy0, Math.floor(y0));
    const bx = Math.min(cx1, Math.ceil(x1)), by = Math.min(cy1, Math.ceil(y1));
    for (let y = ay; y < by; y++) for (let x = ax; x < bx; x++) fn(x + 0.5, y + 0.5, y * this.w + x);
  }

  /**
   * The pixels as RGBA bytes. A clear pixel takes the color of the painted ones round it (pushed down to coarser and
   * coarser grids and pulled back up), so the mips, which blend clear pixels in, do not draw a dark rim round the
   * leaves.
   */
  rgba({ alphaGain = 1 } = {}) {
    const { w, h } = this, n = w * h;
    // The levels: color times weight, and weight (how much of it is painted), each half the last.
    const levels = [];
    let lw = w, lh = h, C = new Float32Array(n * 3), W = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = this.a[i] > 0.02 ? 1 : 0;
      W[i] = a; C[i * 3] = this.c[i * 3] * a; C[i * 3 + 1] = this.c[i * 3 + 1] * a; C[i * 3 + 2] = this.c[i * 3 + 2] * a;
    }
    levels.push({ w: lw, h: lh, C, W });
    while (lw > 1 && lh > 1) {
      const nw = lw >> 1, nh = lh >> 1, NC = new Float32Array(nw * nh * 3), NW = new Float32Array(nw * nh);
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
        const o = y * nw + x;
        let r = 0, g = 0, b = 0, ws = 0;
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          const i = (y * 2 + dy) * lw + x * 2 + dx;
          r += C[i * 3]; g += C[i * 3 + 1]; b += C[i * 3 + 2]; ws += W[i];
        }
        // Normalized: a coarse texel's color is the average of what is painted under it.
        if (ws > 0) { NC[o * 3] = r / ws; NC[o * 3 + 1] = g / ws; NC[o * 3 + 2] = b / ws; NW[o] = 1; }
      }
      lw = nw; lh = nh; C = NC; W = NW;
      levels.push({ w: lw, h: lh, C, W });
    }
    // Back up: what is unpainted at a level takes the color of the coarser one.
    for (let l = levels.length - 2; l >= 1; l--) {
      const L = levels[l], U = levels[l + 1];
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const o = y * L.w + x;
        if (L.W[o]) continue;
        const u = Math.min(U.h - 1, y >> 1) * U.w + Math.min(U.w - 1, x >> 1);
        L.C[o * 3] = U.C[u * 3]; L.C[o * 3 + 1] = U.C[u * 3 + 1]; L.C[o * 3 + 2] = U.C[u * 3 + 2];
      }
    }
    const up = levels[1];
    const out = new Uint8Array(n * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let r, g, b;
      if (this.a[i] > 0.02) { r = this.c[i * 3]; g = this.c[i * 3 + 1]; b = this.c[i * 3 + 2]; }
      else { const u = Math.min(up.h - 1, y >> 1) * up.w + Math.min(up.w - 1, x >> 1); r = up.C[u * 3]; g = up.C[u * 3 + 1]; b = up.C[u * 3 + 2]; }
      out[i * 4] = Math.round(clamp(r) * 255);
      out[i * 4 + 1] = Math.round(clamp(g) * 255);
      out[i * 4 + 2] = Math.round(clamp(b) * 255);
      out[i * 4 + 3] = Math.round(clamp(this.a[i] * alphaGain) * 255);
    }
    return out;
  }
}

// ———————————————————————————————————————————————— strokes and leaves

/**
 * A stroke along the polyline `pts` (pixels), `width(t)` wide at each place along it (t 0 to 1), colored
 * `color(t, across)` (across -1 to 1, side to side): a twig, a stem, a needle.
 */
export function stroke(S, pts, width, color) {
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = lens.at(-1) || 1, wmax = Math.max(width(0), width(0.5), width(1)) / 2 + 1.5;
  // The coverage of each pixel the stroke touches, the most any of its pieces gives it, then laid once.
  const { cover: best, along: bt, across: bx } = S.scratch();
  const touched = [], W = S.w, [cx0, cy0, cx1, cy1] = S.box;
  for (let k = 0; k + 1 < pts.length; k++) {
    const ax = pts[k][0], ay = pts[k][1], ex = pts[k + 1][0] - ax, ey = pts[k + 1][1] - ay;
    const L2 = ex * ex + ey * ey || 1e-9, l0 = lens[k], dl = lens[k + 1] - lens[k];
    const x0 = Math.max(cx0, Math.floor(Math.min(ax, ax + ex) - wmax)), x1 = Math.min(cx1, Math.ceil(Math.max(ax, ax + ex) + wmax));
    const y0 = Math.max(cy0, Math.floor(Math.min(ay, ay + ey) - wmax)), y1 = Math.min(cy1, Math.ceil(Math.max(ay, ay + ey) + wmax));
    for (let py = y0; py < y1; py++) {
      const y = py + 0.5;
      for (let px = x0; px < x1; px++) {
        const x = px + 0.5, i = py * W + px;
        let u = ((x - ax) * ex + (y - ay) * ey) / L2;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const dx = x - ax - ex * u, dy = y - ay - ey * u, d = Math.sqrt(dx * dx + dy * dy);
        if (d > wmax) continue;
        const t = (l0 + u * dl) / L, half = width(t) / 2;
        // A stroke thinner than a pixel covers that share of it.
        const cover = half < 0.5 ? clamp(half * 2 * (1 - Math.max(0, d - half))) : clamp(half - d + 0.5);
        if (cover <= best[i]) continue;
        if (best[i] === 0) touched.push(i);
        best[i] = cover; bt[i] = t;
        bx[i] = clamp(d / Math.max(half, 0.5)) * (ex * (y - ay) - ey * (x - ax) < 0 ? -1 : 1);
      }
    }
  }
  for (const i of touched) { S.over(i, color(bt[i], bx[i]), best[i]); best[i] = 0; }
}

/**
 * A leaf: from its stalk's end `base` (pixels), along `angle` (radians, canvas y down), `length` long and `width`
 * at its widest; `outline(s)` its half-width along it (s 0 at its base to 1 at its tip, 0 to 1 of the widest);
 * `color(s, t, edge)` its color (t -1 to 1 across it, edge 0 at its rim to 1 inside). A shadow is thrown first, a
 * few pixels down the canvas, on what is under it.
 */
export function leaf(S, base, angle, length, width, outline, color, { shadow = 0.32, drop = [2.5, 3.5] } = {}) {
  const ax = Math.cos(angle), ay = Math.sin(angle), half = width / 2;
  const tipX = base[0] + ax * length, tipY = base[1] + ay * length;
  const pad = half + 4;
  const x0 = Math.min(base[0], tipX) - pad, y0 = Math.min(base[1], tipY) - pad;
  const x1 = Math.max(base[0], tipX) + pad, y1 = Math.max(base[1], tipY) + pad;
  // The outline, tabulated along the leaf.
  const N = 64, widths = new Float32Array(N + 1);
  for (let k = 0; k <= N; k++) widths[k] = outline(k / N) * half;
  const widthAt = (s) => { const f = s * N, k = Math.min(N - 1, Math.floor(f)); return widths[k] + (widths[k + 1] - widths[k]) * (f - k); };
  // How far inside the leaf (pixels) a point is: the rim measured square to the outline, near enough.
  const inside = (s, t) => (s < 0 || s > 1 ? -1 : Math.min(widthAt(s) - Math.abs(t), s * length, (1 - s) * length * 0.6 + 0.4));
  const W = S.w, [cx0, cy0, cx1, cy1] = S.box;
  const span = (lo, hi, a, b) => [Math.max(a, Math.floor(lo)), Math.min(b, Math.ceil(hi))];
  if (shadow > 0) {
    const [sx0, sx1] = span(x0 + drop[0] - 3, x1 + drop[0] + 3, cx0, cx1), [sy0, sy1] = span(y0 + drop[1] - 3, y1 + drop[1] + 3, cy0, cy1);
    for (let py = sy0; py < sy1; py++) for (let px = sx0; px < sx1; px++) {
      const dx = px + 0.5 - drop[0] - base[0], dy = py + 0.5 - drop[1] - base[1];
      const d = inside((dx * ax + dy * ay) / length, -dx * ay + dy * ax);
      if (d > -3) S.shade(py * W + px, shadow * smooth(-3, 2, d));
    }
  }
  const out = [0, 0, 0];
  const [lx0, lx1] = span(x0, x1, cx0, cx1), [ly0, ly1] = span(y0, y1, cy0, cy1);
  for (let py = ly0; py < ly1; py++) for (let px = lx0; px < lx1; px++) {
    const dx = px + 0.5 - base[0], dy = py + 0.5 - base[1];
    const s = (dx * ax + dy * ay) / length, t = -dx * ay + dy * ax;
    const d = inside(s, t);
    if (d <= -0.5) continue;
    const w = Math.max(widthAt(s), 1e-3);
    S.over(py * W + px, color(s, clamp(t / w, -1, 1), clamp(d / w), out), clamp(d + 0.5));
  }
}

/**
 * A leaf's coloring: `blade` its color (with `light`, the paler new growth, mixed in by `young`), a midrib and
 * `veins` pairs of side veins paler than the blade, the half toward `lit` lighter (it is folded along the midrib),
 * the rim darker, a `gloss` where it curves to the light, and mottled by `rnd`. The color at (s, t, edge) is written
 * into `out` (and returned).
 */
export function leafColor(rnd, { blade, rib = null, veins = 7, gloss = 0.18, young = 0, light = null, under = null }) {
  const base = mix(blade, light ?? blade, young), lit = rnd() < 0.5 ? 1 : -1;
  const ribC = rib ?? mix(base, [0.95, 0.95, 0.75], 0.35), jit = 0.9 + 0.2 * rnd(), slant = 0.55 + 0.3 * rnd();
  const glossAt = 0.3 + 0.35 * rnd(), mottle = rnd() * 100;
  const face = under ?? base, G = [0.92, 0.95, 0.88];
  return (s, t, edge, out = [0, 0, 0]) => {
    const at = Math.abs(t);
    // Folded along the midrib: one half to the light.
    const fold = jit * (1 + 0.1 * lit * Math.sign(t) * (0.4 + 0.6 * at));
    // The side veins, curving out and forward from the midrib; the midrib, fine toward the tip.
    const v = s * veins - at * slant;
    const vein = Math.exp(-(((v - Math.round(v)) * 9) ** 2)) * smooth(0.05, 0.2, s) * (1 - smooth(0.6, 0.95, at)) * 0.22;
    const ribW = 0.07 * (1 - 0.7 * s), mid = Math.exp(-((t / ribW) ** 2)) * 0.6 * (1 - 0.6 * s);
    // Darker at the rim, and toward the stalk; mottled.
    const dark = (0.8 + 0.2 * smooth(0, 0.35, edge)) * (0.88 + 0.12 * smooth(0, 0.25, s));
    const m = 1 + Math.sin(s * 23 + mottle) * Math.sin(t * 7 + mottle * 0.7) * 0.035;
    // The gloss where the blade turns to the sky.
    const g = Math.exp(-(((s - glossAt) / 0.22) ** 2)) * smooth(-0.1, 0.6, t * lit) * gloss;
    for (let k = 0; k < 3; k++) {
      let c = face[k] * fold;
      c += (ribC[k] - c) * vein;
      c += (ribC[k] - c) * mid;
      c *= dark;
      c += (G[k] - c) * g;
      out[k] = c * m;
    }
    return out;
  };
}

// ———————————————————————————————————————————————— repeating noise, for bark

/** Value noise on a lattice that repeats every `px` by `py` cells: smooth, 0 to 1. */
function lattice(seed, px, py) {
  const rnd = random(seed), v = Float32Array.from({ length: px * py }, rnd);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = v[y0 * px + x0] + (v[y0 * px + x1] - v[y0 * px + x0]) * sx;
    const b = v[y1 * px + x0] + (v[y1 * px + x1] - v[y1 * px + x0]) * sx;
    return a + (b - a) * sy;
  };
}

/**
 * Layered value noise over the unit square, repeating at its edges: `fx` by `fy` cells at its coarsest, `octaves`
 * layers, each `gain` as strong as the last. Worked out once on a grid (`TABLE` across) and read back between its points, so a bark can ask for it many times a pixel.
 */
const TABLE = 512;
function fbm(seed, fx, fy, octaves = 4, gain = 0.5, rise = 1) {
  // Each layer finer across by two; up by two to the `rise` (below 1, the finer layers are drawn out up the square).
  const layers = Array.from({ length: octaves }, (_, o) => {
    const nx = fx << o, ny = Math.max(1, Math.round(fy * 2 ** (o * rise)));
    return [lattice(seed + o * 101, nx, ny), nx, ny, gain ** o];
  });
  const total = layers.reduce((s, l) => s + l[3], 0);
  const n = TABLE, T = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0;
    const u = x / n, v = y / n;
    for (const [f, nx, ny, w] of layers) s += f(u * nx, v * ny) * w;
    T[y * n + x] = s / total;
  }
  return (u, v) => {
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y), fx2 = x - xi, fy2 = y - yi;
    const x0 = ((xi % n) + n) % n, y0 = ((yi % n) + n) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
    const a = T[y0 * n + x0] + (T[y0 * n + x1] - T[y0 * n + x0]) * fx2;
    const b = T[y1 * n + x0] + (T[y1 * n + x1] - T[y1 * n + x0]) * fx2;
    return a + (b - a) * fy2;
  };
}

/**
 * Cells over the unit square, repeating at its edges: `nx` by `ny` of them, one point in each. For (u, v): the
 * distance to the nearest point and to the next nearest, and which cell is nearest. Distances are measured in the
 * square with across counted `wx` times and up `wy` times, so a cell can be drawn out (wx > wy: tall and narrow).
 */
function cells(seed, nx, ny, wx = 1, wy = 1) {
  const rnd = random(seed), pts = Array.from({ length: nx * ny }, () => [0.1 + 0.8 * rnd(), 0.1 + 0.8 * rnd()]);
  // How far round to look: further along the cells' long way (enough for the nearest two that make a seam).
  const aspect = (wy * nx) / (wx * ny);
  const rx = aspect > 1 ? Math.min(3, Math.ceil(aspect) + 1) : 1, ry = aspect > 1 ? 1 : Math.min(3, Math.ceil(1 / aspect) + 1);
  return (u, v) => {
    const x = u * nx, y = v * ny, xi = Math.floor(x), yi = Math.floor(y);
    let f1 = 9, f2 = 9, id = 0;
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
      const cx = xi + i, cy = yi + j, k = (((cy % ny) + ny) % ny) * nx + (((cx % nx) + nx) % nx);
      const d = Math.hypot(((cx + pts[k][0] - x) / nx) * wx, ((cy + pts[k][1] - y) / ny) * wy);
      if (d < f1) { f2 = f1; f1 = d; id = k; } else if (d < f2) f2 = d;
    }
    return [f1, f2, id];
  };
}

/**
 * How far (u, v) is from the nearest line where `noise` crosses one half, in the square: lines that wander, join
 * and part, the more upright the more `noise` changes across rather than up. From the noise and its slope.
 */
function lines(noise, e = 1 / 1024) {
  return (u, v) => {
    const n = noise(u, v) - 0.5;
    const gx = (noise(u + e, v) - noise(u - e, v)) / (2 * e), gy = (noise(u, v + e) - noise(u, v - e)) / (2 * e);
    return Math.abs(n) / Math.max(Math.hypot(gx, gy), 1e-3);
  };
}

/** A smooth hash of a cell's id: 0 to 1. */
const hash = (id, salt = 0) => { const r = random(id * 7919 + salt * 104729 + 1); r(); return r(); };

// ———————————————————————————————————————————————— bark

/**
 * Each kind's bark, at (u, v) on a tile that repeats (u round the trunk, v up it, the tile about as tall as it is
 * wide on the wood): its height (0 at the bottom of a fissure, 1 on the face of a plate) and its color, before it is
 * lit (paintBark shades the hollows and the slopes from the heights).
 */
const spruceBark = (snow) => (seed) => {
  // A spruce's: small round scales, gray-brown, lifting at their edges, the red of what is under them between.
  const scales = cells(seed + 2, 11, 13, 1, 1.5), warp = fbm(seed, 4, 3, 3), grit = fbm(seed + 4, 64, 48, 3, 0.6), tone = fbm(seed + 5, 4, 3, 4), lichen = fbm(seed + 9, 7, 5, 4, 0.6), face = hex('#5d5046'), light = hex('#8b7c6e'), red = hex('#5a3324'), black = hex('#170f0b'), pale = hex('#8f9a86');
  return (u, v) => {
    const w = (warp(u, v) - 0.5) * 0.1, [c1, c2, id] = scales(u + w, v + w), gap = c2 - c1, g = grit(u, v), top = smooth(0, 0.028, gap), lift = 1 - smooth(0, 0.13, c1), height = clamp(top * (0.45 + 0.3 * hash(id, seed) + 0.18 * lift) + 0.1 * g);
    let c = mix(face, light, clamp(0.75 * hash(id, seed + 1) + 0.5 * (tone(u, v) - 0.5))); c = scale(c, 0.78 + 0.42 * g); c = mix(c, red, (1 - top) * 0.75); c = mix(c, black, (1 - smooth(0, 0.011, gap)) * 0.8); c = mix(c, pale, smooth(0.6, 0.72, lichen(u, v)) * 0.4 * top); if (snow) c = mix(c, SNOW, smooth(0.52, 0.66, tone(u + 0.31, v)) * 0.55 * top); return [height, c];
  };
};
const BARKS = {
  spruce: spruceBark(false),
  'spruce-snow': spruceBark(true),
  // The Ryukyu pine: thick bark cut by deep fissures that wander up the trunk, joining and parting, into long plates,
  // which narrower cracks break across; each plate flat-faced, weathered dark gray-brown and layered in thin scales,
  // the fresh red-brown showing where scales have come away and down the walls of the fissures.
  pine(seed) {
    const warp = fbm(seed, 3, 2, 3), deep = lines(fbm(seed + 1, 4, 1, 4, 0.5, 0.65)), shallow = lines(fbm(seed + 6, 7, 1, 3, 0.5, 0.65));
    const across = cells(seed + 2, 5, 3, 1, 2.4), flakes = fbm(seed + 3, 8, 4, 4, 0.55), grit = fbm(seed + 4, 64, 32, 3, 0.6);
    const width = fbm(seed + 5, 4, 2, 2), some = fbm(seed + 7, 3, 3, 2), ragged = fbm(seed + 8, 48, 16, 3, 0.6);
    const face = hex('#57504b'), faceLight = hex('#776c63'), red = hex('#7e4630'), redDeep = hex('#45211a'), black = hex('#18100d');
    return (u, v) => {
      const w = (warp(u, v) - 0.5) * 0.12, wd = width(u, v), rg = (ragged(u, v) - 0.5) * 0.012;
      // The deep fissures, wide and V-shaped, some wider than others, their lips broken; shallower ones between them,
      // here and there, that never cut far into the plate.
      const d1 = (deep(u + w, v) + rg) / (0.014 + 0.032 * wd);
      const d2 = (shallow(u + w * 1.3, v) + rg * 0.6) / 0.012 + smooth(0.45, 0.65, some(u, v)) * 3;
      // The cracks across a plate: narrow, and only some of the cells' edges.
      const [c1, c2, id] = across(u + w, v + w * 0.4), crack = (c2 - c1 + rg * 0.3) / 0.008 + (hash(id, seed + 4) < 0.4 ? 0 : 4);
      const lip = Math.min(d1, d2 * 0.6 + 0.55, crack * 0.8 + 0.55);
      const wall = smooth(0, 1, lip), top = Math.pow(wall, 0.55);
      // The face in layers of scales, terraced; the lower layers where scales have come off.
      const fl = flakes(u + w * 0.5, v), steps = 4, t = fl * steps, layer = Math.floor(t);
      const terrace = (layer + smooth(0.8, 1, t - layer)) / steps;
      const g = grit(u, v), tone = hash(id, seed);
      const height = top * (0.6 + 0.3 * terrace) + 0.08 * g;
      let c = mix(face, faceLight, 0.2 + 0.55 * tone * fl);
      c = mix(c, mix(red, faceLight, 0.35), smooth(0.4, 0.15, terrace) * (0.3 + 0.4 * hash(id, seed + 1)));
      c = scale(c, 0.82 + 0.36 * g);
      c = mix(c, red, (1 - smooth(0.25, 1, lip)) * 0.7);
      c = mix(c, redDeep, 1 - smooth(0.08, 0.4, lip));
      c = mix(c, black, (1 - smooth(0.0, 0.18, d1)) * 0.85);
      return [height, c];
    };
  },
  // The Okinawan cherry: smooth and glossy, a deep purplish brown, ringed round the trunk by short pale lenticels in
  // loose rows, faintly banded; gray where it has weathered.
  cherry(seed) {
    const tone = fbm(seed, 3, 4, 4), band = fbm(seed + 1, 2, 28, 3), weather = fbm(seed + 2, 4, 3, 5), fine = fbm(seed + 3, 32, 96, 2);
    const lent = cells(seed + 4, 9, 30, 1, 5.5), crack = lines(fbm(seed + 6, 3, 40, 3));
    const body = hex('#593336'), dark = hex('#331d1e'), gloss = hex('#7b4d4c'), pale = hex('#b8988a'), gray = hex('#7d716b');
    return (u, v) => {
      const b = band(u, v), f = fine(u, v);
      let c = mix(body, dark, smooth(0.35, 0.75, tone(u, v)) * 0.6);
      c = mix(c, gloss, smooth(0.55, 0.8, b) * 0.4);
      // Lenticels: short dashes round the trunk, a pale raised lip round a dark slit.
      const [f1, , id] = lent(u, v), size = 0.016 + 0.018 * hash(id, seed), there = hash(id, seed + 2) < 0.7 ? 1 : 0;
      const d = f1 / size, lip = there * smooth(1, 0.6, d), slit = there * smooth(0.35, 0.1, d);
      c = mix(c, mix(pale, gray, hash(id, seed + 3) * 0.6), lip * 0.7);
      c = mix(c, dark, slit * 0.7);
      // Fine cracks round the trunk where the skin has stretched.
      const cr = smooth(0.0025, 0.0, crack(u, v)) * smooth(0.55, 0.7, weather(u + 0.5, v));
      c = mix(c, dark, cr * 0.6);
      c = mix(c, gray, smooth(0.6, 0.75, weather(u, v)) * 0.4);
      c = scale(c, 0.93 + 0.14 * f);
      return [0.55 + 0.1 * b + 0.22 * lip - 0.3 * slit - 0.15 * cr + 0.04 * f, c];
    };
  },
  // Fukugi: dark gray-brown and fairly rough, cut by short shallow fissures up the trunk whose lips are broken, the
  // bark between them flaking in thin scales, paler where one has come away; crusted here and there with pale lichen
  // that thins to specks at its edges.
  fukugi(seed) {
    const warp = fbm(seed, 4, 2, 3), fis = lines(fbm(seed + 1, 9, 2, 4, 0.5, 0.6)), wide = fbm(seed + 7, 5, 3, 2), some = fbm(seed + 9, 4, 6, 3);
    const sc = cells(seed + 2, 16, 9, 1, 2), flakes = fbm(seed + 10, 10, 6, 3, 0.55), ragged = fbm(seed + 8, 48, 16, 3, 0.6);
    const tone = fbm(seed + 3, 4, 4, 4), grit = fbm(seed + 4, 64, 48, 3, 0.6), lich = fbm(seed + 5, 5, 5, 5, 0.6), speck = fbm(seed + 6, 96, 96, 2);
    const body = hex('#5a534c'), light = hex('#7a7168'), fresh = hex('#8a7a68'), dark = hex('#2b2621'), lichen = hex('#a8aa9b'), lichen2 = hex('#8f9786');
    return (u, v) => {
      const w = (warp(u, v) - 0.5) * 0.12, g = grit(u, v), sp = speck(u, v);
      // The fissures: only some of each line, narrowing to nothing at their ends.
      const fd = (fis(u + w, v) + (ragged(u, v) - 0.5) * 0.007) / ((0.004 + 0.012 * wide(u, v)) * smooth(0.62, 0.3, some(u, v)) + 1e-4);
      const cut = 1 - smooth(0, 1, fd);
      // The scales: each its own tone, with no line round it; paler and lower where the outer one has flaked off.
      const [, , id] = sc(u + w, v + w * 0.3), tn = hash(id, seed);
      const off = smooth(0.58, 0.62, flakes(u + w * 0.5, v));
      let c = mix(body, light, (0.2 + 0.5 * tone(u, v)) * (0.5 + 0.5 * tn));
      c = mix(c, fresh, off * 0.55);
      c = scale(c, 0.84 + 0.3 * g);
      c = mix(c, dark, cut * 0.75);
      const crust = smooth(0.63, 0.69, lich(u, v) + (sp - 0.5) * 0.4) * (1 - cut);
      c = mix(c, mix(lichen, lichen2, sp), crust * 0.55);
      return [0.55 + 0.08 * tn - 0.12 * off - 0.45 * cut + 0.08 * g + 0.03 * crust, c];
    };
  },
  // The banyan: smooth pale gray, in long shallow flutes where its roots have grown together, folded round the trunk
  // in soft wrinkles in places, dotted with fine lenticels, patched with pale and greenish lichen.
  banyan(seed) {
    const flute = fbm(seed, 6, 1, 3), fold = fbm(seed + 1, 2, 36, 2), where = fbm(seed + 2, 3, 4, 4), tone = fbm(seed + 3, 4, 4, 5);
    const lich = fbm(seed + 4, 4, 4, 5, 0.6), dots = cells(seed + 5, 40, 60, 1, 2.5), grit = fbm(seed + 6, 64, 64, 2);
    const body = hex('#8b867d'), dark = hex('#5a5650'), pale = hex('#b3afa4'), green = hex('#909b7d'), white = hex('#cfcdc3');
    return (u, v) => {
      const fl = flute(u, v), t = tone(u, v), g = grit(u, v);
      let c = mix(body, pale, smooth(0.4, 0.8, t) * 0.55);
      c = mix(c, dark, smooth(0.45, 0.25, fl) * 0.3);
      // Soft wrinkles round the trunk: a ripple in the height, darker in its troughs.
      const wr = smooth(0.55, 0.75, where(u, v)), ripple = Math.sin(fold(u, v) * 90) * wr;
      c = scale(c, 1 + 0.12 * ripple);
      const [d1, , id] = dots(u, v), dot = smooth(0.004, 0.0015, d1) * (hash(id, seed) < 0.6 ? 1 : 0);
      c = mix(c, pale, dot * 0.6);
      const l = lich(u, v) + (g - 0.5) * 0.15, p1 = smooth(0.6, 0.63, l), p2 = smooth(0.66, 0.69, lich(u + 0.37, v + 0.21) + (g - 0.5) * 0.15);
      c = mix(c, mix(white, pale, g), p1 * 0.6);
      c = mix(c, green, p2 * 0.5);
      c = scale(c, 0.95 + 0.1 * g);
      return [0.35 + 0.45 * fl + 0.06 * ripple + 0.04 * dot + 0.03 * p1 + 0.04 * g, c];
    };
  },
  // Castanopsis (itajii) of the Yanbaru: dark gray-brown, cut by long fissures that wander up the trunk, joining and
  // parting, their walls broken; the ridges between them broad, rough and fibrous; pale lichen in patches that thin to
  // specks at their edges, a little moss down the cracks.
  itajii(seed) {
    const warp = fbm(seed, 3, 2, 4), fis = lines(fbm(seed + 1, 7, 1, 4, 0.5, 0.5)), width = fbm(seed + 2, 4, 2, 2);
    const grit = fbm(seed + 3, 64, 48, 3, 0.6), lich = fbm(seed + 4, 5, 4, 5, 0.6), moss = fbm(seed + 5, 6, 4, 4), tone = fbm(seed + 6, 3, 3, 3);
    const rough = fbm(seed + 7, 24, 6, 3, 0.55, 0.5), ragged = fbm(seed + 8, 48, 12, 3, 0.6), speck = fbm(seed + 9, 96, 64, 2);
    const fiber = fbm(seed + 10, 96, 4, 2, 0.5, 0), some = fbm(seed + 11, 5, 3, 3);
    const body = hex('#4f4943'), light = hex('#6e665e'), wallC = hex('#3a322c'), dark = hex('#1f1b18');
    const lichen = hex('#9fa392'), lichen2 = hex('#b6b5a6'), green = hex('#55623a');
    return (u, v) => {
      const w = (warp(u, v) - 0.5) * 0.1, g = grit(u, v), r = rough(u, v), f = fiber(u, v), sp = speck(u, v);
      // Each fissure runs a way up the trunk and narrows out, another starting beside it.
      const d = (fis(u + w, v) + (ragged(u, v) - 0.5) * 0.012) / ((0.008 + 0.024 * width(u, v)) * (smooth(0.62, 0.4, some(u, v)) + 1e-3));
      const wall = smooth(0, 1, d), top = Math.pow(wall, 0.6);
      let c = mix(body, light, smooth(0.3, 0.8, tone(u, v)) * 0.4 + 0.3 * r * top);
      c = scale(c, 0.8 + 0.25 * g + 0.15 * f);
      c = mix(c, wallC, (1 - wall) * 0.6);
      c = mix(c, dark, (1 - smooth(0, 0.35, d)) * 0.85);
      c = mix(c, green, smooth(0.6, 0.7, moss(u, v)) * (1 - smooth(0.2, 1.2, d)) * 0.6);
      const crust = smooth(0.64, 0.7, lich(u, v) + (sp - 0.5) * 0.35 + (g - 0.5) * 0.1) * top;
      c = mix(c, mix(lichen, lichen2, sp), crust * 0.6);
      return [top * (0.65 + 0.25 * r) + 0.1 * g + 0.05 * f + 0.02 * crust, c];
    };
  },
};

/**
 * The painter of `kind` in `table`, its own and no other: a kind is a name that can come from anywhere (a worker's
 * message), and one such as "constructor" must not reach what every object has.
 */
function painterOf(table, kind, what) {
  if (typeof kind !== 'string' || !Object.hasOwn(table, kind)) throw new Error(`grove: no ${what} for a tree "${kind}"`);
  return table[kind];
}

/** Blurs a repeating grid of `n` by `n` values in place, a box `r` pixels each way, twice (near enough a Gaussian). */
function blurWrap(src, n, r) {
  let a = Float32Array.from(src), b = new Float32Array(n * n);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < n; y++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += a[y * n + ((k + n) % n)];
      for (let x = 0; x < n; x++) {
        b[y * n + x] = s / (2 * r + 1);
        s += a[y * n + ((x + r + 1) % n)] - a[y * n + ((x - r + n) % n)];
      }
    }
    for (let x = 0; x < n; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += b[((k + n) % n) * n + x];
      for (let y = 0; y < n; y++) {
        a[y * n + x] = s / (2 * r + 1);
        s += b[((y + r + 1) % n) * n + x] - b[((y - r + n) % n) * n + x];
      }
    }
  }
  return a;
}

/**
 * The bark of `kind` as a tile `size` square: `{ size, color, height }`, RGBA bytes, rows from the bottom (the first
 * row is v = 0, as a DataTexture takes it; v runs up the trunk). Its color is lit by its own relief: darker in the hollows (they see less of the sky)
 * and on slopes that face down, so it stands out even where the light falls flat on it; the height is in all three
 * channels, for a bump map.
 */
export function paintBark(kind, { size = 512, seed = 1, relief = 1 } = {}) {
  const at = painterOf(BARKS, kind, 'bark')(seed * 31 + 5), n = size;
  const H = new Float32Array(n * n), C = new Float32Array(n * n * 3);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [h, c] = at((x + 0.5) / n, (y + 0.5) / n), i = y * n + x;
    H[i] = h; C[i * 3] = c[0]; C[i * 3 + 1] = c[1]; C[i * 3 + 2] = c[2];
  }
  const near = blurWrap(H, n, Math.max(1, Math.round(n / 256))), far = blurWrap(H, n, Math.max(2, Math.round(n / 24)));
  const color = new Uint8Array(n * n * 4), height = new Uint8Array(n * n * 4);
  // The light from up the trunk and a little to one side; the relief n/6 pixels high at full height.
  const L = [-0.35, 0.55, 0.76], k = (n / 6) * relief;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const dx = (near[y * n + ((x + 1) % n)] - near[y * n + ((x - 1 + n) % n)]) * k / 2;
    const dy = (near[((y + 1) % n) * n + x] - near[((y - 1 + n) % n) * n + x]) * k / 2;
    const len = Math.hypot(dx, dy, 1), lit = clamp((-dx * L[0] - dy * L[1] + L[2]) / len);
    // Gently: lit harder, the bark's walls would shine like something wet.
    const cavity = clamp(1 + (H[i] - far[i]) * 1.5 * relief, 0.4, 1.12);
    const shade = (0.68 + 0.4 * lit) * cavity;
    for (let ch = 0; ch < 3; ch++) color[i * 4 + ch] = Math.round(clamp(C[i * 3 + ch] * shade) * 255);
    color[i * 4 + 3] = 255;
    height[i * 4] = height[i * 4 + 1] = height[i * 4 + 2] = Math.round(clamp(H[i]) * 255);
    height[i * 4 + 3] = 255;
  }
  return { size, color, height };
}

// ———————————————————————————————————————————————— foliage

/** How many squares across each foliage atlas is. */
export const FOLIAGE_GRID = 2;

/**
 * Each kind's foliage, square by square: `paint(S, rnd, toPx, cell, square)` draws square `square` (0 to 3) of the
 * atlas, where `toPx([X, Y])` takes a point of the square (X -0.5 to 0.5 across, Y 0 at its foot to 1 at its top) to
 * pixels and `cell` is the square's size in pixels. The first three squares are sprays seen from the side, their
 * twig at the foot of the square reaching up; the last is a spray seen end on (from outside the crown): leaves all
 * round from its middle, for the cards that face out of a clump or the top of a pad.
 */
const FOLIAGE = {
  spruce: (S, rnd, toPx, cell, q) => paintFrond(S, rnd, toPx, cell, q, 0),
  'spruce-snow': (S, rnd, toPx, cell, q) => paintFrond(S, rnd, toPx, cell, q, 1),
  pine: (S, rnd, toPx, cell, q) => (q === 3 ? paintWhorl(S, rnd, toPx, cell) : paintPineSpray(S, rnd, toPx, cell)),
  fukugi: (S, rnd, toPx, cell, q) => (q === 3 ? paintRosette(S, rnd, toPx, cell, FUKUGI) : paintSpray(S, rnd, toPx, cell, FUKUGI)),
  cherry: (S, rnd, toPx, cell, q) => paintBlossom(S, rnd, toPx, cell, q),
  banyan: (S, rnd, toPx, cell, q) => (q === 3 ? paintRosette(S, rnd, toPx, cell, BANYAN) : paintSpray(S, rnd, toPx, cell, BANYAN)),
  itajii: (S, rnd, toPx, cell, q) => (q === 3 ? paintRosette(S, rnd, toPx, cell, ITAJII) : paintSpray(S, rnd, toPx, cell, ITAJII)),
};

/**
 * The foliage atlas of `kind`, `size` square: `{ size, data, mipmaps }`, RGBA bytes, rows from the top of the picture
 * (v 0 at its top), and its levels for a texture's mipmaps (`foliageMips`).
 */
export function paintFoliage(kind, { size = 1024, seed = 1 } = {}) {
  const paint = painterOf(FOLIAGE, kind, 'foliage'), S = new Sheet(size), cell = size / FOLIAGE_GRID;
  for (let q = 0; q < FOLIAGE_GRID * FOLIAGE_GRID; q++) {
    const X0 = (q % FOLIAGE_GRID) * cell, Y0 = Math.floor(q / FOLIAGE_GRID) * cell;
    S.clip(X0, Y0, X0 + cell, Y0 + cell);
    const rnd = random(seed * 977 + q * 131 + kind.length * 7);
    const toPx = ([X, Y]) => [X0 + cell * (0.5 + X), Y0 + cell * (1 - Y)];
    paint(S, rnd, toPx, cell, q);
  }
  const data = S.rgba();
  return { size, data, mipmaps: foliageMips(data, size) };
}

/** The alpha below which a foliage texel is cut away: the leaves' materials test against it, and `foliageMips` keeps to it. */
export const LEAF_CUTOFF = 0.4;

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const SRGB = Uint8Array.from({ length: 4096 }, (_, i) => {
  const l = i / 4095, c = l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055;
  return Math.round(clamp(c) * 255);
});

/**
 * Every level of a foliage atlas from its full size (`data` itself) down to a texel, for a texture's mipmaps:
 * `[{ data, width, height }, …]`. Averaged the plain way, a sprig of needles or a fringe of leaves fades below the
 * cutoff further off and is cut away, and a tree thins to its twigs as it goes back; here each square of the atlas
 * has its alpha raised (or lowered) at each level until as much of it passes the cutoff as at full size. The colors
 * are averaged by their alpha, in linear light.
 */
export function foliageMips(data, size, { cutoff = LEAF_CUTOFF, grid = FOLIAGE_GRID } = {}) {
  const levels = [{ data, width: size, height: size }];
  let n = size, R = new Float32Array(n * n), G = new Float32Array(n * n), B = new Float32Array(n * n), A = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    R[i] = LINEAR[data[i * 4]]; G[i] = LINEAR[data[i * 4 + 1]]; B[i] = LINEAR[data[i * 4 + 2]]; A[i] = data[i * 4 + 3] / 255;
  }
  // How much of each square passes at full size.
  const want = new Float32Array(grid * grid), side = n / grid;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (A[y * n + x] >= cutoff) want[Math.floor(y / side) * grid + Math.floor(x / side)]++;
  for (let q = 0; q < want.length; q++) want[q] /= side * side;
  const BINS = 1024, count = new Uint32Array(BINS);
  while (n > 1) {
    const m = n >> 1, R2 = new Float32Array(m * m), G2 = new Float32Array(m * m), B2 = new Float32Array(m * m), A2 = new Float32Array(m * m);
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const i = 2 * y * n + 2 * x, k = [i, i + 1, i + n, i + n + 1];
      let a = 0, r = 0, g = 0, b = 0;
      for (const j of k) { a += A[j]; r += R[j] * A[j]; g += G[j] * A[j]; b += B[j] * A[j]; }
      const o = y * m + x;
      if (a > 1e-4) { R2[o] = r / a; G2[o] = g / a; B2[o] = b / a; } else {
        R2[o] = (R[k[0]] + R[k[1]] + R[k[2]] + R[k[3]]) / 4; G2[o] = (G[k[0]] + G[k[1]] + G[k[2]] + G[k[3]]) / 4; B2[o] = (B[k[0]] + B[k[1]] + B[k[2]] + B[k[3]]) / 4;
      }
      A2[o] = a / 4;
    }
    const out = new Uint8Array(m * m * 4);
    // Each square's alpha scaled so that the share of it at or above the cutoff is the share at full size.
    const sq = Math.max(1, m / grid), squares = m >= grid ? grid : 1;
    for (let qy = 0; qy < squares; qy++) for (let qx = 0; qx < squares; qx++) {
      let scale = 1;
      const share = squares === grid ? want[qy * grid + qx] : want.reduce((s, w) => s + w, 0) / want.length;
      if (share > 0) {
        count.fill(0);
        for (let y = qy * sq; y < (qy + 1) * sq; y++) for (let x = qx * sq; x < (qx + 1) * sq; x++) count[Math.min(BINS - 1, Math.floor(A2[y * m + x] * BINS))]++;
        // Down from the top, to the alpha that as many texels reach as should pass.
        const need = share * sq * sq;
        let seen = 0, edge = 0;
        for (let b = BINS - 1; b >= 0; b--) {
          if (seen + count[b] >= need) { edge = (b + 1 - (need - seen) / Math.max(1, count[b])) / BINS; break; }
          seen += count[b];
        }
        if (edge > 1e-3) scale = clamp(cutoff / edge, 0.25, 4);
      }
      for (let y = qy * sq; y < (qy + 1) * sq; y++) for (let x = qx * sq; x < (qx + 1) * sq; x++) {
        const o = y * m + x;
        out[o * 4] = SRGB[Math.round(clamp(R2[o]) * 4095)];
        out[o * 4 + 1] = SRGB[Math.round(clamp(G2[o]) * 4095)];
        out[o * 4 + 2] = SRGB[Math.round(clamp(B2[o]) * 4095)];
        out[o * 4 + 3] = Math.round(clamp(A2[o] * scale) * 255);
      }
    }
    levels.push({ data: out, width: m, height: m });
    n = m; R = R2; G = G2; B = B2; A = A2;
  }
  return levels;
}

/** A curve through the square from `a` along `angle` (from straight up, + to the right), bending by `bend`: `n` points. */
function arc(a, angle, length, bend, n = 6) {
  const pts = [a];
  let ang = angle, p = a;
  for (let i = 1; i <= n; i++) {
    ang += bend / n;
    p = [p[0] + Math.sin(ang) * length / n, p[1] + Math.cos(ang) * length / n];
    pts.push(p);
  }
  return pts;
}

/** Where along a curve (t 0 to 1) a point is, and which way it runs there (from straight up, + to the right). */
function along(pts, t) {
  const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))), f = t * (pts.length - 1) - k;
  const a = pts[k], b = pts[k + 1];
  return [[a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], Math.atan2(b[0] - a[0], b[1] - a[1])];
}

/** Whether a point of the square is inside it, `margin` from its edges. */
const inSquare = (p, margin = 0.03) => Math.abs(p[0]) < 0.5 - margin && p[1] > margin && p[1] < 1 - margin;

/** How far a ray from `p` along square angle `a` can reach before leaving the square (`margin` in). */
function room(p, a, margin = 0.03) {
  const dx = Math.sin(a), dy = Math.cos(a);
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (0.5 - margin - p[0]) / dx);
  if (dx < -1e-6) t = Math.min(t, (-0.5 + margin - p[0]) / dx);
  if (dy > 1e-6) t = Math.min(t, (1 - margin - p[1]) / dy);
  if (dy < -1e-6) t = Math.min(t, (margin - p[1]) / dy);
  return Math.max(0, t);
}

// ———— broad leaves

/**
 * How a kind holds its leaves: their length (of the square) and their outline, `opposite` (in pairs) or alternate,
 * how far apart along a twig (of a leaf's length), how far they stand off it; its sprays' twigs; its colors.
 */
const FUKUGI = {
  length: [0.13, 0.17], width: 0.52, opposite: true, spacing: 0.5, angle: [0.65, 1.0], twigs: [4, 6], stalk: 0.012,
  outline: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.75)), 0.6),
  blade: hex('#3a6c2c'), light: hex('#9fc055'), youngAt: 0.82, veins: 9, gloss: 0.34, twig: hex('#6b5c3c'),
};
const BANYAN = {
  length: [0.085, 0.11], width: 0.5, opposite: false, spacing: 0.3, angle: [0.55, 1.1], twigs: [6, 8], stalk: 0.015,
  outline: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.85)), 0.72),
  blade: hex('#417531'), light: hex('#98bd52'), youngAt: 0.85, veins: 8, gloss: 0.3, twig: hex('#6e6a5a'),
};
const ITAJII = {
  length: [0.1, 0.13], width: 0.38, opposite: false, spacing: 0.3, angle: [0.5, 0.95], twigs: [6, 8], stalk: 0.012,
  outline: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.65)), 1.1) * (1 - 0.15 * s),
  blade: hex('#3a662e'), light: hex('#a9b95c'), youngAt: 0.86, veins: 10, gloss: 0.32, twig: hex('#4d4438'),
  // Some leaves turned over: the golden bronze of the underside.
  under: hex('#9a7a44'), underShare: 0.06,
};

/** Where a kind's leaves go along a twig (square points): `{ p, a, L, t, depth }` each. */
function leavesAlong(rnd, twig, K, { from = 0.12, depth = [0, 1], scale = 1 } = {}) {
  const out = [];
  const mean = ((K.length[0] + K.length[1]) / 2) * scale;
  let len = 0;
  for (let i = 1; i < twig.length; i++) len += Math.hypot(twig[i][0] - twig[i - 1][0], twig[i][1] - twig[i - 1][1]);
  const n = Math.max(1, Math.floor((len * (1 - from)) / (mean * K.spacing)));
  for (let i = 0; i < n; i++) {
    const t = from + ((1 - from) * (i + 0.5 * rnd())) / n;
    const [p, ang] = along(twig, Math.min(1, t));
    const sides = K.opposite ? [-1, 1] : [i % 2 ? 1 : -1];
    for (const side of sides) {
      // The last leaves point on along the twig; lower down they stand off it.
      const off = (K.angle[0] + (K.angle[1] - K.angle[0]) * rnd()) * (1 - 0.6 * smooth(0.8, 1, t));
      out.push({ p, a: ang + side * off, L: (K.length[0] + (K.length[1] - K.length[0]) * rnd()) * scale * (0.85 + 0.25 * Math.sin(Math.PI * t)), t, depth: depth[0] + (depth[1] - depth[0]) * rnd() });
    }
  }
  // And one at the tip.
  const [tip, tipAng] = along(twig, 1);
  out.push({ p: tip, a: tipAng + (rnd() - 0.5) * 0.3, L: K.length[1] * scale, t: 1, depth: depth[0] + (depth[1] - depth[0]) * rnd() });
  return out;
}

/** Draws the leaves (back ones first, darker), each on its stalk, shrunk to stay inside the square. */
function drawLeaves(S, rnd, toPx, cell, K, leaves) {
  leaves.sort((a, b) => a.depth - b.depth);
  const k = cell / 512;
  for (const l of leaves) {
    const stalkEnd = [l.p[0] + Math.sin(l.a) * K.stalk, l.p[1] + Math.cos(l.a) * K.stalk];
    const L = Math.min(l.L, room(stalkEnd, l.a, 0.02));
    if (L < l.L * 0.55) continue;
    stroke(S, [toPx(l.p), toPx(stalkEnd)], () => 2.6 * k, () => scale(K.twig, 1.1));
    const young = smooth(K.youngAt, 1, l.t) * (0.5 + 0.5 * rnd());
    const under = K.under && rnd() < K.underShare ? K.under : null;
    const color = leafColor(rnd, { blade: scale(K.blade, 0.72 + 0.42 * l.depth), light: K.light, young, veins: K.veins, gloss: K.gloss, under });
    leaf(S, toPx(stalkEnd), -Math.PI / 2 + l.a, L * cell, L * cell * K.width, K.outline, color, { shadow: 0.3, drop: [2 * k, 3 * k] });
  }
}

/** A spray: a twig up from the foot, side twigs off it to each side in turn, leaves all along them. */
function paintSpray(S, rnd, toPx, cell, K) {
  const k = cell / 512;
  const lean = (rnd() - 0.5) * 0.3, stem = arc([(rnd() - 0.5) * 0.08, 0.0], lean, 0.86, (rnd() - 0.5) * 0.4, 10);
  const twigs = [{ pts: stem, w: 5.5, from: 0.45 }];
  const n = K.twigs[0] + Math.floor(rnd() * (K.twigs[1] - K.twigs[0] + 1));
  for (let i = 0; i < n; i++) {
    const t = 0.12 + (0.68 * (i + rnd() * 0.5)) / n;
    const [p, ang] = along(stem, t);
    const side = i % 2 ? 1 : -1, a = ang + side * (0.45 + 0.4 * rnd());
    const reach = Math.min((0.42 - 0.22 * t) * (0.85 + 0.3 * rnd()), room(p, a, 0.12));
    if (reach < 0.08) continue;
    twigs.push({ pts: arc(p, a, reach, -side * (0.2 + 0.4 * rnd()), 6), w: 3.5, from: 0.15 });
  }
  const leaves = [];
  for (const tw of twigs) leaves.push(...leavesAlong(rnd, tw.pts, K, { from: tw.from }));
  for (const tw of twigs) stroke(S, tw.pts.map(toPx), (t) => tw.w * (1 - 0.55 * t) * k, (t, x) => scale(K.twig, 1 - 0.3 * Math.abs(x)));
  drawLeaves(S, rnd, toPx, cell, K, leaves);
}

/** A spray seen end on: short twigs out from the middle all round, their leaves spread like a rosette. */
function paintRosette(S, rnd, toPx, cell, K) {
  const k = cell / 512, c = [0, 0.5], n = 7 + Math.floor(rnd() * 3);
  const leaves = [], twigs = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const start = [c[0] + Math.sin(a) * 0.03, c[1] + Math.cos(a) * 0.03];
    const reach = Math.min(0.3 * (0.75 + 0.3 * rnd()), room(start, a, 0.1));
    const pts = arc(start, a, reach, (rnd() - 0.5) * 0.6, 5);
    twigs.push(pts);
    leaves.push(...leavesAlong(rnd, pts, K, { from: 0.1, depth: [0.15, 1] }));
  }
  // The heart of it, darker, between the twigs.
  for (let i = 0; i < 6; i++) leaves.push({ p: c, a: rnd() * Math.PI * 2, L: K.length[0], t: 0.6, depth: 0.05 * rnd() });
  for (const pts of twigs) stroke(S, pts.map(toPx), (t) => 3.2 * (1 - 0.5 * t) * k, () => K.twig);
  drawLeaves(S, rnd, toPx, cell, K, leaves);
}

// ———— the pine

const NEEDLE_DARK = hex('#2b5226'), NEEDLE = hex('#5a8c3a'), NEEDLE_TIP = hex('#a4c262'), SHOOT = hex('#7a5a3a'), CANDLE = hex('#cdbb92');

/**
 * A brush of needles round a shoot (square points): long needles in pairs all round its last two thirds, swept
 * forward, longest halfway along, the near ones (painted last) lighter than the far; a pale candle at its tip.
 */
function brush(S, rnd, toPx, k, shoot, { count = 100, length = 0.26, shade = 1, width = 4.6 } = {}) {
  // Fewer and broader than a pine's are: the card is seen from a way off, a quarter of its size or less, and a
  // needle has to be a texel wide there still, each one lit a little differently from the next, or the brush runs
  // together into one flat leaf.
  const needles = [];
  for (let i = 0; i < count; i++) {
    const t = 0.22 + 0.78 * Math.pow(rnd(), 0.8);
    const [p, ang] = along(shoot, t);
    const side = rnd() < 0.5 ? -1 : 1;
    const spread = (0.32 + 0.6 * (1 - t) ** 0.7) * (0.7 + 0.3 * rnd());
    const L = length * (0.7 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * (0.85 + 0.25 * rnd());
    needles.push({ p, a: ang + side * spread, L, depth: rnd(), lit: 0.72 + 0.45 * rnd(), bend: -side * (0.08 + 0.2 * rnd()) });
  }
  needles.sort((x, y) => x.depth - y.depth);
  const drawShoot = () => stroke(S, shoot.map(toPx), (t) => (7 - 4 * t) * k, (t, x) => scale(mix(SHOOT, hex('#9a7a52'), t), 1 - 0.3 * Math.abs(x)));
  let drawn = false;
  for (const n of needles) {
    if (!drawn && n.depth > 0.45) { drawShoot(); drawn = true; }
    const pts = arc(n.p, n.a, Math.min(n.L, room(n.p, n.a, 0.01)), n.bend, 4).map(toPx);
    const light = shade * n.lit * (0.75 + 0.3 * n.depth);
    const base = scale(mix(NEEDLE_DARK, NEEDLE, 0.25 + 0.6 * n.depth), light), tip = scale(mix(NEEDLE, NEEDLE_TIP, 0.35 + 0.6 * n.depth), light);
    stroke(S, pts, (t) => (width - (width - 1.5) * t) * k, (t, x) => scale(mix(base, tip, t ** 1.3), 1 - 0.3 * Math.abs(x) + 0.1 * (x > 0 ? 1 : 0)));
  }
  if (!drawn) drawShoot();
  const [tipP, tipA] = along(shoot, 1);
  stroke(S, arc(tipP, tipA, 0.05 + rnd() * 0.03, 0, 3).map(toPx), (t) => (9 - 5.5 * t) * k, (t, x) => scale(mix(CANDLE, hex('#e6dab6'), t), 1 - 0.25 * Math.abs(x)));
}

/**
 * The end of a pine's branchlet: a short twig forking into two or three shoots that reach up and apart, each a brush
 * of needles round its last two thirds, the one behind darker. Far off the brushes run together into tufts, and the
 * tufts, not one flat brush, are what make a pine's pad.
 */
function paintPineSpray(S, rnd, toPx, cell) {
  const k = cell / 512, n = rnd() < 0.65 ? 3 : 2, fork = [(rnd() - 0.5) * 0.04, 0.12];
  const shoots = [];
  for (let i = 0; i < n; i++) {
    const a = (n === 3 ? (i - 1) * 0.55 : (i - 0.5) * 0.7) + (rnd() - 0.5) * 0.2;
    const len = (i === 1 || n === 2 ? 0.5 : 0.4) + rnd() * 0.08;
    shoots.push({ pts: [[fork[0], 0.02], ...arc(fork, a, Math.min(len, room(fork, a, 0.24)), -a * 0.35, 6)], depth: rnd() });
  }
  shoots.sort((x, y) => x.depth - y.depth);
  for (const s of shoots) brush(S, rnd, toPx, k, s.pts, { count: 70, length: 0.2, shade: 0.78 + 0.3 * s.depth, width: 4.2 });
}

/** The pine's pad seen from above: shoots out all round from a center, each a brush, dense in the middle. */
function paintWhorl(S, rnd, toPx, cell) {
  const k = cell / 512, c = [0, 0.5], n = 8;
  const shoots = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
    const start = [c[0] + Math.sin(a) * 0.02, c[1] + Math.cos(a) * 0.02];
    shoots.push({ pts: arc(start, a, Math.min(0.22 + rnd() * 0.06, room(start, a, 0.2)), (rnd() - 0.5) * 0.4, 5), depth: rnd() });
  }
  // The heart: needles straight up at the viewer, seen as a dark tangle.
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, r0 = Math.sqrt(rnd()) * 0.06, L = 0.05 + rnd() * 0.1;
    const p = [c[0] + Math.sin(a) * r0, c[1] + Math.cos(a) * r0];
    stroke(S, arc(p, a + (rnd() - 0.5), L, (rnd() - 0.5) * 0.4, 3).map(toPx), (t) => (4.5 - 2.5 * t) * k, (t) => mix(NEEDLE_DARK, NEEDLE, t * 0.7 * rnd()));
  }
  shoots.sort((a, b) => a.depth - b.depth);
  for (const s of shoots) brush(S, rnd, toPx, k, s.pts, { count: 48, length: 0.15, shade: 0.8 + 0.25 * s.depth, width: 4 });
}

// ———— the spruce

const FIR_DARK = hex('#16291f'), FIR = hex('#33553a'), FIR_TIP = hex('#6f8f5c'), FIR_TWIG = hex('#6a4c34'), SNOW = hex('#eef3fa'), SNOW_SHADE = hex('#b4c4da');

/**
 * A spruce's branchlet, as flat as a feather: a twig with others leaving it in pairs, shorter toward its tip, each set close with short stiff
 * needles all along; the last square is one that hangs, longer and thinner. With `snow` it has been snowed on: caps of it along the twigs, the
 * needles' tips coming out from under.
 */
function paintFrond(S, rnd, toPx, cell, q, snow) {
  const k = cell / 512, hangs = q === 3, main = arc([0, 0.01], (rnd() - 0.5) * 0.06, 0.93, (rnd() - 0.5) * 0.16, 10), twigs = [];
  const pairs = hangs ? 15 : 13;
  for (let i = 0; i < pairs; i++) for (const side of [-1, 1]) {
    const t = 0.05 + 0.87 * (i + 0.25 * (side > 0 ? 1 : 0) + rnd() * 0.3) / pairs, [p, a] = along(main, t), turn = a + side * (0.86 - 0.22 * t + (rnd() - 0.5) * 0.16);
    const L = Math.min((hangs ? 0.2 : 0.47) * Math.pow(1 - t, 0.75) * (0.82 + 0.3 * rnd()) * Math.min(1, 0.55 + t * 4) + 0.05, room(p, turn, 0.05)); twigs.push({ pts: arc(p, turn, L, -side * (0.25 + 0.2 * rnd()), 6), L, depth: rnd() });
  }
  twigs.sort((x, y) => x.depth - y.depth); twigs.push({ pts: main, L: 0.93, depth: 1, main: true });
  for (const w of twigs) {
    const count = Math.round(w.L * 125), light = 0.72 + 0.4 * w.depth;
    stroke(S, w.pts.map(toPx), (t) => (w.main ? 8 - 5 * t : 4.6 - 2.6 * t) * k, (t, x) => scale(FIR_TWIG, (0.95 - 0.3 * Math.abs(x)) * light));
    for (let i = 0; i < count; i++) for (const side of [-1, 1]) {
      const t = (i + rnd()) / count, [p, a] = along(w.pts, t), n = a + side * (0.62 + 0.3 * rnd()) * (t > 0.95 ? 0.4 : 1), L = Math.min((0.034 + 0.016 * rnd()) * (w.main ? 1.15 : 1), room(p, n, 0.006)), lit = light * (0.7 + 0.5 * rnd());
      stroke(S, [p, [p[0] + Math.sin(n) * L, p[1] + Math.cos(n) * L]].map(toPx), (h) => (4.3 - 2.6 * h) * k, (h, x) => scale(mix(mix(FIR_DARK, FIR, 0.3 + 0.7 * w.depth), FIR_TIP, h * (0.35 + 0.5 * t)), lit * (1 - 0.25 * Math.abs(x))));
    }
    if (!snow) continue;
    // Snow lies along the twig, in lumps, thinner at its tip; what is under its edge is in shade.
    const phase = rnd() * 6.28, much = 0.55 + 0.6 * rnd(), pts = w.pts.map(toPx), wide = (t) => Math.max(0, (w.main ? 27 : 23) * much * (0.55 + 0.45 * Math.sin(t * 13 * w.L * 2 + phase) + 0.25 * Math.sin(t * 37 * w.L + phase * 2)) * Math.pow(1 - t, 0.35)) * k;
    stroke(S, pts.map(([x, y]) => [x + 1.5 * k, y + 3 * k]), wide, () => scale(FIR_DARK, 0.9)); stroke(S, pts, (t) => wide(t) * 0.94, (t, x) => scale(mix(SNOW, SNOW_SHADE, clamp(0.15 + 0.7 * Math.max(0, x) + 0.25 * (1 - w.depth))), 0.93 + 0.07 * Math.abs(Math.sin(t * 40 + phase))));
    for (let i = 0; i < count * 0.3; i++) { const side = rnd() < 0.5 ? -1 : 1, [p, a] = along(w.pts, rnd()), n = a + side * (0.7 + 0.3 * rnd()), L = Math.min(0.045, room(p, n, 0.006)); stroke(S, [[p[0] + Math.sin(n) * L * 0.4, p[1] + Math.cos(n) * L * 0.4], [p[0] + Math.sin(n) * L, p[1] + Math.cos(n) * L]].map(toPx), (h) => (3.6 - 2 * h) * k, (h) => scale(mix(FIR, FIR_TIP, h * 0.6), light)); }
  }
}

// ———— the cherry in bloom

const PETAL = hex('#d8406f'), PETAL_DEEP = hex('#951f47'), PETAL_EDGE = hex('#f08aa8'), CALYX = hex('#6a1e2e'), CHERRY_TWIG = hex('#4a2e2a');

/**
 * The Okinawan cherry (kanhizakura) in bloom: slender dark twigs, and hanging from them on long stalks clusters of
 * deep rose bells that never open flat, a red cup at the top of each; a few young leaves at the tips.
 */
function paintBlossom(S, rnd, toPx, cell, q) {
  const k = cell / 512;
  const stem = arc([(rnd() - 0.5) * 0.08, 0.02], (rnd() - 0.5) * 0.3, 0.88, (rnd() - 0.5) * 0.4, 10);
  const twigs = [stem];
  const n = 3 + Math.floor(rnd() * 2) + (q === 3 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const t = 0.15 + (0.6 * (i + rnd() * 0.5)) / n;
    const [p, ang] = along(stem, t);
    const side = i % 2 ? 1 : -1, a = ang + side * (0.5 + 0.4 * rnd());
    const reach = Math.min(0.38 * (1 - 0.4 * t), room(p, a, 0.1));
    if (reach > 0.08) twigs.push(arc(p, a, reach, -side * 0.3, 6));
  }
  for (const tw of twigs) stroke(S, tw.map(toPx), (t) => (tw === stem ? 6 : 3.5) * (1 - 0.5 * t) * k, (t, x) => scale(CHERRY_TWIG, 1 - 0.3 * Math.abs(x) + 0.1 * t));
  // Clusters on short spurs all along the twigs, each of two to four flowers hanging.
  const flowers = [];
  for (const tw of twigs) {
    const count = Math.max(2, Math.round((tw === stem ? 7 : 4) * (0.8 + 0.4 * rnd())));
    for (let i = 0; i < count; i++) {
      const t = 0.15 + (0.85 * (i + rnd() * 0.6)) / count;
      const [p] = along(tw, Math.min(1, t));
      const m = 2 + Math.floor(rnd() * 3);
      for (let j = 0; j < m; j++) {
        const swing = (j - (m - 1) / 2) * 0.55 + (rnd() - 0.5) * 0.3;
        const L = 0.04 + rnd() * 0.04;
        const end = [p[0] + Math.sin(swing) * L * 0.8, p[1] - L];
        if (!inSquare(end, 0.08)) continue;
        flowers.push({ p, end, size: 0.055 + rnd() * 0.02, tilt: swing * 0.5 + (rnd() - 0.5) * 0.3, depth: rnd() });
      }
    }
  }
  flowers.sort((a, b) => a.depth - b.depth);
  for (const f of flowers) {
    stroke(S, [toPx(f.p), toPx([(f.p[0] + f.end[0]) / 2 + 0.005, (f.p[1] + f.end[1]) / 2]), toPx(f.end)], () => 2 * k, () => hex('#7a3a30'));
    bell(S, toPx(f.end), f.size * cell, Math.PI / 2 + f.tilt, f.depth, rnd);
  }
  // A few young leaves at the tips.
  for (const tw of twigs) {
    if (rnd() < 0.5) continue;
    const [p, ang] = along(tw, 1), side = rnd() < 0.5 ? -1 : 1, a = ang + side * (0.3 + rnd() * 0.4);
    const L = Math.min(0.09, room(p, a, 0.02));
    if (L < 0.05) continue;
    const color = leafColor(rnd, { blade: hex('#5f9132'), light: hex('#a2c050'), young: 0.5, veins: 8, gloss: 0.15 });
    leaf(S, toPx(p), -Math.PI / 2 + a, L * cell, L * 0.45 * cell, (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 0.9), color);
  }
}

/** A hanging bell of a flower: its cup at `top` (pixels), `size` long, hanging along `angle` (canvas, y down). */
function bell(S, top, size, angle, depth, rnd) {
  const ax = Math.cos(angle), ay = Math.sin(angle);
  const pad = size * 0.8;
  const deep = mix(PETAL_DEEP, PETAL, 0.4 + 0.5 * depth), edge = mix(PETAL, PETAL_EDGE, 0.3 + 0.5 * depth);
  // The corolla: widening from the cup to a mouth of five scalloped petal ends.
  S.each(top[0] - pad, top[1] - pad, top[0] + pad, top[1] + pad * 1.6, (x, y, i) => {
    const dx = x - top[0], dy = y - top[1];
    const s = (dx * ax + dy * ay) / size, t = (-dx * ay + dy * ax) / size;
    if (s < -0.05 || s > 1.08) return;
    const lobes = 0.06 * Math.abs(Math.sin((t * 5.5 + 0.3) * Math.PI));
    const half = 0.16 + 0.26 * Math.pow(clamp(s), 0.7);
    const d = Math.min(half - Math.abs(t), 1 - lobes - s, s + 0.05) * size;
    if (d <= -0.5) return;
    const across = Math.abs(t) / half;
    let c = mix(deep, edge, smooth(0.3, 1, s));
    c = scale(c, 0.75 + 0.3 * (1 - across * across) + 0.05 * Math.sin(t * 40));
    if (s > 0.85) c = mix(c, hex('#f2d0a0'), smooth(0.92, 1, s) * (Math.sin(t * 60) > 0.6 ? 0.6 : 0));
    S.over(i, c, clamp(d + 0.5));
  });
  // The calyx: a small red-purple cup over it.
  S.each(top[0] - pad * 0.4, top[1] - pad * 0.4, top[0] + pad * 0.4, top[1] + pad * 0.4, (x, y, i) => {
    const dx = x - top[0], dy = y - top[1];
    const s = (dx * ax + dy * ay) / size, t = (-dx * ay + dy * ax) / size;
    const d = (0.13 - Math.hypot(s * 0.9 - 0.04, t)) * size;
    if (d > -0.5) S.over(i, scale(CALYX, 0.85 + 0.3 * rnd()), clamp(d + 0.5));
  });
}
