/**
 * The track suit: the shonen figures' other uniform (shonen.js's `setLook({ uniform: 'tracksuit' })`). A zipped jacket
 * with a standing collar, knitted hem and cuffs, two stripes down each sleeve and leg, the crest on its chest and back,
 * and long straight trousers over the shoes.
 *
 * It is cut from each figure's own measurements, not modeled for one: the jacket and its sleeves are lofted round what
 * they go over (its rings as far out as the widest thing there, eased), and the trousers are the gi's let down to the
 * ankle and pressed. Each point is carried by the bones as the nearest of the cloth or skin under it is. Meters, at rest.
 */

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
    const four = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), all = four.reduce((a, [, w]) => a + w, 0);
    four.forEach(([b, w], k) => { skinIndex[v * 4 + k] = b; skinWeight[v * 4 + k] = w / all; });
  }
  return { skinIndex, skinWeight };
}

/**
 * The track suit's parts, as rest data (decodePart's), for a figure whose own are `parts` (decoded, by name) and whose
 * joints are at `at(bone)` (`bone(name)` its index). With `crew` it is the angler's instead: the jacket a sweatshirt, a ribbed
 * round neck where the collar was, no zip, stripes or crest, and a fishing vest to go over it (its parts' `gear`: 'vest').
 * `stage` cuts what a band wears instead: 'tee', a printed T-shirt and slim jeans rolled at the ankle; 'biker', an open leather jacket over
 * a shirt, and jeans; or 'skirt', a shirt and a pleated skirt over leggings. All of them have a studded belt.
 */
export function cutTracksuit(parts, at, bone, { crew = false, stage = null } = {}) {
  const k = at('hips')[1] / 0.925, { body, hands, gi, pants } = parts;
  const armBones = new Set(['L', 'R'].flatMap((S) => ['arm', 'fore', 'hand'].map((n) => bone(n + S)))), headBones = new Set([bone('head')]);
  const share = (data, set) => (v) => { let s = 0; for (let j = 0; j < 4; j++) if (set.has(data.skinIndex[v * 4 + j])) s += data.skinWeight[v * 4 + j]; return s; };
  const armShare = share(body, armBones), headShare = share(body, headBones);
  const out = [];
  // (`pieces`: sheets, each with what carries it: a cuff by the arm, not by the hip it hangs beside.)
  const add = (name, material, pieces, soft = false) => {
    const { position, index } = joined(pieces.map(([s]) => s)), carried = pieces.map(([s, by]) => carriedBy(by, s.position));
    const skinIndex = Uint16Array.from(carried.flatMap((c) => [...c.skinIndex])), skinWeight = Float32Array.from(carried.flatMap((c) => [...c.skinWeight]));
    const count = position.length / 3, own = normalsOf(position, index), normal = soft ? calm(own, index) : own;
    out.push({ name, material, count, position, normal, index: Uint16Array.from(index), skinIndex, skinWeight, uv: null, shape: undefined, delta: null, eyes: null });
  };

  // ———— the jacket: rings from the hem up to the root of the neck, round the trunk
  const COLS = 60, mid = -0.022 * k, y0 = at('hips')[1] + 0.004 * k, y1 = at('neck')[1] + 0.034 * k, ROWS = 44;
  const rowY = (i) => mix(y0, y1, i / (ROWS - 1));
  const trunk = [[gi], [parts.lapel], [parts.undershirt], [pants], [body, (v) => armShare(v) < 0.05 && headShare(v) < 0.4]];
  const polar = ([x, y, z]) => [((y - y0) / (y1 - y0)) * (ROWS - 1), Math.atan2(x, z - mid), Math.hypot(x, z - mid)];
  const wide = easeRadii(measureRound(trunk, ROWS, COLS, polar), ROWS, COLS, 16);
  // (Clear of what is under it, and hanging a little full above the hem, which draws it in.)
  const sideR = (y, a) => {
    const i = clamp(((y - y0) / (y1 - y0)) * (ROWS - 1), 0, ROWS - 1.001), j = (((a / TAU) * COLS) % COLS + COLS) % COLS;
    const i0 = Math.floor(i), j0 = Math.floor(j), g = (r, c) => wide[r * COLS + (c % COLS)];
    const r = mix(mix(g(i0, j0), g(i0, j0 + 1), j - j0), mix(g(i0 + 1, j0), g(i0 + 1, j0 + 1), j - j0), i - i0);
    const up = (y - y0) / k;
    return r + k * (0.007 + 0.010 * ease(0.018, 0.04, up) * (1 - ease(0.06, 0.2, up))
      + 0.0022 * Math.sin(up * 105 + 2.2 * Math.sin(a * 2 + 0.7)) * bump((up - 0.085) / 0.075) * (0.5 + 0.5 * Math.abs(Math.sin(a))));
  };
  // (From the armpits' height up it closes over the shoulders to the neck: steep at first, then along their slope.)
  const over = at('armL')[1] - 0.022 * k, neckZ = mix(at('neck')[2], at('head')[2], 0.3), most = at('armL')[0] + 0.012 * k;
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
  const awayTrunk = (p) => [p[0], 0, p[2] - mid], HEM = 0.034 * k;
  const rows = [];
  for (let i = 0; i < ROWS; i++) if (rowY(i) > y0 + HEM + 0.004 * k && rowY(i) < over) rows.push(rowY(i));
  for (let i = 0; i <= 12; i++) rows.push(over + (y1 - over) * (1 - (1 - i / 12) ** 2.6));
  rows.unshift(y0 + HEM);
  // The hem: a band drawn in, its edge turned under.
  const hem = [[0.002, -0.014], [0, -0.003], [0.006, 0.001], [0.017, 0.0015], [0.028, 0.0008], [0.034, -0.002], [0.036, -0.012]];
  const banded = (y, a) => trunkR(y0 + 0.004 * k, a) * 0.5 + trunkR(y, a) * 0.5;
  // (The jacket's own lower edge goes on down inside the band, so nothing under it shows between the two as he bends.)
  const tuck = [0.012, 0.024].map((v) => y0 + v * k);
  const shirt = stage && stage !== 'tee' ? 'midnight' : 'gi';
  add('track jacket', shirt, [[sheet(rows.length + 2, COLS, (i, j) => {
    const a = (j / COLS) * TAU;
    if (i > 1) return round(rows[i - 2], a);
    const r = banded(tuck[i], a) - 0.004 * k;
    return [Math.sin(a) * r, tuck[i], mid + Math.cos(a) * r];
  }, true, awayTrunk), trunk]], true);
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
  if (stage) bands.length = 0;
  bands.push([crew || stage ? rib() : collar, cloths]);

  // The zip, up the front, and its pull.
  const zipRows = 40, zip = sheet(zipRows, 3, (i, j) => { const y = mix(y0 + 0.002 * k, y1 - 0.004 * k, i / (zipRows - 1)); return round(y, (j - 1) * 0.026, 0.0012 * k + (j === 1 ? 0.0012 * k : 0)); }, false, () => [0, 0, 1]);
  const pullY = y1 - 0.03 * k, pull = sheet(4, 3, (i, j) => round(pullY - i * 0.007 * k, (j - 1) * 0.045, (0.004 + (j === 1 ? 0.0015 : 0)) * k), false, () => [0, 0, 1]);

  // ———— the sleeves: rings down each arm, square to it, from inside the jacket's shoulder to the wrist
  const SC = 30, stripes = [], sleeves = [], SLEEVE = 46;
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
      const cap = Math.sqrt(Math.max(0, 1 - clamp((0.040 * k - s) / (0.078 * k), 0, 1) ** 2));
      const fold = 0.0026 * Math.sin(near * 190 + 1.4 * Math.sin(g + 0.6)) * bump(near / 0.085) + 0.0018 * Math.sin(near * 150 + Math.cos(g) * 2) * bump((near - 0.17) / 0.06);
      const full = Math.max(eased[i * SC + (j % SC)], mix(0.047, 0.034, ease(0, l1 + l2, s)) * k) + (0.0085 + 0.007 * bump((s - end + 0.05 * k) / (0.07 * k)) + fold) * k;
      // (Gathered into the cuff at its end.)
      const last = (SLEEVE - 1 - CUFF), into = ease(last - 1.6, last, i);
      return Math.max(0.0004, mix(full * cap, wrist(j % SC) - 0.0025 * k, into));
    };
    const CUFF = 3, wrist = (j) => { let r = 0; for (let i = SLEEVE - 5; i < SLEEVE; i++) r = Math.max(r, eased[i * SC + j]); return r + 0.008 * k; };
    const place = (i, j, lift = 0) => { const s = mix(head, end, i / (SLEEVE - 1)), o = on(s), [u, w] = square(s), g = (j / SC) * TAU, r = radius(i, j) + lift; return o.map((v, q) => v + (u[q] * Math.cos(g) + w[q] * Math.sin(g)) * r); };
    const away = (p) => sub(p, on(upto(p)));
    if (stage && stage !== 'biker') {
      // A short sleeve: half way to the elbow, wide of the arm there, its edge turned under.
      const last = Math.round(rowOf(l1 * (stage === 'skirt' ? 0.42 : 0.6)));
      sleeves.push([sheet(last + 2, SC, (i, j) => place(Math.min(i, last), j, i > last ? -0.012 * k : 0.007 * k * ease(last * 0.45, last, i)), true, away), under]);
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
  const hip = at('thighL'), knee = at('shinL'), ankle = at('footL'), ends = ankle[1] - 0.012 * k, crotch = hip[1] - 0.10 * k;
  const slim = stage ? (stage === 'skirt' ? 0.048 : 0.055) : 0.062, tight = stage ? 0.93 : 0.98;
  const line = (y) => (y > knee[1] ? [0, 2].map((q) => mix(knee[q], hip[q], (y - knee[1]) / (hip[1] - knee[1]))) : [0, 2].map((q) => mix(ankle[q], knee[q], (y - ankle[1]) / (knee[1] - ankle[1]))));
  // Each leg's middle and mean radius at the thigh, from which it tapers.
  let sum = 0, some = 0;
  for (let v = 0; v < count; v++) { const y = P[v * 3 + 1]; if (Math.abs(y - crotch + 0.06 * k) > 0.015 * k) continue; const c = line(y); sum += Math.hypot(Math.abs(P[v * 3]) - c[0], P[v * 3 + 2] - c[1]); some++; }
  const thigh = sum / some;
  for (let v = 0; v < count; v++) {
    let [x, y, z] = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    if (y > crotch) continue;
    const m = x < 0 ? -1 : 1, c = line(y), dx = x * m - c[0], dz = z - c[1], r = Math.hypot(dx, dz) || 1e-6, below = y < knee[1];
    if (below) y = mix(ends, knee[1], (y - bottom) / (knee[1] - bottom));
    const t = ease(crotch, crotch - 0.12 * k, y), n = line(y), g = Math.atan2(dz, dx), d = (y - knee[1]) / k, low = (y - ends) / k;
    // (Straight, a little deeper than wide; a few soft folds at the knee, and where it breaks on the shoe.)
    const fold = 0.0032 * Math.sin(d * 120 + 1.7 * Math.sin(g + 0.4)) * bump(d / 0.11) + 0.0042 * Math.sin(low * 135 + 1.2 * Math.cos(g)) * bump((low - 0.055) / 0.06);
    const want = (mix(slim * k, thigh * tight, ease(ends - 0.05 * k, crotch, y)) + fold * k) * (1 + 0.10 * Math.sin(g) ** 2 * (1 - ease(ends, crotch, y)));
    const q = mix(r, want, t);
    P[v * 3] = m * (n[0] + (dx / r) * q); P[v * 3 + 1] = y; P[v * 3 + 2] = n[1] + (dz / r) * q;
  }
  smooth(4);
  // (Carried as the gi's were, the lower legs by the shin: the points are the same ones.)
  const cloth = { name: 'track pants', material: 'pants', count, position: P, normal: calm(normalsOf(P, T.map((i) => of[i])), T.map((i) => of[i]), 16), index: T, skinIndex: pants.skinIndex, skinWeight: pants.skinWeight, uv: null, shape: undefined, delta: null, eyes: null };
  for (let v = 0; v < count; v++) for (let q = 0; q < 3; q++) cloth.normal[v * 3 + q] = cloth.normal[of[v] * 3 + q];
  out.push(cloth);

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
