/**
 * What a shonen figure can have on its feet in place of what it was modeled in (shonen.js's `setLook({ shoes })`): skate shoes, low
 * and broad, with a flat rubber sole, a stitched toe, a padded tongue and laces.
 *
 * They are laid out here on the fighter's left foot, in millimeters, and fitted to whoever wears them by the box round the soles that
 * figure was modeled with; each point goes with the bones as the nearest of the shoe it replaces does.
 */
import { calm, carriedBy, normalsOf, sheet } from './tracksuit.js';

/** The shoes there are: a figure's `own`, or skate shoes. */
export const SHONEN_SHOES = Object.freeze(['own', 'skate']);
/** The parts of the shoes the figures were modeled in: what others are worn instead of. */
export const OWN_SHOES = new Set(['slippers', 'midsole', 'outsole', 'heel counter', 'heel stripe']);

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const through = (list, x, c) => { let i = 1; while (i < list.length - 1 && list[i][0] < x) i++; const [p, q] = [list[i - 1], list[i]]; return mix(p[c], q[c], ease(p[0], q[0], x)); };

// The box round the fighter's own left sole ([lowest, highest]), which these are drawn to stand in.
const SOLE = [[45, 1, -90], [168, 19, 175]];
// The last, along the foot from the heel (z): how far it reaches to the outside and to the inside of its middle line, and that line's x.
const LAST = [[-84, 0, 0, 100], [-80, 17, 17, 100], [-66, 31, 30, 100], [-40, 35, 33, 100], [0, 36, 32, 102], [40, 42, 38, 105], [84, 49, 45, 108], [118, 48, 44, 108], [142, 40, 39, 106], [158, 27, 28, 104], [166, 14, 15, 103], [169, 0, 0, 102]];
// How high the wall of the sole stands, and the collar round the ankle: where its middle is, and half its length and its width.
const RIM = 25, COLLAR = [-22, 47, 33];

/** The edge of the sole at `g` round it from the toe (radians, toward the outside), `out` beyond it: [x, z]. */
function edge(g, out = 0) {
  const c = Math.cos(g), z = mix(-84, 169, (1 + Math.sign(c) * Math.abs(c) ** 0.72) / 2), wide = through(LAST, z, Math.sin(g) > 0 ? 1 : 2);
  const x = through(LAST, z, 3), n = [Math.sin(g) * 0.9, c], l = Math.hypot(...n);
  return [x + Math.sign(Math.sin(g)) * wide + (n[0] / l) * out, z + (n[1] / l) * out];
}
/** A point of the upper: `g` round it, `t` up from the sole (0) to the ridge or the collar (1). */
function upper(g, t, lift = 0) {
  const [ex, ez] = edge(g, -1.5), up = Math.sin((t * Math.PI) / 2);
  // (Drawn in over the foot to a point on its middle, before the ankle; round the ankle, in to the collar.)
  const front = ease(0.10, 0.80, Math.cos(g)), cx = 100 + Math.sin(g) * COLLAR[2] * 0.86, cz = COLLAR[0] + 6 + Math.cos(g) * COLLAR[1] * 0.92;
  const mid = through(LAST, ez, 3), vamp = [mix(mid, 100, 0.4) + Math.sin(g) * 17, Math.max(38, mix(ez, 40, t ** 1.7))];
  const inward = 1 - Math.cos((t * Math.PI) / 2), x = mix(ex, mix(cx, vamp[0], front), inward), z = mix(ez, mix(cz, vamp[1], front), inward);
  const top = mix(80 + 5 * Math.cos(g), 90, front), y = mix(RIM - 4, top, mix(up, t, 0.35 * front));
  const n = [Math.sin(g) * Math.cos((t * Math.PI) / 2), up * 0.8, Math.cos(g) * Math.cos((t * Math.PI) / 2)], l = Math.hypot(...n) || 1;
  return [x + (n[0] / l) * lift, y + (n[1] / l) * lift, z + (n[2] / l) * lift];
}

/** Skate shoes for a figure whose own parts are `parts` (decoded, by name). */
export function cobble(parts) {
  const made = new Map(), away = (p) => [p[0] - 100, p[1] - 30, (p[2] - 20) * 0.35];
  const add = (name, material, piece, soft = false) => { if (!made.has(name)) made.set(name, { name, material, soft, pieces: [] }); made.get(name).pieces.push(piece); };
  const ROUND = 56, ring = (j) => (j / ROUND) * TAU;

  // The sole: flat under him, its wall straight up and a little out, turned over at the top; a line run round it.
  const WALL = [[0, -14], [0, -3], [3, 1.2], [12, 1.8], [22, 1.6], [26.5, 0.4], [27, -4]];
  add('shoe soles', 'rubber', sheet(WALL.length + 1, ROUND, (i, j) => { if (!i) return [102, 0.6, 42]; const [y, o] = WALL[i - 1], toe = ease(0.75, 1, Math.cos(ring(j))), [x, z] = edge(ring(j), o); return [x, y + 0.6 + toe * 5 * ease(4, 26, y) + ease(0.8, 1, Math.cos(ring(j))) * 3 * (y < 4 ? 1 : 0), z]; }, true, (p, i) => (i < 2 ? [0, -1, 0] : away(p))));
  add('shoe lines', 'gi', sheet(3, ROUND, (i, j) => { const [x, z] = edge(ring(j), [1.9, 2.6, 1.9][i]), toe = ease(0.75, 1, Math.cos(ring(j))); return [x, 16.4 + i * 1.3 + toe * 4, z]; }, true, away));
  // The upper, all of a piece, its collar rolled in round the ankle.
  const UP = 13;
  add('shoes', 'boots', sheet(UP + 4, ROUND, (i, j) => {
    const g = ring(j);
    if (i <= UP) return upper(g, i / UP);
    const p = upper(g, 1), [d, r] = [[2.5, 0.96], [1, 0.90], [-14, 0.86]][i - UP - 1];
    return [100 + (p[0] - 100) * r, p[1] + d, -12 + (p[2] + 12) * r];
  }, true, (p, i) => (i > UP ? [0, 1, 0] : away(p))), true);
  // The tongue: a thick pad standing up out of the throat.
  add('shoe tongues', 'boots', sheet(11, 14, (i, j) => {
    const t = i / 10, g = (j / 14) * TAU, z = mix(66, 24, t) + 6 * t * t, y = mix(66, 121, t ** 0.9), w = mix(16, 23, ease(0, 0.6, t)) * (i === 10 ? 0.72 : 1), d = (i === 10 ? 2.5 : 5.5);
    return [100 + Math.cos(g) * w, y + Math.sin(g) * d * 0.55 - Math.cos(g) ** 2 * 3, z + Math.sin(g) * d + 1.5 - Math.cos(g) ** 2 * 5];
  }, true, (p, i, j) => [Math.cos((j / 14) * TAU), Math.sin((j / 14) * TAU) * 0.5, Math.sin((j / 14) * TAU)]));

  /** A cord through `path` (mm), `r` across and `flat` of that through. */
  const cord = (path, r, flat = 0.55, around = 6) => sheet(path.length, around, (i, j) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], d = b.map((v, q) => v - a[q]), l = Math.hypot(...d) || 1, t = d.map((v) => v / l);
    const up = [0, 0.75, 0.66], s = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], m = Math.hypot(...s) || 1, side = s.map((v) => v / m), n = [side[1] * t[2] - side[2] * t[1], side[2] * t[0] - side[0] * t[2], side[0] * t[1] - side[1] * t[0]], g = (j / around) * TAU;
    return path[i].map((v, q) => v + (side[q] * Math.cos(g) + n[q] * Math.sin(g) * flat) * r);
  }, true, (p, i) => p.map((v, q) => v - path[i][q]));
  /** A smooth curve through `path`, `steps` points to each length of it. */
  const curve = (path, steps) => path.slice(1).flatMap((b, i) => {
    const a = path[i], before = path[i - 1] ?? a.map((v, q) => 2 * v - b[q]), after = path[i + 2] ?? b.map((v, q) => 2 * v - a[q]);
    return Array.from({ length: steps + (i === path.length - 2 ? 1 : 0) }, (_, k) => { const t = k / steps; return a.map((v, q) => v + 0.5 * t * (b[q] - before[q] + t * (2 * before[q] - 5 * v + 4 * b[q] - after[q] + t * (3 * v - 3 * b[q] + after[q] - before[q])))); });
  });
  // Laces: five bars over the tongue from eyelet to eyelet, and a bow.
  for (let i = 0; i < 5; i++) {
    const t = i / 4, z = mix(80, 42, t), y = mix(70, 98, t), w = mix(18, 23, t);
    add('laces', 'ivory', cord(Array.from({ length: 9 }, (_, j) => { const u = j / 4 - 1; return [100 + u * w, y + 3.6 - 5.5 * u * u, z + 2.2 - 3 * u * u + (i % 2 ? 1 : -1) * u * 1.6]; }), 2.3));
  }
  for (const m of [1, -1]) {
    const loop = [[0, 0, 0], [9, 5, 5], [21, 4, 8], [27, -4, 9], [19, -7, 9], [7, -2, 5], [0, 0, 1]], end = [[0, 0, 1], [7, -7, 8], [12, -18, 14], [19, -27, 17]];
    for (const p of [loop, end]) add('laces', 'ivory', cord(curve(p, 6).map(([x, y, z]) => [100 + m * x, 103 + y, 45 + z]), 1.7, 0.8, 8));
  }
  // Stitching: round the toe, twice, and down the sides from the throat; a tab at the heel.
  const stitch = (path, r = 0.75) => add('shoe stitches', 'edge', cord(path, r, 1, 5));
  for (const d of [0, 0.045]) stitch(Array.from({ length: 25 }, (_, i) => { const u = i / 12 - 1, g = u * 0.92; return upper(g, 0.10 + 0.34 * (1 - u * u) + d, 0.5); }));
  for (const m of [1, -1]) for (const d of [0, 0.07]) stitch(Array.from({ length: 14 }, (_, i) => { const t = i / 13; return upper(m * (mix(0.98, 1.42, t) + d), mix(0.93, 0.06, t), 0.5); }));
  add('shoe tabs', 'emblem', sheet(5, 7, (i, j) => upper(Math.PI + (j / 6 - 0.5) * 0.42, mix(0.52, 0.94, i / 4), i % 4 && j % 6 ? 1.7 : 0.2), false, away));

  // Onto his own feet, left and right.
  const { position: S } = parts.outsole, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < S.length; v += 3) if (S[v] > 0) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], S[v + q]); hi[q] = Math.max(hi[q], S[v + q]); }
  const across = (hi[0] - lo[0]) / (SOLE[1][0] - SOLE[0][0]), long = (hi[2] - lo[2]) / (SOLE[1][2] - SOLE[0][2]), middle = (lo[0] + hi[0]) / 2;
  const fit = ([x, y, z]) => [middle + (x - 105) * across, lo[1] - 0.001 + y * long, lo[2] + (z - SOLE[0][2]) * long];
  const under = [[parts.slippers], [parts.outsole]];
  return [...made.values()].map(({ name, material, soft, pieces }) => {
    const position = [], index = [];
    for (const m of [1, -1]) for (const piece of pieces) {
      const first = position.length / 3;
      for (let v = 0; v < piece.position.length; v += 3) { const p = fit(piece.position.slice(v, v + 3)); position.push(p[0] * m, p[1], p[2]); }
      for (let i = 0; i < piece.index.length; i += 3) { const [a, b, c] = [0, 1, 2].map((q) => first + piece.index[i + q]); index.push(a, ...(m > 0 ? [b, c] : [c, b])); }
    }
    const P = Float32Array.from(position), own = normalsOf(P, index), sides = (m) => [under.map(([d]) => [d, (v) => d.position[v * 3] * m > 0])];
    // (Each foot by its own bones: the two stand close.)
    const half = P.length / 2, L = carriedBy(sides(1)[0], P.slice(0, half)), R = carriedBy(sides(-1)[0], P.slice(half));
    const join = (a, b) => { const o = new a.constructor(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
    return { name, material, count: P.length / 3, position: P, normal: soft ? calm(own, index, 5, 0.35) : own, index: Uint16Array.from(index), skinIndex: join(L.skinIndex, R.skinIndex), skinWeight: join(L.skinWeight, R.skinWeight), uv: null, shape: undefined, delta: null, eyes: null };
  });
}
