import { handsOn } from './sling.js';
import { add, applied, basis, clamp, clasp, cross, dot, mat, mul, scaled, sub, transpose, turn, unit } from './sling/hand.js';
import { ARM, LEG, reachLimb } from './sling/reach.js';
import { createSitting } from './sitting.js';

/**
 * Somebody in a truck's cab, or on a chair, a bench or anything else with a seat (seat.js): what `man.sitAt(semi)` and `man.sitAt(seat)` do (vehicles/semi.js). Like the drummer, it works from a figure's skeleton and the
 * surfaces of its skin and clothes alone. The seat is slid and set to the length of the legs; the driver's hands go with the wheel, one
 * letting go to take it again higher up as it is turned on, the right foot is on the throttle or the brake, and the head looks where the
 * truck is going. A passenger's hands lie on the knees. With people in it who are drawn in one style, the truck is drawn in it too. Any clip can be played; a wave takes its hand off the wheel.
 */
const SIDES = ['L', 'R'], sideways = { L: 1, R: -1 };
/** How far a seat gives, and its back (m), how far round its middle it bears (m), and how far a leg and an arm are let out, of their whole length. */
const GIVE = 0.018, SOFT = 0.02, ROUND = 0.12, LEGS = 0.93, ARMS = 0.95;
/** Where on the wheel each hand is, from its top; how far the wheel turns between one new hold and the next, and how much of that a hand takes over it. */
const HOLD = 1.2, ROUNDS = 1.4, OVER = 0.3;
/** How far back a hand goes before it takes a new hold: never both at once. */
const FROM = { L: -0.3, R: -0.8 };
/** How far the driver leans back in the seat. */
const RECLINE = 0.13;
const round = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** How far round with the wheel, turned `by`, hand `S` is, and how far off it (0 to 1). */
export function holdOf(S, by) {
  const from = FROM[S], u = (((by - from) % ROUNDS) + ROUNDS) % ROUNDS, held = ROUNDS - OVER;
  if (u <= held) return { round: from + u, off: 0 };
  const t = (u - held) / OVER;
  return { round: from + held * (1 - round(t)), off: Math.sin(Math.PI * t) };
}

export function createDriver(GFX, { skeleton, root, parent, surfaces, art = () => null }) {
  const sitting = createSitting(GFX, { skeleton, root, parent, surfaces }), { pivot } = sitting;
  let at = null, me = null, fit = null, lastOn = null, frozenOn = null, foot = 0;

  /** The hips `height` up and `ahead` of the middle of the seat's place. */
  function seated(F, { height, ahead }) {
    const base = F.point([0, height, ahead]), hips = pivot('hips'), bone = skeleton.bone('hips');
    sitting.turn('root', 0, 0, 0);
    skeleton.bone('root').move.fill?.(0);
    sitting.turn('hips', -RECLINE, 0, 0);
    [base[0] - hips[0], base[1] - hips[1], base[2] - pivot('thighL')[2]].forEach((v, i) => { bone.move[i] = v; });
    skeleton.compute();
  }
  /** A sole on the face of a pedal pressed `down` (0 to 1), its heel on the floor: { heel, along, up }. */
  function onPedal({ at: face, lean, hinge, turns }, down) {
    const by = turns * down, R = turn([1, 0, 0], by), p = hinge ? add(hinge, applied(R, sub(face, hinge))) : face, a = Math.max(0.2, lean + by);
    const along = [0, Math.cos(a), Math.sin(a)];
    return { heel: sub(p, scaled(along, Math.max(0, p[1] - 0.012) / along[1])), along, up: [0, Math.sin(a), -Math.cos(a)] };
  }
  /** Where the sole of side `S` is: { heel, along, up }. */
  function soleOf(F, S) {
    const { pedals, now } = at.seat;
    if (!pedals) {
      const leg = sitting.limbs.legs[S], hip = F.back(skeleton.point(`thigh${S}`, pivot(`thigh${S}`)));
      return { heel: [hip[0] + sideways[S] * 0.03, 0.012, hip[2] + (leg.upper / F.k) * 1.02], along: [sideways[S] * 0.10, 0, 1], up: [0, 1, 0] };
    }
    if (S === 'L') return onPedal(pedals.rest, 0);
    const gas = onPedal(pedals.throttle, now.throttle), brake = onPedal(pedals.brake, now.brake), t = round(foot), mixed = blend(gas.heel, brake.heel, t);
    return { heel: add(mixed, [0, 0.03 * Math.sin(Math.PI * t), -0.03 * Math.sin(Math.PI * t)]), along: unit(blend(gas.along, brake.along, t)), up: unit(blend(gas.up, brake.up, t)) };
  }
  function footed(F) {
    for (const S of SIDES) {
      const { heel, along, up } = soleOf(F, S), sole = sitting.soles[S], a = F.dir(along), u0 = F.dir(up), u = unit(sub(u0, scaled(a, dot(u0, a))));
      const R = mul(basis(cross(u, a), u, a), transpose(sole.axes));
      reachLimb(skeleton, sitting.limbs.legs[S], { R, p: sub(F.point(heel), applied(R, sole.heel)) }, { kind: LEG, pole: F.dir([sideways[S] * 0.18, 1, 0.3]) });
    }
  }
  /** How far what is behind the hips goes past them, standing. */
  function behind() {
    const low = pivot('thighL')[1], tall = pivot('neck')[1], z = pivot('thighL')[2], names = skeleton.names, all = [];
    for (const { position: P, skinIndex: I, skinWeight: W, index } of surfaces().filter((s) => s?.position)) {
      for (const v of new Set(index)) {
        const y = P[v * 3 + 1];
        if (y < low || y > low + 0.12 * tall) continue;
        let trunk = 0;
        for (let k = 0; k < 4; k++) if (/^(hips|spine)$/.test(names[I[v * 4 + k]])) trunk += W[v * 4 + k];
        if (trunk > 0.7) all.push(z - P[v * 3 + 2]);
      }
    }
    return all.length ? clamp(all.reduce((a, b) => Math.max(a, b), 0), 0.05 * tall, 0.16 * tall) : 0.09 * tall;
  }
  /** Finds how somebody sits in this seat, and sets it for them, once. */
  function settle(F) {
    const { seat } = at, key = F.k.toFixed(4);
    if (fit?.seat === seat && fit.key === key) return;
    const { goes, back } = seat, leg = sitting.limbs.legs.R, deep = behind() / F.k, long = (leg.upper + leg.lower) / F.k;
    let slide = 0, raise = 0, high = 0.095;
    fit = { seat, key, sit: null, grips: {} };
    for (let i = 0; i < 5; i++) {
      seat.adjust(slide, raise);
      const height = seat.top + high, ahead = seat.slide + back.z - (high - back.y) * Math.tan(back.lean) + deep - SOFT;
      fit.sit = { height, ahead };
      seated(F, fit.sit);
      footed(F);
      let clear = Infinity, over = -Infinity;
      sitting.under((x, y, z) => { const p = F.back([x, y, z]); if (Math.hypot(p[0], p[2] - ahead - 0.02) < ROUND) clear = Math.min(clear, p[1] - seat.top); });
      if (Number.isFinite(clear)) high -= clear + GIVE;
      if (!seat.wheel) continue;
      // The thighs under the wheel, as low as the seat goes; and as near as the leg on the throttle needs.
      const { at: w, way, r } = seat.wheel, low = [w[1] - r * Math.hypot(way[2]) - 0.03, w[2] - r * way[1]];
      for (const S of SIDES) sitting.under((x, y, z) => { const p = F.back([x, y, z]); if (Math.abs(p[2] - low[1]) < 0.05) over = Math.max(over, p[1] - low[0]); }, S);
      if (Number.isFinite(over)) raise = clamp(raise - over, goes.raise[0], 0);
      const hip = F.back(skeleton.point('thighR', pivot('thighR'))), { heel, up } = soleOf(F, 'R'), ankle = add(heel, scaled(up, (pivot('footR')[1] - sitting.soles.R.low) / F.k)), drop = ankle[1] - hip[1];
      slide = clamp(slide + (ankle[2] - Math.sqrt(Math.max(0, (long * LEGS) ** 2 - drop * drop))) - hip[2], ...goes.slide);
    }
    // (Once more, with the seat where it has come to.)
    seat.adjust(slide, raise);
    fit.sit = { height: seat.top + high, ahead: seat.slide + back.z - (high - back.y) * Math.tan(back.lean) + deep - SOFT };
  }

  const gripped = (S, r) => (fit.grips[S] ??= clasp(sitting.limbs.hands[S], r));
  /** Where hand `S` goes round the wheel. */
  function handed(F, S) {
    const { wheel, now } = at.seat, m = sideways[S], { round: by, off } = holdOf(S, now.turn), a = m * HOLD + by, n = wheel.way, x = [1, 0, 0], y = cross(x, n);
    const out = add(scaled(x, Math.sin(a)), scaled(y, Math.cos(a))), rim = add(wheel.at, add(scaled(out, wheel.r + 0.03 * off), scaled(n, 0.045 * off)));
    const way = F.dir(scaled(sub(scaled(x, Math.cos(a)), scaled(y, Math.sin(a))), -m)), spot = F.point(rim), c = gripped(S, wheel.thick * F.k), hand = sitting.limbs.hands[S];
    const trunk = mat(skeleton, `clavicle${S}`), shoulder = applied(trunk.R, hand.shoulder, trunk.p), elbow = add(blend(shoulder, spot, 0.42), F.dir([m * 0.5, -1, 0]).map((v) => v * 0.15 * F.k));
    // The fingers go on over the rim the way the forearm comes, and in toward the middle.
    const line = add(unit(sub(spot, elbow)), scaled(F.dir(out), -0.35)), along = unit(sub(line, scaled(way, dot(line, way)))), third = scaled(along, -m), palm = cross(way, third);
    const R = mul(basis(way, palm, cross(palm, way)), transpose(c.frame));
    return { hand, c, to: { R, p: sub(spot, applied(R, c.at)) } };
  }
  /** Where hand `S` lies on its own thigh. */
  function resting(F, S) {
    const hand = sitting.limbs.hands[S], m = sideways[S], hip = skeleton.point(`thigh${S}`, pivot(`thigh${S}`)), knee = skeleton.point(`shin${S}`, pivot(`shin${S}`)), up = F.dir([0, 1, 0]), over = blend(hip, knee, 0.80);
    let top = -Infinity;
    sitting.under((x, y, z) => { if (Math.hypot(x - over[0], z - over[2]) < 0.05 * F.k) top = Math.max(top, dot([x, y, z], up)); }, S);
    if (!Number.isFinite(top)) top = dot(over, up) + 0.07 * F.k;
    const { along, palm } = hand.axis, size = hand.upper / 0.27, thigh = unit(sub(knee, hip)), n = unit(sub(up, scaled(thigh, dot(up, thigh)))), ahead = unit(add(thigh, F.dir([-m * 0.25, 0, 0])));
    const way = unit(sub(ahead, scaled(n, dot(ahead, n)))), down = scaled(n, -1);
    const R = mul(basis(way, down, cross(way, down)), transpose(basis(along, palm, cross(along, palm)))), spot = add(over, scaled(up, top - dot(over, up) + 0.018 * size));
    return { hand, c: { bends: {} }, to: { R, p: sub(spot, applied(R, hand.root.index)) } };
  }

  /** Puts them in the seat as `state` has it: the skeleton posed by the clip, and worked out. */
  function pose(state = {}, held = {}) {
    if (!at) return;
    const { seat } = at, { now } = seat;
    if (sitting.measure()) fit = null;
    sitting.place(seat.group, 0, 0);
    const F = sitting.frame(seat.group), on = handsOn(state, held, frozenOn), busy = Math.max(on.L, on.R), place = seat.wheel ? handed : resting;
    foot = seat.pedals && now.brake > now.throttle ? Math.min(1, now.brake * 3) : 0;
    lastOn = on;
    const trunk = ['spine', 'chest', 'neck', 'head'].map((n) => skeleton.bone(n).rot), own = trunk.map((r) => r.slice()), keep = foot;
    if (!fit) { foot = 0; settle(F); foot = keep; } else settle(F);
    const look = seat.wheel ? clamp(now.steer * 1.1, -0.55, 0.55) + (now.speed < -0.05 ? 0.55 : 0) : 0;
    let lean = 0, yaw = 0;
    const bend = () => {
      // (Sitting back, what the clip does with the trunk is less of it; the head is kept up, and looks where they are going.)
      const share = [0.6, 0.4, -0.5, -0.5];
      trunk.forEach((r, i) => { for (let a = 0; a < 3; a++) r[a] = own[i][a] * (i > 1 ? 1 - 0.4 * busy : 1 - 0.8 * busy); r[0] += lean * share[i] + (i > 1 ? RECLINE * 0.4 : 0); });
      trunk[0][1] += yaw * 0.5; trunk[1][1] += yaw * 0.5; trunk[2][1] += look * 0.4 - yaw * 0.4; trunk[3][1] += look * 0.6 - yaw * 0.4;
    };
    bend();
    seated(F, fit.sit);
    footed(F);
    // Leaned as far as the farther hand needs, and turned to bring that shoulder to it.
    for (let i = 0; i < 6; i++) {
      let short = 0, side = 0;
      for (const S of SIDES) {
        if (!(on[S] > 0)) continue;
        const { hand, to } = place(F, S), c = mat(skeleton, `clavicle${S}`), s = Math.hypot(...sub(applied(to.R, hand.wrist, to.p), applied(c.R, hand.shoulder, c.p))) / (hand.upper + hand.lower) - ARMS;
        if (s > short) { short = s; side = sideways[S]; }
      }
      if (short <= 1e-3 || lean > 0.7) break;
      lean += Math.min(short * 0.95, 0.3) * busy;
      yaw += -side * Math.min(short, 0.2) * 0.8 * busy;
      bend();
      skeleton.compute();
    }
    for (const S of SIDES) {
      if (!(on[S] > 0)) continue;
      const { hand, c, to } = place(F, S);
      reachLimb(skeleton, hand, to, { kind: ARM, bends: c.bends, pole: F.dir([sideways[S] * 0.55, -1, -0.15]), amount: on[S] });
    }
    skeleton.compute();
  }

  /** Gets out: onto the road by the door, facing the way the truck does. */
  function off() {
    if (!at) return null;
    const { seat } = at;
    at = null; fit = null;
    sitting.place(seat.group, seat.out[0], seat.out[2]);
    // (Level, and on what the truck stands on.)
    const e = new GFX.Euler().setFromQuaternion(root.quaternion, 'YXZ'), down = new GFX.Vector3(...seat.out).applyMatrix4(seat.group.matrixWorld);
    if (root.parent) root.parent.worldToLocal(down);
    root.position.copy(down);
    root.rotation.set(0, e.y, 0);
    seat.leave(me);
    return seat;
  }
  return {
    get seat() { return at?.seat ?? null; },
    /** The truck, if it is this figure's to draw in its own style: whoever got in first, and only while everybody in it is drawn the same way. */
    get objects() { return at?.seat.drawnBy(me) ? [at.seat.truck] : []; },
    /** Sits in `seat`; `left` is called if somebody else takes it. */
    sit(seat, left = () => {}) {
      if (at?.seat === seat) return;
      off();
      at = { seat };
      fit = null;
      seat.take(me = { art, left() { off(); left(); }, redraw: left });
    },
    off,
    pose,
    /** Keeps what the hands are doing now, to crossfade from (`from: 'frozen'`). */
    freeze() { frozenOn = lastOn; },
  };
}

/** The seat that `thing` is (a truck's, or one on furniture: seat.js), or its driver's if it is a truck (vehicles/semi.js), or null. */
export const cabSeat = (thing) => (thing?.kind === 'truck seat' || thing?.kind === 'seat' ? thing : thing?.seats?.driver?.kind === 'truck seat' ? thing.seats.driver : null);
