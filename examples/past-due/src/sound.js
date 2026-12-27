/** The music and the blows, made from nothing: a bass, brass, drums, and a noise for everything in the score that lands. */
import { FIRST, roundOf, STYLES } from './music.js';
import { BEATS, hash, isFight, SECOND as FILM } from './score.js';

const note = (n) => 440 * 2 ** ((n - 69) / 12);
/** The bass by eighths, while they are only turning up. */
const WALK = [0, null, 0, 3, null, 5, 6, 7];

/** What everything is played through: a room, and a hiss to cut the noises from. */
export function createDesk(ctx, to) {
  const { sampleRate: rate } = ctx, room = ctx.createConvolver(), wet = ctx.createGain(), tail = ctx.createBuffer(2, rate * 2, rate), hiss = ctx.createBuffer(1, rate * 2, rate);
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (hash(i * 0.731 + c * 91) * 2 - 1) * Math.exp(-i / rate / 0.42); }
  const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = hash(i * 1.37 + 5) * 2 - 1;
  room.buffer = tail; wet.gain.value = 0.16; room.connect(wet).connect(to);
  return { ctx, master: to, room, hiss };
}

/** Strikes everything in `score` from beat `a` up to `b`: each thing once, if it is called for one stretch after another. `when(beat)` is on the desk's own clock, `SECOND` a beat's length there, `music` one of music.js's styles. */
export function perform({ ctx, master, room, hiss }, score, a, b, when, SECOND, music = FIRST) {
  // (Whatever is `late`, or early, belongs to the beat it was called for.)
  const start = when(a) - 1e-6, end = when(b) - 1e-6, mine = (at) => at >= start && at < end, soon = (at) => Math.max(at, ctx.currentTime);
  function out(pan, send) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(master); if (send) { const s = ctx.createGain(); s.gain.value = send; p.connect(s).connect(room); } return p; }
  function tone(time, freq, long, level, { type = 'sawtooth', cut = 0, open = 0, q = 1, attack = 0.004, pan = 0, send = 0, fall = 0, detune = 0, over = 0.1, late = 0, hold = 0.35 } = {}) {
    if (!mine(time)) return; const at = soon(time + late), o = ctx.createOscillator(), v = ctx.createGain(); let last = o; long = Math.max(long, attack * 1.5);
    o.type = type; o.frequency.setValueAtTime(freq, at); o.detune.value = detune; if (fall) o.frequency.exponentialRampToValueAtTime(fall, at + over);
    v.gain.setValueAtTime(0.0001, at); v.gain.linearRampToValueAtTime(level, at + attack); v.gain.setValueAtTime(level, at + Math.max(attack, long * hold)); v.gain.exponentialRampToValueAtTime(0.0003, at + long);
    if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut + open, at); f.frequency.exponentialRampToValueAtTime(cut, at + long * 0.6); o.connect(f); last = f; }
    last.connect(v).connect(out(pan, send)); o.start(at); o.stop(at + long + 0.03);
  }
  function noise(time, long, level, { type = 'bandpass', freq = 1500, q = 0.8, to = 0, pan = 0, send = 0, swell = false, late = 0 } = {}) {
    if (!mine(time)) return; const at = soon(time + late), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, at); if (to) f.frequency.exponentialRampToValueAtTime(to, at + long);
    if (swell) { v.gain.setValueAtTime(0.0004, at); v.gain.exponentialRampToValueAtTime(level, at + long * 0.97); v.gain.linearRampToValueAtTime(0, at + long); } else { v.gain.setValueAtTime(level, at); v.gain.exponentialRampToValueAtTime(0.0003, at + long); }
    s.connect(f).connect(v).connect(out(pan, send)); s.start(at, hash(time * 3.7 + freq) * 1.5); s.stop(at + long + 0.03);
  }
  // By the beat, from here on.
  const kick = (x, k = 1) => { tone(when(x), 140, 0.26, 0.62 * k, { type: 'sine', fall: 47, over: 0.08 }); noise(when(x), 0.015, 0.18 * k, { freq: 3200 }); };
  const snare = (x, k = 1) => { noise(when(x), 0.17, 0.3 * k, { type: 'highpass', freq: 1300, send: 0.35 }); tone(when(x), 220, 0.12, 0.26 * k, { type: 'triangle', fall: 160, over: 0.05 }); };
  const snap = (x, k = 1) => { noise(when(x), 0.05, 0.4 * k, { freq: 2300, q: 3, send: 0.7 }); };
  const hat = (x, k = 1) => noise(when(x), 0.04, 0.085 * k, { type: 'highpass', freq: 8000, pan: 0.3 });
  const bass = (x, n, k = 1, long = 0.34) => { tone(when(x), note(n), long, 0.34 * k, { type: 'triangle', send: 0.06, hold: 0.1 }); tone(when(x), note(n), long * 0.7, 0.2 * k, { cut: 180, open: 1300, q: 3, hold: 0.1 }); };
  const brass = (x, n, beats, k = 1) => { for (const e of [-8, 0, 9]) tone(when(x), note(n), beats * SECOND, 0.055 * k, { cut: 700, open: 2600, attack: 0.022, detune: e, pan: e / 26, send: 0.4, hold: 0.6 }); };
  const bell = (x, n, long, k = 1, pan = 0) => { tone(when(x), note(n), long, 0.12 * k, { type: 'sine', pan, send: 0.7, hold: 0.02 }); tone(when(x), note(n) * 2.76, long * 0.4, 0.035 * k, { type: 'sine', pan, send: 0.7, hold: 0.02 }); };
  const pad = (x, notes, beats, k = 1) => notes.forEach((n, i) => { for (const e of [-6, 6]) tone(when(x), note(n), beats * SECOND, 0.03 * k, { cut: 420, open: 500, attack: 0.3, detune: e, pan: (i - 1) * 0.5, send: 0.5, hold: 0.7 }); });
  const coins = (x, n, k = 1) => { for (let i = 0; i < n; i++) tone(when(x), 2300 + 2900 * hash(x * 5 + i), 0.16, 0.042 * k * (1 - i / (n + 2)), { type: 'triangle', late: 0.03 + i * 0.035 + 0.02 * hash(i + x), pan: hash(i * 3 + x) * 1.4 - 0.7, send: 0.3, hold: 0.02 }); };
  const kit = { when, SECOND, note, tone, noise, kick, snare, hat, bass, brass, bell };

  if (music !== 'none') for (let bar = Math.max(0, Math.floor(a / BEATS)); bar * BEATS < b; bar++) {
    const x = bar * BEATS, at = score.sceneAt(x), { wave, name, phase } = at, n = Math.round((x - wave.from) / BEATS), i = Math.floor((x - at.from) / BEATS), up = wave.key, chords = roundOf(wave.song, n), [low, chord] = [chords[0] + up, chords[1].map((m) => m + up)], dice = (q) => hash(wave.seed + n * 3.1 + q * 17.3), next = score.sceneAt(x + BEATS).name, style = STYLES.get(music) ?? STYLES.get(FIRST);
    if (isFight(name) || name === 'ladder') { style(kit, { b: x, n, song: wave.song, up, full: phase > 1 || name === 'ladder', phase, dice, chords }); if (next === 'hush') noise(when(x), 4 * SECOND, 0.16, { freq: 500, to: 7000, swell: true }); }
    else if (name === 'alone') { for (let j = 0; j < 4; j++) noise(when(x + j), 0.02, j % 2 ? 0.09 : 0.14, { freq: j % 2 ? 2600 : 3300, q: 6, send: 0.5 }); if (!i) pad(x, [38, 45, 50].map((m) => m + up), 8, 1.6); else [[0, 74], [0.75, 77], [1.5, 80]].forEach(([y, m]) => bell(x + y, m + up, 1.6, 0.9, 0.2)); }
    else if (name === 'eyes' || name === 'caller') { WALK.forEach((m, j) => m !== null && bass(x + j / 2, 38 + up + m, 0.85)); snap(x + 1); snap(x + 3); for (let j = 0; j < 4; j++) noise(when(x + j), 0.02, 0.08, { freq: 3300, q: 6 }); }
    else if (name === 'siege') { WALK.forEach((m, j) => m !== null && bass(x + j / 2, (low < 34 ? low + 12 : low) + m, 0.95)); for (let j = 0; j < 16; j++) noise(when(x + j / 4), 0.06, (0.035 + 0.012 * (j % 4 === 0) + 0.006 * j) * (1 + i), { type: 'highpass', freq: 1700 }); pad(x, chord, 4, 1.2 + i); if (i) noise(when(x), 4 * SECOND, 0.17, { freq: 400, to: 6000, swell: true }); }
    // His money has an anthem, on a music box.
    else if (name === 'money') { const [c, l] = i ? [[62, 67, 71], 43] : [[62, 66, 69], 38]; pad(x, c.map((m) => m + up), 4, 1.8); bass(x, l + up, 0.8, 0.9); if (!i) bass(x + 2, 45 + up, 0.7, 0.8); (i ? [[1, 83], [2, 81], [3, 79]] : [[0, 74], [1, 78], [1.5, 79], [2, 81], [3, 86]]).forEach(([y, m]) => bell(x + y, m + up, 1.1, 0.95)); }
    else if (name === 'hush') for (const y of [0, 0.35]) kick(x + y, 0.4);
    else if (name === 'after' || name === 'dark') { if (name === 'after' && !i) { noise(when(x), 3.8, 0.028, { freq: 500, to: 900, q: 1.5, pan: -0.3 }); [[0, 74], [1, 77], [2.5, 80]].forEach(([y, m]) => bell(x + y, m + up, 1.8, 0.7, -0.2)); } if (name === 'after' || !i) tone(when(x), 100, (name === 'after' ? 4 : 3) * SECOND, 0.018, { cut: 260, hold: 0.95 }); else snap(x + 3, 0.6); }
  }

  // What lands.
  for (const { beat, kind, force, i, scene } of score.near((a + b) / 2, (b - a) / 2 + 0.01)) {
    const at = when(beat); if (!mine(at)) continue;
    if (kind === 'shot') { noise(at, 0.13, 0.4 * force, { freq: 1500, to: 380, send: 0.4 }); tone(at, 420, 0.2, 0.3 * force, { type: 'square', fall: 70, over: 0.12, cut: 900, open: 2400 }); tone(at, 120, 0.2, 0.42 * force, { type: 'sine', fall: 48, over: 0.1 }); coins(beat, 4, force); }
    if (kind === 'blow' || kind === 'kick' || kind === 'bat') { noise(at, 0.11, 0.5 * force, { freq: kind === 'bat' ? 1600 : 760, to: 260, send: 0.25 }); noise(at, 0.025, 0.3 * force, { type: 'highpass', freq: 2600 }); tone(at, 180, 0.2, 0.5 * force, { type: 'sine', fall: 60, over: 0.08 }); coins(beat, kind === 'kick' ? 9 : 6, 1.2); }
    if (kind === 'step') { tone(at, 92, 0.24, 0.5 * force, { type: 'sine', fall: 44, over: 0.1, pan: i % 2 ? 0.2 : -0.2 }); noise(at, 0.12, 0.26 * force, { type: 'lowpass', freq: 600, to: 160, send: 0.4 }); }
    if (kind === 'thud') { tone(at, 90, 0.5, 0.75 * force, { type: 'sine', fall: 38, over: 0.15, send: 0.3 }); noise(at, 0.3, 0.45 * force, { freq: 500, to: 140, send: 0.4 }); coins(beat, 12, 1.2); }
    if (kind === 'stamp') { tone(at, 120, 0.4, 0.95, { type: 'sine', fall: 42, over: 0.1, send: 0.25 }); noise(at, 0.09, 0.55, { freq: 420, q: 0.6, send: 0.6 }); noise(at, 0.02, 0.3, { type: 'highpass', freq: 2500 }); }
    if (kind === 'blast') { tone(at, 115, 2.6, 0.95, { type: 'sine', fall: 28, over: 0.9 }); noise(at, 1.9, 0.6, { type: 'lowpass', freq: 7000, to: 160, send: 0.8 }); coins(beat, 40, 1.5); if (music !== 'none') { for (const m of [38, 50, 57, 62, 65, 69, 74]) brass(beat, m + scene.wave.key, 5.5, 0.9); bell(beat, 86 + scene.wave.key, 3, 0.7); } }
    if (kind === 'off') { noise(at, 0.04, 0.42, { freq: 1100, q: 2, send: 0.8 }); tone(at, 110, 0.3, 0.36, { type: 'triangle', fall: 40, over: 0.25, send: 0.5 }); }
    // The till: the drawer, and its bell.
    if (kind === 'ring') { noise(at, 0.05, 0.4, { freq: 2100, q: 1.5 }); for (const [m, k] of [[93, 1.5], [100, 1.1], [105, 0.6]]) bell(beat, m, 1.35, k); coins(beat, 6, 0.7); }
  }
}

/** The last thing before the speakers: it holds the loud down. */
export function createPress(ctx, to) {
  const master = ctx.createGain(), press = ctx.createDynamicsCompressor(), end = ctx.createGain(); master.gain.value = 0.62; end.gain.value = 0.8; press.threshold.value = -13; press.ratio.value = 4; press.attack.value = 0.004; press.release.value = 0.14;
  master.connect(press).connect(end).connect(to); return master;
}
/** `seconds` of it, an AudioBuffer: made a few seconds at a time, which a browser is quicker at than at one great score. */
export async function renderSound(score, rate, seconds, music) {
  const PIECE = 4, RING = 3.5;
  const all = await Promise.all(Array.from({ length: Math.ceil(seconds / PIECE) }, (_, i) => { const ctx = new OfflineAudioContext(2, Math.ceil((PIECE + RING) * rate), rate); perform(createDesk(ctx, ctx.destination), score, (i * PIECE) / FILM, ((i + 1) * PIECE) / FILM, (beat) => beat * FILM - i * PIECE, FILM, music); return ctx.startRendering(); }));
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), fade = ctx.createGain(), master = createPress(ctx, fade); fade.connect(ctx.destination); fade.gain.setValueAtTime(1, Math.max(0, seconds - 0.5)); fade.gain.linearRampToValueAtTime(0, seconds - 0.02);
  all.forEach((buffer, i) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(master); s.start(i * PIECE); });
  return ctx.startRendering();
}
