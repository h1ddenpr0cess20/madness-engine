import { add, lerp, sub, unit } from '../athlete/body.js';
import { clamp, smooth } from '../athlete/cloth.js';
import { about, along, back, between, frame, square, times, turn } from '../athlete/limbs.js';

/**
 * A figure skater put into a pose (plays.js): her trunk bent, each leg planted or swung, her arms carried, and all of her
 * turned about the ice she stands on. In the skeleton's own frame, as limbs.js.
 */
const RAD = Math.PI / 180, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
/** Where each part of a pose is in the list it is made: the trunk, the two legs, the two arms, and the whole of her. */
const TRUNK = 11, LEG = 12, ARM = 11, ALL = 5, AT = { own: TRUNK, other: TRUNK + LEG, ownArm: TRUNK + 2 * LEG, otherArm: TRUNK + 2 * LEG + ARM, whole: TRUNK + 2 * LEG + 2 * ARM };
export const POSE_LENGTH = AT.whole + ALL;
const REST = { ice: [0.1, 0, 0], out: 10, toe: 0 }, HANGING = { round: 80, high: -78, straight: 0.96, palm: [-1, 0, 0], elbow: [0.4, 0, -1], fist: 0.2, hold: 0 };

export function createPoser(limbs, k, ground) {
  const { letter, id, pivot, hands, worldTurn, through, limb, reach, fist, outOf } = limbs, s = pivot('armL')[1] / 1.524;
  const T = pivot('thighL'), K = pivot('shinL'), F = pivot('footL'), H = pivot('hips'), long = Math.hypot(...sub(K, T)) + Math.hypot(...sub(F, K));
  const armLong = Math.hypot(...sub(pivot('foreL'), pivot('armL'))) + Math.hypot(...sub(pivot('handL'), pivot('foreL')));
  const root = id('root');
  /** Under each foot, at rest: her heel's end of the blade, its middle, and the pick. */
  const blade = Object.fromEntries([1, -1].map((m) => { const f = pivot(`foot${letter(m)}`); return [m, [-0.062, 0.05, 0.176].map((z) => [f[0] + m * 0.012 * s * (z > 0 ? 1 : 0), ground, f[2] + z * s])]; }));

  // ———— a pose as numbers, so one can be part way to another. As if she did it with her left, her left toward +x.
  function leg(spec, m, pose) {
    const { out = 0, toe = 0 } = spec, o = out * RAD, d = toe * RAD;
    let ahead = [Math.sin(o) * Math.cos(d), -Math.sin(d), Math.cos(o) * Math.cos(d)], up = [Math.sin(o) * Math.sin(d), Math.cos(d), Math.cos(o) * Math.sin(d)], pole, at;
    if (spec.ice) {
      const [x, y, z] = spec.ice;
      pole = [Math.sin(o * 0.75) + 0.12, 0, Math.cos(o * 0.75)];
      // (Up on the pick, her ankle is higher.)
      at = [x * s, F[1] + y * s + Math.max(0, Math.sin(d)) * 0.13 * s, F[2] + z * s];
    } else {
      const [swing, side, straight] = spec.free, a = swing * RAD, b = side * RAD;
      const put = ([x, y, z]) => { const u = x * Math.cos(b) - y * Math.sin(b), v = x * Math.sin(b) + y * Math.cos(b); return [u, v * Math.cos(a) + z * Math.sin(a), -v * Math.sin(a) + z * Math.cos(a)]; };
      const { hip = [0, 0, 0], lean = 0, tilt = 0, yaw = 0 } = pose, hips = times(times(about(Z, -tilt * RAD * m), about(Y, -yaw * RAD * m)), about(X, lean * RAD));
      const joint = add(add(H, [hip[0] * m, hip[1], hip[2]], s), turn(hips, sub(T, H)));
      ahead = put(ahead); up = put(up); pole = put([Math.sin(o), 0, Math.cos(o)]);
      at = add(joint, put([0, -1, 0]), long * straight);
    }
    // (Her other leg's out is the other way.)
    return [at, pole, ahead, up].flatMap(([x, y, z]) => [x * m, y, z]);
  }
  function armOf({ round, high: up, straight, palm, elbow, fist: shut = 0.2, hold = 0 }, m) {
    const a = round * RAD, b = up * RAD, l = straight * armLong;
    return [[Math.sin(a) * Math.cos(b) * l, Math.sin(b) * l, Math.cos(a) * Math.cos(b) * l], palm, elbow].flatMap(([x, y, z]) => [x * m, y, z]).concat(shut, hold);
  }
  function numbers(pose) {
    const { hip = [0, 0, 0], lean = 0, tilt = 0, yaw = 0, arch = 0, bend = 0, twist = 0, nod = 0, look = 0, own = REST, other = REST, ownArm = HANGING, otherArm = HANGING, spin = 0, flip = 0, roll = 0, up = 0, rest = 0 } = pose;
    return [
      ...hip.map((v) => v * s), lean * RAD, -tilt * RAD, -yaw * RAD, arch * RAD, -bend * RAD, -twist * RAD, nod * RAD, look * RAD,
      ...leg(own, 1, pose), ...leg(other, -1, pose), ...armOf(ownArm, 1), ...armOf(otherArm, -1),
      -spin * RAD, flip * RAD, -roll * RAD, up * s, rest,
    ];
  }

  /** Puts her as `v` (numbers) says, done with side `m`. `aim`: { limb, to (a point), much } brings a foot or a hand of hers to it. */
  function place(v, m, aim = null) {
    const flat = (at) => [v[at] * m, v[at + 1], v[at + 2]];
    for (const name of ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'clavicleL', 'clavicleR']) { const p = k.pose[id(name)]; p.rot.fill(0); p.move.fill(0); }
    const [, , , lean, tilt, yaw, arch, bend, twist, nod, look] = v, hip = flat(0);
    k.move('hips', ...hip).turn('hips', lean, yaw * m, tilt * m);
    k.turn('spine', arch * 0.5, twist * m * 0.45, bend * m * 0.5).turn('chest', arch * 0.5, twist * m * 0.55, bend * m * 0.5);
    k.turn('neck', nod * 0.45, look * m * 0.45, 0).turn('head', nod * 0.55, look * m * 0.55, 0);
    k.compute();
    // As low as it takes for a foot on the ice to be on it, however she bends over it.
    let drop = 0;
    for (const [at, side] of [[AT.own, m], [AT.other, -m]]) {
      const to = flat(at), a = through(id('hips'), pivot(`thigh${letter(side)}`)), across = Math.hypot(to[0] - a[0], to[2] - a[2]), tall = Math.sqrt(Math.max(0, (long * 0.994) ** 2 - across * across));
      drop = Math.max(drop, (a[1] - to[1] - tall) * smooth(F[1] + 0.2 * s, F[1] + 0.03 * s, to[1]));
    }
    if (drop > 0) { hip[1] -= drop; k.pose[id('hips')].move[1] = hip[1]; k.compute(); }
    const [spin, flip, roll, up, rest] = v.slice(AT.whole), center = add(H, hip), tipped = times(about(Z, roll * m), about(X, flip)), turned = times(about(Y, spin * m), tipped);
    /** A point of the world's, where it is before all of her is turned. */
    const before = (p) => add(center, back(tipped, sub(back(about(Y, spin * m), add(p, [0, -up, 0])), center)));

    const goes = (which, at, short) => {
      if (aim?.limb !== which || !aim.much) return at;
      const to = before(aim.to);
      return lerp(at, add(to, unit(sub(to, at)), -short), aim.much);
    };
    for (const [which, side] of [['own', m], ['other', -m]]) {
      const S = letter(side), at = AT[which], hipJoint = through(id('hips'), pivot(`thigh${S}`)), ahead = unit(flat(at + 6)), above = square(flat(at + 9), ahead);
      let to = flat(at);
      if (aim?.limb === which && aim.much) { const goal = before(aim.to); to = lerp(to, add(goal, unit(sub(goal, hipJoint)), -0.09 * s), aim.much); }
      limb([`thigh${S}`, `shin${S}`, `foot${S}`], to, unit(flat(at + 3)), between(frame(Z, Y), frame(ahead, above)), [0, 0, 1]);
      k.pose[id(`toes${S}`)].rot.fill(0);
    }
    k.compute();
    const held = through(id(`foot${letter(m)}`), blade[m][1]);
    for (const [which, side] of [['ownArm', m], ['otherArm', -m]]) {
      const S = letter(side), at = AT[which], chest = worldTurn(id('chest')), rest3 = pivot(`arm${S}`), shut = clamp(v[at + 9], 0, 1), hold = clamp(v[at + 10], 0, 1);
      let to = goes(which, add(through(id('chest'), rest3), turn(chest, flat(at))), 0.09 * s);
      if (hold) to = lerp(to, add(held, turn(chest, [side * 0.035 * s, 0, 0])), hold);
      else to = outOf(to, 0.06 * s);
      const palm = turn(chest, flat(at + 3)), pole = turn(chest, flat(at + 6));
      reach(side, () => to, (fore) => between(hands[side].frame, frame(fore, square(palm, fore))), pole);
      fist(side, shut);
    }
    k.compute();
    // All of her: spun, thrown over, and up off the ice.
    const p = pivot('root'), bone = k.pose[root], move = add(sub(turn(about(Y, spin * m), sub(center, turn(tipped, center))), p), turn(turned, p));
    bone.rot.splice(0, 3, Math.atan2(turned[1][2], turned[2][2]), Math.asin(clamp(-turned[0][2], -1, 1)), Math.atan2(turned[0][1], turned[0][0]));
    bone.move.splice(0, 3, move[0], move[1] + up, move[2]);
    k.compute();
    land(rest);
  }

  /** What of her would be in the ice first: each bone's point, and how thick she is there. */
  const LOW = [...[1, -1].flatMap((m) => [...blade[m].map((p) => [`foot${letter(m)}`, p, 0]), [`hand${letter(m)}`, add(pivot(`hand${letter(m)}`), hands[m].run, 0.08), 0.02], [`fore${letter(m)}`, pivot(`fore${letter(m)}`), 0.045], [`shin${letter(m)}`, pivot(`shin${letter(m)}`), 0.06], [`arm${letter(m)}`, pivot(`arm${letter(m)}`), 0.07], [`thigh${letter(m)}`, add(pivot(`thigh${letter(m)}`), [m * 0.03, -0.02, -0.03], s), 0.1]]), ['head', add(pivot('head'), [0, 0.1, 0.02], s), 0.105], ['chest', pivot('chest'), 0.11]];
  /** Keeps her out of the ice; and lets her down on to it, `rest` of the way. */
  function land(rest = 0) {
    const low = Math.min(...LOW.map(([bone, p, r]) => through(id(bone), p)[1] - r * s)) - ground;
    if (low < 0 || rest) { k.pose[root].move[1] -= low < 0 ? low : low * clamp(rest, 0, 1); k.compute(); }
  }

  const made = new Map();
  /** `play`'s keys as numbers. */
  function keysOf(name, play) {
    if (!made.has(name)) made.set(name, play.keys.map(([t, pose]) => [t, numbers(pose)]));
    return made.get(name);
  }
  /** How much of its aim an attack has at `t`: all of it as it lands. */
  const bump = (t, at) => smooth(at - 0.2, at - 0.02, t) * smooth(at + 0.22, at + 0.04, t);
  function act(name, play, t, m, target = null) {
    const { aim, contact } = play, much = aim && target ? aim.much * bump(t, contact) : 0;
    place(along(keysOf(name, play), t), m, much ? { limb: aim.limb, to: target(aim.at), much } : null);
  }

  /** Her arms as she skates, `t` through a stride. */
  function carry(t, amount = 1) {
    for (const side of [1, -1]) {
      const S = letter(side), u = Math.sin(t * Math.PI * 2 + (side > 0 ? 0 : Math.PI) + 1.2) * amount, a = (72 - 26 * u) * RAD, b = (-14 + 7 * u) * RAD, chest = worldTurn(id('hips')), l = 0.93 * armLong;
      const to = add(through(id('chest'), pivot(`arm${S}`)), turn(chest, [side * Math.sin(a) * Math.cos(b) * l, Math.sin(b) * l, Math.cos(a) * Math.cos(b) * l]));
      reach(side, () => outOf(to, 0.06 * s), (fore) => between(hands[side].frame, frame(fore, square(turn(chest, [0, -1, 0.15]), fore))), turn(chest, [side * 0.4, -0.7, -0.5]));
      fist(side, 0.14);
    }
    k.compute();
  }

  /** Where what she strikes with is: a point in the skeleton's frame. */
  function striking(play, m) {
    const S = letter(play.aim?.limb?.startsWith('other') ? -m : m);
    if (play.strike === 'head') return through(id('head'), add(pivot('head'), [0, 0.12, 0.1], s));
    if (play.strike === 'hand') return through(id(`hand${S}`), pivot(`middle1${S}`));
    const foot = blade[S === 'L' ? 1 : -1];
    return through(id(`foot${S}`), play.strike === 'pick' ? foot[2] : foot[1]);
  }
  /** The two ends of a blade, `m` its side. */
  const steel = (m) => [blade[m][0], blade[m][2]].map((p) => through(id(`foot${letter(m)}`), p));
  return { act, carry, land, striking, steel, numbers, place, size: s };
}
