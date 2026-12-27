/**
 * The shonen fighter: an anime hero in a training gi, his own figure (not the human's), sculpted, sewn, rigged and
 * weighted in Blender (scripts/shonen) and drawn as cel animation is drawn: each surface in two flat tones, light
 * and shadow, split clean where it turns from the light, and an ink line round every form (a shell of it pushed a
 * little out along its normals, its inside showing).
 *
 * He has the human's skeleton (the same bones, by name, at his own joints), so every clip the human plays poses him
 * (motion.js), stances, attacks, dances and all; his fingers curl about their own axes (shonen/hands.js).
 *
 *     const hero = createShonen(GFX);
 *     scene.add(hero.group);
 *     hero.pose({ clip: 'stance', t, time, stance: 'karate' });   // every frame
 *     hero.hold(createMadnessGiantSword(GFX));                    // in his right hand; both hands on it to swing it
 */
import { Skeleton, skinDual } from '../models/rig.js';
import { armDepth, clearArms, inBody, measure } from './human/clearance.js';
import { CLIPS, moveHuman } from './human/motion.js';
import { singing } from './human.js';
import { onHands } from './human/dance.js';
import { BLADE_MOVES, BOWS, MOVES, STANCE_DATA, THIGH_REST, stanceTakesBoth } from './human/martial.js';
import {
  COLORS, HAIR_PARTS, LINKS, PIECES, SHONEN_BUILDS, SHONEN_OUTFITS, SHONEN_SHAPE, SHONEN_TONES,
  baseSurface, boxOf, fitTo, fuller, linked, mendCuffs, put, shadeFor, surfaceOf, warpOf, warpPart,
} from './shonen/customize.js';
import { ANGST, angstFace, drapeHair, migrateAngst, styleLocks } from './shonen/angst.js';
import { SHONEN_EARS, SHONEN_FACE, SHONEN_FACES, SHONEN_NOSES, bendBy, bendOf, eyeScale, headFrame, keepsMarks, noseLines, slidersOf } from './shonen/face.js';
import * as HERO from './shonen/data.js';
import { createKeeper, pointsOf } from './human/keep.js';
import { guardArm, hasStraps, holdAside, shieldPoints, shieldUp, STRAP, strapPlace } from './shield.js';
import { applyMatrix, boneMatrix, centerOn, compose, easeWrist, fistRound, gripRadius, heldRest, invert, pinchWrist, reachHand, wrapShape } from './shonen/grip.js';
import { SHONEN_HANDS, curlFingers } from './shonen/hands.js';
import { HAIR_BOX, SHONEN_HAIRSTYLES, growCut } from './shonen/hairstyles.js';
import { celMaterials, createDresser } from './shonen/held.js';
import { mangaMaterials } from './shonen/manga.js';
import { noirMaterials } from './shonen/noir.js';
import { pencilMaterials } from './shonen/pencil.js';
import { createMusic, isInstrument, isMicrophone, isMotorcycle, isSeat } from './music.js';
import { foldCollar, sinkShoulders } from './shonen/collar.js';
import { GI_PARTS, STREET_STYLES, cutTracksuit } from './shonen/tracksuit.js';
import { PATCH_TEXT, SHONEN_GEAR, grindGlasses, hangWhistle, lightCigarette, pinchCigarette, sewCap, tucked } from './shonen/gear.js';
import { SHONEN_PIERCINGS, pierce, piercingOf } from './shonen/piercings.js';
import { SHONEN_TATTOOS, tattoo, tattooOf } from './shonen/tattoos.js';
import { OWN_SHOES, SHONEN_SHOES, cobble } from './shonen/shoes.js';
import { blendPose, pacer } from '../motion.js';

export { SHONEN_GEAR, SHONEN_PIERCINGS, SHONEN_TATTOOS, SHONEN_SHOES, CLIPS, SHONEN_BUILDS, SHONEN_EARS, SHONEN_FACE, SHONEN_FACES, SHONEN_NOSES, SHONEN_HAIRSTYLES, SHONEN_HANDS, SHONEN_OUTFITS, SHONEN_SHAPE, SHONEN_TONES };

/**
 * How he can be drawn: `cel` (the default: flat light and shadow, inked), `pencil` (a sketch in graphite over a wash of
 * color on paper, the shadows hatched: shonen/pencil.js), `pencil-mono` (that sketch in black and white), `manga` (a
 * black-and-white panel: solid blacks, screentone, feathered shadows and white scratched lines: shonen/manga.js) and `noir`
 * (as the darker anime films are: muted and grainy, one lamp, a hard traced edge to its light on the face: shonen/noir.js).
 */
export const SHONEN_DRAWINGS = Object.freeze(['cel', 'pencil', 'pencil-mono', 'manga', 'noir']);

/**
 * The shapes his eyes can take, each its own opening, eyeball, lash lines and lid crease (scripts/shonen/portrait.py):
 * `bright` (the default: broad, arched, open), `sharp` (long, narrow and heavy-lidded, winged), `calm` (half-lidded,
 * drooping outward), `round` (big and wide open, lashes ticked under it), `fierce` (tilted up hard, winged) and
 * `bold` (a thick flat line, lashes standing off it).
 */
export const SHONEN_EYES = eyesOf(HERO);

/** The eye shapes a figure's data (`createShonen`'s `figure`) is drawn with, its default first. */
export function eyesOf(figure) {
  return Object.freeze([...new Set(figure.PARTS.map((p) => p.eyes).filter(Boolean))]);
}

/**
 * His colors, linear: each surface's lit tone and its shadow's (the lit tone times `shade`), and a rim of light
 * round the edge where it has one. Warm skin, black hair with a blue cast, amber eyes, an orange gi, a navy sash.
 */
export const SHONEN_PALETTE = Object.freeze({
  skin: { lit: [1.0, 0.65, 0.43], shade: [0.74, 0.48, 0.46] },
  hair: { lit: [0.026, 0.036, 0.089], shade: [0.20, 0.19, 0.23], rim: [0.012, 0.016, 0.034] },
  roots: { lit: [0.014, 0.018, 0.046], shade: [0.33, 0.30, 0.41] },
  glint: { lit: [0.100, 0.157, 0.308], shade: [0.30, 0.34, 0.51] },
  gold: { lit: [1, 0.55, 0.085], shade: [0.58, 0.36, 0.34] },
  light: { lit: [1.0, 0.89, 0.68] },
  umber: { lit: [0.50, 0.193, 0.125], shade: [0.61, 0.40, 0.49] },
  eye: { lit: [1, 1, 1], shade: [0.75, 0.75, 0.85] },
  ink: { lit: [0.008, 0.005, 0.014] },
  teeth: { lit: [0.92, 0.90, 0.86], shade: [0.65, 0.62, 0.67] },
  tongue: { lit: [0.62, 0.22, 0.22], shade: [0.56, 0.45, 0.55] },
  gi: { lit: [1, 0.218, 0.018], shade: [0.67, 0.41, 0.50] },
  pants: { lit: [1, 0.218, 0.018], shade: [0.67, 0.41, 0.50] },
  belt: { lit: [0.029, 0.078, 0.307], shade: [0.30, 0.28, 0.44] },
  midnight: { lit: [0.026, 0.058, 0.213], shade: [0.3, 0.28, 0.4] },
  edge: { lit: [0.055, 0.115, 0.36], shade: [0.30, 0.31, 0.38] },
  ivory: { lit: [1, 0.92, 0.72], shade: [0.59, 0.52, 0.59] },
  selvedge: { lit: [0.56, 0.064, 0.011], shade: [0.61, 0.46, 0.48] },
  emblem: { lit: [0.014, 0.024, 0.081], shade: [0.44, 0.42, 0.45] },
  rubber: { lit: [0.074, 0.051, 0.076], shade: [0.31, 0.30, 0.42] },
  wraps: { lit: [0.027, 0.075, 0.28], shade: [0.37, 0.32, 0.44] },
  // (What the gear is made of: shonen/gear.js.)
  cap: { lit: [0.030, 0.052, 0.205], shade: [0.38, 0.36, 0.5] },
  stripe: { lit: [0.72, 0.040, 0.034], shade: [0.60, 0.42, 0.48] },
  mesh: { lit: [0.93, 0.90, 0.86], shade: [0.62, 0.60, 0.70] },
  patch: { lit: [1.0, 0.66, 0.085], shade: [0.72, 0.52, 0.42] },
  letters: { lit: [0.60, 0.018, 0.016], shade: [0.7, 0.6, 0.6] },
  bass: { lit: [0.12, 0.36, 0.13], shade: [0.6, 0.6, 0.6] },
  bassDark: { lit: [0.010, 0.050, 0.030], shade: [0.6, 0.6, 0.6] },
  stitch: { lit: [0.10, 0.15, 0.42], shade: [0.6, 0.6, 0.7] },
  frames: { lit: [0.47, 0.125, 0.020], shade: [0.60, 0.46, 0.50] },
  flecks: { lit: [0.055, 0.016, 0.008], shade: [0.6, 0.5, 0.6] },
  vest: { lit: [0.50, 0.37, 0.18], shade: [0.62, 0.52, 0.56] },
  lanyard: { lit: [0.62, 0.06, 0.035], shade: [0.60, 0.42, 0.48] },
  steel: { lit: [0.62, 0.65, 0.70], shade: [0.26, 0.27, 0.32], rim: [0.25, 0.26, 0.28] },
  filter: { lit: [0.60, 0.235, 0.050], shade: [0.58, 0.46, 0.46] },
  paper: { lit: [0.93, 0.91, 0.85], shade: [0.60, 0.58, 0.64] },
  ash: { lit: [0.27, 0.26, 0.23], shade: [0.55, 0.54, 0.58] },
  ember: { lit: [1.0, 0.16, 0.018] },
  // (Piercings and tattoos: shonen/piercings.js, shonen/tattoos.js.)
  jewelry: { lit: [0.62, 0.65, 0.70], shade: [0.26, 0.27, 0.32], rim: [0.25, 0.26, 0.28] },
  bead: { lit: [0.62, 0.65, 0.70], shade: [0.26, 0.27, 0.32], rim: [0.25, 0.26, 0.28] },
  tattoo: { lit: [0.028, 0.032, 0.040], shade: [0.62, 0.58, 0.66] },
  tattooColor: { lit: [0.52, 0.050, 0.042], shade: [0.68, 0.52, 0.56] },
});

// The swings made with a weapon (a swing the motion does not know is a slash), and the one always made with both
// hands; how far a wrist bends toward the little finger, and how much more of a clip's bend a grip takes across the
// palm (as the human's: see human.js).
const WEAPON_SWINGS = new Set(['slash', 'chop', 'thrust', 'smite', ...BLADE_MOVES]);
const UNARMED = new Set(['punch', 'shove', ...MOVES.filter((m) => !BLADE_MOVES.includes(m))]);
const WRIST = Object.freeze({ ulnar: 0.62, diagonal: 0.5 });
// How far below the first hand on a grip the second takes it (meters, between their middles).
const SECOND_GRIP = 0.09;
const unitOf = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// How thick his ink line is round each part (meters); none round the eyes, lashes, brows and mouth's insides,
// which are drawn in ink or lie inside him.
const LINE = { jewelry: 0.00034, bead: 0.00034, skin: 0.00135, hair: 0.0013, roots: 0.0012, gold: 0.00045, gi: 0.0015, midnight: 0.0012, rubber: 0.001, pants: 0.0015, belt: 0.0012, wraps: 0.0010, cap: 0.0013, stripe: 0.0011, mesh: 0.0011, frames: 0.0005, vest: 0.0013, lanyard: 0.0004, boots: 0.0012, steel: 0.0004, filter: 0.0005, paper: 0.0005, ash: 0.0004 };

/** The bytes a base64 string holds, in a buffer of their own (so any typed array may view them). */
function bytes(s) {
  const b = atob(s), out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

/**
 * What his hands are laid on, kneeling (martial.js's handsOnThighs: `style.thigh` and `style.lap`): how high his
 * trousers stand over the line from his hip to his knee as he sits in seiza (the hip's fold bunches them), every
 * tenth of the way down it and a little past the knee, across the breadth a hand lying on it covers; and so how
 * far over that line his knuckles lie there, with as much again as his hand is thick below them. Worked out once,
 * posing him so; the left side (he is the same both sides).
 */
function lapOf(parts, skeleton) {
  const at = (n) => skeleton.pivots[skeleton.index.get(n)];
  const topBone = (d, v) => { let b = 0; for (let j = 1; j < 4; j++) if (d.skinWeight[v * 4 + j] > d.skinWeight[v * 4 + b]) b = j; return d.skinIndex[v * 4 + b]; };
  skeleton.reset();
  moveHuman(skeleton, { clip: 'stance', t: 0, time: 0 }, { stance: 'seiza' });
  skeleton.compute();
  const hip = skeleton.point('thighL', at('thighL')), knee = skeleton.point('shinL', at('shinL'));
  const run = [0, 1, 2].map((i) => knee[i] - hip[i]), len = Math.hypot(...run), t = run.map((v) => v / len);
  // (Thirteen heights, from the hip to a fifth past the knee.)
  const thigh = new Array(13).fill(-Infinity), step = 1.2 / (thigh.length - 1);
  for (const name of ['pants', 'belt tails', 'track pants']) {
    const d = parts.find((p) => p.name === name)?.data;
    if (!d) continue;
    const P = new Float32Array(d.position.length), N = new Float32Array(d.position.length);
    skinDual(d, skeleton, P, N);
    for (let v = 0; v < d.count; v++) {
      const e = [P[v * 3] - hip[0], P[v * 3 + 1] - hip[1], P[v * 3 + 2] - hip[2]], a = e[0] * t[0] + e[1] * t[1] + e[2] * t[2];
      const side = e[0] - a * t[0];
      if (side < -0.09 || side > 0.06) continue;
      const i = Math.round(a / len / step);
      if (i >= 0 && i < thigh.length) thigh[i] = Math.max(thigh[i], e[1] - a * t[1]);
    }
  }
  for (let i = 0; i < thigh.length; i++) if (!Number.isFinite(thigh[i])) thigh[i] = i ? thigh[i - 1] : 0;
  skeleton.reset();
  skeleton.compute();
  // How far the hand reaches below its knuckles, palm down: across it, square to the wrist-to-knuckle line and the
  // knuckles' row (the thumb too).
  const hands = parts.find((p) => p.name === 'hands').data;
  const mine = new Set(['handL', 'thumb1L', 'thumb2L', 'thumb3L'].map((n) => skeleton.index.get(n)));
  const wr = at('handL'), kn = at('middle1L'), along = [0, 1, 2].map((i) => kn[i] - wr[i]);
  const row = [0, 1, 2].map((i) => at('index1L')[i] - at('pinky1L')[i]);
  const n0 = [along[1] * row[2] - along[2] * row[1], along[2] * row[0] - along[0] * row[2], along[0] * row[1] - along[1] * row[0]];
  const nl = Math.hypot(...n0), normal = n0.map((v) => v / nl);
  let below = 0;
  for (let v = 0; v < hands.count; v++) {
    if (!mine.has(topBone(hands, v))) continue;
    const e = [0, 1, 2].map((i) => hands.position[v * 3 + i] - kn[i]);
    below = Math.max(below, e[0] * normal[0] + e[1] * normal[1] + e[2] * normal[2]);
  }
  const k = THIGH_REST / step, i0 = Math.min(thigh.length - 2, Math.floor(k));
  return { thigh, lap: thigh[i0] + (thigh[i0 + 1] - thigh[i0]) * (k - i0) + below };
}

/** A part's rest data, decoded: positions, normals, the triangles, its bones and their weights, its UVs. */
export function decodePart(part, bounds = HERO.BOUNDS) {
  const [lo, hi] = bounds;
  const q = new Int16Array(bytes(part.position).buffer);
  const position = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) {
    const a = i % 3;
    position[i] = lo[a] + ((q[i] + 32768) / 65535) * (hi[a] - lo[a]);
  }
  const n8 = new Int8Array(bytes(part.normal).buffer);
  const normal = new Float32Array(n8.length);
  for (let v = 0; v < n8.length; v += 3) {
    const x = n8[v], y = n8[v + 1], z = n8[v + 2], l = Math.hypot(x, y, z) || 1;
    normal[v] = x / l; normal[v + 1] = y / l; normal[v + 2] = z / l;
  }
  const index = new Uint16Array(bytes(part.index).buffer);
  const skinIndex = Uint16Array.from(bytes(part.bone));
  const w8 = bytes(part.weight), skinWeight = new Float32Array(w8.length);
  for (let i = 0; i < w8.length; i++) skinWeight[i] = w8[i] / 255;
  const uv = part.uv ? Float32Array.from(new Uint16Array(bytes(part.uv).buffer), (u) => u / 65535) : null;
  const delta = part.delta ? Float32Array.from(new Int16Array(bytes(part.delta).buffer), (d) => d / 500000) : null;
  return { name: part.name, material: part.material, view: part.view ?? null, count: part.count, position, normal, index, skinIndex, skinWeight, uv, shape: part.shape, delta, eyes: part.eyes ?? null, iris: part.iris ?? 1 };
}

/** The points round the open edges of a surface (those of an edge that only one of its triangles has). */
function openEdge({ position: P, index: T }) {
  const first = new Map(), at = (v) => { const k = [0, 1, 2].map((j) => Math.round(P[v * 3 + j] * 1e5)).join(); if (!first.has(k)) first.set(k, first.size); return first.get(k); };
  const same = Array.from({ length: P.length / 3 }, (_, v) => at(v)), edges = new Map();
  for (let i = 0; i < T.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = same[T[i + j]], b = same[T[i + ((j + 1) % 3)]], k = a < b ? `${a},${b}` : `${b},${a}`;
    if (a !== b) edges.set(k, (edges.get(k) ?? 0) + 1);
  }
  const rim = new Set([...edges].filter(([, n]) => n === 1).flatMap(([k]) => k.split(',').map(Number)));
  return same.flatMap((k, v) => (rim.has(k) ? [v] : []));
}

// Weights for Blender's relative face keys. Sampling time directly keeps seeking and crossfades deterministic.
function expression(state, style) {
  const { clip, time = 0, t = 0 } = state;
  const face = state.expression ?? style.expression ?? 'auto';
  const automatic = face === 'auto';
  const blinkPhase = Math.abs((time + 0.78) % 3.7 - 1.85);
  const closing = Math.min(1, Math.max(0, 1 - blinkPhase / 0.095));
  const attack = clip === 'attack' ? Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 4 : 0;
  const focus = face === 'focused' || face === 'shout' || (automatic && ['stance', 'attack', 'yell', 'hit'].includes(clip));
  let speak = face === 'shout' ? 1 : 0;
  if (automatic) {
    if (clip === 'yell') speak = 0.94 + Math.sin(time * 24) * 0.06;
    else if (clip === 'talk') speak = 0.06 + 0.62 * Math.abs(Math.sin(time * 10) * Math.cos(time * 3.8));
    else if (clip === 'sing') speak = Math.min(1, 1.15 * singing(time, state.tune).jaw);
    else speak = 0.54 * attack;
  }
  const blink = face === 'closed' || (automatic && clip === 'ko') ? 1 : closing * closing * (3 - 2 * closing);
  return { blink, speak, focus: Number(focus) };
}

function shapeFace(part, value, irisHeight, [aside, up]) {
  const { data, shaped } = part, now = data.material === 'eye' ? `${value} ${aside} ${up}` : value;
  if (now === part.lastValue) return;
  part.lastValue = now;
  for (let i = 0; i < data.position.length; i++) shaped.position[i] = data.position[i] + value * data.delta[i];
  // A closing lid covers a stationary iris. Slide its V coordinate by the lid's displacement.
  if (data.material === 'eye') {
    const uv = part.mesh.geometry.attributes.uv;
    // (Looking aside, or up, the iris goes over the eye by as much of its own width.)
    for (let i = 1, j = 1; i < uv.array.length; i += 2, j += 3) {
      uv.array[i - 1] = data.uv[i - 1] - aside * IRIS_WIDE;
      uv.array[i] = data.uv[i] - (value * data.delta[j] * (data.iris ?? 1)) / irisHeight + up * IRIS_WIDE;
    }
    uv.needsUpdate = true;
  }
}

const AMBER = [1, 0.58, 0.052];
// How much of the eyes' map the iris is across, and looking straight ahead.
const IRIS_WIDE = 0.65, AHEAD = Object.freeze([0, 0]);
// How many times a second a pencil drawing of him is drawn again.
const BOIL = 6;
// How much heavier his outline is drawn in pencil (or in the manga's ink) than in the cel's ink.
const PENCIL_LINE = 1.4;
// How much finer it is in the noir drawing.
const NOIR_LINE = 0.72;
/**
 * The surfaces the arms are kept out of, and measured off (the skin first: its middle is the body's): the skin, the gi
 * and what is under it, the sash wound round, the trousers; the arms' own sleeves, bands and hands.
 */
const SURFACES = ['body', 'hands', 'gi', 'lapel', 'collar', 'undershirt', 'base layer', 'shoulder rolls', 'sleeve binding', 'wrapL', 'wrapR', 'belt', 'sash tucks', 'pants', 'track jacket', 'track sleeves', 'track bands', 'track pants', 'overshirt', 'hood', 'muff pocket', 'under sleeves', 'stage jacket', 'stage lapels', 'stage belt', 'stage skirt'];

/** What the figures can wear: the training gi, or a track suit, or an angler's sweatshirt and trousers, or what a band wears on a stage (a tee, a biker jacket, a skirt), or a plain T-shirt and jeans for the street, cut to them (shonen/tracksuit.js). */
export const SHONEN_UNIFORMS = Object.freeze(['gi', 'tracksuit', 'angler', 'tee', 'biker', 'skirt', 'street']);
const OWN_SHAPE = Object.freeze(Object.fromEntries(Object.keys(SHONEN_SHAPE).map((k) => [k, 1])));
const OWN_FACE = Object.freeze({ shape: 'own', nose: 'own', ears: 'own', ...Object.fromEntries(SHONEN_FACE.map((k) => [k, 0])) });
const STANDARD = Object.freeze({
  face: Object.freeze({ shape: SHONEN_FACES, nose: SHONEN_NOSES, ears: SHONEN_EARS }),
  hair: SHONEN_HAIRSTYLES, builds: SHONEN_BUILDS, outfits: SHONEN_OUTFITS, uniforms: SHONEN_UNIFORMS, shoes: SHONEN_SHOES,
});
/** The name his own hair goes by, among the `hairstyles` he is given. */
const OWN_HAIR = 'own';
/** What `setTones` can fill (by its color's name): all but the eyes, the brows and the lines, which are drawn. */
const TONED = Object.keys(COLORS).filter((k) => !['iris', 'irisR', 'brows', 'line'].includes(k));
const toSRGB = (c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));

/**
 * His eyes' texture (by the eye's UV, a disc seen from the front, its middle at 0.5, 0.5): the white, a dark ring
 * round the iris, the iris amber (bright low, dark under the lid's shadow above), the pupil, two highlights high
 * on the side the light comes from. A `flat` one is how the darker films draw them: duller, the iris let into the shade of the lid,
 * a small pupil, no light in it at all.
 */
export function irisTexels(size = 512, bright = AMBER, { flat = false } = {}) {
  const data = new Uint8Array(size * size * 4);
  const dark = bright.map((v) => 0.14 * v * v + 0.005);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = 1 - (y + 0.5) / size;
      // (Measured a little short up and down: the iris an upright oval, as anime draws it, filling the eye's height.)
      const du = u - 0.5, dv = 0.5 - v, r = Math.hypot(du, dv * 0.86);
      let c;
      if (flat) {
        const angle = Math.atan2(dv, du), t = Math.max(0, Math.min(1, 0.50 - dv * 2.6 + 0.10 * Math.sin(23 * angle) * Math.sin(41 * angle + r * 25)));
        if (r < 0.088) c = [0.004, 0.006, 0.005];
        else if (r < 0.325) c = bright.map((b, i) => (b + (dark[i] * 1.6 - b) * t) * (r > 0.283 ? 0.16 : r < 0.125 ? 0.5 : 1));
        else c = [0.80, 0.79, 0.70];
      } else if (r < 0.133) c = [0.006, 0.004, 0.012];
      else if (r < 0.292) {
        const angle = Math.atan2(dv, du);
        const rays = Math.sin(35 * angle + r * 19) * Math.sin(57 * angle);
        const t = Math.max(0, Math.min(1, 0.57 - dv * 2.85 - 0.08 * rays));
        const shine = Math.max(0, dv * 4.5) * Math.exp(-(((r - 0.233) / 0.034) ** 2));
        c = bright.map((b, i) => Math.min(1, b + (dark[i] - b) * t + shine * [0.22, 0.25, 0.10][i]));
        if (r < 0.164) c = c.map((a) => a * 0.45);
      } else if (r < 0.325) c = [0.01, 0.005, 0.012];
      else c = dv < -0.213 + 0.36 * du * du ? [0.68, 0.64, 0.71] : [1, 0.98, 0.93];
      if (!flat && (Math.hypot(u - 0.355, v - 0.63) < 0.060 || Math.hypot(u - 0.68, v - 0.38) < 0.034
          || Math.hypot(u - 0.433, v - 0.68) < 0.018)) c = [1, 1, 1];
      const o = (y * size + x) * 4;
      data[o] = toSRGB(c[0]); data[o + 1] = toSRGB(c[1]); data[o + 2] = toSRGB(c[2]); data[o + 3] = 255;
    }
  }
  return { data, width: size, height: size };
}

function irisMap(GFX, bright, gaze) {
  const iris = irisTexels(512, bright, gaze);
  const map = new GFX.DataTexture(iris.data, iris.width, iris.height);
  map.colorSpace = GFX.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

function materials(GFX, palette, bright, gaze) {
  const out = {}, map = irisMap(GFX, bright, gaze);
  for (const [key, c] of Object.entries(palette)) {
    if (!c.shade) {
      out[key] = new GFX.MeshBasicMaterial({ color: new GFX.Color(...c.lit) });
      continue;
    }
    const side = GFX.FrontSide;
    const m = new GFX.MeshStandardMaterial({ color: new GFX.Color(...c.lit), roughness: 1, metalness: 0, map: baseSurface(key) === 'eye' ? map : null, side });
    Object.assign(m, { toon: true, toonThreshold: key === 'gi' || key === 'pants' ? 0.32 : 0.08, toonSoft: 0.025 });
    m.toonShade.setRGB(...c.shade);
    m.toonRim.setRGB(...(c.rim ?? [0, 0, 0]));
    m.name = `shonen ${key}`;
    out[key] = m;
  }
  out.line = new GFX.MeshBasicMaterial({ color: new GFX.Color(...palette.ink.lit), side: GFX.BackSide });
  out.line.name = 'shonen ink line';
  return out;
}

/**
 * The shonen fighter. `outline` scales his ink lines (0 for none). Returns { group, skeleton, parts, pose(state),
 * setStyle(style), style, hold(weapon, { hand }), release(hand), held(hand) }: `pose` takes the human's states (clip,
 * t, time, from/mix to crossfade; stance, attack), and `style` his fighting style for them (stance, attack, dance,
 * bow) and `hands` (a SHONEN_HANDS key) to hold his hands so whatever the clip. A weapon (anything with a
 * `gripBounds`, as weapons/ builds them) is held in his fist; one made for two hands takes both in the swings and
 * the two-handed stances (kendo, hasso, jodan), as the human wields it. `figure` is who is drawn: his data
 * (shonen/data.js, the default) or another figure's built by the same pipeline, as his female counterpart's
 * (shonen/heroine.js, made by scripts/shonen/export.py --figure heroine), with his bone names at her own joints:
 *
 *     const heroine = createShonen(GFX, { figure: await import('./people/shonen/heroine.js') });
 *
 * `design` is what is changed of the figure (`customize`): its colors, proportions, pieces and tones (shonen/customize.js).
 * `hairstyles` are other figures' hair it can wear, by name (`{ heroine: HEROINE }`, the same modules `figure` takes):
 * `setLook({ hairstyle: 'heroine' })` grows it on this one's head. Its built-in cuts are in choices.hair.
 *
 * `drawing` is how the figure is drawn (one of SHONEN_DRAWINGS; `setDrawing` changes it). A figure's data may name
 * itself (NAME), say how it is drawn unless asked (DRAWING: Model XX, shonen/model_xx.js, is drawn as manga) and give
 * colors of its own (PALETTE, over SHONEN_PALETTE's, and IRIS), and what it has on unless told otherwise (OUTFIT: its `uniform`, its
 * `shoes`, its `gear` and its `piercings`), which its `design` counts as unchanged, and `resetDesign` puts back. `anchored` lays a pencil drawing's paper on him, not on the screen.
 */
export function createShonen(GFX, { outline = 1, look = {}, design = {}, hairstyles = {}, figure = HERO, drawing = figure.DRAWING ?? 'cel', anchored = false } = {}) {
  const { BONES, BOUNDS, FINGERS, IRIS_HEIGHT, PARTS } = figure;
  const palette = { ...SHONEN_PALETTE, ...figure.PALETTE };
  // (The surfaces colored apart from those they were modeled in, the same till they are.)
  Object.assign(palette, { brow: palette.brow ?? palette.ink, eyeR: palette.eye, boots: palette.boots ?? palette.midnight, pins: palette.pins ?? palette.ivory });
  const irisColor = figure.IRIS ?? AMBER;
  const OUTFIT = { uniform: SHONEN_UNIFORMS[0], shoes: SHONEN_SHOES[0], gear: [], piercings: {}, close: 0, ...figure.OUTFIT };
  const PIERCED = Object.fromEntries(Object.entries(OUTFIT.piercings).map(([k, v]) => [k, piercingOf(k, v)]));
  const EYES = figure === HERO ? SHONEN_EYES : eyesOf(figure);
  // The traced portraits carry the ordering of the locks on their own cap.
  const traced = !!figure.FRINGE, choices = traced ? ANGST : STANDARD;
  const FACE_STYLES = choices.face;
  let eyes = EYES[0];
  const skeleton = new Skeleton(BONES);
  const group = new GFX.Group();
  group.name = figure.NAME ?? (figure === HERO ? 'shonen' : 'shonen heroine');
  const gaze = { flat: figure.GAZE === 'flat' };
  const mats = materials(GFX, palette, irisColor, gaze);
  const own = (key) => (key === 'iris' || key === 'irisR' ? irisColor : key === 'line' ? palette.ink.lit : palette[COLORS[key]].lit);
  // The colors asked for (linear), and those the figure is drawn in: these, what follows them, and the rest its own.
  const asked = {}, colors = {};
  const hexOf = (c) => '#' + new GFX.Color(...c).getHexString();
  const colorOf = (key) => asked[key] ?? (asked[LINKS[key]?.from] ? linked(LINKS[key], asked[LINKS[key].from]) : null);

  const iris = { eye: irisColor, eyeR: irisColor };
  function paintEyes() {
    const L = colorOf('iris') ?? irisColor, R = colorOf('irisR') ?? L, same = (a, b) => a.every((v, i) => v === b[i]);
    const paint = (key, color) => {
      if (same(iris[key], color)) return;
      const { map } = mats[key];
      map.image.data.set(irisTexels(map.image.width, color, gaze).data);
      map.needsUpdate = true;
      iris[key] = color;
    };
    paint('eye', L);
    // (The two eyes share a map unless they are colored apart.)
    if (same(L, R)) {
      if (mats.eyeR.map !== mats.eye.map) { mats.eyeR.map.dispose(); mats.eyeR.map = mats.eye.map; }
    } else {
      if (mats.eyeR.map === mats.eye.map) { mats.eyeR.map = irisMap(GFX, R, gaze); iris.eyeR = R; }
      paint('eyeR', R);
    }
  }

  /** Puts the colors asked for on, and each figure's own on the rest. */
  function tint(patch) {
    for (const key of Object.keys(COLORS)) {
      if (patch[key] === undefined) continue;
      if (patch[key] === null) delete asked[key];
      else asked[key] = new GFX.Color(patch[key]).toArray();
    }
    for (const [key, surface] of Object.entries(COLORS)) {
      const dye = colorOf(key), color = dye ?? own(key);
      colors[key] = hexOf(color);
      if (key === 'iris' || key === 'irisR') continue;
      mats[surface].color.setRGB(...color);
      if (palette[surface]?.shade) mats[surface].toonShade.setRGB(...(dye ? shadeFor(dye, palette[surface].shade) : palette[surface].shade));
    }
    paintEyes();
    // (The lines drawn on the skin, and its light, are of its color.)
    const skin = asked.skin;
    mats.umber.color.setRGB(...(skin ? linked({ mul: [0.5, 0.3, 0.29] }, skin) : palette.umber.lit));
    mats.light.color.setRGB(...(skin ? linked({ to: [1, 1, 0.92], mix: 0.5 }, skin) : palette.light.lit));
  }

  const parts = [];
  const shape = { ...OWN_SHAPE }, face = { ...OWN_FACE }, off = new Set(), gear = new Set(), tones = {}, pierced = {}, inked = {};
  let patchText = PATCH_TEXT;
  let smoking = 'lips', uniform = SHONEN_UNIFORMS[0], shoes = SHONEN_SHOES[0], hairstyle = OWN_HAIR, ink = outline, shaped = 0, clearance = null, laid = null, drawn = 'cel';
  let joints = FINGERS, irisHeight = IRIS_HEIGHT;
  // (The haircuts have no figure of their own: they are grown on this one's cap.)
  const hairs = { [OWN_HAIR]: figure, ...Object.fromEntries(choices.hair.map((n) => [n, traced ? figure : null])), ...hairstyles };
  const pieces = () => Object.keys(PIECES).filter((k) => PIECES[k].some((n) => /^(track|jean|cloth) |^laces$/.test(n)) || Object.values(hairs).some((f) => f?.PARTS.some((p) => PIECES[k].includes(p.name))));

  /** Makes the meshes of part `data`: the surface, and its ink line. `hair` is the hairstyle it is of, if it is hair. */
  function addPart(data, hair = null) {
    const geometry = new GFX.BufferGeometry();
    const position = new GFX.BufferAttribute(data.position.slice(), 3);
    const normal = new GFX.BufferAttribute(data.normal.slice(), 3);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    if (data.uv) geometry.setAttribute('uv', new GFX.BufferAttribute(data.uv.slice(), 2));
    // (Where it is at rest, for a pencil that draws on him and not on the screen.)
    if (anchored) geometry.setAttribute('color', new GFX.BufferAttribute(data.position.slice(), 3));
    geometry.setIndex(new GFX.BufferAttribute(data.index, 1));
    const surface = surfaceOf(data);
    const mesh = new GFX.Mesh(geometry, mats[surface] ?? mats.gi);
    mesh.name = data.name;
    mesh.castShadow = data.material !== 'skin';
    mesh.receiveShadow = true;
    group.add(mesh);
    // (`rest`: as it was modeled, which `data`, as it is shaped, is worked out from.)
    const rest = { position: data.position.slice(), normal: data.normal.slice(), delta: data.delta?.slice() };
    const part = { name: data.name, mesh, data, rest, surface, hair, position, normal, line: null };
    if (data.delta) part.shaped = { ...data, position: data.position.slice() };
    if (LINE[data.material]) {
      const lg = new GFX.BufferGeometry();
      const lp = new GFX.BufferAttribute(new Float32Array(data.position.length), 3);
      lg.setAttribute('position', lp);
      lg.setIndex(geometry.index);
      const line = new GFX.Mesh(lg, mats.line);
      line.name = `${data.name} line`;
      line.castShadow = false;
      group.add(line);
      // (Drawn to nothing where his forearm comes out of his arm, which would show as a ring round it with his arms bare.)
      part.line = { mesh: line, position: lp, width: 0, base: LINE[data.material], open: data.name === 'hands' ? openEdge(data) : null };
      // (A second pass of the pencil's line, on the same shell: shown only while he is drawn in pencil.)
      const again = new GFX.Mesh(lg, mats.line);
      again.name = `${data.name} line again`;
      again.castShadow = false;
      group.add(again);
      part.line.again = again;
    }
    parts.push(part);
    bound(part);
    return part;
  }
  /**
   * The sphere a part is culled by: one round the whole figure, with room for him to be posed. (Round the part alone, an
   * eye or a brow had no room to move in: it went, at the edge of the view, from a face still seen.)
   */
  function bound(p) {
    const { geometry } = p.mesh, tall = BOUNDS[1][1] * shape.height;
    p.position.array.set(p.data.position);
    geometry.boundingSphere = new GFX.Sphere(new GFX.Vector3(0, tall / 2, 0), tall);
    if (p.line) p.line.mesh.geometry.boundingSphere = geometry.boundingSphere;
  }

  // The cap of hair every hairstyle is grown on (the same mesh on every figure): where another's hair is fitted by it.
  let cap = null;
  // The head as the face is bent on it (shonen/face.js), and how much of each vertex is the head's.
  const frame = headFrame(BONES[skeleton.index.get('eyeL')][2]), headBones = new Set();
  BONES.forEach(([n, parent], b) => { if (n === 'head' || headBones.has(skeleton.index.get(parent))) headBones.add(b); });
  let bend = null;
  function headShare(p) {
    if (p.share !== undefined) return p.share;
    const { skinIndex: I, skinWeight: W, count } = p.data, share = new Float32Array(count);
    let any = false;
    for (let v = 0; v < count; v++) {
      for (let k = 0; k < 4; k++) if (headBones.has(I[v * 4 + k])) share[v] += W[v * 4 + k];
      if (share[v] > 0.999) share[v] = 1;
      any ||= share[v] > 0;
    }
    p.share = any ? share : null;
    return p.share;
  }
  /** The lines nose `style` is drawn with, the first time it is asked for. */
  function drawNose(style) {
    if (parts.some((p) => p.nose === style)) return;
    const body = parts.find((p) => p.name === 'body'), lines = noseLines(style, { ...body.data, ...body.rest }, frame, skeleton.index.get('head'));
    if (!lines) return;
    const part = addPart(lines);
    part.nose = style;
    reshapePart(part, warpNow());
  }
  const warpNow = () => warpOf(BONES, shape);
  /** Another figure's hair, the first time it is put on: grown on this one's head. */
  function growHair(name) {
    if (name === OWN_HAIR || parts.some((p) => p.hair === name)) return;
    const from = hairs[name], warp = warpNow();
    const grown = from ? from.PARTS.filter((p) => HAIR_PARTS.has(p.name)).map((p) => decodePart(p, from.BOUNDS)) : growCut(name, skeleton.index);
    const box = from ? boxOf(grown.find((d) => d.name === 'hair cap')) : HAIR_BOX;
    if (!from) {
      const own = parts.find((p) => p.name === 'hair cap' && p.hair === OWN_HAIR);
      // (Shaved, the cap is all the hair there is, so it is drawn as hair is, with its line.)
      const material = grown.length ? own.data.material : 'hair';
      reshapePart(addPart({ ...own.data, material, position: own.rest.position.slice(), normal: own.rest.normal.slice() }, name), warp);
    }
    for (const d of grown) {
      if (from === figure && figure.FRINGE && choices.hair.includes(name)) styleLocks(d, name, figure.FRINGE, frame);
      else fitTo(d, box, cap);
      reshapePart(addPart(d, name), warp);
    }
  }

  const wornParts = () => parts.filter((p) => (!p.uniform || p.uniform === uniform) && shod(p));
  /** Whether part `p` is of the shoes worn, or of none. */
  const shod = (p) => (p.shoes ? p.shoes === shoes : shoes === SHONEN_SHOES[0] || !OWN_SHOES.has(p.name));
  /** Puts shoes `name` on: made to fit the figure's own the first time. */
  function shoe(name) {
    if (name === shoes) return;
    shoes = name;
    if (name === SHONEN_SHOES[0] || parts.some((p) => p.shoes === name)) return;
    const warp = warpNow();
    for (const data of cobble(asModeled(), name, traced ? skeleton.index : null)) {
      const part = addPart(data);
      part.shoes = name;
      reshapePart(part, warp);
    }
  }
  /** The figure's own parts as they were modeled, in the gi, by name. */
  const asModeled = () => Object.fromEntries(parts.filter((p) => !p.hair && !p.gear && !p.shoes && (!p.uniform || p.uniform === 'gi')).map((p) => [p.name, { ...p.data, ...p.rest, ...(p.skins?.gi ?? {}) }]));
  /** Puts uniform `name` on: the track suit is cut to the figure the first time. */
  function dress(name) {
    if (name === uniform) return;
    uniform = name;
    clearance = laid = null;
    const warp = warpNow();
    if (name === SHONEN_UNIFORMS[0] || parts.some((p) => p.uniform === name)) { fitSkin(warp); return; }
    const cut = cutFor(name);
    for (const data of cut) {
      const part = addPart(data);
      part.uniform = name;
      part.gear = data.gear;
      reshapePart(part, warp);
    }
    if (cut.skin) {
      const body = parts.find((p) => p.name === 'body');
      body.skins = { gi: { position: body.rest.position, normal: body.rest.normal }, ...body.skins, [name]: cut.skin };
    }
    fitSkin(warp);
  }
  /** Puts his skin where the clothes he has on want it: pressed in under a T-shirt's neck, or as it was modeled. */
  function fitSkin(warp) {
    const body = parts.find((p) => p.name === 'body'), skin = body.skins?.[uniform] ?? body.skins?.gi;
    if (!skin || body.rest.position === skin.position) return;
    Object.assign(body.rest, skin);
    reshapePart(body, warp);
  }
  /** The track suit's parts, or the angler's, cut from the figure as it was modeled. */
  function cutFor(name) {
    return cutTracksuit(asModeled(), (n) => BONES[skeleton.index.get(n)][2], (n) => skeleton.index.get(n), {
      crew: name === 'angler', stage: ['tee', 'biker', 'skirt'].includes(name) ? name : null,
      street: STREET_STYLES.includes(name), style: name, traced, close: OUTFIT.close ?? 0,
    });
  }
  /** Makes gear `name` the first time it is put on. (The vest comes with the angler's clothes.) */
  function fetchGear(name) {
    if (name === 'vest' || parts.some((p) => p.gear === name)) return;
    const at = (n) => BONES[skeleton.index.get(n)][2], head = skeleton.index.get('head'), k = at('hips')[1] / 0.925, warp = warpNow();
    const { body } = name === 'cigarette' ? asModeled() : {};
    const made = name === 'cap' ? sewCap(head, patchText) : name === 'glasses' ? grindGlasses(head, at('eyeL'), k)
      : name === 'cigarette' ? [...lightCigarette(head, body, frame, lipLine()), ...['L', 'R'].flatMap((S) => pinchCigarette(S, at, (n) => skeleton.index.get(n), k))]
      : hangWhistle(skeleton.index.get('chest'), at, cutFor('angler').cloth, k);
    for (const data of made) {
      if (name === 'cap') fitTo(data, HAIR_BOX, cap);
      const part = addPart(data);
      part.gear = name;
      part.where = data.where;
      reshapePart(part, warp);
    }
  }
  /** Puts on `made`, parts that are worn as long as they are there, by name `key` (what `dropGear` takes them off by). */
  function putOnSkin(key, made) {
    const warp = warpNow();
    for (const data of made) { const part = addPart(data); part.gear = key; part.worn = true; reshapePart(part, warp); }
  }
  /** Wears `patch` of his piercings: null for a place is his own there, false none. */
  function pierceHim(patch) {
    const head = skeleton.index.get('head');
    for (const [site, v] of Object.entries(patch)) {
      if (v === undefined) continue;
      const next = v === null ? PIERCED[site] ?? null : piercingOf(site, v);
      if (JSON.stringify(next) === JSON.stringify(pierced[site] ?? null)) continue;
      dropGear(`pierced ${site}`);
      if (next) { pierced[site] = next; putOnSkin(`pierced ${site}`, pierce(site, next, head, asModeled().body, frame, lipLine(), browLine())); } else delete pierced[site];
    }
  }
  /** Inks `patch` of his tattoos; `again`, all he has, on the skin his clothes leave bare now. */
  function inkHim(patch, again = false) {
    const at = (n) => BONES[skeleton.index.get(n)][2], todo = new Set(again ? Object.keys(inked) : []);
    for (const [spot, v] of Object.entries(patch)) {
      if (v === undefined) continue;
      const next = tattooOf(spot, v);
      if (JSON.stringify(next) === JSON.stringify(inked[spot] ?? null)) continue;
      if (next) { inked[spot] = next; todo.add(spot); } else { delete inked[spot]; todo.delete(spot); dropGear(`tattoo ${spot}`); }
    }
    if (!todo.size) return;
    const skins = Object.fromEntries(parts.filter((p) => ['body', 'hands', 'bare arms', 'nape'].includes(p.name) && (!p.uniform || p.uniform === uniform)).map((p) => [p.name, { ...p.data, ...p.rest }]));
    for (const spot of todo) {
      dropGear(`tattoo ${spot}`);
      putOnSkin(`tattoo ${spot}`, tattoo(spot, inked[spot], skins, at, (n) => skeleton.index.get(n), frame));
    }
  }
  /** How low and how high his brow is where a piercing goes through it, in his head's frame. */
  function browLine() {
    const { position: P } = parts.find((p) => p.name === 'browL').rest, y = [Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) { const p = frame.into([P[i], P[i + 1], P[i + 2]]); if (Math.abs(p[0] - 0.060) < 0.006) { y[0] = Math.min(y[0], p[1]); y[1] = Math.max(y[1], p[1]); } }
    return y[1] > y[0] ? y : [0.0245, 0.0296];
  }
  /** The middle of the line his lips meet in, in the frame of his face. */
  function lipLine() {
    const { position: P } = parts.find((p) => p.name === 'mouth').rest, y = [Infinity, -Infinity];
    for (let i = 1; i < P.length; i += 3) { y[0] = Math.min(y[0], P[i]); y[1] = Math.max(y[1], P[i]); }
    return frame.into([0, (y[0] + y[1]) / 2, 0]);
  }
  /** Where his cigarette is: 'lips', or the hand ('L' or 'R') it is in, unless he has something else in that. */
  const smokes = () => (smoking !== 'lips' && held[smoking] ? 'lips' : smoking);
  /** Takes gear `name`'s parts away, to be made again (the cap, when its patch is to say something else). */
  function dropGear(name) {
    for (const p of parts.filter((q) => q.gear === name)) {
      group.remove(p.mesh); p.mesh.geometry.dispose();
      if (p.line) { group.remove(p.line.mesh, p.line.again); p.line.mesh.geometry.dispose(); }
      parts.splice(parts.indexOf(p), 1);
    }
  }

  function reshapePart(p, warp) {
    const share = p.hair || !bend ? null : headShare(p);
    const full = p.hair ? fuller(cap, shape.hair) : null, under = p.hair && gear.has('cap') ? tucked(cap) : null;
    const styleHair = under && full ? (q) => under(full(q)) : under ?? full;
    const first = p.hair ? styleHair : share ? (q, some) => bendBy(bend, q, some) : null;
    warpPart(p.rest, p.data, warp, first, share);
    if (traced && p.hair && hairs[p.hair]?.FRINGE?.side === -1 && p.name !== 'hair cap') {
      const eye = put(warp[skeleton.index.get('head')], frame.eye);
      p.draped = drapeHair(p.data, headFrame(eye), skeleton.index);
    }
    if (p.rest.delta) {
      // A face key goes from where the bend puts a point to where it puts the point moved. (All are on the head, which
      // grows whole.)
      const { position: P, delta: D } = p.rest, out = p.data.delta, k = shape.head * shape.height;
      for (let i = 0; i < D.length; i += 3) {
        const a = [P[i], P[i + 1], P[i + 2]], b = [a[0] + D[i], a[1] + D[i + 1], a[2] + D[i + 2]];
        const from = share ? bend(a) : a, to = share ? bend(b) : b;
        for (let j = 0; j < 3; j++) out[i + j] = share ? (to[j] - from[j]) * k : D[i + j] * k;
      }
    }
    p.lastValue = null;
    bound(p);
  }
  /** Shapes the figure as `shape` and `face` say: its skin and clothes, joints and fingers, and all that is measured off them. */
  function reshape(faceOnly) {
    const features = traced ? angstFace(face) : face;
    bend = bendOf(features, frame);
    irisHeight = IRIS_HEIGHT * shape.head * shape.height * eyeScale(slidersOf(features));
    if (faceOnly) {
      // (The body is as it was: only what is on the head is worked out again.)
      const warp = warpNow();
      for (const p of parts) if (!p.hair && headShare(p)) reshapePart(p, warp);
      return;
    }
    const warp = warpNow(), hand = warp[skeleton.index.get('handL')];
    BONES.forEach(([, , pivot], b) => { skeleton.pivots[b] = put(warp[b], pivot); });
    for (const p of parts) reshapePart(p, warp);
    shaped++;
    joints = Object.fromEntries(Object.entries(FINGERS).map(([k, f]) => [k, { ...f, joints: f.joints.map((j) => put(hand, j)) }]));
    clearance = laid = null;
    for (const h of Object.values(held)) if (h) h.fist = fistRound(joints, wrist(), h.radius);
  }

  /** Shows the parts chosen (the eyes' shape, the hairstyle, the pieces worn), and their lines. */
  function show() {
    const bare = new Set([...off].flatMap((k) => PIECES[k]));
    for (const p of parts) {
      const marks = p.nose ? p.nose === face.nose : !/^nose (plane|glint)$/.test(p.name) || traced || keepsMarks(face.nose);
      const on = marks && (!p.data.eyes || p.data.eyes === eyes) && (!p.hair || p.hair === hairstyle) && (!p.uniform || p.uniform === uniform) && (!p.gear || p.worn || gear.has(p.gear)) && (!p.where || p.where === smokes()) && shod(p) && !bare.has(p.name);
      p.mesh.visible = on;
      if (!p.line) continue;
      p.line.mesh.visible = on && ink > 0;
      p.line.again.visible = on && ink > 0 && drawn !== 'cel';
    }
  }

  const compatible = (d) => traced ? migrateAngst(d, hairs, SHONEN_HAIRSTYLES) : d;
  /** Throws for anything in design `d` this figure has not got, before any of it is put on. */
  function check({ look: l, shape: s, face: f, wear: w, tones: t, gear: g, piercings: j, tattoos: i }) {
    for (const [k, v] of Object.entries(j ?? {})) piercingOf(k, v);
    for (const [k, v] of Object.entries(i ?? {})) tattooOf(k, v);
    for (const [k, v] of Object.entries(g ?? {})) {
      if (k === 'patch' ? v != null && !(Array.isArray(v) && v.length <= 3 && v.every((line) => typeof line === 'string')) : !SHONEN_GEAR.includes(k)) throw new Error(k === 'patch' ? 'shonen: the patch takes up to three lines of text' : `shonen: no gear '${k}' (${SHONEN_GEAR.join(', ')})`);
    }
    if (l?.eyes != null && !EYES.includes(l.eyes)) throw new Error(`shonen: no eye shape '${l.eyes}' (${EYES.join(', ')})`);
    if (l?.hairstyle != null && !Object.hasOwn(hairs, l.hairstyle)) throw new Error(`shonen: no hairstyle '${l.hairstyle}' (${Object.keys(hairs).join(', ')})`);
    if (l?.uniform != null && !choices.uniforms.includes(l.uniform) && !SHONEN_UNIFORMS.includes(l.uniform)) throw new Error(`shonen: no uniform '${l.uniform}' (${choices.uniforms.join(', ')})`);
    if (l?.shoes != null && !choices.shoes.includes(l.shoes) && !SHONEN_SHOES.includes(l.shoes)) throw new Error(`shonen: no shoes '${l.shoes}' (${choices.shoes.join(', ')})`);
    for (const [k, v] of Object.entries(s ?? {})) {
      if (!Object.hasOwn(SHONEN_SHAPE, k)) throw new Error(`shonen: no proportion '${k}' (${Object.keys(SHONEN_SHAPE).join(', ')})`);
      if (v != null && !Number.isFinite(v)) throw new Error(`shonen: ${k} is a number (${v})`);
    }
    for (const [k, v] of Object.entries(f ?? {})) {
      if (!Object.hasOwn(OWN_FACE, k)) throw new Error(`shonen: no '${k}' to a face (${Object.keys(OWN_FACE).join(', ')})`);
      if (v == null) continue;
      if (FACE_STYLES[k] ? !FACE_STYLES[k].includes(v) : !Number.isFinite(v)) throw new Error(`shonen: no face ${k} '${v}' (${FACE_STYLES[k]?.join(', ') ?? 'a number, -1 to 1'})`);
    }
    for (const k of Object.keys(w ?? {})) if (!Object.hasOwn(PIECES, k)) throw new Error(`shonen: no piece '${k}' (${Object.keys(PIECES).join(', ')})`);
    for (const [k, v] of Object.entries(t ?? {})) {
      if (!TONED.includes(k)) throw new Error(`shonen: no tone for '${k}' (${TONED.join(', ')})`);
      if (v != null && !SHONEN_TONES.includes(v)) throw new Error(`shonen: no tone '${v}' (${SHONEN_TONES.join(', ')})`);
    }
  }
  /** Puts on what design `d` says, leaving the rest as it is. */
  function wearDesign({ look: l, shape: s, face: f, wear: w, tones: t, gear: g, piercings: j, tattoos: i, ink: line }) {
    const wore = uniform;
    if (l) {
      eyes = l.eyes ?? (l.eyes === null ? EYES[0] : eyes);
      hairstyle = l.hairstyle ?? (l.hairstyle === null ? OWN_HAIR : hairstyle);
      tint(l);
      growHair(hairstyle);
      dress(l.uniform ?? (l.uniform === null ? OUTFIT.uniform : uniform));
      shoe(l.shoes ?? (l.shoes === null ? OUTFIT.shoes : shoes));
    }
    if (s || f) {
      const before = { ...shape }, was = { ...face };
      for (const [k, v] of Object.entries(f ?? {})) {
        if (v !== undefined) face[k] = v === null ? OWN_FACE[k] : FACE_STYLES[k] ? v : Math.min(1, Math.max(-1, v));
      }
      for (const [k, v] of Object.entries(s ?? {})) {
        if (v === undefined) continue;
        const [least, most] = SHONEN_SHAPE[k];
        shape[k] = Math.min(most, Math.max(least, v ?? 1));
      }
      const resized = Object.keys(shape).some((k) => shape[k] !== before[k]);
      if (resized || Object.keys(face).some((k) => face[k] !== was[k])) reshape(!resized);
      if (!traced) drawNose(face.nose);
    }
    if (g) {
      const capped = gear.has('cap');
      if (g.patch !== undefined) { patchText = g.patch ?? PATCH_TEXT; dropGear('cap'); }
      for (const k of SHONEN_GEAR) if (g[k] ?? (g[k] === null && OUTFIT.gear.includes(k))) gear.add(k); else if (g[k] !== undefined) gear.delete(k);
      if (g.cigarette !== undefined) smoking = g.cigarette === 'L' || g.cigarette === 'R' ? g.cigarette : 'lips';
      for (const k of gear) fetchGear(k);
      if (gear.has('cap') !== capped) { const warp = warpNow(); for (const p of parts) if (p.hair) reshapePart(p, warp); }
    }
    if (j) pierceHim(j);
    if (i || uniform !== wore) inkHim(i ?? {}, uniform !== wore);
    for (const [k, v] of Object.entries(w ?? {})) if (v === false) off.add(k); else if (v !== undefined) off.delete(k);
    for (const [k, v] of Object.entries(t ?? {})) if (v === null) delete tones[k]; else if (v !== undefined) tones[k] = v;
    if (line != null) ink = Math.max(0, line);
    draw(drawn);
  }

  let style = { stance: 'karate' };
  let last = { clip: 'idle', t: 0, time: 0 };
  // How he is drawn, and the pencil's and the manga's materials (each made the first time he is drawn so); `hand` is
  // the one he is drawn with now, if not cel.
  let pencil = null, manga = null, noir = null, hand = null, pixelRatio = 1, air = {};
  // (A pencil's line is heavier than the cel's ink.)
  const heavier = () => (drawn === 'cel' ? 1 : drawn === 'noir' ? NOIR_LINE : PENCIL_LINE);
  // (Black hair needs next to none in the noir drawing: any more would blunt its points.)
  const betweenEyes = () => { const e = skeleton.pivots[skeleton.index.get('eyeL')]; return skeleton.point('head', [0, e[1], e[2]]); };
  const lineWidth = (p) => p.line.base * ink * heavier() * (drawn === 'noir' && p.hair ? 0.4 : 1);
  /** Gives part `p` where it was before he was posed or shaped, which is where the noir drawing looks up its light. */
  function restOf(p) {
    const { geometry } = p.mesh;
    if (!geometry.attributes.color) geometry.setAttribute('color', new GFX.BufferAttribute(p.rest.position.slice(), 3));
  }
  function draw(mode) {
    if (!SHONEN_DRAWINGS.includes(mode)) throw new Error(`shonen: no drawing '${mode}' (${SHONEN_DRAWINGS.join(', ')})`);
    drawn = mode;
    const sketch = mode !== 'cel';
    hand = !sketch ? null : mode === 'manga' ? (manga ??= mangaMaterials(GFX, mats)) : mode === 'noir' ? (noir ??= noirMaterials(GFX, mats).set({ frame })) : (pencil ??= pencilMaterials(GFX, mats, { anchored }).set(air));
    manga?.setTones(tones);
    if (mode === 'noir') for (const p of parts) restOf(p);
    for (const p of parts) {
      const key = p.surface;
      p.mesh.material = sketch ? hand.surface(key) : mats[key] ?? mats.gi;
      if (!p.line) continue;
      const [first, second] = sketch ? hand.lines(key) : [mats.line, mats.line];
      p.line.mesh.material = first;
      p.line.again.material = second;
      p.line.width = lineWidth(p);
    }
    show();
    hand?.set({ combed: figure.COMBED === true && hairs[hairstyle]?.COMBED === true, mono: mode === 'pencil-mono', pixelRatio, boil: Math.floor((last.time ?? 0) * BOIL) });
  }
  const cel = celMaterials(GFX, mats.line), dresser = createDresser(GFX);
  /**
   * What he has with him drawn by the hand that draws him: what he plays in any drawing, with a line round it; a weapon
   * (made to be seen in its own materials beside him) only when he is sketched.
   */
  function drawHeld() {
    const weapons = drawn === 'cel' ? [] : Object.values(held).filter(Boolean).map((h) => ({ object: h.object, lines: false }));
    dresser.draw([...weapons, ...music.objects.map((object) => ({ object, lines: true }))], hand ?? cel, ink * heavier());
  }
  const fromPose = new Float32Array(skeleton.names.length * 9);
  const music = createMusic(GFX, {
    skeleton, root: group, parent: group, art: () => drawn,
    // (His hair lies over a strap, not under it.)
    surfaces: () => parts.filter((p) => p.mesh.visible && !p.hair).map((p) => ({ position: p.data.position, skinIndex: p.data.skinIndex, skinWeight: p.data.skinWeight, index: p.mesh.geometry.index.array, posed: p.position.array, version: shaped })),
  });
  // The pose as it was shown when `freeze` was last called, to crossfade from ({ from: 'frozen' }), and the clip it was of.
  const frozen = { pose: new Float32Array(skeleton.names.length * 9), state: null };
  const keep = (into) => skeleton.pose.forEach((p, b) => { into.set(p.rot, b * 9); into.set(p.move, b * 9 + 3); into.set(p.scale, b * 9 + 6); });
  function freeze() { music.freeze(); keep(frozen.pose); frozen.state = last.from === 'frozen' && (last.mix ?? 1) < 0.5 ? frozen.state : { ...last, from: undefined }; }
  // What each hand holds: { thing, object, y (where up its grip the fist is), second (where a second hand takes
  // it), hands, fist (fistRound's), scale, slant }.
  const held = { L: null, R: null };
  const handOf = { L: skeleton.index.get('handL'), R: skeleton.index.get('handR') };
  /** Whether hand `S` has something to fight with in it (a shield leaves him as he fights without one). */
  const wields = (S) => Boolean(held[S] && !held[S].strapped);
  let keeper = null;
  const wrist = () => skeleton.pivots[handOf.L];
  const styleOf = (s) => ({ ...style, ...(s.attack ? { attack: s.attack } : {}), ...(s.stance ? { stance: s.stance } : {}) });

  /** The clip `state` names, posed; `mix` of the way on from the clip in `state.from`, if it has one. */
  function move(state) {
    const mix = state.from ? Math.min(1, Math.max(0, state.mix ?? 1)) : 1;
    // Only a weapon in his hand puts him in a fighting stance with it; one made for two hands is swung with both.
    const armed = wields('R') && wields('L') ? 'both' : wields('R') ? 'R' : wields('L') ? 'L' : null;
    const both = armed === 'R' || armed === 'L' ? held[armed].hands === 'two-handed' : false;
    const { lap, thigh } = laid ??= lapOf(wornParts(), skeleton);
    const styled = (s) => ({ ...styleOf(s), ...(armed ? { armed, both } : {}), heavy: style.heavy ?? 0, lap, thigh });
    const still = state.from === 'frozen' && frozen.state;
    if (mix < 1 && still) fromPose.set(frozen.pose);
    else if (mix < 1 && typeof state.from === 'object') {
      moveHuman(skeleton, state.from, styled(state.from));
      keep(fromPose);
      skeleton.reset();
    }
    moveHuman(skeleton, state, styled(state));
    if (mix >= 1 || !(still || typeof state.from === 'object')) return;
    blendPose(skeleton, fromPose, mix);
  }

  /**
   * How much the other hand takes the weapon in hand `side` too, in `state`: in the stances made with both hands,
   * and in every swing of a weapon made for two (on as the swing starts, off as it ends).
   */
  function twoHanded(state, side) {
    const other = side === 'R' ? 'L' : 'R';
    if (!wields(side) || held[other]) return 0;
    const o = styleOf(state);
    if ((state.clip === 'stance' || state.clip === 'attack') && stanceTakesBoth(state, o)) return 1;
    if (state.clip !== 'attack') return 0;
    const swing = WEAPON_SWINGS.has(o.attack) || UNARMED.has(o.attack) ? o.attack : 'slash';
    if (!(swing === 'chop' || (WEAPON_SWINGS.has(swing) && held[side].hands === 'two-handed'))) return 0;
    const t = state.t ?? 0;
    return Math.min(1, Math.max(0, (t - 0.04) / 0.12)) * Math.min(1, Math.max(0, (0.88 - t) / 0.12));
  }

  /** Where the thing in hand `S` is (3×4, its own frame to his), the hand as it is posed now. */
  const heldMatrix = (S) => {
    const h = held[S];
    if (h.place) return h.place;
    const M = compose(boneMatrix(skeleton, handOf[S]), heldRest(h.fist, S, h.y, h.scale, h.slant));
    return h.turned ? compose(M, h.turned) : M;
  };

  /**
   * Hand `S` closed round a grip at `at` (in his group's space) running `along`, its knuckles leading `out`; `radius` thick,
   * `slant` across the palm. With `place` (3×4), what that hand holds is put there, and the hand goes to it. With `ease`, how it is
   * turned about the grip (and `slant`) are only where to start from: the hand takes it however leaves the wrist easiest
   * (grip.js, easeWrist); `ease: 'loose'` for something small enough to lie any way in the fingers. Gives the hand's shape.
   */
  function takeGrip(S, { at, along, out, radius = 0.012, slant = 0, place = null, amount = 1, ease = false }) {
    const y = unitOf(along), d = out[0] * y[0] + out[1] * y[1] + out[2] * y[2], x = unitOf([0, 1, 2].map((i) => out[i] - d * y[i])), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    const h = held[S], fist = h ? h.fist : (fists[radius] ??= { shaped: -1 }).shaped === shaped ? fists[radius].fist : (fists[radius] = { shaped, fist: fistRound(joints, wrist(), radius) }).fist;
    const make = (roll, sl) => {
      let [X, Z] = [x, z];
      if (roll) { const c = Math.cos(roll), q = Math.sin(roll); [X, Z] = [X.map((v, i) => v * c + Z[i] * q), Z.map((v, i) => v * c - X[i] * q)]; }
      return compose([X[0], y[0], Z[0], at[0], X[1], y[1], Z[1], at[1], X[2], y[2], Z[2], at[2]], invert(heldRest(fist, S, 0, [1, 1, 1], sl)));
    };
    if (ease === 'loose') { const { target, swivel } = pinchWrist(skeleton, S, fist, at, { inside: insideHim }); reachHand(skeleton, S, target, amount, swivel); return wrapShape(joints, fist, slant, { over: true }); }
    const way = ease ? easeWrist(skeleton, S, make, { slant, inside: insideHim }) : { roll: 0, slant, swivel: 0 };
    reachHand(skeleton, S, make(way.roll, way.slant), amount, way.swivel);
    if (h && place) h.place = place;
    return wrapShape(joints, fist, way.slant, { over: !!ease });
  }
  const fists = {};

  /** The state the pose is crossfading from: a clip's, or the one that was frozen. */
  const cameFrom = (state) => (state.from === 'frozen' ? frozen.state : typeof state.from === 'object' ? state.from : null);

  /** What his arms (and what he holds) are kept out of, as he is shaped and dressed. */
  const measureHim = () => (clearance ??= measure(SURFACES.map((n) => wornParts().find((p) => p.name === n)?.data).filter(Boolean), skeleton.names, skeleton.pivots, shape.height, { fingers: true, fingerRoom: 0.012, toNeck: true, shins: true }));
  /** How far a ball at `p`, `r` in radius, is inside him, as he stands. */
  const insideHim = (p, r = 0) => inBody(skeleton, measureHim(), p, r);

  /** Keeps his stride as his speed changes. */
  const pace = pacer();
  function pose(given = {}) {
    const state = pace(given);
    last = state;
    skeleton.reset();
    move(state);
    // (What is asked of him over and above the clip: bones turned further, by name, and all of him moved.)
    for (const [bone, by] of Object.entries(state.turns ?? {})) { const { rot } = skeleton.bone(bone); for (let a = 0; a < 3; a++) rot[a] += by[a] ?? 0; }
    if (state.shift) { const { move: at } = skeleton.bone('hips'); for (let a = 0; a < 3; a++) at[a] += state.shift[a]; }
    for (const h of Object.values(held)) if (h) h.place = null;
    // A grip turns across the palm as far as a clip bends the wrist past what a wrist does (as the human's).
    for (const S of ['L', 'R']) {
      const h = held[S];
      if (!h || h.strapped) continue;
      const rot = skeleton.bone(`hand${S}`).rot;
      h.slant = Math.min(WRIST.diagonal, Math.max(0, rot[0] - WRIST.ulnar * 0.5));
      rot[0] -= h.slant;
    }
    // The other hand on the grip of a weapon made for two (part way, crossfading in or out of a move that takes it).
    const holder = wields('R') && !held.L ? 'R' : wields('L') && !held.R ? 'L' : null;
    const mix = state.from ? Math.min(1, Math.max(0, state.mix ?? 1)) : 1;
    const grip = !holder ? 0 : twoHanded(state, holder) * mix + (mix < 1 && cameFrom(state) ? twoHanded(cameFrom(state), holder) * (1 - mix) : 0);
    skeleton.compute();
    measureHim();
    if (keeper?.body !== clearance) keeper = createKeeper(skeleton, clearance);
    keeper.next();
    if (grip > 0) {
      const h = held[holder], O = holder === 'R' ? 'L' : 'R';
      // The holding hand brought in front of him first, the grip's middle (between the fists) over his breastbone.
      // (In a stance, the blade straight ahead of him too: a swing goes where the swing takes it.)
      const W = heldMatrix(holder), mid = applyMatrix(W, [0, (h.y + h.second) / 2, 0]);
      const heading = state.clip === 'stance' ? unitOf([W[1], W[5], W[9]]) : null;
      centerOn(skeleton, holder, mid, heading, grip);
      // (Clear of him, and in the other's reach.)
      keeper.both(holder, { points: h.points, at: [0, h.second, 0], middle: [0, (h.y + h.second) / 2, 0], room: 0.045, matrix: () => heldMatrix(holder), amount: grip });
      // The second hand's matrix that puts its fist round the grip at `second`: the weapon where the first has it.
      const target = compose(heldMatrix(holder), invert(heldRest(h.fist, O, h.second, h.scale)));
      reachHand(skeleton, O, target, grip);
    }
    // Hands put where they are told to be: closed on a grip, or on what they hold wherever it has been put.
    const grips = (typeof state.grips === 'function' ? state.grips((bone, p) => skeleton.point(bone, p), insideHim) : state.grips) ?? {};
    const closed = {};
    for (const S of ['R', 'L']) if (grips[S]) closed[S] = takeGrip(S, grips[S]);
    const fighting = state.clip === 'stance' || state.clip === 'attack';
    // Kneeling, the hands are laid flat on his thighs, or on the floor in the kneeling bow (and dancing on them, on the floor).
    const kneeling = state.clip === 'stance' ? !!STANCE_DATA[state.stance ?? style.stance]?.kneeling
      : state.clip === 'bow' && !!BOWS[state.bow ?? style.bow]?.kneeling || onHands(state, style);
    for (const S of ['L', 'R']) {
      const O = S === 'R' ? 'L' : 'R';
      const shape = closed[S] ? closed[S] : held[S] ? wrapShape(joints, held[S].fist, held[S].slant)
        : held[O] && grip > 0.5 ? wrapShape(joints, held[O].fist) : gear.has('cigarette') && smokes() === S ? 'smoke' : style.hands ?? (kneeling ? 'flat' : fighting ? 'fist' : 'relaxed');
      curlFingers(skeleton, joints, shape, S);
    }
    // (A pose set by hand, over the clip's: `posed` turns his bones as it likes, and says how each hand is held.)
    if (state.posed) { const shapes = state.posed(skeleton) ?? {}; for (const S of ['L', 'R']) if (shapes[S]) curlFingers(skeleton, joints, shapes[S], S); }
    skeleton.compute();
    // The arms kept out of the body and what is worn on it (clearance.js, as the human's are): one that would pass
    // into it is swung out from the shoulder just enough, eased in so it never jolts. (Not those on a grip held in
    // both hands: they are where the grip has them.)
    measureHim();
    // (Nor those laid on his thighs or on the floor, kneeling: they are put down on him, or it, as they should be.)
    const clearing = grip > 0 || kneeling || state.posed ? [] : ['L', 'R'].filter((S) => !closed[S]);
    const was = armDepth(skeleton, clearance), clip = clearing.map((S) => skeleton.bone(`arm${S}`).rot.slice());
    if (clearing.length && clearArms(skeleton, clearance, skeleton.pivots, clearing)) {
      skeleton.compute();
      // (Again after the shoulder's turn has carried the rest of the arm: a bent elbow can still meet a lapel.)
      for (let pass = 0; pass < 3; pass++) {
        const deep = armDepth(skeleton, clearance), inside = clearing.filter((S) => deep[S] > 0.002);
        if (!inside.length || !clearArms(skeleton, clearance, skeleton.pivots, inside, 0.16)) break;
        skeleton.compute();
      }
      // An arm the turn could not clear, and left further in (arms folded across the chest, the hands swung into
      // it), goes back to where the clip has it.
      const now = armDepth(skeleton, clearance);
      let back = false;
      clearing.forEach((S, i) => {
        if (now[S] <= was[S] + 0.01) return;
        skeleton.bone(`arm${S}`).rot.splice(0, 3, ...clip[i]);
        back = true;
      });
      if (back) skeleton.compute();
    }
    // A shield on his forearm is held up or at his side; that, his hands and whatever is in them are kept out of him.
    for (const S of ['L', 'R']) if (held[S]?.strapped && !closed[S]) guardArm(skeleton, joints, S, shieldUp(state, cameFrom(state), mix));
    if (grip > 0) {
      const O = holder === 'R' ? 'L' : 'R';
      if (grip < 0.98 && keeper.handDepth(O) > 0) { keeper.hand(O); skeleton.compute(); }
      for (const S of ['L', 'R']) keeper.elbow(S);
    } else keeper.clear(clearing.filter((S) => !held[S]?.strapped), Object.fromEntries(['L', 'R'].filter((S) => held[S] && !closed[S]).map((S) => [S, { points: held[S].points, strapped: held[S].strapped, matrix: () => heldMatrix(S), aside: () => holdAside(skeleton, joints, S) }])));
    // What he wears on a strap, laid against him as he stands now, and his hands on it.
    music.pose({ ...state, dance: state.dance ?? style.dance }, held);
    for (const S of ['L', 'R']) {
      const h = held[S];
      if (!h) continue;
      const M = heldMatrix(S);
      h.object.matrix.set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1);
      h.object.matrixWorldNeedsUpdate = true;
    }
    const keys = expression(state, style);
    if (mix < 1 && cameFrom(state)) {
      const previous = expression(cameFrom(state), style);
      for (const key of Object.keys(keys)) keys[key] = previous[key] * (1 - mix) + keys[key] * mix;
    }
    Object.assign(keys, state.keys);
    for (const p of parts) {
      if (!p.mesh.visible) continue;
      const P = p.position.array, N = p.normal.array;
      if (p.shaped) shapeFace(p, keys[p.data.shape], irisHeight, state.gaze ?? style.gaze ?? AHEAD);
      skinDual(p.shaped ?? p.draped ?? p.data, skeleton, P, N);
      p.position.needsUpdate = p.normal.needsUpdate = true;
      if (!p.line) continue;
      const L = p.line.position.array, w = p.line.width, { open } = p.line;
      for (let i = 0; i < P.length; i++) L[i] = P[i] + N[i] * w;
      if (open) for (const v of open) for (let j = v * 3; j < v * 3 + 3; j++) L[j] = P[j];
      p.line.position.needsUpdate = true;
    }
    // A sketch is drawn again a few times a second (it boils, as a hand-drawn film's lines do).
    hand?.set({ boil: Math.floor((state.time ?? 0) * BOIL), ...(drawn === 'noir' ? { head: boneMatrix(skeleton, skeleton.index.get('head')), at: betweenEyes() } : {}) });
    music.lay();
    drawHeld();
  }

  /** Puts on an instrument (from instruments/), on its strap, his hands on it. */
  function putOn(thing) {
    if (!isInstrument(thing)) throw new Error('shonen: putOn takes an instrument (from madness-engine/instruments)');
    remove(music.thing);
    getUp();
    music.put(thing);
    pose(last);
    return api;
  }

  /** Takes off the instrument he wears, by its name or itself. */
  function remove(what) {
    if (!music.is(what)) return api;
    music.take();
    pose(last);
    return api;
  }

  /** Sits him down at a drum kit (from instruments/), a stick in each hand, or in a truck (vehicles/semi.js) or one of its `seats`, until he gets up. */
  function sitAt(kit) {
    if (!isSeat(kit)) throw new Error('shonen: sitAt takes a drum kit (from madness-engine/instruments) or a truck with a cabin (from madness-engine/vehicles)');
    remove(music.thing);
    getUp();
    leaveMic();
    music.sit(kit, () => pose(last));
    pose(last);
    return api;
  }

  /** Gets him up from the kit, back to where he was. */
  function getUp() {
    if (!music.kit) return api;
    music.up();
    pose(last);
    return api;
  }

  /** Puts him on a motorcycle (from vehicles/motorcycles.js), his hands on its bars and his feet up, until he gets off. */
  function ride(bike) {
    if (!isMotorcycle(bike)) throw new Error('shonen: ride takes a motorcycle (from madness-engine/vehicles/motorcycles)');
    remove(music.thing);
    getUp();
    leaveMic();
    music.ride(bike, () => pose(last));
    pose(last);
    return api;
  }
  /** Gets him off it, back to where he was. */
  function getOff() {
    if (!music.bike) return api;
    music.off();
    pose(last);
    return api;
  }

  /** Takes a loose microphone (from instruments/) in his `hand`, or steps up to one on a stand, which is set to his mouth. */
  function singAt(mic, { hand: S } = {}) {
    if (!isMicrophone(mic)) throw new Error('shonen: singAt takes a microphone (from madness-engine/instruments)');
    getUp();
    leaveMic();
    music.sing(mic, { hand: S, left: () => pose(last) });
    pose(last);
    return api;
  }
  /** Puts it down, or steps away from it. */
  function leaveMic() {
    if (!music.microphone) return api;
    music.hush();
    pose(last);
    return api;
  }

  /** Puts down what hand `S` holds (nothing is posed again). */
  function letGo(S) {
    const h = held[S];
    if (!h) return;
    group.remove(h.object);
    h.object.matrixAutoUpdate = true;
    held[S] = null;
    if (gear.has('cigarette')) show();
  }

  /**
   * Takes weapon `thing` (anything weapons/ builds: its `gripBounds` say where its grip is) in hand `hand` ('R' or
   * 'L'), by its grip just under its guard, his fingers closed round it as thick as it is. One made for two hands
   * (its `handling`) takes the other hand too, in the moves that call for it: what that hand held is put down. A shield
   * (weapons/shield.js) goes on that forearm, by its straps.
   */
  function hold(thing, { hand = 'R' } = {}) {
    const S = hand === 'L' || hand === 'left' ? 'L' : 'R', O = S === 'R' ? 'L' : 'R';
    const object = thing.group ?? thing;
    const bounds = thing.gripBounds;
    if (!bounds && !hasStraps(thing)) throw new Error('shonen: hold takes a weapon (something with gripBounds) or a shield');
    letGo(S);
    if (!bounds) {
      object.matrixAutoUpdate = false;
      group.add(object);
      held[S] = { thing, object, y: 0, second: 0, hands: 'one-handed', fist: fistRound(joints, wrist(), STRAP), radius: STRAP, scale: object.scale.toArray(), slant: 0, strapped: true, turned: strapPlace(thing, S), points: shieldPoints(GFX, object) };
      if (gear.has('cigarette')) show();
      pose(last);
      return api;
    }
    const hands = thing.handling?.hands ?? 'one-handed';
    if (held[O] && (hands === 'two-handed' || held[O].hands === 'two-handed')) letGo(O);
    const y = Math.max((bounds.bottom + bounds.top) / 2, bounds.top - 0.05);
    const gap = typeof thing.secondGrip === 'number' ? thing.secondGrip : SECOND_GRIP;
    const radius = gripRadius(GFX, object, bounds), fist = fistRound(joints, wrist(), radius);
    object.matrixAutoUpdate = false;
    group.add(object);
    held[S] = { thing, object, y, second: Math.max(bounds.bottom + 0.035, y - gap), hands, fist, radius, scale: [object.scale.x, object.scale.y, object.scale.z], slant: 0, points: pointsOf(GFX, object, { skip: (p) => Math.hypot(p[0], p[1] - y, p[2]) < 0.08 }) };
    // (A cigarette in that hand goes to his lips.)
    if (gear.has('cigarette')) show();
    pose(last);
    return api;
  }

  for (const p of PARTS) {
    const data = decodePart(p, BOUNDS);
    if (p.name === 'hands') mendCuffs(data, data.index, BONES[skeleton.index.get('foreL')][2], BONES[handOf.L][2]);
    const part = addPart(data, HAIR_PARTS.has(p.name) ? OWN_HAIR : null);
    if (GI_PARTS.has(p.name)) part.uniform = 'gi';
  }
  const size = BONES[skeleton.index.get('hips')][2][1] / 0.925, neckAt = BONES[skeleton.index.get('neck')][2];
  const modeled = Object.fromEntries(parts.map((p) => [p.name, p.data]));
  for (const data of foldCollar(modeled, neckAt, size)) addPart(data).uniform = 'gi';
  sinkShoulders(modeled.body, neckAt, size, skeleton.index.get('chest'));
  cap = boxOf(parts.find((p) => p.name === 'hair cap').rest);
  const start = compatible({ ...design, look: { ...design.look, ...look } });
  check(start);
  reshape();
  wearDesign({ look: { uniform: start.look.uniform ?? OUTFIT.uniform, shoes: start.look.shoes ?? OUTFIT.shoes }, gear: Object.fromEntries(OUTFIT.gear.map((k) => [k, true])), piercings: PIERCED });
  wearDesign(start);
  if (drawing !== 'cel') draw(drawing);
  pose({ clip: 'idle', t: 0, time: 0 });
  const api = {
    group, skeleton, parts, pose, hold,
    /** Puts on an instrument (from instruments/), on its strap, his hands on it; `remove` takes it off. (`wear` is his clothes.) */
    putOn, remove,
    /** The instrument he wears on a strap, or null. */
    get instrument() { return music.thing; },
    /** Sits down at a drum kit (from instruments/) and gets up again; `kit` is the one he is at, or null. */
    sitAt, getUp, ride, getOff,
    get riding() { return music.bike; },
    get kit() { return music.kit; },
    /** The microphone he sings into, or null. */
    get microphone() { return music.microphone; },
    singAt,
    leaveMic,
    /**
     * Keeps the pose as it is shown now, to crossfade from (`pose({ ...state, from: 'frozen', mix })`), as the human's
     * does: a move that cuts in on another, even half way through a crossfade, never snaps.
     */
    freeze,
    /** Where point `p` of bone `bone` (at rest) is as he is posed, in his group's space. */
    point: (bone, p) => skeleton.point(bone, p),
    /** The shapes the figure's eyes can take (as SHONEN_EYES, for his), its default first. */
    eyes: EYES,
    /** Presets for this figure's face, hair, builds and clothes. */
    choices,
    /** Puts down what hand `hand` holds ('R' or 'L'; both, if none is named). */
    release(hand = null) {
      for (const S of hand ? [hand === 'L' || hand === 'left' ? 'L' : 'R'] : ['L', 'R']) letGo(S);
      pose(last);
      return api;
    },
    /** What hand `hand` holds ('R' or 'L'), or null. */
    held(hand = 'R') { return held[hand === 'L' || hand === 'left' ? 'L' : 'R']?.thing ?? null; },
    /** The hairstyles he can wear: his `own`, the cuts in choices.hair, and those he was given (`hairstyles`). */
    get hairstyles() { return Object.keys(hairs); },
    /** Gives him figure `from`'s hair (its data, as `hairstyles` takes it) to wear by `name`. */
    addHairstyle(name, from) {
      if (Object.hasOwn(hairs, name)) return api;
      hairs[name] = from;
      return api;
    },
    /** The pieces he has that can be left off (`setWear`). */
    get pieces() { return pieces(); },
    /** His colors (sRGB hex), `eyes`, the shape of his eyes, `hairstyle`, `uniform` and `shoes`. */
    get look() { return { ...colors, eyes, hairstyle, uniform, shoes }; },
    /** Changes any of `look`; a color given as null goes back to his own, or to following the one it follows. */
    setLook(patch) { return api.customize({ look: patch }); },
    /** His proportions, each a share of his own (SHONEN_SHAPE has how far each goes; past that, it is kept to it). */
    get shape() { return { ...shape }; },
    setShape(patch) { return api.customize({ shape: patch }); },
    /** His face: its `shape`, `nose`, `ears` (choices.face), and SHONEN_FACE's sliders, -1 to 1. */
    get face() { return { ...face }; },
    setFace(patch) { return api.customize({ face: patch }); },
    /** What he has on of his `pieces`: { crest: true, tails: false, ... }. */
    get wear() { return Object.fromEntries(pieces().map((k) => [k, !off.has(k)])); },
    setWear(patch) { return api.customize({ wear: patch }); },
    /** What he has on of SHONEN_GEAR (none of it to begin with, but for a figure whose OUTFIT has some): { cap: true, glasses: true, ... }; and `patch`, the lines of text on the cap's. */
    get gear() { return { ...Object.fromEntries(SHONEN_GEAR.map((k) => [k, k === 'cigarette' && gear.has(k) && smoking !== 'lips' ? smoking : gear.has(k)])), patch: [...patchText] }; },
    setGear(patch) { return api.customize({ gear: patch }); },
    /** His piercings, by where they are (SHONEN_PIERCINGS): { browL: { type: 'barbell', size: 1 }, ... }. A patch takes a type alone, `true` for the usual one, `false` for none, null for his own. */
    get piercings() { return Object.fromEntries(Object.entries(pierced).map(([k, v]) => [k, { ...v }])); },
    setPiercings(patch) { return api.customize({ piercings: patch }); },
    /** His tattoos, by where they are (SHONEN_TATTOOS): { forearmL: { of: 'rose', size: 1, turn: 0 }, ... }. A patch takes what it is of alone; false or null for none. */
    get tattoos() { return Object.fromEntries(Object.entries(inked).map(([k, v]) => [k, { ...v }])); },
    setTattoos(patch) { return api.customize({ tattoos: patch }); },
    /** How his surfaces are filled in manga, those told to be other than they are: { hair: 'white' } (SHONEN_TONES). */
    get tones() { return { ...tones }; },
    setTones(patch) { return api.customize({ tones: patch }); },
    /**
     * All that has been changed of him, and only that, as plain data (JSON will do): { look, shape, face, wear, gear, piercings, tattoos, tones, ink }.
     * `customize` puts any of it on this figure or another; `resetDesign` takes all of it off.
     */
    get design() {
      const changed = { ...Object.fromEntries(Object.entries(asked).map(([k, c]) => [k, hexOf(c)])) };
      if (eyes !== EYES[0]) changed.eyes = eyes;
      if (hairstyle !== OWN_HAIR) changed.hairstyle = hairstyle;
      if (uniform !== OUTFIT.uniform) changed.uniform = uniform;
      if (shoes !== OUTFIT.shoes) changed.shoes = shoes;
      return {
        look: changed,
        shape: Object.fromEntries(Object.entries(shape).filter(([, v]) => v !== 1)),
        face: Object.fromEntries(Object.entries(face).filter(([k, v]) => v !== OWN_FACE[k])),
        wear: Object.fromEntries([...off].map((k) => [k, false])),
        gear: { ...Object.fromEntries(SHONEN_GEAR.filter((k) => gear.has(k) !== OUTFIT.gear.includes(k)).map((k) => [k, gear.has(k)])), ...(gear.has('cigarette') && smoking !== 'lips' ? { cigarette: smoking } : {}), ...(patchText === PATCH_TEXT ? {} : { patch: [...patchText] }) },
        piercings: { ...Object.fromEntries(Object.keys(PIERCED).filter((k) => !pierced[k]).map((k) => [k, false])), ...Object.fromEntries(Object.entries(pierced).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(PIERCED[k])).map(([k, v]) => [k, { ...v }])) },
        tattoos: api.tattoos, tones: { ...tones }, ink,
      };
    },
    /** Changes any of his `design`, leaving the rest: nothing at all, if there is anything in it he has not got. */
    customize(patch) {
      const next = compatible(patch);
      check(next);
      wearDesign(next);
      pose(last);
      return api;
    },
    resetDesign() {
      const none = (keys) => Object.fromEntries(keys.map((k) => [k, null]));
      return api.customize({
        look: none([...Object.keys(COLORS), 'eyes', 'hairstyle', 'uniform', 'shoes']), shape: none(Object.keys(shape)), face: none(Object.keys(face)),
        wear: none(Object.keys(PIECES)), gear: none([...SHONEN_GEAR, 'patch']), piercings: none(Object.keys(SHONEN_PIERCINGS)), tattoos: none(Object.keys(SHONEN_TATTOOS)), tones: none(TONED), ink: outline,
      });
    },
    get style() { return style; },
    setStyle(next) { style = { stance: 'karate', ...next }; return api; },
    /** How thick his ink lines are, as a share of their own (0 hides them). */
    get ink() { return ink; },
    /** How he is drawn: one of SHONEN_DRAWINGS. */
    get drawing() { return drawn; },
    /**
     * Draws him `mode` (one of SHONEN_DRAWINGS). `pixelRatio`, the device pixels to a CSS pixel the canvas is drawn at
     * (the renderer's getPixelRatio()), keeps the pencil's strokes and grain the same size on every screen.
     */
    setDrawing(mode, { pixelRatio: ratio = pixelRatio } = {}) {
      pixelRatio = ratio;
      draw(mode);
      pose(last);
      return api;
    },
    /** The air and light he is drawn in, in pencil, as pencilMaterials' `set` takes them: { haze, hazeColor, tint }. */
    setAir(next) { air = { ...air, ...next }; pencil?.set(air); return api; },
    setInk(v) { return api.customize({ ink: v }); },
  };
  return api;
}
