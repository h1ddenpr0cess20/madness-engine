import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { moduleSource } from '../src/gfx/shaders/wgsl.js';
import { createShonen, SHONEN_PIERCINGS, SHONEN_TATTOOS } from '../src/people/shonen.js';
import * as ANGST_MALE from '../src/people/shonen/angst_male.js';
import * as ANGST_FEMALE from '../src/people/shonen/angst_female.js';

const part = (h, name) => h.parts.find((p) => p.name === name);
const angst = (options = {}) => createShonen(GFX, { figure: ANGST_MALE, ...options });
/** The middle of all the vertices of the parts whose names are in `names`, that are shown. */
const middle = (h, names) => {
  const sum = [0, 0, 0]; let n = 0;
  for (const p of h.parts) if (p.mesh.visible && names.includes(p.name)) for (let i = 0; i < p.position.array.length; i += 3) { for (let q = 0; q < 3; q++) sum[q] += p.position.array[i + q]; n++; }
  assert.ok(n, `none of ${names} is shown`);
  return sum.map((v) => v / n);
};
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const joint = (h, name) => { const m = h.skeleton, i = m.index.get(name), p = m.pivots[i], M = m.matrices.subarray(i * 12, i * 12 + 12); return [0, 1, 2].map((r) => M[r * 4] * p[0] + M[r * 4 + 1] * p[1] + M[r * 4 + 2] * p[2] + M[r * 4 + 3]); };

test('pierced: nothing but the brow until it is asked for, and then any place with anything it can have', () => {
  for (const figure of [ANGST_MALE, ANGST_FEMALE]) {
    const h = createShonen(GFX, { figure, drawing: 'cel' }), own = { browL: { type: 'barbell', size: 1 } };
    assert.deepEqual(h.piercings, own);
    assert.deepEqual(h.design.piercings ?? {}, {});
    // (His head's own skin, in cells of a centimeter: the nearest of it to a point is in the cells about that one, out to 5 cm.)
    const skin = part(h, 'body').data.position, cells = new Map(), cell = (x, y, z) => `${Math.floor(x * 100)},${Math.floor(y * 100)},${Math.floor(z * 100)}`;
    for (let v = 0; v < skin.length; v += 3) { const c = cell(skin[v], skin[v + 1], skin[v + 2]); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(v); }
    const nearest = (x, y, z) => {
      let best = Infinity;
      for (let ring = 0; ring <= 5 && best > (ring - 1) * 0.01; ring++) for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) for (let c = -ring; c <= ring; c++) {
        if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) === ring) for (const v of cells.get(cell(x + a / 100, y + b / 100, z + c / 100)) ?? []) best = Math.min(best, Math.hypot(skin[v] - x, skin[v + 1] - y, skin[v + 2] - z));
      }
      return best;
    };
    const brow = middle(h, ['pierced browL jewelry']);
    assert.ok(brow[0] > 0.02, 'through the left one');
    for (const [site, types] of Object.entries(SHONEN_PIERCINGS)) for (const type of types) {
      h.setPiercings({ [site]: type });
      const made = h.parts.filter((p) => p.name.startsWith(`pierced ${site} `));
      assert.ok(made.length, `${figure.NAME}: ${site} ${type}`);
      // (On the skin: some of it within a few millimeters of his face or his ear, and none of it far out.)
      let near = Infinity, out = 0;
      for (const p of made) for (let i = 0; i < p.data.position.length; i += 27) {
        const d = nearest(p.data.position[i], p.data.position[i + 1], p.data.position[i + 2]);
        near = Math.min(near, d); out = Math.max(out, d);
      }
      assert.ok(near < 0.006 && out < 0.045, `${figure.NAME}: ${site} ${type}, ${near} to ${out} m off`);
      h.setPiercings({ [site]: null });
    }
    assert.deepEqual(h.piercings, own);
  }
});

test('tattooed: nowhere until it is asked for, and then in the skin, wherever that shows, whatever is worn', () => {
  const h = angst({ drawing: 'cel' });
  assert.deepEqual(h.tattoos, {});
  assert.ok(!h.parts.some((p) => p.name.startsWith('tattoo')));
  for (const [h, uniform] of [[angst({ drawing: 'cel' }), 'street'], [createShonen(GFX), 'gi']]) {
    for (const [spot, drawings] of Object.entries(SHONEN_TATTOOS)) for (const of of drawings) {
      h.setTattoos({ [spot]: of });
      const made = h.parts.filter((p) => p.name.startsWith(`tattoo ${spot}`));
      assert.ok(made.length, `${uniform}: ${spot} ${of}`);
      for (const p of made) assert.ok(p.data.position.every(Number.isFinite) && p.data.count > 2, `${uniform}: ${spot} ${of}`);
      h.setTattoos({ [spot]: false });
    }
  }
  assert.ok(!h.parts.some((p) => p.name.startsWith('tattoo')));
});

test('a tattoo bends with the arm it is on, and is put on again for other clothes', () => {
  const h = angst({ drawing: 'cel', design: { tattoos: { forearmL: 'skull' } } }), at = () => middle(h, ['tattoo forearmL']);
  h.pose({ clip: 'idle', t: 0, time: 0 });
  const was = at();
  assert.ok(far(was, joint(h, 'foreL')) < 0.2);
  h.pose({ clip: 'stance', t: 0.3, time: 0.3 });
  assert.ok(far(at(), was) > 0.1 && far(at(), joint(h, 'foreL')) < 0.2, 'it goes with his arm');
  h.setLook({ uniform: 'hoodie' });
  h.setLook({ uniform: 'street' });
  h.pose({ clip: 'idle', t: 0, time: 0 });
  assert.ok(far(at(), was) < 0.02, 'where it was, with his arms bare again');
});

test('piercings and tattoos are part of his design, are drawn in every hand, and a wrong one is refused', () => {
  const h = angst({ design: { piercings: { lipL: { type: 'captive', size: 1.3 }, browL: false }, tattoos: { sleeveR: 'blackwork', knucklesL: { text: 'BASS' } }, look: { beads: '#c02020' } } });
  const { design } = h;
  assert.deepEqual(design.piercings, { browL: false, lipL: { type: 'captive', size: 1.3 } });
  assert.equal(design.tattoos.knucklesL.text, 'BASS');
  assert.deepEqual(angst({ design: JSON.parse(JSON.stringify(design)) }).design, design);
  for (const drawing of ['noir', 'manga', 'pencil']) {
    h.setDrawing(drawing);
    for (const p of h.parts.filter((q) => /^(pierced|tattoo)/.test(q.name))) {
      const m = p.mesh.material;
      assert.match(moduleSource({ kind: 'custom', output: 'srgb', material: m.id }, m), /@fragment fn fs/, `${drawing}: ${p.name}`);
    }
  }
  for (const bad of [{ piercings: { chin: 'stud' } }, { piercings: { septum: 'plug' } }, { tattoos: { knee: 'star' } }, { tattoos: { handL: 'whale' } }]) assert.throws(() => h.customize(bad), /shonen: no/);
  assert.deepEqual(h.design, design);
  h.resetDesign();
  assert.deepEqual([h.piercings, h.tattoos], [{ browL: { type: 'barbell', size: 1 } }, {}]);
});
