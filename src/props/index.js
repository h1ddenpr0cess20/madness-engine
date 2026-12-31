import chair from './chair.js';
import podium from './podium.js';
import { CAFE } from './cafe.js';
import { GROCERIES } from './groceries.js';

/**
 * Every sculpted prop in the library, by name: the default version of each. (The rolling games' own, their pickups and treasure, and Blubber's pumpkins, sweets, graveyard and winter, are in `madness-classics/props`.)
 */
export const PROPS = {
  chair, podium,
  // Bodega's: the corner store's stock, and the carton it comes in.
  ...GROCERIES,
  // Venture Cafe's: the dining chair, the pedestal table, the counter stool and the booth.
  ...CAFE,
};
export { DICE, DICE_TYPES, createDieProp, createD4, createD6, createD6Pips, createD8, createD10, createDPercentile, createD12, createD20 } from '../dice.js';
export { BOWLING_BALL_DESIGNS, BOWLING_BALL_RADIUS, createBowlingBall } from './bowling-ball.js';
export { BASEBALL_DIMENSIONS, BASEBALL_PALETTES, BASEBALL_SEAM_LENGTH, BASEBALL_SEAM_STYLES, BASEBALL_STITCH_PATTERNS, createBaseball } from './baseball.js';
export { FOOTBALL_DIMENSIONS, FOOTBALL_PALETTES, FOOTBALL_PROFILE_LENGTH, FOOTBALL_STRIPES, createFootball } from './football.js';
export { GOALIE_STICK_DIMENSIONS, HOCKEY_STICK_CURVES, HOCKEY_STICK_DIMENSIONS, HOCKEY_STICK_LENGTHS, HOCKEY_STICK_PALETTES, HOCKEY_STICK_SHOOTS, HOCKEY_STICK_TAPES, PUCK_DIMENSIONS, PUCK_PALETTES, createGoalieStick, createHockeyStick, createPuck } from './hockey.js';
export { BOUNCY_BALL_DESIGNS, BOUNCY_BALL_RADIUS, createBouncyBall } from './bouncy-ball.js';
export { PODIUM_ACCENT, PODIUM_SIZE, PODIUM_TILT, PODIUM_TOP, podiumOf } from './podium.js';
export { BOWLING_PIN_DESIGNS, BOWLING_PIN_HEIGHT, BOWLING_PIN_RADIUS, createBowlingPin } from './bowling-pin.js';
export { createRam } from './ram.js';
export { createBitcoinCoin } from './bitcoin-coin.js';
export { createPoliticalCoin } from './political-coin.js';
export { SNOW_SHOVEL_DIMENSIONS, SNOW_SHOVEL_SPEC, createSnowShovel } from './snow-shovel.js';
export { SIGN_BOARDS, SIGN_BORDERS, SIGN_EMBLEMS, SIGN_HANDLES, SIGN_HANDLE_LENGTHS, SIGN_LAYOUTS, SIGN_LETTERINGS, SIGN_SHAPES, STRIKE_SIGNS, STRIKE_SIGN_DIMENSIONS, STRIKE_SIGN_NAMES, createStrikeSign } from './strike-sign.js';
export { PUTTER_DIMENSIONS, PUTTER_HEADS, PUTTER_HEAD_NAMES, PUTTER_LENGTHS, PUTTER_LIES, PUTTER_SIGHTS, PUTTER_SPEC, createPutter } from './putter.js';
export { CROWNS, createCrown, createThrone, createBrazier, createCourtArcade } from './regalia.js';
