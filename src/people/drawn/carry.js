/**
 * What a drawn person carries that has no grip to close a fist on, as the human carries it: a ball on the upturned palm, a
 * bowling ball, a coin between thumb and forefinger (flipped in the `flip` clip), a book open in both hands or shut under one.
 * It works from the figure's own joints and fingers.
 *
 *     const carrying = createCarrying(GFX, { skeleton, fingers, group });
 *     carrying.take(coin, 'R', 'pinch');
 *     carrying.reach(state);     // once the clip has posed him: his arms, to where they carry it
 *     carrying.place(state);     // once his fingers are bent: it, to where they have it
 */
import { apply, bookPlace, boneAt, cross, dot, handFrame, norm, reach, sub, turn } from '../human/carry.js';
import { hasStraps } from '../shield.js';
import { mirror } from '../human/skeleton.js';
import { curlFingers } from '../shonen/hands.js';
import { Skeleton } from '../../models/rig.js';

/** How a thing can be held: closed in the fist by its grip, on the forearm by its `strap` (a shield), or carried. `tome` is a book shut. */
export const HOLDS = Object.freeze(['grip', 'strap', 'palm', 'pinch', 'book', 'tome', 'bowl']);

/** What each way of carrying makes of the hand (as shonen/hands.js has them); `pinch` is worked out on the figure's own fingers. */
const SHAPES = {
  palm: { fingers: [0.24, 0.30, 0.18], thumb: [0.05, 0.12, 0.08] },
  bowl: { fingers: [0.18, 0.26, 0.16], thumb: [0.02, 0.08, 0.06] },
  book: { fingers: [0.06, 0.08, 0.05], thumb: [0.05, 0.10, 0.08] },
  tome: { fingers: [0.20, 0.22, 0.12], thumb: [0.10, 0.14, 0.10] },
};
/** The flight of a flipped coin over the clip: when it leaves the hand and is back in it, how high (meters) and how many turns. */
const FLIP = Object.freeze({ from: 0.2, to: 0.68, height: 0.45, turns: 6 });
const SIDES = [['L', 1], ['R', -1]];

/** How `thing` would be held, if nothing is said. */
export const holdOf = (thing) => thing.holdAs ?? (typeof thing.turnTo === 'function' ? 'book' : thing.gripBounds ? 'grip' : hasStraps(thing) ? 'strap' : 'palm');

/** The box round what `object` draws, in its own frame at the size it is: { middle, size }. */
function boxOf(GFX, object) {
  object.updateMatrixWorld(true);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], v = new GFX.Vector3(), to = new GFX.Matrix4();
  const inv = new GFX.Matrix4().copy(object.matrixWorld).invert(), own = new GFX.Matrix4().makeScale(object.scale.x, object.scale.y, object.scale.z);
  object.traverseVisible((o) => {
    const p = o.geometry?.attributes?.position;
    // (Not a glow round it, nor the part of it not drawn yet.)
    if (!p || o.isSprite) return;
    to.multiplyMatrices(inv, o.matrixWorld).premultiply(own);
    const index = o.geometry.index?.array ?? null, { start = 0, count = Infinity } = o.geometry.drawRange ?? {};
    for (let k = start, end = Math.min(index ? index.length : p.count, start + count); k < end; k++) {
      const i = index ? index[k] : k, q = v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(to).toArray();
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q[a]); hi[a] = Math.max(hi[a], q[a]); }
    }
  });
  if (!Number.isFinite(lo[0])) return { middle: [0, 0, 0], size: [0.1, 0.1, 0.1] };
  return { middle: lo.map((l, a) => (l + hi[a]) / 2), size: hi.map((h, a) => h - lo[a]) };
}

export function createCarrying(GFX, { skeleton, fingers, group, bowlOffset = -0.004 }) {
  const pivot = (n) => skeleton.pivots[skeleton.index.get(n)];
  const J = { shoulder: pivot('armL'), elbow: pivot('foreL'), wrist: pivot('handL') };
  const eyes = [0, (pivot('eyeL')[1] + pivot('eyeR')[1]) / 2, pivot('eyeL')[2]];
  const frames = { L: handFrame(J, fingers, 1), R: handFrame(J, fingers, -1) };
  const held = { L: null, R: null };
  let page = null, pinching = null;

  /** Thumb and forefinger brought together, on this hand: what each has to bend for their tips to meet. */
  function pinch() {
    if (pinching) return pinching;
    const k = new Skeleton(skeleton.names.map((n, i) => [n, skeleton.parents[i] < 0 ? null : skeleton.names[skeleton.parents[i]], skeleton.pivots[i]]));
    const shape = ([a, b, x, y, z, c]) => ({ fingers: [0.75, 0.85, 0.5], each: { index: [a, b, b * 0.55] }, thumb: [0, c, c * 0.8], thumbTurn: [x, y, z] });
    const f = frames.L, wide = 0.010;
    const cost = (v) => {
      k.reset();
      curlFingers(k, fingers, shape(v), 'L');
      k.compute();
      const a = k.point('index3L', f.indexTip), b = k.point('thumb3L', f.thumbTip), gap = sub(b, a);
      // (Pad to pad, no closer than what is between them; the thumb turned no further than it must be.)
      return (Math.hypot(...gap) - wide) ** 2 + 4e-6 * (v[2] ** 2 + v[3] ** 2 + v[4] ** 2 + v[5] ** 2) + 2e-6 * ((v[0] - 0.6) ** 2 + (v[1] - 0.8) ** 2);
    };
    let v = [0.6, 0.8, -0.3, -0.2, 0, 0.3], best = cost(v);
    const top = [1.3, 1.4, 0.9, 0.9, 0.9, 1.2], low = [0, 0, -0.9, -0.9, -0.9, -0.1];
    for (let step = 0.2; step > 0.01;) {
      let moved = false;
      for (let i = 0; i < v.length; i++) for (const d of [step, -step]) {
        const next = v.slice();
        next[i] = Math.min(top[i], Math.max(low[i], next[i] + d));
        const c = cost(next);
        if (c < best - 1e-12) { best = c; v = next; moved = true; break; }
      }
      if (!moved) step /= 2;
    }
    return (pinching = shape(v));
  }

  const book = () => (held.R?.how === 'book' ? held.R : null);
  /** Which hand has a coin in the air, or ready to go up, in `state`. */
  const flipping = (state) => (state?.clip === 'flip' ? ['R', 'L'].find((S) => held[S]?.how === 'pinch') ?? null : null);
  function flight(t) {
    const s = (t - FLIP.from) / (FLIP.to - FLIP.from);
    return s > 0 && s < 1 ? { up: FLIP.height * 4 * s * (1 - s), turn: s * FLIP.turns * Math.PI * 2 } : null;
  }

  function aimOf(h, S, m, state, C) {
    const f = frames[S], ahead = (d) => norm(turn(C, d)), fingertips = f.center.map((v, a) => v + f.along[a] * 0.075);
    if (h.how === 'tome') {
      const H = boneAt(skeleton, `hand${S}`), side = norm(turn(boneAt(skeleton, 'hips'), [m, 0, 0]));
      return { point: f.center, to: apply(H, f.center).map((v, a) => v + side[a] * (h.size[1] + 0.035)), dirs: [[f.palm, side.map((v) => -v), 0.02], [f.along, norm(turn(H, f.along)), 0.01]] };
    }
    if (h.how === 'book') {
      const { middle, across, face, up } = page, { width = 0.3, height = 0.42 } = h.thing.dimensions ?? {}, w = width * h.scale.x * 0.92;
      return { point: f.center, to: [0, 1, 2].map((a) => middle[a] + across[a] * m * w - up[a] * height * h.scale.x * 0.18 - face[a] * 0.03), dirs: [[f.palm, face, 0.012], [f.along, across.map((v) => -m * v), 0.008]] };
    }
    if (h.how === 'palm' || h.how === 'bowl') {
      const big = h.how === 'bowl';
      return { point: f.center, to: apply(C, [m * J.shoulder[0] * (big ? 0.95 : 0.85), J.elbow[1] + (big ? -0.02 : 0.03), J.elbow[2] + (big ? 0.28 : 0.31)]), dirs: [[f.palm, [0, 1, 0], 0.02], [f.along, ahead([0, 0, 1]), 0.008]] };
    }
    const high = [m * 0.15, J.shoulder[1] - 0.06, J.shoulder[2] + 0.31];
    if (flipping(state) !== S) return { point: fingertips, to: apply(C, high), dirs: [[f.along, ahead([0, 0.85, 0.35]), 0.01], [f.palm, ahead([-m, 0, -0.2]), 0.008]] };
    // Out at the waist, a flick up as it lets go, a reach to take it back, and then up to see how it fell.
    const t = state.t ?? 0, flick = Math.exp(-(((t - FLIP.from) / 0.05) ** 2)), take = Math.exp(-(((t - FLIP.to) / 0.06) ** 2)), show = Math.min(1, Math.max(0, (t - FLIP.to - 0.05) / 0.2));
    const low = [m * 0.14, J.elbow[1] + 0.08 + 0.04 * flick + 0.05 * take, J.elbow[2] + 0.31];
    return { point: fingertips, to: apply(C, low.map((v, a) => v + (high[a] - v) * show)), dirs: [[f.palm, [0, 1, 0], 0.02 * (1 - show)], [f.along, ahead([0, 0.2 + 0.65 * show, 1]), 0.01]] };
  }

  /** The joints and tips of hand `S`, where they are. */
  const knuckles = (S, m) => Object.entries(fingers).flatMap(([name, { joints }]) => joints.map((p, j) => skeleton.point(`${name}${Math.min(3, j + 1)}${S}`, mirror(p, m))));

  /** A shut book in hand `S`, by its top edge, the board against the fingers, its spine forward: 3×4 rows, from its middle. */
  function tomeAt(S, m, h) {
    const H = boneAt(skeleton, `hand${S}`), y = norm(turn(H, frames[S].palm)), z = norm(turn(H, frames[S].along)), x = norm(cross(y, z)), knuckle = skeleton.point(`middle1${S}`, mirror(fingers.middle.joints[0], m));
    const near = Math.max(...knuckles(S, m).filter((_, i) => i > 3).map((p) => dot(sub(p, knuckle), y))) + 0.007;
    return [0, 1, 2].flatMap((a) => [x[a], y[a], z[a], knuckle[a] + z[a] * (h.size[2] / 2 - 0.02) + y[a] * (near + h.size[1] / 2)]);
  }

  return {
    get any() { return Boolean(held.L || held.R); },
    /** Whether hand `S` has something carried in it (an open book is in both). */
    has: (S) => Boolean(held[S] || book()),
    get objects() { return [held.L, held.R].filter(Boolean).map((h) => h.object); },
    /** Takes `thing` in hand `S`, `how` (HOLDS, but for `grip`). */
    take(thing, S, how) {
      const object = thing.group ?? thing;
      // (A globe or a coin that turns by itself does not in his hand; a book is shut, or open at its middle.)
      if (typeof thing.spinRate === 'number') thing.spinRate = 0;
      if (how === 'tome') thing.pose?.({ open: 0, turn: 0 });
      const { middle, size } = boxOf(GFX, object);
      if (how === 'book') thing.pose?.({ open: 1, turn: Math.floor((thing.dimensions?.leaves ?? 2) / 2) });
      object.matrixAutoUpdate = false;
      group.add(object);
      held[S] = { thing, object, how, middle, size, radius: Math.max(...size) / 2, scale: object.scale.clone(), solved: {} };
    },
    /** Puts down what hand `S` carries. */
    drop(S) {
      if (!held[S]) return;
      group.remove(held[S].object);
      held[S].object.matrixAutoUpdate = true;
      held[S] = null;
    },
    thing: (S) => (book() ?? held[S])?.thing ?? null,
    /** A shut book in hand `S`, to be kept out of him (human/keep.js `clear`): points over it below his fingers, and where it is. Null for anything else. */
    solid(S) {
      const h = held[S], m = S === 'L' ? 1 : -1, n = [0, 1, 2, 3, 4];
      if (h?.how !== 'tome') return null;
      h.points ??= n.flatMap((i) => n.flatMap((k) => [-0.5, 0.5].map((y) => [(i / 4 - 0.5) * h.size[0], y * h.size[1], (0.2 + 0.8 * k / 4 - 0.5) * h.size[2], 0.01])));
      return { points: h.points, matrix: () => tomeAt(S, m, h) };
    },
    /** The shape hand `S` takes, or null if it carries nothing. */
    shape(S) {
      const h = book() ?? held[S];
      return !h ? null : h.how === 'pinch' ? pinch() : SHAPES[h.how];
    },
    reach(state) {
      if (!held.L && !held.R) return;
      const C = boneAt(skeleton, 'chest'), both = book();
      page = both ? bookPlace(C, eyes, apply(boneAt(skeleton, 'head'), eyes), state.clip === 'read' ? { ahead: 0.29, below: 0.34 } : { ahead: 0.31, below: 0.3 }) : null;
      for (const [S, m] of SIDES) {
        const h = both ?? held[S];
        if (!h) continue;
        const was = h.solved[S];
        h.solved[S] = { clip: state.clip, rots: reach(skeleton, S, aimOf(h, S, m, state, C), was?.clip === state.clip ? was.rots : null) };
      }
      skeleton.compute();
    },
    place(state) {
      for (const [S, m] of SIDES) {
        const h = held[S];
        if (!h) continue;
        const M = h.object.matrix, V = (a) => new GFX.Vector3(...a), f = frames[S], H = boneAt(skeleton, `hand${S}`), scale = new GFX.Matrix4().makeScale(h.scale.x, h.scale.y, h.scale.z);
        const palm = norm(turn(H, f.palm)), along = norm(turn(H, f.along)), at = (p, d, by) => p.map((v, a) => v + d[a] * by);
        if (h.how === 'book') {
          // Clear of both hands: brought toward him as far as keeps every finger behind its boards.
          const { across, face, up, middle } = page, center = middle.map((v, a) => v - across[a] * h.middle[0] + face[a] * h.middle[1] - up[a] * h.middle[2]);
          let push = 0;
          for (const p of [...knuckles('L', 1), ...knuckles('R', -1)]) {
            const d = sub(p, center);
            if (Math.abs(dot(d, across)) < h.size[0] / 2 && Math.abs(dot(d, up)) < h.size[2] / 2) push = Math.max(push, dot(d, face) + h.size[1] / 2 + 0.008);
          }
          M.makeBasis(V(across.map((v) => -v)), V(face), V(up.map((v) => -v))).setPosition(V(at(middle, face, Math.min(push, 0.08)))).multiply(scale);
        } else {
          if (h.how === 'tome') {
            M.set(...tomeAt(S, m, h), 0, 0, 0, 1);
          } else if (h.how === 'bowl') {
            // Its holes (its +z) turned to the hand, resting on the pads of the palm.
            const z = palm.map((v) => -v), y = norm(at(along, z, -dot(along, z)));
            M.makeBasis(V(cross(y, z)), V(y), V(z)).setPosition(V(at(apply(H, f.center), palm, h.radius + bowlOffset)));
          } else if (h.how === 'palm') {
            const side = norm(cross(palm, along));
            M.makeBasis(V(side), V(palm), V(cross(side, palm))).setPosition(V(at(apply(H, f.center), palm, h.radius + 0.010)));
          } else {
            const a = skeleton.point(`index3${S}`, f.indexTip), b = skeleton.point(`thumb3${S}`, f.thumbTip), z = norm(sub(b, a)), y = norm(at(along, z, -dot(along, z)));
            const p = at(a.map((v, i) => (v + b[i]) / 2), y, h.radius * 0.55 + 0.008), air = flipping(state) === S ? flight(state.t ?? 0) : null;
            M.makeBasis(V(cross(y, z)), V(y), V(z)).setPosition(V(air ? [p[0], p[1] + air.up, p[2]] : p));
            if (air) M.multiply(new GFX.Matrix4().makeRotationX(air.turn));
          }
          M.multiply(scale).multiply(new GFX.Matrix4().makeTranslation(-h.middle[0] / h.scale.x, -h.middle[1] / h.scale.y, -h.middle[2] / h.scale.z));
        }
        h.object.matrixWorldNeedsUpdate = true;
      }
    },
  };
}
