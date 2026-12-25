import { K, clamp, cut, flip, grid, join, lining, sewn, shade, skinOf, smooth, split, swell, weld } from '../athlete/cloth.js';
import { cross, rounded, unit } from '../athlete/body.js';
import { noise } from '../../models/sdf.js';
import { dye, rgb } from './maps.js';
import { skinDual } from '../../models/rig.js';
import { EMBLEMS } from './emblems.js';

/**
 * A hero's mask, and an emblem for the chest in place of the baked crest. Both are cut from the body they are worn on
 * (athlete/cloth.js), so they bend with the face and follow every slider of the character creator.
 */

/** What can be worn, 'none' first. */
export const MASKS = Object.freeze(['none', 'domino', 'wing', 'cowl']);
export const EYES = Object.freeze(['open', 'lit']);
export const EMBLEM_CHOICES = Object.freeze(['crest', ...Object.keys(EMBLEMS)]);

/*
 * Outlines of one side, mirrored: in centimeters from the middle of the face, u round the head from the nose out to the
 * temple, v up from the pupils. They start and end past the middle line, so the two sides meet without a notch.
 */
const OUTLINES = {
  domino: [[-2, 1.5], [0, 1.5], [1.2, 2.2], [3.4, 3.2], [5.6, 3.4], [8.3, 3.1], [9.4, 1.5], [8.1, -0.4], [6.4, -2.0], [4.6, -2.8], [2.8, -2.6], [1.5, -1.6], [0.9, -1.6], [0, -1.3], [-2, -1.3]],
  wing: [[-2, 1.0], [0, 1.0], [0.9, 2.5], [3.0, 3.3], [5.6, 3.7], [8.2, 4.8], [11.2, 6.5], [9.9, 3.5], [8.7, 1.2], [7.4, -0.9], [6.0, -2.9], [4.6, -3.5], [3.2, -2.9], [2.1, -2.0], [1.4, -2.0], [0.7, -2.9], [0, -3.1], [-2, -3.1]],
};
/** What a cowl leaves bare: the nose's tip, the mouth and the chin. */
const OPENING = [[-2, -3.3], [0, -3.3], [1.1, -3.1], [2.4, -2.75], [4.0, -2.9], [5.5, -3.5], [6.3, -4.9], [6.2, -7.0], [5.4, -9.4], [4.6, -12], [4.2, -30], [-2, -30]];
/** The eye's hole, from the pupil: inner corner to outer, the upper edge first. Lower and slyer under a lit lens. */
const HOLES = {
  open: [[-2.0, -0.55], [-1.2, 0.55], [0, 0.98], [1.2, 0.98], [2.35, 0.62], [1.6, -0.45], [0.5, -0.95], [-0.8, -0.95]],
  lit: [[-2.1, -0.75], [-1.0, 0.1], [0.4, 0.62], [1.7, 1.05], [2.75, 1.35], [2.0, -0.15], [0.8, -0.85], [-0.8, -1.0]],
};
/** Every face of `p` in four, the new points hung between the old and rounded out by their normals. */
export function refine(p) {
  const out = { pos: p.pos.slice(), nor: p.nor.slice(), src: p.src.slice(), share: p.share.slice(), idx: [] }, n = p.pos.length / 3, at = new Map();
  const middle = (i, j) => {
    const key = Math.min(i, j) * n + Math.max(i, j);
    if (at.has(key)) return at.get(key);
    const m = out.pos.length / 3, mid = [0, 0, 0], off = [0, 0];
    at.set(key, m);
    for (let a = 0; a < 3; a++) {
      mid[a] = (p.pos[3 * i + a] + p.pos[3 * j + a]) / 2;
      off[0] += (p.pos[3 * i + a] - mid[a]) * p.nor[3 * i + a];
      off[1] += (p.pos[3 * j + a] - mid[a]) * p.nor[3 * j + a];
    }
    const nor = [0, 1, 2].map((a) => p.nor[3 * i + a] + p.nor[3 * j + a]), l = Math.hypot(...nor) || 1;
    // Half way to where the faces at either end would put it (Phong tessellation).
    for (let a = 0; a < 3; a++) out.pos.push(mid[a] + 0.375 * (off[0] * p.nor[3 * i + a] + off[1] * p.nor[3 * j + a]));
    out.nor.push(...nor.map((v) => v / l));
    const by = new Map();
    for (const v of [i, j]) for (let k = 0; k < K; k++) if (p.share[K * v + k]) by.set(p.src[K * v + k], (by.get(p.src[K * v + k]) ?? 0) + p.share[K * v + k] / 2);
    const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, K), sum = top.reduce((s, [, w]) => s + w, 0);
    for (let k = 0; k < K; k++) { out.src.push(top[k]?.[0] ?? 0); out.share.push((top[k]?.[1] ?? 0) / sum); }
    return m;
  };
  for (let t = 0; t < p.idx.length; t += 3) {
    const [a, b, c] = p.idx.slice(t, t + 3), ab = middle(a, b), bc = middle(b, c), ca = middle(c, a);
    out.idx.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return out;
}

/** `p` evened out `times` over and let out again to lie at least `clear` off what it was cut from: leather over a face, not a second skin. */
function stretched(p, times, clear) {
  const n = p.pos.length / 3, pairs = [], seen = new Set(), count = new Float64Array(n);
  for (let t = 0; t < p.idx.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const i = p.idx[t + e], j = p.idx[t + (e + 1) % 3], key = Math.min(i, j) * n + Math.max(i, j);
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push(i, j);
      count[i]++; count[j]++;
    }
  }
  const even = (values, size, rounds) => {
    let v = Float64Array.from(values);
    for (let r = 0; r < rounds; r++) {
      const sum = new Float64Array(v.length);
      for (let e = 0; e < pairs.length; e += 2) {
        const i = pairs[e] * size, j = pairs[e + 1] * size;
        for (let a = 0; a < size; a++) { sum[i + a] += v[j + a]; sum[j + a] += v[i + a]; }
      }
      v = v.map((x, k) => { const c = count[Math.floor(k / size)]; return c ? (x + sum[k] / c) / 2 : x; });
    }
    return v;
  };
  const pos = even(p.pos, 3, times), nor = even(p.nor, 3, Math.ceil(times / 4));
  const short = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(nor[3 * i], nor[3 * i + 1], nor[3 * i + 2]) || 1;
    let d = 0;
    for (let a = 0; a < 3; a++) { nor[3 * i + a] /= l; d += (p.pos[3 * i + a] - pos[3 * i + a]) * nor[3 * i + a]; }
    short[i] = Math.max(0, d);
  }
  // Let out smoothly, and never by less than it is short.
  const out = even(short, 1, 6);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) pos[3 * i + a] += nor[3 * i + a] * (Math.max(out[i], short[i]) + clear);
  return shade({ ...p, pos: Array.from(pos), nor: Array.from(nor) });
}

/** An outline's distance (more than nothing inside) and how far along it the nearest point is, looked up: [d, s] at (u, v), in its own units. */
function charted(outline) {
  const [lo, hi] = [[-1, -14], [14, 9]], step = 0.05, nx = Math.ceil((hi[0] - lo[0]) / step) + 1, ny = Math.ceil((hi[1] - lo[1]) / step) + 1;
  const D = new Float32Array(nx * ny), S = new Float32Array(nx * ny), run = [0];
  outline.forEach((p, i) => run.push(run[i] + Math.hypot(outline[(i + 1) % outline.length][0] - p[0], outline[(i + 1) % outline.length][1] - p[1])));
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const u = lo[0] + i * step, v = lo[1] + j * step;
      let least = Infinity, at = 0, inside = false;
      for (let a = 0; a < outline.length; a++) {
        const [ax, ay] = outline[a], [bx, by] = outline[(a + 1) % outline.length], ex = bx - ax, ey = by - ay;
        const t = clamp(((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey), 0, 1), dx = u - ax - ex * t, dy = v - ay - ey * t, d = dx * dx + dy * dy;
        if (d < least) { least = d; at = run[a] + (run[a + 1] - run[a]) * t; }
        if (ay > v !== by > v && u < ex * (v - ay) / ey + ax) inside = !inside;
      }
      D[j * nx + i] = inside ? Math.sqrt(least) : -Math.sqrt(least);
      S[j * nx + i] = at;
    }
  }
  const read = (F, u, v, wrap) => {
    const x = clamp((u - lo[0]) / step, 0, nx - 1.001), y = clamp((v - lo[1]) / step, 0, ny - 1.001), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, o = j * nx + i;
    // (Where the way along jumps, the nearest is taken as it is.)
    if (wrap && Math.max(Math.abs(F[o] - F[o + 1]), Math.abs(F[o] - F[o + nx]), Math.abs(F[o] - F[o + nx + 1])) > 0.2) return F[o];
    return (F[o] * (1 - a) + F[o + 1] * a) * (1 - b) + (F[o + nx] * (1 - a) + F[o + nx + 1] * a) * b;
  };
  return { d: (u, v) => read(D, u, v, false), s: (u, v) => read(S, u, v, true) };
}

/** Everything about one mask's cut, as fields over the head at rest, in meters. */
function patternOf(skin, skeleton, { mask, lens }) {
  const at = (name) => skeleton.pivots[skeleton.index.get(name)], eye = at('eyeL'), head = at('head'), size = headSize(skin, eye), axis = eye[2] - 0.075 * size, cm = size / 100;
  const uv = (x, y, z) => [Math.atan2(Math.abs(x), z - axis) * 8.8, (y - eye[1]) / cm];
  const pupil = uv(...eye)[0], cowl = mask === 'cowl';
  const outline = charted(rounded(cowl ? OPENING : OUTLINES[mask], 3)), hole = charted(rounded(HOLES[lens].map(([u, v]) => [u + pupil, v]), 3));
  const edge = (u, v) => (cowl ? -outline.d(u, v) : outline.d(u, v)) * cm;
  const shape = (x, y, z) => { const [u, v] = uv(x, y, z); return !cowl && z < head[2] - 0.02 ? -0.05 : edge(u, v); };
  const inEye = (x, y, z) => { const [u, v] = uv(x, y, z); return z > head[2] ? hole.d(u, v) * cm : -1; };
  /** The stripe over the crown, narrowing to the nape and to a point between the brows. */
  const stripe = (x, y, z) => {
    const round = Math.atan2(y - eye[1], z - axis);
    const back = round < -1.6 ? round + 2 * Math.PI : round, ends = smooth(eye[1] - 0.075 * size, eye[1] - 0.03 * size, y);
    return (cowl ? 0.0125 * size * smooth(0.12, 1.0, back) * (1 - 0.45 * smooth(1.6, 3.3, back)) * ends - 0.001 * (1 - ends) : -0.02) - Math.abs(x);
  };
  return {
    size, eye, axis, cowl, shape, inEye, stripe,
    field: (x, y, z) => Math.min(shape(x, y, z), -inEye(x, y, z)),
    accent: stripe,
    /** How far along whichever edge is nearer. */
    along: (x, y, z) => { const [u, v] = uv(x, y, z); return (edge(u, v) < -inEye(x, y, z) ? outline.s(u, v) : hole.s(u, v)) * cm; },
    /** Its place on the mask's own texture: a strip round the face, and, above it, a cowl's crown as it is seen from over it. */
    flat: (x, y, z, top) => {
      if (!top) { const [u, v] = uv(x, y, z); return [u * cm, v * cm]; }
      const a = [Math.abs(x), y - eye[1] - 0.01 * size, z - axis + 0.01 * size], out = Math.hypot(a[0], a[2]) || 1, r = Math.atan2(out, a[1]) * 0.1 * size;
      return [a[0] / out * r, 0.21 * size + a[2] / out * r];
    },
    crown: cowl ? eye[1] + 0.045 * size : Infinity,
  };
}

/** The ears let down into the side of the head, the way a cowl goes over them, and where they were: [the head, the middle of each]. */
function withoutEars(skin, eye, size) {
  const n = skin.pos.length / 3, P = Float64Array.from(skin.pos), ears = [];
  const near = Array.from({ length: n }, () => []);
  for (let t = 0; t < skin.idx.length; t += 3) for (let e = 0; e < 3; e++) near[skin.idx[t + e]].push(skin.idx[t + (e + 1) % 3]);
  for (const side of [1, -1]) {
    let far = 0;
    const lobe = [];
    for (let i = 0; i < n; i++) if (Math.abs(P[3 * i + 1] - eye[1]) < 0.05 * size) far = Math.max(far, side * P[3 * i]);
    for (let i = 0; i < n; i++) if (side * P[3 * i] > far - 0.02 * size && Math.abs(P[3 * i + 1] - eye[1] + 0.012 * size) < 0.05 * size) lobe.push(i);
    const mid = [1, 2].map((a) => { const v = lobe.map((i) => P[3 * i + a]); return (Math.min(...v) + Math.max(...v)) / 2; });
    const loose = [];
    for (let i = 0; i < n; i++) if (side * P[3 * i] > 0.045 * size && Math.hypot((P[3 * i + 1] - mid[0]) / 1.5, P[3 * i + 2] - mid[1]) < 0.035 * size) loose.push(i);
    // A sheet drawn tight across: every loose point to the middle of its neighbors, over and over.
    for (let k = 0; k < 400; k++) {
      for (const i of loose) for (let a = 0; a < 3; a++) { let sum = 0; for (const j of near[i]) sum += P[3 * j + a]; P[3 * i + a] += 1.6 * (sum / near[i].length - P[3 * i + a]); }
    }
    let best = loose[0], least = Infinity;
    for (const i of loose) { const d = Math.hypot(P[3 * i + 1] - mid[0], P[3 * i + 2] - mid[1]); if (d < least) { least = d; best = i; } }
    ears.push(best);
  }
  return [shade({ ...skin, pos: Array.from(P) }), ears];
}

/** A turned part standing on `o` along `n`: `line` its section, [out from the middle, up], middle first. It goes with what `hang` (a point of `on`) hangs on. */
function turned(o, n, line, on, hang, sides = 48) {
  const u = unit(cross(n, [0, 1, 0])), w = cross(n, u);
  const made = grid(line.length - 1, sides, (p, q) => {
    const [r, h] = line[Math.round(p * (line.length - 1))], t = q * Math.PI * 2;
    return o.map((v, a) => v + n[a] * h + (u[a] * Math.cos(t) + w[a] * Math.sin(t)) * r);
  });
  const right = sewn(made.nor[0] * n[0] + made.nor[1] * n[1] + made.nor[2] * n[2] > 0 ? made : flip(made), sides), count = right.pos.length / 3;
  const src = [], share = [];
  for (let i = 0; i < count; i++) { src.push(...on.src.slice(K * hang, K * hang + K)); share.push(...on.share.slice(K * hang, K * hang + K)); }
  return { ...right, src, share };
}

/** The smooth surface nearest all of `points` ([u, v, height]): height = a + bu + cv + du² + euv + fv². */
function bowl(points) {
  const unitOf = 100, terms = (u, v) => [1, u * unitOf, v * unitOf, (u * unitOf) ** 2, u * v * unitOf * unitOf, (v * unitOf) ** 2];
  const M = Array.from({ length: 6 }, () => new Array(7).fill(0));
  for (const [u, v, h] of points) { const t = terms(u, v); for (let r = 0; r < 6; r++) { for (let c = 0; c < 6; c++) M[r][c] += t[r] * t[c]; M[r][6] += t[r] * h; } }
  for (let r = 0; r < 6; r++) M[r][r] += 1e-6 * points.length;
  for (let c = 0; c < 6; c++) for (let r = 0; r < 6; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 7; k++) M[r][k] -= f * M[c][k]; }
  const by = M.map((row, r) => row[6] / row[r]);
  return (u, v) => terms(u, v).reduce((t, x, k) => t + x * by[k], 0);
}

/**
 * `sheet` drawn taut across the eyes. What is outside the holes stays; the lids, their corners and the sockets behind
 * them, all of which fold, are spread flat between the hole's edge and a small slit at the pupil. The eyeballs go.
 */
function taut(sheet, { size, inEye, eye }, lit) {
  const n = sheet.pos.length / 3, pos = sheet.pos.slice(), next = Array.from({ length: n }, () => new Set()), edges = new Map();
  for (let t = 0; t < sheet.idx.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = sheet.idx[t + e], b = sheet.idx[t + (e + 1) % 3], key = Math.min(a, b) * n + Math.max(a, b);
      next[a].add(b); next[b].add(a);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  const depth = (i) => inEye(...sheet.pos.slice(3 * i, 3 * i + 3)), flood = (from, ok) => {
    const seen = new Set(from);
    for (const i of seen) for (const j of next[i]) if (ok(j)) seen.add(j);
    return seen;
  };
  // Out from the far side of the mask, over all that is not in a hole.
  const far = [];
  for (let i = 0; i < n; i++) if (Math.abs(sheet.pos[3 * i]) < 0.004 * size && sheet.pos[3 * i + 1] > eye[1]) far.push(i);
  const still = flood(far, (i) => depth(i) < (lit ? -0.0045 : -0.0024) * size), whole = flood(far, () => true);
  const slit = new Set();
  for (const [key, count] of edges) if (count === 1) for (const i of [key % n, Math.floor(key / n)]) if (!still.has(i) && whole.has(i)) slit.add(i);
  for (const side of [1, -1]) {
    const loose = [...whole].filter((i) => !still.has(i) && sheet.pos[3 * i] * side > 0), about = [side * eye[0], eye[1]];
    const ring = [...new Set(loose.flatMap((i) => [...next[i]].filter((j) => still.has(j))))];
    if (!ring.length) continue;
    const lie = bowl(ring.map((i) => [pos[3 * i] - about[0], pos[3 * i + 1] - about[1], pos[3 * i + 2]]));
    for (const i of loose) {
      let u = pos[3 * i] - about[0], v = pos[3 * i + 1] - about[1];
      if (slit.has(i)) { const turn = Math.atan2(v * 2.4, u); u = Math.cos(turn) * 0.005 * size; v = Math.sin(turn) * 0.0015 * size; }
      pos[3 * i] = about[0] + u; pos[3 * i + 1] = about[1] + v; pos[3 * i + 2] = lie(u, v);
    }
    const move = loose.filter((i) => !slit.has(i)).map((i) => [3 * i, [...next[i]].map((j) => 3 * j)]);
    for (let r = 0; r < 500; r++) for (const [i, by] of move) for (let a = 0; a < 3; a++) { let t = 0; for (const j of by) t += pos[j + a]; pos[i + a] += 1.5 * (t / by.length - pos[i + a]); }
  }
  const idx = [];
  for (let t = 0; t < sheet.idx.length; t += 3) if (whole.has(sheet.idx[t])) idx.push(...sheet.idx.slice(t, t + 3));
  return shade({ ...sheet, pos, idx });
}

/** The lens in the eye's hole on one side: a clean dome drawn from the hole's own rim, tucked behind it. */
function lensOf(leather, { size, inEye }, side) {
  const rim = [], mid = [0, 0, 0], n = [0, 0, 0];
  for (let i = 0; i < leather.pos.length / 3; i++) {
    const p = leather.pos.slice(3 * i, 3 * i + 3);
    if (p[0] * side <= 0 || Math.abs(inEye(...p)) > 0.00012 * size) continue;
    rim.push(i);
    for (let a = 0; a < 3; a++) { mid[a] += p[a]; n[a] += leather.nor[3 * i + a]; }
  }
  for (let a = 0; a < 3; a++) mid[a] /= rim.length;
  const N = unit(n), U = unit(cross([0, 1, 0], N)), V = cross(N, U), along = (p, axis) => p.reduce((t, v, a) => t + v * axis[a], 0);
  const flat = rim.map((i) => { const p = [0, 1, 2].map((a) => leather.pos[3 * i + a] - mid[a]), u = along(p, U), v = along(p, V); return { i, u, v, h: along(p, N), turn: Math.atan2(v, u) }; }).sort((a, b) => a.turn - b.turn);
  const lie = bowl(flat.map(({ u, v, h }) => [u, v, h]));
  // Round the rim, evened out: how far off it is each way.
  const ROWS = 12, COLS = 96, ring = Array.from({ length: COLS }, (_, c) => {
    const turn = c / COLS * 2 * Math.PI - Math.PI;
    let r = 0, w = 0;
    for (const q of flat) { const d = Math.atan2(Math.sin(q.turn - turn), Math.cos(q.turn - turn)), k = Math.exp(-((d / 0.05) ** 2)) + 1e-9; r += k * Math.hypot(q.u, q.v); w += k; }
    return { turn, r: r / w + 0.0018 * size };
  });
  const made = grid(ROWS, COLS, (p, q) => {
    const { turn, r } = ring[Math.round(q * COLS) % COLS], k = Math.max(p, 1e-3), u = Math.cos(turn) * r * k, v = Math.sin(turn) * r * k;
    const h = lie(u, v) + size * (0.0032 * (1 - k * k) - 0.0013);
    return mid.map((c, a) => c + U[a] * u + V[a] * v + N[a] * h);
  });
  const facing = made.nor.reduce((t, v, i) => t + v * N[i % 3], 0) > 0 ? made : flip(made), out = sewn(facing, COLS), count = out.pos.length / 3;
  for (let i = 0; i < 3 * (COLS + 1); i++) out.nor[i] = N[i % 3];
  // It goes with six points spread round its rim, by how near each is.
  const held = Array.from({ length: K }, (_, k) => flat[Math.floor((k + 0.5) / K * flat.length)]), src = [], share = [];
  for (let i = 0; i < count; i++) {
    const w = held.map(({ i: v }) => 1 / (0.004 * size + Math.hypot(...[0, 1, 2].map((a) => out.pos[3 * i + a] - leather.pos[3 * v + a])))), sum = w.reduce((a, b) => a + b, 0);
    held.forEach(({ i: v }, k) => { const o = K * v, best = [0, 1, 2, 3, 4, 5].reduce((a, b) => (leather.share[o + b] > leather.share[o + a] ? b : a)); src.push(leather.src[o + best]); share.push(w[k] / sum); });
  }
  return { ...out, src, share };
}

const TRIM = 0.0032, SEAM = 0.0021;

/** The mask's pieces: [{ name, piece, color, uv, bake }], and which of the skin's points are well under it (`under`). */
export function maskPieces(skin, skeleton, choice) {
  const pattern = patternOf(skin, skeleton, choice), { size, eye, cowl, field, accent, inEye, shape } = pattern;
  const [head, ears] = cowl ? withoutEars(skin, eye, size) : [skin, []];
  const near = refine(cut(head, (x, y, z) => shape(x, y, z) + 0.012));
  // Thicker along its edges.
  const sheet = shade(swell(stretched(near, cowl ? 40 : 26, 0.0016 * size), (x, y, z) => size * (0.0009 * smooth(-0.004, 0.004, accent(x, y, z)) + 0.0008 * smooth(TRIM * 1.6, TRIM * 0.4, field(x, y, z)))));
  if (cowl) {
    // Down the neck it closes to the skin, and into it where none is drawn, to go inside the collar however the head is turned.
    for (let i = 0; i < near.pos.length / 3; i++) {
      const inner = smooth(0.011, 0.018, field(...near.pos.slice(3 * i, 3 * i + 3))), off = 0.0011 - 0.0026 * inner;
      const t = smooth(eye[1] - 0.072 * size, eye[1] - 0.104 * size, near.pos[3 * i + 1]);
      for (let a = 0; a < 3; a++) sheet.pos[3 * i + a] += t * (near.pos[3 * i + a] + off * size * near.nor[3 * i + a] - sheet.pos[3 * i + a]);
    }
  }
  const leather = cut(taut(sheet, pattern, choice.lens === 'lit'), field), { back, rim } = lining(leather, 0.0024 * size);
  // Two charts, parted across the brow. Either side of the seam is the same line of points.
  const [top, low] = split(leather, (x, y) => y - pattern.crown);
  pattern.lower = low.pos.length / 3;
  const items = [
    { name: 'mask', piece: join(low, top), color: 'Mask', pattern },
    { name: 'mask edge', piece: join(rim, back), color: 'Mask trim' },
  ];
  if (choice.lens === 'lit') items.push({ name: 'mask lenses', piece: join(...[1, -1].map((side) => lensOf(leather, pattern, side))), color: 'Lens' });
  for (const i of ears) {
    // Square to the side of the head all round it, and just far enough out that none of its rim is in the head.
    const mm = 0.001 * size, about = [], mid = head.pos.slice(3 * i, 3 * i + 3);
    for (let v = 0; v < sheet.pos.length / 3; v++) if (Math.hypot(...mid.map((c, a) => c - sheet.pos[3 * v + a])) < 27 * mm) about.push(v);
    const n = unit([0, 1, 2].map((a) => about.reduce((t, v) => t + sheet.nor[3 * v + a], 0)));
    const out = Math.max(...about.map((v) => n.reduce((t, c, a) => t + c * (sheet.pos[3 * v + a] - mid[a]), 0)));
    const o = mid.map((c, a) => c + n[a] * (out - 3.4 * mm));
    const part = (name, color, line) => items.push({ name: `mask earpiece ${name}`, piece: turned(o, n, line.map(([r, h]) => [Math.max(r, 0.01) * mm, h * mm]), head, i), color });
    part('housing', 'Shell', [[0, 5.2], [11.5, 5.2], [12.6, 5.6], [13.4, 6.6], [14.6, 7.6], [16.4, 7.9], [18.4, 7.5], [20.6, 6.2], [22.6, 4.2], [23.8, 1.6], [24.2, -12]]);
    part('ring', 'Mask trim', [[10.2, 5], [10.2, 7.2], [10.8, 7.9], [11.8, 7.9], [12.4, 7.2], [12.4, 5]]);
    part('rim', 'Mask trim', [[23.6, -12], [23.6, 2.4], [24.4, 3.3], [25.6, 3.3], [26.5, 2.4], [26.7, -12]]);
    part('light', 'Lens', [[0, 7.4], [3, 7.2], [6, 6.6], [8.4, 5.7], [9.4, 4.8]]);
  }
  return { items, under: (x, y, z) => (cowl && field(x, y, z) > 0.004) || (choice.lens === 'lit' && inEye(x, y, z) > -0.004) };
}

/**
 * The mask's maps, worked out texel by texel over its own surface: how the leather is grained, stitched, creased and
 * worn, and where it is leather, trim or stripe. Rows go up, as a DataTexture's do; `mask` and `tone` go down, for `dye`.
 */
export function bakeMask(piece, { size, eye, axis, field, accent, along, flat, lower }, texel = 0.00016) {
  const n = piece.pos.length / 3, uv = new Float32Array(2 * n), lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    const p = flat(piece.pos[3 * i], piece.pos[3 * i + 1], piece.pos[3 * i + 2], i >= lower);
    for (let a = 0; a < 2; a++) { uv[2 * i + a] = p[a]; lo[a] = Math.min(lo[a], p[a] - 0.002); hi[a] = Math.max(hi[a], p[a] + 0.002); }
  }
  const width = Math.ceil((hi[0] - lo[0]) / texel), height = Math.ceil((hi[1] - lo[1]) / texel), count = width * height;
  for (let i = 0; i < 2 * n; i++) uv[i] = (uv[i] - lo[i % 2]) / (hi[i % 2] - lo[i % 2]);
  // Where each texel is on the mask, one side of it standing for both.
  const at = new Float32Array(3 * count).fill(NaN);
  for (let t = 0; t < piece.idx.length; t += 3) {
    const v = piece.idx.slice(t, t + 3);
    if (v.reduce((s, i) => s + piece.pos[3 * i], 0) < -1e-6) continue;
    const X = v.map((i) => uv[2 * i] * width - 0.5), Y = v.map((i) => uv[2 * i + 1] * height - 0.5);
    const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(...Y) - 1.5)); y <= Math.min(height - 1, Math.max(...Y) + 1.5); y++) {
      for (let x = Math.max(0, Math.ceil(Math.min(...X) - 1.5)); x <= Math.min(width - 1, Math.max(...X) + 1.5); x++) {
        const b = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y - Y[0])) / area, c = ((X[1] - X[0]) * (y - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / area, a = 1 - b - c;
        const o = 3 * (y * width + x), inside = a >= 0 && b >= 0 && c >= 0;
        // (A texel and a half past each face, so nothing at an edge is read from off it.)
        if (!inside && !(Number.isNaN(at[o]) && Math.min(a, b, c) * Math.sqrt(Math.abs(area)) > -2.5)) continue;
        for (let k = 0; k < 3; k++) at[o + k] = a * piece.pos[3 * v[0] + k] + b * piece.pos[3 * v[1] + k] + c * piece.pos[3 * v[2] + k];
      }
    }
  }
  const H = new Float32Array(count), orm = new Uint8Array(4 * count).fill(255), mask = new Uint8Array(4 * count), tone = new Uint8Array(4 * count);
  const wide = TRIM * size, sew = SEAM * size, mm = 0.001;
  /** How far along the crown, front to back. */
  const over = (y, z) => Math.atan2(y - eye[1], z - axis) * 0.105 * size;
  const dome = (x) => Math.sqrt(Math.max(0, 1 - x * x));
  for (let q = 0; q < count; q++) {
    let x = at[3 * q];
    const y = at[3 * q + 1], z = at[3 * q + 2], o = 4 * ((height - 1 - Math.floor(q / width)) * width + q % width);
    if (Number.isNaN(x)) { mask[o] = 255; tone[o] = 204; orm[4 * q + 1] = 140; orm[4 * q + 2] = 0; continue; }
    x = Math.abs(x);
    const d = field(x, y, z), e = accent(x, y, z), soft = texel * 0.7;
    const trim = smooth(wide + soft, wide - soft, d), panel = smooth(-soft, soft, e) * (1 - trim);
    const coarse = noise(x * 90, y * 90, z * 90), fine = noise(x * 1500, y * 1500, z * 1500), finer = noise(x * 3100 + 9, y * 3100, z * 3100);
    // The leather: pebbled, creased here and there; the stripe, a tighter twill, as on the suit.
    const pebble = 0.055 * Math.abs(fine) + 0.03 * finer, twill = 0.035 * Math.sin((y * 0.8 + x + z) * 2 * Math.PI / 0.0011) * Math.cos((y - x * 0.6 - z * 0.6) * 2 * Math.PI / 0.0019);
    let h = (1 - trim) * ((1 - panel) * pebble + panel * twill) * mm;
    // The stripe stands proud, its edges eased, a groove round it.
    h += 0.75 * mm * dome(1 - clamp(e / (0.9 * mm), 0, 1)) * (e > 0 ? 1 : 0) - 0.4 * mm * Math.exp(-(((e + 0.35 * mm) / (0.3 * mm)) ** 2));
    // The piping: metal, rolled over, let into the leather.
    h += trim * 1.15 * mm * dome(clamp(d / wide * 2 - 1, -1, 1)) - 0.45 * mm * Math.exp(-(((d - wide - 0.3 * mm) / (0.35 * mm)) ** 2));
    // A row of stitches inside the piping, and another either side of the stripe, the leather drawn down along each.
    let thread = 0;
    const row = (off, run) => {
      if (Math.abs(off) > 1.6 * mm) return;
      const step = 2.9 * mm, a = (((run % step) + step) % step - step / 2) / mm, b = off / mm;
      const far = Math.hypot(Math.max(0, Math.abs(a) - 0.72), b);
      h -= 0.22 * mm * Math.exp(-((b / 0.75) ** 2)) + 0.2 * mm * Math.exp(-(((Math.abs(a) - 1.4) / 0.25) ** 2 + (b / 0.3) ** 2));
      const s = smooth(0.42, 0.3, far);
      h += s * (0.36 * dome(clamp(far / 0.42, 0, 1)) + 0.03 * Math.sin((a + b) * 16)) * mm;
      thread = Math.max(thread, s);
    };
    if (e < -1.9 * mm) row(d - wide - sew, along(x, y, z));
    if (e > -0.006 && d > wide + 2 * sew) row(e + 2.4 * mm, over(y, z));
    H[q] = h;
    const groove = Math.exp(-(((d - wide - 0.3 * mm) / (0.7 * mm)) ** 2)) * 0.45 + Math.exp(-(((e + 0.3 * mm) / (0.6 * mm)) ** 2)) * 0.4 * (1 - trim);
    const wear = clamp(0.5 + coarse, 0, 1), scuff = smooth(0.35, 0.75, noise(x * 260, y * 420, z * 260) + 0.25 * fine);
    orm[4 * q] = 255 * clamp(1 - groove, 0, 1);
    orm[4 * q + 1] = 255 * clamp(trim * (0.24 + 0.16 * wear + 0.12 * scuff) + (1 - trim) * (0.5 + 0.1 * wear - 0.08 * scuff + 0.12 * thread + 0.05 * panel), 0, 1);
    orm[4 * q + 2] = 255 * trim;
    mask[o] = 255 * (1 - trim) * (1 - panel);
    mask[o + 1] = 255 * trim;
    mask[o + 2] = 255 * panel;
    const k = trim * (0.86 + 0.14 * wear - 0.12 * scuff) + (1 - trim) * (0.9 + 0.12 * wear + 0.1 * scuff + 0.55 * thread - 0.35 * groove);
    tone[o] = tone[o + 1] = tone[o + 2] = 204 * clamp(k, 0, 1.25);
  }
  const normal = new Uint8Array(4 * count);
  for (let q = 0; q < count; q++) {
    const x = q % width, y = Math.floor(q / width), g = (a, b) => (Number.isNaN(at[3 * a]) || Number.isNaN(at[3 * b]) ? 0 : (H[a] - H[b]) / (2 * texel));
    const dx = g(y * width + Math.min(width - 1, x + 1), y * width + Math.max(0, x - 1)), dy = g(Math.min(height - 1, y + 1) * width + x, Math.max(0, y - 1) * width + x);
    const l = Math.hypot(dx, dy, 1);
    normal.set([127.5 - 127.5 * dx / l, 127.5 - 127.5 * dy / l, 127.5 + 127.5 / l, 255], 4 * q);
  }
  return { uv, width, height, normal, orm, mask, tone };
}

/** How big the head is, by the man's: from the pupils to the crown. */
function headSize(skin, eye) {
  let top = 0;
  for (let i = 1; i < skin.pos.length; i += 3) top = Math.max(top, skin.pos[i]);
  return clamp((top - eye[1]) / 0.11, 0.8, 1.2);
}

/** Inside (more than nothing) or outside an emblem's outlines, in its own units. */
function onEmblem(lines, u, v) {
  let least = Infinity, inside = false;
  for (const line of lines) {
    for (let i = 0, j = line.length - 2; i < line.length; j = i, i += 2) {
      const ax = line[j], ay = line[j + 1], bx = line[i], by = line[i + 1], ex = bx - ax, ey = by - ay;
      const t = clamp(((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey), 0, 1), dx = u - ax - ex * t, dy = v - ay - ey * t;
      least = Math.min(least, dx * dx + dy * dy);
      if (ay > v !== by > v && u < ex * (v - ay) / ey + ax) inside = !inside;
    }
  }
  return inside ? Math.sqrt(least) : -Math.sqrt(least);
}

/** The emblem on the chest: raised, its edge rolled over. `at`: how high its middle is, `radius` (m). */
export function emblemPieces(suit, emblem, at, radius) {
  const lines = EMBLEMS[emblem];
  let near = cut(suit, (x, y, z, i, p) => Math.min(radius * 1.12 - Math.hypot(x, y - at), p.nor[3 * i + 2] * 0.1, z));
  near = stretched(refine(near), 12, 0.0008);
  near = refine(near);
  near = refine(near);
  const field = (x, y) => (Math.hypot(x, y - at) > radius * 1.06 ? -radius * 0.06 : onEmblem(lines, x / radius * 100, (y - at) / radius * 100) * radius / 100);
  // Framed as the baked crest is: a metal edge standing off the suit, and the face let into it.
  const layer = (off, base, high, bevel) => {
    const on = cut(near, (...a) => field(...a) + off);
    const top = shade(swell(on, (...a) => base + high * Math.sqrt(1 - (1 - clamp((field(...a) + off) / bevel, 0, 1)) ** 2)));
    return join(top, lining(top, base + 0.002).rim);
  };
  return [
    { name: 'emblem frame', piece: layer(radius * 0.022, 0.0008, radius * 0.03, radius * 0.02), color: 'Emblem trim' },
    { name: 'emblem', piece: layer(-radius * 0.008, 0.0008, radius * 0.052, radius * 0.024), color: 'Emblem' },
  ];
}

/**
 * What is worn over the baked hero: `parts` are his (hero.js). `show(design)` dresses him; `deform()` moves it with him.
 * The body's points as they were at first are kept, and what is worn is moved by as much as the sliders move them.
 */
export function createTrappings(GFX, { skin, face, suit, crest, skeleton, body }) {
  const bones = skeleton.names.length, still = new Map([skin, suit].map((s) => [s, s.position.slice()]));
  const welded = new Map();
  const cloth = (s) => { if (!welded.has(s)) welded.set(s, weld({ position: still.get(s), normal: s.normal, index: s.index })); return welded.get(s); };
  const made = { mask: [], emblem: [] };
  const materials = {};
  const material = (name) => materials[name] ??= new GFX.MeshPhysicalMaterial({
    name, side: GFX.DoubleSide,
    ...{
      Mask: { roughness: 0.55 },
      Shell: { roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.35 },
      'Mask trim': { roughness: 0.3, metalness: 1 },
      Lens: { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, emissiveIntensity: 1.1 },
      Emblem: { roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.15 },
      'Emblem trim': { roughness: 0.28, metalness: 1 },
    }[name],
  });

  let art = null;
  /** Puts the mask's baked maps on it. (There is nothing to see them in a headless simulation.) */
  function tailor(piece, pattern) {
    art = bakeMask(piece, pattern, pattern.cowl ? 0.0002 : 0.00016);
    const { width, height } = art, m = material('Mask');
    const texture = (data, color) => {
      const map = new GFX.DataTexture(data, width, height);
      if (color) map.colorSpace = GFX.SRGBColorSpace;
      map.generateMipmaps = true;
      map.minFilter = GFX.LinearMipmapLinearFilter;
      map.magFilter = GFX.LinearFilter;
      map.anisotropy = 8;
      map.needsUpdate = true;
      return map;
    };
    for (const key of ['map', 'normalMap', 'ormMap']) m[key]?.dispose();
    Object.assign(m, { map: texture(new Uint8Array(4 * width * height), true), normalMap: texture(art.normal), ormMap: texture(art.orm), roughness: 1, metalness: 1, needsUpdate: true });
    m.color.set('#ffffff');
    art.dyed = null;
    return art.uv;
  }
  const headless = typeof document === 'undefined';

  function sew({ name, piece: p, color, pattern }, source) {
    const n = p.pos.length / 3, index = n > 65535 ? Uint32Array.from(p.idx) : Uint16Array.from(p.idx);
    const rest = { position: Float32Array.from(p.pos), normal: Float32Array.from(p.nor), ...skinOf(p, source, bones) };
    const geometry = new GFX.BufferGeometry();
    const position = new GFX.BufferAttribute(rest.position.slice(), 3), normal = new GFX.BufferAttribute(rest.normal.slice(), 3);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('uv', new GFX.BufferAttribute(pattern && !headless ? tailor(p, pattern) : new Float32Array(2 * n), 2));
    geometry.setIndex(new GFX.BufferAttribute(index, 1));
    geometry.boundingSphere = new GFX.Sphere(new GFX.Vector3(0, 1, 0), 3);
    const mesh = new GFX.Mesh(geometry, material(color));
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.surface = { ...rest, index, posed: position.array, version: 0 };
    body.add(mesh);
    const base = still.get(source);
    return {
      mesh,
      fit() {
        for (let i = 0; i < 3 * n; i++) {
          let d = 0;
          const v = Math.floor(i / 3), c = i % 3;
          for (let a = 0; a < K; a++) { const s = p.share[K * v + a]; if (s) { const q = 3 * p.src[K * v + a] + c; d += s * (source.position[q] - base[q]); } }
          rest.position[i] = p.pos[i] + d;
        }
        mesh.userData.surface.version++;
      },
      deform() {
        skinDual(rest, skeleton, position.array, normal.array);
        position.needsUpdate = normal.needsUpdate = true;
      },
      drop() { body.remove(mesh); geometry.dispose(); },
    };
  }
  /** The skin well under a cowl is not drawn, so none of it (an ear) comes through. */
  function cover(under) {
    const { index } = skin, P = still.get(skin), left = [];
    for (let t = 0; t < index.length; t += 3) if (![0, 1, 2].every((e) => { const v = 3 * index[t + e]; return under(P[v], P[v + 1], P[v + 2]); })) left.push(index[t], index[t + 1], index[t + 2]);
    face.geometry.setIndex(new GFX.BufferAttribute(Uint16Array.from(left), 1));
  }
  const all = () => [...made.mask, ...made.emblem];
  let worn = {}, drawn;
  return {
    show(design, reshaped) {
      const { mask, lens, emblem } = design, stale = [];
      if (mask !== worn.mask || (lens !== worn.lens && mask !== 'none')) {
        for (const p of made.mask) p.drop();
        const { items, under } = mask === 'none' ? { items: [], under: () => false } : maskPieces(cloth(skin), skeleton, { mask, lens });
        made.mask = items.map((item) => sew(item, skin));
        cover(under);
        stale.push(...made.mask);
      }
      if (emblem !== worn.emblem) {
        for (const p of made.emblem) p.drop();
        // Where the baked crest is, a little wider.
        let lo = Infinity, hi = -Infinity;
        for (let i = 1; i < crest.length; i += 3) { lo = Math.min(lo, crest[i]); hi = Math.max(hi, crest[i]); }
        made.emblem = emblem === 'crest' ? [] : emblemPieces(cloth(suit), emblem, (lo + hi) / 2, (hi - lo) * 0.55).map((item) => sew(item, suit));
        stale.push(...made.emblem);
      }
      worn = { mask, lens, emblem };
      for (const p of reshaped ? all() : stale) { p.fit(); p.deform(); }
      for (const [name, m] of Object.entries(materials)) {
        const { Mask: base, 'Mask trim': trim, 'Mask accent': accent, Alloy } = design.colors;
        if (name === 'Mask' && m.map) {
          const wanted = [base, trim, accent].join();
          if (art.dyed !== wanted) {
            dye(art.mask, art.tone, [base, trim, accent].map(rgb), m.map.image.data, art.width);
            m.map.needsUpdate = true;
            art.dyed = wanted;
          }
          continue;
        }
        m.color.set({ Shell: base, 'Emblem trim': Alloy }[name] ?? design.colors[name]);
        if (name === 'Lens') m.emissive.copy(m.color);
      }
      for (const p of made.emblem) p.mesh.visible = design.parts.crest && !drawn?.(design);
      return this;
    },
    /** `test(design)`: whether the suit is off (the wardrobe), and the emblem with it. */
    offWhen(test) { drawn = test; return this; },
    deform() { for (const p of all()) if (p.mesh.visible) p.deform(); },
    surfaces: () => all().filter((p) => p.mesh.visible).map((p) => ({ ...p.mesh.userData.surface })),
    dispose() { for (const p of all()) p.drop(); for (const m of Object.values(materials)) { for (const key of ['map', 'normalMap', 'ormMap']) m[key]?.dispose(); m.dispose(); } },
  };
}
