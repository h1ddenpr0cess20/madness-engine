/**
 * Every asset in the repo, found rather than listed: the sculpted definitions
 * (characters, props, vehicles, street furniture) are whatever the modules
 * export that has a `sculpt` and `bones`, so a new file shows up by itself.
 * The rest (heroes, buildings, textures, skies, rooms, moods) have a loader each.
 *
 * An item is { id, category, group, name, source, kind, build(opts) }. `build`
 * returns { object, pose?, clips?, info } for the viewer to stand up.
 */
import * as GFX from '../../../src/gfx/index.js';
import { adopt, bake, createModel, createStatic, hasBake } from '../../../src/models/model.js';
import { createBuildings, FOOTPRINTS } from '../../../src/buildings/index.js';
import { CALIFORNIA_FOOTPRINTS } from '../../../src/buildings/california.js';
import { NEWYORK_FOOTPRINTS } from '../../../src/buildings/newyork.js';
import { PACK_FOOTPRINTS, PACK_LABELS, PACK_OF } from '../../../src/buildings/packs/index.js';
import { editPlayer } from './player-editor.js';
import { editHero } from './hero-editor.js';
import { MOODS } from '../../../src/moods/index.js';
import { tiled } from '../../../src/textures/painters.js';
import { DICE_TYPES, createDieProp } from '../../../src/dice.js';
import { createBowlingBall } from '../../../src/props/bowling-ball.js';
import { createBowlingPin } from '../../../src/props/bowling-pin.js';
import { createBouncyBall } from '../../../src/props/bouncy-ball.js';
import { createBall, RUBBER, rollSpin, stepBall, turn, World } from '../../../src/physics.js';
import { METALS as METAL_FINISHES } from '../../../src/props/metalglobe.js';
import { CHOCOLATES } from '../../../src/textures/chocolate.js';
import { WOOD_FINISHES, WOOD_SPECIES } from '../../../src/textures/wood.js';
import { STAFF_TOPPERS } from '../../../src/weapons/staff.js';
import { GRANITE_CHOICES } from '../../../src/heroes/rock-granite.js';
import { JEWEL_CHOICES } from '../../../src/heroes/rock-jewel.js';
import { dress, extraItems } from './extras.js';
import { claudecasterItem, claudegearItem, drumKitItem, fold, heading, microphoneItem, musicUi, stageOf } from './instruments.js';
import { motorcycleItems, rideUi } from './motorcycles.js';
import { WEAPON_ASSETS, weaponShelf } from './weapon-assets.js';
import { handlingInfo, HANDS, RANGE } from '../../../src/weapons/categories.js';
import { createFreighter, FREIGHTER, FREIGHTER_DRIVE } from '../../../src/vehicles/freighter.js';
import { createFish, createLure, createRod, FISH, LURE_PATTERNS, LURES, ROD_ACTIONS, ROD_GRIPS, ROD_PALETTES, ROD_POWERS, ROD_TYPES } from '../../../src/fishing/index.js';
import { BOAT_FINISHES, BOAT_PALETTES, BOAT_SCHEMES, BOATS, createBoat, MOTOR_MAKES, MOTOR_POWERS, PROP_BLADES } from '../../../src/vehicles/boats.js';
import { createElectricCar, ELECTRIC_CAR, ELECTRIC_CAR_DRIVE } from '../../../src/vehicles/electric-car.js';
import { createTank, TANK_DIMENSIONS } from '../../../src/vehicles/tank.js';
import { createElectricBus, ELECTRIC_BUS, ELECTRIC_BUS_DRIVE } from '../../../src/vehicles/electric-bus.js';
import { semiItems } from './semi.js';

const sculpted = import.meta.glob('../../../src/{characters,props,scenery}/**/*.js');
const proceduralProps = import.meta.glob(['../../../src/props/*.js', '../../../src/props/**/*.js']);
const textures = import.meta.glob('../../../src/textures/**/*.js');

// Street furniture (trees, lamps, benches) has no skeleton: it stands on one root bone.
const isDef = (v) => v && typeof v === 'object' && typeof v.sculpt === 'function' && (Array.isArray(v.bones) || v.bones === undefined);
const rooted = (def) => (def.bones ? def : { ...def, bones: [['root', null, [0, 0, 0]]] });
const where = (path) => path.replace('../../../src/', '');
const stem = (path) => where(path).split('/').pop().replace(/\.js$/, '');
const CLIPS = ['idle', 'walk', 'run', 'attack', 'cast', 'hit', 'ko', 'win', 'jump', 'leap', 'sit', 'talk'];
const CATEGORY = { characters: 'Characters', props: 'Props', scenery: 'Scenery & vehicles' };
export const METAL_CHOICES = Object.keys(METAL_FINISHES);
const WOOD_SPECIES_CHOICES = Object.keys(WOOD_SPECIES);
const WOOD_FINISH_CHOICES = [...WOOD_FINISHES];
const CHOCOLATE_CHOICES = Object.keys(CHOCOLATES);

/** The bounding box of everything drawn in `object`, in its own units, as { min, max, size }. */
export function boundsOf(object) {
  object.updateMatrixWorld(true);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const v = new GFX.Vector3();
  object.traverse((o) => {
    const p = o.geometry?.attributes?.position;
    if (!p || o.visible === false) return;
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(o.matrixWorld);
      for (let a = 0; a < 3; a++) { const c = [v.x, v.y, v.z][a]; if (c < min[a]) min[a] = c; if (c > max[a]) max[a] = c; }
    }
  });
  if (min[0] === Infinity) return { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5], size: [1, 1, 1] };
  return { min, max, size: max.map((c, i) => c - min[i]) };
}

function countOf(object) {
  let vertices = 0, triangles = 0;
  object.traverse((o) => {
    const g = o.geometry;
    if (!g?.attributes?.position) return;
    vertices += g.attributes.position.count;
    triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return { vertices, triangles: Math.round(triangles) };
}

/** Which shelf a character goes on: people (on the shared body), or the animals and monsters. */
function kindOf(def) {
  const names = new Set((def.bones ?? []).map(([n]) => n));
  if (names.has('thighL') && names.has('armL') && names.has('head')) return 'people';
  return 'animals & monsters';
}

/** A painter's file as a shelf's name: `venue (rocknroller-ii)` for `textures/venue.rocknroller-ii.js`. */
const shelf = (path) => {
  const name = path.split('/').pop().replace(/\.js$/, '');
  const [base, game] = name.split('.');
  const dir = path.split('/').slice(0, -1).join('/');
  return `${dir ? `${dir} ` : ''}${base}${game ? ` (${game})` : ''}`;
};

/**
 * Bakes off the page's thread (bake.worker.js), so that a big model never freezes the page: one worker, kept, its
 * jobs taken in turn. Resolves to the mesh's arrays, to `adopt`.
 */
let baker = null, jobs = 0;
const pending = new Map();
function bakeElsewhere(job) {
  if (typeof Worker === 'undefined') return Promise.reject(new Error('no workers here'));
  if (!baker) {
    baker = new Worker(new URL('./bake.worker.js', import.meta.url), { type: 'module' });
    baker.onmessage = ({ data: { id, data, error } }) => {
      const p = pending.get(id);
      pending.delete(id);
      if (error) p?.reject(new Error(error));
      else p?.resolve(data);
    };
    baker.onerror = (e) => {
      for (const p of pending.values()) p.reject(new Error(e.message || 'the bake worker failed'));
      pending.clear();
      baker = null;
    };
  }
  const id = ++jobs;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    baker.postMessage({ id, ...job });
  });
}

/**
 * A sculpted definition: animated if it has `animate`, a still prop if not. `job` says where it is found ({ path,
 * key, sub }), for the worker to bake it; if it can't, it is baked here.
 */
function sculptedItem(def, category, group, name, source, job = null) {
  // A person can be shown in other colors (characters/person.js `variant`): `palette` says which, and `colors` is the
  // viewer's choice of them, { skin, hair, eyes, brow, look: { torso, ... }, colors }.
  const people = typeof def.variant === 'function' && typeof def.palette === 'function';
  return {
    id: source, category, group, name, source, kind: 'object',
    palette: people ? def.palette() : null,
    async build({ detail = 1, colors = null }) {
      const shown = people && colors && Object.keys(colors).length ? def.variant(colors) : def;
      if (job && !hasBake(shown, detail)) {
        try { adopt(shown, detail, await bakeElsewhere({ ...job, detail, colors })); } catch (err) { console.warn(`${source}: baked here instead (${err.message})`); }
      }
      const data = bake(shown, { detail });
      const info = {
        Source: source,
        Vertices: data.count,
        Triangles: data.index.length / 3,
        'Vertex budget': `${shown.budget ?? 9000} (${Math.round((data.count / (shown.budget ?? 9000)) * 100)}% used)`,
        Materials: Object.keys(shown.materials).join(', '),
        Bones: shown.bones.length,
        Scale: shown.scale ?? 1,
      };
      if (typeof shown.animate === 'function') {
        const m = createModel(GFX, shown, { detail });
        const pose = (s) => m.pose(s);
        pose({ clip: 'idle', t: 0, time: 0, seed: 1, speed: 1 });
        return { object: m.group, pose, clips: CLIPS, info };
      }
      return { object: createStatic(GFX, shown, { detail }), info };
    },
  };
}


/** What was last written into the book, kept across rebuilds (a different page count makes a new book). */
let bookText = '';
const PAGE_CHOICES = Object.assign([20, 40, 80, 120, 200], { default: 80 });

/**
 * The Book of Madness, with what to try it with: open and turn it by buttons, by sliders (to see a hinge or a
 * leaf at any point of its travel), by clicking it or with the arrow keys; and its cloth, foil, emblem, trim,
 * paper, title and words to change. Everything it calls is the book's own API (props/book.js).
 */
async function bookItem(pages) {
  const m = await import('../../../src/props/book.js');
  const book = m.createBook(GFX, { pageCount: pages });
  let seed = 0;
  if (bookText.trim()) book.setText(bookText);
  const turned = () => book.leaves.reduce((n, l) => n + l.turn, 0);
  const named = (table) => Object.entries(table).map(([name, hex]) => [hex, name]);
  const style = (key) => ({ get: () => book.style[key], set: (v) => book.setStyle({ [key]: v }) });
  const ui = [
    { type: 'buttons', items: [
      { label: 'Open', onClick: () => book.open() }, { label: 'Close', onClick: () => book.close() },
      { label: '◀ Page', title: 'Turn back (←)', onClick: () => book.prev() }, { label: 'Page ▶', title: 'Turn on (→)', onClick: () => book.next() },
    ] },
    { type: 'range', label: 'Cover', min: 0, max: 1, step: 0.005, get: () => book.openness, set: (v) => book.pose({ open: v }) },
    { type: 'range', label: 'Leaf', min: 0, max: book.dimensions.leaves, step: 0.01, get: turned, set: (v) => book.pose({ open: 1, turn: v }) },
    { type: 'check', label: 'Autoplay', get: () => book.autoplay, set: (on) => { book.autoplay = on; } },
    { type: 'text', label: 'Title', ...style('title') },
    { type: 'text', label: 'Subtitle', ...style('subtitle') },
    { type: 'select', label: 'Cloth', options: named(m.CLOTHS), ...style('cloth') },
    { type: 'color', label: 'Any cloth', ...style('cloth') },
    { type: 'select', label: 'Foil', options: named(m.FOILS), ...style('foil') },
    { type: 'select', label: 'Emblem', options: m.EMBLEMS, ...style('emblem') },
    { type: 'select', label: 'Trim', options: m.TRIMS, ...style('trim') },
    { type: 'select', label: 'Paper', options: named(m.PAPERS), ...style('paper') },
    { type: 'check', label: 'Blood drips', ...style('drips') },
    { type: 'buttons', items: [
      { label: 'New ramblings', onClick: () => book.setPages(null, ++seed) },
      { label: 'Blank pages', onClick: () => book.setPages(() => '') },
    ] },
    { type: 'select', label: 'Writing', options: [['hand', "madman's hand"], ['print', 'plain print']], get: () => (book.style.print ? 'print' : 'hand'), set: (v) => book.setStyle({ print: v === 'print' }) },
    { type: 'textarea', label: 'Your own text: it is cut into pages as it is measured. A line is a paragraph, a blank line a gap; *stress*, ~strike~, #Heading.', apply: 'Write it in', value: bookText,
      onApply: (text) => {
        bookText = text;
        if (!text.trim()) { book.setStyle({ print: false }); book.setPages(null); return 'The madman is writing again.'; }
        const { pages: needed, fits } = book.setText(text);
        return fits ? `${needed} of ${book.pageCount} pages written.` : `That is ${needed} pages and this book has ${book.pageCount}: choose a larger Pages option (your text is kept).`;
      } },
  ];
  return {
    group: book.group,
    update: (dt) => book.update(dt),
    frame: { center: [0, 0.04, 0], radius: 0.42 },
    ui,
    click: (hit) => book.touch(book.group.worldToLocal(hit.point.clone()).x),
    key: (k) => (k === 'ArrowRight' ? (book.next(), true) : k === 'ArrowLeft' ? (book.prev(), true) : false),
    book,
  };
}

/** Heroes are made by functions; each returns something with the group to draw somewhere inside it. */
const objectOf = (r) => (r?.isObject3D ? r : r?.group ?? r?.player ?? r?.marble ?? r?.hamster ?? r?.root ?? r?.mesh ?? r);
const HEROES = [
  ['marble', () => import('../../../src/heroes/marble.js').then((m) => m.createMarble(GFX))],
  ['die (d20)', () => import('../../../src/heroes/die.js').then((m) => m.dieModel(GFX))],
  ['hamster in ball', () => import('../../../src/heroes/hamster.js').then((m) => m.createPlayer(GFX))],
  ['hamster', () => import('../../../src/heroes/hamster.js').then((m) => m.createHamster(GFX))],
  ['morningstar', () => import('../../../src/heroes/morningstar.js').then((m) => m.createMorningStar(GFX))],
  ['metal morningstar', ({ metal = 'steel' } = {}) => Promise.all([import('../../../src/heroes/morningstar.js'), import('../../../src/props/metalglobe.js')]).then(([h, m]) => Object.assign(
    h.createMetalMorningStar(GFX, { metal }),
    { environment: m.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null) },
  )), null, { metal: METAL_CHOICES }],
  ['rock', () => import('../../../src/heroes/rock.js').then((m) => m.createRock(GFX))],
  ['rock (granite)', ({ color = 'gray' } = {}) => import('../../../src/heroes/rock-granite.js').then((m) => m.createGraniteRock(GFX, { color })), null, { color: GRANITE_CHOICES }],
  ['rock (jewel)', ({ jewel = 'sapphire', mist = 'on' } = {}) => import('../../../src/heroes/rock-jewel.js').then((m) => m.createJewelRock(GFX, { jewel, mist: mist === 'on' })), null, { jewel: JEWEL_CHOICES, mist: ['on', 'off'] }],
  ['die (nat d20)', () => import('../../../src/heroes/nat/geometry.js').then((m) => m.createDie(GFX))],
  ['yarn ball', () => import('../../../src/heroes/yarn/model.js').then((m) => m.createYarn(GFX))],
  ['tater (debater)', () => import('../../../src/heroes/tater/index.js').then((m) => m.createPotato({ GFX }))],
  ['egg (debater)', () => import('../../../src/heroes/debater-egg/index.js').then((m) => m.createEgg({ GFX }))],
  ['metal egg (debater)', ({ metal = 'steel' } = {}) => Promise.all([import('../../../src/heroes/debater-egg/index.js'), import('../../../src/props/metalglobe.js')]).then(([h, m]) => Object.assign(
    h.createMetalEgg({ GFX, metal }),
    { environment: m.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null) },
  )), null, { metal: METAL_CHOICES }],
  ['glass egg (debater)', () => Promise.all([import('../../../src/heroes/debater-egg/index.js'), import('../../../src/props/metalglobe.js')]).then(([h, m]) => Object.assign(
    h.createGlassEgg({ GFX }),
    { environment: m.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null) },
  ))],
  ['wooden egg (debater)', ({ species = 'walnut', finish = 'lacquered' } = {}) => Promise.all([import('../../../src/heroes/debater-egg/index.js'), import('../../../src/props/metalglobe.js')]).then(([h, m]) => Object.assign(
    h.createWoodEgg({ GFX, species, finish }),
    { environment: m.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null) },
  )), null, { species: WOOD_SPECIES_CHOICES, finish: WOOD_FINISH_CHOICES }],
  ['chocolate egg (debater)', ({ chocolate = 'milk' } = {}) => Promise.all([import('../../../src/heroes/debater-egg/index.js'), import('../../../src/props/metalglobe.js')]).then(([h, m]) => Object.assign(
    h.createChocolateEgg({ GFX, chocolate }),
    { environment: m.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null) },
  )), null, { chocolate: CHOCOLATE_CHOICES }],
  ['alan', () => avatar('../../../src/heroes/alan/index.js', 'createAlan')],
  ['vibey', () => avatar('../../../src/heroes/vibey/index.js', 'createStar')],
  ['metal vibey', ({ metal = 'steel' } = {}) => avatar('../../../src/heroes/vibey/index.js', 'createMetalStar', { metal }), null, { metal: METAL_CHOICES }],
  ['slimey', () => avatar('../../../src/heroes/slimey/index.js', 'createSlimeOrb')],
  ['metal slimey', ({ metal = 'steel' } = {}) => avatar('../../../src/heroes/slimey/index.js', 'createMetalSlimeOrb', { metal }), null, { metal: METAL_CHOICES }],
  ['molten glass slimey', () => avatar('../../../src/heroes/slimey/index.js', 'createMoltenSlimeOrb')],
  ['lava slimey', () => avatar('../../../src/heroes/slimey/index.js', 'createLavaSlimeOrb')],
  // Floating at its own height, framed on the berry rather than on its halos, which spread far wider.
  ['blubber', () => import('../../../src/heroes/blubber.js').then((m) => {
    const b = m.createBlubber(GFX, { size: 1 });
    b.group.position.y = 0.75;
    return Object.assign(b, { frame: { center: [0, 0.75, 0], radius: 0.62 } });
  })],
];

/** The avatar apps' models, made on a stand-in for their stage (heroes/standin.js). */
const avatars = import.meta.glob('../../../src/heroes/{vibey,slimey,krystal,alan}/index.js');
async function avatar(path, fn, buildOptions = {}) {
  const [{ standIn }, mod] = await Promise.all([import('../../../src/heroes/standin.js'), avatars[path]()]);
  const { group, stage } = standIn(GFX, globalThis.assetViewer?.renderer ?? null);
  // Its night painted at half the width the app paints it: a quarter of the work, and still sharp behind it here.
  const made = mod[fn]({ stage, GFX, sky: 2048, ...buildOptions });
  // Shown where it lives: what it reflects is what it set for its own stage, and its sky is its backdrop's.
  let sky = null;
  stage._scene.traverse((o) => { if (o.name === 'backdrop' && o.material?.map?.image) sky = o.material.map.image; });
  return { group, made, environment: stage._scene.environment ?? null, sky };
}
/** What an avatar brings with it to be shown in: its reflections and its sky. */
const dressOf = (made) => ({ environment: made?.environment ?? null, sky: made?.sky ?? null });

/** A planet in glass, as the library makes it (props/glass-planets), at `radius` and on the frame the viewer shows it in. */
async function glassPlanet(name, radius) {
  const m = await import('../../../src/props/glass-planets.js');
  const globe = m.createGlassPlanet(GFX, name, { radius, ...(await m.loadGlassPlanetMaps(name)) });
  // The mesh, kept before `mist` below replaces it with the toggle: `get` reads the mesh, not the toggle.
  const mesh = globe.mist;
  return Object.assign(globe, { frame: { center: [0, 0, 0], radius: radius * 1.08 }, mist: { get: () => mesh.visible, set: (on) => globe.setMist({}, on) } });
}

/**
 * Props that move as a part of what they are: Krystal, the crystal ball, its cloud turning and churning inside it.
 * And the debate's frying pan, which is a prop but not a sculpt.
 */
const MOVING = [
  ['book', 'Animated props', 'book of madness', ({ pages = 80 } = {}) => bookItem(pages), 'props/book', { pages: PAGE_CHOICES }],
  ['krystal', 'Animated props', 'crystal ball', () => avatar('../../../src/heroes/krystal/index.js', 'createKrystal')],
  ['glass globe', 'Animated props', 'Earth', () => glassPlanet('earth', 0.6)],
  ['glass mars', 'Animated props', 'Mars', async () => glassPlanet('mars', 0.6 * (await import('../../../src/textures/mars/map.js')).SIZE_VS_EARTH)],
  ['glass moon', 'Animated props', 'Moon', async () => glassPlanet('moon', 0.6 * (await import('../../../src/textures/moon/map.js')).SIZE_VS_EARTH)],
  // Jupiter is shown at the Earth globe's size: 11 Earths across, too big to sit beside it. Its clouds are a photograph's, laid out on the sphere.
  ['glass jupiter', 'Animated props', 'Jupiter', () => glassPlanet('jupiter', 0.6)],
  ['glass jupiter etched', 'Animated props', 'Jupiter', () => glassPlanet('jupiter-etched', 0.6)],
  // The same planets in solid metal, their relief raised; the metal is the viewer's `metal` option.
  ...[
    ['metal earth', 'Earth', () => import('../../../src/textures/earth/map.js'), 'loadEarthRelief', [40, -95], {}, { bump: -8, soften: 0.6, height: 0.022, segments: [768, 512] }],
    ['metal mars', 'Mars', () => import('../../../src/textures/mars/map.js'), 'loadMarsEtch', [-5, -90], {}, {}],
    ['metal moon', 'Moon', () => import('../../../src/textures/moon/map.js'), 'loadMoonEtch', [0, 0], {}, {}],
    ['metal jupiter', 'Jupiter', () => import('../../../src/textures/jupiter/map.js'), 'loadJupiterEtch', [-22, 0], { relief: true }, { bump: -8, soften: 0.5, height: 0.03, segments: [640, 384] }],
  ].map(([name, group, load, loader, [lat, lon], args, look]) => [name, 'Animated props', group, ({ metal = 'steel' } = {}) => Promise.all([import('../../../src/props/metalglobe.js'), load()]).then(async ([m, t]) => {
    const size = t.SIZE_VS_EARTH ?? 1;
    // True size beside the Earth globe (the Moon, Mars), but Jupiter, 11 Earths across, at the Earth's.
    const radius = 0.6 * (name === 'metal jupiter' ? 1 : size);
    const globe = m.createMetalGlobe(GFX, { radius, relief: await t[loader](args), metal, ...look });
    globe.orient(lat, lon);
    globe.spinRate = 0.12;
    return Object.assign(globe, { frame: { center: [0, 0, 0], radius: radius * 1.08 }, environment: m.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null) });
  }), 'props/metalglobe', { metal: ['steel', 'silver', 'gold', 'copper', 'bronze', 'brass', 'titanium', 'chrome', 'platinum', 'rose gold', 'iron', 'pewter'] }]),
  // And in cast resin, as the dice are: the Earth blue and green, Mars red, the Moon a warm white.
  ...[
    ['resin earth', 'Earth', () => import('../../../src/textures/earth/map.js'), 'loadEarthRelief', [40, -95], { colors: { low: '#1c5fb5', high: '#2f9a58' } }],
    ['resin mars', 'Mars', () => import('../../../src/textures/mars/map.js'), 'loadMarsEtch', [-5, -90], { color: '#b8331f' }],
    ['resin moon', 'Moon', () => import('../../../src/textures/moon/map.js'), 'loadMoonEtch', [0, 0], { color: '#f2e7d0' }],
  ].map(([name, group, load, loader, [lat, lon], paint]) => [name, 'Animated props', group, () => Promise.all([import('../../../src/props/resinglobe.js'), import('../../../src/props/metalglobe.js'), load()]).then(async ([r, m, t]) => {
    const radius = 0.6 * (t.SIZE_VS_EARTH ?? 1);
    const globe = r.createResinGlobe(GFX, { radius, relief: await t[loader](), ...paint });
    globe.orient(lat, lon);
    globe.spinRate = 0.12;
    return Object.assign(globe, { frame: { center: [0, 0, 0], radius: radius * 1.08 }, environment: m.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null) });
  }), 'props/resinglobe']),
  ['frying pan', 'Props', 'debater', () => import('../../../src/props/pan/index.js').then((m) => m.buildPan(GFX))],
];
function proceduralPropItem(def, path) {
  const source = where(path);
  const name = def.name ?? stem(path).replaceAll('-', ' ');
  const category = def.category ?? 'Animated props';
  const group = def.group ?? 'props';
  return {
    id: `props/${def.id ?? stem(path)}`,
    category,
    group,
    name,
    source,
    kind: 'object',
    options: def.options ?? null,
    async build(opts = {}) {
      const made = await def.build({ GFX, ...opts, renderer: globalThis.assetViewer?.renderer ?? null });
      const object = objectOf(made);
      if (!object?.isObject3D) throw new Error(`${name} did not give an object to draw`);
      // One that offers controls of its own (the bookcase's book) is moved on by the viewer's loop with the time.
      let last = 0;
      const pose = made?.ui && typeof made.update === 'function' ? ({ time }) => { made.update(Math.max(0, time - last)); last = time; } : undefined;
      return {
        object,
        pose,
        frame: made?.frame,
        mist: made?.mist,
        ui: made?.ui,
        click: made?.click,
        key: made?.key,
        made,
        ...dressOf(made),
        info: { Source: source, ...countOf(object) },
      };
    },
  };
}

function movingItem([name, category, group, make, from = null, options = null]) {
  const source = from ?? (category === 'Props' ? 'props/pan' : `heroes/${name}`);
  return {
    id: `${category === 'Props' ? 'props' : 'animated'}/${name}`, category, group, name, source, kind: 'object', options,
    async build(opts = {}) {
      const made = await make(opts);
      const object = objectOf(made);
      if (!object?.isObject3D) throw new Error(`${name} did not give an object to draw`);
      // One that offers controls of its own (the book) is moved on by the viewer's loop with the time, as a hero is;
      // the other animated props move themselves.
      let last = 0;
      const pose = made?.ui && typeof made.update === 'function' ? ({ time }) => { made.update(Math.max(0, time - last)); last = time; } : undefined;
      return { object, pose, frame: made?.frame, mist: made?.mist, ui: made?.ui, click: made?.click, key: made?.key, made, ...dressOf(made), info: { Source: source, ...countOf(object) } };
    },
  };
}

function heroItem([name, make, palette = null, options = null]) {
  return {
    id: `heroes/${name}`, category: 'Heroes', group: 'heroes', name, source: 'heroes', kind: 'object', palette, options,
    async build({ colors = {}, ...buildOptions } = {}) {
      const made = await make({ ...colors, ...buildOptions });
      // Those that are posed by how far they have come (the yarn ball, its strand laid out behind it) are shown a little way along.
      made?.pose?.(1.2);
      const object = objectOf(made);
      if (!object?.isObject3D) throw new Error(`${name} did not give an object to draw`);
      // Those moved on by the game loop with nothing but the time (Blubber) are moved on by the viewer's.
      let last = 0;
      const pose = typeof made?.update === 'function' && made.update.length === 1 ? ({ time }) => { made.update(Math.max(0, time - last)); last = time; } : undefined;
      pose?.({ time: 0.016 });
      const mist = made?.mist && typeof made.setMist === 'function'
        ? { get: () => made.mist.visible, set: (on) => made.setMist(on) }
        : made?.mist;
      return { object, pose, frame: made?.frame, mist, ui: made?.ui, click: made?.click, key: made?.key, made, ...dressOf(made), info: { Source: 'heroes', ...countOf(object) } };
    },
  };
}

function buildingItems() {
  const buildings = createBuildings();
  const sizes = { ...FOOTPRINTS, ...CALIFORNIA_FOOTPRINTS, ...NEWYORK_FOOTPRINTS, ...PACK_FOOTPRINTS };
  return buildings.types().map((type) => ({
    id: `buildings/${type}`, category: 'Buildings', group: type in CALIFORNIA_FOOTPRINTS ? 'california' : type in NEWYORK_FOOTPRINTS ? 'new york' : type in PACK_OF ? PACK_LABELS[PACK_OF[type]].toLowerCase() : 'medieval town', name: type, source: 'buildings', kind: 'object',
    options: { level: [1, 2, 3], variant: [0, 1, 2, 3, 4, 5, 6, 7], construction: [0, 0.25, 0.5, 0.75] },
    build({ level = 1, variant = 0, construction = 0, lights = [] }) {
      const model = buildings.modelFor(type, construction ? { level, variant, building: true, progress: construction } : { level, variant });
      const group = new GFX.Group();
      for (const [mat, p] of Object.entries(model.parts)) {
        const g = new GFX.BufferGeometry();
        g.setAttribute('position', new GFX.BufferAttribute(p.pos, 3));
        g.setAttribute('normal', new GFX.BufferAttribute(p.nor, 3));
        g.setAttribute('color', new GFX.BufferAttribute(p.col, 3));
        const m = new GFX.Mesh(g, new GFX.MeshStandardMaterial({ name: mat, vertexColors: true, roughness: 0.85 }));
        m.castShadow = m.receiveShadow = true;
        group.add(m);
      }
      const [w, d] = sizes[type] ?? [1, 1];
      return {
        object: group,
        pose: dress(model, group, lights),
        info: { Source: 'buildings', Footprint: `${w} × ${d} tiles`, Materials: Object.keys(model.parts).join(', '), ...countOf(group), Lights: model.lights.length, 'Moving parts': model.anim.length, Smokes: model.smoke.length },
        footprint: [w, d],
      };
    },
  }));
}

/** A painter's result ({ map, bump }) laid on a slab, repeated so the tiling shows. */
function textureItem(id, name, source, make) {
  return {
    id, category: 'Textures', group: shelf(source.replace(/^textures\//, '')), name, source, kind: 'object',
    async build() {
      const t = await make();
      const map = t?.map ?? (t?.isTexture ? t : null);
      if (!map) throw new Error('This painter did not give a map');
      const repeat = (x) => (x ? tiled(GFX, x, 2, 2) : null);
      const mesh = new GFX.Mesh(new GFX.BoxGeometry(2, 0.1, 2), new GFX.MeshStandardMaterial({ map: repeat(map), bumpMap: repeat(t.bump), bumpScale: 0.6, roughness: 0.8 }));
      mesh.position.y = 0.05;
      mesh.castShadow = mesh.receiveShadow = true;
      const size = map.image ? `${map.image.width} × ${map.image.height}` : '?';
      return { object: mesh, info: { Source: source, Size: size, Bump: t.bump ? 'yes' : 'no' }, flat: true };
    },
  };
}

/** A painted canvas (sky or room): worn as the backdrop and the reflections of a chrome ball. */
function paintedItem(category, id, name, source, paint) {
  return {
    id, category, group: category === 'Skies' ? 'backdrops' : 'rooms', name, source, kind: category === 'Skies' ? 'sky' : 'room',
    async build() {
      const canvas = await paint();
      if (!canvas) throw new Error('No canvas came back');
      const ball = new GFX.Mesh(new GFX.SphereGeometry(0.6, 64, 32), new GFX.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.05 }));
      ball.position.y = 0.6;
      return { object: ball, canvas, info: { Source: source, Size: `${canvas.width} × ${canvas.height}` } };
    },
  };
}

/** The light fixtures of scenery/lightshow.js: each alone over a flat floor, lit and moving on the beat like in a set. */
const FIXTURES = [
  ['bulb', 'Caged bulb'], ['par', 'PAR can'], ['spot', 'Moving head spotlight'], ['strobe', 'Strobe'], ['ball', 'Mirror ball'],
  ['laser', 'Laser'], ['chandelier', 'Chandelier'], ['festoon', 'Festoon lights'], ['neon', 'Neon sign'], ['klieg', 'Searchlight'],
  ['blinds', 'Venetian blind light'], ['marquee', 'Marquee'], ['streetlamp', 'Street lamp'],
];

/** Lights that would point straight down are turned to throw across the floor, as the house lights in a set are. */
const AIM = { par: { aim: [2.4, 1.2] }, spot: { aim: [2.4, 1.2] } };

function fixtureItem([kind, name]) {
  return {
    id: `lights/${kind}`, category: 'Lights', group: 'lights', name, source: 'scenery/lightshow.js', kind: 'object',
    async build({ lights = [] } = {}) {
      const { createLightshow } = await import('../../../src/scenery/lightshow.js');
      const tempo = 120;
      const venue = {
        name: 'viewer', tempo, lowest: 0, palette: {}, look: {}, lamps: [],
        heightAt: () => 0,
        cell: () => ({ kind: 'floor', h: [0, 0, 0, 0] }),
        fixtures: [{ kind, x: 0, z: 0, ...AIM[kind] }],
      };
      const show = createLightshow(GFX, venue);
      const pose = ({ time }) => show.update({ time, beat: (time * tempo) / 60, troll: [0, 0, 0], lights, flashing: true });
      pose({ time: 0 });
      return { object: show.group, pose, dark: true, info: { Source: 'scenery/lightshow.js', Kind: kind, 'Real lights': lights.length, Tempo: `${tempo} bpm` } };
    },
  };
}

function moodItem([name, mood]) {
  return {
    id: `moods/${name}`, category: 'Moods', group: mood.game ?? 'moods', name: `${name} — ${mood.name ?? ''}`, source: 'moods', kind: 'mood', mood,
    async build() {
      const { default: punk } = await import('../../../src/characters/punk.js');
      const m = createModel(GFX, punk, { detail: 0.5 });
      m.pose({ clip: 'idle', t: 0, time: 0, seed: 1, speed: 1 });
      return { object: m.group, pose: (s) => m.pose(s), clips: CLIPS, info: { Source: 'moods', Game: mood.game ?? '?', Weather: mood.weather ?? 'none', Music: mood.music?.theme ?? 'none', Film: mood.film?.grade ?? mood.film?.filter ?? 'none' } };
    },
  };
}


/** The RPG dice are still props, but use their own faceted geometry rather than the sculpt baker. */
function diceItems() {
  return DICE_TYPES.map(({ id, label, faceCount, range }) => ({
    id: 'props/dice/' + id,
    category: 'Props',
    group: 'dice',
    name: label + ' — RPG die',
    source: 'props/dice',
    kind: 'object',
    dieType: id,
    palette: {
      kind: 'dice',
      color: '#3a3350',
      markingColor: '#e7e0f7',
      ...(id === 'd20' ? { highlightColor: '#ffd479' } : {}),
    },
    build({ colors = {} } = {}) {
      const made = createDieProp(GFX, id, colors);
      return {
        object: made.group,
        info: { Source: 'props/dice', Shape: label, Faces: faceCount, Values: range, Material: 'resin' },
      };
    },
  }));
}

/** A standalone resin bowling ball, kept on the Props shelf beside the dice. */
function bowlingBallItems() {
  return [{
    id: 'props/bowling-ball',
    category: 'Props',
    group: 'balls',
    name: 'Bowling ball',
    source: 'props/bowling-ball',
    kind: 'object',
    palette: {
      kind: 'bowling-ball',
      design: 'marble',
      base: '#192d59',
      swirl: '#d83b7c',
      accent: '#f2ba64',
      holes: '#090d18',
    },
    build({ colors = {} } = {}) {
      const made = createBowlingBall(GFX, { colors: colors, design: colors.design ?? 'marble' });
      return {
        object: made.group,
        info: { Source: 'props/bowling-ball', Design: made.design, ...countOf(made.group) },
      };
    },
  }];
}

/**
 * A bouncy ball's clips, worked out with the engine's own physics (its RUBBER bounce) and the ball's own squash, then
 * played back by the clock: `bounce` is dropped onto the floor and bounces till it rests; `hop along` is thrown
 * forward and hops and rolls across. Recorded a frame at a time, so a clip plays the same every time round (and in a
 * GIF).
 */
function bouncyClips(made) {
  const STEP = 1 / 120, R = made.radius;
  const world = (() => {
    const w = new World({ cols: 24, rows: 24 });
    for (let z = 0; z < 24; z++) for (let x = 0; x < 24; x++) {
      w.addTriangle(x, 0, z, x, 0, z + 1, x + 1, 0, z);
      w.addTriangle(x + 1, 0, z, x, 0, z + 1, x + 1, 0, z + 1);
    }
    return w.finish();
  })();
  const frame = made.group.children[0], unturn = frame.children[0];
  const record = (start, seconds, rest) => {
    const body = createBall({ x: 12 + start.x, y: start.y, z: 12, r: R, ...RUBBER });
    body.vx = start.vx; body.vy = start.vy ?? 0;
    const q = [0, 0, 0, 1], w = [0, 0, 0], frames = [];
    let still = 0;
    made.update(1);
    for (let t = 0; t < seconds; t += STEP) {
      const hit = stepBall(body, world, 0, 0, STEP);
      if (hit.impact > 0.6) made.squash(hit.impact * 0.55, [body.nx, body.ny, body.nz]);
      made.update(STEP);
      // Rolling on the floor it spins as it rolls; in the air it keeps the spin it left with.
      if (body.grounded) rollSpin(body, w);
      turn(q, w, STEP);
      const qa = (x) => [x.x, x.y, x.z, x.w];
      frames.push({ p: [body.x - 12, body.y, body.z - 12], q: [...q], s: frame.scale.toArray(), o: frame.position.toArray(), f: qa(frame.quaternion), u: qa(unturn.quaternion) });
      still = body.grounded && Math.abs(body.vy) < 0.05 && Math.hypot(body.vx, body.vz) < 0.02 && Math.abs(made.squashed) < 0.002 ? still + STEP : 0;
      if (rest && still > rest) break;
    }
    return frames;
  };
  const clips = {
    bounce: record({ x: 0, y: 1.9, vx: 0 }, 12, 0.7),
    'hop along': record({ x: -1.7, y: 1.3, vx: 1.15, vy: 2 }, 3.4, 0),
  };
  const show = (f) => {
    made.group.position.set(f.p[0], f.p[1], f.p[2]);
    made.spin.quaternion.set(f.q[0], f.q[1], f.q[2], f.q[3]);
    frame.scale.fromArray(f.s); frame.position.fromArray(f.o); frame.quaternion.set(...f.f); unturn.quaternion.set(...f.u);
  };
  const still = () => show({ p: [0, R, 0], q: [0, 0, 0, 1], s: [1, 1, 1], o: [0, 0, 0], f: [0, 0, 0, 1], u: [0, 0, 0, 1] });
  return {
    clips: ['still', ...Object.keys(clips)],
    loops: Object.fromEntries(Object.entries(clips).map(([k, f]) => [k, f.length * STEP])),
    pose({ clip, t }) {
      const frames = clips[clip];
      if (!frames) return still();
      const k = Math.floor((((t % (frames.length * STEP)) + frames.length * STEP) % (frames.length * STEP)) / STEP);
      show(frames[Math.min(frames.length - 1, k)]);
    },
    still,
  };
}

/** A rubber bouncy ball, beside the bowling ball: still, or bouncing (the Animation clips). */
function bouncyBallItems() {
  return [{
    id: 'props/bouncy-ball',
    category: 'Props',
    group: 'balls',
    name: 'Bouncy ball',
    source: 'props/bouncy-ball',
    kind: 'object',
    palette: { kind: 'bouncy-ball', design: 'swirl', base: '#e8343f', swirl: '#ffd23f', accent: '#2f6fe0' },
    build({ colors = {} } = {}) {
      const made = createBouncyBall(GFX, { colors: colors, design: colors.design ?? 'swirl' });
      const anim = bouncyClips(made);
      anim.still();
      // Framed for the whole hop: from the floor to the top of the drop, and across the hop along.
      return {
        object: made.group, pose: anim.pose, clips: anim.clips, loops: anim.loops,
        frame: { center: [0, 0.95, 0], radius: 1.15 },
        info: { Source: 'props/bouncy-ball', Design: made.design, Material: 'rubber', Bounce: `RUBBER (${RUBBER.bounce})`, ...countOf(made.group) },
      };
    },
  }];
}

/** A standalone premium resin bowling pin, grouped beside the bowling ball. */
function bowlingPinItems() {
  return [{
    id: 'props/bowling-pin',
    category: 'Props',
    group: 'pins',
    name: 'Bowling pin',
    source: 'props/bowling-pin',
    kind: 'object',
    palette: {
      kind: 'bowling-pin',
      design: 'classic',
      base: '#f3f0e8',
      swirl: '#d9d5cb',
      accent: '#fffdf6',
      stripe: '#c51d2c',
    },
    build({ colors = {} } = {}) {
      const made = createBowlingPin(GFX, { colors: colors, design: colors.design ?? 'classic' });
      return {
        object: made.group,
        info: { Source: 'props/bowling-pin', Design: made.design, ...countOf(made.group) },
      };
    },
  }];
}

/** The Weapons shelf's entries are in weapon-assets.js; each one is shelved by its hands, or as ranged. */
function weaponItems() {
  return WEAPON_ASSETS.map(({
    id, factory, name, set, hands, paletteKind, grip, thread, metalGrip,
    bladeMetal: bladeMetalDefault, hiltMetal: hiltMetalDefault, metal: metalDefault, granite: graniteDefault,
  }) => ({
    id,
    category: 'Weapons',
    group: weaponShelf({ hands }),
    name,
    source: 'weapons/variants',
    factory,
    kind: 'object',
    palette: {
      kind: paletteKind,
      grip: grip ?? '#633b2c',
      ...(metalGrip ? { metalGrip: true } : {}),
      ...(thread ? { thread } : {}),
      ...(bladeMetalDefault ? { bladeMetal: bladeMetalDefault } : {}),
      ...(hiltMetalDefault ? { hiltMetal: hiltMetalDefault } : {}),
      ...(metalDefault ? { metal: metalDefault } : {}),
      ...(graniteDefault ? { granite: graniteDefault, graniteChoices: GRANITE_CHOICES } : {}),
    },
    async build({
      bladeMetal = bladeMetalDefault ?? 'steel',
      hiltMetal = hiltMetalDefault ?? 'steel',
      metal = metalDefault ?? 'steel',
      colors = {},
    } = {}) {
      const [weapons, metals] = await Promise.all([
        import('../../../src/weapons/variants.js'),
        import('../../../src/props/metalglobe.js'),
      ]);
      const made = paletteKind === 'granite-weapon'
        ? weapons[factory](GFX, { gripColor: colors.gripColor ?? grip ?? '#101010', graniteColor: colors.graniteColor ?? graniteDefault ?? 'gray' })
        : paletteKind === 'morningstar'
        ? weapons[factory](GFX, { metal, gripColor: colors.gripColor ?? grip ?? '#633b2c' })
        : weapons[factory](GFX, {
          bladeMetal,
          hiltMetal,
          gripColor: colors.gripColor ?? grip ?? '#633b2c',
          ...(thread ? { threadColor: colors.threadColor ?? thread } : {}),
        });
      return {
        object: made.group,
        environment: metals.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        mist: made.bladeMist ? {
          get: () => made.bladeMist.visible,
          set: (on) => made.setBladeMist(on),
        } : null,
        info: { Source: `weapons/variants#${factory}`, Set: set, ...made.info, ...countOf(made.group) },
      };
    },
  }));
}

/** A staff topper's name for a menu: 'jupiter-etched' → 'Jupiter (etched)', 'orb' → 'Krystal orb'. */
const topperName = (t) => ({ orb: 'Krystal orb', egg: 'glass egg', 'jupiter-etched': 'Jupiter (etched)' }[t] ?? `${t[0].toUpperCase()}${t.slice(1)}`);

/** The staves for the human to hold: the wooden one with each topper, the metal one with the orb and the egg. */
const HUMAN_STAVES = [
  ...STAFF_TOPPERS.filter((t) => t !== 'none').map((t) => [`staff:wood:${t}`, `Wizard Staff, ${topperName(t)}`]),
  ...['orb', 'egg'].map((t) => [`staff:gold:${t}`, `Metal Wizard Staff, ${topperName(t)}`]),
];

/** The other things a human can carry: a book (open, to read), every hero (on the palm), the coins (between thumb and forefinger). */
const HUMAN_CARRIES = [
  ['book', 'Book of Madness, open'],
  ['book:shut', 'Book of Madness, shut'],
  ['bowling', 'Bowling ball'],
  ...HEROES.map(([name]) => [`hero:${name}`, `Hero: ${name}`]),
  // The planets, in glass, metal and resin.
  ...MOVING.filter(([name]) => /globe|earth|mars|moon|jupiter/.test(name)).map(([name]) => [`planet:${name}`, `Planet: ${name.replace('glass globe', 'glass earth')}`]),
  ['coin:claude', 'Coin: Claude'], ['coin:bitcoin', 'Coin: Bitcoin'], ['coin:political', 'Coin: political'],
];

/** Everything on the weapons shelf, and all else he can carry, for the human to hold. */
/**
 * The weapons that have their own modules rather than a place in the variants: the katana and the bat, and the props
 * made to be wielded as they are (a grip and a two-handed handling): the putter and the snow shovel. A strike sign is
 * carried up over the head, in one hand or in both, and says what its holder's controls have it say (`signUi`).
 */
const HUMAN_SPECIALS = [
  ['special:katana', 'Katana'], ['special:bat', 'Baseball Bat'], ['special:putter', 'Putter'], ['special:shovel', 'Snow Shovel'],
  ['special:sign', 'Strike Sign'], ['special:sign:both', 'Strike Sign, in both hands'],
];
/** The shields, each shape in wood and in steel, worn on either forearm. */
const HUMAN_SHIELDS = ['round', 'heater', 'kite', 'tower'].flatMap((shape) => [['wood', 'wooden'], ['steel', 'steel']].map(([material, name]) => [`shield:${shape}:${material}`, `Shield: ${shape}, ${name}`]));
const HUMAN_WEAPONS = [['none', 'Nothing'], ...WEAPON_ASSETS.map((w) => [w.factory, w.name]), ...HUMAN_SPECIALS, ...HUMAN_STAVES, ...HUMAN_SHIELDS, ...HUMAN_CARRIES];
/** What the shonen fighter can take in his fist or on his forearm: everything with a grip, and the shields (no balls, coins or books). */
const SHONEN_WEAPONS = [['none', 'Nothing'], ...WEAPON_ASSETS.map((w) => [w.factory, w.name]), ...HUMAN_SPECIALS, ...HUMAN_STAVES, ...HUMAN_SHIELDS];
/** What the left hand can hold besides: a one-handed weapon (dual wielding), a strike sign, a shield, a hero or a coin. */
const HUMAN_LEFT = [['none', 'Nothing'], ...WEAPON_ASSETS.filter((w) => w.hands !== 'two-handed').map((w) => [w.factory, w.name]), ['special:sign', 'Strike Sign'], ...HUMAN_SHIELDS, ...HUMAN_CARRIES.filter(([v]) => v !== 'book')];

/**
 * Something for the human to carry from a `HUMAN_CARRIES` choice, at the size it is held at: { thing, how, open }.
 * A hero is a ball about 9 cm across on the palm; a coin 2.5 cm across, pinched (and flipped with the `flip`
 * clip); the book 13 cm a page, open in both hands or shut in one.
 */
async function humanCarry(choice) {
  if (choice === 'book' || choice === 'book:shut') {
    const { createBook } = await import('../../../src/props/book.js');
    return { thing: createBook(GFX, { size: 0.45, pageCount: 60 }), how: 'book', open: choice === 'book' };
  }
  // At its real size, 8.5 inches across (21.6 cm), held as a bowler holds it.
  if (choice === 'bowling') return { thing: createBowlingBall(GFX, { radius: 0.108, widthSegments: 256, heightSegments: 192 }), how: 'bowl' };
  if (choice.startsWith('coin:')) {
    const kind = choice.slice(5);
    const radius = 0.0125;
    if (kind === 'claude') {
      const [{ createCoin }, texture] = await Promise.all([import('../../../src/props/coin.js'), import('../../../src/textures/coin/logo.js')]);
      return { thing: createCoin(GFX, { radius, logo: await texture.loadCoinLogo() }), how: 'pinch' };
    }
    const mod = kind === 'bitcoin' ? await import('../../../src/props/bitcoin-coin.js') : await import('../../../src/props/political-coin.js');
    return { thing: (kind === 'bitcoin' ? mod.createBitcoinCoin : mod.createPoliticalCoin)(GFX, { radius }), how: 'pinch' };
  }
  // A hero, or a planet, on the palm, made by the same builder as on its own shelf, exactly as it is shown there,
  // and only made smaller (its mists follow its size): a ball about 9 cm across (a planet 10). Still: it does not
  // turn in his hand.
  const planet = choice.startsWith('planet:');
  const make = planet ? MOVING.find(([name]) => `planet:${name}` === choice)[3] : HEROES.find(([name]) => `hero:${name}` === choice)[1];
  const made = await make({});
  if (made && 'spinRate' in made) made.spinRate = 0;
  // An avatar (Alan) held still: it does not look about or float in his hand.
  if (made?.made && 'still' in made.made) made.made.still = true;
  made?.pose?.(0);
  // The yarn ball, wound up: in a hand there is no route for its strand to lie along, so none of it is laid out.
  if (made?.laid && made?.ball) made.laid.visible = false;
  const object = objectOf(made);
  object.position.set(0, 0, 0);
  // Sized by what of it is drawn: not the glow round it (Alan's aura and Vibey's halos are sprites several times
  // their width), nor the part of a strand not yet laid (the yarn ball's runs the whole of its route).
  const size = drawnSize(object);
  object.scale.multiplyScalar((planet ? 0.1 : 0.09) / Math.max(...size));
  return { thing: object, how: 'palm' };
}

/** How big `object` is as drawn: its visible meshes (not sprites), each only as far as its draw range goes. */
function drawnSize(object) {
  object.updateMatrixWorld(true);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], v = new GFX.Vector3();
  object.traverseVisible((o) => {
    const g = o.geometry, p = g?.attributes?.position;
    if (!p || o.isSprite) return;
    const index = g.index?.array ?? null, { start = 0, count = Infinity } = g.drawRange ?? {};
    const to = Math.min(index ? index.length : p.count, start + count), step = Math.max(1, Math.floor((to - start) / 4000));
    for (let k = start; k < to; k += step) {
      const i = index ? index[k] : k;
      v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(o.matrixWorld);
      lo[0] = Math.min(lo[0], v.x); lo[1] = Math.min(lo[1], v.y); lo[2] = Math.min(lo[2], v.z);
      hi[0] = Math.max(hi[0], v.x); hi[1] = Math.max(hi[1], v.y); hi[2] = Math.max(hi[2], v.z);
    }
  });
  return Number.isFinite(lo[0]) ? hi.map((h, a) => h - lo[a]) : [0.1, 0.1, 0.1];
}

/** Something for a human's hand from a menu choice: a weapon, a staff, or anything carried. */
async function humanHeld(choice, weapons) {
  if (choice.startsWith('staff:')) return { thing: await humanStaff(choice), how: 'grip' };
  if (choice === 'special:katana') return { thing: (await import('../../../src/weapons/katana.js')).createKatana(GFX), how: 'grip' };
  if (choice === 'special:bat') return { thing: (await import('../../../src/weapons/bat.js')).createBaseballBat(GFX), how: 'grip' };
  if (choice === 'special:putter') return { thing: (await import('../../../src/props/putter.js')).createPutter(GFX), how: 'grip' };
  if (choice === 'special:shovel') return { thing: (await import('../../../src/props/snow-shovel.js')).createSnowShovel(GFX), how: 'grip' };
  if (choice.startsWith('special:sign')) return { thing: (await import('../../../src/props/strike-sign.js')).createStrikeSign(GFX, { hands: choice.endsWith('both') ? 'two-handed' : 'one-handed' }), how: 'grip' };
  if (choice.startsWith('shield:')) {
    const [, shape, material] = choice.split(':');
    return { thing: (await import('../../../src/weapons/shield.js')).createShield(GFX, { shape, material }), how: 'strap' };
  }
  if (choice === 'football') return { thing: (await import('../../../src/props/football.js')).createFootball(GFX), how: 'tuck' };
  if (HUMAN_CARRIES.some(([v]) => v === choice)) return humanCarry(choice);
  return { thing: weapons[choice](GFX, {}), how: 'grip' };
}

/** The controls for a strike sign in either of `holder`'s hands, there while it is: what it says, and all else about it. */
async function signUi(holder) {
  const { signControls } = await import('../../../src/props/strike-sign.js');
  return [['R', 'right'], ['L', 'left']].map(([hand, name]) => {
    const sign = () => { const thing = holder.held(hand); return thing?.kind === 'strike sign' ? thing : null; };
    return { type: 'section', label: `Sign in the ${name} hand`, open: true, when: () => Boolean(sign()), items: signControls(sign) };
  });
}

/** A staff from a `staff:wood|gold:topper` choice, its planet's maps loaded first if it has one. */
async function humanStaff(choice) {
  const [, kind, topper] = choice.split(':');
  const [{ createStaff }, planets] = await Promise.all([
    import('../../../src/weapons/staff.js'),
    import('../../../src/props/glass-planets.js'),
  ]);
  const planetMaps = planets.GLASS_PLANET_NAMES.includes(topper) ? { [topper]: await planets.loadGlassPlanetMaps(topper) } : {};
  return createStaff(GFX, { ...(kind === 'gold' ? { metal: 'gold' } : {}), topper, planetMaps });
}

/** The real-size, dressable humans, a man and a woman: the wardrobe, the look, the face and hands, and a weapon from the shelf to hold. */
function humanItems() {
  return [humanItem('male'), humanItem('female')];
}

/** One figure's item: `sex` 'male' (bearded) or 'female' (long blonde hair). */
function humanItem(sex) {
  const female = sex === 'female';
  return {
    id: female ? 'people/human-female' : 'people/human',
    category: 'People',
    group: 'people',
    name: female ? 'Human, female (dressable base)' : 'Human (dressable base)',
    source: 'people/human',
    kind: 'object',
    async build() {
      const [{ createHuman, CLIPS: clips, garmentsFor, wardrobeLooks, HAND_POSES, customizationFor, DEFAULT_OUTFIT, DEFAULT_OUTFIT_FEMALE }, { STANCES, MOVES, BOWS }, { DANCES }, weapons, metals] = await Promise.all([
        import('../../../src/people/human.js'),
        import('../../../src/people/human/martial.js'),
        import('../../../src/people/human/dance.js'),
        import('../../../src/weapons/variants.js'),
        import('../../../src/props/metalglobe.js'),
      ]);
      const man = createHuman(GFX, female ? { sex } : { beard: 'full' });
      let weapon = 'none', weaponL = 'none', attack = 'slash', handL = 'relaxed';
      const style = {};
      // (A staff, coin or hero may load first: only the latest choice for each hand is put in it.)
      const arming = { R: 0, L: 0 };
      const rearm = async (S = 'R') => {
        const mine = ++arming[S];
        const choice = S === 'R' ? weapon : weaponL;
        man.release(S);
        if (choice === 'none') return;
        const { thing, how, open = true } = await humanHeld(choice, weapons);
        if (mine !== arming[S]) return;
        // A book open takes both hands: whatever the left held is put down.
        if (how === 'book' && open) weaponL = 'none';
        man.hold(thing, { hand: S, how, open });
        // (A weapon made for two hands takes both: one in the other hand was put down.)
        if (!man.held(S === 'R' ? 'L' : 'R')) { if (S === 'R') weaponL = 'none'; else weapon = 'none'; }
      };
      const face = (key) => ({ type: 'range', label: key[0].toUpperCase() + key.slice(1), min: key === 'smile' || key === 'brows' ? -1 : 0, max: 1, step: 0.01, get: () => man.faceState[key], set: (v) => man.face({ [key]: v }) });
      const groups = customizationFor(sex);
      const measurements = () => `${man.height.toFixed(2)} m`;
      const resetBody = () => {
        const slots = groups.filter(g => g.group === 'Body' || g.group === 'Bust').flatMap(g => g.slots);
        man.customize(Object.fromEntries(slots.filter(s => s.key !== 'sex').map(s => [s.key, s.default])));
      };
      const wardrobe = garmentsFor(sex);
      const clothing = [
        ['Top', ['tshirt', 'dressShirt', 'campShirt', 'tank', 'giTop']],
        ['Sweater or hoodie', ['sweater', 'rollneck', 'hoodie']],
        ['Bottoms', ['jeans', 'trousers', 'chinos', 'joggers', 'shorts', 'giPants', 'skirt', 'miniSkirt']],
        ['Dress', ['dress', 'miniDress']],
        ['Jacket', ['jacket', 'jacketZipped', 'fieldJacket', 'varsityJacket', 'denimJacket', 'denimJacketButtoned', 'blazer', 'blazerButtoned']],
        ['Shoes', ['sneakers', 'dressShoes', 'boots']],
      ];
      const accessory = [['Hat', ['cap', 'beanie', 'fedora', 'cowboy', 'topHat']], ['Belt', ['belt', 'dressBelt']], ['Tie', ['tie']]];
      const baseLayers = [['Briefs', ['briefs']], ['Sports bra', ['bra']], ['Socks', ['socks']]];
      // (A dress takes a top and legs off itself: see slots.)
      const presets = {
        Default: sex === 'female' ? DEFAULT_OUTFIT_FEMALE : DEFAULT_OUTFIT,
        ...Object.fromEntries(Object.entries(wardrobeLooks(sex)).map(([name, pieces]) =>
          [name, sex === 'female' ? ['bra', ...pieces] : pieces])),
        'Business suit': [...(sex === 'female' ? ['bra'] : []), 'briefs', 'socks', 'dressShirt', 'tie', 'blazer', 'trousers', 'dressBelt', 'dressShoes'],
        Gi: ['briefs', ...(sex === 'female' ? ['bra'] : []), 'giTop', 'giPants', 'belt'],
        Casual: [...(sex === 'female' ? ['bra'] : []), 'briefs', 'socks', 'hoodie', 'jeans', 'sneakers', 'beanie'],
        Summer: [...(sex === 'female' ? ['bra'] : []), 'briefs', 'socks', 'tank', 'shorts', 'sneakers', 'cap'],
        ...(sex === 'female' ? { 'Sun dress': ['bra', 'briefs', 'dress', 'boots'], 'Skirt and jacket': ['bra', 'briefs', 'socks', 'tank', 'skirt', 'denimJacket', 'sneakers'] } : {}),
        Western: [...(sex === 'female' ? ['bra'] : []), 'briefs', 'socks', 'dressShirt', 'jeans', 'dressBelt', 'boots', 'cowboy'],
        'Bare': [],
      };
      const nice = (name) => name === 'tshirt' ? 'T-shirt' : name === 'giTop' ? 'Gi top' : name === 'giPants' ? 'Gi pants'
        : name.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
      const wardrobeFields = (fields) => fields.flatMap(([label, names]) => {
        const have = names.filter((name) => name in wardrobe);
        if (!have.length) return [];
        const own = () => have.find((name) => man.outfit.includes(name)) ?? 'none';
        if (have.length === 1) {
          const [name] = have;
          return [{ type: 'check', label, get: () => man.outfit.includes(name), set: (on) => (on ? man.wear(name) : man.remove(name)) }];
        }
        return [{
          type: 'select', label, options: [['none', 'None'], ...have.map((name) => [name, nice(name)])], get: own,
          set: (value) => {
            if (value !== 'none') man.wear(value);
            else if (own() !== 'none') man.remove(own());
          },
        }];
      });
      const field = (slot) => ({
        type: slot.type === 'choice' ? 'select' : slot.type, label: slot.label,
        options: slot.key === 'glasses' ? slot.options.map((value) => [value, nice(value)]) : slot.options,
        min: slot.min, max: slot.max, step: 0.01, disabled: !slot.ready,
        title: slot.ready ? '' : 'This control is not available yet',
        get: () => man.features[slot.key], set: (value) => man.customize({ [slot.key]: value }),
      });
      const glasses = groups.find(({ group }) => group === 'Accessories')?.slots.find(({ key }) => key === 'glasses');
      const currentPreset = () => Object.keys(presets).find((name) => {
        const outfit = presets[name];
        return outfit.length === man.outfit.length && outfit.every((garment) => man.outfit.includes(garment));
      }) ?? 'custom';
      const colors = [
        { type: 'color', label: 'T-shirt', get: () => man.look.shirt, set: (c) => man.setShirtColor(c) },
        { type: 'color', label: 'Jeans tint', get: () => man.look.denim, set: (c) => man.setJeansColor(c) },
        { type: 'color', label: 'Sneakers', get: () => man.look.shoe, set: (c) => man.setShoeColor(c) },
        { type: 'color', label: 'Suit and trousers', get: () => man.look.wool, set: (c) => man.setLook({ wool: c }) },
        { type: 'color', label: 'Dress shirt', get: () => man.look.poplin, set: (c) => man.setLook({ poplin: c }) },
        { type: 'color', label: 'Tie', get: () => man.look.tie, set: (c) => man.setLook({ tie: c }) },
        { type: 'color', label: 'Dress', get: () => man.look.dress, set: (c) => man.setLook({ dress: c }) },
        { type: 'color', label: 'Sweater', get: () => man.look.knit, set: (c) => man.setLook({ knit: c }) },
        { type: 'color', label: 'Hoodie', get: () => man.look.hoodie, set: (c) => man.setLook({ hoodie: c }) },
        { type: 'color', label: 'Tank top', get: () => man.look.tank, set: (c) => man.setLook({ tank: c }) },
        { type: 'color', label: 'Gi', get: () => man.look.gi, set: (c) => man.setLook({ gi: c }) },
        { type: 'color', label: 'Belt', get: () => man.look.belt, set: (c) => man.setLook({ belt: c }) },
        { type: 'color', label: 'Cap', get: () => man.look.cap, set: (c) => man.setLook({ cap: c }) },
        { type: 'color', label: 'Shorts', get: () => man.look.canvas, set: (c) => man.setLook({ canvas: c }) },
        ...Object.entries({ field: 'Field jacket', varsity: 'Varsity jacket', sleeves: 'Varsity sleeves',
          linen: 'Camp shirt', chino: 'Chinos', fleece: 'Joggers' }).map(([key, label]) =>
          ({ type: 'color', label, get: () => man.look[key], set: c => man.setLook({ [key]: c }) })),
        { type: 'color', label: 'Dress belt', get: () => man.look.beltLeather, set: (c) => man.setLook({ beltLeather: c }) },
        { type: 'color', label: 'Dress shoes', get: () => man.look.dressShoe, set: (c) => man.setLook({ dressShoe: c }) },
        { type: 'color', label: 'Boots', get: () => man.look.boot, set: (c) => man.setLook({ boot: c }) },
        { type: 'color', label: 'Cowboy hat', get: () => man.look.cowboyFelt, set: (c) => man.setLook({ cowboyFelt: c }) },
        { type: 'color', label: 'Top hat', get: () => man.look.topHatFelt, set: (c) => man.setLook({ topHatFelt: c }) },
        { type: 'color', label: 'Hat band', get: () => man.look.hatBand, set: (c) => man.setLook({ hatBand: c }) },
        { type: 'color', label: 'Beanie', get: () => man.look.beanie, set: (c) => man.setLook({ beanie: c }) },
        { type: 'color', label: 'Felt hats', get: () => man.look.felt, set: (c) => man.setLook({ felt: c }) },
      ];
      const ui = [
        { type: 'heading', label: 'Outfit' },
        { type: 'select', label: 'Preset', options: [['custom', 'Custom'], ...Object.keys(presets)], get: currentPreset,
          set: (name) => { if (presets[name]) man.dress(presets[name]); } },
        ...wardrobeFields(clothing),
        { type: 'section', label: 'Accessories', items: [...wardrobeFields(accessory), ...(glasses ? [field(glasses)] : [])] },
        { type: 'section', label: 'Base layers', items: wardrobeFields(baseLayers) },
        { type: 'section', label: 'Clothing colors', items: colors },
        { type: 'section', label: 'Appearance', items: groups.filter(({ group }) => group !== 'Accessories').map(({ group, slots }) => ({
          type: 'section', label: group, items: [
            ...(group === 'Body' ? [{ type: 'buttons', items: [{ label: 'Reset proportions', onClick: resetBody }] }, { type: 'readout', label: 'Standing height', get: measurements }] : []),
            ...slots.filter(({ key }) => key !== 'sex').map(field),
          ],
        })) },
      ];
      const motionUi = [
        { type: 'heading', label: 'Held items' },
        { type: 'select', label: 'Right hand item', options: HUMAN_WEAPONS, get: () => weapon, set: (v) => { weapon = v; rearm('R'); } },
        // The left hand's own: a second weapon to wield both, a hero or a coin (not while reading a book).
        { type: 'select', label: 'Left hand item', options: HUMAN_LEFT, get: () => weaponL, set: (v) => { weaponL = v; if (weapon === 'book') { weapon = 'none'; man.release('R'); } rearm('L'); } },
        ...await signUi(man),
        { type: 'heading', label: 'Moves and poses' },
        { type: 'select', label: 'Attack move', clip: 'attack', options: ['slash', 'chop', 'thrust', 'smite', 'punch', 'shove', ...MOVES], get: () => attack, set: (v) => { attack = v; style.attack = v; } },
        // The fighting clips: `stance` holds this form, `attack` makes the move from it, `bow` the bow.
        { type: 'select', label: 'Stance', options: ['(the move\'s own)', ...STANCES], get: () => style.stance ?? '(the move\'s own)', set: (v) => { style.stance = STANCES.includes(v) ? v : undefined; } },
        { type: 'select', label: 'Lead foot', options: ['as written', 'L', 'R'], get: () => style.lead ?? 'as written', set: (v) => { style.lead = v === 'as written' ? undefined : v; } },
        { type: 'select', label: 'Dance', clip: 'dance', options: DANCES, get: () => style.dance ?? DANCES[0], set: (v) => { style.dance = v; } },
        { type: 'select', label: 'Bow', clip: 'bow', options: Object.keys(BOWS), get: () => style.bow ?? 'rei', set: (v) => { style.bow = v; } },
        { type: 'select', label: 'Left hand pose', options: Object.keys(HAND_POSES), get: () => handL, set: (v) => { handL = v; man.hands(v, { hand: 'L' }); } },
        { type: 'section', label: 'Face pose', items: [
          face('jaw'), face('blink'), face('smile'), face('brows'),
          { type: 'range', label: 'Look', min: -0.6, max: 0.6, step: 0.01, get: () => man.faceState.look[0], set: (v) => man.face({ look: [v, man.faceState.look[1]] }) },
        ] },
        ...musicUi(man),
        ...rideUi(man),
      ];
      // The weapon's ready stance and swing come from the style the human is posed with.
      const pose = (s) => man.pose(s);
      man.setStyle(style);
      return {
        object: stageOf(man),
        pose,
        clips,
        ui,
        motionUi,
        environment: metals.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        info: { Source: 'people/human', get Height() { return measurements(); }, get Outfit() { return man.outfit.join(', '); }, Bones: man.skeleton.names.length, ...countOf(man.group) },
      };
    },
  };
}

/** The robot: a slim humanoid machine on the human's rig, its shell resin, metal or wood and its frame metal; each chosen live. */
/** The vehicles you drive (src/vehicles): each stands still in the viewer, and its clips run the same driving model a game does. */
const VEHICLE_PAINTS = Object.assign(['white', 'red', 'blue', 'green', 'yellow', 'black'], { default: 'white' });
const VEHICLE_PAINT = { white: '#f4f5f6', red: '#c8382c', blue: '#2c5fc8', green: '#2f8f4e', yellow: '#e0b020', black: '#26292d' };
const VEHICLE_WHEELS = Object.assign(['treaded', 'classic'], { default: 'treaded' });
/** What the driver does in each clip: { throttle, brake, steer (+ left), handbrake }. */
const VEHICLE_CLIPS = {
  idle: {},
  drive: { throttle: 1 },
  'turn left': { throttle: 1, steer: 1 },
  'turn right': { throttle: 1, steer: -1 },
  reverse: { brake: 1 },
};

function vehicleItem({ id, name, create, dimensions, drive }) {
  return {
    id: `vehicles/${id}`, category: 'Vehicles', group: 'vehicles', name, source: `vehicles/${id}`, kind: 'object',
    options: { paint: VEHICLE_PAINTS, wheels: VEHICLE_WHEELS },
    async build({ paint = 'white', wheels = 'treaded' } = {}) {
      const vehicle = create(GFX, { paint: VEHICLE_PAINT[paint] ?? VEHICLE_PAINT.white, wheels });
      let clip = 'idle', last = 0;
      // The vehicle is driven with the game's own update and held where it is, so the wheels roll and steer as they do in a game.
      const pose = ({ clip: now = 'idle', time = 0 }) => {
        if (now !== clip) { clip = now; vehicle.reset(); last = time; }
        const dt = Math.max(0, time - last);
        last = time;
        vehicle.update(dt, VEHICLE_CLIPS[clip] ?? {});
        vehicle.group.position.set(0, 0, 0);
        vehicle.group.rotation.y = 0;
      };
      pose({ clip: 'idle', time: 0 });
      return {
        object: vehicle.group, pose, clips: Object.keys(VEHICLE_CLIPS),
        info: {
          Source: `vehicles/${id}`, Wheels: `${vehicle.wheels.length} (${vehicle.steeredWheels.length} steer)`,
          Length: `${dimensions.length} m`, 'Top speed': `${Math.round(drive.maxForward * 3.6)} km/h`, ...countOf(vehicle.group),
        },
      };
    },
  };
}

const TANK_PAINTS = { olive: '#5d6148', gray: '#5b6168', desert: '#a48c62', snow: '#d3d6d6' };
/** The tank, in any army's paint. */
const tankItem = () => ({
  id: 'vehicles/tank', category: 'Vehicles', group: 'vehicles', name: 'Tank', source: 'vehicles/tank', kind: 'object',
  options: { paint: Object.keys(TANK_PAINTS) },
  async build({ paint = 'olive' } = {}) {
    const tank = createTank(GFX, { color: TANK_PAINTS[paint] ?? TANK_PAINTS.olive });
    let last = 0;
    const pose = ({ clip = 'idle', time = 0 }) => {
      const dt = Math.max(0, time - last), beat = time % 3;
      last = time;
      if (clip === 'drive') tank.roll(3 * dt);
      tank.aim(clip === 'aim' ? 0.9 * Math.sin(time * 0.7) : 0, clip === 'aim' ? 0.1 + 0.12 * Math.sin(time * 1.1) : 0);
      tank.kick(clip === 'fire' ? Math.max(0, 1 - beat * 1.6) ** 2 : 0);
    };
    pose({});
    return { object: tank.group, pose, clips: ['idle', 'drive', 'aim', 'fire'], info: { Source: 'vehicles/tank', Length: `${TANK_DIMENSIONS.length} m`, ...countOf(tank.group) } };
  },
});

const vehicleItems = () => [
  vehicleItem({ id: 'electric-car', name: 'Electric car', create: createElectricCar, dimensions: ELECTRIC_CAR, drive: ELECTRIC_CAR_DRIVE }),
  vehicleItem({ id: 'electric-bus', name: 'Electric bus', create: createElectricBus, dimensions: ELECTRIC_BUS, drive: ELECTRIC_BUS_DRIVE }),
  vehicleItem({ id: 'freighter', name: 'Electric freighter', create: createFreighter, dimensions: FREIGHTER, drive: FREIGHTER_DRIVE }),
  tankItem(),
];

const BOAT_CLIPS = { idle: {}, 'half ahead': { throttle: 0.4 }, 'full ahead': { throttle: 1 }, 'hard to port': { throttle: 0.6, steer: 1 }, 'hard to starboard': { throttle: 0.6, steer: -1 }, astern: { throttle: -0.35 } };

/** The fishing boats, each in any colors, scheme and finish, with any motor on it. */
const boatItems = () => Object.entries(BOATS).map(([kind, { label, about }]) => ({
  id: `vehicles/boats/${kind}`, category: 'Vehicles', group: 'boats', name: `${label} (${about})`, source: `vehicles/boats/${kind}`, kind: 'object',
  options: {
    palette: ['own', ...Object.keys(BOAT_PALETTES)], scheme: ['own', ...BOAT_SCHEMES], finish: ['own', ...BOAT_FINISHES],
    ...(/drift|kayak|canoe/.test(kind) ? {} : { motor: Object.keys(MOTOR_MAKES), power: ['own', ...MOTOR_POWERS.map(String)], blades: PROP_BLADES.map(String) }),
  },
  async build({ palette = 'own', scheme = 'own', finish = 'own', motor = 'Mercurial', power = 'own', blades = '3' } = {}) {
    const own = Object.fromEntries(Object.entries({ palette, scheme, finish }).filter(([, v]) => v !== 'own'));
    const boat = await createBoat(GFX, kind, { ...own, name: 'Reel Talk', motor: { make: motor, blades: Number(blades), ...(power === 'own' ? {} : { hp: Number(power) }) } });
    let clip = 'idle', last = 0;
    // (Driven as a game drives it, and held where it is.)
    const pose = ({ clip: now = 'idle', time = 0 }) => {
      if (now !== clip) { clip = now; boat.place(0, 0, 0); last = time; }
      boat.update(Math.max(0, time - last), BOAT_CLIPS[clip] ?? {});
      last = time;
      boat.group.position.set(0, boat.group.position.y, 0);
      boat.group.rotation.y = 0;
    };
    return { object: boat.group, pose, clips: Object.keys(BOAT_CLIPS), info: { Source: `vehicles/boats#createBoat('${kind}')`, Length: `${boat.info.length} m`, 'Top speed': `${Math.round(boat.topSpeed * 2.237)} mph`, ...countOf(boat.group) } };
  },
}));

/** The tackle: rods with their reels, lures, and what they catch. */
const fishingItems = () => [
  ...Object.entries(ROD_TYPES).map(([type, { label }]) => ({
    id: `fishing/rod-${type}`, category: 'Props', group: 'fishing', name: `${label} rod`, source: 'fishing/rod', kind: 'object',
    options: { palette: Object.keys(ROD_PALETTES), grip: ROD_GRIPS, power: ['medium', ...Object.keys(ROD_POWERS).filter((k) => k !== 'medium')], action: ['fast', ...Object.keys(ROD_ACTIONS).filter((k) => k !== 'fast')] },
    async build({ palette = 'whistle', grip = 'cork', power = 'medium', action = 'fast' } = {}) {
      const rod = createRod(GFX, { type, palette, grip, power, action });
      let last = 0;
      const pose = ({ clip = 'idle', time = 0 }) => { const dt = Math.max(0, time - last); last = time; rod.load([0, 0, -1], clip === 'fight' ? 0.55 + 0.2 * Math.sin(time * 5) : 0); if (clip !== 'idle') rod.crank(dt * 9); };
      return { object: rod.group, pose, clips: ['idle', 'wind', 'fight'], info: { Source: `fishing/rod#createRod('${type}')`, ...countOf(rod.group) } };
    },
  })),
  {
    id: 'props/ram', category: 'Props', group: 'props', name: 'Stick of RAM', source: 'props/ram', kind: 'object',
    options: { glow: ['#4dffc4', '#ff7a2c', '#6ea8ff', '#ff4fa0', '#ffffff'] },
    async build({ glow = '#4dffc4' } = {}) {
      const { createRam } = await import('../../../src/props/ram.js');
      const ram = createRam(GFX, { glow }), object = new GFX.Group(), stick = ram.stick();
      stick.position.y = 0.02;
      object.add(stick);
      return { object, pose: ({ time = 0 }) => ram.setGlow(1.6 + 0.5 * Math.sin(time * 3)), clips: ['idle'], dispose: ram.dispose, info: { Source: 'props/ram#createRam', ...countOf(object) } };
    },
  },
  ...Object.entries(LURES).map(([kind, { label, pattern: own }]) => ({
    id: `fishing/lure-${kind}`, category: 'Props', group: 'fishing', name: label, source: 'fishing/lures', kind: 'object',
    options: { pattern: [own, ...Object.keys(LURE_PATTERNS).filter((k) => k !== own)] },
    async build({ pattern = own } = {}) {
      const lure = createLure(GFX, kind, { pattern });
      let last = 0;
      return { object: lure.group, pose: ({ clip = 'swim', time = 0 }) => { lure.update(Math.max(0, time - last), clip === 'swim' ? 1.2 : 0); last = time; }, clips: ['swim', 'still'], info: { Source: `fishing/lures#createLure('${kind}')`, ...countOf(lure.group) } };
    },
  })),
  ...Object.entries(FISH).map(([kind, { label }]) => ({
    id: `fishing/fish-${kind}`, category: 'Props', group: 'fish', name: label, source: 'fishing/fish', kind: 'object',
    async build() {
      const fish = createFish(GFX, kind);
      let last = 0;
      return { object: fish.group, pose: ({ clip = 'swim', time = 0 }) => { fish.swim(Math.max(0, time - last), { swim: 1, thrash: 3 }[clip] ?? 0); fish.gape(clip === 'swim' ? 0.1 : 0.7); last = time; }, clips: ['swim', 'thrash', 'held'], info: { Source: `fishing/fish#createFish('${kind}')`, ...countOf(fish.group) } };
    },
  })),
];

/** The hero, or somebody made of him: `villain` is Ram Stealin' Sam. */
function costumedHeroItem(figure, villain = false) {
  if (villain) {
    return figureItem({ id: 'people/ram-stealin-sam', group: 'people', name: 'Ram Stealin\' Sam', source: 'people/ram-stealin-sam' }, async () => {
      const { createRamStealinSam } = await import('../../../src/people/ram-stealin-sam.js');
      const hero = await createRamStealinSam(GFX, { includeWardrobe: true });
      return { hero, edit: (root, tools) => editHero(hero, root, tools) };
    });
  }
  const female = figure === 'female';
  return figureItem({ id: `people/hero${female ? '-female' : ''}`, group: 'people', name: female ? 'Lovelace' : 'Captain Claude', source: 'people/hero' }, async () => {
    const { createHero } = await import('../../../src/people/hero.js');
    const hero = await createHero(GFX, { figure, includeWardrobe: true });
    return { hero, edit: (root, tools) => editHero(hero, root, tools) };
  });
}

/** The American football player, on either figure, every piece of the gear to change, a ball among what the hands can hold. */
function footballPlayerItem(figure) {
  const female = figure === 'female';
  return figureItem({ id: `people/football-player${female ? '-female' : ''}`, group: 'people', name: `Football player${female ? ', female' : ''}`, source: 'people/football' }, async () => {
    const { createFootballPlayer, FOOTBALL_POSITIONS: positions, FOOTBALL_TEAMS: teams } = await import('../../../src/people/football.js');
    const hero = await createFootballPlayer(GFX, { figure, ...(female ? { team: 'Marlins', number: 7 } : {}) });
    // He starts with the ball, and is given it again for a throw or a catch.
    const ball = await humanHeld('football');
    hero.hold(ball.thing);
    return { hero, edit: (root, tools) => editPlayer(hero, root, tools, { teams, positions }), holding: { R: 'football' }, ball: ball.thing };
  }, [['football', 'Football']]);
}

/** Has `hero` drop his gloves and his stick when a fight starts, and take back what he dropped, the stick by `hold(stick)`, when it is over. */
function bareHanded(hero, plays, hold) {
  let dropped = null;
  return ({ clip }) => {
    const fights = plays[clip]?.kind === 'fight';
    if (fights && !dropped && hero.gear.Gloves !== 'None') dropped = { stick: hero.dropGloves() };
    else if (dropped && !fights && plays[clip]?.kind !== 'hurt') {
      const { stick } = dropped;
      dropped = null;
      hero.pullGloves();
      if (stick) hold(stick);
    }
  };
}

/** Somebody for a hockey player to check and to fight, built by `make` when he is asked for: his menu, and `answer(state)`, what he makes of what `hero` does. */
function rivalOf(hero, plays, make) {
  let other = 'none', foe = null, coming = null;
  return {
    menu: { type: 'select', label: 'Checks and fights', options: [['none', 'Nobody'], ['foe', 'An opponent'], ['turtle', 'One who turtles']], get: () => other, async set(value) {
      other = value;
      if (value === 'none') { foe?.group.removeFromParent(); return; }
      coming ??= make();
      foe = await coming;
      if (other === 'none') return;
      foe.group.rotation.y = Math.PI;
      hero.group.add(foe.group);
    } },
    /** He stands where the play has him, and takes what he is given. */
    answer(state) {
      const play = plays[state.clip], up = foe && foe.group.parent && play && ['check', 'fight'].includes(play.kind);
      if (foe) foe.group.visible = Boolean(up);
      if (!up) return {};
      const fight = play.kind === 'fight', t = state.t ?? 0, down = state.clip === 'takedown', turtles = fight && other === 'turtle';
      const struck = play.contact != null && (play.aim !== 'jersey' || down) && t > play.contact, after = struck ? (t - play.contact) * play.seconds : 0, hurt = down ? 'fall' : fight ? 'rocked' : 'checked';
      foe.group.position.z = (turtles ? 1.25 : play.reach + (down ? 0.5 * Math.min(1, after / 0.7) : 0)) / hero.group.scale.z;
      if (turtles) foe.pose({ clip: 'turtle', time: state.time ?? 0 });
      else foe.pose(struck ? { clip: hurt, t: Math.min(1, after / plays[hurt].seconds) } : { clip: fight ? 'squareoff' : 'glide', time: state.time ?? 0 });
      return { foe };
    },
    dispose() { foe?.dispose(); },
  };
}

/** The ice hockey player: his gear, a stick and a puck, and somebody to check and to fight. */
function hockeyPlayerItem() {
  return figureItem({ id: 'people/hockey-player', group: 'people', name: 'Hockey player', source: 'people/hockey' }, async () => {
    const [{ createHockeyPlayer, HOCKEY_PLAYS: plays, HOCKEY_POSITIONS: positions, HOCKEY_TEAMS: teams }, { createHockeyStick, createPuck, HOCKEY_STICK_PALETTES }] = await Promise.all([import('../../../src/people/hockey.js'), import('../../../src/props/hockey.js')]);
    const hero = await createHockeyPlayer(GFX);
    const stick = createHockeyStick(GFX, { length: hero.stickLength }), puck = createPuck(GFX);
    const set = { how: 'ready', side: 'auto', palette: 'carbon' };
    hero.hold(stick);
    hero.control(puck);
    const rival = rivalOf(hero, plays, () => createHockeyPlayer(GFX, { team: 'Polars', number: 4, gear: { Gloves: 'None', Face: 'None' } }));
    const motion = [
      heading('Hockey'),
      { type: 'select', label: 'Stick', options: [['ready', 'In both hands'], ['carry', 'Carried'], ['none', 'Put down']], get: () => (hero.stick ? set.how : 'none'), set(how) {
        if (how === 'none') { hero.release(hero.held('R') === stick ? 'R' : 'L'); return; }
        set.how = how;
        hero.hold(stick, { how });
      } },
      { type: 'select', label: 'Shoots', options: [['right', 'Right'], ['left', 'Left']], get: () => stick.shoots, set(v) { stick.setShoots(v); if (hero.stick) hero.hold(stick, { how: set.how }); } },
      { type: 'select', label: 'Stick colors', options: Object.keys(HOCKEY_STICK_PALETTES), get: () => set.palette, set(v) { set.palette = v; stick.setPalette(v); } },
      { type: 'select', label: 'Puck', options: [['on', 'On his blade'], ['off', 'None']], get: () => (hero.puck ? 'on' : 'off'), set: (v) => (v === 'on' ? hero.control(puck) : hero.losePuck()) },
      { type: 'select', label: 'Gloves', options: [['on', 'On'], ['off', 'Dropped']], get: () => (hero.gear.Gloves === 'None' ? 'off' : 'on'), set: (v) => (v === 'on' ? hero.pullGloves() : hero.dropGloves()) },
      { type: 'select', label: 'Hits from', options: [['auto', 'His own side'], ['left', 'Left'], ['right', 'Right']], get: () => set.side, set: (v) => { set.side = v; } },
      rival.menu,
    ];
    const bare = bareHanded(hero, plays, (thing) => hero.hold(thing, { how: set.how }));
    const drive = (state) => { bare(state); return { ...state, ...(set.side === 'auto' ? {} : { side: set.side }), ...rival.answer(state) }; };
    return { hero, edit: (root, tools) => editPlayer(hero, root, tools, { teams, positions: Object.fromEntries(Object.entries(positions).filter(([name]) => name !== 'Goalie')), sport: 'hockey' }), motion, drive, tidy() { stick.dispose(); puck.dispose(); rival.dispose(); } };
  });
}

/** The hockey goalie: his gear, his stick, and shots to stop. */
function hockeyGoalieItem() {
  return figureItem({ id: 'people/hockey-goalie', group: 'people', name: 'Hockey goalie', source: 'people/hockey' }, async () => {
    const [{ createHockeyPlayer, HOCKEY_PLAYS: plays, HOCKEY_POSITIONS: { Goalie }, HOCKEY_TEAMS: teams }, { createGoalieStick, createPuck, HOCKEY_STICK_PALETTES }] = await Promise.all([import('../../../src/people/hockey.js'), import('../../../src/props/hockey.js')]);
    const hero = await createHockeyPlayer(GFX, Goalie), stick = createGoalieStick(GFX), puck = createPuck(GFX), set = { how: 'ready', side: 'auto', palette: 'carbon' };
    hero.hold(stick);
    hero.control(puck);
    // The other goalie, come the length of the ice.
    const rival = rivalOf(hero, plays, async () => { const foe = await createHockeyPlayer(GFX, { ...Goalie, team: 'Reds', number: 30 }); foe.dropGloves(); return foe; });
    const motion = [
      heading('Goal'),
      { type: 'select', label: 'Stick', options: [['ready', 'On the ice'], ['carry', 'Carried'], ['none', 'Put down']], get: () => (hero.stick ? set.how : 'none'), set(how) {
        if (how === 'none') { hero.release(hero.held('R') === stick ? 'R' : 'L'); return; }
        set.how = how;
        hero.hold(stick, { how });
      } },
      { type: 'select', label: 'Catches', options: [['Left', 'Left'], ['Right', 'Right']], get: () => hero.gear.Catches, set(v) { stick.setShoots(v.toLowerCase()); hero.setGear({ Catches: v }); if (hero.stick) hero.hold(stick, { how: set.how }); } },
      { type: 'select', label: 'Stick colors', options: Object.keys(HOCKEY_STICK_PALETTES), get: () => set.palette, set(v) { set.palette = v; stick.setPalette(v); } },
      { type: 'select', label: 'Puck', options: [['on', 'In play'], ['off', 'None']], get: () => (hero.puck ? 'on' : 'off'), set: (v) => (v === 'on' ? hero.control(puck) : hero.losePuck()) },
      { type: 'select', label: 'Gloves', options: [['on', 'On'], ['off', 'Dropped']], get: () => (hero.gear.Gloves === 'None' ? 'off' : 'on'), set: (v) => (v === 'on' ? hero.pullGloves() : hero.dropGloves()) },
      { type: 'select', label: 'Goes to', options: [['auto', 'His own side'], ['left', 'Left'], ['right', 'Right']], get: () => set.side, set: (v) => { set.side = v; } },
      rival.menu,
    ];
    const bare = bareHanded(hero, plays, (thing) => hero.hold(thing, { how: set.how }));
    const drive = (state) => { bare(state); return { ...state, ...(set.side === 'auto' ? {} : { side: set.side }), ...rival.answer(state) }; };
    return { hero, edit: (root, tools) => editPlayer(hero, root, tools, { teams, positions: { Goalie }, sport: 'hockey goalie' }), motion, drive, tidy() { stick.dispose(); puck.dispose(); rival.dispose(); } };
  });
}

/** The referee, for either game, on either figure. */
function refereeItem(sport, figure) {
  const female = figure === 'female', game = sport[0].toUpperCase() + sport.slice(1);
  return figureItem({ id: `people/${sport}-referee${female ? '-female' : ''}`, group: 'people', name: `${game} referee${female ? ', female' : ''}`, source: 'people/referee' }, async () => {
    const { createReferee, REFEREE_LOOKS, REFEREE_POSITIONS } = await import('../../../src/people/referee.js');
    const hero = await createReferee(GFX, { sport, figure });
    let side = 'right';
    const motion = [heading('Signals'), { type: 'select', label: 'Signals with', options: [['right', 'Right arm'], ['left', 'Left arm']], get: () => side, set: (v) => { side = v; } }];
    return { hero, edit: (root, tools) => editPlayer(hero, root, tools, { teams: REFEREE_LOOKS[sport], positions: REFEREE_POSITIONS[sport], sport: `${sport} referee` }), motion, drive: (state) => ({ ...state, side }) };
  });
}

/** The soldier, on either figure, his rifle in his hands. */
function soldierItem(figure) {
  const female = figure === 'female';
  return figureItem({ id: `people/soldier${female ? '-female' : ''}`, group: 'people', name: `Soldier${female ? ', female' : ''}`, source: 'people/soldier' }, async () => {
    const [{ createSoldier, SOLDIER_ARMIES, SOLDIER_ROLES }, { createRifle }] = await Promise.all([import('../../../src/people/soldier.js'), import('../../../src/weapons/rifle.js')]);
    const hero = await createSoldier(GFX, { figure });
    hero.hold(createRifle(GFX));
    return { hero, edit: (root, tools) => editPlayer(hero, root, tools, { teams: SOLDIER_ARMIES, positions: SOLDIER_ROLES, sport: 'soldier' }) };
  });
}

/** The spaceman, a ballplayer in a pressure suit, on either figure. */
function spacemanItem(figure) {
  const female = figure === 'female';
  return figureItem({ id: `people/spaceman${female ? '-female' : ''}`, group: 'people', name: `Spaceman${female ? ', female' : ''}`, source: 'people/spaceman' }, async () => {
    const { createSpaceman, SPACEMAN_POSITIONS, SPACEMAN_TEAMS } = await import('../../../src/people/spaceman.js');
    const hero = await createSpaceman(GFX, { figure });
    return { hero, edit: (root, tools) => editPlayer(hero, root, tools, { teams: SPACEMAN_TEAMS, positions: SPACEMAN_POSITIONS, sport: 'spaceman' }) };
  });
}

/** The figure skater, on either figure, and somebody to use it all on. */
function figureSkaterItem(figure) {
  const male = figure === 'male';
  return figureItem({ id: `people/figure-skater${male ? '-male' : ''}`, group: 'people', name: `Figure skater${male ? ', male' : ''}`, source: 'people/figure-skater' }, async () => {
    const { createFigureSkater, FIGURE_PLAYS: plays, FIGURE_SKATER_LOOKS, FIGURE_SKATER_STYLES } = await import('../../../src/people/figure-skater.js');
    const hero = await createFigureSkater(GFX, { figure, look: male ? 'Moonlight Sonata' : 'Black Swan' });
    let side = 'right';
    // Somebody to use the rest of it on: she stands where a blow lands best, and takes it.
    let other = 'none', foe = null, coming = null;
    const motion = [
      heading('Skating'), { type: 'select', label: 'Free leg', options: [['right', 'Right'], ['left', 'Left']], get: () => side, set: (v) => { side = v; } },
      { type: 'select', label: 'Attacks', options: [['none', 'Nobody'], ['foe', 'A rival']], get: () => other, async set(value) {
        other = value;
        if (value === 'none') { foe?.group.removeFromParent(); return; }
        coming ??= createFigureSkater(GFX, { look: male ? 'Firebird' : 'Snowdrop' });
        foe = await coming;
        if (other === 'none') return;
        foe.group.rotation.y = Math.PI;
        hero.group.add(foe.group);
      } },
    ];
    function drive(state) {
      const play = plays[state.clip], up = Boolean(foe?.group.parent && play?.reach);
      if (foe) foe.group.visible = up;
      if (!up) return { ...state, side };
      const lands = play.contact ?? play.hits.findLast((h) => h <= (state.t ?? 0)) ?? play.hits[0], after = ((state.t ?? 0) - lands) * play.seconds;
      foe.group.position.z = play.reach / hero.group.scale.z;
      foe.pose(after > 0 && after < plays.hit.seconds ? { clip: 'hit', t: after / plays.hit.seconds } : { clip: 'ready', time: state.time ?? 0 });
      return { ...state, side, foe };
    }
    return { hero, edit: (root, tools) => editPlayer(hero, root, tools, { teams: FIGURE_SKATER_LOOKS, positions: FIGURE_SKATER_STYLES, sport: 'figure skater' }), motion, drive, tidy: () => foe?.dispose() };
  });
}

/** Somebody on the heroes' body: `make` gives { hero, edit }, `carries` what else the hands can take. It may give `motion`, more controls; `drive(state)`, what a pose is changed to; and `tidy()`, for what else it made. */
function figureItem({ id, group, name, source }, make, carries = []) {
  const [first, ...others] = HUMAN_WEAPONS, [none, ...left] = HUMAN_LEFT;
  return {
    id, category: 'People', group, name, source, kind: 'object',
    async build() {
      const { hero, edit, holding = {}, ball = null, motion = [], drive = (state) => state, tidy = null } = await make();
      const weapons = await import('../../../src/weapons/variants.js');
      const { CLIPS } = await import('../../../src/people/human.js');
      const clips = [...new Set([...CLIPS, ...hero.clips])];
      const loops = Object.fromEntries(clips.map((clip) => [clip, hero.duration(clip)]));
      // Leave room for the recovery when previewing one-shot takes repeatedly.
      loops.ko = loops.knockdown = 2.3;
      loops.noto = 1.8;
      const style = { attack: 'slash', dance: 'bounce', bow: 'rei', flight: 'hover' };
      const { attacks, stances, dances, flights = [], bows, hands } = hero.actions;
      const items = { L: 'none', R: 'none', ...holding }, pending = { L: 0, R: 0 };
      let disposed = false;
      function equip(hand, label, options) {
        const other = hand === 'L' ? 'R' : 'L';
        return { type: 'select', label, options, get: () => items[hand], set: async (value) => {
          const ticket = ++pending[hand];
          items[hand] = value;
          hero.release(hand);
          // (A ball in both hands has gone from the other too.)
          if (ball && items[other] === 'football' && !hero.ball) items[other] = 'none';
          if (value === 'none') return;
          const { thing, how, open = true } = await humanHeld(value, weapons);
          if (ticket !== pending[hand] || disposed) return;
          if (ball && value === 'football') Object.assign(carrying, { how, hand });
          if (items[other] === 'book' || (how === 'book' && open)) hero.release(other);
          hero.hold(thing, { hand, how, open });
          if (!hero.held(other)) items[other] = 'none';
        } };
      }
      /** How the football is held, and in which hand. */
      const carrying = { how: 'tuck', hand: 'R' };
      function carry(change) {
        Object.assign(carrying, change);
        for (const hand of ['L', 'R']) {
          pending[hand]++;
          if (hero.ball || hand === carrying.hand || carrying.how === 'ready') items[hand] = 'none';
        }
        hero.hold(hero.ball ?? ball, carrying);
        items[carrying.hand] = 'football';
      }
      const ballUi = ball ? [
        heading('Football'),
        { type: 'select', label: 'Ball', options: [['tuck', 'Tucked away'], ['ready', 'Ready to pass'], ['grip', 'In one hand']], get: () => carrying.how, set: (how) => carry({ how }) },
        { type: 'select', label: 'Ball hand', options: [['R', 'Right'], ['L', 'Left']], get: () => carrying.hand, set: (hand) => carry({ hand }) },
      ] : [];
      const select = (label, key, options) => ({
        type: 'select', label, options, clip: key === 'lead' ? undefined : key === 'flight' ? 'fly' : key, get: () => style[key] ?? 'auto',
        set(value) {
          style[key] = value === 'auto' ? undefined : value;
          changed = true;
        },
      });
      function handPose(hand) {
        let shape = 'relaxed';
        return { type: 'select', label: hand === 'L' ? 'Left hand pose' : 'Right hand pose', options: hands,
          get: () => shape, set(v) { shape = v; hero.hands(v, { hand }); } };
      }
      const motionUi = [
        ...motion, ...ballUi, heading('Held items'), equip('R', 'Right hand item', [first, ...carries, ...others]), equip('L', 'Left hand item', [none, ...carries, ...left]),
        ...await signUi(hero),
        heading('Moves and poses'), select('Attack move', 'attack', attacks), select('Stance', 'stance', ['auto', ...stances]),
        select('Lead foot', 'lead', ['auto', 'L', 'R']), select('Dance', 'dance', dances),
        ...(flights.length ? [select('Flight', 'flight', flights)] : []),
        select('Bow', 'bow', bows), handPose('R'), handPose('L'),
        ...musicUi(hero),
        ...rideUi(hero),
      ];
      const ui = [{ type: 'editor', mount: edit }];
      let previous, changed = false, start = -Infinity;
      hero.setStyle({ ...style });
      function pose({ clip, t, time, speed, paused }) {
        if (previous !== clip || changed) {
          // Snapshot before replacing a style, including interrupted blends.
          if (previous && !paused) {
            hero.freeze();
            start = time;
          } else start = -Infinity;
          if (changed) hero.setStyle({ ...style });
          if (ball && !hero.ball && (clip === 'throw' || clip === 'catch')) carry({});
          previous = clip;
          changed = false;
        }
        const state = { clip, t: t / loops[clip], time, speed, loop: true };
        const u = (time - start) / 0.16;
        if (u >= 0 && u < 1) {
          state.from = 'frozen';
          state.mix = u * u * (3 - 2 * u);
        }
        return hero.livePose(drive(state));
      }
      return {
        object: stageOf(hero), clips, loops, ui, motionUi, dispose() { disposed = true; hero.dispose(); ball?.dispose(); tidy?.(); },
        pose,
        info: { Source: source, get Height() { return `${hero.height} m`; }, Bones: hero.skeleton.names.length, ...countOf(hero.group) },
      };
    },
  };
}

function robotItem() {
  return {
    id: 'people/robot',
    category: 'People',
    group: 'people',
    name: 'Robot (resin, metal or wood)',
    source: 'people/robot',
    kind: 'object',
    async build() {
      const [{ createRobot, RESIN_COLORS, SHELLS }, { ROBOT_BUILDS }, { CLIPS: clips }, { STANCES, MOVES, BOWS }, { DANCES }, weapons, metals, { WOOD_SPECIES }] = await Promise.all([
        import('../../../src/people/robot.js'),
        import('../../../src/people/robot-build.js'),
        import('../../../src/people/human.js'),
        import('../../../src/people/human/martial.js'),
        import('../../../src/people/human/dance.js'),
        import('../../../src/weapons/variants.js'),
        import('../../../src/props/metalglobe.js'),
        import('../../../src/textures/wood.js'),
      ]);
      const bot = createRobot(GFX, {});
      const style = {};
      let weapon = 'none', weaponL = 'none', attack = 'slash';
      // (A weapon may load after a later choice: only the latest for each hand is put in it.)
      const arming = { R: 0, L: 0 };
      const rearm = async (S = 'R') => {
        const mine = ++arming[S];
        const choice = S === 'R' ? weapon : weaponL;
        bot.release(S);
        if (choice === 'none') return;
        const { thing, how, open = true } = await humanHeld(choice, weapons);
        if (mine !== arming[S]) return;
        // A book open takes both hands: whatever the left held is put down.
        if (how === 'book' && open) weaponL = 'none';
        bot.hold(thing, { hand: S, how, open });
        // (A weapon made for two hands takes both: one in the other hand was put down.)
        if (!bot.held(S === 'R' ? 'L' : 'R')) { if (S === 'R') weaponL = 'none'; else weapon = 'none'; }
      };
      const ui = [
        { type: 'select', label: 'Build', options: Object.keys(ROBOT_BUILDS), get: () => bot.finish.build, set: (v) => bot.setBuild(v) },
        { type: 'select', label: 'Shell', options: SHELLS, get: () => bot.finish.shell, set: (v) => bot.setShell(v) },
        { type: 'select', label: 'Resin color', options: Object.keys(RESIN_COLORS), get: () => (RESIN_COLORS[bot.finish.color] ? bot.finish.color : 'white'), set: (v) => bot.setShell('resin', { color: v }) },
        { type: 'color', label: 'Resin (custom)', get: () => RESIN_COLORS[bot.finish.color] ?? bot.finish.color, set: (c) => bot.setShell('resin', { color: c }) },
        { type: 'select', label: 'Shell metal', options: Object.keys(metals.METALS), get: () => bot.finish.metal, set: (v) => bot.setShell('metal', { metal: v }) },
        { type: 'select', label: 'Shell wood', options: Object.keys(WOOD_SPECIES), get: () => bot.finish.wood, set: (v) => bot.setShell('wood', { wood: v }) },
        { type: 'select', label: 'Trim (resin)', options: Object.keys(RESIN_COLORS), get: () => (RESIN_COLORS[bot.finish.trim] ? bot.finish.trim : 'black'), set: (v) => bot.setTrim(v) },
        { type: 'select', label: 'Frame metal', options: Object.keys(metals.METALS), get: () => bot.finish.frame, set: (v) => bot.setFrame(v) },
        { type: 'color', label: 'Light', get: () => bot.finish.accent, set: (c) => bot.setAccent(c) },
      ];
      const motionUi = [
        heading('Held items'),
        { type: 'select', label: 'Right hand item', options: HUMAN_WEAPONS, get: () => weapon, set: (v) => { weapon = v; rearm('R'); } },
        // The left hand's own: a second weapon to wield both.
        { type: 'select', label: 'Left hand item', options: HUMAN_LEFT, get: () => weaponL, set: (v) => { weaponL = v; if (weapon === 'book') { weapon = 'none'; bot.release('R'); } rearm('L'); } },
        ...await signUi(bot),
        heading('Moves and poses'),
        { type: 'select', label: 'Attack move', clip: 'attack', options: ['slash', 'chop', 'thrust', 'smite', 'punch', 'shove', ...MOVES], get: () => attack, set: (v) => { attack = v; style.attack = v; } },
        { type: 'select', label: 'Stance', options: ['(the move\'s own)', ...STANCES], get: () => style.stance ?? '(the move\'s own)', set: (v) => { style.stance = STANCES.includes(v) ? v : undefined; } },
        { type: 'select', label: 'Dance', clip: 'dance', options: DANCES, get: () => style.dance ?? DANCES[0], set: (v) => { style.dance = v; } },
        { type: 'select', label: 'Bow', clip: 'bow', options: Object.keys(BOWS), get: () => style.bow ?? 'rei', set: (v) => { style.bow = v; } },
        ...musicUi(bot),
        ...rideUi(bot),
      ];
      bot.setStyle(style);
      return {
        object: stageOf(bot),
        pose: (s) => bot.pose(s),
        clips,
        ui,
        motionUi,
        environment: metals.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        info: { Source: 'people/robot', Height: `${bot.dimensions.height} m`, Bones: bot.skeleton.names.length, ...countOf(bot.group) },
      };
    },
  };
}

/**
 * A sheet of drawing paper round everything (the sky's equirectangular canvas): warm, a little uneven, as the pencil's
 * paper is (people/shonen/pencil.js's PAPER, in sRGB).
 */
function paperSky(PAPER) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  const [r, gr, b] = PAPER.map(srgb);
  g.fillStyle = `rgb(${r},${gr},${b})`;
  g.fillRect(0, 0, c.width, c.height);
  // (Its wash uneven in soft blotches, as the figure's paper is: lighter and darker by a few percent.)
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 160; i++) {
    const x = rand() * c.width, y = c.height * (0.2 + 0.6 * rand()), rad = 30 + rand() * 90, k = rand() < 0.5 ? 0 : 255;
    const fill = g.createRadialGradient(x, y, 0, x, y, rad);
    fill.addColorStop(0, `rgba(${k},${k},${k},0.035)`);
    fill.addColorStop(1, `rgba(${k},${k},${k},0)`);
    g.fillStyle = fill;
    g.fillRect(x - rad, y - rad, 2 * rad, 2 * rad);
  }
  return c;
}

/**
 * The shonen fighter (people/shonen): his own figure, cel-shaded and inked, on the human's clips; or another `who` on
 * the same: `heroine`, his female counterpart (people/shonen/heroine.js), or `xx`, Model XX (people/shonen/model_xx.js),
 * drawn as manga. Any can be drawn in pencil instead (a sketch on paper, in color or in black and white) or as a manga
 * panel, the page hung round the stage while it is.
 */
const SHONEN_FIGURES = {
  hero: { id: 'people/shonen', name: 'Shonen fighter (anime, training gi)', module: 'people/shonen', load: () => null },
  heroine: { id: 'people/shonen-heroine', name: 'Shonen heroine (anime, training gi)', module: 'people/shonen/heroine', load: () => import('../../../src/people/shonen/heroine.js') },
  xx: { id: 'people/model-xx', name: 'Model XX (manga, black gi)', module: 'people/shonen/model_xx', load: () => import('../../../src/people/shonen/model_xx.js') },
  angst_male: { id: 'people/angst-male', name: 'Angst (male)', module: 'people/shonen/angst_male', load: () => import('../../../src/people/shonen/angst_male.js') },
  angst_female: { id: 'people/angst-female', name: 'Angst (female)', module: 'people/shonen/angst_female', load: () => import('../../../src/people/shonen/angst_female.js') },
};

/** A manga page round everything: flat black or white. */
function pageSky(color) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** The controls for a shonen figure's design: face, hair, body, clothes, colors, manga tones, and the whole as text. */
function shonenDesignUi(hero, who, { SHONEN_PIERCINGS, SHONEN_SHAPE, SHONEN_TATTOOS, SHONEN_TONES }) {
  const { hair: cuts, builds: presets, outfits, uniforms, shoes, face: features } = hero.choices;
  const angst = who === 'angst_male' || who === 'angst_female';
  const words = (key) => key.replace(/([A-Z])/g, (c) => ` ${c.toLowerCase()}`).replace(/^./, (c) => c.toUpperCase());
  const named = (keys) => keys.map((k) => [k, k === 'own' ? 'Own' : words(k)]);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  // The other figures' hair, loaded when it is first asked for.
  const styles = { hero: 'Spiky', heroine: 'Ponytail', xx: 'Shaggy', angst_male: 'Messy', angst_female: 'Long shag' };
  const others = Object.keys(styles).filter((k) => k !== who && (!angst || k.startsWith('angst_')));
  const grow = async (style) => {
    if (!others.includes(style)) return;
    hero.addHairstyle(style, await (style === 'hero' ? import('../../../src/people/shonen/data.js') : SHONEN_FIGURES[style].load()));
  };
  // (Hair may load after a later choice: only the latest is put on.)
  let asked = 0;
  const wear = async (design, fresh = false) => {
    const mine = ++asked;
    await grow(design.look?.hairstyle);
    if (mine !== asked) return;
    const before = hero.design;
    if (fresh) hero.resetDesign();
    try { hero.customize(design); } catch (e) { hero.customize(before); throw e; }
  };
  const near = (keys, get) => Object.keys(keys).find((k) => Object.entries(keys[k]).every(([n, v]) => get(n) === v)) ?? 'custom';
  const builds = Object.fromEntries(Object.entries(presets).map(([k, b]) => [k, { ...Object.fromEntries(Object.keys(SHONEN_SHAPE).filter((n) => n !== 'hair').map((n) => [n, 1])), ...b }]));
  const outfitOf = () => {
    const { look } = hero.design;
    return near(outfits, (n) => look[n] ?? null);
  };
  const face = (key, label, options) => ({ type: 'select', label, options: named(options), get: () => hero.face[key], set: (v) => hero.setFace({ [key]: v }) });
  const slide = (key, label = words(key)) => ({ type: 'range', label, min: -1, max: 1, step: 0.05, get: () => hero.face[key], set: (v) => hero.setFace({ [key]: v }) });
  const size = (key) => ({ type: 'range', label: words(key), min: SHONEN_SHAPE[key][0], max: SHONEN_SHAPE[key][1], step: 0.01, get: () => hero.shape[key], set: (v) => hero.setShape({ [key]: v }) });
  const color = (key, label) => ({ type: 'color', label, get: () => hero.look[key], set: (v) => hero.setLook({ [key]: v }) });
  const surprise = () => {
    const some = (keys, most) => Object.fromEntries(keys.map((k) => [k, Math.round((Math.random() * 2 - 1) * most * 20) / 20]));
    const hue = () => `#${new GFX.Color().setHSL(Math.random(), 0.25 + Math.random() * 0.6, 0.15 + Math.random() * 0.55).getHexString()}`;
    const colors = angst ? {
      hair: pick([null, '#151717', '#241c1c', '#202128', '#332724']),
      iris: pick([null, '#344b3a', '#384650', '#553c2c', '#464546']),
      shoes: pick(shoes),
    } : { hair: hue(), iris: hue(), skin: pick(['#ffd3b0', '#f7d7c4', '#e0a878', '#b97a50', '#8a5636', '#5e3a28']) };
    wear({
      look: { ...pick(Object.values(outfits)), ...colors, eyes: pick(hero.eyes), hairstyle: pick(['own', ...others, ...cuts]), uniform: pick(uniforms) },
      face: { shape: pick(features.shape), nose: pick(features.nose), ears: !angst && Math.random() < 0.15 ? 'pointed' : 'own', ...some(['eyeSize', 'eyeTilt', 'browHeight', 'mouthWidth', 'eyeSpacing'], angst ? 0.35 : 0.6) },
      shape: { ...pick(Object.values(builds)), hair: angst ? 0.97 + Math.random() * 0.08 : 0.9 + Math.random() * 0.3 },
    }, true).catch(console.error);
  };
  // One select for each place: what is in it, or none.
  const placed = (key) => key.replace(/([a-z]+)(\d?)([LR]?)$/, (_, n, i, S) => `${n.replace(/^./, (c) => c.toUpperCase())}${i ? ` ${i}` : ''}${S ? `, ${S === 'L' ? 'left' : 'right'}` : ''}`);
  const kinds = (list) => [['none', 'None'], ...list.map((k) => [k, words(k)])];
  const piercing = (key) => ({ type: 'select', label: placed(key), options: kinds(SHONEN_PIERCINGS[key]), get: () => hero.piercings[key]?.type ?? 'none', set: (v) => hero.setPiercings({ [key]: v === 'none' ? false : v }) });
  let lettering = 'Madness';
  const tattooed = (key) => ({ type: 'select', label: placed(key), options: kinds(SHONEN_TATTOOS[key]), get: () => hero.tattoos[key]?.of ?? 'none', set: (v) => hero.setTattoos({ [key]: v === 'none' ? false : v === 'text' && !key.startsWith('knuckles') ? { text: lettering } : v }) });
  let note = '', noted = 0;
  const tell = (text) => { note = text; noted = Date.now(); };
  return [
    heading('Design'),
    { type: 'buttons', items: [
      { label: 'Surprise me', title: 'A design at random', onClick: surprise },
      { label: 'Own look', title: 'Everything as it was', onClick: () => { asked++; hero.resetDesign(); } },
      { label: 'Copy design', title: 'The design as JSON, for customize()', onClick: () => navigator.clipboard.writeText(JSON.stringify(hero.design)).then(() => tell('Copied'), (e) => tell(e.message)) },
    ] },
    { type: 'readout', label: '', get: () => (Date.now() - noted < 6000 ? note : '') },
    { type: 'textarea', label: 'Paste a design (JSON)', apply: 'Put on', onApply(text) {
      try {
        const design = JSON.parse(text);
        wear(design, true).catch((e) => tell(e.message));
        return '';
      } catch (e) { return e.message; }
    } },
    ...fold([
      heading('Face'),
      face('shape', 'Face shape', features.shape), face('nose', 'Nose', features.nose), ...(features.ears.length > 1 ? [face('ears', 'Ears', features.ears)] : []),
      { type: 'select', label: 'Eye shape', options: named(hero.eyes), get: () => hero.look.eyes, set: (v) => hero.setLook({ eyes: v }) },
      slide('faceWidth'), slide('cheeks'), slide('jaw'), slide('chinWidth'), slide('chinLength'),
      slide('noseSize'), slide('noseWidth'), slide('noseLength'), slide('noseBridge'), slide('noseTilt'),
      slide('eyeSize'), slide('eyeSpacing'), slide('eyeTilt'), slide('browHeight'), slide('mouthWidth'),
      heading('Hair'),
      { type: 'select', label: 'Hairstyle', options: [['own', `Own (${styles[who].toLowerCase()})`], ...others.map((k) => [k, styles[k]]), ...named(cuts)], get: () => hero.look.hairstyle, set: (v) => wear({ look: { hairstyle: v } }).catch(console.error) },
      { ...size('hair'), label: 'Fullness' },
      color('hair', 'Hair'), ...(!angst ? [color('highlights', 'Highlights'), color('roots', 'Roots')] : []), color('brows', 'Brows'),
      heading('Body'),
      { type: 'select', label: 'Build', options: [...named(Object.keys(builds)), ['custom', '(as set below)']], get: () => near(builds, (n) => hero.shape[n]), set: (v) => { if (builds[v]) hero.setShape(builds[v]); } },
      ...Object.keys(SHONEN_SHAPE).filter((k) => k !== 'hair').map(size),
      color('skin', 'Skin'), color('iris', 'Left eye'), color('irisR', 'Right eye'),
      heading('Clothes'),
      { type: 'select', label: angst ? 'Outfit' : 'Uniform', options: uniforms.map((u) => [u, ({ gi: 'Training gi', angler: "Angler's clothes", tee: 'Band tee and jeans', biker: 'Biker jacket and jeans', skirt: 'Tee and pleated skirt', street: 'Plain tee and jeans', tracksuit: 'Track suit', layered: 'Layered tees', henley: 'Long-sleeve henley', hoodie: 'Pullover hoodie', bomber: 'Bomber jacket', overshirt: 'Open overshirt' })[u] ?? words(u)]), get: () => hero.look.uniform, set: (v) => hero.setLook({ uniform: v }) },
      { type: 'select', label: 'Shoes', options: shoes.map((s) => [s, s === 'skate' ? 'Skate shoes' : s === 'highTops' ? 'High-tops' : 'Own']), get: () => hero.look.shoes, set: (v) => hero.setLook({ shoes: v }) },
      { type: 'select', label: 'Colors', options: [...named(Object.keys(outfits)), ['custom', '(as set below)']], get: outfitOf, set: (v) => { if (outfits[v]) hero.setLook(outfits[v]); } },
      ...Object.entries(angst ? {
        gi: 'Shirt / jacket', pants: 'Jeans', belt: 'Ribbing / trim', midnight: 'Underlayer', boots: 'Uppers', soles: 'Soles',
        wraps: 'Socks', ring: 'Laces', gold: 'Hardware', piping: 'Stitching / cords', seams: 'Jean seams', line: 'Ink',
      } : {
        gi: 'Gi / jacket', pants: 'Trousers', belt: 'Sash / cuffs', wraps: 'Wristbands', midnight: 'Base layer', boots: 'Boots', emblem: 'Crest', ring: 'Ring / stripes',
        gold: 'Trim', piping: 'Piping', seams: 'Seams', soles: 'Soles', ...(who === 'xx' ? { pins: 'Hairpins' } : {}), line: 'Ink',
      }).map(([k, label]) => color(k, label)),
      ...hero.pieces.filter((k) => !angst || ['jeanSeams', 'clothFolds', 'laces'].includes(k)).map((k) => ({ type: 'check', label: `Wear ${words(k).toLowerCase()}`, get: () => hero.wear[k], set: (v) => hero.setWear({ [k]: v }) })),
      ...Object.entries(angst ? { glasses: 'glasses' } : { cap: 'cap', glasses: 'glasses', vest: 'fishing vest', whistle: 'whistle' }).map(([k, label]) => ({ type: 'check', label: `Wear ${label}`, get: () => hero.gear[k], set: (v) => hero.customize({ gear: { [k]: v } }) })),
      { type: 'select', label: 'Cigarette', options: [['none', 'None'], ['lips', 'Between the lips'], ['R', 'In the right hand'], ['L', 'In the left hand']], get: () => (hero.gear.cigarette === true ? 'lips' : hero.gear.cigarette || 'none'), set: (v) => hero.customize({ gear: { cigarette: v === 'none' ? false : v } }) },
      heading('Piercings'),
      ...Object.keys(SHONEN_PIERCINGS).map(piercing),
      color('jewelry', 'Jewelry'), color('beads', 'Captive beads'),
      heading('Tattoos'),
      ...Object.keys(SHONEN_TATTOOS).map(tattooed),
      { type: 'text', label: 'Lettering', get: () => lettering, set(v) {
        lettering = v || 'Madness';
        const written = Object.entries(hero.tattoos).filter(([k, t]) => t.of === 'text' && !k.startsWith('knuckles'));
        if (written.length) hero.setTattoos(Object.fromEntries(written.map(([k, t]) => [k, { ...t, text: lettering }])));
      } },
      color('tattoo', 'Tattoo ink'), color('tattooColor', 'Tattoo color'),
      heading('Manga tones'),
      ...Object.entries({ hair: 'Hair', skin: 'Skin', gi: angst ? 'Shirt / jacket' : 'Gi', pants: 'Trousers', belt: angst ? 'Ribbing' : 'Sash', ...(!angst ? { wraps: 'Wristbands' } : {}), midnight: 'Base layer', boots: angst ? 'Uppers' : 'Boots' }).map(([k, label]) => ({
        type: 'select', label, options: [['own', 'Own'], ...SHONEN_TONES.map((t) => [t, words(t)])], get: () => hero.tones[k] ?? 'own', set: (v) => hero.setTones({ [k]: v === 'own' ? null : v }),
      })),
    ]),
  ];
}

function shonenItem(who = 'hero') {
  const { id, name, module, load } = SHONEN_FIGURES[who];
  return {
    id,
    category: 'People',
    group: 'people',
    name,
    source: 'people/shonen',
    kind: 'object',
    async build({ stage = null, setSky = null } = {}) {
      const [{ createShonen, SHONEN_HANDS, SHONEN_PIERCINGS, SHONEN_SHAPE, SHONEN_TATTOOS, SHONEN_TONES }, figure, { CLIPS: clips }, { STANCES, MOVES, BOWS }, { DANCES }, weapons, { PAPER }, { NOIR_PAPER }] = await Promise.all([
        import('../../../src/people/shonen.js'),
        load(),
        import('../../../src/people/human.js'),
        import('../../../src/people/human/martial.js'),
        import('../../../src/people/human/dance.js'),
        import('../../../src/weapons/variants.js'),
        import('../../../src/people/shonen/pencil.js'),
        import('../../../src/people/shonen/noir.js'),
      ]);
      const hero = createShonen(GFX, figure ? { figure } : {});
      // Drawn in pencil, on paper; as manga, on a black page or a white one; in cel, on the viewer's own backdrop again.
      const pages = {};
      let drawing = hero.drawing;
      const drawAs = (choice) => {
        drawing = choice;
        const mode = choice === 'manga-white' ? 'manga' : choice;
        hero.setDrawing(mode, { pixelRatio: stage?.renderer?.getPixelRatio?.() ?? 1 });
        if (!setSky) return;
        if (choice === 'cel') setSky(null);
        else if (choice === 'manga') setSky(pages.black ??= pageSky('#000'));
        else if (choice === 'manga-white') setSky(pages.white ??= pageSky('#f3f3f3'));
        else if (choice === 'noir') setSky(pages.night ??= pageSky(`#${new GFX.Color(...NOIR_PAPER).getHexString()}`));
        else setSky(pages.paper ??= paperSky(PAPER));
      };
      if (drawing !== 'cel') drawAs(drawing);
      const style = { stance: 'karate', attack: 'punch' };
      hero.setStyle(style);
      const restyle = (k, v) => { style[k] = v; hero.setStyle(style); };
      // (A weapon may load after a later choice: only the latest is put in his hand.)
      let weapon = 'none', arming = 0;
      const arm = async () => {
        const mine = ++arming;
        hero.release('R');
        if (weapon === 'none') return;
        const { thing } = await humanHeld(weapon, weapons);
        if (mine !== arming) return;
        hero.hold(thing);
        // One made for two hands: from his empty-handed stance into kendo's guard, both hands on it, and a cut to swing.
        if (thing.handling?.hands === 'two-handed' && style.stance === 'karate') restyle('stance', 'kendo');
        if (style.attack === 'punch' || style.attack === 'shove') restyle('attack', 'slash');
      };
      const motionUi = [
        heading('Held items'),
        { type: 'select', label: 'Right hand item', options: SHONEN_WEAPONS, get: () => weapon, set: (v) => { weapon = v; arm(); } },
        ...await signUi(hero),
        heading('Moves and poses'),
        { type: 'select', label: 'Attack move', clip: 'attack', options: ['punch', 'shove', 'slash', 'chop', 'thrust', 'smite', ...MOVES], get: () => style.attack, set: (v) => restyle('attack', v) },
        { type: 'select', label: 'Stance', options: STANCES, get: () => style.stance, set: (v) => restyle('stance', v) },
        { type: 'select', label: 'Dance', clip: 'dance', options: DANCES, get: () => style.dance ?? DANCES[0], set: (v) => restyle('dance', v) },
        { type: 'select', label: 'Bow', clip: 'bow', options: Object.keys(BOWS), get: () => style.bow ?? 'rei', set: (v) => restyle('bow', v) },
        { type: 'select', label: 'Hands', options: ['(the move\'s own)', ...Object.keys(SHONEN_HANDS)], get: () => style.hands ?? '(the move\'s own)', set: (v) => restyle('hands', SHONEN_HANDS[v] ? v : undefined) },
        { type: 'select', label: 'Expression', options: ['auto', 'smirk', 'focused', 'shout', 'closed'], get: () => style.expression ?? 'auto', set: (v) => restyle('expression', v) },
        ...musicUi(hero),
        ...rideUi(hero),
      ];
      const ui = [
        {
          type: 'select', label: 'Drawing',
          options: [['cel', 'Cel (inked)'], ['pencil', 'Pencil sketch'], ['pencil-mono', 'Pencil, black and white'], ['manga', 'Manga, black page'], ['manga-white', 'Manga, white page'], ['noir', 'Noir, low light']],
          get: () => drawing, set: drawAs,
        },
        { type: 'range', label: 'Ink line', min: 0, max: 2, step: 0.05, get: () => hero.ink, set: (v) => hero.setInk(v) },
        ...shonenDesignUi(hero, who, { SHONEN_PIERCINGS, SHONEN_SHAPE, SHONEN_TATTOOS, SHONEN_TONES }),
      ];
      return {
        object: stageOf(hero),
        pose: (s) => hero.pose(s),
        clips,
        ui,
        motionUi,
        info: { Source: module, Bones: hero.skeleton.names.length, ...countOf(hero.group) },
      };
    },
  };
}

/** The ink man (people/ink): the drawing stood up, on the human's clips, on a white page. */
function inkManItem() {
  return {
    id: 'people/ink',
    category: 'People',
    group: 'people',
    name: 'Ink man (pen drawing)',
    source: 'people/ink',
    kind: 'object',
    async build({ setSky = null, stage = null } = {}) {
      const [{ createInkMan, CLIPS: clips, INK_HANDS, INK_LOOK }, { STANCES, MOVES, BOWS }, { DANCES }, weapons] = await Promise.all([
        import('../../../src/people/ink.js'),
        import('../../../src/people/human/martial.js'),
        import('../../../src/people/human/dance.js'),
        import('../../../src/weapons/variants.js'),
      ]);
      const man = createInkMan(GFX), style = { stance: 'boxing', attack: 'punch' };
      setSky?.(pageSky('#fff'));
      man.setStyle(style);
      man.setPixelRatio(stage?.renderer?.getPixelRatio?.() ?? 1);
      const restyle = (k, v) => { style[k] = v; man.setStyle(style); };
      const has = { R: 'none', L: 'none' }, arming = { R: 0, L: 0 };
      const arm = async (S) => {
        const mine = ++arming[S], O = S === 'R' ? 'L' : 'R';
        man.release(S);
        if (has[S] === 'none') return;
        const { thing, how, open = true } = await humanHeld(has[S], weapons);
        if (mine !== arming[S]) return;
        man.hold(thing, { hand: S, how, open });
        // (One that takes both hands has had the other put down what it had.)
        if (!man.held(O)) has[O] = 'none';
        if (how === 'grip' && (style.attack === 'punch' || style.attack === 'shove')) restyle('attack', 'slash');
      };
      return {
        object: stageOf(man),
        pose: (s) => man.pose(s),
        clips,
        ui: [
          { type: 'range', label: 'Ink line', min: 0, max: 2, step: 0.05, get: () => man.ink, set: (v) => man.setInk(v) },
          ...Object.keys(INK_LOOK).map((k) => ({ type: 'color', label: k[0].toUpperCase() + k.slice(1), get: () => man.look[k], set: (v) => man.setLook({ [k]: v }) })),
        ],
        motionUi: [
          heading('Held items'),
          { type: 'select', label: 'Right hand item', options: HUMAN_WEAPONS, get: () => has.R, set: (v) => { has.R = v; arm('R'); } },
          { type: 'select', label: 'Left hand item', options: HUMAN_LEFT, get: () => has.L, set: (v) => { has.L = v; arm('L'); } },
          ...await signUi(man),
          heading('Moves and poses'),
          { type: 'select', label: 'Attack move', clip: 'attack', options: ['punch', 'shove', 'slash', 'chop', 'thrust', 'smite', ...MOVES], get: () => style.attack, set: (v) => restyle('attack', v) },
          { type: 'select', label: 'Stance', options: STANCES, get: () => style.stance, set: (v) => restyle('stance', v) },
          { type: 'select', label: 'Dance', clip: 'dance', options: DANCES, get: () => style.dance ?? DANCES[0], set: (v) => restyle('dance', v) },
          { type: 'select', label: 'Bow', clip: 'bow', options: Object.keys(BOWS), get: () => style.bow ?? 'rei', set: (v) => restyle('bow', v) },
          { type: 'select', label: 'Hands', options: ['(the move\'s own)', ...INK_HANDS], get: () => style.hands ?? '(the move\'s own)', set: (v) => restyle('hands', INK_HANDS.includes(v) ? v : undefined) },
          ...musicUi(man),
          ...rideUi(man),
        ],
        info: { Source: 'people/ink', Bones: man.skeleton.names.length, ...countOf(man.group) },
      };
    },
  };
}

/** The people drawn by hand (people/drawn.js): Paint Guy and Open Source Jesus, watercolors on their own rough paper, and the Accountant, Senator Banhammer and Senator Burnout, line drawings on a white page. */
const DRAWN_PEOPLE = {
  paint: { name: 'Paint Guy (watercolor)', page: '#e8e2d8', load: () => import('../../../src/people/paint.js'), make: 'createPaintGuy' },
  'open-source-jesus': { name: 'Open Source Jesus (watercolor)', page: '#e8e2d8', load: () => import('../../../src/people/open-source-jesus.js'), make: 'createOpenSourceJesus' },
  accountant: { name: 'The Accountant (pen drawing)', page: '#fff', load: () => import('../../../src/people/accountant.js'), make: 'createAccountant' },
  senator: { name: 'Senator Banhammer (ink drawing)', page: '#fff', load: () => import('../../../src/people/senator.js'), make: 'createSenatorBanhammer' },
  burnout: { name: 'Senator Burnout (ink drawing)', page: '#fff', load: () => import('../../../src/people/burnout.js'), make: 'createSenatorBurnout' },
};

function drawnItem(key) {
  const { name, page, load, make } = DRAWN_PEOPLE[key], source = `people/${key}`;
  return {
    id: source,
    category: 'People',
    group: 'people',
    name,
    source,
    kind: 'object',
    async build({ setSky = null } = {}) {
      const [people, { CLIPS: clips, DRAWN_HANDS }, { STANCES, MOVES, BOWS }, { DANCES }, weapons] = await Promise.all([
        load(),
        import('../../../src/people/drawn.js'),
        import('../../../src/people/human/martial.js'),
        import('../../../src/people/human/dance.js'),
        import('../../../src/weapons/variants.js'),
      ]);
      const man = people[make](GFX), style = { stance: 'boxing', attack: 'punch' };
      setSky?.(pageSky(page));
      man.setPixelRatio(globalThis.assetViewer?.renderer?.getPixelRatio?.() ?? 1).setStyle(style);
      const restyle = (k, v) => { style[k] = v; man.setStyle(style); };
      const has = { R: 'none', L: 'none' }, arming = { R: 0, L: 0 };
      const rearm = async (S) => {
        const mine = ++arming[S], O = S === 'R' ? 'L' : 'R';
        man.release(S);
        if (has[S] === 'none') return;
        const { thing, how, open = true } = await humanHeld(has[S], weapons);
        if (mine !== arming[S]) return;
        man.hold(thing, { hand: S, how, open });
        // (A book open, or a weapon made for two hands, takes both: what the other had was put down.)
        if (!man.held(O)) has[O] = 'none';
        if (how === 'grip' && (style.attack === 'punch' || style.attack === 'shove')) restyle('attack', 'slash');
      };
      return {
        object: stageOf(man),
        pose: (s) => man.pose(s),
        clips,
        ui: [
          { type: 'range', label: 'Pen line', min: 0, max: 2, step: 0.05, get: () => man.ink, set: (v) => man.setInk(v) },
          ...Object.keys(man.look).map((k) => ({ type: 'color', label: k[0].toUpperCase() + k.slice(1), get: () => man.look[k], set: (v) => man.setLook({ [k]: v }) })),
        ],
        motionUi: [
          heading('Held items'),
          { type: 'select', label: 'Right hand item', options: HUMAN_WEAPONS, get: () => has.R, set: (v) => { has.R = v; rearm('R'); } },
          { type: 'select', label: 'Left hand item', options: HUMAN_LEFT, get: () => has.L, set: (v) => { has.L = v; if (has.R === 'book') { has.R = 'none'; man.release('R'); } rearm('L'); } },
          ...await signUi(man),
          heading('Moves and poses'),
          { type: 'select', label: 'Attack move', clip: 'attack', options: ['punch', 'shove', 'slash', 'chop', 'thrust', 'smite', ...MOVES], get: () => style.attack, set: (v) => restyle('attack', v) },
          { type: 'select', label: 'Stance', options: STANCES, get: () => style.stance, set: (v) => restyle('stance', v) },
          { type: 'select', label: 'Dance', clip: 'dance', options: DANCES, get: () => style.dance ?? DANCES[0], set: (v) => restyle('dance', v) },
          { type: 'select', label: 'Bow', clip: 'bow', options: Object.keys(BOWS), get: () => style.bow ?? 'rei', set: (v) => restyle('bow', v) },
          { type: 'select', label: 'Hands', options: ['(the move\'s own)', ...DRAWN_HANDS], get: () => style.hands ?? '(the move\'s own)', set: (v) => restyle('hands', DRAWN_HANDS.includes(v) ? v : undefined) },
          ...musicUi(man),
          ...rideUi(man),
        ],
        info: { Source: source, Bones: man.skeleton.names.length, ...countOf(man.group) },
      };
    },
  };
}

/**
 * Stands a staff up from the viewer's choices. `wood` is `{ species, finish }` for the wooden staff or `{ metal }` for
 * the metal one, passed on its own: the viewer hands every item all the options, and the other kind's must not leak in.
 * A planet topper is given its maps first.
 */
async function buildStaff(wood, { topper = 'orb', vine = 'roots', wrap = 'on', colors = {} } = {}) {
  const [{ createStaff }, metals, planets] = await Promise.all([
    import('../../../src/weapons/staff.js'),
    import('../../../src/props/metalglobe.js'),
    import('../../../src/props/glass-planets.js'),
  ]);
  const planetMaps = planets.GLASS_PLANET_NAMES.includes(topper)
    ? { [topper]: await planets.loadGlassPlanetMaps(topper) }
    : {};
  const made = createStaff(GFX, { ...wood, topper, planetMaps, vine: vine === 'roots', wrap: wrap === 'on',
    gripColor: colors.gripColor ?? '#3a2418', threadColor: colors.threadColor ?? '#e2b857' });
  return {
    object: made.group,
    environment: metals.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
    info: { Source: 'weapons/staff#createStaff', Set: 'Staff Set', ...made.info, ...countOf(made.group) },
  };
}

/** The wizard staff: wood, topper and wrap are chosen from the viewer's option menus. */
function staffItem() {
  return {
    id: 'weapons/wizard-staff',
    category: 'Weapons',
    group: weaponShelf({ range: RANGE.RANGED }),
    name: 'Wizard Staff',
    source: 'weapons/staff',
    kind: 'object',
    palette: { kind: 'staff', grip: '#3a2418', thread: '#e2b857' },
    options: {
      topper: [...STAFF_TOPPERS],
      species: ['walnut', ...Object.keys(WOOD_SPECIES).filter((k) => k !== 'walnut')],
      finish: ['lacquered', ...WOOD_FINISHES.filter((k) => k !== 'lacquered')],
      wrap: ['on', 'off'],
      vine: ['roots', 'none'],
    },
    build({ species = 'walnut', finish = 'lacquered', ...rest } = {}) {
      return buildStaff({ species, finish }, rest);
    },
  };
}

/** A baseball: the look, the stitches and the dirt from the option menus, the leathers, threads and ink from the color pickers. */
function baseballItem() {
  return {
    id: 'props/baseball',
    category: 'Props',
    group: 'balls',
    name: 'Baseball',
    source: 'props/baseball',
    kind: 'object',
    palette: { kind: 'baseball', leather: '#f3efe4', cover2: '#f3efe4', stitches: '#c41e2a', stitches2: '#1f3f9e', ink: '#16233f' },
    options: {
      look: ['official', 'vintage', 'college', 'optic', 'allstar', 'midnight', 'twotone', 'chrome'],
      stitches: ['108', '88', '72', '132'],
      pattern: ['palette', 'solid', 'split', 'alternate'],
      seam: ['palette', 'raised', 'flat'],
      dirt: ['new', 'rubbed up', 'game used', 'batting practice'],
    },
    async build({ look = 'official', stitches = '108', pattern = 'palette', seam = 'palette', dirt = 'new', colors = {} } = {}) {
      const { createBaseball, BASEBALL_PALETTES } = await import('../../../src/props/baseball.js');
      const p = BASEBALL_PALETTES[look];
      const [mud, wear] = { new: [0, 0], 'rubbed up': [0.55, 0], 'game used': [0.6, 0.45], 'batting practice': [0.35, 1] }[dirt] ?? [0, 0];
      const made = createBaseball(GFX, {
        palette: look, colors, stitches: Number(stitches), mud, wear,
        pattern: pattern === 'palette' ? p.pattern : pattern, style: seam === 'palette' ? p.style : seam,
      });
      return {
        object: made.group,
        info: { Source: 'props/baseball#createBaseball', Set: 'Baseball', ...made.info, ...countOf(made.group) },
      };
    },
  };
}

/** An American football: the look, the stripes, the laces and the dirt from the option menus, the colors from the pickers. */
function footballItem() {
  return {
    id: 'props/football',
    category: 'Props',
    group: 'balls',
    name: 'Football',
    source: 'props/football',
    kind: 'object',
    palette: { kind: 'football', leather: '#6e3a1c', leather2: '#6e3a1c', laces: '#f4f1e8', stripes: '#f4f1e8', ink: '#d9b44a' },
    options: {
      look: ['pro', 'college', 'vintage', 'night', 'youth', 'neon', 'white', 'chrome', 'team'],
      stripes: ['palette', 'none', 'laces', 'around'],
      laces: ['8', '6', '10', '12'],
      dirt: ['new', 'practice', 'muddy'],
    },
    async build({ look = 'pro', stripes = 'palette', laces = '8', dirt = 'new', colors = {} } = {}) {
      const { createFootball, FOOTBALL_PALETTES } = await import('../../../src/props/football.js');
      const [mud, wear] = { new: [0, 0], practice: [0.15, 0.6], muddy: [0.85, 0.4] }[dirt] ?? [0, 0];
      const made = createFootball(GFX, {
        palette: look, colors, laces: Number(laces), mud, wear,
        stripes: stripes === 'palette' ? FOOTBALL_PALETTES[look].stripeLayout : stripes,
      });
      return {
        object: made.group,
        info: { Source: 'props/football#createFootball', Set: 'Football', ...made.info, ...countOf(made.group) },
      };
    },
  };
}

/** A hockey stick, and the puck: both from the option menus. */
function hockeyStickItem() {
  return {
    id: 'props/hockey-stick', category: 'Props', group: 'sports', name: 'Hockey stick', source: 'props/hockey', kind: 'object',
    options: { look: ['carbon', 'ember', 'glacier', 'pine', 'pond'], shoots: ['right', 'left'], curve: ['mid', 'slight', 'deep'], tape: ['full', 'toe', 'none'] },
    async build({ look = 'carbon', shoots = 'right', curve = 'mid', tape = 'full' } = {}) {
      const { createHockeyStick } = await import('../../../src/props/hockey.js');
      const made = createHockeyStick(GFX, { palette: look, shoots, curve, tape });
      return { object: made.group, info: { Source: 'props/hockey#createHockeyStick', ...made.info, ...countOf(made.group) } };
    },
  };
}
function goalieStickItem() {
  return {
    id: 'props/goalie-stick', category: 'Props', group: 'sports', name: 'Goalie stick', source: 'props/hockey', kind: 'object',
    options: { look: ['carbon', 'ember', 'glacier', 'pine', 'pond'], catches: ['left', 'right'], tape: ['full', 'toe', 'none'] },
    async build({ look = 'carbon', catches = 'left', tape = 'full' } = {}) {
      const { createGoalieStick } = await import('../../../src/props/hockey.js');
      const made = createGoalieStick(GFX, { palette: look, shoots: catches, tape });
      return { object: made.group, info: { Source: 'props/hockey#createGoalieStick', ...made.info, ...countOf(made.group) } };
    },
  };
}
function puckItem() {
  return {
    id: 'props/puck', category: 'Props', group: 'sports', name: 'Hockey puck', source: 'props/hockey', kind: 'object',
    options: { look: ['game', 'practice', 'street'] },
    async build({ look = 'game' } = {}) {
      const { createPuck } = await import('../../../src/props/hockey.js');
      const made = createPuck(GFX, { palette: look });
      return { object: made.group, info: { Source: 'props/hockey#createPuck', ...made.info, ...countOf(made.group) } };
    },
  };
}

/** The baseball bat: the wood and its finish from the option menus, the stain and the tapes from the color pickers. */
function batItem() {
  return {
    id: 'weapons/baseball-bat',
    category: 'Weapons',
    group: weaponShelf({ hands: HANDS.TWO }),
    name: 'Baseball Bat',
    source: 'weapons/bat',
    kind: 'object',
    palette: { kind: 'bat', grip: '#141414', thread: '#e7e2d4', stain: '#6b3d1e' },
    options: {
      species: ['ash', ...Object.keys(WOOD_SPECIES).filter((k) => k !== 'ash')],
      finish: ['lacquered', ...WOOD_FINISHES.filter((k) => k !== 'lacquered')],
      wear: ['new', 'broken in', 'worn'],
    },
    async build({ species = 'ash', finish = 'lacquered', wear = 'new', colors = {} } = {}) {
      const [{ createBaseballBat }, metals] = await Promise.all([
        import('../../../src/weapons/bat.js'),
        import('../../../src/props/metalglobe.js'),
      ]);
      const made = createBaseballBat(GFX, {
        species, finish, wear: { new: 0, 'broken in': 0.45, worn: 1 }[wear] ?? 0,
        stain: colors.stain ?? null, gripColor: colors.gripColor ?? '#141414', ...(colors.threadColor ? { threadColor: colors.threadColor } : {}),
      });
      return {
        object: made.group,
        environment: metals.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        info: { Source: 'weapons/bat#createBaseballBat', Set: 'Baseball', ...made.info, ...countOf(made.group) },
      };
    },
  };
}

/** The metal bat, in any of its alloys. */
function metalBatItem() {
  return {
    id: 'weapons/metal-bat',
    category: 'Weapons',
    group: weaponShelf({ hands: HANDS.TWO }),
    name: 'Metal Bat',
    source: 'weapons/metal-bat',
    kind: 'object',
    options: { alloy: ['maraging', 'titanium', 'inconel', 'tungsten', 'reactor'] },
    async build({ alloy = 'maraging' } = {}) {
      const [{ createMetalBat }, metals] = await Promise.all([import('../../../src/weapons/metal-bat.js'), import('../../../src/props/metalglobe.js')]);
      const made = createMetalBat(GFX, { alloy });
      return { object: made.group, environment: metals.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null), info: { Source: 'weapons/metal-bat#createMetalBat', Set: 'Baseball', ...made.info, ...countOf(made.group) } };
    },
  };
}

/** The katana: the metals of its blade, fittings and tsuba and the line of its temper from the option menus, the cord and the ray skin from the color pickers. */
function rifleItem() {
  return {
    id: 'weapons/rifle', category: 'Weapons', group: weaponShelf({ range: RANGE.RANGED }), name: 'Rifle', source: 'weapons/rifle', kind: 'object',
    options: { furniture: ['black', 'olive', 'tan', 'gray'], bolt: ['closed', 'open'] },
    async build({ furniture = 'black', bolt = 'closed' } = {}) {
      const { createRifle, RIFLE_SPEC } = await import('../../../src/weapons/rifle.js');
      const made = createRifle(GFX, { furniture: { black: '#2b2c2a', olive: '#5a5c43', tan: '#94805a', gray: '#50565d' }[furniture] ?? '#2b2c2a' });
      made.setBolt(bolt === 'open' ? 1 : 0);
      return { object: made.group, info: { Source: 'weapons/rifle', ...handlingInfo(made.handling), Length: `${RIFLE_SPEC.overallLength} m`, ...countOf(made.group) } };
    },
  };
}

function katanaItem() {
  return {
    id: 'weapons/katana',
    category: 'Weapons',
    group: weaponShelf({ hands: HANDS.TWO }),
    name: 'Katana',
    source: 'weapons/katana',
    kind: 'object',
    palette: { kind: 'katana', grip: '#17181c', thread: '#e8e3d3' },
    options: {
      bladeMetal: METAL_CHOICES,
      hiltMetal: ['brass', ...METAL_CHOICES.filter((k) => k !== 'brass')],
      guard: ['blackened iron', ...METAL_CHOICES],
      hamon: ['notare', 'suguha', 'gunome', 'choji', 'togari', 'midare', 'none'],
    },
    async build({ bladeMetal = 'steel', hiltMetal = 'brass', guard = 'blackened iron', hamon = 'notare', colors = {} } = {}) {
      const [{ createKatana }, metals] = await Promise.all([
        import('../../../src/weapons/katana.js'),
        import('../../../src/props/metalglobe.js'),
      ]);
      const made = createKatana(GFX, {
        bladeMetal, hiltMetal, guardMetal: guard, hamon: hamon === 'none' ? false : hamon,
        gripColor: colors.gripColor ?? '#17181c', ...(colors.threadColor ? { threadColor: colors.threadColor } : {}),
      });
      return {
        object: made.group,
        environment: metals.studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        info: { Source: 'weapons/katana#createKatana', Set: 'Katana', ...made.info, ...countOf(made.group) },
      };
    },
  };
}

/** The same staff in metal: its wooden parts (shaft, roots and head) take one of the metal finishes. */
function metalStaffItem() {
  return {
    id: 'weapons/metal-wizard-staff',
    category: 'Weapons',
    group: weaponShelf({ range: RANGE.RANGED }),
    name: 'Metal Wizard Staff',
    source: 'weapons/staff',
    kind: 'object',
    palette: { kind: 'staff', grip: '#3a2418', thread: '#e2b857', metal: true },
    options: {
      topper: [...STAFF_TOPPERS],
      metal: METAL_CHOICES,
      wrap: ['on', 'off'],
      vine: ['roots', 'none'],
    },
    build({ metal = 'steel', ...rest } = {}) {
      return buildStaff({ metal }, rest);
    },
  };
}

/** Walks the library and returns every item, in category order. */
export async function loadCatalog(onProgress = () => {}) {
  const items = [];
  const seen = new Set();
  let n = 0;
  const total = Object.keys(sculpted).length + Object.keys(proceduralProps).length + Object.keys(textures).length;

  // Defaults before their versions: where a version is only the default under another name (rat.dungeon-roller), the
  // one model is listed once, under its own name.
  const isVersion = (path) => stem(path).includes('.');
  const files = Object.entries(sculpted).sort(([a], [b]) => isVersion(a) - isVersion(b));
  for (const [path, load] of files) {
    onProgress(++n / total);
    const file = stem(path);
    if (file === 'index') continue;
    let mod;
    try { mod = await load(); } catch (err) { console.warn(`${where(path)}: ${err.message}`); continue; }
    const folder = where(path).split('/')[0];
    const group = folder === 'scenery' ? file.split('.')[0] : folder;
    for (const [key, value] of Object.entries(mod)) {
      const defs = isDef(value) ? [[key, value]] : value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).filter(([, v]) => isDef(v)) : [];
      for (const [k, def] of defs) {
        if (seen.has(def)) continue;
        seen.add(def);
        const direct = value === def;
        // Its own name: the file's, for a file of one thing (or its default); the export's, for one of several
        // things in a file (halloween.js has a haybale, a scarecrow, a coffin...), with the file's name only where
        // the export's is no name of its own.
        const own = (name) => (name === def.name || file === name || file.startsWith(`${name}.`) ? (file.startsWith(`${name}.`) ? file : name) : `${file} · ${name}`);
        const label = direct && key === 'default' ? file : own(direct ? key : k);
        const source = `${where(path)}${direct && key === 'default' ? '' : `#${direct ? key : `${key}.${k}`}`}`;
        items.push(sculptedItem(rooted(def), CATEGORY[folder], folder === 'characters' ? kindOf(def) : group, folder === 'scenery' ? `${file}${direct && key !== 'default' ? ` · ${key}` : direct ? '' : ` · ${k}`}` : label, source, { path, key, sub: direct ? null : k }));
      }
    }
  }
  // Root and nested factory props self-register separately from sculpted definitions.
  for (const [path, load] of Object.entries(proceduralProps)) {
    onProgress(++n / total);
    let mod;
    try { mod = await load(); } catch (err) { console.warn(`${where(path)}: ${err.message}`); continue; }
    if (mod.assetViewer) items.push(proceduralPropItem(mod.assetViewer, path));
  }

  items.push(...HEROES.map(heroItem), ...MOVING.map(movingItem));
  items.push(...diceItems(), ...bowlingBallItems(), ...bouncyBallItems(), ...bowlingPinItems());
  items.push(baseballItem(), footballItem(), hockeyStickItem(), goalieStickItem(), puckItem());
  items.push(...weaponItems(), staffItem(), metalStaffItem(), batItem(), metalBatItem(), katanaItem(), rifleItem());
  items.push(claudecasterItem(), claudegearItem(), drumKitItem(), microphoneItem());
  items.push(...humanItems(), robotItem(), shonenItem(), shonenItem('heroine'), shonenItem('xx'), shonenItem('angst_male'), shonenItem('angst_female'), inkManItem(), drawnItem('paint'), drawnItem('open-source-jesus'), drawnItem('accountant'), drawnItem('senator'), drawnItem('burnout'), costumedHeroItem('male'), costumedHeroItem('female'), costumedHeroItem('male', true), footballPlayerItem('male'), footballPlayerItem('female'), hockeyPlayerItem(), hockeyGoalieItem());
  items.push(figureSkaterItem('female'), figureSkaterItem('male'), spacemanItem('male'), spacemanItem('female'), soldierItem('male'), soldierItem('female'));
  for (const sport of ['football', 'hockey']) items.push(refereeItem(sport, 'male'), refereeItem(sport, 'female'));
  items.push(...vehicleItems(), ...semiItems(countOf), ...motorcycleItems(countOf), ...boatItems(), ...fishingItems());
  items.push(...buildingItems());

  // A painter re-exported from another file (venue.js passes the floors and walls of painters.js on) is listed once.
  const painted = new Set();
  for (const [path, load] of Object.entries(textures)) {
    onProgress(++n / total);
    let mod;
    try { mod = await load(); } catch (err) { console.warn(`${where(path)}: ${err.message}`); continue; }
    const file = where(path).replace(/^textures\//, '').replace(/\.js$/, '');
    if (typeof mod.paintSky === 'function' && path.includes('/skies/')) items.push(paintedItem('Skies', `skies/${file}`, file.replace(/^skies\//, ''), where(path), () => mod.paintSky()));
    if (typeof mod.paintRoom === 'function' && path.includes('/rooms/')) items.push(paintedItem('Rooms', `rooms/${file}`, file.replace(/^rooms\//, ''), where(path), () => mod.paintRoom()));
    for (const [key, value] of Object.entries(mod)) {
      if (!/^[A-Z_]+$/.test(key) || !value || typeof value !== 'object') continue;
      for (const [k, fn] of Object.entries(value)) {
        if (typeof fn !== 'function' || painted.has(fn)) continue;
        painted.add(fn);
        items.push(textureItem(`textures/${file}#${key}.${k}`, `${k} (${key.toLowerCase()})`, where(path), () => fn(GFX)));
      }
    }
  }

  items.push(...FIXTURES.map(fixtureItem), ...extraItems());
  items.push(...Object.entries(MOODS).map(moodItem));
  const order = ['People', 'Characters', 'Props', 'Weapons', 'Instruments', 'Animated props', 'Stage gear', 'Scenery & vehicles', 'Vehicles', 'Heroes', 'Lights', 'Flora', 'Water', 'Effects', 'Dungeon', 'Buildings', 'Textures', 'Skies', 'Rooms', 'Moods'];
  // By category, and within one by shelf, so that each shelf's things are together under its heading.
  return items.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || (a.group < b.group ? -1 : a.group > b.group ? 1 : 0));
}
