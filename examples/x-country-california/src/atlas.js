import { CARGO } from './cargo.js';
import { CITIES, OUTLINE, ROADS, exits } from './map.js';
import { random } from './random.js';

/** The map: California by hand, with the towns on it, the roads out of here, and what there is to find. */
const SCALE = 100, x = (lon) => (lon + 124.75) * SCALE * 0.8, y = (lat) => (42.35 - lat) * SCALE;
const XY = ([lat, lon]) => [x(lon), y(lat)];
/** Where a town's name goes, if not to its right: [across, down, how it is set]. */
const NAMES = { sf: [-13, 4, 'end'], oxnard: [-13, 12, 'end'], salinas: [-13, 12, 'end'], slo: [-13, 8, 'end'], longbeach: [-13, 17, 'end'], eureka: [15, -9], gilroy: [-13, 0, 'end'], losthills: [-12, -8, 'end'], sandiego: [-13, 6, 'end'], ontario: [6, -14], boron: [-8, 27, 'middle'], barstow: [6, -13], elcentro: [-2, 30, 'middle'], needles: [-13, 22, 'end'], sanjose: [13, -5], santanella: [14, 12], truckee: [15, -8], yuba: [13, -6], sacramento: [14, 8] };

/** A line as a hand would draw it. */
function hand(points, rand, shake = 3, step = 26) {
  let d = '';
  points.forEach(([px, py], i) => {
    if (!i) { d += `M${px.toFixed(1)} ${py.toFixed(1)}`; return; }
    const [qx, qy] = points[i - 1], n = Math.max(1, Math.round(Math.hypot(px - qx, py - qy) / step));
    for (let j = 1; j <= n; j++) { const t = j / n, w = j < n ? shake : 0; d += `L${(qx + (px - qx) * t + (rand() - 0.5) * w).toFixed(1)} ${(qy + (py - qy) * t + (rand() - 0.5) * w).toFixed(1)}`; }
  });
  return d;
}
function drawing(trip) {
  const rand = random(5), out = exits(trip.city), here = XY(CITIES[trip.city].at), parts = [];
  const coast = OUTLINE.map(XY);
  parts.push(`<path d="${hand([...coast, coast[0]], rand, 5)}" fill="#fff" stroke="#000" stroke-width="4.5"/>`);
  // The sea, and the hills.
  for (const [a, b] of [[60, 420], [20, 520], [110, 640], [190, 760], [70, 700], [280, 850], [400, 930], [180, 900], [20, 300]]) parts.push(`<path d="M${a} ${b}q9 -11 18 0q9 11 18 0q9 -11 18 0" fill="none" stroke="#000" stroke-width="2"/>`);
  for (const [la, lo] of [[39.9, -121], [38.7, -119.95], [38.2, -119.75], [37.75, -119.35], [37.2, -118.85], [36.6, -118.4], [36, -118.35], [41.4, -122.3], [40.9, -123.3], [34.4, -118.1], [35.9, -120.7], [33.6, -116.7]]) { const [a, b] = XY([la, lo]); parts.push(`<path d="M${a - 17} ${b + 12}L${a - 4} ${b - 12}L${a + 3} ${b - 2}L${a + 9} ${b - 9}L${a + 20} ${b + 12}M${a - 4} ${b - 12}l2 14" fill="none" stroke="#000" stroke-width="2"/>`); }
  for (const r of ROADS) {
    const [a, b] = [XY(CITIES[r.a].at), XY(CITIES[r.b].at)], from = out.some((e) => e.road === r);
    parts.push(`<path class="road${from ? ' out' : ''}" d="${hand([a, b], rand, 5, 20)}"${from ? '' : ' stroke-dasharray="7 5"'}/>`);
    if (from) parts.push(`<text class="shield" x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2}" text-anchor="middle">${r.name} · ${r.miles}</text>`);
  }
  for (const [words, la, lo, turn] of [['OREGON (no)', 42.13, -122.6, 0], ['NEVADA (legal says no)', 38, -117.35, 50], ['ARIZONA (look, do not touch)', 33.6, -114.15, -84], ['the ocean', 35.6, -123.2, 0]]) { const [a, b] = XY([la, lo]); parts.push(`<text class="land" style="fill:#000" x="${a}" y="${b}" text-anchor="middle" transform="rotate(${turn} ${a} ${b})">${words}</text>`); }
  for (const [id, c] of Object.entries(CITIES)) {
    const [a, b] = XY(c.at), [dx, dy, anchor = 'start'] = NAMES[id] ?? [13, 7], to = out.some((e) => e.to === id);
    parts.push(`<g class="town${to ? ' to' : ''}${trip.been?.includes(id) ? ' been' : ''}" data-to="${id}">${to ? `<circle class="ring" cx="${a}" cy="${b}" r="16"/><circle class="hit" cx="${a}" cy="${b}" r="30"/>` : ''}<circle cx="${a}" cy="${b}" r="${id === 'sf' ? 9 : 6.5}"/><text x="${a + dx}" y="${b + dy}" text-anchor="${anchor}">${c.name}${id === 'sf' ? ' ★' : ''}</text></g>`);
  }
  parts.push(`<g class="truck" transform="translate(${here[0]} ${here[1]})"><path d="M-22 -9V-29H6V-9ZM6 -9V-24H15L22 -16V-9Z" fill="#fff" stroke="#000" stroke-width="3"/><circle cx="-14" cy="-8" r="5"/><circle cx="0" cy="-8" r="5"/><circle cx="15" cy="-8" r="5"/></g>`);
  return `<svg class="map" viewBox="-20 0 960 1010" preserveAspectRatio="${innerWidth > 760 ? 'xMinYMid' : 'xMidYMid'} meet">${parts.join('')}</svg>`;
}

/** Shows the map until a town is picked (its id) or it is put away (null). */
export function readMap(ui, trip) {
  const { el } = ui, side = el('div', { className: 'side pen' }, el('h2', { textContent: 'Find it, load it, get it to San Francisco' }));
  for (const id of trip.want) side.append(el('p', { className: trip.got.includes(id) ? 'done' : '', textContent: CARGO[id].clue }));
  side.append(el('p', { textContent: 'You can go to any town with a ring round it. Nothing on here says what grows where. That would be the answer.' }));
  const close = el('button', { className: 'close pen', textContent: 'close', tabIndex: -1 }), over = ui.show(el('div', { id: 'atlas', className: 'over', innerHTML: drawing(trip) }, side, close));
  const towns = [...over.querySelectorAll('.town.to')];
  return ui.pickOne([...towns, close], { start: towns.length, shut: towns.length }).then((i) => { over.remove(); return i < towns.length ? towns[i].dataset.to : null; });
}

/** Lets the truck go along `road` on the map by itself, with something to read. */
export async function rideMap(ui, trip, road, words, honk = () => {}) {
  const { el } = ui, foot = el('div', { className: 'foot pen', textContent: words }), over = ui.show(el('div', { id: 'atlas', className: 'over', innerHTML: drawing(trip) }, foot));
  const truck = over.querySelector('.truck'), a = XY(CITIES[trip.city].at), b = XY(CITIES[road.a === trip.city ? road.b : road.a].at), long = Math.max(2.6, 1.4 + words.length * 0.036, road.miles / 60) * 1000, from = performance.now();
  over.addEventListener('pointerdown', honk);
  let skip = 0;
  await Promise.race([ui.next(1).then(() => { skip = 1e9; }), new Promise((done) => {
    const step = (now) => { const t = Math.min(1, (now - from + skip) / long), e = t * t * (3 - 2 * t); truck.setAttribute('transform', `translate(${a[0] + (b[0] - a[0]) * e} ${a[1] + (b[1] - a[1]) * e + Math.sin(now * 0.02) * 1.3})${b[0] < a[0] ? ' scale(-1 1)' : ''}`); if (t < 1 && !skip) requestAnimationFrame(step); else done(); };
    requestAnimationFrame(step);
  })]);
  ui.unfocus();
  over.remove();
}
