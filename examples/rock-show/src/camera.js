/**
 * Cameras. A view is a camera { at, look, fov (degrees, up and down), roll } and a place on the page { x, y (its middle, in half pages right and
 * up of the page's), k (its size) }, so that he can be a speck in a corner without the camera having to go there.
 */
const TAU = 2 * Math.PI;
export const mix = (a, b, t) => a + (b - a) * t, clamp01 = (t) => Math.min(1, Math.max(0, t)), ease = (t) => t * t * (3 - 2 * t);
/** 0 to 1, always the same for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Its right, up and back. */
export function axes({ at, look, roll = 0 }) {
  const back = unit(sub(at, look)), r = unit(cross(Math.abs(back[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], back)), u = cross(back, r), c = Math.cos(roll), s = Math.sin(roll);
  return [r.map((v, i) => v * c + u[i] * s), u.map((v, i) => v * c - r[i] * s), back];
}
/** The view matrix, by columns. */
export function viewOf(view) { const [r, u, b] = axes(view); return [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, view.at), -dot(u, view.at), -dot(b, view.at), 1]; }
/** The projection, by columns, for clip depths -1 to 1: an ordinary lens, its picture moved to (x, y) and made k times as big. */
export function projectionOf({ fov, x = 0, y = 0, k = 1 }, aspect, near, far) {
  const f = k / Math.tan((fov * TAU) / 720);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, -x, -y, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}
