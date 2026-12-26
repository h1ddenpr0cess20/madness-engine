/**
 * What is painted on the truck and its trailer, drawn from the side in meters: z along, y up, the same on both sides. It is in the paint
 * itself, so nothing lies over anything.
 */
import { CANVAS } from './finish.js';

const TAU = Math.PI * 2;
/** The schemes, for `scheme` and for a trailer's `livery`. */
export const SEMI_SCHEMES = Object.freeze(['plain', 'sweep', 'bands', 'two-tone', 'fade', 'flames', 'sunburst']);

/** Claude's burst about (z, y), its longest ray `r`: a path of blunt rays. */
function burst(g, z, y, r, n = 12, core = 0.3, wide = 0.1) {
  const long = [1, 0.84, 0.95, 0.8, 0.97, 0.86, 1, 0.82, 0.93, 0.87, 0.96, 0.81];
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.028 * Math.sin(i * 2.4), tip = r * long[i % 12], c = Math.cos(a), s = Math.sin(a), w = r * wide, at = (q, e) => [z + c * q - s * e, y + s * q + c * e];
    g.lineTo(...at(r * core, -w * 0.7)); g.lineTo(...at(tip - w * 0.6, -w));
    g.quadraticCurveTo(...at(tip + w * 0.3, -w * 0.8), ...at(tip, 0)); g.quadraticCurveTo(...at(tip + w * 0.3, w * 0.8), ...at(tip - w * 0.6, w));
    g.lineTo(...at(r * core, w * 0.7));
  }
  g.closePath();
}

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mixed = (a, b, t) => { const [p, q] = [channels(a), channels(b)]; return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',')})`; };

/** A ribbon that climbs from the front of it to the back: its lower edge through `low` and its upper through `high`, each [z, y] points. */
function ribbon(g, low, high) {
  const run = (p, first) => { if (first) g.moveTo(...p[0]); else g.lineTo(...p[0]); g.bezierCurveTo(...p[1], ...p[2], ...p[3]); };
  g.beginPath(); run(low, true); run([...high].reverse(), false); g.closePath();
}

const TRUCK = {
  plain() {},
  sweep(g, { panel, stripe }) {
    g.fillStyle = stripe; ribbon(g, [[7.2, 1.17], [5.0, 1.29], [2.9, 1.20], [1.7, 2.75]], [[7.2, 1.27], [5.0, 1.45], [3.0, 1.42], [1.7, 3.4]]); g.fill();
    g.fillStyle = panel; ribbon(g, [[7.2, 0], [5.6, 0], [4.2, 0], [1.7, 0]], [[7.2, 1.13], [5.0, 1.24], [2.85, 1.12], [1.7, 2.6]]); g.fill();
    g.fillRect(-2, 0, 3.71, 2.6);
  },
  bands(g, { panel, stripe }) {
    for (const [y, h, c] of [[1.16, 0.15, panel], [1.34, 0.05, stripe], [1.42, 0.025, panel]]) { g.fillStyle = c; g.fillRect(-2, y, 9.3, h); }
    for (const [y, h, c] of [[2.98, 0.05, stripe], [3.06, 0.16, panel]]) { g.fillStyle = c; g.fillRect(-2, y, 9.3, h); }
  },
  'two-tone'(g, { panel, stripe }) {
    const edge = (y) => { g.beginPath(); g.moveTo(7.3, y); g.lineTo(5.3, y); g.bezierCurveTo(4.8, y, 4.75, y + 0.22, 4.3, y + 0.22); g.lineTo(-2, y + 0.22); g.lineTo(-2, 0); g.lineTo(7.3, 0); g.closePath(); };
    g.fillStyle = stripe; edge(1.27); g.fill(); g.fillStyle = panel; edge(1.23); g.fill();
    g.strokeStyle = stripe; g.lineWidth = 0.012; edge(1.33); g.stroke();
  },
  fade(g, { body, panel }) {
    const l = g.createLinearGradient(5.6, 1.4, 1.6, 2.2);
    l.addColorStop(0, body); l.addColorStop(1, panel);
    g.fillStyle = l; g.fillRect(-2, 0, 9.3, 4.2);
  },
  flames(g, { panel, stripe }) {
    const heat = g.createLinearGradient(6.9, 0, 3.2, 0);
    heat.addColorStop(0, stripe); heat.addColorStop(0.45, mixed(stripe, panel, 0.35)); heat.addColorStop(1, panel);
    const tongues = [[0.62, 5.0, 0.60], [0.86, 3.9, 0.86], [1.08, 4.5, 1.10], [1.28, 3.0, 1.36], [1.46, 3.8, 1.62], [1.62, 4.6, 1.80]];
    g.beginPath(); g.moveTo(7.4, 0.3); g.lineTo(6.2, 0.45);
    let [z, y] = [6.2, 0.45];
    tongues.forEach(([mid, tip, high], i) => {
      const to = 6.25 + 0.22 * Math.sin(i * 1.9), up = mid + 0.12, d = z - tip;
      g.bezierCurveTo(z - d * 0.25, y - 0.05, z - d * 0.55, y + 0.10, tip, high);
      g.bezierCurveTo(z - d * 0.55, high + 0.03, z - d * 0.38, up - 0.10, z - d * 0.26, up - 0.06);
      g.quadraticCurveTo(to - 0.05, up - 0.07, to, up);
      [z, y] = [to, up];
    });
    g.lineTo(6.1, 1.9); g.lineTo(7.4, 1.9); g.closePath();
    g.fillStyle = heat; g.fill();
    g.strokeStyle = stripe; g.lineWidth = 0.016; g.lineJoin = 'round'; g.stroke();
  },
  sunburst(g, { panel, stripe }) {
    g.save(); burst(g, 2.55, 1.5, 3.3, 24, 0.12, 0.034); g.fillStyle = panel; g.fill(); g.strokeStyle = stripe; g.lineWidth = 0.014; g.stroke();
    g.beginPath(); g.arc(2.55, 1.5, 0.52, 0, TAU); g.fillStyle = stripe; g.fill(); g.restore();
  },
};
const B = -15.4, F = 1.2;
const TRAILER = {
  plain() {},
  sweep(g, { accent, panel, stripe }) {
    g.fillStyle = stripe; ribbon(g, [[F, 1.2], [-4, 1.35], [-9, 1.5], [B, 3.5]], [[F, 1.42], [-4, 1.62], [-9, 1.9], [B, 4.3]]); g.fill();
    g.fillStyle = accent; ribbon(g, [[F, 0.8], [-4, 0.8], [-9, 0.8], [B, 0.8]], [[F, 1.32], [-4, 1.50], [-9, 1.65], [B, 3.75]]); g.fill();
    g.fillStyle = panel; ribbon(g, [[F, 0.8], [-6, 0.8], [-9, 0.8], [B, 0.8]], [[F, 1.05], [-6, 1.2], [-10, 1.3], [B, 2.7]]); g.fill();
  },
  bands(g, { accent, panel, stripe }) { for (const [y, h, c] of [[1.36, 0.28, accent], [1.69, 0.08, stripe], [1.82, 0.04, panel], [3.78, 0.10, accent]]) { g.fillStyle = c; g.fillRect(B, y, 17, h); } },
  'two-tone'(g, { accent, stripe }) { g.fillStyle = stripe; g.fillRect(B, 0, 17, 1.98); g.fillStyle = accent; g.fillRect(B, 0, 17, 1.92); },
  fade(g, { accent, ground }) { const l = g.createLinearGradient(0, 0, -11, 0); l.addColorStop(0, accent); l.addColorStop(1, ground); g.fillStyle = l; g.fillRect(B, 0, 17, 4.3); },
  flames(g, { accent, panel, stripe }) {
    const heat = g.createLinearGradient(1, 0, -8, 0);
    heat.addColorStop(0, panel); heat.addColorStop(0.5, accent); heat.addColorStop(1, stripe);
    g.beginPath(); g.moveTo(1.3, 0.9); g.lineTo(-0.6, 1.1);
    let [z, y] = [-0.6, 1.1];
    [[1.45, -6.5, 1.35], [1.95, -9.5, 1.85], [2.4, -5.5, 2.45], [2.9, -8.5, 3.0], [3.35, -4.8, 3.5], [3.75, -7.0, 3.9]].forEach(([mid, tip, high], i) => {
      const to = -0.5 - 0.5 * Math.sin(i * 1.9), up = mid + 0.22, d = z - tip;
      g.bezierCurveTo(z - d * 0.25, y - 0.1, z - d * 0.55, y + 0.2, tip, high); g.bezierCurveTo(z - d * 0.55, high + 0.06, z - d * 0.38, up - 0.2, z - d * 0.26, up - 0.12); g.quadraticCurveTo(to - 0.1, up - 0.14, to, up);
      [z, y] = [to, up];
    });
    g.lineTo(-0.4, 4.3); g.lineTo(1.3, 4.3); g.closePath(); g.fillStyle = heat; g.fill();
  },
  sunburst(g, { accent, stripe }) { burst(g, -12.6, 1.5, 6.6, 24, 0.10, 0.03); g.fillStyle = accent; g.fill(); g.beginPath(); g.arc(-12.6, 1.5, 0.9, 0, TAU); g.fillStyle = stripe; g.fill(); },
};

/** The paint of `what` ('truck' or 'trailer') in `scheme`, as a map for its UVs; null for a plain one, and where there is no canvas. */
export function paintwork(GFX, what, scheme, colors) {
  if (scheme === 'plain' || typeof document === 'undefined') return null;
  const { from, long, high } = CANVAS[what], c = document.createElement('canvas');
  [c.width, c.height] = [4096, 2048];
  const g = c.getContext('2d');
  g.fillStyle = what === 'truck' ? colors.body : colors.ground;
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(c.width / long, 0, 0, -c.height / high, (-from / long) * c.width, c.height);
  (what === 'truck' ? TRUCK : TRAILER)[scheme](g, colors);
  const map = new GFX.CanvasTexture(c);
  map.colorSpace = GFX.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** One of the dashboard's screens: { map, draw(what) }, or null where there is no canvas. */
export function screen(GFX, kind) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  [c.width, c.height] = { cluster: [1024, 368], center: [1024, 512], info: [256, 460] }[kind];
  const g = c.getContext('2d'), map = new GFX.CanvasTexture(c), W = c.width, H = c.height;
  map.colorSpace = GFX.SRGBColorSpace;
  const text = (s, x, y, size, color = '#eef3f7', align = 'center', weight = 600) => { g.fillStyle = color; g.font = `${weight} ${size}px system-ui, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const dial = (x, y, r, t, label, value) => {
    g.lineCap = 'round'; g.lineWidth = r * 0.13;
    g.strokeStyle = '#243040'; g.beginPath(); g.arc(x, y, r, TAU * 0.375, TAU * 1.125); g.stroke();
    g.strokeStyle = t > 0.86 ? '#e4472b' : '#d97757'; g.beginPath(); g.arc(x, y, r, TAU * 0.375, TAU * (0.375 + 0.75 * Math.max(0.002, Math.min(1, t)))); g.stroke();
    text(value, x, y - r * 0.05, r * 0.62); text(label, x, y + r * 0.42, r * 0.2, '#93a4b5');
  };
  const draw = ({ mph = 0, rpm = 0, gear = 'N', on = true, title = '', hour = '10:24' } = {}) => {
    g.fillStyle = '#070a0e'; g.fillRect(0, 0, W, H);
    if (on && kind === 'cluster') {
      dial(180, 190, 138, rpm / 2500, 'RPM', String(Math.round(rpm / 10) * 10)); dial(W - 180, 190, 138, mph / 85, 'MPH', String(Math.round(mph)));
      text(gear, W / 2, 130, 110); text('AUTOMATED 12', W / 2, 212, 24, '#93a4b5'); text(hour, W / 2, 40, 28, '#93a4b5');
      ['OIL', 'TEMP', 'FUEL', 'DEF', 'AIR 1', 'AIR 2'].forEach((s, i) => { const x = 378 + (i % 3) * 96, y = 268 + Math.floor(i / 3) * 48; text(s, x, y, 18, '#93a4b5', 'left'); g.fillStyle = '#243040'; g.fillRect(x, y + 14, 78, 7); g.fillStyle = '#6fc39a'; g.fillRect(x, y + 14, 78 * [0.5, 0.45, 0.72, 0.64, 0.92, 0.9][i], 7); });
    } else if (on && kind === 'center') {
      // A map, its road ahead, and the next turn.
      g.fillStyle = '#16222b'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#263a47'; g.lineWidth = 9; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(-60 + i * 140, H); g.lineTo(60 + i * 118 + (i % 3) * 30, 0); g.stroke(); g.beginPath(); g.moveTo(0, i * 74); g.quadraticCurveTo(W / 2, i * 74 + 50 - (i % 4) * 26, W, i * 62 + 18); g.stroke(); }
      g.strokeStyle = '#d97757'; g.lineWidth = 20; g.lineCap = 'round'; g.beginPath(); g.moveTo(610, H + 20); g.bezierCurveTo(600, 380, 690, 300, 640, 190); g.bezierCurveTo(610, 120, 760, 70, 780, -20); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(612, 372); g.lineTo(638, 436); g.lineTo(612, 420); g.lineTo(586, 436); g.fill();
      g.fillStyle = '#0c1319'; g.fillRect(28, 28, 330, 150); text('I-80 WEST', 52, 72, 42, '#ffffff', 'left', 700); text('Exit in 12 mi', 52, 128, 30, '#d97757', 'left');
      g.fillStyle = '#0c1319'; g.fillRect(0, H - 66, W, 66); text(title.slice(0, 34), 28, H - 32, 28, '#c6d2dc', 'left'); text(hour, W - 28, H - 32, 30, '#ffffff', 'right');
    } else if (on) {
      text(gear, W / 2, 120, 130); text(`${Math.round(mph)}`, W / 2, 260, 80, '#d97757'); text('mph', W / 2, 315, 30, '#93a4b5'); text(hour, W / 2, 400, 40, '#c6d2dc');
    }
    map.needsUpdate = true;
  };
  return { map, draw };
}
