/**
 * The one list: scenes in order, and everything that happens in them: the lighter, the channels, the keys, each drag and what comes of it, the ball, the
 * fridge. The pictures, the cuts and the sound are all read from here.
 *
 * It has no end. A night goes from the lighter to the television going off, and when it is over there is another, in another order: he is still up.
 * All of it comes from a seed, so the same seed is the same film.
 */
import { hash } from './montage.js';
import { CHANNELS } from './screens.js';

export const BPM = 80, BEATS = 4, SECOND = 60 / BPM;
export const ON = Object.keys(CHANNELS);
/** What he types, and takes back. */
export const LINES = ['you up?', 'hey', 'cant sleep', 'nvm', 'did you see that', 'its 3 am lol', 'what are you doing', 'nothing', 'ok goodnight', 'still up'];

const at = (beat, kind, more) => ({ beat, kind, force: 0.7, ...more });
const channels = (first, beats) => beats.map((b, i) => at(b, 'click', { channel: ON[(first + i) % ON.length] }));
/** A line typed from `from`, a key every `step`, looked at till `until`, and taken back at twice the speed (or faster, if there is more of it than two beats hold). */
export function typed(line, from = 0.5, step = 0.5, until = 6) { const keys = [...line]; return [...keys.map((key, i) => at(from + i * step, 'key', { key })), ...keys.map((_, i) => at(until + i * Math.min(step / 2, 1.9 / keys.length), 'back', { key: 'back', force: 0.5 }))]; }
/** A drag on it, and `after` beats later what comes out. */
const drag = (beat, after = 2) => [at(beat, 'drag'), at(beat + after, 'out')];

/** The film: a night directed by hand. [name, bars, what happens (beats into the scene), more]. */
const REEL = [
  ['spark', 2, [at(2, 'spark'), at(3, 'spark'), at(4, 'light', { force: 1 }), at(7, 'snap', { force: 1 })]],
  ['corner', 2, [at(0, 'click', { channel: 'movie' }), ...channels(2, [2, 4, 6])]],
  ['face', 1, channels(3, [0, 1, 2, 3])],
  ['flip', 1, channels(1, [0, 1, 2, 3])],
  ['desk', 2, typed('you up?')],
  ['droste', 2, [at(0, 'click', { channel: 'spiral' })]],
  ['ball', 2, [0.5, 2.5, 4.5, 6.5].map((b) => at(b, 'toss'))],
  ['fridge', 2, [at(1, 'door', { force: 1 }), at(7, 'shut', { force: 1 })]],
  ['rings', 2, [0, 1, 2, 3, 4, 5, 6].map((b) => at(b, 'ring'))],
  ['low', 1, [at(0, 'click', { channel: 'fish' }), at(2, 'flick')]],
  ['mirror', 2, [at(0, 'out'), at(3, 'out'), at(6, 'out')]],
  ['three', 1, [at(0, 'click', { channel: 'sale' }), at(1, 'key', { key: 'h' }), at(1.5, 'key', { key: 'e' }), at(2, 'key', { key: 'y' }), at(3, 'flick')]],
  ['cutup', 1, [at(0, 'click', { channel: 'snow' }), at(0.5, 'key', { key: 'n' }), at(1, 'toss'), at(1.5, 'click', { channel: 'spiral' }), at(2, 'door', { force: 1 }), at(2.5, 'spark'), at(3, 'key', { key: 'enter' }), at(3.5, 'click', { channel: 'card' })]],
  ['hush', 2, drag(1.5, 4)],
  ['out', 2, [at(0, 'click', { channel: 'card' }), at(3, 'off', { force: 1 })]],
];
/** The same night for somebody holding a phone: under forty seconds, lit in the first of them, and as dark at the end as it was to begin with, so that it goes round. */
const SHORT = [
  ['spark', 1, [at(0, 'spark'), at(0.5, 'spark'), at(1, 'light', { force: 1 }), at(3.4, 'snap', { force: 1 })]],
  ['corner', 1, [at(0, 'click', { channel: 'movie' }), ...channels(2, [1, 2, 3])]],
  ['flip', 1, channels(1, [0, 1, 2, 3])],
  ['desk', 2, typed('you up?')],
  ['rings', 1, [0, 1, 2, 3].map((b) => at(b, 'ring'))],
  ['fridge', 2, [at(1, 'door', { force: 1 }), at(7, 'shut', { force: 1 })]],
  ['mirror', 1, [at(0, 'out'), at(2, 'out')]],
  ['cutup', 1, [at(0, 'click', { channel: 'snow' }), at(0.5, 'key', { key: 'n' }), at(1, 'toss'), at(1.5, 'click', { channel: 'spiral' }), at(2, 'door', { force: 1 }), at(2.5, 'spark'), at(3, 'key', { key: 'enter' }), at(3.5, 'click', { channel: 'card' })]],
  ['hush', 2, drag(1.5, 4)],
  ['out', 1, [at(0, 'click', { channel: 'card' }), at(2, 'off', { force: 1 })]],
];
/** Nights directed by hand, and how long each is, in beats. */
const CUTS = { film: REEL, reel: SHORT };
export const beatsOf = (cut) => (CUTS[cut] ?? REEL).reduce((n, [, bars]) => n + bars * BEATS, 0);
/** The rooms a made-up night can be in, and what goes on in each; how long it is. */
const POOL = {
  corner: [2, (r) => channels(r(6), [0, 2, 4, 6])], face: [1, (r) => channels(r(6), [0, 1, 2, 3])], flip: [1, (r) => channels(r(6), [0, 1, 2, 3])],
  desk: [2, (r) => typed(LINES[r(LINES.length)].slice(0, 11), 0.5, 0.5, 6)], droste: [2, (r) => channels(r(6), [0])], ball: [2, () => [0.5, 2.5, 4.5, 6.5].map((b) => at(b, 'toss'))],
  fridge: [2, () => [at(1, 'door', { force: 1 }), at(7, 'shut', { force: 1 })]], rings: [2, () => [0, 1, 2, 3, 4, 5, 6].map((b) => at(b, 'ring'))], low: [1, (r) => [...channels(r(6), [0]), at(2, 'flick')]],
  mirror: [2, () => [at(0, 'out'), at(3, 'out'), at(6, 'out')]], three: [1, (r) => [...channels(r(6), [0]), at(1, 'key', { key: 'h' }), at(1.5, 'key', { key: 'm' }), at(2, 'key', { key: 'm' }), at(3, 'flick')]],
  cutup: [1, (r) => [...channels(r(6), [0]), at(0.5, 'key', { key: 'o' }), at(1, 'toss'), ...channels(r(6), [1.5]), at(2, 'door', { force: 1 }), at(2.5, 'spark'), at(3, 'key', { key: 'k' }), ...channels(r(6), [3.5])]],
  smoke: [2, (r) => [...channels(r(6), [0]), ...drag(1.5, 2.5)]], slump: [1, () => [at(2, 'key', { key: 'x' })]],
};
const WIDE = new Set(['corner', 'three', 'desk', 'ball']), ODD = new Set(['droste', 'rings', 'mirror', 'cutup']);

/** `seed` 0 is a film made by hand first: `cut`, 'film' or 'reel'. `sceneAt(beat)`, and `near(beat, by)`: what happens thereabouts. */
export function createScore({ seed = 0, cut = 'film' } = {}) {
  const scenes = []; let nights = 0, draws = 0;
  const roll = () => hash(seed * 31.7 + draws++ * 1.317 + 5), r = (n) => Math.floor(roll() * n) % n, end = () => (scenes.length ? scenes.at(-1).to : 0);
  function add(name, bars, lands, more) {
    const from = end(), scene = { name, from, to: from + bars * BEATS, side: 1, seed: 1, ...more }; scene.lands = lands.map((e) => ({ ...e, beat: e.beat + from, scene })); scenes.push(scene);
  }
  function made() {
    const night = { n: nights, from: end(), tape: r(4), key: [0, -2, 3, -4, 1][r(5)] }, more = () => ({ night, side: roll() < 0.5 ? 1 : -1, seed: 1 + r(9999) }), last = []; let bar = 0;
    const scene = (name) => { const [bars, lands] = POOL[name]; add(name, bars, lands(r), more()); bar += bars; last.unshift(name); };
    add('spark', 2, REEL[0][2], more()); scene('corner');
    while (bar < 25) {
      // Nothing twice within six of itself; a far one, a near one, and after two plain ones something odd.
      const names = Object.keys(POOL).filter((k) => !last.slice(0, 6).includes(k)), kind = last.length % 3 === 0 ? ODD : WIDE.has(last[0]) ? null : WIDE, some = names.filter((k) => (kind ? kind.has(k) : !WIDE.has(k) && !ODD.has(k))); const from = some.length ? some : names; scene(from[r(from.length)]);
    }
    add('hush', 2, drag(1.5, 4), more()); add('out', 2, [...channels(r(6), [0]), at(3, 'off', { force: 1 })], more());
  }
  const reach = (beat) => { while (end() <= beat) { if (seed === 0 && !nights) { const night = { n: 0, from: 0, tape: 0, key: 0 }; for (const [name, bars, lands] of CUTS[cut] ?? REEL) add(name, bars, lands, { night }); } else made(); nights++; } };
  const find = (beat) => { reach(beat + 8); let i = scenes.length - 1; while (i > 0 && scenes[i].from > beat + 1e-6) i--; return i; };
  return {
    seed, cut, sceneAt: (beat) => scenes[find(beat)],
    near(beat, by = 8) { const out = []; for (let i = find(beat + by); i >= 0 && scenes[i].to > beat - by; i--) out.push(...scenes[i].lands.filter((e) => Math.abs(e.beat - beat) <= by)); return out.sort((a, b) => a.beat - b.beat); },
    get scenes() { reach(0); return scenes; },
    /** From the bar at `beat` on: another night. */
    skip(beat) { const i = find(beat), s = scenes[i]; scenes.length = beat <= s.from ? i : i + 1; if (beat > s.from) { s.to = beat; s.lands = s.lands.filter((e) => e.beat < beat - 1e-6); } nights++; made(); },
    /** Forgets what was over long before `beat`. */
    prune(beat) { while (scenes.length > 40 && scenes[0].to < beat - 64) scenes.shift(); },
  };
}
/** The film's length, in beats. */
export const LENGTH = beatsOf('film');
/** What the clock says at `beat`: it is right, and that is the trouble. */
export function clockAt(beat) { const m = 187 + Math.floor((beat * SECOND) / 60) % 160; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }
