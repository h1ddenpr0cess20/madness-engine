/**
 * What is played: four bars of four to the round, at the beat the rest of the band keeps (`TEMPO` in people/human/motion.js).
 * Eighths on the hi-hat over kick and snare, a bar on the ride, and a fill round the drums into the crash.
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
export const HITS = Object.freeze(hits.sort((a, b) => a.beat - b.beat).map(Object.freeze));
const by = (key) => Object.freeze(Object.fromEntries([...new Set(HITS.map((h) => h[key]))].map((k) => [k, Object.freeze(HITS.filter((h) => h[key] === k))])));
export const LIMBS = by('limb'), STRUCK = by('on');

const turn = (beat) => ((beat % ROUND) + ROUND) % ROUND;
/** The hit before `beat` in `list` and the one after it, with how long since and until, in beats. */
export function around(list, beat) {
  const b = turn(beat);
  let i = list.length - 1;
  while (i >= 0 && list[i].beat > b) i--;
  const last = list[i < 0 ? list.length - 1 : i], next = list[(i + 1) % list.length];
  return { last, next, since: i < 0 ? b + ROUND - last.beat : b - last.beat, until: i + 1 < list.length ? next.beat - b : next.beat + ROUND - b };
}

const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/** How far down the kick's pedal is, 0 to 1: pressed into the beat and let back off it. */
export function kickDown(beat) {
  const { last, next, since, until } = around(LIMBS.kick, beat);
  const off = last.force * (1 - ease((since - 0.05) / 0.22)), on = until < 0.16 ? 1 - (until / 0.16) ** 1.7 : 0;
  return Math.max(off, on * next.force, 0);
}
/** How far open the hats are, 0 to 1. */
const OPEN = [[-0.45, 0.6, 1], [3.5, 4, 0.8], [8.45, 9, 0.45], [10.45, 11, 0.45], [11.5, 12, 0.8]];
export function hatOpen(beat) {
  let open = 0;
  for (const [a, b, much] of OPEN) for (const t of [turn(beat), turn(beat) - ROUND]) if (t > a && t < b) open = Math.max(open, much * ease((t - a) / 0.12) * ease((b - t) / 0.12));
  return open;
}
/** How a cymbal rocks on its stand after it is hit: radians, dying away. */
export function rocking(name, beat, much) {
  const list = STRUCK[name];
  if (!list) return 0;
  let a = 0;
  const b = turn(beat);
  for (const h of list) { const s = ((b - h.beat) % ROUND + ROUND) % ROUND; if (s < 7) a += h.force * much * Math.exp(-s * 0.85) * Math.sin(s * 3.3); }
  return Math.max(-0.3, Math.min(0.3, a));
}
