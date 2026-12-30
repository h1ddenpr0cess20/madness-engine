import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createShield, createSpear, METALS, SHIELD_SHAPES, SPEAR_HEADS } from 'madness-engine/weapons';

function box(group) {
  group.updateMatrixWorld(true);
  const b = new GFX.Box3().setFromObject(group);
  for (const v of [...b.min.toArray(), ...b.max.toArray()]) assert.ok(Number.isFinite(v));
  return b;
}

test('a spear, whatever its head, is a long thing with its point up and hands on its shaft', () => {
  for (const head of SPEAR_HEADS) {
    const spear = createSpear(GFX, { head }), { min, max } = box(spear.group);
    assert.ok(max.y - min.y > 1.7 && max.y - min.y < 2.8, `${head}: ${max.y - min.y} m`);
    assert.ok(max.x - min.x < 0.35, head);
    assert.ok(spear.gripBounds.bottom >= min.y && spear.gripBounds.top < max.y, head);
    assert.ok(['one-handed', 'two-handed'].includes(spear.handling.hands), head);
  }
  assert.throws(() => createSpear(GFX, { head: 'rubber' }), RangeError);
});

test('a shield comes in every shape, in wood and in every metal, and faces +z', () => {
  for (const shape of SHIELD_SHAPES) for (const material of ['wood', ...Object.keys(METALS)]) {
    const { min, max } = box(createShield(GFX, { shape, material }).group);
    assert.ok(max.y - min.y > 0.5 && max.y - min.y < 1.5, `${shape} ${material}: ${max.y - min.y} m tall`);
    assert.ok(max.z > 0 && max.z - min.z < 0.4, `${shape} ${material}`);
  }
  assert.throws(() => createShield(GFX, { shape: 'sock' }), RangeError);
  assert.throws(() => createShield(GFX, { material: 'cheese' }), RangeError);
});

test('straps made to measure hold an arm clear of the face, elbow and all', () => {
  for (const shape of SHIELD_SHAPES) for (const material of ['wood', 'steel']) for (const side of ['L', 'R']) for (const girth of [0.05, 0.082]) {
    const { group, strap } = createShield(GFX, { shape, material, fit: { side, girth } }), m = side === 'L' ? -1 : 1; box(group);
    assert.ok(strap.grip[0] * m > 0.1 && strap.forearm[0] * m < strap.grip[0] * m, `${shape} ${side}`);
    const elbow = strap.grip[0] - m * 0.38, ray = new GFX.Raycaster();
    for (let i = 0; i <= 8; i++) for (const y of [-0.5, 0, 0.5]) {
      const x = strap.grip[0] + (elbow - strap.grip[0]) * i / 8;
      ray.set(new GFX.Vector3(x, y * girth, -1), new GFX.Vector3(0, 0, 1));
      const face = ray.intersectObject(group, true).filter((h) => h.object.material.name !== 'strap').map((h) => h.point.z);
      if (face.length) assert.ok(Math.min(...face) > strap.forearm[2] + girth * Math.sqrt(1 - y * y) - 0.004, `${shape} ${material} ${side}: the arm is in it at ${x.toFixed(2)}`);
    }
  }
});
