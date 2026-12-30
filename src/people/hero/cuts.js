import { skinDual } from '../../models/rig.js';
import { noise3 } from '../human/kit.js';
import { COLUMNS, across, random, strandTexture, textureOf } from './strands.js';

/**
 * Cuts grown on the baked heads, strand by strand, rather than baked with them: each knows where hair grows, how long, which
 * way it is combed and where it hangs, so one description does for him and for her, follows the face sliders, and lies over
 * whatever is worn. The hair is ribbons of strands, or plaited and rolled out of real ropes; under it is a scalp with hair
 * growing from it, which shows wherever the hair is parted, short or thin.
 *
 * A cut works in the head's own measures: meters, `y` from the pupils up (the crown is at 0.11, the chin at -0.13), `z` as
 * it is on the body (the back of the skull at -0.05, the ears at 0.05, the forehead at 0.15).
 */

const { sin, cos, PI, min, max, abs, hypot, sqrt, floor, atan2 } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** What of `a` lies across `n`. */
const flat = (a, n) => add(a, n, -dot(a, n));
/** A smooth line through a list of [x, y]. */
const line = (...list) => (x) => {
  if (x <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (x < list[i][0]) return mix(list[i - 1][1], list[i][1], smooth(list[i - 1][0], list[i][0], x));
  return list.at(-1)[1];
};

// The middle of the skull, which every direction on the head is taken from.
const MIDDLE = [0, 0.02, 0.055];
/** The way round the head a point is: 0 at the forehead, π/2 at the ear, π at the nape. */
const round = (p) => atan2(abs(p[0]), p[2] - 0.05);

/** Hairlines: the height of the edge, by the way round. A full one, down in front of the ears and over them to the nape; and one that has gone back at the temples. */
const NAPE = [[1.0, 0.03], [1.1, -0.012], [1.24, -0.018], [1.34, 0.012], [1.5, 0.02], [1.85, 0.016], [2.02, -0.014], [2.3, -0.045], [2.7, -0.066], [PI, -0.07]];
const FULL = line([0, 0.071], [0.4, 0.072], [0.66, 0.069], [0.86, 0.052], ...NAPE);
/** The same with nothing let grow in front of the ears, for hair that is drawn back over them. */
const SWEPT = line([0, 0.071], [0.4, 0.072], [0.66, 0.069], [0.86, 0.056], [1.05, 0.04], [1.3, 0.026], [1.85, 0.018], ...NAPE.slice(7));
const RECEDED = line([0, 0.083], [0.22, 0.086], [0.42, 0.1], [0.62, 0.099], [0.84, 0.072], ...NAPE);
/** How much hair grows at `p` within a hairline, from 0 to 1. It wavers, as they do. */
const within = (hairline, soft = 0.008) => (p) => {
  const edge = hairline(round(p)) + 0.003 * (noise3(p[0] * 110 + 40, p[1] * 70 + 40, p[2] * 110 + 40) - 0.5) + 0.002 * (noise3(p[0] * 600 + 90, p[1] * 300 + 90, p[2] * 600 + 90) - 0.5);
  return smooth(edge - soft, edge + soft, p[1]);
};

/** How far in from its edge hair grows, from 0 to 1: it is shorter there. */
const inside = (p, hairline = FULL) => smooth(-0.004, 0.034, p[1] - hairline(round(p)));

/** The head to grow hair on: how far out its skin is in every direction, his ears over it or not, and what is worn under the hair that hangs. */
function headOf(skin, eye) {
  const { position: P, normal: N, index } = skin, ACROSS = 96, DOWN = 72;
  const fields = [false, true].map((ears) => {
    const r = new Float32Array(ACROSS * DOWN).fill(-1);
    const take = (x, y, z, n) => {
      if (!ears && abs(x) > 0.0725 && y < 0.02 && z > 0.015 && z < 0.078) return;
      const d = [x - MIDDLE[0], y - MIDDLE[1], z - MIDDLE[2]], l = hypot(...d);
      if (dot(d, n) < 0.2 * l) return;
      const a = floor((atan2(d[0], d[2]) / (2 * PI) + 1) * ACROSS) % ACROSS, e = min(DOWN - 1, floor(Math.acos(d[1] / l) / PI * DOWN)), k = e * ACROSS + a;
      r[k] = max(r[k], l);
    };
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => { const i = 3 * index[t + k]; return [P[i], P[i + 1] - eye, P[i + 2]]; });
      if (min(a[1], b[1], c[1]) < -0.16) continue;
      const n = [0, 1, 2].map((c) => N[3 * index[t] + c]), m = 1 + floor(max(hypot(...add(b, a, -1)), hypot(...add(c, a, -1)), hypot(...add(c, b, -1))) / 0.0025);
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const u = i / m, v = j / m, w = 1 - u - v; take(a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v, n); }
    }
    // Where there is none (behind his ears, down his neck), it goes on from what is round it.
    const known = r.map((v) => (v > 0 ? 1 : 0));
    for (let k = 0; k < r.length; k++) if (!known[k]) r[k] = 0.1;
    const next = r.slice();
    for (let pass = 0; pass < 128; pass++) {
      for (let e = 0; e < DOWN; e++) for (let a = 0; a < ACROSS; a++) {
        const k = e * ACROSS + a, up = e ? k - ACROSS : e * ACROSS + (a + ACROSS / 2) % ACROSS, down = e < DOWN - 1 ? k + ACROSS : k;
        const wide = 1 / max(0.05, sin((e + 0.5) / DOWN * PI) * 1.5) ** 2;
        const mean = ((r[e * ACROSS + (a + 1) % ACROSS] + r[e * ACROSS + (a + ACROSS - 1) % ACROSS]) * wide + r[up] + r[down]) / (2 + 2 * wide);
        next[k] = known[k] && pass < 120 ? r[k] : mean;
      }
      r.set(next);
    }
    return (d) => {
      const a = (atan2(d[0], d[2]) / (2 * PI) + 1) * ACROSS - 0.5, e = min(DOWN - 1.001, max(0, Math.acos(max(-1, min(1, d[1]))) / PI * DOWN - 0.5));
      const a0 = floor(a), e0 = floor(e), u = a - a0, v = e - e0, at = (i, j) => r[j * ACROSS + ((i % ACROSS) + ACROSS) % ACROSS];
      return mix(mix(at(a0, e0), at(a0 + 1, e0), u), mix(at(a0, e0 + 1), at(a0 + 1, e0 + 1), u), v);
    };
  });
  const [skull, full] = fields;
  /** On the head, `out` from the skin, in the direction `d`. */
  const at = (d, out = 0, field = skull) => add(MIDDLE, d, field(d) + out);
  const toward = (p) => norm([p[0] - MIDDLE[0], p[1] - MIDDLE[1], p[2] - MIDDLE[2]]);
  const height = (p, field = skull) => hypot(p[0] - MIDDLE[0], p[1] - MIDDLE[1], p[2] - MIDDLE[2]) - field(toward(p));
  const facing = (d) => {
    const s = norm(cross(abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d)), t = cross(d, s), h = 0.09;
    const n = norm(cross(add(at(norm(add(d, s, h))), at(norm(add(d, s, -h))), -1), add(at(norm(add(d, t, h))), at(norm(add(d, t, -h))), -1)));
    return dot(n, d) < 0 ? [-n[0], -n[1], -n[2]] : n;
  };
  // Which point of the skin a hair grows from, so that it goes where that goes.
  const scalp = [];
  for (let i = 0; i < P.length / 3; i++) if (P[3 * i + 1] - eye > -0.13 && (P[3 * i + 2] < 0.1 || P[3 * i + 1] - eye > 0.045)) scalp.push(i);
  const root = (p) => {
    let best = scalp[0], near = Infinity;
    for (const i of scalp) { const d = (P[3 * i] - p[0]) ** 2 + (P[3 * i + 1] - eye - p[1]) ** 2 + (P[3 * i + 2] - p[2]) ** 2; if (d < near) { near = d; best = i; } }
    return best;
  };
  return { skull, full, at, toward, height, facing, root };
}

/** What hair that hangs has to stay clear of, his back and shoulders and whatever he has on them: how far back it comes at (x, y), and how high it comes at x. */
function wornBy(surfaces, eye) {
  const WIDE = 15, HIGH = 26, back = new Float32Array(WIDE * HIGH).fill(9), top = new Float32Array(WIDE).fill(-0.5);
  const col = (x) => (x + 0.15) / 0.02, row = (y) => (y + 0.46) / 0.016;
  for (const { position: P } of surfaces) for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1] - eye, z = P[i + 2], c = Math.round(col(x)), r = Math.round(row(y));
    if (y > -0.085 || c < 0 || c >= WIDE || r < 0) continue;
    if (r < HIGH && z < 0.05) back[r * WIDE + c] = min(back[r * WIDE + c], z);
    if (z > -0.02 && z < 0.09) top[c] = max(top[c], y);
  }
  const near = (list, c, r) => {
    let least = 9;
    for (let j = max(0, r - 1); j <= min(HIGH - 1, r + 1); j++) for (let i = max(0, c - 1); i <= min(WIDE - 1, c + 1); i++) least = min(least, list[j * WIDE + i]);
    return least === 9 ? 0.02 : least;
  };
  const wide = back.map((_, k) => near(back, k % WIDE, floor(k / WIDE)));
  return {
    back(x, y) {
      const c = max(0, min(WIDE - 1.001, col(x))), r = max(0, min(HIGH - 1.001, row(y))), c0 = floor(c), r0 = floor(r), k = r0 * WIDE + c0;
      return mix(mix(wide[k], wide[k + 1], c - c0), mix(wide[k + WIDE], wide[k + WIDE + 1], c - c0), r - r0);
    },
    top(x) { const c = max(1, min(WIDE - 2, Math.round(col(x)))); return max(top[c - 1], top[c], top[c + 1]); },
  };
}

/** Collects what a cut is made of: ribbons and ropes, along paths of points `p` with the way out `n`. */
function maker(head, rnd) {
  const out = { position: [], normal: [], uv: [], shade: [], root: [], index: [] };
  let from = 0;
  const point = (p, n, u, v, shade) => { out.position.push(p[0], p[1], p[2]); out.normal.push(n[0], n[1], n[2]); out.uv.push(u, v); out.shade.push(shade); out.root.push(from); return out.root.length - 1; };
  const along = (path, i) => norm(add(path[min(path.length - 1, i + 1)].p, path[max(0, i - 1)].p, -1));
  /** Lengths along a path, 0 to 1. */
  const run = (path) => { const s = [0]; for (let i = 1; i < path.length; i++) s.push(s[i - 1] + hypot(...add(path[i].p, path[i - 1].p, -1))); const l = s.at(-1) || 1; return s.map((v) => v / l); };
  return {
    out,
    /** What is made next grows from the skin at `p`. */
    grow(p) { from = head.root(p); },
    /**
     * A ribbon of strands, `width` across at its root, drawn in to `tip` of that at its end. `lean` turns it on its own
     * length; a `sheer` one is flat, for what is narrow. It is seen from both sides, and lit from the same: it is hair, not paper.
     */
    ribbon(path, width, { column = floor(rnd() * 3), tip = 0.35, lean = 0, shade = 1, dark = 0.62, ends = 1, starts = 0, sheer = false } = {}) {
      const s = run(path), turned = rnd() < 0.5, tone = shade * (0.8 + 0.4 * rnd());
      let last = null;
      path.forEach(({ p, n }, i) => {
        const t = along(path, i);
        let side = norm(cross(n, t));
        if (lean) side = norm(add(side.map((v) => v * cos(lean)), n, sin(lean)));
        const w = 0.5 * width * (0.45 + 0.55 * smooth(0, 0.2, s[i])) * mix(1, tip, s[i] ** 2.2), light = tone * mix(dark, 1.08, smooth(0, 0.45, s[i])), v = mix(starts, ends, s[i]);
        // Its middle stands out a little: a lock is round.
        const a = point(add(p, side, -w), norm(add(n, side, -0.45)), across(column, turned ? 1 : 0), v, light);
        if (!sheer) point(add(p, n, 0.14 * w), n, across(column, 0.5), v, light);
        point(add(p, side, w), norm(add(n, side, 0.45)), across(column, turned ? 0 : 1), v, light);
        if (last != null) for (const k of sheer ? [0] : [0, 1]) out.index.push(last + k, a + k, last + k + 1, last + k + 1, a + k, a + k + 1, last + k, last + k + 1, a + k, last + k + 1, a + k + 1, a + k);
        last = a;
      });
    },
    /** A rope of hair, round, `radius(s)` thick (s from 0 to 1 along it), its texture going round it. `matted`: how
     * lumpy it is, 0 to 1. */
    rope(path, radius, { sides = 6, shade = 1, dark = 0.6, flatten = 1, twist = 0, matted = 0 } = {}) {
      const s = run(path), tone = shade * (0.85 + 0.3 * rnd()), u0 = rnd() * 0.4, first = out.root.length;
      path.forEach(({ p, n }, i) => {
        const t = along(path, i), side = norm(cross(n, t)), up = norm(cross(t, side)), r = radius(s[i], i);
        for (let k = 0; k <= sides; k++) {
          const a = k / sides * 2 * PI, o = add(side.map((v) => v * cos(a)), up, sin(a) * flatten), lump = matted ? matted * (noise3(first * 0.37 + 50 + 1.4 * cos(a), i * 0.83, 50 + 1.4 * sin(a)) - 0.5) : 0;
          point(add(p, o, r * (1 + 0.75 * lump)), norm(add(side.map((v) => v * cos(a)), up, sin(a) / flatten)), across(COLUMNS.solid, ((u0 + (k <= sides / 2 ? k : sides - k) / sides + twist * s[i]) % 1 + 1) % 1), 0.02 + 0.96 * s[i], (1 + 1.1 * lump) * tone * mix(dark, 1, smooth(0, 0.12, s[i])) * mix(0.62, 1.1, 0.5 + 0.5 * sin(a)));
        }
        if (i) for (let k = 0; k < sides; k++) { const b = first + i * (sides + 1) + k, a = b - sides - 1; out.index.push(a, a + 1, b, a + 1, b + 1, b); }
      });
    },
    /** Three strands plaited along a path, `width(s)` across. */
    braid(path, width, { shade = 1, sides = 5, per = 8 } = {}) {
      const s = run(path), length = path.slice(1).reduce((l, q, i) => l + hypot(...add(q.p, path[i].p, -1)), 0), wide = width(0.4), turns = max(1.5, length / (wide * 2.5)), steps = max(6, Math.round(turns * per));
      const sample = (t) => { let i = 1; while (i < s.length - 1 && s[i] < t) i++; const k = min(1, max(0, (t - s[i - 1]) / (s[i] - s[i - 1] || 1))); return { p: add(path[i - 1].p, add(path[i].p, path[i - 1].p, -1), k), n: norm(add(path[i - 1].n, add(path[i].n, path[i - 1].n, -1), k)), t: along(path, k > 0.5 ? i : i - 1) }; };
      const middle = Array.from({ length: steps + 1 }, (_, i) => sample(i / steps)), tone = shade * (0.88 + 0.24 * rnd());
      for (let strand = 0; strand < 3; strand++) {
        this.rope(middle.map(({ p, n, t }, i) => {
          const q = i / steps, a = 2 * PI * (turns * q + strand / 3), w = width(q), side = norm(cross(n, t));
          return { p: add(add(p, side, 0.27 * w * sin(a)), n, 0.15 * w * sin(2 * a)), n };
        }), (q) => 0.255 * width(q) * smooth(1.02, 0.97, q), { sides, shade: tone, flatten: 0.8, dark: 0.7 });
      }
    },
  };
}

/** The ways hair goes from a root on this head. */
function growth(head, worn, rnd) {
  const { at, toward, height, facing, full, skull } = head;
  return {
    /** Directions over the head where `cover` says hair grows, `count` of them. */
    scatter(cover, count) {
      const list = [];
      for (let tries = 0; list.length < count && tries < count * 60; tries++) {
        const y = 1 - rnd() * 1.75, a = rnd() * 2 * PI, r = sqrt(max(0, 1 - y * y)), d = [r * sin(a), y, r * cos(a)];
        if (rnd() < cover(at(d))) list.push(d);
      }
      return list;
    },
    /** The same, no two within `gap` of each other: the squares of a parted head. */
    spread(cover, gap, tries = 6000) {
      const list = [], points = [];
      for (let t = 0; t < tries; t++) {
        const y = 1 - rnd() * 1.75, a = rnd() * 2 * PI, r = sqrt(max(0, 1 - y * y)), d = [r * sin(a), y, r * cos(a)], p = at(d);
        if (cover(p) < 0.6 || points.some((q) => hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < gap)) continue;
        list.push(d); points.push(p);
      }
      return list;
    },
    /** Lying on the head: combed `comb(p, n)`, `out(t)` over the skin, `length` long. */
    lie(d, length, comb, out, steps = 6, field = skull) {
      const path = [];
      let p = at(d, out(0), field), way = null;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, dir = toward(p), n = facing(dir);
        path.push({ p, n });
        const c = norm(flat(comb(p, n), n));
        way = way ? norm(add(way, c, 0.6)) : c;
        const q = add(p, way, length / steps);
        p = at(toward(q), out(min(1, t + 1 / steps)), field);
        way = norm(add(p, path.at(-1).p, -1));
      }
      return path;
    },
    /**
     * Hanging: combed over the head till it leaves it, then straight down to `end`, clear of the head, the shoulders and the
     * back. `out` is how far from the skin it lies, `thick` how thick it is itself, `stiff` how slowly it bends down, `behind` whether it goes behind the shoulders.
     */
    hang(d, comb, { out, end, stiff = 0.6, rise = 0.3, behind = 0, step = 0.012, sway = 0, thick = 0, most = 60 }) {
      let p = at(d, -0.001), n = facing(d), way = norm(add(norm(flat(comb(p, n), n)), n, rise));
      const path = [{ p, n }], phase = rnd() * 6.28;
      let gone = 0;
      while (p[1] > end && path.length < most) {
        const c = norm(flat(comb(p, n), n)), above = smooth(-0.01, 0.06, p[1]);
        way = norm([way[0] * stiff + c[0] * (1 - stiff) * above, way[1] * stiff + c[1] * (1 - stiff) * above - (1 - stiff) * (0.35 + 0.65 * (1 - above)), way[2] * stiff + c[2] * (1 - stiff) * above]);
        p = add(p, way, step); gone += step;
        const dir = toward(p), h = height(p, full), want = out * smooth(0, 0.04, gone) + 0.001 + thick * smooth(0, 0.012, gone);
        if (p[1] > -0.12 && h < want) p = add(p, dir, want - h);
        else if (p[1] > 0.02 && h > want + 0.004) p = add(p, dir, want + 0.004 - h);
        // Off the face, to the side of it.
        if (p[1] < 0.055 && p[2] > 0.088) p = [p[0], p[1], p[2] - (p[2] - 0.088) * 0.22];
        if (p[1] < 0.03 && behind) {
          // Back over the shoulder as it falls, and drawn in together there.
          const k = behind * smooth(0.02, -0.12, p[1]);
          p = [p[0] * (1 - 0.01 * k), p[1], min(p[2], mix(p[2], worn.back(p[0], -0.14) - 0.008, k * 0.4))];
        }
        if (p[1] < -0.07 && p[2] < 0.03) p = [p[0], p[1], min(p[2], worn.back(p[0], p[1]) - 0.006 - out * 0.7)];
        n = norm(add(n, p[1] > 0 ? facing(dir) : norm([p[0], 0, p[2] - 0.045]), 0.5));
        way = norm(add(p, path.at(-1).p, -1));
        path.push({ p, n });
      }
      // The corners eased, and what is loose in it.
      for (let pass = 0; pass < 2; pass++) { const was = path.map((q) => q.p); for (let i = 1; i < path.length - 1; i++) path[i] = { ...path[i], p: was[i].map((v, k) => v * 0.5 + (was[i - 1][k] + was[i + 1][k]) * 0.25) }; }
      if (sway) path.forEach((q, i) => { const k = sway * smooth(0.03, -0.12, q.p[1]), a = phase + i * step * 42; q.p = add(q.p, [k * sin(a), 0, -abs(k * cos(a) * 0.6)]); });
      return path;
    },
  };
}

/** Combed back, away from the face, and down behind. */
const back = (p) => [p[0] * 1.2, mix(smooth(0.1, 0, p[1]) * -0.8, 1, smooth(0.075, 0.11, p[2])), -1];
/** Parted from the forehead to the crown, `at` to one side: down and away from the parting in front, and out from the crown all round behind. */
const parted = (at = 0) => (p) => {
  const s = p[0] - at, front = smooth(0.005, 0.04, p[2]), l = hypot(s, p[2] - 0.02) || 1;
  return [mix(1.2 * s / l, (s < 0 ? -1 : 1) * (0.5 + 5 * max(0, 0.05 - abs(s))), front), -0.5, mix(1.2 * (p[2] - 0.02) / l, -0.35 - 3 * max(0, p[2] - 0.1), front)];
};
const outward = (p) => [p[0], p[1] - 0.03, p[2] - 0.05];

/**
 * Every cut: `cover(p)`, where it grows; `scalp`, how thick the hair is there right on the skin (`density(p)`), and in how
 * many `layers`, `tall` meters high altogether, if it stands; and what `make` puts on it. `hangs`: it comes down over what is
 * worn. `matte`: it does not shine. `round`: it takes the light as one ball. `big`: there is no room for it in a closed helmet.
 */
const CUTS = {
  /** Clipped to a few millimeters all over. */
  buzz: { cover: within(FULL), scalp: { layers: 4, tall: 0.0042, density: (p) => 0.8 + 0.2 * smooth(0, 0.05, p[1]) } },
  /** Gone back at the temples and thin on top, what is left short and combed back. */
  receding: {
    cover: within(RECEDED, 0.013), scalp: { density: (p) => mix(0.8, 0.3, thin(p)) * mix(0.6, 1, inside(p, RECEDED)) },
    make({ scatter, lie, rnd, cover, ribbon, grow }) {
      for (const d of scatter((p) => cover(p) * mix(1, 0.3, thin(p)), 1700)) {
        const layer = rnd(), side = smooth(0.075, 0.02, d[1] * 0.1 + 0.02), length = mix(0.036, 0.016, side) * (0.55 + 0.7 * rnd()), high = mix(0.007, 0.0035, side) * (0.25 + layer);
        const path = lie(d, length, (p) => add(back(p), [0, -1.6 * smooth(0.06, 0, p[1]), 0]).map((v) => v + 0.35 * (rnd() - 0.5)), (t) => high * smooth(0, 0.5, t) + 0.0006, 4);
        grow(path[0].p);
        ribbon(path, 0.0078, { column: 3 + floor(rnd() * 3), tip: 0.55, shade: mix(0.8, 1.05, layer) });
      }
    },
  },
  /** A standing strip from the forehead to the nape, the sides shaved. */
  mohawk: {
    big: true,
    cover: within(FULL), scalp: { layers: 2, tall: 0.0012, density: (p) => mix(0.5, 1, strip(p)) },
    make({ scatter, at, facing, rnd, cover, ribbon, grow }) {
      for (const d of scatter((p) => cover(p) * strip(p), 760)) {
        const p = at(d, -0.001), n = facing(d), tall = (0.03 + 0.045 * smooth(-0.07, 0.07, p[1])) * (0.75 + 0.4 * rnd()), middle = 1 - abs(p[0]) / 0.03;
        // Drawn up to the middle, and swept back.
        const way = norm([n[0] * 0.5 - p[0] * 9 + 0.18 * (rnd() - 0.5), n[1], n[2] - 0.35 + 0.3 * (rnd() - 0.5)]), path = [];
        for (let i = 0; i <= 4; i++) { const t = i / 4, q = add(add(p, way, tall * (0.75 + 0.25 * middle) * t), [0, 0, -1], 0.012 * t * t); path.push({ p: q, n: norm([q[0] * 8 + (p[0] < 0 ? -0.8 : 0.8), 0.35 * t, 0.1]) }); }
        grow(p);
        ribbon(path, 0.013, { column: floor(rnd() * 6), tip: 0.25, dark: 0.5, lean: (rnd() - 0.5) * 0.9 });
      }
    },
  },
  /** Loose ringlets, to the ears and over the forehead. */
  curls: {
    big: true,
    cover: within(FULL), scalp: { density: () => 0.95 },
    make({ spread, at, facing, rnd, cover, ribbon, grow, full, height, toward }) {
      for (const d of spread(cover, 0.0072, 9000)) {
        const p0 = at(d, -0.001), n0 = facing(d), layer = rnd(), low = smooth(0.05, -0.05, p0[1]), length = mix(0.085, 0.045, low) * mix(0.6, 1, inside(p0)) * (0.75 + 0.5 * rnd());
        const turns = length / 0.017, radius = 0.0042 + 0.0032 * rnd(), phase = rnd() * 6.28, hand = rnd() < 0.5 ? -1 : 1, steps = Math.round(turns * 6), path = [];
        let p = p0, way = norm(add(add(n0, norm(flat([d[0] * 1.2 + 0.7 * (rnd() - 0.5), -0.5, d[2] * (d[2] > 0 ? -0.2 : 0.6) + 0.7 * (rnd() - 0.5)], n0)), 0.8), [0, 1, 0], 0.15));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps, s = norm(cross(way, abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), u = cross(way, s), a = phase + hand * 2 * PI * turns * t, r = radius * smooth(0, 0.12, t) * (1 - 0.3 * t);
          const o = add(s.map((v) => v * cos(a)), u, sin(a));
          path.push({ p: add(p, o, r), n: norm(add(o, n0, 0.7)) });
          p = add(p, way, length / steps * 0.8);
          way = norm(add(way, [0, -1, 0], 0.09 * 6 / steps * 2.4));
          const h = height(p, full), want = (0.004 + 0.022 * layer * mix(1, 0.6, low)) * smooth(0, 0.35, t);
          if (h < want) p = add(p, toward(p), want - h);
        }
        grow(p0);
        ribbon(path, 0.0065, { column: 3 + floor(rnd() * 2), tip: 0.5, shade: mix(0.7, 1.12, layer), dark: 0.55, sheer: true });
      }
    },
  },
  /** A round cloud of tight coils: locks standing all over the head, and the coils that show at the outside of them. */
  afro: {
    big: true, matte: true,
    cover: within(FULL), scalp: { density: () => 1 },
    make({ spread, scatter, at, facing, rnd, cover, ribbon, grow }) {
      const tall = (p) => mix(0.03, 0.06, smooth(-0.08, 0, p[1])) * mix(0.5, 1, inside(p));
      for (const d of scatter(cover, 900)) {
        const p = at(d, -0.001), n = facing(d), way = norm(add(add(norm(outward(p)), n, 0.5), [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 0.6)), path = [], side = norm(cross(cross(way, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), way)), long = tall(p) * mix(0.8, 0.96, rnd());
        for (let i = 0; i <= 2; i++) path.push({ p: add(p, way, long * i / 2), n: side });
        grow(p);
        ribbon(path, 0.024, { column: COLUMNS.coils, tip: 1.1, dark: 0.4, shade: 0.55 });
      }
      for (const d of spread(cover, 0.0054, 16000)) {
        const p0 = at(d), n0 = facing(d), out = norm(add(norm(outward(p0)), n0, 0.5)), start = add(p0, out, tall(p0) * mix(0.62, 0.95, rnd())), radius = 0.0022 + 0.0014 * rnd(), turns = 4 + 2 * rnd(), steps = Math.round(turns * 5), phase = rnd() * 6.28, path = [];
        let p = start, way = norm(add(out, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 2.2));
        for (let i = 0; i <= steps; i++) {
          const s = norm(cross(way, abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), u = cross(way, s), a = phase + 2 * PI * turns * i / steps, o = add(s.map((v) => v * cos(a)), u, sin(a));
          path.push({ p: add(p, o, radius), n: o });
          p = add(p, way, 0.0038 * turns / steps);
          // It curls over, and back into the rest.
          way = norm(add(way, out, -0.05));
        }
        grow(p0);
        ribbon(path, 0.0034, { column: 3 + floor(rnd() * 2), tip: 0.7, dark: 0.8, sheer: true });
      }
    },
    round: true,
  },
  /** Plaited flat along the head from the forehead to the nape, their ends loose on the neck. */
  cornrows: {
    cover: within(FULL, 0.003), hangs: true,
    scalp: { density: (p) => 0.42 + 0.38 * smooth(0.0006, 0.0028, between(p)) },
    make({ at, facing, rnd, cover, braid, grow, worn, ribbon }) {
      for (let row = -5; row <= 5; row++) {
        const b = row * ROW, path = [];
        for (let i = 0; i <= 150; i++) {
          const a = 0.15 + i / 150 * 4.1, d = [sin(b), cos(b) * sin(a), cos(b) * cos(a)], p = at(d, 0.0022);
          if (cover(at(d)) < 0.5) { if (path.length > 12) break; path.length = 0; continue; }
          if (i % 3 === 0 || !path.length) path.push({ p, n: facing(d) });
        }
        if (path.length < 4) continue;
        grow(path[floor(path.length / 2)].p);
        // Off the head and down the neck.
        const long = abs(row) < 4 ? 0.055 + 0.02 * rnd() : 0.03;
        let p = path.at(-1).p, way = norm(add(p, path.at(-2).p, -1));
        for (let s = 0; s < long; s += 0.008) { way = norm(add(way, [0, -1, -0.3], 0.5)); p = add(p, way, 0.008); if (p[1] < -0.07) p = [p[0], p[1], min(p[2], worn.back(p[0], p[1]) - 0.008)]; path.push({ p, n: norm([p[0] * 3, 0.1, -1]) }); }
        // (Eased, so that none of them has a corner where it leaves the head.)
        for (let pass = 0; pass < 6; pass++) { const was = path.map((q) => q.p); for (let i = path.length - 14; i < path.length - 1; i++) if (i > 0) path[i] = { ...path[i], p: was[i].map((v, k) => v * 0.5 + (was[i - 1][k] + was[i + 1][k]) * 0.25) }; }
        const wide = 0.0125;
        braid(path, (s) => wide * mix(0.55, 1, smooth(0, 0.08, s)) * mix(1, 0.6, smooth(0.6, 1, s)));
        ribbon([path.at(-1), { p: add(p, way, 0.007), n: path.at(-1).n }, { p: add(p, way, 0.016), n: path.at(-1).n }], 0.006, { column: 3, dark: 1 });
      }
    },
  },
  /** Box braids, each from its own square of the scalp, to the shoulders and down the back. */
  braids: {
    big: true,
    cover: within(SWEPT, 0.004), hangs: true, parts: 0.022,
    scalp: { density: (p, part) => 0.4 + 0.45 * smooth(0.0008, 0.003, part) },
    make({ parts, hang, rnd, braid, grow, worn, ribbon }) {
      for (const d of parts) {
        const layer = 0.35 + 0.65 * smooth(-0.1, 0.9, d[1]), behind = d[2] < -0.15;
        const path = hang(d, parted(0.012), { out: 0.004 + 0.011 * layer, end: behind ? -0.2 - 0.03 * rnd() : max(-0.118, worn.top(d[0] < 0 ? -0.1 : 0.1) + 0.012) + 0.02 * rnd(), rise: 0.35, thick: 0.004, stiff: 0.5, sway: 0.003 });
        grow(path[0].p);
        braid(path, (s) => 0.0118 * mix(1, 0.72, smooth(0.5, 1, s)), { sides: 4, per: 7 });
        const { p, n } = path.at(-1);
        ribbon([{ p, n }, { p: add(p, [0, -0.008, 0]), n }, { p: add(p, [0, -0.02, 0]), n }], 0.0065, { column: 3, dark: 1 });
      }
    },
  },
  /** Ropes of matted hair, to the shoulders. */
  locs: {
    big: true, matte: true,
    cover: within(SWEPT, 0.004), hangs: true, parts: 0.0165,
    scalp: { density: (p, part) => 0.55 + 0.4 * smooth(0.0006, 0.003, part) },
    make({ parts, hang, rnd, rope, ribbon, grow, worn }) {
      for (const d of parts) {
        const layer = 0.3 + 0.7 * smooth(-0.1, 0.9, d[1]), behind = d[2] < -0.15, seed = rnd() * 90, thick = 0.0044 + 0.0014 * rnd();
        const path = hang(d, parted(-0.02), { out: 0.004 + 0.014 * layer * (0.6 + 0.4 * rnd()), end: behind ? -0.15 - 0.05 * rnd() : max(-0.112, worn.top(d[0] < 0 ? -0.1 : 0.1) + 0.012) + 0.035 * rnd(), rise: 0.35, thick: 0.004, stiff: 0.5, sway: 0.0045, step: 0.006, most: 100 });
        grow(path[0].p);
        rope(path, (s) => thick * (0.72 + 0.62 * noise3(seed, s * 17, 3)) * sqrt(smooth(-0.006, 0.05, s)) * sqrt(max(0.02, smooth(1.03, 0.93, s))), { sides: 7, twist: 0.7, matted: 1, shade: mix(0.85, 1.12, layer) });
        // The loose hairs about it.
        ribbon(path.filter((_, i) => i % 4 === 0), 0.014, { column: 5, tip: 0.9, lean: rnd() * 3, sheer: true });
      }
    },
  },
  /** Loose and long: parted in the middle, over the ears, behind the shoulders and down the back. */
  long: {
    big: true,
    cover: within(SWEPT), hangs: true, scalp: { density: (p) => mix(1, 0.35, smooth(0.0035, 0.0015, abs(p[0] - 0.008)) * smooth(0.01, 0.025, p[2])) },
    make({ scatter, hang, rnd, cover, ribbon, grow }) {
      // (Thickest along the parting, where it all begins.)
      for (const d of [...scatter(cover, 600), ...scatter((p) => cover(p) * smooth(0.009, 0.006, abs(p[0] - 0.008)) * smooth(0.001, 0.0025, abs(p[0] - 0.008)) * smooth(0.01, 0.03, p[2]), 120)]) {
        const layer = rnd(), high = smooth(-0.3, 0.7, d[1]);
        const path = hang(d, parted(0.008), { out: 0.0025 + 0.013 * layer * (0.45 + 0.55 * high), end: -0.31 + 0.05 * abs(d[0]) + 0.05 * rnd() ** 2, rise: 0.12, stiff: 0.6, behind: 1, step: 0.02, sway: 0.005 * layer });
        grow(path[0].p);
        ribbon(path, 0.019, { column: floor(rnd() * 4), tip: 0.55, shade: mix(0.72, 1.12, layer), dark: 0.75, starts: 0.03 });
      }
    },
  },
};
const ROW = 0.235;
/** How far a point is from the nearest parting between two rows. */
const between = (p) => { const r = atan2(p[0], hypot(p[1] - MIDDLE[1], p[2] - MIDDLE[2])) / ROW + 0.5; return abs(r) > 6.2 ? 1 : abs(r - Math.round(r)) * ROW * 0.09; };
const strip = (p) => smooth(0.03, 0.024, abs(p[0]) + 0.004 * smooth(0, -0.07, p[1]));
/** The crown, where it goes next. */
const thin = (p) => smooth(0.055, 0.02, hypot(p[0], p[2] - 0.02)) * smooth(0.05, 0.08, p[1]) * 0.9 + 0.35 * smooth(0.06, 0.1, p[2]) * smooth(0.06, 0.08, p[1]);

export const HERO_CUTS = Object.freeze(Object.keys(CUTS));
export const isGrown = (cut) => Object.hasOwn(CUTS, cut);

const REACH = 2.95;
/** Where on a scalp's picture a direction is: the crown in the middle, the nape and the hairline round it. */
const flatten = (d) => { const a = Math.acos(max(-1, min(1, d[1]))) / REACH * 0.5, l = hypot(d[0], d[2]) || 1; return [0.5 + a * d[0] / l, 0.5 + a * d[2] / l]; };

/** A picture of the hair on the scalp, right on the skin and in `layers` over it, each a quarter of the sheet. */
function scalpTexture(GFX, { cover, scalp }, head, roots) {
  const { layers = 1, density } = scalp, SIZE = layers > 1 ? 640 : 896, grid = layers > 2 ? 2 : layers, width = SIZE * grid, height = SIZE * (layers > 2 ? 2 : 1), data = new Uint8Array(4 * width * height).fill(214), rnd = random(5);
  // Each hair: where it is, and how tall it is.
  const grain = new Float32Array(SIZE * SIZE);
  for (let k = 0; k < grain.length; k++) grain[k] = rnd();
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = (x + 0.5) / SIZE - 0.5, v = (y + 0.5) / SIZE - 0.5, l = hypot(u, v), a = l * 2 * REACH, d = [sin(a) * u / l, cos(a), sin(a) * v / l], k = y * SIZE + x;
    const p = a < REACH ? head.at(d) : null, c = p ? cover(p) : 0;
    let near = 9, second = 9;
    if (roots && c > 0) for (const q of roots) { const e = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (e < near) { second = near; near = e; } else if (e < second) second = e; }
    const thick = c > 0 ? smooth(0, 1, 1.6 * c - 0.6 * grain[k]) * density(p, (sqrt(second) - sqrt(near)) / 2) : 0;
    for (let layer = 0; layer < layers; layer++) {
      const o = 4 * ((y + SIZE * floor(layer / grid)) * width + x + SIZE * (layer % grid)), h = grain[k], beside = grain[(k + 1) % grain.length];
      // On the skin a shadow with its roots in it; over it, fewer of them the higher.
      const cut = 0.3 + 0.62 * layer / layers;
      data[o + 3] = 255 * (layer ? max(0, min(1, ((0.65 * h + 0.35 * beside) * min(1, thick + 0.15) - cut * 0.72) * 5)) * smooth(0.1, 0.6, c) : min(1, thick * (0.72 + 0.5 * h)));
      const light = 150 + 70 * h + 20 * layer;
      data[o] = data[o + 1] = data[o + 2] = min(255, light);
    }
  }
  return { map: textureOf(GFX, data, width, height), grid, high: layers > 2 ? 2 : 1 };
}

/** What a cut is drawn with, in two passes as his hair is: `of` the 'scalp' (its own picture), or strands that lie 'sleek', or are 'matte'. */
export function cutMaterials(GFX, map, of = 'scalp') {
  const look = { name: 'Cut', side: GFX.DoubleSide, vertexColors: true, roughness: 0.5, specularIntensity: 0.25, sheen: 0.12, sheenRoughness: 0.5, map };
  if (of === 'sleek') Object.assign(look, { side: GFX.FrontSide, strands: true }); else if (of === 'matte') Object.assign(look, { side: GFX.FrontSide, roughness: 0.85, specularIntensity: 0.1 });
  return { solid: new GFX.MeshPhysicalMaterial({ ...look, alphaTest: 0.5 }), edges: new GFX.MeshPhysicalMaterial({ ...look, alphaTest: 0.03, transparent: true, depthWrite: false }) };
}
/** Whether a cut's strands take the light as coils do, whether it hangs, and whether it is too much to go under a helmet. */
export const natureOf = (cut) => { const { matte = false, hangs = false, big = false } = CUTS[cut]; return { matte, hangs, big }; };

/** `skin`: the surface of the body, moved by the sliders; `over()`: the surfaces of all that is worn, as they lie at rest;
 * `tucked()`: whether that shuts the hair in, and so what is big of it is tucked away, all but where it grows. */
export function createCuts(GFX, { skin, skeleton, body, over = () => [], tucked = () => false }) {
  const still = skin.position.slice(), eye = skeleton.pivots[skeleton.names.indexOf('eyeL')][1];
  const bones = ['head', 'neck', 'chest'].map((n) => skeleton.names.indexOf(n));
  const grown = new Map(), hue = new GFX.Color();
  let head = null, sleek = null, matte = null, worn = null;

  function meshOf(name, { position, normal, uv, shade, root, index, skinIndex, skinWeight }, materials) {
    const n = root.length, geometry = new GFX.BufferGeometry(), color = new Float32Array(3 * n);
    const rest = { over: skin, position: Float32Array.from(position), normal: Float32Array.from(normal), skinIndex, skinWeight }, base = rest.position.slice(), faces = n > 65535 ? Uint32Array.from(index) : Uint16Array.from(index);
    // (The sheets are gray, at about 0.62 of white.)
    for (let i = 0; i < n; i++) color.fill(1.45 * shade[i], 3 * i, 3 * i + 3);
    const at = new GFX.BufferAttribute(base.slice(), 3), facing = new GFX.BufferAttribute(rest.normal.slice(), 3);
    geometry.setAttribute('position', at);
    geometry.setAttribute('normal', facing);
    geometry.setAttribute('uv', new GFX.BufferAttribute(Float32Array.from(uv), 2));
    geometry.setAttribute('color', new GFX.BufferAttribute(color, 3));
    geometry.setIndex(new GFX.BufferAttribute(faces, 1));
    geometry.boundingSphere = new GFX.Sphere(new GFX.Vector3(0, 1, 0), 3);
    const mesh = new GFX.Mesh(geometry, materials.solid), soft = new GFX.Mesh(geometry, materials.edges);
    mesh.name = name; soft.name = `${name} edges`;
    mesh.castShadow = mesh.receiveShadow = soft.receiveShadow = true;
    mesh.add(soft);
    // (For whatever bakes them.)
    mesh.userData.surface = { ...rest, index: faces, posed: at.array, version: 0 };
    // (And as it grew, before a slider moved it: from which of the skin's points, and where those were.)
    mesh.userData.grown = { root: Uint32Array.from(root), position: base, skin: still };
    body.add(mesh);
    let version = -1;
    return {
      mesh, soft,
      deform() {
        if (version !== skin.version) {
          for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rest.position[3 * i + c] = base[3 * i + c] + skin.position[3 * root[i] + c] - still[3 * root[i] + c];
          version = skin.version;
        }
        skinDual(rest, skeleton, at.array, facing.array);
        at.needsUpdate = facing.needsUpdate = true;
      },
    };
  }

  /** The hair on the scalp: the skin itself again, a hair's breadth over it, once for every layer. */
  function scalpOf(name, cut, roots) {
    const { layers = 1, tall = 0 } = cut.scalp, { map, grid, high } = scalpTexture(GFX, cut, head, roots), on = new Map(), index = [], P = still, N = skin.normal;
    const kept = new Int8Array(P.length / 3), low = eye - 0.1;
    for (let i = 0; i < kept.length; i++) {
      const p = [P[3 * i], P[3 * i + 1] - eye, P[3 * i + 2]];
      if (P[3 * i + 1] < low) continue;
      // (Not his ears, nor inside his head.)
      const h = head.height(p);
      kept[i] = h > 0.0035 || h < -0.012 || (p[2] > 0.1 && p[1] < 0.03) ? 0 : cut.cover(p) > 0 ? 2 : 1;
    }
    const out = { position: [], normal: [], uv: [], shade: [], root: [], index };
    for (let layer = 0; layer < layers; layer++) {
      on.clear();
      for (let t = 0; t < skin.index.length; t += 3) {
        const v = [skin.index[t], skin.index[t + 1], skin.index[t + 2]];
        if (v.some((i) => !kept[i]) || !v.some((i) => kept[i] === 2)) continue;
        for (const i of v) {
          if (!on.has(i)) {
            const n = [N[3 * i], N[3 * i + 1], N[3 * i + 2]], q = add([P[3 * i], P[3 * i + 1], P[3 * i + 2]], n, 0.0005 + tall * layer / max(1, layers - 1)), [u, w] = flatten(head.toward([P[3 * i], P[3 * i + 1] - eye, P[3 * i + 2]]));
            on.set(i, out.root.length);
            out.position.push(...q); out.normal.push(...n); out.uv.push((u + layer % grid) / grid, (w + floor(layer / grid)) / high); out.shade.push(0.62 + 0.4 * layer / layers); out.root.push(i);
          }
          index.push(on.get(i));
        }
      }
    }
    const n = out.root.length;
    out.skinIndex = new Uint8Array(4 * n); out.skinWeight = new Float32Array(4 * n);
    out.root.forEach((r, i) => { for (let k = 0; k < 4; k++) { out.skinIndex[4 * i + k] = skin.skinIndex[4 * r + k]; out.skinWeight[4 * i + k] = skin.skinWeight[4 * r + k]; } });
    const materials = cutMaterials(GFX, map);
    return { ...meshOf(`hair / ${name} / scalp`, out, materials), materials, map };
  }

  function grow(name) {
    head ??= headOf({ position: still, normal: skin.normal, index: skin.index }, eye);
    const cut = CUTS[name], rnd = random(name.length * 977 + 13), pieces = [];
    const clothes = cut.hangs ? wornBy([{ position: still }, ...over()], eye) : null, ways = growth(head, clothes, rnd);
    const parts = cut.parts ? ways.spread(cut.cover, cut.parts) : null;
    pieces.push(scalpOf(name, cut, parts?.map((d) => head.at(d))));
    if (cut.make) {
      const made = maker(head, rnd), { out } = made;
      cut.make({ ...head, ...ways, cover: cut.cover, parts, worn: clothes, rnd, ribbon: made.ribbon, rope: made.rope, braid: made.braid.bind(made), grow: made.grow });
      const n = out.root.length;
      out.skinIndex = new Uint8Array(4 * n); out.skinWeight = new Float32Array(4 * n);
      for (let i = 0; i < n; i++) {
        const y = out.position[3 * i + 1];
        if (cut.round) {
          // (A cloud of hair takes the light as one round thing.)
          const q = norm(outward([out.position[3 * i], y, out.position[3 * i + 2]]));
          for (let c = 0; c < 3; c++) out.normal[3 * i + c] = q[c];
        }
        // What hangs goes with the head, then the neck, and last with the back it lies on.
        // (To the millimeter, so that many points share their weights, and are posed together: see models/rig.js.)
        const low = Math.round(y * 1000) / 1000, neck = 0.6 * smooth(-0.06, -0.16, low), chest = smooth(-0.13, -0.27, low);
        out.skinIndex.set([...bones, 0], 4 * i);
        out.skinWeight.set([(1 - neck) * (1 - chest), neck * (1 - chest), chest, 0], 4 * i);
        out.position[3 * i + 1] = y + eye;
      }
      // (Light runs along a lock that lies smooth; tight coils only scatter it.)
      const sheet = () => cutMaterials(GFX, strandTexture(GFX), cut.matte ? 'matte' : 'sleek');
      pieces.push(meshOf(`hair / ${name}`, out, cut.matte ? (matte ??= sheet()) : (sleek ??= sheet())));
    }
    return pieces;
  }

  const drop = (pieces) => { for (const { mesh, materials, map } of pieces) { body.remove(mesh); mesh.geometry.dispose(); map?.dispose(); materials?.solid.dispose(); materials?.edges.dispose(); } };
  /** What he has on, as far as hair that hangs is concerned. */
  const dress = () => over().map((s) => `${s.position.length}:${s.position[1]}:${s.position[s.position.length >> 1]}`).join();

  return {
    show(name, color) {
      const on = isGrown(name) ? name : null;
      if (on) {
        const wears = CUTS[on].hangs ? dress() : '', was = grown.get(on);
        if (was?.wears !== wears) { if (was) drop(was.pieces); grown.set(on, { wears, pieces: grow(on) }); }
      }
      worn = grown.get(on)?.pieces ?? null;
      if (worn && CUTS[on].big && tucked()) worn = worn.slice(0, 1);
      for (const { pieces } of grown.values()) for (const p of pieces) p.mesh.visible = p.soft.visible = !!worn?.includes(p);
      hue.set(color);
      const tint = (m) => { m.color.copy(hue); m.sheenColor.copy(hue); };
      for (const m of [sleek, matte, ...(worn ?? []).map((p) => p.materials)]) if (m) { tint(m.solid); tint(m.edges); }
      this.deform();
    },
    deform() { for (const p of worn ?? []) p.deform(); },
    dispose() {
      for (const { pieces } of grown.values()) drop(pieces);
      grown.clear();
      worn = null;
      for (const m of [sleek, matte]) { m?.solid.dispose(); m?.edges.dispose(); }
    },
  };
}
