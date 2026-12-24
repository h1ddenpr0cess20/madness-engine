/**
 * Keeps what a person holds, and his own hands, out of him. A clip is written for a bare head and a blade at most: with a
 * staff, a shield or a full beard, some of it would pass through him. So once a clip has posed him, whatever would (each of a few
 * dozen points of what he holds; his forearm, palm and fingers) is turned out from the wrist or the shoulder, as little as clears it,
 * eased from one frame to the next.
 *
 *     const keep = createKeeper(skeleton, body);           // `body`: human/clearance.js's `measure`
 *     keep.held(['handR'], 'R', points, matrix);           // his wrist turned until what is in it is clear
 *     keep.hand('L');                                      // his arm, until his hand and forearm are out of his head and body
 *     keep.elbow('L');                                     // his elbow swung round, his hand staying where it is
 */
import { bladeDepth } from './clearance.js';
import { applyMatrix, boneMatrix, invert, reachHand } from '../shonen/grip.js';

/** Room kept round each point of what is held (meters), and how much of the last frame's turn is carried over. */
export const ROOM = 0.02;
const CARRY = 0.85;
/** How deep a thing may stay in him rather than be turned a radian further from where the move has it (meters). */
const NEAR = 0.025;
/** And rather than have his hand leap a meter from one frame to the next. */
const STEADY = 0.3;
/** How many frames before a way out is looked for all over again. */
const RETRY = 20;
const otherOf = (S) => (S === 'R' ? 'L' : 'R');

/**
 * Up to `most` points spread over what `object` draws, as [x, y, z] in its own frame at its own size of one: each the one furthest
 * from those before it. Those `skip(p)` says yes to (what is in his fist) are left out.
 */
export function pointsOf(GFX, object, { most = 48, skip = () => false } = {}) {
  object.updateMatrixWorld(true);
  const inverse = new GFX.Matrix4().copy(object.matrixWorld).invert(), to = new GFX.Matrix4(), v = new GFX.Vector3(), cells = new Map();
  object.traverseVisible((o) => {
    const at = o.isMesh ? o.geometry?.attributes?.position : null;
    if (!at) return;
    to.multiplyMatrices(inverse, o.matrixWorld);
    for (let i = 0; i < at.count; i++) {
      const p = v.set(at.getX(i), at.getY(i), at.getZ(i)).applyMatrix4(to).toArray(), key = p.map((x) => Math.round(x / 0.02)).join();
      if (!cells.has(key) && !skip(p)) cells.set(key, p);
    }
  });
  const all = [...cells.values()], far = new Float64Array(all.length).fill(Infinity), out = [];
  while (out.length < Math.min(most, all.length)) {
    let best = 0;
    for (let i = 1; i < all.length; i++) if (far[i] > far[best]) best = i;
    if (out.length && far[best] < 1e-6) break;
    const p = all[best];
    out.push(p);
    all.forEach((q, i) => { far[i] = Math.min(far[i], (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2); });
  }
  return out;
}

export function createKeeper(skeleton, body) {
  const { index, pivots, names } = skeleton, warm = new Map();
  let frame = 0;
  /** His arms as rods, for what the other hand holds: the upper arm and the forearm of each side. */
  const rods = Object.fromEntries(['L', 'R'].map((S) => {
    const thick = (bone, least) => Math.max(least, ...body.arms[S].spots.filter((s) => s.bone === index.get(bone)).map((s) => s.r * 0.9));
    return [S, [[`arm${S}`, `fore${S}`, Math.max(body.sleeves?.[S] ?? 0, thick(`arm${S}`, 0.04))], [`fore${S}`, `hand${S}`, thick(`fore${S}`, 0.032)]].map(([a, b, r]) => ({ a: index.get(a), b: index.get(b), r, upper: a.startsWith('arm') }))];
  }));
  /** His shins and feet, which `measure` may leave out: a shield or a staff held low meets them in a kick. */
  const size = Math.hypot(...pivots[index.get('shinL')].map((v, a) => v - pivots[index.get('footL')][a])) / 0.4;
  const legs = ['L', 'R'].flatMap((S) => [[`shin${S}`, `foot${S}`, 0.058], [`foot${S}`, `toe${S}`, 0.045]].filter(([a, b]) => index.has(a) && index.has(b)).map(([a, b, r]) => ({ a: index.get(a), b: index.get(b), r: r * size })));
  const joint = (b) => applyMatrix(boneMatrix(skeleton, b), pivots[b]);

  // Every rod asked about below, its ends worked out once for a pose of the arms (`settle`), not for each point.
  const all = [...rods.L, ...rods.R, ...legs];
  /** What is nowhere near any of these (a joint, another, and how far round them he goes at most) is not in him, and is not measured. */
  const near = [['hips', 'neck', 0.33], ['neck', 'head', 0.24], ['head', 'head', 0.30], ['armL', 'armR', 0.18], ['thighL', 'shinL', 0.20], ['thighR', 'shinR', 0.20], ['shinL', 'footL', 0.17], ['shinR', 'footR', 0.17]]
    .map(([a, b, r]) => ({ a: index.get(a), b: index.get(b), r: r * size }));
  const lay = (rod) => {
    const M = skeleton.matrices;
    for (const [end, b] of [['A', rod.a], ['B', rod.b]]) {
      const o = b * 12, [x, y, z] = pivots[b], to = rod[end] ??= [0, 0, 0];
      for (let k = 0; k < 3; k++) to[k] = M[o + k * 4] * x + M[o + k * 4 + 1] * y + M[o + k * 4 + 2] * z + M[o + k * 4 + 3];
    }
  };
  const settle = () => { all.forEach(lay); near.forEach(lay); };
  /** How far `p` is from the middle line of `rod`. */
  function off({ A, B }, p) {
    const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], u = p[0] - A[0], v = p[1] - A[1], w = p[2] - A[2], l = x * x + y * y + z * z;
    const t = l > 1e-9 ? Math.max(0, Math.min(1, (u * x + v * y + w * z) / l)) : 0;
    return Math.sqrt((u - x * t) ** 2 + (v - y * t) ** 2 + (w - z * t) ** 2);
  }
  const rodDepth = (rod, p, r) => Math.max(0, rod.r + r - off(rod, p));
  const inHim = (p, r) => (near.some((c) => off(c, p) < c.r + r) ? bladeDepth(skeleton, body, p, r) : 0);
  /** How far a ball at `p` is inside him or his arms; what hand `S` holds is not asked about that hand's own forearm (nor what is `worn` on it about that arm at all). */
  function depthOf(p, r, S, worn) {
    let d = inHim(p, r);
    for (const side of ['L', 'R']) for (const rod of rods[side]) if (side !== S || (rod.upper && !worn)) d = Math.max(d, rodDepth(rod, p, r));
    for (const rod of legs) d = Math.max(d, rodDepth(rod, p, r));
    return d;
  }
  const depth = (p, r, S = null, worn = false) => { settle(); return depthOf(p, r, S, worn); };
  const spotsOf = (S) => body.arms[S].spots.filter((s) => s.bone !== index.get(`arm${S}`));
  /** How far hand `S`, its fingers and its forearm are inside him (the root of the squares summed, so it changes smoothly). */
  /** Whether he has his arms folded: each hand on the other arm, or tucked under it, where it is meant to be. */
  const folded = () => ['L', 'R'].every((S) => off(rods[otherOf(S)][0], joint(index.get(`hand${S}`))) < 0.15 * size);
  const handDepth = (S) => {
    settle();
    if (folded()) return 0;
    const upper = rods[S][0], fore = index.get(`fore${S}`);
    return Math.sqrt(spotsOf(S).reduce((sum, s) => {
      const p = applyMatrix(boneMatrix(skeleton, s.bone), s.p), r = s.r * 0.9;
      // (His hand may be folded up against his own upper arm, but not into it.)
      return sum + Math.max(0, inHim(p, r) - 0.004, s.bone === fore ? 0 : rodDepth(upper, p, r) - 0.004) ** 2;
    }, 0));
  };
  /** The bones of arm `S` that move when `bone` turns, from it down. */
  const chains = {};
  const chainOf = (bone) => (chains[bone] ??= names.map((_, b) => b).filter((b) => { for (let k = b; k >= 0; k = skeleton.parents[k]) if (k === index.get(bone)) return true; return false; }));

  /**
   * Turns `joints` ([bone, axes]; the first the furthest up) until `deep()` is nothing, up to `most` radians in all, starting from the
   * turn the last frame ended with if the hand is still about where it was. Gives what is left. If no such
   * turn will do near what the move asks for (`astray()`, how far from it he is otherwise), and `aside()` poses the arm some way that will, it is that it goes to.
   */
  function push(key, joints, deep, most, aside = null, astray = () => 0) {
    const chain = chainOf(joints[0][0]), compute = () => { for (const b of chain) skeleton.computeBone(b); };
    const turns = joints.flatMap(([bone, axes]) => axes.map((a) => ({ rot: skeleton.bone(bone).rot, a }))), base = turns.map(({ rot, a }) => rot[a]);
    let again = false;
    const was = warm.get(key), here = joint(chain[0]).concat(joint(chain.at(-1)));
    if (was && was.frame === frame - 1 && Math.hypot(...here.map((v, i) => v - was.here[i])) < 0.08) { again = true; turns.forEach(({ rot, a }, i) => { rot[a] += was.by[i] * CARRY; }); }
    const now = () => turns.map(({ rot, a }) => rot[a]), set = (to) => { turns.forEach(({ rot, a }, i) => { rot[a] = to[i]; }); compute(); };
    compute();
    const e = 0.01, g = turns.map(() => 0);
    let tried = false;
    let free = Boolean(again && was.free);
    /** Down the slope from where it is, `passes` steps at most. Gives what is left. */
    const slide = (passes) => {
      let d = deep();
      for (let pass = 0; pass < passes && d > 0.002; pass++) {
        const at = now();
        turns.forEach(({ rot, a }, i) => { rot[a] += e; compute(); g[i] = (deep() - d) / e; rot[a] -= e; });
        const n = Math.hypot(...g);
        if (n < 1e-3) { compute(); break; }
        let step = Math.min(0.2, (d / n) * 1.1), next = d;
        for (let half = 0; half < 3; half++, step *= 0.5) {
          const to = at.map((v, i) => v - (g[i] / n) * step), off = Math.hypot(...to.map((v, i) => v - base[i]));
          set(off > most && !free ? to.map((v, i) => base[i] + ((v - base[i]) / off) * most) : to);
          next = deep();
          if (next < d) break;
        }
        if (next >= d) { set(at); break; }
        d = next;
      }
      return d;
    };
    /** And how far his hand would leap from where the last frame left it. */
    const leap = () => (was && was.frame === frame - 1 ? STEADY * Math.hypot(...joint(chain.at(-1)).map((v, i) => v - was.end[i])) : 0);
    /** What a way out costs him: how much of the move is left of it. */
    const cost = (d) => d + NEAR * Math.hypot(...turns.map(({ rot, a }, i) => rot[a] - base[i])) + astray() + leap();
    let d = slide(10);
    // (Stuck, with some of it in him either side: from the best of a turn each way, then; but not over again each frame, if that found nothing better.)
    const wait = again ? was.wait - 1 : 0;
    if (d > 0.008 && !(wait > 0) && !(again && d < was.left * 1.25)) {
      tried = true;
      let best = now(), least = cost(d);
      const tries = [];
      set(base); tries.push({ to: base, d: deep() + astray() + leap() });
      for (const by of [0.4, 0.9]) for (let i = 0; i < turns.length; i++) for (const way of [1, -1]) {
        const to = base.slice(); to[i] += by * most * way; set(to); tries.push({ to, d: deep() + NEAR * by * most + astray() + leap() });
      }
      tries.sort((a, b) => a.d - b.d);
      for (const { to } of tries.slice(0, 3)) {
        set(to);
        const left = slide(8);
        if (cost(left) < least - 0.002) { least = cost(left); d = left; best = now(); }
      }
      set(best);
      if (d > 0.012 && aside) {
        aside();
        const to = now();
        set(to);
        free = true;
        const left = slide(12);
        if (left < d * 0.6) d = left; else { free = false; set(best); }
      }
    }
    const by = turns.map(({ rot, a }, i) => rot[a] - base[i]);
    warm.set(key, { frame, here, end: joint(chain.at(-1)), by, left: d, free, wait: tried ? RETRY : Math.max(0, wait) });
    return d;
  }

  const pointsIn = (points, M, S, worn = false) => {
    settle();
    let sum = 0;
    for (const p of points) sum += depthOf(applyMatrix(M, p), p[3] ?? ROOM, S, worn) ** 2;
    return Math.sqrt(sum);
  };
  /** How far out of arm `S`'s reach `p` is (0 if he can take hold of it). */
  function short(S, p) {
    const [a, b, c] = [`arm${S}`, `fore${S}`, `hand${S}`].map((n) => pivots[index.get(n)]), far = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
    return Math.max(0, far(joint(index.get(`arm${S}`)), p) - (far(a, b) + far(b, c)) * 0.97 - 0.06);
  }
  /** How far the way from shoulder `S` to `p` is through him, more than an elbow swung out takes the arm round: no arm can take that way. */
  function through(S, p) {
    const a = joint(index.get(`arm${S}`));
    let sum = 0;
    for (const t of [0.4, 0.55, 0.7, 0.85]) sum += Math.max(0, inHim([0, 1, 2].map((k) => a[k] + (p[k] - a[k]) * t), 0.02) - 0.04) ** 2;
    return Math.sqrt(sum);
  }
  /** Holds hand `S` further before him, turned just as it is, as little as makes `deep()` nothing (or as near nothing as it comes): a move is itself so, only further from his chest. */
  function ahead(S, deep, amount) {
    let least = deep();
    if (least <= 0.004) return;
    const bones = [`arm${S}`, `fore${S}`, `hand${S}`].map((n) => skeleton.bone(n).rot), was = bones.map((rot) => rot.slice());
    const H = Array.from(boneMatrix(skeleton, index.get(`hand${S}`))), C = Array.from(boneMatrix(skeleton, index.get('chest')));
    const put = (d) => {
      bones.forEach((rot, i) => { for (let a = 0; a < 3; a++) rot[a] = was[i][a]; });
      skeleton.compute();
      if (d > 0) { const M = H.slice(); for (let k = 0; k < 3; k++) M[k * 4 + 3] += C[k * 4 + 2] * d; reachHand(skeleton, S, M, 1); skeleton.compute(); }
      return deep();
    };
    const step = 0.04 * size;
    let best = 0;
    for (let i = 1; i <= 7; i++) {
      const d = put(i * step);
      if (d < least - 0.003) { least = d; best = i * step; }
      if (d > 0.004) continue;
      let low = (i - 1) * step, high = i * step;
      for (let half = 0; half < 4; half++) { const mid = (low + high) / 2; if (put(mid) > 0.004) low = mid; else high = mid; }
      best = high;
      break;
    }
    put(best * amount);
  }
  const shoulder = pivots[index.get('armL')][1];
  const chest = index.get('chest'), before = pivots[index.get('handL')][2] + 0.17 * size;
  /** Where the last frame had the other hand's place on what is held in both. */
  let other = null;
  const keeper = {
    body,
    /** Another pose: what was turned in the last one is where this one starts from. */
    next() { frame++; },
    depth, handDepth,
    /** How far `points` ([x, y, z, room]) are inside him where matrix `M` has them, held in hand `S`, or `worn` on that forearm. */
    pointsIn,
    /** Turns hand `S`, and if that is not enough his arm, until `deep()` is nothing. `strapped`: what he has is on his forearm, so it is his arm that turns. */
    held(S, deep, { strapped = false, amount = 1, aside = null, astray } = {}) {
      const all = [0, 1, 2];
      if (strapped) return push(`shield${S}`, [[`arm${S}`, all], [`fore${S}`, [0, 1]]], () => Math.hypot(deep(), handDepth(S)), 1.7 * amount);
      const left = push(`wrist${S}`, [[`hand${S}`, all]], deep, 0.9 * amount, null, astray);
      if (left > 0.004 || handDepth(S) > 0.006) return push(`arm${S}`, [[`arm${S}`, all], [`fore${S}`, [0, 1]], [`hand${S}`, all]], () => Math.hypot(deep(), handDepth(S)), 1.3 * amount, aside, astray);
      warm.delete(`arm${S}`);
      return left;
    },
    /** Turns arm `S` until his hand, fingers and forearm are out of his head, neck and body. */
    hand: (S, amount = 1) => push(`free${S}`, [[`arm${S}`, [0, 1, 2]], [`fore${S}`, [0]]], () => handDepth(S), 0.6 * amount),
    /** Swings elbow `S` out, his hand staying where it is, as far as takes his forearm out of his body. */
    elbow(S) {
      const bones = [`arm${S}`, `fore${S}`, `hand${S}`].map((n) => skeleton.bone(n).rot), was = bones.map((r) => r.slice()), H = Array.from(boneMatrix(skeleton, index.get(`hand${S}`)));
      const spots = [...body.arms[S].spots.filter((s) => s.bone === index.get(`fore${S}`)), ...body.arms[S].spots.filter((s) => s.bone === index.get(`arm${S}`)).slice(-1)];
      const deep = () => spots.reduce((d, s) => Math.max(d, bladeDepth(skeleton, body, applyMatrix(boneMatrix(skeleton, s.bone), s.p), s.r * 0.9)), 0);
      const put = () => bones.forEach((r, i) => { r[0] = was[i][0]; r[1] = was[i][1]; r[2] = was[i][2]; });
      const swing = (sw) => { put(); skeleton.compute(); if (sw) reachHand(skeleton, S, H, 1, sw); return deep(); };
      let least = deep(), best = 0;
      if (least <= 0.002) return;
      for (let sw = 0.15; sw < 1.7; sw += 0.15) {
        const d = swing(sw);
        if (d < least) { least = d; best = sw; }
        if (d > 0.002) continue;
        let low = sw - 0.15, high = sw;
        for (let i = 0; i < 5; i++) { const mid = (low + high) / 2; if (swing(mid) > 0.002) low = mid; else high = mid; }
        best = high;
        break;
      }
      swing(best);
    },
    /**
     * What hand `S` holds with the other on it too, turned with its arm until it is clear of him, before him, and in the other's reach:
     * `at` the place on it the other takes and `matrix()` where it is now. (A turn that clears him by going round behind him is no way out.)
     */
    both(S, { points, at, matrix, middle = at, room = null, amount = 1 }) {
      const all = room ? [...points, [...at, room]] : points;
      const inChest = (M, p = middle) => applyMatrix(invert(Array.from(boneMatrix(skeleton, chest))), applyMatrix(M, p));
      // (As far before him as the move has it, if that is before him at all.)
      const z0 = inChest(matrix())[2], front = z0 > before * 0.4 ? Math.min(before, z0) : before;
      // (Over his head, where a high guard has it, it may be as far back as it likes.)
      const behind = (M) => {
        const [, y, z] = inChest(M), other = inChest(M, at)[2];
        // (And where the other hand takes it, if not as far: he cannot reach round behind him for it.)
        return Math.max(0, front - z, room === null ? Math.min(front, 0.06 * size) - other : 0) * Math.max(0, Math.min(1, 1 - (y - shoulder) / (0.12 * size)));
      };
      const M0 = Array.from(matrix()), along = (M) => (M[1] * M0[1] + M[5] * M0[5] + M[9] * M0[9]) / (Math.hypot(M[1], M[5], M[9]) * Math.hypot(M0[1], M0[5], M0[9]));
      const wrong = () => { const M = matrix(), to = applyMatrix(M, at); return pointsIn(all, M, S) + behind(M) + short(otherOf(S), to) + through(otherOf(S), to); };
      ahead(S, () => Math.hypot(wrong(), handDepth(S)), amount);
      keeper.held(S, wrong, {
        amount, astray: () => { const M = matrix(); return 0.05 * (1 - along(M)) + (other?.frame === frame - 1 ? STEADY * Math.hypot(...applyMatrix(M, at).map((v, i) => v - other.to[i])) : 0); },
      });
      skeleton.compute();
      other = { frame, to: applyMatrix(matrix(), at) };
    },
    /** One turn of all this for what his hands hold: his own hands out of him (`free` sides), then each thing in `things` ({ S: { points, matrix(), strapped, aside() } }). */
    clear(free, things) {
      for (const S of free) if (handDepth(S) > 0) { keeper.hand(S); skeleton.compute(); }
      for (const S of ['L', 'R']) {
        const h = things[S];
        if (!h) continue;
        keeper.held(S, () => pointsIn(h.points, h.matrix(), S, h.strapped), { strapped: h.strapped, aside: h.aside });
        skeleton.compute();
      }
    },
  };
  return keeper;
}
