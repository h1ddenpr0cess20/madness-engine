/**
 * What a hit does to the page, in road paint: lane lines going by under them, signs thrown off along the ground by the kick, sparks by the snare, and
 * arrows in from every edge for the horn. All of it is worked out from the list and the beat, dies away, and is redrawn twelve times a second.
 */
import { hash, mix, TAU } from './sums.js';

/** A stroke, thin at both ends, a little unsteady. */
function brush(g, points, wide, seed, much = 1) {
  const n = points.length; if (n < 2 || wide < 0.3) return; const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = points[i], [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(n - 1, i + 1)], l = Math.hypot(bx - ax, by - ay) || 1, u = i / (n - 1), w = wide * Math.sin(Math.PI * mix(0.06, 0.94, u)) * (0.8 + 0.4 * hash(seed + i * 3.1)), off = (hash(seed + i * 1.7) - 0.5) * wide * 0.7 * much, nx = -(by - ay) / l, ny = (bx - ax) / l;
    left.push([x + nx * (off + w / 2), y + ny * (off + w / 2)]); right.push([x + nx * (off - w / 2), y + ny * (off - w / 2)]);
  }
  g.beginPath(); [...left, ...right.reverse()].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill();
}

/** The lane lines, passing under: `gone` meters down the road, a line every `every`, `at` meters to each side of the middle. */
export function road(g, project, { gone, every, at, paint, z = 0, reach = 7 }) {
  g.fillStyle = paint; const long = every * 0.3, wide = every * 0.0135, off = ((gone % every) + every) % every;
  for (const x of at) for (let i = -reach; i <= reach; i++) {
    const from = i * every - off + z + every;
    // (In pieces, so that one that goes by the eye is lost a piece at a time.)
    for (let j = 0; j < 4; j++) { const a = from + (long * j) / 4, b = from + (long * (j + 1.04)) / 4, p = [[x - wide, 0, a], [x + wide, 0, a], [x + wide, 0, b], [x - wide, 0, b]].map(project); if (p.some((q) => !q || q[2] > 4000)) continue; g.beginPath(); p.forEach(([u, v], k) => g[k ? 'lineTo' : 'moveTo'](u, v)); g.closePath(); g.fill(); }
  }
}

/** The outline of a warning sign, or of a stop sign, lying on the road and growing. */
const SIGNS = [4, 8, 3].map((n) => Array.from({ length: n }, (_, i) => (i / n) * TAU));
export function signs(g, project, { score, beat, radius, center, paint, frame, much, size }) {
  g.fillStyle = paint; const life = 1.1;
  for (const e of score.recent(['kick', 'floor'], beat, life)) {
    const u = (beat - e.beat) / life, shape = SIGNS[Math.floor(hash(e.beat * 1.3) * 7) % 5 ? 0 : 1 + Math.floor(hash(e.beat) * 2)];
    for (let ring = 0; ring < (much > 1 ? 3 : 1); ring++) {
      const v = u - ring * 0.13; if (v < 0) continue; const r = radius * (0.7 + 1.7 * (1 - (1 - v) ** 2.2)), wide = size * 0.016 * e.k * (1 - v) ** 1.5;
      shape.forEach((a, i) => { const b = shape[(i + 1) % shape.length] + (i === shape.length - 1 ? TAU : 0), p = Array.from({ length: 9 }, (_, j) => { const t = mix(0.05, 0.95, j / 8); return project([center[0] + r * mix(Math.sin(a), Math.sin(b), t), 0, center[2] + r * mix(Math.cos(a), Math.cos(b), t)]); }); if (p.every(Boolean)) brush(g, p, wide, frame * 7 + i * 13 + e.beat, 0.5); });
    }
  }
}

/** Short strokes off `at` (a point in the world), `r` meters from it, for a snare. */
export function sparks(g, project, { score, beat, at, r, paint, frame, much, size }) {
  g.fillStyle = paint; const life = 0.5, middle = project(at); if (!middle) return;
  for (const e of score.recent(['snare', 'tom1', 'tom2'], beat, life)) {
    if (e.k < 0.6) continue; const u = (beat - e.beat) / life, n = 9 + 5 * much, near = Math.max(size * 0.05, r * middle[2]) * (1.12 + 0.4 * u), long = size * 0.13 * e.k * (1 - u) * Math.min(1.6, 0.6 + (r * middle[2]) / size);
    for (let i = 0; i < n; i++) { const a = ((i + 0.5 * hash(e.beat + i)) / n) * TAU, l = long * (0.5 + hash(e.beat * 2 + i * 5)), c = Math.cos(a), s = Math.sin(a), p = [0, 0.33, 0.66, 1].map((t) => [middle[0] + c * (near + l * t), middle[1] + s * (near + l * t)]); brush(g, p, size * 0.009 * (1 - u), frame * 3 + i * 7, 0.6); }
  }
}

/** The horn: arrows, off the board they put on the outside of a bend, from the edges of the page in to `[x, y]`. */
export function blare(g, W, H, { score, beat, x, y, paint, frame, much }) {
  const [e] = score.recent(['horn'], beat, 2.2); if (!e || !much) return; const age = beat - e.beat, k = age < e.long ? Math.min(1, age / 0.08) : Math.exp((e.long - age) / 0.22); if (k < 0.03) return;
  g.fillStyle = paint; const n = 26, far = Math.hypot(W, H) * 0.62, size = Math.min(W, H);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.6 * hash(i + (frame >> 1) * 3.3)) / n) * TAU, c = Math.cos(a), s = Math.sin(a), long = size * (0.1 + 0.26 * hash(i * 3 + frame)) * k * (much > 1 ? 1.35 : 1), edge = Math.min((c > 0 ? W - x : x) / Math.max(1e-6, Math.abs(c)), (s > 0 ? H - y : y) / Math.max(1e-6, Math.abs(s)), far * 2), w = size * 0.03 * (0.5 + hash(i * 7));
    const at = (r, o) => [x + c * r - s * o, y + s * r + c * o]; g.beginPath(); g.moveTo(...at(edge + w, -w)); g.lineTo(...at(edge - long, 0)); g.lineTo(...at(edge + w, w)); g.closePath(); g.fill();
  }
}

/** Rings of sound off whatever is making it. */
export function honk(g, project, { score, beat, from, paint, frame, size }) {
  const [e] = score.recent(['horn'], beat, 2.4), p = e && project(from); if (!p) return; const age = beat - e.beat; g.fillStyle = paint;
  for (let i = 0; i < 5; i++) { const u = (age - i * 0.25) / 1.1; if (u < 0 || u > 1 || i * 0.25 > e.long) continue; const r = size * (0.04 + 0.34 * u) * Math.min(1.4, 0.35 + p[2] / size * 2); for (const side of [0, Math.PI]) brush(g, Array.from({ length: 12 }, (_, j) => { const a = side + mix(-0.62, 0.62, j / 11); return [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r]; }), size * 0.013 * (1 - u), frame * 5 + i, 0.5); }
}

/** The headlamps, as the page a shade lighter: two flat beams. */
export function beams(g, project, { lamps, k, light }) {
  g.fillStyle = light; g.globalAlpha = 0.18 + 0.12 * k;
  for (const [x, y, z] of lamps) { const p = [[x - 0.12, y, z], [x + 0.12, y, z], [x * 1.4 + 2.6, 0, z + 17], [x * 1.4 - 2.6, 0, z + 17]].map(project); if (p.every(Boolean)) { g.beginPath(); p.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](u, v)); g.closePath(); g.fill(); } }
  g.globalAlpha = 1;
}
