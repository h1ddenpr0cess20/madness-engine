import * as GFX from 'madness-engine/gfx';
import { Mesher } from 'madness-engine/mesher';
import { oak, birch, pine } from 'madness-engine/flora';
import { createElectricCar } from 'madness-engine/vehicles';
import { createHuman } from 'madness-engine/people/human';
import { createMaterials, createGround } from '../../human-world/src/world/materials.js';
import { buildGround, noise } from '../../human-world/src/world/ground.js';
import { SCALE, BODY, raise, scatter } from '../../human-world/src/world/buildings.js';
import * as scenery from '../../human-world/src/world/scenery.js';
import { createColliders } from '../../human-world/src/collide.js';

/**
 * A city made up on the spot from a seed: a road grid with jittered spacing, blocks of the engine's own buildings
 * facing the streets, a plaza with a well, parks of oaks and birches, a graveyard, a wood of pines on the outskirts,
 * lamps, parked and driving cars, and people walking the roads. Nothing here is a fixed layout.
 */

export const SIZE = 168;
const ROAD = 7;

const mulberry = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const TYPES = [
  ['house', 5], ['cottage', 5], ['shop', 3], ['townhouse', 3], ['merchant', 2], ['weaver', 1.5], ['healer', 1.2], ['smithy', 1.2],
  ['tavern', 1.2], ['guildhall', 1], ['brewery', 1], ['chapel', 0.8], ['watchtower', 0.7],
];
const NAMES = { healer: 'apothecary', townhouse: 'townhouse', watchtower: 'watchtower', guildhall: 'guildhall' };
const TINTS = [[0.92, 0.9, 0.86], [0.85, 0.9, 0.95], [0.95, 0.86, 0.8], [0.8, 0.88, 0.82], [0.9, 0.82, 0.9], [0.78, 0.78, 0.82]];

const make = (draw) => { const m = new Mesher(); draw(m); return m.finish(); };

export function buildCity(seed) {
  const rnd = mulberry(seed || 1);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const range = (a, b) => a + rnd() * (b - a);
  const pickW = (list) => { let t = rnd() * list.reduce((s, [, w]) => s + w, 0); for (const [k, w] of list) if ((t -= w) <= 0) return k; return list[0][0]; };

  const mats = createMaterials(GFX);
  const groundMats = createGround(GFX);
  const leaf = (c) => new GFX.MeshStandardMaterial({ vertexColors: true, color: c, roughness: 0.9, side: GFX.DoubleSide });
  Object.assign(mats, { leafA: leaf('#5f9a42'), leafB: leaf('#7fb04a'), leafC: leaf('#9a9a3a'), needle: leaf('#3f6e4a') });
  const group = new GFX.Group();
  const colliders = createColliders();
  const placements = [];
  const lamps = [];
  const buildings = [];
  const people = [];
  const cars = [];

  // ---- the road grid ----
  const lines = (n0) => { const out = []; let p = n0; while (p < SIZE - 18) { out.push(p); p += range(30, 44); } return out; };
  const xs = lines(range(14, 26)), zs = lines(range(14, 26));
  const roads = [];   // { axis: 'x'|'z', at, major }
  xs.forEach((x, i) => roads.push({ axis: 'x', at: x, major: i === Math.floor(xs.length / 2) }));
  zs.forEach((z, i) => roads.push({ axis: 'z', at: z, major: i === Math.floor(zs.length / 2) }));
  const center = [(xs[Math.floor(xs.length / 2)] + xs[Math.floor((xs.length - 1) / 2)]) / 2, (zs[Math.floor(zs.length / 2)] + zs[Math.floor((zs.length - 1) / 2)]) / 2];
  const inBounds = (v) => v > 3 && v < SIZE - 3;
  const roadAt = (x, z) => roads.find((r) => (r.axis === 'x' ? Math.abs(x - r.at) : Math.abs(z - r.at)) < ROAD / 2 + (r.major ? 1 : 0));
  const plazaAt = (x, z) => Math.hypot(x - center[0], z - center[1]) < 11;

  // ---- the blocks between roads ----
  const bx = [4, ...xs, SIZE - 4], bz = [4, ...zs, SIZE - 4];
  const blocks = [];
  for (let i = 0; i < bx.length - 1; i++) for (let j = 0; j < bz.length - 1; j++) {
    const x0 = bx[i] + (i === 0 ? 0 : ROAD / 2 + 0.6), x1 = bx[i + 1] - (i === bx.length - 2 ? 0 : ROAD / 2 + 0.6);
    const z0 = bz[j] + (j === 0 ? 0 : ROAD / 2 + 0.6), z1 = bz[j + 1] - (j === bz.length - 2 ? 0 : ROAD / 2 + 0.6);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, d = Math.hypot(cx - center[0], cz - center[1]);
    const edge = i === 0 || j === 0 || i === bx.length - 2 || j === bz.length - 2;
    blocks.push({ x0, x1, z0, z1, cx, cz, d, edge, kind: 'dense' });
  }
  blocks.sort((a, b) => a.d - b.d);
  const inner = blocks.filter((b) => !b.edge);
  for (const b of blocks) if (b.edge || b.d > 70) b.kind = rnd() < 0.7 ? 'forest' : 'park';
  const specials = inner.slice(2);   // the two nearest the middle stay town
  if (specials.length) specials[specials.length - 1].kind = 'graveyard';
  for (const b of specials.slice(0, -1)) { const r = rnd(); if (r < 0.22) b.kind = 'park'; else if (r < 0.3) b.kind = 'keep'; }

  // ---- what is where, for the ground ----
  const boxes = [];
  const apron = new Set();
  const key = (x, z) => `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
  const blockAt = (x, z) => blocks.find((b) => x >= b.x0 - 1 && x <= b.x1 + 1 && z >= b.z0 - 1 && z <= b.z1 + 1);
  const surfaceAt = (x, z) => {
    if (plazaAt(x, z)) return 'flags';
    const r = roadAt(x, z);
    if (r) return r.major ? 'cobble' : (noise(x * 0.4, z * 0.4, 1) > 0.5 ? 'cobble' : 'dirt');
    if (apron.has(key(x, z))) return 'flags';
    const b = blockAt(x, z);
    if (b?.kind === 'graveyard') return noise(x * 0.5, z * 0.5, 5) > 0.8 ? 'dirt' : 'mud';
    if (b?.kind === 'park' || b?.kind === 'forest') return 'grass';
    const n = noise(x * 0.18, z * 0.18, 2);
    return n > 0.75 ? 'mud' : n < 0.25 ? 'dirt' : 'grass';
  };

  const free = (x0, z0, x1, z1, pad = 0.8) => !boxes.some((b) => x1 + pad > b.x0 && x0 - pad < b.x1 && z1 + pad > b.z0 && z0 - pad < b.z1)
    && ![x0, x1].some((v) => !inBounds(v)) && ![z0, z1].some((v) => !inBounds(v));
  const addBuilding = (type, variant, door, yaw, tint, lit) => {
    const b = raise(mats, { type, variant, door, yaw, tint, lit });
    const pad = 0.4;
    const box = { x0: b.box.x0 - pad, x1: b.box.x1 + pad, z0: b.box.z0 - pad, z1: b.box.z1 + pad };
    if (!free(box.x0, box.z0, box.x1, box.z1, 0.9)) return null;
    boxes.push(box);
    colliders.addBox({ ...box, id: type });
    group.add(b.group);
    buildings.push({ type, name: NAMES[type] ?? type, door: b.door, out: b.out, box, height: b.height });
    for (let s = 0; s <= 1.5; s += 1.4) apron.add(key(b.door.x + b.out[0] * (0.8 + s), b.door.z + b.out[1] * (0.8 + s)));
    if (lit && b.light) lamps.push({ x: b.light[0], y: b.light[1], z: b.light[2], color: '#ffb45a', reach: 7 });
    return b;
  };

  // Frontage: buildings along each edge of a dense block, doors toward the road.
  const frontage = (b) => {
    const sides = [
      { a: 'x', from: b.x0, to: b.x1, line: b.z0 + 2.2, yaw: Math.PI, nx: 0, nz: -1 },   // north edge, facing -z
      { a: 'x', from: b.x0, to: b.x1, line: b.z1 - 2.2, yaw: 0, nx: 0, nz: 1 },         // south edge, facing +z
      { a: 'z', from: b.z0, to: b.z1, line: b.x0 + 2.2, yaw: -Math.PI / 2, nx: -1, nz: 0 },
      { a: 'z', from: b.z0, to: b.z1, line: b.x1 - 2.2, yaw: Math.PI / 2, nx: 1, nz: 0 },
    ];
    for (const s of sides) {
      for (let t = s.from + 4.5; t < s.to - 4; t += range(5.5, 9)) {
        const type = pickW(TYPES), variant = Math.floor(rnd() * 8);
        const door = s.a === 'x' ? [t, s.line] : [s.line, t];
        const made = addBuilding(type, variant, door, s.yaw, pick(TINTS), rnd() < 0.35);
        if (made) t += (BODY[type]?.x1 - BODY[type]?.x0) * SCALE * 0.5;
      }
    }
  };

  const trees = { oak: [0, 1, 2, 3, 4, 5].map((v) => make((m) => oak(m, { seed: v }))), birch: [0, 1, 2].map((v) => make((m) => birch(m, { seed: v }))), pine: [0, 1, 2, 3].map((v) => make((m) => pine(m, { seed: v }))), dead: [0, 1, 2].map((v) => scenery.deadTree(v)) };
  const weeds = [0, 1, 2].map((v) => scenery.weeds(v));
  const rocks = [0, 1, 2].map((v) => scenery.boulder(v));
  const stones = [0, 1, 2, 3, 4, 5, 6, 7].map((v) => scenery.headstone(v));
  const lampT = scenery.lamppost();
  const tree = (kind, x, z, scale, r = 0.5) => {
    placements.push([pick(trees[kind]), x, z, rnd() * 6.28, scale]);
    colliders.addCircle({ x, z, r });
  };
  const scatterIn = (b, n, fn) => { for (let i = 0; i < n; i++) { const x = range(b.x0 + 1, b.x1 - 1), z = range(b.z0 + 1, b.z1 - 1); if (!boxes.some((q) => x > q.x0 - 1.4 && x < q.x1 + 1.4 && z > q.z0 - 1.4 && z < q.z1 + 1.4)) fn(x, z); } };

  for (const b of blocks) {
    if (b.kind === 'dense') {
      frontage(b);
      scatterIn(b, 6, (x, z) => tree(pick(['oak', 'birch']), x, z, range(4.5, 7), 0.5));
    } else if (b.kind === 'keep') {
      const door = [b.cx, b.cz + 8];
      addBuilding('castle', 2, door, 0, [0.82, 0.82, 0.86], true);
      scatterIn(b, 10, (x, z) => tree('pine', x, z, range(5, 8), 0.5));
    } else if (b.kind === 'park') {
      scatterIn(b, 34, (x, z) => tree(pick(['oak', 'birch', 'oak']), x, z, range(4.5, 8), 0.5));
      scatterIn(b, 10, (x, z) => { placements.push([pick(rocks), x, z, rnd() * 6.28, SCALE * range(0.5, 1.1), [0.55, 0.57, 0.57]]); colliders.addCircle({ x, z, r: 0.5 }); });
    } else if (b.kind === 'forest') {
      scatterIn(b, 110, (x, z) => tree(pick(['pine', 'pine', 'oak', 'dead']), x, z, range(5, 9.5), 0.5));
    } else if (b.kind === 'graveyard') {
      for (let z = b.z0 + 3; z < b.z1 - 2; z += 3.6) for (let x = b.x0 + 3; x < b.x1 - 2; x += 3.4) {
        if (rnd() < 0.2) continue;
        const px = x + range(-0.5, 0.5), pz = z + range(-0.5, 0.5);
        placements.push([pick(stones), px, pz, range(-0.15, 0.15), SCALE * range(0.9, 1.2)]);
        colliders.addCircle({ x: px, z: pz - 0.1, r: 0.34 });
      }
      placements.push([scenery.bigCross(), b.cx, b.cz, 0, SCALE * 1.3], [scenery.angel(), b.x0 + 6, b.z0 + 6, 0.3, SCALE * 1.2]);
      colliders.addCircle({ x: b.cx, z: b.cz, r: 0.9 }); colliders.addCircle({ x: b.x0 + 6, z: b.z0 + 6, r: 0.7 });
      scatterIn(b, 8, (x, z) => tree('dead', x, z, range(5, 7), 0.5));
    }
    // Weeds everywhere that is not paved.
    scatterIn(b, Math.floor((b.x1 - b.x0) * (b.z1 - b.z0) / 25), (x, z) => placements.push([pick(weeds), x, z, rnd() * 6.28, SCALE * range(0.7, 1.4)]));
  }

  // The plaza: a well and a ring of lamps, benches of barrels and crates.
  {
    const well = raise(mats, { type: 'well', variant: 0, door: [center[0], center[1] + 1.2], yaw: 0, tint: [0.9, 0.9, 0.92], lit: false });
    group.add(well.group);
    colliders.addCircle({ x: center[0], z: center[1], r: 1.2 });
    boxes.push({ x0: center[0] - 1.4, x1: center[0] + 1.4, z0: center[1] - 1.4, z1: center[1] + 1.4 });
    const clutter = [0, 1, 2].map((v) => scenery.clutter(v));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      placements.push([lampT, center[0] + Math.cos(a) * 8, center[1] + Math.sin(a) * 8, 0, SCALE]);
      colliders.addCircle({ x: center[0] + Math.cos(a) * 8, z: center[1] + Math.sin(a) * 8, r: 0.25 });
      lamps.push({ x: center[0] + Math.cos(a) * 8, y: scenery.LAMP_HEIGHT * SCALE, z: center[1] + Math.sin(a) * 8, color: '#ffb35a', reach: 10 });
      const c = (i / 6) * Math.PI * 2 + 0.9;
      placements.push([pick(clutter), center[0] + Math.cos(c) * 6, center[1] + Math.sin(c) * 6, rnd() * 6.28, SCALE]);
      colliders.addCircle({ x: center[0] + Math.cos(c) * 6, z: center[1] + Math.sin(c) * 6, r: 0.5 });
    }
  }

  // Lamps along every road, alternating sides.
  for (const r of roads) {
    for (let t = 6, k = 0; t < SIZE - 6; t += 15, k++) {
      const off = (k % 2 ? 1 : -1) * (ROAD / 2 + 0.2);
      const [x, z] = r.axis === 'x' ? [r.at + off, t] : [t, r.at + off];
      if (plazaAt(x, z) || boxes.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) continue;
      placements.push([lampT, x, z, 0, SCALE]);
      colliders.addCircle({ x, z, r: 0.22 });
      lamps.push({ x, y: scenery.LAMP_HEIGHT * SCALE, z, color: '#ffb35a', reach: 9 });
    }
  }

  // ---- ground, and everything stamped ----
  group.add(buildGround(groundMats, surfaceAt, { x0: -16, z0: -16, x1: SIZE + 16, z1: SIZE + 16 }, center, 130));
  group.add(scatter(mats, placements));

  // ---- cars on the roads ----
  const CAR_PAINT = ['#2c5fc8', '#c0392b', '#e0b020', '#1f8a5a', '#f4f5f6', '#222831', '#8e44ad'];
  const lanes = roads.filter((r) => r.major || rnd() < 0.7);
  for (let i = 0; i < 14; i++) {
    const r = pick(lanes), dir = rnd() < 0.5 ? 1 : -1, side = dir * 1.5;
    const car = createElectricCar(GFX, { paint: pick(CAR_PAINT), scale: 1 });
    car.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    group.add(car.group);
    const state = { car, r, dir, side, t: range(8, SIZE - 8), speed: i % 3 === 0 ? 0 : range(3, 6.5) };
    cars.push(state);
    state.hit = { x: 0, z: 0, r: 1.5 };
  }
  const placeCar = (c) => {
    const [x, z] = c.r.axis === 'x' ? [c.r.at + c.side, c.t] : [c.t, c.r.at - c.side];
    c.car.group.position.set(x, 0, z);
    const hx = c.r.axis === 'x' ? 0 : c.dir, hz = c.r.axis === 'x' ? c.dir : 0;
    c.car.group.rotation.y = Math.atan2(hx, hz);
    c.hit.x = x; c.hit.z = z;
  };
  cars.forEach(placeCar);

  // ---- citizens ----
  const SKINS = ['#f0c8a0', '#d9a27c', '#b98a70', '#8d5a3c', '#5e3a26'];
  const SHIRTS = ['#c0392b', '#2c5fc8', '#e0b020', '#1f8a5a', '#8e44ad', '#e67e22', '#ecf0f1', '#34495e'];
  const DENIMS = ['#2a3f66', '#3a3a40', '#56463a', '#1f2f4a'];
  for (let i = 0; i < 22; i++) {
    const man = createHuman(GFX, { detail: 0.5, look: { skin: pick(SKINS), shirt: pick(SHIRTS), denim: pick(DENIMS), iris: '#4a3a2a', hair: pick(['#2b2118', '#6a4a2c', '#b9b0a0', '#c88a3a']) } });
    const r = pick(roads);
    const along = range(10, SIZE - 10);
    const [x, z] = r.axis === 'x' ? [r.at + range(-2, 2), along] : [along, r.at + range(-2, 2)];
    man.group.position.set(x, 0, z);
    group.add(man.group);
    people.push({ man, x, z, heading: rnd() * 6.28, goal: null, speed: range(0.9, 1.5), t: rnd() * 10, road: r, hit: { x, z, r: 0.35 } });
  }

  const bounds = { x0: 1, z0: 1, x1: SIZE - 1, z1: SIZE - 1 };
  return { group, colliders, bounds, buildings, lamps, people, cars, roads, placeCar, ROAD, size: SIZE, center, blocks: blocks.map((b) => b.kind) };
}
