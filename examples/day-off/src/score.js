/**
 * The one list: scenes in order, and everything in them that makes a sound: the tap, the sponge, the motor, the steam. His hands, the cuts, the page and the music are all read from here.
 *
 * It has no end. A night goes from the first look at the dishes to the couch, and when it is over there is another, in another order, on other paper. There are always dishes.
 * All of it comes from a seed, so the same seed is the same film.
 */
import { hash } from './montage.js';

export const BPM = 80, BEATS = 4, SECOND = 60 / BPM;

const at = (beat, kind, force = 0.7) => ({ beat, kind, force }), every = (kind, from, to, step, force) => Array.from({ length: Math.ceil((to - from) / step - 1e-9) }, (_, i) => at(from + i * step, kind, i % 2 ? force * 0.7 : force));
/** Each scene: how many bars, what is heard in it (beats into it), and how much of the music there is (0 dust, 1 keys, 2 without its snare, 3 all of it). */
export const SCENES = {
  stare: [2, [...every('drip', 1, 8, 2, 0.8), at(6, 'sigh')], 1],
  scrub: [1, [...every('rub', 0, 4, 0.5, 0.7), at(3.5, 'clink', 0.5)], 3],
  tower: [1, [...every('rub', 0, 4, 1, 0.4), at(1, 'clink', 0.5), at(3, 'clink', 0.8)], 3],
  shine: [1, [at(0, 'rub', 0.6), at(1, 'ting', 0.9)], 3],
  stripes: [2, [at(0, 'motor', 1), ...every('step', 0, 8, 1, 0.7)], 3],
  nozzle: [1, [at(0, 'motor', 0.5), at(0, 'push'), at(2, 'push')], 3],
  couch: [2, [at(0, 'motor', 0.7), ...every('push', 0, 4, 2, 0.5), at(5, 'purr'), at(7, 'purr')], 3],
  bits: [1, [at(0, 'rub'), at(0.5, 'rub', 0.5), at(1, 'hiss'), at(2, 'flick'), at(2.5, 'flick', 0.5), at(3, 'clink', 0.6)], 3],
  wash: [1, every('slosh', 0, 4, 1, 0.8), 3],
  whirl: [2, every('slosh', 0, 8, 1, 0.6), 2],
  world: [2, every('flick', 0, 8, 0.5, 0.6), 3],
  window: [2, [at(0, 'spray', 0.8), ...[1, 2, 3, 4].map((b) => at(b, 'swipe', 0.8))], 3],
  iron: [2, [at(1, 'hiss', 0.8), at(3, 'hiss', 0.6), at(7, 'hiss', 0.8)], 3],
  fold: [2, [at(1, 'flap', 0.5), at(3, 'flap', 0.5), at(6, 'flap', 1)], 3],
  bulb: [2, [...every('twist', 0, 4, 1, 0.7), at(4, 'lit', 1)], 2],
  trash: [2, [at(1, 'rustle', 0.6), at(3, 'toss', 1), at(6.5, 'ting', 0.4)], 3],
  rest: [3, [at(1, 'sigh', 0.8), at(5, 'clang', 0.8), at(8, 'drip', 0.7), at(10, 'drip', 0.9)], 1],
};
/** The film: a night directed by hand. [scene, page]. */
const REEL = [['stare', 'dusk'], ['scrub', 'slate'], ['tower', 'slate'], ['stripes', 'dusty'], ['nozzle', 'cream'], ['couch', 'slate'], ['bits', 'gray'], ['wash', 'dusk'], ['whirl', 'dusk'], ['world', 'midnight'], ['window', 'slate'], ['shine', 'gray'], ['iron', 'kraft'], ['fold', 'dusk'], ['bulb', 'midnight'], ['trash', 'midnight'], ['rest', 'dusk']];
/** A short one, to be held upright, that begins with the couch and runs from its end into its beginning. [scene, page, how many bars of it]. */
const SHORT = [['couch', 'slate'], ['tower', 'dusk'], ['stripes', 'dusty'], ['world', 'midnight', 1], ['wash', 'dusk'], ['whirl', 'dusk', 1], ['window', 'slate'], ['iron', 'kraft', 1], ['trash', 'midnight']];
const PLAIN = ['scrub', 'tower', 'stripes', 'nozzle', 'couch', 'wash', 'iron', 'shine', 'window'], ODD = ['bits', 'whirl', 'world', 'fold'], PAGE = { stripes: ['dusty'], nozzle: ['cream', 'gray'], world: ['midnight', 'dusk'], bulb: ['midnight'], trash: ['midnight'] }, ANY = ['dusk', 'slate', 'gray', 'kraft'];
/** How long a cut is, beats: 'film' or 'reel'. */
export const beatsOf = (cut) => (cut === 'reel' ? SHORT : REEL).reduce((n, [name, , bars = SCENES[name][0]]) => n + bars * BEATS, 0);
export const LENGTH = beatsOf('film');

/** `seed` 0 begins with the film made by hand (or, with `cut` 'reel', the short one). `sceneAt(beat)`, and `near(beat, by)`: what is heard thereabouts. */
export function createScore({ seed = 0, cut = 'film' } = {}) {
  const scenes = []; let nights = 0, draws = 0;
  const roll = () => hash(seed * 31.7 + draws++ * 1.317 + 5), r = (n) => Math.floor(roll() * n) % n, end = () => scenes.at(-1)?.to ?? 0;
  function add(name, page, night, side = 1, bars = SCENES[name][0]) {
    const [, lands, music] = SCENES[name], from = end(), scene = { name, page, night, side, music, from, to: from + bars * BEATS, seed: scenes.length }; scene.lands = lands.filter((e) => e.beat < bars * BEATS).map((e) => ({ ...e, beat: e.beat + from, scene })); scenes.push(scene);
  }
  function made() {
    const night = { from: end(), tape: seed === 0 && !nights ? 0 : r(3), key: seed === 0 && !nights ? 0 : [0, -2, 2, -4, 1][r(5)] };
    if (seed === 0 && !nights) { for (const [name, page, bars] of cut === 'reel' ? SHORT : REEL) add(name, page, night, 1, bars); return; }
    const shuffled = (list) => list.map((n) => [roll(), n]).sort((a, b) => a[0] - b[0]).map(([, n]) => n), plain = shuffled(PLAIN), odd = shuffled(ODD); let was = 'dusk';
    const put = (name) => { const pages = (PAGE[name] ?? ANY).filter((p) => p !== was); was = pages.length ? pages[r(pages.length)] : PAGE[name][0]; add(name, was, night, roll() < 0.5 ? 1 : -1); };
    add('stare', 'dusk', night, roll() < 0.5 ? 1 : -1); while (plain.length) { put(plain.pop()); if (plain.length) put(plain.pop()); if (odd.length) put(odd.pop()); }
    put('bulb'); put('trash'); add('rest', 'dusk', night, roll() < 0.5 ? 1 : -1);
  }
  const reach = (beat) => { while (end() <= beat) { made(); nights++; } }, find = (beat) => { reach(beat + 8); let i = scenes.length - 1; while (i > 0 && scenes[i].from > beat + 1e-6) i--; return i; };
  return {
    seed, sceneAt: (beat) => scenes[find(beat)], get scenes() { reach(0); return scenes; },
    near(beat, by = 8) { const out = []; for (let i = find(beat + by); i >= 0 && scenes[i].to > beat - by; i--) out.push(...scenes[i].lands.filter((e) => Math.abs(e.beat - beat) <= by)); return out.sort((a, b) => a.beat - b.beat); },
    /** Another night, from `beat`. */
    skip(beat) { const i = find(beat), s = scenes[i]; scenes.length = beat <= s.from ? i : i + 1; if (beat > s.from) { s.to = beat; s.lands = s.lands.filter((e) => e.beat < beat - 1e-6); } nights++; made(); },
    /** Forgets what was over long before `beat`. */
    prune(beat) { while (scenes.length > 60 && scenes[0].to < beat - 64) scenes.shift(); },
  };
}
