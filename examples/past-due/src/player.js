/** The live sound, and the clock everything is drawn to: `beat()` is the one coming out of the speakers now, not the one being worked on. */
import { BEATS } from './score.js';
import { FIRST } from './music.js';
import { createDesk, createPress, perform } from './sound.js';

/** How far ahead it is played, seconds; with the page hidden, where timers come once a second; and with nobody at the controls to be kept waiting. (`ahead` is raised for a machine that is slow to draw.) */
const AHEAD = 0.13, HIDDEN = 1.7, ALONE = 0.8, PICKUP = 0.35;

export class Player {
  constructor() { this.ctx = null; this.volume = 0.8; this.score = null; this.alone = false; this.ahead = AHEAD; this.marks = []; this.music = FIRST; this.track = null; this.song = null; }
  /** Whether it is the listener's own song that he fights to. */
  get own() { return this.music === 'own' && this.track !== null; }
  /** What a defense goes at: a song keeps its own tempo. */
  paceOf(defense) { return this.own ? this.track.bpm : defense.bpm; }
  get playing() { return this.score !== null; }
  /** Makes the sound, the first time (from a click: browsers ask for one). */
  open() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const ctx = this.ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)({ latencyHint: 'interactive' }); ctx.resume().catch(() => {});
    this.loud = ctx.createGain(); this.loud.connect(ctx.destination); this.setVolume(this.volume);
    this.desk = createDesk(ctx, createPress(ctx, this.loud));
    setInterval(() => this.schedule(), 40); document.addEventListener('visibilitychange', () => this.schedule());
  }
  setVolume(v) { this.volume = v; this.loud?.gain.setTargetAtTime(v * v * 1.4, this.ctx.currentTime, 0.02); }
  // Where the tempo changed: { time, beat, bpm }.
  at(time) { const m = this.marks.findLast((q) => q.time <= time) ?? this.marks[0]; return m.beat + ((time - m.time) * m.bpm) / 60; }
  when(beat) { const m = this.marks.findLast((q) => q.beat <= beat) ?? this.marks[0]; return m.time + ((beat - m.beat) * 60) / m.bpm; }

  /** `into`: seconds into the song to go on from. */
  play(score, bpm, into = 0) {
    this.stop(); this.open();
    // (Everything of this playing goes through a gate of its own, so that stopping stops what is ringing.)
    this.gate = this.ctx.createGain(); this.gate.connect(this.desk.master); this.wet = this.ctx.createGain(); this.wet.connect(this.desk.room);
    this.score = score; this.marks = [{ time: this.ctx.currentTime + PICKUP, beat: 0, bpm }]; this.done = 0; this.last = -1; this.smooth = null; if (this.own) this.sing(into); this.schedule();
  }
  /** The song, from its first beat (or a bar further on), round and round in whole bars. */
  sing(into) {
    const { track: { buffer, bpm, offset, gain }, ctx } = this, bar = (BEATS * 60) / bpm, source = ctx.createBufferSource(), level = ctx.createGain(), loud = ctx.createGain(), bars = Math.floor((buffer.duration - offset) / bar), start = offset + (bars > 0 ? Math.max(0, Math.floor((into - offset) / bar)) % bars : 0) * bar;
    source.buffer = buffer; source.loop = true; if (bars > 0) { source.loopStart = offset; source.loopEnd = offset + bars * bar; }
    level.gain.value = gain; source.connect(loud).connect(level).connect(this.loud); source.start(this.marks[0].time, start);
    this.song = { source, level, loud, time: this.marks[0].time, start, from: offset, round: bars > 0 ? bars * bar : buffer.duration };
  }
  /** How far into the song is being heard now, seconds. */
  get into() { const { ctx, song } = this; return song ? song.from + ((song.start - song.from + Math.max(0, ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - song.time)) % song.round) : 0; }
  stop() {
    if (!this.playing) return; const { gate, wet, ctx, song } = this; this.score = null; this.song = null;
    if (song) song.source.stop(ctx.currentTime + 0.3);
    for (const g of [gate, wet, ...(song ? [song.level] : [])]) { g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => g.disconnect(), 400); }
  }
  setTempo(bpm) { if (!this.playing || this.marks.at(-1).bpm === bpm) return; const beat = this.done, time = this.when(beat); this.marks = [...this.marks.filter((m) => m.beat < beat).slice(-6), { time, beat, bpm }]; }
  /** `part` from the next bar that nothing has been played of yet. */
  change(part, how) { if (this.playing) this.score.change(part, Math.ceil((this.done + 0.3) / BEATS) * BEATS, how); }
  /** He does `act` on the next half beat that nothing has been played of yet; pressed quicker than that, they queue, up to two beats of them. */
  strike(act, how) {
    if (!this.playing) return; const beat = Math.max(Math.ceil((this.done + 0.03) * 2) / 2, this.last + 0.5); if (beat > this.done + 2.5) return;
    this.last = act === 'slam' ? (this.score.slam(beat) ?? this.last) : this.score.strike(act, beat, how);
  }
  schedule() {
    if (!this.playing) return;
    const now = this.ctx.currentTime, until = this.at(now + (document.hidden ? HIDDEN : this.alone ? ALONE : this.ahead));
    // (What a sleeping page was too late for is let go, not played in a heap.)
    this.done = Math.max(this.done, this.at(now) - 0.1);
    if (until <= this.done) return;
    perform({ ...this.desk, master: this.gate, room: this.wet }, this.score, this.done, until, (b) => this.when(b), 60 / this.marks.at(-1).bpm, this.own ? 'none' : this.music);
    // The song goes far off for the moment before he comes down, and when they have cut him off.
    if (this.song) for (let b = Math.ceil(this.done / BEATS) * BEATS; b < until; b += BEATS) this.song.loud.gain.setTargetAtTime(({ hush: 0.15, dark: 0.1 })[this.score.sceneAt(b).name] ?? 1, Math.max(now, this.when(b)), 0.04);
    this.done = until; this.score.prune(until);
  }
  beat() {
    const { ctx } = this, wall = performance.now() / 1000, off = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - wall;
    // The audio clock goes in steps; the wall clock is even, and is kept to it.
    if (this.smooth === null || Math.abs(off - this.smooth) > 0.06) this.smooth = off; else this.smooth += (off - this.smooth) * 0.05;
    return this.at(wall + this.smooth);
  }
}
