/**
 * The cape, as cloth. A net of ACROSS by DOWN knots is hung from where the shoulders carry it: each row a cloth's length
 * below the last, leaning as the air and its weight have it, over his back and legs and not through them, and lying on the
 * floor when there is more of it than there is room. The cape's own mesh, with its folds and its lining, goes where the net
 * goes. It is worked out afresh from the pose and the clock, with nothing kept from one frame to the next, so a moment
 * looks the same whichever way it is come to.
 */
const ACROSS = 13, DOWN = 19, KNOTS = ACROSS * DOWN;
/** Rows of the net that go where the shoulders take them, and how clear of him the deepest of its folds stays (m). */
const HELD = 3, GAP = 0.014, FLOOR = 0.016;
/** How quickly it changes how it lies on what he rides (1/s). */
const EASE = 8;
/** How much thicker each side of it is there (m). */
const THICKER = 0.003;
const CELL = 0.02;
const TRUNK = ['hips', 'spine', 'chest', 'clavicleL', 'clavicleR'];
const LEGS = [['thighL', 'shinL'], ['shinL', 'footL'], ['thighR', 'shinR'], ['shinR', 'footR']];

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** How far the ground is there to lie on, 0 to 1: under his feet, but not once he is off them. */
export function grounded(state = {}) {
  if (state === 'frozen') return 1;
  if (state.aloft) return 0;
  if (state.clip !== 'fly') return 1;
  const { t = 0 } = state;
  return state.flight === 'land' ? smooth(0.2, 0.36, t) : state.flight === 'launch' ? 1 - smooth(0.5, 0.62, t) : 0;
}

/**
 * His back as the cloth finds it: for each bone of the trunk and legs, how far back he comes over a grid of (x, y) at rest,
 * boots and belt and all.
 */
function backOf(surfaces, skeleton) {
  const { index, pivots, names } = skeleton, at = (name) => pivots[index.get(name)];
  const bones = [];
  const add = (name, of, low, high) => {
    const own = new Set(of.map((n) => index.get(n)));
    let x0 = Infinity, x1 = -Infinity;
    const points = [];
    for (const { position: P, skinIndex: I, skinWeight: W } of surfaces) {
      for (let v = 0; v < P.length / 3; v++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (own.has(I[4 * v + k])) w += W[4 * v + k];
        const y = P[3 * v + 1];
        if (w < 0.35 || y < low || y > high) continue;
        points.push(3 * v, P); x0 = Math.min(x0, P[3 * v]); x1 = Math.max(x1, P[3 * v]);
      }
    }
    if (!points.length) return;
    const nx = Math.ceil((x1 - x0) / CELL) + 1, ny = Math.ceil((high - low) / CELL) + 1;
    let H = new Float32Array(nx * ny).fill(NaN);
    for (let i = 0; i < points.length; i += 2) {
      const v = points[i], P = points[i + 1], c = Math.round((P[v] - x0) / CELL) + nx * Math.round((P[v + 1] - low) / CELL);
      if (!(H[c] <= P[v + 2])) H[c] = P[v + 2];
    }
    // Fill what no vertex fell in from round about, then ease it: the cloth goes over the hollows.
    for (let pass = 0; pass < 24; pass++) {
      const next = H.slice(), fill = pass < 20;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const here = H[i + nx * j];
        if (fill && !Number.isNaN(here)) continue;
        let sum = 0, n = 0;
        for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const p = i + a, q = j + b, h = p < 0 || q < 0 || p >= nx || q >= ny ? NaN : H[p + nx * q]; if (!Number.isNaN(h)) { sum += h; n++; } }
        if (n) next[i + nx * j] = fill ? sum / n : Math.min(here, sum / n);
      }
      H = next;
    }
    const leg = /^(thigh|shin)/.test(name);
    bones.push({ b: index.get(name), x0, low, nx, ny, H, thick: name.startsWith('shin') ? 0.2 : leg ? 0.3 : 0.55, first: leg ? 7 : 0 });
  };
  const waist = at('spine')[1], neck = at('neck')[1];
  add('hips', ['hips', 'spine', 'thighL', 'thighR'], at('thighL')[1] - 0.05, waist);
  add('spine', TRUNK, waist, at('chest')[1]);
  add('chest', TRUNK, at('chest')[1], neck - 0.04);
  for (const [name, next] of LEGS) {
    const side = name.at(-1), low = name.startsWith('shin') ? 0 : at(next)[1];
    add(name, names.filter((n) => /^(thigh|shin|foot|toes)/.test(n) && n.endsWith(side)), low, at(name)[1]);
  }
  return bones;
}

/** Which vertices of the cape are its straps: the pieces of it that come over to the front of him. */
function strapsOf({ position: P }, index) {
  const n = P.length / 3, up = Uint32Array.from({ length: n }, (_, v) => v), same = new Map();
  const root = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  for (let v = 0; v < n; v++) {
    const key = [0, 1, 2].map((a) => Math.round(P[3 * v + a] * 1e5)).join();
    if (same.has(key)) up[root(v)] = root(same.get(key)); else same.set(key, v);
  }
  for (let t = 0; t < index.length; t += 3) { up[root(index[t + 1])] = root(index[t]); up[root(index[t + 2])] = root(index[t]); }
  const front = new Set();
  for (let v = 0; v < n; v++) if (P[3 * v + 2] > 0.02) front.add(root(v));
  return Uint8Array.from({ length: n }, (_, v) => (front.has(root(v)) ? 1 : 0));
}

/** Has the straps go with the suit under them, as the clasps at their ends do, and with the chest where they meet the cape. */
function fasten({ position: P, skinIndex: I, skinWeight: W }, straps, suit, clasps, chest) {
  const near = [];
  let low = Infinity;
  for (let v = 0; v < straps.length; v++) if (straps[v]) low = Math.min(low, P[3 * v + 1] - 0.05);
  for (let u = 0; u < suit.position.length / 3; u++) if (suit.position[3 * u + 1] > low) near.push(u);
  for (let v = 0; v < straps.length; v++) {
    if (!straps[v]) continue;
    // (The suit's pull all round about, not at one point of it: a strap is stiffer than what it lies on.)
    const own = smooth(-0.09, 0.03, P[3 * v + 2]), pull = new Map();
    let all = 0;
    for (const u of near) {
      const d = (suit.position[3 * u] - P[3 * v]) ** 2 + (suit.position[3 * u + 1] - P[3 * v + 1]) ** 2 + (suit.position[3 * u + 2] - P[3 * v + 2]) ** 2;
      if (d > 0.0081) continue;
      const w = Math.exp(-d / 0.0009);
      all += w;
      for (let k = 0; k < 4; k++) { const b = suit.skinIndex[4 * u + k]; pull.set(b, (pull.get(b) ?? 0) + w * suit.skinWeight[4 * u + k]); }
    }
    for (const [b, w] of pull) pull.set(b, own * w / all);
    pull.set(chest, (pull.get(chest) ?? 0) + 1 - (all ? own : 0));
    // Its end, by the clasp, goes as the clasp does.
    let gap = Infinity, at = 0;
    for (let c = 0; c < clasps.position.length / 3; c++) { const d = Math.hypot(clasps.position[3 * c] - P[3 * v], clasps.position[3 * c + 1] - P[3 * v + 1], clasps.position[3 * c + 2] - P[3 * v + 2]); if (d < gap) { gap = d; at = c; } }
    const end = 1 - smooth(0.015, 0.09, gap);
    for (const [b, w] of pull) pull.set(b, w * (1 - end));
    for (let k = 0; k < 4; k++) { const b = clasps.skinIndex[4 * at + k]; pull.set(b, (pull.get(b) ?? 0) + end * clasps.skinWeight[4 * at + k]); }
    const most = [...pull].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = most.reduce((t, [, w]) => t + w, 0);
    for (let k = 0; k < 4; k++) { I[4 * v + k] = most[k]?.[0] ?? 0; W[4 * v + k] = (most[k]?.[1] ?? 0) / sum; }
  }
}

/** The net at rest, and which of its knots carry each vertex of the cape, all but its `straps`. */
function netOf({ position: P }, straps) {
  const n = P.length / 3;
  let top = -Infinity, hem = Infinity;
  for (let v = 0; v < n; v++) if (!straps[v]) { top = Math.max(top, P[3 * v + 1]); hem = Math.min(hem, P[3 * v + 1]); }
  // Its two edges, all the way down: it is cut fuller on one side than the other.
  const long = top - hem, bands = 40, edge = (side) => {
    const out = new Float64Array(bands).fill(-Infinity);
    for (let v = 0; v < n; v++) if (!straps[v]) { const k = Math.min(bands - 1, Math.floor((top - P[3 * v + 1]) / long * bands)); out[k] = Math.max(out[k], side * P[3 * v]); }
    const even = out.map((_, k) => { let s = 0, m = 0; for (let j = Math.max(0, k - 3); j <= Math.min(bands - 1, k + 3); j++) if (out[j] > -Infinity) { s += out[j]; m++; } return s / m; });
    return (down) => { const f = clamp(down * bands - 0.5, 0, bands - 1.001), k = Math.floor(f); return side * (even[k] + (even[k + 1] - even[k]) * (f - k)); };
  };
  const right = edge(-1), left = edge(1);
  const X = new Float64Array(3 * KNOTS), near = new Float64Array(KNOTS), S = new Float64Array(2 * n);
  for (let v = 0; v < n; v++) { const d = (top - P[3 * v + 1]) / long; S[2 * v] = clamp((P[3 * v] - right(d)) / (left(d) - right(d))) * (ACROSS - 1); S[2 * v + 1] = d * (DOWN - 1); }
  // Each knot at the middle of the cloth round it, by weight, which is also how it is found again on the shoulders.
  const gather = [];
  for (let v = 0; v < n; v++) {
    if (straps[v]) continue;
    const i0 = Math.round(S[2 * v]), j0 = Math.round(S[2 * v + 1]);
    for (let j = Math.max(0, j0 - 1); j <= Math.min(DOWN - 1, j0 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(ACROSS - 1, i0 + 1); i++) {
      const w = Math.exp(-1.6 * ((S[2 * v] - i) ** 2 + (S[2 * v + 1] - j) ** 2)), k = i + ACROSS * j;
      near[k] += w; gather.push(v, k, w);
      for (let a = 0; a < 3; a++) X[3 * k + a] += w * P[3 * v + a];
    }
  }
  // A knot at a scooped edge may have none so near: it takes the nearest there is. None may be left holding nothing.
  for (let k = 0; k < KNOTS; k++) {
    if (near[k]) continue;
    let best = Infinity, at = 0;
    for (let v = 0; v < n; v++) { const d = straps[v] ? Infinity : (S[2 * v] - k % ACROSS) ** 2 + (S[2 * v + 1] - Math.floor(k / ACROSS)) ** 2; if (d < best) { best = d; at = v; } }
    near[k] = 1; gather.push(at, k, 1);
    for (let a = 0; a < 3; a++) X[3 * k + a] = P[3 * at + a];
  }
  for (let k = 0; k < KNOTS; k++) for (let a = 0; a < 3; a++) X[3 * k + a] /= near[k] || 1;
  for (let i = 2; i < gather.length; i += 3) gather[i] /= near[gather[i - 1]];
  // A smooth blend of the nine knots nearest, so no crease shows where one leaves off.
  const knots = new Uint16Array(9 * n), pull = new Float32Array(9 * n), held = new Float32Array(n);
  const spread = (s, most) => { const c = Math.max(1, Math.min(most - 2, Math.round(s))), f = clamp(s - c, -0.5, 0.5); return [c - 1, [0.5 * (0.5 - f) ** 2, 0.75 - f * f, 0.5 * (0.5 + f) ** 2]]; };
  for (let v = 0; v < n; v++) {
    const [i, a] = spread(S[2 * v], ACROSS), [j, b] = spread(S[2 * v + 1], DOWN);
    for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) { knots[9 * v + 3 * q + p] = i + p + ACROSS * (j + q); pull[9 * v + 3 * q + p] = a[p] * b[q]; }
    // (It is fast under the ends of the straps.)
    held[v] = straps[v] ? 1 : 1 - smooth(1.1, 2.6, S[2 * v + 1]);
  }
  // How far in towards him the folds round each knot go.
  const frames = framesOf(X), folds = new Float64Array(KNOTS).fill(GAP);
  for (let q = 0; q < gather.length; q += 3) {
    const v = 3 * gather[q], k = gather[q + 1], f = 9 * k;
    folds[k] = Math.max(folds[k], GAP - (P[v] - X[3 * k]) * frames[f + 6] - (P[v + 1] - X[3 * k + 1]) * frames[f + 7] - (P[v + 2] - X[3 * k + 2]) * frames[f + 8]);
  }
  // (Not up at his shoulders, where it is meant to lie close, nor so far that it stands off him.)
  for (let k = 0; k < KNOTS; k++) { const u = smooth(2, 5, Math.floor(k / ACROSS)); folds[k] = 0.024 * (1 - u) + Math.min(folds[k], 0.055) * u; }
  return { X, gather: Float64Array.from(gather), knots, pull, held, frames, folds };
}

/** How the net lies at each knot: across, down and out of it, as the rows of a turn. At its edges, by the last few knots: a corner alone turns over too easily. */
function framesOf(X, F = new Float64Array(9 * KNOTS)) {
  for (let j = 0; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) {
    const k = i + ACROSS * j, l = 3 * (Math.max(0, Math.min(i - 1, ACROSS - 4)) + ACROSS * j), r = 3 * (Math.min(ACROSS - 1, Math.max(i + 1, 3)) + ACROSS * j), u = 3 * (i + ACROSS * Math.max(0, Math.min(j - 1, DOWN - 4))), d = 3 * (i + ACROSS * Math.min(DOWN - 1, j + 1));
    let ax = X[r] - X[l], ay = X[r + 1] - X[l + 1], az = X[r + 2] - X[l + 2], bx = X[d] - X[u], by = X[d + 1] - X[u + 1], bz = X[d + 2] - X[u + 2];
    let s = 1 / (Math.hypot(bx, by, bz) || 1); bx *= s; by *= s; bz *= s;
    s = ax * bx + ay * by + az * bz; ax -= s * bx; ay -= s * by; az -= s * bz;
    s = 1 / (Math.hypot(ax, ay, az) || 1); ax *= s; ay *= s; az *= s;
    F.set([ax, ay, az, bx, by, bz, ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], 9 * k);
  }
  return F;
}

/**
 * Hangs a cape. `rest` is its mesh at rest, `index` its triangles, `clasps` what its straps are held by; `body()` gives the surfaces it lies over, at rest, and `version()` a number that
 * changes when his build does. Returns `hang({ position, normal, skeleton, amount, time, stream, ground, floor })`, which moves
 * the cape the skeleton has carried (`position`, `normal`) to where it would hang: `amount` is the wind in it, `stream` how
 * far it is laid out along him (0 to 1), `floor` the height of the ground and `ground` how far that is there. `gale`, if it is more than `amount`, is how
 * hard it is blown back without more of a flap in it; `over(x, z)`, if given, how high what he is on is there, for it to lie on that; it then
 * eases from how it lay at the `time` before, if that is not long past.
 */
export function drape(rest, index, clasps, body, version) {
  let made = -1, net, back;
  const straps = strapsOf(rest, index);
  let fast = false, when = Infinity;
  const X = new Float64Array(3 * KNOTS), goal = new Float64Array(3 * KNOTS), move = new Float64Array(3 * KNOTS), push = new Float64Array(3 * KNOTS), F = new Float64Array(9 * KNOTS), T = new Float64Array(12 * KNOTS), lift = new Float64Array(KNOTS), was = new Float64Array(3 * KNOTS);

  /** Keeps the net off him: whatever part of it is in front of the back of a bone goes round behind it. */
  function clear(M, from) {
    for (let k = from * ACROSS; k < KNOTS; k++) {
      let px = 0, py = 0, pz = 0, all = 0;
      const row = Math.floor(k / ACROSS);
      for (const { b, x0, low, nx, ny, H, thick, first } of back) {
        if (row < first) continue;
        // (A leg swung up behind him goes out under the hem: cloth will not settle on it.)
        const o = 12 * b, upright = first ? smooth(0.45, 0.88, M[o + 5]) : 1;
        if (!upright) continue;
        const x = X[3 * k] - M[o + 3], y = X[3 * k + 1] - M[o + 7], z = X[3 * k + 2] - M[o + 11];
        const u = (M[o] * x + M[o + 4] * y + M[o + 8] * z - x0) / CELL, v = (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z - low) / CELL, d = M[o + 2] * x + M[o + 6] * y + M[o + 10] * z;
        // (It lets go over a hand's breadth past the edges, so the cloth falls away from them.)
        const off = Math.hypot(Math.max(0, -u, u - nx + 1), Math.max(0, -v, v - ny + 1)) * CELL;
        if (off > 0.07) continue;
        const i = clamp(u, 0, nx - 1.001), j = clamp(v, 0, ny - 1.001), i0 = Math.floor(i), j0 = Math.floor(j), f = i - i0, g = j - j0, c = i0 + nx * j0;
        const h = (H[c] * (1 - f) + H[c + 1] * f) * (1 - g) + (H[c + nx] * (1 - f) + H[c + nx + 1] * f) * g;
        // (Whatever is right out in front of him has not come through him. It all comes on and goes off by degrees: a cape does not jump.)
        const into = d - h + net.folds[k], deep = into * (1 - smooth(0, 0.07, off)) * (1 - smooth(0.55 * thick, thick, into)) * upright;
        if (deep <= 0) continue;
        const w = deep * deep;
        all += w; px -= w * deep * M[o + 2]; py -= w * deep * M[o + 6]; pz -= w * deep * M[o + 10];
      }
      push[3 * k] = all && px / all; push[3 * k + 1] = all && py / all; push[3 * k + 2] = all && pz / all;
    }
    // What is lifted takes the cloth round it along, less and less further off: a tent over a knee, not a tear.
    const lean = (k, q, share) => {
      const x = share * push[q], y = share * push[q + 1], z = share * push[q + 2], along = x * push[k] + y * push[k + 1] + z * push[k + 2], l = Math.hypot(x, y, z);
      if (l < 1e-6) return;
      const more = Math.max(0, l - along / l) / l;
      push[k] += more * x; push[k + 1] += more * y; push[k + 2] += more * z;
    };
    for (let j = from; j < DOWN; j++) {
      const r = 3 * ACROSS * j;
      for (let i = 1; i < ACROSS; i++) lean(r + 3 * i, r + 3 * i - 3, 0.84);
      for (let i = ACROSS - 2; i >= 0; i--) lean(r + 3 * i, r + 3 * i + 3, 0.84);
    }
    for (let j = from + 1; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) lean(3 * (i + ACROSS * j), 3 * (i + ACROSS * (j - 1)), 0.7);
    for (let j = DOWN - 2; j >= from; j--) for (let i = 0; i < ACROSS; i++) lean(3 * (i + ACROSS * j), 3 * (i + ACROSS * (j + 1)), 0.7);
    for (let k = 3 * from * ACROSS; k < 3 * KNOTS; k++) X[k] += push[k];
  }

  /** Before it is first skinned. */
  hang.fasten = (skeleton) => { if (!fast) { fasten(rest, straps, body()[0], clasps, skeleton.index.get('chest')); fast = true; } };
  function hang({ position, normal, skeleton, amount = 0, time = 0, stream = 0, ground = 1, floor = 0, gale = amount, over = null }) {
    if (made !== version()) { net = netOf(rest, straps); back = backOf(body(), skeleton); made = version(); }
    const { X: R, gather, knots, pull, held, frames } = net, M = skeleton.matrices;
    // Where the shoulders have carried it.
    goal.fill(0);
    for (let q = 0; q < gather.length; q += 3) { const v = 3 * gather[q], k = 3 * gather[q + 1], w = gather[q + 2]; goal[k] += w * position[v]; goal[k + 1] += w * position[v + 1]; goal[k + 2] += w * position[v + 2]; }
    X.set(goal);
    // Which way is back, for the wind: the chest's, level when he is upright.
    const o = 12 * skeleton.index.get('chest'), bx = -M[o + 2], by = -M[o + 6] * stream, bz = -M[o + 10], bl = 1 / (Math.hypot(bx, by, bz) || 1);
    const loose = 1 - stream;
    // Down it row by row: a cloth's length on from the last, the way it leans there.
    for (let j = HELD; j < DOWN; j++) {
      const d = (j - HELD + 1) / (DOWN - HELD), sag = 0.92 * loose * smooth(0, 0.4, d), blown = gale * loose * (0.12 + 0.62 * d);
      for (let i = 0; i < ACROSS; i++) {
        const k = 3 * (i + ACROSS * j), a = k - 3 * ACROSS, long = Math.hypot(R[k] - R[a], R[k + 1] - R[a + 1], R[k + 2] - R[a + 2]);
        let x = goal[k] - goal[a], y = goal[k + 1] - goal[a + 1], z = goal[k + 2] - goal[a + 2];
        const l = Math.hypot(x, y, z) || 1;
        x = x / l * (1 - 0.55 * sag) + blown * bx * bl; y = y / l * (1 - sag) - sag + blown * by * bl; z = z / l * (1 - sag) + blown * bz * bl;
        // Waves run down it, higher the nearer the hem, no two folds of it together.
        const s = 6.5 * d - 7.5 * time, e = i / (ACROSS - 1) - 0.5, wave = amount * smooth(0, 0.35, d) * (0.4 * Math.cos(s + 2.6 * e) + 0.16 * Math.cos(1.7 * s - 5.5 * e + 1) + 0.16 * stream);
        x += wave * bx * bl; y += wave * (stream > 0 ? -M[o + 6] * stream : 0) * bl; z += wave * bz * bl;
        const n = long / (Math.hypot(x, y, z) || 1);
        move[k] = x * n; move[k + 1] = y * n; move[k + 2] = z * n;
      }
    }
    for (let round = 0; round < 9; round++) {
      for (let j = HELD; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) {
        const k = 3 * (i + ACROSS * j), a = k - 3 * ACROSS;
        // Towards how it would hang from the knot above, then back to its length from it.
        const u = round ? 0.4 : 1;
        for (let c = 0; c < 3; c++) X[k + c] += u * (X[a + c] + move[k + c] - X[k + c]);
      }
      clear(M, 2);
      if (ground > 0) for (let k = 3 * HELD * ACROSS; k < 3 * KNOTS; k += 3) X[k + 1] += ground * Math.max(0, floor + FLOOR + 0.012 * Math.abs(Math.sin(k * 0.7)) - X[k + 1]);
      if (over) for (let k = 3 * HELD * ACROSS; k < 3 * KNOTS; k += 3) X[k + 1] = Math.max(X[k + 1], over(X[k], X[k + 2]) + FLOOR);
      // Across: no wider than it is cut, nor bunched to nothing, and no knot far out of line with those beside it.
      for (let j = HELD; j < DOWN; j++) {
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i + 1 < ACROSS; i++) {
          const a = 3 * (i + ACROSS * j), b = a + 3, x = X[b] - X[a], y = X[b + 1] - X[a + 1], z = X[b + 2] - X[a + 2], l = Math.hypot(x, y, z) || 1, cut = Math.hypot(R[b] - R[a], R[b + 1] - R[a + 1], R[b + 2] - R[a + 2]);
          const s = 0.5 * (l - clamp(l, 0.6 * cut, 1.08 * cut)) / l;
          X[a] += s * x; X[a + 1] += s * y; X[a + 2] += s * z; X[b] -= s * x; X[b + 1] -= s * y; X[b + 2] -= s * z;
        }
        for (let i = 1; i + 1 < ACROSS; i++) { const k = 3 * (i + ACROSS * j); for (let c = 0; c < 3; c++) X[k + c] += 0.3 * ((X[k + c - 3] + X[k + c + 3]) / 2 - X[k + c]); }
      }
      for (let j = HELD; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) {
        const k = 3 * (i + ACROSS * j), a = k - 3 * ACROSS, x = X[k] - X[a], y = X[k + 1] - X[a + 1], z = X[k + 2] - X[a + 2], s = Math.hypot(move[k], move[k + 1], move[k + 2]) / (Math.hypot(x, y, z) || 1);
        X[k] = X[a] + x * s; X[k + 1] = X[a + 1] + y * s; X[k + 2] = X[a + 2] + z * s;
      }
    }
    clear(M, 2);
    if (ground > 0) for (let k = 3 * HELD * ACROSS; k < 3 * KNOTS; k += 3) X[k + 1] += ground * Math.max(0, floor + FLOOR - X[k + 1]);
    if (over) {
      // On something that jolts about under him a cape has more than one way to lie: it goes from one to another in its own time.
      const past = Math.abs(time - when), ease = past < 0.25 ? 1 - Math.exp(-EASE * past) : 1;
      for (let k = 0; k < 3 * KNOTS; k++) X[k] = was[k] += ease * (X[k] - was[k]);
      when = time;
      // And a cloth as thick as this folds over an edge, not at it.
      for (let pass = 0; pass < 4; pass++) {
        push.set(X);
        for (let j = HELD; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) {
          const k = 3 * (i + ACROSS * j), sides = i > 0 && i < ACROSS - 1, ends = j < DOWN - 1;
          for (let c = k; c < k + 3; c++) X[c] += 0.25 * (sides ? (push[c - 3] + push[c + 3]) / 2 - push[c] : 0) + 0.25 * (ends ? (push[c - 3 * ACROSS] + push[c + 3 * ACROSS]) / 2 - push[c] : 0);
        }
        for (let k = 3 * HELD * ACROSS; k < 3 * KNOTS; k += 3) X[k + 1] = Math.max(X[k + 1], over(X[k], X[k + 2]) + FLOOR);
      }
    } else when = Infinity;

    // Each knot's turn and move, from the net at rest to the net as it hangs.
    framesOf(X, F);
    for (let k = 0; k < KNOTS; k++) {
      const f = 9 * k, t = 12 * k, r = 3 * k;
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) T[t + 4 * a + b] = F[f + a] * frames[f + b] + F[f + 3 + a] * frames[f + 3 + b] + F[f + 6 + a] * frames[f + 6 + b];
        T[t + 4 * a + 3] = X[r + a] - T[t + 4 * a] * R[r] - T[t + 4 * a + 1] * R[r + 1] - T[t + 4 * a + 2] * R[r + 2];
      }
    }
    const P = rest.position, N = rest.normal, m = new Float64Array(12), lowest = floor + 0.004;
    for (let v = 0; v < held.length; v++) {
      const keep = held[v];
      if (keep >= 1) continue;
      m.fill(0);
      for (let q = 9 * v; q < 9 * v + 9; q++) { const t = 12 * knots[q], w = pull[q]; for (let c = 0; c < 12; c++) m[c] += w * T[t + c]; }
      const i = 3 * v, x = P[i], y = P[i + 1], z = P[i + 2], a = N[i], b = N[i + 1], c = N[i + 2];
      for (let r = 0; r < 3; r++) {
        position[i + r] = keep * position[i + r] + (1 - keep) * (m[4 * r] * x + m[4 * r + 1] * y + m[4 * r + 2] * z + m[4 * r + 3]);
        normal[i + r] = keep * normal[i + r] + (1 - keep) * (m[4 * r] * a + m[4 * r + 1] * b + m[4 * r + 2] * c);
      }
      const l = 1 / (Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1);
      normal[i] *= l; normal[i + 1] *= l; normal[i + 2] *= l;
      // (Bunched up on what he rides it is that much thicker, which keeps its lining from coming through where it is folded tight.)
      if (over) for (let r = 0; r < 3; r++) position[i + r] += (1 - keep) * THICKER * normal[i + r];
    }
    // What is still in what it lies on between the knots comes up, its cloth and its lining as one: by what the most of it near there has to.
    if (!(ground > 0 || over)) return;
    lift.fill(0);
    for (let v = 0; v < held.length; v++) {
      if (held[v] >= 1) continue;
      const i = 3 * v, y = position[i + 1], up = Math.max(ground * (lowest - y), over ? over(position[i], position[i + 2]) + 0.004 - y : 0);
      if (up <= 0) continue;
      let most = 9 * v;
      for (let q = 9 * v + 1; q < 9 * v + 9; q++) if (pull[q] > pull[most]) most = q;
      const k = knots[most], r = Math.floor(k / ACROSS), c = k % ACROSS;
      for (let j = Math.max(0, r - 1); j <= Math.min(DOWN - 1, r + 1); j++) for (let e = Math.max(0, c - 1); e <= Math.min(ACROSS - 1, c + 1); e++) lift[e + ACROSS * j] = Math.max(lift[e + ACROSS * j], up);
    }
    for (let v = 0; v < held.length; v++) if (held[v] < 1) for (let q = 9 * v; q < 9 * v + 9; q++) position[3 * v + 1] += pull[q] * lift[knots[q]];
  }
  return hang;
}

/** The wind of his own going, for the clips that go somewhere. */
const GOING = { run: 0.85, walk: 0.22 };
/** The wind there is in a cape, 0 to about 1: what `gust` says, or that of his own going, `stream` being how far it is laid out. */
export const airOf = (state, stream) => state.gust ?? (state.clip === 'fly' ? 0.35 + 0.4 * stream : GOING[state.clip] ?? 0);
