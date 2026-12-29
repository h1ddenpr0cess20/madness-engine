/**
 * The clock everything is drawn to, and the sound. With the sound on the clock is what is coming out of the speakers now; without, it is the
 * wall's. `t` is how far into the sessions he is, in seconds at the usual pace; `pace` how much faster than that it goes.
 */
import { chores, createDesk, createMaster, perform } from './sound.js';

const AHEAD = 0.25, HIDDEN = 1.8;
/** Works out what is struck, a little whenever the page has nothing else to do, so that the first beat does not have to wait for it. */
function prepare(rate) { const jobs = chores(rate), idle = globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 60)), one = () => { jobs.shift()?.(); if (jobs.length) idle(one); }; idle(one); }
const wall = () => performance.now() / 1000;

export class Player {
  constructor(sessions) { this.sessions = sessions; this.t = 0; this.pace = 1; this.playing = false; this.loud = false; this.volume = 0.8; this.music = 'disco'; this.ctx = null; this.marks = []; this.smooth = null; prepare(48000); setInterval(() => this.schedule(), 40); document.addEventListener('visibilitychange', () => this.schedule()); }
  get heard() { return this.loud && this.ctx?.state === 'running'; }
  /** From a click: browsers ask for one before the first sound. */
  open() {
    if (!this.ctx) { const Sound = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!Sound) return; const ctx = this.ctx = new Sound({ latencyHint: 'interactive' }); this.level = ctx.createGain(); this.level.connect(ctx.destination); this.level.gain.value = 0; this.desk = createDesk(ctx, createMaster(ctx, this.level)); ctx.onstatechange = () => this.anchor(); prepare(ctx.sampleRate); }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  setLoud(on) { if (on) this.open(); this.anchor(() => { this.loud = on && Boolean(this.ctx); }); this.level?.gain.setTargetAtTime(this.loud ? this.volume ** 2 * 1.5 : 0, this.ctx.currentTime, 0.03); }
  setVolume(v) { this.volume = v; if (this.loud) this.level.gain.setTargetAtTime(v ** 2 * 1.5, this.ctx.currentTime, 0.03); }
  setMusic(m) { this.anchor(() => { this.music = m; }); }
  /** What time it is on the clock that is being kept to. */
  clock() {
    const w = wall(); if (!this.heard) { this.smooth = null; return w; }
    const { ctx } = this, off = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - w;
    // The audio clock goes in steps; the wall clock is even, and is kept to it.
    if (this.smooth === null || Math.abs(off - this.smooth) > 0.06) this.smooth = off; else this.smooth += (off - this.smooth) * 0.05; return w + this.smooth;
  }
  now() { if (!this.playing) return this.t; const c = this.clock(), m = this.marks.findLast((q) => q.time <= c) ?? this.marks[0]; return Math.max(0, m.t + (c - m.time) * m.pace); }
  when(t) { const m = this.marks.findLast((q) => q.t <= t + 1e-9) ?? this.marks[0]; return m.time + (t - m.t) / m.pace; }
  /** Starts the count again from where he is (or `t`), whatever is changed meanwhile; what was still to sound is let go. */
  anchor(change = () => {}, t = this.now()) {
    if (this.gate) { const { gate, wet, ctx } = this; for (const g of [gate, wet]) { g.gain.setTargetAtTime(0, ctx.currentTime, 0.02); setTimeout(() => g.disconnect(), 300); } this.gate = null; }
    change(); this.t = t; this.smooth = null; this.marks = [{ time: this.clock(), t, pace: this.pace }]; this.done = t; if (!this.playing) return;
    if (this.heard) { const { ctx } = this; this.gate = ctx.createGain(); this.gate.connect(this.desk.master); this.wet = ctx.createGain(); this.wet.connect(this.desk.room); this.schedule(); }
  }
  play() { if (this.loud) this.open(); this.anchor(() => { this.playing = true; }); }
  pause() { this.anchor(() => { this.playing = false; }); }
  seek(t) { this.anchor(undefined, Math.max(0, t)); }
  setPace(pace) { this.anchor(() => { this.pace = pace; }); }
  schedule() {
    if (!this.playing || !this.gate || !this.heard) return;
    const { ctx } = this, now = ctx.currentTime, m = this.marks.at(-1), at = (time) => m.t + (time - m.time) * m.pace, until = at(now + (document.hidden ? HIDDEN : AHEAD));
    // (What a sleeping page was too late for is let go, not played in a heap.)
    this.done = Math.max(this.done, at(now) - 0.05); if (until <= this.done) return;
    perform({ ...this.desk, master: this.gate, room: this.wet }, this.sessions, this.done, until, (t) => this.when(t), { pace: this.pace, music: this.music }); this.done = until;
  }
}

/** A coach's voice, if the browser has one: what is next, when to go, and to change sides. */
export function createCoach() {
  const synth = globalThis.speechSynthesis, has = Boolean(synth && globalThis.SpeechSynthesisUtterance); let was = null, half = null;
  const say = (words) => { try { synth.cancel(); const u = new SpeechSynthesisUtterance(words); u.lang = 'en-US'; u.rate = 1.03; const voices = synth.getVoices(), voice = voices.find((v) => v.lang === 'en-US' && v.default) ?? voices.find((v) => v.lang === 'en-US'); if (voice) u.voice = voice; synth.speak(u); } catch { /* It goes on without one. */ } };
  return {
    has, hush() { was = null; try { synth?.cancel(); } catch { /* Nothing to hush. */ } },
    at(seg, beat) {
      if (!has) return; const key = `${seg.at}/${seg.move?.id}`;
      if (key !== was) { const first = was === null; was = key; half = null; if (first && beat > 4) return; const m = seg.move;
        if (seg.kind === 'intro') say(`${seg.title}. ${seg.count} rounds.`); else if (seg.kind === 'ready') say(seg.change ? 'Other side.' : seg.set > 1 ? `Rest. Set ${seg.set}.` : `Next, ${m.name}. ${m.cues[0]}.`); else if (seg.kind === 'work') say('Go.'); else if (seg.kind === 'hold') say('Ease in, and breathe.'); else if (seg.kind === 'done') say('Done. Well worked.'); }
      if ((seg.kind === 'work' || seg.kind === 'hold') && half !== key && beat > seg.beats / 2 && seg.long > 24) { half = key; if (beat < seg.beats / 2 + 4) say(`Halfway. ${seg.move.cues.at(-1)}.`); }
    },
  };
}
