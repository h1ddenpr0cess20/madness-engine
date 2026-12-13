import { bodyLevel } from './basemesh.js';
import { BONES } from './data/base.js';
import { zoneOf } from './body.js';
import { Part } from './kit.js';

/**
 * A garment made from the body's own skin: the part of the skin it covers,
 * cut out along a clean line, lifted off the body and hung as cloth hangs.
 *
 * Because every point of it is a point of the skin moved outward, it has the
 * skin's own bone weights, so however he moves it moves as the skin under it
 * does: it never tears at a seam, and the skin never comes through it. Its
 * UVs are the skin's, so it is painted, as the skin is, by where each texel
 * is on the body.
 *
 * `spec`:
 * - `level`: the body's level of detail to cut from (0 or 1).
 * - `field(p, zone)`: how far inside the garment's outline the skin at `p`
 *   (zone { zone, y, d, x }) is, in meters; ≤ 0 outside, and -1 where it
 *   never goes (the hands, say). The cut follows where it is 0.
 * - `ease(p, zone)`: how far off the skin the cloth sits.
 * - `drape(p, q, zone, weights)`: where the cloth at `q` (lifted off skin point `p`, whose bone weights are `weights`, by name)
 *   hangs instead, if it hangs loose (across a hollow, off the chest); or `q`.
 * - `folds(p, zone)`: a little more off the skin, for creases.
 * - `edge(p, zone)`: the turned edge at a cut there: { thick, turn } (the
 *   cloth's doubled thickness, and how far the turn-up goes inside), or null
 *   for none (where the garment carries on in a piece of its own).
 * - `smooth`: passes of smoothing over how far the cloth stands off the skin.
 * - `under`: for a garment worn over others, how far off the skin the
 *   garments under it already stand, by skin vertex (see `part.lift`); it
 *   keeps `gap` beyond them, bridging their edges (a sleeve's end, a hem)
 *   over `bridge` rings of the skin rather than stepping down at them.
 * - `thick`: the cloth's own thickness, for what is worn over it.
 * - `shade`: how much of the skin's shading in its creases the cloth keeps
 *   (1 all of it, as cloth lying on them does; less for one standing off).
 * - `settle(q, p, zone)`: after each stiff pass, where cloth at `q` goes back to
 *   (onto a shape it is stretched over), so smoothing slides it along that.
 * - `line(q, p, zone)`: for a vertex of the cut at `q` (from skin point `p`),
 *   where on its true line it belongs (a straight front edge), or null.
 * - `stiff`: passes of smoothing over the cloth's shape itself, for a stiff
 *   one (leather) that rounds over the body's forms instead of showing them.
 * - `clip`: cut along the outline itself (clipCut), for one that runs across
 *   the skin's rows (a tank's armholes and straps); else by whole quads of
 *   the skin (snapCut), cleanest for one that runs along them (a hem).
 *
 * The part it returns carries `lift`: how far off the skin its outside is,
 * by skin vertex (0 where it does not go), for the garments over it.
 */
export function skinShell(name, material, spec) {
  const { level = 1, field, ease, drape = (p, q) => q, folds = () => 0, edge = () => ({ thick: 0.003, turn: 0.015 }), smooth: passes = 4 } = spec;
  const { under = null, gap = 0.003, bridge = 8, thick: cloth = 0.0015, stiff = 0, shade = 1 } = spec;
  // The skin's shading in its creases, carried onto the cloth only as far as the cloth follows them.
  const tintOf = (o) => 1 - shade * (1 - (0.45 + 0.55 * Math.pow(o, 0.6)));
  const mesh = bodyLevel(level);
  const { pos, uv, faces, uvFaces, weights, occ } = mesh;
  const V = pos.length / 3;
  const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];

  // The skin's normals and zones.
  const n = new Float32Array(pos.length);
  for (let f = 0; f < faces.length; f += 4) {
    const [a, b, c, d] = [faces[f], faces[f + 1], faces[f + 2], faces[f + 3]];
    const e1 = [pos[c * 3] - pos[a * 3], pos[c * 3 + 1] - pos[a * 3 + 1], pos[c * 3 + 2] - pos[a * 3 + 2]];
    const e2 = [pos[d * 3] - pos[b * 3], pos[d * 3 + 1] - pos[b * 3 + 1], pos[d * 3 + 2] - pos[b * 3 + 2]];
    const q = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const v of [a, b, c, d]) { n[v * 3] += q[0]; n[v * 3 + 1] += q[1]; n[v * 3 + 2] += q[2]; }
  }
  for (let i = 0; i < V; i++) {
    const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1;
    n[i * 3] /= l; n[i * 3 + 1] /= l; n[i * 3 + 2] /= l;
  }
  const N = (i) => [n[i * 3], n[i * 3 + 1], n[i * 3 + 2]];
  const zone = Array.from({ length: V }, (_, i) => zoneOf(weights[i], P(i)));
  const F = new Float32Array(V);
  for (let i = 0; i < V; i++) F[i] = Object.keys(weights[i]).length ? field(P(i), zone[i]) : -1;

  // The points it is made of (`nodes`: each a vertex of the skin, or a point on one of its edges) and its
  // pieces (each a ring of corners { i (its node), uv, key (its UV's) }, the way round the skin's quad goes).
  const { nodes, pieces } = (spec.clip ? clipCut : snapCut)({ faces, uvFaces, uv, weights, occ, F, P, N, zone, under });

  // A vertex's weights by bone name.
  const named = (w) => {
    const out = {};
    for (const [b, x] of Object.entries(w)) if (x >= 0.01) out[BONES[b]] = (out[BONES[b]] ?? 0) + x;
    return out;
  };
  // Each point it uses: lifted off the skin, hung, and smoothed.
  const B = nodes;
  const lifted = B.map((b) => {
    const e = ease(b.p, b.zone);
    const q = [b.p[0] + b.n[0] * e, b.p[1] + b.n[1] * e, b.p[2] + b.n[2] * e];
    return drape(b.p, q, b.zone, named(b.w));
  });
  // How far each stands off the skin, smoothed over its neighbors, never less than its ease.
  const nbr = B.map(() => new Set());
  for (const ring of pieces) {
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k].i, b = ring[(k + 1) % ring.length].i;
      nbr[a].add(b); nbr[b].add(a);
    }
  }
  let off = lifted.map((q, i) => [q[0] - B[i].p[0], q[1] - B[i].p[1], q[2] - B[i].p[2]]);
  for (let pass = 0; pass < passes; pass++) {
    off = off.map((o, i) => {
      const list = [...nbr[i]];
      const avg = [0, 0, 0];
      for (const j of list) for (let a = 0; a < 3; a++) avg[a] += off[j][a] / list.length;
      return list.length ? [0, 1, 2].map((a) => o[a] * 0.4 + avg[a] * 0.6) : o;
    });
  }
  // How near the skin each may come: its ease, and beyond whatever is worn under it, that floor
  // spread out over its neighbors (never lowered), so over an edge underneath it slopes down gently.
  let floor = B.map((b) => {
    const want = ease(b.p, b.zone) + folds(b.p, b.zone);
    return under && b.under > 0 ? Math.max(want, b.under + gap) : want;
  });
  if (under) {
    const own = floor.slice();
    for (let pass = 0; pass < bridge; pass++) {
      floor = floor.map((f, i) => {
        let s = 0, c = 0;
        for (const j of nbr[i]) { s += floor[j]; c++; }
        return c ? Math.max(own[i], f * 0.3 + (s / c) * 0.7) : f;
      });
    }
  }
  const at = B.map((b, i) => {
    const o = off[i];
    // Never closer to the skin than that, along the skin's normal.
    const along = o[0] * b.n[0] + o[1] * b.n[1] + o[2] * b.n[2];
    const k = Math.max(0, floor[i] - along);
    return [b.p[0] + o[0] + b.n[0] * k, b.p[1] + o[1] + b.n[1] * k, b.p[2] + o[2] + b.n[2] * k];
  });

  // A stiff cloth's shape smoothed, never coming closer to the skin than its floor.
  for (let pass = 0; pass < stiff; pass++) {
    const next = at.map((q, i) => {
      let x = 0, y = 0, z = 0, c = 0;
      for (const j of nbr[i]) { x += at[j][0]; y += at[j][1]; z += at[j][2]; c++; }
      return c ? [q[0] * 0.5 + (x / c) * 0.5, q[1] * 0.5 + (y / c) * 0.5, q[2] * 0.5 + (z / c) * 0.5] : q;
    });
    for (let i = 0; i < at.length; i++) {
      const b = B[i];
      let q = next[i];
      // Put back onto whatever shape the garment hangs on there (a sock's toe box), so it slides over it.
      if (spec.settle) q = spec.settle(q, b.p, b.zone);
      const k = Math.max(0, floor[i] - ((q[0] - b.p[0]) * b.n[0] + (q[1] - b.p[1]) * b.n[1] + (q[2] - b.p[2]) * b.n[2]));
      at[i] = [q[0] + b.n[0] * k, q[1] + b.n[1] * k, q[2] + b.n[2] * k];
    }
  }

  // The cut: the sides of the pieces no other piece shares.
  const sides = new Map();
  for (const ring of pieces) {
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length];
      const key = a.i < b.i ? `${a.i},${b.i}` : `${b.i},${a.i}`;
      const e = sides.get(key);
      if (e) e.count++;
      else sides.set(key, { a: a.i, b: b.i, ua: a, ub: b, count: 1 });
    }
  }
  const cut = [...sides.values()].filter((e) => e.count === 1);
  const along = new Map();
  for (const { a, b } of cut) {
    if (!along.has(a)) along.set(a, []);
    if (!along.has(b)) along.set(b, []);
    along.get(a).push(b); along.get(b).push(a);
  }
  // The cut made fair: each point on it eased toward the middle of its two neighbors along it.
  for (let pass = 0; pass < 16; pass++) {
    const next = new Map();
    for (const [i, list] of along) {
      if (list.length !== 2) continue;
      const a = at[list[0]], b = at[list[1]];
      next.set(i, [0, 1, 2].map((k) => at[i][k] * 0.5 + (a[k] + b[k]) * 0.25));
    }
    for (const [i, p] of next) at[i] = p;
  }
  // Where the garment says an edge must run true (`line`), its cut put on that line, and the rings of cloth
  // next to it eased in after it, so the edge is straight and what is beside it smooth.
  if (spec.line) {
    const fixed = new Map();
    for (const i of along.keys()) {
      const q = spec.line(at[i], B[i].p, B[i].zone);
      if (q) fixed.set(i, q);
    }
    for (const [i, q] of fixed) at[i] = q;
    // Rings of neighbors out from it, each relaxed toward the average of its own, the edge held.
    let ring = new Set(fixed.keys());
    const near = new Map();
    for (let r = 1; r <= 3; r++) {
      const next = new Set();
      for (const i of ring) for (const j of nbr[i]) if (!fixed.has(j) && !near.has(j)) { near.set(j, r); next.add(j); }
      ring = next;
    }
    for (let pass = 0; pass < 8; pass++) {
      const moved = new Map();
      for (const [i, r] of near) {
        let x = 0, y = 0, z = 0, c = 0;
        for (const j of nbr[i]) { x += at[j][0]; y += at[j][1]; z += at[j][2]; c++; }
        const k = 0.6 / r;
        moved.set(i, [at[i][0] + (x / c - at[i][0]) * k, at[i][1] + (y / c - at[i][1]) * k, at[i][2] + (z / c - at[i][2]) * k]);
      }
      for (const [i, q] of moved) at[i] = q;
    }
  }

  // Shape the finished fabric after relaxing the cut, before computing the
  // turned edge and the stand-off used by the next layer.
  if (spec.finish) {
    for (let i = 0; i < at.length; i++) at[i] = spec.finish(at[i], B[i].p, B[i].zone, along.has(i));
  }

  // Ease sharp changes of curvature where a layer bridges two body
  // surfaces. Preserve the outline and keep the relaxation local.
  if (spec.relax) {
    const free = [];
    B.forEach((b, i) => {
      const k = spec.relax(b.p);
      if (k > 0 && !along.has(i) && nbr[i].size) free.push({ i, k, near: [...nbr[i]] });
    });
    for (let pass = 0; pass < 10; pass++) {
      const next = free.map(({ i, k, near }) => {
        const q = at[i].map((v) => v * (1 - k));
        for (const j of near) for (let a = 0; a < 3; a++) q[a] += at[j][a] * k / near.length;
        return q;
      });
      free.forEach(({ i }, j) => { at[i] = next[j]; });
    }
  }

  // A sleeve spans the armpit rather than following the skin crease.
  // Average joint influences on the connected pattern before duplicating
  // UV seams. Keep cut edges fixed, including the neckline and cuffs.
  if (spec.sleeves) {
    const blend = [];
    B.forEach(({ p }, i) => {
      const x = Math.abs(p[0]), y = p[1];
      const k = Math.min(1, (x - 0.09) / 0.045, (0.31 - x) / 0.05, (y - 1.17) / 0.08, (1.54 - y) / 0.06);
      if (k > 0 && !along.has(i) && nbr[i].size) blend.push({ i, k: 0.7 * k });
    });
    for (let pass = 0; pass < (level ? 12 : 4); pass++) {
      const next = blend.map(({ i, k }) => {
        const w = {};
        for (const b in B[i].w) w[b] = B[i].w[b] * (1 - k);
        const share = k / nbr[i].size;
        for (const j of nbr[i]) for (const b in B[j].w) w[b] = (w[b] ?? 0) + B[j].w[b] * share;
        return w;
      });
      blend.forEach(({ i }, j) => { B[i].w = next[j]; });
    }
  }

  // The part: one vertex for each point and UV it uses.
  const part = new Part(name, material);
  part.sleeves = !!spec.sleeves;
  const ids = new Map();
  const corner = (c) => {
    const key = `${c.i}|${c.key}`;
    let id = ids.get(key);
    if (id === undefined) {
      const b = B[c.i];
      id = part.vertex(at[c.i], c.uv, named(b.w), tintOf(b.occ), null, b.zone);
      ids.set(key, id);
    }
    return id;
  };
  const dist = (i, j) => Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2]);
  for (const ring of pieces) {
    const q = ring.map(corner), n = ring.length;
    if (n === 4) {
      // A quad across its shorter diagonal.
      if (dist(ring[0].i, ring[2].i) <= dist(ring[1].i, ring[3].i)) part.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      else part.idx.push(q[0], q[1], q[3], q[1], q[2], q[3]);
      continue;
    }
    // Otherwise a fan from the corner whose triangles are least thin (the longest side's opposite, as near as matters).
    let from = 0, best = Infinity;
    for (let s = 0; s < n; s++) {
      let worst = 0;
      for (let k = 1; k < n - 1; k++) {
        const a = ring[s].i, b = ring[(s + k) % n].i, c = ring[(s + k + 1) % n].i;
        const ab = dist(a, b), bc = dist(b, c), ca = dist(c, a), h = (ab + bc + ca) / 2;
        const area = Math.sqrt(Math.max(0, h * (h - ab) * (h - bc) * (h - ca)));
        worst = Math.max(worst, (ab * ab + bc * bc + ca * ca) / (area + 1e-12));
      }
      if (worst < best) { best = worst; from = s; }
    }
    for (let k = 1; k < n - 1; k++) part.idx.push(q[from], q[(from + k) % n], q[(from + k + 1) % n]);
  }

  // The cut's edges, turned under: out over a rounded lip, back along the inside.
  // Every corner of every piece round each point.
  const round = B.map(() => new Set());
  for (const ring of pieces) for (const a of ring) for (const b of ring) if (a.i !== b.i) round[a.i].add(b.i);
  const inward = new Map(); // i → the way into the garment along its surface: square to the cut and the skin, toward the garment
  for (const [i, list] of along) {
    const nn = B[i].n;
    // Up the outline's slope (deeper into the garment), flat along the skin.
    const c = [0, 0, 0];
    const depth = (j) => Math.max(0, B[j].depth);
    for (const j of round[i]) {
      const dF = depth(j) - depth(i);
      for (let k = 0; k < 3; k++) c[k] += (at[j][k] - at[i][k]) * dF;
    }
    // Along the cloth (which may hang off the skin at a slant), square to the cut where it runs plainly.
    // Kept in the cloth's surface (off the skin's normal there): where the points round it say little about
    // which way is in, what is left of the slope can tip out along the normal, and the turned strip laid
    // along it would then stand straight out of the cloth instead of lying folded under it.
    const cn = c[0] * nn[0] + c[1] * nn[1] + c[2] * nn[2];
    let r = [c[0] - nn[0] * cn, c[1] - nn[1] * cn, c[2] - nn[2] * cn];
    let t = null;
    if (list.length === 2) {
      const a = at[list[0]], b = at[list[1]];
      t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const tt = t[0] * t[0] + t[1] * t[1] + t[2] * t[2] || 1, rt = (r[0] * t[0] + r[1] * t[1] + r[2] * t[2]) / tt;
      r = [r[0] - t[0] * rt, r[1] - t[1] * rt, r[2] - t[2] * rt];
    }
    const l = Math.hypot(...r);
    if (l < 1e-9) { inward.set(i, { into: [0, 0, 0], out: nn }); continue; }
    r = r.map((x) => x / l);
    // The cloth's own outward normal there: square to it and the cut, the same way out as the skin's.
    let o = t ? [t[1] * r[2] - t[2] * r[1], t[2] * r[0] - t[0] * r[2], t[0] * r[1] - t[1] * r[0]] : nn.slice();
    const on = o[0] * r[0] + o[1] * r[1] + o[2] * r[2];
    o = [o[0] - r[0] * on, o[1] - r[1] * on, o[2] - r[2] * on];
    if (o[0] * nn[0] + o[1] * nn[1] + o[2] * nn[2] < 0) o = o.map((x) => -x);
    const ol = Math.hypot(...o) || 1;
    inward.set(i, { into: r, out: o.map((x) => x / ol) });
  }
  const rim = new Map(); // `${i}|${uv key}` → [lip, under, turned]
  const rimOf = (c) => {
    const key = `${c.i}|${c.key}`;
    if (rim.has(key)) return rim.get(key);
    const i = c.i, p = at[i], { into, out: nn } = inward.get(i), b = B[i];
    const { thick, turn } = edge(b.p, b.zone);
    const w = named(b.w), u = c.uv;
    const tint = tintOf(b.occ);
    const pt = (o, d) => [p[0] - into[0] * o - nn[0] * d, p[1] - into[1] * o - nn[1] * d, p[2] - into[2] * o - nn[2] * d];
    const ids3 = [
      part.vertex(pt(thick * 0.45, thick * 0.35), u, w, tint * 0.95, null, b.zone),
      part.vertex(pt(0, thick), u, w, tint * 0.6, null, b.zone),
      // Not far up, and well behind, so it never meets the cloth where the cloth curves.
      part.vertex(pt(-Math.min(turn, 0.009), thick * 1.6), u, w, tint * 0.5, null, b.zone),
    ];
    rim.set(key, ids3);
    return ids3;
  };
  for (const e of cut) {
    // Where the garment wants no turned edge (it carries on in another piece), the cut is left open.
    if (!edge(B[e.a].p, B[e.a].zone) || !edge(B[e.b].p, B[e.b].zone)) continue;
    // The piece runs a → b; the strip runs back b → a beyond it.
    const A0 = corner(e.ua), B0 = corner(e.ub);
    const ra = rimOf(e.ua), rb = rimOf(e.ub);
    const rows = [[A0, B0], [ra[0], rb[0]], [ra[1], rb[1]], [ra[2], rb[2]]];
    for (let r = 0; r < 3; r++) {
      const [a0, b0] = rows[r], [a1, b1] = rows[r + 1];
      part.idx.push(b0, a0, a1, b0, a1, b1);
    }
  }
  // How far off the skin its outside is, by skin vertex, for what is worn over it: where the cut
  // crosses an edge, the skin vertex beyond it is counted as under the cloth too, as far out.
  const lift = new Float32Array(V);
  B.forEach((b, i) => {
    const q = at[i];
    const out = Math.max(0.0005, (q[0] - b.p[0]) * b.n[0] + (q[1] - b.p[1]) * b.n[1] + (q[2] - b.p[2]) * b.n[2] + cloth);
    const v = b.from ? b.from[1] : b.v;
    lift[v] = Math.max(lift[v], out);
  });
  part.lift = lift;
  return part;
}

/** A point of the skin, as a node of a garment's cut. */
function vertexNode(v, { weights, occ, F, P, N, zone, under }, depth = F[v]) {
  return { p: P(v), n: N(v), w: weights[v], occ: occ[v], zone: zone[v], depth, v, under: under ? under[v] : 0 };
}

/**
 * The cut by whole quads of the skin: any with a corner inside kept, and each corner outside drawn in to the
 * outline along the one edge it crosses most squarely. Where the outline runs along the skin's own rows (a
 * hem, a cuff, a waist) it is as clean as a cut gets, and the quads stay quads.
 */
function snapCut(skin) {
  const { faces, uvFaces, uv, weights, occ, F, P, N } = skin;
  const kept = [];
  for (let f = 0; f < faces.length; f += 4) {
    const q = [faces[f], faces[f + 1], faces[f + 2], faces[f + 3]];
    if (q.some((v) => F[v] > 0.002) && q.every((v) => F[v] > -0.5)) kept.push(f);
  }
  const snap = new Map(); // v → { u, t }
  for (const f of kept) {
    for (let k = 0; k < 4; k++) {
      const v = faces[f + k];
      if (F[v] > 0) continue;
      for (const u of [faces[f + ((k + 1) % 4)], faces[f + ((k + 3) % 4)], faces[f + ((k + 2) % 4)]]) {
        if (F[u] <= 0) continue;
        const a = P(v), b = P(u);
        const slope = (F[u] - F[v]) / (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1);
        const s = snap.get(v);
        if (!s || slope > s.slope) snap.set(v, { u, t: F[v] / (F[v] - F[u]), slope });
      }
    }
  }
  const nodes = [], nodeOf = new Map();
  const node = (v) => {
    let i = nodeOf.get(v);
    if (i !== undefined) return i;
    const s = snap.get(v), n = vertexNode(v, skin, s ? 0 : F[v]);
    if (s) {
      const { u, t } = s;
      const a = P(v), b = P(u), na = N(v), nb = N(u);
      const nn = [0, 1, 2].map((k) => na[k] + (nb[k] - na[k]) * t), l = Math.hypot(...nn) || 1;
      const w = {};
      for (const [bone, x] of Object.entries(weights[v])) w[bone] = (w[bone] ?? 0) + x * (1 - t);
      for (const [bone, x] of Object.entries(weights[u])) w[bone] = (w[bone] ?? 0) + x * t;
      Object.assign(n, { p: [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t), n: nn.map((x) => x / l), w, occ: occ[v] + (occ[u] - occ[v]) * t });
    }
    nodeOf.set(v, nodes.length);
    nodes.push(n);
    return nodes.length - 1;
  };
  const pieces = kept.map((f) => [0, 1, 2, 3].map((k) => {
    const t = uvFaces[f + k];
    return { i: node(faces[f + k]), uv: [uv[t * 2], uv[t * 2 + 1]], key: `${t}` };
  }));
  return { nodes, pieces };
}

/**
 * The cut along the outline itself: each quad of the skin with a corner inside clipped where the outline
 * crosses it (marching squares), its corners inside kept and a point on the line where it crosses an edge,
 * shared by the two quads either side, so the garment is one piece. For an outline that runs across the
 * skin's rows (a tank's armholes and straps, a bra's, briefs' legs) the edge is true, not stepped.
 */
function clipCut(skin) {
  const { faces, uvFaces, uv, weights, occ, F, P, N, zone, under } = skin;
  // A vertex the outline passes within a hair's breadth of (a tenth of an edge) is put on it: the cut
  // runs through that vertex instead of leaving a sliver beside it.
  const on = new Set();
  for (let f = 0; f < faces.length; f += 4) {
    for (let k = 0; k < 4; k++) {
      const a = faces[f + k], b = faces[f + ((k + 1) % 4)];
      if ((F[a] > 0) === (F[b] > 0)) continue;
      const [vin, vout] = F[a] > 0 ? [a, b] : [b, a], t = F[vin] / (F[vin] - F[vout]);
      if (t < 0.1) on.add(vin);
      else if (t > 0.9) on.add(vout);
    }
  }
  const inside = (v) => F[v] > 0 || on.has(v);
  const crosses = (a, b) => !on.has(a) && !on.has(b) && (F[a] > 0) !== (F[b] > 0);
  const nodes = [], nodeOf = new Map();
  const atVertex = (v) => {
    let i = nodeOf.get(v);
    if (i === undefined) {
      i = nodes.length;
      nodes.push(vertexNode(v, skin, on.has(v) ? 0 : F[v]));
      nodeOf.set(v, i);
    }
    return i;
  };
  const onEdge = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let i = nodeOf.get(key);
    if (i === undefined) {
      const [vin, vout] = F[a] > 0 ? [a, b] : [b, a];
      const t = F[vin] / (F[vin] - F[vout]);
      const pa = P(vin), pb = P(vout), na = N(vin), nb = N(vout);
      const nn = [0, 1, 2].map((k) => na[k] + (nb[k] - na[k]) * t), l = Math.hypot(...nn) || 1;
      const w = {};
      for (const [bone, x] of Object.entries(weights[vin])) w[bone] = (w[bone] ?? 0) + x * (1 - t);
      for (const [bone, x] of Object.entries(weights[vout])) w[bone] = (w[bone] ?? 0) + x * t;
      const p = [0, 1, 2].map((k) => pa[k] + (pb[k] - pa[k]) * t);
      const zz = zoneOf(w, p);
      i = nodes.length;
      nodes.push({
        p, n: nn.map((x) => x / l), w, occ: occ[vin] + (occ[vout] - occ[vin]) * t,
        // Its zone the inside corner's (the outline was drawn there), measured where it is.
        zone: zz.zone === zone[vin].zone ? zz : { ...zz, zone: zone[vin].zone },
        depth: 0, from: [vin, vout, t],
        under: under ? under[vin] + (under[vout] - under[vin]) * t : 0,
      });
      nodeOf.set(key, i);
    }
    return i;
  };
  const UV = (t) => [uv[t * 2], uv[t * 2 + 1]];
  const pieces = [];
  for (let f = 0; f < faces.length; f += 4) {
    const q = [faces[f], faces[f + 1], faces[f + 2], faces[f + 3]];
    if (!q.some(inside) || q.some((v) => F[v] <= -0.5)) continue;
    const ring = [];
    for (let k = 0; k < 4; k++) {
      const a = q[k], b = q[(k + 1) % 4], ta = uvFaces[f + k], tb = uvFaces[f + ((k + 1) % 4)];
      if (inside(a)) ring.push({ i: atVertex(a), uv: UV(ta), key: `${ta}` });
      if (crosses(a, b)) {
        const i = onEdge(a, b), [vin, , t] = nodes[i].from;
        const [ti, to] = vin === a ? [ta, tb] : [tb, ta], ui = UV(ti), uo = UV(to);
        ring.push({ i, uv: [ui[0] + (uo[0] - ui[0]) * t, ui[1] + (uo[1] - ui[1]) * t], key: `${ti}>${to}` });
      }
    }
    // (A quad that only touches the line at a corner has nothing in it.)
    if (ring.length >= 3) pieces.push(ring);
  }
  return { nodes, pieces };
}
