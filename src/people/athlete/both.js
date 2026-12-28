import { add, sub } from './body.js';
import { smooth } from './cloth.js';
import { back, createLimbs, times, turn } from './limbs.js';

/** How far apart his palms are (m) while the second is on what the first holds, and by where it has come off it. */
const ON = 0.17, OFF = 0.27;

/**
 * An athlete with both hands on one thing (a greatsword, a bat, a spear), kept clear of what he wears. Cleared one arm at a time (room.js) the
 * second hand would be swung off the grip; here the thing goes out from him with both hands on it, as they were, until his arms are clear.
 *
 *     const both = createBoth(skeleton, room);
 *     both.clear([1, -1], laid, true);          // instead of room.clear, `true` if what he holds may take two hands
 */
export function createBoth(k, room) {
  const limbs = createLimbs(k), { id, pivot, hands, through, worldTurn, reach, eased } = limbs, s = pivot('armL')[1] / 1.524;
  limbs.keepOut(room);
  const palm = (m) => through(id(m > 0 ? 'handL' : 'handR'), hands[m].at), faces = (m) => worldTurn(id(m > 0 ? 'handL' : 'handR')), arm = (S) => ['clavicle', 'arm', 'fore', 'hand'].map((n) => n + S);
  /** Puts hand `m`'s palm at `at`, turned by `R`, his elbow out and down. */
  const put = (m, at, R) => reach(m, (now) => add(at, turn(now, sub(hands[m].at, pivot(m > 0 ? 'handL' : 'handR'))), -1), () => R, turn(worldTurn(id('chest')), [m * 0.85, -1, 0.1]));
  return {
    clear(sides, laid, holding) {
      const right = palm(-1), left = palm(1), on = holding && sides.length > 1 ? 1 - smooth(ON * s, OFF * s, Math.hypot(...sub(left, right))) : 0;
      if (on <= 0) { room.clear(sides, laid); return; }
      const deep = () => Math.max(room.depth(1), room.depth(-1));
      if (on >= 1 && deep() < 0.001) return;
      // Where the second hand is, as the first one sees it: that is what stays the same.
      const R = faces(-1), apart = back(R, sub(left, right)), turned = faces(1).map((axis) => back(R, axis));
      const was = k.pose.map((p) => p.rot.slice()); let at = right;
      const lay = () => { put(-1, at, R); k.compute(); const F = faces(-1), P = palm(-1); put(1, add(P, turn(F, apart)), times(F, turned)); k.compute(); };
      room.clear([-1], laid); k.compute(); at = palm(-1);
      // (Out before him, and in from the side: at his hip the far arm would be drawn across his chest.)
      const [across, , front] = worldTurn(id('chest')), aside = sub(at, through(id('chest'), pivot('chest'))).reduce((n, v, i) => n + v * across[i], 0) / (0.3 * s), ahead = add(front, across, -0.8 * Math.max(-1, Math.min(1, aside)));
      for (let n = 0; n < 14; n++) { lay(); const d = deep(); if (d < 0.0015) break; at = add(add(at, ahead, d * 0.9), [0, 1, 0], d * 0.25); }
      if (on >= 1) return;
      // (On his way on to it, or off: so much of the one and so much of the other.)
      const names = [...arm('L'), ...arm('R')], held = names.map((n) => k.pose[id(n)].rot.slice());
      k.pose.forEach((p, i) => p.rot.splice(0, 3, ...was[i])); k.compute(); room.clear(sides, laid); k.compute();
      eased(names, on, () => names.forEach((n, i) => k.pose[id(n)].rot.splice(0, 3, ...held[i]))); k.compute();
    },
  };
}
