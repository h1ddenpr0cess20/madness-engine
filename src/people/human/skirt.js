import { apply, boneAt, dot, sub, turn } from './carry.js';
import { smooth } from './kit.js';

// The front spans the lap. The back is caught under the seat and cannot
// follow a horizontal thigh all the way around the bend into the calf.
// Work in the moving pelvis and thigh frames, including during crossfades.
export function drapeSkirt(m, skeleton, scale) {
  const left = -skeleton.bone('thighL').rot[0], right = -skeleton.bone('thighR').rot[0];
  const lift = 0.065 * scale * smooth(0.55, 1.28, Math.max(left, right)) * smooth(0.22, 0.94, Math.abs(left - right));
  const lap = smooth(0.48, 1.42, Math.min(left, right));
  if (!lift && !lap && Math.max(skeleton.bone('shinL').rot[0], skeleton.bone('shinR').rot[0]) < 0.48) return;
  const side = left > right ? 1 : -1;
  const hips = boneAt(skeleton, 'hips'), up = turn(hips, [0, 1, 0]), forward = turn(hips, [0, 0, 1]);
  const leg = ['L', 'R'].map(s => {
    const name = 'thigh' + s, M = boneAt(skeleton, name);
    const hip = apply(M, skeleton.pivots[skeleton.index.get(name)]);
    const knee = apply(M, skeleton.pivots[skeleton.index.get('shin' + s)]);
    const calf = turn(boneAt(skeleton, 'shin' + s), [0, 0, 1]);
    return { hip, knee, calf, normal: turn(M, [0, 0, 1]), bend: smooth(0.48, 1.32, skeleton.bone('shin' + s).rot[0]) };
  });
  const rest = m.source.position, p = m.position.array;
  for (let v = m.data.skirt.start; v < m.data.count; v++) {
    const zone = m.data.zones[v];
    const i = 3 * v, x = rest[i], y = rest[i + 1];
    const d = lift * smooth(0.85, 0.49, y) * smooth(-0.19, 0.19, side * x);
    for (let a = 0; a < 3; a++) p[i + a] += up[a] * d;
    if (!lap && zone.y > 0.73) continue;
    const { hip, knee, normal, bend } = leg[x >= 0 ? 0 : 1];
    const q = [p[i], p[i + 1], p[i + 2]];
    const front = smooth(0.028, 0.125, zone.z);
    if (front && lap) {
      // Bridge both legs across the center, tapering toward the outer seams.
      const along = dot(sub(q, hip), forward) / scale;
      const depth = 0.122 - 0.031 * smooth(0.08, 0.32, along) - 0.034 * smooth(0.14, 0.225, Math.abs(x));
      const space = depth * scale - dot(sub(q, hip), normal);
      const out = lap * front * smooth(1.035, 0.956, zone.y) * Math.max(0, space);
      for (let a = 0; a < 3; a++) p[i + a] += normal[a] * out;
    } else if (zone.z < 0.028) {
      const back = smooth(0.028, -0.085, zone.z);
      const past = dot(sub(q, knee), forward) + 0.13 * scale;
      const take = lap * bend * back * smooth(0.83, 0.53, zone.y) * Math.max(0, past);
      for (let a = 0; a < 3; a++) p[i + a] += (up[a] * 0.48 - forward[a]) * take;
      // In a run the heel comes up behind the knee. The rear panel
      // must ride up the back of that shin, including the turned hem.
      const hem = (1 - lap) * back * smooth(0.73, 0.56, zone.y) * smooth(0.27, 0.2, Math.abs(x));
      if (!hem) continue;
      const share = smooth(-0.085, 0.085, x);
      for (const [j, { calf, knee, bend }] of leg.entries()) {
        const over = dot(sub(q, knee), calf) + 0.087 * scale;
        const push = hem * bend * (j ? 1 - share : share) * Math.max(0, over);
        for (let a = 0; a < 3; a++) p[i + a] -= calf[a] * push;
      }
    }
  }
}
