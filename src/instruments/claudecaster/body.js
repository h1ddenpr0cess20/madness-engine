import { belly, BODY_OUTLINE, forearm, JACK, JACK_MOUTH, TOP } from './layout.js';
import { clamp, edgeDistance, inside, inward, lerp, smooth, Solid, steps, tessellate } from './shape.js';

const EDGE = 12.7;
/** How round the edge is at each point of the outline: half an inch, less where a horn's tip turns tighter, and squarer where the neck is let in. */
const ROUND = (() => {
  const n = BODY_OUTLINE.length;
  const raw = BODY_OUTLINE.map((p, i) => {
    const a = BODY_OUTLINE[(i + n - 3) % n], b = BODY_OUTLINE[(i + 3) % n];
    const u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]];
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
    const radius = turn > 1e-3 ? (Math.hypot(...u) + Math.hypot(...v)) / 2 / turn : Infinity;
    const joint = smooth(40, 29, Math.abs(p[0])) * smooth(196, 212, p[1]);
    return lerp(Math.min(EDGE, 0.8 * radius), 1.2, joint);
  });
  return raw.map((_, i) => { let s = 0; for (let k = -4; k <= 4; k++) s += raw[(i + k + n) % n]; return s / 9; });
})();

/** The hole the jack's cup goes down, a little inside its flange. */
const JACK_HOLE = JACK_MOUTH.map(([x, y]) => {
  const c = Math.cos(JACK.angle), s = Math.sin(JACK.angle), u = 8.5 + (x - 8.5) * 1.05, v = y * 1.1;
  return [JACK.at[0] + u * c - v * s, JACK.at[1] + u * s + v * c];
});

/** The back's height at (x, y), or null outside the body: what lies against the player. */
export function backAt(x, y) {
  if (!inside(BODY_OUTLINE, x, y)) return null;
  const d = edgeDistance(BODY_OUTLINE, x, y);
  return -TOP + belly(x, y) + (d < EDGE ? EDGE - Math.sqrt(EDGE ** 2 - (EDGE - d) ** 2) : 0);
}

/** The body, and for each of its points how far in from the edge it is (mm): what a sunburst follows. */
export function buildBody() {
  const normal = inward(BODY_OUTLINE), n = BODY_OUTLINE.length;
  const front = (x, y) => TOP - forearm(x, y), back = (x, y) => -TOP + belly(x, y);
  const columns = BODY_OUTLINE.map((p, i) => ({
    p, n: normal[i],
    // (Where the forearm bevel and the belly cut leave little wood between them the two edges share what there is.)
    r: Math.min(ROUND[i], (front(...p) - back(...p)) / 2 - 0.6),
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
    const face = tessellate(rows[row], side > 0 ? 6 : 8, side > 0 ? JACK_HOLE : null), base = points.length - n, at = (i) => (i < n ? row * n + i : base + i);
    for (const [x, y] of face.points.slice(n)) points.push([x, y, side > 0 ? front(x, y) : back(x, y)]);
    for (const [a, b, c] of face.tris) tris.push(side > 0 ? [at(a), at(b), at(c)] : [at(a), at(c), at(b)]);
  }
  // The grain runs along the neck; round the sides the board's figure carries on over the edge.
  const solid = new Solid().mesh(points, tris, { core: [0, 40, 0], uv: ([x, y, z]) => [(x - 0.8 * z) / 400, (y + 0.4 * z) / 400] });
  const depths = points.map(([x, y]) => edgeDistance(BODY_OUTLINE, x, y));
  return { solid, depths: depths.map((d) => clamp(d, 0, 200)) };
}
