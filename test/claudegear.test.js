import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import {
  BASS_BODY_WOODS, BASS_COLORS, BASS_FRETBOARDS, BASS_NECK_WOODS, BASS_PICKUP_LAYOUTS, BASS_PICKUPS, BURSTS, CLAUDEGEAR_DIMENSIONS, createClaudegear, FINISHES,
} from '../src/instruments/index.js';
import { fretAt, FRETS, NUT_WIDTH, SCALE, STRINGS, stringX } from '../src/instruments/claudegear/layout.js';
import { neckBack } from '../src/instruments/claudegear/neck.js';
import { createHuman, createInkMan, createRobot, createShonen } from '../src/people/index.js';
import { METALS } from '../src/props/metalglobe.js';

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} should be ${b} ± ${by}`);
const boxOf = (o) => { o.updateMatrixWorld(true); return new GFX.Box3().setFromObject(o); };
const partsOf = (thing) => { const out = []; thing.group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

function sound(mesh) {
  const { position, normal } = mesh.geometry.attributes, index = mesh.geometry.index.array;
  assert.ok(index.length > 0 && index.length % 3 === 0, mesh.name);
  assert.ok(position.array.every(Number.isFinite), `${mesh.name} positions`);
  let top = 0;
  for (const i of index) if (i > top) top = i;
  assert.ok(top < position.count, `${mesh.name} index`);
  for (let k = 0; k < index.length; k += 7) { const i = index[k]; near(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)), 1, 0.02, `${mesh.name} normal ${i}`); }
}

test('a Claudegear has an SR bass’s measurements, in meters, standing on its strap button', () => {
  const bass = createClaudegear(GFX), d = bass.dimensions, box = boxOf(bass.group);
  assert.equal(d, CLAUDEGEAR_DIMENSIONS);
  near(d.scaleLength, 0.864, 1e-6, 'a 34 inch scale');
  near(d.nutWidth, 0.038, 1e-6, 'a 38 mm nut');
  near(d.fretboardRadius, 0.305, 1e-6, 'a 305 mm radius');
  near(2 * -stringX(0, 0), 57, 1e-6, 'strings 19 mm apart at the bridge');
  near(box.min.y, 0, 1e-3, 'the end button on the ground');
  near(box.max.y - box.min.y, d.overallLength + 0.012, 0.004, 'overall length, button and all');
  // 19.5 mm deep at the first fret and 21.5 at the twelfth, fingerboard and all.
  near(neckBack(fretAt(12)) - neckBack(fretAt(1)), -2, 0.05, 'the neck’s taper');
  assert.equal(NUT_WIDTH, 38);
});

test('its frets divide the scale in equal temperament, two octaves of them', () => {
  assert.equal(FRETS, 24);
  near(fretAt(12), SCALE / 2, 1e-6, 'the octave is half way');
  near(fretAt(24), SCALE / 4, 1e-6, 'and the next half way again');
});

test('every part is sound geometry: finite, indexed in range, with unit normals', () => {
  for (const pickups of Object.keys(BASS_PICKUP_LAYOUTS)) for (const mesh of partsOf(createClaudegear(GFX, { pickups }))) sound(mesh);
});

test('any color, by name or by hex, and each finish', () => {
  const bass = createClaudegear(GFX);
  for (const [name, { hex, finish }] of Object.entries(BASS_COLORS)) {
    const { info } = bass.setColor(name);
    assert.deepEqual([info.color, info.finish], [hex, finish], name);
  }
  assert.equal(bass.setColor('#123456').info.color, '#123456');
  for (const finish of FINISHES) assert.deepEqual(bass.setFinish(finish).info.burst, BURSTS[finish] ? [...BURSTS[finish]] : null);
  assert.throws(() => bass.setColor('beige-ish'), /color must be/);
  assert.throws(() => createClaudegear(GFX, { burst: ['#ffffff', '#000000'] }), /burst finish/);
});

test('its woods change what it is made of and what it weighs', () => {
  const bass = createClaudegear(GFX);
  for (const wood of Object.keys(BASS_BODY_WOODS)) {
    const { mass, bodyWood } = bass.setBodyWood(wood).info;
    assert.equal(bodyWood, wood);
    assert.ok(mass > 2.6 && mass < 4.8, `${wood}: ${mass} kg`);
  }
  for (const wood of Object.keys(BASS_NECK_WOODS)) assert.equal(bass.setNeckWood(wood).info.neckWood, wood);
  for (const wood of Object.keys(BASS_FRETBOARDS)) assert.equal(bass.setFretboard(wood).info.fretboard, wood);
  assert.throws(() => bass.setNeckWood('balsa'), /no neck wood called balsa/);
});

test('pickups by layout or slot by slot, with nothing left behind by a change', () => {
  const bass = createClaudegear(GFX, { pickups: 'PJ' }), named = () => partsOf(bass).filter((m) => / pickup /.test(m.name)).map((m) => m.name).sort();
  assert.deepEqual(bass.info.pickups, { neck: 'split coil', bridge: 'jazz single' });
  const before = named();
  for (const kind of Object.keys(BASS_PICKUPS)) assert.equal(bass.setPickups({ bridge: kind }).info.pickups.bridge, kind);
  assert.ok(!named().some((n) => n.startsWith('bridge')), 'none is none');
  assert.deepEqual(bass.setPickups('PJ') && named(), before);
  assert.throws(() => bass.setPickups({ middle: 'soapbar' }), /no pickup slot called middle/);
});

test('the rest of it: metal, knobs, controls, strap, strings', () => {
  const bass = createClaudegear(GFX);
  for (const metal of ['black', ...Object.keys(METALS)]) assert.equal(bass.setHardware(metal).info.hardware, metal);
  assert.equal(bass.setKnobColor('#ffffff').setKnobColor(null).info.knobColor, null);
  assert.deepEqual(bass.setControls({ bass: 8, eq: false, frequency: 3 }).info.controls, { volume: 10, balance: 5, bass: 8, mid: 5, treble: 5, eq: false, frequency: 3 });
  assert.throws(() => bass.setControls({ mid: 11 }), RangeError);
  assert.throws(() => bass.setStrap('red'), TypeError);
  assert.deepEqual(bass.info.strings.map((s) => s.note), ['E1', 'A1', 'D2', 'G2']);
});

/** The root, its fifth and its octave in each bar: [string, fret]. */
const HELD = [
  [0.4, { index: [0, 5], ring: [1, 7], pinky: [2, 7] }], [2.4, { index: [0, 8], ring: [1, 10], pinky: [2, 10] }],
  [4.4, { index: [0, 3], ring: [1, 5], pinky: [2, 5] }], [6.4, { index: [1, 5], ring: [2, 7], pinky: [3, 7] }],
];
/** Some of the notes: when, in beats, on which string, and by which finger. */
const PLUCKED = [[1, 0, 'middle'], [1.5, 2, 'index'], [3, 1, 'index'], [5.5, 2, 'index'], [13, 1, 'middle'], [15, 2, 'index']];
for (const [name, make] of Object.entries({ man: () => createHuman(GFX), woman: () => createHuman(GFX, { sex: 'female' }), robot: () => createRobot(GFX), shonen: () => createShonen(GFX), ink: () => createInkMan(GFX) })) {
  test(`${name}: plays the line, one hand on the frets and two fingers on the strings`, () => {
    const person = make(), bass = createClaudegear(GFX), k = person.skeleton;
    const inBass = (p) => new GFX.Vector3(...p).applyMatrix4(bass.group.matrix.clone().invert()).toArray(), at = (n) => k.pivots[k.index.get(n)];
    const tip = (finger, S) => { const b = at(`${finger}2${S}`), c = at(`${finger}3${S}`); return inBass(k.point(`${finger}3${S}`, c.map((v, i) => v + (v - b[i]) * 1.08))); };
    person.putOn(bass);
    for (const [time, fingers] of HELD) {
      person.pose({ clip: 'play', time });
      for (const [finger, [string, fret]] of Object.entries(fingers)) {
        const p = tip(finger, 'L'), to = bass.sling.fretted(string, fret);
        assert.ok(Math.abs(p[0] - to[0]) < 0.0075, `${finger} at ${time}s is ${((p[0] - to[0]) * 1000).toFixed(1)} mm across from string ${string}`);
        assert.ok(p[2] - to[2] > 0.001 && p[2] - to[2] < 0.0105, `${finger} at ${time}s is ${((p[2] - to[2]) * 1000).toFixed(1)} mm over it`);
        assert.ok(Math.abs(p[1] - to[1]) < 0.016, `${finger} at ${time}s is ${((p[1] - to[1]) * 1000).toFixed(1)} mm along it`);
      }
    }
    for (const [beat, string, finger] of PLUCKED) {
      // From one side of the string to the other as the note sounds.
      const side = (b) => { person.pose({ clip: 'play', time: b / 2 }); const p = tip(finger, 'R'), to = bass.sling.string(string, p[1] - bass.sling.string(0, 0)[1]); assert.ok(Math.abs(p[2] - to[2]) < 0.012, `${finger} at beat ${b}: ${((p[2] - to[2]) * 1000).toFixed(1)} mm off`); return p[0] - to[0]; };
      const before = side(beat - 0.08), after = side(beat + 0.05);
      assert.ok(before > 0 && after < 0, `beat ${beat}: ${finger} from ${(before * 1000).toFixed(1)} to ${(after * 1000).toFixed(1)} mm of string ${STRINGS[string].note}`);
    }
  });
}
