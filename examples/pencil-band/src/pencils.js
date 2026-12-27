/** A box of colored pencils: strokes and shading on a dark page, with the paper's tooth in them, drawn again a few times a second. */
import { hash } from './montage.js';

const SIZE = 384, shades = new Map();
/** Shading in `color`: strokes side by side along x, some hard, some light, the paper showing through. */
export function shade(color, { heavy = 1, seed = 1 } = {}) {
  const key = `${color} ${heavy} ${seed}`; if (shades.has(key)) return shades.get(key);
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = SIZE; g.strokeStyle = color; g.lineCap = 'round';
  for (let i = 0; i < 420 * heavy; i++) { const y = hash(i * 1.7 + seed) * SIZE, x = hash(i * 2.3 + seed) * SIZE, l = SIZE * (0.15 + 0.4 * hash(i * 3.1 + seed)), dy = (hash(i * 4.9) - 0.5) * 7; g.globalAlpha = 0.16 + 0.30 * hash(i * 5.3 + seed); g.lineWidth = 1 + 2.6 * hash(i * 6.1); for (const [ox, oy] of [[0, 0], [-SIZE, 0], [0, -SIZE], [0, SIZE]]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + l / 2, y + oy + dy, x + ox + l, y + oy + dy * 0.4); g.stroke(); } }
  // The tooth: what the lead does not reach.
  const d = g.getImageData(0, 0, SIZE, SIZE), a = d.data; for (let i = 0; i < SIZE * SIZE; i++) { const x = i % SIZE, y = Math.floor(i / SIZE), n = 0.55 * hash(i * 0.731) + 0.45 * hash(Math.floor(x / 2) * 7.1 + Math.floor(y / 2) * 311.7); a[i * 4 + 3] *= n < 0.30 ? 0.25 : 0.65 + 0.5 * n; } g.putImageData(d, 0, 0);
  shades.set(key, c); return c;
}
/** Fills `path` (a function that draws it) with shading in `color`, the strokes at `turn` from (x, y). */
export function fill(g, path, color, { turn = 0, x = 0, y = 0, scale = 1, alpha = 1, heavy = 1, seed = 1, frame = 0 } = {}) {
  const p = g.createPattern(shade(color, { heavy, seed }), 'repeat'), m = new DOMMatrix().translate(x, y).rotate((turn * 180) / Math.PI).scale(scale).translate(hash(frame + 3) * SIZE, hash(frame + 9) * SIZE); p.setTransform(m);
  g.save(); g.globalAlpha *= alpha; g.fillStyle = p; g.beginPath(); path(g); g.fill(); g.restore();
}
/** A stroke through `points` ([x, y] each, or null for one that is out of sight), `width(0 to 1)` wide: a pencil gone over it twice. */
export function stroke(g, points, width, color, px, frame = 0, alpha = 1) {
  if (points.length < 2 || points.some((p) => !p)) return;
  g.save(); g.fillStyle = color;
  for (let pass = 0; pass < 2; pass++) {
    const off = (i) => (hash(frame * 1.3 + pass * 31 + i * 0.7) - 0.5) * px * 1.6 + (pass ? 0.9 * px : 0); g.globalAlpha = alpha * (pass ? 0.55 : 0.92); g.beginPath(); const back = [];
    points.forEach(([x, y], i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = Math.max(0.3 * px, width(i / (points.length - 1)) * px * (pass ? 0.55 : 1) * (0.42 + 0.16 * hash(i * 3.7 + frame))), qx = x + off(i), qy = y + off(i + 50); g[i ? 'lineTo' : 'moveTo'](qx - (dy / l) * w, qy + (dx / l) * w); back.push([qx + (dy / l) * w, qy - (dx / l) * w]); });
    for (const [x, y] of back.reverse()) g.lineTo(x, y); g.closePath(); g.fill();
  }
  g.restore();
}
export const spindle = (w) => (t) => w * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.7;
