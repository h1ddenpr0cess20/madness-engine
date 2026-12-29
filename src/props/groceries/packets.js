/** What comes in card, paper, plastic and tin: the packets, cartons, bags, tubs, jars and bottles of the stock (props/groceries.js). */
import { boxNet, unit } from '../../models/made.js';
import { fbm, noise } from '../../models/sdf.js';
import { PIECES, SERIF, at, barcode, bowl, boxed, brand, cookie, crisp, facts, fill, glow, lump, pie, rounded, seal, shade, sheetOf, slice, small, type, wheat } from '../print.js';

const ONE = [['root', null, [0, 0, 0]]], T = Math.PI * 2;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const CARD = { roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.45 }, PAPER = { roughness: 0.86, sheen: 0.15, sheenColor: '#ffffff' }, GLOSS = { roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.16 }, LABEL = { roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.25 };
const def = (name, materials, shape, budget = 24000) => ({ name, budget, bones: ONE, materials, shape });

// ——————————————————————————————————————————————— boxes

/** A folded box: its panels bow a little, and its flaps are glued down at the top. */
function carded(name, [w, h, d], sides, { edge, material = CARD, stands = true, relief = {}, bow = 0.012 } = {}) {
  const { net, paint } = boxed(w, h, d, sides, { edge, relief: { top(g, a, b) { g.strokeStyle = '#303030'; g.lineWidth = 0.7; g.strokeRect(2, b * 0.24, a - 4, b * 0.52); }, ...relief } }), H = [w / 2, h / 2, d / 2];
  return def(name, { card: { ...material, paint } }, (m) => m.place({ move: [0, stands ? h / 2 : h / 2, 0] }, () => m.of('card').box(w, h, d, 0.0022, {
    net, fine: 8, swell: (p, n) => { const k = [0, 1, 2].map((i) => Math.max(0, 1 - (p[i] / H[i]) ** 2)), i = Math.abs(n[2]) > 0.9 ? 2 : Math.abs(n[0]) > 0.9 ? 0 : -1; if (i < 0) return p; const q = [...p]; q[i] += Math.sign(n[i]) * bow * Math.min(w, h, d) * k[(i + 1) % 3] * k[(i + 2) % 3]; return q; },
  })));
}

const panelSide = (color, ink = '#fff', word = '', seed = 1, options = {}) => (g, w, h) => { fill(g, color); if (word) brand(g, word, w / 2, h * 0.1, h * 0.035, { color: ink, width: w * 0.86, face: 'racing' }); facts(g, w * 0.1, h * 0.14, w * 0.8, options); small(g, w * 0.1, h * 0.14 + w * 1.85, w * 0.8, w * 0.045, 5, { heading: 'INGREDIENTS:', color: ink }); void seed; };

export const cereal = carded('cereal', [0.3, 0.42, 0.1], {
  all(g) { fill(g, '#f2b52c'); },
  front(g, w, h) {
    shade(g, [[0, '#ffd45e'], [0.55, '#f6b52a'], [1, '#e08a12']], 0, 0, 0, h);
    g.save(); g.globalAlpha = 0.28; g.translate(w * 0.5, h * 0.62); for (let i = 0; i < 24; i++) { g.rotate(T / 24); g.fillStyle = '#fff3b8'; g.beginPath(); g.moveTo(0, 0); g.lineTo(420, -26); g.lineTo(420, 26); g.fill(); } g.restore();
    g.fillStyle = '#b8151f'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, 118); g.quadraticCurveTo(w * 0.5, 172, 0, 138); g.fill(); g.strokeStyle = '#fff1c4'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(0, 144); g.quadraticCurveTo(w * 0.5, 178, w, 124); g.stroke();
    type(g, 'THE CORNER STORE', w / 2, 15, 8, { color: '#ffe9b0', spacing: 3 });
    brand(g, 'Golden', w * 0.42, 73, 42, { turn: -0.06, edges: [['#5a0610', 5], ['#fff', 2]], color: '#ffd23e', shadow: ['rgba(60,0,0,0.5)', 2, 4], width: 210 }); brand(g, 'FLAKES', w * 0.54, 122, 38, { face: 'racing', turn: -0.06, color: '#fff', edges: [['#5a0610', 4]], width: 230 });
    bowl(g, w * 0.47, h * 0.66, 116, PIECES.flake(17), { count: 150, trim: '#b8151f', heap: 0.5 });
    for (const [x, y, r] of [[250, 215, 3], [40, 232, 2], [272, 262, 1.2], [26, 330, 4], [280, 352, 2]]) PIECES.flake(16)(g, x, y, Math.round(r * 3), () => r / 6.28);
    seal(g, w - 47, 214, 33, [['WHOLE', 11], ['GRAIN', 11], ['CORN', 9]], { color: '#2d7a36', points: 22 });
    type(g, 'Toasted golden corn cereal', w / 2, h - 22, 12.5, { font: SERIF, italic: true, color: '#5a2a06' }); type(g, 'NET WT 18 OZ (1 LB 2 OZ) 510g', w / 2, h - 8, 7, { color: '#5a2a06' });
  },
  back(g, w, h) { shade(g, [[0, '#ffe08a'], [1, '#f0a826']], 0, 0, 0, h); brand(g, 'Good morning!', w / 2, 58, 32, { color: '#b8151f', width: 250 }); small(g, 34, 82, w - 68, 9, 7, { color: '#5a2a06' }); bowl(g, w / 2, 250, 78, PIECES.flake(11), { count: 110, trim: '#b8151f' }); small(g, 34, 344, w - 130, 7, 6, { color: '#5a2a06' }); barcode(g, w - 78, h - 62, 62, 44, 4); },
  left: panelSide('#b8151f', '#ffe9b0', 'GOLDEN', 1), right: panelSide('#b8151f', '#ffe9b0', 'FLAKES', 2, { calories: 140 }),
  top(g, w, h) { fill(g, '#b8151f'); brand(g, 'Golden Flakes', w / 2, h * 0.63, h * 0.32, { color: '#ffd23e' }); type(g, 'TO OPEN, SLIDE A FINGER UNDER AND LOOSEN GENTLY', w / 2, h - 5, 5.5, { color: '#ffe9b0' }); },
}, { edge: '#b8151f' });

export const cookies = carded('cookies', [0.13, 0.2, 0.06], {
  all(g) { fill(g, '#14305f'); },
  front(g, w, h) {
    shade(g, [[0, '#0e2348'], [0.5, '#23539a'], [1, '#0f2850']], 0, 0, 0, h); glow(g, w * 0.5, h * 0.62, 78, '#7ab0f0', 0.5);
    cookie(g, w * 0.32, h * 0.76, 30, 3); cookie(g, w * 0.72, h * 0.8, 29, 5); cookie(g, w * 0.53, h * 0.6, 40, 1);
    rounded(g, 6, 7, w - 12, 60, 5, '#f7ecd0', '#c79a3e', 1.4); type(g, 'OLD-FASHIONED', w / 2, 15.5, 5.6, { color: '#14305f', spacing: 1.4, width: 104 }); brand(g, 'Chocolate', w / 2, 39, 16.5, { color: '#5a2a12', width: 106 }); brand(g, 'Chip Cookies', w / 2, 59, 15, { color: '#b8261c', width: 108 });
    seal(g, 24, h * 0.47, 14, [['REAL', 6], ['BUTTER', 5]], { color: '#e0a92c', ink: '#3a1c0e', points: 18 }); type(g, 'NET WT 13 OZ (368g)', w / 2, h - 5, 4.6, { color: '#f7ecd0' });
  },
  back(g, w, h) { fill(g, '#14305f'); type(g, 'Baked slowly,', w / 2, 26, 11, { font: SERIF, italic: true, color: '#f7ecd0' }); type(g, 'gone quickly.', w / 2, 38, 11, { font: SERIF, italic: true, color: '#f7ecd0' }); cookie(g, w / 2, 82, 31, 8); small(g, 12, 126, w - 24, 4.4, 6, { color: '#f7ecd0' }); barcode(g, w / 2 - 22, h - 38, 44, 30, 7); },
  left: panelSide('#0f2850', '#f7ecd0', '', 1, { serving: '3 cookies (33g)', calories: 160 }), right: panelSide('#0f2850', '#f7ecd0', '', 2, { serving: '3 cookies (33g)', calories: 160 }),
}, { edge: '#14305f' });

export const spaghetti = carded('spaghetti', [0.092, 0.34, 0.06], {
  all(g) { fill(g, '#143f86'); },
  front(g, w, h) {
    shade(g, [[0, '#1d58b4'], [0.5, '#164a9c'], [1, '#0f3472']], 0, 0, 0, h);
    // The window, and what stands behind it.
    g.save(); g.beginPath(); g.roundRect(15, 118, w - 30, 176, 9); g.clip(); fill(g, '#7a4c14'); for (let i = 0; i < 74; i++) { const x = 12 + (i * 37.7) % (w - 24), s = g.createLinearGradient(x - 1.1, 0, x + 1.1, 0); s.addColorStop(0, '#b8842a'); s.addColorStop(0.4, '#ffe79a'); s.addColorStop(1, '#a87220'); g.fillStyle = s; g.fillRect(x - 1.1, 110, 2.2, 190); } shade(g, [[0, 'rgba(0,0,0,0.5)'], [0.08, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.12)']], 0, 118, 0, 294); g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.moveTo(20, 118); g.lineTo(38, 118); g.lineTo(22, 294); g.lineTo(15, 294); g.fill(); g.restore();
    g.strokeStyle = '#e9c662'; g.lineWidth = 1.6; g.strokeRect(5, 5, w - 10, h - 10); wheat(g, 24, 112, 34, { turn: -0.5 }); wheat(g, w - 24, 112, 34, { turn: 0.5 });
    type(g, 'PASTA DI SEMOLA', w / 2, 22, 5.6, { color: '#e9c662', spacing: 0.8, width: 74 }); brand(g, 'Nonna', w / 2, 52, 23, { color: '#fff', edges: [['#b8151f', 1.5]], width: 76 }); type(g, 'SPAGHETTI', w / 2, 74, 14, { font: SERIF, color: '#fff', width: 74 }); type(g, 'No. 5', w / 2, 88, 8, { font: SERIF, italic: true, color: '#e9c662' });
    type(g, 'COOKS IN 9 MINUTES', w / 2, 309, 5.4, { color: '#fff', width: 74 }); type(g, 'NET WT 16 OZ (454g)', w / 2, 322, 4.8, { color: '#e9c662' });
  },
  back(g, w, h) { fill(g, '#143f86'); type(g, 'Bring 4 quarts of water', w / 2, 40, 6.4, { font: SERIF, italic: true, color: '#fff' }); small(g, 10, 54, w - 20, 4.6, 14, { color: '#fff' }); barcode(g, w / 2 - 22, h - 54, 44, 32, 9); },
  right: panelSide('#0f3472', '#fff', '', 1, { serving: '2 oz (56g)', calories: 200 }), left: panelSide('#0f3472', '#fff', '', 1, { serving: '2 oz (56g)', calories: 200 }),
}, { edge: '#143f86' });

export const pizza = carded('pizza', [0.38, 0.38, 0.036], {
  all(g) { fill(g, '#8f1a12'); },
  front(g, w, h) {
    shade(g, [[0, '#d63a22'], [0.6, '#a81f14'], [1, '#6e100a']], 0, 0, 0, h); for (let i = 0; i < 8; i++) for (let j = 0; j < 40; j++) if ((i + j) % 2) { g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(j * 10 - 5, h - 80 + i * 10, 10, 10); }
    glow(g, w / 2, h * 0.62, 180, '#1a0400', 0.7); pie(g, w / 2, h * 0.62, 134, 2);
    g.fillStyle = '#fbf3da'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, 66); g.quadraticCurveTo(w / 2, 96, 0, 76); g.fill(); g.strokeStyle = '#2f7a34'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 82); g.quadraticCurveTo(w / 2, 102, w, 72); g.stroke();
    brand(g, "Luigi's", w * 0.33, 62, 42, { color: '#b3261e', turn: -0.05, width: 200 }); type(g, 'STONE-BAKED', w * 0.76, 34, 15, { color: '#2f7a34', width: 130 }); type(g, 'PEPPERONI & BASIL', w * 0.76, 52, 13, { font: SERIF, color: '#4a1a10', width: 136 });
    seal(g, w - 50, h - 58, 38, [['READY IN', 9], ['12', 24], ['MINUTES', 9]], { color: '#f2c230', ink: '#6e100a', points: 24 }); type(g, 'KEEP FROZEN   NET WT 21.4 OZ (607g)', 16, h - 10, 8.5, { align: 'left', color: '#fbf3da' });
  },
  back(g, w, h) { fill(g, '#fbf3da'); brand(g, "Luigi's", w / 2, 62, 42, { color: '#b3261e' }); small(g, 30, 96, 190, 7.4, 16, { heading: 'DIRECTIONS' }); facts(g, w - 118, 88, 90, { serving: '1/4 pizza (152g)', per: 4, calories: 360 }); barcode(g, w - 112, h - 60, 80, 44, 3); },
}, { edge: '#8f1a12' });

export const butter = (() => {
  const w = 0.17, h = 0.056, d = 0.056, face = (g, a, b) => { shade(g, [[0, '#fff6cf'], [1, '#f3dd8f']], 0, 0, 0, b); g.fillStyle = '#1d4f9e'; g.beginPath(); g.moveTo(0, 0); g.lineTo(a * 0.27, 0); g.quadraticCurveTo(a * 0.18, b * 0.5, a * 0.27, b); g.lineTo(0, b); g.fill(); g.beginPath(); g.moveTo(a, 0); g.lineTo(a * 0.73, 0); g.quadraticCurveTo(a * 0.82, b * 0.5, a * 0.73, b); g.lineTo(a, b); g.fill(); brand(g, 'Meadow', a / 2, b * 0.47, 15, { color: '#1d4f9e', width: 82 }); type(g, 'SWEET CREAM BUTTER', a / 2, b * 0.66, 6.4, { font: SERIF, color: '#7a4a0c', width: 82 }); type(g, 'SALTED · FOUR STICKS · 1 LB (454g)', a / 2, b * 0.83, 4, { color: '#1d4f9e', width: 80 }); for (const x of [0.11, 0.89]) at(g, a * x, b * 0.5, () => { g.strokeStyle = '#fff6cf'; g.fillStyle = '#fff6cf'; g.lineWidth = 1; for (let i = 0; i < 8; i++) { g.rotate(T / 8); g.beginPath(); g.ellipse(0, -6.5, 2.4, 5, 0, 0, T); g.fill(); } g.fillStyle = '#f2c230'; g.beginPath(); g.arc(0, 0, 3.4, 0, T); g.fill(); }); };
  return carded('butter', [w, h, d], { all(g) { fill(g, '#f3dd8f'); }, front: face, back: face, top: face, bottom(g, a) { facts(g, 6, 4, 26); barcode(g, a - 42, 8, 36, 24, 5); }, left(g, a, b) { fill(g, '#1d4f9e'); type(g, '1 LB', a / 2, b / 2 + 4, 13, { color: '#fff6cf' }); }, right(g, a, b) { fill(g, '#1d4f9e'); type(g, '1 LB', a / 2, b / 2 + 4, 13, { color: '#fff6cf' }); } }, { edge: '#fff6cf', relief: { top() {} } });
})();

/** Kraft card, corrugated, taped shut: with a shipping label, and which way is up. */
export const carton = (() => {
  const w = 0.3, h = 0.22, d = 0.22, kraft = (g, a, b, name) => { fill(g, '#b98a55'); g.save(); g.globalAlpha = 0.1; for (let x = 0; x < a; x += 2.6) { g.fillStyle = '#6a4318'; g.fillRect(x, 0, 1.1, b); } for (let i = 0; i < 900; i++) { const q = (i * 7919 + a * 13) % 9973 / 9973, r = (i * 104729 + b * 7) % 9967 / 9967; g.fillStyle = i % 3 ? '#5a3a14' : '#ffe9c8'; g.globalAlpha = 0.16; g.fillRect(q * a, r * b, 3 + 5 * ((i * 31) % 17) / 17, 0.45); } g.restore(); void name; };
  const arrows = (g, x, y) => { g.fillStyle = '#3a2410'; for (const k of [0, 22]) { g.beginPath(); g.moveTo(x + k, y + 32); g.lineTo(x + k, y + 13); g.lineTo(x + k - 5, y + 13); g.lineTo(x + k + 4, y); g.lineTo(x + k + 13, y + 13); g.lineTo(x + k + 8, y + 13); g.lineTo(x + k + 8, y + 32); g.fill(); } g.fillRect(x - 6, y + 36, 42, 3); };
  const tape = (g, x, y, a, b) => { g.save(); g.fillStyle = 'rgba(214,170,104,0.88)'; g.fillRect(x, y, a, b); g.fillStyle = 'rgba(255,240,210,0.3)'; g.fillRect(x, y + b * 0.18, a, b * 0.12); g.restore(); };
  return carded('carton', [w, h, d], {
    all: kraft,
    front(g, a, b) { rounded(g, 26, 52, 142, 92, 2, '#fbfaf5'); g.fillStyle = '#111'; g.fillRect(26, 78, 142, 1); type(g, 'THE CORNER STORE', 34, 68, 10, { align: 'left', weight: 900 }); type(g, 'SHIP TO: AISLE 4', 34, 92, 8, { align: 'left' }); type(g, 'KEEP DRY · STORE STOCK', 34, 102, 5.6, { align: 'left', weight: 400 }); barcode(g, 32, 107, 128, 33, 12); arrows(g, a - 66, 60); type(g, 'THIS WAY UP', a - 49, 116, 8.6, { color: '#3a2410', weight: 900 }); tape(g, a / 2 - 1000, -2, 0, 0); void b; },
    back(g, a) { arrows(g, 40, 60); brand(g, 'FRAGILE', a - 110, 110, 34, { face: 'marker', color: '#a8261c', turn: -0.1 }); },
    left(g, a) { tape(g, a / 2 - 24, -1, 48, 46); }, right(g, a) { tape(g, a / 2 - 24, -1, 48, 46); },
    top(g, a, b) { g.fillStyle = '#5a3a18'; g.fillRect(0, b / 2 - 0.7, a, 1.4); tape(g, 0, b / 2 - 24, a, 48); },
  }, { edge: '#a87a48', material: { roughness: 0.92 }, bow: 0.008, relief: { all(g, a, b) { for (let x = 0; x < a; x += 2.6) { g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(x, 0, 1.2, b); } }, top(g, a, b) { g.fillStyle = '#222'; g.fillRect(0, b / 2 - 1, a, 2); } } });
})();

// ——————————————————————————————————————————————— gable cartons

/** A milk carton: waxed card, `w` square and `h` to the shoulder, folded in at its ends to a sealed ridge. */
function gabled(name, w, h, up, fin, sides, { cap = null, edge = '#fff' } = {}) {
  const total = h + up + fin, net = boxNet(w, total, w), { paint } = boxed(w, total, w, sides, { edge }), H = w / 2, slope = Math.hypot(H, up), k = 0.002;
  const part = (side, y0, y1) => { const [u0, v0, u1, v1] = net.uv[side]; return [u0, lerp(v0, v1, y0 / total), u1, lerp(v0, v1, y1 / total)]; };
  return def(name, { card: { roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3, paint }, ...(cap ? { cap: { roughness: 0.36, clearcoat: 0.4 } } : {}) }, (m) => {
    m.of('card');
    const body = { net: { uv: Object.fromEntries(['front', 'back', 'left', 'right', 'bottom'].map((s) => [s, s === 'bottom' ? net.uv.bottom : part(s, 0, h)])) }, fine: 6, skip: ['top'], swell: (p, n) => { const i = Math.abs(n[2]) > 0.9 ? 2 : Math.abs(n[0]) > 0.9 ? 0 : -1; if (i < 0) return p; const q = [...p]; q[i] += Math.sign(n[i]) * 0.0016 * Math.max(0, 1 - (p[2 - i] / H) ** 2) * Math.max(0, 1 - ((p[1]) / (h / 2)) ** 2); return q; } };
    m.place({ move: [0, h / 2, 0] }, () => m.box(w, h, w, k, body));
    const T0 = h + up;
    m.panel([-H + k, h - k, H], [H - k, h - k, H], [H - k, T0, 0.0012], [-H + k, T0, 0.0012], { rect: part('front', h, T0), nu: 4, nv: 4 }).panel([H - k, h - k, -H], [-H + k, h - k, -H], [-H + k, T0, -0.0012], [H - k, T0, -0.0012], { rect: part('back', h, T0), nu: 4, nv: 4 });
    // The ends, folded inward: three triangles each, meeting on the ridge.
    for (const s of [1, -1]) {
      const [u0, v0, u1, v1] = part(s > 0 ? 'right' : 'left', h, T0), X = s * (H - k * 0.5), a = [X, h - k, s * H], b = [X, h - k, -s * H], tip = [X - s * H * 0.72, T0, 0], ridgeA = [X, T0, s * 0.0012], ridgeB = [X, T0, -s * 0.0012], mid = (u0 + u1) / 2;
      for (const [p, q, r, up1, uq, ur] of [[a, b, tip, [u0, v0], [u1, v0], [mid, v1]], [a, tip, ridgeA, [u0, v0], [mid, v1], [u0, v1]], [tip, b, ridgeB, [mid, v1], [u1, v0], [u1, v1]]]) { const e = [0, 1, 2].map((i) => q[i] - p[i]), f = [0, 1, 2].map((i) => r[i] - p[i]), n = unit([e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]), tone = [0.8, 0.8, 0.82]; m.tri(m.vertex(p, n, ...up1, tone), m.vertex(q, n, ...uq, tone), m.vertex(r, n, ...ur, tone)); }
    }
    m.place({ move: [0, T0 + fin / 2 - 0.001, 0] }, () => m.box(w - 2 * k, fin + 0.002, 0.0042, 0.0009, { net: { uv: { ...net.uv, front: part('front', T0, total), back: part('back', T0, total) } } }));
    if (cap) m.of('cap').place({ move: [0, h + up * 0.48, H * 0.52], rot: [Math.atan2(up, H) * -1 + Math.PI / 2 - 0.0, 0, 0] }, () => { const c = rgbOf(cap); m.turned([[0.0205, 0], [0.0205, 0.004], [0.0165, 0.005], [0.0165, 0.017], [0.0155, 0.0185], [0, 0.0188]], { round: 72, ripple: (a, y) => (y > 0.0045 && y < 0.018 ? 1 + 0.035 * Math.sign(Math.sin(a * 24)) * 0.7 : 1), color: c }); });
    void slope;
  });
}
const rgbOf = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

const cowhide = (g, w, h, seed) => { g.fillStyle = '#1b1c22'; for (let i = 0; i < 9; i++) { const x = ((i * 47 + seed * 31) % 100) / 100 * w, y = h * 0.34 + ((i * 29 + seed * 17) % 100) / 100 * h * 0.42, r = w * (0.1 + 0.09 * ((i * 13) % 7) / 7); g.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * T, q = r * (1 + 0.28 * Math.sin(a * 2 + i) + 0.2 * Math.sin(a * 3 + i * 2.1) + 0.08 * Math.sin(a * 5)); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8); } g.fill(); } };
export const milk = gabled('milk', 0.1, 0.2, 0.052, 0.026, {
  all(g, w, h, name) { fill(g, '#fbfaf5'); cowhide(g, w, h, name.length); const r = 78; g.fillStyle = '#1f58ac'; g.fillRect(-1, -1, w + 2, r); g.fillRect(-1, h - 40, w + 2, 42); g.strokeStyle = '#9cc4f0'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, r + 2); g.lineTo(w, r + 2); g.moveTo(0, h - 43); g.lineTo(w, h - 43); g.stroke(); type(g, 'BEST BY JAN 14', w / 2, 12, 5.4, { color: '#e4efff' }); },
  front(g, w, h) { type(g, 'VITAMIN D', w / 2, 66, 8, { color: '#cfe2ff', spacing: 1 }); rounded(g, 6, 98, w - 12, 82, 9, '#fbfaf5', '#1f58ac', 1.8); brand(g, 'Whole', w / 2, 124, 19, { color: '#1f58ac', width: 76 }); brand(g, 'MILK', w / 2, 154, 25, { face: 'racing', color: '#c8202a', width: 78 }); type(g, 'GRADE A · PASTEURIZED', w / 2, 165, 4.6, { color: '#1f58ac', width: 76 }); type(g, 'HOMOGENIZED', w / 2, 172, 4.6, { color: '#1f58ac' }); type(g, 'ONE QUART (946 mL)', w / 2, h - 16, 6.6, { color: '#fff', width: 88 }); },
  back(g, w, h) { type(g, 'VITAMIN D', w / 2, 66, 8, { color: '#cfe2ff', spacing: 1 }); rounded(g, 6, 98, w - 12, 82, 9, '#fbfaf5', '#1f58ac', 1.8); brand(g, 'Whole', w / 2, 126, 20, { color: '#1f58ac', width: 76 }); brand(g, 'MILK', w / 2, 158, 25, { face: 'racing', color: '#c8202a', width: 78 }); type(g, 'ONE QUART', w / 2, h - 16, 7, { color: '#fff' }); },
  left(g, w) { facts(g, 12, 92, 76, { serving: '1 cup (240mL)', per: 4, calories: 150 }); void w; }, right(g, w, h) { rounded(g, 8, 96, w - 16, 132, 4, '#fbfaf5'); small(g, 13, 108, w - 26, 5, 9, { heading: 'FROM THE FARM' }); barcode(g, 20, h - 106, 60, 34, 6); },
}, { edge: '#fbfaf5' });
export const orangejuice = gabled('orangejuice', 0.115, 0.225, 0.062, 0.028, {
  all(g, w, h) { shade(g, [[0, '#ffb52e'], [0.5, '#fb9a14'], [1, '#e87208']], 0, 0, 0, h); g.fillStyle = '#2c7d34'; g.fillRect(-1, h - 22, w + 2, 24); },
  front(g, w, h) { glow(g, w / 2, h * 0.66, 70, '#fff2b0', 0.75); slice(g, w * 0.62, h * 0.7, 36); lump(g, w * 0.27, h * 0.76, 23, 22, '#f58a10', { gloss: 0.5 }); for (const [x, t] of [[16, -0.7], [32, 0.2]]) at(g, x, h * 0.67, () => { lump(g, 0, 0, 13, 5.5, '#3c8f3a', { shadow: 0.15 }); g.strokeStyle = '#b8e08a'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.stroke(); }, { turn: t }); type(g, 'THE CORNER STORE', w / 2, 104, 5.6, { color: '#6a2c00', spacing: 0.8 }); brand(g, 'Sunny Grove', w / 2, 128, 18, { color: '#fff', edges: [['#1f6a2a', 2.6]], width: 102 }); type(g, 'ORANGE JUICE', w / 2, 147, 14, { font: SERIF, color: '#1f6a2a', width: 100 }); type(g, 'NOT FROM CONCENTRATE · NO PULP', w / 2, 156, 4.7, { color: '#6a2c00', width: 98 }); type(g, 'HALF GALLON (1.89 L)', w / 2, h - 8, 6.4, { color: '#fff', width: 98 }); },
  back(g, w, h) { brand(g, 'Sunny Grove', w / 2, 122, 18, { color: '#fff', edges: [['#1f6a2a', 2.6]], width: 102 }); type(g, 'ORANGE JUICE', w / 2, 143, 14, { font: SERIF, color: '#1f6a2a', width: 100 }); slice(g, w / 2, h * 0.66, 40); type(g, 'SHAKE WELL', w / 2, h - 8, 7, { color: '#fff' }); },
  left(g) { facts(g, 16, 106, 82, { serving: '8 fl oz (240mL)', calories: 110 }); }, right(g, w, h) { small(g, 12, 114, w - 24, 5.4, 9, { heading: '100% JUICE', color: '#5a2600' }); barcode(g, 24, h - 82, 66, 38, 8); },
}, { cap: '#2c8a38', edge: '#fb9a14' });

// ——————————————————————————————————————————————— bags

/** A bag: two sheets sealed at its ends and puffed out by what is in it, creased where it is pulled. `gather` folds the top together. */
function bagged(name, [w, h, d], front, back, { material = GLOSS, seal: crimp = 0.018, full = 2.6, wrinkle = 0.0016, flat = false, seed = 1, edge = 1, stand = false } = {}) {
  const W = w * 1000, H = h * 1000, art = (which) => sheetOf(W * 2, H, (g) => { g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); front(g, W, H); g.restore(); g.save(); g.translate(W, 0); g.beginPath(); g.rect(0, 0, W, H); g.clip(); back(g, W, H); g.restore(); void which; }, { grain: 4, relief(g) { for (const y of [0, H - crimp * 1000]) for (let x = 0; x < W * 2; x += 2.6) { g.fillStyle = '#c8c8c8'; g.fillRect(x, y, 1.3, crimp * 1000); } }, bump: 0.8 });
  const point = (s) => (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.5) * 2, sealed = Math.min(1, Math.min(v, 1 - v) * h / crimp), e = smooth(1, stand && v < 0.5 ? 1.25 : 3.4, sealed + (sealed >= 1 ? Math.min(v, 1 - v) * h / crimp - 1 : 0));
    const body = Math.max(0, 1 - Math.abs(x) ** full) ** (1 / full * 1.2), fold = wrinkle * (Math.sin(x * 9 + y * 3 + seed) * smooth(0.45, 1, Math.abs(y)) + 1.3 * (fbm(x * 2.2 + seed * 5, y * 3.4, s * 2, 3) - 0.5) * 2) * (flat ? 0.6 : 1), z = 0.0012 + (d / 2) * body * e * (0.86 + 0.14 * Math.cos(y * 1.4)) + fold * body * e * 3, pull = 1 - 0.055 * e * (1 - Math.abs(y) ** 4);
    return [s * x * w / 2 * pull * edge, v * h, s * Math.max(0.0008, z)];
  };
  return def(name, { bag: { ...material, paint: art() } }, (m) => { m.of('bag'); for (const [s, r] of [[1, [0, 0, 0.5, 1]], [-1, [0.5, 0, 1, 1]]]) m.sheet(m.n(48), m.n(64), point(s), { rect: r }); });
}
const backOf = (color, word, ink, options) => (g, w, h) => { fill(g, color); brand(g, word, w / 2, h * 0.16, h * 0.06, { color: ink, width: w * 0.8 }); facts(g, w * 0.09, h * 0.22, w * 0.42, options); small(g, w * 0.56, h * 0.25, w * 0.36, w * 0.032, 12, { heading: 'INGREDIENTS', color: ink }); barcode(g, w * 0.55, h * 0.74, w * 0.36, w * 0.22, 5); };

export const chips = bagged('chips', [0.2, 0.33, 0.085], (g, w, h) => {
  shade(g, [[0, '#ffe04a'], [0.5, '#fcc916'], [1, '#f09a08']], 0, 0, 0, h); g.save(); g.globalAlpha = 0.35; g.translate(w / 2, h * 0.62); for (let i = 0; i < 18; i++) { g.rotate(T / 18); g.fillStyle = '#fff6b0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(300, -26); g.lineTo(300, 26); g.fill(); } g.restore();
  g.fillStyle = '#c4161f'; g.fillRect(0, 0, w, 30); g.fillRect(0, h - 26, w, 26); for (const [x, y, a, b, t] of [[60, 214, 40, 29, -0.5], [142, 206, 42, 30, 0.6], [100, 250, 46, 33, 0.1], [48, 268, 30, 22, 0.9], [156, 264, 32, 24, -0.7], [102, 196, 34, 25, 1.2]]) crisp(g, x, y, a, b, t, x + y);
  g.save(); g.translate(w / 2, 108); g.rotate(-0.1); g.fillStyle = '#c4161f'; g.beginPath(); g.ellipse(0, 0, 92, 46, 0, 0, T); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.restore(); type(g, 'KETTLE COOKED', w / 2, 82, 9.5, { color: '#ffe04a', spacing: 1 }); brand(g, 'Crispers', w / 2, 122, 32, { turn: -0.1, color: '#fff', edges: [['#6a0810', 3]], width: 160, shadow: ['rgba(60,0,0,0.6)', 1.5, 3] });
  type(g, 'SEA SALT POTATO CHIPS', w / 2, 166, 10.5, { color: '#6a0810', weight: 900, width: 150 }); type(g, 'NET WT 9 OZ (255g)', w / 2, h - 32, 6.5, { color: '#6a0810' });
}, backOf('#f8c21a', 'Crispers', '#8a0c14', { serving: 'About 15 chips (28g)', calories: 160 }), { material: { roughness: 0.2, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12 }, wrinkle: 0.0026, seed: 3 });
export const rice = bagged('rice', [0.175, 0.245, 0.07], (g, w) => {
  fill(g, '#f7f3e6'); shade(g, [[0, '#2a66bc'], [1, '#123f86']], 0, 50, 0, 180, [0, 52, w, 124]); g.strokeStyle = '#d9a83a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 48); g.lineTo(w, 48); g.moveTo(0, 180); g.lineTo(w, 180); g.stroke();
  bowl(g, w / 2, 140, 52, PIECES.grain(5.4), { count: 330, trim: '#c8202a', heap: 0.5 }); type(g, 'EXTRA LONG GRAIN', w / 2, 40, 9, { color: '#123f86', spacing: 0.8 }); brand(g, 'Jasmine Rice', w / 2, 84, 21, { color: '#fff', width: 150, edges: [['#0c2c60', 1.6]] }); type(g, 'NET WT 2 LB (907g)', w / 2, 200, 8, { color: '#123f86' }); type(g, 'RINSE · SIMMER · REST', w / 2, 213, 6, { color: '#a87a18' });
}, backOf('#f7f3e6', 'Jasmine Rice', '#123f86', { serving: '1/4 cup dry (45g)', per: 20, calories: 160 }), { material: { roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 }, seed: 7 });
export const coffee = bagged('coffee', [0.17, 0.285, 0.082], (g, w, h) => {
  shade(g, [[0, '#2c1a12'], [0.5, '#1a0f0a'], [1, '#2a180f']], 0, 0, w, h); g.fillStyle = '#c99b42'; g.fillRect(0, 34, w, 2.4); g.fillRect(0, h - 30, w, 2.4);
  rounded(g, 20, 74, w - 40, 162, 6, '#f1e6ca', '#c99b42', 2.4); g.strokeStyle = '#7a5220'; g.lineWidth = 0.7; g.strokeRect(26, 80, w - 52, 150); type(g, 'SMALL BATCH ROASTERS', w / 2, 94, 6.4, { color: '#5a3618', spacing: 0.6, width: 108 }); brand(g, 'Midnight', w / 2, 122, 21, { color: '#2a160c', width: 112 }); type(g, 'ESPRESSO ROAST', w / 2, 136, 8.6, { font: SERIF, color: '#8a3a18', width: 108 });
  for (const [x, y, t] of [[62, 168, 0.4], [88, 160, -0.6], [110, 172, 0.9], [76, 184, -0.2], [98, 186, 0.3]]) { lump(g, x, y, 14, 9.5, '#5a3018', { turn: t, gloss: 0.3 }); at(g, x, y, () => { g.strokeStyle = '#1e0c04'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-11, 0); g.bezierCurveTo(-4, 4, 4, -4, 11, 0); g.stroke(); }, { turn: t }); }
  type(g, 'NOTES OF COCOA, CHERRY & SMOKE', w / 2, 208, 5.2, { font: SERIF, italic: true, color: '#5a3618', width: 108 }); type(g, 'GROUND · 12 OZ (340g)', w / 2, 220, 5.8, { color: '#2a160c' });
  g.fillStyle = '#c8ccd0'; g.beginPath(); g.arc(w / 2, 54, 7.5, 0, T); g.fill(); g.strokeStyle = '#8a9096'; g.lineWidth = 0.8; for (const r of [7.5, 5]) { g.beginPath(); g.arc(w / 2, 54, r, 0, T); g.stroke(); } g.fillStyle = '#5a6066'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(w / 2 + 2.6 * Math.cos(i * T / 5), 54 + 2.6 * Math.sin(i * T / 5), 0.7, 0, T); g.fill(); }
}, (g, w, h) => { fill(g, '#1a0f0a'); type(g, 'Roasted after dark.', w / 2, 82, 11, { font: SERIF, italic: true, color: '#e8c98a' }); small(g, 26, 100, w - 52, 5.6, 12, { color: '#e8dcc0' }); barcode(g, w / 2 - 30, h - 88, 60, 38, 2); }, { material: { roughness: 0.42, metalness: 0.1, clearcoat: 0.45, clearcoatRoughness: 0.4 }, wrinkle: 0.0014, seed: 11, stand: true });

/** A paper sack: square, its top folded over and glued, and the paper never quite flat. */
function sacked(name, [w, h, d], front, side, back) {
  const { net, paint } = boxed(w, h, d, { all(g, a, b, n) { fill(g, '#f8f4e8'); if (n === 'left' || n === 'right') side(g, a, b); }, front, back: back ?? front, top(g, a, b) { fill(g, '#ece5d2'); g.strokeStyle = 'rgba(90,70,40,0.45)'; g.lineWidth = 0.6; g.strokeRect(3, b * 0.2, a - 6, b * 0.5); } }, { edge: '#f8f4e8', grain: 14, relief: { all(g, a, b) { g.strokeStyle = '#6c6c6c'; g.lineWidth = 0.8; for (let i = 0; i < 26; i++) { const x = (i * 61.7) % a, y = (i * 37.3) % b; g.beginPath(); g.moveTo(x, y); g.lineTo(x + ((i * 17) % 30) - 15, y + ((i * 23) % 22) - 11); g.stroke(); } } } });
  return def(name, { paper: { ...PAPER, paint } }, (m) => m.place({ move: [0, h / 2, 0] }, () => m.of('paper').box(w, h, d, 0.007, { net, fine: 26, swell: (p, n) => {
    const y = p[1] / h + 0.5, out = 1 + 0.06 * Math.sin(y * Math.PI) - 0.02 * smooth(0.85, 1, y), k = Math.max(0, 1 - (p[0] / (w / 2)) ** 4), dent = (fbm(p[0] * 26 + 3, p[1] * 22, p[2] * 26, 3) - 0.5) * 0.0065 + (noise(p[0] * 70, p[1] * 60, p[2] * 70) - 0.5) * 0.0018, pinch = smooth(0.35, 0.02, Math.abs(y - 0.62)) * -0.004 * Math.abs(n[0]);
    return [p[0] * (1 + 0.02 * Math.sin(y * Math.PI)) + n[0] * (dent + pinch), p[1] + (Math.abs(n[1]) > 0.5 && p[1] > 0 ? dent * 0.6 : 0), p[2] * out + n[2] * dent * (0.5 + 0.5 * k)];
  } })));
}
export const flour = sacked('flour', [0.17, 0.298, 0.08], (g, w, h) => {
  fill(g, '#f8f4e8'); g.fillStyle = '#b8231c'; g.fillRect(0, 46, w, 9); g.fillRect(0, h - 56, w, 9); g.fillStyle = '#1f3f77'; g.fillRect(0, 58, w, 2.5); g.fillRect(0, h - 61, w, 2.5); g.fillStyle = '#b8231c'; g.beginPath(); g.arc(w / 2, 158, 66, 0, T); g.fill(); g.strokeStyle = '#d9a030'; g.lineWidth = 2.6; g.beginPath(); g.arc(w / 2, 158, 60, 0, T); g.stroke(); for (const s of [-1, 1]) for (const [x, t] of [[12, 0.2], [30, 0.5]]) wheat(g, w / 2 + s * x, 214, 86, { turn: s * t });
  g.fillStyle = '#f8f4e8'; g.save(); g.translate(w / 2, 170); g.fillRect(-78, -24, 156, 46); g.restore(); g.strokeStyle = '#1f3f77'; g.lineWidth = 1.6; g.strokeRect(w / 2 - 75, 149, 150, 40); brand(g, 'Old Mill', w / 2, 181, 25, { color: '#1f3f77', width: 136 }); type(g, 'ALL-PURPOSE', w / 2, 76, 11, { font: SERIF, color: '#1f3f77', width: 140 }); type(g, 'FLOUR', w / 2, 232, 0.1); type(g, 'FLOUR', w / 2, 262 - 26 + 4, 0.1);
  type(g, 'ENRICHED · BLEACHED · PRE-SIFTED', w / 2, h - 38, 6.6, { color: '#b8231c', width: 146 }); type(g, 'FLOUR', w / 2, 40, 27, { font: SERIF, color: '#b8231c', width: 130 }); type(g, 'NET WT 5 LB (2.26 kg)', w / 2, h - 20, 8, { color: '#1f3f77' });
}, (g, w, h) => { facts(g, 10, 30, 60, { serving: '1/4 cup (30g)', per: 75, calories: 110 }); small(g, 10, 158, 60, 4.6, 6, { heading: 'BAKE WITH IT' }); barcode(g, 12, h - 62, 56, 34, 14); });
export const sugar = sacked('sugar', [0.15, 0.252, 0.07], (g, w, h) => {
  fill(g, '#fbf9f2'); shade(g, [[0, '#6cc0ee'], [1, '#1f7ac0']], 0, 60, 0, 200, [0, 56, w, 138]); g.fillStyle = '#fbf9f2'; for (const [y, s] of [[56, 1], [194, -1]]) { g.beginPath(); for (let x = 0; x <= w; x += 2) g.lineTo(x, y + s * 5 * Math.sin(x / w * T * 1.5)); g.lineTo(w, y - s * 8); g.lineTo(0, y - s * 8); g.fill(); }
  const cube = (x, y, s) => { for (const [c, pts] of [['#ffffff', [[0, -s * 0.55], [s, -s], [0, -s * 1.45], [-s, -s]]], ['#dbe9f4', [[-s, -s], [0, -s * 0.55], [0, s * 0.6], [-s, s * 0.15]]], ['#b9d2e6', [[0, -s * 0.55], [s, -s], [s, s * 0.15], [0, s * 0.6]]]]) { g.fillStyle = c; g.beginPath(); for (const [a, b] of pts) g.lineTo(x + a, y + b); g.closePath(); g.fill(); } for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.9)' : 'rgba(120,160,190,0.35)'; g.fillRect(x + (((i * 37) % 100) / 50 - 1) * s * 0.9, y - s * 0.6 + ((i * 53) % 100) / 100 * s * 0.8, 0.9, 0.9); } };
  cube(56, 171, 14); cube(94, 173, 14); cube(75, 155, 14); type(g, 'PURE CANE', w / 2, 44, 13, { font: SERIF, color: '#1f7ac0', width: 120 }); brand(g, 'Sugar', w / 2, 99, 30, { color: '#fff', edges: [['#0f4f88', 2.4]], width: 120 }); type(g, 'GRANULATED', w / 2, 121, 7.5, { color: '#fff', spacing: 2 }); type(g, 'NET WT 4 LB (1.81 kg)', w / 2, h - 32, 8, { color: '#0f4f88' }); type(g, 'POUR · SCOOP · STIR', w / 2, h - 19, 6, { color: '#1f7ac0' });
}, (g, w, h) => { facts(g, 9, 28, 52, { serving: '1 tsp (4g)', per: 453, calories: 15 }); small(g, 9, 142, 52, 4.4, 5); barcode(g, 10, h - 56, 50, 32, 21); });

/** A loaf in its bag: the slices show through at one end, and it is tied at the other. */
export const bread = def('bread', {
  bag: { ...GLOSS, roughness: 0.24, paint: sheetOf(420, 300, (g, w, h) => {
    // Round the loaf (up), along it (across). The slices come through where nothing is printed.
    for (let x = 0; x < w; x += 9) { shade(g, [[0, '#a8662a'], [0.2, '#e9c084'], [0.8, '#efca92'], [1, '#a8662a']], x, 0, x + 9, 0, [x, 0, 9.2, h]); } shade(g, [[0, 'rgba(120,60,16,0)'], [0.36, 'rgba(120,60,16,0.1)'], [0.5, 'rgba(140,70,20,0.75)'], [0.64, 'rgba(120,60,16,0.1)'], [1, 'rgba(120,60,16,0)']], 0, 0, 0, h);
    shade(g, [[0, '#e33a2a'], [0.5, '#c4201c'], [1, '#e33a2a']], 0, 0, 0, h, [96, 0, 168, h]); for (const [x, c, k] of [[90, '#fff4d8', 6], [264, '#fff4d8', 6], [276, '#e6b23a', 3], [82, '#e6b23a', 3]]) { g.fillStyle = c; g.fillRect(x, 0, k, h); }
    for (const [side, turned] of [[82, Math.PI], [232, 0]]) at(g, 180, side, () => { g.scale(1, 0.77); g.translate(-180, 0); const y = 0; g.fillStyle = '#fff4d8'; g.beginPath(); g.ellipse(180, y, 72, 33, 0, 0, T); g.fill(); g.strokeStyle = '#e6b23a'; g.lineWidth = 2; g.stroke(); wheat(g, 128, y + 22, 40, { turn: -0.35 }); wheat(g, 232, y + 22, 40, { turn: 0.35 }); brand(g, "Baker's", 180, y - 2, 17, { color: '#c4201c', width: 92 }); type(g, 'WHITE BREAD', 180, y + 13, 9.4, { font: SERIF, color: '#5a2a0c', width: 84 }); type(g, 'ENRICHED · 20 OZ', 180, y + 23, 5.4, { color: '#5a2a0c' }); }, { turn: turned });
    facts(g, 300, 104, 44); barcode(g, 352, 122, 44, 28, 4);
  }, { grain: 3 }) }, crumb: { roughness: 0.95 }, tie: { roughness: 0.4, clearcoat: 0.3 },
}, (m) => {
  // Its cut across: flat under, square at the sides and domed over the top.
  const across = (a, k) => { const c = Math.sin(a), s = Math.cos(a), x = Math.sign(c) * Math.abs(c) ** 0.55, y = Math.sign(s) * Math.abs(s) ** 0.62; return [x * 0.062 * k * (1 + 0.1 * Math.max(0, s)), y > 0 ? y * 0.066 * k * (1 + 0.06 * Math.cos(c * 3)) : y * 0.052 * k]; }, long = 0.4;
  m.of('bag').sheet(m.n(96), m.n(56), (u, v) => {
    const X = -0.152 + long * u, a = -(v * 2 - 1) * Math.PI, neck = smooth(0.71, 0.875, u), flare = smooth(0.89, 1, u), k = lerp(1, 0.13, neck) + flare * 0.42 + (u < 0.045 ? -(1 - Math.sqrt(Math.max(0, 1 - (1 - u / 0.045) ** 2))) * 0.5 : 0), pleat = 1 + (0.16 * neck + 0.1 * flare) * Math.sin(a * 11 + u * 6) + 0.012 * Math.sin(u * 70) * (1 - neck) * smooth(0, 0.1, u) + 0.05 * (fbm(u * 14, Math.cos(a) * 2, Math.sin(a) * 2, 3) - 0.5);
    const [z, y] = across(a, k * pleat); return [X, 0.0545 + y * (1 - 0.06 * flare) + 0.008 * neck, z];
  }, { uv: (u, v) => [u, v], both: true });
  m.of('crumb').sheet(m.n(56), 3, (u, v) => { const [z, y] = across(-u * T, Math.max(0.001, v * 0.52)); return [-0.1515, 0.0545 + y, z]; }, { both: true, color: (p) => { const k = 0.8 + 0.35 * noise(p[1] * 420, p[2] * 420, 3); return [0.86 * k, 0.66 * k, 0.4 * k]; } });
  m.of('tie').place({ move: [0.195, 0.063, 0], rot: [0, 0, Math.PI / 2] }, () => m.sheet(m.n(40), m.n(8), (u, v) => { const a = u * T, b = v * T; return [(0.0105 + 0.0022 * Math.cos(b)) * Math.sin(a), 0.0034 * Math.sin(b), (0.0105 + 0.0022 * Math.cos(b)) * Math.cos(a)]; }, { color: rgbOf('#2468c8') }));
  for (const s of [-1, 1]) m.tube([[0.195, 0.074, 0.002], [0.198 + s * 0.006, 0.082, s * 0.006], [0.2 + s * 0.014, 0.084, s * 0.012]], 0.0016, { round: 7, color: rgbOf('#2468c8') });
}, 30000);

/** How far round the bar it is, of the whole way, at `v`: its corners are quickly passed, its flat sides are not. */
const ROUND = (() => { const at = (v) => { const a = v * T - Math.PI, q = (k) => Math.sign(k) * Math.abs(k) ** 0.42; return [q(Math.cos(a)) * 0.029, q(Math.sin(a)) * 0.0182]; }, way = [0]; for (let i = 1; i <= 400; i++) { const [a, b] = [at((i - 1) / 400), at(i / 400)]; way.push(way[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } return (v) => { const x = Math.max(0, Math.min(1, v)) * 400, i = Math.min(399, Math.floor(x)); return lerp(way[i], way[i + 1], x - i) / way[400]; }; })();
export const candybar = def('candybar', { wrap: { roughness: 0.2, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12, paint: sheetOf(238, 130, (g, w, h) => {
  shade(g, [[0, '#4a2010'], [0.5, '#7a3a1c'], [1, '#4a2010']], 0, 0, 0, h); for (const x of [0, w - 20]) { shade(g, [[0, '#f2d888'], [0.5, '#c4943a'], [1, '#f2d888']], x, 0, x + 20, 0, [x, 0, 20, h]); }
  const y = 32; g.fillStyle = '#e0a830'; g.beginPath(); g.moveTo(24, y + 26); g.lineTo(214, y + 14); g.lineTo(214, y + 20); g.lineTo(24, y + 32); g.fill(); brand(g, 'NUTTY', 84, y + 14, 25, { face: 'racing', color: '#fff', edges: [['#2a0e04', 3], ['#d8281c', 1.6]], turn: -0.06, width: 100 }); brand(g, 'Nougat', 168, y + 15, 21, { color: '#ffd23e', edges: [['#2a0e04', 2.4]], turn: -0.06, width: 78 }); type(g, 'MILK CHOCOLATE · PEANUTS · CARAMEL', w / 2, y + 29, 4.4, { color: '#fff', width: 130 }); type(g, 'NET WT 1.9 OZ', 204, y - 18, 3.4, { color: '#f2d888' }); facts(g, 30, 74, 26); barcode(g, 164, 88, 40, 26, 17); small(g, 64, 84, 90, 3.4, 8, { color: '#f2d888' });
}, { grain: 3, relief(g, w, h) { for (const x of [0, w - 16]) for (let i = 0; i < 16; i += 2) { g.fillStyle = '#d0d0d0'; g.fillRect(x + i, 0, 1, h); } } }) } }, (m) => m.of('wrap').sheet(m.n(80), m.n(48), (u, v) => {
  const x = (u - 0.5) * 0.236, end = smooth(0.098, 0.083, Math.abs(x)), a = v * T - Math.PI, c = Math.cos(a), s = Math.sin(a), sq = (q) => Math.sign(q) * Math.abs(q) ** 0.42, puff = 1 + 0.02 * Math.sin(x * 260) * end + 0.05 * (noise(x * 60, c * 3, s * 3) - 0.5);
  return [x, 0.0195 + sq(s) * lerp(0.0007, 0.0182, end) * puff * (s > 0 ? 1 + 0.06 * Math.cos(x * 130) : 1), sq(c) * lerp(0.0335, 0.029, end) * puff];
}, { both: true, uv: (u, v) => [u, ROUND(v)] }));

// ——————————————————————————————————————————————— tubs, tins, jars and bottles

/** A tub with a printed side and a pressed lid. `r0` to `r1` wide, `h` to the lid. */
function tubbed(name, r0, r1, h, side, lid, { lidColor = '#ffffff', high = 0.0125 } = {}) {
  const w = T * (r0 + r1) / 2 * 1000, R = r1 + 0.0032;
  return def(name, { tub: { ...LABEL, paint: sheetOf(w, h * 1000, side, { grain: 3 }) }, plain: { roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.25 }, lid: { ...LABEL, paint: sheetOf(R * 2000, R * 2000, (g, a) => { fill(g, lidColor); lid(g, a); }, { grain: 3 }) } }, (m) => {
    m.of('plain').turned([[0, 0.003], [r0 - 0.007, 0.003], [r0 - 0.004, 0], [r0 - 0.001, 0.0008], [r0, 0.003]], { color: [0.9, 0.9, 0.86] });
    m.of('tub').turned([[r0, 0.003], [lerp(r0, r1, 0.5), h / 2], [r1, h]], { round: 80 });
    const y = h - 0.001, c = rgbOf(lidColor); m.of('plain').turned([[r1, y - 0.003], [R, y - 0.003], [R + 0.0006, y - 0.0018], [R, y], [R, y + high - 0.003], [R - 0.0016, y + high]], { round: 96, ripple: (a, yy) => (yy > y && yy < y + high - 0.002 ? 1 + 0.004 * Math.sin(a * 70) : 1), color: c }).turned([[R - 0.0016, y + high], [R - 0.0045, y + high], [R - 0.006, y + high - 0.0024]], { round: 96, color: c });
    m.of('lid').sheet(m.n(72), 6, (u, v) => { const a = (u * 2 - 1) * Math.PI, q = (R - 0.006) * (1 - v); return [Math.sin(a) * q, y + high - 0.0024 + 0.0012 * Math.max(0, 1 - Math.abs(q / R - 0.55) * 14), Math.cos(a) * q]; }, { uv: (u, v) => { const a = (u * 2 - 1) * Math.PI, q = 0.5 * (1 - v) * 0.97; return [0.5 + Math.sin(a) * q, 0.5 - Math.cos(a) * q]; } });
  });
}
const twice = (fn) => (g, w, h) => { for (const x of [w * 0.5, 0, w]) { g.save(); g.translate(x, 0); fn(g, w, h); g.restore(); } facts(g, w * 0.215, h * 0.14, h * 0.4); barcode(g, w * 0.69, h * 0.3, h * 0.46, h * 0.36, 8); };

export const yogurt = tubbed('yogurt', 0.061, 0.0745, 0.129, (g, w, h) => { shade(g, [[0, '#fdfcf6'], [0.42, '#eef4fb'], [0.62, '#3f86d0'], [1, '#174c92']], 0, 0, 0, h); twice(() => { g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.moveTo(-60, 92); g.bezierCurveTo(-34, 66, -18, 96, 0, 76); g.bezierCurveTo(20, 58, 34, 92, 60, 84); g.bezierCurveTo(48, 116, -44, 120, -60, 92); g.fill(); for (const [x, y] of [[-22, 100], [-8, 94], [8, 100], [22, 95]]) { lump(g, x, y, 8, 7.6, '#33407e', { gloss: 0.45 }); g.strokeStyle = '#141a3e'; g.lineWidth = 0.9; g.beginPath(); g.arc(x, y - 2, 2, 0, T); g.stroke(); } type(g, 'STRAINED GREEK', 0, 21, 7, { color: '#174c92', spacing: 1 }); brand(g, 'Alpine', 0, 48, 24, { color: '#174c92', width: 96 }); type(g, 'WHOLE MILK YOGURT', 0, 61, 7.6, { font: SERIF, color: '#c8202a', width: 92 }); type(g, 'NET WT 32 OZ (907g)', 0, 122, 5, { color: '#fff' }); })(g, w, h); }, (g, w) => { shade(g, [[0, '#3f86d0'], [1, '#174c92']], 0, 0, w, w); brand(g, 'Alpine', w / 2, w * 0.52, 30, { color: '#fff', width: 110 }); type(g, 'WHOLE MILK YOGURT', w / 2, w * 0.62, 8, { color: '#dcecff', width: 100 }); }, { lidColor: '#1c559e' });
export const sourcream = tubbed('sourcream', 0.055, 0.066, 0.104, (g, w, h) => { fill(g, '#fdfcf6'); shade(g, [[0, '#4fa84c'], [1, '#1f6a2a']], 0, 40, 0, 88, [0, 38, w, 48]); g.fillStyle = '#d9b03a'; g.fillRect(0, 35, w, 1.8); g.fillRect(0, 87.5, w, 1.8); twice(() => { type(g, 'GRADE A CULTURED', 0, 24, 6.4, { color: '#1f6a2a', spacing: 0.8 }); brand(g, 'Meadow', 0, 62, 21, { color: '#fff', edges: [['#0f4418', 1.8]], width: 92 }); type(g, 'SOUR CREAM', 0, 78, 10.5, { font: SERIF, color: '#fff', width: 84 }); type(g, 'NET WT 16 OZ (454g)', 0, 97, 4.8, { color: '#1f6a2a' }); })(g, w, h); }, (g, w) => { shade(g, [[0, '#4fa84c'], [1, '#1f6a2a']], 0, 0, w, w); brand(g, 'Meadow', w / 2, w * 0.5, 25, { color: '#fff', width: 100 }); type(g, 'SOUR CREAM', w / 2, w * 0.62, 10, { font: SERIF, color: '#fff' }); }, { lidColor: '#2a7a34' });
export const icecream = tubbed('icecream', 0.072, 0.088, 0.122, (g, w, h) => {
  shade(g, [[0, '#6a3fa0'], [0.5, '#472478'], [1, '#2a1250']], 0, 0, 0, h); g.fillStyle = '#f8eed4'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 3) g.lineTo(x, h - 32 - 7 * Math.sin(x / w * T * 6) - 4 * Math.sin(x / w * T * 11)); g.lineTo(w, h); g.fill();
  twice(() => { for (const [x, y, r] of [[-26, 93, 21], [24, 94, 21], [0, 80, 24]]) { lump(g, x, y, r, r * 0.92, '#f4e3b2', { dark: 0.2, gloss: 0.6 }); for (let i = 0; i < 26; i++) { const a = i * 2.4, d = Math.sqrt(i / 26) * r * 0.85; if (i % 3 === 0) { g.fillStyle = 'rgba(60,34,10,0.75)'; g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.9, 0.8, 0.5); } else { g.strokeStyle = i % 2 ? 'rgba(255,253,240,0.8)' : 'rgba(196,164,96,0.55)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(x, y + r * 0.35, r * (0.2 + 0.72 * i / 26), r * (0.2 + 0.95 * i / 26), 0, 3.7 + 0.5 * Math.sin(i), 5.2 + 0.5 * Math.sin(i * 3)); g.stroke(); } } } brand(g, 'Frosty Lane', 0, 34, 19, { color: '#ffe9a8', width: 118, edges: [['#1c0a3a', 1.6]] }); type(g, 'VANILLA BEAN ICE CREAM', 0, 47, 7.4, { font: SERIF, color: '#fff', width: 112 }); type(g, 'NET 48 FL OZ (1.42 L)', 0, 118, 4.8, { color: '#472478' }); })(g, w, h);
}, (g, w) => { fill(g, '#f8eed4'); g.strokeStyle = '#6a3fa0'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, w / 2, w * 0.4, 0, T); g.stroke(); brand(g, 'Frosty Lane', w / 2, w * 0.5, 25, { color: '#472478', width: 126 }); type(g, 'VANILLA BEAN', w / 2, w * 0.61, 9, { font: SERIF, color: '#6a3fa0' }); }, { lidColor: '#f8eed4', high: 0.016 });

/** Something in a jar or a bottle: a clear shell, what is in it, the paper round it and the lid that is screwed on. */
const threaded = (m, r, y, h, hex, teeth = 60) => { const c = rgbOf(hex); m.turned([[r * 0.96, y - 0.0052], [r * 1.01, y - 0.0052], [r * 1.01, y - 0.0014], [r * 0.985, y - 0.0012]], { round: 72, color: c }).turned([[r * 0.98, y], [r, y + 0.0008], [r, y + h - 0.0035], [r * 0.985, y + h - 0.0012], [r * 0.95, y + h], [r * 0.6, y + h + 0.0004], [0, y + h + 0.0004]], { round: Math.min(140, teeth * 2), ripple: (a, yy) => (yy > y + 0.0004 && yy < y + h - 0.0025 ? 1 + 0.011 * Math.sin(a * teeth) : 1), color: c }); };
const banded = (m, r, y0, y1) => m.turned([[r, y0], [r, y1]], { round: 96 });

export const peanutbutter = def('peanutbutter', {
  fill: { roughness: 0.62, clearcoat: 0.9, clearcoatRoughness: 0.06 }, label: { ...LABEL, paint: sheetOf(T * 51.5, 66, (g, w, h) => { shade(g, [[0, '#d8281c'], [1, '#961410']], 0, 0, 0, h); g.fillStyle = '#f5c93a'; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3); for (const x of [0, w / 2, w]) { g.save(); g.translate(x, 0); g.fillStyle = '#1f3f8a'; g.beginPath(); g.ellipse(0, 27, 48, 19, -0.05, 0, T); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.stroke(); brand(g, 'Nutter', 0, 34, 17, { color: '#fff', width: 78, turn: -0.05 }); type(g, 'CREAMY PEANUT BUTTER', 0, 54.5, 6.4, { color: '#ffe9a8', width: 78 }); type(g, 'NET WT 16 OZ (454g)', 0, 61, 3.7, { color: '#fff' }); for (const [px, t] of [[-51, 0.6], [51, -0.5]]) at(g, px, 46, () => { lump(g, -4.4, 0, 5.4, 4.4, '#dba65a'); lump(g, 4.4, 0, 5.8, 4.8, '#dba65a', { shadow: 0 }); g.strokeStyle = 'rgba(110,64,16,0.55)'; g.lineWidth = 0.4; for (let i = -9; i < 10; i += 2.4) { g.beginPath(); g.moveTo(i, -3.6); g.lineTo(i, 3.6); g.stroke(); } }, { turn: t }); g.restore(); } facts(g, w * 0.215, 6, 32); barcode(g, w * 0.7, 18, 36, 26, 2); }, { grain: 3 }) }, cap: { roughness: 0.4, clearcoat: 0.3 },
}, (m) => {
  m.of('fill').turned([[0, 0.004], [0.034, 0.004], [0.04, 0], [0.0465, 0.002], [0.0505, 0.008], [0.051, 0.03], [0.051, 0.106], [0.0495, 0.113], [0.0455, 0.119], [0.0435, 0.123]], { round: 88, color: (p) => { const k = 0.94 + 0.12 * fbm(p[0] * 40, p[1] * 22, p[2] * 40, 3); return [0.53 * k, 0.27 * k, 0.075 * k]; } });
  m.of('label'); banded(m, 0.0515, 0.034, 0.1); m.of('cap'); threaded(m, 0.0492, 0.1235, 0.029, '#c8241c', 64);
});

export const beans = def('beans', {
  tin: { roughness: 0.26, metalness: 1 }, label: { ...LABEL, paint: sheetOf(T * 51, 112, (g, w, h) => {
    shade(g, [[0, '#2f7a38'], [0.5, '#1e5a2a'], [1, '#0f3818']], 0, 0, 0, h); g.fillStyle = '#e6b83a'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4); for (const x of [0, w / 2, w]) { g.save(); g.translate(x, 0); bowl(g, 0, 74, 29, PIECES.bean(4.7), { count: 120, trim: '#c8202a', heap: 0.48 }); g.fillStyle = '#c8202a'; g.beginPath(); g.moveTo(-56, 14); g.quadraticCurveTo(0, 4, 56, 14); g.lineTo(52, 40); g.quadraticCurveTo(0, 30, -52, 40); g.fill(); g.strokeStyle = '#e6b83a'; g.lineWidth = 1.2; g.stroke(); brand(g, 'La Esquina', 0, 30, 16, { color: '#fff', width: 92 }); type(g, 'BLACK BEANS', 0, 49, 10.5, { font: SERIF, color: '#fff', width: 90 }); type(g, 'NET WT 15.5 OZ (439g)', 0, h - 7, 4.2, { color: '#ffe9a8' }); g.restore(); } facts(g, w * 0.21, 10, 44, { serving: '1/2 cup (130g)', calories: 110 }); barcode(g, w * 0.7, 34, 40, 30, 11);
  }, { grain: 4 }) },
}, (m) => {
  const steel = [0.78, 0.79, 0.8], rib = (y) => 0.0498 - 0.0011 * Math.max(0, Math.sin(y * 1450));
  m.of('tin').turned([[0, 0.0022], [0.043, 0.0022], [0.0455, 0.0012], [0.048, 0.0012], [0.0485, 0], [0.0508, 0.0002], [0.0512, 0.002], [0.0505, 0.0042], [0.0496, 0.005], ...Array.from({ length: 5 }, (_, i) => [0.0498, 0.006 + i * 0.002])], { round: 88, color: steel, crease: 1.1 });
  m.turned([...Array.from({ length: 13 }, (_, i) => { const y = 0.124 + i * 0.0009; return [rib(y), y]; }), [0.0505, 0.1352], [0.0514, 0.137], [0.0512, 0.1392], [0.0502, 0.14], [0.0485, 0.1396], [0.048, 0.1372]], { round: 88, color: steel, crease: 1.1 }).turned([[0.048, 0.1372], [0.0445, 0.1372], [0.044, 0.1382], [0.036, 0.1382], [0.035, 0.1376], [0.012, 0.1376], [0, 0.1376]], { round: 88, color: steel });
  // The ring to pull it by.
  m.sheet(m.n(48), m.n(10), (u, v) => { const a = u * T, b = v * T, r = 0.0105 + 0.0021 * Math.cos(b); return [Math.sin(a) * r * 0.9, 0.1408 + 0.0011 * Math.sin(b), 0.014 + Math.cos(a) * r * 1.15]; }, { color: [0.86, 0.87, 0.88] }).place({ move: [0, 0.1392, 0.034] }, () => m.turned([[0.0032, -0.0012], [0.0032, 0.0008], [0.002, 0.0016], [0, 0.0017]], { round: 24, color: steel })).place({ move: [0, 0.1403, 0.03] }, () => m.box(0.0075, 0.0012, 0.013, 0.0006, { color: [0.86, 0.87, 0.88] }));
  m.of('label'); banded(m, 0.0508, 0.0145, 0.1262);
});

export const oats = def('oats', {
  tube: { ...CARD, paint: sheetOf(T * 55, 197, (g, w, h) => { shade(g, [[0, '#2a5fb4'], [0.6, '#1a4488'], [1, '#0e2a5a']], 0, 0, 0, h); g.fillStyle = '#f7eed6'; g.fillRect(0, 0, w, 24); g.fillStyle = '#c8202a'; g.fillRect(0, 24, w, 4); g.fillRect(0, h - 12, w, 4); for (const x of [0, w / 2, w]) { g.save(); g.translate(x, 0); type(g, '100% WHOLE GRAIN', 0, 16, 8, { color: '#1a4488', spacing: 0.6 }); g.fillStyle = '#f7eed6'; g.beginPath(); g.ellipse(0, 68, 60, 31, 0, 0, T); g.fill(); g.strokeStyle = '#d9a83a'; g.lineWidth = 2; g.stroke(); brand(g, 'Highland', 0, 70, 22, { color: '#1a4488', width: 100 }); type(g, 'ROLLED OATS', 0, 86, 10.5, { font: SERIF, color: '#c8202a', width: 92 }); bowl(g, 0, 136, 41, PIECES.oat(5.6), { count: 170, trim: '#c8202a', heap: 0.42 }); type(g, 'NET WT 42 OZ (1.19 kg)', 0, h - 16, 5.4, { color: '#fff' }); g.restore(); } facts(g, w * 0.205, 40, 58, { serving: '1/2 cup dry (40g)', per: 30, calories: 150 }); barcode(g, w * 0.7, 70, 50, 34, 16); small(g, w * 0.7, 118, 50, 4.4, 8, { color: '#fff', heading: 'STOVE TOP' }); }) }, rim: { roughness: 0.85 }, lid: { roughness: 0.42, clearcoat: 0.3 },
}, (m) => {
  m.of('rim').turned([[0, 0.003], [0.052, 0.003], [0.053, 0], [0.0555, 0], [0.056, 0.002], [0.0555, 0.005], [0.055, 0.0052]], { round: 88, color: [0.62, 0.48, 0.32] }); m.of('tube'); banded(m, 0.055, 0.005, 0.202);
  const red = rgbOf('#c8241c'); m.of('lid').turned([[0.055, 0.2], [0.0575, 0.2], [0.0582, 0.2012], [0.0578, 0.216], [0.0565, 0.2182], [0.0545, 0.2186], [0.053, 0.2162], [0.04, 0.2162], [0.0385, 0.2172], [0.02, 0.2172], [0.019, 0.2162], [0, 0.2162]], { round: 100, color: red });
});

const CLEAR = { roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, opacity: 0.16, depthWrite: false };
const petal = (y0) => (a, y) => 1 + 0.075 * Math.cos(a * 5) * smooth(y0, 0, y);
export const cola = def('cola', {
  drink: { roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 }, label: { ...LABEL, clearcoat: 0.8, paint: sheetOf(T * 89, 176, (g, w, h) => {
    shade(g, [[0, '#ee2a30'], [0.5, '#c8101c'], [1, '#8a0810']], 0, 0, 0, h); g.lineWidth = 13; g.strokeStyle = '#fff'; g.beginPath(); for (let x = -10; x <= w + 10; x += 4) g.lineTo(x, h * 0.72 + 15 * Math.sin(x / w * T * 4)); g.stroke(); g.lineWidth = 3; g.beginPath(); for (let x = -10; x <= w + 10; x += 4) g.lineTo(x, h * 0.83 + 15 * Math.sin(x / w * T * 4)); g.stroke(); g.fillStyle = '#fff'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
    for (const x of [0, w / 2, w]) { g.save(); g.translate(x, 0); brand(g, 'Cola', 0, h * 0.545, 58, { color: '#fff', turn: -0.12, width: 150, shadow: ['rgba(70,0,8,0.55)', 2, 4] }); type(g, 'THE ORIGINAL', 0, 20, 9, { color: '#ffd8d8', spacing: 2 }); type(g, '2 LITERS (2.1 QT)', 0, h - 11, 7, { color: '#fff' }); for (const [a, b, r] of [[-74, 52, 4], [-66, 66, 2.4], [78, 60, 4.6], [70, 42, 2.6], [84, 78, 2.2]]) { g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 0.9; g.beginPath(); g.arc(a, b, r, 0, T); g.stroke(); } g.restore(); } facts(g, w * 0.225, 12, 52, { serving: '12 fl oz (360mL)', calories: 140 }); barcode(g, w * 0.7, 26, 60, 40, 19); small(g, w * 0.7, 78, 62, 4.6, 6, { color: '#fff' });
  }, { grain: 2 }) }, pet: CLEAR, cap: { roughness: 0.36, clearcoat: 0.4 },
}, (m) => {
  const dark = (p) => { const k = 1 + 1.6 * smooth(0.07, 0.09, Math.hypot(p[0], p[2])) * 0; return [0.028 * k, 0.008 * k, 0.004 * k]; }, body = [[0, 0.012], [0.03, 0.008], [0.052, 0], [0.068, 0.004], [0.082, 0.018], [0.0885, 0.042], [0.088, 0.09], [0.088, 0.3], [0.0868, 0.315], [0.082, 0.334], [0.0735, 0.354], [0.0615, 0.373], [0.0475, 0.39], [0.034, 0.404], [0.024, 0.415], [0.0192, 0.424], [0.0178, 0.432]], inner = body.slice(0, -5).map(([r, y]) => [Math.max(0, r - 0.0016), y + 0.001]);
  m.of('drink').turned([...inner, [0, inner.at(-1)[1]]], { round: 90, ripple: petal(0.05), color: dark }); m.of('label'); banded(m, 0.0889, 0.112, 0.288); m.of('pet').turned([...body, [0.0215, 0.4335], [0.0215, 0.437], [0.0168, 0.4385], [0.0168, 0.448]], { round: 90, ripple: petal(0.05), color: [0.05, 0.06, 0.06] }); m.of('cap'); threaded(m, 0.0212, 0.4452, 0.0215, '#c8141e', 48);
}, 30000);
export const water = def('water', {
  drink: { roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, opacity: 0.42, depthWrite: false }, label: { ...LABEL, clearcoat: 0.7, paint: sheetOf(T * 61, 92, (g, w, h) => { shade(g, [[0, '#0f3f86'], [0.45, '#2a86cc'], [0.75, '#a8e0f8'], [1, '#e8f8ff']], 0, 0, 0, h); for (const [k, c, y] of [[7, '#8fb8dc', 66], [5, '#dceefa', 72]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += w / 160) { const p = Math.abs(((x / w * k * 2) % 2) - 1); g.lineTo(x, y - 30 * p * (0.8 + 0.2 * Math.sin(x / w * T)) - 2.2 * Math.sin(x * 0.9)); } g.lineTo(w, h); g.fill(); } for (const x of [0, w / 2, w]) { g.save(); g.translate(x, 0); type(g, 'NATURAL SPRING', 0, 13, 5.8, { color: '#cfeaff', spacing: 1.4 }); brand(g, 'Glacier', 0, 38, 22, { color: '#fff', width: 96, edges: [['#0f3f86', 1.4]] }); type(g, 'WATER', 0, 53, 12, { font: SERIF, color: '#fff', spacing: 5 }); type(g, '1 LITER (33.8 FL OZ)', 0, h - 5, 4.8, { color: '#0f3f86' }); g.restore(); } barcode(g, w * 0.225, 34, 34, 24, 23); small(g, w * 0.7, 40, 44, 3.6, 7, { color: '#0f3f86' }); }, { grain: 2 }) }, pet: CLEAR, cap: { roughness: 0.36, clearcoat: 0.4 },
}, (m) => {
  const groove = (y) => (y > 0.022 && y < 0.082) || (y > 0.206 && y < 0.226) ? -0.0016 * (0.5 - 0.5 * Math.cos(y * T / 0.012)) : 0, side = Array.from({ length: 60 }, (_, i) => { const y = 0.02 + 0.206 * i / 59; return [0.0598 + groove(y), y]; }), body = [[0, 0.009], [0.022, 0.006], [0.038, 0], [0.051, 0.004], [0.0575, 0.012], ...side, [0.0575, 0.24], [0.0505, 0.256], [0.041, 0.272], [0.0305, 0.286], [0.0225, 0.298], [0.0185, 0.307], [0.0175, 0.315]], inner = body.slice(0, -4).map(([r, y]) => [Math.max(0, r - 0.0018), y + 0.0012]);
  m.of('drink').turned([...inner, [0, inner.at(-1)[1]]], { round: 72, ripple: petal(0.03), color: [0.42, 0.74, 0.86] }); m.of('label'); banded(m, 0.0605, 0.098, 0.19); m.of('pet').turned([...body, [0.0208, 0.3165], [0.0208, 0.3198], [0.0165, 0.321], [0.0165, 0.331]], { round: 72, ripple: petal(0.03), color: [0.18, 0.34, 0.42] }); m.of('cap'); threaded(m, 0.0205, 0.3275, 0.02, '#1558b0', 44);
}, 40000);

/** Cheese in its film: the block itself, sharp at its edges, with the paper stuck on the front. */
export const cheddar = def('cheddar', {
  cheese: { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }, label: { ...LABEL, paint: sheetOf(150, 62, (g, w, h) => { shade(g, [[0, '#2a2624'], [1, '#0f0d0c']], 0, 0, 0, h); g.strokeStyle = '#d9a83a'; g.lineWidth = 1.6; g.strokeRect(3.5, 3.5, w - 7, h - 7); type(g, 'AGED 12 MONTHS', w / 2, 15, 6.4, { color: '#d9a83a', spacing: 1.4 }); brand(g, 'Barn & Vale', w / 2, 34, 17, { color: '#fff', width: 126 }); type(g, 'EXTRA SHARP CHEDDAR', w / 2, 46, 8, { font: SERIF, color: '#ffc85a', width: 122 }); type(g, 'NET WT 16 OZ (1 LB) 454g', w / 2, 55, 4.6, { color: '#e8dcc0' }); }) }, film: { ...CLEAR, opacity: 0.14 },
}, (m) => {
  const tone = (p) => { const k = 0.93 + 0.12 * fbm(p[0] * 34, p[1] * 34, p[2] * 34, 3); return [0.88 * k, 0.37 * k, 0.045 * k]; }, lumpy = (k) => (p, n) => { const q = k * (fbm(p[0] * 40, p[1] * 40, p[2] * 40, 3) - 0.5); return p.map((v, i) => v + n[i] * q); };
  m.of('cheese').place({ move: [0, 0.045, 0] }, () => m.box(0.17, 0.09, 0.038, 0.003, { color: tone, fine: 24, swell: lumpy(0.0016) }));
  m.of('label').place({ move: [0, 0.045, 0.0232] }, () => m.panel([-0.074, -0.031, 0], [0.074, -0.031, 0], [0.074, 0.031, 0], [-0.074, 0.031, 0]));
  m.of('film').place({ move: [0, 0.0455, 0] }, () => m.box(0.174, 0.091, 0.0415, 0.0035, { fine: 24, swell: lumpy(0.003) }));
  for (const s of [-1, 1]) m.place({ move: [s * 0.093, 0.045, 0] }, () => m.sheet(4, m.n(20), (u, v) => [(u - 0.5) * 0.016, (v - 0.5) * 0.084, 0.002 * Math.sin(v * 40 + u * 5)], { both: true }));
}, 30000);
