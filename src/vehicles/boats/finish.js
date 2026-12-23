/** The colors, finishes and lettering of the boats (vehicles/boats.js). */
import { TYPEFACES } from '../../models/typefaces.js';

/** The surfaces that can be colored, and what each is made of: [color, roughness, metalness]. */
export const BOAT_SURFACES = Object.freeze({
  hull: ['#14284f', 0.16, 0.25], bottom: ['#e9e6dc', 0.35, 0], accent: ['#d3342b', 0.16, 0.25], accent2: ['#f2efe6', 0.2, 0.1], cap: ['#1b2f57', 0.2, 0.2],
  carpet: ['#3a4048', 1, 0], deck: ['#e6e2d6', 0.7, 0], liner: ['#59606a', 0.6, 0.1], floor: ['#7c848c', 0.55, 0.4], seat: ['#e9e3d2', 0.6, 0], 'seat trim': ['#c8342c', 0.6, 0], 'seat base': ['#23272e', 0.6, 0],
  dash: ['#22262c', 0.6, 0.1], trim: ['#b9c0c6', 0.35, 0.7], canvas: ['#1f3558', 0.9, 0], wood: ['#b9793f', 0.5, 0], 'wood dark': ['#7c4a24', 0.5, 0], rubrail: ['#1c1e22', 0.7, 0], lettering: ['#f2efe6', 0.3, 0],
  metal: ['#a9b0b6', 0.35, 0.8], chrome: ['#dfe4e8', 0.12, 1], black: ['#1b1d21', 0.6, 0.1], seam: ['#14161a', 0.9, 0], 'screen dark': ['#10151b', 0.3, 0], glass: ['#8fb6c4', 0.08, 0],
  'red lamp': ['#e0261f', 0.3, 0], 'green lamp': ['#1fae52', 0.3, 0], 'white lamp': ['#fff6da', 0.3, 0],
});
/** A motor's. */
export const MOTOR_SURFACES = Object.freeze({
  cowl: ['#1c1f25', 0.16, 0.3], leg: ['#23262c', 0.3, 0.35], accent: ['#d3342b', 0.2, 0.2], accent2: ['#e9e6dc', 0.25, 0.1], prop: ['#cfd5da', 0.18, 1], shaft: ['#c9ced3', 0.25, 0.8], blade: ['#d9b93a', 0.5, 0], pole: ['#d9b93a', 0.45, 0],
  metal: BOAT_SURFACES.metal, chrome: BOAT_SURFACES.chrome, black: BOAT_SURFACES.black, lettering: ['#f2efe6', 0.3, 0],
});

const paint = (hull, accent, accent2, cap, seat, seatTrim, carpet, extra = {}) => Object.freeze({ hull, accent, accent2, cap, seat, 'seat trim': seatTrim, carpet, canvas: extra.canvas ?? hull, lettering: extra.lettering ?? accent2, ...extra });
/** Whole sets of colors, for `palette`. */
export const BOAT_PALETTES = Object.freeze({
  whistle: paint('#1d2f66', '#d23a30', '#f3efe2', '#22387a', '#f0e9d8', '#d23a30', '#39414f', { lettering: '#f4c93a' }),
  largemouth: paint('#2f5a34', '#c7d36a', '#f1edd9', '#24462a', '#e8e0c6', '#2f5a34', '#3c4538'),
  sunrise: paint('#e2592b', '#f7c544', '#fff3d6', '#c2431f', '#fff3d6', '#e2592b', '#54433d'),
  midnight: paint('#16181f', '#3fb7d8', '#c9ced6', '#1d2029', '#2a2e38', '#3fb7d8', '#2b2f37'),
  cherry: paint('#a5172a', '#f3efe6', '#1c1e24', '#8a1022', '#f3efe6', '#1c1e24', '#35373d'),
  terracotta: paint('#d97757', '#f3e3cf', '#3d2b26', '#c4623f', '#f3e3cf', '#3d2b26', '#5b473f'),
  seafoam: paint('#8fcfbf', '#f7f3e6', '#ef7b63', '#f7f3e6', '#f7f3e6', '#8fcfbf', '#6f8f8a', { lettering: '#ef7b63' }),
  duckblind: paint('#7a7352', '#4e4b34', '#b7ab7e', '#6b6547', '#4e4b34', '#7a7352', '#46432f'),
  bare: paint('#b4bcc2', '#2f6db2', '#e9ecee', '#c6ccd1', '#46525e', '#2f6db2', '#5a6269', { lettering: '#1c2a3a' }),
  cedar: paint('#7d2f22', '#e8c98c', '#f2e4c4', '#8d3b2a', '#d8b577', '#7d2f22', '#6b513a'),
});
/** Which of its painted shapes a hull wears. */
export const BOAT_SCHEMES = Object.freeze(['sweep', 'blade', 'band', 'plain']);
/** What the hull's color is like: gloss gelcoat, metal flake in it, matte, bare or painted metal, or camouflage. */
export const BOAT_FINISHES = Object.freeze(['gloss', 'flake', 'matte', 'metal', 'camo']);

export function hexOf(value, what) {
  if (typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value)) throw new TypeError(`boat: ${what} must be a six-digit hex color`);
  return value.toLowerCase();
}

const bytes = (s) => { const b = atob(s), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };

/** A modeled part (scripts/boats/kit.py's `pack`) as a geometry. Its UVs are meters along and up the boat. */
export function unpack(GFX, part) {
  const q = new Uint16Array(bytes(part.position).buffer), n8 = new Int8Array(bytes(part.normal).buffer), { lo, hi } = part, count = q.length / 3;
  const position = new Float32Array(q.length), normal = new Float32Array(q.length), uv = new Float32Array(count * 2);
  for (let i = 0; i < q.length; i++) { const a = i % 3; position[i] = lo[a] + (q[i] / 65535) * (hi[a] - lo[a]); normal[i] = n8[i] / 127; }
  for (let v = 0; v < count; v++) {
    const flat = Math.abs(normal[v * 3 + 1]) > 0.7;
    uv[v * 2] = position[v * 3 + 2]; uv[v * 2 + 1] = position[v * 3 + (flat ? 0 : 1)];
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(position, 3));
  g.setAttribute('normal', new GFX.BufferAttribute(normal, 3));
  g.setAttribute('uv', new GFX.BufferAttribute(uv, 2));
  g.setIndex(new GFX.BufferAttribute(new Uint16Array(bytes(part.index).buffer), 1));
  g.computeBoundingSphere();
  return g;
}

/** Triangles P (x, y...) and T, every edge longer than `most` cut in two until none is (both its triangles alike, so that nothing gapes). */
function finer(P, T, most) {
  for (;;) {
    const mid = new Map(), out = [];
    const cut = (a, b) => {
      if (Math.hypot(P[a * 2] - P[b * 2], P[a * 2 + 1] - P[b * 2 + 1]) <= most) return -1;
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      if (!mid.has(k)) { mid.set(k, P.length / 2); P.push((P[a * 2] + P[b * 2]) / 2, (P[a * 2 + 1] + P[b * 2 + 1]) / 2); }
      return mid.get(k);
    };
    for (let i = 0; i < T.length; i += 3) {
      let [a, b, c] = [T[i], T[i + 1], T[i + 2]], [x, y, z] = [cut(a, b), cut(b, c), cut(c, a)];
      const n = (x >= 0) + (y >= 0) + (z >= 0);
      if (!n) out.push(a, b, c);
      else if (n === 3) out.push(a, x, z, x, b, y, z, y, c, x, y, z);
      else {
        // (Turned until the first edge is cut and, of two, the third is whole.)
        while (x < 0 || (n === 2 && z >= 0)) [a, b, c, x, y, z] = [b, c, a, y, z, x];
        if (n === 1) out.push(a, x, c, x, b, c); else out.push(x, b, y, a, x, y, a, y, c);
      }
    }
    T = out;
    if (!mid.size) return T;
  }
}
/** The faces a name can be painted in. */
export const LETTER_FACES = Object.freeze(Object.keys(TYPEFACES));

/**
 * `text` painted on a surface given as `patch`es, rows of points foot to head as it is read, in a `face` (LETTER_FACES);
 * null for nothing to say. `slant` leans it.
 */
export function lettersOn(GFX, patches, text, { face = 'racing', slant = 0 } = {}) {
  const font = TYPEFACES[face], said = [...String(text ?? '')].filter((c) => font[c]);
  if (!said.join('').trim()) return null;
  const position = [], index = [];
  // Set in a line, a capital one high.
  const P = [], tris = [];
  let pen = 0, low = 0, high = 1;
  for (const c of said) {
    const [wide, points, T] = font[c], p = points.map((v) => v / 1000), t = finer(p, T, 0.16), o = P.length / 2;
    for (let i = 0; i < p.length; i += 2) { P.push(p[i] + pen + slant * p[i + 1], p[i + 1]); low = Math.min(low, p[i + 1]); high = Math.max(high, p[i + 1]); }
    for (const v of t) tris.push(o + v);
    pen += wide / 1000;
  }
  for (const patch of patches) {
    const rows = patch.length - 1, cols = patch[0].length - 1;
    const at = (u, v) => {
      const x = Math.min(cols - 1e-6, Math.max(0, u * cols)), y = Math.min(rows - 1e-6, Math.max(0, v * rows)), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
      return [0, 1, 2].map((k) => (patch[j][i][k] * (1 - a) + patch[j][i + 1][k] * a) * (1 - b) + (patch[j + 1][i][k] * (1 - a) + patch[j + 1][i + 1][k] * a) * b);
    };
    const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let long = 0;
    for (let i = 0; i < 12; i++) long += far(at(i / 12, 0.5), at((i + 1) / 12, 0.5));
    const tall = far(at(0.5, 0), at(0.5, 0.5)) + far(at(0.5, 0.5), at(0.5, 1)), span = pen + slant;
    // As tall as the patch, tails and all, or as much as goes along it.
    const size = Math.min(tall / (high - low), long / span), x0 = (long - span * size) / 2, y0 = (tall - (high - low) * size) / 2 - low * size, o = position.length / 3;
    for (let i = 0; i < P.length; i += 2) position.push(...at((x0 + P[i] * size) / long, (y0 + P[i + 1] * size) / tall));
    for (const v of tris) index.push(o + v);
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.setIndex(new GFX.BufferAttribute(Uint32Array.from(index), 1));
  g.computeVertexNormals();
  return g;
}
/** A patch on the port side as it is on the starboard: mirrored, and read the other way. */
export const otherSide = (patch) => patch.map((row) => row.map(([x, y, z]) => [-x, y, z]).reverse());

const HASH = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, n) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), h = (a, b) => HASH(((a % n) + n) % n, ((b % n) + n) % n);
  return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t;
}
/** The tile a hull's finish is made of, light and dark about white (its color is the material's), or null for a plain one. */
export function finishMap(GFX, finish) {
  if (finish !== 'flake' && finish !== 'camo') return null;
  const n = 256, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let c;
    if (finish === 'flake') { const r = HASH(x, y); const v = r > 0.94 ? 255 : 165 + 60 * HASH(x + 9, y + 4); c = [v, v, v]; }
    else {
      const a = 0.6 * noise(x / 32, y / 32, 8) + 0.4 * noise(x / 13.47, y / 13.47, 19), b = 0.6 * noise(x / 32 + 3.3, y / 32 + 5.1, 8) + 0.4 * noise(x / 13.47 + 7, y / 13.47, 19);
      c = a > 0.58 ? [120, 116, 100] : b > 0.56 ? [186, 176, 150] : b < 0.36 ? [84, 84, 74] : [255, 250, 232];
    }
    data.set([...c, 255], (y * n + x) * 4);
  }
  const map = new GFX.DataTexture(data, n, n);
  map.colorSpace = GFX.SRGBColorSpace;
  map.wrapS = map.wrapT = GFX.RepeatWrapping;
  if (finish === 'flake') map.repeat.set(2.4, 2.4); else map.repeat.set(0.55, 0.55);
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}
