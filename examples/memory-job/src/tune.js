/**
 * The music: written a bar at a time as it is played, and never twice the same. A round has a key, chords, a riff and a tune of its own, all from its seed; the tune
 * comes back changed and in other hands, higher as the fight gets on; and each trick is played as what it is. Whatever lands is in it, on its beat.
 * A bar is a list of [beat, what is played (band.js), { n (note), long (beats), k (how hard), pan, slide, shake, fall }].
 */
import { hash } from './score.js';

export const MUSIC = { surf: 'Surf', spy: 'Spy jazz', western: 'Western', funk: 'Funk', stomp: 'Garage stomp', breaks: 'Breaks', drums: 'Drums only', none: 'No music', own: 'Your own song' };
export const FIRST = 'surf', musicOf = (name) => (Object.hasOwn(MUSIC, name ?? '') && name !== 'own' ? name : FIRST);
const KIT = new Set(['kick', 'snare', 'ghost', 'hat', 'open', 'ride', 'bell', 'crash', 'tom', 'snap', 'brush', 'rattle', 'timp', 'tick']);

// ——— Chords, by how far over the key note they stand and what is in them.
const m = [0, 3, 7], M = [0, 4, 7], D = [0, 4, 7, 10], m7 = [0, 3, 7, 10], m9 = [0, 3, 10, 14], h = [0, 3, 6, 10], M7 = [0, 4, 7, 11], D9 = [0, 4, 10, 14];
const MINOR = [0, 2, 3, 5, 7, 8, 10], HARMONIC = [0, 2, 3, 5, 7, 8, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], BLUES = [0, 3, 5, 6, 7, 10];
/** Rhythms of a tune, a bar each: [beat, how long]. The first of a set is roomy and the last is busy. */
const SAID = [
  [[0, 1.5], [1.5, 0.5], [2, 2]], [[0, 0.5], [0.5, 1.5], [2, 0.5], [2.5, 1.5]], [[0.5, 0.5], [1, 1], [2, 0.5], [2.5, 0.5], [3, 1]], [[0, 0.75], [0.75, 0.75], [1.5, 1], [2.5, 0.5], [3, 1]], [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 1], [2.5, 0.5], [3, 1]], [[0, 1], [1, 0.25], [1.25, 0.25], [1.5, 0.5], [2, 1], [3, 0.5], [3.5, 0.5]],
  [[0, 0.25], [0.25, 0.25], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 0.75], [2.75, 0.25], [3, 1]], [[0.5, 0.25], [0.75, 0.25], [1, 0.5], [1.5, 0.75], [2.5, 0.25], [2.75, 0.25], [3, 0.5], [3.5, 0.5]],
];
/** Where it goes from note to note, in steps of the scale. */
const BENDS = [[0, 1, 1, -1, -1, 2, -1, -1], [0, -1, -1, 1, 2, -1, -1, 1], [0, 2, -1, 2, -1, -1, 1, -2], [0, 1, 1, 1, -3, 1, 1, -1], [0, -2, 1, -2, 1, 3, -1, -1], [0, 4, -1, -1, -1, -1, 1, 1]];

/** `kits` go from easy to hard, a sixteenth to a letter: k kick, s snare, g ghost, h hat, o open, r ride, b bell, t tom, n snap, w brush. */
const STYLES = {
  surf: { scale: HARMONIC, swing: 0, lead: ['guitar', 'tremolo', 'organ', 'horn'], busy: [1, 6], progs: [[[0, m], [8, M], [5, m], [7, D]], [[0, m], [10, M], [8, M], [7, D]], [[0, m], [5, m], [0, m], [7, D]], [[0, m], [3, M], [8, M], [7, D]], [[5, m], [0, m], [8, M], [7, D]]],
    kits: [[['k.....k.k.......', '....s.......s...', 'h.h.h.h.h.h.h.h.'], ['k...k...k.k.k...', '....s.g.....s..g', 'r.r.r.r.r.r.r.r.']], [['k.....k.k.k.....', '....s..s....s..g', 'r.rrr.rrr.rrr.rr'], ['k..k..k...k.k...', '....s..g.g..s.s.', 'h.hhh.hhh.hhh.ho'], ['k.....k.k.......', 't.t.s.t.t.t.s.t.', 'r...r...r...r...']]] },
  spy: { scale: HARMONIC, swing: 0.15, lead: ['vibes', 'horn', 'guitar', 'reed'], busy: [0, 5], progs: [[[0, m9], [0, m7], [8, D9], [7, D]], [[0, m9], [5, m7], [2, h], [7, D]], [[0, m7], [1, M7], [0, m7], [7, D]], [[0, m9], [3, D9], [8, M7], [7, D]]],
    kits: [[['k...............', '....n.......n...', 'r...r.r.r...r.r.'], ['k.........g.....', '....w.......w...', 'r...r.r.r...r.r.']], [['k.....k...k.....', '..g.s..g..g.s...', 'r...r.r.r...r.r.'], ['k..g......k...k.', '....s..g....s.g.', 'b...r.r.b...r.r.']]] },
  western: { scale: MINOR, swing: 0, lead: ['tremolo', 'horn', 'guitar', 'vibes'], busy: [0, 3], progs: [[[0, m], [10, M], [8, M], [7, M]], [[0, m], [3, M], [10, M], [0, m]], [[0, m], [8, M], [3, M], [10, M]], [[0, m], [5, m], [10, M], [7, M]]],
    kits: [[['k.......k.......', '....g.gg....g.gg', '................'], ['k.......k..k....', '..gg..gg..gg..gg', '................']], [['k..k....k..k....', 'g.ggs.ggg.ggs.gg', '................'], ['k...k...k...k...', '..ggs.gg..ggs.gg', 'r...r...r...r...']]] },
  funk: { scale: DORIAN, swing: 0.03, lead: ['organ', 'horn', 'guitar', 'reed'], busy: [2, 7], progs: [[[0, m7], [0, m7], [5, D9], [5, D9]], [[0, m9], [0, m9], [3, M7], [5, D9]], [[0, m7], [10, M], [5, D9], [0, m7]], [[0, D9], [0, D9], [3, D9], [5, D9]]],
    kits: [[['k..k......k.....', '....s..g.g..s..g', 'h.h.h.h.h.h.h.o.'], ['k.k....k..k.....', '....s..g....s.g.', 'hhh.hhh.hhh.hhh.']], [['k..k..k...k..k..', '..g.s..g.g..s..g', 'hhhhhhhohhhhhhho'], ['k.k...g...k.k...', '....s..s.g..s..g', 'h.hhh.hhh.hhh.ho']]] },
  stomp: { scale: BLUES, swing: 0, lead: ['guitar', 'organ', 'horn', 'fuzz'], busy: [1, 6], riff: true, progs: [[[0, m], [0, m], [3, M], [5, M]], [[0, m], [10, M], [0, m], [5, M]], [[0, m], [3, M], [5, M], [8, M]]],
    kits: [[['k.......k.......', '....s.......s...', 'h.h.h.h.h.h.h.h.'], ['k...k...k...k...', '........s.......', 'h...h...h...h...']], [['k..k..k.k..k....', '....s.......s..s', 'o.o.o.o.o.o.o.o.'], ['k.k.....k.k.....', '....s.s.....s...', 'r.r.r.r.r.r.r.r.'], ['k...k...k...k...', 't.t.s.t.t.t.s.tt', 'r...r...r...r...']]] },
  breaks: { scale: MINOR, swing: 0.06, lead: ['vibes', 'reed', 'guitar', 'horn'], busy: [0, 4], progs: [[[0, m9], [8, M7], [5, m9], [7, m7]], [[0, m9], [0, m9], [8, M7], [8, M7]], [[0, m9], [3, M7], [10, D9], [8, M7]]],
    kits: [[['k.....k...k.....', '....s..g....s...', 'h.h.h.h.h.h.h.h.'], ['k.k.......k..k..', '....s..g.g..s...', 'h.h.h.hoh.h.h.h.']], [['k.k...g...kk....', '....s..g.g..s..g', 'r.r.r.r.r.r.r.r.'], ['k..k..k..k......', '....s..g..s..g.s', 'h.h.hhh.h.h.h.o.']]] },
};
const FUNKY = ['r..r..o...7.5.r.', 'r.....r.o..7..5.', 'r.r...7...o...57', 'r..7r...r.o.7.5.'], RIFFS = ['x..x..x.x.x...x.', 'x.x...x.xx..x...', 'xx.x..x...x.x.x.', 'x...x.x..x..x.xx'];

/** What is played in the bar from beat `b` of `score`, to `music`. */
export function compose(score, b, music) {
  const s = score.sceneAt(b), r = s.round, n = Math.round((b - r.from) / 4), into = b - s.from, out = [], style = STYLES[music] ?? STYLES.surf, { phase } = s, own = music in STYLES;
  const R = (i) => hash(r.seed * 1.31 + i * 7.77), V = (i) => hash(r.seed + n * 3.7 + i * 1.93), pick = (list, x) => list[Math.floor(x * list.length) % list.length];
  // Up a tone when it gets serious.
  const key = r.key + (phase >= 3 && R(1) < 0.7 ? 2 : 0), fold = (v, lo) => { let q = v; while (q < lo) q += 12; while (q >= lo + 12) q -= 12; return q; };
  const swung = (x) => { const w = Math.floor(x), f = x - w, z = style.swing; return w + (f < 0.5 ? f * (1 + 2 * z) : 0.5 + z + (f - 0.5) * (1 - 2 * z)); };
  const put = (x, what, p = {}, straight = false) => out.push([b + (straight ? x : swung(x)), what, p]);
  const prog = pick(style.progs, phase === 2 ? R(3) : R(2)), at = (i) => prog[((i % 4) + 4) % 4], [root, type] = at(n), [nextRoot] = at(n + 1), tonic = 40 + key, low = fold(40 + key + root, 28), heavy = phase >= 2 ? 1 : 0;
  /** A chord, close to the middle of the keyboard. */
  const voiced = (lo = 52, [q, t] = [root, type]) => t.map((v) => fold(tonic + q + v, lo)).sort((x, y) => x - y);
  const chord = (x, what, notes, p, straight) => notes.forEach((note, i) => put(x, what, { ...p, n: note, pan: (p.pan ?? 0) + (i - (notes.length - 1) / 2) * 0.22 }, straight));
  const drums = (rows, k = 1) => { const S = { k: 'kick', s: 'snare', g: 'ghost', h: 'hat', o: 'open', r: 'ride', b: 'bell', t: 'tom', n: 'snap', w: 'brush' }; for (const row of rows) [...row].forEach((c, i) => { if (S[c]) put(i / 4, S[c], { k: k * (c === 'g' ? 0.2 : c === 'h' || c === 'r' ? (i % 4 === 0 ? 0.85 : i % 2 ? 0.45 : 0.7) : 1) * (0.92 + 0.12 * V(i + 40)), ...(c === 't' ? { n: [48, 45, 41][Math.floor(V(9) * 3 + i / 6) % 3], pan: i / 8 - 1 } : {}) }); }); };
  /** The last `beats` of the bar, all over the kit. */
  const fill = (beats, k = 0.85) => { for (let i = 0, all = beats * 4; i < all; i++) { const x = 4 - beats + i / 4, u = i / all; if (V(i + 60) < 0.18) continue; const drum = V(i + 80) < 0.4 + 0.3 * R(7) ? 'snare' : 'tom'; put(x, drum, { k: k * (0.5 + 0.5 * u), ...(drum === 'tom' ? { n: 52 - Math.round(12 * u), pan: 0.8 - 1.6 * u } : {}) }); } put(4 - beats, 'kick', { k }); };

  // ——— The tune: four bars, the second like the first, the third not, the fourth coming home.
  function tune(phrase, up) {
    const lift = phrase % 2, lo = 59 + up, pool = []; for (let q = lo - 5; q < lo + 19; q++) if (style.scale.includes((((q - tonic) % 12) + 12) % 12)) pool.push(q);
    const near = (q, [f, t]) => pool.reduce((best, v, i) => (t.some((c) => (v - tonic - f - c) % 12 === 0) && Math.abs(v - q) < Math.abs((pool[best] ?? 999) - q) ? i : best), -1), theme = phase === 2 ? 20 : 10, [least, most] = style.busy, top = Math.min(SAID.length - 1, most + (phase >= 3 ? 1 : 0));
    const says = (i) => SAID[least + Math.floor(R(theme + i) * (top - least + 1))], bends = (i) => pick(BENDS, R(theme + 5 + i)), bar = n % 4, notes = []; let i = Math.max(0, near(lo + 3 + 7 * R(theme + 9) + 2 * (bar === 2) - 2 * (bar === 3), at(n)));
    const rhythm = bar === 3 ? (R(theme + 3) < 0.5 ? [[0, 0.5], [0.5, 0.5], [1, 3]] : [[0, 1], [1, 0.5], [1.5, 2.5]]) : says(bar === 2 ? 1 : 0), bend = bends(bar === 2 ? 1 : 0);
    rhythm.forEach(([x, long], j) => {
      i = Math.min(pool.length - 1, Math.max(0, i + bend[j % 8] * (lift && j > 1 && V(j) < 0.3 ? -1 : 1))); const strong = x % 2 === 0 || long >= 1; if (strong) { const c = near(pool[i], at(n)); if (c >= 0) i = c; }
      notes.push([x, pool[i], long]); if (lift && long === 1 && V(j + 9) < 0.35 && pool[i + 1]) { notes.at(-1)[2] = 0.5; notes.push([x + 0.5, pool[i + 1], 0.25], [x + 0.75, pool[i], 0.25]); }
    });
    return notes;
  }
  function lead(k = 1, who = null, up = null) {
    const phrase = Math.floor(n / 4), what = who ?? pick(style.lead, R(30) + (phrase + (phase > 2 ? 1 : 0)) / style.lead.length), high = up ?? (what === 'vibes' ? 12 : what === 'horn' ? -1 : what === 'fuzz' ? -19 : phase >= 3 && R(31) < 0.6 ? 12 : 0);
    for (const [x, note, long] of tune(phrase, high)) {
      const slow = long >= 1, p = { n: note, long: long * 0.94, k: k * (x % 1 ? 0.88 : 1), pan: -0.2, ...(slow && what !== 'organ' && what !== 'vibes' ? { shake: what === 'horn' ? 0.12 : 0.28 } : {}), ...(slow && what === 'guitar' && V(x + 5) < 0.5 ? { slide: V(x) < 0.5 ? -2 : -1 } : {}) };
      put(x, what === 'tremolo' && long < 0.75 ? 'guitar' : what === 'horn' && long < 0.6 ? 'stab' : what, { ...p, k: p.k * ({ vibes: 1.5, organ: 0.95, reed: 1.15, horn: 1.35, fuzz: 0.5, tremolo: 0.9 }[what] ?? 0.95) });
      if (what === 'horn' || (what === 'organ' && slow)) put(x, what === 'horn' && long < 0.6 ? 'stab' : what, { ...p, n: note - (type[1] === 4 ? 4 : 3) - 5, k: p.k * 0.6, pan: 0.3 });
    }
  }
  /** The riff: the same two bars all round long, but for its tail. */
  function riff(k = 1, high = true) {
    const row = pick(RIFFS, R(40 + (n % 2))), steps = [0, 0, 3, 5, 6, 5, 3, 10, 12]; let i = 0; [...row].forEach((c, j) => { if (c !== 'x') return; const q = j === 0 ? 0 : n % 4 === 3 && j > 9 ? [7, 6, 5, 3][i % 4] : steps[Math.floor(R(50 + j + 16 * (n % 2)) * steps.length)], long = 0.24 * Math.max(1, (row.indexOf('x', j + 1) + 16 - j) % 16 || 2); put(j / 4, 'fuzz', { n: fold(28 + key, 28) + q, long, k: 0.8 * k }); if (high) put(j / 4, 'guitar', { n: 52 + key + q, long, k: 0.62 * k, pan: 0.35 }); i++; });
  }
  function bass(k = 1) {
    const line = (list, what, l = 0.42) => list.forEach(([x, q, long]) => put(x, what, { n: q < 24 ? q + 12 : q, long: long ?? l, k: k * (x % 1 ? 0.85 : 1) })), fifth = low + (type[2] === 6 ? 6 : 7), next = fold(40 + key + nextRoot, 28), to = next + (Math.abs(next + 1 - low) < Math.abs(next - 1 - low) ? 1 : -1), third = low + type[1];
    if (music === 'surf') line([low, low, fifth, low, ...(V(2) < 0.5 ? [low + 12, fifth, third] : [low, third, fifth]), to].map((q, i) => [i / 2, q]), heavy ? 'fuzz' : 'bass');
    else if (music === 'spy') { line([low, V(1) < 0.5 ? third : low + 2, V(2) < 0.6 ? fifth : low + type.at(-1) % 12, to].map((q, i) => [i, q, 0.92]), 'bass'); if (V(3) < 0.4) put(2.5, 'bass', { n: low, long: 0.3, k: 0.6 * k }); }
    else if (music === 'western') line([[0, low, 0.9], [0.75, low, 0.2], [1, low, 0.8], [2, fifth - (fifth > 40 ? 12 : 0), 0.9], [2.75, low, 0.2], [3, n % 2 ? to : low, 0.8]], 'bass');
    else if (music === 'breaks') line([[0, low, 1.3], [1.5, low, 0.4], [2.5, V(1) < 0.5 ? fifth : low + 12, 0.7], ...(V(2) < 0.5 ? [[3.5, to, 0.4]] : [])], 'bass');
    else [...pick(FUNKY, R(60 + (n % 2)))].forEach((c, i) => { const q = { r: low, o: low + 12, 5: fifth, 7: low + 10 }[c]; if (q) put(i / 4, i % 8 && V(i) < 0.3 ? 'fuzz' : 'bass', { n: q, long: 0.22 + 0.2 * (i % 4 === 0), k: k * (i % 4 ? 0.8 : 1) }); });
  }
  function comp(k = 1) {
    if (music === 'surf') { if (R(70) < 0.5) for (const x of [0.5, 1.5, 2.5, 3.5]) chord(x, 'organ', voiced(55).slice(0, 3), { long: 0.2, k: 0.5 * k, pan: 0.3 }); else [0, 0.5, 0.75, 1.5, 2, 2.5, 2.75, 3.5].forEach((x) => chord(x, 'mute', voiced(52).slice(0, 2), { long: 0.2, k: 0.5 * k, pan: 0.45 })); }
    else if (music === 'spy') { for (const x of pick([[0.5, 2.5], [1.5, 3], [0, 1.5], [1.5, 3.5]], V(4))) chord(x, R(71) < 0.5 ? 'reed' : 'mute', voiced(54), { long: 0.4, k: 0.55 * k, pan: 0.35 }); }
    else if (music === 'western') { for (const x of [0, 0.5, 0.75, 1, 1.5, 1.75, 2, 2.5, 2.75, 3, 3.5, 3.75]) chord(x, 'mute', voiced(52).slice(0, 2 + (x % 1 === 0)), { long: 0.2, k: (x % 1 ? 0.3 : 0.5) * k, pan: 0.4 }); if (heavy) chord(0, 'horn', voiced(50).slice(0, 3), { long: 3.7, k: 0.55 * k }); }
    else if (music === 'funk') { [...pick(['..x.x..x..x.x...', 'x.xx..x...xx.x..', '..xx..x.x..x..xx'], R(72))].forEach((c, i) => c === 'x' && chord(i / 4, 'mute', voiced(57).slice(-3), { long: 0.12, k: 0.42 * k, pan: 0.5 })); if (n % 2) chord(1.5, 'organ', voiced(55), { long: 0.4, k: 0.5 * k, pan: -0.3 }); }
    else if (music === 'breaks') { chord(0, 'reed', voiced(55), { long: 3.6, k: 0.32 * k, pan: 0.2 }); voiced(67).forEach((q, i) => put([0.5, 1.25, 2, 3.25][i % 4], 'vibes', { n: q, k: 0.4 * k, pan: 0.5 - 0.3 * i })); }
    else if (heavy) for (const x of [0.5, 1.5, 2.5, 3.5]) chord(x, 'organ', voiced(52).slice(0, 3), { long: 0.22, k: 0.45 * k, pan: 0.35 });
  }
  const crash = (x, k = 0.7) => put(x, 'crash', { k }, true), kit = (level = heavy, k = 1) => { const all = style.kits[level]; drums(pick(all, R(80 + level) + (n % 8 > 3 ? 0.5 : 0)).map((row, j) => [...row].map((c, i) => (j < 2 && c === '.' && i % 2 && V(i + 17 * j) < 0.07 ? (j ? 'g' : 'k') : n % 4 === 3 && i > 11 && j < 2 ? '.' : c)).join('')), k); if (n % 4 === 3) fill(V(5) < 0.3 && heavy ? 2 : 1, 0.8 * k); };
  const stabs = (x, k = 1, p = {}) => { const c = voiced(54, V(x + 20) < 0.7 ? at(n) : [root, D]); chord(x, 'stab', [...c.slice(0, 3), c[0] + 12], { long: 0.3, k: 1.25 * k, ...p }, true); };

  // ——— Each scene, as what it is.
  const TRICKS = {
    slot() { for (let x = 0; x < 4; x++) if (into + x < 7) put(x, 'tick', { k: 0.5 - 0.1 * (x % 2), take: x % 2 }); if (!into) { put(0, 'bass', { n: low, long: 6.6, k: 0.6 }); [1.5, 2.5].forEach((x, i) => put(x, 'vibes', { n: 71 + key + 6 * i, k: 0.8 })); } else { put(0, 'vibes', { n: 70 + key, k: 0.8 }); put(1, 'vibes', { n: 76 + key, k: 0.85 }); put(3, 'guitar', { n: tonic, long: 1.4, k: 1.1, slide: -5, shake: 0.25 }); } },
    sneak() { const walk = into ? [47, 46, 45, 42] : [40, 43, 45, 46]; walk.forEach((q, x) => put(x, 'bass', { n: q + key - (R(90) < 0.5 ? 12 : 0), long: 0.6 })); for (const x of [1, 3]) put(x, 'snap', { k: 0.8 }); for (let x = 0; x < 4; x++) put(x, 'brush', { k: 0.7 }); for (const x of [0.65, 2.65]) if (V(x) < 0.8) chord(x, 'vibes', [63, 66, 71].map((q) => q + key + (into ? 1 : 0)), { k: 0.55 }); if (into) chord(0, 'horn', [51 + key, 57 + key], { long: 1.7, k: 1, fall: 1.5 }); else [2.5, 2.75, 3].forEach((x, i) => put(x, 'mute', { n: 59 - i + key, long: 0.4, k: 0.7 })); },
    eyes() { [0, 2].forEach((x, i) => { chord(x, 'stab', [52, 59, 63, 66].map((q) => q + key + i), { long: 0.4, k: 1.3 }, true); put(x, 'kick'); put(x, 'guitar', { n: tonic + i, long: 1.5, shake: 0.3 }); put(x, 'fuzz', { n: fold(tonic + i, 28), long: 1.1, k: 0.8 }); put(x + 0.5, 'rattle', { k: 0.5 }); }); crash(0, 0.5); },
    drop() { if (!into) { for (let i = 0; i < 32; i++) put(i / 8, 'ghost', { k: 0.08 + 0.42 * (i / 32) ** 2 }, true); const up = [12, 13, 15, 16, 18, 19, 21, 23]; up.forEach((q, i) => { put(i / 2, 'tremolo', { n: tonic + (R(91) < 0.5 ? q : up[7 - i]), long: 0.48, k: 0.6 + i * 0.05 }); put(i / 2, 'bass', { n: fold(tonic, 28) + (i >> 1), long: 0.4, k: 0.6 + i * 0.05 }); }); put(4 - 1.6 / 0.4, 'breath', { k: 0.45, until: 4 }); } else { crash(0, 0.9); riff(1); drums(style.kits[1][0]); } },
    ride() { const l = into; for (let i = 0; i < 16; i++) { const g = (l * 4 + i) / 32; if (l || i > 7) { put(i / 4, 'tom', { n: [45, 41, 45, 48, 41, 45][i % 6], k: 0.45 + 0.4 * g, pan: Math.sin(i * 1.3) * 0.5 }); put(i / 4, 'fuzz', { n: fold(tonic, 28) + [0, 1, 4, 5, 7, 8, 10, 12][Math.floor(g * 8)] + (i % 4 === 2 ? 12 : 0), long: 0.2, k: 0.7 }); } if (i % 4 === 0) { put(i / 4, 'kick'); if (l || i > 7) { put(i / 4, 'bell', { k: 0.8 }); put(i / 4 + 0.5, 'snare', { k: 0.55 }); chord(i / 4, 'organ', [0, 4, 7].map((q) => 52 + key + q + [0, 0, 1, 4, 5, 7, 8, 11][Math.floor(g * 8)]), { long: 0.9, k: 0.35 + 0.35 * g }); } } }
      const run = [0, 1, 4, 5, 7, 5, 4, 1, 4, 5, 7, 8, 10, 8, 7, 8, 10, 12, 13, 12, 13, 16, 17, 19]; for (let i = l ? 0 : 8; i < 16; i++) put(i / 4, 'guitar', { n: 64 + key + run[l * 4 + i - 8], long: 0.24, k: 0.75, pan: -0.25 }); if (l) put(0, 'breath', { k: 0.6, until: 4 }); },
    catch() { put(1, 'tick', { k: 0.8 }); put(2, 'tick', { k: 0.8, take: 1 }); put(2.5, 'vibes', { n: 70 + key, k: 0.6 }); },
    stolen() { if (!into) { chord(0, 'horn', [46, 52, 57, 61].map((q) => q + key), { long: 1.6, k: 1.4, fall: 6 }, true); crash(0, 0.8); const bells = [0, 3, 7, 10, 14, 9, 17, 12]; for (let i = 0; i < 8; i++) put(1.5 + i / 4, 'vibes', { n: 64 + key + bells[Math.floor(R(92) * 8 + i * 3) % 8], k: 1.1, pan: -0.5 + i / 7 }); } else { riff(0.8, false); drums(['k.....k.', '....s...', 'h.h.h.h.']); put(3, 'tick', { k: 0.7, take: 1 }); } },
    army() { const PILE = [0, 7, 12, 17, 22, 27, 32, 37]; for (let x = 0; x < 4; x++) { const l = into + x; if (l < 8) { const lots = 2 ** Math.min(3, l), last = l > 5; for (let j = 0; j < lots; j++) { put(x + j / lots, 'snare', { k: 0.42 - 0.07 * Math.min(3, l) + (j ? 0 : 0.3) }, true); if (j < 4) put(x + j / Math.min(4, lots), 'fuzz', { n: fold(tonic + PILE[l % 4], 28), long: 0.8 / Math.min(4, lots), k: 0.75 }, true); } put(x, 'kick'); chord(x, 'organ', PILE.slice(1, 3 + Math.min(4, l)).map((q) => tonic + q), { long: 0.9, k: 0.4 + l * 0.03 }); if (l > 2 && !last) chord(x, 'vibes', PILE.slice(2, 5).map((q) => tonic + 12 + q), { k: 0.4 }); } else { const c = [[0, m], [3, M], [5, M], [7, M]][x]; chord(x, 'stab', [...voiced(54, c), voiced(54, c)[0] + 12], { long: 0.4, k: 1.4 + 0.08 * x }, true); crash(x, 0.6 + 0.1 * x); put(x, 'kick', { k: 1.1 }); put(x, 'fuzz', { n: fold(tonic + c[0], 28), long: 0.45 }); put(x, 'guitar', { n: 64 + key + c[0], long: 0.9, k: 0.8, shake: 0.3 }); if (x < 3) [0.5, 0.75].forEach((d, i) => put(x + d, 'tom', { n: 50 - 4 * i, k: 0.8 })); } } },
    sword() { if (!into) { [[0, 0, 1.4], [1.5, 0, 0.4], [2, 3, 0.9], [3, 6, 0.45]].forEach(([x, q, long]) => put(x, 'fuzz', { n: fold(tonic, 28) + q, long, k: 1.05 })); put(0, 'kick'); put(1.5, 'kick'); put(2, 'snare'); for (let i = 0; i < 16; i++) put(2 + i / 8, 'timp', { n: 33 + (i > 8), k: 0.15 + 0.5 * (i / 16) ** 2 }, true); put(0, 'tremolo', { n: 52 + key, long: 3.3, k: 0.7, slide: -1 }); } else { chord(0, 'horn', [40, 47, 52, 53].map((q) => q + key + 3), { long: 1.8, k: 1.5, fall: 1 }, true); crash(0, 1); put(0, 'timp', { n: 33, k: 1 }); put(0, 'fuzz', { n: fold(tonic, 28), long: 2.8, k: 1.1 }); for (let i = 0; i < 12; i++) put(0.5 + i * 0.2, 'mute', { n: 64 + key + i / 2, long: 0.2, k: 0.35 + 0.05 * i, pan: 0.4 }, true); chord(0.5, 'organ', [64, 65, 70].map((q) => q + key), { long: 2.4, k: 0.5 }); crash(3, 0.8); stabs(3, 1.1); fill(1, 0.9); } },
    wind() { if (!into) { put(0, 'fuzz', { n: fold(tonic, 28), long: 3.5, k: 0.7, slide: 5 }); for (const x of [0, 0.35, 2, 2.35]) put(x, 'timp', { n: 33, k: x % 1 ? 0.4 : 0.6 }); put(2, 'vibes', { n: 77 + key, k: 0.6 }); } else { for (const x of [0, 0.35]) put(x, 'timp', { n: 33, k: x ? 0.35 : 0.55 }); put(0.5, 'breath', { k: 0.8, until: 3.6 }); } },
    hit() { if (!into) { crash(0, 1.1); chord(0, 'horn', [40, 47, 52, 59, 64, 66].map((q) => q + key + 3 * (q < 41)), { long: 3.2, k: 1.2 }, true); put(0, 'fuzz', { n: fold(tonic, 28), long: 3.6, k: 1.1 }); put(0, 'guitar', { n: tonic, long: 3.8, k: 1.2, shake: 0.2 }); put(0, 'timp', { n: 33, k: 1 }); for (let i = 0; i < 8; i++) put(2 + i / 4, 'tom', { n: 53 - i * 2, k: 0.5 + 0.05 * i, pan: 0.7 - i / 5 }); } else { put(0, 'kick'); crash(0, 0.4); put(0, 'tremolo', { n: 76 + key, long: 2.2, k: 0.5, fall: 7 }); put(2.6, 'vibes', { n: 95 + key, k: 0.8 }); } },
    rain() { drums(['k.....k.........', '........s.......', 'r...r...r...r...'], 0.85); bass(0.85); chord(0, 'reed', voiced(55), { long: 3.7, k: 0.5 }); lead(0.95, R(93) < 0.5 ? 'vibes' : 'tremolo', 12); if (!into) crash(0, 0.7); },
    home() { if (!into) { chord(0, 'reed', voiced(55), { long: 3.7, k: 0.35 }); lead(0.75, 'vibes', 12); } else { put(0, 'vibes', { n: 76 + key, k: 0.9 }); put(0, 'vibes', { n: 71 + key, k: 0.7 }); put(0, 'bass', { n: low, long: 3, k: 0.6 }); for (const x of [1, 3]) put(x, 'snap', { k: 0.6 }); } },
    coda() { if (!into) { put(2, 'vibes', { n: 70 + key, k: 0.7 }); put(2, 'bass', { n: fold(tonic, 28), long: 3, k: 0.6, slide: 2 }); } else put(1.6, 'guitar', { n: tonic, long: 2, k: 0.7, slide: -5, shake: 0.4 }); },
  };
  if (own || music === 'drums') {
    if (s.trick) TRICKS[s.name]();
    else if (s.name === 'strobe') { for (let x = 0; x < 4; x += 0.5) put(x, 'tick', { k: 0.6, take: (x * 2) % 2 }, true); put(0, 'fuzz', { n: low, long: 1.8, k: 0.7 }); for (let i = 0; i < 6; i++) put(0.5 + i / 4, 'mute', { n: 52 + key + root + i, long: 0.2, k: 0.4 + 0.08 * i }); }
    else if (s.name === 'pinwheel') { for (let i = 0; i < 12; i++) { put(i / 3, 'tom', { n: [43, 47, 50][i % 3] + (i >> 2), k: 0.5 + 0.03 * i, pan: Math.sin((i / 3) * Math.PI) * 0.7 }, true); chord(i / 3, 'organ', [[0, 6], [3, 9], [6, 12]][i % 3].map((q) => 64 + key + q + (i >> 2)), { long: 0.28, k: 0.5 + 0.03 * i, pan: Math.sin((i / 3) * Math.PI) * 0.4 }, true); } for (let x = 0; x < 4; x++) put(x, 'kick'); put(0, 'fuzz', { n: low, long: 3.6, k: 0.8 }); }
    else if (s.name === 'dark') { for (let x = 0; x < 4; x++) { put(x, 'ride', { k: 0.8 }); if (x % 2) put(x, 'snap', { k: 0.8 }); if (V(x) < 0.6) put(x + 0.5, 'ride', { k: 0.5 }); } bass(0.9); if (V(7) < 0.5) put(2.5, 'mute', { n: 58 + key, long: 0.4, k: 0.7 }); }
    else {
      const full = s.name !== 'wide'; kit(full ? heavy : 0, full ? 1 : 0.85); if (style.riff && (phase !== 2 || n % 2 === 0)) riff(1, heavy); else bass(1); comp(full ? 1 : 0.8); if (!(style.riff && phase === 1 && n % 8 < 4)) lead(full ? 1 : 0.85, s.name === 'fall' ? 'organ' : null, s.name === 'fall' ? 12 : null); if (n % 8 === 0 || (into === 0 && phase > 2)) crash(0, 0.55);
    }
  }

  // ——— What lands, and the air before it.
  const sfx = []; const say = (x, what, p = {}) => sfx.push([x, what, { ...p, blow: true }]);
  for (const e of score.near(b + 2, 4)) {
    const x = e.beat, k = e.force, here = x >= b && x < b + 4, side = 0.25 * Math.sin(x * 2.1);
    if (e.kind === 'blow') { say(x, 'whoosh', { k: (e.air ? 0.8 : 0.42) * (0.6 + 0.4 * k), pan: side, before: 0.2, take: Math.floor(hash(x) * 3) }); if (!e.air) { say(x, 'smack', { k: 0.55 + 0.45 * k, pan: side * 0.6 }); if (here && !['wide', 'pinwheel'].includes(s.name) && e.how !== 'jolt' && own && (x * 2) % 2 === 0) { stabs(x - b, 0.75 + 0.3 * k, k >= 0.9 ? { fall: 3, long: 0.4 } : {}); if (k >= 0.95) crash(x - b, 0.5); } } }
    if (e.kind === 'grab') { say(x, 'clack', { k: 0.7 }); say(x, 'rattle', { k: 0.6 }); } if (e.kind === 'land') { say(x, 'boom'); say(x, 'smack'); } if (e.kind === 'throw') say(x, 'whoosh', { k: 1, before: 0.05 }); if (e.kind === 'catch') { say(x, 'smack', { k: 0.8 }); say(x, 'clack', { k: 0.8, take: 1 }); } if (e.kind === 'snap') { say(x, 'clack', { take: 0 }); say(x, 'smack', { k: 0.6 }); }
    if (e.kind === 'steal') { say(x, 'boom', { k: 0.6 }); say(x, 'smack', { k: 0.7 }); } if (e.kind === 'break') say(x, 'smack', { k }); if (e.kind === 'block') { say(x, 'boom'); say(x, 'clack', { take: 2 }); } if (e.kind === 'shatter') { say(x, 'smack'); say(x, 'clack', { take: 2 }); say(x, 'clack', { take: 0 }); }
    if (e.kind === 'finish') { say(x, 'whoosh', { before: 0.2 }); say(x, 'boom', { k: 1.15 }); say(x, 'smack', { k: 1.2 }); say(x + 0.02, 'smack', { k: 0.8, take: 1 }); say(x + 6.5, 'clack', { k: 0.3, take: 2 }); } if (e.kind === 'pluck') say(x, 'clack', { k: 0.6, take: 1 }); if (e.kind === 'click') { say(x, 'clack', { k: 0.8 }); say(x + 0.2, 'clack', { k: 0.5, take: 1 }); }
  }
  // (Each once: in the bar it begins in.)
  const mine = sfx.filter(([x]) => x >= b && x < b + 4);
  if (s.trick && s.name === 'hit' && into === 4) mine.push([b + 2.5, 'clack', { k: 0.3, take: 2, blow: true }]);
  return [...(music === 'drums' ? out.filter(([, w]) => KIT.has(w)) : own ? out : []), ...mine].filter(([x]) => x >= b - 1e-6 && x < b + 4);
}
