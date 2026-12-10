import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createKatana, HANDS, KATANA_DIMENSIONS, KATANA_HAMON, KATANA_SPEC, RANGE, reachOf, strikingRange, TSUBA_FINISHES } from '../src/weapons/index.js';
import { METALS } from '../src/props/metalglobe.js';
import { createHuman } from '../src/people/index.js';

const boxOf = (object) => { object.updateMatrixWorld(true); return new GFX.Box3().setFromObject(object); };
const triangles = (object) => { let n = 0; object.traverse((o) => { if (o.geometry) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); return n; };

test('a katana is built at real size, standing on its kashira with the point up', () => {
  const katana = createKatana(GFX);
  assert.equal(KATANA_DIMENSIONS.unit, 'm');
  assert.equal(KATANA_SPEC.hands, HANDS.TWO);
  const box = boxOf(katana.group);
  assert.ok(Math.abs(box.min.y) < 1e-6, 'nothing below the kashira');
  assert.ok(Math.abs(box.max.y - katana.dimensions.overallLength) < 1e-4, 'the point is the top');
  assert.ok(katana.dimensions.overallLength > 0.95 && katana.dimensions.overallLength < 1.1, `a 70 cm blade in a hilt: ${katana.dimensions.overallLength.toFixed(3)} m`);
  assert.equal(katana.dimensions.bladeLength, 0.7, '2.3 shaku');
  assert.equal(katana.group.name, 'katana display');
  // Where the point is: the top of the sword, leaning back off the line of the hilt (toward -x) by the curve.
  const tip = katana.bladeTip;
  assert.ok(Math.abs(tip[1] - katana.dimensions.overallLength) < 1e-6 && tip[0] < -0.05 && tip[0] > -0.15 && tip[2] === 0, `the blade's point is at ${tip.map((v) => v.toFixed(3))}`);
});

test('it is a two-handed weapon of medium reach', () => {
  const katana = createKatana(GFX);
  assert.deepEqual({ ...katana.handling }, { hands: 'two-handed', range: 'medium' });
  assert.equal(strikingRange(reachOf(katana.dimensions)), RANGE.MEDIUM);
  assert.equal(katana.info.Hands, 'Two-handed');
  assert.match(katana.info.Range, /^Medium, 0\.7\d m reach$/);
  assert.ok(Object.isFrozen(katana.gripBounds) && Object.isFrozen(katana.dimensions) && Object.isFrozen(KATANA_DIMENSIONS));
});

test('the blade is curved with its edge on the outside, and tapers from the habaki to the point', () => {
  const katana = createKatana(GFX);
  const p = katana.blade.geometry.attributes.position;
  // Each station's back and edge: the nearest vertices at that height.
  const rowAt = (y) => {
    let back = Infinity, edge = -Infinity, thick = 0;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getY(i) - y) > 0.004) continue;
      back = Math.min(back, p.getX(i)); edge = Math.max(edge, p.getX(i)); thick = Math.max(thick, Math.abs(p.getZ(i)));
    }
    return { back, edge, thick };
  };
  const root = rowAt(0.33), mid = rowAt(0.66), near = rowAt(0.96);
  assert.ok(Math.abs((root.edge - root.back) - 0.0305) < 0.0015, `${((root.edge - root.back) * 1000).toFixed(1)} mm wide at the habaki`);
  assert.ok(Math.abs(root.thick * 2 - 0.0072) < 0.0005, `${(root.thick * 2000).toFixed(2)} mm thick at the habaki`);
  assert.ok(mid.edge - mid.back < root.edge - root.back, 'it narrows');
  assert.ok(mid.thick < root.thick, 'and thins');
  assert.ok(near.edge - near.back < 0.026, 'to the point');
  // The point leans toward the back (-x), away from the edge, which is on the outside of the curve.
  assert.ok(near.back < root.back - 0.05, `the point leans back (${((near.back - root.back) * 1000).toFixed(0)} mm)`);
  const box = boxOf(katana.blade);
  assert.ok(box.max.y > 0.99 && box.max.y <= katana.dimensions.overallLength + 1e-4);
});

test('the curve is the sori of a katana, 17 mm', () => {
  const katana = createKatana(GFX);
  const p = katana.blade.geometry.attributes.position;
  // The back (the lowest x in each 5 mm of height) from the habaki to the point, and how far it is from the chord between them.
  const back = new Map();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < 0.33) continue;
    const bucket = Math.round(y / 0.005);
    back.set(bucket, Math.min(back.get(bucket) ?? Infinity, p.getX(i)));
  }
  const pts = [...back].sort((a, b) => a[0] - b[0]).map(([bucket, x]) => [x, bucket * 0.005]);
  const a = pts[0], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  let deepest = 0;
  for (const q of pts) deepest = Math.max(deepest, Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / len);
  assert.ok(Math.abs(deepest - 0.017) < 0.003, `${(deepest * 1000).toFixed(1)} mm of sori`);
});

test('the fittings are where a katana has them: habaki, tsuba, fuchi, kashira, in order up the sword', () => {
  const katana = createKatana(GFX);
  const y = (o) => { const b = boxOf(o); return [b.min.y, b.max.y]; };
  const [kashira, fuchi, tsuba, habaki] = [katana.kashira, katana.fuchi, katana.tsuba, katana.habaki].map(y);
  assert.ok(kashira[0] < 1e-6 && kashira[1] < fuchi[0], 'the kashira caps the grip');
  assert.ok(fuchi[1] <= tsuba[0] + 0.0035, 'the fuchi is below the tsuba');
  assert.ok(tsuba[1] <= habaki[0] + 0.004 && tsuba[0] < habaki[0], 'the tsuba is below the habaki');
  const guard = boxOf(katana.tsuba);
  assert.ok(Math.abs((guard.max.x - guard.min.x) - 0.077) < 0.002, `${((guard.max.x - guard.min.x) * 1000).toFixed(1)} mm across`);
  assert.equal(katana.seppa.children.length, 2, 'a seppa each side of the tsuba');
  assert.equal(katana.menuki.children.length, 2, 'a menuki on each face of the grip');
  assert.ok(Math.abs(katana.dimensions.guardSpan - 0.077) < 1e-9);
  // The grip is the grip: oval, 27 cm long, and the tsuka is the part the hands take.
  assert.ok(katana.handleBounds.length > 0.26 && katana.handleBounds.length < 0.28);
  assert.ok(katana.gripBounds.bottom >= katana.handleBounds.bottom && katana.gripBounds.top <= katana.handleBounds.top);
  const grip = boxOf(katana.handle);
  assert.ok((grip.max.x - grip.min.x) > (grip.max.z - grip.min.z) * 1.2, 'the grip is an oval, broader along the blade than thick');
});

test('the cord crosses the grip over and under, leaving diamonds', () => {
  const katana = createKatana(GFX);
  const p = katana.ito.geometry.attributes.position, i = katana.ito.geometry.index;
  assert.ok(i.count > 1000, 'there is cord');
  assert.ok(i.count / 3 < 90000, 'and not an unreasonable amount of it');
  // The cord stands off the ray skin where it lies, and is not there at all where the skin shows: gaps in the grid.
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < p.count; k++) { low = Math.min(low, p.getY(k)); high = Math.max(high, p.getY(k)); }
  assert.ok(low < 0.03 && high > 0.26, 'from the kashira to the fuchi');
  const used = new Set();
  for (let k = 0; k < i.count; k++) used.add(i.getX(k));
  assert.ok(used.size < p.count * 0.98 && used.size > p.count * 0.5, `the diamonds are bare skin (${((1 - used.size / p.count) * 100).toFixed(0)}% of the grid)`);
});

test('the metals, the cord, the skin and the temper line are customizable at creation and afterwards', () => {
  const katana = createKatana(GFX, { bladeMetal: 'titanium', hiltMetal: 'gold', guardMetal: 'bronze', gripColor: '#7a1f1f', threadColor: '#f0e6d0', hamon: 'gunome' });
  assert.equal(katana.bladeMetal, 'titanium');
  assert.equal(katana.hiltMetal, 'gold');
  assert.equal(katana.guardMetal, 'bronze');
  assert.equal(katana.gripColor, '#7a1f1f');
  assert.equal(katana.threadColor, '#f0e6d0');
  assert.equal(katana.hamon, 'gunome');
  assert.equal(katana.blade.material.color.getHexString(), METALS.titanium.color.slice(1));
  assert.equal(katana.habaki.material.color.getHexString(), METALS.gold.color.slice(1));
  assert.equal(katana.ito.material.color.getHexString(), '7a1f1f');
  const polish = katana.blade.material.roughness;
  assert.ok(polish < METALS.titanium.roughness, 'the blade is polished past the metal');
  assert.equal(katana.setBladeMetal('gold'), katana, 'setters chain');
  assert.equal(katana.blade.material.color.getHexString(), METALS.gold.color.slice(1));
  katana.setHiltMetal('silver').setGuardMetal('blackened iron').setGripColor('#00aa44').setThreadColor('#ffffff').setHamon(false);
  assert.equal(katana.hiltMetal, 'silver');
  assert.equal(katana.guardMetal, 'blackened iron');
  assert.equal(katana.ito.material.color.getHexString(), '00aa44');
  assert.equal(katana.hamon, false);
  assert.equal(katana.info['Temper line'], 'none');
  assert.ok(KATANA_HAMON.includes('notare') && 'blackened iron' in TSUBA_FINISHES && 'brass' in TSUBA_FINISHES);
  for (const name of KATANA_HAMON) assert.doesNotThrow(() => katana.setHamon(name));
});

test('bad choices are refused', () => {
  assert.throws(() => createKatana(GFX, { bladeMetal: 'unobtainium' }), /no metal called/);
  assert.throws(() => createKatana(GFX, { hiltMetal: 'unobtainium' }), /no metal called/);
  assert.throws(() => createKatana(GFX, { guardMetal: 'paper' }), /tsuba finish/);
  assert.throws(() => createKatana(GFX, { gripColor: 'red' }), /hex/i);
  assert.throws(() => createKatana(GFX, { threadColor: 'cream' }), /hex/i);
  assert.throws(() => createKatana(GFX, { hamon: 'wavy' }), /temper line/);
  assert.throws(() => createKatana(GFX, { detail: 0 }), RangeError);
  const katana = createKatana(GFX);
  assert.throws(() => katana.setBladeMetal('x'), /no metal called/);
  assert.throws(() => katana.setGuardMetal('x'), /tsuba finish/);
  assert.throws(() => katana.setGripColor('x'), /hex/i);
  assert.throws(() => katana.setHamon('x'), /temper line/);
  assert.throws(() => createKatana({}), TypeError);
});

test('detail scales the grip and the blade', () => {
  const fine = triangles(createKatana(GFX, { detail: 1 }).group), coarse = triangles(createKatana(GFX, { detail: 0.5 }).group);
  assert.ok(coarse < fine * 0.6, `${coarse} against ${fine}`);
  assert.ok(fine < 120000, `a whole katana is ${fine} triangles`);
});

test('a man holds it in both hands, the right by the tsuba and the left at the kashira', () => {
  const man = createHuman(GFX, { detail: 0.5 });
  const katana = createKatana(GFX);
  man.hold(katana);
  man.setStyle({ stance: 'kendo', armed: 'R' });
  man.pose({ clip: 'stance', time: 0 });
  const e = katana.group.matrix.elements;
  const along = (p) => (p[0] - e[12]) * e[4] + (p[1] - e[13]) * e[5] + (p[2] - e[14]) * e[6];
  const right = along(man.point('handR', [-0.283, 0.79, 0.04])), left = along(man.point('handL', [0.283, 0.79, 0.04]));
  assert.ok(right > left + 0.08, `the top hand is the right (${right.toFixed(2)} above ${left.toFixed(2)})`);
  assert.ok(left > 0.03 && right < 0.29, 'both are on the grip');
  man.release('R');
});

test('dispose frees the textures and geometry without throwing, and twice', () => {
  const katana = createKatana(GFX);
  katana.dispose();
  assert.doesNotThrow(() => katana.dispose());
});

test("Matthew's Katana is the katana with an orange and white grip, banded accents and a cloud menuki", async () => {
  const { createMatthewsKatana, MATTHEWS_KATANA_COLORS, KATANA_HANDLE_STYLES, KATANA_MENUKI_STYLES } = await import('../src/weapons/index.js');
  const blade = createMatthewsKatana(GFX), stock = createKatana(GFX);
  assert.equal(blade.name, "Matthew's Katana");
  assert.equal(blade.group.name, 'matthew-s-katana display');
  assert.deepEqual([...KATANA_HANDLE_STYLES], ['plain', 'banded']);
  assert.equal(blade.gripColor, '#F38020');
  assert.equal(blade.threadColor, '#FFFFFF');
  assert.equal(blade.accentColor, '#FFFFFF');
  assert.equal(blade.handleStyle, 'banded');
  assert.deepEqual([...KATANA_MENUKI_STYLES], ['creature', 'cloud']);
  assert.equal(blade.menukiStyle, 'cloud');
  assert.equal(stock.menukiStyle, 'creature');
  assert.equal(blade.menuki.children.length, 2, 'a cloud on each face of the grip');
  assert.ok(blade.menuki.children.every((c) => c.name.includes('cloud') && c.children.length === 5), 'each cloud is four puffs on a base');
  assert.equal(blade.hiltMetal, 'gold');
  assert.equal(blade.guardMetal, 'blackened iron');
  assert.equal(MATTHEWS_KATANA_COLORS.white, '#FFFFFF');
  assert.equal(blade.accents.children.length, 3, 'two bands and a kashira ring');
  // Same grip dimensions, so it is held the same way.
  assert.deepEqual({ ...blade.handleBounds }, { ...stock.handleBounds });
  assert.deepEqual({ ...blade.gripBounds }, { ...stock.gripBounds });
  assert.equal(blade.dimensions.overallLength, stock.dimensions.overallLength);
  assert.deepEqual({ ...blade.handling }, { ...stock.handling });
  blade.setAccentColor('#FAAE40');
  assert.equal(blade.accentColor, '#FAAE40');
  assert.throws(() => createKatana(GFX, { handleStyle: 'nope' }), /no handle style/);
  assert.throws(() => createKatana(GFX, { menukiStyle: 'nope' }), /no menuki style/);
  blade.dispose();
});

test('the stock katana is unchanged by default: a plain handle with no accents', () => {
  const stock = createKatana(GFX);
  assert.equal(stock.handleStyle, 'plain');
  assert.equal(stock.accents.children.length, 0);
  assert.equal(stock.gripColor, '#17181c');
  assert.equal(stock.hiltMetal, 'brass');
});
