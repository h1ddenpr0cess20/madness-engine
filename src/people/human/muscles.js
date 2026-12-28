import { skinDual } from '../../models/rig.js';

/**
 * What a face does that no bone of it does: the cheeks lifted and blown out, the nose wrinkled, the inner and the outer
 * ends of the brows each on their own, the chin pushed up. Each is a patch of skin and which way it goes; `poseFace`
 * says how hard each is pulled (`skeleton.pull`), and `skinFace` moves the skin so before its bones do. It is worked
 * out from where the bones of the face are, so it goes on any head that has them (the human's, the heroes', a game's).
 */

const pair = (name, of) => ['L', 'R'].map((S) => [name + S, S === 'L' ? 1 : -1, of]);
/**
 * Where each is and where it goes, from the joints of a face: `at` [x, y] and `r`, how far about it is felt [x, y, z],
 * and `go` (x: outward), all in the human's meters: another's are to the width of the mouth.
 */
const MUSCLES = [
  // Smiling: the apple of the cheek up and out under the eye.
  ...pair('cheek', ({ corner, y }) => ({ at: [corner * 1.5, y.mouth + 0.52 * (y.eye - y.mouth)], r: [0.0165, 0.0165, 0.022], go: [0.0016, 0.0058, 0.0034] })),
  // Blown out, or (less than nothing) sucked in.
  ...pair('puff', ({ corner, y }) => ({ at: [corner * 1.75, y.mouth + 0.002], r: [0.019, 0.019, 0.03], go: [0.0085, 0, 0.0045] })),
  // The side of the nose and the lip under it drawn up: disgust, or a snarl.
  ...pair('sneer', ({ corner, y }) => ({ at: [corner * 0.62, y.mouth + 0.36 * (y.eye - y.mouth)], r: [0.0085, 0.014, 0.016], go: [0.0006, 0.0052, 0.0012] })),
  // The brow's inner end up (worry, grief) or down and in (a scowl), and its outer end up or down.
  ...pair('browIn', ({ brow, y }) => ({ at: [brow * 0.42, y.brow + 0.002], r: [0.0115, 0.0105, 0.018], go: [0.0002, 0.0062, 0.001], down: [0.0026, 0.0042, 0.0004] })),
  ...pair('browOut', ({ brow, y }) => ({ at: [brow * 1.32, y.brow - 0.001], r: [0.012, 0.011, 0.018], go: [0.0002, 0.006, 0.0006] })),
  // The chin bunched up under the lip.
  ['chin', 0, ({ y, corner }) => ({ at: [0, y.mouth - 1.05 * corner], r: [0.015, 0.011, 0.018], go: [0, 0.0042, 0.0022] })],
];
export const FACE_MUSCLES = Object.freeze(MUSCLES.map(([name]) => name));

/**
 * The muscles under the skin `rest` ({ position, normal, skinIndex, skinWeight }, at rest) of `skeleton` ({ names, pivots }):
 * `pull(amounts)` puts the rest of it where they have it, and `release()` puts it back. Null, if none are under it.
 * `skip(v)` is for what is not skin: the eyes and the teeth. What lies on the skin (a beard, eye black) says so with `rest.over`, the skin's own rest.
 */
export function musclesOf(rest, { names, pivots }, skip = null) {
  const joint = (name) => pivots[names.indexOf(name)];
  if (!['eyeL', 'browL', 'lipCornerL', 'lipUpper'].every((n) => names.includes(n))) return null;
  const eye = joint('eyeL'), brow = joint('browL'), corner = joint('lipCornerL'), mouth = joint('lipUpper');
  const { position: P, normal: N } = rest, size = (corner[0] - mouth[0]) / 0.0228, middle = mouth[0];
  const face = { corner: corner[0] - middle, brow: brow[0] - middle, eye: eye[0] - middle, y: { mouth: mouth[1], eye: eye[1], brow: brow[1] } };
  // Only what is on the front of the head.
  const back = eye[2] - 0.045 * size, low = mouth[1] - 0.07 * size, high = brow[1] + 0.05 * size, near = [];
  for (let v = 0; v < P.length / 3; v++) if (P[3 * v + 2] > back && P[3 * v + 1] > low && P[3 * v + 1] < high && Math.abs(P[3 * v] - middle) < 0.085 * size && !skip?.(v)) near.push(v);
  if (!near.length) return null;
  // How deep the skin is there: for what lies on it, its own is asked.
  const deep = rest.over?.position ?? P;
  const pulls = [];
  for (const [name, side, of] of MUSCLES) {
    const { at, r, go, down } = of(face), cx = middle + (side || 1) * at[0], cy = at[1], R = r.map((v) => v * size);
    let cz = -Infinity;
    for (let i = 0; i < deep.length; i += 3) if (Math.abs(deep[i] - cx) < 0.007 * size && Math.hypot(deep[i] - cx, deep[i + 1] - cy) < 0.007 * size) cz = Math.max(cz, deep[i + 2]);
    if (cz === -Infinity) cz = mouth[2] - 0.01 * size;
    const list = [], how = [];
    for (const v of near) {
      const x = (P[3 * v] - cx) / R[0], y = (P[3 * v + 1] - cy) / R[1], z = (P[3 * v + 2] - cz) / R[2], d = x * x + y * y + z * z;
      if (d > 5) continue;
      // Felt less and less, and past a couple of its widths not at all.
      const g = Math.exp(-d) - Math.exp(-5);
      list.push(v); how.push(g, 2 * x / R[0] * Math.exp(-d), 2 * y / R[1] * Math.exp(-d), 2 * z / R[2] * Math.exp(-d));
    }
    const way = (d) => [d[0] * side * size, d[1] * size, d[2] * size];
    if (list.length) pulls.push({ name, list: Uint32Array.from(list), how: Float32Array.from(how), go: way(go), down: way(down ?? go) });
  }
  if (!pulls.length) return null;
  // The points that are pulled at the moment, each once, and where they were.
  const count = P.length / 3, stamp = new Uint32Array(count), all = new Uint32Array(count), keptP = new Float32Array(P.length), keptN = new Float32Array(P.length);
  let turn = 1, moved = 0;
  for (const { list } of pulls) for (const v of list) if (!stamp[v]) { stamp[v] = 1; moved++; }
  return {
    count: moved,
    pull(amounts) {
      moved = 0; turn++;
      for (const { name, list, how, go, down } of pulls) {
        const a = amounts[name] ?? 0;
        if (Math.abs(a) < 0.004) continue;
        const d = a < 0 ? down : go, x = d[0] * a, y = d[1] * a, z = d[2] * a;
        for (let i = 0, h = 0; i < list.length; i++, h += 4) {
          const v = list[i], o = 3 * v, g = how[h];
          if (stamp[v] !== turn) {
            stamp[v] = turn; all[moved++] = v;
            keptP[o] = P[o]; keptP[o + 1] = P[o + 1]; keptP[o + 2] = P[o + 2];
            keptN[o] = N[o]; keptN[o + 1] = N[o + 1]; keptN[o + 2] = N[o + 2];
          }
          P[o] += x * g; P[o + 1] += y * g; P[o + 2] += z * g;
          // The skin's slope there changes with it: n less the slope of what is added along it.
          const k = x * N[o] + y * N[o + 1] + z * N[o + 2];
          N[o] += k * how[h + 1]; N[o + 1] += k * how[h + 2]; N[o + 2] += k * how[h + 3];
        }
      }
      for (let i = 0; i < moved; i++) { const o = 3 * all[i], l = 1 / (Math.sqrt(N[o] * N[o] + N[o + 1] * N[o + 1] + N[o + 2] * N[o + 2]) || 1); N[o] *= l; N[o + 1] *= l; N[o + 2] *= l; }
    },
    release() {
      for (let i = 0; i < moved; i++) { const o = 3 * all[i]; P[o] = keptP[o]; P[o + 1] = keptP[o + 1]; P[o + 2] = keptP[o + 2]; N[o] = keptN[o]; N[o + 1] = keptN[o + 1]; N[o + 2] = keptN[o + 2]; }
      moved = 0;
    },
  };
}

const known = new WeakMap();
/** `skinDual` (models/rig.js), with the muscles of the face pulled as the skeleton says. For skin, brows and beard, and paint; not for what is worn. */
export function skinFace(rest, skeleton, position, normal, only = null, skip = null) {
  const { muscles } = skeleton;
  let any = false;
  if (muscles) for (const name in muscles) if (Math.abs(muscles[name]) >= 0.004) { any = true; break; }
  if (any && !known.has(rest)) known.set(rest, musclesOf(rest, skeleton, skip));
  const under = any ? known.get(rest) : null;
  under?.pull(muscles);
  skinDual(rest, skeleton, position, normal, only);
  under?.release();
}
