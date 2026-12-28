import { random } from '../../textures/painters.js';

/**
 * The parts of a picket sign as geometry, in meters: the stick standing on its butt at the origin (+y up), the board across the top of
 * it facing +z. A board is a sheet with a thickness, cut to an outline and bent as card bends: over the stick it is stapled to, and
 * in to the other board where there is one behind.
 */
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Points and triangles put together into one geometry; `quad` and `tri` take corners round to the right of the way they face. */
export class Patchwork {
  position = []; normal = []; uv = []; index = [];
  point(p, n, u = 0, v = 0) { this.position.push(...p); this.normal.push(...n); this.uv.push(u, v); return this.position.length / 3 - 1; }
  /** A triangle that faces the way its corners' normals do, whichever way round they are given. */
  tri(a, b, c) {
    const P = (i) => this.position.slice(i * 3, i * 3 + 3), N = this.normal, g = cross(sub(P(b), P(a)), sub(P(c), P(a)));
    if (Math.hypot(...g) < 1e-14) return;
    const out = [0, 1, 2].reduce((s, k) => s + g[k] * (N[a * 3 + k] + N[b * 3 + k] + N[c * 3 + k]), 0);
    this.index.push(...(out >= 0 ? [a, b, c] : [a, c, b]));
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** A grid of points already put in, `rows` of `cols` from `first`. */
  grid(first, rows, cols) { for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = first + j * cols + i; this.quad(a, a + 1, a + cols + 1, a + cols); } }
  finish(GFX) {
    const g = new GFX.BufferGeometry();
    g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(this.uv), 2));
    g.setIndex(this.index);
    return g;
  }
}

/** The boards a sign is cut from, by shape: how wide and high (22 by 28 inches is a sheet of poster board). */
export const SIGN_SHAPES = Object.freeze({
  landscape: Object.freeze({ width: 0.711, height: 0.559 }),
  portrait: Object.freeze({ width: 0.559, height: 0.711 }),
  square: Object.freeze({ width: 0.6, height: 0.6 }),
  octagon: Object.freeze({ width: 0.64, height: 0.64 }),
  round: Object.freeze({ width: 0.64, height: 0.64 }),
});
/** The largest box in the middle of a board that lettering keeps to, as shares of its width and height. */
export const LETTER_ROOM = Object.freeze({ landscape: [0.9, 0.87], portrait: [0.88, 0.9], square: [0.88, 0.88], octagon: [0.86, 0.6], round: [0.82, 0.56] });

/** Half the board's width at each of its rows, foot to head: [y, half], y from the board's middle. */
function outline(shape, width, height) {
  const w = width / 2, h = height / 2, rows = [];
  if (shape === 'round') { const n = 44; for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * Math.PI * 0.985; rows.push([h * Math.sin(a) / Math.sin(Math.PI * 0.4925), w * Math.cos(a)]); } return rows; }
  if (shape === 'octagon') {
    const c = 1 - Math.SQRT1_2 * 2 / (1 + Math.SQRT2), n = 10;
    for (let i = 0; i <= n; i++) rows.push([-h + h * c * i / n, w * (1 - c) + w * c * i / n]);
    for (let i = 1; i < 14; i++) rows.push([h * (1 - c) * (i / 7 - 1), w]);
    for (let i = 0; i <= n; i++) rows.push([h * (1 - c) + h * c * i / n, w - w * c * i / n]);
    return rows;
  }
  // Cut with a knife, the corners a little blunt.
  const r = 0.006, n = 4, m = 26;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; rows.push([-h + r - r * Math.cos(a), w - r + r * Math.sin(a)]); }
  for (let i = 1; i < m; i++) rows.push([(h - r) * (2 * i / m - 1), w]);
  for (let i = n; i >= 0; i--) { const a = i / n * Math.PI / 2; rows.push([h - r + r * Math.cos(a), w - r + r * Math.sin(a)]); }
  return rows;
}

/**
 * How the back of a board lies, as z over (x, y) from its middle: flat on the stick (`half` wide, `depth` in front of its middle, up to
 * `top`), and off to the sides either drawn in to the board behind (`joined`) or curling a little away, more the more it is worn.
 */
export function lieOf({ width, height, half, depth, top, joined, wear = 0, seed = 1 }) {
  const rnd = random(seed * 7919 + 13), corner = Array.from({ length: 4 }, () => rnd());
  return (x, y) => {
    const u = Math.abs(x) / (width / 2), v = y / (height / 2), away = smooth(half * 0.9, width / 2 * 0.96, Math.abs(x));
    if (joined) { const over = smooth(top + 0.004, height / 2, y); return 0.0003 + (depth - 0.0003) * (1 - away) * (1 - over); }
    // Card hangs back from the middle of its sides, and a worn one goes at the corners.
    const c = corner[(x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)], dog = smooth(1.35, 2, u + Math.abs(v)) * wear * (0.012 + 0.05 * c) * (c > 0.35 ? -1 : 0.8);
    return depth - u * u * (0.0035 + 0.013 * wear) + dog + Math.sin(v * 2.4 + corner[0] * 5) * u * 0.004 * wear;
  };
}

/**
 * A board `thick`, its middle at height `at`, lying as `lie` says: { front, back, edge }, three geometries. The front's uv runs over the
 * whole sheet, left to right as it is read. Along the edge u is how far round it is (in meters) and v is from 0 (back) to 0.5 on the edges
 * a flute runs along and from 0.5 to 1 on those it is cut across. `turned`, it is the board behind: the same, facing −z.
 */
export function boardParts(shape, { width, height, at, thick, lie, turned = false }) {
  const rows = outline(shape, width, height), COLS = 49, m = turned ? -1 : 1, front = new Patchwork(), back = new Patchwork(), edge = new Patchwork();
  // (Closer together near the stick, where it bends.)
  const across = Array.from({ length: COLS }, (_, i) => { const t = 2 * i / (COLS - 1) - 1; return 0.45 * t + 0.55 * t * Math.abs(t); });
  const z = (x, y) => lie(x, y), e = 1e-4;
  const facing = (x, y) => unit([-(z(x + e, y) - z(x - e, y)) / (2 * e), -(z(x, y + e) - z(x, y - e)) / (2 * e), 1]);
  // Turned half round about the stick, not mirrored, so that what is on it reads.
  const put = (p) => [m * p[0], p[1] + at, m * p[2]], way = (n) => [m * n[0], n[1], m * n[2]];
  const grid = rows.map(([y, w]) => across.map((t) => { const x = t * w, n = facing(x, y), b = [x, y, z(x, y)]; return { x, y, n, b, f: b.map((v, k) => v + n[k] * thick) }; }));
  for (const row of grid) for (const c of row) {
    const u = c.x / width + 0.5, v = c.y / height + 0.5;
    front.point(put(c.f), way(c.n), u, v);
    back.point(put(c.b), way(c.n.map((k) => -k)), 1 - u, v);
  }
  front.grid(0, rows.length, COLS); back.grid(0, rows.length, COLS);
  // Round the outside: along the foot, up the right side, back along the head and down the left.
  const last = rows.length - 1, ring = [...grid[0], ...grid.slice(1).map((r) => r[COLS - 1]), ...[...grid[last]].reverse().slice(1), ...grid.slice(1, last).reverse().map((r) => r[0])];
  let along = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], run = [b.x - a.x, b.y - a.y], long = Math.hypot(...run);
    if (long < 1e-9) continue;
    const n = way([run[1] / long, -run[0] / long, 0]), v0 = Math.abs(run[0]) > Math.abs(run[1]) ? 0.5 : 0, k = [[a, along], [b, along + long]].flatMap(([c, u]) => [edge.point(put(c.b), n, u, v0 + 0.02), edge.point(put(c.f), n, u, v0 + 0.48)]);
    edge.quad(k[0], k[1], k[3], k[2]);
    along += long;
  }
  return { front, back, edge };
}

/** Patchworks put together into one geometry, a group of it to each, in the order given. */
export function together(GFX, parts) {
  const all = new Patchwork(), groups = [];
  for (const p of parts) {
    const first = all.position.length / 3, from = all.index.length;
    for (const key of ['position', 'normal', 'uv']) for (const v of p[key]) all[key].push(v);
    for (const i of p.index) all.index.push(i + first);
    groups.push([from, p.index.length]);
  }
  const g = all.finish(GFX);
  groups.forEach(([from, count], i) => g.addGroup(from, count, i));
  return g;
}

/** The outline of a stick's section, `w` across and `d` front to back with its corners eased to `r`: [{ p: [x, z], n, s }], s how far round.
 * (Its sides are in narrow strips. Seen from in front they are edge on, where a wide one's depth is known only to about its width, and it would
 * show through a sheet of poster board.) */
function section(w, d, r) {
  const out = [], arc = 6, cx = w / 2 - r, cz = d / 2 - r;
  const strips = cz > 0.002 ? 7 : 1;
  for (const [q, sx, sz] of [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]]) {
    for (let i = 0; i <= arc; i++) { const a = (q + i / arc) * Math.PI / 2; out.push({ p: [sx * cx + r * Math.cos(a), sz * cz + r * Math.sin(a)], n: [Math.cos(a), Math.sin(a)] }); }
    if (q % 2) for (let k = 1; k < strips; k++) out.push({ p: [sx * w / 2, sz * cz * (1 - 2 * k / strips)], n: [sx, 0] });
  }
  out.push(out[0]);
  let s = 0;
  return out.map((c, i) => { if (i) s += Math.hypot(c.p[0] - out[i - 1].p[0], c.p[1] - out[i - 1].p[1]); return { ...c, s }; });
}
/** The handles: a 1 × 2 furring strip with its corners eased, and a dowel. */
export const SIGN_HANDLES = Object.freeze({
  lath: Object.freeze({ width: 0.034, depth: 0.019, ease: 0.0042, about: '1 × 2 in furring strip' }),
  dowel: Object.freeze({ width: 0.0254, depth: 0.0254, ease: 0.0127, about: '1 in dowel' }),
});

/** The stick from its butt to `length`, sawn and eased at both ends: { sides, ends }. The grain runs up it, a meter to a repeat of the wood. */
export function stickParts(kind, length) {
  const { width, depth, ease } = SIGN_HANDLES[kind], sides = new Patchwork(), ends = new Patchwork(), cut = 0.0018;
  const at = (inset) => section(width - 2 * inset, depth - 2 * inset, Math.max(0.0008, ease - inset));
  const full = at(0), small = at(cut), rows = [[0, small, -0.7], [cut, full, 0], ...Array.from({ length: 11 }, (_, i) => [cut + (length - 2 * cut) * (i + 1) / 12, full, 0]), [length - cut, full, 0], [length, small, 0.7]];
  for (const [y, ring, up] of rows) for (const { p, n, s } of ring) sides.point([p[0], y, p[1]], unit([n[0], up, n[1]]), y + 0.13, 0.21 + s);
  sides.grid(0, rows.length, full.length);
  for (const [y, up] of [[0, -1], [length, 1]]) {
    const c = ends.point([0, y, 0], [0, up, 0], 0.5, 0.5), first = small.map(({ p }) => ends.point([p[0], y, p[1]], [0, up, 0], 0.5 + p[0] * 12, 0.5 + p[1] * 12));
    for (let i = 0; i < first.length - 1; i++) ends.tri(c, first[i], first[i + 1]);
  }
  return { sides, ends };
}

/** Cloth tape wound up the stick from `from` to `to`, each turn lapped over the one below it, so that its edge winds round as a ridge. */
export function gripTape(kind, from, to) {
  const { width, depth, ease } = SIGN_HANDLES[kind], out = new Patchwork(), lap = 0.0165, thin = 0.0004, step = 0.0009;
  const ring = section(width + 2 * thin, depth + 2 * thin, ease + thin * 2), round = ring.at(-1).s, turns = (to - from) / lap;
  // Up each turn: thick where it lies on the last and thin above it, dropping off its own edge.
  const across = [0, 0.03, 0.1, 0.45, 0.8, 0.97], rows = [];
  for (let k = -1; k <= Math.ceil(turns); k++) for (const t of across) rows.push([k + t, t < 0.02 ? 0 : t < 0.05 ? step : step * (1 - 0.86 * smooth(0.1, 0.97, t))]);
  const deep = (i, j) => { const y = from + (rows[j][0] + ring[i].s / round) * lap; return { y, r: y <= from || y >= to ? 0 : rows[j][1] }; };
  rows.forEach((_, j) => ring.forEach(({ p, n, s }, i) => {
    const here = deep(i, j), y = Math.max(from, Math.min(to, here.y)), a = deep(i, Math.max(0, j - 1)), b = deep(i, Math.min(rows.length - 1, j + 1));
    const slope = (b.r - a.r) / Math.max(4e-4, b.y - a.y), N = unit([n[0], -Math.max(-1.6, Math.min(1.6, slope)), n[1]]);
    out.point([p[0] + n[0] * here.r, y, p[1] + n[1] * here.r], N, s / 0.02, here.y / 0.02);
  }));
  out.grid(0, rows.length, ring.length);
  // Its two cut ends, against the wood.
  for (const [y, up] of [[from, -1], [to, 1]]) {
    const edge = section(width, depth, ease), rim = ring.map((c, i) => [out.point([c.p[0], y, c.p[1]], [0, up, 0]), out.point([edge[i].p[0], y, edge[i].p[1]], [0, up, 0])]);
    for (let i = 0; i < rim.length - 1; i++) out.quad(rim[i][0], rim[i + 1][0], rim[i + 1][1], rim[i][1]);
  }
  return out;
}

/** Staples in a sheet at `places` ({ at, n (the way it faces), turn }): each a flattened wire, its crown a hair off the card and its shoulders going in. */
export function staples(places) {
  const out = new Patchwork(), wide = 0.0127, w = 0.00065, tall = 0.0005;
  // Across the crown and down into the card at each end: [along, out].
  const path = [[-wide / 2, -0.0012], [-wide / 2, 0.0001], [-wide / 2 + 0.00025, 0.00042], [-wide / 2 + 0.0008, 0.0006], [-wide / 4, 0.0007], [0, 0.00076], [wide / 4, 0.0007], [wide / 2 - 0.0008, 0.0006], [wide / 2 - 0.00025, 0.00042], [wide / 2, 0.0001], [wide / 2, -0.0012]];
  for (const { at, n, turn = 0 } of places) {
    const x0 = unit(cross([0, 1, 0], n)), y0 = cross(n, x0), c = Math.cos(turn), s = Math.sin(turn), X = x0.map((v, k) => v * c + y0[k] * s), Y = cross(n, X);
    // The wire's section, a rounded oblong: [across, out, and the way it faces there].
    const ring = Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI * 2, q = Math.cos(a), h = Math.sin(a); return [Math.sign(q) * Math.sqrt(Math.abs(q)) * w, Math.sign(h) * Math.sqrt(Math.abs(h)) * tall, q, h]; });
    const first = out.position.length / 3;
    path.forEach(([u, z], j) => {
      const a = path[Math.max(0, j - 1)], b = path[Math.min(path.length - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), T = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], O = [-T[1], T[0]];
      for (const [q, h, nq, nh] of ring) out.point([0, 1, 2].map((k) => at[k] + X[k] * (u + O[0] * h) + n[k] * (z + O[1] * h) + Y[k] * q), unit([0, 1, 2].map((k) => X[k] * O[0] * nh + n[k] * O[1] * nh + Y[k] * nq)));
    });
    out.grid(first, path.length, ring.length);
  }
  return out;
}

/** Strips of tape over the stick on the back of a single board, at heights `ys` (from the board's middle, which is at `at`). `lie` is the board's. */
export function strapping(kind, ys, { at, lie, seed = 1 }) {
  const { width, depth } = SIGN_HANDLES[kind], out = new Patchwork(), rnd = random(seed * 31 + 5), high = 0.048, thin = 0.00035;
  for (const y0 of ys) {
    const lean = (rnd() - 0.5) * 0.12, reach = [0.075 + rnd() * 0.03, 0.075 + rnd() * 0.03], half = width / 2, foot = half + 0.007;
    // Along the card, up the side of the stick, over its back and down again: [x, how far up the stick's side].
    const flat = (from, to, n) => Array.from({ length: n }, (_, i) => [from + (to - from) * i / (n - 1), 0]);
    const side = [[foot - 0.002, 0.02], [half + 0.0044, 0.07], [half + 0.0034, 0.13], [half + 0.0027, 0.21], [half + 0.0022, 0.3], [half + 0.0016, 0.4], [half + 0.0011, 0.5], [half + 0.0007, 0.61], [half + thin, 0.72], [half - 0.0004, 0.84], [half - 0.0012, 0.95], [half - 0.005, 1]];
    const over = [...side.map(([x, up]) => [-x, up]), [0, 1], ...side.toReversed()];
    const path = [...flat(-foot - reach[0], -foot, 7), ...over, ...flat(foot, foot + reach[1], 7)];
    const N = 5, first = out.position.length / 3;
    const spot = ([x, up], t) => { const y = y0 + (t - 0.5) * high + x * lean, on = lie(x, y) - thin; return [x, y + at, on + (-depth / 2 - thin * 2 - on) * up]; };
    path.forEach((c, j) => {
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1), a = spot(path[Math.max(0, j - 1)], t), b = spot(path[Math.min(path.length - 1, j + 1)], t), up = sub(spot(c, 1), spot(c, 0));
        const n = unit(cross(up, sub(b, a)));
        // (Torn, not cut: its ends are not straight.)
        const p = spot(c, t);
        if (j === 0 || j === path.length - 1) p[0] += (rnd() - 0.5) * 0.004;
        out.point(p, n, c[0] / 0.05, t);
      }
    });
    out.grid(first, path.length, N);
  }
  return out;
}
