/**
 * The pen X Country California is drawn with: white paper, black line, solid black. `createKit` is a sheet to draw a thing on, in meters; `build` makes
 * it a group. Lines are thin three-sided rods, a little unsteady, so that they are lines from wherever they are seen.
 */
import * as GFX from 'madness-engine/gfx';
import { TAU } from './sums.js';

export const FONT = '"Patrick Hand", "Comic Sans MS", cursive';
const flat = (name, color, side) => { const m = new GFX.MeshBasicMaterial({ color, side }); m.toneMapped = false; m.name = `pen ${name}`; return m; };
/** What everything is made of. */
export const INKS = { paper: flat('paper', '#ffffff', GFX.DoubleSide), ink: flat('ink', '#000000', GFX.DoubleSide), line: flat('line', '#000000', GFX.BackSide) };

const LINE = 0.0085, SHAKE = 0.007;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function dice(seed) { let s = Math.abs(Math.floor(seed)) % 0x7fffffff || 1; for (let i = 0; i < 3; i++) s = (s * 16807) % 0x7fffffff; return () => ((s = (s * 16807) % 0x7fffffff) - 1) / 0x7ffffffe; }

/** Something written by hand, on a card of its own: { mesh, wide, high }. */
function lettered(words, { ink = '#000', paper = null, border = false, height = 0.4, wide = null } = {}) {
  const rows = String(words).split('\n'), c = document.createElement('canvas'), g = c.getContext('2d'), px = 96, font = `${px}px ${FONT}`, pad = px * 0.3;
  g.font = font; const across = Math.max(...rows.map((r) => g.measureText(r).width));
  c.width = Math.ceil(across + pad * 2); c.height = Math.ceil(rows.length * px * 1.05 + pad * 1.2);
  if (paper) { g.fillStyle = paper; g.fillRect(0, 0, c.width, c.height); }
  if (border) { g.strokeStyle = ink; g.lineWidth = px * 0.07; g.strokeRect(g.lineWidth, g.lineWidth, c.width - 2 * g.lineWidth, c.height - 2 * g.lineWidth); }
  Object.assign(g, { font, fillStyle: ink, textBaseline: 'middle', textAlign: 'center' }); rows.forEach((r, i) => g.fillText(r, c.width / 2, pad * 0.6 + px * (0.55 + i * 1.05)));
  const map = new GFX.CanvasTexture(c), high = wide ? (wide * c.height) / c.width : height, material = new GFX.MeshBasicMaterial({ map, transparent: !paper, side: paper ? GFX.DoubleSide : GFX.FrontSide });
  map.colorSpace = GFX.SRGBColorSpace; map.anisotropy = 4; material.toneMapped = false;
  const mesh = new GFX.Mesh(new GFX.PlaneGeometry((high * c.width) / c.height, high), material); mesh.name = `sign: ${words}`; return mesh;
}

export function createKit({ seed = 7, line = LINE } = {}) {
  const rand = dice(seed), faces = { paper: [], ink: [], line: [] }, extra = [];
  let at = { x: 0, y: 0, z: 0, c: 1, s: 0, yaw: 0 };
  const put = ([x, y, z]) => [at.x + x * at.c + z * at.s, at.y + y, at.z - x * at.s + z * at.c];
  const tri = (fill, a, b, c) => faces[fill].push(...a, ...b, ...c), quad = (fill, a, b, c, d) => { tri(fill, a, b, c); tri(fill, a, c, d); };
  /** A line through points already in place: thick in the middle, thin at the ends. */
  function rod(points, { w = line, shake = SHAKE, taper = 0.35 } = {}) {
    const path = [];
    for (let i = 0; i < points.length - 1; i++) {
      const long = Math.hypot(...sub(points[i + 1], points[i])), n = Math.max(1, Math.min(14, Math.round(long / 0.3)));
      for (let j = i ? 1 : 0; j <= n; j++) { const p = between(points[i], points[i + 1], j / n), off = Math.min(shake, long * 0.012); path.push(j > 0 && j < n ? p.map((v) => v + (rand() - 0.5) * 2 * off) : p); }
    }
    const rings = path.map((p, i) => {
      const way = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), u = unit(cross(way, Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(way, u), r = w * Math.min(1, taper + Math.min(i, path.length - 1 - i) * 0.5) * (0.8 + 0.45 * rand());
      return [0, 1, 2].map((k) => { const a = (k / 3) * TAU; return p.map((q, j) => q + r * (Math.cos(a) * u[j] + Math.sin(a) * v[j])); });
    });
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < 3; k++) quad('ink', rings[i][k], rings[i][(k + 1) % 3], rings[i + 1][(k + 1) % 3], rings[i + 1][k]);
  }
  const kit = {
    rand,
    /** Draws what `make` does as if from `p`, turned by `yaw`. */
    in(p, yaw, make) { const was = at, [x, y, z] = put(p), turned = was.yaw + yaw; at = { x, y, z, yaw: turned, c: Math.cos(turned), s: Math.sin(turned) }; make(kit); at = was; return kit; },
    stroke(points, how) { rod(points.map(put), how); return kit; },
    /** A flat shape with no hollows, and a line round it. */
    shape(points, { fill = 'paper', edge = true, w } = {}) { const p = points.map(put); for (let i = 1; i < p.length - 1; i++) tri(fill, p[0], p[i], p[i + 1]); if (edge) p.forEach((q, i) => rod([q, p[(i + 1) % p.length]], { w })); return kit; },
    patch(fill, points) { return kit.shape(points, { fill, edge: false }); },
    /** A box on its foot. */
    box([x, y, z], [wide, high, deep], { fill = 'paper', w = line } = {}) {
      const c = (i, j, k) => put([x + (i - 0.5) * wide, y + j * high, z + (k - 0.5) * deep]);
      for (const f of [[[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]]) quad(fill, ...f.map((q) => c(...q)));
      if (fill !== 'ink') for (const a of [0, 1]) for (const b of [0, 1]) { rod([c(0, a, b), c(1, a, b)], { w }); rod([c(a, 0, b), c(a, 1, b)], { w }); rod([c(a, b, 0), c(a, b, 1)], { w }); }
      return kit;
    },
    /** Anything round, with the line round the outside of it drawn as a shell. */
    round(g, p, { fill = 'paper', w = line * 1.1, tilt = [0, 0, 0], scale = [1, 1, 1] } = {}) {
      const { position: P, normal: N } = g.attributes, index = g.index?.array ?? Uint32Array.from({ length: P.count }, (_, i) => i), turn = new GFX.Euler(...tilt), v = new GFX.Vector3(), points = [], keys = [], sums = new Map();
      for (let i = 0; i < P.count; i++) {
        v.set(P.getX(i) * scale[0], P.getY(i) * scale[1], P.getZ(i) * scale[2]).applyEuler(turn); points.push([v.x + p[0], v.y + p[1], v.z + p[2]]); const key = points[i].map((q) => Math.round(q * 2000)).join();
        v.set(N.getX(i) / scale[0], N.getY(i) / scale[1], N.getZ(i) / scale[2]).applyEuler(turn).normalize(); const n = sums.get(key) ?? [0, 0, 0]; n[0] += v.x; n[1] += v.y; n[2] += v.z; sums.set(key, n); keys.push(key);
      }
      const inner = points.map(put), outer = points.map((q, i) => { const n = unit(sums.get(keys[i])); return put(q.map((c, j) => c + n[j] * w * 1.6)); });
      for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i], index[i + 1], index[i + 2]]; tri(fill, inner[a], inner[b], inner[c]); if (fill !== 'ink') tri('line', outer[a], outer[b], outer[c]); }
      g.dispose(); return kit;
    },
    can([x, y, z], r, high, { r2 = r, ...how } = {}) { kit.round(new GFX.CylinderGeometry(r2, r, high, 20), [x, y + high / 2, z], how); if (how.fill !== 'ink' && r2 > 0.02) kit.ring([x, y + high, z], r2, { w: (how.w ?? line) * 0.8 }); return kit; },
    ball(p, r, how) { return kit.round(new GFX.SphereGeometry(r, 18, 12), p, how); },
    ring([x, y, z], r, how = {}) { const n = 16; return kit.stroke(Array.from({ length: n + 1 }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y, z + Math.sin((i / n) * TAU) * r]), { shake: 0.003, taper: 0.9, ...how }); },
    /** A round plate, facing ahead. */
    plate([x, y, z], r, { fill = 'paper' } = {}) { return kit.shape(Array.from({ length: 16 }, (_, i) => [x + Math.cos((i / 16) * TAU) * r, y + Math.sin((i / 16) * TAU) * r, z]), { fill }); },
    /** A strip of paper standing along a line. */
    rib(points, half) { const p = points.map(put); for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]], up = ([x, y, z], v) => [x, y + v, z]; quad('paper', up(a, -half), up(b, -half), up(b, half), up(a, half)); } return kit; },
    text(words, p, { yaw = 0, ...how } = {}) { const m = lettered(words, how); m.position.set(...put(p)); m.rotation.y = at.yaw + yaw; extra.push(m); return kit; },
    build(name) {
      const group = new GFX.Group(); group.name = name;
      for (const [fill, list] of Object.entries(faces)) {
        if (!list.length) continue;
        const g = new GFX.BufferGeometry(), p = new Float32Array(list), n = new Float32Array(list.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
        g.setAttribute('position', new GFX.BufferAttribute(p, 3)); g.setAttribute('normal', new GFX.BufferAttribute(n, 3)); g.computeBoundingSphere();
        const m = new GFX.Mesh(g, INKS[fill]); m.name = `${name} ${fill}`; group.add(m);
      }
      group.add(...extra); return group;
    },
  };
  return kit;
}
