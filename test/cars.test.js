import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { CAR_KINDS, createCar } from 'madness-engine/vehicles';

const meshesOf = (it) => { const all = []; it.group.traverse((o) => { if (o.isMesh) all.push(o); }); return all; };
const boxOf = (it) => { it.group.updateMatrixWorld(true); return new GFX.Box3().setFromObject(it.group); };
for (const kind of CAR_KINDS) test(`the ${kind} stands on its tires at its own size, and its wheels turn and steer`, async () => {
  const car = await createCar(GFX, { kind, paint: 'red' }), box = boxOf(car), size = box.getSize(new GFX.Vector3());
  assert.ok(Math.abs(box.min.y) < 0.03, `${box.min.y} off the ground`);
  assert.ok(Math.abs(size.z - car.info.length) < 0.35 && size.y < car.info.height + 0.25, `${size.x} by ${size.y} by ${size.z}`);
  for (const o of meshesOf(car)) for (const a of ['position', 'normal']) assert.ok(o.geometry.attributes[a].array.every(Number.isFinite), `${o.name} ${a}`);
  assert.equal(Object.keys(car.wheels).length, 4); car.roll(1); car.steer(0.3);
  assert.ok(Math.abs(car.wheels['front left'].spin.rotation.x - 1 / car.info.radius) < 1e-6); assert.equal(car.wheels['front left'].hub.rotation.y, 0.3); assert.equal(car.wheels['rear left'].hub.rotation.y, 0);
  car.setPaint('#123456'); car.setLamps({ head: true, tail: true }); assert.ok(car.materials['low beam'].emissiveIntensity > 0); car.dispose();
});
test('a wreck is dented, the same way for the same seed', async () => {
  const at = async (damage, seed) => { const c = await createCar(GFX, { damage, seed }), o = c.body.children.find((m) => m.name === 'body'); return o.geometry.attributes.position.array; };
  const [whole, a, b, other] = [await at(0, 2), await at(0.9, 2), await at(0.9, 2), await at(0.9, 3)]; let far = 0;
  for (let i = 0; i < whole.length; i++) far = Math.max(far, Math.abs(whole[i] - a[i])); assert.ok(far > 0.03 && far < 0.8, `${far} m`); assert.deepEqual(a, b); assert.notDeepEqual(a, other);
});
test('what it cannot be is refused', async () => { await assert.rejects(createCar(GFX, { kind: 'boat' }), /boat/); await assert.rejects(createCar(GFX, { damage: 2 }), RangeError); await assert.rejects(createCar(GFX, { paint: 'plaid' })); });
