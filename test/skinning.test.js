import test from 'node:test';
import assert from 'node:assert/strict';
import { Skeleton, skin, skinDual } from '../src/models/rig.js';

/** Three bones up a line, all bent, the top one squashed too. */
function bent() {
  const s = new Skeleton([['chest', null, [0, 1, 0]], ['neck', 'chest', [0, 1.4, 0]], ['head', 'neck', [0, 1.5, 0]]]);
  s.move('chest', 0.3, -0.4, 0.2).turn('chest', 0.5, 0.2, 0).turn('neck', 0.3, -0.4, 0.1).turn('head', 0.2, 0.6, 0).scale('head', 1.1, 0.9, 1);
  s.compute();
  return s;
}
/** `count` vertices with the same bones and weights if `shared`, else each its own weights. */
function strand(order, weights, count, shared) {
  const rest = { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), skinIndex: new Uint16Array(count * 4), skinWeight: new Float32Array(count * 4) };
  for (let v = 0; v < count; v++) {
    rest.position.set([0.1 + v * 0.01, 1.2 + v * 0.02, -0.1], v * 3);
    rest.normal.set([0, 0.6, -0.8], v * 3);
    const lean = shared ? 0 : v * 0.01, w = { ...weights }, [a, b] = Object.keys(w);
    if (b !== undefined) { w[a] -= lean; w[b] += lean; }
    order.forEach((bone, k) => { rest.skinIndex[v * 4 + k] = bone ?? 0; rest.skinWeight[v * 4 + k] = bone === null ? 0 : w[bone] ?? 0; });
  }
  return rest;
}
const posed = (move, rest) => { const p = new Float32Array(rest.position.length), n = new Float32Array(rest.normal.length); move(rest, p, n); return [...p, ...n]; };
const near = (a, b, what) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-5, `${what}: ${i} is ${x}, not ${b[i]}`));

const s = bent();
const WAYS = {
  skin: (rest, p, n) => skin(rest, s.matrices, p, n),
  skinDual: (rest, p, n) => skinDual(rest, s, p, n),
};
for (const [name, move] of Object.entries(WAYS)) {
  for (const shared of [true, false]) {
    test(`${name} takes a vertex's weights in any order, zeros first or between (${shared ? 'shared' : 'each its own'})`, () => {
      const two = { 0: 0.4, 1: 0.6 };
      const right = posed(move, strand([0, 1, null, null], two, 12, shared));
      for (const order of [[2, 0, 1, null], [0, 2, 1, null], [null, null, 0, 1], [0, null, null, 1]]) near(posed(move, strand(order, two, 12, shared)), right, `${order}`);
    });
  }
  test(`${name} moves a vertex whose only bone is not listed first as that bone moves`, () => {
    const right = posed(move, strand([0, null, null, null], { 0: 1 }, 6, true));
    near(posed(move, strand([2, 1, 0, null], { 0: 1 }, 6, true)), right, 'chest last');
  });
}
