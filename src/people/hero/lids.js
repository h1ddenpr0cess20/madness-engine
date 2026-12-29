/** How far `poseFace` (../human/face.js) turns the upper lid and the lower one to shut an eye, in radians. */
export const SHUT = Object.freeze([0.62, 0.18]);
const STEP = 0.0015, WAYS = 9;

/**
 * Lids that meet. All of a lid is turned about the eye by one bone, and the corners of the lids go with it less than the middle of them does: turned far
 * enough to shut the corners, the middle of the upper lid goes on into the cheek and drags its lashes down there. So how closely each point follows its lid's
 * bone is set, column by column across the eye, by how far apart the lids are there; and how far the bones are turned altogether is given back,
 * as a part of SHUT, for `poseFace` to go by (`skeleton.lids`).
 *
 * `skin` is the surface of the face ({ position, normal, skinIndex, skinWeight }, at rest), and `along` what is on its lids, which goes with them: the lashes.
 */
export function meetLids(skin, along, skeleton) {
  const sides = ['L', 'R'].map((S) => {
    const [eye, up, low] = ['eye', 'lidUp', 'lidLow'].map((n) => skeleton.names.indexOf(n + S)), c = skeleton.pivots[eye];
    // The edge of each lid in every column: the farthest of it, toward the other, that still faces out.
    const edges = [new Map(), new Map()];
    for (let v = 0; v < skin.position.length / 3; v++) {
      const x = skin.position[3 * v] - c[0], y = skin.position[3 * v + 1] - c[1], z = skin.position[3 * v + 2] - c[2], r = Math.hypot(x, y, z);
      if (z < 0.004 || r > 0.024 || (skin.normal[3 * v] * x + skin.normal[3 * v + 1] * y + skin.normal[3 * v + 2] * z) / r < 0.35) continue;
      [up, low].forEach((bone, i) => {
        const w = follows(skin, v, bone); if (w < 0.03) return;
        const key = Math.round(x / STEP), all = edges[i].get(key) ?? []; all.push({ angle: Math.atan2(y, z), w }); edges[i].set(key, all);
      });
    }
    // (An edge is as thick as a lid is, and its front goes with the bone the most.)
    edges.forEach((e, i) => { for (const [key, all] of e) { const angle = i ? Math.max(...all.map((p) => p.angle)) : Math.min(...all.map((p) => p.angle)); e.set(key, { angle, w: Math.max(...all.filter((p) => Math.abs(p.angle - angle) < 0.05).map((p) => p.w)) }); } });
    // How much of the whole turn there would bring them together, and so how much more or less than they do they are to follow.
    const share = new Map();
    for (const [key, a] of edges[0]) { const b = edges[1].get(key); if (b && a.angle > b.angle) share.set(key, Math.min(1.5, (a.angle - b.angle) / (SHUT[0] * a.w + SHUT[1] * b.w))); }
    return { c, up, low, share };
  });
  if (sides.some((s) => s.share.size < 5)) return 1;
  // Smooth across the eye, and the same beyond the last of it.
  for (const s of sides) {
    const keys = [...s.share.keys()].sort((a, b) => a - b), at = (x) => { let sum = 0, all = 0; for (const k of keys) { const d = (x / STEP - k) / 1.6, w = Math.exp(-d * d); sum += w * s.share.get(k); all += w; } return all > 1e-6 ? sum / all : s.share.get(x < 0 ? keys[0] : keys.at(-1)); };
    s.at = (x) => at(Math.max(keys[0] * STEP, Math.min(keys.at(-1) * STEP, x)));
  }
  const middle = sides.flatMap((s) => Array.from({ length: WAYS }, (_, i) => s.at((i / (WAYS - 1) - 0.5) * 0.012))).reduce((a, b) => a + b, 0) / (2 * WAYS), shut = Math.min(1, middle);
  for (const surface of [skin, ...along]) for (let v = 0; v < surface.position.length / 3; v++) for (const s of sides) for (const bone of [s.up, s.low]) {
    const w = follows(surface, v, bone); if (w <= 0) continue;
    const next = Math.min(1, w * s.at(surface.position[3 * v] - s.c[0]) / shut), left = 1 - w;
    for (let i = 4 * v; i < 4 * v + 4; i++) surface.skinWeight[i] *= surface.skinIndex[i] === bone ? next / w : left > 1e-4 ? (1 - next) / left : 0;
    // (What is all the lid's has nothing else to hold it: the head has the rest of it.)
    if (left <= 1e-4 && next < 1) { let i = 4 * v; while (i < 4 * v + 3 && surface.skinWeight[i] > 0) i++; surface.skinIndex[i] = skeleton.parents[bone]; surface.skinWeight[i] = 1 - next; }
  }
  return shut;
}

function follows({ skinIndex, skinWeight }, v, bone) { let w = 0; for (let i = 4 * v; i < 4 * v + 4; i++) if (skinIndex[i] === bone) w += skinWeight[i]; return w; }
