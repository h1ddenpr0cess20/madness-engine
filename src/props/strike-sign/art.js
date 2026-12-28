import { canvas, mix, random, smoothstep, texture } from '../../textures/painters.js';
import { woodTexture } from '../../textures/wood.js';
import { layoutMessage, paintMessage, seedOf, SIGN_LETTERINGS } from './lettering.js';
import { LETTER_ROOM } from './shape.js';

/** Everything on a picket sign that is painted: what the board is made of, what is lettered on it, and its cut edge. Without a canvas (under node) it is all null. */
export const drawn = typeof document !== 'undefined';

/** What a board can be: its own color, how thick it is (meters), and how it takes the light. */
export const SIGN_BOARDS = Object.freeze({
  cardboard: Object.freeze({ color: '#b98d5f', thick: 0.004, roughness: 0.94, clearcoat: 0, about: 'single-wall corrugated, off a box' }),
  'poster board': Object.freeze({ color: '#f4f2ea', thick: 0.0012, roughness: 0.62, clearcoat: 0.12, about: '6-ply railroad board' }),
  'corrugated plastic': Object.freeze({ color: '#f5f7f7', thick: 0.004, roughness: 0.4, clearcoat: 0.25, about: '4 mm fluted polypropylene' }),
  plywood: Object.freeze({ color: '#d9b482', thick: 0.0052, roughness: 0.8, clearcoat: 0, about: '3-ply luan, sanded' }),
});
/** How far apart the flutes are, meters. */
const FLUTE = Object.freeze({ cardboard: 0.0066, 'corrugated plastic': 0.0046 });
/** What can go round the lettering, and above it. */
export const SIGN_BORDERS = Object.freeze(['none', 'line', 'double']);
export const SIGN_EMBLEMS = Object.freeze(['none', 'fist', 'star', 'heart', 'hands off']);

const S = 1024, grounds = new Map(), edges = new Map();
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** A sheet of `kind` as a gray to be multiplied into its color (its middle tone white), and its relief: a canvas each, half a meter across. */
function ground(kind) {
  if (grounds.has(kind)) return grounds.get(kind);
  const [c, ctx] = canvas(S), [b, btx] = canvas(S), rnd = random(kind.length * 977 + 41), per = S / 0.5;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
  btx.fillStyle = '#808080'; btx.fillRect(0, 0, S, S);
  const flutes = (deep, shade) => {
    // (A whole number of them across, so that it tiles.)
    const n = Math.round(0.5 / FLUTE[kind]), w = S / n;
    for (let i = 0; i < n; i++) for (const [g, dark, light] of [[ctx, `rgba(70,45,20,${shade})`, `rgba(255,255,255,${shade})`], [btx, `rgba(0,0,0,${deep})`, `rgba(255,255,255,${deep})`]]) {
      const f = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      f.addColorStop(0, dark); f.addColorStop(0.5, light); f.addColorStop(1, dark);
      g.fillStyle = f; g.fillRect(i * w, 0, w + 0.5, S);
    }
  };
  /** Soft blotches that run off one side and on at the other. */
  const blotches = (n, big, color, alpha) => {
    for (let k = 0; k < n; k++) {
      const x = rnd() * S, y = rnd() * S, r = big * (0.4 + rnd());
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
        if (x + dx + r < 0 || x + dx - r > S || y + dy + r < 0 || y + dy - r > S) continue;
        const f = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        f.addColorStop(0, `rgba(${color},${alpha})`); f.addColorStop(1, `rgba(${color},0)`);
        ctx.fillStyle = f; ctx.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
    }
  };
  if (kind === 'cardboard') {
    blotches(26, 210, '80,50,25', 0.05); blotches(20, 180, '255,240,215', 0.08);
    flutes(0.12, 0.05);
    // Kraft: wood fibers lying mostly one way, the odd one dark or pale, and flecks of what else went in the pulp.
    for (let k = 0; k < 15000; k++) {
      const x = rnd() * S, y = rnd() * S, a = (rnd() - 0.5) * 1.5, l = 3 + rnd() * 13, dark = rnd() < 0.6;
      ctx.strokeStyle = dark ? `rgba(84,52,22,${0.05 + rnd() * 0.13})` : `rgba(255,238,205,${0.06 + rnd() * 0.14})`; ctx.lineWidth = 0.6 + rnd() * 0.7;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l / 2 + rnd() * 2, y + Math.sin(a) * l / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
      if (k % 3) continue;
      btx.strokeStyle = dark ? 'rgba(60,60,60,0.12)' : 'rgba(200,200,200,0.14)'; btx.lineWidth = 0.9;
      btx.beginPath(); btx.moveTo(x, y); btx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); btx.stroke();
    }
    for (let k = 0; k < 420; k++) { ctx.fillStyle = rnd() < 0.7 ? 'rgba(58,34,14,0.34)' : 'rgba(255,245,225,0.4)'; const r = 0.5 + rnd() * 1.1; ctx.fillRect(rnd() * S, rnd() * S, r * 1.8, r); }
  } else if (kind === 'poster board') {
    blotches(16, 240, '120,110,90', 0.02);
    for (let k = 0; k < 6000; k++) { const v = rnd() < 0.5 ? 0 : 255; btx.fillStyle = `rgba(${v},${v},${v},0.05)`; btx.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); if (k % 5 === 0) { ctx.fillStyle = 'rgba(110,95,70,0.06)'; ctx.fillRect(rnd() * S, rnd() * S, 1.4, 1); } }
  } else if (kind === 'corrugated plastic') {
    flutes(0.2, 0.045);
    // The webs show through as a fine line each.
    const n = Math.round(0.5 / FLUTE[kind]);
    ctx.fillStyle = 'rgba(70,90,100,0.12)';
    for (let i = 0; i < n; i++) ctx.fillRect(i * S / n - 0.5, 0, 1.4, S);
  } else {
    // (The wood library's maple, its color taken out so that a stain or a coat of paint can go over it. Its grain is turned to run up the board.)
    const { map, bump } = woodTexture({ CanvasTexture: class { constructor(image) { this.image = image; } } }, 'maple', 'sanded');
    for (const [g, t] of [[ctx, map], [btx, bump]]) { g.save(); g.translate(S, 0); g.rotate(Math.PI / 2); g.drawImage(t.image, 0, 0, S, S); g.restore(); }
    const d = ctx.getImageData(0, 0, S, S);
    let mean = 0;
    for (let i = 0; i < d.data.length; i += 16) mean += d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11;
    mean /= d.data.length / 16;
    for (let i = 0; i < d.data.length; i += 4) { const l = (d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11 - mean) * 1.5; d.data[i] = 243 + l; d.data[i + 1] = 241 + l * 1.15; d.data[i + 2] = 238 + l * 1.35; }
    ctx.putImageData(d, 0, 0);
  }
  grounds.set(kind, { color: c, relief: b, per });
  return grounds.get(kind);
}

/** The board's cut edge: its lower half as it looks along the flutes (or the plies), its upper half across them. A repeat is `long` meters round the board. */
export function edgeArt(GFX, kind, color) {
  if (!drawn) return { map: null, long: 0.05 };
  const key = `${kind} ${color}`, flute = FLUTE[kind] ?? 0.0125, long = flute * 4;
  if (!edges.has(key)) {
    const W = 512, H = 128, [c, ctx] = canvas(W, H), shade = (t, to = '#000000') => mix(color, to, t);
    // (The canvas's top is v = 1.)
    ctx.fillStyle = shade(0.12); ctx.fillRect(0, 0, W, H);
    if (kind === 'cardboard') {
      ctx.fillStyle = shade(0.72); ctx.fillRect(0, 2, W, 60);
      ctx.strokeStyle = shade(0.1); ctx.lineWidth = 7;
      ctx.beginPath(); for (let x = -4; x <= W + 4; x += 4) ctx.lineTo(x, 32 + 23 * Math.sin(x / W * Math.PI * 8)); ctx.stroke();
      ctx.fillStyle = shade(0.04, '#ffffff'); ctx.fillRect(0, 0, W, 8); ctx.fillRect(0, 56, W, 8);
      ctx.fillStyle = shade(0.2); ctx.fillRect(0, 64, W, 64); ctx.fillStyle = shade(0.42); ctx.fillRect(0, 76, W, 3); ctx.fillRect(0, 112, W, 3);
    } else if (kind === 'corrugated plastic') {
      ctx.fillStyle = shade(0.6); ctx.fillRect(0, 2, W, 60);
      ctx.fillStyle = shade(0.05); ctx.fillRect(0, 0, W, 9); ctx.fillRect(0, 55, W, 9);
      for (let i = 0; i <= 4; i++) ctx.fillRect(i * W / 4 - 6, 0, 12, 64);
      ctx.fillStyle = shade(0.08); ctx.fillRect(0, 64, W, 64);
    } else if (kind === 'plywood') {
      for (const top of [0, 64]) [[0.05, 14], [0.42, 36], [0.05, 14]].reduce((y, [t, h]) => { ctx.fillStyle = shade(t, '#3a2008'); ctx.fillRect(0, y, W, h); return y + h; }, top);
      const rnd = random(77);
      for (let k = 0; k < 900; k++) { ctx.fillStyle = `rgba(50,25,8,${rnd() * 0.25})`; ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 4, 1); }
    }
    edges.set(key, { canvas: c });
  }
  const map = texture(GFX, edges.get(key).canvas, { wrap: true });
  map.repeat.set(1 / long, 1);
  return { map, long };
}

/** The end of the stick, sawn across: the rings of the tree it was cut from, curving through it. */
export function endGrain(GFX, [r, g, b]) {
  if (!drawn) return null;
  const [c, ctx] = canvas(128);
  ctx.fillStyle = `rgb(${r * 0.86},${g * 0.82},${b * 0.76})`; ctx.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 26; k++) { ctx.strokeStyle = `rgba(${r * 0.5},${g * 0.38},${b * 0.24},${0.3 + (k % 3) * 0.14})`; ctx.lineWidth = 1.2 + (k % 2); ctx.beginPath(); ctx.arc(40, 230, 90 + k * 8, 0, Math.PI * 2); ctx.stroke(); }
  return texture(GFX, c);
}

const EMBLEMS = {
  star(g) { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.2 : 0.52, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(r * Math.cos(a), r * Math.sin(a) + 0.03); } g.closePath(); g.fill(); },
  heart(g) { g.beginPath(); g.moveTo(0, 0.48); g.bezierCurveTo(-0.72, -0.02, -0.46, -0.52, -0.2, -0.46); g.bezierCurveTo(-0.08, -0.44, 0, -0.34, 0, -0.24); g.bezierCurveTo(0, -0.34, 0.08, -0.44, 0.2, -0.46); g.bezierCurveTo(0.46, -0.52, 0.72, -0.02, 0, 0.48); g.fill(); },
  // A fist raised, from the front, its fingers told apart by the gaps cut between them.
  fist(g) {
    const slab = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    [[-0.32, -0.42, 0.29], [-0.155, -0.48, 0.35], [0.01, -0.47, 0.34], [0.175, -0.4, 0.28]].forEach(([x, y, h]) => slab(x, y, 0.145, h, 0.06));
    g.beginPath(); g.moveTo(-0.32, -0.085); g.lineTo(0.02, -0.085); g.bezierCurveTo(0.09, -0.085, 0.09, 0.055, 0.02, 0.055); g.lineTo(-0.1, 0.055);
    g.bezierCurveTo(-0.02, 0.09, 0.02, 0.13, 0.035, 0.2); g.lineTo(0.065, 0.2); g.bezierCurveTo(0.06, 0.13, 0.02, 0.09, 0.0, 0.085); g.lineTo(0.05, 0.085); g.bezierCurveTo(0.14, 0.07, 0.15, -0.05, 0.11, -0.1);
    g.lineTo(0.32, -0.1); g.lineTo(0.325, 0.03); g.bezierCurveTo(0.32, 0.17, 0.24, 0.22, 0.22, 0.3); g.lineTo(0.22, 0.5); g.lineTo(-0.2, 0.5); g.lineTo(-0.2, 0.3); g.bezierCurveTo(-0.24, 0.2, -0.33, 0.14, -0.33, 0.02); g.closePath(); g.fill();
  },
  // Stop: an open hand in a ring.
  'hands off'(g) {
    const finger = (x, y, h, a = 0) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.roundRect(-0.05, -h, 0.1, h + 0.08, 0.05); g.fill(); g.restore(); };
    finger(-0.145, -0.05, 0.21, -0.1); finger(-0.04, -0.07, 0.27, -0.03); finger(0.065, -0.06, 0.25, 0.04); finger(0.165, -0.02, 0.18, 0.14); finger(-0.2, 0.17, 0.2, -0.85);
    g.beginPath(); g.roundRect(-0.195, -0.06, 0.41, 0.38, 0.12); g.fill();
    g.lineWidth = 0.055; g.beginPath(); g.arc(0, 0.01, 0.46, 0, Math.PI * 2); g.stroke();
  },
};
/** How much of the board's height an emblem takes when there is something to say under it. */
const EMBLEM = 0.34;

/** Where everything on a face goes, in meters from its middle, y up: the message's layout and its middle, and the emblem's middle and size. */
export function composeFace({ message, width, height, shape, lettering, layout, border, emblem }) {
  const [a, b] = LETTER_ROOM[shape], tight = border === 'none' ? 1 : border === 'line' ? 0.94 : 0.9, w = width * a * tight, h = height * b * tight;
  const said = (room) => layoutMessage(message, { width: w, height: room, lettering, layout });
  if (emblem === 'none') return { text: said(h), at: 0, emblem: null };
  if (!said(h).lines.length) return { text: said(h), at: 0, emblem: { y: 0, size: Math.min(w, h) * 0.95 } };
  const size = Math.min(w, h * EMBLEM), room = h - size * 1.08;
  const text = said(room), left = (room - text.height) / 2;
  return { text, at: -h / 2 + text.height / 2 + left * 0.9, emblem: { y: h / 2 - size / 2 - left * 0.45, size } };
}

/** The outline of the board, `by` in from its edge, as a path; the canvas's units are meters from its middle, y down. */
function rim(ctx, shape, width, height, by) {
  const w = width / 2 - by, h = height / 2 - by;
  ctx.beginPath();
  if (shape === 'round') ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
  else if (shape === 'octagon') { const c = Math.SQRT2 - 1; for (const [x, y] of [[-c, -1], [c, -1], [1, -c], [1, c], [c, 1], [-c, 1], [-1, c], [-1, -c]]) ctx.lineTo(x * w, y * h); ctx.closePath(); }
  else ctx.rect(-w, -h, 2 * w, 2 * h);
}

/**
 * Paints one face of a board: { map, bump }, each on a canvas `long` pixels along its longer side (kept, and painted over, when it is given
 * again as `was`). `design` is the sign's, `message` what is on this face; null is a side with nothing on it, the back of a single board.
 */
export function paintFace(GFX, design, message, { width, height, long = 1536, was = null }) {
  if (!drawn) return { map: null, bump: null };
  const px = long / Math.max(width, height), W = Math.round(width * px), H = Math.round(height * px), { shape, board, boardColor, lettering, ink, accent, border, emblem, wear } = design;
  const again = was?.map && was.map.image.width === W && was.map.image.height === H ? was : null;
  const c = again?.map.image ?? canvas(W, H)[0], b = again?.bump.image ?? canvas(W >> 1, H >> 1)[0], ctx = c.getContext('2d'), btx = b.getContext('2d'), { color, relief, per } = ground(board);
  const seed = seedOf(`${message} ${lettering}`), rnd = random(seed), blank = message === null;
  const lay = (g, tile, k) => { g.save(); g.scale(k, k); const q = g.createPattern(tile, 'repeat'); g.fillStyle = q; g.fillRect(0, 0, W / k, H / k); g.restore(); };
  /** Meters from the board's middle, y down. */
  const inMeters = (g, scale = 1) => { g.setTransform(px * scale, 0, 0, px * scale, W * scale / 2, H * scale / 2); };
  for (const g of [ctx, btx]) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  lay(ctx, color, px / per);
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = boardColor ?? SIGN_BOARDS[board].color; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
  lay(btx, relief, px / per / 2);

  if (!blank) {
    const { by, streaks } = SIGN_LETTERINGS[lettering], put = composeFace({ message, ...design, width, height }), hand = by === 'hand';
    // A ruler and a pencil first, for whoever letters it by hand: rubbed out, more or less.
    if (hand && board !== 'corrugated plastic') {
      inMeters(ctx); ctx.lineWidth = 0.0006; ctx.strokeStyle = 'rgba(60,60,70,0.2)';
      for (const l of put.text.lines) for (const y of [l.y, l.y + l.size]) { const v = -put.at - y * put.text.stretch, w = l.wide / 2 + 0.012 + rnd() * 0.02; ctx.beginPath(); ctx.moveTo(-w, v); ctx.lineTo(w, v + (rnd() - 0.5) * 0.002); ctx.stroke(); }
    }
    const [layer, g] = canvas(W, H);
    inMeters(g);
    g.lineJoin = 'round';
    g.strokeStyle = accent;
    if (border !== 'none') {
      const thick = border === 'line' ? 0.009 : 0.0085;
      g.lineWidth = thick; rim(g, shape, width, height, 0.015 + thick / 2); g.stroke();
      if (border === 'double') { g.lineWidth = 0.003; rim(g, shape, width, height, 0.0315); g.stroke(); }
    }
    if (put.emblem) { g.save(); g.translate(0, -put.emblem.y); g.scale(put.emblem.size, put.emblem.size); g.fillStyle = g.strokeStyle = accent; EMBLEMS[emblem](g); g.restore(); }
    g.save(); g.translate(0, -put.at); paintMessage(g, put.text, { lettering, ink, accent, seed }); g.restore();
    btx.setTransform(1, 0, 0, 1, 0, 0);
    if (hand) {
      // Laid on a stroke at a time, side by side: darker where two lie over each other, thinner where the nib or the brush was running dry.
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop';
      const tip = px * 0.011;
      for (let y = 0; y < H; y += tip * 0.8) { g.fillStyle = `rgba(0,0,0,${streaks * (0.25 + rnd() * 0.5)})`; g.save(); g.translate(0, y); g.rotate((rnd() - 0.5) * 0.02); g.fillRect(-20, 0, W + 40, tip * 0.16); g.restore(); }
      g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 1500; k++) { const w = px * (0.02 + rnd() * 0.09); g.fillStyle = `rgba(0,0,0,${streaks * rnd() * 0.9})`; g.fillRect(rnd() * W - w / 2, rnd() * H, w, 0.6 + rnd() * 1.3); }
    }
    if (wear > 0) {
      // Rubbed off in the course of the season.
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 900 * wear; k++) { const x = rnd() * W, y = rnd() * H, l = px * 0.03 * rnd(), a = rnd() * 6.28; g.strokeStyle = `rgba(0,0,0,${0.2 + rnd() * 0.6})`; g.lineWidth = 0.5 + rnd() * 2 * wear; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // (Ink sinks into card and leaves its grain to be seen; print stands on it.)
    ctx.globalAlpha = lettering === 'marker' ? 0.95 : 0.985; ctx.drawImage(layer, 0, 0); ctx.globalAlpha = 1;
    // The paint stands a hair off the board, so it catches the light at its edges.
    btx.globalAlpha = lettering === 'brush' ? 0.4 : 0.16; btx.filter = 'brightness(0) invert(1)'; btx.drawImage(layer, 0, 0, W >> 1, H >> 1); btx.filter = 'none'; btx.globalAlpha = 1;
  } else if (board === 'cardboard') {
    // The outside of the box it was cut from: this way up.
    inMeters(ctx); ctx.save(); ctx.translate(width * 0.29, height * 0.24); ctx.rotate(Math.PI / 2 * 3 + 0.01); ctx.fillStyle = ctx.strokeStyle = 'rgba(38,30,34,0.6)';
    for (const x of [-0.036, 0.036]) { ctx.beginPath(); for (const [u, v] of [[0, -0.05], [0.026, -0.014], [0.01, -0.014], [0.01, 0.036], [-0.01, 0.036], [-0.01, -0.014], [-0.026, -0.014]]) ctx.lineTo(x + u, v); ctx.closePath(); ctx.fill(); }
    ctx.lineWidth = 0.004; ctx.strokeRect(-0.075, -0.06, 0.15, 0.115); ctx.fillRect(-0.068, 0.041, 0.136, 0.005);
    ctx.save(); ctx.translate(0, 0.078); paintMessage(ctx, layoutMessage('THIS SIDE UP', { width: 0.15, height: 0.03, lettering: 'block', layout: 'even' }), { lettering: 'block', ink: 'rgba(38,30,34,0.6)', accent: '#000' }); ctx.restore();
    ctx.restore();
  }

  // What the street does to it: grubby at the edges and where it is picked up, and creased across the corners.
  const grime = 0.12 + wear * 0.5;
  for (const [x, y, dx, dy] of [[0, 0, 0, 1], [0, H, 0, -1], [0, 0, 1, 0], [W, 0, -1, 0]]) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const deep = px * (0.012 + 0.03 * wear), f = ctx.createLinearGradient(x, y, x + dx * deep, y + dy * deep);
    f.addColorStop(0, `rgba(70,52,34,${grime * 0.42})`); f.addColorStop(1, 'rgba(70,52,34,0)');
    ctx.fillStyle = f; ctx.fillRect(0, 0, W, H);
  }
  if (wear > 0) {
    for (let k = 0; k < 26 * wear; k++) { const x = rnd() * W, y = H * (1 - rnd() ** 2 * 0.9), r = px * (0.01 + rnd() * 0.045), f = ctx.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(64,48,34,${0.16 * wear})`); f.addColorStop(1, 'rgba(64,48,34,0)'); ctx.fillStyle = f; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      if (rnd() > 0.35 + wear * 0.6 || shape === 'round' || shape === 'octagon') continue;
      const l = px * (0.035 + rnd() * 0.09) , m = l * (0.7 + rnd() * 0.6), sx = cx ? -1 : 1, sy = cy ? -1 : 1;
      for (const [g, k, dark, light] of [[ctx, 1, `rgba(60,40,20,${0.3 * wear})`, `rgba(255,250,240,${0.5 * wear})`], [btx, 0.5, `rgba(0,0,0,${0.7 * wear})`, `rgba(255,255,255,${0.7 * wear})`]]) {
        g.setTransform(k, 0, 0, k, 0, 0);
        for (const [o, style, w] of [[0, dark, 2.6], [2.4, light, 1.6]]) { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); g.moveTo(cx + sx * (l + o), cy); g.quadraticCurveTo(cx + sx * (l * 0.52 + o), cy + sy * m * 0.46, cx, cy + sy * (m + o)); g.stroke(); }
      }
    }
  }
  if (again) { again.map.needsUpdate = again.bump.needsUpdate = true; return again; }
  was?.map?.dispose(); was?.bump?.dispose();
  return { map: texture(GFX, c), bump: texture(GFX, b, { srgb: false }) };
}

/** The weave of cloth tape, as a relief that repeats every 2 cm. */
let woven = null;
export function weave(GFX) {
  if (!drawn) return null;
  if (!woven) {
    const [c, ctx] = canvas(256), d = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const a = Math.abs(Math.sin(x / 256 * Math.PI * 24)), e = Math.abs(Math.sin(y / 256 * Math.PI * 24)), over = (Math.floor(x * 24 / 256) + Math.floor(y * 24 / 256)) % 2, v = 90 + 140 * smoothstep(0, 1, over ? a : e), o = (y * 256 + x) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = v; d.data[o + 3] = 255; }
    ctx.putImageData(d, 0, 0);
    woven = c;
  }
  return texture(GFX, woven, { srgb: false, wrap: true });
}

/** How light a color looks, 0 to 1. */
export const lightness = (hex) => { const [r, g, b] = rgb(hex); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
/** How much light a color gives back, linear, 0 to 1. */
const light = (hex) => { const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/**
 * Where a pen with only black and white to draw in goes from one to the other on a board of color `ground` lettered in `inks` ([dark, pale],
 * see people/ink/held.js): lettering darker than its board is solid on paper, lettering paler than it paper on solid, and with some of each the
 * board is hatched between them.
 */
export function tonesOf(ground, inks) {
  const on = light(ground), all = inks.map(light), darker = all.filter((v) => v < on), paler = all.filter((v) => v >= on), half = (a, b) => Math.sqrt((a + 0.002) * (b + 0.002));
  const under = darker.length ? half(on, Math.max(...darker)) : null, over = paler.length ? half(on, Math.min(...paler)) : null;
  return under === null ? [over, over] : over === null ? [under, under] : [under, over];
}
