/**
 * The tune: a minute of spies and surf in E minor. It is written straight through, like the film: each scene has music of its own, and what comes back (the
 * four-note riff, and the lead's tune) comes back changed. Everything is in beats of the whole, so that the band, the cuts and the blows cannot come apart.
 */
import { createStudio } from './band.js';
import { BEAT, HITS } from './score.js';

/** What everybody plays, on studio `S`. */
export function play(S) {
  const at = (b, late = 0) => b * BEAT + late, gtr = (b, n, long, k = 1, o) => S.guitar(at(b), n, long * BEAT, k, o), bass = (b, n, long = 0.45, k = 1, o) => S.bass(at(b), n, long * BEAT, k, o), organ = (b, n, long, k, o) => S.organ(at(b), n, long * BEAT, k, o), brass = (b, n, long, k, o) => S.brass(at(b), n, long * BEAT, k, o), vib = (b, n, k, o) => S.vibes(at(b), n, k, o);
  /** A line: [beat, note, how long, how hard, how] from `b`. */
  const line = (fn, b, notes, up = 0) => notes.forEach(([x, n, long, k, o]) => fn(b + x, up ? n + up : n, long, k ?? 1, o));
  /** Drums from a picture: each letter a sixteenth. k kick, s snare, g ghost, h hat, o open hat, r ride, b its bell, . nothing. */
  const beat = (b, rows, k = 1) => rows.forEach((row) => [...row.replaceAll(' ', '')].forEach((c, i) => { const t = at(b + i / 4, i % 2 ? 0.006 : 0), v = k * (i % 4 ? 0.86 : 1) * (0.93 + 0.1 * Math.abs(S.rnd())); if (c === 'k') S.kick(t, v); if (c === 's') S.snare(t, v); if (c === 'g') S.snare(t, 0.17 * v, { tight: 0.5 }); if (c === 'h') S.hat(t, v * (i % 4 === 2 ? 1 : 0.7)); if (c === 'o') S.hat(t, v, 1); if (c === 'r') S.ride(t, v); if (c === 'b') S.ride(t, v, 0.6); }));
  const toms = (b, list, step = 0.25, k = 0.9) => list.forEach((n, i) => n && S.tom(at(b + i * step), n, k * (0.8 + 0.2 * (i / list.length)), (50 - n) / 14));

  // ——— slot. A clock, a long low note, and two bells that do not agree.
  for (let i = 0; i < 7; i++) S.tick(at(i), 0.5 - 0.1 * (i % 2), i % 2 ? 1500 : 1900);
  S.bass(at(0), 28, 6.6 * BEAT, 0.5, { fuzz: 0.12, ring: 6 }); vib(1.5, 71, 0.5); vib(2.5, 77, 0.45); vib(4, 70, 0.5); vib(5, 76, 0.55); vib(5, 82, 0.3); organ(3, [52, 58], 4, 0.35, { swell: 1.5, fast: false, bars: [6, 0, 8, 0, 0, 0, 0, 0, 0] });
  gtr(7, 40, 1.4, 1.1, { slide: -5, shake: 0.25 }); S.rattle(at(7), 0.55);

  // ——— sneak. On tiptoe: the bass walks, he snaps his fingers.
  line(bass, 8, [[0, 40, 0.6], [1, 43, 0.6], [2, 45, 0.6], [3, 46, 0.6], [4, 47, 0.6], [5, 46, 0.6], [6, 45, 0.3], [6.5, 43, 0.3], [7, 42, 0.8]].map((n) => [...n, 1, { fuzz: 0, ring: 0.9 }]));
  for (const b of [9, 11, 13, 15]) S.snap(at(b), 0.8); for (let b = 8; b < 15; b++) { S.brush(at(b), 0.7, 0.24); S.brush(at(b + 0.62), 0.45, 0.12); }
  for (const [b, k] of [[8.62, 1], [10.62, 0.8], [13.62, 0.9]]) [63, 66, 71].forEach((n, i) => vib(b, n + (b > 13 ? 1 : 0), 0.4 * k, { long: 0.7, pan: 0.2 + i * 0.15 }));
  line(gtr, 8, [[2.5, 59, 0.3, 0.5, { mute: 1 }], [2.75, 58, 0.3, 0.45, { mute: 1 }], [3, 57, 0.8, 0.6, { shake: 0.2 }]]);
  brass(12, [39, 45], 1.7, 0.85, { fall: 1.5, pan: -0.1 }); S.timp(at(12), 33, 0.7); S.tick(at(14), 0.8, 2400); S.tick(at(15), 0.6, 2400);

  // ——— eyes. One stab each.
  brass(16, [52, 59, 63, 66], 0.3, 1.25); S.kick(at(16)); S.crash(at(16), 0.5, 1); gtr(16, 40, 1.6, 1, { shake: 0.3 }); bass(16, 28, 1.2, 0.9); S.rattle(at(16.5), 0.4);
  brass(18, [53, 60, 64, 67], 0.3, 1.25); S.kick(at(18)); S.snare(at(18), 0.6); gtr(18, 41, 1.4, 1, { shake: 0.35 }); bass(18, 29, 1, 0.9); [83, 84, 83].forEach((n, i) => vib(19 + i / 3, n, 0.35, { long: 0.5 }));

  // ——— drop. A roll, and the guitar climbing down the page as he does.
  for (let i = 0; i < 32; i++) S.snare(at(20 + i / 8), 0.08 + 0.42 * (i / 32) ** 2, { tight: 0.5 }); [52, 53, 55, 56, 58, 59, 61, 63].forEach((n, i) => S.guitar(at(20 + i / 2), n, BEAT * 0.5, 0.5 + i * 0.05, { again: 13.4, bright: 0.7, pan: -0.3 }));
  for (let i = 0; i < 8; i++) bass(20 + i / 2, 28 + (i >> 1), 0.4, 0.5 + i * 0.05, { fuzz: 0.3 }); S.breath(at(24), 2.4 * BEAT, 0.5);
  // And the ground: the riff.
  S.crash(at(24)); brass(24, [40, 47, 52, 55], 0.6, 1.3, { fall: 2 });
  const RIFF = [[0, 40, 0.7], [0.75, 40, 0.2], [1, 43, 0.4], [1.5, 40, 0.4], [2, 46, 0.7], [2.75, 45, 0.2], [3, 43, 0.4], [3.5, 39, 0.4]];
  line(bass, 24, RIFF, -12); line(gtr, 24, RIFF.map(([x, n, l]) => [x, n, l, 0.8, { bright: 0.7 }])); beat(24, ['k..k ..k. k... ..k.', '.... s..g ..g. s.ss', 'h.h. h.h. h.h. h.o.']);

  // ——— first. The lead has its tune; the band sidesteps when he does.
  const GROOVE = ['k... ..k. ..k. ....', '.... s..g .g.. s..g', 'hhh. hhh. hhh. hhho'];
  beat(28, GROOVE); beat(32, ['k..k .... k.k. ..k.', '.g.. s... .g.. s.g.', 'hhhh hhhh hhhh hhhh']); line(bass, 28, [[0, 40], [0.5, 40], [1, 47], [1.5, 46], [2, 45], [2.5, 43], [3, 40], [3.5, 38], [4, 36], [4.5, 36], [5, 43], [5.5, 40], [6, 35], [6.5, 35], [7, 39], [7.5, 42]].map(([x, n]) => [x, n - 12, 0.42]));
  line(gtr, 28, [[0, 59, 0.45], [0.5, 64, 1.2, 1, { shake: 0.25 }], [2, 66, 0.45], [2.5, 67, 0.7, 1, { slide: -1 }], [3.25, 66, 0.25], [3.5, 63, 0.45], [4, 64, 1, 1, { slide: -2, shake: 0.3 }], [5, 60, 0.45], [5.5, 59, 0.45], [6, 58, 0.25], [6.25, 59, 0.25], [6.5, 63, 0.45], [7, 66, 0.9, 1.1, { shake: 0.4 }]], 0);
  for (const [b, n] of [[28.5, [52, 55, 61]], [29.5, [52, 55, 61]], [30.5, [52, 57, 61]], [31.5, [52, 55, 59]], [32.5, [52, 55, 60]], [34.5, [51, 57, 59]]]) organ(b, n, 0.22, 0.6);
  brass(33, [52, 57, 60, 64], 0.25, 1); brass(35, [47, 57, 63, 66], 0.7, 1.25, { fall: 4 }); S.crash(at(35), 0.8);

  // ——— ride. Everything runs at the vanishing point: toms, and one long picked climb.
  toms(36, [45, 0, 45, 45, 0, 45, 48, 45]); S.kick(at(36)); S.kick(at(37)); bass(36, 28, 0.9); bass(37, 29, 0.9); gtr(36, 52, 1.8, 0.7, { again: 13.4, slide: -3 });
  for (let i = 0; i < 24; i++) { S.tom(at(38 + i / 4), [45, 41, 45, 48, 41, 45][i % 6] - (i % 12 > 8 ? 2 : 0), 0.5 + 0.35 * (i / 24), Math.sin(i * 1.3) * 0.5); bass(38 + i / 4, [28, 29, 32, 33, 35, 36][i >> 2] + (i % 4 === 2 ? 12 : 0), 0.2, 0.75, { fuzz: 0.7 }); }
  for (let i = 0; i < 6; i++) { S.kick(at(38 + i)); S.snare(at(38.5 + i), 0.55); S.ride(at(38 + i), 0.8, 0.5); S.ride(at(38.5 + i), 0.6); }
  const PICK = [64, 65, 68, 69, 71, 69, 68, 65, 68, 69, 71, 72, 74, 72, 71, 72, 74, 76, 77, 76, 77, 80, 81, 83]; PICK.forEach((n, i) => S.guitar(at(38 + i / 4), n, 0.24 * BEAT, 0.72, { again: 20, bright: 0.86, pan: -0.25, wet: 0.3 }));
  [[52, 56, 59], [53, 57, 60], [56, 59, 62], [57, 60, 65], [59, 63, 66], [60, 64, 69]].forEach((c, i) => organ(38 + i, c, 0.94, 0.45 + i * 0.09, { bars: [8, 6, 8, 4, 2, 0, 0, 2, 4] })); S.breath(at(44), 3 * BEAT, 0.7);

  // ——— catch. Nothing. It hums in his hand.
  S.tick(at(45), 0.7, 1900); S.tick(at(46), 0.7, 1500); vib(46.5, 70, 0.3, { long: 0.7 });

  // ——— flurry. The brass is on every blow; the guitar talks between them.
  const BLOWS = HITS.filter((h) => h.move && h.beat >= 48 && h.beat < 63), STABS = [[52, 59, 62, 67], [55, 58, 62, 67], [54, 60, 63, 69], [57, 60, 64, 67], [55, 61, 64, 70], [52, 60, 64, 69], [54, 59, 63, 69], [53, 58, 62, 68], [55, 60, 66, 71], [57, 63, 66, 72]];
  BLOWS.forEach((h, i) => { brass(h.beat, STABS[i], h.force > 0.85 ? 0.42 : 0.22, 1 + 0.25 * h.force, { fall: h.force >= 1 ? 3 : 0 }); S.kick(at(h.beat), 1.1); if (h.force > 0.85) S.crash(at(h.beat), 0.65, 1.2); });
  beat(48, ['..k. ..k. ..kk ..k.', '.... s..g .g.g s...', 'h.hh h.hh h.hh h.hh']); beat(52, ['..k. k..k ..k. .k..', 's..g .g.. s.g. s..g', 'hhh. hhh. hhh. hh.o']); beat(56, ['.k.. ..kk ..k. k...', '.... s.g. .... s.gg', 'r.r. r.rr r.r. r.rr']); beat(60, ['..k. ..k. k.k. k.k.', '.g.. s..s .ss. ssss', 'r.rr r.rr r.r. r.r.'], 1.02);
  const WALK = [40, 40, 43, 45, 46, 45, 43, 38, 43, 43, 46, 48, 49, 48, 46, 42, 45, 45, 48, 50, 51, 50, 48, 43, 47, 48, 47, 46, 45, 43, 42, 39]; WALK.forEach((n, i) => bass(48 + i / 2, n - 12, 0.42, 1, { fuzz: 0.7 }));
  line(gtr, 48, [[0.75, 71, 0.2], [1, 74, 0.25], [1.25, 73, 0.2], [1.5, 71, 0.4], [2.75, 70, 0.25], [3, 67, 0.4, 1, { slide: 2 }], [4, 76, 0.5, 1, { slide: -2, shake: 0.4 }], [4.5, 74, 0.4], [6.5, 79, 0.25], [6.75, 78, 0.25], [7, 76, 0.25], [7.25, 72, 0.25], [7.5, 69, 0.4], [8.75, 60, 0.25], [9, 64, 0.35], [10, 69, 0.25], [10.25, 72, 0.25], [10.5, 75, 0.45, 1, { slide: -1 }], [12.75, 83, 0.25], [13, 81, 0.25], [13.25, 78, 0.25], [13.5, 75, 0.4], [14.75, 71, 0.2], [15, 75, 0.2], [15.2, 78, 0.3]].map(([x, n, l, , o]) => [x, n, l, 0.85, o]));
  organ(56, [55, 58, 64], 1.4, 0.6); organ(60.25, [59, 63, 69], 1.5, 0.7); organ(62.25, [60, 66, 69], 1.2, 0.8);

  // ——— stolen. One wrong chord; then eight bells for eight memories, and the band goes out a man at a time.
  brass(64, [46, 52, 57, 61], 1.4, 1.2, { fall: 6 }); S.crash(at(64), 0.9); S.boom(at(64), 0.5); organ(64, [46, 52, 57, 61], 1.5, 0.7, { fast: true });
  [64, 67, 71, 74, 78, 73, 81, 76].forEach((n, i) => { vib(65.5 + i / 4, n, 0.85, { long: 1.4, pan: -0.5 + i / 7 }); vib(65.5 + i / 4, n - 12, 0.3); });
  const LEFT = [[0, 40, 0.5], [0.5, 40, 0.2], [0.75, 43, 0.4], [1.25, 40, 0.3], [1.5, 46, 0.6], [2, 45, 0.4], [2.5, 43, 0.4]]; line(bass, 67.5, LEFT, -12); line(gtr, 67.5, [[0.5, 64, 0.4], [1, 67, 0.4], [1.5, 66, 0.4, 0.9, { slide: -1 }]]);
  beat(67.5, ['k..k ..k. ', '.... s... ', 'h.h. h.h. h.h. h.']); S.tick(at(71), 0.6, 1500);

  // ——— army. Two, four, eight: every beat there are twice as many notes.
  const PILE = [40, 47, 52, 57, 62, 67, 72, 77]; for (let i = 0; i < 6; i++) { const many = 2 ** Math.min(3, i); for (let j = 0; j < many; j++) { S.snare(at(72 + i + j / many), 0.5 - 0.09 * Math.min(3, i) + (j ? 0 : 0.3), { tight: 0.6 }); bass(72 + i + j / many, PILE[i % 4] - 12, 0.8 / many, 0.9, { fuzz: 1 }); } S.kick(at(72 + i)); organ(72 + i, PILE.slice(1, 3 + i), 0.9, 0.5 + i * 0.05, { fast: i > 2 }); if (i > 2) PILE.slice(2, 4 + (i - 2)).forEach((n) => vib(72 + i, n + 12, 0.3, { long: 0.6 })); }
  for (let i = 0; i < 4; i++) { S.kick(at(78 + i / 2)); for (let j = 0; j < 4; j++) S.snare(at(78 + i / 2 + j / 8), 0.3 + 0.05 * i + (j ? 0 : 0.2), { tight: 0.5 }); organ(78 + i / 2, [57, 62, 67, 72, 77], 0.35, 0.7); bass(78 + i / 2, 33, 0.4, 1, { fuzz: 1 }); }
  [[80, [52, 55, 59, 64]], [81, [55, 59, 62, 67]], [82, [57, 61, 64, 69]], [83, [59, 63, 66, 71, 76]]].forEach(([b, c], i) => { brass(b, c, i === 3 ? 0.85 : 0.35, 1.25 + 0.08 * i); S.crash(at(b), 0.7 + 0.1 * i, 1.4); S.kick(at(b), 1.1); bass(b, c[0] - 24, 0.45); if (i < 3) toms(b + 0.5, [52 - i * 3, 48 - i * 3]); gtr(b, c.at(-1), 0.9, 0.8, { shake: 0.3 }); });

  // ——— sword. Half the speed, twice the weight.
  line(bass, 84, [[0, 40, 1.4], [1.5, 40, 0.4], [2, 43, 0.9], [3, 46, 0.45]].map(([x, n, l]) => [x, n - 12, l, 1.1, { fuzz: 1.2 }])); S.kick(at(84)); S.snare(at(86), 1); S.kick(at(85.5)); for (let i = 0; i < 16; i++) S.timp(at(86 + i / 8), 33 + (i > 8 ? 1 : 0), 0.15 + 0.5 * (i / 16) ** 2, 0.5); gtr(84, 52, 3.3, 0.6, { again: 13.4, slide: -1, dip: -5 });
  brass(88, [28, 40, 47, 52, 53], 1.6, 1.4, { fall: 1 }); S.crash(at(88), 1.1, 2.6); S.timp(at(88), 28, 1, 2); bass(88, 28, 2.8, 1.2, { fuzz: 1.4 });
  for (let i = 0; i < 12; i++) S.guitar(at(88.5 + i * 0.2), 64 + i * 0.5, BEAT * 0.2, 0.3 + 0.04 * i, { again: 27, bright: 0.9, pan: 0.4 }); organ(88.5, [64, 65, 70, 71], 2.45, 0.5, { swell: 0.9 }); S.kick(at(90), 0.6); S.kick(at(90.5), 0.6);
  S.crash(at(91), 0.9, 1.6); brass(91, [55, 62, 67, 71], 0.3, 1.3); toms(91.25, [55, 52, 48], 0.25);

  // ——— fall. The organist has waited all evening for this.
  for (let b = 92; b < 104; b += 4) beat(b, b === 100 ? ['k.k. ..k. ..k. k.k.', '..g. s..g .s.g sgss', 'brrr brrr brrr brrr'] : [b === 92 ? 'k... ..k. .k.. ..k.' : '..k. k..k ..k. .k..', '..g. s..g .g.. s.g.', 'b.rr b.rr b.rr b.rr']);
  [40, 47, 46, 45, 44, 43, 42, 41, 40, 38, 37, 36, 35, 38, 41, 44, 45, 44, 43, 40, 38, 41, 42, 47].forEach((n, i) => bass(92 + i / 2, n - 12, 0.44, 0.95, { fuzz: 0.5 }));
  const SOLO = [[0, 76, 0.75], [0.75, 74, 0.25], [1, 71, 0.25], [1.25, 70, 0.25], [1.5, 69, 0.25], [1.75, 67, 0.25], [2, 64, 0.5], [2.5, 67, 0.25], [2.75, 69, 0.25], [3, 70, 0.33], [3.33, 71, 0.33], [3.67, 74, 0.33], [4, 76, 0.9], [5, 79, 0.25], [5.25, 78, 0.25], [5.5, 77, 0.25], [5.75, 76, 0.25], [6, 75, 0.25], [6.25, 74, 0.25], [6.5, 71, 0.25], [6.75, 67, 0.25], [7, 72, 0.9], [8, 69, 0.17], [8.17, 71, 0.17], [8.33, 72, 0.17], [8.5, 74, 0.17], [8.67, 76, 0.17], [8.83, 78, 0.17], [9, 79, 0.5], [9.5, 81, 0.25], [9.75, 82, 0.25], [10, 83, 1.9]];
  SOLO.forEach(([x, n, l]) => organ(92 + x, x === 10 ? [n, n - 5, n - 9] : x === 4 || x === 7 ? [n, n - 4] : [n], l * 0.96, 1.05, { bars: [8, 8, 8, 0, 0, 0, 0, 2, 6], pan: 0.1 })); [[92, [52, 55, 61]], [93.5, [52, 55, 60]], [95, [50, 56, 59]], [97, [48, 52, 57]], [98.5, [47, 53, 57]], [100.5, [45, 52, 55]]].forEach(([b, c]) => gtr(b, c[2], 0.3, 0.45, { mute: 0.5 }));
  brass(96, [56, 62, 65], 0.25, 1); brass(99, [54, 60, 63, 69], 0.25, 1.1); brass(102, [59, 65, 69, 74], 0.9, 1.3, { fall: 5 }); S.crash(at(96), 0.6, 1.2); S.crash(at(99), 0.6, 1.2); S.crash(at(102), 0.9);

  // ——— saw. Threes against the four, round and round and up.
  for (let i = 0; i < 24; i++) { const u = i / 24; S.tom(at(104 + i / 6), [43, 47, 50][i % 3] + Math.floor(u * 5), 0.45 + 0.4 * u, Math.sin((i / 6) * Math.PI) * 0.7); organ(104 + i / 6, [[52, 58], [55, 61], [58, 64]][i % 3].map((n) => n + Math.floor(u * 6) + 12), 0.15, 0.55 + 0.4 * u, { pan: Math.sin((i / 6) * Math.PI) * 0.4 }); }
  for (let b = 104; b < 108; b++) { S.kick(at(b)); bass(b, 28 + (b - 104) * 3, 0.9, 1, { fuzz: 1 }); S.snare(at(b + 0.5), 0.5 + 0.1 * (b - 104)); }

  // ——— wind. Everybody stops. A heart; and one string, a long way off.
  S.crash(at(108), 0.35, 2.4); gtr(108, 40, 3.6, 0.9, { shake: 0.5, wet: 0.9 }); vib(109, 78, 0.35, { long: 2 }); vib(110, 75, 0.45, { long: 2.4, trem: 3 }); gtr(112, 39, 1.8, 0.75, { shake: 0.3, wet: 0.9, dip: 2 });
  for (const b of [108, 110, 112, 113, 114, 115]) { S.kick(at(b), 0.5); S.kick(at(b + 0.32), 0.3); } // (And then nothing, for half a beat.)

  // ——— hit. E major, which nobody was expecting.
  S.boom(at(116), 1.25, 3); S.crash(at(116), 1.3, 3.4); S.kick(at(116), 1.2); S.snare(at(116), 1.1); brass(116, [40, 52, 56, 59, 64, 68], 1.8, 1.55); organ(116, [52, 59, 64, 68, 71], 1.9, 1); bass(116, 28, 1.9, 1.3, { fuzz: 1.4 }); gtr(116, 64, 1.9, 1.1, { shake: 0.5, slide: -2 });
  // And they are off again, a third higher.
  beat(118, ['k..k ..k. k... k.k.', '.... s..g .g.. s.ss', 'o.h. o.h. o.h. o.h.']); line(bass, 118, [[0, 43], [0.5, 43], [1, 50], [1.5, 49], [2, 48], [2.5, 46], [3, 43], [3.5, 41], [4, 39, 0.3]].map(([x, n, l]) => [x, n - 12, l ?? 0.42]));
  line(gtr, 118, [[0, 62, 0.45], [0.5, 67, 0.95, 1.1, { shake: 0.3 }], [1.5, 69, 0.45], [2, 71, 0.95, 1.1, { slide: -2, shake: 0.3 }], [3, 74, 0.45], [3.5, 71, 0.4], [4, 72, 0.3, 1.1]]); for (const [b, c] of [[118, [55, 59, 62]], [119.5, [55, 59, 64]], [121, [55, 60, 64]]]) brass(b, c, 0.3, 0.9); S.kick(at(122)); S.snare(at(122), 0.9); brass(122, [51, 58, 63, 67], 0.25, 1.2);
  // (One small bell, a long way off.)
  vib(122.5, 91, 0.7, { long: 1.6 }); vib(122.5, 98, 0.3, { long: 1.2 }); toms(123, [53, 50, 0, 46]);

  // ——— rain. All of them, in G, and it comes down in bells.
  S.crash(at(124)); S.crash(at(128), 0.7); beat(124, ['k... ..k. k.k. ..k.', '.... s..g .g.. s...', 'b.r. b.r. b.r. b.r.']); beat(128, ['k..k ..k. k... ', '.g.. s..g .... ', 'b.rr b.rr b.rr ']); S.snare(at(129.5), 0.9); S.snare(at(129.75), 0.9);
  line(bass, 124, [[0, 43, 0.9], [1, 47], [1.5, 50], [2, 48, 0.9], [3, 45], [3.5, 42], [4, 40, 0.9], [5, 45], [5.5, 50]].map(([x, n, l]) => [x, n - 12, l ?? 0.42]));
  line(gtr, 124, [[0, 74, 1.4, 1, { shake: 0.3 }], [1.5, 71, 0.45], [2, 72, 0.45], [2.5, 76, 0.95, 1, { slide: -2 }], [3.5, 74, 0.45], [4, 79, 1.3, 1.1, { shake: 0.4 }], [5.5, 78, 0.5, 1.1]]);
  line(brass, 124, [[0, [55, 59, 62], 1.3, 0.75], [2, [55, 60, 64], 0.9, 0.75], [3, [54, 60, 62], 0.45, 0.8], [4, [55, 59, 64], 0.9, 0.8], [5, [57, 60, 66], 0.9, 0.95]]); organ(124, [55, 59, 62, 67], 1.9, 0.6); organ(126, [55, 60, 64, 69], 1.9, 0.6); organ(128, [55, 59, 64, 71], 1.9, 0.6);
  for (let i = 0; i < 24; i++) { const n = [91, 86, 83, 79, 88, 84, 81, 76, 90, 86, 81, 78][i % 12]; vib(124 + i / 4, n - (i % 5 === 4 ? 12 : 0), 0.3, { long: 0.9, pan: Math.sin(i * 2.1) * 0.7 }); }
  gtr(130, 50, 1.2, 0.8, { shake: 0.2 }); vib(131, 83, 0.9, { long: 2 }); vib(131, 90, 0.35, { long: 1.6 });

  // ——— home. The same tune, by itself, with its feet up.
  line(gtr, 132, [[0, 59, 0.9], [1, 64, 1.5, 0.8, { shake: 0.25 }], [2.5, 66, 0.5], [3, 67, 0.95, 0.8, { slide: -1, shake: 0.2 }]].map(([x, n, l, , o]) => [x, n, l, 0.75, { wet: 0.7, ...o }])); line(bass, 132, [[0, 40, 1.8], [2, 36, 0.9], [3, 35, 0.9]].map(([x, n, l]) => [x, n, l, 0.7, { fuzz: 0 }])); for (let b = 132; b < 136; b++) S.brush(at(b), 0.6, 0.25);
  organ(136, [52, 56, 61, 66], 3.4, 0.4, { fast: false, swell: 0.15 }); [64, 68, 73, 78, 80].forEach((n, i) => vib(136 + i * 0.12, n, 0.55, { long: 2.6 })); bass(136, 28, 3.2, 0.85, { fuzz: 0, ring: 3 }); S.timp(at(136), 28, 0.35);
  line(gtr, 136, [[1, 71, 0.45], [1.5, 73, 0.45], [2, 76, 1.8, 0.8, { shake: 0.3, slide: -2 }]].map(([x, n, l, , o]) => [x, n, l, 0.65, { wet: 0.8, ...o }])); S.snap(at(137), 0.5); S.snap(at(139), 0.5);

  // ——— coda. Two notes of the riff, from somewhere under the floor. And the chord there has to be.
  S.rattle(at(142), 0.5); bass(142, 28, 0.55, 0.9, { fuzz: 1 }); bass(142.75, 31, 0.6, 0.8, { fuzz: 1 }); S.tick(at(141), 0.3, 1500);
  [40, 47, 55, 63, 66].forEach((n, i) => gtr(143.5 + i * 0.07, n, 4.2, 0.62, { shake: i > 3 ? 0.15 : 0.03, wet: 0.9, ring: 5, pan: -0.3 + i * 0.12 })); vib(143.5, 78, 0.25, { long: 3 });
}

/** What the picture does, heard. */
export function land(S) {
  const at = (b) => b * BEAT;
  for (const h of HITS) {
    const t = at(h.beat), k = h.force, foot = /kick|teep|knee|lua/.test(h.move ?? '');
    if (h.move) { S.whoosh(t, 0.35 + 0.4 * k, { long: foot ? 0.26 : 0.17, from: foot ? 260 : 480, to: foot ? 1700 : 2700, pan: h.by === 'A' ? -0.25 : 0.25, over: h.air ? 0.12 : 0.03 }); if (!h.air && h.move !== 'superman') S.smack(t, 0.62 + 0.4 * k, { low: foot ? 47 : 60, pan: h.by === 'A' ? 0.1 : -0.1 }); }
    if (h.kind === 'grab') { S.whoosh(t, 0.5, { long: 0.3 }); S.clack(t, 1, { f: 1250 }); S.clack(t + 0.03, 0.6, { f: 1900 }); }
    if (h.kind === 'land') { S.boom(t, 1.1, 2); S.smack(t, 1, { low: 40 }); }
    if (h.kind === 'throw') S.whoosh(t, 0.9, { long: 0.3, from: 300, to: 3200, over: 0.2 });
    if (h.kind === 'catch') { S.smack(t, 0.8, { low: 80 }); S.clack(t, 1.4, { f: 940, ring: 0.05 }); S.lay('blows', S.drawn(1.3, (s) => Math.sin(2 * Math.PI * 233 * s + 3 * Math.sin(2 * Math.PI * 15 * s)) * Math.exp(-s / 0.2)), t, 0.35, 0.1, 0.4); }
    if (h.kind === 'snap' || h.kind === 'shatter') for (let i = 0; i < (h.kind === 'snap' ? 8 : 34); i++) { const s = i ? 0.012 * i * (1 + 0.6 * S.rnd()) : 0; S.clack(t + Math.abs(s), (i ? 0.55 : 1.5) * Math.exp(-i / 14), { f: 900 + 2600 * Math.abs(S.rnd()), pan: S.rnd() * 0.8, ring: 0.012 }); }
    if (h.kind === 'steal') { S.smack(t, 0.9, { low: 50 }); }
    if (h.kind === 'break') { S.smack(t, 0.7, { low: 52 }); for (let i = 0; i < 8; i++) S.clack(t + i * 0.012, 0.5, { f: 700 + i * 170, pan: -0.7 + i * 0.2 }); }
    if (h.kind === 'block') { S.whoosh(t, 1.1, { long: 0.36, from: 120, to: 1400 }); S.boom(t, 1.1, 2.2); S.smack(t, 1.1, { low: 42 }); S.clack(t, 1.5, { f: 520, ring: 0.09 }); }
    if (h.kind === 'pluck') { S.smack(t, 0.35, { low: 90 }); S.clack(t, 1, { f: 1400 }); }
    if (h.kind === 'click') { S.clack(t, 1.5, { f: 780, ring: 0.03 }); S.clack(t + 0.055, 1.1, { f: 1650, ring: 0.014 }); }
  }
  // The feet of the one and then of the other; the sticks going by; the eight going in, and the eight coming out.
  for (let b = 8; b < 14; b++) S.clack(at(b), 0.22, { f: 420, pan: -0.5 + (b - 8) * 0.12, ring: 0.008 }); for (const b of [137, 138, 139]) S.clack(at(b), 0.25, { f: 300, pan: -0.5, ring: 0.01 });
  for (let i = 0; i < 9; i++) S.lay('blows', S.drawn(0.1, (s) => Math.sin(2 * Math.PI * 210 * s) * Math.exp(-s / 0.02)), at(38.25 + i * 0.66), 0.12); S.whoosh(at(40.2), 0.8, { long: 0.3, pan: 0.6, over: 0.15 }); S.whoosh(at(42.2), 0.8, { long: 0.3, pan: -0.5, over: 0.15 });
  for (let i = 0; i < 8; i++) { S.clack(at(65.5 + i / 4), 0.6, { f: 1100 + i * 60, pan: -0.6 + i * 0.17 }); S.whoosh(at(68.1 + i / 2), 0.75, { long: 0.13, from: 900, to: 4200, pan: 0.6 - i * 0.17, over: 0.02 }); S.clack(at(68 + i / 2), 0.8, { f: 760 - i * 40 }); }
  S.breath(at(115.6), 1.7 * BEAT, 1.1, { to: 7000 }); S.boom(at(116), 0.8, 2.4); S.smack(at(116), 1.5, { low: 38 }); S.smack(at(116) + 0.028, 1, { low: 66 }); S.whoosh(at(118.3), 1, { long: 0.12, from: 3000, to: 500, over: 0.6 });
  for (let i = 0; i < 40; i++) S.clack(at(124 + 6 * (i / 40) ** 0.9), 0.14 + 0.12 * Math.abs(S.rnd()), { f: 900 + 1900 * Math.abs(S.rnd()), pan: S.rnd() * 0.9, ring: 0.01 });
}

/** The whole of it: [left, right]. */
export function record(rate = 48000) {
  const S = createStudio(rate); play(S); land(S);
  return S.finish({ forget: { from: 65 * BEAT, to: 72 * BEAT }, duck: [[24 * BEAT, 0.5, 0.05], [88 * BEAT, 0.5, 0.05], [116 * BEAT, 0.55, 0.06]] });
}
