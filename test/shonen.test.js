import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createShonen, decodePart, irisTexels, SHONEN_HANDS, SHONEN_PALETTE } from '../src/people/shonen.js';
import { BONES, BOUNDS, PARTS } from '../src/people/shonen/data.js';

const heightOf = (hero) => {
  let lo = Infinity, hi = -Infinity;
  for (const p of hero.parts) {
    const a = p.position.array;
    for (let i = 1; i < a.length; i += 3) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); }
  }
  return { lo, hi };
};

test('his parts decode whole: every triangle in range, every normal a unit, every vertex\'s weights summing to one', () => {
  assert.ok(PARTS.length >= 20, `${PARTS.length} parts`);
  for (const part of PARTS) {
    const d = decodePart(part);
    assert.equal(d.position.length, part.count * 3, part.name);
    assert.equal(d.skinWeight.length, part.count * 4, part.name);
    assert.ok(d.index.length % 3 === 0 && d.index.length > 0, part.name);
    for (const i of d.index) assert.ok(i < part.count, `${part.name}: index ${i} past ${part.count}`);
    for (let v = 0; v < part.count; v++) {
      const n = Math.hypot(d.normal[v * 3], d.normal[v * 3 + 1], d.normal[v * 3 + 2]);
      assert.ok(Math.abs(n - 1) < 1e-3, `${part.name}: normal ${v}`);
      const w = d.skinWeight[v * 4] + d.skinWeight[v * 4 + 1] + d.skinWeight[v * 4 + 2] + d.skinWeight[v * 4 + 3];
      assert.ok(Math.abs(w - 1) < 1e-6, `${part.name}: weights ${v} sum to ${w}`);
      for (let k = 0; k < 4; k++) assert.ok(d.skinIndex[v * 4 + k] < BONES.length, `${part.name}: bone`);
    }
    for (let i = 0; i < d.position.length; i++) {
      const a = i % 3;
      assert.ok(d.position[i] >= BOUNDS[0][a] - 1e-6 && d.position[i] <= BOUNDS[1][a] + 1e-6, part.name);
    }
  }
});

test('every closed part faces out: its outermost points, all round, have normals pointing away', () => {
  // (The game draws only front faces, shades by these normals and pushes the ink out along them: a part turned
  // inside out draws in its shadow tone, with no line round it. The lashes and brows are strips on the skin.)
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dirs = Array.from({ length: 160 }, () => {
    const z = 2 * rand() - 1, a = 2 * Math.PI * rand(), r = Math.sqrt(1 - z * z);
    return [r * Math.cos(a), r * Math.sin(a), z];
  });
  for (const p of PARTS) {
    if (/^(lash|brow)/.test(p.name)) continue;
    const { position: P, normal: N } = decodePart(p);
    let out = 0;
    for (const d of dirs) {
      let best = -Infinity, at = 0;
      for (let i = 0; i < P.length; i += 3) {
        const s = P[i] * d[0] + P[i + 1] * d[1] + P[i + 2] * d[2];
        if (s > best) { best = s; at = i; }
      }
      if (N[at] * d[0] + N[at + 1] * d[1] + N[at + 2] * d[2] > 0) out++;
    }
    assert.ok(out / dirs.length > 0.9, `${p.name}: only ${Math.round((100 * out) / dirs.length)}% of its outermost points face out`);
  }
});

test('he stands on the ground, about 1.7 m tall with his hair, facing +z', () => {
  const hero = createShonen(GFX);
  const { lo, hi } = heightOf(hero);
  assert.ok(Math.abs(lo) < 0.03, `his soles at ${lo}`);
  assert.ok(hi > 1.66 && hi < 1.85, `the top of his hair at ${hi}`);
  // His nose (the skin's farthest point forward at its height) toward +z.
  const body = hero.parts.find((p) => p.name === 'body').position.array;
  let front = -Infinity, back = Infinity;
  for (let i = 0; i < body.length; i += 3) {
    if (Math.abs(body[i + 1] - 1.50) > 0.01) continue;
    front = Math.max(front, body[i + 2]);
    back = Math.min(back, body[i + 2]);
  }
  assert.ok(front > 0.07 && front > -back, `the face forward: ${front} against the back of his head ${back}`);
});

test('he plays the human\'s clips on the human\'s bones, and crossfades between them', () => {
  const hero = createShonen(GFX);
  assert.equal(hero.skeleton.names.length, BONES.length);
  for (const name of ['hips', 'head', 'handL', 'handR', 'index1L', 'thumb3R', 'toesL']) assert.ok(hero.skeleton.names.includes(name), name);
  const rest = Float32Array.from(hero.parts[0].position.array);
  for (const clip of ['idle', 'walk', 'run', 'attack', 'stance', 'dance', 'bow', 'jump', 'ko']) {
    hero.pose({ clip, t: 0.4, time: 0.4 });
    for (const p of hero.parts) for (const x of p.position.array) assert.ok(Number.isFinite(x), `${clip}: ${p.name}`);
  }
  hero.pose({ clip: 'walk', t: 0.3, time: 0.3 });
  const moved = hero.parts[0].position.array.some((x, i) => Math.abs(x - rest[i]) > 0.01);
  assert.ok(moved, 'walking moves him');
  hero.pose({ clip: 'run', t: 0.2, time: 0.2, from: { clip: 'walk', t: 0.3, time: 0.3 }, mix: 0.5 });
});

test('his hands close into fists to fight, and open or ease as asked', () => {
  const hero = createShonen(GFX);
  const tip = () => {
    hero.skeleton.compute();
    return hero.skeleton.matrices.slice(hero.skeleton.index.get('middle3L') * 12, hero.skeleton.index.get('middle3L') * 12 + 12);
  };
  hero.setStyle({ hands: 'open' });
  hero.pose({ clip: 'idle', t: 0, time: 0 });
  const open = tip();
  hero.setStyle({ hands: 'fist' });
  hero.pose({ clip: 'idle', t: 0, time: 0 });
  const fist = tip();
  assert.ok(Math.abs(open[0] - fist[0]) + Math.abs(open[5] - fist[5]) + Math.abs(open[10] - fist[10]) > 0.5, 'the finger turns');
  assert.deepEqual(Object.keys(SHONEN_HANDS), ['relaxed', 'fist', 'open']);
});

test('he is cel-shaded and inked: two tones on every surface, an ink shell round all but his eyes and mouth', () => {
  const hero = createShonen(GFX);
  for (const p of hero.parts) {
    const m = p.mesh.material;
    if (m.type === 'MeshStandardMaterial' || m.isMeshStandardMaterial) assert.equal(m.toon, true, p.name);
  }
  const inked = hero.parts.filter((p) => p.line).map((p) => p.name);
  for (const name of ['body', 'hair', 'gi', 'pants']) assert.ok(inked.includes(name), name);
  for (const name of ['eyeL', 'eyeR', 'teethUp', 'tongue', 'browL']) assert.ok(!inked.includes(name), name);
  const body = hero.parts.find((p) => p.name === 'body');
  assert.equal(body.line.mesh.material.side, GFX.BackSide);
  // The shell stands out of the skin by its width.
  const P = body.position.array, L = body.line.position.array, N = body.normal.array;
  const out = (L[0] - P[0]) * N[0] + (L[1] - P[1]) * N[1] + (L[2] - P[2]) * N[2];
  assert.ok(Math.abs(out - body.line.width) < 1e-6);
  hero.setInk(0);
  assert.equal(body.line.mesh.visible, false);
  hero.setInk(1.5);
  assert.ok(Math.abs(body.line.width - 1.5 * body.line.base) < 1e-9);
  assert.ok(SHONEN_PALETTE.hair.lit[2] > SHONEN_PALETTE.hair.lit[0], 'black hair with a blue cast');
});

test('his eyes are amber round a dark pupil, in the white', () => {
  const { data, width } = irisTexels(64);
  const at = (u, v) => { const x = Math.floor(u * width), y = Math.floor((1 - v) * width); return Array.from(data.slice((y * width + x) * 4, (y * width + x) * 4 + 3)); };
  const [r, g, b] = at(0.5, 0.36);
  assert.ok(r > g && g > b && r > 150, `amber iris: ${[r, g, b]}`);
  assert.ok(at(0.5, 0.5).every((c) => c < 40), 'a dark pupil');
  assert.ok(at(0.05, 0.5).every((c) => c > 200), 'white round it');
});
