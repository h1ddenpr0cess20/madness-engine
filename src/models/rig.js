/**
 * Bones, and skin over them. A creature's skeleton is a tree of bones, each
 * with a pivot in the creature's rest pose; a pose turns, moves and scales
 * each bone about its pivot, in its parent's frame. The skin — every vertex
 * of the sculpted mesh, with up to four bones and how much each pulls it —
 * is moved to match on the CPU, a blend of its bones' matrices, and handed
 * to the renderer as a fresh vertex buffer.
 *
 * Matrices are 3×4, row-major, twelve floats each: the rest pose is the
 * identity, so a bone's matrix takes rest-pose points straight to posed ones.
 */

/** A bone's pose: turned by `rot` (Euler x, y, z, radians), then scaled by `scale`, about its pivot; moved by `move`. */
const still = () => ({ rot: [0, 0, 0], move: [0, 0, 0], scale: [1, 1, 1] });

export class Skeleton {
  /** `bones`: [name, parent name or null, pivot [x, y, z]], parents before children. */
  constructor(bones) {
    this.names = bones.map(([name]) => name);
    this.parents = bones.map(([, parent]) => {
      if (parent === null) return -1;
      const i = this.names.indexOf(parent);
      if (i < 0) throw new Error(`rig: bone ${parent} comes after its child`);
      return i;
    });
    this.pivots = bones.map(([, , at]) => at);
    this.pose = bones.map(still);
    this.matrices = new Float32Array(bones.length * 12);
    this.index = new Map(this.names.map((n, i) => [n, i]));
    /** How many times the matrices have been worked out. */
    this.version = 0;
    /** What is pulled that is no bone, and how hard (`pull`): the muscles of a face (people/human/muscles.js). */
    this.muscles = {};
  }

  /** Back to the rest pose. */
  reset() {
    for (const p of this.pose) {
      p.rot[0] = p.rot[1] = p.rot[2] = 0;
      p.move[0] = p.move[1] = p.move[2] = 0;
      p.scale[0] = p.scale[1] = p.scale[2] = 1;
    }
    for (const name in this.muscles) this.muscles[name] = 0;
    return this;
  }

  /** The pose of the bone named `name`, to change in place; a no-op stand-in if there is no such bone. */
  bone(name) {
    const i = this.index.get(name);
    return i === undefined ? still() : this.pose[i];
  }

  /** Turns bone `name` by [x, y, z] more. */
  turn(name, x = 0, y = 0, z = 0) {
    const r = this.bone(name).rot;
    r[0] += x; r[1] += y; r[2] += z;
    return this;
  }

  /** Pulls the muscle `name` by `amount` more: 1 is all of it, and less than nothing the other way. */
  pull(name, amount) { this.muscles[name] = (this.muscles[name] ?? 0) + amount; return this; }

  move(name, x = 0, y = 0, z = 0) {
    const m = this.bone(name).move;
    m[0] += x; m[1] += y; m[2] += z;
    return this;
  }

  scale(name, x = 1, y = x, z = x) {
    const s = this.bone(name).scale;
    s[0] *= x; s[1] *= y; s[2] *= z;
    return this;
  }

  /** Works out every bone's matrix from the pose. */
  compute() {
    // Counted, so what is worked out from the matrices (skinDual's turns) is worked out once a pose.
    this.version++;
    for (let b = 0; b < this.pose.length; b++) this.computeBone(b);
    return this.matrices;
  }

  /**
   * Works out bone `b`'s matrix alone, from its pose and its parent's matrix as it stands: for trying turns of one
   * bone over and over, whose children are worked out after (by `compute`).
   */
  computeBone(b) {
    const M = this.matrices;
    {
      const { rot, move, scale } = this.pose[b];
      const [px, py, pz] = this.pivots[b];
      const cx = Math.cos(rot[0]), sx = Math.sin(rot[0]), cy = Math.cos(rot[1]), sy = Math.sin(rot[1]), cz = Math.cos(rot[2]), sz = Math.sin(rot[2]);
      // L = T(pivot + move) · Rz·Ry·Rx · S · T(−pivot)
      const r00 = cz * cy, r01 = cz * sy * sx - sz * cx, r02 = cz * sy * cx + sz * sx;
      const r10 = sz * cy, r11 = sz * sy * sx + cz * cx, r12 = sz * sy * cx - cz * sx;
      const r20 = -sy, r21 = cy * sx, r22 = cy * cx;
      const a00 = r00 * scale[0], a01 = r01 * scale[1], a02 = r02 * scale[2];
      const a10 = r10 * scale[0], a11 = r11 * scale[1], a12 = r12 * scale[2];
      const a20 = r20 * scale[0], a21 = r21 * scale[1], a22 = r22 * scale[2];
      const t0 = px + move[0] - (a00 * px + a01 * py + a02 * pz);
      const t1 = py + move[1] - (a10 * px + a11 * py + a12 * pz);
      const t2 = pz + move[2] - (a20 * px + a21 * py + a22 * pz);
      const o = b * 12, p = this.parents[b];
      if (p < 0) {
        M[o] = a00; M[o + 1] = a01; M[o + 2] = a02; M[o + 3] = t0;
        M[o + 4] = a10; M[o + 5] = a11; M[o + 6] = a12; M[o + 7] = t1;
        M[o + 8] = a20; M[o + 9] = a21; M[o + 10] = a22; M[o + 11] = t2;
      } else {
        // W = Wparent · L
        const q = p * 12;
        for (let r = 0; r < 3; r++) {
          const m0 = M[q + r * 4], m1 = M[q + r * 4 + 1], m2 = M[q + r * 4 + 2], m3 = M[q + r * 4 + 3];
          M[o + r * 4] = m0 * a00 + m1 * a10 + m2 * a20;
          M[o + r * 4 + 1] = m0 * a01 + m1 * a11 + m2 * a21;
          M[o + r * 4 + 2] = m0 * a02 + m1 * a12 + m2 * a22;
          M[o + r * 4 + 3] = m0 * t0 + m1 * t1 + m2 * t2 + m3;
        }
      }
    }
  }

  /** Where the rest-pose point p is now, under bone `name`. */
  point(name, p) {
    const o = (this.index.get(name) ?? 0) * 12, M = this.matrices;
    return [
      M[o] * p[0] + M[o + 1] * p[1] + M[o + 2] * p[2] + M[o + 3],
      M[o + 4] * p[0] + M[o + 5] * p[1] + M[o + 6] * p[2] + M[o + 7],
      M[o + 8] * p[0] + M[o + 9] * p[1] + M[o + 10] * p[2] + M[o + 11],
    ];
  }
}

/**
 * Moves the skin: rest positions and normals (`rest`) to posed ones
 * (`position`, `normal`), under the bone matrices `M`.
 */
export function skin(rest, M, position, normal) {
  const { position: P, normal: N, skinIndex: I, skinWeight: W } = rest;
  const count = P.length / 3;
  for (let v = 0; v < count; v++) {
    const i4 = v * 4;
    let m0, m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11;
    const w0 = W[i4];
    let o = I[i4] * 12;
    if (w0 >= 0.999) {
      m0 = M[o]; m1 = M[o + 1]; m2 = M[o + 2]; m3 = M[o + 3];
      m4 = M[o + 4]; m5 = M[o + 5]; m6 = M[o + 6]; m7 = M[o + 7];
      m8 = M[o + 8]; m9 = M[o + 9]; m10 = M[o + 10]; m11 = M[o + 11];
    } else {
      m0 = M[o] * w0; m1 = M[o + 1] * w0; m2 = M[o + 2] * w0; m3 = M[o + 3] * w0;
      m4 = M[o + 4] * w0; m5 = M[o + 5] * w0; m6 = M[o + 6] * w0; m7 = M[o + 7] * w0;
      m8 = M[o + 8] * w0; m9 = M[o + 9] * w0; m10 = M[o + 10] * w0; m11 = M[o + 11] * w0;
      for (let k = 1; k < 4; k++) {
        const w = W[i4 + k];
        if (w <= 0) continue;
        o = I[i4 + k] * 12;
        m0 += M[o] * w; m1 += M[o + 1] * w; m2 += M[o + 2] * w; m3 += M[o + 3] * w;
        m4 += M[o + 4] * w; m5 += M[o + 5] * w; m6 += M[o + 6] * w; m7 += M[o + 7] * w;
        m8 += M[o + 8] * w; m9 += M[o + 9] * w; m10 += M[o + 10] * w; m11 += M[o + 11] * w;
      }
    }
    const v3 = v * 3;
    const x = P[v3], y = P[v3 + 1], z = P[v3 + 2];
    position[v3] = m0 * x + m1 * y + m2 * z + m3;
    position[v3 + 1] = m4 * x + m5 * y + m6 * z + m7;
    position[v3 + 2] = m8 * x + m9 * y + m10 * z + m11;
    // Normals by the same matrix: near enough for turns and gentle squashes.
    const a = N[v3], b = N[v3 + 1], c = N[v3 + 2];
    const nx = m0 * a + m1 * b + m2 * c, ny = m4 * a + m5 * b + m6 * c, nz = m8 * a + m9 * b + m10 * c;
    const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    normal[v3] = nx * l; normal[v3 + 1] = ny * l; normal[v3 + 2] = nz * l;
  }
}

/**
 * `skin`, for a surface that is moved every frame and whose points hang on their bones as they always did: points that hang alike
 * (a strand of hair, a helmet) are found once, and their bones added up once for them all. Gives back `(M, position, normal)`.
 */
export function skinner(rest) {
  const { position: P, normal: N, skinIndex: I, skinWeight: W } = rest, count = P.length / 3;
  const like = new Uint32Array(count), first = [];
  const same = (a, b) => { for (let k = 0; k < 4; k++) if (W[a + k] !== W[b + k] || (W[a + k] > 0 && I[a + k] !== I[b + k])) return false; return true; };
  let size = 1024;
  while (size < 2 * count) size *= 2;
  const known = new Int32Array(size).fill(-1);
  for (let v = 0; v < count; v++) {
    const o = 4 * v;
    let h = 7;
    for (let k = o; k < o + 4; k++) if (W[k] > 0) h = Math.imul(h ^ (I[k] + 256 * Math.round(W[k] * 4096)), 0x9e3779b1);
    h = (h ^ (h >>> 15)) & (size - 1);
    while (known[h] >= 0 && !same(4 * first[known[h]], o)) h = (h + 1) & (size - 1);
    if (known[h] < 0) { known[h] = first.length; first.push(v); }
    like[v] = 12 * known[h];
  }
  const sets = first.length, from = new Uint32Array(sets + 1), bones = [], shares = [], sum = new Float64Array(12 * sets);
  first.forEach((v, s) => {
    for (let k = 4 * v; k < 4 * v + 4; k++) if (W[k] > 0) { bones.push(12 * I[k]); shares.push(W[k]); }
    from[s + 1] = bones.length;
  });
  const bone = Uint32Array.from(bones), share = Float64Array.from(shares);
  return (M, position, normal) => {
    sum.fill(0);
    for (let s = 0; s < sets; s++) {
      const o = 12 * s;
      for (let k = from[s]; k < from[s + 1]; k++) {
        const b = bone[k], w = share[k];
        for (let e = 0; e < 12; e++) sum[o + e] += M[b + e] * w;
      }
    }
    for (let v = 0, i = 0; v < count; v++, i += 3) {
      const o = like[v], m0 = sum[o], m1 = sum[o + 1], m2 = sum[o + 2], m4 = sum[o + 4], m5 = sum[o + 5], m6 = sum[o + 6], m8 = sum[o + 8], m9 = sum[o + 9], m10 = sum[o + 10];
      const x = P[i], y = P[i + 1], z = P[i + 2], a = N[i], b = N[i + 1], c = N[i + 2];
      position[i] = m0 * x + m1 * y + m2 * z + sum[o + 3];
      position[i + 1] = m4 * x + m5 * y + m6 * z + sum[o + 7];
      position[i + 2] = m8 * x + m9 * y + m10 * z + sum[o + 11];
      const nx = m0 * a + m1 * b + m2 * c, ny = m4 * a + m5 * b + m6 * c, nz = m8 * a + m9 * b + m10 * c, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      normal[i] = nx * l; normal[i + 1] = ny * l; normal[i + 2] = nz * l;
    }
  };
}

/** Floats a bone takes in `dualsOf`'s table: its dual quaternion (8), what is left of its matrix past the turn (9), its pivot (3), its turn as a matrix (9). */
const DUAL = 29;

/**
 * Every bone of `skeleton` as a dual quaternion, with the squash its matrix
 * has past its turn, about its pivot: worked out once each time the
 * skeleton is computed, however many meshes it then moves.
 */
function dualsOf(skeleton) {
  const n = skeleton.pivots.length;
  let cache = skeleton.duals;
  if (cache && cache.version === skeleton.version) return cache;
  if (!cache) cache = skeleton.duals = { version: -1, bones: new Float64Array(n * DUAL), scaled: new Uint8Array(n) };
  const M = skeleton.matrices, Q = cache.bones;
  for (let b = 0; b < n; b++) {
    const o = b * 12, q = b * DUAL;
    // The turn: the matrix's columns made unit length and square (enough for the slight squashes bones are given).
    const l0 = Math.sqrt(M[o] * M[o] + M[o + 4] * M[o + 4] + M[o + 8] * M[o + 8]);
    const l1 = Math.sqrt(M[o + 1] * M[o + 1] + M[o + 5] * M[o + 5] + M[o + 9] * M[o + 9]);
    const l2 = Math.sqrt(M[o + 2] * M[o + 2] + M[o + 6] * M[o + 6] + M[o + 10] * M[o + 10]);
    const r00 = M[o] / l0, r10 = M[o + 4] / l0, r20 = M[o + 8] / l0;
    const d01 = r00 * M[o + 1] + r10 * M[o + 5] + r20 * M[o + 9];
    let r01 = M[o + 1] - r00 * d01, r11 = M[o + 5] - r10 * d01, r21 = M[o + 9] - r20 * d01;
    const l1b = Math.sqrt(r01 * r01 + r11 * r11 + r21 * r21);
    r01 /= l1b; r11 /= l1b; r21 /= l1b;
    const r02 = r10 * r21 - r20 * r11, r12 = r20 * r01 - r00 * r21, r22 = r00 * r11 - r10 * r01;
    let qx, qy, qz, qw;
    const tr = r00 + r11 + r22;
    if (tr > 0) {
      const s = Math.sqrt(tr + 1) * 2;
      qw = s / 4; qx = (r21 - r12) / s; qy = (r02 - r20) / s; qz = (r10 - r01) / s;
    } else if (r00 > r11 && r00 > r22) {
      const s = Math.sqrt(1 + r00 - r11 - r22) * 2;
      qw = (r21 - r12) / s; qx = s / 4; qy = (r01 + r10) / s; qz = (r02 + r20) / s;
    } else if (r11 > r22) {
      const s = Math.sqrt(1 + r11 - r00 - r22) * 2;
      qw = (r02 - r20) / s; qx = (r01 + r10) / s; qy = s / 4; qz = (r12 + r21) / s;
    } else {
      const s = Math.sqrt(1 + r22 - r00 - r11) * 2;
      qw = (r10 - r01) / s; qx = (r02 + r20) / s; qy = (r12 + r21) / s; qz = s / 4;
    }
    // The move, taken so the bone's pivot lands where its matrix puts it.
    const [px, py, pz] = skeleton.pivots[b];
    const tx = M[o] * px + M[o + 1] * py + M[o + 2] * pz + M[o + 3] - (r00 * px + r01 * py + r02 * pz);
    const ty = M[o + 4] * px + M[o + 5] * py + M[o + 6] * pz + M[o + 7] - (r10 * px + r11 * py + r12 * pz);
    const tz = M[o + 8] * px + M[o + 9] * py + M[o + 10] * pz + M[o + 11] - (r20 * px + r21 * py + r22 * pz);
    Q[q] = qx; Q[q + 1] = qy; Q[q + 2] = qz; Q[q + 3] = qw;
    // Dual part: ½ (t, 0) · r.
    Q[q + 4] = 0.5 * (tx * qw + ty * qz - tz * qy);
    Q[q + 5] = 0.5 * (-tx * qz + ty * qw + tz * qx);
    Q[q + 6] = 0.5 * (tx * qy - ty * qx + tz * qw);
    Q[q + 7] = -0.5 * (tx * qx + ty * qy + tz * qz);
    // The squash left over (the matrix less its turn), about the pivot, for the bones that have one.
    cache.scaled[b] = Math.abs(l0 - 1) > 1e-5 || Math.abs(l1 - 1) > 1e-5 || Math.abs(l2 - 1) > 1e-5 || Math.abs(d01) > 1e-5 ? 1 : 0;
    Q[q + 8] = M[o] - r00; Q[q + 9] = M[o + 1] - r01; Q[q + 10] = M[o + 2] - r02;
    Q[q + 11] = M[o + 4] - r10; Q[q + 12] = M[o + 5] - r11; Q[q + 13] = M[o + 6] - r12;
    Q[q + 14] = M[o + 8] - r20; Q[q + 15] = M[o + 9] - r21; Q[q + 16] = M[o + 10] - r22;
    Q[q + 17] = px; Q[q + 18] = py; Q[q + 19] = pz;
    Q[q + 20] = r00; Q[q + 21] = r01; Q[q + 22] = r02;
    Q[q + 23] = r10; Q[q + 24] = r11; Q[q + 25] = r12;
    Q[q + 26] = r20; Q[q + 27] = r21; Q[q + 28] = r22;
  }
  cache.version = skeleton.version;
  return cache;
}

/** Which of a vertex's four weights is the first that is one: they come in any order, with zeros anywhere among them. */
const firstBone = (W, i4) => (W[i4] > 0 ? 0 : W[i4 + 1] > 0 ? 1 : W[i4 + 2] > 0 ? 2 : 3);

/**
 * Moves the skin as `skin` does, but blends each vertex's bones as dual
 * quaternions (their turns and moves, not their matrices), so a joint bent
 * far, or twisted, keeps its volume instead of pinching thin: shoulders
 * and elbows stay round. Any squash or stretch a bone has (its matrix less
 * its turn) is added on as `skin` would. `skeleton`: the Skeleton whose
 * matrices (already computed) move it. `only`, if given, lists the vertices
 * to move (those drawn, say); the rest are left where they were.
 */
export function skinDual(rest, skeleton, position, normal, only = null) {
  const { position: P, normal: N, skinIndex: I, skinWeight: W } = rest;
  const { bones: Q, scaled } = dualsOf(skeleton);
  const M = skeleton.matrices;
  const sets = weightSets(rest);
  if (sets) { skinSets(rest, sets, Q, scaled, M, position, normal, only); return; }
  const count = only ? only.length : P.length / 3;
  for (let j = 0; j < count; j++) {
    const v = only ? only[j] : j;
    const i4 = v * 4, v3 = v * 3;
    const px = P[v3], py = P[v3 + 1], pz = P[v3 + 2];
    const na = N[v3], nb = N[v3 + 1], nc = N[v3 + 2];
    if (W[i4] >= 0.9999) {
      // One bone: its own matrix moves the vertex (its turn, move and squash together), its turn the normal.
      const o = I[i4] * 12, b = I[i4] * DUAL;
      position[v3] = M[o] * px + M[o + 1] * py + M[o + 2] * pz + M[o + 3];
      position[v3 + 1] = M[o + 4] * px + M[o + 5] * py + M[o + 6] * pz + M[o + 7];
      position[v3 + 2] = M[o + 8] * px + M[o + 9] * py + M[o + 10] * pz + M[o + 11];
      normal[v3] = Q[b + 20] * na + Q[b + 21] * nb + Q[b + 22] * nc;
      normal[v3 + 1] = Q[b + 23] * na + Q[b + 24] * nb + Q[b + 25] * nc;
      normal[v3 + 2] = Q[b + 26] * na + Q[b + 27] * nb + Q[b + 28] * nc;
      continue;
    }
    let x0 = 0, y0 = 0, z0 = 0, w0 = 0, x1 = 0, y1 = 0, z1 = 0, w1 = 0;
    // The squashes, each about its own bone's pivot.
    let ex = 0, ey = 0, ez = 0;
    const f = I[i4 + firstBone(W, i4)] * DUAL, sx = Q[f], sy = Q[f + 1], sz = Q[f + 2], sw = Q[f + 3];
    for (let k = 0; k < 4; k++) {
      let w = W[i4 + k];
      if (w <= 0) continue;
      const s = I[i4 + k], b = s * DUAL;
      if (scaled[s]) {
        const qx = px - Q[b + 17], qy = py - Q[b + 18], qz = pz - Q[b + 19];
        ex += w * (Q[b + 8] * qx + Q[b + 9] * qy + Q[b + 10] * qz);
        ey += w * (Q[b + 11] * qx + Q[b + 12] * qy + Q[b + 13] * qz);
        ez += w * (Q[b + 14] * qx + Q[b + 15] * qy + Q[b + 16] * qz);
      }
      // The shorter way round, as the first bone with any weight turns.
      if (Q[b] * sx + Q[b + 1] * sy + Q[b + 2] * sz + Q[b + 3] * sw < 0) w = -w;
      x0 += Q[b] * w; y0 += Q[b + 1] * w; z0 += Q[b + 2] * w; w0 += Q[b + 3] * w;
      x1 += Q[b + 4] * w; y1 += Q[b + 5] * w; z1 += Q[b + 6] * w; w1 += Q[b + 7] * w;
    }
    const l = 1 / (Math.sqrt(x0 * x0 + y0 * y0 + z0 * z0 + w0 * w0) || 1);
    x0 *= l; y0 *= l; z0 *= l; w0 *= l; x1 *= l; y1 *= l; z1 *= l; w1 *= l;
    // Translation: 2 · dual · conj(real).
    const tx = 2 * (-w1 * x0 + x1 * w0 - y1 * z0 + z1 * y0);
    const ty = 2 * (-w1 * y0 + x1 * z0 + y1 * w0 - z1 * x0);
    const tz = 2 * (-w1 * z0 - x1 * y0 + y1 * x0 + z1 * w0);
    // The rotation as a matrix.
    const xx = x0 * x0, yy = y0 * y0, zz = z0 * z0, xy = x0 * y0, xz = x0 * z0, yz = y0 * z0, wx = w0 * x0, wy = w0 * y0, wz = w0 * z0;
    const a00 = 1 - 2 * (yy + zz), a01 = 2 * (xy - wz), a02 = 2 * (xz + wy);
    const a10 = 2 * (xy + wz), a11 = 1 - 2 * (xx + zz), a12 = 2 * (yz - wx);
    const a20 = 2 * (xz - wy), a21 = 2 * (yz + wx), a22 = 1 - 2 * (xx + yy);
    position[v3] = a00 * px + a01 * py + a02 * pz + tx + ex;
    position[v3 + 1] = a10 * px + a11 * py + a12 * pz + ty + ey;
    position[v3 + 2] = a20 * px + a21 * py + a22 * pz + tz + ez;
    normal[v3] = a00 * na + a01 * nb + a02 * nc;
    normal[v3 + 1] = a10 * na + a11 * nb + a12 * nc;
    normal[v3 + 2] = a20 * na + a21 * nb + a22 * nc;
  }
}

/** The vertices of `rest` that share their bones and weights, by set (`of[v]`), if few enough sets to be worth it; else null. */
const SETS = new WeakMap();
function weightSets(rest) {
  if (SETS.has(rest)) return SETS.get(rest);
  const { skinIndex: I, skinWeight: W } = rest, n = I.length / 4;
  const ids = new Map(), of = new Uint32Array(n), first = [];
  for (let v = 0; v < n; v++) {
    const i4 = v * 4;
    const key = `${I[i4]},${I[i4 + 1]},${I[i4 + 2]},${I[i4 + 3]},${W[i4]},${W[i4 + 1]},${W[i4 + 2]},${W[i4 + 3]}`;
    let k = ids.get(key);
    if (k === undefined) { k = first.length; ids.set(key, k); first.push(v); }
    of[v] = k;
  }
  // (Only where most vertices share: elsewhere working out each set first costs about what it saves.)
  const sets = first.length < n * 0.35 ? { of, first: Uint32Array.from(first), T: new Float64Array(first.length * 21) } : null;
  SETS.set(rest, sets);
  return sets;
}

/**
 * skinDual, a set of weights at a time: each set's blend (its turn, its move and the squashes, which are as
 * linear in where a vertex is as the turn is) worked out once, as a matrix for the points and one for the
 * normals, then put to every vertex that shares it. The same result, for much less where many share.
 */
function skinSets(rest, sets, Q, scaled, M, position, normal, only) {
  const { position: P, normal: N, skinIndex: I, skinWeight: W } = rest;
  const { of, first, T } = sets;
  for (let k = 0; k < first.length; k++) {
    const i4 = first[k] * 4, o = k * 21;
    if (W[i4] >= 0.9999) {
      const m = I[i4] * 12, b = I[i4] * DUAL;
      for (let a = 0; a < 12; a++) T[o + a] = M[m + a];
      for (let a = 0; a < 9; a++) T[o + 12 + a] = Q[b + 20 + a];
      continue;
    }
    let x0 = 0, y0 = 0, z0 = 0, w0 = 0, x1 = 0, y1 = 0, z1 = 0, w1 = 0;
    // The squashes, as a matrix E and an offset e (Σ w·S·(p − c) = E·p − e).
    let e00 = 0, e01 = 0, e02 = 0, e10 = 0, e11 = 0, e12 = 0, e20 = 0, e21 = 0, e22 = 0, ex = 0, ey = 0, ez = 0;
    const f = I[i4 + firstBone(W, i4)] * DUAL, sx = Q[f], sy = Q[f + 1], sz = Q[f + 2], sw = Q[f + 3];
    for (let j = 0; j < 4; j++) {
      let w = W[i4 + j];
      if (w <= 0) continue;
      const s = I[i4 + j], b = s * DUAL;
      if (scaled[s]) {
        const cx = Q[b + 17], cy = Q[b + 18], cz = Q[b + 19];
        e00 += w * Q[b + 8]; e01 += w * Q[b + 9]; e02 += w * Q[b + 10];
        e10 += w * Q[b + 11]; e11 += w * Q[b + 12]; e12 += w * Q[b + 13];
        e20 += w * Q[b + 14]; e21 += w * Q[b + 15]; e22 += w * Q[b + 16];
        ex += w * (Q[b + 8] * cx + Q[b + 9] * cy + Q[b + 10] * cz);
        ey += w * (Q[b + 11] * cx + Q[b + 12] * cy + Q[b + 13] * cz);
        ez += w * (Q[b + 14] * cx + Q[b + 15] * cy + Q[b + 16] * cz);
      }
      if (Q[b] * sx + Q[b + 1] * sy + Q[b + 2] * sz + Q[b + 3] * sw < 0) w = -w;
      x0 += Q[b] * w; y0 += Q[b + 1] * w; z0 += Q[b + 2] * w; w0 += Q[b + 3] * w;
      x1 += Q[b + 4] * w; y1 += Q[b + 5] * w; z1 += Q[b + 6] * w; w1 += Q[b + 7] * w;
    }
    const l = 1 / (Math.sqrt(x0 * x0 + y0 * y0 + z0 * z0 + w0 * w0) || 1);
    x0 *= l; y0 *= l; z0 *= l; w0 *= l; x1 *= l; y1 *= l; z1 *= l; w1 *= l;
    const tx = 2 * (-w1 * x0 + x1 * w0 - y1 * z0 + z1 * y0);
    const ty = 2 * (-w1 * y0 + x1 * z0 + y1 * w0 - z1 * x0);
    const tz = 2 * (-w1 * z0 - x1 * y0 + y1 * x0 + z1 * w0);
    const xx = x0 * x0, yy = y0 * y0, zz = z0 * z0, xy = x0 * y0, xz = x0 * z0, yz = y0 * z0, wx = w0 * x0, wy = w0 * y0, wz = w0 * z0;
    const a00 = 1 - 2 * (yy + zz), a01 = 2 * (xy - wz), a02 = 2 * (xz + wy);
    const a10 = 2 * (xy + wz), a11 = 1 - 2 * (xx + zz), a12 = 2 * (yz - wx);
    const a20 = 2 * (xz - wy), a21 = 2 * (yz + wx), a22 = 1 - 2 * (xx + yy);
    T[o] = a00 + e00; T[o + 1] = a01 + e01; T[o + 2] = a02 + e02; T[o + 3] = tx - ex;
    T[o + 4] = a10 + e10; T[o + 5] = a11 + e11; T[o + 6] = a12 + e12; T[o + 7] = ty - ey;
    T[o + 8] = a20 + e20; T[o + 9] = a21 + e21; T[o + 10] = a22 + e22; T[o + 11] = tz - ez;
    T[o + 12] = a00; T[o + 13] = a01; T[o + 14] = a02; T[o + 15] = a10; T[o + 16] = a11; T[o + 17] = a12; T[o + 18] = a20; T[o + 19] = a21; T[o + 20] = a22;
  }
  const count = only ? only.length : P.length / 3;
  for (let j = 0; j < count; j++) {
    const v = only ? only[j] : j, v3 = v * 3, o = of[v] * 21;
    const px = P[v3], py = P[v3 + 1], pz = P[v3 + 2], na = N[v3], nb = N[v3 + 1], nc = N[v3 + 2];
    position[v3] = T[o] * px + T[o + 1] * py + T[o + 2] * pz + T[o + 3];
    position[v3 + 1] = T[o + 4] * px + T[o + 5] * py + T[o + 6] * pz + T[o + 7];
    position[v3 + 2] = T[o + 8] * px + T[o + 9] * py + T[o + 10] * pz + T[o + 11];
    normal[v3] = T[o + 12] * na + T[o + 13] * nb + T[o + 14] * nc;
    normal[v3 + 1] = T[o + 15] * na + T[o + 16] * nb + T[o + 17] * nc;
    normal[v3 + 2] = T[o + 18] * na + T[o + 19] * nb + T[o + 20] * nc;
  }
}
