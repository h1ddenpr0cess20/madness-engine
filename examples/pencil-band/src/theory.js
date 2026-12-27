/** Notes, chords, and where they are on a neck. A note is a number, middle C 60. */
const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const GUITAR = Object.freeze([40, 45, 50, 55, 59, 64]), BASS = Object.freeze([28, 33, 38, 43]);
const KINDS = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7] };
/** Shapes up from a root on the lowest string, and on the next. */
const LOW = { '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, null, 0, 1, 0, null], m7: [0, null, 0, 0, 0, null], maj7: [0, null, 1, 1, 0, null], sus4: [0, 2, 2, 2, 0, 0] };
const NEXT = { '': [null, 0, 2, 2, 2, null], m: [null, 0, 2, 2, 1, 0], 7: [null, 0, 2, 0, 2, null], m7: [null, 0, 2, 0, 1, null], maj7: [null, 0, 2, 1, 2, null], sus4: [null, 0, 2, 2, 3, null] };

export function noteOf(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name); if (!m) throw new TypeError(`${name} is not a note`);
  return LETTERS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1);
}
/** 'F#m7' to { root (0 to 11), kind, tones }. */
export function chordOf(name) {
  const m = /^([A-G])([#b]?)(maj7|m7|sus4|m|7|)$/.exec(name); if (!m) throw new TypeError(`${name} is not a chord`);
  const root = (LETTERS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
  return { name, root, kind: m[3], tones: KINDS[m[3]].map((t) => (root + t) % 12) };
}
const placed = (shape, r) => shape.map((f) => (f === null ? null : f + r));
/** The frets of a chord: 'power' (its two lowest strings and the octave), or 'full'. */
export function fretsOf(chord, how) {
  const low = (chord.root - 4 + 12) % 12, next = (chord.root - 9 + 12) % 12, down = low <= 7 && !(low === 0 && how === 'full' && chord.kind.includes('7'));
  if (how === 'power') return low <= 6 ? [low, low + 2, low + 2, null, null, null] : [null, next, next + 2, next + 2, null, null];
  // (With a seventh and nothing open, a shape is held better up the neck.)
  if (down && low <= next + 3) return placed(LOW[chord.kind], low);
  return placed(NEXT[chord.kind], next);
}
/** Where to play `note`: { string, fret } nearest to fret `near`. */
export function placeOf(note, tuning, near = 5) {
  let best = null;
  tuning.forEach((open, string) => { const fret = note - open; if (fret < 0 || fret > 17) return; const cost = Math.abs(fret - near) + (fret === 0 ? 2 : 0); if (!best || cost < best.cost) best = { string, fret, cost }; });
  if (!best) throw new TypeError(`no string has note ${note}`);
  return { string: best.string, fret: best.fret };
}
export const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
export const FIVE = { major: [0, 2, 4, 7, 9], minor: [0, 3, 5, 7, 10] };
