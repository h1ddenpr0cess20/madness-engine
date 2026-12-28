/**
 * Every shot of it: `plan(score, beat, aspect)` is what is on the page at that beat. A page is panels, one over another: each has its paper (his is white, the other's black),
 * the piece of the page it covers (`clip`, in pages from the top left), a camera (montage.js) and who is in it; then what is inked on it (marks.js) and written (letters.js).
 */
import { ease, hash, mix } from './montage.js';
import { add, between, clamp, HOLDS, lerp, smooth } from './holds.js';
import { BEATS, SECOND } from './score.js';
import { MEET, rider, tilt } from './tilt.js';

/** A camera. */
const eye = (at, look, fov, more = {}) => ({ at, look, fov, ...more });
/** Where on them things are: in their own space, going toward +z. */
const AT = { black: { head: [-0.01, 1.52, -0.29], engine: [-0.1, 0.45, 0], front: [0, 0.318, 0.818], rear: [0, 0.318, -0.818], pipe: [-0.2, 0.3, -1] }, white: { head: [-0.03, 1.52, -0.46], engine: [-0.1, 0.45, 0], front: [0, 0.35, 1.04], rear: [0, 0.33, -1], pipe: [-0.2, 0.3, -1] } };
const PAPER = { black: 'white', white: 'black' };
const still = (more = {}) => ({ speed: 0, foot: 1, lean: 0.08, hold: HOLDS.up, ...more }), going = (t, more = {}) => ({ speed: 17, foot: 0, lean: 0, rolled: t * 3, time: Math.floor(t * 15 + 1e-4) / 15, hold: HOLDS.drag, ...more });
const one = (who, state) => ({ [who]: state });
/** Half the page, on one side of the line through a and b (pages from the top left): the side with `on` in it. */
function half(a, b, on) { const d = [b[0] - a[0], b[1] - a[1]], n = [-d[1], d[0]], s = Math.sign((on[0] - a[0]) * n[0] + (on[1] - a[1]) * n[1]) || 1, F = 6, p = add(a, d, -F), q = add(a, d, F); return [p, q, add(q, n, s * F), add(p, n, s * F)]; }

/** Each scene. It is given { b (beats into it), bars, beats, t (seconds into it), p (0 to 1), tall (the page stands up), d (a hash of its own), m (1, or -1 when it is seen from the other side), first (the one made by hand) }. */
const SCENE = {
  // Him, small, waiting. The other, the same.
  wait: (c) => lone('black', c), other: (c) => lone('white', c),
  stare({ b, t, tall }) {
    const near = b >= 4, k = near ? 1.95 : 1, cut = tall ? [[0, 0.56], [1, 0.44]] : [[0.58, 0], [0.42, 1]];
    const face = (who, m) => { const h = AT[who].head, x = (tall ? 0.05 : who === 'black' ? (near ? -0.60 : -0.44) : 0.42), y = (tall ? (who === 'black' ? (near ? 0.66 : 0.48) : near ? -0.42 : -0.5) : 0) - (near ? 0.03 : 0.02); return { paper: PAPER[who], clip: half(...cut, tall ? [0.5, who === 'black' ? 0 : 1] : [who === 'black' ? 0 : 1, 0.5]), v: eye([m * -0.92, 1.53, h[2] + 0.62 + t * 0.012], add(h, [0, near ? -0.005 : -0.03, 0]), 26, { k: k * (tall ? 0.52 : 1) * (1 + t * 0.012), x, y, roll: m * 0.05 }), cast: one(who, still({ hold: HOLDS.drag, turns: { head: [0.06, m * -0.10, 0] }, lids: near ? 0.35 : 0.2 })) }; };
    return { panels: [face('black', 1), face('white', -1)], rule: cut, words: [{ text: 'ゴゴゴ', at: tall ? [0.12, 0.17] : [0.085, 0.27], size: 0.15, down: true, step: 0.8, grow: 0.86, show: (b + 1) / 4, ink: '#000' }, { text: 'ゴゴゴ', at: tall ? [0.14, 0.80] : [0.555, 0.74], size: 0.15, down: true, step: 0.8, grow: 0.86, show: (b + 1) / 4, ink: '#f2f2f2' }], jump: 0.5 };
  },
  // A beat each: what is about to be used.
  parts({ b, t, first, d, beats, tall }) {
    const i = Math.floor(b), n = first ? (beats < 8 ? [0, 5, 6, 7][i] : i) : Math.floor(d(i) * 7.99), who = (i + (first ? 0 : Math.round(d(9)))) % 2 ? 'white' : 'black', in1 = b - i, f = AT[who].front, grip = who === 'black' ? [-0.35, 1.11, -0.065] : [-0.365, 1.10, -0.255], q = still({ hold: HOLDS.up, lids: 0.3 });
    const list = [
      [eye([-1.15, 1.32, 0.35], add(grip, [0, -0.04, 0]), 36, { x: 0.15 }), q],
      [eye([-0.55, 0.62, 2.7], [0.04, 0.74, 0.4], 24, { x: -0.1 }), q],
      [eye([-1.25, 0.62, 0.72], [-0.12, 0.50, 0], 34, {}), q],
      [eye([1.5, 0.35, 0.9], [0.3, 0.12, 0.05], 24, { x: 0.2, y: -0.2 }), q],
      [eye([1.25, 1.42, 0.10], [0.30, 1.03, 0.16], 30, { x: -0.1 }), q],
      [eye([-0.62, 1.50, AT[who].head[2] + 0.52], add(AT[who].head, [0, -0.035, 0.04]), 21, { x: -0.12 }), { ...q, hold: HOLDS.drag }],
      [eye([-1.75, 1.75, 0.7], [-0.50, 1.88, 0.02], 34, { roll: 0.85 }), q],
      [eye([-1.3, 0.2, 1.9], add(f, [0, 0.02, 0]), 30, { roll: -0.12 }), q],
    ][n];
    return { panels: [{ paper: PAPER[who], v: { ...list[0], k: (list[0].k ?? 1) * (tall ? 0.82 : 1) * (1.05 + 0.10 * Math.exp(-in1 * 5) + 0.03 * in1) }, cast: one(who, list[1]) }], jump: 1, t };
  },
  // Up it goes. (The photograph, from the gutter.)
  rev({ b, t, tall, d, first }) {
    const who = first || d(1) < 0.5 ? 'black' : 'white', up = smooth(0.2, 1.4, b), hold = between(HOLDS.up, HOLDS.raised, up), shake = Math.sin(t * 90) * 0.004;
    return { panels: [{ paper: PAPER[who], focus: { at: [0, 1.15, 0], inner: tall ? 0.34 : 0.46 }, v: eye([-0.95, 0.20, 2.45 - t * 0.15], [-0.04, 1.06 + shake, 0], 46, { k: tall ? 0.62 : 0.92, roll: 0.10, x: tall ? 0.05 : 0.08, y: -0.12 }), cast: one(who, still({ hold, time: t, turns: { head: [-0.05, -0.1, 0] } })) }], words: [{ text: 'ヴォン', at: tall ? [0.5, 0.17] : [0.80, 0.24], size: tall ? 0.24 : 0.25, angle: -0.12, show: Math.min(1, b * 1.4), paperInk: true, grow: 0.92 }], jump: 1 };
  },
  launch({ b, t, tall, d, first }) {
    const who = first || d(1) < 0.5 ? 'black' : 'white', z = 3.4 * t * t, r = AT[who].rear, foot = clamp(1 - t / 0.25);
    return { panels: [{ paper: PAPER[who], v: eye([-1.25, 0.28, -2.75 + 1.1 * t], [-0.1, 0.80, z * 0.65], 50, { k: tall ? 0.72 : 1, roll: -0.10, y: -0.10 }), cast: one(who, { ...going(t * 3), z, foot, squat: 0.75, dive: 0.02, speed: 4 + 12 * t, rolled: z + t * 4, hold: between(HOLDS.up, HOLDS.drag, smooth(0, 1.0, t)) }), speed: { amount: 0.4 + t * 0.6, angle: 0, focusAt: [0, 0.9, z + 30] }, smoke: { from: add(r, [0, -0.28, -0.1]), t, n: 26 } }], words: [{ text: 'ドンッ', at: tall ? [0.5, 0.15] : [0.19, 0.20], size: 0.23, angle: -0.08, show: Math.min(1, b * 2), paperInk: true }], jump: 1.5 };
  },
  // Side by side on the page, and not on the road: one that way, the other this.
  charge({ b, t, tall }) {
    const side = (who, m, big) => { const bob = 0.008 * Math.sin(Math.floor(t * 15) * 2.1); return { paper: PAPER[who], speed: { angle: 0, run: m * t * 3.4, amount: big ? 2.4 : 2, clear: big ? 0.5 : 0.35 }, v: big ? eye([m * -2.6, 0.55, 1.15], [0, 0.88 + bob, 0.05], 42, { k: tall ? 0.60 : 1.02, roll: m * 0.09, x: m * -0.03 }) : eye([m * -4.4, 0.75, 0.35], [0, 0.88 + bob, 0], 30, { k: tall ? 0.34 : 0.45, x: m * (-0.30 + 0.13 * t), y: m * (tall ? 0.44 : 0.46) }), cast: one(who, going(t, { hold: big ? between(HOLDS[who === 'black' ? 'drag' : 'high'], HOLDS.high, 0) : HOLDS[who === 'black' ? 'drag' : 'high'], dive: 0.1, turns: { spine: [0.14, 0, 0], head: [-0.12, 0, 0] } })) }; };
    if (b >= 8) { const who = b < 12 ? 'black' : 'white', p = side(who, who === 'black' ? 1 : -1, true); return { panels: [p], jump: 1.2 }; }
    const cut = [[0, 0.53], [1, 0.47]]; return { panels: [{ ...side('black', 1), clip: half(...cut, [0.5, 0]) }, { ...side('white', -1), clip: half(...cut, [0.5, 1]) }], rule: cut, words: [{ text: 'ブォォォ', at: tall ? [0.30, 0.07] : [0.14, 0.09], size: 0.11, grow: 0.9, lean: -0.25, show: b / 2, ink: '#000' }, { text: 'ブォォォ', at: tall ? [0.70, 0.94] : [0.86, 0.93], size: 0.11, grow: 0.9, lean: -0.25, show: b / 2, ink: '#f2f2f2' }], jump: 0.6 };
  },
  spiral({ b, t, tall, bars }) {
    const who = b < bars * 2 ? 'black' : 'white', m = who === 'black' ? 1 : -1, f = AT[who].front, s = (b % (bars * 2)) / (bars * 2), near = mix(1.35, 0.40, s ** 1.5);
    return { panels: [{ paper: PAPER[who], wheel: { who, turn: m * t * 5.5 }, speed: { angle: 0, run: m * t * 3.4, amount: 1.6, clear: 0.9 }, v: eye([m * -near, 0.36, f[2] + 0.22 * m * 0], add(f, [0, 0.02, 0]), 44, { k: tall ? 0.72 : 1.1, roll: m * 0.5 * s, x: m * -0.02 }), cast: one(who, going(t, {})) }], jump: 0.8 };
  },
  // From a long way up: the line between them is the road.
  above({ b, t, tall, beats, m }) {
    const u = mix(tall ? -0.50 : -1.0, -0.13, (b / beats) ** 0.8), up = mix(27, tall ? 17 : 11, ease(b / beats));
    return { split: 'road', panels: [{ v: eye([0, up, 0.01], [0, 0, 0], 40, { roll: m * (tall ? 0.10 : 1.15) + 0.10 * t }), cast: tilt(u, { time: t, lead: 0.3 }), speed: { road: true, run: t * 3, amount: 0.8, clear: 0.4 } }], jump: 0.6 };
  },
  pov({ b, t, tall, beats }) {
    const u = mix(-0.62, -0.115, (b / beats) ** 0.7), q = tilt(u, { time: t }), B = q.black; B.turns = {}; B.hold = HOLDS.drag;
    return { split: 'road', panels: [{ v: eye([B.x - 0.62, 1.74, B.z - 1.70], [-0.05, 1.14, B.z + 6], 34, { k: tall ? 0.70 : 1, x: tall ? 0.10 : 0, roll: 0.05 * Math.sin(t * 3), y: -0.12 }), cast: q, focus: { at: [q.white.x, 1.1, q.white.z], inner: 0.34, split: true } }], jump: 1 };
  },
  // Faster, and faster.
  cuts({ b, t, first, d, tall }) {
    const fast = b >= 4, i = fast ? 4 + Math.floor((b - 4) * 2) : Math.floor(b), who = i % 2 ? 'white' : 'black', m = who === 'black' ? 1 : -1, n = first ? i : Math.floor(d(i) * 12) % 12, h = AT[who].head, f = AT[who].front, from = who === 'black' ? 'drag' : 'high', turn = { spine: [0.10, -0.12, 0], chest: [0.1, -0.2, 0], head: [-0.06, -0.12, 0] };
    const list = [
      [[-1.05, 1.42, h[2] + 0.95], add(h, [0, -0.06, 0]), 30, from], [[-1.5, 0.5, 2.4], [0, 1.0, 0], 40, from], [[-1.5, 0.75, -1.2], [-0.45, 0.62, -0.5], 44, 'drag'], [[-0.7, 0.5, 2.6], [0, 0.72, 0.5], 34, from],
      [[-0.62, 1.52, h[2] + 0.50], add(h, [0, -0.02, 0.03]), 22, from], [[-0.62, 1.52, h[2] + 0.50], add(h, [0, -0.02, 0.03]), 22, from], [[-1.1, 0.35, f[2] + 0.6], f, 40, from], [[-1.1, 0.35, f[2] + 0.6], f, 40, from],
      [[0.62, 1.42, 0.95], [-0.24, 1.55, -0.1], 46, 'high'], [[0.80, 1.72, -1.45], [-0.12, 1.50, 0], 38, 'high'], [[-0.5, 1.25, 2.3], [0, 1.25, -0.2], 30, 'high'], [[-0.5, 1.25, 2.3], [0, 1.25, -0.3], 30, 'high'],
    ][n];
    // (With the sword up by his face, he is seen from the other side of it.)
    if (from === 'high' && [0, 4, 5].includes(n)) { list[0] = [-list[0][0], list[0][1] + 0.04, list[0][2]]; for (const c of ['spine', 'chest', 'head']) turn[c] = [turn[c][0], c === 'head' ? 0.16 : turn[c][1], 0]; }
    const near = fast ? 1.18 : 1.04; return { panels: [{ paper: PAPER[who], v: eye(list[0], list[1], list[2], { k: near * (tall && n > 7 ? (n === 9 ? 0.60 : 0.72) : 1) + 0.06 * (b % 1), roll: m * 0.14, x: tall && (n === 8 || n === 9) ? (n === 9 ? -0.36 : -0.24) : m * -0.06 }), cast: one(who, going(t, { hold: HOLDS[list[3]], turns: turn, lids: 0.25 })), ...([2, 3, 6, 7].includes(n) ? { speed: { angle: m * 0.14, run: t * 3.4, amount: 1, clear: 0.7 } } : { focus: { at: list[1], inner: 0.50 } }) }], jump: 1 };
  },
  // Nothing moves but a little.
  breath({ b, beats, tall }) { return { split: true, panels: [{ v: tall ? eye([1.6, 3.3, -6.6], [0, 1.0, 0.2], 40, { k: 0.60 + 0.02 * (b / beats), roll: 0.08 }) : eye([-6.2, 1.15, -0.35], [0, 1.22, 0], 30, { k: 0.84 + 0.03 * (b / beats), x: -0.09, y: -0.04 }), cast: tilt(mix(-0.085, -0.045, b / beats), { time: 0.5 + (b * SECOND) / 6 }) }], jump: 0.4, heart: true }; },
  clash({ b, t, tall }) {
    const first = b < 2, u = first ? 0 : 0.0015 + 0.0035 * ((b - 2) / 6), way = b >= 4;
    const v = first ? eye([0.62, 1.70, -1.55], add(MEET, [0, 0.02, 0]), 40, { k: (tall ? 0.62 : 1) * (1.0 - 0.03 * b), roll: 0.06 }) : way ? eye([-0.2, 0.32, -4.6], [0, 1.28, 0], 40, { k: (tall ? 0.46 : 0.95) + 0.02 * (b - 4), roll: -0.07 }) : eye([0.4, 2.6, -4.6], [0, 1.18, 0], 40, { k: tall ? 0.52 : 0.96, roll: 0.05 });
    return { split: true, hit: t, panels: [{ v, cast: tilt(u, { time: 0.6 + t / 8 }), focus: { at: MEET, inner: first ? 0.36 : 0.50, amount: first ? 1.4 : 1, split: true }, star: { at: MEET, size: first ? 0.40 * Math.exp(-t / 0.16) + 0.075 : 0.075 }, sparks: { at: MEET, age: first ? t * 0.35 : 0.05 + (t % 0.8) * 0.3 } }], words: first || b < 4 ? [{ text: 'ギィン', at: tall ? [0.5, 0.17] : [0.24, 0.22], size: tall ? 0.24 : 0.30, angle: -0.10, grow: 0.94, step: 0.86, show: Math.min(1, b * 3), ink: '#000' }] : [], jump: 1 };
  },
  // Round it, while it lasts.
  orbit({ b, beats, t, tall, m }) {
    const a = mix(2.7, 2.7 + m * Math.PI * 1.35, ease(b / beats) * 0.5 + (b / beats) * 0.5), r = (tall ? 1.35 : 1) * mix(4.4, 2.5, Math.sin((b / beats) * Math.PI)), u = mix(0.004, 0.016, b / beats);
    return { split: true, panels: [{ v: eye([Math.sin(a) * r, 1.15 + 0.7 * Math.sin((b / beats) * 5), Math.cos(a) * r], [0, 1.34, 0], 44, { k: tall ? 0.58 : 0.92, roll: 0.12 * Math.sin(b) }), cast: tilt(u, { time: 0.8 + t / 8 }), star: { at: MEET, size: 0.07 + 0.02 * hash(Math.floor(t * 12)) }, sparks: { at: MEET, age: 0.04 + ((t * 0.9) % 0.55), slow: true } }], jump: 0.3 };
  },
  pass({ b, t, tall, beats }) { const u = 0.06 + 0.17 * (b / beats) ** 0.8; return { split: true, slice: { line: [[0, 0.70], [1, 0.34]], by: 0.02 + 0.13 * ease(clamp(b / 3)) }, panels: [{ v: eye([-4.7, 0.85, 0.2], [0, 1.02, 0.1], 46, { k: tall ? 0.48 : 1, roll: -0.05 }), cast: tilt(u, { time: 1 + t }), speed: { angle: -0.05, amount: 2, clear: 0.4, run: t * 2 } }], words: [{ text: 'ザンッ', at: tall ? [0.5, 0.17] : [0.50, 0.23], size: tall ? 0.24 : 0.24, angle: -0.26, show: Math.min(1, b * 3), ink: '#000' }], jump: 1.4 }; },
  silence({ b, t, tall, beats }) {
    const far = 6.6 + 0.10 * t, q = (n, m) => ({ ...still({ hold: HOLDS.drag, turns: { head: [0.25, 0, 0] } }), x: m * 1.05, z: m * far, heading: m > 0 ? 0 : Math.PI });
    return { split: [[tall ? 0 : 0.56, tall ? 0.56 : 0], [tall ? 1 : 0.44, tall ? 0.44 : 1]], blackAt: tall ? [0.5, 0] : [1, 0.5], panels: tall ? [{ v: eye([-6, 1.0, far], [0, 0.9, far], 34, { k: 0.34, x: 0.25, y: 0.42 }), cast: { black: q('black', 1) } }, { v: eye([-6, 1.0, -far], [0, 0.9, -far], 34, { k: 0.34, x: -0.25, y: -0.52 }), cast: { white: q('white', -1) } }] : [{ v: eye([-22, 1.3, 0], [0, 1.0, 0], 34, { k: 0.86, y: -0.42 }), cast: { black: q('black', 1), white: q('white', -1) } }], words: [{ text: 'シーン', at: [0.5, tall ? 0.13 : 0.36], size: tall ? 0.085 : 0.10, step: 1.7, show: clamp((b - 1) / 4), halves: true, wide: 11 }], still: true, end: b / beats };
  },
  // And then things begin to come off.
  ash({ b, t, tall, d, first }) {
    const who = first || d(1) < 0.5 ? 'black' : 'white', h = AT[who].head, look = smooth(4.6, 5.6, b);
    return { panels: [{ paper: PAPER[who], v: eye([-0.62, 1.50, h[2] + 0.66], add(h, [-0.01, -0.055, 0.06]), 24, { k: (tall ? 0.60 : 1) + 0.01 * t, x: tall ? -0.26 : -0.16 }), cast: one(who, still({ hold: HOLDS.drag, turns: { head: [0.10 + 0.20 * look, -0.02, 0] }, gaze: undefined, lids: b > 6.6 && b < 7 ? 1 : 0.15 + 0.2 * look })), fall: { what: 'cigarette', who, t: (b - 4.5) * SECOND, cut: 0.52 } }], words: b >= 6 ? [{ text: 'ポト', at: tall ? [0.86, 0.60] : [0.80, 0.80], size: 0.10, angle: 0.08, show: (b - 5.9) * 1.5, paperInk: true, wide: 14 }] : [], still: true };
  },
  shield({ b, t, tall }) {
    return { panels: [{ paper: 'white', v: eye([-0.75, 1.32, 2.75], [0.02, 1.06, 0], 34, { k: (tall ? 0.70 : 1) + 0.008 * t, x: tall ? 0 : 0.10 }), cast: one('black', still({ hold: HOLDS.up, turns: { head: [0.10 + 0.12 * smooth(3, 4, b), 0, 0] }, lids: b > 5.2 && b < 5.5 ? 1 : 0.15 })), fall: { what: 'windshield', who: 'black', t: (b - 2.6) * SECOND, line: b >= 2 } }], words: b >= 4.5 ? [{ text: 'ガシャン', at: tall ? [0.62, 0.13] : [0.24, 0.84], size: 0.13, angle: -0.06, show: (b - 4.4) * 3, paperInk: true, wide: 15 }] : [], still: true };
  },
  bar({ b, t, tall }) {
    return { panels: [{ paper: 'black', v: eye([-1.5, 1.25, -2.9], [0, 1.02, -0.45], 36, { k: (tall ? 0.66 : 1) + 0.008 * t, x: tall ? 0 : -0.10 }), cast: one('white', still({ hold: HOLDS.up, turns: { head: [0.05, -0.55 * smooth(4.8, 5.4, b), 0] } })), fall: { what: 'sissy bar', who: 'white', t: (b - 2.6) * SECOND, line: b >= 2 } }], words: b >= 4.5 ? [{ text: 'カラン', at: tall ? [0.5, 0.13] : [0.78, 0.84], size: 0.13, angle: 0.06, show: (b - 4.4) * 3, paperInk: true, wide: 15 }] : [], still: true };
  },
  // Round they come.
  again({ b, t, tall, beats, bars }) {
    const s = bars < 2 ? 0.5 + b / beats / 2 : b / beats, far = 7.0, q = (m) => ({ ...still({ hold: between(HOLDS.drag, HOLDS.up, smooth(0.15, 0.45, s)), time: t }), x: m * -0.4, z: m * far, heading: m > 0 ? Math.PI : 0 }), cut = [[tall ? 0 : 0.44, tall ? 0.56 : 0], [tall ? 1 : 0.56, tall ? 0.44 : 1]];
    // (He goes toward +z, so he is the one on the left now, seen from the same side.)
    const k = mix(1, 0.72, ease(s)); return { split: cut, blackAt: tall ? [0.5, 0] : [0, 0.5], panels: tall ? [{ v: eye([-6, 1.0, -far], [0, 0.9, -far], 34, { k: 0.40 * k, x: -0.25, y: 0.42 }), cast: { black: q(-1) } }, { v: eye([-6, 1.0, far], [0, 0.9, far], 34, { k: 0.40 * k, x: 0.25, y: -0.5 }), cast: { white: q(1) } }] : [{ v: eye([-22, 1.3, 0], [0, 1.0, 0], 34, { k: 0.95 * k + 0.05, y: -0.38 }), cast: { black: q(-1), white: q(1) } }], words: [{ text: 'ドドド', at: tall ? [0.25, 0.10] : [0.20, 0.42], size: tall ? 0.09 : 0.11, show: s * 2.2, ink: '#000', step: 0.8 }, { text: 'ドドド', at: tall ? [0.75, 0.93] : [0.80, 0.42], size: tall ? 0.09 : 0.11, show: s * 2.2, ink: '#f2f2f2', step: 0.8 }], idle: true };
  },
};
/** One of them, small, on a page of his own. */
function lone(who, { b, t, tall, m, first, beats }) {
  const s = who === 'black' ? 1 : -1, x = first ? s : m * s; return { panels: [{ paper: PAPER[who], v: eye([-1.9 * s, 1.55, 3.9], [0, 0.95, 0], 34, { k: (tall ? 0.33 : 0.44) + 0.004 * t, x: x * (tall ? 0.12 : 0.34), y: who === 'black' ? -0.26 : 0.02 - 0.18 }), cast: one(who, still({ time: t, hold: HOLDS.up, lids: (b > 4.8 && b < 5.1) || b > beats - 0.3 ? 1 : 0.1 })) }], words: [{ text: 'ドドド', at: [0.5 + x * (tall ? -0.12 : 0.02), who === 'black' ? 0.83 : 0.80], size: tall ? 0.065 : 0.085, step: 0.82, grow: 0.9, show: (b + 0.6) / 3, paperInk: true, angle: -0.10 }], idle: true };
}

/** Where a scene cuts inside itself, beats into it. */
export const INNER = { stare: [4], parts: [1, 2, 3, 4, 5, 6, 7], charge: [8, 12], spiral: [4], cuts: [1, 2, 3, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5], clash: [2, 4] };
export function plan(score, beat, aspect) {
  const at = score.sceneAt(beat), b = Math.max(0, beat - at.from), beats = at.to - at.from, d = (n) => hash(at.seed * 1.37 + n * 5.1 + 0.3);
  return { at, b, ...SCENE[at.name]({ b, beats, bars: beats / BEATS, t: b * SECOND, p: b / beats, tall: aspect < 1, d, m: at.seed && d(33) < 0.5 ? -1 : 1, first: at.seed === 0 }) };
}
/** Before it is played: him, waiting. */
export const waiting = (t, aspect) => ({ at: { name: 'wait', from: 0, lands: [], seed: 0 }, b: 0, ...lone('black', { b: 2, t: t % 8, tall: aspect < 1, m: 1, first: true, beats: 99 }) });
export { lerp, rider };
