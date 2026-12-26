/** What he can train to. Each style plays one bar at a time on the kit it is given (sound.js), in the night's own key, chords and patterns. */
export const MUSIC = { boombap: 'Boom bap', trap: 'Trap', techno: 'Techno', eighties: 'Eighties', drums: 'Drums only', none: 'No music', own: 'Your own song…' };
export const FIRST = 'boombap';

// Four bars round, all in A minor and moved from there: [bass, the rest].
const Am = [45, [57, 60, 64]], F = [41, [57, 60, 65]], G = [43, [55, 59, 62]], Dm = [50, [57, 62, 65]], E = [40, [56, 59, 64]], Bb = [46, [58, 62, 65]];
const ROUNDS = [[Am, Am, F, E], [Am, F, Dm, E], [Am, Am, Bb, Am], [Am, G, F, E]];
/** A sixteenth's place in the bar, the odd ones late: that is the swing. */
const swung = (i) => i / 4 + (i % 2 ? 0.055 : 0);

const BAP = [[[0, 7, 10], [0, 3, 10, 15]], [[0, 10], [0, 6, 7, 10]], [[0, 3, 10], [0, 7, 9, 10]], [[0, 2, 10], [0, 5, 10, 11]]];
const LOOPS = [[[0, 0], [3, 2], [6, 1], [8, 2], [11, 0], [14, 1]], [[0, 2], [2, 1], [4, 0], [10, 1], [12, 2]], [[0, 0], [1, 1], [2, 2], [8, 2], [9, 1], [10, 0]], [[0, 1], [6, 2], [7, 1], [12, 0], [14, 2]]];
function bapDrums({ when, tone, noise }, { b, n, song, phase, dice }) {
  for (const i of BAP[song][n % 2]) { const at = when(b + swung(i)), k = i ? 0.8 : 1; tone(at, 118, 0.26, 1.05 * k, { type: 'sine', fall: 44, over: 0.07 }); noise(at, 0.018, 0.3 * k, { freq: 2600 }); }
  for (const x of [1, 3]) { const at = when(b + x) + 0.008; noise(at, 0.17, 0.62, { freq: 1900, q: 0.5, send: 0.22 }); noise(at, 0.09, 0.26, { type: 'highpass', freq: 5000 }); tone(at, 205, 0.13, 0.5, { type: 'triangle', fall: 150, over: 0.05 }); }
  for (let i = 0; i < 16; i++) { const on = i % 2 === 0; if (on || phase === 3 || dice(i + 20) < 0.22) noise(when(b + swung(i)), on && i % 4 === 2 ? 0.07 : 0.035, on ? (i % 4 ? 0.13 : 0.09) : 0.05, { type: 'highpass', freq: 8200, pan: 0.2 }); }
}
const keys = ({ when, tone, note }, at, n, k = 1) => { tone(when(at), note(n), 0.62, 0.15 * k, { type: 'triangle', cut: 900, open: 1800, send: 0.25, pan: -0.15 }); tone(when(at), note(n) * 2.005, 0.3, 0.05 * k, { type: 'sine', send: 0.25, pan: -0.15 }); };
/** A bass that small speakers have something of too. */
const sub = ({ when, tone, note, SECOND }, at, n, beats, k = 1, to = 0) => { const more = to ? { fall: note(to), over: beats * SECOND * 0.7 } : {}; tone(when(at), note(n), beats * SECOND, 0.62 * k, { type: 'sine', ...more }); tone(when(at), note(n + 12), beats * SECOND, 0.17 * k, { type: 'triangle', cut: 420, open: 500, ...(to && { fall: note(to + 12), over: more.over }) }); };

const PLAY = {
  boombap(kit, bar) {
    const { b, n, song, up, full, phase, dice, chords: [low, chord] } = bar, { tone, when, note } = kit;
    bapDrums(kit, bar);
    for (const [i, x, long] of [[0, 0, 0.7], [7, 0, 0.4], [10, n % 2 ? -5 : 7, 0.55], ...(n % 4 === 3 ? [[14, -2, 0.4]] : [])]) sub(kit, b + swung(i), low + up - 12 + x, long);
    for (const [i, c] of LOOPS[song]) keys(kit, b + swung(i), chord[c] + up + 12 * (i === 0 && n % 2), 1);
    // Horns, short and all together, and later a line of strings over the top.
    if (full && n % 4 === 2 && dice(1) < 0.8) for (const i of [0, 3, 6]) for (const q of chord) for (const d of [-8, 7]) tone(when(b + swung(i)), note(q + up + 12), 0.2, 0.05, { cut: 1200, open: 2200, attack: 0.012, detune: d, send: 0.4, pan: 0.2 });
    if (phase >= 3) for (const d of [-9, 8]) tone(when(b), note(chord[(n + song) % 3] + up + 24), 4 * kit.SECOND, 0.028, { cut: 1700, open: 900, attack: 0.12, detune: d, send: 0.7, pan: d / 20 });
  },
  drums: bapDrums,
  trap(kit, { b, n, song, up, full, phase, dice, chords: [low, chord] }) {
    const { when, tone, noise, note, SECOND } = kit, low808 = [[0, 1.75, 2.5], [0, 0.75, 3], [0, 1.5, 2.75], [0, 2.5, 3.5]][song];
    low808.forEach((x, i) => { const last = i === 2 && n % 2, root = low + up - 12; tone(when(b + x), 160, 0.12, 0.75, { type: 'sine', fall: 50, over: 0.05 }); sub(kit, b + x, root, ((low808[i + 1] ?? 4) - x) * 0.95, 1.05, last ? root + 7 : 0); });
    noise(when(b + 2), 0.2, 0.6, { freq: 1500, q: 0.6, send: 0.35 }); noise(when(b + 2) + 0.012, 0.13, 0.4, { type: 'highpass', freq: 3500, send: 0.2 }); tone(when(b + 2), 210, 0.12, 0.35, { type: 'triangle', fall: 160, over: 0.05 });
    for (let i = 0; i < 8; i++) { const roll = i > 0 && dice(i + 30) < (phase === 3 ? 0.35 : 0.16) ? (dice(i + 40) < 0.5 ? 3 : 4) : 1; for (let j = 0; j < roll; j++) noise(when(b + i / 2 + j / (2 * roll)), 0.03, 0.13 * (roll > 1 ? 0.5 + j / roll / 2 : i % 2 ? 0.7 : 1), { type: 'highpass', freq: 8500, pan: roll > 1 ? 0.35 : 0.15 }); }
    if (full && n % 2) noise(when(b + 3.5), 0.22, 0.09, { type: 'highpass', freq: 7000, pan: -0.2 });
    // A bell, cold and a little off, going round two bars.
    for (const [x, c] of n % 2 ? [[0, 2], [1.5, 1], [3, 0]] : [[0, 0], [0.75, 1], [1.5, 2], [2.5, 1]]) { const q = note(chord[(c + song) % 3] + up + 24); tone(when(b + x), q, 1.1, 0.085, { type: 'sine', send: 0.7, pan: 0.25 }); tone(when(b + x), q * 2.76, 0.35, 0.03, { type: 'sine', send: 0.5, pan: 0.25 }); }
    if (full) for (const q of chord) for (const d of [-8, 7]) tone(when(b), note(q + up), 4.4 * SECOND, 0.026, { cut: 420, open: 300, attack: 0.3, detune: d, send: 0.6, pan: d / 12 });
  },
  techno(kit, { b, n, song, up, full, phase, dice, chords: [low, chord] }) {
    const { when, tone, noise, note } = kit, wide = 500 + 1900 * (0.5 - 0.5 * Math.cos((n / 8) * Math.PI));
    for (let i = 0; i < 4; i++) { tone(when(b + i), 145, 0.3, 1.05, { type: 'sine', fall: 47, over: 0.07 }); noise(when(b + i), 0.012, 0.3, { freq: 3500 }); noise(when(b + i + 0.5), 0.13, 0.17, { type: 'highpass', freq: 7000, pan: 0.15 }); }
    for (const x of full ? [1, 3] : [3]) noise(when(b + x), 0.15, 0.38, { freq: 1600, q: 0.7, send: 0.35 });
    if (phase === 3) for (let i = 0; i < 16; i++) noise(when(b + i / 4), 0.03, i % 4 === 2 ? 0.02 : 0.07, { type: 'highpass', freq: 9500, pan: -0.25 });
    for (let i = 0; i < 16; i++) { const d = (x) => dice(((i * 7 + song) % 16) + x) ; if (i % 4 === 0) continue; const jump = [0, 0, 12, 0, 3, 0, 10, 12][(i * 5 + song * 3) % 8]; tone(when(b + i / 4), note(low + up - 12 + jump), 0.16 + 0.1 * (d(50) < 0.3), 0.3, { cut: 220, open: wide * (i % 3 ? 0.6 : 1), q: 8, send: 0.06 }); }
    if (full) for (const [i, k] of [[3, 1], [6, 0.7], [11, 0.9], [14, 0.5]]) for (const q of chord) tone(when(b + i / 4), note(q + up + 12), 0.16, 0.055 * k, { cut: 700, open: 2200, send: 0.6, pan: i % 2 ? -0.3 : 0.3 });
  },
};
/** The styles by name. (A Map, so that a name out of the address finds one of these or nothing.) */
export const STYLES = new Map(Object.entries(PLAY));
/** `name` if it is music that is made here, or the first there is. */
export const musicOf = (name) => Object.keys(MUSIC).find((k) => k === name && k !== 'own') ?? FIRST;
export const roundOf = (song, n) => ROUNDS[song][n % 4];
