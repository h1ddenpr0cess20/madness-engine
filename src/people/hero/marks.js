import { random } from './strands.js';
import { rgb } from './maps.js';

/**
 * What is on a face besides its shape: makeup, freckles, lines, scars and ink. All of it is one thin layer drawn over the skin's own points, so it goes wherever the
 * skin does, whatever the expression, and takes its colors as they are, whatever the tone of the skin under it. And the colors of the eyes and the brows.
 */

/** What there is to choose from, the first of each what he has unless told otherwise. */
export const MARKS = Object.freeze({
  scar: Object.freeze(['none', 'cheek', 'brow', 'eye', 'lip', 'chin', 'claw']),
  mole: Object.freeze(['none', 'cheek', 'lip', 'chin', 'eye']),
});
/** How much there is of each, 0 to 1. */
export const MARK_LIMITS = Object.freeze({ Age: [0, 1, 0], Freckles: [0, 1, 0], Blush: [0, 1, 0], Eyeshadow: [0, 1, 0], Eyeliner: [0, 1, 0] });
/** Their colors. Null is his own: of his eyes and his lips as they are, of his beard that of his hair. */
export const MARK_COLORS = Object.freeze({ Eyes: null, Brows: '#27191a', Beard: null, Lips: null, Blush: '#c4504e', Eyeshadow: '#5b3b52', Eyeliner: '#120e10', Tattoo: '#17242c', 'Tattoo fill': '#8a2f2c', Jewelry: '#d3d6d8', Beads: '#8fb4c8' });

const SIZE = 1024, ROUND = 78;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (x) => Math.exp(-x * x);

/** How far (x, y) is from the line through `points`, and how far along it, 0 to 1, the nearest of it is. */
function toLine(points, x, y) {
  let far = Infinity, along = 0;
  const n = points.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = points[i], bx = points[i + 1][0] - ax, by = points[i + 1][1] - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by))), d = Math.hypot(x - ax - t * bx, y - ay - t * by);
    if (d < far) { far = d; along = (i + t) / n; }
  }
  return [far, along];
}
/** A curve through `points`, as a line of more of them. */
function curve(points, n = 5) {
  const out = [], at = (i) => points[Math.min(points.length - 1, Math.max(0, i))];
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < n; k++) {
    const t = k / n, p = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1].map((c) => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t ** 3)));
  }
  return [...out, points.at(-1)];
}
const boxed = (lines, pad) => { const all = lines.flat(); return [Math.min(...all.map((p) => p[0])) - pad, Math.min(...all.map((p) => p[1])) - pad, Math.max(...all.map((p) => p[0])) + pad, Math.max(...all.map((p) => p[1])) + pad]; };

/** Places on a face, in thousandths of a meter from the middle of it at the height of the eyes. */
const SCARS = {
  cheek: [[[31, -24], [40, -36], [46, -50]]],
  brow: [[[38, 26], [35, 14], [36, 7]]],
  eye: [[[25, 30], [28, 17], [29, 9]], [[31, -9], [34, -22], [33, -38]]],
  lip: [[[13, -57], [11, -66], [10, -73]]],
  chin: [[[-3, -103], [6, -107], [14, -104]]],
  claw: [[[24, 34], [36, 4], [44, -30]], [[16, 28], [21, -15], [32, -48]], [[42, 28], [50, 2], [56, -22]]],
};
const MOLES = { cheek: [35, -44, 1.3], lip: [20, -61, 1.1], chin: [9, -97, 1.2], eye: [46, -13, 1.1] };
/** A tattoo's shapes: `line`s that taper (`taper`) or not, and closed `area`s; `both`, on both sides of the face. */
const TATTOOS = {
  tribal: [
    { line: curve([[30, 22], [44, 19], [54, 6], [52, -8], [42, -16]]), wide: 2.1, taper: true }, { line: curve([[50, 24], [60, 8], [58, -14], [46, -30], [36, -33]]), wide: 2.7, taper: true },
    { line: curve([[60, -14], [60, -34], [50, -50], [38, -56]]), wide: 2.4, taper: true }, { line: curve([[55, 2], [48, 4], [45, 10]]), wide: 1.4, taper: true }, { line: curve([[57, -20], [48, -20], [43, -25]]), wide: 1.5, taper: true },
  ],
  bars: [{ line: [[24, -29], [58, -23]], wide: 1.9, both: true }, { line: [[26, -37], [58, -31]], wide: 1.9, both: true }],
  dots: [0, 1, 2, 3, 4].map((i) => ({ dot: [23 + 6.2 * i, -20 - 2.6 * Math.sin(i / 4 * Math.PI)], wide: 1.25 - 0.09 * i, both: true })),
  'chin lines': [-9, -4.5, 0, 4.5, 9].map((x) => ({ line: [[x, -89], [x * 0.9, -112]], wide: Math.abs(x) === 4.5 ? 0.6 : 0.95 })),
};
/** What a tattoo over the whole face can be of. (Those in one place on it are tattoos.js's.) */
export const FACE_TATTOOS = Object.freeze(Object.keys(TATTOOS));
/** The lines age draws, each side of a face: where, how wide, how deep. */
const LINES = [
  { line: curve([[0, 42], [16, 43.5], [32, 40]]), wide: 1.1, deep: 0.8 }, { line: curve([[0, 51], [18, 52.5], [36, 48]]), wide: 1.2, deep: 0.9 }, { line: curve([[3, 60], [17, 61], [31, 57]]), wide: 1.1, deep: 0.6 },
  { line: curve([[5, 12], [6.5, 20], [6, 27]]), wide: 0.9, deep: 0.8 },
  { line: curve([[19, -40], [27, -52], [31, -66], [31, -76]]), wide: 1.7, deep: 1.1 }, { line: curve([[29, -82], [31, -92], [29, -101]]), wide: 1.3, deep: 0.6 },
  { line: curve([[50, 3], [57, 8], [63, 10]]), wide: 0.8, deep: 0.7 }, { line: curve([[51, -1], [59, 0], [65, 0]]), wide: 0.8, deep: 0.75 }, { line: curve([[49, -5], [56, -9], [62, -13]]), wide: 0.8, deep: 0.7 },
  { line: curve([[17, -11], [27, -17], [39, -15], [45, -10]]), wide: 1.3, deep: 0.8 }, { line: curve([[21, -17], [30, -23], [40, -21]]), wide: 1.3, deep: 0.45 },
];

function inside(points, x, y) { let is = false; for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [ax, ay] = points[i], [bx, by] = points[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) is = !is; } return is; }

/** Whether a hair at (x, y) is one of the lashes, and not of the brow over them, whose tail comes down as low as they reach up. */
export const isLash = (x, y, { eye, s }) => y - eye[1] < 0.0095 * s * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - eye[0]) / (0.0235 * s)) ** 2));

/** Every texel of the front of the face: which it is, where it is on the face (mm), how much of it is a lip's, and how far it is from the lashes. */
function chart({ rest, uv, index, lips }, lashes, places) {
  const { eye, s } = places;
  const P = rest.position, front = eye[2] - 0.062, is = (v) => P[3 * v + 2] > front && Math.abs(P[3 * v]) < 0.074 && P[3 * v + 1] < eye[1] + 0.085;
  // (Of one piece with the tip of the nose, on the picture: not the lining of the mouth, nor behind the eyes.)
  const under = Uint32Array.from({ length: uv.length / 2 }, (_, v) => v), root = (v) => { while (under[v] !== v) v = under[v] = under[under[v]]; return v; };
  let nose = 0;
  for (let t = 0; t < index.length; t += 3) for (let k = 1; k < 3; k++) under[root(index[t + k])] = root(index[t]);
  for (let v = 0; v < uv.length / 2; v++) if (P[3 * v + 2] > P[3 * nose + 2]) nose = v;
  const faces = [], low = [1, 1], high = [0, 0], one = root(nose);
  for (let t = 0; t < index.length; t += 3) {
    const f = [index[t], index[t + 1], index[t + 2]];
    if (root(f[0]) !== one || !f.every(is)) continue;
    faces.push(f);
    for (const v of f) for (let c = 0; c < 2; c++) { low[c] = Math.min(low[c], uv[2 * v + c]); high[c] = Math.max(high[c], uv[2 * v + c]); }
  }
  if (!faces.length) return null;
  for (let c = 0; c < 2; c++) { const pad = 3 * (high[c] - low[c]) / SIZE; low[c] -= pad; high[c] += pad; }
  const own = new Float32Array(uv.length);
  for (let v = 0; v < uv.length / 2; v++) for (let c = 0; c < 2; c++) own[2 * v + c] = (uv[2 * v + c] - low[c]) / (high[c] - low[c]);

  // The roots of the lashes: those of their points on the skin.
  const cell = 0.002, key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`, roots = new Map(), near = new Map();
  for (let v = 0; v < P.length / 3; v++) if (Math.abs(P[3 * v + 1] - eye[1]) < 0.02 && P[3 * v + 2] > front) { const k = key(P[3 * v], P[3 * v + 1]); if (!near.has(k)) near.set(k, []); near.get(k).push(v); }
  for (let i = 0; i < lashes.length; i += 3) {
    const [x, y, z] = [lashes[i], lashes[i + 1], lashes[i + 2]];
    if (!isLash(x, y, places)) continue;
    let on = false;
    for (let a = -1; a < 2 && !on; a++) for (let b = -1; b < 2 && !on; b++) on = (near.get(key(x + a * cell, y + b * cell)) ?? []).some((v) => Math.hypot(P[3 * v] - x, P[3 * v + 1] - y, P[3 * v + 2] - z) < 0.0012);
    if (on) { const k = key(x, y); if (!roots.has(k)) roots.set(k, []); roots.get(k).push([x, y]); }
  }
  const toLash = (x, y) => { let d = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const r of roots.get(key(x + a * cell, y + b * cell)) ?? []) d = Math.min(d, Math.hypot(r[0] - x, r[1] - y)); return d * 1000; };

  const at = [], where = [], seen = new Uint8Array(SIZE * SIZE);
  for (const f of faces) {
    const [a, b, c] = f.map((v) => [own[2 * v] * SIZE - 0.5, own[2 * v + 1] * SIZE - 0.5]), area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (!area) continue;
    // (A little past its edges, so that nothing shows between two.)
    const [x0, x1, y0, y1] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])], slack = -0.8 * Math.max(x1 - x0, y1 - y0) / Math.abs(area);
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(SIZE - 1, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(SIZE - 1, Math.ceil(x1)); x++) {
      const v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area, w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area, u = 1 - v - w;
      if (Math.min(u, v, w) < slack || seen[y * SIZE + x]) continue;
      seen[y * SIZE + x] = 1;
      const mix = (from, c2, size) => u * from[size * f[0] + c2] + v * from[size * f[1] + c2] + w * from[size * f[2] + c2], px = mix(P, 0, 3), py = mix(P, 1, 3), pz = mix(P, 2, 3);
      at.push(y * SIZE + x);
      // (Across, it is measured round the head, so nothing is drawn out where the cheek turns away.)
      where.push(ROUND * Math.asin(Math.max(-1, Math.min(1, px * 1000 / s / ROUND))), (py - eye[1]) * 1000 / s, (eye[2] - pz) * 1000, lips ? mix(lips, 0, 1) : 0, Math.abs(py - eye[1]) < 0.018 ? toLash(px, py) / s : 9);
    }
  }
  return { own, faces: Uint16Array.from(faces.flat()), at: Uint32Array.from(at), where: Float32Array.from(where) };
}

/** Where his freckles are: most over the nose and the cheeks. */
function freckles() {
  const next = random('freckles'), out = [];
  while (out.length < 420) {
    const x = (next() * 2 - 1) * 66, y = -52 + next() * 72, a = Math.abs(x);
    if (next() > bell((y + 24 - 0.1 * a) / 15) * (0.45 + 0.55 * bell((a - 26) / 24))) continue;
    out.push({ x, y, r: 0.45 + 0.75 * next() ** 2, from: next(), deep: 0.45 + 0.55 * next() });
  }
  return out;
}

/** One mark's place on a face: how much of each texel is its (0 to 255), and how far it lifts the skin there (−127 to 127). */
function layer({ at, where }, much) {
  const n = at.length, alpha = new Uint8Array(n), lift = new Int8Array(n), out = [0, 0];
  for (let i = 0; i < n; i++) {
    const o = 5 * i;
    out[0] = out[1] = 0;
    much(out, where[o], where[o + 1], where[o + 3], where[o + 4]);
    if (!out[0]) continue;
    // It goes off to nothing where the front of the face does.
    alpha[i] = 255 * Math.min(1, Math.max(0, out[0])) * smooth(60, 50, where[o + 2]) * smooth(92, 80, Math.abs(where[o])) + 0.5;
    lift[i] = 95 * Math.max(-1.3, Math.min(1.3, out[1]));
  }
  return { alpha, lift };
}
const within = (box, x, y) => x > box[0] && x < box[2] && y > box[1] && y < box[3];
const over = (a, b) => 1 - (1 - Math.min(1, a)) * (1 - Math.min(1, b));

/** Freckles are looked up by where they are. */
function freckled(spots, many) {
  const cell = 3, cells = new Map(), key = (a, b) => a * 1000 + b;
  for (const f of spots) if (f.from < many ** 0.8) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = key(Math.floor(f.x / cell) + a, Math.floor(f.y / cell) + b); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(f); }
  return (out, x, y) => { const near = cells.get(key(Math.floor(x / cell), Math.floor(y / cell))); if (near) for (const f of near) out[0] = over(out[0], 0.62 * f.deep * (0.55 + 0.45 * many) * smooth(f.r * 1.25, f.r * 0.45, Math.hypot(x - f.x, y - f.y))); };
}
const LINED = LINES.map((l) => ({ ...l, box: boxed([l.line], 5 * l.wide), across: l.line[0][0] === 0 }));
function aged(out, x, y) {
  const ax = Math.abs(x);
  for (const { line, box, wide, deep, across } of LINED) if (within(box, ax, y)) {
    const [d, t] = toLine(line, ax, y), k = deep * (across ? 1 : smooth(0, 0.22, t)) * smooth(1, 0.72, t);
    out[0] = over(over(out[0], 0.17 * k * bell(d / (2.4 * wide))), 0.3 * k * bell(d / (0.75 * wide)));
    out[1] += k * (0.35 * bell((d - 1.9 * wide) / wide) - bell(d / (0.8 * wide)));
  }
  // The hollow under the eye.
  out[0] = over(out[0], 0.2 * bell((ax - 31) / 14) * bell((y + 15) / 5));
}
function blushed(out, x, y) { const ax = Math.abs(x), a = 0.5 * bell((ax - 43 - 0.35 * (y + 30)) / 17) * bell((y + 29 - 0.35 * (ax - 43)) / 12); if (a > 0.004) out[0] = a; }
/** From the lashes up to under the brow, and out past the corner of the eye. */
function shadowed(out, x, y) { if (y < -4 || y > 14) return; const u = (Math.abs(x) - 32.5) / 19.5; out[0] = 0.82 * smooth(1.05, 0.45, Math.abs(u)) * smooth(13.5 - 5 * Math.max(0, -u), 2, y) * smooth(-3, 1.5, y - 3.2 * Math.max(0, u)); }
const lined = (much) => (out, x, y, lip, lash) => {
  if (Math.abs(y) > 20) return;
  const wing = much > 0.5 ? smooth(1, 0.55, winged(Math.abs(x), y)) * smooth(0.5, 0.7, much) : 0;
  out[0] = 0.95 * Math.min(1, 1.4 * much) * Math.max(smooth(0.5 + 1.1 * much, 0.15, lash) * (0.55 + 0.45 * smooth(-2, 1, y)), wing);
};
const spotted = ([a, b, r]) => (out, x, y) => { const d = Math.hypot(x - a, y - b); if (d < 2 * r) { out[0] = 0.9 * smooth(r * 1.15, r * 0.6, d); out[1] = 0.9 * smooth(r * 1.1, 0, d); } };
function inked(shapes) {
  const art = shapes.map((a) => ({ ...a, box: boxed([a.line ?? a.area ?? [a.dot]], 4) }));
  return (out, x, y) => {
    for (const { line, area, dot, wide = 1, taper, both, box } of art) {
      const px = both ? Math.abs(x) : x;
      if (!within(box, px, y)) continue;
      let k;
      if (area) k = inside(area, px, y) ? 1 : smooth(0.35, 0, toLine(area, px, y)[0]);
      else if (dot) k = smooth(wide + 0.2, wide - 0.2, Math.hypot(px - dot[0], y - dot[1]));
      else { const [d, t] = toLine(line, px, y), w = taper ? wide * (0.12 + Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * t)) ** 0.8) : wide; k = smooth(w + 0.2, w - 0.25, d); }
      out[0] = Math.max(out[0], 0.86 * k);
    }
  };
}
/** Healed: paler and smoother than what is around it, a ridge along it, redder at its edges (`edge`), and never quite straight. */
function scarred(lines, edge) {
  const cuts = lines.map((l) => ({ line: curve(l), box: boxed([l], 6) }));
  return (out, x, y) => cuts.forEach(({ line, box }, n) => {
    if (!within(box, x, y)) return;
    const [d0, t] = toLine(line, x, y), d = d0 + 0.22 * Math.sin(y * 1.7 + n) + 0.14 * Math.sin(y * 4.3 + 2 * n), w = 1.25 * Math.sin(Math.PI * (0.06 + 0.88 * t)) ** 0.6;
    out[0] = over(out[0], edge ? 0.5 * smooth(w * 2.3, w * 0.8, d) : 0.85 * smooth(w * 1.15, w * 0.55, d));
    if (edge) out[1] += smooth(w * 1.2, w * 0.2, d) - 0.9 * bell((d - 1.6 * w) / (0.7 * w));
  });
}

/** What `design` has on, from the skin up: { key: what its place on the face depends on, much: that place, color, k: how strong }. */
function wornBy({ features: F, colors, ...design }, spots) {
  const tone = rgb(colors.Skin), of = (k) => rgb(colors[k]);
  // (Tones as the skin is drawn: its picture is a good deal darker than white.)
  const shade = (k, ...by) => tone.map((v, c) => v * k * by[c] * [0.86, 0.74, 0.66][c]), out = [], put = (key, much, color, k = 1) => out.push({ key, much, color, k });
  if (F.Freckles > 0) put(`freckles ${F.Freckles}`, () => freckled(spots, F.Freckles), shade(0.52, 1, 0.7, 0.46));
  if (F.Age > 0) put('age', () => aged, shade(0.46, 1, 0.68, 0.52), F.Age);
  if (F.Blush > 0) put('blush', () => blushed, of('Blush'), F.Blush);
  if (F.Eyeshadow > 0) put('shadow', () => shadowed, of('Eyeshadow'), F.Eyeshadow);
  if (F.Eyeliner > 0) put(`liner ${F.Eyeliner}`, () => lined(F.Eyeliner), of('Eyeliner'));
  if (colors.Lips !== null) put('lips', () => (all, x, y, lip) => { all[0] = 0.88 * lip; }, of('Lips'));
  if (design.mole !== 'none') put(`mole ${design.mole}`, () => spotted(MOLES[design.mole]), shade(0.28, 1, 0.75, 0.62));
  const ink = design.tattoos.face?.of;
  if (ink) put(`tattoo ${ink}`, () => inked(TATTOOS[ink]), of('Tattoo'));
  if (design.scar !== 'none') {
    put(`scar edge ${design.scar}`, () => scarred(SCARS[design.scar], true), shade(0.55, 1, 0.66, 0.62));
    put(`scar ${design.scar}`, () => scarred(SCARS[design.scar], false), tone.map((v, c) => (v * [0.92, 0.74, 0.72][c] + [22, 14, 14][c]) * [0.86, 0.74, 0.66][c]));
  }
  return out;
}

/** Lays the layers over one another: `color` (RGBA) over the skin and `height` (128 is level) for the light to catch. `kept` has each layer's place, by its key. */
function paint(face, marks, bare, kept, color, height) {
  const { at } = face, n = at.length, red = new Float32Array(n), green = new Float32Array(n), blue = new Float32Array(n), alpha = new Float32Array(n), lift = new Float32Array(n);
  for (const key of kept.keys()) if (!marks.some((m) => m.key === key)) kept.delete(key);
  for (const { key, much, color: c, k } of marks) {
    if (!kept.has(key)) kept.set(key, layer(face, much()));
    const { alpha: A, lift: L } = kept.get(key);
    for (let i = 0; i < n; i++) {
      if (!A[i]) continue;
      const a = A[i] * k / 255, rest = 1 - a;
      red[i] = red[i] * rest + c[0] * a; green[i] = green[i] * rest + c[1] * a; blue[i] = blue[i] * rest + c[2] * a;
      alpha[i] = alpha[i] * rest + a;
      lift[i] += L[i] * k;
    }
  }
  // What is bare is the color of what is beside it, so no edge of anything has a rim.
  new Uint32Array(color.buffer).fill(new Uint32Array(Uint8Array.of(...bare, 0).buffer)[0]);
  new Uint32Array(height.buffer).fill(0xff808080);
  for (let i = 0; i < n; i++) {
    const a = alpha[i];
    if (a < 0.004) continue;
    const o = 4 * at[i];
    color[o] = Math.min(255, red[i] / a); color[o + 1] = Math.min(255, green[i] / a); color[o + 2] = Math.min(255, blue[i] / a); color[o + 3] = 255 * a;
    height[o] = height[o + 1] = height[o + 2] = Math.min(255, Math.max(0, 128 + lift[i]));
  }
}
/** The liner drawn on past the corner of the eye: less than 1 inside it. */
function winged(ax, y) { const t = (ax - 45) / 10; if (t < -0.15 || t > 1) return 9; return Math.abs(y - (0.6 + 5.2 * t + 1.2 * t * t)) / (1.25 * (1 - t) + 0.12); }

/** What they are drawn with, out of their two pictures: their colors, and how far each lifts the skin (128 is level). */
export const markMaterial = (GFX, map, bumpMap) => new GFX.MeshPhysicalMaterial({
  name: 'Marks', map, bumpMap, bumpScale: 0.0026, transparent: true, depthWrite: false, side: GFX.DoubleSide, roughness: 0.46, specularIntensity: 0.6,
  subsurface: 0.5, subsurfaceColor: new GFX.Color().setRGB(0.42, 0.16, 0.09),
});

const WORN = ['scar', 'mole'];
/** Whether there is anything on the face at all. */
export const marked = ({ features, colors, ...design }) => colors.Lips !== null || design.tattoos.face || WORN.some((k) => design[k] !== 'none') || Object.keys(MARK_LIMITS).some((k) => features[k] > 0);
const said = ({ features, colors, ...design }) => JSON.stringify([Object.keys(MARK_LIMITS).map((k) => features[k]), ['Skin', 'Lips', 'Blush', 'Eyeshadow', 'Eyeliner', 'Tattoo'].map((k) => colors[k]), WORN.map((k) => design[k]), design.tattoos.face]);

/**
 * `skins`: each surface of his skin, { mesh, surface: rest and index, uv, lips }, `lips` how much of each point is a lip's; `brows`, the mesh of his brows and lashes, and its points at rest;
 * `eyes(name)`, the picture of an iris; `at`, his landmarks (shape.js).
 */
export function createMarks(GFX, { skins, brows, eyes, at }) {
  const spots = freckles(), layers = [], irises = new Map(), kept = new Map(), lashes = brows.neutral = brows.rest.position.slice();
  // (The points as they lie before a slider has moved any of them.)
  const still = skins.map(({ rest, ...skin }) => ({ ...skin, rest: { position: rest.position.slice() } }));
  let color, height, map = null, bump = null, material = null, last = '', dyed = null, drawn = null;

  function picture(data, sharp) {
    const t = new GFX.DataTexture(data, SIZE, SIZE);
    if (sharp) t.colorSpace = GFX.SRGBColorSpace;
    t.generateMipmaps = true; t.minFilter = GFX.LinearMipmapLinearFilter; t.anisotropy = 8;
    return t;
  }
  function make() {
    color = new Uint8Array(4 * SIZE * SIZE); height = new Uint8Array(4 * SIZE * SIZE);
    map = picture(color, true); bump = picture(height, false);
    material = markMaterial(GFX, map, bump);
    for (const skin of still) {
      const all = chart(skin, lashes, at);
      if (!all) continue;
      // (Each is laid out alike: they are the same head, more or less of it covered.)
      const geometry = new GFX.BufferGeometry(), from = skin.mesh.geometry;
      geometry.setAttribute('position', from.attributes.position);
      geometry.setAttribute('normal', from.attributes.normal);
      geometry.setAttribute('uv', new GFX.BufferAttribute(all.own, 2));
      geometry.setIndex(new GFX.BufferAttribute(all.faces, 1));
      geometry.boundingSphere = from.boundingSphere;
      const mesh = new GFX.Mesh(geometry, material);
      mesh.name = 'marks'; mesh.receiveShadow = true; mesh.renderOrder = -1;
      skin.mesh.add(mesh);
      layers.push({ mesh, skin, chart: all });
    }
  }
  function lay(design) {
    if (!material) make();
    const { chart: face } = layers.find((l) => l.skin.mesh.visible) ?? layers[0];
    if (face !== drawn) { kept.clear(); drawn = face; }
    const marks = wornBy(design, spots);
    paint(face, marks, (marks.find((m) => m.key === 'lips') ?? marks[0]).color.map(Math.round), kept, color, height);
    map.needsUpdate = bump.needsUpdate = true;
  }

  return {
    /** The picture of his iris, if it is not one of those he comes with. */
    iris({ eyes: name, colors: { Eyes } }) {
      const picture = eyes(name)?.image;
      if (Eyes === null || !picture) return null;
      const key = `${name}${Eyes}`;
      if (!irises.has(key)) {
        for (const t of irises.values()) t.dispose();
        irises.clear();
        irises.set(key, dyedIris(GFX, picture, Eyes));
      }
      return irises.get(key);
    },
    show(design) {
      const on = marked(design), now = on ? said(design) + skins.findIndex((s) => s.mesh.visible) : '';
      if (on && now !== last) lay(design);
      if (on) last = now;
      for (const { mesh, skin } of layers) mesh.visible = on && skin.mesh.visible;
      if (design.colors.Brows !== dyed) { dyed = design.colors.Brows; dyeBrows(GFX, brows, at, dyed); }
    },
    dispose() {
      for (const { mesh } of layers) mesh.geometry.dispose();
      for (const t of [map, bump, material, ...irises.values()]) t?.dispose();
    },
  };
}

/** The brows take a color, and the lashes under them stay as dark as they were. */
function dyeBrows(GFX, brows, places, hex) {
  const { mesh: { geometry, material }, neutral } = brows, own = new GFX.Color(MARK_COLORS.Brows), now = new GFX.Color(hex), count = neutral.length / 3;
  if (hex === MARK_COLORS.Brows && !geometry.attributes.color) return;
  if (!geometry.attributes.color) {
    // (Before a slider moves them: which is which is known by how high each is.)
    geometry.setAttribute('color', new GFX.BufferAttribute(new Float32Array(3 * count), 3));
    brows.which = Uint8Array.from({ length: count }, (_, v) => (isLash(neutral[3 * v], neutral[3 * v + 1], places) ? 0 : 1));
    material.vertexColors = true; material.needsUpdate = true;
  }
  const { color } = geometry.attributes, brow = brows.which;
  for (let v = 0; v < count; v++) { const c = brow[v] ? now : own; color.array[3 * v] = c.r; color.array[3 * v + 1] = c.g; color.array[3 * v + 2] = c.b; }
  color.needsUpdate = true;
  material.color.set('#ffffff');
}

/** An iris (`image`, a picture of one) in another color, with the threads and the ring of the one it is made from. */
export function dyedIris(GFX, image, hex) {
  if (typeof document === 'undefined') return null;
  const [r, g, b] = rgb(hex);
  const canvas = document.createElement('canvas'), n = canvas.width = canvas.height = image.width, ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const all = ctx.getImageData(0, 0, n, n), { data } = all, light = (i) => Math.max(data[i], data[i + 1], data[i + 2]), far = (i) => Math.hypot((i / 4) % n - n / 2 + 0.5, Math.floor(i / 4 / n) - n / 2 + 0.5) / n;
  let sum = 0, count = 0;
  for (let i = 0; i < data.length; i += 4) { const d = far(i); if (d > 0.075 && d < 0.14) { sum += light(i); count++; } }
  for (let i = 0; i < data.length; i += 4) {
    const d = far(i), on = 1 - smooth(0.15, 0.158, d);
    if (on <= 0) continue;
    // (The pupil is black already, and stays so.)
    const k = light(i) / (sum / count);
    [r, g, b].forEach((c, a) => { data[i + a] += on * smooth(14, 40, light(i)) * (Math.min(255, c * k) - data[i + a]); });
  }
  ctx.putImageData(all, 0, 0);
  const map = new GFX.CanvasTexture(canvas);
  map.colorSpace = GFX.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
