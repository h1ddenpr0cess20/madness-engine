import { BOARDS, LOCAL, RADIO } from './text.js';
import { CITIES } from './map.js';
import { random } from './random.js';
import { isNight } from './trip.js';

/** What it is like to drive each kind of road (map.js), made up for the trip as it stands: `legFor(trip, road)`. */
const bends = (rand, long, most, grade = () => 0) => { const out = [{ m: 120, turn: 0, grade: grade(0) }]; let run = 120; while (run < long) { const m = 130 + rand() * 170, turn = (rand() - 0.5) * 2 * most; out.push({ m, turn, grade: grade(run / long) }); run += m; } out.push({ m: 90, turn: 0, grade: 0 }); return out; };
const sign = (at, words, more = {}) => ({ at, sign: words, ...more });

const KINDS = {
  sprawl: (r) => ({ country: 'sprawl', road: bends(r, 1500, 0.16), lane: 2, noZone: true, traffic: { cars: ['sedan', 'dark', 'suv', 'pickup', 'cabbot', 'cabbot', 'hauler'], many: 12, other: 6 },
    zones: [{ at: 0.42, long: 110, lanes: [3], has: [['pickup', 60, 3], ['cabbot', 84, 3], ['cabbot', 92, 3]] }], signs: [sign(0.1, 'TRUCKS\nRIGHT LANES', { dark: false }), sign(0.32, 'RIGHT LANE\nCLOSED\n(it is fine)', { dark: false })],
    radio: [{ at: 0.44, who: 'nicky', words: 'There are two robotaxis in the cones. They are being very polite to each other.', log: 'waymo' }] }),
  bay: (r) => ({ country: 'bay', road: bends(r, 1350, 0.12, (t) => (t > 0.25 && t < 0.45 ? 0.022 : t > 0.5 && t < 0.72 ? -0.022 : 0)), lane: 3, noZone: true, traffic: { cars: ['sedan', 'dark', 'suv', 'cabbot', 'cabbot', 'nap'], many: 13, other: 7, slow: 3 }, signs: [sign(0.2, 'TOLL\nyes, again')], how: 'Traffic. Nobody is going to let you in. Honking helps, or at least it helps you.' }),
  five: (r) => ({ country: 'five', road: bends(r, 1500, 0.12), lane: 1, traffic: { cars: ['sedan', 'suv', 'pickup', 'hauler', 'produce'], many: 8, other: 4 }, signs: [sign(0.5, 'NEXT SERVICES\n43 MILES')] }),
  valley: (r) => ({ country: 'valley', road: bends(r, 1350, 0.12), lane: 2, traffic: { cars: ['sedan', 'pickup', 'pickup', 'hauler', 'produce', 'suv'], many: 10, other: 5 }, geese: r() < 0.55 ? [{ at: 0.55, many: 7 }] : [], signs: [sign(0.3, 'FRUIT\nTHEN MORE FRUIT')] }),
  desert: (r) => ({ country: 'desert', road: bends(r, 1500, 0.14, (t) => (t < 0.5 ? 0.015 : -0.015)), lane: 1, traffic: { cars: ['sedan', 'suv', 'hauler', 'pickup'], many: 6, other: 3 }, signs: [sign(0.4, 'AVOID OVERHEATING\nTURN OFF A/C\nREGRET THINGS')] }),
  coast: (r) => ({ country: 'coast', road: bends(r, 1350, 0.34, (t) => Math.sin(t * 9) * 0.025), lane: 1, traffic: { cars: ['sedan', 'dark', 'suv', 'pickup', 'produce'], many: 8, other: 5 }, signs: [sign(0.45, 'SCENIC VIEW\nTRUCKS: IMAGINE IT')] }),
  mountain: (r) => ({ country: 'pass', road: bends(r, 1350, 0.42, (t) => (t < 0.45 ? 0.04 : -0.035)), lane: 2, traffic: { cars: ['sedan', 'suv', 'pickup', 'hauler'], many: 7, other: 4 }, signs: [sign(0.25, 'CURVES\nAHEAD', { dark: false })] }),
  donner: (r) => ({ country: 'snow', road: bends(r, 1200, 0.34, (t) => (t < 0.5 ? 0.04 : -0.03)), lane: 1, limit: 30, weather: 'snow', traffic: { cars: ['suv', 'suv', 'pickup', 'hauler'], many: 6, other: 4, slow: 16 }, from: 26, how: 'Chains are on. That took an hour and some skin. The limit is 30, and TURN ON WIPERS is a sentence the truck understands.', needs: 'chains' }),
  grapevine: (r, up) => ({ country: 'pass', lane: 2, road: up ? bends(r, 1300, 0.34, (t) => (t < 0.8 ? 0.055 : 0)) : bends(r, 1650, 0.32, (t) => (t < 0.05 ? 0 : t < 0.9 ? -0.06 : -0.01)), limit: up ? 55 : 35, from: up ? 45 : 32, traffic: { cars: ['sedan', 'suv', 'pickup', 'hauler'], many: 7, other: 4 }, ...(up ? { signs: [sign(0.2, 'TURN OFF A/C\nNEXT 6 MILES')], how: 'Up the Grapevine from the valley side. You will lose speed. Everybody loses speed. Stay right.' } : {
    ramps: [0.4, 0.68], signs: [sign(0.05, '6% GRADE\nNEXT 5 MILES', { dark: false }), sign(0.14, 'TRUCKS\n35 MPH\nTEST BRAKES'), sign(0.34, 'RUNAWAY\nTRUCK RAMP\nRIGHT', { dark: false }), sign(0.63, 'RUNAWAY\nTRUCK RAMP\nRIGHT', { dark: false })], radio: [{ at: 0.02, who: 'cb', words: 'Pick your gear at the top. Set the engine brake, and let it hold you. The pedal is for when that is not enough.', log: 'grade' }],
    how: 'Down the Grapevine: 6 percent, for five miles. JAKE 1, 2 or 3 sets the engine brake. The brake pedal works until it gets hot, and then it is a footrest. If that happens, there is a ramp on the right.' }) }),
};

/** The leg down `road` from where `trip` is, with what is on its radio and beside it: nothing twice in a trip, while there is more. */
export function legFor(trip, road) {
  const rand = random(trip.seed + trip.legs * 101 + 7), up = road.type === 'grapevine' && trip.city !== 'longbeach', leg = { hours: road.miles / 52, limit: 55, ...KINDS[road.type](rand, up) };
  const to = road.a === trip.city ? road.b : road.a, valley = road.type === 'valley' || road.type === 'five';
  // The first of the valley is always in the fog, and some of the rest; it rains now and then.
  if (valley && (!trip.beats.includes('fog') || rand() < 0.25)) {
    Object.assign(leg, { fog: 72, foggy: true, from: 38, traffic: { ...leg.traffic, many: 7, slow: 11 }, geese: [], jams: [{ at: 0.58, has: [['sedan', 0, 0], ['suv', 11, 0], ['pickup', 24, 0]] }] });
    leg.how = 'Tule fog. You can see about two car lengths of regret. Slow down until you can stop inside what you can see, keep right, and keep your lights on.';
    leg.radio = [{ at: 0.3, who: 'radio', words: 'Dense fog in the valley. If you cannot see it, it can still see you. Actually it cannot either. Slow down.', log: 'fog' }];
  } else if (!leg.weather && trip.legs && rand() < 0.22) leg.weather = 'rain';
  leg.night = isNight(trip);
  leg.signs = [...(leg.signs ?? []), sign(0.86, `${CITIES[to].name}\nNEXT EXIT`)];
  leg.title = `${road.name}, to ${CITIES[to].name}`; leg.miles = road.miles; leg.seed = 11 + trip.legs * 7; leg.mood = leg.night ? 'night' : 'road';
  leg.how ??= 'The road goes there. Stay on it, and stay out of the left lanes. You are allowed 55, and you leave more room than feels normal.';
  const fresh = (list, name) => { const left = list.filter((w) => !trip.heard.includes(name(w))); return left.length ? left : list; };
  const draw = (list, n, name) => { const from = [...fresh(list, name)], out = []; while (out.length < n && from.length) out.push(from.splice(Math.floor(rand() * from.length), 1)[0]); for (const w of out) if (!trip.heard.includes(name(w))) trip.heard.push(name(w)); return out; };
  const key = (w) => (typeof w === 'string' ? w.slice(0, 24) : w.words.slice(0, 24)), near = RADIO.filter((w) => w.for?.includes(road.type)), any = RADIO.filter((w) => !w.for);
  const said = [...draw(near, near.length && rand() < 0.8 ? 1 : 0, key), ...draw(any, 2, key)];
  leg.radio = [...(leg.radio ?? []), ...said.map((w, i) => ({ ...w, at: [0.08, 0.5, 0.74][i] }))];
  const boards = [...draw(LOCAL[road.type] ?? [], 1, key), ...draw(BOARDS, 2, key)];
  boards.forEach((b, i) => leg.signs.push({ at: [0.17, 0.38, 0.6][i], board: b, left: (i + trip.legs) % 2 === 1 && !['sprawl', 'bay'].includes(road.type) }));
  return leg;
}
export const LEG_KINDS = Object.freeze(Object.keys(KINDS));
