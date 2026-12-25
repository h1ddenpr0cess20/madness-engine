/**
 * Senator Banhammer: a paint-program drawing of a shouting man in a suit, stood up in three dimensions (scripts/drawn-people/senator.py
 * builds him in Blender, his strokes in Grease Pencil), as the ink man is. His face, hair, collar, lapels and pin are that drawing's own
 * lines, traced; the rest of him goes with them. He is black on white. His mouth is open as he was drawn, and shuts only between words.
 *
 *     const man = createSenatorBanhammer(GFX);
 *     scene.add(man.group);
 *     man.pose({ clip: 'yell', time });                          // every frame
 *     man.pose({ clip: 'idle', time, turns: SENATOR_DRAWN });     // from in front, the drawing itself
 *
 * How he moves and what he can use is drawn.js's, how he is drawn drawn/pen.js's.
 */
import { createDrawnFigure } from './drawn.js';
import { pen } from './drawn/pen.js';
import * as data from './senator/data.js';

/** His colors (sRGB): all paper and ink, until one is changed. */
export const SENATOR_LOOK = Object.freeze({ paper: '#ffffff', ink: '#000000', hair: '#000000', jacket: '#ffffff', trousers: '#ffffff', shoe: '#000000' });

/** `turns` for `pose`: his head as it was turned to be drawn, the rest of him square on. */
export const SENATOR_DRAWN = Object.freeze({ head: Object.freeze([0, 0.25, 0]) });

/** What the arms are kept out of, and measured off (the face first: the head is measured off it). */
const SOLID = ['face', 'neck', 'jacket', 'trousers', 'arm left', 'arm right'];

/** His jaw comes up as he speaks, and drops again with each word; a shut eye is a line. */
function face(skeleton, { open, stern, lift, speaking, blink }) {
  skeleton.turn('jaw', speaking ? 0.34 * open - 0.22 : 0.10 * open, 0, 0);
  for (const [S, m] of [['L', 1], ['R', -1]]) {
    skeleton.scale(`eye${S}`, 1, 1 - 0.9 * blink, 1);
    skeleton.turn(`brow${S}`, 0, 0, m * (0.14 * stern - 0.12 * lift));
    skeleton.move(`brow${S}`, 0, 0.010 * lift - 0.003 * stern, 0);
  }
}

/** Senator Banhammer. `look` changes his colors (SENATOR_LOOK), `outline` scales the line round him (0 for none). See drawn.js for all he does. */
export function createSenatorBanhammer(GFX, { look = {}, outline = 1 } = {}) {
  return createDrawnFigure(GFX, { name: 'senator banhammer', data, palette: SENATOR_LOOK, look, outline, solid: SOLID, hat: ['scalp'], drawing: pen, face });
}
