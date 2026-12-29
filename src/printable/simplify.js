/**
 * Fewer triangles for the same shape. The grid gives a triangle or two for every step of the surface, flat or not: millions
 * for a person, which a slicer opens slowly. Edges are collapsed, cheapest first, by how far the surface would move (the
 * quadric error of Garland and Heckbert, in sweeps as Forstmann does it), while it would move less than `tolerance` mm, far
 * less than a printer can show.
 *
 * It keeps the surface closed and every edge between two triangles: an edge is only collapsed where its two ends share no
 * neighbors but the two corners across it, and where no triangle round it would turn over.
 *
 * Takes and gives { vertices, triangles }, as surface and solidify make them.
 */
export function simplify({ vertices, triangles }, { tolerance = 0.03 } = {}) {
  const V = vertices.length / 3, T = triangles.length / 3, limit = tolerance * tolerance;
  const p = Float64Array.from(vertices), tri = Int32Array.from(triangles), alive = new Uint8Array(T).fill(1), gone = new Uint8Array(V);
  const Q = new Float64Array(V * 10);
  // The triangles round each vertex (some of them gone, until the list is next read).
  const ringsOf = Array.from({ length: V }, () => []);
  for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) ringsOf[tri[3 * t + j]].push(t);

  const plane = (t, out) => {
    const a = 3 * tri[3 * t], b = 3 * tri[3 * t + 1], c = 3 * tri[3 * t + 2];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx;
    const l = Math.hypot(out[0], out[1], out[2]);
    out[3] = l;
    return out;
  };
  /** Whether triangle t (twice its area given) is next to nothing across for its length. */
  const sliver = (t, twice) => {
    let l = 0;
    for (let j = 0; j < 3; j++) { const a = 3 * tri[3 * t + j], b = 3 * tri[3 * t + ((j + 1) % 3)]; l = Math.max(l, (p[a] - p[b]) ** 2 + (p[a + 1] - p[b + 1]) ** 2 + (p[a + 2] - p[b + 2]) ** 2); }
    return !(twice >= 0.05 * l);
  };
  const n = new Float64Array(4);
  for (let t = 0; t < T; t++) {
    plane(t, n);
    if (!(n[3] > 1e-12)) continue;
    const a = n[0] / n[3], b = n[1] / n[3], c = n[2] / n[3], d = -(a * p[3 * tri[3 * t]] + b * p[3 * tri[3 * t] + 1] + c * p[3 * tri[3 * t] + 2]);
    for (let j = 0; j < 3; j++) {
      const o = 10 * tri[3 * t + j];
      Q[o] += a * a; Q[o + 1] += a * b; Q[o + 2] += a * c; Q[o + 3] += a * d; Q[o + 4] += b * b;
      Q[o + 5] += b * c; Q[o + 6] += b * d; Q[o + 7] += c * c; Q[o + 8] += c * d; Q[o + 9] += d * d;
    }
  }
  const q = new Float64Array(10), best = new Float64Array(3);
  const error = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  /** Where a and b would meet and what it would cost: the point the sum of their quadrics is least at, or the best of their ends and middle. */
  const cost = (a, b) => {
    for (let k = 0; k < 10; k++) q[k] = Q[10 * a + k] + Q[10 * b + k];
    const [A, B, C, D, E, F, G, H, I] = [q[0], q[1], q[2], q[1], q[4], q[5], q[2], q[5], q[7]];
    const det = A * (E * I - F * H) - B * (D * I - F * G) + C * (D * H - E * G);
    const ax = p[3 * a], ay = p[3 * a + 1], az = p[3 * a + 2], bx = p[3 * b], by = p[3 * b + 1], bz = p[3 * b + 2];
    let e = Infinity;
    const scale = Math.abs(A) + Math.abs(E) + Math.abs(I);
    if (Math.abs(det) > 1e-9 * scale * scale * scale) {
      const r0 = -q[3], r1 = -q[6], r2 = -q[8];
      const x = (r0 * (E * I - F * H) - B * (r1 * I - F * r2) + C * (r1 * H - E * r2)) / det;
      const y = (A * (r1 * I - F * r2) - r0 * (D * I - F * G) + C * (D * r2 - r1 * G)) / det;
      const z = (A * (E * r2 - r1 * H) - B * (D * r2 - r1 * G) + r0 * (D * H - E * G)) / det;
      // Only near the edge: a point far off it, where the planes happen to meet, would pull the surface out of shape.
      const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, by - ay, bz - az);
      if (Math.hypot(x - mx, y - my, z - mz) <= len) { e = error(x, y, z); best[0] = x; best[1] = y; best[2] = z; }
    }
    const try_ = (x, y, z) => { const f = error(x, y, z); if (f < e) { e = f; best[0] = x; best[1] = y; best[2] = z; } };
    try_((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    try_(ax, ay, az);
    try_(bx, by, bz);
    return Math.max(0, e);
  };

  // The triangles round v that are still there (the list tidied as it is read).
  const ring = (v) => { const r = ringsOf[v]; let k = 0; for (let i = 0; i < r.length; i++) if (alive[r[i]]) r[k++] = r[i]; r.length = k; return r; };
  const has = (t, v) => tri[3 * t] === v || tri[3 * t + 1] === v || tri[3 * t + 2] === v;
  const third = (t, a, b) => { for (let j = 0; j < 3; j++) { const w = tri[3 * t + j]; if (w !== a && w !== b) return w; } return -1; };
  const mark = new Int32Array(V), dirty = new Uint8Array(V);
  const before = new Float64Array(4), after = new Float64Array(4);
  let round = 0, left = T;

  /** Collapses b into a if it costs no more than `most` and leaves the surface sound; whether it did. */
  const collapse = (a, b, most) => {
    const ra = ring(a), rb = ring(b);
    // (Not round a vertex that has gathered too many already: its triangles would be slivers, and slow to look over.)
    if (ra.length + rb.length > 80) return false;
    let s0 = -1, s1 = -1, shared = 0;
    for (const t of ra) if (has(t, b)) { if (shared++) s1 = t; else s0 = t; }
    if (shared !== 2) return false;
    // Their neighbors in common must be just the two corners across the edge, or the surface would pinch.
    const c0 = third(s0, a, b), c1 = third(s1, a, b);
    if (c0 === c1) return false;
    round++;
    for (const t of ra) for (let j = 0; j < 3; j++) mark[tri[3 * t + j]] = round;
    for (const t of rb) for (let j = 0; j < 3; j++) { const w = tri[3 * t + j]; if (w !== a && w !== b && w !== c0 && w !== c1 && mark[w] === round) return false; }
    if (cost(a, b) > most) return false;
    const x = best[0], y = best[1], z = best[2];
    // No triangle round it may turn over, or fold flat. A sliver (of which the grid makes many) may stay one, but not face
    // against the surface round it; anything else may not become one, nor turn far.
    let gx = 0, gy = 0, gz = 0;
    for (let side = 0; side < 2; side++) for (const t of side ? rb : ra) if (!(side && (t === s0 || t === s1))) { plane(t, before); gx += before[0]; gy += before[1]; gz += before[2]; }
    for (let side = 0; side < 2; side++) for (const t of side ? rb : ra) {
      if (t === s0 || t === s1) continue;
      const v = side ? b : a, ox = p[3 * v], oy = p[3 * v + 1], oz = p[3 * v + 2];
      plane(t, before);
      p[3 * v] = x; p[3 * v + 1] = y; p[3 * v + 2] = z;
      plane(t, after);
      const is = sliver(t, after[3]);
      p[3 * v] = ox; p[3 * v + 1] = oy; p[3 * v + 2] = oz;
      if (after[0] * gx + after[1] * gy + after[2] * gz < 0) return false;
      if (sliver(t, before[3])) continue;
      if (is || before[0] * after[0] + before[1] * after[1] + before[2] * after[2] < 0.2 * before[3] * after[3]) return false;
    }
    // b into a, at the point.
    alive[s0] = alive[s1] = 0;
    left -= 2;
    for (const t of rb) if (alive[t]) { for (let j = 0; j < 3; j++) if (tri[3 * t + j] === b) tri[3 * t + j] = a; ringsOf[a].push(t); }
    ringsOf[b] = [];
    gone[b] = 1;
    p[3 * a] = x; p[3 * a + 1] = y; p[3 * a + 2] = z;
    for (let i = 0; i < 10; i++) Q[10 * a + i] += Q[10 * b + i];
    return true;
  };

  // In sweeps, each letting a little more error through than the last, so the cheapest go first, near enough; a vertex moved
  // in a sweep is left until the next, so that no one place is collapsed over and over in one. Then at the full tolerance
  // until nothing more goes.
  const SWEEPS = [1 / 64, 1 / 16, 1 / 4, 1];
  for (let sweep = 0; left > 8; sweep++) {
    const most = limit * SWEEPS[Math.min(sweep, SWEEPS.length - 1)];
    let collapsed = 0;
    dirty.fill(0);
    for (let t = 0; t < T && left > 8; t++) {
      if (!alive[t]) continue;
      for (let j = 0; j < 3; j++) {
        const a = tri[3 * t + j], b = tri[3 * t + ((j + 1) % 3)];
        if (dirty[a] || dirty[b]) continue;
        if (collapse(a, b, most)) { dirty[a] = 1; collapsed++; break; }
      }
    }
    if (sweep >= SWEEPS.length - 1 && collapsed < left * 0.002) break;
  }

  // What is left, numbered again.
  const renumber = new Int32Array(V).fill(-1), outV = [], outT = [];
  for (let t = 0; t < T; t++) {
    if (!alive[t]) continue;
    for (let j = 0; j < 3; j++) {
      const v = tri[3 * t + j];
      if (renumber[v] < 0) { renumber[v] = outV.length / 3; outV.push(p[3 * v], p[3 * v + 1], p[3 * v + 2]); }
      outT.push(renumber[v]);
    }
  }
  return { vertices: Float32Array.from(outV), triangles: Uint32Array.from(outT) };
}
