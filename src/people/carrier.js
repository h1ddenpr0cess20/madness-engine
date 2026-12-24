import { add, applied, basis, cross, dot, handsOf, mat, mul, scaled, solveFingers, sub, transpose, unit } from './sling/hand.js';
import { reachLimb } from './sling/reach.js';

/**
 * Somebody carrying what has no grip: a ball on the palm (`palm`), a bowling ball by its holes (`bowl`), a coin between thumb
 * and forefinger (`pinch`), a book open in both hands (`book`) or shut in one by its top edge (`tome`). As the sling, the drummer
 * and the singer do, it works from a figure's skeleton alone. The human has his own of these (human.js, carry.js), and what he
 * carries is carried the same way here.
 */
export const CARRIES = Object.freeze(['palm', 'pinch', 'book', 'bowl']);

/** How `thing` is taken if nobody says: a weapon by its grip, a book open, anything else on the palm. */
export const carriedAs = (thing) => thing.holdAs ?? (typeof thing.turnTo === 'function' ? 'book' : thing.handling || thing.gripBounds ? 'grip' : 'palm');

/** A flipped coin (the `flip` clip, `t` 0..1): when it leaves the thumb and is caught, how high it goes (meters) and how often it turns over. */
const FLIP = Object.freeze({ from: 0.2, to: 0.68, height: 0.45, turns: 6 });
/** Half a finger's thickness, and how far off the palm's middle its skin is (meters, on a hand of a man's size). */
const FLESH = 0.009, PALM = 0.012;
const STILL = { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], p: [0, 0, 0] };
const CURLS = {
  palm: { index: [0.38, 0.5, 0.3], middle: [0.38, 0.5, 0.3], ring: [0.42, 0.52, 0.3], pinky: [0.45, 0.55, 0.32], thumb: [0.12, 0.3, 0.2] },
  bowl: { index: [0.2, 0.3, 0.18], middle: [0.3, 0.4, 0.2], ring: [0.3, 0.4, 0.2], pinky: [0.22, 0.3, 0.18], thumb: [0.1, 0.25, 0.15] },
  pinch: { index: [0.5, 0.75, 0.42], middle: [1.05, 1.35, 0.8], ring: [1.15, 1.4, 0.85], pinky: [1.2, 1.45, 0.85] },
  flat: { index: [0.02, 0.05, 0.03], middle: [0.02, 0.05, 0.03], ring: [0.02, 0.05, 0.03], pinky: [0.02, 0.05, 0.03] },
};
const bell = (x, w) => Math.exp(-((x / w) ** 2));

export function createCarrier(GFX, { skeleton, parent }) {
  const hands = handsOf(skeleton), pivot = (n) => skeleton.pivots[skeleton.index.get(n)], sideways = { L: 1, R: -1 };
  const eyes = () => { const a = pivot('eyeL'), b = pivot('eyeR'); return [0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; };
  const centerOf = (h) => add(add(scaled(h.wrist, 0.45), scaled(h.root.middle, 0.55)), scaled(h.axis.palm, PALM));

  /** How big `object` is drawn, at the scale it was given: { lo, hi } in its own frame, or a little box if there is nothing of it to see. */
  function box(object) {
    object.updateMatrixWorld(true);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], v = new GFX.Vector3(), M = new GFX.Matrix4();
    const own = new GFX.Matrix4().makeScale(object.scale.x, object.scale.y, object.scale.z).multiply(new GFX.Matrix4().copy(object.matrixWorld).invert());
    object.traverseVisible((o) => {
      const p = o.geometry?.attributes?.position;
      if (!p || o.isSprite) return;
      M.multiplyMatrices(own, o.matrixWorld);
      for (let i = 0; i < p.count; i++) {
        v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(M);
        [v.x, v.y, v.z].forEach((x, a) => { lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); });
      }
    });
    return Number.isFinite(lo[0]) ? { lo, hi } : { lo: [-0.05, -0.05, -0.05], hi: [0.05, 0.05, 0.05] };
  }

  /** Takes `thing` to carry `how` in hand `S`: what `pose` and `place` are given to do it. It keeps the size it has. */
  function take(thing, how, S) {
    const object = thing.group ?? thing;
    // (One that turns on its own does not turn in the hand.)
    if (typeof thing.spinRate === 'number') thing.spinRate = 0;
    if (how === 'tome') thing.pose?.({ open: 0, turn: 0 });
    if (how === 'book') thing.pose?.({ open: 1, turn: Math.floor((thing.dimensions?.leaves ?? 2) / 2) });
    const { lo, hi } = box(object), size = hi.map((v, a) => v - lo[a]);
    object.matrixAutoUpdate = false;
    parent.add(object);
    return { thing, object, how, side: S, lo, size, middle: lo.map((v, a) => v + size[a] / 2), radius: Math.max(...size) / 2, scale: object.scale.clone() };
  }

  /** The fingers of `hand` round what is carried `h`, worked out once for it. */
  function fingers(hand, h) {
    h.bends ??= {};
    if (h.bends[hand.side]) return h.bends[hand.side];
    const { along, palm } = hand.axis, none = () => 0;
    let bends;
    if (h.how === 'pinch') {
      bends = hand.curled(CURLS.pinch);
      const tip = hand.tip('index', bends), last = unit(sub(tip, hand.point('index', bends, 0)));
      // The thumb's pad across from the forefinger's, the coin between them.
      const facing = unit(sub(scaled(along, -1), scaled(last, -dot(along, last))));
      const to = add(tip, scaled(facing, 2 * FLESH + Math.min(...h.size)));
      bends.thumb = solveFingers(hand, STILL, { thumb: to }, none).bends.thumb;
      h.between = { at: scaled(add(tip, hand.tip('thumb', bends)), 0.5), out: last, face: facing };
    } else if (h.how === 'tome') {
      bends = hand.curled(CURLS.flat);
      const far = add(hand.root.index, add(scaled(along, 0.03), scaled(palm, 2 * FLESH + h.size[1] + 0.004)));
      bends.thumb = solveFingers(hand, STILL, { thumb: far }, none).bends.thumb;
    } else bends = hand.curled(h.how === 'book' ? { ...CURLS.flat, thumb: [0.05, 0.05, 0.05] } : CURLS[h.how]);
    return (h.bends[hand.side] = bends);
  }

  /** Hand `hand` turned so that its palm faces `palm` and its fingers run as near `along` as that lets them, its point `point` at `to`. */
  function facing(hand, palm, along, point, to) {
    const up = unit(palm), on = unit(sub(along, scaled(up, dot(along, up)))), across = scaled(cross(up, on), sideways[hand.side]);
    const R = mul(basis(on, across, up), transpose(hand.axes));
    return { R, p: sub(to, applied(R, point)) };
  }

  /** Where an open book is, before his eyes: { middle, across, face, up }. */
  function openAt(state) {
    const chest = mat(skeleton, 'chest'), head = mat(skeleton, 'head'), rest = eyes(), reading = state.clip === 'read';
    const middle = applied(chest.R, [0, rest[1] - (reading ? 0.34 : 0.3), rest[2] + (reading ? 0.24 : 0.26)], chest.p);
    const face = unit(sub(applied(head.R, rest, head.p), middle)), x = applied(chest.R, [1, 0, 0]), across = unit(sub(x, scaled(face, dot(x, face))));
    return { middle, across, face, up: cross(across, face) };
  }

  /** Brings the hands to what they carry (`held` by side; a book is in `R`, and takes both), the skeleton posed by the clip and worked out. */
  function pose(state, held) {
    const book = held.R?.how === 'book' ? held.R : null;
    if (book) book.at = openAt(state);
    let moved = false;
    for (const S of ['L', 'R']) {
      const h = book ?? held[S];
      if (!h || !(CARRIES.includes(h.how) || h.how === 'tome')) continue;
      const hand = hands()[S], m = sideways[S], chest = mat(skeleton, 'chest'), bends = fingers(hand, h), center = centerOf(hand);
      const from = (p) => applied(chest.R, p, chest.p), way = (d) => applied(chest.R, d), elbow = pivot(`fore${S}`), shoulder = pivot(`arm${S}`);
      let to, pole = way([m * 0.45, -1, -0.35]);
      if (h.how === 'tome') {
        // Hanging as the clip has it, only out from the thigh far enough for the book.
        const H = mat(skeleton, `hand${S}`), out = applied(mat(skeleton, 'hips').R, [m * (h.size[1] + 0.03), 0, 0]);
        to = { R: H.R, p: add(H.p, out) };
        pole = way([m * 0.3, 0, -1]);
      } else if (h.how === 'book') {
        const { middle, across, face, up } = book.at, half = h.size[0] / 2;
        const edge = add(middle, add(scaled(across, m * half * 0.72), add(scaled(up, -h.size[2] * 0.2), scaled(face, h.lo[1] - FLESH - 0.006))));
        to = facing(hand, face, add(scaled(across, -m * 0.75), scaled(up, 0.65)), center, edge);
        pole = way([m * 0.8, -1, -0.1]);
      } else if (h.how === 'pinch') {
        const t = state.clip === 'flip' ? state.t ?? 0 : 1, show = Math.min(1, Math.max(0, (t - FLIP.to - 0.05) / 0.2));
        // Flicked up from the waist and taken back there, and held up to be looked at.
        const low = [m * 0.13, elbow[1] + 0.08 + 0.04 * bell(t - FLIP.from, 0.05) + 0.05 * bell(t - FLIP.to, 0.06), elbow[2] + 0.3], high = [m * 0.15, shoulder[1] - 0.06, shoulder[2] + 0.3];
        const spot = from(low.map((v, a) => v + (high[a] - v) * show)), up = [0, 1, 0], side = way([-m, 0.1, -0.35]);
        to = facing(hand, add(scaled(up, 1 - show), scaled(side, show)), way([0, 0.25 + 0.7 * show, 1 - 0.6 * show]), h.between.at, spot);
      } else {
        const big = h.how === 'bowl';
        to = facing(hand, [0, 1, 0], way([-m * 0.12, 0, 1]), center, from([shoulder[0] * (big ? 0.9 : 0.85), elbow[1] + (big ? -0.02 : 0.03), elbow[2] + (big ? 0.26 : 0.29)]));
      }
      for (const [f, joints] of Object.entries(bends)) joints.forEach((_, i) => skeleton.bone(`${f}${i + 1}${S}`).rot.fill(0));
      reachLimb(skeleton, hand, to, { bends, pole });
      moved = true;
    }
    if (moved) skeleton.compute();
  }

  /** Puts what is carried where the hands have it now, the skeleton worked out. */
  function place(state, held) {
    for (const S of ['L', 'R']) {
      const h = held[S];
      if (!h || !(CARRIES.includes(h.how) || h.how === 'tome')) continue;
      const hand = hands()[S], H = mat(skeleton, `hand${S}`), up = applied(H.R, hand.axis.palm), along = applied(H.R, hand.axis.along);
      let R, at, middle = h.middle, spin = 0;
      if (h.how === 'book') {
        // (Its pages run head first along its −z.)
        const { across, face, up: head } = h.at;
        [R, at, middle] = [basis(scaled(across, -1), face, scaled(head, -1)), h.at.middle, [0, 0, 0]];
      } else if (h.how === 'tome') {
        const across = unit(cross(up, along)), knuckle = applied(H.R, hand.root.middle, H.p);
        R = basis(across, up, along);
        at = add(knuckle, add(scaled(along, h.size[2] / 2 - 0.035), scaled(up, FLESH + 0.002 + h.size[1] / 2)));
      } else if (h.how === 'pinch') {
        const { at: tips, out, face } = h.between, z = applied(H.R, face), y = applied(H.R, out);
        R = basis(cross(y, z), y, z);
        at = add(applied(H.R, tips, H.p), scaled(y, h.radius * 0.55));
        const s = state.clip === 'flip' ? ((state.t ?? 0) - FLIP.from) / (FLIP.to - FLIP.from) : 0;
        if (s > 0 && s < 1) { at = add(at, [0, FLIP.height * 4 * s * (1 - s), 0]); spin = s * FLIP.turns * Math.PI * 2; }
      } else {
        // (A bowling ball's holes, on its +z, are turned to the palm, and it is sunk a little onto the fingers in them.)
        const bowl = h.how === 'bowl', x = unit(cross(up, along)), z = cross(x, up);
        R = bowl ? basis(cross(along, scaled(up, -1)), along, scaled(up, -1)) : basis(x, up, z);
        at = add(applied(H.R, centerOf(hand), H.p), scaled(up, h.radius + (bowl ? -0.004 : 0.004)));
      }
      const M = h.object.matrix;
      M.set(R[0][0], R[0][1], R[0][2], at[0], R[1][0], R[1][1], R[1][2], at[1], R[2][0], R[2][1], R[2][2], at[2], 0, 0, 0, 1);
      if (spin) M.multiply(new GFX.Matrix4().makeRotationX(spin));
      M.multiply(new GFX.Matrix4().makeTranslation(-middle[0], -middle[1], -middle[2])).multiply(new GFX.Matrix4().makeScale(h.scale.x, h.scale.y, h.scale.z));
      h.object.matrixWorldNeedsUpdate = true;
    }
  }

  return { take, pose, place };
}
