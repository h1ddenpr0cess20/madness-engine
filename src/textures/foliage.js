/**
 * Foliage for leaf cards: a 2 by 2 atlas of sprays, each a branchlet from the bottom middle of its square, forking
 * out to a rounded spray and dense with leaves (or needles) at their true shapes, on a clear ground. The trees in
 * flora (`leafy`, `spruce`) lay their cards over one square of it each.
 *
 * The broadleaf atlas has a square for each kind of tree (`BROAD`): the oak's lobed leaves crowded at the tips of
 * its shoots, the maple's palmate leaves in opposite pairs, the elm's toothed, lopsided leaves in two ranks along
 * zigzag twigs, and the birch's small toothed triangles along fine hanging shoots. The needle atlas is four sprays
 * of spruce: a flat, feathered branchlet thick with short needles, the new growth pale at the tips.
 *
 * Painted in pale, nearly gray green, leaf by leaf lighter and darker, each leaf throwing a little shadow on the
 * ones under it, so the vertex color (a tree's own green) gives the hue and the texture the leaves.
 *
 *     const map = foliageTexture(GFX, 'broad');   // or 'needle'
 *     new GFX.MeshStandardMaterial({ map, alphaTest: 0.5, vertexColors: true });
 *
 * The clear ground takes the color of the leaves round it, so a mip level that blends in a clear pixel does not
 * darken the edge of a leaf.
 */
import { prng } from './pixel-kit.js';

/** Which square of the broadleaf atlas each kind of tree's sprays are in. */
export const BROAD = Object.freeze({ oak: 0, maple: 1, elm: 2, birch: 3 });

/**
 * How each broadleaf's spray is grown: the leaf's length (a fraction of the square), how far apart leaves are along
 * a shoot (in leaf lengths), the angle a leaf leaves its shoot at, whether they are in opposite pairs, how many
 * levels the shoots fork to and at what angle, and the leaf's outline.
 */
const SPRAYS = {
  oak: { leaf: 0.1, gap: 0.5, angle: 0.75, opposite: false, depth: 3, fork: 0.68, sides: 4, rosette: 5, start: 0.15, twig: 3.2, shape: 'oak' },
  maple: { leaf: 0.095, gap: 0.62, angle: 0.95, opposite: true, depth: 2, fork: 0.7, sides: 3, rosette: 3, start: 0.12, twig: 2.6, petiole: 0.45, shape: 'maple' },
  elm: { leaf: 0.068, gap: 0.42, angle: 0.85, opposite: false, depth: 3, fork: 0.7, sides: 4, rosette: 1, start: 0.18, twig: 2.2, zigzag: 0.16, shape: 'elm' },
  birch: { leaf: 0.055, gap: 0.46, angle: 0.8, opposite: false, depth: 3, fork: 0.55, sides: 5, rosette: 1, start: 0.12, twig: 1.6, petiole: 0.3, curve: 0.25, shape: 'birch' },
};

/** A leaf's half-width at `t` along its midrib (0 at the stalk, 1 at the tip), as a fraction of its length; `side` is -1 or 1. */
const BLADES = {
  // White and bur oak: rounded lobes, three or four a side, the deepest in the middle, narrow to the stalk.
  oak: (t, side, k) => {
    if (t < 0.06) return 0.035;
    const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.8) * (0.85 + 0.25 * t);
    const lobe = 0.5 + 0.5 * Math.pow(Math.abs(Math.sin(Math.PI * (t * 3.4 + 0.15 + side * 0.08 + k * 0.1))), 0.6);
    return 0.33 * env * lobe;
  },
  // American elm: an oval with a long point, lopsided at the base, doubly toothed.
  elm: (t, side) => {
    const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.85) * (side > 0 && t < 0.3 ? 1.12 : 1);
    const tooth = 1 - 0.09 * ((t * 26) % 1) - 0.04 * ((t * 13) % 1);
    return 0.27 * env * tooth;
  },
  // Birch: a triangle, broad near the stalk, drawn out to a point, toothed.
  birch: (t) => {
    const env = t < 0.28 ? Math.pow(Math.sin((t / 0.28) * Math.PI / 2), 0.6) : Math.pow((1 - t) / 0.72, 1.05);
    return 0.36 * env * (1 - 0.1 * ((t * 18) % 1));
  },
};

/** The maple's palmate outline, by angle from its midrib, as a fraction of its length: five pointed lobes and a notch at the stalk. */
const MAPLE_LOBES = [[0, 1], [0.92, 0.86], [-0.92, 0.86], [1.85, 0.5], [-1.85, 0.5]];
function mapleRadius(phi) {
  if (Math.abs(phi) > 2.6) return 0.12;
  let r = 0.3;
  for (const [at, len] of MAPLE_LOBES) {
    const d = Math.abs(phi - at) / 0.5;
    if (d < 1) r = Math.max(r, len * Math.pow(Math.cos(d * Math.PI / 2), 0.55));
  }
  return r * (1 + 0.05 * Math.sin(phi * 34));
}

/** The atlas as pixels: `{ size, data }`, RGBA, `size` square. Pure, for node and the page alike. */
export function paintFoliage({ size = 1024, kind = 'broad', seed = 1 } = {}) {
  const n = size, half = n >> 1;
  const r = new Float32Array(n * n), g = new Float32Array(n * n), b = new Float32Array(n * n), a = new Float32Array(n * n);
  // The square being painted, so nothing spills into its neighbor.
  let X0 = 0, Y0 = 0;
  const inside = (px, py) => px >= X0 + 1 && px < X0 + half - 1 && py >= Y0 + 1 && py < Y0 + half - 1;
  const put = (px, py, rgb) => {
    px = Math.round(px); py = Math.round(py);
    if (!inside(px, py)) return;
    const i = py * n + px;
    r[i] = rgb[0]; g[i] = rgb[1]; b[i] = rgb[2]; a[i] = 1;
  };
  /** A twig or a needle: a line from p to q, `w0` pixels across at p and `w1` at q. */
  const line = (p, q, w0, w1, rgb) => {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), steps = Math.ceil(L * 1.5) + 1;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, ww = (w0 + (w1 - w0) * t) / 2;
      if (ww < 0.75) { put(x, y, rgb); continue; }
      for (let dy = -ww; dy <= ww; dy += 0.5) for (let dx = -ww; dx <= ww; dx += 0.5) if (dx * dx + dy * dy <= ww * ww) put(x + dx, y + dy, rgb);
    }
  };
  /** Darkens what is already painted under a shape (`test(px, py)`), in a box: the shadow a leaf throws on the leaves below. */
  const shadow = (bx0, by0, bx1, by1, test, k) => {
    for (let py = Math.max(Y0, by0); py <= Math.min(Y0 + half - 1, by1); py++) for (let px = Math.max(X0, bx0); px <= Math.min(X0 + half - 1, bx1); px++) {
      const i = py * n + px;
      if (a[i] && test(px, py)) { r[i] *= k; g[i] *= k; b[i] *= k; }
    }
  };

  /**
   * A leaf from its stalk at `p` (pixels) along `ang`, `len` pixels long, of outline `shape`, in color `col`: lit on
   * one side of the midrib, darker toward the rim, its veins faintly darker. It throws a shadow down and right first.
   */
  const leaf = (p, ang, len, shape, col, k) => {
    const ca = Math.cos(ang), sa = Math.sin(ang), R = Math.ceil(len * 1.05) + 2;
    const off = [len * 0.08 + 1.5, len * 0.11 + 2];
    let test;
    if (shape === 'maple') {
      // From the stalk's end: the blade is round a point a little up the leaf.
      const c = [p[0] + ca * len * 0.42, p[1] + sa * len * 0.42], rl = len * 0.6;
      const polar = (px, py) => {
        const dx = px - c[0], dy = py - c[1], d = Math.hypot(dx, dy);
        const phi = Math.atan2(-dx * sa + dy * ca, dx * ca + dy * sa);
        return [d / rl, phi];
      };
      test = (px, py) => { const [d, phi] = polar(px, py); return d <= mapleRadius(phi); };
      shadow(Math.floor(c[0] - rl + off[0]), Math.floor(c[1] - rl + off[1]), Math.ceil(c[0] + rl + off[0]), Math.ceil(c[1] + rl + off[1]), (x, y) => test(x - off[0], y - off[1]), 0.66);
      line(p, c, 1.4, 1.1, [118, 104, 70]);
      for (let py = Math.floor(c[1] - rl); py <= c[1] + rl; py++) for (let px = Math.floor(c[0] - rl); px <= c[0] + rl; px++) {
        const [d, phi] = polar(px, py), edge = mapleRadius(phi);
        if (d > edge) continue;
        // Veins run out from the middle to each lobe's point.
        let vein = 1;
        for (const [at] of MAPLE_LOBES) if (Math.abs(phi - at) * d < 0.03 && d > 0.05) vein = 0.84;
        const lit = (phi > 0 ? 1.05 : 0.92) * (1 - 0.25 * Math.pow(d / edge, 3)) * vein * k;
        put(px, py, [col[0] * lit, col[1] * lit, col[2] * lit]);
      }
      return;
    }
    const blade = BLADES[shape], seedK = (p[0] * 0.37 + p[1] * 0.11) % 1;
    const local = (px, py) => {
      const dx = px - p[0], dy = py - p[1];
      return [(dx * ca + dy * sa) / len, (-dx * sa + dy * ca) / len];
    };
    test = (px, py) => { const [t, s] = local(px, py); return t >= 0 && t <= 1 && Math.abs(s) <= blade(t, Math.sign(s) || 1, seedK); };
    shadow(Math.floor(p[0] - R + off[0]), Math.floor(p[1] - R + off[1]), Math.ceil(p[0] + R + off[0]), Math.ceil(p[1] + R + off[1]), (x, y) => test(x - off[0], y - off[1]), 0.66);
    for (let py = Math.floor(p[1] - R); py <= p[1] + R; py++) for (let px = Math.floor(p[0] - R); px <= p[0] + R; px++) {
      const [t, s] = local(px, py);
      if (t < 0 || t > 1) continue;
      const edge = blade(t, Math.sign(s) || 1, seedK);
      if (Math.abs(s) > edge) continue;
      const rim = Math.abs(s) / (edge || 1), rib = Math.abs(s) < 0.012 + 0.008 * (1 - t) ? 0.78 : 1;
      // Side veins: slanting out from the midrib toward the tip.
      const vein = ((t * 9 - Math.abs(s) * 6) % 1 + 1) % 1 < 0.08 ? 0.9 : 1;
      const lit = (s > 0 ? 1.05 : 0.9) * rib * vein * (1 - 0.24 * rim * rim) * k;
      put(px, py, [col[0] * lit, col[1] * lit, col[2] * lit]);
    }
  };

  for (let q = 0; q < 4; q++) {
    X0 = (q % 2) * half; Y0 = Math.floor(q / 2) * half;
    const rnd = prng(seed * 977 + q * 131 + (kind === 'needle' ? 7 : 0));
    // The square's own frame: X across (-0.5 to 0.5), Y up from its foot (0 to 1).
    const P = (X, Y) => [X0 + half * (0.5 + X), Y0 + half * (1 - Y) - 3];
    const twig = [112, 96, 76];
    if (kind === 'needle') paintSpruce(rnd, P, half, line);
    else paintBroad(rnd, P, half, line, leaf, Object.keys(BROAD).find((k) => BROAD[k] === q), twig);
  }

  // The clear ground: the color of the nearest leaves, spread out a few times, so the mips keep the leaves' color.
  for (let pass = 0; pass < 10; pass++) {
    const fill = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (a[i] > 0 || r[i] > 0) continue;
      let sr = 0, sg = 0, sb = 0, c = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx;
        if (a[j] > 0 || r[j] > 0) { sr += r[j]; sg += g[j]; sb += b[j]; c++; }
      }
      if (c) fill.push([i, sr / c, sg / c, sb / c]);
    }
    for (const [i, sr, sg, sb] of fill) { r[i] = sr || 1; g[i] = sg; b[i] = sb; }
  }
  // Past that, the leaves' mean color.
  let mr = 0, mg = 0, mb = 0, mc = 0;
  for (let i = 0; i < n * n; i++) if (a[i] > 0) { mr += r[i]; mg += g[i]; mb += b[i]; mc++; }
  for (let i = 0; i < n * n; i++) if (!a[i] && !r[i]) { r[i] = mr / (mc || 1); g[i] = mg / (mc || 1); b[i] = mb / (mc || 1); }
  const data = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = r[i]; data[i * 4 + 1] = g[i]; data[i * 4 + 2] = b[i]; data[i * 4 + 3] = a[i] > 0 ? 255 : 0;
  }
  return { size: n, data };
}

/** How far from (X, Y) along `ang` to the edge of `outline` (a test of a point in the square's frame). */
function reach(outline, X, Y, ang) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let t = 0;
  while (t < 1.5 && outline(X + dx * (t + 0.01), Y + dy * (t + 0.01))) t += 0.01;
  return t;
}

/**
 * A broadleaf's spray (`SPRAYS[shape]`): a branchlet from the square's foot, its shoots forking out toward a rounded
 * outline, and leaves along them and at their tips.
 */
function paintBroad(rnd, P, half, line, leaf, shape, twig) {
  const S = SPRAYS[shape];
  // A rounded spray narrowing to the stalk, its edge lobed and a few gaps through it, so that, seen from far enough
  // off that the leaves run together, a card is a ragged clump and not a disc.
  const lobes = [0, 1, 2].map((i) => [2 + i * 2 + Math.floor(rnd() * 2), rnd() * Math.PI * 2, 0.2 / (1 + i * 0.7)]);
  const holes = [0, 1, 2].map(() => [(rnd() - 0.5) * 0.4, 0.3 + rnd() * 0.45, 0.04 + rnd() * 0.05]);
  const outline = (X, Y) => {
    if (Y <= 0.02 || Math.abs(X) >= 0.4) return false;
    const dx = X / 0.37, dy = (Y - 0.44) / 0.42, th = Math.atan2(dy, dx);
    let r = 1;
    for (const [k, ph, a] of lobes) r -= a * (0.5 + 0.5 * Math.sin(k * th + ph));
    return dx * dx + dy * dy <= r * r * 1.1 || (Y < 0.2 && Math.abs(X) < 0.03);
  };
  const open = (X, Y) => holes.some(([hx, hy, hr]) => Math.hypot(X - hx, Y - hy) < hr);
  const shoots = [];
  const grow = (X, Y, ang, depth) => {
    const L = reach(outline, X, Y, ang) * (depth === 0 ? 0.96 : 0.9);
    if (L < S.leaf * 0.8) return;
    // A zigzag twig bends a little at each leaf; a birch's shoots curve as they hang.
    const pts = [[X, Y]], segs = 4;
    let a = ang, x = X, y = Y;
    for (let k = 1; k <= segs; k++) {
      if (S.zigzag) a = ang + (k % 2 ? S.zigzag : -S.zigzag);
      if (S.curve) a += (rnd() - 0.5) * S.curve;
      x += Math.cos(a) * L / segs; y += Math.sin(a) * L / segs;
      if (!outline(x, y)) break;
      pts.push([x, y]);
    }
    if (pts.length < 2) return;
    shoots.push({ pts, depth, ang });
    if (depth >= S.depth) return;
    const kids = S.sides - depth;
    for (let k = 0; k < kids; k++) {
      const t = (depth ? 0.15 : 0.08) + 0.78 * (k + 0.5 * rnd()) / kids;
      const at = along(pts, t);
      const sides = S.opposite ? [-1, 1] : [k % 2 ? 1 : -1];
      for (const side of sides) grow(at[0], at[1], at[2] + side * S.fork * (0.8 + 0.4 * rnd()), depth + 1);
    }
  };
  grow(0, 0.03, Math.PI / 2 + (rnd() - 0.5) * 0.2, 0);

  // The leaves: along each shoot past `start`, at the gap, by turns either side (or in pairs); a rosette at its tip.
  const leaves = [];
  const len = S.leaf;
  for (const sh of shoots) {
    const total = sh.pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - sh.pts[i - 1][0], p[1] - sh.pts[i - 1][1]) : 0), 0);
    const count = Math.floor((total * (1 - S.start)) / (len * S.gap));
    for (let k = 0; k < count; k++) {
      const t = S.start + (1 - S.start) * (k + 0.5) / count, [x, y, a] = along(sh.pts, t);
      for (const side of S.opposite ? [-1, 1] : [k % 2 ? 1 : -1]) leaves.push({ X: x, Y: y, ang: a + side * (S.angle + (rnd() - 0.5) * 0.4), len: len * (0.82 + 0.3 * rnd()) });
    }
    const [x, y, a] = along(sh.pts, 1);
    for (let k = 0; k < S.rosette; k++) {
      const spread = S.rosette > 1 ? (k / (S.rosette - 1) - 0.5) * 2.4 : 0;
      leaves.push({ X: x, Y: y, ang: a + spread + (rnd() - 0.5) * 0.3, len: len * (0.9 + 0.3 * rnd()) });
    }
  }
  // The twigs first, then the leaves in a shuffled order, so they lie over each other every which way.
  for (const sh of shoots) for (let i = 1; i < sh.pts.length; i++) {
    const w = Math.max(1, S.twig - sh.depth * 0.9);
    line(P(...sh.pts[i - 1]), P(...sh.pts[i]), w, w * 0.85, twig);
  }
  for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [leaves[i], leaves[j]] = [leaves[j], leaves[i]]; }
  for (const l of leaves) {
    if (open(l.X + Math.cos(l.ang) * l.len * 0.5, l.Y + Math.sin(l.ang) * l.len * 0.5)) continue;
    // On a stalk (a maple's and a birch's are long), then the blade, kept in the square.
    let p = [l.X, l.Y];
    if (S.petiole && shape !== 'maple') {
      const q = [l.X + Math.cos(l.ang) * l.len * S.petiole, l.Y + Math.sin(l.ang) * l.len * S.petiole];
      line(P(...p), P(...q), 1.2, 1, twig);
      p = q;
    }
    let lenFit = l.len;
    const tip = (L) => [p[0] + Math.cos(l.ang) * L, p[1] + Math.sin(l.ang) * L];
    while (lenFit > l.len * 0.55 && (Math.abs(tip(lenFit)[0]) > 0.43 || tip(lenFit)[1] > 0.93 || tip(lenFit)[1] < 0.02)) lenFit *= 0.9;
    if (lenFit <= l.len * 0.55) continue;
    // Each leaf its own shade, and a little yellower or bluer than the next.
    const k = 0.7 + 0.36 * rnd(), hue = rnd();
    const col = hue < 0.5 ? mix([202, 226, 172], [218, 228, 152], hue * 0.8) : mix([202, 226, 172], [186, 220, 190], (hue - 0.5) * 0.8);
    // The square's y runs down the canvas: the angle is flipped to it.
    leaf(P(...p), -l.ang, lenFit * half, shape, col, k);
  }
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

const mix = (u, v, t) => u.map((c, i) => c + (v[i] - c) * t);

/** How much of the atlas is leaf (0 to 1). */
export function coverOf({ size, data }) {
  let on = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) on++;
  return on / (size * size);
}

const cache = new Map();

/** The atlas as a texture (`'broad'` or `'needle'`), made once a kind. */
export function foliageTexture(GFX, kind = 'broad', { size = 1024, seed = 1 } = {}) {
  const key = `${kind}:${size}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const { data } = paintFoliage({ size, kind, seed });
  let t;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0);
    t = new GFX.CanvasTexture(c);
  } else {
    t = new GFX.DataTexture(data, size, size);
    t.needsUpdate = true;
  }
  // The cards' texture coordinates are laid with the atlas's rows running down, as it is painted.
  t.flipY = false;
  t.colorSpace = GFX.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}
