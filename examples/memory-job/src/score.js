/**
 * The one list that everything reads: the scenes, the shots in them, and whatever lands. All of it in beats. It has no end: a round goes from the first
 * look to the last blow, and when it is over another is made up, with other blows, other angles, other tricks, and it may be the other one who wins.
 * All of it comes from a seed, so the same seed is the same fight.
 */
import { MOVES } from './fights.js';

export const BEATS = 4, FIRST_BPM = 150;
/** A beat, in seconds. (Everybody who imports it sees it change.) */
export let BEAT = 60 / FIRST_BPM;
export const setTempo = (bpm) => { BEAT = 60 / bpm; };
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/**
 * The tricks: scenes built by hand, each on beats of its own from `from`, and as long as `to` says. They can be played with the two of them changed
 * over. `lands` is what happens in them, `cuts` where the picture is cut.
 */
export const TRICKS = {
  slot: { from: 0, to: 8, cuts: [5], lands: [{ beat: 7, kind: 'grab', force: 0.7 }] },
  sneak: { from: 8, to: 16, cuts: [], lands: [] },
  eyes: { from: 16, to: 20, cuts: [], lands: [{ beat: 16, kind: 'glare', force: 0.4 }, { beat: 18, kind: 'glare', force: 0.4 }] },
  drop: { from: 20, to: 28, cuts: [24], lands: [{ beat: 24, kind: 'land', force: 1 }] },
  ride: { from: 36, to: 44, cuts: [38], lands: [{ beat: 38, kind: 'throw', force: 0.5 }] },
  catch: { from: 44, to: 48, cuts: [], lands: [{ beat: 44, kind: 'catch', force: 0.8 }, { beat: 47, kind: 'snap', force: 0.7 }] },
  stolen: { from: 64, to: 72, cuts: [65.5], lands: [{ beat: 64, kind: 'steal', force: 0.9 }] },
  army: { from: 72, to: 84, cuts: [], lands: [80, 81, 82, 83].map((beat, i) => ({ beat, kind: 'break', force: 0.75 + i * 0.08 })) },
  sword: { from: 84, to: 92, cuts: [87], lands: [{ beat: 88, kind: 'block', force: 1 }, { beat: 91, kind: 'shatter', force: 1 }] },
  wind: { from: 108, to: 116, cuts: [110, 112, 114], lands: [] },
  hit: { from: 116, to: 124, cuts: [118], lands: [{ beat: 116, kind: 'finish', by: 'A', move: 'superman', on: 'jaw', how: 'gone', force: 1.4, mark: 'split' }] },
  rain: { from: 124, to: 132, cuts: [130], lands: [{ beat: 131, kind: 'pluck', force: 0.5 }] },
  home: { from: 132, to: 140, cuts: [], lands: [{ beat: 136, kind: 'click', force: 0.7 }] },
  coda: { from: 140, to: 148, cuts: [], lands: [{ beat: 142, kind: 'eyes', force: 0.6 }] },
};
export const FINISH = TRICKS.hit.lands[0], CUTS = Object.fromEntries(Object.entries(TRICKS).map(([k, v]) => [k, v.cuts]));

/** Scenes that are made up: how long, in bars, and which are for when it has got going. */
export const KINDS = { bout: [2, 1], cutup: [1, 2], wide: [2], giant: [2], dark: [1, 2], panels: [1], strobe: [1], fall: [2], pinwheel: [1] };
const LATE = ['fall', 'pinwheel', 'panels', 'strobe', 'dark'];
/** The cameras of the shots (scenes.js), and the marks. */
const CLOSE = ['low', 'worm', 'top', 'slant', 'over', 'behind', 'tight', 'profile', 'ankle', 'dutch', 'giant', 'under'], SIDE = ['low', 'dutch', 'flat', 'front', 'ankle', 'tight', 'profile'], WHOLE = ['flat', 'long', 'high', 'dutch', 'low', 'front', 'ankle'];
const MARKS = ['star', 'wedges', 'slabs', 'ring', 'claws', 'split'], PAGE = { A: 'clay', S: 'mint' };
/** Bars, in half beats: where something is thrown. */
const RHYTHMS = [['x..x..x.', 'x.x...x.', '..x.x..x', 'x...x.x.', '.x.x..x.'], ['x.xx..x.', 'xx.x.x..', 'x.x.xx.x', '.xx.x.xx', 'x.x.x.x.', 'xx..xx.x'], ['xxx.x.xx', 'x.xxx.xx', 'xx.xx.xx', '.xxxx.x.', 'xxxx.x.x']];
const BIG = new Set(['fly', 'rise', 'drop', 'trip', 'spin', 'fold', 'gone']);

/** `fight` is { moves, luck, like, combo } (fights.js). */
export function createScore({ seed = 1, fight = { moves: Object.keys(MOVES), luck: 0.55, like: [], combo: null } } = {}) {
  const scenes = []; let rounds = 0, draws = 0, bar = 0, page = 'black', thrower = 'A', mid = false, last = null, serial = 0; const bags = new Map(), used = {};
  const roll = () => hash(seed * 31.7 + draws++ * 1.317), pick = (list) => list[Math.floor(roll() * list.length) % list.length];
  /** One out of a bag that is only filled again when it is empty, and never the same twice running. */
  function deal(name, list, not = () => false) {
    let b = bags.get(name); if (!b || b.of !== list.join()) bags.set(name, (b = { of: list.join(), left: [], was: null }));
    for (let turn = 0; turn < 2; turn++) { const ok = b.left.map((v, i) => [v, i]).filter(([v]) => !not(v) && v !== b.was); if (ok.length) { const [v, i] = pick(ok); b.left.splice(i, 1); b.was = v; return v; } b.left = [...b.left, ...list]; }
    return (b.was = pick(list));
  }
  const end = () => (scenes.length ? scenes.at(-1).to : 0), side = () => (roll() < 0.5 ? 1 : -1);
  let round = null;
  function add(name, long, lands, more) { const s = { name, id: serial++, from: end(), to: end() + long, round, seed: 1 + Math.floor(roll() * 9999), side: side(), lands: [], shots: [], ...more }; s.lands = lands.map((e) => ({ ...e, beat: e.beat + s.from, scene: s })); scenes.push(s); last = name; bar += long / BEATS; return s; }
  /** A trick, `swap` with the two of them changed over. */
  function trick(name, phase, swap = false) { const t = TRICKS[name], s = add(name, t.to - t.from, t.lands.map((e) => ({ ...e, beat: e.beat - t.from, ...(e.by && { by: swap ? 'S' : 'A' }) })), { trick: true, base: t.from, phase, swap }); used[name] = (used[name] ?? 0) + 1; return s; }

  /** What is thrown in `bars`, a fight written out or one made up: [{ beat, by, move, ... }]. */
  function thrown(bars, dense, { most = 99, quick = false } = {}) {
    const own = fight.combo, out = []; let run = 0;
    const at = own ? Array.from({ length: bars }, (_, b) => { const f = ((bar + b) % own.bars) * 4; return own.hits.filter((e) => e.beat >= f && e.beat < f + 4).map((e) => ({ ...e, beat: e.beat - f + b * 4 })); }).flat()
      : Array.from({ length: bars }, (_, b) => [...deal(`rhythm${dense}`, RHYTHMS[dense])].flatMap((c, i) => (c === 'x' ? [{ beat: b * 4 + i / 2 }] : []))).flat();
    for (const [i, e] of at.entries()) {
      if (out.length >= most) break;
      const gap = e.beat - (out.at(-1)?.beat ?? -1), was = out.at(-1), next = (at[i + 1]?.beat ?? 99) - e.beat;
      if (!own) {
        // Somebody knocked flying is given the time to land.
        if (was && BIG.has(was.how) && gap < 1) continue;
        if (was?.air ? roll() < 0.85 : run <= 0) { if (was?.air) thrower = was.by === 'A' ? 'S' : 'A'; else thrower = roll() < fight.luck ? 'A' : 'S'; run = 1 + Math.floor(roll() * 3); }
      }
      const by = e.by ?? thrower, fast = gap < 0.9 || quick, move = e.move ?? deal(`move${by}`, fight.moves, (m) => fast && !MOVES[m].quick), m = MOVES[move], closing = !at[i + 1] || out.length + 1 >= most || (own ? at[i + 1].by !== by : run <= 1);
      const air = !own && !closing && gap >= 1 && next >= 1 && roll() < 0.16;
      // (There has to be time for it: half a beat after it he is hit again.)
      const how = next >= 1 && (closing || roll() < 0.35) ? pick(m.how) : 'jolt'; run--;
      out.push({ beat: e.beat, kind: 'blow', by, move, on: pick(m.on), how, force: m.force * (closing ? 1 : 0.8), mark: deal('mark', MARKS), air, dodge: air && (m.leg ? 'esquiva' : pick(['slip', 'weave', 'esquiva'])) });
    }
    // The page is always taken by another color than it has.
    for (const h of out) { h.was = page; if (h.air) continue; const mine = PAGE[h.by]; page = page !== mine ? mine : pick(['bone', 'black']); h.page = page; }
    return out;
  }
  /** The shots of a scene: the blows in each, and from where. `each`: a shot to a blow. */
  function shoot(s, hits, { each = false, cams = CLOSE, aloft = false } = {}) {
    let group = []; const groups = [];
    for (const [i, h] of hits.entries()) { group.push(h); if (each || !hits[i + 1] || BIG.has(h.how) || group.length > 3) { groups.push(group); group = []; } }
    s.shots = groups.map((g, i) => { const before = groups[i - 1]?.at(-1).beat, first = g[0].beat; return { id: `${s.id}/${i}`, from: before === undefined ? s.from : Math.max(before + 0.25, before + (first - before) * 0.5), hits: g, cam: deal('cam', cams), side: side(), seed: roll() * 900, aloft }; });
    s.shots.forEach((q, i) => { q.to = s.shots[i + 1]?.from ?? s.to; });
  }
  function make(name, bars, phase) {
    const dense = fight.combo ? 1 : Math.min(2, Math.max(0, phase - 1)), started = page, lands = name === 'strobe' ? thrown(1, 0, { most: 1 }).map((h) => ({ ...h, beat: 2 })) : name === 'panels' ? thrown(1, 0, { most: 3 }) : name === 'pinwheel' ? [] : thrown(bars, name === 'wide' || name === 'giant' ? Math.min(1, dense) : dense);
    if (name === 'pinwheel') { const legs = fight.moves.filter((m) => MOVES[m].leg), by = roll() < fight.luck ? 'A' : 'S', move = legs.length ? deal('blade', legs) : 'meia-lua'; const s = add(name, 4, [1, 2, 3].map((beat) => ({ beat, kind: 'blow', by, move, air: true, force: 0.7, on: 'head' })), { phase, page: PAGE[by], by, move, blades: 3 + Math.floor(roll() * 6) }); page = PAGE[by]; return s; }
    const s = add(name, bars * BEATS, lands, { phase, page: started }), hits = s.lands;
    if (name === 'cutup') shoot(s, hits, { each: true }); else if (name === 'wide' || name === 'giant') { shoot(s, hits, { cams: ['long', 'flat'] }); s.cam = s.shots[0]?.cam ?? 'long'; } else if (name === 'panels') { shoot(s, hits, { each: true }); s.slant = roll(); } else if (name === 'fall') { shoot(s, hits, { aloft: true, cams: ['flat', 'dutch', 'high', 'low', 'front', 'under', 'slant'] }); s.sides = pick([3, 4, 4, 6]); s.twist = 0.04 + 0.1 * roll(); } else if (name === 'strobe') shoot(s, hits, { cams: ['flat'] }); else shoot(s, hits, { cams: name === 'dark' ? SIDE : roll() < 0.4 ? WHOLE : CLOSE });
    // (Nothing written on these bars: they stand and look at one another.)
    if (!s.shots.length) s.shots = [{ id: `${s.id}/0`, from: s.from, to: s.to, hits: [], cam: deal('cam', WHOLE), side: side(), seed: roll() * 900 }];
    return s;
  }
  /** Bars of scenes that are made up. */
  function act(bars, phase) {
    const until = bar + bars;
    while (bar < until) {
      const left = until - bar, names = Object.keys(KINDS).filter((k) => KINDS[k].some((b) => b <= left) && k !== last && (phase > 1 || !LATE.includes(k)) && !scenes.slice(-4).some((s) => s.name === k && k !== 'cutup' && k !== 'bout')), liked = names.filter((k) => fight.like.includes(k));
      const name = names.length ? (liked.length && roll() < 0.5 ? pick(liked) : deal('kind', Object.keys(KINDS), (k) => !names.includes(k))) : left > 0 && last !== 'cutup' ? 'cutup' : 'bout', long = KINDS[name].filter((b) => b <= left);
      make(name, long.length ? pick(long) : 1, phase);
    }
  }
  function made() {
    round = { n: rounds, from: end(), key: pick([0, 0, -2, 2, 3, -4, 5].filter((k) => k !== round?.key)), seed: roll() * 900 }; bar = 0;
    const turn = (name) => ((used[name] ?? 0) + (hash(seed + name.length * 3.3) < 0.5 ? 1 : 0)) % 2 === 1, trip = (names, phase) => { const swap = turn(names[0]); for (const n of names) trick(n, phase, swap); page = swap ? 'clay' : 'mint'; };
    const A = [['ride', 'catch'], ['stolen'], ['army'], ['sword'], ['stolen', 'army']], ways = A.map((q) => q.join('+')), next = () => deal('trick', ways).split('+');
    if (mid) mid = false; else { trip(deal('open', ['slot+eyes', 'sneak+eyes', 'drop', 'eyes', 'slot+sneak+eyes', 'drop+eyes'].filter((o) => rounds > 0 || o !== 'drop+eyes')).split('+'), 0); }
    act(4, 1); trip(next(), 1); act(4 + 2 * Math.floor(roll() * 2), 2); if (roll() < 0.6) trip(next(), 2); act(4, 3); act(1, 3);
    // Whoever has had the better of it, mostly.
    const wins = roll() < fight.luck ? 'A' : 'S'; round.wins = wins; trick('wind', 4, wins === 'S'); trick('hit', 4, wins === 'S'); page = PAGE[wins];
    const after = deal('after', ['rain', 'home', 'coda', 'none', 'rain+home'], (o) => wins === 'S' && o.includes('home')); if (after !== 'none') for (const n of after.split('+')) trick(n, n === 'coda' ? 0 : 5, wins === 'S' && n !== 'coda');
    if (after === 'coda' || after.includes('home')) page = 'black';
    rounds++;
  }
  const reach = (beat) => { while (end() <= beat) made(); };
  const at = (beat) => { reach(beat + 8); let i = scenes.length - 1; while (i > 0 && scenes[i].from > beat + 1e-6) i--; return i; };
  function near(beat, by = 8) { const out = []; for (let i = at(beat + by); i >= 0 && scenes[i].to > beat - by; i--) out.push(...scenes[i].lands.filter((e) => Math.abs(e.beat - beat) <= by)); return out.sort((a, b) => a.beat - b.beat); }
  return {
    seed, near, sceneAt: (beat) => scenes[at(beat)], get scenes() { reach(0); return scenes; },
    /** Another fight from that bar on, already well under way. `same`: to the same music. */
    change(next, beat, { same = false } = {}) {
      const i = at(beat), s = scenes[i], { key, seed: own, n } = s.round; fight = next; scenes.length = beat <= s.from ? i : i + 1;
      if (beat > s.from) { s.to = beat; s.lands = s.lands.filter((e) => e.beat < beat - 1e-6); s.shots = s.shots.filter((q) => q.from < beat); for (const q of s.shots) { q.to = Math.min(q.to, beat); q.hits = q.hits.filter((h) => h.beat < beat - 1e-6); } }
      page = s.lands.findLast((h) => h.page)?.page ?? s.page ?? 'mint'; mid = true; made(); if (same) { const r = scenes.at(-1).round; r.key = key; r.seed = own; r.n = n; }
    },
    /** Forgets what was over long before `beat`. */
    prune(beat) { while (scenes.length > 40 && scenes[0].to < beat - 64) scenes.shift(); },
    /** How strongly what has landed is still felt, dying away over `tau` seconds. */
    feel(beat, tau = 0.08) { let v = 0; for (const h of near(beat, 4)) if (!h.air && !['eyes', 'steal', 'click', 'glare', 'throw'].includes(h.kind) && h.beat <= beat + 1e-6) v = Math.max(v, h.force * Math.exp((-(beat - h.beat) * BEAT) / tau)); return v; },
    /** Where the picture is cut, up to `beat`. */
    cuts(beat) { reach(beat); return scenes.filter((s) => s.from < beat).flatMap((s) => (s.trick ? [s.from, ...TRICKS[s.name].cuts.map((c) => c - s.base + s.from)] : ['wide', 'giant', 'strobe', 'panels'].includes(s.name) ? [s.from] : [s.from, ...s.shots.slice(1).map((q) => q.from)])).filter((b) => b < beat); },
  };
}
