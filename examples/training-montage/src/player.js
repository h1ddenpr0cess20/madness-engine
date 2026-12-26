/** The live sound, and the clock everything is drawn to: `beat()` is the one coming out of the speakers now, not the one being worked on. */
import { BEATS } from './score.js';
import { createDesk, createPress, perform } from './sound.js';

/** How far ahead it is played, seconds; with the page hidden, where timers come once a second; and with nobody at the controls to be kept waiting. */
const AHEAD = 0.2, HIDDEN = 1.7, ALONE = 0.8, PICKUP = 0.35;

export class Player {
  constructor() { this.ctx = null; this.volume = 0.8; this.score = null; this.alone = false; this.marks = []; }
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

  play(score, bpm) {
    this.stop(); this.open();
    // (Everything of this playing goes through a gate of its own, so that stopping stops what is ringing.)
    this.gate = this.ctx.createGain(); this.gate.connect(this.desk.master); this.wet = this.ctx.createGain(); this.wet.connect(this.desk.room);
    this.score = score; this.marks = [{ time: this.ctx.currentTime + PICKUP, beat: 0, bpm }]; this.done = 0; this.smooth = null; this.schedule();
  }
  stop() {
    if (!this.playing) return; const { gate, wet, ctx } = this; this.score = null;
    for (const g of [gate, wet]) { g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => g.disconnect(), 400); }
  }
  setTempo(bpm) { if (!this.playing || this.marks.at(-1).bpm === bpm) return; const beat = this.done, time = this.when(beat); this.marks = [...this.marks.filter((m) => m.beat < beat).slice(-6), { time, beat, bpm }]; }
  /** `part` from the next bar that nothing has been played of yet. */
  change(part, how) { if (this.playing) this.score.change(part, Math.ceil((this.done + 0.3) / BEATS) * BEATS, how); }
  schedule() {
    if (!this.playing) return;
    const now = this.ctx.currentTime, until = this.at(now + (document.hidden ? HIDDEN : this.alone ? ALONE : AHEAD));
    // (What a sleeping page was too late for is let go, not played in a heap.)
    this.done = Math.max(this.done, this.at(now) - 0.1);
    if (until <= this.done) return;
    perform({ ...this.desk, master: this.gate, room: this.wet }, this.score, this.done, until, (b) => this.when(b), 60 / this.marks.at(-1).bpm);
    this.done = until; this.score.prune(until);
  }
  beat() {
    const { ctx } = this, wall = performance.now() / 1000, off = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - wall;
    // The audio clock goes in steps; the wall clock is even, and is kept to it.
    if (this.smooth === null || Math.abs(off - this.smooth) > 0.06) this.smooth = off; else this.smooth += (off - this.smooth) * 0.05;
    return this.at(wall + this.smooth);
  }
}
