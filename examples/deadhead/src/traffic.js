/** What else is on the road, as X Country California draws it: cars, other people's trucks, a cone, geese, and a cow. All face +z, on y = 0. */
import * as GFX from 'madness-engine/gfx';
import { createKit } from './pen.js';

const { PI } = Math, W = 0.03, SIDES = [-1, 1];
function wheels(kit, wide, r, axles) {
  for (const z of axles) for (const s of SIDES) { const at = [s * (wide / 2 - 0.1), r, z], tilt = [0, 0, PI / 2]; kit.round(new GFX.CylinderGeometry(r, r, 0.24, 18), at, { fill: 'ink', tilt }); kit.round(new GFX.CylinderGeometry(r * 0.5, r * 0.5, 0.27, 12), at, { tilt, w: 0.012 }); }
}
/** A car, from its side: `body` and `glass` as [along, up]. */
function car(kit, { wide = 1.8, body, glass, r = 0.33, axles = [1.35, -1.35], fill = 'paper' }) {
  const half = wide / 2, at = (s, [z, y]) => [s * (half - (y > 0.95 ? 0.16 : 0)), y, z], dark = fill === 'ink';
  for (const s of SIDES) { kit.shape(body.map((p) => at(s, p)), { fill, w: W * 0.7, edge: !dark }); for (const g of glass) kit.shape(g.map(([z, y]) => [s * (half - 0.1 - (y > 0.95 ? 0.048 : 0)), y, z]), { fill: dark ? 'paper' : 'ink', edge: false }); }
  body.forEach((p, i) => { const q = body[(i + 1) % body.length]; kit.patch(fill, [at(-1, p), at(1, p), at(1, q), at(-1, q)]); if (!dark) kit.stroke([at(-1, p), at(1, p)], { w: W * 0.6 }); });
  wheels(kit, wide, r, axles);
}
const SEDAN = { body: [[2.2, 0.35], [2.2, 0.72], [1.1, 0.92], [0.35, 1.4], [-0.95, 1.42], [-1.65, 1], [-2.2, 0.95], [-2.25, 0.35]], glass: [[[0.95, 0.96], [0.32, 1.33], [-0.25, 1.35], [-0.25, 0.96]], [[-0.35, 0.96], [-0.35, 1.35], [-0.92, 1.35], [-1.45, 0.98]]] };
const SUV = { wide: 1.95, r: 0.37, body: [[2.3, 0.4], [2.3, 0.95], [1.2, 1.1], [0.6, 1.72], [-2.1, 1.74], [-2.35, 1], [-2.35, 0.4]], glass: [[[1.05, 1.12], [0.55, 1.62], [-0.2, 1.64], [-0.2, 1.12]], [[-0.3, 1.12], [-0.3, 1.64], [-1.95, 1.64], [-2.15, 1.12]]] };
const PICKUP = { wide: 1.98, r: 0.4, axles: [1.75, -1.65], body: [[2.8, 0.45], [2.8, 1.02], [1.5, 1.14], [0.95, 1.78], [-0.55, 1.8], [-0.7, 1.12], [-2.75, 1.1], [-2.8, 0.45]], glass: [[[1.35, 1.17], [0.9, 1.68], [0.2, 1.7], [0.2, 1.17]], [[0.1, 1.17], [0.1, 1.7], [-0.5, 1.7], [-0.6, 1.17]]] };
/** Its tail lamps and its plate; and its headlamps, which the game never gets in front of. */
function ends(kit, back, front, y, wide, plate) {
  for (const s of SIDES) { kit.box([s * (wide / 2 - 0.22), y, back], [0.3, 0.13, 0.04], { fill: 'ink' }); kit.plate([s * (wide / 2 - 0.26), y + 0.02, front + 0.012], 0.12); kit.plate([s * (wide / 2 - 0.26), y + 0.02, front + 0.02], 0.045, { fill: 'ink' }); }
  if (plate) kit.text(plate, [0, y, back - 0.03], { yaw: PI, height: 0.2, paper: '#fff', border: true });
}
/** Somebody else's truck: a box of a trailer, and a box to pull it. */
function hauler(kit, { words, line, cab = true }) {
  kit.box([0, 1.15, -4.2], [2.6, 2.95, 13.6], { w: W }).box([0, 0.9, -4.2], [1.1, 0.25, 13], { fill: 'ink' });
  for (const s of SIDES) {
    kit.text(words, [s * 1.32, 2.85, -4.4], { yaw: (s * PI) / 2, height: 1.25 }).text(line, [s * 1.32, 1.85, -4.4], { yaw: (s * PI) / 2, height: 0.62 }); kit.shape([[s * 1.3, 0.35, -5], [s * 1.3, 1.1, -5], [s * 1.3, 1.1, 0], [s * 1.3, 0.35, 0]], { w: W * 0.6 });
    kit.stroke([[s * 0.4, 1.3, -11.03], [s * 0.4, 3.95, -11.03]], { w: W * 0.5 }).box([s * 1.05, 0.95, -11], [0.35, 0.16, 0.06], { fill: 'ink' });
  }
  kit.stroke([[0, 1.2, -11.02], [0, 4.05, -11.02]], { w: W * 0.7 }).text(words, [0, 2.9, -11.05], { yaw: PI, wide: 1.9 }).box([0, 0.75, 4.1], [2.4, 2.9, 2.3], { w: W });
  if (cab) {
    kit.box([0, 0.75, 6.1], [2.15, 1.35, 2.1], { w: W }).shape([[-1.05, 2.2, 5.28], [1.05, 2.2, 5.28], [1.05, 3.05, 5.27], [-1.05, 3.05, 5.27]], { fill: 'ink' });
    for (const s of SIDES) kit.shape([[s * 1.215, 2.2, 5], [s * 1.215, 3, 5], [s * 1.215, 3, 4.2], [s * 1.215, 2.2, 4.2]], { fill: 'ink' }).can([s * 1.3, 1, 2.8], 0.1, 3.3).plate([s * 0.86, 1.15, 7.17], 0.13);
    for (let i = 0; i < 6; i++) kit.stroke([[-0.62, 0.95 + i * 0.18, 7.17], [0.62, 0.95 + i * 0.18, 7.17]], { w: W * 0.8 });
  } else {
    // (Nobody drives this one. It smiles.)
    kit.box([0, 0.75, 5.7], [2.3, 2.1, 1.4], { w: W }).shape([[-1, 1.9, 6.42], [1, 1.9, 6.42], [1, 2.5, 6.42], [-1, 2.5, 6.42]], { fill: 'ink' });
    for (const s of SIDES) kit.stroke([[s * 0.62, 2.22, 6.45], [s * 0.45, 2.16, 6.45], [s * 0.28, 2.22, 6.45]], { w: 0.05 }).can([s * 1.25, 3.3, 5.3], 0.16, 0.42, { fill: 'ink' });
    kit.can([0, 3.65, 4.4], 0.3, 0.4).can([0, 4.05, 4.4], 0.12, 0.14, { fill: 'ink' });
  }
  wheels(kit, 2.4, 0.5, [6.2, 1.6, 0.5, -8.6, -9.8]);
}
const cone = (kit, z) => kit.can([0, 0.05, z], 0.24, 0.85, { r2: 0.05, w: 0.02 }).box([0, 0, z], [0.6, 0.06, 0.6], { fill: 'ink' }).can([0, 0.38, z], 0.165, 0.18, { r2: 0.12, fill: 'ink' });

const DRAWN = {
  sedan(k) { car(k, SEDAN); ends(k, -2.27, 2.2, 0.55, 1.8, 'LATE'); },
  dark(k) { car(k, { ...SEDAN, fill: 'ink' }); for (const s of SIDES) k.box([s * 0.68, 0.7, -2.27], [0.3, 0.12, 0.04]).box([s * 0.62, 0.52, 2.21], [0.42, 0.09, 0.04]); },
  suv(k) { car(k, SUV); ends(k, -2.38, 2.3, 0.72, 1.95, 'KIDZ'); k.box([0, 1.15, -2.24], [1.4, 0.45, 0.06], { fill: 'ink' }); },
  pickup(k) { car(k, PICKUP); ends(k, -2.82, 2.8, 0.78, 1.98, 'NO TOFU'); },
  cabbot(k) { car(k, SUV); ends(k, -2.38, 2.3, 0.72, 1.95, 'NOBODY'); k.can([0, 1.72, -0.6], 0.34, 0.2).can([0, 1.92, -0.6], 0.2, 0.2, { fill: 'ink' }); for (const s of SIDES) k.can([s * 0.95, 0.95, 1.9], 0.09, 0.16, { fill: 'ink' }).text('CABBOT', [s, 0.86, -0.4], { yaw: (s * PI) / 2, height: 0.42 }); },
  chp(k) {
    car(k, { ...SUV, fill: 'ink' }); for (const s of SIDES) { k.shape([[s * 0.99, 0.45, 0.9], [s * 0.99, 1.08, 0.9], [s * 0.99, 1.08, -1.2], [s * 0.99, 0.45, -1.2]], { w: 0.012 }).text('HIGHWAY\nPATROL', [s * 1.003, 0.78, -0.15], { yaw: (s * PI) / 2, height: 0.5 }); k.plate([s * 0.7, 0.74, 2.312], 0.12); }
    k.box([0, 1.74, -0.4], [1.2, 0.14, 0.24]).text('FOLLOW ME', [0, 1.2, -2.4], { yaw: PI, height: 0.42, paper: '#fff', border: true });
  },
  hauler(k) { hauler(k, { words: 'SAME DAY STUFF', line: 'you wanted it Tuesday' }); },
  produce(k) { hauler(k, { words: 'GILL & SONS', line: 'Fresno, Calif.' }); },
  // It has been waiting for the cone to go for three hours.
  nap(k) { hauler(k, { words: 'NAP FREIGHT', line: 'you can close your eyes', cab: false }); cone(k, 8.3); },
  goose(k) {
    const n = 1.25; k.ball([0, 0.42 * n, -0.05 * n], 0.24 * n, { scale: [0.8, 0.8, 1.35], w: 0.014 }).can([0, 0.5 * n, 0.17 * n], 0.075 * n, 0.42 * n, { r2: 0.05 * n, w: 0.014 }).ball([0, 0.97 * n, 0.2 * n], 0.09 * n, { scale: [0.9, 0.95, 1.15], fill: 'ink' });
    k.shape([[-0.045 * n, 0.97 * n, 0.28 * n], [0, 0.95 * n, 0.44 * n], [0.045 * n, 0.97 * n, 0.28 * n]], { w: 0.01 });
    for (const s of SIDES) { k.stroke([[s * 0.08 * n, 0.24 * n, 0], [s * 0.08 * n, 0.02 * n, 0.02 * n]], { w: 0.016 * n }); for (let i = 0; i < 3; i++) k.stroke([[s * 0.185 * n, (0.5 - i * 0.06) * n, 0.12 * n], [s * 0.2 * n, (0.46 - i * 0.06) * n, -0.24 * n]], { w: 0.012 * n }); }
  },
  cow(k) {
    k.box([0, 0.75, 0], [0.62, 0.72, 1.7], { w: W }).shape([[0.32, 0.95, 0.2], [0.32, 1.4, 0.35], [0.32, 1.42, -0.4], [0.32, 1.05, -0.5]], { fill: 'ink' }).shape([[-0.32, 0.9, 0.6], [-0.32, 1.35, 0.5], [-0.32, 1.2, -0.2]], { fill: 'ink' }).box([0, 1.15, 1.1], [0.36, 0.42, 0.6], { w: W });
    for (const s of SIDES) { for (const z of [-0.65, 0.65]) k.can([s * 0.22, 0, z], 0.06, 0.78); k.plate([s * 0.09, 1.42, 1.41], 0.022, { fill: 'ink' }); k.plate([s * 0.07, 1.23, 1.41], 0.016, { fill: 'ink' }); }
  },
};
export const drawn = (id) => { const kit = createKit({ seed: [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7), line: W }); DRAWN[id](kit); return kit.build(id); };
