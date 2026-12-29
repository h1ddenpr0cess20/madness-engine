/**
 * Where he is seen from. A view is a camera { at, look, fov, roll } and a place on the page { x, y (its middle, in half pages right and up), k
 * (its size) }, as the engine's press takes them. `fit` finds the one that puts all of a move, from its lowest to its highest, in a given part of the page.
 */
const TAU = 2 * Math.PI, sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Its right, up and back. */
export function axes({ at, look, roll = 0 }) {
  const back = unit(sub(at, look)), r = unit(cross(Math.abs(back[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], back)), u = cross(back, r), c = Math.cos(roll), s = Math.sin(roll);
  return [r.map((v, i) => v * c + u[i] * s), u.map((v, i) => v * c - r[i] * s), back];
}
/** The light goes with the camera, high on one side, so that he is always modeled and his shadow always falls to the right. */
export function keyOf(view) { const [r, , b] = axes(view); return [0, 1, 2].map((i) => -0.55 * r[i] + 0.45 * b[i] + (i === 1 ? 0.8 : 0)); }

/** `round` and `up` in degrees, `from` far off; all `points` within `rect` { x, y, w, h } (parts of the page, from its left top), as large as they will go. */
export function fit(points, { round, up, roll = 0, fov = 28, far = 7.5, rect, aspect, most = 9 }) {
  const a = (round * TAU) / 360, e = (up * TAU) / 360, mid = [0, 1, 2].map((i) => (Math.min(...points.map((p) => p[i])) + Math.max(...points.map((p) => p[i]))) / 2);
  const view = { at: [mid[0] + Math.sin(a) * Math.cos(e) * far, mid[1] + Math.sin(e) * far, mid[2] + Math.cos(a) * Math.cos(e) * far], look: mid, fov, roll }, [r, u, b] = axes(view), f = 1 / Math.tan((fov * TAU) / 720);
  let l = 9, t = -9, R = -9, B = 9; for (const p of points) { const d = sub(p, view.at), z = -dot(b, d), x = (f * dot(r, d)) / z, y = (f * dot(u, d)) / z; l = Math.min(l, x); R = Math.max(R, x); t = Math.max(t, y); B = Math.min(B, y); }
  const k = Math.min((rect.w * 2 * aspect) / (R - l), (rect.h * 2) / (t - B), most), cx = (rect.x + rect.w / 2) * 2 - 1, cy = 1 - (rect.y + rect.h / 2) * 2;
  // (`low` keeps his feet on one line whatever he does, by the bottom of its place and not its middle.)
  const y = rect.low ? 1 - (rect.y + rect.h) * 2 - B * k : cy - ((t + B) / 2) * k;
  return { ...view, k, x: cx - (((l + R) / 2) * k) / aspect, y };
}
