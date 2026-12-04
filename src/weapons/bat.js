import { WOOD_FINISHES, WOOD_SPECIES } from '../textures/wood.js';
import { woodBoardMaterial, WOOD_LOOKS } from '../props/wood-board.js';
import { canvas as paintCanvas, random, texture } from '../textures/painters.js';
import { diagonalWrapGeometry, shadeHex } from './common.js';
import { HANDS, handlingInfo, handlingOf, reachOf } from './categories.js';

/**
 * A baseball bat, turned from the library's wood (`textures/wood`) and taped at the handle. All dimensions are in
 * meters (one engine unit is one meter) and are those of a 34 inch adult bat: a 2½ inch barrel (the rules allow up to
 * 2⅝), a handle a little under an inch thick, a flared knob, and the barrel's end cupped.
 *
 *     const bat = createBaseballBat(GFX, { species: 'ash', stain: '#2a1a12', gripColor: '#141414' });
 *     scene.add(bat.group);
 *     man.hold(bat);                       // two-handed, by the tape, barrel up (people/human/martial: the 'batter' stance)
 *     bat.setWood('maple', 'raw');         // the wood, the stain and the tape all change at any time
 *
 * It stands on the butt of its knob at the origin with the barrel up (+y), as the swords stand on their pommels. The
 * label is printed on the side that faces +z.
 */
export const BAT_DIMENSIONS = Object.freeze({
  overallLength: 0.864,
  barrelDiameter: 0.0635,
  handleDiameter: 0.0238,
  knobDiameter: 0.0435,
  /** The grip tape, from just above the knob up the handle. */
  gripLength: 0.25,
  tapeThickness: 0.0007,
  /** How deep the barrel's end is cupped. */
  cupDepth: 0.0061,
  unit: 'm',
});

export const BAT_SPEC = Object.freeze({ name: 'baseball bat', hands: HANDS.TWO, ...BAT_DIMENSIONS });

const D = BAT_DIMENSIONS;
const L = D.overallLength;
const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = (value, label) => { if (!HEX.test(value)) throw new TypeError(`${label} must be a six-digit hex color`); return value; };

/** Densities of bat-grade billets of the species, kg per cubic meter, for the bat's weight (the library's wood has no density of its own). */
const DENSITY = Object.freeze({ walnut: 600, oak: 740, mahogany: 540, maple: 650, cherry: 560, ash: 600, pine: 470, teak: 640 });

/** The wood grain wraps this many times round the bat: the library's maps are a meter of board a repeat, and a bat is narrow. */
const GRAIN_AROUND = 3;

// Where things are along the bat, in meters from the butt of the knob.
const Y = Object.freeze({
  /** The knob has flared out of the handle by here. */
  handle: 0.075,
  tapeBottom: 0.056,
  tapeTop: 0.306,
  /** The taper opens from the handle to the barrel between these. */
  taperFrom: 0.28,
  taperTo: 0.66,
  /** The barrel is round to its end from here, and printed on from `labelFrom` to `labelTo`. */
  corner: L - 0.004,
  labelFrom: 0.52,
  labelTo: 0.835,
});

const HANDLE_R = D.handleDiameter / 2;
const BARREL_R = D.barrelDiameter / 2;
/** The barrel's end is a flat face with a tight edge, as turned bats have; the knob's butt the same. */
const CORNER_R = 0.004;

/** A monotone cubic through (xs, ys): smooth, and never overshooting the knob it is drawn through. */
function pchip(xs, ys) {
  const n = xs.length, h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) { m[i] = 0; continue; }
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  m[0] = d[0] * 0.5; m[n - 1] = 0;
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const t = clamp((x - xs[i]) / h[i], 0, 1), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

// The knob and the top of the flare into the handle: a flat butt nearly as wide as the knob, a tight round at its edge,
// widest a centimeter up, then a long concave neck into the handle.
const KNOB = pchip(
  [0, 0.0008, 0.002, 0.0038, 0.0065, 0.0105, 0.017, 0.025, 0.034, 0.043, 0.053, 0.063, 0.075],
  [0.0177, 0.0191, 0.0204, 0.0212, 0.02165, 0.02175, 0.0208, 0.0188, 0.0165, 0.0145, 0.0130, 0.01245, HANDLE_R + 0.00003],
);
const quintic = (t) => t * t * t * (t * (6 * t - 15) + 10);
const barrelAt = (y) => BARREL_R * (1 - 0.012 * ((y - 0.72) / 0.12) ** 2);

/** The bat's radius at height `y` along its side, from the knob's edge to where its end begins to round. */
function radiusAt(y) {
  if (y <= Y.handle) return KNOB(y);
  const handle = HANDLE_R + 0.0004 * clamp((y - Y.handle) / (Y.taperFrom - Y.handle), 0, 1);
  if (y <= Y.taperFrom) return handle;
  if (y >= Y.taperTo) return barrelAt(y);
  const t = quintic((y - Y.taperFrom) / (Y.taperTo - Y.taperFrom));
  return HANDLE_R + 0.0004 + (barrelAt(Y.taperTo) - HANDLE_R - 0.0004) * t;
}

/** The bat's side as lathe points [r, y], butt to end, with the quarter-round that turns the barrel into its end face. */
function sideProfile() {
  const rows = [];
  const span = (from, to, steps) => { for (let i = 0; i < steps; i++) rows.push(from + ((to - from) * i) / steps); };
  span(0, 0.012, 14);
  span(0.012, 0.075, 14);
  span(0.075, Y.taperFrom, 6);
  span(Y.taperFrom, Y.taperTo, 64);
  span(Y.taperTo, Y.corner, 16);
  const points = rows.map((y) => [radiusAt(y), y]);
  // The corner: a quarter circle tangent to the barrel, ending flat on the end face.
  const cy = Y.corner, cr = radiusAt(cy) - CORNER_R;
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * Math.PI / 2;
    points.push([cr + CORNER_R * Math.cos(a), cy + CORNER_R * Math.sin(a)]);
  }
  return { points, faceRadius: cr };
}

/** The butt's face: flat, a shade dished, from the middle out to the knob's edge. */
const BUTT_FACE = [[0, 0.0007], [0.006, 0.0006], [0.011, 0.0003], [0.015, 0.0001], [0.0177, 0]];

/** The barrel's end: the flat ring, then the cup, from the rim in to the middle. */
function endFaceProfile(faceRadius) {
  const cup = D.cupDepth;
  return [[faceRadius, L], [0.0172, L], [0.0165, L - 0.0003], [0.0160, L - 0.0012], [0.0148, L - cup * 0.5], [0.0120, L - cup * 0.79], [0.0080, L - cup * 0.93], [0.0040, L - cup * 0.985], [0, L - cup]];
}

const lathe = (GFX, points, segments, phiStart = 0) => new GFX.LatheGeometry(points.map(([r, y]) => new GFX.Vector2(r, y)), segments, phiStart);

/** Grain along the bat: u is how far up it (a meter a repeat), v goes round it, wrapped a whole number of times. */
function grainUV(geometry) {
  const uv = geometry.attributes.uv, p = geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getY(i), uv.getX(i) * GRAIN_AROUND);
  uv.needsUpdate = true;
  return geometry;
}

/** The end faces take a flat top-down mapping, centered, so the growth rings of `endGrainMaps` sit on the middle of them. */
function discUV(geometry, radius) {
  const uv = geometry.attributes.uv, p = geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * radius), 0.5 + p.getZ(i) / (2 * radius));
  uv.needsUpdate = true;
  return geometry;
}

const maps = new WeakMap();
const cached = (GFX, key, make) => {
  let bag = maps.get(GFX);
  if (!bag) { bag = new Map(); maps.set(GFX, bag); }
  if (!bag.has(key)) bag.set(key, make());
  return bag.get(key);
};

/**
 * What the end of a billet looks like: growth rings round a pith that is not quite in the middle, the latewood
 * dark in each, rays across them, in the species' colors. Under node, where there is no canvas, none.
 */
function endGrainMaps(GFX, species) {
  return cached(GFX, `end:${species}`, () => {
    if (typeof document === 'undefined') return { map: null, bump: null };
    const p = WOOD_SPECIES[species];
    const S = 512, rnd = random(p.seed + 5);
    const [c, ctx] = paintCanvas(S);
    const [b, bctx] = paintCanvas(S);
    const rgb = (a, k = 1) => `rgb(${a.map((v) => Math.round(v * k)).join(',')})`;
    const mix = (a, b2, t) => a.map((v, i) => v + (b2[i] - v) * t);
    ctx.fillStyle = rgb(mix(p.sap, p.base, 0.4), 0.94);
    ctx.fillRect(0, 0, S, S);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, S, S);
    const cx = S / 2 + (rnd() - 0.5) * S * 0.12, cy = S / 2 + (rnd() - 0.5) * S * 0.12;
    const phase = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
    const rings = Math.round(11 + p.rings * 1.25);
    const ring = (r, wobble) => {
      ctx.beginPath(); bctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        const w = 1 + wobble * (0.5 * Math.sin(2 * a + phase[0]) + 0.3 * Math.sin(3 * a + phase[1]) + 0.2 * Math.sin(5 * a + phase[2]));
        const x = cx + Math.cos(a) * r * w, y = cy + Math.sin(a) * r * w;
        if (i) { ctx.lineTo(x, y); bctx.lineTo(x, y); } else { ctx.moveTo(x, y); bctx.moveTo(x, y); }
      }
    };
    for (let i = rings; i >= 1; i--) {
      const r = (S * 0.62 * i) / rings, wobble = 0.05 + 0.1 * (i / rings);
      // The earlywood of each ring, a little paler toward the heart, then its darker latewood edge.
      ring(r, wobble);
      ctx.fillStyle = rgb(mix(p.base, p.heart, 1 - i / rings), 0.97);
      ctx.fill();
      ring(r, wobble);
      ctx.strokeStyle = `rgba(${p.heart.map((v) => Math.round(v * 0.62)).join(',')},${0.28 + p.late * 0.5})`;
      ctx.lineWidth = 1.1 + p.late * 2.2;
      ctx.stroke();
      bctx.strokeStyle = '#555555';
      bctx.lineWidth = 1.4 + p.late * 2;
      bctx.stroke();
    }
    // Rays: faint lines out from the pith.
    for (let i = 0; i < 38; i++) {
      const a = rnd() * Math.PI * 2, r0 = S * (0.04 + rnd() * 0.1), r1 = S * (0.3 + rnd() * 0.45);
      ctx.strokeStyle = `rgba(255,248,235,${0.05 + rnd() * 0.09})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
    }
    return { map: texture(GFX, c), bump: texture(GFX, b, { srgb: false }) };
  });
}

/** Cloth tape: a plain weave of fine threads, near white so the tape's own color shows through it. */
function tapeMaps(GFX) {
  return cached(GFX, 'tape', () => {
    if (typeof document === 'undefined') return { map: null, bump: null };
    const S = 128, N = 16, cell = S / N;
    const [c, ctx] = paintCanvas(S);
    const [b, bctx] = paintCanvas(S);
    ctx.fillStyle = '#b4b4b4'; ctx.fillRect(0, 0, S, S);
    bctx.fillStyle = '#404040'; bctx.fillRect(0, 0, S, S);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const x = i * cell, y = j * cell, warp = (i + j) % 2 === 0;
        // A thread lying over its neighbors: bright along its crown, shaded at its edges, a little lighter where it floats.
        for (const [g, target] of [[ctx, 'color'], [bctx, 'bump']]) {
          const grad = warp ? g.createLinearGradient(x, 0, x + cell, 0) : g.createLinearGradient(0, y, 0, y + cell);
          const lo = target === 'color' ? '#9c9c9c' : '#383838', hi = target === 'color' ? '#f6f6f6' : '#f0f0f0';
          grad.addColorStop(0, lo); grad.addColorStop(0.5, hi); grad.addColorStop(1, lo);
          g.fillStyle = grad;
          if (warp) g.fillRect(x + 0.5, y - 0.5, cell - 1, cell + 1); else g.fillRect(x - 0.5, y + 0.5, cell + 1, cell - 1);
        }
      }
    }
    return { map: texture(GFX, c, { wrap: true }), bump: texture(GFX, b, { srgb: false, wrap: true }) };
  });
}

/** The tape's cloth is a repeat of 16 threads about 6 mm across: a lathe's around-the-bat repeats are whole numbers of them. */
const WEAVE = 0.006;
function tapeUV(geometry) {
  const uv = geometry.attributes.uv, p = geometry.attributes.position;
  let r = 0;
  for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i)));
  const around = Math.max(1, Math.round((2 * Math.PI * r) / WEAVE));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, p.getY(i) / WEAVE);
  uv.needsUpdate = true;
  return geometry;
}

const luma = (color) => { const n = parseInt(color.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
/** The finishing tape at each end of the grip: pale on dark tape, a deeper shade of light tape. */
const trimFor = (tape) => (luma(tape) < 0.38 ? '#e7e2d4' : shadeHex(tape, 0.55));
/** The ink the label is printed in: dark on pale wood, pale on a dark stain. */
const inkFor = (stain, species) => {
  if (stain) return luma(stain) < 0.4 ? '#eee6d2' : '#1b120c';
  return luma(`#${WOOD_SPECIES[species].base.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`) < 0.42 ? '#eee6d2' : '#1b120c';
};

/**
 * The printed barrel: the maker's name running up the barrel on the label side, the wood and length under it, a pair of
 * pinstripes toward the end, and (`wear`, 0 to 1) the marks of the balls it has hit. One transparent band round the
 * barrel from `Y.labelFrom` to `Y.labelTo`, drawn in millimeters. Null where there is no canvas.
 */
function paintLabel(GFX, { text, species, ink, wear, circumference }) {
  if (typeof document === 'undefined') return null;
  const W = 1024, H = 2048, span = (Y.labelTo - Y.labelFrom) * 1000;
  const [c, ctx] = paintCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.setTransform(W / (circumference * 1000), 0, 0, H / span, 0, 0);
  const mid = (circumference * 1000) / 2;
  const down = (along) => span - along;
  const rnd = random(Math.round(wear * 1000) + 77);
  ctx.globalAlpha = 0.93;
  if (text) {
    ctx.fillStyle = ink;
    ctx.save();
    ctx.translate(mid, down(52));
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 800 21px Georgia, "Times New Roman", serif';
    ctx.letterSpacing = '2.2px';
    ctx.fillText(text.toUpperCase(), 0, -5);
    ctx.font = '600 6.2px "Helvetica Neue", Arial, sans-serif';
    ctx.letterSpacing = '1.5px';
    ctx.fillText(`PRO ${species.toUpperCase()} · ${Math.round(L * 39.3701)} IN`, 3, 9);
    // A swash under the name.
    ctx.fillRect(1, 15.5, 112, 1.1);
    ctx.restore();
  }
  // Pinstripes round the barrel, toward the end.
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = ink;
  for (const a of [span - 33, span - 29.5]) ctx.fillRect(0, down(a) - 0.7, circumference * 1000, 1.4);
  // The balls it has hit: a dull oval of rubbed finish, with the red of the seam in it, and scuffs where a pitch got in under.
  const marks = Math.round(wear * 30);
  for (let i = 0; i < marks; i++) {
    const x = rnd() * circumference * 1000, along = span * (0.35 + rnd() * 0.58);
    const w = 5 + rnd() * 9, h = 2 + rnd() * 4, turn = (rnd() - 0.5) * 0.9;
    ctx.save();
    ctx.translate(x, down(along));
    ctx.rotate(turn);
    ctx.globalAlpha = 0.14 + rnd() * 0.2 * wear;
    ctx.fillStyle = rnd() < 0.55 ? '#6a1d16' : '#2a1d12';
    ctx.beginPath(); ctx.ellipse(0, 0, h, w, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.25 + rnd() * 0.25 * wear;
    for (let s = -2; s <= 2; s++) ctx.fillRect(-h * 0.7, s * w * 0.3 - 0.4, h * 1.4, 0.8);
    ctx.restore();
  }
  const map = texture(GFX, c);
  return map;
}

/** The band of the barrel the label is printed on: radius from the profile, the label's middle (u = 0.5) on the +z side. */
function labelGeometry(GFX, segments) {
  const rows = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const y = Y.labelFrom + ((Y.labelTo - Y.labelFrom) * i) / steps;
    rows.push([radiusAt(y) + 0.00018, y]);
  }
  return lathe(GFX, rows, segments, -Math.PI);
}

/** Volume of a lathe profile by frusta, m³. */
function volumeOf(points) {
  let v = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [r1, y1] = points[i], [r2, y2] = points[i + 1];
    v += (Math.PI * (y2 - y1) * (r1 * r1 + r1 * r2 + r2 * r2)) / 3;
  }
  return v;
}

const SIDE = sideProfile();
const FACE = endFaceProfile(SIDE.faceRadius);
/** The weight in kg of the bat in `species`: the lathe's volume, less the cup, times the density of the wood, and the tape. */
const CUP_VOLUME = (Math.PI * D.cupDepth * (3 * 0.016 ** 2 + D.cupDepth ** 2)) / 6;
const VOLUME = volumeOf(SIDE.points) - CUP_VOLUME;
const massOf = (species) => VOLUME * DENSITY[species] + 0.018;

/** The sweet spot, where a ball is struck without the hands feeling it: the center of percussion, about 165 mm from the end. */
const SWEET_SPOT = L - 0.165;

/**
 * @param {object} GFX The engine's graphics API.
 * @param {object} [options]
 * @param {string} [options.species] The wood, one of `WOOD_SPECIES` (default 'ash', the classic bat wood: its grain reads where maple's is nearly closed).
 * @param {string} [options.finish] 'raw', 'sanded' or 'lacquered' (default 'lacquered').
 * @param {string|null} [options.stain] A six-digit hex the wood is stained: its grain shows through it (default none).
 * @param {string} [options.gripColor] The grip tape (default black).
 * @param {string} [options.threadColor] The finishing tape at each end of the grip (default pale on dark tape, deeper on light).
 * @param {string|false} [options.label] The name printed on the barrel (default 'Madness'); false for none.
 * @param {number} [options.wear] 0 to 1: how many balls it has hit (default 0, a new bat).
 * @param {number} [options.detail] Scales the lathe's round-the-bat divisions (default 1).
 * @returns the bat: `group`; `body` (the turned wood), `buttFace`, `endFace`, `tape`, `tapeSeam`, `tapeBands`, `label`;
 *   `gripBounds` (where the hands take it), `handleBounds` (all the tape), `barrelBounds`, `sweetSpot`, `secondGrip`,
 *   `handling`, `dimensions`, `info`, `mass`; the `set…` methods.
 */
export function createBaseballBat(GFX, options = {}) {
  if (!GFX?.Group || !GFX?.Mesh || !GFX?.MeshPhysicalMaterial) {
    throw new TypeError('createBaseballBat requires the Madness Engine GFX module');
  }
  let { species = 'ash', finish = 'lacquered', stain = null, gripColor = '#141414', threadColor, label = 'Madness', wear = 0, detail = 1 } = options;
  const checkWood = (s, f) => {
    if (!Object.hasOwn(WOOD_SPECIES, s)) throw new Error(`no wood called ${s}; choose ${Object.keys(WOOD_SPECIES).join(', ')}`);
    if (!WOOD_FINISHES.includes(f)) throw new Error(`no wood finish called ${f}; choose ${WOOD_FINISHES.join(', ')}`);
  };
  checkWood(species, finish);
  if (stain !== null) hex(stain, 'stain');
  hex(gripColor, 'gripColor');
  const threadExplicit = threadColor !== undefined;
  if (threadExplicit) hex(threadColor, 'threadColor');
  threadColor ??= trimFor(gripColor);
  if (label !== false && typeof label !== 'string') throw new TypeError('label must be a name, or false for none');
  if (!(wear >= 0 && wear <= 1)) throw new RangeError('wear must be from 0 to 1');
  if (!Number.isFinite(detail) || detail <= 0) throw new RangeError('detail must be a positive number');

  const segments = Math.max(24, Math.round(96 * detail));
  const group = new GFX.Group();
  group.name = 'baseball bat display';

  const shadows = (mesh, receive = true) => { mesh.castShadow = true; mesh.receiveShadow = receive; return mesh; };
  const mesh = (name, geometry, material, parent = group) => {
    const m = shadows(new GFX.Mesh(geometry, material));
    m.name = name;
    parent.add(m);
    return m;
  };

  // The wood: the library's board material for the species and finish, over the turned body; the ends are end grain.
  let wood = woodBoardMaterial(GFX, species, finish);
  const look = () => WOOD_LOOKS[finish];
  const endMaterial = () => {
    const m = endGrainMaps(GFX, species), l = look();
    return new GFX.MeshPhysicalMaterial({
      name: `${finish} ${species} end grain`, color: '#ffffff', map: m.map, bumpMap: m.bump, bumpScale: 0.02, metalness: 0,
      roughness: Math.min(1, l.roughness + 0.12), clearcoat: l.clearcoat * 0.6, clearcoatRoughness: l.clearcoatRoughness + 0.1,
    });
  };
  let end = endMaterial();
  const tint = () => { for (const m of [wood, end]) m.color.set(stain ?? '#ffffff'); };
  tint();

  const body = mesh('turned wood bat', grainUV(lathe(GFX, SIDE.points, segments)), wood);
  const buttFace = mesh('knob butt, end grain', discUV(lathe(GFX, BUTT_FACE, 48), 0.0215), end);
  const endFaceMesh = mesh('barrel end, cupped, end grain', discUV(lathe(GFX, FACE, 64), 0.033), end);

  // The grip tape: cloth over the handle, its overlap a spiral ridge, a finishing wrap at each end.
  const cloth = tapeMaps(GFX);
  const tapeMaterial = new GFX.MeshPhysicalMaterial({
    name: 'cloth grip tape', color: gripColor, map: cloth.map, bumpMap: cloth.bump, bumpScale: 0.0008, roughness: 0.94, metalness: 0,
    sheen: 0.35, sheenColor: new GFX.Color('#ffffff'), sheenRoughness: 0.8,
  });
  const trimMaterial = new GFX.MeshPhysicalMaterial({
    name: 'finishing tape', color: threadColor, map: cloth.map, bumpMap: cloth.bump, bumpScale: 0.0006, roughness: 0.9, metalness: 0,
  });
  const T = D.tapeThickness;
  const sleeve = [];
  for (let i = 0; i <= 100; i++) {
    const y = Y.tapeBottom + ((Y.tapeTop - Y.tapeBottom) * i) / 100;
    // Rolled over at each end, as a tape's edge is.
    const edge = Math.min(y - Y.tapeBottom, Y.tapeTop - y);
    const roll = Math.sqrt(clamp(edge / 0.0012, 0, 1));
    sleeve.push([radiusAt(y) + T * (0.35 + 0.65 * roll), y]);
  }
  const tape = mesh('cloth grip tape', tapeUV(lathe(GFX, sleeve, 72)), tapeMaterial);
  const rMid = radiusAt((Y.tapeBottom + Y.tapeTop) / 2) + T;
  const tapeSeam = mesh('tape overlap ridge', diagonalWrapGeometry(GFX, {
    radius: rMid - 0.0001, startY: Y.tapeBottom + 0.006, height: Y.tapeTop - Y.tapeBottom - 0.012, pitch: 0.024, tubeRadius: 0.00046, radialSegments: 6, direction: 1,
  }), tapeMaterial);
  const tapeBands = new GFX.Group();
  tapeBands.name = 'finishing tape at each end of the grip';
  group.add(tapeBands);
  for (const [name, y0] of [['finishing wrap at the knob', Y.tapeBottom + 0.0005], ['finishing wrap at the top of the grip', Y.tapeTop - 0.0125]]) {
    const band = [], h = 0.012;
    for (let i = 0; i <= 14; i++) {
      const y = y0 + (h * i) / 14, e = Math.min(i, 14 - i) / 3;
      band.push([radiusAt(y) + T + 0.0004 * Math.sqrt(clamp(e, 0, 1)) + 0.00005, y]);
    }
    mesh(name, tapeUV(lathe(GFX, band, 72)), trimMaterial, tapeBands);
  }

  // The label, printed over the barrel: only where there is a canvas to paint it on.
  const circumference = 2 * Math.PI * BARREL_R;
  let labelMesh = null;
  const labelMaterial = new GFX.MeshPhysicalMaterial({
    name: 'printed label', color: '#ffffff', roughness: 0.55, metalness: 0, transparent: true, depthWrite: false,
    clearcoat: look().clearcoat * 0.5, clearcoatRoughness: look().clearcoatRoughness,
  });
  const paintLabelNow = () => {
    labelMaterial.map?.dispose?.();
    labelMaterial.map = paintLabel(GFX, { text: label || '', species, ink: inkFor(stain, species), wear, circumference });
    labelMaterial.needsUpdate = true;
    if (labelMesh) labelMesh.visible = Boolean(labelMaterial.map);
  };
  if (typeof document !== 'undefined') {
    labelMesh = new GFX.Mesh(labelGeometry(GFX, 96), labelMaterial);
    labelMesh.name = 'printed label';
    labelMesh.renderOrder = 2;
    group.add(labelMesh);
    paintLabelNow();
  }

  const handling = handlingOf({ hands: HANDS.TWO, reach: reachOf({ overallLength: L, gripLength: D.gripLength }) });
  const reach = reachOf({ overallLength: L, gripLength: D.gripLength });
  // Where the hands take it: the lower part of the tape (the top hand a hand's breadth under its top, the other a hand's breadth lower); the rest is for choking up.
  const gripBounds = Object.freeze({ bottom: 0.045, top: 0.2 });
  const handleBounds = Object.freeze({ bottom: Y.tapeBottom, top: Y.tapeTop, length: D.gripLength });
  const barrelBounds = Object.freeze({ bottom: Y.taperTo, top: L, length: L - Y.taperTo });
  const inches = (m) => `${(m * 39.3701).toFixed(1)} in`;

  const api = {
    group, body, buttFace, endFace: endFaceMesh, tape, tapeSeam, tapeBands,
    get label() { return labelMesh; },
    gripBounds, handleBounds, barrelBounds,
    /** Where along it (its own y) a ball is best struck. */
    sweetSpot: SWEET_SPOT,
    /** The hands touch: the second hand takes the tape this far (meters) below the first. */
    secondGrip: 0.09,
    handling,
    get woodMaterial() { return wood; },
    get dimensions() {
      return Object.freeze({ ...D, overallLength: L, reach, sweetSpot: SWEET_SPOT, mass: massOf(species), unit: 'm' });
    },
    get info() {
      return {
        'Length': `${L.toFixed(3)} m (${inches(L)})`,
        ...handlingInfo(handling, reach),
        'Barrel': `${(D.barrelDiameter * 1000).toFixed(0)} mm (${inches(D.barrelDiameter)}), end cupped ${(D.cupDepth * 1000).toFixed(0)} mm`,
        'Handle': `${(D.handleDiameter * 1000).toFixed(1)} mm, knob ${(D.knobDiameter * 1000).toFixed(1)} mm`,
        'Grip tape': `${(D.gripLength * 1000).toFixed(0)} mm of cloth tape`,
        'Wood': `${species} (${finish})${stain ? `, stained ${stain}` : ''}`,
        'Weight': `${massOf(species).toFixed(2)} kg (${(massOf(species) * 35.274).toFixed(0)} oz)`,
        'Sweet spot': `${((L - SWEET_SPOT) * 1000).toFixed(0)} mm from the end`,
        'Scale': '1 world unit = 1 meter',
      };
    },
    get species() { return species; },
    get finish() { return finish; },
    get stain() { return stain; },
    get gripColor() { return gripColor; },
    get threadColor() { return threadColor; },
    get wear() { return wear; },
    get mass() { return massOf(species); },
    get labelText() { return label; },
    /** Changes the wood (and so the end grain and the weight); the stain stays. `setWood()` keeps what it has. */
    setWood(nextSpecies = species, nextFinish = finish) {
      checkWood(nextSpecies, nextFinish);
      const old = [wood, end];
      species = nextSpecies;
      finish = nextFinish;
      wood = woodBoardMaterial(GFX, species, finish);
      end = endMaterial();
      tint();
      body.material = wood;
      buttFace.material = end;
      endFaceMesh.material = end;
      for (const m of old) m.dispose?.();
      Object.assign(labelMaterial, { clearcoat: look().clearcoat * 0.5, clearcoatRoughness: look().clearcoatRoughness });
      if (labelMesh) paintLabelNow();
      return api;
    },
    /** Stains the wood: a six-digit hex over it, its grain showing through; null for the bare wood. */
    setStain(color) {
      if (color !== null) hex(color, 'stain');
      stain = color;
      tint();
      if (labelMesh) paintLabelNow();
      return api;
    },
    setGripColor(color) {
      hex(color, 'gripColor');
      tapeMaterial.color.set(color);
      gripColor = color;
      if (!threadExplicit) { threadColor = trimFor(color); trimMaterial.color.set(threadColor); }
      return api;
    },
    setThreadColor(color) {
      hex(color, 'threadColor');
      trimMaterial.color.set(color);
      threadColor = color;
      return api;
    },
    /** The name printed on the barrel; false for none. */
    setLabel(text) {
      if (text !== false && typeof text !== 'string') throw new TypeError('label must be a name, or false for none');
      label = text;
      if (labelMesh) paintLabelNow();
      return api;
    },
    /** How many balls it has hit, 0 (new) to 1 (a whole season). */
    setWear(amount) {
      if (!(amount >= 0 && amount <= 1)) throw new RangeError('wear must be from 0 to 1');
      wear = amount;
      if (labelMesh) paintLabelNow();
      return api;
    },
    dispose() {
      group.traverse((o) => o.geometry?.dispose?.());
      for (const m of [wood, end, tapeMaterial, trimMaterial, labelMaterial]) { m.map?.dispose?.(); m.dispose?.(); }
    },
  };
  return api;
}
