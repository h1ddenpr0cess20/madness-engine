import { belly, BODY_OUTLINE, forearm, JACK, JACK_MOUTH, TOP } from './layout.js';
import { edgeDistance, inside, smooth } from '../shape.js';
import { buildSlab, edgeRounds } from '../slab.js';

const EDGE = 12.7;
/** How round the edge is at each point of the outline: half an inch, less where a horn's tip turns tighter, and squarer where the neck is let in. */
const ROUND = edgeRounds(BODY_OUTLINE, EDGE, (x, y) => smooth(40, 29, Math.abs(x)) * smooth(196, 212, y));

/** The hole the jack's cup goes down, a little inside its flange. */
const JACK_HOLE = JACK_MOUTH.map(([x, y]) => {
  const c = Math.cos(JACK.angle), s = Math.sin(JACK.angle), u = 8.5 + (x - 8.5) * 1.05, v = y * 1.1;
  return [JACK.at[0] + u * c - v * s, JACK.at[1] + u * s + v * c];
});

/** The back's height at (x, y), or null outside the body: what lies against the player. */
export function backAt(x, y) {
  if (!inside(BODY_OUTLINE, x, y)) return null;
  const d = edgeDistance(BODY_OUTLINE, x, y);
  return -TOP + belly(x, y) + (d < EDGE ? EDGE - Math.sqrt(EDGE ** 2 - (EDGE - d) ** 2) : 0);
}

/** The body, and for each of its points how far in from the edge it is (mm): what a sunburst follows. */
export const buildBody = () => buildSlab(BODY_OUTLINE, { round: ROUND, front: (x, y) => TOP - forearm(x, y), back: (x, y) => -TOP + belly(x, y), hole: JACK_HOLE });
