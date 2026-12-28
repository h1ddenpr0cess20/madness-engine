import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRod } from '../src/fishing/index.js';
import * as GFX from '../src/gfx/index.js';
import { programSources } from '../src/gfx/shaders/glsl.js';
import { moduleSource } from '../src/gfx/shaders/wgsl.js';
import { createClaudecaster, createClaudegear, createDrumKit, createMicrophone } from '../src/instruments/index.js';
import { atHelm, createAngling } from '../src/people/angling.js';
import { outline, stroke } from '../src/people/drawn/line.js';
import { armDepth, measure } from '../src/people/human/clearance.js';
import { bones } from '../src/people/human/skeleton.js';
import { ACCOUNTANT_LOOK, BLADE_MOVES, BOWS, BURNOUT_DRAWN, BURNOUT_LOOK, CLIPS, DANCES, DRAWN_HANDS, MOVES, OPEN_SOURCE_JESUS_LOOK, PAINT_LOOK, SENATOR_DRAWN, SENATOR_LOOK, STANCES, createAccountant, createOpenSourceJesus, createPaintGuy, createSenatorBanhammer, createSenatorBurnout } from '../src/people/index.js';
import { createBook } from '../src/props/book.js';
import { createBowlingBall } from '../src/props/bowling-ball.js';
import { createCoin } from '../src/props/coin.js';
import { createPutter } from '../src/props/putter.js';
import { createSnowShovel } from '../src/props/snow-shovel.js';
import { createStrikeSign } from '../src/props/strike-sign.js';
import { createShield } from '../src/weapons/shield.js';
import { createSpear } from '../src/weapons/spear.js';
import * as weapons from '../src/weapons/index.js';

const SOLID = ['face', 'neck', 'shirt', 'trousers', 'arm left', 'arm right'];
const PEOPLE = {
  'Paint Guy': { make: createPaintGuy, look: PAINT_LOOK, tall: [1.70, 1.82], marks: [['shirt marks', 'shirt'], ['trouser marks', 'trousers']] },
  'Open Source Jesus': {
    make: createOpenSourceJesus, look: OPEN_SOURCE_JESUS_LOOK, tall: [1.90, 1.96], marks: [['robe marks', 'robe'], ['mantle marks', 'mantle']],
    solid: ['face', 'neck', 'robe', 'arm left', 'arm right'], cloth: 'robe',
  },
  'the Accountant': { make: createAccountant, look: ACCOUNTANT_LOOK, tall: [1.75, 1.86], marks: [['shirt marks', 'shirt'], ['trouser marks', 'trousers']] },
  'Senator Banhammer': {
    make: createSenatorBanhammer, look: SENATOR_LOOK, tall: [1.70, 1.82], marks: [['jacket lines', 'jacket'], ['jacket marks', 'jacket'], ['trouser marks', 'trousers']],
    solid: ['face', 'neck', 'jacket', 'trousers', 'arm left', 'arm right'], cloth: 'jacket', eyed: true,
  },
  'Senator Burnout': {
    make: createSenatorBurnout, look: BURNOUT_LOOK, tall: [1.70, 1.82], marks: [['coat lines', 'coat'], ['coat marks', 'coat'], ['trouser marks', 'trousers']],
    solid: ['face', 'coat', 'trousers', 'arm left', 'arm right'], cloth: 'coat', eyed: true,
  },
};
const GRIPPED = {
  sword: weapons.createRegularSword, dagger: weapons.createRegularDagger, greatsword: weapons.createRegularGreatsword, morningstar: weapons.createRegularMorningstar,
  katana: weapons.createKatana, bat: weapons.createBaseballBat, staff: weapons.createStaff, spear: createSpear, putter: createPutter, shovel: createSnowShovel, sign: createStrikeSign,
};

const part = (man, name) => man.parts.find((p) => p.name === name);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const finite = (man, what) => { for (const p of man.parts) assert.ok(p.position.array.every(Number.isFinite) && p.normal.array.every(Number.isFinite), `${what}: ${p.name}`); };
const meshesOf = (group) => { const out = []; group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
const ball = () => new GFX.Mesh(new GFX.SphereGeometry(0.045, 16, 12), new GFX.MeshPhysicalMaterial({ color: '#c22' }));
/** The lowest and highest he reaches, as posed. */
function reach(man) {
  let lo = Infinity, hi = -Infinity;
  for (const p of man.parts) for (let i = 1; i < p.position.array.length; i += 3) { lo = Math.min(lo, p.position.array[i]); hi = Math.max(hi, p.position.array[i]); }
  return { lo, hi };
}
const joint = (man, bone) => man.point(bone, man.skeleton.pivots[man.skeleton.index.get(bone)]);
const knuckles = (man, S) => joint(man, `middle1${S}`);
/** Where up its grip (its own y) a thing in his hand is, in his space. */
const upGrip = (thing, y) => { const m = (thing.group ?? thing).matrix.elements; return [m[4] * y + m[12], m[5] * y + m[13], m[6] * y + m[14]]; };
/** How far `p` is from the line of a thing's grip. */
function offGrip(thing, p) {
  const a = upGrip(thing, thing.gripBounds.bottom), b = upGrip(thing, thing.gripBounds.top), d = b.map((v, i) => v - a[i]);
  const t = Math.min(1, Math.max(0, p.reduce((s, v, i) => s + (v - a[i]) * d[i], 0) / d.reduce((s, v) => s + v * v, 0)));
  return apart(p, a.map((v, i) => v + d[i] * t));
}
/** The middle of what a thing draws, in his space (nothing about him is turned). */
function middleOf(object) {
  object.updateMatrixWorld(true);
  const box = new GFX.Box3().setFromObject(object);
  return box.getCenter(new GFX.Vector3()).toArray();
}

for (const [who, { make, look, tall, marks, solid = SOLID, cloth = 'shirt', eyed = false }] of Object.entries(PEOPLE)) describe(who, () => {
  test('has every bone the human has, under the same parents, and stands at real size facing +z', () => {
    const man = make(GFX), { names, parents, pivots } = man.skeleton;
    for (const [name, parent] of bones()) {
      assert.ok(names.includes(name), name);
      assert.equal(parents[names.indexOf(name)], parent === null ? -1 : names.indexOf(parent), name);
    }
    for (const [i, n] of names.entries()) if (n.endsWith('L')) assert.ok(pivots[i][0] > 0 && pivots[names.indexOf(`${n.slice(0, -1)}R`)][0] < 0, `${n} on his left`);
    const { lo, hi } = reach(man);
    assert.ok(Math.abs(lo) < 0.02 && hi > tall[0] && hi < tall[1], `${lo} to ${hi}`);
    const { index, position, count } = part(man, 'face').data;
    assert.ok(index.every((i) => i < count));
    let front = -Infinity, back = Infinity;
    for (let i = 2; i < position.length; i += 3) { front = Math.max(front, position[i]); back = Math.min(back, position[i]); }
    assert.ok(front > -back, 'his nose toward +z');
  });

  test('every part decodes whole: triangles in range, weights summing to one', () => {
    for (const { name, data } of make(GFX).parts) {
      assert.ok(data.index.every((i) => i < data.count), name);
      for (let v = 0; v < data.count; v++) {
        const w = data.skinWeight.subarray(v * 4, v * 4 + 4);
        assert.ok(Math.abs(w[0] + w[1] + w[2] + w[3] - 1) < 1e-6, `${name}: ${w}`);
      }
    }
  });

  test('plays every clip, stance, move, dance and bow, finite and in one piece', () => {
    const man = make(GFX), states = [
      ...CLIPS.map((clip) => ({ clip })), ...STANCES.map((stance) => ({ clip: 'stance', stance })), ...DANCES.map((dance) => ({ clip: 'dance', dance })),
      ...[...MOVES, ...BLADE_MOVES].map((attack) => ({ clip: 'attack', attack })), ...Object.keys(BOWS).map((bow) => ({ clip: 'bow', bow })),
    ];
    for (const s of states) for (const t of [0.35, 0.7]) {
      man.pose({ ...s, t, time: t * 1.7 });
      finite(man, JSON.stringify(s));
      const { lo, hi } = reach(man);
      assert.ok(lo > -0.4 && hi - lo < 3, `${JSON.stringify(s)} at ${t}: ${lo} to ${hi}`);
    }
  });

  test('walking and running, a foot is on the ground and neither goes through it, and his arms keep out of his body', () => {
    const man = make(GFX), k = man.skeleton, body = measure(solid.map((n) => part(man, n).data), k.names, k.pivots, 1, { fingers: true, shins: true });
    for (const [clip, rate] of [['idle', 1], ['walk', 9], ['run', 15]]) for (let i = 0; i < 16; i++) {
      man.pose({ clip, time: (i / 16) * ((2 * Math.PI) / rate) });
      const { lo } = reach(man), d = armDepth(k, body);
      assert.ok(lo > -0.045 && lo < 0.09, `${clip} ${i}: ${lo}`);
      assert.ok(d.L < 0.012 && d.R < 0.012, `${clip} ${i}: ${d.L}, ${d.R}`);
    }
  });

  test('his strokes stay on the cloth and skin they are drawn on, however he moves', () => {
    const man = make(GFX), at = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const nearest = (P, p) => { let best = Infinity, found = 0; for (let i = 0; i < P.length / 3; i++) { const d = apart(at(P, i), p); if (d < best) { best = d; found = i; } } return { i: found, d: best }; };
    for (const [name, on] of marks) {
      const m = part(man, name), s = part(man, on), spots = [];
      for (let v = 0; v < m.data.count; v += 53) spots.push({ v, ...nearest(s.data.position, at(m.data.position, v)) });
      for (const state of [{ clip: 'run', time: 0.2 }, { clip: 'sit', t: 1 }, { clip: 'win', t: 0.5 }]) {
        man.pose(state);
        for (const { v, i, d } of spots) assert.ok(Math.abs(apart(at(m.position.array, v), at(s.position.array, i)) - d) < 0.012, `${name} in ${state.clip}`);
      }
    }
  });

  test('his mouth opens as he yells, and his brows go up and down', () => {
    const man = make(GFX), low = () => Math.min(...part(man, 'mouth').position.array.filter((_, i) => i % 3 === 1));
    man.pose({ clip: 'idle', time: 0.5 });
    const shut = low(), brow = man.skeleton.names.find((n) => n === (['Paint Guy', 'Open Source Jesus'].includes(who) ? 'eyeL' : 'browL')), rest = man.skeleton.bone(brow).rot[2];
    man.pose({ clip: 'yell', time: 0.5 });
    assert.ok(low() < shut - 0.004, `${low()} under ${shut}`);
    assert.ok(man.skeleton.bone(brow).rot[2] > rest + 0.05);
  });

  if (eyed) test('he blinks, both eyes at once, and they are shut when he is down', () => {
    const man = make(GFX), open = () => ['L', 'R'].map((S) => man.skeleton.bone(`eye${S}`).scale[1]);
    let least = 1;
    for (let time = 0; time < 4; time += 0.02) { man.pose({ clip: 'idle', time }); const [l, r] = open(); assert.equal(l, r); least = Math.min(least, l); }
    assert.ok(least < 0.3, `${least}`);
    man.pose({ clip: 'idle', time: 0 });
    assert.deepEqual(open(), [1, 1]);
    man.pose({ clip: 'ko', t: 1 });
    assert.ok(open()[0] < 0.2);
  });
  else test('he has no eyes to blink, so his brows are still while he idles and when he is down', () => {
    const man = make(GFX), brows = man.skeleton.names.filter((n) => /^(eye|brow)[LR]$/.test(n)), at = () => brows.map((n) => { const { rot, move, scale } = man.skeleton.bone(n); return [...rot, ...move, ...scale]; });
    man.pose({ clip: 'idle', time: 0 });
    const still = at();
    for (let time = 0; time < 4; time += 0.05) { man.pose({ clip: 'idle', time }); assert.deepEqual(at(), still, `at ${time.toFixed(2)}`); }
    man.pose({ clip: 'ko', t: 1 });
    assert.deepEqual(at(), still);
  });

  test('a crossfade starts at the one pose and ends at the other, and from a frozen one it never snaps', () => {
    const man = make(GFX), at = () => part(man, 'arm left').position.array.slice(), gap = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
    const walk = { clip: 'walk', time: 0.3 }, run = { clip: 'run', time: 0.4 };
    man.pose(walk); const a = at();
    man.pose(run); const b = at();
    man.pose({ ...run, from: walk, mix: 0 });
    assert.ok(gap(at(), a) < 0.02);
    man.pose({ ...run, from: walk, mix: 1 });
    assert.ok(gap(at(), b) < 1e-6);
    man.pose({ ...run, from: walk, mix: 0.4 }); const c = at();
    man.freeze();
    man.pose({ clip: 'hit', t: 0, from: 'frozen', mix: 0 });
    assert.ok(gap(at(), c) < 0.02);
  });

  for (const [name, build] of Object.entries(GRIPPED)) test(`closes his fist on a ${name}, moves with it, and puts it down`, () => {
    const man = make(GFX), thing = build(GFX), object = thing.group ?? thing;
    man.hold(thing);
    assert.equal(man.held(), thing);
    for (const state of [{ clip: 'idle' }, { clip: 'run', time: 0.3 }, { clip: 'attack', attack: 'slash', t: 0.5 }]) {
      man.pose(state);
      finite(man, name);
      assert.ok(offGrip(thing, knuckles(man, 'R')) < 0.075, `${name} in ${state.clip}: ${offGrip(thing, knuckles(man, 'R'))}`);
    }
    if (thing.handling?.hands === 'two-handed') {
      man.pose({ clip: 'attack', attack: 'chop', t: 0.45 });
      const { secondGrip: bar } = thing, left = knuckles(man, 'L');
      const off = bar && typeof bar === 'object' ? apart(left, new GFX.Vector3(...bar.at).applyMatrix4(object.matrix).toArray()) : offGrip(thing, left);
      assert.ok(off < 0.10, `${name}, his other hand: ${off}`);
    }
    man.release();
    assert.equal(man.held(), null);
    assert.equal(object.parent, null);
  });

  test('has one in each hand, but not when either takes both', () => {
    const man = make(GFX), sword = weapons.createRegularSword(GFX), shield = createShield(GFX), great = weapons.createRegularGreatsword(GFX);
    man.hold(sword).hold(shield, { hand: 'L' });
    assert.deepEqual([man.held('R'), man.held('L')], [sword, shield]);
    man.hold(great);
    assert.deepEqual([man.held('R'), man.held('L')], [great, null]);
    assert.throws(() => man.hold({}, { how: 'grip' }), /gripBounds/);
    assert.throws(() => man.hold(sword, { how: 'teeth' }), /choose grip/);
  });

  test('carries a ball on his palm and a bowling ball, in either hand', () => {
    const man = make(GFX);
    for (const [thing, how, near] of [[ball(), 'palm', 0.10], [createBowlingBall(GFX, { radius: 0.108, widthSegments: 24, heightSegments: 16 }), 'bowl', 0.17]]) for (const hand of ['R', 'L']) {
      man.hold(thing, { hand });
      assert.equal(man.held(hand), thing, how);
      for (const clip of ['idle', 'walk']) {
        man.pose({ clip, time: 0.4 });
        const at = middleOf(thing.group ?? thing), palm = knuckles(man, hand);
        assert.ok(at[1] > palm[1] && apart(at, palm) < near, `${how} in ${hand}, ${clip}: ${apart(at, palm)}`);
      }
      man.release();
    }
  });

  for (const hand of ['L', 'R']) test(`wears a shield on his forearm, ${hand}, and it is clear of his face as he fights and dances`, () => {
    const man = make(GFX), shield = createShield(GFX), palm = `hand${hand}`;
    man.hold(shield, { hand });
    assert.equal(man.held(hand), shield);
    for (const state of [{ clip: 'idle' }, { clip: 'walk', time: 0.3 }, { clip: 'stance' }, { clip: 'attack', attack: 'cross', t: 0.5 }]) {
      man.pose(state);
      finite(man, state.clip);
      const loop = new GFX.Vector3(...shield.strap.loops[hand === 'R' ? 0 : 1]).applyMatrix4(shield.group.matrix).toArray();
      assert.ok(apart(loop, joint(man, palm)) < 0.16, `${state.clip}: ${apart(loop, joint(man, palm))}`);
    }
    man.release();
    assert.equal(shield.group.parent, null);
  });

  test('pinches a coin, and flips it up and catches it again', (t) => {
    // (Its faces are drawn on a canvas.)
    const had = globalThis.document, pen = new Proxy({}, { get: (_, k) => (k === 'getImageData' || k === 'createImageData' ? (_x, _y, w = 4, h = 4) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? () => ({ width: 1 }) : /^create/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
    globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) };
    t.after(() => { if (had === undefined) delete globalThis.document; else globalThis.document = had; });
    const man = make(GFX), coin = createCoin(GFX, { radius: 0.0125 }), object = coin.group ?? coin;
    man.hold(coin, { how: 'pinch' });
    const up = (t) => { man.pose({ clip: 'flip', t, time: t }); return apart(middleOf(object), joint(man, 'index3R')); };
    assert.ok(up(0) < 0.05 && up(1) < 0.05, `${up(0)} ${up(1)}`);
    assert.ok(up(0.44) > 0.3);
  });

  test('reads a book open in both hands, and carries it shut in one', () => {
    const man = make(GFX), book = createBook(GFX, { size: 0.45, pageCount: 8 });
    man.hold(book).pose({ clip: 'read', time: 1 });
    assert.deepEqual([man.held('R'), man.held('L')], [book, book]);
    const at = middleOf(book.group ?? book), head = joint(man, 'head');
    assert.ok(at[2] > 0.2 && at[1] < head[1] && apart(at, knuckles(man, 'L')) < 0.2 && apart(at, knuckles(man, 'R')) < 0.2);
    man.release('L');
    assert.deepEqual([man.held('R'), man.held('L')], [null, null]);
    man.hold(book, { hand: 'L', open: false }).pose({ clip: 'walk', time: 0.3 });
    assert.deepEqual([man.held('R'), man.held('L')], [null, book]);
    assert.ok(apart(middleOf(book.group ?? book), knuckles(man, 'L')) < 0.2);
  });

  const PLAYED = {
    guitar: [createClaudecaster, (h, x) => h.putOn(x), (h, x) => h.remove(x), 'instrument'], bass: [createClaudegear, (h, x) => h.putOn(x), (h, x) => h.remove(x), 'instrument'],
    'drum kit': [createDrumKit, (h, x) => h.sitAt(x), (h) => h.getUp(), 'kit'],
    'loose mic': [createMicrophone, (h, x) => h.singAt(x), (h) => h.leaveMic(), 'microphone'], 'stood mic': [(gfx) => createMicrophone(gfx, { stand: 'boom' }), (h, x) => h.singAt(x), (h) => h.leaveMic(), 'microphone'],
  };
  for (const [name, [build, give, take, key]] of Object.entries(PLAYED)) test(`plays a ${name}, drawn as he is, and leaves it its own again`, () => {
    const man = make(GFX), thing = build(GFX), own = new Map(meshesOf(thing.group).map((m) => [m, m.material]));
    give(man, thing);
    assert.equal(man[key], thing);
    for (const time of [0.4, 1.3]) { man.pose({ clip: key === 'microphone' ? 'sing' : 'play', time }); finite(man, name); }
    for (const [mesh, was] of own) {
      if (!mesh.parent) continue;
      const m = mesh.material;
      assert.ok(m.isShaderMaterial, mesh.name);
      assert.equal(m.transparent, was.transparent);
    }
    assert.ok(meshesOf(thing.group).some((m) => / ink$/.test(m.name) && m.visible), 'a line round it');
    take(man, thing);
    assert.equal(man[key], null);
    for (const m of meshesOf(thing.group)) assert.ok(!/ ink$/.test(m.name) && m.material.isMeshPhysicalMaterial, m.name);
  });

  test('fishes, and takes a helm', () => {
    const man = make(GFX);
    for (const type of ['casting', 'spinning']) for (const work of ['reel', 'fore', 'butt', 'off']) {
      const rod = createRod(GFX, { type }), angling = createAngling(man, rod);
      angling.pose({ time: 1, pitch: 0.8, yaw: 0.3, work, lean: 0.4, bend: 0.3 });
      finite(man, `${type} ${work}`);
      assert.equal(man.held(angling.side), rod);
      assert.ok(apart(knuckles(man, angling.side), upGrip(rod, (rod.gripBounds.bottom + rod.gripBounds.top) / 2)) < 0.30);
      man.release();
    }
    const wheel = { at: [0, 0.85, 0.42], tilt: 0.5, r: 0.17 };
    atHelm(man, { wheel, steer: 0.3, seat: 0.45 });
    for (const S of ['L', 'R']) assert.ok(Math.abs(apart(knuckles(man, S), wheel.at) - wheel.r) < 0.08, `${S}: ${apart(knuckles(man, S), wheel.at)}`);
  });

  test('his hands are held in any shape asked for, whatever the clip', () => {
    const man = make(GFX), shapes = new Set();
    for (const hands of DRAWN_HANDS) { man.setStyle({ hands }).pose({ clip: 'idle', time: 0 }); shapes.add(joint(man, 'middle3L').map((v) => v.toFixed(3)).join()); }
    assert.ok(shapes.size > DRAWN_HANDS.length / 2);
  });

  test('his colors and line can be changed, and unknown ones are refused', () => {
    const man = make(GFX, { look: { ink: '#203080' } });
    assert.equal(man.look.ink, '#203080');
    man.setLook({ [cloth]: '#aa2020' }).setLook({ [cloth]: null, ink: null });
    assert.deepEqual(man.look, { ...look });
    assert.throws(() => man.setLook({ gi: '#fff' }), /no color gi/);
    man.setInk(0);
    assert.ok(man.parts.every((p) => !p.line?.mesh || !p.line.mesh.visible));
  });
});

test('Senator Banhammer is black on white, his mouth open as he is drawn and shutting between words', () => {
  assert.ok(Object.values(SENATOR_LOOK).every((c) => c === '#ffffff' || c === '#000000'));
  const man = createSenatorBanhammer(GFX), jaw = (state) => { man.pose(state); return man.skeleton.bone('jaw').rot[0]; };
  assert.equal(jaw({ clip: 'idle', time: 0, turns: SENATOR_DRAWN }), 0);
  const said = Array.from({ length: 60 }, (_, i) => jaw({ clip: 'talk', time: i * 0.05 }));
  assert.ok(Math.min(...said) < -0.15 && Math.max(...said) > Math.min(...said) + 0.1, `${Math.min(...said)} to ${Math.max(...said)}`);
});

test('Senator Burnout is black on white, turned as he was drawn, his mouth shut until he speaks', () => {
  assert.ok(Object.values(BURNOUT_LOOK).every((c) => c === '#ffffff' || c === '#000000'));
  const man = createSenatorBurnout(GFX), jaw = (state) => { man.pose(state); return man.skeleton.bone('jaw').rot[0]; };
  const turned = (bone, state) => { man.pose(state); return man.skeleton.bone(bone).rot[1]; }, idle = { clip: 'idle', time: 0 };
  assert.equal(jaw(idle), 0);
  for (const bone of ['root', 'head']) assert.ok(Math.abs(turned(bone, { ...idle, turns: BURNOUT_DRAWN }) - turned(bone, idle) - BURNOUT_DRAWN[bone][1]) < 1e-6, bone);
  assert.ok(Math.max(...Array.from({ length: 60 }, (_, i) => jaw({ clip: 'talk', time: i * 0.05 }))) > 0.08);
});

for (const [who, make] of [['the Accountant', createAccountant], ['Senator Burnout', createSenatorBurnout]]) test(`the mouth of ${who} opens in front of his face, not behind it`, () => {
  const man = make(GFX), mouth = part(man, 'mouth').position.array, face = part(man, 'face').position.array;
  const tall = (state) => { man.pose(state); let lo = Infinity, hi = -Infinity; for (let i = 1; i < mouth.length; i += 3) { lo = Math.min(lo, mouth[i]); hi = Math.max(hi, mouth[i]); } return hi - lo; };
  const shut = tall({ clip: 'idle', time: 0 }), open = tall({ clip: 'yell', time: 0.5 });
  assert.ok(open > shut + 0.012, `${shut} to ${open}`);
  for (let i = 0; i < mouth.length; i += 3) {
    for (let k = 0; k < face.length; k += 3) {
      if (Math.hypot(face[k] - mouth[i], face[k + 1] - mouth[i + 1]) < 0.002) assert.ok(face[k + 2] < mouth[i + 2] + 0.001, `his skin is ${face[k + 2] - mouth[i + 2]} in front of it`);
    }
  }
});

test('what is an edge from one side only is drawn from there, wherever his head is turned, for both renderers', () => {
  for (const make of [createAccountant, createSenatorBanhammer, createSenatorBurnout]) {
    const man = make(GFX), { mesh } = part(man, 'jaw his left'), { uToward, uShown, uFrom } = mesh.material.uniforms, idle = { clip: 'idle', time: 0 };
    const way = (turns) => { man.pose({ ...idle, turns }); return uToward.value.toArray(); };
    const [ahead, left] = [way({}), way({ head: [0, Math.PI / 2, 0] })];
    assert.ok(ahead[0] > 0.9, 'off to his left');
    assert.ok(left[2] < -0.8, 'and behind him once he has looked that way');
    assert.ok(uShown.value.x < uShown.value.y && uFrom.value.y > 1.4);
    for (const { mesh: { material } } of man.parts.filter((p) => p.data.view)) {
      assert.match(material.glsl.vertex, /shown\(\)/);
      assert.match(material.wgsl, /shown\(\)/);
    }
  }
});

for (const [who, make] of [['Paint Guy', createPaintGuy], ['Open Source Jesus', createOpenSourceJesus]]) test(`the washes, strokes and lines of ${who} are written for both renderers, on him and on what he holds`, () => {
  const man = make(GFX), rod = createRod(GFX), guitar = createClaudecaster(GFX);
  man.hold(rod);
  man.setPixelRatio(2).pose({ clip: 'idle', time: 1 });
  const seen = new Map();
  const take = () => man.group.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (m.isShaderMaterial) seen.set(m, o); });
  take();
  man.release().putOn(guitar);
  take();
  assert.ok(seen.size > 20);
  for (const [m, mesh] of seen) {
    const key = { kind: 'custom', output: 'srgb', material: m.id, vertexColors: m.vertexColors };
    assert.match(moduleSource(key, m), /@fragment fn fs/);
    assert.equal(/#define USE_COLOR\b/.test(programSources(key, m)[0]), Boolean(m.vertexColors), m.name);
    if (m.vertexColors) assert.ok(mesh.geometry.attributes.color, mesh.name);
    // The uniforms are the same in each: every one named in the one is in the other.
    for (const u of Object.keys(m.uniforms).filter((u) => m.uniforms[u].value !== null && !m.uniforms[u].value?.isTexture)) assert.equal(new RegExp(`\\b${u}\\b`).test(m.glsl.vertex + m.glsl.fragment), new RegExp(`\\b${u}\\b`).test(m.wgsl), `${m.name}: ${u}`);
  }
});

test('the pen line is as wide on WebGPU, where a pass is drawn upside down and its projection\'s y is negative', () => {
  const color = new GFX.Color('#000000');
  for (const material of [outline(GFX, { color, width: 0.004 }), stroke(GFX, { color })]) assert.match(material.wgsl, /abs\(object\.projectionMatrix\[1\]\[1\]\)/, material.name);
});
