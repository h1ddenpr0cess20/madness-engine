/** The emblems on an athlete's gear, drawn on canvases. */

export { lettering } from '../../models/block-lettering.js';

const star = (points, inner) => Array.from({ length: points * 2 }, (_, i) => {
  const a = Math.PI * i / points, r = i % 2 ? inner : 1;
  return [r * Math.sin(a), r * Math.cos(a)];
});

/** The helmet's emblems, facing right: outlines in a box from −1 to 1. */
const EMBLEMS = Object.freeze({
  Bolt: [[[1, 0.72], [-0.1, 0.6], [-0.72, -0.2], [-0.12, -0.12], [-1, -0.78], [0.42, 0.12], [-0.06, 0.1]]],
  Star: [star(5, 0.42)],
  Wing: [
    [[1, 0.5], [-0.9, 0.62], [-0.55, 0.34], [0.35, 0.2]],
    [[0.55, 0.14], [-0.75, 0.2], [-0.42, -0.04], [0.2, -0.1]],
    [[0.32, -0.18], [-0.55, -0.16], [-0.25, -0.38], [0.02, -0.42]],
  ],
  Claws: [
    [[0.95, 0.8], [0.1, 0.35], [-0.95, 0.55], [0.0, 0.1]],
    [[0.95, 0.3], [0.1, -0.1], [-0.9, 0.02], [0.05, -0.34]],
    [[0.85, -0.2], [0.1, -0.5], [-0.75, -0.5], [0.05, -0.72]],
  ],
  Peak: [
    [[-1, -0.62], [-0.3, 0.5], [-0.12, 0.3], [0.16, 0.86], [0.48, 0.24], [0.6, 0.38], [1, -0.62], [0.42, -0.4], [0.2, -0.56], [-0.08, -0.3], [-0.36, -0.58]],
    [[-0.72, -0.86], [0.8, -0.86], [0.66, -0.72], [-0.58, -0.72]],
  ],
  Flame: [
    [[-0.12, 1], [0.1, 0.52], [0.34, 0.72], [0.4, 0.3], [0.72, 0.36], [0.74, -0.28], [0.46, -0.72], [0.06, -0.94], [-0.36, -0.8], [-0.7, -0.42], [-0.66, 0.1], [-0.42, 0.42], [-0.36, 0.08], [-0.16, 0.38]],
  ],
  Sticks: [
    [[-0.86, 0.94], [-0.7, 0.98], [0.52, -0.56], [0.98, -0.56], [1, -0.78], [0.42, -0.78]],
    [[0.86, 0.94], [0.7, 0.98], [-0.52, -0.56], [-0.98, -0.56], [-1, -0.78], [-0.42, -0.78]],
    [[-0.3, 0.62], [0.3, 0.62], [0.3, 0.86], [-0.3, 0.86]],
  ],
});
export const EMBLEM_NAMES = Object.freeze(Object.keys(EMBLEMS));

/** An emblem, `fill` edged in `edge`, and in `outer` past that if it is given; `back` faces it the other way. */
export function emblem(size, name, { fill, edge, outer = null, back = false }) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), r = size * 0.42;
  g.lineJoin = 'round';
  for (const pass of outer ? [-1, 0, 1] : [0, 1]) {
    for (const outline of EMBLEMS[name]) {
      g.beginPath();
      outline.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](size / 2 + (back ? -x : x) * r, size / 2 - y * r));
      g.closePath();
      if (pass > 0) { g.fillStyle = fill; g.fill(); } else { g.strokeStyle = pass ? outer : edge; g.lineWidth = size * (pass ? 0.125 : 0.075); g.stroke(); }
    }
  }
  return c;
}
