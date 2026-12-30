import { add, cross, lerp, mix, sub, unit } from '../athlete/body.js';
import { clamp, smooth } from '../athlete/cloth.js';
import { createBoth } from '../athlete/both.js';
import { createRoom } from '../athlete/room.js';
import { about, along, between, createLimbs, euler, frame, ofEuler, part, square, times, turn } from '../athlete/limbs.js';

/**
 * A football player and his football (props/football.js): how he carries it, and the plays he makes with it.
 *
 * The ball is what is placed; the hands are then put on it. Each hold says where the ball is and where on it each palm
 * goes, the arms are turned to bring the palms there, and every finger is closed until it meets the leather. So the
 * same grips fit either figure, any build and either hand. It all goes over whatever clip he is in: he can run, talk
 * or fall down with the ball tucked away.
 *
 * Everything here is in the skeleton's own frame: he faces +z, his left toward +x. `m` is a side: 1 left, −1 right.
 */

/** Ways to hold it: tucked under the arm, ready to pass in both hands, or by the laces in one, the arm swinging free. */
export const FOOTBALL_HOLDS = Object.freeze(['tuck', 'ready', 'grip']);

/**
 * The plays: how long each takes, the fraction of it at which the ball leaves the hand or comes to it, and how fast it is
 * going then (m/s, [toward his left, up, ahead]).
 */
export const FOOTBALL_PLAYS = Object.freeze({
  throw: Object.freeze({ seconds: 1.5, release: 0.5, velocity: Object.freeze([0, 3.4, 16]) }),
  catch: Object.freeze({ seconds: 1.5, catch: 0.42, velocity: Object.freeze([0, -2.6, -13]) }),
});
/** How fast a spiral turns, radians a second. */
const SPIN = 56;
const GRAVITY = 9.81;

/**
 * Where a palm goes on the ball, in its own frame (+z its nose, +y its laces): how far toward the nose, how far round
 * from the side the hand is on (up, toward the laces), and which way the fingers run, from straight round it (0) to
 * along it toward the nose (π/2). For the left hand; the right's is its mirror.
 */
const GRIPS = Object.freeze({
  // Behind the middle, the fingertips over the laces.
  pass: { z: 0, round: 0.1, run: 0.7 },
  // The other hand, against the far side of it.
  support: { z: 0.003, round: -0.1, run: 0.9 },
  // Over the nose, the forearm along the ball behind it.
  tuck: { z: 0.045, round: 0, run: 1.75 },
  // Either side of the near end of a ball coming in.
  catch: { z: -0.03, round: 0, run: 0.5 },
});
/** Where the ball is for each hold, from the shoulder (and the clothes: `out` or `ahead` of them), its nose and laces, and where the elbows point. */
const PLACES = Object.freeze({
  tuck: { out: 0.045, up: -0.178, ahead: 0.14, nose: [0, 0.24, 0.97], laces: [0.35, 0.8, -0.6], pole: [0.17, -0.38, -0.9] },
  ready: { out: 0.015, up: -0.06, ahead: 0.144, nose: [0.08, 0.06, 0.8], laces: [0, 1, -0.2], pole: [0.28, -0.92, -0.27], other: [0.44, -0.48, -0.76] },
  catch: { out: 0, up: -0.07, ahead: 0.298, pole: [0.4, -0.9, 0.06] },
});
/** How far the arm's own surface is from its bones: at the elbow, the wrist and the knuckles. */
const THICK = [0.05, 0.036, 0.034];

export function createBallHandling(GFX, { skeleton: k, body, girth, worn, grips = () => false }) {
  const limbs = createLimbs(k), { letter, id, pivot, hands, worldTurn, through, limb, curl, eased, stand } = limbs, room = createRoom(limbs, k, THICK, { measured: true });
  limbs.keepOut(room);
  const both = createBoth(k, room);
  let ball = null, how = 'tuck', hand = -1, frozen = null, shown = null, inHands = false;
  // ———————————————————————————————————————————————— the hands on the ball

  const size = () => 1 / body.scale.x;
  const radius = (z) => (ball ? ball.radiusAt(z / size()) : 0.085 * (1 - (z / 0.1413) ** 2) ** 0.72) * size();
  const LENGTH = 0.1413;
  /** How far outside the ball a point of its own frame is, nearly. */
  function outside(p) {
    const L = LENGTH * size(), z = clamp(p[2], -L * 0.985, L * 0.985), r = radius(z), slope = (radius(z + 1e-4) - radius(z - 1e-4)) / 2e-4;
    return (Math.hypot(p[0], p[1]) - r) / Math.hypot(1, slope) + Math.max(0, Math.abs(p[2]) - L);
  }
  /** Where the hand on side `m` is when it has the ball at { at, turn } by `grip`: { turn, wrist, rel } (rel: the ball in the hand's rest frame). */
  function handOn({ at, turn: B }, grip, m) {
    const s = size(), z = grip.z * s, r = radius(z), slope = (radius(z + 1e-4) - radius(z - 1e-4)) / 2e-4;
    const out = [m * Math.cos(grip.round), Math.sin(grip.round), 0], spot = [out[0] * r, out[1] * r, z], n = unit([out[0], out[1], -slope]);
    const palm = n.map((v) => -v), round = [-m * Math.sin(grip.round), Math.cos(grip.round), 0], run = square([0, 1, 2].map((i) => round[i] * Math.cos(grip.run) + (i === 2 ? Math.sin(grip.run) : 0)), n), rest = hands[m];
    // The hand's rest frame in the ball's, then in the world's.
    const inBall = between(rest.frame, frame(run, palm)), R = times(B, inBall), S = letter(m);
    const contact = add(at, turn(B, spot));
    return { turn: R, wrist: add(contact, turn(R, sub(pivot(`hand${S}`), rest.at))), spot, inBall };
  }

  /** Every finger's turns for a grip, closed joint by joint until each meets the ball. */
  const fits = new Map();
  function fingersOn(name, m) {
    const key = `${name}${m}${size().toFixed(4)}`;
    if (fits.has(key)) return fits.get(key);
    const { spot, inBall } = handOn({ at: [0, 0, 0], turn: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, GRIPS[name], m);
    const fit = curl(m, (p) => outside(add(turn(inBall, sub(p, hands[m].at)), spot)));
    fits.set(key, fit);
    return fit;
  }

  /** The ball moved out of what he wears by as far as the hands on it are in: `by`, [[grip, m], ...]. */
  function kept(place, by) {
    let { at } = place;
    for (let n = 0; n < 8; n++) {
      let worst = null;
      for (const [grip, m] of by) {
        const on = handOn({ at, turn: place.turn }, typeof grip === 'string' ? GRIPS[grip] : grip, m);
        for (const [p, r] of [[on.wrist, THICK[1]], [add(on.wrist, turn(on.turn, hands[m].run), 0.1), THICK[2]]]) { const o = room.into(p, r); if (o && o.deep > (worst?.deep ?? 0.001)) worst = o; }
      }
      if (!worst) break;
      at = add(at, worst.way, worst.deep);
    }
    return { at, turn: place.turn };
  }

  /** Puts the hand on side `m` on the ball, as much as `amount`, its elbow toward `pole`. Returns where the ball is in that hand, if the wrist would not go all the way. */
  function take(place, grip, m, pole, amount = 1, shape = GRIPS[grip]) {
    if (amount <= 0) return place;
    const S = letter(m), names = [`arm${S}`, `fore${S}`, `hand${S}`], fit = fingersOn(grip, m), on = handOn(place, shape, m);
    let held;
    const blade = `clavicle${S}`;
    eased([blade, ...names, ...Object.keys(fit)], amount, () => {
      // (Whatever the clip had that shoulder doing, it is done.)
      k.pose[id(blade)].rot.fill(0);
      k.computeBone(id(blade));
      held = limb(names, on.wrist, pole, on.turn, [0, 0, -1], m);
      for (const [name, e] of Object.entries(fit)) { const r = k.pose[id(name)].rot; [r[0], r[1], r[2]] = e; }
    });
    const H = times(held, [0, 1, 2].map((i) => on.inBall.map((axis) => axis[i])));
    return { at: add(add(on.wrist, turn(held, sub(hands[m].at, pivot(`hand${S}`)))), turn(H, on.spot), -1), turn: H };
  }
  // ———————————————————————————————————————————————— where the ball is

  /** The ball turned so its nose goes along `nose`, its laces up toward `laces`. */
  const aimed = (nose, laces) => { const z = unit(nose), y = square(laces, z); return [cross(y, z), y, z]; };
  const onChest = ({ at, turn: R }) => { const c = id('chest'); return { at: through(c, at), turn: times(worldTurn(c), R) }; };
  const shoulder = (m) => pivot(`arm${letter(m)}`);

  const mirrored = ([x, y, z], m) => [x * m, y, z];
  function tucked(m) {
    const A = shoulder(m), s = A[1] / 1.524, P = PLACES.tuck, y = A[1] + P.up * s;
    const out = Math.max(girth(y).side + P.out * size(), Math.abs(A[0]) + 0.01);
    return onChest({ at: [m * out, y, A[2] + P.ahead * s], turn: aimed(mirrored(P.nose, m), mirrored(P.laces, m)) });
  }
  function readied(m) {
    const A = shoulder(m), s = A[1] / 1.524, P = PLACES.ready, y = A[1] + P.up * s;
    return onChest({ at: [m * P.out, y, girth(y).front + P.ahead * s], turn: aimed(mirrored(P.nose, m), mirrored(P.laces, m)) });
  }
  // (The elbows' ways are the chest's: they go round with it.)
  const poles = Object.fromEntries([['tuck', PLACES.tuck, 'pole'], ['ready', PLACES.ready, 'pole'], ['other', PLACES.ready, 'other'], ['catch', PLACES.catch, 'pole']].map(([name, P, key]) => [name, (m) => turn(worldTurn(id('chest')), mirrored(P[key], m))]));

  function holding(m) {
    if (how === 'grip') {
      const S = letter(m), fit = fingersOn('pass', m), { spot, inBall } = handOn({ at: [0, 0, 0], turn: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, GRIPS.pass, m);
      for (const [name, e] of Object.entries(fit)) { const r = k.pose[id(name)].rot; [r[0], r[1], r[2]] = e; }
      const H = id(`hand${S}`), R = times(worldTurn(H), [0, 1, 2].map((i) => inBall.map((axis) => axis[i])));
      return { at: add(through(H, hands[m].at), turn(R, spot), -1), turn: R };
    }
    let place = how === 'tuck' ? kept(tucked(m), [['tuck', m]]) : kept(readied(m), [['pass', m], ['support', -m]]);
    // (Where the rest of an arm is still in him, bent over it as he may be, the ball goes further out, and is taken there.)
    for (let n = 0; ; n++) {
      const got = take(place, how === 'tuck' ? 'tuck' : 'pass', m, poles[how](m));
      if (how === 'ready') take(got, 'support', -m, poles.other(-m));
      k.compute();
      const o = (how === 'ready' ? [m, -m] : [m]).map(room.worst).reduce((p, q) => ((q?.deep ?? 0) > (p?.deep ?? 0) ? q : p));
      if (n >= 8 || !(o?.deep > 0.003)) return got;
      place = { at: add(place.at, o.way, o.deep * 0.8), turn: place.turn };
    }
  }

  // ———————————————————————————————————————————————— the plays

  // The throw, by a right-hander as he sees it: the ball from his shoulder ([out, up, ahead]), its nose, its laces, and the way the elbow points.
  const THROW = [
    [0.17, [0.15, -0.03, 0.05, 0.45, 0.35, 0.8, 0, 1, -0.3, 0.8, -0.8, -0.35]],
    [0.33, [0.13, 0.2, -0.13, 0.62, 0.3, 0.72, -0.2, 1, -0.3, 1, -0.25, -0.05]],
    [0.41, [0.14, 0.31, -0.04, 0.35, 0.25, 0.9, -0.1, 1, -0.25, 1, -0.2, 0.25]],
    [0.5, [0.07, 0.44, 0.27, 0.05, 0.22, 1, 0, 1, -0.2, 0.9, -0.3, 0.2]],
    [0.57, [0.02, 0.27, 0.45, 0.95, 0.25, 0.1, 0, 0.45, 0.9, 0.9, 0.1, 0.1]],
    [0.68, [-0.22, -0.2, 0.42, 0.45, 0.85, 0.3, -0.35, -0.5, 0.8, 0.8, 0.15, -0.1]],
    [0.86, [-0.2, -0.36, 0.26, 0.4, 0.8, 0.35, -0.35, -0.5, 0.8, 0.7, -0.4, -0.4]],
  ];

  function throwing(m, t) {
    const { release, seconds, velocity } = FOOTBALL_PLAYS.throw;
    const one = (keys) => along(keys.map(([a, v]) => [a, [v]]), t)[0], home = smooth(0.8, 1, t);
    const lead = along([[0, [0, 0, 0.1]], [0.2, [0, 0, 0.1]], [0.31, [0.02, 0.09, 0.2]], [0.42, [0.03, 0, 0.36]], [0.8, [0.03, 0, 0.36]], [0.9, [0.01, 0.05, 0.2]], [1, [0, 0, 0.1]]], t);
    const rear = along([[0, [0, 0, -0.16, 0]], [0.42, [0.02, 0, -0.17, 0.1]], [0.52, [0, 0.035, -0.13, 0.55]], [0.68, [0, 0.07, 0.0, 0.7]], [0.82, [0, 0.03, -0.06, 0.35]], [1, [0, 0, -0.16, 0]]], t);
    stand({
      sink: one([[0, -0.03], [0.3, -0.055], [0.5, -0.07], [0.7, -0.06], [1, -0.03]]), shift: one([[0, -0.03], [0.25, -0.08], [0.5, 0.11], [0.7, 0.17], [1, -0.03]]),
      yaw: m * one([[0, 0.35], [0.3, 0.55], [0.46, 0], [0.62, -0.3], [0.8, -0.2], [1, 0.35]]), twist: m * one([[0, 0.2], [0.34, 0.55], [0.5, -0.12], [0.64, -0.5], [0.8, -0.3], [1, 0.2]]),
      lean: one([[0, 0.04], [0.32, -0.12], [0.5, 0.14], [0.66, 0.42], [0.8, 0.3], [1, 0.04]]), steps: { [-m]: lead, [m]: rear },
    });
    const up = one([[0, 0], [0.33, 0.28], [0.5, 0.4], [0.66, 0.05], [1, 0]]);
    k.turn(`clavicle${letter(m)}`, 0, 0, m * up);
    k.compute();
    const ready = readied(m), S = through(id(`clavicle${letter(m)}`), shoulder(m)), s = shoulder(m)[1] / 1.524;
    const v = along(THROW, t), sided = (a) => [v[a] * m, v[a + 1], v[a + 2]];
    const swung = { at: add(S, sided(0), s), turn: aimed(sided(3), sided(6)) }, off = Math.max(1 - smooth(0.04, 0.17, t), home);
    const aim = { at: lerp(swung.at, ready.at, off), turn: part(swung.turn, ready.turn, off) };
    const place = take(kept(aim, home > 0 ? [['pass', m], ['support', -m]] : [['pass', m]]), 'pass', m, lerp(sided(9), poles.ready(m), off));
    // The other hand stays with it until it goes back, then points the way, then pulls in.
    const O = through(id(`clavicle${letter(-m)}`), shoulder(-m)), free = letter(-m);
    const reachTo = along([[0.1, [0.02, -0.08, 0.3]], [0.32, [0.08, 0.0, 0.47]], [0.5, [0.05, -0.2, 0.2]], [0.66, [0.08, -0.26, 0.08]], [0.9, [0.02, -0.22, 0.2]]], t);
    limb([`arm${free}`, `fore${free}`, `hand${free}`], add(O, [reachTo[0] * -m, reachTo[1], reachTo[2]], s), [-m * 0.7, -0.8, -0.4], null, [0, 0, -1]);
    take(place, 'support', -m, poles.other(-m), Math.max(1 - smooth(0.08, 0.2, t), home));
    if (t < release) return { place, held: true };
    return { place: flown('throw', m, (t - release) * seconds, velocity), held: false };
  }

  /** Where the ball is `dt` seconds after it left the hand (or before it comes to it). */
  function flown(play, m, dt, velocity) {
    const from = play === 'throw' ? leaving[m] : arriving(m);
    const at = add(from.at, [velocity[0], velocity[1] - GRAVITY / 2 * dt, velocity[2]], dt * size());
    // (Either end may be called its nose: the far one, coming or going.)
    const nose = [velocity[0], velocity[1] - GRAVITY * dt, velocity[2]].map((v) => v * Math.sign(velocity[2])), first = play === 'throw' ? smooth(0, 0.08, dt) : 1;
    const path = aimed(nose, from.turn[1]), R = play === 'throw' ? part(from.turn, path, first) : path;
    // (A right-hander's spiral turns clockwise, seen from behind.)
    return { at, turn: times(about(R[2], -m * SPIN * dt), R) };
  }
  /** Where the ball is as it leaves the hand, worked out as the throw is first seen to pass there. */
  const leaving = {};
  function arriving(m) {
    const eye = pivot('eyeL'), s = eye[1] / 1.8, P = PLACES.catch;
    return { at: [m * P.out * s, eye[1] + P.up * s, eye[2] + P.ahead * s], turn: aimed(FOOTBALL_PLAYS.catch.velocity.map((v) => -v), [0, 1, 0]) };
  }

  function catching(m, t) {
    const play = FOOTBALL_PLAYS.catch, at = play.catch, give = smooth(at - 0.04, at + 0.12, t), up = smooth(0.04, at - 0.08, t) * (1 - smooth(0.7, 0.95, t));
    stand({ sink: -0.05 * up - 0.03 * give * up, shift: 0.02 * up - 0.05 * give * up, lean: 0.12 * up, twist: m * 0.3 * smooth(at, 0.7, t) * (1 - smooth(0.75, 1, t)), steps: { [m]: [0.02 * up, 0, -0.12 * up, 0], [-m]: [0.02 * up, 0, 0.1 * up] } });
    // Out to meet it, both hands; in to the chest; and away under the arm.
    const there = arriving(m), away = tucked(m), A = readied(m), k1 = smooth(at, 0.62, t), k2 = smooth(0.56, 0.84, t);
    const chestward = { at: lerp(there.at, A.at, k1), turn: there.turn }, aim = { at: lerp(chestward.at, away.at, k2), turn: part(there.turn, away.turn, smooth(at + 0.06, 0.84, t)) };
    const turnedTo = smooth(at + 0.06, 0.8, t), g = GRIPS.catch, h = GRIPS.tuck, amount = smooth(0.02, at - 0.1, t);
    const shape = { z: mix(g.z, h.z, turnedTo), round: mix(g.round, h.round, turnedTo), run: mix(g.run, h.run, turnedTo) };
    const inHand = take(kept(aim, [[shape, m]]), 'tuck', m, lerp(poles.catch(m), poles.tuck(m), k2), amount, shape), own = smooth(at, at + 0.1, t);
    const place = { at: lerp(aim.at, inHand.at, own), turn: part(aim.turn, inHand.turn, own) };
    take(place, 'catch', -m, poles.catch(-m), amount * (1 - smooth(0.58, 0.8, t)));
    if (t >= at) return { place, held: true };
    return { place: flown('catch', m, (t - at) * play.seconds, play.velocity), held: false };
  }

  // ———————————————————————————————————————————————— what the player calls

  const matrix = new GFX.Matrix4();
  function lay({ at, turn: R }) {
    const s = size(), M = ball.group.matrix;
    M.set(R[0][0], R[1][0], R[2][0], at[0], R[0][1], R[1][1], R[2][1], at[1], R[0][2], R[1][2], R[2][2], at[2], 0, 0, 0, 1);
    M.multiply(matrix.makeScale(s, s, s));
    ball.group.matrixWorldNeedsUpdate = true;
  }

  /** The skeleton, posed by a clip, given the ball or the play it is in (`play`, at `t`). `blend`: how far he is from how he was when frozen. `laid`: how far his hands are to lying on his thighs. */
  function pose(play, t, blend = 1, laid = 0) {
    k.compute();
    if (!ball && !play) { both.clear([1, -1], laid, grips()); return; }
    if (play === 'throw' && !leaving[hand]) {
      // Where it leaves the hand is where the swing has it at that moment.
      const was = k.pose.map((p) => [p.rot.slice(), p.move.slice()]);
      leaving[hand] = throwing(hand, FOOTBALL_PLAYS.throw.release - 1e-9).place;
      k.pose.forEach((p, i) => { was[i][0].forEach((v, a) => { p.rot[a] = v; }); was[i][1].forEach((v, a) => { p.move[a] = v; }); });
      k.compute();
    }
    let place;
    inHands = true;
    // (The hands on the ball stay on it; what is free is kept clear.)
    if (!play && how === 'grip') { for (const [name, e] of Object.entries(fingersOn('pass', hand))) k.pose[id(name)].rot.splice(0, 3, ...e); k.compute(); }
    if (!play) room.clear(how === 'ready' ? [] : how === 'tuck' ? [-hand] : [1, -1]);
    if (play) ({ place, held: inHands } = play === 'throw' ? throwing(hand, t) : catching(hand, t));
    else place = holding(hand);
    k.compute();
    // (The hand that comes and goes is kept clear on its way; on the ball, it is clear already.)
    if (play === 'throw' || (play && (!inHands || t > 0.58))) room.clear(inHands ? [-hand] : [1, -1]);
    if (blend < 1 && frozen) {
      k.pose.forEach((p, i) => {
        [p.rot[0], p.rot[1], p.rot[2]] = euler(part(ofEuler(frozen.rots[i]), ofEuler(p.rot), blend));
        for (let a = 0; a < 3; a++) p.move[a] = mix(frozen.moves[i][a], p.move[a], blend);
      });
      // (Halfway from one pose to another an arm may go through him: one that has nothing goes round.)
      k.compute();
      room.clear([1, -1].filter((m) => !(ball && inHands && (m === hand || how === 'ready' || (play && !(play === 'throw' ? t > 0.08 && t < 0.92 : t > 0.58))))));
      if (frozen.place && frozen.held && inHands) place = { at: lerp(frozen.place.at, place.at, blend), turn: part(frozen.place.turn, place.turn, blend) };
    }
    shown = place;
    if (ball) lay(place);
  }

  return {
    pose, room,
    get ball() { return ball; },
    get how() { return how; },
    get hand() { return letter(hand); },
    /** Whether hand `S` is on the ball. */
    uses: (S) => Boolean(ball) && (S === letter(hand) || how === 'ready'),
    /** Whether the ball is in his hands, or in the air. */
    get held() { return Boolean(ball) && inHands; },
    freeze() { frozen = { rots: k.pose.map((p) => p.rot.slice()), moves: k.pose.map((p) => p.move.slice()), place: ball && shown, held: inHands }; },
    take(thing, S, as) {
      ball = thing;
      hand = S === 'L' ? 1 : -1;
      how = as;
      delete leaving[1]; delete leaving[-1];
      thing.group.matrixAutoUpdate = false;
      body.add(thing.group);
    },
    /** His build has changed: what is worked out from it is again. */
    both,
    refit() { room.fit(...worn()); delete leaving[1]; delete leaving[-1]; },
    /** Lets go of it: it is left, out of the scene, placed in the world where he had it. */
    drop() {
      const thing = ball;
      if (!thing) return null;
      thing.group.updateWorldMatrix(true, false);
      const at = thing.group.matrixWorld.clone();
      body.remove(thing.group);
      at.decompose(thing.group.position, thing.group.quaternion, thing.group.scale);
      thing.group.scale.set(1, 1, 1);
      thing.group.matrixAutoUpdate = true;
      ball = null;
      return thing;
    },
  };
}

/** Whether `thing` is a football (props/football.js). */
export const isFootball = (thing) => typeof thing?.radiusAt === 'function' && Boolean(thing.dimensions?.longCircumference);
