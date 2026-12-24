/**
 * How a person wears a shield (weapons/shield.js, or anything whose `strap` has `loops`), the same for every figure: the forearm through
 * its straps and the fist closed on the one at the end, its face to the back of the hand and its top up. It is carried at his side, the
 * forearm ahead, and brought up across him in a fight. What the clip does with that arm is put aside, so that it is never swung through him.
 */
import { apply, boneAt, handFrame, norm, reach, turn } from './human/carry.js';
import { pointsOf, ROOM } from './human/keep.js';

/** How thick a shield's strap is in the fist (meters). */
export const STRAP = 0.010;

export const hasStraps = (thing) => Boolean(thing?.strap?.loops);

/** Where a shield is in the frame of the fist of hand `S` (3×4 rows: +y out by the thumb, +x the way the fingers point, the origin in the fist's middle). */
export function strapPlace(thing, S) {
  // (On his left it is the other way round, so that its top is up there too.)
  const m = S === 'R' ? 1 : -1, [x, y, z] = thing.strap.loops[S === 'R' ? 0 : 1];
  return [m, 0, 0, -m * x, 0, 1, 0, -y, 0, 0, m, -m * z];
}

/** Points spread over a shield, but for its straps, to keep out of him (human/keep.js). */
export const shieldPoints = (GFX, object) => pointsOf(GFX, object, { most: 90, skip: (p) => Math.abs(p[1]) < 0.10 && p[2] < 0.07 }).map((p) => [...p, ROOM]);

const fights = (state) => state?.clip === 'stance' || state?.clip === 'attack';
/** How far up a shield is in `state` (0 at his side, 1 before him), `mix` of the way on from `from`. */
export const shieldUp = (state, from = null, mix = 1) => (fights(state) ? mix : 0) + (mix < 1 && fights(from) ? 1 - mix : 0);

/** Puts arm `S` of `skeleton` (worked out for the pose; `fingers` its hand's) where it holds a shield, `up` of the way from his side to before him. */
export function guardArm(skeleton, fingers, S, up = 1) {
  // (His shoulder with it: shrugged by the clip, it would put his elbow through the shield.)
  const shrug = skeleton.bone(`clavicle${S}`);
  for (const part of [shrug.rot, shrug.move]) part.fill(0);
  skeleton.compute();
  const pivot = (n) => skeleton.pivots[skeleton.index.get(`${n}L`)], J = { shoulder: pivot('arm'), elbow: pivot('fore'), wrist: pivot('hand') };
  const m = S === 'L' ? 1 : -1, f = handFrame(J, fingers, m), C = boneAt(skeleton, 'chest'), ahead = (d) => norm(turn(C, d));
  const size = (J.shoulder[1] - J.wrist[1]) / 0.47, rots = ['arm', 'fore', 'hand'].map((n) => skeleton.bone(`${n}${S}`).rot);
  const lie = (point, palm, along) => {
    // (Always from the same way for the arm to lie, so that it is the same guard whatever he does.)
    rots[0].splice(0, 3, -0.5, 0, m * 0.35); rots[1].splice(0, 3, -1.5, 0, 0); rots[2].splice(0, 3, 0, 0, 0);
    return reach(skeleton, S, { point: f.center, to: apply(C, point), dirs: [[f.palm, ahead(palm), 0.03], [f.along, ahead(along), 0.03]] });
  };
  const low = up < 1 ? lie([m * (J.shoulder[0] + 0.07 * size), J.elbow[1] + 0.03 * size, J.shoulder[2] + 0.23 * size], [-m, 0, 0], [0, 0.05, 1]) : null;
  const high = up > 0 ? lie([m * 0.03 * size, J.shoulder[1] - 0.24 * size, J.shoulder[2] + 0.34 * size], [0, 0, -1], [-m, 0.12, 0.25]) : null;
  rots.forEach((r, i) => { for (let a = 0; a < 3; a++) r[a] = !low ? high[i][a] : !high ? low[i][a] : low[i][a] + (high[i][a] - low[i][a]) * up; });
  skeleton.compute();
}

/** Holds what is in hand `S` upright beside him, his forearm ahead: where a long thing goes that would be through him any other way. */
export const holdAside = (skeleton, fingers, S) => guardArm(skeleton, fingers, S, 0);
