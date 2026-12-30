/**
 * Small things made of sheets, balls and tubes: what gear, shoes and piercings are put together from, for the shonen figures, and the heroes' jewelry.
 */

const TAU = Math.PI * 2;
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The normals of a mesh: each its triangles' own, by how big they are. */
export function normalsOf(P, T) {
  const N = new Float32Array(P.length);
  for (let i = 0; i < T.length; i += 3) {
    const [a, b, c] = [T[i] * 3, T[i + 1] * 3, T[i + 2] * 3];
    const u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), w = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const o of [a, b, c]) for (let k = 0; k < 3; k++) N[o + k] += n[k];
  }
  for (let v = 0; v < N.length; v += 3) {
    const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1;
    for (let k = 0; k < 3; k++) N[v + k] /= l;
  }
  return N;
}

/** A sheet of `rows` × `cols` points (`point(i, j)`), facing `out(p, i, j)`; joined round if `round`. */
export function sheet(rows, cols, point, round, out) {
  const position = new Float32Array(rows * cols * 3), index = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) position.set(point(i, j), (i * cols + j) * 3);
  for (let i = 0; i + 1 < rows; i++) {
    for (let j = 0; j < (round ? cols : cols - 1); j++) {
      const a = i * cols + j, b = i * cols + ((j + 1) % cols), c = a + cols, d = b + cols;
      index.push(a, b, c, b, d, c);
    }
  }
  // Wound to face out, by most of it.
  const N = normalsOf(position, index);
  let sum = 0;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const o = (i * cols + j) * 3, d = out(position.slice(o, o + 3), i, j); sum += N[o] * d[0] + N[o + 1] * d[1] + N[o + 2] * d[2]; }
  if (sum < 0) for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]];
  return { position, index };
}

/** Parts as they are gathered: sheets and loose triangles of a surface each. */
export function maker(bone) {
  const out = new Map();
  const part = (name, material, gear) => { const key = `${gear} ${name}`; if (!out.has(key)) out.set(key, { name: key, material, gear, position: [], index: [], normal: [] }); return out.get(key); };
  const api = {
    add(gear, name, material, { position, index }, facing = null) {
      const p = part(name, material, gear), first = p.position.length / 3, N = facing ? null : normalsOf(position, index);
      for (let v = 0; v < position.length; v += 3) { p.position.push(position[v], position[v + 1], position[v + 2]); p.normal.push(...(facing ? facing([position[v], position[v + 1], position[v + 2]]) : [N[v], N[v + 1], N[v + 2]])); }
      for (const i of index) p.index.push(first + i);
    },
    /** A cord through `path`, `r(t)` thick, closed round if `loop`. */
    tube(gear, name, material, path, r, { around = 8, loop = false, flat = 1 } = {}) {
      const n = path.length, thick = typeof r === 'number' ? () => r : r;
      let u = null;
      const rings = path.map((p, i) => {
        const a = path[loop ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[loop ? (i + 1) % n : Math.min(n - 1, i + 1)], t = unit([0, 1, 2].map((k) => b[k] - a[k]));
        const by = u ?? (Math.abs(t[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1]), along = by.reduce((s, v, k) => s + v * t[k], 0);
        u = unit(by.map((v, k) => v - along * t[k]));
        const w = cross(t, u), R = thick(i / (n - 1));
        return Array.from({ length: around }, (_, j) => { const g = (j / around) * TAU; return [0, 1, 2].map((k) => p[k] + (u[k] * Math.cos(g) * flat + w[k] * Math.sin(g)) * R); });
      });
      const rows = loop ? [...rings, rings[0]] : [rings[0].map(() => path[0]), ...rings, rings[0].map(() => path[n - 1])], mids = loop ? [...path, path[0]] : [path[0], ...path, path[n - 1]];
      api.add(gear, name, material, sheet(rows.length, around, (i, j) => rows[i][j], true, (p, i) => [0, 1, 2].map((k) => p[k] - mids[i][k])));
    },
    parts: () => [...out.values()].map(({ name, material, gear, position, normal, index }) => {
      const count = position.length / 3, skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4);
      for (let v = 0; v < count; v++) { skinIndex[v * 4] = bone; skinWeight[v * 4] = 1; }
      return { name, material, gear, count, position: Float32Array.from(position), normal: Float32Array.from(normal), index: Uint16Array.from(index), skinIndex, skinWeight, uv: null, shape: undefined, delta: null, eyes: null };
    }),
  };
  return api;
}

/** The skin of the front of the face, `body` (at rest) in the frame of `frame` (face.js's headFrame): `lay(x, y)`, the foremost point before (x, y) there and which way it faces. */
export function faceBefore({ position: P, normal: N, index: T }, frame, [x0, y0, x1, y1]) {
  const near = [], at = (v) => frame.into([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
  for (let i = 0; i < T.length; i += 3) {
    const q = [0, 1, 2].map((j) => at(T[i + j]));
    if (q[0][2] > 0.02 && Math.max(q[0][0], q[1][0], q[2][0]) > x0 && Math.min(q[0][0], q[1][0], q[2][0]) < x1 && Math.max(q[0][1], q[1][1], q[2][1]) > y0 && Math.min(q[0][1], q[1][1], q[2][1]) < y1) near.push([i, q]);
  }
  return (x, y) => {
    let best = { p: [x, y, 0.06], n: [0, 0, 1] }, front = -Infinity;
    for (const [i, [A, B, C]] of near) {
      const D = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
      if (Math.abs(D) < 1e-14) continue;
      const u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / D, v = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / D, w = 1 - u - v, z = u * A[2] + v * B[2] + w * C[2];
      if (u < -1e-6 || v < -1e-6 || w < -1e-6 || z <= front) continue;
      front = z;
      best = { p: [x, y, z], n: unit([0, 1, 2].map((j) => u * N[T[i] * 3 + j] + v * N[T[i + 1] * 3 + j] + w * N[T[i + 2] * 3 + j])) };
    }
    return best;
  };
}

/** A ball `r` across at `c`, of so many facets `up` it and `round` it. */
export const ball = (c, r, up = 8, round = 14) => sheet(up + 1, round, (i, j) => { const e = (i / up) * Math.PI, g = (j / round) * TAU; return [c[0] + r * Math.sin(e) * Math.cos(g), c[1] + r * Math.cos(e), c[2] + r * Math.sin(e) * Math.sin(g)]; }, true, (p) => p.map((v, q) => v - c[q]));
