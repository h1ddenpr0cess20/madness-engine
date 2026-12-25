import { GROOVE } from '../instruments/drumkit/groove.js';
import { TEMPO } from './human/motion.js';
import { handsOn, playing } from './sling.js';
import { add, applied, basis, clamp, cross, dot, gripRound, handOf, mat, mul, scaled, sub, transpose, unit } from './sling/hand.js';
import { ARM, LEG, legOf, reachLimb } from './sling/reach.js';

/**
 * Somebody at a drum kit: what `man.sitAt(kit)` does. Like the sling, it works from a figure's skeleton and the surfaces of its skin
 * and clothes alone. He is put on the kit's throne, which is set to the length of his legs, his feet on the pedals and a stick in
 * each hand; `play` plays `state.groove` (instruments/drumkit/groove.js's `createGroove`, or its own GROOVE if none is given). The kit is worked by him: its pedals go down under his feet.
 */
const PEDAL = { L: 'hihat', R: 'kick' }, SIDES = ['L', 'R'], sideways = { L: 1, R: -1 };
/** How a stick lies in the hand: turned this far from the fingers toward the thumb, and how far off the forearm's line it points inward. */
const SLANT = 1.05, INWARD = 0.52;
/** Where the sticks wait on the snare, in shares of its radius: across, and toward the player. */
const WAIT = { L: [0.34, 0.1], R: [-0.34, 0.1] };

const round = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** The longest a stick is on its way up off a hit, and down into the next (beats): with longer between them than that, it waits up there. */
const RISE = 1, WHIP = 0.76;
/** How far up a stick is between two hits, 0 to 1, `since` one and `until` the next: thrown up off the first, and whipped down into the next. */
const flight = (since, until) => {
  const whole = since + until, whip = Math.min(WHIP, whole * 0.38);
  return round(since / Math.min(RISE, whole * 0.5)) * (until < whip ? 1 - (1 - until / whip) ** 2 : 1);
};

export function createDrummer(GFX, { skeleton, root, parent, surfaces }) {
  let at = null, fit = null, limbs = null, seen = null, lastOn = null, frozenOn = null, lastPlay = 0, frozenPlay = 0;
  const pivot = (n) => skeleton.pivots[skeleton.index.get(n)];
  const M = new GFX.Matrix4(), N = new GFX.Matrix4(), one = new GFX.Vector3(1, 1, 1);

  /** Puts him on the throne wherever the kit is now. */
  function place() {
    const { kit } = at, [x, , z] = kit.station.seat;
    kit.group.updateWorldMatrix(true, false);
    N.makeTranslation(x, 0, z);
    M.multiplyMatrices(kit.group.matrixWorld, N);
    if (root.parent) { root.parent.updateWorldMatrix(true, false); M.premultiply(N.copy(root.parent.matrixWorld).invert()); }
    M.decompose(root.position, root.quaternion, one);
    root.updateMatrix();
    root.updateWorldMatrix(true, false);
    if (parent !== root) { parent.updateMatrix(); parent.updateWorldMatrix(false, false); }
  }
  /** The kit's frame as the skeleton has it: { point, dir, k (how many of the skeleton's units to one of the kit's) }. */
  function frame() {
    const e = M.copy(parent.matrixWorld).invert().multiply(at.kit.group.matrixWorld).elements, k = Math.hypot(e[0], e[1], e[2]);
    const point = ([x, y, z]) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    const dir = ([x, y, z]) => unit([e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z]);
    return { k, point, dir };
  }

  /** The points of him that the seat and the pedals bear: his seat (posed with the skeleton) and his soles (at rest). */
  function measure() {
    const now = surfaces().filter((s) => s?.position);
    if (seen && now.length === seen.length && now.every((s, i) => s.version === seen[i].version && s.position === seen[i].position && s.index === seen[i].index)) return;
    seen = now;
    const names = skeleton.names, SEAT = new Set(['hips', 'thighL', 'thighR']), hip = pivot('thighL')[1], knee = pivot('shinL')[1], tall = pivot('neck')[1];
    const soles = Object.fromEntries(SIDES.map((S) => [S, { low: Infinity, back: Infinity }])), rest = [], bones = [], weights = [];
    for (const { position: P, skinIndex: I, skinWeight: W, index } of now) {
      for (const v of new Set(index)) {
        let seat = 0;
        const foot = { L: 0, R: 0 };
        for (let k = 0; k < 4; k++) {
          const n = names[I[v * 4 + k]], w = W[v * 4 + k];
          if (SEAT.has(n)) seat += w;
          if (n.startsWith('foot') || n.startsWith('toes')) foot[n.slice(-1)] += w;
        }
        const y = P[v * 3 + 1];
        for (const S of SIDES) if (foot[S] > 0.6) { soles[S].low = Math.min(soles[S].low, y); soles[S].back = Math.min(soles[S].back, P[v * 3 + 2]); }
        if (seat < 0.8 || y > hip + 0.05 * tall || y < (hip + knee) / 2) continue;
        rest.push(P[v * 3], y, P[v * 3 + 2]);
        for (let k = 0; k < 4; k++) { bones.push(I[v * 4 + k]); weights.push(W[v * 4 + k]); }
      }
    }
    limbs = { hands: { L: handOf(skeleton, 'L'), R: handOf(skeleton, 'R') }, legs: { L: legOf(skeleton, 'L'), R: legOf(skeleton, 'R') } };
    for (const S of SIDES) {
      const s = soles[S], ankle = pivot(`foot${S}`);
      if (!Number.isFinite(s.low)) Object.assign(s, { low: ankle[1] - 0.05 * tall, back: ankle[2] - 0.03 * tall });
      const toe = skeleton.index.has(`toes${S}`) ? pivot(`toes${S}`) : add(ankle, [0, 0, 0.1]), way = unit([toe[0] - ankle[0], 0, toe[2] - ankle[2]]);
      Object.assign(s, { heel: [ankle[0] - way[0] * (ankle[2] - s.back), s.low, s.back], axes: basis(cross([0, 1, 0], way), [0, 1, 0], way) });
    }
    fit = { soles, rest, bones, weights, seat: null };
  }
  /** How low he comes, over the seat (`radius` across), as the skeleton is now. */
  function lowest(radius) {
    const { rest: P, bones, weights } = fit, B = skeleton.matrices;
    let low = Infinity;
    for (let v = 0; v < P.length / 3; v++) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 4; k++) {
        const w = weights[v * 4 + k], o = bones[v * 4 + k] * 12, a = P[v * 3], b = P[v * 3 + 1], c = P[v * 3 + 2];
        if (w <= 0) continue;
        x += w * (B[o] * a + B[o + 1] * b + B[o + 2] * c + B[o + 3]); y += w * (B[o + 4] * a + B[o + 5] * b + B[o + 6] * c + B[o + 7]); z += w * (B[o + 8] * a + B[o + 9] * b + B[o + 10] * c + B[o + 11]);
      }
      if (y < low && Math.hypot(x, z) < radius) low = y;
    }
    return low;
  }

  /** His hips `height` up over the throne, and each foot on its pedal. */
  function seated(F, height) {
    const hips = pivot('hips'), pose_ = skeleton.bone('hips'), base = F.point([at.kit.station.seat[0], 0, at.kit.station.seat[2]]);
    const set = (n, x, y, z) => { const r = skeleton.bone(n).rot; r[0] = x; r[1] = y; r[2] = z; };
    set('root', 0, 0, 0); skeleton.bone('root').move.fill?.(0);
    set('hips', 0.04, 0, 0);
    // (His hip joints a little forward of the middle of the seat.)
    [base[0] - hips[0], height - hips[1], base[2] + 0.02 * F.k - pivot('thighL')[2]].forEach((v, i) => { pose_.move[i] = v; });
    skeleton.compute();
    for (const S of SIDES) {
      const p = at.kit.station.pedal(PEDAL[S]), sole = fit.soles[S], along = F.dir(p.along), up = F.dir(p.up), side = cross(up, along);
      const R = mul(basis(side, up, along), transpose(sole.axes)), heel = F.point(p.at.map((v, i) => v - p.along[i] * 0.022 + p.up[i] * 0.002));
      reachLimb(skeleton, limbs.legs[S], { R, p: sub(heel, applied(R, sole.heel)) }, { kind: LEG, pole: [sideways[S] * 0.42, 1, 0.5] });
    }
  }
  /** Finds how high the throne is to be for him, and how high his hips are on it, once for each kit. */
  function settle(F) {
    if (fit.seat && fit.kit === at.kit && fit.k === F.k) return;
    const { station } = at.kit, leg = limbs.legs.L, floor = F.point([0, 0, 0])[1], squash = 0.02 * F.k;
    // The knees a little lower than the hips.
    let height = floor + leg.lower + (pivot('footL')[1] - fit.soles.L.low) + 0.105 * F.k;
    seated(F, height);
    const under = height - lowest(station.radius * 0.8 * F.k);
    at.kit.setSeat((height - under + squash - floor) / F.k);
    // (A throne goes only so high and so low.)
    for (let i = 0; i < 3; i++) {
      height = F.point([0, at.kit.station.seat[1], 0])[1] - squash + (skeleton.point('hips', pivot('hips'))[1] - lowest(station.radius * 0.8 * F.k));
      seated(F, height);
    }
    Object.assign(fit, { seat: height, kit: at.kit, k: F.k });
  }

  /** The stick in hand `S` and the fingers round it, in the hand's rest frame: { at, dir, bends }. */
  function gripped(S) {
    const hand = limbs.hands[S];
    if (hand.stick) return hand.stick;
    hand.stick = gripRound(hand, at.kit.station.stick.radius * frame().k, SLANT);
    return hand.stick;
  }

  /** Hand `S` with its stick landing on `spot` ({ at, up }, in the kit's frame), as { tip, way (the stick's, level), up }. */
  function landing(S, spot, lean) {
    const m = sideways[S], [sx, , sz] = at.kit.station.seat;
    // The line of his forearm: from where the elbow is carried, out from his side.
    const from = [sx + m * 0.27, 0, sz + 0.1], reach = Math.atan2(spot.at[0] - from[0], spot.at[2] - from[2]), way = reach - m * INWARD * lean;
    return { tip: spot.at, yaw: way, up: spot.up };
  }
  /** What side `S` is doing at `beat`: { grip (where the stick is held), dir (its way, butt to tip) }, `play` of the way from waiting to playing. */
  function stroke(S, beat, play, time, groove) {
    const { station } = at.kit, { struck, stick } = station, snare = struck.snare, waiting = WAIT[S];
    const stand = (tip, yaw, pitch, up, lift) => {
      const dir = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      return { grip: tip.map((v, i) => v - dir[i] * stick.hold + up[i] * lift), dir };
    };
    const still = landing(S, { at: [snare.at[0] + waiting[0] * snare.r, snare.at[1], snare.at[2] - waiting[1] * snare.r], up: snare.up }, 1.25);
    const wait = stand(still.tip, still.yaw, 0.2, still.up, 0.0055 + 0.0012 * Math.sin(time * 1.7 + (S === 'L' ? 1 : 0)));
    const near = play > 0 ? groove.around(groove.limbs[S], beat) : null;
    // (A hand with nothing to play waits through it.)
    if (!near) return wait;
    const { last, next, since, until } = near, whole = since + until, x = since / whole;
    const a = landing(S, struck[last.on], 1), b = landing(S, struck[next.on], 1), over = round((x - 0.12) / 0.74), h = flight(since, until);
    const wide = clamp(whole / 0.9), throw_ = (0.3 + 0.7 * next.force) * (0.35 + 0.65 * wide), far = Math.hypot(...sub(b.tip, a.tip));
    // The hand rises a little and the wrist does the rest; going from one to another it goes over whatever is between.
    const lift = h * (0.03 + 0.075 * throw_ + 0.16 * far), pitch = 0.17 - h * (0.32 + 0.62 * throw_);
    const grips = [a, b].map((l) => stand(l.tip, l.yaw, 0.17, l.up, 0.0045));
    const yaw = a.yaw + (b.yaw - a.yaw) * over, dir = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const hit = { grip: add(blend(grips[0].grip, grips[1].grip, over), [0, lift, 0]), dir };
    return play >= 1 ? hit : { grip: blend(wait.grip, hit.grip, play), dir: unit(blend(wait.dir, hit.dir, play)) };
  }

  /** `stroke`, on the way from what was played before: `leaving` is { groove, mix, beat }, `mix` of the way over to this one, and where in it he is if not `beat`. */
  function going(S, beat, play, time, groove, leaving) {
    const to = stroke(S, beat, play, time, groove), mix = leaving ? round(leaving.mix) : 1;
    if (mix >= 1) return to;
    const from = stroke(S, leaving.beat ?? beat, play, time, leaving.groove);
    return { grip: blend(from.grip, to.grip, mix), dir: unit(blend(from.dir, to.dir, mix)) };
  }

  /** Sits him at the kit as `state` has it: his skeleton posed by the clip, and worked out. */
  function pose(state = {}, held = {}) {
    if (!at) return;
    measure();
    place();
    const F = frame(), { kit } = at, time = (state.time ?? 0) + (state.seed ?? 0), beat = time * TEMPO, groove = state.groove ?? GROOVE;
    const on = handsOn(state, held, frozenOn), mix = state.from ? clamp(state.mix ?? 1) : 1;
    const was = state.from === 'frozen' ? frozenPlay : playing(state.from) ? 1 : 0, play = (playing(state) ? 1 : 0) * mix + was * (1 - mix);
    lastOn = on; lastPlay = play;
    kit.pose({ clip: play > 0 ? 'play' : 'idle', time, amount: play, groove });
    settle(F);

    const strokes = Object.fromEntries(SIDES.map((S) => [S, going(S, beat, play, time, groove, state.leaving)])), busy = Math.max(on.L, on.R);
    // What the clip does with his trunk he does less of, sitting; and he leans and turns to what he is playing.
    const trunk = ['spine', 'chest', 'neck', 'head'].map((n) => skeleton.bone(n).rot), nod = play * 0.05 * Math.cos(beat * 2 * Math.PI);
    for (const r of trunk) for (let i = 0; i < 3; i++) r[i] *= 1 - 0.6 * busy;
    const middle = (strokes.L.grip[0] + strokes.R.grip[0]) / 2 - kit.station.seat[0];
    const lean = (more, yaw) => { trunk[0][0] += 0.07 * busy + more * 0.6; trunk[1][0] += 0.05 * busy + more * 0.4; trunk[0][1] += yaw * 0.5; trunk[1][1] += yaw * 0.5; };
    const turned = clamp(middle * 0.9, -0.45, 0.45) * busy;
    lean(0, turned);
    trunk[2][0] += (0.06 + nod) * busy; trunk[3][0] += (0.12 + nod) * busy; trunk[3][1] += -turned * 0.5;
    seated(F, fit.seat);

    const hands = {};
    for (const S of SIDES) {
      if (!(on[S] > 0)) continue;
      const hand = limbs.hands[S], g = gripped(S), dir = F.dir(strokes[S].dir), m = sideways[S];
      // The palm down, and in a little toward the other hand's.
      const face = add([0, -1, 0], [-m * 0.42, 0, 0]), palm = unit(sub(face, scaled(dir, dot(face, dir))));
      const R = mul(basis(dir, palm, cross(palm, dir)), transpose(g.frame));
      hands[S] = { hand, g, to: { R, p: sub(F.point(strokes[S].grip), applied(R, g.at)) } };
    }
    // As far forward as the farther hand needs him, and turned to bring that shoulder to it.
    for (let i = 0; i < 3; i++) {
      let short = 0, side = 0;
      for (const [S, { hand, to }] of Object.entries(hands)) {
        const c = mat(skeleton, `clavicle${S}`), s = Math.hypot(...sub(applied(to.R, hand.wrist, to.p), applied(c.R, hand.shoulder, c.p))) / (hand.upper + hand.lower) - 0.93;
        if (s > short) { short = s; side = sideways[S]; }
      }
      if (short <= 0) break;
      lean(short * 0.62 * busy, -side * short * 1.1 * busy);
      skeleton.compute();
    }
    for (const [S, { g, to }] of Object.entries(hands)) reachLimb(skeleton, limbs.hands[S], to, { kind: ARM, bends: g.bends, pole: [sideways[S] * 0.62, -1, -0.25], amount: on[S] });
    skeleton.compute();
    for (const S of SIDES) {
      const stick = kit.station.sticks[S];
      stick.visible = !held[S];
      if (!stick.visible) continue;
      const H = mat(skeleton, `hand${S}`), g = gripped(S), d = applied(H.R, g.dir), p = add(applied(H.R, g.at, H.p), scaled(d, kit.station.stick.hold * F.k));
      const x = unit(cross([0.3, 1, 0.2], d)), y = cross(d, x), k = F.k;
      stick.matrix.set(x[0] * k, y[0] * k, d[0] * k, p[0], x[1] * k, y[1] * k, d[1] * k, p[1], x[2] * k, y[2] * k, d[2] * k, p[2], 0, 0, 0, 1);
      stick.matrixWorldNeedsUpdate = true;
    }
  }

  /** Gets him up, and puts him back where he was. */
  function up() {
    if (!at) return null;
    const { kit, was } = at;
    at = null;
    root.position.copy(was.position);
    root.quaternion.copy(was.quaternion);
    for (const stick of Object.values(kit.station.sticks)) { parent.remove(stick); stick.visible = true; }
    kit.station.leave();
    kit.pose({ clip: 'idle' });
    return kit;
  }
  return {
    get kit() { return at?.kit ?? null; },
    get objects() { return at ? [at.kit.group, ...Object.values(at.kit.station.sticks)] : []; },
    sit(kit, left = () => {}) {
      if (at?.kit === kit) return;
      up();
      kit.station.take(() => { up(); left(); });
      at = { kit, was: { position: root.position.clone(), quaternion: root.quaternion.clone() } };
      for (const stick of Object.values(kit.station.sticks)) { stick.matrixAutoUpdate = false; parent.add(stick); }
      if (limbs) for (const hand of Object.values(limbs.hands)) hand.stick = null;
      if (fit) fit.seat = null;
    },
    up,
    pose,
    /** Keeps what his hands are doing now, to crossfade from (`from: 'frozen'`). */
    freeze() { frozenOn = lastOn; frozenPlay = lastPlay; },
  };
}

/** Whether `thing` is a drum kit to sit down at. */
export const isDrumKit = (thing) => Boolean(thing && typeof thing === 'object' && thing.kind === 'drum kit' && thing.station);
