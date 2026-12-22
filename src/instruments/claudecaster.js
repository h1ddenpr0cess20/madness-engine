import { METALS } from '../props/metalglobe.js';
import { tonewood } from './claudecaster/tonewood.js';
import { backAt, buildBody } from './claudecaster/body.js';
import { BURSTS, burstColors, celluloid, COLORS, DECAL, FINISHES, flake, headDecal, knobLabel, knobNumbers, PICKGUARDS } from './claudecaster/finish.js';
import { ARM_AT, buildArm, buildGuard, buildHardware, buildKnob, buildPick, buildStrings, buildSwitch, BUTTONS } from './claudecaster/hardware.js';
import {
  BODY_BOTTOM, BODY_OUTLINE, BODY_THICKNESS, fretAt, FRETS, GUARD_TOP, HEADSTOCK_LENGTH, INCH, KNOBS, NUT_WIDTH, SCALE, STRINGS, stringX, stringZ, SWITCH, TOP,
} from './claudecaster/layout.js';
import { buildNeck, neckBack } from './claudecaster/neck.js';
import { buildPickup, PICKUP_SLOTS, PICKUPS } from './claudecaster/pickups.js';
import { Solid } from './claudecaster/shape.js';

/**
 * The Claudecaster: an electric guitar with a synchronized tremolo, made to the measurements of an early sixties
 * Stratocaster (`claudecaster/layout.js` has every one). Its color, its woods and its pickups are chosen when it is made or
 * at any time after, and the characters wear it on a strap and play it.
 *
 *     const guitar = createClaudecaster(GFX, { color: 'sonic blue', fretboard: 'rosewood', pickups: 'HSS' });
 *     scene.add(guitar.group);
 *     guitar.setFinish('three-tone burst').setBodyWood('swamp ash').setPickups({ bridge: 'p90' });
 *     man.putOn(guitar);                   // on its strap, his hands on it
 *     man.pose({ clip: 'play', time });    // and `man.remove(guitar)` takes it off again
 *
 * One unit is one meter. It stands on its end strap button at the origin, neck up (+y), its front to +z.
 */
export const CLAUDECASTER_DIMENSIONS = Object.freeze({
  overallLength: (SCALE + HEADSTOCK_LENGTH - BODY_BOTTOM) / 1000,
  bodyLength: (Math.max(...BODY_OUTLINE.map((p) => p[1])) - BODY_BOTTOM) / 1000,
  bodyWidth: (Math.max(...BODY_OUTLINE.map((p) => p[0])) - Math.min(...BODY_OUTLINE.map((p) => p[0]))) / 1000,
  bodyThickness: BODY_THICKNESS / 1000,
  scaleLength: SCALE / 1000,
  nutWidth: NUT_WIDTH / 1000,
  fretboardRadius: 0.18415,
  frets: FRETS,
  unit: 'm',
});

/** The woods the body can be cut from, and how heavy each is (kg per cubic meter, as picked for guitars). */
export const BODY_WOODS = Object.freeze({ alder: 430, 'swamp ash': 420, mahogany: 560, walnut: 610, koa: 600, maple: 680, 'flame maple': 650 });
/** The woods of the neck and of the fingerboard on it. A maple board on a maple neck is one piece, with the walnut stripe down its back. */
export const NECK_WOODS = Object.freeze({ maple: 700, 'flame maple': 680, 'roasted maple': 640, mahogany: 560 });
export const FRETBOARDS = Object.freeze({ rosewood: 850, maple: 700, 'roasted maple': 640, 'pau ferro': 870, ebony: 1050 });
/** Whole sets of pickups, neck to bridge, by the letters guitarists give them. */
export const PICKUP_LAYOUTS = Object.freeze({
  SSS: ['single coil', 'single coil', 'single coil'], HSS: ['single coil', 'single coil', 'humbucker'], HSH: ['humbucker', 'single coil', 'humbucker'],
  SSH: ['humbucker', 'single coil', 'single coil'], HH: ['humbucker', 'none', 'humbucker'], 'P90s': ['p90', 'none', 'p90'],
  lipsticks: ['lipstick', 'lipstick', 'lipstick'], rails: ['hot rails', 'hot rails', 'hot rails'],
});
/** Which pickups each place of the five-way selector turns on, from the bridge end. */
export const SELECTOR = Object.freeze([['bridge'], ['bridge', 'middle'], ['middle'], ['middle', 'neck'], ['neck']]);
export { BURSTS, COLORS, FINISHES, PICKGUARDS, PICKUP_SLOTS, PICKUPS };

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (value, label) => { if (!HEX.test(value)) throw new TypeError(`${label} must be a six-digit hex color`); return value; };
const known = (table, name, label) => {
  const names = Array.isArray(table) ? table : Object.keys(table);
  if (!names.includes(name)) throw new Error(`no ${label} called ${name}; choose ${names.join(', ')}`);
  return name;
};

/** The guitar's origin: the tip of the button it stands on. */
const ORIGIN = [0, BODY_BOTTOM - 12.9, 0];
/** Millimeters of the layout to meters in the guitar's own frame. */
const local = (p) => p.map((v, i) => (v - ORIGIN[i]) / 1000);

// The parts are cut once, and each guitar made from them.
const cut = {};
const once = (key, make) => (cut[key] ??= make());
/** A closed solid's volume, mm³. */
const volume = ({ pos, idx }) => {
  let v = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => pos.slice(idx[i + k] * 3, idx[i + k] * 3 + 3));
    v += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return Math.abs(v) / 6;
};
/** What is routed out of the body: the neck's pocket, the pickups and controls, the tremolo's block and its springs. */
const ROUTED = 0.62e6;

/**
 * Options, each with a setter to change it later:
 * `color` a name from COLORS (which brings its own finish) or a hex color; `finish` one of FINISHES; `burst` the colors of a
 * burst, middle first; `bodyWood`, `neckWood`, `fretboard`; `pickups` a layout's letters or `{ neck, middle, bridge }`;
 * `pickupColor`, `knobColor`; `pickguard` one of PICKGUARDS; `hardware` a metal; `arm` whether the tremolo arm is in; `strap`
 * the strap's color.
 */
export function createClaudecaster(GFX, options = {}) {
  const {
    color = 'Claude terracotta', finish, burst, bodyWood = 'alder', neckWood = 'maple', fretboard = 'rosewood', pickups = 'SSS',
    pickupColor = '#f1efe8', knobColor = pickupColor, pickguard = 'white', hardware = 'chrome', arm = true, strap = '#1b1a1c',
  } = options;
  known(METALS, hardware, 'metal');
  hex(strap, 'strap');

  const state = { color: null, finish: null, burst: null, bodyWood: null, neckWood: null, fretboard: null, pickups: {}, pickupColor, knobColor, pickguard: null, hardware, arm: Boolean(arm), strap, controls: { volume: 10, tone: 10, tone2: 10, selector: 5 } };

  const group = new GFX.Group();
  group.name = 'Claudecaster';
  const own = new Set(), made = [];
  const material = (name, props) => { const m = new GFX.MeshPhysicalMaterial({ name, metalness: 0, ...props }); own.add(m); return m; };
  const lacquer = { roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.045 };
  const plastic = { roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.12 };
  const mats = {
    body: material('body finish', { ...lacquer, vertexColors: true }),
    neck: material('neck wood', { roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.22 }),
    board: material('fingerboard', { roughness: 0.55 }),
    stripe: material('truss rod stripe', { roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.22 }),
    inlay: material('inlays', { roughness: 0.45 }),
    bone: material('bone nut', { color: '#ebe1c6', roughness: 0.42 }),
    guard: material('scratchplate', plastic),
    ply: material('scratchplate ply', { roughness: 0.5 }),
    metal: material('hardware', { metalness: 1, clearcoat: 0.12, clearcoatRoughness: 0.2, envMapIntensity: 1.6 }),
    frets: material('nickel silver', { color: '#cfcbbd', metalness: 1, roughness: 0.24, envMapIntensity: 1.5 }),
    magnet: material('pole pieces', { color: '#a9a9a6', metalness: 1, roughness: 0.36, envMapIntensity: 1.5 }),
    dark: material('recesses', { color: '#0a0a0b', roughness: 0.8 }),
    cover: material('pickup covers', plastic),
    bobbin: material('black bobbins', { color: '#121214', ...plastic }),
    knob: material('knobs', plastic),
    plain: material('plain strings', { color: '#d9d9d6', metalness: 1, roughness: 0.2, envMapIntensity: 1.6 }),
    wound: material('wound strings', { color: '#b9b4a6', metalness: 1, roughness: 0.42, envMapIntensity: 1.5 }),
  };
  const ink = (name) => material(name, { transparent: true, alphaTest: 0.02, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const inks = { decal: ink('headstock decal'), numbers: ink('knob numbers'), volume: ink('volume label'), tone: ink('tone label') };

  function mesh(name, solid, mat, { at, parent = group, casts = true } = {}) {
    const m = new GFX.Mesh(solid.finish(GFX, at ? [0, 0, 0] : ORIGIN), mat);
    m.name = name;
    if (at) m.position.set(...local(at));
    m.castShadow = casts;
    m.receiveShadow = true;
    parent.add(m);
    made.push(m);
    return m;
  }

  const { solid: bodySolid, depths } = once('body', buildBody);
  const body = mesh('body', bodySolid, mats.body);
  const neck = once('neck', buildNeck);
  mesh('neck', neck.neck, mats.neck);
  mesh('fingerboard', neck.board, mats.board);
  mesh('dots', neck.dots, mats.inlay, { casts: false });
  mesh('side dots', neck.sideDots, mats.inlay, { casts: false });
  mesh('frets', neck.frets, mats.frets);
  mesh('nut', neck.nut, mats.bone);
  const stripe = mesh('truss rod stripe', neck.stripe, mats.stripe, { casts: false });
  const guard = once('guard', buildGuard);
  mesh('scratchplate', guard.top, mats.guard);
  mesh('scratchplate ply', guard.middle, mats.ply, { casts: false });
  const fittings = once('hardware', buildHardware);
  mesh('hardware', fittings.metal, mats.metal);
  mesh('recesses', fittings.dark, mats.dark, { casts: false });
  mesh('back cover', fittings.cover, mats.guard);
  const strung = once('strings', buildStrings);
  mesh('plain strings', strung.plain, mats.plain);
  mesh('wound strings', strung.wound, mats.wound);
  const armParts = once('arm', buildArm), armGroup = new GFX.Group();
  armGroup.name = 'tremolo arm';
  armGroup.position.set(...local(ARM_AT));
  group.add(armGroup);
  mesh('arm', armParts.arm, mats.metal, { at: ORIGIN, parent: armGroup });
  mesh('arm tip', armParts.tip, mats.knob, { at: ORIGIN, parent: armGroup });

  const knobParts = once('knob', buildKnob), knobs = {};
  for (const [name, at] of Object.entries(KNOBS)) {
    const k = new GFX.Group();
    k.name = `${name} knob`;
    k.position.set(...local([...at, GUARD_TOP + 0.6]));
    group.add(k);
    mesh(`${name} knob body`, knobParts.body, mats.knob, { at: ORIGIN, parent: k });
    mesh(`${name} numbers`, knobParts.numbers, inks.numbers, { at: ORIGIN, parent: k, casts: false });
    mesh(`${name} label`, knobParts.label, name === 'volume' ? inks.volume : inks.tone, { at: ORIGIN, parent: k, casts: false });
    knobs[name] = k;
  }
  const { metal: switchMetal, dark: switchDark, parts: switchParts } = once('switch', () => {
    const metal = new Solid(), dark = new Solid();
    return { metal, dark, parts: buildSwitch(metal, dark) };
  });
  mesh('selector screws', switchMetal, mats.metal);
  mesh('selector slot', switchDark, mats.dark, { casts: false });
  const lever = new GFX.Group();
  lever.name = 'selector';
  lever.rotation.z = SWITCH.angle;
  group.add(lever);
  mesh('selector tip', switchParts.tip, mats.knob, { at: ORIGIN, parent: lever });
  mesh('selector lever', switchParts.lever, mats.metal, { at: ORIGIN, parent: lever });

  const decalSolid = once('decal', () => {
    const { from, to, bass, treble, z } = DECAL;
    return new Solid().mesh([[bass, from, z], [bass, to, z], [treble, from, z], [treble, to, z]], [[0, 1, 2], [1, 3, 2]], { core: [0, from, 0], uv: ([x, y]) => [(y - from) / (to - from), (treble - x) / (treble - bass)] });
  });
  mesh('headstock decal', decalSolid, inks.decal, { casts: false });

  // Its pick is not on it, but in the hand of whoever wears it.
  const pick = new GFX.Mesh(once('pick', buildPick).finish(GFX), material('pick', { color: '#c9603f', ...plastic }));
  pick.name = 'pick';
  pick.castShadow = pick.receiveShadow = true;
  made.push(pick);

  // Printed parts have nothing to show where there is no canvas to print them on.
  const print = (mat, map) => { mat.map = map; mat.visible = Boolean(map); mat.needsUpdate = true; };
  const dress = (mat, species, bump) => {
    const maps = tonewood(GFX, species);
    mat.map = maps.map; mat.bumpMap = maps.bump; mat.bumpScale = bump;
    mat.needsUpdate = true;
  };
  const luma = (c) => { const n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

  function paintBody() {
    const { finish: f, color: c } = state, hidden = f === 'solid' || f === 'metallic', m = mats.body;
    const colors = BURSTS[f] ? burstColors(GFX, f, state.burst, depths) : new Float32Array(depths.length * 3).fill(1);
    body.geometry.setAttribute('color', new GFX.BufferAttribute(colors, 3));
    m.color.set(BURSTS[f] || f === 'natural' ? '#ffffff' : c);
    m.metalness = f === 'metallic' ? 0.62 : 0;
    m.roughness = f === 'metallic' ? 0.5 : lacquer.roughness;
    m.roughnessMap = f === 'metallic' ? flake(GFX) : null;
    m.envMapIntensity = f === 'metallic' ? 1.5 : 1;
    if (hidden) { m.map = null; m.bumpMap = f === 'metallic' ? flake(GFX) : null; m.bumpScale = 0.12; m.needsUpdate = true; } else dress(m, state.bodyWood, 0.15);
  }
  const PICKUP_MATERIAL = { cover: mats.cover, bobbin: mats.bobbin, poles: mats.magnet, metal: mats.metal, dark: mats.dark };
  const pickupGroups = {};
  function fitPickup(slot, kind) {
    const old = pickupGroups[slot];
    if (old) {
      old.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); made.splice(made.indexOf(o), 1); } });
      group.remove(old);
    }
    const g = new GFX.Group();
    g.name = `${slot} pickup`;
    for (const [part, solid] of Object.entries(once(`${slot} ${kind}`, () => buildPickup(slot, kind)))) {
      if (!solid.empty) mesh(`${slot} pickup ${part}`, solid, PICKUP_MATERIAL[part], { parent: g, casts: part !== 'dark' });
    }
    group.add(g);
    pickupGroups[slot] = g;
    state.pickups[slot] = kind;
  }
  const layoutOf = (value) => {
    if (typeof value === 'string') return Object.fromEntries(PICKUP_SLOTS.map((slot, i) => [slot, PICKUP_LAYOUTS[known(PICKUP_LAYOUTS, value, 'pickup layout')][i]]));
    if (!value || typeof value !== 'object') throw new TypeError('pickups must be a layout’s name or { neck, middle, bridge }');
    for (const [slot, kind] of Object.entries(value)) { known(PICKUP_SLOTS, slot, 'pickup slot'); known(PICKUPS, kind, 'pickup'); }
    return value;
  };

  /** Points on it, in its own frame, that whoever plays it needs. */
  const string = (i, y) => local([stringX(i, y), y, stringZ(i, y)]);
  const sling = Object.freeze({
    horn: Object.freeze({ at: Object.freeze(local(BUTTONS.horn.at.map((v, i) => v + BUTTONS.horn.dir[i] * 5))), dir: BUTTONS.horn.dir }),
    end: Object.freeze({ at: Object.freeze(local(BUTTONS.end.at.map((v, i) => v + BUTTONS.end.dir[i] * 5))), dir: BUTTONS.end.dir }),
    /** The middle of the body, where it hangs from. */
    middle: Object.freeze(local([0, 60, 0])),
    /** The outline of the body, and how high its back is at (x, y) (null outside it). */
    outline: Object.freeze(BODY_OUTLINE.map((p) => Object.freeze(local([...p, 0]).slice(0, 2)))),
    backAt: (x, y) => { const z = backAt(x * 1000 + ORIGIN[0], y * 1000 + ORIGIN[1]); return z === null ? null : z / 1000; },
    /** String `i` (0 the low E) at `y` meters up from the saddles, and just behind fret `n`, where a finger holds it down. */
    string: (i, y) => string(i, y * 1000),
    fretted: (i, n) => string(i, fretAt(n) + (fretAt(n - 1) - fretAt(n)) * 0.3),
    /** The back of the neck behind fret `n`. */
    neckBack: (n) => { const y = (fretAt(n) + fretAt(Math.max(0, n - 1))) / 2; return local([0, y, neckBack(y)]); },
    top: TOP / 1000,
  });

  const bodyVolume = once('volume', () => volume(bodySolid) - ROUTED), neckVolume = once('neck volume', () => volume(neck.neck)), boardVolume = 420 * 49 * 4.8;
  const api = {
    group,
    /** What `putOn` and `remove` know it by. */
    name: 'claudecaster',
    kind: 'instrument',
    dimensions: CLAUDECASTER_DIMENSIONS,
    sling,
    knobs,
    selector: lever,
    pick,
    materials: Object.freeze({ ...mats }),

    /** A color by name (COLORS), which brings the finish it is known in, or any hex color, which keeps the finish if it shows one. */
    setColor(value) {
      const named = Object.hasOwn(COLORS, value) ? COLORS[value] : null;
      if (!named && !HEX.test(value)) throw new TypeError(`color must be a six-digit hex color or one of ${Object.keys(COLORS).join(', ')}`);
      state.color = named ? named.hex : value;
      if (named) state.finish = named.finish;
      else if (state.finish === 'natural' || BURSTS[state.finish] || !state.finish) state.finish = 'solid';
      paintBody();
      return api;
    },
    /** One of FINISHES; a burst takes its `colors`, from the middle out (two or three). */
    setFinish(value, colors) {
      known(FINISHES, value, 'finish');
      if (colors !== undefined && !BURSTS[value]) throw new Error(`a ${value} finish has no burst colors`);
      if (colors !== undefined && (!Array.isArray(colors) || colors.length !== BURSTS[value].length)) throw new TypeError(`a ${value} takes ${BURSTS[value].length} colors, from the middle out`);
      colors?.forEach((c) => hex(c, 'burst'));
      state.finish = value;
      state.burst = BURSTS[value] ? [...(colors ?? BURSTS[value])] : null;
      paintBody();
      return api;
    },
    setBodyWood(species) { state.bodyWood = known(BODY_WOODS, species, 'body wood'); paintBody(); return api; },
    setNeckWood(species) {
      state.neckWood = known(NECK_WOODS, species, 'neck wood');
      dress(mats.neck, species, 0.1);
      mats.neck.color.set(species.includes('maple') && species !== 'roasted maple' ? '#f6dfb8' : '#ffffff');
      print(inks.decal, headDecal(GFX, species === 'mahogany' || species === 'roasted maple' ? '#efe2c0' : '#1c1410'));
      dress(mats.stripe, 'walnut', 0.1);
      stripe.visible = state.fretboard === species || (state.fretboard === 'maple' && species === 'flame maple');
      return api;
    },
    setFretboard(species) {
      state.fretboard = known(FRETBOARDS, species, 'fretboard');
      const pale = species.includes('maple');
      dress(mats.board, species, pale ? 0.1 : 0.35);
      mats.board.color.set(species === 'maple' ? '#f6dfb8' : '#ffffff');
      // Maple boards are lacquered; the dark ones are left bare and oiled. The dots are black on maple, clay on the rest.
      Object.assign(mats.board, pale ? { roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.12 } : { roughness: 0.52, clearcoat: 0, clearcoatRoughness: 0 });
      mats.inlay.color.set(pale ? '#121212' : '#e4dcc6');
      stripe.visible = state.neckWood === species || (species === 'maple' && state.neckWood === 'flame maple');
      return api;
    },
    /** A layout's letters (PICKUP_LAYOUTS), or the kind for any of the slots by name: `{ bridge: 'humbucker' }`. */
    setPickups(value) {
      const next = layoutOf(value);
      for (const [slot, kind] of Object.entries(next)) if (state.pickups[slot] !== kind) fitPickup(slot, kind);
      return api;
    },
    setPickupColor(value) { mats.cover.color.set(state.pickupColor = hex(value, 'pickupColor')); return api; },
    setKnobColor(value) {
      mats.knob.color.set(state.knobColor = hex(value, 'knobColor'));
      const print_ = luma(value) < 0.5 ? '#e9e4d4' : '#24372c';
      print(inks.numbers, knobNumbers(GFX, print_));
      print(inks.volume, knobLabel(GFX, 'VOLUME', print_));
      print(inks.tone, knobLabel(GFX, 'TONE', print_));
      return api;
    },
    setPickguard(value) {
      const { face, ply, metal = false } = PICKGUARDS[known(PICKGUARDS, value, 'pickguard')], painted = !face.startsWith('#');
      state.pickguard = value;
      mats.guard.color.set(painted ? '#ffffff' : face);
      Object.assign(mats.guard, { map: painted ? celluloid(GFX, face) : null, metalness: metal ? 1 : 0, roughness: metal ? 0.38 : 0.3 });
      mats.ply.color.set(ply);
      Object.assign(mats.ply, { metalness: metal ? 1 : 0, roughness: metal ? 0.38 : 0.5 });
      mats.guard.needsUpdate = true;
      return api;
    },
    /** The metal of everything that is metal, by its name in METALS. */
    setHardware(metal) {
      const m = METALS[known(METALS, metal, 'metal')];
      state.hardware = metal;
      mats.metal.color.set(m.color);
      mats.metal.roughness = Math.max(0.07, m.roughness);
      return api;
    },
    /** Whether the tremolo arm is screwed in. */
    setArm(on) { state.arm = armGroup.visible = Boolean(on); return api; },
    /** The color of the strap it is worn on. */
    setStrap(value) { state.strap = hex(value, 'strap'); return api; },
    /** The knobs from 1 to 10 and the selector from 1 (the bridge) to 5 (the neck). */
    setControls(values = {}) {
      for (const [name, v] of Object.entries(values)) {
        known(['volume', 'tone', 'tone2', 'selector'], name, 'control');
        if (!(v >= 1 && v <= (name === 'selector' ? 5 : 10))) throw new RangeError(`${name} goes from 1 to ${name === 'selector' ? 5 : 10}`);
        state.controls[name] = name === 'selector' ? Math.round(v) : v;
      }
      // The number at the top of the skirt, toward the strings' far end, is the one it is set to.
      for (const [name, k] of Object.entries(knobs)) k.rotation.z = Math.PI / 2 - ((state.controls[name] - 0.5) / 11 + 0.045) * 2 * Math.PI;
      const along = (state.controls.selector - 3) * 4.4, dir = switchParts.dir;
      lever.position.set(...local([SWITCH.at[0] - dir[0] * along, SWITCH.at[1] - dir[1] * along, GUARD_TOP]));
      return api;
    },

    get info() {
      const kg = (bodyVolume * BODY_WOODS[state.bodyWood] + neckVolume * NECK_WOODS[state.neckWood] + boardVolume * FRETBOARDS[state.fretboard]) * 1e-9 + 0.98;
      return {
        name: 'Claudecaster', kind: 'instrument', ...CLAUDECASTER_DIMENSIONS, ...state, pickups: { ...state.pickups }, burst: state.burst && [...state.burst],
        controls: { ...state.controls, on: SELECTOR[state.controls.selector - 1].filter((slot) => state.pickups[slot] !== 'none') },
        /** Woods, metal and all, in kilograms. */
        mass: Math.round(kg * 100) / 100,
        strings: STRINGS.map((s) => ({ note: s.note, hz: s.hz, diameter: (s.gauge * INCH) / 1000, wound: s.wound })),
      };
    },
    dispose() {
      group.parent?.remove(group);
      for (const m of made) m.geometry.dispose();
      for (const m of own) m.dispose();
    },
  };

  known(BODY_WOODS, bodyWood, 'body wood');
  state.bodyWood = bodyWood;
  api.setColor(color);
  if (finish !== undefined) api.setFinish(finish, burst);
  else if (burst !== undefined) throw new Error('burst colors need a burst finish');
  api.setNeckWood(neckWood).setFretboard(fretboard).setPickups('SSS').setPickups(pickups).setPickupColor(pickupColor).setKnobColor(knobColor)
    .setPickguard(pickguard).setHardware(hardware).setArm(arm).setStrap(strap).setControls();
  return api;
}
