/**
 * Cutting and sewing for an athlete's gear.
 *
 * A piece is { pos, nor, src, share, idx } at rest: every point of it hangs on `K` points of the body (`src`, how much
 * by each: `share`), and through them it is moved by the same bones and refitted by the same sliders as the body under
 * it. A piece cut from the body itself (`cut`) hangs on the body's own points; one built over it (`nets`, `grid`, `tube`)
 * is hung on the nearest ones (`hang`), or is rigid to one bone (`bone`).
 */
export const K = 6;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** The smooth union of two distances, melted together over `k`. */
export const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };

/** Inside both, their edge rounded over `k`. */
export const both = (a, b, k) => -melt(-a, -b, k);

const piece = () => ({ pos: [], nor: [], src: [], share: [], idx: [] });
/** A new piece cut from `p`, with its bone weights (`w`, one array a point) carried over if it has been given its own. */
const like = (p) => (p.w ? { ...piece(), w: [] } : piece());

/** Welds a surface's points that lie together (its texture's seams), so it is cut and swelled as one. `base`: where its points start in the body's list. */
export function weld({ position: P, normal: N, index }, base = 0, { merge = true } = {}) {
  const out = piece(), at = new Map(), of = [];
  for (let v = 0; v < P.length / 3; v++) {
    const key = !merge ? v : `${Math.round(P[3 * v] * 8000)},${Math.round(P[3 * v + 1] * 8000)},${Math.round(P[3 * v + 2] * 8000)}`;
    let i = at.get(key);
    if (i === undefined) {
      i = out.pos.length / 3;
      at.set(key, i);
      out.pos.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]);
      out.nor.push(0, 0, 0);
      out.src.push(base + v, 0, 0, 0, 0, 0);
      out.share.push(1, 0, 0, 0, 0, 0);
    }
    for (let a = 0; a < 3; a++) out.nor[3 * i + a] += N[3 * v + a];
    of.push(i);
  }
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [of[index[t]], of[index[t + 1]], of[index[t + 2]]];
    if (a !== b && b !== c && c !== a) out.idx.push(a, b, c);
  }
  return unit(out);
}

function unit(p) {
  for (let i = 0; i < p.nor.length; i += 3) {
    const l = Math.hypot(p.nor[i], p.nor[i + 1], p.nor[i + 2]) || 1;
    p.nor[i] /= l; p.nor[i + 1] /= l; p.nor[i + 2] /= l;
  }
  return p;
}

/** The part of `p` where `field(x, y, z, i, p)` is above nothing, cut clean along the line where it is nothing. */
export function cut(p, field) {
  const out = like(p), n = p.pos.length / 3, f = new Float64Array(n);
  for (let i = 0; i < n; i++) f[i] = field(p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2], i, p);
  const kept = new Map(), edges = new Map();
  const keep = (i) => {
    let j = kept.get(i);
    if (j === undefined) {
      j = out.pos.length / 3;
      kept.set(i, j);
      for (let a = 0; a < 3; a++) { out.pos.push(p.pos[3 * i + a]); out.nor.push(p.nor[3 * i + a]); }
      for (let a = 0; a < K; a++) { out.src.push(p.src[K * i + a]); out.share.push(p.share[K * i + a]); }
      if (p.w) out.w.push(p.w[i]);
    }
    return j;
  };
  const cross = (i, j) => {
    if (i > j) [i, j] = [j, i];
    const key = i * n + j;
    let at = edges.get(key);
    if (at === undefined) {
      at = out.pos.length / 3;
      edges.set(key, at);
      const t = f[i] / (f[i] - f[j]);
      for (let a = 0; a < 3; a++) {
        out.pos.push(p.pos[3 * i + a] * (1 - t) + p.pos[3 * j + a] * t);
        out.nor.push(p.nor[3 * i + a] * (1 - t) + p.nor[3 * j + a] * t);
      }
      hangOn(out, p, i, j, t);
      if (p.w) out.w.push(p.w[i].map((v, b) => v * (1 - t) + p.w[j][b] * t));
    }
    return at;
  };
  for (let t = 0; t < p.idx.length; t += 3) {
    const tri = [p.idx[t], p.idx[t + 1], p.idx[t + 2]], poly = [];
    for (let e = 0; e < 3; e++) {
      const i = tri[e], j = tri[(e + 1) % 3];
      if (f[i] > 0) poly.push(keep(i));
      if (f[i] > 0 !== f[j] > 0) poly.push(cross(i, j));
    }
    for (let e = 2; e < poly.length; e++) out.idx.push(poly[0], poly[e - 1], poly[e]);
  }
  return unit(out);
}

/** `p` hung on what `q`, the same piece, hangs on, by as much as `by(x, y, z)` says (0..1): it moves with its bones as before. */
export function rehung(p, q, by) {
  const out = { ...p, src: [], share: [] }, two = { src: [...p.src, ...q.src], share: [...p.share, ...q.share] }, n = p.pos.length / 3;
  for (let i = 0; i < n; i++) hangOn(out, two, i, i + n, by(p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2]));
  return out;
}

/** The points a new point part way (`t`) from `i` to `j` hangs on: theirs, the heaviest of them. */
function hangOn(out, p, i, j, t) {
  const by = new Map();
  for (let a = 0; a < K; a++) {
    if (p.share[K * i + a]) by.set(p.src[K * i + a], (by.get(p.src[K * i + a]) ?? 0) + p.share[K * i + a] * (1 - t));
    if (p.share[K * j + a]) by.set(p.src[K * j + a], (by.get(p.src[K * j + a]) ?? 0) + p.share[K * j + a] * t);
  }
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, K), sum = top.reduce((s, [, w]) => s + w, 0) || 1;
  for (let a = 0; a < K; a++) { out.src.push(top[a]?.[0] ?? 0); out.share.push((top[a]?.[1] ?? 0) / sum); }
}

/** Both sides of a cut: [where the field is above nothing, the rest]. */
export const split = (p, field) => [cut(p, field), cut(p, (...a) => -field(...a))];

/** `p` cut in three across a coordinate: [the band where `along(x, y, z)` is from `from` to `to`, the rest]. However thin the band, its edges are clean. */
export function band(p, along, from, to) {
  const [high, below] = split(p, (x, y, z, i, q) => along(x, y, z, i, q) - from);
  const [inside, above] = split(high, (x, y, z, i, q) => to - along(x, y, z, i, q));
  return [inside, join(below, above)];
}

/** `p` moved out along its normals, by a number or by `by(x, y, z, i, p)`. */
export function swell(p, by) {
  const pos = p.pos.slice();
  for (let i = 0; i < pos.length / 3; i++) {
    const d = typeof by === 'number' ? by : by(p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2], i, p);
    for (let a = 0; a < 3; a++) pos[3 * i + a] += p.nor[3 * i + a] * d;
  }
  return { ...p, pos };
}

/** Normals from the faces, as they lie. */
export function shade(p) {
  const nor = new Array(p.pos.length).fill(0), P = p.pos;
  for (let t = 0; t < p.idx.length; t += 3) {
    const [a, b, c] = [3 * p.idx[t], 3 * p.idx[t + 1], 3 * p.idx[t + 2]];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) nor[v + k] += n[k];
  }
  return unit({ ...p, nor });
}

/** A turned edge: the piece's inside, `t` in from it, and the strip that joins the two round every open edge. */
export function lining(p, t) {
  const inside = swell(p, -t), n = p.pos.length / 3, count = new Map();
  for (let i = 0; i < p.idx.length; i += 3) {
    for (let e = 0; e < 3; e++) {
      const a = p.idx[i + e], b = p.idx[i + (e + 1) % 3], key = Math.min(a, b) * n + Math.max(a, b);
      count.set(key, count.has(key) ? null : [a, b]);
    }
  }
  const back = { ...inside, nor: inside.nor.map((v) => -v), idx: [] };
  for (let i = 0; i < p.idx.length; i += 3) back.idx.push(p.idx[i], p.idx[i + 2], p.idx[i + 1]);
  const rim = like(p), at = new Map();
  const point = (from, i, key) => {
    if (!at.has(key + i)) {
      at.set(key + i, rim.pos.length / 3);
      for (let a = 0; a < 3; a++) { rim.pos.push(from.pos[3 * i + a]); rim.nor.push(0); }
      for (let a = 0; a < K; a++) { rim.src.push(p.src[K * i + a]); rim.share.push(p.share[K * i + a]); }
      if (p.w) rim.w.push(p.w[i]);
    }
    return at.get(key + i);
  };
  for (const edge of count.values()) {
    if (!edge) continue;
    const [a, b] = edge, o0 = point(p, a, 'o'), o1 = point(p, b, 'o'), i0 = point(inside, a, 'i'), i1 = point(inside, b, 'i');
    rim.idx.push(o1, o0, i0, o1, i0, i1);
  }
  return { back, rim: shade(rim) };
}

/** Several pieces as one. */
export function join(...parts) {
  const out = like(parts[0]);
  for (const p of parts) {
    const n = out.pos.length / 3;
    for (const key of ['pos', 'nor', 'src', 'share', ...(out.w ? ['w'] : [])]) for (const v of p[key]) out[key].push(v);
    for (const i of p.idx) out.idx.push(i + n);
  }
  return out;
}

/** A sheet of `rows` × `cols` faces, its points `at(u, v)`, both from 0 to 1. */
export function grid(rows, cols, at) {
  const out = piece();
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) out.pos.push(...at(r / rows, c / cols));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c, b = a + cols + 1;
      out.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return loose(shade(out));
}

/** A `grid` that goes all the way round, `cols` of them, sewn shut: its last column hangs, faces and moves as its first does. */
export function sewn(p, cols) {
  const wide = cols + 1, out = { ...p, pos: p.pos.slice(), nor: p.nor.slice(), src: p.src.slice(), share: p.share.slice(), ...(p.w && { w: p.w.slice() }) };
  for (let a = 0; a < p.pos.length / 3; a += wide) {
    const b = a + cols, n = [0, 1, 2].map((c) => p.nor[3 * a + c] + p.nor[3 * b + c]), l = Math.hypot(...n) || 1;
    for (let c = 0; c < 3; c++) { out.pos[3 * b + c] = p.pos[3 * a + c]; out.nor[3 * a + c] = out.nor[3 * b + c] = n[c] / l; }
    for (let k = 0; k < K; k++) { out.src[K * b + k] = p.src[K * a + k]; out.share[K * b + k] = p.share[K * a + k]; }
    if (p.w) out.w[b] = p.w[a].slice();
  }
  return out;
}

/** Hung on nothing yet. */
function loose(p) {
  const n = p.pos.length / 3 * K;
  return { ...p, src: new Array(n).fill(0), share: new Array(n).fill(0) };
}

/** Turned inside out. */
export const flip = (p) => {
  const idx = p.idx.slice();
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  return { ...p, idx, nor: p.nor.map((v) => -v) };
};

/** A round bar through `pts`, `r` thick either way (or `r(t)`), its ends closed. */
export function tube(pts, r, sides = 8) {
  const n = pts.length, sub = (a, b) => a.map((v, i) => v - b[i]), thick = typeof r === 'function' ? r : () => r;
  const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const along = pts.map((_, i) => norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])));
  let u = norm(cross(along[0], Math.abs(along[0][1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]));
  const out = piece();
  const ring = (i, p, k) => {
    u = norm(cross(cross(along[i], u), along[i]));
    const w = cross(along[i], u);
    for (let s = 0; s < sides; s++) {
      const a = s / sides * Math.PI * 2, c = Math.cos(a) * k, d = Math.sin(a) * k;
      out.pos.push(p[0] + u[0] * c + w[0] * d, p[1] + u[1] * c + w[1] * d, p[2] + u[2] * c + w[2] * d);
    }
  };
  const end = (i, m) => pts[i].map((v, a) => v + along[i][a] * thick(i / (n - 1)) * m);
  ring(0, end(0, -0.9), thick(0) * 0.35);
  ring(0, end(0, -0.5), thick(0) * 0.85);
  for (let i = 0; i < n; i++) ring(i, pts[i], thick(i / (n - 1)));
  ring(n - 1, end(n - 1, 0.5), thick(1) * 0.85);
  ring(n - 1, end(n - 1, 0.9), thick(1) * 0.35);
  const rings = n + 4;
  for (let i = 0; i < rings - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const a = i * sides + s, b = i * sides + (s + 1) % sides;
      out.idx.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  for (let s = 1; s < sides - 1; s++) {
    out.idx.push(0, s + 1, s);
    const z = (rings - 1) * sides;
    out.idx.push(z, z + s, z + s + 1);
  }
  return loose(shade(out));
}

/** A ball-like surface with even faces: a cube of `n` faces a side blown round, each direction put where `at(d)` says. */
export function blown(n, at) {
  const out = piece(), seen = new Map();
  const vertex = (d) => {
    const key = d.map((v) => Math.round(v * 1e5)).join();
    if (!seen.has(key)) {
      const l = Math.hypot(...d);
      seen.set(key, out.pos.length / 3);
      out.pos.push(...at(d.map((v) => v / l)));
    }
    return seen.get(key);
  };
  const warp = (i) => Math.tan((i / n * 2 - 1) * Math.PI / 4);
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [1, -1]) {
      const spot = (i, j) => { const d = [0, 0, 0]; d[axis] = side; d[(axis + 1) % 3] = warp(i) * side; d[(axis + 2) % 3] = warp(j); return vertex(d); };
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const a = spot(i, j), b = spot(i + 1, j), c = spot(i + 1, j + 1), d = spot(i, j + 1);
          out.idx.push(a, b, c, a, c, d);
        }
      }
    }
  }
  return loose(shade(out));
}

/** The surface where `field(x, y, z)` (a distance, more or less) is nothing, inside the box `lo` to `hi`, in faces about `cell` across. */
export function nets(field, lo, hi, cell) {
  const N = lo.map((l, a) => Math.ceil((hi[a] - l) / cell) + 1), [nx, ny, nz] = N;
  const F = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  // Block by block: one too far from the surface to hold any of it is not looked into.
  const B = 4, far = cell * B * 2;
  for (let z = 0; z < nz; z += B) {
    for (let y = 0; y < ny; y += B) {
      for (let x = 0; x < nx; x += B) {
        const m = field(lo[0] + (x + 1.5) * cell, lo[1] + (y + 1.5) * cell, lo[2] + (z + 1.5) * cell), skip = Math.abs(m) > far;
        for (let k = z; k < Math.min(nz, z + B); k++) {
          for (let j = y; j < Math.min(ny, y + B); j++) {
            for (let i = x; i < Math.min(nx, x + B); i++) F[id(i, j, k)] = skip ? m : field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
          }
        }
      }
    }
  }
  const out = piece(), at = new Int32Array(nx * ny * nz).fill(-1);
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let n = 0, sx = 0, sy = 0, sz = 0;
        for (let e = 0; e < 12; e++) {
          const a = e >> 2, p = e & 1, q = e >> 1 & 1;
          const c0 = [0, 0, 0], c1 = [0, 0, 0];
          c0[(a + 1) % 3] = c1[(a + 1) % 3] = p; c0[(a + 2) % 3] = c1[(a + 2) % 3] = q; c1[a] = 1;
          const f0 = F[id(x + c0[0], y + c0[1], z + c0[2])], f1 = F[id(x + c1[0], y + c1[1], z + c1[2])];
          if (f0 < 0 === f1 < 0) continue;
          const t = f0 / (f0 - f1);
          n++; sx += c0[0] + (c1[0] - c0[0]) * t; sy += c0[1] + (c1[1] - c0[1]) * t; sz += c0[2] + (c1[2] - c0[2]) * t;
        }
        if (!n) continue;
        at[id(x, y, z)] = out.pos.length / 3;
        out.pos.push(lo[0] + (x + sx / n) * cell, lo[1] + (y + sy / n) * cell, lo[2] + (z + sz / n) * cell);
      }
    }
  }
  const step = [1, nx, nx * ny];
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const i = id(x, y, z);
        for (let a = 0; a < 3; a++) {
          const inside = F[i] < 0;
          if (inside === F[i + step[a]] < 0) continue;
          const p = step[(a + 1) % 3], q = step[(a + 2) % 3], v = [at[i - p - q], at[i - q], at[i], at[i - p]];
          if (!inside) v.reverse();
          out.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
        }
      }
    }
  }
  // Each point drawn onto the true surface, its normal the way the field climbs there.
  const h = cell * 0.2;
  for (let i = 0; i < out.pos.length; i += 3) {
    let g;
    for (let k = 0; k < 4; k++) {
      const [x, y, z] = [out.pos[i], out.pos[i + 1], out.pos[i + 2]];
      g = [field(x + h, y, z) - field(x - h, y, z), field(x, y + h, z) - field(x, y - h, z), field(x, y, z + h) - field(x, y, z - h)].map((v) => v / (2 * h));
      const l2 = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1, d = clamp(field(x, y, z) / l2, -cell / 2, cell / 2);
      if (k < 3) for (let a = 0; a < 3; a++) out.pos[i + a] -= g[a] * d;
    }
    out.nor.push(...g);
  }
  return loose(unit(out));
}

/**
 * Something to hang pieces on the nearest points of the body with: `body` { position }, `points` which of them. `hang(p,
 * reach)` hangs each point of `p` on the few nearest, the nearer the more, evened out over about `reach`.
 */
export function rack(position, points, cell = 0.03) {
  const bins = new Map(), key = (x, y, z) => (x + 512) + 1024 * ((y + 512) + 1024 * (z + 512));
  for (const v of points) {
    const k = key(...[0, 1, 2].map((a) => Math.floor(position[3 * v + a] / cell)));
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(v);
  }
  const near = new Float64Array(K), who = new Int32Array(K);
  return function hang(p, reach = 0.015) {
    const src = [], share = [];
    for (let i = 0; i < p.pos.length; i += 3) {
      const x = p.pos[i], y = p.pos[i + 1], z = p.pos[i + 2];
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      near.fill(Infinity);
      who.fill(points[0]);
      // Out from its own bin, a shell of bins at a time, until nothing nearer can be left.
      for (let ring = 0; ring < 12 && near[K - 1] > (ring - 1) * cell; ring++) {
        for (let a = -ring; a <= ring; a++) {
          for (let b = -ring; b <= ring; b++) {
            const step = Math.abs(a) === ring || Math.abs(b) === ring ? 1 : 2 * ring;
            for (let c = -ring; c <= ring; c += step) {
              const bin = bins.get(key(cx + a, cy + b, cz + c));
              if (!bin) continue;
              for (const v of bin) {
                const d = Math.sqrt((position[3 * v] - x) ** 2 + (position[3 * v + 1] - y) ** 2 + (position[3 * v + 2] - z) ** 2);
                if (d >= near[K - 1]) continue;
                let k = K - 1;
                for (; k > 0 && near[k - 1] > d; k--) { near[k] = near[k - 1]; who[k] = who[k - 1]; }
                near[k] = d;
                who[k] = v;
              }
            }
          }
        }
      }
      let sum = 0;
      for (let k = 0; k < K; k++) sum += Math.exp((near[0] - near[k]) / reach);
      for (let k = 0; k < K; k++) { src.push(who[k]); share.push(Math.exp((near[0] - near[k]) / reach) / sum); }
    }
    return { ...p, src, share };
  };
}

/** The bone weights of a point, from what it hangs on. */
function boned(p, i, body, bones) {
  const w = new Float32Array(bones);
  for (let a = 0; a < K; a++) {
    const v = p.src[K * i + a], s = p.share[K * i + a];
    if (s) for (let b = 0; b < 4; b++) w[body.skinIndex[4 * v + b]] += s * body.skinWeight[4 * v + b];
  }
  return w;
}

/** Gives `p` bone weights of its own: those it has, or what it hangs on, evened out with its neighbors' `times` over, then changed by `tweak(w, x, y, z)`. */
export function even(p, body, bones, times, tweak = null) {
  const n = p.pos.length / 3, own = Array.from({ length: n }, (_, i) => p.w?.[i].slice() ?? boned(p, i, body, bones));
  // Only the bones that move any of it, and its neighbors as pairs.
  const used = Array.from({ length: bones }, (_, b) => b).filter((b) => own.some((w) => w[b] > 0)), u = used.length;
  const seen = new Set(), pairs = [], count = new Float64Array(n);
  for (let t = 0; t < p.idx.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const i = p.idx[t + e], j = p.idx[t + (e + 1) % 3], key = Math.min(i, j) * n + Math.max(i, j);
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push(i, j);
      count[i]++; count[j]++;
    }
  }
  let W = new Float64Array(n * u);
  own.forEach((w, i) => used.forEach((b, k) => { W[i * u + k] = w[b]; }));
  for (let r = 0; r < times; r++) {
    const sum = new Float64Array(n * u);
    for (let e = 0; e < pairs.length; e += 2) {
      const i = pairs[e] * u, j = pairs[e + 1] * u;
      for (let k = 0; k < u; k++) { sum[i + k] += W[j + k]; sum[j + k] += W[i + k]; }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < u; k++) W[i * u + k] = count[i] ? (W[i * u + k] + sum[i * u + k] / count[i]) / 2 : W[i * u + k];
  }
  own.forEach((w, i) => {
    used.forEach((b, k) => { w[b] = W[i * u + k]; });
    tweak?.(w, p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2]);
  });
  return { ...p, w: own };
}

/** The four heaviest bones of every point, as the skinner takes them; all of it `bone`'s, if one is given. */
export function skinOf(p, body, bones, bone = null) {
  const n = p.pos.length / 3, skinIndex = new Uint8Array(4 * n), skinWeight = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) {
    if (bone !== null) { skinIndex[4 * i] = bone; skinWeight[4 * i] = 1; continue; }
    const w = p.w?.[i] ?? boned(p, i, body, bones), top = [];
    for (let b = 0; b < bones; b++) if (w[b] > 0.002) top.push([w[b], b]);
    top.sort((a, b) => b[0] - a[0]);
    const sum = top.slice(0, 4).reduce((s, [v]) => s + v, 0) || 1;
    for (let a = 0; a < 4; a++) { skinIndex[4 * i + a] = top[a]?.[1] ?? 0; skinWeight[4 * i + a] = (top[a]?.[0] ?? 0) / sum; }
  }
  return { skinIndex, skinWeight };
}
