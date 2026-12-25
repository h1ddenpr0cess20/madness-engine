/**
 * Senator Burnout: a drawing of a tired man in glasses, a scarf and a heavy coat, stood up in three dimensions (scripts/drawn-people/burnout.py
 * builds him in Blender, his strokes in Grease Pencil), as the ink man is. His face, hair, glasses, scarf and coat are that drawing's own
 * lines, traced; the rest of him goes with them. It was colored in; he is black on white.
 *
 *     const man = createSenatorBurnout(GFX);
 *     scene.add(man.group);
 *     man.pose({ clip: 'walk', time });                          // every frame
 *     man.pose({ clip: 'idle', time, turns: BURNOUT_DRAWN });     // from in front, as he was drawn
 *
 * How he moves and what he can use is drawn.js's, how he is drawn drawn/pen.js's.
 */
import * as data from './burnout/data.js';
import { createDrawnFigure } from './drawn.js';
import { pen } from './drawn/pen.js';

/** His colors (sRGB): all paper and ink, until one is changed. */
export const BURNOUT_LOOK = Object.freeze({ paper: '#ffffff', ink: '#000000', hair: '#ffffff', coat: '#ffffff', scarf: '#ffffff', trousers: '#ffffff', shoe: '#000000' });

/** `turns` for `pose`: all of him as he was turned to be drawn, his head further than the rest. */
export const BURNOUT_DRAWN = Object.freeze({ root: Object.freeze([0, 0.22, 0]), head: Object.freeze([0, 0.23, 0]) });

/** What the arms are kept out of, and measured off (the face first: the head is measured off it). */
const SOLID = ['face', 'coat', 'trousers', 'arm left', 'arm right'];

/** His mouth is shut until he speaks, and never opens far; a shut eye is a line. */
function face(skeleton, { open, stern, lift, blink }) {
  skeleton.turn('jaw', 0.24 * open, 0, 0);
  for (const [S, m] of [['L', 1], ['R', -1]]) {
    skeleton.scale(`eye${S}`, 1, 1 - 0.9 * blink, 1);
    skeleton.turn(`brow${S}`, 0, 0, m * (0.14 * stern - 0.10 * lift));
    skeleton.move(`brow${S}`, 0, 0.008 * lift - 0.003 * stern, 0);
  }
}

/** Senator Burnout. `look` changes his colors (BURNOUT_LOOK), `outline` scales the line round him (0 for none). See drawn.js for all he does. */
export function createSenatorBurnout(GFX, { look = {}, outline = 1 } = {}) {
  return createDrawnFigure(GFX, { name: 'senator burnout', data, palette: BURNOUT_LOOK, look, outline, solid: SOLID, hat: ['hair'], drawing: pen, face });
}
