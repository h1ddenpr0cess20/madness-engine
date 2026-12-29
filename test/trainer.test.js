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
for (const figure of ['male', 'female']) test(`the ankles fill the shoes, flat and on tiptoe: ${figure}`, async () => {
  const man = await createTrainer(GFX, { figure }); let sock = null; man.group.traverse((m) => { if (m.isMesh && m.name === 'socks') sock = m.geometry.attributes.position; });
  const k = man.skeleton, joint = (n) => k.point(n, k.pivots[k.index.get(n)]);
  for (const [clip, time] of [['idle', 0], ['run', 0.1], ['run', 0.3], ['run', 0.5]]) {
    man.pose({ clip, time });
    for (const side of ['L', 'R']) {
      const a = joint(`shin${side}`), b = joint(`foot${side}`), long = Math.hypot(...a.map((v, i) => v - b[i])), u = a.map((v, i) => (v - b[i]) / long);
      // How thick it is, front to back, a little above the joint: neither pinched flat nor a stump at the front of the shoe.
      const q = joint(`toes${side}`), f = q.map((v, i) => v - b[i]), along = f.reduce((s, v, i) => s + v * u[i], 0), g = f.map((v, i) => v - along * u[i]), n = Math.hypot(...g), ahead = g.map((v) => v / n); let least = 9, most = -9;
      for (let i = 0; i < sock.count; i++) { const d = [0, 1, 2].map((c) => sock.array[3 * i + c] - b[c]), up = d.reduce((s, v, c) => s + v * u[c], 0); if (up < 0.03 || up > 0.06 || Math.hypot(...d) > 0.14) continue; const x = d.reduce((s, v, c) => s + v * ahead[c], 0); least = Math.min(least, x); most = Math.max(most, x); }
      assert.ok(most - least > 0.06 && most - least < 0.15, `${clip} ${time} ${side}: ${((most - least) * 100).toFixed(1)} cm thick`); assert.ok(least < -0.015, `${clip} ${time} ${side}: nothing at the heel (${(least * 100).toFixed(1)} cm)`);
    }
  }
});
for (const figure of ['male', 'female']) test(`there is a foot in the mouth of the shoe, all the way round: ${figure}`, async () => {
  const man = await createTrainer(GFX, { figure }), parts = {}; man.group.traverse((m) => { if (m.isMesh && /^(socks|shoe collar)$/.test(m.name)) parts[m.name] = m.geometry.attributes.position; });
  const { socks, 'shoe collar': collar } = parts, low = (p) => p.array.reduce((least, v, i) => (i % 3 === 1 ? Math.min(least, v) : least), 9);
  man.pose({ clip: 'idle', time: 0 }); assert.ok(low(socks) < low(collar) - 0.01, `the sock ends ${((low(socks) - low(collar)) * 100).toFixed(1)} cm over the collar`);
  for (const [clip, time] of [['idle', 0], ['run', 0.1], ['run', 0.3], ['run', 0.5]]) {
    man.pose({ clip, time }); let worst = 0;
    for (let i = 0; i < collar.count; i++) { let least = Infinity; for (let k = 0; k < socks.count; k++) least = Math.min(least, [0, 1, 2].reduce((sum, c) => sum + (collar.array[3 * i + c] - socks.array[3 * k + c]) ** 2, 0)); worst = Math.max(worst, Math.sqrt(least)); }
    assert.ok(worst < 0.016, `${clip} ${time}: ${(worst * 100).toFixed(1)} cm between the collar and what fills it`);
  }
});
for (const figure of ['male', 'female']) test(`the shirt does not swell out under a raised arm: ${figure}`, async () => {
  const man = await createTrainer(GFX, { figure }), k = man.skeleton, arm = k.pivots[k.index.get('armL')]; let shirt = null; man.group.traverse((m) => { if (m.isMesh && m.name === 'shirt') shirt = m.userData.surface; });
  const { position: P, skinIndex: I, skinWeight: W, posed } = shirt, chest = k.index.get('chest'), under = Array.from({ length: P.length / 3 }, (_, i) => i).filter((i) => P[3 * i] > 0.1 && P[3 * i + 1] < arm[1] - 0.05 && [0, 1, 2, 3].some((b) => I[4 * i + b] === chest && W[4 * i + b] > 0.45));
  assert.ok(under.length > 100);
  for (const up of [1, 1.6, 2.2]) {
    man.pose({ clip: 'idle', time: 0, after: (sk) => { for (const n of sk.names) { const b = sk.bone(n); b.rot.fill(0); b.move.fill(0); } sk.bone('armL').rot[2] = up; sk.bone('clavicleL').rot[2] = 0.42; sk.compute(); } });
    const out = Math.max(...under.map((i) => posed[3 * i] - P[3 * i])); assert.ok(out > 0 && out < 0.07, `${up}: ${(out * 100).toFixed(1)} cm out`);
  }
});
