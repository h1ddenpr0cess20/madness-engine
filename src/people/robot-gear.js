import { add, cross, dot, frames, norm, scale, sub } from './human/kit.js';
import { mirror } from './human/skeleton.js';

/**
 * Gear the robot can play in, over the machine (robot-build.js), from the same rigid parts on the same bones.
 *
 * `football`: a helmet (a shell in the robot's own finish, a stripe of its trim down the crown, a smoked visor
 * across the face, rubber ear holes and edging, and a facemask of the frame's metal), shoulder pads over the chest
 * (a shell of the finish, rubber edged, a collar round the neck, a cap over each shoulder) with the robot's number
 * in LEDs set into them front and back, lit in its glow, and cleats under the feet. The skill players' frame (`smooth`
 * look) wears a two-bar mask; the heavy (`angular`) one, a lineman's cage.
 */
export const ROBOT_GEAR = Object.freeze(['football', 'referee']);

/**
 * A shell's sections, as `Mech.loft` takes them ([{ y, w, d, cx, cz, n }, ...], bottom to top), read between them:
 * `at(y)` the section at height `y` (each number in step, as the loft's faces run), `point(th, y, k)` the point of it at
 * `th` round (0 toward +x, π/2 the front), `k` times out from its middle.
 */
export function sections(rings) {
  const at = (y) => {
    let k = 0;
    while (k < rings.length - 2 && rings[k + 1].y < y) k++;
    const A = rings[k], B = rings[k + 1], s = Math.max(0, Math.min(1, (y - A.y) / (B.y - A.y)));
    const l = (q, d = 0) => (A[q] ?? d) + ((B[q] ?? d) - (A[q] ?? d)) * s;
    return { y, w: l('w'), d: l('d'), cx: l('cx'), cz: l('cz'), n: l('n', 2) };
  };
  const point = (th, y, k = 1) => {
    const r = at(y), c = Math.cos(th), sn = Math.sin(th), e = 2 / r.n;
    return [r.cx + k * r.w * Math.sign(c) * Math.abs(c) ** e, y, r.cz + k * r.d * Math.sign(sn) * Math.abs(sn) ** e];
  };
  return { rings, at, point, y0: rings[0].y, y1: rings[rings.length - 1].y };
}

/** The lit segments of each digit, seven-segment style: a top, b top right, c bottom right, d bottom, e bottom left, f top left, g middle. */
const DIGITS = Object.freeze(['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg']);

/** A local frame: an origin and three axes, and the point (x, y, z) in it. */
const frameOf = (O, X, U, F) => ({ O, X, U, F, at: (x, y, z) => add(O, add(scale(X, x), add(scale(U, y), scale(F, z)))) });

/**
 * A surface over a grid, `fn(i, j)` → a point, wound so its faces look along `out(p)` (the way the
 * middle of it faces is checked). `flip` turns it round (an inside lining).
 */
function sheet(M, material, bone, rows, cols, fn, out, { flip = false } = {}) {
  const part = M.part(material);
  const i = Math.floor(rows / 2), j = Math.floor(cols / 2);
  const p = fn(i, j), a = fn(i + 1, j), b = fn(i, j + 1);
  // (The grid stitches (i, j) → (i + 1, j) → (i, j + 1): its faces look along the cross of those two steps.)
  const facing = dot(cross(sub(a, p), sub(b, p)), out(p)) > 0;
  part.grid(rows, cols, (r, c) => {
    const q = fn(r, c);
    return { p: q, w: { [bone]: 1 }, uv: [(q[0] + q[2]) * 3, q[1] * 3] };
  }, { flip: facing === flip });
}

/** A rod swept through points `pts`, radius `r`, its ends capped round. */
function rod(M, material, bone, pts, r, { sides = 8 } = {}) {
  const part = M.part(material), F = frames(pts, Math.abs(norm(sub(pts[pts.length - 1], pts[0]))[1]) > 0.7 ? [0, 0, 1] : [0, 1, 0]);
  part.grid(F.length - 1, sides, (i, j) => {
    const a = (j / sides) * Math.PI * 2, f = F[i], n = add(scale(f.u, Math.cos(a)), scale(f.v, Math.sin(a)));
    return { p: add(f.p, scale(n, r)), n, w: { [bone]: 1 }, uv: [j / sides, i] };
  });
  M.sphere(material, bone, pts[0], r, { segs: sides, rings: 4 });
  M.sphere(material, bone, pts[pts.length - 1], r, { segs: sides, rings: 4 });
}

/**
 * The number `n` (0..99) in LEDs set into a shell: `place(u, v)` → { p, f } is the point of the shell `u` across (as
 * the number reads) and `v` up from the number's middle, and the frame there (`f.z` out of the shell, `f.x` along the
 * reading, `f.y` up); each digit is `h` tall. Each stroke is laid on the shell in short lengths, so it follows the shell
 * round, sunk into it with only its face showing, in a dark rubber seat a little wider than the light.
 */
function number(M, bone, n, place, h) {
  const text = String(Math.max(0, Math.min(99, Math.round(n))));
  const w = h * 0.58, t = h * 0.065, gap = h * 0.2;
  const total = text.length * w + (text.length - 1) * gap;
  /** A stroke from (u0, v0) to (u1, v1), `t` wide either side, in lengths of at most `step`. */
  const stroke = (u0, v0, u1, v1) => {
    const L = Math.hypot(u1 - u0, v1 - v0), k = Math.max(1, Math.ceil(L / 0.014)), horizontal = Math.abs(u1 - u0) > Math.abs(v1 - v0);
    for (let i = 0; i < k; i++) {
      const s = (i + 0.5) / k, { p, f } = place(u0 + (u1 - u0) * s, v0 + (v1 - v0) * s);
      const half = L / k / 2 + 0.0004;
      const H = horizontal ? [half, t, 0.003] : [t, half, 0.003];
      M.box('rubber', bone, add(p, scale(f.z, -0.0015)), [H[0] + 0.0025 * horizontal * (i === 0 || i === k - 1 ? 1 : 0) + (horizontal ? 0 : 0.0025), H[1] + (horizontal ? 0.0025 : 0.0025 * (i === 0 || i === k - 1 ? 1 : 0)), 0.002], { f, bevel: 0.0008 });
      M.box('glow', bone, add(p, scale(f.z, -0.0012)), H, { f, bevel: 0.0008 });
    }
  };
  [...text].forEach((ch, k) => {
    const cx = -total / 2 + w / 2 + k * (w + gap);
    const x0 = cx - w / 2 + t, x1 = cx + w / 2 - t, y0 = -h / 2 + t, y1 = h / 2 - t;
    // (Each stroke stops short of the corners, as a segment does.)
    const g = t * 1.15;
    const seg = {
      a: [x0 + g, y1, x1 - g, y1], g: [x0 + g, 0, x1 - g, 0], d: [x0 + g, y0, x1 - g, y0],
      f: [x0, y1 - g, x0, g], b: [x1, y1 - g, x1, g], e: [x0, -g, x0, y0 + g], c: [x1, -g, x1, y0 + g],
    };
    // (A one stands in the middle of its place, as a jersey's does, with a flag at its top.)
    if (ch === '1') {
      stroke(cx, y1 + t * 0.6, cx, y0 - t * 0.6);
      stroke(cx - t * 4.2, y1 - t * 1.2, cx - t * 1.6, y1 - t * 1.2);
      return;
    }
    for (const sg of DIGITS[+ch]) stroke(...seg[sg]);
  });
}

/**
 * The helmet, round the head: `head` is its frame ({ O, X, U, F }: its middle, its left, up and forward) and its
 * half-extents { w, h, d }. `mask`: 'skill' (two bars and a short upright) or 'cage' (a lineman's: four bars, two uprights).
 */
function helmet(M, head, { mask }) {
  const B = 'head', { w, h, d } = head;
  // The shell: an egg round the head, a little longer than it is wide, the crown up over it and the back down to the nape.
  const a = w + 0.034, b = d + 0.042, top = h + 0.04, low = h + 0.03;
  const H = frameOf(add(head.O, scale(head.F, -0.012)), head.X, head.U, head.F);
  /** A point on the shell at azimuth `p` (0 straight ahead, toward the left as it grows) and elevation `e`, `k` times out. */
  const shell = (p, e, k = 1) => {
    const c = Math.cos(e), s = Math.sin(e);
    // (Below the middle it tucks in, as a helmet does round the jaw.)
    const tuck = e < 0 ? 1 - 0.1 * (1 - c) : 1;
    return H.at(a * Math.sin(p) * c * tuck * k, (e >= 0 ? top : low) * s * k, b * Math.cos(p) * c * tuck * k);
  };
  const out = (p) => sub(p, H.O);
  const BROW = 0.3, CHIN = -0.62, BACK = -0.95, OPEN = 1.05; // the face is open from the brow to the chin, OPEN either side
  const TOPE = Math.PI / 2 - 1e-3;
  const R = 12, C = 32;
  // The crown, all round from the brow up; the skirt round the back and sides, down past the ears, its front edges the
  // sides of the opening, swept down and forward along the jaw to the chin.
  const crown = (k) => (i, j) => shell((j / C) * Math.PI * 2, BROW + (TOPE - BROW) * (i / R), k);
  const skirtE = (p) => { const f = Math.min(1, Math.abs(Math.PI - p) / (Math.PI - OPEN)); return BACK + (CHIN - BACK) * f * f; };
  const skirt = (k) => (i, j) => { const p = OPEN + (2 * Math.PI - 2 * OPEN) * (j / C); return shell(p, BROW + (skirtE(p) - BROW) * (i / 8), k); };
  sheet(M, 'plate', B, R, C, crown(1), out);
  sheet(M, 'plate', B, 8, C, skirt(1), out);
  // Lined inside with black padding, so the shell has an inside to see.
  sheet(M, 'rubber', B, 6, 20, (i, j) => crown(0.93)(i * 2, j * 1.6), out, { flip: true });
  sheet(M, 'rubber', B, 4, 20, (i, j) => skirt(0.93)(i * 2, j * 1.6), out, { flip: true });
  // Rubber edging round the opening and along the bottom: the brow across the front, the jaw flaps' edges and the hem.
  const ed = 0.0075;
  const edge = (pts) => rod(M, 'rubber', B, pts, ed);
  const N = 14;
  edge(Array.from({ length: N + 1 }, (_, k) => shell(-OPEN + (2 * OPEN) * (k / N), BROW, 0.97)));
  edge(Array.from({ length: 2 * N + 1 }, (_, k) => { const p = OPEN + (2 * Math.PI - 2 * OPEN) * (k / (2 * N)); return shell(p, skirtE(p), 0.97); }));
  for (const s of [1, -1]) edge(Array.from({ length: 7 }, (_, k) => shell(s * OPEN, BROW + (CHIN - BROW) * (k / 6), 0.97)));
  // The stripe: a band of trim from the brow over the crown and down the back.
  const S = 0.014, lift = 1.012, steps = 18;
  const path = [];
  for (let k = 0; k <= steps; k++) path.push(BROW + (TOPE - BROW) * (k / steps));
  const meridian = [...path.map((e) => [0, e]), ...path.slice().reverse().slice(1).map((e) => [Math.PI, e])];
  for (let k = 0; k <= 8; k++) meridian.push([Math.PI, (BROW - 0.02) + (BACK + 0.1 - BROW) * (k / 8)]);
  sheet(M, 'trim', B, meridian.length - 1, 1, (i, j) => {
    const [p, e] = meridian[i];
    const q = shell(p, e, lift);
    return add(q, scale(H.X, (j - 0.5) * 2 * S));
  }, out);
  // A smoked visor across the face, just inside the opening.
  sheet(M, 'glass', B, 8, 16, (i, j) => shell(-OPEN + (2 * OPEN) * (j / 16), CHIN + 0.05 + (BROW - CHIN - 0.05) * (i / 8), 0.9), out);
  // Ear holes: a rubber ring each side, through the shell.
  for (const s of [1, -1]) {
    const c = shell(s * Math.PI / 2, -0.2, 1), n = norm(sub(c, H.O));
    M.cylinder('rubber', B, add(c, scale(n, -0.006)), add(c, scale(n, 0.004)), 0.014, { ch: 0.002, segs: 14, ref: head.U });
  }

  // The facemask, of the frame's metal: bars across the face, standing off it in the middle and fixed to the jaw flaps at the ends.
  const r = 0.0055;
  const bar = (e, k = 1.0) => Array.from({ length: 17 }, (_, i) => {
    const p = -OPEN * 1.02 + (2 * OPEN * 1.02) * (i / 16), mid = Math.cos((p / OPEN) * Math.PI / 2);
    return shell(p, e, 1 + 0.02 + 0.16 * k * mid);
  });
  const bars = mask === 'cage' ? [0.12, -0.12, -0.36, -0.58] : [-0.12, -0.5];
  for (const e of bars) rod(M, 'metal', B, bar(e), r);
  const upright = (p) => {
    const lo = bars[bars.length - 1], hi = mask === 'cage' ? bars[0] : bars[0];
    const k = Math.cos((p / OPEN) * Math.PI / 2);
    return Array.from({ length: 5 }, (_, i) => shell(p, lo + (hi - lo) * (i / 4), 1 + 0.02 + 0.16 * k));
  };
  if (mask === 'cage') for (const p of [-0.22, 0.22]) rod(M, 'metal', B, upright(p), r);
  else rod(M, 'metal', B, upright(0), r);
  // Clips where the mask meets the shell.
  for (const s of [1, -1]) for (const e of bars) M.box('rubber', B, shell(s * OPEN * 1.02, e, 1.02), [0.006, 0.009, 0.006], { bevel: 0.002 });
}

/**
 * The shoulder pads: a shell over the chest (cross-sections `rings`, as `Mech.loft` takes them), rubber edged, a
 * collar round the neck, a cap over each shoulder, and the number in LEDs set into it front and back.
 */
function pads(M, J, G, { rings, num, cap }) {
  const { shoulder: SH, torso: T } = G;
  M.loft('plate', 'chest', rings, { segs: 36 });
  // The hem: a rubber band round the bottom edge.
  const r0 = rings[0];
  M.loft('rubber', 'chest', [
    { ...r0, y: r0.y - 0.006, w: r0.w + 0.004, d: r0.d + 0.004 },
    { ...r0, y: r0.y + 0.012, w: r0.w + 0.004, d: r0.d + 0.004 },
  ], { segs: 36, capTop: false, capBottom: false });
  // The collar: a rubber roll round the neck where the pads meet over it.
  const neck = J.neck;
  M.lathe('rubber', 'chest', [0, rings[rings.length - 1].y - 0.012, neck[2] - 0.004], [0, rings[rings.length - 1].y + 0.018, neck[2] - 0.004],
    [[0, 0.046 * T], [0, 0.064 * T], [0.015, 0.068 * T], [0.03, 0.06 * T], [0.03, 0.046 * T]], { segs: 28, squash: 0.85 });
  // The number, in LEDs set into the shell, on the front and the back.
  const mid = (rings.find((r) => r.number) ?? rings[1]).y;
  const { at } = sections(rings);
  for (const side of [1, -1]) {
    number(M, 'chest', num, (u, v) => {
      // (The number reads left to right from in front of it: across the front toward +x, across the back toward −x.)
      const y = mid + v, x = side * u, r = at(y), q = Math.min(0.999, Math.abs(x / r.w));
      const zz = r.d * Math.pow(1 - Math.pow(q, r.n), 1 / r.n);
      // Out of the shell: the superellipse's gradient there.
      const nx = Math.sign(x) * Math.pow(q, r.n - 1) / r.w, nz = Math.pow(zz / r.d, r.n - 1) / r.d;
      const z = norm([nx, 0, side * nz]);
      const along = norm(cross([0, 1, 0], z));
      return { p: [x, y, r.cz + side * zz], f: { x: along, y: cross(z, along), z } };
    }, cap.number);
  }
  // The caps: a dome over each shoulder, rubber rimmed, on the collarbone so it rides up with a shrug.
  for (const m of [1, -1]) {
    const S = m > 0 ? 'L' : 'R', bone = `clavicle${S}`;
    const sh = mirror(J.shoulder, m);
    const c = add(sh, [m * cap.out, cap.up, 0]);
    // Its axis up and out over the arm.
    const ax = norm([m * Math.sin(cap.tilt), Math.cos(cap.tilt), 0]);
    const R = cap.r * SH, Hh = cap.h * SH, prof = [];
    for (let i = 0; i <= 10; i++) { const t = (i / 10) * (Math.PI / 2); prof.push([Hh * Math.sin(t), R * Math.cos(t)]); }
    // (A dome's profile from the rim to the top: [s along the axis, radius].)
    const ring = [[0, R * 0.92], [0, R], ...prof.slice(1)];
    M.lathe('plate', bone, c, add(c, scale(ax, Hh)), ring, { segs: 28, squash: cap.squash });
    M.lathe('rubber', bone, add(c, scale(ax, -0.008)), add(c, scale(ax, 0.008)), [[0, R * 0.9], [0, R + 0.006], [0.016, R + 0.006], [0.016, R * 0.9]], { segs: 28, squash: cap.squash });
  }
}

/** Cleats: studs of the frame's metal under each foot. */
function cleats(M, J, G) {
  const FT = G.foot;
  for (const m of [1, -1]) {
    const S = m > 0 ? 'L' : 'R', an = mirror(J.ankle, m), ball = mirror(J.ball, m);
    const studs = [[-0.03, -0.02], [0.03, -0.02], [-0.03, 0.06], [0.03, 0.06], [-0.032, 0.13], [0.032, 0.13], [0, 0.17]];
    for (const [x, z] of studs) {
      const p = [an[0] + x * FT, 0.008, (z < 0.1 ? an[2] + 0.04 : ball[2] - 0.13) + z * (1 + (FT - 1) * 0.6)];
      // (Those ahead of the ball are on the toes, and bend with them.)
      M.cylinder('metal', `${p[2] > ball[2] ? 'toes' : 'foot'}${S}`, p, [p[0], -0.004, p[2]], 0.0075 * FT, { r1: 0.005 * FT, ch: 0.001, segs: 8 });
    }
  }
}

/**
 * Football gear for a robot of build `G` (ROBOT_BUILDS) over Mech `M`: `head` is the head's frame and half-extents
 * (from robot-build.js), `num` the number it wears.
 */
export function footballGear(M, J, G, { head, num = 0 }) {
  const angular = G.look === 'angular';
  helmet(M, head, { mask: angular ? 'cage' : 'skill' });
  const { torso: T, depth: D } = G;
  const dz = D / 0.62;
  const rings = angular
    ? [
      // (Out past the chest, but not out over the arms, which swing beside it under the caps.)
      { y: 1.2, w: 0.135 * T, d: 0.106 * T * dz, cz: -0.01, n: 3 },
      { y: 1.3, w: 0.158 * T, d: 0.112 * T * dz, cz: -0.01, n: 3.6, number: true },
      { y: 1.4, w: 0.172 * T, d: 0.116 * T * dz, cz: -0.01, n: 3.8 },
      { y: 1.47, w: 0.172 * T, d: 0.108 * T * dz, cz: -0.012, n: 3.8 },
      { y: 1.515, w: 0.13 * T, d: 0.085 * T * dz, cz: -0.015, n: 3.4 },
    ]
    : [
      { y: 1.24, w: 0.168 * T, d: 0.112 * T * dz, cz: -0.02, n: 3.4 },
      { y: 1.32, w: 0.178 * T, d: 0.118 * T * dz, cz: -0.02, n: 3.8, number: true },
      { y: 1.42, w: 0.18 * T, d: 0.115 * T * dz, cz: -0.02, n: 4 },
      { y: 1.475, w: 0.165 * T, d: 0.1 * T * dz, cz: -0.02, n: 3.6 },
      { y: 1.5, w: 0.11 * T, d: 0.07 * T * dz, cz: -0.02, n: 3 },
    ];
  pads(M, J, G, {
    rings, num,
    cap: angular
      ? { r: 0.1, h: 0.06, out: 0.03, up: 0.075, tilt: 0.5, squash: 1.0, number: 0.11 * T }
      : { r: 0.085, h: 0.055, out: 0.015, up: 0.04, tilt: 0.55, squash: 1.0, number: 0.1 },
  });
  cleats(M, J, G);
}

/**
 * A referee's gear for a robot of build `G` over Mech `M`, made of its shell and trim (in the referee's finish, a white
 * shell and black trim): a shirt striped in the two, worn over the chest, with a black collar and hem and short striped
 * sleeves over the shoulders; black pants (robot-build.js makes the pelvis and thighs of trim); a ball cap of the shell,
 * piped in trim, with a dark-lined bill; a whistle of the frame's metal on a black lanyard; and the penalty flag tucked
 * in the belt, in the glow (a referee's accent is yellow). `head` and `torso` are the head's frame and the chest's
 * sections (from robot-build.js).
 */
export function refereeGear(M, J, G, { head, torso }) {
  const { limb: L, shoulder: SH } = G;

  // ——— the shirt: bands of the shell and the trim all the way round, just over the chest, from the hem to the collar.
  const BANDS = 36, ROWS = 18, K = 1.03;
  const lo = torso.y0 + 0.008, hi = torso.y1 - 0.014;
  const out = (p) => { const r = torso.at(p[1]); return [p[0] - r.cx, 0, p[2] - r.cz]; };
  // (Each band a few columns across, so it follows the chest round; the first centered on the front.)
  for (let k = 0; k < BANDS; k++) {
    const th0 = Math.PI / 2 + ((k - 0.5) / BANDS) * Math.PI * 2;
    sheet(M, k % 2 ? 'trim' : 'plate', 'chest', ROWS, 3, (i, j) => torso.point(th0 + (j / 3) * ((Math.PI * 2) / BANDS), lo + (hi - lo) * (i / ROWS), K), out);
  }
  // The hem: a black band round the bottom. The collar: a black crew neck from the top of the shirt in to the neck.
  const ring = (y, k) => { const r = torso.at(y); return { y, w: r.w * k, d: r.d * k, cx: r.cx, cz: r.cz, n: r.n }; };
  M.loft('trim', 'chest', [ring(lo - 0.004, K + 0.012), ring(lo + 0.018, K + 0.012)], { segs: 36, capTop: false, capBottom: false });
  // (The collar: a narrow roll round the neck, from the shirt's top edge over to the neck.)
  const edge = ring(hi - 0.006, K + 0.006), least = 0.047;
  const roll = (y, w, d) => ({ ...edge, y, w, d, n: 2 });
  M.loft('trim', 'chest', [
    roll(hi - 0.008, edge.w, edge.d),
    roll(hi + 0.002, edge.w * 1.015, edge.d * 1.015),
    roll(torso.y1, Math.max(least, edge.w * 0.72), Math.max(least * 0.9, edge.d * 0.72)),
    roll(torso.y1 + 0.008, least, least * 0.9),
    roll(torso.y1 + 0.006, least * 0.82, least * 0.74),
  ], { segs: 36, capTop: false, capBottom: false });

  // ——— the sleeves: striped over each shoulder and down the upper arm, a black band at the hem. Each is a dome over
  // the shoulder's joint, so it covers the shoulder cap however the arm turns, and a tube on down the arm.
  for (const m of [1, -1]) {
    const S = m > 0 ? 'L' : 'R', bone = `arm${S}`, sh = mirror(J.shoulder, m), el = mirror(J.elbow, m);
    const ax = norm(sub(el, sh)), u = norm(sub([0, 0, 1], scale(ax, ax[2]))), v = cross(ax, u);
    const R = 0.063 * SH, len = Math.hypot(...sub(el, sh)) * 0.5, rEnd = 0.052 * L;
    // The profile from the top of the dome (s = −R) down the arm: [s along the arm, radius].
    const prof = [];
    for (let i = 0; i <= 8; i++) { const t = -Math.PI / 2 + (i / 8) * (Math.PI / 2); prof.push([R * Math.sin(t), R * Math.cos(t)]); }
    for (let i = 1; i <= 8; i++) { const t = i / 8; prof.push([len * t, R + (rEnd - R) * Math.sin((t * Math.PI) / 2)]); }
    prof[0] = [-R, 0.002];
    const BAND = 16;
    const at = (th, i) => { const [s, r] = prof[i]; return add(add(sh, scale(ax, s)), add(scale(u, Math.cos(th) * r), scale(v, Math.sin(th) * r))); };
    const sOut = (p) => sub(p, add(sh, scale(ax, Math.min(0, dot(sub(p, sh), ax)))));
    for (let k = 0; k < BAND; k++) {
      const th0 = (k / BAND) * Math.PI * 2;
      sheet(M, k % 2 ? 'trim' : 'plate', bone, prof.length - 1, 2, (i, j) => at(th0 + (j / 2) * ((Math.PI * 2) / BAND), i), sOut);
    }
    const hem = add(sh, scale(ax, len));
    M.cylinder('trim', bone, add(hem, scale(ax, -0.016)), add(hem, scale(ax, 0.004)), rEnd + 0.003, { ch: 0.003, segs: 24, ref: u });
  }

  // ——— the cap: a crown down over the top of the head, piped in trim, a button on top, and a bill out in front.
  const { w, h, d } = head;
  const H = frameOf(head.O, head.X, head.U, head.F);
  const ca = w + 0.008, cb = d + 0.008, ct = h + 0.01;
  const cap = (p, e, k = 1) => H.at(ca * Math.sin(p) * Math.cos(e) * k, ct * Math.sin(e) * k, cb * Math.cos(p) * Math.cos(e) * k);
  const capOut = (p) => sub(p, H.O);
  const RIM = -0.02, TOPE = Math.PI / 2 - 1e-3;
  sheet(M, 'plate', 'head', 12, 36, (i, j) => cap((j / 36) * Math.PI * 2, RIM + (TOPE - RIM) * (i / 12)), capOut);
  // Its edge, rolled.
  rod(M, 'plate', 'head', Array.from({ length: 37 }, (_, j) => cap((j / 36) * Math.PI * 2, RIM, 1.0)), 0.004, { sides: 6 });
  // Piping down the six seams, from the button to the rim.
  for (let k = 0; k < 6; k++) {
    const p0 = ((k + 0.5) / 6) * Math.PI * 2;
    sheet(M, 'trim', 'head', 10, 1, (i, j) => cap(p0 + (j - 0.5) * 0.035, RIM + 0.03 + (TOPE - 0.05 - RIM - 0.03) * (i / 10), 1.008), capOut);
  }
  M.sphere('trim', 'head', cap(0, TOPE, 1.005), 0.011, { segs: 12, rings: 6, axis: head.U });
  // The bill: from the rim across the front, out ahead, curved down at its sides; white on top, dark beneath, its edge rolled.
  const SPAN = 1.0, reach = 0.078, B = 18;
  const root = (j) => cap(-SPAN + 2 * SPAN * j, RIM + 0.02, 0.985);
  const tip = (j) => {
    const p = -SPAN + 2 * SPAN * j, f = Math.cos((p / SPAN) * (Math.PI / 2));
    return add(add(cap(p, RIM + 0.02, 1), scale(head.F, reach * f)), scale(head.U, -0.022 * (1 - f) - 0.008 * f));
  };
  const T = 0.0035;
  sheet(M, 'plate', 'head', 4, B, (i, j) => { const a = root(j / B), b = tip(j / B), t = i / 4; return add(add(a, scale(sub(b, a), t)), scale(head.U, T * t)); }, () => head.U);
  sheet(M, 'rubber', 'head', 4, B, (i, j) => { const a = root(j / B), b = tip(j / B), t = i / 4; return add(add(a, scale(sub(b, a), t)), scale(head.U, -T * t)); }, () => scale(head.U, -1));
  rod(M, 'plate', 'head', Array.from({ length: B + 1 }, (_, j) => tip(j / B)), T, { sides: 8 });

  // ——— the whistle on its lanyard: a black cord from either side of the collar down the chest to it.
  const wy = lo + (hi - lo) * 0.5;
  const front = (y, x, k) => { const r = torso.at(y), q = Math.min(0.95, Math.abs(x / r.w)); return [x, y, r.cz + k * r.d * Math.pow(1 - Math.pow(q, r.n), 1 / r.n)]; };
  // (The cord lies on the shirt at the collar and comes away from it as it falls, out to the whistle's ring.)
  const CLEAR = 0.024; // how far out from the shirt the whistle's middle hangs: its barrel's radius and a little air
  const cord = (m) => Array.from({ length: 11 }, (_, i) => {
    const t = i / 10, y = hi + 0.005 + (wy + 0.026 - hi - 0.005) * t, x = m * 0.058 * (1 - t) ** 1.3;
    return add(front(y, x, K), [0, 0, 0.004 + (CLEAR - 0.004) * t * t]);
  });
  for (const m of [1, -1]) rod(M, 'rubber', 'chest', cord(m), 0.0035, { sides: 6 });
  // A barrel across, the mouthpiece out to one side, a ring on top where the cord meets it.
  const wp = add(front(wy, 0, K), [0, 0, CLEAR]);
  M.cylinder('metal', 'chest', add(wp, [-0.016, 0, 0]), add(wp, [0.02, 0, 0]), 0.0155, { ch: 0.005, segs: 18, ref: [0, 1, 0] });
  M.box('metal', 'chest', add(wp, [-0.03, 0.008, 0]), [0.014, 0.0065, 0.009], { bevel: 0.0025 });
  M.box('rubber', 'chest', add(wp, [0.004, 0.0135, 0.01]), [0.007, 0.0035, 0.004], { bevel: 0.0012 });
  M.cylinder('metal', 'chest', add(wp, [0, 0.015, 0]), add(wp, [0, 0.025, 0]), 0.005, { ch: 0.0012, segs: 10 });

  // ——— the flag: tucked into the belt on his right hip, hanging down the outside of the thigh.
  // (A cloth hanging from where it is gathered under the belt: narrow there, opening out below, in a couple of soft
  // folds; its two faces.)
  const belt = 1.05, f0 = [-0.132 * G.hip, belt + 0.004, 0.064 * G.hip], dn = norm([-0.06, -1, 0.1]);
  const face = norm(sub([-0.55, 0, 0.84], scale(dn, dot([-0.55, 0, 0.84], dn))));
  const across = cross(dn, face), LEN = 0.1;
  const cloth = (side) => (i, j) => {
    const t = i / 8, u = j / 6 - 0.5, half = 0.008 + 0.022 * Math.sqrt(t);
    const fold = 0.006 * t * Math.cos(u * Math.PI * 3) + 0.004 * t * t;
    return add(add(add(f0, scale(dn, LEN * t)), scale(across, u * 2 * half)), scale(face, fold + side * 0.0012));
  };
  sheet(M, 'glow', 'hips', 8, 6, cloth(1), () => face);
  sheet(M, 'glow', 'hips', 8, 6, cloth(-1), () => scale(face, -1));
  // Where it is gathered: a little knot of it standing out of the waistband.
  M.sphere('glow', 'hips', add(f0, scale(face, 0.004)), 0.009, { segs: 10, rings: 5 });
}
