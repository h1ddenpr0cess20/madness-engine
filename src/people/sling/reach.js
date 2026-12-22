import { add, applied, basis, clamp, cross, dot, mat, mul, scaled, slerped, sub, transpose, turn, unit } from './hand.js';

/** Where the elbow (or knee) is with the limb from `start` to `wrist`, bent toward `pole`, and how near to the wrist it gets. */
export function elbowOf({ upper, lower }, start, wrist, pole) {
  const span = sub(wrist, start), way = unit(span), d = clamp(Math.hypot(...span), Math.abs(upper - lower) + 0.02, (upper + lower) * 0.998);
  const inward = (upper * upper + d * d - lower * lower) / (2 * d), off = Math.sqrt(Math.max(0, upper * upper - inward * inward));
  return { elbow: add(start, add(scaled(way, inward), scaled(unit(sub(pole, scaled(way, dot(pole, way)))), off))), hit: add(start, scaled(way, d)) };
}

/** The bones of an arm and of a leg: what each hangs from, its upper and lower bone and its end, and the hinge in its middle at rest. */
export const ARM = Object.freeze({ bones: ['clavicle', 'arm', 'fore', 'hand'], hinge: [-1, 0, 0], roll: 0.75 });
export const LEG = Object.freeze({ bones: ['hips', 'thigh', 'shin', 'foot'], hinge: [1, 0, 0], roll: 0 });

/** Side `S`'s leg as it is at rest, in the terms `handOf` gives an arm in. */
export function legOf(skeleton, S) {
  const at = (n) => skeleton.pivots[skeleton.index.get(n + S)], shoulder = at('thigh'), knee = at('shin'), wrist = at('foot');
  return { side: S, shoulder, wrist, upper: Math.hypot(...sub(knee, shoulder)), lower: Math.hypot(...sub(wrist, knee)), upperDir: unit(sub(knee, shoulder)), lowerDir: unit(sub(wrist, knee)) };
}

/**
 * Brings the end of `limb` (from `handOf` or `legOf`) to `to` ({ R, p }: its rest frame to the skeleton's) by the two joints above it
 * and its own, `amount` of the way, and bends the fingers to `bends`. `kind` is ARM or LEG.
 */
export function reachLimb(skeleton, limb, to, { kind = ARM, bends = {}, pole, amount = 1 }) {
  const { side: S } = limb, [root, upper, lower, end] = kind.bones, bone = (n) => skeleton.index.get(n + S);
  const wanted = applied(to.R, limb.wrist, to.p);
  let miss = [0, 0, 0];
  for (let pass = 0; pass < 4; pass++) {
    const trunk = mat(skeleton, root === 'hips' ? root : root + S), start = applied(trunk.R, limb.shoulder, trunk.p);
    const { elbow, hit } = elbowOf(limb, start, add(wanted, miss), pole), u = unit(sub(elbow, start)), f = unit(sub(hit, elbow)), hinge = unit(cross(u, f));
    // Each bone turned from the way it lies at rest, about the joint's own hinge.
    const from = (dir) => { const h = unit(sub(kind.hinge, scaled(dir, dot(kind.hinge, dir)))); return basis(dir, h, cross(dir, h)); };
    const on = (dir) => basis(dir, hinge, cross(dir, hinge));
    const upperR = mul(on(u), transpose(from(limb.upperDir)));
    let lowerR = mul(on(f), transpose(from(limb.lowerDir)));
    if (kind.roll) {
      // The forearm rolls with the hand, as far as the two bones in it let it: most of the wrist's turn is there.
      const relative = mul(transpose(lowerR), to.R), axis = limb.lowerDir;
      const roll = Math.atan2(dot(axis, [relative[2][1] - relative[1][2], relative[0][2] - relative[2][0], relative[1][0] - relative[0][1]]), relative[0][0] + relative[1][1] + relative[2][2] - dot(axis, applied(relative, axis)));
      lowerR = mul(lowerR, turn(axis, clamp(roll, -1.5, 1.5) * kind.roll));
    }
    const set = (n, parentR, worldR) => {
      const r = skeleton.pose[bone(n)].rot, next = slerped(r, mul(transpose(parentR), worldR), amount);
      r[0] = next[0]; r[1] = next[1]; r[2] = next[2];
    };
    set(upper, trunk.R, upperR);
    set(lower, upperR, lowerR);
    set(end, lowerR, to.R);
    if (amount < 1) break;
    // The chest swells as he breathes, and carries the arm with it: so where the wrist has come to is looked at, and put right.
    for (const n of [upper, lower, end]) skeleton.computeBone(bone(n));
    if (pass < 3) miss = add(miss, sub(wanted, skeleton.point(end + S, limb.wrist)));
  }
  bendFingers(skeleton, S, bends, amount);
}

/** Bends the fingers of side `S` to `bends`, turns of their bones by finger, `amount` of the way. */
export function bendFingers(skeleton, S, bends, amount = 1) {
  for (const [name, joints] of Object.entries(bends)) joints.forEach((R, i) => {
    const r = skeleton.pose[skeleton.index.get(`${name}${i + 1}${S}`)].rot, next = slerped(r, R, amount);
    r[0] = next[0]; r[1] = next[1]; r[2] = next[2];
  });
}
