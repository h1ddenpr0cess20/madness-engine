/**
 * Printing: what is on the outside of things that come in packets. Sheets for boxes, wrappers and labels, drawn at a millimeter to
 * a thousandth of a unit, with type, panels, bars and pictures of what is inside; and the skins of things that grow.
 *
 * Every painter takes a canvas context `g` in millimeters, (0, 0) at the top left of the side it is given.
 */
import { boxNet } from '../models/made.js';
import { TYPEFACES } from '../models/typefaces.js';
import { canvas, random, texture } from '../textures/painters.js';

const TAU = Math.PI * 2;
export const SERIF = 'Georgia, "Times New Roman", serif', SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif', NARROW = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
export const mixHex = (a, b, t) => { const n = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), [p, q] = [n(a), n(b)]; return `#${p.map((v, i) => Math.round(Math.max(0, Math.min(255, v + (q[i] - v) * t))).toString(16).padStart(2, '0')).join('')}`; };
const lighter = (c, t) => mixHex(c, '#ffffff', t), darker = (c, t) => mixHex(c, '#000000', t);

// ——————————————————————————————————————————————— sheets

/** Fine tooth all over a height map: `strength` out of 255. */
function tooth(g, w, h, strength, seed = 1) {
  const image = g.getImageData(0, 0, w, h), d = image.data, r = random(seed);
  for (let i = 0; i < d.length; i += 4) { const v = (r() - 0.5) * strength; d[i] += v; d[i + 1] += v; d[i + 2] += v; }
  g.putImageData(image, 0, 0);
}

/** What a material is painted with, from pictures drawn over a sheet `w` by `h` mm: `ink(g)`, and `relief(g)` in grays, middle gray being level. */
export function sheetOf(w, h, ink, { relief = null, most = 2048, bump = 0.6, grain = 7, wrap = false, extra = null } = {}) {
  return (GFX) => {
    const k = Math.min(most / Math.max(w, h), 12), W = Math.round(w * k), H = Math.round(h * k), [c, g] = canvas(W, H);
    g.scale(W / w, H / h); g.lineJoin = g.lineCap = 'round'; ink(g, w, h);
    const out = { map: texture(GFX, c, { wrap }), ...extra?.(GFX) };
    if (relief || grain) {
      const q = Math.min(1, 1024 / Math.max(W, H)), a = Math.round(W * q), b = Math.round(H * q), [e, f] = canvas(a, b);
      f.fillStyle = '#808080'; f.fillRect(0, 0, a, b); f.save(); f.scale(a / w, b / h); f.lineJoin = f.lineCap = 'round'; relief?.(f, w, h); f.restore(); if (grain) tooth(f, a, b, grain);
      out.bumpMap = texture(GFX, e, { srgb: false, wrap }); out.bumpScale = bump;
    }
    return out;
  };
}

/** The sheet of a box `w` by `h` by `d` units, by its sides: { front(g, w, h), back, left, right, top, bottom, all }. `all` is drawn on each before its own. */
export function boxed(w, h, d, sides, { edge = '#ffffff', relief = null, ...options } = {}) {
  const net = boxNet(w, h, d), [W, H] = net.size.map((v) => v * 1000), each = (g, list) => {
    for (const [name, [x, y, a, b]] of Object.entries(net.at)) {
      g.save(); g.beginPath(); g.rect(x * 1000 - 1, H - (y + b) * 1000 - 1, a * 1000 + 2, b * 1000 + 2); g.clip(); g.translate(x * 1000, H - (y + b) * 1000);
      list.all?.(g, a * 1000, b * 1000, name); g.save(); list[name]?.(g, a * 1000, b * 1000, name); g.restore(); g.restore();
    }
  };
  const paint = sheetOf(W, H, (g) => {
    g.fillStyle = edge; g.fillRect(0, 0, W, H); each(g, sides);
    // (Where the card is folded the ink is worn off it, a little.)
    g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 0.7;
    for (const [x, y, a, b] of Object.values(net.at)) g.strokeRect(x * 1000, H - (y + b) * 1000, a * 1000, b * 1000);
  }, { relief: relief && ((g) => each(g, relief)), ...options });
  return { net, paint };
}

/** What is drawn at `x`, `y`, turned by `turn`, `size` times as big. */
export function at(g, x, y, fn, { turn = 0, size = 1 } = {}) { g.save(); g.translate(x, y); g.rotate(turn); g.scale(size, size); fn(g); g.restore(); }
export function fill(g, color, x = -1, y = -1, w = 5000, h = 5000) { g.fillStyle = color; g.fillRect(x, y, w, h); }
export function shade(g, stops, x0, y0, x1, y1, box = [-1, -1, 5000, 5000]) { const s = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of stops) s.addColorStop(t, c); g.fillStyle = s; g.fillRect(...box); }
export function glow(g, x, y, r, color, k = 1) { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, color); s.addColorStop(1, `${color.slice(0, 7)}00`); g.save(); g.globalAlpha *= k; g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
export function rounded(g, x, y, w, h, r, color, line = null, wide = 1) { g.beginPath(); g.roundRect(x, y, w, h, r); if (color) { g.fillStyle = color; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = wide; g.stroke(); } }

// ——————————————————————————————————————————————— type

/** A line of ordinary type, its baseline at `y`, no wider than `width`. */
export function type(g, text, x, y, size, { font = SANS, weight = 700, color = '#111', align = 'center', width = Infinity, italic = false, spacing = 0, line = null, wide = 1 } = {}) {
  g.save(); g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${font}`; g.textAlign = align; g.textBaseline = 'alphabetic'; if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
  const k = Math.min(1, width / g.measureText(text).width); g.translate(x, y); g.scale(k, 1);
  if (line) { g.strokeStyle = line; g.lineWidth = wide * 2; g.strokeText(text, 0, 0); }
  g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
}

/** A name, in one of the library's own faces ('brush', 'racing' or 'marker'), its capitals `size` high, no wider than `width`: `edges` is [color, how wide]..., the widest first. */
export function brand(g, text, x, y, size, { face = 'brush', color = '#fff', edges = [], width = Infinity, turn = 0, lean = 0, shadow = null } = {}) {
  const glyphs = TYPEFACES[face], long = [...text].reduce((s, c) => s + (glyphs[c]?.[0] ?? 350), 0) / 1000 * size, k = Math.min(1, width / long) * size / 1000, path = new Path2D();
  let pen = -long / size * 500;
  for (const c of text) {
    const [on, p, t] = glyphs[c] ?? [350, [], []];
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, d] = [t[i], t[i + 1], t[i + 2]].map((q) => [pen + p[q * 2] + lean * p[q * 2 + 1], -p[q * 2 + 1]]), way = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      path.moveTo(...a); path.lineTo(...(way > 0 ? b : d)); path.lineTo(...(way > 0 ? d : b)); path.closePath();
    }
    pen += on;
  }
  g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k); g.lineJoin = 'round';
  if (shadow) { g.save(); g.translate(shadow[1] / k, shadow[2] / k); g.fillStyle = g.strokeStyle = shadow[0]; g.lineWidth = 2 * (edges[0]?.[1] ?? 0) / k + 1; g.stroke(path); g.fill(path); g.restore(); }
  for (const [c, w] of edges) { g.strokeStyle = g.fillStyle = c; g.lineWidth = 2 * w / k; g.stroke(path); g.fill(path); }
  g.fillStyle = g.strokeStyle = color; g.lineWidth = 6; g.stroke(path); g.fill(path); g.restore();
}

/** Bars, and the number under them. */
export function barcode(g, x, y, w = 32, h = 20, seed = 1) {
  const r = random(seed * 977 + 3); rounded(g, x, y, w, h, 0.8, '#fff'); g.fillStyle = '#111';
  for (let at0 = x + 3; at0 < x + w - 3;) { const wide = 0.32 * (1 + Math.floor(r() * 3)); g.fillRect(at0, y + 1.6, wide, h - 6); at0 += wide + 0.32 * (1 + Math.floor(r() * 3)); }
  type(g, Array.from({ length: 12 }, () => Math.floor(r() * 10)).join('').replace(/^(.)(.{5})(.{5})(.)$/, '$1  $2  $3  $4'), x + w / 2, y + h - 1.2, 2.9, { weight: 400, width: w - 5 });
}

/** Nutrition facts, as they are always set. */
export function facts(g, x, y, w = 46, { serving = '1 cup (40g)', per = 8, calories = 150, rows = [['Total Fat', '1g', '1%'], ['Sodium', '200mg', '9%'], ['Total Carbohydrate', '34g', '12%'], ['Dietary Fiber', '3g', '11%'], ['Total Sugars', '4g', ''], ['Protein', '3g', ''], ['Iron', '8mg', '45%'], ['Potassium', '60mg', '0%']] } = {}) {
  const u = w / 46, line = (yy, wide = 0.3) => { g.fillStyle = '#111'; g.fillRect(2, yy, 42, wide); }, h = 35 + rows.length * 4.4 + 9;
  at(g, x, y, () => {
    rounded(g, 0, 0, 46, h, 0.4, '#fff', '#111', 0.5);
    type(g, 'Nutrition Facts', 23, 7, 6.6, { weight: 900, width: 42 }); line(8.4);
    type(g, `${per} servings per container`, 2, 11.6, 2.7, { weight: 400, align: 'left' }); type(g, 'Serving size', 2, 15, 3, { align: 'left' }); type(g, serving, 44, 15, 3, { align: 'right', width: 24 }); line(16.2, 2);
    type(g, 'Calories', 2, 25.4, 5.6, { weight: 900, align: 'left' }); type(g, `${calories}`, 44, 25.6, 8.6, { weight: 900, align: 'right' }); line(27, 1.1); type(g, '% Daily Value*', 44, 31, 2.4, { align: 'right' });
    rows.forEach(([name, much, share], i) => { const yy = 32 + i * 4.4; line(yy, 0.22); type(g, name, 2, yy + 3.3, 2.8, { weight: i % 3 === 0 ? 800 : 400, align: 'left' }); type(g, much, 33, yy + 3.3, 2.8, { weight: 400, align: 'right' }); type(g, share, 44, yy + 3.3, 2.8, { align: 'right' }); });
    line(32 + rows.length * 4.4, 1.6); small(g, 2, 36.5 + rows.length * 4.4, 42, 2, 2);
  }, { size: u });
  return h * u;
}

const WORDS = 'ingredients whole grain corn sugar sea salt barley malt extract niacinamide reduced iron zinc oxide vitamin b6 folic acid contains a source of fiber keep in a cool dry place once opened close tightly and use within thirty days packed for your table by the corner store company'.split(' ');
/** Small print, in lines. */
export function small(g, x, y, w, size = 2.3, lines = 6, { color = '#222', heading = null } = {}) {
  if (heading) { type(g, heading, x, y, size * 1.25, { align: 'left', weight: 900, color }); y += size * 1.5; }
  let n = Math.round(x * 7 + y * 3) % WORDS.length;
  g.save(); g.font = `400 ${size}px ${NARROW}`; for (let i = 0; i < lines; i++) { let s = ''; while (g.measureText(`${s} ${WORDS[n % WORDS.length]}`).width < (i === lines - 1 ? w * 0.6 : w)) s += `${s ? ' ' : ''}${WORDS[n++ % WORDS.length]}`; type(g, s, x, y + i * size * 1.28, size, { weight: 400, align: 'left', font: NARROW, color }); } g.restore();
}

/** A round seal or a starburst with a word or two in it. */
export function seal(g, x, y, r, words, { color = '#c8202a', ink = '#fff', points = 0, turn = -0.14, ring = true } = {}) {
  at(g, x, y, () => {
    g.beginPath(); if (points) for (let i = 0; i < points * 2; i++) { const a = i / points * Math.PI, q = i % 2 ? r * 0.88 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } else g.arc(0, 0, r, 0, TAU);
    g.closePath(); g.fillStyle = color; g.fill(); if (ring) { g.beginPath(); g.arc(0, 0, r * 0.8, 0, TAU); g.strokeStyle = ink; g.lineWidth = r * 0.035; g.stroke(); }
    words.forEach(([text, size], i) => type(g, text, 0, words.slice(0, i + 1).reduce((s, q) => s + q[1] * 1.05, 0) - words.reduce((s, q) => s + q[1] * 1.05, 0) / 2 - words[0][1] * 0.12, size, { color: ink, weight: 900, width: r * 1.45 }));
  }, { turn });
}

// ——————————————————————————————————————————————— pictures

/** Something round-ish with the light on it from the upper left, and its shadow under it. */
export function lump(g, x, y, rx, ry, color, { turn = 0, gloss = 0.35, dark = 0.45, shadow = 0.35 } = {}) {
  at(g, x, y, () => {
    if (shadow) { g.save(); g.fillStyle = `rgba(20,8,0,${shadow})`; g.filter = 'none'; g.beginPath(); g.ellipse(rx * 0.12, ry * 0.18, rx * 1.05, ry * 1.05, 0, 0, TAU); g.fill(); g.restore(); }
    const s = g.createRadialGradient(-rx * 0.35, -ry * 0.4, 0, 0, 0, Math.max(rx, ry) * 1.1); s.addColorStop(0, lighter(color, gloss)); s.addColorStop(0.45, color); s.addColorStop(1, darker(color, dark)); g.fillStyle = s; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill();
  }, { turn });
}

/** A bowl heaped with something, seen from a little above: `piece(g, x, y, i, r)` draws one of what is in it. */
export function bowl(g, x, y, r, piece, { color = '#f5f1e6', trim = '#2d5da6', count = 90, seed = 1, heap = 0.42, under = '#fff8ea' } = {}) {
  const q = random(seed * 131 + 7);
  g.save(); glow(g, x, y + r * 0.72, r * 1.25, '#1a0a00', 0.4);
  const s = g.createLinearGradient(x - r, y, x + r, y); s.addColorStop(0, darker(color, 0.2)); s.addColorStop(0.3, color); s.addColorStop(0.55, lighter(color, 0.5)); s.addColorStop(1, darker(color, 0.38));
  g.fillStyle = s; g.beginPath(); g.moveTo(x - r, y); g.bezierCurveTo(x - r * 0.95, y + r * 0.62, x - r * 0.4, y + r * 0.8, x, y + r * 0.8); g.bezierCurveTo(x + r * 0.4, y + r * 0.8, x + r * 0.95, y + r * 0.62, x + r, y); g.fill();
  g.strokeStyle = trim; g.lineWidth = r * 0.045; g.beginPath(); g.ellipse(x, y + r * 0.12, r * 0.985, r * 0.33, 0, 0.12, Math.PI - 0.12); g.stroke();
  g.fillStyle = darker(color, 0.12); g.beginPath(); g.ellipse(x, y, r, r * 0.33, 0, 0, TAU); g.fill(); g.fillStyle = under; g.beginPath(); g.ellipse(x, y, r * 0.93, r * 0.28, 0, 0, TAU); g.fill();
  const pieces = Array.from({ length: count }, () => { const a = q() * TAU, d = Math.sqrt(q()) * 0.88; return [Math.cos(a) * d, Math.sin(a) * d]; }).sort((a, b) => a[1] - b[1]);
  pieces.forEach(([a, b], i) => piece(g, x + a * r, y + b * r * 0.27 - (1 - a * a - b * b) * r * heap, i, q));
  g.restore();
}
export const PIECES = {
  flake: (size) => (g, x, y, i, r) => {
    const c = ['#e8a93a', '#f0b84a', '#d9922c', '#f5c558'][i % 4], q = size * (0.75 + 0.35 * r());
    at(g, x, y, () => {
      const edge = (k, dx) => { g.beginPath(); for (let j = 0; j <= 26; j++) { const a = j / 26 * TAU, e = q * k * (1 + 0.1 * Math.sin(a * 3 + i) + 0.06 * Math.sin(a * 7 + i * 2)); g.lineTo(Math.cos(a) * e + dx, Math.sin(a) * e * 0.72 + dx); } g.closePath(); };
      g.fillStyle = 'rgba(80,36,0,0.35)'; edge(1.02, size * 0.09); g.fill();
      const s = g.createLinearGradient(-q, -q * 0.6, q, q * 0.6); s.addColorStop(0, lighter(c, 0.5)); s.addColorStop(0.35, c); s.addColorStop(0.62, darker(c, 0.2)); s.addColorStop(1, lighter(c, 0.25)); g.fillStyle = s; edge(1, 0); g.fill();
      g.strokeStyle = 'rgba(150,80,10,0.55)'; g.lineWidth = size * 0.06; g.stroke();
      for (let j = 0; j < 7; j++) { const a = r() * TAU, d = r() * q * 0.7; g.fillStyle = j % 2 ? 'rgba(255,240,190,0.55)' : 'rgba(150,76,8,0.3)'; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d * 0.7, q * 0.12, q * 0.07, a, 0, TAU); g.fill(); }
    }, { turn: r() * TAU });
  },
  bean: (size, color = '#1c1a20') => (g, x, y, i, r) => { lump(g, x, y, size, size * 0.62, color, { turn: r() * TAU, gloss: 0.42 }); g.fillStyle = 'rgba(235,230,220,0.75)'; g.beginPath(); g.ellipse(x, y + size * 0.1, size * 0.22, size * 0.09, 0.4, 0, TAU); g.fill(); },
  oat: (size) => (g, x, y, i, r) => { const c = ['#e6cfa0', '#d9bb84', '#efdcb6'][i % 3]; lump(g, x, y, size, size * 0.68, c, { turn: r() * TAU, dark: 0.25, gloss: 0.3, shadow: 0.2 }); g.strokeStyle = 'rgba(140,100,50,0.5)'; g.lineWidth = size * 0.09; g.beginPath(); g.moveTo(x - size * 0.5, y); g.lineTo(x + size * 0.5, y + size * 0.1); g.stroke(); },
  grain: (size) => (g, x, y, i, r) => lump(g, x, y, size, size * 0.27, ['#fffdf4', '#f4ecd8', '#fbf6e8'][i % 3], { turn: r() * TAU, dark: 0.16, shadow: 0.22 }),
  roast: (size) => (g, x, y, i, r) => { const turn = r() * TAU; lump(g, x, y, size, size * 0.7, ['#5a3018', '#4a2612', '#6b3c20'][i % 3], { turn, gloss: 0.3 }); at(g, x, y, () => { g.strokeStyle = '#1e0c04'; g.lineWidth = size * 0.13; g.beginPath(); g.moveTo(-size * 0.8, 0); g.bezierCurveTo(-size * 0.3, size * 0.2, size * 0.3, -size * 0.2, size * 0.8, 0); g.stroke(); }, { turn }); },
};

/** An orange cut across, `r` round. */
export function slice(g, x, y, r, { rind = '#f08a12', flesh = '#ffa62a', pith = '#fff3d6', parts = 10 } = {}) {
  at(g, x, y, () => {
    g.fillStyle = 'rgba(60,20,0,0.3)'; g.beginPath(); g.arc(r * 0.05, r * 0.08, r * 1.02, 0, TAU); g.fill();
    for (const [q, c] of [[1, rind], [0.93, pith]]) { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r * q, 0, TAU); g.fill(); }
    for (let i = 0; i < parts; i++) {
      const a = i / parts * TAU, b = (i + 1) / parts * TAU, m = (a + b) / 2, s = g.createRadialGradient(Math.cos(m) * r * 0.5, Math.sin(m) * r * 0.5, 0, 0, 0, r * 0.9); s.addColorStop(0, lighter(flesh, 0.35)); s.addColorStop(1, darker(flesh, 0.14)); g.fillStyle = s;
      g.beginPath(); g.moveTo(Math.cos(m) * r * 0.1, Math.sin(m) * r * 0.1); g.lineTo(Math.cos(a + 0.05) * r * 0.8, Math.sin(a + 0.05) * r * 0.8); g.quadraticCurveTo(Math.cos(m) * r * 0.93, Math.sin(m) * r * 0.93, Math.cos(b - 0.05) * r * 0.8, Math.sin(b - 0.05) * r * 0.8); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,240,200,0.5)'; g.lineWidth = r * 0.012; for (let k = 1; k < 5; k++) { const w = lerp(a, b, k / 5); g.beginPath(); g.moveTo(Math.cos(w) * r * 0.28, Math.sin(w) * r * 0.28); g.lineTo(Math.cos(w) * r * 0.72, Math.sin(w) * r * 0.72); g.stroke(); }
    }
    glow(g, -r * 0.3, -r * 0.35, r * 0.5, '#ffffff', 0.35);
  });
}
/** An ear of wheat, `h` high, its foot at (x, y). */
export function wheat(g, x, y, h, { color = '#d9a030', turn = 0 } = {}) {
  at(g, x, y, () => { g.strokeStyle = darker(color, 0.25); g.lineWidth = h * 0.014; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(h * 0.03, -h * 0.5, 0, -h); g.stroke(); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const yy = -h * (0.5 + i * 0.055); g.strokeStyle = lighter(color, 0.3); g.lineWidth = h * 0.004; g.beginPath(); g.moveTo(s * h * 0.03, yy); g.lineTo(s * h * 0.13, yy - h * 0.2); g.stroke(); lump(g, s * h * 0.035, yy, h * 0.042, h * 0.018, color, { turn: s > 0 ? -0.95 : Math.PI + 0.95, shadow: 0 }); } }, { turn });
}
/** A cookie, a pie: round things that are baked. */
export function cookie(g, x, y, r, seed = 1) { const q = random(seed * 97 + 11); lump(g, x, y, r, r, '#cf9142', { dark: 0.3, gloss: 0.3 }); for (let i = 0; i < 160; i++) { const a = q() * TAU, d = Math.sqrt(q()) * r * 0.95; g.fillStyle = q() > 0.5 ? 'rgba(120,64,16,0.25)' : 'rgba(255,226,160,0.3)'; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.02 + 0.04 * q()), 0, TAU); g.fill(); } for (let i = 0; i < 13; i++) { const a = i * 2.4 + seed, d = Math.sqrt((i + 0.5) / 13) * r * 0.8; lump(g, x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.1 + 0.05 * q()), r * 0.095, '#3a1c0e', { turn: q() * 3, gloss: 0.3 }); } }
export function pie(g, x, y, r, seed = 1) {
  const q = random(seed * 53 + 5); lump(g, x, y, r, r, '#d99a48', { dark: 0.35 }); for (let i = 0; i < 60; i++) { const a = q() * TAU; g.fillStyle = `rgba(110,50,10,${0.1 + 0.2 * q()})`; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94, r * 0.05 * q() + 0.5, r * 0.03, a, 0, TAU); g.fill(); }
  g.fillStyle = '#b8321a'; g.beginPath(); g.arc(x, y, r * 0.87, 0, TAU); g.fill();
  // Cheese, run together, the sauce through it in places and blistered brown in others.
  g.save(); g.beginPath(); g.arc(x, y, r * 0.84, 0, TAU); g.clip();
  for (let i = 0; i < 150; i++) { const a = q() * TAU, d = Math.sqrt(q()) * r * 0.86, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d, z = r * (0.07 + 0.1 * q()), s = g.createRadialGradient(X, Y, 0, X, Y, z); const c = ['#f7dc8e', '#f3cd6c', '#fbe6ae'][i % 3]; s.addColorStop(0, c); s.addColorStop(0.72, `${c}ee`); s.addColorStop(1, `${c}00`); g.fillStyle = s; g.fillRect(X - z, Y - z, z * 2, z * 2); }
  for (let i = 0; i < 46; i++) { const a = q() * TAU, d = Math.sqrt(q()) * r * 0.8; glow(g, x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.03 + 0.06 * q()), i % 3 ? '#c9762a' : '#8a3a12', 0.5 + 0.3 * q()); }
  g.lineWidth = r * 0.008; for (let i = 0; i < 90; i++) { const a = q() * TAU, d = Math.sqrt(q()) * r * 0.8, w = q() * TAU, l = r * (0.04 + 0.05 * q()); g.strokeStyle = i % 2 ? 'rgba(255,250,220,0.6)' : 'rgba(176,96,24,0.35)'; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, l, w, w + 1.4); g.stroke(); }
  g.restore();
  for (let i = 0; i < 11; i++) { const a = i * 2.4, d = Math.sqrt((i + 0.4) / 11) * r * 0.74, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d; lump(g, X, Y, r * 0.145, r * 0.14, '#b23322', { gloss: 0.12, dark: 0.28 }); g.strokeStyle = '#6e1810'; g.lineWidth = r * 0.012; g.beginPath(); g.arc(X, Y, r * 0.138, 0, TAU); g.stroke(); for (let k = 0; k < 9; k++) { g.fillStyle = 'rgba(255,190,160,0.45)'; g.beginPath(); g.arc(X + (q() - 0.5) * r * 0.16, Y + (q() - 0.5) * r * 0.16, r * 0.009, 0, TAU); g.fill(); } }
  for (let i = 0; i < 7; i++) { const a = i * 2.4 + 1.1, d = r * (0.2 + 0.09 * i); at(g, x + Math.cos(a) * d, y + Math.sin(a) * d, () => { lump(g, 0, 0, r * 0.1, r * 0.055, '#3f8a34'); g.strokeStyle = '#a8d87a'; g.lineWidth = r * 0.008; g.beginPath(); g.moveTo(-r * 0.09, 0); g.lineTo(r * 0.09, 0); g.stroke(); }, { turn: a * 2 }); }
}
/** A potato chip: thin, bent like a saddle, blistered, browned round its edge. */
export function crisp(g, x, y, rx, ry, turn, seed = 1) {
  const q = random(seed * 31 + 9), edge = (k, dx = 0) => { g.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, e = k * (1 + 0.035 * Math.sin(a * 5 + seed) + 0.025 * Math.sin(a * 9 + seed * 2)); g.lineTo(Math.cos(a) * rx * e + dx, Math.sin(a) * ry * e + ry * 0.16 * Math.cos(a * 2) + dx * 1.6); } g.closePath(); };
  at(g, x, y, () => {
    g.fillStyle = 'rgba(90,40,0,0.4)'; edge(1.01, rx * 0.05); g.fill();
    const s = g.createLinearGradient(-rx, -ry * 0.3, rx, ry * 0.3); for (const [k, c] of [[0, '#ffe9a0'], [0.2, '#f6cb58'], [0.42, '#fff0b4'], [0.62, '#f3c04a'], [0.84, '#e2a02e'], [1, '#f8d878']]) s.addColorStop(k, c); g.fillStyle = s; edge(1); g.fill();
    g.save(); edge(1); g.clip(); for (let i = 0; i < 46; i++) { const a = q() * TAU, d = Math.sqrt(q()) * 0.95, X = Math.cos(a) * d * rx, Y = Math.sin(a) * d * ry, z = rx * (0.025 + 0.05 * q()); g.strokeStyle = 'rgba(190,116,20,0.4)'; g.lineWidth = rx * 0.012; g.fillStyle = 'rgba(255,248,208,0.35)'; g.beginPath(); g.ellipse(X, Y, z, z * 0.75, a, 0, TAU); g.fill(); g.beginPath(); g.ellipse(X, Y, z, z * 0.75, a, 0, 2.6); g.stroke(); } for (let i = 0; i < 5; i++) { const a = q() * TAU; glow(g, Math.cos(a) * rx * 0.95, Math.sin(a) * ry * 0.95, rx * 0.2, '#b8641a', 0.5); } g.restore();
    g.strokeStyle = 'rgba(176,96,16,0.85)'; g.lineWidth = rx * 0.03; edge(0.985); g.stroke();
  }, { turn });
}

// ——————————————————————————————————————————————— skins

const lerp = (a, b, t) => a + (b - a) * t;
/**
 * The skin of something round, for a `ball`: `of(d, u, v)` gives [r, g, b, height] where direction `d` meets it, the colors as sRGB and
 * all of them 0..1. Worked out in space, so that nothing shows where its ends meet.
 */
export function skinOf(of, { w = 640, h = 320, bump = 0.8 } = {}) {
  return (GFX) => {
    const [c, g] = canvas(w, h), [e, f] = canvas(w, h), a = g.createImageData(w, h), b = f.createImageData(w, h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const u = (x + 0.5) / w, v = 1 - (y + 0.5) / h, p = (u * 2 - 1) * Math.PI, q = (v - 0.5) * Math.PI, k = Math.cos(q), [r, s, t, z] = of([Math.sin(p) * k, Math.sin(q), Math.cos(p) * k], u, v);
      a.data[i] = r * 255; a.data[i + 1] = s * 255; a.data[i + 2] = t * 255; b.data[i] = b.data[i + 1] = b.data[i + 2] = (z ?? 0.5) * 255; a.data[i + 3] = b.data[i + 3] = 255;
    }
    g.putImageData(a, 0, 0); f.putImageData(b, 0, 0);
    return { map: texture(GFX, c), bumpMap: texture(GFX, e, { srgb: false }), bumpScale: bump };
  };
}
