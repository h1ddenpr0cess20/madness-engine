/** What is on: the television's channels, and the one conversation he is not having. Each is drawn on a canvas, and has the color it throws into the room. */
import { hash, mix } from './montage.js';

const TAU = 2 * Math.PI, W = 512, H = 384;
const fill = (g, c, x = 0, y = 0, w = W, h = H) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, blob = (g, c, points) => { g.fillStyle = c; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
const words = (g, text, x, y, size, color, { font = '900', align = 'center', family = 'Arial, Helvetica, sans-serif', squeeze = null } = {}) => { g.font = `${font} ${size}px ${family}`; g.textAlign = align; g.fillStyle = color; if (squeeze) g.fillText(text, x, y, squeeze); else g.fillText(text, x, y); };

/** name: { light (sRGB hex, what it throws), draw(g, t) (t: seconds, stepped as he is) }. */
export const CHANNELS = {
  snow: { light: '#8fa5ad', draw(g, t) { const n = Math.floor(t * 24); fill(g, '#1b2022'); for (let y = 0; y < H; y += 6) for (let x = 0; x < W; x += 8) { const v = hash(x * 0.37 + y * 1.13 + n * 3.1); g.fillStyle = v > 0.62 ? '#c3cdd0' : v > 0.4 ? '#6d797d' : '#22292b'; g.fillRect(x, y, 8 + 10 * hash(v * 99), 6); } fill(g, 'rgba(220,230,232,0.35)', 0, ((t * 260) % (H + 80)) - 80, W, 44); } },
  // The movie: somebody at a window, waiting for a car.
  movie: { light: '#6f8fa8', draw(g, t) {
    fill(g, '#1a242c'); for (let i = 0; i < 12; i++) fill(g, i % 2 ? '#93adbd' : '#5f7a8b', 250, 18 + i * 30, 262, 15); const car = (t * 0.33) % 1, x = mix(560, 190, car); g.globalAlpha = 0.55; for (let i = 0; i < 12; i++) fill(g, '#dce9ee', x, 18 + i * 30, 90, 15); g.globalAlpha = 1;
    blob(g, '#0b1013', [[0, 384], [0, 250], [60, 218], [96, 196], [92, 150], [82, 118], [96, 66], [142, 42], [190, 52], [214, 88], [212, 116], [232, 148], [214, 158], [216, 184], [196, 204], [172, 206], [176, 226], [262, 262], [300, 384]]); blob(g, '#43596a', [[212, 116], [232, 148], [214, 158], [216, 184], [196, 204], [190, 170], [200, 136]]);
    fill(g, '#000000', 0, 0, W, 34); fill(g, '#000000', 0, 350, W, 34);
  } },
  // The shopping channel: a knife that nobody needs.
  sale: { light: '#c98a54', draw(g, t) {
    fill(g, '#7a3417'); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + t * 0.4; blob(g, '#a85a24', [[256, 170], [256 + 500 * Math.cos(a), 170 + 500 * Math.sin(a)], [256 + 500 * Math.cos(a + 0.2), 170 + 500 * Math.sin(a + 0.2)]]); }
    g.save(); g.translate(256, 158); g.rotate(-0.32 + 0.12 * Math.sin(t * 2.2)); blob(g, '#1d1612', [[-196, -20], [-60, -22], [-60, 20], [-190, 26]]); blob(g, '#e6e2d2', [[-60, -28], [150, -26], [204, 4], [150, 26], [-60, 26]]); blob(g, '#a9a594', [[-60, 8], [190, 6], [150, 26], [-60, 26]]); for (const x of [-160, -120, -84]) { g.fillStyle = '#c8bfa4'; g.beginPath(); g.arc(x, 0, 6, 0, TAU); g.fill(); } g.restore();
    fill(g, '#1b1110', 0, 282, W, 102); if (Math.floor(t * 2) % 2) words(g, 'CALL NOW', 256, 366, 40, '#f3d15c'); else words(g, 'OPERATORS ARE BORED', 256, 364, 32, '#e8dcc0', { squeeze: 460 }); words(g, '$19.95', 256, 326, 44, '#f6ecd0');
  } },
  // The psychic: it turns, and it does not stop.
  spiral: { light: '#9a6fb0', draw(g, t) { fill(g, '#d5c4dc'); g.fillStyle = '#3a1c4c'; spiral(g, 256, 192, 340, t * 2.6, 3); g.fillStyle = '#f0e6d8'; g.beginPath(); g.arc(256, 192, 15, 0, TAU); g.fill(); fill(g, '#22102e', 0, 330, W, 54); words(g, 'SHE KNOWS YOU ARE AWAKE', 256, 367, 28, '#e4d2ea', { squeeze: 470 }); } },
  // Fish.
  fish: { light: '#4f9a94', draw(g, t) {
    fill(g, '#0d3b40'); for (let i = 0; i < 7; i++) blob(g, i % 2 ? '#16545a' : '#1a636a', [[i * 90 - 60 + 20 * Math.sin(t + i), 0], [i * 90 - 10 + 20 * Math.sin(t + i), 0], [i * 90 - 120, 384], [i * 90 - 210, 384]]);
    for (let i = 0; i < 5; i++) { const s = [1.5, 0.7, 1, 0.55, 0.8][i], x = ((t * (26 + 14 * hash(i)) + 640 * hash(i + 3)) % 760) - 120, y = 70 + 230 * hash(i + 7) + 8 * Math.sin(t * 1.7 + i), f = 8 * Math.sin(t * 9 + i); g.save(); g.translate(x, y); g.scale(s, s); blob(g, i % 2 ? '#0a2023' : '#d9a24e', [[62, 0], [40, -20], [0, -27], [-36, -9], [-66, -26 + f], [-58, 0], [-66, 26 + f], [-36, 9], [0, 25], [40, 18]]); blob(g, i % 2 ? '#0a2023' : '#f0dfb4', [[24, -24], [12, -27], [6, 25], [18, 23]]); g.fillStyle = '#0a1214'; g.beginPath(); g.arc(44, -5, 4, 0, TAU); g.fill(); g.restore(); }
    for (let i = 0; i < 5; i++) { g.strokeStyle = '#8fc9c4'; g.lineWidth = 3; g.beginPath(); g.arc(420 + 12 * Math.sin(t * 3 + i * 2), 384 - ((t * 60 + i * 90) % 430), 5 + 2 * i, 0, TAU); g.stroke(); }
  } },
  // Nothing on this one until six.
  card: { light: '#a7a78c', draw(g) { fill(g, '#5b5f56'); ['#b9b8a4', '#b7a63e', '#4aa39c', '#4c9444', '#9a4f8c', '#a53a2e', '#2f3f8c'].forEach((c, i) => fill(g, c, 64 + i * 55, 60, 55, 190)); for (let i = 0; i < 6; i++) fill(g, ['#141614', '#d8d6c4'][i % 2], 64 + i * 64, 250, 65, 34); g.strokeStyle = '#d8d6c4'; g.lineWidth = 5; g.beginPath(); g.arc(256, 192, 172, 0, TAU); g.stroke(); fill(g, '#141614', 136, 292, 240, 44); words(g, 'BACK AT 6 AM', 256, 324, 28, '#e4e2d0', { font: '700' }); } },
};
/** An `arms`-armed spiral, filled. */
export function spiral(g, x, y, r, turn, arms = 3) { for (let a = 0; a < arms; a++) { g.beginPath(); const from = turn + (a / arms) * TAU, n = 46; for (let i = 0; i <= n; i++) { const u = i / n, q = from + 5.2 * Math.sqrt(u) * 1.6; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(q) * r * u, y + Math.sin(q) * r * u); } for (let i = n; i >= 0; i--) { const u = i / n, q = from + 5.2 * Math.sqrt(u) * 1.6 + Math.PI / arms; g.lineTo(x + Math.cos(q) * r * u, y + Math.sin(q) * r * u); } g.fill(); } }

/** The set `on` channel `name`; `since`: seconds since it came on; `off`: seconds since it was put off. */
export function drawTV(tv, { name, t, since = 9, off = null }) {
  const { g } = tv; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  if (off !== null && off >= 0) {
    fill(g, '#000000'); const w = off < 0.12 ? W : W * Math.exp(-(off - 0.12) / 0.09), h = off < 0.12 ? mix(H, 6, (off / 0.12) ** 0.5) : 6;
    if (off < 1.1) { fill(g, '#dfeef0', (W - w) / 2, (H - h) / 2, w, h); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(W / 2, H / 2, 7 * Math.max(0, 1 - off / 1.1), 0, TAU); g.fill(); }
  } else {
    CHANNELS[name].draw(g, t);
    // It rolls once as it comes on, and says which it is.
    if (since < 0.17) { const roll = H * (0.55 - since * 2); g.drawImage(tv.c, 0, 0, W, H - roll, 0, roll, W, H - roll); fill(g, '#dfe8ea', 0, roll - 16, W, 12); }
    if (since < 1.5) words(g, String(2 + Object.keys(CHANNELS).indexOf(name) * 9).padStart(2, '0'), 478, 58, 46, '#7dff8a', { align: 'right', font: '700', family: 'Consolas, Menlo, monospace' });
  }
  tv.map.needsUpdate = true;
}

/** What he has written so far, and nobody has answered. `at`: the seconds past 3:07 it says it is. */
export function drawPC(pc, { text = '', t = 0, clock = '3:07 AM', sent = [] }) {
  const { g } = pc, W2 = 640, H2 = 480, UI = 'Tahoma, Verdana, "DejaVu Sans", sans-serif', say = (s, x, y, size, c, font = '400', align = 'left') => words(g, s, x, y, size, c, { font, align, family: UI });
  g.setTransform(1, 0, 0, 1, 0, 0);
  // A desktop, as they were: a hill, a bar along the bottom.
  fill(g, '#4d78a8', 0, 0, W2, H2); fill(g, '#7fa3c4', 0, 150, W2, 120); g.fillStyle = '#4b7a3c'; g.beginPath(); g.moveTo(0, 330); g.quadraticCurveTo(240, 215, 640, 330); g.lineTo(640, 480); g.lineTo(0, 480); g.fill();
  for (let i = 0; i < 4; i++) { fill(g, ['#d8cf9c', '#b9c2c6', '#c4a25c', '#aab7bd'][i], 20, 22 + i * 74, 34, 30); say(['my docs', 'the bin', 'music', 'DO NOT'][i], 37, 68 + i * 74, 11, '#f4f6f4', '400', 'center'); }
  fill(g, '#2f5a9c', 0, 450, W2, 30); fill(g, '#4c8a3c', 0, 450, 84, 30); say('begin', 42, 471, 17, '#ffffff', '700', 'center'); fill(g, '#4672b4', 96, 454, 150, 23); say('nite0wl_', 108, 470, 13, '#eef3f8'); fill(g, '#3f86bb', 548, 450, 92, 30); say(clock, 594, 470, 14, '#ffffff', '400', 'center');
  // The window.
  const [x, y, w, h] = [98, 26, 510, 400]; fill(g, 'rgba(0,0,0,0.35)', x + 6, y + 6, w, h); fill(g, '#2c5cb0', x, y, w, h); fill(g, '#e4e0d0', x + 4, y + 32, w - 8, h - 36); say('nite0wl_ - Instant Message', x + 14, y + 22, 16, '#ffffff', '700'); for (const [i, c] of ['#5c86cc', '#5c86cc', '#c4503c'].entries()) fill(g, c, x + w - 78 + i * 25, y + 6, 21, 20);
  fill(g, '#ffffff', x + 14, y + 44, w - 28, 196); fill(g, '#ffffff', x + 14, y + 276, w - 28, 70); fill(g, '#d2cdb9', x + 14, y + 248, w - 28, 22); say('A   A   B  I  U    :)', x + 24, y + 265, 14, '#4a4638', '700');
  say('nite0wl_ is away', x + 26, y + 72, 17, '#8a867a', '700'); say('"asleep like a normal person"', x + 26, y + 97, 17, '#8a867a', 'italic 400');
  sent.forEach((line, i) => { say('angst:', x + 26, y + 132 + i * 26, 18, '#b8352a', '700'); say(line, x + 94, y + 132 + i * 26, 18, '#1c1c1c'); });
  say(text, x + 26, y + 318, 34, '#101418'); g.font = `400 34px ${UI}`; const end = x + 27 + g.measureText(text).width; if (Math.floor(t * 2.4) % 2 === 0) fill(g, '#101418', end, y + 290, 3, 36);
  fill(g, '#cfcab6', x + w - 100, y + 354, 84, 34); say('Send', x + w - 58, y + 377, 17, text ? '#26241e' : '#98937f', '700', 'center');
  pc.map.needsUpdate = true;
}
