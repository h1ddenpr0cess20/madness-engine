import { METALS } from '../props/metalglobe.js';
import { hex, HEX, known } from './checks.js';
import { backAt, buildBody } from './claudegear/body.js';
import { abalone, BASS_COLORS, DECAL, headDecal } from './claudegear/finish.js';
import { buildHardware, buildKnob, buildStrings, buildToggle, BUTTONS, seatOf } from './claudegear/hardware.js';
import {
  BODY_BOTTOM, BODY_OUTLINE, BODY_THICKNESS, fretAt, FRETBOARD_RADIUS, FRETS, HEADSTOCK_LENGTH, INCH, KNOBS, NUT_WIDTH, onHead, SCALE, STRINGS, stringX, stringZ, TOGGLES, TOP,
} from './claudegear/layout.js';
import { buildNeck, neckBack } from './claudegear/neck.js';
import { BASS_PICKUPS, BASS_SLOTS, buildBassPickup } from './claudegear/pickups.js';
import { BURSTS, burstColors, FINISHES, flake } from './finish.js';
import { Solid, volume } from './shape.js';
import { tonewood } from './tonewood.js';

/**
 * The Claudegear: a four-string electric bass after the Ibanez SR, slim, light and deeply cut away (`claudegear/layout.js` has every
 * measurement). Its color, its woods and its pickups are chosen when it is made or at any time after, and the characters wear it on a
 * strap and play it with their fingers.
 *
 *     const bass = createClaudegear(GFX, { color: 'transparent teal', bodyWood: 'swamp ash', pickups: 'soapbars' });
 *     scene.add(bass.group);
 *     bass.setNeckWood('maple and walnut').setFretboard('maple').setPickups({ bridge: 'music humbucker' });
 *     woman.putOn(bass);                   // on its strap, her hands on it
 *     woman.pose({ clip: 'play', time });  // the line under the Claudecaster's chords
 *
 * One unit is one meter. It stands on its end strap button at the origin, neck up (+y), its front to +z.
 */
const [xs, ys] = [0, 1].map((a) => BODY_OUTLINE.map((p) => p[a]));
export const CLAUDEGEAR_DIMENSIONS = Object.freeze({
  overallLength: (onHead([0, HEADSTOCK_LENGTH, 0])[1] - BODY_BOTTOM) / 1000,
  bodyLength: (Math.max(...ys) - BODY_BOTTOM) / 1000,
  bodyWidth: (Math.max(...xs) - Math.min(...xs)) / 1000,
  bodyThickness: BODY_THICKNESS / 1000,
  scaleLength: SCALE / 1000,
  nutWidth: NUT_WIDTH / 1000,
  fretboardRadius: FRETBOARD_RADIUS / 1000,
  frets: FRETS,
  unit: 'm',
});

/** The woods the body can be cut from, and how heavy each is (kg per cubic meter, as picked for basses). */
export const BASS_BODY_WOODS = Object.freeze({ okoume: 440, mahogany: 560, 'swamp ash': 420, walnut: 610, 'flame maple': 650, bubinga: 890, wenge: 870 });
/** The five-ply necks: the wood of the three wide plies and of the two stripes between them, and the weight of the whole. */
export const BASS_NECK_WOODS = Object.freeze({
  'jatoba and walnut': { main: 'jatoba', stripe: 'walnut', density: 840 }, 'maple and walnut': { main: 'maple', stripe: 'walnut', density: 690 },
  'roasted maple and bubinga': { main: 'roasted maple', stripe: 'bubinga', density: 680 }, 'wenge and maple': { main: 'wenge', stripe: 'maple', density: 840 },
  maple: { main: 'maple', stripe: 'maple', density: 700 },
});
export const BASS_FRETBOARDS = Object.freeze({ rosewood: 850, jatoba: 900, wenge: 870, ebony: 1050, maple: 700, 'roasted maple': 640, 'pau ferro': 870 });
/** Whole sets of pickups, neck to bridge. */
export const BASS_PICKUP_LAYOUTS = Object.freeze({
  soapbars: ['soapbar', 'soapbar'], PJ: ['split coil', 'jazz single'], JJ: ['jazz single', 'jazz single'], P: ['split coil', 'none'],
  music: ['none', 'music humbucker'], JM: ['jazz single', 'music humbucker'],
});
const PALE = '#f6dfb8';
export { BASS_COLORS, BASS_PICKUPS, BASS_SLOTS };

/** The bass's origin: the tip of the button it stands on. */
const ORIGIN = [0, BODY_BOTTOM + 2.4 - 0.6 - 12.3, 0];
/** Millimeters of the layout to meters in the bass's own frame. */
const local = (p) => p.map((v, i) => (v - ORIGIN[i]) / 1000);

// The parts are cut once, and each bass made from them.
const cut = {};
const once = (key, make) => (cut[key] ??= make());
/** What is routed out of the body: the neck's pocket, the pickups, the controls and the battery. */
const ROUTED = 0.46e6;

/**
 * Options, each with a setter to change it later:
 * `color` a name from BASS_COLORS (which brings its own finish) or a hex color; `finish` one of FINISHES; `burst` the colors of a burst,
 * middle first; `bodyWood`, `neckWood`, `fretboard`; `pickups` a layout's name or `{ neck, bridge }`; `pickupColor`, `knobColor` (null
 * for the hardware's metal); `hardware` a metal, or black; `strap` the strap's color.
 */
export function createClaudegear(GFX, options = {}) {
  const {
    color = 'brown mahogany', finish, burst, bodyWood = 'mahogany', neckWood = 'jatoba and walnut', fretboard = 'rosewood', pickups = 'soapbars',
    pickupColor = '#141416', knobColor = null, hardware = 'black', strap = '#1b1a1c',
  } = options;
  hex(strap, 'strap');
  const state = {
    color: null, finish: null, burst: null, bodyWood: null, neckWood: null, fretboard: null, pickups: {}, pickupColor, knobColor: null, hardware: null, strap,
    controls: { volume: 10, balance: 5, bass: 5, mid: 5, treble: 5, eq: true, frequency: 2 },
  };

  const group = new GFX.Group();
  group.name = 'Claudegear';
  const own = new Set(), made = [];
  const material = (name, props) => { const m = new GFX.MeshPhysicalMaterial({ name, metalness: 0, ...props }); own.add(m); return m; };
  const satin = { roughness: 0.46, clearcoat: 0.55, clearcoatRoughness: 0.2 }, plastic = { roughness: 0.42, clearcoat: 0.2, clearcoatRoughness: 0.3 };
  const mats = {
    body: material('body finish', { roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06, vertexColors: true }),
    neck: material('neck wood', satin), stripe: material('neck stripes', satin), board: material('fingerboard', { roughness: 0.55 }),
    inlay: material('inlays', { roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.1 }), sideDot: material('side dots', { color: '#e6e2d6', roughness: 0.45 }),
    nut: material('nut', { color: '#1c1b1b', roughness: 0.4 }), cover: material('covers', { color: '#121214', ...plastic }),
    metal: material('hardware', { metalness: 1, clearcoat: 0.12, clearcoatRoughness: 0.2, envMapIntensity: 1 }),
    knob: material('knobs', { metalness: 1, clearcoat: 0.12, clearcoatRoughness: 0.2, envMapIntensity: 1 }), mark: material('knob marks', { color: '#e9e6dc', roughness: 0.5 }),
    frets: material('nickel silver', { color: '#cfcbbd', metalness: 1, roughness: 0.24, envMapIntensity: 1 }),
    magnet: material('pole pieces', { color: '#a9a9a6', metalness: 1, roughness: 0.36, envMapIntensity: 1 }),
    dark: material('recesses', { color: '#0a0a0b', roughness: 0.8 }), pickup: material('pickup covers', plastic),
    wound: material('strings', { color: '#c6c2b6', metalness: 1, roughness: 0.4, envMapIntensity: 1 }),
  };
  const decalInk = material('headstock decal', { transparent: true, depthWrite: false, alphaTest: 0.02, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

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
  const { solid: bodySolid, depths } = once('body', buildBody), body = mesh('body', bodySolid, mats.body), neck = once('neck', buildNeck);
  mesh('neck', neck.neck, mats.neck);
  mesh('neck stripes', neck.stripe, mats.stripe);
  mesh('fingerboard', neck.board, mats.board);
  mesh('inlays', neck.dots, mats.inlay, { casts: false });
  mesh('side dots', neck.sideDots, mats.sideDot, { casts: false });
  mesh('frets', neck.frets, mats.frets);
  mesh('nut', neck.nut, mats.nut);
  mesh('truss rod cover', neck.cover, mats.cover, { casts: false });
  const fittings = once('hardware', buildHardware);
  mesh('hardware', fittings.metal, mats.metal);
  mesh('recesses', fittings.dark, mats.dark, { casts: false });
  mesh('back covers', fittings.cover, mats.cover);
  const strung = once('strings', buildStrings);
  mesh('strings', strung.wound, mats.wound);
  mesh('strings past the nut', strung.silk, mats.wound);

  const knobParts = once('knob', buildKnob), toggleParts = once('toggle', buildToggle), knobs = {}, toggles = {};
  const standing = (name, at) => { const g = new GFX.Group(); g.name = name; g.position.set(...local(seatOf(at))); group.add(g); return g; };
  for (const [name, at] of Object.entries(KNOBS)) {
    const k = knobs[name] = standing(`${name} knob`, at);
    mesh(`${name} knob body`, knobParts.body, mats.knob, { at: ORIGIN, parent: k });
    mesh(`${name} knob mark`, knobParts.mark, mats.mark, { at: ORIGIN, parent: k, casts: false });
  }
  for (const [name, at] of Object.entries(TOGGLES)) {
    const t = standing(`${name} switch`, at), lever = toggles[name] = new GFX.Group();
    lever.name = `${name} lever`;
    t.add(lever);
    mesh(`${name} switch nut`, toggleParts.nut, mats.metal, { at: ORIGIN, parent: t });
    mesh(`${name} switch lever`, toggleParts.lever, mats.metal, { at: ORIGIN, parent: lever });
  }
  mesh('headstock decal', once('decal', () => {
    const { from, to, bass, treble } = DECAL, at = [[bass, from], [bass, to], [treble, from], [treble, to]];
    return new Solid().mesh(at.map(([x, v]) => onHead([x, v, 0.06])), [[0, 1, 2], [1, 3, 2]], { core: onHead([0, from, -5]), uv: (p, i) => [(at[i][1] - from) / (to - from), (treble - at[i][0]) / (treble - bass)] });
  }), decalInk, { casts: false });

  const dress = (mat, species, bump) => {
    const maps = tonewood(GFX, species);
    mat.map = maps.map; mat.bumpMap = maps.bump; mat.bumpScale = bump;
    mat.color.set(species === 'maple' || species === 'flame maple' ? PALE : '#ffffff');
    mat.needsUpdate = true;
  };
  function paintBody() {
    const { finish: f, color: c } = state, hidden = f === 'solid' || f === 'metallic', m = mats.body;
    const colors = BURSTS[f] ? burstColors(GFX, f, state.burst, depths) : new Float32Array(depths.length * 3).fill(1);
    body.geometry.setAttribute('color', new GFX.BufferAttribute(colors, 3));
    if (hidden) { m.map = null; m.bumpMap = f === 'metallic' ? flake(GFX) : null; m.bumpScale = 0.12; m.needsUpdate = true; } else dress(m, state.bodyWood, 0.15);
    m.color.set(BURSTS[f] || f === 'natural' ? '#ffffff' : c);
    m.metalness = f === 'metallic' ? 0.62 : 0;
    m.roughness = f === 'metallic' ? 0.5 : 0.42;
    m.roughnessMap = f === 'metallic' ? flake(GFX) : null;
    m.envMapIntensity = f === 'metallic' ? 1.4 : 1;
    // Natural wood is oiled, not lacquered.
    Object.assign(m, f === 'natural' ? { clearcoat: 0.35, clearcoatRoughness: 0.34 } : { clearcoat: 1, clearcoatRoughness: 0.06 });
  }
  const PICKUP_MATERIAL = { cover: mats.pickup, poles: mats.magnet, metal: mats.metal, dark: mats.dark }, pickupGroups = {};
  function fitPickup(slot, kind) {
    const old = pickupGroups[slot];
    if (old) {
      old.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); made.splice(made.indexOf(o), 1); } });
      group.remove(old);
    }
    const g = new GFX.Group();
    g.name = `${slot} pickup`;
    for (const [part, solid] of Object.entries(once(`${slot} ${kind}`, () => buildBassPickup(slot, kind)))) {
      if (!solid.empty) mesh(`${slot} pickup ${part}`, solid, PICKUP_MATERIAL[part], { parent: g, casts: part !== 'dark' });
    }
    group.add(g);
    pickupGroups[slot] = g;
    state.pickups[slot] = kind;
  }
  const layoutOf = (value) => {
    if (typeof value === 'string') return Object.fromEntries(BASS_SLOTS.map((slot, i) => [slot, BASS_PICKUP_LAYOUTS[known(BASS_PICKUP_LAYOUTS, value, 'pickup layout')][i]]));
    if (!value || typeof value !== 'object') throw new TypeError('pickups must be a layout’s name or { neck, bridge }');
    for (const [slot, kind] of Object.entries(value)) { known(BASS_SLOTS, slot, 'pickup slot'); known(BASS_PICKUPS, kind, 'pickup'); }
    return value;
  };
  const metal = (mat, name) => {
    if (name === 'black') { mat.color.set('#26262a'); mat.roughness = 0.3; return; }
    mat.color.set(METALS[name].color);
    mat.roughness = Math.max(0.07, METALS[name].roughness);
  };

  /** Points on it, in its own frame, that whoever plays it needs (as the Claudecaster's). */
  const string = (i, y) => local([stringX(i, y), y, stringZ(i, y)]);
  const button = ({ at, dir }) => Object.freeze({ at: Object.freeze(local(at.map((v, i) => v + dir[i] * 5))), dir });
  const sling = Object.freeze({
    strings: STRINGS.length, played: 'fingers',
    horn: button(BUTTONS.horn), end: button(BUTTONS.end),
    middle: Object.freeze(local([0, 96, 0])),
    outline: Object.freeze(BODY_OUTLINE.map((p) => Object.freeze(local([...p, 0]).slice(0, 2)))),
    backAt: (x, y) => { const z = backAt(x * 1000 + ORIGIN[0], y * 1000 + ORIGIN[1]); return z === null ? null : z / 1000; },
    string: (i, y) => string(i, y * 1000),
    fretted: (i, n) => string(i, fretAt(n) + (fretAt(n - 1) - fretAt(n)) * 0.3),
    neckBack: (n) => { const y = (fretAt(n) + fretAt(Math.max(0, n - 1))) / 2; return local([0, y, neckBack(y)]); },
    top: TOP / 1000,
  });

  const bodyVolume = once('volume', () => volume(bodySolid) - ROUTED);
  // (The neck is worked out by its section: its plies are open where they meet.)
  const neckVolume = once('neck volume', () => {
    let v = 146 * 60 * 14.5;
    for (let y = 203; y < SCALE; y += 4) for (let x = -30; x < 31; x += 2) if (Math.abs(x) < 31 - (y - 203) * 0.018) v += Math.max(0, TOP + 3.5 - neckBack(y, x)) * 8;
    return v;
  }), boardVolume = 666 * 50 * 5.4;
  const api = {
    group,
    /** What `putOn` and `remove` know it by. */
    name: 'claudegear', kind: 'instrument', dimensions: CLAUDEGEAR_DIMENSIONS, sling, knobs, toggles,
    materials: Object.freeze({ ...mats }),

    /** A color by name (BASS_COLORS), which brings the finish it is known in, or any hex color, which keeps the finish if it shows one. */
    setColor(value) {
      const named = Object.hasOwn(BASS_COLORS, value) ? BASS_COLORS[value] : null;
      if (!named && !HEX.test(value)) throw new TypeError(`color must be a six-digit hex color or one of ${Object.keys(BASS_COLORS).join(', ')}`);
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
    setBodyWood(species) { state.bodyWood = known(BASS_BODY_WOODS, species, 'body wood'); paintBody(); return api; },
    setNeckWood(name) {
      const { main, stripe } = BASS_NECK_WOODS[known(BASS_NECK_WOODS, name, 'neck wood')];
      state.neckWood = name;
      dress(mats.neck, main, 0.1);
      dress(mats.stripe, stripe, 0.1);
      decalInk.map = headDecal(GFX, main === 'maple' ? '#1c1410' : '#efe2c0');
      decalInk.visible = Boolean(decalInk.map);
      decalInk.needsUpdate = true;
      return api;
    },
    setFretboard(species) {
      state.fretboard = known(BASS_FRETBOARDS, species, 'fretboard');
      const pale = species.includes('maple');
      dress(mats.board, species, pale ? 0.1 : 0.35);
      Object.assign(mats.board, pale ? { roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.12 } : { roughness: 0.52, clearcoat: 0, clearcoatRoughness: 0 });
      // Abalone on the dark boards, black on the pale.
      mats.inlay.map = pale ? null : abalone(GFX);
      mats.inlay.color.set(pale ? '#121212' : mats.inlay.map ? '#ffffff' : '#a9c4bd');
      mats.inlay.needsUpdate = true;
      mats.sideDot.color.set(pale ? '#121212' : '#e6e2d6');
      return api;
    },
    /** A layout's name (BASS_PICKUP_LAYOUTS), or the kind for either slot: `{ bridge: 'music humbucker' }`. */
    setPickups(value) {
      for (const [slot, kind] of Object.entries(layoutOf(value))) if (state.pickups[slot] !== kind) fitPickup(slot, kind);
      return api;
    },
    setPickupColor(value) { mats.pickup.color.set(state.pickupColor = hex(value, 'pickupColor')); return api; },
    /** A hex color for the knobs, or null for the hardware's own metal. */
    setKnobColor(value) {
      state.knobColor = value === null ? null : hex(value, 'knobColor');
      mats.knob.metalness = value === null ? 1 : 0;
      if (value === null) metal(mats.knob, state.hardware); else { mats.knob.color.set(value); mats.knob.roughness = 0.4; }
      return api;
    },
    /** The metal of everything that is metal: `black`, as most are, or its name in METALS. */
    setHardware(name) {
      if (name !== 'black') known({ black: 1, ...METALS }, name, 'metal');
      state.hardware = name;
      metal(mats.metal, name);
      if (state.knobColor === null) metal(mats.knob, name);
      return api;
    },
    /** The color of the strap it is worn on. */
    setStrap(value) { state.strap = hex(value, 'strap'); return api; },
    /** The knobs from 0 to 10 (the balance and the three bands are even at 5), `eq` whether the preamp is on, and `frequency` which mid it works on, 1 to 3. */
    setControls(values = {}) {
      for (const [name, v] of Object.entries(values)) {
        known(Object.keys(state.controls), name, 'control');
        if (name === 'eq') { state.controls.eq = Boolean(v); continue; }
        const [low, high] = name === 'frequency' ? [1, 3] : [0, 10];
        if (!(v >= low && v <= high)) throw new RangeError(`${name} goes from ${low} to ${high}`);
        state.controls[name] = name === 'frequency' ? Math.round(v) : v;
      }
      for (const [name, k] of Object.entries(knobs)) k.rotation.z = ((5 - state.controls[name]) / 10) * (300 * Math.PI) / 180;
      toggles.eq.rotation.x = state.controls.eq ? -0.24 : 0.24;
      toggles.frequency.rotation.x = (2 - state.controls.frequency) * 0.24;
      return api;
    },

    get info() {
      const kg = (bodyVolume * BASS_BODY_WOODS[state.bodyWood] + neckVolume * BASS_NECK_WOODS[state.neckWood].density + boardVolume * BASS_FRETBOARDS[state.fretboard]) * 1e-9 + 1.32;
      return {
        name: 'Claudegear', kind: 'instrument', ...CLAUDEGEAR_DIMENSIONS, ...state, pickups: { ...state.pickups }, burst: state.burst && [...state.burst], controls: { ...state.controls },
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

  state.bodyWood = known(BASS_BODY_WOODS, bodyWood, 'body wood');
  api.setColor(color);
  if (finish !== undefined) api.setFinish(finish, burst);
  else if (burst !== undefined) throw new Error('burst colors need a burst finish');
  api.setHardware(hardware).setNeckWood(neckWood).setFretboard(fretboard).setPickups('soapbars').setPickups(pickups).setPickupColor(pickupColor).setKnobColor(knobColor).setStrap(strap).setControls();
  return api;
}
