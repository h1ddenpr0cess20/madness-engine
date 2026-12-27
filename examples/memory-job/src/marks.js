/** What is torn out of the page when something lands. All of it is cut: straight edges, flat paper, pointed ends. */
import { PAPER } from './cut.js';
import { clamp, hash, mix, TAU } from './cast.js';

export const poly = (g, points, color) => { g.fillStyle = color; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
export const out = (t, p = 3) => 1 - (1 - clamp(t)) ** p;

/** A page taken by another color from (x, y): `t` 0 to 1. */
export function wipe(g, W, H, [x, y], t, color, seed = 0) {
  if (t <= 0) return; if (t >= 1) { g.fillStyle = color; g.fillRect(-W, -H, 3 * W, 3 * H); return; }
  const r = Math.hypot(W, H) * 1.25 * out(t, 2), n = 11;
  poly(g, Array.from({ length: 2 * n }, (_, i) => { const a = ((i + 0.5 * hash(seed + i)) / (2 * n)) * TAU, q = r * (i % 2 ? 0.5 : 1) * (0.75 + 0.45 * hash(seed + i * 3)); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }), color);
}

const LIFE = { star: 0.3, wedges: 0.42, slabs: 0.34, ring: 0.34, claws: 0.4, split: 0.5 };
/** `s` seconds after a blow at q [x, y], `R` how big it is there, `seed` which one, `way` the angle it came from. */
export function mark(g, W, H, kind, q, s, { R, seed, way = 0, one = PAPER.bone, two = PAPER.black }) {
  const life = LIFE[kind] ?? 0.3; if (s < 0 || s > life) return;
  const u = s / life, e = out(s / 0.07), rnd = (i) => hash(seed * 13.7 + i), at = (a, r) => [q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r], long = Math.hypot(W, H);
  if (kind === 'star') for (const [k, c] of [[1.24, two], [1, one]]) {
    const n = 9, size = R * k * e * (1 - u ** 3), spin = seed + (k > 1 ? 0.09 : 0);
    poly(g, Array.from({ length: 2 * n }, (_, i) => at(spin + ((i + 0.55 * (rnd(i) - 0.5)) / (2 * n)) * TAU, size * (i % 2 ? 0.42 + 0.14 * rnd(i + 40) : 0.8 + 0.65 * rnd(i + 9)))), c);
  }
  if (kind === 'wedges') for (let i = 0; i < 13; i++) {
    const a = ((i + 0.7 * rnd(i)) / 13) * TAU, w = (0.05 + 0.1 * rnd(i + 20)) * (1 - u) ** 0.8, from = R * mix(0.2, 1.6, out(u, 2)) * (0.8 + 0.6 * rnd(i + 5));
    poly(g, [at(a, from), at(a - w, long), at(a + w, long)], i % 3 ? one : two);
  }
  if (kind === 'slabs') { g.save(); g.translate(...q); g.rotate(way); for (let i = 0; i < 7; i++) { const y = (i - 3) * R * 0.3, l = R * (1.1 + 1.7 * rnd(i)) * e, x = R * (0.2 + 3.4 * out(u, 2) * (0.5 + rnd(i + 7))), h = R * 0.2 * (1 - u); for (const d of [1, -1]) { g.fillStyle = (i + (d > 0)) % 3 ? one : two; g.fillRect(d > 0 ? x : -x - l, y - h / 2, l, h); } } g.restore(); }
  if (kind === 'ring') for (let i = 0; i < 9; i++) { const a = seed + (i / 9) * TAU, w = 0.24 * (0.7 + 0.5 * rnd(i)), r = R * mix(0.5, 2.3, out(u, 2)) * (0.92 + 0.2 * rnd(i + 3)), th = R * 0.5 * (1 - u); poly(g, [at(a - w, r), at(a + w, r), at(a + w * 0.92, r + th), at(a - w * 0.92, r + th)], i % 3 ? one : two); }
  if (kind === 'claws') for (let i = 0; i < 4; i++) { const o = (i - 1.5) * R * 0.52, c = Math.cos(way), d = Math.sin(way), l = R * (2.6 - 0.3 * Math.abs(i - 1.2)) * out(s / 0.09), w = R * 0.17 * (1 - u) ** 0.6, p = (a, b) => [q[0] + c * a - d * (o + b), q[1] + d * a + c * (o + b)]; for (const [k, col] of [[1.9, two], [1, one]]) poly(g, [p(-l, 0), p(-l * 0.1, -w * k), p(l, 0), p(l * 0.1, w * k)], col); }
  if (kind === 'split') { const c = Math.cos(way), d = Math.sin(way), w = R * 0.55 * (1 - u) ** 1.5 * e, p = (a, b) => [q[0] + c * a - d * b, q[1] + d * a + c * b]; for (const [k, col] of [[1.7, two], [1, one]]) poly(g, [p(-long, 0), p(-R * 1.4, -w * 0.45 * k), p(-R * 0.5, w * 0.3 - w * k), p(R * 0.7, -w * k), p(long, -w * 0.2), p(R * 0.9, w * 0.5 * k), p(-R * 0.2, w * k), p(-R, w * 0.35 * k)], col); }
}

/** Little oblongs knocked off him, turning as they go: bits of memory. */
export function chips(g, q, s, { R, seed, n = 9, colors = [PAPER.bone, PAPER.black] }) {
  if (s < 0 || s > 0.6) return;
  for (let i = 0; i < n; i++) { const a = hash(seed + i) * TAU, v = R * (2.4 + 4 * hash(seed + i * 3)), x = q[0] + Math.cos(a) * v * out(s / 0.6, 2), y = q[1] + Math.sin(a) * v * out(s / 0.6, 2) + R * 6 * s * s, w = R * 0.42 * (1 - s / 0.6) * (0.5 + hash(seed + i * 5)); g.save(); g.translate(x, y); g.rotate(a + s * 9 * (hash(i + seed) - 0.5)); g.fillStyle = colors[i % colors.length]; g.fillRect(-w, -w * 0.32, 2 * w, 0.64 * w); g.restore(); }
}

/** The way a fist or a foot came, as one strip of paper: `pts` on the page, the oldest first, `w` as wide as it. */
export function sweep(g, pts, w, color) {
  if (pts.length < 3 || pts.some((p) => !p)) return;
  const side = pts.map(([x, y], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, h = w * (i / (pts.length - 1)) ** 0.8; return [x, y, (-(b[1] - a[1]) / l) * h, ((b[0] - a[0]) / l) * h]; });
  poly(g, [...side.map(([x, y, a, b]) => [x + a, y + b]), ...side.reverse().map(([x, y, a, b]) => [x - a, y - b])], color);
}
