import { handsOn } from './sling.js';
import { add, applied, basis, clamp, clasp, cross, dot, mat, mul, scaled, sub, transpose, turn, unit } from './sling/hand.js';
import { ARM, LEG, reachLimb } from './sling/reach.js';
import { createSitting } from './sitting.js';

/**
 * Somebody on a motorcycle: what `man.ride(bike)` does. Like the drummer, it works from a figure's skeleton and the surfaces of its skin and
 * clothes alone. The rider sits in the saddle as far forward as the length of the arms and legs needs, a hand round each grip wherever the
 * bars are turned, a foot on each board or peg, and the left one down on the road when the machine stops. Leaned over with it, the head
 * stays nearer to upright and looks into the turn. Any clip can be played; a wave takes its hand off the bars.
 */
const SIDES = ['L', 'R'], sideways = { L: 1, R: -1 };
/** How far the seat gives (m), and how far round its middle it bears (m). */
const GIVE = 0.014, ROUND = 0.10;
/** How much of its whole length an arm or a leg is let out to. */
const ARMS = 0.93, LEGS = 0.965;
const round = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function createRider(GFX, { skeleton, root, parent, surfaces, drawn = false }) {
  const sitting = createSitting(GFX, { skeleton, root, parent, surfaces }), { pivot } = sitting;
  let at = null, fit = null, lastOn = null, frozenOn = null;

  /** The hips `height` up and `slide` ahead of the low of the seat, tipped back by `tip`. */
  function seated(F, { height, slide, tip }) {
    const [x, , z] = at.bike.saddle.seat, base = F.point([x, 0, z + slide]), hips = pivot('hips'), pose_ = skeleton.bone('hips');
    sitting.turn('root', 0, 0, 0);
    skeleton.bone('root').move.fill?.(0);
    sitting.turn('hips', -tip, 0, 0);
    [base[0] - hips[0], height - hips[1], base[2] - 0.01 * F.k - pivot('thighL')[2]].forEach((v, i) => { pose_.move[i] = v; });
    skeleton.compute();
  }
  /** Where the sole of side `S` is to be: on its board or peg, or `down` (0 to 1) of the way to the road. */
  function soleOf(F, S, down) {
    const { saddle } = at.bike, m = sideways[S], rest = saddle.foot(S);
    let { heel, along, up } = rest;
    const size = (sitting.soles[S].front - sitting.soles[S].back) / F.k;
    // (A longer foot goes farther back: the toes are what there is room for.)
    heel = sub(heel, scaled(along, Math.max(0, size - saddle.room)));
    if (down > 0) {
      const hip = F.back(skeleton.point(`thigh${S}`, pivot(`thigh${S}`))), leg = sitting.limbs.legs[S], long = (leg.upper + leg.lower) / F.k;
      // As far out as stands clear of the machine, and near enough for the leg to be a little bent; on the toes, if it is short.
      const ground = saddle.ground(m * at.bike.saddle.stance[0], at.bike.saddle.stance[1]), ankle = (pivot(`foot${S}`)[1] - sitting.soles[S].low) / F.k, drop = Math.hypot(...sub(ground.at, hip));
      const short = clamp((drop - ankle * 0.7 - long * 0.985) / 0.12), toes = short * 0.95, c = Math.cos(toes), s = Math.sin(toes);
      const lie = unit(add([m * 0.16, 0, 1], [0, 0, 0])), n = ground.up, flat = unit(sub(lie, scaled(n, dot(lie, n))));
      const t = round(down), lifted = add(ground.at, scaled(n, s * size));
      heel = add(blend(heel, lifted, t), [m * 0.10 * Math.sin(Math.PI * t), 0.03 * Math.sin(Math.PI * t), 0]);
      along = unit(blend(along, add(scaled(flat, c), scaled(n, -s)), t));
      up = unit(blend(up, add(scaled(n, c), scaled(flat, s)), t));
    }
    return { heel, along, up };
  }
  /** The feet: `down`, how much of the left one is on the road. */
  function footed(F, down, which = SIDES) {
    for (const S of which) {
      const { heel, along, up } = soleOf(F, S, S === 'L' ? down : 0), sole = sitting.soles[S], a = F.dir(along), u0 = F.dir(up), u = unit(sub(u0, scaled(a, dot(u0, a))));
      const R = mul(basis(cross(u, a), u, a), transpose(sole.axes)), { knee } = at.bike.saddle, m = sideways[S], t = S === 'L' ? round(down) : 0, out = fit?.knees ? fit.knees[S][0] * (1 - t) + fit.knees[S][1] * t : knee[0];
      // The knees out round the tank; the one over a foot on the road, forward.
      reachLimb(skeleton, sitting.limbs.legs[S], { R, p: sub(F.point(heel), applied(R, sole.heel)) }, { kind: LEG, pole: F.dir([m * out, 1, knee[1] + 0.8 * t]) });
    }
  }

  /** The grip of side `S` in the skeleton's space: { at, way (toward the other hand) }. */
  const gripOf = (F, S) => { const g = at.bike.saddle.grip(S); return { at: F.point(g.at), way: scaled(F.dir(g.along), -1), r: g.r }; };
  /** Finds how this figure sits on this machine, once for each seat and set of bars. */
  function settle(F) {
    const { saddle } = at.bike, key = `${saddle.fit} ${F.k.toFixed(4)}`;
    if (fit?.bike === at.bike && fit.key === key) return;
    const { hands, legs } = sitting.limbs, leg = legs.L, arm = hands.L, [, low, z] = saddle.seat, tall = pivot('neck')[1] - pivot('hips')[1], tip = saddle.recline;
    // No farther forward than what is short of its reach needs: the feet from the hips, the hands from the shoulders with the trunk leaned a little.
    let best = null;
    const rest = saddle.foot('L'), heel = F.point(rest.heel), ankle = add(heel, scaled(F.dir(rest.up), pivot('footL')[1] - sitting.soles.L.low)), hand = F.point(saddle.grip('L').at);
    for (let slide = 0; slide <= saddle.ahead + 1e-6; slide += saddle.ahead / 6) {
      const hip = add(F.point([0, low + 0.10, z + slide]), [leg.shoulder[0], 0, 0]), neck = add(F.point([0, low + 0.10, z + slide]), [arm.shoulder[0], tall * 0.90, tall * 0.28]);
      const legs_ = Math.max(0, Math.hypot(...sub(ankle, hip)) / (leg.upper + leg.lower) - LEGS), arms = Math.max(0, Math.hypot(...sub(hand, neck)) / (arm.upper + arm.lower) - ARMS), cost = legs_ * 3 + arms + slide * 0.05;
      if (!best || cost < best.cost) best = { cost, slide };
    }
    const top = saddle.top(), tank = saddle.tank();
    /** The hips let down at `slide` until they bear on the seat, and how deep what is behind them goes into the rise of it then, and what is in front into the tank. */
    const sat = (slide) => {
      const seat = { height: F.point([0, low + 0.12, z])[1], slide, tip }, middle = z + slide;
      let behind = 0, ahead = 0;
      for (let i = 0; i < 4; i++) {
        seated(F, seat);
        footed(F, 0);
        let clear = Infinity;
        behind = ahead = 0;
        sitting.under((x, y, z_) => {
          const p = F.back([x, y, z_]), high = top(p[0], p[2]);
          if (!Number.isFinite(high)) return;
          if (Math.hypot(p[0], p[2] - middle + 0.02) < ROUND) clear = Math.min(clear, p[1] - high);
          else if (p[2] < middle) behind = Math.max(behind, high - p[1]);
        });
        // (With a couple of centimeters to spare: a hem swings.)
        sitting.under((x, y, z_) => { const p = F.back([x, y, z_]), deep = tank(p[0], p[2] + 0.025) - p[1]; if (deep < 0.12) ahead = Math.max(ahead, deep); }, 'front');
        if (!Number.isFinite(clear)) break;
        seat.height -= (clear + GIVE) * F.k;
      }
      return { seat, behind, ahead };
    };
    let { seat, behind, ahead } = sat(best.slide);
    for (let more = 0.02; behind > GIVE * 1.5 && more <= 0.03; more += 0.01) {
      const next = sat(best.slide + more);
      if (next.behind < behind && next.ahead < 0.004) ({ seat, behind, ahead } = next);
    }
    // (Somebody in a deal of padding, back from the tank.)
    for (let less = 0.015; ahead > 0.004 && less <= 0.06; less += 0.015) {
      const next = sat(best.slide - less);
      if (next.ahead < ahead) ({ seat, ahead } = next);
    }
    fit = { bike: at.bike, key, seat, grips: {}, knees: { L: [0, 0], R: [0, 0] } };
    // Each knee only as far out as takes that leg clear of the machine; the left one too with its foot on the road.
    seated(F, seat);
    for (const [S, down] of [['L', 0], ['R', 0], ['L', 1]]) {
      const side = saddle.side(S), m = sideways[S];
      let least = null;
      for (let out = saddle.knee[0] * (down ? 0.3 : 0.6); out < 2.6; out = out * 1.18 + 0.03) {
        fit.knees[S][down] = out;
        footed(F, down, [S]);
        let deep = 0;
        // (Not by the seat, where he sits on it.)
        sitting.under((x, y, z_) => { const p = F.back([x, y, z_]); if (p[1] < low - 0.04 || p[2] > z + seat.slide + 0.06) deep = Math.max(deep, side(p[1], p[2]) - m * p[0]); }, S);
        if (!least || deep < least.deep - 0.0015) least = { deep, out };
        if (deep < -0.004 || (deep <= 0 && out > 1)) break;
      }
      fit.knees[S][down] = least.out;
    }
  }
  const gripped = (S, r) => (fit.grips[S] ??= clasp(sitting.limbs.hands[S], r));

  /** Where hand `S` goes round its grip, the back of it in line with the forearm. */
  function handed(F, S) {
    const g = gripOf(F, S), c = gripped(S, g.r * F.k), hand = sitting.limbs.hands[S], m = sideways[S], trunk = mat(skeleton, `clavicle${S}`), shoulder = applied(trunk.R, hand.shoulder, trunk.p);
    const elbow = add(blend(shoulder, g.at, 0.45), [m * 0.10 * F.k, -0.16 * F.k, -0.03 * F.k]), arm = unit(sub(g.at, elbow)), up = F.dir([0, 1, 0]);
    // (The wrist a little up, over the grip.)
    const line = unit(add(arm, scaled(up, -0.10))), along = unit(sub(line, scaled(g.way, dot(line, g.way))));
    const third = scaled(along, -m), palm = cross(g.way, third);
    let R = mul(basis(g.way, palm, cross(palm, g.way)), transpose(c.frame));
    if (S === 'R') R = mul(turn(g.way, m * 0.3 * at.bike.saddle.throttle), R);
    return { hand, c, to: { R, p: sub(g.at, applied(R, c.at)) } };
  }

  /** Puts the rider in the saddle as `state` has it: the skeleton posed by the clip, and worked out. */
  function pose(state = {}, held = {}) {
    if (!at) return;
    const { bike } = at, { saddle } = bike;
    if (sitting.measure()) fit = null;
    sitting.place(bike.machine, 0, saddle.seat[2]);
    const F = sitting.frame(bike.machine), on = handsOn(state, held, frozenOn), busy = Math.max(on.L, on.R);
    lastOn = on;
    const trunk = ['spine', 'chest', 'neck', 'head'].map((n) => skeleton.bone(n).rot), own = trunk.map((r) => r.slice());
    settle(F);
    const fast = clamp(Math.abs(saddle.speed) / 45), over = saddle.lean * (1 - saddle.weight), into = clamp(saddle.turn * 0.5, -0.5, 0.5);
    let lean = saddle.recline * 0.7 + 0.03 + 0.14 * fast, yaw = saddle.steer * 0.22;
    const bend = () => {
      // What the clip does with the trunk is less of it, sitting: and the head is kept up, and looks where they are going.
      const share = [0.55, 0.45, -0.38, -0.42], keep = 1 - 0.7 * busy;
      trunk.forEach((r, i) => { for (let a = 0; a < 3; a++) r[a] = own[i][a] * (i > 1 ? 1 - 0.3 * busy : keep); r[0] += lean * share[i] + (i > 1 ? -saddle.recline * 0.12 : 0); });
      trunk[0][1] += yaw * 0.5; trunk[1][1] += yaw * 0.5; trunk[2][1] += into * 0.35 - yaw * 0.4; trunk[3][1] += into * 0.45 - yaw * 0.4;
      trunk[1][2] += over * 0.10; trunk[2][2] += over * 0.22; trunk[3][2] += over * 0.28;
    };
    bend();
    seated(F, fit.seat);
    // Leaned as far as the farther grip needs, and turned to bring that shoulder to it.
    for (let i = 0; i < 6; i++) {
      let short = 0, side = 0;
      for (const S of SIDES) {
        if (!(on[S] > 0)) continue;
        const { hand, to } = handed(F, S), c = mat(skeleton, `clavicle${S}`), s = Math.hypot(...sub(applied(to.R, hand.wrist, to.p), applied(c.R, hand.shoulder, c.p))) / (hand.upper + hand.lower) - ARMS;
        if (s > short) { short = s; side = sideways[S]; }
      }
      if (short <= 1e-3 || lean > 0.95) break;
      lean += Math.min(short * 0.95, 0.3) * busy;
      yaw += -side * Math.min(short, 0.2) * 0.8 * busy;
      bend();
      skeleton.compute();
    }
    footed(F, saddle.weight);
    for (const S of SIDES) {
      if (!(on[S] > 0)) continue;
      const { hand, c, to } = handed(F, S);
      reachLimb(skeleton, hand, to, { kind: ARM, bends: c.bends, pole: F.dir([sideways[S] * 0.75, -1, -0.35]), amount: on[S] });
    }
    skeleton.compute();
  }

  /** Gets off, back to where they were. */
  function off() {
    if (!at) return null;
    const { bike, was } = at;
    at = null; fit = null;
    root.position.copy(was.position);
    root.quaternion.copy(was.quaternion);
    bike.drawn?.(false);
    bike.saddle.leave();
    return bike;
  }
  return {
    get bike() { return at?.bike ?? null; },
    get air() {
      if (!at) return null;
      const { saddle, machine } = at.bike, F = sitting.frame(machine), high = saddle.over(), fast = clamp(Math.abs(saddle.speed) / 22), under = saddle.ground(0, -1), road = { at: F.point(under.at), up: F.dir(under.up) };
      return {
        amount: 0.05 + 0.5 * Math.sqrt(fast), gale: 0.25 + 3.4 * fast,
        over(x, z) {
          // (A little beyond its edges, for the cloth between its knots.)
          const p = F.back([x, 0, z]), lay = road.at[1] - (road.up[0] * (x - road.at[0]) + road.up[2] * (z - road.at[2])) / road.up[1];
          if (p[2] > saddle.seat[2] - 0.10) return lay;
          let y = -Infinity;
          for (const [a, b] of [[0, 0], [0.024, 0], [-0.024, 0], [0, 0.024], [0, -0.024]]) y = Math.max(y, high(p[0] + a, p[2] + b));
          return y > -1 ? Math.max(lay, F.point([p[0], y, p[2]])[1]) : lay;
        },
      };
    },
    /** Gets on `bike`; `left` is called if somebody else takes it. */
    ride(bike, left = () => {}) {
      if (at?.bike === bike) return;
      off();
      bike.saddle.take(root, () => { off(); left(); });
      at = { bike, was: { position: root.position.clone(), quaternion: root.quaternion.clone() } };
      fit = null;
      // (It is drawn as its rider is: shonen/held.js.)
      bike.drawn?.(drawn);
    },
    off,
    pose,
    /** Keeps what the hands are doing now, to crossfade from (`from: 'frozen'`). */
    freeze() { frozenOn = lastOn; },
  };
}

/** Whether `thing` is a motorcycle to get on (vehicles/motorcycles.js). */
export const isMotorcycle = (thing) => Boolean(thing && typeof thing === 'object' && thing.machine && thing.saddle?.grip);
