/**
 * The one list. Everything that happens, on the beat it happens: what is heard, what he does, what the threads do and where the cuts fall are all
 * read from here. A round is sixteen bars, and there is always another: round `n` is worked out from the seed and `n` alone.
 */
import { hash } from './montage.js';

export const BPM = 96, SECOND = BPM / 60, BARS = 16, ROUND = BARS * 4;
/** What the bars are: alone, then the beat finds him, then the threads have him, then he tears out of them, then nothing. */
export const PARTS = Object.freeze([['alone', 0, 4], ['walk', 4, 6], ['rage', 6, 10], ['bound', 10, 12], ['torn', 12, 15], ['gone', 15, 16]]);
export const partAt = (bar) => PARTS.find(([, from, to]) => bar >= from && bar < to)[0];

// (E minor, a bar or two to a chord. Notes are MIDI's.)
const TURNS = [[40, 40, 36, 36, 45, 45, 47, 47], [40, 40, 43, 43, 36, 36, 47, 47], [40, 40, 45, 45, 36, 36, 38, 38]];
const SCALE = [64, 66, 67, 71, 72, 74, 76, 79, 83];
/** Beats a kick or a snare may fall on in a bar: [beat, force]. */
const KICKS = { walk: [[[0, 1], [2.5, 0.8]], [[0, 1], [2, 0.7], [2.5, 0.8]]], rage: [[[0, 1], [0.75, 0.7], [2, 0.9]], [[0, 1], [1.5, 0.7], [2.5, 0.9]], [[0, 1], [2, 0.8], [2.5, 0.7]]], torn: [[[0, 1], [0.75, 0.8], [2, 1], [2.75, 0.7]], [[0, 1], [1.5, 0.8], [2, 1], [2.5, 0.8]]] };
const SNARES = { walk: [[[1, 0.8], [3, 0.9]]], rage: [[[1, 0.9], [3, 1]], [[1, 0.9], [3, 0.9], [3.5, 0.8]]], torn: [[[1, 1], [3, 1]], [[1, 1], [3, 1], [3.5, 0.9]]] };
const some = (list, n) => list[Math.floor(hash(n) * list.length) % list.length];

/** The events of round `n`: { beat (from the start of it all), kind, force, ... }, in order. */
export function roundOf(n, seed = 0) {
  const out = [], s = seed * 131 + n * 977, at = (bar, beat, kind, force, more = {}) => out.push({ beat: (n * BARS + bar) * 4 + beat, kind, force, ...more });
  const turn = TURNS[(n + seed) % TURNS.length], motif = [0, 1.5, 3, 4.5, 6].map((b, i) => [b, Math.floor(hash(s + i * 3.3) * 6)]); let foot = 0, hand = 0;
  for (let bar = 0; bar < BARS; bar++) {
    const part = partAt(bar), root = turn[bar % 8], q = s + bar * 17, half = bar % 2;
    // The strings: five notes over two bars, the same five each time, moved with the chord.
    if (part === 'alone' || part === 'bound' || part === 'walk') for (const [b, d] of motif) if (Math.floor(b / 4) === half) { if (bar === 0 && b < 1 && n === 0) continue; at(bar, b % 4, 'pluck', part === 'walk' ? 0.6 : 0.9, { note: SCALE[(d + (bar >= 2 ? half * 2 : 0)) % SCALE.length] }); }
    if (part === 'gone') { at(bar, 0, 'crash', 1, { last: true }); at(bar, 0, 'bass', 1, { note: 40, long: 0.5 }); at(bar, 2, 'pluck', 0.7, { note: 64 }); continue; }
    if (part === 'bound') { // It winds up, and he with it.
      at(bar, 0, 'bass', 0.6, { note: root, long: 4 }); if (bar === 10) at(bar, 0, 'riser', 1, { long: 8 });
      for (let b = 0; b < 4; b += bar === 10 ? 1 : 0.5) if (!(bar === 11 && b >= 3)) at(bar, b, 'pull', 0.4 + 0.5 * (((bar - 10) * 4 + b) / 8)); continue;
    }
    if (part === 'alone') { at(bar, 0, 'bass', 0.35 + 0.1 * bar, { note: root, long: 4 }); if (bar >= 2) for (const b of [0, 1, 2, 3]) at(bar, b, 'hat', 0.4); if (bar === 3) { at(bar, 3.5, 'snare', 0.4, { hand: 'L' }); } if (bar === 2) at(bar, 0, 'drag', 1, { long: 2.5 }); continue; }
    if (bar === 12) at(bar, 0, 'tear', 1);
    // (The bar he tears loose in is left to it: nothing else until he has got his breath.)
    const from = bar === 12 ? 2 : 0;
    for (const [b, f] of some(KICKS[part], q)) if (b >= from) at(bar, b, 'kick', f, { foot: 'RL'[foot++ % 2] });
    for (const [b, f] of some(SNARES[part], q + 5)) if (b >= from) at(bar, b, 'snare', f, { hand: 'RL'[hand++ % 2] });
    for (let b = 0; b < 4; b += part === 'walk' ? 1 : 0.5) at(bar, b, 'hat', b % 1 ? 0.45 : 0.7);
    for (const [b, d] of part === 'walk' ? [[0, 0], [2.5, 0]] : [[0, 0], [1, 0], [2, 0], [2.5, 12], [3.5, 7]]) at(bar, b, 'bass', 0.9, { note: root + d, long: 0.9 });
    if (part !== 'walk') at(bar, 0, 'chord', part === 'torn' ? 1 : 0.7, { note: root + 12, long: 4 });
  }
  return out.sort((a, b) => a.beat - b.beat).map((e, i) => ({ ...e, id: n * 1000 + i }));
}

export function createScore(seed = 0) {
  const rounds = new Map(), round = (n) => { if (n < 0) return []; if (!rounds.has(n)) { rounds.set(n, roundOf(n, seed)); if (rounds.size > 6) rounds.delete(rounds.keys().next().value); } return rounds.get(n); };
  const between = (a, b) => { const out = []; for (let n = Math.max(0, Math.floor(a / ROUND)); n * ROUND < b; n++) for (const e of round(n)) if (e.beat >= a - 1e-6 && e.beat < b - 1e-6) out.push(e); return out; };
  return {
    seed, round, between,
    /** What was struck lately: the sum of `kind` still felt at `beat`, dying away over `tau` seconds. */
    feel: (kind, beat, tau) => between(beat - tau * 6 * SECOND, beat + 2e-6).reduce((v, e) => (e.kind === kind ? Math.max(v, e.force * Math.exp((e.beat - beat) / SECOND / tau)) : v), 0),
    /** { round, bar (in it), into (beats into the bar), part }. */
    where: (beat) => { const n = Math.max(0, Math.floor(beat / ROUND + 1e-9)), b = Math.max(0, beat - n * ROUND), bar = Math.min(BARS - 1, Math.floor(b / 4 + 1e-9)); return { round: n, bar, into: b - bar * 4, at: b, part: partAt(bar) }; },
    /** Beats of the bar with `beat` in it that a cut may fall on. */
    accents: (beat) => { const from = Math.floor(beat / 4 + 1e-9) * 4; return [...new Set(between(from + 0.1, from + 4).filter((e) => ['kick', 'snare'].includes(e.kind) && e.force > 0.75).map((e) => e.beat - from))]; },
  };
}
