import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createClaudecaster, createClaudegear, createPart, createTune } from '../src/instruments/index.js';
import { createHuman, createRobot, createShonen } from '../src/people/index.js';
import * as ANGST_MALE from '../src/people/shonen/angst_male.js';
import * as ANGST_FEMALE from '../src/people/shonen/angst_female.js';
import * as heroine from '../src/people/shonen/heroine.js';
import * as MODEL_XX from '../src/people/shonen/model_xx.js';

const chord = (text) => [...text].map((c) => (c === 'x' ? null : Number(c)));
const down = ({ fret, shape }) => Object.fromEntries(Object.entries(shape).filter(([, to]) => !to[2]).map(([f, [string, past]]) => [f, [string, fret + past]]));
const fingersOf = (text) => down(createPart({ round: 4, notes: [{ beat: 0, frets: chord(text) }] }).holds[0]);

test('chords are fingered as the books have them', () => {
  assert.deepEqual(fingersOf('022100'), { index: [3, 1], middle: [1, 2], ring: [2, 2] }, 'E');
  assert.deepEqual(fingersOf('x02210'), { index: [4, 1], middle: [2, 2], ring: [3, 2] }, 'A minor');
  assert.deepEqual(fingersOf('x32010'), { index: [4, 1], middle: [2, 2], ring: [1, 3] }, 'C');
  assert.deepEqual(fingersOf('133211'), { index: [0, 1], middle: [3, 2], ring: [1, 3], pinky: [2, 3] }, 'F, a barre');
  assert.deepEqual(fingersOf('577xxx'), { index: [0, 5], ring: [1, 7], pinky: [2, 7] }, 'a power chord on A');
});

test('a run up a scale stays in one place, a finger to a fret, and goes no further than it must', () => {
  const scale = [[1, 5], [1, 7], [1, 8], [2, 5], [2, 7], [3, 5], [3, 7], [3, 8]];
  const { holds, strokes } = createPart({ round: 4, notes: scale.map(([string, fret], i) => ({ beat: i / 2, string, fret })) });
  assert.deepEqual(new Set(holds.map((h) => h.fret)), new Set([5]));
  assert.deepEqual(holds.map((h) => Object.keys(down(h))[0]), ['index', 'ring', 'pinky', 'index', 'ring', 'index', 'ring', 'pinky']);
  assert.deepEqual(strokes.map((s) => s.stroke), ['down', 'up', 'down', 'up', 'down', 'up', 'down', 'up']);
});

test('notes picked out of a chord leave the hand on all of it', () => {
  const hold = chord('x32010'), part = createPart({ round: 4, notes: [[1, 3], [2, 2], [3, 0], [4, 1]].map(([string, fret], i) => ({ beat: i, string, fret, hold })) });
  for (const h of part.holds) assert.deepEqual(down(h), { index: [4, 1], middle: [2, 2], ring: [1, 3] });
  assert.deepEqual(part.strokes.map((s) => [s.low, s.high]), [[1, 1], [2, 2], [3, 3], [4, 4]]);
  assert.throws(() => createPart({ round: 4, notes: [{ beat: 0, string: 1, fret: 5, hold }] }), /those that sound/);
});

test('what nobody could play is refused', () => {
  const part = (note, more) => () => createPart({ round: 4, notes: [{ beat: 0, ...note }], ...more });
  assert.throws(part({ frets: chord('1xxxx9') }), /no hand reaches/);
  assert.throws(part({ frets: chord('123455') }), /no hand/);
  assert.throws(part({ string: 6, fret: 1 }), /string of 6/);
  assert.throws(part({ string: 0, fret: 30 }), /whole numbers/);
  assert.throws(part({ beat: 4, string: 0, fret: 3 }), /not in a round/);
  assert.throws(part({ string: 0, fret: 3, stroke: 'sideways' }), /'down' or 'up'/);
  assert.throws(() => createPart({ round: 4, notes: [{ beat: 0, string: 0, fret: 1 }, { beat: 0, string: 1, fret: 1 }] }), /two notes/);
  const man = createShonen(GFX), bass = createPart({ round: 4, strings: 4, notes: [{ beat: 0, string: 0, fret: 3 }] });
  man.putOn(createClaudecaster(GFX));
  assert.throws(() => man.pose({ clip: 'play', time: 0, part: bass }), /for 4 strings, and a claudecaster has 6/);
});

const FIGURES = { shonen: () => createShonen(GFX), heroine: () => createShonen(GFX, { figure: heroine }), xx: () => createShonen(GFX, { figure: MODEL_XX }), angst_male: () => createShonen(GFX, { figure: ANGST_MALE }), angst_female: () => createShonen(GFX, { figure: ANGST_FEMALE }), man: () => createHuman(GFX), robot: () => createRobot(GFX) };
const tipIn = (person, thing) => {
  const k = person.skeleton, at = (n) => k.pivots[k.index.get(n)];
  return (finger, S) => { const b = at(`${finger}2${S}`), c = at(`${finger}3${S}`); return new GFX.Vector3(...k.point(`${finger}3${S}`, c.map((v, i) => v + (v - b[i]) * 1.08))).applyMatrix4(thing.group.matrix.clone().invert()).toArray(); };
};
/** Every finger that is down is on its own string, at its own fret, from the moment its note sounds until it has to leave for the next. */
function fretted(person, thing, part, what) {
  const tip = tipIn(person, thing);
  for (const [i, h] of part.holds.entries()) {
    const next = part.holds[i + 1]?.beat ?? part.round;
    for (const beat of [h.beat + 0.002, h.beat + (next - h.beat) * 0.3]) {
      person.pose({ clip: 'play', time: beat / 2, part });
      for (const [finger, [string, fret]] of Object.entries(down(h))) {
        const p = tip(finger, 'L'), to = thing.sling.fretted(string, fret), [x, y, z] = p.map((v, a) => (v - to[a]) * 1000), say = `${what}: ${finger} on string ${string}, fret ${fret}, at beat ${beat}`;
        assert.ok(Math.abs(x) < 6.5, `${say} is ${x.toFixed(1)} mm across`);
        // (A robot's fingers are twice as thick, and crowd each other.)
        assert.ok(Math.abs(y) < (what === 'robot' ? 11 : 9), `${say} is ${y.toFixed(1)} mm along`);
        assert.ok(z > 1 && z < 10.5, `${say} is ${z.toFixed(1)} mm over it`);
      }
    }
  }
}
const LEAD = createPart({ round: 8, notes: [
  { beat: 0, frets: chord('577xxx') }, { beat: 0.5, frets: chord('577xxx'), mute: true }, { beat: 1, frets: chord('355433') }, { beat: 1.5, frets: chord('355433') }, { beat: 2, string: 4, fret: 5 }, { beat: 2.5, string: 4, fret: 8 }, { beat: 3, string: 5, fret: 5 }, { beat: 3.5, string: 5, fret: 8 },
  { beat: 4, string: 3, fret: 14, long: 1, shake: true }, { beat: 5, string: 4, fret: 15 }, { beat: 5.25, string: 4, fret: 12 }, { beat: 5.5, string: 3, fret: 14 }, { beat: 6.5, frets: chord('022100') }, { beat: 7, string: 0, fret: 0 }] });
const LOW = createPart({ round: 8, strings: 4, notes: [[0, 0, 5], [0.5, 0, 5], [1, 1, 7], [1.5, 2, 7], [2, 0, 1], [2.5, 0, 1], [3, 0, 3], [3.5, 1, 2], [4, 1, 3], [4.25, 1, 3], [4.5, 2, 5], [4.75, 2, 5], [5, 3, 5], [6, 2, 9], [7, 3, 12]].map(([beat, string, fret]) => ({ beat, string, fret })) });

for (const [name, make] of Object.entries(FIGURES)) {
  test(`${name}: plays a part on the guitar, each finger on its fret and the pick over its strings on the beat`, () => {
    const person = make(), guitar = createClaudecaster(GFX), point = new GFX.Vector3();
    person.putOn(guitar);
    fretted(person, guitar, LEAD, name);
    const pick = (beat) => { person.pose({ clip: 'play', time: beat / 2, part: LEAD }); return point.set(0, -0.0165, 0).applyMatrix4(guitar.pick.matrix).applyMatrix4(guitar.group.matrix.clone().invert()).toArray(); };
    for (const s of LEAD.strokes) {
      // On its first string as the note sounds, coming from the side it should, and past its last soon after.
      const way = s.stroke === 'down' ? 1 : -1, [a, b] = way > 0 ? [s.low, s.high] : [s.high, s.low], across = (i, p) => (p[0] - guitar.sling.string(i, p[1] - guitar.sling.string(0, 0)[1])[0]) * way * 1000;
      const before = pick(s.beat - 0.05), on = pick(s.beat), after = pick(s.beat + (a === b ? 0.05 : 0.16));
      assert.ok(across(a, before) < 0 && Math.abs(across(a, on)) < 3 && across(b, after) > 0, `beat ${s.beat}, ${s.stroke}: ${[across(a, before), across(a, on), across(b, after)].map((v) => v.toFixed(1))} mm`);
      const deep = (on[2] - guitar.sling.string(a, 0.118)[2]) * 1000;
      assert.ok(deep < 1.5 && deep > -6, `beat ${s.beat}: its point is ${deep.toFixed(1)} mm over the strings`);
    }
  });

  test(`${name}: plays a part on the bass, two fingers taking turns`, () => {
    const person = make(), bass = createClaudegear(GFX);
    person.putOn(bass);
    fretted(person, bass, LOW, name);
    const tip = tipIn(person, bass);
    for (const { beat, string, finger } of LOW.plucks) {
      const side = (b) => { person.pose({ clip: 'play', time: b / 2, part: LOW }); const p = tip(finger, 'R'); return (p[0] - bass.sling.string(string, p[1] - bass.sling.string(0, 0)[1])[0]) * 1000; };
      const before = side(beat - 0.05), after = side(beat + 0.03);
      assert.ok(before > 0 && after < 0, `beat ${beat}: ${finger} from ${before.toFixed(1)} to ${after.toFixed(1)} mm of string ${string}`);
    }
  });
}

test('nothing of a hand jumps in the course of a part, or into another', () => {
  const man = createShonen(GFX), guitar = createClaudecaster(GFX), k = man.skeleton, names = k.names.filter((n) => /^(fore|hand|index|middle|ring|pinky|thumb)/.test(n));
  man.putOn(guitar);
  let was = null;
  const other = createPart({ round: 4, notes: [{ beat: 0, frets: chord('x35553') }, { beat: 2, frets: chord('x32010') }] });
  const step = (state) => { man.pose(state); const now = names.map((n) => [...k.point(n, k.pivots[k.index.get(n)])]); const far = was ? Math.max(...now.map((p, i) => Math.hypot(...p.map((v, a) => v - was[i][a])))) : 0; was = now; return far; };
  for (let i = 0; i <= 480; i++) { const time = i / 120, far = step({ clip: 'play', time, part: LEAD }); assert.ok(far < 0.03, `${(far * 1000).toFixed()} mm at ${time.toFixed(2)}s`); }
  for (let i = 1; i <= 36; i++) { const time = 4 + i / 120, far = step({ clip: 'play', time, part: other, from: { clip: 'play', time, part: LEAD }, mix: i / 36 }); assert.ok(far < 0.03, `${(far * 1000).toFixed()} mm on the way over at ${time.toFixed(2)}s`); }
});

test('a tune is sung as it is written, the mouth shut between its notes', () => {
  assert.throws(() => createTune({ round: 4, notes: [{ beat: 0, long: 1, sound: 'yodel' }] }), /sound must be/);
  assert.throws(() => createTune({ round: 4, notes: [{ beat: 0 }] }), /long must be/);
  const tune = createTune({ round: 8, notes: [{ beat: 1, long: 1, sound: 'ah' }, { beat: 3, long: 0.5, sound: 'oo' }, { beat: 5, long: 2.5, sound: 'oh' }] });
  for (const make of [FIGURES.shonen, FIGURES.man]) {
    const singer = make(), lips = () => { const m = []; singer.group.traverse((o) => { if (o.isMesh && o.geometry?.attributes.position) m.push(o); }); return m.map((o) => Float32Array.from(o.geometry.attributes.position.array)); };
    // (What moves is compared with the same moment with nothing to sing.)
    const open = (beat) => { singer.pose({ clip: 'sing', time: beat / 2, tune: createTune({ round: 8 }) }); const shut = lips(); singer.pose({ clip: 'sing', time: beat / 2, tune }); let most = 0; lips().forEach((p, i) => p.forEach((v, j) => { most = Math.max(most, Math.abs(v - shut[i][j])); })); return most * 1000; };
    for (const beat of [1.5, 3.25, 6]) assert.ok(open(beat) > 1.5, `beat ${beat}: ${open(beat).toFixed(2)} mm`);
    for (const beat of [0.5, 2.5, 4.5, 7.8]) assert.ok(open(beat) < 0.01, `beat ${beat}: ${open(beat).toFixed(2)} mm`);
  }
});
