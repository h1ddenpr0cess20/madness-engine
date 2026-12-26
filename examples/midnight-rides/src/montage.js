/**
 * The montage: which views of the one subject are on the page at a beat, worked wholly from the beat, so that the same beat always gives the same picture.
 * A view is a camera { at, look, fov (degrees, up and down), roll } and a place on the page { x, y (its middle, in half pages right and up of the page's), k (its size) }.
 */
const TAU = 2 * Math.PI, PLAIN = { x: 0, y: 0, k: 1 };
export const mix = (a, b, t) => a + (b - a) * t, clamp01 = (t) => Math.min(1, Math.max(0, t)), ease = (t) => t * t * (3 - 2 * t);
/** 0 to 1, always the same for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/**
 * `reel` is [name, bars] in order, round and round; `scenes[name]({ t (0 to 1 through it), b (beats into it), beat, side, seed, tall, lap })` gives { views, effect, cut, ... }.
 * A view may have a `tall` of its own, put over it on a page higher than it is wide; without one it is drawn in to fit.
 */
export function createMontage({ reel, scenes, seed = 0, beatsPerBar = 4 }) {
  const lap = reel.reduce((n, [, bars]) => n + bars, 0);
  const fit = ({ tall, ...v }) => ({ y: 0, ...v, x: (v.x ?? 0) * 0.45, k: (v.k ?? 1) * 0.6, ...tall });
  return {
    beats: lap * beatsPerBar,
    /** Where each scene of the first lap starts, in beats. */
    get cuts() { let b = 0; return reel.map(([, bars]) => { const at = b; b += bars * beatsPerBar; return at; }); },
    plan(beat, { tall = false } = {}) {
      beat = Math.max(0, beat);
      const bar = Math.floor(beat / beatsPerBar + 1e-9), round = Math.floor(bar / lap);
      let from = round * lap, i = 0;
      while (bar >= from + reel[i][1]) from += reel[i++][1];
      const [name, bars] = reel[i], scene = round * reel.length + i, b = beat - from * beatsPerBar, side = (round + i) % 2 ? -1 : 1;
      const made = scenes[name]({ t: clamp01(b / (bars * beatsPerBar)), b, beat, side, seed: seed + scene, tall, lap: round });
      return { effect: null, side, ...made, views: made.views.map((v) => (tall ? fit(v) : { ...PLAIN, ...v })), name, scene, b, bars, cut: `${scene}/${made.cut ?? ''}` };
    },
  };
}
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
