/**
 * The tape and the room, made from nothing. The tape is chopped keys, a bass, and dusty drums that sit behind the beat; the room is whatever he is doing, straight from the score:
 * flint, a lid, keys, a channel going over, paper burning, breath, a fridge.
 */
import { hash } from './montage.js';
import { BEATS, SECOND } from './score.js';
import { TAPES } from './tapes.js';

const note = (n) => 440 * 2 ** ((n - 69) / 12), ALONE = new Set(['spark']), THIN = new Set(['hush']), HALF = new Set(['rings', 'droste', 'mirror']);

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

  if (tape !== -1) for (let bar = Math.max(0, Math.floor(a / BEATS) - 1); bar <= Math.floor((b + 1) / BEATS); bar++) {
    const from = bar * BEATS, scene = score.sceneAt(from), { night, name } = scene, T = TAPES[tape ?? night.tape], n = bar - night.from / BEATS, turn = n % 2, up = night.key, dice = (i) => hash(night.from * 0.7 + n * 17.3 + i * 3.1), off = scene.lands.find((e) => e.kind === 'off')?.beat ?? 1e9, lit = scene.lands.find((e) => e.kind === 'light')?.beat ?? -1;
    // An odd sixteenth is late, by a part of itself.
    const swung = (x) => from + (Math.floor(x) + (Math.floor(x) % 2 ? T.swing : 0) + (x % 1)) / 4, alone = ALONE.has(name), thin = THIN.has(name), half = HALF.has(name), first = from === scene.from;
    // Dust: it is there before the music, and after.
    for (let i = 0; i < 4; i++) noise(when(from + i), SECOND + 0.06, 0.016, { freq: 5200, q: 0.35, flat: true }); for (let i = 0; i < 7; i++) if (dice(i + 60) < 0.8) noise(when(from + 4 * dice(i + 70)), 0.004 + 0.006 * dice(i + 80), 0.05 + 0.13 * dice(i + 90) ** 3, { freq: 1800 + 3600 * dice(i + 100), q: 1.2, pan: dice(i + 110) * 1.4 - 0.7 });
    if (alone) { if (lit >= from && lit < from + 4) { for (const [i, q] of T.round[0][1].entries()) INK[T.by](when(lit) + 0.03 + i * 0.035, q + up, 2.1, 0, i, 0.35); tone(when(lit) + 0.03, note(T.round[0][0] + up), 3, 0.24, { attack: 0.02, gate: 2.1 }); } continue; }
    const bright = thin ? 0.25 : half ? 0.7 : 1, last = (x, long) => Math.min(long, Math.max(0.03, (off - x) * SECOND)), on = (x) => x < off - 1e-6;
    for (const [x, c, long, jump, skip] of T.cuts[turn]) { const at = swung(x); if (!on(at)) continue; const [, notes] = T.round[c]; notes.forEach((q, i) => INK[T.by](when(at) + 0.006 * i * (skip ? 0 : 1) + 0.010, q + up + jump, last(at, (long * SECOND) / 4), skip, i, bright)); }
    // The bass is later still. (Of a tune with its bass written out, the notes are from the first chord's.)
    for (const [x, jump, long] of T.bass[turn]) { const at = swung(x); if (!on(at)) continue; const c = T.rooted ? 0 : T.cuts[turn].findLast(([y]) => y <= x + 0.01)?.[1] ?? 0; bass(when(at) + 0.020, T.round[c][0] + 12 + up + jump, last(at, (long * SECOND) / 4), thin ? 0.55 : 0.9); }
    if (!thin) {
      T.kick[turn].forEach((x, i) => { if (on(swung(x)) && (!half || i === 0)) kick(when(swung(x)) + (i ? 0.012 : 0), i ? 0.82 : 1); });
      // (The snare rushes, a hair. It is the only one that does.)
      for (const x of half ? [12] : [4, 12]) if (on(swung(x))) snare(when(swung(x)) - 0.011, 1);
      for (const x of T.ghost[turn]) if (!half && on(swung(x)) && dice(x) < 0.8) snare(when(swung(x)) + 0.006, 0.20);
      for (let i = 0; i < 16; i += 2) if (on(swung(i)) && (!half || i % 4 === 0)) { hat(when(swung(i)) + 0.007 * (dice(i) - 0.3), i % 4 ? 1 : 0.6, i === 14 && turn ? 0.16 : 0.040); if (!half && dice(i + 20) < 0.34) hat(when(swung(i + 1)), 0.45); }
      // Something off another record, once in a while.
      if (n % 4 === 3 && dice(9) < 0.7) [0, 0.5, 1].forEach((x, i) => tone(when(swung(13 + x)), note(T.round[0][1][3 - i] + 24 + up), 0.5, 0.030, { to: deck, send: 0.6, bend: [2, 0.6, 0.1] }));
    }
    if (first && half) noise(when(from - 1), SECOND, 0.05, { freq: 500, fall: 3600, swell: 0.95 });
  }

  // ——— The room.
  bus = foley;
  for (const { beat, kind, key, channel, force, scene } of score.near((a + b) / 2, (b - a) / 2 + 3)) {
    const at = when(beat), d = (i) => hash(beat * 3.3 + i * 1.9);
    if (kind === 'spark' || kind === 'light') { for (let i = 0; i < 5; i++) noise(at - 0.055 + i * 0.012, 0.016, 0.30 * (0.5 + d(i)), { type: 'highpass', freq: 3000 + 900 * i, pan: -0.1, send: 0.35 }); if (kind === 'light') { noise(at + 0.02, 0.34, 0.20, { type: 'lowpass', freq: 900, fall: 260, swell: 0.25 }); noise(at + 0.35, 1.5, 0.018, { freq: 420, q: 0.6, flat: true }); } }
    if (kind === 'snap') { for (const [f, v] of [[2950, 0.10], [4380, 0.075], [6120, 0.045]]) tone(at, f, 0.16, v, { attack: 0.001, send: 0.6 }); noise(at, 0.030, 0.55, { freq: 1500, q: 0.6, send: 0.4 }); tone(at, 210, 0.07, 0.30, { fall: 120, over: 0.03 }); }
    if (kind === 'click') { noise(at - 0.015, 0.010, 0.20, { freq: 2600 }); noise(at, 0.13, channel === 'snow' ? 0.15 : 0.09, { freq: 3100, q: 0.4, send: 0.1 }); tone(at + 0.01, { snow: 90, movie: 147, sale: 220, spiral: 175, fish: 131, card: 1000 }[channel] ?? 160, 0.35, channel === 'card' ? 0.016 : 0.030, { type: 'triangle', send: 0.2 });
      // Somebody is always talking on it. You cannot make out what.
      if (!['snow', 'fish', 'card'].includes(channel)) for (let i = 0; i < 6; i++) noise(at + 0.16 + i * 0.105 + 0.03 * d(i), 0.085, 0.030 * (0.4 + d(i + 9)), { freq: 380 + 700 * d(i + 20), q: 5, swell: 0.4, pan: 0.2, send: 0.2 }); else if (channel === 'snow') noise(at + 0.1, 0.8, 0.020, { freq: 3600, q: 0.3, flat: true }); }
    if (kind === 'key' || kind === 'back') { const deep = key === ' ' || key === 'enter' ? 0.6 : 1, k = 0.5 + 0.3 * d(1); noise(at, 0.014, 0.42 * k, { freq: (2300 + 900 * d(2)) * deep, q: 1.1, pan: 0.15 - 0.3 * d(3), send: 0.18 }); tone(at + 0.002, (300 + 90 * d(4)) * deep, 0.035, 0.15 * k, { type: 'triangle' }); noise(at + 0.085, 0.010, 0.13 * k, { freq: 3200, q: 1.2 }); }
    if (kind === 'drag') { noise(at, 0.95, 0.055, { freq: 1500, fall: 2300, q: 0.9, swell: 0.7 }); for (let i = 0; i < 26; i++) noise(at + 0.05 + 0.85 * (i / 26) + 0.03 * d(i), 0.006, 0.05 + 0.15 * d(i + 40) ** 2, { freq: 2600 + 4200 * d(i + 80), q: 1.6, pan: 0.1 - 0.2 * d(i + 120) }); }
    if (kind === 'out') noise(at, 1.6, 0.080, { freq: 1050, fall: 420, q: 0.55, swell: 0.14, send: 0.3 });
    if (kind === 'ring') { tone(at, 190, 0.07, 0.10, { fall: 88, over: 0.05 }); noise(at, 0.09, 0.075, { freq: 700, fall: 300, send: 0.8 }); }
    if (kind === 'flick') for (const x of [0, 0.07]) noise(at + x, 0.012, 0.12, { freq: 1200, q: 1.4, send: 0.2 });
    if (kind === 'toss') { noise(at - 0.10, 0.20, 0.038, { freq: 600, fall: 1300, swell: 0.6 }); if (!scene || scene.name !== 'cutup') { noise(at + 0.98, 0.045, 0.20, { freq: 520, q: 0.9, send: 0.25 }); tone(at + 0.98, 165, 0.07, 0.20, { fall: 90, over: 0.04 }); } }
    if (kind === 'door') { noise(at, 0.11, 0.30, { type: 'lowpass', freq: 700, fall: 1800, swell: 0.6 }); for (let i = 0; i < 6; i++) tone(at + 0.18 + 0.07 * i + 0.03 * d(i), 1800 + 2300 * d(i + 5), 0.16, 0.020 * force, { pan: d(i) - 0.5, send: 0.5 }); const long = scene?.name === 'cutup' ? 0.3 : 6 * SECOND - 0.1; for (const [f, v] of [[60, 0.05], [120, 0.040], [241, 0.013]]) tone(at + 0.12, f, long * 3, v, { attack: 0.1, gate: long }); }
    if (kind === 'shut') { tone(at, 92, 0.26, 0.55, { fall: 42, over: 0.12, send: 0.3 }); noise(at, 0.10, 0.34, { type: 'lowpass', freq: 900, fall: 200, send: 0.4 }); for (let i = 0; i < 5; i++) tone(at + 0.03 + 0.035 * i, 1700 + 2500 * d(i), 0.12, 0.022, { pan: d(i) - 0.5, send: 0.5 }); }
    if (kind === 'off') { noise(at - 0.012, 0.012, 0.42, { freq: 1700, send: 0.3 }); tone(at, 2600, 0.5, 0.030, { fall: 90, over: 0.45 }); noise(at + 0.03, 0.5, 0.05, { type: 'highpass', freq: 6000 }); tone(at, 70, 0.22, 0.42, { fall: 38, over: 0.12, send: 0.3 }); }
  }
}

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
