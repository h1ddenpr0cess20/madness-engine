import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { createHero, HERO_FIGURES } from 'madness-engine/people';

// A material boundary splits the exported vertices. Both sides of a
// stitched edge must still coincide, even after posing and changing build.
function sharedPoints(a, b) {
  function points(mesh) {
    const p = mesh.geometry.attributes.position.array;
    const result = new Set();
    for (let i = 0; i < p.length; i += 3) result.add(p.subarray(i, i + 3).join('/'));
    return result;
  }
  const left = points(a), right = points(b);
  return [...left].filter((v) => right.has(v)).length;
}

for (const figure of HERO_FIGURES) {
  test(figure + ' plays Blender outfits with the same skeleton and clips', async () => {
    const hero = await createHero(GFX, { figure, includeWardrobe: true });
    const portrait = hero.features;
    assert.deepEqual(hero.defaults.features, portrait);
    const meshes = hero.group.children[0].children;
    const active = (prefix) => meshes.filter((m) => m.visible && m.name.startsWith(prefix));
    const styles = (prefix) => new Set(active(prefix).map((m) => m.name));
    assert.equal(Object.keys(hero.looks).length, 21);
    assert.ok(active('body / Suit').length);
    assert.equal(active('Top ').length, 0);
    hero.livePose({ after: (k) => k.reset() });
    // Check the back of the waistband in pattern coordinates. More negative
    // Z is closer to the viewer from behind.
    const unit = hero.defaults.features.Height / 190;
    // Shoot from inside the torso so an outer sleeve cannot enlarge the
    // measured chest. The narrowest band sits above the trouser waistband.
    const ray = new GFX.Raycaster();
    hero.group.updateMatrixWorld(true);
    function radius(slot, y) {
      const origin = hero.group.children[0].localToWorld(new GFX.Vector3(0, y * unit, 3.4 * unit));
      ray.set(origin, new GFX.Vector3(1, 0, 0));
      const [hit] = ray.intersectObjects(active(slot + ' '), false);
      assert.ok(hit, slot + ' panel at ' + y);
      return hit.distance / unit;
    }
    for (const title of ['Boardwalk', 'Office', 'Evening suit', 'Moto', 'Transit', 'Gi']) {
      hero.customize(hero.looks[title]);
      const top = radius('Top', 122);
      assert.ok(top < 0.84 * radius('Top', 143), title + ' shirt taper');
      if (hero.design.Outer !== 'None') {
        const coat = radius('Outer', 122);
        assert.ok(coat > top && coat < 0.86 * radius('Outer', 143), title + ' layered waist');
      }
    }
    function waist(prefix) {
      let rear = Infinity;
      for (const m of active(prefix)) {
        const p = m.geometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          if (Math.abs(p[i]) < 4 * unit && Math.abs(p[i + 1] - 109.5 * unit) < 1.6 * unit) {
            rear = Math.min(rear, p[i + 2] / unit);
          }
        }
      }
      return rear;
    }
    for (const [title, look] of Object.entries(hero.looks)) {
      hero.customize(look);
      assert.equal(active('body / Suit').length, 0);
      assert.equal(active('cape').length, 0);
      assert.equal(active('Skin   /   head').length, 1);
      assert.equal(active('hair').length, 1);
      assert.equal(active('body / Iris').length, 1);
      assert.equal(active('body / Brows').length, 1);
      assert.equal(styles('Footwear ').size, 1);
      assert.equal(styles('Bottom ').size, 1);
      assert.equal(styles('Top ').size, ['None', 'Flight vest'].includes(look.Outer) ? 2 : 1);
      assert.equal(styles('Outer ').size, look.Outer === 'None' ? 0 : 1);
      assert.equal(styles('Bag ').size, look.Bag === 'None' ? 0 : 1);
      if (look.Bag !== 'None') {
        const layer = look.Outer === 'None' ? 'Shirt' : look.Outer === 'Flight vest' ? 'Quilted' : 'Coat';
        assert.ok(active('Bag ').every((m) => m.name.endsWith(layer + '   /   ' + look.Bag)), title);
      }
      const neck = active('Skin   /   head')[0].geometry.attributes.position.array;
      for (let i = 0; i < neck.length; i += 3) {
        assert.ok(neck[i + 1] > 157 * unit && Math.abs(neck[i]) < 12 * unit, title + ' exposed shoulder');
      }
      const shirt = waist('Top '), belt = waist('Bottom ');
      const loose = ['Rib crew', 'Box tee', 'Breton', 'Tennis knit', 'Gi jacket'].includes(look.Top);
      assert.ok(Number.isFinite(shirt) && Number.isFinite(belt), title);
      assert.ok(loose ? shirt < belt : shirt > belt, title + ' waistband');
      if (!['None', 'Cropped blazer'].includes(look.Outer)) {
        assert.ok(waist('Outer ') < Math.min(shirt, belt), title + ' jacket');
      }
      const legs = active('Skin   /   shins');
      const short = ['Shorts', 'Knife pleats'].includes(look.Bottom);
      assert.equal(legs.length, short ? 1 : 0, title);
      if (short) {
        const p = legs[0].geometry.attributes.position.array;
        for (const side of [-1, 1]) {
          assert.ok(p.some((x, i) => i % 3 === 0 && side * x > 0 && p[i + 1] > 76 * unit), title + ' thigh');
        }
      }
    }
    // Sample the two spots where the accessories cross a second layer.
    // Axes are in the Blender pattern coordinates used above.
    function section(slot, inside, axis) {
      const values = [];
      for (const mesh of active(slot + ' ')) {
        const p = mesh.geometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          if (inside(p[i] / unit, p[i + 1] / unit, p[i + 2] / unit)) values.push(p[i + axis] / unit);
        }
      }
      assert.ok(values.length, slot);
      return values;
    }
    const collar = figure === 'male' ? 165 : 163;
    const nape = (x, y, z) => Math.abs(x) < 1.4 && Math.abs(y - collar + 1.8) < 0.85 && z < 0;
    const ribs = (x, y, z) => x > 16 && Math.abs(z - 2.55) < 1.6 && Math.abs(y - 117) < 2;
    for (const features of [{ Mass: -0.15, Waist: -0.18 }, { Mass: 0.23, Waist: 0.19 }]) {
      hero.customize({ ...hero.looks.Gallery, features });
      assert.ok(Math.min(...section('Neck', nape, 2)) > Math.max(...section('Outer', nape, 2)), 'chain under blazer');
      hero.customize(hero.looks.Transit);
      assert.ok(Math.min(...section('Bag', ribs, 0)) > Math.max(...section('Outer', ribs, 0)), 'sling over vest');
    }
    // View the underside of every hem during a high kick. The pleats have
    // independent fitted shorts while trouser linings share the cuff ring.
    hero.customize(hero.looks.Harbour);
    hero.setFeatures({ Mass: 0.23, Waist: 0.19, Hips: 0.2 });
    hero.livePose({ clip: 'roundhouse', t: 0.42 });
    const fabric = (slot, name) => active(slot + ' ').find((m) =>
      !m.name.endsWith(' sleeves') && m.material.name.endsWith('/   ' + name));
    assert.ok(sharedPoints(fabric('Top', 'jersey'), fabric('Top', 'cream')) >= 11 * 2 * 72);
    for (const Bottom of hero.choices.Bottom) {
      hero.customize({ Bottom });
      const lining = fabric('Bottom', 'lining');
      assert.ok(lining, Bottom);
      if (Bottom === 'Knife pleats') {
        assert.ok(lining.geometry.attributes.position.count > 2000);
      } else {
        assert.ok(sharedPoints(fabric('Bottom', 'denim'), lining) >= 2 * 44, Bottom);
      }
    }
    hero.reset();
    hero.livePose({ after: (k) => k.reset() });
    hero.customize(hero.looks.Gi);
    assert.equal(hero.design.Top, 'Gi jacket');
    assert.equal(hero.design.Bottom, 'Gi pants');
    assert.equal(hero.design.Footwear, 'Barefoot');
    assert.equal(active('Skin   /   wrists').length, 1);
    assert.equal(active('Skin   /   hands').length, 0);
    const feet = active('Footwear ')[0];
    assert.equal(feet.material.color.getHexString(), hero.colors.Skin.slice(1).toLowerCase());
    const belt = active('Top ').find((m) => m.material.name.endsWith('/   obi'));
    hero.setColors({ Tie: '#2673af' });
    assert.equal(belt.material.color.getHexString(), '2673af');
    // The sleeve cap and shaft have distinct UVs at their seam. Find
    // coincident vertices in the rest pose and check both sides in motion.
    const sleeve = active('Top ').find((m) => m.name.endsWith('sleeves') && m.material.name.endsWith('canvas'));
    const arm = sleeve.geometry.attributes.position.array;
    const seen = new Map(), seam = [];
    for (let i = 0; i < arm.length; i += 3) {
      if (arm[i + 1] < 128 * unit || arm[i + 1] > 132 * unit) continue;
      const point = arm.subarray(i, i + 3).join('/');
      if (seen.has(point)) seam.push([seen.get(point), i]);
      else seen.set(point, i);
    }
    assert.ok(seam.length >= 80);
    for (const clip of ['cross', 'front-kick', 'roundhouse']) {
      hero.livePose({ clip, t: 0.46 });
      for (const [i, j] of seam) {
        assert.ok(Math.hypot(arm[i] - arm[j], arm[i + 1] - arm[j + 1], arm[i + 2] - arm[j + 2]) < 0.0001, clip);
      }
      for (const m of [...active('Top '), ...active('Bottom '), feet]) {
        assert.ok(m.geometry.attributes.position.array.every(Number.isFinite), clip + ' ' + m.name);
      }
    }
    for (const key of ['Top', 'Outer', 'Bottom', 'Footwear', 'Neck', 'Eyewear', 'Bag', 'Earrings', 'Wrist']) {
      for (const option of hero.choices[key]) {
        if (option === 'Hero suit') continue;
        hero.customize({ [key]: option });
        const layers = [...styles(key + ' ')];
        if (option === 'None') assert.equal(layers.length, 0);
        else assert.ok(layers.some((label) => label.endsWith(option)), option);
      }
    }
    assert.equal(hero.choices.hairStyle.length, 18);
    hero.setPart('hair', false);
    hero.setColors({ Hair: '#0000ff' });
    hero.setPart('hair', true);
    for (const hairStyle of hero.choices.hairStyle) {
      hero.customize({ hairStyle });
      assert.equal(new Set([...styles('hair')].map((name) => name.replace(/ \/ scalp$/, ''))).size, 1);
      const colors = active('hair').map((m) => m.material.color);
      assert.ok(colors.every((c) => c.r === 0 && c.g === 0 && c.b > 0.5), hairStyle);
      assert.ok(colors.some((c) => c.b > 0.99), hairStyle);
      hero.setColors({ Hair: '#ffffff' });
      assert.ok(colors.every((c) => c.r === c.b && c.g === c.b && c.b > 0.5), hairStyle);
      hero.setColors({ Hair: '#0000ff' });
    }
    for (const [top, prefix] of [['Henley', 'Skin   /   head'], ['Hero suit', 'body / Skin']]) {
      hero.customize({ Top: top });
      const head = active(prefix)[0].geometry.attributes.position.array;
      for (const key of ['Chin dimple', 'Cheek plane', 'Nose tip', 'Half smile']) {
        const before = head.slice();
        hero.setFeatures({ [key]: top === 'Henley' ? -0.45 : 0.45 });
        assert.ok(head.some((x, i) => Math.abs(x - before[i]) > 0.0001), prefix + key);
      }
    }
    hero.customize({ Top: 'Henley' });
    const coat = active('Outer ')[0];
    const pos = coat.geometry.attributes.position.array;
    const before = pos.slice();
    hero.setFeatures({ Muscle: 0.15, Hips: -0.21, Waist: 0.24, Smile: 0.2 });
    assert.ok(pos.some((p, i) => Math.abs(p - before[i]) > 0.0001));
    for (const clip of hero.clips) {
      hero.pose({ clip, t: 0.44 });
      for (const m of meshes.filter((m) => m.isMesh && m.visible)) {
        assert.ok(m.geometry.attributes.position.array.every(Number.isFinite), m.name);
        assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite), m.name);
      }
    }
    // The Blender frames alone should be visible, following the head even
    // when facial features change and the motion solver is active.
    const glasses = () => {
      const meshes = [];
      hero.group.traverseVisible((o) => { if (/eyewear|sunglasses/i.test(o.name)) meshes.push(o); });
      return meshes;
    };
    for (const Eyewear of hero.choices.Eyewear) {
      hero.customize({ Eyewear });
      hero.livePose({ after: (k) => k.reset() });
      if (Eyewear === 'None') {
        assert.equal(glasses().length, 0);
        continue;
      }
      const frames = glasses();
      assert.ok(frames.length && frames.every((m) => m.name.endsWith(Eyewear)));
      const rest = frames.map((m) => m.geometry.attributes.position.array.slice());
      hero.setFeatures({ 'Nose bridge': -0.2, 'Eye spacing': 0.16 });
      hero.livePose({ clip: 'run', time: 0.42, after: (k) => k.turn('head', 0.2, -0.5, 0) });
      frames.forEach((m, j) => {
        const pos = m.geometry.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3) {
          const expected = hero.skeleton.point('head', rest[j].subarray(i, i + 3));
          for (let a = 0; a < 3; a++) assert.ok(Math.abs(pos[i + a] - expected[a]) < 0.0001, m.name);
        }
      });
    }
    const design = JSON.parse(JSON.stringify(hero.design));
    assert.throws(() => hero.customize({ Bottom: 'unknown' }), RangeError);
    hero.reset();
    assert.deepEqual(hero.features, portrait);
    assert.equal(glasses().length, 0);
    assert.equal(active('Skin ').length, 0);
    assert.equal(active('Top ').length, 0);
    assert.ok(active('body / Suit').length);
    hero.customize(design);
    assert.deepEqual(hero.design, design);
    hero.dispose();
  });
}
