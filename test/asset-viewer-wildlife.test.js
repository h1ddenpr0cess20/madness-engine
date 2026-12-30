import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { wildlifeItems } from '../examples/asset-viewer/src/wildlife.js';
import { BIRD_KINDS, BUTTERFLY_KINDS } from '../src/wildlife/index.js';

const items = wildlifeItems(() => ({ Triangles: 1 }));

test('the asset viewer lists every bird and butterfly', () => {
  assert.equal(items.length, BIRD_KINDS.length + BUTTERFLY_KINDS.length);
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  assert.match(readFileSync(new URL('../examples/asset-viewer/src/catalog.js', import.meta.url), 'utf8'), /\.\.\.wildlifeItems\(countOf\)/);
});

test('the butterflies credit the photographer of their wings, as the license asks', () => {
  for (const item of items.filter((i) => i.group === 'butterflies')) assert.match(item.credit, /Didier Descouens, CC BY-SA 4\.0/);
});

test('every clip of a bird and of a butterfly plays', async () => {
  const builds = [['wildlife/cardinal', { pose: 'perched' }], ['wildlife/cardinal', { pose: 'flying' }], ['wildlife/monarch', {}]];
  for (const [id, options] of builds) {
    const built = await items.find((i) => i.id === id).build(options);
    const snapshot = () => {
      built.object.updateMatrixWorld(true);
      const values = [];
      built.object.traverse((o) => values.push(...o.matrixWorld.elements));
      return values;
    };
    for (const clip of built.clips) {
      built.pose({ clip, time: 0 });
      built.pose({ clip, time: 0.13 });
      const first = snapshot();
      built.pose({ clip, time: 0.42 });
      if (clip !== 'gliding') assert.notDeepEqual(snapshot(), first);
      built.pose({ clip, time: 0.13 });
      assert.ok(snapshot().every((v, i) => Math.abs(v - first[i]) < 1e-8), `${id} ${clip} did not rewind`);
    }
    built.dispose();
  }
});
