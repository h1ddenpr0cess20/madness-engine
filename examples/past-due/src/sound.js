/** The music and the blows, made from nothing: a caper on a plucked bass, brass, and a noise for everything in the score that lands. It is made once, whole. */
import { EVENTS, hash, LENGTH, SCENES, SECOND, SECONDS } from './score.js';

const note = (n) => 440 * 2 ** ((n - 69) / 12);
// A bar each, in D minor: [bass, the rest]. The last of them wants to go home, and is not let.
const Dm = [38, [62, 65, 69]], Bb = [34, [62, 65, 70]], Gm = [31, [62, 67, 70]], A7 = [33, [61, 64, 67]], ROUND = [Dm, Dm, Bb, A7, Dm, Gm, Bb, A7];
/** The bass by eighths, from its chord's note; and the tune, two bars of it: [beat, note, beats]. */
const WALK = [0, null, 0, 3, null, 5, 6, 7], RUN = [0, 0, 12, 0, 3, 0, 5, 6];
const TUNE = [[0, 74, 0.75], [0.75, 77, 0.75], [1.5, 80, 1], [2.5, 79, 0.5], [3, 77, 0.5], [3.5, 74, 1.4], [5.5, 73, 0.5], [6, 74, 1.6]];
const RIDE = { guns: 1, cutup: 1, over: 0.8, ladder: 0.8, brawl: 1, bills: 0.7, barrel: 0.9, seal: 1, frenzy: 1.1 };

/** Everything from beat `a` up to `b`, on `ctx`, whose own clock starts at `a`. */
function perform(ctx, a, b) {
  const { sampleRate: rate } = ctx, room = ctx.createConvolver(), wet = ctx.createGain(), tail = ctx.createBuffer(2, rate * 2, rate), hiss = ctx.createBuffer(1, rate * 2, rate), when = (beat) => (beat - a) * SECOND, mine = (beat) => beat >= a - 1e-9 && beat < b - 1e-9;
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (hash(i * 0.731 + c * 91) * 2 - 1) * Math.exp(-i / rate / 0.42); }
  const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = hash(i * 1.37 + 5) * 2 - 1;
  room.buffer = tail; wet.gain.value = 0.16; room.connect(wet).connect(ctx.destination);
  function out(pan, send) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(ctx.destination); if (send) { const s = ctx.createGain(); s.gain.value = send; p.connect(s).connect(room); } return p; }
  /** `beat` says when; `late` moves it, in seconds. */
  function tone(beat, freq, long, level, { type = 'sawtooth', cut = 0, open = 0, q = 1, attack = 0.004, pan = 0, send = 0, fall = 0, detune = 0, over = 0.1, late = 0, hold = 0.35 } = {}) {
    if (!mine(beat)) return; const at = Math.max(0, when(beat) + late), o = ctx.createOscillator(), v = ctx.createGain(); let end = o;
    o.type = type; o.frequency.setValueAtTime(freq, at); o.detune.value = detune; if (fall) o.frequency.exponentialRampToValueAtTime(fall, at + over);
    v.gain.setValueAtTime(0.0001, at); v.gain.linearRampToValueAtTime(level, at + attack); v.gain.setValueAtTime(level, at + Math.max(attack, long * hold)); v.gain.exponentialRampToValueAtTime(0.0003, at + Math.max(long, attack * 1.5));
    if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut + open, at); f.frequency.exponentialRampToValueAtTime(cut, at + long * 0.6); o.connect(f); end = f; }
    end.connect(v).connect(out(pan, send)); o.start(at); o.stop(at + Math.max(long, attack * 1.5) + 0.03);
  }
  function noise(beat, long, level, { type = 'bandpass', freq = 1500, q = 0.8, to = 0, pan = 0, send = 0, swell = false, late = 0 } = {}) {
    if (!mine(beat)) return; const at = Math.max(0, when(beat) + late), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, at); if (to) f.frequency.exponentialRampToValueAtTime(to, at + long);
    if (swell) { v.gain.setValueAtTime(0.0004, at); v.gain.exponentialRampToValueAtTime(level, at + long * 0.97); v.gain.linearRampToValueAtTime(0, at + long); } else { v.gain.setValueAtTime(level, at); v.gain.exponentialRampToValueAtTime(0.0003, at + long); }
    s.connect(f).connect(v).connect(out(pan, send)); s.start(at, hash(beat * 3.7 + freq) * 1.5); s.stop(at + long + 0.03);
  }
  const kick = (x, k = 1) => { tone(x, 140, 0.26, 0.62 * k, { type: 'sine', fall: 47, over: 0.08 }); noise(x, 0.015, 0.18 * k, { freq: 3200 }); };
  const snare = (x, k = 1) => { noise(x, 0.17, 0.3 * k, { type: 'highpass', freq: 1300, send: 0.35 }); tone(x, 220, 0.12, 0.26 * k, { type: 'triangle', fall: 160, over: 0.05 }); };
  const snap = (x, k = 1) => { noise(x, 0.05, 0.4 * k, { freq: 2300, q: 3, send: 0.7 }); noise(x, 0.03, 0.2 * k, { freq: 1200, q: 2, late: -0.012 }); };
  const hat = (x, k = 1) => noise(x, 0.04, 0.085 * k, { type: 'highpass', freq: 8000, pan: 0.3 });
  const bass = (x, n, k = 1, long = 0.34) => { tone(x, note(n), long, 0.34 * k, { type: 'triangle', send: 0.06, hold: 0.1 }); tone(x, note(n), long * 0.7, 0.2 * k, { cut: 180, open: 1300, q: 3, hold: 0.1 }); };
  const brass = (x, n, beats, k = 1) => { for (const e of [-8, 0, 9]) tone(x, note(n), beats * SECOND, 0.055 * k, { cut: 700, open: 2600, attack: 0.022, detune: e, pan: e / 26, send: 0.4, hold: 0.6 }); };
  const bell = (x, n, long, k = 1, pan = 0) => { tone(x, note(n), long, 0.12 * k, { type: 'sine', pan, send: 0.7, hold: 0.02 }); tone(x, note(n) * 2.76, long * 0.4, 0.035 * k, { type: 'sine', pan, send: 0.7, hold: 0.02 }); };
  const pad = (x, notes, beats, k = 1) => notes.forEach((n, i) => { for (const e of [-6, 6]) tone(x, note(n), beats * SECOND, 0.03 * k, { cut: 420, open: 500, attack: 0.3, detune: e, pan: (i - 1) * 0.5, send: 0.5, hold: 0.7 }); });
  const coins = (x, n, k = 1) => { for (let i = 0; i < n; i++) tone(x, 2300 + 2900 * hash(x * 5 + i), 0.16, 0.042 * k * (1 - i / (n + 2)), { type: 'triangle', late: 0.03 + i * 0.035 + 0.02 * hash(i + x), pan: hash(i * 3 + x) * 1.4 - 0.7, send: 0.3, hold: 0.02 }); };

  for (const at of SCENES) for (let x = at.from, n = 0; x < at.to; x += 4, n++) {
    if (x >= b || x + 4 <= a) continue;
    const bar = x / 4, [low, chord] = ROUND[(bar + 2) % 8], ride = RIDE[at.name], last = x + 4 >= at.to;
    if (at.name === 'alone') { for (let i = 0; i < 4; i++) noise(x + i, 0.02, i % 2 ? 0.09 : 0.14, { freq: i % 2 ? 2600 : 3300, q: 6, send: 0.5 }); if (!n) pad(x, [38, 45, 50], 8, 1.6); if (n) [[0, 74], [0.75, 77], [1.5, 80]].forEach(([y, m]) => bell(x + y, m, 1.6, 0.9, 0.2)); }
    else if (at.name === 'eyes' || at.name === 'caller') { WALK.forEach((m, i) => m !== null && bass(x + i / 2, 38 + m, 0.85)); snap(x + 1); snap(x + 3); for (let i = 0; i < 4; i++) noise(x + i, 0.02, 0.08, { freq: 3300, q: 6 }); }
    else if (at.name === 'siege') { WALK.forEach((m, i) => m !== null && bass(x + i / 2, low + m, 0.95)); for (let i = 0; i < 16; i++) noise(x + i / 4, 0.06, (0.035 + 0.012 * (i % 4 === 0) + 0.006 * i) * (1 + n), { type: 'highpass', freq: 1700 }); pad(x, chord, 4, 1.2 + n); if (n) noise(x, 4 * SECOND, 0.17, { freq: 400, to: 6000, swell: true }); }
    else if (ride) {
      kick(x, ride); kick(x + 2, ride); kick(x + 2.5, 0.6 * ride); snare(x + 1, ride); snare(x + 3, ride); if (at.name === 'frenzy') for (const y of [0.5, 1.5, 3.5]) kick(x + y, 0.7);
      for (let i = 0; i < 8; i++) hat(x + i / 2, i % 2 ? 1 : 0.6); RUN.forEach((m, i) => bass(x + i / 2, low + (low < 34 ? 12 : 0) + m, 0.95, 0.24));
      if (at.name === 'guns') TUNE.filter(([y]) => y >= n * 4 && y < n * 4 + 4).forEach(([y, m, long]) => { brass(at.from + y, m, long, 1.15); brass(at.from + y, m - 12, long, 0.7); });
      else if (at.name === 'brawl' || at.name === 'seal') TUNE.filter(([y]) => y >= n * 4 && y < n * 4 + 4).forEach(([y, m, long]) => { brass(at.from + y, m + (at.name === 'seal' ? 2 : 0), long, 1); bell(at.from + y, m + (at.name === 'seal' ? 14 : 12), 0.6, 0.35); });
      else for (const y of [0, 1.5, 3]) chord.forEach((m) => brass(x + y, m + (at.name === 'frenzy' ? 2 : 0), 0.4, 0.75));
      if (at.name === 'frenzy') noise(x, 4 * SECOND, 0.2, { freq: 500, to: 8000, swell: true });
    } else if (at.name === 'tunnel') { kick(x, 0.8); kick(x + 2, 0.8); for (let i = 0; i < 16; i++) bell(x + i / 4, chord[i % 3] + 12 * (1 + (Math.floor(i / 3) % 2)), 0.35, 0.42, i % 2 ? 0.6 : -0.6); for (let i = 0; i < 4; i++) bass(x + i, low + 12 * (low < 34), 0.7, 0.45); pad(x, chord, 4, 1.6); }
    // His money has an anthem, on a music box.
    else if (at.name === 'money') { const [c, l] = n ? [[62, 67, 71], 43] : [[62, 66, 69], 38]; pad(x, c, 4, 1.8); bass(x, l, 0.8, 0.9); if (!n) bass(x + 2, 45, 0.7, 0.8); (n ? [[1, 83], [2, 81], [3, 79]] : [[0, 74], [1, 78], [1.5, 79], [2, 81], [3, 86]]).forEach(([y, m]) => bell(x + y, m, 1.1, 0.95)); }
    else if (at.name === 'hush') { for (const y of [0, 0.35]) kick(x + y, 0.4); }
    else if (at.name === 'blast' && !n) { for (const m of [38, 50, 57, 62, 65, 69, 74]) brass(x, m, 6.5, 0.9); bell(x, 86, 3, 0.7); }
    else if (at.name === 'after') { if (!n) noise(x, 3.8, 0.028, { freq: 500, to: 900, q: 1.5, pan: -0.3 }); if (!n) [[0, 74], [1, 77], [2.5, 80]].forEach(([y, m]) => bell(x + y, m, 1.8, 0.7, -0.2)); tone(x, 100, 4 * SECOND, 0.018, { type: 'sawtooth', cut: 260, hold: 0.95 }); }
    else if (at.name === 'dark' && !n) { tone(x, 100, 3 * SECOND, 0.014, { type: 'sawtooth', cut: 260, hold: 0.95 }); }
    if (last && at.name === 'over') noise(x + 2, 2 * SECOND, 0.1, { freq: 500, to: 5000, swell: true });
  }

  // What lands.
  for (const { beat, kind, force, i } of EVENTS) {
    if (!mine(beat)) continue;
    if (kind === 'shot') { noise(beat, 0.13, 0.4 * force, { freq: 1500, to: 380, send: 0.4 }); tone(beat, 420, 0.2, 0.3 * force, { type: 'square', fall: 70, over: 0.12, cut: 900, open: 2400 }); tone(beat, 120, 0.2, 0.42 * force, { type: 'sine', fall: 48, over: 0.1 }); coins(beat, 4, force); }
    if (kind === 'blow' || kind === 'kick' || kind === 'bat') { noise(beat, 0.11, 0.5 * force, { freq: kind === 'bat' ? 1600 : 760, to: 260, send: 0.25 }); noise(beat, 0.025, 0.3 * force, { type: 'highpass', freq: 2600 }); tone(beat, 180, 0.2, 0.5 * force, { type: 'sine', fall: 60, over: 0.08 }); coins(beat, kind === 'kick' ? 9 : 6, 1.2); }
    if (kind === 'step') { tone(beat, 92, 0.24, 0.5 * force, { type: 'sine', fall: 44, over: 0.1, pan: i % 2 ? 0.2 : -0.2 }); noise(beat, 0.12, 0.26 * force, { type: 'lowpass', freq: 600, to: 160, send: 0.4 }); }
    if (kind === 'thud') { tone(beat, 90, 0.5, 0.75 * force, { type: 'sine', fall: 38, over: 0.15, send: 0.3 }); noise(beat, 0.3, 0.45 * force, { freq: 500, to: 140, send: 0.4 }); coins(beat, 12, 1.2); }
    if (kind === 'stamp') { tone(beat, 120, 0.4, 0.95, { type: 'sine', fall: 42, over: 0.1, send: 0.25 }); noise(beat, 0.09, 0.55, { freq: 420, q: 0.6, send: 0.6 }); noise(beat, 0.02, 0.3, { type: 'highpass', freq: 2500 }); }
    if (kind === 'blast') { tone(beat, 115, 2.6, 0.95, { type: 'sine', fall: 28, over: 0.9 }); noise(beat, 1.9, 0.6, { type: 'lowpass', freq: 7000, to: 160, send: 0.8 }); coins(beat, 40, 1.5); }
    if (kind === 'off') { noise(beat, 0.04, 0.42, { freq: 1100, q: 2, send: 0.8 }); tone(beat, 110, 0.3, 0.36, { type: 'triangle', fall: 40, over: 0.25, send: 0.5 }); }
    // The till: the drawer, and its bell.
    if (kind === 'ring') { noise(beat, 0.05, 0.4, { freq: 2100, q: 1.5, late: -0.11 }); for (const [m, k] of [[93, 1.5], [100, 1.1], [105, 0.6]]) bell(beat, m, 1.35, k); coins(beat, 6, 0.7); }
  }
}

/** All of it, an AudioBuffer: a few seconds at a time and then put together, which a browser is quicker at than at one great score. */
export async function renderSound(rate) {
  const PIECE = 8, RING = 3.5;
  const all = await Promise.all(Array.from({ length: Math.ceil(LENGTH / PIECE) }, (_, i) => { const ctx = new OfflineAudioContext(2, Math.ceil((PIECE * SECOND + RING) * rate), rate); perform(ctx, i * PIECE, Math.min(LENGTH, (i + 1) * PIECE)); return ctx.startRendering(); }));
  const ctx = new OfflineAudioContext(2, Math.ceil(SECONDS * rate), rate), master = ctx.createGain(), press = ctx.createDynamicsCompressor(), end = ctx.createGain();
  master.gain.value = 0.62; press.threshold.value = -13; press.ratio.value = 4; press.attack.value = 0.004; press.release.value = 0.14; master.connect(press).connect(end).connect(ctx.destination);
  end.gain.value = 0.8; end.gain.setValueAtTime(0.8, SECONDS - 0.5); end.gain.linearRampToValueAtTime(0, SECONDS - 0.02);
  all.forEach((buffer, i) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(master); s.start(i * PIECE * SECOND); });
  return ctx.startRendering();
}
