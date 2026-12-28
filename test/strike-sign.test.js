import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import * as People from '../src/people/index.js';
import * as Props from '../src/props/index.js';
import { HANDS } from '../src/weapons/categories.js';
import { tonesOf } from '../src/props/strike-sign/art.js';
import { layoutMessage } from '../src/props/strike-sign/lettering.js';
import {
  SIGN_BOARDS, SIGN_HANDLES, SIGN_LAYOUTS, SIGN_LETTERINGS, SIGN_SHAPES, STRIKE_SIGNS, STRIKE_SIGN_DIMENSIONS, STRIKE_SIGN_NAMES, assetViewer, createStrikeSign, signControls,
} from '../src/props/strike-sign.js';

const boxOf = (object) => { object.updateMatrixWorld(true); return new GFX.Box3().setFromObject(object); };
const meshesOf = (sign) => { const out = {}; sign.group.traverse((o) => { if (o.isMesh) out[o.name] = o; }); return out; };
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

test('a strike sign is built at real size, standing on its butt with the board at the far end', () => {
  const sign = createStrikeSign(GFX), box = boxOf(sign.group), d = sign.dimensions;
  assert.equal(STRIKE_SIGN_DIMENSIONS.unit, 'm');
  assert.equal(d.unit, 'm');
  near(box.min.y, 0, 1e-6, 'the butt is at the origin');
  near(box.max.y, d.overallLength, 0.002, 'the board stands highest');
  near(box.max.x - box.min.x, 0.711, 0.003, 'a sheet of poster board is 28 inches across');
  near(boxOf(meshesOf(sign).board).min.y, d.handleLength, 0.002, 'the board starts where the handle ends');
  assert.ok(box.max.z - box.min.z < 0.06, 'and is flat');
});

test('every shape, board and handle is a closed board, wound the way it faces', () => {
  for (const shape of Object.keys(SIGN_SHAPES)) for (const board of Object.keys(SIGN_BOARDS)) for (const back of [null, 'BACK']) {
    const handle = Object.keys(SIGN_HANDLES)[back ? 1 : 0], sign = createStrikeSign(GFX, { shape, board, back, handle, wear: 1 }), meshes = meshesOf(sign);
    near(sign.dimensions.boardWidth, SIGN_SHAPES[shape].width, 1e-9, shape);
    assert.equal(Boolean(meshes['board behind']), back !== null, 'a message on the back has a board of its own');
    assert.equal(Boolean(meshes.tape), back === null, 'and a single board is taped to the stick');
    for (const mesh of Object.values(meshes)) {
      const { position: { array: P }, normal: { array: N }, uv: { array: U } } = mesh.geometry.attributes, I = mesh.geometry.index.array;
      assert.ok(P.every(Number.isFinite) && N.every(Number.isFinite) && U.every(Number.isFinite), `${shape} ${mesh.name} is all numbers`);
      let wrong = 0;
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => I[t + k] * 3), u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
        const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        if (g.reduce((s, n, k) => s + n * (N[a + k] + N[b + k] + N[c + k]), 0) < 0) wrong++;
      }
      assert.equal(wrong, 0, `${shape} ${mesh.name}: faces wound against their normals`);
    }
    sign.dispose();
  }
});

test('any message fits its board, in every lettering and layout', () => {
  const long = 'We have been at this table since the spring and we will be on this sidewalk until the work is paid for';
  const said = ['', '   ', 'NO', 'ON\n*STRIKE*', '¡Sí se puede!', 'Überstunden? Nein, danke — 100%', '🔥 HOT LABOR SUMMER 🔥', 'Supercalifragilisticexpialidocious', long, 'A\nB\nC\nD\nE\nF\nG\nH', '*unclosed', '日本語 ストライキ', '$$$ & #1 @work (now)'];
  for (const lettering of SIGN_LETTERINGS) for (const layout of SIGN_LAYOUTS) for (const message of said) {
    const width = 0.6, height = 0.48, put = layoutMessage(message, { width, height, lettering, layout }), what = `${lettering}, ${layout}: ${message}`;
    assert.ok(put.height <= height + 1e-6, `${what} is ${put.height} high`);
    for (const l of put.lines) assert.ok(l.wide <= width + 1e-6 && l.wide > 0, `${what}: ${l.text} is ${l.wide} wide`);
    if (!message.trim()) assert.equal(put.lines.length, 0, 'a blank board is blank');
    else assert.equal(put.lines.map((l) => l.text).join('').replace(/\s/g, ''), put.lines.length ? message.replace(/\s/g, '').replace(/\*/g, message === '*unclosed' ? '*' : '') : '', `${what}: every letter of it is there`);
  }
});

test('a new line is a new line, and what is starred is in the second color', () => {
  const put = layoutMessage('ON\n*STRIKE*', { width: 0.6, height: 0.48, lettering: 'marker', layout: 'poster' });
  assert.deepEqual(put.lines.map((l) => l.text), ['ON', 'STRIKE']);
  assert.ok(put.lines[0].letters.every((l) => !l.accent) && put.lines[1].letters.every((l) => l.accent), 'only the starred word');
  assert.ok(put.lines[0].size > put.lines[1].size, 'and on a poster a short line is a big one');
});

test('what it says changes in place, one part or many, and a design makes it again', () => {
  const sign = createStrikeSign(GFX, { message: 'one' }), { group } = sign;
  assert.equal(sign.design.message, 'one');
  sign.setMessage('two\nlines').setBack('behind').setInk('#112233').setLettering('block').setShape('octagon').setBoard('plywood').setHandle('dowel').setHandleLength(0.8).setWear(0.7).setEmblem('fist').setBorder('double').setBoardColor('#ffcc00');
  assert.equal(sign.group, group, 'it is the same sign');
  assert.equal(sign.dimensions.handleLength, 0.8);
  assert.match(sign.info.Board, /plywood, both sides/);
  const again = createStrikeSign(GFX, sign.design);
  assert.deepEqual(again.design, sign.design);
  assert.deepEqual(again.dimensions, sign.dimensions);
  sign.setBack(null);
  assert.ok(!meshesOf(sign)['board behind'] && meshesOf(sign).tape, 'the back board comes off');
  for (const name of STRIKE_SIGN_NAMES) assert.equal(sign.set(STRIKE_SIGNS[name]).design.message, STRIKE_SIGNS[name].message);
});

test('what is not a choice is refused, and nothing is changed by it', () => {
  const sign = createStrikeSign(GFX), before = sign.design;
  assert.throws(() => sign.setMessage(42), TypeError);
  assert.throws(() => sign.setLettering('crayon'), /choose marker, brush, block/);
  assert.throws(() => sign.set({ message: 'half done', ink: 'red' }), TypeError);
  assert.throws(() => sign.set({ color: '#ffffff' }), /a sign has no color/);
  assert.throws(() => sign.setHandleLength(3), RangeError);
  assert.throws(() => sign.setWear(NaN), RangeError);
  assert.deepEqual(sign.design, before);
  assert.throws(() => createStrikeSign(GFX, { shape: 'blob' }), RangeError);
  assert.throws(() => createStrikeSign(null), TypeError);
});

test('a pen with two tones tells the lettering from the board', () => {
  const tone = (l, [dark, pale]) => (l < dark ? 'ink' : l < pale ? 'hatch' : 'paper');
  const [white, black, red, darkRed] = [0.9, 0.008, 0.128, 0.1];
  const onWhite = tonesOf('#f4f2ea', ['#17171a', '#c4161c']);
  assert.deepEqual([white, black, red].map((l) => tone(l, onWhite)), ['paper', 'ink', 'ink'], 'red on white is as black as black');
  const onRed = tonesOf('#c4161c', ['#fbf6ea', '#fbf6ea']);
  assert.deepEqual([red, white].map((l) => tone(l, onRed)), ['ink', 'paper'], 'white on red is left white');
  assert.deepEqual([darkRed, white, black].map((l) => tone(l, tonesOf('#b3121a', ['#fdf7e8', '#111111']))), ['hatch', 'paper', 'ink'], 'both on red, and the red is hatched');
});

const FIGURES = {
  man: () => People.createHuman(GFX), woman: () => People.createHuman(GFX, { sex: 'female' }), robot: () => People.createRobot(GFX), shonen: () => People.createShonen(GFX),
  'ink man': () => People.createInkMan(GFX), 'Paint Guy': () => People.createPaintGuy(GFX), 'Open Source Jesus': () => People.createOpenSourceJesus(GFX),
};
const HANDS_ON = [HANDS.ONE, HANDS.TWO];
/** Where the sign is, as held: its stick's way, its front's, and the middle of it at height `y`. */
const heldAt = (sign) => { const e = sign.group.matrix.elements; return { up: e.slice(4, 7), front: e.slice(8, 11), at: (y) => [0, 1, 2].map((k) => e[12 + k] + e[4 + k] * y) }; };

for (const [name, make] of Object.entries(FIGURES)) test(`the ${name} carries it over the head, upright and facing forward, and no clip shakes it`, () => {
  const man = make();
  for (const hands of HANDS_ON) for (const hand of ['R', 'L']) {
    const sign = createStrikeSign(GFX, { hands });
    man.release('R'); man.release('L');
    man.hold(sign, { hand });
    assert.equal(man.held(hand), sign);
    for (const clip of ['idle', 'walk', 'run', 'talk', 'yell', 'win', 'wave', 'sit', 'slouch', 'stance']) {
      let was = null;
      for (let i = 0; i < 5; i++) {
        man.pose({ clip, time: 2 + i / 60, stance: 'boxing' });
        const { up, front, at } = heldAt(sign), what = `${hands} ${hand} ${clip}`, top = at(1.2);
        assert.ok(up[1] > 0.98, `${what}: upright (${up[1]})`);
        assert.ok(front[2] > 0.8, `${what}: facing forward (${front[2]})`);
        assert.ok(at(sign.dimensions.handleLength)[1] > man.skeleton.point('head', man.skeleton.pivots[man.skeleton.index.get('head')])[1] + 0.12, `${what}: the board is over the head`);
        if (was) assert.ok(Math.hypot(...top.map((v, k) => v - was[k])) < 0.035, `${what}: steady (${Math.hypot(...top.map((v, k) => v - was[k]))})`);
        was = top;
      }
    }
    // In that hand's fist, by the tape, and in both if it is made for both.
    man.pose({ clip: 'idle', time: 1 });
    const y = Math.max((sign.gripBounds.bottom + sign.gripBounds.top) / 2, sign.gripBounds.top - 0.05), O = hand === 'R' ? 'L' : 'R';
    const fistFrom = (S, h) => { const p = man.skeleton.point(`middle1${S}`, man.skeleton.pivots[man.skeleton.index.get(`middle1${S}`)]), q = heldAt(sign).at(h); return Math.hypot(...p.map((v, k) => v - q[k])); };
    assert.ok(fistFrom(hand, y) < 0.07, `${hands} ${hand}: in the fist (${fistFrom(hand, y)})`);
    if (hands === HANDS.TWO) assert.ok(fistFrom(O, y - sign.secondGrip) < 0.07, `${hand}: and the other (${fistFrom(O, y - sign.secondGrip)})`);
    else assert.ok(fistFrom(O, y) > 0.2, 'the other hand is free');
  }
});

test('it is swung in an attack, and put up again, without a jump at either end', () => {
  for (const make of [FIGURES.man, FIGURES['ink man'], FIGURES.shonen]) {
    const man = make(), sign = createStrikeSign(GFX);
    man.hold(sign);
    let low = 1;
    for (let i = 0; i <= 40; i++) { man.pose({ clip: 'attack', attack: 'slash', t: i / 40, time: i / 40 }); low = Math.min(low, heldAt(sign).up[1]); if (i === 0 || i === 40) assert.ok(heldAt(sign).up[1] > 0.98, 'up at both ends'); }
    assert.ok(low < 0.5, 'and down for the blow');
    // From one clip to the next, and from a pose frozen half way.
    let was = null;
    const step = (state) => { man.pose(state); const top = heldAt(sign).at(1.2); if (was) assert.ok(Math.hypot(...top.map((v, k) => v - was[k])) < 0.3, `no jump (${JSON.stringify(state)})`); was = top; };
    step({ clip: 'idle', time: 1 });
    man.freeze();
    for (let i = 0; i <= 20; i++) step({ clip: 'cast', t: 0.5, time: 1, from: 'frozen', mix: i / 20 });
    for (let i = 0; i <= 20; i++) step({ clip: 'walk', time: 1, from: { clip: 'cast', t: 0.5, time: 1 }, mix: i / 20 });
  }
});

test('its message can be changed in the hand, and it is given back whole', () => {
  const man = FIGURES['ink man'](), sign = createStrikeSign(GFX);
  man.hold(sign);
  man.pose({ clip: 'walk', time: 0.4 });
  sign.set({ message: 'NEW\n*TERMS*', shape: 'round', back: 'SAME\nCREW' });
  man.pose({ clip: 'walk', time: 0.5 });
  assert.equal(sign.group.parent, man.group);
  man.release('R');
  assert.equal(sign.group.parent, null);
  const { board } = meshesOf(sign);
  assert.equal(board.material[0], sign.materials.front, 'its own materials are back');
  assert.ok(!Object.keys(meshesOf(sign)).some((n) => n.endsWith(' ink')), 'and no line is left on it');
});

test('it is on the props shelf and in the viewer, every choice live', () => {
  assert.equal(Props.createStrikeSign, createStrikeSign);
  assert.equal(assetViewer.id, 'strike-sign');
  const built = assetViewer.build({ GFX }), field = (label) => built.ui.find((c) => c.label === label);
  field('Message').set('HOLD / *THE LINE*');
  assert.equal(built.design.message, 'HOLD\n*THE LINE*', 'a slash is a new line in a one-line box');
  assert.equal(field('Message').get(), 'HOLD / *THE LINE*');
  field('Back says').set('  ');
  assert.equal(built.design.back, null);
  for (const c of built.ui) if (c.get) { const v = c.get(); c.set(v); assert.notEqual(v, undefined, c.label); }
  // With no sign in the hand, its controls have something to show and nothing to change.
  for (const c of signControls(() => null)) { if (c.get) assert.notEqual(c.get(), undefined, c.label); c.set(c.get?.() ?? 'honk'); }
});

test('it lets go of all it made', () => {
  const sign = createStrikeSign(GFX), gone = new Set(), all = [...Object.values(sign.materials), ...Object.values(meshesOf(sign)).map((m) => m.geometry)];
  for (const it of all) it.addEventListener('dispose', () => gone.add(it));
  sign.dispose();
  assert.equal(gone.size, all.length);
});
