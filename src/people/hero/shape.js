import { Skeleton } from '../../models/rig.js';

/**
 * Sliders that were not sculpted in Blender: each a field over the body at rest, which says how far a point there goes. Whatever is worn
 * lies in the same field as the skin under it, so clothes, gear, hair and beard go with it as they do with the sculpted ones.
 */

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (x) => Math.exp(-x * x);
const EVEN = [-1, 1, 0], MORE = [0, 1, 0];

/** The sliders a field makes: [least, most, as he is]. */
export const SHAPES = Object.freeze({
  'Neck size': EVEN, 'Arm size': EVEN, 'Leg size': EVEN, Chest: EVEN, Belly: [-0.5, 1, 0], Glutes: EVEN,
  Forehead: EVEN, Cheeks: EVEN, 'Eye tilt': EVEN, 'Nose length': EVEN, 'Upper lip': EVEN, 'Lower lip': EVEN,
  'Ear size': [-0.6, 1, 0], 'Ear angle': [-0.4, 1, 0], 'Ear point': MORE, 'Brow thickness': EVEN,
});
/** Those the skeleton makes: how much bigger a bone, and all that hangs on it, is at 1. */
export const SIZES = Object.freeze({ 'Head size': [['head'], 0.1], Hands: [['handL', 'handR'], 0.14] });
export const SHAPE_LIMITS = Object.freeze({ ...SHAPES, ...Object.fromEntries(Object.keys(SIZES).map((k) => [k, EVEN])) });

/** Where things are on the figure whose `rig` this is, at rest. */
export function landmarks(rig) {
  const skeleton = new Skeleton(rig), at = (n) => skeleton.pivots[skeleton.index.get(n)];
  const eye = at('eyeL'), lip = at('lipUpper');
  return {
    eye, lip, neck: at('neck'), head: at('head'), s: (eye[1] - lip[1]) / 0.0765, tall: eye[1] / 0.942,
    limbs: { 'Arm size': limb(skeleton, ['arm', 'fore', 'hand']), 'Leg size': limb(skeleton, ['thigh', 'shin', 'foot']) },
  };
}

function limb({ index, pivots }, [upper, lower, end]) {
  const line = [upper, lower, end].map((n) => pivots[index.get(n + 'L')]);
  return { line, upper: new Set(['L', 'R'].map((S) => index.get(upper + S))), lower: new Set(['L', 'R'].map((S) => index.get(lower + S))) };
}

/** A limb grows out from the line of its bones, as far as it hangs on them, and not at its ends. */
function girth({ line: [a, b, c], upper, lower }, much) {
  return (x, y, z, bones) => {
    let u = 0, l = 0;
    for (let k = 0; k < 4; k++) { if (upper.has(bones.skinIndex[bones.at + k])) u += bones.skinWeight[bones.at + k]; else if (lower.has(bones.skinIndex[bones.at + k])) l += bones.skinWeight[bones.at + k]; }
    if (u + l < 0.01) return null;
    const [from, to] = y > b[1] ? [a, b] : [b, c], t = (y - from[1]) / (to[1] - from[1]), k = much * (u + l) * smooth(-0.02, 0.3 * (a[1] - b[1]), a[1] - y) * smooth(0, 0.09, y - c[1]);
    return [k * (x - from[0] - t * (to[0] - from[0])), 0, k * (z - from[2] - t * (to[2] - from[2]))];
  };
}

/**
 * The fields, for the figure these `marks` are of: { [slider]: { low, high, way } }, `way(x, y, z, bones)` how far a point of the left side goes at 1 (x is
 * outward), and nothing of it outside the box from `low` to `high`.
 */
function fields({ eye: [ex, ey, ez], lip: [, ly, lz], neck, head, s, tall, limbs }) {
  // An ear stands out from the side of the head: how much of a point is its own.
  const ear = (x, y, z) => smooth(0.0785, 0.0845, x) * smooth(-0.064, -0.05, y - ey) * (1 - smooth(0.02, 0.03, y - ey)) * smooth(0.002, 0.016, z) * (1 - smooth(0.064, 0.076, z));
  const ears = { low: [0.07, ey - 0.07, -0.005], high: [0.12, ey + 0.035, 0.08] };
  const front = (low, high) => ({ low: [0, low, ez - 0.05], high: [0.09, high, 0.3] });
  const body = (low, high) => ({ low: [0, low, -0.4], high: [0.6, high, 0.5] });
  const lipAt = (y, tallness, much, down) => (x, py, z) => { const k = much * bell(x / (0.018 * s)) * bell((py - y) / tallness) * smooth(lz - 0.028, lz - 0.012, z); return [0, down * k, k]; };
  return {
    'Neck size': { ...body(neck[1] - 0.09, ly + 0.02), way(x, y, z) {
      const t = (y - neck[1]) / (head[1] - neck[1]), dz = z - neck[2] - t * (head[2] - neck[2]), r = Math.hypot(x, dz);
      const k = 0.2 * smooth(-0.085, 0, y - neck[1]) * (1 - smooth(ly - 0.03, ly + 0.012, y)) * (1 - smooth(0.076, 0.105, r));
      return [k * x, 0, k * dz];
    } },
    'Arm size': { ...body(limbs['Arm size'].line[2][1] - 0.02, 2), way: girth(limbs['Arm size'], 0.2) },
    'Leg size': { ...body(0, limbs['Leg size'].line[0][1] + 0.1), way: girth(limbs['Leg size'], 0.16) },
    Chest: { ...body(0.62 * tall, 0.84 * tall), way: (x, y, z) => [0, 0, 0.022 * bell((y - 0.74 * tall) / 0.075) * bell((x - 0.07) / 0.075) * smooth(0.02, 0.11, z)] },
    Belly: { ...body(0.48 * tall, 0.74 * tall), way(x, y, z) {
      const k = bell((y - 0.6 * tall) / 0.095);
      return [0.022 * k * smooth(0.04, 0.13, x) * (1 - smooth(0.17, 0.22, x)), 0, 0.06 * k * bell(x / 0.125) * smooth(0, 0.12, z)];
    } },
    Glutes: { ...body(0.4 * tall, 0.6 * tall), way: (x, y, z) => [0, 0, -0.026 * bell((y - 0.505 * tall) / 0.065) * bell((x - 0.075) / 0.07) * smooth(-0.005, -0.07, z)] },
    Forehead: { low: [0, ey, -0.3], high: [0.2, ey + 0.4, 0.4], way: (x, y) => [0, 0.011 * smooth(ey + 0.022, ey + 0.085, y), 0] },
    Cheeks: { ...front(ly - 0.05, ey), way(x, y, z) { const k = 0.0075 * bell((x - 0.047 * s) / 0.02) * bell((y - ly - 0.02 * s) / 0.025) * smooth(ez - 0.05, ez - 0.02, z); return [0.7 * k, 0, 0.6 * k]; } },
    // (Turned about the eye, so that the lids stay on it.)
    'Eye tilt': { ...front(ey - 0.06, ey + 0.06), way(x, y, z) { const dx = x - ex, dy = y - ey, k = 0.2 * bell(Math.hypot(dx, dy) / 0.027) * smooth(ez - 0.012, ez, z); return [-k * dy, k * dx, 0]; } },
    'Nose length': { ...front(ly, ey), way: (x, y, z) => [0, -0.0075 * smooth(ey - 0.008, ly + 0.034 * s, y) * smooth(ly + 0.006, ly + 0.026, y) * bell(x / 0.021) * smooth(ez + 0.012, ez + 0.026, z), 0] },
    'Upper lip': { ...front(ly - 0.03, ly + 0.03), way: lipAt(ly + 0.0065 * s, 0.0062, 0.0036, 0.35) },
    'Lower lip': { ...front(ly - 0.04, ly + 0.02), way: lipAt(ly - 0.0085 * s, 0.0068, 0.0042, -0.35) },
    'Ear size': { ...ears, way(x, y, z) { const k = 0.32 * ear(x, y, z); return [k * (x - 0.076), k * (y - ey + 0.02), k * (z - 0.05)]; } },
    'Ear angle': { ...ears, way(x, y, z) { const k = ear(x, y, z) * Math.max(0, 0.06 - z); return [0.5 * k, 0, 0.1 * k]; } },
    'Ear point': { ...ears, way(x, y, z) { const k = ear(x, y, z) * smooth(ey - 0.022, ey + 0.012, y) * bell((z - 0.036) / 0.016); return [0.003 * k, 0.026 * k, -0.009 * k]; } },
  };
}

/** The brows grow wider about the line they run along. The lashes, under them, are let be. */
function browed({ position }, { eye: [, ey], s }) {
  const over = ey + 0.008 * s, wide = 0.004, at = new Map(), key = (x) => Math.round(x / wide);
  for (let i = 0; i < position.length; i += 3) if (position[i + 1] > over) { const k = key(position[i]), a = at.get(k) ?? [0, 0]; a[0] += position[i + 1]; a[1]++; at.set(k, a); }
  const middle = (x) => { let y = 0, all = 0; for (let k = key(x) - 2; k <= key(x) + 2; k++) { const a = at.get(k); if (!a) continue; const w = Math.exp(-(((x / wide - k) / 1.2) ** 2)) * Math.min(a[1], 40); y += w * a[0] / a[1]; all += w; } return y / all; };
  return (x, y) => (y > over ? 0.55 * (y - middle(x)) : 0);
}

const NONE = [new Uint32Array(0), new Float32Array(0), new Float32Array(0)];
const STEP = 0.0005;

/**
 * What the fields do to one surface, `rest` as it was baked: `of(slider)`, the points it moves, how far, and how their normals turn, at 1. `marks` are its figure's
 * `landmarks`; `brows`, that these are the brows and lashes.
 */
export function shaped(rest, marks, brows = false) {
  const position = rest.position.slice(), normal = rest.normal.slice(), made = new Map(), all = marks.fields ??= fields(marks);
  function make(key) {
    const ids = [], dp = [], dn = [];
    if (key === 'Brow thickness') {
      if (!brows) return NONE;
      const way = browed({ position }, marks);
      for (let v = 0; v < position.length / 3; v++) { const d = way(position[3 * v], position[3 * v + 1]); if (d) { ids.push(v); dp.push(0, d, 0); dn.push(0, 0, 0); } }
    } else {
      const { low, high, way } = all[key], bones = { skinIndex: rest.skinIndex, skinWeight: rest.skinWeight, at: 0 };
      for (let v = 0; v < position.length / 3; v++) {
        const side = position[3 * v] < 0 ? -1 : 1, p = [side * position[3 * v], position[3 * v + 1], position[3 * v + 2]];
        if (p.some((c, i) => c < low[i] || c > high[i])) continue;
        bones.at = 4 * v;
        const d = way(...p, bones);
        if (!d || Math.hypot(...d) < 2e-6) continue;
        // How the field changes about the point is how a surface there is turned.
        const n = [side * normal[3 * v], normal[3 * v + 1], normal[3 * v + 2]], turn = [0, 0, 0];
        for (let c = 0; c < 3; c++) {
          const q = p.slice(); q[c] += STEP;
          const e = way(...q, bones) ?? d;
          for (let i = 0; i < 3; i++) turn[c] -= n[i] * (e[i] - d[i]) / STEP;
        }
        // (Where a field ends sharply, as at the root of an ear, it would turn it right over.)
        const most = Math.max(1, Math.hypot(...turn) / 0.35);
        for (let i = 0; i < 3; i++) turn[i] /= most;
        ids.push(v); dp.push(side * d[0], d[1], d[2]); dn.push(side * turn[0], turn[1], turn[2]);
      }
    }
    return ids.length ? [Uint32Array.from(ids), Float32Array.from(dp), Float32Array.from(dn)] : NONE;
  }
  const of = (key) => { if (!made.has(key)) made.set(key, make(key)); return made.get(key); };
  return { of, moves: (key) => Object.hasOwn(SHAPES, key) && of(key)[0].length > 0 };
}
