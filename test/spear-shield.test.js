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
