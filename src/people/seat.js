import { gather } from '../printable/gather.js';

/**
 * Seats on furniture, for somebody to sit on: `man.sitAt(seat)` puts any figure of the library on one, as it puts a passenger in a
 * truck (driver.js does both). The hips go down on the seat as far as it gives, the back to its back if it has one, the feet on the
 * floor in front of it and the hands on the knees; any clip can be played over it, and what the hands hold stays in them.
 *
 *     import { seatsOf } from 'madness-engine/people/seat';
 *
 *     const [left, right] = seatsOf(GFX, bench.group);   // a park bench seats two
 *     man.sitAt(left);
 *     man.pose({ clip: 'sit', time });
 *     man.getUp();                                       // stood up in front of it
 *
 * A prop may say where it is sat on, in its own frame: `userData.seats`, a list of { at: [x, top, z] (the middle of the seat's top),
 * turn (radians about y; 0 faces +z, as everything in the library does), back: { y, z, lean } or null, out: [x, 0, z] }. A back's `y` and
 * `z` are a point on its front face, up from the seat's top and back from the middle of the seat, and `lean` how far it leans back
 * (radians). Anything else is measured: the top of it over its middle, a back if something stands up behind that, and, if it is much
 * wider than it is deep, a seat for each one it has room for side by side.
 */
export const SEAT = 'seat';

/** Where a ray from `origin` along `dir` meets the triangles in `corners` (9 numbers each), as distances along it, nearest first. */
export function hitsAlong(corners, origin, dir) {
  const [ox, oy, oz] = origin, [dx, dy, dz] = dir, out = [];
  for (let o = 0; o + 8 < corners.length; o += 9) {
    const ax = corners[o], ay = corners[o + 1], az = corners[o + 2];
    const e1x = corners[o + 3] - ax, e1y = corners[o + 4] - ay, e1z = corners[o + 5] - az;
    const e2x = corners[o + 6] - ax, e2y = corners[o + 7] - ay, e2z = corners[o + 8] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-14) continue;
    const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t >= 0) out.push(t);
  }
  return out.sort((a, b) => a - b);
}

/** The highest point of the triangles in `corners` straight over (x, z), below `under` if it is given; -Infinity if there is none. */
export function topAt(corners, x, z, under = Infinity) {
  let top = -Infinity;
  for (let o = 0; o + 8 < corners.length; o += 9) {
    const ax = corners[o], az = corners[o + 2], bx = corners[o + 3], bz = corners[o + 5], cx = corners[o + 6], cz = corners[o + 8];
    if ((x < ax && x < bx && x < cx) || (x > ax && x > bx && x > cx) || (z < az && z < bz && z < cz) || (z > az && z > bz && z > cz)) continue;
    const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(d) < 1e-14) continue;
    const s = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, t = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d;
    if (s < 0 || t < 0 || s + t > 1) continue;
    const y = corners[o + 1] + s * (corners[o + 4] - corners[o + 1]) + t * (corners[o + 7] - corners[o + 1]);
    if (y > top && y < under) top = y;
  }
  return top;
}

/** The box round `corners`: { lo, hi } (each [x, y, z]). */
export function boxOf(corners) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < corners.length; i += 3) for (let k = 0; k < 3; k++) { const v = corners[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  return { lo, hi };
}

/** What of `object` is drawn, in its own frame (not the world's): its triangles, as gather gives them. */
export function ownCorners(GFX, object) {
  object.updateWorldMatrix?.(true, false);
  const { corners } = gather(object), e = new GFX.Matrix4().copy(object.matrixWorld).invert().elements;
  for (let i = 0; i + 2 < corners.length; i += 3) {
    const x = corners[i], y = corners[i + 1], z = corners[i + 2];
    corners[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; corners[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; corners[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  return corners;
}

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/**
 * Where `corners` (a thing's triangles in its own frame) can be sat on: a list of { at, turn, back, out } as `userData.seats` has them,
 * or [] if it has no flat top over its middle to sit on.
 */
export function measureSeats(corners) {
  if (corners.length < 9) return [];
  const { lo, hi } = boxOf(corners), W = hi[0] - lo[0], D = hi[2] - lo[2], H = hi[1] - lo[1];
  if (!(W > 0 && D > 0 && H > 0)) return [];
  const n = W > 1.6 * D ? Math.max(1, Math.min(6, Math.floor(W / (0.8 * D)))) : 1, cz = (lo[2] + hi[2]) / 2, seats = [];
  for (let i = 0; i < n; i++) {
    const x = lo[0] + (W * (i + 0.5)) / n, span = W / n;
    // The top over its middle: it must be there (a ray may go down between the slats of a bench), and about level.
    const tops = [];
    for (let a = -2; a <= 2; a++) for (let b = -3; b <= 3; b++) { const y = topAt(corners, x + 0.1 * a * span, cz + (0.25 / 3) * b * D); if (y > -Infinity) tops.push(y); }
    if (tops.length < 14) continue;
    const top = median(tops), level = tops.filter((y) => Math.abs(y - top) < Math.max(0.06 * H, 0.02 * (W + D)));
    if (level.length < 0.6 * tops.length) continue;
    // A back: something standing well up behind the middle.
    const behind = topAt(corners, x, lo[2] + 0.06 * D);
    let back = null, placeZ = cz;
    const rise = behind - top;
    if (rise > 0.15 * Math.max(H, top - lo[1]) && rise > 0.05 * (W + D)) {
      const face = (y) => { const t = hitsAlong(corners, [x, y, hi[2] + 1], [0, 0, -1]).find((d) => hi[2] + 1 - d < cz); return t === undefined ? null : hi[2] + 1 - t; };
      // Its front face, at heights up it (a bench's back is slats, with gaps between).
      const found = [];
      for (let k = 1; k <= 9; k++) { const y = top + (k / 10) * rise, z = face(y); if (z !== null) found.push([y, z]); }
      if (found.length) {
        const [[y1, z1]] = found, [y2, z2] = found[found.length - 1];
        placeZ = (z1 + hi[2]) / 2;
        const lean = y2 - y1 < 0.1 * rise ? 0.12 : Math.min(0.45, Math.max(0, Math.atan2(z1 - z2, y2 - y1)));
        back = { y: y1 - top, z: z1 - placeZ, lean };
      }
    }
    // Without one, sat toward the back of it.
    back ??= { y: 0, z: lo[2] - placeZ, lean: 0 };
    seats.push({ at: [x, top, placeZ], turn: 0, back, out: [x, lo[1], hi[2] + Math.max(0.35, 0.6 * D)], floor: lo[1] });
  }
  return seats;
}

/**
 * A seat, as `sitAt` takes it, at `at` (the middle of its top) in `parent`'s frame, facing `turn` (radians about y), with the floor at
 * `floor`; `back` and `out` as `userData.seats` has them.
 */
export function createSeat(GFX, parent, { at, turn = 0, back = null, out = null, floor = 0, name = 'seat' }) {
  const place = new GFX.Group();
  place.name = `${name}'s place`;
  place.position.set(at[0], floor, at[2]);
  place.rotation.y = turn;
  parent.add(place);
  const top = at[1] - floor, b = back ?? { y: 0, z: -0.2, lean: 0 };
  // Where to stand up to, in the place's own frame.
  const c = Math.cos(turn), s = Math.sin(turn), dx = (out?.[0] ?? at[0]) - at[0], dz = (out?.[2] ?? at[2] + 0.5) - at[2];
  const stand = Object.freeze([dx * c - dz * s, 0, dx * s + dz * c]);
  let taken = null;
  return Object.freeze({
    kind: SEAT, name, group: place, back: Object.freeze({ ...b }),
    get top() { return top; },
    slide: 0,
    adjust() {},
    goes: Object.freeze({ slide: Object.freeze([0, 0]), raise: Object.freeze([0, 0]) }),
    wheel: null, pedals: null,
    now: Object.freeze({ turn: 0, throttle: 0, brake: 0, speed: 0, steer: 0 }),
    out: stand,
    take(who) { const was = taken; taken = who; if (was && was !== who) was.left(); },
    leave(who) { if (taken === who) taken = null; },
    get taken() { return Boolean(taken); },
    truck: null,
    drawnBy: () => false,
  });
}

const made = new WeakMap();
/**
 * The seats of `object` (a chair, a bench, a haybale: anything with a flat top over its middle), made once and kept: what its
 * `userData.seats` says, or what is measured of it. [] if there is nowhere on it to sit.
 */
export function seatsOf(GFX, object) {
  if (made.has(object)) return made.get(object);
  let marked = null;
  object.traverse?.((o) => { if (!marked && Array.isArray(o.userData?.seats)) marked = o; });
  const list = marked ? marked.userData.seats.map((s) => ({ floor: 0, ...s })) : measureSeats(ownCorners(GFX, object));
  const into = marked ?? object;
  const seats = Object.freeze(list.map((s, i) => createSeat(GFX, into, { ...s, name: list.length > 1 ? `seat ${i + 1}` : 'seat' })));
  made.set(object, seats);
  return seats;
}

/** Whether `thing` is a seat of this file's. */
export const isFurnitureSeat = (thing) => thing?.kind === SEAT && Boolean(thing.group);
