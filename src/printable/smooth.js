/**
 * Smoothing for the surface the grid gives. Where the model's surface is crisp (a rim of armor, a strand of hair, a car's
 * panel) the grid leaves teeth a step high along it, and they print as ridges. Taubin's smoothing takes them out: each vertex
 * is moved toward the middle of its neighbors, then a little further back the other way, again and again. Steps a grid
 * step across go; the model's own shapes, many steps across, stay, and it does not shrink as plain averaging does.
 *
 * It only moves vertices, so a closed surface stays closed, every edge still between two triangles. What is `locked` (the
 * flat bottom, the stand) does not move, so it stays flat and crisp.
 */

/** How much smoothing each setting is: how many rounds of it. Each reaches about a grid step, so the finer the grid, the less of the model's own detail it touches. */
export const SMOOTHING = Object.freeze({ off: 0, low: 3, medium: 6, high: 12 });

/**
 * `vertices` (Float32Array or Float64Array, x y z) smoothed in place over `rounds` rounds, along `triangles`' edges.
 * `locked(i)` says which vertices are held.
 */
export function smooth(vertices, triangles, { rounds = SMOOTHING.medium, locked = () => false, lambda = 0.5, mu = -0.53 } = {}) {
  if (!(rounds > 0)) return vertices;
  const V = vertices.length / 3, T = triangles.length / 3;
  // Each vertex's neighbors, by the triangles round it: on a closed surface each neighbor comes twice, so each counts alike.
  const start = new Uint32Array(V + 1);
  for (let i = 0; i < triangles.length; i++) start[triangles[i] + 1] += 2;
  for (let v = 0; v < V; v++) start[v + 1] += start[v];
  const next = start.slice(0, V), around = new Uint32Array(start[V]);
  for (let t = 0; t < T; t++) {
    const a = triangles[3 * t], b = triangles[3 * t + 1], c = triangles[3 * t + 2];
    around[next[a]++] = b; around[next[a]++] = c;
    around[next[b]++] = c; around[next[b]++] = a;
    around[next[c]++] = a; around[next[c]++] = b;
  }
  const held = new Uint8Array(V);
  for (let v = 0; v < V; v++) if (locked(v)) held[v] = 1;
  const p = Float64Array.from(vertices), q = new Float64Array(p.length);
  for (let r = 0; r < 2 * rounds; r++) {
    const f = r % 2 ? mu : lambda;
    for (let v = 0; v < V; v++) {
      const o = 3 * v;
      if (held[v] || start[v + 1] === start[v]) { q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2]; continue; }
      let x = 0, y = 0, z = 0;
      for (let k = start[v]; k < start[v + 1]; k++) { const w = 3 * around[k]; x += p[w]; y += p[w + 1]; z += p[w + 2]; }
      const n = start[v + 1] - start[v];
      q[o] = p[o] + f * (x / n - p[o]); q[o + 1] = p[o + 1] + f * (y / n - p[o + 1]); q[o + 2] = p[o + 2] + f * (z / n - p[o + 2]);
    }
    p.set(q);
  }
  vertices.set(p);
  return vertices;
}
