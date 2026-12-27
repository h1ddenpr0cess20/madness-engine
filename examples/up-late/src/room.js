/**
 * What there is of his place: only what he is on, what he looks at and what lights him. Around 2005: every screen is a tube. Each set is a group of its own,
 * in meters, with him at the middle of it facing +z.
 */
import * as GFX from 'madness-engine/gfx';
import { Build, ball, box, can, curve, stuffed, tube, turned } from './build.js';
import { hash } from './montage.js';

const TAU = 2 * Math.PI, ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i));
const COUCH = '#5b5140', SEAM = '#2b261d', STEEL = '#9a9d9c', SILVER = '#8f9494', DARK = '#1f2322', BEIGE = '#9a937f', PALE = '#a9aa9c', WOOD = '#4e3c2a', RED = '#7e2a22';

/** A glass ashtray, and the evening so far in it. */
function ashtray(b, [x, y, z], n = 9) {
  b.add(turned([[0.001, 0], [0.062, 0], [0.070, 0.006], [0.074, 0.030], [0.068, 0.034], [0.062, 0.030], [0.052, 0.012], [0.001, 0.010]], 32), '#5d6b63', { at: [x, y, z], kind: 2 });
  b.add(turned([[0.001, 0.016], [0.030, 0.016], [0.052, 0.013]], 20), '#6d6b64', { at: [x, y, z], line: false });
  for (let i = 0; i < n; i++) { const a = hash(i) * TAU, r = 0.018 + 0.03 * hash(i + 9), t = [0.5 - hash(i + 4) * 0.9, hash(i + 2) * TAU, 1.57 - 0.5 * hash(i + 6)], at = [x + Math.cos(a) * r, y + 0.024 + 0.012 * hash(i + 7), z + Math.sin(a) * r]; b.add(can(0.0040, 0.026, 0.0008, 10), '#a8652c', { at, turn: t }); b.add(can(0.0039, 0.010, 0.001, 10), i % 2 ? '#c9c8bd' : '#55534e', { at, turn: [t[0] + Math.PI, t[1], t[2]] }); }
}
/** A tall thin can of something with too much sugar in it. */
function drink(b, at, turn = [0, 0, 0], color = '#3c5c2e') {
  b.add(turned([[0.001, 0.002], [0.020, 0], [0.0225, 0.004], [0.0265, 0.012], [0.0265, 0.148], [0.0235, 0.158], [0.0238, 0.161], [0.0215, 0.161], [0.0205, 0.157], [0.001, 0.157]], 26), (p) => (p[1] < 0.013 || p[1] > 0.147 ? [0.30, 0.32, 0.31] : (Math.floor((Math.atan2(p[2], p[0]) + 3.2) * 1.6 + p[1] * 26) % 3 ? [0.018, 0.022, 0.020] : [0.05, 0.13, 0.03])), { at, turn, kind: 2 });
  void color;
}
const phone = (b, at, turn) => { const c = '#6b7274'; b.add(box(0.046, 0.013, 0.086, 0.006), c, { at, turn }); b.add(box(0.030, 0.002, 0.022, 0.001), '#23302f', { at: [at[0], at[1] + 0.007, at[2] - 0.016], turn, kind: 2, line: false }); b.add(can(0.004, 0.018, 0.001, 10), DARK, { at: [at[0] + 0.018, at[1] + 0.001, at[2] - 0.048], turn: [-1.57, 0, 0] }); };
const disc = (b, at, turn, c = '#8d958f') => b.add(turned([[0.008, 0], [0.060, 0], [0.060, 0.0012], [0.008, 0.0012]], 36), c, { at, turn, kind: 2 });
/** A cord that lies as it fell. */
const cord = (b, keys, r = 0.004) => b.add(tube(curve(keys, 10), r, 7), '#141716');

function couch(b) {
  const W = 1.86, seat = 0.205;
  b.add(box(W + 0.06, 0.17, 0.80, 0.03), COUCH, { at: [0, 0.165, 0.02] });
  for (const x of [-1, 1]) for (const z of [-0.33, 0.36]) b.add(turned([[0.001, 0], [0.018, 0], [0.026, 0.075], [0.001, 0.08]], 14), WOOD, { at: [x * 0.86, 0, z] });
  // The seat: he has sat at this end of it for years.
  for (const [i, x] of [-0.61, 0, 0.61].entries()) {
    const at = [x, 0.25 + seat / 2 - 0.02, 0.06]; b.add(stuffed(0.604, seat - 0.03, 0.72, 0.045, 0.026, i === 1 ? [[0.0, -0.04, 0.22, 0.040]] : [[0.05, 0.02, 0.2, 0.012]], i), COUCH, { at, soft: true });
    for (const y of [-0.055, 0.055]) b.add(tube(piping(0.612, 0.728, 0.05, y + 0.004), 0.0048, 6, true), SEAM, { at, line: false });
  }
  for (const [i, x] of [-0.61, 0, 0.61].entries()) {
    const at = [x, 0.655, -0.275], turn = [-0.17 - (i === 1 ? 0.03 : 0), 0, i === 0 ? 0.02 : 0]; b.add(stuffed(0.60, 0.20, 0.45, 0.06, 0.030, [], i + 5), COUCH, { at, turn: [turn[0] + Math.PI / 2, 0, turn[2]] });
    b.add(ball(0.009, 8), SEAM, { at: [x, 0.665, -0.158] });
  }
  b.add(box(W + 0.05, 0.62, 0.16, 0.05), COUCH, { at: [0, 0.53, -0.405], turn: [-0.12, 0, 0] });
  for (const x of [-1, 1]) {
    b.add(box(0.20, 0.42, 0.84, 0.045), COUCH, { at: [x * 1.01, 0.33, 0.02] });
    b.add(stuffed(0.25, 0.13, 0.88, 0.06, 0.012, [[0, 0.1, 0.16, 0.010]], x + 3), COUCH, { at: [x * 1.015, 0.575, 0.03] });
    b.add(tube(ring(40, (a) => [Math.cos(a) * 0.112, Math.sin(a) * 0.056, 0]), 0.0045, 6, true), SEAM, { at: [x * 1.015, 0.575, 0.475], line: false });
  }
  // A pillow that has been slept on, and a blanket over the far arm.
  b.add(stuffed(0.44, 0.13, 0.40, 0.055, 0.05, [[0, 0, 0.14, 0.04]], 8), '#59645c', { at: [-0.66, 0.56, -0.02], turn: [-0.95, 0.35, 0.18] });
  return b;
}
/** The back of a tube set: it goes in from `w` by `h` at the front (+z) to `end` of that, first slowly and then all at once. */
const shell = (w, h, d, end) => box(w, h, d, 0.03, { m: 16, round: 4, bend: (p, u) => { const t = (1 - u[2]) / 2, k = 1 - (1 - end) * (0.22 * t + 0.78 * t ** 2.6); return [p[0] * k, p[1] * k - 0.02 * t * h, p[2]]; } });
const piping = (w, d, r, y) => { const out = [], c = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; c.forEach(([x, z], i) => { for (let j = 0; j <= 5; j++) { const a = (i * TAU) / 4 + (j / 5) * (TAU / 4); out.push([x * (w / 2 - r) + Math.cos(a) * r, y, z * (d / 2 - r) + Math.sin(a) * r]); } for (let j = 1; j < 5; j++) { const [x2, z2] = c[(i + 1) % 4], a = ((i + 1) * TAU) / 4, p = [x * (w / 2 - r) + Math.cos(a) * r, z * (d / 2 - r) + Math.sin(a) * r], q = [x2 * (w / 2 - r) + Math.cos(a) * r, z2 * (d / 2 - r) + Math.sin(a) * r]; out.push([p[0] + (q[0] - p[0]) * (j / 5), y, p[1] + (q[1] - p[1]) * (j / 5)]); } }); return out; };

/** The glass of a tube, bulging: `w` by `h`, facing +z, with the picture on it. */
function glass(w, h, bulge, material) {
  const n = 14, g = new GFX.BufferGeometry(), P = [], N = [], U = [], I = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1, pull = 1 - 0.018 * (u * u * v * v); P.push((u * w * pull) / 2, (v * h * pull) / 2, bulge * (1 - 0.5 * (u * u + v * v))); const m = [bulge * u * 2 / w, bulge * v * 2 / h, 1], l = Math.hypot(...m); N.push(...m.map((q) => q / l)); U.push(i / n, j / n); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = i * (n + 1) + j; I.push(q, q + n + 1, q + n + 2, q, q + n + 2, q + 1); }
  for (const [name, a, k] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(name, new GFX.BufferAttribute(new Float32Array(a), k)); g.setIndex(I);
  const m = new GFX.Mesh(g, material); m.frustumCulled = false; return m;
}
/** The frame round a screen `w` by `h`: four soft bars, `t` wide, and a dark lip inside it. It faces +z. */
function bezel(b, w, h, t, [x, y, z], color, low = t) {
  const W = w + 2 * t; b.add(box(W, t, 0.05, 0.012), color, { at: [x, y + h / 2 + t / 2, z] }); b.add(box(W, low, 0.05, 0.012), color, { at: [x, y - h / 2 - low / 2, z] });
  for (const s of [-1, 1]) b.add(box(t, h + 0.02, 0.05, 0.012), color, { at: [x + s * (w / 2 + t / 2), y, z] });
  for (const s of [-1, 1]) { b.add(box(w + 0.012, 0.014, 0.03, 0.005), '#0d100f', { at: [x, y + s * (h / 2 + 0.002), z + 0.006], line: false }); b.add(box(0.014, h + 0.012, 0.03, 0.005), '#0d100f', { at: [x + s * (w / 2 + 0.002), y, z + 0.006], line: false }); }
}
export const TV = { w: 0.560, h: 0.420, at: [0, 0.80, 2.32] };
/** The television, silver as they were then, on a crate, with a DVD player and everything that never got put back in its case. It faces him. */
function television(b) {
  // (Built facing +z, and turned about by its group.)
  bezel(b, TV.w, TV.h, 0.052, [0, 0, 0], SILVER, 0.105);
  b.add(box(0.655, 0.565, 0.10, 0.02), '#3b4040', { at: [0, -0.026, -0.065] });
  b.add(shell(0.63, 0.535, 0.36, 0.58), '#2c3030', { at: [0, -0.026, -0.29] });
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.add(box(0.012, 0.003, 0.004, 0.001), '#2a2e2e', { at: [s * 0.245, -0.236 - i * 0.0075, 0.026], line: false });
  for (let i = 0; i < 5; i++) b.add(box(0.020, 0.008, 0.008, 0.003), '#5d6262', { at: [-0.06 + i * 0.030, -0.285, 0.026] });
  b.add(can(0.013, 0.010, 0.002, 18), '#5d6262', { at: [0.150, -0.268, 0.022], turn: [1.57, 0, 0] }); b.add(ball(0.0035, 6), [0.55, 0.03, 0.02], { at: [0.190, -0.268, 0.027], kind: 1, line: false });
  // Rabbit ears, and the foil that got it the one good channel.
  b.add(ball(0.028, 12), DARK, { at: [0, 0.262, -0.10] });
  for (const [s, x, y] of [[1, 0.30, 0.42], [-1, 0.20, 0.50]]) { const to = [s * x, 0.262 + y, -0.13]; b.add(tube([[0, 0.268, -0.10], [to[0] * 0.5, 0.268 + (y * 0.5), -0.115], to], 0.0026, 7), STEEL); b.add(ball(0.0055, 8), STEEL, { at: to }); }
  b.add(stuffed(0.052, 0.036, 0.030, 0.01, 0.008, [], 4), '#a9afad', { at: [0.262, 0.262 + 0.366, -0.126], turn: [0.3, 0.4, -0.6], kind: 2 });
  // The player, the crate it all stands on, discs, and a console with its lead across the floor.
  b.add(box(0.40, 0.046, 0.27, 0.006), '#2b2f2f', { at: [0.02, -0.365, -0.10] }); b.add(box(0.13, 0.012, 0.003, 0.001), '#1b1f1e', { at: [-0.06, -0.358, 0.036], line: false }); for (let i = 0; i < 4; i++) b.add(box(0.012, 0.018, 0.004, 0.001), i < 2 ? [0.02, 0.30, 0.16] : [0.02, 0.30, 0.16], { at: [0.075 + i * 0.017 + (i > 1 ? 0.008 : 0), -0.365, 0.036], kind: 1, line: false });
  b.add(box(0.80, 0.030, 0.46, 0.006), WOOD, { at: [0, -0.405, -0.12] }); for (const s of [-1, 1]) b.add(box(0.030, 0.36, 0.44, 0.005), WOOD, { at: [s * 0.37, -0.60, -0.12] }); b.add(box(0.72, 0.022, 0.43, 0.005), WOOD, { at: [0, -0.70, -0.12] }); b.add(box(0.72, 0.34, 0.015, 0.004), '#33271b', { at: [0, -0.59, -0.33] });
  for (let i = 0; i < 11; i++) b.add(box(0.0145, 0.186 + 0.004 * hash(i), 0.135, 0.002), ['#2a3a44', '#4b2420', '#23291f', '#6a675a', '#1d2024'][i % 5], { at: [-0.29 + i * 0.0165, -0.595, -0.06 - 0.02 * hash(i + 3)], turn: [0, 0, i > 8 ? -0.16 : 0] });
  b.add(box(0.27, 0.085, 0.20, 0.010), '#17191d', { at: [0.17, -0.645, -0.06] }); b.add(box(0.24, 0.004, 0.003, 0.001), '#3a4a63', { at: [0.17, -0.632, 0.041], line: false });
  disc(b, [-0.27, -0.388, 0.03], [0.02, 0, 0.02]); disc(b, [-0.25, -0.385, 0.0], [0.05, 0, -0.03], '#6d6552');
  cord(b, [[0.12, -0.66, 0.05], [0.16, -0.76, 0.22], [0.36, -0.795, 0.42], [0.22, -0.795, 0.72], [0.50, -0.795, 0.86], [0.44, -0.790, 1.10]]); pad(b, [0.44, -0.775, 1.16], [0, 0.5, 0]);
}
/** A game pad, left where it was put down. */
function pad(b, [x, y, z], turn) { const g = new Build(), c = '#22262a'; g.add(box(0.11, 0.026, 0.055, 0.013), c); for (const s of [-1, 1]) { g.add(tube(curve([[s * 0.048, 0, -0.004], [s * 0.062, -0.003, 0.030], [s * 0.066, -0.010, 0.066]], 6), (t) => 0.020 - 0.006 * t, 12), c); g.add(ball(0.0135, 9), c, { at: [s * 0.066, -0.010, 0.066] }); g.add(can(0.0075, 0.010, 0.002, 12), '#33383d', { at: [s * 0.022, 0.012, 0.018] }); } for (let i = 0; i < 4; i++) g.add(can(0.0038, 0.004, 0.001, 9), '#767c7e', { at: [0.040 + 0.010 * Math.cos(i * 1.571), 0.012, -0.004 + 0.010 * Math.sin(i * 1.571)], line: false }); merge(b, g, [x, y, z], turn); }
function merge(b, g, at, turn) { const first = b.I.length; const P = [], N = []; for (let i = 0; i < g.P.length; i += 3) { P.push(g.P.slice(i, i + 3)); N.push(g.N.slice(i, i + 3)); } const from = b.C.length; b.add({ P, N, I: g.I }, [0, 0, 0], { at, turn }); for (let i = 0; i < g.C.length; i++) b.C[from + i] = g.C[i]; const u = b.U.length - g.U.length; for (let i = 0; i < g.U.length; i++) b.U[u + i] = g.U[i]; b.solids.splice(-1, 1, ...g.solids.map(([p, q]) => [p + first, q + first])); }

/** The low table at his side: a crate, a pizza box, cans, the ashtray, his phone. */
export const TABLE = { at: [0.88, 0.31, 0.98] };
function table(b) {
  const [x, y, z] = TABLE.at; b.add(box(0.62, 0.028, 0.42, 0.006), WOOD, { at: [x, y - 0.014, z] });
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.add(box(0.036, y - 0.028, 0.036, 0.004), WOOD, { at: [x + s * 0.27, (y - 0.028) / 2, z + q * 0.17] });
  b.add(box(0.33, 0.036, 0.33, 0.004), '#8a7a5b', { at: [x + 0.11, y + 0.019, z + 0.01], turn: [0, 0.16, 0] }); b.add(box(0.33, 0.005, 0.33, 0.002), '#94855f', { at: [x + 0.14, y + 0.055, z + 0.02], turn: [0.0, 0.22, 0.10] });
  ashtray(b, [x - 0.17, y, z - 0.07]); drink(b, [x - 0.24, y, z + 0.09]); drink(b, [x - 0.17, y, z + 0.13]); drink(b, [x + 0.06, 0.027, z - 0.32], [1.57, 0, 0.7]); phone(b, [x - 0.07, y + 0.007, z + 0.13], [0, -0.5, 0]);
}

export const DESK = { top: 0.735, keys: 0.7694, screen: [0, 1.045, 0.735], w: 0.335, h: 0.252 };
/** The desk: a beige monitor as deep as it is wide, keys with a shine on them, and a chair that leans. */
function desk(b) {
  const y = DESK.top, [sx, sy, sz] = DESK.screen;
  b.add(box(1.36, 0.030, 0.72, 0.005), '#6a5a42', { at: [0.06, y - 0.015, 0.68] }); for (const s of [-1, 1]) b.add(box(0.028, y - 0.03, 0.66, 0.004), '#5a4c38', { at: [0.06 + s * 0.655, (y - 0.03) / 2, 0.68] }); b.add(box(1.28, 0.30, 0.016, 0.004), '#5a4c38', { at: [0.06, y - 0.20, 0.97] });
  // The monitor: its screen is a thing of its own, on the front. (Facing him, -z.)
  const m = new Build(); bezel(m, DESK.w, DESK.h, 0.032, [0, 0, 0], BEIGE, 0.050); m.add(box(0.392, 0.330, 0.09, 0.018), BEIGE, { at: [0, -0.009, -0.055] }); m.add(shell(0.372, 0.312, 0.255, 0.62), '#8f8977', { at: [0, -0.009, -0.222] });
  for (let i = 0; i < 9; i++) m.add(box(0.20 - i * 0.006, 0.0035, 0.0075, 0.001), '#4c483d', { at: [0, 0.1475 - i * 0.0020, -0.120 - i * 0.0135], turn: [-0.14, 0, 0], line: false }); m.add(can(0.007, 0.006, 0.001, 12), '#6f6a5b', { at: [0.150, -0.151, 0.022], turn: [1.57, 0, 0] }); m.add(ball(0.003, 6), [0.04, 0.55, 0.08], { at: [0.128, -0.151, 0.027], kind: 1, line: false });
  m.add(turned([[0.001, 0], [0.115, 0], [0.120, 0.010], [0.085, 0.024], [0.050, 0.030], [0.050, 0.060], [0.001, 0.062]], 30), BEIGE, { at: [0, -0.245 - 0.0025, -0.12] }); m.add(box(0.045, 0.045, 0.002, 0.001), '#a58f3c', { at: [-0.160, 0.105, 0.029], turn: [0, 0, 0.09], line: false });
  merge(b, m, [sx, sy, sz], [0, Math.PI, 0]);
  // Keys.
  b.add(box(0.440, 0.020, 0.152, 0.006), BEIGE, { at: [0, y + 0.014, 0.445], turn: [-0.06, 0, 0] });
  for (const k of keys()) b.add(box(k.w - 0.0028, 0.0095, 0.0158, 0.0022, { round: 2 }), k.dark ? '#77725f' : '#aea892', { at: [k.x, y + 0.0285 + (k.z - 0.445) * 0.06, k.z], turn: [-0.06, 0, 0], line: false });
  b.add(box(0.056, 0.030, 0.100, 0.014), BEIGE, { at: [-0.330, y + 0.016, 0.435], turn: [0, 0.1, 0] }); b.add(box(0.002, 0.003, 0.040, 0.0008), '#5a5646', { at: [-0.332, y + 0.032, 0.462], line: false }); cord(b, [[-0.334, y + 0.012, 0.485], [-0.34, y + 0.004, 0.56], [-0.24, y + 0.004, 0.66], [-0.27, y + 0.004, 0.90]], 0.0022); cord(b, [[0.08, y + 0.012, 0.52], [0.13, y + 0.004, 0.58], [0.10, y + 0.004, 0.74]], 0.0024);
  // Its box, under the desk; speakers; a spindle of blanks; what he had for dinner.
  b.add(box(0.185, 0.42, 0.44, 0.012), BEIGE, { at: [0.56, 0.21, 0.66] }); for (let i = 0; i < 2; i++) b.add(box(0.150, 0.040, 0.004, 0.002), '#8a8472', { at: [0.56, 0.375 - i * 0.048, 0.439] }); b.add(ball(0.005, 6), [0.05, 0.6, 0.1], { at: [0.51, 0.25, 0.438], kind: 1, line: false });
  for (const s of [-1, 1]) { b.add(box(0.072, 0.150, 0.080, 0.012), '#3a3e3d', { at: [s * 0.315 + 0.01, y + 0.076, 0.80], turn: [0, -s * 0.22, 0] }); b.add(turned([[0.026, 0], [0.027, 0.003], [0.001, -0.006]], 20), '#1c1f1e', { at: [s * 0.315 + 0.01 - s * 0.009, y + 0.090, 0.759], turn: [-1.57, 0, -s * 0.22], line: false }); }
  b.add(can(0.066, 0.008, 0.002, 30), DARK, { at: [0.56, y, 0.74] }); b.add(can(0.060, 0.062, 0.001, 32), '#858d8b', { at: [0.56, y + 0.008, 0.74], kind: 2 }); b.add(can(0.007, 0.10, 0.002, 10), DARK, { at: [0.56, y, 0.74] });
  ashtray(b, [0.375, y, 0.50], 12); drink(b, [0.47, y, 0.585]); drink(b, [-0.46, y, 0.62]); drink(b, [-0.525, y, 0.56]); drink(b, [-0.50, y, 0.68]); phone(b, [0.30, y + 0.007, 0.405], [0, 0.35, 0]);
  // The chair.
  b.add(stuffed(0.47, 0.075, 0.45, 0.03, 0.014, [[0, -0.02, 0.18, 0.02]], 3), '#2e3436', { at: [0, 0.435, 0.02], soft: true }); b.add(stuffed(0.42, 0.07, 0.44, 0.03, 0.014, [], 6), '#2e3436', { at: [0, 0.80, -0.255], turn: [Math.PI / 2 - 0.14, 0, 0] }); b.add(tube(curve([[0, 0.39, -0.10], [0, 0.40, -0.27], [0, 0.55, -0.315], [0, 0.78, -0.305]], 8), 0.014, 10), DARK);
  b.add(can(0.026, 0.30, 0.004, 16), DARK, { at: [0, 0.09, 0] }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3, c = Math.cos(a), s = Math.sin(a); b.add(tube([[c * 0.02, 0.115, s * 0.02], [c * 0.15, 0.095, s * 0.15], [c * 0.27, 0.070, s * 0.27]], (t) => 0.019 - 0.006 * t, 10), DARK); b.add(ball(0.026, 10), '#111413', { at: [c * 0.275, 0.026, s * 0.275] }); }
}
/** Where the keys are: { x, z, w, dark, key }, the letters by name. He faces +z, so his right is -x. */
export function keys() {
  const rows = ['`1234567890-=', 'qwertyuiop[]', "asdfghjkl;'", 'zxcvbnm,./'], start = [0.206, 0.178, 0.173, 0.163], P = 0.0190, out = [];
  rows.forEach((row, r) => [...row].forEach((key, i) => out.push({ x: start[r] - 0.0095 - i * P, z: 0.486 - r * 0.0185, w: P, key })));
  const wide = (from, to, z, key) => out.push({ x: (from + to) / 2, z, w: from - to, dark: true, key }); wide(0.206, 0.180, 0.4675, 'tab'); wide(0.206, 0.175, 0.449, 'caps'); wide(0.206, 0.165, 0.4305, 'shift'); wide(-0.041, -0.082, 0.486, 'back'); wide(-0.050, -0.082, 0.4675, '\\'); wide(-0.036, -0.082, 0.449, 'enter'); wide(-0.027, -0.082, 0.4305, 'shift');
  wide(0.206, 0.178, 0.412, 'ctrl'); wide(0.176, 0.150, 0.412, 'alt'); out.push({ x: 0.095, z: 0.412, w: 0.108, key: ' ' }); wide(0.039, 0.011, 0.412, 'alt'); wide(-0.054, -0.082, 0.412, 'ctrl');
  for (let r = 0; r < 5; r++) for (let i = 0; i < 4; i++) out.push({ x: -0.112 - i * P * 1.12, z: 0.486 - r * 0.0185, w: P * 1.06, dark: i === 3 || r === 0, key: `n${r}${i}` });
  for (let i = 0; i < 12; i++) out.push({ x: 0.197 - i * 0.0195 - Math.floor(i / 4) * 0.012, z: 0.510, w: 0.0175, dark: true, key: `f${i + 1}` });
  return out;
}

/** The mattress on the floor, with the sheet half off it. */
export const BED = { top: 0.215 };
function bed(b) {
  b.add(stuffed(1.02, 0.20, 1.92, 0.055, 0.012, [[0, 0.1, 0.24, 0.022], [0, -0.3, 0.2, 0.014]], 2), PALE, { at: [0, 0.105, -0.03], soft: true });
  for (const y of [0.028, 0.182]) b.add(tube(piping(1.032, 1.932, 0.06, y), 0.006, 6, true), '#5f6257', { at: [0, 0, -0.03], line: false });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) b.add(ball(0.008, 6), '#6d7065', { at: [-0.36 + i * 0.24, 0.217, -0.86 + j * 0.277], line: false });
  b.add(stuffed(0.60, 0.13, 0.38, 0.055, 0.040, [[0, 0.02, 0.13, 0.065]], 12), '#b3b4a6', { at: [0, 0.265, -0.74], soft: true, turn: [0.04, 0.06, 0] });
  // Creases: a sheet that has been turned over on.
  for (const c of [[[-0.42, 0.52], [-0.2, 0.40], [0.02, 0.44], [0.2, 0.30]], [[0.44, -0.28], [0.28, -0.1], [0.32, 0.12], [0.24, 0.3]], [[-0.46, -0.12], [-0.31, -0.02], [-0.29, 0.2]], [[0.42, 0.62], [0.2, 0.7], [-0.08, 0.62], [-0.3, 0.74]], [[-0.44, -0.4], [-0.3, -0.36], [-0.24, -0.2]]]) b.add(tube(curve(c.map(([x, z]) => [x, 0.219, z]), 9), (t) => 0.0050 * Math.sin(Math.PI * Math.min(1, Math.max(0.02, t))), 6), '#7d8074', { line: false });
  ashtray(b, [0.68, 0, -0.42], 11); drink(b, [0.66, 0, -0.62]); drink(b, [0.80, 0.027, -0.12], [1.57, 0, 2.2]); phone(b, [0.36, 0.232, -0.36], [0, 0.6, 0.02]); for (let i = 0; i < 4; i++) disc(b, [-0.74 + 0.05 * hash(i), 0.002 + i * 0.002, -0.30 + 0.14 * i + 0.05 * hash(i + 2)], [0.01, 0, 0.01], i % 2 ? '#6d6552' : '#8d958f');
}

export const FRIDGE = { swing: 1.45, front: 0.70, w: 0.66, h: 1.66, d: 0.60 };
/** The fridge, and nothing in it. It faces him; the door is on its own hinge. */
function fridge() {
  const { w, h, d, front } = FRIDGE, t = 0.045, b = new Build(), c = '#8f958c', white = '#a7ada6', z = front + d / 2;
  for (const s of [-1, 1]) b.add(box(t, h, d, 0.01), c, { at: [s * (w / 2 - t / 2), h / 2 + 0.04, z] });
  b.add(box(w, t, d, 0.01), c, { at: [0, h + 0.02, z] }); b.add(box(w - 0.02, 0.42, d, 0.008), c, { at: [0, 0.25, z] }); b.add(box(w - 0.06, h - 0.44, 0.03, 0.004), white, { at: [0, 1.05, front + d - 0.02] });
  for (const y of [0.76, 1.04, 1.32]) { b.add(box(w - 0.09, 0.008, d - 0.10, 0.002), '#8fa19a', { at: [0, y, z + 0.01], kind: 2 }); b.add(box(w - 0.09, 0.018, 0.010, 0.003), STEEL, { at: [0, y, front + 0.065] }); }
  b.add(box(w - 0.10, 0.19, d - 0.12, 0.01), '#7c8f89', { at: [0, 0.565, z], kind: 2 });
  // One can, a jar, what is left of the ketchup, a takeout box, half a lemon.
  drink(b, [0.13, 1.044, front + 0.20]); b.add(turned([[0.001, 0], [0.030, 0], [0.032, 0.004], [0.032, 0.07], [0.026, 0.080], [0.026, 0.084], [0.029, 0.084], [0.029, 0.099], [0.001, 0.100]], 24), (p) => (p[1] > 0.083 ? [0.35, 0.28, 0.05] : p[1] > 0.02 ? [0.10, 0.14, 0.05] : [0.05, 0.09, 0.03]), { at: [-0.16, 0.764, front + 0.17], kind: 2 });
  b.add(turned([[0.001, 0], [0.026, 0], [0.029, 0.01], [0.027, 0.05], [0.030, 0.10], [0.020, 0.14], [0.011, 0.150], [0.011, 0.158], [0.004, 0.180], [0.001, 0.181]], 22), (p) => (p[1] > 0.148 ? [0.5, 0.5, 0.45] : [0.22, 0.02, 0.012]), { at: [-0.05, 1.324, front + 0.16] });
  b.add(box(0.11, 0.095, 0.095, 0.006, { bend: (p, u) => [p[0] * (1 + 0.16 * u[1]), p[1], p[2] * (1 + 0.16 * u[1])] }), '#aeb0a2', { at: [0.14, 0.812, front + 0.20], turn: [0, 0.4, 0] }); b.add(tube(ring(14, (a) => [Math.cos(a) * 0.05, Math.max(0, Math.sin(a)) * 0.05, 0]).slice(0, 8), 0.0016, 6), STEEL, { at: [0.14, 0.86, front + 0.20], turn: [0, 0.4, 0] });
  const door = new Build(), D = 0.055; door.add(box(w, h - 0.02, D, 0.018), c, { at: [w / 2, h / 2 + 0.05, -D / 2] }); door.add(box(w - 0.07, h - 0.50, 0.03, 0.01), white, { at: [w / 2, 1.05, 0.008] });
  door.add(tube(curve([[w - 0.05, 0.86, -D - 0.004], [w - 0.05, 0.88, -D - 0.036], [w - 0.05, 1.02, -D - 0.040], [w - 0.05, 1.16, -D - 0.036], [w - 0.05, 1.18, -D - 0.004]], 7), 0.0095, 10), STEEL, { kind: 2 });
  for (const y of [0.72, 1.02, 1.30]) { door.add(box(w - 0.12, 0.055, 0.008, 0.003), '#8fa19a', { at: [w / 2, y, 0.095], kind: 2 }); door.add(box(w - 0.12, 0.007, 0.080, 0.002), white, { at: [w / 2, y - 0.028, 0.055] }); }
  // On its outside: magnets, a menu, a photo with somebody cut out of it.
  door.add(box(0.105, 0.150, 0.0015, 0.0005), '#a39d84', { at: [0.27, 1.26, -D - 0.001], turn: [0, 0, 0.06] }); for (let i = 0; i < 7; i++) door.add(box(0.075, 0.004, 0.001, 0.0003), '#5b5648', { at: [0.27 + i * 0.0006, 1.310 - i * 0.015, -D - 0.0024], turn: [0, 0, 0.06], line: false }); door.add(can(0.012, 0.008, 0.002, 14), RED, { at: [0.268, 1.33, -D - 0.001], turn: [-1.57, 0, 0] });
  return { b, door, hinge: [-w / 2, 0, front] };
}

/** How big what he holds is. */
export const REMOTE = { w: 0.044, h: 0.019, d: 0.176 }, LIGHTER = { w: 0.036, h: 0.034, d: 0.0125 }, BALL = 0.034;
/** The lighter: a plain steel one that opens with a clink. Its foot is at the origin; it stands up along +y. */
function lighter() {
  const b = new Build(), lid = new Build(), W = 0.036, D = 0.0125; b.add(box(W, 0.034, D, 0.0024), '#8d918e', { at: [0, 0.017, 0], kind: 2 }); b.add(box(W - 0.008, 0.010, D - 0.004, 0.002), '#6c706d', { at: [-0.001, 0.039, 0], kind: 2 });
  b.add(box(0.014, 0.014, D - 0.0045, 0.002), '#7a7e7b', { at: [-0.004, 0.047, 0], kind: 2 }); b.add(can(0.0042, 0.0050, 0.0006, 14), '#4c4f4c', { at: [0.0065, 0.048, -0.0025], turn: [1.57, 0, 0] });
  lid.add(box(W, 0.020, D, 0.0024), '#8d918e', { at: [W / 2, 0.010, 0], kind: 2 });
  return { b, lid, hinge: [-W / 2, 0.0345, 0] };
}

export function createRoom(look) {
  const sets = {}, set = (name, ...groups) => { const g = new GFX.Group(); g.add(...groups); g.visible = false; sets[name] = g; return g; }, make = (f) => { const b = new Build(); f(b); return b.done(look); };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const map = new GFX.CanvasTexture(c); return { c, g: c.getContext('2d'), map }; };
  const tv = canvas(512, 384), pc = canvas(640, 480), tvGlass = look.screen(tv.map, 120), pcGlass = look.screen(pc.map, 240);
  const box_ = new GFX.Group(); box_.add(make(television), glass(TV.w, TV.h, 0.022, tvGlass)); box_.position.set(...TV.at); box_.rotation.y = Math.PI;
  const seat = make(couch), low = make(table);
  set('couch', seat, low, box_);
  const screen = glass(DESK.w, DESK.h, 0.012, pcGlass); screen.position.set(...DESK.screen); screen.rotation.y = Math.PI; screen.position.z -= 0.001;
  set('desk', make(desk), screen); set('bed', make(bed));
  const cold = fridge(), door = new GFX.Group(); door.add(cold.door.done(look)); door.position.set(...cold.hinge); set('fridge', cold.b.done(look), door);
  // What he handles: put where a hand is, whatever set he is in.
  const hand = {}, zip = lighter(), lit = new GFX.Group(), lid = new GFX.Group(); lid.add(zip.lid.done(look)); lid.position.set(...zip.hinge); lit.add(zip.b.done(look), lid); hand.lighter = lit;
  hand.remote = make((b) => { b.add(box(REMOTE.w, REMOTE.h, REMOTE.d, 0.008), '#24282a'); for (let r = 0; r < 6; r++) for (let i = 0; i < 3; i++) b.add(box(0.0095, 0.004, 0.0075, 0.0015), r === 0 && i === 0 ? '#8a2a20' : '#7b8180', { at: [-0.0135 + i * 0.0135, 0.0100, 0.072 - r * 0.0165 - (r > 3 ? 0.012 : 0)], line: false }); b.add(can(0.0125, 0.0025, 0.001, 18), '#4c5254', { at: [0, 0.0085, -0.045], line: false }); });
  hand.ball = make((b) => { b.add(ball(BALL, 26), (p) => { const q = Math.abs(Math.sin(Math.atan2(p[2], p[0]) * 1 + 0.6 * Math.sin(p[1] * 90))); return q < 0.12 ? [0.36, 0.38, 0.30] : [0.24, 0.30, 0.05]; }); });
  const all = new GFX.Group(); all.add(...Object.values(sets), ...Object.values(hand)); for (const o of Object.values(hand)) { o.visible = false; o.matrixAutoUpdate = false; }
  return { all, sets, television: box_, hand, lid, door, tv, pc, tvGlass, pcGlass };
}
