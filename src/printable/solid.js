/**
 * A model's triangles made into one solid a printer can build. A game's model is a heap of parts that pass through one another
 * (a sleeve through an arm, a helmet over a head), some of them open sheets (a cape, a card of hair), some thinner than a nozzle.
 * None of that prints. So it is filled in on a grid instead:
 *
 * - Each grid point is found inside or outside, by rays along the three axes counting how many surfaces they are within
 *   (a ray that never comes out again, through an open sheet, has no say), and the points away from every surface by the
 *   region they are in, all together.
 * - Its distance to the nearest surface is measured, so the new surface is where the old one was, not in steps of the grid.
 * - Everything is made at least `wall` thick: each surface is given half of it on either side. A sheet becomes a plate,
 *   a hair a strand you can print, and parts laid a hair apart (a suit over a body, a badge on a chest) print as one; what
 *   was thick already is a little fuller.
 * - The bottom is cut flat, and a person or anything else that stands on little of itself gets a round stand to stand on.
 * - What is closed inside it (an eye in its socket, a room no one can get into) is filled.
 *
 * The surface is then drawn through the grid by marching tetrahedra (surface.js), which can only give a closed surface.
 *
 * In and out are millimeters, z up, as printers have it. The engine's y up is the printer's z, and its front (+z) the
 * printer's front (-y).
 */
import { surface } from './surface.js';
import { simplify } from './simplify.js';
import { smooth, SMOOTHING } from './smooth.js';
import { shapeCutouts } from './cutouts.js';

/** The P1S's plate (and the X1 and A1's): 256 mm square, 256 high. */
export const PLATE = Object.freeze({ width: 256, depth: 256, height: 256 });
/** How many steps of the grid its longest side is, by the detail asked for: 'fine' is a fifth of a millimeter at 100 mm. */
export const DETAIL = Object.freeze({ standard: 300, fine: 450, finest: 600 });
/** Most grid points it will spend: past this the grid is made coarser. About 400 MB of working memory at most. */
const MOST = 48e6;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/**
 * `corners` (from gather, in the model's own units, y up) as a solid: { vertices (Float32Array, mm), triangles (Uint32Array),
 * step, base, scale } on the plate, its middle over the plate's and its bottom on it.
 *
 * Options, all in mm:
 *   size    how long its longest side is (100). Or `height`, how tall, or `scale`, mm a unit of the model.
 *   detail  'standard', 'fine' or 'finest' ('fine'): how fine the grid is, its longest side in 300, 450 or 600 steps
 *   step    the grid's step itself, in place of `detail` (no finer than 0.12 unless given)
 *   wall    the thinnest anything is made (0.8: two lines of a 0.4 nozzle), by giving every surface half of it on either side:
 *           less keeps more detail, but what is thinner may not print. 0 leaves sheets out altogether.
 *   base    'auto' (a stand for what stands on a little of itself, like a person on their feet; else flat), 'stand', 'flat',
 *           'plinth' (one slab under all of it, so that a scene of many things prints as one piece), 'none'
 *   stand   { thickness: 3, margin: 4 }: how thick the stand is, and how far it reaches past the feet
 *   plinth  { thickness: 3, margin: 4, shape: 'rect' }: the same of the plinth, and its shape: 'rect' (a rectangle with rounded
 *           corners round everything), 'round' (a disc) or 'hull' (the outline of it all from above, drawn tight round it)
 *   flat    how much of the bottom is cut away to make it flat (one step)
 *   at      where on the plate its middle goes ([128, 128])
 *   cutouts which triangles are cut out by their texture, as gather gives them: only their solid parts are printed
 *   foliage { close: 0.6, open: 0.3 }: how those parts are shaped first, in mm (cutouts.js): gaps narrower than `close` filled,
 *           strands thinner than `open` taken off, so that a spray of leaves prints as its outline
 *   crumbs  pieces smaller than this many mm³ are left out (1): bits too small to print, that would only come loose
 *   smoothing  'off', 'low', 'medium' or 'high' ('medium'), or how many rounds: takes out the grid's steps along crisp edges,
 *           leaving the bottom and the stand as they are (smooth.js)
 *   fasten  how far (mm) a piece that floats free of the rest may be from it to be joined on by a strut (8); 0 for none
 *   budget  how many triangles it may have at most (a million): past that its triangles stray further, up to 0.2 mm
 *   tolerance  how far its triangles may stray from the grid's surface as they are made fewer (step / 8, 0.01 to 0.03); 0 keeps them all
 */
export function solidify(corners, options = {}) {
  const { wall = 0.8, base = 'auto', at = [PLATE.width / 2, PLATE.depth / 2] } = options;
  const stand = { thickness: 3, margin: 4, ...options.stand }, plinth = { thickness: 3, margin: 4, shape: 'rect', ...options.plinth };
  if (!['auto', 'stand', 'flat', 'plinth', 'none'].includes(base)) throw new Error(`Base is auto, stand, flat, plinth or none, not ${base}`);
  if (base === 'plinth' && !PLINTHS.includes(plinth.shape)) throw new Error(`A plinth is ${PLINTHS.join(', ')}, not ${plinth.shape}`);
  const under = base === 'plinth' ? plinth : stand;
  if (!(corners.length >= 9)) throw new Error('There is nothing solid in it to print');
  // Into the printer's frame: x stays, the engine's z is -y, its y is z.
  const n = corners.length / 3, P = new Float64Array(corners.length);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    const x = corners[3 * i], y = -corners[3 * i + 2], z = corners[3 * i + 1];
    P[3 * i] = x; P[3 * i + 1] = y; P[3 * i + 2] = z;
    if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x;
    if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y;
    if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z;
  }
  const extent = [0, 1, 2].map((i) => hi[i] - lo[i]), longest = Math.max(...extent);
  if (!(longest > 0)) throw new Error('It has no size to print');
  const scale = options.scale ?? (options.height ? options.height / extent[2] : (options.size ?? 100) / longest);
  for (let i = 0; i < P.length; i++) P[i] *= scale;
  // Leaves and needles as the shapes of their sprays, at the size they print (cutouts.js).
  const cutouts = shapeCutouts(options.cutouts, P, options.foliage);
  for (let i = 0; i < 3; i++) { lo[i] *= scale; hi[i] *= scale; }
  const mm = extent.map((e) => e * scale), big = Math.max(...mm);

  // The grid: fine enough for the detail, no bigger than it can hold.
  const r = Math.max(0, wall / 2);
  const per = DETAIL[options.detail ?? 'fine'];
  if (!per) throw new Error(`Detail is ${Object.keys(DETAIL).join(', ')}, not ${options.detail}`);
  let step = options.step ?? Math.max(0.12, big / per);
  const room = (h) => {
    const band = Math.max(r / h + 1.5, 2.5), pad = Math.ceil(band) + 2;
    // (A round plinth reaches past the corners of what it is under.)
    const round = base === 'plinth' && plinth.shape === 'round' ? Math.hypot(mm[0], mm[1]) / 2 - Math.min(mm[0], mm[1]) / 2 : 0;
    const side = pad + Math.ceil((base === 'none' ? 0 : under.margin + round + 1) / h), below = pad + Math.ceil((base === 'none' ? 1 : under.thickness + 1) / h);
    const dims = [Math.ceil(mm[0] / h) + 2 * side + 1, Math.ceil(mm[1] / h) + 2 * side + 1, Math.ceil(mm[2] / h) + below + pad + 1];
    return { band, side, below, dims, count: dims[0] * dims[1] * dims[2] };
  };
  let grid = room(step);
  while (grid.count > MOST) { step *= Math.cbrt(grid.count / MOST) * 1.02; grid = room(step); }
  const { band, dims: [nx, ny, nz] } = grid, N = nx * ny * nz, NXY = nx * ny;
  const origin = [lo[0] - grid.side * step, lo[1] - grid.side * step, lo[2] - grid.below * step];
  // In grid steps from here on: the grid's points are whole numbers.
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[3 * i + k] = (P[3 * i + k] - origin[k]) / step;
  const rg = r / step;

  const votes = vote(P, n, [nx, ny, nz]);
  const d2 = distances(P, n, [nx, ny, nz], band, cutouts, step);
  const inside = settle(votes, d2, [nx, ny, nz], band);

  // The field: below 0 is solid. The distance, signed by inside, made at least `wall` thick round every surface.
  const field = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const d = Math.sqrt(d2[i]);
    let f = d <= band ? (inside[i] ? -d : d) : (inside[i] ? -band : band);
    if (rg > 0 && d - rg < f) f = d - rg;
    field[i] = f;
  }

  // Flat on the plate: cut off the bottom, a step of it unless told.
  // (Its planes are put halfway between the grid's, so that the surface never runs through grid points, which would make slivers.)
  const half = (v) => Math.floor(v) + 0.5;
  const bottom = (lo[2] - origin[2]) / step, cut = half(bottom + Math.max(0, options.flat ?? step) / step);
  if (base !== 'none') for (let z = 0; z < nz; z++) { const f = cut - z; if (f <= -band) break; for (let i = z * NXY, e = i + NXY; i < e; i++) if (field[i] < f) field[i] = f; }
  let kind = base === 'none' ? 'none' : 'flat';
  // What smoothing leaves alone: the flat bottom, and the stand once there is one.
  let still = base === 'none' ? -Infinity : cut + 0.25;
  if (base === 'stand' || base === 'auto') {
    const s = standFor(field, [nx, ny, nz], cut, stand, step);
    if (s && (base === 'stand' || s.contact < 0.25 * s.footprint)) {
      kind = 'stand';
      const [cx, cy] = s.center, R = s.radius, z0 = half(cut - stand.thickness / step), z1 = half(cut + Math.max(0.6, step) / step);
      still = z1 + 0.25;
      for (let z = Math.max(0, Math.floor(z0 - band)); z <= Math.min(nz - 1, Math.ceil(z1 + band)); z++) {
        const fz = Math.max(z0 - z, z - z1);
        for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
          // A disc, its top edge broken by a chamfer of a third of its thickness.
          const out = Math.hypot(x - cx, y - cy) - R, chamfer = (out + (z - (z1 - stand.thickness / step / 3))) * Math.SQRT1_2;
          const f = Math.max(out, fz, chamfer), i = x + nx * y + NXY * z;
          if (f < field[i]) field[i] = f;
        }
      }
    }
  }
  if (base === 'plinth') {
    const slab = plinthFor(field, [nx, ny, nz], cut, plinth, step);
    if (slab) {
      kind = 'plinth';
      const z0 = half(cut - plinth.thickness / step), z1 = half(cut + Math.max(0.6, step) / step), bevel = plinth.thickness / step / 3;
      still = z1 + 0.25;
      for (let z = Math.max(0, Math.floor(z0 - band)); z <= Math.min(nz - 1, Math.ceil(z1 + band)); z++) {
        const fz = Math.max(z0 - z, z - z1);
        for (let c = 0; c < NXY; c++) {
          // Its top edge broken by a chamfer, as the stand's is.
          const out = slab[c], f = Math.max(out, fz, (out + (z - (z1 - bevel))) * Math.SQRT1_2), i = c + NXY * z;
          if (f < field[i]) field[i] = f;
        }
      }
    }
  }
  fill(field, [nx, ny, nz]);
  // What floats free of it (a cluster of leaves off its twig) is fastened on by a strut, where it is near enough.
  const struts = fasten(field, [nx, ny, nz], base === 'none' ? -Infinity : cut + 1, Math.max(0, options.fasten ?? 8) / step, Math.max(rg, 0.4 / step));
  // The grid's edge is all outside, and nothing exactly on the surface, so that the surface is closed and never touches itself.
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = x + nx * y + NXY * z;
    if (x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1) field[i] = band;
    else if (Math.abs(field[i]) < 1e-3) field[i] = field[i] < 0 ? -1e-3 : 1e-3;
  }

  const { positions, triangles } = surface(field, [nx, ny, nz]);
  if (!triangles.length) throw new Error('There is nothing solid in it to print');
  const smoothing = options.smoothing ?? 'medium', rounds = typeof smoothing === 'number' ? smoothing : SMOOTHING[smoothing];
  if (rounds === undefined) throw new Error(`Smoothing is off, low, medium, high or a number of rounds, not ${smoothing}`);
  smooth(positions, triangles, { rounds, locked: (v) => positions[3 * v + 2] <= still });
  // Back to millimeters, its middle over the plate's and its bottom on it.
  const vertices = new Float32Array(positions.length);
  const top = [Infinity, Infinity, Infinity], end = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) { const v = positions[i + k] * step + origin[k]; if (v < top[k]) top[k] = v; if (v > end[k]) end[k] = v; }
  const shift = [at[0] - (top[0] + end[0]) / 2, at[1] - (top[1] + end[1]) / 2, -top[2]];
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) vertices[i + k] = positions[i + k] * step + origin[k] + shift[k];
  const tolerance = options.tolerance ?? clamp(step / 8, 0.01, 0.03);
  let done = tolerance > 0 ? simplify({ vertices, triangles }, { tolerance }) : { vertices, triangles };
  // Within the budget, so that a slicer opens it (a tree's leaves can come to millions): a little more error each time.
  const budget = options.budget ?? 1e6;
  for (let more = tolerance; tolerance > 0 && done.triangles.length / 3 > budget && more < 0.2;) { more *= 1.6; done = simplify(done, { tolerance: more }); }
  const kept = withoutCrumbs(done, options.crumbs ?? 1);
  return { ...kept, step, base: kind, scale, wall, tolerance, smoothing, struts };
}

/**
 * Inside or out, by rays along each axis through every line of grid points: each surface a ray crosses it goes into or comes
 * out of, by which way the surface faces. Where a ray has gone into more than it has come out of, it is inside something.
 * A ray that ends still inside has passed through a sheet with no back: it says only that what is before its first surface and
 * after its last is outside. Each point gets a vote from each axis, +1 in, -1 out, 0 for no say.
 */
function vote(P, n, dims) {
  const N = dims[0] * dims[1] * dims[2], stride = [1, dims[0], dims[0] * dims[1]], votes = new Int8Array(N);
  // (Lines a hair off the grid, so that a ray down an edge between two triangles is counted once, not twice or none.)
  const du = 0.000137, dv = 0.000291;
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3, nu = dims[u], nv = dims[v], na = dims[a];
    const hits = new Array(nu * nv);
    for (let t = 0; t < n; t++) {
      const o = 9 * t, au = P[o + u], av = P[o + v], bu = P[o + 3 + u], bv = P[o + 3 + v], cu = P[o + 6 + u], cv = P[o + 6 + v];
      const d = (bu - au) * (cv - av) - (cu - au) * (bv - av);
      if (d === 0) continue;
      const u0 = Math.max(0, Math.ceil(Math.min(au, bu, cu) - du)), u1 = Math.min(nu - 1, Math.floor(Math.max(au, bu, cu) - du));
      const v0 = Math.max(0, Math.ceil(Math.min(av, bv, cv) - dv)), v1 = Math.min(nv - 1, Math.floor(Math.max(av, bv, cv) - dv));
      if (u0 > u1 || v0 > v1) continue;
      const aa = P[o + a], ba = P[o + 3 + a], ca = P[o + 6 + a], w = d < 0 ? 1 : -1;
      for (let iu = u0; iu <= u1; iu++) for (let iv = v0; iv <= v1; iv++) {
        const pu = iu + du, pv = iv + dv;
        const s = ((pu - au) * (cv - av) - (cu - au) * (pv - av)) / d, q = ((bu - au) * (pv - av) - (pu - au) * (bv - av)) / d;
        if (s < 0 || q < 0 || s + q > 1) continue;
        const line = iu + nu * iv;
        (hits[line] ??= []).push(aa + s * (ba - aa) + q * (ca - aa), w);
      }
    }
    for (let iu = 0; iu < nu; iu++) for (let iv = 0; iv < nv; iv++) {
      const base = iu * stride[u] + iv * stride[v], sa = stride[a], h = hits[iu + nu * iv];
      if (!h) { for (let k = 0; k < na; k++) votes[base + k * sa]--; continue; }
      const order = Array.from({ length: h.length / 2 }, (_, i) => i).sort((x, y) => h[2 * x] - h[2 * y]);
      let total = 0;
      for (const i of order) total += h[2 * i + 1];
      const first = h[2 * order[0]], last = h[2 * order[order.length - 1]];
      let j = 0, wind = 0;
      for (let k = 0; k < na; k++) {
        while (j < order.length && h[2 * order[j]] < k) wind += h[2 * order[j++] + 1];
        const i = base + k * sa;
        if (total === 0) votes[i] += wind !== 0 ? 1 : -1;
        else if (k < first || k > last) votes[i]--;
      }
    }
  }
  return votes;
}

/**
 * How far each grid point within `band` of a surface is from the nearest (squared, in steps); Infinity for the rest.
 * A triangle cut out by its texture (`cutouts`, shaped by cutouts.js) is only there where its texture is solid: the distance
 * from a grid point is to the nearest point of the card, and on from there to the shape's edge. So a leaf's card gives a leaf.
 */
function distances(P, n, [nx, ny, nz], band, cutouts = null, step = 1) {
  const NXY = nx * ny, d2 = new Float32Array(nx * ny * nz).fill(Infinity);
  for (let t = 0; t < n; t++) {
    const mask = cutouts && cutouts.cut[t] >= 0 ? cutouts.masks[cutouts.cut[t]] : null;
    const uv = cutouts?.uvs, ua = mask ? uv[6 * t] : 0, va_ = mask ? uv[6 * t + 1] : 0;
    const uab = mask ? uv[6 * t + 2] - ua : 0, vab = mask ? uv[6 * t + 3] - va_ : 0, uac = mask ? uv[6 * t + 4] - ua : 0, vac = mask ? uv[6 * t + 5] - va_ : 0;
    const o = 9 * t;
    const ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3], by = P[o + 4], bz = P[o + 5], cx = P[o + 6], cy = P[o + 7], cz = P[o + 8];
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
    let nX = aby * acz - abz * acy, nY = abz * acx - abx * acz, nZ = abx * acy - aby * acx;
    const area = Math.hypot(nX, nY, nZ);
    if (!(area > 1e-12)) continue;
    nX /= area; nY /= area; nZ /= area;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - band)), x1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx) + band));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - band)), y1 = Math.min(ny - 1, Math.floor(Math.max(ay, by, cy) + band));
    const z0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) - band)), z1 = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz) + band));
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
      let i = x0 + nx * y + NXY * z;
      for (let x = x0; x <= x1; x++, i++) {
        const apx = x - ax, apy = y - ay, apz = z - az, plane = apx * nX + apy * nY + apz * nZ, best = d2[i];
        if (plane * plane >= best) continue;
        const d = toTriangle(apx, apy, apz, abx, aby, abz, acx, acy, acz, x - bx, y - by, z - bz, x - cx, y - cy, z - cz);
        if (d >= best) continue;
        let e = 0;
        if (mask) { e = outsideAt(mask, ua + bary[0] * uab + bary[1] * uac, va_ + bary[0] * vab + bary[1] * vac) / step; if (e >= band || d + e * e >= best) continue; }
        d2[i] = d + e * e;
      }
    }
  }
  return d2;
}

/** Where on the triangle the nearest point is that toTriangle last found: a + bary[0] (b - a) + bary[1] (c - a). */
const bary = new Float64Array(2);
const at = (u, w, d) => { bary[0] = u; bary[1] = w; return d; };
/** The squared distance from p to triangle abc, given p - a, b - a, c - a, p - b and p - c (Ericson, Real-Time Collision Detection 5.1.5). */
function toTriangle(apx, apy, apz, abx, aby, abz, acx, acy, acz, bpx, bpy, bpz, cpx, cpy, cpz) {
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return at(0, 0, apx * apx + apy * apy + apz * apz);
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return at(1, 0, bpx * bpx + bpy * bpy + bpz * bpz);
  const vc = d1 * d4 - d3 * d2;
  let u, w;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); return at(u, 0, sq(apx - u * abx, apy - u * aby, apz - u * abz)); }
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return at(0, 1, cpx * cpx + cpy * cpy + cpz * cpz);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { w = d2 / (d2 - d6); return at(0, w, sq(apx - w * acx, apy - w * acy, apz - w * acz)); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return at(1 - w, w, sq(bpx - w * (acx - abx), bpy - w * (acy - aby), bpz - w * (acz - abz)));
  }
  const k = 1 / (va + vb + vc);
  u = vb * k; w = vc * k;
  return at(u, w, sq(apx - u * abx - w * acx, apy - u * aby - w * acy, apz - u * abz - w * acz));
}
const sq = (x, y, z) => x * x + y * y + z * z;

/** How far outside a cutout's shape (u, v) is, in mm (0 within it), its texture's own transform and wrapping taken in. */
function outsideAt({ width, height, outside, flip, wrap, transform: m }, u, v) {
  let x = m[0] * u + m[1] * v + m[2], y = m[3] * u + m[4] * v + m[5];
  x = wrap[0] ? x - Math.floor(x) : clamp(x, 0, 1);
  y = wrap[1] ? y - Math.floor(y) : clamp(y, 0, 1);
  if (flip) y = 1 - y;
  return outside[Math.min(height - 1, Math.floor(y * height)) * width + Math.min(width - 1, Math.floor(x * width))];
}

/**
 * Which points are inside. Near a surface, by their own votes. Away from every surface nothing changes from one point to the
 * next, so each region there is decided as one, by all its points' votes together: a wrong vote here and there (a ray down a
 * gap) cannot make a lump in the air or a hole in the body.
 */
function settle(votes, d2, [nx, ny, nz], band) {
  const N = nx * ny * nz, NXY = nx * ny, inside = new Uint8Array(N), seen = new Uint8Array(N), queue = new Int32Array(N), b2 = band * band;
  for (let i = 0; i < N; i++) if (d2[i] <= b2) { inside[i] = votes[i] > 0 ? 1 : 0; seen[i] = 1; }
  for (let s = 0; s < N; s++) {
    if (seen[s]) continue;
    let head = 0, tail = 0, sum = 0;
    queue[tail++] = s; seen[s] = 1;
    while (head < tail) {
      const i = queue[head++], x = i % nx, y = ((i - x) / nx) % ny, z = (i - x - nx * y) / NXY;
      sum += votes[i];
      if (x > 0 && !seen[i - 1]) { seen[i - 1] = 1; queue[tail++] = i - 1; }
      if (x < nx - 1 && !seen[i + 1]) { seen[i + 1] = 1; queue[tail++] = i + 1; }
      if (y > 0 && !seen[i - nx]) { seen[i - nx] = 1; queue[tail++] = i - nx; }
      if (y < ny - 1 && !seen[i + nx]) { seen[i + nx] = 1; queue[tail++] = i + nx; }
      if (z > 0 && !seen[i - NXY]) { seen[i - NXY] = 1; queue[tail++] = i - NXY; }
      if (z < nz - 1 && !seen[i + NXY]) { seen[i + NXY] = 1; queue[tail++] = i + NXY; }
    }
    if (sum > 0) for (let k = 0; k < tail; k++) inside[queue[k]] = 1;
  }
  return inside;
}

/**
 * What it stands on, from the slice just over the cut: { center, radius } of a stand round it, `contact` (how many columns of
 * the grid it stands on) and `footprint` (how many it covers from above). Null if it stands on nothing.
 */
function standFor(field, [nx, ny, nz], cut, { margin }, step) {
  const NXY = nx * ny, covered = new Uint8Array(NXY), touching = new Uint8Array(NXY);
  const z0 = Math.max(0, Math.floor(cut)), z1 = Math.min(nz - 1, Math.ceil(cut + 1.5 / step));
  for (let z = z0; z < nz; z++) for (let c = 0; c < NXY; c++) if (field[c + NXY * z] < 0) { covered[c] = 1; if (z <= z1) touching[c] = 1; }
  let footprint = 0, contact = 0, sx = 0, sy = 0;
  for (let c = 0; c < NXY; c++) { if (covered[c]) { footprint++; sx += c % nx; sy += Math.floor(c / nx); } if (touching[c]) contact++; }
  if (!contact) return null;
  const center = [sx / footprint, sy / footprint];
  let feet = 0, reach = 0;
  for (let c = 0; c < NXY; c++) {
    const d = Math.hypot((c % nx) - center[0], Math.floor(c / nx) - center[1]);
    if (touching[c]) feet = Math.max(feet, d);
    if (covered[c]) reach = Math.max(reach, d);
  }
  // Round the feet and a little past, and at least half as far as it reaches out above (so that it does not tip), within the grid.
  const room = Math.min(center[0], center[1], nx - 1 - center[0], ny - 1 - center[1]) - 2;
  return { center, radius: clamp(Math.max(feet + margin / step, reach / 2), 2, room), contact, footprint };
}

/** The shapes a plinth can be. */
export const PLINTHS = Object.freeze(['rect', 'round', 'hull']);

/**
 * The plinth under everything above the cut: for each column of the grid, how far it is outside the plinth's outline (in steps, below 0
 * inside), its outline `margin` mm past all that it is under. Null if there is nothing over the cut.
 */
function plinthFor(field, [nx, ny, nz], cut, { margin, shape }, step) {
  const NXY = nx * ny, covered = new Uint8Array(NXY), z0 = Math.max(0, Math.floor(cut));
  for (let z = z0; z < nz; z++) for (let c = 0; c < NXY; c++) if (field[c + NXY * z] < 0) covered[c] = 1;
  const points = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let c = 0; c < NXY; c++) {
    if (!covered[c]) continue;
    const x = c % nx, y = (c - x) / nx;
    points.push([x, y]);
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (!points.length) return null;
  const m = margin / step, out = new Float32Array(NXY), room = Math.min(...[x0, y0, nx - 1 - x1, ny - 1 - y1]) - 1;
  const grow = Math.max(0.5, Math.min(m, room));
  if (shape === 'round') {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let R = 0;
    for (const [x, y] of points) R = Math.max(R, Math.hypot(x - cx, y - cy));
    // (Within the grid, whatever the margin.)
    R = Math.min(R + m, cx - 1, cy - 1, nx - 2 - cx, ny - 2 - cy);
    for (let c = 0; c < NXY; c++) out[c] = Math.hypot((c % nx) - cx, Math.floor(c / nx) - cy) - R;
  } else if (shape === 'hull') {
    const hull = hullOf(points);
    for (let c = 0; c < NXY; c++) out[c] = toPolygon(hull, c % nx, Math.floor(c / nx)) - grow;
  } else {
    // A rectangle round it all, its corners rounded by the margin.
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 + grow, hy = (y1 - y0) / 2 + grow, r = Math.min(grow, hx, hy);
    for (let c = 0; c < NXY; c++) {
      const qx = Math.abs((c % nx) - cx) - hx + r, qy = Math.abs(Math.floor(c / nx) - cy) - hy + r;
      out[c] = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    }
  }
  return out;
}

/** The convex hull of `points` ([x, y] each), counterclockwise (Andrew's monotone chain). */
function hullOf(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** How far (x, y) is from the convex polygon `poly`: below 0 inside it. */
function toPolygon(poly, x, y) {
  if (poly.length === 1) return Math.hypot(x - poly[0][0], y - poly[0][1]);
  let near = Infinity, inside = poly.length > 2;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length], ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)) : 0;
    near = Math.min(near, Math.hypot(x - ax - t * ex, y - ay - t * ey));
    if (ex * (y - ay) - ey * (x - ax) < 0) inside = false;
  }
  return inside ? -near : near;
}

/** Fills what is closed inside: every point outside that cannot be reached from the grid's edge is made solid. */
function fill(field, [nx, ny, nz]) {
  const N = nx * ny * nz, NXY = nx * ny, out = new Uint8Array(N), queue = new Int32Array(N);
  let tail = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    if (x && y && z && x < nx - 1 && y < ny - 1 && z < nz - 1) continue;
    const i = x + nx * y + NXY * z;
    out[i] = 1; queue[tail++] = i;
  }
  let head = 0;
  while (head < tail) {
    const i = queue[head++], x = i % nx, y = ((i - x) / nx) % ny, z = (i - x - nx * y) / NXY;
    const go = (j) => { if (!out[j] && field[j] >= 0) { out[j] = 1; queue[tail++] = j; } };
    if (x > 0) go(i - 1); if (x < nx - 1) go(i + 1);
    if (y > 0) go(i - nx); if (y < ny - 1) go(i + nx);
    if (z > 0) go(i - NXY); if (z < nz - 1) go(i + NXY);
  }
  for (let i = 0; i < N; i++) if (!out[i] && field[i] >= 0) field[i] = -0.5;
}

/** The mesh without its pieces of less than `least` mm³ (`crumbs`: how many went). */
export function withoutCrumbs({ vertices, triangles }, least) {
  const V = vertices.length / 3, T = triangles.length / 3, up = Int32Array.from({ length: V }, (_, i) => i);
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < T; t++) { const a = root(triangles[3 * t]); up[root(triangles[3 * t + 1])] = a; up[root(triangles[3 * t + 2])] = a; }
  const volume = new Map();
  for (let t = 0; t < T; t++) {
    const [a, b, c] = [0, 1, 2].map((j) => 3 * triangles[3 * t + j]), v = vertices;
    const six = v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]);
    const r = root(triangles[3 * t]);
    volume.set(r, (volume.get(r) ?? 0) + six / 6);
  }
  const small = new Set([...volume].filter(([, vol]) => vol < least).map(([r]) => r));
  // (Never all of it: something too small to print is still what was asked for.)
  if (!small.size || small.size === volume.size) return { vertices, triangles, crumbs: 0 };
  const renumber = new Int32Array(V).fill(-1), outV = [], outT = [];
  for (let t = 0; t < T; t++) {
    if (small.has(root(triangles[3 * t]))) continue;
    for (let j = 0; j < 3; j++) {
      const v = triangles[3 * t + j];
      if (renumber[v] < 0) { renumber[v] = outV.length / 3; outV.push(vertices[3 * v], vertices[3 * v + 1], vertices[3 * v + 2]); }
      outT.push(renumber[v]);
    }
  }
  return { vertices: Float32Array.from(outV), triangles: Uint32Array.from(outT), crumbs: small.size };
}

/**
 * Joins pieces that float free (in the field, solid below 0) to what stands on the plate (what reaches `ground`, or the
 * biggest piece if nothing is grounded), each by a straight strut `radius` thick from its nearest point to the nearest point
 * of the rest, where that is within `reach` (all in grid steps). How many it joined.
 */
function fasten(field, [nx, ny, nz], ground, reach, radius) {
  if (!(reach > 0)) return 0;
  const N = nx * ny * nz, NXY = nx * ny, label = new Int32Array(N).fill(-1), queue = new Int32Array(N);
  const sizes = [];
  let grounded = new Set();
  for (let s = 0; s < N; s++) {
    if (label[s] >= 0 || !(field[s] < 0)) continue;
    const id = sizes.length;
    let head = 0, tail = 0, low = false;
    queue[tail++] = s; label[s] = id;
    while (head < tail) {
      const i = queue[head++], x = i % nx, y = ((i - x) / nx) % ny, z = (i - x - nx * y) / NXY;
      if (z <= ground) low = true;
      for (const j of [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, y > 0 ? i - nx : -1, y < ny - 1 ? i + nx : -1, z > 0 ? i - NXY : -1, z < nz - 1 ? i + NXY : -1]) {
        if (j >= 0 && label[j] < 0 && field[j] < 0) { label[j] = id; queue[tail++] = j; }
      }
    }
    sizes.push(tail);
    if (low) grounded.add(id);
  }
  if (sizes.length < 2) return 0;
  if (!grounded.size) grounded = new Set([sizes.indexOf(Math.max(...sizes))]);
  // Outward from all that is grounded, through everything else, as far as `reach`: the first point of each other piece
  // reached is its nearest, and where it was reached from the nearest point to it.
  const from = new Int32Array(N).fill(-1), far = new Uint16Array(N);
  let head = 0, tail = 0;
  for (let i = 0; i < N; i++) if (label[i] >= 0 && grounded.has(label[i])) { from[i] = i; queue[tail++] = i; }
  const joined = new Map();
  while (head < tail) {
    const i = queue[head++];
    // (Steps along the grid's axes go further than straight across: as far again as that, at most, for the same reach.)
    if (far[i] >= reach * Math.SQRT2) continue;
    const x = i % nx, y = ((i - x) / nx) % ny, z = (i - x - nx * y) / NXY;
    for (const j of [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, y > 0 ? i - nx : -1, y < ny - 1 ? i + nx : -1, z > 0 ? i - NXY : -1, z < nz - 1 ? i + NXY : -1]) {
      if (j < 0 || from[j] >= 0) continue;
      from[j] = from[i]; far[j] = far[i] + 1;
      const id = label[j];
      if (id >= 0 && !grounded.has(id)) { if (!joined.has(id)) joined.set(id, [j, from[i]]); continue; }
      queue[tail++] = j;
    }
  }
  const xyz = (i) => { const x = i % nx, y = ((i - x) / nx) % ny; return [x, y, (i - x - nx * y) / NXY]; };
  for (const [p, q] of joined.values()) {
    const a = xyz(p), b = xyz(q), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
    const lo = [0, 1, 2].map((k) => Math.max(1, Math.floor(Math.min(a[k], b[k]) - radius - 1))), hi = [nx, ny, nz].map((n, k) => Math.min(n - 2, Math.ceil(Math.max(a[k], b[k]) + radius + 1)));
    for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
      const t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2, 0, 1);
      const f = Math.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1], z - a[2] - t * d[2]) - radius, i = x + nx * y + NXY * z;
      if (f < field[i]) field[i] = f;
    }
  }
  return joined.size;
}
