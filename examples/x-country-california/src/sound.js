import { createAudio, NOTE } from 'madness-engine/audio';

/** All the noises, made on the spot; the engine included; and what is on the radio. */
export function createSound() {
  const audio = createAudio({ storageKey: 'x-country-california.muted', glue: true });
  const { tone, burst } = audio, r = () => Math.random();
  // The lobby music: four chords that sound like a loading screen.
  const LOBBY = [[57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71]];
  let mood = null, beat = 0, due = 0, motor = null, wind = null;

  /** One of the kit's: 'kick', 'snare', 'hat', 'tom', 'crash', `at` seconds from now. */
  function drum(which, at = 0, gain = 1, out = audio.sfx) {
    if (which === 'kick') tone({ at, freq: 150, to: 45, length: 0.16, gain: 0.6 * gain, out });
    else if (which === 'snare') { burst({ at, length: 0.14, type: 'highpass', freq: 1400, gain: 0.34 * gain, out }); tone({ at, freq: 220, to: 150, length: 0.08, type: 'triangle', gain: 0.25 * gain, out }); }
    else if (which === 'hat') burst({ at, length: 0.045, type: 'highpass', freq: 7500, gain: 0.13 * gain, out });
    else if (which === 'tom') tone({ at, freq: 190, to: 90, length: 0.22, gain: 0.5 * gain, out });
    else burst({ at, length: 0.9, type: 'highpass', freq: 4200, gain: 0.26 * gain, out });
  }
  const sound = {
    audio, drum,
    get ticking() { return audio.ctx?.state === 'running'; },
    now: audio.now,
    tick() { tone({ freq: 520, to: 430, length: 0.04, type: 'triangle', gain: 0.12 }); },
    pick() { tone({ freq: 440, length: 0.06, type: 'triangle', gain: 0.18 }); tone({ at: 0.06, freq: 660, length: 0.09, type: 'triangle', gain: 0.18 }); },
    page() { burst({ length: 0.3, type: 'bandpass', freq: 900, sweep: 3200, q: 0.8, gain: 0.16 }); },
    voice(pitch) { tone({ freq: pitch * (0.88 + 0.28 * r()), to: pitch * (0.8 + 0.3 * r()), length: 0.065, type: 'square', gain: 0.045 }); },
    buzz() { for (const at of [0, 0.22]) tone({ at, freq: 92, length: 0.16, type: 'square', gain: 0.12, attack: 0.02 }); },
    ding() { tone({ freq: 880, length: 0.11, gain: 0.12 }); tone({ at: 0.05, freq: 1320, length: 0.14, gain: 0.09 }); },
    honk() { for (const at of [0, 0.24]) { tone({ at, freq: 330, to: 270, length: 0.19, type: 'sawtooth', gain: 0.16, attack: 0.02 }); tone({ at, freq: 494, to: 420, length: 0.17, type: 'square', gain: 0.07, attack: 0.02 }); } },
    press() { for (let i = 0; i < 5; i++) burst({ at: i * 0.12, length: 0.09, freq: 500 + i * 90, gain: 0.26 }); drum('kick', 0.68); },
    good() { audio.jingle([72, 76, 79], { step: 0.06, length: 0.13, type: 'triangle', gain: 0.17 }); },
    bad() { audio.jingle([58, 55, 51], { step: 0.09, length: 0.16, type: 'square', gain: 0.08 }); },
    hurt() { burst({ length: 0.12, freq: 700, gain: 0.45 }); tone({ freq: 210, to: 70, length: 0.24, type: 'sawtooth', gain: 0.16 }); },
    whoosh() { burst({ length: 0.22, type: 'bandpass', freq: 600, sweep: 2400, gain: 0.26 }); },
    slam() { drum('kick'); burst({ length: 0.2, freq: 900, gain: 0.6 }); tone({ freq: 90, to: 38, length: 0.3, gain: 0.5 }); },
    step() { burst({ length: 0.035, freq: 420 + 240 * r(), gain: 0.07 }); },
    jump() { tone({ freq: 260, to: 560, length: 0.16, type: 'triangle', gain: 0.17 }); },
    coin() { tone({ freq: 2093, length: 0.5, type: 'triangle', gain: 0.1 }); tone({ at: 0.02, freq: 3136, length: 0.6, gain: 0.06 }); },
    sting() { audio.jingle([48, 54, 60], { step: 0.13, length: 0.5, type: 'sawtooth', gain: 0.07 }); },
    win() { audio.jingle([60, 64, 67, 72, 76, 79], { step: 0.08, length: 0.24, type: 'triangle', gain: 0.17 }); },
    /** The truck's horn: two trumpets a little out of tune with each other. */
    horn() { for (const [f, g] of [[233, 0.15], [294, 0.12], [370, 0.06]]) { tone({ freq: f * 0.97, to: f, length: 0.75, type: 'sawtooth', gain: g, attack: 0.03 }); } burst({ length: 0.5, type: 'bandpass', freq: 900, q: 0.7, gain: 0.08 }); },
    rumble() { burst({ length: 0.05, freq: 190, gain: 0.3 }); },
    crunch() { burst({ length: 0.35, freq: 420, gain: 0.4 }); burst({ at: 0.12, length: 0.3, freq: 260, gain: 0.3 }); },
    siren() { for (let i = 0; i < 3; i++) { tone({ at: i * 0.5, freq: 620, to: 1150, length: 0.26, type: 'triangle', gain: 0.1 }); tone({ at: i * 0.5 + 0.25, freq: 1150, to: 620, length: 0.26, type: 'triangle', gain: 0.1 }); } },
    squelch() { burst({ length: 0.09, type: 'bandpass', freq: 2100, q: 2, gain: 0.14 }); tone({ at: 0.08, freq: 1250, length: 0.05, type: 'square', gain: 0.03 }); },
    air() { burst({ length: 0.55, type: 'highpass', freq: 3000, gain: 0.22 }); },
    beep() { tone({ freq: 1050, length: 0.28, type: 'square', gain: 0.035 }); },
    /** The diesel, at `rpm` with the pedal at `throttle`, `jake` notches of engine brake on; null stops it. */
    engine(rpm, throttle = 0, speed = 0, jake = 0) {
      if (rpm === null) { motor?.stop(); wind?.stop(); motor = wind = null; return; }
      if (!sound.ticking) return;
      motor ??= audio.loop({ source: 'sawtooth', freq: 40, filters: [{ type: 'lowpass', freq: 240 }] });
      wind ??= audio.loop({ source: 'noise', filters: [{ type: 'bandpass', freq: 500, q: 0.4 }] });
      const f = rpm / 20;
      motor?.set({ freq: f, gain: 0.05 + 0.055 * throttle + (jake && speed > 6 ? 0.03 * jake : 0), filter: 190 + 260 * throttle + jake * 130 });
      wind?.set({ gain: Math.min(0.05, speed * 0.0016), filter: 380 + speed * 16 });
      if (jake && speed > 7 && Math.random() < 0.4) burst({ length: 0.03, freq: 160 + 40 * r(), gain: 0.05 * jake });
    },
    /** What is playing: null, 'lobby', 'road', 'night' or 'hurry'. */
    mood(next) { if (next !== mood) { mood = next; beat = 0; due = 0; } },
    update() {
      if (!mood || !sound.ticking) return;
      const now = audio.now(), step = { lobby: 0.3, road: 0.21, night: 0.34, hurry: 0.17 }[mood], out = audio.music;
      if (due < now - 0.3) due = now + 0.05;
      while (due < now + 0.15) {
        const at = Math.max(0, due - now), e = beat % 8, chord = LOBBY[Math.floor(beat / 8) % 4];
        if (e % 2 === 0) tone({ at, freq: NOTE(chord[[0, 2, 1, 2][e / 2]] - 24), length: step * 1.7, type: 'triangle', gain: 0.2, out });
        if (e % 4 === 2) for (const n of chord) tone({ at, freq: NOTE(n), length: step, type: 'triangle', gain: 0.032, out });
        if (e % 2 === 1 || mood === 'hurry') drum('hat', at, 0.5, out);
        if (mood === 'hurry' && e % 4 === 0) drum('kick', at, 0.5, out);
        if ((beat * 7) % 11 < (mood === 'road' ? 5 : 3)) tone({ at, freq: NOTE(chord[(beat * 5) % 4] + 12), length: step * 2, gain: 0.045, out });
        due += step * (e % 2 ? 0.86 : 1.14);
        beat++;
      }
    },
  };
  document.addEventListener('visibilitychange', () => { if (audio.ctx) document.hidden ? audio.ctx.suspend() : audio.ctx.resume(); });
  return sound;
}
