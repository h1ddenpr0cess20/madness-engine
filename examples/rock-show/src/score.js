/**
 * A song as Rock hears it: its hits (listen.js), where in the song each bar is, and what he does about it. He rolls a notch to every beat, so
 * that the turn arrives on the beat, and slams down on the big ones. All of it is worked out from the beat alone.
 */
import { FORM, FORM_LENGTH } from 'madness-engine/music/theory';
import { listen } from './listen.js';

const smooth = (t) => t * t * (3 - 2 * t), clamp01 = (t) => Math.min(1, Math.max(0, t));
/** How far he turns in a beat, in radians, by part of the song; more when he is told to go. */
const NOTCH = { intro: 0.22, verse: 0.62, chorus: 0.95, break: 0.16, solo: 1.15 };
/** What counts as a sharp hit, whatever the drummer has in his hands. */
const SHARP = ['snare', 'rim', 'brush'], WEIGHT = { snare: 1, rim: 0.55, brush: 0.4 };

/** `bars` of it, over and over (a whole song unless said); `end` is a beat after which nothing more is played (null for never). */
export function createScore(venue, { bars = FORM_LENGTH, end = null } = {}) {
  const lap = bars * 4, tempo = venue.tempo, second = 60 / tempo, events = listen(venue, bars).filter((e) => end === null || e.beat <= end + 1e-6);
  const parts = []; for (let b = 0, i = 0; b < bars; i++) { const [name, long] = FORM[i % FORM.length]; for (let j = 0; j < long && b < bars; j++, b++) parts.push({ name, of: j, last: j === long - 1 }); }
  const partAt = (beat) => parts[Math.floor(wrap(beat) / 4 + 1e-6) % bars];
  const wrap = (beat) => ((beat % lap) + lap) % lap;

  // Where he comes down: every crash, the first beat of the loud bars, and of every other bar of a verse.
  const slams = new Map();
  for (let b = 0; b < bars; b++) { const p = parts[b]; if (['chorus', 'solo'].includes(p.name)) slams.set(b * 4, 0.34); else if (p.name === 'verse' && b % 2 === 0) slams.set(b * 4, 0.2); }
  for (const e of events) if (e.kind === 'crash') slams.set(e.beat, 0.42 + 0.3 * e.level);
  if (end !== null) for (const b of [...slams.keys()]) if (b > end) slams.delete(b);
  const downs = [...slams].map(([beat, height]) => ({ beat, height })).sort((a, b) => a.beat - b.beat);

  // How far round he is at each beat of the song.
  const turned = [0];
  for (let b = 0; b < lap; b++) { const p = parts[b >> 2]; turned.push(turned[b] + (end !== null && b >= end ? 0.05 : p.last && b % 4 >= 2 ? 2.1 : NOTCH[p.name])); }

  const of = (kinds) => events.filter((e) => kinds.includes(e.kind)), kicks = of(['kick', 'tom']), sharps = of(SHARP), crashes = of(['crash']), toms = of(['tom']);
  const lists = { kick: kicks, sharp: sharps, crash: crashes, tom: toms };
  /** The last few of a kind before `beat`, latest first, as [{ age (seconds), level }]. */
  function recent(kind, beat, count = 1) {
    const list = lists[kind], at = wrap(beat); let lo = 0, hi = list.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].beat <= at + 1e-6) lo = mid + 1; else hi = mid; }
    const out = [];
    for (let i = lo - 1; i >= 0 && out.length < count; i--) out.push({ age: (at - list[i].beat) * second, level: list[i].level * (WEIGHT[list[i].kind] ?? 1), beat: list[i].beat });
    return out;
  }
  /** How much of a hit is still to be felt, dying away over `tau` seconds. */
  const feel = (kind, beat, tau) => recent(kind, beat, 3).reduce((n, e) => Math.max(n, e.level * Math.exp(-e.age / tau)), 0);
  const lastDown = (at) => { let d = null; for (const s of downs) { if (s.beat <= at + 1e-6) d = s; else break; } return d; };

  return {
    venue, tempo, second, bars, lap, end, events, downs, partAt, recent, feel, wrap,
    /** The hits in a bar that a cut may fall on: at least half a beat apart, and not on the bar line. */
    accents(bar) {
      const from = (((bar % bars) + bars) % bars) * 4, out = []; let was = 0;
      for (const e of events) { const b = e.beat - from; if (b < 0.45 || b > 3.6 || !['snare', 'tom', 'crash', 'kick', 'rim', 'brush'].includes(e.kind)) continue; if (b - was >= 0.95 || (e.kind === 'tom' && b - was >= 0.45)) { out.push(b); was = b; } }
      return out;
    },
    /** { y, squash, pitch, yaw, lean, slam: { age, height } or null }: how he is at a beat. */
    pose(beat) {
      const at = wrap(beat), i = Math.floor(at + 1e-9), u = at - i, stopped = end !== null && at > end, going = stopped ? smooth(u) : u ** 3.2;
      // It arrives with some speed on, and rocks as it stops.
      const jolt = (n) => (n < 0 ? 0 : turned[n + 1] - turned[n]), rock = stopped ? 0 : 0.16 * jolt(i - 1) * Math.exp(-u * second * 11) * Math.sin(u * second * 26);
      const pitch = turned[i] + (turned[i + 1] - turned[i]) * going + rock, next = downs.find((d) => d.beat > at + 1e-6), last = lastDown(at);
      let y = 0;
      if (next && next.beat - at < 1) { const q = 1 - (next.beat - at); y = next.height * 4 * q * (1 - q) * (0.6 + 0.8 * q); }
      const age = last ? (at - last.beat) * second : 9, hit = last ? last.height * Math.exp(-age * 9) * Math.cos(age * 24) : 0, crouch = next && next.beat - at < 1.35 && next.beat - at >= 1 ? Math.sin(((1.35 - (next.beat - at)) / 0.35) * Math.PI) * 0.05 : 0;
      const kick = 0.05 * feel('kick', beat, 0.07);
      return { y: y - (y > 0 ? 0 : kick), squash: 0.34 * hit + crouch, pitch, yaw: 0.16 * at + 0.35 * Math.sin(at * 0.19), lean: 0.1 * Math.sin((at * Math.PI) / 4), slam: last ? { age, height: last.height } : null };
    },
    /** How loud the song is there, 0 to 1. */
    heat(beat) { const at = wrap(beat); if (end !== null && at > end) return clamp01(1 - ((at - end) * second) / 2.2) * 0.9; const p = partAt(at); return { intro: 0.45 + 0.1 * p.of, verse: 0.75, chorus: 1, break: 0.4, solo: 1 }[p.name]; },
  };
}
