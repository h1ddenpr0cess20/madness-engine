import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createClaudecaster, createClaudegear } from '../src/instruments/index.js';
import { createHuman, createRobot, createShonen, createHero } from '../src/people/index.js';
import * as heroine from '../src/people/shonen/heroine.js';

const FIGURES = {
  man: () => createHuman(GFX), woman: () => createHuman(GFX, { sex: 'female' }), bare: () => createHuman(GFX, { outfit: ['briefs'] }),
  robot: () => createRobot(GFX), shonen: () => createShonen(GFX), heroine: () => createShonen(GFX, { figure: heroine }),
};
/** The riff: when each chord is held, and which finger is on what: [string, fret]. */
const CHORDS = [
  [0.4, { index: [0, 5], ring: [1, 7], pinky: [2, 7] }],
  [2.4, { index: [0, 8], middle: [3, 9], ring: [1, 10], pinky: [2, 10] }],
  [4.4, { index: [0, 3], middle: [3, 4], ring: [1, 5], pinky: [2, 5] }],
  [6.4, { index: [1, 5], ring: [2, 7] }],
];

/** A point of the figure's in the guitar's own frame. */
const inGuitar = (guitar, p) => new GFX.Vector3(...p).applyMatrix4(guitar.group.matrix.clone().invert()).toArray();
function tipOf(person, finger) {
  const k = person.skeleton, at = (n) => k.pivots[k.index.get(n)], b = at(`${finger}2L`), c = at(`${finger}3L`);
  return k.point(`${finger}3L`, c.map((v, i) => v + (v - b[i]) * 1.08));
}
const meshOf = (person, name) => { let found = null; person.group.traverse((o) => { if (o.name === name) found = o; }); return found; };

for (const [name, make] of Object.entries(FIGURES)) {
  test(`${name}: wears a Claudecaster, its fingers on the strings and the pick over them`, () => {
    const person = make(), guitar = createClaudecaster(GFX);
    person.putOn(guitar);
    assert.equal(person.instrument, guitar);
    for (const [time, fingers] of CHORDS) {
      person.pose({ clip: 'play', time });
      for (const [finger, [string, fret]] of Object.entries(fingers)) {
        const p = inGuitar(guitar, tipOf(person, finger)), to = guitar.sling.fretted(string, fret);
        // Across the strings to within a finger's width of its own, on top of it, and in the right fret.
        assert.ok(Math.abs(p[0] - to[0]) < 0.0075, `${finger} at ${time}s is ${((p[0] - to[0]) * 1000).toFixed(1)} mm across from string ${string}`);
        assert.ok(p[2] - to[2] > 0.001 && p[2] - to[2] < 0.0105, `${finger} at ${time}s is ${((p[2] - to[2]) * 1000).toFixed(1)} mm over it`);
        assert.ok(Math.abs(p[1] - to[1]) < 0.014, `${finger} at ${time}s is ${((p[1] - to[1]) * 1000).toFixed(1)} mm along it`);
      }
    }
    // The pick goes over all six, and its point stays between the strings and the scratchplate.
    const tip = new GFX.Vector3(), low = guitar.sling.string(0, 0.118), high = guitar.sling.string(5, 0.118);
    let from = Infinity, to = -Infinity;
    for (let t = 0; t < 2; t += 1 / 16) {
      person.pose({ clip: 'play', time: t });
      const p = inGuitar(guitar, tip.set(0, -0.0165, 0).applyMatrix4(guitar.pick.matrix).toArray());
      from = Math.min(from, p[0]); to = Math.max(to, p[0]);
      assert.ok(p[2] > low[2] - 0.006 && p[2] < low[2] + 0.001, `the pick is ${((p[2] - low[2]) * 1000).toFixed(1)} mm from the strings at ${t.toFixed(2)}s`);
    }
    assert.ok(from < Math.min(low[0], high[0]) && to > Math.max(low[0], high[0]), `it strums ${(from * 1000).toFixed()} to ${(to * 1000).toFixed()} mm`);
  });

  test(`${name}: the guitar and its strap lie on the outside of whoever wears it`, () => {
    const person = make(), guitar = createClaudecaster(GFX);
    person.putOn(guitar);
    const strap = meshOf(person, 'guitar strap'), P = strap.geometry.attributes.position;
    for (const state of [{ clip: 'idle', time: 1 }, { clip: 'walk', time: 0.4 }, { clip: 'play', time: 3.1 }, { clip: 'sit', t: 1, time: 0 }]) {
      person.pose(state);
      assert.ok(P.array.every(Number.isFinite), state.clip);
      // Its ends on the two buttons.
      const ends = [0, P.count - 8].map((i) => inGuitar(guitar, [P.getX(i), P.getY(i), P.getZ(i)]));
      ends.forEach((e, i) => assert.ok(Math.hypot(...e.map((v, a) => v - [guitar.sling.horn, guitar.sling.end][i].at[a])) < 0.012, `${state.clip}: end ${i}`));
      const M = guitar.group.matrix.elements, up = person.skeleton.point('chest', person.skeleton.pivots[person.skeleton.index.get('chest')]);
      assert.ok(M[14] > up[2], `${state.clip}: in front of the chest`);
      assert.ok(M[4] > 0.8 && M[5] > 0.15, `${state.clip}: the neck to the player's left, and raised`);
    }
  });
}

test('the hands leave it for a move that needs them, and one hand for a wave', () => {
  const man = createHuman(GFX), guitar = createClaudecaster(GFX);
  const arm = (S) => man.skeleton.bone(`arm${S}`).rot.map((v) => v.toFixed(4)).join();
  const same = (state) => { man.pose(state); const was = { L: arm('L'), R: arm('R') }; man.wear(guitar); man.pose(state); const is = { L: was.L === arm('L'), R: was.R === arm('R') }; man.remove(guitar); return is; };
  assert.deepEqual(same({ clip: 'attack', attack: 'punch', t: 0.4 }), { L: true, R: true });
  assert.deepEqual(same({ clip: 'wave', t: 0.5, time: 1 }), { L: false, R: true });
  assert.deepEqual(same({ clip: 'idle', time: 1 }), { L: false, R: false });
});

test('a crossfade eases the hands on, from a clip or from a frozen pose', () => {
  const man = createHuman(GFX), guitar = createClaudecaster(GFX), win = { clip: 'win', t: 0.5 };
  man.wear(guitar);
  const hand = () => man.skeleton.point('handR', man.skeleton.pivots[man.skeleton.index.get('handR')]);
  const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  for (const from of [win, 'frozen']) {
    man.pose(win); man.freeze();
    let was = hand();
    const start = was;
    for (let i = 0; i <= 40; i++) {
      man.pose({ clip: 'idle', time: 0, from, mix: i / 40 });
      assert.ok(apart(was, hand()) < 0.12, `${from.clip ?? from}: a jump of ${apart(was, hand()).toFixed(3)} m at ${i / 40}`);
      was = hand();
    }
    man.pose({ clip: 'idle', time: 0 });
    assert.ok(apart(was, hand()) < 1e-6 && apart(start, was) > 0.3);
  }
});

test('taken off, by its name or itself, it is as it was, and so is he', () => {
  const man = createHuman(GFX), guitar = createClaudecaster(GFX), before = man.group.children.length;
  man.pose({ clip: 'idle', time: 1 });
  const pose = JSON.stringify(man.skeleton.pose);
  man.wear(guitar);
  assert.notEqual(JSON.stringify(man.skeleton.pose), pose);
  man.remove('claudecaster');
  assert.equal(man.instrument, null);
  assert.equal(man.group.children.length, before);
  assert.equal(guitar.group.parent, null);
  assert.equal(guitar.group.matrixAutoUpdate, true);
  man.pose({ clip: 'idle', time: 1 });
  assert.equal(JSON.stringify(man.skeleton.pose), pose);
  assert.ok(!man.outfit.includes('claudecaster'), 'it is not a garment');
  assert.throws(() => createShonen(GFX).putOn('hat'), /takes an instrument/);
});

test('a pose is the same however it is come to', () => {
  const [a, b] = [createHuman(GFX), createHuman(GFX)], state = { clip: 'play', time: 5.3 };
  a.wear(createClaudecaster(GFX));
  b.pose({ clip: 'sit', t: 1 });
  b.wear(createClaudecaster(GFX));
  b.pose({ clip: 'run', time: 2 });
  a.pose(state); b.pose(state);
  assert.deepEqual(a.skeleton.pose, b.skeleton.pose);
});

test('a hero wears it too, at its real size however tall the hero is made', async () => {
  const hero = await createHero(GFX, { figure: 'female' }), guitar = createClaudecaster(GFX);
  hero.putOn(guitar);
  assert.equal(hero.instrument, guitar);
  for (const Height of [1.6, 2.1]) {
    hero.setFeatures({ Height });
    for (const clip of ['idle', 'play']) {
      hero.pose({ clip, time: 0.4 });
      hero.group.updateMatrixWorld(true);
      const scale = new GFX.Vector3().setFromMatrixScale(guitar.group.matrixWorld);
      for (const v of [scale.x, scale.y, scale.z]) assert.ok(Math.abs(v - 1) < 1e-4, `${v} at ${Height} m`);
      const p = inGuitar(guitar, tipOf(hero, 'index')), to = guitar.sling.fretted(0, 5);
      assert.ok(Math.hypot(...p.map((v, i) => v - to[i])) < 0.018, `${clip} at ${Height} m: the first finger is ${(Math.hypot(...p.map((v, i) => v - to[i])) * 1000).toFixed(1)} mm off`);
    }
  }
  hero.remove(guitar);
  assert.equal(hero.instrument, null);
  assert.equal(guitar.group.parent, null);
  hero.dispose();
});

test('a shonen reshaped, or changed into a track suit, still has his fingers on the strings', () => {
  const hero = createShonen(GFX), guitar = createClaudecaster(GFX);
  hero.putOn(guitar);
  assert.equal(typeof hero.wear, 'object', '`wear` is his clothes');
  for (const change of [{ shape: { height: 1.08 } }, { shape: { height: 0.94 } }, { look: { uniform: 'tracksuit' } }]) {
    hero.customize(change);
    hero.pose({ clip: 'play', time: 0.4 });
    const p = inGuitar(guitar, tipOf(hero, 'index')), to = guitar.sling.fretted(0, 5);
    assert.ok(Math.hypot(...p.map((v, i) => v - to[i])) < 0.018, `${JSON.stringify(change)}: ${(Math.hypot(...p.map((v, i) => v - to[i])) * 1000).toFixed(1)} mm off`);
  }
});

test('nothing a shonen has on comes up through his strap, his arm raised to the neck or not', () => {
  for (const uniform of ['gi', 'tracksuit']) {
    const hero = createShonen(GFX, { look: { uniform } }), v = new GFX.Vector3();
    hero.putOn(createClaudecaster(GFX));
    const { position, normal } = hero.group.getObjectByName('guitar strap').geometry.attributes, at = (a, i) => v.fromBufferAttribute(a, i).toArray();
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const state of [{ clip: 'play', time: 1.4 }, { clip: 'play', time: 2.4 }, { clip: 'walk', time: 0.5 }]) {
      hero.pose(state);
      // Each section of the strap's face: its middle, which way is across it and which is out, and how wide it is.
      const sections = [];
      for (let i = 16; i < position.count - 16; i += 8) {
        const a = at(position, i), b = at(position, i + 1), out = at(normal, i), wide = Math.hypot(...a.map((q, k) => q - b[k])) / 2;
        const across = a.map((q, k) => (q - b[k]) / 2 / wide), along = [0, 1, 2].map((k) => across[(k + 1) % 3] * out[(k + 2) % 3] - across[(k + 2) % 3] * out[(k + 1) % 3]);
        sections.push({ mid: a.map((q, k) => (q + b[k]) / 2), across, along, out, wide });
      }
      for (const p of hero.parts.filter((q) => q.uniform && q.mesh.visible)) {
        const P = p.position.array;
        for (let i = 0; i < P.length; i += 3) {
          for (const s of sections) {
            const d = [P[i] - s.mid[0], P[i + 1] - s.mid[1], P[i + 2] - s.mid[2]];
            if (Math.abs(dot(d, s.along)) > 0.008 || Math.abs(dot(d, s.across)) > s.wide) continue;
            const up = dot(d, s.out);
            assert.ok(up < 0.0005 || up > 0.04, `${uniform}, ${state.clip} at ${state.time}: ${p.name} is ${(up * 1000).toFixed(1)} mm through`);
          }
        }
      }
    }
  }
});

/** The furthest any joint of the hands, the instrument or the strap goes between one of `states` and the next, in meters, and where. */
function furthest(person, thing, states) {
  const k = person.skeleton, joints = k.names.filter((n) => /^(fore|hand|index|middle|ring|pinky|thumb)/.test(n)), strap = meshOf(person, 'guitar strap').geometry.attributes.position;
  const places = () => {
    const all = joints.flatMap((n) => {
      // Two points of each bone, so that a turn shows as well as a move.
      const c = k.pivots[k.index.get(n)];
      return [[n, [...k.point(n, c)]], [n, [...k.point(n, c.map((v) => v + 0.05))]]];
    });
    all.push(['instrument', [12, 13, 14].map((i) => thing.group.matrix.elements[i])]);
    for (let i = 0; i < strap.count; i += 8) all.push(['strap', [strap.getX(i), strap.getY(i), strap.getZ(i)]]);
    return all;
  };
  let was = null, most = { far: 0 };
  for (const state of states) {
    person.pose(state);
    const now = places();
    was?.forEach(([name, p], i) => {
      const far = Math.hypot(...p.map((v, a) => v - now[i][1][a]));
      if (far > most.far) most = { far, name, time: state.time };
    });
    was = now;
  }
  return most;
}
const frames = (from, to, state) => Array.from({ length: Math.round((to - from) * 60) + 1 }, (_, i) => ({ ...state, time: from + i / 60 }));
const smooth = (what, { far, name, time }, most) => assert.ok(far < most, `${what}: the ${name} jumps ${(far * 1000).toFixed()} mm at ${time?.toFixed(2)}s`);

for (const [name, make] of Object.entries(FIGURES)) {
  test(`${name}: nothing jumps from one frame to the next as the chords change`, () => {
    const person = make(), guitar = createClaudecaster(GFX);
    person.putOn(guitar);
    // Every change of the round, and the first of the next.
    for (const bar of [2, 4, 6, 8]) smooth('play', furthest(person, guitar, frames(bar - 0.25, bar + 0.2, { clip: 'play' })), 0.045);
  });
}

test('a bass is plucked without a jump, each finger going by its own notes', () => {
  const hero = createShonen(GFX), bass = createClaudegear(GFX);
  hero.putOn(bass);
  smooth('play', furthest(hero, bass, frames(2.2, 4.2, { clip: 'play' })), 0.03);
});

test('the arms of the clip he is in do not shove the instrument about', () => {
  const man = createHuman(GFX), guitar = createClaudecaster(GFX);
  man.putOn(guitar);
  smooth('sing', furthest(man, guitar, frames(2.2, 2.8, { clip: 'sing' })), 0.03);
});

test('he starts and stops playing without a jump, from a clip or from a frozen pose', () => {
  const man = createHuman(GFX), guitar = createClaudecaster(GFX), at = 2.6;
  man.putOn(guitar);
  for (const [a, b] of [['idle', 'play'], ['play', 'idle']]) for (const frozen of [false, true]) {
    man.pose({ clip: a, time: at });
    man.freeze();
    const over = frames(at, at + 0.3, { clip: b }).map((s, i, all) => ({ ...s, from: frozen ? 'frozen' : { clip: a, time: s.time }, mix: i / (all.length - 1) }));
    smooth(`${a} to ${b}${frozen ? ', frozen' : ''}`, furthest(man, guitar, [{ clip: a, time: at }, ...over, { clip: b, time: at + 0.3 }]), 0.03);
  }
});
