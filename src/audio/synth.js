/**
 * Instruments worked out from how they are made, sample by sample, and nothing recorded: a string that is plucked at one place and heard at another,
 * drums that ring as skins do, bronze, a singer's throat, and the boxes and rooms they are heard through. Plain numbers in, Float32Arrays out.
 */
/** A number from 0 to 1 that looks like chance and is the same every time. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const TAU = 2 * Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), dB = (v) => 10 ** (v / 20);
/** Noise that is the same every time. */
export const hisser = (seed) => { let s = (Math.floor(hash(seed * 1.37 + 0.11) * 4294967295) | 1) >>> 0; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; }; };
const topOf = (d) => { let most = 1e-9; for (const x of d) most = Math.max(most, Math.abs(x)); return most; };
/** Brought to a peak of `level`, its last `end` samples faded out. */
export const finish = (d, level, end) => { const k = level / topOf(d), n = Math.min(d.length, end); for (let i = 0; i < d.length; i++) d[i] *= k * Math.min(1, (d.length - i) / n); return d; };
/** A filter with two poles: `set(kind, hz, q)`, then a sample at a time. */
export function filter(rate, kind, f, q = 0.7) {
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = (hzTo, qTo = q) => { const w = (TAU * clamp(hzTo, 10, rate * 0.46)) / rate, c = Math.cos(w), s = Math.sin(w) / (2 * qTo), a0 = 1 + s, [p, m, n] = kind === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === 'high' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [s, 0, -s]; b0 = p / a0; b1 = m / a0; b2 = n / a0; a1 = (-2 * c) / a0; a2 = (1 - s) / a0; };
  set(f, q);
  const run = (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  run.set = set; return run;
}

/**
 * A steel string, plucked: `pick` how far along it is struck and `ear` how far along the pickup sits, both from the bridge; `ring` seconds to die,
 * `dull` how fast its top goes, `stiff` how far its overtones run sharp, `hard` 0..1 the stroke, `sharp` cents it is pulled up by the stroke itself.
 */
export function string(rate, freq, seconds, { pick = 0.12, ear = 0.2, ring = 5, dull = 0.25, stiff = 0.1, hard = 0.7, sharp = 6, scrape = 0.1, seed = 1 } = {}) {
  const n = Math.floor(rate * seconds), out = new Float32Array(n), say = hisser(seed), wobble = (k) => 1 + 0.12 * (hash(seed * 5.1 + k) - 0.5);
  // The stroke: a plectrum lets go of the string, softly or not, with a little of its own scratch; and the same again, upside down, off the bridge.
  const period = rate / freq, wide = Math.max(2, rate * (0.00030 - 0.00018 * hard)), hit = new Float32Array(Math.min(n, Math.ceil(period * 1.1 + wide * 3 + rate * 0.003))), away = Math.round(period * pick * wobble(1)), lean = Math.exp((-TAU * 240) / rate), scratch = filter(rate, 'band', 3400, 0.7); let slope = 0;
  const pulse = (i) => (i < 0 || i > wide * 2 ? 0 : 0.5 - 0.5 * Math.cos((Math.PI * i) / wide));
  for (let i = 0; i < hit.length; i++) { slope = slope * lean + (pulse(i) - 0.94 * pulse(i - away)) * (1 - lean); hit[i] = slope * 6 + (pulse(i) - 0.94 * pulse(i - away)) * 0.28 + scratch(say()) * scrape * Math.exp((-i / rate) * 900); }
  // It swings two ways at once, across the body and toward it, not quite in tune: the beating in a held note.
  for (const [cents, much, last] of [[0, 1, 1], [0.9, 0.42, 0.55]]) {
    const own = freq * 2 ** (cents / 1200), wo = (TAU * own) / rate, b = dull, a = -stiff, late = Math.atan2(b * Math.sin(wo), 1 - b * Math.cos(wo)) / wo, pass = (-2 * Math.atan2((-(1 - a) * Math.sin(wo / 2)), ((1 + a) * Math.cos(wo / 2)))) / wo, turned = Math.abs(pass), gainAt = (1 - b) / Math.hypot(1 - b * Math.cos(wo), b * Math.sin(wo)), keep = Math.min(0.99998, 10 ** (-3 / (own * ring * last)) / gainAt), base = rate / own - late - turned;
    const size = Math.ceil(base) + 8, line = new Float32Array(size); let at = 0, low = 0, ax = 0, ay = 0;
    for (let i = 0; i < n; i++) {
      const d = base * (1 - (sharp / 1731) * Math.exp(-i / (rate * 0.09))), whole = Math.floor(d) - 1, f = d - whole, p = (k) => line[(at - whole - k + size * 2) % size];
      const x = (-(f - 1) * (f - 2) * (f - 3) / 6) * p(0) + ((f * (f - 2) * (f - 3)) / 2) * p(1) - ((f * (f - 1) * (f - 3)) / 2) * p(2) + ((f * (f - 1) * (f - 2)) / 6) * p(3);
      low = (1 - b) * x + b * low; const y = a * low + ax - a * ay; ax = low; ay = y; const v = y * keep + (i < hit.length ? hit[i] : 0); line[at] = v; at = (at + 1) % size; out[i] += v * much;
    }
  }
  // A pickup hears the wave go by, and come back; its coil rings a little about 4 kHz.
  const far = Math.max(1, Math.round(period * ear)), coil = filter(rate, 'low', 4300, 1.5), body = filter(rate, 'high', Math.min(60, freq * 0.6), 0.7), dry = Float32Array.from(out);
  for (let i = 0; i < n; i++) out[i] = body(coil(dry[i] - (i >= far ? 0.8 * dry[i - far] : 0)));
  return finish(out, 1, rate * 0.03);
}

/** What a round skin rings at, and how strongly when it is struck off the middle. */
const SKIN = [[1, 1], [1.594, 0.62], [2.136, 0.42], [2.296, 0.34], [2.653, 0.24], [2.918, 0.20], [3.156, 0.16], [3.501, 0.13], [3.6, 0.11], [4.06, 0.08]];
/** Rings `list` [[Hz, how strong, seconds to die, phase]] into `d`, starting `bend` too high and falling to pitch in `quick` seconds. */
export const modes = (d, rate, list, bend, quick) => { for (const [f, a, tau, turn = 0] of list) { let p = turn; const die = Math.exp(-1 / (rate * tau)); let e = a; for (let i = 0; i < d.length && e > 1e-5; i++) { p += (TAU * f * (1 + bend * Math.exp(-i / (rate * quick)))) / rate; d[i] += Math.sin(p) * e; e *= die; } } return d; };
export const blank = (rate, seconds) => new Float32Array(Math.floor(rate * seconds));
export function kick(rate, { seed = 1, hard = 1 } = {}) {
  const d = blank(rate, 0.6), say = hisser(seed), felt = filter(rate, 'band', 3600 + 300 * hash(seed), 0.8), air = filter(rate, 'low', 420, 0.7);
  modes(d, rate, [[61, 0.72, 0.075], [62, 0.22, 0.14], [98, 0.52, 0.055], [152, 0.32, 0.034], [221, 0.20, 0.022], [340, 0.12, 0.013]], 0.80, 0.014);
  for (let i = 0; i < d.length; i++) { const t = i / rate, x = say(); d[i] = Math.tanh(1.35 * (d[i] + felt(x + (i < rate * 0.0008 ? 5 : 0)) * 2.1 * hard * Math.exp(-t / 0.0045) + air(x) * 0.9 * Math.exp(-t / 0.030))); }
  return finish(d, 1, rate * 0.05);
}
export function snare(rate, { seed = 1, hard = 1 } = {}) {
  const d = blank(rate, 0.55), say = hisser(seed + 40), off = 0.5 + 0.5 * hash(seed), tune = 1 + 0.008 * (hash(seed + 3) - 0.5);
  modes(d, rate, [[188, 1, 0.075], [193, 0.4, 0.11], [298, 0.55 * off + 0.2, 0.050], [402, 0.40, 0.036], [433, 0.26, 0.040], [512, 0.22, 0.026], [668, 0.18, 0.024], [946, 0.12, 0.018]].map(([f, a, tau]) => [f * tune, a, tau]), 0.16 * hard, 0.010);
  // The wires under it: thrown off by the skin, they fall back on it, and rattle as it moves.
  const low = filter(rate, 'high', 1100, 0.6), crisp = filter(rate, 'band', 5200, 0.55), fat = filter(rate, 'band', 2200, 0.8), tick = filter(rate, 'band', 3000, 0.7); let swing = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / rate, x = low(say()); swing += (Math.abs(d[i]) - swing) * 0.02; const wires = (crisp(x) * 1.5 + fat(x) * 1.0 + x * 0.22) * (1 - Math.exp(-t / 0.0012)) * (0.75 * Math.exp(-t / (0.050 + 0.02 * hard)) + 0.22 * Math.exp(-t / 0.15)) * (0.7 + 1.1 * swing), stick = tick(i < rate * 0.0004 ? 9 : say() * 0.8) * Math.exp(-t / 0.0028) * hard;
    d[i] = Math.tanh(1.35 * (d[i] * 0.52 + wires * (0.75 + 0.45 * hard) + stick * 0.8));
  }
  return finish(d, 1, rate * 0.06);
}
export function tom(rate, f, { seed = 1 } = {}) {
  const d = blank(rate, 0.95), say = hisser(seed + 80), tick = filter(rate, 'band', 2600, 0.7), air = filter(rate, 'band', f * 5, 0.6), long = 0.30 * (110 / f) ** 0.45;
  modes(d, rate, SKIN.flatMap(([r, a], i) => [[f * r, a * (0.8 + 0.4 * hash(seed + i)), long / r ** 1.25], ...(i < 2 ? [[f * r * 1.013, a * 0.4, (long * 1.3) / r]] : [])]), 0.20, 0.030);
  for (let i = 0; i < d.length; i++) { const t = i / rate, x = say(); d[i] = Math.tanh(1.15 * (d[i] * 0.62 + tick(x + (i < 20 ? 6 : 0)) * 0.9 * Math.exp(-t / 0.004) + air(x) * 0.35 * Math.exp(-t / 0.035))); }
  return finish(d, 1, rate * 0.1);
}
/**
 * Bronze, one side of it: hundreds of tones that have nothing to do with each other, set going by a burst of noise, so that they swell before they fall;
 * the high ones soonest gone. Under it a wash of noise, which is all the thousands there was no time for.
 */
export function bronze(rate, { seconds, low, high, count, tau, wash = 0.4, bell = [], rise = 0.004, seed = 1, side = 0 }) {
  const d = blank(rate, seconds), say = hisser(seed * 3 + side * 101), burst = Float32Array.from({ length: Math.floor(rate * rise * 4) }, (_, i) => say() * Math.exp(-i / (rate * rise)) * Math.min(1, i / (rate * rise * 0.4)));
  for (let k = 0; k < count; k++) {
    const f = low * (high / low) ** ((k + hash(k * 3.1 + seed)) / count), w = (TAU * f) / rate, r = Math.exp(-1 / (rate * tau * (0.45 + 1.1 * hash(k * 1.7 + seed)) * (low / f) ** 0.55)), c = 2 * r * Math.cos(w), e = r * r, a = (0.25 + hash(k * 7.3 + side * 0.31 + seed) ** 2) * Math.sin(w); let y1 = 0, y2 = 0;
    for (let i = 0; i < d.length; i++) { const y = c * y1 - e * y2 + (i < burst.length ? burst[i] * a : 0); y2 = y1; y1 = y; d[i] += y; }
  }
  const k = 1 / topOf(d), hiss = filter(rate, 'high', Math.max(low * 1.4, 3000), 0.6), top = filter(rate, 'low', 15500, 0.6);
  for (let i = 0; i < d.length; i++) { const t = i / rate; d[i] = d[i] * k + top(hiss(say())) * wash * (0.7 * Math.exp(-t / (tau * 0.22)) + 0.3 * Math.exp(-t / (tau * 0.7))) * (1 - Math.exp(-t / rise)); }
  modes(d, rate, bell.map(([f, a, l]) => [f, a, l, side]), 0, 1); return finish(d, 1, rate * Math.min(0.2, seconds * 0.2));
}

/** What each vowel makes of the throat: how high its five hollows ring, for a young voice. */
const THROAT = { ah: [880, 1380, 2900, 4100, 5100], ee: [340, 2750, 3450, 4350, 5300], oo: [400, 1250, 2750, 3950, 5000], eh: [600, 2250, 3050, 4200, 5200], oh: [560, 980, 2850, 4000, 5000], m: [280, 1150, 2350, 3700, 4900] };
/** Consonants: where they pull the hollows to, seconds of it before the vowel, the breath of it [Hz, narrow, loud, seconds], and how much voice is under it. */
const SAY = { k: [[330, 2100, 2700], 0.055, [2100, 2.2, 0.8, 0.028], 0], g: [[300, 2100, 2700], 0.045, [1900, 2, 0.35, 0.02], 0.35], t: [[330, 1900, 2900], 0.055, [4800, 1.1, 0.8, 0.026], 0], d: [[300, 1900, 2900], 0.045, [4000, 1.2, 0.4, 0.016], 0.35], s: [[330, 1850, 2900], 0.115, [7600, 1.2, 0.75, 0.095], 0], sh: [[320, 2200, 3000], 0.12, [3600, 1.1, 0.85, 0.10], 0], ch: [[320, 2200, 3000], 0.085, [3900, 1.1, 0.95, 0.055], 0], z: [[300, 1850, 2900], 0.08, [7000, 1.2, 0.4, 0.07], 0.4], j: [[300, 2200, 3000], 0.07, [3700, 1.1, 0.5, 0.05], 0.4], h: [null, 0.075, [1700, 0.7, 0.35, 0.075], 0], f: [[340, 1050, 2500], 0.085, [2600, 0.5, 0.35, 0.075], 0], b: [[280, 850, 2400], 0.05, [900, 1, 0.3, 0.01], 0.35], p: [[280, 850, 2400], 0.05, [1000, 1, 0.6, 0.018], 0], n: [[280, 1750, 2700], 0.075, null, 0.55], m: [[280, 1000, 2400], 0.075, null, 0.55], r: [[380, 1500, 2300], 0.045, null, 0.6], y: [[320, 2600, 3300], 0.075, null, 0.8], w: [[340, 800, 2500], 0.075, null, 0.8] };
const consonant = (word) => { const c = /^[^aeiou]*/.exec(word)[0]; return SAY[c] ?? (c.length && word !== 'n' ? SAY[c[0]] : null) ?? null; };
const ease = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
/** How long before its first note a line begins to be heard. */
export const BREATH = 0.30;
/**
 * A line sung in one breath: `notes` [{ at, long (seconds), note, sound, word, k }], the first at 0. The voice is a sum of every overtone up to where hearing stops,
 * each as strong as the throat of that moment lets it be, so that vowels run into each other, notes slide, and nothing buzzes that should not.
 */
export function sing(rate, notes, { seed = 1, power = 0.6, cents = 0, late = 0 } = {}) {
  const last = notes.at(-1), n = Math.ceil(rate * (BREATH + last.at + last.long + 0.25)), d = new Float32Array(n), say = hisser(seed + 7), STEP = 48, TOP = Math.min(11500, rate * 0.42), SIZE = 4096, sine = Float32Array.from({ length: SIZE }, (_, i) => Math.sin((TAU * i) / SIZE)), many = Math.floor(TOP / 180), re = new Float32Array(many + 1), im = new Float32Array(many + 1), dr = new Float32Array(many + 1), di = new Float32Array(many + 1);
  const marks = notes.map((e, i) => { const c = consonant(e.word), shift = late * (hash(seed + i * 3.3) - 0.3), at = BREATH + e.at + shift; return { ...e, at, end: BREATH + e.at + e.long + shift, c, from: at - (c?.[1] ?? 0) * 0.75, ready: at + (c?.[1] ?? 0) * 0.25 }; });
  const breaths = [0, 1, 2].map((i) => filter(rate, 'band', [1500, 2900, 4500][i], [3, 4, 3][i])), rasp = filter(rate, 'band', 5000, 1); let turn = 0, i0 = 0, slow = 0, slower = 0, loud = 0, now = 0, most = 0;
  const pose = [...THROAT.ah], air = filter(rate, 'high', 900, 0.7);
  for (let start = 0; start < n; start += STEP) {
    const t = start / rate; while (i0 < marks.length - 1 && t >= marks[i0 + 1].from) i0++;
    const e = marks[i0], before = marks[i0 - 1], joined = before && e.from - before.end < 0.14, goal = hz(e.note), c = e.c;
    // Pitch: slid into, held not quite still, and shaken once it has been held.
    slow += (say() - slow) * 0.03; slower += (say() - slower) * 0.006; const slide = ease((t - e.at + 0.045) / 0.075), from = joined ? hz(before.note) : goal * 2 ** (-(1.2 + power) / 12), held = t - e.at, shake = clamp((held - 0.24) / 0.35, 0, 1) * (e.long > 0.42 ? 1 : 0.15) * 32 * Math.sin(TAU * (5.5 + 0.35 * slower * 4) * held), over = joined ? 14 * Math.sign(goal - from) * Math.exp(-(((held - 0.06) / 0.04) ** 2)) : 0;
    const f = from * (goal / from) ** slide * 2 ** ((cents + shake + over + slow * 22 + slower * 30) / 1200);
    // The throat: to the consonant, and out of it to the vowel.
    const target = THROAT[e.sound] ?? THROAT.ah, pull = c && c[0] && t < e.ready ? c[0] : null, quick = pull ? 0.22 : t - e.ready < 0.07 ? 0.075 : 0.05; for (let k = 0; k < 5; k++) pose[k] += ((pull?.[k] ?? target[k]) - pose[k]) * quick;
    const F = [Math.max(pose[0], f * 1.04), Math.max(pose[1], f * 1.04 + 240), pose[2], pose[3], pose[4], 6600], nose = e.sound === 'm' || (pull && !c[2] && c[3] < 0.6) ? 1 : 0;
    // How loud: shut for a stop, half open for a hum, and falling off the end.
    const shut = c && t < e.at && t > e.from ? c[3] : 1, on = t < e.from ? (joined ? 1 : 0) : 1, end = t > e.end ? Math.exp(-(t - e.end) / 0.035) : 1, level = on * shut * end * (0.72 + 0.28 * ease(held / 0.12)) * (1 - 0.18 * ease((held - 0.4) / 1.5)) * (0.5 + 0.5 * e.k) * (nose ? 0.95 : 1); const was = now; now += (level - now) * (level < now ? 0.09 : 0.14);
    const count = Math.min(many, Math.floor(TOP / f)), tilt = 2300 + 3600 * power * e.k; let sum = 0; const nr = new Float32Array(many + 1), ni = new Float32Array(many + 1), all = Math.max(count, most); most = count;
    for (let h = 1; h <= count; h++) {
      const w = h * f; let r = 1, q = 0; for (let k = 0; k < 6; k++) { const o = F[k], width = [75, 95, 140, 210, 280, 500][k] * (nose ? 1.8 : 1) + f * 0.03, x = 1 - (w * w) / (o * o), y = (w * width) / (o * o), m = x * x + y * y, a = x / m, b = -y / m, s = r * a - q * b; q = r * b + q * a; r = s; }
      // (What the cords give: falling with height, faster when they sing softly.)
      const g = (1 / h ** 0.5 / Math.sqrt(1 + (w / tilt) ** 2)) * (w > TOP * 0.8 ? Math.max(0, (TOP - w) / (TOP * 0.2)) : 1); nr[h] = r * g; ni[h] = q * g; sum += (r * r + q * q) * g * g;
    }
    const even = 0.42 / Math.sqrt(sum + 1e-9); for (let h = 1; h <= all; h++) { nr[h] *= even; ni[h] *= even; dr[h] = (nr[h] - re[h]) / STEP; di[h] = (ni[h] - im[h]) / STEP; }
    for (let k = 0; k < 3; k++) breaths[k].set(F[k + 1]); const burst = c?.[2]; if (burst) rasp.set(burst[0], burst[1]);
    const inc = f / rate, stop = Math.min(STEP, n - start);
    for (let i = 0; i < stop; i++) {
      turn += inc; if (turn >= 1) turn -= 1; let s = 0; const step = turn * SIZE; let at = 0; for (let h = 1; h <= all; h++) { re[h] += dr[h]; im[h] += di[h]; at += step; const j = at & 4095; s += re[h] * sine[(j + 1024) & 4095] - im[h] * sine[j]; }
      const amp = was + ((now - was) * i) / STEP, x = say(), open = 0.35 + 0.65 * sine[Math.floor(turn * 2048)], puff = air(breaths[0](x) + breaths[1](x) * 0.8 + breaths[2](x) * 0.7);
      loud += (amp - loud) * 0.01; const tt = t + i / rate; let v = s * amp + puff * open * (0.055 + 0.05 * (1 - power)) * amp;
      if (burst && tt > e.from && tt < e.at + 0.03) { const a = tt - (e.at - burst[3]), env = a < 0 ? 0 : a < burst[3] * 0.35 ? a / (burst[3] * 0.35) : Math.exp(-(a - burst[3] * 0.35) / (burst[3] * 0.4)); v += rasp(x) * burst[2] * env * 1.5 * (0.6 + 0.4 * e.k); }
      d[start + i] = v;
    }
    re.set(nr); im.set(ni);
    // (And a breath in, before it all.)
    if (t < BREATH - 0.06) for (let i = 0; i < stop; i++) d[start + i] += breaths[1](say()) * 0.030 * Math.sin((Math.PI * t) / (BREATH - 0.06)) ** 2;
  }
  return d;
}

/** Turns between a wave and what it is made of, in place; the length is a power of two. */
function fourier(re, im, back = false) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let size = 2; size <= n; size *= 2) { const a = ((back ? 1 : -1) * TAU) / size, half = size / 2; for (let k = 0; k < half; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += size) { const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
/** A box that colors what goes through it: `shape` [[Hz, dB]...], as short a sound as can do it. `rough` dB of small unevenness, as wood and paper have. */
export function box(rate, shape, { rough = 1.5, seed = 1, size = 4096 } = {}) {
  const re = new Float64Array(size), im = new Float64Array(size), at = (f) => { if (f <= shape[0][0]) return shape[0][1]; for (let i = 1; i < shape.length; i++) if (f < shape[i][0]) { const [a, x] = shape[i - 1], [b, y] = shape[i]; return x + (y - x) * (Math.log(f / a) / Math.log(b / a)); } return shape.at(-1)[1]; };
  for (let i = 0; i <= size / 2; i++) { const f = Math.max(20, (i * rate) / size), o = Math.log2(f) * 5, k = Math.floor(o), v = at(f) + rough * 2 * ((hash(k + seed) - 0.5) * (1 - ease(o - k)) + (hash(k + 1 + seed) - 0.5) * ease(o - k)); re[i] = re[(size - i) % size] = Math.log(dB(v)); }
  fourier(re, im, true); for (let i = 1; i < size / 2; i++) { re[i] *= 2; re[size - i] = 0; } im.fill(0); fourier(re, im);
  for (let i = 0; i < size; i++) { const m = Math.exp(re[i]), p = im[i]; re[i] = m * Math.cos(p); im[i] = m * Math.sin(p); } fourier(re, im, true);
  const n = Math.floor(rate * 0.04); return Float32Array.from({ length: n }, (_, i) => re[i] * Math.min(1, (n - i) / (n * 0.3)));
}
export const BOXES = {
  guitar: [[20, -50], [70, -16], [95, -2], [125, 3], [200, 0], [400, -4], [700, -2], [1300, 0], [2300, 5], [3200, 6], [4200, 2], [5200, -9], [6500, -20], [9000, -36], [20000, -60]],
  clean: [[20, -40], [80, -6], [140, 1], [400, -2], [900, -1], [2600, 4], [4500, 3], [6500, -5], [9000, -18], [20000, -50]],
  bass: [[20, -30], [40, -3], [80, 3], [140, 1], [400, -3], [800, 1], [1800, 2], [3000, -3], [4500, -14], [9000, -36], [20000, -60]],
};
/** A room, one side of it: a few first echoes off its walls, then thousands. `die` [low, middle, high] seconds until each is gone. */
export function room(rate, { die = [1.8, 1.6, 0.8], wait = 0.015, walls = 10, near = 0.5, size = 0.02, seed = 1, side = 0 }) {
  const long = Math.max(...die), d = blank(rate, wait + long * 0.9), say = hisser(seed * 11 + side * 57), low = filter(rate, 'low', 380, 0.6), mid = filter(rate, 'band', 1300, 0.35), high = filter(rate, 'high', 3800, 0.6), top = filter(rate, 'low', 9500, 0.6), first = Math.floor(wait * rate);
  for (let i = first; i < d.length; i++) { const t = (i - first) / rate, x = say(), on = 1 - Math.exp(-t / size); d[i] = on * (low(x) * 1.3 * 10 ** ((-3 * t) / die[0]) + mid(x) * 10 ** ((-3 * t) / die[1]) + top(high(x)) * 0.55 * 10 ** ((-3 * t) / die[2])); }
  for (let k = 0; k < walls; k++) { const at = Math.floor(rate * (wait * 0.4 + size * 2.2 * ((k + hash(k + seed + side * 5)) / walls) ** 1.3)), g = near * (hash(k * 3 + side + seed) > 0.5 ? 1 : -1) * 0.8 ** k; for (let j = 0; j < 24; j++) if (at + j < d.length) d[at + j] += g * Math.exp(-j / 5); }
  let sum = 0; for (const x of d) sum += x * x; const k = 1 / Math.sqrt(sum); for (let i = 0; i < d.length; i++) d[i] *= k * Math.min(1, (d.length - i) / (rate * 0.05)); return d;
}
