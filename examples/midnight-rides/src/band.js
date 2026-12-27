/**
 * Night rider's band, made from nothing: strings that are really plucked (a burst of noise going round a loop as long as the note), through an amp with a
 * shake and a spring in it; an upright bass, vibes, a few violins, a fuzz box, and a kit. `createBand(desk)` gives what plays each kind of event: (time, event).
 */
import { hash } from './montage.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12), TAU = 2 * Math.PI;

/** A plucked string, `seconds` of it: `bright` how much of its top it keeps on each trip, `pick` how far along it is struck, `ring` seconds to die. */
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

/** What has been worked out, by its name and rate: it is the same every time the band sets up. */
const made = new Map();

export function createBand({ ctx, master: out, room }) {
  const { sampleRate: rate } = ctx, master = ctx.createGain(); master.gain.value = 0.62; master.connect(out);
  const node = (type, set = {}) => { const n = ctx[`create${type}`](); for (const [k, v] of Object.entries(set)) if (n[k]?.setValueAtTime) n[k].value = v; else n[k] = v; return n; };
  const chain = (...nodes) => { nodes.reduce((a, b) => (a.connect(b), b)); return nodes[0]; };
  const gain = (v) => node('Gain', { gain: v }), eq = (type, frequency, Q = 0.7, g = 0) => node('BiquadFilter', { type, frequency, Q, gain: g }), pan = (v) => node('StereoPanner', { pan: v });
  const drive = (k) => node('WaveShaper', { curve: Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1; return Math.tanh(k * x + 0.12 * k * x * x) / Math.tanh(k); }), oversample: '2x' });
  const buffer = (name, make) => { const key = `${name} ${rate}`; if (!made.has(key)) { const all = [make()].flat(), b = ctx.createBuffer(all.length, all[0].length, rate); all.forEach((d, c) => b.getChannelData(c).set(d)); made.set(key, b); } return made.get(key); };
  const send = (from, level) => from.connect(gain(level)).connect(room);

  // A spring: every pass of it comes back smeared, its low notes first.
  const spring = node('Convolver', { buffer: buffer('spring', () => [0, 1].map((side) => { const d = new Float32Array(rate * 2.4); for (let k = 1; k < 42; k++) { const from = Math.floor(rate * (0.031 + 0.0023 * side) * k * (1 + 0.02 * hash(k))), long = 0.018 + 0.0016 * k; for (let i = 0; i < long * rate; i++) { const t = i / rate, u = t / long; if (from + i < d.length) d[from + i] += (k % 2 ? 1 : -1) * 0.87 ** k * Math.sin(TAU * (180 * t + (3200 / (2 * long)) * t * t)) * Math.sin(Math.PI * u) * (0.7 + 0.6 * hash(k * 3 + side)); } } return d; })) });

  // ——— The guitar: its amp, the shake of it (three to a beat, near enough), the spring, and an echo off the far end of the street.
  const guitar = gain(1), shake = gain(0.72), lfo = node('Oscillator', { frequency: 5.6 }), much = gain(0.28), amp = gain(0.62);
  lfo.connect(much).connect(shake.gain); lfo.start(0);
  chain(guitar, drive(1.7), eq('highpass', 95), eq('peaking', 420, 0.9, -3), eq('peaking', 2300, 0.8, 5), eq('lowpass', 5200, 0.8), shake, amp, pan(-0.12), master);
  chain(amp, gain(0.55), spring, eq('highpass', 200), pan(0.25), master); send(amp, 0.45);
  const echo = node('Delay', { delayTime: 0.489 }), again = gain(0.34); chain(amp, gain(0.34), eq('lowpass', 2100), echo, pan(0.45), master); chain(echo, again, eq('highpass', 260), echo);
  // The bass: all wood, and a finger's click.
  const upright = gain(0.95); chain(upright, eq('highpass', 42), eq('peaking', 105, 1, 4), eq('peaking', 750, 1, 3), eq('lowpass', 2300), master); send(upright, 0.05);
  // The fuzz box, into a closed cabinet.
  const fuzz = gain(1.5), box = gain(0.26); chain(fuzz, eq('highpass', 70), drive(9), eq('peaking', 850, 0.8, 4), eq('lowpass', 3000), eq('lowpass', 3400), box, master); send(box, 0.28);
  // The vibes, with their fans going, and the violins.
  const vibes = gain(0.7), fan = gain(0.8), fans = node('Oscillator', { frequency: 4.6 }); chain(fans, gain(0.2), fan.gain); fans.start(0); chain(vibes, fan, pan(0.38), master); send(vibes, 0.75);
  const violins = gain(1); chain(violins, eq('highpass', 220), eq('peaking', 1300, 0.7, 2), master); send(violins, 0.9);
  // The kit, pressed together.
  const kit = gain(0.95), squash = node('DynamicsCompressor', { threshold: -20, ratio: 4, attack: 0.012, release: 0.09 }); chain(kit, squash, gain(1.15), master);

  const play = (b, at, to, level, { speed = 1, from = 0, bend = 0, shiver = 0, long = 0, place = null } = {}) => {
    const s = node('BufferSource', { buffer: b }), g = gain(level), end = long ? at + long + 0.09 : at + b.duration / speed; s.playbackRate.setValueAtTime(speed * 2 ** (from / 12), at); if (from) s.playbackRate.exponentialRampToValueAtTime(speed, at + bend);
    if (shiver) { const l = node('Oscillator', { frequency: 5.1 }), d = gain(0); d.gain.setValueAtTime(0, at + 0.2); d.gain.linearRampToValueAtTime(shiver * speed, at + 0.7); l.connect(d).connect(s.playbackRate); l.start(at); l.stop(end); }
    if (long) { g.gain.setValueAtTime(level, at + long); g.gain.setTargetAtTime(0, at + long, 0.025); }
    s.connect(g); if (place === null) g.connect(to); else g.connect(pan(place)).connect(to); s.start(at); s.stop(end);
  };
  const string = (kind, n, seconds, how) => buffer(`${kind}${n}`, () => pluck(rate, hz(n), seconds, { seed: n, ...how }));
  // (A short string is lit up to keep its top as long as a long one does.)
  const neck = (n) => string('g', n, 3.4, { bright: Math.min(0.95, 0.72 + Math.max(0, n - 50) * 0.011), pick: 0.11, ring: 5, soft: 0.75 });
  const tone = (at, freq, long, level, to, { type = 'sine', fall = 0, over = 0.08, attack = 0.002 } = {}) => { const o = node('Oscillator', { type }), g = gain(0); o.frequency.setValueAtTime(freq, at); if (fall) o.frequency.exponentialRampToValueAtTime(fall, at + over); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + attack); g.gain.exponentialRampToValueAtTime(0.0002, at + long); o.connect(g).connect(to); o.start(at); o.stop(at + long + 0.02); };

  // ——— What is struck: each worked out once.
  const noise = (i, k = 0) => hash(i * 1.371 + k * 17.7) * 2 - 1;
  /** Bronze: a crowd of tones that have nothing to do with each other, the high ones soonest gone, and a hiss. */
  const bronze = (seconds, low, high, count, tau, hiss, seed) => [0, 1].map((side) => {
    const d = new Float32Array(Math.floor(rate * seconds)); let last = 0;
    for (let k = 0; k < count; k++) { const f = low * (high / low) ** hash(k * 3.1 + seed), w = (TAU * f) / rate, die = Math.exp(-1 / (rate * tau * (0.35 + 0.9 * hash(k + seed)) * (low / f) ** 0.35)), c = 2 * Math.cos(w) * die, e = die * die, a = (0.4 + 0.6 * hash(k * 7 + side + seed)) / Math.sqrt(count); let y1 = Math.sin(TAU * hash(k + side * 0.3)) * a, y2 = 0; for (let i = 0; i < d.length; i++) { const y = c * y1 - e * y2; d[i] += y1 * Math.sin(w); y2 = y1; y1 = y; } }
    let most = 0; for (const x of d) most = Math.max(most, Math.abs(x));
    for (let i = 0; i < d.length; i++) { const x = noise(i, side + seed), t = i / rate; d[i] = d[i] / most + hiss * (x - last) * 0.5 * Math.exp(-t / (tau * 0.45)); last = x; d[i] *= Math.min(1, (d.length - i) / 900); } return d;
  });
  const snare = () => { const d = new Float32Array(rate * 0.42); let low = 0, body = 0; for (let i = 0; i < d.length; i++) { const t = i / rate, x = noise(i, 3); low += (x - low) * 0.32; body += (low - body) * 0.05; d[i] = 0.62 * (low - body) * (Math.exp(-t / 0.055) + 0.35 * Math.exp(-t / 0.13)) + 0.55 * Math.sin(TAU * (186 * t + 1.1 * (1 - Math.exp(-t / 0.012)))) * Math.exp(-t / 0.05) + 0.28 * Math.sin(TAU * 331 * t) * Math.exp(-t / 0.032); } return d; };
  const kick = () => { const d = new Float32Array(rate * 0.5); let turn = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; turn += (TAU * (46 + 92 * Math.exp(-t / 0.021) + 160 * Math.exp(-t / 0.004))) / rate; d[i] = Math.tanh(1.7 * Math.sin(turn) * Math.exp(-t / 0.13)) * 0.9 + noise(i, 8) * 0.16 * Math.exp(-t / 0.0025); } return d; };
  // Two fingers, and the same again off the wall.
  const snap = () => { const d = new Float32Array(rate * 0.22); let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / rate, x = noise(i, 11) * (Math.exp(-t / 0.004) + 0.55 * Math.exp(-Math.abs(t - 0.011) / 0.003) + 0.2 * Math.exp(-t / 0.04)); a += 0.42 * (x - a - 0.35 * b); b += 0.42 * a; d[i] = a + 0.5 * Math.sin(TAU * 1450 * t) * Math.exp(-t / 0.006); } return d; };
  const sweep = () => { const d = new Float32Array(rate * 0.5); let a = 0; for (let i = 0; i < d.length; i++) { const t = i / rate, x = noise(i, 23); a += (x - a) * 0.5; d[i] = (x - a) * Math.sin(Math.PI * Math.min(1, t / 0.32)) ** 1.6 * (0.6 + 0.4 * noise(Math.floor(i / 90), 4)); } return d; };

  // (Made before the first beat, so that none of it is made in the middle of one.)
  const BRONZE = { hat: [0.12, 5600, 14000, 22, 0.028, 0.6, 1], open: [0.5, 5200, 13000, 26, 0.16, 0.5, 2], ride: [2.2, 1900, 9500, 40, 0.75, 0.28, 5], crash: [3.4, 900, 11000, 60, 1.1, 0.9, 9] };
  for (const [name, how] of Object.entries(BRONZE)) buffer(name, () => bronze(...how));
  for (const [name, make] of Object.entries({ kick, snare, snap, sweep })) buffer(name, make);
  buffer('riser', () => bronze(2.6, 900, 11000, 50, 0.9, 0.9, 13).map((d) => d.reverse()));

  return {
    /** The lonely guitar: `n` over its neck, `long` in seconds; `from` half steps off, and bent up to it. */
    gtr: (t, { k, n, s, from = 0 }) => play(neck(n), t, guitar, 0.62 * k, { long: s, from, bend: 0.11, shiver: s > 0.7 ? 0.006 : 0 }),
    arp: (t, { k, n, s }) => play(neck(n), t, guitar, 0.36 * k, { long: s }),
    bass: (t, { k, n, s }) => { play(string('b', n, 2.2, { bright: 0.30, pick: 0.2, ring: 1.7, soft: 0.4 }), t, upright, 0.72 * k, { long: s }); tone(t, hz(n), Math.max(0.12, s), 0.15 * k, upright, { attack: 0.006 }); },
    fuzz: (t, { k, n, s }) => { for (const [up, m] of [[0, 1], [7, 0.7], [12, 0.55]]) play(string('f', n + up, 3, { bright: 0.62, pick: 0.09, ring: 3, soft: 0.7 }), t + up * 0.0006, fuzz, 0.5 * k * m, { long: s }); },
    vibe: (t, { k, n }) => n.forEach((p, i) => { const at = t + i * 0.012, f = hz(p); tone(at, f, 2.6, 0.085 * k, vibes, { attack: 0.003 }); tone(at, f * 3.98, 0.5, 0.020 * k, vibes); tone(at, f * 10.1, 0.07, 0.012 * k, vibes); }),
    strings: (t, { k, n, s }) => n.forEach((p, i) => { for (let v = 0; v < 4; v++) { const o = node('Oscillator', { type: 'sawtooth', frequency: hz(p), detune: (v - 1.5) * 8 + 3 * hash(p + v) }), f = eq('lowpass', 500, 0.5), g = gain(0), l = node('Oscillator', { frequency: 5 + 0.7 * hash(v * 5 + p) }), d = gain(5); f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(1700 + 900 * k, t + s * 0.7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.017 * k, t + Math.min(0.45, s * 0.4)); g.gain.setValueAtTime(0.017 * k, t + s * 0.85); g.gain.linearRampToValueAtTime(0, t + s + 0.25); l.connect(d).connect(o.detune); chain(o, f, g, pan(((i + v * 1.7) % 3) * 0.5 - 0.5), violins); o.start(t); l.start(t); o.stop(t + s + 0.3); l.stop(t + s + 0.3); } }),
    kick: (t, { k }) => play(buffer('kick'), t, kit, 0.66 * k),
    snare: (t, { k }) => { play(buffer('snare'), t, kit, 0.72 * k, { place: 0.06 }); play(buffer('snare'), t, room, 0.22 * k * k); },
    ghost: (t, { k }) => play(buffer('snare'), t, kit, 0.16 * k, { place: 0.06, speed: 1.08, long: 0.05 }),
    snap: (t, { k }) => { play(buffer('snap'), t, master, 0.42 * k, { place: -0.25 }); play(buffer('snap'), t, room, 0.5 * k); },
    brush: (t, { k }) => play(buffer('sweep'), t, kit, 0.20 * k, { place: 0.2 }),
    hat: (t, { k, open }) => play(buffer(open ? 'open' : 'hat'), t, kit, 0.15 * k, { place: 0.3, speed: 1 + 0.03 * (hash(t) - 0.5) }),
    ride: (t, { k }) => play(buffer('ride'), t, kit, 0.13 * k, { place: -0.4, speed: 1 + 0.02 * (hash(t) - 0.5) }),
    big: (t, { k }) => { play(buffer('crash'), t, master, 0.24 * k, { place: 0.15 }); play(buffer('crash'), t, room, 0.10 * k); tone(t, 86, 1.3, 0.62 * k, master, { fall: 32, over: 0.42 }); },
    // What is coming: a cymbal, backward.
    riser: (t, { k, s }) => play(buffer('riser'), t + Math.max(0, s - 2.6), master, 0.20 * k),
  };
}
