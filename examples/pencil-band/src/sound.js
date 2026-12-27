/**
 * The sound of the band, made from nothing: strings that are really plucked (a burst of noise going round a loop as long as the note) into amps and
 * a cabinet, a kit worked out blow by blow, and a voice, which is a buzz and a breath through the shape of a mouth. `perform` plays a stretch of an arrangement
 * (arrange.js) on any audio context, live or not; `Player` plays it live and is the clock the picture is drawn to.
 */
import { hash } from './montage.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12), TAU = 2 * Math.PI;
/** A string, `seconds` of it: `bright` how much of its top it keeps each time round, `pick` how far along it is struck, `ring` seconds to die. */
export function pluck(rate, freq, seconds, { bright = 0.6, pick = 0.13, ring = 3, soft = 0.5, seed = 1 } = {}) {
  const out = new Float32Array(Math.floor(rate * seconds)), period = rate / freq, delay = period - (1 - bright) / bright, whole = Math.floor(delay), part = delay - whole, keep = 10 ** (-3 / (freq * ring)), burst = Math.floor(period), comb = Math.max(1, Math.round(period * pick)), hit = new Float32Array(burst); let low = 0, mean = 0;
  for (let i = 0; i < burst; i++) { low += ((hash(seed * 7.3 + i * 0.917) * 2 - 1) - low) * soft; hit[i] = low; mean += low / burst; }
  for (let i = 0; i < burst; i++) out[i] = hit[i] - mean - (i >= comb ? hit[i - comb] - mean : 0) * 0.9;
  let state = 0;
  for (let i = whole + 1; i < out.length; i++) { const x = out[i - whole] * (1 - part) + out[i - whole - 1] * part; state += (x - state) * bright; out[i] += state * keep; }
  let most = 0; for (const x of out) most = Math.max(most, Math.abs(x)); const end = Math.floor(rate * 0.03);
  for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, (out.length - i) / end) / most;
  return out;
}
const noise = (i, k = 0) => hash(i * 1.371 + k * 17.7) * 2 - 1;
/** Bronze: a crowd of tones that have nothing to do with each other, the high ones soonest gone, and a hiss. */
const bronze = (rate, seconds, low, high, count, tau, hiss, seed) => [0, 1].map((side) => {
  const d = new Float32Array(Math.floor(rate * seconds)); let last = 0, most = 0;
  for (let k = 0; k < count; k++) { const f = low * (high / low) ** hash(k * 3.1 + seed), w = (TAU * f) / rate, die = Math.exp(-1 / (rate * tau * (0.35 + 0.9 * hash(k + seed)) * (low / f) ** 0.35)), c = 2 * Math.cos(w) * die, e = die * die, a = (0.4 + 0.6 * hash(k * 7 + side + seed)) / Math.sqrt(count); let y1 = Math.sin(TAU * hash(k + side * 0.3)) * a, y2 = 0; for (let i = 0; i < d.length; i++) { const y = c * y1 - e * y2; d[i] += y1 * Math.sin(w); y2 = y1; y1 = y; } }
  for (const x of d) most = Math.max(most, Math.abs(x));
  for (let i = 0; i < d.length; i++) { const x = noise(i, side + seed), t = i / rate; d[i] = d[i] / most + hiss * (x - last) * 0.5 * Math.exp(-t / (tau * 0.45)); last = x; d[i] *= Math.min(1, (d.length - i) / 900); } return d;
});
const drum = (rate, seconds, fn) => { const d = new Float32Array(Math.floor(rate * seconds)); fn(d, rate); for (let i = 0; i < 400; i++) d[d.length - 1 - i] *= i / 400; return d; };
const skin = (low, bend, tau, snap) => (d, rate) => { let turn = 0, n = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; turn += (TAU * low * (1 + bend * Math.exp(-t / 0.035))) / rate; n += (noise(i, low) - n) * 0.35; d[i] = Math.tanh(1.5 * (Math.sin(turn) + 0.32 * Math.sin(turn * 1.59) * Math.exp(-t / (tau * 0.4))) * Math.exp(-t / tau)) * 0.85 + n * snap * Math.exp(-t / 0.012); } };
const KIT = {
  kick: (r) => drum(r, 0.45, (d) => { let turn = 0; for (let i = 0; i < d.length; i++) { const t = i / r; turn += (TAU * (52 + 95 * Math.exp(-t / 0.018) + 190 * Math.exp(-t / 0.004))) / r; d[i] = Math.tanh(2.1 * Math.sin(turn) * Math.exp(-t / 0.11)) * 0.9 + noise(i, 8) * 0.24 * Math.exp(-t / 0.003); } }),
  snare: (r) => drum(r, 0.4, (d) => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / r, x = noise(i, 3); a += (x - a) * 0.45; b += (a - b) * 0.07; d[i] = Math.tanh(1.5 * (0.70 * (a - b) * (Math.exp(-t / 0.075) + 0.25 * Math.exp(-t / 0.16)) + 0.62 * Math.sin(TAU * (196 * t + 1.3 * (1 - Math.exp(-t / 0.010)))) * Math.exp(-t / 0.055) + 0.3 * Math.sin(TAU * 347 * t) * Math.exp(-t / 0.03))); } }),
  tom1: (r) => drum(r, 0.6, (d) => skin(168, 0.35, 0.16, 0.25)(d, r)), tom2: (r) => drum(r, 0.7, (d) => skin(122, 0.35, 0.20, 0.25)(d, r)), floor: (r) => drum(r, 0.9, (d) => skin(84, 0.4, 0.26, 0.25)(d, r)),
  hat: (r) => bronze(r, 0.12, 5600, 14000, 22, 0.030, 0.6, 1), open: (r) => bronze(r, 0.5, 5000, 13000, 26, 0.17, 0.6, 2), ride: (r) => bronze(r, 1.8, 2100, 10000, 40, 0.6, 0.35, 5), crash: (r) => bronze(r, 2.6, 900, 11000, 60, 0.85, 0.9, 9),
};
const STRING = { lead: { bright: 0.80, pick: 0.10, ring: 6, soft: 0.8 }, rhythm: { bright: 0.74, pick: 0.12, ring: 4.5, soft: 0.75 }, bass: { bright: 0.46, pick: 0.13, ring: 2.8, soft: 0.6 } };
/** What the mouth lets through for each vowel (a woman's): [Hz, how much, how narrow]. */
const MOUTH = { ah: [[850, 1, 6], [1250, 0.55, 8], [2850, 0.22, 11], [3900, 0.10, 12]], ee: [[340, 1, 4.5], [2700, 0.40, 13], [3300, 0.30, 13], [4200, 0.10, 12]], oo: [[390, 1, 4.5], [980, 0.32, 7], [2700, 0.06, 11], [3800, 0.03, 12]], eh: [[600, 1, 5], [2150, 0.42, 11], [2950, 0.24, 12], [4000, 0.10, 12]], oh: [[560, 1, 5], [900, 0.60, 7], [2750, 0.10, 11], [3800, 0.05, 12]], m: [[290, 1, 4], [1250, 0.08, 6], [2400, 0.05, 9], [3400, 0.02, 10]], s: [[290, 0.2, 4], [1800, 0.05, 6], [2400, 0.05, 9], [3400, 0.02, 10]] };
/** How each consonant begins: where the second of those starts from, and the breath before it: [Hz, how loud, seconds]. */
const BEGIN = { k: [1900, [1900, 0.5, 0.035]], g: [1900, [1500, 0.25, 0.02]], t: [1800, [4200, 0.5, 0.025]], d: [1800, [3200, 0.25, 0.018]], s: [1800, [6800, 0.55, 0.085]], sh: [2200, [3600, 0.55, 0.09]], ch: [2200, [3800, 0.55, 0.05]], z: [1800, [6000, 0.3, 0.05]], h: [null, [1500, 0.3, 0.06]], f: [1000, [2600, 0.25, 0.06]], b: [800, [700, 0.25, 0.012]], n: [1700, null, 1], m: [900, null, 1], r: [1300, null, 0.6], y: [2700, null, 0], w: [650, null, 0], j: [2200, [3200, 0.3, 0.04]] };

const made = new Map();
/** Everything that is worked out before it is played, for `arr`: a list of small jobs, so that they can be spread out. */
export function rehearse(ctx, arr) {
  const { sampleRate: rate } = ctx, jobs = [], want = (key, make) => { const name = `${key} ${rate}`; if (!made.has(name)) jobs.push(() => made.has(name) || made.set(name, [make()].flat().reduce((b, d, c, all) => { b ??= ctx.createBuffer(all.length, d.length, rate); b.getChannelData(c).set(d); return b; }, null))); };
  for (const [name, make] of Object.entries(KIT)) want(name, () => make(rate));
  for (const e of arr.events) for (const s of e.strings ?? []) want(`${e.who}${s.note}`, () => pluck(rate, hz(s.note), e.who === 'bass' ? 2.4 : 4, { ...STRING[e.who], bright: Math.min(0.96, STRING[e.who].bright + Math.max(0, s.note - 52) * 0.007), seed: s.note }));
  return jobs;
}

/** Amps, a kit's room, a hall, and one last hand on all of it. */
export function createDesk(ctx, only = null) {
  const { sampleRate: rate } = ctx, node = (type, set = {}) => { const n = ctx[`create${type}`](); for (const [k, v] of Object.entries(set)) if (n[k]?.setValueAtTime) n[k].value = v; else n[k] = v; return n; };
  const chain = (...nodes) => { nodes.reduce((a, b) => (a.connect(b), b)); return nodes.at(-1); }, gain = (v) => node('Gain', { gain: v }), eq = (type, frequency, Q = 0.7, g = 0) => node('BiquadFilter', { type, frequency, Q, gain: g }), pan = (v) => node('StereoPanner', { pan: v });
  const drive = (k, lean = 0.12) => node('WaveShaper', { curve: Float32Array.from({ length: 4097 }, (_, i) => { const x = i / 2048 - 1; return Math.tanh(k * (x + lean * x * x)) / Math.tanh(k); }), oversample: '4x' });
  const master = gain(0.58), press = node('DynamicsCompressor', { threshold: -15, ratio: 3, attack: 0.008, release: 0.16 }), out = node('WaveShaper', { curve: Float32Array.from({ length: 4097 }, (_, i) => { const x = i / 2048 - 1, a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); }) });
  chain(master, eq('highpass', 30), press, gain(0.95), out);
  const hall = node('Convolver'), tail = ctx.createBuffer(2, rate * 2.2, rate), hiss = ctx.createBuffer(1, rate * 2, rate), h = hiss.getChannelData(0);
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; low += (noise(i, 90 + c) - low) * (0.6 - 0.2 * Math.min(1, t)); d[i] = low * Math.exp(-t * 3) * Math.min(1, t / 0.015); } }
  for (let i = 0; i < h.length; i++) h[i] = noise(i, 5);
  hall.buffer = tail; chain(hall, eq('highpass', 260), gain(0.17), master);
  const bus = (who, level) => { const g = gain(only && only !== who ? 0 : level); g.connect(master); return g; }, send = (from, v) => chain(from, gain(v), hall);
  const cab = () => [eq('highpass', 85), eq('peaking', 400, 0.9, -3), eq('peaking', 2400, 0.9, 5), eq('lowpass', 4600, 0.8), eq('lowpass', 5600, 0.6)];
  /** A guitar's two ways into its amp. */
  const guitar = (who, where, level, hot) => {
    const to = bus(who, level), side = pan(where), clean = gain(0.9), dirty = gain(0.9); side.connect(to); send(to, 0.35);
    chain(clean, eq('highpass', 110), drive(1.3), eq('peaking', 3000, 0.8, 4), eq('lowpass', 7000), gain(0.62), side);
    chain(dirty, eq('highpass', 120), eq('peaking', 900, 0.7, 4), drive(hot), eq('highpass', 60), drive(2.2), ...cab(), gain(0.30), side);
    // (What a chorus pedal does to a clean one: itself again, a moment late and a little out.)
    const late = node('Delay', { delayTime: 0.014 }), lfo = node('Oscillator', { frequency: 0.7 }); chain(lfo, gain(0.0022), late.delayTime); lfo.start(0); chain(clean, gain(0.4), late, eq('highpass', 300), pan(-where), to);
    if (who === 'lead') { const echo = node('Delay', { delayTime: 0.31 }), again = gain(0.33); chain(side, gain(0.28), eq('lowpass', 2600), echo, pan(-where), to); chain(echo, again, echo); }
    return { clean, dirty };
  };
  const low = bus('bass', 0.80), bass = gain(0.9); chain(bass, eq('highpass', 38), eq('peaking', 95, 1, 3), eq('peaking', 800, 0.9, 4), drive(1.8), eq('lowpass', 3400), low);
  const drums = bus('drums', 0.92), kit = gain(0.85), squash = node('DynamicsCompressor', { threshold: -18, ratio: 4, attack: 0.010, release: 0.08 }); chain(kit, squash, gain(1.1), drums); send(drums, 0.22);
  const sung = bus('voice', 1.0), voice = gain(1); chain(voice, eq('highpass', 180), eq('peaking', 3000, 0.8, 3), node('DynamicsCompressor', { threshold: -24, ratio: 3, attack: 0.006, release: 0.12 }), gain(1.5), sung); send(sung, 0.55);
  const slap = node('Delay', { delayTime: 0.13 }); chain(voice, gain(0.20), slap, eq('lowpass', 3000), sung);
  return { ctx, out, hiss, node, chain, gain, eq, pan, lead: guitar('lead', 0.38, 0.62, 7), rhythm: guitar('rhythm', -0.42, 0.62, 10), bass, kit, voice };
}

/** Plays everything of `arr` from beat `a` up to `b`, each thing once; `when(beat)` is the time of a beat on the context's clock. */
export function perform(desk, arr, a, b, when) {
  const { ctx, node, chain, gain, eq, pan, hiss } = desk, S = arr.second, now = ctx.currentTime, get = (key) => made.get(`${key} ${ctx.sampleRate}`);
  const play = (buffer, at, to, level, { long = 0, rate = 1, place = null, shake = 0, off = 0.03 } = {}) => {
    const s = node('BufferSource', { buffer }), g = gain(level); s.playbackRate.value = rate; s.connect(g); if (place === null) g.connect(to); else chain(g, pan(place), to);
    if (long) { g.gain.setValueAtTime(level, at + long); g.gain.setTargetAtTime(0, at + long, off); }
    if (shake) { const l = node('Oscillator', { frequency: 5.4 }), d = gain(0); d.gain.setValueAtTime(0, at + 0.18); d.gain.linearRampToValueAtTime(0.008, at + 0.5); chain(l, d, s.playbackRate); l.start(at); l.stop(at + long + 0.2); }
    s.start(at); s.stop(long ? at + long + off * 6 : at + buffer.duration / rate);
  };
  const guitar = (t, e) => {
    const to = desk[e.who][e.driven ? 'dirty' : 'clean'], share = e.strings.length > 1 ? 0.62 : 1, level = (e.driven ? 0.62 : 0.55) * share * (0.12 + 0.88 * e.k), long = Math.max(0.07, e.long * S);
    // (The side of a hand on the strings: short, and dull.)
    const into = e.mute ? eq('lowpass', e.driven ? 1500 : 1800, 0.9) : null; into?.connect(to);
    e.strings.forEach((s, i) => play(get(`${e.who}${s.note}`), t + i * 0.009, into ?? to, level, { long: e.mute ? Math.min(long, 0.085) : long, shake: e.shake, off: e.mute ? 0.022 : 0.035 }));
  };
  const DRUM = { kick: [0.95, 0], snare: [0.80, 0.04], tom1: [0.72, 0.12], tom2: [0.76, -0.16], floor: [0.85, -0.34], hihat: [0.20, 0.32], ride: [0.17, -0.42], crash: [0.34, 0.28] };
  const drums = (t, e) => { const [level, place] = DRUM[e.kind], name = e.kind === 'hihat' ? (e.open ? 'open' : 'hat') : e.kind; play(get(name), t, desk.kit, level * e.k ** 1.3, { place, rate: 1 + 0.025 * (hash(e.beat) - 0.5), ...(e.open && { long: 0.5 * S, off: 0.02 }) }); };
  function sing(t, e) {
    const f = hz(e.note), long = Math.max(0.10, e.long * S), vowel = MOUTH[e.sound], onset = /^[^aeiou]*/.exec(e.word)[0], [from, breath, hum] = BEGIN[onset] ?? BEGIN[onset[0]] ?? [null, null, 0], big = e.k > 0.95;
    const body = gain(0), level = 0.34 * e.k, start = breath ? t + 0.004 : t - 0.02; body.gain.setValueAtTime(0.0001, start); body.gain.linearRampToValueAtTime(level * (hum ? 0.35 : 0.8), start + 0.022); body.gain.linearRampToValueAtTime(level, start + (hum ? 0.09 : 0.06)); body.gain.setValueAtTime(level, t + long * 0.7); body.gain.linearRampToValueAtTime(level * 0.8, t + long - 0.03); body.gain.linearRampToValueAtTime(0.0001, t + long + 0.05);
    const throat = eq('lowpass', 2400, 0.5), air = gain(0.05); for (const [hzTo, much, q] of vowel) {
      // (High up, a singer opens the jaw until the first of them is no lower than the note.)
      const i = vowel.findIndex(([x]) => x === hzTo), aim = i === 0 ? Math.max(hzTo, f * 1.02) : hzTo, m = eq('bandpass', aim, q), g = gain(much * [1.6, 1.9, 2.6, 2.6][i]);
      if (i === 1 && from) { m.frequency.setValueAtTime(from, start); m.frequency.exponentialRampToValueAtTime(aim, start + 0.075); } if (i === 0 && onset) { m.frequency.setValueAtTime(Math.max(260, aim * 0.55), start); m.frequency.exponentialRampToValueAtTime(aim, start + 0.05); }
      throat.connect(m); air.connect(m); m.connect(g).connect(body);
    }
    const lfo = node('Oscillator', { frequency: 5.6 + 0.3 * hash(e.beat) }), deep = gain(0); deep.gain.setValueAtTime(0, t + Math.min(0.22, long * 0.5)); deep.gain.linearRampToValueAtTime(long > 0.45 ? 26 : 5, t + Math.min(0.75, long)); lfo.connect(deep); lfo.start(start); lfo.stop(t + long + 0.06);
    for (const [cents, k] of big ? [[0, 0.8], [9, 0.4], [-10, 0.4]] : [[0, 1], [5, 0.25]]) { const o = node('Oscillator', { type: 'sawtooth', detune: cents }), w = gain(k * 0.8); o.frequency.setValueAtTime(e.from ? hz(e.from) : f * 0.965, start); o.frequency.exponentialRampToValueAtTime(f, start + (e.from ? 0.055 : 0.07)); deep.connect(o.detune); chain(o, w, throat); o.start(start); o.stop(t + long + 0.06); }
    const n = node('BufferSource', { buffer: hiss, loop: true }); n.connect(air); n.start(start, hash(e.beat)); n.stop(t + long + 0.06); body.connect(desk.voice);
    if (breath) { const [bf, bk, bl] = breath, s = node('BufferSource', { buffer: hiss, loop: true }), v = gain(0), at = Math.max(now, t - bl); v.gain.setValueAtTime(0.0001, at); v.gain.linearRampToValueAtTime(bk * 0.20 * e.k, at + bl * 0.4); v.gain.linearRampToValueAtTime(0.0001, at + bl + 0.02); chain(s, eq('bandpass', bf, 1.6), v, desk.voice); s.start(at, hash(e.beat + 2)); s.stop(at + bl + 0.03); }
  }
  const HOW = { lead: guitar, rhythm: guitar, bass: (t, e) => play(get(`bass${e.strings[0].note}`), t, desk.bass, 0.85 * e.k, { long: Math.max(0.08, e.long * S), off: 0.03 }), drums, voice: sing };
  for (const e of arr.between(a, b)) HOW[e.who](Math.max(now + 0.02, when(e.beat)), e);
}

/** So many seconds of it, not live. `only` one of them by himself. */
export async function renderSound(arr, seconds, rate = 48000, only = null) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), desk = createDesk(ctx, only); rehearse(ctx, arr).forEach((job) => job()); desk.out.connect(ctx.destination);
  perform(desk, arr, 0, seconds / arr.second - 1e-6, (b) => 0.05 + b * arr.second); return ctx.startRendering();
}

/** The live sound, and the clock: `beat()` is what is coming out of the speakers now, not what is being worked on. */
export class Player {
  constructor() { this.ctx = null; this.volume = 0.8; this.playing = false; this.arr = null; }
  open() {
    if (!this.ctx) { const ctx = this.ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(); this.loud = ctx.createGain(); this.loud.connect(ctx.destination); this.setVolume(this.volume); setInterval(() => this.schedule(), 40); }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  setVolume(v) { this.volume = v; this.loud?.gain.setTargetAtTime(v * v * 1.3, this.ctx.currentTime, 0.02); }
  play(arr, from = 0) {
    this.open(); this.stop(); this.arr = arr; rehearse(this.ctx, arr).forEach((job) => job()); this.desk = createDesk(this.ctx); this.gate = this.ctx.createGain(); this.desk.out.connect(this.gate).connect(this.loud);
    this.zero = this.ctx.currentTime + 0.18 - from * arr.second; this.done = from; this.even = null; this.playing = true; this.schedule();
  }
  stop() { if (!this.playing) return; this.playing = false; const { gate } = this; gate.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); setTimeout(() => gate.disconnect(), 400); }
  schedule() {
    if (!this.playing) return; const { second } = this.arr, now = (this.ctx.currentTime - this.zero) / second, until = now + (document.hidden ? 1.6 : 0.28) / second;
    // (What a sleeping page was too late for is let go, not played in a heap.)
    if (now - this.done > 0.5) this.done = now;
    if (until <= this.done) return; perform(this.desk, this.arr, this.done, until, (b) => this.zero + b * second); this.done = until;
  }
  beat() {
    // The audio clock goes in steps; the wall clock is even, and is kept to it.
    const { ctx } = this, wall = performance.now() / 1000, off = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - wall;
    if (this.even === null || Math.abs(off - this.even) > 0.06) this.even = off; else this.even += (off - this.even) * 0.05;
    return Math.max(0, (wall + this.even - this.zero) / this.arr.second);
  }
}
