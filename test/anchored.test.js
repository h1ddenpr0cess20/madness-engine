import test from 'node:test';
import assert from 'node:assert/strict';
import * as GFX from '../src/gfx/index.js';
import { createShonen } from '../src/people/shonen.js';
import { createSketch } from '../src/sketch.js';

const ball = (material) => new GFX.Mesh(new GFX.SphereGeometry(1, 8, 6), material);

test('an anchored sketch lays its paper on what it draws, and a plain one on the screen', () => {
  for (const anchored of [false, true]) {
    const sketch = createSketch(GFX, { anchored }), mesh = ball(new GFX.MeshStandardMaterial());
    sketch.add(mesh, { lines: false });
    for (const source of [mesh.material.glsl.fragment, mesh.material.wgsl]) {
      assert.equal(source.includes('pageOn('), anchored);
      assert.equal(source.includes('* paperGrain(px)'), !anchored);
    }
    assert.equal(mesh.material.vertexColors, false);
  }
});

test('a material with a place at rest is drawn by it, and one with colors of its own is not', () => {
  const { look } = createSketch(GFX, { anchored: true }), cloth = new GFX.MeshStandardMaterial(), burst = new GFX.MeshStandardMaterial({ vertexColors: true });
  const there = look.sketch(cloth, { rest: true });
  assert.ok(there.glsl.vertex.includes('vAt = color') && there.wgsl.includes('out.vAt = color') && there.vertexColors);
  assert.equal(look.sketch(cloth, { rest: true }), there);
  assert.ok(look.sketch(burst, { rest: true }).glsl.vertex.includes('vAt = position'));
});

test('an anchored figure carries where each point of him is at rest, and keeps it however he is posed', () => {
  const hero = createShonen(GFX, { drawing: 'pencil', anchored: true }), body = hero.parts.find((p) => p.name === 'body');
  const { color, position } = body.mesh.geometry.attributes, was = color.array.slice();
  hero.pose({ clip: 'idle', t: 0.4, time: 0.4, shift: [0, -0.3, 0] });
  assert.deepEqual(color.array, was);
  assert.notDeepEqual(position.array, was);
  assert.ok(body.mesh.material.vertexColors);
  assert.equal(createShonen(GFX, { drawing: 'pencil' }).parts[0].mesh.geometry.attributes.color, undefined);
});
