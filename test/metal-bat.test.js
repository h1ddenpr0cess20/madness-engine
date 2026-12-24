import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { BAT_ALLOYS, createBaseballBat, createMetalBat } from '../src/weapons/index.js';

test('a metal bat is the wooden one in size, and is held and struck at the same places', () => {
  const wood = createBaseballBat(GFX);
  for (const alloy of Object.keys(BAT_ALLOYS)) {
    const bat = createMetalBat(GFX, { alloy });
    bat.group.updateMatrixWorld(true);
    const box = new GFX.Box3().setFromObject(bat.group);
    assert.ok(Math.abs(box.min.y) < 1e-4, `${alloy} stands on its knob`);
    assert.ok(Math.abs(box.max.y - 0.864) < 0.002, `${alloy} is 34 inches long (${box.max.y})`);
    assert.ok(Math.abs(box.max.x - box.min.x - 0.0635) < 0.003, `${alloy} is as thick (${box.max.x - box.min.x})`);
    assert.equal(bat.sweetSpot, wood.sweetSpot);
    assert.deepEqual(bat.gripBounds, wood.gripBounds);
    assert.deepEqual({ ...bat.handling }, { ...wood.handling });
  }
});

test('it weighs what its metal does: titanium least, tungsten most of the honest ones', () => {
  const mass = (alloy) => createMetalBat(GFX, { alloy }).mass;
  assert.ok(mass('titanium') < 1 && mass('titanium') > 0.5);
  assert.ok(mass('titanium') < mass('maraging') && mass('maraging') < mass('tungsten'));
});

test('only the reactor glows, and as hard as it is told', () => {
  const core = (bat) => { let found = null; bat.group.traverse((o) => { if (o.name === 'bat core') found = o.material; }); return found; };
  const bat = createMetalBat(GFX, { alloy: 'reactor' });
  bat.setPower(0);
  const low = core(bat).emissiveIntensity;
  bat.setPower(1);
  assert.ok(core(bat).emissiveIntensity > low * 2);
  assert.equal(core(createMetalBat(GFX, { alloy: 'titanium' })), null);
  assert.throws(() => createMetalBat(GFX, { alloy: 'cheese' }), RangeError);
});
