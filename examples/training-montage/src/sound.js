/** The music and the blows, made from nothing: gated drums, a running bass, brass, and a thump for everything in the score that lands. */
import { BEATS, BPM } from './score.js';
import { hash } from './montage.js';
import { FIRST, roundOf, STYLES } from './music.js';

const note = (n) => 440 * 2 ** ((n - 69) / 12);
// The chords, a bar each: [bass, the rest], all in A minor and moved from there. It lifts a whole tone late in the night, and turns to the major when he wins.
const Am = [45, [57, 60, 64]], F = [41, [57, 60, 65]], C = [48, [55, 60, 64]], G = [43, [55, 59, 62]], Dm = [50, [57, 62, 65]], E = [40, [56, 59, 64]], Em = [40, [55, 59, 64]];
const SONGS = [[Am, F, C, G, Am, F, Dm, E], [Am, Am, F, G, Am, Am, Dm, E], [Am, G, F, G, Am, C, F, E], [Dm, Am, F, C, Dm, Am, Em, E]];
/** The bass, by eighths: 0 the note, -12 below it, null none. The kick's own places beside one and three. */
const BASS = [[-12, -12, -12, 0, -12, -12, -12, 0], [-12, null, -12, -12, 0, null, -12, 0], [-12, 0, -12, 0, -12, 0, -12, 0], [-12, -12, null, -12, -12, null, 0, -12]], KICKS = [[2.5], [1.5, 2.5], [2.75], [0.75, 2.5]];
const PHRASES = [[[0, 1.5], [1.5, 0.5], [2, 2], [4, 1], [5, 1], [6, 1.8]], [[0, 0.5], [0.5, 0.5], [1, 1.5], [3, 1], [4, 3.5]], [[0.5, 0.5], [1, 0.5], [1.5, 1.5], [3.5, 0.5], [4, 1.5], [5.5, 0.5], [6, 1.8]], [[0, 3], [3, 1], [4, 1.5], [5.5, 2.4]]];

/** What everything is played through: a room, and a hiss to cut the noises from. */
export function createDesk(ctx, to) {
  const { sampleRate: rate } = ctx, room = ctx.createConvolver(), wet = ctx.createGain(), tail = ctx.createBuffer(2, rate * 2.2, rate), hiss = ctx.createBuffer(1, rate * 2, rate);
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (hash(i * 0.731 + c * 91) * 2 - 1) * Math.exp(-i / rate / 0.5); }
  const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = hash(i * 1.37 + 5) * 2 - 1;
  room.buffer = tail; wet.gain.value = 0.16; room.connect(wet).connect(to);
  return { ctx, master: to, room, hiss };
}

/** Strikes everything in `score` from beat `a` up to `b`: each thing once, if it is called for one stretch after another. `when(beat)` is on the desk's own clock, `SECOND` a beat's length there, `music` one of music.js's styles. */
export function perform({ ctx, master, room, hiss }, score, a, b, when, SECOND, music = FIRST) {
  const start = when(a), end = when(b), mine = (at) => at >= start && at < end, soon = (at) => Math.max(at, ctx.currentTime);
  function out(level, pan = 0, send = 0) { const g = ctx.createGain(), p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(master); if (send) { const s = ctx.createGain(); s.gain.value = send; p.connect(s).connect(room); } g.gain.value = level; return g; }
  function tone(at, freq, long, level, { type = 'sawtooth', cut = 0, open = 0, q = 1, attack = 0.005, pan = 0, send = 0, fall = 0, detune = 0, over = 0.1 } = {}) {
    if (!mine(at)) return; at = soon(at);
    const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, at); o.detune.value = detune; if (fall) o.frequency.exponentialRampToValueAtTime(fall, at + over);
    v.gain.setValueAtTime(0.0001, at); v.gain.linearRampToValueAtTime(level, at + attack); v.gain.setValueAtTime(level, at + Math.max(attack, long * 0.4)); v.gain.exponentialRampToValueAtTime(0.0004, at + long);
    let end = o; if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut + open, at); f.frequency.exponentialRampToValueAtTime(cut, at + long * 0.6); o.connect(f); end = f; }
    end.connect(v).connect(out(1, pan, send)); o.start(at); o.stop(at + long + 0.02);
  }
  function noise(at, long, level, { type = 'bandpass', freq = 1500, q = 0.8, to = 0, pan = 0, send = 0, gate = 0, swell = false } = {}) {
    if (!mine(at)) return; const pick = hash(at) * 1.5; at = soon(at);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, at); if (to) f.frequency.exponentialRampToValueAtTime(to, at + long);
    if (swell) { v.gain.setValueAtTime(0.0004, at); v.gain.exponentialRampToValueAtTime(level, at + long * 0.96); v.gain.linearRampToValueAtTime(0, at + long); } else if (gate) { v.gain.setValueAtTime(level, at); v.gain.setValueAtTime(level * 0.55, at + 0.03); v.gain.linearRampToValueAtTime(level * 0.4, at + gate); v.gain.linearRampToValueAtTime(0, at + gate + 0.02); } else { v.gain.setValueAtTime(level, at); v.gain.exponentialRampToValueAtTime(0.0004, at + long); }
    s.connect(f).connect(v).connect(out(1, pan, send)); s.start(at, pick); s.stop(at + long + 0.05);
  }
  const kick = (b, k = 1) => { tone(when(b), 150, 0.32, 0.85 * k, { type: 'sine', fall: 46, over: 0.09 }); noise(when(b), 0.02, 0.25 * k, { freq: 3000 }); };
  const snare = (b, k = 1) => { noise(when(b), 0.26, 0.42 * k, { type: 'highpass', freq: 900, gate: 0.17, send: 0.7 * k }); tone(when(b), 230, 0.16, 0.4 * k, { type: 'triangle', fall: 150, over: 0.06, send: 0.3 }); };
  const hat = (b, k = 1) => noise(when(b), 0.045, 0.11 * k, { type: 'highpass', freq: 7500, pan: 0.25 });
  const tom = (b, n, k = 1) => tone(when(b), note(n) * 1.7, 0.34, 0.6 * k, { type: 'sine', fall: note(n), over: 0.12, pan: (n - 45) / -16, send: 0.4 });
  const brass = (b, n, beats, k = 1) => { for (const d of [-9, 0, 8]) tone(when(b), note(n), beats * SECOND * 1.08, 0.075 * k, { cut: 900, open: 2600, attack: 0.03, detune: d, pan: d / 30, send: 0.5 }); };
  const pad = (b, notes, beats, k = 1) => notes.forEach((n, i) => { for (const d of [-7, 6]) tone(when(b), note(n), beats * SECOND * 1.15, 0.04 * k, { cut: 500, open: 500, attack: 0.25, detune: d, pan: (i - 1) * 0.5, send: 0.6 }); });


  const kit = { when, SECOND, note, tone, noise }, style = STYLES.get(music);
  const thing = score.near((a + b) / 2, (b - a) / 2 + 1.5);
  if (music !== 'none') for (let bar = Math.max(0, Math.floor(a / BEATS) - 2); bar <= Math.floor((b + 1) / BEATS); bar++) {
    const b = bar * BEATS, scene = score.sceneAt(b), { night, phase, name } = scene, n = bar - night.from / BEATS, start = b === scene.from, up = night.key + (phase === 3 && name !== 'hush' ? 2 : 0), [low, chord] = SONGS[night.song][n % 8], dice = (i) => hash(night.seed + n * 3.1 + i * 17.3);
    if (style && (name === 'champion' || (phase > 0 && phase < 4 && name !== 'hush'))) {
      style(kit, { b, n, song: night.song, up, full: phase > 1, phase, dice, chords: roundOf(night.song, n) });
      if (phase === 4) pad(b, (start ? [57, 61, 64] : [57, 62, 66]).map((q) => q + night.key), 4, music === 'drums' ? 0 : 1.2);
      else { if (n % 4 === 3 && dice(3) < 0.5) [3, 3.25, 3.5, 3.75].forEach((x, i) => tom(b + x, 50 - i * 3, 0.8)); if (score.sceneAt(b + 4).name === 'hush') noise(when(b), 6 * SECOND, 0.2, { freq: 300, to: 7000, swell: true }); }
    } else if (phase === 0) {
      // Alone at night: a heart, and one held chord.
      for (const x of [0, 0.4, 2, 2.4]) kick(b + x, x % 1 ? 0.22 : 0.36);
      if (n % 2 === 0) pad(b, (n ? [45, 52, 60] : [45, 52, 57]).map((q) => q + up), n ? 4 : 8, n ? 1.2 : 1);
      if (score.sceneAt(b + 4).phase) noise(when(b), 4 * SECOND, 0.12, { freq: 400, to: 5000, swell: true });
    } else if (name === 'hush') {
      // Everything has run up to it, then nothing at all.
      [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5].forEach((x, i) => tom(b + x, 52 - i * 2, 0.7 + i * 0.06)); tone(when(b + 1.75), 60, 0.12, 0.5, { type: 'sine' }); noise(when(b + 3), 0.42, 0.05, { freq: 900, to: 1900, swell: true });
    } else if (phase < 4) {
      const full = phase > 1, fast = phase === 3, song = night.song;
      kick(b); kick(b + 2); snare(b + 1); snare(b + 3); if (full) for (const x of KICKS[song]) kick(b + x, 0.7); if (fast) kick(b + 0.5, 0.6);
      for (let i = 0; i < (fast ? 16 : 8); i++) hat(b + i / (fast ? 4 : 2), i % 2 ? 0.6 : 1);
      BASS[song].forEach((x, i) => { if (x !== null) tone(when(b + i / 2), note(low + up + x), 0.46 * SECOND, 0.3, { cut: 260, open: 900 + 70 * Math.min(14, n), q: 5 }); });
      if (n >= 5) for (let i = 0; i < 16; i++) tone(when(b + i / 4), note(chord[song % 2 ? i % 3 : [0, 1, 2, 1][i % 4]] + 12 + up + (i % 8 > 3 ? 12 : 0)), 0.28 * SECOND, 0.055, { type: 'square', cut: 1800, open: 1500, pan: i % 2 ? 0.5 : -0.5, send: 0.3 });
      if (full) pad(b, chord.map((q) => q + up), 4, 0.9);
      // Brass: a tune for two bars that comes back, or stabs.
      if (full && n % 4 === 0 && dice(1) < 0.75) {
        const turn = Math.floor(n / 4) % 2, by = (i) => hash(night.seed + turn * 7.7 + i * 5.3), [, then] = SONGS[night.song][(n + 1) % 8]; let was = 74;
        PHRASES[Math.floor(by(0) * 4) % 4].forEach(([x, long], i) => { const all = (x < 4 ? chord : then).flatMap((q) => [q + 12, q + 24]).filter((q) => q !== was && Math.abs(q - was) < 8 && q > 66 && q < 83), q = all.length ? all[Math.floor(by(i + 1) * all.length) % all.length] : was; brass(b + x, q + up, long, 1.15); was = q; });
      } else if (full && n % 4 > 1 && dice(2) < 0.4) for (const x of [0, 1.5, 3]) chord.forEach((q) => brass(b + x, q + up, 0.7, 0.6));
      if (n % 4 === 3 && dice(3) < 0.7) [3, 3.25, 3.5, 3.75].forEach((x, i) => tom(b + x, 50 - i * 3));
      if (score.sceneAt(b + 4).name === 'hush') noise(when(b), 6 * SECOND, 0.2, { freq: 300, to: 7000, swell: true });
    } else if (start && name === 'finish') {
      const k = night.key; tone(when(b), 110, 2.6, 1, { type: 'sine', fall: 30, over: 0.8 }); noise(when(b), 1.6, 0.5, { type: 'lowpass', freq: 6000, to: 200, send: 1 }); snare(b, 1.4); noise(when(b), 3, 0.16, { type: 'highpass', freq: 5000, send: 0.6 });
      if (!style) for (const q of [33, 45, 57, 61, 64, 69, 73]) brass(b, q + k, 6, 0.9);
      pad(b, [57, 61, 64, 69].map((q) => q + k), 8, 2.2);
      for (let i = 0; i < 22; i++) tone(when(b) + 0.6 + i * 0.09, 2400 + 2600 * hash(i), 0.07, 0.05 * (1 - i / 24), { type: 'triangle', pan: hash(i + 3) * 1.6 - 0.8, send: 0.4 }); // The chain.
      if (!style) [[4, 69], [4.5, 73], [5, 76], [5.5, 81], [6, 80], [6.5, 76], [7, 73], [7.5, 76]].forEach(([x, q]) => tone(when(b + x), note(q + 12 + k), 0.9, 0.17, { type: 'triangle', send: 0.8 }));
    } else if (name === 'champion') {
      // Morning, in the major.
      const k = night.key, [low, chord] = start ? [45, [57, 61, 64]] : [50, [57, 62, 66]]; kick(b); kick(b + 2); kick(b + 2.5, 0.7); snare(b + 1); snare(b + 3);
      for (let j = 0; j < 8; j++) { hat(b + j / 2); tone(when(b + j / 2), note(low - 12 + k), 0.24, 0.3, { cut: 300, open: 1700, q: 4 }); }
      pad(b, chord.map((q) => q + k), 4, 1.6);
      if (start) [[0, 69, 1], [1, 73, 0.5], [1.5, 76, 2], [3.5, 78, 0.5], [4, 81, 1.5], [5.5, 80, 0.5], [6, 78, 2]].forEach(([x, q, l]) => { brass(b + x, q + k, l, 1.3); brass(b + x, q - 12 + k, l, 0.7); });
    } else if (start && name === 'home') { const k = night.key; if (!style) [33, 45, 57, 61, 64, 69].forEach((q) => brass(b, q + k, 3.4, 0.7)); kick(b); pad(b, [57, 61, 64].map((q) => q + k), 7, 0.9); }
  }

  // What lands.
  for (const { beat, kind, force, air } of thing) {
    const at = when(beat);
    if (kind === 'blow' || kind === 'finish') {
      noise(at - 0.12, 0.12, (air ? 0.2 : 0.07) * force, { freq: 700, to: 2400, swell: true });
      if (air) { noise(at, 0.09, 0.16 * force, { freq: 2200, to: 500, q: 1.2, send: 0.2 }); continue; }
      noise(at, 0.12, 0.55 * force, { freq: 700, to: 240, q: 0.7, send: 0.25 }); noise(at, 0.03, 0.4 * force, { type: 'highpass', freq: 2500 }); tone(at, 170, 0.2, 0.55 * Math.min(1.2, force), { type: 'sine', fall: 62, over: 0.08 });
    }
    if (kind === 'foot') noise(at, 0.05, 0.22 * force, { freq: 420, pan: Math.round(beat * 2) % 2 ? 0.3 : -0.3 });
    if (kind === 'rope') { noise(at, 0.035, 0.4 * force, { type: 'highpass', freq: 3200 }); noise(at - 0.2, 0.2, 0.09 * force, { freq: 600, to: 1800, swell: true }); }
    if (kind === 'push' || kind === 'squat') noise(at + 0.04, 0.3, 0.13 * force, { freq: 1300, to: 600, q: 1.2 });
    if (kind === 'thud') { tone(at, 95, 0.5, 1, { type: 'sine', fall: 38, over: 0.16, send: 0.3 }); noise(at, 0.22, 0.5, { type: 'lowpass', freq: 700, to: 120, send: 0.5 }); tone(at + 0.45, 80, 0.3, 0.45, { type: 'sine', fall: 40, over: 0.1 }); }
  }
}

/** The last thing before the speakers: it holds the loud down. */
export function createPress(ctx, to) {
  const master = ctx.createGain(), press = ctx.createDynamicsCompressor(); master.gain.value = 0.48; press.threshold.value = -14; press.ratio.value = 4; press.attack.value = 0.004; press.release.value = 0.14;
  master.connect(press).connect(to); return master;
}
/** `seconds` of it, an AudioBuffer: made a few seconds at a time, since one great score of thousands of notes would take a browser minutes. */
export async function renderSound(score, rate, seconds, music) {
  const SECOND = 60 / BPM, PIECE = 4, RING = 6;
  const all = await Promise.all(Array.from({ length: Math.ceil(seconds / PIECE) }, (_, i) => { const ctx = new OfflineAudioContext(2, (PIECE + RING) * rate, rate); perform(createDesk(ctx, ctx.destination), score, (i * PIECE) / SECOND, ((i + 1) * PIECE) / SECOND, (beat) => beat * SECOND - i * PIECE, SECOND, music); return ctx.startRendering(); }));
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), master = createPress(ctx, ctx.destination);
  all.forEach((buffer, i) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(master); s.start(i * PIECE); });
  return ctx.startRendering();
}
