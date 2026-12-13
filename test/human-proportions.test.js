import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from '../src/gfx/index.js';
import { BUILDS, createHuman, GARMENTS, customizationFor } from '../src/people/index.js';
import { shapeFor } from '../src/people/human/shape.js';
import { bones } from '../src/people/human/skeleton.js';

test('height preserves shoulder span relative to stature and keeps the arm axes aligned', () => {
  for (const sex of ['male', 'female']) for (const build of ['slim', 'athletic', 'heavy']) {
    const shape = (height) => shapeFor({ sex, build, height, shoulders: 0.15 });
    const base = shape(0);
    for (const height of [-1, 1]) {
      const next = shape(height);
      assert.ok(Math.abs(next.height - base.height - height * 0.12) < 1e-6);
      for (const [name, , rest] of bones(sex)) {
        if (!/^(arm|fore|clavicle|hand)[LR]$/.test(name)) continue;
        for (const [i, x] of rest.entries()) {
          const expected = (x + base.pivots[name][i]) * next.height / base.height;
          assert.ok(Math.abs(x + next.pivots[name][i] - expected) < 1e-6, name);
        }
      }
    }
  }
});

test('garment fronts have a smooth rise without a second mound over the base layer', () => {
  for (const detail of [0.7, 1]) {
    for (const [name, limit] of Object.entries({ briefs: 0.125, jeans: 0.135, shorts: 0.135, trousers: 0.135, tshirt: 0.155 })) {
      const { pos } = GARMENTS[name].build(detail, { sex: 'male' })[0];
      let front = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        if (Math.abs(pos[i]) < 0.03 && pos[i + 1] > 0.84 && pos[i + 1] < 0.95) front = Math.max(front, pos[i + 2]);
      }
      assert.ok(front > 0.1 && front < limit, `${name} at detail ${detail}: ${front}`);
    }
  }
});

test('resizing clothed bodies keeps the rest fit through short, tall and reset', () => {
  for (const [sex, build] of [['male', 'heavy'], ['female', 'slim']]) {
    const outfit = ['briefs', 'trousers', 'giTop', 'belt'];
    const body = createHuman(GFX, { sex, detail: 0.7, features: { build }, outfit });
    const pose = () => body.pose({ clip: 'idle', time: 0, t: 0 });
    pose();
    const height = body.height;
    const coords = (name) => body.garment(name).geometry.attributes.position.array;
    const rest = outfit.map((name) => coords(name).slice());
    for (const value of [-1, 1, 0]) {
      body.customize({ height: value });
      pose();
      for (const [index, name] of outfit.entries()) {
        const current = coords(name);
        let worst = 0;
        for (let i = 0; i < current.length; i++) worst = Math.max(worst, Math.abs(current[i] - rest[index][i] * body.height / height));
        assert.ok(worst < 0.003, `${sex} ${name} at height ${value}: ${worst}`);
      }
    }
  }
});

test('torso length lifts the entire arm, and shoulder width only changes lateral position', () => {
  for (const sex of ['male', 'female']) for (const value of [-1, 1]) {
    const torso = shapeFor({ sex, torsoLength: value });
    const wide = shapeFor({ sex, shoulders: value });
    for (const side of ['L', 'R']) for (const joint of ['arm', 'fore', 'hand']) {
      const key = joint + side;
      assert.deepEqual(torso.pivots[key], [0, value * 0.055, 0]);
      assert.deepEqual(wide.pivots[key], [value * (side === 'L' ? 0.018 : -0.018), 0, 0]);
    }
  }
});

test('all creator morphs resolve to finite geometry at their endpoints', () => {
  for (const sex of ['male', 'female']) {
    for (const { slots } of customizationFor(sex)) for (const slot of slots) {
      if (!slot.shape) continue;
      const values = slot.type === 'range' ? [slot.min, slot.max] : slot.options;
      for (const value of values) {
        if (value === slot.default) continue;
        const shape = shapeFor({ sex, [slot.key]: value });
        const label = [sex, slot.key, value].join(' ');
        assert.ok(shape && shape.delta.every(Number.isFinite), label);
        assert.ok(shape.mass > 0 && shape.height > 0, label);
      }
    }
  }
});

test('belts keep their width, closure and rigid fastenings through movement and refitting', () => {
  const detail = 0.7, row = Math.round(72 + 48 * detail) + 1;
  for (const [sex, name, top] of [['female', 'belt', 'giTop'], ['male', 'dressBelt', 'dressShirt']]) {
    const body = createHuman(GFX, { sex, detail, outfit: ['briefs', 'trousers', top, name] });
    const points = () => body.garment(name).geometry.attributes.position.array;
    const distance = (a, b) => {
      const p = points();
      return Math.hypot(...[0, 1, 2].map(i => p[3 * a + i] - p[3 * b + i]));
    };
    const trim = 8 * row, width = distance(trim + 68, trim + 76);
    assert.ok(width > 0.04);
    for (const build of ['heavy', 'slim', 'stocky']) {
      // Offset the stocky preset’s shorter stature to isolate waist deformation.
      body.customize({ build, height: -(BUILDS[build].height ?? 0), waist: build === 'heavy' ? 0.8 : -0.3 });
      for (const clip of ['idle', 'walk', 'run']) {
        body.pose({ clip, time: 0.31, t: 0.31 });
        assert.ok(points().every(Number.isFinite));
        assert.ok(Math.abs(distance(trim + 68, trim + 76) - width) < 0.0001, name + ' ' + build);
        for (let j = 0; j < 8; j++) assert.ok(distance(j * row, (j + 1) * row - 1) < 0.0001);
        for (let k = 0; k < row; k++) {
          const span = distance(k, k + row);
          assert.ok(span > 0.032 && span < 0.043, [name, build, clip, span].join(' '));
        }
      }
    }
    const original = points().slice();
    body.remove(top);
    body.wear(top);
    assert.deepEqual(points(), original);
  }
});
