import { clamp, edgeDistance, inward, lerp, Solid, steps, tessellate } from './shape.js';

/**
 * How round the edge of a body is at each point of its `outline`: `edge`, less where a horn's tip turns tighter, and squarer where
 * the neck is let in (`joint(x, y)`, 0 to 1).
 */
export function edgeRounds(outline, edge, joint) {
  const n = outline.length;
  const raw = outline.map((p, i) => {
    const a = outline[(i + n - 3) % n], b = outline[(i + 3) % n];
    const u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]];
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
    const radius = turn > 1e-3 ? (Math.hypot(...u) + Math.hypot(...v)) / 2 / turn : Infinity;
    return lerp(Math.min(edge, 0.8 * radius), 1.2, joint(p[0], p[1]));
  });
  return raw.map((_, i) => { let s = 0; for (let k = -4; k <= 4; k++) s += raw[(i + k + n) % n]; return s / 9; });
}

/**
 * A solid body cut from a slab: its `outline`, how `round` its edge is at each point of that, the heights of its `front` and `back` at
 * any (x, y), and the outline of a `hole` in its front. Returns { solid, depths }: how far in from the edge each point is, for a burst.
 */
export function buildSlab(outline, { round, front, back, hole = null, gap = [6, 8] }) {
  const normal = inward(outline), n = outline.length;
  const columns = outline.map((p, i) => ({
    p, n: normal[i],
    // (Where contours leave little wood between them the two edges share what there is.)
    r: Math.min(round[i], (front(...p) - back(...p)) / 2 - 0.6),
  }));
  const ring = (d, side, drop) => columns.map(({ p, n: way, r }) => {
    const x = p[0] + way[0] * r * d, y = p[1] + way[1] * r * d;
    return [x, y, side > 0 ? front(x, y) - r * drop : back(x, y) + r * drop];
  });
  // Round the edge, from the front's flat to the back's, then a face for each: one skin, so that it shades without a seam.
  const turn = steps(0, Math.PI / 2, 7), rows = [
    ...turn.slice().reverse().map((a) => ring(1 - Math.cos(a), 1, 1 - Math.sin(a))), ...turn.map((a) => ring(1 - Math.cos(a), -1, 1 - Math.sin(a))),
  ];
  const points = rows.flat(), tris = [];
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); tris.push([a, a + n, b + n], [a, b + n, b]); }
  }
  for (const [row, side] of [[0, 1], [rows.length - 1, -1]]) {
    const face = tessellate(rows[row], side > 0 ? gap[0] : gap[1], side > 0 ? hole : null), base = points.length - n, at = (i) => (i < n ? row * n + i : base + i);
    for (const [x, y] of face.points.slice(n)) points.push([x, y, side > 0 ? front(x, y) : back(x, y)]);
    for (const [a, b, c] of face.tris) tris.push(side > 0 ? [at(a), at(b), at(c)] : [at(a), at(c), at(b)]);
  }
  // The grain runs along the neck; round the sides the board's figure carries on over the edge.
  const solid = new Solid().mesh(points, tris, { core: [0, 40, 0], uv: ([x, y, z]) => [(x - 0.8 * z) / 400, (y + 0.4 * z) / 400] });
  return { solid, depths: points.map(([x, y]) => clamp(edgeDistance(outline, x, y), 0, 200)) };
}
