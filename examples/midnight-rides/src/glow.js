/** Light that is drawn on the page and not in the scene: lamps, the red line a tail lamp leaves, snow. All of it from where things are and the moment alone. */
import { hash } from './montage.js';

const TAU = 2 * Math.PI, dots = new Map();
/** A soft round light in `color` ([r, g, b], 0 to 255). */
function dot(color) {
  const key = color.join(); if (dots.has(key)) return dots.get(key);
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [at, a] of [[0, 1], [0.08, 0.72], [0.22, 0.32], [0.5, 0.08], [1, 0]]) r.addColorStop(at, `rgba(${key},${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); dots.set(key, c); return c;
}
export function glow(g, x, y, r, color, alpha = 1, wide = 1) { if (!(alpha > 0.004) || !(r > 0.3)) return; g.globalAlpha = Math.min(1, alpha); g.drawImage(dot(color), x - r * wide, y - r, 2 * r * wide, 2 * r); g.globalAlpha = 1; }

/** How squarely a lamp at `p` that points `way` is seen from the camera: 1 straight into it, 0 or less from behind. */
export function facing(view, p, way) { const d = view.at.map((v, i) => v - p[i]), l = Math.hypot(...d) || 1; return d.reduce((n, v, i) => n + (v / l) * way[i], 0); }

/** A line of light through `points` ({ p, w (m), a }), each `lens`ed: a wide haze, the color, and a hot core. */
export function ribbon(g, to, points, color, unit) {
  g.save(); g.globalCompositeOperation = 'lighter';
  const on = points.map(({ p, w, a }) => { const q = to(p); return q && { x: q[0], y: q[1], w: Math.min(q[2] * w, 90 * unit), a }; });
  for (const [wide, alpha, hot] of [[5, 0.10, 0], [2.2, 0.22, 0], [0.8, 0.9, 0.35]]) for (let i = 1; i < on.length; i++) {
    const a = on[i - 1], b = on[i]; if (!a || !b || b.a <= 0.004) continue;
    const l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 0.01) continue;
    // (Four corners a piece, edge to edge, so that they do not add up where they meet.)
    const n = [(a.y - b.y) / l, (b.x - a.x) / l], [p, q] = [a, b].map((e) => Math.max(0.3 * unit, (wide * e.w) / 2));
    g.fillStyle = `rgba(${color.map((c) => Math.round(c + (255 - c) * hot * b.a)).join()},${alpha * b.a})`; g.beginPath(); g.moveTo(a.x + n[0] * p, a.y + n[1] * p); g.lineTo(b.x + n[0] * q, b.y + n[1] * q); g.lineTo(b.x - n[0] * q, b.y - n[1] * q); g.lineTo(a.x - n[0] * p, a.y - n[1] * p); g.fill();
  }
  g.restore();
}

/** Snow coming at `velocity` (m/s), white, in a box of `reach` meters about the camera; each flake as long as it goes in a 40th of a second. */
export function snow(g, to, view, time, { velocity = [1.5, -2.2, -24], reach = 15, count = 420, size = 0.022, unit = 1, alpha = 0.95 } = {}) {
  g.save(); g.lineCap = 'round'; g.strokeStyle = '#ffffff';
  for (let i = 0; i < count; i++) {
    const p = [0, 1, 2].map((k) => { const at = hash(i * 3 + k) * reach + velocity[k] * time + (k < 2 ? 0.35 * Math.sin(time * (1.3 + hash(i)) + i) : 0) - view.at[k] + reach / 2; return view.at[k] + (((at % reach) + reach) % reach) - reach / 2; });
    const a = to(p), b = to(p.map((v, k) => v - velocity[k] * 0.025)); if (!a || !b || a[3] < 0.7) continue;
    const w = Math.min(a[2] * size * (0.5 + hash(i + 900)), 26 * unit); if (w < 0.5) continue;
    // (Thinned out at the edge of its box, where it comes and goes.)
    g.globalAlpha = alpha * Math.min(1, Math.max(0, (reach / 2 - a[3]) / 2)); g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  g.restore();
}
/** Powder thrown up at `p` by a wheel, in white. */
export function powder(g, to, p, time, { seed = 0, size = 0.55, speed = 9, much = 1 } = {}) {
  for (let i = 0; i < 9; i++) {
    const age = (time * 2.6 + i / 9 + hash(seed)) % 1, n = Math.floor(time * 2.6 + i / 9 + hash(seed)) * 17 + i + seed * 5, a = to([p[0] + (hash(n) - 0.5) * 0.5, p[1] + 0.05 + age * (0.25 + 0.5 * hash(n + 3)), p[2] - age * speed * 0.3]);
    if (a && a[3] > 0.6) glow(g, a[0], a[1], a[2] * size * (0.6 + 1.5 * age), [255, 255, 255], 0.95 * much * (1 - age) ** 0.7, 1.25);
  }
}
/** Lines in from the edges of the page toward its middle, uneven and drawn anew for each `seed`. */
export function rush(g, W, H, { color, strength, seed, x = 0, y = 0 }) {
  if (!(strength > 0.02)) return;
  const cx = W * (0.5 + x / 2), cy = H * (0.5 - y / 2), far = Math.hypot(W, H) * 0.75; g.save(); g.fillStyle = color;
  for (let i = 0; i < 54; i++) { const a = ((i + hash(seed + i)) / 54) * TAU, w = 0.004 + 0.016 * hash(seed * 3 + i), r = far * (1 - strength * (0.25 + 0.35 * hash(seed + i * 7))); g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a - w) * far, cy + Math.sin(a - w) * far); g.lineTo(cx + Math.cos(a + w) * far, cy + Math.sin(a + w) * far); g.fill(); }
  g.restore();
}
