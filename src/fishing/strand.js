/** Fishing line: a strand through any points, never drawn thinner than a pixel or so however far off it is. */

/**
 * A strand of `points` points: `lay(list, eye)` lays it through them (world or local meters, as its parent has it). Its
 * radius is `radius` near, and no less than `fine` of the distance to `eye`, so that it does not break up far away.
 */
export function createStrand(GFX, material, { points = 32, radius = 0.0003, fine = 0.0006 } = {}) {
  const around = 4, position = new Float32Array(points * around * 3), normal = new Float32Array(points * around * 3), index = [];
  for (let i = 0; i < points - 1; i++) for (let j = 0; j < around; j++) {
    const a = i * around + j, b = i * around + ((j + 1) % around);
    index.push(a, b, b + around, a, b + around, a + around);
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(position, 3));
  g.setAttribute('normal', new GFX.BufferAttribute(normal, 3));
  g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(points * around * 2), 2));
  g.setIndex(new GFX.BufferAttribute(Uint16Array.from(index), 1));
  const mesh = new GFX.Mesh(g, material);
  mesh.name = 'line';
  mesh.frustumCulled = false;
  const at = (list, i) => list[Math.min(list.length - 1, i)];
  return {
    mesh,
    lay(list, eye = null) {
      for (let i = 0; i < points; i++) {
        // (Fewer given than it has: the rest lie on the last. More: it goes through them evenly.)
        const k = list.length > points ? Math.round((i / (points - 1)) * (list.length - 1)) : i;
        const p = at(list, k), a = at(list, Math.max(0, k - 1)), b = at(list, k + 1);
        let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
        const l = Math.hypot(tx, ty, tz) || 1;
        tx /= l; ty /= l; tz /= l;
        // Two ways square to it.
        let ux = Math.abs(ty) < 0.9 ? -tz : 0, uy = Math.abs(ty) < 0.9 ? 0 : tz, uz = Math.abs(ty) < 0.9 ? tx : -ty;
        const m = Math.hypot(ux, uy, uz) || 1;
        ux /= m; uy /= m; uz /= m;
        const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
        const r = eye ? Math.max(radius, Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) * fine) : radius;
        for (let j = 0; j < around; j++) {
          const q = (j / around) * 2 * Math.PI, c = Math.cos(q), s = Math.sin(q), o = (i * around + j) * 3;
          const x = ux * c + vx * s, y = uy * c + vy * s, z = uz * c + vz * s;
          position[o] = p[0] + x * r; position[o + 1] = p[1] + y * r; position[o + 2] = p[2] + z * r;
          normal[o] = x; normal[o + 1] = y; normal[o + 2] = z;
        }
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.normal.needsUpdate = true;
    },
  };
}

/** `n` + 1 points from `a` to `b`, hanging `sag` meters below the straight way at its middle (no lower than `floor`). */
export function hang(a, b, sag, n = 24, floor = -Infinity) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t);
    out.push([a[0] + (b[0] - a[0]) * t, i && i < n ? Math.max(floor, y) : y, a[2] + (b[2] - a[2]) * t]);
  }
  return out;
}
