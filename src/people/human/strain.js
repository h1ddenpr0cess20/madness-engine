/**
 * Limit local stretch where neighboring triangles follow different bones.
 * The constraints are built from the visible topology and the current rest
 * shape. A new index (redress) or a new shape invalidates them. There is no
 * previous-frame state, so seeking a clip and playing it give the same mesh.
 */
const constraints = new WeakMap();

function build(data, index) {
  const { position: p, skinWeight: weights, skinIndex: bones } = data;
  // Keep an extra ring around changes in bone influence. Rigid interiors
  // (notably the head, hands and shoes) need no per-frame work.
  const flexible = new Uint8Array(data.count);
  for (let t = 0; t < index.length; t++) {
    const a = index[t], b = index[t % 3 === 2 ? t - 2 : t + 1];
    const waist = p[3 * a + 1] > 0.72 && p[3 * a + 1] < 1.12;
    if (waist || bones[4 * a] !== bones[4 * b] || Math.abs(weights[4 * a] - weights[4 * b]) > 0.034) {
      flexible[a] = flexible[b] = 1;
    }
  }
  const canonical = new Int32Array(data.count).fill(-1);
  const weld = new Map(), seams = [], edges = [], seen = new Set();
  const point = (v) => {
    if (canonical[v] !== -1) return canonical[v];
    const i = v * 3;
    // Keep both copies of a UV seam together, including the skirt's back seam.
    const key = Math.round(p[i] * 1e5) + ',' + Math.round(p[i + 1] * 1e5) + ',' + Math.round(p[i + 2] * 1e5);
    const first = weld.get(key);
    if (first === undefined) weld.set(key, i);
    else seams.push(i, first);
    canonical[v] = first ?? i;
    return canonical[v];
  };
  for (let t = 0; t < index.length; t++) {
    const u = index[t], v = index[t % 3 === 2 ? t - 2 : t + 1];
    if (!flexible[u] && !flexible[v]) continue;
    const i = point(u), j = point(v);
    const a = Math.min(i, j), b = Math.max(i, j);
    const id = a * p.length + b;
    if (a === b || seen.has(id)) continue;
    seen.add(id);
    const length = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
    // Permit ordinary skin extension and small wrinkles. Catch long spikes
    // without flattening the rest of the elbow, knee or shoulder.
    const limit = length + Math.min(0.022, 0.006 + 0.55 * length);
    edges.push(a, b, limit * limit);
  }
  return { data, edges: Float32Array.from(edges), seams: Uint32Array.from(seams) };
}

export function relaxStretch(mesh) {
  const index = mesh.geometry.index;
  let cached = constraints.get(index);
  if (cached?.data !== mesh.data) {
    cached = build(mesh.data, index.array);
    constraints.set(index, cached);
  }
  const { edges, seams } = cached, p = mesh.position.array;
  // A correction can stretch a neighboring edge. Recheck in both
  // directions to avoid favoring the first side of a seam.
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (let j = 0; j < edges.length; j += 3) {
      const i = pass % 2 ? edges.length - j - 3 : j;
      const a = edges[i], b = edges[i + 1];
      const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
      const d = x * x + y * y + z * z;
      if (d <= edges[i + 2]) continue;
      const k = 0.5 * (1 - Math.sqrt(edges[i + 2] / d));
      p[a] += k * x; p[b] -= k * x;
      p[a + 1] += k * y; p[b + 1] -= k * y;
      p[a + 2] += k * z; p[b + 2] -= k * z;
      changed = true;
    }
    if (!changed) {
      if (!pass) return;
      break;
    }
  }
  for (let i = 0; i < seams.length; i += 2) {
    const a = seams[i], b = seams[i + 1];
    for (let k = 0; k < 3; k++) p[a + k] = p[b + k];
  }
}
