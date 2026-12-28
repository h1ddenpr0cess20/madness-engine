/**
 * A tilt: the two of them at one another down one road, and past. `tilt(u)` is where they are `u` seconds from when the blades meet, worked out so that they do:
 * edge to edge, at `MEET`. The black one goes toward +z, the white one toward -z, each with the other on his right.
 */
import { add, between, clamp, HOLDS, LANE, SHOULDER, smooth, SWORD, unit } from './holds.js';

/** How fast each goes (m/s). */
export const PACE = 17;
const DIR = unit(HOLDS.hit.dir), EDGE = unit(HOLDS.hit.edge);
/** How far up the blade from the fist it is struck, and where in the world: there the edge of each is, half a blade ahead of its middle. */
export const STRUCK = (LANE + SHOULDER.black[0] + HOLDS.hit.from[0] + EDGE[0] * SWORD.half) / -DIR[0];
export const MEET = [0, SHOULDER.black[1] + HOLDS.hit.from[1] + DIR[1] * STRUCK, 0];
/** The hold each meets the other in: the same but for the difference in how they sit. */
const met = (n) => { const s = SHOULDER[n], h = HOLDS.hit; return { ...h, from: add(h.from, [SHOULDER.black[0] - s[0], SHOULDER.black[1] - s[1], 0]) }; };
/** How far ahead of its middle each machine is when it happens. */
const start = (n) => -(SHOULDER[n][2] + HOLDS.hit.from[2] + DIR[2] * STRUCK + EDGE[2] * SWORD.half);

/** How he turns to it: his chest and his head to the right, where the other is. */
export const TWIST = { spine: [0.10, -0.30, 0], chest: [0.12, -0.55, 0.05], neck: [0, 0, 0], head: [0, -0.30, 0] };
const twisted = (k) => Object.fromEntries(Object.entries(TWIST).map(([b, r]) => [b, r.map((v) => v * k)]));

/** One of them, `u` seconds from it. `wind`up is the hold he comes with; `slow` the time his clothes and hair keep. */
export function rider(name, u, { from = name === 'black' ? 'drag' : 'high', time = u, pace = PACE, lead = 0.36, lane = LANE } = {}) {
  const m = name === 'black' ? 1 : -1, a = clamp((u + lead) / lead), swing = a * a * (0.4 + 0.6 * a), off = 1 - Math.exp(-Math.max(0, u) / 0.05), back = smooth(0.35, 1.0, u);
  const hold = u <= 0 ? between(HOLDS[from], met(name), swing) : between(between(met(name), HOLDS.thrown, off), HOLDS.drag, back);
  const turn = smooth(-1.1, -0.1, u) * (1 - smooth(0.25, 1.1, u)), knock = Math.exp(-Math.max(0, u) / 0.16) * off;
  return { x: m * lane, z: m * (start(name) + pace * u), heading: m > 0 ? 0 : Math.PI, speed: pace, rolled: time * 3, lean: -0.06 * turn * smooth(0, 0.3, Math.abs(u)) + 0.09 * knock, hold, turns: twisted(turn), time: Math.floor(time * 15 + 1e-4) / 15 };
}
export const tilt = (u, more = {}) => ({ black: rider('black', u, more), white: rider('white', u, more) });
