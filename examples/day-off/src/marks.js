/** What is drawn over him by the same hand: strokes that go up and down or side to side and no other way, with the tooth of the paper left in them. */
import { PENCILS } from 'madness-engine/crosshatch';
import { smooth } from './captain.js';
import { hash, mix } from './montage.js';

/** How long a breath of steam lasts, seconds. */
export const STEAM = 3.2;
/** Cloud, 0 to 1. */
const cloud = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h = (p, q) => hash(p * 1.37 + q * 57.31); return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v); };

export function createMarks() {
  const sheet = () => { const c = document.createElement('canvas'); return { c, g: c.getContext('2d') }; }, over = sheet(), tooth = sheet(), foam = [sheet(), sheet()], plume = sheet(), grain = Float32Array.from({ length: 65536 }, (_, i) => 0.6 * hash(i + 3) + 0.4 * hash((((i & 255) >> 1) + (i >> 9) * 128) * 1.7));
  // Where a lead does not reach: the low places of the paper.
  { const n = 256; tooth.c.width = tooth.c.height = n; const px = tooth.g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const x = i % n, y = (i / n) | 0, v = 0.5 * hash(i + 3) + 0.5 * hash(((x >> 1) + (y >> 1) * 128) * 1.7); px.data[i * 4 + 3] = v > 0.60 ? 235 : v > 0.42 ? 90 : 0; } tooth.g.putImageData(px, 0, 0); }
  const clear = (s, W, H) => { if (s.c.width !== W || s.c.height !== H) { s.c.width = W; s.c.height = H; } else s.g.clearRect(0, 0, W, H); s.g.globalCompositeOperation = 'source-over'; };
  const worn = (s, W, H) => { s.g.globalCompositeOperation = 'destination-out'; s.g.fillStyle = s.g.createPattern(tooth.c, 'repeat'); s.g.fillRect(0, 0, W, H); s.g.globalCompositeOperation = 'source-over'; };
  /** One stroke from (x, y), `long` that way, pressed harder in its middle. */
  const stroke = (g, x, y, long, wide, down) => { g.beginPath(); const s = down ? [0, long, wide, 0] : [long, 0, 0, wide]; g.moveTo(x - s[2] * 0.2, y - s[3] * 0.2); g.lineTo(x + s[0] / 2 + s[2] / 2, y + s[1] / 2 + s[3] / 2); g.lineTo(x + s[0], y + s[1]); g.lineTo(x + s[0] / 2 - s[2] / 2, y + s[1] / 2 - s[3] / 2); g.closePath(); g.fill(); };
  const lay = (g, W, H, fn) => { clear(over, W, H); fn(over.g); worn(over, W, H); g.drawImage(over.c, 0, 0); };
  return {
    /** Something catches the light. */
    glint(g, x, y, r, boil) { const { width: W, height: H } = g.canvas, w = Math.max(1.5, r * 0.10); lay(g, W, H, (o) => { o.fillStyle = PENCILS.white; for (const [d, k] of [[0, 1], [-1, 0.5], [1, 0.5]]) { const j = 0.06 * r * (hash(boil + d * 3) - 0.5), q = d * w * 1.5; stroke(o, x + q, y - r * k + j, r * 2 * k, w, true); stroke(o, x - r * k + j, y + q, r * 2 * k, w, false); } }); },
    /** The dust coming off it: down, as dust does. */
    fall(g, at, t, size, b) { if (!at) return; const { width: W, height: H } = g.canvas, near = Math.min(1, at[2] / size * 1.4); lay(g, W, H, (o) => { for (let i = 0; i < 26; i++) { const age = ((t * 0.55 + i / 26) % 1), born = Math.floor(t * 0.55 + i / 26), q = (n) => hash(i * 3.1 + born * 7.7 + n), x = at[0] + (q(1) - 0.35) * 0.55 * at[2] * (0.3 + 0.7 * age), y = at[1] + (-0.10 + 0.9 * age * age + 0.12 * q(2)) * at[2]; o.globalAlpha = 1 - age; o.fillStyle = q(3) < 0.5 ? PENCILS.white : PENCILS.olive; stroke(o, x, y, size * (0.008 + 0.022 * q(4)) * (0.5 + near), size * 0.0042 * (0.6 + near), true); } o.globalAlpha = 1; void b; }); },
    /**
     * Steam: `puffs` are { at: [x, y, pixels to a meter] where it was let out, age (seconds), seed }. How thick it is anywhere is worked out first, as smoke is, coarsely; then it is laid down as the
     * rest of him is: a white lead across the tooth of the paper, in upright lines where there is little of it and crossed where there is more.
     */
    steam(g, puffs, boil) {
      const { width: W, height: H } = g.canvas; for (const { at, age, seed } of puffs) {
        if (!at || age <= 0 || age >= STEAM) continue;
        const m = at[2], wide = 0.90, tall = 1.25, cols = 100, rows = 125, thick = new Float32Array((cols + 1) * (rows + 1)), grown = 0.030 + 0.115 * age ** 0.75, top = 0.10 + 0.95 * (1 - Math.exp(-age * 1.05)), foot = -0.10 + (top + 0.10) * smooth(0.7, STEAM * 1.15, age) * 0.8, gone = 0.80 * (1 - age / STEAM) ** 0.9 * Math.min(1, 0.4 + age / 0.25);
        for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
          const y = (j / rows) * tall, x = (i / cols - 0.5) * wide, high = (y - foot) / (top - foot); if (high < 0 || high > 1) continue;
          const bend = 0.075 * Math.min(1, y * 2.5) * Math.sin(y * 5.4 - age * 1.3 + seed), px = x - bend, girth = grown * (0.30 + 0.85 * Math.min(1, y / 0.45)), body = Math.exp(-((px / girth) ** 2)); if (body < 0.02) continue;
          // (Folded over itself by what it was a moment ago: long threads, going up.)
          const wx = px + 0.075 * (cloud(px * 7 + seed, y * 3.4 - age * 1.1) - 0.5), wy = y + 0.10 * (cloud(px * 5 + 9, y * 4 - age * 0.8 + seed) - 0.5), v = cloud(wx * (21 - 3.5 * age) + seed * 3, wy * 2.4 - age * 1.1), w = cloud(wx * 30 + 40, wy * 7 - age * 1.6 + seed);
          thick[j * (cols + 1) + i] = gone * body * Math.sin(Math.PI * high ** 0.80) ** (0.7 + 0.55 * age) * (0.16 + 1.10 * (1 - Math.abs(2 * v - 1)) ** 3 * (0.55 + 0.9 * w));
        }
        const x0 = Math.floor(at[0] - (wide / 2) * m), y0 = Math.floor(at[1] - tall * m), w = Math.ceil(wide * m), h = Math.ceil(tall * m), l = Math.max(0, x0), u = Math.max(0, y0), r = Math.min(W, x0 + w), d = Math.min(H, y0 + h); if (r - l < 2 || d - u < 2) continue;
        if (plume.c.width < r - l || plume.c.height < d - u) { plume.c.width = Math.max(plume.c.width, r - l); plume.c.height = Math.max(plume.c.height, d - u); }
        const px = plume.g.createImageData(r - l, d - u), gap = Math.max(2, Math.min(W, H) * 0.0052), slip = boil * 37;
        for (let Y = u; Y < d; Y++) { const fy = (1 - (Y - y0) / h) * rows, j = Math.min(rows - 1, Math.max(0, fy | 0)), b = fy - j; for (let X = l; X < r; X++) {
          const fx = ((X - x0) / w) * cols, i = Math.min(cols - 1, fx | 0), a = fx - i, k = j * (cols + 1) + i, t = (thick[k] * (1 - a) + thick[k + 1] * a) * (1 - b) + (thick[k + cols + 1] * (1 - a) + thick[k + cols + 2] * a) * b; if (t < 0.03) continue;
          const up = Math.abs(((X / gap) % 1) * 2 - 1), over = Math.abs(((Y / gap) % 1) * 2 - 1), n = grain[((Y + slip) & 255) * 256 + ((X + slip) & 255)], on = Math.max((t * 1.25 - 0.30 * n - 0.62 * up + 0.12) * 3.2, (t * 1.10 - 0.34 * n - 0.55 * over - 0.18) * 3.2); if (on <= 0) continue;
          const q = ((Y - u) * (r - l) + X - l) * 4; px.data[q] = 250; px.data[q + 1] = 247; px.data[q + 2] = 236; px.data[q + 3] = 255 * Math.min(0.94, on);
        } }
        plume.g.clearRect(0, 0, plume.c.width, plume.c.height); plume.g.putImageData(px, 0, 0); g.drawImage(plume.c, 0, 0, r - l, d - u, l, u, r - l, d - u);
      }
    },
    /** What goes up the nozzle. */
    pull(g, at, t, size) { if (!at) return; const { width: W, height: H } = g.canvas; lay(g, W, H, (o) => { for (let i = 0; i < 16; i++) { const u = 1 - ((t * 1.7 + hash(i) ) % 1), y = at[1] + (hash(i + 9) - 0.62) * at[2] * 0.34 * (0.15 + u), x = at[0] + u * at[2] * (0.45 + 0.35 * hash(i + 4)); o.globalAlpha = Math.min(1, 3 * (1 - u)); o.fillStyle = i % 3 ? PENCILS.white : PENCILS.olive; stroke(o, x, y, size * (0.015 + 0.03 * (1 - u)), size * 0.0045, false); } o.globalAlpha = 1; }); },
    /** The dirt that is on a page nobody has been over yet. */
    lint(g, W, H, boil) { const size = Math.min(W, H); lay(g, W, H, (o) => { for (let i = 0; i < 260; i++) { const x = hash(i) * W, y = hash(i + 500) * H, j = size * 0.002 * (hash(i + boil * 31) - 0.5); o.fillStyle = [PENCILS.white, PENCILS.olive, PENCILS.navy, PENCILS.navy][i % 4]; o.globalAlpha = 0.75; stroke(o, x + j, y - j, size * (0.006 + 0.028 * hash(i + 77) ** 2), size * 0.004, i % 2 === 0); } o.globalAlpha = 1; }); },
    /** The path of everything left of `x`, its edge as ragged as pencil strokes are. */
    edge(g, x, H, boil) { const rows = 170, h = H / rows; g.moveTo(-10, -H); g.lineTo(x, -H); for (let i = -2; i < rows + 2; i++) { const q = x - H * 0.09 * hash(i * 1.3 + (boil % 2) * 50) ** 3; g.lineTo(q, i * h); g.lineTo(q, (i + 1) * h); } g.lineTo(-10, H * 2); g.closePath(); },
    /** Soap, all over the glass but where he has wiped: `done` stripes of `n`, and the next one down to `y`. */
    soap(g, W, H, boil, done, y, n = 4) {
      const f = foam[boil % 2], size = Math.min(W, H), key = `${W}x${H}`;
      if (f.key !== key) { f.key = key; clear(f, W, H); const o = f.g, n = boil % 2; o.fillStyle = PENCILS.white; const gap = size * 0.0075;
        for (let i = 0; i * gap < H; i++) for (let x = -hash(i + n * 9) * size * 0.2, j = 0; x < W; j++) { const long = size * (0.05 + 0.26 * hash(i * 7 + j * 3 + n)); if (hash(i * 3.3 + j * 1.7) < 0.86) stroke(o, x, i * gap, long, gap * 0.95, false); x += long * 0.96; }
        for (let i = 0; i * gap < W; i++) for (let v = -hash(i + n * 5 + 50) * size * 0.3, j = 0; v < H; j++) { const long = size * (0.04 + 0.22 * hash(i * 5 + j * 11 + n)); if (hash(i * 1.9 + j * 2.3 + 7) < 0.55) stroke(o, i * gap, v, long, gap * 0.95, true); v += long * 1.05; }
        worn(f, W, H); }
      const wide = W / n; g.save(); g.beginPath();
      for (let i = 0; i < n; i++) { if (i < done) continue; const top = i === done ? y : 0; if (top < H) g.rect(i * wide, top, wide + 1, H - top); }
      // (A little is always left where two stripes meet, and runs.)
      for (let i = 1; i < n; i++) if (i <= done) for (let j = 0; j < 7; j++) { const at = hash(i * 9 + j), long = 0.02 + 0.14 * hash(i * 5 + j * 3); g.rect(i * wide - size * 0.004 + size * 0.008 * hash(j + i), H * at, size * 0.006, H * long); }
      g.clip(); g.drawImage(f.c, 0, 0); g.restore();
    },
  };
}
