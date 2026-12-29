/**
 * Ordinary cars of today, a sedan, an SUV and a pickup, and a city bus, modeled in Blender's Python (scripts/cars): panels with their gaps and turned
 * edges, lamps with what is in them, a cabin behind the glass, and wheels with their brakes. They face +z and stand on y = 0, in meters.
 */
import { material as semiMaterial, unpack, oneOf, hexOf, SEMI_SURFACES, SEMI_FINISHES } from './semi/finish.js';

export const CAR_KINDS = Object.freeze(['sedan', 'suv', 'pickup', 'bus']);
/** Paints by name, for `paint`; any six-digit hex color does as well. */
export const CAR_PAINTS = Object.freeze({ white: '#e9ebec', silver: '#a9afb4', graphite: '#4a4e53', black: '#121316', navy: '#1b2c4a', blue: '#2a5f9e', red: '#8e1b1f', green: '#24493a', sand: '#b7a888', copper: '#8d4a2b' });
export const CAR_FINISHES = SEMI_FINISHES;
const LOAD = { sedan: () => import('./cars/sedan.js'), suv: () => import('./cars/suv.js'), pickup: () => import('./cars/pickup.js'), bus: () => import('./cars/bus.js') };
const OWN = { 'lining dark': ['#26272b', 0.82, 0], alloy: ['#b9bec3', 0.26, 0.95] };
const GLASS = /^(glass|lens)$/;
/** Lamps, and what lights them. */
const LIT = { 'low beam': 'head', daylight: 'head', 'high beam': 'high', 'fog lamp': 'fog', 'tail lamp': 'tail', 'turn lamp left': 'left', 'turn lamp right': 'right', 'reverse lamp': 'reverse' };

const chance = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Blows a body has taken: each pushes in what is near it. Returns a function that moves a point, in place, or null for none. */
function blows(info, damage, seed) {
  if (!damage) return null;
  const roll = chance(seed), list = [];
  for (let i = 0, n = (4 + Math.round(damage * 9)) * Math.round(info.length / 5); i < n; i++) {
    const way = roll() * Math.PI * 2, y = 0.35 + roll() * (info.height - 0.5), reach = 0.22 + roll() * 0.42;
    const x = Math.sin(way) * info.width / 2, z = Math.cos(way) * info.length / 2;
    list.push({ at: [x, y, z], in: [-Math.sin(way), -0.15 + (y > info.height * 0.75 ? -1.1 : 0), -Math.cos(way)], reach, deep: (0.03 + roll() * 0.13) * damage, wave: 9 + roll() * 9, turn: roll() * 6 });
  }
  return (p, i) => {
    let x = p[i], y = p[i + 1], z = p[i + 2];
    for (const b of list) {
      const dx = p[i] - b.at[0], dy = p[i + 1] - b.at[1], dz = p[i + 2] - b.at[2], q = (dx * dx + dy * dy + dz * dz) / (b.reach * b.reach);
      if (q > 6) continue;
      // The metal gives, and buckles round where it gave.
      const k = b.deep * (Math.exp(-q) + 0.22 * Math.exp(-q * 0.6) * Math.sin(b.turn + b.wave * (dx + dy * 1.3 - dz)));
      x += b.in[0] * k; y += b.in[1] * k; z += b.in[2] * k;
    }
    p[i] = x; p[i + 1] = y; p[i + 2] = z;
  };
}

/** Normals of a geometry whose points have moved, as it was shaded before: points that were one still are. */
function reshade(g, before) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, was = new Float32Array(N.length), now = new Float32Array(N.length);
  const add = (from, to) => { for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = from[b] - from[a], uy = from[b + 1] - from[a + 1], uz = from[b + 2] - from[a + 2], vx = from[c] - from[a], vy = from[c + 1] - from[a + 1], vz = from[c + 2] - from[a + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) to[q + k] += n[k]; } };
  add(before, was); add(P, now);
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.hypot(was[i], was[i + 1], was[i + 2]) || 1, m = Math.hypot(now[i], now[i + 1], now[i + 2]) || 1;
    // (What the faces turned by, the smooth normal turns by.)
    const x = N[i] + now[i] / m - was[i] / l, y = N[i + 1] + now[i + 1] / m - was[i + 1] / l, z = N[i + 2] + now[i + 2] / m - was[i + 2] / l, k = Math.hypot(x, y, z) || 1;
    N[i] = x / k; N[i + 1] = y / k; N[i + 2] = z / k;
  }
}

/**
 * @param {object} GFX the engine
 * @param {object} [options]
 * @param {'sedan'|'suv'|'pickup'|'bus'} [options.kind]
 * @param {string} [options.paint] a name of CAR_PAINTS or a hex color
 * @param {string} [options.finish] a name of CAR_FINISHES
 * @param {number} [options.damage] 0 (as new) to 1 (wrecked): dents, glass and lamps gone, tires down
 * @param {number} [options.seed] which damage
 * @returns {Promise<{ group, info, materials, wheels, setPaint, setLamps, roll, steer, dispose }>}
 */
export async function createCar(GFX, { kind = 'sedan', paint = 'silver', finish = 'metallic', damage = 0, seed = 1 } = {}) {
  oneOf(kind, CAR_KINDS, 'car'); oneOf(finish, CAR_FINISHES, 'finish');
  if (!(damage >= 0 && damage <= 1)) throw new RangeError('car: damage is from 0 to 1');
  const { PARTS, WHEEL, INFO } = await LOAD[kind](), group = new GFX.Group(), body = new GFX.Group(), materials = {}, geometries = [];
  group.name = kind; body.name = 'body'; group.add(body);
  const roll01 = chance(seed + 77), move = blows(INFO, damage, seed);
  const materialOf = (key) => (materials[key] ??= (() => {
    const surface = key.replace(/ (left|right)$/, ''), m = semiMaterial(GFX, SEMI_SURFACES[surface] ? key : 'black');
    if (OWN[surface]) { const [c, r, k] = OWN[surface]; m.color.set(c); m.roughness = r; m.metalness = k; }
    m.name = `car ${key}`;
    if (surface === 'glass') m.opacity = 0.42;
    return m;
  })());
  // Glass goes first: with damage, a pane or a lens may not be there.
  const gone = new Set();
  if (damage > 0.25) for (const p of PARTS) if (GLASS.test(p.material) || p.name === 'grille bars') if (roll01() < damage) gone.add(p.name);
  const mesh = (parts, key, side, into) => {
    const g = unpack(GFX, parts, { side });
    if (move && into === body) { const P = g.attributes.position.array, before = P.slice(); for (let i = 0; i < P.length; i += 3) move(P, i); reshade(g, before); g.computeBoundingSphere(); }
    geometries.push(g);
    const o = new GFX.Mesh(g, materialOf(key));
    o.name = key; o.castShadow = !GLASS.test(key); o.receiveShadow = true;
    into.add(o);
    return o;
  };
  const lots = new Map();
  for (const p of PARTS) if (!gone.has(p.name)) for (const side of p.material === 'turn lamp' ? [1, -1] : [0]) { const key = p.material + (side ? (side > 0 ? ' left' : ' right') : ''); if (!lots.has(key)) lots.set(key, { side, parts: [] }); lots.get(key).parts.push(p); }
  for (const [key, { side, parts }] of lots) mesh(parts, key, side, body);

  const wheelLots = new Map();
  for (const p of WHEEL) { const key = p.name === 'brakes' ? `still ${p.material}` : p.material; if (!wheelLots.has(key)) wheelLots.set(key, []); wheelLots.get(key).push(p); }
  const shapes = [...wheelLots].map(([key, parts]) => { const g = unpack(GFX, parts); geometries.push(g); return { g, key: key.replace(/^still /, ''), still: key.startsWith('still ') }; });
  const wheels = {};
  for (const [end, [x, y, z]] of [['front', INFO.front], ['rear', INFO.rear]]) for (const [side, s] of [['left', 1], ['right', -1]]) {
    const hub = new GFX.Group(), spin = new GFX.Group(), flat = damage > 0.4 && roll01() < damage ? 0.045 + roll01() * 0.03 : 0;
    hub.name = `${end} ${side} wheel`; hub.position.set(s * x, y - flat, z); if (s < 0) hub.rotation.y = Math.PI;
    hub.add(spin); group.add(hub);
    for (const { g, key, still } of shapes) {
      let shape = g;
      if (flat && key === 'tire') {
        // A flat: the tire squashed under the rim, and out to both sides.
        shape = unpack(GFX, wheelLots.get(key)); geometries.push(shape); const P = shape.attributes.position.array, low = -(y - flat);
        for (let i = 0; i < P.length; i += 3) if (P[i + 1] < low + 0.10) { const k = Math.min(1, (low + 0.10 - P[i + 1]) / 0.10); P[i] *= 1 + 0.32 * k; P[i + 1] = Math.max(low, P[i + 1]); }
      }
      const o = new GFX.Mesh(shape, materialOf(key)); o.name = key; o.castShadow = o.receiveShadow = true; (still ? hub : spin).add(o);
    }
    wheels[`${end} ${side}`] = { hub, spin, side: s };
  }
  if (damage > 0.4) { body.rotation.z = (roll01() - 0.5) * 0.03 * damage; body.rotation.x = (roll01() - 0.5) * 0.02 * damage; body.position.y = -0.045 * damage; }

  const setPaint = (color, how = finish) => {
    const [r, m, coat] = CAR_FINISHES[oneOf(how, CAR_FINISHES, 'finish')], b = materialOf('body');
    b.color.set(CAR_PAINTS[color] ?? hexOf(color, 'paint')); b.roughness = r; b.metalness = m; b.clearcoat = coat;
  };
  setPaint(paint);
  /** Lamps on (true, or how brightly) or off: { head, high, fog, tail, left, right, reverse }. */
  const setLamps = (on = {}) => { for (const [key, by] of Object.entries(LIT)) if (materials[key] && by in on) materials[key].emissiveIntensity = Number(on[by]) * (by === 'tail' ? 1.6 : 3); };
  return {
    group, body, info: INFO, materials, wheels, setPaint, setLamps,
    /** Turns the wheels for `distance` meters gone ahead. */
    roll(distance) { for (const { spin, side } of Object.values(wheels)) spin.rotation.x += side * distance / INFO.radius; },
    /** Turns the front wheels, in radians, to the left. */
    steer(angle) { for (const side of ['left', 'right']) { const w = wheels[`front ${side}`]; w.hub.rotation.y = angle + (w.side < 0 ? Math.PI : 0); } },
    dispose() { for (const g of geometries) g.dispose(); for (const m of Object.values(materials)) m.dispose(); },
  };
}
