import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { bake } from '../src/models/model.js';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '../src');
const KINDS = ['props', 'heroes', 'textures'];
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = KINDS.flatMap((k) => walk(join(src, k))).map((f) => relative(src, f));

test('the library is laid out by what things are, and no game has a folder of its own', () => {
  for (const kind of KINDS) {
    for (const entry of readdirSync(join(src, kind))) {
      assert.ok(!/^(madness|dungeon-roller|catroller|rocknroller(-ii|-iii)?|metroll|metrlol|petroll|shared)$/.test(entry), `${kind}/${entry}`);
    }
  }
});

test('every file in the library loads', async () => {
  for (const f of files) await import(pathToFileURL(join(src, f)));
  assert.ok(files.length > 100, `${files.length} files`);
});

/** An even spread through a list: its first, its last and `n` between. */
const spread = (list, n = 6) => [...new Set(Array.from({ length: n + 2 }, (_, i) => list[Math.round((i * (list.length - 1)) / (n + 1))]))];

const bakes = (name, def) => {
  const m = bake(def, { detail: 0.25 });
  assert.ok(m.count > 50, `${name}: ${m.count} vertices`);
  for (let v = 0; v < Math.min(m.count, 200); v++) {
    let w = 0;
    for (let i = 0; i < 4; i++) w += m.skinWeight[v * 4 + i];
    assert.ok(Math.abs(w - 1) < 1e-4, `${name}: vertex ${v} weighs ${w}`);
  }
};

test('the catalog lists every sculpted prop by name, and they bake', async () => {
  const { PROPS } = await import('../src/props/index.js');
  assert.ok(Object.keys(PROPS).length >= 40, `${Object.keys(PROPS).length} props`);
  for (const name of ['chair', 'podium', 'cafebooth']) assert.ok(PROPS[name], name);
  for (const name of spread(Object.keys(PROPS), 4)) bakes(name, PROPS[name]);
});

test('the rolling games\' assets are the classics\', and nothing here reaches for them', () => {
  for (const gone of ['characters', 'moods', 'venue', 'scenery', 'music', 'buildings']) assert.ok(!existsSync(join(src, gone)), gone);
  // Blubber's are the classics' too: its pumpkins, harvest, sweets, graveyard and winter, the berry and its surfaces and bog.
  for (const gone of ['props/halloween', 'props/harvest', 'props/pumpkin', 'props/sweets', 'props/winter', 'heroes/blubber', 'textures/blubber', 'textures/bog']) assert.ok(!existsSync(join(src, `${gone}.js`)), gone);
  for (const f of walk(src).filter((f) => f.endsWith('.js'))) {
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /from '[^']*madness-classics/, relative(src, f));
    for (const [, spec] of text.matchAll(/^(?:import|export)[^'\n]* from '(\.[^']+)'/gm)) assert.ok(existsSync(join(dirname(f), spec)), `${relative(src, f)}: ${spec}`);
  }
});

test('every room and every sky is one painter under one name, so any can stand in for another', async () => {
  for (const [dir, name] of [['rooms', 'paintRoom'], ['skies', 'paintSky']]) {
    const painters = readdirSync(join(src, 'textures', dir));
    assert.ok(painters.length >= 2, dir);
    for (const f of painters) {
      const mod = await import(pathToFileURL(join(src, 'textures', dir, f)));
      assert.equal(typeof mod[name], 'function', `${dir}/${f}`);
    }
  }
});

test('the painters are the textures the games paint with', async () => {
  const painters = await import('../src/textures/painters.js');
  for (const name of ['canvas', 'texture', 'random', 'mix', 'tiled', 'concrete', 'planks', 'grass', 'cobble', 'marble', 'FLOORS']) assert.ok(name in painters, name);
});

test('everything is imported by name through the package, as a game imports it', async () => {
  const starter = readFileSync(join(here, '../examples/starter/src/main.js'), 'utf8');
  const readme = readFileSync(join(here, '../README.md'), 'utf8');
  const specs = new Set([...`${starter}\n${readme}`.matchAll(/from '(madness-engine\/[^']+)'/g)].map((m) => m[1]));
  assert.ok(specs.size > 12, `${specs.size} imports`);
  globalThis.GPUBufferUsage ??= {};
  globalThis.GPUTextureUsage ??= {};
  for (const spec of specs) await import(spec);
  const { PROPS } = await import('madness-engine/props');
  assert.ok(PROPS.chair);
});

test('two definitions under one name are baked apart', async () => {
  const { bake } = await import('../src/models/model.js');
  const one = { name: 'twin', cell: 0.02, bones: [['root', null, [0, 0, 0]]], materials: { skin: {} }, sculpt: (s) => s.sphere([0, 0.1, 0], 0.1) };
  const two = { ...one, sculpt: (s) => s.box([0, 0.1, 0], [0.2, 0.05, 0.05], 0.01) };
  const a = bake(one), b = bake(two);
  assert.notEqual(a, b);
  assert.notEqual(a.count, b.count);
});

test('skipping the shapes too far off to matter leaves the field as it was, everywhere near the surface', async () => {
  const { Sculpt } = await import('../src/models/sdf.js');
  const { PROPS } = await import('../src/props/index.js');
  for (const name of ['chair', 'podium']) {
    const def = PROPS[name];
    const s = new Sculpt();
    def.sculpt(s);
    const [lo, hi] = s.bounds(0.03);
    s.prepare(lo, hi, 0.07);
    const boxes = s.shapes.map((sh) => sh.box);
    // Every shape's box taken to be everywhere: nothing is skipped, so this is the field the long way.
    const everywhere = [[-1e9, -1e9, -1e9], [1e9, 1e9, 1e9]];
    let seed = 7;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    let checked = 0, worst = 0;
    for (let i = 0; i < 40000; i++) {
      const p = [lo[0] + rnd() * (hi[0] - lo[0]), lo[1] + rnd() * (hi[1] - lo[1]), lo[2] + rnd() * (hi[2] - lo[2])];
      s.shapes.forEach((sh) => { sh.box = everywhere; });
      const long = s.field(p);
      s.shapes.forEach((sh, k) => { sh.box = boxes[k]; });
      if (Math.abs(long) > 0.03) continue;
      checked++;
      worst = Math.max(worst, Math.abs(s.field(p) - long));
    }
    assert.ok(checked > 500, `${name}: ${checked} points near the surface`);
    assert.ok(worst < 1e-6, `${name}: the field is off by ${worst}`);
  }
});
