import { GLYPHS } from './lettering.js';

/** Block capitals and athletic numbers painted on canvases: for a jersey, a puck, a stick. */

/** Athletic block digits: one line each through a box one wide and one tall, its corners cut. */
const C = 0.24;
const DIGITS = Object.freeze({
  0: [[[C, 0], [1 - C, 0], [1, C], [1, 1 - C], [1 - C, 1], [C, 1], [0, 1 - C], [0, C], [C, 0], [1 - C, 0]]],
  1: [[[0.18, 0.8], [0.52, 1], [0.52, 0]], [[0.16, 0], [0.88, 0]]],
  2: [[[0, 0.74], [0, 1 - C], [C, 1], [1 - C, 1], [1, 1 - C], [1, 0.62], [0, 0.18], [0, 0], [1, 0], [1, 0.16]]],
  3: [[[0, 0.78], [0, 1 - C], [C, 1], [1 - C, 1], [1, 1 - C], [1, 0.66], [0.8, 0.51], [1, 0.36], [1, C], [1 - C, 0], [C, 0], [0, C], [0, 0.22]], [[0.36, 0.51], [0.82, 0.51]]],
  4: [[[0.74, 0], [0.74, 1], [0, 0.34], [0, 0.26], [1, 0.26]]],
  5: [[[1, 1], [0.04, 1], [0.04, 0.56], [1 - C, 0.6], [1, 0.6 - C], [1, C], [1 - C, 0], [C, 0], [0, C]]],
  6: [[[1, 0.85], [0.85, 1], [1 - C, 1], [C, 1], [0, 1 - C], [0, C], [C, 0], [1 - C, 0], [1, C], [1, 0.36], [1 - C, 0.54], [0.04, 0.54]]],
  7: [[[0, 0.84], [0, 1], [1, 1], [0.38, 0]]],
  8: [[[C, 0.51], [0, 0.69], [0, 1 - C], [C, 1], [1 - C, 1], [1, 1 - C], [1, 0.69], [1 - C, 0.51], [C, 0.51], [0, 0.33], [0, C], [C, 0], [1 - C, 0], [1, C], [1, 0.33], [1 - C, 0.51]]],
  9: [[[0, 0.15], [0.15, 0], [C, 0], [1 - C, 0], [1, C], [1, 1 - C], [1 - C, 1], [C, 1], [0, 1 - C], [0, 0.64], [C, 0.46], [0.96, 0.46]]],
});

function linesOf(ch) {
  return DIGITS[ch] ?? GLYPHS[ch]?.map(([a, b, c, d]) => [[a, b], [c, d]]) ?? [];
}

/** Writes `text` across the middle of a `w` × `h` canvas in block capitals, `fill` edged in `edge`. */
export function lettering(w, h, text, { fill, edge = null, weight = 0.2, aspect = 0.62, gap = 0.26 }) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d'), n = text.length;
  if (!n) return c;
  // As tall as the canvas allows, or as wide.
  const wide = (tall) => tall * (n * aspect + (n - 1) * gap + weight * 1.7);
  const tall = Math.min(h / (1 + weight * 1.7), h * w / wide(h));
  const glyph = tall * aspect, step = glyph + tall * gap, x0 = w / 2 - (n * glyph + (n - 1) * tall * gap) / 2, y0 = h / 2 + tall / 2;
  g.lineCap = 'square';
  g.lineJoin = 'miter';
  const passes = edge ? [[edge, weight * 1.62], [fill, weight]] : [[fill, weight]];
  for (const [color, thick] of passes) {
    g.strokeStyle = color;
    g.lineWidth = tall * thick;
    for (let k = 0; k < n; k++) {
      for (const line of linesOf(text[k])) {
        g.beginPath();
        line.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x0 + k * step + x * glyph, y0 - y * tall));
        g.stroke();
      }
    }
  }
  return c;
}
