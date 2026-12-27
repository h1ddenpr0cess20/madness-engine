import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { ENGINE_FINISHES, METALWORK, MOTORCYCLES, MOTORCYCLE_FINISHES, MOTORCYCLE_PALETTES, MOTORCYCLE_SCHEMES, createMotorcycle, isMotorcycle } from '../src/vehicles/index.js';
import { contrast, letteringOf } from '../src/vehicles/motorcycles/finish.js';
import { fights } from './helpers/surfaces.js';

const KINDS = Object.keys(MOTORCYCLES), ENGINE = ['heads', 'air', 'primary'];
const run = (bike, secs, input) => { for (let t = 0; t < secs; t += 1 / 60) bike.update(1 / 60, input); };
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} should be ${b} ± ${by}`);
const meshesOf = (bike) => { const out = []; bike.group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
const choice = (key, name) => (ENGINE.includes(key) ? { engine: { [key]: name } } : { [key]: name });

for (const kind of KINDS) {
  test(`${kind}: sound geometry, at its real size, on its wheels`, async () => {
    const bike = await createMotorcycle(GFX, kind);
    assert.ok(isMotorcycle(bike));
    for (const mesh of meshesOf(bike)) {
      const { position, normal } = mesh.geometry.attributes, index = mesh.geometry.index.array;
      assert.ok(index.length > 0 && index.length % 3 === 0 && position.array.every(Number.isFinite), mesh.name);
      assert.ok(index.reduce((a, b) => Math.max(a, b), 0) < position.count, `${mesh.name} index`);
      for (let k = 0; k < index.length; k += 31) near(Math.hypot(normal.getX(index[k]), normal.getY(index[k]), normal.getZ(index[k])), 1, 0.03, `${mesh.name} normal`);
    }
    bike.update(0, {});
    bike.group.updateMatrixWorld(true);
    const box = new GFX.Box3(), at = new GFX.Vector3();
    for (const mesh of meshesOf(bike)) if (!mesh.isInstancedMesh && mesh.visible) { const { position } = mesh.geometry.attributes; for (let i = 0; i < position.count; i++) box.expandByPoint(at.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)); }
    const size = box.getSize(new GFX.Vector3());
    near(box.min.y, 0, 0.002, 'on the road');
    assert.ok(size.z > 2.2 && size.z < 3.1 && size.x > 0.7 && size.x < 1.1, `${size.z} m long and ${size.x} m wide`);
  });

  test(`${kind}: every choice there is, and an error that says so for one there is not`, async () => {
    const bike = await createMotorcycle(GFX, kind), meshes = meshesOf(bike).length;
    for (const [key, table] of [['palette', MOTORCYCLE_PALETTES], ['scheme', MOTORCYCLE_SCHEMES], ['finish', MOTORCYCLE_FINISHES], ['metal', METALWORK], ['pipes', METALWORK]]) {
      for (const name of Array.isArray(table) ? table : Object.keys(table)) assert.equal(bike.set({ [key]: name }).design[key], name);
      assert.throws(() => bike.set({ [key]: 'cheese' }), RangeError, key);
    }
    for (const name of Array.isArray(ENGINE_FINISHES) ? ENGINE_FINISHES : Object.keys(ENGINE_FINISHES)) assert.equal(bike.set({ engine: { finish: name } }).design.engine.finish, name);
    for (const [key, names] of Object.entries(MOTORCYCLES[kind].choices)) {
      for (const name of names) { const { design } = bike.set(choice(key, name)); assert.equal((ENGINE.includes(key) ? design.engine : design)[key], name); }
      assert.throws(() => bike.set(choice(key, 'cheese')), RangeError, key);
    }
    for (const piece of MOTORCYCLES[kind].gear) for (const on of [false, true]) assert.equal(bike.set({ gear: { [piece]: on } }).design.gear[piece], on);
    const { gear } = MOTORCYCLES[kind].design;
    bike.set({ ...MOTORCYCLES[kind].design, gear });
    assert.ok(meshesOf(bike).length <= meshes * 3, 'nothing piles up');
    assert.throws(() => bike.set({ colors: { cheese: '#fff' } }), RangeError);
    assert.throws(() => bike.set({ engine: { cubes: 5000 } }), RangeError);
    const before = bike.design;
    assert.throws(() => bike.set({ palette: Object.keys(MOTORCYCLE_PALETTES)[0], bars: 'cheese' }));
    assert.deepEqual(bike.design, before, 'and nothing is changed by half');
    assert.equal(bike.set({ colors: { body: '#0b5d5a' } }).design.colors.body, '#0b5d5a');
  });

  // Every part there is, each in some bike: as many of them at once as one can have.
  const { choices } = MOTORCYCLES[kind], most = Math.max(...Object.values(choices).map((c) => c.length));
  for (let i = 0; i < most; i++) {
    test(`${kind}: no part fights with another for the same place (${i + 1} of ${most})`, async () => {
      const bike = await createMotorcycle(GFX, kind, { gear: Object.fromEntries(MOTORCYCLES[kind].gear.map((g) => [g, true])) });
      for (const [key, names] of Object.entries(choices)) bike.set(choice(key, names[i % names.length]));
      // (A seam that two parts of a tire meet along is one line: no more than a quarter of a square centimeter of rounding.)
      const found = fights(bike.group, { least: 2.5e-5 });
      assert.deepEqual(found.map((f) => `${f.parts}: ${(f.area * 1e4).toFixed(2)} cm² at ${f.at.map((v) => v.toFixed(3))}`), []);
    });
  }

  test(`${kind}: it goes, leans into its turns, stops dead, and is faster for a bigger engine`, async () => {
    const bike = await createMotorcycle(GFX, kind);
    bike.place(0, 0, 0);
    assert.equal(bike.mph, 0);
    run(bike, 5, { throttle: 1 });
    assert.ok(bike.state.z > 40 && Math.abs(bike.state.x) < 0.2, 'straight ahead');
    assert.ok(bike.mph > 60 && bike.state.speed <= bike.topSpeed * 1.001, `${bike.mph} mph`);
    near(bike.mph, bike.state.speed * 2.23694, 1e-6, 'its speed');
    const heading = bike.state.heading;
    run(bike, 1.5, { throttle: 0.4, steer: 1 });
    assert.ok(bike.state.heading > heading && bike.saddle.lean > 0.15 && bike.saddle.lean <= 0.65, `to the left, leaned ${bike.saddle.lean}`);
    assert.ok(bike.machine.rotation.z < 0, 'its top to the left');
    run(bike, 12, { brake: 1 });
    assert.equal(bike.state.speed, 0, 'stopped, and not creeping');
    const slow = (await createMotorcycle(GFX, kind, { engine: { cubes: 74 } })).topSpeed, fast = bike.set({ engine: { cubes: 131 } }).topSpeed;
    assert.ok(fast > slow * 1.08, `${fast} is faster than ${slow}`);
  });
}

test('every round exhaust is hollow: a line from behind goes some way up each pipe before it meets anything', async () => {
  for (const kind of KINDS) for (const exhaust of MOTORCYCLES[kind].choices.exhaust) {
    // (A fishtail's mouth is a curved slit: no straight line goes down the middle of it.)
    if (exhaust === 'fishtail') continue;
    const bike = await createMotorcycle(GFX, kind, { exhaust }); bike.group.updateMatrixWorld(true);
    // The dark inside of each of its two pipes.
    const bore = meshesOf(bike).filter((m) => /pipe bore/.test(m.material.name) && /header|mufflers/.test(m.name)), metal = meshesOf(bike).filter((m) => /pipes|pipe bore/.test(m.material.name)), at = new GFX.Vector3(), points = [];
    for (const m of bore) { const { position, normal } = m.geometry.attributes; for (let i = 0; i < position.count; i++) points.push([...at.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld).toArray(), ...at.fromBufferAttribute(normal, i).transformDirection(m.matrixWorld).toArray()]); }
    const low = Math.min(...points.map((p) => p[1])), high = Math.max(...points.map((p) => p[1])), split = (low + high) / 2;
    for (const pipe of [points.filter((p) => p[1] < split), points.filter((p) => p[1] >= split)]) {
      // (Its walls face each other and its floor faces out: all of their normals together point back out of it.)
      const middle = (of, from = 0) => new GFX.Vector3(...[0, 1, 2].map((k) => of.reduce((n, p) => n + p[from + k], 0) / of.length)), way = middle(pipe, 3).normalize().multiplyScalar(-1);
      const along = pipe.map((p) => way.x * p[0] + way.y * p[1] + way.z * p[2]), from = Math.min(...along), to = Math.max(...along), mouth = middle(pipe.filter((_, k) => along[k] < from + (to - from) * 0.15)), floor = middle(pipe.filter((_, k) => along[k] > to - (to - from) * 0.15));
      const long = floor.distanceTo(mouth);
      const ray = new GFX.Raycaster(mouth.clone().addScaledVector(way, -0.015), way), [first] = ray.intersectObjects(metal, false);
      assert.ok(long > 0.02, `${kind} ${exhaust}: ${long} m deep`); assert.ok(!first || first.distance > 0.015 + 0.02, `${kind} ${exhaust}: closed ${first?.distance} m from behind it`);
    }
  }
});

test('the wheels, bars and chain turn as one, and the chain keeps its length', async () => {
  const bike = await createMotorcycle(GFX, 'chopper');
  bike.place(0, 0, 0);
  run(bike, 1, { throttle: 0.3 });
  const { rotation } = bike.joints['rear wheel'], [outer, inner] = meshesOf(bike).filter((m) => m.name === 'chain'), { teeth, pitch } = bike.info.chain;
  const was = [bike.joints.sprocket.rotation.x, rotation.x];
  run(bike, 1, { throttle: 0.3 });
  near((bike.joints.sprocket.rotation.x - was[0]) / (rotation.x - was[1]), teeth[1] / teeth[0], 1e-6, 'geared by its teeth');
  const pins = Array.from({ length: outer.count + inner.count }, (_, i) => { const p = (i % 2 ? inner : outer).instancePlace.array, o = (i >> 1) * 4; return [p[o], p[o + 2]]; });
  pins.forEach((p, i) => { const q = pins[(i + 1) % pins.length]; near(Math.hypot(p[0] - q[0], p[1] - q[1]), pitch, pitch * 0.08, `link ${i}`); });
  // Drawn as one mesh, for a figure whose shaders draw no copies, it is in the same place.
  bike.drawn(true);
  const whole = meshesOf(bike).find((m) => m.name === 'chain' && !m.isInstancedMesh);
  assert.ok(whole.visible && !outer.visible && !inner.visible);
  const box = new GFX.Box3().setFromBufferAttribute(whole.geometry.attributes.position), xs = pins.map((p) => p[0]);
  assert.ok(box.min.x < Math.min(...xs) && box.min.x > Math.min(...xs) - 0.02 && box.max.x > Math.max(...xs) && box.max.x < Math.max(...xs) + 0.02);
  bike.drawn(false);
  assert.ok(!whole.visible && outer.visible);
});

test('the name on a tank reads against all of the paint it is on, in every palette', async () => {
  for (const [palette, own] of Object.entries(MOTORCYCLE_PALETTES)) for (const scheme of ['flames', 'scallops', 'sunburst']) {
    const color = letteringOf(scheme, own);
    for (const under of ['body', 'panel']) assert.ok(contrast(color, own[under]) > 1.8, `${palette}, ${scheme}: ${color} on its ${under}`);
  }
  // On the bike, and as a design says where one does.
  const bike = await createMotorcycle(GFX, 'cruiser', { scheme: 'flames' }), name = () => `#${meshesOf(bike).find((m) => m.name === 'tank name').material.color.getHexString()}`;
  assert.equal(name(), letteringOf('flames', MOTORCYCLE_PALETTES.terracotta));
  bike.set({ colors: { lettering: '#2f7d78' } });
  assert.equal(name(), '#2f7d78');
});
