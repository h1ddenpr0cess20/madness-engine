import { canvas, texture } from '../../textures/painters.js';
import { drawn, shared } from '../finish.js';

/** What the handle can be, by name. */
export const MICROPHONE_COLORS = Object.freeze({
  charcoal: '#34363a', black: '#0e0e10', 'Claude terracotta': '#c9603f', champagne: '#cbb68c', silver: '#b9bcc0', 'ruby red': '#8f1220', 'deep blue': '#1c3b74', white: '#eceae4',
});
/** One repeat of the weave, millimeters: four wires each way. */
export const WEAVE = 6.4;
/** Woven wire: each wire over one and under the next, the holes between them open. { map, bump } */
export function weave(GFX) {
  if (!drawn) return { map: null, bump: null };
  return shared(GFX, 'mic weave', () => {
    const S = 256, n = 4, cell = S / n, [c, ctx] = canvas(S), [b, btx] = canvas(S), color = ctx.createImageData(S, S), relief = btx.createImageData(S, S);
    const half = 0.31;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / cell, v = (y + 0.5) / cell, i = Math.floor(u), j = Math.floor(v), du = (u - i - 0.5) / half, dv = (v - j - 0.5) / half;
      // Height of the wire up the page here, and of the one across it.
      const up = Math.abs(du) < 1 ? Math.sqrt(1 - du * du) * 0.6 + ((i + j) % 2 ? -0.4 : 0.4) * Math.abs(Math.cos(Math.PI * (v - j - 0.5))) : -9;
      const over = Math.abs(dv) < 1 ? Math.sqrt(1 - dv * dv) * 0.6 - ((i + j) % 2 ? -0.4 : 0.4) * Math.abs(Math.cos(Math.PI * (u - i - 0.5))) : -9;
      const h = Math.max(up, over), o = (y * S + x) * 4, open = h < -5, shade = open ? 60 : 150 + 105 * Math.max(0, Math.min(1, (h + 0.4) / 1.4));
      for (let k = 0; k < 3; k++) { color.data[o + k] = shade; relief.data[o + k] = open ? 0 : 60 + 195 * Math.max(0, Math.min(1, (h + 0.4) / 1.4)); }
      color.data[o + 3] = open ? 0 : 255; relief.data[o + 3] = 255;
    }
    ctx.putImageData(color, 0, 0); btx.putImageData(relief, 0, 0);
    return { map: texture(GFX, c, { wrap: true }), bump: texture(GFX, b, { srgb: false, wrap: true }) };
  });
}
/** The name, printed round the handle under the collar. */
export function nameplate(GFX, ink) {
  if (!drawn) return null;
  return shared(GFX, `mic name ${ink}`, () => {
    const [c, ctx] = canvas(1024, 160);
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'italic 800 92px "Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.letterSpacing = '6px';
    ctx.fillText('CLAUDIOPHONE', 512, 66, 980);
    ctx.font = '600 36px "Helvetica Neue", Helvetica, Arial, sans-serif'; ctx.letterSpacing = '12px';
    ctx.fillText('C58 · DYNAMIC', 512, 132);
    return texture(GFX, c);
  });
}
