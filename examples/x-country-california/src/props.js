import * as GFX from 'madness-engine/gfx';
import { copy, createKit, sign } from './ink.js';

/**
 * What stands by a road and what goes along it, each drawn once and copied as often as it is wanted. Everything faces +z and stands on
 * y = 0. The lines are thicker than the ones round people: they are seen from a truck.
 */
const { PI } = Math, W = 0.03;
const wheel = (k, x, y, z, r, w = 0.24) => { k.round(new GFX.CylinderGeometry(r, r, w, 14), [x, y, z], { fill: 'ink', tilt: [0, 0, PI / 2] }); k.round(new GFX.CylinderGeometry(r * 0.5, r * 0.5, w + 0.03, 10), [x, y, z], { tilt: [0, 0, PI / 2], w: 0.012 }); };
const wheels = (k, wide, r, at) => { for (const z of at) for (const s of [-1, 1]) wheel(k, s * (wide / 2 - 0.1), r, z, r); };

/** A car's body from its side view: points [z, y] from the front bumper round over the roof to the back. */
function car(k, { wide = 1.8, body, glass, r = 0.33, axles = [1.35, -1.35], fill = 'paper', roof = 'paper' }) {
  const x = wide / 2, inset = 0.16, P = (s, [z, y], i) => [s * (x - (y > 0.95 ? inset : 0)), y, z, i];
  for (const s of [-1, 1]) {
    const side = body.map((p) => P(s, p).slice(0, 3));
    k.shape(side, { fill, w: W * 0.7, edge: fill !== 'ink' });
    for (const g of glass) k.shape(g.map(([z, y]) => [s * (x - inset * 0.7 + 0.012 - (y > 0.95 ? inset * 0.3 : 0)), y, z]), { fill: fill === 'ink' ? 'paper' : 'ink', edge: false });
  }
  for (let i = 0; i < body.length; i++) {
    const a = body[i], b = body[(i + 1) % body.length], over = a[1] > 1.2 && b[1] > 1.2;
    k.patch(over ? roof : fill, [P(-1, a).slice(0, 3), P(1, a).slice(0, 3), P(1, b).slice(0, 3), P(-1, b).slice(0, 3)]);
    if (fill !== 'ink') k.stroke([P(-1, a).slice(0, 3), P(1, a).slice(0, 3)], { w: W * 0.6 });
  }
  wheels(k, wide, r, axles);
}
const SEDAN = { body: [[2.2, 0.35], [2.2, 0.72], [1.1, 0.92], [0.35, 1.4], [-0.95, 1.42], [-1.65, 1.0], [-2.2, 0.95], [-2.25, 0.35]], glass: [[[0.95, 0.96], [0.32, 1.33], [-0.25, 1.35], [-0.25, 0.96]], [[-0.35, 0.96], [-0.35, 1.35], [-0.92, 1.35], [-1.45, 0.98]]] };
const SUV = { wide: 1.95, r: 0.37, body: [[2.3, 0.4], [2.3, 0.95], [1.2, 1.1], [0.6, 1.72], [-2.1, 1.74], [-2.35, 1.0], [-2.35, 0.4]], glass: [[[1.05, 1.12], [0.55, 1.62], [-0.2, 1.64], [-0.2, 1.12]], [[-0.3, 1.12], [-0.3, 1.64], [-1.95, 1.64], [-2.15, 1.12]]] };
const PICKUP = { wide: 1.98, r: 0.4, axles: [1.75, -1.65], body: [[2.8, 0.45], [2.8, 1.02], [1.5, 1.14], [0.95, 1.78], [-0.55, 1.8], [-0.7, 1.12], [-2.75, 1.1], [-2.8, 0.45]], glass: [[[1.35, 1.17], [0.9, 1.68], [0.2, 1.7], [0.2, 1.17]], [[0.1, 1.17], [0.1, 1.7], [-0.5, 1.7], [-0.6, 1.17]]] };
/** The back of a car: its lamps, its plate and its rear window. */
const tail = (k, z, y, wide, plate) => { for (const s of [-1, 1]) k.box([s * (wide / 2 - 0.22), y, z], [0.3, 0.13, 0.04], { fill: 'ink' }); if (plate) k.text(plate, [0, y, z - 0.03], { yaw: PI, height: 0.2, paper: '#fff', border: true }); };

function rig(k, { words, line = null, cab = true, hatch = '' }) {
  // The box, and what is under it.
  k.box([0, 1.15, -4.2], [2.6, 2.95, 13.6], { w: W, hatch, gap: 0.5 });
  k.box([0, 0.9, -4.2], [1.1, 0.25, 13], { fill: 'ink' });
  for (const s of [-1, 1]) { k.text(words, [s * 1.32, 2.85, -4.4], { yaw: s * PI / 2, height: 1.25 }); if (line) k.text(line, [s * 1.32, 1.85, -4.4], { yaw: s * PI / 2, height: 0.62 }); k.shape([[s * 1.3, 0.35, -5], [s * 1.3, 1.1, -5], [s * 1.3, 1.1, 0], [s * 1.3, 0.35, 0]], { w: W * 0.6 }); }
  k.stroke([[0, 1.2, -11.02], [0, 4.05, -11.02]], { w: W * 0.7 });
  for (const s of [-1, 1]) { k.stroke([[s * 0.4, 1.3, -11.03], [s * 0.4, 3.95, -11.03]], { w: W * 0.5 }); k.box([s * 1.05, 0.95, -11], [0.35, 0.16, 0.06], { fill: 'ink' }); }
  k.text(words, [0, 2.9, -11.05], { yaw: PI, wide: 1.9 });
  // The tractor.
  k.box([0, 0.75, 4.1], [2.4, 2.9, 2.3], { w: W, hatch: '' });
  if (cab) {
    k.box([0, 0.75, 6.1], [2.15, 1.35, 2.1], { w: W });
    k.shape([[-1.05, 2.2, 5.28], [1.05, 2.2, 5.28], [1.05, 3.05, 5.27], [-1.05, 3.05, 5.27]], { fill: 'ink' });
    for (const s of [-1, 1]) { k.shape([[s * 1.215, 2.2, 5], [s * 1.215, 3, 5], [s * 1.215, 3, 4.2], [s * 1.215, 2.2, 4.2]], { fill: 'ink' }); k.can([s * 1.3, 1, 2.8], 0.1, 3.3); }
    for (let i = 0; i < 6; i++) k.stroke([[-0.7, 0.95 + i * 0.18, 7.17], [0.7, 0.95 + i * 0.18, 7.17]], { w: W * 0.8 });
  } else {
    // Nobody is meant to see out of this one: cameras, and a face for the look of it.
    k.box([0, 0.75, 5.7], [2.3, 2.1, 1.4], { w: W });
    k.shape([[-1.0, 1.9, 6.42], [1.0, 1.9, 6.42], [1.0, 2.5, 6.42], [-1.0, 2.5, 6.42]], { fill: 'ink' });
    for (const s of [-1, 1]) { k.stroke([[s * 0.62, 2.22, 6.45], [s * 0.45, 2.16, 6.45], [s * 0.28, 2.22, 6.45]], { w: 0.05 }); k.can([s * 1.25, 3.3, 5.3], 0.16, 0.42, { fill: 'ink' }); }
    k.can([0, 3.65, 4.4], 0.3, 0.4); k.can([0, 4.05, 4.4], 0.12, 0.14, { fill: 'ink' });
  }
  wheels(k, 2.4, 0.5, [6.2, 1.6, 0.5, -8.6, -9.8]);
}

/** Things that go: { draw, long (front of the middle, back of it), wide, type }. */
const VEHICLES = {
  sedan: { ahead: 2.25, back: 2.25, wide: 1.8, draw(k) { car(k, SEDAN); tail(k, -2.27, 0.72, 1.8, 'LATE'); } },
  dark: { ahead: 2.25, back: 2.25, wide: 1.8, draw(k) { car(k, { ...SEDAN, fill: 'ink', roof: 'ink' }); for (const s of [-1, 1]) k.box([s * 0.68, 0.7, -2.27], [0.3, 0.12, 0.04]); } },
  suv: { ahead: 2.35, back: 2.35, wide: 1.95, draw(k) { car(k, SUV); tail(k, -2.38, 0.85, 1.95, 'KIDZ'); k.box([0, 1.15, -2.24], [1.4, 0.45, 0.06], { fill: 'ink' }); } },
  pickup: { ahead: 2.8, back: 2.8, wide: 1.98, draw(k) { car(k, PICKUP); tail(k, -2.82, 0.85, 1.98, 'NO TOFU'); } },
  // A robotaxi: a sedan with a hat that spins, and nobody in it.
  cabbot: { ahead: 2.35, back: 2.35, wide: 1.95, draw(k) {
    car(k, { ...SUV }); tail(k, -2.38, 0.85, 1.95, 'NOBODY'); k.can([0, 1.72, -0.6], 0.34, 0.2); k.can([0, 1.92, -0.6], 0.2, 0.2, { fill: 'ink' });
    for (const s of [-1, 1]) { k.can([s * 0.95, 0.95, 1.9], 0.09, 0.16, { fill: 'ink' }); k.text('CABBOT', [s * 1.0, 0.86, -0.4], { yaw: s * PI / 2, height: 0.42 }); }
  } },
  chp: { ahead: 2.35, back: 2.35, wide: 1.95, draw(k) { car(k, { ...SUV, fill: 'ink' }); for (const s of [-1, 1]) { k.shape([[s * 0.99, 0.45, 0.9], [s * 0.99, 1.08, 0.9], [s * 0.99, 1.08, -1.2], [s * 0.99, 0.45, -1.2]], { w: 0.012 }); k.text('HIGHWAY\nPATROL', [s * 1.0, 0.78, -0.15], { yaw: s * PI / 2, height: 0.5 }); } k.box([0, 1.74, -0.4], [1.2, 0.14, 0.24]); k.text('FOLLOW ME', [0, 1.2, -2.4], { yaw: PI, height: 0.42, paper: '#fff', border: true }); } },
  hauler: { ahead: 7.2, back: 11.1, wide: 2.6, draw(k) { rig(k, { words: 'SAME DAY STUFF', line: 'you wanted it Tuesday' }); } },
  produce: { ahead: 7.2, back: 11.1, wide: 2.6, draw(k) { rig(k, { words: 'GILL & SONS', line: 'Fresno, Calif.', hatch: '' }); } },
  nap: { ahead: 6.5, back: 11.1, wide: 2.6, draw(k) { rig(k, { words: 'NAP FREIGHT', line: 'you can close your eyes', cab: false }); } },
};

export function palm(k, h = 9) {
  const lean = 0.4 * (k.rand() - 0.5);
  for (const s of [-0.14, 0.14]) k.stroke([[s, 0, 0], [s + lean * 0.4, h * 0.5, 0], [s * 0.7 + lean, h, 0]], { w: 0.05, taper: 1 });
  for (let y = 0.6; y < h; y += 0.8) k.stroke([[-0.14 + (lean * y) / h, y, 0.02], [0.14 + (lean * y) / h, y + 0.1, 0.02]], { w: 0.03 });
  for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2, r = 1.7 + 0.5 * k.rand(), c = Math.cos(a), s = Math.sin(a); k.shape([[lean, h, 0], [lean + c * r * 0.55, h + 0.55, s * r * 0.55], [lean + c * r, h - 0.5 * k.rand() - 0.3, s * r], [lean + c * r * 0.5, h + 0.2, s * r * 0.5 + 0.12]], { fill: 'ink', edge: true, w: 0.03 }); }
}
function bushy(k, r, h, { trunk = 0.1, fill = 'paper' } = {}) {
  k.can([0, 0, 0], trunk, h, { fill: 'ink' });
  k.round(new GFX.IcosahedronGeometry(r, 1), [0, h + r * 0.6, 0], { fill, w: 0.045, scale: [1, 0.85, 1] });
  if (fill === 'paper') for (let i = 0; i < 12; i++) { const a = i * 2.4, y = h + r * (0.15 + 0.8 * k.rand()), q = r * 0.92 * Math.sqrt(Math.max(0.1, 1 - ((y - h - r * 0.6) / r) ** 2)); k.stroke([[Math.cos(a) * q, y, Math.sin(a) * q], [Math.cos(a + 0.3) * q, y - 0.25 * r, Math.sin(a + 0.3) * q]], { w: 0.035 }); }
}
function box(k, w, h, d, { floors = 0, words = null, hatch = '-z', dark = 0.4, doors = 0 } = {}) {
  k.box([0, 0, 0], [w, h, d], { w: 0.06, hatch, gap: 0.9 });
  if (floors) for (let f = 0; f < floors; f++) for (let i = 0; i < Math.floor(d / 2.4); i++) for (const s of [-1, 1]) if (k.rand() < 0.86) k.shape([[s * (w / 2 + 0.04), 1.2 + (f * h) / floors, -d / 2 + 0.8 + i * 2.4], [s * (w / 2 + 0.04), 2.7 + (f * h) / floors, -d / 2 + 0.8 + i * 2.4], [s * (w / 2 + 0.04), 2.7 + (f * h) / floors, -d / 2 + 2.2 + i * 2.4], [s * (w / 2 + 0.04), 1.2 + (f * h) / floors, -d / 2 + 2.2 + i * 2.4]], { fill: k.rand() < dark ? 'ink' : 'paper', w: 0.035 });
  if (doors) for (let i = 0; i < doors; i++) for (const s of [-1, 1]) { const z = -d / 2 + (d * (i + 0.5)) / doors; k.shape([[s * (w / 2 + 0.04), 1.1, z - 1.4], [s * (w / 2 + 0.04), 4.2, z - 1.4], [s * (w / 2 + 0.04), 4.2, z + 1.4], [s * (w / 2 + 0.04), 1.1, z + 1.4]], { w: 0.045, fill: i % 3 ? 'paper' : 'ink' }); }
  if (words) for (const s of [-1, 1]) k.text(words, [s * (w / 2 + 0.08), h * 0.74, 0], { yaw: s * PI / 2, height: h * 0.3 });
}
export function boxes(k, w, h, { cols = 1 } = {}) {
  const says = ['STUFF', 'MORE STUFF', 'RETURNS', 'FROM FAR', 'TARIFF', 'HOLIDAY'];
  for (let i = 0; i < h; i++) for (let j = 0; j < cols; j++) { const z = (j - (cols - 1) / 2) * 12.6; k.box([0, i * 2.62, z], [2.44, 2.6, 12.2], { w: 0.04, hatch: k.rand() < 0.3 ? 'x -x' : '', gap: 0.7 }); for (const s of [-1, 1]) { for (let q = -5; q <= 5; q += 1) k.stroke([[s * 1.24, i * 2.62 + 0.2, z + q], [s * 1.24, i * 2.62 + 2.4, z + q]], { w: 0.018 }); k.text(says[Math.floor(k.rand() * says.length)], [s * 1.28, i * 2.62 + 1.4, z], { yaw: s * PI / 2, height: 1.2, paper: '#fff' }); } }
}
const SCENERY = {
  palm: (k) => palm(k, 10), palm2: (k) => palm(k, 7.5),
  pole(k) { k.can([0, 0, 0], 0.13, 9, { r2: 0.1 }); for (const y of [7.4, 8.4]) { k.box([0, y, 0], [2.6, 0.14, 0.14], { w: 0.03 }); for (const x of [-1.15, -0.5, 0.5, 1.15]) k.can([x, y + 0.14, 0], 0.05, 0.16, { fill: 'ink' }); } },
  lamp(k) { k.can([0, 0, 0], 0.11, 9.5, { r2: 0.07 }); k.stroke([[0, 9.4, 0], [1.4, 9.9, 0], [2.6, 9.9, 0]], { w: 0.06 }); k.box([2.7, 9.75, 0], [0.7, 0.14, 0.3], { fill: 'ink' }); },
  shed: (k) => box(k, 26, 11, 60, { words: 'FULFILLMENT', doors: 12 }), shed2: (k) => box(k, 24, 9, 46, { words: 'EMPTY SHELVES CO.', doors: 9 }), data: (k) => { box(k, 22, 9, 48, { words: 'DATA CENTER', hatch: 'x -x' }); for (let i = 0; i < 6; i++) k.can([0, 9, -18 + i * 7.2], 1.8, 1.4); },
  house(k) { k.box([0, 0, 0], [8, 3.2, 10], { w: 0.05 }); for (const s of [-1, 1]) { k.shape([[s * 4.4, 3.1, -5.4], [s * 4.4, 3.1, 5.4], [0, 5.6, 5.4], [0, 5.6, -5.4]], { w: 0.05 }); k.shape([[s * 4.04, 0.9, -2.8], [s * 4.04, 2.2, -2.8], [s * 4.04, 2.2, -0.8], [s * 4.04, 0.9, -0.8]], { fill: 'ink' }); k.shape([[s * 4.04, 0, 1.4], [s * 4.04, 2.2, 1.4], [s * 4.04, 2.2, 2.5], [s * 4.04, 0, 2.5]], { w: 0.04 }); } },
  flats: (k) => box(k, 14, 15, 20, { floors: 4 }), tower: (k) => box(k, 16, 44, 18, { floors: 12, dark: 0.55 }), tower2: (k) => box(k, 13, 30, 15, { floors: 9, hatch: '' }), tower3(k) { for (let i = 0; i < 4; i++) k.stroke([[(i % 2 ? 9 : -9), 0, i < 2 ? 9 : -9], [0, 62, 0]], { w: 0.12 }); for (let y = 5; y < 56; y += 5) { const r = 9 * (1 - y / 62); k.shape([[-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r]], { w: 0.06 }); } },
  crane(k) { for (const x of [-7, 7]) for (const z of [-5, 5]) k.box([x, 0, z], [0.9, 24, 0.9], { w: 0.07 }); for (const z of [-5, 5]) { k.box([0, 23, z], [40, 1.2, 0.8], { w: 0.07 }); k.stroke([[-19, 23, z], [0, 36, 0], [19, 23, z]], { w: 0.1 }); } k.stroke([[0, 24, -5], [0, 36, 0], [0, 24, 5]], { w: 0.1 }); k.box([12, 12, 0], [2.4, 2.6, 8], { w: 0.05, hatch: 'x -x', gap: 0.6 }); for (const z of [-3, 3]) k.stroke([[12, 14.6, z], [12, 23, z]], { w: 0.04 }); },
  stack: (k) => boxes(k, 1, 3), stack2: (k) => boxes(k, 1, 4),
  almond: (k) => bushy(k, 2, 1.4), oak: (k) => bushy(k, 3.6, 2.2, { trunk: 0.3 }), shrub: (k) => bushy(k, 0.7, 0.15, { trunk: 0.05, fill: 'paper' }), dark: (k) => bushy(k, 1.2, 0.5, { fill: 'ink' }), cypress(k) { k.round(new GFX.ConeGeometry(1.1, 7, 12), [0, 3.9, 0], { fill: 'ink' }); k.can([0, 0, 0], 0.16, 0.6); },
  vines(k) { for (let i = 0; i < 6; i++) { const z = -10 + i * 4; k.can([0, 0, z], 0.06, 1.5, { fill: 'ink' }); k.round(new GFX.IcosahedronGeometry(0.8, 0), [0, 1.3, z + 1], { w: 0.04, scale: [0.6, 0.6, 1.7] }); } k.stroke([[0, 1.45, -11], [0, 1.45, 12]], { w: 0.03 }); },
  joshua(k) { k.can([0, 0, 0], 0.22, 2.2, { fill: 'ink', r2: 0.16 }); for (const [a, h] of [[0.4, 3.4], [2.5, 3.9], [4.4, 3.1]]) { const e = [Math.cos(a) * 1.1, h, Math.sin(a) * 1.1]; k.stroke([[0, 2.1, 0], [e[0] * 0.8, h * 0.76, e[2] * 0.8], e], { w: 0.13, taper: 1 }); for (let i = 0; i < 14; i++) { const b = i * 2.4, u = -0.3 + (i / 14) * 1.2; k.stroke([e, [e[0] + Math.cos(b) * 0.5, h + u * 0.6, e[2] + Math.sin(b) * 0.5]], { w: 0.04 }); } } },
  pine(k) { k.can([0, 0, 0], 0.2, 1.6, { fill: 'ink' }); for (let i = 0; i < 4; i++) k.round(new GFX.ConeGeometry(2.1 - i * 0.42, 2.9, 11), [0, 2.6 + i * 1.65, 0], { fill: i % 2 ? 'paper' : 'ink', w: 0.05 }); },
  drift(k) { k.round(new GFX.IcosahedronGeometry(1.5, 1), [0, 0, 0], { w: 0.04, scale: [0.8, 0.45, 3.4] }); },
  // It nods. The Owner would buy it.
  pump(k) { k.box([0, 0, 0], [2, 0.5, 6], { w: 0.05 }); for (const s of [-1, 1]) k.stroke([[s * 0.8, 0.5, -1], [0, 4.4, 0], [s * 0.8, 0.5, 1]], { w: 0.09 }); k.box([0, 4.3, 0.2], [0.5, 0.5, 6.4], { w: 0.05 }); k.round(new GFX.CylinderGeometry(1.15, 1.15, 0.5, 14), [0, 4.2, 3.7], { fill: 'ink', tilt: [0, 0, PI / 2] }); k.box([0, 0.5, -2.4], [1.2, 1.5, 1.4], { w: 0.04, hatch: 'x -x', gap: 0.3 }); k.stroke([[0, 4.4, -2.4], [0, 2, -2.4]], { w: 0.08 }); },
  cow(k) { k.box([0, 0.75, 0], [0.62, 0.72, 1.7], { w: 0.03 }); k.shape([[0.32, 0.95, 0.2], [0.32, 1.4, 0.35], [0.32, 1.42, -0.4], [0.32, 1.05, -0.5]], { fill: 'ink' }); k.shape([[-0.32, 0.9, 0.6], [-0.32, 1.35, 0.5], [-0.32, 1.2, -0.2]], { fill: 'ink' }); k.box([0, 1.15, 1.1], [0.36, 0.42, 0.6], { w: 0.03 }); for (const x of [-0.22, 0.22]) for (const z of [-0.65, 0.65]) k.can([x, 0, z], 0.06, 0.78); },
  tank(k) { k.can([0, 0, 0], 3.4, 6); k.round(new GFX.ConeGeometry(3.5, 1.4, 20), [0, 6.7, 0], { w: 0.05 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; k.stroke([[Math.cos(a) * 3.42, 0.2, Math.sin(a) * 3.42], [Math.cos(a) * 3.42, 5.8, Math.sin(a) * 3.42]], { w: 0.03 }); } },
  mill(k) { k.can([0, 0, 0], 0.9, 34, { r2: 0.5 }); k.box([0, 34, 0.4], [1.3, 1.3, 3.2], { w: 0.06 }); for (let i = 0; i < 3; i++) { const a = 0.4 + (i / 3) * PI * 2, c = Math.cos(a), s = Math.sin(a); k.shape([[0, 34.6, 2.1], [c * 7 - s * 0.9, 34.6 + s * 7 + c * 0.9, 2.1], [c * 17, 34.6 + s * 17, 2.1]], { w: 0.07 }); } },
  rock(k) { k.round(new GFX.IcosahedronGeometry(1.6, 0), [0, 0.6, 0], { w: 0.05, scale: [1.3, 0.8, 1] }); for (let i = 0; i < 5; i++) k.stroke([[0.4 + i * 0.25, 1.5 - i * 0.2, 1], [0.9 + i * 0.2, 0.6 - i * 0.1, 1.2]], { w: 0.03 }); },
  cone(k) { k.can([0, 0.05, 0], 0.24, 0.85, { r2: 0.05, w: 0.02 }); k.box([0, 0, 0], [0.6, 0.06, 0.6], { fill: 'ink' }); k.can([0, 0.38, 0], 0.165, 0.18, { r2: 0.12, fill: 'ink' }); },
  goose(k) { goose(k, 1.25); },
  barrier(k) { k.box([0, 0, 0], [0.55, 0.85, 6], { w: 0.03 }); k.stroke([[-0.29, 0.35, -3], [-0.29, 0.35, 3]], { w: 0.025 }); k.stroke([[0.29, 0.35, -3], [0.29, 0.35, 3]], { w: 0.025 }); },
  cable(k) { for (const s of [-1, 1]) k.box([s * 11, -14, 0], [2, 60, 2.6], { w: 0.12, hatch: 'x -x', gap: 1 }); k.box([0, 30, 0], [22, 2, 2], { w: 0.1 }); for (const s of [-1, 1]) for (let i = 1; i < 9; i++) for (const d of [-1, 1]) k.stroke([[s * 11, 44 - i * 0.5, 0], [s * 11, 0.6, d * i * 9]], { w: 0.05, shake: 0.02 }); },
};
/** The mascot. It has moved out too. */
export function goose(k, s = 1) {
  k.ball([0, 0.42 * s, -0.05 * s], 0.24 * s, { scale: [0.8, 0.8, 1.35], w: 0.014 });
  k.can([0, 0.5 * s, 0.17 * s], 0.075 * s, 0.42 * s, { r2: 0.05 * s, w: 0.014 });
  k.ball([0, 0.97 * s, 0.2 * s], 0.09 * s, { scale: [0.9, 0.95, 1.15], fill: 'ink' });
  k.shape([[-0.045 * s, 0.97 * s, 0.28 * s], [0, 0.95 * s, 0.44 * s], [0.045 * s, 0.97 * s, 0.28 * s]], { w: 0.01 });
  for (const i of [-1, 1]) { k.stroke([[i * 0.08 * s, 0.24 * s, 0], [i * 0.08 * s, 0.02 * s, 0.02 * s]], { w: 0.016 * s }); for (let j = 0; j < 3; j++) k.stroke([[i * 0.185 * s, (0.5 - j * 0.06) * s, 0.12 * s], [i * 0.2 * s, (0.46 - j * 0.06) * s, -0.24 * s]], { w: 0.012 * s }); }
}

const drawn = new Map();
function template(name, draw, line = W) {
  if (!drawn.has(name)) { const k = createKit(GFX, { seed: [...name].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) % 9973, line }); draw(k); drawn.set(name, k.build(name)); }
  return drawn.get(name);
}
/** A copy of something by the road. */
export const prop = (name) => { if (!SCENERY[name]) throw new Error(`no ${name} by any road; choose ${Object.keys(SCENERY).join(', ')}`); return copy(GFX, template(name, SCENERY[name], 0.04)); };
/** A copy of something that goes: { group, ahead, back, wide }. */
export const vehicle = (name) => { const v = VEHICLES[name]; if (!v) throw new Error(`no ${name}; choose ${Object.keys(VEHICLES).join(', ')}`); return { name, group: copy(GFX, template(`going ${name}`, v.draw)), ahead: v.ahead, back: v.back, wide: v.wide }; };
export const PROPS = Object.freeze(Object.keys(SCENERY)), TRAFFIC = Object.freeze(Object.keys(VEHICLES));

/** A road sign on its posts: white letters on black, or the other way about for a warning. */
export function roadSign(words, { dark = true, height = 2.2, up = 2.4 } = {}) {
  const k = createKit(GFX, { seed: 3, line: 0.04 }), board = sign(GFX, words, { height, paper: dark ? '#000' : '#fff', ink: dark ? '#fff' : '#000', border: true });
  const wide = board.userData.wide;
  for (const s of [-1, 1]) k.box([s * wide * 0.32, 0, 0.1], [0.16, up + height * 0.9, 0.1], { fill: 'ink' });
  board.position.set(0, up + height / 2, 0);
  board.rotation.y = PI;
  k.add(board);
  return k.build('road sign');
}
/** A billboard, for reading at 55. */
export function billboard(words) {
  const k = createKit(GFX, { seed: 4, line: 0.05 }), board = sign(GFX, words, { height: 5, paper: '#fff', border: true });
  let wide = board.userData.wide;
  if (wide > 14) { board.scale.setScalar(14 / wide); wide = 14; }
  const high = 5 * board.scale.y;
  for (const s of [-1, 0, 1]) k.box([s * wide * 0.36, 0, 0.35], [0.28, 5 + high, 0.28], { fill: 'ink' });
  k.box([0, 5, 0.12], [wide + 0.5, high + 0.4, 0.14], { fill: 'ink' });
  board.position.set(0, 5.2 + high / 2, 0.02);
  board.rotation.y = PI;
  k.add(board);
  return k.build('billboard');
}
