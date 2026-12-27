/**
 * Paint Guy: a watercolor of a bald man with a big black beard and a white grin in it, stood up in three dimensions
 * (scripts/drawn-people/paint_guy.py builds him in Blender, his strokes in Grease Pencil). His skin is a blotchy wash, his eyes
 * and brows are two strokes of a loaded brush, his t-shirt is wet blue, and a pen line comes and goes round him.
 *
 *     const guy = createPaintGuy(GFX);
 *     scene.add(guy.group);
 *     guy.setPixelRatio(renderer.getPixelRatio()).pose({ clip: 'walk', time });   // every frame
 *     guy.hold(createKatana(GFX)).setStyle({ stance: 'kendo', attack: 'slash' });
 *
 * How he moves and what he can use is drawn.js's, his paint drawn/watercolor.js's.
 */
import { createDrawnFigure } from './drawn.js';
import { watercolor } from './drawn/watercolor.js';
import * as data from './paint/data.js';

/** His colors (sRGB), each as deep as its wash dries: it is a tint of itself where the wash is thin. */
export const PAINT_LOOK = Object.freeze({
  skin: '#d3a789', beard: '#2b2727', brush: '#4b423f', mouth: '#1d1415',
  shirt: '#44719a', trousers: '#66615f', shoe: '#4a3a33', sole: '#b9b3aa', ink: '#1a1617',
});

/** What the arms are kept out of, and measured off (the face first: the head is measured off it). */
const SOLID = ['face', 'neck', 'shirt', 'trousers', 'arm left', 'arm right'];

/** (Open Source Jesus's face is his, and does what it does.) The two strokes over his face are his brows (on the eye bones): they come down at the middle, and go up. He has no eyes to blink. */
export function face(skeleton, { open, stern, lift }) {
  skeleton.turn('jaw', 0.30 * open, 0, 0);
  for (const [S, m] of [['L', 1], ['R', -1]]) {
    skeleton.turn(`eye${S}`, 0, 0, m * (0.24 * stern - 0.10 * lift));
    skeleton.move(`eye${S}`, 0, 0.011 * lift - 0.006 * stern, 0);
  }
}

/** Paint Guy. `look` changes his colors (PAINT_LOOK), `outline` scales the line round him (0 for none). See drawn.js for all he does. */
export function createPaintGuy(GFX, { look = {}, outline = 1 } = {}) {
  return createDrawnFigure(GFX, { name: 'paint guy', data, palette: PAINT_LOOK, look, outline, solid: SOLID, art: 'watercolor', drawing: (gfx, colors) => watercolor(gfx, colors, data.PAINT, PAINT_LOOK), face });
}
