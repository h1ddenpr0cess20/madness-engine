/** The colors, finishes and materials of the semi and its trailers (vehicles/semi.js). */
const freeze = Object.freeze;

/** The tractor's surfaces that can be colored, and what each is made of: [color, roughness, metalness]. */
export const SEMI_SURFACES = freeze({
  body: ['#17603c', 0.2, 0.2], trim: ['#c9ced3', 0.24, 0.85], chrome: ['#e3e7ea', 0.07, 1], bar: ['#c9ced3', 0.2, 1], tread: ['#b4babf', 0.4, 0.8], bolt: ['#8e959b', 0.4, 0.8],
  black: ['#17181a', 0.62, 0.05], 'black gloss': ['#0c0d0f', 0.18, 0.1], rubber: ['#1b1c1e', 0.85, 0], 'under hood': ['#26282b', 0.8, 0], 'mirror cap': ['#17181a', 0.4, 0.1], mirror: ['#c4d2dc', 0.03, 1],
  glass: ['#1c2b30', 0.05, 0], 'glass dark': ['#0b1012', 0.06, 0.2], lens: ['#dfe9ee', 0.04, 0], 'lamp dark': ['#1c1f23', 0.25, 0.6],
  'low beam': ['#eef4fa', 0.06, 0.2], 'high beam': ['#eef4fa', 0.06, 0.2], daylight: ['#f4f8fc', 0.3, 0], 'fog lamp': ['#eef4fa', 0.1, 0.2], 'marker lamp': ['#f08a12', 0.25, 0], 'turn lamp': ['#ee7d0c', 0.25, 0], 'tail lamp': ['#c4161c', 0.25, 0], 'reverse lamp': ['#f2f4f4', 0.25, 0],
  tire: ['#1d1d1f', 0.88, 0], alloy: ['#d5d9dc', 0.2, 0.95], 'wheel paint': ['#e6e4dd', 0.4, 0.1], cover: ['#c9cdd0', 0.3, 0.6], cast: ['#4a4c4f', 0.65, 0.5], red: ['#b3201d', 0.5, 0],
  engine: ['#8f979d', 0.5, 0.45], 'engine metal': ['#b9bfc4', 0.38, 0.75], 'engine cover': ['#1a1c1f', 0.5, 0.1], manifold: ['#6d5a4c', 0.75, 0.4], exhaust: ['#b7b4ae', 0.32, 0.9], gearbox: ['#a3a9ae', 0.45, 0.65],
  radiator: ['#2b2e31', 0.6, 0.5], 'charge cooler': ['#a7adb2', 0.45, 0.7], loom: ['#222326', 0.9, 0], bowl: ['#c9a25a', 0.15, 0], copper: ['#c4783f', 0.3, 0.9], yellow: ['#e8b51c', 0.5, 0], blue: ['#1f5fc0', 0.5, 0], 'tank white': ['#e4e2d6', 0.4, 0], coolant: ['#d65a78', 0.3, 0],
  frame: ['#1d1e20', 0.6, 0.2], grease: ['#15130f', 0.25, 0.3], green: ['#1f7a3f', 0.5, 0], 'pipe bore': ['#0a0a0b', 0.95, 0], tank: ['#ced3d7', 0.2, 0.95],
  dash: ['#4a4d52', 0.75, 0], 'dash dark': ['#1b1c1f', 0.55, 0.05], 'dash bright': ['#aeb4b9', 0.3, 0.8], 'dash mark': ['#e9ecee', 0.5, 0], accent: ['#3a3d42', 0.35, 0.3], 'trim dark': ['#3a3c40', 0.5, 0.2], lining: ['#a9a69c', 0.9, 0], 'floor mat': ['#26272a', 0.9, 0], 'wheel leather': ['#1a1a1c', 0.5, 0],
  seat: ['#55585e', 0.9, 0], 'seat side': ['#26282c', 0.6, 0], belt: ['#2a2b2e', 0.8, 0], cabinet: ['#8d8a80', 0.7, 0], mattress: ['#c9c6bb', 0.95, 0], blanket: ['#2f5d50', 0.98, 0], pillow: ['#eeeade', 0.95, 0], curtain: ['#3d4047', 0.98, 0], cup: ['#efe9dc', 0.8, 0],
  dial: ['#0d0e10', 0.5, 0], needle: ['#e4472b', 0.4, 0], 'valve red': ['#b3201d', 0.45, 0], 'cab lamp': ['#fff1d4', 0.4, 0], 'screen green': ['#7fd8a0', 0.4, 0],
  plate: ['#f1efe4', 0.5, 0], 'plate ink': ['#1b2a55', 0.5, 0], lettering: ['#f4f1e6', 0.3, 0], badge: ['#e8ebee', 0.15, 1], headliner: ['#b9b3a6', 0.95, 0],
});
export const TRAILER_SURFACES = freeze({
  'trailer skin': ['#eceef0', 0.35, 0.05], 'trailer door': ['#eceef0', 0.35, 0.05], 'trailer rail': ['#b9bec2', 0.38, 0.75], 'trailer frame': ['#1d1f22', 0.6, 0.2], 'rear frame': ['#a9aeb2', 0.32, 0.85], 'trailer roof': ['#dfe3e6', 0.5, 0.2], 'trailer lining': ['#d9d7cf', 0.75, 0],
  seam: ['#5c6064', 0.7, 0.1], unit: ['#f2f3f4', 0.32, 0.05], skirt: ['#eceef0', 0.4, 0.05], wood: ['#9a6b3f', 0.7, 0], 'wood light': ['#ad7d4c', 0.7, 0], lumber: ['#d2ab70', 0.85, 0], 'lumber edge': ['#8f6a3b', 0.9, 0], coil: ['#8d9499', 0.28, 0.9],
  'belt yellow': ['#e0b021', 0.7, 0], 'tape red': ['#c21f24', 0.35, 0], 'tape white': ['#f1f3f4', 0.35, 0], 'marker lamp': ['#f08a1c', 0.3, 0],
});

const paint = (body, panel, stripe, lettering, extra = {}) => freeze({ body, panel, stripe, lettering, ...extra });
/** Whole sets of colors, for `palette`: the paint, the second color, the stripe and the lettering, and the trailer's where it is not white. */
export const SEMI_PALETTES = freeze({
  forest: paint('#17603c', '#0d3a25', '#e9c46a', '#f4f1e6'),
  terracotta: paint('#d97757', '#3d2b26', '#f3e3cf', '#fff6e8', { 'trailer skin': '#f3e3cf', 'trailer door': '#f3e3cf' }),
  'highway blue': paint('#1c4f9c', '#0f2b5c', '#f2f4f6', '#ffffff'),
  oxblood: paint('#7c1420', '#2a0a0e', '#e2b24a', '#f7ead0'),
  'midnight oil': paint('#10131b', '#26304a', '#3fb7d8', '#e6edf2'),
  sunset: paint('#e2592b', '#7a1f3d', '#f7c544', '#fff3d6'),
  arctic: paint('#eef1f3', '#1f6fb5', '#0f2b5c', '#0f2b5c'),
  canary: paint('#f0b91d', '#1b1c1f', '#ffffff', '#1b1c1f'),
  plum: paint('#4a2350', '#1f0f26', '#e98fb0', '#f8e8f0'),
  seafoam: paint('#8fcfbf', '#f7f3e6', '#ef7b63', '#23484a'),
  graphite: paint('#4b5157', '#1b1d20', '#e4472b', '#f2f2ee'),
  bone: paint('#e8dfc8', '#8a2f22', '#c98a3a', '#5c1f16', { 'trailer skin': '#e8dfc8', 'trailer door': '#e8dfc8' }),
});
/** What the paint is like: [roughness, metalness, clear coat]. */
export const SEMI_FINISHES = freeze({ gloss: [0.32, 0, 1], metallic: [0.34, 0.55, 1], pearl: [0.24, 0.3, 1], satin: [0.5, 0.2, 0.25], matte: [0.85, 0, 0] });
/** What the bright trim, grille, bumper and tanks are plated with. */
export const SEMI_BRIGHTWORK = freeze({ chrome: ['#e3e7ea', 0.07, 1], satin: ['#b2b6b9', 0.36, 0.95], black: ['#17181b', 0.28, 0.4], gold: ['#e0b04a', 0.14, 1], copper: ['#c4784a', 0.18, 1] });
/** What the engine's castings are painted. */
export const ENGINE_COLORS = freeze({
  cast: {}, blackout: { engine: ['#1d1f22', 0.5, 0.3], 'engine metal': ['#35383c', 0.4, 0.6], gearbox: ['#26282b', 0.5, 0.4] }, blue: { engine: ['#2a5c9c', 0.4, 0.2] }, red: { engine: ['#a52a22', 0.4, 0.2] }, gold: { engine: ['#c79a32', 0.4, 0.3] },
  show: { engine: ['#d97757', 0.25, 0.2], 'engine metal': ['#e3e7ea', 0.08, 1], 'engine cover': ['#e3e7ea', 0.08, 1], gearbox: ['#e3e7ea', 0.12, 1] },
});
const cloth = (dash, lining, seat, side, accent, cabinet, blanket, curtain) => freeze({ dash, lining, headliner: lining, seat, 'seat side': side, accent, cabinet, blanket, curtain });
/** The cab's upholstery, for `interior`. */
export const SEMI_INTERIORS = freeze({
  slate: cloth('#4a4d52', '#a9a69c', '#55585e', '#26282c', '#3a3d42', '#8d8a80', '#2f5d50', '#3d4047'),
  saddle: cloth('#5b4636', '#c9b797', '#9a6238', '#5c3a22', '#6b3f22', '#a98a63', '#7d2f22', '#5b4636'),
  burgundy: cloth('#3d2a2e', '#b9a9a2', '#7a2331', '#3a1218', '#5a2a22', '#8a6f62', '#5f1a27', '#4a161f'),
  sand: cloth('#a3957d', '#ddd3bd', '#c7b48f', '#8a7653', '#b08a55', '#cbbb9b', '#5a7a86', '#a3957d'),
  midnight: cloth('#1f2126', '#5a5e68', '#23262d', '#14161a', '#2b3350', '#3a3e48', '#2b3350', '#1f2126'),
  terracotta: cloth('#4b3a34', '#e2d3bf', '#c4623f', '#4b3a34', '#8c4a32', '#b89a80', '#d97757', '#7d4632'),
});

/** What is at `value` in `table` (a list, or named entries), or a RangeError that says what there is. */
export function oneOf(value, table, what) {
  const names = Array.isArray(table) ? table : Object.keys(table);
  if (!names.includes(value)) throw new RangeError(`semi: no ${what} '${value}' (${names.join(', ')})`);
  return value;
}
export function hexOf(value, what) {
  if (typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value)) throw new TypeError(`semi: ${what} must be a six-digit hex color`);
  return value.toLowerCase();
}

/** The surface a material is of: the lamps that work a side at a time have a material for each. */
export const surfaceOf = (key) => key.replace(/ (left|right)$/, '');
const TABLE = { ...TRAILER_SURFACES, ...SEMI_SURFACES };
/** The surfaces whose paint is drawn (semi/paint.js), and those that are lamps: what they glow, and how brightly unlit. */
export const PAINTED = freeze({ body: 'truck', 'trailer skin': 'trailer' });
export const LAMPS = freeze({
  'low beam': '#fff4dc', 'high beam': '#fff4dc', daylight: '#f4f8ff', 'fog lamp': '#fff0cc', 'marker lamp': '#ff8a14', 'turn lamp': '#ff7a08', 'tail lamp': '#ff1410', 'reverse lamp': '#ffffff', 'cab lamp': '#ffe6b8', 'screen green': '#7fd8a0', 'dash mark': '#e9f2ff',
});

export function material(GFX, key) {
  const surface = surfaceOf(key), [color, roughness, metalness] = TABLE[surface];
  const m = new GFX.MeshPhysicalMaterial({ name: `semi ${key}`, color: new GFX.Color(color), roughness, metalness, clearcoat: 0, clearcoatRoughness: 0.05 });
  if (surface === 'glass') Object.assign(m, { transparent: true, opacity: 0.32, depthWrite: false, side: GFX.DoubleSide });
  if (surface === 'lens') Object.assign(m, { transparent: true, opacity: 0.2, depthWrite: false });
  if (surface === 'bowl' || surface === 'coolant') Object.assign(m, { transparent: true, opacity: 0.75 });
  if (LAMPS[surface]) { m.emissive.set(LAMPS[surface]); m.emissiveIntensity = 0; }
  return m;
}

const bytes = (s) => { const b = atob(s), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
/** How far the paint's drawing reaches, in meters: along (from the back) and up. The trailer's is laid the same way over its own length. */
export const CANVAS = freeze({ truck: freeze({ from: -1.9, long: 9.1, high: 4.1 }), trailer: freeze({ from: -15.3, long: 16.4, high: 4.2 }) });

/**
 * Modeled parts (scripts/semi/shop.py's `pack`) as one geometry. Its UVs lay a drawing `area` (CANVAS) over it from the side. `side`, 1 or -1,
 * takes only what is on that side (1 is the left).
 */
export function unpack(GFX, parts, { area = null, side = 0 } = {}) {
  const lots = parts.map((part) => ({ part, q: new Uint16Array(bytes(part.position).buffer), n: new Int8Array(bytes(part.normal).buffer), t: new Uint16Array(bytes(part.index).buffer) }));
  const count = lots.reduce((a, { q }) => a + q.length / 3, 0), position = new Float32Array(count * 3), normal = new Float32Array(count * 3), uv = new Float32Array(count * 2), index = [];
  let o = 0;
  for (const { part: { lo, hi }, q, n, t } of lots) {
    for (let i = 0; i < q.length; i++) { const a = i % 3; position[o * 3 + i] = lo[a] + (q[i] / 65535) * (hi[a] - lo[a]); normal[o * 3 + i] = n[i] / 127; }
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, c] = [t[i] + o, t[i + 1] + o, t[i + 2] + o];
      if (side && Math.sign(position[a * 3] + position[b * 3] + position[c * 3]) !== side) continue;
      index.push(a, b, c);
    }
    o += q.length / 3;
  }
  if (area) for (let v = 0; v < count; v++) { uv[v * 2] = (position[v * 3 + 2] - area.from) / area.long; uv[v * 2 + 1] = position[v * 3 + 1] / area.high; }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(position, 3));
  g.setAttribute('normal', new GFX.BufferAttribute(normal, 3));
  g.setAttribute('uv', new GFX.BufferAttribute(uv, 2));
  g.setIndex(new GFX.BufferAttribute(count > 65535 ? Uint32Array.from(index) : Uint16Array.from(index), 1));
  g.computeBoundingSphere();
  return g;
}
