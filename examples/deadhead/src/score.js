/**
 * The one list: every beat of the drums, the strings, the horn, and what is done to them. The sound plays it, the people walk to it, the cuts fall
 * on it and the page jumps at it. It is dealt a bar at a time, from the seed, and has no end.
 */
import { BAR, CAST, TURN, whoHas } from './roster.js';
import { hash, pick } from './sums.js';

/** A bar of the kit: [beat, kind, how hard]. A train beat is a snare that never stops; the others leave more road between. */
const train = (hard, low) => [...low.map((b) => [b, 'kick', 1]), ...Array.from({ length: 16 }, (_, i) => [i / 4, 'snare', hard.includes(i / 4) ? 0.9 : i % 2 ? 0.17 : 0.27])];
const eighths = (open = -1) => Array.from({ length: 8 }, (_, i) => [i / 2, 'hihat', i % 2 ? 0.45 : 0.75, i / 2 === open]);
const GROOVES = [
  [train([1, 3], [0, 2]), train([1, 3], [0, 2, 2.5]), train([1, 2.75, 3], [0, 2])],
  [[[0, 'kick', 1], [1, 'snare', 0.9], [1.5, 'kick', 0.7], [2.5, 'kick', 0.85], [3, 'snare', 0.9], ...eighths()], [[0, 'kick', 1], [0.75, 'kick', 0.6], [1, 'snare', 0.9], [2.5, 'kick', 0.9], [3, 'snare', 0.95], [3.75, 'snare', 0.25], ...eighths(3.5)]],
  [[[0, 'kick', 1], [2, 'snare', 0.95], [2.75, 'kick', 0.7], [3.5, 'kick', 0.6], ...[0, 1, 2, 3].map((b) => [b, 'ride', b % 2 ? 0.5 : 0.8]), [1.5, 'ride', 0.4], [3.5, 'ride', 0.4]], [[0, 'kick', 1], [1.5, 'kick', 0.7], [2, 'snare', 0.95], [3.25, 'snare', 0.22], ...[0, 1, 2, 3].map((b) => [b, 'ride', 0.7])]],
];
/** The last bar of a turn. */
const FILLS = [
  [[0, 'kick', 1], [0, 'snare', 0.9], [0.75, 'snare', 0.7], [1, 'tom1', 0.9], [1.5, 'tom1', 0.8], [2, 'tom2', 0.95], [2.5, 'tom2', 0.8], [3, 'floor', 1], [3.5, 'floor', 0.9]],
  [[0, 'kick', 1], [1, 'kick', 1], [2, 'snare', 1], [2.5, 'snare', 0.8], [3, 'snare', 0.9], [3.25, 'snare', 0.7], [3.5, 'snare', 1], [3.75, 'floor', 0.9]],
  [[0, 'kick', 1], [0, 'crash', 0.7], [3, 'snare', 0.8], [3.5, 'snare', 1]],
  [[0, 'snare', 0.9], [0.5, 'kick', 0.8], [1, 'snare', 0.9], [1.5, 'kick', 0.8], [2, 'floor', 1], [2.75, 'tom2', 0.8], [3, 'tom1', 0.9], [3.5, 'snare', 1]],
];

/** Keys (E, A, G, D: what a guitar is happy in), and chords in semitones up from them, one to every two bars. */
const KEYS = [40, 45, 43, 38], CHORDS = [[0, 0, 5, 0], [0, 10, 5, 0], [0, 5, 7, 0], [0, 5, 0, 7], [0, 3, 5, 0], [0, 0, 10, 5]];
/** What the lead plays: when, how long, and which step of the scale from where it was. */
const LICKS = [
  [[0, 0.5, 0], [0.5, 0.5, 1], [1, 1.5, 1], [3, 0.5, -1], [3.5, 0.5, -1]], [[0.5, 0.5, 2], [1, 0.5, -1], [1.5, 1, -1], [2.5, 1.5, -2]], [[0, 0.25, 0], [0.25, 0.25, 1], [0.5, 1.5, 1], [2.5, 0.5, 1], [3, 1, -2]],
  [[1, 0.5, 3], [1.5, 0.5, -1], [2, 0.5, -1], [2.5, 0.5, 1], [3, 1, -1]], [[0, 3, 2]], [[0, 0.75, 0], [0.75, 0.75, 1], [1.5, 0.5, 1], [2, 2, 1]],
];
const SCALE = [0, 3, 5, 7, 10], step = (key, n) => key + 24 + 12 * Math.floor(n / 5) + SCALE[((n % 5) + 5) % 5];

/** What turn `turn` is played like. */
export function mood(seed, turn) { const n = seed * 1.3 + turn * 17.9; return { key: pick(KEYS, n), chords: pick(CHORDS, n + 1), groove: pick(GROOVES, n + 2), loud: hash(n + 3) < 0.45, late: hash(n + 4) < 0.5, solo: hash(n + 5) < 0.6 }; }

/** What sounds its horn, how it does, and on which beat of the bar. Trucks have the air for a long one. */
function hornOf(seed, turn, bar, who) {
  const into = bar - turn * TURN, n = seed + bar * 3.3, { kind, id } = CAST[who];
  if (kind === 'person' || id === 'cow') return null;
  if (into === TURN - 1) return { beat: 1.5, long: kind === 'rig' || kind === 'truck' ? 1.4 : 0.4 };
  return into === 3 && hash(n) < 0.6 ? { beat: 3, long: kind === 'rig' ? 0.8 : 0.3 } : null;
}

/** Everything in bar `bar`: { beat (from the very start), who, kind, k, long, strings, ... }. `whoOf(turn)` may be told otherwise by whoever is watching. */
export function barOf(seed, bar, whoOf = (turn) => whoHas(seed, turn)) {
  if (bar < 0) return [];
  const turn = Math.floor(bar / TURN), into = bar - turn * TURN, m = mood(seed, turn), n = seed * 0.7 + bar * 5.9, at = bar * BAR, out = [], add = (beat, who, rest) => out.push({ beat: at + beat, who, ...rest });
  // The kit. The bar before the loud half is left nearly empty.
  const rest = into === 3 && hash(n) < 0.35, beats = into === TURN - 1 ? pick(FILLS, n + 1) : rest ? [[0, 'kick', 1], [3, 'snare', 0.7], [3.5, 'snare', 0.9]] : pick(m.groove, n + 2);
  for (const [b, kind, k, open] of beats) add(b, 'drums', { kind, k, open: Boolean(open) });
  if (into === 0 || (into === 4 && m.loud)) add(0, 'drums', { kind: 'crash', k: into ? 0.85 : 1 });
  // Bass: the root and its fifth, like wheels over a joint in the road, and a walk up to what is next.
  const chord = (i) => m.key + m.chords[Math.floor((i % TURN) / 2)], low = (note) => { let q = note - 12; while (q < 28) q += 12; while (q > 43) q -= 12; return q; }, root = chord(into), next = chord(into + 1);
  if (rest) add(0, 'bass', { k: 0.9, long: 2, strings: [{ note: low(root) }] });
  else if (into % 2 && low(next) !== low(root)) [low(root), low(root + 7), low(next) - 2, low(next) - 1].forEach((note, i) => add(i, 'bass', { k: 0.85, long: 0.8, strings: [{ note }] }));
  else for (const [b, note, long] of pick([[[0, 0, 0.9], [1, 7, 0.7], [2, 0, 0.9], [3, 7, 0.7]], [[0, 0, 1.3], [1.5, 0, 0.4], [2, 7, 0.9], [3, 0, 0.4], [3.5, 7, 0.4]], [[0, 0, 0.9], [2, 7, 0.9], [3.5, 10, 0.4]]], n + 3)) add(b, 'bass', { k: b % 1 ? 0.7 : 0.9, long, strings: [{ note: low(root + note) }] });
  // The rhythm guitar: a chop off the beat, or the whole thing through a hot amp when it is loud.
  const shape = [0, 7, 12, 16].map((v) => ({ note: root + v }));
  if (m.loud && into >= 4 && into < TURN - 1) for (const [b, long] of pick([[[0, 1.4], [1.5, 0.4], [2, 1.8]], [[0, 0.9], [1, 0.4], [1.5, 0.9], [2.5, 1.4]]], n + 4)) add(b, 'rhythm', { driven: true, k: 0.75, long, strings: [{ note: root }, { note: root + 7 }] });
  else if (!rest) for (const b of [0.5, 1.5, 2.5, 3.5]) if (into < TURN - 1 || b < 1) add(b, 'rhythm', { k: b % 2 === 0.5 ? 0.62 : 0.75, long: 0.22, mute: b === 2.5, strings: shape.slice(1) });
  // The lead: something, then a bar to think about it. It comes round changed, or not at all.
  if (into < TURN - 1 && !rest && (into % 2 === 0 || (m.solo && into > 3)) && !(m.late && into < 2)) {
    let on = Math.floor(hash(n + 5) * 4) - 1; const lick = pick(LICKS, turn * 3.1 + (into % 4 ? 1 : 0) + (into > 3 ? Math.floor(hash(n + 6) * 2) : 0) + seed);
    for (const [b, long, by] of lick) { on = Math.min(6, Math.max(-3, on + by)); add(b, 'lead', { k: 0.8, long, shake: long >= 1, driven: m.loud && into > 3, strings: [{ note: step(m.key, on) }] }); }
  }
  const who = whoOf(turn), horn = hornOf(seed, turn, bar, who); if (horn) add(horn.beat, 'horn', { kind: 'horn', k: 1, long: horn.long, from: CAST[who] });
  return out.sort((a, b) => a.beat - b.beat);
}

/** Every note there is any chance of, for the strings to be made ready. */
export function vocabulary(long) {
  const out = [], add = (who, note, more = {}) => out.push({ beat: 0, who, long, k: 0.8, ...more, strings: [{ note }] });
  for (let q = 24; q <= 46; q++) add('bass', q);
  const roots = new Set(KEYS.flatMap((key) => CHORDS.flat().map((c) => key + c)));
  for (const note of new Set([...roots].flatMap((r) => [7, 12, 16].map((v) => r + v)))) { add('rhythm', note); add('rhythm', note, { mute: true }); }
  for (const note of new Set([...roots].flatMap((r) => [r, r + 7]))) add('rhythm', note, { driven: true });
  for (const note of new Set(KEYS.flatMap((key) => Array.from({ length: 10 }, (_, i) => step(key, i - 3))))) { add('lead', note); add('lead', note, { driven: true }); }
  return out;
}

/** The list, near a moment: kept a few bars at a time. */
export function createScore(seed, whoOf) {
  const bars = new Map(), bar = (n) => { if (!bars.has(n)) { if (bars.size > 64) bars.clear(); bars.set(n, barOf(seed, n, whoOf)); } return bars.get(n); };
  return {
    seed, bar,
    between(a, b) { const out = []; for (let n = Math.floor(a / BAR); n * BAR < b; n++) for (const e of bar(n)) if (e.beat >= a && e.beat < b) out.push(e); return out; },
    /** How much is left of the last few of `kind`, each dying away over `tau` beats. */
    feel(kind, beat, tau) { let v = 0; const n = Math.floor(beat / BAR); for (const e of [...bar(n - 1), ...bar(n)]) if (e.kind === kind && e.beat <= beat + 1e-6 && e.k > 0.4) v = Math.max(v, e.k * Math.exp((e.beat - beat) / tau)); return v; },
    /** Those of `kinds` no more than `age` beats old. */
    recent(kinds, beat, age) { const n = Math.floor(beat / BAR); return [...bar(n - 1), ...bar(n)].filter((e) => kinds.includes(e.kind) && e.k > 0.4 && e.beat <= beat + 1e-6 && beat - e.beat < age); },
    /** The beats in bar `n` a cut may fall on: never two in less than a beat. */
    accents(n) { const out = []; for (const e of bar(n)) { const b = e.beat - n * BAR; if (b >= 1 && e.k > 0.65 && ['kick', 'snare', 'tom1', 'tom2', 'floor'].includes(e.kind) && b - (out.at(-1) ?? 0) >= 1) out.push(b); } return out; },
    forget() { bars.clear(); },
  };
}
