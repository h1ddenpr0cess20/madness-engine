/**
 * California, as far as a truck is concerned: the towns, the roads between them, and which way each one goes. Miles are about right
 * (they are rounded, and a town is a dot).
 */

/** Where a stop is (latitude, longitude), what its set looks like (`kind`: stops.js), and what is painted on its sign. */
export const CITIES = Object.freeze({
  eureka: { name: 'Eureka', at: [40.80, -124.16], kind: 'forest', motto: 'I have found it. It is damp.' },
  redding: { name: 'Redding', at: [40.59, -122.39], kind: 'forest', motto: 'Last stop before more California' },
  yuba: { name: 'Yuba City', at: [39.14, -121.62], kind: 'farm', motto: 'Keeping things moving' },
  truckee: { name: 'Truckee', at: [39.33, -120.18], kind: 'snow', motto: 'Chains, or a long think' },
  sacramento: { name: 'Sacramento', at: [38.58, -121.49], kind: 'city', motto: 'Where the rules are from' },
  sf: { name: 'San Francisco', at: [37.77, -122.42], kind: 'city', motto: 'Your ideas are safe here. Your car is not' },
  sanjose: { name: 'San Jose', at: [37.34, -121.89], kind: 'city', motto: 'Capital of the valley with no hills in the photos' },
  modesto: { name: 'Modesto', at: [37.64, -121.00], kind: 'farm', motto: 'Water, wealth, contentment, health' },
  gilroy: { name: 'Gilroy', at: [37.00, -121.57], kind: 'farm', motto: 'You already know' },
  salinas: { name: 'Salinas', at: [36.68, -121.66], kind: 'farm', motto: 'Lunch starts here' },
  santanella: { name: 'Santa Nella', at: [37.10, -121.02], kind: 'stop', motto: 'There is a windmill. Do not ask' },
  fresno: { name: 'Fresno', at: [36.74, -119.79], kind: 'farm', motto: 'It is a dry heat. So is the fruit' },
  slo: { name: 'San Luis Obispo', at: [35.28, -120.66], kind: 'farm', motto: 'Halfway, and smug about it' },
  losthills: { name: 'Lost Hills', at: [35.62, -119.69], kind: 'stop', motto: 'We looked everywhere' },
  bakersfield: { name: 'Bakersfield', at: [35.37, -119.02], kind: 'oil', motto: 'It nods' },
  boron: { name: 'Boron', at: [35.00, -117.65], kind: 'desert', motto: 'Element number five' },
  barstow: { name: 'Barstow', at: [34.90, -117.02], kind: 'desert', motto: 'Everybody stops. Nobody stays' },
  needles: { name: 'Needles', at: [34.85, -114.61], kind: 'desert', motto: 'Arizona is right there. Look at it' },
  oxnard: { name: 'Oxnard', at: [34.20, -119.18], kind: 'farm', motto: 'Bend over, pick one up, repeat' },
  longbeach: { name: 'Long Beach', at: [33.77, -118.19], kind: 'port', motto: 'Everything you own came through here' },
  ontario: { name: 'Ontario', at: [34.06, -117.65], kind: 'sheds', motto: 'Not that Ontario' },
  indio: { name: 'Indio', at: [33.72, -116.22], kind: 'desert', motto: 'Three weekends a year, very loud' },
  elcentro: { name: 'El Centro', at: [32.79, -115.56], kind: 'farm', motto: 'Fifty feet under the sea, and no sea' },
  sandiego: { name: 'San Diego', at: [32.72, -117.16], kind: 'port', motto: 'It is 72 degrees' },
});

/** The roads: from, to, what it says on the sign, miles, and what the drive is like (legs.js). */
export const ROADS = Object.freeze([
  ['eureka', 'redding', 'CA-299', 148, 'mountain'], ['eureka', 'sf', 'US-101', 271, 'coast'], ['redding', 'yuba', 'CA-99', 122, 'valley'], ['redding', 'sacramento', 'I-5', 162, 'five'],
  ['yuba', 'sacramento', 'CA-99', 43, 'valley'], ['truckee', 'sacramento', 'I-80', 102, 'donner'], ['sacramento', 'sf', 'I-80', 88, 'bay'], ['sacramento', 'modesto', 'CA-99', 75, 'valley'],
  ['sf', 'sanjose', 'US-101', 48, 'bay'], ['sanjose', 'gilroy', 'US-101', 32, 'coast'], ['gilroy', 'salinas', 'US-101', 27, 'coast'], ['gilroy', 'santanella', 'CA-152', 40, 'mountain'],
  ['modesto', 'sf', 'I-580', 92, 'bay'], ['modesto', 'fresno', 'CA-99', 95, 'valley'], ['modesto', 'santanella', 'CA-33', 42, 'valley'], ['santanella', 'sf', 'I-5', 117, 'five'],
  ['santanella', 'losthills', 'I-5', 128, 'five'], ['salinas', 'slo', 'US-101', 128, 'coast'], ['slo', 'oxnard', 'US-101', 138, 'coast'], ['slo', 'losthills', 'CA-46', 80, 'mountain'],
  ['fresno', 'bakersfield', 'CA-99', 109, 'valley'], ['bakersfield', 'losthills', 'CA-46', 47, 'valley'], ['bakersfield', 'boron', 'CA-58', 90, 'mountain'], ['boron', 'barstow', 'CA-58', 38, 'desert'],
  ['barstow', 'needles', 'I-40', 145, 'desert'], ['barstow', 'ontario', 'I-15', 82, 'desert'], ['bakersfield', 'longbeach', 'CA-99', 136, 'grapevine'], ['losthills', 'longbeach', 'I-5', 164, 'grapevine'],
  ['oxnard', 'longbeach', 'US-101', 82, 'sprawl'], ['longbeach', 'ontario', 'CA-60', 48, 'sprawl'], ['longbeach', 'sandiego', 'I-5', 108, 'sprawl'], ['ontario', 'indio', 'I-10', 88, 'sprawl'],
  ['indio', 'elcentro', 'CA-86', 85, 'desert'], ['elcentro', 'sandiego', 'I-8', 117, 'mountain'], ['ontario', 'sandiego', 'I-15', 112, 'sprawl'],
].map(([a, b, name, miles, type]) => Object.freeze({ id: `${a}-${b}`, a, b, name, miles, type })));

/** The state's edge, near enough for a drawing: down from the Oregon end, round by the desert, and up the coast. */
export const OUTLINE = Object.freeze([[42, -124.21], [42, -120], [39, -120], [35, -114.63], [34.72, -114.48], [34.3, -114.14], [33.95, -114.52], [33.4, -114.72], [32.72, -114.72], [32.53, -117.12], [32.85, -117.28], [33.2, -117.4], [33.6, -117.9], [33.73, -118.38], [34.03, -118.55], [34.02, -118.85], [34.27, -119.3], [34.42, -119.7], [34.46, -120.47], [34.9, -120.67], [35.17, -120.88], [35.65, -121.25], [36.3, -121.9], [36.62, -121.95], [36.82, -121.8], [36.97, -122.05], [37.5, -122.5], [37.8, -122.52], [38, -123.02], [38.3, -123.06], [38.95, -123.73], [39.6, -123.79], [40.02, -124.07], [40.44, -124.41], [41.05, -124.15], [41.75, -124.25]]);

export const DIRECTIONS = Object.freeze({ north: 0, northeast: 45, east: 90, southeast: 135, south: 180, southwest: 225, west: 270, northwest: 315 });

/** The roads out of `city`: [{ road, to, bearing (degrees from north), way ('north', ...) }]. */
export function exits(city) {
  return ROADS.filter((r) => r.a === city || r.b === city).map((road) => {
    const to = road.a === city ? road.b : road.a, [la, lo] = CITIES[city].at, [ma, mo] = CITIES[to].at;
    const bearing = ((Math.atan2((mo - lo) * Math.cos((la * Math.PI) / 180), ma - la) * 180) / Math.PI + 360) % 360;
    return { road, to, bearing, way: Object.keys(DIRECTIONS)[Math.round(bearing / 45) % 8] };
  }).sort((a, b) => a.bearing - b.bearing);
}
const apart = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
/** The ways out that go `way`, nearest first: more than one, if it is hard to say which was meant. */
export function toward(city, way) {
  const want = DIRECTIONS[way], near = exits(city).map((e) => ({ ...e, off: apart(e.bearing, want) })).filter((e) => e.off <= 60).sort((a, b) => a.off - b.off);
  return near.filter((e) => e.off < near[0].off + 22);
}

const names = Object.keys(CITIES), far = Object.fromEntries(names.map((a) => [a, Object.fromEntries(names.map((b) => [b, a === b ? 0 : Infinity]))])), via = Object.fromEntries(names.map((a) => [a, {}]));
for (const r of ROADS) { far[r.a][r.b] = far[r.b][r.a] = r.miles; via[r.a][r.b] = r.b; via[r.b][r.a] = r.a; }
for (const k of names) for (const a of names) for (const b of names) if (far[a][k] + far[k][b] < far[a][b]) { far[a][b] = far[a][k] + far[k][b]; via[a][b] = via[a][k]; }
/** Miles from `a` to `b` by road, and the first town on the way there. */
export const miles = (a, b) => far[a][b];
export const nextTown = (a, b) => via[a][b];
/** The fewest miles that take in all of `stops` between `from` and `to`, and their order. */
export function shortest(from, stops, to) {
  let best = { miles: Infinity, order: [] };
  const go = (at, left, run, order) => {
    if (run >= best.miles) return;
    if (!left.length) { if (run + far[at][to] < best.miles) best = { miles: run + far[at][to], order }; return; }
    for (const s of left) go(s, left.filter((x) => x !== s), run + far[at][s], [...order, s]);
  };
  go(from, stops, 0, []);
  return best;
}
