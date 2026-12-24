import { lettering } from '../athlete/art.js';

/** What is printed on the spaceman's suit, drawn on canvases. */

const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

/** Sixteen pinstripes, side by side. */
export function pinstripes({ Suit, Pinstripes }) {
  const [c, g] = canvasOf(2048, 16);
  g.fillStyle = Suit;
  g.fillRect(0, 0, 2048, 16);
  g.fillStyle = Pinstripes;
  for (let i = 0; i < 16; i++) g.fillRect(i * 128 + 58, 0, 12, 16);
  return c;
}

/** The captain's sunburst: twelve uneven rays, on a round patch of its own if `patch`. */
export function emblemBurst(size, { Crest, Suit, Trim }, patch = false) {
  const [c, g] = canvasOf(size, size), r = size / 2;
  g.translate(r, r);
  if (patch) {
    for (const [k, color] of [[0.98, Trim], [0.93, Crest], [0.83, Suit]]) { g.fillStyle = color; g.beginPath(); g.arc(0, 0, r * k, 0, Math.PI * 2); g.fill(); }
  }
  g.fillStyle = Crest;
  const LONG = [0.74, 0.6, 0.7, 0.58, 0.72, 0.62, 0.68, 0.6, 0.74, 0.57, 0.71, 0.61];
  LONG.forEach((l, i) => {
    g.save();
    g.rotate(i / 12 * Math.PI * 2 + 0.06);
    g.beginPath();
    g.moveTo(-0.035 * r, 0);
    g.lineTo(-0.06 * r, -l * r * 0.94);
    g.quadraticCurveTo(0, -l * r * 1.06, 0.06 * r, -l * r * 0.94);
    g.lineTo(0.035 * r, 0);
    g.fill();
    g.restore();
  });
  return c;
}

/** A name across the chest, leaning, with a tail under it as a ball club's script has. */
export function script(w, h, text, { Numbers, Trim }) {
  const [c, g] = canvasOf(w, h), word = lettering(Math.round(w * 0.92), Math.round(h * 0.66), text, { fill: Numbers, edge: Trim, weight: 0.21, gap: 0.3 });
  g.transform(1, -0.055, -0.14, 1, w * 0.06, h * 0.085);
  g.drawImage(word, 0, 0);
  for (const [color, fat] of [[Trim, 1], [Numbers, 0.5]]) {
    g.beginPath();
    const y = h * 0.79, x0 = w * 0.2, x1 = w * 0.9, t = h * 0.075;
    g.moveTo(x0, y);
    g.quadraticCurveTo(w * 0.55, y - t * (1 + fat), x1, y - t * (0.7 + 0.4 * fat));
    g.quadraticCurveTo(w * 0.6, y + t * (0.2 + fat), x0, y + t * 0.4 * fat);
    g.fillStyle = color;
    g.fill();
  }
  return c;
}
