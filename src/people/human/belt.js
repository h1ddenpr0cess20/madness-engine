// A taut band bridges folds. Measure the support of the worn fabric in
// evenly spaced directions in the hip frame, then intersect those tangent
// planes with each spoke of the band. Only waist edges need revisiting.
const directions = Array.from({ length: 48 }, (_, i) => {
  const a = i * Math.PI / 24;
  return [Math.sin(a), Math.cos(a)];
});
const candidates = new WeakMap();

function waistEdges(mesh, y) {
  const index = mesh.geometry.index;
  const cached = candidates.get(index);
  if (cached?.data === mesh.data && cached.y === y) return cached.edges;
  const { zones, position } = mesh.data;
  const edges = [], I = index.array;
  for (let t = 0; t < I.length; t++) {
    const a = I[t], b = I[t % 3 === 2 ? t - 2 : t + 1];
    if (zones[a]?.on === 'arm' || zones[b]?.on === 'arm') continue;
    if (Math.abs(position[a * 3 + 1] - y) < 0.105) edges.push(a * 3, b * 3);
  }
  candidates.set(index, { data: mesh.data, y, edges });
  return edges;
}

export function wrapBelt(worn, skeleton, scale) {
  const belt = worn.get('belt') ?? worn.get('dressBelt');
  const pattern = belt?.mesh.data.band;
  if (!pattern) return;
  const { cols, lo, hi, thickness, trim } = pattern;
  const { data, position, normal } = belt.mesh;
  const row = cols + 1;
  let y = 0;
  for (let i = 0; i < row * 2; i++) y += data.position[i * 3 + 1];
  y /= row * 2;
  const half = (hi - lo) * scale / 2;
  const M = skeleton.matrices, o = skeleton.index.get('hips') * 12;
  const [cx, cy, cz] = skeleton.point('hips', [0, y, 0.028 * scale]);
  const support = new Float32Array(directions.length);
  const upper = new Float32Array(directions.length);
  function sample(x, z, top) {
    for (let j = 0; j < directions.length; j++) {
      const d = directions[j], r = x * d[0] + z * d[1];
      if (r > support[j]) support[j] = r;
      if (top && r > upper[j]) upper[j] = r;
    }
  }
  for (const [name, w] of worn) {
    if (w.garment.layer >= belt.garment.layer || !w.garment.fits || name === 'tie') continue;
    const edges = waistEdges(w.mesh, y), p = w.mesh.position.array;
    for (let e = 0; e < edges.length; e += 2) {
      const a = edges[e], b = edges[e + 1];
      const x = p[a] - cx, h = p[a + 1] - cy, z = p[a + 2] - cz;
      const dy = x * M[o + 1] + h * M[o + 5] + z * M[o + 9];
      const dx = x * M[o] + h * M[o + 4] + z * M[o + 8];
      const dz = x * M[o + 2] + h * M[o + 6] + z * M[o + 10];
      if (Math.abs(dy) <= half) sample(dx, dz, dy >= 0);
      // Include exact edge crossings, even on a coarse pattern with no
      // vertices between the two edges of the band.
      const u = p[b] - p[a], v = p[b + 1] - p[a + 1], wZ = p[b + 2] - p[a + 2];
      const rise = u * M[o + 1] + v * M[o + 5] + wZ * M[o + 9];
      if (rise <= 0) continue;
      for (let side = -1; side <= 1; side += 2) {
        const t = (side * half - dy) / rise;
        if (t > 0 && t < 1) sample(dx + t * (u * M[o] + v * M[o + 4] + wZ * M[o + 8]),
          dz + t * (u * M[o + 2] + v * M[o + 6] + wZ * M[o + 10]), side > 0);
      }
    }
  }
  // A bare belt, or a waist concealed by an outer layer, keeps its skin fit.
  if (support.some(r => r < 0.045 * scale)) return;
  // Follow the inward slope above the hips without folding over a seam.
  for (let j = 0; j < upper.length; j++) upper[j] = upper[j] > 0
    ? Math.max(upper[j], support[j] - 0.009 * scale) : support[j];
  const radius = (x, z, profile = support) => {
    let r = Infinity;
    for (let j = 0; j < directions.length; j++) {
      const d = directions[j], dot = x * d[0] + z * d[1];
      if (dot > 0) r = Math.min(r, profile[j] / dot);
    }
    return r + 0.0015 * scale;
  };
  const P = position.array, N = normal.array;
  function place(i, x, h, z, nx, ny, nz) {
    P[i] = cx + x * M[o] + h * M[o + 1] + z * M[o + 2];
    P[i + 1] = cy + x * M[o + 4] + h * M[o + 5] + z * M[o + 6];
    P[i + 2] = cz + x * M[o + 8] + h * M[o + 9] + z * M[o + 10];
    for (let a = 0; a < 3; a++) {
      const k = o + a * 4;
      N[i + a] = nx * M[k] + ny * M[k + 1] + nz * M[k + 2];
    }
  }
  for (let k = 0; k <= cols; k++) {
    const a = k * Math.PI * 2 / cols, x = Math.sin(a), z = Math.cos(a), inner = radius(x, z);
    const top = radius(x, z, upper);
    for (let j = 0; j < 8; j++) {
      const r = (j >= 1 && j <= 4 ? top : inner) + (j >= 3 && j <= 6 ? thickness * scale : 0);
      const n = j < 2 ? -1 : j === 4 || j === 5 ? 1 : 0;
      place((j * row + k) * 3, x * r, j >= 1 && j <= 4 ? half : -half, z * r,
        x * n, n ? 0 : j < 4 ? 1 : -1, z * n);
    }
  }
  // Keep each fastening rigid. A buckle must not stretch with the belly.
  for (const part of trim) {
    const r = (radius(part.x, part.z) + radius(part.x, part.z, upper)) / 2 + thickness * scale;
    for (let i = part.start; i < part.end; i += 3) {
      const p = pattern.position, n = pattern.normal;
      place(i, part.x * r + scale * (p[i] - part.origin[0]), scale * (p[i + 1] - (hi + lo) / 2),
        part.z * r + scale * (p[i + 2] - part.origin[2]), n[i], n[i + 1], n[i + 2]);
    }
  }
}
