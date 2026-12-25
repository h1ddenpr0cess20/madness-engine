/**
 * What is played: four bars of four to the round, at the beat the rest of the band keeps (`TEMPO` in people/human/motion.js).
 * Eighths on the hi-hat over kick and snare, a bar on the ride, and a fill round the drums into the crash. `createGroove` makes
 * another, for `pose({ clip: 'play', time, groove })`.
 */
export const ROUND = 16;
const hits = [];
const hit = (limb, on, beat, force) => hits.push({ limb, on, beat, force });
for (let bar = 0; bar < 4; bar++) {
  const at = bar * 4, on = bar === 2 ? 'ride' : 'hihat';
  for (let e = 0; e < (bar === 3 ? 4 : 8); e++) {
    if (bar === 0 && e === 0) hit('R', 'crash', at, 1);
    // (Over to the crash and back takes a moment.)
    else if (!(bar === 0 && e === 1)) hit('R', on, at + e / 2, e % 2 ? 0.45 : 0.7);
  }
  hit('L', 'snare', at + 1, 0.95);
  if (bar < 3) hit('L', 'snare', at + 3, 1);
  for (const b of bar === 1 ? [0, 1.5, 2.5] : bar === 3 ? [0, 2, 3] : [0, 2, 2.5]) hit('kick', 'kick', at + b, b % 1 ? 0.75 : 1);
}
// The fill: sixteenths, hand to hand, from the snare round to the floor tom.
['snare', 'tom1', 'tom2', 'floor'].forEach((drum, i) => {
  hit('R', drum, 14 + i / 2, 0.75 + i * 0.07);
  hit('L', drum, 14.25 + i / 2, 0.6 + i * 0.1);
});
// The left foot keeps the hats shut, lets them breathe on the last eighth of a bar, and marks two and four under the ride.
for (const b of [0.6, 4, 9, 11, 12]) hit('hihat', 'hihat', b, 0.8);
const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/** What each limb can play: the hands anything but the kick, and each foot its own pedal. */
const HANDS = ['snare', 'tom1', 'tom2', 'floor', 'hihat', 'crash', 'ride'], PLAYS = { L: HANDS, R: HANDS, kick: ['kick'], hihat: ['hihat'] };
/** How long the hats stand open after an open hit, at most, and how long before it the foot begins to come up (beats). */
const RING = 1, LIFT = 0.16;

/**
 * Something for the drummer to play, over and over: `round` beats of `hits`, each { limb: 'L', 'R', 'kick' or 'hihat' (the feet), on: the
 * drum or cymbal, beat, force: 0 to 1, open: a hi-hat hit with the foot up }. `open` says when the hats are open instead, as
 * [from, to, how far] in beats; left out, they open for each open hit and shut on the next thing the hats do.
 * It is { round, hits, limbs, struck, around, kickDown, hatOpen, rocking }, and never changes: make another to change what is played.
 */
export function createGroove({ round = ROUND, hits: given = [], open: spans = null } = {}) {
  if (!(round > 0 && Number.isFinite(round))) throw new TypeError('round must be how many beats the groove lasts');
  const list = Object.freeze(given.map((h) => {
    if (!PLAYS[h.limb]?.includes(h.on)) throw new TypeError(`${h.limb} cannot play ${h.on}: ${Object.entries(PLAYS).map(([k, v]) => `${k} plays ${v.join(', ')}`).join('; ')}`);
    if (!(h.beat >= 0 && h.beat < round)) throw new TypeError(`a hit at beat ${h.beat} is not in a round of ${round}`);
    return Object.freeze({ ...h, force: h.force ?? 1 });
  }).sort((a, b) => a.beat - b.beat));
  const by = (key) => Object.freeze(Object.fromEntries([...new Set(list.map((h) => h[key]))].map((k) => [k, Object.freeze(list.filter((h) => h[key] === k))])));
  const limbs = by('limb'), struck = by('on'), turn = (beat) => ((beat % round) + round) % round;

  /** The hit before `beat` in `hits` and the one after it, with how long since and until, in beats; null if there are none. */
  function around(hits, beat) {
    if (!hits?.length) return null;
    const b = turn(beat);
    let i = hits.length - 1;
    while (i >= 0 && hits[i].beat > b) i--;
    const last = hits[i < 0 ? hits.length - 1 : i], next = hits[(i + 1) % hits.length];
    return { last, next, since: i < 0 ? b + round - last.beat : b - last.beat, until: i + 1 < hits.length ? next.beat - b : next.beat + round - b };
  }
  /** How far down the kick's pedal is, 0 to 1: pressed into the beat and let back off it. */
  function kickDown(beat) {
    const at = around(limbs.kick, beat);
    if (!at) return 0;
    const { last, next, since, until } = at;
    const off = last.force * (1 - ease((since - 0.05) / 0.22)), on = until < 0.16 ? 1 - (until / 0.16) ** 1.7 : 0;
    return Math.max(off, on * next.force, 0);
  }
  const opened = spans ?? (struck.hihat ?? []).filter((h) => h.open).map((h) => {
    const next = around(struck.hihat, h.beat).until;
    return [h.beat - LIFT, h.beat + Math.min(RING, next), 1];
  });
  /** How far open the hats are, 0 to 1. */
  function hatOpen(beat) {
    let open = 0;
    const b = turn(beat);
    for (const [from, to, much] of opened) for (const t of [b, b - round, b + round]) if (t > from && t < to) open = Math.max(open, much * ease((t - from) / 0.12) * ease((to - t) / 0.12));
    return open;
  }
  /** How a cymbal rocks on its stand after it is hit: radians, dying away. */
  function rocking(name, beat, much) {
    const b = turn(beat);
    let a = 0;
    for (const h of struck[name] ?? []) { const s = turn(b - h.beat); if (s < 7) a += h.force * much * Math.exp(-s * 0.85) * Math.sin(s * 3.3); }
    return Math.max(-0.3, Math.min(0.3, a));
  }
  return Object.freeze({ round, hits: list, limbs, struck, around, kickDown, hatOpen, rocking });
}

/** What is played unless something else is asked for. */
export const GROOVE = createGroove({ hits, open: [[-0.45, 0.6, 1], [3.5, 4, 0.8], [8.45, 9, 0.45], [10.45, 11, 0.45], [11.5, 12, 0.8]] });
export const HITS = GROOVE.hits, LIMBS = GROOVE.limbs, STRUCK = GROOVE.struck;
export const { around, kickDown, hatOpen, rocking } = GROOVE;
