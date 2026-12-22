/**
 * A referee's signals. Each arm of one is a key, or keys [[t, key], ...], or a key from `t`: [out, up, ahead], where the
 * wrist is, out to its own side of the middle of him, and up and ahead of the shoulders, in meters on the hero's own build;
 * [out, up, ahead], the way the palm faces; the same, the way the elbow goes; how closed the hand is; how far it is bent
 * up at the wrist. `main` is the arm that does it, his right unless a pose says, and `other` the other; one left out hangs as it did.
 */
const DOWN = [0, -1, 0], IN = [-1, 0, 0], BACK = [0, 0, -1], ON = [0, 0, 1], OUT = [1, -0.35, -0.3], LOW = [0.5, -1, -0.2], WIDE = [1, 0, -0.1];
const arm = (at, palm, elbow, shut = 0, cock = 0) => [...at, ...palm, ...elbow, shut, cock];
const TURN = Math.PI * 2;
/** Between two keys and back, `n` times, from the first. */
const beat = (a, b, n) => (t) => { const u = t < 0.2 ? 0 : t > 0.84 ? 1 : (t - 0.2) / 0.64, w = 0.5 - 0.5 * Math.cos(u * TURN * n); return a.map((v, i) => v + (b[i] - v) * w); };
const HIPS = arm([0.255, -0.4, 0.05], [-0.6, -0.8, 0], [1, 0, -0.9], 0.25);
const FOLDED = { main: arm([-0.13, -0.17, 0.295], [0, -0.3, -1], [0.7, -0.8, 0.1], 0.2), other: arm([-0.1, -0.24, 0.225], [0, -0.3, -1], [0.7, -0.8, 0.1], 0.2) };
const GRASP = { main: arm([0.045, -0.15, 0.345], BACK, LOW, 0.7), other: arm([0.02, -0.08, 0.28], BACK, [0.6, -1, 0], 1) };
const WHISTLE = { seconds: 1.8, means: 'blows the whistle', main: arm([0.13, 0.04, 0.24], [-0.8, 0, -0.6], [0.7, -1, 0], 0.85) };

const signals = (list) => Object.freeze(Object.fromEntries(Object.entries(list).map(([name, it]) => [name, Object.freeze({ seconds: 2.4, ...it })])));
export const REFEREE_SIGNALS = Object.freeze({
  football: signals({
    whistle: WHISTLE,
    touchdown: { means: 'touchdown, field goal, or a good try', main: arm([0.19, 0.55, 0.05], IN, WIDE), other: arm([0.19, 0.55, 0.05], IN, WIDE) },
    'first down': { means: 'first down', point: true, main: [[0.1, arm([0.24, 0.1, 0.42], IN, OUT, 1)], [0.36, arm([0.74, 0, 0.1], [0, -0.3, 1], [0, -1, -0.4], 1)], [1, arm([0.74, 0, 0.1], [0, -0.3, 1], [0, -1, -0.4], 1)]] },
    incomplete: { means: 'incomplete pass, penalty declined, or no good', main: beat(arm([0.42, -0.22, 0.32], DOWN, OUT), arm([-0.1, -0.22, 0.4], DOWN, OUT), 2), other: beat(arm([0.42, -0.28, 0.32], DOWN, OUT), arm([-0.1, -0.3, 0.36], DOWN, OUT), 2) },
    'time out': { means: 'time out', main: beat(arm([0.34, 0.42, 0.1], ON, WIDE), arm([-0.06, 0.46, 0.17], ON, WIDE), 2), other: beat(arm([0.34, 0.42, 0.06], ON, WIDE), arm([-0.06, 0.46, 0.08], ON, WIDE), 2) },
    safety: { means: 'safety', main: arm([0.022, 0.47, 0.06], IN, WIDE), other: arm([0.022, 0.47, 0.06], IN, WIDE) },
    'dead ball': { means: 'dead ball', main: arm([0.21, 0.55, 0.04], ON, WIDE) },
    'start clock': { means: 'start the clock', main: (t) => { const a = Math.min(1, Math.max(0, (t - 0.18) / 0.66)) * TURN * 2; return arm([0.2 + 0.4 * Math.sin(a), 0.03 + 0.42 * Math.cos(a), 0.28 - 0.04 * Math.sin(a)], ON, OUT); } },
    'false start': { means: 'false start or illegal formation', main: (t) => arm([-0.05, -0.17 + 0.075 * Math.sin(t * TURN * 4), 0.31 + 0.075 * Math.cos(t * TURN * 4)], BACK, [1, -0.3, 0], 1), other: (t) => arm([-0.05, -0.17 - 0.075 * Math.sin(t * TURN * 4), 0.31 - 0.075 * Math.cos(t * TURN * 4)], BACK, [1, -0.3, 0], 1) },
    offside: { means: 'offside or encroachment', main: HIPS, other: HIPS },
    holding: { means: 'holding', ...GRASP },
    'pass interference': { means: 'pass interference', main: beat(arm([0.25, -0.14, 0.32], ON, OUT, 0, 1), arm([0.21, -0.06, 0.5], ON, OUT, 0, 1), 2), other: beat(arm([0.25, -0.14, 0.32], ON, OUT, 0, 1), arm([0.21, -0.06, 0.5], ON, OUT, 0, 1), 2) },
    'personal foul': { means: 'personal foul', main: beat(arm([0.12, 0.56, 0.1], IN, WIDE, 0.1), arm([0.05, 0.38, 0.1], [-0.3, -1, 0], WIDE, 0.1), 2), other: arm([-0.03, 0.31, 0.12], ON, WIDE, 1) },
    unsportsmanlike: { means: 'unsportsmanlike conduct', main: arm([0.72, 0, 0.04], DOWN, [0, -0.5, -1]), other: arm([0.72, 0, 0.04], DOWN, [0, -0.5, -1]) },
    'delay of game': { means: 'delay of game', ...FOLDED },
  }),
  hockey: signals({
    whistle: WHISTLE,
    goal: { means: 'goal', point: true, lean: 0.12, main: [[0.1, arm([0.24, 0.25, 0.3], IN, LOW, 1)], [0.32, arm([0.12, -0.2, 0.5], [-0.4, -1, 0], OUT, 1)], [1, arm([0.12, -0.2, 0.5], [-0.4, -1, 0], OUT, 1)]] },
    washout: { means: 'no goal, or play on', main: beat(arm([-0.08, -0.05, 0.42], DOWN, OUT), arm([0.68, -0.03, 0.12], DOWN, OUT), 1.5), other: beat(arm([-0.08, -0.12, 0.36], DOWN, OUT), arm([0.68, -0.03, 0.12], DOWN, OUT), 1.5) },
    delayed: { means: 'a penalty is coming', main: arm([0.21, 0.55, 0.04], ON, WIDE) },
    icing: { means: 'icing', ...FOLDED },
    faceoff: { means: 'drops the puck', seconds: 2, lean: 0.62, sink: -0.1, main: beat(arm([0.08, -0.26, 0.36], DOWN, OUT, 0.55), arm([0.08, -0.3, 0.38], DOWN, OUT, 0), 0.5) },
    tripping: { means: 'tripping', lean: 0.7, sink: -0.13, main: beat(arm([0.4, -0.36, 0.22], IN, OUT), arm([0.29, -0.47, 0.2], IN, OUT), 2) },
    hooking: { means: 'hooking', main: beat(arm([0.12, -0.2, 0.48], [-0.5, 0, -1], LOW, 1), arm([0.14, -0.27, 0.25], [-0.5, 0, -1], LOW, 1), 2), other: beat(arm([0.12, -0.2, 0.48], [-0.5, 0, -1], LOW, 1), arm([0.14, -0.27, 0.25], [-0.5, 0, -1], LOW, 1), 2) },
    slashing: { means: 'slashing', main: beat(arm([0.12, 0.12, 0.32], IN, LOW), arm([0.03, -0.12, 0.34], IN, LOW), 2), other: arm([0.02, -0.2, 0.43], DOWN, OUT, 1) },
    holding: { means: 'holding', ...GRASP },
    'high-sticking': { means: 'high-sticking', main: arm([0.03, 0.2, 0.3], IN, LOW, 1), other: arm([0.03, 0.09, 0.3], IN, LOW, 1) },
    'cross-checking': { means: 'cross-checking', main: beat(arm([0.15, -0.12, 0.25], DOWN, OUT, 1), arm([0.15, -0.06, 0.5], DOWN, OUT, 1), 2), other: beat(arm([0.15, -0.12, 0.25], DOWN, OUT, 1), arm([0.15, -0.06, 0.5], DOWN, OUT, 1), 2) },
    boarding: { means: 'boarding', main: beat(arm([0.24, -0.1, 0.32], IN, OUT, 1), arm([0.12, -0.12, 0.34], IN, OUT, 1), 2), other: arm([0.04, -0.13, 0.34], IN, OUT) },
    roughing: { means: 'roughing', main: beat(arm([0.32, -0.08, 0.2], DOWN, OUT, 1), arm([0.7, 0, 0.12], DOWN, OUT, 1), 1.5) },
    fighting: { means: 'fighting', main: beat(arm([0.2, -0.1, 0.25], [-1, -0.6, 0], LOW, 1), arm([0.12, 0, 0.53], [-1, -0.8, 0], LOW, 1), 2), other: beat(arm([0.12, 0, 0.53], [-1, -0.8, 0], LOW, 1), arm([0.2, -0.1, 0.25], [-1, -0.6, 0], LOW, 1), 2) },
    interference: { means: 'interference', main: arm([-0.09, -0.06, 0.34], BACK, [1, -0.9, 0], 1), other: arm([-0.09, -0.06, 0.26], BACK, [1, -0.9, 0], 1) },
    misconduct: { means: 'misconduct', main: HIPS, other: HIPS },
    'penalty shot': { means: 'penalty shot', main: arm([-0.07, 0.45, 0.12], ON, WIDE, 1), other: arm([-0.07, 0.45, 0.04], ON, WIDE, 1) },
  }),
});
