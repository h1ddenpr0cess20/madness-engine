/**
 * The one list: scenes in order, and in each everything that makes a sound, in beats. The riders, the cuts, the ink and the music are all read from here.
 *
 * It has no end. They come at each other, they pass, something falls off, they turn round. Then there is another tilt, seen some other way, all of it from a seed.
 */
import { hash } from './sums.js';

export const BPM = 150, BEATS = 4, SECOND = 60 / BPM;

const at = (beat, kind, force = 1) => ({ beat, kind, force }), every = (kind, from, to, step, force = 1) => Array.from({ length: Math.ceil((to - from) / step - 1e-9) }, (_, i) => at(from + i * step, kind, force));
/** Each scene: how many bars, what is heard in it (beats into it), and what the band does: 0 nothing, 1 drums a long way off, 2 the riff, 3 everything, 4 a heart, 5 the last chord ringing. */
export const SCENES = {
  wait: [2, [...every('idle', 0, 8, 1, 0.9), at(6, 'draw', 0.4)], 0],
  other: [2, [...every('idle', 0, 8, 1, 0.8), at(4, 'taiko'), at(6, 'taiko'), at(7, 'taiko', 0.7), at(7.5, 'taiko', 0.8)], 0],
  stare: [2, [...every('idle', 0, 8, 1, 0.5), at(0, 'hit'), at(4, 'hit')], 1],
  parts: [2, every('hit', 0, 8, 1, 0.7), 2],
  rev: [1, [at(0, 'rev'), at(2, 'rev'), at(0, 'draw'), at(3, 'taiko'), at(3.5, 'taiko')], 1],
  launch: [1, [at(0, 'launch'), at(0, 'roar', 1)], 3],
  charge: [4, [at(0, 'roar', 2), at(8, 'roar', 1), at(8, 'hit'), at(12, 'roar', 1), at(12, 'hit')], 3],
  spiral: [2, [at(0, 'roar', 2), at(4, 'hit')], 2],
  above: [2, [at(0, 'whoosh'), at(4, 'whoosh')], 3],
  pov: [1, [at(0, 'roar', 1)], 3],
  cuts: [2, [...every('hit', 0, 8, 1, 0.8), at(0, 'rise', 2)], 3],
  breath: [1, [at(0, 'suck'), at(0, 'heart'), at(2, 'heart')], 4],
  clash: [2, [at(0, 'clash')], 5],
  orbit: [2, [at(0, 'ring'), at(4, 'ring', 0.6), at(4, 'rise', 1)], 5],
  pass: [1, [at(0, 'slice'), at(0, 'roar', 1)], 3],
  silence: [2, [at(5, 'crow', 0.6)], 0],
  ash: [2, [at(4, 'snip', 0.7), at(5.5, 'drop', 0.7)], 0],
  shield: [2, [at(2, 'snip'), at(4.5, 'smash')], 0],
  bar: [2, [at(2, 'snip'), at(4.5, 'smash', 0.7)], 0],
  again: [2, [...every('idle', 0, 8, 1, 0.9), at(0, 'rev', 0.6), at(4, 'taiko'), at(6, 'taiko'), at(7, 'taiko'), at(7.5, 'taiko')], 0],
};
/** The tilt directed by hand. */
const REEL = ['wait', 'other', 'stare', 'parts', 'rev', 'launch', 'charge', 'spiral', 'above', 'pov', 'cuts', 'breath', 'clash', 'orbit', 'pass', 'silence', 'ash', 'shield', 'again'];
/** A short one, to be held upright. [scene, how many bars of it]. */
const SHORT = [['stare'], ['parts', 1], ['rev'], ['launch'], ['charge', 2], ['spiral'], ['above', 1], ['pov'], ['cuts'], ['breath'], ['clash'], ['orbit', 1], ['pass'], ['silence'], ['shield'], ['again', 1]];
/** How long a cut is, beats: 'film' or 'reel'. */
export const beatsOf = (cut) => (cut === 'reel' ? SHORT : REEL.map((n) => [n])).reduce((n, [name, bars = SCENES[name][0]]) => n + bars * BEATS, 0);
export const LENGTH = beatsOf('film');

/** `seed` 0 begins with the film made by hand (or, with `cut` 'reel', the short one). `sceneAt(beat)`, and `near(beat, by)`: what is heard thereabouts. */
export function createScore({ seed = 0, cut = 'film' } = {}) {
  const scenes = []; let tilts = 0, draws = 0;
  const roll = () => hash(seed * 31.7 + draws++ * 1.317 + 5), r = (n) => Math.floor(roll() * n) % n, end = () => scenes.at(-1)?.to ?? 0;
  function add(name, tilt, bars = SCENES[name][0]) {
    const [, lands, band] = SCENES[name], from = end(), scene = { name, tilt, band, from, to: from + bars * BEATS, seed: tilt.first ? 0 : 1 + Math.floor(roll() * 1e4) }; scene.lands = lands.filter((e) => e.beat < bars * BEATS).map((e) => ({ ...e, beat: e.beat + from, scene })); scenes.push(scene);
  }
  function made() {
    const first = seed === 0 && !tilts, tilt = { from: end(), first, key: first ? 0 : [0, 3, -2, 5, 1][r(5)], song: first ? 0 : r(3) };
    if (first) { for (const [name, bars] of cut === 'reel' ? SHORT : REEL.map((n) => [n])) add(name, tilt, bars); return; }
    const mixed = (list) => list.map((n) => [roll(), n]).sort((a, b) => a[0] - b[0]).map(([, n]) => n);
    for (const n of mixed(['wait', 'other']).slice(0, 1 + r(2))) add(n, tilt); add('stare', tilt); if (roll() < 0.7) add('parts', tilt); add('rev', tilt); add('launch', tilt);
    for (const n of mixed(['charge', 'spiral', 'above', 'pov', 'spiral'].slice(0, 4))) add(n, tilt); add('cuts', tilt); add('breath', tilt); add('clash', tilt); if (roll() < 0.8) add('orbit', tilt); add('pass', tilt); add('silence', tilt);
    for (const n of mixed(['ash', 'shield', 'bar']).slice(0, 1 + r(2))) add(n, tilt); add('again', tilt);
  }
  const reach = (beat) => { while (end() <= beat) { made(); tilts++; } }, find = (beat) => { reach(beat + 8); let i = scenes.length - 1; while (i > 0 && scenes[i].from > beat + 1e-6) i--; return i; };
  return {
    seed, sceneAt: (beat) => scenes[find(beat)], get scenes() { reach(0); return scenes; },
    near(beat, by = 8) { const out = []; for (let i = find(beat + by); i >= 0 && scenes[i].to > beat - by; i--) out.push(...scenes[i].lands.filter((e) => Math.abs(e.beat - beat) <= by)); return out.sort((a, b) => a.beat - b.beat); },
    /** Another tilt, from `beat`. */
    skip(beat) { const i = find(beat), s = scenes[i]; scenes.length = beat <= s.from ? i : i + 1; if (beat > s.from) { s.to = beat; s.lands = s.lands.filter((e) => e.beat < beat - 1e-6); } tilts++; made(); },
    /** Forgets what was over long before `beat`. */
    prune(beat) { while (scenes.length > 60 && scenes[0].to < beat - 64) scenes.shift(); },
  };
}
