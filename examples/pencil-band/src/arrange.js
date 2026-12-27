/**
 * The arranger: a song as it is written (songs.js) made into what five people play. Every note that sounds is one that somebody's fingers, foot, stick or
 * mouth makes, so the hands and the sound are worked from one list and cannot come apart.
 */
import { createGroove, createPart, createTune } from 'madness-engine/instruments';
import { hash } from './montage.js';
import { BASS, chordOf, FIVE, fretsOf, GUITAR, noteOf, placeOf, SCALES } from './theory.js';

/** The song's shape: each part of it, and how many bars. Round and round. */
export const FORM = Object.freeze([['intro', 4], ['verse', 8], ['build', 4], ['chorus', 8], ['solo', 8]].map(Object.freeze));
export const BARS = FORM.reduce((n, [, b]) => n + b, 0), ROUND = BARS * 4;
export const STARTS = Object.freeze(Object.fromEntries((() => { let b = 0; return FORM.map(([name, bars]) => { const at = b; b += bars; return [name, at]; }); })()));

/** Drums, a bar of sixteenths each: h hat, o open hat, r ride, c crash; s snare, g a ghost of one; k kick. */
const DRUMS = {
  rock: { verse: ['h.h.h.h.h.h.h.o.', '....s.......s...', 'k.....k.k.k.....'], chorus: ['r.r.r.r.r.r.r.r.', '....s.......s..g', 'k.k...k.k.k...k.'], solo: ['r...r...r...r...', '....s..g....s...', 'k...k...k...k.k.'], build: ['................', 's.s.s.s.s.s.s.s.', 'k...k...k...k...'], intro: ['o...o...o...o...', '....s.......s...', 'k..k..k.k.k.....'] },
  punk: { verse: ['h.h.h.h.h.h.h.h.', '..s...s...s...s.', 'k...k...k..kk...'], chorus: ['r...r...r...r...', '....s.......s...', 'k.k...k.k.k...k.'], solo: ['r.r.r.r.r.r.r.r.', '..s...s...s...s.', 'k...k...k..kk...'], build: ['h...h...h...h...', '........s.......', 'k.......k.k.....'], intro: ['o...o...o...o...', '....s.......s...', 'k.k.k...k.k.k...'] },
  city: { verse: ['h.hhh.hhh.hhh.hh', '....s..g.g..s...', 'k.....k..k....k.'], chorus: ['h.o.h.o.h.o.h.o.', '....s..g....s..g', 'k...k...k...k...'], solo: ['r.rrr.r.r.rrr.r.', '....s..g.g..s...', 'k.....k..k....k.'], build: ['h...h...h...h...', '....s.......s.ss', 'k...k...k...k...'], intro: ['h.h.h.h.h.h.h.o.', '....s.......s...', 'k.....k.k.......'] },
  funk: { verse: ['h.h.h.h.h.h.h.h.', '....s..g.g..s..g', 'k..k......k..k..'], chorus: ['r.r.r.r.r.r.r.r.', '....s..g....s...', 'k..k..k...k.....'], solo: ['h.h.h.o.h.h.h.o.', '....s..g.g..s..g', 'k..k......k..k..'], build: ['h...h...h...h...', '....s.......s...', 'k.k...k.k.k...k.'], intro: ['h.h.h.h.h.h.h.o.', '....s.......s...', 'k..k......k..k..'] },
  ballad: { verse: ['h...h...h...h...', '........s.......', 'k.........k.....'], chorus: ['r.r.r.r.r.r.r.r.', '....s.......s...', 'k.....k.k.......'], solo: ['r.r.r.r.r.r.r.r.', '....s.......s...', 'k.....k.k.k.....'], build: ['h.h.h.h.h.h.h.h.', '....s.......s...', 'k.......k.......'], intro: ['h...h...h...h...', '................', 'k...............'] },
};
export const drumsOf = (feel) => DRUMS[feel];
/** Ways out of a part, two beats long: s snare, 1 2 3 the toms, high to low. */
const FILLS = ['ss1122 33'.replace(' ', ''), 's.s.1123', '1122.3.3', 's1s2s3s3', '112233ss'];
/** What the chords are played as: each how, and by what bar: [beat, long, muted, accent]. */
const STRUMS = {
  chug: Array.from({ length: 8 }, (_, i) => [i / 2, 0.42, i % 4 !== 0, i % 4 ? 0.7 : 1]),
  ring: [[0, 1.4, false, 1], [1.5, 0.9, false, 0.85], [2.5, 0.45, false, 0.8], [3, 0.9, false, 0.9]],
  strum: [[0, 0.9, false, 1], [1, 0.45, false, 0.8], [1.5, 0.45, false, 0.6], [2.5, 0.45, false, 0.65], [3, 0.45, false, 0.9], [3.5, 0.45, false, 0.6]],
  chop: [[0.5, 0.2, false, 0.8], [1.25, 0.12, true, 0.5], [1.5, 0.2, false, 1], [2.25, 0.2, false, 0.7], [2.5, 0.12, true, 0.5], [3, 0.2, false, 0.9], [3.75, 0.2, false, 0.7]],
  long: [[0, 3.8, false, 1]], stabs: [[0, 0.8, false, 1], [1, 0.8, false, 0.8], [2, 0.8, false, 0.9], [3, 0.8, false, 0.85]],
};
const RHYTHM = { rock: { intro: ['power', 'ring'], verse: ['power', 'chug'], build: ['power', 'stabs'], chorus: ['power', 'ring'], solo: ['power', 'chug'] }, punk: { intro: ['power', 'ring'], verse: ['power', 'chug'], build: ['power', 'stabs'], chorus: ['power', 'chug'], solo: ['power', 'ring'] },
  city: { intro: ['full', 'chop'], verse: ['full', 'chop'], build: ['full', 'stabs'], chorus: ['full', 'chop'], solo: ['full', 'chop'] }, funk: { intro: ['full', 'chop'], verse: ['full', 'chop'], build: ['power', 'stabs'], chorus: ['power', 'ring'], solo: ['full', 'chop'] },
  ballad: { intro: ['full', 'pick'], verse: ['full', 'pick'], build: ['full', 'strum'], chorus: ['power', 'ring'], solo: ['power', 'ring'] } };
/** How the guitar sounds in each: clean, or driven. */
export const DRIVEN = (feel, part) => (feel === 'city' ? false : feel === 'funk' ? part === 'build' || part === 'chorus' : feel === 'ballad' ? part === 'chorus' || part === 'solo' : true);

const VOWELS = { a: 'ah', i: 'ee', u: 'oo', e: 'eh', o: 'oh', n: 'm' };
/** A line as it is written, as [{ beat, long, note }]. */
export function readLine(text) {
  let beat = 0; const out = [];
  for (const token of text.replace(/\|/g, ' ').trim().split(/\s+/)) { const [name, long] = token.split(':'), n = Number(long); if (!(n > 0)) throw new TypeError(`${token} is not a note and how long`); if (name !== '-') out.push({ beat, long: n, note: noteOf(name) }); beat += n; }
  return Object.assign(out, { beats: beat });
}

/** A line nobody wrote: `bars` bars over `chords`, from `seed`. It says a thing, says it again higher or lower, and answers it. */
export function makeLine(chords, { root, mode, seed, low = 64, high = 79, busy = 0, five = false }) {
  const scale = (five ? FIVE : SCALES)[mode].map((s) => (root + s) % 12), notes = []; for (let n = low; n <= high; n++) if (scale.includes(n % 12)) notes.push(n);
  const CELLS = [[[0, 0.5], [0.5, 0.5], [1, 1], [2, 0.5], [2.5, 1.2]], [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1]], [[0.5, 0.5], [1, 0.5], [1.5, 1], [2.5, 0.5], [3, 1]], [[0, 0.75], [0.75, 0.75], [1.5, 1.5], [3, 1]], [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1.6]]];
  const QUICK = [[[0, 0.5], [0.5, 0.5], [1, 0.25], [1.25, 0.25], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 1]], [[0, 1.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 0.5], [3.5, 0.5]], [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 0.5], [3.5, 0.5]], [[0, 0.75], [0.75, 0.25], [1, 1], [2, 0.25], [2.25, 0.25], [2.5, 0.5], [3, 1]]];
  const set = busy ? QUICK : CELLS, pick = (n) => Math.floor(hash(seed * 13.7 + n) * 1e6), a = set[pick(1) % set.length], b = set[pick(2) % set.length], turns = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (pick(20 + i) % 5) - 2), out = [];
  let at = Math.floor(notes.length * (0.35 + 0.3 * hash(seed)));
  chords.forEach((name, bar) => {
    const { tones } = chordOf(name), last = bar % 8 === 7, half = bar % 4 === 3, cell = last ? [[0, busy ? 1 : 3]] : half ? [[0, 0.5], [0.5, 0.5], [1, 2]] : bar % 2 ? b : a;
    cell.forEach(([beat, long], i) => {
      const step = turns[(i + (bar % 2) * 3) % 8]; at = Math.max(0, Math.min(notes.length - 1, at + step + (bar % 4 === 2 && i === 0 ? 2 : 0)));
      // (On the beat and long, it is a note of the chord.)
      if (beat % 2 === 0 || long >= 1) { let best = at; for (let d = 0; d < notes.length; d++) { const to = [at + d, at - d].find((k) => tones.includes(notes[k]?.valueOf() % 12)); if (to !== undefined) { best = to; break; } } at = best; }
      out.push({ beat: bar * 4 + beat, long: long * 0.95, note: notes[at] });
    });
  });
  return out;
}

const spread = (text, bars) => { const list = text.trim().split(/\s+/); return Array.from({ length: bars }, (_, i) => list[i % list.length]); };

/**
 * { name, bpm, second, round, sections, chords, events, parts: { lead, rhythm, bass }, groove, tune }. An event is { beat, who, kind, k, ... }: a string struck
 * ({ note(s), string, fret, long, mute, driven }), a drum ({ on }), or a syllable ({ note, long, sound, word }).
 */
export function arrange(song) {
  const { feel, mode } = song, root = chordOf(song.key).root, seed = song.seed ?? 1, second = 60 / song.bpm, events = [];
  const chords = FORM.flatMap(([part, bars]) => spread(song.chords[part], bars)), partAt = FORM.flatMap(([part, bars]) => Array.from({ length: bars }, (_, i) => ({ part, i, bars })));
  // The sixteenths between eighths come late, by the swing.
  const sw = (beat) => { const s = beat * 4, off = Math.abs(s - Math.round(s)) < 1e-6 && Math.round(s) % 2 === 1; return beat + (off ? (song.swing ?? 0) / 6 : 0); };
  const vary = (n) => 0.92 + 0.16 * hash(n * 3.3 + seed);

  // ——— Drums.
  const hits = [], KEY = { h: ['hihat', 0.6], o: ['hihat', 0.8, true], r: ['ride', 0.65], c: ['crash', 1], s: ['snare', 1], g: ['snare', 0.3], 1: ['tom1', 0.9], 2: ['tom2', 0.9], 3: ['floor', 1], k: ['kick', 1] };
  let last = { snare: -9, hand: 'L' };
  partAt.forEach(({ part, i, bars }, bar) => {
    const [tops, snares, kicks] = (part === 'verse' || part === 'solo') && song.beat ? song.beat : DRUMS[feel][part], leaving = i === bars - 1 || (bars === 8 && i === 3), fill = leaving ? FILLS[(bar * 7 + seed) % FILLS.length] : null, from = i === bars - 1 ? 8 : 12;
    for (let s = 0; s < 16; s++) {
      const beat = bar * 4 + s / 4, on = [];
      if (fill && s >= from) { const c = fill[s - 8]; if (c !== '.') on.push(KEY[c]); } else {
        const crash = s === 0 && (i === 0 || (bars === 8 && i === 4)) && !(feel === 'ballad' && part === 'verse');
        if (crash) on.push(KEY.c); else if (tops[s] !== '.') on.push(KEY[tops[s]]);
        // (In a build the snare comes in more and more.)
        const some = part === 'build' && (feel === 'rock') ? (s % 4 === 0 || i > 1 || s % 2 === 0) : true;
        if (snares[s] !== '.' && some && !(crash && hits.at(-1)?.beat === beat)) on.push(part === 'build' && feel === 'rock' ? ['snare', 0.35 + 0.16 * i + s * 0.008] : KEY[snares[s]]);
      }
      if (kicks[s] === 'k') on.push(KEY.k);
      const hands = on.filter(([d]) => d !== 'kick');
      for (const [drum, force, open] of on) {
        let limb = 'kick';
        if (drum !== 'kick') {
          const alone = hands.length === 1, round = ['snare', 'tom1', 'tom2', 'floor'].includes(drum), running = beat - last.snare < 0.55 && round && alone;
          limb = !round ? 'R' : !alone ? 'L' : running ? (last.hand === 'R' ? 'L' : 'R') : part === 'build' || (fill && s >= from) ? 'R' : 'L';
          if (round) last = { snare: beat, hand: limb };
        }
        hits.push({ limb, on: drum, beat: Math.min(sw(beat), ROUND - 0.01), force: Math.min(1, force * (drum === 'kick' ? 0.95 : vary(s + bar))), ...(open && { open: true }) });
      }
    }
  });
  const groove = createGroove({ round: ROUND, hits });
  for (const h of groove.hits) events.push({ beat: h.beat, who: 'drums', kind: h.on, k: h.force, open: h.open });

  // ——— The rhythm guitar.
  const rhythm = [];
  chords.forEach((name, bar) => {
    const { part, i, bars } = partAt[bar], [shape, way] = RHYTHM[feel][part], chord = chordOf(name), frets = fretsOf(chord, shape), driven = DRIVEN(feel, part);
    if (way === 'pick') {
      const s = frets.flatMap((f, j) => (f === null ? [] : [j])), order = [0, 2, 3, 4, 3, 2, 3, 2].map((j) => s[Math.min(j, s.length - 1)]);
      order.forEach((string, j) => { if (j && string === order[j - 1]) return; rhythm.push({ beat: bar * 4 + j / 2, long: 1.4, string, fret: frets[string], hold: frets, force: j ? 0.65 : 0.9, driven }); }); return;
    }
    for (const [beat, long, mute, force] of STRUMS[way]) { if (i === bars - 1 && part === 'build' && beat > 2) continue; rhythm.push({ beat: sw(bar * 4 + beat), long, frets, mute, force: force * vary(beat * 4 + bar), driven, stroke: way === 'chug' ? 'down' : undefined }); }
  });

  // ——— The bass: the roots, and on to the next one.
  const bass = [];
  const LINES = { rock: Array.from({ length: 8 }, (_, i) => [i / 2, 0.45, 0]), punk: Array.from({ length: 8 }, (_, i) => [i / 2, 0.4, 0]), city: [[0, 0.7, 0], [0.75, 0.2, 0], [1.5, 0.4, 12], [2, 0.4, 0], [2.5, 0.4, 7], [3.25, 0.2, 12], [3.5, 0.4, 7]], funk: [[0, 0.6, 0], [0.75, 0.2, 0], [1.5, 0.4, 12], [2.25, 0.2, 10], [2.5, 0.4, 7], [3.5, 0.4, 12]], ballad: [[0, 1.4, 0], [1.5, 0.45, 0], [2, 1.4, 7], [3.5, 0.45, 12]] };
  chords.forEach((name, bar) => {
    const { part, i, bars } = partAt[bar], down = chordOf(name).root, base = 28 + ((down - 4 + 12) % 12), next = 28 + ((chordOf(chords[(bar + 1) % BARS]).root - 4 + 12) % 12);
    if (song.riff && (part === 'verse' || part === 'solo' || part === 'intro')) { for (const [beat, n] of song.riff) bass.push({ beat: sw(bar * 4 + beat), long: 0.4, note: n - 12 + (((down - root + 12) % 12) <= 7 ? (down - root + 12) % 12 : (down - root + 12) % 12 - 12), force: beat ? 0.85 : 1 }); return; }
    const line = part === 'build' && feel !== 'punk' ? [[0, 0.8, 0], [1, 0.8, 0], [2, 0.8, 0], [3, 0.8, 0]] : LINES[feel];
    line.forEach(([beat, long, up], j) => {
      const walk = (i === 3 || i === bars - 1) && j === line.length - 1 && next !== base; let note = walk ? next + (next > base ? -1 : 1) : base + up; if (note > 50) note -= 12;
      bass.push({ beat: sw(bar * 4 + beat), long, note, force: (j ? 0.82 : 1) * vary(j + bar) });
    });
  });

  // ——— The singer, and what the lead guitar does round them.
  const words = (song.words ?? 'la la na ra').trim().split(/\s+/), sung = [], lead = []; let w = 0;
  const section = (part) => { const at = STARTS[part]; return { from: at * 4, chords: chords.slice(at, at + FORM.find(([n]) => n === part)[1]) }; };
  const written = (part, how) => { const { from, chords: list } = section(part), line = song[part] ? readLine(song[part]) : makeLine(list, { root, mode, seed: seed + how.seed, ...how }); return line.map((n) => ({ ...n, beat: n.beat + from })); };
  for (const [part, how] of [['verse', { seed: 1, low: 62, high: 76 }], ['build', { seed: 2, low: 67, high: 79 }], ['chorus', { seed: 3, low: 67, high: 81 }]]) {
    for (const n of written(part, how)) { const word = words[w++ % words.length]; sung.push({ ...n, beat: sw(n.beat), long: n.long * 0.96, word, sound: VOWELS[word.at(-1)] ?? 'ah', force: part === 'chorus' ? 1 : 0.85 }); }
  }
  const tuneIn = (part, text, more) => { const { from, chords: list } = section(part), line = text ? readLine(text) : makeLine(list, { root, mode, ...more }); for (const n of line) if (n.beat < list.length * 4) lead.push({ ...n, beat: sw(n.beat + from), force: 1, driven: DRIVEN(feel, part) || feel === 'rock' }); };
  tuneIn('intro', song.hook, { seed: seed + 5, five: true, low: 64, high: 79 });
  tuneIn('solo', null, { seed: seed + 9 + song.bpm, five: true, busy: feel === 'ballad' ? 0 : 1, low: 64, high: 81 });
  // Under the voice: picked chords in the verse, long notes over the chorus, and answers where the singer breathes.
  chords.forEach((name, bar) => {
    const { part, i } = partAt[bar], chord = chordOf(name), beats = bar * 4;
    if (part === 'verse' || part === 'build') {
      if (part === 'verse' && i < 4 && feel !== 'ballad') return;
      const frets = fretsOf(chord, 'full'), s = frets.flatMap((f, j) => (f === null || j < 1 ? [] : [j])).slice(-3), order = part === 'build' ? [0, 1, 2, 1, 0, 1, 2, 1] : [0, 1, 2, 1];
      order.forEach((j, n) => { const string = s[Math.min(j, s.length - 1)]; lead.push({ beat: beats + n * (part === 'build' ? 0.5 : 1), long: 0.9, string, fret: frets[string], note: GUITAR[string] + frets[string], hold: frets, force: 0.6, driven: false }); });
    }
    if (part === 'chorus') {
      const third = 71 + ((chord.tones[1] - 71 % 12 + 12) % 12), high = third > 78 ? third - 12 : third;
      if (i === 7) { const run = FIVE[mode].map((q) => 64 + ((root + q - 64 % 12 + 12) % 12)).sort((a, b) => a - b); [0, 0.5, 1, 1.5, 2, 2.5].forEach((b, n) => lead.push({ beat: beats + b, long: 0.45, note: run[n % run.length] + (n >= run.length ? 12 : 0), force: 0.9, driven: DRIVEN(feel, part) })); } else lead.push({ beat: beats, long: 2.6, note: high, shake: true, force: 0.8, driven: DRIVEN(feel, part) }, { beat: beats + 3, long: 0.9, note: 64 + ((chord.tones[2] - 64 % 12 + 12) % 12), force: 0.7, driven: DRIVEN(feel, part) });
    }
  });

  // ——— Onto the strings. One hand keeps near where it was.
  const onto = (list, tuning, near) => { let at = near; return list.sort((a, b) => a.beat - b.beat).filter((n, i, all) => !i || n.beat - all[i - 1].beat > 0.05).map((n) => { if (n.frets || n.hold) return n; const p = placeOf(n.note, tuning, at); if (p.fret) at = at * 0.6 + p.fret * 0.4; return { ...n, ...p }; }); };
  const parts = {}, players = { lead: onto(lead, GUITAR, 9), rhythm: onto(rhythm, GUITAR, 5), bass: onto(bass, BASS, 4) };
  for (const [who, list] of Object.entries(players)) {
    const tuning = who === 'bass' ? BASS : GUITAR;
    parts[who] = createPart({ round: ROUND, strings: tuning.length, notes: list.map(({ beat, long, string, fret, frets, hold, force, mute, shake, stroke }) => ({ beat, long, ...(frets ? { frets } : { string, fret }), ...(hold && { hold }), force, mute, shake: shake || (who === 'lead' && !hold && long >= 0.9), ...(stroke && { stroke }) })) });
    list.forEach((n, i) => {
      const next = list[i + 1]?.beat ?? ROUND + list[0].beat, stroke = parts[who].strokes[i].stroke, own = n.frets ?? tuning.map((_, j) => (j === n.string ? n.fret : null));
      const strings = own.flatMap((f, j) => (f === null ? [] : [{ string: j, fret: f, note: tuning[j] + f }]));
      events.push({ beat: n.beat, who, kind: n.frets ? 'chord' : 'note', k: n.force, strings: stroke === 'down' || who === 'bass' ? strings : strings.reverse(), long: n.hold ? n.long : Math.min(n.long, next - n.beat), mute: Boolean(n.mute), driven: Boolean(n.driven), shake: parts[who].notes[i].shake });
    });
  }
  const tune = createTune({ round: ROUND, notes: sung.map(({ beat, long, sound }) => ({ beat, long, sound })) });
  sung.forEach((n, i) => events.push({ beat: n.beat, who: 'voice', kind: 'sing', k: n.force, note: n.note, long: n.long, sound: n.sound, word: n.word, from: i && n.beat - sung[i - 1].beat - sung[i - 1].long < 0.2 ? sung[i - 1].note : null }));
  // They hold back in the verse, lean in through the build, and let go in the chorus.
  const lean = ({ part, i }, beat) => ({ intro: 0.9, verse: i < 4 ? 0.62 : 0.70, build: 0.66 + 0.34 * ((i * 4 + (beat % 4)) / 16), chorus: 1, solo: 0.94 })[part];
  for (const e of events) if (e.who !== 'voice') { const m = lean(partAt[Math.floor(e.beat / 4)], e.beat), solo = e.who === 'lead' && partAt[Math.floor(e.beat / 4)].part === 'solo'; e.k *= e.who === 'drums' ? 0.35 + 0.65 * m : e.who === 'bass' ? 0.6 + 0.4 * m : m; if (solo) e.k *= 1.2; }
  events.sort((a, b) => a.beat - b.beat);

  /** Events from beat `a` up to `b`, counted on and on, however many times round. */
  function between(a, b) { const out = []; for (let lap = Math.floor(a / ROUND); lap * ROUND < b; lap++) { const base = lap * ROUND; if (base + ROUND <= a) continue; for (const e of events) { const at = e.beat + base; if (at >= b) break; if (at >= a) out.push({ ...e, beat: at }); } } return out; }
  /** Where the song is at `beat`: { part, bar (into it), bars, chord, lap }. */
  const where = (beat) => { const b = Math.max(0, beat), bar = Math.floor(b / 4 + 1e-9) % BARS, p = partAt[bar]; return { part: p.part, bar: p.i, bars: p.bars, chord: chords[bar], lap: Math.floor(b / ROUND + 1e-9) }; };
  /** How much is left at `beat` of what `test(event)` last did, dying away in `tau` seconds. */
  const feel2 = (test, beat, tau) => { let most = 0; for (const e of between(Math.max(0, beat - Math.min(6, (tau * 4) / second)), beat + 1e-6)) if (test(e)) most = Math.max(most, e.k * Math.exp((-(beat - e.beat) * second) / tau)); return most; };
  return Object.freeze({ song, name: song.name, bpm: song.bpm, second, round: ROUND, chords, events, parts, groove, tune, between, where, feel: feel2 });
}
