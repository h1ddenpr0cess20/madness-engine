/**
 * Who has a turn, and on what color of page. Everybody and everything on the road in X Country California is here. Nothing in this file draws.
 */
import { hash } from './sums.js';

/** Bars in a turn, beats in a bar, and the tempo it is written at. */
export const TURN = 8, BAR = 4, BPM = 104;

/**
 * `kind` is what it is filmed as. A person's `acts` are what they do in the game, likeliest first; a truck's `act` is what is done with it.
 */
export const CAST = Object.freeze([
  { id: 'haul', name: 'The rig', kind: 'rig', act: 'haul' },
  { id: 'snake', name: 'The rig, jackknifing', kind: 'rig', act: 'snake' },
  { id: 'hood', name: 'The rig, hood up', kind: 'rig', act: 'hood' },
  { id: 'doors', name: 'The rig, doors open', kind: 'rig', act: 'doors' },
  { id: 'cab', name: 'Nicky, driving', kind: 'rig', act: 'cab' },
  { id: 'nicky', name: 'Nicky Porter', kind: 'person', acts: ['walk', 'run', 'talk', 'wave'] },
  { id: 'owner', name: 'The Owner', kind: 'person', acts: ['yell', 'talk', 'walk'] },
  { id: 'dev', name: 'Dev, formerly engineering', kind: 'person', acts: ['idle', 'talk', 'walk'] },
  { id: 'des', name: 'Des, formerly design', kind: 'person', acts: ['talk', 'walk', 'idle'] },
  { id: 'counsel', name: 'Counsel, legal', kind: 'person', acts: ['talk', 'walk', 'run'] },
  { id: 'molar', name: 'Dr. Molar', kind: 'person', acts: ['wave', 'talk', 'walk'] },
  { id: 'lupe', name: 'Lupe, yard boss', kind: 'person', acts: ['yell', 'walk', 'wave'] },
  { id: 'reyes', name: 'Officer Reyes, CHP', kind: 'person', acts: ['walk', 'idle', 'talk'] },
  { id: 'surya', name: 'Surya', kind: 'person', acts: ['walk', 'talk', 'wave'] },
  { id: 'harry', name: 'Harry Gill, Gill & Sons', kind: 'person', acts: ['talk', 'wave', 'walk'] },
  { id: 'dale', name: 'Big Dale', kind: 'person', acts: ['walk', 'wave', 'yell'] },
  { id: 'founder', name: 'Toby, founder, Nap Freight', kind: 'person', acts: ['run', 'talk', 'yell'] },
  { id: 'barista', name: 'Barista, Burn Rate Coffee', kind: 'person', acts: ['idle', 'talk', 'wave'] },
  { id: 'hauler', name: 'Same Day Stuff', kind: 'truck' },
  { id: 'produce', name: 'Gill & Sons, Fresno', kind: 'truck' },
  { id: 'nap', name: 'Nap Freight, and the cone', kind: 'truck', parked: true },
  { id: 'chp', name: 'Highway Patrol', kind: 'car' },
  { id: 'cabbot', name: 'Cabbot, nobody in it', kind: 'car' },
  { id: 'sedan', name: 'Sedan, late', kind: 'car' },
  { id: 'dark', name: 'The dark one', kind: 'car' },
  { id: 'suv', name: 'SUV, kids', kind: 'car' },
  { id: 'pickup', name: 'Pickup, no tofu', kind: 'car' },
  { id: 'geese', name: 'The geese', kind: 'animal' },
  { id: 'cow', name: 'The cow', kind: 'animal', parked: true },
]);

/** The pages: a highway sign's color, the color of what is painted on it, and the sign it is swapped for in a cut-up. */
export const PAGES = Object.freeze([
  { name: 'guide', paper: '#00704a', paint: '#ffffff', other: 1 },
  { name: 'warning', paper: '#ffc916', paint: '#17181b', other: 3 },
  { name: 'work zone', paper: '#ff7420', paint: '#17181b', other: 5 },
  { name: 'stop', paper: '#c8141d', paint: '#ffffff', other: 1 },
  { name: 'service', paper: '#0a54ad', paint: '#ffffff', other: 2 },
  { name: 'asphalt', paper: '#1d1e23', paint: '#ffc916', other: 3 },
  { name: 'incident', paper: '#ff6fa8', paint: '#17181b', other: 4 },
]);

const shuffled = (n, salt) => { const left = Array.from({ length: n }, (_, i) => i), out = []; while (left.length) out.push(...left.splice(Math.floor(hash(salt + out.length * 7.31) * left.length), 1)); return out; };

/** Everybody once, in an order of round `r`'s own: people, trucks and the rest by turns, as near as there are enough of them. */
function order(seed, r) {
  const left = shuffled(CAST.length, seed * 1.9 + r * 53.7), sort = (i) => (CAST[i].kind === 'truck' || CAST[i].kind === 'car' ? 'traffic' : CAST[i].kind), out = [];
  while (left.length) {
    const many = (i) => left.filter((j) => sort(j) === sort(i)).length / left.length, last = out.at(-1);
    const cost = left.map((i, at) => (last !== undefined && sort(last) === sort(i) ? 2 : 0) - 1.6 * many(i) + at * 0.02);
    out.push(...left.splice(cost.indexOf(Math.min(...cost)), 1));
  }
  return out;
}
/** No turn begins with whoever had the last one. (The last of a round is never moved, so the one before can always be known.) */
const joined = (list, last, first = null) => {
  const at = first ?? (list[0] === last ? list.findIndex((i) => i !== last) : 0);
  if (at) [list[0], list[at]] = [list[at], list[0]];
  return list;
};
const rounds = new Map();
const kept = (key, make) => { if (!rounds.has(key)) { if (rounds.size > 40) rounds.clear(); rounds.set(key, make()); } return rounds.get(key); };

/** Which of `CAST` has turn `turn`. The rig opens. */
export function whoHas(seed, turn) {
  const n = CAST.length, r = Math.floor(turn / n);
  return kept(`who ${seed} ${r}`, () => { const list = order(seed, r); return r ? joined(list, order(seed, r - 1).at(-1)) : joined(list, null, list.indexOf(0)); })[turn - r * n];
}
/** The page of turn `turn`: all the colors before any of them again. */
export function pageOf(seed, turn) {
  const n = PAGES.length, r = Math.floor(turn / n), deal = (q) => shuffled(n, seed * 2.3 + q * 31.1 + 5);
  return PAGES[kept(`page ${seed} ${r}`, () => (r ? joined(deal(r), deal(r - 1).at(-1)) : deal(0)))[turn - r * n]];
}
