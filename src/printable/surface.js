/**
 * The surface where a field on a grid crosses 0 (below is solid), by marching tetrahedra: each cube of the grid cut into six
 * tetrahedra round its long diagonal, the same way in every cube, so that neighbors cut their shared faces alike, and in each
 * the field taken as a plane. The surface is then closed (every edge has two triangles, one each way), never touches itself
 * as long as no grid point is exactly 0 and the grid's edge is outside, and faces out. Corners on the same edge of the grid
 * are one vertex, shared.
 *
 * `field` is x fastest, then y, then z; positions come back in grid steps.
 */
// The six tetrahedra: from the cube's corner 0 to its corner 7 one axis at a time, in each order. A corner's bits are x, y, z.
const TETS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(([a, b]) => [0, 1 << a, (1 << a) | (1 << b), 7]);

export function surface(field, [nx, ny, nz]) {
  const NXY = nx * ny, positions = [], triangles = [];
  const corner = [0, 1, nx, nx + 1, NXY, NXY + 1, NXY + nx, NXY + nx + 1];
  // Each edge's vertex, by the edge's lower end and its way (the bits it goes up by): this layer's lower ends and the next's.
  let here = new Int32Array(NXY * 8).fill(-1), next = new Int32Array(NXY * 8).fill(-1);
  const value = new Float64Array(8);
  const vertexOn = (cube, z, p, q) => {
    // (In these tetrahedra one corner of each edge is always below the other on every axis it moves along.)
    const [l, u] = p & ~q ? [q, p] : [p, q], way = u ^ l, low = cube + corner[l], layer = l & 4 ? next : here;
    const slot = (low - (z + (l >> 2)) * NXY) * 8 + way;
    let v = layer[slot];
    if (v >= 0) return v;
    const a = value[l], t = a / (a - value[u]);
    const x = low % nx, y = ((low - x) / nx) % ny, zz = z + (l >> 2);
    positions.push(x + t * (way & 1), y + t * ((way >> 1) & 1), zz + t * ((way >> 2) & 1));
    v = positions.length / 3 - 1;
    layer[slot] = v;
    return v;
  };
  // Which way a triangle faces is told by the corners of its tetrahedron, which are whole numbers, never by the triangle itself,
  // which can be next to nothing across where the surface passes close to a grid point.
  const at = (c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1];
  const turn = (o, p, q, r) => {
    const [ox, oy, oz] = at(o), [px, py, pz] = at(p).map((v, k) => v - [ox, oy, oz][k]), [qx, qy, qz] = at(q).map((v, k) => v - [ox, oy, oz][k]), [rx, ry, rz] = at(r).map((v, k) => v - [ox, oy, oz][k]);
    return px * (qy * rz - qz * ry) - py * (qx * rz - qz * rx) + pz * (qx * ry - qy * rx);
  };
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const cube = x + nx * y + NXY * z;
      let solid = 0;
      for (let c = 0; c < 8; c++) { value[c] = field[cube + corner[c]]; if (value[c] < 0) solid++; }
      if (solid === 0 || solid === 8) continue;
      for (const tet of TETS) {
        const ins = [], outs = [];
        for (const c of tet) (value[c] < 0 ? ins : outs).push(c);
        if (ins.length === 0 || ins.length === 4) continue;
        if (ins.length === 1 || ins.length === 3) {
          // One corner alone on its side: a triangle round it.
          const [one, others, inner] = ins.length === 1 ? [ins[0], outs, true] : [outs[0], ins, false];
          const [p, q, r] = others.map((c) => vertexOn(cube, z, one, c)), D = turn(one, ...others);
          if (D > 0 === inner) triangles.push(p, q, r); else triangles.push(p, r, q);
        } else {
          // Two and two: a quad, in two triangles.
          const [a, b] = ins, [c, d] = outs;
          const ac = vertexOn(cube, z, a, c), ad = vertexOn(cube, z, a, d), bd = vertexOn(cube, z, b, d), bc = vertexOn(cube, z, b, c);
          if (turn(a, b, c, d) > 0) triangles.push(ac, ad, bd, ac, bd, bc); else triangles.push(ac, bd, ad, ac, bc, bd);
        }
      }
    }
    [here, next] = [next, here.fill(-1)];
  }
  return { positions: Float32Array.from(positions), triangles: Uint32Array.from(triangles) };
}
