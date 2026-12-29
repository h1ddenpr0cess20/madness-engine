import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from '../src/gfx/index.js';
import { createHuman, GARMENTS } from '../src/people/human.js';
import { foldPixels } from '../src/people/human/textures.js';

test('lashes follow each eyelid, not the eye under it nor the other eye', () => {
  for (const sex of ['male', 'female']) {
    const human = createHuman(GFX, { sex, detail: 0.5, hair: null, brows: null, glasses: null, outfit: [] });
    const { geometry, material } = human.body;
    const group = geometry.groups.find((g) => material[g.materialIndex].name === 'human lashes');
    assert.ok(group?.count > 0);
    const ids = new Set(geometry.index.array.slice(group.start, group.start + group.count));
    function sample(face) {
      human.face({ auto: false, ...face });
      const p = geometry.attributes.position.array;
      return [...ids].map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
    }
    const open = sample({ blink: 0 });
    assert.deepEqual(sample({ look: [0.35, 0] }), open, 'a look to the side moves no lash');
    // Looking down, the upper lids go down after the eyes, though nothing like as far as in a blink.
    const down = sample({ look: [0, -0.2] }), low = Math.max(...open.map(([, y], i) => y - down[i][1]));
    assert.ok(low > 0.0004 && low < 0.003, `${low}`);
    sample({ look: [0, 0] });
    const wink = sample({ blinkL: 1 });
    const drop = open.map(([x, y], i) => x > 0 ? y - wink[i][1] : 0);
    assert.ok(Math.max(...drop) > 0.006);
    assert.ok(Math.min(...drop) < -0.001);
    open.forEach((p, i) => { if (p[0] < 0) assert.deepEqual(wink[i], p); });
  }
});

test('the outer faces of both zipper tracks face the camera from the front', () => {
  for (const name of ['jacket', 'jacketZipped']) {
    const hardware = GARMENTS[name].build(1).find((p) => p.material === 'metal');
    const { pos, idx } = hardware;
    let area = 0, front = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const a = 3 * idx[i], b = 3 * idx[i + 1], c = 3 * idx[i + 2];
      const z = (pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[c] - pos[a]) * (pos[b + 1] - pos[a + 1]);
      area += Math.abs(z);
      front += Math.max(z, 0);
    }
    assert.ok(front > area * 0.9, name);
  }
});

test('garment relief has ridges and valleys, with bounded roughness and no transparent texels', () => {
  const pixels = foldPixels(256);
  let low = 255, high = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    low = Math.min(low, pixels[i]);
    high = Math.max(high, pixels[i]);
    assert.ok(pixels[i + 1] > 90 && pixels[i + 1] < 170);
    assert.equal(pixels[i + 3], 255);
  }
  assert.ok(low < 100 && high > 160);
});

test('walking clearance is repeatable and releases when the character stands still', () => {
  for (const sex of ['male', 'female']) {
    const human = createHuman(GFX, { sex, detail: 0.5, hair: null, glasses: null, brows: null });
    const jacket = human.garment('jacket').geometry;
    const positions = (clip, t) => {
      human.pose({ clip, t, time: t });
      return jacket.attributes.position.array.slice();
    };
    const rest = positions('idle', 0);
    const step = positions('walk', 0.23);
    assert.notDeepEqual(step, rest);
    assert.deepEqual(positions('walk', 0.23), step);
    assert.deepEqual(positions('idle', 0), rest);
  }
});

test('default cuts cover the front and temples without painting the forehead', async () => {
  const { HAIRSTYLES } = await import('../src/people/human/hair.js');
  for (const style of [HAIRSTYLES.long, HAIRSTYLES.sidePart]) {
    for (const angle of [-0.85, -0.45, 0, 0.45, 0.85]) {
      const point = (y) => [0.066 * Math.sin(angle), y, 0.045 + 0.066 * Math.cos(angle)];
      assert.ok(style.cover(point(1.729)) > 0.65, style.name);
      assert.equal(style.cover(point(1.695)), 0);
    }
  }
});

test('the side part leaves the upper ear clear on both sides', async () => {
  const { hairPaint, buildHair } = await import('../src/people/human/hair.js');
  const { pos } = buildHair('sidePart');
  for (const side of [-1, 1]) {
    assert.equal(hairPaint('sidePart', null, [side * 0.078, 1.662, 0.048], [side, 0, 0]).cover, 0);
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i] * side > 0.074 && Math.abs(pos[i + 2] - 0.045) < 0.009) {
        assert.ok(Math.abs(pos[i + 1] - 1.646) > 0.015);
      }
    }
  }
});
