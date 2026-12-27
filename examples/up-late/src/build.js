/** Makes things out of soft-edged boxes, turned shapes and tubes, and puts them together into one mesh with its line round it. */
import * as GFX from 'madness-engine/gfx';
import { linear } from './look.js';

const TAU = 2 * Math.PI, unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, i) => v - b[i]);

/** Normals out of the triangles, joined where `same` vertices are in one place. */
function smooth(shape) {
  const { P, I } = shape, N = P.map(() => [0, 0, 0]), at = new Map(), one = P.map((p) => { const k = p.map((v) => Math.round(v * 2e4)).join(); if (!at.has(k)) at.set(k, at.size); return at.get(k); }), sum = Array.from({ length: at.size }, () => [0, 0, 0]);
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], n = cross(sub(P[b], P[a]), sub(P[c], P[a])); for (const v of [a, b, c]) for (let q = 0; q < 3; q++) sum[one[v]][q] += n[q]; }
  shape.N = N.map((_, i) => unit(sum[one[i]]));
  return shape;
}

/** A box with its edges rounded by `r`, `m` faces across each flat; `bend(p, u)` moves its points after (u: each -1 to 1 across it), for cushions. */
export function box(w, h, d, r = 0.01, { m = 1, bend = null, round = 3 } = {}) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const half = [w / 2, h / 2, d / 2], P = [], N = [], I = [];
  const line = (a) => { const flat = half[a] - r, out = []; for (let i = 0; i < round; i++) out.push(-1 + i / round); const inner = flat > 1e-5 ? Array.from({ length: m + 1 }, (_, i) => [flat * ((2 * i) / m - 1), 0]) : [[0, 0]]; return [...out.map((s) => [-flat, s]), ...inner, ...out.map((s) => [flat, -s]).reverse()]; };
  for (let a = 0; a < 3; a++) for (const side of [-1, 1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3, B = line(b), C = line(c), from = P.length;
    for (const [pb, sb] of B) for (const [pc, sc] of C) {
      const n = [0, 0, 0]; n[a] = side; n[b] = Math.tan(sb * TAU / 8); n[c] = Math.tan(sc * TAU / 8); const u = unit(n), p = [0, 0, 0]; p[a] = side * (half[a] - r) + u[a] * r; p[b] = pb + u[b] * r; p[c] = pc + u[c] * r; P.push(p); N.push(u);
    }
    for (let i = 0; i + 1 < B.length; i++) for (let j = 0; j + 1 < C.length; j++) { const q = from + i * C.length + j, t = [q, q + C.length, q + C.length + 1, q, q + C.length + 1, q + 1]; I.push(...(side > 0 ? t : t.reverse())); }
  }
  const shape = { P, N, I };
  if (!bend) return shape;
  shape.P = P.map((p) => bend(p, p.map((v, i) => clamp(v / half[i], -1, 1))));
  return smooth(shape);
}
/** Stuffing: it swells between its seams, by `by`, and has the dents of `dents` [x, z, how wide, how deep] in its top. */
export const stuffed = (w, h, d, r, by, dents = [], seed = 1) => box(w, h, d, r, { m: 30, round: 4, bend: (p, u) => {
  const s = (i) => (1 - u[i] ** 4), q = [...p], wave = 0.10 * by * Math.sin(p[0] * 21 + seed * 3) * Math.sin(p[2] * 17 + p[1] * 13 + seed);
  q[1] += Math.sign(p[1]) * Math.abs(u[1]) * (by * s(0) * s(2) + wave); q[0] += Math.sign(p[0]) * Math.abs(u[0]) ** 2 * by * 0.5 * s(1) * s(2); q[2] += Math.sign(p[2]) * Math.abs(u[2]) ** 2 * by * 0.55 * s(1) * s(0);
  if (u[1] > 0) for (const [x, z, wide, deep] of dents) q[1] -= u[1] * deep * Math.exp(-((p[0] - x) ** 2 + (p[2] - z) ** 2) / (wide * wide));
  return q;
} });
/** Turned: `side` is [radius, height] from the bottom up. Corners are kept by giving a point twice. */
export function turned(side, n = 28) {
  const P = [], N = [], I = [];
  side.forEach(([r, y], i) => { const a = side[Math.max(0, i - 1)], b = side[Math.min(side.length - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], 0]); for (let j = 0; j <= n; j++) { const q = (j / n) * TAU, c = Math.cos(q), s = Math.sin(q); P.push([r * c, y, r * s]); N.push(unit([t[1] * c, -t[0], t[1] * s])); } });
  for (let i = 0; i + 1 < side.length; i++) for (let j = 0; j < n; j++) { const q = i * (n + 1) + j; I.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
  return { P, N, I };
}
export const can = (r, h, c = 0.004, n = 24) => turned([[0.0001, 0], [r - c, 0], [r - c * 0.3, c * 0.3], [r, c], [r, h - c], [r - c * 0.3, h - c * 0.3], [r - c, h], [0.0001, h]], n);
export function ball(r, n = 18) { return turned(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.max(1e-4, r * Math.sin(a)), -r * Math.cos(a)]; }), n * 2); }
/** A cord or a pipe along `points`. */
export function tube(points, r, n = 8, shut = false) {
  const P = [], N = [], I = []; let u = null;
  points.forEach((p, i) => { const a = points[shut ? (i + points.length - 1) % points.length : Math.max(0, i - 1)], b = points[shut ? (i + 1) % points.length : Math.min(points.length - 1, i + 1)], t = unit(sub(b, a)); u = unit(cross(cross(t, u ?? (Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t)); const v = cross(t, u), w = typeof r === 'function' ? r(i / (points.length - 1)) : r;
    for (let j = 0; j <= n; j++) { const q = (j / n) * TAU, d = u.map((x, k) => x * Math.cos(q) + v[k] * Math.sin(q)); P.push(p.map((x, k) => x + d[k] * w)); N.push(d); } });
  const rows = points.length - (shut ? 0 : 1);
  for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) { const q = i * (n + 1) + j, z = ((i + 1) % points.length) * (n + 1) + j; I.push(q, q + 1, z, q + 1, z + 1, z); }
  return { P, N, I };
}
/** A smooth way through `keys`. */
export function curve(keys, n = 8) {
  const out = []; for (let i = 0; i + 1 < keys.length; i++) { const [a, b, c, d] = [keys[Math.max(0, i - 1)], keys[i], keys[i + 1], keys[Math.min(keys.length - 1, i + 2)]]; for (let j = 0; j < n; j++) { const t = j / n; out.push(b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t ** 3))); } }
  return [...out, keys.at(-1)];
}
/** The seam round a cushion `w` by `d`, corners rounded. */
export const round = (w, d, r, y = 0) => Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * TAU, c = Math.cos(a), s = Math.sin(a), q = (v) => Math.sign(v) * Math.abs(v) ** 0.35; return [q(c) * w / 2 * (1 - r * 0.02), y, q(s) * d / 2 * (1 - r * 0.02)]; });

export class Build {
  constructor() { this.P = []; this.N = []; this.C = []; this.U = []; this.I = []; this.solids = []; this.soft = []; }
  /** `at` [x, y, z], `turn` [x, y, z] about its own middle first (z, then y, then x last); `kind` 0 a plain thing, 1 burning, 2 glass or steel; `line` false for no line round it; `soft`: it gives under what is on it (`give`). */
  add(shape, color, { at = [0, 0, 0], turn = [0, 0, 0], kind = 0, line = true, soft = false } = {}) {
    this.solids.push([this.I.length, this.I.length + shape.I.length]);
    const from = this.P.length / 3, m = new GFX.Matrix4().makeRotationFromEuler(new GFX.Euler(...turn)), v = new GFX.Vector3(), c = typeof color === 'string' ? linear(color) : color;
    shape.P.forEach((p, i) => { v.set(...p).applyMatrix4(m); this.P.push(v.x + at[0], v.y + at[1], v.z + at[2]); v.set(...shape.N[i]).applyMatrix4(m); this.N.push(v.x, v.y, v.z); this.C.push(...(typeof c === 'function' ? c(p) : c)); this.U.push(kind, line ? 2 : -3); });
    if (soft) this.soft.push([from, from + shape.P.length, this.I.length, this.I.length + shape.I.length]);
    for (const i of shape.I) this.I.push(from + i);
    return this;
  }
  geometry() { const g = new GFX.BufferGeometry(); for (const [n, a, k] of [['position', this.P, 3], ['normal', this.N, 3], ['uv', this.U, 2], ['color', this.C, 3]]) g.setAttribute(n, new GFX.BufferAttribute(new Float32Array(a), k)); g.setIndex(this.I); return g; }
  /** A group: the thing, and the line round it. */
  done(look) { const g = this.geometry(), all = new GFX.Group(); all.solids = this.solids; all.soft = this.soft; for (const m of [look.thing, look.line]) { const mesh = new GFX.Mesh(g, m); mesh.frustumCulled = false; all.add(mesh); } return all; }
}

/** Presses what is soft in `group` down under `points` ([x, y, z] in its own space, of somebody on it): nothing of it is left above them, and it rises from there as a cushion does. */
export function give(group, points, { cell = 0.012, wide = 0.10, steep = 0.75 } = {}) {
  const g = group.children[0].geometry, P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array ?? g.index;
  for (const [from, to, first, last] of group.soft) {
    const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let v = from; v < to; v++) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], P[v * 3 + q]); hi[q] = Math.max(hi[q], P[v * 3 + q]); }
    const least = lo[1] + 0.12 * (hi[1] - lo[1]), under = new Map();
    for (const [x, y, z] of points) { if (y > hi[1] + 0.02 || y < least || x < lo[0] || x > hi[0] || z < lo[2] || z > hi[2] + 0.01) continue; const k = `${Math.floor(x / cell)},${Math.floor(z / cell)}`; if (!(under.get(k) <= y)) under.set(k, y); }
    if (!under.size) continue;
    const reach = Math.ceil(wide / cell);
    for (let v = from; v < to; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (y < least) continue; let top = y;
      const a = Math.floor(x / cell), b = Math.floor(z / cell); for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) { const h = under.get(`${a + i},${b + j}`); if (h !== undefined) { const d = Math.max(0, Math.hypot((a + i + 0.5) * cell - x, (b + j + 0.5) * cell - z) - 0.022); top = Math.min(top, h - 0.004 + steep * d + 3 * d * d); } }
      P[v * 3 + 1] = Math.max(top, least);
    }
    const shape = smooth({ P: Array.from({ length: to - from }, (_, i) => [...P.subarray((from + i) * 3, (from + i) * 3 + 3)]), I: Array.from(I.slice ? I.slice(first, last) : I.subarray(first, last), (i) => i - from) });
    shape.N.forEach((n, i) => N.set(n, (from + i) * 3));
  }
  g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
}
