/**
 * What goes on the end of the line, in millimeters: hard baits, wire baits, soft plastics, flies and live ones, in patterns of
 * three colors. Each hangs from its line tie at the origin and is drawn along +z, its back up (+y).
 *
 *     const lure = createLure(GFX, 'crankbait', { pattern: 'firetiger' });
 *     lure.update(dt, 1.2);       // drawn through the water at 1.2 m/s: it wobbles, its blades turn
 */
import { Solid, placed, clamp, lerp, smooth, spline } from '../instruments/shape.js';

/** Colors by name: [back, side, belly]. */
export const LURE_PATTERNS = Object.freeze({
  shad: ['#5d6b78', '#d6dbe0', '#f4f1e8'], firetiger: ['#2f7d3a', '#d8d63a', '#e8662a'], craw: ['#5a1d1a', '#b8352a', '#e2872f'], chartreuse: ['#2f3a35', '#c9d93a', '#f0efb0'], bluegill: ['#2f4a45', '#7a8f4a', '#e39a3a'], bone: ['#e9e0c8', '#efe8d6', '#f7f3e8'],
  'green pumpkin': ['#3c4426', '#56602f', '#6d7440'], junebug: ['#2a1740', '#3a2358', '#2b6b4a'], bubblegum: ['#e56a9f', '#f29ac0', '#fbd3e2'], terracotta: ['#7a3f2c', '#d97757', '#f3e3cf'], whistle: ['#1d2f66', '#d23a30', '#f3efe2'],
});
/** The lures: { label, about, kind: how it is fished ('crank', 'spin', 'worm', 'top', 'fly', 'bait'), depth: how deep it runs (m), pattern, weight: how far it casts }. */
export const LURES = Object.freeze({
  crankbait: { label: 'Crankbait', about: 'Dives and wobbles. Wind it in.', kind: 'crank', depth: 1.8, pattern: 'firetiger', weight: 1 },
  jerkbait: { label: 'Jerkbait', about: 'Twitch, twitch, pause.', kind: 'crank', depth: 0.9, pattern: 'shad', weight: 0.9 },
  spinnerbait: { label: 'Spinnerbait', about: 'Flash and thump through the weeds.', kind: 'spin', depth: 0.8, pattern: 'chartreuse', weight: 1.05 },
  jig: { label: 'Bass Jig', about: 'Drag it along the bottom. Wait.', kind: 'worm', depth: 4, pattern: 'craw', weight: 1 },
  worm: { label: 'Plastic Worm', about: 'Slow. Slower. That was too fast.', kind: 'worm', depth: 3, pattern: 'junebug', weight: 0.8 },
  frog: { label: 'Hollow Frog', about: 'Walks over the lily pads.', kind: 'top', depth: 0, pattern: 'green pumpkin', weight: 0.9 },
  popper: { label: 'Popper', about: 'Twitch it and it spits.', kind: 'top', depth: 0, pattern: 'bone', weight: 0.8 },
  fly: { label: 'Woolly Bugger', about: 'For the patient.', kind: 'fly', depth: 0.5, pattern: 'terracotta', weight: 0.7 },
  bobber: { label: 'Worm & Bobber', about: 'A classic. Watch the bobber.', kind: 'bait', depth: 1.4, pattern: 'whistle', weight: 0.75 },
});

const Z = [0, 0, 1];
const chance = (x, y) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hexRGB = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t));
/** A paint job, nose to tail across and back to belly down: a dark back run into bright scaled sides and a pale belly, bars, a gill and a foil sheen. */
function paintMap(GFX, [back, side, belly], { scales = 26, bars = 5, soft = false } = {}) {
  const W = 512, H = 256, data = new Uint8Array(W * H * 4), [b, s, l] = [back, side, belly].map(hexRGB), ink = mix(b, [14, 14, 16], 0.55), white = [255, 252, 240];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / (H - 1);
    let q = v < 0.5 ? mix(b, s, smooth(0.20, 0.38, v)) : mix(s, l, smooth(0.62, 0.80, v));
    if (soft) { if (chance(Math.floor(x / 3), Math.floor(y / 3)) > 0.965) q = mix(q, ink, 0.85); else if (chance(Math.floor(x / 2) + 900, Math.floor(y / 2)) > 0.985) q = mix(q, white, 0.6); } else {
      const row = Math.floor(v * scales * 1.0), a = u * scales * 2 + (row & 1 ? 0.5 : 0), d = Math.hypot((a % 1) - 0.5, (v * scales) % 1 - 0.5), net = smooth(0.40, 0.56, d) * smooth(0.16, 0.24, v) * smooth(0.72, 0.60, v) * smooth(0.22, 0.28, u);
      q = mix(q, ink, 0.55 * net);
      q = mix(q, white, 0.45 * smooth(0.10, 0, Math.abs(v - 0.44)) * (0.6 + 0.4 * Math.sin(u * 60)));
      const wave = u + 0.018 * Math.sin(v * 9), bar = bars ? smooth(0.55, 0.80, 0.5 + 0.5 * Math.cos((wave - 0.32) * bars * 9)) * smooth(0.30, 0.36, u) * smooth(0.62, 0.50, v) * smooth(0.08, 0.2, v) : 0;
      q = mix(q, ink, 0.8 * bar);
      q = mix(q, [196, 40, 34], 0.85 * smooth(0.012, 0.006, Math.abs(u - 0.235 + 0.10 * (v - 0.55) ** 2 * 4)) * smooth(0.42, 0.48, v) * smooth(0.72, 0.66, v));
    }
    data.set([...q.map((c) => clamp(c, 0, 255)), 255], (y * W + x) * 4);
  }
  const map = new GFX.DataTexture(data, W, H);
  map.colorSpace = GFX.SRGBColorSpace;
  map.magFilter = GFX.LinearFilter; map.minFilter = GFX.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true;
  return map;
}

/** Builds a lure: see above. `scale` is how big it is drawn (1 is life). */
export function createLure(GFX, kind = 'crankbait', { pattern, scale = 1 } = {}) {
  const spec = LURES[kind];
  if (!spec) throw new RangeError(`lure: no '${kind}' (${Object.keys(LURES).join(', ')})`);
  const colors = LURE_PATTERNS[pattern ?? spec.pattern];
  if (!colors) throw new RangeError(`lure: no pattern '${pattern}' (${Object.keys(LURE_PATTERNS).join(', ')})`);
  const group = new GFX.Group(), body = new GFX.Group(), spins = [], [back, side, belly] = colors;
  group.name = spec.label;
  group.scale.setScalar(scale);
  group.add(body);
  const std = (name, color, roughness, metalness = 0, extra = {}) => new GFX.MeshPhysicalMaterial({ name: `lure ${name}`, color: new GFX.Color(color), roughness, metalness, ...extra });
  const soft = kind === 'worm' || kind === 'frog' || kind === 'jig' || kind === 'fly';
  const M = {
    paint: std('paint', '#ffffff', 0.3, 0.12, { map: paintMap(GFX, colors, { bars: kind === 'popper' ? 0 : 5 }), clearcoat: 1, clearcoatRoughness: 0.06 }), soft: std('soft', '#ffffff', 0.38, 0, { map: paintMap(GFX, colors, { soft: true }), clearcoat: 0.4, clearcoatRoughness: 0.4 }),
    metal: std('metal', '#c9ced3', 0.2, 0.95), black: std('black nickel', '#4a4d54', 0.22, 0.9), silver: std('silver blade', '#e9edf0', 0.08, 1), gold: std('gold', '#e8b94a', 0.1, 1),
    eye: std('eye', '#f2c53c', 0.15, 0.5, { clearcoat: 1 }), pupil: std('pupil', '#0d0c0b', 0.08, 0, { clearcoat: 1 }), clear: std('lip', '#e3f1f4', 0.05, 0, { transparent: true, opacity: 0.42, side: GFX.DoubleSide, clearcoat: 1 }), lead: std('lead', side, 0.25, 0.1, { clearcoat: 1 }),
    red: std('red', '#d6322a', 0.18, 0, { clearcoat: 1, clearcoatRoughness: 0.05 }), white: std('white', '#f8f4e8', 0.18, 0, { clearcoat: 1, clearcoatRoughness: 0.05 }), feather: std('feather', '#f4efe2', 0.8), worm: std('worm', '#b9705f', 0.32, 0, { clearcoat: 0.8, clearcoatRoughness: 0.2 }), collar: std('collar', '#9d5548', 0.35, 0, { clearcoat: 0.8 }),
    skirt: std('skirt', side, 0.5), 'skirt back': std('skirt back', back, 0.5), 'skirt belly': std('skirt belly', belly, 0.5), thread: std('thread', back, 0.6),
  };
  const add = (material, build, parent = body, uv = null) => {
    const s = new Solid();
    build(s);
    const g = s.finish(GFX);
    if (uv) { const P = g.attributes.position.array, t = g.attributes.uv.array; for (let i = 0; i < P.length / 3; i++) [t[i * 2], t[i * 2 + 1]] = uv(P[i * 3] * 1000, P[i * 3 + 1] * 1000, P[i * 3 + 2] * 1000); }
    const m = new GFX.Mesh(g, M[material]);
    m.name = `lure ${material}`;
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  /** A body lofted nose (z 0) to tail (−long) through [along, half width, up, down, how high its middle is]..., painted by where each point is. */
  const loft = (material, list, { at = [0, 0, 0], around = 40, sharp = 1 } = {}) => {
    const path = spline(list.map(([z, w, u, d, m = 0]) => [z, w, u, d, m]), 7), z0 = list[0][0], z1 = list[list.length - 1][0];
    const row = (z) => { let i = 0; while (i < path.length - 2 && path[i + 1][0] < z) i++; const a = path[i], b = path[i + 1], t = clamp((z - a[0]) / (b[0] - a[0] || 1)); return a.map((v, k) => lerp(v, b[k], t)); };
    return add(material, (s) => s.grid(path.map(([z, w, u, d, m]) => Array.from({ length: around }, (_, j) => { const a = (j / around) * 2 * Math.PI, y = Math.sin(a), c = Math.cos(a), e = Math.sign(c) * Math.abs(c) ** sharp; return [at[0] + Math.max(0.02, w) * e, at[1] + m + (y > 0 ? y * Math.max(0.02, u) : y * Math.max(0.02, d)), at[2] - z]; })), { closed: true }), body, (x, y, zz) => {
      const z = at[2] - zz, [, w, u, d, m] = row(z), h = y - at[1] - m;
      return [clamp((z - z0) / (z1 - z0)), Math.atan2(Math.abs(x - at[0]) / Math.max(0.1, w), h / Math.max(0.1, h > 0 ? u : d)) / Math.PI];
    });
  };
  /** Eyes with foil round them, set in on either side. */
  const eyes = (z, y, x, r, tilt = [0, 0]) => { for (const k of [1, -1]) {
    const to = placed([k * x, y, z], [k, tilt[0], tilt[1]]);
    add('white', (s) => s.lathe([[[r * 1.16, -r * 0.4], [r * 1.18, 0], [r * 1.02, r * 0.16]]], { to, around: 28 }));
    add('eye', (s) => s.lathe([[[r * 1.04, 0], [r * 0.98, r * 0.18], [r * 0.80, r * 0.34], [r * 0.50, r * 0.46]]], { to, around: 28 }));
    add('pupil', (s) => s.lathe([[[r * 0.52, r * 0.45], [r * 0.40, r * 0.50], [r * 0.2, r * 0.54], [0.01, r * 0.555]]], { to, around: 24 }));
  } };
  /** A hook hung from (y, z): an eye, a shank, a round bend and a barbed point, for each of `turns` about the shank. */
  const hook = (z, y, size, turns, { parent = body, lie = 0, ring = true, material = 'black' } = {}) => {
    const wire = Math.max(0.5, size * 0.05), C = Math.cos(lie), S = Math.sin(lie), swing = ([a, b, c]) => [a, y - (b * C - c * S), z + b * S + c * C];
    add(material, (s) => {
      for (const t of turns) {
        const c = Math.cos(t), d = Math.sin(t), at = (u, v) => swing([u * d, v, -u * c]), r = size * 0.27, pts = [at(0, wire * 2.4), at(0, size * 0.62)];
        for (let i = 1; i <= 14; i++) { const a = (i / 14) * Math.PI * 1.02; pts.push(at(r - r * Math.cos(a), size * 0.62 + r * Math.sin(a))); }
        pts.push(at(r * 2.02, size * 0.50), at(r * 1.98, size * 0.34));
        s.bar(pts, (v) => wire * (v > 0.90 ? Math.max(0.05, (1 - v) * 10) : 1), { around: 9 });
        s.bar([at(r * 2.02, size * 0.50), at(r * 1.78, size * 0.60)], (v) => wire * 0.75 * (1.05 - v), { around: 6 });
      }
      const loop = (o, rr, w, flat) => s.bar(Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * 2 * Math.PI; return swing(flat ? [rr * Math.cos(a), o + rr * Math.sin(a), 0] : [0, o + rr * Math.sin(a), rr * Math.cos(a)]); }), w, { around: 7 });
      loop(wire * 0.6, wire * 2, wire * 0.9, true);
      if (ring) { loop(-wire * 2.2, wire * 2.9, wire * 0.55, false); loop(-wire * 5.0, wire * 1.9, wire * 0.6, true); }
    }, parent);
  };
  const three = [Math.PI / 3, Math.PI, (5 * Math.PI) / 3];
  /** The eye its line is tied to, at the nose. */
  const tie = (y = 0, z = 0) => add('metal', (s) => s.bar(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * 2 * Math.PI; return [0, y + 1.7 * Math.sin(a), z + 1.4 + 1.7 * Math.cos(a)]; }), 0.42, { around: 8 }));
  /** A skirt of rubber strands from `z`, flaring and falling back: three colors of them. */
  const skirt = (z, r, long, n = 72, { y = 0, droop = 0.10, thick = 0.62, parts = ['skirt', 'skirt back', 'skirt belly'] } = {}) => parts.forEach((material, m) => add(material, (s) => {
    for (let i = m; i < n; i += parts.length) {
      const a = i * 2.39996, k = r * (0.62 + 0.45 * chance(i, 1)), c = Math.cos(a), d = Math.sin(a), l = long * (0.86 + 0.24 * chance(i, 2)), w = 0.9 * Math.sin(i);
      s.bar(Array.from({ length: 9 }, (_, j) => { const t = j / 8, e = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5); return [c * (r * 0.24 + k * e) + w * t * Math.sin(t * 6), y + d * (r * 0.24 + k * e) - long * droop * t * t, z - l * t + 3 * Math.sin(Math.PI * Math.min(1, t * 2)) * 0.6]; }), (t) => thick * (1 - 0.25 * t), { around: 5 });
    }
  }));
  const bib = (outline, y0, z0, fall, out, thick = 1.1) => add('clear', (s) => s.plate(spline(outline, 5, true), [[[0.5, 0], [0, 0.4], [0, thick - 0.4], [0.5, thick]]], { to: ([x, y, h]) => [x, y0 - y * fall + h * out - (x * x) * 0.012, z0 + y * out + h * fall], bottom: true }));

  if (kind === 'crankbait') {
    loft('paint', [[0, 0.1, 0.1, 0.1, 0.5], [1.4, 4.2, 4.0, 4.0, 0.4], [6, 7.6, 7.8, 8.6], [15, 9.8, 10.6, 12.6], [27, 8.8, 9.2, 11], [41, 4.8, 5, 5.8, 0.6], [51, 1.9, 2.3, 2.4, 1], [53, 0.1, 0.1, 0.1, 1]]);
    bib([[-5, -4], [5, -4], [8.6, 5], [9.4, 13], [6.4, 21], [0, 24], [-6.4, 21], [-9.4, 13], [-8.6, 5]], -4.6, -2.5, 0.60, 0.80);
    tie(-1.5, 0.4); eyes(-9.4, 3.6, 7.6, 3.3, [0.16, 0.25]); hook(-22, -14.8, 15, three); hook(-54.6, 0, 14, three, { lie: 0.5 });
  } else if (kind === 'jerkbait') {
    loft('paint', [[0, 0.1, 0.1, 0.1], [1.8, 2.8, 2.7, 2.9], [11, 5.4, 5.9, 6.3], [36, 6.3, 7.3, 7.7], [70, 4.7, 5.2, 5.4], [95, 1.8, 2.1, 2.1], [99, 0.1, 0.1, 0.1]]);
    bib([[-2.6, -3], [2.6, -3], [4.4, 4], [4.5, 9], [2.8, 13], [0, 14], [-2.8, 13], [-4.5, 9], [-4.4, 4]], -1.8, -1.6, 0.72, 0.69, 0.9);
    tie(0.4, 0.3); eyes(-10, 1.6, 4.6, 2.7, [0.1, 0.18]); hook(-29, -9.6, 13, three); hook(-61, -8.2, 13, three); hook(-101, 0, 13, three, { lie: 0.6 });
  } else if (kind === 'popper') {
    loft('paint', [[3.6, 3, 2.4, 2.4, 0.4], [2.6, 6.2, 5.8, 5.4, 0.4], [0, 9.2, 9.3, 8.4, 0.3], [0.8, 9.7, 9.8, 8.9, 0.3], [11, 8.4, 8.8, 9], [30, 7.3, 7.7, 8.1], [46, 4.6, 4.9, 5.1], [57, 2, 2, 2], [59, 0.1, 0.1, 0.1]]);
    add('red', (s) => s.lathe([[[8.8, -0.4], [6.0, -2.7], [2.6, -3.6], [0.01, -3.7]]], { to: placed([0, 0.7, -0.2], Z), around: 34 }));
    tie(0.4, -2.4); eyes(-9.5, 4.2, 7.4, 3.4, [0.2, 0.1]); hook(-23, -10.8, 14, three); hook(-61.5, 0, 14, three, { lie: 0.7 });
    add('feather', (s) => { for (let i = 0; i < 26; i++) { const a = i * 2.39996, k = 0.35 + 0.65 * chance(i, 6), l = 26 + 10 * chance(i, 7); s.bar([[0, 0, -66], [Math.cos(a) * 3.4 * k, Math.sin(a) * 3.4 * k, -66 - l * 0.4], [Math.cos(a) * 5.5 * k, Math.sin(a) * 5.0 * k, -66 - l]], (t) => 0.85 * Math.sin(Math.PI * (0.15 + 0.85 * t)) + 0.08, { around: 6 }); } });
  } else if (kind === 'spinnerbait') {
    // One wire: from the blades down to a coil the line is tied in, and back into the head.
    add('metal', (s) => s.bar(spline([[0, 43, -50], [0, 34, -36], [0, 14, -9], [0, 3.4, 0.6], [0, 2.6, 3.6], [0.4, 0, 5], [0.8, -2.6, 3.6], [0.8, -2.8, 0.8], [0.6, -0.6, -0.4], [0.3, -4, -1.2], [0, -14, -9], [0, -25, -20]], 8), 0.62, { around: 9 }));
    loft('paint', [[0, 0.1, 0.1, 0.1], [1.6, 2.8, 2.8, 2.8], [8, 5.2, 5.4, 6], [15, 4.4, 4.2, 4.6], [19, 2.4, 2.4, 2.4], [24, 2.4, 2.4, 2.4], [24.5, 0.1, 0.1, 0.1]], { at: [0, -28, -17] });
    eyes(-25, -27, 4.6, 2.5, [0.1, 0.2]);
    skirt(-39, 11, 46, 84, { y: -28 });
    hook(-40, -28, 30, [Math.PI], { lie: -Math.PI / 2, ring: false });
    add('gold', (s) => { for (const [z, y] of [[-40, 37], [-45, 40.2]]) s.lathe([[[0.01, -1.9], [1.4, -1.3], [1.9, 0], [1.4, 1.3], [0.01, 1.9]]], { to: placed([0, y, z], [0, 0.55, -0.8]), around: 14 }); });
    for (const [z, y, l, w, m] of [[-31, 29, 14, 0.52, 'silver'], [-52, 44, 25, 0.34, 'gold']]) {
      const j = new GFX.Group(), spin = new GFX.Group();
      j.position.set(0, y / 1000, z / 1000); j.rotation.x = 0.45; j.add(spin); body.add(j);
      // A dished leaf: broad behind its middle, on a clevis.
      add(m, (s) => s.grid(Array.from({ length: 25 }, (_, i) => { const t = i / 24, half = l * w * Math.sin(Math.PI * t ** 0.72) ** 0.85; return Array.from({ length: 13 }, (__, k) => { const e = (k / 12) * 2 - 1; return [e * half, 3.4 + l * 0.24 * Math.sin(Math.PI * t) * (1 - e * e), -1.5 - t * l * 2]; }); }), { core: [0, -200, -l] }), spin);
      add(m, (s) => s.grid(Array.from({ length: 25 }, (_, i) => { const t = i / 24, half = l * w * Math.sin(Math.PI * t ** 0.72) ** 0.85; return Array.from({ length: 13 }, (__, k) => { const e = (k / 12) * 2 - 1; return [e * half, 3.0 + l * 0.24 * Math.sin(Math.PI * t) * (1 - e * e), -1.5 - t * l * 2]; }); }), { core: [0, 200, -l] }), spin);
      add('metal', (s) => { s.bar(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 2 * Math.PI; return [0, 1.7 + 1.9 * Math.sin(a), -1.0 + 1.9 * Math.cos(a)]; }), 0.45, { around: 7 }); }, spin);
      spins.push(spin);
    }
  } else if (kind === 'jig') {
    loft('lead', [[0, 0.1, 0.1, 0.1], [1.6, 3.2, 3.2, 3.2], [8, 7.6, 6.8, 7.8], [13, 7.2, 6.2, 7], [18, 3, 3, 3], [22, 3, 3, 3], [22.5, 0.1, 0.1, 0.1]]);
    tie(4.4, -1.5); eyes(-8, 1, 6.9, 2.7, [0.05, 0.12]); skirt(-20, 14, 40, 96, { droop: 0.14 }); hook(-18, 1, 40, [Math.PI], { lie: -Math.PI / 2, ring: false });
    // A weed guard, and a craw for a trailer: a ribbed body and two claws held up.
    add('skirt back', (s) => { for (let i = 0; i < 18; i++) { const a = (i / 17 - 0.5) * 0.7; s.bar([[a * 2, 5, -10], [a * 9, 14, -25], [a * 15, 20, -38]], 0.36, { around: 5 }); } });
    const chew = (x, y, z) => [clamp(-z / 110), 0.25 + 0.5 * clamp(0.5 - y / 16)];
    add('soft', (s) => s.bar(Array.from({ length: 40 }, (_, i) => [0, -1, -34 - i * 0.9]), (t) => (4.6 - 1.2 * t) * (1 + 0.10 * Math.cos(t * 60)), { around: 18 }), body, chew);
    for (const k of [1, -1]) {
      add('soft', (s) => s.bar(spline([[k * 2, -1, -64], [k * 8, 2, -72], [k * 12, 6, -80]], 8), (t) => 2.1 + 0.4 * Math.cos(t * 26), { around: 12 }), body, chew);
      add('soft', (s) => { s.bar(spline([[k * 12, 6, -79], [k * 15, 9, -87], [k * 14, 12, -98], [k * 10, 14, -106]], 8), (t) => 1.8 + 5.0 * Math.sin(Math.PI * clamp(t * 0.92 + 0.04)) ** 0.9 * (1 - 0.35 * t), { around: 16 }); s.bar(spline([[k * 16, 10, -90], [k * 21, 12, -97], [k * 19, 14, -105]], 7), (t) => 2.4 * (1.02 - t), { around: 12 }); }, body, chew);
    }
  } else if (kind === 'worm') {
    add('black', (s) => s.lathe([[[0.7, 5], [1.8, 3.6], [4.2, -5.2], [4.4, -7.4], [3.4, -8.4], [0.01, -8.4]]], { to: placed([0, 0, 0], Z), around: 26 }));
    const path = Array.from({ length: 90 }, (_, i) => { const t = i / 89; return [10 * Math.sin(t * 4.6) * t * t, -3 * t * t * Math.cos(t * 6), -8 - 165 * t]; });
    add('soft', (s) => s.bar(path, (t) => (t < 0.05 ? 2.6 + t * 46 : lerp(4.9, 1.5, smooth(0.35, 0.92, t))) * (1 + 0.055 * Math.cos(t * 330)) * (t > 0.86 ? 1 + 0.7 * Math.sin(((t - 0.86) / 0.14) * Math.PI) : 1), { around: 18 }), body, (x, y, z) => [clamp(-z / 173), 0.25 + 0.5 * clamp(0.5 - y / 14)]);
    hook(-30, 2.5, 30, [0], { lie: -Math.PI / 2, ring: false }); tie(0, 4.4);
  } else if (kind === 'frog') {
    loft('soft', [[0, 0.1, 0.1, 0.1, 1], [1.6, 4.4, 3.4, 3.2, 1], [9, 11, 7.4, 6.8, 1], [22, 15.4, 10.4, 9.4], [36, 12.8, 8.6, 8], [48, 6, 4.6, 4.4], [53, 0.1, 0.1, 0.1]], { sharp: 0.9 });
    tie(1, 0.5);
    for (const k of [1, -1]) {
      const to = placed([k * 7.6, 8.6, -13], [k * 0.62, 0.74, 0.26]);
      add('soft', (s) => s.lathe([[[5.0, -3], [5.2, 0], [4.3, 1.4]]], { to, around: 24 }), body, () => [0.5, 0.2]);
      add('eye', (s) => s.lathe([[[4.3, 0.8], [3.9, 2.2], [2.9, 3.3], [2.1, 3.8]]], { to, around: 24 }));
      add('pupil', (s) => s.lathe([[[2.15, 3.75], [1.2, 4.2], [0.01, 4.35]]], { to, around: 20 }));
      // The hooks lie up along its back, points in its skin.
      add('black', (s) => s.bar(spline([[k * 2.4, 1.5, -49], [k * 7, 2, -55], [k * 11.5, 5, -57.5], [k * 13.4, 9.6, -54], [k * 13, 12, -46], [k * 12, 11.6, -38]], 8), (t) => 0.85 * (t > 0.9 ? (1 - t) * 10 + 0.05 : 1), { around: 9 }));
      for (const [m, first] of [['skirt', 0], ['skirt back', 1], ['skirt belly', 2]]) add(m, (s) => { for (let i = first; i < 48; i += 3) { const a = i * 2.39996, q = 0.35 + 0.65 * chance(i, k + 5), l = 40 + 12 * chance(i, k + 9); s.bar(spline([[k * 6, 0, -48], [k * (13 + 1.5 * Math.cos(a)), 1 + 1.5 * Math.sin(a), -58], [k * (17 + 4 * q * Math.cos(a)), 4 * q * Math.sin(a), -58 - l * 0.45], [k * (18 + 8 * q * Math.cos(a)), 7 * q * Math.sin(a) - 4, -58 - l]], 4), 0.62, { around: 5 }); } });
    }
  } else if (kind === 'fly') {
    add('gold', (s) => s.lathe([[[0.7, 3], [2.0, 2.4], [3.0, 0.6], [3.0, -0.6], [2.0, -2.4], [0.7, -3]]], { to: placed([0, 0, -2], Z), around: 24 }));
    // Chenille, wound; hackle, through it; marabou behind.
    add('thread', (s) => s.bar(Array.from({ length: 160 }, (_, i) => { const t = i / 159, a = t * 60; return [2.0 * Math.cos(a), 2.0 * Math.sin(a), -5 - 24 * t]; }), 1.25, { around: 7 }));
    add('skirt', (s) => { for (let i = 0; i < 260; i++) { const t = i / 259, a = i * 2.39996, r = (8.5 - 3 * t) * (0.7 + 0.4 * chance(i, 3)), z = -6 - 21 * t; s.bar([[2 * Math.cos(a), 2 * Math.sin(a), z], [r * 0.7 * Math.cos(a), r * 0.7 * Math.sin(a), z - 1.6], [r * Math.cos(a), r * Math.sin(a), z - 5]], (v) => 0.17 * (1.05 - v), { around: 4 }); } });
    skirt(-28, 4.6, 30, 90, { thick: 0.42, droop: 0.05 });
    hook(-3, 0, 27, [0], { lie: -Math.PI / 2, ring: false });
  } else {
    // A worm on a hook, a split shot, and a float over them: the float goes up the line by the depth it is set to.
    hook(0, 0, 24, [0], { ring: false });
    add('worm', (s) => s.bar(Array.from({ length: 80 }, (_, i) => { const t = i / 79; return [5 * Math.sin(t * 10) * (0.4 + t), -4 - 40 * t + 7 * Math.sin(t * 5.5), -4 - 8 * Math.sin(t * 4.2)]; }), (t) => 2.5 * Math.sin(Math.PI * clamp(t * 0.9 + 0.07)) ** 0.35 * (1 - 0.35 * t) * (1 + 0.07 * Math.cos(t * 240)), { around: 14 }));
    add('collar', (s) => s.bar(Array.from({ length: 10 }, (_, i) => { const t = 0.26 + (i / 9) * 0.10; return [5 * Math.sin(t * 10) * (0.4 + t), -4 - 40 * t + 7 * Math.sin(t * 5.5), -4 - 8 * Math.sin(t * 4.2)]; }), (t) => 2.75 + 0.25 * Math.sin(Math.PI * t), { around: 16 }));
    add('metal', (s) => s.lathe([[[0.01, 3], [2.0, 2.2], [3, 0], [2.0, -2.2], [0.01, -3]]], { to: placed([0, 30, 0], [0, 1, 0]), around: 18 }));
    const float = new GFX.Group();
    float.name = 'bobber';
    group.add(float);
    const round = (a, b, r = 17) => Array.from({ length: 14 }, (_, i) => { const t = lerp(a, b, i / 13); return [r * Math.cos(t), r * Math.sin(t)]; });
    add('red', (s) => s.lathe([round(0.05, 1.36), [[3.5, 16.6], [3.6, 18], [3.6, 23.4]], [[3.6, 23.4], [3.0, 24.4], [0.01, 24.6]]], { to: placed([0, 0, 0], [0, 1, 0]), around: 44 }), float);
    add('white', (s) => s.lathe([round(-1.40, -0.05), [[2.9, -16.7], [2.8, -18], [2.6, -21]], [[2.6, -21], [0.01, -21.6]]], { to: placed([0, 0, 0], [0, 1, 0]), around: 44 }), float);
    add('black', (s) => s.lathe([[[16.9, -1.0], [17.35, -0.6], [17.35, 0.6], [16.9, 1.0]]], { to: placed([0, 0, 0], [0, 1, 0]), around: 44 }), float);
    add('metal', (s) => s.bar(spline([[0, -21, 0], [0, -24, 0.6], [1.6, -25.6, 0], [2.4, -23.6, 0]], 6), 0.4, { around: 7 }), float);
    float.position.y = 0.07;
  }
  let t = 0;
  return {
    group, kind, spec, soft, materials: M, bobber: group.children.find((o) => o.name === 'bobber') ?? null,
    /** Draws it through the water at `speed` (m/s) for `dt` seconds. */
    update(dt, speed = 0) {
      t += dt * (4 + speed * 16);
      const w = Math.min(1, speed);
      body.rotation.y = spec.kind === 'crank' ? Math.sin(t) * 0.28 * w : spec.kind === 'top' ? Math.sin(t * 0.3) * 0.3 * w : 0;
      body.rotation.z = spec.kind === 'crank' ? Math.cos(t) * 0.22 * w : 0;
      for (const [i, s] of spins.entries()) s.rotation.z += dt * speed * (26 - i * 7);
    },
    dispose() { group.traverse((o) => o.geometry?.dispose()); for (const m of Object.values(M)) { m.map?.dispose(); m.dispose(); } group.parent?.remove(group); },
  };
}
