/**
 * What is cut into the page by the engine lathe: the fine crossing lines of a banknote. They come off whatever is struck, run behind whatever flies, and stand
 * behind the biggest things; and the number of the note, which is what he owes.
 */
import { plait, rosette } from 'madness-engine/engrave';
import { GLYPHS } from 'madness-engine/models/lettering.js';
import { GROUND, lerp, mix, clamp } from './cast.js';
import { feel, hash, owed, SECOND } from './score.js';

const TAU = 2 * Math.PI;
const round = (x, y) => (a, r) => [x + Math.cos(a) * r, y + Math.sin(a) * r];
/** Words in strokes, as a rubber stamp or a numbering machine has them; gives back how wide they came. `x` is their left end, `y` their foot. */
export function letter(g, text, x, y, size, { wide = 0.6, gap = 0.28, pen = 0.14 } = {}) {
  g.lineWidth = size * pen; g.lineJoin = 'miter'; g.lineCap = 'square'; g.beginPath(); let at = x;
  for (const c of String(text).toUpperCase()) { if (c === ' ') { at += size * 0.42; continue; } if (c === ',') { g.moveTo(at + size * 0.05, y); g.lineTo(at + size * 0.0, y + size * 0.16); at += size * 0.24; continue; } if (c === '$') { for (const [a, b, d, e] of [...GLYPHS.S, [0.5, -0.16, 0.5, 1.16]]) { g.moveTo(at + a * size * wide, y - b * size); g.lineTo(at + d * size * wide, y - e * size); } at += size * (wide + gap); continue; }
    for (const [a, b, d, e] of GLYPHS[c] ?? []) { g.moveTo(at + a * size * wide, y - b * size); g.lineTo(at + d * size * wide, y - e * size); } at += size * (wide + gap); }
  g.stroke(); return at - size * gap - x;
}
const measure = (g, ...args) => { g.save(); g.globalAlpha = 0; const w = letter(g, ...args); g.restore(); return w; };

/** PAST DUE, brought down on the page, `s` seconds ago. */
export function stamp(g, W, H, s, color, { x = 0, y = 0, text = 'PAST DUE', k = 1, turn = -0.13 } = {}) {
  if (s < -0.06) return; const u = Math.min(1, (s + 0.06) / 0.06), size = Math.min(W, H) * 0.17 * k * (W < H ? 0.66 : 1) * mix(1.9, 1, u ** 2);
  g.save(); g.translate(W * (0.5 + x / 2), H * (0.5 - y / 2)); g.rotate(turn); g.strokeStyle = color; g.globalAlpha = u ** 2;
  const w = measure(g, text, 0, 0, size); letter(g, text, -w / 2, size / 2, size); g.lineJoin = 'round'; g.lineWidth = size * 0.1; const px = size * 0.42, py = size * 0.4; g.strokeRect(-w / 2 - px, -size / 2 - py, w + 2 * px, size + 2 * py); g.lineWidth = size * 0.03; g.strokeRect(-w / 2 - px * 1.36, -size / 2 - py * 1.4, w + 2.72 * px, size + 2.8 * py);
  g.restore();
}

/** Behind everybody. */
export function drawBehind(g, W, H, p, beat, colors, unit) {
  const size = Math.min(W, H);
  if (p.rays) { const s = (beat - p.at.from) * SECOND, grown = 1 - (1 - Math.min(1, s / 0.5)) ** 3, long = Math.hypot(W, H) * 0.62; g.strokeStyle = s < 0.34 ? colors.body : colors.faint; for (let i = 0; i < 5; i++) rosette(g, round(W / 2, H * 0.55), long * grown * (0.06 + 0.19 * i), long * grown * (0.3 + 0.2 * i), { n: 18 + 6 * i, lines: 9, turn: (i % 2 ? -1 : 1) * s * 0.12, wide: 2.2 * unit }); }
  if (p.hole !== undefined) { g.strokeStyle = colors.faint; for (let i = 0; i < 6; i++) { const u = (i / 6 + p.hole * 2.4) % 1, r = Math.hypot(W, H) * 0.62 * u ** 2; rosette(g, round(W / 2, H / 2), r * 0.72, r, { n: 24, lines: 7, turn: p.hole * 3 * (i % 2 ? 1 : -1), wide: Math.max(0.6, 3.4 * u) * unit }); } }
  if (p.seal !== undefined) { const hit = feel(['shot'], beat, 0.14); g.strokeStyle = colors.lit; rosette(g, round(W / 2, H / 2), size * (0.03 + 0.02 * hit), size * (0.15 + 0.03 * hit), { n: 8, lines: 9, turn: p.seal * 2, wide: 1.8 * unit }); g.strokeStyle = colors.faint; rosette(g, round(W / 2, H / 2), size * 0.17, size * 0.5, { n: 12, lines: 12, turn: -p.seal, wide: 2 * unit }); rosette(g, round(W / 2, H / 2), size * 0.52, size * 0.86, { n: 30, lines: 10, turn: p.seal * 0.6, wide: 2 * unit }); }
}

/** Over them, whatever has landed. `to` takes a point of theirs to the page. */
export function drawMarks(g, W, H, { to, beat, lands, cast, met, touch, colors, unit, seed, amount }) {
  if (!amount) return;
  for (const e of lands) {
    const s = (beat - e.beat) * SECOND; if (s < -0.09 || s > 0.75) continue;
    if (e.kind === 'shot' && cast.aimed && s >= 0) {
      const m = to(cast.muzzle()), end = met && to(met(e));
      // Out of the barrel: a wheel of fine lines, gone in a few frames.
      if (m && s < 0.16) { const u = s / 0.16, r = Math.min(m[2] * 0.62, H * 0.42) * (0.45 + 0.55 * u ** 0.4); g.strokeStyle = colors.lit; rosette(g, round(m[0], m[1]), r * mix(0.12, 0.8, u), r, { n: 7, lines: 6, turn: seed * 1.7, wide: 2.4 * unit * (1 - 0.6 * u), sharp: 1.6 }); }
      if (m && end && s < 0.24) { const u = clamp((s - 0.04) / 0.2); g.strokeStyle = colors.lit; plait(g, lerp(m.slice(0, 2), end.slice(0, 2), u), end, Math.min(0.1 * end[2], 46 * unit), { phase: s * 30, pen: 2.2 * unit }); }
      if (end) burst(g, end, s - 0.05, e, colors, unit, seed, H);
    }
    if ((e.kind === 'blow' || e.kind === 'kick' || e.kind === 'bat') && touch) {
      const way = touch(e); if (!way) continue; const q = to(way.at(-1));
      if (s < 0.02 && s > -0.09) { const pts = way.map(to); if (pts.every(Boolean)) { g.strokeStyle = colors.lit; for (let j = -2; j <= 2; j++) { g.lineWidth = 2.4 * unit; g.beginPath(); pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = j * 0.022 * q[2] * Math.sin((Math.PI * i) / (pts.length - 1)) ** 0.7; g[i ? 'lineTo' : 'moveTo'](p[0] - ((b[1] - a[1]) / l) * w, p[1] + ((b[0] - a[0]) / l) * w); }); g.stroke(); } } }
      if (q) burst(g, q, s, e, colors, unit, seed, H);
    }
    if (e.kind === 'step' && s >= 0 && s < 0.45) ground(g, to, 4.2 + 7 * (s / 0.45) ** 0.7, 0.5, s / 0.45, colors.second, unit, 40, e.force);
    if (e.kind === 'thud' && s >= 0 && s < 0.6) ground(g, to, 0.6 + 2.6 * (s / 0.6) ** 0.6, 0.35, s / 0.6, colors.second, unit, 16, 1.4, [0, GROUND, 6.4]);
  }
}
/** Lines thrown off where something is struck, and small change. */
function burst(g, q, s, e, colors, unit, seed, H) {
  if (s < 0 || s > 0.42) return; const u = s / 0.42, r = Math.min(q[2] * 0.75, H * 0.46) * (0.35 + 0.65 * u ** 0.45) * (0.6 + 0.4 * e.force);
  if (u < 0.8) { g.strokeStyle = colors.spark; rosette(g, round(q[0], q[1]), r * mix(0.25, 0.92, u ** 0.6), r, { n: 11, lines: 5, turn: seed * 0.9 + e.beat, wide: 2.6 * unit * (1 - u) + 0.4 * unit, sharp: 1.3 }); }
  for (let i = 0; i < 9; i++) { const a = hash(i + e.beat * 5) * TAU, v = q[2] * (1.6 + 3 * hash(i * 3 + e.beat)), x = q[0] + Math.cos(a) * v * s, y = q[1] + Math.sin(a) * v * s + q[2] * 3.4 * s * s, c = Math.min(q[2] * 0.032, 26 * unit) * (0.7 + 0.6 * hash(i)), w = Math.abs(Math.cos(s * 26 + i * 2)); if (c < unit) continue; g.beginPath(); g.ellipse(x, y, c * (0.15 + 0.85 * w), c, a, 0, TAU); g.fillStyle = colors.body; g.fill(); g.lineWidth = 2.2 * unit; g.strokeStyle = colors.second; g.stroke(); if (w > 0.5 && c > 9 * unit) { g.beginPath(); g.ellipse(x, y, c * 0.62 * w, c * 0.62, a, 0, TAU); g.lineWidth = 1.4 * unit; g.stroke(); } }
}
/** A ring going out along the ground. */
function ground(g, to, r, wide, u, color, unit, n, force, c = [0, GROUND, 0]) { g.strokeStyle = color; g.globalAlpha = 1; rosette(g, (a, q) => to([c[0] + Math.sin(a) * q, c[1], c[2] + Math.cos(a) * q]), Math.max(0.05, r - wide), r, { n, lines: 4, wide: Math.max(0.5, 2.4 * force * (1 - u)) * unit }); }

/** What he owes, where a note has its number: small, in red, turning over. */
export function drawDebt(g, W, H, beat, colors, unit) {
  const text = owed(beat).toString().replace(/\B(?=(\d{3})+$)/g, ','), k = 1 + 0.16 * feel(['stamp', 'blast', 'blow', 'kick', 'bat', 'shot'], beat, 0.09), size = 25 * unit * k, x = 58 * unit, y = H - 54 * unit;
  // (First in the page's own color and thicker, so that it can be read over anybody.)
  for (const [color, more] of [[colors.paper, 11], [colors.debt, 0]]) { g.strokeStyle = color; letter(g, `$${text}`, x, y, size, { pen: 0.15 + (more * unit) / size }); letter(g, 'OWED', x, y - size - 17 * unit, 12.5 * unit, { pen: 0.15 + (more * 0.8) / 12.5 }); }
}

/** The note itself: a frame of fine lines, an oval for his portrait, and what it says. */
export function drawNote(g, W, H, beat, colors, unit, zoom, oval) {
  const tall = W < H, w = (tall ? W * 0.92 : W * 0.86) * zoom, h = tall ? w * 0.62 : w * 0.43, cx = W / 2, cy = H / 2, X = cx - w / 2, Y = cy - h / 2, u = w / 1650, t = beat * SECOND;
  const boxed = (d, pen) => { g.lineWidth = pen * u; g.strokeRect(X + d * u, Y + d * u, w - 2 * d * u, h - 2 * d * u); };
  g.fillStyle = colors.body; g.fillRect(X, Y, w, h); g.strokeStyle = colors.main; boxed(0, 4); boxed(20, 9); boxed(96, 3); boxed(104, 7);
  // The border: two plaits crossing, all the way round.
  g.save(); g.beginPath(); g.rect(X + 26 * u, Y + 26 * u, w - 52 * u, h - 52 * u); g.rect(X + 94 * u, Y + 94 * u, w - 188 * u, h - 188 * u); g.clip('evenodd');
  g.lineWidth = 2 * u; const run = (x0, y0, x1, y1) => { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.round(l / (62 * u)), N = n * 16; for (let j = 0; j < 6; j++) { g.beginPath(); for (let i = 0; i <= N; i++) { const q = i / N, a = Math.sin(q * n * TAU + (j / 6) * TAU + t * 0.8) * 33 * u, x = mix(x0, x1, q) + (y0 === y1 ? 0 : a), y = mix(y0, y1, q) + (y0 === y1 ? a : 0); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); } };
  run(X, Y + 60 * u, X + w, Y + 60 * u); run(X, Y + h - 60 * u, X + w, Y + h - 60 * u); run(X + 60 * u, Y, X + 60 * u, Y + h); run(X + w - 60 * u, Y, X + w - 60 * u, Y + h); g.restore();
  // Behind him, and in the corners.
  g.save(); g.beginPath(); g.rect(X + 108 * u, Y + 108 * u, w - 216 * u, h - 216 * u); g.clip(); g.strokeStyle = colors.faint; for (let i = 0; i < 3; i++) rosette(g, round(cx, cy), (190 + i * 150) * u, (400 + i * 170) * u, { n: 14 + i * 8, lines: 10, turn: (i % 2 ? -1 : 1) * t * 0.09, wide: 1.8 * u }); g.restore();
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = cx + a * (w / 2 - 190 * u), y = cy + b * (h / 2 - 180 * u); g.beginPath(); g.arc(x, y, 104 * u, 0, TAU); g.fillStyle = colors.body; g.fill(); g.strokeStyle = colors.main; rosette(g, round(x, y), 62 * u, 104 * u, { n: 13, lines: 8, turn: a * b * t * 0.35, wide: 2.2 * u }); const s = 52 * u, l = measure(g, 'IOU', 0, 0, s); letter(g, 'IOU', x - l / 2, y + s / 2, s, { pen: 0.17 }); }
  const line = (text, y, size, x = cx) => { const l = measure(g, text, 0, 0, size * u); letter(g, text, x - l / 2, y, size * u, { pen: 0.13 }); };
  g.strokeStyle = colors.main; const left = cx - w * 0.268, right = cx + w * 0.268; line('SAM', cy - 14 * u, 46, left); line('WILL NOT PAY', cy + 38 * u, 21, left); line('THE BEARER', cy + 80 * u, 21, left);
  g.strokeStyle = colors.debt; const n = owed(beat).toString().padStart(12, '0'); line(`${n.slice(0, 4)} ${n.slice(4, 8)}`, cy - 8 * u, 32, right); line(n.slice(8), cy + 44 * u, 32, right);
  // The oval he is in.
  const rx = 212 * u, ry = 272 * u; oval(cx, cy, rx, ry, u);
}
