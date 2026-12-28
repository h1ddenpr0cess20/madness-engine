/**
 * The tape and the house, made from nothing. The tape is keys, a bass and dusty drums that sit behind the beat; the house is whatever he is doing, straight from the score, and most of the
 * percussion: a tap, a sponge, steam, a duster, a motor that hums the bass's own note.
 */
import { hash } from './montage.js';
import { BEATS, SECOND } from './score.js';
import { TAPES } from './tapes.js';

const note = (n) => 440 * 2 ** ((n - 69) / 12);

/** What everything is played through: the tape machine (dull, a little drunk, and leaning away from the kick), a room, a hiss to cut the noises from. */
export function createDesk(ctx, to) {
  const { sampleRate: rate } = ctx, gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const room = ctx.createConvolver(), wet = gain(0.20), tail = ctx.createBuffer(2, rate * 1.8, rate), hiss = ctx.createBuffer(1, rate * 2, rate);
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); let was = 0; for (let i = 0; i < d.length; i++) { was += (hash(i * 0.731 + c * 91) * 2 - 1 - was) * 0.35; d[i] = was * 1.8 * Math.exp(-i / rate / 0.38); } }
  const h = hiss.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = hash(i * 1.37 + 5) * 2 - 1;
  room.buffer = tail; room.connect(wet).connect(to);
  // Wow and flutter: everything on the tape goes through a delay that will not keep still.
  const foley = gain(2.7), deck = gain(1), duck = gain(1), worn = ctx.createWaveShaper(), dull = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(), drift = ctx.createDelay(0.1), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 511.5 - 1) * 1.6; curve[i] = Math.tanh(x) / Math.tanh(1.6); }
  foley.connect(to); worn.curve = curve; worn.oversample = '2x'; dull.type = 'lowpass'; dull.frequency.value = 6400; dull.Q.value = 0.4; low.type = 'highpass'; low.frequency.value = 95; drift.delayTime.value = 0.012;
  for (const [f, by] of [[0.55, 0.0017], [6.3, 0.00009]]) { const o = ctx.createOscillator(), g = gain(by); o.frequency.value = f; o.connect(g).connect(drift.delayTime); o.start(); }
  deck.connect(drift).connect(low).connect(worn).connect(dull).connect(duck).connect(to); const send = gain(0.35); duck.connect(send).connect(room);
  return { ctx, master: to, foley, room, hiss, deck, duck };
}

/** Plays everything in `score` from beat `a` up to `b`: each thing once, if it is called for one stretch after another. `when(beat)` is on the desk's own clock; `tape` which of them, or -1 for only the room; null, the night's own. */
export function perform({ ctx, master, foley, room, hiss, deck, duck }, score, a, b, when, tape = null) {
  let bus = master; const start = when(a), end = when(b), mine = (at) => at >= start && at < end, soon = (at) => Math.max(at, ctx.currentTime);
  function out(to, pan = 0, send = 0) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(to); if (send) { const s = ctx.createGain(); s.gain.value = send; p.connect(s).connect(room); } return p; }
  /** `gate`: it is cut off there, as a finger lets go of a pad. `skip`: how much of its beginning is missing. */
  function tone(at, freq, long, level, { type = 'sine', attack = 0.004, gate = 0, cut = 0, open = 0, q = 0.7, fall = 0, over = 0.1, detune = 0, pan = 0, send = 0, to = bus, bend = null } = {}) {
    if (!mine(at)) return; at = soon(at);
    const o = ctx.createOscillator(), v = ctx.createGain(), stop = gate ? Math.min(gate, long) : long; o.type = type; o.frequency.setValueAtTime(freq, at); o.detune.value = detune; if (fall) o.frequency.exponentialRampToValueAtTime(fall, at + over);
    v.gain.setValueAtTime(0.0001, at); v.gain.linearRampToValueAtTime(level, at + attack); v.gain.setTargetAtTime(0, at + attack, long / 3); if (gate) { v.gain.setTargetAtTime(0, at + stop, 0.006); }
    let last = o; if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut + open, at); f.frequency.exponentialRampToValueAtTime(cut, at + long * 0.5); o.connect(f); last = f; }
    if (bend) { const m = ctx.createOscillator(), d = ctx.createGain(); m.frequency.value = freq * bend[0]; d.gain.setValueAtTime(freq * bend[1], at); d.gain.setTargetAtTime(freq * bend[1] * 0.12, at, bend[2]); m.connect(d).connect(o.frequency); m.start(at); m.stop(at + stop + 0.06); }
    last.connect(v).connect(out(to, pan, send)); o.start(at); o.stop(at + stop + 0.06);
  }
  function noise(at, long, level, { type = 'bandpass', freq = 1500, q = 0.8, fall = 0, pan = 0, send = 0, swell = 0, flat = false, to = bus } = {}) {
    if (!mine(at)) return; const pick = hash(at * 7.7) * 1.5; at = soon(at);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, at); if (fall) f.frequency.exponentialRampToValueAtTime(fall, at + long);
    if (flat) { v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(level, at + 0.06); v.gain.setValueAtTime(level, at + long - 0.06); v.gain.linearRampToValueAtTime(0, at + long); } else if (swell) { v.gain.setValueAtTime(0.0002, at); v.gain.linearRampToValueAtTime(level, at + long * swell); v.gain.linearRampToValueAtTime(0, at + long); } else { v.gain.setValueAtTime(level, at); v.gain.exponentialRampToValueAtTime(0.0003, at + long); }
    s.connect(f).connect(v).connect(out(to, pan, send)); s.start(at, pick); s.stop(at + long + 0.02);
  }

  // ——— The tape.
  /** One chord of it, `k` loud, let go after `gate` seconds, `skip` seconds of its beginning gone. */
  const INK = {
    keys: (at, n, gate, skip, i, bright) => { tone(at, note(n), 2.4, 0.105 * Math.exp(-skip), { attack: skip ? 0.012 : 0.003, gate, bend: [1, 1.5 * bright * (skip ? 0.5 : 1), 0.35], pan: (i - 1.5) * 0.16, to: deck }); if (!skip) tone(at, note(n) * 7, 0.10, 0.012 * bright, { gate, to: deck }); },
    vibes: (at, n, gate, skip, i, bright) => { tone(at, note(n), 2.0, 0.12, { gate, pan: (i - 1.5) * 0.22, to: deck }); tone(at, note(n) * 4, 0.35, 0.030 * bright, { gate, to: deck }); tone(at, note(n) * 1.003, 2.0, 0.05, { gate, to: deck }); },
    soul: (at, n, gate, skip, i, bright) => { for (const d of [-9, 7]) tone(at, note(n), 1.6, 0.050, { type: 'sawtooth', attack: skip ? 0.02 : 0.008, gate, cut: 520, open: 1500 * bright, q: 1.4, detune: d, pan: (i - 1.5) * 0.2, to: deck }); tone(at, note(n) * 2, 0.5, 0.022, { gate, type: 'triangle', to: deck }); },
    wash: (at, n, gate, skip, i, bright) => { for (const d of [-13, 0, 12]) tone(at, note(n), 3.4, 0.034, { type: 'sawtooth', attack: 0.09, gate, cut: 300, open: 900 * bright, q: 2.2, detune: d, pan: (i - 1.5) * 0.3 + d / 60, to: deck }); },
  };
  const kick = (at, k) => { tone(at, 128, 0.30, 0.80 * k, { fall: 47, over: 0.075, attack: 0.002 }); noise(at, 0.020, 0.16 * k, { freq: 1900 }); if (mine(at)) { const t = soon(at), low = 1 - 0.55 * k; duck.gain.setTargetAtTime(low, t, 0.008); duck.gain.setTargetAtTime(1, t + 0.07, 0.085); } };
  const snare = (at, k) => { noise(at, 0.17, 0.46 * k, { freq: 1750, q: 0.45, send: 0.30 * k }); noise(at, 0.07, 0.22 * k, { type: 'highpass', freq: 4300 }); tone(at, 196, 0.14, 0.32 * k, { type: 'triangle', fall: 150, over: 0.05 }); };
  const hat = (at, k, long = 0.040) => noise(at, long, 0.21 * k, { freq: 7200, q: 0.9, pan: 0.18 });
  const bass = (at, n, long, k) => { tone(at, note(n), long * 1.9, 0.44 * k, { attack: 0.012, gate: long }); tone(at, note(n) * 2, long * 1.6, 0.115 * k, { type: 'triangle', attack: 0.012, gate: long, cut: 700 }); };

  // One bar at a time, as much of it as the scene has.
  if (tape !== -1) for (let bar = Math.max(0, Math.floor(a / BEATS) - 1); bar <= Math.floor((b + 1) / BEATS); bar++) {
    const from = bar * BEATS, scene = score.sceneAt(from), { night, music, name } = scene, T = TAPES[(tape ?? night.tape) % TAPES.length], n = bar - night.from / BEATS, turn = n % 2, up = night.key, dice = (i) => hash(night.from * 0.7 + n * 17.3 + i * 3.1), into = from - scene.from;
    // An odd sixteenth is late, by a part of itself.
    const swung = (x) => from + (Math.floor(x) + (Math.floor(x) % 2 ? T.swing : 0) + (x % 1)) / 4;
    for (let i = 0; i < 4; i++) noise(when(from + i), SECOND + 0.06, 0.015, { freq: 5200, q: 0.35, flat: true }); for (let i = 0; i < 7; i++) if (dice(i + 60) < 0.8) noise(when(from + 4 * dice(i + 70)), 0.004 + 0.006 * dice(i + 80), 0.04 + 0.12 * dice(i + 90) ** 3, { freq: 1800 + 3600 * dice(i + 100), q: 1.2, pan: dice(i + 110) * 1.4 - 0.7 });
    // Where it stops: when he lets go of the bag there is nothing at all, and it does not come back till he has sat down.
    const off = name === 'trash' ? scene.from + 3 : name === 'rest' && into >= 4 ? from : 1e9, on = (x) => x < off - 1e-6, last = (x, long) => Math.min(long, Math.max(0.03, (off - x) * SECOND)), soft = music === 1, thin = music === 2, whole = music === 3;
    const bright = soft ? 0.35 : thin ? 0.6 : 1; if (name === 'stare' && into < 4) continue;
    for (const [x, c, long, jump, skip] of T.cuts[turn]) { const at = swung(x); if (!on(at)) continue; const [, notes] = T.round[c]; notes.forEach((q, i) => INK[T.by](when(at) + 0.008 * i * (skip ? 0 : 1) + 0.010, q + up + jump, last(at, (long * SECOND) / 4), skip, i, bright)); }
    if (!soft) for (const [x, jump, long] of T.bass[turn]) { const at = swung(x); if (!on(at)) continue; const c = T.cuts[turn].findLast(([y]) => y <= x + 0.01)?.[1] ?? 0; bass(when(at) + 0.020, T.round[c][0] + 12 + up + jump, last(at, (long * SECOND) / 4), thin ? 0.6 : 0.9); }
    if (whole && n % 4 > 1) for (const [x, q, long] of T.lead[turn]) { const at = swung(x); if (on(at)) { tone(when(at) + 0.015, note(q + up), 1.3, 0.050, { gate: (long * SECOND) / 4, attack: 0.012, pan: 0.22, send: 0.35, to: deck }); tone(when(at) + 0.015, note(q + up) * 4, 0.22, 0.010, { to: deck, send: 0.4 }); } }
    // (Every eighth bar the drums lose the thread, and pick it up again.)
    const lost = whole && n % 8 === 7, hit = (x) => on(swung(x)) && !(lost && x >= 10);
    if (!soft) {
      T.kick[turn].forEach((x, i) => { if (hit(x) && (whole || i === 0)) kick(when(swung(x)) + (i ? 0.012 : 0), (i ? 0.78 : 0.95) * (thin ? 0.7 : 1)); });
      for (const x of thin ? [12] : [4, 12]) if (hit(x)) snare(when(swung(x)) + 0.006, thin ? 0.55 : 0.85);
      for (const x of T.ghost[turn]) if (whole && hit(x) && dice(x) < 0.8) snare(when(swung(x)) + 0.006, 0.16);
      for (let i = 0; i < 16; i += 2) if (hit(i) && (whole || i % 4 === 0)) { hat(when(swung(i)) + 0.008 * dice(i), i % 4 ? 0.85 : 0.5, i === 14 && turn ? 0.15 : 0.036); if (whole && dice(i + 20) < 0.28) hat(when(swung(i + 1)), 0.35); }
    }
  }

  // ——— The house.
  bus = foley;
  for (const { beat, kind, force, scene } of score.near((a + b) / 2, (b - a) / 2 + 9)) {
    // (What falls between beats swings with the drums.)
    const at = when(beat + (Math.abs(beat % 1 - 0.5) < 1e-3 ? 0.03 : 0)), d = (i) => hash(beat * 3.3 + i * 1.9), k = force;
    if (kind === 'drip') { tone(at, 620, 0.10, 0.20 * k, { fall: 1500, over: 0.045, attack: 0.002, send: 0.9, pan: 0.25 }); tone(at + 0.055, 1180, 0.09, 0.07 * k, { fall: 1900, over: 0.04, send: 0.9, pan: 0.3 }); }
    if (kind === 'rub') { noise(at - 0.03, 0.17, 0.085 * k, { freq: 1500 + 500 * d(1), fall: 2600, q: 1.6, swell: 0.35, pan: -0.15, send: 0.1 }); if (d(2) < 0.35) tone(at + 0.03, 1250 + 300 * d(3), 0.07, 0.016 * k, { fall: 1750, over: 0.06, send: 0.3 }); }
    if (kind === 'clink') for (const [f, v] of [[2210, 0.055], [3470, 0.040], [5130, 0.022]]) tone(at, f * (0.96 + 0.08 * d(1)), 0.20, v * k, { attack: 0.001, send: 0.4, pan: 0.3 });
    if (kind === 'ting') for (const [f, v] of [[1976, 0.060], [3952, 0.035], [5930, 0.018]]) tone(at, f, 1.3, v * k, { attack: 0.002, send: 0.8, pan: 0.1 });
    if (kind === 'motor') { const long = (scene.name === 'couch' ? 5 : scene.to - scene.from) * SECOND - 0.02, low = note(T0(scene) + 24); for (const [m, v] of [[1, 0.040], [2, 0.022], [3, 0.010]]) tone(at + 0.02, low * m, long * 6, v * k, { type: 'sawtooth', attack: 0.22, gate: long, cut: 420, open: 160 }); for (let i = 0; i * 1.5 < long; i++) noise(at + i * 1.5, Math.min(1.56, long - i * 1.5), 0.020 * k, { freq: 780, q: 0.5, flat: true }); }
    if (kind === 'step') { noise(at, 0.055, 0.14 * k, { freq: 330, q: 0.9, pan: beat % 2 ? 0.2 : -0.2 }); tone(at, 95, 0.07, 0.13 * k, { fall: 62, over: 0.04 }); }
    if (kind === 'push') noise(at - 0.10, 0.75, 0.034 * k, { freq: 520, fall: 1100, q: 0.8, swell: 0.4 });
    if (kind === 'purr') for (let i = 0; i < 26; i++) noise(at + i * 0.041, 0.030, 0.10 * k * Math.sin((Math.PI * (i + 1)) / 28), { type: 'lowpass', freq: 240 });
    if (kind === 'hiss') { noise(at, 0.62, 0.105 * k, { type: 'highpass', freq: 4200, q: 0.5, swell: 0.10, send: 0.25, pan: 0.1 }); noise(at, 0.05, 0.10 * k, { freq: 700 }); }
    if (kind === 'flick') noise(at, 0.075, 0.075 * k, { freq: 3300 + 900 * d(1), q: 0.8, swell: 0.3, pan: beat % 1 ? 0.35 : -0.1, send: 0.15 });
    if (kind === 'slosh') { noise(at, 0.60, 0.085 * k, { type: 'lowpass', freq: 460 + 240 * (beat % 2), fall: 210, swell: 0.4, send: 0.2, pan: beat % 2 ? 0.25 : -0.25 }); tone(at, 72, 0.16, 0.11 * k, { fall: 52, over: 0.08 }); }
    if (kind === 'spray') for (const x of [0, 0.375]) noise(at + x, 0.12, 0.10 * k, { type: 'highpass', freq: 3400, swell: 0.2, send: 0.2 });
    if (kind === 'swipe') { noise(at, 0.50, 0.050 * k, { freq: 900, fall: 1700, q: 1.6, swell: 0.6 }); tone(at + 0.10, 760 + 70 * (beat % 4), 0.55, 0.014 * k, { type: 'triangle', fall: 1240 + 90 * (beat % 4), over: 0.40, attack: 0.12, gate: 0.42, send: 0.3 }); }
    if (kind === 'flap') { noise(at, 0.13, 0.17 * k, { type: 'lowpass', freq: 1500, fall: 320, send: 0.3 }); noise(at - 0.09, 0.10, 0.035 * k, { freq: 900, swell: 0.9 }); }
    if (kind === 'twist') { for (let i = 0; i < 5; i++) noise(at + i * 0.055, 0.012, 0.055 * k, { freq: 2600 + 300 * i, q: 2.4, send: 0.3 }); tone(at, 1900, 0.20, 0.010 * k, { fall: 2300, over: 0.2, send: 0.4 }); }
    if (kind === 'lit') { noise(at, 0.012, 0.36, { freq: 1900, send: 0.4 }); tone(at, 120, 4 * SECOND, 0.018, { type: 'triangle', attack: 0.05, gate: 4 * SECOND - 0.1 }); tone(at, 2637, 0.9, 0.020, { attack: 0.002, send: 0.8 }); }
    if (kind === 'rustle') for (let i = 0; i < 9; i++) noise(at + 0.045 * i + 0.03 * d(i), 0.028, 0.10 * k * (0.4 + d(i + 9)), { freq: 3000 + 2600 * d(i + 20), q: 0.9, pan: -0.2 });
    if (kind === 'toss') { noise(at - 0.26, 0.28, 0.12, { freq: 420, fall: 1500, swell: 0.95, pan: -0.2 }); tone(at, 62, 0.75, 0.42, { fall: 30, over: 0.5, send: 0.4 }); noise(at, 2.2, 0.10, { freq: 1500, fall: 260, q: 0.7, send: 0.7, pan: 0.2 }); }
    if (kind === 'sigh') noise(at - 0.1, 1.15, 0.040 * k, { freq: 980, fall: 430, q: 0.6, swell: 0.22, send: 0.25 });
    // A long way off, something comes down.
    if (kind === 'clang') { for (const [f, v, l] of [[311, 0.050, 0.9], [523, 0.044, 0.7], [842, 0.034, 0.6], [1290, 0.022, 0.4]]) for (const [x, m] of [[0, 1], [0.23, 0.5], [0.38, 0.3], [0.47, 0.18]]) tone(at + x, f * (1 + 0.01 * d(x * 10)), l, v * m * k, { attack: 0.001, send: 1.6, pan: 0.6 }); noise(at, 0.10, 0.10 * k, { freq: 900, send: 1.2, pan: 0.6 }); }
  }
}
/** The note the motor is on: the first chord's root, so that he can vacuum to it. */
const T0 = ({ night }) => TAPES[night.tape % TAPES.length].round[0][0] + night.key;

/** The last thing before the speakers: it holds the loud down. */
export function createPress(ctx, to) {
  const master = ctx.createGain(), press = ctx.createDynamicsCompressor(); master.gain.value = 0.85; press.threshold.value = -13; press.ratio.value = 4; press.attack.value = 0.006; press.release.value = 0.16;
  // (A ceiling over that: straight up to 0.7, and rounded off below 0.95, for a door that comes down on a kick.)
  const lid = ctx.createWaveShaper(), curve = new Float32Array(4097); for (let i = 0; i < curve.length; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); }
  lid.curve = curve; const half = ctx.createGain(); half.gain.value = 0.5;
  master.connect(press).connect(half).connect(lid).connect(to); return master;
}
/** `seconds` of it, an AudioBuffer: made a few seconds at a time, since one great score of thousands of notes would take a browser minutes. */
export async function renderSound(score, rate, seconds, tape = null) {
  const PIECE = 6, RING = 5;
  const all = await Promise.all(Array.from({ length: Math.ceil(seconds / PIECE) }, (_, i) => { const ctx = new OfflineAudioContext(2, (PIECE + RING) * rate, rate); perform(createDesk(ctx, ctx.destination), score, (i * PIECE) / SECOND, ((i + 1) * PIECE) / SECOND, (beat) => beat * SECOND - i * PIECE, tape); return ctx.startRendering(); }));
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), master = createPress(ctx, ctx.destination);
  all.forEach((buffer, i) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(master); s.start(i * PIECE); });
  return ctx.startRendering();
}
