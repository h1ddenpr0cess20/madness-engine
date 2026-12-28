/** Shapes for the things about the house: soft-edged boxes, turned shapes and pipes, each a mesh in one color of pencil. */
import * as GFX from 'madness-engine/gfx';
import { KIND } from 'madness-engine/print';

const TAU = 2 * Math.PI, unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, i) => v - b[i]);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** `shape` { P, N, I, U } as a geometry. */
export function solid({ P, N, I, U }) {
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(P.flat()), 3)); g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(N.flat()), 3));
  if (U) g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(U.flat()), 2));
  g.setIndex(new GFX.BufferAttribute(new (P.length > 65535 ? Uint32Array : Uint16Array)(I), 1));
  return g;
}
/** A box with its edges rounded by `r`; `bend(p, u)` moves its points after (u: each -1 to 1 across it), `m` faces across each flat. */
export function box(w, h, d, r = 0.01, { m = 1, bend = null, round = 3 } = {}) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const half = [w / 2, h / 2, d / 2], P = [], N = [], I = [];
  const line = (a) => { const flat = half[a] - r, out = Array.from({ length: round }, (_, i) => -1 + i / round), inner = flat > 1e-5 ? Array.from({ length: m + 1 }, (_, i) => [flat * ((2 * i) / m - 1), 0]) : [[0, 0]]; return [...out.map((s) => [-flat, s]), ...inner, ...out.map((s) => [flat, -s]).reverse()]; };
  for (let a = 0; a < 3; a++) for (const side of [-1, 1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3, B = line(b), C = line(c), from = P.length;
    for (const [pb, sb] of B) for (const [pc, sc] of C) { const n = [0, 0, 0]; n[a] = side; n[b] = Math.tan(sb * TAU / 8); n[c] = Math.tan(sc * TAU / 8); const u = unit(n), p = [0, 0, 0]; p[a] = side * (half[a] - r) + u[a] * r; p[b] = pb + u[b] * r; p[c] = pc + u[c] * r; P.push(p); N.push(u); }
    for (let i = 0; i + 1 < B.length; i++) for (let j = 0; j + 1 < C.length; j++) { const q = from + i * C.length + j, t = [q, q + C.length, q + C.length + 1, q, q + C.length + 1, q + 1]; I.push(...(side > 0 ? t : t.reverse())); }
  }
  return solid(bend ? smooth({ P: P.map((p) => bend(p, p.map((v, i) => Math.min(1, Math.max(-1, v / half[i]))))), I }) : { P, N, I });
}
/** Normals out of the triangles, joined where vertices are in one place. */
function smooth(shape) {
  const { P, I } = shape, at = new Map(), one = P.map((p) => { const k = p.map((v) => Math.round(v * 2e4)).join(); if (!at.has(k)) at.set(k, at.size); return at.get(k); }), sum = Array.from({ length: at.size }, () => [0, 0, 0]);
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], n = cross(sub(P[b], P[a]), sub(P[c], P[a])); for (const v of [a, b, c]) for (let q = 0; q < 3; q++) sum[one[v]][q] += n[q]; }
  shape.N = P.map((_, i) => unit(sum[one[i]]));
  return shape;
}
/** Turned: `side` is [radius, height] from the bottom up. A corner is kept by giving its point twice. */
export function turned(side, n = 32) {
  const P = [], N = [], I = [], U = [];
  side.forEach(([r, y], i) => { const a = side[Math.max(0, i - 1)], b = side[Math.min(side.length - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], 0]); for (let j = 0; j <= n; j++) { const q = (j / n) * TAU, c = Math.cos(q), s = Math.sin(q); P.push([r * c, y, r * s]); N.push(unit([t[1] * c, -t[0], t[1] * s])); U.push([j / n, i / (side.length - 1)]); } });
  for (let i = 0; i + 1 < side.length; i++) for (let j = 0; j < n; j++) { const q = i * (n + 1) + j; I.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
  return solid({ P, N, I, U });
}
/** A lump: a ball pushed about by `bump(direction)`. */
export function lump(r, bump = () => 1, n = 28) {
  const P = [], I = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= 2 * n; j++) { const a = (i / n) * Math.PI, b = (j / n) * Math.PI, d = [Math.sin(a) * Math.cos(b), -Math.cos(a), Math.sin(a) * Math.sin(b)], k = r * bump(j === 2 * n ? [Math.sin(a), -Math.cos(a), 0] : d); P.push(d.map((v) => v * k)); }
  for (let i = 0; i < n; i++) for (let j = 0; j < 2 * n; j++) { const q = i * (2 * n + 1) + j, z = q + 2 * n + 1; I.push(q, z, q + 1, q + 1, z, z + 1); }
  return solid(smooth({ P, I }));
}
/** A pipe along `points`; `r` may be a function of how far along (0 to 1). */
export function pipe(points, r, n = 10) {
  const P = [], N = [], I = []; let u = null;
  points.forEach((p, i) => {
    const t = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)])); u = unit(cross(cross(t, u ?? (Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t)); const v = cross(t, u), w = typeof r === 'function' ? r(i / (points.length - 1)) : r;
    for (let j = 0; j <= n; j++) { const q = (j / n) * TAU, d = u.map((x, k) => x * Math.cos(q) + v[k] * Math.sin(q)); P.push(p.map((x, k) => x + d[k] * w)); N.push(d); }
  });
  for (let i = 0; i + 1 < points.length; i++) for (let j = 0; j < n; j++) { const q = i * (n + 1) + j, z = q + n + 1; I.push(q, q + 1, z, q + 1, z + 1, z); }
  return { P, N, I };
}
/** A smooth way through `keys`. */
export function curve(keys, n = 8) {
  const out = []; for (let i = 0; i + 1 < keys.length; i++) { const [a, b, c, d] = [keys[Math.max(0, i - 1)], keys[i], keys[i + 1], keys[Math.min(keys.length - 1, i + 2)]]; for (let j = 0; j < n; j++) { const t = j / n; out.push(b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t ** 3))); } }
  return [...out, keys.at(-1)];
}

export function mesh(geometry, color, { map = null, at, turn, kind = KIND.gear } = {}) {
  const m = new GFX.Mesh(geometry, new GFX.MeshBasicMaterial(map ? { map } : {})); m.frustumCulled = false; Object.assign(m.userData, { kind, tint: map ? [1, 1, 1] : rgb(color) });
  if (at) m.position.set(...at); if (turn) m.rotation.set(...turn);
  return m;
}
export function group(...things) { const g = new GFX.Group(); g.add(...things); return g; }
/** A pipe that is laid again whenever it moves: a cord, a hose. `lay(points)` takes `count` of them. */
export function cord(count, r, color) {
  const geometry = solid(pipe(Array.from({ length: count }, (_, i) => [0, i * 0.01, 0]), r, 7)), m = mesh(geometry, color);
  m.lay = (points) => { const s = pipe(points, r, 7), { position, normal } = geometry.attributes; s.P.forEach((p, i) => position.array.set(p, i * 3)); s.N.forEach((p, i) => normal.array.set(p, i * 3)); position.needsUpdate = normal.needsUpdate = true; };
  return m;
}
