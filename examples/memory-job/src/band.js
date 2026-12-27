/**
 * The band, made from nothing: a twanging guitar and a fuzz bass (plucked strings, worked out as strings), a drawbar organ through a turning speaker,
 * brass, vibes, a kit, and everything that lands in the picture. `record(rate)` plays the whole tune (tune.js) and hands back two sides of tape.
 */
import { BEAT, LENGTH } from './score.js';

const TAU = 2 * Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export function createStudio(rate, seconds = LENGTH * BEAT + 1) {
  const N = Math.ceil(seconds * rate), dt = 1 / rate;
  const track = () => [new Float32Array(N), new Float32Array(N)];
  const bus = Object.fromEntries(['drums', 'bass', 'guitar', 'organ', 'brass', 'vibes', 'blows', 'room', 'spring'].map((k) => [k, track()]));
  let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return (seed / 2147483647) * 2 - 1; };
  /** Puts `x` on a track at `t` seconds: so loud, `pan` -1 to 1, some of it `send` to the room (or the spring). */
  function lay(to, x, t, level = 1, pan = 0, send = 0, by = 'room') {
    const at = Math.round(t * rate), l = level * Math.cos((pan + 1) * Math.PI / 4) * 1.2, r = level * Math.sin((pan + 1) * Math.PI / 4) * 1.2, [L, R] = bus[to], [A, B] = bus[by];
    for (let i = Math.max(0, -at), n = Math.min(x.length, N - at); i < n; i++) { L[at + i] += x[i] * l; R[at + i] += x[i] * r; if (send) { A[at + i] += x[i] * l * send; B[at + i] += x[i] * r * send; } }
  }
  /** A filter: 'low', 'high' or 'band', at `f` Hz; `f` may move. */
  function filter(kind, f, q = 0.7) { let lo = 0, ba = 0; return (x, at = f) => { const g = Math.tan(Math.PI * clamp(at, 10, rate * 0.45) * dt), k = 1 / q, a = 1 / (1 + g * (g + k)), v3 = x - lo, v1 = a * (ba + g * v3), v2 = lo + g * v1; ba = 2 * v1 - ba; lo = 2 * v2 - lo; return kind === 'low' ? v2 : kind === 'band' ? v1 * k : x - k * v1 - v2; }; }
  const drawn = (long, fn) => { const x = new Float32Array(Math.ceil(long * rate)); for (let i = 0; i < x.length; i++) x[i] = fn(i * dt, i); return x; };

  /**
   * A string, plucked: note `n` for `long` seconds. `bright` 0 to 1, `ring` how long it takes to die (seconds), `slide` semitones it comes from, `shake` the
   * depth of the vibrato (semitones), `mute` with the heel of the hand on it, `again` how many times a second it is picked over (tremolo).
   */
  function string(n, long, { bright = 0.6, ring = 3, slide = 0, shake = 0, mute = 0, again = 0, pick = 0.14, dip = 0 } = {}) {
    const size = Math.ceil(rate / hz(n - 14)) + 8, line = new Float32Array(size), f0 = hz(n), out = new Float32Array(Math.ceil((long + 0.12) * rate));
    const loss = Math.exp((-6.9 / f0) / (mute ? 0.16 : ring)), damp = clamp((0.35 + 0.6 * bright) * (mute ? 0.6 : 1) * (f0 / 220) ** 0.1, 0.05, 0.97), w0 = TAU * f0 * dt, lag = Math.atan2((1 - damp) * Math.sin(w0), 1 - (1 - damp) * Math.cos(w0)) / w0, burst = Math.round(rate / f0);
    let w = 0, lp = 0, hold = 0, next = 0, left = 0, nl = 0, dc = 0; const comb = Math.max(1, Math.round(burst * pick)), noise = new Float32Array(burst + comb);
    for (let i = 0; i < out.length; i++) {
      const t = i * dt;
      if (t >= next && t < long) { for (let j = 0; j < burst; j++) { nl += (rnd() - nl) * (0.25 + 0.7 * bright); noise[j] = nl; } left = burst + comb; hold = 0; next = again ? next + (1 / again) * (1 + 0.03 * rnd()) : 1e9; }
      let ex = 0; if (left) { ex = (hold < burst ? noise[hold] : 0) - (hold >= comb ? noise[hold - comb] : 0) * 0.92; hold++; left--; }
      const f = f0 * 2 ** ((slide * Math.exp(-t / 0.045) + shake * Math.sin(TAU * 5.4 * t) * clamp((t - 0.16) / 0.25) - dip * clamp((t - long * 0.35) / (long * 0.6)) ** 2) / 12), d = rate / f - lag;
      const r = w - d + size * 4, k = Math.floor(r), u = r - k, y = line[k % size] * (1 - u) + line[(k + 1) % size] * u; lp += (y - lp) * damp;
      const stop = t > long ? Math.exp(-(t - long) / 0.02) : 1; line[w % size] = lp * loss * (t > long ? 0.985 : 1) + ex * (again ? 0.55 : 1); w = (w + 1) % size;
      dc += (y - dc) * 0.002; out[i] = (y - dc) * stop;
    }
    return out;
  }
  const drive = (x, by, mix = 1) => { for (let i = 0; i < x.length; i++) x[i] = x[i] * (1 - mix) + (Math.tanh(x[i] * by + 0.12) - Math.tanh(0.12)) * mix; return x; };
  const through = (x, ...fs) => { for (let i = 0; i < x.length; i++) for (const f of fs) x[i] = f(x[i]); return x; };

  /** Cymbals are slow to make: six of each are made, and they take turns, so that no two in a row are the same. */
  const made = new Map(), turns = (name, fn) => { const m = made.get(name) ?? { all: [], next: 0 }; made.set(name, m); const i = m.next++ % 6; return (m.all[i] ??= fn()); };

  const S = { rate, bus, lay, rnd, drawn, filter,
    guitar(t, n, long, k = 1, o = {}) { const x = drive(string(n, long, { bright: 0.82, ring: 3.4, ...o }), 1.7, 0.55); through(x, filter('high', 110), filter('low', 5600)); lay('guitar', x, t, 0.5 * k, o.pan ?? -0.22, o.wet ?? 0.4, 'spring'); },
    bass(t, n, long, k = 1, { fuzz = 0.5, ...o } = {}) {
      const x = string(n, long, { bright: 0.34, ring: 2.2, pick: 0.22, ...o }), sub = drawn(long + 0.05, (s) => Math.sin(TAU * hz(n) * s) * Math.min(1, s * 200) * Math.exp(-s / 0.9) * (s > long ? Math.exp(-(s - long) / 0.015) : 1)), y = x.slice(), lo = filter('low', 1700), bp = filter('high', 160);
      for (let i = 0; i < y.length; i++) y[i] = bp(lo(Math.tanh(9 * x[i]))) * 0.34 * fuzz; lay('bass', x, t, 0.5 * k); lay('bass', y, t, k); lay('bass', sub, t, 0.42 * k);
    },
    /** Nine bars drawn, and a click as each key goes down. */
    organ(t, notes, long, k = 1, { bars = [8, 8, 8, 2, 0, 0, 1, 0, 3], pan = 0.25, fast = true, swell = 0 } = {}) {
      const of = [0.5, 1.5, 1, 2, 3, 4, 5, 6, 8], ph = notes.map(() => of.map(() => Math.abs(rnd())));
      const x = drawn(long + 0.03, (s) => { let v = 0; notes.forEach((n, j) => { const f = hz(n); of.forEach((m, b) => { if (bars[b] && f * m < 7000) v += Math.sin(TAU * (f * m * s + ph[j][b])) * bars[b] / 8; }); v += 0.9 * Math.sin(TAU * f * 3 * s) * Math.exp(-s / 0.09); }); return (v / 3.2 + 0.5 * rnd() * Math.exp(-s / 0.0025)) * Math.min(1, s * 350) * (s > long ? 1 - (s - long) / 0.03 : 1) * (swell ? clamp(s / swell) ** 1.4 : 1); });
      const y = drive(x, 0.9, 0.7), turn = fast ? 6.7 : 0.9, L = new Float32Array(y.length), R = new Float32Array(y.length);
      for (let i = 0; i < y.length; i++) { const a = TAU * turn * (t + i * dt), at = (p) => { const d = (0.0009 + 0.00055 * Math.sin(a + p)) * rate, q = i - d, w = Math.floor(q); return w < 0 ? 0 : y[w] + (y[w + 1] - y[w]) * (q - w); }; L[i] = at(0) * (0.72 + 0.28 * Math.cos(a)); R[i] = at(2) * (0.72 + 0.28 * Math.cos(a + 2)); }
      lay('organ', L, t, 0.2 * k, clamp(pan - 0.6, -1, 1), 0.25); lay('organ', R, t, 0.2 * k, clamp(pan + 0.6, -1, 1), 0.25);
    },
    /** Three to a part, a little flat as they start. */
    brass(t, notes, long, k = 1, { fall = 0, soft = 0, pan = 0.15 } = {}) {
      notes.forEach((n, j) => {
        const f = hz(n), ph = [0, 0.31, 0.67], de = [-0.006, 0.001, 0.007], lo = filter('low', 1000, 0.9), l2 = filter('low', 1000), fo = filter('band', 1150, 1.1), hi = filter('high', 130), late = 0.006 * j;
        const x = drawn(long + 0.12, (s) => { const u = s - late; if (u < 0) return 0; const a = soft ? clamp(u / soft) : clamp(u / 0.022), env = a * (u > long ? Math.exp(-(u - long) / 0.03) : 0.72 + 0.28 * Math.exp(-u / 0.11)), b = f * 2 ** ((-0.9 * Math.exp(-u / 0.022) - fall * clamp((u - long * 0.5) / (long * 0.6)) ** 1.5 + 0.12 * Math.sin(TAU * 5.1 * u) * clamp((u - 0.25) / 0.3)) / 12); let v = 0;
          for (let i = 0; i < 3; i++) { ph[i] = (ph[i] + b * (1 + de[i]) * dt) % 1; const p = ph[i], inc = b * dt; let w = 2 * p - 1; if (p < inc) { const q = p / inc; w -= q + q - q * q - 1; } else if (p > 1 - inc) { const q = (p - 1) / inc; w -= q * q + q + q + 1; } v += w; }
          const open = f * 1.2 + 3600 * env ** 2 * (0.55 + 0.45 * Math.exp(-u / 0.13)) * (soft ? 0.5 : 1), y = l2(lo(v * 0.33, open), open); return hi(Math.tanh(1.5 * (y + 0.7 * fo(y)))) * env; });
        lay('brass', x, t, 0.2 * k, clamp(pan + (j - (notes.length - 1) / 2) * 0.28, -0.8, 0.8), 0.42);
      });
    },
    vibes(t, n, k = 1, { long = 1.6, pan = 0.35, trem = 5.2 } = {}) { const f = hz(n); lay('vibes', drawn(long, (s) => (Math.sin(TAU * f * s) * Math.exp(-s / (long * 0.36)) + 0.32 * Math.sin(TAU * f * 3.98 * s) * Math.exp(-s / 0.14) + 0.14 * Math.sin(TAU * f * 9.7 * s) * Math.exp(-s / 0.03)) * (0.8 + 0.2 * Math.sin(TAU * trem * s)) * Math.min(1, s * 900) * Math.min(1, (long - s) * 20)), t, 0.3 * k, pan, 0.5); },

    kick(t, k = 1) { let p = 0; lay('drums', drawn(0.34, (s) => { p += (47 + 130 * Math.exp(-s / 0.016) + 26 * Math.exp(-s / 0.07)) * dt; return Math.tanh(1.7 * Math.sin(TAU * p) * Math.exp(-s / 0.11)) + 0.4 * rnd() * Math.exp(-s / 0.0022); }), t, 0.86 * k, 0, 0.05); },
    snare(t, k = 1, { tight = 1 } = {}) { const b = filter('band', 3300, 0.5), h = filter('high', 1300), c = filter('band', 900, 0.8); lay('drums', drawn(0.32, (s) => { const n = rnd(); return Math.tanh(1.3 * (0.62 * Math.sin(TAU * (192 + 50 * Math.exp(-s / 0.012)) * s) * Math.exp(-s / 0.05) + 0.34 * Math.sin(TAU * 331 * s) * Math.exp(-s / 0.034) + (0.95 * h(b(n)) + 0.25 * c(n)) * (0.75 * Math.exp(-s / (0.05 * tight)) + 0.35 * Math.exp(-s / (0.13 * tight))))) * Math.min(1, s * 3000); }), t, 0.72 * k, 0.06, 0.3 * k); },
    hat(t, k = 1, open = 0) { lay('drums', turns(`hat ${open} ${k > 0.6}`, () => { const h = filter('high', 7200), h2 = filter('high', 6000); const fs = [2.0, 3.0, 4.16, 5.43, 6.79, 8.21].map((m) => m * 540); return drawn(open ? 0.32 : 0.07, (s) => { let v = 0; for (const f of fs) v += (f * s) % 1 < 0.5 ? 1 : -1; return h2(h(v * 0.13 + 0.6 * rnd())) * Math.exp(-s / (open ? 0.11 : k > 0.6 ? 0.03 : 0.025)); }); }), t, 0.36 * k, -0.35, 0.05); },
    ride(t, k = 1, bell = 0) { lay('drums', turns(`ride ${bell}`, () => { const h = filter('high', 3400), fs = [1, 1.483, 1.932, 2.546, 2.63, 3.39, 4.12].map((m) => m * 1187); return drawn(0.9, (s) => { let v = 0; fs.forEach((f, i) => { v += Math.sin(TAU * f * s + 2.4 * Math.sin(TAU * f * 1.41 * s)) * (i < 2 ? 0.4 + bell : 0.5); }); return h(v * 0.13 * (0.7 * Math.exp(-s / 0.05) + 0.4 * Math.exp(-s / 0.3)) + 0.4 * rnd() * Math.exp(-s / 0.012)); }); }), t, 0.34 * k, 0.42, 0.08); },
    crash(t, k = 1, long = 1.9) { const h = filter('high', 2600), b = filter('band', 6400, 0.4), fs = [1, 1.34, 1.71, 2.21, 2.87, 3.43, 4.61, 5.37].map((m) => m * 811); lay('drums', drawn(long, (s) => { let v = 0; for (const f of fs) v += Math.sin(TAU * f * s + 3 * Math.sin(TAU * f * 1.73 * s)); const n = rnd(); return h(0.08 * v + 0.5 * n + 0.9 * b(n)) * (0.55 * Math.exp(-s / 0.09) + 0.5 * Math.exp(-s / (long * 0.27))) * Math.min(1, (long - s) * 12); }), t, 0.4 * k, -0.15, 0.15); },
    tom(t, n, k = 1, pan = 0) { let p = 0; const b = filter('low', 1500); lay('drums', drawn(0.5, (s) => { p += hz(n) * (1 + 0.55 * Math.exp(-s / 0.028)) * dt; return Math.sin(TAU * p) * Math.exp(-s / 0.14) + 0.3 * b(rnd()) * Math.exp(-s / 0.03); }), t, 0.68 * k, pan, 0.25); },
    snap(t, k = 1) { const b = filter('band', 2100, 2.4), h = filter('high', 900); lay('drums', drawn(0.12, (s) => h(b(rnd())) * (Math.exp(-(((s - 0.004) / 0.003) ** 2)) + 0.8 * Math.exp(-(((s - 0.013) / 0.004) ** 2)) + 0.35 * Math.exp(-s / 0.02)) * 2.4), t, 0.6 * k, 0.2, 0.9); },
    brush(t, k = 1, long = 0.2) { const b = filter('band', 4200, 0.5); lay('drums', drawn(long, (s) => b(rnd()) * Math.sin(Math.PI * clamp(s / long)) ** 1.5), t, 0.28 * k, 0.1, 0.12); },
    /** A jawbone, more or less. */
    rattle(t, k = 1) { const b = filter('band', 2650, 5), c = filter('band', 1200, 3); let next = 0.02, hit = 0; lay('drums', drawn(1.5, (s) => { if (s >= next) { hit = 1; next += 0.036 * (1 + 0.02 * rnd()) + 0.004 * s; } hit *= 0.9925; const e = rnd() * hit * hit; return (b(e) * 1.5 + c(e) * 0.7) * Math.exp(-s / 0.5) + 1.4 * c(rnd()) * Math.exp(-s / 0.008); }), t, 0.75 * k, 0.5, 0.5); },
    timp(t, n, k = 1, long = 1.4) { const f = hz(n), b = filter('low', 500); lay('drums', drawn(long, (s) => ((Math.sin(TAU * f * s) + 0.55 * Math.sin(TAU * f * 1.5 * s) * Math.exp(-s / 0.3) + 0.35 * Math.sin(TAU * f * 1.98 * s) * Math.exp(-s / 0.2)) * Math.exp(-s / (long * 0.3)) + b(rnd()) * Math.exp(-s / 0.02)) * Math.min(1, (long - s) * 15)), t, 0.5 * k, -0.2, 0.4); },
    tick(t, k = 1, f = 1900) { lay('drums', drawn(0.06, (s) => (Math.sin(TAU * f * s) + 0.6 * Math.sin(TAU * f * 1.51 * s)) * Math.exp(-s / 0.009)), t, 0.4 * k, -0.1, 0.7); },

    // ——— What lands.
    whoosh(t, k = 1, { long = 0.2, from = 500, to = 2600, pan = 0, over = 0.05 } = {}) { const b = filter('band', 900, 1.1); lay('blows', drawn(long + over, (s) => { const u = s < long ? (s / long) ** 2.4 : Math.exp(-(s - long) / (over * 0.4)); return b(rnd(), from + (to - from) * clamp(s / long) ** 2) * u; }), t - long, 0.8 * k, pan, 0.12); },
    /** Knuckles, a coat, and a sheet of paper torn across. */
    smack(t, k = 1, { low = 58, pan = 0 } = {}) { let p = 0; const b = filter('band', 1250, 0.7), h = filter('high', 2400), l = filter('low', 420); lay('blows', drawn(0.42, (s) => { p += (low + 120 * Math.exp(-s / 0.018)) * dt; const n = rnd(); return Math.tanh(1.8 * (0.95 * Math.sin(TAU * p) * Math.exp(-s / 0.09) + 1.5 * b(n) * Math.exp(-s / 0.022) + 1.2 * l(n) * Math.exp(-s / 0.05) + 0.5 * h(n) * (Math.exp(-s / 0.004) + 0.4 * Math.exp(-(((s - 0.03) / 0.018) ** 2))))); }), t, 0.8 * k, pan, 0.22); },
    boom(t, k = 1, long = 1.8) { let p = 0; const l = filter('low', 240); lay('blows', drawn(long, (s) => { p += (31 + 70 * Math.exp(-s / 0.07)) * dt; return Math.tanh(1.5 * (Math.sin(TAU * p) * Math.exp(-s / (long * 0.26)) + 1.1 * l(rnd()) * Math.exp(-s / 0.16))) * Math.min(1, (long - s) * 9); }), t, 0.85 * k, 0, 0.28); },
    clack(t, k = 1, { f = 1500, pan = 0, ring = 0.02 } = {}) { const h = filter('high', 700); lay('blows', drawn(0.05 + ring * 6, (s) => h(Math.sin(TAU * f * s) * Math.exp(-s / ring) + 0.7 * Math.sin(TAU * f * 2.37 * s) * Math.exp(-s / (ring * 0.6)) + 0.5 * Math.sin(TAU * f * 3.61 * s) * Math.exp(-s / (ring * 0.4)) + 0.8 * rnd() * Math.exp(-s / 0.0016))), t, 0.4 * k, pan, 0.3); },
    /** A rising breath, cut off dead at `t`. */
    breath(t, long, k = 1, { to = 5200 } = {}) { const b = filter('band', 400, 0.8); lay('blows', drawn(long, (s) => b(rnd(), 250 + to * (s / long) ** 3) * (s / long) ** 3), t - long, 0.8 * k, 0, 0.1); },
  };

  /** A room: eight echoes fed to one another. */
  function room([L, R], [toL, toR], { long = 1.3, dark = 0.42, level = 1 } = {}) {
    const len = [1031, 1327, 1523, 1801, 2053, 2311, 2689, 2963].map((n) => Math.round((n * rate) / 44100)), lines = len.map((n) => new Float32Array(n)), lp = new Float32Array(8), g = len.map((n) => 10 ** ((-3 * n) / rate / long)), pre = Math.round(0.012 * rate), y = new Float32Array(8);
    for (let i = 0; i < N; i++) { const a = i >= pre ? L[i - pre] : 0, b = i >= pre ? R[i - pre] : 0; let sum = 0; for (let j = 0; j < 8; j++) { y[j] = lines[j][i % len[j]]; lp[j] += (y[j] - lp[j]) * (1 - dark); sum += lp[j] * g[j]; } sum *= 0.25; for (let j = 0; j < 8; j++) lines[j][i % len[j]] = lp[j] * g[j] - sum + (j & 1 ? b : a); toL[i] += level * 0.36 * (y[0] - y[2] + y[4] - y[6]); toR[i] += level * 0.36 * (y[1] - y[3] + y[5] - y[7]); }
  }
  /** The spring in a guitar amplifier: echoes whose high notes come late, so that they drip. */
  function spring([L, R], [toL, toR], level = 1) {
    for (const [side, ms, a, inn, out] of [[0, 41, 0.62, L, toL], [1, 47, 0.6, R, toR]]) { void side; const M = 44, st = new Float32Array(M), d = Math.round((ms / 1000) * rate), line = new Float32Array(d), lo = filter('low', 3900), hi = filter('high', 180); for (let i = 0; i < N; i++) { let x = hi(lo(inn[i] + 0.62 * line[i % d])); for (let j = 0; j < M; j++) { const y = -a * x + st[j]; st[j] = x + a * y; x = y; } line[i % d] = x; out[i] += x * level; } }
  }
  /** Evens a track out: over `limit` it is held down. */
  function hold([L, R], limit, ratio, attack = 0.004, release = 0.12, gain = 1) { let e = 0; const a = Math.exp(-dt / attack), r = Math.exp(-dt / release); for (let i = 0; i < N; i++) { const x = Math.max(Math.abs(L[i]), Math.abs(R[i])); e = x > e ? a * e + (1 - a) * x : r * e + (1 - r) * x; const g = (e > limit ? (e / limit) ** (1 / ratio - 1) : 1) * gain; L[i] *= g; R[i] *= g; } }

  /** `forget` { from, to } (seconds): the stretch over which the music itself is losing its memory. */
  S.finish = ({ forget, duck = [] } = {}) => {
    hold(bus.drums, 0.42, 3, 0.006, 0.09, 1.25); hold(bus.bass, 0.3, 4, 0.005, 0.12, 1.1); hold(bus.guitar, 0.3, 2.5, 0.008, 0.16, 1.15); hold(bus.brass, 0.4, 2.5);
    const mix = track(), [L, R] = mix; spring(bus.spring, bus.guitar, 0.55);
    for (const [k, v] of Object.entries({ drums: 1, bass: 0.8, guitar: 1.45, organ: 1.4, brass: 1.4, vibes: 1.3 })) for (let i = 0; i < N; i++) { L[i] += bus[k][0][i] * v; R[i] += bus[k][1][i] * v; }
    if (forget) { const a = Math.round(forget.from * rate), b = Math.round(forget.to * rate); let l = 0, r = 0, c = 0; for (let i = a; i < b && i < N; i++) { const u = (i - a) / (b - a), step = 1 + Math.floor(20 * u ** 1.5), bits = 2 ** (11 - 6.5 * u); if (c-- <= 0) { l = Math.round(L[i] * bits) / bits; r = Math.round(R[i] * bits) / bits; c = step - 1; } const w = clamp(u * 5); L[i] += (l - L[i]) * w; R[i] += (r - R[i]) * w; } }
    // The band gets out of the way of the biggest blows.
    for (const [t, k, tau] of duck) for (let i = Math.round(t * rate), n = Math.min(N, i + Math.round(tau * 6 * rate)), i0 = i; i < n; i++) { const g = 1 - k * Math.exp(-(i - i0) / rate / tau); L[i] *= g; R[i] *= g; }
    room(bus.room, mix, { long: 1.25, level: 0.5 });
    for (let i = 0; i < N; i++) { L[i] += bus.blows[0][i] * 0.9; R[i] += bus.blows[1][i] * 0.9; }
    // Glue, then the ceiling: a limiter that sees a little ahead.
    for (let i = 0; i < N; i++) { L[i] *= 0.62; R[i] *= 0.62; } hold(mix, 0.5, 1.6, 0.02, 0.2, 1); const f = [filter('high', 38), filter('high', 38)]; for (let i = 0; i < N; i++) { L[i] = f[0](L[i]); R[i] = f[1](R[i]); }
    const ahead = Math.round(0.003 * rate), top = 0.84; let g = 1; const back = Math.exp(-dt / 0.09), peak = new Float32Array(N); for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * 0.9) * 1.12; R[i] = Math.tanh(R[i] * 0.9) * 1.12; peak[i] = Math.max(Math.abs(L[i]), Math.abs(R[i])); }
    const need = new Float32Array(N).fill(1); for (let i = 0; i < N; i++) if (peak[i] > top) { const v = top / peak[i]; for (let j = Math.max(0, i - ahead); j <= i; j++) if (v < need[j]) need[j] = v; }
    for (let i = 0; i < N; i++) { g = need[i] < g ? g + (need[i] - g) * 0.05 : 1 - (1 - g) * back; g = Math.min(g, 1); const h = Math.min(g, peak[i] > 0 ? 0.92 / peak[i] : 1); L[i] *= h; R[i] *= h; }
    return mix;
  };
  return S;
}
