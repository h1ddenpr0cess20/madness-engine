/**
 * A road as a line to be driven along: `route([{ m, turn, grade }])` goes `m` meters, turning `turn` radians to the left over them and
 * climbing at `grade` (0.06 is six percent up). `at(s)` is where it is `s` meters along, `locate(x, z, near)` how far along and how far
 * to the left of it a point is, `point(s, left, up)` a place beside it. It starts at the origin, heading along +z.
 */
const STEP = 2;
const lerp = (a, b, t) => a + (b - a) * t;

export function route(sections) {
  const X = [0], Y = [0], Z = [0], H = [0], G = [sections[0]?.grade ?? 0], C = [0];
  const length = sections.reduce((n, s) => n + s.m, 0), n = Math.ceil(length / STEP);
  const starts = [];
  sections.reduce((at, s) => { starts.push(at); return at + s.m; }, 0);
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * STEP;
    let k = starts.length - 1;
    while (k > 0 && starts[k] > s) k--;
    const { m, turn = 0, grade = 0 } = sections[k], t = Math.min(1, (s - starts[k]) / m);
    // (Eased into and out of: a bend's sharpness is a hump, and a hill comes on over a hundred meters.)
    const bend = (turn / m) * (1 - Math.cos(t * Math.PI * 2)), g = G[i] + (grade - G[i]) * Math.min(1, STEP / 45);
    C.push(bend); G.push(g);
    H.push(H[i] + bend * STEP);
    const h = H[i] + bend * STEP * 0.5;
    X.push(X[i] + Math.sin(h) * STEP); Z.push(Z[i] + Math.cos(h) * STEP); Y.push(Y[i] + g * STEP);
  }
  /** Off either end it goes straight on. */
  function at(s) {
    const u = s / STEP, i = Math.max(0, Math.min(n - 1, Math.floor(u))), t = u - i, h = lerp(H[i], H[i + 1], Math.min(1, Math.max(0, t)));
    return { x: lerp(X[i], X[i + 1], t), y: lerp(Y[i], Y[i + 1], t), z: lerp(Z[i], Z[i + 1], t), heading: h, grade: G[i], bend: s < 0 || s > length ? 0 : C[i] };
  }
  const road = {
    length, at,
    point(s, left = 0, up = 0) { const p = at(s); return [p.x + Math.cos(p.heading) * left, p.y + up, p.z - Math.sin(p.heading) * left]; },
    locate(x, z, near) {
      let s = near;
      for (let i = 0; i < 6; i++) { const p = at(s), d = (x - p.x) * Math.sin(p.heading) + (z - p.z) * Math.cos(p.heading); s += d; if (Math.abs(d) < 0.01) break; }
      const p = at(s);
      return { s, left: (x - p.x) * Math.cos(p.heading) - (z - p.z) * Math.sin(p.heading), ...p };
    },
  };
  return road;
}
