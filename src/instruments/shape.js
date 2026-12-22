/**
 * The small modeling kit the instruments are made with. Everything is a grid of points (a sweep, a lathe, a plate with a
 * profiled edge) in millimeters, gathered by material into one mesh. Each smooth strip of a surface is a grid of its
 * own, so an edge between two strips stays crisp and the rest is shaded smooth.
 */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** `from` to `to` in `n` even steps, both ends included. */
export const steps = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/**
 * A smooth curve through `points`: a centripetal Catmull–Rom, which neither loops nor overshoots where the points crowd
 * together. `per` samples from each point to the next; `closed` joins the last to the first.
 */
export function spline(points, per = 8, closed = false) {
  const n = points.length, out = [];
  const at = (i) => (closed ? points[((i % n) + n) % n]
    : i < 0 ? points[0].map((v, a) => 2 * v - points[1][a]) : i >= n ? points[n - 1].map((v, a) => 2 * v - points[n - 2][a]) : points[i]);
  const gap = (a, b) => Math.sqrt(Math.hypot(...a.map((v, k) => v - b[k]))) || 1e-6;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const d1 = gap(p0, p1), d2 = gap(p1, p2), d3 = gap(p2, p3);
    for (let s = 0; s < per; s++) {
      const t = s / per, t2 = t * t, t3 = t2 * t;
      out.push(p1.map((_, a) => {
        const m1 = d2 * ((p1[a] - p0[a]) / d1 - (p2[a] - p0[a]) / (d1 + d2) + (p2[a] - p1[a]) / d2);
        const m2 = d2 * ((p2[a] - p1[a]) / d2 - (p3[a] - p1[a]) / (d2 + d3) + (p3[a] - p2[a]) / d3);
        return (2 * t3 - 3 * t2 + 1) * p1[a] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[a] + (t3 - t2) * m2;
      }));
    }
  }
  if (!closed) out.push(points[n - 1].slice());
  return out;
}

const area = (o) => o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** `outline` run counterclockwise. */
export const counterclockwise = (o) => (area(o) < 0 ? o.slice().reverse() : o);

/** The way in from the edge at each point of a counterclockwise outline: mitered, so that a step along it moves both sides of a corner evenly. */
export function inward(outline) {
  const n = outline.length;
  const across = outline.map((a, i) => { const b = outline[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
  return outline.map((_, i) => {
    const a = across[(i + n - 1) % n], b = across[i], k = 1 / Math.max(0.4, 1 + a[0] * b[0] + a[1] * b[1]);
    return [(a[0] + b[0]) * k, (a[1] + b[1]) * k];
  });
}

/** Whether (x, y) is inside `outline`. */
export function inside(outline, x, y) {
  let on = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[i], [bx, by] = outline[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
}

/** How far (x, y) is from the line of `outline`. */
export function edgeDistance(outline, x, y) {
  let best = Infinity;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j], dx = outline[i][0] - ax, dy = outline[i][1] - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
    const d = (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** A rectangle `w` by `h` with corners of radius `r`, counterclockwise. */
export function roundedRect(w, h, r, per = 6) {
  const out = [];
  for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [r - w / 2, h / 2 - r, 1], [r - w / 2, r - h / 2, 2], [w / 2 - r, r - h / 2, 3]]) {
    for (let i = 0; i <= per; i++) { const a = (a0 + i / per) * Math.PI / 2; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  }
  return out;
}
export const circle = (r, n = 24) => Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]);

/** The triangles that fill a counterclockwise outline of any shape without holes (ear clipping). */
function fill(outline) {
  const ring = outline.map((_, i) => i), tris = [];
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (ring.length > 3) {
    let cut = -1;
    for (let i = 0; i < ring.length && cut < 0; i++) {
      const [ia, ib, ic] = [ring[(i + ring.length - 1) % ring.length], ring[i], ring[(i + 1) % ring.length]];
      const [a, b, c] = [outline[ia], outline[ib], outline[ic]];
      if (turn(a, b, c) <= 1e-9) continue;
      const free = ring.every((k) => k === ia || k === ib || k === ic || !(turn(a, b, outline[k]) >= 0 && turn(b, c, outline[k]) >= 0 && turn(c, a, outline[k]) >= 0));
      if (free) cut = i;
    }
    // (Only points in a line are left between here and the next corner: any of them may go.)
    if (cut < 0) cut = 0;
    tris.push([ring[(cut + ring.length - 1) % ring.length], ring[cut], ring[(cut + 1) % ring.length]]);
    ring.splice(cut, 1);
  }
  tris.push(ring);
  return tris;
}

/**
 * A face for a dense counterclockwise `ring` of any shape, with points of its own every `gap` across the middle, so that it can
 * be dished and colored: { points (the ring's, then the rest), tris (counterclockwise) }. A Delaunay triangulation, cut to the ring
 * and to the outline of a `hole` in it.
 */
export function tessellate(ring, gap, hole = null) {
  const points = [...ring, ...(hole ?? [])].map((p) => [p[0], p[1]]), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], rise = gap * Math.sqrt(3) / 2;
  for (let j = 0; y0 + j * rise < y1; j++) {
    for (let i = 0; x0 + i * gap < x1; i++) {
      // (A hair off the lattice, or four points would share a circle.)
      const x = x0 + (i + (j % 2) / 2) * gap + 0.02 * Math.sin(i * 7.3 + j * 3.1), y = y0 + j * rise + 0.02 * Math.cos(i * 4.7 - j * 5.9);
      if (hole && (inside(hole, x, y) || edgeDistance(hole, x, y) < gap * 0.55)) continue;
      if (inside(ring, x, y) && edgeDistance(ring, x, y) > gap * 0.55) points.push([x, y]);
    }
  }
  const n = points.length, far = 20 * Math.max(x1 - x0, y1 - y0), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const all = [...points, [mx - far, my - far], [mx + far, my - far], [mx, my + far]];
  const circleOf = (t) => {
    const [a, b, c] = t.map((i) => all[i]), bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1], d = 2 * (bx * cy - by * cx);
    const u = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d, v = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d;
    return { t, x: a[0] + u, y: a[1] + v, r: u * u + v * v };
  };
  // Taken from one side to the other, so that a triangle the sweep has passed is done with.
  const order = points.map((_, i) => i).sort((a, b) => points[a][0] - points[b][0]), done = [];
  let open = [circleOf([n, n + 1, n + 2])];
  for (const i of order) {
    const [x, y] = all[i], edges = new Map(), keep = [];
    for (const c of open) {
      const dx = x - c.x;
      if (dx > 0 && dx * dx > c.r) { done.push(c); continue; }
      if (dx * dx + (y - c.y) ** 2 >= c.r) { keep.push(c); continue; }
      for (let k = 0; k < 3; k++) {
        const a = c.t[k], b = c.t[(k + 1) % 3];
        if (!edges.delete(`${b},${a}`)) edges.set(`${a},${b}`, [a, b]);
      }
    }
    for (const [a, b] of edges.values()) keep.push(circleOf([a, b, i]));
    open = keep;
  }
  const tris = [...done, ...open].map((c) => c.t).filter((t) => {
    if (t.some((i) => i >= n)) return false;
    const [x, y] = [0, 1].map((a) => (all[t[0]][a] + all[t[1]][a] + all[t[2]][a]) / 3);
    return inside(ring, x, y) && !(hole && inside(hole, x, y));
  });
  return { points, tris };
}

/** A point function that stands a part (made round its own z, at the origin) at `at`, its z along `z` and its x as near `x` as that allows. */
export function placed(at, z = [0, 0, 1], x = [1, 0, 0]) {
  const w = unit(z);
  let u = sub(x, w.map((v) => v * dot(x, w)));
  if (Math.hypot(...u) < 1e-6) u = Math.abs(w[0]) < 0.9 ? cross(w, [0, 1, 0]) : cross(w, [0, 0, 1]);
  u = unit(u);
  const v = cross(w, u);
  return (p) => [0, 1, 2].map((a) => at[a] + u[a] * p[0] + v[a] * p[1] + w[a] * p[2]);
}

export class Solid {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; }

  get empty() { return this.idx.length === 0; }

  /**
   * A grid of points, `rows[i][j]`; `closed` joins each row's end to its start. It faces away from `core` (a point inside the
   * part it belongs to). `uv` gives a point's texture place (in millimeters unless the texture says otherwise).
   */
  grid(rows, { closed = false, core, uv = (p) => [p[0], p[1]] } = {}) {
    const m = rows[0].length, tris = [];
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < (closed ? m : m - 1); j++) {
        const a = i * m + j, b = i * m + ((j + 1) % m), c = a + m, d = b + m;
        tris.push([a, b, d], [a, d, c]);
      }
    }
    return this.mesh(rows.flat(), tris, { core, uv, grid: m });
  }

  /** Points and the triangles between them, facing away from `core`, shaded smooth. */
  mesh(points, tris, { core, uv = (p) => [p[0], p[1]], grid = 0 } = {}) {
    core ??= [0, 1, 2].map((a) => points.reduce((s, p) => s + p[a], 0) / points.length);
    const normals = points.map(() => [0, 0, 0]);
    let facing = 0;
    const faces = [];
    for (const [a, b, c] of tris) {
      const n = cross(sub(points[b], points[a]), sub(points[c], points[a]));
      if (Math.hypot(...n) < 1e-10) continue;
      faces.push([a, b, c]);
      facing += dot(n, sub(points[a], core));
      for (const v of [a, b, c]) for (let k = 0; k < 3; k++) normals[v][k] += n[k];
    }
    // (Points that lie on one another, as a cone's tip does, share one normal.)
    const same = new Map();
    points.forEach((p, i) => { const key = p.map((v) => Math.round(v * 1e4)).join(); if (same.has(key)) same.get(key).push(i); else same.set(key, [i]); });
    for (const list of same.values()) {
      if (list.length < 2) continue;
      const sum = [0, 1, 2].map((a) => list.reduce((s, i) => s + normals[i][a], 0));
      for (const i of list) normals[i] = sum;
    }
    const side = facing < 0 ? -1 : 1, base = this.pos.length / 3;
    points.forEach((p, i) => {
      this.pos.push(...p);
      this.nor.push(...unit(normals[i]).map((v) => v * side));
      this.uv.push(...uv(p, grid ? Math.floor(i / grid) : i, grid ? i % grid : 0));
    });
    for (const [a, b, c] of faces) this.idx.push(base + a, base + (side < 0 ? c : b), base + (side < 0 ? b : c));
    return this;
  }

  /**
   * A flat plate of any `outline`: `edge` is its edge from the bottom up as strips of [how far in, how high], and its top
   * is filled at the last of them (`bottom`: the underside too). `to` places it. A long, crooked outline given in close steps is
   * better filled with points of its own, every `gap`.
   */
  plate(outline, edge, { to = (p) => p, bottom = false, top = true, gap = 0, uv } = {}) {
    const o = counterclockwise(outline), n = inward(o);
    const ring = ([d, z]) => o.map((p, i) => [p[0] + n[i][0] * d, p[1] + n[i][1] * d, z]);
    const all = edge.flat(), zs = all.map((p) => p[1]);
    const mid = [0, 1].map((a) => o.reduce((s, p) => s + p[a], 0) / o.length);
    const core = to([mid[0], mid[1], (Math.min(...zs) + Math.max(...zs)) / 2]);
    for (const strip of edge) if (strip.length > 1) this.grid(strip.map((e) => ring(e).map(to)), { closed: true, core, uv });
    for (const [on, end] of [[top, all[all.length - 1]], [bottom, all[0]]]) {
      if (!on) continue;
      const face = ring(end);
      // (Faced by the plate's own up or down, not by its middle, which a crooked outline may not hold.)
      const z = end[1] + (end === all[0] ? 1 : -1);
      const { points, tris } = gap ? tessellate(face, gap) : { points: face, tris: fill(face) };
      this.mesh(points.map(([x, y]) => to([x, y, end[1]])), tris, { core: to([face[0][0], face[0][1], z]), uv });
    }
    return this;
  }

  /** A turned part: `profile` as strips of [radius, height] round z. `ripple(angle, height)` scales the radius (a knob's ribs). */
  lathe(profile, { to = (p) => p, around = 24, ripple = null, uv } = {}) {
    const zs = profile.flat().map((p) => p[1]), core = to([0, 0, (Math.min(...zs) + Math.max(...zs)) / 2]);
    for (const strip of profile) {
      this.grid(strip.map(([r, z]) => Array.from({ length: around }, (_, j) => {
        const a = (j / around) * 2 * Math.PI, k = r * (ripple ? ripple(a, z) : 1);
        return to([k * Math.cos(a), k * Math.sin(a), z]);
      })), { closed: true, core, uv });
    }
    return this;
  }

  /** A round bar along `path`, `r` thick (a number, or by how far along it is from 0 to 1), its ends closed. */
  bar(path, r, { around = 12, uv } = {}) {
    const radius = typeof r === 'function' ? r : () => r;
    let side = null;
    const rows = path.map((p, i) => {
      const t = unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
      side ??= Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      side = unit(sub(side, t.map((v) => v * dot(side, t))));
      const up = cross(t, side), k = radius(i / (path.length - 1));
      return Array.from({ length: around }, (_, j) => {
        const a = (j / around) * 2 * Math.PI;
        return [0, 1, 2].map((x) => p[x] + k * (side[x] * Math.cos(a) + up[x] * Math.sin(a)));
      });
    });
    const last = path.length - 1, fan = rows[0].map((_, j) => [j, (j + 1) % around, around]);
    this.mesh([...rows[0], path[0]], fan, { core: path[1], uv });
    this.mesh([...rows[last], path[last]], fan, { core: path[last - 1], uv });
    const before = this.idx.length;
    this.grid(rows, { closed: true, core: path[0], uv });
    // (A bent bar has no one middle to face away from: check it against its own spine, and turn it if that was wrong.)
    const [a, b, c] = this.idx.slice(before, before + 3).map((v) => this.pos.slice(v * 3, v * 3 + 3));
    if (dot(cross(sub(b, a), sub(c, a)), sub(a, path[0])) < 0) {
      const lowest = Math.min(...this.idx.slice(before));
      for (let i = before; i < this.idx.length; i += 3) [this.idx[i + 1], this.idx[i + 2]] = [this.idx[i + 2], this.idx[i + 1]];
      for (let i = lowest * 3; i < this.nor.length; i++) this.nor[i] *= -1;
    }
    return this;
  }

  /** The buffers, millimeters turned to meters about `origin`. */
  finish(GFX, origin = [0, 0, 0]) {
    const g = new GFX.BufferGeometry();
    const pos = new Float32Array(this.pos.length);
    for (let i = 0; i < pos.length; i++) pos[i] = (this.pos[i] - origin[i % 3]) / 1000;
    g.setAttribute('position', new GFX.BufferAttribute(pos, 3));
    g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(this.uv), 2));
    const n = pos.length / 3;
    g.setIndex(new GFX.BufferAttribute(n < 65536 ? Uint16Array.from(this.idx) : Uint32Array.from(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** A closed solid's volume, mm³. */
export const volume = ({ pos, idx }) => {
  let v = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => pos.slice(idx[i + k] * 3, idx[i + k] * 3 + 3));
    v += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return Math.abs(v) / 6;
};
