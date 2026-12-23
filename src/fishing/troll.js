/**
 * The troll, as `createFish(GFX, 'troll')` gives him: sculpted (scripts/fishing/troll.py), wild haired, pleased with himself. He
 * swims on his front, kicking; `fish.stand(1)` puts him on his feet, as he is when he is held up by the hair.
 */
import { clamp, lerp, smooth } from '../instruments/shape.js';

const bytes = (s) => { const b = atob(s), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t));
const chance = (n) => { const s = Math.sin(n * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };

let model = null;
/** Fetches his model, which is only wanted if there is a troll: await it once before making one. */
export const loadTroll = async () => { model ??= await import('./troll-model.js'); return model; };

function geometryOf(GFX, pos, nor, col, idx) {
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(Float32Array.from(pos), 3));
  g.setAttribute('normal', new GFX.BufferAttribute(Float32Array.from(nor), 3));
  g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('color', new GFX.BufferAttribute(Float32Array.from(col), 3));
  g.setIndex(new GFX.BufferAttribute(Uint16Array.from(idx), 1));
  return g;
}
class Bits {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  /** A round form about `at`: `r` its half sizes, its long way turned by `lean` about z; `color` one, or by direction. */
  ball(at, r, color, n = 14, lean = 0) {
    const o = this.pos.length / 3, C = Math.cos(lean), S = Math.sin(lean);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n * 2; j++) {
      const a = (i / n) * Math.PI, b = (j / n) * Math.PI, d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], p = d.map((v, k) => v * r[k]), q = d.map((v, k) => v / r[k]), l = Math.hypot(...q);
      this.pos.push(at[0] + p[0] * C - p[1] * S, at[1] + p[0] * S + p[1] * C, at[2] + p[2]);
      this.nor.push((q[0] * C - q[1] * S) / l, (q[0] * S + q[1] * C) / l, q[2] / l);
      this.col.push(...(typeof color === 'function' ? color(d) : color));
      if (i < n && j < n * 2) { const k = o + i * (n * 2 + 1) + j, m = k + n * 2 + 1; this.idx.push(k, k + 1, m, k + 1, m + 1, m); }
    }
  }
  /** An eyeball at `at` looking along `way`: `color` by how far round from the pupil's middle (radians) and which way. */
  eye(at, r, way, color) {
    const l = Math.hypot(...way), w = way.map((v) => v / l), x = [w[2], 0, -w[0]], xl = Math.hypot(...x), u = x.map((v) => v / xl), v3 = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], o = this.pos.length / 3, around = 60;
    const rings = [0, 0.1, 0.18, 0.214, 0.216, 0.244, 0.246, 0.3, 0.36, 0.42, 0.48, 0.519, 0.521, 0.569, 0.571, 0.65, 0.8, 1, 1.25, 1.5, 1.9, 2.4, 3.14];
    rings.forEach((q, i) => { for (let j = 0; j < around; j++) {
      const a = (j / around) * 2 * Math.PI, n = [0, 1, 2].map((k) => w[k] * Math.cos(q) + (u[k] * Math.cos(a) + v3[k] * Math.sin(a)) * Math.sin(q));
      this.pos.push(...n.map((v, k) => at[k] + v * r)); this.nor.push(...n); this.col.push(...color(q, a));
      if (i) { const k = o + i * around, m = (j + 1) % around; this.idx.push(k - around + j, k + j, k + m, k - around + j, k + m, k - around + m); }
    } });
  }
  /** A lock of hair along `path`, `w` across at each point and half as thick. */
  lock(path, w, color) {
    const o = this.pos.length / 3, around = 7;
    path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], t = [0, 1, 2].map((k) => b[k] - a[k]), l = Math.hypot(...t), T = t.map((v) => v / l);
      let s = [T[2], 0, -T[0]]; const m = Math.hypot(...s); s = m < 1e-3 ? [1, 0, 0] : s.map((v) => v / m);
      const u = [T[1] * s[2] - T[2] * s[1], T[2] * s[0] - T[0] * s[2], T[0] * s[1] - T[1] * s[0]];
      for (let j = 0; j < around; j++) { const q = (j / around) * 2 * Math.PI, c = Math.cos(q), d = Math.sin(q); this.pos.push(...[0, 1, 2].map((k) => p[k] + (s[k] * c + u[k] * d * 0.55) * w(i / (path.length - 1)))); this.nor.push(...[0, 1, 2].map((k) => s[k] * c * 0.7 + u[k] * d)); this.col.push(...color(i / (path.length - 1), j)); }
      if (i) for (let j = 0; j < around; j++) { const k = o + i * around, x = (j + 1) % around; this.idx.push(k - around + j, k - around + x, k + x, k - around + j, k + x, k + j); }
    });
  }
}

export function createTroll(GFX, { spec, kind, length, pounds }) {
  if (!model) throw new Error("fish: await loadTroll() before making a troll");
  const c = (hex) => { const q = new GFX.Color(hex); return [q.r, q.g, q.b]; };
  const [side, back, belly, mark, dye, iris] = ['side', 'back', 'belly', 'mark', 'fin', 'eye'].map((k) => c(spec.colors[k])), flush = c('#c96f52'), gum = c('#4a1518'), horn = c('#e9dcae');
  const unpack = (part, color) => {
    const q = new Uint16Array(bytes(part.position).buffer), n8 = new Int8Array(bytes(part.normal).buffer), sh = part.shade ? bytes(part.shade) : null, pos = [], col = [];
    for (let i = 0; i < q.length; i += 3) { const p = [0, 1, 2].map((a) => part.lo[a] + (q[i + a] / 65535) * (part.hi[a] - part.lo[a])); pos.push(...p); col.push(...color(p, sh ? Array.from(sh.subarray((i / 3) * 5, (i / 3) * 5 + 5), (v) => v / 255) : null)); }
    return geometryOf(GFX, pos, Array.from(n8, (v) => v / 127), col, new Uint16Array(bytes(part.index).buffer));
  };
  const material = (name, roughness, extra = {}) => new GFX.MeshPhysicalMaterial({ name: `troll ${name}`, color: new GFX.Color('#ffffff'), roughness, vertexColors: true, ...extra });
  const materials = { skin: material('skin', 0.5, { clearcoat: 0.35, clearcoatRoughness: 0.35 }), rag: material('rag', 0.95), hair: material('hair', 0.5, { side: GFX.DoubleSide }), hard: material('hard', 0.18, { clearcoat: 1, clearcoatRoughness: 0.05 }) };

  const skin = unpack(model.SKIN, (p, [pale, mottled, red, inside, sunk]) => {
    let q = mix(side, back, 0.6 * smooth(0.02, -0.10, p[2]));
    q = mix(mix(mix(q, belly, pale), mark, 0.8 * mottled), flush, 0.75 * red);
    // (Creases are darker: there is no light in them.)
    return mix(mix(q, mark, 0.75 * sunk * sunk), gum, inside);
  });
  const rag = unpack(model.RAG, (p) => { const w = 0.5 + 0.5 * Math.sin(p[0] * 210) * Math.sin(p[1] * 210); return mix(mix(c('#7b5534'), c('#a37a4c'), 0.4 * w), c('#3f2a1a'), smooth(0.185, 0.145, p[1]) * 0.7); });

  // Eyes with somewhere to look, teeth, tusks and nails.
  const hard = new Bits();
  for (const s of [1, -1]) {
    // (Turned round the way he looks, so that the iris and the pupil are true rounds.)
    hard.eye([s * 0.078, 0.712, 0.152], 0.049, [s * -0.10, -0.03, 1], (q, w) => { const fleck = 0.35 * chance(Math.round(w * 26)) * smooth(0.1, 0.3, q); return q < 0.215 ? [0.005, 0.004, 0.004] : q < 0.245 ? mix(iris, [1, 0.92, 0.55], 0.7) : q < 0.52 ? mix(iris, c('#8a4a12'), smooth(0.30, 0.52, q) * 0.7 + fleck) : q < 0.57 ? c('#3a2410') : mix(c('#f3edd8'), c('#c98a6a'), smooth(0.75, 1.5, q)); });
    hard.ball([s * 0.070, 0.564, 0.194], [0.0105, 0.030, 0.0095], (d) => mix(horn, c('#a8834a'), smooth(0.2, -0.8, d[1])), 12, s * -0.16);
    for (let i = 0; i < 4; i++) hard.ball([s * (0.066 + 0.0265 * i), 0.030, 0.157 - 0.0065 * (i - 0.6) ** 2], [0.0095, 0.0075, 0.0065], horn, 8);
  }
  for (let i = -4; i <= 4; i++) { const x = i * 0.0235 + 0.004 * (chance(i + 40) - 0.5), y = 0.562 + 1.55 * x * x, z = 0.190 - 2.6 * x * x; if (Math.abs(i) !== 3) hard.ball([x, y + 0.012, z], [0.0105, 0.012 + 0.004 * chance(i + 9), 0.007], (d) => mix(c('#f0e6c4'), c('#b08a4a'), 0.6 * smooth(0.1, 0.9, d[1])), 9, (chance(i + 3) - 0.5) * 0.3); }
  // His hair: a hundred and sixty locks from a round of scalp, swept up to one great leaning point.
  const hair = new Bits(), LOCKS = 170;
  for (let i = 0; i < LOCKS; i++) {
    const r = Math.sqrt((i + 0.5) / LOCKS), a = i * 2.39996, x = r * 0.150 * Math.cos(a), z = -0.012 + r * 0.135 * Math.sin(a), y = 0.655 + 0.188 * Math.sqrt(Math.max(0, 1 - (x / 0.212) ** 2 - ((z - 0.010) / 0.182) ** 2)) - 0.010, long = (0.40 - 0.16 * r) * (0.82 + 0.36 * chance(i)), out = 0.35 + 0.9 * r;
    const tip = [x * (1 + out * 0.9) + 0.05 * (chance(i + 200) - 0.5), y + long, z * (1 + out * 0.6) - 0.09 + 0.05 * (chance(i + 400) - 0.5)], bow = 0.030 + 0.05 * r, tone = chance(i + 77), at = [];
    for (let k = 0; k <= 9; k++) { const t = k / 9, e = t * t * (1.6 - 0.6 * t), wave = 0.008 * Math.sin(t * 7 + i) * t; at.push([lerp(x, tip[0], e) + (x / 0.15) * bow * Math.sin(Math.PI * t) + wave, lerp(y, tip[1], t), lerp(z, tip[2], e) + (z / 0.14) * bow * Math.sin(Math.PI * t) + wave * 0.7]); }
    hair.lock(at, (t) => 0.0150 * (1 - t) ** 0.65 * (0.7 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.2))) + 0.0004, (t, j) => mix(mix(mix(dye, [dye[0] * 0.35, dye[1] * 0.25, dye[2] * 0.42], 0.8 * (1 - t) ** 2 + (j % 2 ? 0.12 : 0)), [1, 0.93, 0.98], 0.42 * t * tone), [dye[2], dye[1] * 0.6, dye[0]], 0.12 * tone));
  }

  const group = new GFX.Group(), body = new GFX.Group(), lean = new GFX.Group();
  group.name = spec.label;
  group.add(lean);
  lean.add(body);
  body.position.y = -0.46 * length;
  body.scale.setScalar(length);
  const parts = [['skin', skin], ['rag', rag], ['hair', geometryOf(GFX, hair.pos, hair.nor, hair.col, hair.idx)], ['hard', geometryOf(GFX, hard.pos, hard.nor, hard.col, hard.idx)]].map(([name, g]) => {
    const m = new GFX.Mesh(g, materials[name]);
    m.name = `troll ${name}`; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    body.add(m);
    return { at: g.attributes.position, rest: Float32Array.from(g.attributes.position.array), name };
  });
  // How much each point goes with an arm, a leg, his jaw, and his hair.
  const weights = parts.map(({ rest, name }) => {
    const w = new Float32Array((rest.length / 3) * 4);
    for (let i = 0; i < rest.length / 3; i++) {
      const [x, y, z] = [Math.abs(rest[i * 3]), rest[i * 3 + 1], rest[i * 3 + 2]], grin = 0.562 + 1.55 * x * x;
      if (name === 'hair') { w[i * 4 + 3] = smooth(0.78, 1.25, y); continue; }
      w[i * 4] = smooth(0.105, 0.175, x) * smooth(0.575, 0.53, y) * smooth(0.27, 0.32, y);
      w[i * 4 + 1] = smooth(0.185, 0.10, y);
      w[i * 4 + 2] = name === 'hard' ? 0 : smooth(0.455, 0.525, y) * smooth(grin + 0.004, grin - 0.008, y) * smooth(-0.01, 0.10, z) * smooth(0.185, 0.14, x);
    }
    return w;
  });
  // (A tusk goes whole with his jaw, though it stands up past his lip.)
  weights[3].forEach((_, i) => { if (i % 4 !== 2) return; const k = (i >> 2) * 3, [x, y] = [Math.abs(parts[3].rest[k]), parts[3].rest[k + 1]]; if (y > 0.5 && y < 0.6 && Math.abs(x - 0.070) < 0.016 && parts[3].rest[k + 2] > 0.184) weights[3][i] = 1; });
  let phase = chance(length * 100) * 6, effort = 0, bent = 0, open = 0.05, up = 0;
  function lay() {
    parts.forEach(({ at, rest }, n) => {
      const w = weights[n], P = at.array;
      for (let i = 0, v = 0; i < rest.length; i += 3, v += 4) {
        let [x, y, z] = [rest[i], rest[i + 1], rest[i + 2]];
        const s = x < 0 ? -1 : 1;
        if (w[v]) { const a = w[v] * (0.10 + effort) * Math.sin(phase + s * 1.2) * 0.8, C = Math.cos(a), S = Math.sin(a) * s, dx = x - s * 0.115, dy = y - 0.43; x = s * 0.115 + dx * C - dy * S; y = 0.43 + dx * S + dy * C; }
        if (w[v + 1]) { const a = w[v + 1] * (0.06 + effort) * Math.sin(phase * 1.7 + s * 1.57) * 0.7, C = Math.cos(a), S = Math.sin(a), dy = y - 0.17; y = 0.17 + dy * C - z * S; z = dy * S + z * C; }
        if (w[v + 2]) { y -= w[v + 2] * open * 0.062; z -= w[v + 2] * open * 0.012; }
        if (w[v + 3]) { const q = w[v + 3]; x += q * (0.05 * Math.sin(phase * 0.7) * (0.3 + effort) + bent * 0.10); z -= q * effort * 0.10; }
        x += bent * 0.10 * (y - 0.4) * (y - 0.4) * 2;
        P[i] = x; P[i + 1] = y; P[i + 2] = z;
      }
      at.needsUpdate = true;
    });
    lean.rotation.x = lerp(0.95, 0, up);
    lean.rotation.z = (1 - up) * 0.10 * Math.sin(phase * 0.5) * (0.4 + effort);
  }
  lay();
  return {
    group, kind, label: spec.label, length, pounds, materials: Object.values(materials),
    swim(dt, hard = 0.4) { effort += (Math.min(1.2, hard) - effort) * Math.min(1, dt * 6); phase += dt * (2.2 + hard * 8.5); lay(); },
    curl(v) { bent = v; lay(); },
    gape(v) { open = v; lay(); },
    /** Upright, 0 to 1. */
    stand(v) { up = v; lay(); },
    get lip() { return up > 0.5 ? [0, 0.12 * length, 0.2 * length] : [0, -0.10 * length, 0.18 * length]; },
    dispose() { group.traverse((o) => o.geometry?.dispose()); for (const m of Object.values(materials)) m.dispose(); group.parent?.remove(group); },
  };
}
