/**
 * Light that is not on anybody: trails, sparks, rings, beams, dust. All of it is worked out afresh from the moment it is,
 * and none of it remembers, so any frame can be drawn by itself. Laid down between `begin()` and `end()`, and only drawn
 * up at the end, when the camera it has to face is where it will be.
 */
import { prng } from './set.js';

const MOST = 9000;

export function createEffects(GFX, scene, camera) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 16; i++) { const at = i / 16, k = (1 - at) ** 2.6 * (1 - 0.25 * at); g.addColorStop(at, `rgba(${[255, 255, 255].map((v) => v * k | 0).join()},1)`); }
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const map = new GFX.CanvasTexture(c), geometry = new GFX.BufferGeometry(), at = {};
  for (const [name, n] of [['position', 3], ['color', 3], ['uv', 2]]) geometry.setAttribute(name, at[name] = new GFX.BufferAttribute(new Float32Array(MOST * 6 * n), n));
  const mesh = new GFX.Mesh(geometry, new GFX.MeshBasicMaterial({ name: 'light', map, vertexColors: true, transparent: true, blending: GFX.AdditiveBlending, depthWrite: false, side: GFX.DoubleSide }));
  mesh.name = 'light'; mesh.frustumCulled = false; mesh.renderOrder = 5;
  scene.add(mesh);
  let n = 0;
  const point = (p, color, k, u, v) => { at.position.array.set(p, 3 * n); at.color.array.set([color[0] * k, color[1] * k, color[2] * k], 3 * n); at.uv.array.set([u, v], 2 * n); n++; };
  const quad = (a, b, d, e, ca, cb, ka, kb, u0, u1) => {
    if (n + 6 > MOST * 6) return;
    point(a, ca, ka, u0, 0); point(b, ca, ka, u0, 1); point(d, cb, kb, u1, 1); point(a, ca, ka, u0, 0); point(d, cb, kb, u1, 1); point(e, cb, kb, u1, 0);
  };
  const rgb = (hex) => { const q = new GFX.Color(hex); return [q.r, q.g, q.b]; };
  const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
  const eye = () => [camera.position.x, camera.position.y, camera.position.z];
  const colors = {}, of = (color) => (typeof color === 'string' ? colors[color] ??= rgb(color) : color);

  const effects = {
    /** A streak from `a` to `b`, `wide` across, soft all round. */
    streak(a, b, wide, color, k = 1) {
      const side = unit(cross(sub(b, a), sub(eye(), a))).map((v) => v * wide / 2), q = of(color);
      quad(add(a, side), add(a, side, -1), add(b, side, -1), add(b, side), q, q, k, k, 0, 1);
    },
    /** A band of light through `points`: `wide(u)` across and `bright(u)`, u from 0 at the first to 1 at the last. */
    band(points, wide, color, bright) {
      const e = eye(), q = of(color), last = points.length - 1, sides = points.map((p, i) => unit(cross(sub(points[Math.min(last, i + 1)], points[Math.max(0, i - 1)]), sub(e, p))));
      for (let i = 0; i < last; i++) {
        const u = i / last, v = (i + 1) / last, w0 = wide(u) / 2, w1 = wide(v) / 2;
        quad(add(points[i], sides[i], w0), add(points[i], sides[i], -w0), add(points[i + 1], sides[i + 1], -w1), add(points[i + 1], sides[i + 1], w1), q, q, bright(u), bright(v), 0.5, 0.5);
      }
    },
    /** A soft ball of light. */
    glow(p, size, color, k = 1) {
      const z = unit(sub(eye(), p)), r = unit(cross([0, 1, 0], z)), u = cross(z, r), s = size / 2, q = of(color);
      const corner = (a, b) => p.map((v, i) => v + s * (r[i] * a + u[i] * b));
      quad(corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1), q, q, k, k, 0, 1);
    },
    /** What follows somebody: `path(t)` over the last `long` seconds, in a wide veil, a bright core and threads round it. */
    trail(path, t, long, color, { wide = 1.1, k = 1, core = '#ffffff', threads = 3 } = {}) {
      const N = 40, points = Array.from({ length: N + 1 }, (_, i) => path(t - long * (i / N) ** 1.4));
      effects.band(points, (u) => wide * (0.7 + 0.9 * u), color, (u) => 0.32 * k * (1 - u) ** 1.6 * Math.min(1, u * 14));
      effects.band(points, (u) => wide * 0.32 * (1 - 0.6 * u), core, (u) => 0.55 * k * (1 - u) ** 3 * Math.min(1, u * 10));
      for (let j = 0; j < threads; j++) {
        const off = points.map((p, i) => { const a = j * 2.1 + i * 0.32 + t * 9, r = wide * (0.18 + 0.35 * i / N); return [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a), p[2] + r * 0.4 * Math.sin(a * 1.3)]; });
        effects.band(off, () => wide * 0.07, color, (u) => 0.9 * k * (1 - u) ** 1.5 * Math.min(1, u * 8));
      }
    },
    /** Sparks thrown from `p`, `s` seconds ago. `toward` leans them. */
    sparks(p, s, { count = 120, speed = 16, life = 0.9, color = '#ffc070', seed = 1, fall = 9, wide = 0.05, toward = [0, 0, 0], k = 1.6 } = {}) {
      if (s < 0 || s > life) return;
      const r = prng(seed), drag = 2.6, go = (v, q) => { const f = (1 - Math.exp(-drag * q)) / drag; return [p[0] + v[0] * f, p[1] + v[1] * f - fall * q * q / 2, p[2] + v[2] * f]; };
      for (let i = 0; i < count; i++) {
        const a = r() * 6.283, z = 2 * r() - 1, m = speed * (0.25 + r() ** 1.6 * 1.3), h = Math.sqrt(1 - z * z), last = life * (0.35 + 0.65 * r()), dim = r();
        if (s > last) continue;
        const v = [h * Math.cos(a) * m + toward[0], z * m + toward[1], h * Math.sin(a) * m + toward[2]];
        effects.streak(go(v, Math.max(0, s - 0.035)), go(v, s + 0.012), wide * (1 - 0.6 * s / last), dim < 0.3 ? '#ffffff' : color, k * (1 - s / last) ** 0.7);
      }
    },
    /** A ring opening from `p` in the plane across `axis`. */
    ring(p, axis, radius, wide, color, k = 1, ragged = 0) {
      const z = unit(axis), r = unit(cross(Math.abs(z[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], z)), u = cross(z, r), N = 72, q = of(color);
      const spot = (i, d) => { const a = i / N * 6.28318, m = d * (1 + ragged * (Math.sin(a * 7) * 0.5 + Math.sin(a * 13 + 2) * 0.35)); return p.map((v, c2) => v + m * (r[c2] * Math.cos(a) + u[c2] * Math.sin(a))); };
      for (let i = 0; i < N; i++) quad(spot(i, radius - wide / 2), spot(i, radius + wide / 2), spot(i + 1, radius + wide / 2), spot(i + 1, radius - wide / 2), q, q, k, k, 0.5, 0.5);
    },
    /** Dust kicked out along the ground from `p`, `s` seconds ago, catching the light. */
    dust(p, s, { size = 9, life = 2, color = '#8a93ad', count = 60, seed = 4, k = 0.05 } = {}) {
      if (s < 0 || s > life) return;
      const r = prng(seed), out = 1 - Math.exp(-3.2 * s);
      for (let i = 0; i < count; i++) {
        const a = r() * 6.283, d = size * (0.35 + 0.75 * r()) * out, up = (0.2 + 2.6 * r() * r()) * out;
        effects.glow([p[0] + d * Math.cos(a), p[1] + up, p[2] + d * Math.sin(a)], (1.2 + 3 * r()) * (0.4 + out), color, k * (1 - s / life) ** 1.5);
      }
    },
    /** Lightning between two points, a new shape every `beat`. */
    arc(a, b, t, color, { wide = 0.08, jag = 0.12, seed = 1, k = 1.4 } = {}) {
      const r = prng(seed * 971 + Math.floor(t * 24)), l = Math.hypot(...sub(b, a)), N = 12;
      const points = Array.from({ length: N + 1 }, (_, i) => { const u = i / N, w = jag * l * Math.sin(u * Math.PI); return a.map((v, c2) => v + (b[c2] - v) * u + (r() - 0.5) * w); });
      effects.band(points, () => wide * 3.5, color, () => 0.35 * k); effects.band(points, () => wide, '#ffffff', () => k);
    },
  };
  const asked = [], ask = Object.fromEntries(Object.entries(effects).map(([name, draw]) => [name, (...args) => { asked.push([draw, args]); }]));
  return {
    ...ask, mesh,
    begin() { asked.length = 0; },
    end() {
      n = 0;
      for (const [draw, args] of asked) draw(...args);
      geometry.setDrawRange(0, n);
      mesh.visible = n > 0;
      for (const a of Object.values(at)) a.needsUpdate = true;
    },
  };
}
