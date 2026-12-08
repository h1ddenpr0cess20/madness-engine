/**
 * The script of the fight: when each blow is thrown and what becomes of it, the camera's shots, the captions.
 * Times are seconds into the film. C is Claude, O is OpenAI.
 */
export const FPS = 24;
export const DURATION = 120;

/** The point in each move, as a share of its length, where the blow lands. */
export const MOVE_K = {
  slash: 0.36, swing: 0.42, bunt: 0.46, lunge: 0.5, rising: 0.42, whirl: 0.5, sweep: 0.42, thrust: 0.45,
  'front-kick': 0.45, roundhouse: 0.5, 'chain-punch': 0.5, elbow: 0.45, 'tiger-claw': 0.45, 'back-kick': 0.55, 'side-kick': 0.5, uppercut: 0.45,
};

/** The moment OpenAI's bat is knocked from his hands. */
export const WEAPON_DROP_T = 68.4;

/*
 * Health on the bars comes from the damage below. Claude: 8 + 12 + 10 + 28 + 10 + 8 = 76 (24 left).
 * OpenAI: 12 + 10 + 14 + 8 + 6 + 10 + 10 + 10 + 12 + 8 = 100.
 */
export const EXCHANGES = [
  // Round one: feeling each other out.
  { t: 17.0, by: 'O', move: 'swing', dur: 1.1, out: 'clash' },
  { t: 19.0, by: 'C', move: 'slash', dur: 0.9, out: 'clash' },
  { t: 20.8, by: 'C', move: 'rising', dur: 1.0, out: 'clash' },
  { t: 22.6, by: 'O', move: 'bunt', dur: 0.9, out: 'hit', dmg: 8 },
  { t: 25.0, by: 'C', move: 'lunge', dur: 1.1, out: 'hit', dmg: 12 },
  { t: 27.0, by: 'O', move: 'swing', dur: 1.1, out: 'clash' },
  { t: 28.8, by: 'C', move: 'slash', dur: 1.3, out: 'hit', dmg: 10 },
  { t: 31.0, by: 'O', move: 'swing', dur: 1.1, out: 'miss' },
  { t: 32.4, by: 'C', move: 'sweep', dur: 1.0, out: 'clash' },
  { t: 34.2, by: 'O', move: 'bunt', dur: 0.9, out: 'clash' },
  { t: 35.8, by: 'C', move: 'rising', dur: 1.0, out: 'clash' },
  // Round two: OpenAI turns it up.
  { t: 38.5, by: 'O', move: 'swing', dur: 1.1, out: 'clash' },
  { t: 40.3, by: 'O', move: 'swing', dur: 1.1, out: 'clash', big: 1 },
  { t: 42.1, by: 'O', move: 'swing', dur: 1.1, out: 'hit', dmg: 12 },
  { t: 44.6, by: 'C', move: 'whirl', dur: 1.4, out: 'hit', dmg: 14, big: 1 },
  { t: 46.8, by: 'O', move: 'swing', dur: 1.1, out: 'clash' },
  { t: 48.6, by: 'C', move: 'slash', dur: 0.9, out: 'clash' },
  { t: 50.2, by: 'O', move: 'swing', dur: 1.1, out: 'hit', dmg: 10 },
  { t: 52.0, by: 'C', move: 'lunge', dur: 1.1, out: 'hit', dmg: 8 },
  // The home run, in slow motion.
  { t: 53.6, by: 'O', move: 'swing', dur: 2.6, out: 'ko', dmg: 28, big: 2, react: 1.7 },
  // Round three: Claude gets up.
  { t: 67.4, by: 'O', move: 'swing', dur: 1.3, out: 'none' },
  { t: 67.95, by: 'C', move: 'rising', dur: 1.0, out: 'hit', dmg: 6, k: 0.45, big: 1, react: 0.9 },
  { t: 73.0, by: 'O', move: 'front-kick', dur: 1.0, out: 'clash' },
  { t: 75.0, by: 'C', move: 'slash', dur: 0.9, out: 'hit', dmg: 10 },
  { t: 76.9, by: 'O', move: 'roundhouse', dur: 1.2, out: 'hit', dmg: 10 },
  { t: 79.2, by: 'O', move: 'chain-punch', dur: 1.2, out: 'clash' },
  { t: 81.0, by: 'C', move: 'thrust', dur: 0.9, out: 'hit', dmg: 10 },
  { t: 83.0, by: 'O', move: 'elbow', dur: 0.9, out: 'clash' },
  { t: 84.8, by: 'C', move: 'rising', dur: 1.0, out: 'hit', dmg: 10 },
  { t: 86.8, by: 'O', move: 'tiger-claw', dur: 1.0, out: 'hit', dmg: 8 },
  { t: 88.8, by: 'C', move: 'whirl', dur: 1.4, out: 'hit', dmg: 12, big: 1 },
  { t: 91.0, by: 'O', move: 'back-kick', dur: 1.3, out: 'clash' },
  { t: 93.2, by: 'O', move: 'side-kick', dur: 1.1, out: 'miss' },
  { t: 95.2, by: 'C', move: 'sweep', dur: 1.0, out: 'clash' },
  { t: 97.0, by: 'O', move: 'uppercut', dur: 1.0, out: 'clash' },
  // The finish, in slow motion.
  { t: 99.5, by: 'C', move: 'lunge', dur: 3.0, out: 'ko', dmg: 8, big: 3, react: 2.0 },
];

export const EXTRA_EVENTS = [
  { who: 'C', t: 10.2, t1: 12.8, act: { kind: 'bow', bow: 'rei' } },
  { who: 'C', t: 54.0, t1: 54.69, act: { kind: 'attack', move: 'parry' } },
  { who: 'O', t: 57.4, t1: 59.4, act: { kind: 'yell' } },
  { who: 'O', t: 59.8, t1: 62.6, act: { kind: 'win' } },
  { who: 'C', t: 62.4, t1: 65.2, act: { kind: 'rise' } },
  { who: 'C', t: 65.5, t1: 67.2, act: { kind: 'yell' }, event: { kind: 'burst', who: 'C', color: 'claude', big: 2 }, at: 0.1 },
  { who: 'O', t: 69.5, t1: 71.4, act: { kind: 'yell' } },
  { who: 'C', t: 70.2, t1: 72.0, act: { kind: 'bow', bow: 'salute' } },
  { who: 'C', t: 105.4, t1: 119, act: { kind: 'win' }, event: { kind: 'confetti' }, at: 0.8 },
];

// ———————————————————————————————————————————— where they stand

const hits = EXCHANGES.filter((e) => e.out === 'hit' || e.out === 'ko');
const contact = (e) => e.t + e.dur * (e.k ?? MOVE_K[e.move] ?? 0.4);

function build() {
  // Distance between them: in from the bridges, a stand-off, then a dip to blade's length at every blow.
  const d = [[0, 23], [3, 23], [10, 6.4], [13, 6.0], [15.5, 5.2], [16.8, 3.2]];
  const bias = [[0, 0], [16, 0]];
  const phi = [[0, 0], [15, 0], [38, 0.7], [54, 1.2], [66, 1.6], [90, 2.4], [104, 2.9]];
  const lastD = () => d[d.length - 1][0];
  const put = (arr, t, v) => { if (t > arr[arr.length - 1][0] + 0.12) arr.push([t, v]); };
  for (const e of EXCHANGES) {
    const tc = contact(e);
    const kind = e.out;
    const reach = e.move === 'lunge' ? 1.7 : e.move === 'whirl' ? 2.1 : /kick|punch|elbow|claw|uppercut/.test(e.move) ? 1.6 : 2.0;
    const slow = e.dur > 2;
    put(d, tc - (slow ? 1.4 : 0.7), kind === 'miss' ? 3.4 : 3.1);
    put(d, tc, kind === 'miss' ? 2.9 : reach);
    const after = kind === 'ko' ? 5.4 : kind === 'hit' ? 3.7 : 3.2;
    put(d, tc + (kind === 'ko' ? 1.0 : 0.8), after);
    const sign = e.by === 'O' ? 1 : -1; // O advancing pushes C back: bias positive
    put(bias, tc - 0.6, bias[bias.length - 1][1]);
    put(bias, tc, 0.1 * sign);
    put(bias, tc + (kind === 'ko' ? 1.0 : 0.8), kind === 'hit' ? 0.2 * sign : kind === 'ko' ? 0.3 * sign : 0.05 * sign);
    put(bias, tc + 1.5, 0);
  }
  // Claude lying where he fell, OpenAI on his heels; then the finish at the edge.
  put(d, 62, 5.0); put(d, 65.5, 3.4); put(d, 67.2, 3.0);
  put(d, 105.0, 5.2); put(d, 110, 7);
  void lastD;
  return {
    d, phi,
    bias: bias.concat([[104, 0.0]]),
    cx: [[0, 0], [95, 0], [100, 0.0], [103, 2.0], [120, 2.0]],
    cz: [[0, 0], [120, 0]],
    side: [[0, 0], [120, 0]],
  };
}
export const TRACKS = build();

// ———————————————————————————————————————————— the camera

// [type, from, ...]: see placeCamera in main.js.
const cycle = [
  ['axis', 0, 90, 80, 6, 8, 5.4, 4.6, 1.2],
  ['rel', 0, 'C', [-0.9, 1.9, -2.3], [0, 1.2, 2.4], [0, 0, 0]],
  ['axis', 0, -80, -100, 3, 4, 4.6, 4.0, 1.1],
  ['axis', 0, 60, 120, 14, 8, 6.6, 6.0, 1.1],
  ['rel', 0, 'O', [0.9, 1.9, -2.3], [0, 1.2, 2.4], [0, 0, 0]],
  ['axis', 0, 100, 70, 40, 28, 10.5, 8.5, 0.9],
  ['axis', 0, 135, 115, 4, 4, 4.0, 3.6, 1.2, 'C'],
  ['axis', 0, 250, 270, 5, 5, 4.4, 4.0, 1.2, 'O'],
];
const SPAN = 2.3;
const filler = (from, to) => {
  const out = [];
  let i = 0;
  for (let t = from; t < to - 0.5; t += SPAN, i++) {
    const s = cycle[i % cycle.length].slice();
    s[1] = t;
    out.push(s);
  }
  return out;
};

export const SHOTS = [
  ['orbit', 0, 0, 0, 200, 262, 9.8, 9.2, 6.6, 4.4, 0.8],
  ['rel', 2.6, 'C', [-1.1, 0.55, 3.4], [0, 1.2, 0], [0.5, 0.3, 0]],
  ['rel', 5.8, 'O', [1.2, 0.6, 3.6], [0, 1.3, 0], [-0.4, 0.3, 0]],
  ['axis', 9.0, 95, 70, 8, 10, 9.0, 7.6, 1.0],
  ['rel', 12.9, 'C', [0.6, 1.6, 1.3], [0, 1.55, 0], [0.1, 0, 0]],
  ['rel', 14.1, 'O', [-0.7, 1.7, 1.4], [0, 1.65, 0], [0.1, 0, 0]],
  ['axis', 15.2, 110, 60, 26, 20, 11, 8.4, 1.0],
  ...filler(17.0, 53.2),
  // The home run.
  ['axis', 53.2, 100, 82, 4, 6, 5.6, 4.6, 1.3],
  ['axis', 54.55, 60, 40, 3, 3, 3.4, 4.0, 1.0, 'C'],
  ['follow', 56.4, 'C', [1.4, 2.6, 1.6], 0.3],
  ['rel', 57.6, 'O', [0.7, 1.1, 2.3], [0, 1.55, 0], [0, 0, 0.3]],
  ['axis', 59.8, 130, 150, 5, 6, 4.4, 4.0, 1.4, 'O'],
  ['follow', 62.2, 'C', [-1.6, 0.5, 1.9], 0.7],
  ['rel', 65.3, 'C', [0.45, 1.5, 1.5], [0, 1.58, 0], [0, 0, 0]],
  ['axis', 67.1, 100, 80, 5, 5, 4.2, 3.4, 1.2],
  ['rel', 69.4, 'O', [-0.6, 1.75, 1.35], [0, 1.65, 0], [0, 0, 0]],
  ['rel', 70.9, 'C', [1.0, 1.4, 2.0], [0, 1.3, 0], [0, 0, 0]],
  ...filler(72.6, 98.8),
  // The finish.
  ['axis', 98.8, 90, 90, 4, 4, 5.6, 4.4, 1.2],
  ['rel', 100.2, 'C', [0.5, 1.3, 1.0], [0, 1.3, 2.2], [0, 0, 0]],
  ['axis', 101.0, 70, 60, 2, 2, 3.4, 3.0, 1.1, 'O'],
  ['axis', 102.6, 90, 50, 6, 14, 7.0, 6.0, 0.9],
  ['follow', 104.0, 'O', [2.2, 1.6, 2.2], 0.3],
  ['axis', 105.5, 80, 20, 5, 14, 4.2, 5.4, 1.3, 'C'],
  ['axis', 108.6, 20, 200, 10, 32, 6.0, 10.0, 1.2, 'C'],
];

export const CAPTIONS = [
  { t0: 0.8, t1: 3.6, text: 'MADNESS ARENA', type: 'title', rise: 0.8 },
  { t0: 1.4, t1: 3.6, text: 'ROBOTS  ·  FLAGSTONE  ·  LAVA', type: 'sub', rise: 0.8 },
  { t0: 3.4, t1: 6.6, text: 'CLAUDE  —  MADNESS SWORD  +  DAGGER', color: '#ffb48a' },
  { t0: 6.4, t1: 9.8, text: 'OPENAI  —  BASEBALL BAT', color: '#5fe3b8' },
  { t0: 13.4, t1: 15.2, text: 'ROUND ONE', type: 'title', size: 72, rise: 0.3 },
  { t0: 15.4, t1: 17.2, text: 'FIGHT!', type: 'title', size: 120, rise: 0.15 },
  { t0: 37.0, t1: 38.8, text: 'ROUND TWO', type: 'title', size: 72, rise: 0.3 },
  { t0: 54.7, t1: 56.5, text: 'HOME RUN.', type: 'title', size: 96, color: '#5fe3b8', rise: 0.15 },
  { t0: 59.5, t1: 62.0, text: 'Claude is down…', color: '#ffb48a' },
  { t0: 65.5, t1: 67.4, text: 'ROUND THREE', type: 'title', size: 72, rise: 0.3 },
  { t0: 68.6, t1: 70.4, text: 'DISARMED', type: 'title', size: 80, color: '#ffb48a', rise: 0.15 },
  { t0: 70.4, t1: 72.4, text: 'Claude salutes. OpenAI is not done.', color: '#ffffff' },
  { t0: 101.8, t1: 105.2, text: 'K.O.', type: 'title', size: 160, color: '#ffb48a', rise: 0.15 },
  { t0: 108.8, t1: 118.0, text: 'CLAUDE WINS', type: 'title', size: 96, color: '#f08a5d', rise: 0.8 },
  { t0: 111.0, t1: 118.0, text: 'built entirely from the Madness Engine', type: 'sub', rise: 0.8 },
];
