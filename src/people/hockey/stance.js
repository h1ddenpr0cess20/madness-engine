import { add, mix, sub } from '../athlete/body.js';
import { clamp, smooth } from '../athlete/cloth.js';
import { about, along, between, frame, square, times, turn } from '../athlete/limbs.js';
import { STANCE } from './plays.js';

/** One leg's stride, round from when its foot comes down: it glides under him, pushes out and back, and comes in low behind. Each foot as in STANCE. */
const STRIDE = [[0, [0, 0, 0.1, 0.05, 0]], [0.22, [0.02, 0, 0.06, 0.12, 0]], [0.42, [0.14, 0, -0.08, 0.55, 0]], [0.56, [0.34, 0.015, -0.36, 0.75, 0.25]], [0.66, [0.32, 0.12, -0.44, 0.6, 0.5]], [0.82, [0.07, 0.12, -0.26, 0.2, 0.35]], [0.94, [0, 0.035, 0.03, 0.05, 0.02]], [1, [0, 0, 0.1, 0.05, 0]]];
const FEET = STANCE.slice(7, 17), HEAD = STANCE.slice(17);

/**
 * How a hockey player stands on his skates, skates, and fights with his hands: his trunk set, his feet put on the ice, his
 * fists put where they go. In the skeleton's own frame, as limbs.js.
 */
export function createStance(limbs, k, ground) {
  const { letter, id, pivot, hands, worldTurn, through, limb, reach, fist, outOf } = limbs, s = pivot('armL')[1] / 1.524;

  // What of a leg would be in the ice first, at rest: the pad's corners, over the ankle and at its top; its foot, and the steel.
  const corners = Object.fromEntries([1, -1].map((m) => { const S = letter(m), a = pivot(`foot${S}`), b = pivot(`shin${S}`); return [m, [...[[a, 0.2, 0.07], [b, 0.21, 0.12]].flatMap(([p, up, ahead]) => [-0.1, 0.165].flatMap((out) => [0, 0.06].map((c) => [p[0] + m * out * s, p[1] + up * s, p[2] + (ahead + c) * s]))).map((p) => [b, p]), ...[[0.15, 0.04, 0.17], [-0.09, 0.04, 0.17], [0, 0, -0.06], [0, 0, 0.16]].map(([out, up, ahead]) => [a, [a[0] + m * out * s, ground + up * s, a[2] + ahead * s]])].map(([bone, p]) => [bone === a ? `foot${S}` : `shin${S}`, p])]; }));
  /** How far into the ice a goalie's leg is. */
  const sunk = (m) => Math.max(...corners[m].map(([bone, p]) => ground - through(id(bone), p)[1]));
  /** How much wider than a skater he stands: a goalie's pads need the room. */
  let wider = 0;
  function feet(own, lying = 0) {
    for (const side of [1, -1]) {
      const S = letter(side), [apart, high, on, out, down] = own[side];
      // (Sat or lying, his knees are up; on one of them, it is down.)
      const pole = turn(about([0, 1, 0], side * out * 0.75), [side * 0.16, 2.5 * lying, 1]);
      const to = add(pivot(`foot${S}`), [(apart + wider) * side * s, high * s, on * s]);
      // (With pads on, the foot is as high as keeps them out of the ice.)
      for (let n = 0, deep = 1; n < 5 && deep > 0.002; n++) {
        limb([`thigh${S}`, `shin${S}`, `foot${S}`], to, pole, times(about([0, 1, 0], side * out), about([1, 0, 0], wider && down > 0 ? down * 0.35 : down)), [0, 0, 1]);
        deep = wider ? sunk(side) : 0;
        to[1] += deep > 0.002 ? deep * 1.3 : 0;
      }
      k.pose[id(`toes${S}`)].rot.fill(0);
    }
    k.compute();
  }

  /** Sets his trunk: the hips' [aside, up, ahead, yaw], the chest's twist on them, the lean and the tilt; how far he is tipped over whole, and the head's nod and look aside. */
  function trunk([aside, up, ahead, yaw, twist, lean, tilt], [over, nod, look], m) {
    // Nothing is left of the clip he stood in.
    for (const name of ['hips', 'spine', 'chest', 'neck', 'head', 'clavicleL', 'clavicleR']) { const p = k.pose[id(name)]; p.rot.fill(0); p.move.fill(0); }
    const back = (yaw + twist) * m;
    k.move('hips', aside * m * s, up * s, ahead * s).turn('hips', lean * 0.55 + over, yaw * m, -tilt * m * 0.4);
    k.turn('spine', lean * 0.2, twist * m * 0.45, -tilt * m * 0.3).turn('chest', lean * 0.25, twist * m * 0.55, -tilt * m * 0.3);
    // He looks up the ice.
    const level = -lean * smooth(1.2, 0.6, Math.abs(over)), way = clamp(back, -1.3, 1.3);
    k.turn('neck', level * 0.35 + nod * 0.4, -way * 0.42 + look * m * 0.4, 0).turn('head', level * 0.42 + nod * 0.6, -way * 0.42 + look * m * 0.6, 0);
    k.compute();
  }
  /** Sets him as a key of BODIES (plays.js) says, done from the side `m`. */
  function stand(key, m) {
    const more = key.slice(7);
    trunk(key, more.slice(10), m);
    feet({ [-m]: more.slice(0, 5), [m]: more.slice(5, 10) }, smooth(-0.3, -1, more[10]));
  }

  /** Skating, `t` of the way through a stride off each foot, bent ahead by `lean` and sat down by `low`. Returns how far he is over to his left. */
  function skate(t, { lean = 0.8, low = 0.17 } = {}) {
    const at = (u) => along(STRIDE, u - Math.floor(u)), sway = Math.sin(t * Math.PI * 2 - 0.5), bob = Math.cos(t * Math.PI * 4 - 1);
    stand([0, -low + 0.012 * bob, -0.075 * lean, 0, 0, lean, 0, ...FEET, ...HEAD], 1);
    // Over the leg that glides, turned to the one that pushes. (The left foot comes down first.)
    k.move('hips', 0.055 * s * sway).turn('hips', 0, 0.1 * sway, -0.05 * sway).turn('spine', 0, -0.07 * sway).turn('chest', 0, -0.09 * sway, 0.04 * sway).turn('head', 0, 0.05 * sway);
    k.compute();
    feet({ 1: at(t), [-1]: at(t + 0.5) });
    return sway;
  }

  /** Arms with nothing in them: pumping as he skates, by `amount`; `sides`, whose. */
  function swing(t, amount, sides = [1, -1]) {
    const way = worldTurn(id('hips'));
    for (const side of sides) {
      const u = Math.sin((t + (side > 0 ? 0 : 0.5)) * Math.PI * 2 + 2.6) * amount, A = through(id(`clavicle${letter(side)}`), pivot(`arm${letter(side)}`));
      const to = add(A, turn(way, [side * (0.09 - 0.14 * Math.max(0, u)), -0.36 + 0.08 * Math.abs(u), 0.2 + 0.24 * u]), s);
      hand(side, () => outOf(to, 0.09 * s), turn(way, [-side, 0, 0.35]), turn(way, [side * 0.6, -0.2, -0.8]));
      fist(side, 0.45);
    }
  }

  /** Puts hand `m`'s wrist at `at(R)`, in line with its forearm, its palm toward `palm`, its elbow toward `pole`. */
  const hand = (m, at, palm, pole) => reach(m, at, (fore) => between(hands[m].frame, frame(fore, square(palm, fore))), pole);

  // In each hand, at rest: the knuckles that land.
  const knuckles = Object.fromEntries([1, -1].map((m) => [m, add(pivot(`middle1${letter(m)}`), hands[m].run, 0.012 * s)]));

  /** His fists, as a key of FISTS says: `aims(side)` is what it goes for, a point. */
  function fists(keys, m, aims) {
    const chest = worldTurn(id('chest'));
    for (const [side, [out, up, ahead, aim, roll, open]] of [[-m, keys.slice(0, 6)], [m, keys.slice(6)]]) {
      const S = letter(side), rest = pivot(`arm${S}`), own = through(id('chest'), [side * out * s, rest[1] + up * s, rest[2] + ahead * s]);
      const at = aim ? add(own, sub(aims(side), own), aim) : outOf(own, 0.07 * s), wrist = pivot(`hand${S}`);
      // (Off the ice, when he is down.)
      const low = ground + 0.06 * s, spot = at[1] < low ? [at[0], low, at[2]] : at;
      const palm = [-side * Math.cos(roll), -Math.sin(roll), 0], pole = turn(chest, [side * mix(0.25, 1, open), -Math.cos(Math.min(1.5, open * 1.4)), -0.35]);
      hand(side, (R) => add(spot, turn(R, sub(wrist, knuckles[side]))), turn(chest, palm), pole);
      fist(side);
    }
  }
  return { sunk, widen(by) { wider = by; }, trunk, stand, skate, swing, hand, fists, knuckles };
}
