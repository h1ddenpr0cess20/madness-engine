import { add, clamp, cross, dot, scaled, sub, unit } from './hand.js';

/** The strap: two inches wide, two and a half millimeters thick, narrowing to a leather tab at each end. */
const HALF = 0.0254, THICK = 0.0025, OFF = 0.0025, TAB = 0.075, PARTS = 88;
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** The convex hull of 2D `points`, counterclockwise. */
function hull(points) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1) {
        const a = out[out.length - 2], b = out[out.length - 1];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(points), ...half(points.slice().reverse())];
}

/**
 * A band pulled taut round whoever wears it. Cut by the plane through its two ends and the shoulder it hangs from, his trunk
 * is a closed line, and what a band in that plane lies along is the convex hull of it: so that is what is worked out, at both
 * edges of the band and its middle, from his skin and clothes as they are posed.
 */
export function createStrap(GFX) {
  // Eight points to a section: its two faces and its two edges, each with normals of its own.
  const count = (PARTS + 1) * 8, geometry = new GFX.BufferGeometry();
  const position = new GFX.BufferAttribute(new Float32Array(count * 3), 3), normal = new GFX.BufferAttribute(new Float32Array(count * 3), 3), color = new GFX.BufferAttribute(new Float32Array(count * 3).fill(1), 3);
  const index = [];
  for (let i = 0; i < PARTS; i++) for (let f = 0; f < 4; f++) { const a = i * 8 + f * 2, b = a + 1, c = a + 8, d = c + 1; index.push(a, b, d, a, d, c); }
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', color);
  geometry.setIndex(index);
  geometry.boundingSphere = new GFX.Sphere(new GFX.Vector3(0, 1, 0), 3);
  const material = new GFX.MeshPhysicalMaterial({ name: 'guitar strap', roughness: 0.62, metalness: 0, vertexColors: true, clearcoat: 0.12, clearcoatRoughness: 0.5 });
  const mesh = new GFX.Mesh(geometry, material);
  mesh.name = 'guitar strap';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  /** The band's line in the plane `shift` along `n` from the ends' own, resampled evenly: `PARTS + 1` points, and how long it is. */
  function line({ points: P, edges, from }, n, along, rise, shift, reach) {
    const base = dot(from.at, n) + shift, cut = [[0, 0], [reach, 0]];
    for (let e = 0; e < edges.length; e += 2) {
      const a = edges[e] * 3, b = edges[e + 1] * 3;
      const da = P[a] * n[0] + P[a + 1] * n[1] + P[a + 2] * n[2] - base, db = P[b] * n[0] + P[b + 1] * n[1] + P[b + 2] * n[2] - base;
      if ((da < 0) === (db < 0)) continue;
      const t = da / (da - db), q = [0, 1, 2].map((k) => P[a + k] + (P[b + k] - P[a + k]) * t - from.at[k]);
      const v = dot(q, rise);
      if (v > 0) cut.push([dot(q, along), v]);
    }
    const ring = hull(cut), start = ring.findIndex((p) => p[0] === 0 && p[1] === 0);
    // From one end round over the shoulder to the other: the long way, not straight across.
    const path = [...ring.slice(start), ...ring.slice(0, start)];
    if (path.length > 2 && path[1][0] === reach && path[1][1] === 0) path.push(path.shift()), path.reverse();
    const stop = path.findIndex((p) => p[0] === reach && p[1] === 0);
    path.length = stop + 1;
    const run = [0];
    for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const length = run[run.length - 1], out = [];
    for (let i = 0, k = 0; i <= PARTS; i++) {
      const s = (i / PARTS) * length;
      while (k < path.length - 2 && run[k + 1] < s) k++;
      const t = clamp((s - run[k]) / (run[k + 1] - run[k] || 1));
      out.push([path[k][0] + (path[k + 1][0] - path[k][0]) * t, path[k][1] + (path[k + 1][1] - path[k][1]) * t]);
    }
    // Leather does not kink where it turns over an edge.
    for (let pass = 0; pass < 3; pass++) for (let i = 1, was = out[0]; i < PARTS; i++) { const p = out[i]; out[i] = [(was[0] + 2 * p[0] + out[i + 1][0]) / 4, (was[1] + 2 * p[1] + out[i + 1][1]) / 4]; was = p; }
    return { length, at: out.map(([u, v]) => add(add(from.at, scaled(n, shift)), add(scaled(along, u), scaled(rise, v)))) };
  }

  function lay(o) {
    const span = sub(o.to.at, o.from.at), reach = Math.hypot(...span), along = scaled(span, 1 / reach), up = sub(o.over, o.from.at);
    const rise = unit(sub(up, scaled(along, dot(up, along)))), n = cross(along, rise);
    const mid = line(o, n, along, rise, 0, reach), a = line(o, n, along, rise, HALF, reach), b = line(o, n, along, rise, -HALF, reach);
    const between = [0.5, -0.5].map((k) => line(o, n, along, rise, HALF * k, reach));
    const P = position.array, N = normal.array, C = color.array, ground = add(add(o.from.at, scaled(along, reach / 2)), scaled(rise, 0.1));
    for (let i = 0; i <= PARTS; i++) {
      const s = (i / PARTS) * mid.length, left = Math.min(s, mid.length - s), end = s < mid.length / 2 ? o.from : o.to;
      const dir = unit(sub(mid.at[Math.min(PARTS, i + 1)], mid.at[Math.max(0, i - 1)]));
      let half = sub(a.at[i], b.at[i]);
      half = sub(half, scaled(dir, dot(half, dir)));
      const c = mid.at[i];
      // At its ends it lies flat on the shoulder of the button it is hung on, and is cut narrow.
      let flat = unit(cross(dir, end.dir));
      if (dot(flat, half) < 0) flat = scaled(flat, -1);
      const width = HALF * (0.4 + 0.6 * smooth((left - 0.03) / 0.09)) * Math.sqrt(clamp((left + 0.0012) / 0.011)), twist = smooth((left - 0.025) / 0.13);
      half = scaled(unit(add(scaled(unit(half), twist), scaled(flat, 1 - twist))), width);
      let out = unit(cross(half, dir));
      if (dot(out, sub(c, ground)) < 0) out = scaled(out, -1);
      // Too stiff to cup: it lies flat across whatever stands highest under it, and bridges what is hollow.
      const above = (q, k) => dot(sub(q.at[i], add(c, scaled(half, k))), out);
      const bridge = Math.max(0, above(a, 1), above(b, -1), above(between[0], 0.5), above(between[1], -0.5)) * smooth((left - 0.03) / 0.1);
      const lift = scaled(out, OFF * smooth(left / 0.06) + bridge), top = scaled(out, THICK), side = unit(half), at = add(c, lift);
      const right = dot(cross(side, dir), out) > 0;
      const l = add(at, half), r = sub(at, half), lt = add(l, top), rt = add(r, top);
      const sections = right ? [[rt, lt, out], [l, r, scaled(out, -1)], [lt, l, side], [r, rt, scaled(side, -1)]] : [[lt, rt, out], [r, l, scaled(out, -1)], [rt, r, scaled(side, -1)], [l, lt, side]];
      const shade = 0.42 + 0.58 * smooth((left - TAB) / 0.004);
      sections.forEach(([p, q, m], f) => {
        const k = (i * 8 + f * 2) * 3;
        P.set(p, k); P.set(q, k + 3); N.set(m, k); N.set(m, k + 3);
        C.fill(shade, k, k + 6);
      });
    }
    position.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
    material.color.set(o.color);
  }
  return { mesh, lay, dispose() { geometry.dispose(); material.dispose(); } };
}
