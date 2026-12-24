import { noise } from '../../models/sdf.js';
import { add, armAlong, block, cross, dot, mix, neckUp, range, shareOf, SIDES, sub, unit } from '../athlete/body.js';
import { both, clamp, cut, even, flip, grid, join, lining, melt, nets, sewn, shade, smooth, split, swell, tube } from '../athlete/cloth.js';
import { boneWeights, legOf, LIFT, other } from '../hockey/gear.js';

/**
 * What a figure skater wears, piece by piece, as the players' gear is (hockey/gear.js): every builder takes the measured
 * body and the choices, and returns [{ name, piece, color, finish, bone }, ...]. A costume is cut from the body's own
 * surface, so it bends as she does; the skirt is hung from it.
 */

/** What can be chosen of the gear, the default first: a dress for her, a shirt and trousers for him. */
export const FIGURE_SKATER_GEAR = Object.freeze({
  Costume: ['Dress', 'Catsuit', 'Shirt'],
  Skirt: ['Flared', 'Petals', 'Short', 'None'],
  Neckline: ['Sweetheart', 'V-neck', 'One shoulder', 'High'],
  Sleeves: ['Long', 'Sheer', 'Cap', 'None'],
  Crystals: ['Scattered', 'Edged', 'Swirl', 'None'],
  Sash: ['None', 'On'],
  Gloves: ['None', 'Short'],
  Headpiece: ['None', 'Tiara', 'Headband'],
  Legs: ['Tights', 'Over the boots'],
  Steel: ['Steel', 'Black', 'Gold'],
});

/** The colors of the gear, and what each is on. */
export const FIGURE_SKATER_COLORS = Object.freeze({
  Costume: 'the bodice, the catsuit or the shirt', Skirt: 'the skirt, and the panels of a catsuit', Lining: 'under the skirt', Trim: 'the edges, the sash and the headpiece', Crystals: 'the crystals',
  Mesh: 'the sheer cloth above the neckline and down the arms', Tights: 'the tights, and the nude cloth where a costume only looks bare', Trousers: 'the trousers', Gloves: 'the gloves', Skates: 'the boots', Soles: 'the soles and heels', Laces: 'the laces',
});

const put = (items) => (name, piece, color, finish, more = {}) => { if (piece.idx.length) items.push({ name, piece, color, finish, ...more }); };

/** Whether it hangs from two straps, for want of sleeves in its own cloth. */
const strapped = (kind, sleeves) => kind === 'Sweetheart' && (sleeves === 'None' || sleeves === 'Sheer');

/** How far inside the neckline a point is: above nothing, it is the costume's; below, the mesh's (or skin's). */
function neckline(body, kind, sleeves) {
  const { joints: J, size: s } = body, top = J.arm[1], strap = strapped(kind, sleeves);
  return (x, y, z) => {
    const ax = Math.abs(x), front = smooth(J.neck[2] - 0.03 * s, J.neck[2] + 0.03 * s, z), back = (top - 0.12 * s + 0.35 * ax ** 1.2) - y;
    if (kind === 'High') return 0.2 * s;
    if (kind === 'One shoulder') return top + 0.0 * s + 0.62 * x + 0.02 * s * Math.sin(x * 16) - y;
    // (The heart's two rounds, and up to the straps.)
    const sweet = top - 0.082 * s + 0.028 * s * Math.sin(clamp(ax / (0.115 * s), 0, 1) * Math.PI) + 0.5 * Math.max(0, ax - 0.1 * s) - y;
    const vee = top - 0.17 * s + ax * 1.75 - y;
    const low = mix(back, kind === 'V-neck' ? vee : sweet, front);
    // The heart is held up over the shoulders, before and behind, by the tops of its sleeves, unless it has straps for that.
    return kind === 'V-neck' || strap ? low : both(low, ax - 0.1 * s, 0.02 * s);
  };
}

/** The body's surface as a costume lies on it: lined, so it goes over the bust and the waist in one sweep, and nothing under it shows. */
function linedOf(body) {
  if (body.lined) return body.lined;
  const { joints: J, size: s, suit } = body, n = suit.pos.length / 3, pos = suit.pos.slice(), wide = 0.034 * s, cell = 0.008 * s, cells = new Map(), bins = new Map();
  const at = (i) => [suit.pos[3 * i], suit.pos[3 * i + 1], suit.pos[3 * i + 2]], key = (p, size) => p.map((v) => Math.floor(v / size));
  const armed = Array.from({ length: n }, (_, i) => shareOf(body, suit, i, body.sets.arm));
  // The front of her taken evenly, however close its points are.
  for (let i = 0; i < n; i++) if (armed[i] < 0.4 && at(i)[2] > J.chest[2]) { const k = key(at(i), cell).join(), c = cells.get(k) ?? [0, 0, 0, 0]; at(i).forEach((v, a) => { c[a] += v; }); c[3]++; cells.set(k, c); }
  for (const c of cells.values()) { const p = c.slice(0, 3).map((v) => v / c[3]), k = key(p, 2 * wide).join(); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(p); }
  for (let i = 0; i < n; i++) {
    const p = at(i), soft = smooth(J.hips[1] + 0.09 * s, J.hips[1] + 0.13 * s, p[1]) * smooth(J.arm[1] - 0.02 * s, J.arm[1] - 0.08 * s, p[1]) * smooth(J.chest[2] + 0.03 * s, J.chest[2] + 0.07 * s, p[2]) * (1 - armed[i]);
    if (soft < 0.01) continue;
    const sum = [0, 0, 0], [x, y, z] = key(p, 2 * wide);
    let all = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const q of bins.get([x + a, y + b, z + c].join()) ?? []) { const w = Math.exp(-(((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2) / wide ** 2) * 1.6); all += w; q.forEach((v, e) => { sum[e] += v * w; }); }
    if (all) for (let a = 0; a < 3; a++) pos[3 * i + a] += (sum[a] / all - p[a]) * soft;
  }
  return (body.lined = shade({ ...suit, pos }));
}

/** The costume over her trunk and arms, what is sheer of it, its edges. */
function bodice(body, { gear }) {
  const { joints: J, size: s } = body, suit = linedOf(body), items = [], add2 = put(items), shirt = gear.Costume === 'Shirt', line = neckline(body, shirt ? 'V-neck' : gear.Neckline, gear.Sleeves), straps = !shirt && strapped(gear.Neckline, gear.Sleeves);
  const armed = (p, i) => shareOf(body, p, i, body.sets.arm), hips = J.hips[1], crotch = J.thigh[1] - 0.07 * s;
  const ease = shirt ? (x, y, z) => 0.0035 + 0.011 * s * smooth(hips + 0.06 * s, hips + 0.14 * s, y) * smooth(J.arm[1], J.arm[1] - 0.1 * s, y) + 0.003 * noise(x * 14, y * 12, z * 14) * smooth(hips + 0.06 * s, hips + 0.12 * s, y) : () => 0.0024;
  // High on the hip where a leg comes out of it.
  const brief = gear.Costume === 'Dress' ? (x, y, z) => y - (crotch + 0.42 * Math.max(0, Math.abs(x) - 0.03 * s) - 0.03 * s * smooth(0, -0.08 * s, z)) : (x, y) => y - hips + 0.01 * s;
  const trunk = cut(suit, (x, y, z, i, p) => Math.min(brief(x, y, z), 0.5 - armed(p, i)));
  const arms = cut(suit, (x, y, z, i, p) => armed(p, i) - 0.5);
  const [solid, above] = split(trunk, line);
  add2(shirt ? 'shirt' : 'costume', swell(solid, ease), 'Costume', shirt ? 'jersey' : 'velvet');
  add2('costume mesh', swell(above, 0.0014), shirt ? 'Tights' : 'Mesh', 'illusion');
  const edge = cut(cut(trunk, (...a) => line(...a) + 0.006 * s), (...a) => 0.006 * s - line(...a));
  if (gear.Neckline !== 'High' || shirt) add2('costume edge', swell(edge, (x, y, z) => ease(x, y, z) + 0.0013), 'Trim', 'satin');
  if (straps) {
    // (Cut one edge at a time: a strap is narrower than what it is cut from is fine.)
    const strap = cut(cut(cut(trunk, (x) => Math.abs(x) - 0.1 * s), (x) => 0.12 * s - Math.abs(x)), (...a) => 0.004 * s - line(...a));
    add2('costume straps', swell(strap, 0.0034), 'Trim', 'satin');
  }
  // The arms: covered to the wrist, or no further than where the arms' own skin starts, the top of them in cloth as nude as the tights.
  const { bareArms, reach } = body, down = (x, y, z) => armAlong(body, x, y, z), long = shirt || gear.Sleeves === 'Long' || gear.Sleeves === 'Sheer', one = gear.Neckline === 'One shoulder' && !shirt;
  const cover = shirt || gear.Sleeves === 'Long' ? 'Costume' : gear.Sleeves === 'Sheer' ? 'Mesh' : 'Tights', finish = cover === 'Costume' ? (shirt ? 'jersey' : 'velvet') : 'illusion';
  const loose = shirt ? (x, y, z) => { const a = down(x, y, z); return 0.0035 + 0.017 * s * smooth(0.02 * s, 0.2 * s, a) * smooth(reach - 0.01 * s, reach - 0.12 * s, a); } : () => 0.0024;
  const capped = gear.Sleeves === 'Cap' && !shirt ? 0.075 * s : 0, gloved = gear.Gloves === 'Short' ? reach - 0.035 * s : 9;
  for (const side of SIDES) {
    const L = side > 0 ? 'left' : 'right', nude = one && side < 0, covered = long && !nude, end = covered ? reach - 0.006 * s : body.bare + 0.032 * s;
    const sleeve = cut(arms, (x, y, z) => Math.min(x * side, end - down(x, y, z))), [cap, rest] = split(sleeve, (x, y, z) => (nude ? 0 : capped) - down(x, y, z));
    // (Each lies as far out as what it meets, so there is no step where they do. A shoulder with nothing on it but a strap is as sheer as what is above the neckline.)
    const bare = nude || straps, sheer = gear.Sleeves === 'Sheer' && !nude ? 'Mesh' : 'Tights';
    add2(`costume cap ${L}`, swell(cap, bare ? 0.0014 : loose), bare ? sheer : 'Costume', bare ? 'illusion' : shirt ? 'jersey' : 'velvet');
    add2(`sleeve ${L}`, swell(rest, bare ? 0.0014 : loose), nude ? 'Tights' : cover, nude ? 'illusion' : finish);
    if (covered) add2(`cuff ${L}`, swell(cut(sleeve, (x, y, z) => down(x, y, z) - end + 0.014 * s), 0.0046), 'Trim', 'satin');
    add2('arms', cut(bareArms, (x, y, z) => Math.min(x * side, down(x, y, z) - end + 0.03 * s, gloved + 0.02 * s - down(x, y, z))), 'Skin', 'skin');
    if (gloved < 9) add2(`glove ${L}`, swell(cut(arms, (x, y, z) => Math.min(x * side, down(x, y, z) - gloved)), 0.0012), 'Gloves', 'velvet');
  }
  // A collar where the skin of her neck starts.
  const collar = cut(body.neck, (x, y, z) => { const up = neckUp(body, y, z); return Math.min(up - body.seam[0] + 0.03 * s, body.seam[1] + 0.006 * s - up); }), high = gear.Neckline === 'High' && !shirt;
  add2('costume collar', swell(collar, high ? 0.0034 : 0.0016), high ? 'Trim' : shirt ? 'Tights' : 'Mesh', high ? 'satin' : 'illusion');
  if (gear.Sash === 'On' || shirt) {
    const waist = shirt ? hips + 0.052 * s : hips + 0.1 * s, h = (shirt ? 0.02 : 0.026) * s;
    add2('sash', swell(cut(cut(suit, (x, y, z, i, p) => 0.3 - armed(p, i)), (x, y) => h - Math.abs(y - waist - 0.02 * s * Math.sin(x * 9))), shirt ? 0.0125 : 0.0042), 'Trim', 'satin');
  }
  return items;
}

/** The skirt: from under the waist, out over the hips, in soft folds; it lifts with a leg. */
function skirt(body, { gear }) {
  if (gear.Costume !== 'Dress' || gear.Skirt === 'None') return [];
  const { joints: J, size: s, bones, skeleton, hang } = body, items = [], add2 = put(items), petals = gear.Skirt === 'Petals', short = gear.Skirt === 'Short';
  const top = J.hips[1] + 0.03 * s, long = (short ? 0.17 : petals ? 0.27 : 0.235) * s, folds = petals ? 9 : 14;
  const N = 144, sheet = (grow, less) => grid(16, N, (v, u) => {
    const a = -u * Math.PI * 2, c = Math.sin(a), d = Math.cos(a), y0 = top - 0.03 * s * Math.cos(a * 2) * 0.3, r = body.torso(Math.max(y0, J.hips[1] - 0.02));
    // Longer behind than ahead, and pointed if it is petals.
    const fall = (long * (1 + 0.16 * smooth(0.4, -1, d)) - less) * (petals ? 0.72 + 0.28 * Math.abs(Math.cos(a * folds / 2)) ** 0.8 : 1), y = y0 - fall * v;
    const o = v * fall / (fall + less), flare = (0.002 + 0.125 * o ** 1.15) * s + grow, wave = 0.017 * s * o ** 1.3 * Math.sin(a * folds + 1.2 * Math.sin(a * 3)) + 0.004 * s * o * Math.sin(a * 37);
    const w = r.w + 0.004 + flare + wave, front = (r.front - r.back) / 2 + 0.004 + flare * 0.95 + wave, m = (r.front + r.back) / 2, n = 2.2;
    const k = (Math.abs(c) ** n + Math.abs(d) ** n) ** (-1 / n);
    return [c * w * k, y, m + d * front * k];
  });
  const id = (n) => skeleton.index.get(n), hipsAt = id('hips'), L = id('thighL'), R = id('thighR');
  const swing = (p) => even(hang(p, 0.05), body, bones, 3, (v, x, y) => {
    // Its top is the hips'; lower down it goes with whichever leg is under it, the middle with both.
    const low = smooth(top - 0.02 * s, top - long * 0.95, y) * 0.86, left = smooth(-0.1 * s, 0.1 * s, x);
    v.fill(0);
    v[hipsAt] = 1 - low; v[L] = low * left; v[R] = low * (1 - left);
  });
  const outside = sheet(0, 0), face = (p) => { const i = 3 * 80, m = [p.pos[i], 0, p.pos[i + 2]]; return dot([p.nor[i], 0, p.nor[i + 2]], m) > 0 ? p : flip(p); };
  add2('skirt', sewn(swing(face(outside)), N), 'Skirt', 'chiffon');
  add2('skirt lining', sewn(swing(face(sheet(-0.007 * s, 0.028 * s))), N), 'Lining', 'chiffon');
  // (A row of crystals along the hem goes with the crystals.)
  if (gear.Crystals !== 'None') add2('skirt hem', swing(join(...range(47, 0, 1).map((u) => gem(at(outside, 16, N, Math.round(u * N)), [0, 0, 1], 0.0032 * s)))), 'Crystals', 'crystal');
  return items;
}
const at = (p, row, cols, col) => { const i = 3 * (row * (cols + 1) + col); return [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; };

/** A cut stone: eight faces, each its own, so it glints. */
function gem(p, out, r) {
  const z = unit(out), x = unit(cross(Math.abs(z[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], z)), y = cross(z, x), ring = range(5, 0, Math.PI * 2).slice(1).map((a) => add(add(p, x, r * Math.cos(a)), y, r * Math.sin(a))), tip = add(p, z, r * 0.9);
  const tri = ring.map((q, i) => { const g = grid(1, 1, (u, v) => (u ? tip : v ? ring[(i + 1) % ring.length] : q)); return dot([g.nor[0], g.nor[1], g.nor[2]], z) > 0 ? g : flip(g); });
  return join(...tri);
}

/** Crystals, on the bodice. */
function crystals(body, { gear }) {
  if (gear.Crystals === 'None' || gear.Costume === 'Shirt' && gear.Crystals === 'Edged') return [];
  const { joints: J, size: s, hang } = body, suit = linedOf(body), line = neckline(body, gear.Costume === 'Shirt' ? 'V-neck' : gear.Neckline, gear.Sleeves), gems = [], lift = gear.Costume === 'Shirt' ? 0.012 : 0.0028;
  const n = suit.pos.length / 3, spots = [];
  for (let i = 0; i < n; i++) {
    const p = [suit.pos[3 * i], suit.pos[3 * i + 1], suit.pos[3 * i + 2]];
    if (p[1] < J.hips[1] + 0.05 * s || p[1] > J.arm[1] + 0.05 * s || shareOf(body, suit, i, body.sets.arm) > 0.06 || Math.abs(p[0]) > J.arm[0] * 0.74 && p[1] > J.arm[1] - 0.16 * s) continue;
    const inside = line(...p), out = [suit.nor[3 * i], suit.nor[3 * i + 1], suit.nor[3 * i + 2]];
    if (inside < 0.004 * s) continue;
    const a = Math.atan2(p[0], p[2] - J.chest[2]), hash = Math.abs(Math.sin(i * 127.1 + 3.7) * 43758.5) % 1;
    let want = 0;
    if (gear.Crystals === 'Scattered') want = hash < 0.55 ? 0.35 + 0.65 * smooth(0.22 * s, 0, inside) - hash : 0;
    if (gear.Crystals === 'Edged') want = smooth(0.035 * s, 0.01 * s, inside);
    if (gear.Crystals === 'Swirl') { const w = Math.abs(((a / Math.PI * 1.5 + (p[1] - J.hips[1]) / (0.34 * s)) % 1 + 1) % 1 - 0.5); want = smooth(0.07, 0.02, w); }
    if (want > 0.2) spots.push([want + hash * 0.1, p, out, 0.0021 + 0.0017 * hash]);
  }
  // The best places first, none on another.
  spots.sort((x, y) => y[0] - x[0]);
  const kept = [], gap = (gear.Crystals === 'Scattered' ? 0.017 : 0.0105) * s;
  for (const spot of spots) { if (kept.length >= 260) break; if (kept.every((o) => Math.hypot(...sub(o[1], spot[1])) > gap)) kept.push(spot); }
  for (const [, p, out, r] of kept) gems.push(gem(add(p, out, lift), out, r * s));
  return gems.length ? [{ name: 'crystals', piece: hang(join(...gems), 0.008), color: 'Crystals', finish: 'crystal' }] : [];
}

/** Tights, a catsuit's legs, or trousers. */
function legs(body, { gear }) {
  const { joints: J, size: s, suit } = body, items = [], add2 = put(items), dress = gear.Costume === 'Dress', leg = legOf(body), hips = J.hips[1], shirt = gear.Costume === 'Shirt';
  const lower = cut(suit, (x, y, z, i, p) => Math.min((dress ? hips + 0.06 * s : hips + (shirt ? 0.075 : 0.012) * s) - y, y - body.ground - LIFT - 0.2 * s, 0.3 - shareOf(body, p, i, body.sets.arm)));
  if (dress) add2('tights', swell(lower, 0.0009), 'Tights', 'tights');
  else if (shirt) {
    // Cut close, straight from the knee, a satin stripe down the side.
    const close = (x, y) => (0.0045 + 0.007 * smooth(J.shin[1] + 0.05 * s, J.foot[1], y)) * s + 0.002 * smooth(0.03 * s, 0, Math.abs(y - J.shin[1])), whole = swell(lower, close);
    const [stripe, rest] = split(whole, (x, y, z) => Math.min(Math.abs(x) - leg(y).x, 0.009 * s - Math.abs(z - leg(y).z)));
    add2('trousers', rest, 'Trousers', 'nylon');
    add2('trouser stripe', swell(stripe, 0.0004), 'Trim', 'satin');
  } else {
    const [panel, rest] = split(lower, (x, y, z) => { const q = leg(y); return Math.min(Math.abs(x) - q.x + 0.02 * s, (0.03 + 0.018 * Math.sin((y - J.shin[1]) * 13)) * s - Math.abs(z - q.z)); });
    add2('catsuit legs', swell(rest, 0.0024), 'Costume', 'velvet');
    add2('catsuit panels', swell(panel, 0.0027), 'Skirt', 'satin');
  }
  return items;
}

/** The figure skates: a high laced boot with a heel, and a blade screwed on under it, picks at the toe. */
function skates(body, { gear }) {
  const { joints: J, size: s, hang, ground } = body, items = [], heel = [J.foot[0], J.foot[2]], ball = [J.toes[0], J.toes[2]];
  const dir = unit([ball[0] - heel[0], ball[1] - heel[1]]), L = Math.hypot(ball[0] - heel[0], ball[1] - heel[1]);
  /** In the left foot's frame: how far ahead of the ankle, how far out to her left, how high off the ice. */
  const local = (x, y, z) => { const a = [x - heel[0], z - heel[1]]; return [a[0] * dir[0] + a[1] * dir[1], a[0] * dir[1] - a[1] * dir[0], y - ground]; };
  const world = (t, u, v) => [heel[0] + dir[0] * t + dir[1] * u, ground + v, heel[1] + dir[1] * t - dir[0] * u];
  const bed = LIFT + 0.016 * s, toe = L + 0.076 * s, back = -0.06 * s, over = gear.Legs === 'Over the boots';
  const wide = (t) => { const k = clamp((t - back) / (toe - back), 0, 1); return s * (0.031 + 0.0145 * smooth(0.3, 0.7, k) - 0.006 * smooth(0.1, 0.36, k) * smooth(0.62, 0.4, k)); };
  const mid = (t) => s * 0.007 * smooth(0, L, t) - s * 0.012 * smooth(L * 0.9, toe, t);
  const foot = (t, u, grow = 0) => { const r = wide(t) + grow, a = back + wide(back), b = toe - wide(toe) * 0.95, c = clamp(t, a, b); return Math.hypot(t - c, u - mid(c)) - r; };
  const A = body.ankle, lean = local(A.x, A.y, A.z), deep = A.rz + 0.0125 * s, broad = A.rx + 0.0105 * s;
  const upper = (x, y, z) => {
    const [t, u, v] = local(x, y, z), rise = Math.max(0, v - bed), h = s * mix(0.047, 0.1, smooth(toe - 0.05 * s, 0.045 * s, t) ** 1.3), k = clamp(rise / h, 0, 1);
    const low = both(foot(t, u, -0.012 * s * k ** 2), rise - h, 0.024 * s);
    // The shaft, narrow at the ankle and out again to the calf.
    const f = t - lean[0] - 0.07 * (rise - 0.08 * s), flare = 1 + 0.16 * smooth(0.09 * s, 0.24 * s, rise);
    const shaft = (Math.hypot(f / (deep * flare * (f > 0 ? 1.03 : 1)), (u - lean[1]) / (broad * flare)) - 1) * broad;
    return melt(low, shaft, 0.036 * s);
  };
  const lo = world(back, 0, 0).map((v, a) => v - [0.085, 0.01, 0.03][a] * s), hi = world(toe, 0, bed + 0.29 * s).map((v, a) => v + [0.085, 0, 0.03][a] * s);
  const rim = (x, y, z) => { const [t, , v] = local(x, y, z), f = t - lean[0]; return bed + (0.215 + 0.014 * smooth(0.03 * s, -0.03 * s, f) - 0.012 * smooth(0.02 * s, -0.05 * s, f)) * s - v; };
  const boot = cut(nets(upper, lo, hi, 0.006), (x, y, z) => Math.min(rim(x, y, z), local(x, y, z)[2] - bed + 0.001));
  const pair = (p) => { const one = boneWeights(body, p, (x, y) => { const k = 0.75 * smooth(bed + ground + 0.07 * s, bed + ground + 0.22 * s, y); return { footL: 1 - k, shinL: k }; }); return hang(join(one, other(body, one)), 0.012); };
  const add2 = (name, piece, color, finish) => { if (piece.idx.length) items.push({ name, piece: pair(piece), color, finish }); };
  add2('skate boots', boot, over ? 'Tights' : 'Skates', over ? 'tights' : 'boot leather');
  add2('skate collars', join(lining(boot, 0.006).rim, lining(cut(boot, (x, y, z) => 0.03 * s - rim(x, y, z)), 0.006).back), '#d9d3c8', 'foam');

  if (!over) {
    // Laced up the front: eyelets below, hooks above, and a bow.
    const eye = [lean[0] + 0.01 * s, 0.05 * s], face = (v, u, out) => {
      // (From inside her ankle, out ahead: along the instep below, level above it.)
      const angle = mix(0.12, 0, smooth(0.07 * s, 0.12 * s, v)), spot = (r) => world(eye[0] + r * Math.cos(angle), mix(mid(eye[0] + r), lean[1], smooth(0, 0.1 * s, v)) + u, bed + v + r * Math.sin(angle) * 0.2);
      let a = 0, b = 0.2 * s;
      for (let k = 0; k < 20; k++) { const r = (a + b) / 2; if (upper(...spot(r)) < 0) a = r; else b = r; }
      return spot(a + out);
    };
    const rows = 9, low = 0.052 * s, high = 0.2 * s, laces = [], eyelets = [];
    for (let i = 0; i < rows; i++) {
      const v = mix(low, high, i / (rows - 1)), next = mix(low, high, Math.min(1, (i + 1) / (rows - 1))), w = (0.0145 + 0.002 * i / rows) * s;
      for (const m of SIDES) {
        eyelets.push(tube([face(v, m * w, 0.0004), face(v, m * w, 0.0026)], 0.0026 * s, 8));
        if (i < rows - 1) laces.push(tube(range(6, -1, 1).map((k) => face(mix(v, next, (k + 1) / 2), -m * k * w, 0.0028 + 0.0012 * (1 - k * k) + 0.0008 * m)), 0.0018 * s, 6));
      }
    }
    const knot = local(...face(high, 0, 0.006));
    for (const m of SIDES) {
      laces.push(tube(range(14, 0, 1).map((t) => { const a = t * Math.PI * 2; return world(knot[0] + (0.004 + 0.005 * Math.sin(a / 2)) * s, knot[1] + m * 0.024 * s * (1 - Math.cos(a)) / 2, knot[2] + (0.008 * Math.sin(a) - 0.008 * (1 - Math.cos(a)) / 2) * s); }), 0.0017 * s, 6));
      laces.push(tube([world(knot[0] + 0.003 * s, knot[1], knot[2]), world(knot[0] + 0.011 * s, knot[1] + m * 0.008 * s, knot[2] - 0.012 * s), world(knot[0] + 0.012 * s, knot[1] + m * 0.013 * s, knot[2] - 0.034 * s)], 0.0017 * s, 6));
    }
    add2('skate laces', join(...laces), 'Laces', 'cloth');
    add2('skate eyelets', join(...eyelets), '#c9ccd2', 'metal');
  }

  // The sole, waisted, and the stacked heel.
  const thick = 0.0085 * s;
  add2('skate soles', nets((x, y, z) => { const [t, u, v] = local(x, y, z); return both(foot(t, u, 0.0018 * s), Math.abs(v - bed + thick * 0.45) - thick * 0.55, 0.003 * s); }, lo, hi, 0.0045), 'Soles', 'coated');
  const heelTop = bed - thick, heelLow = 0.044 * s;
  add2('skate heels', nets((x, y, z) => { const [t, u, v] = local(x, y, z), k = clamp((heelTop - v) / (heelTop - heelLow), 0, 1); return both(both(foot(t, u, -0.002 * s - 0.0035 * s * k), t - (0.012 - 0.006 * k) * s, 0.004 * s), Math.abs(v - (heelTop + heelLow) / 2) - (heelTop - heelLow) / 2 - 0.001, 0.002 * s); }, lo, hi, 0.0045), 'Soles', 'coated');

  // The blade: plates under the sole and the heel, a stanchion to each, the runner between, and the picks.
  const steel = { Steel: '#dfe3e8', Black: '#2c2e34', Gold: '#e3b04b' }[gear.Steel], ax = [[dir[0], 0, dir[1]], [dir[1], 0, -dir[0]], [0, 1, 0]], bits = [], half = 0.0021;
  const plate = (t, v, long, w) => bits.push(block(world(t, mid(t) * 0.6, v), [ax[0], ax[1], ax[2]], [long, w, 0.0017]));
  const front = L + 0.012 * s;
  plate(front, bed - thick - 0.0012, 0.04 * s, 0.021 * s); plate(-0.022 * s, heelLow - 0.0012, 0.026 * s, 0.019 * s);
  const t0 = back - 0.012 * s, t1 = toe - 0.004 * s, sharp = (t) => { const k = (t - (t0 + t1) / 2) / ((t1 - t0) / 2); return 0.0014 * k * k + 0.008 * smooth(0.9, 1.02, -k); };
  /** How high the runner goes at `t`: a rail, up to the plates at the stanchions. */
  const tall = (t) => { const a = Math.min(Math.abs(t - front - 0.022 * s), Math.abs(t - front + 0.022 * s)), b = Math.abs(t + 0.02 * s); return 0.0175 * s + (bed - thick - 0.0175 * s) * smooth(0.017 * s, 0.006 * s, a) + (heelLow - 0.0175 * s) * smooth(0.024 * s, 0.012 * s, b); };
  const saw = (t) => { const k = (t - (t1 - 0.03 * s)) / (0.03 * s); return k < 0 ? sharp(t) : 0.004 * s + 0.021 * s * k ** 1.3 + 0.0045 * s * (1 - (k * 4 % 1)); };
  const cols = 120, side = (m) => { const g = grid(3, cols, (p, q) => { const t = mix(t0, t1, q), low = saw(t); return world(t, mid(t) * 0.6 + m * half, mix(low, Math.max(low + 0.0015, tall(t)), p)); }); return dot([g.nor[60], 0, g.nor[62]], ax[1]) * m > 0 ? g : flip(g); };
  const ribbon = (of) => { const g = grid(cols, 1, (p, q) => { const t = mix(t0, t1, p); return world(t, mid(t) * 0.6 + (q * 2 - 1) * half, of(t)); }); return g; };
  bits.push(side(1), side(-1), ribbon((t) => saw(t)), ribbon((t) => Math.max(saw(t) + 0.0015, tall(t))));
  add2('skate steel', shade(join(...bits)), steel, 'metal');
  return items;
}

/** On her head: a tiara, or a band. */
function headpiece(body, { gear }) {
  if (gear.Headpiece === 'None') return [];
  const { joints: J, size: s, head } = body, y0 = mix(J.eye[1], head.top, 0.7), mid = (head.front + head.back) / 2, w = head.wide + 0.021 * s, d = (head.front - head.back) / 2 + 0.017 * s, items = [];
  const ringed = (a, up, out = 0) => [Math.sin(a) * (w + out), y0 + up - 0.05 * s * (1 - Math.cos(a)) * 0.35, mid + Math.cos(a) * (d + out)];
  if (gear.Headpiece === 'Headband') {
    // Round what her head is there, higher over the forehead than behind, and close: a band is snug, or it is a halo.
    const { pos } = body.face, turns = 48, level = (a) => mix(J.eye[1], head.top, 0.42 + 0.14 * Math.cos(a));
    let out = Array(turns).fill(0);
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], z = pos[i + 2] - mid, a = Math.atan2(x, z);
      if (Math.abs(pos[i + 1] - level(a)) < 0.018 * s) { const k = ((Math.round(a / (Math.PI * 2) * turns) % turns) + turns) % turns; out[k] = Math.max(out[k], Math.hypot(x, z)); }
    }
    // (A turn nothing was measured at has its neighbors', and the lot is evened out.)
    for (let n = 0; n < turns && out.some((r) => !r); n++) out = out.map((r, k) => r || Math.max(out[(k + 1) % turns], out[(k + turns - 1) % turns]));
    for (let n = 0; n < 3; n++) out = out.map((r, k) => Math.max(r, (out[(k + turns - 1) % turns] + r * 2 + out[(k + 1) % turns]) / 4));
    const radius = (a) => { const f = ((a / (Math.PI * 2) * turns) % turns + turns) % turns, k = Math.floor(f); return mix(out[k % turns], out[(k + 1) % turns], f - k); };
    const p = grid(5, 60, (v, u) => { const a = -Math.PI * 2 * u, r = radius(a) + 0.0085 * s + 0.003 * Math.sin(v * Math.PI); return [Math.sin(a) * r, level(a) + (v - 0.5) * 0.026 * s, mid + Math.cos(a) * r]; });
    return [{ name: 'headband', piece: dot([p.nor[3 * 30], 0, p.nor[3 * 30 + 2]], [0, 0, 1]) < 0 ? p : flip(p), color: 'Trim', finish: 'satin', bone: 'head' }];
  }
  const span = 1.35, bars = [tube(range(30, -span, span).map((a) => ringed(a, 0)), 0.0022 * s, 7)], stones = [];
  const peak = (a) => 0.012 * s + 0.034 * s * Math.cos(a / span * Math.PI / 2) ** 1.4;
  for (let i = -5; i <= 5; i++) {
    const a = i / 5 * span * 0.86, h = peak(a), step = span * 0.086;
    bars.push(tube([ringed(a - step, 0), ringed(a - step * 0.4, h * 0.6), ringed(a, h, 0.002)], 0.0013 * s, 6), tube([ringed(a + step, 0), ringed(a + step * 0.4, h * 0.6), ringed(a, h, 0.002)], 0.0013 * s, 6));
    stones.push(gem(ringed(a, h, 0.003), [Math.sin(a), 0.2, Math.cos(a)], 0.0042 * s), gem(ringed(a, 0.001, 0.003), [Math.sin(a), 0, Math.cos(a)], 0.003 * s));
  }
  items.push({ name: 'tiara', piece: join(...bars), color: 'Trim', finish: 'metal', bone: 'head' }, { name: 'tiara stones', piece: join(...stones), color: 'Crystals', finish: 'crystal', bone: 'head' });
  return items;
}

/** Each part of the gear: what builds it, and which choices it is built from. */
export const FIGURE_PARTS = Object.freeze({
  bodice: { build: bodice, from: ['Costume', 'Neckline', 'Sleeves', 'Sash', 'Gloves'] },
  skirt: { build: skirt, from: ['Costume', 'Skirt', 'Crystals'] },
  crystals: { build: crystals, from: ['Costume', 'Neckline', 'Sleeves', 'Crystals'] },
  legs: { build: legs, from: ['Costume'] },
  skates: { build: skates, from: ['Legs', 'Steel'] },
  headpiece: { build: headpiece, from: ['Headpiece'] },
});
