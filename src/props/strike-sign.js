import { WOOD_SPECIES, woodTexture } from '../textures/wood.js';
import { HANDS, handlingInfo, handlingOf, reachOf } from '../weapons/categories.js';
import { METALS, studioEnvironment } from './metalglobe.js';
import { edgeArt, endGrain, lightness, paintFace, SIGN_BOARDS, SIGN_BORDERS, SIGN_EMBLEMS, tonesOf, weave } from './strike-sign/art.js';
import { SIGN_LAYOUTS, SIGN_LETTERINGS as LETTERINGS } from './strike-sign/lettering.js';
import { boardParts, gripTape, lieOf, SIGN_HANDLES, SIGN_SHAPES, staples, stickParts, strapping, together } from './strike-sign/shape.js';

/**
 * A picket sign at real size, in meters (one engine unit is one meter), that says whatever it is told to: a board stapled to a stick, lettered
 * to fill it. It stands on its butt at the origin, the board at the far end (+y) facing +z.
 *
 *     const sign = createStrikeSign(GFX, { message: 'ON\n*STRIKE*', back: 'FAIR PAY NOW' });
 *     scene.add(sign.group);
 *     sign.setMessage('NO CONTRACT\nNO WORK');          // at any time, in a hand or not
 *     man.hold(sign);                                   // held up over the head, the board facing the way they do
 *     const another = createStrikeSign(GFX, sign.design);
 *
 * A new line in a message is a new line on the sign, and what is between *asterisks* is in its second color. Long ones are broken into lines
 * by themselves. With a `back`, a second board goes on the other side of the stick and the two are stapled together round it.
 */
export const STRIKE_SIGN_DIMENSIONS = Object.freeze({
  /** How much of the stick shows below the board: the board of a sign held in a hand is clear of the head. */
  handle: 0.69,
  gripLength: 0.24, stapleWidth: 0.0127, unit: 'm',
});
export const SIGN_LETTERINGS = Object.freeze(Object.keys(LETTERINGS));
export { SIGN_BOARDS, SIGN_BORDERS, SIGN_EMBLEMS, SIGN_HANDLES, SIGN_LAYOUTS, SIGN_SHAPES };

/** How long the stick may be below the board, meters. */
export const SIGN_HANDLE_LENGTHS = Object.freeze({ min: 0.4, max: 1.1 });

/** What a sign is unless it is told otherwise. `boardColor` null is the board's own, `back` null no board behind. */
const PLAIN = Object.freeze({
  message: 'ON\n*STRIKE*', back: null, lettering: 'marker', layout: 'poster', ink: '#17171a', accent: '#c4161c', border: 'none', emblem: 'none',
  shape: 'landscape', board: 'poster board', boardColor: null, wear: 0.15, handle: 'lath', wood: 'pine', handleLength: STRIKE_SIGN_DIMENSIONS.handle,
  gripColor: '#26272b', tapeColor: '#8d9196', hands: HANDS.ONE,
});
const made = (design) => Object.freeze({ ...PLAIN, ...design });
/** Signs ready to carry, each a design to pass to `createStrikeSign` whole, or with anything in it changed. */
export const STRIKE_SIGNS = Object.freeze({
  'on strike': made({}),
  'union made': made({ message: 'UNION\nON *STRIKE*', back: 'NO CONTRACT\n*NO WORK*', lettering: 'block', board: 'corrugated plastic', ink: '#12306b', border: 'double', shape: 'portrait', emblem: 'star', handle: 'dowel', wear: 0 }),
  'fair pay': made({ message: 'FAIR PAY\n*$$$*\nFOR HARD WORK', board: 'cardboard', wear: 0.4 }),
  honk: made({ message: 'HONK\nif you support us', lettering: 'brush', boardColor: '#ffd52e', ink: '#141416' }),
  solidarity: made({ message: 'SOLIDARITY', lettering: 'block', shape: 'portrait', boardColor: '#c4161c', ink: '#fbf6ea', accent: '#fbf6ea', emblem: 'fist', border: 'line' }),
  huelga: made({ message: '¡HUELGA!', back: '¡Sí se puede!', lettering: 'brush', boardColor: '#b3121a', ink: '#fdf7e8', accent: '#111111', emblem: 'fist' }),
  stop: made({ message: "DON'T\nCROSS\nTHE LINE", lettering: 'block', shape: 'octagon', boardColor: '#b81420', ink: '#ffffff', accent: '#ffffff', border: 'line', board: 'plywood' }),
  'fine print': made({ message: 'My other sign has the *whole* list of demands on it', board: 'cardboard', shape: 'portrait', ink: '#1d2f66', wear: 0.3 }),
});
export const STRIKE_SIGN_NAMES = Object.freeze(Object.keys(STRIKE_SIGNS));

/** How far in from the head of the board the stick stops, how far apart the staples up its middle are, and how far in the rest are. */
const SHORT = 0.03, EVERY = 0.105, IN = 0.022;
const HEX = /^#[0-9a-f]{6}$/i;
const choice = (label, from) => (v) => { const names = Array.isArray(from) ? from : Object.keys(from); if (!names.includes(v)) throw new RangeError(`no sign ${label} called ${v}; choose ${names.join(', ')}`); return v; };
const hex = (label) => (v) => { if (!HEX.test(v)) throw new TypeError(`${label} must be a six-digit hex color`); return v; };
const text = (label) => (v) => { if (typeof v !== 'string') throw new TypeError(`${label} must be a string`); return v; };
const between = (label, lo, hi) => (v) => { if (!(v >= lo && v <= hi)) throw new RangeError(`${label} must be from ${lo} to ${hi}`); return v; };
const orNull = (check) => (v) => (v === null ? null : check(v));
/** Every part of a design: what it may be, and what has to be made again when it changes. */
const PARTS = Object.freeze({
  message: [text('message'), 'art'], back: [orNull(text('back')), 'board'], lettering: [choice('lettering', SIGN_LETTERINGS), 'art'], layout: [choice('layout', SIGN_LAYOUTS), 'art'],
  ink: [hex('ink'), 'art'], accent: [hex('accent'), 'art'], border: [choice('border', SIGN_BORDERS), 'art'], emblem: [choice('emblem', SIGN_EMBLEMS), 'art'],
  shape: [choice('shape', SIGN_SHAPES), 'board'], board: [choice('board', SIGN_BOARDS), 'board'], boardColor: [orNull(hex('boardColor')), 'art'], wear: [between('wear', 0, 1), 'board'],
  handle: [choice('handle', SIGN_HANDLES), 'stick'], wood: [choice('wood', WOOD_SPECIES), 'wood'], handleLength: [between('handleLength', SIGN_HANDLE_LENGTHS.min, SIGN_HANDLE_LENGTHS.max), 'stick'],
  gripColor: [hex('gripColor'), 'color'], tapeColor: [hex('tapeColor'), 'color'], hands: [choice('hands', Object.values(HANDS)), 'none'],
});

/**
 * @param {object} GFX The engine's graphics API.
 * @param {object} [options] A design, all of it or any part (what is not given is a plain sign's):
 * @param {string} [options.message] What the front says; `''` for a blank board.
 * @param {string|null} [options.back] What the back says, on a board of its own; null (the default) for none.
 * @param {string} [options.lettering] SIGN_LETTERINGS: `marker` (the default), `brush` or `block`, which is printed.
 * @param {string} [options.layout] SIGN_LAYOUTS: `poster` sizes each line to the board (the default), `even` keeps them all one size.
 * @param {string} [options.ink] and `accent`: the color of the lettering, and of what is *starred*, the border and the emblem.
 * @param {string} [options.border] SIGN_BORDERS; and `emblem`, SIGN_EMBLEMS.
 * @param {string} [options.shape] SIGN_SHAPES; `board`, what it is cut from (SIGN_BOARDS); `boardColor`, or null for that board's own.
 * @param {number} [options.wear] 0 (this morning's) to 1 (the ninth week).
 * @param {string} [options.handle] SIGN_HANDLES; `wood`, a species of textures/wood.js; `handleLength`, how much of it is below the board, meters.
 * @param {string} [options.gripColor] The cloth tape round the grip; `tapeColor`, the strips over the stick on the back of a single board.
 * @param {string} [options.hands] HANDS: carried in one hand (the default), the other free; or in both.
 * @param {number} [options.detail] How finely it is painted, 1 for 1536 pixels along the board.
 */
export function createStrikeSign(GFX, options = {}) {
  if (!GFX?.Group || !GFX?.Mesh || !GFX?.MeshPhysicalMaterial) throw new TypeError('createStrikeSign requires the Madness Engine GFX module');
  const { detail = 1, ...asked } = options;
  between('detail', 0.25, 2)(detail);
  const state = { ...PLAIN };
  const group = new GFX.Group();
  group.name = 'strike sign';
  const material = (name, props) => new GFX.MeshPhysicalMaterial({ name, metalness: 0, ...props });
  const steel = METALS.steel, cloth = weave(GFX);
  const mats = {
    front: material('sign front', { bumpScale: 0.0006 }), back: material('sign back', { bumpScale: 0.0006 }), edge: material('board edge', { roughness: 0.95 }),
    wood: material('stick', { roughness: 0.78, bumpScale: 0.0008 }), end: material('stick end', { roughness: 0.9 }),
    grip: material('grip tape', { roughness: 0.82, bumpMap: cloth, bumpScale: 0.0004 }), strap: material('cloth tape', { roughness: 0.48, clearcoat: 0.18, clearcoatRoughness: 0.5, bumpMap: cloth, bumpScale: 0.0003 }),
    staple: material('staples', { color: steel.color, metalness: 1, roughness: 0.3, envMapIntensity: 1.6 }),
  };
  const faces = { front: null, back: null }, meshes = {};
  const put = (name, patchwork, mat, casts = true) => {
    const old = meshes[name];
    if (old) { group.remove(old); old.geometry.dispose(); delete meshes[name]; }
    if (!patchwork) return;
    const m = new GFX.Mesh(Array.isArray(patchwork) ? together(GFX, patchwork) : patchwork.finish(GFX), mat);
    m.name = name; m.castShadow = casts; m.receiveShadow = true;
    group.add(meshes[name] = m);
    return m;
  };
  /** What follows from the design: how big everything is, and where. */
  const measure = () => {
    const { width, height } = SIGN_SHAPES[state.shape], { thick } = SIGN_BOARDS[state.board], { width: across, depth } = SIGN_HANDLES[state.handle];
    const at = state.handleLength + height / 2;
    return { width, height, thick, across, depth, at, stick: state.handleLength + height - SHORT, overall: state.handleLength + height };
  };
  const seed = 7;

  function buildStick() {
    const { stick } = measure(), { sides, ends } = stickParts(state.handle, stick);
    put('stick', sides, mats.wood); put('stick ends', ends, mats.end);
    put('grip', gripTape(state.handle, api.gripBounds.bottom, api.gripBounds.top), mats.grip);
  }
  function buildBoard() {
    const { width, height, thick, across, depth, at, stick } = measure(), joined = state.back !== null;
    const lie = lieOf({ width, height, half: across / 2, depth: depth / 2 + 0.0002, top: stick - at, joined, wear: state.wear, seed });
    const one = boardParts(state.shape, { width, height, at, thick, lie }), two = joined ? boardParts(state.shape, { width, height, at, thick, lie, turned: true }) : null;
    const board = put('board', [one.front, one.edge, one.back], [mats.front, mats.edge, joined ? mats.edge : mats.back]), behind = put('board behind', joined ? [two.front, two.edge, two.back] : null, [mats.back, mats.edge, mats.edge]);
    // (However thin it is, it is big: the line round it, where it is drawn, is as heavy as round anything else he has.)
    for (const m of [board, behind]) if (m) m.userData.ink = Math.max(1, 0.0055 / thick);
    // Up the middle into the stick, by twos; and round the outside, where there is another board to be stapled to.
    const n = Math.max(2, Math.round((height - 0.07) / EVERY)), places = [], e = 1e-3;
    const spot = (x, y, turn, side) => {
      const f = [-(lie(x + e, y) - lie(x - e, y)) / (2 * e), -(lie(x, y + e) - lie(x, y - e)) / (2 * e), 1], l = Math.hypot(...f), N = f.map((v) => v / l), z = lie(x, y);
      places.push({ at: [side * (x + N[0] * thick), y + at + N[1] * thick, side * (z + N[2] * thick)], n: [side * N[0], N[1], side * N[2]], turn });
    };
    for (const side of joined ? [1, -1] : [1]) {
      for (let i = 0; i <= n; i++) { const y = -height / 2 + 0.03 + (height - 0.095) * i / n; spot((i % 2 ? 1 : -1) * across * 0.2, y, 0.35 * Math.sin(i * 2.7 + side), side); }
      if (joined && side > 0) {
        const cut = state.shape === 'octagon' || state.shape === 'round';
        for (const sx of [-1, 1]) for (const v of cut ? [-0.32, 0.32] : [-1, 0, 1]) spot(sx * (width / 2 - IN), v * (height / 2 - IN), Math.PI / 2 + 0.2 * Math.sin(v * 5 + sx) - (cut ? 0 : v * sx * 0.75), side);
      }
    }
    put('staples', staples(places), mats.staple, false);
    put('tape', joined ? null : strapping(state.handle, [-height * 0.3, height * 0.27], { at, lie, seed }), mats.strap, false);
    api.dimensions = Object.freeze({ boardWidth: width, boardHeight: height, boardThickness: thick, stickLength: stick, handleLength: state.handleLength, gripLength: STRIKE_SIGN_DIMENSIONS.gripLength, overallLength: measure().overall, unit: 'm' });
  }
  function paint() {
    const { width, height } = measure(), { color, roughness, clearcoat } = SIGN_BOARDS[state.board], own = state.boardColor ?? color, long = Math.round(1536 * detail);
    faces.front = paintFace(GFX, state, state.message, { width, height, long, was: faces.front });
    // (The bare back of a board is the board's own color: only its front was painted.)
    faces.back = paintFace(GFX, state.back === null ? { ...state, boardColor: state.board === 'corrugated plastic' ? own : null } : state, state.back, { width, height, long: state.back === null ? long / 2 : long, was: faces.back });
    for (const side of ['front', 'back']) {
      const m = mats[side], { map, bump } = faces[side];
      Object.assign(m, { map, bumpMap: bump, roughness, clearcoat, clearcoatRoughness: 0.45 });
      m.color.set(map ? '#ffffff' : side === 'back' && state.back === null ? color : own);
      m.userData.tones = tonesOf(own, [state.ink, state.accent]);
      m.needsUpdate = true;
    }
    mats.edge.map?.dispose();
    mats.edge.map = edgeArt(GFX, state.board, state.board === 'corrugated plastic' ? own : color).map;
    mats.edge.color.set(mats.edge.map ? '#ffffff' : color);
    mats.edge.needsUpdate = true;
  }
  function grain() {
    const { base } = WOOD_SPECIES[state.wood], { map, bump } = woodTexture(GFX, state.wood, 'raw'), own = `#${base.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    Object.assign(mats.wood, { map, bumpMap: bump });
    mats.wood.color.set(map ? '#ffffff' : own);
    mats.end.map?.dispose();
    mats.end.map = endGrain(GFX, base);
    mats.end.color.set(mats.end.map ? '#ffffff' : own);
    mats.wood.needsUpdate = mats.end.needsUpdate = true;
  }
  const paints = () => { mats.grip.color.set(state.gripColor); mats.strap.color.set(state.tapeColor); };

  const api = {
    group, kind: 'strike sign', materials: Object.freeze(mats), dimensions: null,
    /** Where a hand takes it, up from the butt: the taped part. Carried in both, they are further apart, and the upper one higher. */
    get gripBounds() { return { bottom: 0.03, top: 0.03 + STRIKE_SIGN_DIMENSIONS.gripLength }; },
    /** The other hand's place on it: this far below the first. */
    secondGrip: 0.13,
    /** It is carried upright, its front (+z) the way whoever has it faces (people/raise.js): `clear` is how far the board's foot is above the fist. */
    get raised() { const { bottom, top } = api.gripBounds; return { clear: state.handleLength - Math.max((bottom + top) / 2, top - 0.05) }; },
    get handling() { return handlingOf({ hands: state.hands, reach: reachOf({ overallLength: measure().overall, gripLength: STRIKE_SIGN_DIMENSIONS.gripLength }) }); },
    /** All it is, as plain data: `createStrikeSign(GFX, sign.design)` makes it again. */
    get design() { return { ...state }; },
    get info() {
      const { width, height, thick, overall } = measure(), mm = (v) => (v * 1000).toFixed(v < 0.01 ? 1 : 0);
      return {
        'Length': `${overall.toFixed(3)} m`, ...handlingInfo(api.handling, reachOf({ overallLength: overall, gripLength: STRIKE_SIGN_DIMENSIONS.gripLength })),
        'Board': `${mm(width)} × ${mm(height)} mm, ${mm(thick)} mm ${state.board}${state.back === null ? '' : ', both sides'}`, 'Handle': SIGN_HANDLES[state.handle].about, 'Scale': '1 world unit = 1 meter',
      };
    },
    /** Changes any part of its design at once; what is not named stays. Nothing changes if any of it is not a choice there is. */
    set(patch) {
      const next = Object.entries(patch).filter(([, v]) => v !== undefined).map(([key, v]) => {
        if (!Object.hasOwn(PARTS, key)) throw new TypeError(`a sign has no ${key}; choose ${Object.keys(PARTS).join(', ')}`);
        return [key, PARTS[key][0](v)];
      });
      const what = new Set(next.filter(([key, v]) => state[key] !== v).map(([key, v]) => (key === 'back' && v !== null && state.back !== null ? 'art' : PARTS[key][1])));
      Object.assign(state, Object.fromEntries(next));
      if (what.has('stick')) buildStick();
      if (what.has('board') || what.has('stick')) { if (!what.has('stick')) buildStick(); buildBoard(); }
      if (what.has('board') || what.has('art')) paint();
      if (what.has('wood')) grain();
      if (what.has('color')) paints();
      return api;
    },
    setMessage: (message) => api.set({ message }),
    /** What the back says, or null to take that board off. */
    setBack: (back) => api.set({ back }),
    setLettering: (lettering) => api.set({ lettering }),
    setLayout: (layout) => api.set({ layout }),
    setInk: (ink) => api.set({ ink }),
    setAccent: (accent) => api.set({ accent }),
    setBorder: (border) => api.set({ border }),
    setEmblem: (emblem) => api.set({ emblem }),
    setShape: (shape) => api.set({ shape }),
    setBoard: (board) => api.set({ board }),
    setBoardColor: (boardColor) => api.set({ boardColor }),
    setWear: (wear) => api.set({ wear }),
    setHandle: (handle) => api.set({ handle }),
    setHandleLength: (handleLength) => api.set({ handleLength }),
    setWood: (wood) => api.set({ wood }),
    setGripColor: (gripColor) => api.set({ gripColor }),
    setTapeColor: (tapeColor) => api.set({ tapeColor }),
    /** One or both hands to carry it: this counts from the next time it is taken hold of. */
    setHands: (hands) => api.set({ hands }),
    /** The color the lettering reads best in on this board: black or white. */
    get plainInk() { return lightness(state.boardColor ?? SIGN_BOARDS[state.board].color) > 0.5 ? '#17171a' : '#fbf8f0'; },
    dispose() {
      for (const m of Object.values(meshes)) m.geometry.dispose();
      for (const f of Object.values(faces)) { f?.map?.dispose(); f?.bump?.dispose(); }
      mats.edge.map?.dispose(); mats.end.map?.dispose(); cloth?.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
  };
  // (All of it checked before any of it is made.)
  for (const [key, v] of Object.entries(asked)) {
    if (!Object.hasOwn(PARTS, key)) throw new TypeError(`a sign has no ${key}; choose ${Object.keys(PARTS).join(', ')}`);
    if (v !== undefined) state[key] = PARTS[key][0](v);
  }
  buildStick(); buildBoard(); paint(); grain(); paints();
  return api;
}

/** The controls for a sign, for the asset viewer: `sign()` is the sign they change, or null while there is none. */
export function signControls(sign) {
  const of = (key) => (sign()?.design ?? PLAIN)[key], set = (key) => (v) => { sign()?.set({ [key]: v }); };
  const field = (type, label, key, more = {}) => ({ type, label, get: () => of(key), set: set(key), ...more });
  // (A one-line box holds no new line: `/` with a space each side is one there.)
  const line = (v) => v.replace(/\s+\/\s+/g, '\n'), shown = (v) => (v ?? '').replaceAll('\n', ' / ');
  return [
    { type: 'select', label: 'Ready-made', options: STRIKE_SIGN_NAMES, set: (v) => { if (sign()) sign().set({ ...STRIKE_SIGNS[v], hands: of('hands') }); } },
    { type: 'text', label: 'Message', title: 'Put " / " where a new line starts and *asterisks* round what is in the second color', get: () => shown(of('message')), set: (v) => set('message')(line(v)) },
    { type: 'text', label: 'Back says', title: 'Leave it empty for one board with its bare back showing', get: () => shown(of('back')), set: (v) => set('back')(v.trim() ? line(v) : null) },
    field('select', 'Lettering', 'lettering', { options: SIGN_LETTERINGS }), field('select', 'Layout', 'layout', { options: SIGN_LAYOUTS }),
    field('color', 'Ink', 'ink'), field('color', 'Second color', 'accent'),
    { type: 'color', label: 'Board color', get: () => of('boardColor') ?? SIGN_BOARDS[of('board')].color, set: set('boardColor') },
    { type: 'select', label: 'Board', options: Object.keys(SIGN_BOARDS), get: () => of('board'), set: (v) => sign()?.set({ board: v, boardColor: null }) },
    field('select', 'Shape', 'shape', { options: Object.keys(SIGN_SHAPES) }), field('select', 'Border', 'border', { options: SIGN_BORDERS }), field('select', 'Emblem', 'emblem', { options: SIGN_EMBLEMS }),
    field('range', 'Wear', 'wear', { min: 0, max: 1, step: 0.05 }),
    field('select', 'Handle', 'handle', { options: Object.keys(SIGN_HANDLES) }), field('select', 'Wood', 'wood', { options: Object.keys(WOOD_SPECIES) }),
    field('range', 'Handle length (m)', 'handleLength', { ...SIGN_HANDLE_LENGTHS, step: 0.01 }), field('color', 'Grip tape', 'gripColor'), field('color', 'Back tape', 'tapeColor'),
  ];
}

/** The asset viewer's entry: every choice is live. */
export const assetViewer = Object.freeze({
  id: 'strike-sign',
  name: 'Strike sign (any message)',
  category: 'Props',
  group: 'street',
  options: {},
  build({ GFX, renderer = null }) {
    const sign = createStrikeSign(GFX);
    return Object.assign(sign, { environment: studioEnvironment(GFX, renderer), ui: signControls(() => sign) });
  },
});
