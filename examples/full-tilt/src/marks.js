/** What is inked over the print: speed, force, smoke, sparks, and the spiral in a wheel. All of it from hashes, redrawn as often as `boil` changes. */
import { hash } from './montage.js';

const TAU = Math.PI * 2;
/** One long thin blade of ink from a to b, `w` across at a (or, `both`, in the middle). */
function sliver(g, ax, ay, bx, by, w, both = false) { const l = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / l) * w * 0.5, ny = ((bx - ax) / l) * w * 0.5; if (both) { const mx = ax + (bx - ax) * 0.4, my = ay + (by - ay) * 0.4; g.moveTo(ax, ay); g.lineTo(mx + nx, my + ny); g.lineTo(bx, by); g.lineTo(mx - nx, my - ny); } else { g.moveTo(ax + nx, ay + ny); g.lineTo(bx, by); g.lineTo(ax - nx, ay - ny); } g.closePath(); }

/** Speed: streaks along `angle`, thick toward the edges of the page and thin past him, running back `run` pages a drawing. `clear` keeps the middle of the band free of them. */
export function speed(g, W, H, { angle = 0, ink = '#000', amount = 1, seed = 0, run = 0, clear = 0.5, mid = [0.5, 0.5] }) {
  const R = Math.hypot(W, H), size = Math.min(W, H), n = Math.round(70 * amount); g.save(); g.translate(W * mid[0], H * mid[1]); g.rotate(angle); g.fillStyle = ink; g.beginPath();
  for (let i = 0; i < n; i++) {
    const v = (hash(i * 3.1 + seed) * 2 - 1), y = v * R * 0.5, near = Math.abs(v), keep = hash(i * 5.7 + seed) < 0.12 + Math.max(0, near - clear * 0.5) * 2.4; if (!keep) continue;
    const long = (0.25 + 0.75 * hash(i * 1.9 + seed)) * R * 0.7, x = ((hash(i * 7.7 + seed) + run * (0.6 + 0.8 * hash(i * 2.3))) % 1) * (R + long) - R / 2 - long / 2;
    sliver(g, x + long / 2, y, x - long / 2, y, size * (0.0012 + 0.009 * hash(i * 9.1 + seed) ** 3 * (0.4 + near)), true);
  }
  g.fill(); g.restore();
}
/** Force: wedges in from the edges toward (x, y), stopping about `inner` of the page's height short of it. */
export function focus(g, W, H, x, y, { inner = 0.42, ink = '#000', amount = 1, boil = 0, seed = 0, stretch = 1.25 }) {
  const R = Math.hypot(W, H), n = Math.round(150 * amount); g.fillStyle = ink; g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = ((i + hash(i * 1.3 + boil * 9 + seed)) / n) * TAU, r = H * inner * (0.86 + 0.5 * hash(i * 2.9 + boil * 5 + seed)), w = R * (0.004 + 0.022 * hash(i * 4.1 + boil * 3 + seed) ** 3), c = Math.cos(a) * stretch, s = Math.sin(a);
    sliver(g, x + c * R, y + s * R, x + c * r, y + s * r, w);
  }
  g.fill();
}
/** A blow: a star with ragged points, white in black (or the other way about). */
export function star(g, x, y, r, { ink = '#000', fill = '#f2f2f2', boil = 0, n = 17, thin = 0.42 }) {
  for (const [color, k] of [[ink, 1], [fill, 0.82]]) { g.fillStyle = color; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = ((i + 0.6 * (hash(i * 3.3 + boil * 7) - 0.5)) / (n * 2)) * TAU, q = r * k * (i % 2 ? thin * (0.8 + 0.4 * hash(i + boil)) : 0.55 + 0.75 * hash(i * 1.7 + boil * 11) ** 1.5); g.lineTo(x + Math.cos(a) * q * 1.15, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
}
/** Sparks thrown from (x, y), `age` seconds ago, mostly toward `way`. */
export function sparks(g, x, y, size, age, { ink = '#000', way = 0, wide = TAU, n = 40, seed = 0, life = 0.7, far = 0.9 }) {
  g.fillStyle = ink; g.beginPath();
  for (let i = 0; i < n; i++) { const l = life * (0.35 + 0.65 * hash(i * 2.2 + seed)); if (age > l) continue; const a = way + (hash(i * 5.1 + seed) - 0.5) * wide, v = far * size * (0.25 + hash(i * 3.7 + seed)), at = (t) => { const d = v * (1 - Math.exp(-t * 4)) * 0.6; return [x + Math.cos(a) * d, y + Math.sin(a) * d + size * 0.9 * t * t]; }, p = at(age), q = at(Math.max(0, age - 0.055)); sliver(g, ...p, ...q, size * 0.011 * (1 - age / l) * (0.5 + hash(i)), false); }
  g.fill();
}
/** Smoke, as manga draws it: one line round all of it, `puffs` [x, y, r]. */
export function smoke(g, puffs, { ink = '#000', fill = '#f2f2f2', line = 3 }) {
  for (const [color, o] of [[ink, line], [fill, 0]]) { g.fillStyle = color; g.beginPath(); for (const [x, y, r] of puffs) if (r + o > 0) { g.moveTo(x + r + o, y); g.arc(x, y, r + o, 0, TAU); } g.fill(); }
  // (A curl in some of them.)
  g.strokeStyle = ink; g.lineWidth = line * 0.8; g.lineCap = 'round'; for (const [i, [x, y, r]] of puffs.entries()) if (i % 3 === 0 && r > line * 4) { g.beginPath(); g.arc(x + r * 0.1, y + r * 0.1, r * 0.55, 2.6 + hash(i), 4.6 + hash(i)); g.stroke(); }
}
/** The spiral in a wheel. `on(u, v)` puts a place on the wheel (its rim is at 1) on the page, or gives null; `turn` is how far round it is. */
export function spiral(g, on, turn, { ink = '#000', paper = '#f2f2f2', arms = 3, wind = 1.15, rim = 1, hub = 0.03 }) {
  const N = 150, at = (r, a) => on(Math.cos(a) * r, Math.sin(a) * r); g.save(); g.beginPath(); for (let i = 0; i <= 120; i++) { const p = at(rim, (i / 120) * TAU); if (!p) { g.restore(); return; } g.lineTo(p[0], p[1]); } g.closePath(); g.fillStyle = paper; g.fill(); g.clip(); g.fillStyle = ink;
  for (let m = 0; m < arms; m++) { g.beginPath(); for (const side of [0, 1]) for (let i = 0; i <= N; i++) { const t = 1.7 * (side ? 1 - i / N : i / N), r = hub + (rim - hub) * t, p = at(r, turn + (m / arms) * TAU + wind * TAU * t ** 0.8 + (side ? Math.PI / arms : 0)); if (p) g.lineTo(p[0], p[1]); } g.closePath(); g.fill(); }
  g.restore();
}
