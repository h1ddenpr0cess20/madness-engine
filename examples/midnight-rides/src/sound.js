/** The sound, made from nothing, off the same list of events as the picture. `perform` plays a stretch of a score on any audio context, live or offline. */
import { hash } from './montage.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12), TAU = 2 * Math.PI;

/** A master, a room, and the loops the engines are made of. */
export function createDesk(ctx, make) {
  const { sampleRate: rate } = ctx, master = ctx.createGain(), press = ctx.createDynamicsCompressor(), room = ctx.createConvolver(), wet = ctx.createGain(), night = make.sound === 'night', long = night ? 3.2 : 1.5;
  press.threshold.value = -14; press.ratio.value = 3; press.attack.value = 0.006; press.release.value = 0.18; master.connect(press);
  // The last of the peaks are rounded off, so that nothing ever clips.
  const trim = ctx.createGain(), soft = ctx.createWaveShaper(); trim.gain.value = 0.8; soft.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1, a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); }); press.connect(trim).connect(soft);
  const tail = ctx.createBuffer(2, rate * long, rate), hiss = ctx.createBuffer(1, rate * 2, rate), h = hiss.getChannelData(0);
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { low += ((hash(i * 0.731 + c * 91) * 2 - 1) - low) * 0.45; d[i] = low * Math.exp((-i / rate) * (night ? 2.1 : 4.6)); } }
  for (let i = 0; i < h.length; i++) h[i] = hash(i * 1.37 + 5) * 2 - 1;
  room.buffer = tail; wet.gain.value = night ? 0.30 : 0.16; room.connect(wet).connect(master);
  // Two cylinders on one crank fire close together and then wait: that is the gallop. Six in a row do not.
  const engine = ctx.createBuffer(1, rate * 2, rate), e = engine.getChannelData(0), fires = [];
  if (night) for (let k = 0; k < 20; k++) fires.push([k * 0.1, 1], [k * 0.1 + 0.04375, 0.72]); else for (let k = 0; k < 126; k++) fires.push([k / 63, 0.55 + 0.45 * (k % 6 === 0)]);
  fires.forEach(([at, k], n) => { const from = Math.floor(at * rate), f = night ? 62 + 5 * hash(n) : 74 + 4 * hash(n % 6), tau = night ? 0.022 : 0.012; for (let i = 0; i < rate * 0.16; i++) { const t = i / rate; e[(from + i) % e.length] += k * (0.75 * Math.sin(TAU * f * t) + 0.35 * h[(from * 3 + i) % h.length] * Math.exp(-t / 0.006)) * Math.exp(-t / tau) * Math.min(1, t / 0.0015); } });
  return { ctx, master, out: soft, room, hiss, engine };
}

/** Plays everything of `make` from beat `a` up to `b`, each thing once. `when(beat)` is the time of a beat on the context's own clock. */
export function perform({ ctx, master, room, hiss, engine }, make, a, b, when) {
  const { score } = make, S = score.second;
  const out = (level, pan = 0, send = 0) => { const g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = level; p.pan.value = pan; g.connect(p).connect(master); if (send) { const s = ctx.createGain(); s.gain.value = send; p.connect(s).connect(room); } return g; };
  const shape = (at, long, level, attack, hold = 0) => { const v = ctx.createGain(); v.gain.setValueAtTime(0.0001, at); v.gain.linearRampToValueAtTime(level, at + attack); if (hold) v.gain.setValueAtTime(level, at + attack + hold); v.gain.exponentialRampToValueAtTime(0.0003, at + long); return v; };
  const filter = (type, freq, q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
  function tone(at, freq, long, level, { type = 'sine', attack = 0.004, hold = 0, fall = 0, over = 0.08, cut = 0, open = 0, q = 0.7, pan = 0, send = 0, detune = 0, wobble = 0, rate = 5.4, from = 0 } = {}) {
    const o = ctx.createOscillator(), v = shape(at, long, level, attack, hold); o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(from || freq, at); if (from) o.frequency.exponentialRampToValueAtTime(freq, at + 0.07); if (fall) o.frequency.exponentialRampToValueAtTime(fall, at + over);
    if (wobble) { const l = ctx.createOscillator(), d = ctx.createGain(); l.frequency.value = rate; d.gain.setValueAtTime(0, at); d.gain.linearRampToValueAtTime(freq * wobble, at + Math.min(0.4, long * 0.6)); l.connect(d).connect(o.frequency); l.start(at); l.stop(at + long); }
    let end = o; if (cut) { const f = filter('lowpass', cut, q); f.frequency.setValueAtTime(cut + open, at); f.frequency.exponentialRampToValueAtTime(cut, at + long * 0.5); o.connect(f); end = f; }
    end.connect(v).connect(out(1, pan, send)); o.start(at); o.stop(at + long + 0.03);
  }
  function noise(at, long, level, { type = 'bandpass', freq = 2000, q = 0.8, attack = 0.001, pan = 0, send = 0, to = 0 } = {}) {
    const s = ctx.createBufferSource(), f = filter(type, freq, q), v = shape(at, long, level, attack); s.buffer = hiss; s.loop = true; if (to) f.frequency.exponentialRampToValueAtTime(to, at + long); s.connect(f).connect(v).connect(out(1, pan, send)); s.start(at, hash(at) * 1.5); s.stop(at + long + 0.03);
  }
  /** A string, struck: bright, and duller as it rings. `trem` shakes how loud it is. */
  function string(at, n, long, level, { pan = 0, send = 0.3, cut = 700, open = 2600, trem = 0, from = 0, type = 'sawtooth' } = {}) {
    const v = shape(at, long, level, 0.004), f = filter('lowpass', cut, 1.4), g = out(1, pan, send); f.frequency.setValueAtTime(cut + open, at); f.frequency.exponentialRampToValueAtTime(cut, at + Math.min(0.5, long * 0.5));
    for (const [d, k] of [[-4, 0.6], [3, 0.6]]) { const o = ctx.createOscillator(), w = ctx.createGain(); w.gain.value = k; o.type = type; o.detune.value = d; o.frequency.setValueAtTime(hz(n) * (from ? 2 ** (from / 12) : 1), at); if (from) o.frequency.exponentialRampToValueAtTime(hz(n), at + 0.09); o.connect(w).connect(f); o.start(at); o.stop(at + long + 0.03); }
    if (trem) { const t = ctx.createGain(), l = ctx.createOscillator(), d = ctx.createGain(); t.gain.value = 0.62; d.gain.value = 0.38; l.frequency.value = trem; l.connect(d).connect(t.gain); l.start(at); l.stop(at + long); f.connect(v).connect(t).connect(g); } else f.connect(v).connect(g);
  }
  /** One "ho", from the belly: a buzz through the shape of a mouth. */
  function ho(at, k) {
    const long = 0.40, v = shape(at, long, 0.95 * k, 0.05, 0.12), g = out(1, 0, 0.5);
    for (const d of [-7, 0, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = d; o.frequency.setValueAtTime(118, at); o.frequency.exponentialRampToValueAtTime(84, at + long); for (const [f, q, m] of [[430, 6, 0.9], [760, 7, 0.6], [2450, 9, 0.10]]) { const b = filter('bandpass', f, q), w = ctx.createGain(); w.gain.value = m; o.connect(b).connect(w).connect(v); } o.start(at); o.stop(at + long + 0.03); }
    v.connect(g); noise(at - 0.02 > ctx.currentTime ? at - 0.02 : at, 0.12, 0.10 * k, { freq: 900, q: 0.6, attack: 0.03, send: 0.3 }); tone(at, 60, 0.3, 0.5 * k, { fall: 44 });
  }

  const night = {
    kick: (t, { k }) => { tone(t, 108, 0.34, 0.75 * k, { fall: 42, over: 0.09 }); noise(t, 0.02, 0.12 * k, { freq: 1800 }); },
    snare: (t, { k }) => { noise(t, 0.05, 0.30 * k, { freq: 1700, q: 1.6, send: 0.9 }); tone(t, 420, 0.05, 0.22 * k, { type: 'triangle', send: 0.9 }); noise(t, 0.30, 0.055 * k, { type: 'highpass', freq: 3800, attack: 0.05, pan: 0.2 }); },
    brush: (t, { k }) => noise(t, 0.34, 0.07 * k, { type: 'highpass', freq: 3200, attack: 0.09, pan: 0.2, send: 0.4 }),
    ride: (t, { k }) => { noise(t, 0.22, 0.05 * k, { type: 'highpass', freq: 7200, pan: -0.35, send: 0.2 }); tone(t, 5230, 0.16, 0.009 * k, { type: 'triangle', pan: -0.35 }); },
    bass: (t, { k, n, long }) => { tone(t, hz(n), long * S * 1.15, 0.52 * k, { type: 'triangle', cut: 260, open: 900, attack: 0.008 }); tone(t, hz(n), long * S, 0.20 * k, {}); noise(t, 0.03, 0.06 * k, { freq: 900 }); },
    chord: (t, { k, n }) => n.forEach((p, i) => string(t + i * 0.022, p, 3.6 * S, 0.055 * k, { pan: 0.35, send: 0.9, cut: 520, open: 1900, trem: 6.1 })),
    stab: (t, { k, n }) => n.slice(1).forEach((p) => string(t, p + 12, 0.16, 0.06 * k, { pan: 0.3, send: 0.9, cut: 900, open: 3200 })),
    // A horn with something in its bell.
    lead: (t, { k, n, long }) => { for (const [d, m] of [[-3, 0.6], [4, 0.5]]) tone(t, hz(n), long * S * 1.05, 0.085 * k * m, { type: 'sawtooth', from: hz(n - 1), attack: 0.05, hold: long * S * 0.45, cut: 1250, open: 900, q: 3.2, pan: -0.18, send: 1.1, detune: d, wobble: 0.007 }); },
    big: (t, { k }) => { noise(t, 2.2, 0.20 * k, { type: 'highpass', freq: 3600, send: 0.9 }); tone(t, 74, 1.0, 0.62 * k, { fall: 33, over: 0.3 }); },
    rev: (t, { k }) => { for (const d of [0, 9]) tone(t, 58, 1.25, 0.16 * k, { type: 'sawtooth', attack: 0.10, fall: 118, over: 0.55, cut: 420, open: 900, detune: d, send: 0.3 }); noise(t, 1.0, 0.09 * k, { freq: 240, to: 620, attack: 0.15 }); },
    lamp: (t) => { night.click(t, {}); tone(t, 3100, 1.6, 0.012, { attack: 0.2, send: 0.6 }); },
    click: (t) => { noise(t, 0.02, 0.45, { freq: 2600, q: 2, send: 0.9 }); noise(t + 0.035, 0.015, 0.25, { freq: 3800, q: 2, send: 0.9 }); },
  };
  const winter = {
    kick: (t, { k }) => { tone(t, 132, 0.22, 0.72 * k, { fall: 50, over: 0.07 }); noise(t, 0.015, 0.14 * k, { freq: 2600 }); },
    snare: (t, { k }) => { noise(t, 0.13, 0.26 * k, { type: 'highpass', freq: 1500, send: 0.35 }); tone(t, 210, 0.09, 0.26 * k, { type: 'triangle', fall: 150 }); },
    brush: (t, { k }) => noise(t, 0.07, 0.085 * k, { type: 'highpass', freq: 4200, attack: 0.006, pan: 0.2 }),
    bells: (t, { k }) => { for (const [f, m] of [[5130, 1], [6240, 0.8], [7410, 0.7], [8930, 0.5]]) tone(t + hash(f) * 0.012, f, 0.13, 0.020 * k * m, { type: 'triangle', pan: -0.4, send: 0.25 }); noise(t, 0.06, 0.05 * k, { type: 'highpass', freq: 8000, pan: -0.4 }); },
    bass: (t, { k, n }) => { string(t, n, 1.5 * S, 0.34 * k, { send: 0.03, cut: 240, open: 700, type: 'triangle' }); tone(t, hz(n), 1.4 * S, 0.24 * k); },
    strum: (t, { k, n }) => n.forEach((p, i) => string(t + i * 0.008, p + 12, 0.17, 0.045 * k, { pan: 0.4, send: 0.2, cut: 1500, open: 3000 })),
    // The low strings of a guitar, bent up to the note and slapped back off a wall.
    twang: (t, { k, n }) => { string(t, n, 0.75 * S * 1.5, 0.17 * k, { pan: -0.15, send: 0.35, cut: 900, open: 3600, from: hash(t) < 0.3 ? -1 : 0 }); string(t + 0.105, n, 0.5 * S, 0.05 * k, { pan: 0.3, send: 0.2, cut: 700, open: 1800 }); },
    chime: (t, { k, n }) => { tone(t, hz(n), 1.6, 0.070 * k, { send: 0.9, pan: -0.2 }); tone(t, hz(n) * 2.76, 0.6, 0.018 * k, { send: 0.9, pan: 0.2 }); tone(t, hz(n) * 5.4, 0.2, 0.010 * k, { send: 0.9 }); },
    pad: (t, { k, n }) => n.forEach((p, i) => { for (const d of [-6, 6]) tone(t, hz(p), 4.4 * S, 0.034 * k, { type: 'sawtooth', attack: 0.5, hold: 1.6 * S, cut: 620, open: 260, detune: d, pan: (i - 1) * 0.4, send: 0.8 }); }),
    big: (t, { k }) => { noise(t, 1.4, 0.16 * k, { type: 'highpass', freq: 4200, send: 0.5 }); tone(t, 82, 0.6, 0.5 * k, { fall: 38, over: 0.2 }); },
    horn: (t, { k }) => { for (const n of [50, 55, 59, 64]) for (const d of [-5, 5]) tone(t, hz(n), 1.15, 0.085 * k, { type: 'sawtooth', from: hz(n) * 0.965, attack: 0.05, hold: 0.62, cut: 1500, open: 700, detune: d, send: 0.8 }); },
    ho: (t, { k }) => ho(t, k),
  };
  const band = make.sound === 'night' ? night : winter, now = ctx.currentTime;
  for (const e of score.between(a, b)) band[e.kind]?.(Math.max(now, when(e.beat)), e);
  // The engine, under all of it, a beat at a time.
  for (let q = Math.ceil(a - 1e-9); q < b; q++) {
    const level = make.engine(q); if (!(level.k > 0)) continue; const t = Math.max(now, when(q)), s = ctx.createBufferSource(), v = ctx.createGain(), f = filter('lowpass', level.cut ?? 420); s.buffer = engine; s.loop = true; s.playbackRate.value = level.rate; v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(level.k, t + 0.05); v.gain.setValueAtTime(level.k, t + S); v.gain.linearRampToValueAtTime(0.0001, t + S + 0.05); s.connect(f).connect(v).connect(master); s.start(t, (q * S * level.rate) % 2); s.stop(t + S + 0.06);
  }
}

export async function renderSound(make, seconds, rate = 48000) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), desk = createDesk(ctx, make); desk.out.connect(ctx.destination);
  perform(desk, make, 0, seconds / make.score.second - 1e-6, (b) => b * make.score.second);
  return ctx.startRendering();
}

/** The live sound, and the clock the picture is drawn to: `beat()` is what is coming out of the speakers now, not what is being worked on. */
export class Player {
  constructor(make) { this.make = make; this.ctx = null; this.volume = 0.8; this.playing = false; }
  open() {
    if (!this.ctx) {
      const ctx = this.ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(); this.loud = ctx.createGain(); this.loud.connect(ctx.destination); this.setVolume(this.volume);
      setInterval(() => this.schedule(), 40);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  setVolume(v) { this.volume = v; this.loud?.gain.setTargetAtTime(v * v * 1.3, this.ctx.currentTime, 0.02); }
  play(from = 0) {
    this.open(); this.stop(); this.desk = createDesk(this.ctx, this.make); this.gate = this.ctx.createGain(); this.desk.out.connect(this.gate).connect(this.loud);
    this.zero = this.ctx.currentTime + 0.15 - from * this.make.score.second; this.done = from; this.even = null; this.playing = true; this.schedule();
  }
  stop() { if (!this.playing) return; this.playing = false; const { gate } = this; gate.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); setTimeout(() => gate.disconnect(), 400); }
  schedule() {
    if (!this.playing) return; const { second } = this.make.score, now = (this.ctx.currentTime - this.zero) / second, until = now + (document.hidden ? 1.6 : 0.25) / second;
    // (What a sleeping page was too late for is let go, not played in a heap.)
    if (now - this.done > 0.5) this.done = now;
    if (until <= this.done) return; perform(this.desk, this.make, this.done, until, (b) => this.zero + b * second); this.done = until;
  }
  beat() {
    // The audio clock goes in steps; the wall clock is even, and is kept to it.
    const { ctx } = this, wall = performance.now() / 1000, off = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - wall;
    if (this.even === null || Math.abs(off - this.even) > 0.06) this.even = off; else this.even += (off - this.even) * 0.05;
    return Math.max(0, (wall + this.even - this.zero) / this.make.score.second);
  }
}
