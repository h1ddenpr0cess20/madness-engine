import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORKSITE, normalsOf, paintWorksite } from '../src/textures/worksite.js';

const S = 192;
for (const name of Object.keys(WORKSITE)) test(`${name} tiles, has relief, and is the same for the same size`, () => {
  const p = paintWorksite(name, { size: S }), l = (i) => (p.color[4 * i] + p.color[4 * i + 1] + p.color[4 * i + 2]) / 3;
  let across = 0, inside = 0, lo = Infinity, hi = -Infinity;
  for (let k = 0; k < S; k++) {
    across += Math.abs(l(k * S) - l(k * S + S - 1)) + Math.abs(l(k) - l((S - 1) * S + k));
    // (Against the worst lines within it as well as the mean: boards and courses have edges of their own.)
    for (let j = 0; j < S - 1; j++) inside += (Math.abs(l(k * S + j) - l(k * S + j + 1)) + Math.abs(l(j * S + k) - l((j + 1) * S + k))) / (S - 1);
  }
  const most = (() => { let m = 0; for (let j = 0; j < S - 1; j++) { let a = 0, b = 0; for (let k = 0; k < S; k++) { a += Math.abs(l(k * S + j) - l(k * S + j + 1)); b += Math.abs(l(j * S + k) - l((j + 1) * S + k)); } m = Math.max(m, a, b); } return m; })();
  assert.ok(across < Math.max(inside * 2, most * 2.2), `seam ${across}, inside ${inside}, worst ${most}`);
  for (const h of p.height) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  assert.ok(hi > lo, 'it is flat'); assert.ok(p.color.every(Number.isFinite) && p.rough.every(Number.isFinite));
  assert.deepEqual(paintWorksite(name, { size: S }).color, p.color);
});
test('normals of something flat face out, and those of a slope lean away from it', () => {
  const flat = normalsOf(new Float32Array(64), 8, 0.01, 1); assert.deepEqual([...flat.slice(0, 3)].map((v) => Math.round(v / 10)), [13, 13, 26]);
  const up = normalsOf(Float32Array.from({ length: 64 }, (_, i) => (i % 8) / 8), 8, 0.5, 1); assert.ok(up[4 * 3] < 127);
});
test('a surface nobody painted is refused', () => { assert.throws(() => paintWorksite('cheese'), /cheese/); assert.throws(() => paintWorksite('toString')); });
