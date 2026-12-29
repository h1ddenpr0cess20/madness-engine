/**
 * All it sounds like, made from nothing: a machine disco to work to, slow chords to stretch to, and what is there to be followed by ear. The drums, the
 * room, and every foot, hand and weight that comes down are the engine's own (`madness-engine/audio`), each on the moment it does (steps.js). A low
 * note as a repetition starts and a high one as it turns, three short beeps and a long one before the work, a bell when it is over.
 *
 * `perform` strikes whatever begins from `a` up to `b`, each thing once if it is called for one stretch after another.
 */
import { footstep, impact, whoosh } from 'madness-engine/audio/foley';
import { bronze, kick, room as walls, snare } from 'madness-engine/audio/synth';
import { STEPS } from './steps.js';
import { hash, pick } from './util.js';

const note = (n) => 440 * 2 ** ((n - 69) / 12);
export const MUSIC = { disco: 'Machine disco', slow: 'Slow motion', cues: 'Only the cues' };
// Four chords to a round, a bar each: [bass, the rest], from A minor or its major, and moved from there.
const Am = [45, [57, 60, 64, 67]], F = [41, [57, 60, 64, 65]], C = [48, [55, 60, 64, 67]], G = [43, [55, 59, 62, 67]], Dm = [50, [57, 60, 62, 65]], Em = [40, [55, 59, 62, 64]], Bb = [46, [58, 62, 65, 69]];
const ROUNDS = [[Am, Am, F, G], [Am, C, G, Dm], [Dm, F, Am, G], [Am, Em, F, G], [Dm, Bb, F, C], [Am, F, C, Em]], CALM = [[F, C, Am, G], [Am, F, C, G], [Dm, Am, F, C], [F, Em, Dm, C]];
const BASS = [[0, 0, 12, 0, 0, 12, 0, 12], [0, 12, 0, 12, 0, 12, 7, 12], [0, 0, 0, 12, 0, 0, 10, 12], [0, 12, 7, 12, 0, 12, 7, 10]], ARPS = [[0, 1, 2, 3, 2, 1, 2, 3], [0, 2, 1, 3, 0, 2, 3, 1], [3, 2, 1, 0, 1, 2, 3, 2], [0, 3, 1, 3, 2, 3, 1, 3]];

/** What is struck, worked out once and kept: how many takes of each, and how a take is made. */
const both = (make) => [0, 1].map((side) => make(side)), over = (rate, ...of) => { const long = Math.max(...of.map(([d]) => d.length)), out = new Float32Array(long); for (const [d, level] of of) for (let i = 0; i < d.length; i++) out[i] += d[i] * level; return out; };
const TAKES = {
  kick: [2, (r, seed) => kick(r, { seed })], snare: [3, (r, seed) => snare(r, { seed, hard: 0.8 })], ghost: [2, (r, seed) => snare(r, { seed: seed + 9, hard: 0.35 })],
  hat: [3, (r, seed) => both((side) => bronze(r, { seconds: 0.2, low: 3100, high: 15000, count: 60, tau: 0.05, wash: 0.75, rise: 0.0007, seed, side }))], open: [1, (r, seed) => both((side) => bronze(r, { seconds: 0.4, low: 2900, high: 15000, count: 70, tau: 0.2, wash: 0.6, rise: 0.0012, seed: seed + 20, side }))],
  // A gym floor of rubber over boards; iron plates that ring against each other; and a hand on a mat.
  foot: [4, (r, seed) => footstep(r, { material: 'rubber', hard: 0.55, seed })], hand: [3, (r, seed) => over(r, [impact(r, { material: 'carpet', size: 0.3, hard: 0.5, seed }), 0.8], [impact(r, { material: 'body', size: 0.12, hard: 0.4, seed }), 0.5])],
  plates: [2, (r, seed) => over(r, [impact(r, { material: 'steel', size: 0.45, hard: 0.7, seed }), 0.35], [impact(r, { material: 'steel', size: 0.3, hard: 0.6, seed: seed + 4 }), 0.2], [impact(r, { material: 'hollow', size: 1.2, hard: 0.7, seed }), 0.9])],
  bell: [2, (r, seed) => over(r, [impact(r, { material: 'steel', size: 0.14, hard: 0.5, seed }), 0.2], [impact(r, { material: 'hollow', size: 0.6, hard: 0.6, seed }), 0.8])], air: [3, (r, seed) => whoosh(r, { speed: 0.3, body: 0.5, seed })],
};
const kept = new Map(), take = (rate, name, n) => { const key = `${rate} ${name} ${n}`; if (!kept.has(key)) kept.set(key, [TAKES[name][1](rate, n + 1)].flat()); return kept.get(key); };
/** Everything there is to work out before the first sound: a list of small jobs, so that a page may do them one at a time. */
export const chores = (rate) => [...Object.entries(TAKES).flatMap(([name, [many]]) => Array.from({ length: many }, (_, n) => () => take(rate, name, n))), () => hall(rate)];
const halls = new Map(), hall = (rate) => { if (!halls.has(rate)) halls.set(rate, both((side) => walls(rate, { side, wait: 0.018, die: [1.5, 1.7, 0.9], size: 0.016, near: 0.2 }))); return halls.get(rate); };

/** What everything is played through: a room, a hiss to cut the breath from, and what is struck. */
export function createDesk(ctx, to) {
  const { sampleRate: rate } = ctx, room = ctx.createConvolver(), wet = ctx.createGain(), filled = (sides) => { const b = ctx.createBuffer(sides.length, sides[0].length, rate); sides.forEach((d, c) => b.getChannelData(c).set(d)); return b; }, buffers = new Map(), hiss = ctx.createBuffer(1, rate * 2, rate);
  const d = hiss.getChannelData(0); let r = 5; for (let i = 0; i < d.length; i++) { r = (r * 16807) % 2147483647; d[i] = (r / 2147483647) * 2 - 1; }
  room.normalize = false; room.buffer = filled(hall(rate)); wet.gain.value = 0.42; room.connect(wet).connect(to);
  return { ctx, master: to, room, hiss, struck(name, n) { const k = n % TAKES[name][0], key = `${name} ${k}`; if (!buffers.has(key)) buffers.set(key, filled(take(rate, name, k))); return buffers.get(key); } };
}
/** The last thing before the speakers: it holds the loud down, and nothing goes past the top. */
export function createMaster(ctx, to) {
  const master = ctx.createGain(), press = ctx.createDynamicsCompressor(), stop = ctx.createWaveShaper(), n = 1025, curve = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.28 * Math.tanh((Math.abs(x) - 0.7) / 0.28)); }
  master.gain.value = 0.95; press.threshold.value = -16; press.ratio.value = 5; press.attack.value = 0.003; press.release.value = 0.16; stop.curve = curve; master.connect(press).connect(stop).connect(to); return master;
}

/** `when(t)` is a session's time on the desk's own clock; `pace` how fast it goes. */
export function perform({ ctx, master, room, hiss, struck }, sessions, a, b, when, { pace = 1, music = 'disco' } = {}) {
  const start = when(a), end = when(b), mine = (at) => at >= start && at < end, soon = (at) => Math.max(at, ctx.currentTime);
  function out(pan, send) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(master); if (send) { const s = ctx.createGain(); s.gain.value = send; p.connect(s).connect(room); } return p; }
  function tone(at, freq, long, level, { type = 'sawtooth', cut = 0, open = 0, q = 1, attack = 0.005, pan = 0, send = 0, fall = 0, detune = 0, over = 0.1, soft = false } = {}) {
    if (!mine(at)) return; at = soon(at);
    const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, at); o.detune.value = detune; if (fall) o.frequency.exponentialRampToValueAtTime(fall, at + over);
    v.gain.setValueAtTime(0.0001, at); v.gain.linearRampToValueAtTime(level, at + attack); if (soft) { v.gain.setValueAtTime(level, at + Math.max(attack, long * 0.7)); v.gain.linearRampToValueAtTime(0.0001, at + long); } else { v.gain.setValueAtTime(level, at + Math.max(attack, long * 0.35)); v.gain.exponentialRampToValueAtTime(0.0004, at + long); }
    let last = o; if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut + open, at); f.frequency.exponentialRampToValueAtTime(cut, at + long * 0.6); o.connect(f); last = f; }
    last.connect(v).connect(out(pan, send)); o.start(at); o.stop(at + long + 0.02);
  }
  function noise(at, long, level, { type = 'bandpass', freq = 1500, q = 0.8, to = 0, pan = 0, send = 0, swell = false } = {}) {
    if (!mine(at)) return; const from = hash(at) * 1.5; at = soon(at);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, at); if (to) f.frequency.exponentialRampToValueAtTime(to, at + long);
    if (swell) { v.gain.setValueAtTime(0.0004, at); v.gain.exponentialRampToValueAtTime(level, at + long * 0.96); v.gain.linearRampToValueAtTime(0, at + long); } else { v.gain.setValueAtTime(level, at); v.gain.exponentialRampToValueAtTime(0.0004, at + long); }
    s.connect(f).connect(v).connect(out(pan, send)); s.start(at, from); s.stop(at + long + 0.05);
  }
  /** One of what is struck; no two in a row are the same take. */
  function hit(at, name, level, { pan = 0, send = 0, rate = 1 } = {}) {
    if (!mine(at)) return; const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = struck(name, Math.floor(hash(at, name.length) * 97)); s.playbackRate.value = rate * (0.98 + 0.04 * hash(at, 7)); v.gain.value = level; s.connect(v).connect(out(pan, send)); s.start(soon(at));
  }
  const bell = (at, n, level = 0.12, long = 1.4) => { tone(at, note(n), long, level, { type: 'sine', send: 0.8 }); tone(at, note(n) * 2.76, long * 0.4, level * 0.25, { type: 'sine', send: 0.8 }); };

  let seg = sessions.at(Math.max(0, a - 8)); for (let guard = 0; guard < 40 && seg.at < b + 0.5; guard++, seg = sessions.next(seg)) {
    if (seg.at + seg.long < a - 7) continue;
    const { bpm, beats, kind, cycle, move, seed, reps } = seg, BEAT = 60 / bpm / pace, on = (x) => when(seg.at + (x * 60) / bpm), t0 = Math.max(0, Math.floor(((a - seg.at) * bpm) / 60 / 4) - 3), t1 = Math.min(Math.ceil(beats / 4), Math.ceil(((b - seg.at) * bpm) / 60 / 4) + 1);
    const key = [0, 3, -2, 5, 1, -4][seg.block * 2 + (seg.session % 2)] ?? 0, song = Math.floor(hash(seg.session, seg.block, 3) * 97) + (seg.index >> 2), work = kind === 'work', calm = kind === 'hold' || kind === 'done' || (kind === 'ready' && move.stretch) || (move?.kind === 'rest'), quiet = move?.desk || move?.kind === 'mobility' || music === 'slow', far = work ? seg.index / Math.max(1, seg.count) : 0;
    // ——— The music.
    if (music !== 'cues') for (let bar = t0; bar < t1; bar++) {
      const x = bar * 4, n = Math.floor((seg.at * bpm) / 240) + bar, bars = Math.ceil(beats / 4), last = bar === bars - 1, chords = calm || kind === 'intro' ? CALM[song % CALM.length] : ROUNDS[song % ROUNDS.length], [low, chord] = chords[n % 4], dice = (...i) => hash(seed, bar, ...i);
      if (calm || kind === 'intro') {
        // Slow: chords that breathe with him, and a bell now and then.
        const each = kind === 'hold' ? 6 : 4; for (let y = x; y < x + 4 && y < beats; y++) if (y % each === 0) { const c = chords[Math.floor(y / each + song) % 4]; c[1].forEach((q, i) => { for (const d of [-6, 6]) tone(on(y), note(q + key), each * BEAT * 1.25, 0.032, { cut: 420, open: 380, attack: 0.9, detune: d, pan: (i - 1.5) * 0.4, send: 0.7, soft: true }); }); tone(on(y), note(c[0] - 12 + key), each * BEAT * 1.1, 0.13, { type: 'triangle', attack: 0.35, soft: true }); }
        for (const y of [1, 2.5, 3.5]) if (dice(y) < 0.36 && x + y < beats) bell(on(x + y), pick(chord, seed, bar, y) + 12 + key, 0.035);
        continue;
      }
      const rest = kind === 'ready', soft = quiet ? 0.6 : 1, open = rest ? 0.25 + 0.6 * (bar / bars) : 0.55 + 0.45 * far, bassline = BASS[song % BASS.length], arp = ARPS[(song + seg.block) % ARPS.length], halt = rest && last;
      for (let i = 0; i < 8; i++) if (!(halt && i > 1)) tone(on(x + i / 2), note(low + bassline[i] - 12 + key), 0.42 * BEAT, 0.25 * soft, { cut: 170, open: 260 + 900 * open, q: 6 });
      if (!halt && (!quiet || !rest)) for (let i = 0; i < 16; i++) tone(on(x + i / 4), note(chord[arp[i % 8]] + 12 + key + (i > 11 && dice(1) < 0.4 ? 12 : 0)), 0.24 * BEAT, 0.034 * soft, { type: quiet ? 'triangle' : 'square', cut: 500 + 1500 * open, open: 700 + 1600 * open, q: 2, pan: i % 2 ? 0.45 : -0.45, send: 0.35 });
      if (work || (rest && !halt && bar >= bars / 2)) for (let i = 0; i < 4; i++) { hit(on(x + i), 'kick', (work ? 0.62 : 0.32) * soft); if (work || quiet) hit(on(x + i + 0.5), work && !quiet && i === 3 && n % 2 ? 'open' : 'hat', 0.13 * soft, { pan: 0.2, send: 0.08 }); }
      if (work && !quiet) { for (const i of [1, 3]) hit(on(x + i), 'snare', 0.3, { pan: 0.03, send: 0.3 }); for (let i = 0; i < 16; i++) { if (dice(i, 5) < 0.55) hit(on(x + i / 4), 'hat', 0.03 + 0.03 * dice(i, 6), { pan: -0.25 }); if (i % 4 === 3 && dice(i, 9) < 0.14 + 0.2 * far) hit(on(x + i / 4), 'ghost', 0.09, { send: 0.3 }); } }
      if (work && far > 0.25 && n % 4 === 0) chord.slice(0, 3).forEach((q, i) => { for (const d of [-8, 8]) tone(on(x), note(q + key), 4 * BEAT * 3.6, 0.016 + 0.012 * far, { cut: 700, open: 900 * far, attack: 0.5, detune: d, pan: (i - 1) * 0.6, send: 0.6, soft: true }); });
      if (work && !quiet && n % 8 > 5) [[0, 0], [0.75, 2], [1.5, 1], [2.5, 3], [3.25, 2]].forEach(([y, i]) => { if (dice(y, 8) < 0.75) tone(on(x + y), note(chord[i] + 24 + key), 0.5 * BEAT, 0.04, { cut: 1300, open: 1500, send: 0.7, pan: 0.15 }); });
      if (halt && !quiet) noise(on(x), 4 * BEAT, 0.09, { freq: 500, to: 6500, swell: true });
    }
    // ——— What to go by.
    if (seg.hush) { const steps = work ? STEPS[move.id] : null; if (steps && !seg.held) for (let i = 0; i * cycle < beats; i++) for (const [k, what, hard] of steps) if ((i + k) * cycle < beats) hit(on((i + k) * cycle), what, { foot: 0.5, hand: 0.4, plates: 0.6, bell: 0.45, air: 0.16 }[what] * (0.35 + 0.65 * hard), { send: 0.28 }); continue; }
    const plan = [], twelve = kind === 'hold' ? 12 : 0;
    if (kind === 'ready') { for (const i of [3, 2, 1]) plan.push([beats - i, 76, 0.13, 0.11]); }
    if (work || kind === 'hold') plan.push([0, 88, 0.2, 0.5]);
    for (const [x, n, level, long] of plan) tone(on(x), note(n), long, level, { type: 'triangle', send: 0.15 });
    if (work && !move.still && cycle >= 4) { const each = move.half ? cycle / 2 : cycle; for (let i = Math.max(0, Math.floor((t0 * 4) / each)); i * each < Math.min(beats, t1 * 4 + 4); i++) { const x = i * each; if (i) tone(on(x), note(64), 0.16, 0.07, { type: 'triangle', send: 0.2 }); tone(on(x + each / 2), note(71), 0.16, 0.07, { type: 'triangle', send: 0.2 }); if (i === (move.half ? reps : beats / cycle) - 1) bell(on(x), 88, 0.05, 0.6); } }
    // What comes down, when it does: his feet and hands, and the iron.
    const steps = work && !move.still ? STEPS[move.id] : null; if (steps) for (let i = Math.max(0, Math.floor((t0 * 4) / cycle)); i * cycle < Math.min(beats, t1 * 4 + 4); i++) for (const [k, what, hard] of steps) hit(on((i + k) * cycle), what, { foot: 0.5, hand: 0.4, plates: 0.6, bell: 0.45, air: 0.16 }[what] * (0.35 + 0.65 * hard) * (music === 'cues' ? 1.3 : 1), { pan: 0.12 * (hash(i, k) - 0.5), send: what === 'air' ? 0.1 : 0.28, rate: what === 'air' ? 0.75 + 0.6 * hard : 1 });
    if (twelve) for (let y = Math.max(0, Math.floor((t0 * 4) / twelve) * twelve); y < beats; y += twelve) { noise(on(y), 5 * BEAT, 0.016, { freq: 500, to: 1300, swell: true }); noise(on(y + 5), 6 * BEAT, 0.018, { freq: 1100, to: 350 }); }
    if (kind === 'done') [57, 64, 69, 73, 76].forEach((n, i) => bell(on(i * 0.5), n + 12, 0.1, 3));
    else if (work || kind === 'hold') bell(on(beats) - 0.02, 81, 0.07, 0.9);
  }
}
/** `seconds` of it from `from`, an AudioBuffer: made a few seconds at a time, since one great score of thousands of notes would take a browser minutes. */
export async function renderSound(sessions, rate, from, seconds, options) {
  const PIECE = 4, RING = 8, all = []; for (let i = 0; i < Math.ceil(seconds / PIECE); i++) { const ctx = new OfflineAudioContext(2, (PIECE + RING) * rate, rate); perform(createDesk(ctx, ctx.destination), sessions, from + i * PIECE, from + (i + 1) * PIECE, (t) => t - from - i * PIECE, options); all.push(await ctx.startRendering()); }
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), master = createMaster(ctx, ctx.destination); all.forEach((buffer, i) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(master); s.start(i * PIECE); });
  return ctx.startRendering();
}
