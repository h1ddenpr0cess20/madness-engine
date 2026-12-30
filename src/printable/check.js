/**
 * What a slicer will think of a mesh: whether it is closed (watertight: every edge has exactly two triangles), whether they all
 * face the same way out (each edge is gone along once each way), how much it holds, its size, and how many separate pieces it is
 * and how many of those float above the plate (they need supports, or to be glued on after).
 */
export function checkSolid({ vertices, triangles }) {
  const V = vertices.length / 3, T = triangles.length / 3, edges = new Map();
  let open = 0, twisted = 0, volume = 0;
  for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) {
    const a = triangles[3 * t + j], b = triangles[3 * t + ((j + 1) % 3)], key = a < b ? a * V + b : b * V + a;
    const e = edges.get(key) ?? edges.set(key, [0, 0]).get(key);
    e[a < b ? 0 : 1]++;
  }
  for (const [forward, back] of edges.values()) { if (forward + back !== 2) open++; else if (forward !== 1) twisted++; }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], vertices[i + k]); hi[k] = Math.max(hi[k], vertices[i + k]); }
  // Pieces: triangles joined by their corners.
  const up = Int32Array.from({ length: V }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < T; t++) {
    const [a, b, c] = [0, 1, 2].map((j) => triangles[3 * t + j]), A = 3 * a, B = 3 * b, C = 3 * c;
    up[root(b)] = root(a); up[root(c)] = root(a);
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [A, A + 1, A + 2, B, B + 1, B + 2, C, C + 1, C + 2].map((i) => vertices[i]);
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  const lowest = new Map();
  for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) { const v = triangles[3 * t + j], r = root(v), z = vertices[3 * v + 2]; if (!(lowest.get(r) <= z)) lowest.set(r, z); }
  const floating = [...lowest.values()].filter((z) => z > lo[2] + 0.5).length;
  return {
    watertight: T > 0 && open === 0,
    outward: T > 0 && open === 0 && twisted === 0 && volume > 0,
    triangles: T,
    vertices: V,
    volume,
    size: [0, 1, 2].map((k) => (T ? hi[k] - lo[k] : 0)),
    min: lo, max: hi,
    pieces: lowest.size,
    floating,
  };
}
