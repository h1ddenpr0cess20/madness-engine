import * as GFX from '../../../src/gfx/index.js';
import {
  createSemi, ENGINE_COLORS, LETTER_FACES, SEMI_BRIGHTWORK, SEMI_CHOICES, SEMI_FINISHES, SEMI_GEAR, SEMI_INTERIORS, SEMI_PALETTES, SEMI_POWERS, SEMI_SCHEMES, SEMI_SURFACES, TRAILER_LOADS, TRAILER_SURFACES, TRAILERS,
} from '../../../src/vehicles/semi.js';
import { studioEnvironment } from '../../../src/props/metalglobe.js';
import { fold, heading } from './instruments.js';

const nice = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const names = (table) => (Array.isArray(table) ? [...table] : Object.keys(table));
const GEAR = { fairings: 'Side fairings', stacks: 'Exhaust stacks', visor: 'Sun visor', bullbar: 'Bull bar' };

/** What a clip of the viewer's does with the truck. */
export const SEMI_CLIPS = { parked: {}, cruise: { throttle: 0.4 }, 'full throttle': { throttle: 1 }, 'left turn': { throttle: 0.12, steer: 0.4 }, 'right turn': { throttle: 0.12, steer: -0.4 }, 'back it in': { brake: 0.5, steer: -0.05 }, brake: { brake: 0.7 } };

/** The controls of the truck's design. */
function semiControls(semi) {
  const d = () => semi.design, is = { lamps: 'off', turn: 'none', wipers: false };
  const pick = (label, table, get, set) => ({ type: 'select', label, options: names(table).map((n) => [n, nice(String(n))]), get, set });
  const own = (label, key, table = SEMI_CHOICES[key]) => pick(label, table, () => d()[key], (v) => { semi.set({ [key]: v }); });
  const haul = (label, key, table) => ({ ...pick(label, table, () => d().trailer[key], (v) => { semi.set({ trailer: { [key]: v } }); }) });
  const tint = (label, key) => ({
    type: 'color', label, get: () => d().colors[key] ?? SEMI_PALETTES[d().palette][key] ?? SEMI_INTERIORS[d().interior][key] ?? (SEMI_SURFACES[key] ?? TRAILER_SURFACES[key] ?? ['#ffffff'])[0], set: (v) => { semi.set({ colors: { [key]: v } }); },
  });
  const text = (label, key) => ({ type: 'text', label, get: () => d()[key], set: (v) => { semi.set({ [key]: v }); } });
  const door = (label, key) => ({ type: 'range', label, min: 0, max: 1, step: 0.01, get: () => semi.openings[key], set: (v) => { semi.open({ [key]: Number(v) }); } });
  const shine = () => semi.lights({ park: is.lamps !== 'off', low: is.lamps === 'low' || is.lamps === 'high', high: is.lamps === 'high', fog: is.lamps === 'low', turn: is.turn === 'none' ? null : is.turn });
  return fold([
    heading('Paint'), own('Palette', 'palette', SEMI_PALETTES), own('Scheme', 'scheme', SEMI_SCHEMES), own('Finish', 'finish', SEMI_FINISHES), own('Brightwork', 'brightwork', SEMI_BRIGHTWORK), tint('Body', 'body'), tint('Second color', 'panel'), tint('Stripe', 'stripe'),
    heading('Doors'), door('Hood', 'hood'), door('Left door', 'left'), door('Right door', 'right'), door('Trailer doors', 'gates'),
    heading('Parts'), own('Grille', 'grille'), own('Bumper', 'bumper'), own('Wheels', 'wheels'), ...SEMI_GEAR.map((k) => ({ type: 'check', label: GEAR[k], get: () => d().gear[k], set: (v) => { semi.set({ gear: { [k]: Boolean(v) } }); } })),
    heading('Trailer'), pick('Trailer', TRAILERS, () => d().trailer.kind, async (v) => { semi.set({ trailer: { kind: v } }); await semi.ready; }), haul('Livery', 'livery', SEMI_SCHEMES), haul('Load', 'load', TRAILER_LOADS), tint('Box', 'trailer skin'), tint('Doors', 'trailer door'),
    ...[['Skirts', 'skirts'], ['Tail', 'tail']].map(([label, key]) => ({ type: 'check', label, get: () => d().trailer[key], set: (v) => { semi.set({ trailer: { [key]: Boolean(v) } }); } })), { type: 'text', label: 'Name', get: () => d().trailer.name, set: (v) => { semi.set({ trailer: { name: v } }); } },
    heading('Lettering'), text('Company', 'name'), text('Line', 'line'), text('Number', 'number'), text('Badge', 'make'), text('Plate', 'plateText'), own('Face', 'face', LETTER_FACES), tint('Color', 'lettering'),
    heading('Cab'), own('Upholstery', 'interior', SEMI_INTERIORS), own('Instruments', 'screens'), own('Upper bunk', 'bunk'), tint('Seats', 'seat'), tint('Dashboard', 'dash'),
    heading('Engine'), pick('Paint', ENGINE_COLORS, () => d().engine.color, (v) => { semi.set({ engine: { color: v } }); }), pick('Horsepower', SEMI_POWERS.map(String), () => String(d().engine.hp), (v) => { semi.set({ engine: { hp: Number(v) } }); }),
    heading('Lamps'), pick('Lamps', ['off', 'park', 'low', 'high'], () => is.lamps, (v) => { is.lamps = v; shine(); }), pick('Signal', ['none', 'left', 'right', 'hazard'], () => is.turn, (v) => { is.turn = v; shine(); }),
    { type: 'check', label: 'Cab light', get: () => semi.lamps.cabin, set: (v) => { semi.lights({ cabin: Boolean(v) }); } }, { type: 'check', label: 'Wipers', get: () => is.wipers, set: (v) => { is.wipers = Boolean(v); semi.wipers(is.wipers); } },
  ], 'Paint');
}

/** The truck by itself, and with each trailer. */
export const semiItems = (countOf) => Object.entries(TRAILERS).map(([kind, { label }]) => ({
  id: `vehicles/semi/${kind === 'none' ? 'tractor' : kind}`, category: 'Vehicles', group: 'trucks', name: kind === 'none' ? 'Freightclauder Cascadence (sleeper tractor)' : `Freightclauder Cascadence and ${label}`, source: 'vehicles/semi', kind: 'object',
  async build() {
    const semi = await createSemi(GFX, { trailer: { kind, load: kind === 'flatbed' ? 'lumber' : 'none' } });
    let clip = null, last = 0;
    // (Driven as a game drives it, and held where it is.)
    const pose = ({ clip: now = 'parked', time = 0 }) => {
      if (now !== clip) { clip = now; semi.place(0, 0, 0); if (now === 'brake') semi.state.speed = 25; last = time; }
      semi.update(Math.max(0, time - last), SEMI_CLIPS[clip] ?? {});
      last = time;
      Object.assign(semi.state, { x: 0, z: 0, heading: 0 });
      semi.group.position.set(0, 0, 0);
    };
    pose({});
    return {
      object: semi.group, semi, environment: studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null), pose, clips: Object.keys(SEMI_CLIPS), ui: semiControls(semi),
      info: { Source: `vehicles/semi#createSemi({ trailer: { kind: '${kind}' } })`, Length: `${semi.length.toFixed(1)} m`, Weight: `${semi.mass.toLocaleString('en-US')} kg`, 'Top speed': `${Math.round(semi.topSpeed * 2.237)} mph`, ...countOf(semi.group) },
    };
  },
}));
