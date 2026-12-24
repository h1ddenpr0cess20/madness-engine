import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { BLADE_MOVES, BOWS, CLIPS, DANCES, MOVES, STANCES, createInkMan } from '../src/people/index.js';
import { bones } from '../src/people/human/skeleton.js';
import { armDepth, measure } from '../src/people/human/clearance.js';
import { createBook } from '../src/props/book.js';
import { createClaudecaster } from '../src/instruments/index.js';
import { createBananaBroadsword, createMadnessGiantSword } from '../src/weapons/index.js';

const part = (man, name) => man.parts.find((p) => p.name === name);
/** The point of triangle abc under `p` (its shares of a, b and c, near enough when p is off an edge), and how far p is from it. */
function under(p, a, b, c) {
  const u = b.clone().sub(a), v = c.clone().sub(a), w = p.clone().sub(a);
  const uu = u.dot(u), uv = u.dot(v), vv = v.dot(v), wu = w.dot(u), wv = w.dot(v), den = uu * vv - uv * uv || 1e-20;
  let k = [0, (vv * wu - uv * wv) / den, (uu * wv - uv * wu) / den];
  k[0] = 1 - k[1] - k[2];
  k = k.map((x) => Math.max(0, x));
  const sum = k[0] + k[1] + k[2];
  k = k.map((x) => x / sum);
  return { k, d: a.clone().multiplyScalar(k[0]).addScaledVector(b, k[1]).addScaledVector(c, k[2]).distanceTo(p) };
}
/** The lowest and highest he reaches, as posed. */
function reach(man) {
  let lo = Infinity, hi = -Infinity;
  for (const p of man.parts) for (let i = 1; i < p.position.array.length; i += 3) { lo = Math.min(lo, p.position.array[i]); hi = Math.max(hi, p.position.array[i]); }
  return { lo, hi };
}

test('he has every bone the human has, under the same parents, and stands at real size facing +z', () => {
  const man = createInkMan(GFX), { names, parents, pivots } = man.skeleton;
  for (const [name, parent] of bones()) {
    assert.ok(names.includes(name), name);
    assert.equal(parents[names.indexOf(name)], parent === null ? -1 : names.indexOf(parent), name);
  }
  for (const [i, n] of names.entries()) if (n.endsWith('L')) {
    const [x, y, z] = pivots[names.indexOf(`${n.slice(0, -1)}R`)];
    assert.ok(pivots[i][0] > 0 && x < 0, `${n} on his left`);
    if (!/^(eye|lid|brow)/.test(n)) assert.ok(Math.hypot(pivots[i][0] + x, pivots[i][1] - y, pivots[i][2] - z) < 1e-4, `${n} mirrored`);
  }
  const { lo, hi } = reach(man);
  assert.ok(Math.abs(lo) < 0.02 && hi > 1.72 && hi < 1.82, `${lo} to ${hi}`);
  const face = part(man, 'face').data.position;
  let front = -Infinity, back = Infinity;
  for (let i = 2; i < face.length; i += 3) { front = Math.max(front, face[i]); back = Math.min(back, face[i]); }
  assert.ok(front > -back, 'his nose toward +z');
});

test('every part decodes whole: triangles in range, weights summing to one', () => {
  for (const { name, data } of createInkMan(GFX).parts) {
    assert.ok(data.index.every((i) => i < data.count), name);
    for (let v = 0; v < data.count; v++) {
      const w = data.skinWeight.subarray(v * 4, v * 4 + 4);
      assert.ok(Math.abs(w[0] + w[1] + w[2] + w[3] - 1) < 1e-6 && w[0] >= w[1] && w[1] >= w[2] && w[2] >= w[3], `${name}: ${w}`);
    }
  }
});

test('he plays every clip, stance, move, dance and bow, finite and in one piece', () => {
  const man = createInkMan(GFX);
  const states = [
    ...CLIPS.map((clip) => ({ clip })), ...STANCES.map((stance) => ({ clip: 'stance', stance })), ...DANCES.map((dance) => ({ clip: 'dance', dance })),
    ...[...MOVES, ...BLADE_MOVES].map((attack) => ({ clip: 'attack', attack })), ...Object.keys(BOWS).map((bow) => ({ clip: 'bow', bow })),
  ];
  for (const s of states) for (const t of [0.35, 0.7]) {
    man.pose({ ...s, t, time: t * 1.7 });
    for (const p of man.parts) assert.ok(p.position.array.every(Number.isFinite) && p.normal.array.every(Number.isFinite), `${JSON.stringify(s)}: ${p.name}`);
    const { lo, hi } = reach(man);
    assert.ok(lo > -0.4 && hi - lo < 3, `${JSON.stringify(s)} at ${t}: ${lo} to ${hi}`);
  }
});

test('walking and running, a foot is on the ground and neither goes through it', () => {
  const man = createInkMan(GFX);
  for (const [clip, rate] of [['idle', 1], ['walk', 9], ['run', 15]]) for (let i = 0; i < 24; i++) {
    man.pose({ clip, time: (i / 24) * ((2 * Math.PI) / rate) });
    const { lo } = reach(man);
    assert.ok(lo > -0.045 && lo < 0.09, `${clip} ${i}: ${lo}`);
  }
});

test('his strokes stay on the cloth and skin they are drawn on, however he moves', () => {
  const man = createInkMan(GFX);
  for (const [marks, on] of [['stripes', 'shirt'], ['jeans marks', 'jeans'], ['stripes left', 'sleeve left'], ['arm marks left', 'arm left']]) {
    const m = part(man, marks), s = part(man, on);
    // Where on the form each stroke lies at rest: the triangle nearest under it, and where in that.
    const at = (P, i) => new GFX.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    const { index } = s.data, spots = [];
    for (let v = 0; v < m.data.count; v += 37) {
      const p = at(m.data.position, v);
      let best = Infinity, spot = null;
      for (let f = 0; f < index.length; f += 3) {
        const { d, k } = under(p, at(s.data.position, index[f]), at(s.data.position, index[f + 1]), at(s.data.position, index[f + 2]));
        if (d < best) { best = d; spot = { v, f, k }; }
      }
      assert.ok(best < 0.004, `${marks} lies on his ${on}: ${best}`);
      spots.push(spot);
    }
    for (const state of [{ clip: 'run', time: 0.2 }, { clip: 'sit', t: 1 }, { clip: 'win', t: 0.5 }]) {
      man.pose(state);
      for (const { v, f, k } of spots) {
        const spot = new GFX.Vector3();
        k.forEach((share, c) => spot.addScaledVector(at(s.position.array, index[f + c]), share));
        const d = spot.distanceTo(at(m.position.array, v));
        assert.ok(d < 0.006, `${marks} in ${state.clip}: ${d}`);
      }
    }
  }
});

test('his arms keep out of his body as he goes', () => {
  const man = createInkMan(GFX), k = man.skeleton;
  const body = measure(['face', 'neck', 'shirt', 'jeans', 'sleeve left', 'sleeve right', 'arm left', 'arm right'].map((n) => part(man, n).data), k.names, k.pivots, 1, { fingers: true, shins: true });
  for (const clip of ['idle', 'walk', 'run', 'talk']) for (let i = 0; i < 12; i++) {
    man.pose({ clip, time: i * 0.11 });
    const d = armDepth(k, body);
    assert.ok(d.L < 0.012 && d.R < 0.012, `${clip} ${i}: ${d.L}, ${d.R}`);
  }
});

test('a crossfade starts at the one pose and ends at the other, and from a frozen one it never snaps', () => {
  const man = createInkMan(GFX), at = () => part(man, 'arm left').position.array.slice(), gap = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
  const walk = { clip: 'walk', time: 0.3 }, run = { clip: 'run', time: 0.4 };
  man.pose(walk); const a = at();
  man.pose(run); const b = at();
  man.pose({ ...run, from: walk, mix: 0 });
  assert.ok(gap(at(), a) < 0.02);
  man.pose({ ...run, from: walk, mix: 1 });
  assert.ok(gap(at(), b) < 1e-6);
  man.pose({ ...run, from: walk, mix: 0.4 }); const c = at();
  man.freeze();
  man.pose({ clip: 'hit', t: 0, from: 'frozen', mix: 0 });
  assert.ok(gap(at(), c) < 0.02);
});

test('he takes a weapon in his hand, both hands on one made for two, and lets it go', () => {
  const man = createInkMan(GFX), blade = createBananaBroadsword(GFX), great = createMadnessGiantSword(GFX);
  man.hold(blade);
  assert.equal(man.held(), blade);
  man.pose({ clip: 'walk', time: 0.2 });
  const grip = (thing) => { const m = (thing.group ?? thing).matrix.elements, y = (thing.gripBounds.bottom + thing.gripBounds.top) / 2; return [m[4] * y + m[12], m[5] * y + m[13], m[6] * y + m[14]]; };
  const knuckles = (S) => man.point(`middle1${S}`, man.skeleton.pivots[man.skeleton.index.get(`middle1${S}`)]);
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  assert.ok(apart(grip(blade), knuckles('R')) < 0.12);
  man.release();
  assert.equal(man.held(), null);
  man.hold(great).setStyle({ stance: 'kendo' });
  man.pose({ clip: 'stance', time: 0.2 });
  assert.ok(apart(knuckles('L'), knuckles('R')) < 0.25, `${apart(knuckles('L'), knuckles('R'))}`);
  assert.throws(() => man.hold({}), /gripBounds/);
});

test('his colors and line can be changed, and unknown ones are refused', () => {
  const man = createInkMan(GFX, { look: { ink: '#203080' } });
  assert.equal(man.look.ink, '#203080');
  assert.throws(() => man.setLook({ gi: '#fff' }), /no color gi/);
  man.setInk(0);
  assert.ok(man.parts.every((p) => !p.line || !p.line.mesh.visible));
});

test('he carries what has no grip: a ball on his palm, a coin he flips, a book in both hands or shut in one', () => {
  const man = createInkMan(GFX), ball = (r) => new GFX.Mesh(new GFX.SphereGeometry(r, 16, 12), new GFX.MeshStandardMaterial());
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const middle = (o) => o.matrix.elements.slice(12, 15), tip = (f, S) => { const k = man.skeleton; return man.point(`${f}3${S}`, k.pivots[k.index.get(`${f}3${S}`)]); };
  const globe = ball(0.045);
  man.hold(globe, { hand: 'L' });
  for (const s of [{ clip: 'idle' }, { clip: 'walk', time: 0.3 }, { clip: 'sit', t: 1 }]) {
    man.pose(s);
    const at = middle(globe), under = man.point('middle1L', man.skeleton.pivots[man.skeleton.index.get('middle1L')]);
    assert.ok(at[1] > under[1] && apart(at, under) < 0.1, `${s.clip}: on his palm, ${apart(at, under)} from it`);
  }
  const coin = new GFX.Mesh(new GFX.CylinderGeometry(0.0125, 0.0125, 0.002, 24).rotateX(Math.PI / 2), new GFX.MeshStandardMaterial());
  man.hold(coin, { how: 'pinch' });
  assert.equal(man.held('L'), globe, 'one in each hand');
  man.pose({ clip: 'idle' });
  assert.ok(apart(middle(coin), tip('index', 'R')) < 0.04 && apart(middle(coin), tip('thumb', 'R')) < 0.05, 'between finger and thumb');
  man.pose({ clip: 'flip', t: 0.44 });
  assert.ok(middle(coin)[1] - tip('index', 'R')[1] > 0.35, 'in the air');
  const book = createBook(GFX, { size: 0.45, pageCount: 20 });
  man.hold(book);
  assert.equal(man.held('L'), null, 'a book takes both hands');
  man.pose({ clip: 'read', t: 1, time: 1 });
  for (const S of ['L', 'R']) assert.ok(apart(tip('middle', S), middle(book.group)) < 0.24, `his ${S} hand under it`);
  man.hold(book, { open: false, hand: 'L' });
  man.pose({ clip: 'walk', time: 0.2 });
  assert.equal(man.held('R'), null);
  assert.ok(apart(tip('middle', 'L'), middle(book.group)) < 0.2, 'shut, in the one');
  assert.throws(() => man.hold(globe, { how: 'teeth' }), /choose grip, palm/);
});

test('what he has is drawn in pen while he has it, and is itself again after', () => {
  const man = createInkMan(GFX), guitar = createClaudecaster(GFX), meshes = [];
  guitar.group.traverse((o) => { if (o.isMesh) meshes.push([o, o.material]); });
  man.putOn(guitar);
  assert.ok(meshes.some(([o, was]) => o.material !== was && o.children.some((c) => c.material?.name === 'pen line')));
  man.setInk(0);
  assert.ok(meshes.every(([o]) => o.children.every((c) => c.material?.name !== 'pen line' || !c.visible)));
  man.remove(guitar);
  assert.equal(man.instrument, null);
  assert.ok(meshes.every(([o, was]) => o.material === was && o.children.every((c) => c.material?.name !== 'pen line')));
});
