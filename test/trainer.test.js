import assert from 'node:assert/strict';
import test from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { createTrainer } from 'madness-engine/people/trainer';
import { createAbWheel, createBarbell, createDumbbell, createGripper, createKettlebell, createPushupBar, createYogaMat } from 'madness-engine/props/gym';

test('the trainer has bare arms and legs, a shirt, shorts and shoes, and the hero\'s own face', async () => {
  const man = await createTrainer(GFX), names = new Set(); man.group.traverse((m) => { if (m.isMesh && m.visible) names.add(m.name); });
  for (const n of ['arms', 'legs', 'shirt', 'shorts', 'socks', 'shoes', 'soles']) assert.ok(names.has(n), n);
  assert.ok([...names].some((n) => /Skin/.test(n)) && [...names].some((n) => /Brows/.test(n)));
  man.pose({ clip: 'idle', time: 1 }); man.group.traverse((m) => { const p = m.geometry?.attributes.position?.array; if (p) assert.ok(p.every(Number.isFinite), m.name); });
});
test('what he trains with is the size it is in life', () => {
  const size = (p) => { const b = new GFX.Box3().setFromObject(p.group); return b.getSize(new GFX.Vector3()); };
  const bar = size(createBarbell(GFX)); assert.ok(bar.x > 1.4 && bar.x < 2.3 && bar.y > 0.4 && bar.y < 0.5, JSON.stringify(bar));
  const bell = size(createDumbbell(GFX)); assert.ok(bell.x > 0.25 && bell.x < 0.34 && bell.y < 0.14);
  const mat = size(createYogaMat(GFX)); assert.ok(Math.max(mat.x, mat.z) > 1.6 && mat.y < 0.02);
  for (const make of [createKettlebell, createPushupBar, createAbWheel, createGripper]) { const p = make(GFX), s = size(p); assert.ok(Math.max(s.x, s.y, s.z) < 0.5 && Math.max(s.x, s.y, s.z) > 0.08, make.name); p.dispose(); }
});
for (const figure of ['male', 'female']) test(`the waist of the shorts stays under the shirt, standing and running: ${figure}`, async () => {
  const man = await createTrainer(GFX, { figure }), parts = {}; man.group.traverse((m) => { if (m.isMesh && /^(shirt|shorts( stripe)?)$/.test(m.name)) parts[m.name] = m.geometry.attributes; });
  const of = (name) => parts[name].position.array, N = parts.shirt.normal; man.pose({ clip: 'idle', time: 0 });
  const hem = of('shirt').reduce((least, v, i) => (i % 3 === 1 ? Math.min(least, v) : least), 9), under = ['shorts', 'shorts stripe'].flatMap((name) => Array.from({ length: of(name).length / 3 }, (_, i) => [name, 3 * i]).filter(([, i]) => of(name)[i + 1] > hem + 0.012));
  assert.ok(under.length > 500);
  for (const [clip, time] of [['idle', 0], ['run', 0.1], ['run', 0.4], ['sit', 0]]) {
    man.pose({ clip, time }); const P = of('shirt'); let worst = 0;
    for (const [name, i] of under) { const q = of(name); let least = Infinity, best = 0; for (let k = 0; k < P.length; k += 3) { const d = (P[k] - q[i]) ** 2 + (P[k + 1] - q[i + 1]) ** 2 + (P[k + 2] - q[i + 2]) ** 2; if (d < least) { least = d; best = k; } } worst = Math.max(worst, [0, 1, 2].reduce((sum, a) => sum + (q[i + a] - P[best + a]) * N.array[best + a], 0)); }
    assert.ok(worst < 0.003, `${clip} ${time}: ${(worst * 1000).toFixed(1)} mm out`);
  }
});
