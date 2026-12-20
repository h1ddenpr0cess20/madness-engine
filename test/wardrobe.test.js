import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { createZenithHero, ZENITH_HEROES } from 'madness-engine/people';

for (const name of ZENITH_HEROES) {
  test(name + ' plays Blender outfits with the same skeleton and clips', async () => {
    const hero = await createZenithHero(GFX, { name, includeWardrobe: true });
    const portrait = hero.features;
    assert.deepEqual(hero.defaults.features, portrait);
    const meshes = hero.group.children[0].children;
    const active = (prefix) => meshes.filter((m) => m.visible && m.name.startsWith(prefix));
    const styles = (prefix) => new Set(active(prefix).map((m) => m.name));
    assert.equal(Object.keys(hero.looks).length, 20);
    assert.ok(active('body / Suit').length);
    assert.equal(active('Top ').length, 0);
    for (const look of Object.values(hero.looks)) {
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
    assert.equal(hero.choices.hairStyle.length, 9);
    hero.setPart('hair', false);
    hero.setColors({ Hair: '#0000ff' });
    hero.setPart('hair', true);
    for (const hairStyle of hero.choices.hairStyle) {
      hero.customize({ hairStyle });
      assert.equal(styles('hair').size, 1);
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
