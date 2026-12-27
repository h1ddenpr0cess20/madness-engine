import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { SHONEN_BUILDS, SHONEN_FACE, SHONEN_OUTFITS, SHONEN_SHAPE, SHONEN_UNIFORMS, createShonen } from '../src/people/shonen.js';
import * as HERO from '../src/people/shonen/data.js';
import * as ANGST_MALE from '../src/people/shonen/angst_male.js';
import * as ANGST_FEMALE from '../src/people/shonen/angst_female.js';
import * as HEROINE from '../src/people/shonen/heroine.js';
import * as MODEL_XX from '../src/people/shonen/model_xx.js';
import { armDepth, measure } from '../src/people/human/clearance.js';
import { createMadnessGiantSword } from '../src/weapons/index.js';

const part = (h, name) => h.parts.find((p) => p.name === name);
const shown = (h) => h.parts.filter((p) => p.mesh.visible).map((p) => p.name);
const low = (h) => Math.min(...h.parts.filter((p) => p.mesh.visible).map((p) => p.position.array.reduce((m, v, i) => (i % 3 === 1 ? Math.min(m, v) : m), Infinity)));
const top = (h) => part(h, 'hair cap').position.array.reduce((m, v, i) => (i % 3 === 1 ? Math.max(m, v) : m), -Infinity);
const still = { clip: 'idle', t: 0, time: 0 };

const DESIGN = {
  look: { hair: '#e8c860', irisR: '#d03050', gi: '#a51c26', line: '#5a2010', eyes: 'calm', hairstyle: 'heroine' },
  shape: { height: 1.1, arms: 1.2, hair: 1.2 }, face: { shape: 'square', nose: 'aquiline', ears: 'pointed', eyeSize: 0.5 },
  gear: { whistle: true }, piercings: { septum: { type: 'captive', size: 1.2 } }, tattoos: { forearmL: { of: 'rose', size: 1, turn: 10 } }, wear: { crest: false, tails: false }, tones: { hair: 'white' }, ink: 0.5,
};

test('a design is plain data: put on another it makes the same figure, and taken off leaves the figure as it was', () => {
  const hairstyles = { heroine: HEROINE };
  const a = createShonen(GFX, { hairstyles }), fresh = createShonen(GFX);
  assert.deepEqual(a.design, { look: {}, shape: {}, face: {}, gear: {}, piercings: {}, tattoos: {}, wear: {}, tones: {}, ink: 1 }, 'nothing changed, nothing said');
  a.customize(DESIGN);
  assert.deepEqual(a.design, DESIGN);
  const b = createShonen(GFX, { hairstyles, design: JSON.parse(JSON.stringify(a.design)) });
  assert.deepEqual(b.look, a.look);
  assert.deepEqual(shown(b), shown(a));
  a.pose(still); b.pose(still);
  for (const name of ['body', 'gi', 'hands']) assert.deepEqual(part(b, name).position.array, part(a, name).position.array, name);
  a.resetDesign();
  assert.deepEqual(a.design, fresh.design);
  assert.deepEqual(a.look, fresh.look);
  assert.deepEqual(shown(a), shown(fresh));
  for (const p of fresh.parts) {
    assert.deepEqual(part(a, p.name).position.array, p.position.array, p.name);
    assert.ok(part(a, p.name).mesh.material.color.equals(p.mesh.material.color), `${p.name}: its own color`);
  }
});

test('what a figure has not got is refused, and none of the design it is in is put on', () => {
  const h = createShonen(GFX);
  const bad = [{ look: { eyes: 'sunken' } }, { look: { hairstyle: 'heroine' } }, { look: { uniform: 'suit' } }, { shape: { tail: 2 } }, { shape: { arms: NaN } }, { face: { nose: 'none' } }, { face: { jaw: 'big' } }, { wear: { hat: true } }, { tones: { hair: 'gray' } }, { tones: { iris: 'white' } }];
  for (const d of bad) assert.throws(() => h.customize({ ...d, look: { hair: '#ff0000', ...d.look }, ink: 0 }), /^Error: shonen: /, JSON.stringify(d));
  assert.deepEqual(h.design, createShonen(GFX).design);
  h.setShape({ arms: 99, legs: -1 }).setFace({ jaw: 5 });
  assert.deepEqual([h.shape.arms, h.shape.legs, h.face.jaw], [SHONEN_SHAPE.arms[1], SHONEN_SHAPE.legs[0], 1], 'kept to how far each goes');
});

test('colors follow the one they go with until set themselves, and the two eyes can differ', () => {
  const h = createShonen(GFX), was = h.look;
  h.setLook({ midnight: '#803020', iris: '#3a7be0' });
  assert.equal(h.look.boots, '#803020');
  assert.equal(h.look.irisR, '#3a7be0');
  assert.equal(part(h, 'eyeL').mesh.material.map, part(h, 'eyeR').mesh.material.map);
  h.setLook({ boots: '#101010', irisR: '#d03050' });
  h.setLook({ midnight: '#208030' });
  assert.equal(h.look.boots, '#101010');
  const map = (n) => part(h, n).mesh.material.map.image.data;
  assert.notDeepEqual(map('eyeL'), map('eyeR'));
  // (In pencil too, whose eyes are the same maps.)
  h.setDrawing('pencil');
  assert.notEqual(part(h, 'eyeL').mesh.material.uniforms.uData.value, part(h, 'eyeR').mesh.material.uniforms.uData.value);
  h.setLook({ irisR: null });
  assert.equal(part(h, 'eyeL').mesh.material.uniforms.uData.value, part(h, 'eyeR').mesh.material.uniforms.uData.value);
  h.setDrawing('cel');
  h.setLook({ boots: null });
  assert.equal(h.look.boots, '#208030');
  h.setLook({ midnight: null, iris: null });
  assert.deepEqual(h.look, was);
  for (const outfit of Object.values(SHONEN_OUTFITS)) h.setLook(outfit);
  h.setLook(SHONEN_OUTFITS.own);
  assert.deepEqual(h.look, was);
});

test('every face shape, nose and pair of ears, and each slider, bends only the head, its normals still units', () => {
  for (const [name, figure] of Object.entries({ hero: HERO, heroine: HEROINE, xx: MODEL_XX, angst_male: ANGST_MALE, angst_female: ANGST_FEMALE })) {
    const h = createShonen(GFX, { figure }), body = part(h, 'body').data;
    const own = body.position.slice(), neck = h.skeleton.pivots[h.skeleton.index.get('neck')][1], tried = new Set([own.join()]);
    const faces = [
      ...h.choices.face.shape.slice(1).map((shape) => ({ shape })), ...h.choices.face.nose.slice(1).map((nose) => ({ nose })), ...h.choices.face.ears.slice(1).map((ears) => ({ ears })),
      ...(name === 'hero' ? SHONEN_FACE.flatMap((k) => [{ [k]: 1 }, { [k]: -1 }]) : []),
    ];
    for (const face of faces) {
      h.customize({ face: { ...Object.fromEntries(Object.keys(h.face).map((k) => [k, null])), ...face } });
      const what = `${name} ${JSON.stringify(face)}`, now = body.position;
      let far = 0;
      for (let v = 0; v < body.count; v++) {
        const d = Math.hypot(now[v * 3] - own[v * 3], now[v * 3 + 1] - own[v * 3 + 1], now[v * 3 + 2] - own[v * 3 + 2]);
        far = Math.max(far, d);
        if (own[v * 3 + 1] < neck - 0.03) assert.equal(d, 0, `${what}: the body is let be`);
        const l = Math.hypot(body.normal[v * 3], body.normal[v * 3 + 1], body.normal[v * 3 + 2]);
        assert.ok(Math.abs(l - 1) < 1e-4, `${what}: a normal ${l} long`);
      }
      assert.ok(far > 0.0008 && far < 0.06, `${what}: moved ${far}`);
      const key = now.join();
      assert.ok(!tried.has(key), `${what}: its own`);
      tried.add(key);
      // Only the nose chosen has its lines, and they lie on the skin.
      const lines = h.parts.filter((p) => p.nose && p.mesh.visible);
      if (figure.FRINGE) assert.ok(shown(h).includes('nose plane'), 'keeps the traced marks');
      assert.ok(lines.length === (face.nose && !figure.FRINGE ? 1 : 0) && lines.every((p) => p.nose === face.nose), `${what}: its lines alone`);
    }
  }
});

test('a face reshaped still blinks and speaks: the lids meet as far down, the iris staying still', () => {
  const h = createShonen(GFX).setFace({ eyeSize: 1, shape: 'square', mouthWidth: 1 });
  const lash = part(h, 'lashUpL'), was = lash.position.array.slice();
  h.pose({ ...still, expression: 'closed' });
  const own = createShonen(GFX), first = part(own, 'lashUpL').position.array.slice();
  own.pose({ ...still, expression: 'closed' });
  const drop = (from, to) => from.reduce((m, v, i) => (i % 3 === 1 ? Math.max(m, v - to[i]) : m), 0);
  const ratio = drop(was, lash.position.array) / drop(first, part(own, 'lashUpL').position.array);
  assert.ok(Math.abs(ratio - 1.2) < 0.05, `the bigger lid falls further (${ratio})`);
});

test('any build stands on the ground, plays the clips, and keeps the arms out of the body', () => {
  const extremes = { least: Object.fromEntries(Object.entries(SHONEN_SHAPE).map(([k, v]) => [k, v[0]])), most: Object.fromEntries(Object.entries(SHONEN_SHAPE).map(([k, v]) => [k, v[1]])) };
  const h = createShonen(GFX), own = top(h);
  for (const [name, build] of Object.entries({ ...SHONEN_BUILDS, ...extremes })) {
    h.resetDesign().setShape(build).pose(still);
    assert.ok(Math.abs(low(h)) < 0.012, `${name}: on the ground (${low(h)})`);
    if (build.height && build.height !== 1) assert.ok((top(h) - own) * (build.height - 1) > 0, `${name}: as tall as asked`);
    const names = ['body', 'hands', 'gi', 'lapel', 'undershirt', 'base layer', 'shoulder rolls', 'belt', 'sash tucks', 'pants', 'wrapL', 'wrapR'];
    const room = measure(names.map((n) => part(h, n).data), h.skeleton.names, h.skeleton.pivots, h.shape.height, { fingers: true, toNeck: true, shins: true });
    for (const clip of ['idle', 'walk', 'run', 'jump']) {
      for (const t of [0.1, 0.35, 0.6, 0.85]) {
        h.pose({ clip, t, time: t });
        const deep = armDepth(h.skeleton, room);
        assert.ok(Math.max(deep.L, deep.R) < 0.02, `${name}, ${clip} at ${t}: an arm ${Math.max(deep.L, deep.R)} in`);
        assert.ok(h.parts.every((p) => p.position.array.every(Number.isFinite)), `${name}, ${clip}: whole`);
      }
    }
  }
});

test('what he holds stays in both fists when he is reshaped', () => {
  const h = createShonen(GFX), sword = createMadnessGiantSword(GFX);
  h.hold(sword);
  const gap = () => {
    h.pose({ clip: 'stance', stance: 'kendo', t: 0, time: 0 });
    const m = (sword.group ?? sword).matrix.elements;
    return ['L', 'R'].map((S) => {
      const k = h.skeleton.point(`middle1${S}`, h.skeleton.pivots[h.skeleton.index.get(`middle1${S}`)]), d = k.map((v, i) => v - m[12 + i]), y = [m[4], m[5], m[6]], l = Math.hypot(...y);
      const a = d.reduce((s, v, i) => s + (v * y[i]) / l, 0);
      return Math.hypot(...d.map((v, i) => v - (a * y[i]) / l));
    });
  };
  const own = gap();
  h.setShape({ ...SHONEN_BUILDS.powerhouse });
  gap().forEach((g, i) => assert.ok(Math.abs(g - own[i]) < 0.02, `a fist ${g} from the grip (${own[i]} before)`));
});

test('each figure can wear the others\' hair, on its own head, and only one head of hair at once', () => {
  const all = { hero: HERO, heroine: HEROINE, xx: MODEL_XX, angst_male: ANGST_MALE, angst_female: ANGST_FEMALE };
  for (const [who, figure] of Object.entries(all)) {
    const h = createShonen(GFX, { figure });
    const cap = (p) => { let hi = -9, wide = 0; p.data.position.forEach((v, i) => { if (i % 3 === 1) hi = Math.max(hi, v); if (i % 3 === 0) wide = Math.max(wide, v); }); return [hi, wide]; };
    const own = cap(part(h, 'hair cap'));
    for (const [name, from] of Object.entries(all)) {
      if (name === who) continue;
      h.addHairstyle(name, from).setLook({ hairstyle: name });
      const on = h.parts.filter((p) => p.hair && p.mesh.visible);
      assert.ok(on.length >= 3 && on.every((p) => p.hair === name), `${who} in ${name}'s hair`);
      cap(on.find((p) => p.name === 'hair cap')).forEach((v, i) => assert.ok(Math.abs(v - own[i]) < 1e-4, 'fitted to the head'));
    }
    assert.deepEqual(h.hairstyles, ['own', ...h.choices.hair, ...Object.keys(all).filter((n) => n !== who)]);
    h.setLook({ hairstyle: null });
    assert.ok(h.parts.every((p) => !p.hair || p.mesh.visible === (p.hair === 'own')));
  }
});

test('pieces come off with their lines, and stay off however he is drawn', () => {
  const h = createShonen(GFX).setWear({ wristbands: false });
  assert.ok(!h.pieces.includes('stitches') && createShonen(GFX, { figure: MODEL_XX }).pieces.includes('stitches'), 'only what the figure has');
  for (const mode of ['cel', 'pencil', 'manga']) {
    h.setDrawing(mode).setInk(1);
    for (const n of ['wrapL', 'wrapR']) assert.ok(!part(h, n).mesh.visible && !part(h, n).line.mesh.visible && !part(h, n).line.again.visible, `${mode}: ${n}`);
  }
  h.setWear({ wristbands: true });
  assert.ok(part(h, 'wrapL').mesh.visible && part(h, 'wrapL').line.again.visible);
});

test('manga tones: a surface filled as asked, what lies on it showing against it, its lines black round what is pale', () => {
  const xx = createShonen(GFX, { figure: MODEL_XX, design: { tones: { hair: 'white', gi: 'dark' } } });
  const u = (n) => part(xx, n).mesh.material.uniforms, white = (n) => part(xx, n).line.mesh.material.uniforms.uWhite.value;
  assert.deepEqual(['hair', 'pins', 'gi', 'solar rays'].map((n) => u(n).uFill.value), [2, 0, 1, 2]);
  assert.ok(u('gi').uGray.value > u('body').uGray.value);
  assert.equal(white('hair'), 0);
  xx.setTones({ hair: null, gi: null });
  assert.deepEqual(['hair', 'pins', 'gi', 'solar rays'].map((n) => u(n).uFill.value), [0, 2, 0, 2]);
  assert.equal(white('hair'), 1);
});

test('the neck carries the head clear of the shoulders, and further when asked', () => {
  for (const figure of [HERO, HEROINE, MODEL_XX, ANGST_MALE, ANGST_FEMALE]) {
    const h = createShonen(GFX, { figure }), at = (n) => h.skeleton.pivots[h.skeleton.index.get(n)], raw = (n) => figure.BONES.find((b) => b[0] === n)[2];
    const long = () => Math.hypot(...at('head').map((v, i) => v - at('neck')[i])), own = long();
    assert.ok(own > 1.25 * Math.hypot(...raw('head').map((v, i) => v - raw('neck')[i])), 'longer than it was modeled');
    assert.ok(at('head')[2] - at('neck')[2] > raw('head')[2] - raw('neck')[2] + 0.008, 'leaning forward');
    assert.ok(long(h.setShape({ neck: 1.25 })) > own * 1.2);
  }
});

test('the track suit: cut to each figure, worn instead of the gi, whole, and over the skin', () => {
  for (const [name, figure] of Object.entries({ hero: HERO, heroine: HEROINE, xx: MODEL_XX, angst_male: ANGST_MALE, angst_female: ANGST_FEMALE })) {
    const h = createShonen(GFX, { figure, drawing: 'cel' }), gi = shown(h), made = h.parts.length;
    h.setLook({ uniform: 'tracksuit', shoes: 'own' });
    const on = shown(h);
    for (const n of ['track jacket', 'track sleeves', 'track pants', 'track bands', 'track stripes', 'track zip', 'solar rays', 'slippers', 'body']) assert.equal(on.filter((p) => p === n).length, 1, `${name}: ${n}`);
    for (const n of ['gi', 'pants', 'belt', 'lapel', 'wrapL', 'boot shafts']) assert.ok(!on.includes(n), `${name}: no ${n}`);
    for (const p of h.parts.slice(made)) {
      const { count, index, position, normal, skinWeight } = p.data;
      assert.ok(count < 65536 && index.every((i) => i < count) && position.every(Number.isFinite), `${name} ${p.name}: whole`);
      for (let v = 0; v < count; v++) {
        assert.ok(Math.abs(Math.hypot(normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]) - 1) < 1e-3, `${name} ${p.name}: unit normals`);
        assert.ok(Math.abs(skinWeight[v * 4] + skinWeight[v * 4 + 1] + skinWeight[v * 4 + 2] + skinWeight[v * 4 + 3] - 1) < 0.02, `${name} ${p.name}: weights sum to one`);
      }
    }
    // The jacket is outside the chest it covers, and the trousers reach the shoes.
    const worn = (n) => h.parts.find((p) => p.name === n && p.mesh.visible) ?? part(h, n);
    const wide = (n, lo, hi) => { const P = worn(n).data.position; let w = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] > lo && P[i + 1] < hi) w = Math.max(w, P[i + 2]); return w; };
    const chest = h.skeleton.pivots[h.skeleton.index.get('chest')][1];
    assert.ok(wide('track jacket', chest, chest + 0.1) > wide('undershirt', chest, chest + 0.1), `${name}: over what is under it`);
    assert.ok(worn('track pants').data.position.reduce((m, v, i) => (i % 3 === 1 ? Math.min(m, v) : m), 9) < h.skeleton.pivots[h.skeleton.index.get('footL')][1]);
    for (const state of [{ clip: 'stance', stance: 'seiza', t: 0, time: 0 }, { clip: 'run', t: 0.4, time: 1 }]) {
      h.pose(state);
      assert.ok(h.parts.every((p) => p.position.array.every(Number.isFinite)), `${name}: posed`);
    }
    h.setWear({ stripes: false });
    assert.ok(!shown(h).includes('track stripes'));
    // Back in the gi, and into the suit again without cutting another.
    h.resetDesign();
    assert.deepEqual(shown(h), gi);
    const all = h.parts.length;
    h.setLook({ uniform: 'tracksuit' });
    assert.equal(h.parts.length, all);
    assert.equal(h.design.look.uniform, SHONEN_UNIFORMS[1]);
  }
});

test('the gi\'s collar runs round the back of the neck, outside it, and comes off with the gi', () => {
  for (const figure of [HERO, HEROINE, MODEL_XX, ANGST_MALE, ANGST_FEMALE]) {
    const h = createShonen(GFX, { figure }), { position: P } = part(h, 'collar').rest;
    const joint = figure.BONES.findIndex(([n]) => n === 'neck'), neck = figure.BONES[joint][2];
    const { position: B, skinIndex: I, skinWeight: W } = part(h, 'body').data, { position: R } = part(h, 'body').rest;
    // The neck's own skin: how far out it is, by the height and the way round of it.
    const skin = [];
    for (let v = 0; v < B.length / 3; v++) if (I[v * 4] === joint && W[v * 4] > 0.5) skin.push([Math.atan2(R[v * 3], R[v * 3 + 2] - neck[2]), R[v * 3 + 1], Math.hypot(R[v * 3], R[v * 3 + 2] - neck[2])]);
    let near = 0, behind = 0, left = 0, right = 0;
    for (let i = 0; i < P.length; i += 3) {
      assert.ok(Number.isFinite(P[i] + P[i + 1] + P[i + 2]));
      const round = Math.atan2(P[i], P[i + 2] - neck[2]), out = Math.hypot(P[i], P[i + 2] - neck[2]);
      if (P[i + 1] > neck[1] + 0.02) {
        for (const [a, y, r] of skin) if (Math.abs(a - round) < 0.1 && Math.abs(y - P[i + 1]) < 0.006) { near++; assert.ok(out > r - 0.001, `${out} clear of the neck, ${r}`); }
      }
      behind = Math.min(behind, P[i + 2] - neck[2]); left = Math.max(left, P[i]); right = Math.min(right, P[i]);
    }
    assert.ok(near > 20, 'measured against it');
    assert.ok(behind < -0.06 && left > 0.06 && right < -0.06, 'right round behind it');
    h.setLook({ uniform: 'tracksuit' });
    for (const name of ['collar', 'collar seam', 'collar edge seam']) assert.ok(!shown(h).includes(name), name);
    h.setLook({ uniform: 'gi' });
    assert.ok(shown(h).includes('collar'));
  }
});

test('no part is culled while any of the figure is in view: each one\'s sphere holds it however he is posed', () => {
  const h = createShonen(GFX, { design: { shape: { height: 1.2 } } });
  const poses = [...['idle', 'walk', 'run', 'stance'].flatMap((clip) => [0, 0.4, 0.8].map((t) => ({ clip, t, time: t }))),
    ...['cross', 'roundhouse'].flatMap((attack) => [0.3, 0.5, 0.7].map((t) => ({ clip: 'attack', attack, t, time: 1 })))];
  const at = new GFX.Vector3();
  for (const state of poses) {
    h.pose(state);
    for (const p of h.parts) {
      const sphere = p.mesh.geometry.boundingSphere, { array } = p.position;
      for (let i = 0; i < array.length; i += 30) assert.ok(at.fromArray(array, i).distanceTo(sphere.center) <= sphere.radius, `${p.name}, ${state.clip}`);
    }
  }
});

test('the clothes of a band are cut to either figure, one set at a time, and are whole', () => {
  for (const figure of [undefined, HEROINE]) {
    const h = createShonen(GFX, figure ? { figure } : {});
    for (const [uniform, has] of [['tee', ['stage belt', 'stage bolt', 'stage rolls']], ['biker', ['stage jacket', 'stage lapels', 'stage metal']], ['skirt', ['stage skirt', 'stage trim', 'stage print']]]) {
      h.setLook({ uniform }).pose({ clip: 'sing', time: 0.4 });
      const shown = h.parts.filter((p) => p.mesh.visible && p.uniform), names = shown.map((p) => p.name);
      assert.ok(shown.every((p) => p.uniform === uniform), `${uniform}: ${names}`);
      for (const name of [...has, 'track jacket', 'track sleeves', 'track pants']) assert.ok(names.includes(name), `${uniform} has a ${name}`);
      for (const p of shown) for (const a of [p.position, p.normal]) assert.ok(a.array.every(Number.isFinite), `${uniform}: ${p.name}`);
    }
    // The skirt goes round the leggings, not through them.
    const [skirt, legs] = ['stage skirt', 'track pants'].map((n) => h.parts.find((p) => p.name === n && p.uniform === 'skirt').data.position), low = Math.min(...skirt.filter((_, i) => i % 3 === 1)), top = Math.max(...skirt.filter((_, i) => i % 3 === 1));
    const round = (P, y, a) => { let far = 0; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - y) < 0.012 && Math.abs(Math.atan2(P[i], P[i + 2] + 0.022) - a) < 0.09) far = Math.max(far, Math.hypot(P[i], P[i + 2] + 0.022)); return far; };
    for (let t = 0.1; t < 0.95; t += 0.1) for (let a = -3; a < 3; a += 0.3) { const y = top + (low - top) * t, leg = round(legs, y, a), cloth = round(skirt, y, a); if (leg && cloth) assert.ok(cloth > leg, `at ${t.toFixed(1)} down and ${a.toFixed(1)} round: ${((cloth - leg) * 1000).toFixed(1)} mm`); }
  }
});
