import { add, cross, dot, lerp, mix, sub, unit } from '../athlete/body.js';
import { clamp, smooth } from '../athlete/cloth.js';
import { about, along, between, createLimbs, euler, ofEuler, part, square, times, turn } from '../athlete/limbs.js';
import { PUCK_DIMENSIONS } from '../../props/hockey.js';
import { createBoth } from '../athlete/both.js';
import { createRoom } from '../athlete/room.js';
import { BODIES, FISTS, HOCKEY_PLAYS, STANCE, STROKES } from './plays.js';
import { createCrease } from './crease.js';
import { createStance } from './stance.js';

/**
 * A hockey player on his skates, his stick (props/hockey.js) and the puck: how he holds the stick, and what he does with it,
 * his body and his fists.
 *
 * The stick is what is placed, by its top hand and the way it lies from there to the ice; the hands then go to it. Each takes
 * the shaft across the roots of its fingers, thumb toward the blade, and turns about it to where its wrist is bent least, so
 * the same strokes fit any build, any length of stick and either side to shoot from.
 *
 * Everything here is in the skeleton's own frame: he faces +z, his left toward +x. `m` is a side: 1 left, −1 right; `m` of
 * the stick is the side of its low hand, and what is `aside` is toward it.
 */

/** Ways to hold it: in both hands, the blade on the ice; or in one by the middle, the arm swinging free. */
export const HOCKEY_HOLDS = Object.freeze(['ready', 'carry']);

const GRAVITY = 9.81;
/** How far down the shaft from the butt the top hand is. */
const TOP = 0.055;
/** How the shaft may lie in a fist: from this far off square to the fingers to this far (radians), its thumb end toward their tips; and how it lies when nothing says. */
const SLANT = [0.05, 0.95], EASY = 0.5;
/** Half its thickness, to the fingers. */
const SHAFT = 0.0125;
/** How far the arm's own surface is from its bones, sleeves and gloves and all: at the elbow, the wrist and the knuckles. */
const THICK = [0.066, 0.052, 0.042];
/** Where the elbows point: [out from his middle, up, ahead], the top hand's and the low one's. */
const POLES = Object.freeze({ top: [0.8, -0.3, -0.5], low: [0.6, -0.3, -0.75] });
/** Run or fall with it and it is held across him, by the chest: the top hand from its shoulder [toward the middle, up, ahead], and the way the shaft goes on from there. */
const ACROSS = Object.freeze({ top: [0.02, -0.36, 0.3], way: [0.8, -0.42, 0.42], low: 0.44 });
/** Where on the other his fists go, on the head and chest of an average man: [out toward the fist's side, up from the chin or the shoulders, ahead]. */
const AIMS = Object.freeze({ jaw: ['head', 0.03, 0.035, -0.004], cheek: ['head', 0.062, 0.05, -0.045], chin: ['head', 0, -0.012, 0.004], jersey: ['chest', 0.09, -0.07, 0.17] });
/** Which way the knuckles go in: they stop this far short of it, in meters. */
const SHORT = 0.012;

/** `goalie`: which side he catches on (1 left, −1 right) if he is dressed as a goalie, else 0. */
export function createStickHandling(GFX, { skeleton: k, body, ground, worn, goalie = () => 0, grips = () => false }) {
  const limbs = createLimbs(k), { letter, id, pivot, hands, worldTurn, through, reach, curl, thumb } = limbs, stance = createStance(limbs, k, ground), { stand, skate, swing, fists, knuckles } = stance;
  const room = createRoom(limbs, k, THICK);
  limbs.keepOut(room);
  const both = createBoth(k, room);
  let stick = null, puck = null, how = 'ready', low = -1, frozen = null, shown = {}, onBlade = false, landed = null;
  const s = pivot('armL')[1] / 1.524, size = () => 1 / body.scale.x;
  const sided = ([x, y, z], m) => [x * m, y, z];

  // ———————————————————————————————————————————————— the hands on the shaft

  // In each hand, at rest: where the shaft's middle goes, and square to each other the way across to the thumb and along the fingers.
  const palms = Object.fromEntries([1, -1].map((m) => {
    const S = letter(m), { run, palm } = hands[m], wrist = pivot(`hand${S}`), knuckle = pivot(`middle1${S}`);
    return [m, { run, thumb: square(sub(pivot(`index1${S}`), pivot(`pinky1${S}`)), run), at: add(lerp(wrist, knuckle, 0.9), palm, 0.0125 + 0.004 + SHAFT) }];
  }));
  /** The way the shaft runs through hand `m` (toward the thumb), and what is square to it along the fingers, held `slant` off straight across. */
  function fisted(m, slant) {
    const { run, thumb } = palms[m], c = Math.cos(slant), d = Math.sin(slant), axis = add(thumb.map((v) => v * c), run, d), ahead = add(run.map((v) => v * c), thumb, -d);
    return [axis, ahead, cross(axis, ahead)];
  }
  const curls = new Map(), STEPS = 6;
  function fingers(m, step) {
    const key = `${m} ${step} ${size()}`;
    if (!curls.has(key)) {
      const { at } = palms[m], [axis, ahead] = fisted(m, mix(...SLANT, step / STEPS)), r = SHAFT * size(), { palm } = hands[m];
      const outside = (q) => { const d = sub(q, at); return Math.hypot(...add(d, axis, -dot(d, axis))) - r; };
      // The thumb goes round the other way, and lies over it beside the first finger.
      const round = (along, out, on) => add(add(at, axis, along * s), unit(add(palm.map((v) => v * out), ahead, on)), r + 0.0125);
      curls.set(key, { ...curl(m, outside, { pads: [0.0135, 0.0125], most: 1.5, spread: 0.3, close: true }), ...thumb(m, round(0.045, 0.75, -0.65), round(0.042, 0.9, 0.45), outside) });
    }
    return curls.get(key);
  }
  /** Closes hand `m` on a shaft held at `slant`. */
  function close(m, slant) {
    const f = clamp((slant - SLANT[0]) / (SLANT[1] - SLANT[0]), 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(f)), a = fingers(m, i), b = fingers(m, i + 1);
    for (const name of Object.keys(a)) { const r = k.pose[id(name)].rot; [r[0], r[1], r[2]] = lerp(a[name], b[name], f - i); }
  }

  /** Puts hand `m` round the shaft at `spot`, the shaft going on toward the blade along `way`, its elbow toward `pole`. */
  function grip(m, spot, way, pole) {
    const { at } = palms[m], wrist = pivot(`hand${letter(m)}`);
    let slant = EASY;
    reach(m, (R) => add(spot, turn(R, sub(wrist, at))), (fore) => {
      // Turned about the shaft to where the hand is most in line with the forearm, and slanted in the fist for the rest of it.
      const ahead = square(fore, way);
      slant = clamp(Math.PI / 2 - Math.acos(clamp(dot(fore, way), -1, 1)), ...SLANT);
      return between(fisted(m, slant), [way, ahead, cross(way, ahead)]);
    }, pole);
    close(m, slant);
  }

  // ———————————————————————————————————————————————— the stick

  // A goalie's stick is a goalie's to hold, whoever has it: in one hand, over the paddle.
  const catches = () => goalie() || (stick?.kind === 'goalie stick' ? (stick.shoots === 'left' ? 1 : -1) : 0);
  /** The same, of anyone: a skater in a crease has his stick in his low hand. */
  const handed = () => catches() || (stick ? -low : 1);
  const lowOf = (thing) => (goalie() || thing.kind === 'goalie stick' ? -(goalie() || (thing.shoots === 'left' ? 1 : -1)) : thing.shoots === 'left' ? 1 : -1);

  /** The stick as a key of STROKES says: { at: its butt, turn: its frame }. */
  function placed([aside, high, ahead, toeing, up, closed], m) {
    const { ice, length } = stick, k1 = size(), L = length * k1;
    // As steep as brings the blade to its height, whatever the stick's length.
    const steep = Math.asin(clamp((high - up) * s / (L - TOP * k1), -0.95, 0.95)), toe = [m * Math.sin(toeing), 0, Math.cos(toeing)], face = [-m * Math.cos(toeing), 0, Math.sin(toeing)];
    // The toe comes up as the shaft goes down flatter; and the blade closes over the puck about its own length.
    const lie = Math.atan2(-ice.up[1], ice.toe[1]), side = cross(toe, [0, 1, 0]);
    let R = times(about(side, lie - steep), [toe, [0, 1, 0], side]);
    R = times(about(R[0], -closed * dot(cross(R[0], [0, 1, 0]), face)), R);
    const T = between([ice.toe, ice.up, cross(ice.toe, ice.up)], R), hand = add(turn(T, [0, TOP, 0]), turn(T, ice.heel), -1);
    // (Its heel just so high; its top hand where it is told.)
    const heel = [aside * m * s - hand[0] * k1, ground + up * s, ahead * s - hand[2] * k1];
    return { at: add(heel, turn(T, ice.heel), -k1), turn: T };
  }
  const onStick = (place, p) => add(place.at, turn(place.turn, p), size());

  function bothHands(place, m, down, on = 1) {
    const way = place.turn[1], S = letter(m);
    down = slid(place, m, down);
    grip(-m, onStick(place, [0, TOP, 0]), way, chestward(POLES.top, -m));
    const names = [`arm${S}`, `fore${S}`, `hand${S}`], hand = id(names[2]), take = () => grip(m, onStick(place, [0, down * s / size(), 0]), way, chestward(POLES.low, m));
    if (on < 1) swing(0, 0, [m]);
    if (on <= 0 || on >= 1) { if (on > 0) take(); return; }
    // On its way there it goes round him: the hand along its path, kept off what he wears, and the elbow where there is room for it.
    const now = () => ({ at: through(hand, pivot(names[2])), turn: worldTurn(hand) }), loose = now(), was = names.map((n) => k.pose[id(n)].rot.slice());
    take();
    const held = now(), end = part(loose.turn, held.turn, on);
    const to = limbs.outOf(lerp(loose.at, held.at, on), THICK[1]);
    names.forEach((n, i) => { const r = k.pose[id(n)].rot; [r[0], r[1], r[2]] = was[i]; });
    limbs.eased(names, smooth(0, 0.3, on), () => limbs.limb(names, to, chestward(POLES.low, m), end, [0, 0, -1], m));
  }
  /** How far down the shaft hand `m` gets, that would go `down`: it slides up it as far as its arm needs. */
  function slid(place, m, down) {
    const S = letter(m), A = through(id('chest'), pivot(`arm${S}`)), o = sub(onStick(place, [0, 0, 0]), A), b = dot(o, place.turn[1]);
    const most = 0.96 * (Math.hypot(...sub(pivot(`fore${S}`), pivot(`arm${S}`))) + Math.hypot(...sub(pivot(`hand${S}`), pivot(`fore${S}`)))) + 0.085 * s;
    const farthest = -b + Math.sqrt(Math.max(0, b * b - dot(o, o) + most * most));
    return clamp(Math.min(down, farthest / s), 0.2, 0.7);
  }
  const crease = createCrease(limbs, stance, k, ground, { room, palms, slants: SLANT, fisted, close, onStick, size });
  const chestward = (v, m) => turn(worldTurn(id('chest')), sided(v, m));

  /** Held by the chest, for a clip that is not hockey's. */
  function across(m) {
    const c = id('chest'), A = pivot(`arm${letter(-m)}`), k1 = size(), top = through(c, [A[0] - -m * ACROSS.top[0] * s, A[1] + ACROSS.top[1] * s, A[2] + ACROSS.top[2] * s]);
    const way = turn(worldTurn(c), unit(sided(ACROSS.way, m))), toe = square(sided([0.2, 0, 1], m), way), { ice } = stick;
    const T = between([[0, 1, 0], [1, 0, 0], [0, 0, -1]], [way, toe, cross(way, toe)]);
    return ice && { at: add(top, turn(T, [0, TOP, 0]), -k1), turn: T };
  }
  /** In one hand, by its balance. */
  function carried(m) {
    close(m, EASY);
    const H = id(`hand${letter(m)}`), R = worldTurn(H), { at } = palms[m], [axis, ahead] = fisted(m, EASY), way = turn(R, axis), side = turn(R, ahead);
    // (Its toe up.)
    const T = between([[0, 1, 0], [1, 0, 0], [0, 0, -1]], [way, side.map((v) => -v), cross(way, side.map((v) => -v))]);
    return { at: add(through(H, at), turn(T, [0, catches() ? stick.hold : stick.length * 0.62, 0]), -size()), turn: T };
  }

  // ———————————————————————————————————————————————— the plays

  /** A goalie's: what is his alone, or a skater's play with his own stick and glove. */
  function keeping(play, t, side) {
    const c = handed(), at = HOCKEY_PLAYS[play], toward = side ?? c, own = play === 'ready' ? 'crease' : play;
    if (at?.kind !== 'goal' && play !== 'ready') {
      let sway = 0;
      if (play === 'skate') sway = skate(t); else stand(along(BODIES[play] ?? BODIES.ready, t), -c);
      const place = crease.arms(c, how === 'carry' ? null : stick, sway);
      return { place: how === 'carry' && stick ? carried(-c) : place, puck: place && puck ? { at: before(place), turn: FLAT } : null, held: true };
    }
    let place = crease.pose(own, t, c, how === 'carry' ? null : stick, side);
    if (how === 'carry' && stick) place = carried(-c);
    if (!puck) return { place, held: false };
    /** What `where()` is at `when`, and him left as he is now. */
    const later = (when, where) => {
      const was = k.pose.map((p) => [p.rot.slice(), p.move.slice()]), now = place;
      place = crease.pose(own, when, c, how === 'carry' ? null : stick, side);
      const there = where();
      place = now;
      k.pose.forEach((p, i) => { p.rot.splice(0, 3, ...was[i][0]); p.move.splice(0, 3, ...was[i][1]); });
      k.compute();
      return there;
    };
    const lies = ground + PUCK_DIMENSIONS.thickness / 2 * size();
    if (!at?.stops) {
      if (!at?.covers) return { place, puck: place && how !== 'carry' ? { at: before(place), turn: FLAT } : null, held: true };
      // It lies ahead of him till he is on it.
      const under = later(at.covers, () => crease.spot('glove', c));
      under[1] = lies;
      return { place, puck: { at: under, turn: FLAT }, held: t >= at.covers };
    }
    const spot = () => (at.stops === 'blade' ? (stick && how !== 'carry' ? before(place) : [0, lies, 0.45 * s]) : crease.spot(at.stops, at.stops === 'glove' ? c : at.stops === 'blocker' ? -c : toward));
    if (at.keeps && t >= at.receive) return { place, puck: { at: spot(), turn: crease.facing(c).turn }, held: true };
    // (Where it is met is where that is then, not now.)
    const met = later(at.receive, spot), dt = (t - at.receive) * at.seconds, [x, y, z] = dt < 0 ? at.velocity : at.rebound;
    if (at.velocity[1] === 0) met[1] = lies;
    const to = add(met, [dt < 0 ? x : x * toward * (at.stops === 'pad' ? 1 : c * toward), y - GRAVITY / 2 * dt, z], dt * size());
    return { place, puck: { at: [to[0], Math.max(lies, to[1]), to[2]], turn: about([0, 1, 0], 14 * dt * c) }, held: false };
  }
  /** Where a puck lies before a goalie's blade, whichever way that is curved. */
  const before = (place) => { const p = stick.ice.puck.slice(); if (dot(turn(place.turn, stick.ice.forehand), [0, 0, 1]) < 0) p[2] *= -1; const q = onStick(place, p); return [q[0], ground + PUCK_DIMENSIONS.thickness / 2 * size(), q[2]]; };

  /** Where the puck is when the stick is at `place` with it on the forehand. */
  const cradled = (place) => { const p = onStick(place, stick.ice.puck); return [p[0], ground + PUCK_DIMENSIONS.thickness / 2 * size(), p[2]]; };
  const FLAT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

  /** The one he fights as he stands now, or as he would stand before him: a point of him, in this skeleton's frame. */
  function other(foe, reaches, from) {
    if (!foe) {
      const facing = [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], at = { head: [0, -0.13 * s, reaches * s - 0.18 * s], chest: [0, -0.12 * s, reaches * s - 0.12 * s] };
      return (bone, p) => add(turn(facing, p), at[bone]);
    }
    const { skeleton, body: his } = foe;
    foe.group.updateWorldMatrix(true, true);
    body.updateWorldMatrix(true, false);
    const M = from.copy(body.matrixWorld).invert().multiply(his.matrixWorld), v = new GFX.Vector3();
    return (bone, p) => { const q = skeleton.point(bone, p); v.set(q.x ?? q[0], q.y ?? q[1], q.z ?? q[2]).applyMatrix4(M); return [v.x, v.y, v.z]; };
  }
  /** Where on him a fist from side `m` goes. */
  function aimAt(foe, what, m, reaches) {
    const at = other(foe, reaches, matrix), his = foe?.skeleton ?? k, joint = (n) => his.pivots[his.index.get(n)], q = joint('armL')[1] / 1.524;
    const [bone, out, up, ahead] = AIMS[what], base = bone === 'head' ? foe?.chin ?? chin : [0, joint('armL')[1], joint('chest')[2]];
    // (His left is across from the other's right.)
    return at(bone, [-m * out * q, base[1] + up * q, base[2] + ahead * q]);
  }

  /** What he does with his fists up, or his hands empty. */
  function fighting(play, m, t, foe) {
    const { aim = 'jersey', grips: held, loop, contact, reach: reaches = 0.95 } = HOCKEY_PLAYS[play], its = HOCKEY_PLAYS[play], beat = Math.sin(t * Math.PI * 2), keys = along(FISTS[play], t);
    // (A goalie stands straighter to it: bent, their pads would be through each other.)
    const straighter = goalie() && its.kind === 'fight' ? 0.055 : 0;
    if (loop && !its.down && contact == null) {
      // Never still: up and down on his edges, his fists a little behind; and with a hold on him, hauling at it.
      const pull = play === 'clinch' ? 1 : 0.4;
      stand(add(BODIES[play][0][1], [0.02 * beat, straighter + 0.012 * Math.cos(t * Math.PI * 4), 0.02 * pull * beat, 0.07 * beat, -0.05 * beat, 0.03 * beat, 0, ...new Array(13).fill(0)]), m);
      keys[1] += 0.015 * Math.cos(t * Math.PI * 4 - 0.8);
      keys[7] += 0.02 * Math.cos(t * Math.PI * 4 - 1.2);
      keys[8] += 0.025 * beat;
    } else stand(add(along(BODIES[play], t), [0, straighter, ...new Array(18).fill(0)]), m);
    const goes = (side) => {
      const to = aimAt(foe, side === -m && (held || play === 'grab') ? 'jersey' : aim, side, reaches), A = through(id(`clavicle${letter(side)}`), pivot(`arm${letter(side)}`));
      return add(to, unit(sub(to, A)), -SHORT * s);
    };
    fists(keys, m, goes);
  }
  const chin = chinOf(k);

  function playing(play, m, t, { side = null, foe = null } = {}) {
    const at = HOCKEY_PLAYS[play], beat = Math.sin(t * Math.PI * 2), by = side ?? (at?.kind === 'fight' || at?.kind === 'hurt' || play === 'crosscheck' || play === 'pokecheck' ? null : m);
    const from = by ?? (at?.kind === 'fight' || at?.kind === 'hurt' ? -1 : m);
    if (FISTS[play] && (at.kind === 'fight' || at.down || !stick)) {
      fighting(play, from, t, foe);
      // Down, he has it in one hand still; to fight he has thrown it off.
      if (!stick || !at.down) return { held: false };
      const flat = at.down === 'all' ? 1 : at.down === 'ends' ? smooth(0.2, 0.6, t) : 1 - smooth(0.45, 0.85, t), have = carried(m), H = id(`hand${letter(m)}`), at1 = through(H, palms[m].at);
      if (!flat) return { place: have, held: false };
      // It goes down flat beside him, his hand still on it.
      const way = unit(lerp(have.turn[1], [m * 0.75, 0.02, 0.66], flat)), side = square(lerp(have.turn[0], [-m * 0.66, 0, 0.75], flat), way), T = [side, way, cross(side, way)];
      const spot = [at1[0], Math.max(at1[1], ground + 0.035), at1[2]];
      grip(m, spot, way, chestward(POLES.low, m));
      return { place: { at: add(spot, turn(T, [0, stick.length * 0.4, 0]), -size()), turn: T }, held: false };
    }
    if (catches() || at?.kind === 'goal') return keeping(play, t, side);
    let stroke = STROKES.ready[0][1];
    if (play === 'skate') {
      const sway = skate(t) * m;
      stroke = add(stroke, [0.11 + 0.05 * sway, 0, 0.035 + 0.02 * Math.cos(t * Math.PI * 4), 0.08 * sway - 0.09, 0, 0, -0.03, 0]);
    } else if (play === 'glide' || play === 'dangle' || play === 'ready') {
      stand(add(STANCE, [0, 0.006 * beat, 0, 0, 0, 0.012 * beat, 0, ...new Array(13).fill(0)]), m);
      if (play === 'dangle') {
        // (Further ahead on his backhand, where the top hand would be in his belly.)
        k.turn('chest', 0, m * 0.12 * beat).compute(); stroke = add(stroke, [0.025, 0.045, 0.005 + 0.12 * Math.max(0, -beat), 0.47, 0, 0, 0.045, 0]);
      }
    } else {
      // (With the stick it is the same whichever shoulder he puts into it.)
      stand(along(BODIES[play], t), play === 'crosscheck' || play === 'pokecheck' || at.kind === 'puck' || play === 'stop' ? m : from);
      stroke = along(STROKES[play], t);
    }
    if (!stick) { swing(t, play === 'skate' ? 1 : 0); return { held: false }; }
    if (how === 'carry') { swing(t, play === 'skate' ? 0.6 : 0); return { place: carried(m), held: false }; }

    let place = placed(stroke, m), on = puck && { at: cradled(place), turn: FLAT }, held = true;
    if (play === 'dangle') {
      // The puck goes side to side, and the blade over it, to turn it back each way.
      const face = turn(place.turn, stick.ice.forehand), level = unit([face[0], 0, face[2]]), over = Math.tanh(beat * 3.2) / Math.tanh(3.2);
      const middle = add(on?.at ?? cradled(place), level, -0.02 * s), gap = Math.hypot(...[0, 2].map((a) => cradled(place)[a] - onStick(place, [stick.ice.puck[0], stick.ice.puck[1], 0])[a]));
      const spot = add(middle, level, 0.13 * s * beat);
      on = { at: spot, turn: about([0, 1, 0], 0.9 * beat * m) };
      const shift = sub(add(spot, level, over * gap), onStick(place, [stick.ice.puck[0], stick.ice.puck[1], 0]));
      place = placed(add(stroke, [shift[0] * m / s, 0, shift[2] / s, 0, 0.05 * (1 - over * over), -0.3 * over, 0, 0]), m);
    }
    bothHands(place, m, stroke[6], clamp(stroke[7], 0, 1));
    if (on && at?.velocity) {
      const when = at.release ?? at.receive, dt = (t - when) * at.seconds;
      if (at.release ? t >= when : t < when) {
        // On its own, along the ice or over it.
        const from = cradled(placed(along(STROKES[play], when), m)), [x, y, z] = at.velocity;
        on = { at: add(from, [x, y - GRAVITY / 2 * dt, z], dt * size()), turn: about([0, 1, 0], 14 * dt * m) };
        on.at[1] = Math.max(on.at[1], from[1]);
        held = false;
      } else if (play === 'slapshot' && t < 0.505) {
        // Teed up: it waits on the ice for the blade to come down behind it.
        const tee = cradled(placed(along(STROKES[play], 0.505), m)), ready = cradled(placed(STROKES.ready[0][1], m));
        on.at = lerp(ready, tee, smooth(0, 0.13, t));
      }
    }
    return { place, puck: on, held };
  }

  // ———————————————————————————————————————————————— what the player calls

  const matrix = new GFX.Matrix4();
  function lay(thing, { at, turn: R }) {
    const M = thing.group.matrix, k1 = size();
    M.set(R[0][0], R[1][0], R[2][0], at[0], R[0][1], R[1][1], R[2][1], at[1], R[0][2], R[1][2], R[2][2], at[2], 0, 0, 0, 1);
    M.multiply(matrix.makeScale(k1, k1, k1));
    thing.group.matrixWorldNeedsUpdate = true;
  }

  /** The skeleton, posed by a clip, given the stick, or what he does on the ice (`play`, at `t`). `still`: he only stands. `blend`: how far he is from how he was when frozen. `laid`: how far his hands are to lying on his thighs. */
  function pose(play, t, { still = false, blend = 1, side = null, foe = null, laid = 0 } = {}) {
    landed = play && (HOCKEY_PLAYS[play].hits || HOCKEY_PLAYS[play].stops) ? { play, side } : null;
    k.compute();
    stance.widen(goalie() ? 0.075 : 0);
    const c = catches();
    if (goalie() && !play && !still) apart();
    if (!stick && !play && !(c && still)) { both.clear([1, -1], laid, grips()); return; }
    if (!play && !still) room.clear(how === 'carry' || c ? [1, -1] : []);
    let now;
    if (play) now = playing(play, low, t, { side, foe });
    else if (stick && (how === 'carry' || (c && !still))) now = { place: carried(low) };
    else if (still) now = playing('ready', low, t);
    else {
      const place = across(low);
      bothHands(place, low, ACROSS.low);
      now = { place };
    }
    // (Off the ice, the puck is left out of it.)
    onBlade = Boolean(now.puck) && now.held;
    if (blend < 1 && frozen) {
      k.pose.forEach((p, i) => {
        [p.rot[0], p.rot[1], p.rot[2]] = euler(part(ofEuler(frozen.rots[i]), ofEuler(p.rot), blend));
        for (let a = 0; a < 3; a++) p.move[a] = mix(frozen.moves[i][a], p.move[a], blend);
      });
      for (const key of ['place', 'puck']) if (frozen[key] && now[key]) now[key] = { at: lerp(frozen[key].at, now[key].at, blend), turn: part(frozen[key].turn, now[key].turn, blend) };
      const alone = c || HOCKEY_PLAYS[play]?.kind === 'goal';
      if (alone && now.place && how === 'ready' && (still || play) && !HOCKEY_PLAYS[play]?.down) { k.compute(); crease.grip(stick, now.place, -handed()); } else if (!alone && now.place && how === 'ready' && !HOCKEY_PLAYS[play]?.down) { k.compute(); const stroke = along(STROKES[play] ?? STROKES.ready, t); bothHands(now.place, low, play || still ? stroke[6] : ACROSS.low, clamp(stroke[7], 0, 1)); }
    }
    shown = now;
    if (stick) { stick.group.visible = Boolean(now.place); if (now.place) lay(stick, now.place); }
    if (puck) { puck.group.visible = Boolean(now.puck); if (now.puck) lay(puck, now.puck); }
  }

  /** Legs far enough apart, in a clip that is a hero's, for the pads to pass each other. */
  function apart() {
    for (const m of [1, -1]) {
      const S = letter(m), foot = id(`foot${S}`), to = about([0, 0, 1], m * 0.13);
      const was = worldTurn(foot);
      limbs.setTurn(id(`thigh${S}`), times(to, worldTurn(id(`thigh${S}`))));
      k.computeBone(id(`shin${S}`));
      k.computeBone(foot);
      limbs.setTurn(foot, was);
      k.computeBone(id(`toes${S}`));
    }
  }

  /** Lets go of `thing`: it is left, out of the scene, placed in the world where he had it. */
  function leave(thing) {
    if (!thing) return null;
    thing.group.updateWorldMatrix(true, false);
    const at = thing.group.matrixWorld.clone();
    body.remove(thing.group);
    at.decompose(thing.group.position, thing.group.quaternion, thing.group.scale);
    thing.group.scale.set(1, 1, 1);
    thing.group.matrixAutoUpdate = true;
    thing.group.visible = true;
    return thing;
  }
  const enter = (thing) => { thing.group.matrixAutoUpdate = false; body.add(thing.group); };

  return {
    pose, room,
    /** What he wears has changed. */
    both,
    refit() { room.fit(...worn()); if (stick) low = lowOf(stick); },
    get stick() { return stick; },
    get puck() { return puck; },
    get how() { return how; },
    /** What he hits with, where it is now: a point in the skeleton's frame, or null if he is not hitting anyone. */
    get strike() {
      if (!landed) return null;
      const { play, side } = landed, { hits, stops } = HOCKEY_PLAYS[play], c = handed();
      if (stops) {
        const at = stops === 'blade' ? (shown.place ? before(shown.place) : null) : crease.spot(stops, stops === 'glove' ? c : stops === 'blocker' ? -c : side ?? c);
        if (at && stops === 'pad') at[1] = ground + PUCK_DIMENSIONS.thickness / 2 * size();
        return at;
      }
      const fist = hits.includes('fist'), m = side ?? (fist ? -1 : low), own = hits === 'lead fist' ? -m : m, S = letter(own);
      if (fist) return through(id(`hand${S}`), knuckles[own]);
      if (hits === 'shoulder') return through(id(`arm${S}`), add(pivot(`arm${S}`), [own * 0.075, 0, 0], s));
      if (hits === 'hip') return through(id('hips'), add(pivot('hips'), [own * 0.19, -0.03, -0.06], s));
      return shown.place ? onStick(shown.place, hits === 'blade' ? stick.ice.puck : [0, 0.32, 0]) : null;
    },
    /** Whether the puck is on his blade, rather than on its way. */
    get controlled() { return onBlade; },
    /** Whether hand `S` is on the stick. */
    uses: (S) => Boolean(stick) && ((how === 'ready' && !catches()) || S === letter(low)),
    /** Which hands `thing` takes, held so. */
    wants: (thing, as) => (as === 'ready' && !goalie() && thing.kind !== 'goalie stick' ? ['L', 'R'] : [letter(lowOf(thing))]),
    freeze() { frozen = { rots: k.pose.map((p) => p.rot.slice()), moves: k.pose.map((p) => p.move.slice()), place: shown.place, puck: shown.puck }; },
    take(thing, as) { stick = thing; how = as; low = lowOf(thing); enter(thing); },
    give(thing) { puck = thing; enter(thing); },
    drop() { const thing = stick; stick = null; return leave(thing); },
    dropPuck() { const thing = puck; puck = null; onBlade = false; return leave(thing); },
  };
}

/** The point of the chin, of a skeleton: under the jaw's joint, ahead of it. */
function chinOf(k) {
  const jaw = k.pivots[k.index.get('jaw')], eye = k.pivots[k.index.get('eyeL')];
  return [0, eye[1] - 0.115, Math.max(jaw[2], eye[2] + 0.012)];
}

export const isHockeyStick = (thing) => ['hockey stick', 'goalie stick'].includes(thing?.kind) && Boolean(thing.ice);
export const isPuck = (thing) => thing?.kind === 'puck' && Boolean(thing.group);
