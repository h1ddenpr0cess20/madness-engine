import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { moduleSource } from '../src/gfx/shaders/wgsl.js';
import { createClaudecaster } from '../src/instruments/index.js';
import { SHONEN_DRAWINGS, createShonen } from '../src/people/shonen.js';
import * as ANGST from '../src/people/shonen/angst_male.js';

const ATTRIBUTES = new Set(['binding', 'builtin', 'fragment', 'group', 'interpolate', 'location', 'vertex']);

/** What a WebGPU browser would refuse, or what was plainly lost, in `source`, as far as can be told without one. (One shader it refuses loses the whole frame.) */
function wrongWith(source) {
  const code = source.replace(/\/\/.*$/gm, ''), wrong = [];
  for (const [, name] of code.matchAll(/@(\w*)/g)) if (!ATTRIBUTES.has(name)) wrong.push(`@${name}`);
  for (const [open, close] of ['{}', '()', '[]']) if (code.split(open).length !== code.split(close).length) wrong.push(`${open} and ${close} do not match`);
  if (/[^}\s]\s*else\b/.test(code)) wrong.push('an else with no if');
  for (const [call, a, b] of code.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) if (+a >= +b) wrong.push(`${call} …): its edges run down`);
  // (How far a surface is turned to the lamp is worked out for all of them, and an eye or a line has no need of it.)
  for (const [, name] of code.matchAll(/\b(?:let|var)\s+(\w+)\s*=/g)) if (name !== 'ndl' && code.match(new RegExp(`\\b${name}\\b`, 'g')).length < 2) wrong.push(`${name} is worked out and not used`);
  return wrong;
}

test('what the check of the shaders catches', () => {
  assert.deepEqual(wrongWith('fn f() -> f32 { let a = 1.0; return a; }'), []);
  for (const bad of ['@ fn f() {}', 'fn f() {', 'fn f() { a = 1.0; else if (b) { } }', 'fn f() { return smoothstep(0.2, 0.1, x); }', 'fn f() { let a = 1.0; }']) assert.equal(wrongWith(bad).length, 1, bad);
});

for (const drawing of SHONEN_DRAWINGS.filter((d) => d !== 'cel')) {
  test(`${drawing}: every shader on him and on what he holds is one WebGPU can take`, () => {
    const hero = createShonen(GFX, { figure: ANGST }), seen = new Set();
    hero.customize({ piercings: { browL: 'barbell' }, tattoos: { forearmL: 'text' } });
    hero.putOn(createClaudecaster(GFX));
    hero.setDrawing(drawing);
    hero.group.traverse(({ material: m }) => {
      if (!m?.isShaderMaterial || seen.has(m)) return;
      seen.add(m);
      assert.deepEqual(wrongWith(moduleSource({ kind: 'custom', output: 'srgb', material: m.id, vertexColors: m.vertexColors }, m)), [], m.name);
    });
    assert.ok(seen.size > 8, `${seen.size} shaders`);
  });
}
