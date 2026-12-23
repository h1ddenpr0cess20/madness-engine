/**
 * Building a weapon out of sheets, bars and boards: each is added to a pile under the material it is made of, and a pile
 * becomes one mesh, so a shield of a dozen planks and forty nails draws in three or four calls.
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** The same numbers from the same seed. */
export function random(seed) {
  let a = (Math.floor(seed) >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function createPile() {
  const piles = new Map();
  const of = (key) => { if (!piles.has(key)) piles.set(key, { pos: [], nor: [], uv: [], col: [], idx: [] }); return piles.get(key); };

  /** Adds points and faces. `uv(p, n, i)` where the material lies on it; `tint` [r, g, b] over its color; `flat` for hard edges between faces. */
  function add(key, points, faces, { uv = (p) => [p[1], p[0]], tint = [1, 1, 1], flat = false } = {}) {
    const o = of(key), tone = typeof tint === 'function' ? tint : () => tint;
    if (flat) { faces = faces.map((f, i) => [3 * i, 3 * i + 1, 3 * i + 2].map((k, e) => [k, f[e]])); const spread = []; for (const f of faces) for (const [k, i] of f) spread[k] = points[i]; points = spread; faces = faces.map((f) => f.map(([k]) => k)); }
    const base = o.pos.length / 3, nor = points.map(() => [0, 0, 0]);
    for (const [a, b, c] of faces) { const n = cross(sub(points[b], points[a]), sub(points[c], points[a])); for (const v of [a, b, c]) for (let k = 0; k < 3; k++) nor[v][k] += n[k]; }
    points.forEach((p, i) => { const n = unit(nor[i]); o.pos.push(...p); o.nor.push(...n); o.uv.push(...uv(p, n, i)); o.col.push(...tone(p, i)); });
    for (const f of faces) o.idx.push(f[0] + base, f[1] + base, f[2] + base);
    return pile;
  }
  /** A sheet of `rows` by `cols` faces, its points `at(u, v)`. Its front is the side u × v comes out of. */
  function sheet(key, rows, cols, at, options) {
    const points = [], faces = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) points.push(at(r / rows, c / cols));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; faces.push([a, b, a + 1], [a + 1, b, b + 1]); }
    return add(key, points, faces, options);
  }
  /** A round bar through `points`, `r` thick (or `r(t)`), closed at its ends. */
  function bar(key, points, r, { sides = 8, ...options } = {}) {
    const n = points.length, thick = typeof r === 'function' ? r : () => r, out = [], faces = [];
    let u = null;
    points.forEach((p, i) => {
      const d = unit(sub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]));
      u = unit(cross(cross(d, u ?? (Math.abs(d[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])), d));
      const w = cross(d, u), k = thick(i / (n - 1));
      for (let s = 0; s < sides; s++) { const a = s / sides * Math.PI * 2, c = Math.cos(a) * k, e = Math.sin(a) * k; out.push([p[0] + u[0] * c + w[0] * e, p[1] + u[1] * c + w[1] * e, p[2] + u[2] * c + w[2] * e]); }
    });
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + (s + 1) % sides; faces.push([a, b, a + sides], [b, b + sides, a + sides]); }
    const first = out.length;
    out.push(points[0], points[n - 1]);
    for (let s = 0; s < sides; s++) { const e = (s + 1) % sides, z = (n - 1) * sides; faces.push([first, e, s], [first + 1, z + s, z + e]); }
    return add(key, out, faces, options);
  }
  /** A box about `c`, `size` its half-sizes along `axes`. */
  function box(key, c, size, { axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], ...options } = {}) {
    const P = [], F = [];
    for (let i = 0; i < 8; i++) P.push([0, 1, 2].map((k) => c[k] + axes[0][k] * size[0] * (i & 1 ? 1 : -1) + axes[1][k] * size[1] * (i & 2 ? 1 : -1) + axes[2][k] * size[2] * (i & 4 ? 1 : -1)));
    for (const [a, b, d, e] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) F.push([a, b, d], [a, d, e]);
    return add(key, P, F, { flat: true, ...options });
  }
  /** A domed head (a nail's, a rivet's, a boss) at `p` facing `n`, `r` across the half and `h` high. */
  function dome(key, p, n, r, h = r * 0.6, { rings = 3, sides = 10, ...options } = {}) {
    const z = unit(n), x = unit(cross(Math.abs(z[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], z)), y = cross(z, x);
    return sheet(key, rings, sides, (u, v) => { const a = v * Math.PI * 2, q = Math.sin(u * Math.PI / 2) * r, e = Math.cos(u * Math.PI / 2) * h; return [0, 1, 2].map((k) => p[k] + x[k] * Math.cos(a) * q + y[k] * Math.sin(a) * q + z[k] * e); }, options);
  }
  /** Every pile as a mesh in `materials[key]`. */
  function meshes(GFX, materials) {
    return [...piles].map(([key, o]) => {
      const g = new GFX.BufferGeometry();
      for (const [name, list, size] of [['position', o.pos, 3], ['normal', o.nor, 3], ['uv', o.uv, 2], ['color', o.col, 3]]) g.setAttribute(name, new GFX.BufferAttribute(new Float32Array(list), size));
      g.setIndex(new GFX.BufferAttribute(o.pos.length / 3 > 65535 ? new Uint32Array(o.idx) : new Uint16Array(o.idx), 1));
      g.computeBoundingSphere();
      const mesh = new GFX.Mesh(g, materials[key]);
      materials[key].vertexColors = true;
      mesh.name = key;
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  }
  const pile = { add, sheet, bar, box, dome, meshes };
  return pile;
}
