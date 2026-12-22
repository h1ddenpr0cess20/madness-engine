import { edgeDistance, inside, smooth } from '../shape.js';
import { buildSlab, edgeRounds } from '../slab.js';
import { BODY_OUTLINE, carve, scoop, TOP } from './layout.js';

const EDGE = 9;
const ROUND = edgeRounds(BODY_OUTLINE, EDGE, (x, y) => smooth(48, 36, Math.abs(x)) * smooth(222, 240, y));
/** The front's height at (x, y). */
export const frontAt = (x, y) => TOP - carve(x, y);
/** The back's height at (x, y), or null outside the body: what lies against the player. */
export function backAt(x, y) {
  if (!inside(BODY_OUTLINE, x, y)) return null;
  const d = edgeDistance(BODY_OUTLINE, x, y);
  return -TOP + scoop(x, y) + (d < EDGE ? EDGE - Math.sqrt(EDGE ** 2 - (EDGE - d) ** 2) : 0);
}
/** The body, and for each of its points how far in from the edge it is (mm). */
export const buildBody = () => buildSlab(BODY_OUTLINE, { round: ROUND, front: frontAt, back: (x, y) => -TOP + scoop(x, y), gap: [7, 9] });
