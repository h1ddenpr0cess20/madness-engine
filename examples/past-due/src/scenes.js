/**
 * The director: for a beat, what is going on and which views of it are on the page. A scene is ({ t (0 to 1 through it), b (beats into it), beat, at (the scene in the
 * score) }) to { play(cast), views, ... }. A view is a camera { at, look, fov, roll } and a place on the page { x, y, k }, with others for a tall page in `tall`;
 * it may have a `play` of its own, or be `still` (no marks on it).
 */
import { add, clamp, GROUND, GUN, lerp, mix, MOVES, smooth, spun, WALL } from './cast.js';
import { count, feel, hash, SECOND } from './score.js';

const TAU = 2 * Math.PI, ease = (t) => t * t * (3 - 2 * t), out = (t) => 1 - (1 - clamp(t)) ** 3;
/** How long a stick is on its way, in seconds. */
export const FLY = 0.05;
const since = (e, beat) => (beat - e.beat) * SECOND;

// ——— The lights of the compound run round it, quicker with every blow; and go out in a ring from him when he shoots.
const lightsAt = (beat) => { const n = count(['shot', 'blow', 'bat', 'kick', 'blast', 'step'], beat) * 0.35 + beat * 0.25, hit = feel(['shot', 'blow', 'bat', 'kick', 'blast', 'stamp'], beat, 0.16); const off = count(['off'], beat, 0.01); return (a, r) => (off >= 2 || (off >= 1 && Math.sin(a) > -0.2) ? 0 : clamp(0.12 + 0.88 * Math.max(0, Math.cos(a * 3 - n * 2 + r * 4)) ** 3 + 0.8 * hit)); };
const home = (c, beat, more) => c.compound({ lights: lightsAt(beat), turn: 0.09 * count(['shot', 'blow', 'bat', 'kick', 'blast', 'step', 'stamp'], beat), ...more });

// ——— The gun, and those it is for.
const FAR = 4.3, bearing = (e) => (e.yaw ?? (hash(e.beat * 3.7) - 0.5) * 1.5);
/** Where one is, feet first, when the stick meets it, and its coin there. */
const met = (e) => add(spun([0, 0, FAR], bearing(e)), [0, 0.02 + 0.35 * hash(e.beat + 0.3), 0]);
function aim(c, shots, beat) {
  const next = shots.find((e) => e.beat > beat), last = shots.findLast((e) => e.beat <= beat) ?? next, to = next ?? last, gap = Math.max(1e-6, to.beat - last.beat), u = to === last ? 0 : smooth(gap * 0.35, gap * 0.9, beat - last.beat), of = (e) => { const p = metAt(c, e); return [bearing(e), -Math.atan2(p[1] - GUN[1], Math.hypot(p[0], p[2]) - GUN[2])]; };
  const [a, b] = [of(last), of(to)]; return { yaw: mix(a[0], b[0], u), pitch: mix(a[1], b[1], u) };
}
export const spinAt = (beat) => count(['shot'], beat, 0.35);
const shoot = (c, shots, beat, more) => c.sam.gun(beat, { ...aim(c, shots, beat), kick: feel(['shot'], beat, 0.09), spin: spinAt(beat), yell: feel(['shot'], beat, 0.16) * 0.8, ...more });
/** One of them, over the wall, met by a stick, and off again, its coin one way and its letter another. */
function victim(c, e, beat) {
  const s = since(e, beat) - FLY, yaw = bearing(e), way = spun([0, 0, 1], yaw), p = met(e); if (s < -0.75 || s > 1.4) return;
  if (s < 0) { c.creditor(`run${((Math.floor((s + 2) * 14) % 8) + 8) % 8}`, add(add(p, way, -s * 5.2), [0, s * 0.5 - 4.4 * s * s, 0]), [yaw + Math.PI, 0.22]); }
  if (s < 0 && s > -FLY) { const m = c.muzzle(), to = c.coinOf('run0', p, [yaw + Math.PI]), u = 1 + s / FLY; c.stick(lerp(m, to, u), [yaw + Math.PI / 2, 0, u * 2], 0.42); }
  if (s >= 0) thrown(c, e, s, p, add(way, [0, 0.35, 0]), yaw + Math.PI);
}
/** One struck at `p` `s` seconds ago, and sent along `push`. */
function thrown(c, e, s, p, push, yaw, { coin = true, speed = 5.5 } = {}) {
  const n = hash(e.beat * 7 + 1), side = spun([1, 0, 0], yaw), fall = -6.5 * s * s;
  c.creditor(`thrown${s < 0.12 ? 0 : s < 0.35 ? 1 : 2}`, add(add(p, push, speed * s), [0, 0.6 * s + fall * 0.6, 0]), [yaw, -s * (3.5 + 3 * n), (n - 0.5) * s * 5], { headless: true });
  if (coin) { const at = c.coinOf('run0', p, [yaw]); c.coin(add(add(add(at, push, (speed + 3.5) * s), side, (n - 0.5) * 4 * s), [0, 2.6 * s + fall * 0.7, 0]), [yaw + s * 9, s * 21, 0]); }
  c.letter(add(add(add(p, push, speed * 0.55 * s), side, (n < 0.5 ? 1 : -1) * 1.7 * s), [0, 1.7 + 1.6 * s + fall * 0.35, 0]), [yaw + 5 * s, 7 * s, 4 * s], 1.1);
}

// ——— All of them, in rings, in step.
const ROW = 1.05;
/** Rings of them round the wall from `near` out; each beat every ring goes on a place, the next ring the other way, and all come `closer`. `gap` leaves out those within it of the front. */
function ranks(c, beat, { rings = 6, near = 4.7, pose = null, steps = count(['step'], beat, 0.7), only = null } = {}) {
  const list = [], frame = ((Math.floor(steps * 4 + 1e-4) % 4) + 4) % 4;
  for (let r = 0; r < rings; r++) { const R = near + r * 1.45, n = Math.round((TAU * R) / ROW), hop = 0.09 * Math.sin(Math.PI * (steps % 1)); for (let i = 0; i < n; i++) { const a = ((i + (r % 2 ? -steps : steps) * 0.5) / n) * TAU; if (!only || only(Math.atan2(Math.sin(a), Math.cos(a)), r)) list.push([Math.sin(a) * R, GROUND + hop, Math.cos(a) * R, a + Math.PI]); } }
  c.crowd(pose ?? `march${frame}`, list);
}

// ——— Hand to hand. Each comes in at him so that his fist, or his boot, is on the coin, or the tie, on the beat.
const bySame = (e) => { const m = MOVES[e.move], boot = /sole|shin/.test(m.with); return { m, boot }; };
export function fight(c, blows, beat, { from = [0, 0, 0] } = {}) {
  const next = blows.findIndex((e) => e.beat > beat), last = blows[next < 0 ? blows.length - 1 : next - 1], to = blows[next], gap = ((to?.beat ?? 99) - (last?.beat ?? -99)) * SECOND, wind = Math.min(0.26, gap * 0.6), now = !last || (to && -since(to, beat) <= wind) ? to : last;
  c.sam.blow(now.move, since(now, beat), { beat, before: now === to ? gap : 9, after: now === last ? gap : 9, at: from });
  for (const e of blows) {
    const { m, boot } = bySame(e), s = since(e, beat), touch = add(c.reach[e.move], from), pose = boot ? 'run2' : 'run0'; if (s < -0.8 || s > 0.75) continue;
    // (He faces Sam, his coin a hair off the fist.)
    const yaw = Math.PI, mark = boot ? add([0, 1.28, 0], [0, 0, -0.17]) : add(c.coinOf(pose, [0, 0, 0], [yaw]), [0, 0, -0.07]), p = touch.map((x, i) => x - mark[i]), come = [0.1 * (hash(e.beat) - 0.5), 0, 1];
    if (s < 0) c.creditor(`run${((Math.floor((s + 2) * 13) % 8) + 8) % 8}`, add(add(p, come, -s * 3.4), [0, s * 0.3 - 1.2 * s * s, 0]), [yaw, 0.12]);
    else if (s < 0.035) c.creditor(pose, p, [yaw]); else thrown(c, e, s - 0.035, p, m.push, yaw, { speed: 4.6 });
  }
}

// ——— The letters he sends back.
function pitch(c, e, beat) {
  const s = since(e, beat), at = c.reach.swing; if (s < -0.6 || s > 0.9) return;
  c.letter(s < 0 ? add(at, [0.4, 0.55, 9], -s) : add(add(at, [1.2, 3.6, 12], s), [0, -3 * s * s, 0]), s < 0 ? [s * 3, 0.2 + s * 9, 0.2] : [s * 14, s * 22, 0.4], 1.5);
}

export const DIRECT = {
  alone: ({ t, beat }) => ({ quiet: true, play(c) { home(c, beat); c.sam.watch(beat, { yaw: 0.3 }); }, views: [
    { at: [5.5, 2.6, 9.5], look: [0, -0.1, 0], fov: 44, x: mix(0.56, 0.5, t), y: -0.4, k: 0.36, tall: { x: 0.2, y: -0.5, k: 0.3 } },
    // The first of the letters.
    { still: true, play(c) { c.letter([0, 0, 0], [Math.sin(t * 9) * 0.7, 0.5 * Math.sin(t * 13), 0.5 * Math.sin(t * 7)], 1); }, at: [0, 0, 1], look: [0, 0, 0], fov: 40, x: mix(-0.85, 0.2, ease(t)), y: mix(0.95, 0.02, t) + 0.05 * Math.sin(t * 14), k: 0.22, tall: { x: mix(-0.7, 0.1, t), k: 0.2 } }] }),
  eyes: ({ t, beat }) => ({ quiet: true, play(c) { c.sam.watch(beat, { look: mix(0.16, -0.05, smooth(0.35, 0.6, t)), gust: 0.7 }); }, views: [{ at: [mix(0.34, 0.24, t), 1.6, 1.0], look: [0, 1.68, 0.1], fov: mix(31, 26, t), roll: 0.05, x: 0.34, y: -0.02, tall: { x: 0.05, k: 0.62 } }] }),
  // They turn up: one more at every beat.
  caller: ({ b, beat, at }) => { const i = Math.min(3, Math.floor(b + 1e-6)), s = b - i, stop = 0.05 * Math.exp(-s * 9);
    const rank = (n, wide) => (c) => { for (let j = 0; j < n; j++) c.creditor(j % 2 ? 'demand' : 'stand', [(j - (n - 1) / 2) * wide, stop * 2, -Math.abs(j - (n - 1) / 2) * 0.35], [0]); };
    return { quiet: true, ...[
      { play: rank(1, 1), views: [{ at: [0.16, 1.72, 1.35 - 0.1 * s], look: [0, 1.8, 0], fov: 40, roll: 0.05, x: -0.32, k: 1.15, tall: { x: 0, k: 0.75 } }] },
      { play: rank(2, 0.9), views: [{ at: [-0.9, 0.35, 2.2], look: [0, 1.15, 0], fov: 58, roll: -0.16, x: 0.24, k: 1.15, tall: { k: 0.8 } }] },
      { play: rank(5, 0.75), views: [{ at: [1.9, 1.95, 2.0], look: [0, 1.5, -0.3], fov: 48, roll: 0.1, x: -0.1, k: 1.1, tall: { k: 0.8 } }] },
      { play: (c) => ranks(c, beat, { rings: 5, near: 4.7, pose: 'stand', only: (a) => Math.abs(a) < 0.85, steps: at.from }), views: [{ at: [0, 1.4, 0], look: [0, -0.35, 6], fov: 44 + 4 * s, x: 0, y: 0, k: 1, tall: { k: 1 } }] },
    ][i] }; },
  // From straight above it is a seal: him, his floor, his wall, and all of them, going round.
  siege: ({ t, beat }) => ({ quiet: true, play(c) { home(c, beat); c.sam.hover(beat, { at: [0, 0.3, 0], yaw: t * 1.2 }); ranks(c, beat, { rings: 6 }); }, views: [{ at: [0.01, mix(9, 21, ease(t)), 0.9], look: [0, 0, 0], fov: 50, roll: mix(-0.3, 0.9, t), k: 1, tall: { k: 0.8 } }] }),
  guns: ({ b, t, beat, at }) => ({ play(c) { home(c, beat); shoot(c, at.lands, beat); for (const e of at.lands) victim(c, e, beat); }, views: [b < 4
    ? { at: [mix(1.15, 0.75, t * 2), 0.16, 2.35], look: [0, 1.12, 0.1], fov: 64, roll: mix(0.2, 0.1, t * 2), x: -0.06, y: -0.05, k: 1.12, tall: { x: 0, k: 0.75 } }
    : { at: [6.4, 1.35, mix(3.4, 2.6, t * 2 - 1)], look: [0, 0.95, 2.1], fov: 42, roll: -0.06, x: 0, k: 1, tall: { k: 0.55 } }] }),
  cutup: ({ b, beat, at }) => { const i = at.lands.filter((e) => b >= e.at - 1e-6).length - 1, e = at.lands[i], s = since(e, beat), yaw = bearing(e), p = met(e), by = (q) => add(spun(q, yaw), [0, p[1], 0]);
    return { play(c) { home(c, beat); shoot(c, at.lands, beat); for (const q of at.lands) victim(c, q, beat); }, views: [[
      // What it is to be on the wrong end of it.
      () => ({ at: by([1.05, 1.75, 5.4]), look: by([0, 1.85, 4.1]), fov: 50, roll: -0.14, x: -0.2, k: 1.05, tall: { x: 0, k: 0.7 } }),
      () => ({ at: spun([-1.05, 0.12, 1.9], yaw), look: [0, 1.15, 0.2], fov: 74, roll: -0.26, x: 0.1, k: 1.3, tall: { k: 0.8 } }),
      () => ({ at: by([0.02, 6.4, 2.4]), look: by([0, 0, 2.3]), fov: 54, roll: 0.8 + yaw, x: 0.1, k: 1, tall: { k: 0.6 } }),
      () => ({ at: by([-1.6, 1.3, 3.0]), look: by([0, 1.75, 4.5]), fov: 56, roll: 0.2, x: 0.18, k: 1, tall: { k: 0.7 } }),
      () => ({ at: spun([1.5, 0.95, 4.6], yaw), look: spun([0, 1.15, 1.2], yaw), fov: 70 + 8 * s, roll: 0.24, x: -0.05, k: 1.15, tall: { k: 0.8 } }),
    ][i]()] }; },
  // Over his shoulder: how many there are.
  over: ({ t, beat, at }) => ({ play(c) { home(c, beat); shoot(c, at.lands, beat); for (const e of at.lands) victim(c, e, beat); ranks(c, beat, { rings: 9, near: 5.6, steps: beat * 0.5, only: (a) => Math.abs(a) < 1.0 }); }, views: [{ at: [mix(-1.75, -1.45, t), 2.3, -1.5], look: [0.5, 0.75, 4], fov: 58, roll: 0.07, x: 0, k: 1, tall: { k: 1 } }] }),
  ladder: ({ b, t, beat, at }) => {
    const kick = at.lands.find((e) => e.kind === 'kick'), s = since(kick, beat), foot = WALL + 1.45, lean = s < 0 ? 0.36 : 0.36 - 2.05 * Math.min(1, (s / 1.25) ** 2 + 0.12 * Math.min(1, s / 0.1)), stay = [0, 0, WALL - 0.55];
    return { play(c) {
      home(c, beat); c.sam.blow('front-kick', s, { beat, before: 1.2, after: 2, at: stay });
      const on = c.ladder(0, foot, lean), up = count(['step'], beat, 0.5) - count(['step'], at.from - 0.01, 0.5);
      for (let i = 0; i < 4; i++) { const h = 1.75 - i * 0.82 + 0.29 * up * 0.45, p = on(Math.max(0.05, h), 0.28); if (h > -0.3) c.creditor(s > 0.05 ? 'climb0' : `climb${(Math.floor(up + 1e-6) + i) % 2}`, p, [Math.PI, s < 0 ? 0.0 : (0.36 - lean) * 0.98]); }
      ranks(c, beat, { rings: 3, near: 6.4, only: (a) => a > -1.1 && a < -0.3 });
    }, views: [b < 4 ? { at: [6.2, -0.2, 7.0], look: [0, 0.15, 2.9], fov: 42, roll: 0.05, x: mix(0.12, 0.02, t * 2), k: 1.05, tall: { k: 0.72 } }
      : { at: [mix(1.5, 1.7, t), GROUND + 0.12, 7.0], look: [0, 0.85, 2.9], fov: 58, roll: -0.12, x: 0.04, k: 1.1, tall: { k: 0.8 } }] };
  },
  brawl: ({ b, beat, at }) => { const i = Math.max(0, at.cuts.filter((c) => b >= c - 1e-6).length), u = b - (at.cuts[i - 1] ?? 0); return { play(c) { home(c, beat, { wall: false }); fight(c, at.lands, beat); }, views: [[
    () => ({ at: [1.9, 1.2, 1.35], look: [0, 1.35, 0.7], fov: 52, roll: 0.1, x: -0.1, k: 1.05, tall: { k: 0.65 } }),
    () => ({ at: [1.75, 0.2, 1.6], look: [0, 1.25, 0.5], fov: 66, roll: 0.2, x: 0.08, k: 1.2, tall: { k: 0.75 } }),
    () => ({ at: [0.75, 0.08, 1.9], look: [0, 1.5, 0.45], fov: 78, roll: 0.16, x: 0.05, k: 1.25, tall: { k: 0.8 } }),
    () => ({ at: [0.2, 3.7, 0.9], look: [0, 1.0, 0.55], fov: 56, roll: 0.7, x: -0.2, k: 1.2, tall: { k: 0.7 } }),
    () => ({ at: [3.6, 0.95, mix(0.9, 0.7, u)], look: [0, 1.05, 0.8], fov: 40, x: mix(-0.3, -0.1, u), y: -0.12, k: 0.62, tall: { x: 0, k: 0.45 } }),
    () => ({ at: [1.7, 0.12, 1.5], look: [-0.15, 1.1, 0.55], fov: 66, roll: 0.18, x: 0.02, k: 1.15, tall: { k: 0.75 } }),
  ][i]()] }; },
  // One a beat, and each stays where it was.
  bills: ({ b, beat, at }) => { const now = Math.min(3, Math.floor(b + 1e-6)), hit = (to, i) => (c) => { const e = at.lands[i]; c.sam.blow('swing', since(e, to), { beat: to, before: 0.5, after: 0.6 }); pitch(c, e, to); };
    return { play: hit(beat, now), views: [
      { at: [3.3, 1.2, 0.9], look: [0.1, 1, 0.3], fov: 40 }, { at: [2.0, 0.15, 2.0], look: [0, 1.05, 0.2], fov: 56, roll: 0.14 }, { at: [0.3, 3.6, 1.2], look: [0, 0.9, 0.3], fov: 48, roll: -0.4 }, { at: [-1.6, 0.3, 2.4], look: [0, 1.1, 0.2], fov: 54, roll: -0.12 },
    ].slice(0, now + 1).map((v, i) => ({ ...v, x: mix(-0.58, 0.68, i / 3), y: i % 2 ? 0.14 : -0.12, k: 0.8, tall: { x: i % 2 ? 0.3 : -0.3, y: mix(0.68, -0.68, i / 3), k: 0.36 }, ...(i < now && { play: hit(at.from + i + 0.07, i), still: true }) })) }; },
  // The last thing a good many of them see.
  barrel: ({ t, beat }) => ({ play(c) { shoot(c, [{ beat: 0, yaw: 0 }], beat, { yaw: 0, pitch: 0 }); }, views: [{ at: [mix(0.18, -0.06, t), mix(1.2, 1.08, t), mix(2.75, 2.2, ease(t))], look: [-0.04, 1.1, 0.8], fov: mix(50, 62, t), roll: mix(-0.1, 0.3, t), x: 0, y: -0.06, k: mix(1.5, 2.1, t), tall: { k: 1 } }] }),
  // Coins, two strings of them wound round one another, coming up out of the hole he is at the bottom of: a lurch nearer at every beat.
  tunnel: ({ b, beat, at }) => { const on = (count(['step'], beat, 0.8) - count(['step'], at.from - 0.01) + b * 0.35) * 0.052, turn = b * 0.22 + on * 5, N = 64, deep = 17;
    return { hole: on, quiet: true, play(c) { shoot(c, [{ beat: at.from, yaw: 0 }], beat, { yaw: -b * 0.8, pitch: -0.1, spin: b * 2 });
      for (let i = 0; i < N; i++) { const u = (i / N + on) % 1, z = deep * u ** 1.35 - 1.5, a = u * 11 + (i % 2) * Math.PI + turn, r = 1.75 - 0.35 * u; c.coin([Math.sin(a) * r, 1 + Math.cos(a) * r, z], [0.7 * Math.sin(i + b * 1.6), 0.7 * Math.cos(i * 1.7 + b * 1.6), 0.35 * Math.sin(i * 3)], 2.1); } },
    views: [{ at: [0, 1, 14], look: [0, 1, 0], fov: 46, roll: 0.12 * Math.sin(b * 0.7), k: 1, still: true, tall: { k: 0.8 } }] }; },
  // What he pays them with.
  money: ({ t, beat }) => ({ note: true, quiet: true, play(c) { c.sam.watch(beat, { gust: 0.3, look: 0.02 }); }, views: [{ at: [0.42, 1.6, 1.7], look: [0, 1.56, 0], fov: 32, k: 0.66, x: 0, y: -0.02, oval: true, still: true, zoom: mix(0.92, 1.05, t) }] }),
  // Six of him, for a seal.
  seal: ({ t, beat, at, tall, aspect }) => { const turn = -0.52 * count(['shot'], beat, 0.5) * 0.5 - t * 0.5, far = tall ? 0.36 : 0.6; return { seal: turn, play(c) { shoot(c, [{ beat: at.from, yaw: 0 }], beat, { yaw: 0.25, pitch: -0.12 }); }, views: Array.from({ length: 6 }, (_, i) => { const a = turn + (i / 6) * TAU, on = { x: (far * Math.sin(a)) / aspect, y: far * Math.cos(a), k: tall ? 0.24 : 0.42 }; return { at: [3.3, 0.7, 2.0], look: [0, 1.0, 0.25], fov: 36, roll: a, ...on, still: i > 0, tall: on }; }) }; },
  frenzy: ({ b, beat, at }) => { const i = Math.min(7, Math.floor(b * 2 + 1e-6)), e = at.lands[i], u = b * 2 - i, gun = (c) => { home(c, beat); shoot(c, [e], beat); victim(c, e, beat); }, hand = (c) => { home(c, beat, { wall: false }); fight(c, [e], beat); }, yaw = bearing(e), by = (q) => add(spun(q, yaw), [0, met(e)[1], 0]); return { play: i % 2 ? hand : gun, views: [[
    () => ({ at: spun([0.4, 0.9, 2.6], yaw), look: [0, 1.15, 0.4], fov: 60, roll: 0.16, x: -0.12, k: 1.25, tall: { k: 0.8 } }),
    () => ({ at: [1.7, 0.9, 1.2], look: [-0.1, 1.35, 0.4], fov: 56, roll: -0.16, x: 0.12, k: 1.15, tall: { k: 0.7 } }),
    () => ({ at: by([1.2, 1.2, 5.2]), look: by([0, 1.8, 4.2]), fov: 56, roll: 0.24, x: -0.15, k: 1.1, tall: { k: 0.7 } }),
    () => ({ at: [3.2, 1.0, 0.8], look: [0, 1.2, 0.5], fov: 40, x: 0.45, y: -0.1, k: 0.55, tall: { x: 0.1, k: 0.45 } }),
    () => ({ at: by([0.02, 7.5, 2.0]), look: by([0, 0, 2.2]), fov: 48, roll: -0.7 + yaw, k: 1.05, tall: { k: 0.6 } }),
    () => ({ at: [0.9, 1.35, 1.75], look: [0, 1.5, 0.75], fov: 46, roll: 0.12, x: -0.2, k: 1.15, tall: { k: 0.7 } }),
    () => ({ at: spun([-1.3, 0.1, 2.1], yaw), look: [0, 1.1, 0.3], fov: 72, roll: -0.24, x: 0.1, k: 1.3, tall: { k: 0.8 } }),
    () => ({ at: [1.5, 0.05, 1.7], look: [0, 1.1, 0.4], fov: 78, roll: 0.26 + 0.04 * u, x: 0, k: 1.45, tall: { k: 0.85 } }),
  ][i]()] }; },
  // It all stops. They are very close, and one of them has a letter for him.
  hush: ({ b, t, beat }) => (b < 2 ? { quiet: true, play(c) { c.sam.watch(beat, { gust: 0.05 }); const list = []; for (let r = 0; r < 4; r++) { const R = 2.1 + r * 1.0, n = Math.round((TAU * R) / 0.98); for (let i = 0; i < n; i++) { const a = ((i + (r % 2) * 0.5) / n) * TAU; list.push([Math.sin(a) * R, 0, Math.cos(a) * R, a + Math.PI]); } } c.crowd('stand', list); }, views: [{ at: [0.4, 7.4, 6.6], look: [0, 0.6, 0], fov: 40, k: mix(0.72, 0.78, t * 2), tall: { k: 0.5 } }] }
    : { quiet: true, play(c) { c.sam.watch(beat, { gust: 0.05, look: 0.1 }); c.creditor('demand', [0.1, 0, 1.22], [Math.PI]); }, views: [{ at: [4, 1.35, 0.6], look: [0, 1.15, 0.6], fov: 34, x: 0.05, y: -0.18, k: 0.36, tall: { k: 0.3 } }] }),
  // He comes down in the middle of them. They go out all at once, and then hang there.
  blast: ({ b, beat, at }) => { const e = at.lands[0], s = since(e, beat), k = 0.42 * (1 - Math.exp(-s / 0.16)) + 0.2 * s; return { rays: true, play(c) {
    if (b >= 2) home(c, beat); c.sam.pound(s, beat * SECOND);
    for (let i = 0; i < 72; i++) { const a = ((i + hash(i) * 0.6) / 72) * TAU, v = 5.5 + 5 * hash(i + 3), r = 1.5 + (i % 3) * 0.9 + v * k, p = [Math.sin(a) * r, (3.4 + 3.6 * hash(i + 7)) * k - 3.2 * k * k, Math.cos(a) * r];
      c.creditor(k < 0.08 ? 'thrown0' : k < 0.5 ? 'thrown1' : 'thrown2', p, [a + Math.PI, -k * (3 + 5 * hash(i + 1)), (hash(i + 5) - 0.5) * 6 * k], { far: k > 0.3, headless: k <= 0.3 });
      if (i % 2) c.coin([p[0] * 1.14, p[1] + 1.6 + k, p[2] * 1.14], [a + k * 8, k * (9 + 9 * hash(i)), 0], 1.2); else c.letter([p[0] * 0.8, p[1] + 1.5 + 0.8 * k, p[2] * 0.8], [k * 6 + i, k * 5, k * 4], 1.6); }
  }, views: [b < 2 ? { at: [mix(0.9, 1.3, out(b / 2)), 0.22, mix(2.2, 3.5, out(b / 2))], look: [0, 0.8, 0], fov: 62, roll: mix(-0.2, -0.08, b / 2), y: -0.08, k: 1.2, still: true, tall: { k: 0.75 } }
    : { at: [0.01, mix(11, 16, (b - 2) / 6), 1.4], look: [0, 0, 0], fov: 62, roll: mix(0.2, 0.75, (b - 2) / 6), k: 1, tall: { k: 0.7 } }] }; },
  after: ({ t, beat }) => ({ quiet: true, play(c) { home(c, beat); c.sam.watch(beat, { yaw: 0.3, gust: 0.35, look: 0.16 }); }, views: [{ at: [5.5, 2.6, 9.5], look: [0, -0.1, 0], fov: 44, x: mix(0.5, 0.56, t), y: -0.4, k: mix(0.34, 0.36, t), tall: { x: 0.2, y: -0.5, k: 0.3 } },
    { still: true, play(c) { const q = Math.min(1, t * 2); c.letter([0, 0, 0], [Math.sin(q * 11) * 0.7 * (1 - q), 0.6 * (1 - q) * Math.sin(q * 13), 0.4 * (1 - q)], 1); }, gone: t > 0.5, at: [0, 0, 1], look: [0, 0, 0], fov: 40, x: mix(-0.6, -0.25, ease(Math.min(1, t * 2))), y: mix(1.1, 0.12, Math.min(1, t * 2)), k: 0.24, tall: { x: 0, k: 0.2 } }] }),
  // They have cut him off. There are his eyes, and then there is what he owes.
  dark: ({ b, beat }) => ({ quiet: true, play(c) { c.sam.watch(beat, { gust: 0, yaw: 0.25 * smooth(0.6, 1.1, b) - 0.5 * smooth(1.6, 2.1, b) }); if (b > 3 || (b > 1.3 && b < 1.42)) c.sam.away(); }, views: [{ at: [0, 1.66, 1.5], look: [0, 1.66, 0], fov: 34, x: 0, y: 0.04, k: 1.35, tall: { k: 0.7 } }] }),
};

/** Where the coin of the one shot at `e` is when it is hit. */
export const metAt = (c, e) => c.coinOf('run0', met(e), [bearing(e) + Math.PI]);
/** What is on the page at `beat`: the scene's own plan, its views put where a page of that shape has them. */
export function plan(at, beat, aspect) {
  const b = beat - at.from, tall = aspect < 1, p = DIRECT[at.name]({ b, t: b / (at.to - at.from), beat, at, tall, aspect });
  return { ...p, at, page: at.page, views: p.views.filter((v) => !v.gone).map((v) => (tall ? { ...v, x: (v.x ?? 0) * 0.5, k: (v.k ?? 1) * 0.7, ...v.tall } : v)) };
}
