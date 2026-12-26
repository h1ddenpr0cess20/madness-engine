import { SHIRT_Z, table } from './clothes.js';
import { baseMesh, bodyLevel } from './basemesh.js';
import { BONES as BAKED_BONES } from './data/base.js';
import { smooth } from './kit.js';
import { bones, figureOf } from './skeleton.js';

/**
 * Fitting what was made for the man onto the woman.
 *
 * She is MakeHuman's own young woman: its base mesh, vertex for vertex, with
 * its female targets applied. So every point of his skin has a point of hers
 * that is the same place on a person (the tip of the nose, the inside of
 * the elbow, the nipple). Everything worn or grown on him (his clothes, his
 * hair, his eyes, his teeth) is made on him, as it always is, and then
 * carried onto her: each of its points moves as the skin under it moves
 * from his body to hers, as MakeHuman fits its own clothes to a figure. Their
 * weights, UVs and the zones they say they cover are left as they were.
 *
 * Cloth then hangs as it would on her (`hang`): off the bust and down, and
 * across between the breasts, instead of lying in under them.
 */

const NAMES = bones().map(([n]) => n);
const index = new Map(NAMES.map((n, i) => [n, i]));
/**
 * What part of the body each bone moves, for telling which skin a point lies on: the trunk, the head,
 * each arm, each leg. Compared limb by limb, not bone by bone, a point on the left thigh follows the left
 * thigh and not the right one beside it, but one down a leg follows the leg smoothly from shin to foot.
 */
const LIMB = (n) => {
  const S = /[LR]$/.test(n) && !/^(eye|lid|brow|lipCorner)/.test(n) ? n.at(-1) : '';
  const b = n.replace(/[LR]$/, '');
  if (['thigh', 'shin', 'foot', 'toes'].includes(b)) return `leg${S}`;
  if (['arm', 'fore', 'hand'].includes(b) || /^(thumb|index|middle|ring|pinky)\d$/.test(b)) return `arm${S}`;
  if (['root', 'hips', 'spine', 'chest', 'clavicle'].includes(b)) return 'trunk';
  if (b === 'neck') return 'neck';
  return 'head';
};
const LIMBS = [...new Set(NAMES.map(LIMB))];
const canonical = NAMES.map((n) => LIMBS.indexOf(LIMB(n)));
const L = LIMBS.length;

const fitters = new Map();
const G = 0.02;

/** His skin and hers, in a grid for finding the skin near a point: where each point is on him, how far it moves to hers, and its weights. */
function fitter(sex) {
  if (fitters.has(sex)) return fitters.get(sex);
  const him = baseMesh(), her = baseMesh(sex);
  const count = him.count;
  const M = him.position, D = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) D[i] = her.position[i] - M[i];
  const SB = new Int16Array(count * 4).fill(-1), SW = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 4; k++) {
      const x = him.weight[i * 4 + k];
      if (x > 0) { SB[i * 4 + k] = canonical[index.get(BAKED_BONES[him.bone[i * 4 + k]])]; SW[i * 4 + k] = x; }
    }
  }
  // Only the points some surface uses (the base mesh carries helpers we do not keep).
  const used = new Uint8Array(count);
  for (const s of Object.values(him.surfaces)) for (const v of s.v) used[v] = 1;
  // The skin's points in a grid of cells G across: each cell's points together (in the order they come),
  // with where they are, how far each moves and its limbs alongside, so a cell is read straight through.
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) if (used[i]) for (let a = 0; a < 3; a++) { const c = Math.floor(M[i * 3 + a] / G); lo[a] = Math.min(lo[a], c); hi[a] = Math.max(hi[a], c); }
  const dims = [0, 1, 2].map((a) => hi[a] - lo[a] + 1);
  const cellOf = (i) => ((Math.floor(M[i * 3] / G) - lo[0]) * dims[1] + (Math.floor(M[i * 3 + 1] / G) - lo[1])) * dims[2] + (Math.floor(M[i * 3 + 2] / G) - lo[2]);
  const start = new Int32Array(dims[0] * dims[1] * dims[2] + 1);
  for (let i = 0; i < count; i++) if (used[i]) start[cellOf(i) + 1]++;
  for (let c = 0; c < start.length - 1; c++) start[c + 1] += start[c];
  const fill = start.slice(0, -1), order = new Int32Array(start[start.length - 1]);
  for (let i = 0; i < count; i++) if (used[i]) order[fill[cellOf(i)]++] = i;
  // Each skin point's weights summed limb by limb, for comparing with a point's own.
  const LW = new Float32Array(count * L);
  for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) if (SB[i * 4 + k] >= 0) LW[i * L + SB[i * 4 + k]] += SW[i * 4 + k];
  const CM = new Float64Array(order.length * 3), CD = new Float64Array(order.length * 3), CL = new Float32Array(order.length * L);
  order.forEach((v, j) => {
    for (let a = 0; a < 3; a++) { CM[j * 3 + a] = M[v * 3 + a]; CD[j * 3 + a] = D[v * 3 + a]; }
    for (let l = 0; l < L; l++) CL[j * L + l] = LW[v * L + l];
  });
  const grid = { lo, dims, start, CM, CD, CL };
  const f = { M, D, SB, SW, LW, grid, sex, figure: figureOf(sex), male: figureOf('male'), acc: new Float64Array(32) };
  fitters.set(sex, f);
  return f;
}

/** A point's weights (bones `qb`, weights `qw`, four each) summed limb by limb, into `out` (L numbers). */
function limbSums(qb, qw, out) {
  out.fill(0);
  for (let a = 0; a < 4; a++) if (qb[a] >= 0) out[qb[a]] += qw[a];
  return out;
}

/**
 * How far a point `q` of his moves to be the same place on her (into `out`),
 * and, given `grad` (nine numbers), how that move changes as q moves (row by
 * row, d(move)/dq): the skin near it, each piece by how near it is and how
 * alike its weights are to the point's own (`qb`, `qw`), so a point on his
 * left thigh follows the left thigh and not the right one beside it. The
 * further from the skin, the wider the skin it follows, so cloth standing
 * off it moves smoothly.
 *
 * One pass over the skin within 3σ: the weighted sums of the moves and of
 * their gradient's parts are gathered together (the gradient's
 * Σ k·e·(D − mean) is Σ k·e·D − mean·Σ k·e).
 */
const qsum = new Float32Array(L);
const SPAN = new Int32Array(2);
function shiftAt(F, q, qb, qw, out, grad = null) {
  const { lo, dims, start, CM, CD, CL } = F.grid;
  const cx = Math.floor(q[0] / G) - lo[0], cy = Math.floor(q[1] / G) - lo[1], cz = Math.floor(q[2] / G) - lo[2];
  /** Cell (i, j, k) from q's: its first point and one past its last (nothing outside the grid). */
  const span = (i, j, k) => {
    const x = cx + i, y = cy + j, z = cz + k;
    if (x < 0 || y < 0 || z < 0 || x >= dims[0] || y >= dims[1] || z >= dims[2]) return 0;
    const c = (x * dims[1] + y) * dims[2] + z;
    SPAN[0] = start[c]; SPAN[1] = start[c + 1];
    return SPAN[1] - SPAN[0];
  };
  // The nearest skin in the cells round q's own, those further out until some is found.
  let near = Infinity;
  for (let r = 1; !Number.isFinite(near); r += 2) {
    if (r > 13) break;
    // (Only the cells not looked in already: the shell between r − 2 and r.)
    const inner = r - 2;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      if (inner >= 0 && Math.abs(i) <= inner && Math.abs(j) <= inner && Math.abs(k) <= inner) { k = inner; continue; }
      if (!span(i, j, k)) continue;
      for (let n = SPAN[0]; n < SPAN[1]; n++) {
        const d2 = (CM[n * 3] - q[0]) ** 2 + (CM[n * 3 + 1] - q[1]) ** 2 + (CM[n * 3 + 2] - q[2]) ** 2;
        if (d2 < near) near = d2;
      }
    }
  }
  if (!Number.isFinite(near)) { out[0] = out[1] = out[2] = 0; if (grad) grad.fill(0); return out; }
  const sigma = 0.008 + 0.5 * Math.sqrt(near), s2 = sigma * sigma, far = 9 * s2;
  const reach = Math.ceil((3 * sigma) / G);
  const weighted = !!qb;
  if (weighted) limbSums(qb, qw, qsum);
  // [Σw, Σw·D (3), Σw·e (3), Σw·e⊗D (9)], with the weights alike (k) and plain (g).
  const A = F.acc.fill(0);
  for (let i = -reach; i <= reach; i++) {
    // Only the cells some of which lie within 3σ.
    const dx = Math.max(0, Math.abs(i) - 1) * G;
    for (let j = -reach; j <= reach; j++) {
      const dy = Math.max(0, Math.abs(j) - 1) * G;
      if (dx * dx + dy * dy > far) continue;
      for (let k = -reach; k <= reach; k++) {
        const dz = Math.max(0, Math.abs(k) - 1) * G;
        if (dx * dx + dy * dy + dz * dz > far) continue;
        if (!span(i, j, k)) continue;
        for (let n = SPAN[0]; n < SPAN[1]; n++) {
          const e0 = q[0] - CM[n * 3], e1 = q[1] - CM[n * 3 + 1], e2 = q[2] - CM[n * 3 + 2];
          const d2 = e0 * e0 + e1 * e1 + e2 * e2;
          if (d2 > far) continue;
          const g = Math.exp(-d2 / s2);
          let same = 1;
          if (weighted) { same = 0; for (let l = 0; l < L; l++) { const a = qsum[l], b = CL[n * L + l]; same += a < b ? a : b; } }
          const D0 = CD[n * 3], D1 = CD[n * 3 + 1], D2 = CD[n * 3 + 2];
          for (let t = 0, w = g * same; t < 2; t++, w = g) {
            if (!w) continue;
            const o = t * 16;
            A[o] += w; A[o + 1] += w * D0; A[o + 2] += w * D1; A[o + 3] += w * D2;
            if (!grad) continue;
            A[o + 4] += w * e0; A[o + 5] += w * e1; A[o + 6] += w * e2;
            A[o + 7] += w * e0 * D0; A[o + 8] += w * e1 * D0; A[o + 9] += w * e2 * D0;
            A[o + 10] += w * e0 * D1; A[o + 11] += w * e1 * D1; A[o + 12] += w * e2 * D1;
            A[o + 13] += w * e0 * D2; A[o + 14] += w * e1 * D2; A[o + 15] += w * e2 * D2;
          }
        }
      }
    }
  }
  // Where nothing near shares its weights, the skin nearest it, whatever it is.
  const o = A[0] === 0 || A[0] < 1e-6 * A[16] ? 16 : 0;
  const tw = A[o];
  if (tw === 0) { out[0] = out[1] = out[2] = 0; if (grad) grad.fill(0); return out; }
  out[0] = A[o + 1] / tw; out[1] = A[o + 2] / tw; out[2] = A[o + 3] / tw;
  if (grad) {
    // d(k)/dq = k · −2 (q − M) / σ²: grad[r][c] = −2/(σ² tw) Σ k e_c (D_r − out_r).
    const f = -2 / s2 / tw;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) grad[r * 3 + c] = f * (A[o + 7 + r * 3 + c] - out[r] * A[o + 4 + c]);
  }
  return out;
}

/** A vertex's weights in `data`, as four canonical bones and their weights (−1 for none). */
function weightsOf(data, v, qb, qw) {
  for (let k = 0; k < 4; k++) {
    const x = data.skinWeight[v * 4 + k];
    qb[k] = x > 0 ? canonical[data.skinIndex[v * 4 + k]] : -1;
    qw[k] = x;
  }
}

/** Where his rest-pose point `p` is on the figure `sex` (any point near his body: a grip in the hand, say), lying on bone `bone` if given. */
export function fitPoint(p, sex, bone = null) {
  if (sex === 'male') return p.slice();
  const F = fitter(sex);
  const qb = bone === null ? null : Int16Array.of(canonical[index.get(bone)], -1, -1, -1), qw = Float32Array.of(1, 0, 0, 0);
  const s = shiftAt(F, p, qb, qw, [0, 0, 0]);
  return [p[0] + s[0], p[1] + s[1], p[2] + s[2]];
}

/**
 * Mesh data (from `assemble`) made on him, carried onto the figure `sex`: a
 * copy whose positions are moved as the skin under them moves, and whose
 * normals are turned as the surface is (by the move's own gradient). The
 * eyes go whole, to where hers are and at her size. All else is shared.
 */
export function fitData(data, sex, { surface = false, levelHem = false } = {}) {
  if (sex === 'male') return data;
  const F = fitter(sex);
  const { figure: fig, male } = F;
  const position = new Float32Array(data.position.length), normal = new Float32Array(data.normal.length);
  const eyes = [index.get('eyeL'), index.get('eyeR')];
  const s0 = [0, 0, 0], grad = new Float64Array(9), qb = new Int16Array(4), qw = new Float32Array(4);
  // Points at one place (a seam of the UVs) move as one: worked out once.
  const done = new Map();
  for (let v = 0; v < data.count; v++) {
    const q = [data.position[v * 3], data.position[v * 3 + 1], data.position[v * 3 + 2]];
    const n = [data.normal[v * 3], data.normal[v * 3 + 1], data.normal[v * 3 + 2]];
    // A free skirt panel spans both legs. Fitting each point to whichever
    // thigh happens to be nearer pinches the center and distorts the hem.
    if (data.zones[v]?.on === 'skirtPanel' && q[1] <= 0.89) {
      const ratio = fig.joints.hips[1] / male.joints.hips[1];
      position.set([q[0], q[1] * ratio, q[2] + fig.joints.hips[2] - male.joints.hips[2]], v * 3);
      normal.set(n, v * 3);
      continue;
    }
    // An eye: moved and scaled whole, to keep it a ball.
    const top = data.skinWeight[v * 4] > 0.5 ? data.skinIndex[v * 4] : -1;
    const eye = eyes.indexOf(top);
    if (eye >= 0) {
      const m = eye === 0 ? 1 : -1, k = fig.eye.radius / male.eye.radius;
      const a = male.eye.center, b = fig.eye.center;
      position[v * 3] = b[0] * m + (q[0] - a[0] * m) * k;
      position[v * 3 + 1] = b[1] + (q[1] - a[1]) * k;
      position[v * 3 + 2] = b[2] + (q[2] - a[2]) * k;
      normal.set(n, v * 3);
      continue;
    }
    weightsOf(data, v, qb, qw);
    const key = `${q[0]},${q[1]},${q[2]},${qb[0]}`;
    let hit = done.get(key);
    if (!hit) {
      shiftAt(F, q, qb, qw, s0, grad);
      hit = { s: s0.slice(), J: [0, 1, 2].map((r) => [0, 1, 2].map((c) => (r === c ? 1 : 0) + grad[r * 3 + c])) };
      done.set(key, hit);
    }
    const { s, J } = hit;
    position[v * 3] = q[0] + s[0]; position[v * 3 + 1] = q[1] + s[1]; position[v * 3 + 2] = q[2] + s[2];
    if (data.zones[v]?.on === 'skirtPanel') {
      const k = smooth(0.89, 1.045, q[1]);
      const dz = fig.joints.hips[2] - male.joints.hips[2];
      position[v * 3] = q[0] + k * s[0];
      position[v * 3 + 1] = q[1] * fig.joints.hips[1] / male.joints.hips[1] + 0.033 * k;
      position[v * 3 + 2] = q[2] + dz + k * (s[2] - dz);
    }
    // The side of the hip maps several centimeters higher than the front.
    // Keep a sewn band level across both, including its zip and pocket trim.
    // Blend into the local fit above the waist and leave sleeves alone.
    if (levelHem && data.zones[v]?.on !== 'arm') {
      const k = 0.72 * smooth(1.22, 1.075, q[1]) * smooth(0.22, 0.17, Math.abs(q[0]));
      const shift = fig.joints.hips[1] - male.joints.hips[1];
      const drop = (s[1] - shift) * k;
      position[v * 3 + 1] -= drop;
      // Lowering the cloth brings it over the wider part of the hips.
      // Allow for that slope and flare the free edge over the jeans.
      const flare = 0.28 * Math.max(0, drop) + 0.011 * smooth(1.075, 0.955, q[1]);
      const x = position[v * 3], z = position[v * 3 + 2] - fig.joints.hips[2];
      const r = Math.max(0.08, Math.hypot(x, z));
      position[v * 3] += flare * x / r;
      position[v * 3 + 2] += flare * z / r;
    }
    // The normal by the move's inverse transpose: the cofactor matrix's rows times n, the same direction.
    const c0 = [J[1][1] * J[2][2] - J[1][2] * J[2][1], J[1][2] * J[2][0] - J[1][0] * J[2][2], J[1][0] * J[2][1] - J[1][1] * J[2][0]];
    const c1 = [J[0][2] * J[2][1] - J[0][1] * J[2][2], J[0][0] * J[2][2] - J[0][2] * J[2][0], J[0][1] * J[2][0] - J[0][0] * J[2][1]];
    const c2 = [J[0][1] * J[1][2] - J[0][2] * J[1][1], J[0][2] * J[1][0] - J[0][0] * J[1][2], J[0][0] * J[1][1] - J[0][1] * J[1][0]];
    // (The cofactors are det J times the inverse transpose: where the move turns space inside out, det J < 0, turn it back.)
    const det = Math.sign(J[0][0] * c0[0] + J[0][1] * c0[1] + J[0][2] * c0[2]) || 1;
    let nx = det * (c0[0] * n[0] + c1[0] * n[1] + c2[0] * n[2]);
    let ny = det * (c0[1] * n[0] + c1[1] * n[1] + c2[1] * n[2]);
    let nz = det * (c0[2] * n[0] + c1[2] * n[1] + c2[2] * n[2]);
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 1e-9)) { nx = n[0]; ny = n[1]; nz = n[2]; } else { nx /= l; ny /= l; nz /= l; }
    normal[v * 3] = nx; normal[v * 3 + 1] = ny; normal[v * 3 + 2] = nz;
  }
  // A surface (cloth, the mouth) shades by its own new shape: the move's gradient jumps a little where
  // the skin it follows changes (from the shin to the foot, say), and its normals would show that as a seam.
  // (Faced the way his faced: a turned hem faces in.)
  if (surface) return { ...data, position, normal: reshade(data, position, new Float32Array(data.count).fill(1)) };
  return { ...data, position, normal };
}

/** Where the nipples are on the figure `sex` (left), from the skin itself: the most forward point of the left breast. */
const apexes = new Map();
export function bustOf(sex) {
  if (apexes.has(sex)) return apexes.get(sex);
  const { pos } = bodyLevel(0, sex);
  const { joints } = figureOf(sex);
  let best = null;
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (x < 0.04 || x > 0.14 || y < joints.chest[1] - 0.12 || y > joints.chest[1] + 0.12) continue;
    if (!best || z > best[2]) best = [x, y, z];
  }
  apexes.set(sex, best);
  return best;
}

/**
 * Hangs the front of a garment on the trunk (`data`, already on her) as
 * cloth hangs over a bust: from the fullest of it, down at `down` (how far it
 * comes in for each meter it falls; small, so it falls nearly straight), in
 * toward the middle at `across` (bridging between the breasts), and back up
 * toward the collar at `up`. Out toward the sides it follows the body, as it
 * did, falling to it from the side of the bust at `fall` (see spread), not
 * folded into the crease under it. Only ever outward: each point is moved
 * forward by as much as the cloth in front of it, inside and out alike, so
 * its hems, turns and layers keep their thickness.
 */
export function hang(data, sex, { down = 0.3, across = 0.35, up = 1.6, out = 4, fall = 0.9, only = (z) => z.on !== 'arm' } = {}) {
  if (sex === 'male') return data;
  const apex = bustOf(sex);
  const { joints } = figureOf(sex);
  const C = 0.005, X0 = -0.2, nx = 81;
  const Y0 = joints.hips[1] - 0.25, Y1 = apex[1] + 0.2, ny = Math.ceil((Y1 - Y0) / C) + 1;
  const front = joints.chest[2] - 0.02;
  const P = data.position, N = data.normal;
  const Z = new Float32Array(nx * ny).fill(-Infinity);
  const cell = (x, y) => [Math.round((x - X0) / C), Math.round((y - Y0) / C)];
  const take = (v) => P[v * 3 + 2] > front && only(data.zones[v] ?? {}) && P[v * 3 + 1] > Y0 && P[v * 3 + 1] < Y1 && Math.abs(P[v * 3]) < -X0;
  const underBust = underBustOf(data, P, apex, front, only);
  // (And the outermost cloth facing any way, the underside of the bust's too: what a fold under it is bridged to.)
  const Zall = new Float32Array(nx * ny).fill(-Infinity);
  for (let v = 0; v < data.count; v++) {
    if (!take(v)) continue;
    const [i, j] = cell(P[v * 3], P[v * 3 + 1]);
    const k = j * nx + i;
    if (P[v * 3 + 2] > Zall[k]) Zall[k] = P[v * 3 + 2];
    if (N[v * 3 + 2] >= 0.2 && P[v * 3 + 2] > Z[k]) Z[k] = P[v * 3 + 2];
  }
  // The envelope: the most any cloth above, beside or below would hold it out.
  const E = new Float32Array(nx * ny).fill(-Infinity);
  const RY = Math.round(0.3 / C), RX = Math.round(0.12 / C);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = X0 + i * C;
      let e = Z[j * nx + i];
      if (e === -Infinity) continue;
      for (let jj = Math.max(0, j - RY); jj < Math.min(ny, j + RY + 1); jj++) {
        const dy = (jj - j) * C;
        const cy = dy > 0 ? down * dy : -up * dy;
        if (cy > 0.2) continue;
        for (let ii = Math.max(0, i - RX); ii < Math.min(nx, i + RX + 1); ii++) {
          const z = Z[jj * nx + ii];
          if (z === -Infinity) continue;
          const xs = X0 + ii * C;
          // From the source toward the middle line costs `across`; away from it, `out`.
          const toward = Math.abs(x) < Math.abs(xs) && Math.sign(x) * Math.sign(xs) >= 0;
          const reach = z - cy - (toward ? across : out) * Math.abs(x - xs);
          if (reach > e) e = reach;
        }
      }
      E[j * nx + i] = e;
    }
  }
  // How far forward each cell's cloth goes, smoothed a little so it rounds into the rest.
  // (The cells are finer than the cloth: most hold no point of it. Those are no part of the smoothing or the
  // reading, `has` says which are; read as 0, they would pull the lift down in a notch wherever they fall.)
  let L = new Float32Array(nx * ny), has = new Uint8Array(nx * ny);
  for (let k = 0; k < L.length; k++) if (Z[k] !== -Infinity) { L[k] = Math.max(0, E[k] - Z[k]); has[k] = 1; }
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float32Array(L.length), got = new Uint8Array(L.length);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let s = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= ny || !has[b * nx + a]) continue;
        s += L[b * nx + a]; n++;
      }
      if (n) { next[j * nx + i] = s / n; got[j * nx + i] = 1; }
    }
    L = next; has = got;
  }
  const lift = (x, y) => {
    const fx = (x - X0) / C, fy = (y - Y0) / C;
    const i = Math.max(0, Math.min(nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(ny - 2, Math.floor(fy)));
    const a = Math.min(1, Math.max(0, fx - i)), b = Math.min(1, Math.max(0, fy - j));
    let s = 0, w = 0;
    for (const [k, wk] of [[j * nx + i, (1 - a) * (1 - b)], [j * nx + i + 1, a * (1 - b)], [(j + 1) * nx + i, (1 - a) * b], [(j + 1) * nx + i + 1, a * b]]) {
      if (has[k]) { s += L[k] * wk; w += wk; }
    }
    return w > 1e-6 ? s / w : 0;
  };
  // The outermost cloth over each cell (null where there is none near).
  const top = (x, y) => {
    const fx = (x - X0) / C, fy = (y - Y0) / C;
    const i = Math.round(fx), j = Math.round(fy);
    let m = -Infinity;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj;
      if (a >= 0 && b >= 0 && a < nx && b < ny) m = Math.max(m, Zall[b * nx + a]);
    }
    return m === -Infinity ? null : m;
  };
  const position = P.slice();
  const moved = new Float32Array(data.count);
  // (Cloth folded into the crease under the bust lies behind `front`; it is taken too, under cloth that is.)
  // (Only under the bust, and toward its middle: elsewhere cloth behind cloth in front of it is going round her.)
  const folded = (v) => underBust(v) && Math.abs(Math.abs(P[v * 3]) - apex[0] + 0.01) < 0.035;
  for (let v = 0; v < data.count; v++) {
    if (!take(v) && !folded(v)) continue;
    const x = P[v * 3], y = P[v * 3 + 1], l = lift(x, y), surface = top(x, y);
    // Faded in from the sides, so the cloth turning round them keeps to the body (by the cloth in front, for a fold).
    const fade = Math.min(1, Math.max(0, (Math.max(P[v * 3 + 2], folded(v) ? surface ?? -Infinity : -Infinity) - front) / 0.03))
      // (And out past the side of the bust, below it: there it is on her ribs, where her arms pass.)
      * (y > apex[1] ? 1 : Math.min(1, Math.max(0, (apex[0] + 0.05 - Math.abs(x)) / 0.03)));
    // A point well under the outermost cloth there (folded into the crease under the bust, say) comes out to it,
    // keeping no more than a hem's depth under it: the cloth bridges the crease, it is not left folded into it.
    const under = surface === null || !folded(v) ? 0 : Math.max(0, surface - P[v * 3 + 2] - 0.006);
    if (!take(v) && !under) continue;
    moved[v] = (l + under * Math.min(1, l / 0.004)) * fade;
    position[v * 3 + 2] += moved[v];
  }
  spread(data, position, moved, { slope: fall, only: underBust });
  return { ...data, position, normal: reshade(data, position, moved) };
}

/**
 * Wraps the front of a close garment (`data`, already on her) as a stretched
 * knit lies over a bust, a sports bra: as a ball of `ball` radius rolled over
 * her front would leave it. It fills what the ball cannot reach (between the
 * breasts, the crease under them, round the nipples) and leaves the rest,
 * every outward curve, where it was. Only ever forward, and only between
 * the fullest of the breasts: out past them it follows her round her sides,
 * as a close knit does, and is not slid along itself into folds (falling to her from the bust at `fall`, see
 * spread, not tucked into the crease under it). Within `hem` of its lowest edge it
 * holds to the body (the band). First it is kept `ease` clear of her skin
 * (made on his flat chest and carried over, it can sink into the tips).
 */
export function wrap(data, sex, { ball = 0.05, hem = 0, ease = 0.0025, fall = 1.6, only = (z) => z.on !== 'arm' } = {}) {
  if (sex === 'male') return data;
  const { joints } = figureOf(sex);
  const apex = bustOf(sex);
  const C = 0.004, X0 = -0.22, nx = Math.round((-2 * X0) / C) + 1;
  // (Over the bust: elsewhere it lies on him much as on her.)
  const P = clear(data, sex, ease, (v) => only(data.zones[v] ?? {}) && data.position[v * 3 + 2] > joints.chest[2] - 0.02
    && Math.abs(Math.abs(data.position[v * 3]) - apex[0]) < 0.05 && Math.abs(data.position[v * 3 + 1] - apex[1]) < 0.07);
  const pushed = new Float32Array(data.count);
  for (let v = 0; v < data.count; v++) pushed[v] = Math.hypot(P[v * 3] - data.position[v * 3], P[v * 3 + 1] - data.position[v * 3 + 1], P[v * 3 + 2] - data.position[v * 3 + 2]);
  const front = joints.chest[2] - 0.02;
  let Y0 = Infinity, Y1 = -Infinity;
  const take = (v) => P[v * 3 + 2] > front && only(data.zones[v] ?? {}) && Math.abs(P[v * 3]) < -X0;
  const underBust = underBustOf(data, P, apex, front, only);
  for (let v = 0; v < data.count; v++) if (take(v)) { Y0 = Math.min(Y0, P[v * 3 + 1]); Y1 = Math.max(Y1, P[v * 3 + 1]); }
  if (Y0 > Y1) return data;
  const pad = Math.ceil(ball / C) + 2;
  Y0 -= pad * C; Y1 += pad * C;
  const ny = Math.ceil((Y1 - Y0) / C) + 1;
  // How far forward the cloth is, cell by cell (its outermost layer).
  const Z = new Float32Array(nx * ny).fill(-Infinity);
  for (let v = 0; v < data.count; v++) {
    if (!take(v)) continue;
    const k = Math.round((P[v * 3 + 1] - Y0) / C) * nx + Math.round((P[v * 3] - X0) / C);
    if (P[v * 3 + 2] > Z[k]) Z[k] = P[v * 3 + 2];
  }
  // Carried on past its edges and into its gaps, as it was going, so the ball rolls off them as it would off more of it.
  const F = Z.slice();
  for (let pass = 0; pass < pad; pass++) {
    const was = F.slice();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (was[j * nx + i] !== -Infinity) continue;
      let s = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= ny || was[b * nx + a] === -Infinity) continue;
        s += was[b * nx + a]; n++;
      }
      if (n) F[j * nx + i] = s / n;
    }
  }
  // The ball rolled over it: the highest it rests at over each cell (a dilation), then where its front reaches (an erosion).
  const r = Math.ceil(ball / C), cap = [];
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const d2 = (di * di + dj * dj) * C * C;
    if (d2 <= ball * ball) cap.push([di, dj, Math.sqrt(ball * ball - d2)]);
  }
  const D = new Float32Array(nx * ny).fill(-Infinity);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let m = -Infinity;
    for (const [di, dj, h] of cap) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const z = F[b * nx + a] + h;
      if (z > m) m = z;
    }
    D[j * nx + i] = m;
  }
  const L = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (F[k] === -Infinity) continue;
    let m = Infinity;
    for (const [di, dj, h] of cap) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const z = D[b * nx + a] - h;
      if (z < m) m = z;
    }
    L[k] = m === Infinity ? 0 : Math.max(0, m - F[k]);
  }
  // As far as the cloth there faces forward (by its slope, so every layer of it, a turned hem's too, moves as one).
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i;
    const gx = (F[k + 1] - F[k - 1]) / (2 * C), gy = (F[k + nx] - F[k - nx]) / (2 * C);
    if (!Number.isFinite(gx) || !Number.isFinite(gy)) { L[k] = 0; continue; }
    const t = Math.min(1, Math.max(0, (1 / Math.hypot(1, gx, gy) - 0.25) / 0.35));
    L[k] *= t * t * (3 - 2 * t);
  }
  const at = (G, x, y) => {
    const fx = (x - X0) / C, fy = (y - Y0) / C;
    const i = Math.max(0, Math.min(nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(ny - 2, Math.floor(fy)));
    const a = Math.min(1, Math.max(0, fx - i)), b = Math.min(1, Math.max(0, fy - j));
    return (G[j * nx + i] * (1 - a) + G[j * nx + i + 1] * a) * (1 - b) + (G[(j + 1) * nx + i] * (1 - a) + G[(j + 1) * nx + i + 1] * a) * b;
  };
  // The outermost cloth, where there is any (its gaps and beyond as carried on), for how deep under it each point is.
  const top = F.map((z) => (z === -Infinity ? 0 : z));
  const low = Y0 + pad * C;
  const position = P.slice();
  const moved = new Float32Array(data.count);
  for (let v = 0; v < data.count; v++) {
    if (!take(v)) continue;
    const fade = Math.min(1, Math.max(0, (P[v * 3 + 2] - front) / 0.03))
      * Math.min(1, Math.max(0, (apex[0] + 0.015 - Math.abs(P[v * 3])) / 0.025))
      * (hem ? Math.min(1, Math.max(0, (P[v * 3 + 1] - low - hem) / hem)) : 1);
    // Up to the wrapped surface, a point under the outermost cloth (in a crease, a turned hem) keeping no more than a
    // hem's depth under it: the cloth in the crease comes out to bridge it, not left folded in.
    const x = P[v * 3], y = P[v * 3 + 1], surface = at(top, x, y);
    const under = Math.min(Math.max(0, surface - P[v * 3 + 2]), 0.006);
    // (Only where the wrap lifts it: elsewhere, at her sides say, cloth behind is just more of the cloth going round.)
    const l = at(L, x, y);
    moved[v] = Math.max(0, surface + l - under - P[v * 3 + 2]) * Math.min(1, l / 0.004) * fade;
    position[v * 3 + 2] += moved[v];
  }
  spread(data, position, moved, { slope: fall, only: underBust, from: P });
  for (let v = 0; v < data.count; v++) moved[v] += pushed[v];
  return { ...data, position, normal: reshade(data, position, moved) };
}

/**
 * The points of `data` that `which` picks, kept `ease` out from her skin
 * (along the skin's normal) where they face the way it does: the cloth's
 * outer side. A copy of the positions.
 */
function clear(data, sex, ease, which) {
  const { pos, faces } = bodyLevel(1, sex);
  const n = new Float32Array(pos.length);
  for (let f = 0; f < faces.length; f += 4) {
    const [a, b, c, d] = [faces[f], faces[f + 1], faces[f + 2], faces[f + 3]];
    const u = [pos[c * 3] - pos[a * 3], pos[c * 3 + 1] - pos[a * 3 + 1], pos[c * 3 + 2] - pos[a * 3 + 2]];
    const w = [pos[d * 3] - pos[b * 3], pos[d * 3 + 1] - pos[b * 3 + 1], pos[d * 3 + 2] - pos[b * 3 + 2]];
    const q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const v of [a, b, c, d]) { n[v * 3] += q[0]; n[v * 3 + 1] += q[1]; n[v * 3 + 2] += q[2]; }
  }
  const CELL = 0.01, cells = new Map();
  const key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  for (let v = 0; v < pos.length / 3; v++) {
    if (pos[v * 3 + 1] < 0.9 || pos[v * 3 + 1] > 1.5) continue;
    const k = key(Math.floor(pos[v * 3] / CELL), Math.floor(pos[v * 3 + 1] / CELL), Math.floor(pos[v * 3 + 2] / CELL));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(v);
  }
  const P = data.position.slice(), N = data.normal;
  for (let v = 0; v < data.count; v++) {
    if (!which(v)) continue;
    const p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    const cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL), cz = Math.floor(p[2] / CELL);
    let best = -1, bd = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      for (const s of cells.get(key(cx + i, cy + j, cz + k)) ?? []) {
        const d = (pos[s * 3] - p[0]) ** 2 + (pos[s * 3 + 1] - p[1]) ** 2 + (pos[s * 3 + 2] - p[2]) ** 2;
        if (d < bd) { bd = d; best = s; }
      }
    }
    if (best < 0) continue;
    const l = Math.hypot(n[best * 3], n[best * 3 + 1], n[best * 3 + 2]) || 1;
    const sn = [n[best * 3] / l, n[best * 3 + 1] / l, n[best * 3 + 2] / l];
    if (sn[0] * N[v * 3] + sn[1] * N[v * 3 + 1] + sn[2] * N[v * 3 + 2] <= 0) continue;
    const d = (p[0] - pos[best * 3]) * sn[0] + (p[1] - pos[best * 3 + 1]) * sn[1] + (p[2] - pos[best * 3 + 2]) * sn[2];
    if (d < ease) for (let c = 0; c < 3; c++) P[v * 3 + c] += sn[c] * (ease - d);
  }
  return P;
}

/**
 * The cloth of `data` (at `P`) round and under a bust whose fullest is `apex`: from a little above it to well
 * below, in front and no further out than its side (not over the shoulders, not round her flanks, not
 * behind). Where hang and wrap carry the cloth out over the crease under it.
 */
function underBustOf(data, P, apex, front, only) {
  return (v) => only(data.zones[v] ?? {}) && P[v * 3 + 1] < apex[1] + 0.03 && P[v * 3 + 1] > apex[1] - 0.2
    && P[v * 3 + 2] > Math.max(front, apex[2] - 0.15) && Math.abs(P[v * 3]) < apex[0] + 0.04;
}

/**
 * Cloth lifted off the body (by `moved`, forward: hang and wrap) carries the cloth beside and below it out
 * with it, as cloth does: each point is lifted at least as far as any point next to it, less `slope` for each
 * meter between them, so where the lifting stops (round the side of a bust, under it) the cloth falls back to
 * the body in a slope instead of a fold. Only sideways and down (above, the lift is the garment's own), and
 * only over the points `only` picks; never lowered. Its points as they were made (`from`) say what is next
 * to what and how far; `position` and `moved` are changed in place.
 */
function spread(data, position, moved, { slope, only, from = data.position }) {
  const n = data.count, I = data.index;
  // The same point in two vertices (a seam of the UVs) is one point.
  const weld = new Map(), id = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    const k = `${Math.round(from[v * 3] * 2e4)},${Math.round(from[v * 3 + 1] * 2e4)},${Math.round(from[v * 3 + 2] * 2e4)}`;
    if (!weld.has(k)) weld.set(k, v);
    id[v] = weld.get(k);
  }
  const ok = new Uint8Array(n);
  for (let v = 0; v < n; v++) if (only(v)) ok[id[v]] = 1;
  const lift = new Float32Array(n);
  for (let v = 0; v < n; v++) lift[id[v]] = Math.max(lift[id[v]], moved[v]);
  // Each edge once, the higher end first: from it the lift goes down, or across.
  const edges = new Set();
  for (let t = 0; t < I.length; t += 3) {
    for (const [a0, b0] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]], [I[t + 2], I[t]]]) {
      const a = id[a0], b = id[b0];
      if (a === b || !ok[a] || !ok[b]) continue;
      edges.add(a < b ? a * n + b : b * n + a);
    }
  }
  const list = [...edges].map((e) => {
    const a = Math.floor(e / n), b = e % n;
    const d = Math.hypot(from[a * 3] - from[b * 3], from[a * 3 + 1] - from[b * 3 + 1], from[a * 3 + 2] - from[b * 3 + 2]);
    const rise = from[b * 3 + 1] - from[a * 3 + 1];
    // (Up a slope steeper than it goes across, it does not carry: that is the garment's own.)
    return { a, b, cost: slope * d, ab: rise < d * 0.7, ba: -rise < d * 0.7 };
  });
  for (let pass = 0; pass < 60; pass++) {
    let changed = false;
    for (const { a, b, cost, ab, ba } of list) {
      if (ab && lift[a] - cost > lift[b] + 1e-6) { lift[b] = lift[a] - cost; changed = true; }
      if (ba && lift[b] - cost > lift[a] + 1e-6) { lift[a] = lift[b] - cost; changed = true; }
    }
    if (!changed) break;
  }
  for (let v = 0; v < n; v++) {
    const more = lift[id[v]] - moved[v];
    if (!ok[id[v]] || more <= 0) continue;
    position[v * 3 + 2] += more;
    moved[v] += more;
  }
}

/**
 * Normals for the points `moved` (by how far): the surface's own, from its
 * triangles, the points at one place shared (so a seam of the UVs shows no
 * crease), blended in as far as each was moved.
 */
function reshade(data, P, moved, facing = data.normal) {
  const acc = new Float32Array(P.length);
  const weld = new Map(), id = new Uint32Array(data.count);
  for (let v = 0; v < data.count; v++) {
    const k = `${Math.round(P[v * 3] * 2e4)},${Math.round(P[v * 3 + 1] * 2e4)},${Math.round(P[v * 3 + 2] * 2e4)}`;
    if (!weld.has(k)) weld.set(k, v);
    id[v] = weld.get(k);
  }
  const I = data.index;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (!(moved[a] || moved[b] || moved[c])) continue;
    const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]];
    const e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) acc[id[v] * 3 + k] += n[k];
  }
  const normal = data.normal.slice();
  for (let v = 0; v < data.count; v++) {
    if (!moved[v]) continue;
    const o = id[v] * 3, l = Math.hypot(acc[o], acc[o + 1], acc[o + 2]);
    if (!(l > 0)) continue;
    // Facing the way it faced (a hem turned in faces in).
    const s = acc[o] * facing[v * 3] + acc[o + 1] * facing[v * 3 + 1] + acc[o + 2] * facing[v * 3 + 2] < 0 ? -1 : 1;
    const k = Math.min(1, moved[v] / 0.004);
    const n = [0, 1, 2].map((i) => normal[v * 3 + i] * (1 - k) + (s * acc[o + i] / l) * k);
    const m = Math.hypot(...n) || 1;
    for (let i = 0; i < 3; i++) normal[v * 3 + i] = n[i] / m;
  }
  return normal;
}

/**
 * Let the front and sides of the garment span the rib cage as one panel.
 * Nearest-skin transfers jump from the ribs to the underside of the bust,
 * folding adjacent rows back on themselves. Use a continuous deformation
 * in pattern space, shared by the fabric and its pockets, buttons and seams.
 * Fade into the ordinary fit across the shoulders, waist and back.
 */
export function fairChest(pattern, fitted, sex, { closeCut, sleeveless, hemEase }) {
  const P = pattern.position, Q = fitted.position, position = Q.slice();
  const moved = new Float32Array(fitted.count);
  const apex = bustOf(sex);
  const rise = figureOf(sex).joints.hips[1] - figureOf('male').joints.hips[1];
  const bell = (v) => Math.exp(-v * v);
  for (let v = 0; v < fitted.count; v++) {
    const i = 3 * v, x = P[i], y = P[i + 1], z = P[i + 2], side = Math.abs(x);
    // Preserve the flare over the waistband on the shorter fitted tops.
    const waist = closeCut ? smooth(1.064, 1.163, y) : smooth(0.994, 1.096, y);
    // Sleeveless edges are cut on the body. Keep the original armhole
    // and strap fit where they border exposed skin.
    const armhole = sleeveless ? 0.15 * smooth(0.083, 0.135, side) : 0;
    const shoulder = smooth(1.447 - armhole, 1.355 - armhole, y);
    const fade = waist * shoulder
      * smooth(0.202, 0.155, side) * smooth(-0.063, 0.012, z);
    // Leave room for the shirt underneath a cropped jacket and for the
    // hips under a ribbed band. Keep the adjoining sleeve at its own width.
    if (hemEase && pattern.zones[v]?.on !== 'arm') {
      const ease = hemEase * smooth(1.182, 1.03, y) * smooth(0.217, 0.17, side);
      const dx = Q[i], dz = Q[i + 2] - 0.03;
      const r = Math.max(0.09, Math.hypot(dx, dz));
      position[i] += ease * dx / r;
      position[i + 2] += ease * dz / r;
      moved[v] = ease;
    }
    if (!fade) continue;
    // Near the shoulder the armhole narrows. Keep the seam on the outer
    // curve by applying the same scale to every point at that height.
    const height = y + rise;
    const fullness = bell((height - apex[1]) / (height < apex[1] ? 0.177 : 0.089));
    const width = (closeCut ? 0.79 : 0.839) + 0.093 * smooth(1.039, 1.18, height) - 0.059 * smooth(1.19, 1.285, height);
    const front = smooth(-0.038, 0.103, z);
    const cup = bell((side - apex[0]) / 0.071);
    const drape = 0.01 + fullness * (0.009 + 0.017 * cup);
    const bridge = 0.014 * bell((height - apex[1] + 0.075) / 0.078) * smooth(0.05, 0.127, side);
    position[i] += fade * (x * width - Q[i]);
    position[i + 1] += fade * (height - Q[i + 1]);
    position[i + 2] += fade * (z + front * (drape + bridge) * (closeCut ? 0.32 : 1) - Q[i + 2]);
    moved[v] = Math.max(moved[v], fade);
  }
  // Use the original pattern for facing. The intermediate projection can
  // flip individual normals where adjacent rows had crossed.
  return { ...fitted, position, normal: reshade(fitted, position, moved, pattern.normal) };
}

/**
 * The waist seam has two mating surfaces. Transfer both to the same
 * oval in the fitted figure, with the blouse just inside the waistband.
 * The back blends out below the band to leave room for the seat.
 */
export function fitWaist(data, hips) {
  const position = data.position.slice(), moved = new Float32Array(data.count);
  const skinIndex = data.skinIndex.slice(), skinWeight = data.skinWeight.slice();
  for (let v = 0; v < data.count; v++) {
    const i = v * 3, x = position[i], y = position[i + 1], z = position[i + 2];
    const panel = data.zones[v]?.on === 'skirtPanel';
    const k = smooth(0.895, 0.951, y) * smooth(1.065, 0.997, y);
    if (!k) continue;
    const down = smooth(0.993, 0.892, y);
    const a = 0.139 + 0.035 * down, b = 0.109 + 0.021 * down;
    const dz = z - (0.039 - 0.016 * down);
    const r = Math.hypot(x / a, dz / b);
    if (r < 0.3) continue;
    const offset = panel ? 0.005 : -0.004 - 0.012 * smooth(0.982, 0.922, y);
    position[i] += k * ((a + offset) * x / (a * r) - x);
    position[i + 2] += k * ((b + offset) * dz / (b * r) - dz);
    moved[v] = k;
    // Bind the tucked edge and waistband together at the pelvis.
    if (y < 0.998 && !panel) {
      skinIndex[4 * v] = hips;
      skinWeight.fill(0, 4 * v, 4 * v + 4);
      skinWeight[4 * v] = 1;
    }
  }
  return { ...data, position, skinIndex, skinWeight, normal: reshade(data, position, moved) };
}

/**
 * Fit the final cut over the actual shirt and knit. The skin's lift map
 * doesn't include separate rib bands, hems or the way cloth bridges the
 * chest after fitting. Measure in rings on the torso, then move the shell,
 * facings, pockets and fasteners by the same smooth field. Done per cut,
 * never per frame. Leave the sleeves and collar at their own radii.
 */
export function fitLayers(data, under, sex) {
  if (!under.length) return data;
  const top = figureOf(sex).joints.shoulder[1] + 0.095, low = top - 0.72;
  const rows = 48, cols = 64, step = (top - low) / rows;
  const field = () => table(low, top, rows, cols, () => 0);
  const inside = field(), ease = field();
  function sample(mesh, write) {
    const p = mesh.position;
    for (let v = 0; v < mesh.count; v++) {
      const i = v * 3, x = p[i], y = p[i + 1], z = p[i + 2] - SHIRT_Z;
      if (y < low || y > top || mesh.zones[v].on === 'arm') continue;
      const r = Math.hypot(x, z), a = Math.atan2(x, z);
      if (r < 0.065 || r > 0.26) continue;
      // Ignore inward-facing returns. Moving them independently would
      // flatten the fold and add its entire width to the outer layer.
      if (mesh.normal[i] * x + mesh.normal[i + 2] * z < 0.25 * r) continue;
      const row = Math.round((y - low) / step);
      const col = Math.round(cols * a / (2 * Math.PI)) + cols;
      write(row, col, r, y, a);
    }
  }
  // Bridge sparse rows of the mesh without inflating each fold into a
  // bump. A point contributes less to the neighboring cells than its own.
  function spread(grid, row, col, value) {
    for (let dy = -2; dy <= 2; dy++) {
      if (row + dy < 0 || row + dy > rows) continue;
      for (let dx = -2; dx <= 2; dx++) {
        const n = (row + dy) * cols + (col + dx) % cols;
        grid.R[n] = Math.max(grid.R[n], value - 0.002 * (dx * dx + dy * dy));
      }
    }
  }
  for (const mesh of under) sample(mesh, (i, j, r) => spread(inside, i, j, r));
  sample(data, (i, j, r, y, a) => {
    const gap = inside.at(y, a) + 0.009 - r;
    if (gap > 0) spread(ease, i, j, Math.min(0.045, gap));
  });
  // Filter the displacement, not the garment, so seams retain their depth.
  for (let pass = 0; pass < 4; pass++) {
    const p = ease.R.slice();
    for (let i = 1; i < rows; i++) for (let j = 0; j < cols; j++) {
      const k = i * cols + j;
      ease.R[k] = (2 * p[k] + p[k - cols] + p[k + cols] +
        p[i * cols + (j + 1) % cols] + p[i * cols + (j + cols - 1) % cols]) / 6;
    }
  }
  const position = data.position.slice(), moved = new Float32Array(data.count);
  for (let v = 0; v < data.count; v++) {
    const i = v * 3, x = position[i], y = position[i + 1], z = position[i + 2] - SHIRT_Z;
    if (data.zones[v].on === 'arm' || y >= top) continue;
    const d = ease.at(y, Math.atan2(x, z)) * smooth(top, top - 0.072, y)
      * smooth(0.21, 0.163, Math.abs(x) * smooth(top - 0.23, top - 0.12, y));
    const k = d / Math.max(0.065, Math.hypot(x, z));
    position[i] += k * x;
    position[i + 2] += k * z;
    moved[v] = d;
  }
  return { ...data, position, normal: reshade(data, position, moved) };
}
