import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { moduleSource } from '../src/gfx/shaders/wgsl.js';
import { programSources } from '../src/gfx/shaders/glsl.js';
import { createShonen, decodePart, SHONEN_HAIRSTYLES, SHONEN_UNIFORMS } from '../src/people/shonen.js';
import * as ANGST_MALE from '../src/people/shonen/angst_male.js';
import * as ANGST_FEMALE from '../src/people/shonen/angst_female.js';
import { createMadnessSword } from '../src/weapons/index.js';

const part = (h, name) => h.parts.find((p) => p.name === name), shown = (h) => h.parts.filter((p) => p.mesh.visible).map((p) => p.name);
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

test('the male Angst comes dressed: a T-shirt, jeans and skate shoes, his own eyes and hair, a barbell and a cigarette, in low light', () => {
  const h = angst(), on = shown(h);
  assert.equal(h.drawing, 'noir');
  assert.deepEqual([h.look.uniform, h.look.shoes, h.look.eyes, h.look.hairstyle], ['street', 'skate', 'cold', 'own']);
  for (const n of ['track jacket', 'track pants', 'bare arms', 'nape', 'cloth folds', 'jean seams', 'shoes', 'shoe soles', 'laces', 'socks', 'sock stripes', 'nails', 'pierced browL jewelry', 'cigarette filter']) assert.ok(on.includes(n), `${n} (${on.join(', ')})`);
  for (const n of ['gi', 'pants', 'belt', 'slippers', 'outsole', 'solar rays']) assert.ok(!on.includes(n), `no ${n}`);
  assert.deepEqual(h.design, createShonen(GFX, { figure: ANGST_MALE, design: h.design }).design);
});

test('his fingers are round to the end: no edge on one longer than a few millimeters', () => {
  const d = decodePart(ANGST_MALE.PARTS.find((p) => p.name === 'hands'), ANGST_MALE.BOUNDS), tips = new Set(ANGST_MALE.BONES.flatMap(([n], i) => (/^(index|middle|ring|pinky)3/.test(n) ? [i] : [])));
  let longest = 0, count = 0;
  const own = (v) => { let best = 0; for (let j = 1; j < 4; j++) if (d.skinWeight[v * 4 + j] > d.skinWeight[v * 4 + best]) best = j; return tips.has(d.skinIndex[v * 4 + best]); };
  for (let i = 0; i < d.index.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = d.index[i + j], b = d.index[i + ((j + 1) % 3)];
    if (!own(a) || !own(b)) continue;
    count++; longest = Math.max(longest, Math.hypot(...[0, 1, 2].map((q) => d.position[a * 3 + q] - d.position[b * 3 + q])));
  }
  assert.ok(count > 2000 && longest < 0.0045, `${count} edges, the longest ${longest * 1000} mm`);
});

test('the neck goes with the shirt at its foot and with his head at its top, and the shirt stays when he turns', () => {
  const h = angst({ drawing: 'cel' }), nape = part(h, 'nape'), jacket = part(h, 'track jacket');
  h.pose({ clip: 'idle', t: 0, time: 0 });
  const was = nape.position.array.slice(), shirt = jacket.position.array.slice(), rest = nape.data.position;
  h.pose({ clip: 'idle', t: 0, time: 0, turns: { neck: [0, 0.5, 0], head: [0, 0.4, 0] } });
  const ys = Array.from({ length: rest.length / 3 }, (_, v) => rest[v * 3 + 1]), top = Math.max(...ys);
  const moved = (v) => Math.hypot(...[0, 1, 2].map((q) => nape.position.array[v * 3 + q] - was[v * 3 + q]));
  assert.ok(moved(0) < 0.002 && moved(30) < 0.002, 'the foot of it is let be');
  assert.ok(ys.some((y, v) => y === top && moved(v) > 0.02), 'its top turns');
  jacket.position.array.forEach((v, i) => assert.ok(Math.abs(v - shirt[i]) < 1e-4, 'the shirt is let be'));
});

test('a cigarette is between his lips, in either hand, or not there, and goes back to his lips for a weapon', () => {
  const h = angst({ drawing: 'cel' }), CIGARETTE = ['cigarette filter', 'cigarette paper', 'cigarette ash'];
  const at = () => { h.pose({ clip: 'idle', t: 0, time: 0 }); return middle(h, CIGARETTE); };
  assert.ok(far(at(), joint(h, 'head')) < 0.16, 'at his mouth');
  for (const S of ['L', 'R']) {
    h.customize({ gear: { cigarette: S } });
    assert.ok(far(at(), joint(h, `index1${S}`)) < 0.09, `in his ${S} hand`);
  }
  assert.equal(JSON.parse(JSON.stringify(h.design)).gear.cigarette, 'R');
  h.hold(createMadnessSword(GFX));
  assert.ok(far(at(), joint(h, 'head')) < 0.16, 'back at his mouth');
  h.release();
  assert.ok(far(at(), joint(h, 'index1R')) < 0.09, 'and in his hand again');
  h.customize({ gear: { cigarette: false } });
  assert.ok(!shown(h).some((n) => CIGARETTE.includes(n)));
  h.customize({ gear: { cigarette: null } });
  assert.ok(far(at(), joint(h, 'head')) < 0.16);
});

test('any of it can be changed: hair, clothes, shoes, colors, and the other figures can wear what he does', () => {
  const h = angst();
  assert.ok(h.hairstyles.every((name) => !SHONEN_HAIRSTYLES.includes(name)));
  for (const hairstyle of h.hairstyles) { h.setLook({ hairstyle }); assert.ok(h.parts.some((p) => p.hair === hairstyle && p.mesh.visible), hairstyle); }
  h.setLook({ uniform: 'henley', shoes: 'highTops', hairstyle: 'own' });
  for (const n of ['henley placket', 'ankle panels']) assert.ok(shown(h).includes(n), n);
  h.resetDesign();
  assert.ok(shown(h).includes('nape') && shown(h).includes('shoes'));
  h.setLook({ gi: '#c03030' });
  assert.equal(h.look.gi, '#c03030');
  const hero = createShonen(GFX);
  assert.ok(!shown(hero).includes('shoes') && !shown(hero).includes('cigarette filter'), 'the fighter is as he was');
  hero.customize({ look: { uniform: 'street', shoes: 'skate' }, gear: { cigarette: true }, piercings: { browL: true } });
  for (const n of ['nape', 'cloth folds', 'shoes', 'pierced browL jewelry', 'cigarette filter']) assert.ok(shown(hero).includes(n), `the fighter's ${n}`);
  assert.throws(() => hero.setLook({ shoes: 'clogs' }));
});

test('drawn in low light: every surface, on both backends, and back; his eyes look where they are told', () => {
  const h = angst();
  for (const p of h.parts.filter((q) => q.mesh.visible)) {
    const m = p.mesh.material;
    assert.ok(m.isShaderMaterial, p.name);
    assert.match(moduleSource({ kind: 'custom', output: 'srgb', material: m.id }, m), /@fragment fn fs/);
    assert.equal(programSources({ kind: 'custom', output: 'srgb', material: m.id }, m).length, 2);
  }
  const eye = part(h, 'eyeL cold') ?? h.parts.find((p) => p.name.startsWith('eyeL') && p.mesh.visible);
  const uv = () => Array.from((eye.mesh.geometry.attributes.uv ?? eye.mesh.geometry.getAttribute('uv')).array).join(), look = () => { h.pose({ clip: 'idle', t: 0, time: 0 }); return eye.position.array.join() + uv(); };
  const ahead = look();
  h.setStyle({ gaze: [0.4, 0] });
  assert.notEqual(look(), ahead);
  h.setDrawing('cel');
  assert.ok(h.parts.every((p) => !p.mesh.material.isShaderMaterial));
});

test('between his lips: none of the cigarette is over the line they meet in, and it goes in past them', () => {
  for (const figure of [ANGST_MALE, ANGST_FEMALE]) {
    const h = createShonen(GFX, { figure, drawing: 'cel', design: { gear: { cigarette: true } } });
    h.pose({ clip: 'idle', t: 0, time: 0 });
    const mouth = part(h, 'mouth').position.array, filter = part(h, 'cigarette filter').position.array, ys = (a) => Array.from({ length: a.length / 3 }, (_, i) => a[i * 3 + 1]), zs = (a) => Array.from({ length: a.length / 3 }, (_, i) => a[i * 3 + 2]);
    assert.ok(Math.max(...ys(filter)) < Math.max(...ys(mouth)) + 0.0005 && Math.max(...ys(filter)) > Math.min(...ys(mouth)) - 0.003, `${figure.NAME}: up against the upper lip`);
    assert.ok(Math.min(...zs(filter)) < Math.max(...zs(mouth)) - 0.004, `${figure.NAME}: in past the lips`);
  }
});

test('the female Angst is his counterpart: his clothes cut close on her, black hair of her own, and as much of her can be changed', () => {
  const her = createShonen(GFX, { figure: ANGST_FEMALE }), his = angst(), on = shown(her);
  assert.equal(her.drawing, 'noir');
  assert.deepEqual([her.look.uniform, her.look.shoes, her.look.eyes, her.look.hair], ['street', 'skate', 'cold', his.look.hair]);
  for (const n of ['track jacket', 'track pants', 'shoes', 'pierced browL jewelry']) assert.ok(on.includes(n), n);
  assert.ok(!on.includes('cigarette filter'));
  // (The shirt goes in at her waist; the jeans stay inside it there.)
  const round = (h, name, y) => { const p = part(h, name).data.position; let x = 0; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - y) < 0.012 && Math.abs(p[i]) < 0.19) x = Math.max(x, Math.abs(p[i])); return x; };
  const hip = her.skeleton.pivots[her.skeleton.index.get('hips')][1], low = Math.min(...Array.from(part(her, 'track jacket').data.position).filter((_, i) => i % 3 === 1));
  assert.ok(round(her, 'track jacket', hip + 0.10) < round(her, 'track jacket', low + 0.02) * 0.92, 'a waist');
  for (let y = low + 0.05; y < hip + 0.03; y += 0.02) { const jeans = round(her, 'track pants', y); assert.ok(jeans < round(her, 'track jacket', y), `at ${y}`); }
  her.customize({ look: { hair: '#e8c860', hairstyle: 'bob', eyes: 'doe', uniform: 'hoodie' }, face: { shape: 'heart', nose: 'snub' }, shape: { height: 1.05, waist: 0.9 }, gear: { cigarette: 'R' } });
  assert.equal(her.look.hair, '#e8c860');
  assert.ok(shown(her).includes('hood') && shown(her).includes('cigarette filter'));
  const again = createShonen(GFX, { figure: ANGST_FEMALE, design: JSON.parse(JSON.stringify(her.design)) });
  assert.deepEqual(again.design, her.design);
});

test('the back of the T-shirt comes down off the neck in a slope, is furthest out at the shoulder blades, and goes in below them', () => {
  for (const figure of [ANGST_MALE, ANGST_FEMALE]) {
    const h = createShonen(GFX, { figure, drawing: 'cel' }), p = part(h, 'track jacket').data.position, arm = h.skeleton.pivots[h.skeleton.index.get('armL')][1], hip = h.skeleton.pivots[h.skeleton.index.get('hips')][1];
    const back = (y) => { let z = 0; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - y) < 0.010 && Math.abs(Math.abs(p[i]) - 0.06) < 0.025) z = Math.min(z, p[i + 2]); return -z; };
    const blades = back(arm - 0.075);
    assert.ok(back(arm + 0.035) < blades - 0.012, `${figure.NAME}: in over the shoulders`);
    assert.ok(back(hip + 0.17) < blades - 0.008, `${figure.NAME}: in at the small of the back`);
  }
});

test('held, the cigarette goes between his first two fingers and through neither of them', () => {
  for (const figure of [ANGST_MALE, ANGST_FEMALE]) for (const S of ['L', 'R']) {
    const h = angst({ figure }); h.customize({ gear: { cigarette: S } }); h.pose({ clip: 'idle', t: 0, time: 0 });
    const ring = (name, end) => { const p = h.parts.find((q) => q.name === name && q.mesh.visible).position.array, from = end ? p.length - 72 : 0, m = [0, 0, 0]; for (let i = from; i < from + 72; i++) m[i % 3] += p[i] / 24; return m; };
    const a = ring('cigarette filter'), b = ring('cigarette ash', true), long = far(a, b), d = b.map((v, i) => (v - a[i]) / long), skin = part(h, 'hands').position.array; let near = 9;
    for (let i = 0; i < skin.length; i += 3) { const r = [0, 1, 2].map((q) => skin[i + q] - a[q]), t = r.reduce((n, v, q) => n + v * d[q], 0); if (t > 0 && t < long) near = Math.min(near, Math.hypot(...r.map((v, q) => v - d[q] * t))); }
    // (It is 4 mm from the middle out, or a little more.)
    assert.ok(near > 0.0035 && near < 0.0075, `${figure === ANGST_MALE ? 'his' : 'her'} ${S}: skin ${(near * 1000).toFixed(1)} mm from the middle of it`);
  }
});

test('a pose of your own is put over the clip, with its own hands and face', () => {
  const h = angst(), wrist = () => joint(h, 'handR'), shut = () => middle(h, ['nails']);
  h.pose({ clip: 'idle', t: 0, time: 0 }); const was = wrist(), nails = shut();
  let given = null; h.pose({ clip: 'idle', t: 0, time: 0, posed: (k) => { given = k; k.turn('armR', 0, 0, -0.8); } });
  assert.equal(given, h.skeleton); assert.ok(far(wrist(), was) > 0.1, 'his arm went where it was put');
  h.pose({ clip: 'idle', t: 0, time: 0, posed: () => {} }); const put = wrist(), loose = shut();
  h.pose({ clip: 'idle', t: 0, time: 0, posed: () => ({ L: 'fist', R: 'fist' }) }); assert.ok(far(wrist(), put) < 1e-6 && far(shut(), loose) > 0.005, 'only his hands closed');
  h.pose({ clip: 'idle', t: 0, time: 0 }); assert.ok(far(shut(), nails) < 1e-6, 'and nothing of it stays');
  const lids = () => middle(h, ['lashUpL cold', 'lashUpR cold'])[1], open = lids();
  h.pose({ clip: 'idle', t: 0, time: 0, keys: { blink: 1 } }); assert.ok(open - lids() > 0.001, 'his eyes are shut');
});

test('they wear their own clothes and none of the fighter\'s, which are cut round another build', () => {
  const own = ['street', 'layered', 'henley', 'hoodie', 'bomber', 'overshirt'];
  for (const figure of [ANGST_MALE, ANGST_FEMALE]) {
    const h = angst({ figure });
    assert.deepEqual([h.choices.uniforms, h.choices.shoes], [own, ['skate', 'highTops']]);
    // (A design that names one of his gets the nearest of theirs.)
    for (const uniform of SHONEN_UNIFORMS) {
      h.setLook({ uniform, shoes: 'own' });
      assert.ok(own.includes(h.look.uniform) && h.look.shoes === 'skate', uniform);
      assert.ok(h.parts.every((p) => !p.mesh.visible || !p.uniform || own.includes(p.uniform)), uniform);
    }
    assert.throws(() => h.setLook({ uniform: 'cape' }), /no uniform/);
  }
});

test('each Angst eye keeps the traced lashes and its blink, and each cut keeps the sculpted locks', () => {
  for (const figure of [ANGST_MALE, ANGST_FEMALE]) {
    const h = angst({ figure });
    const live = (name) => h.parts.find((p) => p.name === name && p.mesh.visible);
    const locks = live('hair').data, glints = live('hair glints').data.count;
    assert.deepEqual(h.eyes, ['cold', 'guarded', 'weary', 'intent', 'steady']);
    const openings = new Set();
    for (const eyes of h.eyes) {
      h.setLook({ eyes });
      const blink = (value) => {
        h.pose({ clip: 'idle', t: 0, time: 0, keys: { blink: value } });
        return middle(h, ['lashUpL ' + eyes, 'lashUpR ' + eyes])[1];
      };
      const up = blink(0);
      assert.ok(up - blink(1) > 0.001, eyes);
      assert.equal(shown(h).filter((n) => /^eye[LR] /.test(n)).length, 2);
      openings.add(live('eyeL ' + eyes).data.position.join());
    }
    assert.equal(openings.size, h.eyes.length);
    assert.deepEqual(h.hairstyles, ['own', 'splitFringe', 'sideSwept', 'choppy', 'grownOut', 'looseLayers']);
    for (const hairstyle of h.choices.hair) {
      h.setLook({ hairstyle });
      const hair = live('hair').data;
      assert.equal(hair.count, locks.count);
      assert.equal(live('hair glints').data.count, glints);
      assert.ok(hair.position.some((x, i) => Math.abs(x - locks.position[i]) > 0.01));
    }
  }
});

test('old designs use the closest traced features without importing a fighter face or haircut', () => {
  const design = { look: { hairstyle: 'bob', eyes: 'doe' }, face: { shape: 'heart', nose: 'snub', ears: 'pointed' } };
  const h = angst({ design });
  assert.deepEqual([h.look.hairstyle, h.look.eyes, h.face.shape, h.face.nose, h.face.ears], ['choppy', 'steady', 'tapered', 'lowBridge', 'own']);
  assert.ok(!h.parts.some((p) => p.nose || p.hair === 'bob') && shown(h).includes('nose plane'));
  assert.equal(design.look.hairstyle, 'bob');
  const before = h.design;
  assert.throws(() => h.customize({ look: { hairstyle: 'curtains', eyes: 'unknown' } }), /eye shape/);
  assert.deepEqual(h.design, before);
  h.setLook({ hairstyle: 'curtains', eyes: 'sharp' });
  assert.deepEqual([h.look.hairstyle, h.look.eyes], ['splitFringe', 'guarded']);
});

test('the street outfits keep their cuffs, stitching and hems through seated and airborne poses', () => {
  const outfits = { layered: 'under sleeves', henley: 'henley placket', hoodie: 'hood', bomber: 'zip teeth', overshirt: 'chest pockets' };
  for (const figure of [ANGST_MALE, ANGST_FEMALE]) {
    const h = angst({ figure }), own = h.design, jeans = part(h, 'track pants').data.position.slice(), ankle = h.skeleton.pivots[h.skeleton.index.get('footL')][1];
    for (const [uniform, detail] of Object.entries(outfits)) {
      h.setLook({ uniform, shoes: 'highTops', ...h.choices.outfits.petrol });
      const on = shown(h);
      assert.ok(!on.includes('bare arms'));
      const hem = h.parts.find((p) => p.name === 'track pants' && p.mesh.visible).data.position.reduce((low, v, i) => (i % 3 === 1 ? Math.min(low, v) : low), 9) - ankle;
      assert.ok(hem < -0.002 && hem > -0.03, `${uniform}: its jeans come down onto the shoe (${hem})`);
      for (const name of [detail, 'rib cuffs', 'ankle panels', 'jean seams', 'socks', 'sock stripes', 'eyelets']) assert.ok(on.includes(name), uniform + ' ' + name);
      for (const clip of ['read', 'leap']) {
        h.pose({ clip, t: 0.43, time: 0.43 });
        for (const p of h.parts) {
          if (!p.mesh.visible || !(p.uniform || p.shoes)) continue;
          const { index, position } = p.data, posed = p.position.array;
          assert.ok(posed.every(Number.isFinite), p.name);
          if (!['track pants', 'jean seams', 'cloth folds', 'ankle panels', 'socks', 'laces'].includes(p.name)) continue;
          let stretch = 0, between = 0;
          for (let i = 0; i < index.length; i++) {
            const a = index[i] * 3, b = index[i % 3 === 2 ? i - 2 : i + 1] * 3;
            const edge = (v) => Math.hypot(v[a] - v[b], v[a + 1] - v[b + 1], v[a + 2] - v[b + 2]), by = edge(posed) - edge(position);
            // (The patch at the crotch, in the middle of the jeans' seat, is pulled out from leg to leg as they part.)
            if (p.name === 'track pants' && Math.abs(position[a]) < 0.065 && Math.abs(position[b]) < 0.065) between = Math.max(between, by);
            else stretch = Math.max(stretch, by);
          }
          assert.ok(stretch < 0.035, [uniform, clip, p.name, stretch].join(' '));
          assert.ok(between < (clip === 'leap' ? 0.11 : 0.035), [uniform, clip, 'between the legs', between].join(' '));
        }
      }
    }
    h.resetDesign();
    assert.deepEqual(h.design, own);
    assert.deepEqual(part(h, 'track pants').data.position, jeans);
  }
});

/** For every `step`th point of `sewn`, the spot it is on at rest of the triangles of `cloth` that `mine` keeps: three points of that and the share of each. */
const spots = (sewn, cloth, step, mine) => {
  const P = cloth.position, on = [], n = 6;
  for (let i = 0; i < cloth.index.length; i += 3) {
    const tri = [...cloth.index.subarray(i, i + 3)];
    if (!mine(tri)) continue;
    for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) { const w = [a / n, b / n, (n - a - b) / n]; on.push([[0, 1, 2].map((q) => tri.reduce((sum, v, j) => sum + P[v * 3 + q] * w[j], 0)), tri, w]); }
  }
  return Array.from({ length: Math.ceil(sewn.count / step) }, (_, i) => {
    const p = sewn.position.subarray(i * step * 3, i * step * 3 + 3);
    let best = Infinity, spot;
    for (const s of on) { const d = (s[0][0] - p[0]) ** 2 + (s[0][1] - p[1]) ** 2 + (s[0][2] - p[2]) ** 2; if (d < best) { best = d; spot = s; } }
    return { v: i * step, tri: spot[1], w: spot[2], off: Math.sqrt(best) };
  });
};

test('the stitching stays on the jeans in any pose, and the seat of them does not slide over it', () => {
  for (const figure of [ANGST_MALE, ANGST_FEMALE]) {
    const h = angst({ figure }), worn = (name) => h.parts.find((p) => p.name === name && p.mesh.visible), hips = h.skeleton.index.get('hips');
    // (The seat is a piece of its own, that the hips alone carry in the trousers these are cut from.)
    const { skinIndex, skinWeight } = part(h, 'pants').data, seat = (tri) => tri.every((v) => [0, 1, 2, 3].every((q) => !skinWeight[v * 4 + q] || skinIndex[v * 4 + q] === hips));
    const on = (step, mine) => spots(worn('jean seams').data, worn('track pants').data, step, mine);
    const legs = on(61, (tri) => !seat(tri)), under = on(7, seat).filter(({ off }) => off < 0.008);
    assert.ok(under.length > 20, String(under.length));
    for (const clip of ['run', 'sit']) {
      h.pose({ clip, t: 0.4, time: 0.4 });
      const S = worn('jean seams').position.array, P = worn('track pants').position.array;
      const parted = (sewn) => Math.max(...sewn.map(({ v, tri, w, off }) => Math.hypot(...[0, 1, 2].map((q) => S[v * 3 + q] - tri.reduce((sum, u, j) => sum + P[u * 3 + q] * w[j], 0))) - off));
      assert.ok(parted(legs) < 0.004, [clip, 'legs', parted(legs)].join(' '));
      assert.ok(parted(under) < 0.008, [clip, 'seat', parted(under)].join(' '));
    }
  }
});

test('the shoes have each point led by the bone it goes with most, the toes by the toes', () => {
  const h = angst(), { skinIndex, skinWeight } = h.parts.find((p) => p.name === 'shoe soles' && p.mesh.visible).data;
  let toes = 0;
  for (let i = 0; i < skinIndex.length; i += 4) {
    assert.ok(skinWeight[i] >= skinWeight[i + 1] && skinWeight[i + 1] >= skinWeight[i + 2]);
    if (h.skeleton.names[skinIndex[i]].startsWith('toes')) toes++;
  }
  assert.ok(toes > 0);
});

test('the roll points down from the mouth and stays the same width in either hand', () => {
  const h = angst();
  const widths = [true, 'L', 'R'].map((cigarette) => {
    h.customize({ gear: { cigarette } });
    h.pose({ clip: 'idle', t: 0, time: 0 });
    if (cigarette === true) {
      const lips = middle(h, ['mouth']);
      const [x, y, z] = middle(h, ['cigarette ash']).map((v, i) => v - lips[i]);
      assert.ok(x < -0.014 && y < -0.024 && z > 0.036);
    }
    const paper = h.parts.find((p) => p.name === 'cigarette paper' && p.mesh.visible).position.array;
    return far(Array.from(paper.slice(0, 3)), paper.slice(36, 39));
  });
  assert.ok(Math.max(...widths) - Math.min(...widths) < 0.0002, String(widths));
});
