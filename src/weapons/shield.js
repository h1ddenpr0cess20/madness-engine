import { emblem, EMBLEM_NAMES, lettering } from '../people/athlete/art.js';
import { WOOD_SPECIES } from '../textures/wood.js';
import { METALS } from '../props/metalglobe.js';
import { woodBoardMaterial } from '../props/wood-board.js';
import { metalMaterial } from './common.js';
import { createPile, random } from './sheets.js';

/**
 * Shields, in wood or in any of the engine's METALS. A shield faces +z with its top toward +y, and the forearm lies behind it across the
 * origin, along x: `strap` says where, for a game to hang it there, and where the middle of each strap is that a hand can close on (`loops`).
 * All in meters. With `fit` the straps are made to measure for one arm: the shield is centered on the forearm, stands off from it by as much as
 * the elbow needs where the face is bent back, and has a grip of rolled leather for the fist.
 *
 *     const first = createShield(GFX, { shape: 'round', material: 'wood', emblem: 'Bolt', paint: '#14284f' });
 *     const later = createShield(GFX, { shape: 'heater', material: 'steel', trim: 'brass', emblem: 'Bolt' });
 *
 * In wood it is boards, each its own cut and color, on battens, nailed through; a round one has a rope round it, and a
 * boss of beaten iron. `wear` (0 to 1) splits, gouges and weathers it. In metal it is one dished sheet over a rolled edge, riveted to its straps.
 */
export const SHIELD_SHAPES = Object.freeze(['round', 'heater', 'kite', 'tower']);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Each shape: how wide and tall the half of it is, how far it is bent back (per meter squared), and how far up and down it goes at `x`. */
const SHAPES = Object.freeze({
  round: { w: 0.37, bend: 0.32, dome: true, span: (x) => { const h = Math.sqrt(Math.max(0, 0.37 ** 2 - x * x)); return [-h, h]; } },
  heater: { w: 0.29, bend: 0.75, span: (x) => { const k = Math.min(1, Math.abs(x) / 0.29); return [-0.44 * Math.max(0, 1 - k ** 2.1) ** 0.72 + 0.08 * k, 0.3 - 0.018 * Math.sin(k * Math.PI)]; } },
  kite: { w: 0.275, bend: 0.85, span: (x) => { const k = Math.min(1, Math.abs(x) / 0.275); return [-0.68 * Math.max(0, 1 - k ** 1.35) + 0.12 * k, 0.17 + 0.215 * Math.sqrt(Math.max(0, 1 - k * k))]; } },
  tower: { w: 0.325, bend: 1.25, span: () => [-0.56, 0.5] },
});

export function createShield(GFX, { shape = 'round', material = 'wood', species = 'pine', trim = material === 'wood' ? 'iron' : 'brass', emblem: badge = null, number = null, paint = null, accent = '#f2efe6', wear = 0.4, seed = 1, fit = null } = {}) {
  if (!SHIELD_SHAPES.includes(shape)) throw new RangeError(`shield: no shape ${shape}; choose ${SHIELD_SHAPES.join(', ')}`);
  const wooden = material === 'wood';
  if (!wooden && !Object.hasOwn(METALS, material)) throw new RangeError(`shield: no material ${material}; choose wood or ${Object.keys(METALS).join(', ')}`);
  if (!Object.hasOwn(METALS, trim)) throw new RangeError(`shield: no metal ${trim}`);
  if (!Object.hasOwn(WOOD_SPECIES, species)) throw new RangeError(`shield: unknown wood ${species}`);
  if (badge !== null && !EMBLEM_NAMES.includes(badge)) throw new RangeError(`shield: no emblem ${badge}; choose ${EMBLEM_NAMES.join(', ')}`);
  const { w: W, bend, dome, span } = SHAPES[shape], pile = createPile(), rnd = random(seed), stand = 0.075, T = wooden ? 0.017 : 0.004;
  // The face, bent back at its sides (all round, if it is round).
  const face = (x, y) => stand - bend * (dome ? x * x + y * y : x * x) + (!wooden && !dome ? 0.012 * Math.exp(-((x / 0.02) ** 2)) : 0) + (!wooden && dome ? 0.02 * clamp((0.3 - Math.hypot(x, y)) / 0.05, 0, 1) : 0);
  const out = (x, y) => { const e = 0.004, a = (face(x + e, y) - face(x - e, y)) / (2 * e), b = (face(x, y + e) - face(x, y - e)) / (2 * e), l = Math.hypot(a, b, 1); return [-a / l, -b / l, 1 / l]; };
  const at = (x, y, lift = 0) => { const n = out(x, y); return [x + n[0] * lift, y + n[1] * lift, face(x, y) + n[2] * lift]; };
  const edge = (n, inset = 0) => {
    // The outline, once round.
    const k = 1 - inset / W, points = [];
    for (let i = 0; i <= n; i++) { const x = -W * k * Math.cos(i / n * Math.PI); points.push([x, span(x / k)[1] * (shape === 'round' ? k : 1) - (shape === 'round' ? 0 : inset)]); }
    for (let i = n; i >= 0; i--) { const x = -W * k * Math.cos(i / n * Math.PI); points.push([x, span(x / k)[0] * (shape === 'round' ? k : 1) + (shape === 'round' ? 0 : inset)]); }
    return [...points, points[0], points[1]];
  };
  const along = (points, step) => { const spots = []; let left = step / 2; for (let i = 1; i < points.length - 1; i++) { const [a, b] = [points[i - 1], points[i]]; let l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (l > left) { const t = left / Math.hypot(b[0] - a[0], b[1] - a[1]); spots.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); left += step; } left -= l; } return spots; };

  const across = (x0, x1, v) => { const a = Math.acos(clamp(-x0 / W, -1, 1)), b = Math.acos(clamp(-x1 / W, -1, 1)); return -W * Math.cos(a + (b - a) * v); };

  if (wooden) {
    const count = Math.round(2 * W / 0.095), wide = 2 * W / count;
    for (let i = 0; i < count; i++) {
      const x0 = -W + i * wide, x1 = x0 + wide, shift = rnd() * 7, tone = 0.62 + 0.3 * rnd() - 0.12 * wear, warm = 0.9 + 0.08 * rnd(), lift = (rnd() - 0.5) * 0.004;
      const ragged = shape === 'round' ? 0 : wear * 0.02, up = ragged * (rnd() - 0.5), low = ragged * (rnd() - 0.3), split = rnd() < wear * 0.5 ? x0 + wide * (0.3 + 0.4 * rnd()) : null, chips = Array.from({ length: Math.round(wear * 4 * rnd()) }, () => [x0 + rnd() * wide, span((x0 + x1) / 2)[0] + rnd() * (span((x0 + x1) / 2)[1] - span((x0 + x1) / 2)[0]), 0.008 + 0.014 * rnd()]);
      const uv = ([x, y]) => [y + shift, x + shift], cols = 8, rows = 34;
      // (Closer together toward the sides, where the outline of a round one turns down.)
      const cut = (u, v) => { const x = across(x0, x1, v), [a, b] = span(clamp(x, -W * 0.9995, W * 0.9995)); return [x, a + low + (b + up - a - low) * u]; };
      const deep = (x, y) => {
        let d = lift - 0.002 * Math.max(0, 1 - Math.min(x - x0, x1 - x) / 0.004);
        for (const [cx, cy, r] of chips) d -= 0.005 * Math.max(0, 1 - Math.hypot((x - cx) * 1.5, (y - cy) * 0.5) / r);
        if (split !== null) d -= 0.006 * Math.max(0, 1 - Math.abs(x - split - 0.004 * Math.sin(y * 20)) / 0.004) * clamp((y - 0.02) / 0.08, 0, 1);
        return d;
      };
      const color = ([x, y]) => { const dirt = 1 - 0.35 * wear * Math.max(0, 1 - Math.min(x - x0, x1 - x) / 0.012), gouge = deep(x, y) - lift < -0.0022 ? 0.72 : 1; return [tone * dirt * gouge, tone * dirt * gouge * warm, tone * dirt * gouge * warm * 0.92]; };
      pile.sheet('wood', rows, cols, (u, v) => { const [x, y] = cut(u, 1 - v); return at(x, y, T / 2 + deep(x, y)); }, { uv, tint: color });
      pile.sheet('wood', 12, cols, (u, v) => { const [x, y] = cut(u, v); return at(x, y, -T / 2); }, { uv, tint: [tone * 0.7, tone * 0.66, tone * 0.6] });
      for (const [side, s] of [[0, 1], [1, -1]]) pile.sheet('wood', 12, 1, (u, v) => { const [x, y] = cut(u, side); return at(x, y, (v - 0.5) * T * s); }, { uv: ([, y, z]) => [y, z], tint: [tone * 0.55, tone * 0.5, tone * 0.44] });
      for (const [side, s] of [[0, -1], [1, 1]]) pile.sheet('wood', cols, 1, (u, v) => { const [x, y] = cut(side, u); return at(x, y, (v - 0.5) * T * s * -1); }, { uv: ([x, , z]) => [z * 0.5, x], tint: [tone * 0.8, tone * 0.72, tone * 0.6] });
    }
    // Battens across the back, and the nails that hold the boards to them, bent over or proud where whoever drove them tired of it.
    const battens = shape === 'round' ? [-0.17, 0.17] : shape === 'tower' ? [-0.4, 0.02, 0.36] : [-0.12, 0.2];
    for (const y of battens) {
      let most = 0;
      for (let x = 0; x < W; x += 0.005) { const [a, b] = span(x); if (y > a + 0.03 && y < b - 0.02) most = x; }
      // (Each bent to the boards, and short of the rim.)
      const end = most - 0.018, spot = (x, up, deep) => at(x, y + up * 0.027, -T / 2 - deep * 0.02), look = { uv: ([x, v, z]) => [x + 3, v + z], tint: [0.55, 0.5, 0.43] }, x = (k) => (2 * k - 1) * end;
      pile.sheet('wood', 1, 20, (u, v) => spot(x(v), 2 * u - 1, 1), look);
      for (const s of [1, -1]) {
        pile.sheet('wood', 1, 20, (u, v) => spot(x(v), s, s > 0 ? 1 - u : u), look);
        pile.sheet('wood', 1, 1, (u, v) => spot(s * end, (2 * u - 1) * s, 1 - v), look);
      }
      for (let i = 0; i < count; i++) { const x = -W + (i + 0.5) * wide; if (Math.abs(x) < most) for (const dy of [-0.012, 0.012]) { const nx = x + (rnd() - 0.5) * 0.02, ny = y + dy + (rnd() - 0.5) * 0.006; pile.dome('iron', at(nx, ny, T / 2 + 0.001), out(nx, ny), 0.0062, 0.0036, { sides: 8, rings: 2, tint: [0.6, 0.5, 0.42] }); } }
    }
    if (shape === 'round') {
      // Rope, laid in three strands, sewn on round the edge.
      const N = 420;
      for (let strand = 0; strand < 3; strand++) pile.bar('rope', Array.from({ length: N + 1 }, (_, i) => { const a = i / N * Math.PI * 2, t = a * 48 + strand * 2.094, r = W + 0.004 + 0.0062 * Math.cos(t), p = at(Math.cos(a) * W, Math.sin(a) * W); return [Math.cos(a) * r, Math.sin(a) * r, p[2] + 0.0062 * Math.sin(t)]; }), 0.0068, { sides: 5 });
      pile.dome('iron', at(0, 0, T / 2 - 0.004), [0, 0, 1], 0.082, 0.052, { rings: 10, sides: 32 });
      pile.sheet('iron', 2, 36, (u, v) => { const a = v * Math.PI * 2, r = 0.078 + 0.03 * u; return at(Math.cos(a) * r, Math.sin(a) * r, T / 2 + 0.004 * (1 - u)); });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; pile.dome('iron', at(Math.cos(a) * 0.096, Math.sin(a) * 0.096, T / 2 + 0.002), [0, 0, 1], 0.0065); }
    } else {
      // Strips of old iron over the ends of the boards.
      const ring = edge(60);
      pile.sheet('iron', ring.length - 1, 4, (u, v) => { const i = Math.round(u * (ring.length - 1)), [x, y] = ring[i], a = (v - 0.5) * Math.PI * 1.25, k = 1 - 0.012 * (1 - Math.cos(a)) / W; return at(x * (k + 0.004), y * (k + 0.004), -Math.sin(a) * (T / 2 + 0.004)); });
      for (const [x, y] of along(edge(60, 0.012), 0.09)) pile.dome('iron', at(x, y, T / 2 + 0.003), out(x, y), 0.005);
    }
  } else {
    const N = 72, R = 26, ring = edge(N / 2).slice(0, N + 3);      // (Closed: the last point is the first.)
    const spot = (u, v) => { const i = Math.min(ring.length - 1, Math.round(v * (ring.length - 1))), [x, y] = ring[i], cy = shape === 'kite' ? 0.1 : 0; return [x * u, cy + (y - cy) * u]; };
    // (Turned back at the very edge, where it is rolled.)
    const cupped = (u) => -0.006 * clamp((u - 0.93) / 0.07, 0, 1);
    for (const [s, key] of [[1, 'metal'], [-1, 'metal']]) pile.sheet(key, R, ring.length - 1, (u, v) => { const [x, y] = spot(u, s > 0 ? 1 - v : v); return at(x, y, s * T / 2 + cupped(u)); }, { uv: ([x, y]) => [x * 3, y * 3], tint: s > 0 ? [1, 1, 1] : [0.6, 0.6, 0.6] });
    pile.bar('trim', edge(60).map(([x, y]) => at(x, y, -0.003)), 0.0072, { sides: 10 });
    for (const [x, y] of along(edge(60, 0.03), 0.075)) pile.dome('trim', at(x, y, T / 2), out(x, y), 0.0065);
    if (dome) {
      pile.dome('trim', at(0, 0, T / 2 - 0.002), [0, 0, 1], 0.07, 0.03, { rings: 10, sides: 36 });
      pile.bar('trim', Array.from({ length: 61 }, (_, i) => { const a = i / 60 * Math.PI * 2; return at(Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0.003); }), 0.004, { sides: 6 });
    } else if (shape === 'tower') for (const y of [-0.3, 0.26]) pile.sheet('trim', 2, 24, (u, v) => at((0.5 - v) * 2 * W * 0.985, y + (u - 0.5) * 0.034, T / 2 + 0.0025 * (u > 0 && u < 1 ? 1 : 0)));
  }

  // The straps: one for the forearm, one for the hand to close on.
  let worn = { loops: [0.105, -0.075].map((x) => [x, 0, face(x, 0) - T / 2 - 0.004 - 0.082]) };
  if (fit) {
    const { side = 'L', forearm = 0.3, girth = 0.055, palm = 0.035 } = fit, m = side === 'L' ? -1 : 1, grip = m * Math.min((forearm + 0.08) / 2, W - 0.075), elbow = grip - m * (forearm + 0.08), arm = grip - m * (0.08 + forearm * 0.5);
    // How far back the arm lies, for no part of it to be in the face or in a batten.
    let axis = Infinity;
    for (let i = 0; i <= 20; i++) axis = Math.min(axis, face(clamp(grip + (elbow - m * girth * 0.5 - grip) * i / 20, -W, W), 0));
    axis -= T / 2 + girth + (wooden && shape === 'tower' ? 0.022 : 0);
    const back = axis - palm, wall = (x, y) => face(x, y) - T / 2 - 0.004, h = 0.058, r = girth * 0.86 + 0.007;
    pile.bar('leather', [...Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI / 2; return [grip, h + 0.022 * Math.cos(a), back + 0.022 - 0.022 * Math.sin(a)]; }), ...Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI / 2; return [grip, -h - 0.022 * Math.sin(a), back + 0.022 - 0.022 * Math.cos(a)]; })].reduce((l, q, i, all) => { if (!i) l.push([grip, q[1], wall(grip, q[1])]); l.push(q); if (i === all.length - 1) l.push([grip, q[1], wall(grip, q[1])]); return l; }, []), 0.0125, { sides: 12 });
    // Straight back from the face, and round behind the arm.
    const round = (u, rr) => { const deep = wall(arm, 0) - axis, long = 2 * deep + Math.PI * rr, s = u * long; if (s < deep) return [rr, wall(arm, 0) - s]; if (s > long - deep) return [-rr, wall(arm, 0) - (long - s)]; const a = (s - deep) / rr; return [Math.cos(a) * rr, axis - Math.sin(a) * rr]; };
    for (const [q, d] of [[1, r + 0.0035], [-1, r]]) pile.sheet('leather', 26, 3, (u, v) => { const [y, z] = round(u, d); return [arm + q * (v - 0.5) * 0.046, y, z]; });
    for (const q of [1, -1]) pile.sheet('leather', 26, 1, (u, v) => { const [y, z] = round(u, q > 0 ? r + 0.0035 * v : r + 0.0035 * (1 - v)); return [arm + q * 0.023, y, z]; });
    for (const [x, y, w] of [[arm, r, 0.046], [grip, h + 0.022, 0.03]]) for (const q of [1, -1]) {
      pile.sheet('leather', 1, 1, (u, v) => at(x + (v - 0.5) * w, q * (y + 0.012) + (u - 0.5) * 0.034, -T / 2 - 0.0045), { tint: [0.8, 0.8, 0.8] });
      pile.dome(wooden ? 'iron' : 'trim', at(x, q * (y + 0.02), -T / 2 - 0.0045), [0, 0, -1], 0.0055);
    }
    worn = { side, loops: [[grip, 0, back], [grip, 0, back]], grip: [grip, 0, back], forearm: [arm, 0, axis] };
  } else {
    for (const [x, w, h] of [[-0.075, 0.02, 0.062], [0.105, 0.012, 0.05]]) {
      pile.sheet('leather', 14, 3, (u, v) => { const a = Math.PI * u; return [x + (v - 0.5) * 2 * w, Math.cos(a) * h, face(x, 0) - T / 2 - 0.004 - Math.sin(a) * 0.088]; });
      pile.sheet('leather', 14, 3, (u, v) => { const a = Math.PI * u; return [x - (v - 0.5) * 2 * w, Math.cos(a) * (h - 0.003), face(x, 0) - T / 2 - 0.004 - Math.sin(a) * 0.085]; });
    }

    for (const [x, h] of [[-0.075, 0.062], [0.105, 0.05]]) for (const s of [1, -1]) {
      pile.sheet('leather', 1, 1, (u, v) => at(x + (v - 0.5) * 0.034, s * h + (u - 0.5) * 0.026 + s * 0.008, -T / 2 - 0.0045), { tint: [0.8, 0.8, 0.8] });
      pile.dome(wooden ? 'iron' : 'trim', at(x, s * (h + 0.008), -T / 2 - 0.0045), [0, 0, -1], 0.0055);
    }
  }

  const materials = {
    wood: wooden ? woodBoardMaterial(GFX, species, 'raw') : null, metal: wooden ? null : metalMaterial(GFX, 'shield', material),
    iron: new GFX.MeshStandardMaterial({ name: 'old iron', color: '#6e655d', metalness: 0.85, roughness: 0.62, side: GFX.DoubleSide }), trim: metalMaterial(GFX, 'shield trim', trim),
    rope: new GFX.MeshStandardMaterial({ name: 'rope', color: '#a98f63', roughness: 0.96 }), leather: new GFX.MeshStandardMaterial({ name: 'strap', color: '#4a2f1e', roughness: 0.75, side: GFX.DoubleSide }),
  };
  const group = new GFX.Group();
  group.name = `${wooden ? 'wood' : material} ${shape} shield`;
  for (const mesh of pile.meshes(GFX, materials)) group.add(mesh);

  // What is painted on it (there is nothing to paint with in a headless simulation).
  let picture = null;
  if (typeof document !== 'undefined' && (badge || number !== null || paint)) {
    const S = 1024, c = document.createElement('canvas'), H = Math.max(...[0, W * 0.5].map((x) => Math.max(-span(x)[0], span(x)[1])));
    c.width = c.height = S;
    const g = c.getContext('2d'), px = (x) => S / 2 + x / (2 * H) * S, py = (y) => S / 2 - y / (2 * H) * S;
    if (paint) {
      g.fillStyle = paint;
      g.beginPath();
      edge(48, 0.024).forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](px(x), py(y)));
      g.fill();
    }
    const size = Math.round((shape === 'round' ? 0.44 : 0.4) / (2 * H) * S), mid = shape === 'kite' ? 0.13 : shape === 'heater' ? 0.05 : 0;
    const art = number !== null ? lettering(size, size, String(number), { fill: accent, edge: '#141414' }) : badge ? emblem(size, badge, { fill: accent, edge: '#141414' }) : null;
    if (art) g.drawImage(art, S / 2 - size / 2, py(mid) - size / 2);
    // Knocked and flaked off with wear.
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 1500 * wear; i++) { g.globalAlpha = 0.25 + 0.75 * rnd(); g.beginPath(); const x = rnd() * S, y = rnd() * S, r = 1 + 7 * rnd() ** 4; g.ellipse(x, y, r * (wooden ? 0.6 : 1), r * (wooden ? 3 : 1), wooden ? 0 : rnd() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 46 * wear; i++) { g.globalAlpha = 0.8; g.lineWidth = 1 + 3 * rnd(); g.beginPath(); const x = rnd() * S, y = rnd() * S, a = rnd() * 6.3, l = 30 + 150 * rnd(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    if (wooden) { g.globalAlpha = 1; for (let i = 0; i <= Math.round(2 * W / 0.095); i++) g.fillRect(px(-W + i * 2 * W / Math.round(2 * W / 0.095)) - 2, 0, 4, S); }
    const map = new GFX.CanvasTexture(c);
    map.colorSpace = GFX.SRGBColorSpace;
    const coat = createPile(), n = 40;
    coat.sheet('paint', n, n, (u, v) => { const x = (v - 0.5) * 2 * W * 0.99, [a, b] = span(x), y = b + (a - b) * u, boss = dome ? Math.max(0, 0.112 - Math.hypot(x, y)) * -0.4 : 0; return at(x, y, T / 2 + (wooden ? 0.0042 : 0.0012) + boss); }, { uv: ([x, y]) => [0.5 + x / (2 * H), 0.5 + y / (2 * H)] });
    [picture] = coat.meshes(GFX, { paint: new GFX.MeshStandardMaterial({ name: 'shield paint', map, transparent: true, depthWrite: false, roughness: wooden ? 0.85 : 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) });
    picture.castShadow = false;
    group.add(picture);
  }
  return {
    name: 'shield', group, shape, material, materials, picture, strap: Object.freeze({ at: [0, 0, 0], along: [1, 0, 0], out: [0, 0, 1], ...worn }),
    dimensions: Object.freeze({ width: 2 * W, height: span(0)[1] - span(0)[0], thickness: T, unit: 'm' }),
    get info() { return { Shape: shape, Material: wooden ? species : material, Width: `${(2 * W).toFixed(2)} m`, Height: `${(span(0)[1] - span(0)[0]).toFixed(2)} m` }; },
  };
}
