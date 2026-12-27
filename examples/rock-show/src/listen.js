/**
 * What a band plays, taken down as it plays it. The band is given an audio context that makes no sound and only notes what is started on it, so
 * the picture has the song's own drums, whatever the song: nothing is guessed, and nothing is written out twice.
 */

/** A knob that remembers what it was first set to, the most it was turned up to, and where it slid to. */
function param() {
  const p = {
    value: 0, first: null, peak: 0, to: null,
    setValueAtTime(v) { p.first ??= v; p.peak = Math.max(p.peak, v); return p; },
    linearRampToValueAtTime(v) { p.peak = Math.max(p.peak, v); return p; },
    exponentialRampToValueAtTime(v) { p.to = v; return p; },
    setTargetAtTime: () => p, setValueCurveAtTime: () => p, cancelScheduledValues: () => p,
  };
  return p;
}
const KNOBS = ['gain', 'frequency', 'detune', 'Q', 'pan', 'delayTime', 'threshold', 'knee', 'ratio', 'attack', 'release', 'playbackRate', 'offset'];

function deafContext(heard) {
  const node = (kind) => {
    const n = { kind, type: '', to: null, connect(d) { n.to ??= d; return d; }, disconnect() {}, start(when) { heard(n, when); }, stop() {} };
    for (const k of KNOBS) n[k] = param();
    return n;
  };
  const buffer = (channels, length, sampleRate) => ({ length, sampleRate, duration: length / sampleRate, getChannelData: () => new Float32Array(length) });
  return new Proxy({ currentTime: 0, sampleRate: 8000, createBuffer: buffer, createPeriodicWave: () => ({}) }, {
    get: (o, k) => o[k] ?? (String(k).startsWith('create') ? () => node(String(k).slice(6)) : undefined),
  });
}

/** The bursts of noise that are a drum of their own: the filter's type and frequency, what it is, and how loud it is played full on. */
const NOISES = [['highpass', 4200, 'crash', 0.5], ['highpass', 4000, 'crash', 0.26], ['highpass', 7000, 'hat', 0.55], ['bandpass', 3200, 'brush', 0.22], ['bandpass', 2600, 'rim', 0.5], ['bandpass', 1700, 'rim', 0.4]];
const near = (a, b) => Math.abs(a - b) < 1e-6;
/** What drum it is that was started, or null: each is told by how the bands' kits make it. */
function drumOf(n) {
  const f = n.frequency;
  if (n.kind === 'Oscillator') {
    if (n.type === 'triangle' && near(f.first, 230) && near(f.to, 150)) return ['snare', n.to.gain.peak / 0.42];
    if (n.type === 'sine' && near(f.first, 150) && near(f.to, 48)) return ['kick', n.to.gain.peak];
    if (n.type === 'sine' && f.to && near(f.first / f.to, 1.6)) return ['tom', n.to.gain.peak / 0.6];
  } else if (n.kind === 'BufferSource') {
    // (A burst of noise goes through a filter and an envelope, in one order or the other.)
    const chain = [n.to, n.to?.to], filter = chain.find((c) => c?.kind === 'BiquadFilter'), level = chain.find((c) => c?.kind === 'Gain')?.gain.peak ?? 0;
    if (!filter) return null;
    const at = filter.frequency.first ?? filter.frequency.value, found = NOISES.find(([type, f]) => type === filter.type && near(f, at));
    if (found) return [found[2], level / found[3]];
  }
  return null;
}

/** The first `bars` bars of a venue's song: [{ beat, kind, level }], in order. */
export function listen({ band, theme, tempo }, bars) {
  const started = [], ctx = deafContext((n, when) => started.push([n, when]));
  band.createBand(ctx, ctx.createGain(), ctx.createBuffer(1, 8000, 8000)).sketch(theme, tempo, bars);
  // Only now, since a drum may be bent after it is started. (The band's sketch starts a twentieth of a second in.)
  return started.flatMap(([n, when]) => {
    const drum = drumOf(n);
    return drum && drum[1] > 0 ? [{ beat: Math.round((((when - 0.05) * tempo) / 60) * 1e4) / 1e4, kind: drum[0], level: Math.min(1.2, drum[1]) }] : [];
  }).sort((a, b) => a.beat - b.beat);
}
