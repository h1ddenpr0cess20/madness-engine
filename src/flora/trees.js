import { rgb } from '../mesher.js';
import { BROAD, BROAD_GRID, NEEDLE_GRID, FAR } from '../textures/foliage.js';

/** A small seeded random source: 0 up to 1, the same run for the same seed. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seeded random source for a tree's variant. */
const rngFor = (variant, salt = 0) => mulberry32((variant + 1) * 7919 + salt * 104729);

/**
 * Trees grown as the kinds they are: a trunk that flares into its roots, scaffold limbs set on it as that kind sets
 * them, branches off the limbs out to the edge of the crown, twigs off those, a shoot on each twig, and along the
 * shoots sprigs of that tree's own leaves (cards of textures/foliage.js), each leaf at its own size and shape. The crown's outline is the kind's own: the oak's broad dome, the maple's
 * dense oval, the elm's vase, the birch's narrow, weeping spire, the spruce's cone of drooping boughs.
 *
 * A tree is grown in meters at its kind's usual size, then fitted to `SIZES` (in tiles): a game scales it from
 * there to the height and crown it wants, as the city does from the lidar. The far version (`hi` false) is the same
 * tree, its trunk and limbs in fewer faces and its leaves in a few dozen big cards of whole sprays, lying along the
 * crown's edge, so the two match where one gives way to the other.
 *
 * Bark is colored at its corners (ridged, smooth, papery and marked, dark and mossy at the foot); leaves are drawn
 * near-white, shaded by how deep in the crown they are, so the leaf material and the tree's tint color them.
 */

/** Each kind's crown radius (R) and height (H), in tiles, as drawn: a game scales by its own over these. */
export const SIZES = Object.freeze({
  oak: { R: 0.5, H: 1.33 }, maple: { R: 0.46, H: 1.4 }, elm: { R: 0.52, H: 1.38 }, birch: { R: 0.27, H: 1.46 }, spruce: { R: 0.52, H: 1.62 },
});

// ———————————————————————————————————————————————— vectors

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** `v` turned `ang` round the unit `axis`. */
const turn = (v, axis, ang) => {
  const c = Math.cos(ang), s = Math.sin(ang), d = dot(axis, v), x = cross(axis, v);
  return [v[0] * c + x[0] * s + axis[0] * d * (1 - c), v[1] * c + x[1] * s + axis[1] * d * (1 - c), v[2] * c + x[2] * s + axis[2] * d * (1 - c)];
};
/** A unit vector square to `d`. */
const across = (d) => norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const lin = (hex) => rgb(hex);
/** A number 0 to 1 from three, the same each time. */
const hash = (a, b, c) => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

// ———————————————————————————————————————————————— drawing, then fitting to size

/** The quads of a tree, kept until it is grown, then put into the Mesher fitted to its size. */
class Sink {
  constructor() { this.quads = []; }
  quad(mat, pts, uv, normals, colors) { this.quads.push({ mat, pts, uv, normals, colors }); }
}

/** Into `m`, scaled `sx` across and `sy` up (the normals turned to match). */
function flush(m, sink, sx, sy) {
  for (const q of sink.quads) {
    const p = q.pts.map((v) => [v[0] * sx, v[1] * sy, v[2] * sx]);
    const normals = q.normals.map((n) => norm([n[0] / sx, n[1] / sy, n[2] / sx]));
    m.quad(q.mat, p[0], p[1], p[2], p[3], q.colors[0], { uv: q.uv, normals, colors: q.colors });
  }
}

/**
 * A tube through `pts`, `radii` wide at each, `sides` round, smooth-shaded: one run of rings that every segment
 * shares, so a bend has no gap or step in it. `paint(i, k, qi, qk)` colors each corner (ring i, side k) of the face
 * (ring qi, side qk), so a face can be marked whole; `swell(i, k)`, if
 * given, widens it there (a trunk's root flare).
 */
function tube(sink, mat, pts, radii, sides, paint, swell = null) {
  const n = pts.length;
  const tan = pts.map((_, i) => norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])));
  let u = across(tan[0]);
  const rings = pts.map((c, i) => {
    u = norm(sub(u, mul(tan[i], dot(u, tan[i]))));
    const w = cross(tan[i], u);
    return Array.from({ length: sides + 1 }, (_, k) => {
      const t = (k / sides) * Math.PI * 2, o = add(mul(u, Math.cos(t)), mul(w, Math.sin(t)));
      return [add(c, mul(o, radii[i] * (swell ? swell(i, k % sides) : 1))), o];
    });
  });
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < sides; k++) {
    const [a0, n0] = rings[i][k], [a1, n1] = rings[i][k + 1], [b1, n2] = rings[i + 1][k + 1], [b0, n3] = rings[i + 1][k];
    const v0 = i / (n - 1), v1 = (i + 1) / (n - 1);
    sink.quad(mat, [a0, a1, b1, b0], [[k / sides, v0], [(k + 1) / sides, v0], [(k + 1) / sides, v1], [k / sides, v1]], [n0, n1, n2, n3],
      [paint(i, k % sides, i, k), paint(i, (k + 1) % sides, i, k), paint(i + 1, (k + 1) % sides, i, k), paint(i + 1, k % sides, i, k)]);
  }
}

/**
 * A leaf card: a square of the foliage atlas, its twig at the bottom middle on `p` and its spray reaching along `up`,
 * `size` across, facing `face`; drawn both ways round, each side shaded as the crown is there (`normal`), `col` its
 * color. `flip` mirrors the spray, so no two neighbors look the same.
 */
function card(sink, mat, p, up, face, size, normal, col, square, flip, grid = NEEDLE_GRID, lean = 0.7) {
  const side = norm(cross(up, face)), h = size, w = size / 2;
  const foot = sub(p, mul(up, h * 0.04));
  const A = sub(foot, mul(side, w)), B = add(foot, mul(side, w)), C = add(B, mul(up, h)), D = add(A, mul(up, h));
  const cs = 1 / grid, e = 0.008 / grid;
  let u0 = (square % grid) * cs + e, u1 = u0 + cs - 2 * e;
  const v0 = Math.floor(square / grid) * cs + e, v1 = v0 + cs - 2 * e;
  if (flip) [u0, u1] = [u1, u0];
  // The atlas's rows run down; v up the card.
  // Its color, or a color at its foot and one at its far end (the twig's end is deeper in the crown, in shadow).
  const [lo, hi] = Array.isArray(col[0]) ? col : [col, col];
  // Each side's normal leans toward the way that side faces: a leaf at the back of the crown, seen through a gap, is
  // not lit as if it were seen edge on (which shows the sky in it, pale and ghostly).
  const nf = norm(add(normal, mul(face, lean))), nb = norm(sub(normal, mul(face, lean)));
  const uv = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], colors = [lo, lo, hi, hi];
  sink.quad(mat, [A, B, C, D], uv, [nf, nf, nf, nf], colors);
  sink.quad(mat, [D, C, B, A], [uv[3], uv[2], uv[1], uv[0]], [nb, nb, nb, nb], colors);
  return [A, B, C, D];
}

/** How a card should face, reaching along `up`: as near level as it can (leaves turn to the sky), rolled a little. */
function facing(up, roll) {
  let f = sub([0, 1, 0], mul(up, up[1]));
  f = len(f) < 0.1 ? across(up) : norm(f);
  return turn(f, up, roll);
}

/** The scale across and up that brings a tree's leaves to `R` and `H` (tiles): from their corners, out to the 97th in a hundred. */
function fitOf(corners, R, H) {
  const out = corners.map((c) => Math.hypot(c[0], c[2])).sort((a, b) => a - b);
  const reach = out[Math.floor(out.length * 0.97)] || 1, top = Math.max(...corners.map((c) => c[1]));
  return [R / reach, H / top];
}

// ———————————————————————————————————————————————— the leafy trees

/**
 * The kinds of broadleaf, in meters: height and crown radius; where the crown starts (of the height); its outline,
 * radius by height through it (0 at its foot, 1 at its top); how lumpy and leaning it is; the trunk (how far up it
 * goes, whether it carries on through the crown as a leader, how thick, how it flares); the scaffold limbs (how
 * many, how far off upright at the foot and at the top, how far out, how they rise at their ends, how they wander);
 * the branches off them (how many, the angle, how far out, rising or hanging); the twigs that carry the cards; the
 * cards (how many, how big, their tint); and the bark.
 */
export const KINDS = {
  // An open-grown oak (white, bur, red): a short, massive trunk that parts into a few great sinuous limbs, reaching
  // out more than up, and a broad, rounded dome of a crown, its leaves bunched at the ends of the shoots.
  oak: {
    H: 16, R: 6, base: 0.22, crown: (u) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.03 + Math.pow(u, 0.7))), 0.55),
    lumpy: 0.15, lean: 0.1,
    top: 0.42, leader: false, trunkR: 0.36, flare: 0.6, lobes: 5, wobble: 0.06,
    limbs: [5, 7], limbEl: [78, 52], limbReach: 0.62, limbLift: 0.3, wander: 0.13, split: 2,
    branches: 6, branchAngle: 0.95, branchUp: 0.12, branchReach: 0.86, branchLift: 0.15,
    twigGap: 0.55, twigAngle: 0.8, twigLift: 0.25, roll: 1.2,
    cards: 240, loCards: 36, card: 2.3, sprig: 0.9, shoot: 1.5, sprigGap: 0.3, droop: 0.1, tint: [0.9, 0.94, 0.86],
    bark: { base: '#5d5044', dark: '#2c2520', light: '#7c6c5a', ridges: 'deep', moss: 0.3 },
  },
  // A sugar or Norway maple: a straight trunk carried well up into the crown, limbs rising from it in opposite
  // pairs, and a dense oval of a crown, full to its edge.
  maple: {
    H: 14, R: 4.6, base: 0.2, crown: (u) => Math.pow(Math.sin(Math.PI * (0.04 + 0.96 * u)), 0.6),
    lumpy: 0.08, lean: 0.05,
    top: 0.78, leader: true, trunkR: 0.27, flare: 0.4, lobes: 4, wobble: 0.03,
    limbs: [9, 12], limbEl: [64, 34], limbReach: 0.66, limbLift: 0.35, wander: 0.06, opposite: true,
    branches: 4, branchAngle: 0.8, branchUp: 0.2, branchReach: 0.9, branchLift: 0.2,
    twigGap: 0.5, twigAngle: 0.7, twigLift: 0.2, roll: 1.1,
    cards: 270, loCards: 36, card: 2.35, sprig: 0.9, shoot: 1.5, sprigGap: 0.28, droop: 0.05, tint: [0.98, 1, 0.92],
    bark: { base: '#6a645b', dark: '#3c3833', light: '#8a8479', ridges: 'shallow', moss: 0.2 },
  },
  // An American elm: the trunk forks low into a few leaders that sweep up and out as a vase, an umbrella of a crown
  // at the top, and the ends of its branches arching over and hanging in a fringe.
  elm: {
    H: 18, R: 6.8, base: 0.3,
    crown: (u) => (u < 0.72 ? 0.22 + 0.78 * Math.pow(u / 0.72, 0.8) : Math.sqrt(Math.max(0, 1 - ((u - 0.72) / 0.28) ** 2))),
    lumpy: 0.1, lean: 0.06,
    top: 0.3, leader: false, trunkR: 0.38, flare: 0.65, lobes: 6, wobble: 0.04,
    limbs: [3, 5], limbEl: [32, 22], limbReach: 0.8, limbLift: 0.45, wander: 0.07, split: 99,
    branches: 8, branchAngle: 0.9, branchUp: 0, branchReach: 0.92, branchLift: -0.3,
    twigGap: 0.55, twigAngle: 0.7, twigLift: -0.45, roll: 1.1,
    cards: 240, loCards: 36, card: 2.3, sprig: 0.78, shoot: 1.6, sprigGap: 0.28, droop: 0.35, tint: [0.96, 1, 0.9],
    bark: { base: '#615851', dark: '#302b27', light: '#7f766c', ridges: 'interlaced', moss: 0.25 },
  },
  // A white birch (paper or silver): a slender white trunk to the top, often two or three from one root, short limbs
  // up it, and a narrow crown of fine branches whose twigs hang.
  birch: {
    H: 14, R: 2.6, base: 0.28, crown: (u) => Math.pow(Math.sin(Math.PI * (0.03 + 0.97 * Math.pow(u, 0.8))), 0.75),
    lumpy: 0.12, lean: 0.1,
    top: 0.9, leader: true, trunkR: 0.14, flare: 0.3, lobes: 3, wobble: 0.08,
    limbs: [9, 12], limbEl: [62, 30], limbReach: 0.85, limbLift: 0.2, wander: 0.1,
    branches: 4, branchAngle: 0.75, branchUp: 0, branchReach: 0.9, branchLift: -0.55,
    twigGap: 0.4, twigAngle: 0.5, twigLift: -0.95, roll: 1.0,
    cards: 240, loCards: 32, card: 1.6, sprig: 0.66, shoot: 1.2, sprigGap: 0.24, droop: 0.6, tint: [1.04, 1.07, 0.9], clump: 3,
    bark: { base: '#e6e2d8', dark: '#26221f', light: '#f4f1ea', ridges: 'birch', moss: 0.1 },
  },
};

/** The kinds' names, for a game that picks one. */
export const LEAFY_FORMS = Object.freeze(Object.keys(KINDS));

/** The crown's outline for a kind, made lumpy and leaning its own way: where a point is in it, and how far to its edge. */
function envelope(S, H, R, yb, rnd) {
  const lumps = [0, 1, 2].map((i) => ({ k: 2 + i + Math.floor(rnd() * 2), ph: rnd() * Math.PI * 2, a: (S.lumpy * (0.6 + 0.4 * rnd())) / (1 + i * 0.6) }));
  const tilt = [(rnd() - 0.5) * S.lean * R, (rnd() - 0.5) * S.lean * R];
  const span = H - yb, mid = yb + span / 2;
  const center = (y) => { const u = clamp((y - yb) / span, 0, 1); return [tilt[0] * u, tilt[1] * u]; };
  const radius = (y, th) => {
    const u = (y - yb) / span;
    if (u < 0 || u > 1) return 0;
    let r = R * S.crown(u);
    for (const l of lumps) r *= 1 + l.a * Math.sin(l.k * th + l.ph + u * 2.5);
    return r;
  };
  const where = (p) => { const c = center(p[1]), dx = p[0] - c[0], dz = p[2] - c[1]; return [Math.hypot(dx, dz), Math.atan2(dz, dx), dx, dz]; };
  const inside = (p) => { const [h, th] = where(p); return h <= radius(p[1], th); };
  return {
    yb, H, R, center, radius, inside,
    /** How far from `p` along `d` to the crown's edge (entering it first, if `p` is outside it); 0 if it never does. */
    toShell(p, d) {
      const step = R * 0.025;
      let t = 0, entered = inside(p);
      for (let i = 0; i < 500; i++) {
        t += step;
        const isIn = inside(add(p, mul(d, t)));
        if (isIn) entered = true;
        else if (entered) return t - step / 2;
      }
      return entered ? t : 0;
    },
    /** How deep in the crown `p` is: [0 on its axis to 1 at its edge, 0 at its foot to 1 at its top]. */
    depth(p) {
      const [h, th] = where(p), r = radius(p[1], th);
      return [r > 0 ? h / r : 1.2, clamp((p[1] - yb) / span, 0, 1)];
    },
    /** Out from the crown at `p`: square to an ellipsoid round it. */
    outward(p) {
      const [, , dx, dz] = where(p);
      return norm([dx / (R * R), (p[1] - mid) / ((span / 2) ** 2), dz / (R * R)]);
    },
    /** A point on the crown's edge (`k` of the way out), `u` up it and at angle `th` round. */
    at(u, th, k = 1) {
      const y = yb + u * span, c = center(y), r = radius(y, th) * k;
      return [c[0] + Math.cos(th) * r, y, c[1] + Math.sin(th) * r];
    },
  };
}

/**
 * A limb: a curve from `P0`, leaving along `d0`, to `P3`, arriving turned up by `lift` (down, if less than 0) and
 * wandering a little to one side and the other on the way; `segs` lengths of it.
 */
function limb(level, P0, d0, P3, lift, wander, segs, rnd) {
  const L = len(sub(P3, P0)), chord = norm(sub(P3, P0));
  const dEnd = norm(add(chord, [0, lift, 0]));
  const P1 = add(P0, mul(d0, L * 0.4)), P2 = sub(P3, mul(dEnd, L * 0.3));
  const s = across(chord), u = cross(chord, s);
  const w1 = (rnd() - 0.5) * 2 * wander * L, w2 = (rnd() - 0.5) * 2 * wander * L;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, it = 1 - t;
    const p = add(add(mul(P0, it * it * it), mul(P1, 3 * it * it * t)), add(mul(P2, 3 * it * t * t), mul(P3, t * t * t)));
    pts.push(add(p, add(mul(s, w1 * Math.sin(Math.PI * t)), mul(u, w2 * Math.sin(2 * Math.PI * t) * 0.5))));
  }
  return { level, pts, L, kids: [], twigs: [] };
}

/**
 * A twig's heading kept from pointing much above level: a spray stood on end is only an edge from most of the sky,
 * and a crown's top is leaves lying open to the light. `out` is the way out of the crown there.
 */
function level(d, out) {
  if (d[1] <= 0.55) return d;
  const h = norm([d[0] + out[0] * 0.5, 0, d[2] + out[2] * 0.5]);
  return norm(add(mul(h, 0.84), [0, 0.55, 0]));
}

/** The point and heading `t` of the way along a limb. */
function along(b, t) {
  const n = b.pts.length - 1, f = clamp(t * n, 0, n - 1e-6), i = Math.floor(f), u = f - i;
  return [lerp(b.pts[i], b.pts[i + 1], u), norm(sub(b.pts[i + 1], b.pts[i]))];
}

/** How thick a limb is along its length, by the pipe model: the cross-sections of all it carries above each point. */
function girth(b, rt, e = 2.3) {
  const items = b.kids.map((k) => [k.t, girth(k.b, rt, e) ** e]).concat(b.twigs.map((tw) => [tw.t, rt ** e]));
  const n = b.pts.length;
  b.rad = b.pts.map((_, i) => {
    const t = i / (n - 1);
    let s = (rt * 0.6) ** e;
    for (const [tt, v] of items) if (tt >= t - 1e-6) s += v;
    return s ** (1 / e);
  });
  return b.rad[0];
}

/** Every limb of a tree, from the trunk out. */
function* limbsOf(b) {
  yield b;
  for (const k of b.kids) yield* limbsOf(k.b);
}

/** A kind's tree as limbs and the twigs that carry its leaves (meters). */
export function grow(S, seed, rnd) {
  const H = S.H * (0.94 + 0.12 * rnd()), R = S.R * (0.9 + 0.2 * rnd()), yb = S.base * H * (0.9 + 0.2 * rnd());
  const env = envelope(S, H, R, yb, rnd);
  // A birch, every third one, is a clump of stems from one root, leaning out from each other.
  const stems = S.clump && ((seed % 3) + 3) % 3 === 2 ? S.clump : 1;
  const trunks = [];
  for (let s = 0; s < stems; s++) {
    const a = (s / stems) * Math.PI * 2 + rnd() * 0.6, out = stems > 1 ? 0.22 : 0;
    const foot = [Math.cos(a) * out, -0.3, Math.sin(a) * out];
    const c = env.center(H);
    const topY = S.top * H * (stems > 1 ? 0.95 - 0.08 * s : 1);
    const head = stems > 1 ? [Math.cos(a) * R * 0.35, topY, Math.sin(a) * R * 0.35] : [c[0] * (topY / H) + (rnd() - 0.5) * S.wobble * 4, topY, c[1] * (topY / H) + (rnd() - 0.5) * S.wobble * 4];
    trunks.push(limb(0, foot, [0, 1, 0], head, 0.4, S.wobble, 7, rnd));
  }

  // The scaffold limbs: set up the trunk from the crown's foot, by turns round it (in opposite pairs, for a maple),
  // the low ones out toward level and the high ones steeper; a trunk that does not carry on as a leader parts into
  // the last few at its top. Each reaches some of the way to the crown's edge.
  const n = Math.round((S.limbs[0] + rnd() * (S.limbs[1] - S.limbs[0])) / Math.sqrt(stems));
  for (const [si, trunk] of trunks.entries()) {
    const yTop = trunk.pts[trunk.pts.length - 1][1];
    const t0 = clamp((yb - trunk.pts[0][1]) / (yTop - trunk.pts[0][1]), 0, 0.95);
    let az = rnd() * Math.PI * 2;
    const split = S.leader ? 0 : Math.min(n, S.split ?? 2);
    for (let k = 0; k < n; k++) {
      const atTop = k >= n - split, f = atTop ? 1 : (k + 0.3 + 0.4 * rnd()) / Math.max(1, n - split);
      const t = atTop ? 1 : t0 + (1 - t0) * f * (S.leader ? 0.92 : 0.97);
      if (S.opposite && k % 2) az += Math.PI + (rnd() - 0.5) * 0.3;
      else az += (S.opposite ? GOLDEN * 0.5 : GOLDEN) + (rnd() - 0.5) * 0.5;
      // A clump's stems each reach out on their own side.
      const azk = stems > 1 ? (si / stems) * Math.PI * 2 + (rnd() - 0.5) * 2.4 : az;
      const el = ((S.limbEl[0] + (S.limbEl[1] - S.limbEl[0]) * (atTop ? 0.85 : f)) * (0.9 + 0.2 * rnd()) * Math.PI) / 180;
      const dir = [Math.sin(el) * Math.cos(azk), Math.cos(el), Math.sin(el) * Math.sin(azk)];
      const [P0, tan] = along(trunk, t);
      const L = Math.max(R * 0.25, env.toShell(P0, dir) * S.limbReach * (0.88 + 0.24 * rnd()));
      const b = limb(1, P0, norm(lerp(tan, dir, 0.6)), add(P0, mul(dir, L)), S.limbLift, S.wander, 5, rnd);
      trunk.kids.push({ t, b });
    }
    // A leader's own top, or the limb that rises from the middle of a parted trunk: up through the crown to the top
    // of it, so the crown is full over the middle.
    {
      const [P0] = along(trunk, 1), c = env.center(H);
      const tip = [c[0] * 0.8 + (rnd() - 0.5) * R * 0.1, H * 0.92, c[1] * 0.8 + (rnd() - 0.5) * R * 0.1];
      trunk.kids.push({ t: 1, b: limb(1, P0, [0, 1, 0], tip, 0.3, S.wander * 0.5, 5, rnd) });
    }
  }

  // The branches: up each limb, turned off it by turns (in pairs for a maple), leaning out of the crown and up or
  // down as the kind does, reaching nearly to the crown's edge; and one carrying the limb on from its end.
  const twigs = [];
  for (const trunk of trunks) for (const { b: lm } of trunk.kids) {
    const count = clamp(Math.round((S.branches * lm.L) / (R * 0.6)), 2, 11);
    let roll = rnd() * Math.PI * 2;
    const spots = [];
    for (let k = 0; k < count; k++) spots.push(0.28 + (0.66 * (k + 0.2 + 0.6 * rnd())) / count);
    spots.push(1);
    for (const t of spots) {
      const [P, tan] = along(lm, t);
      const sides = S.opposite && t < 1 ? [0, Math.PI] : [0];
      roll += S.opposite ? Math.PI / 2 : GOLDEN;
      for (const extra of sides) {
        let dir = tan;
        if (t < 1) dir = turn(tan, turn(across(tan), tan, roll + extra), S.branchAngle * (0.8 + 0.4 * rnd()));
        dir = norm(add(add(dir, mul(env.outward(P), 0.35)), [0, S.branchUp, 0]));
        const reach = env.toShell(P, dir);
        if (reach < 0.3) continue;
        const L = clamp(reach * S.branchReach * (0.85 + 0.25 * rnd()), 0.4, Math.max(0.6, lm.L * (t === 1 ? 1 : 0.85)));
        const br = limb(2, P, dir, add(P, mul(dir, L)), S.branchLift, S.wander * 0.6, 2, rnd);
        lm.kids.push({ t, b: br });
        // The twigs: up the branch past its first third, by turns either side, and one at its end.
        const tw = Math.max(1, Math.round(L / S.twigGap));
        let tr = rnd() * Math.PI * 2;
        for (let j = 0; j <= tw; j++) {
          const tt = j === tw ? 1 : 0.32 + (0.62 * (j + rnd() * 0.5)) / tw, [Q, tq] = along(br, tt);
          tr += j % 2 ? Math.PI * 0.8 : GOLDEN;
          let d = j === tw ? tq : turn(tq, turn(across(tq), tq, tr), S.twigAngle * (0.7 + 0.5 * rnd()));
          d = level(norm(add(add(d, [0, S.twigLift, 0]), mul(env.outward(Q), 0.25))), env.outward(Q));
          const twig = { at: Q, dir: d, t: tt, b: br };
          br.twigs.push(twig);
          twigs.push(twig);
        }
      }
    }
    // A few twigs on the limb itself, out toward its end, so the crown is not hollow round it.
    for (let j = 0; j < 2; j++) {
      const t = 0.55 + 0.35 * rnd(), [Q, tq] = along(lm, t);
      const d = level(norm(add(turn(tq, across(tq), 0.9), mul(env.outward(Q), 0.5))), env.outward(Q));
      const twig = { at: Q, dir: d, t, b: lm };
      lm.twigs.push(twig);
      twigs.push(twig);
    }
  }

  // Wherever the crown's edge has no leaves near it, a short branch out to it from the nearest wood: no gaps.
  const size = S.card, reachOf = (tw) => add(tw.at, mul(tw.dir, size * 0.6));
  const wood = [];
  for (const trunk of trunks) for (const b of limbsOf(trunk)) if (b.level === 2) for (let i = 0; i < b.pts.length; i++) wood.push([b, i / (b.pts.length - 1)]);
  const probes = 160;
  for (let k = 0; k < probes; k++) {
    const u = 0.04 + 0.9 * ((k + 0.5) / probes), th = k * GOLDEN, P = env.at(u, th, 0.9);
    if (twigs.some((tw) => len(sub(reachOf(tw), P)) < size * 0.85)) continue;
    let best = null, bd = Infinity;
    for (const [b, t] of wood) { const d = len(sub(along(b, t)[0], P)); if (d < bd) { bd = d; best = [b, t]; } }
    if (!best) break;
    const [b, t] = best, [Q] = along(b, t), dir = norm(sub(P, Q));
    const L = Math.max(0.3, bd - size * 0.5);
    const br = limb(2, Q, dir, add(Q, mul(dir, L)), 0, 0.05, 2, rnd);
    b.kids.push({ t, b: br });
    const twig = { at: add(Q, mul(dir, L)), dir: level(norm(add(dir, [0, S.twigLift * 0.5, 0])), env.outward(P)), t: 1, b: br };
    br.twigs.push(twig);
    twigs.push(twig);
  }

  // As many cards as the kind has: where twigs crowd each other, the most crowded go first.
  const live = twigs.map((tw) => ({ tw, p: reachOf(tw), nn: Infinity, by: null, gone: false }));
  const nearest = (a) => {
    a.nn = Infinity; a.by = null;
    for (const b of live) if (b !== a && !b.gone) { const d = len(sub(a.p, b.p)); if (d < a.nn) { a.nn = d; a.by = b; } }
  };
  live.forEach(nearest);
  for (let left = live.length; left > S.cards; left--) {
    let worst = null;
    for (const a of live) if (!a.gone && (!worst || a.nn < worst.nn)) worst = a;
    worst.gone = true;
    worst.tw.b.twigs.splice(worst.tw.b.twigs.indexOf(worst.tw), 1);
    for (const a of live) if (!a.gone && a.by === worst) nearest(a);
  }
  const kept = live.filter((a) => !a.gone).map((a) => a.tw);

  // How thick each limb is, from what it carries; the trunk brought to the kind's own girth, the rest thinning
  // faster than the pipe model alone would have it (a tree has thousands of twigs, not the few hundred that carry
  // cards), down to a twig at the ends.
  for (const trunk of trunks) {
    girth(trunk, 0.02, 2);
    const r0 = trunk.rad[1], R0 = S.trunkR / Math.sqrt(stems);
    for (const b of limbsOf(trunk)) b.rad = b.rad.map((r, i) => Math.max(0.008, R0 * (r / r0) ** 1.35 * (b.level === 0 ? 1 + 0.12 * (1 - i / (b.rad.length - 1)) : 1)));
  }
  return { trunks, twigs: kept, env, H, R };
}

/**
 * A kind's bark, corner by corner, for a run of rings at `pts` (`rad` their radii), `sides` round: ridged and furrowed,
 * plated or papery and marked, darker and mossy at the foot. `level` 0 is a trunk.
 */
function barkPaint(S, pts, rad, sides, level, seed) {
  const B = S.bark, base = lin(B.base), dark = lin(B.dark), light = lin(B.light), moss = lin('#4c5634');
  const n = pts.length, ring = (i) => Math.min(n - 1, i);
  // A furrow wanders up the trunk: each ring shifts the pattern round by a slowly changing amount.
  const drift = [];
  let d = 0;
  for (let i = 0; i < n; i++) { d += (hash(i, seed, 3) - 0.5) * (B.ridges === 'interlaced' ? 1.6 : 0.9); drift.push(d); }
  return (i, k, qi, qk) => {
    const y = pts[ring(i)][1], r = rad[ring(i)], th = (k / sides) * Math.PI * 2, h = hash(i + level * 31, k, seed);
    let c;
    if (B.ridges === 'birch') {
      // Papery white with a faint warmth; lenticels, short dark dashes across it, on the thin rings; black,
      // fissured and rough at the foot; the small limbs dark brown.
      c = mix(base, light, h * 0.6);
      const thin = qi % 2 === 1 && pts[ring(qi + 1)][1] - pts[ring(qi)][1] < 0.12;
      if (thin && hash(qi, Math.floor(qk / 2), seed) < 0.42) c = mix(c, dark, 0.85);
      if (!thin && hash(qi, qk, seed + 5) < 0.05 && y > 1.2) c = mix(c, dark, 0.9);
      const foot = clamp(1 - (y - 0.2) / 1.6, 0, 1) ** 0.8;
      c = mix(c, (qk + qi) % 2 ? dark : lin('#55504a'), foot * (0.75 + 0.25 * h));
      if (r < 0.045) c = mix(c, lin('#3e3029'), clamp((0.045 - r) / 0.025, 0, 1));
    } else {
      // Ridges and furrows round the trunk, wandering (interlacing, on an elm) as they go up it; maple's in broad,
      // shallow plates.
      const period = B.ridges === 'shallow' ? 3 : 2, f = ((k + drift[ring(i)]) / period) % 1, ridge = 0.5 + 0.5 * Math.cos((f < 0 ? f + 1 : f) * Math.PI * 2);
      const depth = B.ridges === 'shallow' ? 0.35 : 0.75;
      c = mix(mix(base, dark, depth), mix(base, light, depth * 0.8), ridge * (0.75 + 0.25 * h));
      if (level >= 2) c = shade(mix(c, dark, 0.25), 0.85);
    }
    // Damp and dark at the ground, moss on one side of the foot.
    c = shade(c, 0.78 + 0.22 * clamp(y / 1.5, 0, 1));
    if (y < 1.2 && level === 0) c = mix(c, moss, B.moss * clamp(1 - y / 1.2, 0, 1) * Math.max(0, Math.cos(th)));
    return c;
  };
}

/** A trunk's rings, close enough for its bark to show: a ring each `step` meters (finer at the foot), with a thin
 * ring after each on a birch, for its lenticels; up to `upTo` meters high, and sparser above. */
function rings(pts, rad, step, upTo, thin) {
  const out = [], radii = [];
  const at = (t) => {
    const n = pts.length - 1, f = clamp(t * n, 0, n - 1e-6), i = Math.floor(f), u = f - i;
    return [lerp(pts[i], pts[i + 1], u), rad[i] + (rad[i + 1] - rad[i]) * u];
  };
  const y0 = pts[0][1], y1 = pts[pts.length - 1][1], span = y1 - y0;
  for (let y = y0; y < y1 - 1e-3;) {
    const [p, r] = at((y - y0) / span);
    out.push(p); radii.push(r);
    const s = y < 0.6 ? 0.3 : y < upTo ? step : step * 2.5;
    if (thin && y > 0.6 && y < upTo) { const [q, rq] = at((y + 0.07 - y0) / span); out.push(q); radii.push(rq); }
    y += s;
  }
  out.push(pts[pts.length - 1]); radii.push(rad[rad.length - 1]);
  return [out, radii];
}

/**
 * A leafy tree of limbs and leaf cards, standing on y = 0, a little over a tile high: an oak, a maple, an elm or a
 * birch (`form`), each grown as that kind grows (see `KINDS`), its crown `SIZES[form].R` across and as high as
 * `SIZES[form].H`. `leaf` is the material of the cards (textures/foliage.js `foliageTexture(GFX, 'broad')`,
 * alpha-tested), `bark` of the wood. `hi` false draws the far version: trunk and limbs in a few faces, and a few
 * dozen cards of whole sprays. Several variants of each, by `seed`; every third birch is a clump of three stems.
 */
export function leafy(m, { hi = true, seed = 0, form = 'oak', leaf = 'leafCard', bark = 'bark' } = {}) {
  const kind = KINDS[form] ? form : 'oak', S = KINDS[kind];
  const rnd = rngFor(seed, 29 + Object.keys(KINDS).indexOf(kind));
  const { trunks, twigs, env } = grow(S, seed, rnd);
  const sink = new Sink();
  // The cards are laid with their own numbers, so the far version's are the near one's, whichever is drawn.
  const crnd = rngFor(seed, 97 + Object.keys(KINDS).indexOf(kind));

  // The wood: the trunk in close rings so its bark shows, the limbs smooth, the branches in a few faces, curving as
  // they go (and out to `upTo` of their length).
  const yb = env.yb, branches = [];
  const wood = (b, upTo) => {
    const n = b.pts.length - 1, all = hi && (b.level === 1 || b.level === 2);
    let pts = (all ? b.pts.map((_, i) => i) : [0, n]).map((i) => b.pts[i]), radii = (all ? b.pts.map((_, i) => i) : [0, n]).map((i) => b.rad[i]);
    if (upTo < 1) {
      const f = upTo * n, k = Math.floor(f), [end] = along(b, upTo), rEnd = b.rad[k] + (b.rad[Math.min(n, k + 1)] - b.rad[k]) * (f - k);
      const keep = all ? k + 1 : 1;
      pts = [...pts.slice(0, keep), end]; radii = [...radii.slice(0, keep), rEnd];
    }
    const sides = hi ? (b.level === 1 ? (b.rad[0] > 0.07 ? 6 : 4) : 3) : 3;
    // Each starts a little back inside what it grows from, so the joint is closed.
    const dir = norm(sub(pts[1], pts[0]));
    pts[0] = sub(pts[0], mul(dir, radii[0] * 0.8));
    radii[0] *= 1.15;
    tube(sink, bark, pts, radii, sides, barkPaint(S, pts, radii, sides, b.level, seed + b.level * 7));
  };
  for (const trunk of trunks) for (const b of limbsOf(trunk)) {
    if (!hi && b.level >= 2) continue;
    if (b.level === 0) {
      const sides = hi ? (S.trunkR > 0.2 && trunks.length === 1 ? 10 : 7) : 5;
      const birch = S.bark.ridges === 'birch';
      const [pts, radii] = hi ? rings(b.pts, b.rad, birch ? 0.42 : 0.75, Math.min(yb + 1, birch ? (trunks.length > 1 ? 4 : 6.5) : 9), birch)
        : [[0, 3, b.pts.length - 1].map((i) => b.pts[i]), [0, 3, b.pts.length - 1].map((i) => b.rad[i])];
      const lobe = hash(seed, 3, 7) * Math.PI * 2;
      // The root flare: wider at the ground, in buttresses.
      const swell = (i, k) => {
        const y = pts[i][1], f = clamp(1 - (y + 0.3) / 1.8, 0, 1);
        return 1 + S.flare * f * f * (0.6 + 0.4 * Math.cos((k / sides) * Math.PI * 2 * S.lobes + lobe));
      };
      // Its top rounded over and drawn up into the limbs it parts into, not cut off flat.
      const tn = norm(sub(pts[pts.length - 1], pts[pts.length - 2])), r1 = radii[radii.length - 1], p1 = pts[pts.length - 1];
      pts.push(add(p1, mul(tn, r1 * 0.9)), add(p1, mul(tn, r1 * 1.6)));
      radii.push(r1 * 0.72, r1 * 0.3);
      tube(sink, bark, pts, radii, sides, barkPaint(S, pts, radii, sides, 0, seed), swell);
      continue;
    }
    // The branches wait for the leaves: each is drawn only as far out as its last leaves.
    if (b.level >= 2) { branches.push(b); continue; }
    wood(b, 1);
  }

  // The leaves. Each twig carries a shoot of the year, with a side shoot or two off it, and along those the sprigs of
  // leaves (a card each, a square of the atlas's row for the kind), turned out to either side and toward the light,
  // so the twig is a spray of real leaves, each at the size it is. The shoots are drawn in wood, near.
  // The far version has, for each few twigs, one card of the kind's whole spray, lying along the crown's edge.
  const tint = S.tint, sprigs = [], corners = [], clumps = [], row = BROAD[kind] * BROAD_GRID;
  const twigBark = barkPaint(S, [[0, 9, 0], [0, 9, 0]], [0.01, 0.01], 3, 3, seed);
  for (const tw of twigs) {
    const L = S.shoot * (0.75 + 0.5 * crnd()), d0 = tw.dir, face0 = facing(d0, 0);
    const end = add(add(tw.at, mul(d0, L)), [0, -S.droop * L * (0.6 + 0.8 * crnd()), 0]);
    const shoots = [[tw.at, end]];
    const md = norm(sub(end, tw.at));
    for (const [t, side] of [[0.3, 1], [0.55, -1], [0.75, 1]].slice(0, 2 + (crnd() < 0.5 ? 1 : 0))) {
      const P0 = lerp(tw.at, end, t), sd = norm(add(turn(md, face0, side * (0.7 + 0.3 * crnd())), [0, -S.droop * 0.5, 0]));
      shoots.push([P0, add(P0, mul(sd, L * (0.42 + 0.2 * crnd())))]);
    }
    const clump = { mid: lerp(tw.at, end, 0.5), sprigs: [], tw };
    clumps.push(clump);
    for (const [k, [A, B]] of shoots.entries()) {
      const sl = len(sub(B, A)), sd = norm(sub(B, A));
      const count = Math.max(1, Math.round(sl / S.sprigGap));
      for (let j = 0; j < count; j++) {
        const t = j === count - 1 ? 1 : (k ? 0.25 : 0.35) + ((j + 0.5 * crnd()) / count) * 0.7, at = lerp(A, B, Math.min(1, t));
        // Out to one side and the other by turns, the last along the shoot's end; each turned toward the light.
        const side = j % 2 ? 1 : -1, spread = j === count - 1 ? (crnd() - 0.5) * 0.4 : side * (0.55 + 0.45 * crnd());
        const up = level(norm(add(turn(sd, face0, spread), [0, 0.15 + 0.25 * crnd() - S.droop * 0.4, 0])), env.outward(at));
        const size = S.sprig * (0.85 + 0.3 * crnd());
        const sp = { at, up, size, face: facing(up, (crnd() - 0.5) * 2 * S.roll), square: row + Math.floor(crnd() * FAR), flip: crnd() < 0.5, clump };
        sp.mid = add(at, mul(up, size * 0.5));
        // Nothing hanging lower than a person can walk under (a street tree is pruned up to that).
        if (Math.min(at[1], at[1] + up[1] * size) - size * 0.5 < 2.5) continue;
        clump.sprigs.push(sp);
        sprigs.push(sp);
        if (!k) clump.reach = Math.max(clump.reach ?? 0, Math.min(1, t));
      }
    }
    // The shoot itself in wood, near, out to its last leaves and no further, bowed a little under them (its side
    // shoots are too fine to see but as the sprigs' own twigs).
    if (hi && clump.reach) {
      const [A, B] = shoots[0], E = lerp(A, B, clump.reach), M = add(lerp(A, E, 0.5), [0, -0.04 * len(sub(E, A)), 0]);
      tube(sink, bark, [sub(A, mul(norm(sub(B, A)), 0.02)), M, E], [0.011, 0.008, 0.005], 3, twigBark);
    }
  }
  // Lit as the crown is: out of it, and out of the clump it is in, darker deep in the crown and underneath, each
  // twig's spray a shade of its own.
  for (let i = clumps.length - 1; i >= 0; i--) if (!clumps[i].sprigs.length) clumps.splice(i, 1);
  // Each branch out to the last of what it carries that has leaves, and no further: no bare wire beyond them.
  const live = new Set(clumps.map((cl) => cl.tw));
  const reachOf = (b) => {
    if (b.reach !== undefined) return b.reach;
    let r = 0;
    for (const tw of b.twigs) if (live.has(tw)) r = Math.max(r, tw.t);
    for (const k of b.kids) if (reachOf(k.b) > 0) r = Math.max(r, k.t);
    return (b.reach = r);
  };
  for (const b of branches) { const r = reachOf(b); if (r > 0.02) wood(b, Math.min(1, r + 0.03)); }
  for (const cl of clumps) {
    cl.mid = mul(cl.sprigs.reduce((sum, sp) => add(sum, sp.mid), [0, 0, 0]), 1 / cl.sprigs.length);
    const own = 0.9 + 0.2 * crnd(), hue = (crnd() - 0.5) * 0.08, t = [tint[0] * (1 + hue), tint[1], tint[2] * (1 - hue)];
    const [dd, uu] = env.depth(cl.mid);
    cl.edge = dd;
    cl.normal = norm(add(env.outward(cl.mid), [0, 0.15, 0]));
    for (const sp of cl.sprigs) {
      const out = env.outward(sp.mid), from = sub(sp.mid, cl.mid);
      sp.normal = norm(add(add(mul(out, 0.62), mul(norm(len(from) > 1e-3 ? from : out), 0.28)), mul(sp.face, 0.1 * Math.sign(sp.face[1] || 1))));
      const [d1] = env.depth(sp.mid);
      // Deep in the crown and low in it, in the shade of the rest: a darker, deeper green.
      const lit = (0.38 + 0.62 * clamp((d1 - 0.15) / 0.85, 0, 1) ** 1.3) * (0.68 + 0.32 * uu) * own * (0.92 + 0.16 * crnd());
      sp.col = [shade(t, lit * 0.88), shade(t, lit * 1.04)];
      cl.col = [shade(t, (0.5 + 0.5 * clamp((dd - 0.2) / 0.8, 0, 1)) * own * 0.85), shade(t, (0.5 + 0.5 * clamp((dd - 0.2) / 0.8, 0, 1)) * own * 1.02)];
    }
  }
  for (const sp of sprigs) {
    const s2 = sp.size, side = norm(cross(sp.up, sp.face)), foot = sub(sp.at, mul(sp.up, s2 * 0.04));
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) corners.push(add(add(foot, mul(side, x * s2)), mul(sp.up, y * s2)));
  }
  if (hi) for (const sp of sprigs) card(sink, leaf, sp.at, sp.up, sp.face, sp.size, sp.normal, sp.col, sp.square, sp.flip, BROAD_GRID);
  else {
    // Far off, a card of the whole spray for each few twigs, lying along the crown's edge, facing out of it, so the
    // crown is full from any side.
    const pick = spread(clumps, S.loCards, (c) => c.mid, (c) => c.edge);
    const k = Math.sqrt(clumps.length / pick.length) * 0.62 * S.card;
    for (const c of pick) {
      const s2 = k * (0.85 + 0.3 * crnd()), out = env.outward(c.mid);
      let up = sub([0, 1, 0], mul(out, out[1]));
      up = len(up) < 0.2 ? across(out) : norm(turn(norm(up), out, (crnd() - 0.5) * 1.2));
      const at = sub(sub(c.mid, mul(out, s2 * 0.12)), mul(up, s2 * 0.5));
      card(sink, leaf, at, up, out, s2, c.normal, c.col, row + FAR, crnd() < 0.5, BROAD_GRID);
    }
  }
  const [sx, sy] = fitOf(corners, SIZES[kind].R, SIZES[kind].H);
  flush(m, sink, sx, sy);
}

/** `count` of `items`, spread out: the outermost first (`rank`), then each as far from those picked as it can be. */
function spread(items, count, at, rank) {
  const order = [...items].sort((a, b) => rank(b) - rank(a)), picked = [];
  // From a generous spacing down, until there are enough.
  let d = 0;
  for (const a of order) for (const b of order) d = Math.max(d, len(sub(at(a), at(b))));
  d /= Math.sqrt(count);
  while (picked.length < count && d > 1e-3) {
    for (const c of order) {
      if (picked.length >= count) break;
      if (picked.includes(c)) continue;
      if (picked.every((p) => len(sub(at(p), at(c))) >= d)) picked.push(c);
    }
    d *= 0.85;
  }
  return picked;
}

// ———————————————————————————————————————————————— the spruce

/**
 * A spruce (Norway or white): a straight trunk to the top, flaring at the foot, and whorls of boughs round it every
 * half meter or so, longest near the ground, so the crown is a narrow cone down to the lawn. A bough leaves the trunk
 * level low on the tree, sags under its weight and turns up at its end; high up it rises. Along it, by turns either
 * side, its branchlets reach out and forward, shorter toward its end, so a bough is a flat, tapering frond; low on
 * the tree they hang from it in a curtain. Every shoot is set with needles (a card each, a shoot of the needle atlas,
 * textures/foliage.js `'needle'`), none on the inner fifth of a bough, which is bare and dark, as a spruce is inside.
 * The far version is the same cone of a few big cards of whole sprays.
 */
export function spruce(m, { hi = true, seed = 0, needle = 'needleCard', bark = 'bark' } = {}) {
  const rnd = rngFor(seed, 41), crnd = rngFor(seed, 43);
  const H = 16 * (0.94 + 0.12 * rnd()), R = 4.4 * (0.92 + 0.16 * rnd()), yb = 0.5 + 0.5 * rnd();
  const lean = [(rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.2], hang = 0.5 + 0.5 * rnd();
  const axis = (y) => [lean[0] * (y / H), y, lean[1] * (y / H)];
  // The crown's radius, u of the way up it: a cone, rounding in at its foot.
  const crown = (u) => R * Math.pow(1 - u, 0.92) * (u < 0.06 ? 0.85 + 2.5 * u : 1);
  const trunkR = (y) => 0.03 + 0.3 * Math.pow(1 - clamp(y / H, 0, 1), 1.1);
  const sink = new Sink(), bk = lin('#5a4a3e'), bd = lin('#2e2620'), bl = lin('#77675a');

  // The trunk: thick and flared at the foot, tapering to a whip at the top, its bark in small gray-brown scales.
  const ys = hi ? [-0.3, 0.15, 0.6, 1.2, 2, 3, 4.5, H * 0.4, H * 0.55, H * 0.7, H * 0.85, H] : [-0.3, H * 0.45, H];
  const sides = hi ? 9 : 5;
  tube(sink, bark, ys.map(axis), ys.map(trunkR), sides,
    (i, k) => shade(mix(mix(bk, bd, hash(i, k, seed) * 0.7), bl, hash(k, i, seed + 3) * 0.35), 0.75 + 0.25 * clamp(ys[i] / 1.5, 0, 1)),
    (i, k) => 1 + 0.35 * clamp(1 - (ys[i] + 0.3) / 1.2, 0, 1) * (0.7 + 0.3 * Math.cos(k * 2.1)));

  // The boughs, whorl by whorl up the trunk.
  const top = H - 0.5, whorls = Math.round((top - yb) / 0.48), boughs = [];
  for (let w = 0; w < whorls; w++) {
    const y = yb + ((top - yb) * w) / (whorls - 1) + (rnd() - 0.5) * 0.08, u = clamp((y - yb) / (H - yb), 0, 1);
    const n = 4 + Math.floor(rnd() * 3), az0 = w * 2.4 + rnd();
    for (let k = 0; k < n; k++) {
      const az = az0 + (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.6, out = [Math.cos(az), 0, Math.sin(az)];
      const L = Math.max(0.3, crown(u) * (0.82 + 0.28 * rnd()));
      const rise = 0.12 + 0.6 * u ** 1.3, sag = 0.32 * (1 - u) ** 1.4, curl = 0.2;
      const P0 = add(axis(y), mul(out, trunkR(y) * 0.6)), pts = [];
      for (let j = 0; j <= 5; j++) {
        const t = j / 5;
        pts.push(add(P0, add(mul(out, t * L), [0, L * (rise * t - sag * t * t + curl * t ** 4), 0])));
      }
      boughs.push({ u, out, L, pts, own: 0.88 + 0.24 * rnd() });
    }
  }

  // The shoots on them, as cards.
  const shoots = [];
  for (const b of boughs) {
    const add1 = (s, up, size) => {
      const [at] = along(b, s);
      let face;
      if (Math.abs(up[1]) > 0.65) face = norm(sub(b.out, mul(up, dot(b.out, up))));
      else face = facing(up, (crnd() - 0.5) * 0.7);
      shoots.push({ b, s, at, up, size, face, square: Math.floor(crnd() * FAR), flip: crnd() < 0.5 });
    };
    // Along the bough itself, from a fifth of the way out, overlapping, and its end.
    const s0 = Math.max(0.2, 0.45 / b.L);
    for (let s = s0; s < 0.97; s += 0.34 / b.L) add1(s, along(b, s)[1], 0.95 * (0.85 + 0.3 * crnd()));
    add1(Math.max(s0, 1 - 0.3 / b.L), along(b, 1)[1], 0.7);
    // Its branchlets, by turns either side, out and forward; shorter toward its end; low down, hanging.
    let side = crnd() < 0.5 ? -1 : 1;
    for (let s = Math.max(0.14, 0.3 / b.L); s < 0.93; s += 0.21 / b.L) {
      side = -side;
      const [, T] = along(b, s), hs = mul(norm(cross(T, [0, 1, 0])), side);
      const droop = 0.1 + 1.3 * (1 - b.u) ** 1.5 * hang * (0.6 + 0.8 * crnd());
      const dir = norm(add(add(mul(T, 0.55), mul(hs, 0.85)), [0, -droop, 0]));
      const len = (0.35 + 0.6 * (1 - s)) * Math.min(1, b.L / 2) * (0.8 + 0.4 * crnd()) + 0.15;
      add1(s, dir, len * 1.35);
    }
  }
  // Lit as the cone is, from above and out of it; dark deep inside it and low down, each bough a shade of its own.
  for (const c of shoots) {
    const lit = (0.3 + 0.7 * c.s ** 1.2) * (0.62 + 0.38 * c.b.u) * c.b.own * (0.92 + 0.16 * crnd());
    const col = shade([0.93, 1, 1], lit);
    c.col = [shade(col, 0.85), shade(col, 1.05)];
    c.normal = norm(add(mul(c.b.out, 0.75), [0, 0.6, 0]));
  }
  const corners = [];
  for (const c of shoots) {
    const side = norm(cross(c.up, c.face)), foot = sub(c.at, mul(c.up, c.size * 0.04));
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) corners.push(add(add(foot, mul(side, x * c.size)), mul(c.up, y * c.size)));
  }
  if (hi) {
    // The boughs in wood, near: seen in the gaps between them, dark, bare and twiggy near the trunk.
    for (const b of boughs) {
      const idx = [0, 2, 4], pts = idx.map((i) => b.pts[i]), r0 = 0.012 + 0.014 * b.L ** 0.8;
      tube(sink, bark, pts, idx.map((i) => Math.max(0.005, r0 * (1 - i / 5.2))), 3, (i, k) => shade(mix(bk, bd, 0.5 + 0.4 * hash(i, k, seed + 9)), 0.7));
    }
    for (const c of shoots) card(sink, needle, c.at, c.up, c.face, c.size, c.normal, c.col, c.square, c.flip, NEEDLE_GRID, 0.15);
  } else {
    // Far: sprays lying on the cone, facing out of it, in rows up the tree like shingles, each hanging from the row
    // above it, so the tree is a solid, layered mass of needles.
    const slope = Math.atan2(R, H - yb), size = 3.6, gap = 2.4, rows = [];
    for (let y = yb + size * 0.45; y < top - 0.4; y += gap * Math.cos(slope)) rows.push(y);
    rows.forEach((y, r) => {
      const u = (y - yb) / (H - yb), rc = crown(u), count = Math.max(3, Math.round((Math.PI * 2 * rc) / (size * 0.72)));
      for (let k = 0; k < count; k++) {
        const az = ((k + (r % 2) * 0.5) / count) * Math.PI * 2 + (crnd() - 0.5) * 0.3, out = [Math.cos(az), 0, Math.sin(az)];
        const face = norm(add(mul(out, Math.cos(slope)), [0, Math.sin(slope), 0]));
        const up = turn(norm(add(mul(out, -Math.sin(slope)), [0, Math.cos(slope), 0])), face, (crnd() - 0.5) * 0.4);
        const sz = size * (0.85 + 0.3 * crnd()), base = add(axis(y), mul(out, rc * 0.86));
        const lit = (0.55 + 0.45 * u) * (0.92 + 0.16 * crnd()), c = shade([0.93, 1, 1], lit);
        card(sink, needle, sub(base, mul(up, sz * 0.62)), up, face, sz, norm(add(mul(out, 0.75), [0, 0.6, 0])), [shade(c, 0.7), shade(c, 1.05)], FAR, crnd() < 0.5);
      }
    });
  }
  // The leader: a spike of new growth straight up, shoots crossed round it.
  for (let k = 0; k < (hi ? 3 : 2); k++) {
    const a = (k * Math.PI) / (hi ? 3 : 2), face = [Math.cos(a), 0, Math.sin(a)];
    corners.push(...card(sink, needle, axis(H - 1), [0, 1, 0], face, 1.05, [0, 1, 0], [1, 1.04, 1], k % FAR, false, NEEDLE_GRID, 0.3));
  }
  const [sx, sy] = fitOf(corners, SIZES.spruce.R, SIZES.spruce.H);
  flush(m, sink, sx, sy);
}
