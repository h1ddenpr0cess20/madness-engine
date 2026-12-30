import * as GFX from '../../../src/gfx/index.js';
import {
  BASS_BODY_WOODS, BASS_COLORS, BASS_FRETBOARDS, BASS_NECK_WOODS, BASS_PICKUP_LAYOUTS, BASS_PICKUPS, BASS_SLOTS, BODY_WOODS, COLORS, createClaudecaster,
  createClaudegear, createDrumKit, createMicrophone, CYMBAL_FINISHES, DRUM_COLORS, DRUM_FINISHES, DRUM_KIT_DIMENSIONS, FINISHES, FRETBOARDS, FRONT_HEADS, HEADS, KIT_SIZES, MICROPHONE_COLORS, MICROPHONE_STANDS, NECK_WOODS, PICKGUARDS,
  PICKUP_LAYOUTS, PICKUP_SLOTS, PICKUPS, SHELL_WOODS, SNARE_METALS, STICKS,
} from '../../../src/instruments/index.js';
import { METALS, studioEnvironment } from '../../../src/props/metalglobe.js';

const names = (table) => (Array.isArray(table) ? [...table] : Object.keys(table));
const nice = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const choices = (table) => names(table).map((n) => [n, nice(n)]);
const CUSTOM = '(custom)';
const DRUM_SEAT = DRUM_KIT_DIMENSIONS.seatHeight;

/**
 * Makers of the viewer's controls for an instrument. `thing()` gives the one they change (made, and given to whoever is to play it,
 * when the first is touched), `now()` the one there is, or null; until then they show the `usual` choices.
 */
function makers(thing, now, usual) {
  const info = () => now()?.info ?? usual;
  const pick = (label, options, get, set) => ({ type: 'select', label, options, get, set: (v) => { if (v !== CUSTOM) set(thing(), v); } });
  const tint = (label, get, set) => ({ type: 'color', label, get, set: (v) => { set(thing(), v); } });
  return {
    info, pick, tint,
    /** A color by its name in `table`, and any other. */
    color: (table) => [
      pick('Color', [[CUSTOM, CUSTOM], ...choices(table)], () => Object.keys(table).find((k) => table[k].hex === info().color && table[k].finish === info().finish) ?? CUSTOM, (g, v) => g.setColor(v)),
      tint('Color (custom)', () => info().color, (g, v) => g.setColor(v)),
    ],
    finish: (table) => pick('Finish', choices(table), () => info().finish, (g, v) => g.setFinish(v)),
    /** A burst's own colors, from the middle out: the last is its edge. */
    burst: () => [['Burst, middle', () => 0], ['Burst, edge', (b) => b.length - 1]].map(([label, at]) => tint(label, () => { const { burst: b } = info(); return b ? b[at(b)] : '#000000'; }, (g, v) => {
      const { finish, burst: b } = g.info;
      if (b) g.setFinish(finish, b.map((c, i) => (i === at(b) ? v : c)));
    })),
    /** Whole layouts, then slot by slot. */
    pickups: (layouts, slots, kinds) => [
      pick('Layout', [[CUSTOM, CUSTOM], ...Object.keys(layouts)], () => Object.keys(layouts).find((k) => layouts[k].every((kind, i) => info().pickups[slots[i]] === kind)) ?? CUSTOM, (g, v) => g.setPickups(v)),
      ...slots.map((slot) => pick(nice(slot), choices(kinds), () => info().pickups[slot], (g, v) => g.setPickups({ [slot]: v }))),
    ],
  };
}
export const heading = (label) => ({ type: 'heading', label });
/** A list of controls with each heading's own folded away under it; `open` names one that starts open. */
export function fold(list, open) {
  const out = [];
  let into = out;
  for (const c of list) {
    if (c.type === 'heading') { into = []; out.push({ type: 'section', label: c.label, items: into, open: c.label === open }); } else into.push(c);
  }
  return out;
}

const USUAL_GUITAR = {
  color: COLORS['Claude terracotta'].hex, finish: COLORS['Claude terracotta'].finish, burst: null, bodyWood: 'alder', neckWood: 'maple', fretboard: 'rosewood',
  pickups: Object.fromEntries(PICKUP_SLOTS.map((slot, i) => [slot, PICKUP_LAYOUTS.SSS[i]])), pickupColor: '#f1efe8', knobColor: '#f1efe8', pickguard: 'white', hardware: 'chrome', arm: true,
};
function guitarControls(guitar, now) {
  const { info, pick, tint, color, finish, burst, pickups } = makers(guitar, now, USUAL_GUITAR);
  return [
    heading('Finish'), ...color(COLORS), finish(FINISHES), ...burst(),
    heading('Woods'),
    pick('Body', choices(BODY_WOODS), () => info().bodyWood, (g, v) => g.setBodyWood(v)),
    pick('Neck', choices(NECK_WOODS), () => info().neckWood, (g, v) => g.setNeckWood(v)),
    pick('Fingerboard', choices(FRETBOARDS), () => info().fretboard, (g, v) => g.setFretboard(v)),
    heading('Pickups'), ...pickups(PICKUP_LAYOUTS, PICKUP_SLOTS, PICKUPS),
    tint('Covers', () => info().pickupColor, (g, v) => g.setPickupColor(v)),
    heading('Parts'),
    pick('Pickguard', choices(PICKGUARDS), () => info().pickguard, (g, v) => g.setPickguard(v)),
    pick('Hardware', choices(METALS), () => info().hardware, (g, v) => g.setHardware(v)),
    tint('Knobs', () => info().knobColor, (g, v) => g.setKnobColor(v)),
    { type: 'check', label: 'Tremolo arm', get: () => info().arm, set: (on) => { guitar().setArm(on); } },
  ];
}

const USUAL_BASS = {
  color: BASS_COLORS['brown mahogany'].hex, finish: BASS_COLORS['brown mahogany'].finish, burst: null, bodyWood: 'mahogany', neckWood: 'jatoba and walnut', fretboard: 'rosewood',
  pickups: { neck: 'soapbar', bridge: 'soapbar' }, pickupColor: '#141416', knobColor: null, hardware: 'black',
};
function bassControls(bass, now) {
  const { info, pick, tint, color, finish, burst, pickups } = makers(bass, now, USUAL_BASS);
  return [
    heading('Finish'), ...color(BASS_COLORS), finish(FINISHES), ...burst(),
    heading('Woods'),
    pick('Body', choices(BASS_BODY_WOODS), () => info().bodyWood, (g, v) => g.setBodyWood(v)),
    pick('Neck', choices(BASS_NECK_WOODS), () => info().neckWood, (g, v) => g.setNeckWood(v)),
    pick('Fingerboard', choices(BASS_FRETBOARDS), () => info().fretboard, (g, v) => g.setFretboard(v)),
    heading('Pickups'), ...pickups(BASS_PICKUP_LAYOUTS, BASS_SLOTS, BASS_PICKUPS),
    tint('Covers', () => info().pickupColor, (g, v) => g.setPickupColor(v)),
    heading('Parts'),
    pick('Hardware', [['black', 'Black'], ...choices(METALS)], () => info().hardware, (g, v) => g.setHardware(v)),
    { type: 'check', label: 'Metal knobs', get: () => info().knobColor === null, set: (on) => { bass().setKnobColor(on ? null : '#1b1b1d'); } },
    tint('Knobs', () => info().knobColor ?? '#1b1b1d', (g, v) => g.setKnobColor(v)),
  ];
}

const USUAL_KIT = {
  size: 'rock', color: DRUM_COLORS['Claude terracotta sparkle'].hex, finish: DRUM_COLORS['Claude terracotta sparkle'].finish, shellWood: 'maple', heads: 'coated', frontHead: 'white logo',
  snare: 'steel', hardware: 'chrome', cymbals: 'traditional', sticks: 'hickory',
};
function drumControls(kit, now) {
  const { info, pick, color, finish } = makers(kit, now, USUAL_KIT);
  return [
    heading('Shells'),
    pick('Size', choices(KIT_SIZES), () => info().size, (k, v) => k.setSize(v)),
    ...color(DRUM_COLORS), finish(DRUM_FINISHES),
    pick('Wood', choices(SHELL_WOODS), () => info().shellWood, (k, v) => k.setShellWood(v)),
    pick('Snare', [['matching', 'Matching'], ...choices(SNARE_METALS)], () => info().snare, (k, v) => k.setSnare(v)),
    heading('Parts'),
    pick('Heads', choices(HEADS), () => info().heads, (k, v) => k.setHeads(v)),
    pick('Front head', choices(FRONT_HEADS), () => info().frontHead, (k, v) => k.setFrontHead(v)),
    pick('Hardware', choices(METALS), () => info().hardware, (k, v) => k.setHardware(v)),
    pick('Cymbals', choices(CYMBAL_FINISHES), () => info().cymbals, (k, v) => k.setCymbals(v)),
    pick('Sticks', choices(STICKS), () => info().sticks, (k, v) => k.setSticks(v)),
  ];
}
function microphoneControls(mic, now) {
  const { info, pick, tint } = makers(mic, now, { color: MICROPHONE_COLORS.charcoal, metal: 'steel', standMetal: 'black', windscreen: null });
  const metals = [['black', 'Black'], ...choices(METALS)];
  return [
    pick('Handle', [[CUSTOM, CUSTOM], ...choices(MICROPHONE_COLORS)], () => Object.keys(MICROPHONE_COLORS).find((k) => MICROPHONE_COLORS[k] === info().color) ?? CUSTOM, (m, v) => m.setColor(v)),
    tint('Handle (custom)', () => info().color, (m, v) => m.setColor(v)),
    pick('Grille', metals, () => info().metal, (m, v) => m.setMetal(v)),
    pick('Stand metal', metals, () => info().standMetal, (m, v) => m.setStandMetal(v)),
    { type: 'check', label: 'Windscreen', get: () => Boolean(info().windscreen), set: (on) => { mic().setWindscreen(on ? '#1b1b1d' : null); } },
    tint('Windscreen (color)', () => info().windscreen ?? '#1b1b1d', (m, v) => m.setWindscreen(v)),
  ];
}
const trianglesOf = (group) => { let n = 0; group.traverse((o) => { if (o.isMesh && o.geometry.index) n += o.geometry.index.count / 3; }); return Math.round(n); };

/** The Claudecaster on its own. */
export function claudecasterItem() {
  return {
    id: 'instruments/claudecaster',
    category: 'Instruments',
    group: 'guitars',
    name: 'Claudecaster',
    source: 'instruments/claudecaster',
    kind: 'object',
    async build() {
      const guitar = createClaudecaster(GFX), info = () => guitar.info;
      const set = (key) => ({ get: () => info().controls[key], set: (v) => guitar.setControls({ [key]: v }) });
      return {
        object: guitar.group, thing: guitar,
        environment: studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        ui: fold([
          ...guitarControls(() => guitar, () => guitar),
          heading('Controls'),
          { type: 'range', label: 'Volume', min: 1, max: 10, step: 0.1, ...set('volume') },
          { type: 'range', label: 'Tone (neck)', min: 1, max: 10, step: 0.1, ...set('tone') },
          { type: 'range', label: 'Tone (middle)', min: 1, max: 10, step: 0.1, ...set('tone2') },
          { type: 'range', label: 'Selector', min: 1, max: 5, step: 1, ...set('selector') },
        ], 'Finish'),
        info: {
          Source: 'instruments/claudecaster#createClaudecaster',
          Length: `${(guitar.dimensions.overallLength * 1000).toFixed(0)} mm`,
          Scale: `${(guitar.dimensions.scaleLength * 1000).toFixed(1)} mm`,
          get Weight() { return `${info().mass.toFixed(2)} kg`; },
          get 'Pickups on'() { return info().controls.on.join(' + ') || 'none'; },
          Triangles: trianglesOf(guitar.group),
        },
        dispose() { guitar.dispose(); },
      };
    },
  };
}

/** The Claudegear on its own. */
export function claudegearItem() {
  return {
    id: 'instruments/claudegear', category: 'Instruments', group: 'guitars', name: 'Claudegear bass', source: 'instruments/claudegear', kind: 'object',
    async build() {
      const bass = createClaudegear(GFX), info = () => bass.info;
      const set = (key) => ({ get: () => info().controls[key], set: (v) => bass.setControls({ [key]: v }) });
      return {
        object: bass.group, thing: bass,
        environment: studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        ui: fold([
          ...bassControls(() => bass, () => bass),
          heading('Controls'),
          ...['volume', 'balance', 'bass', 'mid', 'treble'].map((key) => ({ type: 'range', label: nice(key), min: 0, max: 10, step: 0.1, ...set(key) })),
          { type: 'check', label: 'Preamp on', ...set('eq') },
          { type: 'range', label: 'Mid frequency', min: 1, max: 3, step: 1, ...set('frequency') },
        ], 'Finish'),
        info: {
          Source: 'instruments/claudegear#createClaudegear',
          Length: `${(bass.dimensions.overallLength * 1000).toFixed(0)} mm`,
          Scale: `${(bass.dimensions.scaleLength * 1000).toFixed(0)} mm`,
          get Weight() { return `${info().mass.toFixed(2)} kg`; },
          Triangles: trianglesOf(bass.group),
        },
        dispose() { bass.dispose(); },
      };
    },
  };
}

/** The Claudewig on its own: its `play` clip works the pedals, the cymbals and the heads. */
export function drumKitItem() {
  return {
    id: 'instruments/drumkit', category: 'Instruments', group: 'drums', name: 'Claudewig drum kit', source: 'instruments/drumkit', kind: 'object',
    async build() {
      const kit = createDrumKit(GFX);
      return {
        object: kit.group, thing: kit,
        environment: studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        clips: ['idle', 'play'], loops: { idle: 4, play: 8 },
        pose: ({ clip, time }) => kit.pose({ clip, time }),
        ui: fold([
          ...drumControls(() => kit, () => kit),
          { type: 'range', label: 'Throne (m)', min: DRUM_SEAT[0], max: DRUM_SEAT[1], step: 0.005, get: () => kit.info.seat, set: (v) => kit.setSeat(v) },
        ], 'Shells'),
        info: {
          Source: 'instruments/drumkit#createDrumKit',
          get Drums() { return Object.entries(kit.info.drums).map(([k, [d, h]]) => `${k} ${d}×${h}″`).join(', '); },
          get Shells() { return `${kit.info.shellMass.toFixed(1)} kg`; },
          Triangles: trianglesOf(kit.group),
        },
        dispose() { kit.dispose(); },
      };
    },
  };
}

/** The Claudiophone on its own, loose or on a stand. */
export function microphoneItem() {
  return {
    id: 'instruments/microphone', category: 'Instruments', group: 'microphones', name: 'Claudiophone microphone', source: 'instruments/microphone', kind: 'object',
    async build() {
      const mic = createMicrophone(GFX, { stand: 'straight' });
      return {
        object: mic.group, thing: mic,
        environment: studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        ui: [
          { type: 'select', label: 'Stand', options: choices(MICROPHONE_STANDS), get: () => mic.info.stand, set: (v) => { mic.setStand(v); } },
          { type: 'range', label: 'Height (m)', min: 0.95, max: 1.85, step: 0.01, get: () => mic.info.height, set: (v) => mic.setHeight(v) },
          { type: 'check', label: 'Wireless', get: () => mic.info.wireless, set: (on) => { mic.setWireless(on); } },
          ...microphoneControls(() => mic, () => mic),
        ],
        info: { Source: 'instruments/microphone#createMicrophone', get Length() { return `${(mic.info.length * 1000).toFixed(0)} mm`; }, get Triangles() { return trianglesOf(mic.group); } },
        dispose() { mic.dispose(); },
      };
    },
  };
}

const stages = new WeakMap();
/** A place to stand for `person` (any of the people) that a drum kit can be put in with them. */
export function stageOf(person) {
  // (It says whose it is, for the scene builder.)
  if (!stages.has(person)) { const stage = new GFX.Group(); stage.name = 'stage'; stage.userData.person = person; stage.add(person.group); stages.set(person, stage); }
  return stages.get(person);
}
/** Controls that give `person` an instrument to play (each made when it is first wanted) and change it there. */
export function musicUi(person) {
  const MAKE = { claudecaster: createClaudecaster, claudegear: createClaudegear, claudewig: createDrumKit }, made = {}, is = { now: 'none' };
  function give(name) {
    if (name === is.now && (name === 'claudewig' ? person.kit : person.instrument) === made[name]) return made[name];
    person.getUp();
    made.claudewig?.group.removeFromParent();
    if (person.instrument) person.remove(person.instrument);
    is.now = name;
    if (name === 'none') return null;
    const thing = made[name] ??= MAKE[name](GFX);
    if (name === 'claudewig') { sing(null); stageOf(person).add(thing.group); person.sitAt(thing); } else person.putOn(thing);
    return thing;
  }
  // (A microphone is besides whatever is played, but not at the drums.)
  function sing(stand) {
    const mic = made.microphone;
    person.leaveMic();
    mic?.group.removeFromParent();
    if (stand === null) return null;
    if (is.now === 'claudewig') give('none');
    const next = made.microphone ??= createMicrophone(GFX);
    next.setStand(stand);
    if (stand !== 'none') stageOf(person).add(next.group);
    person.singAt(next);
    return next;
  }
  const micNow = () => (person.microphone && person.microphone === made.microphone ? made.microphone : null);
  const strap = (name) => ({ type: 'color', label: 'Strap', get: () => made[name]?.info.strap ?? '#1b1a1c', set: (v) => { give(name).setStrap(v); } });
  // (What it is made of shows only while it is had, and folded away.)
  const section = (label, when, items) => ({ type: 'section', label, when, items });
  return [
    heading('Music'),
    { type: 'select', label: 'Instrument', title: 'The play clip plays it (and sing, singing)', options: [['none', 'None'], ['claudecaster', 'Claudecaster guitar'], ['claudegear', 'Claudegear bass'], ['claudewig', 'Claudewig drum kit']], get: () => is.now, set: (v) => { give(v); } },
    { type: 'select', label: 'Microphone', title: 'The sing clip sings into it', options: [['off', 'None'], ['none', 'In the hand'], ['straight', 'On a stand'], ['boom', 'On a boom stand']], get: () => micNow()?.info.stand ?? 'off', set: (v) => { sing(v === 'off' ? null : v); } },
    section('Guitar options', () => is.now === 'claudecaster', [...guitarControls(() => give('claudecaster'), () => made.claudecaster), strap('claudecaster')]),
    section('Bass options', () => is.now === 'claudegear', [...bassControls(() => give('claudegear'), () => made.claudegear), strap('claudegear')]),
    section('Drum options', () => is.now === 'claudewig', drumControls(() => give('claudewig'), () => made.claudewig)),
    section('Microphone options', () => Boolean(micNow()), microphoneControls(() => micNow() ?? sing('none'), () => made.microphone)),
  ];
}
