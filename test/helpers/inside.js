/**
 * Tells what is inside a closed shape from what is outside it. `solid(triangles)` takes trianglesIn's (surfaces.js) and gives
 * `(point) => boolean`: whether as much of the shape is ahead of the point as should be for one within it, along two ways at once.
 */
const CELL = 0.012;
const key = (a, b) => (Math.floor(a / CELL) + 4000) * 8001 + Math.floor(b / CELL) + 4000;

export function solid(triangles) {
  const ways = [[0, 1, 2], [1, 0, 2]].map(([along, i, j]) => {
    const bins = new Map();
    for (const { p } of triangles) {
      const [a0, a1, b0, b1] = [i, i, j, j].map((k, n) => Math[n % 2 ? 'max' : 'min'](p[0][k], p[1][k], p[2][k]));
      for (let a = Math.floor(a0 / CELL); a <= Math.floor(a1 / CELL); a++) for (let b = Math.floor(b0 / CELL); b <= Math.floor(b1 / CELL); b++) {
        const k = key((a + 0.5) * CELL, (b + 0.5) * CELL);
        if (bins.has(k)) bins.get(k).push(p); else bins.set(k, [p]);
      }
    }
    return (q) => {
      const u = q[i] + 1.3e-6, v = q[j] + 2.1e-6;
      let n = 0;
      for (const [a, b, c] of bins.get(key(u, v)) ?? []) {
        const d = (b[i] - a[i]) * (c[j] - a[j]) - (c[i] - a[i]) * (b[j] - a[j]);
        if (!d) continue;
        const s = ((u - a[i]) * (c[j] - a[j]) - (c[i] - a[i]) * (v - a[j])) / d, t = ((b[i] - a[i]) * (v - a[j]) - (u - a[i]) * (b[j] - a[j])) / d;
        if (s >= 0 && t >= 0 && s + t <= 1 && a[along] + s * (b[along] - a[along]) + t * (c[along] - a[along]) > q[along]) n += Math.sign(d);
      }
      return n !== 0;
    };
  });
  return (q) => ways.every((within) => within(q));
}
