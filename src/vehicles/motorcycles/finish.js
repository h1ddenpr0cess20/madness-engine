/** The colors, finishes and paintwork of the motorcycles (vehicles/motorcycles.js). */
const freeze = Object.freeze;

/** The surfaces that can be colored, and what each is made of: [color, roughness, metalness, clear coat]. */
export const MOTORCYCLE_SURFACES = freeze({
  body: ['#c8623f', 0.32, 0.1, 1], panel: ['#f3e6d0', 0.32, 0.05, 1], stripe: ['#3a2620', 0.32, 0.05, 1], frame: ['#141416', 0.3, 0.1, 1], bags: ['#1b1614', 0.62, 0, 0],
  seat: ['#241a17', 0.6, 0, 0], piping: ['#d9b48a', 0.6, 0, 0], grips: ['#17171a', 0.85, 0, 0], lettering: ['#f3e6d0', 0.3, 0.1, 1], whitewall: ['#ece7dc', 0.8, 0, 0], tire: ['#1b1b1d', 0.92, 0, 0], rims: ['#e3e6e8', 0.09, 1, 0],
  cylinder: ['#25262a', 0.62, 0.35, 0], fin: ['#c4c8cb', 0.28, 0.95, 0], head: ['#9ea3a8', 0.42, 0.85, 0], rocker: ['#dfe3e6', 0.1, 1, 0], case: ['#a4a9ad', 0.44, 0.85, 0], cover: ['#dfe3e6', 0.1, 1, 0],
  chrome: ['#e6e9eb', 0.06, 1, 0], pipes: ['#e6e9eb', 0.07, 1, 0], emblem: ['#d97757', 0.35, 0.2, 0.6],
});
/** What the rest is: fixed, as what it does needs it to be. */
const FIXED = freeze({
  bolt: ['#c9cdd1', 0.24, 1, 0], alloy: ['#c6cacd', 0.26, 0.95, 0], steel: ['#8f959a', 0.36, 0.95, 0], spring: ['#dfe3e6', 0.14, 1, 0], black: ['#161618', 0.5, 0.1, 0], rubber: ['#1a1a1c', 0.9, 0, 0], gasket: ['#19191b', 0.85, 0, 0],
  wire: ['#1c1c1f', 0.55, 0, 0], porcelain: ['#eee9df', 0.3, 0, 0], belt: ['#1a1a1b', 0.86, 0, 0], chain: ['#7f8488', 0.34, 0.95, 0], filter: ['#2a2422', 0.95, 0, 0], 'pipe bore': ['#0d0b0a', 0.95, 0, 0], brass: ['#c9a04e', 0.25, 1, 0],
  mirror: ['#cfd8de', 0.03, 1, 0], glass: ['#dcebf0', 0.04, 0, 0], lens: ['#eef4f6', 0.05, 0, 0], reflector: ['#eef1f3', 0.12, 1, 0], bulb: ['#fff3cf', 0.3, 0, 0], 'red lamp': ['#c01712', 0.12, 0, 1], 'amber lamp': ['#ee8a1a', 0.12, 0, 1],
  dial: ['#f1ead9', 0.6, 0, 0], ink: ['#1d1a18', 0.6, 0, 0], needle: ['#d2452c', 0.5, 0, 0], plate: ['#f0ebdd', 0.5, 0.1, 0], 'plate ink': ['#2c3c58', 0.5, 0, 0], stud: ['#d8dcdf', 0.12, 1, 0], disc: ['#b5babd', 0.3, 0.95, 0],
});

const colors = (body, panel, stripe, seat, extra = {}) => freeze({ body, panel, stripe, seat, bags: seat, lettering: panel, ...extra });
/** Whole sets of colors, for `palette`. */
export const MOTORCYCLE_PALETTES = freeze({
  terracotta: colors('#c55f3c', '#f3e6d0', '#3a2620', '#2a1c17', { piping: '#d9b48a' }),
  'midnight oil': colors('#121317', '#d97757', '#f0dfc6', '#17161a', { lettering: '#f0dfc6', piping: '#d97757' }),
  oxblood: colors('#5d1219', '#e8d8b8', '#c49a4a', '#2b1512'),
  'sea glass': colors('#2f7d78', '#f1ead8', '#c4643f', '#5a3a28', { piping: '#f1ead8' }),
  'root beer': colors('#4a2413', '#c98a4b', '#f1dcb4', '#3a2115', { lettering: '#f1dcb4' }),
  'candy apple': colors('#a30d17', '#f4efe6', '#d9b45a', '#161517'),
  'police line': colors('#f2f0ea', '#16171a', '#8d9297', '#161517', { lettering: '#16171a' }),
  'desert rat': colors('#8d8462', '#5d5a42', '#d6cba4', '#4a3a2a', { lettering: '#d6cba4' }),
  'deep violet': colors('#33195c', '#8d6fd0', '#e9dcff', '#17131f', { lettering: '#e9dcff' }),
  goldenrod: colors('#d9930f', '#1c1a18', '#f6e6bd', '#1c1a18', { lettering: '#1c1a18' }),
});
/** How the paint is laid out over the tank and fenders. */
export const MOTORCYCLE_SCHEMES = freeze(['two-tone', 'flames', 'scallops', 'sunburst', 'pinstripe', 'plain']);
/** What the paint is like: solid gloss, candy over metal, metal flake, pearl, or flat. */
export const MOTORCYCLE_FINISHES = freeze({ gloss: [0.32, 0.05, 1], candy: [0.2, 0.62, 1], flake: [0.26, 0.55, 1], pearl: [0.3, 0.3, 1], matte: [0.62, 0, 0] });
/** What the engine's castings are finished in: its cases, covers, cylinders and their fins' edges, heads and rockers. */
export const ENGINE_FINISHES = freeze({
  polished: {},
  'black and chrome': { cylinder: ['#131315', 0.5, 0.3], case: ['#17171a', 0.42, 0.4], head: ['#17171a', 0.42, 0.4] },
  blackout: { cylinder: ['#131315', 0.5, 0.3], fin: ['#1b1b1e', 0.4, 0.5], case: ['#17171a', 0.42, 0.4], head: ['#17171a', 0.42, 0.4], cover: ['#1a1a1d', 0.24, 0.6], rocker: ['#1a1a1d', 0.24, 0.6] },
  'raw alloy': { cylinder: ['#8d9195', 0.55, 0.8], fin: ['#b7bbbe', 0.4, 0.9], cover: ['#b4b8bb', 0.34, 0.95], rocker: ['#b4b8bb', 0.34, 0.95] },
  bronze: { cylinder: ['#1b1817', 0.55, 0.3], case: ['#6b4a2c', 0.4, 0.9], head: ['#6b4a2c', 0.4, 0.9], cover: ['#c08a4a', 0.16, 1], rocker: ['#c08a4a', 0.16, 1] },
});
/** What the bars, pipes, wheels' rims and trim are plated with. */
export const METALWORK = freeze({ chrome: ['#e6e9eb', 0.06, 1], black: ['#161618', 0.28, 0.5], brass: ['#d0a552', 0.14, 1], nickel: ['#cfc8b8', 0.12, 1], 'brushed steel': ['#b2b6b9', 0.34, 0.95] });

/** A named entry of `table`, or a RangeError that says what there is. */
export function oneOf(value, table, what) {
  const names = Array.isArray(table) ? table : Object.keys(table);
  if (!names.includes(value)) throw new RangeError(`motorcycle: no ${what} '${value}' (${names.join(', ')})`);
  return value;
}
export function hexOf(value, what) {
  if (typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value)) throw new TypeError(`motorcycle: ${what} must be a six-digit hex color`);
  return value.toLowerCase();
}

/** The material of a surface; the painted panels are each given one of their own (`body tank`...), for their maps. */
export function material(GFX, key) {
  const [color, roughness, metalness, clearcoat] = MOTORCYCLE_SURFACES[key.replace(/^(body|whitewall) .*/, '$1')] ?? FIXED[key];
  const m = new GFX.MeshPhysicalMaterial({ name: `motorcycle ${key}`, color: new GFX.Color(color), roughness, metalness, clearcoat, clearcoatRoughness: 0.04 });
  if (key === 'glass') Object.assign(m, { transparent: true, opacity: 0.2, depthWrite: false, side: GFX.DoubleSide });
  if (key === 'lens') Object.assign(m, { transparent: true, opacity: 0.28, depthWrite: false });
  if (key === 'pipe bore') m.side = GFX.DoubleSide;
  if (/lamp$/.test(key)) { m.emissive.set(color); m.emissiveIntensity = 0.25; }
  if (key === 'bulb') { m.emissive.set('#ffe9b8'); m.emissiveIntensity = 0; }
  return m;
}

const bytes = (s) => { const b = atob(s), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };

/** A modeled part (scripts/motorcycles/shop.py's `pack`) as a geometry. */
export function unpack(GFX, part) {
  const q = new Uint16Array(bytes(part.position).buffer), n16 = new Int16Array(bytes(part.normal).buffer), { lo, hi } = part, count = q.length / 3;
  const position = new Float32Array(q.length), normal = new Float32Array(q.length), uv = new Float32Array(count * 2);
  for (let i = 0; i < q.length; i++) { const a = i % 3; position[i] = lo[a] + (q[i] / 65535) * (hi[a] - lo[a]); normal[i] = n16[i] / 32767; }
  if (part.uv) { const t = new Uint16Array(bytes(part.uv).buffer); for (let i = 0; i < t.length; i++) uv[i] = t[i] / 65535; }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(position, 3));
  g.setAttribute('normal', new GFX.BufferAttribute(normal, 3));
  g.setAttribute('uv', new GFX.BufferAttribute(uv, 2));
  g.setIndex(new GFX.BufferAttribute(new Uint16Array(bytes(part.index).buffer), 1));
  g.computeBoundingSphere();
  return g;
}

const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** How well two colors tell apart: 1 (the same) to 21 (black on white). */
export const contrast = (a, b) => { const [p, q] = [light(a), light(b)]; return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };
/** What a tank's name is painted in over `scheme` in `own` colors, unless a design says: what reads against all of the paint it is on. */
export function letteringOf(scheme, own) {
  if (scheme === 'two-tone') return own.stripe;
  if (scheme === 'plain' || scheme === 'pinstripe') return own.lettering;
  const worst = (c) => Math.min(contrast(c, own.body), contrast(c, own.panel));
  return [own.lettering, own.stripe, '#1a1513', '#fbf4e6'].reduce((best, c) => (worst(c) > worst(best) * 1.05 ? c : best));
}
