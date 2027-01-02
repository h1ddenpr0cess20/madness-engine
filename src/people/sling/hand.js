/** Turns and hands for what is worn on a strap: small 3×3 (rows) matrices, and any figure's hand read off its skeleton. */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scaled = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** A · B. */
export const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
export const transpose = (A) => [0, 1, 2].map((r) => [A[0][r], A[1][r], A[2][r]]);
/** `v` turned by `R` (and moved by `p`). */
export const applied = (R, v, p = null) => { const q = R.map((r) => dot(r, v)); return p ? add(q, p) : q; };
/** The turn whose columns are a, b and c. */
export const basis = (a, b, c) => [0, 1, 2].map((r) => [a[r], b[r], c[r]]);
/** The turn by `angle` about unit `axis`. */
export function turn([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
}
/** A turn as the rig's angles (Rz·Ry·Rx). */
export const eulerOf = (R) => [Math.atan2(R[2][1], R[2][2]), Math.asin(clamp(-R[2][0], -1, 1)), Math.atan2(R[1][0], R[0][0])];

const quaternion = (R) => {
  const t = R[0][0] + R[1][1] + R[2][2];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(R[2][1] - R[1][2]) / s, (R[0][2] - R[2][0]) / s, (R[1][0] - R[0][1]) / s, s / 4]; }
  const i = R[0][0] > R[1][1] && R[0][0] > R[2][2] ? 0 : R[1][1] > R[2][2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3;
  const s = Math.sqrt(1 + R[i][i] - R[j][j] - R[k][k]) * 2, q = [0, 0, 0, (R[k][j] - R[j][k]) / s];
  q[i] = s / 4; q[j] = (R[j][i] + R[i][j]) / s; q[k] = (R[k][i] + R[i][k]) / s;
  return q;
};
/** The rig's angles `amount` of the way, the short way round, from the angles `from` to the turn `R`. */
export function slerped(from, R, amount) {
  if (amount >= 1) return eulerOf(R);
  const a = quaternion(mul(mul(turn([0, 0, 1], from[2]), turn([0, 1, 0], from[1])), turn([1, 0, 0], from[0]))), b = quaternion(R);
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = d < 0 ? -1 : 1;
  d = Math.min(1, d * sign);
  const w = Math.acos(d), s = Math.sin(w), u = s < 1e-5 ? 1 - amount : Math.sin((1 - amount) * w) / s, v = (s < 1e-5 ? amount : Math.sin(amount * w) / s) * sign;
  const [x, y, z, q] = unit4(a.map((c, i) => c * u + b[i] * v));
  return eulerOf([[1 - 2 * (y * y + z * z), 2 * (x * y - z * q), 2 * (x * z + y * q)], [2 * (x * y + z * q), 1 - 2 * (x * x + z * z), 2 * (y * z - x * q)], [2 * (x * z - y * q), 2 * (y * z + x * q), 1 - 2 * (x * x + y * y)]]);
}
const unit4 = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };

/** Bone `name`'s turn (squared up, if the pose has squashed it) and move. */
export function mat(skeleton, name) {
  const o = skeleton.index.get(name) * 12, M = skeleton.matrices, column = (c) => [M[o + c], M[o + 4 + c], M[o + 8 + c]];
  const a = unit(column(0)), b0 = column(1), b = unit(sub(b0, scaled(a, dot(a, b0)))), c = cross(a, b), pivot = skeleton.pivots[skeleton.index.get(name)];
  const R = basis(a, b, c), at = add(add(add(scaled(column(0), pivot[0]), scaled(column(1), pivot[1])), scaled(column(2), pivot[2])), column(3));
  return { R, p: sub(at, applied(R, pivot)) };
}

const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'];

/**
 * Side `S`'s arm and hand as they are at rest: the joints, the way the hand lies (`axis`: along the fingers, toward the
 * first finger, and out of the palm), and its fingers to bend.
 */
export function handOf(skeleton, S) {
  const at = (n) => skeleton.pivots[skeleton.index.get(n + S)], m = S === 'L' ? 1 : -1;
  const wrist = at('hand'), elbow = at('fore'), shoulder = at('arm');
  const joints = Object.fromEntries(FINGERS.map((f) => {
    const [a, b, c] = [1, 2, 3].map((i) => at(`${f}${i}`));
    // (The rig has no bone at the tip: it is a little further on than the last joint is from the one before.)
    return [f, [a, b, c, add(c, scaled(sub(c, b), f === 'thumb' ? 0.85 : 1.08))]];
  }));
  const along = unit(sub(joints.middle[0], wrist)), across = sub(joints.index[0], joints.pinky[0]);
  const index = unit(sub(across, scaled(along, dot(across, along)))), palm = scaled(cross(along, index), m);
  const bend = Object.fromEntries(FINGERS.map((f) => {
    const [a, , , d] = joints[f], dir = unit(sub(d, a));
    if (f !== 'thumb') return [f, { curl: unit(cross(dir, palm)), spread: scaled(palm, 1) }];
    // The thumb folds over the palm toward the little finger; its root also swings out in front of the palm.
    return [f, { curl: unit(cross(dir, add(scaled(palm, 0.35), scaled(index, -1)))), spread: unit(cross(dir, palm)) }];
  }));
  const chain = (f, js) => {
    // Each joint turns about where the ones before it have carried it.
    const J = joints[f];
    let R = js[0], p = sub(J[0], applied(R, J[0]));
    const out = [J[0]];
    for (let i = 1; i < 3; i++) {
      const q = applied(R, J[i], p);
      out.push(q);
      R = mul(R, js[i]);
      p = sub(q, applied(R, J[i]));
    }
    out.push(applied(R, J[3], p));
    return out;
  };
  const turns = (f, [spread, a, b, c = b * 0.62]) => {
    const { curl, spread: s } = bend[f];
    return [mul(turn(s, spread), turn(curl, a)), turn(curl, b), turn(curl, c)];
  };
  return {
    side: S, wrist, shoulder, upper: Math.hypot(...sub(elbow, shoulder)), lower: Math.hypot(...sub(wrist, elbow)), upperDir: unit(sub(elbow, shoulder)), lowerDir: unit(sub(wrist, elbow)),
    axis: { along, index, palm }, axes: basis(along, index, palm), root: Object.fromEntries(FINGERS.map((f) => [f, joints[f][0]])),
    turns, chain,
    /** Fingers bent by [root, middle, end] radians each, as turns of their bones. */
    curled: (by) => Object.fromEntries(Object.entries(by).map(([f, [a, b, c]]) => [f, turns(f, [0, a, b, c])])),
    tip: (f, bends) => chain(f, bends[f])[3],
    /** A point `t` of the way along the last bone of finger `f`. */
    point: (f, bends, t) => { const j = chain(f, bends[f]); return add(j[2], scaled(sub(j[3], j[2]), t)); },
  };
}

/** Both hands (`handOf`), read again whenever the figure has been given other proportions: () => { L, R }. */
export function handsOf(skeleton) {
  const mine = skeleton.names.map((n, i) => (/^(arm|fore|hand|index|middle|ring|pinky|thumb)[1-3]?[LR]$/.test(n) ? i : -1)).filter((i) => i >= 0);
  let hands = null, was = null;
  return () => {
    const now = mine.map((i) => skeleton.pivots[i]);
    if (!was || now.some((p, i) => p !== was[i] && p.some((v, a) => v !== was[i][a]))) {
      hands = { L: handOf(skeleton, 'L'), R: handOf(skeleton, 'R') };
      was = now;
    }
    return hands;
  };
}

/** How far each joint may go: [spread, root, middle], least and most. */
const LIMITS = { thumb: [[-0.9, 0.9], [-0.5, 0.9], [-0.25, 1.1]], pinky: [[-0.5, 0.5], [-0.35, 1.45], [0.05, 1.75]], other: [[-0.32, 0.32], [-0.35, 1.45], [0.05, 1.75]] };

/**
 * Bends the fingers of `hand`, held at `at` ({ R, p }: from rest to the frame the targets are in), so that their tips come to
 * `targets` by finger name. `inside(p)` is how deep a joint at `p` is in what is held; `start` what an answer near this one found, `fine` how closely.
 * Returns { bends, cost, angles }.
 */
export function solveFingers(hand, at, targets, inside, start = null, fine = true) {
  const bends = {}, angles = {};
  let total = 0;
  for (const [f, to] of Object.entries(targets)) {
    const limits = hand.limits?.[f] ?? hand.limits?.other ?? LIMITS[f] ?? LIMITS.other;
    const cost = (v) => {
      const js = hand.chain(f, hand.turns(f, v)).map((p) => applied(at.R, p, at.p));
      const d = sub(js[3], to);
      let c = dot(d, d);
      for (let i = 1; i < 3; i++) for (const p of [js[i], scaled(add(js[i], js[i + 1]), 0.5)]) c += 6 * inside(p) ** 2;
      return c + 2e-6 * (v[0] ** 2 * 4 + (v[1] - 0.5) ** 2 + (v[2] - 0.9) ** 2);
    };
    let best = start?.[f] ?? null, least = best ? cost(best) : Infinity;
    if (!best) for (const s of [-0.6, 0, 0.6]) for (const a of [0.1, 0.5, 0.85]) for (const b of [0.15, 0.45, 0.8]) {
      const v = [s, a, b].map((t, i) => limits[i][0] + (i ? t : (t + 1) / 2) * (limits[i][1] - limits[i][0])), c = cost(v);
      if (c < least) { least = c; best = v; }
    }
    for (let step = start ? 0.06 : 0.2; step > (fine ? 0.003 : 0.012);) {
      let moved = false;
      for (let i = 0; i < 3; i++) for (const d of [step, -step]) {
        const v = best.slice();
        v[i] = clamp(v[i] + d, ...limits[i]);
        const c = cost(v);
        if (c < least) { least = c; best = v; moved = true; }
      }
      if (!moved) step /= 2;
    }
    bends[f] = hand.turns(f, best);
    angles[f] = best;
    total += least;
  }
  return { bends, cost: total, angles };
}

/**
 * A round thing `r` thick in `hand`, and the fingers round it, in the hand's rest frame: { at (its middle where it is held), dir (its way,
 * toward the thumb), bends, frame }. `slant` is how far it is turned from the fingers toward the thumb.
 */
export function gripRound(hand, r, slant) {
  const { along, index, palm } = hand.axis, size = hand.upper / 0.27, thick = 0.0085 * size;
  const dir = unit(add(scaled(along, Math.cos(slant)), scaled(index, Math.sin(slant))));
  const middle = add(hand.root.index, add(scaled(along, 0.024 * size), scaled(palm, r + 0.013 * size)));
  const off = (p) => { const d = sub(p, middle); return Math.hypot(...sub(d, scaled(dir, dot(d, dir)))); };
  const inside = (p) => Math.max(0, r + thick - off(p));
  const near = (f) => { const d = dot(sub(hand.root[f], middle), index) / dot(dir, index); return add(middle, scaled(dir, d)); };
  // Each finger over it and back under it; the thumb along the side of it, across from the first finger.
  const targets = Object.fromEntries(['index', 'middle', 'ring', 'pinky'].map((f) => [f, add(near(f), add(scaled(palm, (r + thick) * 0.93), scaled(along, -(r + thick) * (f === 'index' ? 0.2 : 0.75))))]));
  const across = unit(cross(palm, dir)), out = scaled(across, dot(across, along) < 0 ? 1 : -1);
  targets.thumb = add(add(middle, scaled(dir, 0.02 * size)), add(scaled(out, (r + thick) * 0.85), scaled(palm, (r + thick) * 0.35)));
  const { bends } = solveFingers(hand, { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], p: [0, 0, 0] }, targets, inside);
  return { at: middle, dir, bends, frame: basis(dir, palm, cross(palm, dir)) };
}

/**
 * A fist round something `r` thick, as gripRound gives it: it lies in the palm along the roots of the fingers, and each finger is closed
 * over it joint by joint, as far as it goes before that part of it is against it. The thumb comes round the other way to meet them.
 */
export function clasp(hand, r) {
  const { along, palm } = hand.axis, size = hand.upper / 0.27, row = sub(hand.root.index, hand.root.pinky);
  const dir = unit(sub(row, scaled(palm, dot(row, palm)))), flesh = [0.0098, 0.0088, 0.0078].map((v) => v * size);
  const roots = scaled(add(hand.root.index, hand.root.pinky), 0.5), middle = add(roots, add(scaled(along, 0.006 * size), scaled(palm, r + 0.0125 * size)));
  const off = (p) => { const d = sub(p, middle); return Math.hypot(...sub(d, scaled(dir, dot(d, dir)))); };
  const bends = {};
  for (const f of ['index', 'middle', 'ring', 'pinky']) {
    const v = [0, 0, 0, 0], most = [1.5, 1.85, 1.35];
    // Side by side, square across it (an open hand's are spread).
    const aslant = (a) => { v[0] = a; const js = hand.chain(f, hand.turns(f, v)); return Math.abs(dot(unit(sub(js[1], js[0])), dir)); };
    let best = 0;
    for (let a = -0.5; a <= 0.5; a += 0.02) if (aslant(a) < aslant(best)) best = a;
    v[0] = best;
    for (let i = 0; i < 3; i++) {
      const clear = (a) => {
        v[i + 1] = a;
        const js = hand.chain(f, hand.turns(f, v));
        // (Not by its own root, which the palm holds where it is.)
        return Math.min(...[0.45, 0.7, 1].map((t) => off(add(js[i], scaled(sub(js[i + 1], js[i]), t))))) - r - flesh[i];
      };
      let low = i ? 0.05 : -0.1, high = low;
      while (high < most[i] && clear(high) > 0) { low = high; high += 0.05; }
      for (let k = 0; k < 8 && high > low; k++) { const mid = (low + high) / 2; if (clear(mid) > 0) low = mid; else high = mid; }
      v[i + 1] = Math.min(low, most[i]);
    }
    bends[f] = hand.turns(f, v);
  }
  const out = unit(sub(along, scaled(dir, dot(along, dir)))), thick = 0.0095 * size, reach = r + thick;
  const target = add(add(middle, scaled(dir, 0.026 * size)), add(scaled(palm, reach * 0.8), scaled(out, -reach * 0.6)));
  bends.thumb = solveFingers(hand, { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], p: [0, 0, 0] }, { thumb: target }, (p) => Math.max(0, reach - off(p))).bends.thumb;
  return { at: middle, dir, bends, frame: basis(dir, palm, cross(palm, dir)) };
}
