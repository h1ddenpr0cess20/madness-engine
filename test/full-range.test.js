import assert from 'node:assert/strict';
import test from 'node:test';
import { register } from 'node:module';

// The example has its own node_modules, which are not there unless it has been installed: what it asks of the engine is had from here.
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (name, context, next) => next(name, /^madness-engine(\\/|$)/.test(name) ? { ...context, parentURL: ${JSON.stringify(import.meta.url)} } : context);`)}`);
const [{ createDirector, scenesOf }, { LIST, MOVES }, { KITS, PROGRAMS }, { FITS }, { allowed, beatOf, createSessions, deal, DEFAULTS, lacking }] = await Promise.all(['director', 'moves', 'programs', 'fits', 'session'].map((n) => import(`../examples/full-range/src/${n}.js`)));
const [{ createClip, tried }, { createSmooth }] = await Promise.all(['clip', 'smooth'].map((n) => import(`../scripts/full-range/${n}.mjs`)));

const clip = await createClip(), moved = (n, by) => LIST.filter((_, i) => i % by === n);
test('nothing goes through anything, in any move', () => {
  const bad = LIST.flatMap((m) => Object.entries(tried(clip, m, 4)).map(([what, { d, t }]) => `${m.id}: ${what} ${(d * 100).toFixed(1)} cm at ${t}`));
  assert.deepEqual(bad, []);
});
test('nor on the other side', () => {
  for (const m of moved(1, 6).filter((q) => q.other)) { const worst = clip.at(m, m.stretch ? 1 : 0.4, true), same = clip.at(m, m.stretch ? 1 : 0.4); for (const v of [worst, same]) assert.ok(Math.max(0, ...Object.values(v)) < 0.05, m.id); }
});
test('no joint jumps from one frame to the next', async () => {
  const { worst } = await createSmooth(), fast = new Set(['boxer', 'burpees', 'jumpsquats', 'jacks']);
  for (const m of LIST) { assert.ok(FITS[m.id] && (!m.other || FITS[`${m.id}~`]), `${m.id} has not been worked out: scripts/full-range/fit.mjs`); const w = worst(m); assert.ok(w.by < (fast.has(m.id) ? 34 : 16), `${m.id}: ${w.joint} jumps ${w.by.toFixed(0)} mm at ${w.t}`); }
});
test('every move says how it is done, and is in a program', () => {
  const used = new Set(Object.values(PROGRAMS).flatMap((p) => [...p.warm, ...p.main, ...p.cool]));
  for (const m of LIST) { assert.ok(m.name && m.cues.length === 3 && m.easier && m.wrong, m.id); assert.ok(used.has(m.id), `${m.id} is never dealt`); }
  for (const id of used) assert.ok(MOVES[id], id);
});
test('no two sessions are the same, and the same seed deals the same', () => {
  const said = (s) => JSON.stringify(s.segs.map((g) => [g.kind, g.move?.id, g.page, g.seed])), order = (s) => s.ids.join();
  for (const program of Object.keys(PROGRAMS)) { const all = Array.from({ length: 60 }, (_, n) => deal({ program }, 5, n)); assert.equal(new Set(all.map(said)).size, 60, program); assert.ok(new Set(all.map(order)).size > 30, `${program} has too few orders`); assert.equal(said(deal({ program }, 5, 7)), said(all[7])); }
});
test('a session lasts about as long as was asked, and only uses what there is', () => {
  for (const program of Object.keys(PROGRAMS)) for (const minutes of [5, 10, 20]) { const s = deal({ program, minutes }, 3, 1); assert.ok(Math.abs(s.long / 60 - minutes) < 2.6, `${program} ${minutes}: ${(s.long / 60).toFixed(1)}`); }
  for (const program of Object.keys(PROGRAMS)) { const o = { ...DEFAULTS, program, kit: ['mat'], avoid: ['jump', 'knees'] }; if (lacking(program, o).length) continue; for (const id of deal(o, 9, 0).ids) assert.ok(allowed(MOVES[id], o), `${program}: ${id}`); }
  assert.deepEqual(lacking('barbell', { kit: [] }), ['barbell']); assert.ok(Object.keys(KITS).includes('dumbbells'));
});
test('it goes on for hours, and may be changed on the way', () => {
  const s = createSessions({ program: 'everything' }, 11), far = s.at(6 * 3600); assert.ok(far.at <= 6 * 3600 && far.at + far.long > 6 * 3600);
  assert.equal(createSessions({ program: 'everything' }, 11).at(6 * 3600).seed, far.seed);
  let g = s.at(100); s.change({ kit: [] }, 100); assert.equal(s.at(100).at, g.at); for (let i = 0; i < 60; i++) { g = s.next(g); if (g.move) assert.ok(!['dumbbells', 'barbell', 'kettlebell'].some((k) => g.move.needs.includes(k)), g.move.id); }
});
test('there is always a whole man to follow while he works, and the cuts are between repetitions', () => {
  const direct = createDirector(), s = createSessions({ program: 'dumbbells' }, 2);
  for (let g = s.at(0), i = 0; i < 80; i++, g = s.next(g)) if (g.kind === 'work') for (const q of scenesOf(g)) { assert.ok(q.from % 4 === 0 && (q.from === 0 || q.from % g.cycle === 0), `${g.move.id} ${q.from}`); for (const aspect of [1.8, 0.5]) assert.ok(direct(g, q.from, { aspect }).views.some((v) => v.of === 'all'), q.name); }
});

test('where one thing ends and the next begins, it is on a beat that there is', () => {
  let early = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const all = createSessions({ program: 'everything', minutes: 20 }, seed);
    for (let g = all.at(0), i = 0; i < 150; i++, g = all.next(g)) for (const t of [g.at, g.at - 1e-13, g.at + 1e-13]) if (t >= 0) {
      const now = all.at(t), beat = beatOf(now, t); if (t < now.at) early++;
      assert.ok(beat >= 0 && beat < now.beats, `${now.kind} ${now.move?.id}: beat ${beat} of ${now.beats}`);
    }
  }
  assert.ok(early > 0, 'nothing here is a hair early, so this shows nothing');
});
