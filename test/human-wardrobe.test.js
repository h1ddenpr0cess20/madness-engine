import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from '../src/gfx/index.js';
import { createHuman, wardrobeLooks } from '../src/people/human.js';
import { caster } from '../src/people/human/kit.js';
import { garmentsFor } from '../src/people/human/outfits.js';

function dress(sex, names, detail) {
  const garments = garmentsFor(sex);
  const parts = {};
  let under = null;
  for (const name of names) {
    parts[name] = garments[name].build(detail, { under, sex });
    for (const part of parts[name]) {
      assert.ok(part.pos.every(Number.isFinite), name);
      assert.ok(part.idx.every((i) => i >= 0 && i < part.count), name);
      assert.ok(garments[name].materials.includes(part.material), part.name);
      if (part.lift) under = part.lift.map((v, i) => Math.max(v, under?.[i] ?? 0));
    }
  }
  return parts;
}

test('the belt stays inside the suit and the coat hangs past it without a shelf', () => {
  for (const detail of [0.5, 1]) {
    const suit = dress('male', ['briefs', 'dressShirt', 'trousers', 'dressBelt', 'tie', 'blazer'], detail);
    const width = (part, low, high) => {
      let extent = 0;
      for (const [i, z] of part.zones.entries()) {
        if (z.on !== 'arm' && z.y >= low && z.y < high) extent = Math.max(extent, Math.abs(part.pos[3 * i]));
      }
      return extent;
    };
    const waist = width(suit.blazer[0], 0.97, 1.01);
    assert.ok(waist > width(suit.dressBelt[0], 0.96, 1.02));
    assert.ok(waist < width(suit.blazer[0], 0.86, 0.92));
    assert.ok(waist < 0.21);
    assert.ok(suit.blazer.some((p) => p.name === 'lapels'));
    assert.ok(suit.blazer.every((p) => p.name !== 'zip tapes'));
    const buttons = suit.dressShirt.flatMap((p) => p.zones).filter((z) => z.on === 'button' && z.y > 1.035);
    assert.ok(buttons.length > 0 && buttons.every(garmentsFor('male').tie.covers));
  }
});

test('gi tails form a continuous back hem above the pants without a center spike', () => {
  for (const sex of ['male', 'female']) {
    const gi = dress(sex, ['briefs', 'giPants', 'giTop', 'belt'], 1);
    const back = gi.giTop[0].zones.filter((z) => z.y < 0.93 && z.z < 0 && Math.abs(z.sx) < 0.06);
    assert.ok(back.length > 10);
    assert.ok(back.every((z) => z.y >= 0.864 && z.z < -0.085), sex);
    assert.ok(gi.giTop.every((p) => p.name !== 'zip tapes'));
  }
});

test('every hat closes at a single crown point and all trim follows the head', () => {
  for (const name of ['fedora', 'cowboy', 'topHat', 'cap', 'beanie']) {
    const parts = garmentsFor('male')[name].build(1);
    const { pos, uv } = parts[0];
    for (let i = 1; uv[2 * i + 1] === 0; i++) {
      for (let a = 0; a < 3; a++) assert.ok(Math.abs(pos[a] - pos[3 * i + a]) < 1e-7, name);
    }
    assert.ok(parts.every((p) => p.weights.every((w) => w.head === 1)));
  }
});

test('the tank tucks into either skirt and returns to full length over shorts', () => {
  const { tank } = garmentsFor('female');
  const hem = (layers) => {
    const [part] = tank.build(0.5, { layers });
    return part.zones.reduce((low, z) => Math.min(low, z.y), Infinity);
  };
  for (const skirt of ['skirt', 'miniSkirt']) assert.ok(hem([skirt]) > 0.95);
  assert.ok(hem(['shorts']) < 0.91);
});

test('full length pants preserve the rolled boot collar above the ankle', () => {
  for (const sex of ['male', 'female']) {
    const outfit = garmentsFor(sex);
    for (const pants of ['jeans', 'trousers']) {
      const upper = outfit.boots.build(0.5)[0];
      const shaft = upper.zones.filter((z) => z.y > 0.12);
      assert.ok(shaft.length > 0 && shaft.every((z) => !outfit[pants].covers(z)));
      const hem = (layers) => outfit[pants].build(0.5, { sex, layers })[0].zones.reduce((lo, z) => Math.min(lo, z.y), Infinity);
      assert.ok(hem(['boots']) > 0.1);
      assert.ok(hem(['sneakers']) < 0.08);
    }
  }
});

test('the skirt covers both sides of the seat through a stride', () => {
  const human = createHuman(GFX, {
    sex: 'female', hair: null, glasses: null,
    outfit: ['bra', 'briefs', 'socks', 'tank', 'skirt', 'denimJacket', 'sneakers'],
  });
  for (const t of [0, 0.23, 0.48, 0.73]) {
    human.pose({ clip: 'walk', t, time: t });
    const g = human.garment('skirt').geometry, pos = g.attributes.position.array;
    const cast = caster({ pos, idx: g.index.array, weights: new Array(pos.length / 3).fill({ hips: 1 }) });
    let checked = 0;
    for (const { geometry } of [human.garment('briefs'), human.body]) {
      const p = geometry.attributes.position.array;
      for (const v of new Set(geometry.index.array)) {
        const [x, y, z] = p.subarray(v * 3, v * 3 + 3);
        if (z > 0 || Math.abs(x) > 0.16 || y < 0.701 || y > 0.913) continue;
        const hit = cast([x, y, -0.6], [0, 0, 1], 0.6);
        assert.ok(hit && hit.p[2] < z, `seat outside skirt at ${t}, vertex ${v}`);
        checked++;
      }
    }
    assert.ok(checked > 50);
  }
});

test('the fitted sweater does not fold back into itself along the side of the chest', () => {
  const human = createHuman(GFX, {
    sex: 'female', hair: null, glasses: null,
    outfit: ['bra', 'briefs', 'jeans', 'sweater'],
  });
  human.pose({ clip: 'idle', t: 0, time: 0 });
  const g = human.garment('sweater').geometry;
  const normals = g.attributes.normal.array;
  const pos = g.attributes.position.array, idx = g.index.array;
  for (let i = 0; i < pos.length; i += 3) {
    if (Math.abs(pos[i]) < 0.144 && pos[i + 1] > 1.08 && pos[i + 1] < 1.26 && pos[i + 2] > 0.08) {
      assert.ok(normals[i + 2] > 0, `inward sweater normal at vertex ${i / 3}`);
    }
  }
  // On the continuous front panel, inverted projected triangles indicate
  // that two rows have crossed. Weight by area to ignore thin UV slivers.
  let reversed = 0, area = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    if (Math.abs(pos[a]) > 0.15 || pos[a + 1] < 1.05 || pos[a + 1] > 1.26 || pos[a + 2] < 0.06) continue;
    const signed = (pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[b + 1] - pos[a + 1]) * (pos[c] - pos[a]);
    area += Math.abs(signed);
    reversed += Math.max(0, -signed);
  }
  assert.ok(area > 0.06 && reversed / area < 0.001, `folded fraction ${reversed / area}`);
  const cast = caster({ pos, idx, weights: new Array(pos.length / 3).fill({ hips: 1 }) });
  for (const side of [-1, 1]) {
    let previous;
    for (let row = 0; row < 36; row++) {
      const y = 1.11 + row * 0.004;
      const hit = cast([side * 0.13, y, 0.6], [0, 0, -1], 0.6);
      assert.ok(hit && hit.p[2] > 0.06, `missing panel at ${y}`);
      if (previous) assert.ok(Math.abs(previous - hit.p[2]) < 0.01, `ridge at ${y}`);
      previous = hit.p[2];
    }
  }
});

test('seated hems, raised sleeves and bent knees stay continuous through poses and a crossfade', () => {
  const human = createHuman(GFX, { sex: 'female', detail: 0.5, hair: null, glasses: null, outfit: [] });
  for (const [name, outfit, poses] of [
    ['miniDress', ['miniDress'], ['sit', 'read']],
    ['skirt', ['tank', 'skirt'], ['sit', 'read']],
    ['blazer', ['dressShirt', 'tie', 'blazer', 'trousers', 'dressBelt'], ['win', 'wave', 'attack']],
    ['giPants', ['giTop', 'giPants', 'belt'], ['run', 'jump']],
  ]) {
    human.dress(['bra', 'briefs', ...outfit]);
    human.pose({ clip: 'idle', t: 0, time: 0 });
    const g = human.garment(name).geometry, idx = g.index.array;
    const p = g.attributes.position.array, rest = p.slice();
    const distance = (a, b, v) => Math.hypot(v[a] - v[b], v[a + 1] - v[b + 1], v[a + 2] - v[b + 2]);
    for (const clip of poses) for (const mix of [0.5, 1]) {
      human.pose({ clip, t: clip === 'run' ? 0.75 : 0.5, time: 1, from: { clip: 'walk', t: 0.3 }, mix });
      const d = human.armDepth();
      assert.ok(Math.max(d.L, d.R) < 0.0025, name + ' arm overlap in ' + clip);
      let extension = 0;
      for (let i = 0; i < idx.length; i++) {
        const a = 3 * idx[i], b = 3 * idx[i % 3 === 2 ? i - 2 : i + 1];
        extension = Math.max(extension, distance(a, b, p) - distance(a, b, rest));
      }
      assert.ok(extension < 0.05, `${name} in ${clip} stretched by ${extension} m`);
    }
    human.pose({ clip: 'idle', t: 0, time: 0 });
    for (const v of idx) for (let i = 3 * v; i < 3 * v + 3; i++) assert.equal(p[i], rest[i]);
  }
});

test('the tank stays inside the waistband, including when the cropped jacket is worn', () => {
  const h = createHuman(GFX, { detail: 0.5, sex: 'female', hair: null, glasses: null,
    outfit: ['bra', 'briefs', 'tank', 'skirt', 'denimJacket'] });
  for (const clip of ['idle', 'walk', 'wave']) {
    h.pose({ clip, t: 0.23, time: 0.23 });
    const skirt = h.garment('skirt').geometry, pos = skirt.attributes.position.array;
    const cast = caster({ pos, idx: skirt.index.array, weights: new Array(pos.length / 3).fill({ hips: 1 }) });
    const top = h.garment('tank').geometry, p = top.attributes.position.array;
    let checked = 0;
    for (const v of new Set(top.index.array)) {
      const [x, y, z] = p.subarray(3 * v, 3 * v + 3);
      if (y < 0.92 || y > 0.965 || z < 0.05 || Math.abs(x) > 0.108) continue;
      const hit = cast([x, y, 0.5], [0, 0, -1], 0.5);
      assert.ok(hit && hit.p[2] > z, `tank outside skirt in ${clip} at ${v}`);
      checked++;
    }
    assert.ok(checked > 10);
  }
  h.dress(['bra', 'briefs', 'sweater', 'jeans']);
  assert.equal(h.garment('briefs').geometry.index.count, 0);
  h.remove('jeans');
  assert.ok(h.garment('briefs').geometry.index.count > 0);
});

test('raising the arms does not pull long spikes out of the blazer sleeve', () => {
  for (const sex of ['female', 'male']) {
    const h = createHuman(GFX, { sex, detail: 0.5, hair: null, glasses: null,
      outfit: ['briefs', 'dressShirt', 'tie', 'blazer', 'trousers', 'dressBelt'] });
    h.pose({ clip: 'idle', t: 0, time: 0 });
    const g = h.garment('blazer').geometry, idx = g.index.array;
    const p = g.attributes.position.array, rest = p.slice();
    for (const clip of ['win', 'wave']) {
      h.pose({ clip, t: 0.5, time: 1 });
      let worst = 0;
      for (let i = 0; i < idx.length; i++) {
        const a = idx[i] * 3, b = idx[i % 3 === 2 ? i - 2 : i + 1] * 3;
        const distance = (q) => Math.hypot(q[a] - q[b], q[a + 1] - q[b + 1], q[a + 2] - q[b + 2]);
        worst = Math.max(worst, distance(p) - distance(rest));
      }
      assert.ok(worst < (sex === 'female' ? 0.043 : 0.056), `${sex} ${clip} edge extension ${worst}`);
    }
  }
});

test('collar exteriors face out and jacket facings use their own texture layout', () => {
  for (const sex of ['female', 'male']) {
    const garments = garmentsFor(sex);
    for (const name of ['dressShirt', 'blazer', 'denimJacketButtoned']) {
      const parts = garments[name].build(0.5, { sex });
      const collar = parts.find(part => part.name === 'collar');
      const n = collar.normals();
      // Each cross section has eight vertices, with the outer wall
      // halfway up at the third. Open collars have two end caps first.
      const base = name === 'blazer' ? 32 : 0;
      let outside = 0, total = 0;
      for (let v = base + 2; v < collar.count; v += 8) {
        const i = 3 * v;
        if (n[i] * collar.pos[i] + n[i + 2] * (collar.pos[i + 2] - 0.028) > 0) outside++;
        total++;
      }
      assert.ok(total > 70 && outside > 0.95 * total, name);
      if (name === 'dressShirt') continue;
      const fabric = name === 'blazer' ? 'wool' : 'denim';
      assert.equal(parts[0].material, fabric);
      for (const part of parts.filter(p => ['collar', 'zip tapes', 'welts', 'lapels'].includes(p.name))) {
        assert.equal(part.material, fabric + 'Facing', part.name);
        assert.ok(garments[name].materials.includes(part.material));
      }
    }
  }
});

test('closed tops cover shoulder straps and removing them restores the full underlayer', () => {
  const h = createHuman(GFX, { detail: 0.5, sex: 'female', hair: null, glasses: null,
    outfit: ['bra', 'briefs', 'jeans'] });
  const count = () => h.garment('bra').geometry.index.count;
  const original = count();
  assert.ok(original > 0);
  for (const top of ['dressShirt', 'sweater', 'hoodie', 'denimJacketButtoned', 'jacketZipped']) {
    h.wear(top);
    assert.equal(count(), 0, top);
    h.remove(top);
    assert.equal(count(), original);
  }
  h.wear('jacket');
  assert.ok(count() > 0 && count() < original);
});

test('folded collars run from one point around the nape to the other point', () => {
  for (const sex of ['male', 'female']) {
    for (const name of ['dressShirt', 'denimJacket', 'denimJacketButtoned']) {
      const parts = garmentsFor(sex)[name].build(0.5, { sex });
      const leaf = parts.find(p => p.name === 'lapels');
      const edges = Array.from({ length: leaf.count }, () => []);
      for (let i = 0; i < leaf.idx.length; i++) {
        const a = leaf.idx[i], b = leaf.idx[i % 3 === 2 ? i - 2 : i + 1];
        edges[a].push(b);
        edges[b].push(a);
      }
      const connected = new Set([0]);
      for (const a of connected) for (const b of edges[a]) connected.add(b);
      assert.equal(connected.size, leaf.count);
      assert.ok(leaf.zones.some(z => z.z < -0.02 && z.y > 1.5), name);
      for (const side of [-1, 1]) {
        const points = leaf.zones.filter(z => z.sx * side > 0.035 && z.z > 0.1);
        const tip = Math.min(...points.map(z => z.y));
        assert.ok(tip > 1.39 && tip < 1.43, name);
      }
    }
  }
});

test('open denim covers tank straps on the shoulder while preserving the front opening', () => {
  const { denimJacket, tank } = garmentsFor('female');
  const straps = tank.build(0.5, { layers: ['skirt'] })[0].zones.filter(z => z.y > 1.46 && Math.abs(z.sx) > 0.07);
  assert.ok(straps.length > 10);
  assert.ok(straps.every(denimJacket.covers));
  assert.equal(denimJacket.covers({ zone: 'tank', on: 'trunk', y: 1.41, z: 0.11, sx: 0.02 }), false);
});

function castMesh(mesh) {
  const g = mesh.geometry, pos = g.attributes.position.array;
  return caster({ pos, idx: g.index.array, weights: new Array(pos.length / 3).fill({ hips: 1 }) });
}

test('field and camp pockets follow their panels at both detail levels', () => {
  for (const detail of [0.5, 1]) for (const sex of ['female', 'male']) {
    const { fieldJacket } = dress(sex, ['fieldJacket'], detail);
    const { campShirt } = dress(sex, ['campShirt'], detail);
    for (const parts of [fieldJacket, campShirt]) {
      const pocket = parts.find(p => p.name === 'welts');
      const field = parts === fieldJacket;
      assert.equal(pocket.count, 15 * 17 * (field ? 8 : 1));
      const hit = caster(parts[0]);
      for (let v = 0; v < pocket.count; v += 17) {
        const from = pocket.pos.slice(3 * v, 3 * v + 3);
        const h = hit(from, [0, 0, -1], 0.035);
        assert.ok(h, `${sex} detached pocket edge at ${from}`);
      }
    }
  }
});

test('contrast sleeves meet the torso on a continuous shoulder contour', () => {
  for (const detail of [0.5, 1]) {
    const [shell] = dress('female', ['varsityJacket'], detail).varsityJacket;
    const panels = new Map();
    for (let i = 0; i < shell.idx.length; i += 3) {
      const tri = shell.idx.slice(i, i + 3);
      const material = shell.faceMaterial(...tri);
      for (const v of tri) panels.set(v, (panels.get(v) ?? 0) | (material === 'sleeves' ? 1 : 2));
    }
    const seam = [...panels].filter(([, m]) => m === 3).map(([v]) => v);
    for (const side of [-1, 1]) assert.ok(seam.some(v => side * shell.pos[3 * v] > 0.1));
    for (const v of seam) {
      const w = shell.weights[v];
      assert.ok(Math.abs((w.armL ?? 0) + (w.armR ?? 0) - 0.5) < 1e-6);
    }
  }
});

test('the new outfits switch without losing panels, cuffs or arm clearance', () => {
  for (const sex of ['female', 'male']) {
    const h = createHuman(GFX, { sex, detail: 0.5, hair: null, glasses: null, outfit: [] });
    const all = wardrobeLooks(sex);
    assert.equal(Object.keys(all).length, 5);
    for (const pieces of Object.values(all)) {
      const outfit = sex === 'female' ? ['bra', ...pieces] : pieces;
      h.dress(outfit);
      assert.deepEqual(new Set(h.outfit), new Set(outfit));
      for (const name of pieces) {
        const mesh = h.garment(name);
        if (name === 'varsityJacket' || name === 'joggers') {
          const surfaces = new Set(mesh.geometry.groups.map(g => mesh.material[g.materialIndex].name));
          assert.ok(surfaces.has(name === 'joggers' ? 'human fleeceRib' : 'human sleeves'));
        }
      }
      for (const clip of ['idle', 'run', 'sit', 'win']) {
        h.pose({ clip, time: 0.4, t: 0.6 });
        const depth = h.armDepth();
        assert.ok(Math.max(depth.L, depth.R) < 0.005, sex + ' ' + pieces + ' ' + clip);
        for (const name of pieces) {
          const g = h.garment(name).geometry;
          assert.ok(g.attributes.position.array.every(Number.isFinite), name);
          assert.ok(g.attributes.normal.array.every(Number.isFinite), name);
        }
      }
    }
  }
});

test('sitting keeps the front of both skirt lengths over the lap and the back behind the calves', () => {
  const h = createHuman(GFX, { sex: 'female', detail: 0.5, hair: null, glasses: null, outfit: ['briefs', 'tank', 'skirt'] });
  for (const name of ['skirt', 'miniSkirt']) {
    h.wear(name);
    for (const clip of ['sit', 'read']) {
      h.pose({ clip, t: 1, time: 1 });
      const skirt = castMesh(h.garment(name)), body = castMesh(h.body), briefs = castMesh(h.garment('briefs'));
      for (const side of [-1, 1]) {
        for (const z of [0.09, 0.12, ...(name === 'skirt' ? [0.18, 0.23, 0.26] : [])]) {
          const from = [side * 0.118, 0.78, z], down = [0, -1, 0];
          const cloth = skirt(from, down), inside = [body(from, down), briefs(from, down)].filter(Boolean);
          assert.ok(cloth && inside.length && inside.every(hit => cloth.dist < hit.dist), name + ' lap at ' + z);
        }
        if (name === 'skirt') {
          for (const y of [0.28, 0.31, 0.34]) {
            const from = [side * 0.132, y, -0.35], forward = [0, 0, 1];
            const calf = body(from, forward, 0.8), panel = skirt(from, forward, 0.8);
            assert.ok(calf && (!panel || panel.dist < calf.dist), name + ' calf at ' + y);
          }
        }
      }
    }
  }
});

test('the bomber clears a sweater at the zip and the back, including after a change of outfit', () => {
  const h = createHuman(GFX, { sex: 'female', detail: 0.5, hair: null, glasses: null,
    outfit: ['briefs', 'tshirt', 'jeans', 'jacket'] });
  for (const layer of ['tshirt', 'sweater']) {
    h.wear(layer);
    const outer = castMesh(h.garment('jacket')), inner = castMesh(h.garment(layer));
    let seen = 0;
    for (const side of [-1, 1]) {
      for (const [x, y, z] of [[0.09, 0.925, -0.5], [0.12, 0.93, -0.5], [0.058, 1.26, 0.5], [0.058, 1.28, 0.5]]) {
        const from = [side * x, y, z], dir = [0, 0, -Math.sign(z)];
        const coat = outer(from, dir), shirt = inner(from, dir);
        assert.ok(coat, 'missing outer layer');
        if (!shirt) continue;
        seen++;
        assert.ok(coat.dist < shirt.dist, layer + ' through jacket at ' + from);
      }
    }
    assert.ok(seen >= 2, layer);
  }
});

test('seeking from a deep bend gives the same jacket as playing directly to a run', () => {
  for (const sex of ['male', 'female']) {
    const h = createHuman(GFX, { sex, detail: 0.5, hair: null, brows: null, glasses: null });
    const g = h.garment('jacket').geometry, p = g.attributes.position.array;
    const step = { clip: 'run', t: 0.15, time: 0.15 };
    h.pose(step);
    const first = p.slice();
    h.pose({ clip: 'sit', t: 1, time: 1 });
    h.pose({ clip: 'walk', t: 0.4, time: 0.4 });
    h.pose(step);
    for (const v of g.index.array) for (let i = 3 * v; i < 3 * v + 3; i++) assert.equal(p[i], first[i]);
  }
});

test('the turned skirt hem clears each calf as the heel lifts in a run', () => {
  const h = createHuman(GFX, { sex: 'female', detail: 0.5, hair: null, glasses: null,
    outfit: ['briefs', 'tank', 'skirt', 'boots'] });
  const g = h.body.geometry, p = g.attributes.position.array, rest = p.slice(), tris = g.index.array;
  // Trace the edges of the lower legs against the actual panel and its fold.
  for (const t of [45 / 24, 46 / 24, 50 / 24, 51 / 24]) {
    h.pose({ clip: 'run', t, time: t });
    const cast = castMesh(h.garment('skirt'));
    let checked = 0;
    for (let j = 0; j < tris.length; j++) {
      const a = tris[j] * 3, b = tris[j % 3 === 2 ? j - 2 : j + 1] * 3;
      if (rest[a + 1] > 0.49 || rest[a + 1] < 0.17 || a >= b) continue;
      const d = [0, 1, 2].map(i => p[b + i] - p[a + i]), length = Math.hypot(...d);
      if (length < 1e-6) continue;
      assert.ok(!cast(p.subarray(a, a + 3), d.map(x => x / length), length), 'calf through hem at ' + t);
      checked++;
    }
    assert.ok(checked > 100);
  }
});
