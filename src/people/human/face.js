import { ease } from '../../motion.js';
import { TEMPO } from './motion.js';

/**
 * What a face does: the settings it is set by, speech, song and shouting as changes to them, and `poseFace`, which puts
 * them on the bones of a face. It needs nothing else of a human, so a game with bodies of its own (baked, or fewer
 * points) that kept the bones can have the same face: the jaw, tongue, lipUpper, lipLower, and eye, lidUp, lidLow, brow
 * and lipCorner, L and R (skeleton.js).
 */

/**
 * The face, set by `face(...)` and held until changed.
 *
 * The mouth: `jaw` 0 shut to 1 wide open, `jawSide` −1..1 (+ to his left), `jawOut` 0..1 thrust forward; the lips `lipUp`
 * (the upper lifted off the teeth), `lipDown` (the lower pulled down; less than nothing, tucked up under the upper teeth),
 * `pucker` (rounded and pushed out, as for "oo"), `wide` (stretched, as for "ee"), `press` (shut tight); `tongue` 0..1 out
 * and `tongueUp` 0..1, its tip to the roof of the mouth; `smile` −1..1 (or `smileL`, `smileR`).
 *
 * The eyes: `blink` (or `blinkL`, `blinkR`) 0 open to 1 shut, `wideEyes` 0..1, `squint` 0..1 (the lower lids up), `look`
 * [yaw, pitch] in radians (+yaw to his left, +pitch up). With `auto` (the default) he blinks on his own and his eyes
 * wander a little.
 *
 * The rest: `brows` −1 (a frown) .. 1 (raised), or `browsL`, `browsR`; `worry` 0..1, their inner ends up; `sneer` (or
 * `sneerL`, `sneerR`) 0..1, the nose wrinkled; `cheeks` −1 sucked in .. 1 blown out; `chin` 0..1 bunched up.
 */
export const FACE_DEFAULT = Object.freeze({
  jaw: 0, jawSide: 0, jawOut: 0, lipUp: 0, lipDown: 0, pucker: 0, wide: 0, press: 0, tongue: 0, tongueUp: 0, smile: 0, smileL: null, smileR: null,
  blink: 0, blinkL: null, blinkR: null, wideEyes: 0, squint: 0, look: [0, 0], auto: true,
  brows: 0, browsL: null, browsR: null, worry: 0, sneer: 0, sneerL: null, sneerR: null, cheeks: 0, chin: 0,
});

/** Faces with a name, as changes to FACE_DEFAULT: `expressionOf(name, amount)`. */
export const EXPRESSIONS = Object.freeze({
  neutral: {},
  smile: { smile: 0.75, squint: 0.2, brows: 0.1 }, joy: { smile: 1, squint: 0.5, jaw: 0.14, lipUp: 0.55, wide: 0.3, brows: 0.25 }, laugh: { smile: 1, squint: 0.75, jaw: 0.5, lipUp: 0.6, wide: 0.35, brows: 0.35 },
  smirk: { smileL: 0.75, smileR: 0.05, browsR: 0.4, browsL: -0.05, squint: 0.15 }, contempt: { smileL: 0.45, smileR: -0.15, sneerL: 0.45, sneerR: 0, blink: 0.18, brows: -0.1 },
  sadness: { smile: -0.65, worry: 0.9, blink: 0.16, chin: 0.45 }, grief: { smile: -0.9, worry: 1, squint: 0.6, blink: 0.35, jaw: 0.16, lipDown: 0.35, wide: 0.35, chin: 0.9 },
  anger: { brows: -1, squint: 0.3, sneer: 0.3, press: 0.7, smile: -0.35, jawOut: 0.35 }, rage: { brows: -1, wideEyes: 0.4, sneer: 0.9, jaw: 0.42, lipUp: 0.8, lipDown: 0.8, wide: 0.5, jawOut: 0.3 },
  fear: { brows: 0.75, worry: 0.8, wideEyes: 1, jaw: 0.12, wide: 0.45, lipDown: 0.35, smile: -0.3 }, surprise: { brows: 1, wideEyes: 0.9, jaw: 0.38, pucker: 0.2 },
  disgust: { sneer: 1, lipUp: 0.35, squint: 0.5, brows: -0.45, smile: -0.45, chin: 0.4 }, pain: { brows: -0.8, worry: 0.5, squint: 1, blink: 0.7, sneer: 0.6, jaw: 0.1, lipUp: 0.6, lipDown: 0.7, wide: 0.8 },
  strain: { brows: -0.85, squint: 0.7, sneer: 0.5, lipUp: 0.6, lipDown: 0.7, wide: 0.7, jaw: 0.03, chin: 0.3 }, doubt: { browsL: 0.8, browsR: -0.4, smileR: -0.3, press: 0.4 },
  worry: { worry: 0.85, brows: 0.1, press: 0.35, smile: -0.2 }, thought: { brows: -0.3, squint: 0.35, press: 0.45, look: [0.22, 0.12], jawSide: 0.15 }, tired: { blink: 0.36, brows: -0.05, worry: 0.25, smile: -0.25 },
  relief: { blink: 0.55, worry: 0.45, smile: 0.4, jaw: 0.08, cheeks: 0.25 }, pride: { smile: 0.35, blink: 0.12, brows: 0.2, chin: 0.35, jawOut: 0.2 }, asleep: { blink: 1, jaw: 0.05, auto: false },
});
/** An expression at `amount` (0..1) of itself, for `face(...)` or `poseFace`: all of a face, so that nothing of the last is left. */
export function expressionOf(name, amount = 1) {
  const e = EXPRESSIONS[name];
  if (!e) throw new RangeError(`no expression ${name}; choose ${Object.keys(EXPRESSIONS).join(', ')}`);
  return { ...FACE_DEFAULT, ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, typeof v === 'number' ? v * amount : Array.isArray(v) ? v.map((x) => x * amount) : v])) };
}
/** One face `u` of the way to another: what they have in numbers goes across, one side of the face at a time. */
export function mixFaces(a, b, u) {
  const out = { ...b }, full = (f, k) => f[k] ?? f[k.slice(0, -1)] ?? 0;
  for (const k of Object.keys(FACE_DEFAULT)) {
    if (k === 'auto') continue;
    if (k === 'look') { const p = a.look ?? [0, 0], q = b.look ?? [0, 0]; out.look = [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; continue; }
    if (/[LR]$/.test(k) && a[k] == null && b[k] == null) { out[k] = null; continue; }
    out[k] = full(a, k) + (full(b, k) - full(a, k)) * u;
  }
  return out;
}

const hash = (n, k) => { const x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const ease01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** The mouth's shapes for the sounds of speech: open vowels, spread, rounded, and closed lips. */
const SOUNDS = [
  { jaw: 0.45, wide: 0.15 }, // "ah"
  { jaw: 0.2, wide: 0.6, lipUp: 0.15 }, // "ee"
  { jaw: 0.25, pucker: 0.85 }, // "oo"
  { jaw: 0.3, wide: 0.3 }, // "eh"
  { jaw: 0.02, pucker: 0.15 }, // "m", "b", "p"
  { jaw: 0.12, lipUp: 0.25, lipDown: 0.2 }, // "f", "s", "t"
];
/** The same by name, for a tune (instruments/part.js), and one more. */
const NAMED = { ah: SOUNDS[0], ee: SOUNDS[1], oo: SOUNDS[2], eh: SOUNDS[3], m: SOUNDS[4], s: SOUNDS[5], oh: { jaw: 0.38, pucker: 0.5 } };

/**
 * What speech does to the face at `time`: syllables at a talking pace, each
 * a sound from SOUNDS, run into one another, in phrases with breaths between,
 * and the brows lifting on the stressed ones. `loud` (0..1) shouts it: the
 * mouth opened wide and squared, the lips off the teeth, the brows down.
 */
export function speech(time, { amount = 1, loud = 0 } = {}) {
  const rate = 4.4 + loud * 0.6;
  const phrase = 3.1, gap = 0.45 + loud * 0.15;
  const into = ((time % phrase) + phrase) % phrase;
  const on = ease01(into / 0.12) * ease01((phrase - gap - into) / 0.15);
  const x = time * rate, n = Math.floor(x), f = x - n;
  const shape = (i) => SOUNDS[Math.floor(hash(i, 1) * SOUNDS.length)];
  const a = shape(n), b = shape(n + 1);
  // Into the next sound over the last third of this one.
  const blend = ease01((f - 0.66) / 0.34);
  const size = (i) => 0.7 + 0.6 * hash(i, 2);
  const open = 0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, f * 1.15));
  const out = {};
  for (const key of ['jaw', 'wide', 'pucker', 'lipUp', 'lipDown']) {
    const v = (a[key] ?? 0) * size(n) * (1 - blend) + (b[key] ?? 0) * size(n + 1) * blend;
    out[key] = v * (key === 'jaw' ? open : 1) * on * amount;
  }
  const stress = hash(n, 3) > 0.78 ? Math.sin(Math.PI * f) : 0;
  out.brows = 0.35 * stress * on * amount;
  if (loud > 0) {
    out.jaw = Math.min(1, out.jaw * (1 + 1.1 * loud) + 0.25 * loud * on);
    out.lipUp = Math.min(1, out.lipUp + 0.85 * loud * on);
    out.lipDown = Math.min(1, out.lipDown + 0.7 * loud * on);
    out.wide = Math.min(1, out.wide + 0.45 * loud * on);
    out.pucker *= 1 - 0.6 * loud;
    out.brows = out.brows * (1 - loud) - 0.85 * loud;
    out.smile = -0.25 * loud * on;
  }
  return out;
}

/** What is sung in a line of four bars: each note's beat, how long it is held, and its sound (one of SOUNDS). */
const SUNG = [[0, 1, 0], [1, 0.5, 3], [1.5, 0.5, 1], [2, 1.6, 2], [4, 0.5, 3], [4.5, 1, 0], [5.5, 0.5, 1], [6, 1.7, 0], [8, 1, 1], [9, 0.5, 0], [9.5, 0.5, 3], [10, 1.5, 2], [12, 3.2, 0]];
/** Singing at `time` (`tune`, or a line of its own), on the beat that `play` keeps: vowels held as long as their notes, a breath between phrases, wide open on the long ones. */
export function singing(time, tune = null) {
  const long = tune?.round ?? 16, beat = (((time * TEMPO) % long) + long) % long, out = { jaw: 0, wide: 0, pucker: 0, lipUp: 0, lipDown: 0, brows: 0 };
  for (const [at, long, sound] of tune ? tune.notes.map((n) => [n.beat, n.long, n.sound]) : SUNG) {
    const into = beat - at, on = ease01(into / 0.14) * ease01((long - into) / 0.16);
    if (into <= 0 || on <= 0) continue;
    const held = ease01((long - 0.9) / 0.8), shake = held * ease01((into - 0.6) / 0.6) * Math.sin(time * 36) * 0.03;
    for (const [key, v] of Object.entries(SOUNDS[sound] ?? NAMED[sound])) out[key] += v * on * (key === 'jaw' ? 1.25 + 0.55 * held : 0.9);
    out.jaw += shake * on; out.lipUp += 0.18 * held * on; out.brows += 0.55 * held * on;
  }
  return out;
}

/** A sustained shout at `time`: the mouth wide and squared, shaking with it, in breaths. */
export function yelling(time) {
  const cycle = 2.2, into = ((time % cycle) + cycle) % cycle;
  const on = ease01(into / 0.15) * ease01((cycle - 0.45 - into) / 0.2);
  const shake = 0.05 * Math.sin(time * 31) + 0.03 * Math.sin(time * 47 + 1);
  return { jaw: (0.82 + shake) * on, lipUp: on, lipDown: 0.9 * on, wide: 0.55 * on, brows: -0.95, smile: -0.3 * on, pucker: 0 };
}

/** The face `f` (as `face(...)` sets it) at `time`, put on the bones of `k`: anything with a skeleton's `turn` and `move` (models/rig.js), and `lids`, how much of the usual turn shuts its eyes, if that is not all of it (hero/lids.js). `said` is what the mouth is doing besides (speech, singing, yelling, sayingOf). */
export function poseFace(k, face, time, said = null) {
  let f = { ...FACE_DEFAULT, ...face };
  if (said) {
    for (const [key, v] of Object.entries(said)) f[key] = key === 'brows' || key === 'smile' || v < 0 ? (f[key] ?? 0) + v : Math.max(f[key] ?? 0, v);
    for (const key of ['brows', 'smile']) for (const S of ['L', 'R']) if (f[key + S] !== null) f[key + S] += said[key] ?? 0;
    // Nobody talks with his lips pressed together.
    f.press *= 1 - Math.min(1, 6 * ((said.jaw ?? 0) + (said.lipDown ?? 0)));
  }
  let blink = f.blink;
  let look = f.look;
  if (f.auto && time !== undefined) {
    // A blink every few seconds, never quite as many: shut quickly and opened more slowly.
    const cycle = 3.7, round = Math.floor(time / cycle), wait = 1.79 + (Math.sin(round * 12.9898) * 43758.5453 % 1) * 1.1;
    const lid = time - round * cycle - wait;
    blink = Math.max(blink, ease(lid / 0.06) * (1 - ease((lid - 0.08) / 0.14)));
    // The eyes settling on a new spot now and then: a flick from the last, too quick to follow but not no time at all.
    const step = Math.floor(time / 1.9), flick = ease((time - step * 1.9) / 0.05);
    const r = (n) => { const at = (i) => Math.sin(i * 12.9898 + n * 78.233) * 43758.5453 % 1; return at(step - 1) + (at(step) - at(step - 1)) * flick; };
    look = [look[0] + r(1) * 0.12, look[1] + r(2) * 0.05];
  }
  const shut = k.lids ?? 1, pull = k.pull ? (name, v) => { if (v) k.pull(name, v); } : () => {};
  for (const S of ['L', 'R']) {
    const b = f[`blink${S}`] ?? blink, brows = f[`brows${S}`] ?? f.brows, smile = f[`smile${S}`] ?? f.smile, sneer = f[`sneer${S}`] ?? f.sneer;
    // Scowling, the eyes open wider; the lids follow.
    const glare = Math.max(0, -brows) * Math.max(0, f.jaw - 0.3);
    // At rest the upper lids are lifted a little off the iris: awake, not drowsy. They go up and down with where he looks.
    k.turn(`lidUp${S}`, 0.62 * shut * b - (0.036 + 0.08 * brows + 0.12 * glare + 0.13 * f.wideEyes - 0.07 * f.squint + 0.35 * Math.max(-0.4, Math.min(0.3, look[1]))) * (1 - b), 0, 0);
    k.turn(`lidLow${S}`, -0.18 * shut * b - (0.038 + 0.11 * f.squint - 0.05 * f.wideEyes) * (1 - b) - 0.05 * Math.max(0, smile), 0, 0);
    k.turn(`eye${S}`, -look[1], look[0], 0);
    const m = S === 'L' ? 1 : -1;
    k.move(`brow${S}`, 0, 0.004 * brows, 0.001 * Math.max(0, brows));
    // Raised, they lift well up, the inner ends a little more (surprise, worry).
    if (brows > 0) { k.move(`brow${S}`, 0, 0.0045 * brows, 0.0008 * brows); k.turn(`brow${S}`, 0, 0, m * 0.18 * brows); }
    // Frowning, they knit: drawn in and down, the inner ends lowest.
    if (brows < 0) { k.move(`brow${S}`, m * 0.0035 * brows, 0.0025 * brows, 0); k.turn(`brow${S}`, 0, 0, -m * 0.45 * brows); }
    // The corners of the mouth: out and up in a smile, and round the teeth as they go; down and in, unhappy.
    const up = Math.max(0, smile), low = Math.max(0, -smile);
    k.move(`lipCorner${S}`, m * (0.0062 * up - 0.002 * low + 0.0055 * f.wide - 0.0045 * f.pucker), 0.0068 * up - 0.0052 * low - 0.004 * f.wide * f.lipDown, -0.0034 * up - 0.001 * low + 0.0025 * f.pucker - 0.0015 * f.wide);
    pull(`cheek${S}`, up + 0.45 * f.squint + 0.35 * sneer);
    pull(`sneer${S}`, sneer);
    pull(`browIn${S}`, f.worry + Math.min(0, brows) * 0.8 - 0.35 * sneer);
    pull(`browOut${S}`, 0.5 * Math.max(0, brows) - 0.35 * f.worry);
    pull(`puff${S}`, f.cheeks - 0.3 * f.pucker);
  }
  pull('chin', f.chin + 0.4 * f.press);
  const sneer = ((f.sneerL ?? f.sneer) + (f.sneerR ?? f.sneer)) / 2, lipUp = Math.min(1.2, f.lipUp + 0.35 * sneer);
  // Bring the vermilion edges together at rest, releasing them for speech.
  const seal = Math.max(0, 1 - 5 * (f.jaw + lipUp + Math.max(0, f.lipDown))) + 0.6 * f.press;
  k.move('lipUpper', 0, 0.0065 * lipUp - 0.001 * seal, 0.0018 * lipUp + 0.0035 * f.pucker - 0.0016 * f.press);
  k.turn('lipUpper', -0.18 * lipUp + 0.1 * f.press, 0, 0);
  k.move('lipLower', 0, -0.0045 * f.lipDown + 0.0011 * seal, 0.0012 * f.lipDown + 0.0035 * f.pucker - 0.0016 * f.press);
  k.turn('lipLower', 0.18 * f.lipDown - 0.1 * f.press, 0, 0);
  k.turn('jaw', 0.36 * f.jaw, 0.09 * f.jawSide, 0);
  k.move('jaw', 0.003 * f.jawSide, 0, 0.0045 * f.jawOut);
  k.move('tongue', 0, 0.002 * f.tongueUp, 0.03 * f.tongue + 0.002 * f.tongueUp);
  k.turn('tongue', -0.34 * f.tongueUp, 0, 0);
}

/** The shapes of a mouth saying each sound there is (`sayingOf`), by what it is written with. */
export const VISEMES = Object.freeze({
  ah: { jaw: 0.46, wide: 0.1 }, ae: { jaw: 0.38, wide: 0.42, lipUp: 0.12 }, eh: { jaw: 0.28, wide: 0.3 }, ih: { jaw: 0.16, wide: 0.35, lipDown: 0.1 }, ee: { jaw: 0.12, wide: 0.72, lipUp: 0.18, lipDown: 0.12 },
  uh: { jaw: 0.26, wide: 0.05 }, oh: { jaw: 0.36, pucker: 0.6 }, aw: { jaw: 0.46, pucker: 0.38 }, oo: { jaw: 0.14, pucker: 0.95 }, w: { jaw: 0.05, pucker: 1 },
  m: { jaw: 0, press: 0.75 }, f: { jaw: 0.05, lipDown: -0.75, lipUp: 0.32 }, th: { jaw: 0.14, tongue: 0.42, lipUp: 0.15, lipDown: 0.2 }, l: { jaw: 0.2, tongueUp: 1, wide: 0.12 }, d: { jaw: 0.1, tongueUp: 0.9, wide: 0.12, lipDown: 0.16 },
  s: { jaw: 0.03, wide: 0.42, lipUp: 0.3, lipDown: 0.42 }, sh: { jaw: 0.06, pucker: 0.62, lipUp: 0.42, lipDown: 0.42 }, r: { jaw: 0.14, pucker: 0.45, lipDown: 0.1 }, k: { jaw: 0.2, wide: 0.12 }, h: { jaw: 0.2 },
});
/** What two or three letters together are, then one alone; each a sound, or one that turns into another. */
const SPELLED = [
  ['tion', 'sh', 'uh', 'd'], ['igh', 'ah', 'ee'], ['ough', 'aw'], ['eau', 'oh'], ['tch', 'sh'], ['qu', 'k', 'w'], ['th', 'th'], ['ch', 'sh'], ['sh', 'sh'], ['ph', 'f'], ['wh', 'w'], ['ck', 'k'], ['ng', 'k'], ['kn', 'd'], ['wr', 'r'],
  ['ee', 'ee'], ['ea', 'ee'], ['ie', 'ee'], ['ei', 'eh', 'ee'], ['ey', 'eh', 'ee'], ['ai', 'eh', 'ee'], ['ay', 'eh', 'ee'], ['oo', 'oo'], ['ou', 'ah', 'oo'], ['ow', 'ah', 'oo'], ['oi', 'aw', 'ee'], ['oy', 'aw', 'ee'], ['oa', 'oh'], ['au', 'aw'], ['aw', 'aw'], ['ew', 'oo'], ['ue', 'oo'], ['ar', 'ah', 'r'], ['or', 'aw', 'r'], ['er', 'uh', 'r'], ['ir', 'uh', 'r'], ['ur', 'uh', 'r'],
];
const LETTERS = { a: 'ae', e: 'eh', i: 'ih', o: 'aw', u: 'uh', y: 'ee', w: 'w', m: 'm', b: 'm', p: 'm', f: 'f', v: 'f', l: 'l', d: 'd', t: 'd', n: 'd', s: 's', z: 's', x: 's', c: 'k', j: 'sh', g: 'k', k: 'k', q: 'k', r: 'r', h: 'h' };
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const LONG = { a: ['eh', 'ee'], e: ['ee'], i: ['ah', 'ee'], o: ['oh'], u: ['oo'] }, VOWELS = new Set(['ah', 'ae', 'eh', 'ih', 'ee', 'uh', 'oh', 'aw', 'oo']);
/** Those said a good deal, and not spelled as they are said. */
const ODD = { the: 'th uh', a: 'uh', one: 'w uh d', once: 'w uh d s', of: 'uh f', do: 'd oo', to: 'd oo', who: 'h oo', you: 'ee oo', your: 'ee aw r', was: 'w uh s', what: 'w uh d', said: 's eh d', says: 's eh s', have: 'h ae f', give: 'k ih f', are: 'ah r', were: 'w uh r', there: 'th eh r', their: 'th eh r', where: 'w eh r', they: 'th eh ee', some: 's uh m', come: 'k uh m', done: 'd uh d', gone: 'k aw d', none: 'd uh d', love: 'l uh f', people: 'm ee m l', we: 'w ee', he: 'h ee', she: 'sh ee', be: 'm ee', been: 'm ih d', could: 'k uh d', would: 'w uh d', should: 'sh uh d', know: 'd oh', no: 'd oh', show: 'sh oh', eye: 'ah ee', two: 'd oo', four: 'f aw r', eight: 'eh ee d', dead: 'd eh d', head: 'h eh d', bread: 'm r eh d', walk: 'w aw k', talk: 'd aw k' };
/** The sounds of a word, near enough: by how English is mostly spelled. */
export function soundsOf(word) {
  const w = word.toLowerCase().normalize('NFD').replace(/\d/g, (d) => DIGITS[+d]).replace(/[^a-z]/g, ''), out = [];
  if (Object.hasOwn(ODD, w)) return ODD[w].split(' ');
  for (let i = 0; i < w.length;) {
    // An e at the end is not said, but it is heard: the vowel before it is the long one.
    if (w[i] === 'e' && i === w.length - 1 && i > 1 && !/[aeiou]/.test(w[i - 1])) break;
    if (LONG[w[i]] && /^[aeiou][bcdfgklmnpstvz]e$/.test(w.slice(i)) && !/[aeiou]/.test(w[i - 1] ?? '')) { out.push(...LONG[w[i]]); i++; continue; }
    if (w[i] === 'y' && (i === 0 ? w.length > 1 : w.length < 4)) { out.push(...(i === 0 ? ['ee'] : ['ah', 'ee'])); i++; continue; }
    const two = SPELLED.find(([s]) => w.startsWith(s, i));
    if (two) { out.push(...two.slice(1)); i += two[0].length; continue; }
    if (w[i] === 'o' && i === w.length - 1) out.push(w.length < 3 || w[i - 1] !== 'd' ? 'oh' : 'oo'); else if (w === 'i') out.push('ah', 'ee'); else if (LONG[w[i]] && i === w.length - 1 && w.length < 4 && w[i] === 'e') out.push('ee'); else out.push(LETTERS[w[i]]);
    i++;
  }
  return out;
}

/**
 * A mouth saying `words`: given the time since they were begun, what `poseFace` is to be told (as `speech` gives, and
 * nothing once they are said). The sounds are those the words are spelled with (`soundsOf`), each run into the next: the
 * lips shut for an m, b or p, under the teeth for an f, the tongue out for a th, and a breath taken at a comma or a full
 * stop. `rate` is sounds a second; `loud` (0..1) shouts, and a word in CAPITALS is shouted whatever it is. `seconds` is
 * how long it all takes.
 */
export function sayingOf(words, { rate = 12.5, loud = 0 } = {}) {
  const sounds = [];
  let t = 0;
  for (const [token] of words.matchAll(/[\p{L}\p{N}'’]+|[^\p{L}\p{N}'’\s]+/gu)) {
    if (!/[\p{L}\p{N}]/u.test(token)) {
      // (The brows go up at the end of a question.)
      if (token.includes('?')) for (const s of sounds.slice(-6)) s.lift = 0.5;
      t += (/[.!?…]/.test(token) ? 4.2 : /[,;:—]/.test(token) ? 2.4 : 0) / rate;
      continue;
    }
    const strong = token.length > 1 && token === token.toUpperCase() && /\p{L}/u.test(token) ? Math.max(loud, 0.75) : loud, list = soundsOf(token);
    // The first vowel of a word of any length has the weight.
    const stress = token.length > 3 ? list.findIndex((n) => VOWELS.has(n)) : -1;
    list.forEach((name, i) => {
      const was = sounds.at(-1), long = (VOWELS.has(name) ? 1.35 : 0.75) * (i === stress ? 1.2 : 1) / rate;
      if (was && was.name === name && t - was.at - was.long < 0.03) { was.long += long * 0.4; t += long * 0.4; return; }
      sounds.push({ at: t, long, name, strong, lift: i === stress ? 0.16 * ((sounds.length * 7) % 3) : 0, size: i === stress ? 1.12 : VOWELS.has(name) ? 0.86 : 1 });
      t += long;
    });
    t += 0.35 / rate;
  }
  const KEYS = ['jaw', 'wide', 'pucker', 'lipUp', 'lipDown', 'press', 'tongue', 'tongueUp'];
  let from = 0, last = 0;
  const say = (time) => {
    const out = Object.fromEntries([...KEYS, 'brows', 'sneer'].map((key) => [key, 0]));
    if (time < last) from = 0;
    last = time;
    while (from < sounds.length && sounds[from].at + sounds[from].long + 0.1 < time) from++;
    // Each runs into the ones beside it: their shapes, by how near they are, never more than one mouth of them.
    let sum = 0;
    for (let i = from; i < sounds.length && sounds[i].at - 0.1 < time; i++) {
      const { at, long, name, strong, lift, size } = sounds[i], w = ease01((time - at + 0.05) / 0.08) * ease01((at + long + 0.05 - time) / 0.08);
      if (w <= 0) continue;
      sum += w;
      for (const key of KEYS) out[key] += (VISEMES[name][key] ?? 0) * (key === 'jaw' ? size : 1) * w;
      if (strong > 0 && name !== 'm') { const open = VOWELS.has(name) ? 1 : 0.35; out.jaw += 0.42 * strong * open * w; out.lipUp += 0.6 * strong * open * w; out.lipDown += 0.5 * strong * open * w; out.wide += 0.25 * strong * w; out.sneer += 0.35 * strong * w; }
      out.brows += (lift - 0.6 * strong) * w;
    }
    if (sum > 1) for (const key of Object.keys(out)) out[key] /= sum;
    return out;
  };
  return Object.assign(say, { seconds: t });
}
