/** Puts a hand or a foot of an engine skeleton where it is wanted, the elbow or knee pointed where it is wanted. */
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** A frame (its three axes) with `y` just so and `x` as near as it can be. */
const frame = (x, y) => { const v = unit(y), u = unit(add(x, v, -dot(x, v))); return [u, v, cross(u, v)]; };
/** The turn, as rows, that takes frame `a` to frame `b`. */
const between = (a, b) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => b[0][r] * a[0][c] + b[1][r] * a[1][c] + b[2][r] * a[2][c]));

const pivot = (k, name) => k.pivots[k.index.get(name)];
/** The turn bone `name` has now, as rows. */
export function turnOf(k, name) { const o = k.index.get(name) * 12, M = k.matrices; return [0, 1, 2].map((r) => unit([M[o + r * 4], M[o + r * 4 + 1], M[o + r * 4 + 2]])); }

/** Turns bone `name` to `turn` (in the hero's own space), whatever its parent is doing. The skeleton must be worked out up to its parent. */
export function setTurn(k, name, turn) {
  const i = k.index.get(name), P = turnOf(k, k.names[k.parents[i]]), L = [0, 1, 2].map((r) => [0, 1, 2].map((c) => P[0][r] * turn[0][c] + P[1][r] * turn[1][c] + P[2][r] * turn[2][c]));
  k.pose[i].rot = [Math.atan2(L[2][1], L[2][2]), Math.asin(Math.max(-1, Math.min(1, -L[2][0]))), Math.atan2(L[1][0], L[0][0])];
  k.computeBone(i);
}

/** Reaches: `part` is 'arm' or 'leg', `S` the side, `to` where the wrist or ankle goes, `toward` which way the elbow or knee points; `end` { down, across } turns the hand or foot. */
export function reach(k, part, S, to, toward, end = null) {
  const [a, b, c] = (part === 'arm' ? ['arm', 'fore', 'hand'] : ['thigh', 'shin', 'foot']).map((n) => n + S), pa = pivot(k, a), pb = pivot(k, b), pc = pivot(k, c), u = sub(pb, pa), v = sub(pc, pb), A = Math.hypot(...u), B = Math.hypot(...v);
  k.compute();
  const from = k.point(a, pa), way = sub(to, from), d = Math.min(Math.hypot(...way), (A + B) * 0.998), dir = unit(way), x = (A * A - B * B + d * d) / (2 * d), h = Math.sqrt(Math.max(1e-6, A * A - x * x)), out = unit(add(toward, dir, -dot(toward, dir)));
  const joint = add(add(from, dir, x), out, h), wrist = add(from, dir, d), U = sub(joint, from), V = sub(wrist, joint), hinge = unit(cross(U, V)).map((n) => (part === 'arm' ? -n : n));
  setTurn(k, a, between(frame([1, 0, 0], u), frame(hinge, U)));
  setTurn(k, b, between(frame([1, 0, 0], v), frame(hinge, V)));
  if (end) setTurn(k, c, between(frame([1, 0, 0], [0, -1, 0]), frame(end.across, end.down)));
}

/** A body forgotten and its fists kept, for a pose made from nothing. */
export function bare(k) { for (const n of k.names) if (!/thumb|index|middle|ring|pinky|lip|eye|lid|brow|jaw/.test(n)) { const p = k.bone(n); p.rot.fill(0); p.move.fill(0); } }
