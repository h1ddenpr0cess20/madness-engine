import { canvas, texture } from '../../textures/painters.js';
import { COLORS, drawn, shared } from '../finish.js';

/** Colors by name, and the finish each comes in: stains that show the wood, its own metallics, and every color of the Claudecaster's. */
export const BASS_COLORS = Object.freeze({
  ...Object.fromEntries(Object.entries({
    'brown mahogany': ['#96583a', 'transparent'], 'transparent teal': ['#1b9fc4', 'transparent'], 'transparent red': ['#a8221c', 'transparent'], 'transparent gray': ['#77777a', 'transparent'],
    'midnight ocean': ['#24528c', 'transparent'], 'iron pewter': ['#5b5f66', 'metallic'], 'pearl white': ['#e9e6dc', 'metallic'], 'cosmic blue': ['#223a78', 'metallic'],
  }).map(([name, [hex, finish]]) => [name, Object.freeze({ hex, finish })])),
  ...COLORS,
});
/** Where the headstock's lettering lies: from and to along it, and from the bass edge to the treble. */
export const DECAL = Object.freeze({ from: 41, to: 85, bass: -6.4, treble: 4.6 });
export function headDecal(GFX, ink) {
  if (!drawn) return null;
  return shared(GFX, `gear decal ${ink}`, () => {
    const [c, ctx] = canvas(1024, 256);
    ctx.fillStyle = ink; ctx.textBaseline = 'alphabetic';
    ctx.font = 'italic 800 150px "Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif';
    const long = ctx.measureText('Claudegear').width; ctx.save(); ctx.translate(14, 150); ctx.scale(960 / long, 1); ctx.fillText('Claudegear', 0, 0); ctx.restore();
    ctx.font = '600 46px "Helvetica Neue", Helvetica, Arial, sans-serif'; ctx.letterSpacing = '9px'; ctx.fillText('SOUND WORKS', 300, 222);
    return texture(GFX, c);
  });
}
/** Abalone: folds of green, pink and blue. */
export function abalone(GFX) {
  if (!drawn) return null;
  return shared(GFX, 'abalone', () => {
    const [c, ctx] = canvas(256);
    const img = ctx.createImageData(256, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const w = Math.sin(i * 0.071 + 2.2 * Math.sin(j * 0.033)) + Math.sin(j * 0.11 + 1.7 * Math.sin(i * 0.047 + 1)), a = w * 2.1;
      const o = (j * 256 + i) * 4;
      img.data[o] = 150 + 62 * Math.sin(a); img.data[o + 1] = 186 + 42 * Math.sin(a + 2.2); img.data[o + 2] = 178 + 52 * Math.sin(a + 4); img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return texture(GFX, c, { wrap: true });
  });
}
