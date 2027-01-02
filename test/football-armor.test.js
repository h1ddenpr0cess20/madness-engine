import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer, FOOTBALL_ARMORS, FOOTBALL_GEAR } from 'madness-engine/people';
import { ARMOR_GEAR } from '../src/people/football/armor.js';
import { METALS } from 'madness-engine/weapons';

const worn = (player) => { const list = []; player.group.traverse((o) => { if (o.isMesh && o.visible) list.push(o); }); return list; };
const PLATE = ['helm', 'cuirass', 'pauldrons', 'armPlate', 'legPlate'];

// Where a ray through (x, y) meets the outside of a piece, looking along the Z or X axis.
// Use the actual triangles. The fabric and the plate have different spacing between vertices.
function depth({ position: p, index }, x, y, side, axis = 2) {
  const across = 2 - axis;
  let outside = -Infinity;
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
    const bx = p[b + across] - p[a + across], by = p[b + 1] - p[a + 1], cx = p[c + across] - p[a + across], cy = p[c + 1] - p[a + 1];
    const dx = x - p[a + across], dy = y - p[a + 1], det = bx * cy - by * cx;
    if (!det) continue;
    const u = (dx * cy - dy * cx) / det, v = (dy * bx - dx * by) / det;
    if (u >= 0 && v >= 0 && u + v <= 1) outside = Math.max(outside, side * ((1 - u - v) * p[a + axis] + u * p[b + axis] + v * p[c + axis]));
  }
  return outside;
}

function checkFit(player) {
  const { pivots, index } = player.skeleton, meshes = worn(player);
  const joint = (name) => pivots[index.get(name)];
  const check = (plate, cloth, from, to, t, side) => {
    const [x, y] = joint(from).map((v, i) => v + t * (joint(to)[i] - v));
    const at = (name) => depth(meshes.find((m) => m.name === name).userData.surface, x, y, side);
    const gap = at(plate) - at(cloth);
    assert.ok(Number.isFinite(gap) && gap > 0.003, `${plate} over ${cloth} at ${t} has ${gap * 1000} mm of clearance`);
  };
  if (player.gear.Pads === 'Lineman') {
    const y = joint('hips')[1] + 0.2;
    const width = (name) => depth(meshes.find((m) => m.name === name).userData.surface, 0.01, y, 1, 0);
    const gap = width('breastplate') - width('jersey');
    assert.ok(Number.isFinite(gap) && gap > 0.003, `breastplate over the ribs has ${gap * 1000} mm of clearance`);
  }
  for (const t of [0.23, 0.25, 0.29]) check('breastplate', 'jersey', 'hips', 'armL', t, -1);
  for (const t of [0.39, 0.47, 0.56]) check('left cuisse', 'pants', 'thighL', 'shinL', t, 1);
  for (const t of [0.46, 0.59]) check('left greave', 'socks', 'shinL', 'footL', t, -1);
}

test('every suit names only armor that exists, and all of it is gear', () => {
  for (const [slot, choices] of Object.entries(ARMOR_GEAR)) { assert.deepEqual(FOOTBALL_GEAR[slot], choices, slot); assert.equal(choices[0], 'None', slot); }
  for (const [suit, gear] of Object.entries(FOOTBALL_ARMORS)) for (const [slot, choice] of Object.entries(gear)) assert.ok(ARMOR_GEAR[slot]?.includes(choice), `${suit}: ${slot} ${choice}`);
});

for (const figure of ['male', 'female']) {
  test(`the ${figure} player goes out in plate, and moves in it`, async () => {
    const player = await createFootballPlayer(GFX, { figure });
    assert.ok(!worn(player).some((m) => PLATE.includes(m.userData.part)), 'no plate till it is put on');
    for (const suit of Object.keys(FOOTBALL_ARMORS)) {
      player.setArmor(suit);
      player.pose({ clip: 'run', time: 0.3 });
      for (const { name, geometry } of worn(player)) {
        const { position, normal } = geometry.attributes;
        assert.ok(position.count && position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), `${suit}: ${name}`);
        assert.ok(geometry.index.array.every((i) => i < position.count), `${suit}: ${name} has a face of points it has not`);
      }
    }
    player.setArmor('Full');
    const parts = new Set(worn(player).map((m) => m.userData.part));
    for (const part of PLATE) assert.ok(parts.has(part), part);
    assert.ok(!parts.has('helmet'), 'a helm goes on in place of the helmet');
    player.setPosition(figure === 'male' ? 'Lineman' : 'Receiver');
    checkFit(player);
    player.setArmor('None');
    assert.ok(worn(player).some((m) => m.userData.part === 'helmet'), 'and the helmet is back when it comes off');
    player.dispose();
  });
}

test('it is made of any of the metals, and of nothing else', async () => {
  const player = await createFootballPlayer(GFX);
  for (const metal of Object.keys(METALS)) player.setArmor('Half', { metal, trim: 'iron' });
  assert.throws(() => player.setArmor('Half', { metal: 'cheese' }), RangeError);
  assert.throws(() => player.setArmor('Pajamas'), RangeError);
  player.dispose();
});

/**
 * How far a plate stands clear of what is under it (m; less than nothing where that comes through it): round the bone
 * from `a` to `b`, on his left, the innermost of the plate against the outermost of `under` in each bin of them.
 */
function clearance(player, plate, under, a, b) {
  const { skeleton } = player, at = (n) => skeleton.pivots[skeleton.index.get(n)], A = at(a), B = at(b);
  const d = B.map((v, i) => v - A[i]), L = Math.hypot(...d), D = d.map((v) => v / L), F = [0, 0, 1].map((v, i) => v - D[i] * D[2]), lf = Math.hypot(...F), W = F.map((v) => v / lf);
  const O = [D[1] * W[2] - D[2] * W[1], D[2] * W[0] - D[0] * W[2], D[0] * W[1] - D[1] * W[0]], R = 48, C = 24, key = (q) => {
    const r = q.map((v, i) => v - A[i]), t = (r[0] * D[0] + r[1] * D[1] + r[2] * D[2]) / L, u = r[0] * O[0] + r[1] * O[1] + r[2] * O[2], w = r[0] * W[0] + r[1] * W[1] + r[2] * W[2];
    return t < 0 || t > 1 ? null : [Math.min(R - 1, Math.floor(t * R)) * C + ((Math.floor((Math.atan2(w, u) / (2 * Math.PI) + 0.5) * C) % C) + C) % C, Math.hypot(u, w)];
  };
  const inner = new Map(), outer = new Map();
  for (const m of worn(player)) {
    const isPlate = plate.test(m.name), isUnder = under.test(m.name);
    if (!isPlate && !isUnder) continue;
    const P = m.userData.surface.position;
    for (let i = 0; i < P.length; i += 3) {
      if (P[i] < 0) continue;
      const k = key([P[i], P[i + 1], P[i + 2]]);
      if (!k) continue;
      if (isPlate) inner.set(k[0], Math.min(inner.get(k[0]) ?? 9, k[1]));
      else if (k[1] < 0.2) outer.set(k[0], Math.max(outer.get(k[0]) ?? 0, k[1]));
    }
  }
  let least = 9;
  for (const [k, r] of inner) if (outer.has(k)) least = Math.min(least, r - outer.get(k));
  return least;
}

test('plate is made over what he wears, and grows and shrinks with his build', async () => {
  const player = await createFootballPlayer(GFX);
  player.setArmor('Full');
  const vambrace = () => worn(player).find((m) => m.name === 'left vambrace').userData.surface.position.slice();
  const slight = vambrace();
  // A lineman: broad, in sleeves, elbow pads and high cleats.
  player.setPosition('Lineman');
  assert.ok(vambrace().some((v, i) => Math.abs(v - slight[i]) > 0.004), 'the plate on his arm is refitted to a bigger build');
  for (const [plate, under, a, b] of [
    [/^left (vambrace|gauntlet cuff)$/, /sleeve|arms|glove/, 'foreL', 'handL'],
    [/^left rerebrace$/, /^(left sleeve|arms)$/, 'armL', 'foreL'],
    [/^left (poleyn|greave)$/, /^pants|sock|cleat/, 'shinL', 'footL'],
    [/^left cuisse$/, /^pants/, 'thighL', 'shinL'],
  ]) { const c = clearance(player, plate, under, a, b); assert.ok(c > -0.005, `${plate}: nothing he wears comes through it (${(c * 100).toFixed(1)} cm)`); }
  player.dispose();
});
