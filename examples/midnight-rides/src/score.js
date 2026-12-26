/** What happens when: one list of events that the pictures and the sound both read. An event is { beat, kind, k (how hard, 0 to 1), n (what is played) }. */
const BEATS = 4;

/** `pattern(bar)` gives a bar's events, their beats counted from its start. */
export function createScore({ bpm, pattern }) {
  const bars = new Map(), second = 60 / bpm;
  const bar = (n) => { if (n < 0) return []; if (!bars.has(n)) { bars.set(n, pattern(n).map((e) => ({ k: 1, ...e, beat: n * BEATS + e.beat })).sort((a, b) => a.beat - b.beat)); if (bars.size > 64) bars.delete(bars.keys().next().value); } return bars.get(n); };
  const between = (a, b) => { const all = []; for (let n = Math.floor(a / BEATS); n * BEATS < b; n++) for (const e of bar(n)) if (e.beat >= a && e.beat < b) all.push(e); return all; };
  return {
    bpm, second, between,
    /** How much of the last `kinds` is still felt at `beat`, dying away with `tau` seconds. */
    feel(kinds, beat, tau) { let most = 0; for (const e of between(beat - 8, beat + 1e-6)) if (kinds.includes(e.kind)) most = Math.max(most, e.k * Math.exp((-(beat - e.beat) * second) / tau)); return most; },
  };
}
