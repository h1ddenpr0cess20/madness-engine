/**
 * What is played on a guitar or a bass, and what is sung: the notes as they are written, and from them which finger goes on what, which
 * way the pick goes and which finger plucks. `createPart` makes something for `pose({ clip: 'play', time, part })` and `createTune`
 * something for `pose({ clip: 'sing', time, tune })`; `time` runs at two beats a second, as a drummer's groove does, so any tempo is a matter of `time`.
 */
const FINGERS = Object.freeze(['index', 'middle', 'ring', 'pinky']);
/** How many frets one hand spans, the first finger's counted: more of them high up, where they are closer together. */
const spanAt = (fret, strings) => (strings > 4 ? (fret < 5 ? 4 : 5) : fret < 5 ? 3 : 4);
const FRETS = 21;

/** The fingers of a chord, `frets` by string (null not played, 0 open): { fret, shape }, or null if it has nothing held down. */
function chordOf(frets, strings) {
  const held = frets.map((fret, string) => ({ fret, string })).filter((n) => n.fret > 0).sort((a, b) => a.fret - b.fret || a.string - b.string);
  if (!held.length) return null;
  const fret = held[0].fret, most = held[held.length - 1].fret;
  if (most - fret >= spanAt(fret, strings)) throw new TypeError(`no hand reaches from fret ${fret} to fret ${most}: [${frets.map((f) => f ?? 'x')}]`);
  // The first finger lies across all there is at its fret if there are not fingers enough.
  const barre = held.length > 4, rest = held.filter((n) => (barre ? n.fret !== fret : n !== held[0]));
  if (rest.length > 3 || (barre && frets.some((f, i) => f === 0 && i > held[0].string))) throw new TypeError(`no hand has the fingers for [${frets.map((f) => f ?? 'x')}]`);
  const shape = { index: [held[0].string, 0] };
  let next = 1;
  rest.forEach((n, i) => { const f = Math.max(next, Math.min(n.fret - fret, 4 - (rest.length - i))); shape[FINGERS[f]] = [n.string, n.fret - fret]; next = f + 1; });
  return holdOf(fret, shape, strings);
}
/** A hold with the fingers that have nothing to do kept over the string beside them, each over its own fret. */
function holdOf(fret, shape, strings) {
  const all = {}, used = FINGERS.filter((f) => shape[f]);
  FINGERS.forEach((f, i) => {
    if (shape[f]) { all[f] = Object.freeze([...shape[f]]); return; }
    const near = used.reduce((a, b) => (Math.abs(FINGERS.indexOf(b) - i) < Math.abs(FINGERS.indexOf(a) - i) ? b : a)), at = Math.max(shape[near][1] + (i - FINGERS.indexOf(near)) * (strings > 4 ? 1 : 0.8), 0);
    all[f] = Object.freeze([shape[near][0], Math.min(at, 3), true]);
  });
  return Object.freeze({ fret, part: true, shape: Object.freeze(all) });
}

/** The holds one note by itself can be played in: a finger to a fret, wherever the hand is. */
function reachesOf({ string, fret, shake }, strings) {
  const out = [];
  for (let f = 0; f < Math.min(4, spanAt(fret, strings)); f++) if (fret - f >= 1) out.push({ at: fret - f, cost: [0, 0.05, 0.1, 0.45][f] + (shake && f !== 2 ? 0.5 : 0), hold: () => holdOf(fret - f, { [FINGERS[f]]: [string, f] }, strings) });
  return out;
}

const spot = (beat, round, what) => { if (!(beat >= 0 && beat < round)) throw new TypeError(`${what} at beat ${beat} is not in a round of ${round}`); };
const roundOf = (round) => { if (!(round > 0 && Number.isFinite(round))) throw new TypeError('round must be how many beats it lasts'); return round; };

/**
 * Something to play over and over on an instrument of `strings` strings: `round` beats of `notes`, each { beat, long, force } and either
 * { string, fret } or { frets }, a chord: the fret of each string from the lowest, null for one not played, 0 for one open.
 * A note may have a `hold`, the frets of a chord it is picked out of: the hand keeps to all of that.
 * `stroke` is 'down' or 'up' (left out: down on the beats and up between them, or by turns when it is faster than eighths), `mute` the side of the hand laid on
 * the strings, `shake` a note shaken as it is held. It is { round, strings, notes, holds, strokes, plucks }, and never changes.
 */
export function createPart({ round, strings = 6, notes: given = [] } = {}) {
  roundOf(round);
  if (strings !== 6 && strings !== 4) throw new TypeError('strings must be 6, a guitar, or 4, a bass');
  if (!given.length) throw new TypeError('a part has at least one note');
  const fretOk = (f) => Number.isInteger(f) && f >= 0 && f <= FRETS;
  const notes = given.map((n) => {
    spot(n.beat, round, 'a note');
    const chord = n.frets ?? Array.from({ length: strings }, (_, i) => (i === n.string ? n.fret : null));
    if (n.frets ? n.frets.length !== strings : !(Number.isInteger(n.string) && n.string >= 0 && n.string < strings)) throw new TypeError(`a note needs a string of ${strings}, 0 the lowest, or the frets of all ${strings}`);
    const played = chord.flatMap((f, i) => (f === null || f === undefined ? [] : [i]));
    if (!played.length || played.some((i) => !fretOk(chord[i]))) throw new TypeError(`frets are whole numbers from 0 to ${FRETS}: [${chord.map((f) => f ?? 'x')}]`);
    if (n.hold && (n.hold.length !== strings || played.some((i) => n.hold[i] !== chord[i]))) throw new TypeError('hold is the frets of all the strings, those that sound among them');
    if (n.stroke !== undefined && n.stroke !== 'down' && n.stroke !== 'up') throw new TypeError("stroke is 'down' or 'up'");
    return { ...n, frets: Object.freeze(chord.map((f) => f ?? null)), force: n.force ?? 1, low: played[0], high: played[played.length - 1], down: n.hold ? n.hold.flatMap((f, i) => (f > 0 ? [i] : [])) : played.filter((i) => chord[i] > 0) };
  }).sort((a, b) => a.beat - b.beat);
  notes.forEach((n, i) => { const next = notes[i + 1]; if (next && next.beat - n.beat < 1e-6) throw new TypeError(`two notes at beat ${n.beat}: write them as one, with frets`); });
  const gapTo = (i) => { const next = notes[(i + 1) % notes.length]; return ((next.beat - notes[i].beat + round) % round) || round; };

  // Where the hand is for each: the least going up and down the neck, and the less the more time there is for it. (Round twice, so that the end leads into the start.)
  const can = notes.map((n) => (n.down.length === 0 ? null : n.down.length === 1 ? reachesOf({ string: n.down[0], fret: (n.hold ?? n.frets)[n.down[0]], shake: n.shake }, strings) : (() => { const hold = chordOf(n.hold ?? n.frets, strings); return [{ at: hold.fret, cost: 0, hold: () => hold }]; })()));
  const fretted = notes.flatMap((n, i) => (can[i] ? [i] : [])), way = [...fretted, ...fretted, ...fretted], holds = [];
  let least = [];
  const back = [];
  way.forEach((i, k) => {
    const from = k ? can[way[k - 1]] : null, time = k ? ((notes[i].beat - notes[way[k - 1]].beat + round) % round) || round : 1;
    const now = can[i].map((c) => {
      if (!from) return { cost: c.cost, from: -1 };
      let best = { cost: Infinity, from: -1 };
      from.forEach((f, j) => { const cost = least[j].cost + c.cost + (Math.abs(c.at - f.at) * 0.4) / Math.min(1, Math.max(0.2, time)); if (cost < best.cost) best = { cost, from: j }; });
      return best;
    });
    back.push(now); least = now;
  });
  if (way.length) {
    let j = least.reduce((a, b, i) => (b.cost < least[a].cost ? i : a), 0);
    for (let k = way.length - 1; k >= 0; k--) { if (k >= fretted.length && k < 2 * fretted.length) { const n = notes[way[k]]; holds.push(Object.freeze({ beat: n.beat, shake: n.shake ? n.long ?? 0.5 : 0, ...can[way[k]][j].hold() })); } j = back[k][j].from; }
    holds.reverse();
  } else holds.push(Object.freeze({ beat: 0, shake: 0, ...holdOf(2, { index: [1, 0] }, strings) }));

  // The pick: a chord across its strings from the first to the last, a note across its own.
  let was = 'up';
  const strokes = notes.map((n, i) => {
    const quick = Math.min(gapTo(i), gapTo((i + notes.length - 1) % notes.length)) < 0.45, stroke = n.stroke ?? (quick ? (was === 'down' ? 'up' : 'down') : Math.abs(n.beat - Math.round(n.beat)) < 0.01 ? 'down' : 'up');
    was = stroke;
    return Object.freeze({ beat: n.beat, low: n.low, high: n.high, stroke, force: n.force, mute: Boolean(n.mute) });
  });
  // The fingers of a bass's other hand: turn and turn about.
  const plucks = notes.map((n, i) => Object.freeze({ beat: n.beat, string: n.low, finger: i % 2 ? 'middle' : 'index', force: n.force }));
  return Object.freeze({
    round, strings, notes: Object.freeze(notes.map(({ beat, frets, long = 0.5, force, mute = false, shake = false }) => Object.freeze({ beat, frets, long, force, mute, shake }))),
    holds: Object.freeze(holds), strokes: Object.freeze(strokes), plucks: Object.freeze(plucks),
  });
}

/** What is before `beat` in a `list` that goes round every `round`, and what is after, with how long since and until (as the groove's `around`). */
export function between(list, beat, round) {
  const b = ((beat % round) + round) % round;
  let i = list.length - 1;
  while (i >= 0 && list[i].beat > b) i--;
  const last = list[i < 0 ? list.length - 1 : i], next = list[(i + 1) % list.length];
  return { last, next, since: i < 0 ? b + round - last.beat : b - last.beat, until: i + 1 < list.length ? next.beat - b : next.beat + round - b };
}

/** The sounds a tune is sung on. */
export const SUNG_SOUNDS = Object.freeze(['ah', 'ee', 'oo', 'eh', 'oh', 'm', 's']);
/**
 * Something to sing over and over: `round` beats of `notes`, each { beat, long, sound }, the `sound` one of SUNG_SOUNDS. It never changes.
 */
export function createTune({ round, notes = [] } = {}) {
  roundOf(round);
  return Object.freeze({ round, notes: Object.freeze(notes.map((n) => {
    spot(n.beat, round, 'a note');
    if (!SUNG_SOUNDS.includes(n.sound ?? 'ah')) throw new TypeError(`sound must be one of ${SUNG_SOUNDS.join(', ')}`);
    if (!(n.long > 0)) throw new TypeError('long must be how many beats a note is held');
    return Object.freeze({ ...n, sound: n.sound ?? 'ah' });
  }).sort((a, b) => a.beat - b.beat)) });
}
