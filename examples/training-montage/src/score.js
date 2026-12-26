/**
 * The one list. Scenes in order, each with what he does in it, and everything that lands: his blows, his feet, the rope, the push-ups. The poses,
 * the cuts, the marks, the page's jolts and the sound are all read from here.
 */
export const BPM = 120, BEATS = 4;

/** The page, from midnight to morning, and the see-through ink that shades him on it. */
export const PAGES = {
  night: { paper: '#12163a', shadow: '#7b80c4' }, blue: { paper: '#1c46b8', shadow: '#8197e0' }, violet: { paper: '#5b2a92', shadow: '#a98ad6' },
  berry: { paper: '#a81e56', shadow: '#dc92ac' }, gold: { paper: '#f8b62d', shadow: '#eba765' },
};

const blow = (beat, move, force = 0.8) => ({ beat, kind: 'blow', move, force }), each = (kind, from, to, step, force) => Array.from({ length: Math.round((to - from) / step) }, (_, i) => ({ beat: from + i * step, kind, force: i % 2 ? force * 0.75 : force }));
/** [name, bars, page, what lands (beats into the scene)]. */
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
export const SCENES = []; export const EVENTS = [];
for (const [name, bars, page, lands] of REEL) {
  const from = SCENES.length ? SCENES.at(-1).to : 0, scene = { name, from, to: from + bars * BEATS, page, lands: lands.map((e) => ({ ...e, beat: e.beat + from, scene: name })) };
  SCENES.push(scene); EVENTS.push(...scene.lands);
}
EVENTS.sort((a, b) => a.beat - b.beat);
export const LENGTH = SCENES.at(-1).to;
export const sceneAt = (beat) => SCENES.find((s) => beat < s.to - 1e-6) ?? SCENES.at(-1);
/** How much of the last `kinds` is still felt at `beat`, dying away over `tau` seconds. */
export const feel = (kinds, beat, tau) => EVENTS.reduce((v, e) => (kinds.includes(e.kind) && e.beat <= beat + 1e-6 ? Math.max(v, e.force * Math.exp(((e.beat - beat) * 60) / BPM / tau)) : v), 0);
/** How far round the burst on the bag has been knocked. */
export const spinAt = (beat) => EVENTS.reduce((v, e) => (e.move && e.beat <= beat ? v + e.force * 1.1 * (1 - Math.exp(((e.beat - beat) * 60) / BPM / 0.28)) : v), 0);
