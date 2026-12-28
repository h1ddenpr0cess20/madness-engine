/**
 * The camera's own sums: a view is a camera { at, look, fov (degrees, up and down), roll } and a place on the page { x, y (its middle, in half
 * pages right and up of the page's), k (its size) }. `lens` is for marks drawn over what the press printed.
 */
import { axes } from 'madness-engine/print';

const TAU = 2 * Math.PI, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
/** 0 to 1, always the same for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export { axes };
/** A point to [x, y (pixels, down), how many pixels a unit is there, how far off], or null if it is behind the camera. `zoom` 0.05 is 5% nearer. */
export function lens(view, width, height, zoom = 0) {
  const [r, u, b] = axes(view), f = ((view.k ?? 1) * (1 + zoom) * height) / 2 / Math.tan((view.fov * TAU) / 720), cx = (width / 2) * (1 + (view.x ?? 0)), cy = (height / 2) * (1 - (view.y ?? 0));
  return (p) => { const d = p.map((q, i) => q - view.at[i]), z = -dot(b, d); return z < 0.01 ? null : [cx + (f * dot(r, d)) / z, cy - (f * dot(u, d)) / z, f / z, z]; };
}
