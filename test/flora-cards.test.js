import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesher } from '../src/mesher.js';
import { leafy, spruce } from '../src/flora/trees.js';
import { paintFoliage, coverOf } from '../src/textures/foliage.js';

const parts = (make, o) => { const m = new Mesher(); make(m, o); return m.finish(); };

test('leafy trees are limbs of bark and sprigs of leaves, near and far, in every form', () => {
  for (const form of ['oak', 'maple', 'elm', 'birch']) {
    const near = parts(leafy, { form, hi: true, seed: 3 }), far = parts(leafy, { form, hi: false, seed: 3 });
    assert.ok(near.bark.count > 0 && near.leafCard.count > 0, form);
    // The far version is a good deal cheaper than the near.
    const tris = (p) => Object.values(p).reduce((s, v) => s + v.count / 3, 0);
    assert.ok(tris(far) * 4 < tris(near), `${form}: far ${tris(far)}, near ${tris(near)}`);
    // Near, thousands of sprigs of real leaves; still within what a street of them can afford.
    assert.ok(tris(near) > 5000 && tris(near) < 20000, `${form}: ${tris(near)} triangles near`);
    assert.ok(tris(far) < 400, `${form}: ${tris(far)} triangles far`);
    // Every card's corners lie on its square of the atlas.
    const uv = near.leafCard.uv;
    for (let i = 0; i < uv.length; i++) assert.ok(uv[i] >= 0 && uv[i] <= 1);
    // Upright: nothing far under the ground, the crown a tile or so up.
    let top = -Infinity, bottom = Infinity;
    for (let i = 1; i < near.leafCard.pos.length; i += 3) { top = Math.max(top, near.leafCard.pos[i]); bottom = Math.min(bottom, near.leafCard.pos[i]); }
    assert.ok(top > 1 && top < 1.8 && bottom > 0.2, `${form}: leaves from ${bottom} to ${top}`);
  }
});

test('a spruce is a trunk and whorls of boughs set with shoots of needles, standing on the ground', () => {
  for (let seed = 0; seed < 4; seed++) {
    const p = parts(spruce, { hi: true, seed }), far = parts(spruce, { hi: false, seed });
    assert.ok(p.needleCard.count / 3 > 2000 && p.bark.count > 0, `seed ${seed}`);
    assert.ok(far.needleCard.count / 3 < 400, `seed ${seed}: far ${far.needleCard.count / 3}`);
    for (const v of [...p.needleCard.pos, ...p.bark.pos]) assert.ok(Number.isFinite(v), `seed ${seed}`);
    let bottom = Infinity, top = -Infinity;
    for (let i = 1; i < p.needleCard.pos.length; i += 3) { bottom = Math.min(bottom, p.needleCard.pos[i]); top = Math.max(top, p.needleCard.pos[i]); }
    assert.ok(bottom > -0.1 && top > 1.5 && top < 1.7, `seed ${seed}: needles from ${bottom} to ${top}`);
  }
});

test('the foliage atlas is leaves on a clear ground, colored right to its edge', () => {
  for (const kind of ['broad', 'needle']) {
    const a = paintFoliage({ kind, size: 256 });
    const c = coverOf(a);
    assert.ok(c > 0.2 && c < 0.75, `${kind}: ${c}`);
    // No clear pixel is black: the mips keep the leaves' color.
    for (let i = 0; i < a.data.length; i += 4) if (!a.data[i + 3]) assert.ok(a.data[i] + a.data[i + 1] + a.data[i + 2] > 60);
  }
});

test("a tree's limbs end in its leaves: no bare branch out of the crown", () => {
  // Every bit of wood up in the crown has leaves at least as far out as it, its way and at its height.
  for (const form of ['oak', 'maple', 'elm', 'birch']) for (const hi of [true, false]) {
    let bare = 0, all = 0;
    for (let s = 0; s < 3; s++) {
      const p = parts(leafy, { form, hi, seed: s }), L = p.leafCard.pos, B = p.bark.pos;
      for (let i = 0; i < B.length; i += 3) {
        const x = B[i], y = B[i + 1], z = B[i + 2], r = Math.hypot(x, z);
        if (y < 0.6) continue;
        all++;
        let covered = false;
        for (let j = 0; j < L.length && !covered; j += 3) {
          const lr = Math.hypot(L[j], L[j + 2]);
          if (Math.abs(L[j + 1] - y) > 0.12 || lr < r) continue;
          covered = r < 0.03 || (L[j] * x + L[j + 2] * z) / (lr * r) > 0.8;
        }
        if (!covered) bare++;
      }
    }
    assert.ok(bare / all < 0.01, `${form} ${hi ? 'near' : 'far'}: ${(100 * bare / all).toFixed(1)}% of the upper wood bare`);
  }
});
