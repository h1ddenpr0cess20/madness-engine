/** The live sound, and the clock everything is drawn to: `beat()` is the one coming out of the speakers now, not the one being worked on. */
import { BEATS, SECOND } from './score.js';
import { createDesk, createPress, perform } from './sound.js';

/** How far ahead it is played, seconds; with the page hidden, where timers come once a second; and with nobody at the controls to be kept waiting. */
const AHEAD = 0.25, HIDDEN = 1.7, ALONE = 0.8, PICKUP = 0.35;

export class Player {
  constructor() { this.ctx = null; this.volume = 0.8; this.score = null; this.alone = false; this.tape = null; }
  get playing() { return this.score !== null; }
  /** Makes the sound, the first time (from a click: browsers ask for one). */
  open() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const ctx = this.ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)({ latencyHint: 'interactive' }); ctx.resume().catch(() => {});
    this.loud = ctx.createGain(); this.loud.connect(ctx.destination); this.setVolume(this.volume); this.press = createPress(ctx, this.loud);
    setInterval(() => this.schedule(), 40); document.addEventListener('visibilitychange', () => this.schedule());
  }
  setVolume(v) { this.volume = v; this.loud?.gain.setTargetAtTime(v * v * 1.4, this.ctx.currentTime, 0.02); }
  when(beat) { return this.zero + beat * SECOND; }
  play(score) {
    this.stop(); this.open();
    // (Everything of this playing goes through a gate of its own, so that stopping stops what is ringing.)
    this.gate = this.ctx.createGain(); this.gate.connect(this.press); this.desk = createDesk(this.ctx, this.gate);
    this.score = score; this.zero = this.ctx.currentTime + PICKUP; this.done = 0; this.smooth = null; this.schedule();
  }
  stop() { if (!this.playing) return; const { gate, ctx } = this; this.score = null; gate.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => gate.disconnect(), 400); }
  /** Another night, from the next bar that nothing has been played of yet. */
  skip() { if (this.playing) this.score.skip(Math.ceil((this.done + 0.3) / BEATS) * BEATS); }
  schedule() {
    if (!this.playing) return;
    const now = this.ctx.currentTime, until = (now + (document.hidden ? HIDDEN : this.alone ? ALONE : AHEAD) - this.zero) / SECOND;
    // (What a sleeping page was too late for is let go, not played in a heap.)
    this.done = Math.max(this.done, (now - this.zero) / SECOND - 0.1);
    if (until <= this.done) return;
    perform(this.desk, this.score, this.done, until, (b) => this.when(b), this.tape);
    this.done = until; this.score.prune(until);
  }
  beat() {
    const { ctx } = this, wall = performance.now() / 1000, off = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - wall;
    // The audio clock goes in steps; the wall clock is even, and is kept to it.
    if (this.smooth === null || Math.abs(off - this.smooth) > 0.06) this.smooth = off; else this.smooth += (off - this.smooth) * 0.05;
    return (wall + this.smooth - this.zero) / SECOND;
  }
}
