import * as GFX from 'madness-engine/gfx';
import { createKit, sign } from './ink.js';
import { PROPS, prop, vehicle } from './props.js';

/**
 * Where the truck stands when it is not going anywhere. Each is a lot with the truck across it (nose to the right, its driver's side
 * away from us), room in front of it to talk in, and behind it whatever the place is known for. `spots` are where people stand.
 */
export const TRUCK = Object.freeze({ x: 3.4, z: -7, heading: Math.PI / 2 });
const SPOTS = { nicky: [-0.55, 1.1, 0.7], one: [0.62, 1.05, -0.7], two: [1.75, 0.65, -0.9], three: [-1.8, 0.7, 0.9], extra: [0.62, 1.05, -0.7] };

/** What stands behind: [what, x, z, turned]. */
const BEHIND = {
  port: [['crane', -16, -42, 0], ['crane', 22, -46, 0], ['stack2', -26, -24, 1.57], ['stack', -9, -22, 1.57], ['stack2', 6, -25, 1.57], ['stack', 21, -22, 1.57], ['stack2', 36, -26, 1.57], ['stack', 14, -38, 1.57]],
  sheds: [['shed', -12, -32, 1.57], ['shed2', 34, -34, 1.57], ['palm', -14, -13, 0], ['palm2', 14, -14, 0], ['lamp', 2, -11, 0], ['palm', 24, -13, 0]],
  farm: [...Array.from({ length: 22 }, (_, i) => ['almond', -30 + (i % 11) * 6, -14 - Math.floor(i / 11) * 7, i]), ['house', 20, -36, 0.4], ['tank', -12, -40, 0], ['pole', -8, -11, 1.57], ['pole', 22, -11, 1.57]],
  desert: [['joshua', -9, -12, 1], ['joshua', 13, -15, 3], ['joshua', -20, -24, 5], ['joshua', 27, -22, 2], ['rock', -14, -14, 0], ['rock', 19, -13, 1], ['shrub', 1, -11, 0], ['shrub', 8, -13, 0], ['shrub', -5, -16, 0], ['pole', 4, -20, 1.57], ['pole', -28, -20, 1.57], ['pole', 34, -20, 1.57]],
  oil: [['pump', -8, -14, 0.5], ['pump', 12, -17, 0.5], ['pump', -20, -24, 0.5], ['pump', 26, -26, 0.5], ['pump', 2, -28, 0.5], ['tank', 34, -30, 0], ['pole', -14, -12, 1.57], ['shrub', 5, -12, 0], ['shrub', 19, -11, 0]],
  forest: [...Array.from({ length: 26 }, (_, i) => ['pine', -34 + (i % 13) * 5.6 + (i % 3), -14 - Math.floor(i / 13) * 8 - (i % 4), i]), ['rock', -9, -11, 0]],
  snow: [...Array.from({ length: 26 }, (_, i) => ['pine', -34 + (i % 13) * 5.6 + (i % 3), -14 - Math.floor(i / 13) * 8 - (i % 4), i]), ['drift', -8, -8, 1.57], ['drift', 1, -9, 1.4], ['drift', 10, -8, 1.7], ['house', 22, -26, 1.2]],
  city: [['tower', -24, -44, 0], ['tower2', -9, -38, 0], ['tower3', 9, -58, 0], ['tower', 26, -46, 0], ['tower2', 40, -40, 0], ['flats', -16, -24, 1.57], ['flats', 6, -24, 1.57], ['flats', 28, -24, 1.57], ['lamp', -6, -9, 0], ['lamp', 16, -9, 0]],
  stop: [['shed2', -26, -40, 1.57], ['lamp', -8, -11, 0], ['lamp', 16, -11, 0], ['pole', 26, -18, 1.57], ['mill', 24, -70, 0], ['shrub', -14, -12, 0]],
  scale: [['pole', -20, -16, 1.57], ['oak', 17, -20, 1], ['oak', -26, -26, 2], ['oak', 30, -30, 3], ['shrub', 10, -12, 0], ['shrub', -12, -11, 0]],
  shoulder: [['shrub', -9, -9, 0], ['shrub', 11, -10, 0], ['oak', -20, -26, 0], ['pole', 6, -15, 1.57], ['pole', 34, -15, 1.57], ['pole', -24, -15, 1.57], ['cow', 14, -18, 1], ['cow', 17, -20, 3], ['cow', -8, -20, 5]],
  curb: [['tower', -20, -36, 0], ['tower2', 18, -34, 0], ['tower3', 34, -60, 0], ['lamp', 7.5, 1, 0]],
};

/** What stands in front of the truck, on the right, so that no two towns are the same white lot: [drawing by hand, then props: what, x, z, turned, size]. */
const FRONT = {
  port: { draw(k) { for (const [x, z] of [[4.3, -1.9], [5.2, -1.5], [6.1, -2]]) { k.can([x, 0, z], 0.36, 1.05); k.stroke([[x - 0.36, 0.55, z + 0.37], [x + 0.36, 0.55, z + 0.37]], { w: 0.02 }); } k.text('NOT TOYS', [5.2, 1.3, -1.4], { height: 0.32, paper: '#fff', border: true }); } },
  sheds: { draw(k) { for (let i = 0; i < 6; i++) k.box([4.3 + (i % 3) * 0.85, Math.floor(i / 3) * 0.62 + 0.14, -1.8], [0.78, 0.6, 0.7]); k.box([5.15, 0, -1.8], [2.8, 0.12, 0.9], { fill: 'ink' }); k.text('ONE (1) PEN', [5.15, 0.75, -1.42], { height: 0.3, paper: '#fff', border: true }); } },
  farm: { draw(k) { for (let i = 0; i < 5; i++) k.box([4.6 + (i % 3) * 0.95 - (i > 2 ? 0 : 0.4), i > 2 ? 0.62 : 0, -1.6], [0.85, 0.6, 0.6], { hatch: i % 2 ? 'z' : '', gap: 0.12 }); } },
  desert: { props: [['joshua', 5.6, -2.6, 1, 0.62], ['rock', 4.1, -1.9, 0.4, 0.42], ['shrub', 6.9, -1.6, 0, 0.6]] },
  oil: { draw(k) { for (const [x, z] of [[4.1, -1.5], [4.95, -1.3]]) { k.can([x, 0, z], 0.36, 1.05, { fill: 'ink' }); k.text('OIL', [x, 0.6, z + 0.39], { height: 0.24, paper: '#fff', border: true }); } }, props: [['pump', 6.9, -2.4, 1.2, 0.36]] },
  forest: { draw(k) { for (let i = 0; i < 9; i++) k.box([5.3, 0.1 + Math.floor(i / 3) * 0.24, -2.1 + (i % 3) * 0.42], [3.4, 0.2, 0.38], { w: 0.02 }); k.can([3.1, 0, -1.3], 0.5, 0.55); for (const r of [0.34, 0.18]) k.stroke(Array.from({ length: 17 }, (_, i) => [3.1 + Math.cos(i * 0.393) * r, 0.57, -1.3 + Math.sin(i * 0.393) * r]), { w: 0.016 }); k.text('WAS A TREE', [5.3, 1.05, -1.2], { height: 0.32, paper: '#fff', border: true }); } },
  snow: { draw(k) { for (const [y, r] of [[0.5, 0.58], [1.3, 0.42], [1.92, 0.29]]) k.ball([5, y, -1.6], r); k.can([5, 2.12, -1.6], 0.36, 0.05, { fill: 'ink' }); k.can([5, 2.15, -1.6], 0.23, 0.4, { fill: 'ink' }); for (const s of [-1, 1]) { k.ball([5 + s * 0.1, 1.98, -1.33], 0.035, { fill: 'ink' }); k.stroke([[5 + s * 0.4, 1.4, -1.6], [5 + s * 1.05, 1.85, -1.6]], { w: 0.03 }); } }, props: [['drift', 6.6, -2.2, 1.3, 0.4]] },
  city: { draw(k) { k.box([5.2, 0.15, -1.9], [2.6, 0.4, 0.95]); k.box([5.2, 0.5, -2.3], [2.6, 0.75, 0.25]); for (const s of [-1, 1]) k.box([5.2 + s * 1.38, 0.15, -1.9], [0.28, 0.75, 1], { hatch: 'z', gap: 0.12 }); k.text('FREE\n(was $4,000/mo)', [5.2, 0.93, -2.1], { height: 0.6, paper: '#fff', border: true }); } },
  stop: { draw(k) { k.box([4.8, 0, -1.7], [0.75, 1.5, 0.55]); k.text('AIR\n$2.50', [4.8, 1.02, -1.41], { height: 0.5, paper: '#000', ink: '#fff' }); k.stroke([[5.2, 0.8, -1.6], [5.6, 0.2, -1.3], [6.2, 0.02, -1.2], [6.7, 0.02, -1.6]], { w: 0.04 }); } },
  shoulder: { props: [['cone', -1.75, 1.5, 0.3, 0.8]] },
};

/** A canopy, its pumps, and a tall sign with the price, which is the villain. */
function fuel(k, price) {
  k.in([-15, 0, -14], 0, () => {
    k.box([0, 5, 0], [15, 0.8, 9], { w: 0.04 });
    k.text('DIESEL-ISH', [0, 5.4, 4.53], { height: 0.75 });
    for (const x of [-6, 6]) for (const z of [-3.4, 3.4]) k.can([x, 0, z], 0.18, 5);
    for (const x of [-3, 3]) { k.box([x, 0.15, 2], [0.8, 1.7, 0.6], { hatch: 'x' }); k.box([x, 0.95, 2.31], [0.5, 0.4, 0.02], { fill: 'ink' }); }
  });
  k.in([7.6, 0, -13.5], -0.1, () => { k.can([0, 0, 0], 0.16, 9); k.box([0, 7.6, 0], [4.4, 3.4, 0.4], { w: 0.04 }); k.text(`DIESEL\n$${price}\nsorry`, [0, 9.3, 0.23], { height: 2.9 }); });
}
/** The scale house, and the scale. */
function weigh(k) {
  k.box([14.5, 0, -10.5], [6, 3.4, 4], { w: 0.03, hatch: 'x' });
  k.box([14.5, 1.3, -8.48], [4.6, 1.3, 0.04], { fill: 'ink' });
  k.text('WEIGH STATION', [14.5, 4.1, -8.4], { height: 0.8, paper: '#fff', border: true });
  k.in([-7.5, 0, -2.6], 0.25, () => { k.can([0, 0, 0], 0.09, 3.6); k.box([0, 2.6, 0], [3.3, 1.7, 0.12], { fill: 'ink' }); k.text('ALL TRUCKS\nYES, YOU', [0, 3.45, 0.08], { height: 1.25, ink: '#fff' }); });
  for (const x of [-11, -0.5, 7.6]) k.box([x, 0.0, -7], [4.6, 0.05, 3.4], { w: 0.03, hatch: '' });
}
/** Honk's front door, and what he carried out of it. */
function office(k) {
  k.box([0, 0, -8], [16, 9, 4], { w: 0.03 });
  for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) k.shape([[-7 + i * 2.5, 0.8, -5.98], [-5.2 + i * 2.5, 0.8, -5.98], [-5.2 + i * 2.5, 3.4, -5.98], [-7 + i * 2.5, 3.4, -5.98]], { fill: i % 2 ? 'ink' : 'paper', w: 0.02 });
  k.box([-0.6, 0, -5.95], [2.6, 2.9, 0.1]); k.stroke([[-0.6, 0, -5.88], [-0.6, 2.9, -5.88]], { w: 0.02 });
  k.text('HONK', [-0.6, 5.6, -5.9], { height: 2.6 });
  k.text('now with 100% fewer people', [-0.6, 3.75, -5.9], { height: 0.55 });
  k.box([-1.9, 0, 1.25], [0.55, 0.36, 0.42]); k.stroke([[-2.02, 0.36, 1.25], [-2.1, 0.75, 1.22]], { w: 0.012 }); k.ball([-2.12, 0.82, 1.22], 0.1, { fill: 'ink' }); k.text('STUFF', [-1.9, 0.18, 1.465], { height: 0.2 });
}

export function drawStop(kind, { name = null, motto = null, price = '6.29' } = {}) {
  const k = createKit(GFX, { seed: 5 + kind.length * 7, line: 0.02 }), X = 34;
  k.patch('paper', [[-150, -0.02, -150], [150, -0.02, -150], [150, -0.02, 30], [-150, -0.02, 30]]);
  for (let i = 0; i < 80; i++) { const x = (k.rand() - 0.5) * 2 * X, z = 4 - k.rand() * 24; k.stroke([[x, 0.004, z], [x + 0.4 + k.rand() * 1.4, 0.004, z + (k.rand() - 0.5) * 0.12]], { w: 0.007 + Math.abs(z) * 0.0012 }); }
  // The scribble under the truck.
  if (kind !== 'curb') for (let i = 0; i < 70; i++) { const x = -9.6 + i * 0.31; k.stroke([[x - 2, 0.006, -8.2], [x - 1.5, 0.006, -5.7]], { w: 0.014 }); }
  if (kind === 'stop' || kind === 'farm' || kind === 'desert' || kind === 'oil') fuel(k, price);
  if (kind === 'scale') weigh(k);
  if (kind === 'curb') office(k);
  if (kind === 'shoulder') { k.stroke([[-X, 0.01, 2.3], [X, 0.01, 2.3]], { w: 0.07 }); for (let x = -X; x < X; x += 0.7) k.stroke([[x, 0.01, 1.7], [x, 0.01, 2.0]], { w: 0.02 }); }
  FRONT[kind]?.draw?.(k);
  if (kind === 'port') { k.text('SHIP HAPPENS', [1, 6.7, -25.2], { height: 1.7, paper: '#fff', border: true }); }
  if (name) k.in([-5.4, 0, -1.4], 0.3, () => {
    for (const x of [-1, 1]) k.box([x, 0, 0], [0.09, 1.9, 0.09], { fill: 'ink' });
    const board = sign(GFX, `${name.toUpperCase()}`, { height: 0.75, paper: '#000', ink: '#fff', border: true }), under = sign(GFX, motto, { height: 0.34, paper: '#fff', border: true });
    for (const [b, y, most] of [[board, 1.95, 3.4], [under, 1.32, 3.6]]) { const s = Math.min(1, most / b.userData.wide); b.scale.setScalar(s); b.position.set(-5.38, y, -1.32); b.rotation.y = 0.3; k.add(b); }
  });
  const group = k.build(`stop: ${kind}`);
  for (const [what, x, z, yaw] of BEHIND[kind] ?? []) { const p = prop(what); p.position.set(x, 0, z - 5); p.rotation.y = yaw; group.add(p); }
  for (const [what, x, z, yaw, size] of FRONT[kind]?.props ?? []) { const p = prop(what); p.position.set(x, 0, z); p.rotation.y = yaw; p.scale.setScalar(size); group.add(p); }
  // (The one on the shoulder is not his. It is waiting for the cone.)
  if (kind === 'shoulder') { const v = vehicle('nap').group; v.position.set(TRUCK.x + 1.5, 0, TRUCK.z + 1.5); v.rotation.y = -TRUCK.heading; group.add(v); }
  return { name: kind, group, spots: SPOTS, ground: 0 };
}
export const KINDS = Object.freeze(Object.keys(BEHIND));
/** What is drawn there that there is no drawing of: none, one hopes. */
export const undrawn = () => [...Object.values(BEHIND), ...Object.values(FRONT).map((f) => f.props ?? [])].flat().map((b) => b[0]).filter((n) => !PROPS.includes(n));
