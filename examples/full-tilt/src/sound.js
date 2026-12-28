/**
 * The band and the road, made from nothing. The band is big drums, a fast kit, a bass and two guitars through a bad amplifier, and something plucked over the top; the road is
 * two V-twins, two swords, and whatever falls off. All of it is struck from the score.
 */
import { hash } from './montage.js';
import { BEATS, SECOND } from './score.js';

const note = (n) => 440 * 2 ** ((n - 69) / 12);
/** The riffs, in E: a round of four bars each, [root by bar], and by sixteenths: 0 the root, a number that many steps above it, null nothing, '.' the string held down. */
const RIFFS = [
  { roots: [28, 28, 31, 29], riff: [[0, '.', '.', 0, '.', '.', 0, '.', 0, '.', '.', 3, '.', 0, 5, 3], [0, '.', '.', 0, '.', '.', 0, '.', 0, '.', 6, '.', 5, '.', 3, '.']] },
  { roots: [28, 29, 28, 35], riff: [[0, null, '.', '.', 0, null, '.', '.', 0, null, 1, null, 0, '.', '.', '.'], [0, '.', '.', '.', 0, '.', '.', '.', 7, null, 5, null, 3, null, 1, null]] },
  { roots: [28, 36, 33, 35], riff: [[0, '.', 0, '.', '.', 0, '.', '.', 0, '.', 0, '.', '.', 0, '.', '.'], [0, '.', 0, '.', '.', 0, '.', '.', 10, '.', 7, '.', 5, '.', 3, '.']] },
];
/** What is plucked, two bars of sixteenths, in the scale that has no thirds in it to be sure of (E F A B C). */
const PLUCKS = [
  [[0, 76], [2, 77], [3, 76], [6, 72], [8, 71], [11, 72], [12, 71], [14, 69], [16, 76], [18, 77], [19, 81], [22, 77], [24, 76], [27, 72], [28, 71], [30, 72]],
  [[0, 71], [1, 72], [2, 76], [6, 77], [8, 76], [10, 72], [12, 71], [16, 71], [17, 72], [18, 76], [22, 81], [24, 83], [26, 81], [28, 77], [30, 76]],
  [[0, 88], [3, 84], [6, 83], [8, 81], [11, 77], [14, 76], [16, 77], [19, 81], [22, 83], [24, 84], [28, 83], [30, 81]],
];

/** What everything is played through: a room, an amplifier, a hiss to cut the noises from. */
export function createDesk(ctx, to) {
  const { sampleRate: rate } = ctx, gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; }, filter = (type, f, q = 0.7, by = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = by; return n; };
  const room = ctx.createConvolver(), wet = gain(0.24), tail = ctx.createBuffer(2, rate * 2.4, rate), hiss = ctx.createBuffer(1, rate * 2, rate);
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); let was = 0; for (let i = 0; i < d.length; i++) { was += (hash(i * 0.731 + c * 91) * 2 - 1 - was) * 0.5; d[i] = was * 1.6 * Math.exp(-i / rate / 0.55); } }
  const h = hiss.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = hash(i * 1.37 + 5) * 2 - 1;
  room.buffer = tail; room.connect(wet).connect(to);
  const bent = (k) => { const c = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const x = (i / 1023.5 - 1) * k; c[i] = Math.tanh(x + 0.12 * k * 0.2) - Math.tanh(0.024 * k); } const w = ctx.createWaveShaper(); w.curve = c; w.oversample = '2x'; return w; };
  // The guitars: driven hard, then only what a paper cone lets through. The engines have a smaller one.
  const band = gain(1), duck = gain(1), amps = [-0.75, 0.75].map((pan) => { const into = gain(1.5), p = ctx.createStereoPanner(); p.pan.value = pan; into.connect(filter('highpass', 90)).connect(bent(7)).connect(filter('peaking', 1900, 0.8, 5)).connect(filter('lowpass', 4300, 0.8)).connect(filter('highpass', 110)).connect(gain(0.34)).connect(p).connect(duck); return into; });
  duck.connect(band); band.connect(to); const send = gain(0.10); band.connect(send).connect(room); const pipes = gain(1); pipes.connect(bent(3)).connect(filter('lowpass', 2100, 0.8)).connect(gain(0.30)).connect(to);
  return { ctx, master: to, room, hiss, band, duck, amps, pipes };
}

/** Plays everything in `score` from beat `a` up to `b`: each thing once, if it is called for one stretch after another. `when(beat)` is on the desk's own clock. */
export function perform({ ctx, master, room, hiss, band, duck, amps, pipes }, score, a, b, when) {
  const start = when(a), end = when(b), mine = (at) => at >= start && at < end, soon = (at) => Math.max(at, ctx.currentTime);
  function out(to, pan, send) { if (!pan && !send) return to; const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(to); if (send) { const s = ctx.createGain(); s.gain.value = send; p.connect(s).connect(room); } return p; }
  function tone(at, freq, long, level, { type = 'sine', attack = 0.003, gate = 0, cut = 0, open = 0, q = 0.8, fall = 0, over = 0.1, detune = 0, pan = 0, send = 0, to = master, wobble = 0, hold = false } = {}) {
    if (!mine(at)) return; at = soon(at);
    const o = ctx.createOscillator(), v = ctx.createGain(), stop = gate ? Math.min(gate, long) : long; o.type = type; o.frequency.setValueAtTime(freq, at); o.detune.value = detune; if (fall) o.frequency.exponentialRampToValueAtTime(fall, at + over);
    v.gain.setValueAtTime(0.0001, at); v.gain.linearRampToValueAtTime(level, at + attack); if (hold) v.gain.setValueAtTime(level, at + Math.max(attack, stop - 0.05)); else v.gain.setTargetAtTime(0, at + attack, long / 3.2); v.gain.setTargetAtTime(0, at + stop, hold ? 0.03 : 0.008);
    let last = o; if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut + open, at); f.frequency.exponentialRampToValueAtTime(cut, at + long * 0.5); o.connect(f); last = f; }
    if (wobble) { const m = ctx.createOscillator(), d = ctx.createGain(); m.frequency.value = wobble; d.gain.value = freq * 0.05; m.connect(d).connect(o.frequency); m.start(at); m.stop(at + stop + 0.2); }
    last.connect(v).connect(out(to, pan, send)); o.start(at); o.stop(at + stop + 0.15);
  }
  function noise(at, long, level, { type = 'bandpass', freq = 1500, q = 0.8, fall = 0, pan = 0, send = 0, swell = 0, to = master } = {}) {
    if (!mine(at)) return; const pick = hash(at * 7.7) * 1.5; at = soon(at);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, at); if (fall) f.frequency.exponentialRampToValueAtTime(fall, at + long);
    if (swell) { v.gain.setValueAtTime(0.0002, at); v.gain.exponentialRampToValueAtTime(level, at + long * swell); v.gain.linearRampToValueAtTime(0, at + long); } else { v.gain.setValueAtTime(level, at); v.gain.exponentialRampToValueAtTime(0.0004, at + long); }
    s.connect(f).connect(v).connect(out(to, pan, send)); s.start(at, pick); s.stop(at + long + 0.02);
  }

  // ——— The kit.
  const kick = (at, k = 1) => { tone(at, 170, 0.26, 0.62 * k, { fall: 48, over: 0.06, attack: 0.001 }); noise(at, 0.016, 0.55 * k, { freq: 3600 }); if (mine(at)) { const t = soon(at); duck.gain.setTargetAtTime(1 - 0.35 * k, t, 0.004); duck.gain.setTargetAtTime(1, t + 0.05, 0.05); } };
  const snare = (at, k = 1) => { noise(at, 0.19, 0.62 * k, { type: 'highpass', freq: 1500, send: 0.5 * k }); noise(at, 0.05, 0.30 * k, { freq: 900 }); tone(at, 260, 0.13, 0.38 * k, { type: 'triangle', fall: 170, over: 0.05 }); };
  const hat = (at, k = 1, long = 0.035) => noise(at, long, 0.26 * k, { type: 'highpass', freq: 7400, pan: 0.3 });
  const crash = (at, k = 1) => { noise(at, 1.7, 0.38 * k, { type: 'highpass', freq: 4600, pan: -0.3, send: 0.3 }); noise(at, 0.7, 0.20 * k, { freq: 3400, q: 0.5, pan: 0.2 }); };
  const taiko = (at, k = 1, n = 40) => { tone(at, note(n) * 1.6, 0.62, 0.55 * k, { fall: note(n), over: 0.07, attack: 0.002, send: 0.5 }); tone(at, note(n) * 2.7, 0.16, 0.30 * k, { type: 'triangle', fall: note(n) * 1.9, over: 0.08, send: 0.4 }); noise(at, 0.06, 0.55 * k, { freq: 1100, q: 0.7, send: 0.5 }); };
  // ——— The strings. A chord is its root and its fifth, once in each amplifier; `held` under the hand it is only a thud.
  const chug = (at, n, long, held) => { for (const [i, amp] of amps.entries()) { const d = i ? 7 : -6; for (const [q, v] of [[0, 0.30], [7, 0.24], [12, 0.13]]) tone(at + i * 0.004, note(n + 12 + q), held ? 0.09 : long * 1.5, v * (held ? 0.85 : 1), { type: 'sawtooth', gate: held ? 0.075 : long, detune: d + q * 0.4, cut: held ? 480 : 2600, open: held ? 700 : 1200, to: amp }); } };
  const bass = (at, n, long, k = 1) => { tone(at, note(n), long * 1.6, 0.24 * k, { gate: long, to: duck }); tone(at, note(n + 12), long * 1.3, 0.22 * k, { type: 'sawtooth', gate: long, cut: 520, open: 2200, q: 2, to: duck }); };
  const pluck = (at, n, k = 1) => { noise(at, 0.018, 0.42 * k, { freq: 2700, q: 1.2, pan: 0.1, send: 0.3 }); tone(at, note(n) * 1.012, 0.42, 0.27 * k, { type: 'sawtooth', fall: note(n), over: 0.03, cut: 1100, open: 5200, q: 3, pan: 0.1, send: 0.45, to: band }); tone(at, note(n) * 2.003, 0.16, 0.11 * k, { type: 'square', cut: 3000, pan: 0.1, send: 0.3, to: band }); };

  // One bar at a time, whatever the scene calls for.
  for (let bar = Math.max(0, Math.floor(a / BEATS) - 1); bar <= Math.floor((b + 1) / BEATS); bar++) {
    const B = bar * BEATS, scene = score.sceneAt(B), { tilt, band: how, name } = scene, n = (B - tilt.from) / BEATS, { roots, riff } = RIFFS[tilt.song], root = roots[n % 4] + tilt.key, up = tilt.key, s16 = (i) => when(B + i / 4), dice = (i) => hash(tilt.from * 0.7 + n * 3.1 + i * 17.3), last = B + BEATS >= scene.to, next = last ? score.sceneAt(scene.to).band : how;
    if (how === 0) { if (!/^(silence|ash|shield|bar)$/.test(name)) for (const q of [28, 35]) tone(when(B), note(q + up), 4.6 * SECOND, 0.10, { type: 'sawtooth', attack: 0.5, cut: 130, open: 60, hold: true, gate: 4 * SECOND, send: 0.4 }); continue; }
    if (how === 1) { for (const [i, k, q] of [[0, 1, 38], [3, 0.5, 43], [6, 0.8, 38], [8, 1, 38], [11, 0.5, 43], [12, 0.8, 41], [14, 0.8, 43]]) taiko(s16(i), k * 0.9, q); for (const q of [28, 34]) tone(when(B), note(q + up), 4 * SECOND, 0.12, { type: 'sawtooth', attack: 0.05, cut: 210, open: 200, hold: true }); for (const [i, q] of [[0, 76], [1, 77], [2, 76], [10, 71], [12, 72]]) if (n % 2) pluck(s16(i), q + up, 0.8); if (next > 1) noise(when(B + 2), 2 * SECOND, 0.20, { freq: 700, fall: 6000, swell: 0.98 }); continue; }
    if (how === 4 || how === 5) { if (how === 5 && scene.from === B && name === 'clash') { chug(when(B), 28 + up, 7.5 * SECOND, false); bass(when(B), 28 + up, 7 * SECOND, 1); crash(when(B), 1.4); for (const q of [38, 33, 28]) taiko(when(B), 1.1, q); } if (name === 'orbit') { for (const [i, q] of [[0, 76], [3, 77], [6, 76], [8, 72], [11, 71], [14, 69]]) pluck(s16(i), q + up + (n % 2 ? 12 : 0), 0.9); for (const i of last ? [0, 4, 8, 10, 12, 13, 14, 15] : [0, 8]) taiko(s16(i), last ? 0.5 + i / 24 : 0.7, 38 + (i % 3)); } continue; }
    // The riff, and all of them on it.
    const full = how === 3, fill = last && next !== how, R = riff[n % 2]; if (scene.from === B) crash(when(B), full ? 1 : 0.7);
    R.forEach((x, i) => { if (x === null) return; const held = x === '.', to = R.findIndex((y, j) => j > i && y !== null); chug(s16(i), root + (held ? 0 : x), ((to < 0 ? 16 : to) - i) * SECOND * 0.24, held); });
    for (let i = 0; i < 16; i += full ? 1 : 2) { const x = R[i], q = root + (typeof x === 'number' ? x : 0); if (full ? i % 4 !== 1 : true) bass(s16(i), q, SECOND * (full ? 0.22 : 0.44), i % 4 ? 0.8 : 1); }
    if (full) { for (const i of [0, 2, 3, 6, 8, 10, 11, 14]) if (!fill || i < 8) kick(s16(i), i % 4 ? 0.8 : 1); for (const i of [4, 12]) if (!fill || i < 8) snare(s16(i)); for (const i of [7, 9, 15]) if (dice(i) < 0.5 && !fill) snare(s16(i), 0.22); for (let i = 0; i < 16; i += 2) hat(s16(i), i % 4 ? 0.7 : 1, i % 8 === 6 ? 0.16 : 0.04); } else { for (const i of [0, 6, 8, 11]) kick(s16(i), i % 8 ? 0.8 : 1); for (const i of [4, 12]) snare(s16(i), 0.9); for (let i = 0; i < 16; i += 2) hat(s16(i), 0.7); }
    if (fill) for (let i = 8; i < 16; i++) { snare(s16(i), 0.4 + (i - 8) * 0.07); taiko(s16(i), 0.5, 45 - (i - 8)); } else for (const i of [0, 8]) taiko(s16(i), 0.55, 33);
    if (full) for (const [i, q] of PLUCKS[(tilt.song + (n % 4 > 1 ? 1 : 0)) % 3]) if (Math.floor(i / 16) === n % 2) pluck(s16(i % 16), q + up);
  }

  // ——— The road.
  for (const { beat, kind, force: k, scene } of score.near((a + b) / 2, (b - a) / 2 + 9)) {
    const at = when(beat), d = (i) => hash(beat * 3.3 + i * 1.9), left = (scene.to - beat) * SECOND, side = /^(other|bar)$/.test(scene.name) ? 1 : -1;
    // (A V-twin fires twice and then waits: po-ta, to, po-ta, to.)
    if (kind === 'idle') { const pitch = side > 0 ? 1.22 : 1; for (const [x, v] of [[0, 1], [0.44, 0.82]]) { tone(at + x * SECOND, 92 * pitch, 0.13, 0.42 * k * v, { fall: 46 * pitch, over: 0.05, attack: 0.002, pan: side * 0.25, send: 0.12 }); noise(at + x * SECOND, 0.075, 0.26 * k * v, { type: 'lowpass', freq: 520 * pitch, fall: 160, pan: side * 0.25, send: 0.15 }); } }
    if (kind === 'rev' || kind === 'launch') { const long = kind === 'launch' ? 1.1 : 0.62; for (const [m, v] of [[1, 0.5], [1.5, 0.28], [2.01, 0.2]]) tone(at, 48 * m, long, v * k, { type: 'sawtooth', fall: (kind === 'launch' ? 150 : 118) * m, over: long * 0.45, attack: 0.02, hold: true, wobble: 19, to: pipes }); noise(at, long, 0.12 * k, { type: 'lowpass', freq: 500, fall: 1700 }); }
    if (kind === 'launch') { noise(at, 0.85, 0.16, { freq: 2300, fall: 1500, q: 5, send: 0.3 }); noise(at, 0.8, 0.09, { freq: 3400, fall: 2500, q: 8 }); tone(at, 70, 0.6, 0.55, { fall: 32, over: 0.3 }); }
    // The throttle held open: up through three gears (`k` of the riders in it).
    if (kind === 'roar') { const long = Math.min(left, 3.2), gears = Math.max(1, Math.round(long / 1.07)); for (let i = 0; i < gears; i++) for (const [m, v] of [[1, 0.30], [2.02, 0.15], [3, 0.07]]) for (let w = 0; w < k; w++) tone(at + (i * long) / gears, (72 + i * 12) * m * (w ? 1.19 : 1), long / gears, v, { type: 'sawtooth', fall: (128 + i * 16) * m * (w ? 1.19 : 1), over: long / gears, attack: 0.03, hold: true, wobble: 27 + w * 6, to: pipes }); noise(at, long, 0.05, { freq: 900, fall: 2600, q: 0.4, swell: 0.9 }); }
    if (kind === 'taiko') taiko(at, k, 36);
    if (kind === 'hit') { taiko(at, 0.85 * k, 33); noise(at, 0.09, 0.22 * k, { type: 'highpass', freq: 3000, send: 0.4 }); }
    if (kind === 'heart') for (const x of [0, 0.24]) tone(at + x, 74, 0.26, x ? 0.45 : 0.7, { fall: 40, over: 0.09, send: 0.2 });
    if (kind === 'suck') noise(at, 4 * SECOND, 0.16, { freq: 300, fall: 5200, swell: 0.985 });
    if (kind === 'rise') { const long = left; noise(at, long, 0.17, { freq: 500, fall: 7000, swell: 0.98 }); tone(at, note(52 + scene.tilt.key), long, 0.05, { type: 'sawtooth', fall: note(76 + scene.tilt.key), over: long, attack: long * 0.7, hold: true, cut: 2400, send: 0.4 }); }
    if (kind === 'whoosh') noise(at, 1.1, 0.16, { freq: 500, fall: 1700, q: 0.7, swell: 0.4, send: 0.2 });
    if (kind === 'draw') { noise(at, 0.42, 0.11 * k, { freq: 3100, fall: 7600, q: 2.5, send: 0.6, pan: 0.2 }); for (const [f, v] of [[2790, 0.030], [4130, 0.022], [6270, 0.012]]) tone(at + 0.2, f, 1.5, v * k, { send: 0.9, pan: 0.2 }); }
    // Steel on steel, and what is left of it in the air.
    if (kind === 'clash' || kind === 'ring') {
      const c = kind === 'clash'; for (const [f, v, l] of [[523, 0.10, 2.6], [1187, 0.13, 3.2], [1843, 0.12, 2.8], [2611, 0.10, 2.4], [3967, 0.075, 1.8], [5420, 0.05, 1.2]]) for (const m of [0.996, 1.004]) tone(at, f * m, c ? l : l * 0.7, v * k * (c ? 0.72 : 0.16), { attack: 0.001, send: 0.8, pan: m > 1 ? 0.35 : -0.35 });
      if (c) { noise(at, 0.32, 0.85, { type: 'highpass', freq: 2100, send: 0.8 }); noise(at, 0.07, 0.8, { freq: 5200, q: 0.5 }); tone(at, 125, 1.5, 1.0, { fall: 29, over: 0.5 }); noise(at, 1.2, 0.35, { type: 'lowpass', freq: 900, fall: 90, send: 0.6 }); }
    }
    if (kind === 'slice') { noise(at - 0.05, 0.34, 0.42, { type: 'highpass', freq: 2600, fall: 7400, swell: 0.2, send: 0.7 }); tone(at, 96, 0.5, 0.6, { fall: 36, over: 0.25 }); for (const f of [3300, 4920]) tone(at, f, 1.1, 0.035, { fall: f * 1.02, over: 1, send: 0.9 }); }
    if (kind === 'snip') { noise(at, 0.10, 0.50 * k, { type: 'highpass', freq: 5200, fall: 8800, send: 0.5 }); tone(at, 4310, 1.3, 0.11 * k, { send: 1, pan: 0.1 }); }
    if (kind === 'drop') { noise(at, 0.04, 0.50 * k, { freq: 1700, send: 0.5 }); tone(at, 760, 0.07, 0.36 * k, { fall: 420, over: 0.03, send: 0.5 }); }
    if (kind === 'smash') { noise(at, 0.24, 0.75 * k, { type: 'highpass', freq: 2300, send: 0.6 }); for (let i = 0; i < 20; i++) tone(at + 0.03 * i * (0.4 + d(i)) + 0.01, 2100 + 4600 * d(i + 30), 0.22, 0.13 * k * (1 - i / 24), { attack: 0.001, pan: d(i + 60) * 1.4 - 0.7, send: 0.5 }); tone(at, 150, 0.16, 0.25 * k, { fall: 70, over: 0.08 }); }
    // One crow. It has seen this before.
    if (kind === 'crow') for (const [x, v] of [[0, 1], [0.42, 0.8], [0.84, 0.6]]) { for (const [m, w] of [[1, 0.045], [1.52, 0.030], [2.03, 0.018]]) tone(at + x, 910 * m, 0.26, w * v * k * 5, { type: 'sawtooth', fall: 690 * m, over: 0.22, attack: 0.02, wobble: 74, cut: 2300, open: 900, send: 0.9, pan: 0.55, hold: true, gate: 0.24 }); noise(at + x, 0.22, 0.08 * v * k, { freq: 1700, q: 1.5, send: 0.8, pan: 0.55 }); }
  }
}

/** The last thing before the speakers: it holds the loud down. */
export function createPress(ctx, to) {
  const master = ctx.createGain(), press = ctx.createDynamicsCompressor(); master.gain.value = 0.62; press.threshold.value = -14; press.ratio.value = 4; press.attack.value = 0.004; press.release.value = 0.12;
  // (A ceiling over that: straight up to 0.55, and rounded off below 0.72.)
  const lid = ctx.createWaveShaper(), curve = new Float32Array(4097); for (let i = 0; i < curve.length; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * 0.94 * (a < 0.55 ? a : 0.55 + 0.17 * Math.tanh((a - 0.55) / 0.17)); }
  lid.curve = curve; const h = ctx.createGain(); h.gain.value = 0.5; master.connect(press).connect(h).connect(lid).connect(to); return master;
}
/** `seconds` of it, an AudioBuffer: made a few seconds at a time, since one great score of thousands of notes would take a browser minutes. */
export async function renderSound(score, rate, seconds) {
  const PIECE = 4, RING = 5, all = [];
  for (let i = 0; i < Math.ceil(seconds / PIECE); i += 4) all.push(...await Promise.all([0, 1, 2, 3].filter((j) => (i + j) * PIECE < seconds).map((j) => { const n = i + j, ctx = new OfflineAudioContext(2, (PIECE + RING) * rate, rate); perform(createDesk(ctx, ctx.destination), score, (n * PIECE) / SECOND, ((n + 1) * PIECE) / SECOND, (beat) => beat * SECOND - n * PIECE); return ctx.startRendering(); })));
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), master = createPress(ctx, ctx.destination);
  all.forEach((buffer, i) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(master); s.start(i * PIECE); });
  return ctx.startRendering();
}
