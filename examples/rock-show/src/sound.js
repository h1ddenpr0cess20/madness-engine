/** The song: each venue's own, played by its game's own band, made on the spot. */

const noiseOf = (ctx) => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
/** What a sketch waits before its first bar. */
const LEAD_IN = 0.05;

/** The first `seconds` of a venue's song, as a buffer. With `end`, the band stops dead on that beat, and it rings out. */
export async function renderSong({ band, theme, tempo }, rate, seconds, { bars = Math.ceil((seconds * tempo) / 240), end = null } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil((seconds + LEAD_IN) * rate), rate), out = ctx.createGain(); out.gain.value = 0.9; out.connect(ctx.destination);
  if (end !== null) {
    const at = LEAD_IN + (end * 60) / tempo;
    out.gain.setValueAtTime(0.9, at + 0.24 * (60 / tempo)); out.gain.setTargetAtTime(0, at + 0.24 * (60 / tempo), 0.05);
    // The room goes on for a while after they have stopped.
    const hall = ctx.createConvolver(), tail = ctx.createBuffer(2, rate * 3, rate), wet = ctx.createGain(); for (const c of [0, 1]) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4; }
    hall.buffer = tail; wet.gain.setValueAtTime(0, 0); wet.gain.setValueAtTime(0.35, at - 0.01); out.connect(wet).connect(hall).connect(ctx.destination);
  }
  band.createBand(ctx, out, noiseOf(ctx)).sketch(theme, tempo, bars);
  const whole = await ctx.startRendering(), cut = Math.round(LEAD_IN * rate), made = new AudioBuffer({ numberOfChannels: 2, length: Math.ceil(seconds * rate), sampleRate: rate });
  for (const c of [0, 1]) made.copyToChannel(whole.getChannelData(c).subarray(cut), c);
  return made;
}

/** The band, live. `beat()` is the beat that is being heard, not the one being made. */
export class Player {
  ctx = null; band = null; venue = null; level = 0.8;
  open() {
    if (!this.ctx) { this.ctx = new AudioContext({ latencyHint: 'playback' }); this.out = this.ctx.createGain(); this.out.gain.value = this.level; this.out.connect(this.ctx.destination); this.noise = noiseOf(this.ctx); this.bands = new Map(); }
    return this.ctx.resume();
  }
  get playing() { return Boolean(this.band?.playing); }
  play(venue) {
    this.open().catch(() => {}); this.stop();
    if (!this.bands.has(venue.band)) this.bands.set(venue.band, venue.band.createBand(this.ctx, this.out, this.noise));
    this.band = this.bands.get(venue.band); this.venue = venue; this.band.start(venue.theme, venue.tempo);
  }
  stop() { this.band?.stop(); }
  volume(v) { this.level = v; if (this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
  beat() { return this.playing ? this.band.beatAt(this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0)) : null; }
}
