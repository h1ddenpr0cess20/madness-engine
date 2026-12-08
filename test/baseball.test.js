import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import {
  BASEBALL_DIMENSIONS, BASEBALL_PALETTES, BASEBALL_SEAM_LENGTH, BASEBALL_SEAM_STYLES, BASEBALL_STITCH_PATTERNS, createBaseball,
} from '../src/props/baseball.js';
import { createBaseball as fromIndex } from '../src/props/index.js';

const small = (o = {}) => createBaseball(GFX, { detail: 0.4, ...o });
const extent = (object) => {
  let max = 0, min = Infinity;
  object.traverse((o) => {
    const p = o.geometry?.getAttribute('position');
    if (!p) return;
    const used = new Set(o.geometry.getIndex()?.array ?? []);
    for (const i of used) { const r = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)); max = Math.max(max, r); min = Math.min(min, r); }
  });
  return { max, min };
};

test('a baseball is regulation size: a 9⅛ inch round, 5⅛ ounces, centered on its origin', () => {
  const ball = small();
  assert.equal(BASEBALL_DIMENSIONS.unit, 'm');
  assert.ok(Math.abs(BASEBALL_DIMENSIONS.circumference / 0.0254 - 9.125) < 1e-3);
  assert.ok(BASEBALL_DIMENSIONS.mass >= 0.142 && BASEBALL_DIMENSIONS.mass <= 0.149, '5 to 5¼ ounces');
  assert.equal(ball.radius, BASEBALL_DIMENSIONS.radius);
  const { max } = extent(ball.group);
  // Nothing stands proud of the leather but the stitches, and they by less than a millimeter.
  assert.ok(max > ball.radius && max < ball.radius + 0.001, `the stitches stand ${((max - ball.radius) * 1000).toFixed(2)} mm proud`);
  assert.equal(fromIndex, createBaseball, 'and it is in the props index');
});

test('the seam is one closed curve splitting the ball into two covers, four seams one way and two the other', () => {
  const ball = small();
  // Longer than a great circle, as a figure-eight seam must be.
  assert.ok(BASEBALL_SEAM_LENGTH > 2 * Math.PI * ball.radius * 1.4 && BASEBALL_SEAM_LENGTH < 0.5);
  for (const t of [0, 0.13, 0.5, 0.77]) {
    const p = ball.seamPoint(t);
    assert.ok(Math.abs(Math.hypot(...p) - ball.radius) < 1e-9, 'on the surface');
  }
  assert.deepEqual(ball.seamPoint(0).map((v) => +v.toFixed(9)), ball.seamPoint(1).map((v) => +v.toFixed(9)), 'closed');
  assert.equal(ball.seamCrossings(ball.axes.fourSeam), 4);
  assert.equal(ball.seamCrossings(ball.axes.twoSeam), 2);
});

test('108 double stitches: two arms of thread to each V, in one mesh per thread', () => {
  const ball = small();
  assert.equal(ball.stitchCount, 108);
  assert.equal(ball.stitches.length, 1, 'one thread on the official ball');
  const tris = ball.stitches[0].geometry.getIndex().count / 3;
  assert.equal(tris % (108 * 2), 0, 'the same number of triangles to each arm');
  ball.setStitching({ count: 88, pattern: 'split' });
  assert.equal(ball.stitchCount, 88);
  assert.equal(ball.stitches.length, 2, 'split: a thread a side');
  const [a, b] = ball.stitches.map((s) => s.geometry.getIndex().count);
  assert.equal(a, b, 'as many arms of each');
  ball.setStitching({ pattern: 'alternate' });
  assert.equal(ball.stitches.length, 2);
});

test('the seam is a groove: the band sinks below the leather along the seam, and less for a flat seam', () => {
  const depth = (style) => {
    const { min } = extent(small({ style }).seam);
    return BASEBALL_DIMENSIONS.radius - min;
  };
  const raised = depth('raised'), flat = depth('flat');
  assert.ok(raised > 0.0006 && raised < 0.0015, `raised: ${(raised * 1000).toFixed(2)} mm`);
  assert.ok(flat < raised, 'a flat seam is shallower');
});

test('colors, palettes and dirt all change in place', () => {
  const ball = small();
  const colorOf = () => Array.from(ball.body.geometry.getAttribute('color').array.slice(0, 3));
  const white = colorOf();
  ball.setColors({ leather: '#e4f24a' });
  assert.equal(ball.colors.cover2, '#e4f24a', 'one leather recolors both covers');
  assert.notDeepEqual(colorOf(), white);
  ball.setColors({ cover2: '#c41e2a', stitches: '#121212', stitches2: '#1f3f9e', ink: '#000000' });
  assert.deepEqual(ball.colors, { leather: '#e4f24a', cover2: '#c41e2a', stitches: '#121212', stitches2: '#1f3f9e', ink: '#000000' });
  for (const name of Object.keys(BASEBALL_PALETTES)) {
    ball.setPalette(name);
    assert.equal(ball.colors.leather, BASEBALL_PALETTES[name].leather);
    assert.equal(ball.pattern, BASEBALL_PALETTES[name].pattern);
    assert.equal(ball.style, BASEBALL_PALETTES[name].style);
  }
  ball.setPalette('official');
  const clean = colorOf();
  ball.setMud(1);
  const muddy = colorOf();
  assert.ok(muddy[2] < clean[2], 'the mud browns it');
  ball.setMud(0).setWear(0);
  assert.deepEqual(colorOf().map((v) => +v.toFixed(5)), clean.map((v) => +v.toFixed(5)), 'and it cleans off again');
});

test('bad choices are refused', () => {
  assert.throws(() => small({ stitches: 12 }), RangeError);
  assert.throws(() => small({ pattern: 'zigzag' }), RangeError);
  assert.throws(() => small({ palette: 'plaid' }), RangeError);
  assert.throws(() => small({ colors: { leather: 'white' } }), TypeError);
  const ball = small();
  assert.throws(() => ball.setMud(2), RangeError);
  assert.throws(() => ball.setStitching({ style: 'bumpy' }), RangeError);
  assert.throws(() => ball.setLabel(7), TypeError);
  assert.deepEqual([...BASEBALL_STITCH_PATTERNS], ['solid', 'split', 'alternate']);
  assert.deepEqual([...BASEBALL_SEAM_STYLES], ['raised', 'flat']);
});

test('without a canvas (under node) there are no stamps, and the rest is whole', () => {
  const ball = small();
  assert.equal(ball.stamps.length, 0);
  assert.ok(ball.body.geometry.getIndex().count > 0 && ball.seam.geometry.getIndex().count > 0);
  assert.match(ball.info.Stitches, /^108 double/);
  ball.dispose();
});
