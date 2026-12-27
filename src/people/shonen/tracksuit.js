/**
 * The track suit: the shonen figures' other uniform (shonen.js's `setLook({ uniform: 'tracksuit' })`). A zipped jacket
 * with a standing collar, knitted hem and cuffs, two stripes down each sleeve and leg, the crest on its chest and back,
 * and long straight trousers over the shoes.
 *
 * It is cut from each figure's own measurements, not modeled for one: the jacket and its sleeves are lofted round what
 * they go over (its rings as far out as the widest thing there, eased), and the trousers are the gi's let down to the
 * ankle and pressed. Each point is carried by the bones as the nearest of the cloth or skin under it is. Meters, at rest.
 */

export const STREET_STYLES = Object.freeze(['street', 'layered', 'henley', 'hoodie', 'bomber', 'overshirt']);

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (d) => { const s = Math.max(0, 1 - d * d); return s * s; };

/** The parts of the gi: what the track suit is worn instead of. */
export const GI_PARTS = new Set([
  'gi', 'undershirt', 'neck rib', 'clavicles', 'lapel', 'lapel seam', 'waist folds', 'solar ring emblem', 'solar ring ivory', 'solar rays',
  'base layer', 'sleeve binding', 'shoulder rolls', 'arm welts', 'wrapL', 'wrist binding', 'wrapR', 'pants', 'collar', 'collar seam', 'collar edge seam', 'boot shafts',
  'boot cuff gold', 'boot cuff edge', 'boot braid', 'belt', 'silk edge', 'sash tucks', 'belt tails', 'tails gold', 'tails edge', 'knot',
]);

/** A grid of radii (`rows` along, `cols` round) eased: gaps filled from beside them, bumps rounded off, never inside `raw`. */
function easeRadii(raw, rows, cols, rounds) {
  let r = raw.slice();
  const at = (g, i, j) => g[clamp(i, 0, rows - 1) * cols + ((j + cols) % cols)];
  for (let pass = 0; pass < rows + cols && r.some((v) => !v); pass++) {
    const next = r.slice();
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        if (at(r, i, j)) continue;
        const by = [at(r, i, j - 1), at(r, i, j + 1), at(r, i - 1, j), at(r, i + 1, j)].filter(Boolean);
        if (by.length) next[i * cols + j] = by.reduce((a, b) => a + b) / by.length;
      }
    }
    r = next;
  }
  const full = r.slice();
  for (let n = 0; n < rounds; n++) {
    const next = new Float64Array(r.length);
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const s = 0.4 * at(r, i, j) + 0.15 * (at(r, i, j - 1) + at(r, i, j + 1) + at(r, i - 1, j) + at(r, i + 1, j));
        next[i * cols + j] = n < rounds - 2 ? Math.max(s, full[i * cols + j] - 0.002) : s;
      }
    }
    r = next;
  }
  return r;
}

/** How far out `sources` ([data, keep(v)]) reach round a line: `along(p)` gives a point's [row, angle, radius], or null. */
function measureRound(sources, rows, cols, along) {
  const raw = new Float64Array(rows * cols);
  for (const [{ position: P, count }, keep] of sources) {
    for (let v = 0; v < count; v++) {
      if (keep && !keep(v)) continue;
      const q = along([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
      if (!q) continue;
      const i = Math.round(q[0]), j = Math.round((q[1] / TAU) * cols + cols) % cols;
      if (i >= 0 && i < rows) raw[i * cols + j] = Math.max(raw[i * cols + j], q[2]);
    }
  }
  return raw;
}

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

/** Shading normals as drawn cloth has them: spread over the cloth, so its big forms are in two clean tones, not every small dip. */
export function calm(N, T, rounds = 12, keep = 0.2) {
  const n = N.length / 3, edges = new Set();
  for (let i = 0; i < T.length; i += 3) for (let j = 0; j < 3; j++) { const a = T[i + j], b = T[i + ((j + 1) % 3)]; edges.add(a < b ? a * n + b : b * n + a); }
  const pairs = [...edges].map((e) => [Math.floor(e / n) * 3, (e % n) * 3]);
  let M = N.slice();
  const unit = (V) => { for (let v = 0; v < V.length; v += 3) { const l = Math.hypot(V[v], V[v + 1], V[v + 2]) || 1; for (let q = 0; q < 3; q++) V[v + q] /= l; } return V; };
  for (let k = 0; k < rounds; k++) {
    const sum = new Float32Array(N.length);
    for (const [a, b] of pairs) for (let q = 0; q < 3; q++) { sum[a + q] += M[b + q]; sum[b + q] += M[a + q]; }
    unit(sum);
    M = unit(M.map((v, i) => v + sum[i]));
  }
  return unit(M.map((v, i) => keep * N[i] + (1 - keep) * v));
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

/** Sheets as one mesh. */
function joined(sheets) {
  const position = [], index = [];
  for (const s of sheets) { const first = position.length / 3; for (const v of s.position) position.push(v); for (const i of s.index) index.push(first + i); }
  return { position: Float32Array.from(position), index };
}

/** Has point `v` carried by the four bones that `sum` (bone to weight) has most of, heaviest first. */
function heaviest(sum, skinIndex, skinWeight, v) {
  const four = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), all = four.reduce((a, [, w]) => a + w, 0);
  for (let k = 0; k < 4; k++) { skinIndex[v * 4 + k] = four[k]?.[0] ?? 0; skinWeight[v * 4 + k] = (four[k]?.[1] ?? 0) / all; }
}

/** Each point's bones and their weights: those of the nearest points of `sources` ([data, keep(v)]), the nearer the more. */
export function carriedBy(sources, position) {
  const from = [], CELL = 0.03, grid = new Map(), key = (a, b, c) => ((a + 4096) * 8192 + b + 4096) * 8192 + c + 4096, cell = (x, y, z) => key(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL));
  for (const [data, keep] of sources) {
    for (let v = 0; v < data.count; v++) {
      if (keep && !keep(v)) continue;
      const p = [data.position[v * 3], data.position[v * 3 + 1], data.position[v * 3 + 2]], c = cell(...p);
      if (!grid.has(c)) grid.set(c, []);
      grid.get(c).push(from.length);
      from.push({ p, data, v });
    }
  }
  const count = position.length / 3, skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4), NEAR = 8;
  for (let v = 0; v < count; v++) {
    const [x, y, z] = [position[v * 3], position[v * 3 + 1], position[v * 3 + 2]], ci = [x, y, z].map((q) => Math.floor(q / CELL));
    let best = [];
    // (Out from its own cell till enough are found, and one ring more, as a nearer may be there.)
    for (let ring = 0, last = 12; ring <= last; ring++) {
      for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) for (let c = -ring; c <= ring; c++) {
        if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== ring) continue;
        for (const i of grid.get(key(ci[0] + a, ci[1] + b, ci[2] + c)) ?? []) { const { p } = from[i]; best.push([(p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2, i]); }
      }
      if (best.length >= NEAR && last === 12) last = ring + 1;
    }
    best = best.sort((a, b) => a[0] - b[0]).slice(0, NEAR);
    const sum = new Map();
    for (const [d, i] of best) {
      const { data, v: s } = from[i], w = 1 / (d + 1e-5);
      for (let k = 0; k < 4; k++) if (data.skinWeight[s * 4 + k] > 0) sum.set(data.skinIndex[s * 4 + k], (sum.get(data.skinIndex[s * 4 + k]) ?? 0) + w * data.skinWeight[s * 4 + k]);
    }
    heaviest(sum, skinIndex, skinWeight, v);
  }
  return { skinIndex, skinWeight };
}

/** The left foot, measured off the soles a figure was modeled on: `at(p)` gives a point's height over the ground and how far it is
 * forward, in the millimeters the shoes are drawn in (shoes.js), and `size` how big one of those is here. */
export function footOf({ position: S }) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < S.length; v += 3) if (S[v] > 0) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], S[v + q]); hi[q] = Math.max(hi[q], S[v + q]); }
  const size = (hi[2] - lo[2]) / 265;
  return { lo, hi, size, at: (y, z) => [(y - lo[1]) / size, (z - lo[2]) / size - 90] };
}
/** How a street shoe bends, and the hem over it: how much of the point at `y`, `z` (footOf's) goes with the foot, the toes and the shin. */
export function ankleBend(y, z) {
  const toe = ease(60, 147, z), shin = (1 - toe) * ease(56, 139, y);
  return [1 - toe - shin, toe, shin];
}

/**
 * The track suit's parts, as rest data (decodePart's), for a figure whose own are `parts` (decoded, by name) and whose
 * joints are at `at(bone)` (`bone(name)` its index). With `crew` it is the angler's instead: the jacket a sweatshirt, a ribbed
 * round neck where the collar was, no zip, stripes or crest, and a fishing vest to go over it (its parts' `gear`: 'vest').
 * `stage` cuts what a band wears instead: 'tee', a printed T-shirt and slim jeans rolled at the ankle; 'biker', an open leather jacket over
 * a shirt, and jeans; or 'skirt', a shirt and a pleated skirt over leggings. All of them have a studded belt. `street` cuts the plain
 * clothes: a T-shirt with nothing on it, hanging loose over straight jeans that break on the shoe; `close`, up to 1, is how much of that both follow him instead.
 */
export function cutTracksuit(parts, at, bone, { crew = false, stage: band = null, street = false, style = 'street', close = 0, traced = false } = {}) {
  const k = at('hips')[1] / 0.925, { body, hands, gi, pants } = parts, stage = street ? 'street' : band;
  const layered = style === 'layered', open = style === 'overshirt', padded = style === 'hoodie' || style === 'bomber';
  const long = street && style !== 'street';
  const armBones = new Set(['L', 'R'].flatMap((S) => ['arm', 'fore', 'hand'].map((n) => bone(n + S)))), headBones = new Set([bone('head')]);
  const share = (data, set) => (v) => { let s = 0; for (let j = 0; j < 4; j++) if (set.has(data.skinIndex[v * 4 + j])) s += data.skinWeight[v * 4 + j]; return s; };
  const armShare = share(body, armBones), headShare = share(body, headBones);
  const out = [];
  // (`pieces`: sheets, each with what carries it: a cuff by the arm, not by the hip it hangs beside.)
  const add = (name, material, pieces, soft = false) => {
    const { position, index } = joined(pieces.map(([s]) => s)), carried = pieces.map(([s, by]) => carriedBy(by, s.position));
    const skinIndex = Uint16Array.from(carried.flatMap((c) => [...c.skinIndex])), skinWeight = Float32Array.from(carried.flatMap((c) => [...c.skinWeight]));
    // (A T-shirt stays on his shoulders when he turns his head: nothing of it goes with his neck.)
    if (street) for (let i = 0; i < skinIndex.length; i++) if (skinIndex[i] === bone('neck') || skinIndex[i] === bone('head')) skinIndex[i] = bone('chest');
    const count = position.length / 3, own = normalsOf(position, index), normal = soft ? calm(own, index) : own;
    out.push({ name, material, count, position, normal, index: Uint16Array.from(index), skinIndex, skinWeight, uv: null, shape: undefined, delta: null, eyes: null });
  };

  // ———— the jacket: rings from the hem up to the root of the neck, round the trunk
  const COLS = 60, mid = -0.022 * k, y0 = at('hips')[1] + (street ? (padded ? -0.042 : mix(-0.088, -0.056, close)) : 0.004) * k, y1 = at('neck')[1] + 0.034 * k, ROWS = 44;
  const rowY = (i) => mix(y0, y1, i / (ROWS - 1));
  // (A T-shirt hangs from a flatter chest than the gi's, over jeans that are close in the hip, and clear of the gi's skirts.)
  // (Or they are cut to the hip, for `close`: how far out they go to the side, by the height over the hip joint; and so how much narrower than the gi's they are at height `y`.)
  const along = (table, d) => { let i = 1; while (i < table.length - 1 && d > table[i][0]) i++; const [a, b] = [table[i - 1], table[i]]; return mix(a[1], b[1], ease(a[0], b[0], d)); };
  const HIP = [[-0.10, 0.172], [-0.03, 0.171], [0.05, 0.153], [0.11, 0.134], [0.17, 0.126]], broad = (y) => { const near = 0.02 * k; let x = 0; for (let v = 0; v < pants.count; v++) if (Math.abs(pants.position[v * 3 + 1] - y) < near) x = Math.max(x, Math.abs(pants.position[v * 3])); return x; };
  const FIT = close ? Array.from({ length: 28 }, (_, i) => { const d = -0.10 + i * 0.01, y = at('thighL')[1] + d * k; return [d, (along(HIP, d) * k) / (broad(y) || 1)]; }).filter(([, f]) => f < 1.2) : [];
  const JEANS = (y) => mix(1, close ? mix(0.88, along(FIT, clamp((y - at('thighL')[1]) / k, FIT[0][0], FIT.at(-1)[0])), close) : 0.88, ease(at('shinL')[1], at('thighL')[1] - 0.06 * k, y)), slimmer = (data, x, z) => ({ ...data, position: data.position.map((v, i) => (i % 3 === 0 ? v * x(data.position[i + 1]) : i % 3 === 2 ? mid + (v - mid) * z : v)) });
  // How far in the waist of what is worn `close` goes, at height y: the shirt's, and the jeans' under it.
  const drawnIn = (y) => { const low = at('hips')[1], high = at('chest')[1] + 0.02 * k; return 1 - 0.17 * close * bump((y - mix(low, high, 0.46)) / (0.62 * (high - low))); };
  const waist = at('hips')[1] + 0.13 * k, skirtless = street && slimmer(gi, () => 0.98, mix(0.86, 0.98, close));
  const trunk = street ? [[skirtless, (v) => gi.position[v * 3 + 1] > waist], [slimmer(pants, JEANS, 0.90)], [body, (v) => armShare(v) < 0.05 && headShare(v) < 0.4]] : [[gi], [parts.lapel], [parts.undershirt], [pants], [body, (v) => armShare(v) < 0.05 && headShare(v) < 0.4]];
  const polar = ([x, y, z]) => [((y - y0) / (y1 - y0)) * (ROWS - 1), Math.atan2(x, z - mid), Math.hypot(x, z - mid)];
  const wide = easeRadii(measureRound(trunk, ROWS, COLS, polar), ROWS, COLS, 16);
  // (It falls nearly straight from the chest to the hem, not in to the waist.)
  if (street) {
    const row = (y) => Math.round(((y - y0) / (y1 - y0)) * (ROWS - 1)), chest = row(at('chest')[1] + 0.07 * k), low = 3;
    for (let j = 0; j < COLS; j++) for (let i = low + 1; i < chest; i++) wide[i * COLS + j] = Math.max(wide[i * COLS + j], mix(wide[i * COLS + j], mix(wide[low * COLS + j], wide[chest * COLS + j] * 0.93, (i - low) / (chest - low)), 0.62 * (1 - close)));
  }
  // (Or it is drawn in to the waist, and lies over the bust and the hips.)
  if (street && close) for (let i = 0; i < ROWS; i++) {
    const y = rowY(i), by = drawnIn(y);
    for (let j = 0; j < COLS; j++) { const c = Math.cos((j / COLS) * TAU); wide[i * COLS + j] = wide[i * COLS + j] * by + 0.013 * k * close * Math.max(0, c) ** 1.5 * bump((y - at('chest')[1] - 0.052 * k) / (0.085 * k)); }
  }
  // (Clear of what is under it, and hanging a little full above the hem, which draws it in.)
  // (A T-shirt's back is not the gi's, which hangs straight from the collar: it lies over the shoulder blades, one each side, in between
  // them down the spine, and falls in from them to the small of the back. How much further out that is, at height y.)
  const blade = at('armL')[1] - 0.074 * k, yoke = at('armL')[1] - 0.022 * k, small = at('hips')[1] + 0.175 * k;
  const backed = (y, a) => {
    const off = Math.abs(Math.atan2(Math.sin(a), -Math.cos(a))), c = Math.max(0, -Math.cos(a));
    if (!c) return 0;
    return k * (0.0065 * Math.exp(-(((off - 0.56) / 0.38) ** 2)) * (y > blade ? 1 - ease(blade, yoke, y) : Math.exp(-(((y - blade) / (0.062 * k)) ** 2)))
      - 0.0026 * Math.exp(-((off / 0.26) ** 2)) * ease(small - 0.10 * k, small, y)
      - 0.0050 * c * ease(blade - 0.02 * k, yoke, y)
      - mix(0.016, 0.006, close) * c * Math.exp(-(((y - small) / (0.085 * k)) ** 2)));
  };
  const sideR = (y, a) => {
    const i = clamp(((y - y0) / (y1 - y0)) * (ROWS - 1), 0, ROWS - 1.001), j = (((a / TAU) * COLS) % COLS + COLS) % COLS;
    const i0 = Math.floor(i), j0 = Math.floor(j), g = (r, c) => wide[r * COLS + (c % COLS)];
    const r = mix(mix(g(i0, j0), g(i0, j0 + 1), j - j0), mix(g(i0 + 1, j0), g(i0 + 1, j0 + 1), j - j0), i - i0);
    const up = (y - y0) / k;
    // (A loose hem swings clear of him all the way round, in a few long folds down from the chest.)
    if (street) return r + backed(y, a) + k * ((padded ? 0.011 * ease(0, 0.065, up) + 0.005 : 0) + 0.0065 + 0.003 * (1 - ease(0.02, 0.30, up)) + 0.0045 * Math.sin(a * 5 + 1.3 * Math.sin(a * 2) + up * 5) * (1 - ease(0.05, 0.30, up))
      + 0.0024 * Math.sin(up * 70 + 2.4 * Math.sin(a * 2 + 0.7)) * bump((up - 0.17) / 0.09) * Math.abs(Math.sin(a)));
    return r + k * (0.007 + 0.010 * ease(0.018, 0.04, up) * (1 - ease(0.06, 0.2, up))
      + 0.0022 * Math.sin(up * 105 + 2.2 * Math.sin(a * 2 + 0.7)) * bump((up - 0.085) / 0.075) * (0.5 + 0.5 * Math.abs(Math.sin(a))));
  };
  // (From the armpits' height up it closes over the shoulders to the neck: steep at first, then along their slope.)
  const over = at('armL')[1] - 0.022 * k, neckZ = mix(at('neck')[2], at('head')[2], 0.3), most = at('armL')[0] + (street ? 0.026 : 0.012) * k;
  const NECK = 0.077 * k, start = (a) => Math.min(sideR(over, a), most / Math.max(0.3, Math.abs(Math.sin(a))));
  // (How square the shoulder is, each way round: as much as keeps it clear of the skin there.)
  let square = new Float64Array(COLS).fill(1.9);
  for (let v = 0; v < body.count; v++) {
    const [x, y, z] = [body.position[v * 3], body.position[v * 3 + 1], body.position[v * 3 + 2]], t = (y - over) / (y1 - over);
    if (t < 0.05 || t > 0.97 || armShare(v) > 0.4 || headShare(v) > 0.3) continue;
    const zc = z - mix(mid, neckZ, t), a = Math.atan2(x, zc), far = start(a), u = (far - Math.hypot(x, zc) - 0.007 * k) / (far - NECK);
    const j = Math.round((a / TAU) * COLS + COLS) % COLS, e = u >= 1 ? 0 : Math.log(1 - t) / Math.log(1 - Math.max(0.02, u));
    square[j] = Math.max(square[j], Math.min(6, e));
  }
  square = square.map((_, j) => Math.max(square[(j + 1) % COLS], square[j], square[(j + COLS - 1) % COLS]));
  for (let n = 0; n < 4; n++) square = square.map((v, j) => 0.5 * v + 0.25 * (square[(j + 1) % COLS] + square[(j + COLS - 1) % COLS]));
  const squareAt = (a) => { const j = (((a / TAU) * COLS) % COLS + COLS) % COLS, i = Math.floor(j); return mix(square[i % COLS], square[(i + 1) % COLS], j - i); };
  const overAt = (y, a) => (y <= over ? 0 : 1 - (1 - Math.min(1, (y - over) / (y1 - over))) ** (1 / squareAt(a)));
  const trunkR = (y, a) => { const r = sideR(Math.min(y, over), a); return y <= over ? r : mix(start(a), NECK, overAt(y, a)); };
  const round = (y, a, lift = 0) => { const r = trunkR(y, a) + lift; const t = clamp((y - over) / (y1 - over), 0, 1); return [Math.sin(a) * r, y + lift * t, mix(mid, neckZ, t) + Math.cos(a) * r]; };
  // (A T-shirt is not drawn in to the neck: from the arm it slopes up along the shoulder to a round neckline cut close about his own,
  // high at the sides and low in front. `crest(a, r)` is its height out at `r`, that way round, over whatever of him is under it.)
  const NECKLINE = [0.0670 * k, 0.0900 * k, 0.0660 * k], brim = at('neck')[1], UP = 24;
  const neckline = (a) => { const c = Math.cos(a); return 1 / Math.hypot(Math.sin(a) / NECKLINE[0], c / NECKLINE[c > 0 ? 1 : 2]); };
  const rimAt = (a) => brim + (0.036 - 0.071 * Math.max(0, Math.cos(a)) ** 1.15 - 0.006 * Math.max(0, -Math.cos(a))) * k;
  // (Behind, it comes down off his neck in a long slope to the shoulder blades, not square across.)
  const slope = (a, u) => {
    const side = Math.sin(a) ** 2, back = ease(0, 0.8, -Math.cos(a)), w = clamp(u, 0, 1), across = mix(side, side ** 3, back);
    return over + (rimAt(a) - over) * (1 - 0.36 * side * u) * Math.max(0, 1 - w ** mix(mix(2.4, 1.35, back), 10, across)) ** mix(0.5, 0.74, back * (1 - across));
  };
  const out01 = (a, r) => (r - neckline(a)) / Math.max(0.004 * k, start(a) - neckline(a));
  let clear = new Float64Array(COLS * UP);
  // (The skin in the open front of a gi stands out past where a T-shirt's neck lies: it is pressed in under that, and
  // up from the neckline to his neck.)
  if (street) {
    const position = body.position.slice(), moved = new Set();
    for (let v = 0; v < body.count; v++) {
      const [x, y, z] = [position[v * 3], position[v * 3 + 1], position[v * 3 + 2]], loose = 1 - ease(0.15, 0.5, headShare(v));
      if (y < over || armShare(v) > 0.4 || headShare(v) > 0.97) continue;
      const zc = z - mix(mid, neckZ, clamp((y - over) / (y1 - over), 0, 1)), a = Math.atan2(x, zc), far = Math.hypot(x, zc), rim = neckline(a);
      const most = slope(a, Math.max(0, out01(a, far))) - mix(0.018, 0.011, Math.sin(a) ** 2) * k + Math.max(0, rim * 0.95 - far) * 2.4;
      // (His neck is drawn well in, clear of the one that goes with the shirt: `nape`, below.)
      position[v * 3] *= 0.66; position[v * 3 + 2] = neckZ + (z - neckZ) * 0.66;
      if (y > most) position[v * 3 + 1] = mix(y, most, loose);
      moved.add(v);
    }
    // (His arms, too, are drawn in: bare, they are gone over whole, from the sleeve to the wrist, below.)
    for (let v = 0; v < body.count; v++) {
      const m = body.position[v * 3] < 0 ? 'R' : 'L', [a, b, c] = [at(`arm${m}`), at(`fore${m}`), at(`hand${m}`)], p = [0, 1, 2].map((q) => position[v * 3 + q]);
      if (armShare(v) < 0.6 || p[1] > a[1] - 0.06 * k) continue;
      const [from, to] = p[1] > b[1] ? [a, b] : [b, c], t = (p[1] - from[1]) / (to[1] - from[1]);
      for (const q of [0, 2]) position[v * 3 + q] = mix(mix(from[q], to[q], t), p[q], 0.84);
      moved.add(v);
    }
    const flat = normalsOf(position, body.index), normal = body.normal.slice();
    for (const v of moved) for (let j = 0; j < 3; j++) normal[v * 3 + j] = flat[v * 3 + j];
    out.skin = { position, normal };
  }
  if (street) {
    for (let v = 0; v < body.count; v++) {
      const [x, y, z] = [out.skin.position[v * 3], out.skin.position[v * 3 + 1], out.skin.position[v * 3 + 2]];
      if (y < over || armShare(v) > 0.4 || headShare(v) > 0.3) continue;
      const zc = z - mix(mid, neckZ, clamp((y - over) / (y1 - over), 0, 1)), a = Math.atan2(x, zc), u = out01(a, Math.hypot(x, zc));
      if (u < 0 || u > 0.97) continue;
      const i = Math.round(u * (UP - 1)), j = Math.round((a / TAU) * COLS + COLS) % COLS;
      clear[j * UP + i] = Math.max(clear[j * UP + i], Math.min(0.03 * k, y + 0.005 * k - slope(a, u)));
    }
    for (let n = 0; n < 6; n++) {
      const was = clear;
      clear = was.map((v, q) => { const j = Math.floor(q / UP), i = q % UP, g = (c, u) => was[((j + c + COLS) % COLS) * UP + clamp(u, 0, UP - 1)], near = (g(-1, i) + g(1, i) + g(0, i - 1) + g(0, i + 1)) / 4; return n < 2 ? Math.max(v, near) : 0.5 * v + 0.5 * near; });
    }
  }
  const crest = (a, r) => {
    const u = out01(a, r), i = clamp(u, 0, 1) * (UP - 1), j = (((a / TAU) * COLS) % COLS + COLS) % COLS, i0 = Math.min(UP - 2, Math.floor(i)), j0 = Math.floor(j), g = (c, n) => clear[(c % COLS) * UP + n];
    return slope(a, u) + mix(mix(g(j0, i0), g(j0, i0 + 1), i - i0), mix(g(j0 + 1, i0), g(j0 + 1, i0 + 1), i - i0), j - j0);
  };
  const lying = (a, r, lift = 0) => { const y = crest(a, r), t = clamp((y - over) / (y1 - over), 0, 1); return [Math.sin(a) * r, y + lift, mix(mid, neckZ, t) + Math.cos(a) * r]; };
  // (As far out that way as `s` over the cloth from the neckline is: straight down his chest in front, along the shoulder at the side.)
  const outBy = (a, s) => {
    let r = neckline(a), y = crest(a, r), gone = 0;
    for (const step = 0.0001 * k; gone < s; r += step) { const next = crest(a, r + step); gone += Math.hypot(step, next - y); y = next; }
    return r;
  };
  const awayTrunk = (p) => [p[0], 0, p[2] - mid], HEM = 0.034 * k;
  const rows = [];
  for (let i = 0; i < ROWS; i++) if (rowY(i) > y0 + (street ? 0 : HEM) + 0.004 * k && rowY(i) < over) rows.push(rowY(i));
  const below = rows.length + 1, CLOSE = street ? 18 : 13;
  for (let i = 0; i < CLOSE; i++) rows.push(over + (y1 - over) * (1 - (1 - i / (CLOSE - 1)) ** 2.6));
  rows.unshift(y0 + (street ? 0 : HEM));
  // The hem: a band drawn in, its edge turned under.
  const hem = [[0.002, -0.014], [0, -0.003], [0.006, 0.001], [0.017, 0.0015], [0.028, 0.0008], [0.034, -0.002], [0.036, -0.012]];
  const banded = (y, a) => trunkR(y0 + 0.004 * k, a) * 0.5 + trunkR(y, a) * 0.5;
  // (The jacket's own lower edge goes on down inside the band, so nothing under it shows between the two as he bends.)
  const tuck = [0.012, 0.024].map((v) => y0 + v * k);
  const shirt = open || (stage && stage !== 'tee' && !street) ? 'midnight' : 'gi';
  const cut = (i, j) => {
    const a = (j / COLS) * TAU;
    if (street && i - 2 >= below) return lying(a, mix(neckline(a), start(a), Math.cos(((i - 2 - below) / (CLOSE - 1)) * Math.PI * 0.5) ** 0.8));
    if (i > 1) return round(rows[i - 2], a);
    // (Hanging loose, its edge is turned under instead.)
    if (street) return round(y0 + [0.020, 0.001][i] * k, a, [-0.006, -0.0022][i] * k);
    const r = banded(tuck[i], a) - 0.004 * k;
    return [Math.sin(a) * r, tuck[i], mid + Math.cos(a) * r];
  };
  let laid = Array.from({ length: rows.length + 2 }, (_, i) => Array.from({ length: COLS }, (_, j) => cut(i, j)));
  // (Where a T-shirt's trunk turns in over the shoulders it is eased, front and back, so there is no corner across it.)
  if (street) for (let n = 0; n < 14; n++) {
    laid = laid.map((row, i) => { const by = 0.5 * bump((i - 2 - below) / 7); return by ? row.map((p, j) => p.map((v, q) => mix(v, (laid[i - 1][j][q] + laid[i + 1][j][q]) / 2, by))) : row; });
  }
  // Both layers meet on one row, including when the hem rides up over a bent thigh.
  const bottomRow = layered ? 4 : 0;
  if (layered) add('under hem', 'midnight', [[sheet(bottomRow + 1, COLS, (i, j) => laid[i][j], true, awayTrunk), trunk]]);
  add('track jacket', shirt, [[sheet(laid.length - bottomRow, COLS, (i, j) => laid[i + bottomRow][j], true, awayTrunk), trunk]], true);
  const cloths = trunk.slice(0, 3), bands = [[sheet(hem.length, COLS, (i, j) => {
    const a = (j / COLS) * TAU, r = banded(y0 + hem[i][0] * k, a) + hem[i][1] * k;
    return [Math.sin(a) * r, y0 + hem[i][0] * k, mid + Math.cos(a) * r];
  }, true, awayTrunk), [...cloths, [pants, (v) => pants.position[v * 3 + 1] > at('thighL')[1]]]]];

  // The collar: up out of the jacket's neck, close round the neck, lower under the chin.
  const CR = 9, foot = y1 - 0.012 * k;
  const neckAt = ([x, y, z]) => [((y - foot) / (0.06 * k)) * 5, Math.atan2(x, z - neckZ), Math.hypot(x, z - neckZ)];
  const neck = easeRadii(measureRound([[body, (v) => armShare(v) < 0.05 && headShare(v) < 0.75]], 6, COLS, (p) => (p[1] > foot - 0.004 * k ? neckAt(p) : null)), 6, COLS, 6);
  const collar = sheet(CR, COLS, (i, j) => {
    const a = (j / COLS) * TAU, t = Math.min(1, i / (CR - 3)), front = ease(-0.2, 0.95, Math.cos(a)), tall = mix(0.058, 0.036, front) * k;
    const y = foot + tall * t - (i > CR - 3 ? 0.004 * k * (i - CR + 2) : 0) + (i === CR - 2 ? 0.004 * k : 0);
    const r = neck[COLS * 2 + j] + (0.011 + 0.004 * t) * k - (i > CR - 3 ? 0.004 * k * (i - CR + 3) : 0);
    // (Its foot wide enough to close the jacket's neck, which it stands through.)
    const w = mix(Math.max(r, NECK + 0.002 * k), r, ease(0.25, 0.7, t));
    return [Math.sin(a) * w, y, neckZ + Math.cos(a) * w];
  }, true, (p) => [p[0], 0, p[2] - neckZ]);
  // (The sweatshirt's is a band lying round the root of the neck, lower in front, its edge turned in.)
  const RIB = [[0, 0.0012, 0], [0.0002, 0.0034, 0], [0.007, 0.0034, 0.004], [0.014, 0.0030, 0.010], [0.0165, 0.0012, 0.0125], [0.016, -0.004, 0.0135], [0.009, -0.010, 0.013]];
  const rib = () => sheet(RIB.length, COLS, (i, j) => {
    const a = (j / COLS) * TAU, dip = 0.013 * ease(-0.1, 1, Math.cos(a)), [up, lift, into] = RIB[i], y = y1 - (0.006 + dip - up * 0.75) * k;
    const e = round(Math.min(y, y1), a, lift * k), r = Math.hypot(e[0], e[2] - neckZ), q = Math.max(0.004, r - into * 0.55 * k);
    return [(e[0] / r) * q, y + (lift > 0 ? lift * 0.5 : 0) * k, neckZ + ((e[2] - neckZ) / r) * q];
  }, true, (p, i) => [p[0], i > 1 ? 0.06 : 0, p[2] - neckZ]);
  // (A T-shirt's lies flat round the neck it is cut to.)
  const CREW = [[0.0128, -0.001], [0.0124, 0.0018], [0.0070, 0.0028], [0.0012, 0.0026], [-0.0008, 0.0006], [-0.0006, -0.0030], [0.0030, -0.0070]];
  const crewNeck = () => sheet(CREW.length, COLS, (i, j) => { const a = (j / COLS) * TAU, [wide, lift] = CREW[i]; return lying(a, wide > 0 ? outBy(a, wide * k) : neckline(a) + wide * k, lift * k); }, true, (p, i) => (i > 3 ? [-p[0], 0.02, neckZ - p[2]] : [p[0], 0.08, p[2] - neckZ]));
  if (street) {
    // (The seam it is sewn on by, and his own neck, spreading from under the jaw to go in under it all round.
    const sewn = sheet(3, COLS, (i, j) => { const a = (j / COLS) * TAU; return lying(a, outBy(a, (0.0122 + i * 0.0004) * k), [0.0008, 0.0021, 0.0006][i] * k); }, true, (p) => [p[0], 0.05, p[2] - neckZ]);
    add('neck seam', 'ink', [[sewn, trunk]]);
    // It goes on up inside his jaw, all one skin: with the shirt where it comes out of it, with his head where it goes in to that.)
    const NAPE = 36, own = Array.from({ length: body.count }, (_, v) => v).filter((v) => body.position[v * 3 + 1] > foot && armShare(v) < 0.05 && headShare(v) > 0.01 && headShare(v) < 0.97);
    const brow = own.reduce((m, v) => Math.max(m, body.position[v * 3 + 1]), 0), HIGH = 8;
    const all = easeRadii(measureRound([[body, (v) => armShare(v) < 0.05 && headShare(v) < 0.97]], HIGH, COLS, (p) => { if (p[1] < foot - 0.004 * k) return null; const q = neckAt(p); return [((p[1] - foot) / (brow - foot)) * (HIGH - 1), q[1], q[2]]; }), HIGH, COLS, 6);
    const nape = sheet(NAPE, COLS, (i, j) => {
      const a = (j / COLS) * TAU, t = i / (NAPE - 1), low = lying(a, neckline(a) * 0.985, -0.0060 * k), wide = Math.hypot(low[0], low[2] - neckZ), y = mix(low[1], brow, t);
      const row = clamp(((y - foot) / (brow - foot)) * (HIGH - 1), 2, HIGH - 1.001), n = Math.floor(row), slim = Math.min(neckline(a) * 0.86, mix(all[n * COLS + j], all[(n + 1) * COLS + j], row - n));
      // (Spreading low in front, where his collarbones are; at the sides, close above the shirt.)
      const q = mix(slim, Math.max(wide, slim), (1 - ease(0, mix(0.014, 0.062, Math.max(0, Math.cos(a)) ** 4) * k, y - low[1])) ** 1.6);
      return [Math.sin(a) * q, y, neckZ + Math.cos(a) * q];
    }, true, (p) => [p[0], 0, p[2] - neckZ]);
    add('nape', 'skin', [[nape, trunk]], true);
    const { skinIndex, skinWeight } = out.at(-1), [chest, stem, head] = ['chest', 'neck', 'head'].map((n) => bone(n));
    for (let i = 0; i < NAPE; i++) for (let j = 0; j < COLS; j++) {
      const t = i / (NAPE - 1), v = (i * COLS + j) * 4, up = ease(0.42, 0.92, t), still = 1 - ease(0.02, 0.55, t);
      skinIndex.set([chest, stem, head, 0], v);
      skinWeight.set([still * (1 - up), (1 - still) * (1 - up), up, 0], v);
    }
  }
  if (stage) bands.length = 0;
  bands.push([street ? crewNeck() : crew || stage ? rib() : collar, cloths]);

  // The zip, up the front, and its pull.
  const zipRows = 40, zip = sheet(zipRows, 3, (i, j) => { const y = mix(y0 + 0.002 * k, y1 - 0.004 * k, i / (zipRows - 1)); return round(y, (j - 1) * 0.026, 0.0012 * k + (j === 1 ? 0.0012 * k : 0)); }, false, () => [0, 0, 1]);
  const pullY = y1 - 0.03 * k, pull = sheet(4, 3, (i, j) => round(pullY - i * 0.007 * k, (j - 1) * 0.045, (0.004 + (j === 1 ? 0.0015 : 0)) * k), false, () => [0, 0, 1]);

  // ———— the sleeves: rings down each arm, square to it, from inside the jacket's shoulder to the wrist
  const SC = 30, stripes = [], sleeves = [], arms = [], cuffs = [], SLEEVE = 46;
  for (const S of ['L', 'R']) {
    const m = S === 'L' ? 1 : -1, [a, b, c] = [at(`arm${S}`), at(`fore${S}`), at(`hand${S}`)];
    const sub = (p, q) => p.map((v, i) => v - q[i]), l1 = Math.hypot(...sub(b, a)), l2 = Math.hypot(...sub(c, b)), end = l1 + l2 - 0.006 * k;
    const d1 = sub(b, a).map((v) => v / l1), d2 = sub(c, b).map((v) => v / l2), head = -0.038 * k;
    // The middle line, eased round the elbow; and the ways square to it, outward and forward.
    const dir = (s) => { const t = ease(l1 - 0.09 * k, l1 + 0.09 * k, s), d = d1.map((v, i) => mix(v, d2[i], t)), l = Math.hypot(...d); return d.map((v) => v / l); };
    const on = (s) => (s < l1 ? a.map((v, i) => v + d1[i] * s) : b.map((v, i) => v + d2[i] * (s - l1)));
    const square = (s) => { const d = dir(s), f = [0, 0, 1].map((v, i) => v - d[2] * d[i]), l = Math.hypot(...f), w = f.map((v) => v / l), u = [d[1] * w[2] - d[2] * w[1], d[2] * w[0] - d[0] * w[2], d[0] * w[1] - d[1] * w[0]]; return [u[0] * m < 0 ? u.map((v) => -v) : u, w]; };
    const upto = (p) => { const e = sub(p, a), s = e[0] * d1[0] + e[1] * d1[1] + e[2] * d1[2]; if (s < l1) return s; const g = sub(p, b); return l1 + Math.max(0, g[0] * d2[0] + g[1] * d2[1] + g[2] * d2[2]); };
    const rowOf = (s) => ((s - head) / (end - head)) * (SLEEVE - 1), sideOf = (data) => { const mine = share(data, new Set(['arm', 'fore', 'hand'].map((n) => bone(n + S)))); return (v) => data.position[v * 3] * m > 0 && mine(v) > 0.45; };
    const under = [[body, sideOf(body)], [hands, sideOf(hands)]];
    const raw = measureRound(under, SLEEVE, SC, (p) => { const s = upto(p); if (s > end || s < 0.02 * k) return null; const o = on(s), [u, w] = square(s), e = sub(p, o); return [rowOf(s), Math.atan2(e[0] * w[0] + e[1] * w[1] + e[2] * w[2], e[0] * u[0] + e[1] * u[1] + e[2] * u[2]), Math.hypot(...e)]; });
    const eased = easeRadii(raw, SLEEVE, SC, 10);
    const radius = (i, j) => {
      const s = mix(head, end, i / (SLEEVE - 1)), g = (j / SC) * TAU, near = (s - l1) / k;
      const cap = Math.sqrt(Math.max(0, 1 - clamp(((street ? 0.060 : 0.040) * k - s) / ((street ? 0.098 : 0.078) * k), 0, 1) ** 2));
      const fold = 0.0026 * Math.sin(near * 190 + 1.4 * Math.sin(g + 0.6)) * bump(near / 0.085) + 0.0018 * Math.sin(near * 150 + Math.cos(g) * 2) * bump((near - 0.17) / 0.06);
      const i0 = Math.min(SLEEVE - 2, Math.floor(i)), full = Math.max(mix(eased[i0 * SC + (j % SC)], eased[(i0 + 1) * SC + (j % SC)], i - i0), mix(0.047, 0.034, ease(0, l1 + l2, s)) * k) + (0.0085 + 0.007 * bump((s - end + 0.05 * k) / (0.07 * k)) + fold) * k;
      // (Gathered into the cuff at its end.)
      const last = (SLEEVE - 1 - CUFF), into = ease(last - 1.6, last, i);
      return Math.max(0.0004, mix(full * cap, wrist(j % SC) - 0.0025 * k, into));
    };
    const CUFF = 3, wrist = (j) => { let r = 0; for (let i = SLEEVE - 5; i < SLEEVE; i++) r = Math.max(r, eased[i * SC + j]); return r + 0.008 * k; };
    const place = (i, j, lift = 0) => { const s = mix(head, end, i / (SLEEVE - 1)), o = on(s), [u, w] = square(s), g = (j / SC) * TAU, r = radius(i, j) + lift; return o.map((v, q) => v + (u[q] * Math.cos(g) + w[q] * Math.sin(g)) * r); };
    const away = (p) => sub(p, on(upto(p)));
    if (long) {
      // Knit jersey under a short sleeve, or a full sleeve gathered at the wrist.
      const cuff = padded ? 0.056 : 0.050, easeIn = (row) => ease(SLEEVE - 9, SLEEVE - 4, row);
      const extra = padded ? 0.012 : open ? 0.006 : 0.001;
      const first = layered ? Math.floor(rowOf(l1 * 0.40)) : 0;
      const sleeve = sheet(SLEEVE - CUFF - first, SC, (i, j) => {
        const row = i + first;
        return place(row, j, k * extra * ease(0, 3, row) * (1 - easeIn(row)));
      }, true, away);
      (layered ? arms : sleeves).push([sleeve, under]);
      const rim = [[-cuff, -0.007], [-cuff, 0.001], [-cuff + 0.004, 0.003], [-0.003, 0.002], [0, 0.001], [0.002, -0.008]];
      cuffs.push([sheet(rim.length, SC, (i, j) => {
        const s = end + rim[i][0] * k, o = on(s), [u, w] = square(s), g = j / SC * TAU;
        const r = wrist(j) + rim[i][1] * k;
        return o.map((v, q) => v + r * (u[q] * Math.cos(g) + w[q] * Math.sin(g)));
      }, true, away), under]);
      if (!layered) continue;
    }
    if (stage && stage !== 'biker') {
      // A short sleeve: half way to the elbow, wide of the arm there, its edge turned under.
      if (street && !long) {
        // (The arm that comes out of it, all one skin: the body's as far as the elbow and the hands' from there, eased into each other.)
        const top = Math.round(rowOf(l1 * 0.42)), low = Math.round(rowOf(l1 + l2 - 0.030 * k));
        arms.push([sheet(low - top + 1, SC, (i, j) => {
          const row = top + i, s = mix(head, end, row / (SLEEVE - 1)), o = on(s), [u, w] = square(s), g = (j / SC) * TAU, r = eased[row * SC + j] + 0.0006 * k - 0.0030 * k * ease(low - 2, low, row);
          return o.map((v, q) => v + (u[q] * Math.cos(g) + w[q] * Math.sin(g)) * r);
        }, true, away), under]);
      }
      const last = Math.round(rowOf(l1 * (stage === 'skirt' ? 0.42 : street ? 0.66 : 0.6)));
      // (With rings enough over the shoulder, on what is all he has on, that its top is round.)
      const rings = street ? [0, 0.12, 0.35, 0.7, 1.1, 1.6, 2.1, 2.7, 3.3, ...Array.from({ length: last - 3 }, (_, i) => i + 4)] : Array.from({ length: last + 1 }, (_, i) => i);
      sleeves.push([sheet(rings.length + 1, SC, (n, j) => { const i = rings[Math.min(n, rings.length - 1)]; return place(i, j, n === rings.length ? -0.012 * k : (street ? 0.010 : 0.007) * k * ease(last * 0.45, last, i)); }, true, away), under]);
      continue;
    }
    sleeves.push([sheet(SLEEVE - CUFF, SC, (i, j) => place(i, j, stage ? 0.003 * k : 0), true, away), under]);
    // The cuff: drawn in to the wrist, turned under at its edge.
    const cuff = crew ? [[-0.050, -0.012], [-0.049, 0.0005], [-0.040, 0.0025], [-0.016, 0.0025], [0.001, 0.002], [0.003, -0.005], [-0.002, -0.012]] : [[-0.036, -0.012], [-0.034, -0.003], [-0.026, 0], [-0.012, 0], [-0.001, -0.001], [0.001, -0.006], [-0.004, -0.012]];
    bands.push([sheet(cuff.length, SC, (i, j) => { const s = end + cuff[i][0] * k, o = on(s), [u, w] = square(s), g = (j / SC) * TAU, r = wrist(j) + cuff[i][1] * k; return o.map((v, q) => v + (u[q] * Math.cos(g) + w[q] * Math.sin(g)) * r); }, true, away), under]);
    // Two stripes down the outside of it.
    const first = Math.ceil(rowOf(0.008 * k));
    for (const g of [-0.17, 0.17]) stripes.push([sheet(SLEEVE - CUFF - first, 3, (i, j) => {
      const row = first + i, e = ((g + (j - 1) * 0.075) / TAU) * SC + SC, j0 = Math.floor(e), p = place(row, j0 % SC, 0.0013 * k), q = place(row, (j0 + 1) % SC, 0.0013 * k);
      return p.map((v, x) => mix(v, q[x], e - j0));
    }, false, away), under]);
  }
  add('track sleeves', 'gi', sleeves, true);
  if (arms.length) add(layered ? 'under sleeves' : 'bare arms', layered ? 'midnight' : 'skin', arms, true);
  if (cuffs.length) add('rib cuffs', padded ? 'belt' : layered ? 'midnight' : 'gi', cuffs);
  if (stage === 'skirt') out[out.length - 1].material = shirt;

  // ———— the trousers: the gi's, smoothed, each leg let down from the knee to the ankle and drawn to a straight taper
  const P = pants.position.slice(), T = pants.index, count = pants.count;
  // (Its points by where they are, so what is joined there is smoothed as one.)
  const ids = new Map(), of = new Uint32Array(count);
  for (let v = 0; v < count; v++) { const c = `${P[v * 3]},${P[v * 3 + 1]},${P[v * 3 + 2]}`; if (!ids.has(c)) ids.set(c, v); of[v] = ids.get(c); }
  const beside = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < T.length; i += 3) for (let j = 0; j < 3; j++) { const a = of[T[i + j]], b = of[T[i + ((j + 1) % 3)]]; if (a !== b) { beside[a].add(b); beside[b].add(a); } }
  const smooth = (rounds) => {
    for (let n = 0; n < rounds; n++) {
      const was = P.slice(), by = n % 2 ? -0.53 : 0.5;
      for (let v = 0; v < count; v++) {
        if (of[v] !== v || !beside[v].size) continue;
        for (let q = 0; q < 3; q++) { let s = 0; for (const b of beside[v]) s += was[b * 3 + q]; P[v * 3 + q] += by * (s / beside[v].size - was[v * 3 + q]); }
      }
      for (let v = 0; v < count; v++) if (of[v] !== v) for (let q = 0; q < 3; q++) P[v * 3 + q] = P[of[v] * 3 + q];
    }
  };
  smooth(24);
  let bottom = Infinity;
  for (let v = 0; v < count; v++) bottom = Math.min(bottom, P[v * 3 + 1]);
  const hip = at('thighL'), knee = at('shinL'), ankle = at('footL'), crotch = hip[1] - 0.10 * k;
  // Cut a straight leg down over either shoe, higher at the laces than at the heel.
  const denim = street && traced, sole = denim && footOf(parts.outsole);
  const ends = denim ? sole.lo[1] + 70 * sole.size : ankle[1] + (street ? mix(-0.022, -0.006, close) : -0.012) * k;
  /** Where the hem is, `g` round the leg from its outside toward its front. */
  const hemAt = (g) => (denim ? sole.lo[1] + mix(62, 98, ease(-0.9, 0.95, Math.sin(g))) * sole.size : ends);
  /** The least the leg may be there, at height `y`: clear of the shoe's collar, its tongue and its laces. */
  const clears = (y, g) => {
    const h = sole.at(y, 0)[0], up = Math.sin(g), side = mix(47, 45, ease(80, 150, h));
    const deep = up > 0 ? mix(80, 60, ease(92, 165, h)) : mix(66, 55, ease(60, 150, h));
    return sole.size / Math.hypot(Math.cos(g) / side, up / deep);
  };
  const slim = street ? mix(0.0585, 0.0500, close) : stage ? (stage === 'skirt' ? 0.048 : 0.055) : 0.062, tight = stage ? 0.93 : 0.98;
  if (close) for (let v = 0; v < count; v++) { P[v * 3] *= JEANS(Math.max(crotch, P[v * 3 + 1])); P[v * 3 + 2] = mid + (P[v * 3 + 2] - mid) * 0.93; }
  // (Slim ones follow the leg: how far out from its middle they are, by the height as a share of the thigh, and under that of the shin.)
  const SLIM = [[-1, 0.0475], [-0.86, 0.0445], [-0.62, 0.0500], [-0.30, 0.0575], [0, 0.0560], [0.22, 0.0590], [0.62, 0.0690], [1, 0.0780]];
  const slimLeg = (y) => along(SLIM, y > knee[1] ? (y - knee[1]) / (crotch - knee[1]) : (y - knee[1]) / (knee[1] - ends)) * k;
  const above = [hip[0] - 0.007 * k * close, 0, hip[2]];
  const line = (y) => (y > knee[1] ? [0, 2].map((q) => mix(knee[q], above[q], (y - knee[1]) / (hip[1] - knee[1]))) : [0, 2].map((q) => mix(ankle[q], knee[q], (y - ankle[1]) / (knee[1] - ankle[1]))));
  // Each leg's middle and mean radius at the thigh, from which it tapers.
  let sum = 0, some = 0;
  for (let v = 0; v < count; v++) { const y = P[v * 3 + 1]; if (Math.abs(y - crotch + 0.06 * k) > 0.015 * k) continue; const c = line(y); sum += Math.hypot(Math.abs(P[v * 3]) - c[0], P[v * 3 + 2] - c[1]); some++; }
  const thigh = sum / some;
  for (let v = 0; v < count; v++) {
    let [x, y, z] = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    if (y > crotch) continue;
    const m = x < 0 ? -1 : 1, c = line(y), dx = x * m - c[0], dz = z - c[1], r = Math.hypot(dx, dz) || 1e-6, below = y < knee[1];
    const g = Math.atan2(dz, dx), hem = hemAt(g);
    if (below) y = mix(hem, knee[1], (y - bottom) / (knee[1] - bottom));
    const t = ease(crotch, crotch - 0.12 * k, y), n = line(y), d = (y - knee[1]) / k, low = (y - hem) / k;
    // (Straight, a little deeper than wide; a few soft folds at the knee, and where it breaks on the shoe.)
    const fold = 0.0032 * Math.sin(d * 120 + 1.7 * Math.sin(g + 0.4)) * bump(d / 0.11) + 0.0042 * Math.sin(low * 135 + 1.2 * Math.cos(g)) * bump((low - 0.055) / 0.06);
    // (Jeans are worn at the knee, and stacked where they come down on the shoe.)
    const worn = street ? 0.0052 * Math.sin(low * 92 + 1.6 * Math.cos(g + 0.5)) * bump((low - 0.080) / 0.080) + 0.0040 * Math.sin(d * 62 - 1.9 * Math.cos(g)) * bump((d + 0.06) / 0.11) : 0;
    const loose = (mix(slim * k, thigh * tight, ease(ends - 0.05 * k, crotch, y)) + (fold + worn) * k) * (1 + 0.10 * Math.sin(g) ** 2 * (1 - ease(ends, crotch, y)));
    // (The calf of a slim one stands out behind.)
    const want = close ? mix(loose, slimLeg(y) + (fold + worn) * 0.6 * k + 0.007 * k * Math.max(0, -Math.sin(g)) * bump((y - mix(ends, knee[1], 0.68)) / (0.15 * k)), close) : loose;
    // (Close at the knee and the calf, and let out again over the shoe.)
    const drape = (padded ? 0.009 : open ? 0.005 : style === 'henley' ? -0.004 : 0) * k;
    const leg = denim ? Math.max(clears(y, g), mix((0.050 - 0.005 * close) * k + drape * 0.32, want + drape * 0.6, ease(0, 0.32, low))) + (fold + worn) * k * 0.36 * (1 - ease(0, 0.32, low))
      : want + (street ? 0.0065 * (1 - close) * k * (1 - ease(0.02, 0.10, low)) : 0);
    const q = mix(r, leg, t);
    P[v * 3] = m * (n[0] + (dx / r) * q); P[v * 3 + 1] = y; P[v * 3 + 2] = n[1] + (dz / r) * q;
  }
  if (street) for (let v = 0; v < count; v++) {
    if (!close) { P[v * 3] *= JEANS(P[v * 3 + 1]); P[v * 3 + 2] = mix(P[v * 3 + 2], mid + (P[v * 3 + 2] - mid) * 0.90, ease(knee[1], crotch, P[v * 3 + 1])); }
    // (Under the shirt they are drawn in with it, and well inside it.)
    if (close) { const y = P[v * 3 + 1], by = mix(1, drawnIn(y) * 0.90, close * ease(y0 - 0.030 * k, y0 + 0.03 * k, y)); P[v * 3] *= by; P[v * 3 + 2] = mid + (P[v * 3 + 2] - mid) * by; }
    // (His are a hair inside it too, so that they do not come through it as he sits.)
    else if (denim) P[v * 3 + 2] = mid + (P[v * 3 + 2] - mid) * mix(1, 0.97, ease(y0 - 0.01 * k, y0 + 0.04 * k, P[v * 3 + 1])); }
  smooth(4);
  // (Carried as the gi's were, the lower legs by the shin: the points are the same ones.)
  const cloth = { name: 'track pants', material: 'pants', count, position: P, normal: calm(normalsOf(P, T.map((i) => of[i])), T.map((i) => of[i]), 16), index: T, skinIndex: pants.skinIndex.slice(), skinWeight: pants.skinWeight.slice(), uv: null, shape: undefined, delta: null, eyes: null };
  for (let v = 0; v < count; v++) for (let q = 0; q < 3; q++) cloth.normal[v * 3 + q] = cloth.normal[of[v] * 3 + q];
  out.push(cloth);

  // Seams and folds sample the same jeans thousands of times. Only visit triangles
  // crossing the centimetre of cloth being sewn, in their original order.
  const levels = new Map(), level = (y) => Math.floor(100 * y / k);
  if (street) for (let i = 0; i < T.length; i += 3) {
    const a = level(P[T[i] * 3 + 1]), b = level(P[T[i + 1] * 3 + 1]), c = level(P[T[i + 2] * 3 + 1]);
    for (let j = Math.min(a, b, c); j <= Math.max(a, b, c); j++) {
      if (!levels.has(j)) levels.set(j, []);
      levels.get(j).push(i);
    }
  }
  // The seat of them is a piece apart, over the tops of the two legs, that stays with the hips as they bend.
  const still = (v) => [0, 1, 2, 3].every((q) => !pants.skinWeight[v * 4 + q] || pants.skinIndex[v * 4 + q] === bone('hips')), seat = (i) => still(T[i]) && still(T[i + 1]) && still(T[i + 2]);
  /** Whichever is outermost of the jeans at height `y`, `g` round leg `m` from its outside toward its front: how far from the leg's middle line, and
   * which points of the cloth it is between, with its share of each. With `leg`, of the leg alone, whatever of the seat is over it. */
  function legHit(m, y, g, leg = false) {
    const c = line(Math.min(y, hip[1])), w = [Math.cos(g), Math.sin(g)];
    let best = 0, by = [];
    for (const i of levels.get(level(y)) ?? []) {
      const [A, B, C] = [T[i] * 3, T[i + 1] * 3, T[i + 2] * 3];
      if (P[A] * m < 0.004 * k || y < Math.min(P[A + 1], P[B + 1], P[C + 1]) || y > Math.max(P[A + 1], P[B + 1], P[C + 1]) || (leg && seat(i))) continue;
      // (Where the level at `y` cuts the triangle, and where the way out cuts that.)
      const cut = [];
      for (const [U, V] of [[A, B], [B, C], [C, A]]) {
        const u = P[U + 1], v = P[V + 1];
        if ((u < y) === (v < y)) continue;
        const t = (y - u) / (v - u);
        cut.push([mix(P[U], P[V], t) * m - c[0], mix(P[U + 2], P[V + 2], t) - c[1], U / 3, V / 3, t]);
      }
      if (cut.length < 2) continue;
      const [p, q] = cut, dx = q[0] - p[0], dz = q[1] - p[1], D = w[0] * dz - w[1] * dx;
      if (Math.abs(D) < 1e-12) continue;
      const r = (p[0] * dz - p[1] * dx) / D, s = (p[0] * w[1] - p[1] * w[0]) / D;
      if (r > best && s > -0.01 && s < 1.01) { best = r; by = [[p, 1 - s], [q, s]].flatMap(([[, , a, b, t], n]) => [[a, n * (1 - t)], [b, n * t]]); }
    }
    return [best, by];
  }
  const legAt = (m, y, g) => legHit(m, y, g)[0];
  /** What makes them jeans: the stitching down the outside of each leg and round the hem, and the pockets behind. */
  function stitchJeans() {
    const seams = [], top = y0 + 0.030 * k, on = (m, y, g, lift) => { const c = line(Math.min(y, hip[1])), r = legAt(m, y, g) + lift * k; return [m * (c[0] + Math.cos(g) * r), y, c[1] + Math.sin(g) * r]; };
    const ribbon = (m, n, path, half = 0.0011) => sheet(n, 3, (i, j) => {
      const [y, g] = path(i / (n - 1)), [y2, g2] = path(Math.min(1, i / (n - 1) + 0.01)), [y1_, g1] = path(Math.max(0, i / (n - 1) - 0.01)), R = 0.07 * k;
      const dy = y2 - y1_, dg = (g2 - g1) * R, l = Math.hypot(dy, dg) || 1, o = (j - 1) * half * k;
      return on(m, y - (dg / l) * o, g + ((dy / l) * o) / R, j === 1 ? 0.0021 : 0.0015);
    }, false, (p) => { const c = line(Math.min(p[1], hip[1])); return [p[0] - m * c[0], 0, p[2] - c[1]]; });
    const mine = (m) => [[cloth, (v) => cloth.position[v * 3] * m > 0]];
    for (const m of [1, -1]) {
      for (const g of [-0.20, -0.27]) seams.push([ribbon(m, 60, (t) => [mix(hemAt(g) + (denim ? 0.010 : 0.004) * k, top, t), g]), mine(m)]);
      seams.push([ribbon(m, 41, (t) => [hemAt(t * TAU) + 0.013 * k, t * TAU]), mine(m)]);
      // A pocket on the seat, a patch with a point to it.
      const [lo, hi, a, b] = [hip[1] - (traced ? 0.094 : 0.115) * k, denim ? Math.min(hip[1] + 0.02 * k, top) : hip[1] + 0.02 * k, -1.18, mix(-2.08, -1.90, close)];
      const edge = [[hi, a], [lo + 0.03 * k, a - 0.02], [lo, (a + b) / 2], [lo + 0.03 * k, b + 0.02], [hi, b]];
      for (const inset of [0, 0.06]) seams.push([ribbon(m, 49, (t) => { const e = t * 4, n = Math.min(3, Math.floor(e)), [p, q] = [edge[n], edge[n + 1]], y = mix(p[0], q[0], e - n), g = mix(p[1], q[1], e - n); return [y + inset * 0.055 * k, g + ((a + b) / 2 - g) * inset * 1.6]; }), mine(m)]);
    }
    add('jean seams', 'selvedge', seams);
  }

  /** The folds in plain clothes, each a line drawn from where the cloth is caught to nothing: out of the armpits and at the waist, and where the jeans bend and stack. */
  function drawFolds() {
    const turn = (g) => Math.atan2(Math.sin(g), Math.cos(g)), shirtBy = cloths, folds = [], N = 15;
    const leg = (m) => (y, g, lift) => { const c = line(Math.min(y, hip[1])), r = legAt(m, y, g) + lift; return [m * (c[0] + Math.cos(g) * r), y, c[1] + Math.sin(g) * r]; };
    /** From `a` to `b` ([height, angle]), sagging by `bow` on the way, `half` as wide as it is at its widest. `R`: how far out the cloth is there. */
    const fold = (on, R, a, b, bow, half, middle, by) => {
      const path = (t) => [mix(a[0], b[0], t) - bow * k * Math.sin(Math.PI * t), mix(a[1], b[1], t)];
      const l = Math.hypot(b[0] - a[0], (b[1] - a[1]) * R) || 1, [ny, ng] = [((b[1] - a[1]) * R) / l, -(b[0] - a[0]) / l / R];
      folds.push([sheet(N, 3, (i, j) => { const t = i / (N - 1), [y, g] = path(t), w = (j - 1) * half * k * Math.max(0.04, (1 - t) ** 0.7 * ease(-0.05, 0.16, t)); return on(y + ny * w, g + ng * w, (j === 1 ? 0.0017 : 0.0011) * k); }, false, middle), by]);
    };
    const shirt = (y, a, lift) => round(y, turn(a), lift), low = y0;
    for (const [m, pairs] of [
      [1, [[-0.012, 1.18, -0.066, 0.72, 0.004, 1.25], [-0.030, 1.30, -0.092, 1.02, 0.003, 0.9], [-0.012, 1.98, -0.070, 2.42, 0.004, 1.2]]],
      [-1, [[-0.010, 1.20, -0.052, 0.82, 0.004, 1.15], [-0.034, 1.32, -0.110, 0.96, 0.004, 1.0], [-0.014, 1.95, -0.060, 2.30, 0.004, 1.1], [-0.040, 1.86, -0.095, 2.10, 0.002, 0.8]]],
    ]) for (const [h0, a0, h1, a1, bow, half] of pairs) fold(shirt, 0.13 * k, [over + h0 * k, m * a0], [over + h1 * k, m * a1], bow, half * 1e-3, awayTrunk, shirtBy);
    for (const [h0, a0, h1, a1, bow, half] of [[0.205, 1.42, 0.178, 0.74, 0.006, 1.1], [0.150, 1.50, 0.138, 1.02, 0.005, 0.9], [0.182, -1.40, 0.142, -0.66, 0.007, 1.15], [0.232, -1.48, 0.222, -1.05, 0.004, 0.8],
      [0.190, 1.80, 0.160, 2.50, 0.006, 1.1], [0.165, -1.78, 0.148, -2.36, 0.005, 1.0], [0.008, 0.52, 0.066, 0.44, 0, 0.8], [0.008, -0.92, 0.050, -0.80, 0, 0.8], [0.008, 2.70, 0.060, 2.62, 0, 0.8]]) fold(shirt, 0.13 * k, [low + h0 * k, a0], [low + h1 * k, a1], bow, half * 1e-3, awayTrunk, shirtBy);
    for (const m of [1, -1]) {
      const by = [[cloth, (v) => cloth.position[v * 3] * m > 0]], away = (p) => { const c = line(Math.min(p[1], hip[1])); return [p[0] - m * c[0], 0, p[2] - c[1]]; }, o = m > 0 ? 0 : 0.012;
      for (const [y, g0, dy, g1, bow, half] of [[crotch + 0.012 * k, traced ? 2.24 : 2.72, 0.030, 1.72, -0.004, 1.2], [crotch - 0.022 * k, traced ? 2.36 : 2.86, 0.012, traced ? 1.98 : 2.10, -0.003, 0.9], [knee[1] + (0.020 + o) * k, 0.30, -0.016, 1.20, 0.004, 1.1], [knee[1] - (0.030 + o) * k, 2.90, -0.014, 1.95, 0.004, 1.1],
        [knee[1] + (0.004 - o) * k, -0.75, -0.010, -1.75, 0.004, 1.2], [knee[1] - 0.034 * k, -2.55, 0.010, -1.70, 0.003, 1.0], [hemAt(0.20) + (0.056 + o) * k, 0.20, -0.012, 1.45, 0.004, 1.2], [hemAt(2.95) + (0.092 - o) * k, 2.95, -0.016, 1.85, 0.004, 1.1], [hemAt(0.45) + 0.118 * k, 0.45, -0.006, 1.15, 0.003, 0.8],
        [hemAt(-0.55) + (0.064 + o) * k, -0.55, -0.014, -1.65, 0.004, 1.2], [hemAt(-2.70) + 0.098 * k, -2.70, -0.010, -1.85, 0.003, 0.9]]) fold(leg(m), 0.06 * k, [y, g0], [y + dy * k, g1], bow, half * 1e-3, away, by);
    }
    add('cloth folds', 'ink', folds);
  }

  /** A band's belt, and what each kind of its clothes has besides. */
  function dressStage() {
    const waist = y0 + 0.016 * k, ring = (a) => trunkR(waist, a) + 0.004 * k, ON = [[-0.017, -0.008], [-0.017, 0.002], [-0.012, 0.005], [0.012, 0.005], [0.017, 0.002], [0.017, -0.008]];
    const at0 = (up, a, lift) => { const q = ring(a) + lift; return [Math.sin(a) * q, waist + up, mid + Math.cos(a) * q]; }, hips = [...cloths, [pants, (v) => pants.position[v * 3 + 1] > hip[1]]];
    add('stage belt', 'belt', [[sheet(ON.length, COLS, (i, j) => at0(ON[i][0] * k, (j / COLS) * TAU, ON[i][1] * k), true, awayTrunk), hips]]);
    /** A small dome (or, `points` 4, a pyramid) on what `on(up, a, lift)` lays it on. */
    const stud = (on, up, a, size, high, points = 8) => sheet(3, points, (i, j) => { const g = (j / points) * TAU, t = [1, 0.62, 0][i], [x] = [Math.cos(g) * size * t], y = Math.sin(g) * size * t; return on(up + y, a + x / (0.13 * k), high * [0, 0.75, 1][i]); }, true, awayTrunk);
    const metal = [];
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; if (Math.cos(a) < 0.96) metal.push([stud((u, b, l) => at0(u, b, 0.0055 * k + l), 0, a, 0.0062 * k, 0.005 * k, 4), hips]); }
    // The buckle: a frame, and its tongue.
    const FRAME = [[0.024, 0.021], [0.024, 0.021], [0.017, 0.0145], [0.017, 0.0145]], HIGH = [0.004, 0.010, 0.010, 0.004];
    metal.push([sheet(4, 24, (i, j) => { const g = (j / 24) * TAU, box = 1 / Math.max(Math.abs(Math.cos(g)), Math.abs(Math.sin(g))) ** 0.8; return at0(Math.sin(g) * box * FRAME[i][1] * k, (Math.cos(g) * box * FRAME[i][0]) / 0.13, HIGH[i] * k); }, true, awayTrunk), hips]);
    metal.push([sheet(4, 3, (i, j) => at0((j - 1) * 0.003 * k, (i / 3 - 0.5) * 0.30, (0.009 + (j === 1 ? 0.002 : 0)) * k), false, awayTrunk), hips]);

    // What is printed on the shirt: a bolt through a ring, or a star.
    const chest = over - 0.045 * k, on = (x, y, lift) => { const a = x / 0.115; return round(chest + y * k, a, lift * k); };
    const flat = (rows, cols, fn, closed) => [sheet(rows, cols, fn, closed, () => [0, 0, 1]), cloths];
    if (stage === 'skirt') add('stage print', 'emblem', [flat(5, 40, (i, j) => { const e = j / 4, n = Math.floor(e), tip = (m) => { const g = (m / 10) * TAU, q = m % 2 ? 0.023 : 0.058; return [Math.sin(g) * q, Math.cos(g) * q]; }, a = tip(n), b = tip(n + 1); return on(mix(a[0], b[0], e - n) * (i / 4), mix(a[1], b[1], e - n) * (i / 4), 0.0022); }, true)]);
    else {
      add('stage print', 'ivory', [flat(2, 48, (i, j) => { const g = (j / 48) * TAU, r0 = [0.058, 0.049][i]; return on(Math.sin(g) * r0, Math.cos(g) * r0, 0.0020); }, true)]);
      // (The bolt: down from its top edge to its point, left edge and right.)
      const L = [[0.004, 0.074], [-0.011, 0.034], [-0.026, -0.004], [-0.004, -0.001], [-0.011, -0.036], [-0.020, -0.076]], Q = [[0.030, 0.074], [0.017, 0.044], [0.006, 0.016], [0.027, 0.013], [0.005, -0.030], [-0.020, -0.076]];
      add('stage bolt', 'emblem', [flat(26, 5, (i, j) => { const e = (i / 25) * (L.length - 1), n = Math.min(L.length - 2, Math.floor(e)), f = e - n, t = j / 4, side = (P2) => [mix(P2[n][0], P2[n + 1][0], f), mix(P2[n][1], P2[n + 1][1], f)], [a, b] = [side(L), side(Q)]; return on(mix(a[0], b[0], t), mix(a[1], b[1], t), 0.0034); }, false)]);
    }

    if (stage === 'tee') {
      // The jeans turned up.
      const rolls = [1, -1].map((m) => { const c = line(ends + 0.03 * k), R0 = [[0.0, 0.004], [-0.004, 0.009], [0.004, 0.0125], [0.030, 0.0125], [0.036, 0.009], [0.034, 0.001]]; return [sheet(R0.length, 26, (i, j) => { const g = (j / 26) * TAU, q = (slim + 0.004 + R0[i][1]) * k * (1 + 0.10 * Math.sin(g) ** 2); return [m * (c[0] + Math.cos(g) * q), ends + R0[i][0] * k, c[1] + Math.sin(g) * q]; }, true, (p) => [p[0] - m * c[0], 0, p[2] - c[1]]), [[cloth, (v) => cloth.position[v * 3] * m > 0]]]; });
      add('stage rolls', 'ivory', rolls);
    }
    if (stage === 'skirt') {
      const PLEATS = 22, n = PLEATS * 4, low = hip[1] - 0.155 * k, top = waist - 0.019 * k, SR = 12, far = mix(thigh, 0.09 * k, 0.3) + hip[0];
      // (Clear of the legs under it, all the way round and down.)
      const legs = easeRadii(measureRound([[{ position: P, count }]], SR, 44, (p) => (p[1] > low - 0.02 * k ? [((top - p[1]) / (top - low)) * (SR - 2), Math.atan2(p[0], p[2] - mid), Math.hypot(p[0], p[2] - mid)] : null)), SR, 44, 3);
      const under = (i, a) => { let q = 0; const j = (((a / TAU) * 44) % 44 + 44) % 44; for (let row = 0; row <= Math.min(SR - 1, i + 1); row++) for (const c of [Math.floor(j), Math.ceil(j)]) q = Math.max(q, legs[row * 44 + (c % 44)]); return q; };
      const skirt = sheet(SR, n, (i, j) => {
        const t = Math.min(1, i / (SR - 2)), a = (j / n) * TAU, y = mix(top, low, t) + (i === SR - 1 ? 0.003 * k : 0), pleat = [0, 1, 0.55, 0.12][j % 4] * mix(0.004, 0.022, t) * k;
        const wide = Math.hypot(Math.sin(a) * (far + 0.050 * k), Math.cos(a) * (thigh + 0.062 * k)), q = Math.max(mix(ring(a) + 0.002 * k, wide, ease(0, 0.75, t) * 0.65 + 0.35 * t), under(Math.min(i, SR - 2), a) + 0.009 * k) + pleat - (i === SR - 1 ? 0.004 * k : 0);
        return [Math.sin(a) * q, y, mid + Math.cos(a) * q];
      }, true, awayTrunk);
      add('stage skirt', 'gi', [[skirt, hips]]);
      // (It hangs from the hips, and gives a little with the legs.)
      const s0 = out[out.length - 1], hipBone = bone('hips'), by = carriedBy([[pants]], s0.position);
      for (let v = 0; v < s0.count; v++) { const t = clamp((top - s0.position[v * 3 + 1]) / (top - low), 0, 1) * 0.45; for (let q = 0; q < 3; q++) { s0.skinIndex[v * 4 + q] = by.skinIndex[v * 4 + q]; s0.skinWeight[v * 4 + q] = by.skinWeight[v * 4 + q] * t; } const left = 1 - s0.skinWeight[v * 4] - s0.skinWeight[v * 4 + 1] - s0.skinWeight[v * 4 + 2]; s0.skinIndex[v * 4 + 3] = hipBone; s0.skinWeight[v * 4 + 3] = left; }
      const trim = sheet(2, n, (i, j) => { const o = ((i ? SR - 3 : SR - 4) * n + j) * 3, p = [...skirt.position.slice(o, o + 3)], l = Math.hypot(p[0], p[2] - mid); return [p[0] * (1 + 0.0016 * k / l), p[1], mid + (p[2] - mid) * (1 + 0.0016 * k / l)]; }, true, awayTrunk);
      add('stage trim', 'emblem', [[trim, hips]]);
      const t0 = out[out.length - 1];
      for (let v = 0; v < t0.count; v++) { const o = ((v < n ? SR - 4 : SR - 3) * n + (v % n)) * 4; for (let q = 0; q < 4; q++) { t0.skinIndex[v * 4 + q] = s0.skinIndex[o + q]; t0.skinWeight[v * 4 + q] = s0.skinWeight[o + q]; } }
    }
    if (stage === 'biker') {
      // The jacket: a shell of the shirt, open down the front, short in the body, its wide lapels lying back on it.
      const V = 36, W = 61, v0 = y0 + 0.030 * k, v1 = y1 - 0.010 * k, gap = (y) => 0.42 + 0.10 * ease(over, v0, y) + 0.12 * ease(over - 0.02 * k, y1, y), LIFT = 0.0105;
      const shell = (i, j) => { const y = mix(v0, v1, clamp((i - 1) / (V - 3), 0, 1)), g = gap(y), edge = i === 0 || i === V - 1 || j === 0 || j === W - 1, a = mix(g, TAU - g, clamp((j - 1) / (W - 3), 0, 1)); return round(y, a, (edge ? 0.002 : LIFT + 0.003 * bump((y - v0) / (0.10 * k))) * k); };
      add('stage jacket', 'gi', [[sheet(V, W, shell, false, awayTrunk), trunk]], true);
      const lapels = [], zips = [];
      for (const m of [1, -1]) {
        // (Down the edge from the neck to its point: how far back it lies, notched where it meets the collar.)
        const LW = 24, wide = (t) => (t < 0.24 ? mix(0.30, 0.40, t / 0.24) : t < 0.27 ? mix(0.40, 0.27, (t - 0.24) / 0.03) : t < 0.36 ? mix(0.27, 0.62, (t - 0.27) / 0.09) : mix(0.62, 0.02, ((t - 0.36) / 0.64) ** 1.15));
        lapels.push([sheet(LW, 7, (i, j) => { const t = i / (LW - 1), y = mix(y1 - 0.012 * k, over - 0.155 * k, t), g = gap(y) - 0.02, u = j / 6, edge = j === 0 || j === 6; return round(y - 0.012 * k * u * (t < 0.27 ? 1 : 0), m * (g + wide(t) * u), (LIFT + (edge ? 0.0015 : 0.0075 - 0.002 * u)) * k); }, false, awayTrunk), trunk]);
        zips.push([sheet(40, 3, (i, j) => { const y = mix(v0, over - 0.150 * k, i / 39); return round(y, m * (gap(y) + (j - 1) * 0.026), (LIFT + 0.0005 + (j === 1 ? 0.002 : 0)) * k); }, false, awayTrunk), trunk]);
        // A slanted pocket's zip, and three studs on each point of the lapel.
        zips.push([sheet(12, 3, (i, j) => { const t = i / 11; return round(y0 + mix(0.075, 0.125, t) * k + (j - 1) * 0.0032 * k, m * mix(0.78, 1.10, t), (LIFT + 0.0022 + (j === 1 ? 0.0018 : 0)) * k); }, false, awayTrunk), trunk]);
        for (const [y, a] of [[-0.012, 0.80], [-0.026, 0.78], [-0.020, 0.92]]) zips.push([stud((u, b, l) => round(u, b, (LIFT + 0.0062) * k + l), over + y * k, m * a, 0.0042 * k, 0.004 * k), trunk]);
      }
      // The collar, turned down round the back of the neck.
      const back = sheet(5, 34, (i, j) => { const g = gap(y1) + 0.10, a = mix(g, TAU - g, j / 33), t = i / 4, y = y1 + (0.008 - 0.036 * t * t) * k, p = round(Math.min(y, y1 - 0.001 * k), a, (LIFT + 0.006 + 0.006 * Math.sin(Math.PI * t)) * k); return [p[0], Math.max(p[1], y), p[2]]; }, false, awayTrunk);
      add('stage lapels', 'gi', [...lapels, [back, trunk]]);
      metal.push(...zips);
    }
    add('stage metal', 'gold', metal);
  }

  /** Bends the hem, and what is on it, as the shoe under it does, so neither comes through the other. */
  function bendHems() {
    for (const p of out) {
      if (!['track pants', 'cloth folds'].includes(p.name)) continue;
      for (let v = 0; v < p.count; v++) {
        const [x, y, z] = p.position.subarray(v * 3, v * 3 + 3), q = sole.at(y, z), S = x > 0 ? 'L' : 'R';
        if (q[0] >= 139) continue;
        p.skinIndex.set([bone('foot' + S), bone('toes' + S), bone('shin' + S), 0], v * 4);
        p.skinWeight.set([...ankleBend(...q), 0], v * 4);
      }
    }
  }

  /** Has the seat bend with the tops of the legs beside it, each side with its own and the middle with both, and not stay behind with the hips: it slid
   * over them, and over half of each pocket. */
  function joinSeat() {
    const mine = [...new Set(T.filter((_, i) => seat(i - (i % 3))))], at = Float32Array.from(mine.flatMap((v) => [...P.subarray(v * 3, v * 3 + 3)]));
    // (Each leg by the bone in it: at the crotch one comes a little over into the other.)
    const [left, right] = ['thighL', 'thighR'].map((leg) => carriedBy([[cloth, (v) => [0, 1, 2, 3].some((q) => cloth.skinWeight[v * 4 + q] && cloth.skinIndex[v * 4 + q] === bone(leg))]], at));
    mine.forEach((v, n) => {
      const share = ease(-0.04 * k, 0.04 * k, at[n * 3]), sum = new Map();
      for (const [by, part] of [[left, share], [right, 1 - share]]) for (let q = n * 4; q < n * 4 + 4; q++) sum.set(by.skinIndex[q], (sum.get(by.skinIndex[q]) ?? 0) + part * by.skinWeight[q]);
      heaviest(sum, cloth.skinIndex, cloth.skinWeight, v);
    });
  }

  /** Has the stitching carried just as the spot of the leg under each point of it is, so that it stays on it however it bends: a pocket goes with its
   * leg in one piece, and none of it is left behind on the seat. */
  function sewDown({ position, count: n, skinIndex, skinWeight }) {
    for (let v = 0; v < n; v++) {
      const [x, y, z] = position.subarray(v * 3, v * 3 + 3), m = x < 0 ? -1 : 1, c = line(Math.min(y, hip[1])), sum = new Map();
      for (const [u, share] of legHit(m, y, Math.atan2(z - c[1], x * m - c[0]), true)[1]) for (let q = u * 4; q < u * 4 + 4; q++) sum.set(cloth.skinIndex[q], (sum.get(cloth.skinIndex[q]) ?? 0) + share * cloth.skinWeight[q]);
      if (sum.size) heaviest(sum, skinIndex, skinWeight, v);
    }
  }

  if (street) {
    add('track bands', padded ? 'belt' : shirt, bands);
    if (long && !layered) streetDetails(style, { add, k, y0, over, round, laid, neckline, lying, cloths, awayTrunk });
    stitchJeans();
    drawFolds();
    if (traced) { fitStreetCloth(out, at, bone, k); bendHems(); joinSeat(); sewDown(out.find((p) => p.name === 'jean seams')); }
    return out;
  }
  if (stage) {
    add('track bands', stage === 'biker' ? 'midnight' : 'belt', bands);
    dressStage();
    return out;
  }
  if (crew) {
    add('track bands', 'belt', bands);
    // The vest: a shell of the sweatshirt, open down the front, its edges turned in and bound; pockets with flaps on it.
    const V = 34, W = 57, v0 = y0 + 0.050 * k, v1 = y1 - 0.016 * k, gap = (y) => 0.17 + 0.30 * ease(over - 0.06 * k, y1, y);
    const hang = (y, a, lift) => { const p = round(y, a, lift); return p; };
    const vestAt = (i, j) => { const y = mix(v0, v1, clamp((i - 1) / (V - 3), 0, 1)), g = gap(y), edge = i === 0 || i === V - 1 || j === 0 || j === W - 1, a = mix(g, TAU - g, clamp((j - 1) / (W - 3), 0, 1)); return hang(y, a, (edge ? 0.001 : 0.0085) * k); };
    add('vest cloth', 'vest', [[sheet(V, W, vestAt, false, awayTrunk), trunk]], true);
    const line = (n, at) => [sheet(n, 6, (i, j) => { const [y, a] = at(i / (n - 1)), [y2, a2] = at(Math.min(1, i / (n - 1) + 0.01)), p = hang(y, a, 0.0092 * k), q = hang(y2, a2, 0.0092 * k), up = Math.abs(q[1] - p[1]) > Math.hypot(q[0] - p[0], q[2] - p[2]), g = (j / 6) * TAU, n1 = [Math.sin(a), 0, Math.cos(a)], w = up ? [Math.cos(a), 0, -Math.sin(a)] : [0, 1, 0]; return p.map((v, c) => v + (n1[c] * Math.cos(g) * 0.0016 + w[c] * Math.sin(g) * 0.0028) * k); }, true, (p, i) => { const [y, a] = at(i / (n - 1)), c = hang(y, a, 0.0092 * k); return p.map((v, q) => v - c[q]); }), trunk];
    const pocket = (y, a, h, w, flap) => { const n = 9; return [sheet(n, n, (i, j) => { const u = (i / (n - 1)) * 2 - 1, v = (j / (n - 1)) * 2 - 1, up = Math.min(1, 3.2 * (1 - Math.max(Math.abs(u), Math.abs(v)) ** 3)); return hang(y + u * h * k * (flap ? 1 - 0.10 * Math.abs(v) : 1), a + v * w, (0.0088 + (flap ? 0.0085 : 0.0062) * up) * k); }, false, awayTrunk), trunk]; };
    const chestY = over - 0.030 * k, lowY = y0 + 0.108 * k, pockets = [], flaps = [];
    for (const m of [1, -1]) {
      pockets.push(pocket(chestY, m * 0.60, 0.030, 0.24, false), pocket(lowY, m * 0.68, 0.037, 0.36, false));
      flaps.push(pocket(chestY + 0.024 * k, m * 0.60, 0.0125, 0.255, true), pocket(lowY + 0.031 * k, m * 0.68, 0.0135, 0.38, true));
    }
    add('vest pockets', 'vest', [...pockets, ...flaps]);
    add('vest binding', 'lanyard', [line(30, (t) => { const y = mix(v0, v1, t); return [y, gap(y)]; }), line(30, (t) => { const y = mix(v0, v1, t); return [y, -gap(y)]; }), line(60, (t) => [v0, mix(gap(v0), TAU - gap(v0), t)]), line(50, (t) => [v1, mix(gap(v1), TAU - gap(v1), t)])]);
    for (const p of out) if (p.name.startsWith('vest')) p.gear = 'vest';
    // (Where the sweatshirt lies, for what hangs on it.)
    out.cloth = (y, a, lift) => round(Math.min(y, y1), a, lift);
    return out;
  }

  // Its stripes, down the outside of each leg, laid on it.
  const top = hip[1] + 0.02 * k, LEG = 48, legs = [];
  for (const m of [1, -1]) {
    const tris = [];
    for (let i = 0; i < T.length; i += 3) if (P[T[i] * 3] * m > 0.05 * k) tris.push(i);
    const lay = (y, z) => {
      let best = -Infinity;
      for (const i of tris) {
        const [A, B, C] = [T[i] * 3, T[i + 1] * 3, T[i + 2] * 3];
        const lo = Math.min(P[A + 1], P[B + 1], P[C + 1]), hi = Math.max(P[A + 1], P[B + 1], P[C + 1]);
        if (y < lo || y > hi) continue;
        const D = (P[B + 1] - P[C + 1]) * (P[A + 2] - P[C + 2]) + (P[C + 2] - P[B + 2]) * (P[A + 1] - P[C + 1]);
        if (Math.abs(D) < 1e-14) continue;
        const u = ((P[B + 1] - P[C + 1]) * (z - P[C + 2]) + (P[C + 2] - P[B + 2]) * (y - P[C + 1])) / D, w = ((P[C + 1] - P[A + 1]) * (z - P[C + 2]) + (P[A + 2] - P[C + 2]) * (y - P[C + 1])) / D, o = 1 - u - w;
        if (u < -1e-5 || w < -1e-5 || o < -1e-5) continue;
        best = Math.max(best, (u * P[A] + w * P[B] + o * P[C]) * m);
      }
      return best;
    };
    for (const side of [-1, 1]) {
      const strip = sheet(LEG, 3, (i, j) => {
        const y = mix(ends + 0.006 * k, top, i / (LEG - 1)), z = line(Math.min(y, hip[1]))[1] + (side * 0.0105 + (j - 1) * 0.0045) * k;
        // (Clear of the cloth between this row of it and the next, too.)
        const step = (top - ends) / (LEG - 1) / 2, x = Math.max(lay(y, z), lay(y - step, z), lay(Math.min(y + step, top), z));
        return [m * ((Number.isFinite(x) ? x : line(y)[0] + 0.06 * k) + 0.0028 * k), y, z];
      }, false, () => [m, 0, 0]);
      legs.push([strip, [[cloth]]]);
    }
  }
  add('track stripes', 'ivory', [...stripes, ...legs]);
  add('track bands', 'belt', bands);
  add('track zip', 'gold', [[zip, cloths], [pull, cloths]]);

  // The crest, off the gi and onto the jacket, front and back.
  for (const name of ['solar ring emblem', 'solar ring ivory', 'solar rays']) {
    const old = parts[name];
    if (!old) continue;
    const moved = old.position.slice();
    for (let v = 0; v < old.count; v++) moved.set(round(moved[v * 3 + 1], Math.atan2(moved[v * 3], moved[v * 3 + 2] - mid), 0.0016 * k), v * 3);
    out.push({ ...old, position: moved, normal: old.normal.slice() });
  }
  return out;
}

/** Details sewn to the street shirt. The collar and open fronts follow the actual shoulder
 * rings, the pockets follow the chest and the lower hem. All distances are in metres. */
function streetDetails(style, { add, k, y0, over, round, laid, neckline, lying, cloths, awayTrunk }) {
  const sew = (name, material, pieces, soft = false) => add(name, material, pieces.map((s) => [s, cloths]), soft);
  const sides = [-1, 1], on = (y, a, lift) => round(y, a, k * lift);
  const fromHem = (up) => y0 + k * up, fromChest = (down) => over - k * down;
  const strip = (rows, cols, point) => sheet(rows, cols, (i, j) => point(i / (rows - 1), j / (cols - 1) * 2 - 1), false, awayTrunk);
  const button = (y, a, lift) => sheet(4, 14, (i, j) => {
    const g = j / 14 * TAU, r = [0.005, 0.005, 0.004, 0.0001][i];
    return on(y + k * Math.sin(g) * r, a + Math.cos(g) * r / 0.125, lift + [0, 0.002, 0.003, 0.003][i]);
  }, true, awayTrunk);
  if (style === 'henley') {
    sew('henley placket', 'belt', [strip(24, 6, (t, u) => on(fromChest(0.121 - 0.139 * t), u * 0.095, 0.003))]);
    sew('henley buttons', 'gold', [0.101, 0.061, 0.021].map((d) => button(fromChest(d), 0, 0.004)));
    return;
  }

  // Ribbing pulled over the neckline. The hood falls in folds from the collar to the back.
  const collar = (profile) => sheet(profile.length, 64, (i, j) => {
    const a = j / 64 * TAU, [wide, up] = profile[i], back = (1 - Math.cos(a)) / 2;
    const p = lying(a, neckline(a));
    const r = k * wide;
    return [p[0] + r * Math.sin(a), p[1] + k * up * (0.7 + 0.3 * back), p[2] + r * Math.cos(a)];
  }, true, awayTrunk);
  if (style === 'overshirt') {
    // A loose open shirt over the tee, widening into a V above the breast pockets.
    const gap = (t) => 0.24 + 0.08 * (1 - t) + 0.34 * ease(0.60, 1, t);
    const rows = laid.length - 2;
    const shell = sheet(rows, 65, (i, j) => {
      const row = laid[i + 2], edge = gap(i / (rows - 1)), a = mix(edge, TAU - edge, j / 64);
      const col = row.length * a / TAU, low = Math.floor(col), f = col - low;
      const p = row[low].map((v, q) => mix(v, row[(low + 1) % row.length][q], f));
      const lift = (j === 0 || j === 64 ? 0.004 : 0.011) * k;
      p[0] += lift * Math.sin(a);
      p[1] += lift * ease(rows - 12, rows - 1, i) - 0.020 * k * ease(5, 0, i);
      p[2] += lift * Math.cos(a);
      return p;
    }, false, awayTrunk);
    sew('overshirt', 'gi', [shell], true);
    sew('shirt collar', 'belt', [collar([[0.023, 0.002], [0.021, 0.017], [0.009, 0.023], [0.004, 0.012]]),
      ...sides.map((m) => strip(15, 8, (t, u) => on(fromChest(0.048 - 0.089 * t), m * (0.52 + 0.14 * t + u * (0.02 + t * 0.32)), 0.024 - 0.005 * u)))]);
    sew('chest pockets', 'gi', sides.flatMap((m) => [
      strip(14, 14, (t, u) => on(fromChest(0.165 - 0.099 * t - 0.017 * Math.abs(u) * (1 - t)), m * (0.70 + 0.296 * u), 0.016)),
      strip(5, 14, (t, u) => on(fromChest(0.093 - 0.031 * t - 0.008 * Math.abs(u)), m * (0.70 + 0.31 * u), 0.021)),
    ]));
    sew('pocket seams', 'edge', sides.flatMap((m) => [
      strip(4, 14, (t, u) => on(fromChest(0.094 - 0.005 * t - 0.008 * Math.abs(u)), m * (0.70 + 0.31 * u), 0.022)),
      strip(4, 14, (t, u) => on(fromChest(0.166 - 0.003 * t - 0.017 * Math.abs(u)), m * (0.70 + 0.296 * u), 0.018)),
      ...sides.map((s) => strip(12, 3, (t, u) => on(fromChest(0.149 - 0.066 * t), m * (0.70 + s * 0.296 + 0.010 * u), 0.018))),
    ]));
    sew('shirt snaps', 'gold', [...sides.map((m) => button(fromChest(0.080), m * 0.7, 0.023)),
      ...[0.12, 0.21, 0.30, 0.39].map((d) => button(fromChest(d), 0.34, 0.013))]);
    return;
  }
  sew('rib hem', 'belt', [sheet(6, 60, (i, j) => on(fromHem([-0.001, -0.003, 0.002, 0.032, 0.036, 0.039][i]), j / 60 * TAU, [-0.006, 0.001, 0.003, 0.003, 0.002, -0.004][i]), true, awayTrunk)]);
  if (style === 'bomber') {
    sew('flight collar', 'belt', [collar([[0.017, -0.006], [0.016, 0.009], [0.009, 0.031], [0, 0.037], [-0.006, 0.032], [-0.004, 0]])]);
    sew('zip tape', 'belt', [strip(52, 7, (t, u) => on(mix(y0, fromChest(-0.022), t), 0.11 * u, 0.004))]);
    sew('zip teeth', 'gold', [strip(90, 3, (t, u) => on(mix(y0, fromChest(-0.022), t), u * 0.014, 0.0065)),
      strip(9, 5, (t, u) => on(fromChest(0.024 - 0.038 * t), 0.039 * u - 0.045 * (1 - t), 0.009))]);
    sew('welt pockets', 'belt', sides.map((m) => strip(20, 6, (t, u) => on(fromHem(0.086 + 0.115 * t + u * 0.005), m * (0.51 + 0.46 * t - 0.069 * u), 0.0055))));
    return;
  }

  sew('hood', 'gi', [collar([[0.030, -0.008], [0.032, 0.011], [0.026, 0.036], [0.013, 0.046], [-0.001, 0.041], [-0.003, 0]]),
    strip(35, 47, (t, u) => {
      const a = Math.PI + u * (0.21 + 1.04 * Math.sin(t * Math.PI * 0.56));
      const y = fromChest(0.148 - 0.202 * t - 0.036 * u * u);
      return on(y, a, 0.005 + (0.037 + 0.009 * Math.sin(16 * t + u * u * 5)) * (1 - u ** 4) * Math.sin(t * Math.PI));
    })], true);
  const width = (t) => mix(0.93, 0.52, ease(0.20, 1, t));
  sew('muff pocket', 'gi', [strip(23, 30, (t, u) => on(fromHem(0.046 + 0.154 * t), u * width(t), 0.004 + 0.009 * (1 - u ** 4) * Math.sin(t * Math.PI)))]);
  sew('pocket welts', 'belt', sides.map((m) => strip(24, 5, (t, u) => on(fromHem(0.077 + 0.123 * t), m * (width(0.2 + 0.8 * t) - 0.038 + 0.04 * u), 0.0075))));
  const cord = (m, end) => sheet(end ? 5 : 27, 9, (i, j) => {
    const t = end ? 0.90 + i / 40 : i / 26, g = j / 9 * TAU;
    const p = on(fromChest(-0.043 + t * (0.162 + 0.012 * m)), m * (0.27 + 0.045 * Math.sin(4 * t + m)), 0.010 + 0.025 * (1 - ease(0, 0.38, t)));
    const r = (end ? 0.0032 : 0.0025) * k;
    return [p[0] + r * Math.sin(g), p[1], p[2] + r * Math.cos(g)];
  }, true, (p, i, j) => [Math.sin(j / 9 * TAU), 0, Math.cos(j / 9 * TAU)]);
  sew('drawstrings', 'edge', sides.map((m) => cord(m, false)));
  sew('aglets', 'gold', sides.map((m) => cord(m, true)));
}

/** Nearest-vertex weights change abruptly where two legs meet or an arm crosses the waist.
 * Give the cloth and ink the same continuous bend through each joint. The jeans keep their own, and their stitching goes with them (sewDown). */
function fitStreetCloth(parts, at, bone, k) {
  const hip = at('thighL')[1], waist = at('hips')[1], chest = at('chest')[1];
  const hips = bone('hips'), left = bone('thighL'), right = bone('thighR');
  const trunk = [hips, bone('spine'), bone('chest'), 0];
  const elbow = at('foreL')[1], spine = at('spine')[1];
  for (const p of parts) {
    if (p.material === 'skin' || p.name === 'track pants' || p.name === 'jean seams') continue;
    const sleeve = ['track sleeves', 'under sleeves', 'rib cuffs'].includes(p.name);
    const { position: P, skinIndex: I, skinWeight: W } = p;
    for (let v = 0; v < p.count; v++) {
      const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2], i = 4 * v;
      if (sleeve) {
        if (y > elbow + 0.13 * k) continue;
        const side = x > 0 ? 'L' : 'R', fore = ease(0.10, -0.09, (y - elbow) / k);
        I.set([bone('arm' + side), bone('fore' + side), 0, 0], i);
        W.set([1 - fore, fore, 0, 0], i);
      } else if (y >= hip - 0.19 * k && y <= waist) {
        // Let the front rise over the knee. At the back the pocket stays on the seat.
        const front = ease(-0.095, 0.06, z / k);
        const thigh = ease(waist - 0.045 * k * (1 - front), hip - k * (0.15 - 0.095 * front), y);
        const l = ease(-0.045, 0.045, x / k);
        I.set([hips, left, right, 0], i);
        W.set([1 - thigh, l * thigh, (1 - l) * thigh, 0], i);
      } else if (y > waist && y < chest + 0.05 * k) {
        const base = 1 - ease(waist, spine, y), top = ease(spine, chest, y);
        I.set(trunk, i);
        W.set([base, 1 - base - top, top, 0], i);
      }
    }
  }
}
