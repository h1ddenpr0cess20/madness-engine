/** What the two of them have on their heads: made here, and moved by the head's own bone. */
import * as GFX from 'madness-engine/gfx';

const TAU = 2 * Math.PI;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A surface of `at(u, v)`, both 0 to 1, `n` by `m` faces, with normals of its own shape. `loop` joins u's ends. */
export function sheet(n, m, at, { loop = false } = {}) {
  const position = [], uv = [], index = [], g = new GFX.BufferGeometry();
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { position.push(...at(i / n, j / m)); uv.push(i / n, j / m); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1; index.push(a, b, c, b, c + 1, c); }
  g.setAttribute('position', new GFX.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new GFX.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  if (loop) { const N = g.attributes.normal; for (let j = 0; j <= m; j++) { const a = j * (n + 1), b = a + n, s = [0, 1, 2].map((k) => N.array[3 * a + k] + N.array[3 * b + k]), l = Math.hypot(...s) || 1; for (const v of [a, b]) for (let k = 0; k < 3; k++) N.array[3 * v + k] = s[k] / l; } }
  return g;
}

/** Hangs `thing`, modeled where his head is at rest, on his head. `follow()` after each pose. */
export function onHead(hero, thing) {
  const body = hero.group.children[0], k = hero.skeleton, o = k.index.get('head') * 12;
  thing.matrixAutoUpdate = false; body.add(thing);
  return () => { const M = k.matrices; thing.matrix.set(M[o], M[o + 1], M[o + 2], M[o + 3], M[o + 4], M[o + 5], M[o + 6], M[o + 7], M[o + 8], M[o + 9], M[o + 10], M[o + 11], 0, 0, 0, 1); thing.matrixWorldNeedsUpdate = true; };
}

const MIDDLE = [0, 1.785, 0.052];
/** Out of the helmet's middle in the direction `a` round (0 ahead) and `e` up, to its shell and `out` past it. */
function shell(a, e, out = 0) {
  const c = Math.cos(e), x = Math.sin(a) * c, y = Math.sin(e), z = Math.cos(a) * c, front = smooth(-0.1, 0.9, z), low = smooth(0.15, -0.55, y);
  // An egg, with the chin bar pushed out ahead of the mouth, and drawn in under the ears.
  const r = [0.139 - 0.010 * low, y > 0 ? 0.166 : 0.158, z > 0 ? 0.168 + 0.022 * low * front : 0.172 - 0.018 * low];
  return [MIDDLE[0] + x * (r[0] + out), MIDDLE[1] + y * (r[1] + out), MIDDLE[2] + z * (r[2] + out)];
}
/** A full-face helmet of the old shape: black shell, one white stripe, and a visor that is all mirror. */
export function createHelmet() {
  const group = new GFX.Group(), low = -0.86, put = (geometry, material) => { const m = new GFX.Mesh(geometry, material); m.castShadow = true; group.add(m); return m; };
  const paint = new GFX.MeshPhysicalMaterial({ color: '#08080a', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, side: GFX.DoubleSide }), rubber = new GFX.MeshStandardMaterial({ color: '#0a0a0b', roughness: 0.75, side: GFX.DoubleSide }), white = new GFX.MeshPhysicalMaterial({ color: '#e6e2d8', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: GFX.DoubleSide }), glass = new GFX.MeshPhysicalMaterial({ color: '#55585f', roughness: 0.035, metalness: 1, side: GFX.DoubleSide }), steel = new GFX.MeshStandardMaterial({ color: '#c9ccd1', roughness: 0.16, metalness: 1, side: GFX.DoubleSide });
  put(sheet(96, 60, (u, v) => shell(-u * TAU, low + (TAU / 4 - 1e-4 - low) * v), { loop: true }), paint);
  // Its edge, rolled under, and the dark inside.
  put(sheet(96, 10, (u, v) => { const t = v * Math.PI, p = shell(u * TAU, low), q = shell(u * TAU, low, -0.03), k = (1 - Math.cos(t)) / 2; return p.map((c, i) => c + (q[i] - c) * k + (i === 1 ? -0.010 * Math.sin(t) : 0)); }, { loop: true }), rubber);
  // The visor: a rounded window, wider at the sides than tall. `s` is how far from its middle to its edge.
  const WIDE = 1.32, TALL = 0.375, UP = 0.115, port = (s, t, out) => { const c = Math.cos(t), n = Math.sin(t), p = 2 / 3.4, a = Math.sign(c) * Math.abs(c) ** p * WIDE * s, e = UP + Math.sign(n) * Math.abs(n) ** p * TALL * s * (1 - 0.16 * smooth(0.5, 1.4, Math.abs(a))); return shell(a, e, out); };
  put(sheet(96, 24, (u, v) => port(Math.max(1e-3, v), u * TAU, 0.0065 - 0.004 * v ** 6), { loop: true }), glass).name = 'visor';
  put(sheet(120, 8, (u, v) => { const t = v * Math.PI; return port(1 + 0.055 * v, u * TAU, 0.0055 * Math.sin(t) + 0.0005); }, { loop: true }), steel);
  for (const m of [1, -1]) { const pivot = put(new GFX.CylinderGeometry(0.017, 0.019, 0.010, 32), steel); pivot.position.set(...shell(m * 1.52, 0.13, 0.004)); pivot.rotation.z = TAU / 4; }
  // The stripe goes over from the visor to the nape.
  put(sheet(6, 60, (u, v) => { const t = 0.60 + v * (Math.PI - 0.60 + 0.5), side = (u - 0.5) * 0.034, over = t > TAU / 4, p = shell(over ? Math.PI : 0, over ? Math.PI - t : t, 0.0012); return [p[0] + side, p[1], p[2]]; }), white);
  // Three slots to breathe by, in the chin.
  for (const x of [-1, 0, 1]) { const slot = put(new GFX.BoxGeometry(0.020, 0.006, 0.006), steel); slot.position.set(...shell(x * 0.19, -0.42, 0)); slot.rotation.y = x * 0.19; }
  return group;
}

/** His hat: red, with a band and a bobble of white wool, and a tail that is always a little late. `flop(x, z)` says how far over the tail hangs, to his left and ahead (m). */
export function createHat({ red = '#b3121d', white = '#f6f4ee' } = {}) {
  const group = new GFX.Group(), cloth = new GFX.MeshPhysicalMaterial({ color: red, roughness: 0.85, sheen: 0.7, sheenColor: new GFX.Color('#ff8a7a'), sheenRoughness: 0.5, side: GFX.DoubleSide }), wool = new GFX.MeshPhysicalMaterial({ color: white, roughness: 1, sheen: 0.5, sheenColor: new GFX.Color('#ffffff'), side: GFX.DoubleSide });
  const N = 48, M = 36, at = [0, 1.842, 0.028], tip = -0.2, frame = (a, y, r) => [at[0] + Math.sin(a) * r, at[1] + y + tip * Math.cos(a) * r * -1, at[2] + Math.cos(a) * r * 1.16];
  const lump = (a, b, k = 1) => k * (Math.sin(a * 13 + b * 5) * Math.sin(b * 11 - a * 3) * 0.5 + Math.sin(a * 29 + 1) * Math.sin(b * 23 + a * 7) * 0.35);
  const band = new GFX.Mesh(sheet(140, 24, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.030 + 0.0035 * lump(a, b); return frame(a, 0.030 * Math.sin(b) * 1.05, 0.112 + r * 0.8 * Math.cos(b)); }, { loop: true }), wool);
  const ball = new GFX.Mesh(sheet(60, 40, (u, v) => { const a = u * TAU, b = (v - 0.5) * Math.PI, r = 0.036 + 0.004 * lump(a * 1.0, b * 2); return [r * Math.cos(b) * Math.sin(a), r * Math.sin(b), r * Math.cos(b) * Math.cos(a)]; }, { loop: true }), wool);
  const cone = new GFX.Mesh(new GFX.BufferGeometry(), cloth);
  let was = '';
  const flop = (x = 0.17, z = -0.05) => {
    const key = `${x.toFixed(4)} ${z.toFixed(4)}`; if (key === was) return; was = key;
    // The cloth goes up over his crown, folds, and hangs: a curve for its middle, and thinner all the way.
    const P = [[0, 0.02, 0], [-x * 0.05, 0.14, -0.03], [x * 0.95, 0.24, z * 0.7 - 0.02], [x * 1.2, 0.02, z * 1.1 - 0.01]], B = (t) => { const s = 1 - t, w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]; return [0, 1, 2].map((k) => P.reduce((n, p, i) => n + p[k] * w[i], 0)); };
    const g = sheet(N, M, (u, v) => {
      const a = u * TAU, c = B(v), d = B(Math.min(1, v + 0.01)), e = B(Math.max(0, v - 0.01)), t = d.map((q, i) => q - e[i]), l = Math.hypot(...t), n = t.map((q) => q / l), r = 0.121 * (1 - v) ** 0.86 * (1 + 0.05 * Math.sin(a * 3 + v * 9) * v * (1 - v) * 4) + 0.006;
      // (Square to its middle: ahead, and across.)
      const f0 = [0, 0, 1], k = n[2], f = f0.map((q, i) => q - n[i] * k), fl = Math.hypot(...f), F = f.map((q) => q / fl), X = [n[1] * F[2] - n[2] * F[1], n[2] * F[0] - n[0] * F[2], n[0] * F[1] - n[1] * F[0]], s = Math.sin(a) * r, q = Math.cos(a) * r * (1.16 - 0.16 * v);
      return [0, 1, 2].map((i) => at[i] + c[i] + X[i] * s + F[i] * q + (i === 1 ? -tip * Math.cos(a) * r * -1 * (1 - v) : 0));
    }, { loop: true });
    cone.geometry.dispose(); cone.geometry = g; ball.position.set(at[0] + P[3][0], at[1] + P[3][1] - 0.02, at[2] + P[3][2]);
  };
  flop(); group.add(band, cone, ball); for (const m of group.children) m.castShadow = true;
  return { group, flop };
}

/** Lets a hero's beard down: what hangs under his lip is as many times as long as `long`, and stands out. Call after each pose. */
export function longBeard(hero, long = 3.4) {
  const k = hero.skeleton, o = k.index.get('head') * 12;
  let mesh = null; hero.group.traverse((m) => { if (m.name === 'beard') mesh = m; });
  if (!mesh) throw new Error('He has no beard to let down.');
  return (sway = 0) => {
    const M = k.matrices, p = mesh.geometry.attributes.position, a = p.array, R = [M[o], M[o + 1], M[o + 2], M[o + 4], M[o + 5], M[o + 6], M[o + 8], M[o + 9], M[o + 10]], T = [M[o + 3], M[o + 7], M[o + 11]];
    // (The head breathes: its bone is a hair more or less than its own size, and what is undone has to be undone by as much.)
    const L = [0, 1, 2].map((c) => R[c] ** 2 + R[c + 3] ** 2 + R[c + 6] ** 2);
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i] - T[0], y = a[i + 1] - T[1], z = a[i + 2] - T[2]; let X = (R[0] * x + R[3] * y + R[6] * z) / L[0], Y = (R[1] * x + R[4] * y + R[7] * z) / L[1], Z = (R[2] * x + R[5] * y + R[8] * z) / L[2];
      const d = Math.max(0, 1.708 - Y), f = smooth(0, 0.07, d), out = smooth(1.76, 1.69, Y);
      Y -= d * (long - 1); X = X * (1 + 0.20 * out - 0.34 * smooth(0.05, 0.12, d)) + sway * f; Z += 0.018 * out + 0.034 * f * smooth(-0.02, 0.10, Z);
      a[i] = R[0] * X + R[1] * Y + R[2] * Z + T[0]; a[i + 1] = R[3] * X + R[4] * Y + R[5] * Z + T[1]; a[i + 2] = R[6] * X + R[7] * Y + R[8] * Z + T[2];
    }
    p.needsUpdate = true;
  };
}
