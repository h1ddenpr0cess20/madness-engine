/**
 * Those he owes: business suits with a coin where a head would be, and a letter in hand. One man of the engine's is dressed, posed and
 * taken down in each pose as plain geometry, so that there can be hundreds of them, and any of them can be thrown about.
 */
import * as GFX from 'madness-engine/gfx';
import { createHuman } from 'madness-engine/people/human';
import { bare, reach, turnOf } from './limbs.js';

const TAU = 2 * Math.PI;
export const COIN = 0.2;
/** What each stuff is: how light, 0 to 1. Whatever is not here is left off. */
const LIGHT = [[/facing/i, 0.12], [/wool/, 0.2], [/poplin/, 0.97], [/ tie/, 0.02], [/shoes/, 0.05], [/leather/, 0.05], [/hardware/, 0.9], [/skin/, 0.9]];

/** Triangles gathered into one geometry, each point with a lightness of its own. */
export function gather() {
  const at = [], normal = [], light = [];
  const it = {
    /** The triangles `index` of a geometry's `position` and `normal`, by `turn` (rows of three and a shift each, or none). */
    add(position, normals, index, tone, turn = null) {
      for (const i of index) {
        const p = [position[3 * i], position[3 * i + 1], position[3 * i + 2]], n = [normals[3 * i], normals[3 * i + 1], normals[3 * i + 2]];
        if (turn) { at.push(...turn.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + r[3])); normal.push(...turn.map((r) => r[0] * n[0] + r[1] * n[1] + r[2] * n[2])); } else { at.push(...p); normal.push(...n); }
        const c = (typeof tone === 'function' ? tone(i) : tone) ** 2.2; light.push(c, c, c);
      }
      return it;
    },
    geometry(g, tone, turn) { const { position, normal: n, color } = g.attributes; return it.add(position.array, n.array, g.index?.array ?? Array.from({ length: position.count }, (_, i) => i), tone ?? ((i) => color.array[3 * i] ** (1 / 2.2)), turn); },
    box(size, middle, tone, turn) { const g = new GFX.BoxGeometry(...size); g.translate(...middle); return it.geometry(g, tone, turn); },
    done() { const g = new GFX.BufferGeometry(); for (const [name, a] of [['position', at], ['normal', normal], ['color', light]]) g.setAttribute(name, new GFX.BufferAttribute(new Float32Array(a), 3)); return g; },
  };
  return it;
}
/** The same shape in far fewer triangles, for a crowd: every point drawn to the middle of its own little cell. */
function coarse(g, cell) {
  const { position: { array: p, count }, normal: { array: n }, color: { array: c } } = g.attributes, cells = new Map(), of = new Int32Array(count), sums = [];
  for (let i = 0; i < count; i++) {
    // (Front and back of a thin thing are kept apart by which way they face.)
    const key = `${Math.round(p[3 * i] / cell)},${Math.round(p[3 * i + 1] / cell)},${Math.round(p[3 * i + 2] / cell)},${n[3 * i + 2] > 0},${c[3 * i] > 0.5}`;
    let at = cells.get(key); if (at === undefined) { at = sums.length; cells.set(key, at); sums.push([0, 0, 0, 0, 0, 0, 0, 0]); }
    const s = sums[at]; of[i] = at; for (let a = 0; a < 3; a++) { s[a] += p[3 * i + a]; s[3 + a] += n[3 * i + a]; } s[6] += c[3 * i]; s[7]++;
  }
  const index = []; for (let i = 0; i < count; i += 3) { const [a, b, d] = [of[i], of[i + 1], of[i + 2]]; if (a !== b && b !== d && a !== d) index.push(a, b, d); }
  const out = new GFX.BufferGeometry(), col = (f) => new GFX.BufferAttribute(new Float32Array(sums.flatMap(f)), 3);
  out.setAttribute('position', col((s) => [s[0] / s[7], s[1] / s[7], s[2] / s[7]])); out.setAttribute('normal', col((s) => { const l = Math.hypot(s[3], s[4], s[5]) || 1; return [s[3] / l, s[4] / l, s[5] / l]; })); out.setAttribute('color', col((s) => [s[6] / s[7], s[6] / s[7], s[6] / s[7]]));
  out.setIndex(new GFX.BufferAttribute(new Uint32Array(index), 1));
  return out;
}

/** A coin, its faces to +z and -z: a milled edge, a rim, and what it stands for on both sides. */
export function coinShape(R = COIN, fine = true) {
  const g = gather(), T = R * 0.13, side = fine ? 72 : 28, v = (r, z) => new GFX.Vector2(r, z);
  const lathe = new GFX.LatheGeometry([v(0.0001, -T * 0.62), v(R * 0.8, -T * 0.62), v(R * 0.84, -T), v(R * 0.96, -T), v(R, -T * 0.8), v(R, T * 0.8), v(R * 0.96, T), v(R * 0.84, T), v(R * 0.8, T * 0.62), v(0.0001, T * 0.62)], side); lathe.rotateX(Math.PI / 2);
  g.geometry(lathe, 0.93);
  // The milling.
  if (fine) for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, c = Math.cos(a), s = Math.sin(a); g.box([R * 0.02, R * 0.045, T * 1.5], [R * 1.002, 0, 0], 0.05, [[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0]]); }
  // An S and its bars, as ribbons a little proud of the face.
  const curve = Array.from({ length: 33 }, (_, i) => { const u = i / 32, top = u < 0.5, a = top ? 0.35 + (u * 2) * 4.0 : 0.35 + (1 - (u - 0.5) * 2) * 4.0, c = [Math.cos(a) * 0.27, 0.235 + Math.sin(a) * 0.235]; return (top ? c : [-c[0], -c[1]]).map((q) => q * R); });
  const ribbon = (points, wide) => {
    for (const m of [1, -1]) {
      const z = m * T * 0.62 + m * R * 0.012, p = [], n = [], index = [];
      points.forEach(([x, y], i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * wide, ny = ((b[0] - a[0]) / l) * wide; p.push((x + nx) * m, y + ny, z, (x - nx) * m, y - ny, z); n.push(0, 0, m, 0, 0, m); if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1); });
      g.add(p, n, index, 0.0);
    }
  };
  ribbon(curve, R * 0.085); ribbon([[0, R * 0.68], [0, R * 0.42]], R * 0.05); ribbon([[0, -R * 0.42], [0, -R * 0.68]], R * 0.05);
  return g.done();
}

/** A letter that has come before: an envelope, its flap to +z, sealed. */
export function letterShape(turn = null, k = 1) {
  const g = gather(), W = 0.3 * k, H = 0.19 * k, T = 0.012 * k;
  g.box([W, H, T], [0, 0, 0], 0.97, turn);
  const strip = (a, b, wide) => { for (const m of [1, -1]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (-(b[1] - a[1]) / l) * wide, y = ((b[0] - a[0]) / l) * wide, z = m * (T / 2 + 0.0015); g.add([a[0] + x, a[1] + y, z, a[0] - x, a[1] - y, z, b[0] + x, b[1] + y, z, b[0] - x, b[1] - y, z], [0, 0, m, 0, 0, m, 0, 0, m, 0, 0, m], [0, 1, 2, 2, 1, 3], 0, turn); } };
  strip([-W / 2, H / 2], [0, -H * 0.08], 0.004 * k); strip([W / 2, H / 2], [0, -H * 0.08], 0.004 * k);
  const seal = new GFX.CylinderGeometry(H * 0.19, H * 0.19, T * 1.7, 20); seal.rotateX(Math.PI / 2); seal.translate(0, -H * 0.06, 0); g.geometry(seal, 0.0, turn);
  return g.done();
}

/** Every pose of them: { name: { full (coin and letter and all), body (without its coin), far (for crowds), head: { at, turn } } }. */
export function createCreditors() {
  const man = createHuman(GFX, { detail: 0.4, outfit: ['dressShirt', 'tie', 'blazerButtoned', 'trousers', 'dressBelt', 'dressShoes'], hair: null, brows: null, beard: null }), k = man.skeleton, pivot = (n) => k.pivots[k.index.get(n)];
  const parts = []; man.group.traverse((m) => { if (m.isMesh && m.visible && !/brows|edges/.test(m.name)) parts.push(m); });
  man.pose({ clip: 'idle', time: 0 });
  const near = (p, name, r) => { const q = k.point(name, pivot(name)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < r; }, chin = k.point('head', pivot('head'))[1] - 0.02;
  /** Which of its triangles are wanted, a list of them for each stuff: of the body itself, only the hands and a little neck. */
  const wanted = parts.map((m) => {
    const { geometry: g } = m, p = g.attributes.position.array, all = g.index.array, body = m.name === 'human body', keep = (i) => { const q = [p[3 * i], p[3 * i + 1], p[3 * i + 2]]; return near(q, 'handL', 0.24) || near(q, 'handR', 0.24) || (q[1] > chin - 0.1 && q[1] < chin - 0.015 && Math.hypot(q[0], q[2]) < 0.08); };
    const materials = [m.material].flat(), list = [];
    for (const { start, count, materialIndex } of g.groups.length ? g.groups : [{ start: 0, count: all.length, materialIndex: 0 }]) {
      const tone = LIGHT.find(([n]) => n.test(materials[materialIndex].name))?.[1], index = []; if (tone === undefined) continue;
      for (let i = start; i < Math.min(all.length, start + count); i += 3) if (!body || (keep(all[i]) && keep(all[i + 1]) && keep(all[i + 2]))) index.push(all[i], all[i + 1], all[i + 2]);
      list.push({ tone, index });
    }
    return list;
  });
  const coin = coinShape(), plain = coinShape(COIN, false), poses = {}, face = pivot('head'), hand = (S) => { const a = k.point(`fore${S}`, pivot(`fore${S}`)), b = k.point(`hand${S}`, pivot(`hand${S}`)); return b.map((v, i) => v + (v - a[i]) * 0.4); };
  /** `look` is how far its coin is tipped back; `letter` { right, up } is how it holds one, if it does; `far` makes one for crowds. */
  function take(name, state, after, { look = 0, letter = null, far = false } = {}) {
    man.setStyle({ after: (sk) => after?.(sk) }); man.pose(state);
    const body = gather(); parts.forEach((m, i) => { const { position, normal } = m.geometry.attributes; for (const { tone, index } of wanted[i]) body.add(position.array, normal.array, index, tone); });
    if (letter) { const { right: r, up: u } = letter, n = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]], h = hand('R'); body.geometry(letterShape([0, 1, 2].map((i) => [r[i], u[i], n[i], h[i] + u[i] * 0.08]), 1.15)); }
    const turn = turnOf(k, 'head'), c = Math.cos(look), s = Math.sin(look), tip = turn.map((r) => [r[0], r[1] * c + r[2] * s, r[2] * c - r[1] * s]), at = k.point('head', [face[0], face[1] + 0.13, face[2] + 0.02]), set = tip.map((r, i) => [...r, at[i]]), alone = body.done();
    poses[name] = { body: alone, full: gather().geometry(alone).geometry(coin, null, set).done(), far: far ? gather().geometry(coarse(alone, 0.05)).geometry(plain, null, set).done() : null, head: { at, turn: tip } };
  }
  const flat = { right: [1, 0, 0], up: [0, 0.97, -0.24] }, up = (sk, y = 1.98, z = 0.2) => reach(sk, 'arm', 'R', [-0.27, y, z], [-1, 0.2, 0.2]);
  // Coming, their letters held up: eight pictures to two paces.
  for (let i = 0; i < 8; i++) take(`run${i}`, { clip: 'run', t: i / 8, time: 0 }, (sk) => up(sk, 1.94 + 0.04 * Math.cos(i * TAU / 4)), { letter: flat });
  // In the ranks, all in step, looking up at him.
  for (let i = 0; i < 4; i++) take(`march${i}`, { clip: 'walk', t: i / 4, time: 0 }, (sk) => up(sk, 2.0), { letter: flat, look: 0.5, far: true });
  take('stand', { clip: 'idle', time: 0 }, null, { look: 0.12, far: true });
  take('demand', { clip: 'idle', time: 0 }, (sk) => reach(sk, 'arm', 'R', [-0.12, 1.5, 0.56], [-1, -0.4, 0.2]), { letter: flat });
  for (let i = 0; i < 2; i++) take(`climb${i}`, { clip: 'idle', time: 0 }, (sk) => {
    bare(sk); sk.turn('spine', 0.08); sk.turn('head', -0.3); sk.compute();
    for (const [S, m] of [['L', 1], ['R', -1]]) { const high = (S === 'L') === (i === 0); reach(sk, 'arm', S, [m * 0.2, high ? 1.92 : 1.56, 0.34], [m, -0.5, 0]); reach(sk, 'leg', S, [m * 0.12, high ? 0.17 : 0.46, high ? 0.12 : 0.2], [m * 0.5, 0, 1]); }
  }, { look: 0.3 });
  // Thrown.
  [0.06, 0.3, 0.55].forEach((t, i) => take(`thrown${i}`, { clip: 'fly', flight: 'tumble', t, time: 0 }, null, { far: true }));
  return { poses, coin };
}
