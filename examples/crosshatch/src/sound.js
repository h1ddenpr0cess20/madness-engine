/** What it sounds like, made from nothing but the list: every sound is one of score.js's events, played on its beat. No recordings. */
import { hash } from './montage.js';
import { SECOND } from './score.js';

const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const buffer = (ctx, seconds, fill, channels = 1) => { const n = Math.ceil(seconds * ctx.sampleRate), b = ctx.createBuffer(channels, n, ctx.sampleRate); for (let c = 0; c < channels; c++) fill(b.getChannelData(c), c, ctx.sampleRate); return b; };
/** Noise that is the same every time. */
const noisy = (d, seed) => { let s = (Math.floor(hash(seed) * 2 ** 31) | 1) >>> 0; for (let i = 0; i < d.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; d[i] = s / 2147483648 - 1; } };
/** A plucked string: a burst of noise going round and round, losing a little each time. */
function string(d, f, rate, seed) {
  const n = Math.max(2, Math.round(rate / f - 0.5)), ring = new Float32Array(n); noisy(ring, seed); let last = 0; for (let i = 0; i < n; i++) ring[i] = last = 0.45 * last + 0.55 * ring[i];
  for (let i = 0, p = 0; i < d.length; i++) { const q = (p + 1) % n; d[i] = ring[p] * Math.min(1, i / 40) * Math.min(1, (d.length - i) / 2000); ring[p] = 0.4985 * (ring[p] + ring[q]); p = q; }
}
const curve = (k) => Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(k * (i / 512 - 1)) / Math.tanh(k));

/** The desk everything is plugged into. `play(event, when)` sounds one event at `when`, in the context's own seconds. */
export function createDesk(ctx, out = ctx.destination) {
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
  const master = gain(0.8), press = ctx.createDynamicsCompressor(); Object.entries({ threshold: -14, knee: 10, ratio: 4, attack: 0.004, release: 0.14 }).forEach(([k, v]) => { press[k].value = v; }); master.connect(press).connect(out);
  const room = ctx.createConvolver(); room.buffer = buffer(ctx, 2.6, (d, c, rate) => { noisy(d, 40 + c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; low += (d[i] - low) * (0.12 + 0.5 * Math.exp(-t * 3)); d[i] = low * Math.exp(-t * 2.6) * Math.min(1, t / 0.012); } }, 2); room.connect(gain(0.55, master));
  const wet = gain(1, room), amp = ctx.createWaveShaper(); amp.curve = curve(5); amp.oversample = '2x'; const cab = filter('lowpass', 2300, 0.9, null), dirt = gain(1, amp); amp.connect(filter('highpass', 90, 0.5, cab)); const guitar = gain(0.20, master); cab.connect(guitar); guitar.connect(gain(0.35, wet));
  const fuzz = ctx.createWaveShaper(); fuzz.curve = curve(2.4); const low = gain(1, fuzz), deep = filter('lowpass', 620, 1.1, gain(0.42, master)); fuzz.connect(deep);
  const hiss = buffer(ctx, 3, (d) => noisy(d, 7)), strings = new Map();
  const env = (to, when, peak, up, down) => { const g = gain(0, to); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak, when + up); g.gain.exponentialRampToValueAtTime(0.0004, when + up + down); return g; };
  const tone = (type, f, when, long, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, when); o.connect(to); o.start(when); o.stop(when + long); return o; };
  const noise = (when, long, to, at = 0) => { const s = ctx.createBufferSource(); s.buffer = hiss; s.loop = true; s.connect(to); s.start(when, at % 2.9); s.stop(when + long); return s; };
  /** A pencil, dragged: what every thread sounds like. */
  const scratch = (when, long, force, f, id) => { const e = env(gain(0.5, master), when, 0.16 * force, 0.02, long), b = filter('bandpass', f, 1.6, e); for (let i = 0; i < 3; i++) b.frequency.linearRampToValueAtTime(f * (0.75 + 0.6 * hash(id + i)), when + (long * (i + 1)) / 3); noise(when, long + 0.05, b, hash(id) * 2); };
  const VOICES = {
    kick(w, { force: f, id }) { const e = env(master, w, 0.95 * f, 0.002, 0.30), o = tone('sine', 150, w, 0.4, e); o.frequency.exponentialRampToValueAtTime(44, w + 0.09); const c = env(master, w, 0.25 * f, 0.001, 0.02); noise(w, 0.04, filter('highpass', 1800, 0.7, c)); scratch(w, 0.30, f, 1500, id); },
    snare(w, { force: f, id }) { const e = env(master, w, 0.55 * f, 0.001, 0.17), b = filter('bandpass', 2100, 0.6, e); noise(w, 0.3, b, hash(id)); e.connect(gain(0.6, wet)); const t = env(master, w, 0.42 * f, 0.001, 0.11); tone('triangle', 205, w, 0.2, t).frequency.exponentialRampToValueAtTime(150, w + 0.08); scratch(w, 0.26, f, 4200, id); },
    hat(w, { force: f, id }) { noise(w, 0.08, filter('highpass', 7800, 0.8, env(master, w, 0.13 * f, 0.001, 0.035 + 0.02 * hash(id))), hash(id * 3)); },
    bass(w, { note, force: f, long }) { const s = long / SECOND, e = gain(0, low); e.gain.setValueAtTime(0, w); e.gain.linearRampToValueAtTime(0.75 * f, w + 0.012); e.gain.setTargetAtTime(0.45 * f, w + 0.05, 0.12); e.gain.setTargetAtTime(0, w + s * 0.9, 0.06); tone('sawtooth', hz(note - 12), w, s + 0.4, gain(0.5, e)); tone('sine', hz(note - 12), w, s + 0.4, gain(0.8, e)); },
    chord(w, { note, force: f, long }) { const s = long / SECOND, e = gain(0, dirt); e.gain.setValueAtTime(0, w); e.gain.linearRampToValueAtTime(0.34 * f, w + 0.01); e.gain.setTargetAtTime(0.22 * f, w + 0.1, 0.5); e.gain.setTargetAtTime(0, w + s * 0.94, 0.05); for (const [n, d] of [[0, -7], [0, 6], [7, -4], [7, 8], [12, 0]]) tone('sawtooth', hz(note + n), w, s + 0.4, e).detune.value = d; },
    pluck(w, { note, force: f, id }) { const key = note; if (!strings.has(key)) strings.set(key, buffer(ctx, 2.4, (d, c, rate) => string(d, hz(note), rate, note))); const s = ctx.createBufferSource(), side = ctx.createStereoPanner(); side.pan.value = 0.8 * (hash(id * 1.9) - 0.5) * 2; s.buffer = strings.get(key); s.connect(filter('lowpass', 3600, 0.4, gain(0.50 * f, side))); side.connect(master); side.connect(gain(0.7, wet)); s.start(w); },
    pull(w, { force: f, id }) { const e = env(master, w, 0.50 * f, 0.004, 0.22), o = tone('triangle', 92, w, 0.35, e); o.frequency.exponentialRampToValueAtTime(58, w + 0.2); e.connect(gain(0.4, wet)); scratch(w, 0.12, f * 0.8, 2600, id); },
    riser(w, { long }) { const s = (long - 0.35) / SECOND, e = gain(0, master); e.gain.setValueAtTime(0.0005, w); e.gain.exponentialRampToValueAtTime(0.20, w + s); e.gain.linearRampToValueAtTime(0, w + s + 0.02); const b = filter('bandpass', 300, 1.4, e); b.frequency.setValueAtTime(300, w); b.frequency.exponentialRampToValueAtTime(5200, w + s); noise(w, s + 0.05, b); const g = gain(0.10, e); tone('sawtooth', hz(40), w, s + 0.05, g).frequency.exponentialRampToValueAtTime(hz(64), w + s); },
    tear(w, { id }) { const e = env(master, w, 0.60, 0.002, 1.5); e.connect(gain(0.8, wet)); noise(w, 1.8, filter('highpass', 900, 0.4, e), hash(id)); const o = tone('sine', 120, w, 1.4, env(master, w, 0.8, 0.002, 1.1)); o.frequency.exponentialRampToValueAtTime(32, w + 0.6); for (let i = 0; i < 5; i++) scratch(w + i * 0.035, 0.4, 1, 1200 + 900 * i, id + i); },
    crash(w, { id }) { const e = env(master, w, 0.38, 0.002, 1.3); e.connect(gain(0.9, wet)); noise(w, 1.6, filter('highpass', 2600, 0.4, e), hash(id)); const o = tone('sine', 110, w, 0.8, env(master, w, 0.8, 0.002, 0.6)); o.frequency.exponentialRampToValueAtTime(38, w + 0.2); },
    drag(w, { long }) { const s = long / SECOND, e = gain(0, master); e.gain.setValueAtTime(0, w); e.gain.linearRampToValueAtTime(0.028, w + s * 0.35); e.gain.linearRampToValueAtTime(0, w + s * 0.8); noise(w, s, filter('bandpass', 3400, 0.8, e)); for (let i = 0; i < 9; i++) noise(w + s * 0.75 * hash(i * 5.1), 0.02, filter('highpass', 3000, 1, env(master, w + s * 0.75 * hash(i * 5.1), 0.07 * hash(i), 0.001, 0.008)), hash(i)); },
  };
  return { master, play(e, when) { VOICES[e.kind]?.(Math.max(when, 0), e); } };
}

/** All of it from beat 0, `seconds` long, as one buffer. */
export async function renderSound(score, seconds, rate = 48000) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), desk = createDesk(ctx); for (const e of score.between(0, seconds * SECOND)) desk.play(e, e.beat / SECOND);
  return ctx.startRendering();
}

/** Plays it as it goes, a second or so ahead, and says which beat is being heard. */
export class Player {
  constructor() { this.ctx = null; this.desk = null; this.playing = false; this.volume = 0.8; }
  open() { if (!this.ctx) { this.ctx = new AudioContext({ latencyHint: 'playback' }); this.out = this.ctx.createGain(); this.out.gain.value = this.volume; this.out.connect(this.ctx.destination); } if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
  setVolume(v) { this.volume = v; this.out?.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
  play(score, beat = 0) { this.open(); this.stop(); this.hush = this.ctx.createGain(); this.hush.connect(this.out); this.desk = createDesk(this.ctx, this.hush); this.score = score; this.zero = this.ctx.currentTime + 0.12 - beat / SECOND; this.done = beat; this.playing = true; this.feed(); this.timer = setInterval(() => this.feed(), 100); }
  feed() { const to = (this.ctx.currentTime - this.zero + 1.5) * SECOND; if (to <= this.done) return; for (const e of this.score.between(this.done, to)) { const when = this.zero + e.beat / SECOND; if (when > this.ctx.currentTime - 0.05) this.desk.play(e, Math.max(when, this.ctx.currentTime)); } this.done = to; }
  /** The beat that is being heard: what was sent a moment ago, and not what is being sent now. */
  beat() { const late = this.ctx.outputLatency || this.ctx.baseLatency || 0; return Math.max(0, (this.ctx.currentTime - late - this.zero) * SECOND); }
  stop() { clearInterval(this.timer); if (this.hush) { const { hush } = this; hush.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); setTimeout(() => hush.disconnect(), 300); this.hush = null; } this.playing = false; }
}
