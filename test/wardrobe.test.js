import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { createZenithHero, ZENITH_HEROES } from 'madness-engine/people';

for (const name of ZENITH_HEROES) {
  test(name + ' plays Blender outfits with the same skeleton and clips', async () => {
    const hero = await createZenithHero(GFX, { name, includeWardrobe: true });
    const meshes = hero.group.children[0].children;
    const active = (prefix) => meshes.filter((m) => m.visible && m.name.startsWith(prefix));
    const styles = (prefix) => new Set(active(prefix).map((m) => m.name));
    assert.equal(Object.keys(hero.looks).length, 10);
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
    for (const key of ['Top', 'Outer', 'Bottom', 'Footwear', 'Neck', 'Eyewear', 'Bag']) {
      for (const option of hero.choices[key]) {
        if (option === 'Hero suit') continue;
        hero.customize({ [key]: option });
        const layers = [...styles(key + ' ')];
        if (option === 'None') assert.equal(layers.length, 0);
        else assert.ok(layers.some((label) => label.endsWith(option)), option);
      }
    }
    const coat = active('Outer ')[0];
    const pos = coat.geometry.attributes.position.array;
    const before = pos.slice();
    hero.setFeatures({ Muscle: 0.15, Hips: -0.21, Waist: 0.24, Smile: 0.2 });
    assert.ok(pos.some((p, i) => Math.abs(p - before[i]) > 0.0001));
    for (const clip of hero.clips) {
      hero.pose({ clip, t: 0.44 });
      for (const m of meshes.filter((m) => m.visible)) {
        assert.ok(m.geometry.attributes.position.array.every(Number.isFinite), m.name);
        assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite), m.name);
      }
    }
    const design = JSON.parse(JSON.stringify(hero.design));
    assert.throws(() => hero.customize({ Bottom: 'unknown' }), RangeError);
    hero.reset();
    assert.equal(active('Skin ').length, 0);
    assert.equal(active('Top ').length, 0);
    assert.ok(active('body / Suit').length);
    hero.customize(design);
    assert.deepEqual(hero.design, design);
    hero.dispose();
  });
}
