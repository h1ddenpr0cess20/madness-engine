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
  // The underarm is a concave fold. Edge lengths alone cannot detect
  // neighboring rows folding over each other when the arm rotates.
  const strength = new Map(), rings = new Map(), shoulders = [];
  for (let v = 0; v < (data.sleeveShell ?? 0); v++) {
    const x = Math.abs(p[3 * v]), y = p[3 * v + 1], z = p[3 * v + 2];
    const k = Math.min(1, (x - 0.102) / 0.043, (0.27 - x) / 0.06,
      (y - 1.085) / 0.095, (1.445 - y) / 0.09, (0.142 - Math.abs(z)) / 0.055);
    if (k > 0) {
      flexible[v] = 1;
      strength.set(v * 3, k);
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
    if (strength.size) {
      for (const x of [a, b]) if (strength.has(x)) {
        if (!rings.has(x)) rings.set(x, []);
        rings.get(x).push(x === a ? b : a);
      }
    }
    const length = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
    // Permit ordinary skin extension and small wrinkles. Catch long spikes
    // without flattening the rest of the elbow, knee or shoulder.
    const limit = length + Math.min(0.022, 0.006 + 0.55 * length);
    edges.push(a, b, limit * limit);
    if (strength.has(a) || strength.has(b)) shoulders.push(a, b, limit * limit);
  }
  const patch = Array.from(rings, ([i, near]) => ({ i, near, k: strength.get(i) }));
  return { data, patch, shoulders: Float32Array.from(shoulders), work: new Float32Array(patch.length * 6), edges: Float32Array.from(edges), seams: Uint32Array.from(seams) };
}

// Smooth the small patch in posed space. Include both sides of the UV
// seam through the welded one-ring, but leave pockets and lapels separate.
function settleSleeves({ patch, work }, p, n) {
  for (let pass = 0; pass < 8; pass++) {
    for (let j = 0; j < patch.length; j++) {
      const { i, near, k } = patch[j];
      let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0;
      for (const b of near) {
        x += p[b]; y += p[b + 1]; z += p[b + 2];
        nx += n[b]; ny += n[b + 1]; nz += n[b + 2];
      }
      const a = 6 * j, f = 0.52 * k, w = f / near.length;
      work[a] = p[i] * (1 - f) + w * x;
      work[a + 1] = p[i + 1] * (1 - f) + w * y;
      work[a + 2] = p[i + 2] * (1 - f) + w * z;
      nx = n[i] * (1 - f) + w * nx;
      ny = n[i + 1] * (1 - f) + w * ny;
      nz = n[i + 2] * (1 - f) + w * nz;
      const r = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      work[a + 3] = nx / r; work[a + 4] = ny / r; work[a + 5] = nz / r;
    }
    for (let j = 0; j < patch.length; j++) {
      const i = patch[j].i;
      for (let k = 0; k < 3; k++) {
        p[i + k] = work[j * 6 + k];
        n[i + k] = work[j * 6 + 3 + k];
      }
    }
  }
}

export function relaxStretch(mesh) {
  const index = mesh.geometry.index;
  let cached = constraints.get(index);
  if (cached?.data !== mesh.data) {
    cached = build(mesh.data, index.array);
    constraints.set(index, cached);
  }
  const { seams } = cached, p = mesh.position.array;
  if (cached.patch.length) settleSleeves(cached, p, mesh.normal.array);
  // A correction can stretch a neighboring edge. Recheck in both
  // directions to avoid favoring the first side of a seam.
  // High arm lifts can leave residual strain along the sleeve seam.
  // Additional passes stay local and stop at submillimeter corrections.
  const passes = cached.patch.length ? 32 : 6;
  for (let pass = 0; pass < passes; pass++) {
    const edges = pass < 6 ? cached.edges : cached.shoulders;
    let changed = false;
    for (let j = 0; j < edges.length; j += 3) {
      const i = pass % 2 ? edges.length - j - 3 : j;
      const a = edges[i], b = edges[i + 1];
      const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
      const d = x * x + y * y + z * z;
      if (d <= edges[i + 2] * (pass < 6 ? 1 : 1.025)) continue;
      const k = 0.5 * (1 - Math.sqrt(edges[i + 2] / d));
      p[a] += k * x; p[b] -= k * x;
      p[a + 1] += k * y; p[b + 1] -= k * y;
      p[a + 2] += k * z; p[b + 2] -= k * z;
      changed = true;
    }
    if (!changed) {
      if (!pass && !cached.patch.length) return;
      break;
    }
  }
  for (let i = 0; i < seams.length; i += 2) {
    const a = seams[i], b = seams[i + 1];
    for (let k = 0; k < 3; k++) {
      p[a + k] = p[b + k];
      if (cached.patch.length && b < mesh.data.sleeveShell * 3) mesh.normal.array[a + k] = mesh.normal.array[b + k];
    }
  }
}
