/**
 * A rock band, played: any song in, and no recordings. The instruments are worked out one by one in synth.js; here they are plugged in: amps with a speaker in a box, a kit in a room, two takes
 * of the rhythm guitar, one to each side, a singer who sings a line in one breath, and a desk that puts each of them in their place. `perform` plays a stretch of
 * an arrangement on any audio context, live or not; `Player` plays it live and is the clock a picture can be drawn to.
 *
 *     const song = arrangement({ bpm: 128, beats: 16, events: [
 *       { beat: 0, who: 'drums', kind: 'kick', k: 1 },
 *       { beat: 0, who: 'rhythm', driven: true, long: 2, k: 0.9, strings: [{ note: 40 }, { note: 47 }] },
 *     ] });
 *     audio.onWake(() => new Player(audio).play(song));
 *
 * An event is { beat, who, k (how hard, 0 to 1), ... }. `who` is 'drums' (`kind`: kick, snare, tom1, tom2, floor, hihat with `open`, ride, crash), 'bass',
 * 'rhythm' or 'lead' (`strings` [{ note }] in MIDI numbers, `long` in beats, and `driven`, `mute`, `shake`), or 'voice' (`note`, `long`, `sound` the vowel: ah, ee,
 * oo, eh, oh, m, and `word` the syllable, for its consonant).
 */
import { box, BOXES, BREATH, bronze, hash, hz, kick, room, sing, snare, string, tom } from './synth.js';

/** A song `perform` can play, going round every `beats`. `feel` is how hard it is sung: rock, punk, city, funk or ballad. */
export function arrangement({ bpm = 120, beats = 16, events = [], feel = 'rock' }) {
  const list = [...events].map((e) => ({ k: 0.8, ...e })).sort((a, b) => a.beat - b.beat);
  /** Events from beat `a` up to `b`, counted on and on, however many times round. */
  const between = (a, b) => {
    const out = [];
    for (let lap = Math.floor(a / beats); lap * beats < b; lap++) for (const e of list) { const beat = e.beat + lap * beats; if (beat >= a && beat < b) out.push({ ...e, beat }); }
    return out;
  };
  return Object.freeze({ song: { feel }, bpm, second: 60 / bpm, round: beats, events: list, between });
}

/** How each is strung, by whether the amp is driven (the pickup by the bridge) or clean (the one by the neck). */
const STRING = { driven: { pick: 0.10, ear: 0.075, ring: 7, dull: 0.16, stiff: 0.06, hard: 0.85, scrape: 0.10 }, clean: { pick: 0.16, ear: 0.23, ring: 5, dull: 0.20, stiff: 0.06, hard: 0.6, scrape: 0.07, sharp: 4 }, mute: { pick: 0.07, ear: 0.075, ring: 0.42, dull: 0.52, stiff: 0.05, hard: 0.7, scrape: 0.16, sharp: 14 }, bass: { pick: 0.17, ear: 0.27, ring: 4.5, dull: 0.42, stiff: 0.22, hard: 0.8, scrape: 0.10, sharp: 8 } };
/** How many times each piece of the kit was struck, so that no two blows in a row are the same one. */
const TAKES = { kick: 2, snare: 3, ghost: 2, tom1: 2, tom2: 2, floor: 2, hat: 3, open: 2, ride: 2, crash: 2 };
const both = (make) => [0, 1].map((side) => make(side));
const KIT = {
  kick: (r, seed) => kick(r, { seed }), snare: (r, seed) => snare(r, { seed }), ghost: (r, seed) => snare(r, { seed: seed + 9, hard: 0.35 }), tom1: (r, seed) => tom(r, 158, { seed }), tom2: (r, seed) => tom(r, 118, { seed: seed + 3 }), floor: (r, seed) => tom(r, 82, { seed: seed + 6 }),
  hat: (r, seed) => both((side) => bronze(r, { seconds: 0.22, low: 3100, high: 15000, count: 70, tau: 0.055, wash: 0.75, rise: 0.0007, seed, side })), open: (r, seed) => both((side) => bronze(r, { seconds: 0.8, low: 2900, high: 15000, count: 110, tau: 0.42, wash: 0.55, rise: 0.0012, seed: seed + 20, side })),
  ride: (r, seed) => both((side) => bronze(r, { seconds: 2.0, low: 620, high: 13500, count: 130, tau: 1.0, wash: 0.22, rise: 0.0009, seed: seed + 40, side, bell: [[3170, 0.20, 0.16], [4390, 0.16, 0.11], [6120, 0.12, 0.07]] })), crash: (r, seed) => both((side) => bronze(r, { seconds: 2.8, low: 380, high: 15000, count: 210, tau: 1.25, wash: 0.5, rise: 0.006, seed: seed + 60, side })),
};
/** How hard each kind of band sings. */
const POWER = { rock: 0.75, punk: 0.95, city: 0.45, funk: 0.62, ballad: 0.36 };

const lined = new WeakMap();
/** The singing, line by line: each as long as nobody stops for breath, with its notes in seconds from its start. A chorus is sung three times over. */
function linesOf(arr) {
  if (lined.has(arr)) return lined.get(arr); const out = []; let line = null, end = -9;
  for (const e of arr.events) if (e.who === 'voice') { if (!line || e.beat - end > 0.24) out.push(line = { beat: e.beat, big: e.k > 0.95, notes: [] }); line.notes.push({ at: (e.beat - line.beat) * arr.second, long: Math.max(0.09, e.long * arr.second), note: e.note, sound: e.sound, word: e.word, k: e.k }); end = e.beat + e.long; }
  const power = POWER[arr.song.feel] ?? 0.6;
  for (const l of out) { const last = l.notes.at(-1); l.last = last.at + last.long; l.takes = (l.big ? [0, 1, 2] : [0]).map((take) => ({ take, key: `voice${take} ${power} ${JSON.stringify(l.notes)}`, more: { seed: 1 + take * 13 + l.beat, power: Math.min(1, power + (l.big ? 0.1 : 0)), cents: [0, 7, -8][take], late: take ? 0.022 : 0.006 } })); }
  lined.set(arr, out); return out;
}
const styleOf = (e) => (e.who === 'bass' ? 'bass' : e.mute ? 'mute' : e.driven ? 'driven' : 'clean');
const takesOf = (e) => (e.who === 'rhythm' && e.driven ? 2 : 1);

const made = new Map();
/** Everything that is worked out before it is played, for `arr`: a list of small jobs, so that they can be spread out. */
export function rehearse(ctx, arr) {
  const { sampleRate: rate } = ctx, jobs = [], wanted = new Set(), want = (key, make) => { const name = `${key} ${rate}`; if (wanted.has(name)) return; wanted.add(name); if (!made.has(name)) jobs.push(() => made.has(name) || made.set(name, [make()].flat().reduce((b, d, c, all) => { b ??= ctx.createBuffer(all.length, d.length, rate); b.getChannelData(c).set(d); return b; }, null))); };
  for (const [name, takes] of Object.entries(TAKES)) for (let k = 0; k < takes; k++) want(`${name}${k}`, () => KIT[name](rate, k + 1));
  for (const [name, shape] of Object.entries(BOXES)) for (const k of [0, 1]) want(`box ${name}${k}`, () => box(rate, shape, { seed: 3 + k * 8, rough: name === 'bass' ? 1 : 1.8 }));
  want('hall', () => both((side) => room(rate, { side, wait: 0.024, die: [1.7, 1.9, 1.0], size: 0.018, near: 0.12 }))); want('live', () => both((side) => room(rate, { side, wait: 0.004, die: [0.40, 0.46, 0.30], size: 0.005, near: 0.4, walls: 14, seed: 4 })));
  // Each string for as long as it is ever held in this song.
  const long = new Map(); for (const e of arr.events) for (const s of e.strings ?? []) for (let k = 0; k < takesOf(e); k++) { const key = `${styleOf(e)} ${s.note} ${k}`; long.set(key, Math.max(long.get(key) ?? 0, e.mute ? 0.35 : e.long * arr.second + 0.35)); }
  const lengths = {}; for (const [key, seconds] of long) { const whole = Math.min(5, Math.ceil(seconds * 2) / 2), [style, note, k] = key.split(' '); lengths[key] = `${key} ${whole}`; want(lengths[key], () => string(rate, hz(+note), whole, { ...STRING[style], ring: STRING[style].ring * (style === 'mute' ? 1 : (110 / hz(+note)) ** 0.25), seed: +note * 3 + +k })); } keyed.set(arr, lengths);
  for (const line of linesOf(arr)) for (const { key, more } of line.takes) want(key, () => sing(rate, line.notes, more));
  // (What no song asked for lately is let go.)
  if (made.size > 900) for (const name of made.keys()) if (!wanted.has(name)) made.delete(name);
  return jobs;
}
const keyed = new WeakMap();

/** Amps, a kit's room, a hall, and one last hand on all of it. `only` one of them, as he reaches the desk. */
export function createDesk(ctx, { only = null, second = 0.4 } = {}) {
  const { sampleRate: rate } = ctx, get = (key) => made.get(`${key} ${rate}`), node = (type, set = {}) => { const n = ctx[`create${type}`](); for (const [k, v] of Object.entries(set)) if (n[k]?.setValueAtTime) n[k].value = v; else n[k] = v; return n; };
  const chain = (...nodes) => { nodes.reduce((a, b) => (a.connect(b), b)); return nodes.at(-1); }, gain = (v) => node('Gain', { gain: v }), eq = (type, frequency, Q = 0.7, g = 0) => node('BiquadFilter', { type, frequency, Q, gain: g }), pan = (v) => node('StereoPanner', { pan: v });
  const heard = (key) => { const n = ctx.createConvolver(); n.normalize = false; n.buffer = get(key); return n; }, curve = (fn) => Float32Array.from({ length: 8193 }, (_, i) => fn(i / 4096 - 1));
  // A valve bends one side of a wave before the other, and never quite flat.
  const drive = (k, lean = 0.15, oversample = '2x') => { const rest = Math.tanh(k * lean); return node('WaveShaper', { curve: curve((x) => (Math.tanh(k * x + k * lean) - rest) / Math.tanh(k)), oversample }); }, press = (threshold, ratio, attack, release, knee = 8) => node('DynamicsCompressor', { threshold, ratio, attack, release, knee });
  const mix = gain(only ? 1 : 0.46), out = gain(1);
  if (only) mix.connect(out); else {
    const tape = node('WaveShaper', { curve: curve((x) => Math.tanh(1.25 * x) / 1.25), oversample: '2x' }), wall = node('WaveShaper', { curve: curve((x) => { const a = Math.abs(x); return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.23 * Math.tanh((a - 0.7) / 0.23)); }), oversample: '2x' });
    chain(mix, eq('highpass', 28), eq('lowshelf', 95, 0.7, 1), eq('peaking', 330, 0.8, -1.5), press(-14, 1.8, 0.030, 0.18), tape, eq('highshelf', 9000, 0.7, 2), press(-5, 10, 0.002, 0.08, 4), gain(0.86), wall, out);
  }
  const hall = gain(1), live = gain(1); chain(hall, eq('highpass', 280), eq('lowpass', 8500), heard('hall'), gain(0.5), mix);
  const bus = (who, level) => { const g = gain(only && only !== who ? 0 : level); g.connect(mix); return g; }, send = (from, v) => chain(from, gain(v), hall);
  /** A guitar into its amp, two ways: clean, or driven, stage after stage, into a speaker with a microphone on it. */
  const guitar = (who, where, take, { level, hot, wet }) => {
    const to = bus(who, level), side = pan(where), clean = gain(0.8), dirty = gain(1); side.connect(to); send(to, wet);
    const shine = gain(0.95); chain(clean, eq('highpass', 90), press(-22, 3, 0.012, 0.14), drive(1.1, 0.25), heard(`box clean${take}`), shine, side);
    chain(dirty, eq('highpass', 135), eq('peaking', 820, 0.6, 5), drive(hot, 0.10, '4x'), eq('highpass', 45), eq('lowpass', 7200), gain(0.7), drive(2.6, 0.18), eq('highpass', 40), eq('peaking', 520, 0.9, -3), eq('highshelf', 2600, 0.7, 2), heard(`box guitar${take}`), gain(0.36), side);
    // (What a chorus pedal does to a clean one: itself again, a moment late and a little out, on the other side.)
    for (const [late0, speed, much] of [[0.013, 0.63, 0.0021], [0.019, 0.41, 0.0026]]) { const late = node('Delay', { delayTime: late0 }), lfo = node('Oscillator', { frequency: speed }); chain(lfo, gain(much), late.delayTime); lfo.start(0); chain(shine, gain(0.42), late, eq('highpass', 320), pan(late0 > 0.015 ? -where || 0.7 : where * 0.3 - 0.4), to); }
    if (who === 'lead') { const echo = node('Delay', { delayTime: Math.min(0.9, second * 0.75), maxDelayTime: 1 }), again = gain(0.30), far = pan(-0.45); chain(side, gain(0.24), eq('highpass', 400), eq('lowpass', 2800), echo, far, to); chain(echo, eq('lowpass', 2400), again, echo); }
    return { clean, dirty };
  };
  // The bass twice, plugged straight in for its bottom and through an amp for its growl; it bows to the kick.
  const low = bus('bass', 1.02), dip = gain(1), bass = gain(1), even = press(-24, 4, 0.012, 0.12); chain(bass, eq('highpass', 34), even, gain(0.62), dip, low); chain(even, eq('lowpass', 210), gain(0.75), dip); chain(even, eq('highpass', 160), eq('peaking', 750, 0.7, 4), drive(4.5, 0.2), heard('box bass0'), gain(0.26), dip);
  // The kit: close, and again squashed flat, and the room it is in.
  const drums = bus('drums', 0.72), kit = gain(0.9); chain(kit, press(-8, 2, 0.022, 0.09), drums); chain(kit, eq('highpass', 60), press(-30, 8, 0.006, 0.12), gain(0.10), drums); const skins = gain(1); skins.connect(kit); chain(skins, gain(1), live); chain(kit, gain(0.22), live); chain(live, eq('highpass', 90), heard('live'), press(-22, 3, 0.008, 0.14), gain(0.30), drums); send(skins, 0.10);
  // The singer: in the middle, over the band and not on top of it; the other two takes wide and well under.
  const sung = bus('voice', 0.56), shape = () => [eq('highpass', 190), eq('peaking', 420, 0.9, -2), eq('peaking', 3400, 0.7, 3), eq('highshelf', 6500, 0.7, 2), press(-24, 3.2, 0.008, 0.13)], voice = gain(1), wide = gain(1); chain(voice, ...shape(), gain(0.9), sung); const [l, r] = [-0.75, 0.75].map((v) => { const g = gain(1); chain(g, pan(v), wide); return g; }); chain(wide, eq('highpass', 260), press(-26, 3, 0.008, 0.13), gain(0.32), sung); send(sung, 0.62);
  const slap = node('Delay', { delayTime: Math.min(0.45, second * 0.5) }); chain(voice, gain(0.13), eq('highpass', 500), eq('lowpass', 2800), slap, sung);
  return { ctx, out, get, node, chain, gain, eq, pan, lead: [guitar('lead', 0.22, 1, { level: 0.62, hot: 9, wet: 0.30 })], rhythm: [guitar('rhythm', -0.78, 0, { level: 0.58, hot: 7, wet: 0.12 }), guitar('rhythm', 0.80, 1, { level: 0.58, hot: 6, wet: 0.12 })], bass, dip, kit, skins, voices: [voice, l, r], begun: false };
}

/** Plays everything of `arr` from beat `a` up to `b`, each thing once; `when(beat)` is the time of a beat on the context's clock. */
export function perform(desk, arr, a, b, when) {
  const { ctx, get, node, chain, gain, eq, pan } = desk, S = arr.second, now = ctx.currentTime, lengths = keyed.get(arr);
  const play = (buffer, at, to, level, { long = 0, rate = 1, place = null, shake = 0, bend = 0, off = 0.03, skip = 0 } = {}) => {
    const s = node('BufferSource', { buffer }), g = gain(level); s.connect(g); if (place === null) g.connect(to); else chain(g, pan(place), to);
    // (Pushed up to its note from under it, as fingers do.)
    if (bend) { s.playbackRate.setValueAtTime(rate * 2 ** (-bend / 12), at + 0.03); s.playbackRate.linearRampToValueAtTime(rate, at + 0.13); } s.playbackRate.setValueAtTime(rate * 2 ** (-bend / 12), at);
    if (long) { g.gain.setValueAtTime(level, at + long); g.gain.setTargetAtTime(0, at + long, off); }
    if (shake) { const l = node('Oscillator', { frequency: 5.6 }), d = gain(0); d.gain.setValueAtTime(0, at + 0.22); d.gain.linearRampToValueAtTime(0.011, at + 0.6); chain(l, d, s.playbackRate); l.start(at); l.stop(at + long + 0.2); }
    s.start(at, skip); s.stop(long ? at + long + off * 6 : at + buffer.duration / rate);
  };
  // (Nobody is a machine: a few thousandths of a second early, or late.)
  const loose = (e, k, much) => (hash(e.beat * 3.7 + k * 11.3) - 0.45) * much;
  const guitar = (t, e) => {
    const style = styleOf(e), chord = e.strings.length > 1, level = (e.driven ? 0.52 / Math.sqrt(e.strings.length) : 0.62 / e.strings.length ** 0.6) * (0.25 + 0.75 * e.k) * (e.mute ? 1.25 : 1), long = Math.max(0.07, e.long * S), up = e.shake && e.long * S > 0.5 && hash(e.beat * 1.9) > 0.45 ? (hash(e.beat) > 0.5 ? 2 : 1) : 0;
    for (let k = 0; k < takesOf(e); k++) {
      const amp = desk[e.who][k][e.driven ? 'dirty' : 'clean'], at = t + (e.who === 'lead' ? loose(e, k, 0.006) : loose(e, k, 0.013)); let into = amp;
      // A soft stroke is a dull one.
      if (e.k < 0.72 && !e.driven) { into = eq('lowpass', 1600 + 8000 * e.k ** 2, 0.5); into.connect(amp); }
      e.strings.forEach((s, i) => play(get(lengths[`${style} ${s.note} ${k}`]), at + i * (chord ? (e.driven ? 0.004 : 0.008) : 0), into, level * (0.94 + 0.12 * hash(e.beat + i * 3 + k)), { long: e.mute ? Math.min(long, 0.13) : long, shake: e.shake, bend: up, off: e.mute ? 0.02 : 0.03, rate: 1 + (hash(e.beat + i + k * 5) - 0.5) * 0.0016 }));
    }
  };
  const DRUM = { kick: [1.0, 0], snare: [0.72, 0.03], tom1: [0.66, 0.22], tom2: [0.70, -0.12], floor: [0.78, -0.42], hihat: [0.125, 0.38], ride: [0.15, -0.45], crash: [0.30, 0.30] };
  const drums = (t, e) => {
    const [level, place] = DRUM[e.kind], name = e.kind === 'hihat' ? (e.open ? 'open' : 'hat') : e.kind === 'snare' && e.k < 0.36 ? 'ghost' : e.kind, take = Math.floor(e.beat * 4 + 1e-6) % TAKES[name], skin = !['hihat', 'ride', 'crash'].includes(e.kind), at = t + (e.kind === 'kick' ? 0 : loose(e, 1, 0.005));
    play(get(`${name}${take}`), at, skin ? desk.skins : desk.kit, level * e.k ** 1.15, { place, rate: 1 + 0.02 * (hash(e.beat) - 0.5), ...(e.open && { long: 0.5 * S, off: 0.018 }) });
    if (e.kind === 'kick') { desk.dip.gain.setTargetAtTime(0.55, at, 0.004); desk.dip.gain.setTargetAtTime(1, at + 0.055, 0.05); }
  };
  const HOW = { lead: guitar, rhythm: guitar, bass: (t, e) => play(get(lengths[`bass ${e.strings[0].note} 0`]), t + loose(e, 2, 0.004), desk.bass, 0.8 * (0.35 + 0.65 * e.k), { long: Math.max(0.08, e.long * S), off: 0.025 }), drums };
  for (const e of arr.between(a, b)) HOW[e.who]?.(Math.max(now + 0.02, when(e.beat)), e);
  // The singing goes a line at a time, and is begun a breath early; come in on the middle of one, and it is sung from there.
  const early = BREATH / S; for (let lap = Math.max(0, Math.floor((a - 8) / arr.round)); lap * arr.round < b + early; lap++) for (const line of linesOf(arr)) {
    const beat = line.beat + lap * arr.round, from = beat - early, fresh = !desk.begun && from < a + early && beat + line.last / S > a; if (!fresh && !(from >= a && from < b)) continue;
    const t = when(beat) - BREATH, skip = Math.max(0, now + 0.02 - t); line.takes.forEach(({ key, take }) => { const buffer = get(key); if (skip < buffer.duration - 0.05) play(buffer, t + skip, desk.voices[take], 1, { skip }); });
  }
  desk.begun = true;
}

/** So many seconds of it, not live. `only` one of them by himself. */
export async function renderSound(arr, seconds, rate = 48000, only = null) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), jobs = rehearse(ctx, arr); jobs.forEach((job) => job()); const desk = createDesk(ctx, { only, second: arr.second }); desk.out.connect(ctx.destination);
  perform(desk, arr, 0, seconds / arr.second - 1e-6, (b) => 0.05 + b * arr.second); return ctx.startRendering();
}

/** The live sound, and the clock: `beat()` is what is coming out of the speakers now, not what is being worked on. */
export class Player {
  /** `audio` is a game's `createAudio()`: awake, it is played on, through its music bus. Without one it opens a context of its own. */
  constructor(audio = null) { this.audio = audio; this.ctx = null; this.volume = 0.8; this.playing = false; this.arr = null; }
  open() {
    if (!this.ctx) { const ctx = this.ctx = this.audio?.ctx ?? new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(); this.loud = ctx.createGain(); this.loud.connect(this.audio?.music ?? ctx.destination); this.setVolume(this.volume); setInterval(() => this.schedule(), 40); }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  setVolume(v) { this.volume = v; this.loud?.gain.setTargetAtTime(v * v * 1.3, this.ctx.currentTime, 0.02); }
  play(arr, from = 0) {
    this.open(); this.stop(); this.arr = arr; rehearse(this.ctx, arr).forEach((job) => job()); this.desk = createDesk(this.ctx, { second: arr.second }); this.gate = this.ctx.createGain(); this.desk.out.connect(this.gate).connect(this.loud);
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
