/**
 * The one list: scenes in order, each with what he does in it, and everything that lands: his blows, his feet, the rope, the push-ups. The poses,
 * the cuts, the marks, the page's jolts and the sound are all read from here.
 *
 * It has no end. A night goes from the first jab to the sunrise, and when it is over another is made up: other drills, other combos, other
 * views, another key. All of it comes from a seed, so the same seed is the same film.
 */
import { hash } from './montage.js';
import { comboOf, MOVES } from './workouts.js';

export const BPM = 120, BEATS = 4;

const blow = (beat, move, force = 0.8) => ({ beat, kind: 'blow', move, force }), each = (kind, from, to, step, force) => Array.from({ length: Math.round((to - from) / step) }, (_, i) => ({ beat: from + i * step, kind, force: i % 2 ? force * 0.75 : force }));
/** The film: a night directed by hand. [name, bars, page, what lands (beats into the scene)]. */
const REEL = [
  ['alone', 2, 'night', [blow(6, 'jab', 0.35)]],
  ['eyes', 1, 'night', []],
  ['first', 1, 'night', [blow(0, 'jab', 0.6), blow(1, 'cross', 0.9), blow(2.5, 'jab', 0.6), blow(3, 'cross', 1)]],
  ['miles', 2, 'night', each('foot', 0, 8, 0.5, 0.35)],
  ['floor', 2, 'blue', each('push', 0, 8, 2, 0.8)],
  ['split', 2, 'blue', [...each('rope', 0, 8, 1, 0.4), blow(4, 'cross', 0.8), blow(5, 'jab', 0.6), blow(6, 'cross', 0.8), blow(7, 'hook', 0.9)]],
  ['combo', 1, 'blue', [blow(0, 'jab', 0.7), blow(0.5, 'cross', 0.8), blow(1.5, 'hook', 0.8), blow(2, 'uppercut', 0.9), blow(3, 'roundhouse', 1)]],
  ['ring', 2, 'violet', each('rope', 0, 8, 1, 0.7)],
  ['tunnel', 2, 'violet', each('foot', 0, 8, 0.5, 0.5)],
  ['prints', 1, 'violet', [blow(0, 'cross', 0.7), blow(1, 'side-kick', 0.7), blow(2, 'uppercut', 0.7), blow(3, 'roundhouse', 0.8)]],
  ['kick', 1, 'violet', [blow(1, 'roundhouse', 1), blow(3, 'side-kick', 1)]],
  ['sun', 2, 'berry', each('foot', 0, 8, 0.5, 0.5)],
  ['onearm', 1, 'berry', each('push', 0, 4, 1, 0.8)],
  ['target', 1, 'berry', Array.from({ length: 8 }, (_, i) => blow(i / 2, i % 2 ? 'cross' : 'jab', i === 7 ? 1 : 0.6))],
  ['frenzy', 1, 'berry', [blow(0, 'cross', 0.8), { beat: 0.5, kind: 'push', force: 0.7 }, blow(1, 'hook', 0.8), { beat: 1.5, kind: 'rope', force: 0.7 }, blow(2, 'uppercut', 0.9), { beat: 2.5, kind: 'foot', force: 0.7 }, blow(3, 'side-kick', 0.9), blow(3.5, 'roundhouse', 1)]],
  ['hush', 1, 'berry', []],
  ['finish', 2, 'gold', [{ ...blow(0, 'superman', 2), kind: 'finish' }]],
  ['champion', 2, 'gold', []],
  ['home', 2, 'gold', [{ beat: 4, kind: 'thud', force: 0.5 }]],
];

/** What lands in `bars` of a drill, and how it is played. */
const WORK = {
  guard: () => [], bag: (bars, combo) => combo(bars), shadow: (bars, combo) => combo(bars).map((e) => ({ ...e, air: true })),
  run: (bars) => each('foot', 0, bars * 4, 0.5, 0.5), rope: (bars) => each('rope', 0, bars * 4, 1, 0.7), push: (bars) => each('push', 0, bars * 4, 2, 0.8),
  onearm: (bars) => each('push', 0, bars * 4, 1, 0.8), squat: (bars) => each('squat', 0, bars * 4, 2, 0.8),
};
/** The scenes a drill can be seen in, and how long each is. The first are plain, the last (`trippy`) are only for ink that is fried. */
const PLAIN = { corner: 2, hero: 1, low: 1, close: 1, cutup: 1, giant: 2, three: 2, pan: 2, top: 1 }, TRIPPY = { fall: 2, wheel: 2, stairs: 2, mirror: 2, stamps: 1, void: 2 };
const LOUD = ['hero', 'low', 'cutup', 'close', 'top'];

/**
 * `seed` 0 is the film made by hand first. `workout` is { drills (what he does), combo (his own, or null for one made up) }. `sceneAt(beat)`, `near(beat, beats)` (what lands thereabouts),
 * and `change(workout, beat, { same })`: from that bar on, a night of it already well under way, to the `same` music or not.
 */
export function createScore({ seed = 0, workout = { drills: ['bag'], combo: null } } = {}) {
  const scenes = []; let nights = 0, spin = 0, draws = 0, mid = null;
  const roll = () => hash(seed * 31.7 + draws++ * 1.317), pick = (list) => list[Math.floor(roll() * list.length) % list.length], shuffle = (list) => list.map((v) => [roll(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const end = () => (scenes.length ? scenes.at(-1).to : 0);
  function add(name, bars, page, lands, more) {
    const from = end(), scene = { name, from, to: from + bars * BEATS, page, spin, side: 1, seed: 1, phase: 0, ...more };
    scene.lands = lands.map((e) => ({ ...e, beat: e.beat + from, scene }));
    for (const e of scene.lands) if (e.move && !e.air) { e.spin = spin; spin += e.force * 1.1; }
    scenes.push(scene);
  }
  function byHand() { const night = { n: 0, from: 0, key: 0, song: 0, seed: 0 }; for (const [name, bars, page, lands] of REEL) add(name, bars, page, lands, { night, drill: 'bag', phase: ['alone', 'eyes'].includes(name) ? 0 : ['first', 'miles', 'floor'].includes(name) ? 1 : ['sun', 'onearm', 'target', 'frenzy'].includes(name) ? 3 : 2 }); }
  function made() {
    const night = { key: pick([0, 0, -2, 2, 3, -4]), song: Math.floor(roll() * 4), seed: roll() * 900, ...mid?.music, n: nights, from: end() }, { drills } = workout, pages = [...(mid ? [mid.page] : []), ...shuffle(['blue', 'violet', 'berry', 'teal']).filter((p) => p !== mid?.page)].slice(0, 3);
    const side = () => (roll() < 0.5 ? 1 : -1), more = (drill, phase) => ({ night, drill, phase, side: side(), seed: 1 + Math.floor(roll() * 9999) }), bag = drills.some((d) => d === 'bag' || d === 'shadow');
    let bar = 0, last = null, was = null, order = [];
    // His own combo goes on round from bar to bar, whatever is shown; one he makes up is new every bar.
    const own = workout.combo, combo = (bars) => Array.from({ length: bars }, (_, b) => { const from = own ? ((bar + b) % own.bars) * 4 : 0; return (own ? own.filter((e) => e.beat >= from && e.beat < from + 4) : comboOf(roll)).map((e) => blow(e.beat - from + b * 4, e.move, MOVES[e.move].force)); }).flat();
    const next = () => { if (!order.length) { order = shuffle(drills); if (order.length > 1 && order[0] === was) order.push(order.shift()); } return (was = order.shift()); };
    const scene = (drill, name, bars, phase, page) => { add(name, bars, page, WORK[drill](bars, combo), more(drill, phase)); bar += bars; last = name; };
    // Small, and quiet. Then his eyes.
    if (!mid) { scene(bag ? 'guard' : drills[0], 'open', 2, 0, 'night'); add('eyes', 1, 'night', [], more('guard', 0)); bar++; }
    (mid ? [[pages[0], 8, 2], [pages[1], 8, 2], [pages[2], 10, 3]] : [['night', 5, 1], [pages[0], 8, 2], [pages[1], 8, 2], [pages[2], 10, 3]]).forEach(([page, long, phase]) => {
      const until = bar + long; let n = 0;
      while (bar < until) {
        const left = until - bar, drill = next(), names = Object.entries({ ...PLAIN, ...(phase > 1 && TRIPPY) }).filter(([k, b]) => b <= left && k !== last && !scenes.slice(-5).some((s) => s.name === k && !LOUD.includes(k)) && !scenes.slice(-14).some((s) => s.name === k && s.drill === drill) && !(k === 'mirror' && ['push', 'onearm'].includes(drill)));
        // Each color comes in loud, and what follows a loud one is mostly not.
        const kinds = names.filter(([k]) => (n === 0 ? LOUD.includes(k) : n % 2 ? !LOUD.includes(k) : true)), [name, bars] = pick(kinds.length ? kinds : names.length ? names : [['hero', 1], ['close', 1], ['cutup', 1]].filter(([k]) => k !== last)); scene(drill, name, bars, phase, page); n++;
      }
    });
    scene(next(), 'cutup', 1, 3, pages[2]);
    add('hush', 1, pages[2], [], more('bag', 0)); add('finish', 2, 'gold', [{ ...blow(0, 'superman', 2), kind: 'finish' }], more('bag', 4)); add('champion', 2, 'gold', [], more('bag', 4)); add('home', 2, 'gold', [{ beat: 4, kind: 'thud', force: 0.5 }], more('bag', 4));
    mid = null;
  }
  const reach = (beat) => { while (end() <= beat) { if (seed === 0 && !nights) byHand(); else made(); nights++; } };
  const at = (beat) => { reach(beat + 8); let i = scenes.length - 1; while (i > 0 && scenes[i].from > beat + 1e-6) i--; return i; };
  const sceneAt = (beat) => scenes[at(beat)];
  function near(beat, by = 8) { const out = []; for (let i = at(beat + by); i >= 0 && scenes[i].to > beat - by; i--) out.push(...scenes[i].lands.filter((e) => Math.abs(e.beat - beat) <= by)); return out.sort((a, b) => a.beat - b.beat); }
  return {
    seed, sceneAt, near,
    get scenes() { reach(0); return scenes; },
    change(next, beat, { same = false } = {}) {
      const i = at(beat), s = scenes[i], { key, song, seed: own } = s.night; workout = next;
      mid = { page: ['night', 'gold'].includes(s.page) ? 'blue' : s.page, music: same ? { key, song, seed: own } : null };
      scenes.length = beat <= s.from ? i : i + 1;
      if (beat > s.from) { s.to = beat; s.lands = s.lands.filter((e) => e.beat < beat - 1e-6); }
      nights++; made();
    },
    /** Forgets what was over long before `beat`. */
    prune(beat) { while (scenes.length > 40 && scenes[0].to < beat - 64) scenes.shift(); },
    /** How much of the last `kinds` is still felt at `beat`, dying away over `tau` seconds. */
    feel: (kinds, beat, tau) => near(beat, 4).reduce((v, e) => (kinds.includes(e.kind) && !e.air && e.beat <= beat + 1e-6 ? Math.max(v, e.force * Math.exp(((e.beat - beat) * 60) / BPM / tau)) : v), 0),
    /** How far round the burst on the bag has been knocked. */
    spinAt(beat) { const s = sceneAt(beat); let v = s.spin; for (const e of near(beat, 8)) if (e.spin !== undefined && e.beat <= beat) v = Math.max(v, e.spin + e.force * 1.1 * (1 - Math.exp(((e.beat - beat) * 60) / BPM / 0.28))); return v; },
  };
}
/** The film's length, in beats. */
export const LENGTH = REEL.reduce((n, [, bars]) => n + bars * BEATS, 0);
