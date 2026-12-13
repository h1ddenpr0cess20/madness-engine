import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createOcean } from '../src/ocean.js';
import { createRiver, riverOf, RIVERS } from '../src/river.js';

test('the banks laid again further on lie where they did, near and far', () => {
  const river = createRiver(GFX, new GFX.Scene(), { width: 20, snake: 1 });
  // Each row of the bank, by where it meets the water, and the ground along it.
  const lay = (x) => {
    river.place(x);
    const pos = river.banks[0].geometry.attributes.position.array, rows = new Map();
    for (let k = 0; k < pos.length; k += 23 * 3) {
      rows.set(`${pos[k].toFixed(1)},${pos[k + 2].toFixed(1)}`, Array.from({ length: 23 }, (_, j) => pos[k + j * 3 + 1]));
    }
    return rows;
  };
  const here = lay(0), on = lay(30);
  let shared = 0, far = 0;
  for (const [at, ground] of on) {
    if (Math.abs(Number(at.split(',')[0]) - 30) < 100) continue;
    far++;
    if (!here.has(at)) continue;
    shared++;
    here.get(at).forEach((y, j) => assert.ok(Math.abs(y - ground[j]) < 1e-3, `the ground at ${at} moved`));
  }
  // Away from the float, the rows are the ones that were there before.
  assert.ok(shared >= far * 0.95, `${shared} of ${far} rows stayed put`);
});

test('a float past the bank is put back, and bounced only if it was going into the bank', () => {
  const river = createRiver(GFX, new GFX.Scene(), { width: 20, snake: 0 });
  const out = { x: 0, z: 15, vx: 0, vz: 2, r: 1 };
  river.keep(out);
  assert.equal(out.z, 9);
  assert.ok(Math.abs(out.vz + 0.8) < 1e-9, 'bounced back');
  // The river narrowed under it: it is already coming back, and keeps coming.
  const back = { x: 0, z: 15, vx: 0, vz: -2, r: 1 };
  river.keep(back);
  assert.equal(back.z, 9);
  assert.equal(back.vz, -2);
});

test('both banks meet still water on the collision boundary, including on bends', () => {
  const river = createRiver(GFX, new GFX.Scene(), riverOf(RIVERS.rapids));
  river.place(60);
  for (const [i, bank] of river.banks.entries()) {
    const position = bank.geometry.attributes.position.array;
    let crossings = 0;
    for (let k = 0; k < position.length; k += 3) {
      if (position[k + 1] !== 0) continue;
      const edge = river.middle(position[k]) + (i ? 1 : -1) * river.width / 2;
      assert.ok(Math.abs(position[k + 2] - edge) < 1e-5);
      crossings++;
    }
    assert.ok(crossings > 100);
  }
});

test('bouncing on a bend preserves tangential speed and reverses only the outgoing normal', () => {
  const river = createRiver(GFX, new GFX.Scene(), { width: 20, snake: 1 });
  const body = { x: 0, z: 11, vx: -4, vz: -1 };
  river.keep(body);
  assert.equal(body.z, 10);
  assert.ok(Math.abs(body.vx + 0.5 * body.vz + 4.5) < 1e-9);
  assert.ok(Math.abs(body.vz - 0.5 * body.vx + 0.4) < 1e-9);
  const inward = { x: 0, z: 11, vx: 4, vz: 1 };
  river.keep(inward);
  assert.deepEqual([inward.vx, inward.vz], [4, 1]);
});

test('linked water follows live channel edits and the current at the last placement', () => {
  const preset = riverOf(RIVERS.stream);
  const river = createRiver(GFX, new GFX.Scene(), preset);
  const ocean = createOcean(GFX, { sea: preset.sea, river, rings: 10, segments: 16 });
  const camera = new GFX.PerspectiveCamera(45, 1, 0.1, 500);
  for (const x of [0, 1, 190]) {
    river.place(x);
    ocean.update(0.25);
    assert.deepEqual(ocean.sea.current, river.water(x, river.middle(x)));
    ocean.dome.onBeforeRender(null, null, camera);
    const channel = ocean.water.material.uniforms.uRiver.value;
    assert.equal(channel.x, river.width / 2);
    assert.ok(Math.abs(channel.y * Math.sin(x * channel.z) - river.middle(x)) < 1e-8);
    river.width += 1;
    river.snake *= 1.2;
    river.current *= 2;
  }
});

test('waves taper at the shore while the sampled normal follows the surface on both banks', () => {
  const preset = riverOf(RIVERS.rapids);
  const river = createRiver(GFX, new GFX.Scene(), preset);
  const settings = { sea: preset.sea, rings: 8, segments: 12 };
  const linked = createOcean(GFX, { ...settings, river }).sea;
  const open = createOcean(GFX, settings).sea;
  for (const x of [0, 65, 180]) {
    const center = river.middle(x);
    assert.deepEqual(linked.sample(x, center), open.sample(x, center));
    for (const side of [-1, 1]) {
      const edge = center + side * river.width / 2;
      const shore = linked.sample(x, edge);
      assert.ok(Math.abs(shore.height - open.sample(x, edge).height * 0.15) < 1e-5);
      const z = edge - side, h = 0.0001;
      const a = linked.displace(x, z);
      for (const b of [linked.displace(x + h, z), linked.displace(x, z + h)]) {
        const [nx, ny, nz] = a.normal;
        const along = (b.x - a.x) * nx + (b.y - a.y) * ny + (b.z - a.z) * nz;
        assert.ok(Math.abs(along / h) < 0.001);
      }
    }
  }
});
