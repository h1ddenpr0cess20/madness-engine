/**
 * Things made as things are made: turned, boxed, folded, blown and draped, each surface with its own true normals and with
 * texture coordinates for what is printed on it. The other way of making a model, beside sculpting one (sdf.js): a sculpt is
 * one skin colored by the vertex, right for creatures; a packet of cereal is card with a picture on it.
 *
 * A definition with `shape(m, detail)` in place of `sculpt(s)` is made with the `Made` it is given. All else is as for any model
 * (model.js): `bake`, `createStatic`, `createModel`. What its materials are painted with is in each material's `paint(GFX)`.
 *
 * Everything winds so that `u` goes to the right and `v` up as seen from outside.
 */
const EPS = 1e-4;
const WHITE = [1, 1, 1];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => a + (b - a) * t;

/** Coordinates in `rect` ([u0, v0, u1, v1]) of a picture. */
const within = (rect) => (rect ? (u, v) => [lerp(rect[0], rect[2], u), lerp(rect[1], rect[3], v)] : (u, v) => [u, v]);

export class Made {
  constructor(materials, detail = 1) {
    this.detail = detail;
    this.materials = materials;
    this.position = []; this.normal = []; this.color = []; this.uv = [];
    this.buckets = materials.map(() => []);
    this.now = 0;
    this.at = null;
    /** How dark a thing is down where it meets what it stands on. 0 for not at all. */
    this.ground = 0.35;
  }

  /** What the next surfaces are made of. */
  of(name) {
    this.now = this.materials.indexOf(name);
    if (this.now < 0) throw new Error(`no material "${name}"`);
    return this;
  }

  /** How many pieces to go round in, for `n` at full detail. */
  n(n, least = 3) { return Math.max(least, Math.round(n * Math.sqrt(this.detail))); }

  /** Everything `fn` makes, turned by `rot` ([x, y, z], in that order), sized by `size` and moved to `move`. */
  place({ move = [0, 0, 0], rot = [0, 0, 0], size = 1 }, fn) {
    const before = this.at, [a, b, c] = rot, s = Array.isArray(size) ? size : [size, size, size];
    const turn = ([x, y, z]) => {
      let t = y; y = t * Math.cos(a) - z * Math.sin(a); z = t * Math.sin(a) + z * Math.cos(a);
      t = x; x = t * Math.cos(b) + z * Math.sin(b); z = -t * Math.sin(b) + z * Math.cos(b);
      t = x; x = t * Math.cos(c) - y * Math.sin(c); y = t * Math.sin(c) + y * Math.cos(c);
      return [x, y, z];
    };
    const p = (q) => { const r = turn([q[0] * s[0], q[1] * s[1], q[2] * s[2]]); return [r[0] + move[0], r[1] + move[1], r[2] + move[2]]; }, n = (q) => unit(turn([q[0] / s[0], q[1] / s[1], q[2] / s[2]]));
    this.at = before ? { p: (q) => before.p(p(q)), n: (q) => before.n(n(q)) } : { p, n };
    fn(this);
    this.at = before;
    return this;
  }

  vertex(p, n, u, v, color = WHITE) {
    if (this.at) { p = this.at.p(p); n = this.at.n(n); }
    this.position.push(p[0], p[1], p[2]); this.normal.push(n[0], n[1], n[2]); this.uv.push(u, v); this.color.push(color[0], color[1], color[2]);
    return this.position.length / 3 - 1;
  }

  tri(a, b, c) { this.buckets[this.now].push(a, b, c); return this; }

  /**
   * A sheet: `fn(u, v)` says where each of its points is, `nu` by `nv` pieces of it. `rect` is the part of the picture on it, or
   * `uv(u, v)` says; `color` is [r, g, b] or `color(p, n, u, v)`; `both` for one seen from behind too.
   */
  sheet(nu, nv, fn, { rect = null, uv = within(rect), color = WHITE, both = false, us = null, vs = null } = {}) {
    const side = (back) => {
      const first = this.position.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = us ? us[i] : i / nu, v = vs ? vs[j] : j / nv, p = fn(u, v);
        const across = (v0) => sub(fn(u + EPS, v0), fn(u - EPS, v0)), du = across(v), dv = sub(fn(u, v + EPS), fn(u, v - EPS));
        let n = cross(du, dv);
        // (At a pole there is no way round: the way round just inside it does.)
        if (Math.hypot(...n) < 1e-14) n = cross(across(v > 0.5 ? v - 0.004 : v + 0.004), dv);
        n = unit(n); if (back) n = [-n[0], -n[1], -n[2]];
        const [tu, tv] = uv(u, v);
        this.vertex(p, n, tu, tv, typeof color === 'function' ? color(p, n, u, v) : color);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = first + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        if (back) this.tri(a, d, b).tri(a, c, d); else this.tri(a, b, d).tri(a, d, c);
      }
    };
    side(false);
    if (both) side(true);
    return this;
  }

  /**
   * Turned about the vertical: `outline` is [radius, y] from the bottom up. Where it turns a corner sharper than `crease` the edge is
   * kept. The front (+z) is at the middle of the picture. `ripple(angle, y)` multiplies the radius.
   */
  turned(outline, { round = 64, rect = null, color = WHITE, crease = 0.7, ripple = null, both = false, by = 'length' } = {}) {
    const seg = this.n(round, 10), pts = outline.map(([r, y]) => [Math.max(r, 0), y]), total = [0];
    for (let i = 1; i < pts.length; i++) total.push(total[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const [y0, y1] = [pts[0][1], pts.at(-1)[1]], along = (i) => (by === 'height' ? (pts[i][1] - y0) / (y1 - y0 || 1) : total[i] / (total.at(-1) || 1)), at = within(rect);
    const flat = pts.slice(1).map((q, i) => { const dr = q[0] - pts[i][0], dy = q[1] - pts[i][1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; });
    const corner = (i, own) => { const a = flat[i - 1], b = flat[i]; if (!a || !b) return own; return a[0] * b[0] + a[1] * b[1] < Math.cos(crease) ? own : [a[0] + b[0], a[1] + b[1]]; };
    for (const back of both ? [false, true] : [false]) for (let i = 0; i < flat.length; i++) {
      const first = this.position.length / 3;
      for (const [k, m] of [[i, corner(i, flat[i])], [i + 1, corner(i + 1, flat[i])]]) for (let j = 0; j <= seg; j++) {
        const a = (j / seg * 2 - 1) * Math.PI, w = ripple ? ripple(a, pts[k][1]) : 1, r = pts[k][0] * w, lean = ripple ? (ripple(a + 1e-3, pts[k][1]) - ripple(a - 1e-3, pts[k][1])) / 2e-3 / w : 0;
        let n = unit([Math.sin(a) * m[0] - Math.cos(a) * lean * m[0], m[1], Math.cos(a) * m[0] + Math.sin(a) * lean * m[0]]); if (back) n = n.map((c) => -c);
        const p = [Math.sin(a) * r, pts[k][1], Math.cos(a) * r], [u, v] = at(j / seg, along(k));
        this.vertex(p, n, u, v, typeof color === 'function' ? color(p, n, j / seg, along(k)) : color);
      }
      for (let j = 0; j < seg; j++) { const a = first + j, b = a + 1, c = a + seg + 1, d = c + 1; if (back) this.tri(a, d, b).tri(a, c, d); else this.tri(a, b, d).tri(a, d, c); }
    }
    return this;
  }

  /**
   * A box `w` by `h` by `d` about the origin, its edges rounded by `r`. `net` (see `boxNet`) lays a printed sheet round it, or `scale`
   * lays a repeating picture on every side, that many times a unit. `swell(p)` moves its points, as card bows.
   */
  box(w, h, d, r = 0.002, { net = null, scale = 0, color = WHITE, swell = null, fine = 1, skip = [], turnGrain = false } = {}) {
    const H = [w / 2, h / 2, d / 2], R = Math.min(r, ...H), arc = this.n(3, 1), dir = (q) => { const inner = q.map((v, i) => Math.max(-H[i] + R, Math.min(H[i] - R, v))), n = unit(sub(q, inner)); return [inner.map((v, i) => v + n[i] * R), n]; };
    const steps = (half) => { const out = []; for (let i = arc; i > 0; i--) out.push(-half + R * (1 - Math.tan(i / arc * Math.PI / 4))); const inside = Math.max(1, this.n(fine, 1)); for (let i = 0; i <= inside; i++) out.push(lerp(-half + R, half - R, i / inside)); for (let i = 1; i <= arc; i++) out.push(half - R * (1 - Math.tan(i / arc * Math.PI / 4))); return out; };
    const sides = { front: [H[0], H[1], (a, b) => [a, b, H[2]]], back: [H[0], H[1], (a, b) => [-a, b, -H[2]]], right: [H[2], H[1], (a, b) => [H[0], b, -a]], left: [H[2], H[1], (a, b) => [-H[0], b, a]], top: [H[0], H[2], (a, b) => [a, H[1], -b]], bottom: [H[0], H[2], (a, b) => [a, -H[1], b]] };
    for (const [name, [A, B, fn]] of Object.entries(sides)) {
      if (skip.includes(name)) continue;
      const as = steps(A), bs = steps(B), first = this.position.length / 3, at = within(net?.uv[name] ?? null);
      for (const b of bs) for (const a of as) {
        let [p, n] = dir(fn(a, b));
        if (swell) { const e = 1e-3, move = (q) => swell(q, n), t = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), s = cross(n, t), o = move(p), x = sub(move(p.map((v, i) => v + t[i] * e)), o), y = sub(move(p.map((v, i) => v + s[i] * e)), o); p = o; n = unit(cross(x, y)); }
        const [u, v] = net ? at((a / A + 1) / 2, (b / B + 1) / 2) : scale ? (turnGrain ? [b * scale, a * scale] : [a * scale, b * scale]) : [(a / A + 1) / 2, (b / B + 1) / 2];
        this.vertex(p, n, u, v, typeof color === 'function' ? color(p, n, u, v) : color);
      }
      const nu = as.length - 1;
      for (let j = 0; j < bs.length - 1; j++) for (let i = 0; i < nu; i++) { const a = first + j * (nu + 1) + i, c = a + nu + 1; this.tri(a, a + 1, c + 1).tri(a, c + 1, c); }
    }
    return this;
  }

  /** A flat panel by its corners: bottom left, bottom right, top right, top left, as seen from outside. */
  panel(a, b, c, d, options = {}) {
    return this.sheet(options.nu ?? 1, options.nv ?? 1, (u, v) => [0, 1, 2].map((i) => lerp(lerp(a[i], b[i], u), lerp(d[i], c[i], u), v)), options);
  }

  /** Round and whole: `radius(direction, u, v)` is how far out it goes each way (a number, or [x, y, z] to scale by). */
  ball(radius, { round = 48, high = Math.round(round * 0.66), ...options } = {}) {
    const get = typeof radius === 'function' ? radius : () => radius;
    return this.sheet(this.n(round, 8), this.n(high, 5), (u, v) => {
      const a = (u * 2 - 1) * Math.PI, b = (v - 0.5) * Math.PI, d = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)], r = get(d, u, v);
      return Array.isArray(r) ? [d[0] * r[0], d[1] * r[1], d[2] * r[2]] : [d[0] * r, d[1] * r, d[2] * r];
    }, options);
  }

  /** Along `path` ([x, y, z]...), `radius` thick (a number, a list to go between, or `radius(t, angle)`), closed at its ends. */
  tube(path, radius, { round = 12, long = path.length * 3, smooth = true, ...options } = {}) {
    const last = path.length - 1, get = typeof radius === 'function' ? radius : Array.isArray(radius) ? (t) => { const x = t * (radius.length - 1), i = Math.min(radius.length - 2, Math.floor(x)); return lerp(radius[i], radius[i + 1], x - i); } : () => radius;
    const at = (t) => {
      const x = Math.min(1, Math.max(0, t)) * last, i = Math.min(last - 1, Math.floor(x)), f = x - i, p = (k) => path[Math.max(0, Math.min(last, k))];
      return [0, 1, 2].map((c) => { const [a, b, q, e] = [p(i - 1)[c], p(i)[c], p(i + 1)[c], p(i + 2)[c]]; return smooth ? 0.5 * (2 * b + (q - a) * f + (2 * a - 5 * b + 4 * q - e) * f * f + (3 * b - a - 3 * q + e) * f ** 3) : lerp(b, q, f); });
    };
    const steps = this.n(long, 2), frames = [];
    let up = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, dir = unit(sub(at(t + 0.002), at(t - 0.002)));
      up ??= Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
      const side = unit(cross(up, dir)); up = cross(dir, side); frames.push([at(t), side, up, dir]);
    }
    // Its ends are drawn in over the last little of it, so that they are round.
    const vs = [0, 0.3, 0.7, 1].flatMap((k) => (k < 1 ? [k] : [])), caps = [...vs.map((k) => [0, k]), ...frames.map((_, i) => [i, 1]), ...[...vs].reverse().map((k) => [steps, k])], pick = (v) => { const x = Math.min(1, Math.max(0, v)) * (caps.length - 1), i = Math.min(caps.length - 2, Math.floor(x)); return [caps[i], caps[i + 1], x - i]; };
    return this.sheet(this.n(round, 5), caps.length - 1, (u, v) => {
      const a = u * Math.PI * 2, put = ([i, k]) => { const [c, s, w, d] = frames[i], r = get(i / steps, a), q = r * Math.sqrt(1 - (1 - k) ** 2), out = (i ? 1 : -1) * r * (k - 1) * -0.6 * (k < 1 ? 1 : 0); return [0, 1, 2].map((x) => c[x] + (s[x] * Math.cos(a) + w[x] * Math.sin(a)) * q + d[x] * out); }, [p, q, f] = pick(v), x = put(p), y = put(q);
      return x.map((c, i) => lerp(c, y[i], f));
    }, options);
  }

  /** The same shape as `bake` gives: arrays, and triangles by material. */
  finish() {
    const count = this.position.length / 3, index = new (count > 65535 ? Uint32Array : Uint16Array)(this.buckets.reduce((s, b) => s + b.length, 0)), groups = [], color = Float32Array.from(this.color);
    let start = 0;
    this.buckets.forEach((b, materialIndex) => { if (!b.length) return; index.set(b, start); groups.push({ start, count: b.length, materialIndex }); start += b.length; });
    if (this.ground) for (let i = 0; i < count; i++) { const k = 1 - this.ground * Math.max(0, 1 - this.position[i * 3 + 1] / 0.014) ** 2; for (let c = 0; c < 3; c++) color[i * 3 + c] *= k; }
    const skinWeight = new Float32Array(count * 4); for (let i = 0; i < count; i++) skinWeight[i * 4] = 1;
    return { position: Float32Array.from(this.position), normal: Float32Array.from(this.normal), color, uv: Float32Array.from(this.uv), skinIndex: new Uint8Array(count * 4), skinWeight, index, groups, count };
  }
}

/** The sheet a box `w` by `h` by `d` is folded from: where each side is on it (`uv`), and its size in units. */
export function boxNet(w, h, d) {
  const W = 2 * (w + d), T = h + 2 * d, at = { front: [0, d, w, h], right: [w, d, d, h], back: [w + d, d, w, h], left: [2 * w + d, d, d, h], top: [0, d + h, w, d], bottom: [0, 0, w, d] };
  return { size: [W, T], at, uv: Object.fromEntries(Object.entries(at).map(([k, [x, y, a, b]]) => [k, [x / W, y / T, (x + a) / W, (y + b) / T]])) };
}
