import { canvas, texture } from '../../textures/painters.js';
import { drawn, shared } from '../finish.js';
import { HEADSTOCK_FACE, SCALE } from './layout.js';

/** What scratchplates are cut from: the color of the face (or how it is painted), and of the ply that shows in the bevel. */
export const PICKGUARDS = Object.freeze({
  white: { face: '#f1efe8', ply: '#17171a' }, 'mint green': { face: '#dbe6d0', ply: '#1b1c1b' }, parchment: { face: '#e6dcc3', ply: '#1c1a18' }, black: { face: '#0f0f11', ply: '#dcdad4' },
  'brown tortoise': { face: 'tortoise', ply: '#ece6d6' }, 'white pearl': { face: 'pearl', ply: '#19191b' }, 'gold anodized': { face: '#d3a552', ply: '#d3a552', metal: true },
});

/** Where the headstock's decal lies: up from the nut, and across to the treble side (millimeters). */
export const DECAL = Object.freeze({ from: SCALE + 34, to: SCALE + 148, bass: -8, treble: 52, z: HEADSTOCK_FACE + 0.06 });
/** The name, in script along the treble side and read with the tuners at the top. `ink` is the color it is printed in. */
export function headDecal(GFX, ink) {
  if (!drawn) return null;
  return shared(GFX, `decal ${ink}`, () => {
    const k = 16, w = DECAL.to - DECAL.from, h = DECAL.treble - DECAL.bass, [c, ctx] = canvas(w * k, h * k);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = ink;
    ctx.save();
    // (Set up the edge's own slant, in from it, clear of the strings.)
    ctx.translate(18.5, 49);
    ctx.rotate(-0.2);
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'italic 700 13.2px "Snell Roundhand", "Brush Script MT", "URW Chancery L", "Palatino Linotype", Palatino, Georgia, serif';
    ctx.strokeStyle = ink; ctx.lineWidth = 0.22;
    const name = 'Claudecaster', long = ctx.measureText(name).width;
    ctx.scale(72 / long, 1);
    ctx.fillText(name, 0, 0);
    ctx.strokeText(name, 0, 0);
    ctx.scale(long / 72, 1);
    ctx.font = '600 2.7px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.letterSpacing = '0.42px';
    ctx.fillText('SYNCHRONIZED TREMOLO', 10, 3.9);
    ctx.restore();
    return texture(GFX, c);
  });
}

/** The numbers round a knob's skirt, one to ten, and the word on top. */
export function knobNumbers(GFX, ink) {
  if (!drawn) return null;
  return shared(GFX, `numbers ${ink}`, () => {
    const [c, ctx] = canvas(2048, 176);
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 118px "Helvetica Neue", Helvetica, Arial, sans-serif';
    for (let n = 1; n <= 10; n++) ctx.fillText(String(n), ((n - 0.5) / 11 + 0.045) * 2048, 92);
    return texture(GFX, c);
  });
}
export function knobLabel(GFX, word, ink) {
  if (!drawn) return null;
  return shared(GFX, `${word} ${ink}`, () => {
    const [c, ctx] = canvas(256);
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 46px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText(word, 128, 132);
    return texture(GFX, c);
  });
}
