import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import * as People from '../src/people/index.js';
import { createMotorcycle } from '../src/vehicles/index.js';
import { solid } from './helpers/inside.js';
import { trianglesIn } from './helpers/surfaces.js';

const bikes = { cruiser: await createMotorcycle(GFX, 'cruiser'), chopper: await createMotorcycle(GFX, 'chopper') };
const FIGURES = {
  man: () => People.createHuman(GFX), woman: () => People.createHuman(GFX, { sex: 'female' }), robot: () => People.createRobot(GFX), shonen: () => People.createShonen(GFX), 'ink man': () => People.createInkMan(GFX),
  'paint guy': () => People.createPaintGuy(GFX), accountant: () => People.createAccountant(GFX), hero: () => People.createHero(GFX, { figure: 'male' }), 'football player': () => People.createFootballPlayer(GFX), 'hockey player': () => People.createHockeyPlayer(GFX),
  'figure skater': () => People.createFigureSkater(GFX), spaceman: () => People.createSpaceman(GFX),
};
const GOING = { stopped: [1, {}], riding: [2, { throttle: 0.5 }], leaning: [3, { throttle: 0.4, steer: 0.8 }] };
const V = new GFX.Vector3();
/** (As cloth lies on it, a few millimeters are nothing.) */
const AROUND = [[0.005, 0], [-0.005, 0], [0, 0.005], [0, -0.005]];
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

/** Calls `visit` with every seventh point of what is shown of him, in the space of `within`. */
function points(person, within, visit) {
  const back = within.matrixWorld.clone().invert(), M = new GFX.Matrix4();
  person.group.traverse((o) => {
    if (!o.isMesh || !shown(o) || / line$|outline|ink$/.test(o.name)) return;
    M.multiplyMatrices(back, o.matrixWorld);
    const P = o.geometry.attributes.position, I = o.geometry.index?.array;
    for (let i = 0; i < (I?.length ?? P.count); i += 7) visit(V.fromBufferAttribute(P, I ? I[i] : i).applyMatrix4(M), o);
  });
}
/** Where the root of his middle finger is, in the world. */
const handOf = (person, S) => {
  const { skeleton } = person, at = skeleton.pivots[skeleton.index.get(`middle1${S}`)];
  return person.group.localToWorld(new GFX.Vector3(...skeleton.point(`middle1${S}`, at)));
};

for (const [name, make] of Object.entries(FIGURES)) {
  test(`${name}: rides either of them, hands on the bars and feet where they go, and through no part of it`, async () => {
    const person = await make(), scene = new GFX.Group();
    scene.add(person.group, bikes.cruiser.group, bikes.chopper.group);
    person.group.position.set(-1, 0, 0.5);
    person.pose({ clip: 'idle', time: 0 });
    for (const [kind, bike] of Object.entries(bikes)) {
      person.ride(bike);
      assert.equal(person.riding, bike);
      for (const [how, [secs, input]] of Object.entries(GOING)) {
        bike.place(3, -2, 0.7);
        for (let t = 0; t < secs; t += 1 / 60) bike.update(1 / 60, input);
        person.pose({ clip: 'idle', time: 1 });
        scene.updateMatrixWorld(true);
        for (const S of ['L', 'R']) {
          const grip = bike.machine.localToWorld(new GFX.Vector3(...bike.saddle.grip(S).at)), off = handOf(person, S).distanceTo(grip);
          // (A padded glove holds the knuckles off it.)
          assert.ok(off < 0.09, `${kind}, ${how}: the ${S} hand is ${off.toFixed(3)} m from its grip`);
        }
        // Nothing of him is under the road, and stopped, he has a foot on it.
        let low = Infinity;
        points(person, scene, (p) => { low = Math.min(low, p.y); });
        assert.ok(low > -0.012, `${kind}, ${how}: he is ${(-low * 1000).toFixed(0)} mm into the road`);
        if (how === 'stopped') assert.ok(low < 0.09, `${kind}: his foot is ${(low * 1000).toFixed(0)} mm off the road`);
        // Nor in the tank, the engine or its air cleaner.
        const within = solid(trianglesIn(bike.machine, (o) => /^(tank|air cleaner|heads|cylinders)/.test(o.name) && !/lettering|cap/.test(o.material.name + o.name)).map((t) => ({ p: t.p.map((q) => bike.machine.worldToLocal(new GFX.Vector3(...q)).toArray()) })));
        const inside = new Map();
        points(person, bike.machine, (p, o) => { const [x, y, z] = p.toArray(); if (AROUND.every(([a, b]) => within([x + a, y + b, z]))) inside.set(o.name, (inside.get(o.name) ?? 0) + 1); });
        assert.deepEqual([...inside].filter(([, n]) => n > 3), [], `${kind}, ${how}`);
      }
      person.getOff();
      assert.equal(person.riding, null);
    }
    assert.deepEqual(person.group.position.toArray().map((v) => Math.round(v * 1e6) / 1e6), [-1, 0, 0.5], 'and gets off where he was');
  });
}

test('one rider: the next to get on has it, and a wave takes a hand off the bars', () => {
  const bike = bikes.cruiser, a = People.createHuman(GFX), b = People.createRobot(GFX), scene = new GFX.Group();
  scene.add(bike.group, a.group, b.group);
  bike.place(0, 0, 0);
  a.ride(bike);
  b.ride(bike);
  assert.equal(a.riding, null);
  assert.equal(b.riding, bike);
  assert.equal(bike.rider, b.group);
  b.pose({ clip: 'wave', time: 0.6 });
  scene.updateMatrixWorld(true);
  const off = ['L', 'R'].map((S) => handOf(b, S).distanceTo(bike.machine.localToWorld(new GFX.Vector3(...bike.saddle.grip(S).at))));
  assert.ok(Math.max(...off) > 0.25 && Math.min(...off) < 0.08, `${off}`);
  b.getOff();
  assert.equal(bike.rider, null);
});

test('it is drawn as its rider is, and has its own materials again after', () => {
  const bike = bikes.chopper, scene = new GFX.Group();
  scene.add(bike.group);
  bike.place(0, 0, 0);
  const meshes = [];
  bike.group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && shown(o)) meshes.push([o, o.material]); });
  for (const make of [People.createInkMan, People.createPaintGuy, People.createAccountant, People.createShonen]) {
    const him = make(GFX);
    scene.add(him.group);
    him.ride(bike);
    him.pose({ clip: 'idle', time: 0 });
    const chain = [];
    for (const [mesh, own] of meshes) if (own.isMeshStandardMaterial && own.metalness > 0.6) assert.notEqual(mesh.material, own, `${him.group.name}: ${mesh.name}`);
    bike.group.traverse((o) => { if (o.name === 'chain' && shown(o)) chain.push(o); });
    assert.equal(chain.length, 1);
    him.getOff();
    him.pose({ clip: 'idle', time: 0 });
    for (const [mesh, own] of meshes) assert.equal(mesh.material, own, mesh.name);
    him.group.removeFromParent();
  }
});
