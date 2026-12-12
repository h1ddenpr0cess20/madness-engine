import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from '../src/gfx/index.js';
import { createHuman } from '../src/people/human.js';
import { caster } from '../src/people/human/kit.js';
import { garmentsFor } from '../src/people/human/outfits.js';

function dress(sex, names, detail) {
  const garments = garmentsFor(sex);
  const parts = {};
  let under = null;
  for (const name of names) {
    parts[name] = garments[name].build(detail, { under, sex });
    for (const part of parts[name]) {
      assert.ok(part.pos.every(Number.isFinite), name);
      assert.ok(part.idx.every((i) => i >= 0 && i < part.count), name);
      assert.ok(garments[name].materials.includes(part.material), part.name);
      if (part.lift) under = part.lift.map((v, i) => Math.max(v, under?.[i] ?? 0));
    }
  }
  return parts;
}

test('the belt stays inside the suit and the coat hangs past it without a shelf', () => {
  for (const detail of [0.5, 1]) {
    const suit = dress('male', ['briefs', 'dressShirt', 'trousers', 'dressBelt', 'tie', 'blazer'], detail);
    const width = (part, low, high) => {
      let extent = 0;
      for (const [i, z] of part.zones.entries()) {
        if (z.on !== 'arm' && z.y >= low && z.y < high) extent = Math.max(extent, Math.abs(part.pos[3 * i]));
      }
      return extent;
    };
    const waist = width(suit.blazer[0], 0.97, 1.01);
    assert.ok(waist > width(suit.dressBelt[0], 0.96, 1.02));
    assert.ok(waist < width(suit.blazer[0], 0.86, 0.92));
    assert.ok(waist < 0.21);
    assert.ok(suit.blazer.some((p) => p.name === 'lapels'));
    assert.ok(suit.blazer.every((p) => p.name !== 'zip tapes'));
    const buttons = suit.dressShirt.flatMap((p) => p.zones).filter((z) => z.on === 'button' && z.y > 1.035);
    assert.ok(buttons.length > 0 && buttons.every(garmentsFor('male').tie.covers));
  }
});

test('gi tails form a continuous back hem above the pants without a center spike', () => {
  for (const sex of ['male', 'female']) {
    const gi = dress(sex, ['briefs', 'giPants', 'giTop', 'belt'], 1);
    const back = gi.giTop[0].zones.filter((z) => z.y < 0.93 && z.z < 0 && Math.abs(z.sx) < 0.06);
    assert.ok(back.length > 10);
    assert.ok(back.every((z) => z.y >= 0.864 && z.z < -0.085), sex);
    assert.ok(gi.giTop.every((p) => p.name !== 'zip tapes'));
  }
});

test('every hat closes at a single crown point and all trim follows the head', () => {
  for (const name of ['fedora', 'cowboy', 'topHat', 'cap', 'beanie']) {
    const parts = garmentsFor('male')[name].build(1);
    const { pos, uv } = parts[0];
    for (let i = 1; uv[2 * i + 1] === 0; i++) {
      for (let a = 0; a < 3; a++) assert.ok(Math.abs(pos[a] - pos[3 * i + a]) < 1e-7, name);
    }
    assert.ok(parts.every((p) => p.weights.every((w) => w.head === 1)));
  }
});

test('the tank tucks into either skirt and returns to full length over shorts', () => {
  const { tank } = garmentsFor('female');
  const hem = (layers) => {
    const [part] = tank.build(0.5, { layers });
    return part.zones.reduce((low, z) => Math.min(low, z.y), Infinity);
  };
  for (const skirt of ['skirt', 'miniSkirt']) assert.ok(hem([skirt]) > 0.95);
  assert.ok(hem(['shorts']) < 0.91);
});

test('full length pants preserve the rolled boot collar above the ankle', () => {
  for (const sex of ['male', 'female']) {
    const outfit = garmentsFor(sex);
    for (const pants of ['jeans', 'trousers']) {
      const upper = outfit.boots.build(0.5)[0];
      const shaft = upper.zones.filter((z) => z.y > 0.12);
      assert.ok(shaft.length > 0 && shaft.every((z) => !outfit[pants].covers(z)));
      const hem = (layers) => outfit[pants].build(0.5, { sex, layers })[0].zones.reduce((lo, z) => Math.min(lo, z.y), Infinity);
      assert.ok(hem(['boots']) > 0.1);
      assert.ok(hem(['sneakers']) < 0.08);
    }
  }
});

test('the skirt covers both sides of the seat through a stride', () => {
  const human = createHuman(GFX, {
    sex: 'female', hair: null, glasses: null,
    outfit: ['bra', 'briefs', 'socks', 'tank', 'skirt', 'denimJacket', 'sneakers'],
  });
  for (const t of [0, 0.23, 0.48, 0.73]) {
    human.pose({ clip: 'walk', t, time: t });
    const g = human.garment('skirt').geometry, pos = g.attributes.position.array;
    const cast = caster({ pos, idx: g.index.array, weights: new Array(pos.length / 3).fill({ hips: 1 }) });
    let checked = 0;
    for (const { geometry } of [human.garment('briefs'), human.body]) {
      const p = geometry.attributes.position.array;
      for (const v of new Set(geometry.index.array)) {
        const [x, y, z] = p.subarray(v * 3, v * 3 + 3);
        if (z > 0 || Math.abs(x) > 0.16 || y < 0.701 || y > 0.913) continue;
        const hit = cast([x, y, -0.6], [0, 0, 1], 0.6);
        assert.ok(hit && hit.p[2] < z, `seat outside skirt at ${t}, vertex ${v}`);
        checked++;
      }
    }
    assert.ok(checked > 50);
  }
});
