/**
 * Where they are playing. Every song goes through several of these, a different few in every song and round: a stage, a sunset, a page of scribbles, the moon... All are drawn
 * with the pencils, move with the beat, and say how whoever stands in them is inked: `light` is a pale page, on which lines are dark and shadows colored.
 */
import { hash } from './montage.js';
import { lights, NIGHT } from './lights.js';
import { fill } from './pencils.js';

const TAU = 2 * Math.PI, circle = (x, y, r) => (p) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); }, box = (x, y, w, h) => (p) => p.rect(x, y, w, h), mod = (a, n) => ((a % n) + n) % n;
const flat = (g, path, color, alpha = 1) => { g.save(); g.globalAlpha *= alpha; g.fillStyle = color; g.beginPath(); path(g); g.fill(); g.restore(); };
/** Laid on flat, then gone over with the side of the lead. */
const colored = (g, path, base, over, how) => { flat(g, path, base); if (over) fill(g, path, over, how); };
const bolt = (x, y, s, turn) => (p) => { const c = Math.cos(turn) * s, n = Math.sin(turn) * s; [[0.1, -1], [-0.45, 0.12], [-0.05, 0.12], [-0.2, 1], [0.45, -0.2], [0.05, -0.2], [0.35, -1]].forEach(([a, b], i) => p[i ? 'lineTo' : 'moveTo'](x + a * c - b * n, y + a * n + b * c)); p.closePath(); };
const star = (x, y, s, turn) => (p) => { for (let i = 0; i < 10; i++) { const a = turn + (i / 10) * TAU, r = i % 2 ? s * 0.42 : s; p[i ? 'lineTo' : 'moveTo'](x + Math.sin(a) * r, y - Math.cos(a) * r); } p.closePath(); };

export const WORLDS = {
  /** The paper itself, with the lines a drawing is set out on. */
  blank: { paper: '#f6f0e0', light: true, draw(g, W, H, { frame, size }) { fill(g, box(0, 0, W, H), '#d9cdb2', { turn: -0.6, scale: size / 700, alpha: 0.28, frame: Math.floor(frame / 6), seed: 5 }); g.save(); g.strokeStyle = '#6fa3c9'; g.lineWidth = Math.max(1, size * 0.0011); g.globalAlpha = 0.45; g.beginPath(); for (let i = -9; i <= 9; i++) { g.moveTo(W / 2, H * 0.52); g.lineTo(W / 2 + i * W * 0.3, H * 1.1); } g.moveTo(0, H * 0.52); g.lineTo(W, H * 0.52); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.restore(); } },
  /** Beams in the dark. */
  stage: { paper: NIGHT, beams: true, draw() {} },
  /** A low sun behind a town, and the town going by. */
  sunset: { paper: '#2a1a4a', beams: 'loud', draw(g, W, H, { beat, frame, size, colors }) {
    ['#35205c', '#64307f', '#a63f86', '#df5b79', '#f88a5e', '#ffbd6b'].forEach((c, i, all) => colored(g, box(0, (H * 0.86 * i) / all.length, W, H * 0.86 / all.length + 2), c, all[Math.min(all.length - 1, i + 1)], { turn: 0.03, scale: size / 900, alpha: 0.8, frame, seed: 11 }));
    const x = W * 0.5 + W * 0.18 * Math.sin(beat / 23), y = H * 0.56, r = size * 0.23; colored(g, circle(x, y, r), '#ffe08a', '#ff9d6b', { turn: 0.05, scale: size / 900, alpha: 0.7, frame, seed: 12 });
    for (let i = 0; i < 6; i++) { const u = mod(i / 6 + beat / 24, 1), h = r * 0.13 * u; flat(g, box(x - r * 1.05, y + r * (u * 1.05) - h / 2, r * 2.1, h), '#e2627a', 0.95); }
    for (const [far, tone, step, high] of [[0.35, '#4b2a6e', 0.075, 0.30], [1, '#1d1433', 0.10, 0.24]]) { const w = W * step + size * 0.03, off = beat * size * 0.012 * far, first = Math.floor(off / w); for (let i = first; i <= first + Math.ceil(W / w) + 1; i++) { const q = i * 7.1 + far * 50, h = H * high * (0.35 + 0.75 * hash(q)), bx = i * w - off, by = H - h; colored(g, box(bx, by, w * 0.93, h), tone, colors[1], { turn: 1.5, scale: size / 1100, alpha: 0.20, frame, seed: 13 }); if (far === 1) for (let a = 0; a < 3; a++) for (let b = 0; b < 6; b++) if (hash(q + a * 3.1 + b * 5.7 + Math.floor(beat / 4)) < 0.42 && by + h * 0.1 + b * size * 0.035 < H) flat(g, box(bx + w * (0.14 + a * 0.26), by + h * 0.1 + b * size * 0.035, w * 0.14, size * 0.015), '#ffd98a', 0.9); } }
  } },
  /** A fairground wheel of four colors, turning behind them. */
  wheel: { paper: '#f6ead0', light: true, draw(g, W, H, { beat, frame, size, eye }) {
    const tones = ['#ffb02e', '#2b8f87', '#f6ead0', '#ef6f8e'], n = 16, far = Math.hypot(W, H), turn = beat / 26; for (let i = 0; i < n; i++) { const a = turn + (i / n) * TAU, z = turn + ((i + 1) / n) * TAU, p = (q) => { q.moveTo(...eye); q.lineTo(eye[0] + Math.cos(a) * far, eye[1] + Math.sin(a) * far); q.lineTo(eye[0] + Math.cos(z) * far, eye[1] + Math.sin(z) * far); q.closePath(); }; colored(g, p, tones[i % 4], tones[(i + 2) % 4], { turn: a, scale: size / 900, alpha: 0.4, frame: frame + i, seed: 21 }); }
  } },
  /** A moon as big as a house, and petals coming down past it. */
  moon: { paper: '#0e1a3e', draw(g, W, H, { beat, frame, size, much }) {
    fill(g, box(0, 0, W, H), '#31529a', { turn: -0.5, scale: size / 800, alpha: 0.7, frame, seed: 31 });
    for (let i = 0; i < 70; i++) flat(g, star(hash(i) * W, hash(i + 90) * H, size * 0.0035 * (0.5 + hash(i * 3) + 0.8 * Math.max(0, Math.sin(beat * 0.8 + i * 2))), i), '#f4efd8');
    const x = W * (0.5 + 0.2 * Math.sin(beat / 40 + 1)), y = H * 0.40, r = size * 0.255; for (const [k, a] of [[1.35, 0.35], [1.16, 0.5]]) fill(g, circle(x, y, r * k), '#a9b8ea', { turn: 0.4, scale: size / 900, alpha: a, frame, seed: 32 });
    colored(g, circle(x, y, r), '#f7ebc0', '#d9c48a', { turn: -0.5, scale: size / 900, alpha: 0.6, frame, seed: 33 }); for (const [a, b, c] of [[-0.35, -0.3, 0.2], [0.3, 0.1, 0.28], [-0.2, 0.45, 0.16], [0.45, -0.5, 0.11]]) fill(g, circle(x + a * r, y + b * r, c * r), '#b39d63', { turn: 0.9, scale: size / 1200, alpha: 0.6, frame, seed: 34 });
    for (let i = 0; i < 46; i++) { const v = 0.035 + 0.05 * hash(i * 5), u = mod(hash(i * 2) + beat * v, 1.1) - 0.05, px = mod(hash(i * 7) * W + Math.sin(beat * 0.4 + i) * size * 0.05 - beat * size * 0.01, W), s = size * (0.004 + 0.008 * hash(i * 9)) * (0.6 + 0.4 * much); g.save(); g.translate(px, u * H); g.rotate(beat * 0.6 + i); g.scale(1, 0.45 + 0.4 * Math.sin(beat + i)); flat(g, circle(0, 0, s), i % 3 ? '#ffb3cc' : '#fff0f4', 0.95); g.restore(); }
  } },
  /** Rings, going out from whoever it is for as long as the song lasts. */
  rings: { paper: '#f6e0ac', light: true, draw(g, W, H, { beat, frame, size, eye }) {
    const tones = ['#f6e0ac', '#e9742c', '#2b8f87', '#8a2f56', '#f3b52f'], step = size * 0.075, on = beat / 2, whole = Math.floor(on), far = Math.hypot(W, H); for (let i = Math.ceil(far / step); i >= 0; i--) { const c = tones[mod(i - whole, 5)]; colored(g, circle(eye[0], eye[1], (i + on - whole) * step), c, tones[mod(i - whole + 1, 5)], { turn: 0.6, scale: size / 900, alpha: 0.35, frame: frame + i, seed: 41 }); }
  } },
  /** One flat color, and dots that swell with the kick. */
  dots: { paper: '#ffd23f', light: true, draw(g, W, H, { beat, frame, size, colors, kick }) {
    const bar = Math.floor(beat / 4), base = colors[bar % 3], other = colors[(bar + 1) % 3]; colored(g, box(0, 0, W, H), base, '#fff4dc', { turn: -0.6, scale: size / 800, alpha: 0.55, frame, seed: 51 }); const d = size * 0.042; g.save(); g.fillStyle = other; g.beginPath(); for (let j = -1; j * d * 0.87 < H + d; j++) for (let i = -1; i * d < W + d; i++) { const x = (i + (j % 2 ? 0.5 : 0)) * d + mod(beat * 0.12, 1) * d, y = j * d * 0.87, up = 0.5 + 0.5 * Math.sin(x / W * 3 + y / H * 4 + beat * 0.35), r = d * (0.10 + 0.34 * up) * (1 + 0.28 * kick); g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.fill(); g.restore();
  } },
  /** A back street in the rain, and its signs. */
  rain: { paper: '#0b2030', beams: 'loud', draw(g, W, H, { beat, frame, size, colors, snare }) {
    fill(g, box(0, 0, W, H), '#1f5268', { turn: 1.45, scale: size / 800, alpha: 0.8, frame, seed: 61 });
    for (let i = 0; i < 11; i++) { const x = W * (i / 10) - size * 0.03, w = size * (0.03 + 0.06 * hash(i * 3)), h = size * (0.08 + 0.20 * hash(i * 5)), y = H * (0.04 + 0.46 * hash(i * 9)), c = colors[i % 3], on = hash(i + Math.floor(beat * 2) * 0.37) > 0.12 ? 0.85 + 0.15 * snare : 0.2; fill(g, box(x - w * 0.4, y - w * 0.4, w * 1.8, h + w * 0.8), c, { turn: 0.3, scale: size / 900, alpha: 0.35 * on, frame, seed: 62 }); g.save(); g.globalAlpha = on; g.strokeStyle = c; g.lineWidth = size * 0.005; g.strokeRect(x, y, w, h); g.restore(); for (let k = 0; k < 4; k++) fill(g, k % 2 ? box(x + w * 0.2, y + h * (0.12 + k * 0.21), w * 0.6, h * 0.05) : circle(x + w * 0.5, y + h * (0.16 + k * 0.21), w * 0.2), '#fff3e0', { scale: 0.6, alpha: on, heavy: 1.6, frame, seed: 63 }); }
    g.save(); g.strokeStyle = '#a9dbe8'; g.lineWidth = Math.max(1, size * 0.0014); for (let i = 0; i < 130; i++) { const v = 0.8 + hash(i), u = mod(hash(i * 2) + beat * 0.55 * v, 1), x = hash(i * 3 + Math.floor(hash(i * 2) + beat * 0.55 * v)) * W * 1.1, l = size * 0.035 * v; g.globalAlpha = 0.25 + 0.4 * hash(i * 5); g.beginPath(); g.moveTo(x, u * H * 1.1 - l); g.lineTo(x - l * 0.16, u * H * 1.1); g.stroke(); } g.restore();
  } },
  /** A floor of squares running at us, and nothing over it. */
  checker: { paper: '#241344', beams: 'loud', draw(g, W, H, { beat, frame, size, colors }) {
    const y0 = H * 0.52, deep = 13, cx = W / 2 + W * 0.12 * Math.sin(beat / 16 * TAU / 2); fill(g, box(0, 0, W, y0), colors[2], { turn: 0.02, scale: size / 800, alpha: 0.55, frame, seed: 71 }); flat(g, box(0, y0, W, H), '#0e0a1c');
    const at = (u, z) => [cx + (u * size * 0.34) / z, y0 + (size * 0.30) / z], on = mod(beat / 2, 2); for (let j = deep; j >= 0; j--) { const z0 = 0.45 + (j - on) * 0.5, z1 = z0 + 0.5; if (z1 <= 0.3) continue; const near = Math.max(0.3, z0), p = (q) => { for (let i = -14; i < 14; i++) if (mod(i + j, 2) === 0) { q.moveTo(...at(i, near)); q.lineTo(...at(i + 1, near)); q.lineTo(...at(i + 1, z1)); q.lineTo(...at(i, z1)); q.closePath(); } }; flat(g, p, colors[1], 0.85 * Math.min(1, 1.6 / z1)); fill(g, p, '#fff0d8', { turn: 0.02, scale: size / 900, alpha: 0.4 * Math.min(1, 1.6 / z1), frame, seed: 72 }); }
  } },
  /** All lines: the page a manga keeps for the moment itself. */
  speed: { paper: '#f8f4ea', light: true, draw(g, W, H, { frame, size, eye, kick, colors, beat }) {
    const far = Math.hypot(W, H); fill(g, box(0, 0, W, H), colors[Math.floor(beat / 4) % 3], { turn: 0.4, scale: size / 800, alpha: 0.5, frame, seed: 81 }); g.save(); g.fillStyle = '#17141f'; g.beginPath(); for (let i = 0; i < 150; i++) { const a = ((i + hash(i + frame * 3)) / 150) * TAU, near = size * (0.30 + 0.20 * hash(i * 3 + frame) - 0.05 * kick), w = size * 0.007 * hash(i * 5 + frame), c = Math.cos(a), s = Math.sin(a); g.moveTo(eye[0] + c * near, eye[1] + s * near); g.lineTo(eye[0] + c * far - s * w * 4, eye[1] + s * far + c * w * 4); g.lineTo(eye[0] + c * far + s * w * 4, eye[1] + s * far - c * w * 4); } g.fill(); g.restore();
  } },
  /** Up where the clouds are, on the way down. */
  sky: { paper: '#5ab8ea', light: true, draw(g, W, H, { beat, frame, size }) {
    fill(g, box(0, 0, W, H), '#c5ecfb', { turn: -0.25, scale: size / 800, alpha: 0.7, frame, seed: 91 });
    for (let i = 0; i < 9; i++) { const near = 0.4 + 0.9 * hash(i * 3), y = H * 1.25 - mod(hash(i) + beat * 0.045 * near, 1) * H * 1.6, x = W * hash(i * 7 + 0.3), r = size * 0.075 * near, puffs = (q) => { for (const [a, b, c] of [[-1.5, 0.25, 0.7], [-0.6, -0.2, 1], [0.5, -0.4, 1.15], [1.5, 0.2, 0.8], [0.4, 0.35, 0.9]]) circle(x + a * r, y + b * r, c * r)(q); }; colored(g, puffs, '#fffdf6', '#9fcbe6', { turn: 0.1, scale: size / 1000, alpha: 0.45, frame, seed: 92 }); }
  } },
  /** Bolts and stars, wall to wall, on the move. */
  paper: { paper: '#ff7ac0', light: true, draw(g, W, H, { beat, frame, size, colors, snare }) {
    const base = colors[(Math.floor(beat / 8) + 1) % 3], d = size * 0.17; colored(g, box(0, 0, W, H), base, '#fff7e8', { turn: 0.8, scale: size / 800, alpha: 0.6, frame, seed: 101 });
    for (let j = -2; j * d < H + 2 * d; j++) for (let i = -2; i * d < W + 2 * d; i++) { const x = (i + (mod(j, 2) ? 0.5 : 0)) * d + mod(beat / 8, 1) * d, y = j * d + mod(beat / 8, 1) * d * 2 - d, s = d * 0.33 * (1 + 0.18 * snare * (mod(i + j, 2) ? 1 : -1)), tilt = 0.25 * Math.sin(beat * Math.PI / 2 + i), p = mod(i + j, 2) ? bolt(x, y, s, tilt) : star(x, y, s, tilt); flat(g, p, mod(i - j, 3) ? '#fff7e8' : '#1c1830', 0.92); }
  } },
  /** Among the planets. */
  space: { paper: '#0a0820', beams: 'loud', draw(g, W, H, { beat, frame, size, colors }) {
    fill(g, box(0, 0, W, H), '#3a2470', { turn: 0.7, scale: size / 700, alpha: 0.6, frame, seed: 111 }); const cx = W / 2, cy = H / 2; g.save(); g.strokeStyle = '#fff6e0'; for (let i = 0; i < 90; i++) { const u = mod(hash(i) + beat * 0.05, 1), a = hash(i * 3) * TAU, r = size * 0.9 * u * u, l = size * 0.05 * u * u; g.globalAlpha = u; g.lineWidth = size * 0.003 * u + 0.5; g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * (r + l), cy + Math.sin(a) * (r + l)); g.stroke(); } g.restore();
    [[0.17, 0.27, 0.13, 0], [0.85, 0.36, 0.20, 1], [0.60, 0.13, 0.05, 2]].forEach(([x, y, r, c], i) => { const px = W * x + size * 0.03 * Math.sin(beat / 14 + i * 2), py = H * y, R = size * r, ring = (from, to) => { g.save(); g.translate(px, py); g.rotate(-0.35); g.scale(1, 0.28); g.lineWidth = R * 0.22; g.strokeStyle = '#ffe2b0'; g.globalAlpha = 0.9; g.beginPath(); g.arc(0, 0, R * 1.6, from, to); g.stroke(); g.restore(); }; if (i === 1) ring(Math.PI, TAU); colored(g, circle(px, py, R), colors[c], '#fff0d8', { turn: -0.35, scale: size / 900, alpha: 0.5, frame, seed: 112 }); flat(g, (q) => { q.arc(px, py, R, -0.6, 2.4); q.arc(px - R * 0.35, py - R * 0.3, R * 0.95, 2.1, -0.3, true); q.closePath(); }, '#120a2c', 0.5); if (i === 1) ring(0, Math.PI); });
  } },
};
/** Which of them a song goes through: [the first time round, the second, ...] for each part, two to a long part. */
const CAST = {
  rock: { intro: ['stage', 'space', 'checker'], verse: ['stage', 'dots', 'sky', 'stage'], build: ['speed', 'wheel'], chorus: ['wheel', 'space', 'sky', 'stage'], solo: ['checker', 'speed', 'paper', 'space'] },
  city: { intro: ['sunset', 'rain'], verse: ['sunset', 'rain', 'stage', 'sunset'], build: ['checker', 'dots'], chorus: ['paper', 'sunset', 'rings', 'space'], solo: ['rain', 'checker', 'sunset', 'moon'] },
  punk: { intro: ['speed', 'wheel'], verse: ['wheel', 'paper', 'dots', 'rain'], build: ['stage', 'checker'], chorus: ['speed', 'dots', 'wheel', 'sky'], solo: ['paper', 'wheel', 'stage', 'speed'] },
  ballad: { intro: ['moon', 'sky'], verse: ['moon', 'stage', 'rain', 'moon'], build: ['sunset', 'checker'], chorus: ['space', 'moon', 'sunset', 'sky'], solo: ['sky', 'sunset', 'moon', 'space'] },
  funk: { intro: ['rings', 'dots'], verse: ['rings', 'checker', 'dots', 'paper'], build: ['dots', 'stage'], chorus: ['paper', 'rings', 'checker', 'sunset'], solo: ['checker', 'dots', 'rings', 'space'] },
};
export const NAMES = Object.keys(WORLDS).filter((n) => n !== 'blank');
/** Where `arr` is being played at `beat`. A song somebody wrote has a cast of its own, by its seed. */
export function worldAt(arr, beat) {
  const { part, bar, bars, lap } = arr.where(beat), list = CAST[arr.song.feel][part], half = bars > 4 && bar >= bars / 2 ? 1 : 0, own = arr.song.draft ? arr.song.seed : 0;
  return list[(lap * (bars > 4 ? 2 : 1) + half + own) % list.length];
}
/** Draws `name` over the whole of a W by H page (or of whatever `g` is clipped to). `eye` is where whoever we look at is. */
export function world(g, W, H, name, { arr, beat, frame, eye, much = 1 }) {
  const w = WORLDS[name], lap = arr.where(beat).lap, tones = arr.song.lights, colors = tones.map((_, i) => tones[(i + lap) % tones.length]), quick = (kind, tau) => arr.feel((e) => e.kind === kind, beat, tau) * Math.min(1, much), loud = ['chorus', 'solo'].includes(arr.where(beat).part);
  g.fillStyle = w.paper; g.fillRect(0, 0, W, H); w.draw(g, W, H, { beat, frame, eye, colors, much, size: Math.max(W, H), kick: quick('kick', 0.12), snare: quick('snare', 0.14) });
  if (w.beams === true || (w.beams === 'loud' && loud)) lights(g, W, H, { arr, beat, frame, eye, much, bare: w.beams !== true });
}
