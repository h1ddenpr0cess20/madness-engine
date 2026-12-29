import { skin, skinner } from '../src/models/rig.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as GFX from '../src/gfx/index.js';
import { Skeleton, skinDual } from '../src/models/rig.js';
import { EXPRESSIONS, expressionOf, FACE_DEFAULT, mixFaces, poseFace, sayingOf, soundsOf, VISEMES } from '../src/people/human/face.js';
import { FACE_MUSCLES, musclesOf, skinFace } from '../src/people/human/muscles.js';
import { createFootballPlayer, createHero, createHuman, speech } from '../src/people/index.js';

const most = (say, key, [a, b]) => { let v = -Infinity; for (let t = a; t <= b; t += 0.01) v = Math.max(v, say(t)[key]); return v; };

test('a mouth says the words it is given, and is shut before and after', () => {
  const say = sayingOf('Mama, go home.');
  assert.ok(say.seconds > 0.5 && say.seconds < 2);
  assert.ok(most(say, 'jaw', [0, say.seconds]) > 0.3);
  for (const t of [-1, say.seconds + 0.5, 60]) for (const v of Object.values(say(t))) assert.ok(Math.abs(v) < 1e-9);
  assert.equal(sayingOf('…').seconds > 0, true);
  assert.equal(most(sayingOf('…'), 'jaw', [0, 1]), 0);
});

test('an oo is rounded, an ee is not, and capitals are shouted', () => {
  const oo = sayingOf('too'), ee = sayingOf('see');
  assert.ok(most(oo, 'pucker', [0, 1]) > 0.4); assert.ok(most(ee, 'pucker', [0, 1]) < 0.05); assert.ok(most(ee, 'wide', [0, 1]) > 0.4);
  assert.ok(most(sayingOf('HALT'), 'jaw', [0, 1]) > most(sayingOf('halt'), 'jaw', [0, 1]) + 0.1);
});

test('it can be asked again from the start, and never jumps', () => {
  const say = sayingOf('Four thousand rifles and not one round.'), first = say(0.4);
  say(2); assert.deepEqual(say(0.4), first);
  for (let t = 0; t < say.seconds; t += 1 / 120) assert.ok(Math.abs(say(t + 1 / 120).jaw - say(t).jaw) < 0.15, `${t}`);
});

test('the face goes on any bones that turn and move, and the game has the same speech as the human', () => {
  const turns = {}, k = { turn: (n, x, y, z) => { turns[n] = [x, y, z]; }, move() {} };
  poseFace(k, { ...FACE_DEFAULT, auto: false }, 0, { jaw: 0.5 }); assert.ok(turns.jaw[0] > 0.1);
  poseFace(k, { ...FACE_DEFAULT, auto: false, blink: 1 }, 0); assert.ok(turns.lidUpL[0] > 0.5);
  assert.equal(typeof speech(1).jaw, 'number');
});

test('every sound of a word is one there is a shape for, and the lips do what it wants', () => {
  for (const word of 'the name through your stopped bread one something light quiet Xerxes 1987 déjà vu strengths'.split(' ')) for (const n of soundsOf(word)) assert.ok(VISEMES[n], `${word}: ${n}`);
  assert.deepEqual(soundsOf('time'), ['d', 'ah', 'ee', 'm']);
  assert.ok(most(sayingOf('bob'), 'press', [0, 1]) > 0.5); assert.ok(most(sayingOf('this'), 'tongue', [0, 1]) > 0.3);
  let tucked = 0; const five = sayingOf('five'); for (let t = 0; t < 1; t += 0.01) tucked = Math.min(tucked, five(t).lipDown); assert.ok(tucked < -0.4);
});

test('every expression is made of what a face has, and one goes into another', () => {
  for (const [name, e] of Object.entries(EXPRESSIONS)) for (const k of Object.keys(e)) assert.ok(k in FACE_DEFAULT, `${name}: ${k}`);
  assert.throws(() => expressionOf('smug'), RangeError);
  assert.equal(expressionOf('joy', 0.5).smile, 0.5);
  const half = mixFaces(expressionOf('smirk'), expressionOf('neutral'), 0.5); assert.ok(half.smileL > half.smileR + 0.2);
  assert.ok(Math.abs(mixFaces(expressionOf('joy'), expressionOf('grief'), 1).smile + 0.9) < 1e-9);
});

const SMILES = { cheekL: 1, sneerR: 1, browInL: -1, chin: 0.6 };
for (const [who, make] of [['the human', () => createHuman(GFX)], ['the human woman', () => createHuman(GFX, { sex: 'female' })], ['a hero', () => createHero(GFX)], ['an athlete', () => createFootballPlayer(GFX, { figure: 'female' })]]) {
  test(`${who} has muscles in the face, and none of them moves what is not skin, or stays pulled`, async () => {
    const man = await make(), k = man.skeleton; let rest = null;
    man.group.traverse((o) => { if (/^body.*Skin/.test(o.name)) rest = o.userData.surface; });
    if (rest) {
      const was = rest.position.slice(), list = musclesOf(rest, k); assert.ok(list.count > 300);
      list.pull(SMILES); let most = 0; for (let i = 0; i < was.length; i++) most = Math.max(most, Math.abs(rest.position[i] - was[i])); assert.ok(most > 0.004 && most < 0.012, `${most}`);
      list.release(); assert.deepEqual(rest.position, was);
    }
    man.face({ ...expressionOf('joy'), auto: false }); man.pose({ clip: 'idle', time: 1 });
    if (who.startsWith('the')) assert.ok(k.muscles.cheekL > 0.9);
    man.face({ ...expressionOf('neutral'), auto: false }); man.pose({ clip: 'idle', time: 1 }); for (const n of FACE_MUSCLES) assert.ok(Math.abs(k.muscles[n] ?? 0) < 1e-9, n);
    man.dispose?.();
  });
}

test('skinning a face with nothing pulled is skinning it', () => {
  const k = new Skeleton([['head', null, [0, 1.7, 0]]]); k.compute();
  const rest = { position: Float32Array.of(0, 1.7, 0.1, 0.1, 1.7, 0.1), normal: Float32Array.of(0, 0, 1, 0, 0, 1), skinIndex: new Uint16Array(8), skinWeight: Float32Array.of(1, 0, 0, 0, 1, 0, 0, 0) }, a = [new Float32Array(6), new Float32Array(6)], b = [new Float32Array(6), new Float32Array(6)];
  skinDual(rest, k, ...a); k.pull('cheekL', 1); skinFace(rest, k, ...b); assert.deepEqual(a, b);
});

test('a hero opens his mouth on teeth, and there is nothing to draw in it when it is shut', async () => {
  const hero = await createHero(GFX), mouth = () => { let m = null; hero.group.traverse((o) => { if (o.name === 'mouth') m = o; }); return m; };
  hero.livePose({ clip: 'idle', time: 0 }); assert.ok(!mouth()?.visible);
  hero.face({ jaw: 0.6, auto: false }); assert.ok(mouth().visible);
  const p = mouth().geometry.attributes.position.array, lip = hero.skeleton.point('lipUpper', hero.skeleton.pivots[hero.skeleton.index.get('lipUpper')]); let front = -9; for (let i = 2; i < p.length; i += 3) front = Math.max(front, p[i]);
  assert.ok(front < lip[2] && front > lip[2] - 0.03, `${front} ${lip[2]}`);
  hero.face({ jaw: 0 }); assert.ok(!mouth().visible); hero.dispose();
});

test("a hero's lips come apart: the lower goes with the jaw, and leaves the upper where it is", async () => {
  const hero = await createHero(GFX), k = hero.skeleton; let mesh = null;
  hero.group.traverse((o) => { if (/^body.*Skin/.test(o.name)) mesh = o; });
  const { position: at } = mesh.userData.surface, lip = k.pivots[k.index.get('lipUpper')], edge = [];
  for (let v = 0; v < at.length / 3; v++) if (Math.abs(at[3 * v] - lip[0]) < 0.004 && Math.abs(at[3 * v + 1] - lip[1] - 0.0008) < 0.0011 && at[3 * v + 2] > lip[2] - 0.008) edge.push(v);
  const heights = () => edge.map((v) => mesh.geometry.attributes.position.array[3 * v + 1]).sort((a, b) => a - b);
  hero.livePose({ clip: 'idle', time: 0 }); hero.face({ jaw: 0, auto: false }); const shut = heights();
  hero.face({ jaw: 0.6 }); const open = heights();
  const gap = Math.max(...open.map((y, i) => (i ? y - open[i - 1] : 0)));
  assert.ok(edge.length > 6 && shut.at(-1) - shut[0] < 0.004); assert.ok(gap > 0.012, `nothing in the ${gap * 1000} mm between them`);
  hero.dispose();
});

test('skinner puts every point where skin does', () => {
  const n = 500, rest = { position: new Float32Array(3 * n), normal: new Float32Array(3 * n), skinIndex: new Uint8Array(4 * n), skinWeight: new Float32Array(4 * n) }, M = Float32Array.from({ length: 12 * 9 }, (_, i) => Math.sin(i * 1.7)), rand = (i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  for (let v = 0; v < n; v++) {
    for (let c = 0; c < 3; c++) { rest.position[3 * v + c] = rand(v * 3 + c); rest.normal[3 * v + c] = rand(v * 7 + c) - 0.5; }
    const w = v % 5 ? Math.round(rand(v % 40) * 255) / 255 : 1;
    rest.skinIndex.set([v % 9, (v * 3) % 9, 0, 0], 4 * v); rest.skinWeight.set([w, 1 - w, 0, 0], 4 * v);
  }
  const make = () => [new Float32Array(3 * n), new Float32Array(3 * n)], a = make(), b = make();
  skin(rest, M, ...a); skinner(rest)(M, ...b);
  for (const k of [0, 1]) for (let i = 0; i < 3 * n; i++) assert.ok(Math.abs(a[k][i] - b[k][i]) < 1e-5);
});
