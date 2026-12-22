import { lerp } from '../shape.js';

/**
 * The Claudiophone's measurements, in millimeters: a stage vocal microphone after the Shure SM58 (162 long, 51 across its ball, 23 at
 * its connector), a wireless handle of the usual length, and stands of the usual sizes. The microphone is laid out standing on its
 * tail at the origin, its ball up the y axis; the stands on the floor at y = 0, whoever sings on their −z side, facing +z.
 */
export const LENGTH = 162;
/** How much longer the wireless one's handle is: its battery and its transmitter are in it. */
export const WIRELESS = 82;
export const BALL_RADIUS = 25.6;
/** The middle of the ball, down from the top. */
export const BALL_DROP = 25;
/** The handle's radius by the height up a wired one, to the collar. */
const HANDLE = [[0, 11.6], [30, 12.6], [70, 15.6], [96, 18.2], [108, 19.4]];
export function handleRadius(y, wireless = false) {
  if (wireless) return y < 92 ? lerp(15.4, 16.6, y / 92) : lerp(16.6, 19.4, Math.min(1, (y - 92) / (108 + WIRELESS - 92)) ** 1.3);
  for (let i = 1; i < HANDLE.length; i++) if (y <= HANDLE[i][0]) { const [a, b] = [HANDLE[i - 1], HANDLE[i]]; return lerp(a[1], b[1], (y - a[0]) / (b[0] - a[0])); }
  return 19.4;
}

/** Where a clip holds it, up from the tail, and where a hand does. */
export const CLIP_AT = 52;
export const GRIP_AT = Object.freeze({ wired: 74, wireless: 106 });
/** How far back it leans on a stand, up toward the mouth, radians from level. */
export const TILT = 0.7;

/** The stands: how high the ball can be, and where the middle of the ball is over their base. */
export const STANDS = Object.freeze({
  straight: Object.freeze({ low: 950, high: 1750, about: 'a round cast base and one tube' }),
  boom: Object.freeze({ low: 900, high: 1850, about: 'a folding tripod and an arm that reaches over' }),
});
export const BASE_RADIUS = 127;
/** The boom's reach forward from its upright to the clip, and how it slopes, radians. */
export const BOOM = Object.freeze({ reach: 470, slope: 0.42, tail: 230 });
/** The swivel the clip turns on, from the middle of the ball (y, z): along the leaning microphone and under it. */
export function swivel(length) {
  const along = length - BALL_DROP - CLIP_AT, c = Math.cos(TILT), s = Math.sin(TILT), under = 27;
  return [-along * s - under * c, along * c - under * s];
}
