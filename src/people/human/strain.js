/**
 * Limit local stretch where neighboring triangles follow different bones.
 * The constraints are built from the visible topology and the current rest
 * shape. A new index (redress) or a new shape invalidates them. There is no
 * previous-frame state, so seeking a clip and playing it give the same mesh.
 */
const constraints = new WeakMap();

function build(data, index, pattern) {
  // Locate the waist and sleeve patches on the original pattern. The
  // fitted coordinates can move outside those bands on a tall or broad
  // body. Edge limits still come from the resized garment below.
  const { position: p, skinWeight: weights, skinIndex: bones } = data;
  // Keep an extra ring around changes in bone influence. Rigid interiors
  // (notably the head, hands and shoes) need no per-frame work.
  const flexible = new Uint8Array(data.count);
  for (let t = 0; t < index.length; t++) {
    const a = index[t], b = index[t % 3 === 2 ? t - 2 : t + 1];
    const waist = pattern[3 * a + 1] > 0.72 && pattern[3 * a + 1] < 1.12;
    if ((data.skirt && a >= data.skirt.start) || waist || bones[4 * a] !== bones[4 * b] || Math.abs(weights[4 * a] - weights[4 * b]) > 0.034) {
      flexible[a] = flexible[b] = 1;
    }
  }
  // The underarm is a concave fold. Edge lengths alone cannot detect
  // neighboring rows folding over each other when the arm rotates.
  const strength = new Map(), rings = new Map(), shoulders = [];
  for (let v = 0; v < (data.sleeveShell ?? 0); v++) {
    const x = Math.abs(pattern[3 * v]), y = pattern[3 * v + 1], z = pattern[3 * v + 2];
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
  const patch = Array.from(rings, ([i, near]) => ({ i, near, k: strength.get(i), faces: [] }));
  // A skirt can change curvature across the whole lap without stretching
  // a single edge. Shade its final surface, including both sides of a UV
  // seam, without applying the underarm smoothing to the pleats.
  const shade = patch.slice();
  if (data.skirt) {
    for (let v = data.skirt.start; v < data.count; v++) {
      if (canonical[v] === v * 3) shade.push({ i: v * 3, k: 1, faces: [] });
    }
  }
  // Cache oriented pairs for the triangles touching each welded vertex.
  if (shade.length) {
    const byPoint = new Map(shade.map(v => [v.i, v.faces]));
    for (let t = 0; t < index.length; t += 3) {
      const a = canonical[index[t]], b = canonical[index[t + 1]], c = canonical[index[t + 2]];
      byPoint.get(a)?.push(b, c);
      byPoint.get(b)?.push(c, a);
      byPoint.get(c)?.push(a, b);
    }
  }
  return { data, patch, shade, shoulders: Float32Array.from(shoulders), work: new Float32Array(patch.length * 3), edges: Float32Array.from(edges), seams: Uint32Array.from(seams) };
}

// Smooth the small patch in posed space. Include both sides of the UV
// seam through the welded one-ring, but leave pockets and lapels separate.
function settleSleeves({ patch, work }, p) {
  for (let pass = 0; pass < 8; pass++) {
    for (let j = 0; j < patch.length; j++) {
      const { i, near, k } = patch[j];
      let x = 0, y = 0, z = 0;
      for (const b of near) {
        x += p[b]; y += p[b + 1]; z += p[b + 2];
      }
      const a = 3 * j, f = 0.52 * k, w = f / near.length;
      work[a] = p[i] * (1 - f) + w * x;
      work[a + 1] = p[i + 1] * (1 - f) + w * y;
      work[a + 2] = p[i + 2] * (1 - f) + w * z;
    }
    for (let j = 0; j < patch.length; j++) {
      const i = patch[j].i;
      for (let k = 0; k < 3; k++) p[i + k] = work[j * 3 + k];
    }
  }
}

// Reconstruct the outward normal after all edge corrections. A smoothed
// bind-pose normal can point into the sleeve when the arm is overhead.
function shadeCloth({ shade }, p, n) {
  for (const { i, faces, k } of shade) {
    let x = 0, y = 0, z = 0;
    for (let j = 0; j < faces.length; j += 2) {
      const a = faces[j], b = faces[j + 1];
      const ax = p[a] - p[i], ay = p[a + 1] - p[i + 1], az = p[a + 2] - p[i + 2];
      const bx = p[b] - p[i], by = p[b + 1] - p[i + 1], bz = p[b + 2] - p[i + 2];
      x += ay * bz - az * by;
      y += az * bx - ax * bz;
      z += ax * by - ay * bx;
    }
    const length = Math.sqrt(x * x + y * y + z * z);
    if (length < 1e-10) continue;
    const w = k / length;
    x = n[i] * (1 - k) + w * x;
    y = n[i + 1] * (1 - k) + w * y;
    z = n[i + 2] * (1 - k) + w * z;
    const r = Math.sqrt(x * x + y * y + z * z);
    if (r > 1e-6) {
      n[i] = x / r; n[i + 1] = y / r; n[i + 2] = z / r;
    }
  }
}

export function relaxStretch(mesh) {
  const index = mesh.geometry.index;
  let cached = constraints.get(index);
  if (cached?.data !== mesh.data) {
    cached = build(mesh.data, index.array, (mesh.source ?? mesh.data).position);
    constraints.set(index, cached);
  }
  const { seams } = cached, p = mesh.position.array;
  if (cached.patch.length) settleSleeves(cached, p);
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
      if (!pass && !cached.shade.length) return;
      break;
    }
  }
  if (cached.shade.length) shadeCloth(cached, p, mesh.normal.array);
  for (let i = 0; i < seams.length; i += 2) {
    const a = seams[i], b = seams[i + 1];
    for (let k = 0; k < 3; k++) {
      p[a + k] = p[b + k];
      if (mesh.data.skirt || b < mesh.data.sleeveShell * 3) mesh.normal.array[a + k] = mesh.normal.array[b + k];
    }
  }
}
