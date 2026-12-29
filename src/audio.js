/**
 * Sound made on the spot with Web Audio, no samples: what every one of the
 * rolling games builds its sounds on. A game's sounds are a few lines each
 * on top of this:
 *
 *     const audio = createAudio({ storageKey: 'my-game.muted' });
 *     addEventListener('pointerdown', () => audio.wake(), { once: true });
 *     const knock = (speed) => {
 *       const k = Math.min(1, speed / 12);
 *       audio.burst({ length: 0.07, freq: 700 + 900 * k, gain: 0.5 * k });
 *       audio.tone({ freq: 140 + 60 * k, to: 60, length: 0.12, gain: 0.5 * k });
 *     };
 *
 * Nothing can play until the page has had a click or a key (browsers
 * insist), so `wake()` is called on the first one; until then every sound
 * is quietly nothing. Two buses go to the speakers: `sfx` for the sounds and
 * `music` for the band (audio/band.js plays into `audio.music`). What comes
 * out of both is kept from clipping, however much is going on at once.
 *
 * There is more than bursts and tones: things struck, trodden on, broken and
 * blown up, worked out from what they are made of (audio/foley.js), each in
 * several takes; sounds with a place in the world; and a room to hear them in.
 *
 *     audio.setSpace('cave');
 *     audio.listen(camera, dt);                                   // every frame
 *     audio.hit('steel', { hard: 0.8, size: 0.4, position: crate.position });
 *     audio.step('gravel', { hard: running ? 0.8 : 0.4, gain: 0.3 });
 *     audio.blast({ size: 2, position: barrel.position });        // the music bows to it
 *     const place = audio.place(car.position, { size: 3 });       // something that goes on, and moves
 *     const motor = createMotor(audio, { ...MOTORS.v8, out: place.input });
 */
import { BEDS, bed, blast, footstep, impact, shatter, whoosh } from './audio/foley.js';
import { room } from './audio/synth.js';

/** A MIDI note's frequency: 69 is A above middle C. */
export const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

/**
 * A number the game hands the audio, made safe for an AudioParam: Web Audio
 * throws on anything not finite, and an exponential ramp can't reach zero.
 */
export const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
export const audible = (v) => Math.max(0.0001, finite(v, 0.0001));

/**
 * Rooms to hear things in: `die` seconds its low, middle and high sounds take to
 * go, `wait` before the first of it comes back, `size` how spread out that is,
 * and `wet` how much of it there is.
 */
export const SPACES = Object.freeze({
  room: { die: [0.45, 0.5, 0.35], wait: 0.004, size: 0.006, near: 0.45, wet: 0.16 },
  hall: { die: [1.9, 2.0, 1.1], wait: 0.022, size: 0.02, near: 0.2, wet: 0.22 },
  cathedral: { die: [4.6, 4.2, 1.6], wait: 0.035, size: 0.05, near: 0.1, wet: 0.26 },
  cave: { die: [3.2, 2.4, 0.9], wait: 0.03, size: 0.045, near: 0.45, wet: 0.34 },
  tunnel: { die: [2.4, 2.6, 1.5], wait: 0.012, size: 0.03, near: 0.6, wet: 0.34 },
  street: { die: [0.9, 1.0, 0.5], wait: 0.030, size: 0.05, near: 0.8, wet: 0.13 },
  forest: { die: [0.6, 0.9, 0.35], wait: 0.045, size: 0.09, near: 0.2, wet: 0.08 },
});

/** How fast sound goes, in meters a second. */
const SOUND = 343;
/** How many takes there are of each sound, so that no two in a row are one. */
const TAKES = 4;
const near = (v, steps) => Math.round(Math.max(0, Math.min(1, finite(v, 0.7))) * steps) / steps;

/**
 * The last thing before the speakers: it holds down what is too loud, and
 * rounds off the little that gets by, so that nothing clips. Under -3 dB it
 * does nothing. Returns [the way in, the way out].
 */
function createLimiter(ctx) {
  const hold = ctx.createDynamicsCompressor();
  for (const [k, v] of Object.entries({ threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.004 })) hold[k].value = v;
  // (It wakes up holding everything down, and lets go at the speed of its release: quick for the first moment, so that the first sound is heard.)
  hold.release.setValueAtTime(0.09, ctx.currentTime + 0.04);
  // (A browser's compressor turns itself up to make up for what it takes away; this turns it back.)
  const even = ctx.createGain();
  even.gain.value = 10 ** ((-3 * (1 - 1 / 20) * 0.6) / 20);
  const wall = ctx.createWaveShaper();
  wall.curve = Float32Array.from({ length: 8193 }, (_, i) => {
    const x = i / 4096 - 1, a = Math.abs(x);
    return Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18));
  });
  hold.connect(even).connect(wall);
  return [hold, wall];
}

/**
 * @param options
 *   - `storageKey`: where in browser storage the mute switch is kept, or null not to keep it
 *   - `level`: the master level when not muted (0.8)
 *   - `volume`: { music, sfx }, each 0 to 1 (0.8, 0.9)
 *   - `glue`: a compressor on the sound effects, so a pile of them at once doesn't clip (false)
 *   - `limit`: keeps the whole of it from clipping (true)
 *   - `voices`: how many struck and played sounds there can be at once; past it the oldest is let go (48)
 *   - `space`: the room to begin in, from `SPACES`, or null for none (null)
 *   - `onWake`: (audio) => {} once the context exists: where a game makes its band and its loops
 */
export function createAudio({ storageKey = null, level = 0.8, volume = {}, glue = false, limit = true, voices = 48, space = null, onWake = null } = {}) {
  const levels = { music: 0.8, sfx: 0.9, ...volume };
  let ctx = null, master = null, sfx = null, music = null, noise = null;
  let bow = null, send = null, hall = null, wet = 0;
  let muted = false;
  const buffers = new Map(), last = new Map(), playing = new Set();
  const ear = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heard: false };
  const waiting = onWake ? [onWake] : [];

  try { if (storageKey) muted = globalThis.localStorage?.getItem(storageKey) === '1'; } catch {}

  const audio = {
    get ctx() { return ctx; },
    get sfx() { return sfx; },
    get music() { return music; },
    /** Two seconds of white noise, for bursts and loops. */
    get noise() { return noise; },
    get muted() { return muted; },
    /** The audio clock, in seconds; 0 before `wake()`. */
    now: () => (ctx ? ctx.currentTime : 0),

    /** Starts the sound, on the first click or key; resumes it if the browser has suspended it. */
    wake() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : level;
      if (limit) {
        const [into, out] = createLimiter(ctx);
        master.connect(into);
        out.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }
      sfx = ctx.createGain();
      sfx.gain.value = levels.sfx;
      if (glue) {
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -10;
        compressor.ratio.value = 6;
        sfx.connect(compressor).connect(master);
      } else {
        sfx.connect(master);
      }
      music = ctx.createGain();
      music.gain.value = levels.music;
      bow = ctx.createGain();
      music.connect(bow).connect(master);
      send = ctx.createGain();
      send.gain.value = 1;
      sfx.connect(send);

      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      if (space) audio.setSpace(space);
      for (const f of waiting.splice(0)) f(audio);
    },

    /** Runs `f(audio)` once the sound is awake: now, if it is. */
    onWake(f) {
      if (ctx) f(audio);
      else waiting.push(f);
    },

    /** Mutes or unmutes everything, and remembers it if there is a `storageKey`. */
    setMuted(on) {
      muted = Boolean(on);
      try { if (storageKey) globalThis.localStorage?.setItem(storageKey, muted ? '1' : '0'); } catch {}
      if (master) master.gain.setTargetAtTime(muted ? 0 : level, ctx.currentTime, 0.05);
      return muted;
    },
    toggleMute: () => audio.setMuted(!muted),

    /** How loud the music or the sound effects are (`which`: 'music' or 'sfx'), 0 to 1. */
    setVolume(which, value) {
      levels[which] = Math.max(0, Math.min(1, finite(value, levels[which])));
      const bus = which === 'music' ? music : sfx;
      if (bus) bus.gain.setTargetAtTime(levels[which], ctx.currentTime, 0.05);
    },

    /** The room everything but the music is heard in: a name in `SPACES`, one of your own like them, or null for none. */
    setSpace(name) {
      space = name;
      if (!ctx) return;
      const shape = typeof name === 'string' ? SPACES[name] : name, old = hall;
      if (old) {
        old.loud.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
        setTimeout(() => { try { send.disconnect(old.room); } catch {} old.loud.disconnect(); }, 900);
      }
      hall = null;
      wet = 0;
      if (!shape) return;
      const convolver = ctx.createConvolver(), loud = ctx.createGain();
      convolver.normalize = false;
      convolver.buffer = audio.buffer(`space ${JSON.stringify(shape)}`, (rate) => [0, 1].map((side) => room(rate, { ...shape, side })));
      wet = shape.wet ?? 0.2;
      loud.gain.setValueAtTime(0, ctx.currentTime);
      loud.gain.setTargetAtTime(wet, ctx.currentTime, 0.15);
      send.connect(convolver).connect(loud).connect(master);
      hall = { room: convolver, loud };
    },

    /** Where the listener is: `camera` or anything else with a `matrixWorld`. Given the frame's `dt`, how fast, too, for the pitch of what goes by. */
    listen(camera, dt = 0) {
      if (!ctx?.listener) return;
      const e = camera.matrixWorld.elements, l = ctx.listener, at = [e[12], e[13], e[14]];
      if (![...at, e[4], e[8]].every(Number.isFinite)) return;
      const still = !(dt > 0) || !ear.heard;
      [ear.vx, ear.vy, ear.vz] = still ? [0, 0, 0] : [(at[0] - ear.x) / dt, (at[1] - ear.y) / dt, (at[2] - ear.z) / dt];
      [ear.x, ear.y, ear.z] = at;
      ear.heard = true;
      if (l.positionX) {
        const set = { positionX: at[0], positionY: at[1], positionZ: at[2], forwardX: -e[8], forwardY: -e[9], forwardZ: -e[10], upX: e[4], upY: e[5], upZ: e[6] };
        for (const [k, v] of Object.entries(set)) l[k].setTargetAtTime(v, ctx.currentTime, 0.012);
      } else {
        l.setPosition(...at);
        l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]);
      }
    },

    /**
     * A place in the world to play into: `place.input` is an `out` for anything
     * here. `size` is how near, in meters, it is at its full loudness; past
     * that it is quieter, and duller for the air between, and more of what is
     * heard is the room. `sharp` hears it with two ears (an HRTF), which costs
     * more: it is so unless a dozen sounds are playing already. `move(position, dt)` as it moves, or as the listener does;
     * `muffle(k)`, 0 to 1, for a wall between; `doppler` is how much higher it
     * is heard for coming nearer; `remove()` when it is done with. Null before
     * `wake()`.
     */
    place(position, { size = 1, sharp = playing.size < 12, out = sfx } = {}) {
      if (!ctx) return null;
      const input = ctx.createGain(), dull = ctx.createBiquadFilter(), pan = ctx.createPanner(), far = ctx.createGain();
      dull.type = 'lowpass';
      dull.Q.value = 0.5;
      pan.panningModel = sharp ? 'HRTF' : 'equalpower';
      pan.distanceModel = 'inverse';
      pan.refDistance = size;
      pan.rolloffFactor = 1;
      input.connect(dull).connect(pan).connect(out);
      dull.connect(far).connect(send);
      let wall = 0, was = null, first = true;
      const at = { x: 0, y: 0, z: 0 };
      const place = {
        input, doppler: 1, distance: 0,
        move(p = at, dt = 0) {
          const x = finite(p.x, at.x), y = finite(p.y, at.y), z = finite(p.z, at.z), t = ctx.currentTime;
          const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z, d = place.distance = Math.hypot(dx, dy, dz);
          if (dt > 0 && was && d > 0.01) {
            const toward = -(((x - was.x) / dt - ear.vx) * dx + ((y - was.y) / dt - ear.vy) * dy + ((z - was.z) / dt - ear.vz) * dz) / d;
            place.doppler = SOUND / (SOUND - Math.max(-150, Math.min(150, toward)));
          }
          [at.x, at.y, at.z] = [x, y, z];
          was = { x, y, z };
          const put = (param, v) => { if (first) param.setValueAtTime(v, t); else param.setTargetAtTime(v, t, 0.015); };
          if (pan.positionX) { put(pan.positionX, x); put(pan.positionY, y); put(pan.positionZ, z); } else pan.setPosition(x, y, z);
          const reach = size / Math.max(size, d);
          put(dull.frequency, Math.max(250, 20000 * Math.exp(-d / 110) * (1 - wall) ** 2.5));
          put(input.gain, 1 - 0.55 * wall);
          // (The room gets quieter more slowly than the thing itself does, which is how far off is heard.)
          put(far.gain, Math.sqrt(reach) - reach);
          first = false;
          return place;
        },
        muffle(k) { wall = near(k, 100); return place.move(); },
        remove() { input.disconnect(); pan.disconnect(); far.disconnect(); },
      };
      return place.move(position);
    },

    /** The music gets out of the way: down to `to` of itself at once, for `hold` seconds, and `back` again after. */
    duck({ to = 0.4, hold = 0.12, back = 0.5, at = 0 } = {}) {
      if (!ctx) return;
      const t = ctx.currentTime + Math.max(0, finite(at));
      bow.gain.setTargetAtTime(Math.max(0, Math.min(1, finite(to, 0.4))), t, 0.012);
      bow.gain.setTargetAtTime(1, t + hold, Math.max(0.01, back / 3));
    },

    /** A sound kept by its name, made the first time it is asked for: `make(sampleRate)` gives a Float32Array, or one for each side. */
    buffer(name, make) {
      if (!ctx) return null;
      let b = buffers.get(name);
      if (!b) {
        const sides = [make(ctx.sampleRate)].flat();
        b = ctx.createBuffer(sides.length, sides[0].length, ctx.sampleRate);
        sides.forEach((d, i) => b.getChannelData(i).set(d));
        buffers.set(name, b);
      }
      return b;
    },

    /**
     * Plays a buffer, `at` seconds from now: `rate` how fast, `pan` -1 to 1, or
     * `position` for a place in the world, with `size` how near it is loudest.
     */
    play(buffer, { at = 0, gain = 0.5, rate = 1, pan = 0, position = null, size = 2, out = sfx } = {}) {
      if (!ctx || !buffer) return null;
      const t = ctx.currentTime + Math.max(0, finite(at)), s = ctx.createBufferSource(), g = ctx.createGain();
      let place = null, into = out;
      if (position) { place = audio.place(position, { size, out }); into = place.input; }
      s.buffer = buffer;
      s.playbackRate.value = Math.max(0.05, finite(rate, 1));
      g.gain.value = Math.max(0, finite(gain, 0.5));
      s.connect(g);
      if (pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, finite(pan)));
        g.connect(p).connect(into);
      } else g.connect(into);
      const voice = { stop(k = 0.02) { playing.delete(voice); g.gain.setTargetAtTime(0, ctx.currentTime, k); try { s.stop(ctx.currentTime + k * 6); } catch {} } };
      s.onended = () => { playing.delete(voice); g.disconnect(); place?.remove(); };
      playing.add(voice);
      if (playing.size > voices) playing.values().next().value.stop();
      s.start(t);
      return voice;
    },

    /** One of the takes of a sound, never the one just heard, and never quite at the same pitch. */
    take(name, make, { rate = 1, loose = 0.03, ...how } = {}) {
      if (!ctx) return null;
      const before = last.get(name) ?? -1;
      let k = Math.floor(Math.random() * TAKES);
      if (k === before) k = (k + 1) % TAKES;
      last.set(name, k);
      return audio.play(audio.buffer(`${name} ${k}`, (r) => make(r, k + 1)), { ...how, rate: rate * (1 + (Math.random() * 2 - 1) * loose) });
    },

    /** Something struck: `material` from `MATERIALS` (audio/foley.js), `size` meters across, `hard` 0 to 1. A harder blow is a brighter and a louder one. */
    hit(material, { hard = 0.7, size = 0.5, gain = 0.6, reach = 2, ...how } = {}) {
      const h = near(hard, 4), big = 2 ** (Math.round(Math.log2(Math.max(0.05, finite(size, 0.5))) * 2) / 2);
      return audio.take(`hit ${material} ${h} ${big}`, (r, seed) => impact(r, { material, hard: h, size: big, seed }), { ...how, size: reach, gain: gain * (0.25 + 0.75 * near(hard, 100)) });
    },
    /** A footstep on `material`; `hard` from a creep, 0, to a sprint, 1. */
    step(material, { hard = 0.5, weight = 1, gain = 0.35, ...how } = {}) {
      const h = near(hard, 3);
      return audio.take(`step ${material} ${h} ${weight}`, (r, seed) => footstep(r, { material, hard: h, weight, seed }), { ...how, gain: gain * (0.35 + 0.65 * near(hard, 100)) });
    },
    /** Something broken to pieces. */
    shatter(material = 'glass', { size = 0.6, gain = 0.6, reach = 3, ...how } = {}) {
      return audio.take(`shatter ${material} ${size}`, (r, seed) => shatter(r, { material, size, seed }), { ...how, size: reach, gain });
    },
    /** Something that goes off: `size` 0.1 a shot, 1 a grenade, 4 a building. The music bows to it, unless `duck` is false. */
    blast({ size = 1, gain = 0.9, reach = 6, duck = size >= 0.5, ...how } = {}) {
      const p = how.position, far = p ? Math.hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z) : 0;
      if (duck && far < 60) audio.duck({ to: Math.min(1, 0.3 + far / 85), hold: 0.12 + 0.1 * size, back: 0.6 + 0.3 * size, at: how.at });
      return audio.take(`blast ${size}`, (r, seed) => blast(r, { size, seed }), { ...how, size: reach, gain });
    },
    /** Something going by fast; `speed` 0 to 1. */
    whoosh({ speed = 0.5, body = 0.4, gain = 0.35, ...how } = {}) {
      const v = near(speed, 4);
      return audio.take(`whoosh ${v} ${body}`, (r, seed) => whoosh(r, { speed: v, body, seed }), { ...how, gain });
    },

    /**
     * Weather, or a fire, that goes on until it is stopped, silent until it is
     * turned up: 'rain', 'wind', 'fire' or 'sea'. `set({ gain, rate })`, `stop()`.
     */
    bed(kind, { out = sfx } = {}) {
      if (!ctx || !BEDS.includes(kind)) return null;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = audio.buffer(`bed ${kind}`, (r) => [0, 1].map((side) => bed(r, { kind, side })));
      s.loop = true;
      g.gain.value = 0;
      s.connect(g).connect(out);
      s.start(0, Math.random() * 5);
      return {
        gain: g,
        set({ gain: level, rate, smooth = 0.3 } = {}) {
          if (level !== undefined) g.gain.setTargetAtTime(Math.max(0, finite(level)), ctx.currentTime, smooth);
          if (rate !== undefined) s.playbackRate.setTargetAtTime(Math.max(0.05, finite(rate, 1)), ctx.currentTime, smooth);
        },
        stop() { g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); try { s.stop(ctx.currentTime + 0.8); } catch {} },
      };
    },

    /** Works sounds out before they are needed: `audio.prepare(() => { audio.hit('steel'); audio.blast(); })` makes every take of each, and plays none. */
    prepare(ask) {
      if (!ctx) return;
      const { play, take, duck } = audio;
      audio.play = () => null;
      audio.duck = () => {};
      audio.take = (name, make) => { for (let k = 0; k < TAKES; k++) audio.buffer(`${name} ${k}`, (r) => make(r, k + 1)); return null; };
      try { ask(audio); } finally { Object.assign(audio, { play, take, duck }); }
    },

    /**
     * A burst of filtered noise: a knock, a crash, a fizz, a whoosh. `type` is
     * the filter's (lowpass, highpass, bandpass), `sweep` where its frequency
     * goes by the end; it dies away over `length` seconds, `at` seconds from now.
     */
    burst({ at = 0, length = 0.1, type = 'lowpass', freq = 1000, q = 0.7, gain = 0.5, sweep = null, out = sfx } = {}) {
      if (!ctx) return;
      [at, length, freq, gain] = [Math.max(0, finite(at)), Math.max(0.01, finite(length, 0.1)), audible(freq), audible(gain)];
      if (sweep !== null) sweep = audible(sweep);
      const t = ctx.currentTime + at;
      const s = ctx.createBufferSource();
      s.buffer = noise;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(freq, t);
      if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + length);
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      s.connect(f).connect(g).connect(out);
      s.start(t, Math.random() * 1.5);
      s.stop(t + length + 0.05);
    },

    /**
     * A note: an oscillator (`type`: sine, square, sawtooth, triangle) at
     * `freq`, gliding to `to` if given, up in `attack` seconds and dying away
     * over `length`, `at` seconds from now. `vibrato` wobbles its pitch by
     * that many Hz, seven times a second (a twang, a buzz).
     */
    tone({ at = 0, freq = 440, to = null, length = 0.15, type = 'sine', gain = 0.3, attack = 0.004, vibrato = 0, out = sfx } = {}) {
      if (!ctx) return;
      [at, length, freq, gain] = [Math.max(0, finite(at)), Math.max(0.01, finite(length, 0.15)), audible(freq), audible(gain)];
      if (to !== null) to = audible(to);
      const t = ctx.currentTime + at;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
      if (finite(vibrato) > 0) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 7;
        const depth = ctx.createGain();
        depth.gain.value = vibrato;
        lfo.connect(depth).connect(o.frequency);
        lfo.start(t);
        lfo.stop(t + length + 0.05);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + length + 0.05);
    },

    /** A run of notes, MIDI numbers, `step` seconds apart: a jingle. Anything `tone` takes goes to every note. */
    jingle(notes, { step = 0.11, ...tone } = {}) {
      notes.forEach((n, i) => audio.tone({ ...tone, at: (tone.at ?? 0) + i * step, freq: NOTE(n) }));
    },

    /**
     * A sound that goes on until it is stopped, silent until it is turned up:
     * the roll of the ball, an engine, a crowd. Noise (`source: 'noise'`) or an
     * oscillator (`source: 'sawtooth'` and the rest) at `freq`, through
     * `filters` ([{ type, freq, q }], in order). `set({ gain, freq, filter })`
     * moves it smoothly (`filter` is the first filter's frequency); `stop()`
     * ends it. Null before `wake()`.
     */
    loop({ source = 'noise', freq = 55, filters = [], out = sfx } = {}) {
      if (!ctx) return null;
      let head;
      if (source === 'noise') {
        head = ctx.createBufferSource();
        head.buffer = noise;
        head.loop = true;
      } else {
        head = ctx.createOscillator();
        head.type = source;
        head.frequency.value = freq;
      }
      const chain = filters.map(({ type = 'lowpass', freq: f = 1000, q = 0.7 }) => {
        const node = ctx.createBiquadFilter();
        node.type = type;
        node.frequency.value = f;
        node.Q.value = q;
        return node;
      });
      const gain = ctx.createGain();
      gain.gain.value = 0;
      [head, ...chain, gain].reduce((a, b) => a.connect(b));
      gain.connect(out);
      head.start();
      return {
        source: head, filters: chain, gain,
        set({ gain: level, freq: f, filter, smooth = 0.05 } = {}) {
          const t = ctx.currentTime;
          if (level !== undefined) gain.gain.setTargetAtTime(Math.max(0, finite(level)), t, smooth);
          if (f !== undefined && head.frequency) head.frequency.setTargetAtTime(audible(f), t, smooth);
          if (filter !== undefined && chain[0]) chain[0].frequency.setTargetAtTime(audible(filter), t, smooth);
        },
        stop() {
          try { head.stop(); } catch {}
          gain.disconnect();
        },
      };
    },
  };
  return audio;
}
