/**
 * The noises, written on the page the way manga has them: katakana, each stroke of each letter here as points on a square of 100 by 100 and drawn as a brush would,
 * heavy where it lands and thin where it leaves. Nothing is typeset, so nothing has to be loaded.
 */
import { hash } from './montage.js';

// [how heavy, ...points]. The two ticks that make a hard sound of a soft one (ト to, ド do) are DAKU, up on the right.
const DAKU = [[0.8, [74, 4], [84, 22]], [0.8, [90, -2], [100, 16]]];
const KANA = {
  ト: [[1.1, [36, 6], [37, 50], [36, 96]], [1, [38, 36], [78, 60]]],
  ド: [[1.1, [30, 6], [31, 50], [30, 96]], [1, [32, 38], [72, 62]], ...DAKU],
  ゴ: [[1, [12, 28], [68, 25], [70, 50], [66, 90]], [1, [8, 86], [74, 84]], [0.8, [76, 2], [86, 18]], [0.8, [90, -4], [100, 12]]],
  ギ: [[1, [10, 38], [72, 26]], [1.1, [4, 66], [82, 52]], [1.1, [32, 6], [44, 50], [56, 98]], ...DAKU],
  ィ: [[1, [76, 34], [52, 58], [20, 74]], [1, [54, 58], [54, 100]]],
  ン: [[1.1, [12, 18], [40, 38]], [1.2, [10, 92], [52, 78], [92, 26]]],
  シ: [[1, [20, 8], [46, 22]], [1, [8, 36], [34, 50]], [1.2, [10, 94], [54, 82], [94, 36]]],
  ー: [[1.2, [6, 52], [50, 48], [94, 50]]],
  ポ: [[1, [6, 32], [80, 28]], [1.1, [44, 6], [45, 60], [43, 94], [32, 84]], [0.9, [24, 48], [8, 78]], [0.9, [64, 48], [82, 76]]],
  ヴ: [[0.9, [42, 0], [42, 20]], [0.9, [12, 26], [14, 48]], [1.1, [12, 26], [74, 22], [68, 56], [28, 98]], ...DAKU],
  ォ: [[1, [18, 56], [84, 52]], [1, [58, 34], [59, 70], [57, 98], [48, 92]], [0.9, [56, 56], [40, 76], [18, 90]]],
  ザ: [[1.1, [2, 36], [84, 30]], [1, [24, 10], [26, 62]], [1.1, [58, 6], [60, 52], [30, 98]], ...DAKU],
  ブ: [[1.2, [10, 20], [72, 16], [64, 54], [22, 96]], ...DAKU],
  ガ: [[1.1, [6, 34], [74, 28], [72, 62], [58, 94], [46, 86]], [1.1, [38, 6], [36, 54], [10, 96]], ...DAKU],
  カ: [[1.1, [8, 34], [86, 28], [82, 64], [66, 94], [54, 86]], [1.1, [44, 6], [40, 54], [12, 96]]],
  ャ: [[1, [18, 60], [84, 48], [72, 66]], [1, [38, 38], [54, 98]]],
  ラ: [[1, [22, 14], [78, 12]], [1.1, [10, 40], [86, 36], [74, 68], [36, 96]]],
  ッ: [[0.9, [20, 48], [30, 68]], [0.9, [46, 44], [54, 62]], [1, [86, 44], [76, 78], [42, 98]]],
};
const RING = { ポ: [94, 8, 9] };

/** One stroke as an outline: along its points (smoothed) and back, `w` thick at its start, thin at its end, `out` more all round. */
function stroke(g, [heavy, ...P], w, out, seed) {
  const N = 10, at = (t) => { const u = t * (P.length - 1), i = Math.min(P.length - 2, Math.floor(u)), f = u - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3)); };
  const L = [], R = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = at(t), q = at(Math.min(1, t + 0.02)), o = at(Math.max(0, t - 0.02)), dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, h = (w * heavy * (0.62 + 0.38 * Math.cos(t * 2.6)) * (0.9 + 0.2 * hash(seed + i * 1.7))) / 2 + out, end = i === 0 ? -1 : i === N ? 1 : 0, ex = (dx / l) * end * (out + (end < 0 ? w * 0.12 : 0)), ey = (dy / l) * end * (out + (end < 0 ? w * 0.12 : 0));
    L.push([p[0] - (dy / l) * h + ex, p[1] + (dx / l) * h + ey]); R.push([p[0] + (dy / l) * h + ex, p[1] - (dx / l) * h + ey]);
  }
  g.beginPath(); for (const [i, p] of [...L, ...R.reverse()].entries()) if (i) g.lineTo(...p); else g.moveTo(...p); g.closePath(); g.fill();
}

/**
 * Writes `text` on `g` with its middle at (x, y), each letter `size` high: { angle, down (one under another), step (how far apart), ink, rim (the color round it), wide (how heavy), grow (each letter as much
 * bigger than the last), show (0 to 1, how much of it is there yet), boil }.
 */
export function write(g, text, x, y, size, { angle = 0, down = false, step = 0.92, ink = '#000', rim = '#f2f2f2', wide = 19, grow = 1, show = 1, boil = 0, lean = 0 } = {}) {
  const all = [...text], total = all.reduce((n, _, i) => n + grow ** i, 0) * step; let along = -total / 2;
  g.save(); g.translate(x, y); g.rotate(angle);
  for (const [i, c] of all.entries()) {
    const s = (size * grow ** i) / 100, mid = along + (grow ** i * step) / 2; along += grow ** i * step; if ((i + 0.5) / all.length > show + 1e-6 && show < 1) continue;
    const wob = (k) => (hash(i * 7.1 + k + boil * 13.7) - 0.5) * 3;
    g.save(); g.translate(...(down ? [0, mid * size] : [mid * size, 0])); g.transform(1, 0, lean, 1, 0, 0); g.rotate((wob(1) * Math.PI) / 180); g.scale(s, s); g.translate(-50 + wob(2) * 0.5, -50 + wob(3) * 0.5);
    const ring = RING[c];
    for (const [color, out] of [[rim, wide * 0.36], [ink, 0]]) { g.fillStyle = color; for (const [j, q] of KANA[c].entries()) stroke(g, q, wide, out, i * 31 + j * 3.3); if (ring) { g.strokeStyle = color; g.lineWidth = wide * 0.42 + out * 2; g.beginPath(); g.arc(...ring, 0, 7); g.stroke(); } }
    g.restore();
  }
  g.restore();
}
export const LETTERS = Object.keys(KANA);
