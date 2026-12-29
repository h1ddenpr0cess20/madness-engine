import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createAudio, SPACES } from '../src/audio.js';
import { arrangement, createDesk, perform, rehearse } from '../src/audio/band.js';
import { bed, BEDS, blast, footstep, impact, MATERIALS, shatter, whoosh } from '../src/audio/foley.js';
import { motorCore, MOTORS } from '../src/audio/motor.js';
import { fakeAudio } from './helpers/webaudio.js';

const RATE = 24000;
const sound = (d, name) => { let most = 0; for (const x of d) { assert.ok(Number.isFinite(x), name); most = Math.max(most, Math.abs(x)); } assert.ok(most > 0.5 && most <= 1.0001, `${name}: ${most}`); };
/** How high the middle of a sound is: how often it crosses nothing. */
const height = (d) => { let n = 0; for (let i = 1; i < d.length; i++) if (d[i] > 0 !== d[i - 1] > 0) n++; return n / d.length; };
const loud = (d) => { let s = 0; for (const x of d) s += x * x; return Math.sqrt(s / d.length); };
const awake = (options) => { const { FakeContext, log } = fakeAudio(); globalThis.AudioContext = FakeContext; const audio = createAudio(options); audio.wake(); delete globalThis.AudioContext; return { audio, log }; };

test('foley: every material can be struck and walked on, the same each time, and ends in silence', () => {
  for (const material of Object.keys(MATERIALS)) {
    const d = impact(RATE, { material });
    sound(d, material);
    assert.deepEqual(d, impact(RATE, { material }));
    assert.notDeepEqual(d, impact(RATE, { material, seed: 2 }), `${material}: two takes are one`);
    assert.ok(Math.abs(d.at(-1)) < 0.01, `${material} is cut off`);
    sound(footstep(RATE, { material }), `a step on ${material}`);
  }
});

test('foley: harder is brighter, bigger is lower, and steel rings longer than rubber', () => {
  for (const material of ['oak', 'steel', 'stone', 'body']) assert.ok(height(impact(RATE, { material, hard: 1 }).slice(0, 1200)) > height(impact(RATE, { material, hard: 0.1 }).slice(0, 1200)), material);
  for (const material of ['oak', 'glass', 'hollow']) assert.ok(height(impact(RATE, { material, size: 2 }).slice(0, 4000)) < height(impact(RATE, { material, size: 0.2 }).slice(0, 4000)), material);
  const late = (material) => loud(impact(RATE, { material }).slice(RATE * 0.2, RATE * 0.25));
  assert.ok(late('steel') > late('rubber') * 4);
});

test('foley: things break, go off and go by', () => {
  sound(shatter(RATE), 'shatter');
  for (const size of [0.1, 1, 4]) sound(blast(RATE, { size }), `blast ${size}`);
  assert.ok(height(blast(RATE, { far: 400 })) < height(blast(RATE)), 'far off, only the rumble is left');
  for (const speed of [0, 0.5, 1]) sound(whoosh(RATE, { speed }), `whoosh ${speed}`);
});

test('foley: a bed runs into its own beginning', () => {
  for (const kind of BEDS) {
    const d = bed(RATE, { kind, seconds: 4 });
    sound(d, kind);
    // (No bigger a jump than there is anywhere else.)
    let most = 0;
    for (let i = 1; i < d.length; i++) most = Math.max(most, Math.abs(d[i] - d[i - 1]));
    assert.ok(Math.abs(d[0] - d.at(-1)) <= most, `${kind} clicks as it comes round`);
    const a = loud(d.slice(0, RATE / 4)), all = loud(d);
    assert.ok(a > all * 0.2 && a < all * 4, `${kind}: ${a} at the seam, ${all} all through`);
  }
});

test('motors: each fires as many times a turn as it has cylinders, and works harder under load', () => {
  for (const [name, build] of Object.entries(MOTORS)) {
    const run = (rpm, load) => { const core = motorCore(RATE, build), d = new Float32Array(RATE); for (let i = 0; i < d.length; i += 125) core.run(d.subarray(i, i + 125), rpm, load); return d.slice(RATE / 2); };
    const hard = run(3000, 1), idle = run(3000, 0);
    for (const x of hard) assert.ok(Number.isFinite(x) && Math.abs(x) <= 1, name);
    assert.ok(loud(hard) > loud(idle) * 1.3, `${name} doesn't care about the throttle`);
    // What repeats each cycle (two turns: 25 a second at 3000) is as alike as the firings let it be.
    const lap = RATE / 25; let same = 0, own = 0;
    for (let i = 0; i + lap < hard.length; i++) { same += hard[i] * hard[i + lap]; own += hard[i] ** 2; }
    assert.ok(same / own > 0.3, `${name} doesn't go round: ${same / own}`);
  }
  // Sent as it is to the audio thread, it can lean on nothing here.
  const alone = new Function(`return ${motorCore.toString()}`)();
  assert.equal(alone(RATE, MOTORS.v8).run(new Float32Array(128), 900, 0.5).length, 128);
});

test('audio: nothing is asked of a sound before it is awake', () => {
  const audio = createAudio({ space: 'cave' });
  audio.hit('oak'); audio.step('dirt'); audio.blast(); audio.duck(); audio.shatter(); audio.whoosh();
  audio.listen({ matrixWorld: { elements: new Array(16).fill(0) } });
  audio.prepare(() => audio.hit('oak'));
  assert.equal(audio.bed('rain'), null);
  assert.equal(audio.place({ x: 0, y: 0, z: 0 }), null);
});

test('audio: no two blows in a row are the same take, and a crowd of them is held to its number', () => {
  const { audio } = awake({ voices: 6 });
  let before = null, stopped = 0;
  const { play } = audio;
  audio.play = (buffer, how) => { assert.notEqual(buffer, before); before = buffer; const v = play(buffer, how), { stop } = v; v.stop = (k) => { stopped++; stop(k); }; return v; };
  for (let i = 0; i < 20; i++) audio.hit('rubber');
  assert.equal(stopped, 14);
});

test('audio: prepared, every take is made and none is heard', () => {
  const { audio, log } = awake();
  const before = log.length;
  audio.prepare((a) => { a.hit('rubber'); a.blast({ size: 1 }); });
  assert.equal(log.length, before);
  let made = 0;
  audio.buffer('hit rubber 0.75 0.5 3', () => { made++; return new Float32Array(1); });
  assert.equal(made, 0, 'it was there already');
  assert.ok(audio.hit('rubber'), 'and it plays after');
});

test('audio: a place knows how far off it is, what comes nearer is heard higher, and a wall dulls it', () => {
  const { audio, log } = awake({ space: 'hall' });
  audio.listen({ matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } }, 1 / 60);
  const place = audio.place({ x: 30, y: 0, z: 40 });
  assert.equal(place.distance, 50);
  place.move({ x: 29.7, y: 0, z: 39.6 }, 1 / 60);
  assert.ok(place.doppler > 1.05 && place.doppler < 1.15, `${place.doppler}`);
  place.move({ x: 30, y: 0, z: 40 }, 1 / 60);
  assert.ok(place.doppler < 0.95);
  const cut = () => log.filter(([name]) => name === 'filter.frequency').at(-1)[2], open = cut();
  place.muffle(0.8);
  assert.ok(cut() < open / 4);
  place.remove();
});

test('audio: every space can be gone into, and left', () => {
  const { audio } = awake();
  for (const name of [...Object.keys(SPACES), null]) audio.setSpace(name);
});

test('the band plays an arrangement, on and on', () => {
  const { FakeContext, log } = fakeAudio(), ctx = new FakeContext();
  const song = arrangement({ bpm: 120, beats: 4, events: [{ beat: 2, who: 'drums', kind: 'snare' }, { beat: 0, who: 'drums', kind: 'kick' }, { beat: 0, who: 'bass', long: 1, strings: [{ note: 40 }] }, { beat: 1, who: 'rhythm', driven: true, long: 1, strings: [{ note: 52 }, { note: 59 }] }] });
  assert.deepEqual(song.events.map((e) => e.beat), [0, 0, 1, 2]);
  assert.deepEqual(song.between(3, 9).map((e) => e.beat), [4, 4, 5, 6, 8, 8]);
  for (const job of rehearse(ctx, song)) job();
  const desk = createDesk(ctx), before = log.filter(([k, what]) => k === 'source' && what === 'start').length;
  perform(desk, song, 0, 4, (b) => b * song.second);
  assert.equal(log.filter(([k, what]) => k === 'source' && what === 'start').length - before, 1 + 1 + 1 + 2 * 2);
});
