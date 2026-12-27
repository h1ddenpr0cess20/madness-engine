/** The picture, worked out from the beat alone: `draw(beat)` draws that moment, whatever was drawn before. */
import { createEngraver } from 'madness-engine/engrave';
import { axes } from 'madness-engine/print';
import { createCast } from './cast.js';
import { PAGES } from './look.js';
import { drawBehind, drawDebt, drawMarks, drawNote, stamp } from './marks.js';
import { plan as planOf, FLY, metAt } from './scenes.js';
import { CUTS, feel, hash, LENGTH, sceneAt, SECOND, SECONDS } from './score.js';
import { renderSound } from './sound.js';

/** How much is done to it: { marks, jolt, boil (new drawings a second) }. */
export const AMOUNTS = { clean: { marks: 0, jolt: 0, boil: 0 }, lines: { marks: 1, jolt: 1, boil: 12 }, fried: { marks: 1, jolt: 1.7, boil: 15 } };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A point to [x, y (pixels, down), how many pixels a unit is there, how far off], or null if it is behind the camera. */
export function lens(view, W, H) {
  const [r, u, b] = axes(view), f = ((view.k ?? 1) * H) / 2 / Math.tan((view.fov * Math.PI) / 360), cx = (W / 2) * (1 + (view.x ?? 0)), cy = (H / 2) * (1 - (view.y ?? 0));
  return (p) => { const d = p.map((q, i) => q - view.at[i]), z = -dot(b, d); return z < 0.05 ? null : [cx + (f * dot(r, d)) / z, cy - (f * dot(u, d)) / z, f / z, z]; };
}

export async function createFilm(canvas, { textureSize } = {}) {
  const cast = await createCast({ textureSize }), press = createEngraver(), g = canvas.getContext('2d', { alpha: false });
  press.canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  function draw(beat, { amount = 'lines' } = {}) {
    const a = AMOUNTS[amount], W = canvas.width, H = canvas.height, size = Math.min(W, H), unit = size / 1080, at = sceneAt(beat), t = beat * SECOND, p = planOf(at, beat, W / H), page = PAGES[p.page], seed = Math.floor(t * a.boil + 1e-6), shake = Math.floor(t * 30);
    const colors = { ...page, spark: p.page === 'note' ? page.second : page.body }, lands = at.lands;
    const sharp = feel(['blow', 'bat', 'kick'], beat, 0.07) * a.jolt, low = feel(['shot', 'blast', 'thud', 'stamp'], beat, 0.07) * a.jolt, near = (0.045 * feel(['blow', 'kick', 'shot'], beat, 0.09) + 0.09 * feel(['blast'], beat, 0.22)) * a.jolt;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = page.paper; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
    // The whole page is knocked, and everybody with it.
    g.translate(W / 2 + 0.011 * sharp * (shake % 2 ? 1 : -1) * size, H / 2 + (0.011 * low + 0.005 * sharp) * size); g.rotate(0.006 * sharp * (hash(shake) - 0.5)); g.translate(-W / 2, -H / 2);
    drawBehind(g, W, H, p, beat, colors, unit);
    let played = null;
    const print = (view, w, h, more) => {
      const play = view.play ?? p.play; if (play !== played) { cast.clear(); play(cast); cast.settle(); played = play; }
      const [right, up, back] = axes(view), key = right.map((r, i) => -0.62 * r + 0.55 * up[i] + 0.5 * back[i] + (i === 1 ? 0.25 : 0));
      return press.print(cast.scene, view, w, h, { key, middle: [0, 0.6, 1], reach: 5.2, line: 1.5 * Math.min(1, 0.55 + (view.k ?? 1) * 0.5), boil: seed % 64, page, pitch: 4.6 * Math.min(1, 0.62 + (view.k ?? 1) * 0.38), ...more });
    };
    for (const it of p.views) {
      const view = { ...it, k: (it.k ?? 1) * (1 + near) };
      if (view.oval) {
        drawNote(g, W, H, beat, colors, unit, view.zoom, (x, y, rx, ry, u) => {
          const v = { ...view, k: (view.k * ry) / (0.252 * H) }; // (As big in his oval whatever the shape of the page.)
          g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fillStyle = page.body; g.fill(); g.clip(); g.strokeStyle = page.main; g.lineWidth = 1.8 * u; g.beginPath(); for (let i = -60; i < 60; i++) { const q = y + i * 9.5 * u; g.moveTo(x - rx, q); g.bezierCurveTo(x - rx / 3, q + 16 * u, x + rx / 3, q - 16 * u, x + rx, q); } g.stroke(); g.drawImage(print(v, W, H), 0, 0); g.restore();
          g.strokeStyle = page.main; for (const [d, pen] of [[0, 5], [12, 14], [27, 3]]) { g.lineWidth = pen * u; g.beginPath(); g.ellipse(x, y, rx + d * u, ry + d * u, 0, 0, 7); g.stroke(); }
        });
        continue;
      }
      g.drawImage(print(view, W, H), 0, 0);
      if (!view.still) drawMarks(g, W, H, { to: lens(view, W, H), beat, lands, cast, met: /barrel|seal|tunnel/.test(at.name) ? null : (e) => metAt(cast, e), touch: (e) => touchOf(cast, e), colors, unit, seed, amount: a.marks });
    }
    const last = lands.find((e) => e.kind === 'stamp'); if (last) stamp(g, W, H, (beat - last.beat) * SECOND, page.debt, p.note ? { k: 1.15, y: 0.02 } : { x: W < H ? 0 : -0.24, y: 0.16, k: 0.86 });
    if (!p.note) drawDebt(g, W, H, beat, colors, unit);
    return { ...p, at, paper: page.paper };
  }
  /** The way a fist, a boot or the bat came to where it landed. */
  const touchOf = (c, e) => (e.kind === 'bat' ? c.paths.swing : e.kind === 'kick' ? c.paths['front-kick'].map((q) => [q[0], q[1], q[2] + 2.45]) : c.paths[e.move]);
  let made = null;
  const film = {
    canvas, cast, draw, amount: 'lines', duration: SECONDS, cuts: CUTS, fly: FLY,
    reset() {}, seek: (t) => film.draw(Math.min(LENGTH - 1e-4, Math.max(0, t / SECOND)), { amount: film.amount }),
    buffer: (rate = 48000) => (made ??= renderSound(rate)),
    async sound(rate = 48000) { const b = await film.buffer(rate); return [b.getChannelData(0), b.getChannelData(1)]; },
  };
  return film;
}
