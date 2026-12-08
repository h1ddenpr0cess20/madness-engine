import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { FOOTBALL_DIMENSIONS, FOOTBALL_PALETTES, FOOTBALL_PROFILE_LENGTH, FOOTBALL_STRIPES, createFootball } from '../src/props/football.js';
import { createFootball as fromIndex } from '../src/props/index.js';

const IN = 0.0254;
const small = (o = {}) => createFootball(GFX, { detail: 0.35, ...o });
const boxOf = (o) => { o.updateMatrixWorld(true); return new GFX.Box3().setFromObject(o); };

test('a football is regulation size: 11⅛ in long, 21⅛ in round the middle, pointed at both ends', () => {
  const ball = small();
  assert.equal(FOOTBALL_DIMENSIONS.unit, 'm');
  assert.ok(FOOTBALL_PROFILE_LENGTH / IN > 27.2 && FOOTBALL_PROFILE_LENGTH / IN < 28.5, `long circumference ${(FOOTBALL_PROFILE_LENGTH / IN).toFixed(2)} in`);
  // A football, not an egg or a capsule: narrower than an ellipse halfway out, and it comes to a point.
  const L = FOOTBALL_DIMENSIONS.length / 2, R = ball.radiusAt(0);
  assert.ok(ball.radiusAt(L / 2) < R * Math.sqrt(0.75) * 0.97, 'not as full as an ellipse');
  assert.ok(ball.radiusAt(L * 0.8) < R * 0.5, 'tapering to the tips');
  assert.ok(ball.radiusAt(L * 0.995) < 0.005, 'and nearly to a point');
  const box = boxOf(ball.leather);
  assert.ok(Math.abs(box.max.z - box.min.z - FOOTBALL_DIMENSIONS.length) < 0.001, 'tip to tip');
  assert.ok(Math.abs(box.min.z + box.max.z) < 1e-6, 'centered along its axis');
  const short = 2 * Math.PI * ball.radiusAt(0);
  assert.ok(Math.abs(short / IN - 21.125) < 0.01, 'round the middle');
  assert.ok(FOOTBALL_DIMENSIONS.mass > 0.39 && FOOTBALL_DIMENSIONS.mass < 0.43, '14 to 15 ounces');
  assert.deepEqual([...ball.axis], [0, 0, 1], 'it spirals about its long axis');
  assert.equal(fromIndex, createFootball);
});

test('the laces are on top, standing proud of the leather, and their count changes', () => {
  const ball = small();
  const laces = boxOf(ball.laces), leather = boxOf(ball.leather);
  assert.ok(laces.max.y > leather.max.y, 'the laces stand above the leather');
  assert.ok(laces.min.y > 0.06, 'and they are all on top');
  const tris = ball.laces.geometry.getIndex().count;
  ball.setStyle({ laces: 12 });
  assert.equal(ball.laceCount, 12);
  assert.ok(ball.laces.geometry.getIndex().count > tris, 'more laces, more lace');
  assert.ok(boxOf(ball.laces).max.z - boxOf(ball.laces).min.z > laces.max.z - laces.min.z, 'and the slit is longer');
});

test('stripes are painted on the two panels by the laces, all round, or not at all', () => {
  const ball = small({ palette: 'college' });
  assert.equal(ball.stripes, 'laces');
  const c = ball.leather.geometry.getAttribute('color'), { coords } = ball.leather.geometry.userData;
  // A point on the stripe on top, and the same point underneath.
  const at = (z, phi) => {
    let best = 0, bd = Infinity;
    for (let i = 0; i < c.count; i++) {
      const d = Math.abs(coords[i * 2] - z) + Math.abs(coords[i * 2 + 1] - phi) * 0.1;
      if (d < bd) { bd = d; best = i; }
    }
    return c.getX(best) + c.getY(best) + c.getZ(best);
  };
  const z = FOOTBALL_DIMENSIONS.length / 2 - 3.5 * IN;
  assert.ok(at(z, Math.PI * 0.3) > at(z, Math.PI * 1.3) * 2, 'white on top, brown underneath');
  ball.setStyle({ stripes: 'around' });
  assert.ok(at(z, Math.PI * 1.3) > at(0, Math.PI * 1.3) * 2, 'all round');
  ball.setStyle({ stripes: 'none' });
  assert.ok(Math.abs(at(z, Math.PI * 0.3) - at(0, Math.PI * 0.3)) < 0.5, 'gone');
});

test('palettes, colors and dirt change in place; bad choices are refused', () => {
  const ball = small();
  for (const name of Object.keys(FOOTBALL_PALETTES)) {
    ball.setPalette(name);
    assert.equal(ball.colors.leather, FOOTBALL_PALETTES[name].leather);
    assert.equal(ball.stripes, FOOTBALL_PALETTES[name].stripeLayout);
  }
  ball.setColors({ laces: '#000000' });
  assert.equal(ball.colors.laces, '#000000');
  ball.setPalette('pro').setColors({ leather: '#123456' });
  assert.equal(ball.colors.leather2, '#123456', 'one leather recolors every panel');
  ball.setColors({ leather2: '#ffcc00' });
  const c = ball.leather.geometry.getAttribute('color'), { coords } = ball.leather.geometry.userData;
  let top = 0, side = 0;
  for (let i = 0; i < c.count; i++) {
    if (Math.abs(coords[i * 2]) > 0.02) continue;
    const phi = coords[i * 2 + 1];
    if (Math.abs(phi - Math.PI * 0.25) < 0.05) side = c.getX(i);
    if (Math.abs(phi - Math.PI * 0.75) < 0.05) top = c.getX(i);
  }
  assert.ok(top > side * 3, 'the panels alternate leathers');
  ball.setMud(0.5).setWear(0.5);
  assert.equal(ball.mud, 0.5);
  assert.throws(() => small({ laces: 3 }), RangeError);
  assert.throws(() => small({ stripes: 'plaid' }), RangeError);
  assert.throws(() => ball.setColors({ leather: 'brown' }), TypeError);
  assert.throws(() => ball.setWear(-1), RangeError);
  assert.deepEqual([...FOOTBALL_STRIPES], ['none', 'laces', 'around']);
  assert.equal(ball.stamps.length, 0, 'no stamps without a canvas');
  ball.dispose();
});
