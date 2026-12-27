/** A song of the listener's own: where its beat is. Only read here, in the page, and sent nowhere. */
const HOP = 0.01;
/** The slowest and quickest a beat is taken to be: a faster or slower song is heard at half or twice its speed. */
const SLOW = 75, FAST = 150;
export const fold = (bpm) => { while (bpm > FAST) bpm /= 2; while (bpm < SLOW) bpm *= 2; return bpm; };

/** How much louder each hundredth of a second is than what came before: of the low end (kicks), and of what is well above it (snares, mostly). */
function onsets(x, rate) {
  const hop = rate * HOP, n = Math.floor(x.length / hop), low = new Float32Array(n), high = new Float32Array(n), k = 1 - Math.exp((-2 * Math.PI * 140) / rate), k2 = 1 - Math.exp((-2 * Math.PI * 1200) / rate); let y = 0, z = 0;
  for (let i = 0; i < n; i++) { let a = 0, b = 0; for (let j = Math.floor(i * hop), end = Math.floor((i + 1) * hop); j < end; j++) { y += k * (x[j] - y); z += k2 * (x[j] - z); a += y * y; b += (x[j] - z) ** 2; } low[i] = (a / hop) ** 0.25; high[i] = (b / hop) ** 0.25; }
  return [low, high].map((v) => {
    const rise = v.map((q, i) => (i < 2 ? 0 : Math.max(0, q - Math.max(v[i - 1], v[i - 2])))), mean = rise.reduce((s, q) => s + q, 0) / n, wide = Math.sqrt(rise.reduce((s, q) => s + (q - mean) ** 2, 0) / n) || 1;
    return rise.map((q, i) => (((rise[i - 1] ?? 0) + 2 * q + (rise[i + 1] ?? 0)) / 4 - mean) / wide);
  });
}

/** { bpm, offset } of `x` (samples of one channel): the beat's speed, and the seconds to the first one. For music that keeps one tempo throughout. */
export function findBeat(x, rate) {
  const [low, high] = onsets(x.length > rate * 180 ? x.subarray(0, rate * 180) : x, rate), n = low.length, e = low.map((v, i) => v + high[i]);
  if (n < 400) return { bpm: 120, offset: 0 };
  /** What stands under the teeth of a comb laid along `v`, on the average: `lag` apart, the first at `from`. */
  const comb = (v, lag, from) => { let s = 0, c = 0; for (let t = from; t < n - 1; t += lag) { const i = Math.floor(t), f = t - i; s += v[i] * (1 - f) + v[i + 1] * f; c++; } return c ? s / c : 0; };
  const along = (lag) => { const i = Math.floor(lag), f = lag - i; let s = 0; for (let t = 0; t + i + 1 < n; t++) s += e[t] * (e[t + i] * (1 - f) + e[t + i + 1] * f); return s / (n - i); };
  const tries = []; for (let bpm = SLOW; bpm < FAST; bpm += 0.5) { const lag = 6000 / bpm; tries.push([along(lag) + along(lag * 2) + along(lag * 4), bpm]); }
  const peaks = tries.filter(([v], i) => v >= (tries[i - 1]?.[0] ?? -Infinity) && v >= (tries[i + 1]?.[0] ?? -Infinity)).sort((a, b) => b[0] - a[0]).slice(0, 8);
  // At its own speed nearly everything falls on a quarter of a beat, wherever the beat is. At four fifths of it, or two thirds, much does not.
  let out = { bpm: 120, offset: 0 }, top = -Infinity;
  for (const [, about] of peaks) for (let bpm = about - 0.6; bpm <= about + 0.6; bpm += 0.02) {
    const lag = 6000 / bpm, like = Math.exp(-0.5 * (Math.log2(bpm / 112) / 0.9) ** 2);
    for (let f = 0; f < lag / 4; f += 1.5) { const v = (comb(e, lag / 4, f) + 0.35 * Math.max(...[0, 1, 2, 3].map((q) => comb(e, lag, f + (q * lag) / 4)))) * like; if (v > top) { top = v; out = { bpm, offset: f }; } }
  }
  // (A tempo written as a whole number is usually just that.)
  if (Math.abs(out.bpm - Math.round(out.bpm)) < 0.07) out.bpm = Math.round(out.bpm);
  // Which quarter is the beat: where a kick and a snare each come round, bar after bar.
  const lag = 6000 / out.bpm, round = (v, f) => Math.max(...[0, 1, 2, 3].map((q) => comb(v, lag * 4, (f + q * lag) % (lag * 4)))), rough = out.offset; top = -Infinity;
  for (let q = 0; q < 4; q++) { const f = rough + (q * lag) / 4, v = round(low, f) + round(high, f) + 0.5 * comb(e, lag, f); if (v > top) { top = v; out.offset = f; } }
  const near = out.offset; top = -Infinity;
  for (let d = -3; d <= 3; d += 0.5) { const f = (near + d + lag) % lag, v = comb(e, lag, f); if (v > top) { top = v; out.offset = f * HOP; } }
  return out;
}

/** What somebody tapped along to `track` at (seconds into it) makes of its beat. Close to what was found already, only the place is taken. */
export function byTaps(track, taps) {
  const n = taps.length, mid = (n - 1) / 2, mean = taps.reduce((s, v) => s + v, 0) / n, step = taps.reduce((s, v, i) => s + (i - mid) * (v - mean), 0) / taps.reduce((s, _, i) => s + (i - mid) ** 2, 0);
  const said = fold(60 / step), bpm = Math.abs(said / track.bpm - 1) < 0.06 ? track.bpm : said, beat = 60 / bpm, turn = (2 * Math.PI) / beat;
  const at = Math.atan2(taps.reduce((s, v) => s + Math.sin(v * turn), 0), taps.reduce((s, v) => s + Math.cos(v * turn), 0)) / turn;
  return { bpm, offset: (at + beat) % beat };
}

export async function openTrack(ctx, file) {
  const buffer = await ctx.decodeAudioData(await file.arrayBuffer()), x = new Float32Array(buffer.length), n = buffer.numberOfChannels;
  for (let c = 0; c < n; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i] / n; }
  let sum = 0; for (let i = 0; i < x.length; i += 7) sum += x[i] * x[i];
  // (Quiet and loud songs are brought to about the same.)
  const loud = Math.sqrt((sum * 7) / x.length); return { name: file.name.replace(/\.[^.]+$/, ''), buffer, gain: Math.min(1.6, 0.13 / Math.max(0.01, loud)), ...findBeat(x, buffer.sampleRate) };
}
