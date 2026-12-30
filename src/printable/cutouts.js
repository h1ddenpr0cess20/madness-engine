/**
 * Cut-out cards (leaves, needles, fringes) as shapes a printer can make. A tree's card is a picture of a spray of leaves or a
 * brush of needles, each a few hundredths of a millimeter across once the tree is shrunk to sit on a desk: printed one by
 * one they would be dust, and as whole cards they print as squares. So the picture on each card is first closed (the gaps
 * between its leaves, narrower than `close`, filled) and opened (strands thinner than `open` taken off), at the size it
 * prints, which leaves the outline of the spray: a pine's brushes, a cherry's clusters of bells.
 *
 * Each card is shaped on its own part of the texture, so one card never spreads onto the next in the atlas.
 */

const INF = 1e20;

/** The squared distance of each cell to the nearest with f = 0, along one line (Felzenszwalb and Huttenlocher). */
function line(f, n, d, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
}

/** Squared distances, w × h, to the nearest cell where `from` is true. */
function distanceTo(from, w, h) {
  const out = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < w * h; i++) out[i] = from(i) ? 0 : INF;
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = out[y * w + x]; line(f, h, d, v, z); for (let y = 0; y < h; y++) out[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = out[y * w + x]; line(f, w, d, v, z); for (let x = 0; x < w; x++) out[y * w + x] = d[x]; }
  return out;
}

const grow = (m, w, h, r) => { const d = distanceTo((i) => m[i], w, h); return Uint8Array.from(d, (x) => (x <= r * r ? 1 : 0)); };
const shrink = (m, w, h, r) => { const d = distanceTo((i) => !m[i], w, h); return Uint8Array.from(d, (x) => (x > r * r ? 1 : 0)); };

/**
 * `cutouts` (gather's) shaped for printing at `scale`: P is the triangles' corners in mm, 9 a triangle. `close` and `open` in
 * mm (0.6 and 0.3); 0 for both prints each leaf as it is drawn. Each mask gains `outside`: how far each texel is from the
 * shape, in mm.
 */
export function shapeCutouts(cutouts, P, { close = 0.6, open = 0.3 } = {}) {
  if (!cutouts) return cutouts;
  const { cut, uvs, masks } = cutouts, T = cut.length;
  // Each card's part of its texture, in texels, and how big a texel prints there.
  const parts = masks.map(() => new Map());
  for (let t = 0; t < T; t++) {
    const k = cut[t];
    if (k < 0) continue;
    const m = masks[k], tr = m.transform, px = [], py = [];
    for (let j = 0; j < 3; j++) {
      const u = uvs[6 * t + 2 * j], v = uvs[6 * t + 2 * j + 1];
      let x = tr[0] * u + tr[1] * v + tr[2], y = tr[3] * u + tr[4] * v + tr[5];
      if (m.flip) y = 1 - y;
      px.push(x * m.width); py.push(y * m.height);
    }
    const x0 = Math.floor(Math.min(...px)), x1 = Math.ceil(Math.max(...px)), y0 = Math.floor(Math.min(...py)), y1 = Math.ceil(Math.max(...py));
    // (A texture that tiles, or a card past its edges, is left as it is drawn.)
    if (x0 < 0 || y0 < 0 || x1 > m.width || y1 > m.height || x1 - x0 < 2 || y1 - y0 < 2) continue;
    const texels = Math.abs((px[1] - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (py[1] - py[0])) / 2;
    const o = 9 * t, ab = [0, 1, 2].map((i) => P[o + 3 + i] - P[o + i]), ac = [0, 1, 2].map((i) => P[o + 6 + i] - P[o + i]);
    const area = Math.hypot(ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]) / 2;
    if (!(texels > 0 && area > 0)) continue;
    const key = `${x0} ${y0} ${x1} ${y1}`, part = parts[k].get(key) ?? { x0, y0, x1, y1, texels: 0, area: 0 };
    part.texels += texels; part.area += area;
    parts[k].set(key, part);
  }
  const shaped = masks.map((m, k) => {
    // How far each texel is outside the shape, in mm, so that its edges are where they are and not in steps of the grid.
    const outside = new Float32Array(m.solid.length).fill(1e9);
    if (!parts[k].size) { for (let i = 0; i < outside.length; i++) if (m.solid[i]) outside[i] = 0; return { ...m, outside }; }
    const solid = new Uint8Array(m.solid.length);
    // Parts that overlap (one card's corner of another's) are shaped as one.
    const rects = merge([...parts[k].values()]);
    for (const { x0, y0, x1, y1, texels, area } of rects) {
      const w = x1 - x0, h = y1 - y0, mm = Math.sqrt(area / texels), pad = Math.ceil((close / 2) / mm) + 1;
      // The card's part, with room round it, so that what reaches its edge is closed as well as what is inside.
      const W = w + 2 * pad, H = h + 2 * pad;
      let crop = new Uint8Array(W * H);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) crop[(y + pad) * W + x + pad] = m.solid[(y + y0) * m.width + x + x0];
      const rc = close / 2 / mm, ro = open / 2 / mm;
      if (rc >= 0.5) crop = shrink(grow(crop, W, H, rc), W, H, rc);
      if (ro >= 0.5) crop = grow(shrink(crop, W, H, ro), W, H, ro);
      const away = distanceTo((i) => crop[i], W, H);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const c = (y + pad) * W + x + pad, i = (y + y0) * m.width + x + x0;
        if (crop[c]) solid[i] = 1;
        outside[i] = Math.min(outside[i], Math.sqrt(away[c]) * mm);
      }
    }
    return { ...m, solid, outside };
  });
  return { cut, uvs, masks: shaped };
}

/** Rectangles that overlap, as one each: their outer bounds, texels and area summed. */
function merge(rects) {
  const out = [];
  for (const r of rects) {
    let into = { ...r };
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < out.length; i++) {
        const o = out[i];
        if (o.x0 < into.x1 && into.x0 < o.x1 && o.y0 < into.y1 && into.y0 < o.y1) {
          into = { x0: Math.min(o.x0, into.x0), y0: Math.min(o.y0, into.y0), x1: Math.max(o.x1, into.x1), y1: Math.max(o.y1, into.y1), texels: o.texels + into.texels, area: o.area + into.area };
          out.splice(i, 1);
          again = true;
          break;
        }
      }
    }
    out.push(into);
  }
  return out;
}
