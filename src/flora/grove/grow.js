/**
 * How the grove's trees grow: a skeleton of limbs, each a chain of points, grown step by step (bending to the
 * light, sagging under its own weight, wandering), branching by each kind's habit; thickened by the pipe model
 * (a limb carries as much wood as all that grows beyond it: its section the sum of theirs); then skinned in bark
 * (tubes, round every limb, children starting inside their parents) and clothed in foliage cards where its twigs
 * end.
 *
 * Everything here is plain arrays, in meters, the tree's foot at the origin, y up: the same in node and the page.
 */

import { random } from './paint.js';

// ———————————————————————————————————————————————— vectors

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const UP = [0, 1, 0];

/** `v` turned by `angle` round the unit axis `k`. */
function rotate(v, k, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), kv = cross(k, v), d = dot(k, v) * (1 - c);
  return [v[0] * c + kv[0] * s + k[0] * d, v[1] * c + kv[1] * s + k[1] * d, v[2] * c + kv[2] * s + k[2] * d];
}

/** A unit vector square to the unit vector `d`. */
function perp(d) {
  const a = Math.abs(d[1]) < 0.9 ? UP : [1, 0, 0];
  return norm(cross(d, a));
}

/** The horizontal direction of `d` (or of `fallback` if `d` is upright). */
function flat(d, fallback = [1, 0, 0]) {
  const h = [d[0], 0, d[2]];
  return length(h) > 1e-4 ? norm(h) : fallback;
}

/** A random unit vector. */
function anyway(rnd) {
  const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), z, r * Math.sin(a)];
}

// ———————————————————————————————————————————————— the skeleton

/**
 * A tree being grown: its limbs, each a chain of nodes (`p` where, `d` which way, `kids` the limbs that leave it).
 */
export class Skeleton {
  constructor(seed) {
    this.rnd = random(seed);
    this.limbs = [];
    /** Limbs that carry no foliage and are not thickened by what they carry: roots, hanging aerial roots. */
    this.extra = [];
    /** Where foliage goes: `{ node, limb, kind }`. */
    this.tufts = [];
  }

  /**
   * Grows a limb from `from` (a node, or a point) along `dir`, `len` long in steps of about `step`:
   *   up(t)     how hard it turns toward the sky at each place along it (t 0 to 1; negative: it sags),
   *   out       how hard it turns away from the trunk (outward and level),
   *   wander    how much it wanders (radians a meter, smoothed so it bends rather than kinks),
   *   level     its order (0 the trunk), `extra` if it is a root.
   */
  grow(from, dir, len, { step = 0.3, up = () => 0, out = 0, wander = 0.2, level = 0, extra = false, center = [0, 0, 0] } = {}) {
    const { rnd } = this;
    const parent = from && from.p ? from : null;
    let p = parent ? parent.p : from, d = norm(dir);
    const n = Math.max(2, Math.round(len / step)), h = len / n;
    const nodes = [{ p, d, kids: [], t: 0 }];
    let drift = perp(d);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      // The wandering: a direction square to the limb that itself turns slowly.
      drift = norm(add(mul(drift, 0.75), mul(anyway(rnd), 0.45)));
      drift = norm(sub(drift, mul(d, dot(drift, d))));
      const away = flat(sub(p, center), flat(d));
      d = norm(add(add(d, mul(drift, wander * h)), add(mul(UP, up(t) * h), mul(away, out * h))));
      p = add(p, mul(d, h));
      nodes.push({ p, d, kids: [], t });
    }
    const limb = { nodes, level, length: len, parent, extra };
    if (parent) parent.kids.push(limb);
    (extra ? this.extra : this.limbs).push(limb);
    return limb;
  }

  /** The node nearest `t` (0 to 1) along `limb`. */
  at(limb, t) { return limb.nodes[Math.round(clamp(t) * (limb.nodes.length - 1))]; }

  /**
   * The direction of a branch leaving `node` of a limb: `angle` from the limb, turned `azimuth` round it from a
   * reference square to it (the side toward which the limb would fall), then pulled toward level by `level` (0 to 1).
   */
  branch(node, angle, azimuth, level = 0) {
    const d = node.d, side0 = perp(d);
    // The reference: square to the limb and as near level as can be, so azimuth 0 and pi are its sides.
    const lv = cross(d, UP), side = length(lv) > 0.05 ? norm(lv) : side0;
    const axis = rotate(side, d, azimuth);
    const k = norm(cross(d, axis));
    let b = rotate(d, k, angle);
    if (level > 0) b = norm([b[0], b[1] * (1 - level), b[2]]);
    return b;
  }

  /** Marks the end of `limb` (or a node of it) for foliage of `kind`. */
  tuft(limb, node = limb.nodes.at(-1), kind = 0) { this.tufts.push({ node, limb, kind }); }
}

// ———————————————————————————————————————————————— thickening

/**
 * Gives every node a radius by the pipe model: what it carries (its tufts, and all beyond it) to the power
 * 1/`exponent`, scaled so the trunk's foot is `base` thick, never thinner than `least`; a limb tapers a little
 * more along its length (`taper`), and its foot flares into its parent.
 */
export function thicken(sk, { base, exponent = 2.4, least = 0.006, taper = 0.18, tip = 1 } = {}) {
  const load = new Map();
  for (const t of sk.tufts) t.node.load = (t.node.load ?? 0) + tip;
  const carried = (limb) => {
    if (load.has(limb)) return load.get(limb);
    let sum = 0;
    for (let i = limb.nodes.length - 1; i >= 0; i--) {
      const node = limb.nodes[i];
      sum += node.load ?? 0;
      for (const kid of node.kids) if (!kid.extra) sum += carried(kid);
      node.w = sum;
    }
    load.set(limb, sum);
    return sum;
  };
  const trunk = sk.limbs[0];
  const total = carried(trunk);
  for (const limb of sk.limbs) carried(limb);
  const k = base / Math.pow(Math.max(total, 1e-6), 1 / exponent);
  for (const limb of sk.limbs) {
    for (const node of limb.nodes) {
      const along = 1 + taper * (1 - node.t);
      node.r = Math.max(least, k * Math.pow(Math.max(node.w, tip * 0.5), 1 / exponent) * along / (1 + taper));
    }
  }
}

// ———————————————————————————————————————————————— bark

/**
 * The bark: a tube round every limb, `sides` round by its thickness, its rings at its nodes; its texture `tile`
 * meters a repeat, round it a whole number of times and up it by the length, so its texels stay square.
 * `flare(node, angle, limb)` swells it at a place and a side (the root flare, a banyan's fluted trunk): a factor.
 * Each corner's color darkens it where little sky reaches: low, inside the crown, in a crotch.
 */
export function bark(sk, { tile = 0.6, flare = null, shade = null, sidesFor = defaultSides } = {}) {
  const pos = [], nrm = [], uv = [], col = [], idx = [];
  const all = [...sk.limbs, ...sk.extra];
  for (const limb of all) {
    const nodes = limb.nodes;
    if (nodes.length < 2) continue;
    const r0 = limb.r0 ?? nodes[0].r;
    const sides = sidesFor(r0, limb);
    const around = Math.max(1, Math.round((2 * Math.PI * r0) / tile));
    // Frames carried along the limb without twisting.
    let n = perp(nodes[0].d);
    let v = 0;
    const base = pos.length / 3;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const prev = nodes[Math.max(0, i - 1)], next = nodes[Math.min(nodes.length - 1, i + 1)];
      const t = norm(sub(next.p, prev.p));
      n = norm(sub(n, mul(t, dot(n, t))));
      const b = cross(t, n);
      if (i > 0) v += length(sub(node.p, nodes[i - 1].p)) / tile;
      const r = node.r;
      const dark = shade ? shade(node, limb) : 1;
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const radial = add(mul(n, Math.cos(a)), mul(b, Math.sin(a)));
        const f = flare ? flare(node, a, limb, radial) : 1;
        const p = add(node.p, mul(radial, r * f));
        pos.push(p[0], p[1], p[2]);
        nrm.push(radial[0], radial[1], radial[2]);
        uv.push((s / sides) * around, v);
        col.push(dark, dark, dark);
      }
      if (i > 0) {
        const r1 = base + (i - 1) * (sides + 1), r2 = base + i * (sides + 1);
        for (let s = 0; s < sides; s++) idx.push(r1 + s, r1 + s + 1, r2 + s + 1, r1 + s, r2 + s + 1, r2 + s);
      }
    }
  }
  return { position: pos, normal: nrm, uv, color: col, index: idx };
}

function defaultSides(r) {
  return Math.max(5, Math.min(22, Math.round(r * 70 + 4)));
}

// ———————————————————————————————————————————————— foliage

/**
 * The foliage: cards (alpha-tested pictures of a sprig, a tuft of needles, a spray of flowers) from the atlas,
 * each a strip of `segments` quads bent along its length, both faces (one each way round, so no face is drawn from
 * behind). Each card's normals lean from the card's face toward the crown's outside (and its clump's), so the
 * crown is lit as a whole rather than card by card; its color darkens toward the crown's heart and its foot.
 */
export class Foliage {
  constructor(grid = 2) {
    this.grid = grid;
    this.cards = [];
  }

  /**
   * A card: its foot at `at`, reaching `along` (unit) `h` meters, `w` wide, its face toward `facing` (made square
   * to `along`), the picture in atlas square `square`, bent by `bend` (meters its tip falls back along -facing
   * and down), its clump (`center`, `radius`) for its light.
   */
  card(at, along, facing, h, w, square, { bend = 0, droop = 0, clump = null, tint = 1, segments = 2 } = {}) {
    const a = norm(along);
    let f = sub(facing, mul(a, dot(facing, a)));
    if (length(f) < 1e-4) f = perp(a);
    f = norm(f);
    this.cards.push({ at, a, f, h, w, square, bend, droop, clump, tint, segments });
  }

  /** The cards as arrays: lit toward `crown` (`center`, `radii` [x, y, z]) as `wrap` (0 by each card's face, 1 by the crown). */
  build({ crown, wrap = 0.85, clumpWrap = 0.5, depth = 0.42, low = 0.2, jitter = 0.08, seed = 1 } = {}) {
    const rnd = random(seed);
    const pos = [], nrm = [], uv = [], col = [], idx = [];
    const g = this.grid, cell = 1 / g;
    const toCrown = (p) => {
      const q = sub(p, crown.center);
      return [q[0] / crown.radii[0], q[1] / crown.radii[1], q[2] / crown.radii[2]];
    };
    for (const c of this.cards) {
      const side = norm(cross(c.a, c.f));
      const qx = c.square % g, qy = Math.floor(c.square / g);
      // The square's foot is at the bottom of its picture: rows run down the atlas, v down with them.
      const u0 = qx * cell, u1 = u0 + cell, vFoot = (qy + 1) * cell, vTop = qy * cell;
      const segs = c.segments;
      const pts = [];
      for (let k = 0; k <= segs; k++) {
        const t = k / segs;
        // Bent: the card curves back from its face, and droops.
        const p = add(add(c.at, mul(c.a, c.h * t)), add(mul(c.f, -c.bend * t * t), mul(UP, -c.droop * t * t)));
        pts.push(p);
      }
      // The light: from the crown's outside at the card's middle.
      const mid = pts[Math.floor(segs / 2)];
      const e = toCrown(mid), el = length(e);
      const crownN = norm([e[0] / crown.radii[0], e[1] / crown.radii[1], e[2] / crown.radii[2]]);
      let towards = crownN;
      let inClump = 1;
      if (c.clump) {
        const q = sub(mid, c.clump.center), ql = length(q);
        towards = norm(add(mul(crownN, 1 - clumpWrap), mul(norm(q), clumpWrap)));
        inClump = smooth(0.1, 1, ql / c.clump.radius);
      }
      // Darker inside the crown and its clump, and below.
      const heart = 1 - depth * (1 - smooth(0.25, 1.0, el)) - 0.25 * (1 - inClump);
      const under = 1 - low * smooth(0.2, -0.9, e[1]);
      const tone = c.tint * (1 - jitter + 2 * jitter * rnd());
      const dark = clamp(heart * under * tone, 0.12, 1.2);
      for (const facing of [1, -1]) {
        const face = mul(c.f, facing);
        let n = norm(add(mul(face, 1 - wrap), mul(towards, wrap)));
        // Never turned right away from the side that shows: seen from behind its light, a card would take the sky's
        // glancing gloss and go pale.
        const lean = dot(n, face);
        if (lean < 0.3) n = norm(add(n, mul(face, 0.3 - lean)));
        const base = pos.length / 3;
        for (let k = 0; k <= segs; k++) {
          const t = k / segs, v = vFoot + (vTop - vFoot) * t;
          for (const s of [-0.5, 0.5]) {
            const p = add(pts[k], mul(side, s * c.w));
            pos.push(p[0], p[1], p[2]);
            nrm.push(n[0], n[1], n[2]);
            // Seen from its back, the picture is mirrored, as it should be.
            uv.push(s < 0 ? u0 : u1, v);
            col.push(dark, dark, dark);
          }
        }
        for (let k = 0; k < segs; k++) {
          const a = base + k * 2, b = a + 1, cc = a + 2, d = a + 3;
          // Wound so the face toward `face` is the front.
          if (facing > 0) idx.push(a, b, cc, b, d, cc);
          else idx.push(a, cc, b, b, cc, d);
        }
      }
    }
    return { position: pos, normal: nrm, uv, color: col, index: idx };
  }
}

export { add, sub, mul, dot, cross, length, norm, lerp, rotate, perp, flat, anyway, clamp, smooth, UP };
