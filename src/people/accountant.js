/**
 * The Accountant: a pen drawing of a man in a cap and round wire glasses, stood up in three dimensions
 * (scripts/drawn-people/accountant.py builds him in Blender, his strokes in Grease Pencil), as the ink man is. He is one even line on
 * white: blank lenses, stubble in ticks, a plain sweatshirt, pressed trousers and black shoes.
 *
 *     const man = createAccountant(GFX);
 *     scene.add(man.group);
 *     man.pose({ clip: 'walk', time });                          // every frame
 *     man.hold(createBook(GFX, { size: 0.45 }));                  // open, in both hands: { clip: 'read' }
 *
 * How he moves and what he can use is drawn.js's, how he is drawn drawn/pen.js's.
 */
import * as data from './accountant/data.js';
import { createDrawnFigure } from './drawn.js';
import { pen } from './drawn/pen.js';

/** His colors (sRGB): all paper and ink, until one is changed. */
export const ACCOUNTANT_LOOK = Object.freeze({ paper: '#ffffff', ink: '#000000', cap: '#ffffff', hair: '#000000', frame: '#000000', shirt: '#ffffff', trousers: '#ffffff', shoe: '#000000' });

/** What the arms are kept out of, and measured off (the face first: the head is measured off it). */
const SOLID = ['face', 'neck', 'shirt', 'trousers', 'arm left', 'arm right'];

/** His eyes are not drawn, so his brows do it all; they dip a little as he would blink. */
function face(skeleton, { open, blink, stern, lift }) {
  skeleton.turn('jaw', 0.20 * open, 0, 0);
  for (const [S, m] of [['L', 1], ['R', -1]]) {
    skeleton.turn(`brow${S}`, 0, 0, m * (0.20 * stern - 0.08 * lift));
    skeleton.move(`brow${S}`, 0, 0.009 * lift - 0.007 * stern - 0.002 * blink, 0);
  }
}

/** The Accountant. `look` changes his colors (ACCOUNTANT_LOOK), `outline` scales the line round him (0 for none). See drawn.js for all he does. */
export function createAccountant(GFX, { look = {}, outline = 1 } = {}) {
  return createDrawnFigure(GFX, { name: 'accountant', data, palette: ACCOUNTANT_LOOK, look, outline, solid: SOLID, hat: ['cap', 'bill'], drawing: pen, face });
}
