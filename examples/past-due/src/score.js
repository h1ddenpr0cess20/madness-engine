/**
 * The one list. Everything that is seen to land, heard to land, or cut on is in here, at a beat; the drawing (scenes.js), the marks (marks.js),
 * the debt and the sound (sound.js) all read it and nothing else.
 */
export const BPM = 120, SECOND = 60 / BPM, BEATS = 4;
/** 0 to 1, always the same for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const every = (kind, beats, force = 1) => beats.map((b) => ({ at: b, kind, force }));
const blow = (at, move, force = 1) => ({ at, kind: 'blow', move, force });
/**
 * [name, bars, page, what lands]. The kinds: `shot` (the gun goes off), `blow` (his fist or his boot, on a creditor), `kick` (the ladder), `bat` (a letter,
 * sent back), `step` (all of them, one pace nearer), `thud`, `blast`, `stamp` (on the page itself), `off` (some of his lights, for not paying) and `ring` (the till).
 */
const REEL = [
  ['alone', 2, 'vault', []],
  ['eyes', 1, 'vault', every('step', [2, 3], 0.4)],
  ['caller', 1, 'note', every('step', [0, 1, 2, 3], 0.7)],
  ['siege', 2, 'note', every('step', [0, 1, 2, 3, 4, 5, 6, 7])],
  ['guns', 2, 'vault', every('shot', [0, 1, 2, 3, 3.5, 4, 5, 6, 6.5, 7, 7.5])],
  ['cutup', 1, 'note', every('shot', [0, 1, 1.5, 2.5, 3])],
  ['over', 1, 'vault', every('shot', [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 0.7)],
  ['ladder', 2, 'note', [...every('step', [0, 1, 2, 3], 0.5), { at: 4, kind: 'kick', force: 1 }, { at: 6.5, kind: 'thud', force: 0.8 }]],
  ['brawl', 2, 'vault', [blow(0, 'cross'), blow(1, 'hook'), blow(2, 'uppercut'), blow(3, 'roundhouse'), blow(4, 'jab', 0.8), blow(4.5, 'cross', 0.8), blow(5.5, 'hook'), blow(6.5, 'side-kick')]],
  ['bills', 1, 'note', every('bat', [0, 1, 2, 3])],
  ['barrel', 1, 'vault', every('shot', [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 0.7)],
  ['tunnel', 2, 'alarm', every('step', [0, 1, 2, 3, 4, 5, 6, 7], 0.6)],
  ['money', 2, 'note', [{ at: 4, kind: 'stamp', force: 1 }]],
  ['seal', 2, 'vault', every('shot', [0, 1, 2, 3, 4, 5, 6, 7], 0.8)],
  ['frenzy', 1, 'alarm', [{ at: 0, kind: 'shot', force: 1 }, blow(0.5, 'hook'), { at: 1, kind: 'shot', force: 1 }, blow(1.5, 'uppercut'), { at: 2, kind: 'shot', force: 1 }, blow(2.5, 'cross'), { at: 3, kind: 'shot', force: 1 }, blow(3.5, 'roundhouse')]],
  ['hush', 1, 'vault', []],
  ['blast', 2, 'alarm', [{ at: 0, kind: 'blast', force: 1 }]],
  ['after', 2, 'note', [{ at: 4, kind: 'stamp', force: 1 }, ...every('off', [6, 7])]],
  ['dark', 2, 'dark', [{ at: 3, kind: 'off', force: 1 }, { at: 5, kind: 'ring', force: 1 }]],
];
/** Where a scene is cut inside itself, in beats. (`cutup` and `frenzy` are cut on what lands.) */
const INNER = { guns: [4], ladder: [4], brawl: [1, 2, 3, 4, 5.5], bills: [1, 2, 3], hush: [2], blast: [2], caller: [1, 2, 3], cutup: [1, 1.5, 2.5, 3], frenzy: [0.5, 1, 1.5, 2, 2.5, 3, 3.5] };

/** The scenes: { name, page, from, to (beats), lands (what lands in it), cuts (where it is cut, from its start) }. */
export const SCENES = [];
for (const [name, bars, page, lands] of REEL) { const from = SCENES.at(-1)?.to ?? 0; SCENES.push({ name, page, from, to: from + bars * BEATS, lands: lands.map((e, i) => ({ ...e, i, beat: from + e.at, scene: name })), cuts: INNER[name] ?? [] }); }
/** All that lands, in order. */
export const EVENTS = SCENES.flatMap((s) => s.lands);
export const LENGTH = SCENES.at(-1).to, SECONDS = LENGTH * SECOND;
/** Every cut, in seconds. */
export const CUTS = SCENES.flatMap((s) => [0, ...s.cuts].map((c) => (s.from + c) * SECOND));

export const sceneAt = (beat) => SCENES.find((s) => beat < s.to - 1e-6) ?? SCENES.at(-1);
/** How hard `kinds` are still felt at `beat`, dying away in `tau` seconds. */
export function feel(kinds, beat, tau) { let most = 0; for (const e of EVENTS) if (e.beat <= beat + 1e-6 && beat - e.beat < 8 && kinds.includes(e.kind)) most = Math.max(most, e.force * Math.exp(((e.beat - beat) * SECOND) / tau)); return most; }
/** Quarter turns and the like: how many of `kinds` have landed by `beat`, the last of them eased in over `long` beats. */
export function count(kinds, beat, long = 0.3) { let n = 0; for (const e of EVENTS) if (e.beat <= beat + 1e-6 && kinds.includes(e.kind)) n += 1 - (1 - Math.min(1, (beat - e.beat) / long)) ** 3; return n; }

/** What he owes, in whole dollars: it only ever goes up, and fighting it off costs extra. */
const INTEREST = { shot: 0.012, blow: 0.03, kick: 0.06, bat: 0.03, step: 0.006, thud: 0, stamp: 0.35, blast: 0.5, off: 0, ring: 0.12 };
export function owed(beat) {
  let sum = 41_283_650_917;
  for (const e of EVENTS) if (e.beat <= beat + 1e-6) sum *= 1 + INTEREST[e.kind] * (1 - (1 - Math.min(1, (beat - e.beat) / 0.7)) ** 2);
  return Math.floor(sum + beat * 137_911.7);
}
