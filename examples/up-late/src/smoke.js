/** The smoke: the ribbon off the end of his cigarette, what he breathes out, and rings. All of it from the time alone. */
import * as GFX from 'madness-engine/gfx';
import { hash, mix } from './montage.js';

const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

/** A mesh that is written over again: `room` vertices. */
function sheet(material, room) {
  const g = new GFX.BufferGeometry(), a = {}; for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { a[n] = new GFX.BufferAttribute(new Float32Array(room * k), k); a[n].setUsage?.(GFX.DynamicDrawUsage); g.setAttribute(n, a[n]); }
  const index = new GFX.BufferAttribute(new Uint32Array(room * 3), 1); g.setIndex(index); const mesh = new GFX.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 5; let v = 0, i = 0;
  return { mesh, start() { v = i = 0; }, at(p, u, c) { if (v >= room) return v - 1; a.position.array.set(p, v * 3); a.uv.array.set(u, v * 2); a.color.array.set(c, v * 3); return v++; }, tri(...t) { index.array.set(t, i); i += t.length; }, end() { for (const n of Object.values(a)) n.needsUpdate = true; index.needsUpdate = true; g.setDrawRange(0, i); mesh.visible = i > 0; } };
}

/** Point `p` of the ribbon, `a` seconds off the coal, kept out of the head at `at`: it goes on up at its own height, and round by the side the air (`draft`) takes it. */
function round(p, at, a, draft) {
  if (!at) return p;
  const x = p[0] - at[0], z = p[2] - at[2], y = p[1] - at[1], r = Math.hypot(x, z), need = Math.sqrt(Math.max(0, 0.17 ** 2 - y * y)), off = (r ** 5 + need ** 5) ** 0.2;
  const by = Math.hypot(draft[0], draft[2]) || 1, sx = x + (0.07 * draft[0]) / by, sz = z + (0.07 * draft[2]) / by, l = Math.hypot(sx, sz) || 1, k = need > 0 ? 1 - Math.exp(-a * 4) : 0;
  return [p[0] + (at[0] + (sx / l) * off - p[0]) * k, p[1], p[2] + (at[2] + (sz / l) * off - p[2]) * k];
}

export function createSmoke(look) {
  const ribbons = sheet(look.ribbon, 1400), puffs = sheet(look.puff, 900), rings = sheet(look.ring, 400), fires = sheet(look.fire, 40), group = new GFX.Group(); group.add(ribbons.mesh, puffs.mesh, rings.mesh, fires.mesh); fires.mesh.renderOrder = 6;
  const AGE = 5.2, N = 72;
  const quad = (to, p, x, y, c) => { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => to.at(p.map((v, i) => v + x[i] * a + y[i] * b), [(a + 1) / 2, (b + 1) / 2], c)); to.tri(q[0], q[1], q[2], q[0], q[2], q[3]); };
  return {
    group,
    /**
     * As it is at `s`, seen by `eye` { at, right, up }. `from(s)`: where the coal was then (or null). `out`: breaths { born, at, way, force, seed }; `loops`: rings { born, at, way, speed, size, grow, seed, life };
     * `curl`: how much it wanders on its way up; `head`: the middle of his, which it goes round and not through; `draft` [x, y, z] is the air of the room, `strong` how much of it all there is.
     */
    lay({ s, eye, from = null, out = [], loops = [], draft = [0.015, 0, 0.01], strong = 1, seed = 1, coal = null, burn = 0, flame = null, head = null, curl = 1 }) {
      ribbons.start(); puffs.start(); rings.start(); fires.start();
      if (coal) { const r = 0.020 + 0.034 * burn, back = unit(sub(coal, eye.at)); quad(fires, coal.map((v, i) => v + 0.012 * back[i]), eye.right.map((v) => v * r), eye.up.map((v) => v * r), [1, burn, 0]); }
      if (flame?.size > 0) { const h = 0.021 * flame.size * (0.94 + 0.12 * hash(s * 12)), up = unit([0.05 * Math.sin(s * 11), 1, 0]); quad(fires, flame.at.map((v, i) => v + up[i] * h), unit(cross(up, sub(eye.at, flame.at))).map((v) => v * h * 0.46), up.map((v) => v * h), [0, 1, s % 7]); }
      if (from) for (let r = 0; r < 2; r++) {
        const line = [], q = seed * 5.3 + r * 2.7;
        for (let i = 0; i <= N; i++) {
          const a = AGE * (i / N) ** 1.35 * (r ? 0.82 : 1), born = s - a, p = from(born); if (!p) break;
          // It goes straight up for a hand's breadth, and then every bit of it wanders its own way.
          const loose = Math.max(0, a - 0.55), far = curl * (0.016 * loose + 0.020 * loose ** 1.7), wide = far / (1 + far * 1.4);
          line.push(round([p[0] + draft[0] * a + wide * (Math.sin(born * 1.7 + q) + 0.55 * Math.sin(born * 3.1 + q * 2 - a * 0.9)), p[1] + 0.004 + 0.215 * a ** 0.88 + 0.25 * wide * Math.sin(born * 2.3 + q), p[2] + draft[2] * a + wide * (Math.cos(born * 1.4 + q * 1.3) + 0.5 * Math.sin(born * 2.6 + q - a))], head, a, draft));
        }
        // (Air has no corners.)
        for (let pass = 0; pass < 6; pass++) for (let i = 1, before = line[0]; i < line.length - 1; i++) { const p = line[i]; line[i] = p.map((v, k) => (before[k] + 2 * v + line[i + 1][k]) / 4); before = p; }
        let was = null, long = 0, held = null;
        line.forEach((p, i) => { const t = unit(sub(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)])), to = sub(eye.at, p), away = Math.hypot(...to), age = i / N, w = (0.0022 + 0.050 * age ** 1.25) * (r ? 0.8 : 1); let side = unit(cross(t, to)); /* (Coming at you it has no side of its own: it keeps the one it had, and thins out before it is in your eye.) */ if (held) { if (side.reduce((n, v, k) => n + v * held[k], 0) < 0) side = side.map((v) => -v); side = unit(side.map((v, k) => v * 0.35 + held[k] * 0.65)); } held = side; if (i) long += Math.hypot(...sub(p, line[i - 1])); const c = [q % 7, strong * (r ? 0.75 : 1) * Math.min(1, Math.max(0, (away - 0.14) / 0.28)), long], now = [-1, 1].map((u) => ribbons.at(p.map((v, k) => v + side[k] * u * w), [u, age], c)); if (was) ribbons.tri(was[0], was[1], now[1], was[0], now[1], now[0]); was = now; });
      }
      for (const b of out) for (let i = 0; i < 16; i++) {
        const born = b.born + (i / 16) * 0.95, a = s - born, life = 3.4; if (a < 0 || a > life) continue;
        const h = (n) => hash(b.seed * 13 + i * 3.7 + n) - 0.5, reach = 0.42 * b.force * (1 - Math.exp(-a / 0.55)) * (1 - 0.3 * (i / 16)), size = (0.018 + 0.15 * (1 - Math.exp(-a / 1.1)) * (0.7 + 0.6 * hash(i + b.seed))) * Math.sqrt(b.force), p = b.at.map((v, k) => v + b.way[k] * reach + h(k) * 0.20 * reach + [draft[0] * a, 0.055 * a * a / (1 + 0.5 * a), draft[2] * a][k]);
        quad(puffs, p, eye.right.map((v) => v * size), eye.up.map((v) => v * size), [(b.seed * 0.37 + i * 0.173) % 1, strong * Math.min(1, a * 8) * (0.75 + 0.25 * b.force), a / life]);
      }
      for (const b of loops) {
        const a = s - b.born, life = b.life ?? 3.2; if (a < 0 || a > life) continue;
        const t = a / life, p = b.at.map((v, k) => v + b.way[k] * b.speed * (1.25 * (1 - Math.exp(-a / 1.25))) + (k === 1 ? 0.012 * a * a : 0)), size = mix(b.size, b.grow, 1 - Math.exp(-a / 0.9)), lean = 0.16 * Math.sin(a * 1.7 + b.seed * 3), x = unit(cross([0.02, 1, lean], b.way)), y = unit(cross(b.way, x));
        quad(rings, p, x.map((v) => v * size * 1.25), y.map((v) => v * size * 1.25), [b.seed % 5, strong * Math.min(1, a * 9), t]);
      }
      for (const m of [ribbons, puffs, rings, fires]) m.end();
    },
  };
}
