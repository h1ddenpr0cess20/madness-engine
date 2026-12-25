import * as GFX from '../../../src/gfx/index.js';
import {
  createMotorcycle, ENGINE_FINISHES, ENGINE_SIZES, LETTER_FACES, METALWORK, MOTORCYCLE_FINISHES, MOTORCYCLE_PALETTES, MOTORCYCLE_SCHEMES, MOTORCYCLES,
} from '../../../src/vehicles/motorcycles.js';
import { studioEnvironment } from '../../../src/props/metalglobe.js';
import { fold, heading, stageOf } from './instruments.js';

const nice = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const names = (table) => (Array.isArray(table) ? [...table] : Object.keys(table));
const GEAR = { lightbar: 'Light bar', guard: 'Engine guard', plate: 'License plate', sissybar: 'Sissy bar', frontfender: 'Front fender' };

/** What a clip of the viewer's does with a motorcycle. */
export const MOTORCYCLE_CLIPS = { parked: {}, cruise: { throttle: 0.35 }, 'full throttle': { throttle: 1 }, 'left turn': { throttle: 0.4, steer: 0.7 }, 'right turn': { throttle: 0.4, steer: -0.7 }, brake: { brake: 0.7 } };

/** The controls of a motorcycle's design. */
function bikeControls(bike) {
  const { choices, gear } = MOTORCYCLES[bike.kind], d = () => bike.design;
  const pick = (label, table, get, set) => ({ type: 'select', label, options: names(table).map((n) => [n, nice(String(n))]), get, set });
  const own = (label, key, table = choices[key]) => pick(label, table, () => d()[key], (v) => { bike.set({ [key]: v }); });
  const engine = (label, key, table = choices[key]) => pick(label, table, () => String(d().engine[key]), (v) => { bike.set({ engine: { [key]: key === 'cubes' ? Number(v) : v } }); });
  const tint = (label, key) => ({ type: 'color', label, get: () => d().colors[key] ?? MOTORCYCLE_PALETTES[d().palette][key] ?? '#1b1a1c', set: (v) => { bike.set({ colors: { [key]: v } }); } });
  const text = (label, key) => ({ type: 'text', label, get: () => d()[key], set: (v) => { bike.set({ [key]: v }); } });
  return fold([
    heading('Paint'), own('Palette', 'palette', MOTORCYCLE_PALETTES), own('Scheme', 'scheme', MOTORCYCLE_SCHEMES), own('Finish', 'finish', MOTORCYCLE_FINISHES),
    tint('Body', 'body'), tint('Second color', 'panel'), tint('Pinstripe', 'stripe'), tint('Frame', 'frame'), tint('Seat', 'seat'),
    heading('Lettering'), text('Name', 'name'), own('Face', 'face', LETTER_FACES), tint('Name color', 'lettering'), text('Plate', 'plateText'),
    heading('Engine'), engine('Heads', 'heads'), engine('Air cleaner', 'air'), engine('Primary', 'primary'), engine('Finish', 'finish', ENGINE_FINISHES), engine('Cubic inches', 'cubes', ENGINE_SIZES.map(String)),
    heading('Parts'), ...(choices.tank ? [own('Tank', 'tank')] : []), own('Handlebars', 'bars'), own('Exhaust', 'exhaust'), own('Seat', 'seat'), own('Wheels', 'wheels'), own('Tires', 'tires'), own('Brightwork', 'metal', METALWORK), own('Pipes', 'pipes', METALWORK),
    heading('Gear'), ...gear.map((k) => ({ type: 'check', label: GEAR[k] ?? nice(k), get: () => d().gear[k], set: (v) => { bike.set({ gear: { [k]: Boolean(v) } }); } })),
  ], 'Paint');
}

/** Drives `bike` as clip time goes on, and holds it where it is. */
export function runner(bike, clips = MOTORCYCLE_CLIPS) {
  let clip = null, last = 0;
  return ({ clip: now = 'parked', time = 0 }) => {
    if (now !== clip) { clip = now; bike.place(0, 0, 0); if (now === 'brake') bike.state.speed = 25; last = time; }
    bike.update(Math.max(0, time - last), clips[clip] ?? {});
    last = time;
    Object.assign(bike.state, { x: 0, z: 0, heading: 0 });
    bike.group.position.set(0, 0, 0);
    bike.group.rotation.y = 0;
  };
}

export const motorcycleItems = (countOf) => Object.entries(MOTORCYCLES).map(([kind, { label, maker, about }]) => ({
  id: `vehicles/motorcycles/${kind}`, category: 'Vehicles', group: 'motorcycles', name: `${maker} ${label} (${about})`, source: `vehicles/motorcycles/${kind}`, kind: 'object',
  async build() {
    const bike = await createMotorcycle(GFX, kind), pose = runner(bike);
    pose({});
    return {
      object: bike.group, bike, environment: studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null), pose, clips: Object.keys(MOTORCYCLE_CLIPS), ui: bikeControls(bike),
      info: { Source: `vehicles/motorcycles#createMotorcycle('${kind}')`, Length: `${bike.info.length} m`, 'Top speed': `${Math.round(bike.topSpeed * 2.237)} mph`, ...countOf(bike.group) },
    };
  },
}));

/** The controls that put `person` on a motorcycle; the viewer's stage stays where it is, and the machine runs under them. */
export function rideUi(person) {
  const made = {}, is = { now: 'none', going: 'parked' }, run = {};
  const tick = (time) => { if (person.riding && person.riding === made[is.now]) run[is.now]({ clip: is.going, time }); };
  return [
    heading('Ride'),
    {
      type: 'select', label: 'Motorcycle', title: 'Any clip can be played on it', options: [['none', 'None'], ...Object.entries(MOTORCYCLES).map(([k, { label }]) => [k, label])], get: () => (person.riding ? is.now : 'none'),
      async set(v) {
        person.getOff();
        for (const bike of Object.values(made)) bike.group.removeFromParent();
        is.now = v;
        if (v === 'none') return;
        const bike = made[v] ??= await createMotorcycle(GFX, v);
        if (is.now !== v) return;
        run[v] ??= runner(bike);
        const stage = stageOf(person);
        stage.userData.ride = tick;
        stage.add(bike.group);
        person.ride(bike);
      },
    },
    { type: 'select', label: 'Riding', options: Object.keys(MOTORCYCLE_CLIPS).map((k) => [k, k === 'parked' ? 'Stopped' : nice(k)]), get: () => is.going, set: (v) => { is.going = v; } },
  ];
}
