/**
 * Foliage for leaf cards, painted leaf by leaf on a clear ground.
 *
 * The broadleaf atlas (`'broad'`) is a 4 by 4 grid: a row for each kind of tree (`BROAD`), and in it three sprigs as
 * that tree holds its leaves (`BROAD_GRID`), and in the last column (`FAR`) a whole spray, dense with smaller leaves,
 * for the far version of the tree, whose cards stand for many sprigs at once:
 *
 *  - oak (white oak): a stout twig ending in a rosette of big obovate leaves with deep, rounded lobes;
 *  - maple (sugar maple): palmate leaves of five pointed, toothed lobes on long stalks, in opposite pairs;
 *  - elm (American elm): oval leaves drawn to a point, doubly toothed, lopsided at the base, ribbed with straight
 *    parallel veins, in two ranks along a zigzag twig;
 *  - birch (paper or silver birch): small, toothed, triangular leaves on fine stalks along a slender twig.
 *
 * Each leaf is shaded as one: a midrib and veins, lighter than the blade; the blade folded a little along its
 * midrib, so one half catches more light; darker toward its rim; mottled; some show their paler underside, some a
 * browned edge or a hole an insect ate. Each leaf throws a soft shadow on the leaves under it, and its edges are
 * smooth (the alpha is how much of the pixel the leaf covers), so an alpha-tested card has a clean outline.
 *
 * The needle atlas (`'needle'`) is 2 by 2 (`NEEDLE_GRID`): four sprays of spruce, flat, feathered branchlets thick
 * with short needles, the new growth pale at the tips.
 *
 * Painted pale, nearly gray green, so the vertex color (a tree's own green) gives the hue and the texture the leaves.
 *
 *     const map = foliageTexture(GFX, 'broad');   // or 'needle'
 *     new GFX.MeshStandardMaterial({ map, alphaTest: 0.45, vertexColors: true });
 *
 * The clear ground takes the color of the leaves round it, so a mip level that blends in a clear pixel does not
 * darken the edge of a leaf.
 */
import { prng } from './pixel-kit.js';

/** Which row of the broadleaf atlas each kind of tree's leaves are in. */
export const BROAD = Object.freeze({ oak: 0, maple: 1, elm: 2, birch: 3 });
/** How many squares across the broadleaf atlas is; and the needle atlas. */
export const BROAD_GRID = 4;
export const NEEDLE_GRID = 2;
/** The broadleaf atlas's column of whole sprays, for the far trees; the columns before it are sprigs. The needle
 * atlas's last square is likewise a whole spray, the three before it shoots. */
export const FAR = 3;

// ———————————————————————————————————————————————— noise

const fract = (x) => x - Math.floor(x);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
function h2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const mix = (u, v, t) => u.map((c, i) => c + (v[i] - c) * t);

// ———————————————————————————————————————————————— leaf outlines

/**
 * Each kind's leaf: `rim(t, s, k)` is how far out a point is, 1 on the leaf's edge (more is off the leaf), at `t`
 * along the blade (0 at its stalk, 1 at its tip) and `s` across it (both in blade lengths); `k` makes each leaf a
 * little different. `vein(t, s, rim, k)` is how much of a vein is there, 0 to 1.
 */
const TABLE = 512;
const pinnate = (width, { n, slope, t0 = 0.06, t1 = 0.94, off = () => 0, avg = 0.2 }) => ({
  /** The rim, for a leaf `k`, from its outline looked up in a table rather than worked out at each pixel. */
  rimOf(k) {
    const wl = new Float32Array(TABLE + 1), wr = new Float32Array(TABLE + 1);
    for (let i = 1; i < TABLE; i++) { wl[i] = width(i / TABLE, -1, k); wr[i] = width(i / TABLE, 1, k); }
    return (t, s) => {
      if (t <= 0 || t >= 1) return 2;
      const f = t * TABLE, i = Math.floor(f), u = f - i, w = s < 0 ? wl : wr, wt = w[i] + (w[i + 1] - w[i]) * u;
      return wt > 0 ? Math.abs(s) / wt : 2;
    };
  },
  vein(t, s, rim, k) {
    const a = Math.abs(s);
    // The midrib, thick at the stalk and fine at the tip.
    const mid = clamp01(1 - a / (0.004 + 0.011 * (1 - 0.7 * t)));
    if (rim > 0.94 || t < 0.03) return mid;
    // Side veins, running out from the midrib and forward to the edge.
    const q = (((t - slope * a + slope * avg) - t0) / (t1 - t0)) * n + off(s < 0 ? -1 : 1, k);
    const d = (Math.abs(q - Math.round(q)) * (t1 - t0)) / n;
    const side = clamp01(1 - d / (0.0035 + 0.0055 * (1 - rim))) * (q > 0.2 && q < n + 0.3 ? 1 : 0);
    return Math.max(mid, side * 0.85);
  },
});

/** White oak: obovate, narrow to its stalk, with three or four deep, rounded lobes a side, alternate. */
const oakWidth = (t, side, k) => {
  const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 1.35)), 0.6);
  const f = fract(((t - 0.12) / 0.86) * 3.6 + (side > 0 ? 0.22 : -0.08) + k * 0.25);
  const lobe = t < 0.1 ? 0.3 : Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2));
  return 0.31 * env * (0.26 + 0.74 * Math.pow(lobe, 0.8));
};
/** American elm: an oval drawn out to a long point, one side of its base lower than the other, doubly toothed. */
const elmWidth = (t, side) => {
  let env = t < 0.42 ? Math.pow(Math.sin((Math.PI / 2) * (t / 0.42)), 0.55) : Math.pow(Math.cos((Math.PI / 2) * ((t - 0.42) / 0.58)), 1.3);
  if (side > 0 && t < 0.3) env = Math.max(env, 0.7 * Math.pow(Math.sin((Math.PI / 2) * (t / 0.3)), 0.4));
  const tooth = 0.92 + 0.06 * fract(t * 23 + side * 0.3) + 0.02 * fract(t * 46);
  return 0.26 * env * tooth;
};
/** Birch: a triangle, broad and square near its stalk, drawn out to a point, doubly toothed. */
const birchWidth = (t) => {
  const env = t < 0.3 ? Math.pow(Math.sin((Math.PI / 2) * (t / 0.3)), 0.42) : Math.pow((1 - t) / 0.7, 1.15);
  return 0.34 * env * (0.9 + 0.07 * fract(t * 17) + 0.03 * fract(t * 34));
};

/** Sugar maple: five pointed lobes with a few big teeth, rounded sinuses between them, a notch at the stalk. */
const MAPLE_LOBES = [[0, 1, 0.5], [1.0, 0.92, 0.52], [-1.0, 0.92, 0.52], [2.0, 0.55, 0.5], [-2.0, 0.55, 0.5]];
const MAPLE_C = 0.4, MAPLE_R = 0.6;
function mapleRadius(phi, k) {
  let r = 0.44 + 0.05 * k;
  for (const [at, len, w] of MAPLE_LOBES) {
    const x = Math.abs(phi - at) / w;
    if (x >= 1) continue;
    let lr = len * Math.pow(1 - x * x, 0.75) * (1 - 0.25 * x);
    // A big tooth either side of the lobe's point, and a smaller one lower down.
    lr += len * 0.16 * Math.max(0, 1 - Math.abs(x - 0.5) / 0.1) + len * 0.08 * Math.max(0, 1 - Math.abs(x - 0.78) / 0.07);
    r = Math.max(r, lr);
  }
  const a = Math.abs(phi);
  if (a > 2.75) r = Math.min(r, 0.44 - (a - 2.75) * 0.6);
  return r;
}
const maple = {
  rimOf(k) {
    const N = 1024, rr = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) rr[i] = mapleRadius(-Math.PI + (i / N) * Math.PI * 2, k);
    return (t, s) => {
      const dx = t - MAPLE_C, d = Math.hypot(dx, s) / MAPLE_R, f = ((Math.atan2(s, dx) + Math.PI) / (Math.PI * 2)) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i;
      return d / (rr[i] + (rr[i + 1] - rr[i]) * u);
    };
  },
  vein(t, s, rim) {
    // Five main veins from the stalk out to the lobes' points, and finer ones out to the big teeth.
    const dx = t - MAPLE_C, d = Math.hypot(dx, s), phi = Math.atan2(s, dx);
    let v = 0;
    for (const [at] of MAPLE_LOBES) {
      const off = phi - at;
      if (Math.cos(off) <= 0) continue;
      v = Math.max(v, clamp01(1 - (d * Math.abs(Math.sin(off))) / (0.003 + 0.01 * (1 - Math.min(1, rim)))));
    }
    for (const [at, , w] of MAPLE_LOBES) for (const sd of [-1, 1]) {
      const off = phi - (at + sd * w * 0.5);
      if (d < 0.18 || Math.cos(off) <= 0) continue;
      v = Math.max(v, 0.6 * clamp01(1 - (d * Math.abs(Math.sin(off))) / 0.004));
    }
    return v;
  },
};

const SHAPES = {
  oak: pinnate(oakWidth, { n: 3.6, slope: 0.5, t0: 0.12, t1: 0.98, off: (side, k) => (side > 0 ? 0.22 : -0.08) + k * 0.25 - 0.5, avg: 0.22 }),
  maple,
  elm: pinnate(elmWidth, { n: 15, slope: 0.75, t0: 0.04, t1: 0.96, off: (side) => (side > 0 ? 0.25 : 0), avg: 0.16 }),
  birch: pinnate(birchWidth, { n: 8, slope: 0.8, t0: 0.05, t1: 0.92, off: (side) => (side > 0 ? 0.3 : 0), avg: 0.16 }),
};

// ———————————————————————————————————————————————— the canvas

class Paint {
  constructor(n) {
    this.n = n;
    this.r = new Float32Array(n * n); this.g = new Float32Array(n * n); this.b = new Float32Array(n * n); this.a = new Float32Array(n * n);
    this.box = [0, 0, n, n];
  }
  /** Paint only in this square, kept a little in from its edge. */
  clip(x0, y0, x1, y1) { this.box = [x0 + 2, y0 + 2, x1 - 2, y1 - 2]; }
  in(px, py) { const b = this.box; return px >= b[0] && py >= b[1] && px < b[2] && py < b[3]; }
  /** `c` over what is there, covering `cov` of the pixel. */
  over(px, py, c, cov) {
    if (cov <= 0 || !this.in(px, py)) return;
    const i = py * this.n + px, a0 = this.a[i];
    if (a0 <= 0) { this.r[i] = c[0]; this.g[i] = c[1]; this.b[i] = c[2]; } else {
      this.r[i] += (c[0] - this.r[i]) * cov; this.g[i] += (c[1] - this.g[i]) * cov; this.b[i] += (c[2] - this.b[i]) * cov;
    }
    this.a[i] = a0 + cov * (1 - a0);
  }
  darken(px, py, k) {
    if (!this.in(px, py)) return;
    const i = py * this.n + px;
    if (this.a[i] > 0) { this.r[i] *= k; this.g[i] *= k; this.b[i] *= k; }
  }
  /** A twig or a stalk through `pts` (pixels), `w0` across at its start and `w1` at its end: round, lit on one side. */
  stroke(pts, w0, w1, col) {
    const total = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) || 1;
    let run = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay) || 1e-6;
      const wa = w0 + (w1 - w0) * (run / total), wb = w0 + (w1 - w0) * ((run + L) / total);
      run += L;
      const m = Math.max(wa, wb) / 2 + 1.5;
      for (let py = Math.floor(Math.min(ay, by) - m); py <= Math.ceil(Math.max(ay, by) + m); py++) for (let px = Math.floor(Math.min(ax, bx) - m); px <= Math.ceil(Math.max(ax, bx) + m); px++) {
        const cx = px + 0.5, cy = py + 0.5;
        const u = clamp01(((cx - ax) * (bx - ax) + (cy - ay) * (by - ay)) / (L * L));
        const qx = ax + (bx - ax) * u, qy = ay + (by - ay) * u, hw = (wa + (wb - wa) * u) / 2;
        const sd = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / L, d = Math.hypot(cx - qx, cy - qy);
        const cov = clamp01(hw - d + 0.5);
        if (cov <= 0) continue;
        const lit = 1 + 0.22 * clamp01(-sd / Math.max(hw, 0.5)) - 0.2 * clamp01(sd / Math.max(hw, 0.5));
        this.over(px, py, [col[0] * lit, col[1] * lit, col[2] * lit], cov);
      }
    }
  }
}

/**
 * A leaf on `P`: its blade from (x, y) (pixels) along `ang` (the canvas's, y down), `L` pixels long, `ws` as wide as
 * its kind's (a leaf seen aslant is narrower), its midrib bent by `bend`; `col` its color, `under` showing its
 * underside. It throws a shadow down and to the right on what is painted already.
 */
function paintLeaf(P, f) {
  const shape = SHAPES[f.shape], rimAt = shape.rimOf(f.k), ca = Math.cos(f.ang), sa = Math.sin(f.ang), L = f.L;
  const local = (cx, cy) => {
    const dx = cx - f.x, dy = cy - f.y, t = (dx * ca + dy * sa) / L;
    return [t, ((-dx * sa + dy * ca) / L - f.bend * t * t) / f.ws];
  };
  // The box it lies in: its blade and as wide as it may be.
  const W = (f.shape === 'maple' ? 0.66 : 0.42) * f.ws + Math.abs(f.bend);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [t, s] of [[-0.05, -W], [-0.05, W], [1.05, -W], [1.05, W]]) {
    const x = f.x + (ca * t - sa * s) * L, y = f.y + (sa * t + ca * s) * L;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  x0 = Math.floor(x0) - 1; y0 = Math.floor(y0) - 1; x1 = Math.ceil(x1) + 1; y1 = Math.ceil(y1) + 1;
  // The holes an insect ate, on a few leaves.
  const holes = f.holes ?? [];
  const on = (cx, cy) => {
    const [t, s] = local(cx, cy);
    if (t <= 0 || t >= 1.02) return null;
    const r = rimAt(t, s);
    if (r > 1) return null;
    for (const [ht, hs, hr] of holes) if (Math.hypot(t - ht, s - hs) < hr) return null;
    return [t, s, r];
  };
  // Its shadow, offset and soft (a fraction of it, by how much of the pixel is under it).
  const ox = 0.05 * L + 1.5, oy = 0.08 * L + 2;
  for (let py = y0; py <= y1 + oy + 1; py++) for (let px = x0; px <= x1 + ox + 1; px++) {
    if (on(px + 0.5 - ox, py + 0.5 - oy)) P.darken(px, py, 0.74);
  }
  const base = f.col, veinCol = f.under ? mix(base, [244, 246, 228], 0.6) : mix(base, [232, 238, 186], 0.5);
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    // Well inside the edge, the whole pixel is leaf; near it, how much of it is, from four points in it.
    let hit = on(px + 0.5, py + 0.5), n = 4;
    if (!hit || hit[2] > 1 - 3 / (L * 0.3) || holes.length) {
      n = 0;
      for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const h = on(px + sx, py + sy);
        if (h) { n++; hit ??= h; }
      }
      if (!n) continue;
    }
    const [t, s, rim] = hit;
    // Folded along its midrib, darker to its rim, a little puckered and mottled; a sheen across it on top.
    let lit = 1 + f.fold * Math.tanh(s / 0.03);
    lit *= 1 - 0.2 * rim ** 4;
    lit *= 0.92 + 0.14 * vnoise(px * 0.08, py * 0.08, f.seed) + 0.06 * (vnoise(px * 0.35, py * 0.35, f.seed + 7) - 0.5);
    if (!f.under) lit += f.gloss * Math.exp(-((t * 0.9 + s * f.glossDir * 1.6 - f.glossAt) ** 2) / 0.015);
    let c = [base[0] * lit, base[1] * lit, base[2] * lit];
    const v = shape.vein(t, s, rim, f.k);
    if (v > 0) c = mix(c, veinCol, v * (f.under ? 0.7 : 0.5));
    if (f.brown && rim > 0.82) c = mix(c, [176, 150, 96], clamp01((rim - 0.82) / 0.18) * f.brown);
    P.over(px, py, c, n / 4);
  }
}

// ———————————————————————————————————————————————— sprigs

/**
 * A sprig of a kind's leaves, in its square's frame (X across, -0.5 to 0.5; Y up from its foot, 0 to 1): the twig
 * from the foot of the square, and the leaves on it, each from a point on the twig (`at`), on a stalk `pet` long,
 * its blade `L` long, along `a` (radians, from the X axis toward Y).
 */
const SPRIGS = {
  oak(rnd) {
    const lean = (rnd() - 0.5) * 0.3, tip = [lean * 0.25, 0.34];
    const twig = [[0, 0.01], [lean * 0.1, 0.17], tip];
    const leaves = [];
    const sd = rnd() < 0.5 ? -1 : 1, fork = [lean * 0.06, 0.1], side = [sd * (0.24 + rnd() * 0.06), 0.26 + rnd() * 0.06];
    const twigs = [{ pts: [fork, side], w0: 0.013, w1: 0.009 }];
    for (const k of [-1, 0, 1]) leaves.push({ at: side, a: Math.PI / 2 + sd * 0.7 + k * 0.75 + (rnd() - 0.5) * 0.2, pet: 0.02, L: 0.32 * (0.85 + 0.2 * rnd()) });
    if (rnd() < 0.7) leaves.push({ at: [lean * 0.08, 0.17], a: Math.PI / 2 - sd * (1.2 + rnd() * 0.3), pet: 0.02, L: 0.3 });
    // The rosette at the twig's end: the outer leaves first, so the middle ones lie over them.
    const n = 4 + Math.floor(rnd() * 2), ros = [];
    for (let i = 0; i < n; i++) ros.push({ at: tip, a: Math.PI / 2 + lean * 0.5 + (i / (n - 1) - 0.5) * 2.2 + (rnd() - 0.5) * 0.3, pet: 0.02, L: 0.5 * (0.85 + 0.2 * rnd()) });
    ros.sort((u, v) => Math.abs(v.a - Math.PI / 2) - Math.abs(u.a - Math.PI / 2));
    return { twig: [{ pts: twig, w0: 0.02, w1: 0.013 }, ...twigs], leaves: [...leaves, ...ros], bark: [118, 104, 88] };
  },
  maple(rnd) {
    const lean = (rnd() - 0.5) * 0.25, tip = [lean * 0.3, 0.3], node = [lean * 0.12, 0.1];
    const leaves = [];
    const a1 = 1.05 + rnd() * 0.25, a2 = 0.42 + rnd() * 0.15;
    for (const side of [-1, 1]) leaves.push({ at: node, a: Math.PI / 2 + lean + side * (a1 + (rnd() - 0.5) * 0.15), pet: 0.09, L: 0.36 * (0.9 + 0.15 * rnd()) });
    for (const side of [-1, 1]) leaves.push({ at: tip, a: Math.PI / 2 + lean + side * (a2 + (rnd() - 0.5) * 0.12), pet: 0.09, L: 0.4 * (0.9 + 0.15 * rnd()) });
    if (rnd() < 0.5) leaves.push({ at: tip, a: Math.PI / 2 + lean * 1.5, pet: 0.1, L: 0.3 });
    return { twig: [{ pts: [[0, 0.01], node, tip], w0: 0.018, w1: 0.012 }], leaves, bark: [124, 102, 82] };
  },
  elm(rnd) {
    // A zigzag twig, bending at each leaf, the leaves in two ranks along it.
    let a = Math.PI / 2 + (rnd() - 0.5) * 0.5, p = [0, 0.01];
    const pts = [p], leaves = [];
    for (let k = 0; k < 6; k++) {
      const side = k % 2 ? 1 : -1;
      a += side * 0.16 + (rnd() - 0.5) * 0.06;
      p = [p[0] + Math.cos(a) * 0.13, p[1] + Math.sin(a) * 0.13];
      pts.push(p);
      if (k) leaves.push({ at: p, a: a + side * (0.85 + rnd() * 0.25), pet: 0.012, L: 0.28 * (0.85 + 0.2 * rnd()) });
    }
    leaves.push({ at: p, a, pet: 0.01, L: 0.22 });
    // A side shoot off the second node, with leaves of its own.
    const sd = rnd() < 0.5 ? -1 : 1, sa = Math.atan2(pts[2][1] - pts[1][1], pts[2][0] - pts[1][0]) + sd * 0.75;
    let q = pts[2];
    const side = [q];
    for (let k = 0; k < 3; k++) {
      q = [q[0] + Math.cos(sa + (k % 2 ? 0.12 : -0.12)) * 0.11, q[1] + Math.sin(sa + (k % 2 ? 0.12 : -0.12)) * 0.11];
      side.push(q);
      leaves.unshift({ at: q, a: sa + (k % 2 ? 1 : -1) * (0.9 + rnd() * 0.2), pet: 0.01, L: 0.24 * (0.85 + 0.2 * rnd()) });
    }
    return { twig: [{ pts, w0: 0.013, w1: 0.007 }, { pts: side, w0: 0.008, w1: 0.006 }], leaves, bark: [112, 96, 80] };
  },
  birch(rnd) {
    // A slender twig, curving as it hangs, its leaves alternate on fine stalks and in pairs on short spurs.
    let a = Math.PI / 2 + (rnd() - 0.5) * 0.4;
    const bend = (rnd() < 0.5 ? -1 : 1) * (0.06 + rnd() * 0.06);
    let p = [0, 0.01];
    const pts = [p], leaves = [], spurs = [];
    for (let k = 0; k < 7; k++) {
      a += bend;
      p = [p[0] + Math.cos(a) * 0.12, p[1] + Math.sin(a) * 0.12];
      pts.push(p);
      const side = k % 2 ? 1 : -1;
      if (k === 2 || k === 4) {
        const sa = a + side * 0.7, q = [p[0] + Math.cos(sa) * 0.05, p[1] + Math.sin(sa) * 0.05];
        spurs.push({ pts: [p, q], w0: 0.006, w1: 0.005 });
        for (const s2 of [-1, 1]) leaves.push({ at: q, a: sa + s2 * 0.45, pet: 0.06, L: 0.2 * (0.85 + 0.2 * rnd()) });
      } else if (k) leaves.push({ at: p, a: a + side * (0.75 + rnd() * 0.3), pet: 0.07, L: 0.24 * (0.85 + 0.2 * rnd()) });
    }
    leaves.push({ at: p, a: a + bend, pet: 0.05, L: 0.18 });
    return { twig: [{ pts, w0: 0.01, w1: 0.005 }, ...spurs], leaves, bark: [102, 74, 62] };
  },
};

/** Each leaf's own look: its shade and hue, a fold, a sheen, and now and then its underside, a hole or a brown edge. */
function leafLook(rnd, shape) {
  const k = 0.8 + 0.26 * rnd(), hue = rnd(), under = rnd() < 0.16;
  let col = hue < 0.5 ? mix([200, 224, 162], [214, 228, 150], hue * 1.2) : mix([200, 224, 162], [188, 216, 176], (hue - 0.5) * 1.2);
  col = under ? mix(col, [222, 230, 206], 0.55) : col.map((c) => c * k);
  const holes = rnd() < 0.12 ? [[0.3 + rnd() * 0.5, (rnd() - 0.5) * 0.2, 0.025 + rnd() * 0.03]] : [];
  return {
    shape, col, under, k: rnd(), fold: (rnd() < 0.5 ? -1 : 1) * (0.05 + rnd() * 0.08),
    gloss: 0.04 + rnd() * 0.08, glossDir: rnd() < 0.5 ? -1 : 1, glossAt: 0.3 + rnd() * 0.5,
    holes, brown: rnd() < 0.1 ? 0.4 + rnd() * 0.4 : 0, seed: Math.floor(rnd() * 1e6),
  };
}

/**
 * A leaf placed in the square (frame as `SPRIGS`): shrunk till it fits in the square, or dropped if it would have to
 * be much smaller. Its blade's base and length, or null.
 */
function fit(l, shape) {
  const d = [Math.cos(l.a), Math.sin(l.a)], n = [-d[1], d[0]];
  const B = [l.at[0] + d[0] * l.pet, l.at[1] + d[1] * l.pet];
  const pts = shape === 'maple'
    ? [[1, 0], [0.4, 0.6], [0.4, -0.6], [0.75, 0.45], [0.75, -0.45], [0.15, 0.4], [0.15, -0.4]]
    : [[1, 0], [0.5, 0.3], [0.5, -0.3], [0.8, 0.22], [0.8, -0.22], [0.25, 0.26], [0.25, -0.26]];
  const ok = (L) => pts.every(([t, s]) => {
    const x = B[0] + (d[0] * t + n[0] * s) * L, y = B[1] + (d[1] * t + n[1] * s) * L;
    return Math.abs(x) < 0.47 && y > 0.02 && y < 0.975;
  });
  let L = l.L;
  while (!ok(L) && L > l.L * 0.55) L *= 0.94;
  return ok(L) ? { B, L } : null;
}

function paintSprig(P, rnd, toPx, cell, shape) {
  const sp = SPRIGS[shape](rnd);
  for (const tw of sp.twig) P.stroke(tw.pts.map((p) => toPx(p)), tw.w0 * cell, tw.w1 * cell, sp.bark);
  for (const l of sp.leaves) {
    const placed = fit(l, shape);
    if (!placed) continue;
    const look = leafLook(rnd, shape);
    // Its stalk, then its blade (the square's y runs down the canvas: the angle is flipped to it).
    const into = shape === 'maple' ? MAPLE_C * 0.9 : 0.04, d = [Math.cos(l.a), Math.sin(l.a)];
    P.stroke([toPx(l.at), toPx([placed.B[0] + d[0] * placed.L * into, placed.B[1] + d[1] * placed.L * into])], Math.max(1.2, cell * 0.007), Math.max(1, cell * 0.005), mix(sp.bark, [150, 160, 110], 0.4));
    const [x, y] = toPx(placed.B);
    paintLeaf(P, { ...look, x, y, ang: -l.a, L: placed.L * cell, ws: 0.72 + 0.28 * rnd(), bend: (rnd() - 0.5) * 0.18 });
  }
}

// ———————————————————————————————————————————————— the far spray

/**
 * How each broadleaf's whole spray is grown: the leaf's length (a fraction of the square), how far apart leaves are
 * along a shoot (in leaf lengths), the angle a leaf leaves its shoot at, whether they are in opposite pairs, how many
 * levels the shoots fork to and at what angle.
 */
const SPRAYS = {
  oak: { leaf: 0.12, gap: 0.5, angle: 0.75, opposite: false, depth: 3, fork: 0.68, sides: 4, rosette: 4, start: 0.15, twig: 0.008 },
  maple: { leaf: 0.11, gap: 0.62, angle: 0.95, opposite: true, depth: 2, fork: 0.7, sides: 3, rosette: 3, start: 0.12, twig: 0.007, petiole: 0.35 },
  elm: { leaf: 0.085, gap: 0.42, angle: 0.85, opposite: false, depth: 3, fork: 0.7, sides: 4, rosette: 1, start: 0.18, twig: 0.006, zigzag: 0.16 },
  birch: { leaf: 0.07, gap: 0.46, angle: 0.8, opposite: false, depth: 3, fork: 0.55, sides: 5, rosette: 1, start: 0.12, twig: 0.005, petiole: 0.3, curve: 0.25 },
};

/** How far from (X, Y) along `ang` to the edge of `outline` (a test of a point in the square's frame). */
function reach(outline, X, Y, ang) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let t = 0;
  while (t < 1.5 && outline(X + dx * (t + 0.01), Y + dy * (t + 0.01))) t += 0.01;
  return t;
}

/** A broadleaf's whole spray: a branchlet from the square's foot, forking out to a rounded, lobed outline, dense with leaves. */
function paintSpray(P, rnd, toPx, cell, shape) {
  const S = SPRAYS[shape];
  const lobes = [0, 1, 2].map((i) => [2 + i * 2 + Math.floor(rnd() * 2), rnd() * Math.PI * 2, 0.16 / (1 + i * 0.7)]);
  const outline = (X, Y) => {
    if (Y <= 0.02 || Math.abs(X) >= 0.42) return false;
    const dx = X / 0.38, dy = (Y - 0.46) / 0.44, th = Math.atan2(dy, dx);
    let r = 1;
    for (const [k, ph, a] of lobes) r -= a * (0.5 + 0.5 * Math.sin(k * th + ph));
    return dx * dx + dy * dy <= r * r * 1.1 || (Y < 0.2 && Math.abs(X) < 0.03);
  };
  const shoots = [];
  const grow = (X, Y, ang, depth) => {
    const L = reach(outline, X, Y, ang) * (depth === 0 ? 0.92 : 0.86);
    if (L < S.leaf * 0.8) return;
    const pts = [[X, Y]], segs = 4;
    let a = ang, x = X, y = Y;
    for (let k = 1; k <= segs; k++) {
      if (S.zigzag) a = ang + (k % 2 ? S.zigzag : -S.zigzag);
      if (S.curve) a += (rnd() - 0.5) * S.curve;
      x += (Math.cos(a) * L) / segs; y += (Math.sin(a) * L) / segs;
      if (!outline(x, y)) break;
      pts.push([x, y]);
    }
    if (pts.length < 2) return;
    shoots.push({ pts, depth });
    if (depth >= S.depth) return;
    const kids = S.sides - depth;
    for (let k = 0; k < kids; k++) {
      const t = (depth ? 0.15 : 0.08) + (0.78 * (k + 0.5 * rnd())) / kids, at = along(pts, t);
      for (const side of S.opposite ? [-1, 1] : [k % 2 ? 1 : -1]) grow(at[0], at[1], at[2] + side * S.fork * (0.8 + 0.4 * rnd()), depth + 1);
    }
  };
  grow(0, 0.03, Math.PI / 2 + (rnd() - 0.5) * 0.2, 0);
  const leaves = [];
  for (const sh of shoots) {
    const total = sh.pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - sh.pts[i - 1][0], p[1] - sh.pts[i - 1][1]) : 0), 0);
    const count = Math.floor((total * (1 - S.start)) / (S.leaf * S.gap));
    for (let k = 0; k < count; k++) {
      const [x, y, a] = along(sh.pts, S.start + ((1 - S.start) * (k + 0.5)) / count);
      for (const side of S.opposite ? [-1, 1] : [k % 2 ? 1 : -1]) leaves.push({ at: [x, y], a: a + side * (S.angle + (rnd() - 0.5) * 0.4), pet: S.leaf * (S.petiole ?? 0.05), L: S.leaf * (0.82 + 0.3 * rnd()) });
    }
    const [x, y, a] = along(sh.pts, 1);
    for (let k = 0; k < S.rosette; k++) leaves.push({ at: [x, y], a: a + (S.rosette > 1 ? (k / (S.rosette - 1) - 0.5) * 2.4 : 0) + (rnd() - 0.5) * 0.3, pet: S.leaf * 0.05, L: S.leaf * (0.9 + 0.3 * rnd()) });
  }
  for (const sh of shoots) {
    const w = Math.max(1.2, cell * S.twig * (1 - sh.depth * 0.22));
    P.stroke(sh.pts.map((p) => toPx(p)), w, w * 0.8, [116, 100, 84]);
  }
  for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [leaves[i], leaves[j]] = [leaves[j], leaves[i]]; }
  for (const l of leaves) {
    const placed = fit(l, shape);
    if (!placed) continue;
    const look = leafLook(rnd, shape);
    const [x, y] = toPx(placed.B);
    paintLeaf(P, { ...look, x, y, ang: -l.a, L: placed.L * cell, ws: 0.65 + 0.35 * rnd(), bend: (rnd() - 0.5) * 0.15 });
  }
}

// ———————————————————————————————————————————————— spruce shoots

/**
 * A spruce's shoot, as seen from above: a stem up the square, side shoots off it by turns, angled forward and shorter
 * toward its tip (a flat, narrowing frond), and all of them set close with short, stiff, four-sided needles,
 * standing out to either side and forward, some pointing up at the eye and so foreshortened. Dark, blue-green and
 * glossy on one face; the last of each shoot, this year's growth, pale and yellower.
 */
function paintShoot(P, rnd, toPx, cell) {
  const lean = (rnd() - 0.5) * 0.12, bend = (rnd() - 0.5) * 0.1;
  const main = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8; main.push([lean * t + bend * t * t, 0.03 + 0.9 * t]); }
  const shoots = [];
  for (let y = 0.1, k = 0; y < 0.84; y += 0.07 + rnd() * 0.025, k++) {
    const side = k % 2 ? 1 : -1, [x0, y0, a] = along(main, (y - 0.03) / 0.9);
    const L = (0.36 * Math.pow(1 - (y - 0.1) / 0.85, 0.75) + 0.05) * (0.85 + 0.3 * rnd());
    const ang = a + side * (0.8 + rnd() * 0.25), pts = [[x0, y0]];
    for (let j = 1; j <= 4; j++) {
      const t = j / 4, aj = ang - side * 0.18 * t;
      const p = pts[j - 1];
      pts.push([p[0] + Math.cos(aj) * L / 4, p[1] + Math.sin(aj) * L / 4]);
    }
    shoots.push({ pts, len: L, depth: 1 });
    // On a long one, a short shoot of its own.
    if (L > 0.2) {
      const [x1, y1, a1] = along(pts, 0.45), s2 = -side, L2 = L * 0.35, a2 = a1 + s2 * 0.8;
      shoots.push({ pts: [[x1, y1], [x1 + Math.cos(a2) * L2, y1 + Math.sin(a2) * L2]], len: L2, depth: 2 });
    }
  }
  shoots.push({ pts: main, len: 0.9, depth: 0 });
  const stem = [104, 84, 62];
  for (const sh of shoots) {
    P.stroke(sh.pts.map((p) => toPx(p)), cell * (sh.depth ? 0.007 : 0.012), cell * 0.005, stem);
    const total = sh.len * cell, count = Math.floor(total / 1.25);
    for (let k = 0; k < count; k++) {
      const t = (k + rnd()) / count, [x, y, a] = along(sh.pts, t), p = toPx([x, y]);
      // Out to the sides and forward; one in four up at the eye, short.
      const up = rnd() < 0.25, side = rnd() < 0.5 ? -1 : 1;
      const na = a + side * (up ? 0.1 + rnd() * 0.35 : 0.55 + rnd() * 0.6);
      const nl = cell * (up ? 0.018 : 0.042) * (0.8 + 0.4 * rnd()) * (1 - 0.3 * t) * (sh.depth ? 0.92 : 1.05);
      const fresh = t > 0.72 ? (t - 0.72) / 0.28 : 0, k2 = 0.62 + 0.42 * rnd();
      const col = mix([150, 182, 158], [200, 222, 150], fresh * 0.9).map((c) => c * k2);
      // The square's y runs down the canvas: the angle is flipped to it.
      P.stroke([p, [p[0] + Math.cos(-na) * nl, p[1] + Math.sin(-na) * nl]], 2.2, 0.7, col);
    }
  }
}

// ———————————————————————————————————————————————— the atlas

/** The atlas as pixels: `{ size, data }`, RGBA, `size` square (2048 for broadleaves, 1024 for needles). Pure, for node and the page alike. */
export function paintFoliage({ size, kind = 'broad', seed = 1 } = {}) {
  const n = size ?? (kind === 'needle' ? 1024 : 2048);
  const P = new Paint(n);
  if (kind === 'needle') {
    const half = n >> 1;
    // Needles are drawn whole pixels at a time, so a thin one is not lost to the alpha test.
    const put = (px, py, rgb) => {
      px = Math.round(px); py = Math.round(py);
      if (!P.in(px, py)) return;
      const i = py * n + px;
      P.r[i] = rgb[0]; P.g[i] = rgb[1]; P.b[i] = rgb[2]; P.a[i] = 1;
    };
    const line = (p, q, w0, w1, rgb) => {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), steps = Math.ceil(L * 1.5) + 1;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, ww = (w0 + (w1 - w0) * t) / 2;
        if (ww < 0.75) { put(x, y, rgb); continue; }
        for (let dy = -ww; dy <= ww; dy += 0.5) for (let dx = -ww; dx <= ww; dx += 0.5) if (dx * dx + dy * dy <= ww * ww) put(x + dx, y + dy, rgb);
      }
    };
    for (let q = 0; q < 4; q++) {
      const X0 = (q % 2) * half, Y0 = Math.floor(q / 2) * half;
      P.clip(X0 - 1, Y0 - 1, X0 + half + 1, Y0 + half + 1);
      const rnd = prng(seed * 977 + q * 131 + 7);
      if (q === FAR) paintSpruce(rnd, (X, Y) => [X0 + half * (0.5 + X), Y0 + half * (1 - Y) - 3], half, line);
      else paintShoot(P, rnd, ([X, Y]) => [X0 + half * (0.5 + X), Y0 + half * (1 - Y)], half);
    }
    // Needles are fine: their edges counted a little fuller, so they hold up in the smaller mips.
    for (let i = 0; i < n * n; i++) if (P.a[i] > 0) P.a[i] = Math.min(1, P.a[i] * 1.5);
  } else {
    const cell = n / BROAD_GRID;
    for (const [shape, row] of Object.entries(BROAD)) for (let col = 0; col < BROAD_GRID; col++) {
      const X0 = col * cell, Y0 = row * cell;
      P.clip(X0, Y0, X0 + cell, Y0 + cell);
      const rnd = prng(seed * 977 + row * 131 + col * 17);
      const toPx = ([X, Y]) => [X0 + cell * (0.5 + X), Y0 + cell * (1 - Y)];
      if (col === FAR) paintSpray(P, rnd, toPx, cell, shape);
      else paintSprig(P, rnd, toPx, cell, shape);
    }
  }
  fillClear(P);
  const data = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = P.r[i]; data[i * 4 + 1] = P.g[i]; data[i * 4 + 2] = P.b[i]; data[i * 4 + 3] = Math.round(P.a[i] * 255);
  }
  return { size: n, data };
}

/** The clear ground, colored as the leaves nearest it: averaged down to coarser and coarser levels, then pulled back up into the gaps. */
function fillClear(P) {
  const levels = [];
  let n = P.n, r = new Float32Array(n * n), g = new Float32Array(n * n), b = new Float32Array(n * n), w = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) if (P.a[i] > 0) { r[i] = P.r[i]; g[i] = P.g[i]; b[i] = P.b[i]; w[i] = 1; }
  levels.push({ n, r, g, b, w });
  while (n > 1) {
    const m = n >> 1, R = new Float32Array(m * m), G = new Float32Array(m * m), B = new Float32Array(m * m), W = new Float32Array(m * m);
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const o = y * m + x;
      for (let q = 0; q < 4; q++) {
        const j = (2 * y + (q >> 1)) * n + 2 * x + (q & 1);
        R[o] += r[j] * w[j]; G[o] += g[j] * w[j]; B[o] += b[j] * w[j]; W[o] += w[j];
      }
      if (W[o] > 0) { R[o] /= W[o]; G[o] /= W[o]; B[o] /= W[o]; }
    }
    n = m; r = R; g = G; b = B; w = W;
    levels.push({ n, r, g, b, w });
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const c = levels[l], p = levels[l + 1];
    for (let y = 0; y < c.n; y++) for (let x = 0; x < c.n; x++) {
      const i = y * c.n + x;
      if (c.w[i] > 0) continue;
      const j = (y >> 1) * p.n + (x >> 1);
      c.r[i] = p.r[j]; c.g[i] = p.g[j]; c.b[i] = p.b[j]; c.w[i] = 1e-6;
    }
  }
  const top = levels[0];
  for (let i = 0; i < P.n * P.n; i++) if (P.a[i] <= 0) { P.r[i] = top.r[i] || 120; P.g[i] = top.g[i] || 140; P.b[i] = top.b[i] || 100; }
}

/** A spruce's spray: a stem up the middle, side shoots out and forward to a feathered outline, all thick with needles. */
function paintSpruce(rnd, P, half, line) {
  const outline = (X, Y) => Y > 0.01 && Y < 0.95 && Math.abs(X) <= 0.42 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(Y, 0.62))), 0.9);
  const shoots = [];
  const grow = (X, Y, ang, depth) => {
    // Side shoots of all lengths, so the spray's edge is ragged with their ends.
    const L = reach(outline, X, Y, ang) * (depth ? 0.5 + 0.45 * rnd() : 0.97);
    if (L < 0.04) return;
    const pts = [[X, Y]];
    let a = ang, x = X, y = Y;
    for (let k = 1; k <= 4; k++) {
      a += (rnd() - 0.5) * 0.08;
      x += Math.cos(a) * L / 4; y += Math.sin(a) * L / 4;
      pts.push([x, y]);
    }
    shoots.push({ pts, depth });
    if (depth >= 2) return;
    const kids = depth ? 6 : 12;
    for (let k = 0; k < kids; k++) {
      const t = 0.06 + 0.86 * (k + 0.3 * rnd()) / kids, at = along(pts, t);
      grow(at[0], at[1], at[2] + (k % 2 ? 1 : -1) * (depth ? 0.8 : 1.0) * (0.85 + 0.3 * rnd()), depth + 1);
    }
  };
  grow(0, 0.03, Math.PI / 2 + (rnd() - 0.5) * 0.12, 0);
  const bark = [104, 88, 70];
  for (const sh of shoots) for (let i = 1; i < sh.pts.length; i++) line(P(...sh.pts[i - 1]), P(...sh.pts[i]), sh.depth ? 1.6 : 2.6, sh.depth ? 1.3 : 2.2, bark);
  // The needles: all round each shoot, seen from above a brush of short strokes pointing forward, the deepest
  // green at the base of the shoot and pale new growth at its tip. The finest shoots last, so they lie over the rest.
  shoots.sort((u, v) => u.depth - v.depth);
  for (const sh of shoots) {
    const total = sh.pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - sh.pts[i - 1][0], p[1] - sh.pts[i - 1][1]) : 0), 0);
    const count = Math.floor((total * half) / 1.15);
    for (let k = 0; k < count; k++) {
      const t = (k + rnd()) / count, [x, y, a] = along(sh.pts, t);
      const side = rnd() < 0.5 ? -1 : 1, na = a + side * (0.7 + 0.6 * rnd());
      const nl = (0.026 + 0.012 * rnd()) * (1 - 0.35 * t) * (sh.depth ? 1 : 1.15);
      const shade = 0.66 + 0.4 * rnd(), tip = t > 0.8 ? (t - 0.8) / 0.2 : 0;
      const col = mix([146, 178, 150], [196, 218, 158], tip * 0.85).map((c) => c * shade);
      line(P(x, y), P(x + Math.cos(na) * nl, y + Math.sin(na) * nl), 1.6, 1.1, col);
    }
  }
}

/** The point and heading `t` of the way along a polyline (in the square's frame). */
function along(pts, t) {
  const lens = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); total += l; }
  let d = t * total;
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const u = lens[i] ? Math.min(1, d / lens[i]) : 0, p = pts[i], q = pts[i + 1];
      return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, Math.atan2(q[1] - p[1], q[0] - p[0])];
    }
    d -= lens[i];
  }
  const p = pts[pts.length - 1];
  return [p[0], p[1], Math.PI / 2];
}

/** How much of the atlas is leaf (0 to 1). */
export function coverOf({ size, data }) {
  let on = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) on++;
  return on / (size * size);
}

const cache = new Map();

/** The atlas as a texture (`'broad'` or `'needle'`), made once a kind. */
export function foliageTexture(GFX, kind = 'broad', { size, seed = 1 } = {}) {
  const key = `${kind}:${size}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const { data, size: n } = paintFoliage({ size, kind, seed });
  let t;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    c.getContext('2d').putImageData(new ImageData(data, n, n), 0, 0);
    t = new GFX.CanvasTexture(c);
  } else {
    t = new GFX.DataTexture(data, n, n);
    t.needsUpdate = true;
  }
  // The cards' texture coordinates are laid with the atlas's rows running down, as it is painted.
  t.flipY = false;
  t.colorSpace = GFX.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}
