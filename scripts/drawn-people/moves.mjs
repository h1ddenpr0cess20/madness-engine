// Every move a drawn person has, as the engine itself poses him, for blend.py to key his Blender rig with.
//
//   node scripts/drawn-people/moves.mjs paint|accountant|senator|burnout|chestnut <out.json>
//
// Writes { rate, names, grips: { L, R }, moves: [{ name, loop, frames }] }: each frame is every bone's matrix (3×4, row-major, rest → posed, in the
// engine's space), `rate` of them a second, and `grips` where a grip lies in each closed hand, at rest.
import { writeFileSync } from 'node:fs';
import { drape } from '../../src/people/chestnut.js';
import * as GFX from '../../src/gfx/index.js';
import { BOWS, CLIPS, DANCES, MOVES, STANCES, chestnutPortrait, createAccountant, createChestnut, createPaintGuy, createSenatorBanhammer, createSenatorBurnout } from '../../src/people/index.js';
import { fistRound, heldRest } from '../../src/people/shonen/grip.js';

// Chestnut's long jaw and rolled cuffs need the actual swept path on
// every Blender frame, particularly through the fastest floorwork.
const [who, out] = process.argv.slice(2), RATE = who === 'chestnut' ? 24 : 12;
const { FINGERS } = await import(`../../src/people/${who}/data.js`);
const man = { chestnut: createChestnut, paint: createPaintGuy, accountant: createAccountant, senator: createSenatorBanhammer, burnout: createSenatorBurnout }[who](GFX), k = man.skeleton;

/** Clips that go round, and how long once round is (seconds). */
const LOOPS = { idle: 4, walk: (2 * Math.PI) / 9, run: (2 * Math.PI) / 15, talk: 4, sing: 4, play: 4, read: 4, yell: 2 };
/** And how long the ones that are done once take, when not a second. */
const LONG = { sit: 0.8, ko: 1.2, win: 1.5, bow: 2, flip: 1.4 };
const round = (state, long) => ({ long, loop: true, at: (s) => {
  const now = { ...state, time: long + s, t: s / long }, end = (s / long - 0.75) / 0.25;
  // (A clip that never quite comes round is faded into its own beginning.)
  return state.clip === 'walk' || state.clip === 'run' || end <= 0 ? now : { ...now, from: { ...now, time: s }, mix: 1 - end };
} });
const once = (state, long) => ({ long, loop: false, at: (s) => ({ ...state, time: s, t: Math.min(1, s / long) }) });
const list = {
  ...(who === 'chestnut' ? { portrait: once({ clip: 'idle', adjust: chestnutPortrait }, 1) } : {}),
  ...Object.fromEntries(CLIPS.filter((c) => !['attack', 'stance', 'dance', 'bow'].includes(c)).map((clip) => [clip, LOOPS[clip] ? round({ clip }, LOOPS[clip]) : once({ clip }, LONG[clip] ?? 1)])),
  ...Object.fromEntries(STANCES.map((stance) => [`stance ${stance}`, round({ clip: 'stance', stance }, 2)])),
  ...Object.fromEntries(['punch', 'shove', 'slash', 'chop', 'thrust', 'smite', ...MOVES].map((attack) => [`attack ${attack}`, once({ clip: 'attack', attack }, 1)])),
  ...Object.fromEntries(DANCES.map((dance) => [`dance ${dance}`, round({ clip: 'dance', dance }, 4)])),
  ...Object.fromEntries(Object.keys(BOWS).map((bow) => [`bow ${bow}`, once({ clip: 'bow', bow }, 2)])),
};
const moves = Object.entries(list).map(([name, { long, loop, at }]) => {
  const count = Math.max(8, Math.round(long * RATE)), frames = [], shapes = [];
  for (let i = 0; i <= count; i++) {
    man.pose(at((i / count) * long));
    if (who === 'chestnut') shapes.push(drape(k));
    frames.push(Array.from(k.matrices, (v) => Math.round(v * 1e5) / 1e5));
  }
  return { name, loop, frames, ...(shapes.length ? { shapes } : {}) };
});
const fist = fistRound(FINGERS, k.pivots[k.index.get('handL')], 0.014);
const grips = Object.fromEntries(['L', 'R'].map((S) => [S, Array.from(heldRest(fist, S, 0, [1, 1, 1]))]));
writeFileSync(out, JSON.stringify({ rate: RATE, names: k.names, grips, moves }));
console.log(moves.length, 'moves', moves.reduce((n, m) => n + m.frames.length, 0), 'frames');
