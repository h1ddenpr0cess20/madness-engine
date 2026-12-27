/**
 * The one list: scenes in order, and everything that lands in them. What is seen to land, heard to land, or cut on is in here, at a beat; the drawing (scenes.js),
 * the marks (marks.js), the debt and the sound (sound.js) all read it and nothing else.
 *
 * It has no end. They come in waves, and when one has been thrown back another is made up: other blows, other views, another key, and more of them. All of it
 * comes from a seed, but for what he is told to do as it goes (`strike`, `slam`).
 */
import { barOf, landing, wayOf } from './defenses.js';

export const BPM = 120, SECOND = 60 / BPM, BEATS = 4;
/** 0 to 1, always the same for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const each = (kind, beats, force = 1) => beats.map((beat) => ({ beat, kind, force })), upTo = (n) => Array.from({ length: n }, (_, i) => i);
/** What is struck: these are his, and a scene of fighting is made of them. */
export const HITS = ['shot', 'blow', 'bat'];
/**
 * The scenes with something of their own in them: [bars, page, what lands]. The kinds, beside his: `kick` (the ladder), `step` (all of them, one pace nearer), `thud`, `blast`, `stamp` (on the
 * page itself), `off` (some of his lights, for not paying) and `ring` (the till).
 */
const SET = {
  alone: [2, 'vault', []], eyes: [1, 'vault', each('step', [2, 3], 0.4)], caller: [1, 'note', each('step', upTo(4), 0.7)], siege: [2, 'note', each('step', upTo(8))],
  ladder: [2, 'note', [...each('step', upTo(4), 0.5), { beat: 4, kind: 'kick', force: 1 }, { beat: 6.5, kind: 'thud', force: 0.8 }]], money: [2, 'note', each('stamp', [4])],
  hush: [1, 'vault', []], blast: [2, 'alarm', each('blast', [0])], after: [2, 'note', [...each('stamp', [4]), ...each('off', [6, 7])]], dark: [2, 'dark', [...each('off', [3]), ...each('ring', [5])]],
};
/** The scenes a fight can be seen in: [bars, which ways of fighting]. Some hold still for it, some are cut on every blow, and some are not quite right. */
const FIGHTS = { mix: [1], guns: [2, ['gun']], barrel: [1, ['gun']], over: [1], yard: [2], grit: [1], prints: [1], three: [2], ring: [2], tunnel: [2] };
const CUT = new Set(['mix', 'prints']), ODD = new Set(['three', 'ring', 'tunnel', 'barrel']);
export const isFight = (name) => Object.hasOwn(FIGHTS, name);
export const WORDS = ['PAST DUE', 'FINAL NOTICE', 'OVERDUE', 'SECOND NOTICE', 'UNPAID', 'IN DEFAULT', 'LAST WARNING', 'DECLINED', 'SEE YOU IN COURT'];

/** What each thing that lands costs him, and what he owed to begin with. */
const START = 41_283_650_917, COST = { shot: 0.9e9, blow: 1.7e9, kick: 4e9, bat: 1.4e9, step: 0.3e9, thud: 0, stamp: 21e9, blast: 34e9, off: 0, ring: 13e9 };

/** Half a minute for somebody holding a phone: [name, what he does in it (as on the grid)]. */
const REEL = [['barrel', 'g.g.g.g.'], ['siege'], ['guns', 'g.g.g.gg|g.g.gg.g'], ['mix', 'j.c.h.u.'], ['mix', 'gcghgugr'], ['ladder'], ['ring', 'g.g.g.g.|g.g.g.g.'], ['tunnel', 'g.g.g.g.|g.g.g.g.'], ['mix', 'gugcghgr'], ['hush'], ['blast'], ['after']];

/**
 * `defense` is { ways (how he fights), orders (his own, or null for ones made up) }. `sceneAt(beat)`; `near(beat, beats)`: what lands thereabouts; `change(defense, beat, { same })`: from that bar
 * on, a wave of it already well under way, to the `same` music or not; `strike(act, beat)` and `slam(beat)`: he does that then, whatever else was to happen. `cut` 'reel' begins with one made by hand.
 */
export function createScore({ seed = 1, defense = { ways: ['mixed'], orders: null }, cut = null } = {}) {
  const scenes = []; let waves = 0, draws = 0, mid = null, words = [];
  const roll = () => hash(seed * 31.7 + draws++ * 1.317), pick = (list) => list[Math.floor(roll() * list.length) % list.length], shuffle = (list) => list.map((v) => [roll(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const end = () => (scenes.length ? scenes.at(-1).to : 0);
  /** What had landed, and what he owed, when each scene from `i` on began. */
  function reckon(i) {
    for (; i < scenes.length; i++) {
      const was = scenes[i - 1], s = scenes[i]; if (!was) { s.tally ??= {}; s.owed ??= 0; continue; }
      s.tally = { ...was.tally }; s.owed = was.owed; for (const e of was.lands) { s.tally[e.kind] = (s.tally[e.kind] ?? 0) + 1; s.owed += COST[e.kind] * e.force; }
    }
  }
  const make = (name, from, to, page, lands, more) => { const s = { name, from, to, page, seed: Math.floor(roll() * 9999), side: roll() < 0.5 ? 1 : -1, ...more }; s.lands = lands.map((e, i) => ({ ...e, i, scene: s })); return s; };
  function add(name, bars, page, lands, more) { const from = end(); scenes.push(make(name, from, from + bars * BEATS, page, lands.map((e) => ({ ...e, beat: from + e.beat })), more)); reckon(scenes.length - 1); }
  const set = (name, more) => { const [bars, page, lands] = SET[name]; add(name, bars, page, lands, { phase: 0, ...more }); return bars; };
  const waveOf = () => { if (!words.length) words = shuffle(WORDS); return { n: waves, from: end(), key: pick([0, 0, -2, 2, 3, -4]), song: Math.floor(roll() * 4), seed: roll() * 900, word: words.pop(), ...mid?.music }; };
  function byHand() { const wave = { ...waveOf(), key: 0, song: 0, seed: 3, word: 'PAST DUE' }; for (const [name, orders] of REEL) { if (!orders) { set(name, { wave }); continue; } const bars = orders.split('|'); add(name, bars.length, name === 'tunnel' || (name === 'mix' && orders[1] !== '.') ? 'alarm' : name === 'mix' ? 'note' : 'vault', bars.flatMap((bar, n) => written(bar).map((e) => ({ ...e, beat: e.beat + n * BEATS }))), { wave, phase: 2, way: 'mixed' }); } }
  function made() {
    const wave = waveOf(), { orders, ways } = defense, more = (phase, way) => ({ wave, phase, way }), odd = shuffle(['ladder', 'money']).slice(0, orders ? 0 : 1 + Math.floor(roll() * 2));
    let bar = 0, page = mid?.page ?? 'note', order = [], was = null, quiet = 0;
    // They turn up. (The first time he has the place to himself for a moment.)
    if (!mid) for (const name of waves ? shuffle(['eyes', 'caller', 'siege']).slice(0, 2) : ['alone', 'eyes', 'caller', 'siege']) bar += set(name, { wave });
    const next = () => { if (!order.length) { order = shuffle(ways); if (order.length > 1 && order[0] === was) order.push(order.shift()); } return (was = order.shift()); };
    const until = bar + 20 + 2 * Math.floor(roll() * 3), from = bar;
    while (bar < until) {
      const through = (bar - from) / (until - from), last = scenes.at(-1);
      if (odd.length && through > 0.3 && roll() < 0.3) { bar += set(odd.pop(), more(1)); page = 'note'; quiet = 0; continue; }
      const way = next(), names = Object.entries(FIGHTS).filter(([name, [bars, only]]) => bars <= until - bar && name !== last?.name && (!only || only.includes(orders ? wayOf(orders) : way)) && (name === 'mix' || !scenes.slice(-5).some((s) => s.name === name))).map(([name]) => name);
      // Something cut on every blow, then something that is held, and every third time something odd.
      const kind = names.filter((name) => (quiet % 3 === 0 ? CUT.has(name) : quiet % 3 === 1 ? !CUT.has(name) && !ODD.has(name) : ODD.has(name))), name = pick(kind.length ? kind : names.length ? names : ['mix']), [bars] = FIGHTS[name];
      // His own orders go on round from bar to bar, whatever is shown; those he makes up are new every bar.
      const lands = upTo(bars).flatMap((b) => { const k = orders ? ((bar + b) % orders.bars) * BEATS : 0; return (orders ? orders.filter((e) => e.beat >= k && e.beat < k + BEATS) : barOf(way, roll)).map((e) => landing(e.act, e.beat - k + b * BEATS)); });
      page = name === 'tunnel' ? 'alarm' : name === 'ring' || name === 'barrel' ? 'vault' : pick(['note', 'vault', ...(through > 0.6 ? ['alarm', 'alarm'] : [])].filter((p) => p !== page));
      add(name, bars, page, lands, more(through > 0.6 ? 3 : 2, orders ? wayOf(orders) : way)); bar += bars; quiet++;
    }
    set('hush', more(0)); set('blast', more(4)); set('after', more(4)); if (waves % 2 === 0 || roll() < 0.4) set('dark', more(4));
    mid = null;
  }
  const reach = (beat) => { while (end() <= beat) { if (cut === 'reel' && !waves) byHand(); else made(); waves++; } };
  const at = (beat) => { reach(beat + 8); let i = scenes.length - 1; while (i > 0 && scenes[i].from > beat + 1e-6) i--; return i; };
  const near = (beat, by = 8) => { const out = []; for (let i = at(beat + by); i >= 0 && scenes[i].to > beat - by; i--) out.push(...scenes[i].lands.filter((e) => Math.abs(e.beat - beat) <= by)); return out.sort((a, b) => a.beat - b.beat); };
  const eased = (beat, e, long) => (e.beat > beat + 1e-6 ? 0 : 1 - (1 - Math.min(1, (beat - e.beat) / long)) ** 3);
  return {
    seed, near, sceneAt: (beat) => scenes[at(beat)],
    get scenes() { reach(0); return scenes; },
    change(to, beat, { same = false } = {}) {
      const i = at(beat), s = scenes[i], { key, song, seed: own } = s.wave; defense = to; mid = { page: s.page === 'dark' ? 'note' : s.page, music: same ? { key, song, seed: own } : null };
      scenes.length = beat <= s.from ? i : i + 1; if (beat > s.from) { s.to = beat; s.lands = s.lands.filter((e) => e.beat < beat - 1e-6); }
      waves++; made();
    },
    /** `yaw`: which way he shoots. What he had thought of for the next two beats gives way to it. Gives back the beat it lands on. */
    strike(act, beat, { yaw } = {}) {
      let i = at(beat), s = scenes[i]; if (s.name === 'blast' && beat < s.from + 2) { beat = s.from + 2; i = at(beat); s = scenes[i]; }
      const hit = { ...landing(act, beat), asked: true, ...(yaw !== undefined && { yaw }) }, rest = s.lands.filter((e) => HITS.includes(e.kind) && Math.abs(e.beat - beat) > 0.01 && (e.asked || e.beat < beat || e.beat > beat + 2)), put = (scene, list) => { scene.lands = list.sort((a, b) => a.beat - b.beat).map((e, n) => ({ ...e, i: n, scene })); };
      if (s.name === 'mix') put(s, [...rest, hit]);
      else {
        // It is cut to, there and then, and the rest of that scene is his.
        const mix = make('mix', beat, s.to, s.page === 'note' ? 'vault' : 'note', [], { wave: s.wave, phase: Math.max(2, Math.min(3, s.phase)), way: 'mixed' }); put(mix, [hit, ...rest.filter((e) => e.beat > beat)]);
        if (beat <= s.from + 1e-6) { Object.assign(mix, { tally: s.tally, owed: s.owed }); scenes.splice(i, 1, mix); } else { s.to = beat; s.lands = s.lands.filter((e) => e.beat < beat - 1e-6); scenes.splice(i + 1, 0, mix); }
      }
      reckon(i); return beat;
    },
    /** He comes down in the middle of them, on `beat`, and that is the end of that wave. */
    slam(beat) {
      const i = at(beat), s = scenes[i], { wave } = s; if (s.name === 'blast' && beat < s.from + 4) return null;
      scenes.length = beat <= s.from ? i : i + 1; if (beat > s.from) { s.to = beat; s.lands = s.lands.filter((e) => e.beat < beat - 1e-6); }
      // (What comes after it is on the bar again.)
      scenes.push(make('blast', beat, (Math.ceil(beat / BEATS - 1e-6) + 1) * BEATS, 'alarm', [{ beat, kind: 'blast', force: 1, asked: true }], { wave, phase: 4 })); reckon(scenes.length - 1); set('after', { wave, phase: 4 }); return beat;
    },
    /** Forgets what was over long before `beat`. */
    prune(beat) { while (scenes.length > 40 && scenes[0].to < beat - 64) scenes.shift(); },
    /** How hard `kinds` are still felt at `beat`, dying away in `tau` seconds. */
    feel(kinds, beat, tau) { let most = 0; for (const e of near(beat, 6)) if (e.beat <= beat + 1e-6 && kinds.includes(e.kind)) most = Math.max(most, e.force * Math.exp(((e.beat - beat) * SECOND) / tau)); return most; },
    /** How many of `kinds` have landed by `beat`, the last of them eased in over `long` beats: quarter turns and the like. */
    count(kinds, beat, long = 0.3) { const i = at(beat), from = scenes[Math.max(0, i - 1)]; let n = kinds.reduce((sum, kind) => sum + (from.tally[kind] ?? 0), 0); for (const s of new Set([from, scenes[i]])) for (const e of s.lands) if (kinds.includes(e.kind)) n += eased(beat, e, long); return n; },
    /** What he owes, in whole dollars. It only ever goes up. */
    owed(beat) { const i = at(beat), from = scenes[Math.max(0, i - 1)]; let sum = from.owed; for (const s of new Set([from, scenes[i]])) for (const e of s.lands) sum += COST[e.kind] * e.force * eased(beat, e, 1.4); return Math.floor(START + sum + Math.max(0, beat) * 137_911.7); },
  };
}
/** A bar of the grid's own writing. */
const written = (bar) => [...bar].flatMap((c, i) => (c === '.' ? [] : [landing({ g: 'shot', j: 'jab', c: 'cross', h: 'hook', u: 'uppercut', r: 'roundhouse', s: 'side-kick', b: 'swing' }[c], i / 2)]));
/** How long the reel is, in beats. */
export const REEL_LENGTH = REEL.reduce((n, [name, orders]) => n + BEATS * (orders ? orders.split('|').length : SET[name][0]), 0);
/** Where a scene is cut inside itself, in beats from its start. */
export const cutsOf = (s) => ({ mix: s.lands.slice(s.lands[0]?.beat > s.from ? 0 : 1).map((e) => e.beat - s.from), prints: s.lands.slice(1).map((e) => e.beat - s.from), guns: [4], ladder: [4], hush: [2], blast: [2], caller: [1, 2, 3] })[s.name]?.filter((b) => b > 0 && b < s.to - s.from) ?? [];

/** The score that is being drawn. (Nothing is, when he waits for somebody to press Play.) */
let read = null;
export const reading = (score) => { read = score; };
export const feel = (kinds, beat, tau) => read?.feel(kinds, beat, tau) ?? 0, count = (kinds, beat, long) => read?.count(kinds, beat, long) ?? 0, owed = (beat) => read?.owed(beat) ?? START;
