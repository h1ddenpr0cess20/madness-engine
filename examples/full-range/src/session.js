/**
 * Deals a workout, and another after it, without end. Everything comes from the seed and what was asked for, so the same is always the same; no
 * two are alike. Time is in seconds at the usual pace, from the start of the first; the player goes through it faster or slower.
 *
 *     a segment   { kind, from, long, bpm, beats, cycle, move, other, reps, set, sets, block, index, count, seed, page, session }
 *     kind        'intro', 'ready' (a rest, in which he shows what is next), 'work', 'hold' (a stretch), 'done'
 */
import { MOVES } from './moves.js';
import { LEVELS, PROGRAMS } from './programs.js';
import { ease, hash, smooth } from './util.js';

const PAGES = ['sky', 'leaf', 'silver', 'deep', 'lilac', 'sun'], power = (v) => 2 ** Math.max(1, Math.round(Math.log2(v)));
/** How many beats once through a move takes, and how fast the beats go. */
export function paceOf(move) {
  if (move.stretch) return { bpm: 72, cycle: 12 };
  const quick = move.kind === 'cardio' || move.needs.includes('jump') || (move.half && move.beats <= 4 && move.kind !== 'mobility') || move.beats <= 2;
  return { bpm: move.bpm ?? (move.kind === 'cardio' ? 126 : move.kit === 'barbell' ? 104 : move.kind === 'mobility' || move.kind === 'rest' ? 100 : 116), cycle: move.cycle ?? power(move.beats * (quick ? 1 : 2)) };
}
export const DEFAULTS = Object.freeze({ program: 'reset', minutes: 10, level: 'standard', kit: ['mat', 'chair', 'dumbbells', 'barbell', 'kettlebell', 'pushupbars', 'wheel', 'gripper'], avoid: [], routine: [] });

const HAS = ['chair', 'dumbbells', 'barbell', 'kettlebell', 'pushupbars', 'wheel', 'gripper'];
/** Whether a move is to be had: the kit is there, it is not to be avoided, and it is not too hard. */
export function allowed(move, { kit, avoid, level }) {
  if (move.level > LEVELS[level].most) return false;
  if (move.needs.some((n) => HAS.includes(n) && !kit.includes(n))) return false;
  const down = move.down > 0 && move.place !== 'crouch';
  if (down && (!kit.includes('mat') || avoid.includes('floor'))) return false;
  return !move.needs.some((n) => avoid.includes(n));
}
export const lacking = (program, { kit }) => PROGRAMS[program]?.takes.filter((k) => !kit.includes(k)) ?? [];

const top = (m) => Object.entries(m.works).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'rest';
const alike = (a, b) => { let s = 0; for (const [k, v] of Object.entries(a.works)) s += v * (b.works[k] ?? 0); return s; };

/** Session number `n`: { segs, long, name, reps, loads }, its segments' `from` counted from its own start. `budget` seconds of it, if not all. */
export function deal(options, seed, n, { budget = null, intro = true } = {}) {
  const o = { ...DEFAULTS, ...options }, level = LEVELS[o.level], custom = o.program === 'mine', only = o.program === 'one', prog = custom || only ? { ...PROGRAMS.body, name: custom ? 'My routine' : MOVES[o.one]?.name ?? 'One move', work: 40, rest: only ? 12 : 16, sets: 1, shares: [0, 0], warm: [], cool: [], main: custom ? o.routine : [o.one], fixed: true } : PROGRAMS[o.program];
  const s = hash(seed, n, 7) * 1e6, dice = (...of) => hash(s, ...of), pool = (ids) => [...new Set(ids)].filter((id) => MOVES[id]).map((id) => MOVES[id]).filter((m) => (custom || only ? true : allowed(m, o)));
  const total = budget ?? o.minutes * 60, segs = [], loads = {}, used = [], first = Math.floor(dice(1) * PAGES.length); let long = 0, reps = 0, block = 0, page = PAGES[first];
  const add = (kind, bpm, beats, more) => { const seg = { kind, from: long, bpm, beats, long: (beats * 60) / bpm, block, page, session: n, seed: Math.floor(dice(segs.length, 3) * 1e6), ...more }; segs.push(seg); long += seg.long; return seg; };
  /** A rest that shows him what is next, then the move; both sides, if it has two. */
  function put(move, { work, rest, set = 1, sets = 1 }) {
    const { bpm, cycle } = paceOf(move), title = NAMES[block], say = { title, set, sets };
    add('ready', bpm, Math.max(8, Math.round((rest * bpm) / 240) * 4), { move, cycle, ...say });
    const twice = Boolean(move.other), each = twice ? Math.max(work * 0.62, 16) : work, count = Math.max(2, Math.round((each * bpm) / 60 / cycle)), kind = move.stretch ? 'hold' : 'work';
    for (const other of twice ? [false, true] : [false]) {
      if (other) add('ready', bpm, 8, { move, cycle, other, change: true, ...say });
      add(kind, bpm, count * cycle, { move, cycle, other, twice, reps: count * (move.half ? 2 : 1), timed: Boolean(move.still || move.stretch || move.kind === 'cardio'), ...say });
      if (!move.stretch && !move.still && move.kind !== 'cardio') reps += count * (move.half ? 2 : 1);
    }
    for (const [m, v] of Object.entries(move.works)) loads[m] = (loads[m] ?? 0) + v * work; used.push(move.id);
  }
  const NAMES = ['Warm up', prog.name, 'Stretch'];
  /** The best of `from` to come next. */
  function next(from) {
    const near = prog.near ?? 0.12;
    const before = used.map((id) => MOVES[id]), last = before.at(-1), late = Math.min(from.length - 1, Math.max(3, Math.floor(from.length * 0.7)));
    let best = null, least = Infinity;
    for (const m of from) {
      const ago = [...used].reverse().indexOf(m.id), cost = (ago >= 0 && ago < late ? 20 - ago : 0) + (last ? 1.6 * alike(m, last) + (top(m) === top(last) ? 2.5 : 0) + near * Math.abs(m.down - last.down) : 0) + (before.at(-2) ? 0.5 * alike(m, before.at(-2)) : 0)
        + (prog.spread ? 0.3 * Math.min(4, (loads[top(m)] ?? 0) / 30) : 0) + (m.kit && !prog.takes.length ? -0.5 : 0) + (m.easier && o.level === 'hard' && m.level === 1 ? 0.9 : 0) + 2.6 * dice(used.length, m.id.length, m.id.charCodeAt(0), m.id.charCodeAt(1), m.id.charCodeAt(m.id.length - 2));
      if (cost < least) { least = cost; best = m; }
    }
    return best;
  }
  if (intro) add('intro', 100, 16, { title: prog.name });
  const end = total, [warm, cool] = prog.shares, W = prog.work * level.work, R = prog.rest * level.rest;
  // Warm up: from what is easy, short.
  const warms = pool(prog.warm).filter((m) => m.level === 1), untilWarm = budget && !intro ? 0 : warm * total; page = PAGES[(first + 1) % PAGES.length];
  while (warms.length && long < untilWarm) put(next(warms), { work: 24, rest: 8 });
  block = 1; page = PAGES[(first + 2) % PAGES.length];
  let mains = pool(prog.main); if (!mains.length && prog.main.length) mains = pool([...PROGRAMS.standup.main, ...PROGRAMS.body.main]);
  const untilMain = end - cool * total;
  if (prog.fixed) { let round = 0; do { for (const m of mains) { if (!custom && long >= untilMain) break; put(m, { work: W, rest: R }); } round++; page = PAGES[(first + 2 + round) % PAGES.length]; } while (mains.length && long < untilMain - 30 && round < 40); }
  else for (let i = 0; mains.length && long < untilMain - 12; i++) {
    const m = next(mains), sets = m.stretch || m.still ? 1 : prog.sets; if (i && i % 4 === 0) page = PAGES[(first + 2 + i / 4) % PAGES.length];
    for (let k = 1; k <= sets && (k === 1 || long < untilMain); k++) put(m, { work: m.kind === 'hands' ? Math.min(W, 26) : W, rest: sets > 1 && k === 1 ? Math.min(R, 26) : m.stretch ? Math.min(R, 10) : R, set: k, sets });
  }
  // Cool down: what was worked most, from standing to lying down.
  block = 2; page = PAGES[(first + 5) % PAGES.length];
  const cools = pool(prog.cool).filter((m) => m.stretch), stay = Math.max(26, cool === 1 ? W : 28), room = end - long, chosen = []; let sum = 0; const owed = { ...loads };
  const costs = (m) => (m.other ? 2 * Math.max(stay * 0.62, 16) + 7 : stay) + 9;
  while (cools.length > chosen.length && (cool || !mains.length) && sum < room - 14) {
    const left = cools.filter((m) => !chosen.includes(m)), score = (m) => Object.entries(m.works).reduce((q, [k, v]) => q + v * (owed[k] ?? 0), 0) / 40 + 2.2 * dice(chosen.length, 50, m.id.length, m.id.charCodeAt(0), m.id.charCodeAt(2)), m = left.reduce((a, b) => (score(b) > score(a) ? b : a));
    chosen.push(m); sum += costs(m); for (const k of Object.keys(m.works)) owed[k] = (owed[k] ?? 0) * 0.3;
  }
  // (With nothing but stretches, and time left over: they are held longer, up to a minute and a half, and then gone through again.)
  const held = cool === 1 && sum ? Math.min(90, Math.max(stay, stay * ((room - chosen.length * 12) / (sum - chosen.length * 12)))) : stay, rounds = cool === 1 && sum ? Math.max(1, Math.round(room / chosen.reduce((q, m) => q + (m.other ? 2 * held * 0.62 + 7 : held) + 9, 0))) : 1;
  chosen.sort((a, b) => a.down - b.down || dice(a.id.length, a.id.charCodeAt(0)) - dice(b.id.length, b.id.charCodeAt(0)));
  for (let r = 1; r <= rounds; r++) for (const m of chosen) put(m, { work: held, rest: 8, set: r, sets: rounds });
  add('done', 72, 36, { title: 'Done', reps, minutes: Math.max(1, Math.round((long + (total - end)) / 60)), loads });
  const moves = segs.filter((g) => g.kind === 'work' || g.kind === 'hold'); let i = 0; for (const g of segs) { g.index = i; g.count = moves.length; if (g.kind === 'work' || g.kind === 'hold') i++; }
  return { n, segs, long, name: prog.name, reps, loads, ids: used };
}

/** Which beat of a segment it is, always one that it has: where one ends and the next begins, the sums may be a hair out either way. */
export const beatOf = (seg, t) => Math.min(seg.beats - 1e-4, Math.max(0, ((t - seg.at) * seg.bpm) / 60));

/** All of it, dealt as it is needed: `at(t)` is the segment then, `next(seg)` the one after it. */
export function createSessions(options, seed) {
  let want = { ...DEFAULTS, ...options }, list = [], from = 0, n = 0;
  const lay = (s, start) => { s.from = start; for (const g of s.segs) g.at = start + g.from; return s; };
  const more = () => { const s = lay(deal(want, seed, n++), list.length ? list.at(-1).from + list.at(-1).long : from); list.push(s); if (list.length > 4) { list.shift(); from = list[0].from; } };
  function session(t) {
    if (list.length && t < list[0].from) { list = []; from = 0; n = 0; }
    while (!list.length || t >= list.at(-1).from + list.at(-1).long) more();
    return list.find((s) => t < s.from + s.long);
  }
  const at = (t) => { const s = session(Math.max(0, t)), segs = s.segs; let a = 0, b = segs.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (segs[m].at <= t + 1e-9) a = m; else b = m - 1; } return segs[a]; };
  return {
    seed, get options() { return want; }, session, at,
    next(seg) { return at(seg.at + seg.long + 1e-6); },
    before(seg) { return seg.at < 1e-6 ? seg : at(seg.at - 1e-4); },
    /** From the end of what he is on at `t`, goes on by what is asked for now. */
    change(options_, t) {
      const seg = at(t), s = session(t); want = { ...want, ...options_ };
      const keep = s.segs.slice(0, s.segs.indexOf(seg) + 1), done = seg.from + seg.long, rest = deal(want, seed + 977 * (s.changes = (s.changes ?? 0) + 1), s.n, { budget: Math.max(60, want.minutes * 60 - done), intro: false });
      for (const g of rest.segs) g.from += done;
      s.segs = [...keep, ...rest.segs]; s.long = done + rest.long; list = list.slice(0, list.indexOf(s) + 1); n = s.n + 1; lay(s, s.from);
      const moves = s.segs.filter((g) => g.kind === 'work' || g.kind === 'hold'); let i = 0; for (const g of s.segs) { g.index = i; g.count = moves.length; if (g.kind === 'work' || g.kind === 'hold') i++; }
    },
  };
}

/** How a stretch goes at `beat` of it: into it, then a little further with every breath out. { t, breath (0 out, 1 in), inward } */
export function breathing(beat, cycle = 12) {
  const at = ((beat % cycle) + cycle) % cycle, inward = at < 5, breath = inward ? ease(at / 5) : 1 - ease((at - 5) / (cycle - 5));
  return { breath, inward, t: smooth(0, 7, beat) * (0.9 + 0.07 * smooth(0, 30, beat) + 0.03 * (1 - breath)) };
}
