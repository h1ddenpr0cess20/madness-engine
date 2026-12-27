import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createFootballPlayer, createHero, createHockeyPlayer, createHuman, createReferee, CLIPS } from '../src/people/index.js';
import { createSenatorBurnout } from '../src/people/burnout.js';
import { createInkMan } from '../src/people/ink.js';
import { createRobot } from '../src/people/robot.js';
import { createShonen } from '../src/people/shonen.js';
import * as ANGST_FEMALE from '../src/people/shonen/angst_female.js';
import * as ANGST_MALE from '../src/people/shonen/angst_male.js';
import * as HEROINE from '../src/people/shonen/heroine.js';
import { createKatana } from '../src/weapons/katana.js';

const SIDES = [['L', 1], ['R', -1]];
const pointOf = (k, name) => k.point(name, k.pivots[k.index.get(name)]);
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
/** Where `p` is over the line from the hip to the knee on side `S`: how far down it (0..1), how far over it, and how far out to that side (meters). */
function overThigh(k, S, m, p) {
  const hip = pointOf(k, `thigh${S}`), knee = pointOf(k, `shin${S}`), run = knee.map((v, i) => v - hip[i]), down = (p[2] - hip[2]) / run[2];
  return { down, up: p[1] - hip[1] - down * run[1], out: m * (p[0] - hip[0] - down * run[0]) };
}
/** He sits with each hand on its thigh, palm down, his arms by his sides and his feet where he stands on them. */
function sitsEasy(who, k, stood, { up = [0.06, 0.2] } = {}) {
  for (const [S, m] of SIDES) {
    const knuckles = overThigh(k, S, m, pointOf(k, `middle1${S}`)), wrist = overThigh(k, S, m, pointOf(k, `hand${S}`)), at = `${who}, ${S}: ${JSON.stringify({ knuckles, wrist })}`;
    assert.ok(knuckles.down > 0.65 && knuckles.down < 1.02 && Math.abs(knuckles.out) < 0.06, `the hand is on the thigh, toward the knee (${at})`);
    assert.ok(knuckles.up > up[0] && knuckles.up < up[1], `it lies on it, neither in it nor over it (${at})`);
    assert.ok(Math.abs(wrist.out) < 0.09 && wrist.down > 0.2, `the forearm comes to it from behind (${at})`);
    const elbow = pointOf(k, `fore${S}`), shoulder = pointOf(k, `arm${S}`);
    assert.ok(m * (elbow[0] - shoulder[0]) < 0.15 && elbow[1] < shoulder[1] - 0.15, `${who}, ${S}: the elbow hangs by his side (${(m * (elbow[0] - shoulder[0])).toFixed(3)} m out)`);
    // (The one drawn back has its heel up now and then.)
    if (stood) assert.ok(Math.abs(pointOf(k, `foot${S}`)[1] - stood[S]) < 0.025, `${who}: the ${S} foot is on the floor`);
  }
}
const ankles = (h) => { h.pose({ clip: 'idle', time: 0 }); return Object.fromEntries(SIDES.map(([S]) => [S, pointOf(h.skeleton, `foot${S}`)[1]])); };

const PEOPLE = {
  'a man': () => createHuman(GFX, { detail: 0.4, glasses: null }),
  'a heavy man': () => { const h = createHuman(GFX, { detail: 0.4, glasses: null }); h.customize({ build: 'heavy', weight: 1 }); return h; },
  'a woman': () => createHuman(GFX, { sex: 'female', detail: 0.4, glasses: null }),
  'a woman in a skirt': () => createHuman(GFX, { sex: 'female', detail: 0.4, glasses: null, outfit: ['bra', 'briefs', 'tank', 'skirt', 'boots'] }),
  'the robot': () => createRobot(GFX, {}),
  'the ink man': () => createInkMan(GFX, {}),
  'the burnout': () => createSenatorBurnout(GFX, {}),
  'the fighter': () => createShonen(GFX),
  'the heroine': () => createShonen(GFX, { figure: HEROINE }),
  'a hero': () => createHero(GFX, {}),
};

test('sitting easy, everyone has their hands on their thighs and their feet on the floor, and stays there', async () => {
  assert.ok(CLIPS.includes('slouch'));
  for (const [who, make] of Object.entries(PEOPLE)) {
    const h = await make(), stood = ankles(h);
    h.pose({ clip: 'slouch', t: 1, time: 0 });
    sitsEasy(who, h.skeleton, stood);
    const hips = pointOf(h.skeleton, 'hips');
    // With no `t` he is sitting already, however long it has been.
    for (const time of [0, 1.7, 40]) {
      h.pose({ clip: 'slouch', time });
      sitsEasy(`${who} at ${time} s`, h.skeleton, stood);
      assert.ok(far(pointOf(h.skeleton, 'hips'), hips) < 0.01, `${who} stays in the seat at ${time} s`);
    }
  }
});

/** How far the lowest of the hand on side `S` is over the trousers under it, as they are drawn (less than nothing, in them). */
function gapUnder(h, S, m) {
  const trousers = h.parts.find((p) => p.name === 'track pants'), hands = h.parts.find((p) => p.name === 'hands'), P = trousers.position.array, I = trousers.data.index, H = hands.position.array;
  const { skinIndex, skinWeight } = hands.data, hand = new RegExp(`^(hand|index|middle|ring|pinky)\\d?${S}$`), names = h.skeleton.names;
  const tris = [], over = pointOf(h.skeleton, `middle1${S}`);
  for (let i = 0; i < I.length; i += 3) {
    const tri = [I[i], I[i + 1], I[i + 2]].map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
    if (tri.every((p) => m * p[0] > 0) && Math.hypot(tri[0][0] - over[0], tri[0][2] - over[2]) < 0.16) tris.push(tri);
  }
  let gap = Infinity;
  for (let v = 0; v < hands.data.count; v += 2) {
    if (![0, 1, 2, 3].some((j) => skinWeight[v * 4 + j] > 0.5 && hand.test(names[skinIndex[v * 4 + j]]))) continue;
    const x = H[v * 3], z = H[v * 3 + 2];
    let top = -Infinity;
    for (const [a, b, c] of tris) {
      const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d, w = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
      if (u >= 0 && w >= 0 && u + w <= 1) top = Math.max(top, a[1] + u * (b[1] - a[1]) + w * (c[1] - a[1]));
    }
    if (top > -Infinity) gap = Math.min(gap, H[v * 3 + 1] - top);
  }
  return gap;
}

test('both Angsts sit easy in everything they wear: hands down on the jeans, the arms not out in front of them', () => {
  for (const [who, figure] of [['he', ANGST_MALE], ['she', ANGST_FEMALE]]) {
    const h = createShonen(GFX, { figure });
    assert.equal(h.choices.uniforms.length, 6);
    for (const uniform of h.choices.uniforms) {
      h.setLook({ uniform });
      const stood = ankles(h);
      h.pose({ clip: 'slouch', t: 1, time: 0 });
      sitsEasy(`${who} in ${uniform}`, h.skeleton, stood);
      for (const [S, m] of SIDES) { const gap = gapUnder(h, S, m); assert.ok(gap > -0.003 && gap < 0.02, `${who} in ${uniform}: the ${S} hand is ${(gap * 1000).toFixed(1)} mm over the jeans`); }
    }
  }
});

/** The hands of `h` going into the clip from standing, sixty frames a second: the most one moves in a frame, and the most that changes from one to the next. */
function goingDown(h, seconds = 0.8) {
  const k = h.skeleton, hands = () => SIDES.map(([S]) => pointOf(k, `hand${S}`));
  h.pose({ clip: 'idle', time: 0 });
  const stood = hands();
  let last = null, before = null, step = 0, jolt = 0, start = 0;
  for (let i = 0; i <= seconds * 60; i++) {
    h.pose({ clip: 'slouch', t: i / 60, time: i / 60 });
    const now = hands();
    if (!last) start = Math.max(...now.map((p, j) => far(p, stood[j])));
    const moved = last && now.map((p, j) => p.map((v, a) => v - last[j][a]));
    if (moved) step = Math.max(step, ...moved.map((v) => Math.hypot(...v)));
    if (before) jolt = Math.max(jolt, ...moved.map((v, j) => far(v, before[j])));
    before = moved; last = now;
  }
  return { start, step, jolt };
}

test('he sits down from standing without a jump, his arms going straight to where they lie', async () => {
  const angst = (figure, uniform) => () => { const h = createShonen(GFX, { figure }); h.setLook({ uniform }); return h; };
  for (const [who, make] of Object.entries({ ...PEOPLE, 'Angst in the hoodie': angst(ANGST_MALE, 'hoodie'), 'the other in the overshirt': angst(ANGST_FEMALE, 'overshirt') })) {
    const { start, step, jolt } = goingDown(await make()), mm = (v) => `${(v * 1000).toFixed(1)} mm`;
    assert.ok(start < 0.02, `${who} starts from standing (${mm(start)} from it)`);
    assert.ok(step < 0.03, `${who}: a hand moves ${mm(step)} in a frame`);
    assert.ok(jolt < 0.015, `${who}: a hand's step changes by ${mm(jolt)} from one frame to the next`);
  }
});

test('a hand with a weapon in it keeps it ready, and the other lies on its thigh', () => {
  for (const [who, h] of [['a man', createHuman(GFX, { detail: 0.4, glasses: null })], ['Angst', createShonen(GFX, { figure: ANGST_MALE })]]) {
    h.hold(createKatana(GFX));
    h.pose({ clip: 'slouch', t: 1, time: 0 });
    const [free, armed] = SIDES.map(([S, m]) => overThigh(h.skeleton, S, m, pointOf(h.skeleton, `middle1${S}`)));
    assert.ok(Math.abs(free.out) < 0.06 && free.down > 0.65 && free.down < 1.02 && free.up < 0.2, `${who}: the free hand is on the thigh (${JSON.stringify(free)})`);
    assert.ok(armed.out > 0.08, `${who}: the armed one is held out beside him (${JSON.stringify(armed)})`);
  }
});

test('an athlete in pads lets his hands down onto them, and gets up from there without a jump', async () => {
  for (const [who, make] of Object.entries({ 'the hockey player': createHockeyPlayer, 'the football player': createFootballPlayer, 'the referee': createReferee })) {
    const h = await make(GFX, {}), k = h.skeleton, stood = ankles(h);
    h.pose({ clip: 'slouch', t: 1, time: 0 });
    sitsEasy(who, k, stood, { up: [0.1, 0.25] });
    const sat = SIDES.map(([S]) => pointOf(k, `middle3${S}`)), moved = () => Math.max(...SIDES.map(([S], i) => far(pointOf(k, `middle3${S}`), sat[i])));
    h.freeze();
    h.pose({ clip: 'idle', time: 0, from: 'frozen', mix: 0 });
    assert.ok(moved() < 0.003, `${who}, getting up: his fingers jump ${(moved() * 1000).toFixed(1)} mm`);
    h.pose({ clip: 'slouch', time: 0, from: 'frozen', mix: 0.02 });
    assert.ok(moved() < 0.004, `${who}, staying: his fingers jump ${(moved() * 1000).toFixed(1)} mm`);
  }
});
