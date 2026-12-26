import { add, basis, cross, handOf, unit } from './sling/hand.js';
import { legOf } from './sling/reach.js';

const SIDES = ['L', 'R'];

/**
 * Sitting somebody on something of its own in the scene: a drum kit's throne (drummer.js), a seat in a truck (driver.js) or a motorcycle's saddle (rider.js). It works
 * from a figure's skeleton and the surfaces of its skin and clothes alone.
 */
export function createSitting(GFX, { skeleton, root, parent, surfaces }) {
  const pivot = (n) => skeleton.pivots[skeleton.index.get(n)];
  const M = new GFX.Matrix4(), N = new GFX.Matrix4(), one = new GFX.Vector3(1, 1, 1);
  /** Points of him: where they are at rest, and the bones that move them. */
  const points = () => ({ rest: [], bones: [], weights: [] });
  let seen = null, seat_ = points(), shanks = { L: points(), R: points(), front: points() };
  const it = {
    pivot,
    /** His soles at rest: { low, back, front, heel, axes } for each side; and his arms and legs, for reach.js. */
    soles: null, limbs: null,
    /** Stands his `root` at (x, 0, z) of `group`'s own space, wherever that is now. */
    place(group, x, z) {
      group.updateWorldMatrix(true, false);
      N.makeTranslation(x, 0, z);
      M.multiplyMatrices(group.matrixWorld, N);
      if (root.parent) { root.parent.updateWorldMatrix(true, false); M.premultiply(N.copy(root.parent.matrixWorld).invert()); }
      M.decompose(root.position, root.quaternion, one);
      root.updateMatrix();
      root.updateWorldMatrix(true, false);
      if (parent !== root) { parent.updateMatrix(); parent.updateWorldMatrix(false, false); }
    },
    /** `group`'s frame as the skeleton has it: { point, dir, back (a point of the skeleton's, in the group's), k (how many of the skeleton's units to one of the group's) }. */
    frame(group) {
      const e = M.copy(parent.matrixWorld).invert().multiply(group.matrixWorld).elements.slice(), k = Math.hypot(e[0], e[1], e[2]);
      const point = ([x, y, z]) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
      const dir = ([x, y, z]) => unit([e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z]);
      const back = ([a, b, c]) => { const x = a - e[12], y = b - e[13], z = c - e[14], q = k * k; return [(e[0] * x + e[1] * y + e[2] * z) / q, (e[4] * x + e[5] * y + e[6] * z) / q, (e[8] * x + e[9] * y + e[10] * z) / q]; };
      return { k, point, dir, back };
    },
    /** Reads him again if what he shows has changed since the last time: whether it had. */
    measure() {
      const now = surfaces().filter((s) => s?.position);
      if (seen && now.length === seen.length && now.every((s, i) => s.version === seen[i].version && s.position === seen[i].position && s.index === seen[i].index)) return false;
      seen = now;
      const names = skeleton.names, SEAT = new Set(['hips', 'thighL', 'thighR']), hip = pivot('thighL')[1], knee = pivot('shinL')[1], tall = pivot('neck')[1];
      const soles = Object.fromEntries(SIDES.map((S) => [S, { low: Infinity, back: Infinity, front: -Infinity }]));
      seat_ = points(); shanks = { L: points(), R: points(), front: points() };
      const keep = (into, P, I, W, v) => { into.rest.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); for (let k = 0; k < 4; k++) { into.bones.push(I[v * 4 + k]); into.weights.push(W[v * 4 + k]); } };
      for (const { position: P, skinIndex: I, skinWeight: W, index } of now) {
        for (const v of new Set(index)) {
          let seat = 0, trunk = 0;
          const foot = { L: 0, R: 0 }, leg = { L: 0, R: 0 };
          for (let k = 0; k < 4; k++) {
            const n = names[I[v * 4 + k]], w = W[v * 4 + k];
            if (SEAT.has(n)) seat += w;
            if (SEAT.has(n) || n === 'spine') trunk += w;
            if (n.startsWith('thigh') || n.startsWith('shin')) leg[n.slice(-1)] += w;
            if (n.startsWith('foot') || n.startsWith('toes')) foot[n.slice(-1)] += w;
          }
          const y = P[v * 3 + 1];
          for (const S of SIDES) if (foot[S] > 0.6) { soles[S].low = Math.min(soles[S].low, y); soles[S].back = Math.min(soles[S].back, P[v * 3 + 2]); soles[S].front = Math.max(soles[S].front, P[v * 3 + 2]); }
          for (const S of SIDES) if (leg[S] > 0.6 && v % 3 === 0) keep(shanks[S], P, I, W, v);
          if (trunk > 0.6 && P[v * 3 + 2] > pivot('hips')[2] + 0.02 * tall && y > hip - 0.03 * tall && y < pivot('spine')[1] + 0.12 * tall) keep(shanks.front, P, I, W, v);
          if (seat < 0.8 || y > hip + 0.05 * tall || y < (hip + knee) / 2) continue;
          keep(seat_, P, I, W, v);
        }
      }
      it.limbs = { hands: { L: handOf(skeleton, 'L'), R: handOf(skeleton, 'R') }, legs: { L: legOf(skeleton, 'L'), R: legOf(skeleton, 'R') } };
      for (const S of SIDES) {
        const s = soles[S], ankle = pivot(`foot${S}`);
        if (!Number.isFinite(s.low)) Object.assign(s, { low: ankle[1] - 0.05 * tall, back: ankle[2] - 0.03 * tall, front: ankle[2] + 0.12 * tall });
        const toe = skeleton.index.has(`toes${S}`) ? pivot(`toes${S}`) : add(ankle, [0, 0, 0.1]), way = unit([toe[0] - ankle[0], 0, toe[2] - ankle[2]]);
        Object.assign(s, { heel: [ankle[0] - way[0] * (ankle[2] - s.back), s.low, s.back], axes: basis(cross([0, 1, 0], way), [0, 1, 0], way) });
      }
      it.soles = soles;
      return true;
    },
    /** Calls `visit` with every point of him that a seat could bear, or (given `S`) with some all over that leg ('L' or 'R') or the 'front' of his middle, where the skeleton has it now. */
    under(visit, S = null) {
      const { rest: P, bones, weights } = S ? shanks[S] : seat_, B = skeleton.matrices;
      for (let v = 0; v < P.length / 3; v++) {
        let x = 0, y = 0, z = 0;
        for (let k = 0; k < 4; k++) {
          const w = weights[v * 4 + k], o = bones[v * 4 + k] * 12, a = P[v * 3], b = P[v * 3 + 1], c = P[v * 3 + 2];
          if (w <= 0) continue;
          x += w * (B[o] * a + B[o + 1] * b + B[o + 2] * c + B[o + 3]); y += w * (B[o + 4] * a + B[o + 5] * b + B[o + 6] * c + B[o + 7]); z += w * (B[o + 8] * a + B[o + 9] * b + B[o + 10] * c + B[o + 11]);
        }
        visit(x, y, z);
      }
    },
    /** Sets a bone's turn. */
    turn(n, x, y, z) { const r = skeleton.bone(n).rot; r[0] = x; r[1] = y; r[2] = z; },
  };
  return it;
}
