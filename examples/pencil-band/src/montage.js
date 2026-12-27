/**
 * Views and what makes a picture of them. A view is a camera { at, look, fov (degrees, up and down), roll } and a place on the page { x, y (its middle, in half pages right and up of the page's), k (its size) }.
 */
const TAU = 2 * Math.PI;
export const mix = (a, b, t) => a + (b - a) * t, clamp01 = (t) => Math.min(1, Math.max(0, t)), ease = (t) => t * t * (3 - 2 * t);
/** 0 to 1, always the same for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** The other side of a view: of the subject, and of the page. */
export const flip = (v, m) => (m > 0 ? v : { ...v, at: [-v.at[0], v.at[1], v.at[2]], look: [-v.look[0], v.look[1], v.look[2]], roll: -(v.roll ?? 0), x: -(v.x ?? 0) });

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
/** A point to [x, y (pixels, down), how many pixels a unit is there, how far off], or null if it is behind the camera. `zoom` 0.05 is 5% nearer. */
export function lens(view, width, height, zoom = 0) {
  const [r, u, b] = axes(view), f = ((view.k ?? 1) * (1 + zoom) * height) / 2 / Math.tan((view.fov * TAU) / 720), cx = (width / 2) * (1 + (view.x ?? 0)), cy = (height / 2) * (1 - (view.y ?? 0));
  return (p) => { const d = sub(p, view.at), z = -dot(b, d); return z < 0.01 ? null : [cx + (f * dot(r, d)) / z, cy - (f * dot(u, d)) / z, f / z, z]; };
}
