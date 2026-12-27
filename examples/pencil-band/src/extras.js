/** Two things that go over the picture: the words, lettered as they are sung, and the crowd. */
import { hash } from './montage.js';
import { fill, shade } from './pencils.js';

/** The syllables sung since beat `from`, each where its note is: along with the time, and up with the tune. */
export function lettering(g, W, H, { arr, beat, frame, light, from, long, side, tall }) {
  const size = Math.min(W * (tall ? 1 : 0.62), H), sung = arr.between(from, beat + 1e-6).filter((e) => e.who === 'voice'), all = arr.between(from, from + long).filter((e) => e.who === 'voice'); if (!all.length) return;
  const low = Math.min(...all.map((e) => e.note)), high = Math.max(...all.map((e) => e.note), low + 5), colors = arr.song.lights, rows = tall ? 4 : long > 4 ? 3 : 2, per = long / rows; g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const [i, e] of sung.entries()) {
    const at = e.beat - from, row = Math.min(rows - 1, Math.floor(at / per + 1e-6)), age = (beat - e.beat) * arr.second, pop = 1 + 0.7 * Math.exp(-age / 0.05), px = size * (tall ? 0.085 : 0.115) * (0.8 + 0.35 * Math.min(1.6, e.long)), u = (at - row * per + 0.35) / per, x = tall ? W * (0.08 + 0.86 * u) : W * ((side > 0 ? 0.40 : 0.06) + 0.52 * u), y = H * ((tall ? 0.07 : 0.14) + row * (tall ? 0.125 : 0.78 / rows) + 0.10 * (1 - (e.note - low) / (high - low))), color = colors[i % colors.length];
    g.save(); g.translate(x, y); g.rotate((hash(e.beat) - 0.5) * 0.35); g.scale(pop, pop); g.font = `900 ${px}px "Arial Black", "Avenir Next", Impact, system-ui, sans-serif`; g.lineWidth = px * 0.22; g.strokeStyle = light ? '#1b1726' : '#0d0b16'; g.strokeText(e.word.toUpperCase(), 0, 0); g.fillStyle = light ? '#fffaf0' : '#fff6e4'; g.fillText(e.word.toUpperCase(), 0, 0); const p = g.createPattern(shade(color, { heavy: 2.4, seed: 7 }), 'repeat'); p.setTransform(new DOMMatrix().rotate(-28).scale(0.6).translate(hash(frame) * 300, 0)); g.fillStyle = p; g.fillText(e.word.toUpperCase(), 0, 0); g.restore();
  }
  g.restore();
}
/** Heads and hands along the bottom of the page, up on the beat. */
export function crowd(g, W, H, { arr, beat, frame, light }) {
  const size = Math.max(W, H), dark = light ? '#1b1630' : '#07060e', beatUp = (i) => Math.abs(Math.sin((beat + hash(i) * 0.12) * Math.PI)) ** 0.7;
  for (const [row, tone] of [[0, light ? '#4a3f70' : '#2e2752'], [1, dark]]) {
    const n = row ? 9 : 13, r = size * (row ? 0.034 : 0.025), path = (p) => { for (let i = 0; i <= n; i++) { const q = i * 3.3 + row * 40, x = W * ((i + 0.6 * hash(q)) / n), up = beatUp(q) * r * 0.75, y = H * (row ? 1.0 : 0.93) - r * (1 + 0.9 * hash(q + 1)) - up; p.moveTo(x + r, y); p.arc(x, y, r, 0, 7); p.moveTo(x - r * 2, H + 9); p.quadraticCurveTo(x - r * 1.9, y + r * 1.1, x, y + r * 0.8); p.quadraticCurveTo(x + r * 1.9, y + r * 1.1, x + r * 2, H + 9); p.closePath();
      if (hash(q + 2) < 0.62) { const m = hash(q + 3) < 0.5 ? 1 : -1, hx = x + m * r * (1.7 + 0.4 * Math.sin(beat * 1.57 + i)), hy = y - r * (2.0 + 1.1 * beatUp(q)); p.moveTo(x + m * r * 1.1, y + r * 1.8); p.lineTo(hx - r * 0.28, hy); p.lineTo(hx + r * 0.32, hy); p.lineTo(x + m * r * 1.9, y + r * 1.9); p.closePath(); p.moveTo(hx + r * 0.42, hy); p.arc(hx, hy, r * 0.42, 0, 7); for (const f of [-0.3, 0.3]) p.rect(hx + (f - 0.1) * r, hy - r * 1.0, r * 0.2, r * 0.8); } } };
    g.save(); g.fillStyle = tone; g.beginPath(); path(g); g.fill(); g.restore(); fill(g, path, arr.song.lights[row], { turn: -0.7, scale: size / 1100, alpha: 0.28, frame, seed: 9 });
  }
}
