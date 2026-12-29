import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Made, boxNet } from '../src/models/made.js';
import { CAFE } from '../src/props/cafe.js';
import { GROCERIES } from '../src/props/groceries.js';
import { bake } from '../src/models/model.js';

const T = Math.PI * 2;
const made = (fn, detail = 1) => { const m = new Made(['a'], detail); m.of('a'); fn(m); return m.finish(); };
/** What a closed surface holds: less than nothing if it is inside out. */
const volume = ({ position: p, index }) => { let v = 0; for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [0, 1, 2].map((i) => index[t + i] * 3); v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return v / 6; };

test('what is made is right side out, and as big as it was asked to be', () => {
  const near = (name, got, want) => assert.ok(Math.abs(got - want) < want * 0.06, `${name} holds ${got}, not ${want}`);
  near('a ball', volume(made((m) => m.ball(0.5))), Math.PI / 6);
  near('a box', volume(made((m) => m.box(1, 2, 3, 0.01))), 6);
  near('something turned', volume(made((m) => m.turned([[0, 0], [0.5, 0], [0.5, 2], [0, 2]]))), Math.PI / 2);
  near('a tube', volume(made((m) => m.tube([[0, 0, 0], [0, 0, 4]], 0.25, { round: 32 }))), Math.PI / 4);
  near('a tube going another way', volume(made((m) => m.tube([[3, 0, 0], [1, 2, -1], [-1, 5, 0]], 0.1, { round: 32, smooth: false }))), Math.PI * 0.01 * (3 + Math.sqrt(14)));
});

test('a normal points the way its triangles face, and a picture reads from left to right', () => {
  const m = made((q) => q.turned([[0.5, 0], [0.5, 1]], { round: 64 }));
  for (let i = 0; i < m.count; i++) { const [x, , z] = m.position.slice(i * 3, i * 3 + 3), a = Math.atan2(x, z); if (Math.abs(a) < 3) assert.ok(Math.abs(m.uv[i * 2] - (a / T + 0.5)) < 1e-6, 'the front is the middle of the picture'); }
  const net = boxNet(0.3, 0.4, 0.1);
  assert.deepEqual(net.size.map((v) => Math.round(v * 1000)), [800, 600]);
  for (const [, [u0, v0, u1, v1]] of Object.entries(net.uv)) assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 + 1e-9 && v1 <= 1 + 1e-9 && u1 > u0 && v1 > v0);
});

test('detail makes it lighter, and `place` puts it where it is told', () => {
  assert.ok(made((m) => m.ball(1), 0.3).count < made((m) => m.ball(1)).count * 0.5);
  const m = made((q) => q.place({ move: [5, 0, 0], size: 2 }, () => q.place({ rot: [0, Math.PI / 2, 0] }, () => q.box(1, 1, 3)))); let x = 0;
  for (let i = 0; i < m.position.length; i += 3) x = Math.max(x, m.position[i]);
  assert.ok(Math.abs(x - 8) < 1e-5, `it reaches x = ${x}`);
});

test('no surface of the stock or the furniture faces the other way from its own light, and none is torn', () => {
  for (const [name, def] of Object.entries({ ...GROCERIES, ...CAFE })) {
    const { position: p, normal: n, index, uv, count } = bake(def); let bad = 0, all = 0;
    assert.ok([p, n, uv].every((list) => list.every(Number.isFinite)), `${name} has a number missing`); assert.equal(uv.length, count * 2);
    for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [0, 1, 2].map((i) => index[t + i] * 3), u = [0, 1, 2].map((i) => p[b + i] - p[a + i]), v = [0, 1, 2].map((i) => p[c + i] - p[a + i]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], area = Math.hypot(...x); all += area; if ([0, 1, 2].reduce((s, i) => s + x[i] * (n[a + i] + n[b + i] + n[c + i]), 0) < 0) bad += area; }
    assert.ok(bad < all * 0.01, `${name}: ${(bad / all * 100).toFixed(1)}% of it is lit from behind`);
  }
});
