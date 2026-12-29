/**
 * How thick he is, so that nothing goes through him. Each part of him is a stack of slices, and each slice says how far out he goes each way round:
 * taken from the model as it stands at rest, clothes and all, and carried with the bone.
 */
const SLICES = 16, TURNS = 32, TAU = Math.PI * 2;
export const partOf = (n) => { const S = n.at(-1); if (/^(thumb|index|middle|ring|pinky|hand)/.test(n)) return `hand${S}`; if (/^toes/.test(n)) return `foot${S}`; if (/^(head|jaw|tongue|lip|eye|lid|brow)/.test(n)) return 'head'; if (/^clavicle/.test(n)) return 'chest'; return n === 'root' || n === 'Mantle' ? null : n; };

/** { parts, deep(part, q) → { d, out } or null, points(part, n) → [{ bone, rest }] } of createTrainer's `man`. */
export function createFlesh(man) {
  const k = man.skeleton, parts = {};
  man.group.traverse((m) => {
    const s = m.userData.surface; if (!m.isMesh || !m.visible || !s || /Iris|Brows|Groom|hems|laces|flash/.test(m.name)) return;
    for (let i = 0; i < s.position.length / 3; i++) { let b = 0; for (let j = 1; j < 4; j++) if (s.skinWeight[4 * i + j] > s.skinWeight[4 * i + b]) b = j; if (s.skinWeight[4 * i + b] < 0.55) continue; const bone = k.names[s.skinIndex[4 * i + b]], part = partOf(bone); if (part) (parts[part] ??= []).push({ bone: k.index.get(bone), p: [s.position[3 * i], s.position[3 * i + 1], s.position[3 * i + 2]], s, i }); }
  });
  const shape = {}; for (const [name, list] of Object.entries(parts)) {
    let lo = 9, hi = -9; for (const { p } of list) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    const at = (y) => Math.min(SLICES - 1, Math.floor(((y - lo) / (hi - lo)) * SLICES)), box = Array.from({ length: SLICES }, () => [9, -9, 9, -9]);
    for (const { p } of list) { const b = box[at(p[1])]; b[0] = Math.min(b[0], p[0]); b[1] = Math.max(b[1], p[0]); b[2] = Math.min(b[2], p[2]); b[3] = Math.max(b[3], p[2]); }
    const mid = box.map((b, i) => { const q = b[0] < 9 ? b : box[i - 1] ?? box[i + 1]; return [(q[0] + q[1]) / 2, (q[2] + q[3]) / 2]; }), far = mid.map(() => new Float64Array(TURNS));
    for (const { p } of list) { const s = at(p[1]), x = p[0] - mid[s][0], z = p[2] - mid[s][1], t = Math.floor((Math.atan2(z, x) / TAU + 1) * TURNS) % TURNS; far[s][t] = Math.max(far[s][t], Math.hypot(x, z)); }
    for (const o of far) { const was = [...o]; for (let t = 0; t < TURNS; t++) if (!was[t]) for (let d = 1; d < 9 && !o[t]; d++) { const near = [was[(t + d) % TURNS], was[(t + TURNS - d) % TURNS]].filter(Boolean); if (near.length) o[t] = Math.min(...near); } }
    shape[name] = { bone: k.index.get(name), lo, hi, mid, far };
  }
  /** How deep the point `q` of the posed body is in `part`, and the way out; null if it is outside. */
  function deep(part, q) {
    const { bone, lo, hi, mid, far } = shape[part], M = k.matrices, o = 12 * bone, x = q[0] - M[o + 3], y = q[1] - M[o + 7], z = q[2] - M[o + 11], ry = M[o + 1] * x + M[o + 5] * y + M[o + 9] * z; if (ry <= lo || ry >= hi) return null;
    const rx = M[o] * x + M[o + 4] * y + M[o + 8] * z, rz = M[o + 2] * x + M[o + 6] * y + M[o + 10] * z, f = Math.min(SLICES - 1.0001, Math.max(0, ((ry - lo) / (hi - lo)) * SLICES - 0.5)), s = Math.floor(f), u = f - s, cx = mid[s][0] * (1 - u) + mid[s + 1][0] * u, cz = mid[s][1] * (1 - u) + mid[s + 1][1] * u;
    const dx = rx - cx, dz = rz - cz, r = Math.hypot(dx, dz), g = (Math.atan2(dz, dx) / TAU + 1) * TURNS - 0.5, t = Math.floor(g), w = g - t, a = (t + TURNS) % TURNS, b = (a + 1) % TURNS, R = (far[s][a] * (1 - w) + far[s][b] * w) * (1 - u) + (far[s + 1][a] * (1 - w) + far[s + 1][b] * w) * u;
    const d = Math.min(R - r, ry - lo, hi - ry); if (d <= 0) return null; const ux = dx / (r || 1), uz = dz / (r || 1); return { d, out: [M[o] * ux + M[o + 2] * uz, M[o + 4] * ux + M[o + 6] * uz, M[o + 8] * ux + M[o + 10] * uz] };
  }
  /** About `n` points of the outside of `part`, spread over it. */
  function points(part, n) { const list = parts[part], out = [list[0]]; const far = list.map(() => 9); while (out.length < n) { let best = 0; const l = out.at(-1).p; for (let i = 0; i < list.length; i++) { const p = list[i].p, d = (p[0] - l[0]) ** 2 + (p[1] - l[1]) ** 2 + (p[2] - l[2]) ** 2; if (d < far[i]) far[i] = d; if (far[i] > far[best]) best = i; } out.push(list[best]); } return out.map(({ bone, p, s, i }) => ({ bone, rest: p, s, i })); }
  return { parts: Object.keys(shape), deep, points };
}
