/**
 * How a person carries a sign on a stick (props/strike-sign.js, or anything with a grip that has a `raised`), the same for every figure:
 * the fist before the shoulder, the stick upright in it, and what is on the end of it over his head and turned the way he faces. What the
 * clip does with that arm is put aside, so that he walks, talks and sits down under it; shouting or cheering, he pumps it up and down.
 * To strike with it he brings it down where the clip has his hands, the flat of it leading, and puts it up again after.
 *
 * `thing.raised` is `{ clear }`: how far above the fist the lowest of what must be kept clear of his head is, in meters.
 */
import { BOWS, STANCE_DATA, stanceTakesBoth } from './human/martial.js';
import { onHands } from './human/dance.js';
import { apply, boneAt, handFrame, norm, settle, turn } from './human/carry.js';

/** How far across the palm the stick lies, radians: the forearm goes up to it at a slant, and the wrist need not make up all of that. */
export const RAISED_SLANT = 0.42;
/** The turn of it about its own stick in a fight: its flat to the way the knuckles lead. */
const FLAT = Math.PI / 2;
/** The least there is between his head and what is over it (meters). */
const OVER = 0.045;

const ease = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const kneels = (state, style) => (state.clip === 'bow' && Boolean(BOWS[state.bow ?? style.bow]?.kneeling)) || (state.clip === 'stance' && Boolean(STANCE_DATA[state.stance ?? style.stance]?.kneeling));
/** How far up it is in `state`: down for a swing (and up again after it), and where the clip needs that arm for something else. */
function upIn(state, style) {
  if (!state) return 0;
  const t = state.t ?? 0, { clip } = state;
  if (clip === 'play' || clip === 'fly' || onHands(state, style) || kneels(state, style)) return 0;
  if (clip === 'stance' || clip === 'attack') {
    const own = { ...style, ...(state.attack ? { attack: state.attack } : {}), ...(state.stance ? { stance: state.stance } : {}) };
    if (stanceTakesBoth(state, own)) return 0;
    if (clip === 'stance') return 1;
  }
  if (clip === 'attack' || clip === 'cast') return 1 - ease(t / 0.2) + ease((t - 0.78) / 0.22);
  return clip === 'ko' ? 1 - ease(t / 0.25) : 1;
}

/** How far a sign is up in `state` (0 swung as the clip has it, 1 over his head), `mix` of the way on from `from` (a state, or how far up it was). */
export const raisedIn = (state, style = {}, from = null, mix = 1) => upIn(state, style) * mix + (mix < 1 ? (typeof from === 'number' ? from : upIn(from, style)) * (1 - mix) : 0);
export const isRaised = (h) => Boolean(h?.thing?.raised) && (h.how ?? 'grip') === 'grip';

/** What he does with it in `state`: how much higher he has it just now (meters), and how far it leans over to his left and ahead. */
function rhythm(state) {
  const T = (state?.time ?? 0) + (state?.seed ?? 0), clip = state?.clip;
  const beat = 0.5 - 0.5 * Math.cos(T * 8.4), pump = clip === 'yell' ? 0.085 * beat : clip === 'win' ? 0.11 * beat : 0;
  const loose = clip === 'walk' || clip === 'run' || clip === 'dance' ? 1 : 0.45;
  return [pump + 0.006 * Math.sin(T * 1.7), loose * 0.045 * Math.sin(T * 1.9 + 0.6), 0.05 + loose * 0.03 * Math.sin(T * 1.3)];
}
const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/**
 * Puts arm `S` of `skeleton` (worked out for the pose; `fingers` its hand's) where it holds the thing up, `up` of the way from where the clip
 * has it; `both`, the other hand too, `gap` meters below on the stick. `grip(S)` is the middle of what that fist holds and the way it runs,
 * { center, axis }, at rest; `crown` is the top of his head (hair, hat and all), at rest; `from` and `mix` the state he is coming from.
 */
export function raiseArm(skeleton, fingers, S, { clear, crown, grip, state, from = null, mix = 1, up = 1, both = false, gap = 0.13 }) {
  const pivot = (n) => skeleton.pivots[skeleton.index.get(`${n}L`)], J = { shoulder: pivot('arm'), elbow: pivot('fore'), wrist: pivot('hand') };
  const size = (J.shoulder[1] - J.wrist[1]) / 0.47, C = boneAt(skeleton, 'chest'), head = boneAt(skeleton, 'head');
  const [lift, over, ahead] = mix < 1 && from ? between(rhythm(from), rhythm(state), mix) : rhythm(state);
  const way = turn(boneAt(skeleton, 'hips'), [0, 0, 1]), front = norm([way[0], 0, way[2] + 0.15]), left = [front[2], 0, -front[0]];
  const world = (a, b, c) => [left[0] * a + front[0] * c, b, left[2] * a + front[2] * c];
  const stick = norm(world(over, 1, ahead));
  const put = (T, to, along) => {
    const m = T === 'L' ? 1 : -1, f = handFrame(J, fingers, m), rots = ['arm', 'fore', 'hand'].map((n) => skeleton.bone(`${n}${T}`).rot), was = rots.map((r) => r.slice());
    // (Always from the same way for the arm to lie, so that it is the same hold whatever he does.)
    rots[0].splice(0, 3, -0.55, 0, m * 0.3); rots[1].splice(0, 3, -1.7, 0, 0); rots[2].splice(0, 3, 0.2, 0, 0);
    const { center, axis } = grip(T), found = settle(skeleton, T, { point: center, to, dirs: [[axis, along, 0.09], [f.along, norm(world(-m * 0.45, 0.3, 1)), 0.012]] });
    rots.forEach((r, i) => { for (let a = 0; a < 3; a++) r[a] = was[i][a] + (found[i][a] - was[i][a]) * up; });
    skeleton.compute();
  };
  const m = S === 'L' ? 1 : -1, chest = apply(C, [0, J.shoulder[1], J.shoulder[2]]), top = apply(head, [0, crown, J.shoulder[2]])[1];
  // As low as leaves it clear of his head, if that is not down by his belt; no higher than he can hold it for a day.
  const high = Math.max(chest[1] - 0.27 * size, Math.min(chest[1] + 0.2 * size, top + OVER - clear)) + lift * size;
  const at = world(m * (both ? 0.05 : J.shoulder[0] / size + 0.035) * size, 0, (both ? 0.33 : 0.27) * size);
  const to = [chest[0] + at[0], high, chest[2] + at[2]];
  put(S, to, stick);
  if (!both) return;
  const { center, axis } = grip(S), H = boneAt(skeleton, `hand${S}`), here = apply(H, center), down = norm(turn(H, axis));
  put(S === 'L' ? 'R' : 'L', here.map((v, a) => v - down[a] * gap), down);
}

/**
 * How far a thing whose matrix is `M` (3×4 rows, as the hand has it) is turned about its own stick, as 3×4 rows to multiply `M` by: raised
 * (`up` 1), so that its front (+z) is to the way he faces; in a fight, its flat first.
 */
export function turnedFront(skeleton, M, up) {
  const way = turn(boneAt(skeleton, 'hips'), [0, 0, 1]), f = [way[0], 0, way[2] + 0.15];
  let front = Math.atan2(f[0] * M[0] + f[2] * M[8], f[0] * M[2] + f[2] * M[10]) - FLAT;
  front = Math.atan2(Math.sin(front), Math.cos(front));
  const a = FLAT + (up > 0 ? front * up : 0), c = Math.cos(a), s = Math.sin(a);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
}

/** The middle of what a fist holds and the way it runs, { center, axis }, out of the thing's place in that hand at rest (`rest`, 3×4 rows, its origin in the fist). */
export const gripIn = (rest) => ({ center: [rest[3], rest[7], rest[11]], axis: norm([rest[1], rest[5], rest[9]]) });
/** Points of a thing ([x, y, z, ...]), as they are when its flat leads: to keep it out of him in a fight. */
export const flatPoints = (points) => { const c = Math.cos(FLAT), s = Math.sin(FLAT); return points.map(([x, y, z, ...rest]) => [c * x - s * z, y, s * x + c * z, ...rest]); };

const tops = new WeakMap();
/** The highest of the points of `positions` (flat arrays of x, y, z): the top of his head, with all that is on it. `fixed` ones are never written to again. */
export function crownOf(positions, fixed = false) {
  let top = -Infinity;
  for (const P of positions) {
    let high = fixed ? tops.get(P) : undefined;
    if (high === undefined) {
      high = -Infinity;
      for (let i = 1; i < P.length; i += 3) if (P[i] > high) high = P[i];
      if (fixed) tops.set(P, high);
    }
    top = Math.max(top, high);
  }
  return top;
}
