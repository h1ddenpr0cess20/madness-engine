/**
 * What a shonen figure can put on over whatever else is worn (shonen.js's `setGear`): a trucker cap with a patch on its front, round
 * tortoiseshell glasses, a fishing vest, a whistle on a cord, and a cigarette, between his lips or his fingers.
 *
 * The cap is laid out on the head the haircuts are (hairstyles.js: its box is HAIR_BOX) and fitted to whoever wears it as they
 * are; hair goes under it (`tucked`), whatever the hairstyle, and comes out below its rim. The glasses sit at the figure's own eyes.
 */
import { TYPEFACES } from '../../models/typefaces.js';
import { HAIR_BOX } from './hairstyles.js';
import { normalsOf, sheet } from './tracksuit.js';

/** The gear there is, by name. (The vest is cut to go over the angler's sweatshirt, so shows only with that uniform.) */
export const SHONEN_GEAR = Object.freeze(['cap', 'glasses', 'vest', 'whistle', 'cigarette']);
/** What the patch on the cap says, a line to each, unless told otherwise. */
export const PATCH_TEXT = Object.freeze(["Jake's", 'Pro', "Fishin'"]);

const TAU = Math.PI * 2, RAD = Math.PI / 180;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ———— the cap: rings from its rim to its button, by how far round from the front (radians) and how far up it (0 to 1)
const MID = [0, -0.020], WIDE = 0.1175, DEEP = 0.1265, TOP = 1.7195, FRONT = 66 * RAD;
/** How high its rim is, `a` round from the front: level over the brow, down behind the ears. */
const rimAt = (a) => mix(1.5985, 1.560, ease(-0.35, 1, -Math.cos(a)));
function capAt(a, t, lift = 0) {
  const front = ease(-0.1, 0.9, Math.cos(a)), e = t * (Math.PI / 2), rim = rimAt(a);
  // (Its front stands up straighter before it goes over, as two stiffened panels do.)
  const out = Math.cos(e) ** mix(0.86, 0.62, front), up = Math.sin(e) ** mix(1.04, 1.0, front);
  return [Math.sin(a) * (WIDE * out + lift), rim + (TOP - rim) * up + lift * t, MID[1] + Math.cos(a) * (DEEP * out + lift)];
}
const away = (p) => [p[0], (p[1] - 1.62) * 1.2, p[2] - MID[1]];

/** Hair at `p` as it lies when the cap is on: what is inside the cap pressed to the head, what is below its rim left free. `box`: the wearer's own cap of hair. */
export function tucked([lo, hi]) {
  const [a, b] = HAIR_BOX, k = [0, 1, 2].map((i) => (b[i] - a[i]) / (hi[i] - lo[i])), c = [0, 1, 2].map((i) => (a[i] + b[i]) / 2), r = [0, 1, 2].map((i) => (b[i] - a[i]) / 2);
  return (p) => {
    const q = p.map((v, i) => a[i] + (v - lo[i]) * k[i]), d = q.map((v, i) => (v - c[i]) / r[i]), high = Math.max(0, d[1]);
    const out = Math.hypot(d[0], high, d[2]), below = rimAt(Math.atan2(q[0], q[2] - MID[1])) - q[1], most = 1.0 + 0.9 * ease(-0.006, 0.055, below);
    if (out <= most) return p;
    const s = most / out, to = [d[0] * s, d[1] > 0 ? d[1] * s : d[1], d[2] * s];
    return to.map((v, i) => lo[i] + (c[i] + v * r[i] - a[i]) / k[i]);
  };
}

/** Parts as they are gathered: sheets and loose triangles of a surface each. */
export function maker(bone) {
  const out = new Map();
  const part = (name, material, gear) => { const key = `${gear} ${name}`; if (!out.has(key)) out.set(key, { name: key, material, gear, position: [], index: [], normal: [] }); return out.get(key); };
  const api = {
    add(gear, name, material, { position, index }, facing = null) {
      const p = part(name, material, gear), first = p.position.length / 3, N = facing ? null : normalsOf(position, index);
      for (let v = 0; v < position.length; v += 3) { p.position.push(position[v], position[v + 1], position[v + 2]); p.normal.push(...(facing ? facing([position[v], position[v + 1], position[v + 2]]) : [N[v], N[v + 1], N[v + 2]])); }
      for (const i of index) p.index.push(first + i);
    },
    /** A cord through `path`, `r(t)` thick, closed round if `loop`. */
    tube(gear, name, material, path, r, { around = 8, loop = false, flat = 1 } = {}) {
      const n = path.length, thick = typeof r === 'number' ? () => r : r;
      let u = null;
      const rings = path.map((p, i) => {
        const a = path[loop ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[loop ? (i + 1) % n : Math.min(n - 1, i + 1)], t = unit([0, 1, 2].map((k) => b[k] - a[k]));
        const by = u ?? (Math.abs(t[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1]), along = by.reduce((s, v, k) => s + v * t[k], 0);
        u = unit(by.map((v, k) => v - along * t[k]));
        const w = cross(t, u), R = thick(i / (n - 1));
        return Array.from({ length: around }, (_, j) => { const g = (j / around) * TAU; return [0, 1, 2].map((k) => p[k] + (u[k] * Math.cos(g) * flat + w[k] * Math.sin(g)) * R); });
      });
      const rows = loop ? [...rings, rings[0]] : [rings[0].map(() => path[0]), ...rings, rings[0].map(() => path[n - 1])], mids = loop ? [...path, path[0]] : [path[0], ...path, path[n - 1]];
      api.add(gear, name, material, sheet(rows.length, around, (i, j) => rows[i][j], true, (p, i) => [0, 1, 2].map((k) => p[k] - mids[i][k])));
    },
    parts: () => [...out.values()].map(({ name, material, gear, position, normal, index }) => {
      const count = position.length / 3, skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4);
      for (let v = 0; v < count; v++) { skinIndex[v * 4] = bone; skinWeight[v * 4] = 1; }
      return { name, material, gear, count, position: Float32Array.from(position), normal: Float32Array.from(normal), index: Uint16Array.from(index), skinIndex, skinWeight, uv: null, shape: undefined, delta: null, eyes: null };
    }),
  };
  return api;
}

/** The cap, `text` on its patch; `head` the index of the bone it goes with. Laid out in HAIR_BOX. */
export function sewCap(head, text = PATCH_TEXT) {
  const m = maker(head);
  // Two stiff front panels of plain cloth, and mesh behind them, striped round.
  const T = 16, front = 30, back = 56;
  m.add('cap', 'front', 'cap', sheet(T + 1, front + 1, (i, j) => capAt(mix(-FRONT, FRONT, j / front), i / T), false, away));
  const BANDS = 5, steps = 4;
  for (let b = 0; b < BANDS; b++) m.add('cap', b % 2 ? 'pale mesh' : 'mesh', b % 2 ? 'mesh' : 'stripe', sheet(steps + 1, back + 1, (i, j) => capAt(mix(FRONT, TAU - FRONT, j / back), ((b + i / steps) / BANDS) ** 0.95 * 0.999), false, away));
  // Its seams and its rim bound, a strap behind, and the button.
  const seam = (a, from = 0, lift = 0.0005) => Array.from({ length: 22 }, (_, i) => capAt(a, mix(from, 0.98, i / 21), lift));
  // (The middle one goes under the patch.)
  for (const a of [-FRONT, 0, FRONT, Math.PI]) m.tube('cap', 'seams', 'cap', seam(a, a ? 0 : 0.70), a ? 0.0011 : 0.0008);
  m.tube('cap', 'seams', 'cap', Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * TAU, p = capAt(a, 0.012, 0.0002); return p; }), 0.0028, { loop: true, flat: 0.55 });
  m.add('cap', 'seams', 'cap', sheet(6, 12, (i, j) => { const e = (i / 5) * (Math.PI / 2), a = (j / 12) * TAU; return [0.0085 * Math.cos(e) * Math.sin(a), TOP - 0.0008 + 0.0050 * Math.sin(e), MID[1] + 0.0085 * Math.cos(e) * Math.cos(a)]; }, true, (p) => [p[0], p[1] - TOP + 0.002, p[2] - MID[1]]));
  // The brim: nearly flat, bowed a little down at its sides, thick enough to see its edge.
  const ACROSS = 34, SECTION = [[0, 1], [0.3, 1], [0.6, 1], [0.86, 1], [0.97, 0.8], [1, 0], [0.97, -0.8], [0.86, -1], [0.6, -1], [0.3, -1], [0, -1]];
  const brim = (u, s, side) => {
    const a = u * 74 * RAD, p = capAt(a, 0, 0.0002), reach = 0.080 * (1 - Math.abs(u) ** 2.6) ** 0.62, d = unit([Math.sin(a) * 0.50, 0, Math.cos(a) + 0.12]);
    return [p[0] + d[0] * reach * s, p[1] + 0.0008 - 0.0125 * u * u * (1 - u ** 8) * ease(0, 0.6, s) - 0.10 * reach * s * s * 0.9 - 0.004 * s + side * 0.0017 * (1 - Math.abs(u) ** 5) + 0.0018 * u ** 6, p[2] + d[2] * reach * s];
  };
  m.add('cap', 'brim', 'cap', sheet(ACROSS + 1, SECTION.length, (i, j) => brim(mix(-1, 1, i / ACROSS), ...SECTION[j]), false, (p, i, j) => [0, SECTION[j][1], 0.2]));
  // (Rows of stitching round it, as thread.)
  for (const s of [0.36, 0.60, 0.84]) m.tube('cap', 'thread', 'stitch', Array.from({ length: 40 }, (_, i) => { const p = brim(mix(-0.9, 0.9, i / 39), s, 1); return [p[0], p[1] + 0.0002, p[2]]; }), 0.00045, { around: 5 });

  // The patch: laid on the front by millimeters across and up from its middle.
  const lay = (x, y, lift) => { const t = clamp(0.385 + y / 150, 0, 0.98), a = (x * 0.00122) / (WIDE * Math.cos(t * Math.PI / 2) ** 0.62 * 0.98 + 0.004); return capAt(a, t, lift); };
  const facing = (p) => unit(away(p));
  /** Points (x, y…) and triangles laid flat, faced out. */
  const decal = (name, material, pts, tris, lift) => {
    const position = new Float32Array((pts.length / 2) * 3), index = [];
    for (let i = 0; i < pts.length; i += 2) position.set(lay(pts[i], pts[i + 1], lift), (i / 2) * 3);
    for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]], s = (pts[b * 2] - pts[a * 2]) * (pts[c * 2 + 1] - pts[a * 2 + 1]) - (pts[b * 2 + 1] - pts[a * 2 + 1]) * (pts[c * 2] - pts[a * 2]); index.push(a, ...(s > 0 ? [b, c] : [c, b])); }
    m.add('cap', name, material, { position, index }, facing);
  };
  /** A round-cornered shape filled from its middle out. */
  const blob = (name, material, edge, [cx, cy], lift, rings = 7) => {
    const pts = [cx, cy], tris = [], n = edge.length;
    for (let r = 1; r <= rings; r++) for (const [x, y] of edge) pts.push(mix(cx, x, r / rings), mix(cy, y, r / rings));
    for (let r = 0; r < rings; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, o = 1 + (r - 1) * n; if (!r) tris.push(0, 1 + i, 1 + j); else tris.push(o + i, o + n + i, o + n + j, o + i, o + n + j, o + j); }
    decal(name, material, pts, tris, lift);
  };
  /** A closed curve through `list`. */
  const round = (list, n = 8) => list.flatMap((_, i) => { const [a, b, c, d] = [-1, 0, 1, 2].map((k) => list[(i + k + list.length) % list.length]); return Array.from({ length: n }, (__, q) => { const t = q / n; return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)); }); });
  const drop = round([[-33, -13], [-27, 4], [-14, 22], [4, 28], [22, 23], [33, 7], [37, -13], [30, -22.5], [2, -24], [-26, -22]]);
  blob('patch edge', 'letters', drop.map(([x, y]) => [x * 1.035, y * 1.045 + 0.05]), [2, -2], 0.0006);
  blob('patch', 'patch', drop, [2, -2], 0.0011);
  // Its lettering.
  const rows = [[text[0] ?? '', 10.5, 8.8, 9.4], [text[1] ?? '', 13, -3.4, 9.4], [text[2] ?? '', 11.5, -17, 10.8]];
  for (const [line, cx, y, tall] of rows) {
    const glyphs = [...line].map((ch) => TYPEFACES.brush[ch]).filter(Boolean), wide = glyphs.reduce((s, g) => s + g[0], 0), room = y > 5 ? 27 : y > -8 ? 34 : 44, k = Math.min(tall / 1000, room / wide);
    let x = cx - (wide * k) / 2;
    for (const [on, pts, tris] of glyphs) { decal('lettering', 'letters', pts.map((v, i) => (i % 2 ? y + v * k : x + v * k)), tris, 0.0017); x += on * k; }
  }
  // The bass, leaping up its left side with its mouth open.
  const spine = [[-20, -27], [-28.5, -20], [-33, -9], [-30.5, 3], [-22, 12.5], [-13, 16.5]], half = [2.2, 4.6, 7.4, 8.0, 7.0, 4.6];
  const at = (t) => { const s = t * 4.999, i = Math.floor(s), u = s - i, g = (list, k) => { const [a, b, c, d] = [Math.max(0, i - 1), i, i + 1, Math.min(5, i + 2)].map((q) => (k === undefined ? list[q] : list[q][k])); return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3); }; return [g(spine, 0), g(spine, 1), g(half)]; };
  const body = (t, v) => { const [x, y, w] = at(t), [p, q] = [at(Math.max(0, t - 0.02)), at(Math.min(1, t + 0.02))], d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [x - ((q[1] - p[1]) / d) * w * v, y + ((q[0] - p[0]) / d) * w * v]; };
  const strip = (name, material, from, to, v0, v1, lift, n = 26) => { const pts = [], tris = []; for (let i = 0; i <= n; i++) for (const v of [v0, v1]) pts.push(...body(mix(from, to, i / n), typeof v === 'function' ? v(i / n) : v)); for (let i = 0; i < n; i++) tris.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); decal(name, material, pts, tris, lift); };
  const fan = (name, material, list, lift) => decal(name, material, list.flat(), list.slice(2).flatMap((_, i) => [0, i + 1, i + 2]), lift);
  // (Fins, tail, jaws; then the body over them, its pale belly, its stripe, its gill and its eye.)
  fan('bass dark', 'bassDark', [[-20, -26], [-31, -31], [-27, -34], [-22, -31.5], [-15, -37], [-9.5, -34.5], [-12, -29]], 0.0020);
  fan('bass dark', 'bassDark', [body(0.62, 0.9), body(0.78, 1.0), body(0.72, 1.7), body(0.62, 1.85), body(0.54, 1.62), body(0.48, 1.0)], 0.0020);
  fan('bass dark', 'bassDark', [body(0.44, 0.9), body(0.42, 1.55), body(0.30, 1.85), body(0.22, 1.0)], 0.0020);
  fan('bass dark', 'bassDark', [body(0.36, -0.9), body(0.30, -1.7), body(0.20, -1.8), body(0.20, -0.9)], 0.0020);
  strip('bass dark', 'bassDark', 0, 0.99, -1.10, 1.10, 0.0021);
  strip('bass', 'bass', 0.01, 0.97, -0.94, 0.94, 0.0025);
  strip('bass belly', 'mesh', 0.05, 0.90, -0.92, (t) => -0.30 - 0.15 * Math.sin(t * 9), 0.0028);
  for (let i = 0; i < 6; i++) { const t = 0.10 + i * 0.10; fan('bass dark', 'bassDark', [body(t, 0.05), body(t + 0.035, 0.38), body(t + 0.075, 0.02), body(t + 0.04, -0.24)], 0.0030); }
  fan('bass dark', 'bassDark', [[-15, 21], [-3.5, 25.0], [-4.6, 21], [-7.5, 16.5], [-2.6, 11.5], [-4, 9.2], [-14.5, 10.5]], 0.0024);
  fan('bass', 'bass', [[-15.5, 20.2], [-5.0, 24.0], [-9.4, 17.0], [-16, 15]], 0.0027);
  fan('bass belly', 'mesh', [[-16, 14.6], [-9.0, 16.0], [-3.9, 11.2], [-5, 10.2], [-15, 11.4]], 0.0027);
  fan('bass mouth', 'letters', [[-13.2, 16.6], [-6.6, 21.4], [-8.0, 16.6], [-5.2, 12.2], [-12.4, 14.4]], 0.0029);
  strip('bass dark', 'bassDark', 0.785, 0.80, -0.85, 0.7, 0.0031, 6);
  const dot = (name, material, [x, y], r, lift) => fan(name, material, Array.from({ length: 16 }, (_, i) => [x + r * Math.cos((i / 16) * TAU), y + r * Math.sin((i / 16) * TAU)]), lift);
  dot('patch', 'patch', [-17.2, 17.4], 1.9, 0.0032); dot('bass dark', 'bassDark', [-17.0, 17.5], 1.05, 0.0035);
  return m.parts();
}

/** Round glasses at the figure's eyes (`eye`: where its left one is), `k` its size to the fighter's. */
export function grindGlasses(head, eye, k = 1) {
  const m = maker(head), R = 0.0268 * k, X = eye[0] + 0.0010 * k, Y = eye[1] - 0.0015 * k, Z = eye[2] + 0.0345 * k;
  // (Bowed round the face a little, and leaning in at the foot.)
  const on = (x, y) => [x, Y + y, Z - 2.4 * (x / k) ** 2 * k + 0.14 * y];
  const N = 72, flecks = (i, s) => Math.sin(i * 0.61 + s * 2.1) + 0.7 * Math.sin(i * 0.23 + 1.3 + s) > 0.55;
  for (const s of [1, -1]) {
    const ring = (i) => { const a = (i / N) * TAU; return on(s * X + R * Math.cos(a), R * 1.0 * Math.sin(a)); };
    m.tube('glasses', 'frames', 'frames', Array.from({ length: N }, (_, i) => ring(i)), 0.00215 * k, { loop: true });
    // (Its darker flecks, clouds in the shell.)
    for (let i = 0; i < N; i++) { if (!flecks(i, s) || flecks(i - 1, s)) continue; let e = i; while (flecks(e + 1, s) && e < i + 12) e++; m.tube('glasses', 'flecks', 'flecks', Array.from({ length: e - i + 3 }, (_, q) => ring(i + q - 1)), (t) => (0.0009 + 0.0015 * Math.sin(Math.PI * t) ** 0.5) * k); }
    const hinge = on(s * (X + R * 0.93), R * 0.42), ear = [s * 0.0915 * k, Y + 0.004 * k, eye[2] - 0.078 * k], temple = (t) => { const q = [0, 1, 2].map((c) => mix(hinge[c], ear[c], t)); q[0] += s * 0.0085 * k * Math.sin(Math.PI * t ** 0.62) ** 1.1; return q; };
    m.tube('glasses', 'frames', 'frames', Array.from({ length: 16 }, (_, i) => temple(i / 15)), (t) => mix(0.0030, 0.0021, t) * k, { flat: 0.8 });
    for (const [a, b] of [[0.14, 0.24], [0.36, 0.42], [0.55, 0.68]]) m.tube('glasses', 'flecks', 'flecks', Array.from({ length: 5 }, (_, i) => temple(mix(a, b, i / 4))), (t) => (0.0014 + 0.0016 * Math.sin(Math.PI * t) ** 0.5) * k, { flat: 0.82 });
    for (const d of [-0.0011, 0.0011]) m.tube('glasses', 'pins', 'gold', [on(s * (X + R * 0.98), R * 0.42 + d), on(s * (X + R * 0.98), R * 0.42 + d)].map((p, i) => [p[0], p[1], p[2] + (0.0016 + i * 0.0014) * k]), 0.0007 * k, { around: 6 });
  }
  // The bridge, arched over the nose.
  m.tube('glasses', 'frames', 'frames', Array.from({ length: 12 }, (_, i) => { const t = i / 11, x = mix(-1, 1, t); return on(x * (X - R * 0.965), (0.0030 + 0.0045 * (1 - x * x)) * k); }), 0.0021 * k);
  return m.parts();
}

/** A whistle on a cord round the neck: `at` gives each joint, `cloth(y, a, lift)` a place on what is worn, `a` round from the front. */
export function hangWhistle(chest, at, cloth, k = 1) {
  const m = maker(chest), top = at('neck')[1] + 0.029 * k, low = top - 0.200 * k, z = cloth(low, 0, 0)[2] + 0.012 * k;
  for (const s of [1, -1]) {
    // (Round the back of the neck on the ribbing, over the shoulders' root, and down the chest to a point.)
    const path = Array.from({ length: 40 }, (_, i) => {
      const t = i / 39, u = ease(0.30, 1, t) ** 1.0, a = s * Math.PI * (t < 0.42 ? mix(1, 0.26, t / 0.42) : 0.26 * clamp(1 - (t - 0.42) / 0.58)), y = mix(top, low + 0.005 * k, t < 0.30 ? 0 : clamp((t - 0.30) / 0.70) ** 1.35);
      return cloth(y, a, (0.0042 + 0.004 * u) * k);
    });
    m.tube('whistle', 'cord', 'lanyard', path, 0.0017 * k);
  }
  // A pea whistle: its barrel lying across, its mouthpiece out to one side, a ring at the top.
  const c = [0, low - 0.012 * k, z];
  const barrel = [[-0.0085, 0], [-0.0085, 0.0105], [-0.0078, 0.0118], [0.0078, 0.0118], [0.0085, 0.0105], [0.0085, 0]].map(([x, r]) => [x * k, r * k]);
  m.add('whistle', 'whistle', 'gold', sheet(barrel.length, 24, (i, j) => { const a = (j / 24) * TAU; return [c[0] + barrel[i][1] * Math.cos(a), c[1] + barrel[i][1] * Math.sin(a), c[2] + barrel[i][0]]; }, true, (p, i) => [p[0] - c[0], p[1] - c[1], barrel[i][0]]));
  const w = 0.0072 * k, box = (x0, x1, y0, y1) => m.tube('whistle', 'whistle', 'gold', [[x0, 0], [x1, 0]].map(([x]) => [c[0] + x, c[1] + (y0 + y1) / 2, c[2]]), w, { around: 8, flat: 0.95 });
  box(0.002 * k, 0.026 * k, 0.003 * k, 0.012 * k);
  m.tube('whistle', 'slot', 'flecks', [[0.0065, 0.0132], [0.0125, 0.0148]].map(([x, y]) => [c[0] + x * k, c[1] + y * k, c[2]]), 0.0036 * k, { around: 8 });
  m.tube('whistle', 'whistle', 'gold', Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU; return [c[0] - 0.004 * k + 0.0045 * k * Math.cos(a), c[1] + 0.0155 * k + 0.0045 * k * Math.sin(a), c[2]]; }), 0.0009 * k, { loop: true, around: 6 });
  return m.parts();
}

/** The skin of the front of the face, `body` (at rest) in the frame of `frame` (face.js's headFrame): `lay(x, y)`, the foremost point before (x, y) there and which way it faces. */
export function faceBefore({ position: P, normal: N, index: T }, frame, [x0, y0, x1, y1]) {
  const near = [], at = (v) => frame.into([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
  for (let i = 0; i < T.length; i += 3) {
    const q = [0, 1, 2].map((j) => at(T[i + j]));
    if (q[0][2] > 0.02 && Math.max(q[0][0], q[1][0], q[2][0]) > x0 && Math.min(q[0][0], q[1][0], q[2][0]) < x1 && Math.max(q[0][1], q[1][1], q[2][1]) > y0 && Math.min(q[0][1], q[1][1], q[2][1]) < y1) near.push([i, q]);
  }
  return (x, y) => {
    let best = { p: [x, y, 0.06], n: [0, 0, 1] }, front = -Infinity;
    for (const [i, [A, B, C]] of near) {
      const D = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
      if (Math.abs(D) < 1e-14) continue;
      const u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / D, v = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / D, w = 1 - u - v, z = u * A[2] + v * B[2] + w * C[2];
      if (u < -1e-6 || v < -1e-6 || w < -1e-6 || z <= front) continue;
      front = z;
      best = { p: [x, y, z], n: unit([0, 1, 2].map((j) => u * N[T[i] * 3 + j] + v * N[T[i + 1] * 3 + j] + w * N[T[i + 2] * 3 + j])) };
    }
    return best;
  };
}

/** A ball `r` across at `c`. */
export const ball = (c, r) => sheet(9, 14, (i, j) => { const e = (i / 8) * Math.PI, g = (j / 14) * TAU; return [c[0] + r * Math.sin(e) * Math.cos(g), c[1] + r * Math.cos(e), c[2] + r * Math.sin(e) * Math.sin(g)]; }, true, (p) => p.map((v, q) => v - c[q]));

// How far along a cigarette each of its parts goes, from where the lips (or the fingers) have it.
const RADIUS = 0.0046, FILTER = 0.022, PAPER = 0.055, ASH = 0.0675;

/** A cigarette's parts, on maker `m`: `along(t)`, the point so far down it; `inner`, how far back its filter goes; `r` its radius. */
function rollCigarette(m, along, inner, r) {
  const run = (name, material, a, b, wide) => m.tube('cigarette', name, material, [a, (a + b) / 2, b].map(along), r * wide, { around: 24 });
  m.tube('cigarette', 'filter', 'filter', Array.from({ length: 16 }, (_, i) => along(-inner + ((FILTER + inner) * i) / 15)), r, { around: 24 });
  run('paper', 'paper', FILTER - 0.0003, PAPER, 0.985);
  run('band', 'flecks', FILTER - 0.0006, FILTER + 0.0002, 1.02);
  // The charred rings and dark, recessed-looking end of the roll in the portrait.
  run('char', 'ink', PAPER - 0.0004, PAPER + 0.0007, 1.02);
  run('char', 'ink', PAPER + 0.0046, PAPER + 0.0053, 1.01);
  run('char', 'ink', ASH - 0.0014, ASH + 0.0006, 0.99);
  run('coal', 'flecks', ASH + 0.0005, ASH + 0.0007, 0.69);
  m.tube('cigarette', 'ash', 'ash', [0, 1, 2, 3].map((i) => along(PAPER + 0.0004 + ((ASH - PAPER) * i) / 3)), (t) => r * (0.99 - 0.07 * t + 0.03 * Math.sin(t * 9)), { around: 24 });
  return m.parts();
}

/**
 * A cigarette between his lips, to one side of the middle, burning. `lip`: the middle of the line they meet in, in the frame of
 * `frame` (face.js's headFrame). It comes out from between them, across that line, forward and down. It goes with the lower lip when he speaks.
 */
export function lightCigarette(head, body, frame, lip) {
  const m = maker(head), k = frame.k, lay = faceBefore(body, frame, [-0.03, -0.11, 0.02, -0.05]);
  const d = unit([-0.46, -0.68, 1.02]), from = lay(-0.007, lip[1] - RADIUS * 0.55).p;
  const along = (t) => frame.out(from.map((v, i) => v + d[i] * t));
  return rollCigarette(m, along, 0.012, RADIUS * k).map((p) => {
    // (Pressed flat on top by the upper lip, which closes over it: nothing of it is above the line they meet in.)
    for (let v = 0; v < p.position.length; v += 3) { const q = frame.into(p.position.slice(v, v + 3)); if (q[1] > lip[1] - 0.0002) p.position.set(frame.out([q[0], lip[1] - 0.0002, q[2]]), v); }
    // (Its end dropping as his lip goes down from under it.)
    const delta = new Float32Array(p.position.length);
    for (let v = 0; v < delta.length; v += 3) {
      const q = frame.into(p.position.slice(v, v + 3)), far = clamp((q[2] - from[2]) / 0.058);
      delta[v + 1] = -(0.007 + 0.012 * far) * k; delta[v + 2] = -0.004 * far * k;
    }
    return { ...p, shape: 'speak', delta, where: 'lips' };
  });
}

/**
 * The same held between the first two fingers of hand `S` ('L' or 'R'), out past the back of the hand, the filter on the palm's
 * side (they are parted for it by the hands' 'smoke': hands.js). `at(bone)`: that joint, as modeled; `bone(name)`: its index.
 */
export function pinchCigarette(S, at, bone, k = 1) {
  const m = maker(bone(`index2${S}`)), side = S === 'L' ? 1 : -1, a = at(`index2${S}`), b = at(`index3${S}`);
  // (Where the two are parted wide enough for it: past their middle joints. Any nearer the knuckles they close on each other, and it goes through them.)
  const c = [0, 1, 2].map((i) => mix(a[i], b[i], 0.6)), d = unit([side * 0.99, 0.11, 0]), gap = at(`index2${S}`)[2] - at(`middle2${S}`)[2];
  c[0] -= side * 0.075 * gap; c[1] -= 0.115 * gap; c[2] -= 0.70 * gap;
  const along = (t) => c.map((v, i) => v + d[i] * (t - 0.008) * k);
  // (As much of the filter past his fingers as there is between his lips: enough to put to them with his hand clear of his face.)
  return rollCigarette(m, along, 0.012, RADIUS * k).map((p) => ({ ...p, where: S }));
}
