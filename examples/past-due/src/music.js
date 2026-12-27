/** What he can hold them off to. Each style plays one bar at a time on the kit it is given (sound.js), in the wave's own key, chords and tune. */
export const MUSIC = { caper: 'Caper', standoff: 'Standoff', surf: 'Surf', acid: 'Acid', drums: 'Drums only', none: 'No music', own: 'Your own song…' };
export const FIRST = 'caper';

// A bar each, in D minor: [bass, the rest]. The last of a round wants to go home, and is not let.
const Dm = [38, [62, 65, 69]], Bb = [34, [62, 65, 70]], Gm = [31, [62, 67, 70]], A7 = [33, [61, 64, 67]], F = [41, [60, 65, 69]], C = [36, [60, 64, 67]], Eb = [39, [63, 67, 70]];
const ROUNDS = [[Dm, Dm, Bb, A7, Dm, Gm, Bb, A7], [Dm, C, Bb, A7, Dm, C, Gm, A7], [Dm, Gm, Dm, A7, Bb, Gm, Eb, A7], [Dm, F, Gm, Bb, Dm, F, Eb, A7]];
export const roundOf = (song, n) => ROUNDS[song][((n % 8) + 8) % 8];
/** Tunes, two bars each: [beat, note, beats]. */
const TUNES = [
  [[0, 74, 0.75], [0.75, 77, 0.75], [1.5, 80, 1], [2.5, 79, 0.5], [3, 77, 0.5], [3.5, 74, 1.4], [5.5, 73, 0.5], [6, 74, 1.6]],
  [[0, 81, 1], [1, 80, 0.5], [1.5, 81, 0.5], [2, 77, 1.4], [3.5, 74, 0.5], [4, 76, 1], [5, 73, 0.5], [5.5, 74, 2.2]],
  [[0.5, 69, 0.5], [1, 74, 0.5], [1.5, 77, 0.5], [2, 76, 1.5], [4, 74, 0.5], [4.5, 73, 0.5], [5, 74, 0.5], [5.5, 79, 0.5], [6, 77, 1.6]],
  [[0, 74, 0.5], [0.5, 74, 0.5], [1.5, 77, 0.5], [2, 79, 0.75], [2.75, 80, 0.75], [3.5, 81, 1.8], [5.5, 77, 0.5], [6, 74, 1.6]],
];
/** The two bars of a wave's tune that begin at bar `n`, moved to fit under the chords where it must. */
const tuneAt = (song, n, half) => TUNES[(song + Math.floor(n / 4)) % 4].filter(([x]) => Math.floor(x / 4) === half).map(([x, m, long]) => [x - half * 4, m, long]);
const RUNS = [[0, 0, 12, 0, 3, 0, 5, 6], [0, 12, 0, 7, 0, 10, 12, 7], [0, 3, 5, 6, 7, 6, 5, 3], [0, null, 0, 12, null, 0, 10, 12]], low = (n) => (n < 34 ? n + 12 : n);

function bandDrums({ kick, snare, hat }, { b, n, phase, dice }) {
  kick(b); kick(b + 2); kick(b + 2.5, 0.6); snare(b + 1); snare(b + 3); if (phase === 3) for (const x of [0.5, 1.5, 3.5]) kick(b + x, 0.6);
  for (let i = 0; i < 8; i++) hat(b + i / 2, i % 2 ? 1 : 0.6); if (n % 4 === 3) for (const [i, x] of [3.25, 3.5, 3.75].entries()) if (dice(i + 60) < 0.7) snare(b + x, 0.45 + 0.15 * i);
}
const PLAY = {
  caper(kit, bar) {
    const { b, n, song, up, full, chords: [root, chord] } = bar, { bass, brass, bell } = kit; bandDrums(kit, bar);
    RUNS[song].forEach((m, i) => m !== null && bass(b + i / 2, low(root) + up + m, 0.95, 0.24));
    if (full && n % 4 < 2) tuneAt(song, n, n % 4).forEach(([x, m, long]) => { brass(b + x, m + up, long, 1.1); brass(b + x, m - 12 + up, long, 0.65); bell(b + x, m + 12 + up, 0.6, 0.3); });
    else for (const x of [0, 1.5, 3]) chord.forEach((m) => brass(b + x, m + up, 0.4, 0.75));
  },
  drums: bandDrums,
  // Two of them in a street, and a horse somewhere.
  standoff(kit, { b, n, song, up, full, phase, dice, chords: [root, chord] }) {
    const { when, tone, noise, note, kick, snare, bell, SECOND } = kit, twang = (x, m, long, k = 1) => { for (const d of [-5, 6]) tone(when(x), note(m), long * SECOND + 0.25, 0.085 * k, { cut: 900, open: 2400, q: 2, detune: d, attack: 0.003, send: 0.55, pan: 0.2 + d / 40, hold: 0.05 }); };
    for (let i = 0; i < 4; i++) { kick(b + i, i % 2 ? 0.45 : 0.8); for (const x of [0.5, 0.75]) noise(when(b + i + x), 0.045, x === 0.5 ? 0.15 : 0.22, { freq: x === 0.5 ? 900 : 1250, q: 3, pan: -0.2, send: 0.15 }); }
    snare(b + 1, 0.55); snare(b + 3, 0.65); if (phase === 3) for (let i = 0; i < 4; i++) snare(b + 3 + i / 4, 0.25 + 0.12 * i);
    for (const [x, m] of [[0, 0], [0.5, 12], [0.75, 7], [1.5, 12], [2, 7], [2.5, 12], [2.75, 7], [3.5, 12]]) tone(when(b + x), note(low(root) + up + m), 0.3, 0.2, { type: 'triangle', cut: 700, open: 1500, hold: 0.05, pan: -0.1 });
    if (full && n % 4 < 2) tuneAt(song, n, n % 4).forEach(([x, m, long]) => { twang(b + x, m + up - 12, long, 1.3); if (phase === 3) tone(when(b + x), note(m + up + 12), long * SECOND * 1.1, 0.05, { type: 'sine', attack: 0.05, send: 0.9, pan: -0.3, hold: 0.6 }); });
    else { chord.forEach((m, i) => twang(b + i * 0.06, m + up - 12, 2, 0.7)); if (dice(4) < 0.6) twang(b + 2.5, chord[1] + up, 1, 0.8); }
    if (n % 8 === 7) bell(b + 2, 62 + up, 3, 1.3);
  },
  surf(kit, { b, n, song, up, full, dice, chords: [root, chord] }) {
    const { when, tone, note, kick, snare, hat, bass } = kit, pick = (x, m, k = 1) => tone(when(x), note(m), 0.16, 0.13 * k, { cut: 1100, open: 3000, q: 1.5, send: 0.7, pan: 0.25, hold: 0.05 });
    kick(b); kick(b + 1.5, 0.7); kick(b + 2); for (const x of [1, 2.5, 3]) snare(b + x, x === 2.5 ? 0.6 : 1); for (let i = 0; i < 8; i++) hat(b + i / 2, 0.9);
    [0, 0, 7, 7, 12, 7, 5, 3].forEach((m, i) => bass(b + i / 2, low(root) + up + m, 0.9, 0.2));
    // Every note picked twice, down the neck and back, or the tune.
    const tune = tuneAt(song, n, n % 2); for (let i = 0; i < 16; i++) { const x = i / 4; if (full && n % 4 < 2) { const at = tune.findLast(([y, , long]) => y <= x && x < y + long + 0.01); if (at) pick(b + x, at[1] + up - 12, i % 2 ? 0.75 : 1.15); } else pick(b + x, [...chord, chord[0] + 12][Math.floor(i / 2 + song) % 4] + up - (i > 7 && dice(9) < 0.5 ? 12 : 0), i % 2 ? 0.55 : 0.9); }
    if (n % 4 === 3) for (let i = 0; i < 4; i++) tone(when(b + 3 + i / 4), 210 - i * 28, 0.25, 0.4, { type: 'sine', fall: 90 - i * 10, over: 0.12, send: 0.4 });
  },
  acid(kit, { b, n, song, up, full, phase, dice, chords: [root, chord] }) {
    const { when, tone, noise, note, kick, hat } = kit, wide = 350 + 2400 * (0.5 - 0.5 * Math.cos((n / 8) * Math.PI));
    for (let i = 0; i < 4; i++) { kick(b + i, 1.05); hat(b + i + 0.5, 1.7); if (phase === 3) { hat(b + i + 0.25, 0.7); hat(b + i + 0.75, 0.7); } }
    for (const x of full ? [1, 3] : [3]) noise(when(b + x), 0.13, 0.3, { freq: 1500, q: 0.7, send: 0.35 });
    for (let i = 0; i < 16; i++) { const at = (i * 5 + song * 3) % 16; if (dice(-n * 3.1 / 17.3 + at + 70) < 0.22) continue; const jump = [0, 12, 0, 3, 0, 10, 0, 6][(at + song) % 8], slide = at % 5 === 0; tone(when(b + i / 4), note(low(root) + up + jump), slide ? 0.3 : 0.16, 0.2, { cut: 190, open: wide * (i % 3 ? 0.55 : 1), q: 13, send: 0.1, hold: 0.2, ...(slide && { fall: note(low(root) + up + jump + (at % 2 ? 12 : -5)), over: 0.2 }) }); }
    if (full && n % 4 > 1) for (const x of [0.75, 1.5, 2.75]) for (const q of chord) tone(when(b + x), note(q + up + 12), 0.14, 0.045, { cut: 700, open: 2600, send: 0.7, pan: x > 1 ? 0.3 : -0.3 });
  },
};
/** The styles by name. (A Map, so that a name out of the address finds one of these or nothing.) */
export const STYLES = new Map(Object.entries(PLAY));
/** `name` if it is music that is made here, or the first there is. */
export const musicOf = (name) => Object.keys(MUSIC).find((k) => k === name && k !== 'own') ?? FIRST;
