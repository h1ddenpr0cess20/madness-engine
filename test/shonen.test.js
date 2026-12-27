import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createShonen, decodePart, irisTexels, SHONEN_DRAWINGS, SHONEN_HANDS, SHONEN_PALETTE } from '../src/people/shonen.js';
import { moduleSource } from '../src/gfx/shaders/wgsl.js';
import { programSources } from '../src/gfx/shaders/glsl.js';
import { BONES, BOUNDS, FINGERS, PARTS } from '../src/people/shonen/data.js';
import * as HEROINE from '../src/people/shonen/heroine.js';
import * as MODEL_XX from '../src/people/shonen/model_xx.js';
import { createMadnessGiantSword, createMadnessSword } from '../src/weapons/index.js';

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
  assert.deepEqual(Object.keys(SHONEN_HANDS), ['relaxed', 'fist', 'open', 'flat', 'smoke']);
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
  const [r, g, b] = at(0.5, 0.30);
  assert.ok(r > g && g > b && r > 150, `amber iris: ${[r, g, b]}`);
  assert.ok(at(0.5, 0.5).every((c) => c < 40), 'a dark pupil');
  assert.ok(at(0.05, 0.5).every((c) => c > 200), 'white round it');
});

test('he (and she) holds a weapon in the fist, and one made for two hands in both in the guards made with both', () => {
  for (const figure of [undefined, HEROINE]) holds(figure, figure?.FINGERS ?? FINGERS);
});

function holds(figure, FINGERS) {
  const hero = createShonen(GFX, { figure });
  const sword = createMadnessGiantSword(GFX);
  hero.setStyle({ stance: 'kendo', attack: 'slash' });
  hero.hold(sword);
  assert.equal(hero.held('R'), sword);
  assert.ok(hero.group.children.includes(sword.group));
  const k = hero.skeleton, b = sword.gripBounds;
  // How far hand S's middle finger is from the grip's axis, and where along it (in the sword's own frame).
  const onGrip = (S) => {
    const e = sword.group.matrix.elements, o = [e[12], e[13], e[14]], y = [e[4], e[5], e[6]];
    const l = Math.hypot(...y), u = y.map((v) => v / l);
    const j = FINGERS.middle.joints[1], p = k.point(`middle1${S}`, S === 'L' ? j : [-j[0], j[1], j[2]]);
    const d = p.map((v, i) => v - o[i]), t = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
    return { off: Math.hypot(...d.map((v, i) => v - t * u[i])), at: t / l };
  };
  hero.pose({ clip: 'stance', t: 0.5, time: 1 });
  for (const S of ['R', 'L']) {
    const g = onGrip(S);
    assert.ok(g.off < 0.045, `${S} fist ${g.off.toFixed(3)} m off the grip`);
    assert.ok(g.at > b.bottom && g.at < b.top, `${S} fist at ${g.at.toFixed(3)}, the grip ${b.bottom.toFixed(3)}..${b.top.toFixed(3)}`);
  }
  assert.ok(onGrip('R').at > onGrip('L').at, 'the right hand over the left');
  // Kendo's middle guard: the blade straight out ahead of him, its point up.
  const e = sword.group.matrix.elements, l = Math.hypot(e[4], e[5], e[6]);
  assert.ok(e[6] / l > 0.6 && Math.abs(e[4] / l) < 0.15 && e[5] > 0, `blade along ${[e[4], e[5], e[6]].map((v) => (v / l).toFixed(2))}`);
  // In his empty-handed stance he holds it in the one hand.
  hero.setStyle({ stance: 'karate', attack: 'slash' });
  hero.pose({ clip: 'stance', t: 0.5, time: 1 });
  assert.ok(onGrip('R').off < 0.045 && onGrip('L').off > 0.1);
  hero.release();
  assert.equal(hero.held('R'), null);
  assert.ok(!hero.group.children.includes(sword.group));
  assert.throws(() => hero.hold(new GFX.Group()), /gripBounds/);
}

test('both arched eyelids close over a stationary iris', () => {
  const hero = createShonen(GFX);
  hero.pose({ clip: 'idle', t: 0, time: 0, expression: 'closed' });
  for (const name of ['eyeL', 'eyeR']) {
    const { data, mesh, shaped } = hero.parts.find((p) => p.name === name);
    const span = (values) => Math.max(...values) - Math.min(...values);
    const width = span(data.position.filter((_, i) => i % 3 === 0));
    const height = span(data.position.filter((_, i) => i % 3 === 1));
    assert.ok(height > width * 0.6 && height < width * 0.75, name);
    const scale = height / span(data.uv.filter((_, i) => i % 2 === 1));
    for (let v = 0; v < data.count; v++) {
      const dy = shaped.position[3 * v + 1] - data.position[3 * v + 1];
      const dv = mesh.geometry.attributes.uv.array[2 * v + 1] - data.uv[2 * v + 1];
      assert.ok(Math.abs(dy + dv * scale) < 0.00005, name);
    }
  }
});

test('face keys close over the iris, blend across clips and return exactly to the rest pose', () => {
  const hero = createShonen(GFX);
  const part = (name) => hero.parts.find((p) => p.name === name);
  const eye = part('eyeL'), mouth = part('mouth');
  function height(p) {
    let min = Infinity, max = -Infinity;
    for (let i = 1; i < p.position.array.length; i += 3) {
      min = Math.min(min, p.position.array[i]);
      max = Math.max(max, p.position.array[i]);
    }
    return max - min;
  }
  const neutral = { clip: 'idle', t: 0, time: 0 };
  const open = height(eye), smile = height(mouth), uv = eye.mesh.geometry.attributes.uv.array;
  const original = eye.position.array.slice();
  hero.pose({ ...neutral, expression: 'closed' });
  assert.ok(height(eye) < open / 2);
  assert.notDeepEqual(uv, eye.data.uv);
  hero.pose({ ...neutral, expression: 'shout' });
  const yell = height(mouth);
  assert.ok(yell > smile + 0.01);
  hero.pose({ ...neutral, expression: 'shout', from: neutral, mix: 0.5 });
  assert.ok(height(mouth) > smile && height(mouth) < yell);
  hero.pose(neutral);
  assert.deepEqual(eye.position.array, original);
  assert.deepEqual(uv, eye.data.uv);
  assert.equal(height(mouth), smile);
});

test('the viewer can recolor one fighter, including hair roots, highlights, embroidery and both irises', () => {
  const first = createShonen(GFX), second = createShonen(GFX);
  const mat = (hero, name) => hero.parts.find((p) => p.name === name).mesh.material;
  const previous = mat(first, 'eyeL').map.image.data.slice();
  first.setLook({ iris: '#19bbc9', hair: '#821513', gold: '#eeeaca', emblem: '#182729', gi: '#98a4c9', belt: '#244356' });
  assert.equal(first.look.hair, '#821513');
  assert.notEqual(first.look.hair, second.look.hair);
  for (const n of ['hair', 'hair cap', 'hair glints', 'solar rays', 'boot braid', 'lapel', 'lapel seam', 'knot', 'belt tails']) {
    assert.notEqual(mat(first, n).color.getHex(), mat(second, n).color.getHex(), n);
  }
  assert.equal(mat(first, 'eyeL').map, mat(first, 'eyeR').map);
  assert.notDeepEqual(mat(first, 'eyeR').map.image.data, previous);
  assert.deepEqual(mat(second, 'eyeL').map.image.data, previous);
  assert.equal(mat(first, 'body').color.getHex(), mat(second, 'body').color.getHex());
});

test('sleeves follow each arm and the gathered trouser legs move independently', () => {
  const influences = (name) => {
    const { skinWeight, skinIndex } = decodePart(PARTS.find((p) => p.name === name));
    const names = new Set();
    for (let i = 0; i < skinWeight.length; i++) if (skinWeight[i] > 0) names.add(BONES[skinIndex[i]][0]);
    return [...names].sort();
  };
  assert.deepEqual(influences('base layer'), ['armL', 'armR']);
  assert.deepEqual(influences('shoulder rolls'), ['armL', 'armR']);
  assert.deepEqual(influences('arm welts'), ['armL', 'armR']);
  assert.deepEqual(influences('pants'), ['hips', 'shinL', 'shinR', 'thighL', 'thighR']);
  const pants = decodePart(PARTS.find((p) => p.name === 'pants'));
  for (let v = 0; v < pants.count; v++) {
    const height = pants.position[v * 3 + 1];
    if (height < 0.56 || height > 0.67) continue;
    const primary = BONES[pants.skinIndex[v * 4]][0];
    assert.equal(primary, pants.position[v * 3] > 0 ? 'thighL' : 'thighR');
  }
  assert.deepEqual(influences('belt tails'), ['hips', 'thighR']);
  assert.deepEqual(influences('hair glints'), ['head']);
});

test('every eye shape has both eyes, both upper and lower lash lines and a crease, and only the chosen one is drawn', async () => {
  const { SHONEN_EYES } = await import('../src/people/shonen.js');
  assert.deepEqual([...SHONEN_EYES], ['bright', 'sharp', 'calm', 'round', 'fierce', 'bold', 'doe']);
  for (const shape of SHONEN_EYES) {
    const names = PARTS.filter((p) => p.eyes === shape).map((p) => p.name.split(' ')[0]);
    for (const want of ['eyeL', 'eyeR', 'lashUpL', 'lashUpR', 'lashLowL', 'lashLowR']) assert.ok(names.includes(want), `${shape}: ${want}`);
    assert.ok(PARTS.some((p) => p.eyes === shape && p.name.startsWith('lid crease')), `${shape}: crease`);
    // Each blinks: its eyes and lash lines carry the blink key.
    for (const p of PARTS.filter((q) => q.eyes === shape && /^(eye|lash)/.test(q.name))) assert.equal(p.shape, 'blink', `${shape}: ${p.name}`);
  }
  const hero = createShonen(GFX, { look: { eyes: 'fierce' } });
  const shown = () => [...new Set(hero.parts.filter((p) => p.data.eyes && p.mesh.visible).map((p) => p.data.eyes))];
  assert.deepEqual(shown(), ['fierce']);
  assert.equal(hero.look.eyes, 'fierce');
  hero.setLook({ eyes: 'calm' });
  assert.deepEqual(shown(), ['calm']);
  assert.deepEqual(shown(), [hero.look.eyes]);
  assert.throws(() => hero.setLook({ eyes: 'googly' }), /no eye shape/);
  assert.equal(createShonen(GFX).look.eyes, 'bright');
});

const pointOf = (k, name) => {
  const b = k.index.get(name), m = k.matrices.subarray(b * 12, b * 12 + 12), p = k.pivots[b];
  return [0, 1, 2].map((r) => m[r * 4] * p[0] + m[r * 4 + 1] * p[1] + m[r * 4 + 2] * p[2] + m[r * 4 + 3]);
};

test('the fist folds the thumb down across the front of the fingers, not up out of the fist', () => {
  const hero = createShonen(GFX), k = hero.skeleton;
  hero.setStyle({ hands: 'fist' });
  hero.pose({ clip: 'idle', t: 0, time: 0 });
  // A point of the rest hand as its bone carries it.
  const at = (bone, p) => {
    const b = k.index.get(bone), m = k.matrices.subarray(b * 12, b * 12 + 12);
    return [0, 1, 2].map((r) => m[r * 4] * p[0] + m[r * 4 + 1] * p[1] + m[r * 4 + 2] * p[2] + m[r * 4 + 3]);
  };
  const avg = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const distal = (n) => avg(at(`${n}3L`, FINGERS[n].joints[2]), at(`${n}3L`, FINGERS[n].joints[3]));
  // Out from the palm through the curled fingers' last joints: the thumb's tip lies on the front of the middle finger's.
  const palm = at('handL', avg(FINGERS.index.joints[0], FINGERS.pinky.joints[0]));
  const front = avg(distal('index'), distal('middle')).map((v, i) => v - palm[i]), n = Math.hypot(...front);
  const want = distal('middle').map((v, i) => v + (front[i] / n) * 0.016);
  const tip = at('thumb3L', FINGERS.thumb.joints[3]);
  const off = Math.hypot(tip[0] - want[0], tip[1] - want[1], tip[2] - want[2]);
  assert.ok(off < 0.012, `the thumb's tip is ${(off * 1000).toFixed(0)} mm off the front of the fingers`);
});

test('the punch is thrown from a guard with the fists up by the chin, and goes straight out', () => {
  const hero = createShonen(GFX), k = hero.skeleton;
  hero.setStyle({ attack: 'punch' });
  hero.pose({ clip: 'attack', t: 0, time: 0 });
  for (const S of ['L', 'R']) {
    const fist = pointOf(k, `hand${S}`), shoulder = pointOf(k, `arm${S}`);
    assert.ok(fist[1] > shoulder[1], `${S}: the guard is above the shoulder`);
    assert.ok(Math.abs(fist[0]) < Math.abs(shoulder[0]) - 0.03, `${S}: the guard is inside the shoulder`);
    assert.ok(fist[2] > shoulder[2] + 0.12, `${S}: the guard is in front of him`);
  }
  hero.pose({ clip: 'attack', t: 0.4, time: 0 });
  const shoulder = pointOf(k, 'armR'), elbow = pointOf(k, 'foreR'), fist = pointOf(k, 'handR');
  const u = elbow.map((v, i) => v - shoulder[i]), f = fist.map((v, i) => v - elbow[i]);
  const bend = Math.acos((u[0] * f[0] + u[1] * f[1] + u[2] * f[2]) / Math.hypot(...u) / Math.hypot(...f));
  assert.ok(bend < 0.45, `the arm straightens (bent ${(bend * 180 / Math.PI).toFixed(0)}°)`);
  assert.ok(fist[2] - shoulder[2] > 0.4 && Math.abs(fist[1] - shoulder[1]) < 0.1, 'the fist goes out level with the shoulder');
  assert.ok(pointOf(k, 'handL')[1] > pointOf(k, 'armL')[1], 'the other fist stays up');
});

test('the heroine: his bones at her own joints, shorter and narrower, standing on the ground, her own eyes and hair', () => {
  const him = createShonen(GFX), her = createShonen(GFX, { figure: HEROINE });
  assert.deepEqual(HEROINE.BONES.map((b) => b[0]), BONES.map((b) => b[0]), 'the same bones, by name, in order');
  assert.deepEqual(Object.keys(HEROINE.FINGERS), Object.keys(FINGERS));
  const tall = heightOf(him), small = heightOf(her);
  assert.ok(Math.abs(small.lo) < 0.01, `she stands on the ground (${small.lo})`);
  assert.ok(small.hi > 1.55 && small.hi < tall.hi - 0.1, `she is ${small.hi.toFixed(2)} m to his ${tall.hi.toFixed(2)}`);
  const shoulders = (h) => pointOf(h.skeleton, 'armL')[0] - pointOf(h.skeleton, 'armR')[0];
  const hips = (h) => pointOf(h.skeleton, 'thighL')[0] - pointOf(h.skeleton, 'thighR')[0];
  assert.ok(shoulders(her) < shoulders(him) * 0.85, 'narrower shoulders');
  assert.ok(hips(her) / shoulders(her) > hips(him) / shoulders(him) * 1.15, 'wider hips for her shoulders');
  assert.equal(her.look.eyes, 'doe');
  assert.deepEqual([...her.eyes].sort(), [...him.eyes].sort(), 'the same eye shapes to choose from');
  her.setLook({ eyes: 'calm' });
  assert.ok(her.parts.filter((p) => p.data.eyes && p.mesh.visible).every((p) => p.data.eyes === 'calm'));
  assert.ok(her.parts.some((p) => p.name === 'hair tie'), 'her ponytail is tied');
  // Every clip poses her (finite, on the ground).
  for (const [clip, style] of [['walk', {}], ['stance', { stance: 'boxing' }], ['attack', { attack: 'roundhouse' }], ['attack', { attack: 'punch' }]]) {
    her.setStyle(style);
    her.pose({ clip, t: 0.4, time: 1 });
    const { lo, hi } = heightOf(her);
    assert.ok(Number.isFinite(lo) && lo > -0.05 && hi < 1.7, `${clip}: ${lo}..${hi}`);
  }
});

/**
 * How many of the forearms', hands' and fingers' vertices (those mostly on those bones) are inside the gi, the
 * sash or the trousers of `hero` as posed: a ray from each toward +z crossing a part's surface an odd number of
 * times (each part on its own, its triangles binned on a 1 cm grid).
 */
function armsInside(hero) {
  const names = hero.skeleton.names, C = 0.01;
  const limb = (b) => /^(fore|hand|thumb|index|middle|ring|pinky)[LR123]*$/.test(names[b]);
  const grids = hero.parts.filter((p) => ['gi', 'belt', 'pants'].includes(p.name)).map((p) => {
    const g = new Map(), P = p.position.array, I = p.data.index;
    for (let i = 0; i < I.length; i += 3) {
      const t = [I[i], I[i + 1], I[i + 2]].map((k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]);
      const [x0, x1] = [Math.min(...t.map((v) => v[0])), Math.max(...t.map((v) => v[0]))].map((v) => Math.floor(v / C));
      const [y0, y1] = [Math.min(...t.map((v) => v[1])), Math.max(...t.map((v) => v[1]))].map((v) => Math.floor(v / C));
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x * 100000 + y; (g.get(k) ?? g.set(k, []).get(k)).push(t); }
    }
    return g;
  });
  const inside = (g, o) => {
    let n = 0;
    for (const [a, b, c] of g.get(Math.floor(o[0] / C) * 100000 + Math.floor(o[1] / C)) ?? []) {
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(d) < 1e-14) continue;
      const u = ((b[1] - c[1]) * (o[0] - c[0]) + (c[0] - b[0]) * (o[1] - c[1])) / d, v = ((c[1] - a[1]) * (o[0] - c[0]) + (a[0] - c[0]) * (o[1] - c[1])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1 && u * a[2] + v * b[2] + (1 - u - v) * c[2] > o[2]) n++;
    }
    return n % 2 === 1;
  };
  let n = 0;
  for (const p of hero.parts) {
    if (!p.mesh.visible || !['hands', 'body', 'wrapL', 'wrapR'].includes(p.name)) continue;
    const P = p.position.array, I = p.data.skinIndex, W = p.data.skinWeight;
    for (let v = 0; v < p.data.count; v++) {
      if (!limb(I[v * 4]) || W[v * 4] < 0.5) continue;
      const o = [P[v * 3] + 1.3e-7, P[v * 3 + 1] + 0.7e-7, P[v * 3 + 2]];
      if (grids.some((g) => inside(g, o))) n++;
    }
  }
  return n;
}

test('his arms and hers stay out of their bodies: what put a hand into a hip, a forearm into the chest or fingers into the knees', () => {
  // (Where each went in before the arms were kept out: hands at the hips, the guard across her chest, the bat's
  // follow-through, the sword drawn and sheathed at the sash, seiza and the kneeling bow, the folded arms.)
  const poses = [
    ['idle', 0.5, 2, {}], ['run', 0.6, 2.5, {}], ['talk', 0.6, 2.5, {}], ['wave', 0, 0, {}],
    ['attack', 0, 0, { attack: 'punch' }], ['attack', 0.4, 0, { attack: 'punch' }], ['attack', 0.9, 1.3, { attack: 'shove' }],
    ['attack', 0.2, 1.3, { attack: 'swing' }], ['stance', 0.3, 2.1, { stance: 'batter' }], ['attack', 0, 1.3, { attack: 'bunt' }],
    ['stance', 0.3, 2.1, { stance: 'iai' }], ['attack', 0.8, 1.3, { attack: 'nukitsuke' }], ['attack', 0, 1.3, { attack: 'noto' }],
    ['dance', 0, 0.57, { dance: 'cossack' }], ['bow', 0.5, 1.3, { bow: 'deep' }],
    ['stance', 0, 0, { stance: 'seiza' }], ['bow', 0.25, 1.3, { bow: 'zarei' }], ['bow', 0.5, 1.3, { bow: 'zarei' }], ['bow', 0.875, 1.3, { bow: 'zarei' }],
  ];
  for (const [who, hero] of [['he', createShonen(GFX)], ['she', createShonen(GFX, { figure: HEROINE })], ['Model XX', createShonen(GFX, { figure: MODEL_XX, drawing: 'cel' })]]) {
    for (const [clip, t, time, style] of poses) {
      hero.setStyle({ stance: 'karate', ...style });
      hero.pose({ clip, t, time });
      const n = armsInside(hero);
      assert.ok(n < 20, `${who}, ${clip} ${JSON.stringify(style)} at ${t}: ${n} arm vertices inside`);
    }
  }
});

test('kneeling, the hands are laid down: on the thighs in seiza, on the floor before the knees in the bow, smoothly between', () => {
  for (const [who, hero] of [['he', createShonen(GFX)], ['she', createShonen(GFX, { figure: HEROINE })], ['Model XX', createShonen(GFX, { figure: MODEL_XX, drawing: 'cel' })]]) {
    const k = hero.skeleton, lowest = () => Math.min(...['L', 'R'].map((S) => {
      let lo = Infinity;
      const p = hero.parts.find((q) => q.name === 'hands'), A = p.position.array, I = p.data.skinIndex;
      for (let v = 0; v < p.data.count; v++) if (k.names[I[v * 4]].endsWith(S)) lo = Math.min(lo, A[v * 3 + 1]);
      return lo;
    }));
    hero.setStyle({ stance: 'seiza' });
    hero.pose({ clip: 'stance', t: 0, time: 0 });
    for (const S of ['L', 'R']) {
      const knuckle = pointOf(k, `middle1${S}`), hip = pointOf(k, `thigh${S}`), knee = pointOf(k, `shin${S}`);
      assert.ok(knuckle[2] > hip[2] + 0.15 && knuckle[2] < knee[2], `${who}, seiza: the ${S} hand is on the thigh, toward the knee`);
      assert.ok(knuckle[1] > knee[1] + 0.1, `${who}, seiza: the ${S} hand is up on the thigh, not down by it`);
    }
    hero.setStyle({ stance: 'karate', bow: 'zarei' });
    let last = null, step = 0, change = 0, prev = 0;
    for (let i = 0; i <= 200; i++) {
      hero.pose({ clip: 'bow', t: i / 200, time: 1.3 });
      // (Never under the floor, and down on it as the bow is held.)
      const lo = lowest();
      assert.ok(lo > -0.002, `${who}, zarei at ${i / 200}: a hand ${(-lo * 1000).toFixed(1)} mm under the floor`);
      if (i === 100) {
        assert.ok(lo < 0.008, `${who}, zarei held: the hands are on the floor (${(lo * 1000).toFixed(1)} mm off it)`);
        for (const S of ['L', 'R']) assert.ok(pointOf(k, `middle1${S}`)[2] > pointOf(k, `shin${S}`)[2] + 0.12, `${who}: the ${S} hand before the knee`);
      }
      const now = ['L', 'R'].flatMap((S) => [pointOf(k, `middle1${S}`), pointOf(k, `fore${S}`)]);
      if (last) {
        const d = Math.max(...now.map((p, j) => Math.hypot(p[0] - last[j][0], p[1] - last[j][1], p[2] - last[j][2])));
        if (i > 1) change = Math.max(change, Math.abs(d - prev));
        step = Math.max(step, d); prev = d;
      }
      last = now;
    }
    // A hand or an elbow never jumps: from one two-hundredth of the bow to the next it moves by much what it moved
    // before (a jolt changes a step by as much as the step).
    assert.ok(change < 0.3 * step, `${who}, zarei: a step changes by ${(change * 1000).toFixed(1)} mm (the largest step ${(step * 1000).toFixed(1)} mm)`);
  }
});

test('drawn in pencil: every surface sketched in its own colors, the line gone over twice, what he holds with him, and back', () => {
  assert.deepEqual([...SHONEN_DRAWINGS], ['cel', 'pencil', 'pencil-mono', 'manga', 'noir']);
  const hero = createShonen(GFX);
  const cel = new Map(hero.parts.map((p) => [p, p.mesh.material]));
  const width = new Map(hero.parts.filter((p) => p.line).map((p) => [p, p.line.width]));
  const sword = createMadnessSword(GFX);
  hero.hold(sword);
  const swordMeshes = [];
  (sword.group ?? sword).traverse((o) => { if (o.isMesh) swordMeshes.push([o, o.material]); });
  assert.equal(hero.drawing, 'cel');
  assert.throws(() => hero.setDrawing('watercolor'), /no drawing 'watercolor'/);

  hero.setDrawing('pencil', { pixelRatio: 2 });
  assert.equal(hero.drawing, 'pencil');
  for (const p of hero.parts) {
    assert.ok(p.mesh.material.isShaderMaterial, `${p.name}: drawn in pencil`);
    assert.equal(p.mesh.material.uniforms.uPixel.value, 2, `${p.name}: its strokes sized to CSS pixels`);
    if (!p.line) continue;
    assert.ok(p.line.mesh.material.isShaderMaterial && p.line.again.material.isShaderMaterial && p.line.again.visible, `${p.name}: its line drawn twice`);
    assert.notEqual(p.line.mesh.material, p.line.again.material, `${p.name}: each pass its own`);
    assert.ok(p.line.width > width.get(p), `${p.name}: a pencil's line heavier than the ink's`);
  }
  for (const [o] of swordMeshes) assert.ok(o.material.isShaderMaterial, `the sword's ${o.name} drawn in pencil with him`);
  // A recolor shows in the sketch: it shares the cel material's color.
  const gi = hero.parts.find((p) => p.data.material === 'gi');
  hero.setLook({ gi: '#00ff00' });
  assert.equal(gi.mesh.material.uniforms.uColor.value.getHexString(), '00ff00');
  assert.equal(gi.mesh.material.uniforms.uMono.value, 0);
  // The drawing boils: drawn again a few times a second, not every frame.
  hero.pose({ clip: 'idle', t: 0, time: 0 });
  const first = gi.mesh.material.uniforms.uBoil.value;
  hero.pose({ clip: 'idle', t: 0.05, time: 0.05 });
  assert.equal(gi.mesh.material.uniforms.uBoil.value, first, 'held between redraws');
  hero.pose({ clip: 'idle', t: 0.5, time: 0.5 });
  assert.notEqual(gi.mesh.material.uniforms.uBoil.value, first, 'drawn again');

  hero.setDrawing('pencil-mono');
  assert.equal(gi.mesh.material.uniforms.uMono.value, 1);
  const line = hero.parts.find((p) => p.line && p.data.material === 'gi').line.mesh.material.uniforms.uLine.value;
  assert.ok(Math.abs(line.r - line.g) < 0.01 && Math.abs(line.g - line.b) < 0.01, 'its lines graphite gray');

  // Every pencil material is written for both backends, its uniforms all of a kind they take.
  const seen = new Set();
  hero.group.traverse((o) => { if (o.isMesh && o.material.isShaderMaterial) seen.add(o.material); });
  assert.ok(seen.size > 20);
  for (const m of seen) {
    assert.match(moduleSource({ kind: 'custom', output: 'srgb', material: m.id }, m), /@fragment fn fs/);
    assert.equal(programSources({ kind: 'custom', output: 'srgb', material: m.id }, m).length, 2);
  }

  hero.setDrawing('cel');
  for (const p of hero.parts) {
    assert.equal(p.mesh.material, cel.get(p), `${p.name}: its cel material back`);
    if (p.line) assert.ok(!p.line.again.visible && p.line.width === width.get(p), `${p.name}: one ink line again`);
  }
  for (const [o, own] of swordMeshes) assert.equal(o.material, own, `the sword's ${o.name}: its own material back`);
  hero.setDrawing('pencil');
  hero.release('R');
  for (const [o, own] of swordMeshes) assert.equal(o.material, own, `put down, the sword's ${o.name} has its own material`);
});

test('the heroine is drawn in pencil as he is, from the start if asked', () => {
  const heroine = createShonen(GFX, { figure: HEROINE, drawing: 'pencil-mono' });
  assert.equal(heroine.drawing, 'pencil-mono');
  for (const p of heroine.parts) assert.ok(p.mesh.material.isShaderMaterial && p.mesh.material.uniforms.uMono.value === 1, `${p.name}: in black and white`);
});

test('Model XX: his own figure on the same bones, drawn as manga from the start, in his own colors in cel', () => {
  const him = createShonen(GFX), xx = createShonen(GFX, { figure: MODEL_XX });
  assert.deepEqual(MODEL_XX.BONES.map((b) => b[0]), BONES.map((b) => b[0]), 'the same bones, by name, in order');
  assert.equal(xx.drawing, 'manga');
  assert.equal(xx.group.name, 'model xx');
  assert.equal(xx.look.eyes, 'sunken');
  assert.ok(!him.eyes.includes('sunken'), 'the fighter does not have his eyes');
  assert.ok(xx.parts.some((p) => p.name === 'stitches') && xx.parts.some((p) => p.name === 'pins'));
  const { lo, hi } = heightOf(xx);
  assert.ok(Math.abs(lo) < 0.01 && hi > 1.55 && hi < heightOf(him).hi, `he stands on the ground, shorter (${lo}..${hi})`);
  assert.notEqual(xx.look.gi, him.look.gi);
  xx.setDrawing('cel');
  const gi = (h) => h.parts.find((p) => p.data.material === 'gi').mesh.material.color;
  assert.ok(gi(xx).r < 0.05 && gi(him).r > 0.9, 'a black gi, the fighter\'s still orange');
});

test('drawn as manga: black, toned and white surfaces, white lines round the dark, written for both backends', () => {
  const xx = createShonen(GFX, { figure: MODEL_XX });
  const part = (name) => xx.parts.find((p) => p.name === name);
  const fill = (name) => part(name).mesh.material.uniforms.uFill.value;
  assert.deepEqual(['hair', 'gi', 'stitches', 'body', 'belt', 'pins'].map(fill), [0, 0, 0, 1, 2, 2]);
  assert.equal(part('hair').line.mesh.material.uniforms.uWhite.value, 1);
  assert.equal(part('body').line.mesh.material.uniforms.uWhite.value, 0);
  const sword = createMadnessSword(GFX), own = [];
  (sword.group ?? sword).traverse((o) => { if (o.isMesh) own.push([o, o.material]); });
  xx.hold(sword);
  for (const [o] of own) assert.match(o.material.name, /^shonen manga for /);
  // From one hand to the other, and back to cel: what he holds goes with him and gets its own material back.
  xx.setDrawing('pencil');
  for (const [o] of own) assert.match(o.material.name, /^shonen pencil for /);
  xx.setDrawing('manga', { pixelRatio: 2 });
  assert.equal(part('gi').mesh.material.uniforms.uPixel.value, 2);
  const seen = new Set();
  xx.group.traverse((o) => { if (o.isMesh) seen.add(o.material); });
  for (const m of seen) {
    assert.match(moduleSource({ kind: 'custom', output: 'srgb', material: m.id }, m), /@fragment fn fs/);
    const [vertex] = programSources({ kind: 'custom', output: 'srgb', material: m.id }, m);
    // (Only a fragment shader is told how its output is encoded: asked in a vertex shader, it does not compile.)
    assert.ok(!vertex.includes('OUTPUT_SRGB'), `${m.name}: its vertex shader compiles`);
  }
  xx.setDrawing('cel');
  for (const [o, m] of own) assert.equal(o.material, m);
});

test('a crossfade from a frozen pose starts where the figure was, however he came to be there', () => {
  const h = createShonen(GFX), hand = () => h.point('handR', h.skeleton.pivots[h.skeleton.index.get('handR')]);
  const from = { clip: 'stance', stance: 'karate', time: 0 }, punch = { clip: 'attack', attack: 'cross', t: 0.4, time: 0.2 };
  h.pose({ ...punch, from, mix: 0.5 });
  const was = hand();
  h.freeze();
  h.pose({ clip: 'hit', t: 0, time: 0.2, from: 'frozen', mix: 0 });
  // (The arms are cleared of the body again after it, so not quite to the last bit.)
  hand().forEach((v, i) => assert.ok(Math.abs(v - was[i]) < 0.02, `${v} from ${was[i]}`));
  h.pose({ clip: 'hit', t: 0.3, time: 0.4, from: 'frozen', mix: 1 });
  const there = hand();
  h.pose({ clip: 'hit', t: 0.3, time: 0.4 });
  assert.deepEqual(there, hand(), 'all the way over, it is the clip');
});
