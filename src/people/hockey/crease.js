import { add, cross, dot, mix, sub, unit } from '../athlete/body.js';
import { clamp, smooth } from '../athlete/cloth.js';
import { about, along, between, frame, part, square, times, turn } from '../athlete/limbs.js';
import { BOARD, POCKET } from './goalie.js';

/**
 * What a goalie does in his crease, as data and as the poses it makes. His stick is in one hand, over the paddle, its blade
 * across the ice before him; the other has the catching glove.
 *
 * Each key is one list of numbers: BODY, then the leg on the stick's side, the leg on the glove's, the stick, the glove. In
 * meters, from the ice under his middle; what is `aside` is toward the glove for his trunk, and out to its own side for a limb.
 *   body   [aside, up, ahead, yaw, twist, lean, tilt, nod, look] as in stance.js
 *   leg    where the ankle is [out, up, ahead], where the knee points [out, up, ahead], how far the pad's face is turned out
 *          from ahead, how far the foot goes with the shin rather than flat on the ice, how far it is turned out
 *   stick  where the middle of the blade is [toward the glove, up, ahead], how far the toe is turned ahead, how steep the
 *          shaft is, how far the blade's face is laid back (all three in radians)
 *   glove  where the wrist is [out, up, ahead], the way its palm faces [out, up, ahead], the way its fingers point
 */
const LENGTHS = [9, 9, 9, 6, 9], key = (...parts) => { if (parts.some((p, i) => p.length !== LENGTHS[i])) throw new RangeError('hockey: a goalie\'s key is short'); return parts.flat(); };
const cutUp = (v) => { let i = 0; return LENGTHS.map((n) => v.slice(i, (i += n))); };

const SET = [0, -0.27, -0.13, 0, 0, 0.7, 0, 0.05, 0], WIDE = [0.33, 0, 0, 0.12, 0, 1, 0.05, 0, 0.35];
const BLADE = [0.03, 0, 0.42, 0, 1.08, 0.12], OPEN = [0.44, 0.8, 0.36, 0.12, 0.35, 1, 0.85, 0.3, 0.1];
const CREASE = key(SET, WIDE, WIDE, BLADE, OPEN);

const KNEEL = [0, -0.5, -0.02, 0, 0, 0.36, 0, 0.02, 0], FLARED = [0.56, 0.02, -0.12, -0.55, -0.55, 0.8, 0, 1, 0.2];
const BUTTERFLY = key(KNEEL, FLARED, FLARED, [0.02, 0, 0.36, 0, 0.95, 0.12], [0.46, 0.56, 0.3, 0.15, 0.35, 1, 0.85, 0.3, 0.1]);
/** Half way down, or up: the knees in, the feet out. */
const DROPPING = key([0, -0.38, -0.08, 0, 0, 0.55, 0, 0.05, 0], [0.45, 0.05, -0.06, -0.25, -0.2, 1, 0, 0.45, 0.5], [0.45, 0.05, -0.06, -0.25, -0.2, 1, 0, 0.45, 0.5], [0.02, 0, 0.4, 0, 1.02, 0.12], [0.46, 0.64, 0.32, 0.15, 0.35, 1, 0.85, 0.3, 0.1]);
/** Up again: the leg on the stick's side comes under him first. */
const KNEE = key([-0.05, -0.36, -0.06, 0, 0, 0.6, 0.05, 0.05, 0], [0.27, 0, 0.04, 0.15, 0, 1, 0.05, 0, 0.3], [0.44, 0.075, -0.16, -0.3, -0.35, 0.9, 0, 0.6, 0.4], [0.02, 0, 0.42, 0, 1.03, 0.12], [0.46, 0.66, 0.32, 0.12, 0.35, 1, 0.85, 0.3, 0.1]);

export const CREASES = Object.freeze({
  crease: [[0, CREASE], [1, CREASE]],
  shuffle: [[0, CREASE], [1, CREASE]],
  drop: [[0, CREASE], [0.45, DROPPING], [0.8, BUTTERFLY], [1, BUTTERFLY]],
  butterfly: [[0, BUTTERFLY], [1, BUTTERFLY]],
  rise: [[0, BUTTERFLY], [0.42, KNEE], [1, CREASE]],
  // Up and out with the glove, over onto that leg.
  glovesave: [
    [0, CREASE], [0.2, key([0.05, -0.28, -0.1, 0, 0.05, 0.6, 0.02, 0, 0.1], WIDE, WIDE, [0.02, 0, 0.42, 0, 1.08, 0.12], [0.5, 0.86, 0.36, 0.1, 0.05, 1, 0.5, 0.9, 0.1])],
    [0.42, key([0.13, -0.24, -0.06, 0.05, 0.16, 0.38, 0.1, -0.05, 0.3], [0.38, 0, 0, 0.1, 0, 1, 0.05, 0, 0.4], [0.33, 0, 0, 0.2, 0, 1, 0.05, 0, 0.35], [0.05, 0.01, 0.4, 0, 1.12, 0.12], [0.66, 1.16, 0.4, 0.05, 0.05, 1, 0.45, 0.95, 0.1])],
    [0.58, key([0.12, -0.24, -0.06, 0.02, 0.1, 0.4, 0.09, 0, 0.3], [0.38, 0, 0, 0.1, 0, 1, 0.05, 0, 0.4], [0.33, 0, 0, 0.2, 0, 1, 0.05, 0, 0.35], [0.05, 0.01, 0.4, 0, 1.12, 0.12], [0.6, 1.1, 0.34, -0.1, 0.1, 1, 0.4, 0.95, 0.1])], [1, CREASE],
  ],
  // The board put in its way, turned to send it to the corner.
  blockersave: [
    [0, CREASE], [0.42, key([-0.12, -0.23, -0.06, -0.05, -0.12, 0.4, -0.1, -0.02, -0.3], [0.33, 0, 0, 0.2, 0, 1, 0.05, 0, 0.35], [0.38, 0, 0, 0.1, 0, 1, 0.05, 0, 0.4], [-0.3, 0.3, 0.46, 0.1, 1.12, 0], OPEN)],
    [0.58, key([-0.11, -0.23, -0.06, -0.05, -0.1, 0.42, -0.09, 0, -0.3], [0.33, 0, 0, 0.2, 0, 1, 0.05, 0, 0.35], [0.38, 0, 0, 0.1, 0, 1, 0.05, 0, 0.4], [-0.28, 0.26, 0.48, 0.05, 1.12, 0], OPEN)], [1, CREASE],
  ],
  // Down on the far knee, the near leg thrown out along the ice. (As for the glove's side.)
  padsave: [
    [0, CREASE], [0.2, DROPPING],
    [0.42, key([0.05, -0.5, -0.06, 0.08, 0, 0.45, 0.14, 0, 0.35], [0.5, 0.02, -0.16, -0.5, -0.55, 0.8, 0, 1, 0.2], [0.72, 0.015, 0.02, -0.4, -0.35, 1, 0.05, 1, 0.3], [0.05, 0, 0.38, 0, 0.98, 0.12], [0.5, 0.52, 0.32, 0.15, 0.35, 1, 0.85, 0.3, 0.1])],
    [0.58, key([0.05, -0.5, -0.06, 0.08, 0, 0.45, 0.14, 0, 0.35], [0.5, 0.02, -0.16, -0.5, -0.55, 0.8, 0, 1, 0.2], [0.72, 0.015, 0.02, -0.4, -0.35, 1, 0.05, 1, 0.3], [0.05, 0, 0.38, 0, 0.98, 0.12], [0.5, 0.52, 0.32, 0.15, 0.35, 1, 0.85, 0.3, 0.1])],
    [0.76, KNEE], [1, CREASE],
  ],
  // Turned off the blade, away to the side.
  sticksave: [
    [0, CREASE], [0.4, key([0.03, -0.31, -0.1, 0, 0, 0.78, 0.03, 0.12, 0.05], WIDE, WIDE, [0.08, 0, 0.5, -0.12, 1.02, 0.2], [0.46, 0.68, 0.34, 0.12, 0.35, 1, 0.85, 0.3, 0.1])],
    [0.55, key([0.03, -0.3, -0.1, 0, 0, 0.76, 0.03, 0.1, 0.12], WIDE, WIDE, [0.14, 0.01, 0.46, 0.35, 1.05, 0.1], [0.46, 0.7, 0.34, 0.12, 0.35, 1, 0.85, 0.3, 0.1])], [1, CREASE],
  ],
  // Down, and forward over it, the glove on top.
  smother: [
    [0, CREASE], [0.22, DROPPING],
    [0.42, key([0.02, -0.5, 0.02, 0.05, 0.1, 0.95, 0.02, 0.1, 0.05], FLARED, FLARED, [-0.04, 0, 0.4, 0, 0.8, 0.2], [0.17, 0.15, 0.47, -0.1, -1, 0.15, -0.1, 0.1, 1])],
    [0.75, key([0.02, -0.5, 0.02, 0.05, 0.1, 0.98, 0.02, 0.1, 0.05], FLARED, FLARED, [-0.04, 0, 0.4, 0, 0.8, 0.2], [0.17, 0.15, 0.47, -0.1, -1, 0.15, -0.1, 0.1, 1])], [1, BUTTERFLY],
  ],
});

/** How he moves the puck with one hand, or skates: the stick and the glove alone, over a trunk and legs set some other way. */
const FREE = Object.freeze({ stick: [0.02, 0.0, 0.5, 0.25, 1.02, 0.1], glove: [0.42, 0.84, 0.34, 0.1, 0.1, 1, 0.8, 0.3, 0.2] });

/**
 * @param {object} limbs createLimbs(k)'s.
 * @param {object} stance createStance(limbs, k, ground)'s.
 * @param {object} grips `{ room, palms, fisted, close, onStick }`, how a hand has a shaft (stick.js).
 */
export function createCrease(limbs, stance, k, ground, { room, palms, slants, fisted, close, onStick, size }) {
  const { letter, id, pivot, hands, worldTurn, through, limb, reach, fist, setTurn } = limbs, s = pivot('armL')[1] / 1.524;
  const flat = pivot('footL')[1] - ground;
  const sided = ([x, y, z], m) => [x * m, y, z];

  function leg(m, [out, up, ahead, kx, ky, kz, face, lies, turned]) {
    const S = letter(m), names = [`thigh${S}`, `shin${S}`, `foot${S}`], shin = id(names[1]), foot = id(names[2]), level = about([0, 1, 0], m * turned);
    const at = [out * m * s, ground + flat + up * s, pivot(names[2])[2] + ahead * s];
    // (No corner of the pad goes into the ice: the foot comes up by what it would.)
    for (let n = 0; n < 4; n++) {
      placeLeg(at);
      const deep = stance.sunk(m);
      if (deep < 0.002) break;
      at[1] += deep * 1.3;
    }
    function placeLeg(to) {
      limb(names, to, sided([kx, ky, kz], m), level, [0, 0, 1]);
      // The pad's face to the shooter: the shin turned about its own length, by as much as the knee and the hip would.
      const low = unit(sub(through(foot, pivot(names[2])), through(shin, pivot(names[1])))), rest = square([0, 0, 1], unit(sub(pivot(names[2]), pivot(names[1]))));
      const now = square(turn(worldTurn(shin), rest), low), want = square([m * face, 0, 1], low), angle = Math.atan2(dot(cross(now, want), low), dot(now, want));
      setTurn(shin, times(about(low, angle), worldTurn(shin)));
      k.computeBone(foot);
      // Lying, the skate goes with the shin, its toe down a little; standing, it is on the ice.
      setTurn(foot, part(level, times(worldTurn(shin), about([1, 0, 0], 0.45)), clamp(lies, 0, 1)));
      k.pose[id(`toes${S}`)].rot.fill(0);
      k.computeBone(id(`toes${S}`));
    }
  }

  /** The stick with the middle of its blade where a key says: { at: its butt, turn: its frame }; `c` is the glove's side. */
  function placed(stick, c, [aside, up, ahead, toeing, steep, laid]) {
    const { ice, dimensions: { bladeLength } } = stick, k1 = size(), toe = [c * Math.cos(toeing), 0, Math.sin(toeing)], face = [-c * Math.sin(toeing), 0, Math.cos(toeing)];
    // (As steep as the blade's lie has it, flat on the ice; else its toe is up.)
    const lie = Math.atan2(-ice.up[1], ice.toe[1]), B = [toe, [0, 1, 0], cross(toe, [0, 1, 0])], over = dot(B[2], face) > 0 ? 1 : -1;
    let R = times(about(B[2], lie - steep), B);
    R = times(about(R[0], laid * -over * (dot(cross(R[0], [0, 1, 0]), face) * over)), R);
    const T = between([ice.toe, ice.up, cross(ice.toe, ice.up)], R), middle = turn(T, add(ice.heel, ice.toe, bladeLength / 2));
    // (Tipped, it stands on its heel or its toe.)
    const high = up * s + Math.abs(Math.sin(lie - steep)) * bladeLength / 2 * k1;
    return { at: [aside * c * s - middle[0] * k1, ground + high - middle[1] * k1, ahead * s - middle[2] * k1], turn: T };
  }
  /** Puts hand `m` round the paddle's neck, the back of it to the shooter. */
  function grip(stick, place, m, yaw = 0) {
    const spot = onStick(place, [0, stick.hold, 0]), way = place.turn[1], { at } = palms[m], wrist = pivot(`hand${letter(m)}`), back = square(turn(about([0, 1, 0], yaw), [m * 0.25, 0.1, -1]), way);
    // (Its fingers' way, across the shaft: down and out.)
    const ahead = cross(back.map((v) => -m * v), way);
    let slant = 0.5;
    reach(m, (R) => add(spot, turn(R, sub(wrist, at))), (fore) => {
      slant = clamp(Math.PI / 2 - Math.acos(clamp(dot(fore, way), -1, 1)), ...slants);
      return between(fisted(m, slant), [way, ahead, cross(way, ahead)]);
    }, turn(worldTurn(id('chest')), [m * 0.9, -0.3, -0.5]));
    close(m, slant);
  }
  /** The stick there, or as far out from him as his arm needs, and his hand on it. Returns where it is. */
  function settled(stick, place, m, yaw = 0) {
    for (let n = 0; n < 5; n++) {
      grip(stick, place, m, yaw);
      const deep = room.ready ? room.depth(m) : 0;
      if (deep < 0.006) {
        // (Further off than he reaches, it comes to his hand.)
        const miss = sub(through(id(`hand${letter(m)}`), palms[m].at), onStick(place, [0, stick.hold, 0]));
        return Math.hypot(...miss) > 0.004 ? { ...place, at: add(place.at, miss) } : place;
      }
      place = { ...place, at: add(place.at, turn(about([0, 1, 0], yaw), [m * 0.75, 0, 0.66]), deep) };
    }
    return place;
  }
  /** The glove, open to the shooter. */
  function glove(m, [out, up, ahead, a, b, c, d, e, f]) {
    const palm = unit(sided([a, b, c], m)), fingers = unit(sided([d, e, f], m)), at = [out * m * s, ground + up * s, ahead * s];
    reach(m, () => limbs.outOf(at, 0.06 * s), (fore) => between(hands[m].frame, frame(square(add(fingers, fore, 0.9), palm), palm)), turn(worldTurn(id('chest')), [m * 0.9, -0.6, -0.3]));
    fist(m, 0.12);
    k.compute();
    room.clear([m]);
  }

  /** Poses him as `play` has him at `t`: `c` is the glove's side, `side` the one he goes to. Returns where the stick is, if he has one. */
  function pose(play, t, c, stick, side = null) {
    const beat = Math.sin(t * Math.PI * 2), keys = along(CREASES[play], t), toward = side ?? c;
    let [body, own, across, shaft, catcher] = cutUp(keys);
    if (play === 'crease') { body[1] += 0.006 * Math.cos(t * Math.PI * 4); body[0] += 0.008 * beat; catcher[1] += 0.008 * Math.cos(t * Math.PI * 4 - 0.6); }
    if (play === 'butterfly') { body[1] += 0.004 * beat; catcher[1] += 0.006 * Math.sin(t * Math.PI * 2 - 0.6); }
    if (play === 'shuffle') {
      // The far leg pushes, the near one opens; then the far one is drawn in.
      const open = smooth(0, 0.42, t) * smooth(1, 0.5, t), near = toward === c ? across : own, far = toward === c ? own : across;
      near[0] += 0.11 * open; near[1] += 0.02 * Math.sin(Math.PI * clamp(t / 0.42, 0, 1));
      far[0] += 0.07 * open - 0.02; far[1] += 0.015 * Math.sin(Math.PI * clamp((t - 0.5) / 0.5, 0, 1)); far[8] += 0.2 * open;
      body[0] += 0.05 * open * toward * c - 0.02 * toward * c; body[1] -= 0.025 * open; body[6] += 0.05 * open * toward * c;
    }
    if (play === 'padsave' && toward !== c) { [own, across] = [across, own]; for (const i of [0, 3, 4, 6, 8]) body[i] *= -1; }
    stance.trunk(body.slice(0, 7), [0, body[7], body[8]], c);
    leg(-c, own);
    leg(c, across);
    k.compute();
    glove(c, catcher);
    if (!stick) { hang(-c, shaft); return null; }
    return settled(stick, placed(stick, c, shaft), -c);
  }
  /** His hand with no stick in it: held as if it had one with its blade `aside` and `up`, the board to the shooter. */
  function hang(m, [aside, up] = FREE.stick) {
    const palm = unit([m * 0.25, 0.1, -1]);
    reach(m, () => limbs.outOf([m * (0.44 - 0.7 * aside) * s, ground + (0.72 + 0.8 * up) * s, 0.34 * s], 0.06 * s), (fore) => { const run = square(add(fore, [0, -1, 0.2]), palm); return between(hands[m].frame, frame(run, palm)); }, turn(worldTurn(id('chest')), [m * 0.9, -0.3, -0.5]));
    fist(m, 0.6);
    k.compute();
    room.clear([m]);
  }
  /** The arms alone, for a play a skater has too: over whatever his trunk and legs do, `t` through it. */
  function arms(c, stick, sway = 0) {
    // They go with his chest: where it faces, and as far as it has gone.
    const chest = worldTurn(id('chest')), yaw = clamp(Math.atan2(chest[2][0], chest[2][2]), -1.2, 1.2), R = about([0, 1, 0], yaw), at = through(id('chest'), pivot('chest')), middle = [at[0], 0, at[2] - 0.12 * s];
    const [out, up, ahead, a, b, d, e, f, g] = add(FREE.glove, [0, 0.02 * sway, 0.05 * sway, 0, 0, 0, 0, 0, 0]), go = (v) => sided(turn(R, sided(v, c)), c), q = add(turn(R, [c * out, 0, ahead]), middle, 1 / s);
    glove(c, [q[0] * c, up + Math.min(0, (at[1] - pivot('chest')[1]) / s + 0.2), q[2], ...go([a, b, d]), ...go([e, f, g])]);
    if (!stick) { hang(-c); return null; }
    const still = placed(stick, c, add(FREE.stick, [0.04 * sway, 0, 0, 0, 0, 0])), place = { at: add(turn(R, still.at), middle), turn: times(R, still.turn) };
    return settled(stick, place, -c, yaw);
  }

  // Where a puck is stopped, each a point of its own bone at rest.
  const spots = Object.fromEntries([1, -1].map((m) => {
    const S = letter(m), { run, palm } = hands[m], wrist = pivot(`hand${S}`), thumb = square(sub(pivot(`index1${S}`), pivot(`pinky1${S}`)), run), of = ([u, v, w]) => add(add(add(wrist, run, u * s), unit(add(thumb, palm, -dot(thumb, palm))), v * s), palm, w * s);
    const knee = pivot(`shin${S}`), ankle = pivot(`foot${S}`), shin = [0, 1, 2].map((a) => mix(ankle[a], knee[a], 0.45));
    return [m, { glove: [`hand${S}`, of(POCKET)], blocker: [`hand${S}`, of(BOARD)], pad: [`shin${S}`, add(shin, [m * 0.03, 0, 0.17], s)] }];
  }));
  /** Where on him the puck is stopped, now: `what` is glove, blocker or pad, on the side `m`. */
  const spot = (what, m) => { const [bone, p] = spots[m][what]; return through(id(bone), p); };
  const facing = (m) => ({ at: spot('glove', m), turn: times(times(worldTurn(id(`hand${letter(m)}`)), hands[m].frame), about([0, 0, 1], 0)) });

  return { pose, arms, grip, spot, facing };
}
