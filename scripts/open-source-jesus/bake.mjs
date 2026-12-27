/**
 * Builds what Open Source Jesus wears and writes src/people/open-source-jesus/data.js. He is Paint Guy (src/people/paint) under it: his head, neck,
 * arms and feet are his, taken from there as he is made. Each piece is laid round him as he stands at rest, and weighted to move with him: a robe
 * and its sleeves, a mantle over his left shoulder, long hair, more beard, sandals and a ring of gold.
 *
 *     node scripts/open-source-jesus/bake.mjs
 */
import { writeFileSync } from 'node:fs';
import { BONES, BOUNDS, PARTS } from '../../src/people/paint/data.js';
import { decodePart } from '../../src/people/shonen.js';

const TAU = Math.PI * 2, OUT = new URL('../../src/people/open-source-jesus/data.js', import.meta.url);
const bone = Object.fromEntries(BONES.map(([n], i) => [n, i])), pivot = Object.fromEntries(BONES.map(([n, , p]) => [n, p]));
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise, 0 to 1. */
const noise = (p, by, seed = 0) => {
  const q = p.map((v) => v * by + seed + 50), i = q.map(Math.floor), f = q.map((v, k) => { const t = v - i[k]; return t * t * (3 - 2 * t); });
  let sum = 0;
  for (let c = 0; c < 8; c++) { const o = [c & 1, (c >> 1) & 1, c >> 2]; sum += hash(i[0] + o[0], i[1] + o[1], i[2] + o[2]) * o.reduce((w, k, a) => w * (k ? f[a] : 1 - f[a]), 1); }
  return sum;
};

// ---------------------------------------------------------------- shapes: { P: points, I: triangles }

/** A smooth way through `rows` (each a list of numbers) at `t`, 0 to 1. */
function through(rows, t) {
  const s = clamp(t) * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(s)), f = s - i, at = (k) => rows[clamp(k, 0, rows.length - 1)], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * f + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * f * f + (3 * v - a[k] - 3 * c[k] + d[k]) * f ** 3));
}
/** Rings of points joined up: `at(row 0 to 1, angle)`, its angle going round so that it is seen from outside when the rows go up. */
function rings(at, rows, sides, { capped = false } = {}) {
  const P = [], I = [];
  for (let r = 0; r <= rows; r++) for (let s = 0; s < sides; s++) P.push(at(r / rows, (s / sides) * TAU));
  for (let r = 0; r < rows; r++) for (let s = 0; s < sides; s++) { const a = r * sides + s, b = r * sides + ((s + 1) % sides); I.push(a, b, b + sides, a, b + sides, a + sides); }
  if (capped) for (const [r, up] of [[0, false], [rows, true]]) { const o = r * sides, mid = P.slice(o, o + sides).reduce((m, p) => add(m, p, 1 / sides), [0, 0, 0]), c = P.push(mid) - 1; for (let s = 0; s < sides; s++) I.push(c, ...(up ? [o + s, o + ((s + 1) % sides)] : [o + ((s + 1) % sides), o + s])); }
  return { P, I };
}
/** A tube along `points` ([x, y, z, radius]), `flat` of its thickness the one way; `closed` joins its ends. */
function tube(points, rows, sides, { flat = 1, closed = false } = {}) {
  const path = Array.from({ length: rows + 1 }, (_, i) => through(points, i / rows)), frames = [];
  let u = null;
  for (let i = 0; i <= rows; i++) {
    const w = unit(sub(path[closed && i === rows ? 1 : Math.min(rows, i + 1)].slice(0, 3), path[closed && i === 0 ? rows - 1 : Math.max(0, i - 1)].slice(0, 3)));
    u ??= Math.abs(w[1]) > 0.7 ? [1, 0, 0] : [0, 1, 0];
    u = unit(add(u, w, -dot(u, w)));
    frames.push([u, cross(w, u)]);
  }
  return rings((t, a) => { const i = Math.round(t * rows), [x, y] = frames[i], r = path[i][3]; return add(add(path[i].slice(0, 3), x, Math.cos(a) * r), y, Math.sin(a) * r * flat); }, rows, sides, { capped: !closed });
}
const joined = (...all) => { const P = [], I = []; for (const s of all) { const o = P.length; P.push(...s.P); I.push(...s.I.map((i) => i + o)); } return { P, I }; };
/** The way out of a shape at each of its points. */
function normals({ P, I }) {
  const N = P.map(() => [0, 0, 0]);
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [P[I[i]], P[I[i + 1]], P[I[i + 2]]], n = cross(sub(b, a), sub(c, a)); for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) N[I[i + k]][j] += n[j]; }
  return N.map(unit);
}
/** A sheet of cloth at(u, v) `nu` by `nv`, laid by `lay` (points in, points out), then given `thick`ness on the side `out` says is out. */
function cloth(at, nu, nv, lay, thick = 0.006) {
  const base = lay(Array.from({ length: (nu + 1) * (nv + 1) }, (_, i) => at((i % (nu + 1)) / nu, Math.floor(i / (nu + 1)) / nv))), I = [], n = nu + 1, all = base.length;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * n + i; I.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
  let N = normals({ P: base, I });
  // (Out is away from the middle of him.)
  const facing = base.reduce((s, p, i) => s + N[i][0] * p[0] + N[i][2] * (p[2] + 0.015), 0);
  if (facing < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; N = N.map((v) => v.map((x) => -x)); }
  const rim = [...Array.from({ length: nu }, (_, i) => i), ...Array.from({ length: nv }, (_, j) => j * n + nu), ...Array.from({ length: nu }, (_, i) => nv * n + nu - i), ...Array.from({ length: nv }, (_, j) => (nv - j) * n)];
  const J = [...I]; for (let i = 0; i < I.length; i += 3) J.push(I[i] + all, I[i + 2] + all, I[i + 1] + all);
  rim.forEach((a, k) => { const b = rim[(k + 1) % rim.length]; J.push(...(facing < 0 ? [a, b, b + all, a, b + all, a + all] : [a, b + all, b, a, a + all, b + all])); });
  return { P: [...base.map((p, i) => add(p, N[i], thick)), ...base], I: J };
}

// ---------------------------------------------------------------- him, to lay it on

const HAND = /^(hand|thumb|index|middle|ring|pinky)/, ARM = /^(arm|fore)/, names = BONES.map(([n]) => n);
const body = PARTS.filter((p) => ['neck', 'shirt', 'trousers', 'arm left', 'arm right'].includes(p.name)).flatMap((part) => {
  const d = decodePart(part, BOUNDS);
  return Array.from({ length: d.count }, (_, v) => ({ p: Array.from(d.position.subarray(v * 3, v * 3 + 3)), n: Array.from(d.normal.subarray(v * 3, v * 3 + 3)), w: [0, 1, 2, 3].map((k) => [d.skinIndex[v * 4 + k], d.skinWeight[v * 4 + k]]).filter(([, w]) => w > 0) }));
});
const top = (v) => names[v.w.reduce((a, b) => (b[1] > a[1] ? b : a))[0]];
/** Things to look up what is nearest among. */
const CELL = 0.03, spread = (list) => { const cells = new Map(); for (const v of list) { const k = v.p.map((x) => Math.floor(x / CELL)).join(); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(v); } return { cells, list }; };
function nearest({ cells, list }, p, many) {
  const at = p.map((x) => Math.floor(x / CELL)), found = [];
  for (let r = 0; r < 12; r++) {
    for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === r) for (const v of cells.get([at[0] + x, at[1] + y, at[2] + z].join()) ?? []) found.push([Math.hypot(...sub(v.p, p)), v]);
    if (found.length >= many) { found.sort((a, b) => a[0] - b[0]); if (found[many - 1][0] <= r * CELL) return found.slice(0, many); }
  }
  return (found.length >= many ? found : list.map((v) => [Math.hypot(...sub(v.p, p)), v])).sort((a, b) => a[0] - b[0]).slice(0, many);
}
/** His trunk and legs, without his arms or his t-shirt's sleeves; and his arms, without his hands. */
const trunk = spread(body.filter((v) => !HAND.test(top(v)) && !(ARM.test(top(v)) && (v.p[1] < 1.24 || Math.abs(v.p[0]) > 0.19)))), arms = spread(body.filter((v) => ARM.test(top(v)) && Math.abs(v.p[0]) > 0.13));

/** `points` let out till each lies `room` outside what is nearest it. */
const outside = (on, room, { over = -9, below = 9 } = {}) => (points) => points.map((given) => {
  let p = given;
  if (p[1] < over || p[1] > below) return p;
  for (let go = 0; go < 5; go++) {
    const near = nearest(on, p, 6); let off = 0, all = 0, n = [0, 0, 0];
    for (const [d, v] of near) { const w = 1 / (d * d + 1e-4); off += w * dot(sub(p, v.p), v.n); n = add(n, v.n, w); all += w; }
    off /= all; if (off >= room - 5e-4) break;
    p = add(p, unit(n), room - off);
  }
  return p;
});

/** The weights of a point: the four that count, summing to one. */
const four = (sum) => { const w = [...sum].filter(([, v]) => v > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), all = w.reduce((s, [, v]) => s + v, 0); return w.map(([b, v]) => [b, v / all]); };
const blend = (a, b, t) => { const sum = new Map(); for (const [list, k] of [[a, 1 - t], [b, t]]) for (const [n, w] of list) sum.set(n, (sum.get(n) ?? 0) + w * k); return four(sum); };
/** As what is nearest `on` is. */
const like = (on, many = 8) => (p) => { const sum = new Map(); for (const [d, v] of nearest(on, p, many)) for (const [b, w] of v.w) sum.set(b, (sum.get(b) ?? 0) + w / (d * d + 2e-4)); return four(sum); };
/** As a skirt: from his hips above, with the thigh and then the shin of the leg each side of it is over, and between the two in front and behind. */
const skirt = (p) => {
  const left = smooth(-0.115, 0.115, p[0]), down = smooth(0.95, 0.74, p[1]), low = smooth(0.58, 0.40, p[1]), sum = new Map([[bone.hips, 1 - down]]);
  for (const [S, k] of [['L', left], ['R', 1 - left]]) { sum.set(bone[`thigh${S}`], down * k * (1 - low)); sum.set(bone[`shin${S}`], down * k * low); }
  return four(sum);
};
const onTrunk = like(trunk), dressed = (p) => { const t = smooth(1.04, 0.94, p[1]); return t <= 0 ? onTrunk(p) : t >= 1 ? skirt(p) : blend(onTrunk(p), skirt(p), t); };
const rigid = (n) => () => [[bone[n], 1]];
const hostOf = ({ P, I }, weigh) => { const N = normals({ P, I }); return spread(P.map((p, i) => ({ p, n: N[i], w: weigh(p) }))); };

// ---------------------------------------------------------------- what he wears

const HEM = 0.125, WIDE = 0.292, DEEP = 0.80, BACK = -0.012;
const folds = (a, t) => 1 + t * (0.055 * Math.sin(a * 7 + 0.4) + 0.030 * Math.sin(a * 15 + 1.3) + 0.018 * Math.sin(a * 4 + 2));
const SKIRT = [[WIDE, HEM], [WIDE * 0.955, 0.25], [WIDE * 0.86, 0.43], [0.216, 0.70], [0.184, 0.90], [0.174, 1.0]], CHEST = [[0.174, 1.0], [0.180, 1.12], [0.190, 1.24], [0.186, 1.33], [0.150, 1.405], [0.088, 1.462]];
const round = (r, y, a, t = 0, deep = DEEP) => { const k = r * folds(a, t); return [Math.sin(a) * k, y, Math.cos(a) * k * deep + BACK * smooth(0.8, 1.2, y)]; };
const skirtAt = (y, a, out = 0) => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (through(SKIRT, m)[1] < y) lo = m; else hi = m; } return round(through(SKIRT, lo)[0] + out, y, a, (1 - lo) ** 0.8); };
const fitted = outside(trunk, 0.013, { over: 0.93 });
const below = rings((t, a) => { const [r, y] = through(SKIRT, t); return round(r, y, a, (1 - t) ** 0.8); }, 34, 84), above = rings((t, a) => { const [r, y] = through(CHEST, t); return round(r, y, a, 0, mix(DEEP, 0.76, t)); }, 26, 84);
// (One robe, its two halves sewn at the waist: the last ring of the one is the first of the other.)
const robe = { P: fitted([...below.P, ...above.P.slice(84)]), I: [...below.I, ...above.I.map((i) => i + 34 * 84)] };
const host = hostOf(robe, dressed), onRobe = like(host, 6);

const sleeve = (m) => {
  const ways = [[0.138, 1.372, -0.018, 0.070], [0.176, 1.30, -0.018, 0.074], [0.200, 1.20, -0.018, 0.066], [0.222, 1.09, -0.018, 0.066], [0.232, 0.99, -0.002, 0.074], [0.242, 0.893, 0.013, 0.086]].map(([x, ...q]) => [x * m, ...q]);
  const s = tube(ways, 34, 40), N = 35 * 40; // (Open at both ends: its caps come off.)
  const P = s.P.slice(0, N).map((p, i) => { const c = through(ways, Math.floor(i / 40) / 34).slice(0, 3), t = Math.floor(i / 40) / 34, a = ((i % 40) / 40) * TAU; return add(c, sub(p, c), 1 + 0.06 * smooth(0.35, 1, t) * Math.sin(a * 5 + t * 5) + 0.035 * Math.sin(t * 40) * smooth(0.35, 0.5, t) * (1 - smooth(0.6, 0.75, t))); });
  return { P: outside(arms, 0.010)(P), I: s.I.filter((_, i) => { const o = i - (i % 3); return s.I[o] < N && s.I[o + 1] < N && s.I[o + 2] < N; }) };
};
const cuffs = [1, -1].map((m) => { const at = (t, a) => { const c = [mix(0.2400, 0.2435, t) * m, mix(0.913, 0.884, t), mix(0.010, 0.0145, t)], r = mix(0.0885, 0.0925, t) * (1 + 0.06 * Math.sin(a * 5 + 5)); return [c[0] + Math.sin(a) * r, c[1], c[2] + Math.cos(a) * r]; }; return { ...rings((t, a) => at(1 - t, a), 5, 40), m }; });
const hem = rings((t, a) => { const y = mix(HEM - 0.010, HEM + 0.045, t); return skirtAt(Math.max(HEM, y), a, 0.006).map((v, i) => (i === 1 ? y : v)); }, 6, 84);
const belt = (() => { const b = rings((t, a) => { const p = round(0.180 + 0.008 * Math.sin(Math.PI * t), mix(0.975, 1.020, t), a); return p; }, 6, 72); return { P: outside(host, 0.007)(b.P).map((p, i) => add(p, unit([p[0], 0, p[2]]), 0.005 * Math.sin((Math.PI * Math.floor(i / 72)) / 6))), I: b.I }; })();

/** The mantle: over his left shoulder and across to his right hip, before and behind, in folds; `s` is 1 in front. */
const sash = (s) => (u, v) => { const w = 0.074 + 0.050 * v, a = (u - 0.5) * 2 * w, x = 0.128 - 0.262 * v + a * 0.86 - 0.03 * Math.sin(v * 3.1), y = 1.472 - 0.50 * v - a * 0.50; return [x, Math.min(y, 1.492 - Math.abs(x - 0.1) * 0.35), s * 0.10 * Math.sqrt(Math.max(0.05, 1 - (x / 0.235) ** 2)) + BACK]; };
const pleats = (deep) => (points, n) => points.map((p, i) => add(p, unit([p[0], 0, p[2]]), deep * (0.5 + 0.5 * Math.sin(((i % n) / (n - 1)) * 19 + Math.floor(i / n) * 0.11))));
const sashes = [1, -1].map((s) => cloth(sash(s), 26, 34, (P) => pleats(0.009)(outside(host, 0.010)(P), 27)));
// Where it is gathered on the shoulder, and what hangs from there down his back.
const gather = (() => { const t = tube([[0.118, 1.415, 0.100, 0.050], [0.122, 1.452, 0.062, 0.058], [0.126, 1.468, 0, 0.060], [0.122, 1.452, -0.070, 0.058], [0.112, 1.405, -0.118, 0.050]], 22, 26, { flat: 0.42 }); return { P: t.P.map((p, i) => add(p, [0, 1, 0], 0.006 * Math.sin((i % 26) * 1.45))), I: t.I }; })();
const behind = normals(sashes[1]), tail = cloth((u, v) => { const x = (u - 0.5) * 2, y = 1.43 - v * 1.10, w = 0.135 + 0.150 * v; return [x * w + 0.02 * (1 - v), y - 0.03 * x * x * (1 - v), -mix(0.13, 0.235, smooth(0, 1, v)) * Math.sqrt(Math.max(0.06, 1 - ((x * w) / 0.36) ** 2)) - 0.016 * Math.cos(x * 10) * v]; }, 30, 46, outside(spread([...host.list, ...sashes[1].P.map((p, i) => ({ p, n: behind[i], w: [] })).filter((_, i, all) => i < all.length / 2)]), 0.012));

const HEAD = [0, 1.6325, 0.014], turnedBack = (p, a = -0.18) => { const [x, y, z] = p, c = Math.cos(a), s = Math.sin(a); return [x + HEAD[0], y * c - z * s + HEAD[1], y * s + z * c + HEAD[2]]; };
const cap = (() => {
  // (Low behind, and up over the forehead in front, parted in the middle.)
  const s = rings((t, a) => { const face = Math.max(0, Math.cos(a)) ** 0.8, part = 0.05 * Math.exp(-((a > Math.PI ? a - TAU : a) ** 2) / 0.05), low = -0.55 + face * 1.12 + part * 1.2, lat = mix(low, Math.PI / 2 - 0.02, t), k = 1 + 0.020 * Math.sin(a * 17 + t * 4) * (1 - t) + 0.012 * Math.sin(a * 31 + 1) * (1 - t); return turnedBack([Math.sin(a) * Math.cos(lat) * 0.1225 * k, Math.sin(lat) * 0.168 * k, Math.cos(a) * Math.cos(lat) * 0.1475 * k]); }, 22, 72, { capped: false });
  const c = s.P.push(turnedBack([0, 0.169, 0])) - 1; for (let i = 0; i < 72; i++) s.I.push(c, 22 * 72 + i, 22 * 72 + ((i + 1) % 72)); return s;
})();
const LOCKS = 19;
const locks = joined(...Array.from({ length: LOCKS }, (_, i) => {
  const a = Math.PI + (i / (LOCKS - 1) - 0.5) * 4.05, x = Math.sin(a), z = Math.cos(a), l = 0.285 + 0.075 * hash(i, 3, 1), w = 0.9 + 0.35 * hash(i, 8, 2), out = z > 0.1 ? 0.012 : 0.02, wave = (k) => 0.007 * Math.sin(k * 2.3 + i * 1.9);
  return tube([[x * 0.104, 1.685, z * 0.122 + 0.006, 0.024 * w], [x * 0.121, 1.60, z * 0.138 + 0.002, 0.030 * w], [x * (0.126 + wave(1)), 1.52, z * 0.140 - 0.004, 0.030 * w], [x * (0.126 + wave(2) + out * 0.4), 1.575 - l * 0.62, z * (0.142 + out) - 0.010, 0.027 * w], [x * (0.120 + wave(3) + out), 1.575 - l * 0.86, z * (0.146 + out) - 0.014, 0.018 * w], [x * (0.110 + out), 1.575 - l, z * (0.140 + out) - 0.014, 0.003]], 20, 11, { flat: 0.72 });
}));
const beard = (() => { const long = 0.125, wide = 0.064, s = rings((t, a) => { const [r, y] = through([[0.004, -long], [wide * 0.44, -long * 0.84], [wide * 0.80, -long * 0.50], [wide * 1.0, -long * 0.12], [wide * 0.96, 0.035], [wide * 0.62, 0.066]], t), k = r * (1 + 0.075 * Math.sin(a * 7 + t * 5) * (1.1 - t) + 0.035 * Math.sin(a * 15 + 2)); return [Math.sin(a) * k + 0.010 * (1 - t) ** 2, y * 0.995 + 1.515, Math.cos(a) * k * 0.60 + 0.086 - 0.10 * y * 0.6]; }, 24, 44, { capped: true }); return s; })();

const RING = 0.226, halo = tube(Array.from({ length: 65 }, (_, i) => { const a = (i / 64) * TAU; return [Math.sin(a) * RING, 1.700 + Math.cos(a) * RING, -0.128, 0.0125 + 0.0012 * Math.sin(a * 5)]; }), 96, 12, { closed: true });
const ankle = (m) => tube([[0.084, 0.47, 0.004, 0.052], [0.088, 0.36, -0.010, 0.054], [0.092, 0.22, -0.022, 0.042], [0.095, 0.115, -0.024, 0.037]].map(([x, ...q]) => [x * m, ...q]), 14, 22);
const strap = (m) => joined(...[[0.042, 0.096, 0.052], [0.078, 0.080, 0.055], [0.110, 0.062, 0.052]].map(([z, h, w]) => tube(Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [(0.108 + z * 0.10) * m + Math.sin(a) * w, 0.012 + Math.cos(a) * h, z, 0.0085]; }), 20, 8, { flat: 1 })), tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * TAU; return [0.0955 * m + Math.sin(a) * 0.047, 0.128 + 0.008 * Math.cos(a), -0.024 + Math.cos(a) * 0.050, 0.0085]; }), 36, 8, { closed: true }), tube([[0.105 * m, 0.108, 0.036, 0.007], [0.111 * m, 0.090, 0.078, 0.007], [0.116 * m, 0.072, 0.112, 0.007]], 8, 7));

/** Strokes of the brush: ribbons along `ways` (each a list of [point, out]), `w` wide, thin at their ends. uv runs along, and across. */
function ribbons(ways) {
  const P = [], I = [], N = [], uv = [];
  for (const { along, w } of ways) along.forEach(([p, n], i) => {
    const t = i / (along.length - 1), way = sub(along[Math.min(along.length - 1, i + 1)][0], along[Math.max(0, i - 1)][0]), side = unit(cross(n, way)), r = (w / 2) * (0.45 + 0.55 * Math.sin(Math.PI * (0.12 + 0.83 * t))), o = P.length;
    P.push(add(p, side, -r), add(p, side, r)); N.push(n, n); uv.push([t, 0], [t, 1]);
    if (i) I.push(o - 2, o, o + 1, o - 2, o + 1, o - 1);
  });
  return { P, I, N, uv };
}
/** A stroke on a surface `at(t)`, laid `lift` off what is nearest it. */
const drawn = (on, at, w, lift = 0.0025, n = 13) => ({ w, along: outside(on, lift)(Array.from({ length: n }, (_, i) => at(i / (n - 1)))).map((p) => [p, unit(nearest(on, p, 4).reduce((s, [, v]) => add(s, v.n), [0, 0, 0]))]) });
const robeMarks = ribbons([
  ...Array.from({ length: 17 }, (_, i) => { const a = (i / 17) * TAU + 0.15 * Math.sin(i * 7), from = 0.21 + 0.05 * hash(i, 1, 1), l = 0.20 + 0.34 * hash(i, 2, 5); return drawn(host, (t) => skirtAt(from + l * t, a + 0.04 * Math.sin(i + t * 2), 0.003), 0.012 + 0.012 * hash(i, 5, 2)); }),
  ...[[0.06, 0.96, 0.10, 0.80], [-0.10, 0.95, -0.12, 0.82], [0.12, 1.05, 0.13, 1.17], [0.03, 0.95, 0.03, 0.85]].map(([x0, y0, x1, y1], i) => drawn(host, (t) => [mix(x0, x1, t), mix(y0, y1, t), 0.14], 0.010 + 0.002 * i, 0.0025, 9)),
]);
const mantleOn = [0, 1].map((k) => { const N = normals(sashes[k]), n = sashes[k].P.length / 2; return spread(sashes[k].P.slice(0, n).map((p, i) => ({ p, n: N[i], w: [] }))); });
const mantleMarks = ribbons([0, 1].flatMap((k) => [[0.16, 0.08, 0.62], [0.30, 0.34, 0.95], [0.46, 0.05, 0.55], [0.60, 0.42, 0.96], [0.76, 0.10, 0.70], [0.88, 0.48, 0.92]].map(([u, v0, v1], i) => drawn(mantleOn[k], (t) => { const q = sash(k ? -1 : 1)(u + 0.03 * Math.sin(t * 3 + i), mix(v0, v1, t)); return add(q, [0, 0, 1], k ? -0.03 : 0.03); }, 0.013 + 0.007 * hash(i, k, 4), 0.002))));

// ---------------------------------------------------------------- written down

const down = (from, to) => (p) => smooth(from, to, p[1]);
const locksLike = (p) => { const t = 0.75 * smooth(1.50, 1.30, p[1]); return four(new Map([[bone.head, 1 - t], [bone.neck, t * 0.35], [bone.chest, t * 0.65]])); };
const leg = (S) => (p) => { const t = smooth(0.15, 0.09, p[1]); return four(new Map([[bone[`shin${S}`], 1 - t], [bone[`foot${S}`], t]])); };
const toes = (S) => (p) => { const t = smooth(0.055, 0.085, p[2]); return four(new Map([[bone[`foot${S}`], 1 - t], [bone[`toes${S}`], t]])); };
const onSash = (p) => onRobe(p), below98 = (p) => { const t = smooth(1.04, 0.94, p[1]); return t >= 1 ? skirt(p) : blend(onRobe(p), skirt(p), t); };
/** How deep the wash is laid at a point (uv.y): deeper `in` its folds and toward its foot. */
const PIECES = [
  ['robe', 'robe', robe, dressed, (p) => 0.30 + 0.35 * noise(p, 5, 3) + 0.22 * down(0.95, 0.15)(p)],
  ['sleeve left', 'robe', sleeve(1), like(arms), (p) => 0.34 + 0.40 * noise(p, 6, 8)],
  ['sleeve right', 'robe', sleeve(-1), like(arms), (p) => 0.34 + 0.40 * noise(p, 6, 9)],
  ['trim', 'gold', joined(hem, ...cuffs), (p) => (p[1] < 0.5 ? skirt(p) : like(arms)(p)), (p) => 0.25 + 0.5 * noise(p, 9, 4)],
  ['belt', 'strap', belt, onRobe, (p) => 0.3 + 0.5 * noise(p, 12, 6)],
  ['mantle', 'mantle', joined(...sashes, gather), onSash, (p) => 0.28 + 0.5 * noise(p, 6, 12)],
  ['mantle tail', 'mantle', tail, below98, (p) => 0.35 + 0.5 * noise(p, 5, 14)],
  ['hair', 'hair', joined(cap, locks), locksLike, (p) => 0.30 + 0.45 * noise(p, 10, 2)],
  ['beard', 'beard', beard, rigid('jaw'), (p) => 0.35 + 0.4 * noise(p, 11, 7)],
  ['halo', 'gold', halo, rigid('head'), (p) => 0.2 + 0.55 * noise(p, 7, 5)],
  ['shin left', 'foot', ankle(1), leg('L'), () => 0.5], ['shin right', 'foot', ankle(-1), leg('R'), () => 0.5],
  ['strap left', 'strap', strap(1), toes('L'), () => 0.6], ['strap right', 'strap', strap(-1), toes('R'), () => 0.6],
  ['robe marks', 'pleat', robeMarks, onRobe], ['mantle marks', 'drape', mantleMarks, onSash],
];
const every = PIECES.flatMap(([, , s]) => s.P), lo = [0, 1, 2].map((k) => Math.floor(Math.min(...every.map((p) => p[k])) * 1e4) / 1e4 - 1e-3), hi = [0, 1, 2].map((k) => Math.ceil(Math.max(...every.map((p) => p[k])) * 1e4) / 1e4 + 1e-3);
lo[1] = 0;
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const written = PIECES.map(([name, material, shape, weigh, deep]) => {
  const n = shape.P.length, N = shape.N ?? normals(shape), q = new Int16Array(n * 3), n8 = new Int8Array(n * 3), uv = new Uint16Array(n * 2), bones = new Uint8Array(n * 4), weight = new Uint8Array(n * 4);
  if (n > 65535) throw new Error(`${name}: ${n} points`);
  shape.P.forEach((p, i) => {
    for (let k = 0; k < 3; k++) { q[i * 3 + k] = Math.round(((p[k] - lo[k]) / (hi[k] - lo[k])) * 65535) - 32768; n8[i * 3 + k] = Math.round(N[i][k] * 127); }
    // (uv.x is how much of the pen's line there is round him here: it comes and goes.)
    const [u, v] = shape.uv?.[i] ?? [smooth(0.36, 0.56, noise(p, 7, 21)), clamp(deep(p))];
    uv.set([Math.round(u * 65535), Math.round(v * 65535)], i * 2);
    const w = weigh(p), bytes = w.map(([, x]) => Math.round(x * 255)); bytes[0] += 255 - bytes.reduce((s, x) => s + x, 0);
    w.forEach(([b], k) => { bones[i * 4 + k] = b; weight[i * 4 + k] = bytes[k]; });
  });
  console.log(name.padEnd(14), String(n).padStart(6), 'points', String(shape.I.length / 3).padStart(6), 'triangles');
  return `  { name: '${name}', material: '${material}', count: ${n}, position: '${b64(q)}', normal: '${b64(n8)}', index: '${b64(Uint16Array.from(shape.I))}', bone: '${b64(bones)}', weight: '${b64(weight)}', uv: '${b64(uv)}' },`;
});
const out = `/** What Open Source Jesus wears (people/open-source-jesus.js). Written by scripts/open-source-jesus/bake.mjs; not edited by hand. */
export const BOUNDS = ${JSON.stringify([lo, hi]).replace(/,/g, ', ')};
export const PARTS = [
${written.join('\n')}
];
`;
writeFileSync(OUT, out);
console.log(`src/people/open-source-jesus/data.js: ${(out.length / 1024) | 0} KB; ${lo} to ${hi}; knee ${pivot.shinL[1]}`);
