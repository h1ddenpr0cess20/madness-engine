/** The sound: the engine's band plays the list (audio/band), and the horns are blown here. */
import { createDesk, perform, rehearse } from 'madness-engine/audio/band';
import { BPM } from './roster.js';
import { vocabulary } from './score.js';
import { hash } from './sums.js';

/** How long the longest string rings, s: all are made ready this long, whatever the tempo. */
const RING = 1.9;
/** How late a hit gets through the desk's compressors, s (measured). */
const DESK = 0.018;
/** An air horn's trumpets (Hz), a car's two, and a goose. */
const HORNS = { rig: [311, 370, 415, 494, 622], truck: [277, 349, 440], car: [420, 520], animal: [] };

/** The list as the band wants it, at `bpm`. */
export function songOf(score, bpm = BPM) { const second = 60 / bpm; return { song: { feel: 'city' }, bpm, second, round: 1e9, events: vocabulary(RING / second), between: score.between }; }
export { rehearse };

function blow(ctx, out, e, at, second) {
  const long = e.long * second, { kind, id } = e.from, g = ctx.createGain(), low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = kind === 'car' ? 2600 : 1900; low.Q.value = 0.8; low.connect(g).connect(out);
  if (kind === 'animal') {
    // (Five of them, one after another.)
    for (let i = 0; i < 6; i++) { const t = at + i * 0.13 + 0.05 * hash(e.beat + i), o = ctx.createOscillator(), v = ctx.createGain(), nose = ctx.createBiquadFilter(), f = 330 + 160 * hash(e.beat * 2 + i); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.35, t + 0.05); o.frequency.linearRampToValueAtTime(f * 0.8, t + 0.17); nose.type = 'bandpass'; nose.frequency.value = 1150; nose.Q.value = 2.5; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.5, t + 0.02); v.gain.setTargetAtTime(0, t + 0.12, 0.025); o.connect(nose).connect(v).connect(out); o.start(t); o.stop(t + 0.35); }
    return;
  }
  // The air gets there, the reeds take, and it sags as it is let go.
  const loud = kind === 'rig' ? 0.075 : kind === 'truck' ? 0.085 : 0.06, off = id === 'chp' ? 1.12 : 1; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.05); g.gain.setValueAtTime(loud, at + long); g.gain.setTargetAtTime(0, at + long, 0.07);
  HORNS[kind].forEach((f, i) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = 9 * (hash(i) - 0.5); o.frequency.setValueAtTime(f * off * 0.94, at); o.frequency.linearRampToValueAtTime(f * off, at + 0.07); o.frequency.setValueAtTime(f * off, at + long); o.frequency.linearRampToValueAtTime(f * off * 0.93, at + long + 0.25); o.connect(low); o.start(at); o.stop(at + long + 0.5); });
}
function play(ctx, desk, out, song, a, b, when) { perform(desk, song, a, b, when); for (const e of song.between(a, b)) if (e.who === 'horn') blow(ctx, out, e, Math.max(ctx.currentTime + 0.02, when(e.beat)), song.second); }

/** So many beats of it, from `from`, not live: [left, right]. */
export async function renderSound(score, from, beats, rate = 48000) {
  const song = songOf(score), ctx = new OfflineAudioContext(2, Math.ceil(beats * song.second * rate), rate); rehearse(ctx, song).forEach((job) => job());
  const desk = createDesk(ctx, { second: song.second }), out = ctx.createGain(); desk.out.connect(out).connect(ctx.destination); play(ctx, desk, out, song, from, from + beats - 1e-6, (b) => (b - from) * song.second + 0.01);
  const made = await ctx.startRendering(); return [made.getChannelData(0), made.getChannelData(1)];
}

/** The clock everything is drawn to. With the sound off it is the page's own; with it on, it is what is coming out of the speakers now. */
export class Player {
  constructor(score) { Object.assign(this, { score, bpm: BPM, volume: 0.7, playing: false, sounding: false, held: 0, ctx: null }); setInterval(() => this.schedule(), 40); }
  /** From a click: makes the instruments, a few at a time (`breathe` is awaited between), and turns the sound on. */
  async open(breathe) {
    if (!this.ctx) { this.ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(); this.loud = this.ctx.createGain(); this.loud.connect(this.ctx.destination); this.setVolume(this.volume); }
    const { ctx } = this; ctx.resume().catch(() => {}); const jobs = rehearse(ctx, songOf(this.score, this.bpm)); let i = 0;
    while (i < jobs.length) { const until = performance.now() + 9; while (i < jobs.length && performance.now() < until) jobs[i++](); await breathe(i / jobs.length); }
  }
  setVolume(v) { this.volume = v; this.loud?.gain.setTargetAtTime(v * v * 1.4, this.ctx.currentTime, 0.02); }
  setSounding(on) { const beat = this.beat(); this.sounding = on; this.go(beat); }
  setTempo(bpm) { const beat = this.beat(); this.bpm = bpm; this.go(beat); }
  setPlaying(on) { const beat = this.beat(); this.playing = on; this.go(beat); }
  /** Goes on from `beat`, as it now is. */
  go(beat) {
    this.held = beat; this.song = songOf(this.score, this.bpm); this.wall = performance.now() / 1000;
    if (this.gate) { const { gate, ctx } = this; gate.gain.setTargetAtTime(0, ctx.currentTime, 0.02); setTimeout(() => gate.disconnect(), 300); this.gate = null; }
    if (!this.playing || !this.sounding) return;
    const { ctx, song } = this; rehearse(ctx, song).forEach((job) => job()); this.desk = createDesk(ctx, { second: song.second }); this.gate = ctx.createGain(); this.desk.out.connect(this.gate).connect(this.loud); this.zero = ctx.currentTime + 0.12 - beat * song.second; this.done = beat; this.even = null; this.schedule();
  }
  schedule() {
    if (!this.gate) return; const { ctx, song } = this, now = (ctx.currentTime - this.zero) / song.second, until = now + (document.hidden ? 1.6 : 0.28) / song.second;
    // (What a sleeping page was too late for is let go, not played in a heap.)
    if (now - this.done > 0.5) this.done = now; if (until <= this.done) return; play(ctx, this.desk, this.gate, song, this.done, until, (b) => this.zero + b * song.second); this.done = until;
  }
  beat() {
    if (!this.playing) return this.held; const wall = performance.now() / 1000; if (!this.gate) return this.held + ((wall - this.wall) * this.bpm) / 60;
    // The audio clock goes in steps; the wall clock is even, and is kept to it.
    const { ctx } = this, off = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - DESK - wall; if (this.even === null || Math.abs(off - this.even) > 0.06) this.even = off; else this.even += (off - this.even) * 0.05;
    return Math.max(this.held, (wall + this.even - this.zero) / this.song.second);
  }
}
