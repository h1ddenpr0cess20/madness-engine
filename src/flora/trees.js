import { rngFor } from '../buildings/common.js';
import { rgb } from '../mesher.js';
import { BROAD } from '../textures/foliage.js';

/**
 * Trees grown as the kinds they are: a trunk that flares into its roots, scaffold limbs set on it as that kind sets
 * them, branches off the limbs out to the edge of the crown, and leaf cards (textures/foliage.js) on the twigs, each
 * card a spray of that tree's own leaves. The crown's outline is the kind's own: the oak's broad dome, the maple's
 * dense oval, the elm's vase, the birch's narrow, weeping spire, the spruce's cone of drooping boughs.
 *
 * A tree is grown in meters at its kind's usual size, then fitted to `SIZES` (in tiles): a game scales it from
 * there to the height and crown it wants, as the city does from the lidar. The far version (`hi` false) is the same
 * tree, its trunk and limbs in fewer faces and its leaves in a tenth as many, bigger cards, so the two match where
 * one gives way to the other.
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
function card(sink, mat, p, up, face, size, normal, col, square, flip) {
  const side = norm(cross(up, face)), h = size, w = size / 2;
  const foot = sub(p, mul(up, h * 0.04));
  const A = sub(foot, mul(side, w)), B = add(foot, mul(side, w)), C = add(B, mul(up, h)), D = add(A, mul(up, h));
  let u0 = (square % 2) * 0.5 + 0.004, u1 = u0 + 0.492;
  const v0 = Math.floor(square / 2) * 0.5 + 0.004, v1 = v0 + 0.492;
  if (flip) [u0, u1] = [u1, u0];
  // The atlas's rows run down; v up the card.
  // Its color, or a color at its foot and one at its far end (the twig's end is deeper in the crown, in shadow).
  const [lo, hi] = Array.isArray(col[0]) ? col : [col, col];
  const uv = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], normals = [normal, normal, normal, normal], colors = [lo, lo, hi, hi];
  sink.quad(mat, [A, B, C, D], uv, normals, colors);
  sink.quad(mat, [D, C, B, A], [uv[3], uv[2], uv[1], uv[0]], normals, colors);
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
    cards: 360, loCards: 36, card: 2.3, tint: [0.9, 0.94, 0.86],
    bark: { base: '#5d5044', dark: '#2c2520', light: '#7c6c5a', ridges: 'deep', moss: 0.3 },
  },
  // A sugar or Norway maple: a straight trunk carried well up into the crown, limbs rising from it in opposite
  // pairs, and a dense oval of a crown, full to its edge.
  maple: {
    H: 14, R: 4.6, base: 0.2, crown: (u) => Math.pow(Math.sin(Math.PI * (0.04 + 0.96 * u)), 0.6),
    lumpy: 0.08, lean: 0.05,
    top: 0.78, leader: true, trunkR: 0.27, flare: 0.4, lobes: 4, wobble: 0.03,
    limbs: [6, 8], limbEl: [62, 34], limbReach: 0.66, limbLift: 0.35, wander: 0.06, opposite: true,
    branches: 4, branchAngle: 0.8, branchUp: 0.2, branchReach: 0.9, branchLift: 0.2,
    twigGap: 0.5, twigAngle: 0.7, twigLift: 0.2, roll: 1.1,
    cards: 360, loCards: 36, card: 2.35, tint: [0.98, 1, 0.92],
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
    cards: 360, loCards: 36, card: 2.3, tint: [0.96, 1, 0.9],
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
    cards: 340, loCards: 32, card: 1.6, tint: [1.04, 1.07, 0.9], clump: 3,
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
    for (const [k, t] of spots.entries()) {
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
      if (level >= 2) c = mix(c, light, 0.2);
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
 * alpha-tested), `bark` of the wood. `hi` false draws the far version: trunk and limbs in a few faces, and a tenth of
 * the cards, bigger. Several variants of each, by `seed`; every third birch is a clump of three stems.
 */
export function leafy(m, { hi = true, seed = 0, form = 'oak', leaf = 'leafCard', bark = 'bark' } = {}) {
  const kind = KINDS[form] ? form : 'oak', S = KINDS[kind];
  const rnd = rngFor(seed, 29 + Object.keys(KINDS).indexOf(kind));
  const { trunks, twigs, env } = grow(S, seed, rnd);
  const sink = new Sink(), square = BROAD[kind];
  // The cards are laid with their own numbers, so the far version's are the near one's, whichever is drawn.
  const crnd = rngFor(seed, 97 + Object.keys(KINDS).indexOf(kind));

  // The wood: the trunk in close rings so its bark shows, the limbs smooth, the branches in a few faces.
  const yb = env.yb;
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
      tube(sink, bark, pts, radii, sides, barkPaint(S, pts, radii, sides, 0, seed), swell);
      continue;
    }
    const idx = hi && b.level === 1 ? b.pts.map((_, i) => i) : [0, b.pts.length - 1];
    const sides = hi ? (b.level === 1 ? (b.rad[0] > 0.07 ? 6 : 4) : 3) : 3;
    // Each starts a little back inside what it grows from, so the joint is closed.
    const pts = idx.map((i) => b.pts[i]), radii = idx.map((i) => b.rad[i]);
    const dir = norm(sub(pts[1], pts[0]));
    pts[0] = sub(pts[0], mul(dir, radii[0] * 0.8));
    radii[0] *= 1.15;
    tube(sink, bark, pts, radii, sides, barkPaint(S, pts, radii, sides, b.level, seed + b.level * 7));
  }

  // The leaves, near: a card on each twig, shaded by how deep in the crown it is; far: a tenth as many, spread
  // evenly over the crown's edge, each as big as the near ones it stands for, at their middle.
  // Each branch's cards are a clump of foliage: lit as one lump (its normals out from the clump's middle, turned
  // toward out of the crown), each clump a shade of its own, darker where it is deep in the crown and underneath,
  // so the crown reads as one mass of lumps and not as so many cards.
  const tint = S.tint, near = [], corners = [];
  const clumps = new Map();
  for (const tw of twigs) {
    const size = S.card * (0.82 + 0.36 * crnd()), roll = (crnd() - 0.5) * 2 * S.roll, flip = crnd() < 0.5;
    const c = { tw, size, face: facing(tw.dir, roll), mid: add(tw.at, mul(tw.dir, size * 0.5)), flip };
    near.push(c);
    if (!clumps.has(tw.b)) clumps.set(tw.b, []);
    clumps.get(tw.b).push(c);
  }
  for (const group of clumps.values()) {
    const mid = mul(group.reduce((s, c) => add(s, c.mid), [0, 0, 0]), 1 / group.length);
    const reach = Math.max(S.card * 0.6, ...group.map((c) => len(sub(c.mid, mid))));
    const own = 0.9 + 0.2 * crnd(), hue = (crnd() - 0.5) * 0.08;
    for (const c of group) {
      const out = env.outward(c.mid), from = sub(c.mid, mid), lump = len(from) / reach;
      const [dd, uu] = env.depth(c.mid);
      c.normal = norm(add(add(mul(out, 0.6), mul(norm(len(from) > 1e-3 ? from : out), 0.4)), [0, 0.12, 0]));
      const crown = (0.5 + 0.5 * clamp((dd - 0.25) / 0.75, 0, 1)) * (0.78 + 0.22 * uu);
      const lit = crown * (0.82 + 0.18 * clamp(lump, 0, 1)) * own;
      const t = [tint[0] * (1 + hue), tint[1], tint[2] * (1 - hue)];
      c.col = [shade(t, lit * 0.78), shade(t, lit * 1.05)];
      c.edge = dd;
    }
  }
  for (const c of near) {
    const s = c.size, side = norm(cross(c.tw.dir, c.face)), foot = sub(c.tw.at, mul(c.tw.dir, s * 0.04));
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) corners.push(add(add(foot, mul(side, x * s)), mul(c.tw.dir, y * s)));
  }
  if (hi) for (const c of near) card(sink, leaf, c.tw.at, c.tw.dir, c.face, c.size, c.normal, c.col, square, c.flip);
  else {
    // Far off, each card lies along the crown's edge, facing out of it, so the crown is full from any side.
    const pick = spread(near, S.loCards, (c) => c.mid, (c) => c.edge);
    const k = Math.sqrt(near.length / pick.length) * 0.62;
    for (const c of pick) {
      const s = c.size * k, out = env.outward(c.mid);
      let up = sub([0, 1, 0], mul(out, out[1]));
      up = len(up) < 0.2 ? across(out) : norm(turn(norm(up), out, (crnd() - 0.5) * 1.2));
      const at = sub(sub(c.mid, mul(out, s * 0.12)), mul(up, s * 0.5));
      card(sink, leaf, at, up, out, s, c.normal, c.col, square, c.flip);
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
 * A spruce (Norway, Colorado blue or white) of needle cards: a straight trunk to the top, flaring at the foot, and
 * whorls of boughs round it every half meter or so, longest near the ground, so the crown is a cone down to the
 * lawn. A bough reaches out level, sags under its own weight low on the tree and lifts toward the top, its end
 * turning up; along it lie flat sprays of needles (textures/foliage.js `'needle'`), and from it hang more, so it is
 * full seen from the side as from above. Inside, near the trunk, it is dark.
 */
export function spruce(m, { hi = true, seed = 0, needle = 'needleCard', bark = 'bark' } = {}) {
  const rnd = rngFor(seed, 41), crnd = rngFor(seed, 43);
  const H = 16 * (0.94 + 0.12 * rnd()), R = 4.8 * (0.92 + 0.16 * rnd()), yb = 0.9 + 0.4 * rnd();
  const bend = 0.85 + 0.2 * rnd(), lean = [(rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.25];
  const axis = (y) => [lean[0] * (y / H), y, lean[1] * (y / H)];
  const crown = (u) => R * Math.pow(1 - u, bend) * (u < 0.08 ? 0.86 + (1.75 * u) : 1);
  const sink = new Sink(), bk = lin('#4e4036'), bd = lin('#2e2620');

  // The trunk: thick and flared at the foot, tapering to a whip at the top.
  const ys = hi ? [-0.3, 0.4, 2.5, H * 0.45, H * 0.75, H] : [-0.3, H * 0.45, H];
  const sides = hi ? 8 : 5;
  tube(sink, bark, ys.map(axis), ys.map((y) => 0.03 + 0.3 * Math.pow(1 - clamp(y / H, 0, 1), 1.1)), sides,
    (i, k) => mix(bk, bd, ((k + i) % 2) * 0.5 + hash(i, k, seed) * 0.3),
    (i, k) => 1 + 0.35 * clamp(1 - (ys[i] + 0.3) / 1.2, 0, 1) * (0.7 + 0.3 * Math.cos(k * 2.1)));

  // The boughs: whorls up the trunk, each bough a curve out from it. All are grown for either version, so the far one
  // is the near one with fewer and bigger sprays.
  const whorls = 22, top = H - 0.7, boughs = [];
  for (let w = 0; w < whorls; w++) {
    const f = w / (whorls - 1), y = yb + (top - yb) * Math.pow(f, 0.95), u = (y - yb) / (H - yb);
    const count = 5;
    for (let k = 0; k < count; k++) {
      const az = w * 2.4 + (k / count) * Math.PI * 2 + (rnd() - 0.5) * 0.5, out = [Math.cos(az), 0, Math.sin(az)];
      const L = Math.max(0.35, crown(u) * (0.86 + 0.22 * rnd()));
      // Low down it sags; high up it lifts; its tip turns up.
      const sag = (0.32 * (1 - u) ** 1.5) * L, lift = 0.5 * u ** 1.6 * L, curl = 0.12 * L;
      const P0 = add(axis(y), mul(out, 0.1));
      const pts = [P0, add(P0, add(mul(out, L * 0.4), [0, -sag * 0.55 + lift * 0.4, 0])), add(P0, add(mul(out, L * 0.75), [0, -sag * 0.95 + lift * 0.75, 0])), add(P0, add(mul(out, L), [0, -sag + lift + curl, 0]))];
      boughs.push({ w, k, u, out, L, pts });
    }
  }
  const point = (b, s) => {
    const f = clamp(s, 0, 1) * 3, i = Math.min(2, Math.floor(f));
    return lerp(b.pts[i], b.pts[i + 1], f - i);
  };
  const light = (b, s) => {
    const o = (0.25 + 0.75 * s) * (b.L / Math.max(0.5, crown(b.u))), lit = (0.48 + 0.52 * clamp(o, 0, 1)) * (0.8 + 0.2 * b.u);
    return shade([0.93, 1, 1], lit * (0.92 + 0.16 * crnd()));
  };
  const normalOf = (b) => norm([b.out[0], 0.6, b.out[2]]);
  /** A spray from `s0` of the way along a bough, reaching along `up`, facing `face`. */
  const spray = (into, b, s0, up, face, size, s1) => {
    const c = light(b, s1 ?? s0);
    return card(into, needle, point(b, s0), up, face, size, normalOf(b), [shade(c, 0.78), shade(c, 1.08)], Math.floor(crnd() * 4), crnd() < 0.5);
  };
  // The cone: sprays lying on it, facing out of it, in rows up the tree like shingles, each hanging from the row above
  // it, so the tree is a solid, layered mass of needles; near, more and smaller, far, fewer and bigger.
  const slope = Math.atan2(R, H - yb), cone = (size, gap) => {
    const rows = [];
    for (let y = yb + size * 0.45; y < top - 0.4; y += gap * Math.cos(slope)) rows.push(y);
    rows.forEach((y, r) => {
      const u = (y - yb) / (H - yb), rc = crown(u), count = Math.max(3, Math.round((Math.PI * 2 * rc) / (size * 0.72)));
      for (let k = 0; k < count; k++) {
        const az = ((k + (r % 2) * 0.5) / count) * Math.PI * 2 + (crnd() - 0.5) * 0.3, out = [Math.cos(az), 0, Math.sin(az)];
        const face = norm(add(mul(out, Math.cos(slope)), [0, Math.sin(slope), 0]));
        const up = turn(norm(add(mul(out, -Math.sin(slope)), [0, Math.cos(slope), 0])), face, (crnd() - 0.5) * 0.4);
        const sz = size * (0.85 + 0.3 * crnd()), base = add(axis(y), mul(out, rc * 0.86));
        const c = light({ L: rc, u }, 0.9);
        card(sink, needle, sub(base, mul(up, sz * 0.62)), up, face, sz, normalOf({ out }), [shade(c, 0.7), shade(c, 1.08)], Math.floor(crnd() * 4), crnd() < 0.5);
      }
    });
  };
  // The boughs, near: a level spray over each one's outer part, its tip past the cone, and on a long low one a
  // second nearer the trunk, so the tiers stand out from the cone and the outline is ragged with their ends.
  const corners = [], near = hi ? sink : new Sink();
  for (const b of boughs) {
    const dir = norm(sub(b.pts[3], b.pts[0])), tip = norm(sub(b.pts[3], b.pts[1]));
    if (b.L > 2.2) corners.push(...spray(near, b, 0.1, dir, facing(dir, (crnd() - 0.5) * 0.6), b.L * 0.5, 0.3));
    const s0 = b.L > 2.2 ? 0.5 : 0.2;
    corners.push(...spray(near, b, s0, tip, facing(tip, (crnd() - 0.5) * 0.7), b.L * (1.05 - s0) + 0.3, 0.85));
  }
  if (hi) cone(2.1, 1.25);
  else cone(3.6, 2.4);
  // The leader: a spike of new growth straight up, sprays crossed round it.
  for (let k = 0; k < (hi ? 3 : 2); k++) {
    const a = (k * Math.PI) / (hi ? 3 : 2), face = [Math.cos(a), 0, Math.sin(a)];
    corners.push(...card(sink, needle, axis(H - 1.1), [0, 1, 0], face, 1.15, [0, 1, 0], [1, 1.04, 1], k, false));
  }
  const [sx, sy] = fitOf(corners, SIZES.spruce.R, SIZES.spruce.H);
  flush(m, sink, sx, sy);
}
