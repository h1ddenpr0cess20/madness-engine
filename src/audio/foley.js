/**
 * What things sound like when they are struck, dropped, trodden on, broken or blown up, worked out from what they are made of and never recorded. Plain numbers
 * in, Float32Arrays out, the same every time for the same `seed`. A game mostly asks `createAudio()` for them (`audio.hit('oak', { hard: 0.8 })`), which keeps
 * a few takes of each so that no two blows in a row are the same one.
 */
import { blank, filter, finish, hash, hisser, modes } from './synth.js';

const mix = (a, b, k) => a + (b - a) * k;
/** Rings `list` [[Hz, how strong, seconds to die]] into `d`: as `modes`, but at one pitch, and so many times cheaper. */
function chime(d, rate, list) {
  for (const [f, a, tau] of list) {
    const w = (2 * Math.PI * f) / rate, r = Math.exp(-1 / (rate * tau)), c = 2 * r * Math.cos(w), e = r * r, n = Math.min(d.length, Math.ceil(rate * tau * Math.log(Math.max(1.01, Math.abs(a) * 1e4)))); let y1 = 0, y2 = -a * Math.sin(w) / r;
    for (let i = 0; i < n; i++) { d[i] += y1; const y = c * y1 - e * y2; y2 = y1; y1 = y; }
  }
}
const BAR = [1, 2.756, 5.404, 8.933, 13.34, 18.64];
const PLATE = [1, 1.52, 1.95, 2.44, 2.97, 3.41, 4.08, 4.62, 5.35, 6.02, 6.88, 7.71, 8.63, 9.7];
const SHELL = [1, 2.32, 4.25, 6.63, 9.38, 12.22, 15.4];

/**
 * What a thing is made of: `f` where a piece a meter across rings, [Hz]; `tones` how its overtones lie; `ring` seconds its lowest takes to die and `loss` how much
 * sooner the high ones do; `body` how loud it rings against `grit`, the noise of the two surfaces, which is centered on `hiss` Hz and is gone in `dry` seconds;
 * `soft` milliseconds the two are in touch when they meet gently.
 */
export const MATERIALS = Object.freeze({
  oak: { f: 210, tones: BAR, ring: 0.10, loss: 0.75, body: 1, grit: 0.35, hiss: 1900, dry: 0.012, soft: 2.2 },
  pine: { f: 290, tones: BAR, ring: 0.14, loss: 0.6, body: 1, grit: 0.28, hiss: 2600, dry: 0.010, soft: 1.8 },
  hollow: { f: 130, tones: [1, 1.7, 2.6, 4.1, 5.9], ring: 0.16, loss: 0.7, body: 1, grit: 0.2, hiss: 1300, dry: 0.014, soft: 2.6 },
  steel: { f: 420, tones: PLATE, ring: 1.5, loss: 0.45, body: 1, grit: 0.16, hiss: 5200, dry: 0.006, soft: 0.28 },
  sheet: { f: 95, tones: PLATE, ring: 0.7, loss: 0.3, body: 1, grit: 0.4, hiss: 3800, dry: 0.03, soft: 0.9 },
  brass: { f: 620, tones: SHELL, ring: 2.2, loss: 0.5, body: 1, grit: 0.08, hiss: 6000, dry: 0.004, soft: 0.2 },
  glass: { f: 900, tones: SHELL, ring: 0.55, loss: 0.5, body: 1, grit: 0.12, hiss: 7000, dry: 0.004, soft: 0.12 },
  ceramic: { f: 740, tones: SHELL, ring: 0.22, loss: 0.5, body: 1, grit: 0.2, hiss: 5200, dry: 0.006, soft: 0.2 },
  stone: { f: 520, tones: PLATE, ring: 0.035, loss: 0.5, body: 0.9, grit: 0.7, hiss: 3400, dry: 0.012, soft: 0.35 },
  concrete: { f: 180, tones: BAR, ring: 0.04, loss: 0.6, body: 0.9, grit: 0.7, hiss: 2400, dry: 0.018, soft: 0.9 },
  plastic: { f: 380, tones: [1, 1.9, 3.1, 4.8, 6.9], ring: 0.05, loss: 0.7, body: 1, grit: 0.3, hiss: 3200, dry: 0.008, soft: 1.2 },
  rubber: { f: 85, tones: [1, 1.8, 2.7], ring: 0.07, loss: 1.2, body: 1, grit: 0.12, hiss: 900, dry: 0.02, soft: 7 },
  leather: { f: 105, tones: [1, 1.6, 2.4, 3.3], ring: 0.05, loss: 1, body: 1, grit: 0.55, hiss: 1500, dry: 0.022, soft: 3.2 },
  body: { f: 68, tones: [1, 1.55, 2.3, 3.2], ring: 0.075, loss: 1.1, body: 1, grit: 0.5, hiss: 1100, dry: 0.026, soft: 4.5 },
  dirt: { f: 72, tones: [1, 1.7], ring: 0.04, loss: 1, body: 0.8, grit: 0.9, hiss: 700, dry: 0.045, soft: 5 },
  grass: { f: 80, tones: [1, 1.7], ring: 0.03, loss: 1, body: 0.45, grit: 0.8, hiss: 2700, dry: 0.07, soft: 6 },
  gravel: { f: 110, tones: [1, 1.7], ring: 0.03, loss: 1, body: 0.4, grit: 1, hiss: 2900, dry: 0.09, soft: 2, grains: 26 },
  snow: { f: 70, tones: [1, 1.6], ring: 0.03, loss: 1, body: 0.4, grit: 1, hiss: 1700, dry: 0.10, soft: 6, grains: 40 },
  carpet: { f: 62, tones: [1, 1.6], ring: 0.045, loss: 1.2, body: 1, grit: 0.35, hiss: 800, dry: 0.03, soft: 8 },
  water: { f: 160, tones: [1, 1.4, 1.9], ring: 0.06, loss: 0.8, body: 0.35, grit: 1, hiss: 1500, dry: 0.16, soft: 4, bubbles: 14 },
});

/** One blow on a piece of `material`, `size` meters across, `hard` 0 to 1. A harder blow is a shorter one, and so a brighter one, as well as a louder one. */
export function impact(rate, { material = 'oak', size = 0.5, hard = 0.7, seed = 1 } = {}) {
  const m = MATERIALS[material] ?? MATERIALS.oak, big = Math.max(0.03, size), scale = big ** -0.62, touch = (m.soft * mix(1.6, 0.45, hard) * big ** 0.2) / 1000;
  const f0 = m.f * scale * mix(0.97, 1.03, hash(seed * 2.3)), ring = m.ring * big ** 0.35, seconds = Math.min(4, Math.max(0.12, ring * 5, m.dry * 7) + 0.05), d = blank(rate, seconds), say = hisser(seed + 5);
  // Each overtone as strong as the blow leaves it: where the thing is struck decides which, and how long the two were in touch how high they go.
  const list = [];
  m.tones.forEach((r, i) => {
    const f = f0 * r * mix(0.99, 1.01, hash(seed + i * 7.7)); if (f > rate * 0.44) return;
    const struck = 0.35 + 0.65 * Math.abs(Math.sin((i + 1) * Math.PI * mix(0.21, 0.47, hash(seed * 1.9)))), a = (struck * m.body) / (1 + (f * touch * 1.3) ** 2) / (1 + i * 0.18), tau = ring / r ** m.loss;
    list.push([f, a, tau], [f * mix(1.002, 1.006, hash(seed + i)), a * 0.35, tau * 0.7]);
  });
  chime(d, rate, list);
  const near = filter(rate, 'band', Math.min(rate * 0.4, m.hiss * mix(0.7, 1.25, hard)), 0.6), wide = filter(rate, 'low', Math.min(rate * 0.44, 1200 + 11000 * hard), 0.6), rise = Math.max(0.0002, touch * 0.5);
  for (let i = 0; i < d.length; i++) { const t = i / rate; d[i] = d[i] * (1 - Math.exp(-t / (touch * 0.4))) + wide(near(say())) * 2.2 * m.grit * mix(0.6, 1, hard) * (1 - Math.exp(-t / rise)) * Math.exp(-t / (m.dry * mix(0.8, 1.2, hash(seed * 3.1)))); }
  // Loose stuff goes on settling: each grain a tick of its own.
  for (let g = 0; g < (m.grains ?? 0); g++) {
    const at = Math.floor(rate * m.dry * 2.6 * hash(g * 3.3 + seed) ** 1.7), tick = filter(rate, 'band', m.hiss * mix(0.6, 1.9, hash(g + seed * 1.3)), 2.5), a = 1.1 * hash(g * 5.1 + seed) ** 2;
    for (let i = 0; i < rate * 0.006 && at + i < d.length; i++) d[at + i] += tick(i < rate * 0.0004 ? 4 : say() * 0.4) * a * Math.exp(-i / (rate * 0.0013));
  }
  // And water closes over: bubbles, each rising in pitch as it nears the top.
  for (let b = 0; b < (m.bubbles ?? 0); b++) {
    const at = Math.floor(rate * (0.02 + 0.24 * hash(b * 2.1 + seed))), f = mix(380, 2100, hash(b * 4.7 + seed) ** 2) * scale ** 0.5, long = 0.012 + 0.03 * hash(b + seed * 2); let p = 0;
    for (let i = 0; i < rate * long * 5 && at + i < d.length; i++) { const t = i / rate; p += (2 * Math.PI * f * (1 + t * 9)) / rate; d[at + i] += Math.sin(p) * 0.28 * Math.min(1, t * 900) * Math.exp(-t / long); }
  }
  return finish(d, 1, rate * 0.02);
}

/** A footstep on `material`: the heel, and the ball of the foot after it, sooner and harder the faster it is taken. `weight` 1 is a grown person in shoes. */
export function footstep(rate, { material = 'concrete', hard = 0.5, weight = 1, seed = 1 } = {}) {
  const gap = mix(0.085, 0.030, hard), d = blank(rate, 0.5), size = 0.55 * weight, add = (from, at, level) => { const o = Math.floor(at * rate); for (let i = 0; i < from.length && o + i < d.length; i++) d[o + i] += from[i] * level; };
  add(impact(rate, { material, size, hard: mix(0.25, 0.8, hard), seed }), 0, 1); add(impact(rate, { material, size: size * 0.7, hard: mix(0.1, 0.55, hard), seed: seed + 31 }), gap * mix(0.85, 1.15, hash(seed)), 0.45);
  // (The leg behind it, which no floor hides.)
  modes(d, rate, [[74, 0.30, 0.030], [118, 0.12, 0.018]], 0.3, 0.012); const say = hisser(seed + 3), sole = filter(rate, 'band', 3300, 0.8);
  for (let i = 0; i < d.length; i++) { const t = i / rate; d[i] += sole(say()) * 0.10 * Math.exp(-(((t - gap * 0.6) / (gap * 0.5)) ** 2)); }
  return finish(d, 1, rate * 0.05);
}

/** Broken to pieces: the blow that does it, and `pieces` falling after it over `spread` seconds, the small ones last and highest. */
export function shatter(rate, { material = 'glass', size = 0.6, pieces = 46, spread = 0.9, seed = 1 } = {}) {
  const d = blank(rate, spread + 0.7), add = (from, at, level) => { const o = Math.floor(at * rate); for (let i = 0; i < from.length && o + i < d.length; i++) d[o + i] += from[i] * level; };
  add(impact(rate, { material, size, hard: 1, seed }), 0, 1); add(impact(rate, { material, size: size * 0.4, hard: 1, seed: seed + 2 }), 0.004, 0.7);
  const shards = Array.from({ length: 9 }, (_, k) => impact(rate, { material, size: size * mix(0.05, 0.3, hash(k + seed)), hard: 0.9, seed: seed + 10 + k }));
  for (let k = 0; k < pieces; k++) { const at = 0.01 + spread * hash(k * 1.7 + seed) ** 1.6; add(shards[k % 9], at, 0.42 * hash(k * 3.9 + seed) ** 1.5 * Math.exp((-at / spread) * 1.4)); }
  return finish(d, 1, rate * 0.2);
}

/**
 * Something that goes off: a crack, the push of air behind it, and the rumble it leaves. `size` 0.1 is a shot, 1 a grenade, 4 a building; `far` meters off the
 * crack goes and the rumble is what is left.
 */
export function blast(rate, { size = 1, far = 0, seed = 1 } = {}) {
  const long = 0.35 + 1.5 * size ** 0.5, d = blank(rate, Math.min(6, long * 2)), say = hisser(seed + 9), body = filter(rate, 'low', 4000, 0.6), rumble = filter(rate, 'low', 140, 0.6), crack = filter(rate, 'high', 1800, 0.6), haze = filter(rate, 'low', Math.max(500, 18000 / (1 + far / 45)), 0.6), near = 1 / (1 + far / 35);
  const push = 0.0035 * size ** 0.4, drop = 62 / size ** 0.25; let p = 0, slow = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / rate, x = say(); if (i % 32 === 0) body.set(180 + 6500 * Math.exp(-t / (0.05 * size ** 0.45)));
    p += (2 * Math.PI * drop * (1 + 1.6 * Math.exp(-t / 0.035))) / rate; slow += (say() - slow) * 0.0008;
    const front = (1 - t / push) * Math.exp(-t / push) * 1.4, churn = 0.75 + 9 * slow;
    d[i] = Math.tanh(haze(1.5 * (front + crack(x) * 0.9 * near * Math.exp(-t / 0.010) + body(x) * 2.0 * Math.exp(-t / (0.09 * size ** 0.5)) + Math.sin(p) * 0.85 * Math.exp(-t / (0.16 * size ** 0.4)) + rumble(x) * 5 * churn * (1 - Math.exp(-t / 0.05)) * Math.exp(-t / (long * 0.42)) * (0.5 + 0.5 * size ** 0.3))));
  }
  return finish(d, 1, d.length * 0.3);
}

/** Something going by fast: a bat, a blade, a car. `speed` 0 to 1 is how high and how short, `body` how much of it there is to push the air aside. */
export function whoosh(rate, { speed = 0.5, body = 0.4, seconds = mix(0.55, 0.16, speed), seed = 1 } = {}) {
  const d = blank(rate, seconds), say = hisser(seed + 17), air = filter(rate, 'band', 600, 1.4), low = filter(rate, 'low', 300, 0.7), edge = filter(rate, 'band', 3000, 2);
  const top = mix(500, 2600, speed), peak = mix(0.42, 0.6, hash(seed));
  for (let i = 0; i < d.length; i++) {
    const k = i / d.length, near = Math.exp(-(((k - peak) / 0.17) ** 2)), x = say();
    // (It comes high and leaves low.)
    if (i % 16 === 0) { const at = top * (0.45 + 0.9 * near) * (k > peak ? 0.86 : 1); air.set(at, 1.4); edge.set(at * 2.7, 2.2); }
    d[i] = (air(x) * 1.2 + low(x) * 1.6 * body + edge(x) * 0.4 * speed) * near * Math.min(1, k * 12, (1 - k) * 12);
  }
  return finish(d, 1, rate * 0.01);
}

/** The weathers and fires that go on: what `bed` can be. */
export const BEDS = Object.freeze(['rain', 'wind', 'fire', 'sea']);
/** One side (0 or 1) of `seconds` of something that goes on, whose end runs into its beginning. */
export function bed(rate, { kind = 'rain', seconds = 9, seed = 1, side = 0 } = {}) {
  const lap = Math.floor(rate * 0.8), n = Math.floor(rate * seconds), d = new Float32Array(n + lap), own = seed + side * 37, say = hisser(own + 1), at = (k) => hash(k * 1.93 + own);
  // Slow swells, the same on both sides but for a little, which go round in the time it takes.
  const swell = (t, k) => { let s = 0; for (let h = 1; h <= 3; h++) s += Math.sin(2 * Math.PI * ((h * k * t) / seconds + hash(h + seed) + side * 0.07)) / h; return 0.5 + 0.28 * s; };
  if (kind === 'rain') {
    const hiss = filter(rate, 'high', 900, 0.5), soft = filter(rate, 'low', 9000, 0.6), roof = filter(rate, 'band', 480, 0.5);
    for (let i = 0; i < d.length; i++) { const x = say(); d[i] = soft(hiss(x)) * 0.10 * (0.85 + 0.3 * swell(i / rate, 2)) + roof(x) * 0.05; }
    for (let k = 0; k < seconds * 150; k++) { const o = Math.floor(at(k) * (d.length - rate * 0.03)), f = mix(900, 6500, at(k + 0.5) ** 1.6), a = 0.35 * at(k + 0.25) ** 5 + 0.015; for (let i = 0; i < rate * 0.02; i++) d[o + i] += Math.sin((2 * Math.PI * f * i * (1 + i / (rate * 0.06))) / rate) * a * Math.min(1, i / 12) * Math.exp(-i / (rate * 0.0028)); }
  } else if (kind === 'wind') {
    const low = filter(rate, 'low', 260, 0.7), howl = filter(rate, 'band', 500, 7), thin = filter(rate, 'band', 1300, 3);
    for (let i = 0; i < d.length; i++) { const t = (i / rate) % seconds, x = say(); if (i % 64 === 0) { const s = swell(t, 2); howl.set(300 + 420 * s, 7); thin.set(700 + 1500 * s, 3); } const s = Math.max(0.05, swell(t, 2)); d[i] = low(x) * 0.9 * (0.4 + s) + howl(x) * 0.8 * s * s + thin(x) * 0.22 * s ** 3; }
  } else if (kind === 'fire') {
    const low = filter(rate, 'low', 210, 0.7), hiss = filter(rate, 'band', 2600, 0.4); let flap = 0;
    for (let i = 0; i < d.length; i++) { const x = say(); flap += (say() - flap) * 0.0012; d[i] = low(x) * (0.5 + 9 * Math.abs(flap)) + hiss(x) * 0.035; }
    for (let k = 0; k < seconds * 13; k++) { const o = Math.floor(at(k) * (d.length - rate * 0.05)), snap = filter(rate, 'band', mix(900, 5200, at(k + 0.5)), 1.3), a = 0.9 * at(k + 0.25) ** 3 + 0.05; for (let i = 0; i < rate * 0.03; i++) d[o + i] += snap(i < 9 ? 5 : say()) * a * Math.exp(-i / (rate * mix(0.0008, 0.005, at(k + 0.7)))); }
  } else {
    const low = filter(rate, 'low', 420, 0.6), foam = filter(rate, 'high', 1500, 0.5), soft = filter(rate, 'low', 7500, 0.6);
    for (let i = 0; i < d.length; i++) { const t = (i / rate) % seconds, x = say(), wave = ((t / seconds) * 2 + side * 0.03) % 1, up = wave < 0.35 ? (wave / 0.35) ** 2 : Math.exp(-(wave - 0.35) * 4.2); d[i] = low(x) * (0.25 + 0.9 * up) + soft(foam(x)) * 0.30 * up ** 1.6; }
  }
  // The end is laid over the beginning, neither getting louder nor softer.
  const out = d.slice(0, n); for (let i = 0; i < lap; i++) { const k = (i / lap) * Math.PI * 0.5; out[i] = d[i] * Math.sin(k) + d[n + i] * Math.cos(k); }
  let most = 1e-9; for (const x of out) most = Math.max(most, Math.abs(x)); for (let i = 0; i < n; i++) out[i] *= 0.9 / most; return out;
}
