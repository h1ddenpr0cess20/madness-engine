/** The desk: the band's notes as buffers, a track for each player, two echoes, and what is between them and the speakers. */
import { BANK, record } from './band.js';
import { perform } from './perform.js';
import Recorder from './recorder.js?worker&inline';

/** Each player's track: how loud, how much of it goes to the room, and to the spring. */
const TRACKS = { drums: [0.72, 0.12], metal: [2.4, 0.03], hall: [1, 0.6], bass: [0.62, 0], guitar: [2.3, 0.06, 0.3], strum: [1.5, 0.08, 0.2], organ: [1.9, 0.2], brass: [1.7, 0.35], horn: [2.6, 0.35], vibes: [2.5, 0.35], blows: [0.72, 0.2] };
const ON = { bass: 'bass', fuzz: 'bass', guitar: 'guitar', mute: 'strum', tremolo: 'guitar', organ: 'organ', reed: 'organ', stab: 'brass', horn: 'horn', hat: 'metal', open: 'metal', ride: 'metal', bell: 'metal', vibes: 'vibes', snap: 'hall', rattle: 'hall', tick: 'hall', whoosh: 'blows', smack: 'blows', boom: 'blows', clack: 'blows', breath: 'blows' };
/** What the music cannot start without. */
export const NEEDED = ['room', 'spring', 'kick', 'snare', 'ghost', 'hat', 'open', 'ride', 'tom', 'whoosh', 'smack', 'bass', 'guitar'];

/**
 * All the notes, as they come in: `bank[name][i]` is an AudioBuffer. They are made in workers; where the page may not have any (a frame that is kept apart
 * from its own address, as some hosts do), or one of them says nothing, they are made here, a few at a time.
 */
export function createBank(rate, { workers = 2, patience = 6000 } = {}) {
  const bank = {}, keep = ({ name, i, sides }) => { (bank[name] ??= [])[i] ??= bufferOf(sides, rate); };
  async function here(part) { const slices = 40; for (let j = 0; j < slices; j++) { record(rate, (name, i, sides) => keep({ name, i, sides }), part + workers * j, workers * slices); await new Promise((r) => { setTimeout(r); }); } }
  const away = (part) => new Promise((done, failed) => {
    const w = new Recorder(), quit = (then, e) => { clearTimeout(timer); w.terminate(); then(e); }, timer = setTimeout(() => quit(failed, new Error('the recorder says nothing')), patience);
    w.onmessage = ({ data }) => { clearTimeout(timer); if (data) keep(data); else quit(done); }; w.onerror = (e) => { e.preventDefault?.(); quit(failed, new Error(e.message || 'the recorder stopped')); }; w.postMessage({ rate, part, parts: workers });
  });
  return { bank, ready: Promise.all(Array.from({ length: workers }, (_, part) => away(part).catch(() => here(part)))) };
}
export function bufferOf(sides, rate) { const b = new AudioBuffer({ length: sides[0].length, numberOfChannels: 2, sampleRate: rate }); sides.forEach((x, i) => b.copyToChannel(x, i)); return b; }

/** An echo at the rate of whatever it is played on: a convolver, unlike a source, takes no other. (As loud as it was: it is a sum over its samples.) */
function fitted(echo, rate) {
  const k = echo.sampleRate / rate; if (k === 1) return echo;
  return bufferOf([0, 1].map((c) => { const x = echo.getChannelData(c); return Float32Array.from({ length: Math.floor((x.length - 1) / k) }, (_, i) => { const at = i * k, j = Math.floor(at), u = at - j; return k * (x[j] * (1 - u) + (x[j + 1] ?? 0) * u); }); }), rate);
}

/** The last thing before the speakers: it brings the band together, and holds the loudest down. */
export function createPress(ctx, to) {
  const inn = ctx.createGain(), glue = ctx.createDynamicsCompressor(), cut = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), warm = ctx.createWaveShaper(), top = ctx.createDynamicsCompressor(), end = ctx.createGain(), set = (c, t, r, a, e, k) => { c.threshold.value = t; c.ratio.value = r; c.attack.value = a; c.release.value = e; c.knee.value = k; };
  inn.gain.value = 0.55; set(glue, -16, 2, 0.015, 0.2, 10); cut.type = 'highpass'; cut.frequency.value = 36; low.type = 'lowshelf'; low.frequency.value = 95; low.gain.value = -4.5; high.type = 'highshelf'; high.frequency.value = 2600; high.gain.value = 4.5; warm.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.15) / 1.02); set(top, -5, 14, 0.002, 0.09, 3); end.gain.value = 0.74;
  inn.connect(glue).connect(cut).connect(low).connect(high).connect(warm).connect(top).connect(end).connect(to); return inn;
}

export function createDesk(ctx, bank, to) {
  const out = ctx.createGain(), band = ctx.createGain(), room = ctx.createConvolver(), spring = ctx.createConvolver(), tracks = {}; let turn = 0;
  room.normalize = spring.normalize = false; room.buffer = fitted(bank.room[0], ctx.sampleRate); spring.buffer = fitted(bank.spring[0], ctx.sampleRate); band.connect(out); room.connect(out); out.connect(to);
  for (const [name, [level, wet, drip]] of Object.entries(TRACKS)) { const t = tracks[name] = ctx.createGain(); t.gain.value = level; t.connect(name === 'blows' ? out : band); if (wet) { const s = ctx.createGain(); s.gain.value = wet; t.connect(s).connect(room); } if (drip) { const s = ctx.createGain(); s.gain.value = drip * 1.4; t.connect(s).connect(spring); } }
  spring.connect(band);
  /** Plays `what` at `time`: `n` the note, `long` seconds, `k` how hard. */
  function play(what, time, { n, long, k = 1, pan = 0, slide = 0, shake = 0, fall = 0, take } = {}) {
    const of = BANK[what], notes = bank[what]; if (!notes) return; const i = of.from !== undefined ? Math.min(of.takes.length - 1, Math.max(0, Math.round((n - of.from) / of.by))) : take ?? turn++ % of.takes.length, buffer = notes[i]; if (!buffer) return;
    const s = ctx.createBufferSource(), v = ctx.createGain(), p = ctx.createStereoPanner(), at = Math.max(time, ctx.currentTime), rate = of.from !== undefined ? 2 ** ((n - of.from - i * of.by) / 12) : 1 + 0.03 * Math.sin(turn * 2.3), r = s.playbackRate, to2 = (semis) => rate * 2 ** (semis / 12); s.buffer = buffer;
    r.setValueAtTime(slide ? to2(slide) : rate, at); if (slide) r.exponentialRampToValueAtTime(rate, at + 0.09);
    if (shake && long > 0.3) for (let j = 0, t = at + 0.2; t < at + long; j++, t += 0.093) r.linearRampToValueAtTime(to2(j ? (j % 2 ? 1 : -1) * shake * Math.min(1, j / 4) : 0), t);
    if (fall && long) { r.setValueAtTime(rate, at + long * 0.45); r.exponentialRampToValueAtTime(to2(-fall), at + long + 0.05); }
    v.gain.setValueAtTime(k, at); if (long) { v.gain.setValueAtTime(k, at + long); v.gain.setTargetAtTime(0, at + long, 0.025); }
    p.pan.value = Math.min(1, Math.max(-1, pan)); s.connect(v).connect(p).connect(tracks[ON[what] ?? 'drums']); s.start(at); if (long) s.stop(at + long + 0.2);
  }
  /** The band gets out of the way of the biggest blows. */
  const duck = (time, k) => { const t = Math.max(time, ctx.currentTime); band.gain.setTargetAtTime(1 - k, t, 0.004); band.gain.setTargetAtTime(1, t + 0.05, 0.12); };
  return { ctx, out, play, duck, close() { out.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => { out.disconnect(); room.disconnect(); spring.disconnect(); }, 500); } };
}
/** `seconds` of `score`, an AudioBuffer: for films, and for measuring. */
export async function renderSound(score, SECOND, rate, seconds, music, from = 0) {
  const bank = {}; record(rate, (name, i, sides) => { (bank[name] ??= [])[i] = bufferOf(sides, rate); });
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), desk = createDesk(ctx, bank, createPress(ctx, ctx.destination)); perform(desk, score, from, from + seconds / SECOND, (b) => (b - from) * SECOND, SECOND, music); return ctx.startRendering();
}
