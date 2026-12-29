import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createTank, TANK_DIMENSIONS } from 'madness-engine/vehicles';

const meshesOf = (it) => { const meshes = []; it.group.traverse((o) => { if (o.isMesh) meshes.push(o); }); return meshes; };

test('the tank stands on the ground at its own size, in few enough pieces to have several of', () => {
  const tank = createTank(GFX);
  const box = new GFX.Box3().setFromObject(tank.group), size = box.getSize(new GFX.Vector3());
  assert.ok(Math.abs(box.min.y) < 0.03, `its tracks are ${box.min.y} off the ground`);
  assert.ok(size.y > 2 && size.y < 5 && size.x > 3 && size.x < 4.4, `${size.x} by ${size.y}`);
  assert.ok(meshesOf(tank).length < 140, `${meshesOf(tank).length} meshes`);
  assert.ok(TANK_DIMENSIONS.gun > 3);
  tank.dispose();
});

test('it turns its turret, raises its gun no further than it goes, kicks, and rolls on its tracks', () => {
  const tank = createTank(GFX);
  let { dir } = tank.muzzle();
  assert.ok(dir[2] > 0.99, 'ahead');
  tank.aim(Math.PI / 2, 0.2);
  ({ dir } = tank.muzzle());
  assert.ok(dir[0] > 0.95 && dir[1] > 0.15, 'to its left, and up');
  tank.aim(0, 9);
  assert.ok(tank.muzzle().dir[1] < 0.4);
  tank.aim(0, 0);
  const out = tank.muzzle().at[2]; tank.kick(1);
  assert.ok(Math.abs(out - tank.muzzle().at[2] - 0.42) < 1e-6);
  const tracks = meshesOf(tank).filter((m) => /track/.test(m.name)), was = tracks.map((m) => m.geometry.attributes.position.array.slice());
  assert.ok(tracks.length >= 2);
  tank.roll(0.07);
  tracks.forEach((m, n) => { const p = m.geometry.attributes.position.array; assert.ok(p.some((v, i) => Math.abs(v - was[n][i]) > 0.01) && p.every(Number.isFinite)); });
  tank.setColor('#8a7a55');
  tank.dispose();
});
