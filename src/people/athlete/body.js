import { blown, both, clamp, cut, even, join, K, lining, melt, nets, smooth, split, swell, tube } from './cloth.js';

/** An athlete's measures, and what is worked out from them that any uniform is cut to: the arms, the trunk, the shoulder pads, the neck. */

export const SIDES = [1, -1];
export const range = (n, a, b) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
export const mix = (a, b, t) => a + (b - a) * t;
export const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** How far (x, y, z) is down the arm of its side from the shoulder's joint, along the upper arm, then the forearm. */
export function armAlong({ joints: J }, x, y, z) {
  const p = [Math.abs(x), y, z], up = sub(J.fore, J.arm), L = Math.hypot(...up);
  const u = dot(sub(p, J.arm), up) / L;
  if (u <= L) return u;
  const low = sub(J.hand, J.fore);
  return L + Math.max(0, dot(sub(p, J.fore), low) / Math.hypot(...low));
}

/** How much of point `i` of `p` hangs on the bones in `set`. */
export function shareOf(body, p, i, set) {
  let s = 0;
  for (let a = 0; a < K; a++) {
    const v = p.src[K * i + a], w = p.share[K * i + a];
    if (w) for (let b = 0; b < 4; b++) if (set.has(body.skinIndex[4 * v + b])) s += w * body.skinWeight[4 * v + b];
  }
  return s;
}

/** The upper arm's own surface (the left's), `from` so far down it `to` so far: how far its middle is off the bone, square to it, and how thick it is about that. */
export function upperArm(body, from, to) {
  const { joints: J, suit, arms, sets } = body, down = unit(sub(J.fore, J.arm)), off = [];
  for (const p of [suit, arms]) {
    for (let i = 0; i < p.pos.length / 3; i++) {
      if (p.pos[3 * i] < 0) continue;
      const d = sub([p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2]], J.arm), a = dot(d, down);
      if (a > from && a < to && shareOf(body, p, i, sets.arm) > 0.9) off.push(add(d, down, -a));
    }
  }
  const middle = [0, 1, 2].map((c) => (Math.min(...off.map((v) => v[c])) + Math.max(...off.map((v) => v[c]))) / 2);
  return { middle, thick: Math.max(...off.map((v) => Math.hypot(...sub(v, middle)))) };
}

/** How far up the neck, which leans forward, from its joint. */
export const neckUp = ({ joints: J }, y, z) => y + 0.15 * (z - J.neck[2]) - J.neck[1];

/** The body's measures the gear is made to: its joints (left side), its torso's sections, its head. */
export function measure(body) {
  const { skeleton, suit, face } = body;
  const at = (name) => [...skeleton.pivots[skeleton.index.get(name)]];
  const J = Object.fromEntries(['hips', 'spine', 'chest', 'neck', 'head'].map((n) => [n, at(n)]));
  for (const n of ['eye', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toes']) J[n] = at(`${n}L`);
  body.joints = J;
  body.size = J.arm[1] / 1.524;
  const bones = (test) => new Set(skeleton.names.flatMap((n, i) => (test.test(n) ? [i] : [])));
  body.sets = { arm: bones(/^(arm|fore|hand|thumb|index|middle|ring|pinky)/), tips: bones(/^(index|middle|ring|pinky)[23]|^thumb3/) };
  body.upper = Math.hypot(...sub(J.fore, J.arm));
  body.reach = body.upper + Math.hypot(...sub(J.hand, J.fore));

  // The torso, from the waist to the neck, without the arms.
  const lo = J.hips[1] - 0.02, hi = J.neck[1] - 0.03, rows = 26;
  const rings = Array.from({ length: rows + 1 }, () => ({ w: 0, front: -1, back: 1 }));
  for (let i = 0; i < suit.pos.length / 3; i++) {
    const [x, y, z] = suit.pos.slice(3 * i, 3 * i + 3), r = Math.round((y - lo) / (hi - lo) * rows);
    if (r < 0 || r > rows || shareOf(body, suit, i, body.sets.arm) > 0.25) continue;
    const ring = rings[r];
    ring.w = Math.max(ring.w, Math.abs(x));
    ring.front = Math.max(ring.front, z);
    ring.back = Math.min(ring.back, z);
  }
  // (Evened out, so the cloth over it hangs smooth, and read as one curve through them.)
  for (let k = 0; k < 4; k++) {
    const was = rings.map((r) => ({ ...r }));
    for (let r = 1; r < rows; r++) for (const q of ['w', 'front', 'back']) rings[r][q] = (was[r - 1][q] + was[r][q] * 2 + was[r + 1][q]) / 4;
  }
  body.torso = (y) => {
    const f = clamp((y - lo) / (hi - lo), 0, 1) * rows, r = Math.min(rows - 1, Math.floor(f)), t = f - r, v = 1 - t;
    const by = [v ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (3 * v ** 3 - 6 * v * v + 4) / 6, t ** 3 / 6];
    const out = { w: 0, front: 0, back: 0 };
    for (let k = 0; k < 4; k++) {
      const ring = rings[clamp(r - 1 + k, 0, rows)];
      out.w += by[k] * ring.w; out.front += by[k] * ring.front; out.back += by[k] * ring.back;
    }
    return out;
  };

  /** How high the shoulder's slope is, `x` out from the middle. */
  body.traps = (x) => {
    let top = 0;
    for (let i = 0; i < suit.pos.length; i += 3) if (Math.abs(suit.pos[i] - x) < 0.01) top = Math.max(top, suit.pos[i + 1]);
    return top;
  };

  /** How far back the spine is at `y`. */
  body.spine = (y) => {
    let back = 0;
    for (let i = 0; i < suit.pos.length; i += 3) if (Math.abs(suit.pos[i]) < 0.02 && Math.abs(suit.pos[i + 1] - y) < 0.015) back = Math.min(back, suit.pos[i + 2]);
    return back;
  };

  // The ankle, where the suit stops and a shoe takes over.
  let foot = Infinity;
  for (let i = 1; i < suit.pos.length; i += 3) foot = Math.min(foot, suit.pos[i]);
  foot += 0.014 * body.size;
  const box = [9, 9, -9, -9];
  for (let i = 0; i < suit.pos.length; i += 3) {
    const x = suit.pos[i], z = suit.pos[i + 2];
    if (x > 0 && Math.abs(suit.pos[i + 1] - foot) < 0.008) box.splice(0, 4, Math.min(box[0], x), Math.min(box[1], z), Math.max(box[2], x), Math.max(box[3], z));
  }
  body.ankle = { x: (box[0] + box[2]) / 2, y: foot, z: (box[1] + box[3]) / 2, rx: (box[2] - box[0]) / 2, rz: (box[3] - box[1]) / 2 };

  // Where the neck's skin meets the suit's, and how far down the arm its skin starts: raggedly, so each is covered.
  const seam = [Infinity, -Infinity];
  for (let i = 0; i < face.pos.length; i += 3) seam[0] = Math.min(seam[0], neckUp(body, face.pos[i + 1], face.pos[i + 2]));
  for (let i = 0; i < suit.pos.length; i += 3) seam[1] = Math.max(seam[1], neckUp(body, suit.pos[i + 1], suit.pos[i + 2]));
  body.seam = seam;
  body.bare = Infinity;
  for (let i = 0; i < body.arms.pos.length; i += 3) body.bare = Math.min(body.bare, armAlong(body, body.arms.pos[i], body.arms.pos[i + 1], body.arms.pos[i + 2]));

  const head = { top: -1, front: -1, back: 1, wide: 0, nose: -1, chin: [0, 0, 0] }, eye = J.eye[1];
  let chin = Infinity;
  for (let i = 0; i < face.pos.length; i += 3) {
    const [x, y, z] = [face.pos[i], face.pos[i + 1], face.pos[i + 2]];
    head.top = Math.max(head.top, y);
    if (y > eye + 0.02) {
      head.front = Math.max(head.front, z);
      head.back = Math.min(head.back, z);
      head.wide = Math.max(head.wide, Math.abs(x));
    }
    head.nose = Math.max(head.nose, z);
    // The chin: the lowest and most forward of the middle of the face.
    const low = y - 0.9 * z;
    if (Math.abs(x) < 0.008 && y < eye - 0.08 && low < chin && z > J.head[2] + 0.05) { chin = low; head.chin = [0, y, z]; }
  }
  body.head = head;
  return body;
}

/** How far inside a round-cornered outline (points in order) a point is. */
export function within(outline, u, v) {
  let d = Infinity, inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j], [bx, by] = outline[i], ex = bx - ax, ey = by - ay;
    const t = clamp(((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey), 0, 1);
    d = Math.min(d, Math.hypot(u - ax - ex * t, v - ay - ey * t));
    if (ay > v !== by > v && u < ex * (v - ay) / ey + ax) inside = !inside;
  }
  return inside ? d : -d;
}
/** An outline's corners rounded off. */
export function rounded(points, times = 3) {
  for (let k = 0; k < times; k++) {
    points = points.flatMap((p, i) => { const q = points[(i + 1) % points.length]; return [lerp(p, q, 0.25), lerp(p, q, 0.75)]; });
  }
  return points;
}

/** A small block, its corners rounded: about `at`, its half-sizes along `axes`. */
export const block = (at, axes, size) => blown(6, (d) => {
  const r = (d.reduce((t, v) => t + Math.abs(v) ** 5, 0)) ** (-1 / 5);
  return axes.reduce((p, axis, i) => add(p, axis, d[i] * r * size[i]), at);
});

/** How far (|x|, y, z) is outside a capsule from `a` to `b`, thicker front to back by `deep`. */
export function capsule(x, y, z, a, b, ra, rb, deep = 1) {
  const p = [x - a[0], y - a[1], (z - a[2]) / deep], d = [b[0] - a[0], b[1] - a[1], (b[2] - a[2]) / deep];
  const t = clamp(dot(p, d) / dot(d, d), 0, 1);
  return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - mix(ra, rb, t);
}

/** Outside a rounded-square section of half-sizes `w` × `d`. */
export const oval = (x, z, w, d, n) => ((Math.abs(x / w) ** n + Math.abs(z / d) ** n) ** (1 / n) - 1) * Math.min(w, d);

export function torsoField(body, { ease, chest = 0 }) {
  const { joints: J, size: s } = body, waist = J.hips[1] + 0.1 * s, top = J.arm[1] + 0.03 * s;
  return (x, y, z) => {
    const r = body.torso(y), e = mix(0.001, ease, smooth(waist - 0.03, waist + 0.09 * s, y));
    const c = chest * smooth(J.arm[1] - 0.26 * s, J.arm[1] - 0.15 * s, y);
    const front = r.front + e + c, back = r.back - e - c * 0.7;
    return both(oval(x, z - (front + back) / 2, r.w + e + c * 0.4, (front - back) / 2, 2.5), y - top, 0.06 * s);
  };
}

/** The arches over the shoulders and the caps out past them. */
export function padField(body, P) {
  const { joints: J, size: s } = body, A = J.arm;
  const inner = [A[0] * 0.42, A[1] + 0.03 * s + P.up * 0.5, A[2] - 0.012], outer = [A[0] + P.out, A[1] + P.up * 0.75, A[2]];
  return (x, y, z) => capsule(Math.abs(x), y, z, inner, outer, (P.r - 0.012) * s, P.r * s, 1.62);
}

/** Outside the hole for the neck: round it, and down in a V in front. */
export function neckHole(body, wide, deep) {
  const { joints: J, size: s } = body, N = J.neck;
  return (x, y, z) => {
    if (y < J.arm[1] - 0.1 * s) return 1;
    // (No lower than the top of the back, behind.)
    const least = J.arm[1] + mix(-0.1, 0.062, smooth(N[2] + 0.02, N[2] - 0.04, z)) * s;
    const dz = z - N[2] + 0.012 * s, ring = Math.max(Math.hypot(x, dz * (dz < 0 ? 1.2 : 0.92)) - wide * s, least - y);
    const v = (Math.abs(x) - (y - (J.arm[1] + deep * s)) * 0.8) * 0.78 + 0.12 * s * smooth(N[2] + 0.045 * s, N[2] - 0.02 * s, z);
    return melt(ring, v, 0.03 * s);
  };
}

/** A lettered patch of `piece`, seen from the way `out` points, `w` × `h` about `at`: { piece, uv }. */
export function patch(piece, at, out, w, h, lift = 0.0015) {
  const Z = unit(out), X = unit(cross([0, 1, 0], Z)), Y = cross(Z, X);
  const near = cut(piece, (x, y, z, i, p) => Math.min(0.3, dot([p.nor[3 * i], p.nor[3 * i + 1], p.nor[3 * i + 2]], Z) * 0.2, dot(sub([x, y, z], at), Z) + 0.12));
  const flat = (x, y, z) => { const d = sub([x, y, z], at); return [dot(d, X), dot(d, Y)]; };
  const cutOut = cut(near, (x, y, z) => { const [u, v] = flat(x, y, z); return Math.min(w / 2 - Math.abs(u), h / 2 - Math.abs(v)); });
  return { piece: swell(cutOut, lift), uv: (x, y, z) => { const [u, v] = flat(x, y, z); return [0.5 + u / w, 0.5 + v / h]; } };
}

/** The pads by themselves, over the undershirt: a plastic arch either side, laced down the front, caps strapped over the shoulders. */
export function barePads(body, P) {
  const { joints: J, size: s, hang, bones } = body, A = J.arm;
  const torso = torsoField(body, { ease: 0.016 * s, chest: P.chest * s }), pads = padField(body, P);
  const span = A[0] + P.out + 0.13 * s;
  let whole = nets((x, y, z) => melt(torso(x, y, z), pads(x, y, z), 0.06 * s), [-span, A[1] - 0.27 * s, -0.26 * s], [span, A[1] + 0.2 * s, 0.26 * s], 0.0115);
  whole = cut(whole, neckHole(body, 0.078, 0.014));
  // Cut round under the chest and up under the arms.
  const edge = (x, y) => y - (A[1] - 0.19 * s + 0.125 * s * smooth(0.1 * s, A[0], Math.abs(x)));
  whole = even(hang(cut(whole, edge), 0.03), body, bones, 6);
  const gap = (x) => Math.abs(x) - 0.009 * s, seam = (x) => Math.abs(x) - A[0] * 0.8;
  const [caps, arches] = split(cut(whole, gap), seam);
  const items = [];
  const put = (name, piece, color, finish) => items.push({ name, piece, color, finish });
  for (const [name, piece, lift] of [['pad arches', cut(arches, (x) => A[0] * 0.8 - 0.002 - Math.abs(x)), 0], ['pad caps', caps, 0.007]]) {
    const out = swell(piece, lift), { back, rim } = lining(out, 0.006);
    put(name, out, 'Pads', 'shell Gloss');
    put(`${name} foam`, join(swell(back, 0.004), rim), '#23262c', 'foam');
  }
  const flat = (p) => ({ ...p, w: undefined });
  const lace = SIDES.flatMap((m) => [0, 1, 2, 3].map((k) => {
    const y = A[1] - (0.045 + 0.032 * k) * s, z = (yy) => { const r = body.torso(yy); return r.front + (0.016 + P.chest) * s + 0.006; };
    return tube([[m * 0.02 * s, y, z(y) - 0.004], [0, y - 0.012 * s, z(y)], [-m * 0.02 * s, y - 0.024 * s, z(y - 0.024 * s) - 0.004]], 0.0022 * s, 6);
  }));
  put('pad laces', hang(flat(join(...lace)), 0.03), 'Trim', 'cloth');
  return items;
}

/** The middle of the leg at height `y`: [x, z], for the left. */
export function legAt({ joints: J }, y) {
  const [a, b] = y > J.shin[1] ? [J.thigh, J.shin] : [J.shin, J.foot], t = clamp((a[1] - y) / (a[1] - b[1]), 0, 1);
  return [mix(a[0], b[0], t), mix(a[2], b[2], t)];
}

/**
 * The skin-tight shirt under a uniform. `hem`: how far down the arm the jersey's sleeves come over it, so only what shows is
 * made: at the neck, down from inside the sleeves and, if `waist`, about the middle, where it shows when he bends. Null: there is no jersey over it, and all of it shows.
 * `opening`: the jersey's hole for the neck (neckHole), past whose edge the shirt lies a little lower, to stay under it however he bends.
 */
export function undershirt(body, hem, waist = false, opening = null) {
  const { joints: J, size: s, suit } = body, bare = hem === null;
  const shirt = cut(suit, (x, y, z, i, p) => {
    const arm = shareOf(body, p, i, body.sets.arm), down = armAlong(body, x, y, z), end = body.bare + 0.032 * s - down;
    if (arm > 0.5) return bare ? end : Math.min(end, down - hem + 0.035 * s);
    if (bare) return y - J.hips[1] - 0.02;
    const throat = Math.min(y - J.arm[1] + 0.1 * s, 0.14 * s - Math.abs(x));
    return waist ? Math.max(throat, Math.min(y - J.hips[1] + 0.03 * s, J.hips[1] + 0.2 * s - y)) : throat;
  });
  // (The suit it is cut from ends in steps, a face at a time, where the arm's skin starts: the hem goes on over the skin in between.)
  const steps = cut(body.arms, (x, y, z) => { const down = armAlong(body, x, y, z), end = body.bare + 0.032 * s - down; return bare ? end : Math.min(end, down - hem + 0.035 * s); });
  const under = !bare && opening ? (x, y, z, i, p) => 0.001 - 0.011 * smooth(-0.002, 0.012 * s, opening(x, y, z)) * (shareOf(body, p, i, body.sets.arm) < 0.5) * smooth(J.arm[1] - 0.095 * s, J.arm[1] - 0.075 * s, y) : 0.001;
  // Its collar covers where the neck's skin starts.
  const collar = cut(body.neck, (x, y, z) => { const up = neckUp(body, y, z); return Math.min(up - body.seam[0] + 0.03 * s, body.seam[1] + 0.006 * s - up); });
  return [
    { name: 'undershirt', piece: swell(join(shirt, steps), under), color: 'Undershirt', finish: 'stretch' },
    { name: 'undershirt collar', piece: swell(collar, 0.0032), color: 'Undershirt', finish: 'stretch' },
  ];
}
