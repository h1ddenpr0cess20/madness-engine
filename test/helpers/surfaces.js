/**
 * Looks for z-fighting in a model: places where two of its surfaces, in different materials, face the same way over one another with
 * less than `gap` meters between them, so that which is in front is a matter of rounding. Meshes that are hidden, or that write no
 * depth, are left out. Returns [{ parts, area (m²), at, apart }], the largest first: the names of the two parts and their materials, and how much of them fights.
 */
const CELL = 0.04, ALIKE = 0.996;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

/** Every triangle of the opaque meshes shown in `group`, in its space: { p: [a, b, c], n, d, mesh, name, material }. */
export function trianglesIn(group, wanted = () => true) {
  group.updateMatrixWorld(true);
  const out = [];
  group.traverse((o) => {
    if (!o.isMesh || !shown(o) || o.material.depthWrite === false || !wanted(o)) return;
    const P = o.geometry.attributes.position, I = o.geometry.index?.array, e = o.matrixWorld.elements;
    const at = (i) => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; };
    if (o.isInstancedMesh || o.type === 'InstancedMesh') return;
    const points = Array.from({ length: P.count }, (_, i) => at(i)), n = I ? I.length : P.count;
    for (let k = 0; k < n; k += 3) {
      const p = [0, 1, 2].map((j) => points[I ? I[k + j] : k + j]), c = cross(sub(p[1], p[0]), sub(p[2], p[0])), l = Math.hypot(...c);
      if (l < 1e-9) continue;
      const u = c.map((v) => v / l);
      out.push({ p, n: u, d: dot(u, p[0]), area: l / 2, name: o.name, material: o.material });
    }
  });
  return out;
}

/** How much of triangle `s` lies over triangle `t`, looked at along `t`'s normal, in m². */
function overlap(t, s) {
  const x = sub(t.p[1], t.p[0]), l = Math.hypot(...x), u = x.map((v) => v / l), v = cross(t.n, u), flat = (p) => { const q = sub(p, t.p[0]); return [dot(q, u), dot(q, v)]; };
  const clip = t.p.map(flat);
  let shape = s.p.map(flat);
  for (let i = 0; i < 3 && shape.length; i++) {
    const a = clip[i], b = clip[(i + 1) % 3], side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), next = [];
    shape.forEach((p, k) => {
      const q = shape[(k + 1) % shape.length], e = side(p), f = side(q);
      if (e >= 0) next.push(p);
      if (e * f < 0) { const w = e / (e - f); next.push([p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w]); }
    });
    shape = next;
  }
  let area = 0;
  shape.forEach((p, k) => { const q = shape[(k + 1) % shape.length]; area += p[0] * q[1] - q[0] * p[1]; });
  return Math.abs(area) / 2;
}

export function fights(group, { gap = 0.0004, least = 2e-6, wanted } = {}) {
  const tris = trianglesIn(group, wanted), cells = new Map(), found = new Map();
  tris.forEach((t, i) => {
    const lo = [0, 1, 2].map((a) => Math.floor((Math.min(t.p[0][a], t.p[1][a], t.p[2][a]) - gap) / CELL)), hi = [0, 1, 2].map((a) => Math.floor((Math.max(t.p[0][a], t.p[1][a], t.p[2][a]) + gap) / CELL));
    t.cells = lo;
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      // (A long thin triangle's box is mostly air: only the cells its plane goes through.)
      if (Math.abs(t.n[0] * (x + 0.5) * CELL + t.n[1] * (y + 0.5) * CELL + t.n[2] * (z + 0.5) * CELL - t.d) > CELL * 0.87 + gap) continue;
      const key = (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(i);
    }
  });
  const seen = new Set();
  for (const list of cells.values()) for (let i = 0; i < list.length; i++) {
    const t = tris[list[i]];
    for (let j = i + 1; j < list.length; j++) {
      const s = tris[list[j]];
      if (s.material === t.material || dot(s.n, t.n) < ALIKE) continue;
      const middle = [0, 1, 2].map((a) => (s.p[0][a] + s.p[1][a] + s.p[2][a]) / 3), apart = Math.abs(dot(t.n, middle) - t.d);
      if (apart > gap) continue;
      const pair = list[i] * tris.length + list[j];
      if (seen.has(pair)) continue;
      seen.add(pair);
      const area = overlap(t, s);
      if (area < 1e-8) continue;
      const key = [`${t.name} (${t.material.name})`, `${s.name} (${s.material.name})`].sort().join(' | '), was = found.get(key) ?? { parts: key, area: 0, at: middle, apart };
      was.area += area;
      if (apart < was.apart) was.apart = apart;
      found.set(key, was);
    }
  }
  return [...found.values()].filter((f) => f.area > least).sort((a, b) => b.area - a.area);
}
