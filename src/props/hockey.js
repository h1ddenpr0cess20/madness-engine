import { lettering } from '../models/block-lettering.js';
import { HANDS, handlingOf, reachOf } from '../weapons/categories.js';

/**
 * An ice hockey stick and puck at real size, in meters.
 *
 *     const stick = createHockeyStick(GFX, { shoots: 'left', palette: 'ember' });
 *     const puck = createPuck(GFX);
 *     player.hold(stick);                       // a hockey player's (people/hockey.js), in both hands
 *     player.control(puck);                     // on its blade
 *
 * The stick stands as the weapons do: its butt at the origin, the shaft up +y, the blade at the far end toward +x. Its
 * forehand face looks along +z for a right-hander, −z for a left. `ice` is the frame the blade lies flat on the ice in.
 * The puck lies flat, its middle at the origin.
 */

const RAD = Math.PI / 180;
/** The stick: `length` butt to heel, the shaft's section, the blade's length, height and thickness, and the angle between it and the ice. */
export const HOCKEY_STICK_DIMENSIONS = Object.freeze({
  length: 1.5, shaftWidth: 0.0295, shaftDepth: 0.0195, bladeLength: 0.315, bladeHeight: 0.074, bladeThickness: 0.0095, lie: 45, mass: 0.42, unit: 'm',
});
/** A goalie's: the shaft widens into a paddle `paddleLength` up from the heel, and he takes it just above that. */
export const GOALIE_STICK_DIMENSIONS = Object.freeze({
  length: 1.36, shaftWidth: 0.031, shaftDepth: 0.021, bladeLength: 0.37, bladeHeight: 0.092, bladeThickness: 0.0125, lie: 62, paddleLength: 0.61, paddleWidth: 0.09, mass: 0.68, unit: 'm',
});
/** What the length may be, in meters. */
export const HOCKEY_STICK_LENGTHS = Object.freeze({ min: 1.1, max: 1.65 });
/** A regulation puck: 3 in across, 1 in thick, 6 oz. */
export const PUCK_DIMENSIONS = Object.freeze({ radius: 0.0381, thickness: 0.0254, mass: 0.17, unit: 'm' });

/** Which way the blade curves. */
export const HOCKEY_STICK_SHOOTS = Object.freeze(['right', 'left']);
/** How the blade and the butt are taped. */
export const HOCKEY_STICK_TAPES = Object.freeze(['full', 'toe', 'none']);
/** How deep the blade's curve is, in meters. */
export const HOCKEY_STICK_CURVES = Object.freeze({ slight: 0.009, mid: 0.015, deep: 0.022 });
/** Finished looks: the shaft, its fade and stripes, its lettering, the blade, and the tape on the blade and the butt. */
export const HOCKEY_STICK_PALETTES = Object.freeze({
  carbon: Object.freeze({ shaft: '#17191d', accent: '#c8202f', letters: '#f2f3f5', blade: '#1c1e22', tape: '#101113', grip: '#f1f0ea' }),
  ember: Object.freeze({ shaft: '#1a1412', accent: '#ff7a1c', letters: '#ffd9a8', blade: '#221a17', tape: '#f1f0ea', grip: '#1a1b1e' }),
  glacier: Object.freeze({ shaft: '#eef2f6', accent: '#2f8fd8', letters: '#14284f', blade: '#e6ebf0', tape: '#f4f4f0', grip: '#14284f' }),
  pine: Object.freeze({ shaft: '#0e3b2b', accent: '#f2c33b', letters: '#f4f5f6', blade: '#15181a', tape: '#101113', grip: '#f1f0ea' }),
  pond: Object.freeze({ shaft: '#c99a5b', accent: '#a83226', letters: '#5a2017', blade: '#d3a969', tape: '#1a1b1e', grip: '#1a1b1e' }),
});
export const PUCK_PALETTES = Object.freeze({
  game: Object.freeze({ rubber: '#101113', print: '#e9eaec' }),
  practice: Object.freeze({ rubber: '#2559b8', print: '#ffffff' }),
  street: Object.freeze({ rubber: '#ef5a1c', print: '#1a1b1e' }),
});

const HEX = /^#[\da-f]{6}$/i;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = (value, what) => { if (typeof value !== 'string' || !HEX.test(value)) throw new TypeError(`hockey: ${what} must be a six-digit hex color`); return value; };
const oneOf = (value, list, what) => { if (!list.includes(value)) throw new RangeError(`hockey: no ${what} ${value}; choose ${list.join(', ')}`); return value; };

/** A closed skin over `rings` of points, each going round the same way, its ends capped. `uv(ring, k)` is where each lies on its picture. */
function loft(GFX, rings, uv = null) {
  const n = rings[0].length, pos = [], uvs = [], idx = [];
  // (A seam where the ring closes, for the picture on it.)
  rings.forEach((ring, r) => { for (let k = 0; k <= n; k++) { pos.push(...ring[k % n]); uvs.push(...(uv?.(r, k) ?? [k / n, r / (rings.length - 1)])); } });
  for (let r = 0; r < rings.length - 1; r++) {
    for (let k = 0; k < n; k++) { const a = r * (n + 1) + k, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  for (const [ring, turn] of [[rings[0], 0], [rings.at(-1), 1]]) {
    const mid = [0, 1, 2].map((a) => ring.reduce((s, p) => s + p[a], 0) / n), at = pos.length / 3;
    pos.push(...mid); uvs.push(0.5, turn);
    for (const p of ring) { pos.push(...p); uvs.push(0.5, turn); }
    for (let k = 0; k < n; k++) { const a = at + 1 + k, b = at + 1 + (k + 1) % n; idx.push(at, ...(turn ? [a, b] : [b, a])); }
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(uvs), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The seam's two sides share a normal.
  const N = g.getAttribute('normal');
  for (let r = 0; r < rings.length; r++) {
    const a = r * (n + 1), b = a + n, v = [N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)], l = Math.hypot(...v) || 1;
    for (const i of [a, b]) N.setXYZ(i, v[0] / l, v[1] / l, v[2] / l);
  }
  return g;
}

/** A rounded box's outline, `w` × `h`, its corners `r`, going round: [across, up]. */
function outline(w, h, r, corner = 4) {
  const out = [];
  r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5);
  for (const [sx, sy, from] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) {
    for (let k = 0; k <= corner; k++) { const a = (from + 90 * k / corner) * RAD; out.push([sx * (w / 2 - r) + r * Math.cos(a), sy * (h / 2 - r) + r * Math.sin(a)]); }
  }
  return out;
}

function canvas(GFX, c) {
  const map = new GFX.CanvasTexture(c);
  map.colorSpace = GFX.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** The shaft's paint, round it across and along it up (its top toward the blade): a fade to the accent low down, bars, the name on both broad faces. */
function shaftArt(GFX, { shaft, accent, letters }, name, goalie = false) {
  const w = 256, h = 2048, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = shaft;
  g.fillRect(0, 0, w, h);
  // (The canvas's top is the blade's end.)
  const fade = g.createLinearGradient(0, 0, 0, h * 0.42);
  fade.addColorStop(0, accent);
  fade.addColorStop(0.35, accent);
  fade.addColorStop(1, `${accent}00`);
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h * 0.42);
  g.fillStyle = shaft;
  for (let k = 0; k < (goalie ? 3 : 7); k++) {
    const y = h * (0.1 + 0.032 * k), t = h * (0.003 + 0.0021 * k);
    g.beginPath();
    for (const x of [0, w / 2]) { g.moveTo(x, y + 40); g.lineTo(x + w / 2, y - 40); g.lineTo(x + w / 2, y - 40 + t); g.lineTo(x, y + 40 + t); g.closePath(); }
    g.fill();
  }
  if (name) {
    const text = lettering(860, 74, name.toUpperCase(), { fill: letters, weight: 0.17 });
    for (const [x, turn] of [[w * 0.25, 1], [w * 0.75, -1]]) {
      g.save();
      g.translate(x, h * (goalie ? 0.27 : 0.53));
      g.rotate(turn * Math.PI / 2);
      g.drawImage(text, -430, -37);
      g.restore();
    }
  }
  return canvas(GFX, c);
}

/** Cloth tape's weave, and the edge of each turn of it. */
function tapeBump(GFX) {
  const n = 64, pixels = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = 150 + 40 * Math.sin(x * Math.PI / 2) * Math.sin(y * Math.PI / 2) - 110 * smooth(6, 0, y) + 40 * smooth(16, 5, y);
      pixels.set([v, v, v, 255], 4 * (y * n + x));
    }
  }
  const map = new GFX.DataTexture(pixels, n, n);
  map.wrapS = map.wrapT = GFX.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

/** A goalie's stick, as createHockeyStick: `shoots` 'left' (its default) suits one who catches with his left, and has the stick in his right. */
export const createGoalieStick = (GFX, options = {}) => createStick(GFX, { shoots: 'left', length: GOALIE_STICK_DIMENSIONS.length, tape: 'full', ...options }, GOALIE_STICK_DIMENSIONS);

/**
 * @param {object} GFX The engine's graphics API.
 * @param {object} [options]
 * @param {'right'|'left'} [options.shoots] Which hand is low on it, and so which way the blade curves (default 'right').
 * @param {number} [options.length] Butt to heel, in meters (default 1.5; HOCKEY_STICK_LENGTHS).
 * @param {string} [options.curve] `HOCKEY_STICK_CURVES`: slight, mid (the default) or deep.
 * @param {string} [options.tape] `HOCKEY_STICK_TAPES`: the whole blade taped (full), its toe half, or none.
 * @param {string} [options.palette] One of `HOCKEY_STICK_PALETTES` (default 'carbon'); `colors` override it.
 * @param {object} [options.colors] `{ shaft, accent, letters, blade, tape, grip }`, six-digit hex colors.
 * @param {string|false} [options.label] The name down the shaft (default 'Madness'); false for none.
 */
export const createHockeyStick = (GFX, options = {}) => createStick(GFX, options, HOCKEY_STICK_DIMENSIONS);

function createStick(GFX, options, D) {
  if (!GFX?.Group || !GFX?.MeshPhysicalMaterial) throw new TypeError('createHockeyStick requires the Madness Engine GFX module');
  const goalie = Boolean(D.paddleLength), kind = goalie ? 'goalie stick' : 'hockey stick', palettes = Object.keys(HOCKEY_STICK_PALETTES);
  const given = (next, base) => { const out = { ...base }; for (const [k, v] of Object.entries(next)) { if (!Object.hasOwn(base, k)) throw new RangeError(`hockey: no stick color ${k}`); out[k] = hex(v, k); } return out; };
  let colors = given(options.colors ?? {}, HOCKEY_STICK_PALETTES[oneOf(options.palette ?? 'carbon', palettes, 'stick palette')]);
  const fits = (v) => { if (!(v >= HOCKEY_STICK_LENGTHS.min && v <= HOCKEY_STICK_LENGTHS.max)) throw new RangeError(`hockey: a stick is ${HOCKEY_STICK_LENGTHS.min} to ${HOCKEY_STICK_LENGTHS.max} m long`); return v; };
  const said = (v) => { if (v !== false && typeof v !== 'string') throw new TypeError('hockey: label must be text, or false for none'); return v; };
  let shoots = oneOf(options.shoots ?? 'right', HOCKEY_STICK_SHOOTS, 'side to shoot'), length = fits(options.length ?? D.length);
  let curve = oneOf(options.curve ?? 'mid', Object.keys(HOCKEY_STICK_CURVES), 'curve'), tape = oneOf(options.tape ?? 'full', HOCKEY_STICK_TAPES, 'tape');
  let label = said(options.label ?? 'Madness');

  const group = new GFX.Group();
  group.name = kind;
  const material = (name, look) => new GFX.MeshPhysicalMaterial({ name, metalness: 0, ...look });
  const weave = tapeBump(GFX);
  const shaftMaterial = material('stick shaft', { roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.18 }), bladeMaterial = material('stick blade', { roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const tapeMaterial = material('blade tape', { roughness: 0.92, bumpMap: weave, bumpScale: 0.5 }), gripMaterial = material('butt tape', { roughness: 0.92, bumpMap: weave, bumpScale: 0.5 });
  let meshes = {};

  const lie = D.lie * RAD, toe = [Math.sin(lie), Math.cos(lie)], up = [Math.cos(lie), -Math.sin(lie)];
  const forehand = () => (shoots === 'right' ? 1 : -1);
  /** The blade `s` along from the heel (m), `v` up from its sole, `t` out through it: a point of the stick. */
  const blade = (s, v, t) => {
    const u = clamp(s / D.bladeLength, 0, 1.05), bend = forehand() * HOCKEY_STICK_CURVES[curve] * 1.25 * u ** 1.9;
    // Its face opens toward the toe.
    const z = bend + t - forehand() * v * 0.14 * u;
    // (Its heel leans back up the shaft.)
    const a = s - (goalie ? 0 : v * smooth(0.09, 0.0, s));
    return [toe[0] * a + up[0] * v, length + toe[1] * a + up[1] * v, z];
  };
  /** Where a goalie's blade starts, behind the paddle. */
  const HEEL = -0.05;
  /** The blade's section at `s`: from how high to how high, and how thick. */
  const section = (s) => {
    const L = D.bladeLength, end = Math.sqrt(Math.max(0, 1 - clamp((s - L + 0.046) / 0.046, 0, 1) ** 2)), start = Math.sqrt(Math.max(0, 1 - clamp(((goalie ? HEEL + 0.034 : 0.012) - s) / (goalie ? 0.034 : 0.03), 0, 1) ** 2));
    const tall = D.bladeHeight * mix(goalie ? 0.95 : 0.74, 1, smooth(0.03, 0.17, s)), sole = 0.0025 * ((s / L - 0.42) / 0.58) ** 2;
    const lo = mix(0.036, sole, end) + (1 - start) * 0.022, hi = mix(0.045, tall, end);
    return { lo, hi, thick: D.bladeThickness * mix(1.15, 0.62, smooth(0, L, s)) };
  };
  function bladeRings(from, to, grow, rows) {
    const rings = [];
    for (let i = 0; i <= rows; i++) {
      const s = mix(from, to, i / rows), { lo, hi, thick } = section(s), h = hi - lo + 2 * grow, w = thick + 2 * grow;
      rings.push(outline(w, h, w * 0.45, 3).map(([t, v]) => blade(s, (lo + hi) / 2 + v, t)));
    }
    return rings;
  }
  function shaftRings(from, to, grow, rows) {
    const rings = [];
    for (let i = 0; i <= rows; i++) {
      const y = mix(from, to, i / rows), k = smooth(length - (goalie ? 0.08 : 0.16), length - 0.02, y), extra = typeof grow === 'function' ? grow(y) : grow;
      // It narrows into the blade's heel, and goes over to its line.
      const paddle = goalie ? smooth(length - D.paddleLength - 0.02, length - D.paddleLength + 0.03, y) : 0;
      const w = mix(mix(D.shaftWidth, D.paddleWidth ?? 0, paddle), goalie ? D.paddleWidth * 0.9 : 0.027, k) + 2 * extra, d = mix(D.shaftDepth, 0.0115, k) + 2 * extra;
      rings.push(outline(d, w, 0.0052 + extra, 4).map(([t, v]) => [v, y, t]));
    }
    return rings;
  }

  function put(name, geometry, look) {
    const mesh = new GFX.Mesh(geometry, look);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    meshes[name] = mesh;
  }
  const GRIP = 0.2;
  function build() {
    for (const mesh of Object.values(meshes)) { group.remove(mesh); mesh.geometry.dispose(); }
    meshes = {};
    // (Its paint goes round from the middle of a narrow side, so each broad face is one half of the picture.)
    const rings = shaftRings(0.004, length - (goalie ? 0.05 : 0.03), 0, 60), n = rings[0].length, round = [];
    rings[0].reduce((s, p, k) => { round[k] = s; const q = rings[0][(k + 1) % n]; return (round[k + 1] = s + Math.hypot(p[0] - q[0], p[2] - q[2])); }, 0);
    const start = round[Math.round(n * 0.125)];
    put('shaft', loft(GFX, rings, (r, k) => [(round[k] - start) / round[n], r / 60]), shaftMaterial);
    put('blade', loft(GFX, bladeRings(goalie ? HEEL + 0.0004 : -0.0175, D.bladeLength - 0.0008, 0, 64)), bladeMaterial);
    if (tape !== 'none') {
      const from = tape === 'full' ? 0.03 : 0.17, turns = (D.bladeLength - from) / 0.021;
      put('blade tape', loft(GFX, bladeRings(from, D.bladeLength - 0.0006, 0.0011, 48), (r, k) => [k / 16 * 6, r / 48 * turns]), tapeMaterial);
    }
    // The butt: a knob of tape on the end, and a wrap below it.
    const wrap = (y) => 0.0011 + 0.0052 * smooth(0.024, 0.015, y) * smooth(-0.004, 0.004, y);
    put('butt tape', loft(GFX, shaftRings(0, GRIP, wrap, 60), (r, k) => [k / 20 * 5, r / 60 * GRIP / 0.02]), gripMaterial);
  }
  function paint() {
    shaftMaterial.map?.dispose();
    shaftMaterial.map = typeof document === 'undefined' ? null : shaftArt(GFX, colors, label, goalie);
    shaftMaterial.color.set(shaftMaterial.map ? '#ffffff' : colors.shaft);
    shaftMaterial.needsUpdate = true;
    bladeMaterial.color.set(colors.blade);
    tapeMaterial.color.set(colors.tape);
    gripMaterial.color.set(colors.grip);
  }
  build();
  paint();

  const redo = (change) => { change(); build(); return api; };
  const api = {
    group, kind,
    get shoots() { return shoots; },
    get length() { return length; },
    get curve() { return curve; },
    get tape() { return tape; },
    get label() { return label; },
    get colors() { return { ...colors }; },
    get meshes() { return Object.values(meshes); },
    /** Where the shaft may be taken, up it from the butt. */
    get gripBounds() { return { bottom: 0.03, top: goalie ? length - D.paddleLength - 0.02 : 0.62 }; },
    secondGrip: 0.42,
    /** How far up it from the butt a goalie takes it: over the paddle. A skater's has none, so he would by its middle. */
    get hold() { return length - (goalie ? D.paddleLength + 0.045 : 0.66); },
    get handling() { return handlingOf({ hands: HANDS.TWO, reach: reachOf({ overallLength: length, gripLength: 0.6 }) }); },
    get dimensions() { return Object.freeze({ ...D, length }); },
    /**
     * The blade on the ice, in the stick's own frame: the `heel` on the ice, the way the `toe` points, which way is `up`
     * off the ice, the way the `forehand` face looks, and where a puck lies against the middle of that face (`puck`).
     */
    get ice() {
      const f = forehand(), at = blade(0.17, PUCK_DIMENSIONS.thickness / 2, f * (section(0.17).thick / 2 + PUCK_DIMENSIONS.radius));
      return { heel: [0, length, 0], toe: [...toe, 0], up: [...up, 0], forehand: [0, 0, f], puck: at };
    },
    get info() {
      return {
        'Length': `${length.toFixed(2)} m (${(length / 0.0254).toFixed(0)} in)`, 'Blade': `${(D.bladeLength * 1000).toFixed(0)} × ${(D.bladeHeight * 1000).toFixed(0)} mm, ${curve} curve`,
        'Shoots': shoots, 'Tape': tape, 'Scale': '1 world unit = 1 meter',
      };
    },
    setShoots: (side) => redo(() => { shoots = oneOf(side, HOCKEY_STICK_SHOOTS, 'side to shoot'); }),
    setLength: (meters) => redo(() => { length = fits(meters); }),
    setCurve: (name) => redo(() => { curve = oneOf(name, Object.keys(HOCKEY_STICK_CURVES), 'curve'); }),
    setTape: (name) => redo(() => { tape = oneOf(name, HOCKEY_STICK_TAPES, 'tape'); }),
    setLabel(text) { label = said(text); paint(); return api; },
    setColors(next) { colors = given(next, colors); paint(); return api; },
    setPalette(name) { colors = { ...HOCKEY_STICK_PALETTES[oneOf(name, palettes, 'stick palette')] }; paint(); return api; },
    dispose() {
      for (const mesh of Object.values(meshes)) mesh.geometry.dispose();
      for (const m of [shaftMaterial, bladeMaterial, tapeMaterial, gripMaterial]) m.dispose();
      shaftMaterial.map?.dispose();
      weave.dispose();
    },
  };
  return api;
}

/** The rubber's knurled edge. */
function knurl(GFX) {
  const n = 32, pixels = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 255 * Math.max(0, 1 - 1.3 * (Math.abs(x / n - 0.5) + Math.abs(y / n - 0.5))); pixels.set([v, v, v, 255], 4 * (y * n + x)); }
  const map = new GFX.DataTexture(pixels, n, n);
  map.wrapS = map.wrapT = GFX.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

/**
 * @param {object} GFX The engine's graphics API.
 * @param {object} [options] `palette` (one of `PUCK_PALETTES`, default 'game'), `colors` `{ rubber, print }`, and `label`,
 *   the name printed on it (default 'Madness'; false for none).
 */
export function createPuck(GFX, options = {}) {
  if (!GFX?.Group || !GFX?.MeshPhysicalMaterial) throw new TypeError('createPuck requires the Madness Engine GFX module');
  const { radius: R, thickness: T } = PUCK_DIMENSIONS, names = Object.keys(PUCK_PALETTES);
  const colors = { ...PUCK_PALETTES[oneOf(options.palette ?? 'game', names, 'puck palette')] };
  const dye = (next) => { for (const [k, v] of Object.entries(next)) { if (!Object.hasOwn(colors, k)) throw new RangeError(`hockey: no puck color ${k}`); hex(v, k); } Object.assign(colors, next); };
  dye(options.colors ?? {});
  let label = options.label ?? 'Madness';
  const group = new GFX.Group();
  group.name = 'puck';
  const bump = knurl(GFX), look = { metalness: 0, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.5 };
  const face = new GFX.MeshPhysicalMaterial({ name: 'puck rubber', ...look }), edge = new GFX.MeshPhysicalMaterial({ name: 'puck edge', ...look, bumpMap: bump, bumpScale: 0.8 });
  const print = new GFX.MeshPhysicalMaterial({ name: 'puck print', roughness: 0.5, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = (geometry, material, name) => { const m = new GFX.Mesh(geometry, material); m.name = name; m.castShadow = m.receiveShadow = true; group.add(m); return m; };
  const e = 0.0016, v2 = (x, y) => new GFX.Vector2(x, y), arc = (from) => [0, 1, 2, 3, 4].map((k) => { const a = (from + k * 22.5) * RAD; return [R - e + e * Math.cos(a), Math.sign(from || 1) * (T / 2 - e) + e * Math.sin(a)]; });
  const lower = arc(-90), upper = arc(0.0001);
  mesh(new GFX.LatheGeometry([v2(0, -T / 2), v2(R * 0.5, -T / 2), ...lower.map((p) => v2(...p))], 72), face, 'puck');
  mesh(new GFX.LatheGeometry([...upper.map((p) => v2(...p)), v2(R * 0.5, T / 2), v2(0, T / 2)], 72), face, 'puck');
  const side = mesh(new GFX.LatheGeometry([v2(R, -T / 2 + e), v2(R, 0), v2(R, T / 2 - e)], 72), edge, 'puck edge'), uv = side.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 74, uv.getY(i) * 7);
  const discs = [1, -1].map((s) => {
    const disc = mesh(new GFX.CircleGeometry(R - e, 48), print, 'puck print');
    disc.rotation.x = -s * Math.PI / 2;
    disc.position.y = s * (T / 2 + 0.0002);
    disc.castShadow = false;
    return disc;
  });
  function paint() {
    for (const m of [face, edge]) m.color.set(colors.rubber);
    for (const disc of discs) disc.visible = Boolean(label) && typeof document !== 'undefined';
    if (!discs[0].visible) return;
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    g.strokeStyle = colors.print;
    g.lineWidth = 9;
    for (const r of [214, 196]) { g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke(); g.lineWidth = 4; }
    g.drawImage(lettering(330, 80, label.toUpperCase(), { fill: colors.print, weight: 0.17 }), 91, 196);
    g.drawImage(lettering(190, 34, 'OFFICIAL', { fill: colors.print, weight: 0.14 }), 161, 296);
    print.map?.dispose();
    print.map = canvas(GFX, c);
    print.needsUpdate = true;
  }
  paint();
  const api = {
    group, kind: 'puck', holdAs: 'pinch', dimensions: PUCK_DIMENSIONS,
    get colors() { return { ...colors }; },
    get label() { return label; },
    get info() { return { 'Size': `${(2 * R * 1000).toFixed(1)} mm (3 in) across, ${(T * 1000).toFixed(1)} mm (1 in) thick`, 'Weight': '170 g (6 oz)', 'Scale': '1 world unit = 1 meter' }; },
    setColors(next) { dye(next); paint(); return api; },
    setPalette(name) { dye(PUCK_PALETTES[oneOf(name, names, 'puck palette')]); paint(); return api; },
    setLabel(text) { label = text; paint(); return api; },
    dispose() {
      group.traverse((o) => o.geometry?.dispose());
      for (const m of [face, edge, print]) m.dispose();
      print.map?.dispose();
      bump.dispose();
    },
  };
  return api;
}
