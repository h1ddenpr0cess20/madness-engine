/** What he can be asked for: his blows, the combos he makes up, and the workouts. A combo is written a character to a half beat, 16 of them, two bars. */
export const STEPS = 16;
/** By the character each is written with. `big`: it wants a beat's room on either side. */
export const MOVES = {
  jab: { key: 'j', name: 'Jab', force: 0.6 }, cross: { key: 'c', name: 'Cross', force: 0.85 }, hook: { key: 'h', name: 'Hook', force: 0.85 }, uppercut: { key: 'u', name: 'Uppercut', force: 0.95 },
  'front-kick': { key: 'f', name: 'Front kick', force: 1, big: true }, 'side-kick': { key: 's', name: 'Side kick', force: 1, big: true }, roundhouse: { key: 'r', name: 'Roundhouse', force: 1, big: true },
};
const OF = Object.fromEntries(Object.entries(MOVES).map(([move, { key }]) => [key, move]));

/** What is on the grid, as text of exactly STEPS characters. */
export const tidy = (text) => [...String(text ?? '').replace(/[|\s]/g, '')].slice(0, STEPS).map((c) => (OF[c] ? c : '.')).join('').padEnd(STEPS, '.');
/** [{ beat, move }], and how many bars it lasts, or null if there is nothing in it. */
export function read(text) { const t = tidy(text), out = [...t].flatMap((c, i) => (OF[c] ? [{ beat: i / 2, move: OF[c] }] : [])); return out.length ? Object.assign(out, { bars: /[^.]/.test(t.slice(8)) ? 2 : 1 }) : null; }

// A bar each. K is a kick, whichever.
const BARS = ['j.c...j.', 'jjc.....', 'j.jc..h.', 'c.h.c...', 'jc.hu...', 'j.c.K...', 'jch...K.', 'u.h.c...', 'jcjc..K.', 'K...K...', '..j.jc..', 'jjjc..u.', 'h.u.h.c.', 'c...jcu.', 'jc..jch.', 'K..jc...', 'j...c...', 'jjcchhu.'];
/** A bar he makes up. */
export const comboOf = (roll) => [...BARS[Math.floor(roll() * BARS.length)]].flatMap((c, i) => (c === '.' ? [] : [{ beat: i / 2, move: c === 'K' ? ['front-kick', 'side-kick', 'roundhouse'][Math.floor(roll() * 3)] : OF[c] }]));

const ALL = ['bag', 'run', 'rope', 'push', 'bag', 'shadow', 'squat', 'onearm', 'bag'];
/** `steps`: a combo of its own. Without one he makes them up as he goes. */
export const WORKOUTS = [
  { name: 'Midnight', bpm: 120, drills: ALL, steps: '' },
  { name: 'Heavy Bag', bpm: 112, drills: ['bag'], steps: '' },
  { name: 'One-Two', bpm: 126, drills: ['bag', 'bag', 'shadow'], steps: 'j.c.j.c.jjc.j.c.' },
  { name: 'Kick Storm', bpm: 108, drills: ['bag', 'bag', 'squat'], steps: 'r...f...s...jcr.' },
  { name: 'Speed', bpm: 138, drills: ['bag', 'rope', 'shadow'], steps: 'jcjcjchujcjchhuc' },
  { name: 'Jump Rope', bpm: 132, drills: ['rope'], steps: '' },
  { name: 'Roadwork', bpm: 128, drills: ['run', 'run', 'shadow'], steps: '' },
  { name: 'The Floor', bpm: 100, drills: ['push', 'onearm', 'squat'], steps: '' },
  { name: 'Shadow', bpm: 96, drills: ['shadow'], steps: '' },
];
/** One made safe, whatever it was read from. */
export const makeWorkout = (w) => ({ name: String(w?.name ?? 'Untitled').slice(0, 24) || 'Untitled', bpm: Math.min(150, Math.max(80, Math.round(Number(w?.bpm)) || 120)), drills: Array.isArray(w?.drills) && w.drills.length ? w.drills.filter((d) => ALL.includes(d)).slice(0, 12) : ['bag'], steps: /[^.]/.test(tidy(w?.steps)) ? tidy(w.steps) : '' });
/** What the score wants of it. */
export const partOf = (w) => ({ drills: w.drills, combo: read(w.steps) });
