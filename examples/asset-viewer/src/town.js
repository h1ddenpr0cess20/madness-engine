/**
 * What a town is made of: the cars and the bus of today, each with its paint, its lamps and what has happened to it; the surfaces of a
 * work site; and the trees of a grove. (Made for games, and shown here as they are in them.)
 */
import * as GFX from '../../../src/gfx/index.js';
import { CAR_FINISHES, CAR_KINDS, CAR_PAINTS, createCar } from '../../../src/vehicles/cars.js';
import { prepareTrees, TREE_KINDS, treeGeometry, treeMaterials } from '../../../src/flora/grove.js';
import { WORKSITE, worksiteTexture } from '../../../src/textures/worksite.js';
import { studioEnvironment } from '../../../src/props/metalglobe.js';
import { fold, heading } from './instruments.js';

const nice = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ABOUT = { sedan: 'Sedan', suv: 'SUV', pickup: 'Pickup', bus: 'City bus' }, FIRST = { sedan: 'graphite', suv: 'navy', pickup: 'red', bus: 'white' };
const LAMPS = { off: {}, low: { head: 1, tail: 0.4 }, high: { head: 1, high: 1, tail: 0.4 }, fog: { head: 1, fog: 1, tail: 0.4 }, brakes: { head: 1, tail: 1 }, reverse: { head: 1, tail: 0.4, reverse: 1 } };
const DARK = { head: 0, high: 0, fog: 0, tail: 0, left: 0, right: 0, reverse: 0 };
/** What a clip of the viewer's does with a car: how fast it goes (m/s), and how far its front wheels are turned. */
const CAR_CLIPS = { parked: [0, 0], drive: [9, 0], reverse: [-2.5, 0], 'left turn': [5, 0.45], 'right turn': [5, -0.45] };

const carItem = (countOf) => (kind) => ({
  id: `vehicles/cars/${kind}`, category: 'Vehicles', group: 'cars', name: ABOUT[kind], source: `vehicles/cars/${kind}`, kind: 'object',
  async build() {
    const is = { paint: FIRST[kind], own: null, finish: 'metallic', damage: 0, seed: 1, lamps: 'off', signal: 'none' }, object = new GFX.Group(), info = {};
    let car = null, asked = 0, clip = 'parked', last = 0;
    const shine = (time = 0) => {
      const on = Math.sin(time * 9) > -0.1;
      car.setLamps({ ...DARK, ...LAMPS[is.lamps], ...(on && is.signal !== 'none' ? (is.signal === 'hazard' ? { left: 1, right: 1 } : { [is.signal]: 1 }) : {}) });
    };
    // (Damage is modeled into it, so another is made.)
    async function make() {
      const mine = ++asked, next = await createCar(GFX, { kind, paint: is.own ?? is.paint, finish: is.finish, damage: is.damage, seed: is.seed });
      if (mine !== asked) { next.dispose(); return; }
      if (car) { object.remove(car.group); car.dispose(); }
      car = next; object.add(car.group); shine();
      Object.assign(info, { Source: `vehicles/cars#createCar({ kind: '${kind}' })`, Length: `${car.info.length.toFixed(1)} m`, ...countOf(car.group) });
    }
    await make();
    const pose = ({ clip: now = 'parked', time = 0 }) => {
      const dt = now === clip && time > last ? Math.min(0.1, time - last) : 0, [speed, steer] = CAR_CLIPS[now] ?? CAR_CLIPS.parked;
      clip = now; last = time;
      car.roll(speed * dt); car.steer(steer); shine(time);
    };
    const pick = (label, options, key, then) => ({ type: 'select', label, options: options.map((n) => [n, nice(n)]), get: () => is[key], set(v) { is[key] = v; return then(); } }), paint = () => { car.setPaint(is.own ?? is.paint, is.finish); };
    return {
      object, environment: studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null), pose, clips: Object.keys(CAR_CLIPS), info,
      ui: fold([
        heading('Paint'), pick('Paint', Object.keys(CAR_PAINTS), 'paint', () => { is.own = null; paint(); }), { type: 'color', label: 'Any color', get: () => is.own ?? CAR_PAINTS[is.paint], set(v) { is.own = v; paint(); } }, pick('Finish', Object.keys(CAR_FINISHES), 'finish', paint),
        heading('Damage'), { type: 'range', label: 'Damage', min: 0, max: 1, step: 0.05, get: () => is.damage, set(v) { is.damage = Number(v); return make(); } }, { type: 'range', label: 'Which', title: 'Where it was hit', min: 1, max: 12, step: 1, get: () => is.seed, set(v) { is.seed = Number(v); return make(); } },
        heading('Lamps'), pick('Lamps', Object.keys(LAMPS), 'lamps', () => shine()), pick('Signal', ['none', 'left', 'right', 'hazard'], 'signal', () => shine()),
      ], 'Paint'),
    };
  },
});

const surfaceItem = (name) => ({
  id: `textures/worksite#${name}`, category: 'Textures', group: 'worksite', name: `${name} (work site)`, source: 'textures/worksite.js', kind: 'object',
  build() {
    const { map, normal, rough } = worksiteTexture(GFX, name), { tile, deep } = WORKSITE[name], metal = /^(steel|plate|grate)$/.test(name) ? 0.85 : 0;
    // As big as it is: two meters of it, and a ball for how it takes the light.
    const material = () => new GFX.MeshPhysicalMaterial({ map, normalMap: normal, ormMap: rough, roughness: 1, metalness: metal });
    const slab = new GFX.Mesh(new GFX.BoxGeometry(2, 0.1, 2), material()), ball = new GFX.Mesh(new GFX.SphereGeometry(0.35, 96, 48), material()), object = new GFX.Group();
    const own = (mesh, u, v) => { const { uv } = mesh.geometry.attributes; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u / tile, uv.getY(i) * v / tile); };
    own(slab, 2, 2); own(ball, 2.2, 1.1);
    slab.position.y = 0.05; ball.position.y = 0.45; object.add(slab, ball);
    for (const mesh of [slab, ball]) mesh.castShadow = mesh.receiveShadow = true;
    return { object, info: { Source: `textures/worksite#worksiteTexture('${name}')`, Size: `${map.image.width} × ${map.image.height}`, Tile: `${tile} m`, Relief: `${Math.round(deep * 1000 * 10) / 10} mm` } };
  },
});

const treeItem = (countOf) => (kind) => ({
  id: `flora/grove/${kind}`, category: 'Props', group: 'trees', name: `${nice(kind).replace('-snow', ' under snow')} (tree)`, source: 'flora/grove.js', kind: 'object',
  async build() {
    await prepareTrees([kind]);
    const object = new GFX.Group(), look = treeMaterials(GFX, kind), info = {};
    let seed = 1;
    const grow = () => {
      for (const mesh of [...object.children]) { object.remove(mesh); mesh.geometry.dispose(); }
      const tree = treeGeometry(GFX, kind, seed);
      for (const part of ['bark', 'leaves']) { const mesh = new GFX.Mesh(tree[part], look[part]); mesh.name = part; mesh.castShadow = mesh.receiveShadow = true; object.add(mesh); }
      Object.assign(info, { Source: `flora/grove#treeGeometry('${kind}')`, Height: `${tree.height.toFixed(1)} m`, ...countOf(object) });
    };
    grow();
    return { object, info, ui: [{ type: 'range', label: 'Seed', title: 'Another of its kind', min: 1, max: 20, step: 1, get: () => seed, set(v) { seed = Number(v); grow(); } }] };
  },
});

export const townItems = (countOf) => [...CAR_KINDS.map(carItem(countOf)), ...TREE_KINDS.map(treeItem(countOf)), ...Object.keys(WORKSITE).map(surfaceItem)];
