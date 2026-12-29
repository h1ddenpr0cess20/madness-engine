import { fbm, rgb } from '../models/sdf.js';
import { canvas, random, texture } from '../textures/painters.js';
import { woodTexture } from '../textures/wood.js';

/**
 * A breakfast café's furniture, in one palette: lacquered walnut, bottle green leather and brushed brass. The dining chair (raked
 * posts, a bent top rail over bent slats, a stuffed seat with its piping), the pedestal table (a rounded walnut top with a brass
 * band and a line of brass let into it), the counter stool and the booth, a long bench with a channeled back and a table before it.
 *
 * All of it faces +z as a person does, stands on y = 0, and is sized for the `sit` clip like the plain `chair`: a seat's top 0.14
 * up. The numbers below are written in meters (a seat 0.36 up) and brought down by `K`, so a chair here is the plain chair's
 * height with a table 0.27 up beside it.
 */
const K = 0.14 / 0.36, T = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const GREEN = rgb('#1f4d3d'), BRASS = rgb('#c9a35a'), SHADOW = rgb('#2a1c14'), WALNUT = [0.42, 0.26, 0.15];

/** Leather, close to: pebbles, and the creases between them. */
function pebbled(GFX) {
  const N = 512, [c, g] = canvas(N), r = random(41);
  g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 5200; i++) { const x = r() * N, y = r() * N, q = 4 + r() * 5; for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { if (x + dx < -q || x + dx > N + q || y + dy < -q || y + dy > N + q) continue; const s = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q); s.addColorStop(0, 'rgba(190,190,190,0.85)'); s.addColorStop(0.7, 'rgba(140,140,140,0.6)'); s.addColorStop(1, 'rgba(60,60,60,0)'); g.fillStyle = s; g.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); } }
  return { bumpMap: texture(GFX, c, { srgb: false, wrap: true }), bumpScale: 0.45 };
}
const MATERIALS = {
  wood: { roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.22, paint(GFX) { const { map, bump } = woodTexture(GFX, 'walnut', 'lacquered'); return { map, bumpMap: bump, bumpScale: 0.25 }; } },
  pad: { roughness: 0.5, clearcoat: 0.22, clearcoatRoughness: 0.45, sheen: 0.25, sheenColor: '#9fd0b4', sheenRoughness: 0.5, paint: pebbled },
  brass: { roughness: 0.27, metalness: 1 },
};
const piece = (name, budget, shape) => ({ name, budget, bones: [['root', null, [0, 0, 0]]], materials: MATERIALS, shape: (m) => m.place({ size: K }, () => shape(m)) });
/** Leather is a little darker where it is drawn in, and nowhere quite one color. */
const hide = (p) => { const k = 0.86 + 0.28 * fbm(p[0] * 5 + 3, p[1] * 5, p[2] * 5, 3); return GREEN.map((c) => c * k); };

// ——————————————————————————————————————————————— joinery

/** A stick of walnut along `path`, `radius` as for a tube, squared by `square` (2 is round), the grain running its length. */
function stick(m, path, wide, thick, { square = 4.5, taper = () => 1, round = 20, long = 16, shift = 0 } = {}) {
  const length = path.slice(1).reduce((s, p, i) => s + Math.hypot(...p.map((v, k) => v - path[i][k])), 0), r = (t, a) => taper(t) / (Math.abs(Math.cos(a) / wide) ** square + Math.abs(Math.sin(a) / thick) ** square) ** (1 / square);
  m.of('wood').tube(path, r, { round, long, color: WALNUT, uv: (u, v) => [v * length + shift, u * (wide + thick) * 4 + shift * 0.37] });
}
/** A board bent across: `w` long, `h` high, `d` thick, its middle set back by `bend`. */
const bent = (m, at, w, h, d, bend, { crown = 0, shift = 0, upright = false } = {}) => m.of('wood').place({ move: at }, () => {
  const uv = (x, y) => (upright ? [y + shift, x + shift * 0.6] : [x + shift, y + shift * 0.6]), R = Math.min(d * 0.45, 0.009);
  // Round its section, along its length.
  const P = (u, v) => { const x = (u - 0.5) * w, a = -v * T, c = Math.cos(a), s = Math.sin(a), k = 1 / (Math.abs(c) ** 7 + Math.abs(s) ** 7) ** (1 / 7), e = Math.max(0, Math.min(1, Math.min(u, 1 - u) * w / R)), end = Math.sqrt(1 - (1 - e) ** 2) * 0.12 + 0.88, y = s * k * h / 2 * end; return [x, y + crown * (1 - (2 * u - 1) ** 2) * (y > 0 ? 1 : 0.25), -bend * (1 - (2 * u - 1) ** 2) + c * k * d / 2 * end]; };
  m.sheet(m.n(26), m.n(28), P, { color: WALNUT, uv: (u, v) => { const p = P(u, v); return uv(p[0], p[1] + p[2]); } });
  for (const s of [0, 1]) m.sheet(m.n(28), 1, (u, v) => { const q = P(s, s ? 1 - u : u), c = [0, 1, 2].map((i) => (P(s, 0.0)[i] + P(s, 0.5)[i]) / 2); return [0, 1, 2].map((i) => lerp(q[i], c[i], v)); }, { color: WALNUT, uv: (u, v) => [u * 0.05, v * 0.03] });
});
/** Something with the outline of a rounded oblong (or a disc: `A` = `B`, `square` 2), by `profile` [in from the edge, y] from under it, round its edge, to its middle. The grain lies flat along x. */
const plate = (m, A, B, square, profile, { round = 96, color = WALNUT, scale = 1, uv = null, shift = 0, crown = null } = {}) => {
  const total = [0]; for (let i = 1; i < profile.length; i++) total.push(total[i - 1] + Math.hypot(Math.min(profile[i][0], A) - Math.min(profile[i - 1][0], A), profile[i][1] - profile[i - 1][1]) + 1e-6); const vs = total.map((t) => t / total.at(-1));
  const P = (u, v) => { let i = 0; const w = Math.max(0, Math.min(1, v)); while (i < vs.length - 2 && w > vs[i + 1]) i++; const f = (w - vs[i]) / (vs[i + 1] - vs[i]), out = lerp(profile[i][0], profile[i + 1][0], f), y = lerp(profile[i][1], profile[i + 1][1], f), a = (u * 2 - 1) * Math.PI, s = Math.sin(a), c = Math.cos(a), a1 = Math.max(1e-5, A - out), b1 = Math.max(1e-5, B - out), k = 1 / (Math.abs(s) ** square + Math.abs(c) ** square) ** (1 / square), p = [s * k * a1, y, c * k * b1]; if (crown) p[1] += crown(p[0], p[2], out); return p; };
  return m.sheet(m.n(round, 20), vs.length - 1, P, { vs, color, uv: uv ?? ((u, v) => { const p = P(u, v); return [p[0] * scale + shift, (p[1] - p[2]) * scale + shift * 0.4]; }) });
};
/** A quarter round, as [in, y] pairs, from (in0, y0) to (in1, y1): out first and then up, or up and then in. */
const quarter = (in0, y0, in1, y1, outward, n = 5) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI / 2; return outward ? [lerp(in0, in1, Math.sin(a)), lerp(y0, y1, 1 - Math.cos(a))] : [lerp(in0, in1, 1 - Math.cos(a)), lerp(y0, y1, Math.sin(a))]; });
/** What something stuffed looks like: full at the middle, drawn down at its edge, with its seam piped. */
function cushion(m, A, B, square, y, high, { round = 80, dome = 0.018, dent = null } = {}) {
  const edge = [[0.012, y], ...quarter(0.012, y, 0, y + high * 0.42, true, 4), ...quarter(0, y + high * 0.5, 0.045, y + high, false, 6).slice(1)], rest = [0.07, 0.1, 0.14, 0.2, 0.28, 0.4, 0.6, 1].map((t) => [t * Math.min(A, B) * 0.999, y + high]);
  m.of('pad'); plate(m, A, B, square, [...edge, ...rest.filter(([q]) => q > 0.046)], { round, color: hide, scale: 5, crown: (x, z, out) => dome * smooth(0, Math.min(A, B), out) + (dent ? dent(x, z) : 0) + 0.0025 * (fbm(x * 9, z * 9, 2, 2) - 0.5) * smooth(0, 0.05, out) });
  const pipe = 0.0062; m.sheet(m.n(round, 20), m.n(8, 5), (u, v) => { const a = (u * 2 - 1) * Math.PI, b = v * T, s = Math.sin(a), c = Math.cos(a), k = 1 / (Math.abs(s) ** square + Math.abs(c) ** square) ** (1 / square), q = pipe * Math.cos(b) * -1; return [s * k * (A + 0.001 - q), y + high * 0.46 + pipe * Math.sin(b), c * k * (B + 0.001 - q)]; }, { color: (p) => hide(p).map((v) => v * 0.8), uv: (u, v) => [u * 14, v * 0.2] });
}
/** The turned brass column a table or stool stands on, from `y0` to `y1`, `r` thick, and the walnut foot under it, `foot` across. */
function pedestal(m, foot, r, y1) {
  m.of('brass').turned([[foot - 0.012, 0], [foot + 0.002, 0], [foot + 0.002, 0.016], [foot - 0.006, 0.017]], { round: 72, color: BRASS });
  m.of('wood'); plate(m, foot, foot, 2, [[0.004, 0.016], ...quarter(0, 0.018, 0.02, 0.046, false), [0.03, 0.05], ...quarter(0.034, 0.05, 0.06, 0.068, false), [foot * 0.6, 0.084], [foot - r * 1.2, 0.09]], { round: 72 });
  m.of('brass').turned([[r * 2.5, 0.08], [r * 2.55, 0.088], [r * 2.4, 0.098], [r * 2, 0.102], [r * 1.9, 0.108], [r * 1.5, 0.118], [r * 1.22, 0.135], [r * 1.26, 0.142], [r * 1.26, 0.15], [r * 1.06, 0.156], [r, 0.17]], { round: 56, color: BRASS, crease: 0.9 })
    .turned([[r, 0.17], [r * 0.94, lerp(0.17, y1, 0.5)], [r, y1 - 0.075]], { round: 96, color: BRASS, ripple: (a) => 1 - 0.05 * (0.5 - 0.5 * Math.cos(a * 16)) ** 2 })
    .turned([[r, y1 - 0.075], [r * 1.25, y1 - 0.07], [r * 1.25, y1 - 0.06], [r * 1.05, y1 - 0.054], [r * 1.2, y1 - 0.04], [r * 1.9, y1 - 0.02], [r * 3, y1 - 0.008], [r * 3, y1]], { round: 56, color: BRASS, crease: 0.9 });
}
/** A table top, `A` by `B` from its middle, its upper face at `y`. */
function top(m, A, B, square, y) {
  m.of('wood'); plate(m, A, B, square, [[Math.min(A, B) * 0.999, y - 0.05], [0.03, y - 0.05], ...quarter(0.022, y - 0.05, 0.003, y - 0.034, true)], { round: 112 });
  m.of('brass'); plate(m, A, B, square, [[0.004, y - 0.034], [0, y - 0.033], [0, y - 0.0075], [0.0012, y - 0.0055], [0.004, y - 0.0045]], { round: 112, color: BRASS });
  // Two boards of it: the border, and the field inside a line of brass.
  const field = Math.min(A, B) * 0.17; m.of('wood');
  plate(m, A, B, square, [[0.0038, y - 0.0045], ...quarter(0.0042, y - 0.004, 0.009, y, false, 4), [field * 0.5, y], [field - 0.005, y]], { round: 112, shift: 0.43 });
  m.of('brass'); plate(m, A, B, square, [[field - 0.005, y], [field - 0.0045, y + 0.0008], [field + 0.0045, y + 0.0008], [field + 0.005, y]], { round: 112, color: BRASS });
  m.of('wood'); plate(m, A, B, square, [[field + 0.005, y], [Math.min(A, B) * 0.4, y], [Math.min(A, B) * 0.7, y], [Math.min(A, B), y]], { round: 112, shift: 0.1 });
}

// ——————————————————————————————————————————————— the pieces

export const cafechair = piece('cafechair', 40000, (m) => {
  const w = 0.46, d = 0.44, X = w / 2 - 0.028, Z = d / 2 - 0.028, under = 0.29;
  for (const s of [-1, 1]) {
    // The front leg, tapering to a brass shoe; the back one, which goes on up to be the post, raked.
    stick(m, [[s * (X + 0.012), 0.035, Z + 0.01], [s * X, 0.16, Z], [s * X, under + 0.012, Z]], 0.0225, 0.0225, { taper: (t) => 0.7 + 0.3 * smooth(0, 0.8, t), shift: s });
    const post = [[s * (X + 0.008), 0.035, -Z - 0.028], [s * X, 0.17, -Z - 0.004], [s * X, 0.33, -Z], [s * (X - 0.002), 0.6, -Z - 0.03], [s * (X - 0.006), 0.905, -Z - 0.085]];
    stick(m, post, 0.021, 0.024, { taper: (t) => 0.72 + 0.28 * smooth(0, 0.3, t) - 0.2 * smooth(0.5, 1, t), long: 36, shift: s * 0.7 });
    m.of('brass'); for (const [x, z, lean] of [[s * (X + 0.012), Z + 0.011, 0], [s * (X + 0.008), -Z - 0.0285, 0]]) m.place({ move: [x + lean, 0, z] }, () => m.box(0.037, 0.066, 0.037, 0.005, { color: BRASS, swell: (p) => { const k = 0.84 + 0.16 * (p[1] + 0.033) / 0.066, y = p[1] + 0.033; return [p[0] * k - s * y * 0.09, y, p[2] * k + (z > 0 ? -0.08 : 0.17) * y]; } }));
    m.place({ move: [s * (X - 0.006), 0.912, -Z - 0.086], rot: [-0.18, 0, 0] }, () => m.ball([0.021, 0.013, 0.0235], { round: 28, color: BRASS }));
    // The rails: two down each side, and the aprons the seat is screwed to.
    stick(m, [[s * (X + 0.004), 0.135, -Z - 0.01], [s * (X + 0.004), 0.135, Z + 0.004]], 0.0095, 0.012, { square: 3, shift: s * 0.3, long: 4 });
    m.of('wood').place({ move: [s * (X + 0.002), under - 0.022, -0.002], rot: [0, Math.PI / 2, 0] }, () => m.box(2 * Z - 0.03, 0.05, 0.02, 0.004, { scale: 1, color: WALNUT }));
  }
  stick(m, [[-X, 0.185, Z], [X, 0.185, Z]], 0.012, 0.0095, { square: 3, long: 4 }); stick(m, [[-X, 0.135, 0], [X, 0.135, 0]], 0.0095, 0.0095, { square: 2.4, shift: 0.5, long: 4 });
  m.of('wood').place({ move: [0, under - 0.022, Z] }, () => m.box(2 * X - 0.03, 0.05, 0.02, 0.004, { scale: 1, color: WALNUT })).place({ move: [0, under - 0.022, -Z] }, () => m.box(2 * X - 0.03, 0.05, 0.02, 0.004, { scale: 1, color: WALNUT }));
  // The seat: a board with its edge eased, and the pad on it.
  m.of('wood'); plate(m, w / 2 + 0.006, d / 2 + 0.006, 9, [[0.12, 0.29], [0.012, 0.29], ...quarter(0.01, 0.29, 0, 0.3, true, 4), ...quarter(0, 0.303, 0.01, 0.313, false, 4), [0.06, 0.313]], { round: 88 });
  m.place({ move: [0, 0, 0.012] }, () => cushion(m, w / 2 - 0.018, d / 2 - 0.022, 7, 0.312, 0.042, { dome: 0.014, dent: (x, z) => -0.006 * Math.exp(-((x / 0.12) ** 2 + ((z + 0.02) / 0.1) ** 2)) }));
  // The back.
  const lean = (y) => -Z - 0.03 - 0.055 * (y - 0.6) / 0.3;
  bent(m, [0, 0.85, lean(0.85)], 2 * X - 0.03, 0.095, 0.02, 0.034, { crown: 0.018, shift: 0.2 }); bent(m, [0, 0.5, lean(0.55) + 0.004], 2 * X - 0.028, 0.04, 0.016, 0.026, { shift: 0.8 });
  for (const [i, x] of [-0.132, -0.066, 0, 0.066, 0.132].entries()) { const back = 1 - (x / X) ** 2; stick(m, [[x, 0.505, lean(0.55) + 0.004 - 0.026 * back], [x * 1.01, 0.66, lean(0.66) - 0.021 * back], [x * 1.02, 0.82, lean(0.82) - 0.033 * back]], 0.0165, 0.0058, { square: 5, long: 14, shift: i * 0.31 }); }
});

export const cafetable = piece('cafetable', 40000, (m) => { pedestal(m, 0.3, 0.043, 0.652); top(m, 0.675, 0.45, 5, 0.702); });

export const cafestool = piece('cafestool', 40000, (m) => {
  pedestal(m, 0.23, 0.03, 0.57);
  m.of('brass').place({ move: [0, 0.255, 0] }, () => { m.sheet(m.n(80), m.n(12), (u, v) => { const a = (u * 2 - 1) * Math.PI, b = -v * T, q = 0.185 + 0.0115 * Math.cos(b); return [Math.sin(a) * q, -0.0115 * Math.sin(b), Math.cos(a) * q]; }, { color: BRASS }); m.turned([[0.03, -0.022], [0.04, -0.02], [0.042, 0], [0.04, 0.02], [0.03, 0.022]], { round: 40, color: BRASS, crease: 0.5 }); for (let i = 0; i < 4; i++) m.place({ rot: [0, i * T / 4 + T / 8, 0] }, () => m.tube([[0, 0, 0.035], [0, 0, 0.182]], 0.0075, { round: 12, long: 2, color: BRASS })); });
  m.of('wood'); plate(m, 0.225, 0.225, 2, [[0.17, 0.57], [0.012, 0.57], ...quarter(0.01, 0.57, 0, 0.578, true, 3), ...quarter(0, 0.58, 0.01, 0.588, false, 3), [0.05, 0.588]], { round: 80 });
  m.of('brass').turned([[0.2145, 0.587], [0.2165, 0.587], [0.2165, 0.6005], [0.2145, 0.6005]], { round: 80, color: BRASS });
  // Drawn down with a button at the middle, and the leather gathered to it.
  cushion(m, 0.236, 0.236, 2, 0.596, 0.05, { round: 88, dome: 0.018, dent: (x, z) => { const q = Math.hypot(x, z), a = Math.atan2(x, z); return -0.021 * Math.exp(-((q / 0.036) ** 1.6)) - 0.0035 * Math.exp(-((q / 0.09) ** 2)) * (0.5 + 0.5 * Math.cos(a * 8)); } });
  m.of('pad').place({ move: [0, 0.6455, 0] }, () => m.ball([0.0135, 0.0065, 0.0135], { round: 20, color: hide }));
});

export const cafebooth = piece('cafebooth', 70000, (m) => {
  const L = 2.0, front = 0.5, rear = -0.72;
  // The plinth it stands on, set in; the case, in frames and panels; and the seat over it.
  m.of('wood').place({ move: [0, 0.032, (front + rear) / 2 - 0.03] }, () => m.box(L - 0.04, 0.064, front - rear - 0.1, 0.004, { scale: 1, color: SHADOW }));
  m.place({ move: [0, 0.176, (front + rear) / 2 - 0.015] }, () => m.box(L, 0.226, front - rear - 0.05, 0.006, { scale: 1, color: WALNUT }));
  for (let i = 0; i < 4; i++) m.place({ move: [(i - 1.5) * 0.49, 0.174, front - 0.036] }, () => { const A = 0.225, B = 0.09; for (const [x, y, a, b, turned] of [[0, B, A + 0.012, 0.012], [0, -B, A + 0.012, 0.012], [A, 0, 0.012, B, true], [-A, 0, 0.012, B, true]]) m.place({ move: [x, y, 0] }, () => m.box(a * 2, b * 2, 0.018, 0.004, { scale: 1, color: WALNUT, turnGrain: turned })); m.of('brass').place({ move: [0, 0, 0.0005] }, () => m.box(A * 2 - 0.05, B * 2 - 0.05, 0.004, 0.0015, { color: BRASS })); m.of('wood').place({ move: [0, 0, 0.002] }, () => m.box(A * 2 - 0.058, B * 2 - 0.058, 0.005, 0.0015, { scale: 1, color: WALNUT })); });
  // Two long cushions.
  for (const s of [-1, 1]) m.place({ move: [s * (L / 2 - 0.09) / 2, 0, (front + rear) / 2 + 0.075] }, () => cushion(m, (L / 2 - 0.09) / 2 - 0.003, 0.525, 14, 0.288, 0.072, { round: 120, dome: 0.016, dent: (x, z) => -0.005 * Math.exp(-(((Math.abs(x) - 0.22) / 0.13) ** 2 + (z / 0.2) ** 2)) }));
  // The back, in channels, each one stuffed; rolled over at the top.
  const n = 18, W = L - 0.16, high = 0.66;
  m.of('pad').sheet(n * Math.max(4, m.n(10)), m.n(36), (u, v) => {
    const c = Math.abs(Math.sin(u * n * Math.PI)) ** 0.62, x = (u - 0.5) * W, a = smooth(0.8, 1, v), y = 0.34 + high * Math.min(v / 0.86, 1), roll = Math.max(0, (v - 0.86) / 0.14) * Math.PI * 0.62, base = rear + 0.115 + 0.055 * (1 - v) + 0.012 * Math.sin(v * 3);
    return [x, y + Math.sin(roll) * 0.052 + c * 0.012 * a, base + c * 0.034 * (0.75 + 0.25 * Math.sin(Math.min(1, v * 1.2) * Math.PI)) * (1 - 0.4 * a) - (1 - Math.cos(roll)) * 0.075];
  }, { uv: (u, v) => [u * W * 5, v * 3.6], color: (p, _, u) => { const seam = 0.45 + 0.55 * smooth(0, 0.16, Math.abs(Math.sin(u * n * Math.PI))); return hide(p).map((c) => c * seam); } });
  m.of('wood').place({ move: [0, 0.52, rear - 0.005] }, () => m.box(L, 1.0, 0.075, 0.008, { scale: 1, color: WALNUT })); m.place({ move: [0, 1.036, rear + 0.008] }, () => m.box(L + 0.05, 0.034, 0.13, 0.012, { scale: 1, color: WALNUT }));
  m.of('brass').tube([[-L / 2 + 0.03, 1.082, rear], [L / 2 - 0.03, 1.082, rear]], 0.0105, { round: 14, long: 2, smooth: false, color: BRASS }); for (let i = 0; i < 6; i++) m.place({ move: [(i - 2.5) * 0.37, 1.05, rear] }, () => m.turned([[0.017, 0], [0.017, 0.005], [0.007, 0.009], [0.007, 0.028]], { round: 20, color: BRASS }));
  // An end at each side, its arm let down in a curve toward the front, and the pad along it.
  for (const s of [-1, 1]) {
    const x = s * (L / 2 + 0.0), t = 0.05, line = (u) => { const z = lerp(rear - 0.04, front + 0.02, u); return [z, 0.56 + 0.47 * smooth(-0.3, -0.66, z) - 0.05 * smooth(0.2, 0.52, z) - 0.09 * smooth(0.44, 0.53, z)]; };
    m.of('wood'); for (const o of [-1, 1]) m.sheet(m.n(40), 4, (u, v) => { const [z, y] = line(o > 0 ? 1 - u : u); return [x + o * t / 2, lerp(0, y, v), z]; }, { color: WALNUT, uv: (u, v) => { const [z, y] = line(o > 0 ? 1 - u : u); return [y * v, z]; } });
    m.sheet(m.n(8, 4), m.n(48), (u, v) => { const [z, y] = line(v), a = (0.5 - u) * Math.PI; return [x - Math.sin(a) * t / 2, y + Math.cos(a) * 0.014, z]; }, { color: WALNUT, uv: (u, v) => [v * 1.3, u * 0.08] }); m.panel([x - t / 2, 0, front + 0.02], [x + t / 2, 0, front + 0.02], [x + t / 2, line(1)[1], front + 0.02], [x - t / 2, line(1)[1], front + 0.02], { color: WALNUT, uv: (u, v) => [v * 0.45, u * 0.05] });
    m.of('pad').place({ move: [x, 0.572, 0.02] }, () => m.box(0.078, 0.036, 0.6, 0.017, { fine: 6, scale: 5, color: hide }));
  }
  m.place({ move: [0, 0, 1.8] }, () => { pedestal(m, 0.28, 0.043, 0.652); top(m, 0.525, 0.55, 5.5, 0.702); });
});

/** The café's furniture by name. */
export const CAFE = { cafechair, cafetable, cafestool, cafebooth };
