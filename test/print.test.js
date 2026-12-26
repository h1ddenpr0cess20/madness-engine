import assert from 'node:assert/strict';
import test from 'node:test';
import { axes, inkOf, INKS, PAGES, projectionOf, viewOf } from '../src/print.js';

const times = (m, [x, y, z, w]) => [0, 1, 2, 3].map((r) => m[r] * x + m[r + 4] * y + m[r + 8] * z + m[r + 12] * w);
/** Where on the page (-1 to 1, right and up) a point is printed. */
const place = (view, p, aspect = 1.5) => { const [x, y, z, w] = times(projectionOf(view, aspect, 0.1, 50), times(viewOf(view), [...p, 1])); return [x / w, y / w, z / w]; };
const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`));

test('what a view looks at is printed at its place on the page, whatever its size and roll', () => {
  const view = { at: [2, 1.5, 3], look: [0.1, 1, -0.2], fov: 50, roll: 0.4 };
  near(place(view, view.look).slice(0, 2), [0, 0]);
  near(place({ ...view, x: 0.5, y: -0.25, k: 2 }, view.look).slice(0, 2), [0.5, -0.25]);
});

test('a view twice the size prints twice as far from its middle, and right is right', () => {
  const view = { at: [0, 0, 5], look: [0, 0, 0], fov: 40 }, one = place(view, [0.5, 0.3, 0]), two = place({ ...view, k: 2 }, [0.5, 0.3, 0]);
  assert.ok(one[0] > 0 && one[1] > 0);
  near(two.slice(0, 2), [one[0] * 2, one[1] * 2]);
});

test('a camera straight overhead still has a right, an up and a back at right angles', () => {
  const [r, u, b] = axes({ at: [0, 4, 0], look: [0, 0, 0] }), dot = (p, q) => p.reduce((n, v, i) => n + v * q[i], 0);
  near([dot(r, u), dot(r, b), dot(u, b), dot(r, r), dot(u, u)], [0, 0, 0, 1, 1]);
});

test('every ink and page is a color the press can take', () => {
  for (const hex of [...Object.values(INKS), ...Object.values(PAGES).flatMap(Object.values)]) assert.ok(inkOf(hex).every((v) => v >= 0 && v <= 1), hex);
});
