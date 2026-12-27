import { JOINTS } from './skeleton.js';
import { bow, handsOnThighs, holdStance, MOVE_DATA, performMove } from './martial.js';
import { dance } from './dance.js';
import { fly, hangLegs } from './flight.js';
import { smoothKeys } from './curve.js';
import { blendPose, blendTurn, ease, pos, RUN_PITCH, walkLegs, WALK_PITCH } from '../../motion.js';

/**
 * How the human moves: the engine's movement clips (idle, walk, run, jump,
 * leap, attack, cast, hit, ko, win, sit, slouch, talk, yell), driven the same way the
 * cast is driven ({ clip, t, time, seed, speed }) and with the same
 * cadences, so a game that moves one moves the other in step, but worked
 * out for a man of real size: every rise, fall and step is in meters, the
 * shoulders swing against the hips, the head stays level as he goes, the
 * foot rolls off its toes.
 *
 * `style`: `armed` ('R' or 'L', the hand that holds a weapon ready; 'both' for a weapon in each),
 * `attack` ('slash', 'chop', 'thrust', 'smite', 'punch', 'shove'),
 * `heavy` (0..1, slower and deeper).
 */

export const CLIPS = Object.freeze(['idle', 'walk', 'run', 'jump', 'leap', 'attack', 'cast', 'hit', 'ko', 'win', 'sit', 'slouch', 'read', 'flip', 'talk', 'yell', 'stance', 'bow', 'dance', 'wave', 'play', 'sing', 'fly']);

/** Moves made with the legs: the rest can be made in the air with the legs left to hang (`state.aloft`). */
const LEGGED = /kick|knee|teep|meia-lua|shiko|sprawl|shoot|esquiva/;

/** Beats a second of the music `play` moves to. */
export const TEMPO = 2;

const win = (t, a, b) => ease((t - a) / (b - a));
/** The legs' length: what every rise and fall is measured against. */
// The legs' lengths, and how high the hips stand: the man's, until a skeleton of another figure is posed.
let THIGH = JOINTS.hip[1] - JOINTS.knee[1], SHIN = JOINTS.knee[1] - JOINTS.ankle[1];
let LEG = THIGH + SHIN, HIPS = JOINTS.hips[1];
const figures = new WeakMap();
/** Reads the legs off skeleton `k`'s own joints (once a skeleton), so a woman's clips fit her legs. */
function measure(k) {
  let m = figures.get(k);
  if (!m) {
    const at = (n) => k.pivots?.[k.index?.get(n)];
    const hip = at('thighL'), knee = at('shinL'), ankle = at('footL'), hips = at('hips');
    m = hip && knee && ankle && hips ? { THIGH: hip[1] - knee[1], SHIN: knee[1] - ankle[1], HIPS: hips[1] } : { THIGH, SHIN, HIPS };
    figures.set(k, m);
  }
  ({ THIGH, SHIN, HIPS } = m);
  LEG = THIGH + SHIN;
}

/** How far the hips drop when both knees bend by these (thigh forward, knee bent) angles. */
const drop = (thigh, knee) => THIGH * (1 - Math.cos(thigh)) + SHIN * (1 - Math.cos(knee - thigh));

/** Arms down from the rest pose's A to hanging easy by the sides, elbows soft. */
function hangArms(k, out = 0) {
  k.turn('armL', 0.02, 0, -0.13 + out);
  k.turn('armR', 0.02, 0, 0.13 - out);
  k.turn('foreL', -0.16, 0.25, 0);
  k.turn('foreR', -0.16, -0.25, 0);
}

/** The sides `armed` names: 'R', 'L', or 'both' (a weapon in each hand). */
const armedSides = (armed) => (armed === 'both' ? ['L', 'R'] : armed ? [armed] : []);
/** Whether side `S` holds a weapon ready. */
const isArmed = (armed, S) => armed === S || armed === 'both';

/** A weapon held ready in the hand on side `S`: the arm forward, the elbow bent, the blade up and out. */
function ready(k, S, amount = 1) {
  const m = S === 'L' ? 1 : -1;
  k.turn(`arm${S}`, -0.42 * amount, 0, m * 0.04 * amount);
  k.turn(`fore${S}`, -0.85 * amount, m * -0.35 * amount, 0);
  k.turn(`hand${S}`, 0.25 * amount, 0, 0);
}

function breathe(k, T, heavy) {
  const b = Math.sin(T * (2.2 - heavy * 0.6));
  k.scale('chest', 1 + b * 0.01, 1 + b * 0.012, 1 + b * 0.014);
  k.turn('clavicleL', 0, 0, b * 0.012);
  k.turn('clavicleR', 0, 0, -b * 0.012);
  return b;
}

function idle(k, T, armed) {
  // Weight shifting from foot to foot, the head looking round now and then.
  const sway = Math.sin(T * 0.6);
  k.move('hips', sway * 0.012, -0.004, 0);
  k.turn('hips', 0, Math.sin(T * 0.45) * 0.04, -sway * 0.025);
  k.turn('spine', 0, 0, sway * 0.012);
  k.turn('chest', 0, 0, sway * 0.012);
  k.turn('thighL', 0.03, 0, sway * 0.025 + 0.02);
  k.turn('thighR', 0.03, 0, sway * 0.025 - 0.02);
  k.turn('shinL', 0.05 + Math.max(0, -sway) * 0.05, 0, 0);
  k.turn('shinR', 0.05 + Math.max(0, sway) * 0.05, 0, 0);
  k.turn('footL', -0.02, 0, -sway * 0.025);
  k.turn('footR', -0.02, 0, -sway * 0.025);
  k.turn('neck', Math.sin(T * 0.5) * 0.03, Math.sin(T * 0.31) * 0.12, 0);
  k.turn('head', Math.sin(T * 0.43) * 0.04, Math.sin(T * 0.37) * 0.1, 0);
  for (const S of armedSides(armed)) ready(k, S);
}

/** How far `state` has him down in a seat with his hands on his thighs (0..1): over the start of `t`, or there already with none. */
export const slouched = (state) => (state?.clip !== 'slouch' ? 0 : state.t == null ? 1 : win(state.t, 0, 0.45));

/** What the `slouch` clip lays the hands with: on each side, how far down the thigh, how far turned in. */
const LAID = { L: [0.82, 0.12], R: [0.78, 0.2] };

/**
 * Sitting easy, `s` of the way down (0..1) onto the seat `sit` has: slumped a little, the feet flat on the floor, one forward and the other
 * drawn back, the arms let hang by his sides and the hands lying on the thighs (one with a weapon in it holds that ready). He stays there,
 * looking about, a heel going now and then. `style` can have the `elbows` out further (meters past the shoulders), the knees `together`, and
 * no `thumbs`: they hang beside the thighs, and the hands lie on the palms.
 */
function slouch(k, T, s, style = {}) {
  const { lap, thigh, armed, elbows = 0.2, thumbs } = style, free = typeof k.compute === 'function' ? ['L', 'R'].filter((S) => !isArmed(armed, S)) : [];
  const each = { L: false, R: false };
  for (const S of free) each[S] = { rest: LAID[S][0], inward: LAID[S][1], over: 0.005, elbow: [elbows, 0, -0.25], sloped: true, thumb: thumbs };
  // On the way down the arms go straight to how they will be once he is there: his thighs are not yet where a hand can lie.
  const arms = free.flatMap((S) => [`arm${S}`, `fore${S}`, `hand${S}`]);
  let there = null;
  if (s < 1 && free.length) {
    const before = Float32Array.from(k.pose.flatMap((p) => [...p.rot, ...p.move, ...p.scale]));
    seatedAt(k, T, 1, style);
    handsOnThighs(k, lap, thigh, each);
    there = arms.map((n) => [...k.bone(n).rot]);
    blendPose(k, before, 0);
  }
  seatedAt(k, T, s, style);
  if (there) arms.forEach((n, i) => { const { rot } = k.bone(n); blendTurn(rot, there[i], s, rot); });
  else if (free.length) handsOnThighs(k, lap, thigh, each);
}

/** All of `slouch` but the hands. */
function seatedAt(k, T, s, { armed, together = false }) {
  const sink = THIGH * 0.873 * s, tip = 0.16 * s, sway = Math.sin(T * 0.4), restless = pos(Math.sin(T * 0.35), 0.4) * s;
  // (Tipped back, the pelvis lifts the hip joints: they are a little under it, and in front.)
  const [hips, hip] = ['hips', 'thighL'].map((n) => k.pivots?.[k.index?.get(n)] ?? [0, 0, 0]);
  const stand = LEG - sink + (hip[1] - hips[1]) * (Math.cos(tip) - 1) + (hip[2] - hips[2]) * Math.sin(tip);
  k.move('hips', 0, -sink, -0.06 * s);
  k.turn('hips', -tip, 0, 0);
  for (const [S, m, ahead, out] of together ? [['L', 1, 0.1, -0.07], ['R', -1, 0.02, -0.07]] : [['L', 1, 0.2, 0.28], ['R', -1, -0.14, 0.22]]) {
    // The shin leans `lean`; the thigh is as level as puts the ankle back at its own height over the floor (and a little over it, the heel up).
    const lean = ahead * s, heel = S === 'R' ? 0.13 * restless * (0.5 - 0.5 * Math.cos(T * 9)) : 0;
    const level = Math.acos(Math.min(1, (stand - 0.1 * heel - SHIN * Math.cos(lean)) / THIGH));
    k.turn(`thigh${S}`, tip - level, m * out * s, 0);
    k.turn(`shin${S}`, level - lean, 0, 0);
    k.turn(`foot${S}`, lean + heel, 0, 0);
    k.turn(`toes${S}`, -heel, 0, 0);
  }
  k.turn('spine', 0.26 * s, 0.03 * sway * s, 0.02 * sway * s);
  k.turn('chest', 0.2 * s, 0.02 * sway * s, 0.012 * sway * s);
  k.turn('neck', Math.sin(T * 0.5) * 0.03, Math.sin(T * 0.31) * 0.12, 0);
  k.turn('head', Math.sin(T * 0.43) * 0.04 - 0.08 * s, Math.sin(T * 0.37) * 0.14, 0);
  for (const S of armedSides(armed)) ready(k, S, 0.9 * s);
}

/**
 * Playing an instrument (see sling.js, which puts the hands on it; with none worn, the hands are held where one would be): the
 * feet apart and the weight going over from one to the other every two beats, a knee giving on each beat, the heel of the
 * other foot tapping, the head nodding to it.
 */
function play(k, T) {
  const b = T * TEMPO * Math.PI, sway = Math.sin(b / 2), beat = 0.5 + 0.5 * Math.cos(b * 2), turn = Math.sin(b / 8);
  const kneeL = 0.12 + 0.07 * beat + 0.09 * pos(-sway, 0.3), kneeR = 0.12 + 0.07 * beat + 0.09 * pos(sway, 0.3), tap = 0.16 * (1 - beat) * (0.5 + 0.5 * turn);
  k.move('hips', 0.022 * sway, -Math.max(drop(kneeL * 0.5, kneeL), drop(kneeR * 0.5, kneeR)) - 0.004, 0);
  k.turn('hips', 0.02, 0.05 * turn, -0.03 * sway);
  k.turn('spine', 0.03 + 0.012 * beat, 0.03 * sway, 0.018 * sway);
  k.turn('chest', 0.02 + 0.02 * beat, 0.04 * turn, 0.022 * sway);
  for (const [S, m, knee] of [['L', 1, kneeL], ['R', -1, kneeR]]) {
    k.turn(`thigh${S}`, -knee * 0.5, 0, 0.03 * sway + m * 0.085);
    k.turn(`shin${S}`, knee, 0, 0);
    k.turn(`foot${S}`, -knee * 0.5, 0, -m * 0.085);
  }
  k.turn('footR', tap, 0, 0);
  k.turn('toesR', -tap, 0, 0);
  // Looking down along the neck for a while, then up and out.
  k.turn('neck', 0.06 + 0.05 * beat + 0.05 * turn, 0.1 + 0.12 * turn, 0);
  k.turn('head', 0.05 + 0.08 * beat + 0.06 * turn, 0.08 + 0.12 * turn, -0.04 * sway);
  k.turn('armL', -0.45, 0, 0.3); k.turn('foreL', -1.45, 0.25, 0);
  k.turn('armR', -0.05 - 0.08 * Math.cos(b * 2), 0, -0.2); k.turn('foreR', -1.25, 0.75, 0);
}

/**
 * Singing: on his feet as in `play`, his face out to the crowd, the right hand up where a microphone is held to the mouth (singer.js
 * puts one there) and the left reaching out on the long notes and dropping back between them.
 */
function sing(k, T) {
  const line = (T * TEMPO) / 8, long = pos(Math.sin((line % 1) * Math.PI * 2 - 0.6), 0.25), sway = Math.sin((T * TEMPO * Math.PI) / 2), lift = 0.5 - 0.5 * Math.cos(line * Math.PI);
  play(k, T);
  for (const n of ['neck', 'head', 'armL', 'foreL', 'armR', 'foreR']) k.bone(n).rot.fill(0);
  hangArms(k);
  k.turn('chest', -0.05 - 0.05 * long, 0, 0);
  k.turn('neck', 0.05 + 0.02 * Math.cos(T * TEMPO * 2 * Math.PI), 0.1 * Math.sin(line * Math.PI), -0.02 * sway);
  k.turn('head', 0.02 - 0.1 * long, 0.08 * Math.sin(line * Math.PI), 0.05 * sway);
  k.turn('armL', -0.22 - 0.55 * long, 0, 0.12 + 0.35 * long * lift); k.turn('foreL', -0.5 - 0.35 * long, -0.25, 0); k.turn('handL', 0, 0, 0.35 * long);
  k.turn('armR', -0.75, 0, -0.12); k.turn('foreR', -2.0, 0.55, 0);
}

/** His feet: how far behind and ahead of the ankle they roll on, in meters. */
const FOOT = { heel: 0.05, ball: 0.115 };
const WALK = { ahead: 0.4, behind: 0.48, duty: 0.61, lift: 0.12, early: 0.3, pitch: WALK_PITCH, ride: 0.996, bob: 0.018, ...FOOT };
const RUN = { ahead: 0.235, behind: 0.48, duty: 0.37, lift: 0.2, early: 0.49, pitch: RUN_PITCH, ride: 0.95, bob: 0.02, ...FOOT };
/** The toes flat on the ground as the heel comes up off it, straightening again as the foot swings through. */
const bentToes = ({ tip, down, swing }) => pos(tip, 0.06) * (down ? 1 : 1 - ease(swing / 0.35));

function walk(k, T, speed, drift, heavy, armed) {
  const ph = (T * Math.max(0.5, speed) + drift) * (9 - heavy * 2), g = Math.sin(ph);
  // The hips swaying over the planted leg, turning with the stride; the feet staying where they are put (see walkLegs).
  const yaw = g * 0.11;
  k.turn('hips', 0, yaw, Math.sin(ph * 2) * 0.02);
  k.turn('spine', 0.03, -g * 0.05, 0);
  k.turn('chest', 0.03, -g * 0.1, 0);
  k.turn('neck', 0, g * 0.06, 0);
  k.turn('head', 0, g * 0.04, 0);
  const feet = walkLegs(k, ph, { ...WALK, yaw });
  for (const S of ['L', 'R']) k.turn(`toes${S}`, -bentToes(feet[S]), 0, 0);
  // The arms against the legs (an armed one held ready, swinging a little).
  if (isArmed(armed, 'L')) { ready(k, 'L', 0.8); k.turn('armL', g * 0.08, 0, 0); } else {
    k.turn('armL', g * 0.38, 0, 0);
    k.turn('foreL', -0.12 - pos(g) * 0.35, 0, 0);
  }
  if (isArmed(armed, 'R')) { ready(k, 'R', 0.8); k.turn('armR', -g * 0.08, 0, 0); } else {
    k.turn('armR', -g * 0.38, 0, 0);
    k.turn('foreR', -0.12 - pos(-g) * 0.35, 0, 0);
  }
  k.turn('clavicleL', 0, -g * 0.05, 0);
  k.turn('clavicleR', 0, -g * 0.05, 0);
}

function run(k, T, speed, drift, heavy, armed) {
  const ph = (T * Math.max(0.5, speed) + drift) * (15 - heavy * 3);
  // Leaning into it from the hips, the pelvis and shoulders turning against each other.
  const twist = Math.sin(ph);
  k.move('hips', 0, 0, 0.02);
  k.turn('hips', 0.12, 0.12 * twist, 0);
  k.turn('spine', 0.06, -0.05 * twist, 0);
  k.turn('chest', 0.04, -0.16 * twist, 0);
  k.turn('neck', -0.08, 0.06 * twist, 0);
  k.turn('head', -0.1, 0.05 * twist, 0);
  const { L, R } = walkLegs(k, ph, { ...RUN, yaw: 0.12 * twist, lean: 0.12 });
  for (const S of ['L', 'R']) k.turn(`toes${S}`, -bentToes(S === 'L' ? L : R), 0, 0);
  // The arms against the legs: elbows bent near square, the hands swinging from the hip up to the chest,
  // a little in across the body going forward. Each follows the other side's thigh.
  for (const [S, m, other] of [['L', 1, R], ['R', -1, L]]) {
    if (isArmed(armed, S)) { ready(k, S, 0.9); k.turn(`arm${S}`, 0.15 * other.thigh, 0, 0); continue; }
    const swing = other.thigh; // − when that leg is forward: then this arm is forward too
    // Elbows kept in by the sides; the forearms pointing ahead and a little in, not out.
    k.turn(`arm${S}`, 0.15 + swing * 1.1, 0, -m * (0.07 + 0.04 * pos(-swing)));
    k.turn(`fore${S}`, -1.45 + 0.35 * pos(swing) - 0.15 * pos(-swing), -m * (0.55 + 0.15 * pos(-swing)), 0);
    k.turn(`hand${S}`, 0.1, 0, m * 0.1);
  }
}

function jump(k, t, leap, armed) {
  const t0 = leap ? 0.18 : 0.24, drive = 0.1, air = leap ? 0.56 : 0.44;
  const liftoff = t0 + drive, touchdown = liftoff + air;
  const down = win(t, 0, t0) * (1 - win(t, t0, liftoff));
  // Give the limbs room to unwind before the feet meet the ground.
  // Keep the root trajectory, takeoff and landing times in sync with gameplay.
  const flight = win(t, t0, liftoff + 0.15) * (1 - win(t, touchdown - 0.22, touchdown));
  const arc = Math.sin(Math.max(0, Math.min(1, (t - liftoff) / air)) * Math.PI);
  // Finish absorbing the impact before the clip wraps to standing.
  const settle = touchdown + (1 - touchdown) * 0.32;
  const give = win(t, touchdown - 0.04, settle) * (1 - win(t, settle, 1));
  const bent = Math.max(down, give * 0.75);
  k.move('root', 0, (leap ? 0.32 : 0.45) * arc, 0);
  k.move('hips', 0, -drop(1.0 * bent, 1.9 * bent), 0);
  const tuck = flight * (1 - bent);
  for (const [S, lead] of [['L', 1], ['R', 0]]) {
    k.turn(`thigh${S}`, -1.0 * bent + (leap ? (lead ? -1.2 : 0.7) : -0.65) * tuck, 0, 0);
    k.turn(`shin${S}`, 1.9 * bent + (leap ? (lead ? 0.2 : 1.4) : 1.2) * tuck, 0, 0);
    k.turn(`foot${S}`, -0.9 * bent + 0.4 * tuck, 0, 0);
  }
  k.turn('spine', 0.35 * bent + (leap ? 0.18 : -0.05) * tuck, 0, 0);
  k.turn('chest', 0.12 * bent - 0.08 * tuck, 0, 0);
  k.turn('head', -0.25 * bent - 0.1 * tuck, 0, 0);
  const back = bent * (1 - give), fwd = give * 0.75;
  if (isArmed(armed, 'L')) ready(k, 'L');
  else {
    k.turn('armL', 0.9 * back - 0.55 * fwd + (leap ? -1.4 : -2.4) * tuck, 0, 0.3 * tuck);
    k.turn('foreL', -0.3 * back - 0.5 * fwd - 0.2 * tuck, 0, 0);
  }
  if (isArmed(armed, 'R')) ready(k, 'R');
  else {
    k.turn('armR', 0.9 * back - 0.55 * fwd + (leap ? 0.9 : -2.4) * tuck, 0, -0.3 * tuck);
    k.turn('foreR', -0.3 * back - 0.5 * fwd - 0.2 * tuck, 0, 0);
  }
}

/** The weapon held ready (right hand), as a keyed pose: where every swing starts and ends. */
const READY_R = { armR: [-0.42, 0, -0.04], foreR: [-0.85, 0.35, 0], handR: [0.25, 0, 0] };

/**
 * Poses at times, joined by one smooth curve: `keys` is [[t, { bone: [x, y, z] }], ...]
 * (a bone missing from a key is at 0 there). Added onto what the bones already have.
 */
function keyed(k, t, keys) {
  // One smooth curve through the keys (curve.js), not a stop at each of them.
  for (const [bone, [x, y, z]] of Object.entries(smoothKeys(keys, t))) k.turn(bone, x, y, z);
}

/** The swings, each from ready to ready: wind up, strike, follow through, recover. Times are of the clip's 0..1. */
const SWINGS = {
  // From high over the right shoulder, across and down to the left hip.
  slash: [
    [0, READY_R],
    [0.24, { chest: [-0.08, -0.45, 0.05], spine: [0, -0.15, 0], armR: [-2.5, 0, -0.35], foreR: [-0.75, 0.3, 0], handR: [0.2, 0, 0], armL: [-0.25, 0, 0.25], foreL: [-0.4, 0, 0], head: [0, 0.2, 0] }],
    [0.36, { chest: [0.15, 0.45, -0.05], spine: [0.08, 0.15, 0], armR: [-1.35, 0, 0.7], foreR: [-0.15, 0.25, 0], handR: [0.95, 0, 0], armL: [0.25, 0, 0.15], foreL: [-0.3, 0, 0], head: [0.05, -0.2, 0] }],
    [0.52, { chest: [0.22, 0.75, -0.05], spine: [0.1, 0.22, 0], armR: [-0.75, 0, 1.15], foreR: [-0.15, 0.1, 0], handR: [1.1, 0, 0], armL: [0.3, 0, 0.15], foreL: [-0.3, 0, 0], head: [0.05, -0.25, 0] }],
    [0.92, READY_R],
    [1, READY_R],
  ],
  // Straight down from overhead, both hands, the body folding into it.
  chop: [
    [0, READY_R],
    [0.24, { chest: [-0.22, -0.1, 0], spine: [-0.08, 0, 0], armR: [-2.85, 0, 0.15], foreR: [-1.1, 0.2, 0], handR: [-0.5, 0, 0], armL: [-2.75, 0, -0.35], foreL: [-1.1, -0.4, 0], handL: [-0.4, 0, 0], head: [-0.15, 0, 0] }],
    [0.36, { chest: [0.3, 0, 0], spine: [0.15, 0, 0], armR: [-1.45, 0, 0.35], foreR: [-0.2, 0.2, 0], handR: [0.85, 0, 0], armL: [-1.3, 0, -0.45], foreL: [-0.4, -0.3, 0], handL: [0.7, 0, 0], head: [0.15, 0, 0] }],
    [0.52, { chest: [0.38, 0, 0], spine: [0.2, 0, 0], armR: [-0.95, 0, 0.35], foreR: [-0.15, 0.2, 0], handR: [1.0, 0, 0], armL: [-0.85, 0, -0.45], foreL: [-0.35, -0.3, 0], handL: [0.85, 0, 0], head: [0.2, 0, 0] }],
    [0.92, READY_R],
    [1, READY_R],
  ],
  // Drawn back by the hip, then driven straight out, the point first.
  thrust: [
    [0, READY_R],
    [0.24, { chest: [0, -0.45, 0], armR: [0.25, 0, -0.15], foreR: [-1.5, 0.5, 0], handR: [1.0, 0, 0], armL: [-0.6, 0, 0.35], foreL: [-0.6, 0, 0] }],
    [0.36, { chest: [0.08, 0.35, 0], spine: [0.06, 0.1, 0], armR: [-1.45, 0, 0.3], foreR: [-0.05, 0.15, 0], handR: [1.25, 0, 0], armL: [0.35, 0, 0.25], foreL: [-0.3, 0, 0] }],
    [0.5, { chest: [0.1, 0.4, 0], spine: [0.08, 0.12, 0], armR: [-1.5, 0, 0.3], foreR: [-0.02, 0.15, 0], handR: [1.25, 0, 0], armL: [0.35, 0, 0.25], foreL: [-0.3, 0, 0] }],
    [0.92, READY_R],
    [1, READY_R],
  ],
  // Overhand and heavy: right up behind the head and all the way down.
  smite: [
    [0, READY_R],
    [0.26, { chest: [-0.25, -0.3, 0], spine: [-0.08, -0.1, 0], armR: [-3.0, 0, -0.1], foreR: [-1.6, 0.3, 0], handR: [-0.6, 0, 0], armL: [-0.6, 0, 0.4], foreL: [-0.5, 0, 0], head: [-0.1, 0.1, 0] }],
    [0.38, { chest: [0.35, 0.2, 0], spine: [0.15, 0.05, 0], armR: [-1.3, 0, 0.45], foreR: [-0.1, 0.2, 0], handR: [1.0, 0, 0], armL: [0.3, 0, 0.2], foreL: [-0.3, 0, 0], head: [0.15, -0.05, 0] }],
    [0.55, { chest: [0.45, 0.3, 0], spine: [0.22, 0.08, 0], armR: [-0.75, 0, 0.55], foreR: [-0.1, 0.15, 0], handR: [1.15, 0, 0], armL: [0.3, 0, 0.2], foreL: [-0.3, 0, 0], head: [0.2, -0.05, 0] }],
    [0.92, READY_R],
    [1, READY_R],
  ],
  // A straight right, from a guard with the fists up by the chin and the elbows in: the hip and shoulder
  // turning through it, the fist turning over palm down as the arm straightens, the left drawn back to the cheek.
  punch: [
    [0, { armR: [-0.82, 0.3, 0.42], foreR: [-2.12, 0.91, 0], armL: [-0.76, -0.32, -0.06], foreL: [-1.8, -0.69, 0] }],
    [0.22, { chest: [0, -0.4, 0], armR: [-0.71, 0.3, 0.42], foreR: [-2.19, 0.91, 0], armL: [-0.76, -0.32, -0.06], foreL: [-1.8, -0.69, 0] }],
    [0.34, { chest: [0.05, 0.55, 0], spine: [0, 0.15, 0], armR: [-1.56, -0.14, -0.49], foreR: [0.3, 1.42, 0], armL: [-1.16, -0.51, 0.15], foreL: [-1.75, -0.8, 0] }],
    [0.48, { chest: [0.05, 0.55, 0], spine: [0, 0.15, 0], armR: [-1.56, -0.14, -0.49], foreR: [0.3, 1.42, 0], armL: [-1.16, -0.51, 0.15], foreL: [-1.75, -0.8, 0] }],
    [0.9, { armR: [-0.82, 0.3, 0.42], foreR: [-2.12, 0.91, 0], armL: [-0.76, -0.32, -0.06], foreL: [-1.8, -0.69, 0] }],
    [1, { armR: [-0.82, 0.3, 0.42], foreR: [-2.12, 0.91, 0], armL: [-0.76, -0.32, -0.06], foreL: [-1.8, -0.69, 0] }],
  ],
  // Both hands drawn in to the chest, then pushed out.
  shove: [
    [0, {}],
    [0.24, { chest: [-0.08, 0, 0], armR: [-0.35, 0, 0.1], foreR: [-1.8, 0.5, 0], handR: [0, 0, -0.9], armL: [-0.35, 0, -0.1], foreL: [-1.8, -0.5, 0], handL: [0, 0, 0.9] }],
    [0.36, { chest: [0.15, 0, 0], spine: [0.08, 0, 0], armR: [-1.4, 0, 0.35], foreR: [-0.15, 0.3, 0], handR: [-0.4, 0, -1.0], armL: [-1.4, 0, -0.35], foreL: [-0.15, -0.3, 0], handL: [-0.4, 0, 1.0] }],
    [0.52, { chest: [0.15, 0, 0], spine: [0.08, 0, 0], armR: [-1.4, 0, 0.35], foreR: [-0.15, 0.3, 0], handR: [-0.4, 0, -1.0], armL: [-1.4, 0, -0.35], foreL: [-0.15, -0.3, 0], handL: [-0.4, 0, 1.0] }],
    [0.92, {}],
    [1, {}],
  ],
};

/** A key's left arm, forearm and hand turned as the mirror of its right ones: where the left starts from to close on the same grip. */
const mirrored = ([t, pose]) => {
  // At ready the left hand is still its own.
  if (pose === READY_R) return [t, pose];
  const out = { ...pose };
  for (const b of ['arm', 'fore', 'hand']) if (pose[`${b}R`]) { const [x, y, z] = pose[`${b}R`]; out[`${b}L`] = [x, -y, -z]; }
  return [t, out];
};

/**
 * The weapon swings with both hands on the grip (a two-handed weapon, `style.both`): the same
 * swings, the sword arm kept nearer the middle so the left hand can reach the grip under the right,
 * and the left arm mirroring it, from where the human closes the left hand on the grip.
 */
const BOTH = Object.fromEntries(Object.entries({
  // Over the right shoulder, down through the middle and across to the left hip.
  slash: [
    [0, READY_R],
    [0.24, { chest: [-0.08, -0.4, 0.05], spine: [0, -0.12, 0], armR: [-2.6, 0, -0.5], foreR: [-0.9, 0.3, 0], handR: [0.2, 0, 0], head: [0, 0.2, 0] }],
    [0.3, { chest: [0.02, -0.05, 0], spine: [0.03, 0, 0], armR: [-2.2, 0.35, -0.25], foreR: [-0.5, 0.3, 0], handR: [0.7, 0, 0], head: [0.02, 0.05, 0] }],
    SWINGS.slash[2],
    SWINGS.slash[3],
    [0.92, READY_R],
    [1, READY_R],
  ],
  // Straight down from overhead, the hands over the head's middle.
  chop: [
    [0, READY_R],
    [0.24, { chest: [-0.22, -0.1, 0], spine: [-0.08, 0, 0], armR: [-2.85, 0, -0.3], foreR: [-1.1, 0.2, 0], handR: [-0.5, 0, 0], head: [-0.15, 0, 0] }],
    [0.3, { chest: [0.05, 0, 0], spine: [0.03, 0, 0], armR: [-2.3, 0.3, -0.15], foreR: [-0.6, 0.25, 0], handR: [0.3, 0, 0], head: [0, 0, 0] }],
    [0.36, { chest: [0.3, 0, 0], spine: [0.15, 0, 0], armR: [-1.45, 0.25, 0.2], foreR: [-0.2, 0.2, 0], handR: [0.85, 0, 0], head: [0.15, 0, 0] }],
    [0.52, { chest: [0.38, 0, 0], spine: [0.2, 0, 0], armR: [-0.95, 0.2, 0.25], foreR: [-0.15, 0.2, 0], handR: [1.0, 0, 0], head: [0.2, 0, 0] }],
    [0.92, READY_R],
    [1, READY_R],
  ],
  thrust: SWINGS.thrust,
  // Overhand: up behind the head and all the way down through the middle.
  smite: [
    SWINGS.smite[0],
    SWINGS.smite[1],
    [0.32, { chest: [0.05, 0.05, 0], spine: [0.03, 0, 0], armR: [-2.3, 0.3, -0.15], foreR: [-0.7, 0.25, 0], handR: [0.4, 0, 0], head: [0, 0, 0] }],
    SWINGS.smite[2],
    SWINGS.smite[3],
    [0.92, READY_R],
    [1, READY_R],
  ],
}).map(([name, keys]) => [name, keys.map(mirrored)]));

function attack(k, t, style, T = 0) {
  const heavy = style.heavy ?? 0;
  // Heavier is slower into the swing (the same shape, later).
  const tt = heavy ? Math.min(1, t / (1 + heavy * 0.25)) : t;
  // A fighting move (martial.js): made from its stance, ending in it.
  if (MOVE_DATA[style.attack]) { performMove(k, style.attack, tt, T, style); return; }
  const kind = SWINGS[style.attack] ? style.attack : 'slash';
  // A step into it with the left foot, the weight going onto it as the blow lands, then back.
  const s = win(tt, 0.2, 0.36) * (1 - win(tt, 0.6, 0.92));
  k.move('root', 0, 0, 0.1 * s);
  k.move('hips', 0, -drop(0.4 * s, 0.55 * s), 0);
  k.turn('hips', 0, -0.12 * s, 0);
  k.turn('thighL', -0.4 * s, 0, 0); k.turn('shinL', 0.5 * s, 0, 0); k.turn('footL', -0.1 * s, 0, 0);
  k.turn('thighR', 0.3 * s, 0, 0); k.turn('shinR', 0.2 * s, 0, 0); k.turn('footR', 0.15 * s, 0, 0); k.turn('toesR', -0.35 * s, 0, 0);
  // A weapon in each hand: a one-two, the right striking over the first two-thirds of the clip and the left,
  // the mirror of the same swing, over the last two-thirds, as the right recovers; the body turning with each.
  if (style.armed === 'both' && SWINGS[kind] && !['punch', 'shove'].includes(kind)) {
    keyed(k, Math.min(1, tt / 0.65), SWINGS[kind].map(([t, pose]) => [t, rightOnly(pose)]));
    keyed(k, Math.max(0, (tt - 0.35) / 0.65), SWINGS[kind].map(([t, pose]) => [t, leftMirror(pose)]));
    return;
  }
  // The chop is always made with both hands.
  keyed(k, tt, ((style.both || kind === 'chop') && BOTH[kind]) || SWINGS[kind]);
}

/** A swing's key with the left arm left out (it swings its own way, dual wielding). */
const rightOnly = (pose) => Object.fromEntries(Object.entries(pose).filter(([b]) => !/^(arm|fore|hand)L$/.test(b)));
/** A swing's key mirrored onto the left: the right arm's turns as the left's, the body's turns the other way. */
function leftMirror(pose) {
  const out = {};
  for (const [b, [x, y, z]] of Object.entries(pose)) {
    if (/^(arm|fore|hand)R$/.test(b)) out[b.replace(/R$/, 'L')] = [x, -y, -z];
    else if (/^(chest|spine|head)$/.test(b)) out[b] = [0, -y * 0.8, -z * 0.8];
  }
  return out;
}

function talking(k, T, { talk = 1, think = 0, listen = 0, beat = 0 } = {}, armed) {
  const free = ['L', 'R'].filter((S) => !isArmed(armed, S));
  for (const S of free) {
    const m = S === 'L' ? 1 : -1, ph = T * (S === 'L' ? 1.7 : 1.3) + (S === 'L' ? 0 : 2);
    const g = (Math.sin(ph) * 0.5 + 0.5) * talk;
    k.turn(`arm${S}`, -0.35 * g - 0.15 * beat, 0, m * 0.08 * g);
    k.turn(`fore${S}`, -0.9 * g - 0.2 * beat, -m * 0.4 * g, 0);
    k.turn(`hand${S}`, 0, 0, m * 0.5 * g);
  }
  k.turn('head', Math.sin(T * 3.1) * 0.03 * talk + 0.1 * beat - 0.1 * think, Math.sin(T * 0.9) * 0.08 * talk, 0.1 * think);
  if (listen) k.turn('head', 0.06 * listen, 0, 0.06 * listen);
}

export function moveHuman(k, state = {}, style = {}) {
  const { clip = 'idle', t = 0, time = 0, seed = 0, speed = 1, drift = 0 } = state;
  const T = time + seed;
  if (typeof k === 'object' && k) measure(k);
  const heavy = style.heavy ?? 0;
  const armed = style.armed ?? null;
  breathe(k, T, heavy);
  hangArms(k);
  switch (clip) {
    case 'talk':
      idle(k, T, armed);
      talking(k, T, state, armed);
      break;
    case 'yell': {
      // Shouting: planted wide, the chest thrown out and the head driven forward with each breath of it, fists clenched by the hips.
      const cycle = 2.2, into = ((T % cycle) + cycle) % cycle;
      const on = win(into, 0, 0.15) * (1 - win(into, cycle - 0.45, cycle - 0.25));
      const shake = 0.012 * Math.sin(T * 31);
      k.move('hips', 0, -0.03, 0);
      k.turn('thighL', -0.08, 0, 0.1); k.turn('thighR', 0.06, 0, -0.1);
      k.turn('shinL', 0.14, 0, 0); k.turn('shinR', 0.12, 0, 0);
      k.turn('footL', -0.06, 0, -0.1); k.turn('footR', -0.06, 0, 0.1);
      k.turn('spine', 0.1 + 0.06 * on, 0, 0);
      k.turn('chest', -0.12 * on - 0.04, 0, 0);
      k.scale('chest', 1 + 0.02 * on, 1 + 0.015 * on, 1 + 0.03 * on);
      k.turn('neck', 0.25 * on + shake, 0, 0);
      k.turn('head', -0.32 * on - shake, 0, 0);
      for (const [S, m] of [['L', 1], ['R', -1]]) {
        if (isArmed(armed, S)) { ready(k, S, 1); continue; }
        k.turn(`arm${S}`, 0.22 + 0.12 * on, 0, m * 0.04);
        k.turn(`fore${S}`, -0.35 - 0.2 * on, m * 0.3, 0);
        k.turn(`clavicle${S}`, 0, 0, m * 0.05 * on);
      }
      break;
    }
    case 'play': play(k, T); break;
    case 'sing': sing(k, T); break;
    case 'walk': walk(k, T, speed, drift, heavy, armed); break;
    case 'run': run(k, T, speed, drift, heavy, armed); break;
    case 'jump': case 'leap': jump(k, t, clip === 'leap', armed); break;
    case 'attack':
      attack(k, t, style, T);
      if (state.aloft && !LEGGED.test(style.attack)) hangLegs(k);
      break;
    case 'fly': fly(k, t, T, state, style); break;
    case 'dance': dance(k, state.dance ?? style.dance ?? 'bounce', T, speed, drift); break;
    case 'bow': bow(k, t, { ...style, bow: state.bow ?? style.bow }); break;
    case 'stance': holdStance(k, state.stance ?? style.stance ?? 'boxing', T, style); break;
    case 'wave': {
      // A hello: the upper arm lifted out and a little forward, the elbow well bent so the open hand is up by the shoulder, and the
      // forearm rocking from side to side from the elbow. `state.hand` ('L' or 'R') is the one that waves (the right, unless it holds
      // something). Given a `t`, the arm is raised and lowered over it; with none, the wave goes on.
      idle(k, T, armed);
      const S = state.hand ?? (isArmed(armed, 'R') ? 'L' : 'R'), m = S === 'L' ? 1 : -1;
      const up = 't' in state ? win(t, 0, 0.2) * (1 - win(t, 0.82, 1)) : 1;
      const wag = Math.sin(T * 8);
      k.turn(`clavicle${S}`, 0, 0, m * 0.1 * up);
      k.turn(`arm${S}`, -0.5 * up, 0, m * 0.8 * up);
      k.turn(`fore${S}`, 0, 0, m * (1.75 + 0.3 * wag) * up);
      k.turn(`hand${S}`, 0, 0, m * wag * 0.2 * up);
      k.turn('chest', 0, 0.05 * up * m, 0);
      k.turn('head', 0.02 * up, -0.12 * up * m, -m * 0.06 * up);
      break;
    }
    case 'cast': {
      const up = win(t, 0, 0.3), go = win(t, 0.3, 0.42), back = win(t, 0.65, 1), lift = up * (1 - back);
      k.turn('chest', -0.12 * lift + 0.08 * go * (1 - back), 0, 0);
      k.turn('head', -0.15 * lift, 0, 0);
      k.turn('armR', -1.9 * lift, 0, -0.25 * lift);
      k.turn('foreR', -0.3 * lift, 0, 0);
      k.turn('armL', -1.2 * lift - 0.5 * go * (1 - back), 0, 0.5 * lift);
      k.turn('foreL', -0.5 * lift, 0, 0);
      k.move('hips', 0, 0.02 * lift, 0);
      break;
    }
    case 'hit': {
      // Struck: snapped back from the waist, a step back to catch it, the free arm up to guard; then square again.
      const keys = [
        [0, {}],
        [0.08, { spine: [-0.3, 0.12, 0.08], chest: [-0.15, 0.1, 0], neck: [-0.15, 0, 0], head: [-0.3, 0.25, 0.1], armL: [-0.9, 0, 0.15], foreL: [-1.7, -0.3, 0], thighR: [0.25, 0, 0], shinR: [0.3, 0, 0], thighL: [-0.12, 0, 0], shinL: [0.25, 0, 0], ...(armed ? {} : { armR: [-0.7, 0, -0.1], foreR: [-1.6, 0.3, 0] }) }],
        [0.3, { spine: [-0.12, 0.05, 0.03], chest: [-0.05, 0.05, 0], head: [-0.1, 0.1, 0.05], armL: [-0.45, 0, 0.1], foreL: [-1.0, -0.2, 0], thighR: [0.12, 0, 0], shinR: [0.2, 0, 0], shinL: [0.12, 0, 0], ...(armed ? {} : { armR: [-0.3, 0, 0], foreR: [-0.8, 0.2, 0] }) }],
        [0.7, {}],
        [1, {}],
      ];
      keyed(k, t, keys);
      const back = win(t, 0, 0.08) * (1 - win(t, 0.3, 0.7));
      k.move('root', 0, 0, -0.08 * back);
      k.move('hips', 0, -0.025 * back, 0);
      for (const S of armedSides(armed)) ready(k, S, 1 - 0.3 * back);
      break;
    }
    case 'ko': {
      // The knees go, down onto them; then over backward onto his back, one knee up.
      const keys = [
        [0, {}],
        [0.3, { thighL: [-0.25, 0, 0.05], shinL: [1.6, 0, 0], footL: [0.5, 0, 0], thighR: [-0.1, 0, -0.05], shinR: [1.75, 0, 0], footR: [0.5, 0, 0], spine: [0.35, 0, 0.05], chest: [0.15, 0, 0], head: [0.45, 0.1, 0], armL: [-0.15, 0, 0.05], armR: [-0.15, 0, -0.05], foreL: [-0.3, 0, 0], foreR: [-0.3, 0, 0] }],
        [0.75, { hips: [-1.52, 0, 0], thighL: [-0.08, 0, 0.08], shinL: [0.12, 0, 0], footL: [0.35, 0, 0], thighR: [-0.75, 0, -0.06], shinR: [1.3, 0, 0], footR: [-0.2, 0, 0], spine: [0.05, 0, 0], head: [-0.15, 0.6, 0], armL: [0.2, 0, 1.05], foreL: [-0.05, 0, 0], armR: [0.2, 0, -0.95], foreR: [-0.1, 0, 0] }],
        [1, { hips: [-1.52, 0, 0], thighL: [-0.08, 0, 0.08], shinL: [0.12, 0, 0], footL: [0.35, 0, 0], thighR: [-0.75, 0, -0.06], shinR: [1.3, 0, 0], footR: [-0.2, 0, 0], spine: [0.05, 0, 0], head: [-0.15, 0.6, 0], armL: [0.2, 0, 1.05], foreL: [-0.05, 0, 0], armR: [0.2, 0, -0.95], foreR: [-0.1, 0, 0] }],
      ];
      keyed(k, t, keys);
      // Kneeling: the hips down as far as the shins are long; lying: the back of the pelvis on the ground.
      const kneel = win(t, 0, 0.3), fall = win(t, 0.3, 0.75);
      const kneelDrop = THIGH + 0.02;
      k.move('hips', 0, -kneelDrop * kneel * (1 - fall) - (HIPS - 0.11) * fall, -0.06 * kneel * (1 - fall) - 0.35 * fall);
      break;
    }
    case 'sit': case 'read': {
      // Onto a seat as high as the knee: the thighs level, the shins straight down, the hands on the thighs.
      // Reading, the same, a little forward over the book, the head bowed to it and the hands up holding it
      // (where a book is held, the hands are brought to its edges: see carry.js).
      const s = win(t, 0, 0.45);
      if (clip === 'read') {
        k.move('hips', 0, -drop(1.52 * s, 1.52 * s) * 0.92, -0.06 * s);
        k.turn('thighL', -1.52 * s, 0, 0.1 * s); k.turn('shinL', 1.5 * s, 0, -0.03 * s);
        k.turn('thighR', -1.52 * s, 0, -0.1 * s); k.turn('shinR', 1.5 * s, 0, 0.03 * s);
        k.turn('spine', 0.06 * s, 0, 0); k.turn('chest', 0.05 * s, 0, 0);
        k.turn('armL', -0.35 * s, 0, 0.1 * s); k.turn('foreL', -1.5 * s, 0, 0);
        k.turn('armR', -0.35 * s, 0, -0.1 * s); k.turn('foreR', -1.5 * s, 0, 0);
        // Breathing slowly, the head now and then following the line down the page.
        k.turn('neck', 0.1 * s, 0, 0);
        k.turn('head', (0.18 + 0.03 * Math.sin(T * 0.6)) * s, 0.05 * Math.sin(T * 0.23), 0);
        break;
      }
      k.move('hips', 0, -drop(1.52 * s, 1.52 * s) * 0.92, -0.06 * s);
      k.turn('thighL', -1.52 * s, 0, 0.06 * s); k.turn('shinL', 1.52 * s, 0, 0);
      k.turn('thighR', -1.52 * s, 0, -0.06 * s); k.turn('shinR', 1.52 * s, 0, 0);
      k.turn('spine', -0.05 * s, 0, 0);
      k.turn('armL', -0.5 * s, 0, 0); k.turn('foreL', -0.6 * s, 0, 0);
      k.turn('armR', -0.5 * s, 0, 0); k.turn('foreR', -0.6 * s, 0, 0);
      k.turn('head', Math.sin(T * 0.5) * 0.04, Math.sin(T * 0.37) * 0.2, 0);
      break;
    }
    // Sitting easy.
    case 'slouch': slouch(k, T, slouched(state), style); break;
    case 'win': {
      const up = win(t, 0, 0.3) * (state.loop ? 1 - win(t, 0.65, 1) : 1);
      const hop = Math.max(0, Math.sin(Math.min(1, t / 0.5) * Math.PI)) * 0.08;
      k.move('root', 0, hop, 0);
      k.turn('armR', -2.7 * up, 0, -0.25 * up);
      k.turn('foreR', -0.2 * up, 0, 0);
      k.turn('armL', 0, 0, 0.5 * up);
      k.turn('foreL', -0.9 * up, 0, 0);
      k.turn('chest', -0.1 * up, 0, 0);
      k.turn('head', -0.2 * up, 0, 0);
      break;
    }
    // Flipping a coin: standing easy (the hand that flips it, the coin and the head are posed by the human).
    case 'flip':
    case 'idle':
    default: idle(k, T, armed);
  }
  style.after?.(k, state, T);
  return LEG;
}
