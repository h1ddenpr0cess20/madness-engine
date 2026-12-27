import { add, caster, clamp, norm, Part, scale, smooth, sub } from './kit.js';
import { bodyLevel } from './basemesh.js';
import { castBody } from './body.js';
import { skinShell } from './shell.js';
import {
  BRIEFS, bodyDrape, bomber, box, DEFAULT_OUTFIT, fill, hangFromHips, GARMENTS as BASE, GARMENTS_FEMALE as BASE_FEMALE, HEM_FRONT, inCut, JACKET, jeansShell,
  MENS_CUT, OPEN, seated, SHIRT_Z, shoes, table, tag, WAIST, WOMENS_CUT, WRIST_D, zoneIs,
} from './clothes.js';

/**
 * More to wear: a gi and its belt, a business suit (blazer, dress shirt, tie, trousers, dress shoes), jackets
 * (denim, blazer), a sweater and a hoodie, a tank top, shorts, boots, dresses and skirts, and hats.
 *
 * Nothing here is a new way of making cloth. The shirts, jackets and pullovers are the bomber's pattern (clothes.js)
 * with other measures; the trousers, shorts and the gi's pants are the jeans' with other hems and fullness; the tank
 * top and the dress's bodice are cut from the skin like the sports bra; the belt and the tie are cut from the skin
 * and fitted over whatever is under them (`fits`), so they stand off it by exactly what it stands off the skin. So
 * they carry the skin's weights, layer by the same rules (a garment's `layer`, its `slot`, what it `covers`), and
 * nothing comes through anything else. The skirts are the one new shape: a loft hung from the hips, bridging the
 * legs, kept outside the widest the body is at each height, and riding on the thighs toward the hem. The hats ride
 * the head as the hair does, and hide the hair they cover (`hairHides`).
 */

const TAU = Math.PI * 2;
const WRIST = WRIST_D;

/** What an untucked top (or the gi's jacket) hides the top of: the briefs, the legwear, a belt over it. */
export const LEGWEAR = new Set(['jeans', 'briefs', 'trousers', 'shorts', 'giPants', 'dressBelt', 'chinos', 'joggers']);

// ———————————————————————————————————————————————— jackets, shirts and pullovers

/** Measures (see JACKET) for each, as cut for him; hers are a little shorter and closer. */
const COATS = {
  fieldJacket: {
    open: false, layer: 5, slot: 'outer', materials: ['field', 'fieldTrim', 'metal'], crop: 0.055,
    j: { material: 'field', rib: 'fieldTrim', ribTrim: 'fieldTrim', trim: 'fieldTrim', hem: 0.875,
      band: 0, cuffBand: 0.04, cuff: WRIST - 0.008, collar: 0.044, over: 0.014, loose: 0.013,
      stiffness: 0.72, shade: 0.64, blouse: 0, pockets: 'field', buttons: 6, buttonSize: 0.007, placket: true },
  },
  varsityJacket: {
    open: false, layer: 5, slot: 'outer', materials: ['varsity', 'sleeves', 'varsityRib', 'metal'], crop: 0.047,
    j: { material: 'varsity', sleeveMaterial: 'sleeves', rib: 'varsityRib', ribTrim: 'varsityRib', trim: 'varsityRib',
      hem: 0.937, band: 0.065, cuffBand: 0.067, cuff: WRIST - 0.005, collar: 0.025, over: 0.014,
      loose: 0.018, stiffness: 0.62, shade: 0.61, blouse: 0.85, buttons: 6, buttonSize: 0.007, placket: true },
  },
  campShirt: {
    open: false, layer: 4, slot: 'top', materials: ['linen', 'linenTrim', 'metal'], crop: 0.044, tail: true,
    j: { material: 'linen', rib: 'linenTrim', ribTrim: 'linenTrim', trim: 'linenTrim', hem: 0.895,
      band: 0, cuffBand: 0, cuff: 0.235, collar: 0.028, folded: true, over: 0.008, loose: 0.012,
      stiffness: 0.35, shade: 0.8, blouse: 0, pockets: 'shirt', buttons: 6, buttonSize: 0.005, placket: true },
  },
  rollneck: {
    open: false, layer: 4.5, slot: 'mid', materials: ['knit', 'knitRib', 'knitRibTrim'],
    j: { material: 'knit', rib: 'knitRib', ribTrim: 'knitRibTrim', trim: 'knitRibTrim', hem: 0.914,
      band: 0.045, cuffBand: 0.06, cuff: WRIST - 0.008, collar: 0.068, rolled: true, over: 0.009,
      loose: 0.005, stiffness: 0.45, shade: 0.65, blouse: 0.25, pockets: false, puff: 0.004 },
  },
  denimJacket: { crop: 0.142, open: true, layer: 5, slot: 'outer', materials: ['denim', 'metal', 'denimFacing'], j: { material: 'denim', rib: 'denim', ribTrim: 'denim', trim: 'denim', hem: 0.962, band: 0, cuffBand: 0, cuff: WRIST - 0.014, collar: 0.034, gap: 0.045, over: 0.012, loose: 0.008, stiffness: 0.4, shade: 0.7, blouse: 0, puff: 0.002 } },
  denimJacketButtoned: { open: false, layer: 5, slot: 'outer', materials: ['denim', 'metal', 'denimFacing'], j: { material: 'denim', rib: 'denim', ribTrim: 'denim', trim: 'denim', hem: 0.962, band: 0, cuffBand: 0, cuff: WRIST - 0.014, collar: 0.034, gap: 0.045, over: 0.012, loose: 0.008, stiffness: 0.4, shade: 0.7, blouse: 0, puff: 0.002, buttons: 6, buttonSize: 0.0065, placket: true } },
  blazer: { open: true, layer: 5, slot: 'outer', materials: ['wool', 'metal', 'woolFacing'], j: { material: 'wool', rib: 'wool', ribTrim: 'wool', trim: 'wool', hem: 0.845, band: 0, cuffBand: 0, cuff: WRIST - 0.028, collar: 0.024, gap: 0.033, vgap: 0.044, vlow: 1.155, over: 0.014, loose: 0.014, stiffness: 0.9, shade: 0.5, blouse: 0, pockets: 'blazer', lapel: 0.3, lapelWide: 0.072, puff: 0.002 }, crop: 0.06 },
  blazerButtoned: { open: false, layer: 5, slot: 'outer', materials: ['wool', 'metal', 'woolFacing'], j: { material: 'wool', rib: 'wool', ribTrim: 'wool', trim: 'wool', hem: 0.845, band: 0, cuffBand: 0, cuff: WRIST - 0.028, collar: 0.024, gap: 0.022, vgap: 0.055, vlow: 1.155, over: 0.014, loose: 0.014, stiffness: 0.9, shade: 0.5, blouse: 0, pockets: 'blazer', lapel: 0.3, lapelWide: 0.072, puff: 0.002, buttons: 2, buttonTop: 1.17, buttonBottom: 1.04, buttonSize: 0.0075 }, crop: 0.06 },
  sweater: { open: false, layer: 4.5, slot: 'mid', materials: ['knit', 'knitRib', 'knitRibTrim'], j: { material: 'knit', rib: 'knitRib', ribTrim: 'knitRibTrim', trim: 'knitRibTrim', hem: 0.915, band: 0.06, cuffBand: 0.05, cuff: WRIST - 0.004, collar: 0.028, zip: false, pockets: false, gap: 0.05, over: 0.012, loose: 0.006, stiffness: 0.5, shade: 0.6, blouse: 0.5, puff: 0.004 } },
  hoodie: { open: false, layer: 4.5, slot: 'mid', materials: ['hoodie', 'hoodieRib', 'hoodieRibTrim'], j: { material: 'hoodie', rib: 'hoodieRib', ribTrim: 'hoodieRibTrim', trim: 'hoodieRibTrim', hem: 0.91, band: 0.065, cuffBand: 0.05, cuff: WRIST - 0.004, collar: 0.042, hood: 1, zip: false, pockets: false, gap: 0.05, over: 0.016, loose: 0.008, stiffness: 0.5, shade: 0.6, blouse: 0.7, puff: 0.006 } },
  // (Tucked in: under the trousers, its hem inside their waistband.)
  dressShirt: { open: false, layer: 2.5, slot: 'top', materials: ['poplin', 'metal'], j: { material: 'poplin', rib: 'poplin', ribTrim: 'poplin', trim: 'poplin', hem: 0.972, band: 0, cuffBand: 0.035, cuff: WRIST - 0.004, collar: 0.032, gap: 0.05, over: 0.009, loose: 0.004, stiffness: 0.45, shade: 0.9, blouse: 0.3, pockets: false, buttons: 7, buttonSize: 0.0058, placket: true, puff: 0.002 }, crop: 0 },
  giTop: { open: true, layer: 5, slot: 'top', materials: ['gi', 'metal'], j: { material: 'gi', rib: 'gi', ribTrim: 'gi', trim: 'gi', hem: 0.87, band: 0, cuffBand: 0, cuff: 0.44, collar: 0.02, gap: 0, vgap: 0.067, vlow: 1.22, over: 0.016, loose: 0.03, stiffness: 0.3, shade: 0.7, blouse: 0.4, pockets: false, lapel: 0.42, lapelWide: 0.075, puff: 0.002 }, tail: true },
};

/** The garment for coat `name`, in the cut `women` (hers fitted, shorter) or his. */
function coat(name, women = false) {
  // (Hers are cut a little shorter, `crop`: not a shirt, which is cut to be tucked in.)
  const { open, layer, slot, materials, j, crop = 0.045, tail } = COATS[name];
  const made = women ? { ...j, hem: j.hem + crop, over: Math.min(j.over, 0.006), loose: (j.loose ?? 0) * 0.8 } : j;
  const c = { ...(women ? WOMENS_CUT : MENS_CUT), jacket: Object.freeze({ ...JACKET, zip: false, ...made, closed: !open || name === 'giTop' }) };
  const base = bomber(open, c, { name, layer, slot, materials });
  // A shirt (or the gi) is not tucked in: its tail's under-layers are hidden the way a t-shirt's are, not the jacket's.
  const covers = !tail ? base.covers : (z) => base.covers(z) && !(z.zone !== 'dressBelt' && LEGWEAR.has(z.zone) && seated(z.z ?? 0));
  return { ...base, covers };
}

// ———————————————————————————————————————————————— tank top and dress bodice

/** A tank's top edge (the sports bra's pattern, higher): a scoop in front, straps over the shoulders, the sides cut away at the arms. */
export function tankTop(x, z) {
  // Higher behind than in front, eased from one to the other over the top of the shoulder (a step there would notch the strap).
  const s = Math.abs(x), back = smooth(SHIRT_Z + 0.02, SHIRT_Z - 0.02, z);
  let top = 1.43 * back + (1.405 + 0.012 * smooth(0, 0.07, s)) * (1 - back);
  top += (1.3 - top) * smooth(0.108, 0.14, s);
  const strap = smooth(0.05, 0.062, s) * smooth(0.112, 0.1, s);
  return top + (1.52 - top) * strap;
}

function tankCut(p, z, hem) {
  if (z.zone !== 'trunk' && z.zone !== 'neck' && z.zone !== 'leg') return { f: -1, at: null };
  const band = p[1] - hem, top = tankTop(p[0], p[2]) - p[1];
  return band < top ? { f: band, at: 'band' } : { f: top, at: 'top' };
}

/** A sleeveless top: `hem` its bottom edge; `loose` hung off the chest and shoulder blades, else close (the dress's bodice). */
function tank(detail, under, { hem = 0.9, loose = true, material = 'tank', name = 'tank' } = {}) {
  const cutHem = loose ? 0.954 : hem;
  const part = skinShell(name, material, {
    under,
    level: detail >= 0.8 ? 1 : 0,
    field: (p, z) => tankCut(p, z, cutHem).f,
    ease: (p) => (loose ? 0.0055 + 0.008 * smooth(1.1, hem, p[1]) : 0.0028 + 0.001 * smooth(hem + 0.05, hem, p[1])),
    finish: loose ? (q, p) => {
      const k = smooth(1.11, cutHem, p[1]);
      if (!k) return q;
      const a = Math.atan2(q[0], q[2] - SHIRT_Z), u = Math.sin(a), v = Math.cos(a);
      const r = (Math.abs(u / 0.202) ** 2.5 + Math.abs(v / 0.146) ** 2.5) ** -0.4;
      return [q[0] + k * (u * r - q[0]), q[1] + k * (p[1] - q[1] + hem - cutHem), q[2] + k * (SHIRT_Z + v * r - q[2])];
    } : undefined,
    drape: loose ? (p, q, z) => (z.zone === 'trunk' ? bodyDrape(p, q) : q) : undefined,
    edge: (p, z) => (tankCut(p, z, cutHem).at === 'band' ? { thick: 0.0035, turn: 0.02 } : { thick: 0.003, turn: 0.01 }),
    smooth: detail >= 0.8 ? 5 : 3,
    // Its armholes and straps run across the skin's rows: cut along them, not stepped.
    clip: true,
  });
  return loose ? hangFromHips([part], { round: true })[0] : part;
}

// ———————————————————————————————————————————————— skirts

/**
 * A skirt, hung from the hips at `top` to its hem at `hem`: bridging the legs, never inside the body, flaring
 * `flare` out for each meter below the hips. Its cloth rides on the thighs more and more toward the hem (each
 * on its own side, the middle between them held still), so a stride or a kick lifts the skirt with the leg
 * instead of going through it. `pleats` folds round it.
 */
function skirtParts(detail, name, { top = 1.0, hem = 0.5, flare = 0.35, pleats = 14, material = 'dress' } = {}) {
  const part = new Part(name, material);
  const rows = Math.round(18 + 18 * detail), cols = Math.round(48 + 24 * detail);
  const R0 = (th) => 1 / Math.hypot(Math.sin(th) / 0.164, Math.cos(th) / 0.112);
  const radius = (y, th, t) => {
    const hip = smooth(1.048, 0.85, y);
    const hull = 1 / Math.hypot(Math.sin(th) / (0.165 + 0.044 * hip), Math.cos(th) / (0.115 + 0.035 * hip));
    const spread = R0(th) + flare * Math.max(0, 0.95 - y) * (0.8 + 0.2 * Math.cos(th * 2));
    const folds = 0.012 * t * t * (0.5 + 0.5 * Math.sin(th * pleats + 2 * Math.sin(th * 3)));
    // A waistband a little proud of the cloth below it.
    const band = smooth(0.042, 0.032, top - y);
    return Math.max(hull, spread) + folds + 0.006 * band;
  };
  // The hem turned up inside: two more rows after the last, in and up.
  const FOLD = [[0.0015, 0.004], [0.016, 0.0035]];
  const at = (i, k) => {
    const th = (k / cols) * TAU, t = Math.min(1, i / rows);
    const y = top + (hem - top) * t + 0.006 * t * Math.sin(th * 9);
    const [up, inset] = i > rows ? FOLD[i - rows - 1] : [0, 0];
    // A stride rotates the seat behind the waistband. Allow space
    // across the back while keeping the side seams and hem in place.
    const back = smooth(0, -0.75, Math.cos(th));
    const seat = 0.049 * back * smooth(1.05, 0.9, y) * smooth(0.62, 0.8, y);
    const r = radius(y, th, t) + seat - inset;
    return [Math.sin(th) * r, y + up, SHIRT_Z + Math.cos(th) * r];
  };
  // Anchor the top to the pelvis and transfer motion continuously over
  // the hip crease. A fixed row cutoff makes short and long skirts snap
  // at different heights, particularly when both thighs rotate together.
  const weights = (p) => {
    const front = smooth(-0.08, 0.16, p[2] - SHIRT_Z);
    const drape = front * (0.276 + 0.064 * smooth(0.49, 0.7, p[1]));
    const k = smooth(1.005, 0.756, p[1]) * (1 - drape);
    const span = 0.16 + 0.14 * smooth(0.8, 0.48, p[1]);
    const left = smooth(-span, span, p[0]);
    return { hips: 1 - k, thighL: k * left, thighR: k * (1 - left) };
  };
  part.grid(rows + 2, cols, (i, k) => {
    const p = at(i, k), t = Math.min(1, i / rows);
    return { p, zone: { zone: 'skirtPanel' }, uv: [k / cols, t], w: weights(p), tint: (i > rows ? 0.6 : 1) * (1 - 0.25 * smooth(0.9, 1, t)) * (1 - 0.33 * smooth(0.04, 0.032, top - p[1])) };
  });
  return [part];
}

// ———————————————————————————————————————————————— belt and tie

/**
 * A belt: fitted over what is under it as a garment is (cut from the skin), and then made from that fit as the stiff
 * band it is: at each bearing as far out as the fit goes anywhere across its width (and over its neighbors', so it
 * bridges a seam or a fold under it rather than dipping into it), with straight edges and its own thickness. Its knot
 * (or buckle) is laid on it.
 */
function belt(detail, under, name, material, buckle) {
  const lo = buckle ? 0.967 : 0.975, hi = buckle ? 1.002 : 1.015;
  const fit = skinShell(name, material, {
    under,
    gap: 0.0015,
    level: detail >= 0.8 ? 1 : 0,
    field: (p, z) => (z.zone === 'trunk' || z.zone === 'leg' ? Math.min(p[1] - lo, hi - p[1]) : -1),
    ease: () => 0.004,
    edge: () => ({ thick: 0.004, turn: 0.006 }),
    smooth: 3,
    thick: 0.004,
  });
  const reachOf = caster(fit);
  const cols = Math.round(72 + 48 * detail), ys = [lo + 0.002, (lo + hi) / 2, hi - 0.002];
  // How far out the fit is at each bearing (read from outside in, at its top, middle and bottom), and the weights there.
  const raw = new Float64Array(cols), w = new Array(cols).fill(null);
  for (let k = 0; k < cols; k++) {
    const th = (k / cols) * TAU, out = [Math.sin(th), 0, Math.cos(th)];
    for (const y of ys) {
      const h = reachOf([out[0] * 0.6, y, SHIRT_Z + out[2] * 0.6], [-out[0], 0, -out[2]], 0.6);
      if (!h) continue;
      raw[k] = Math.max(raw[k], Math.hypot(h.p[0], h.p[2] - SHIRT_Z));
      if (y === ys[1] || !w[k]) w[k] = h.w;
    }
  }
  // (A bearing it missed, between ones it met: as far as those.)
  for (let k = 0; k < cols; k++) {
    if (raw[k]) continue;
    let a = 1, b = 1;
    while (a < cols && !raw[(k - a + cols) % cols]) a++;
    while (b < cols && !raw[(k + b) % cols]) b++;
    const ra = raw[(k - a + cols) % cols], rb = raw[(k + b) % cols];
    raw[k] = (ra * b + rb * a) / (a + b) || 0.15;
    w[k] = w[(k - a + cols) % cols] ?? w[(k + b) % cols] ?? { hips: 1 };
  }
  // (A belt rides on the hips: what the skin there gives the thighs, it gives them only a little of, so a kick does
  // not drag it down with the leg.)
  for (let k = 0; k < cols; k++) {
    const out = {};
    let moved = 0;
    for (const [bone, x] of Object.entries(w[k])) {
      const keep = /^thigh/.test(bone) ? 0.25 : 1;
      out[bone] = (out[bone] ?? 0) + x * keep;
      moved += x * (1 - keep);
    }
    if (moved) out.hips = (out.hips ?? 0) + moved;
    w[k] = out;
  }
  // Stiff: over its neighbors' reach (a few centimeters each way), smoothed round, never in from the fit.
  const span = 1;
  let r = Array.from(raw, (_, k) => {
    let m = 0;
    for (let d = -span; d <= span; d++) m = Math.max(m, raw[(k + d + cols) % cols]);
    return m;
  });
  for (let pass = 0; pass < 4; pass++) r = r.map((v, k) => Math.max(raw[k], (r[(k - 1 + cols) % cols] + 2 * v + r[(k + 1) % cols]) / 4));
  const T = buckle ? 0.0035 : 0.006, GAP = 0.0008;
  // Round its section: inside, top, outside, bottom, each face with its own normal so its edges are crisp.
  const section = [[0, lo, -1, 0], [0, hi, -1, 0], [0, hi, 0, 1], [T, hi, 0, 1], [T, hi, 1, 0], [T, lo, 1, 0], [T, lo, 0, -1], [0, lo, 0, -1]];
  const band = new Part(name, material);
  const length = r.reduce((s, v) => s + v, 0) * (TAU / cols);
  band.grid(section.length - 1, cols, (i, k) => {
    const [o, y, nOut, nUp] = section[i], th = (k / cols) * TAU, R = r[k % cols] + GAP + o;
    const out = [Math.sin(th), 0, Math.cos(th)];
    return {
      p: [out[0] * R, y, SHIRT_Z + out[2] * R],
      n: [out[0] * nOut, nUp, out[2] * nOut],
      uv: [(k / cols) * length * 8, i / (section.length - 1)],
      w: w[k % cols],
      tint: nOut < 0 ? 0.55 : 1,
      zone: { zone: 'trunk', y, d: 0 },
    };
  });
  // (What is worn over it stands off it: off the skin under it, as far as the band's outside is, bearing by bearing.)
  const skin = bodyLevel(detail >= 0.8 ? 1 : 0).pos;
  band.lift = Float32Array.from(fit.lift, (v, i) => {
    if (!(v > 0)) return 0;
    const x = skin[i * 3], z = skin[i * 3 + 2] - SHIRT_Z, th = (Math.atan2(x, z) + TAU) % TAU;
    const f = (th / TAU) * cols, k = Math.floor(f) % cols, t = f - Math.floor(f);
    const outside = r[k] * (1 - t) + r[(k + 1) % cols] * t + GAP + T;
    return Math.max(v + T + GAP, outside - Math.hypot(x, z));
  });
  const cast = caster(band), hit = (x, y) => cast([x, y, 0.6], [0, 0, -1], 0.6);
  const trim = new Part('belt trim', buckle ? 'metal' : material), leatherEnd = new Part('belt end', material);
  const h = hit(0, (hi + lo) / 2);
  const anchors = [];
  const anchor = (part, point) => {
    const a = Math.atan2(point[0], point[2] - SHIRT_Z);
    anchors.push({ part, start: part.pos.length, x: Math.sin(a), z: Math.cos(a), origin: point });
  };
  if (h) {
    const out = h.n, up = [0, 1, 0], right = norm(sub([1, 0, 0], scale(out, out[0])));
    anchor(trim, h.p);
    if (buckle) {
      anchor(leatherEnd, h.p);
      // A metal frame with the leather's end showing through it.
      box(trim, add(h.p, scale(out, 0.003)), right, up, out, [0.024, 0.02, 0.0035], h.w);
      box(leatherEnd, add(h.p, scale(out, 0.0062)), right, up, out, [0.019, 0.016, 0.0012], h.w);
      box(trim, add(add(h.p, scale(out, 0.008)), scale(right, 0.01)), right, up, out, [0.012, 0.0015, 0.0014], h.w);
      for (const x of [-0.098, -0.042, 0.098]) {
        const loop = hit(x, 0.985);
        if (loop) anchor(leatherEnd, loop.p);
        if (loop) box(leatherEnd, add(loop.p, scale(loop.n, 0.002)), norm([loop.n[2], 0, -loop.n[0]]), up, loop.n, [0.006, 0.019, 0.002], loop.w);
      }
    } else {
      // Two overlapping folds pulled through a diagonal wrap. Each
      // flattened end bends out of the knot and settles toward the gi.
      for (const side of [-1, 1]) {
        const u = norm(add(right, scale(up, side * 0.38)));
        const v = norm(add(up, scale(right, -side * 0.38)));
        box(trim, add(h.p, scale(out, side === 1 ? 0.014 : 0.007)), u, v, out, [0.034, 0.014, 0.008], h.w);
        trim.grid(21, 16, (i, j) => {
          const t = Math.min(i, 20) / 20, a = j * TAU / 16;
          const sp = (v) => Math.sign(v) * Math.abs(v) ** 0.34;
          const edge = sp(Math.cos(a)), across = 0.017 * edge;
          const x = side * (0.013 + 0.06 * t - 0.019 * t * t) + across;
          const y = -(side === 1 ? 0.148 : 0.176) * t + side * across * (0.55 - 0.38 * t);
          const z = 0.012 + 0.008 * Math.sin(t * Math.PI) + 0.003 * (i === 21 ? 0 : sp(Math.sin(a))) + across * side * 0.2 * t;
          return { p: add(h.p, [x, y, z]), w: h.w, tint: i === 19 || Math.abs(edge) > 0.97 ? 0.78 : 1 };
        }, { flip: true });
      }
      box(trim, add(h.p, scale(out, 0.019)), norm(add(right, scale(up, -0.35))),
        norm(add(up, scale(right, 0.35))), out, [0.012, 0.023, 0.006], h.w);
    }
  }
  const groups = anchors.map(({ part, start, ...point }, i) => {
    const base = band.pos.length + (part === trim ? 0 : trim.pos.length);
    const next = anchors[i + 1];
    return { ...point, start: base + start, end: base + (next?.part === part ? next.start : part.pos.length) };
  });
  band.band = { cols, lo, hi, thickness: T, trim: groups };
  return trim.idx.length ? [band, trim, ...(leatherEnd.idx.length ? [leatherEnd] : [])] : [band];
}

/** A tie, cut from the skin down the front of the chest and fitted over the shirt: a knot at the collar, widening to a pointed end above the waist. */
function tie(detail, under) {
  const half = (y) => 0.012 + 0.017 * smooth(1.42, 1.13, y);
  const cut = (p, z) => {
    if (z.zone !== 'trunk' || p[2] < SHIRT_Z + 0.02) return -1;
    const w = half(p[1]), s = Math.abs(p[0]);
    return Math.min(w - s, 1.462 - p[1], p[1] - (1.012 + 0.036 * (s / w)));
  };
  const guide = skinShell('tie', 'tie', {
    under,
    gap: 0.009,
    level: detail >= 0.8 ? 1 : 0,
    field: cut,
    clip: true,
    ease: (p) => 0.0035 + 0.0045 * smooth(1.405, 1.455, p[1]),
    edge: () => ({ thick: 0.003, turn: 0.007 }),
    smooth: 4,
    thick: 0.003,
  });
  // Only the centerline follows the shirt. The woven blade spans the
  // placket in a continuous roll with a pressed edge on either side.
  const blade = new Part('tie', 'tie');
  blade.lift = guide.lift;
  const cast = caster(guide);
  const rows = Math.round(28 + 24 * detail);
  const line = Array.from({ length: rows + 1 }, (_, i) => {
    const y = 1.448 - 0.432 * i / rows;
    return cast([0, y, 0.5], [0, 0, -1], 0.5);
  });
  if (!line[0]) return guide;
  blade.grid(rows, 14, (i, j) => {
    const y = 1.448 - 0.432 * i / rows;
    const sample = line[i] ?? line[i - 1] ?? line[0];
    const u = clamp((j - 1) / 12) * 2 - 1;
    const x = u * half(y) * Math.min(1, (rows - i) / 4);
    const z = (2 * sample.p[2] + (line[i - 1] ?? sample).p[2] + (line[i + 1] ?? sample).p[2]) / 4;
    const roll = 0.002 * (1 - u * u) - 0.002 * Math.exp(-16 * u * u) * smooth(1.36, 1.43, y);
    const edge = j === 0 || j === 14;
    return { p: [x, y, z + roll - (edge ? 0.002 : 0)], uv: [j / 14, i / rows], w: sample.w, tint: edge ? 0.58 : 1 };
  });
  const hit = line[1] ?? line[0];
  // The top folds under the collar points. Close both ends so that
  // looking down at the tie never exposes a hollow cut through the knot.
  const knot = [[1.481, 0], [1.481, 0.016], [1.479, 0.021], [1.475, 0.022],
    [1.466, 0.021], [1.445, 0.014], [1.439, 0.012], [1.437, 0.009], [1.437, 0]];
  blade.grid(knot.length - 1, 24, (i, j) => {
    const a = TAU * j / 24, [y, r] = knot[i];
    const depth = r ? 0.014 : 0;
    const z = hit.p[2] + depth * Math.cos(a) - (y - 1.436) * 0.37;
    return { p: [r * Math.sin(a), y, z], w: hit.w, tint: i >= 7 ? 0.62 : 1 };
  });
  return blade;
}

// ———————————————————————————————————————————————— hats

const HEAD = Object.freeze({ cz: 0.052 });

let skullTable = null;
/** The skull's reach from its axis by height and bearing (the head's own skin, read by rays out from the middle), and how high it goes. */
function skull() {
  if (skullTable) return skullTable;
  const only = zoneIs('head');
  const t = fill(table(1.56, 1.82, 52, 72, (y, th) => castBody([0, y, HEAD.cz], [Math.sin(th), 0, Math.cos(th)], { only, far: 0.3 }) ?? NaN));
  for (let i = 0; i < t.R.length; i++) if (Number.isNaN(t.R[i])) t.R[i] = 0;
  let top = 1.56;
  for (let i = 0; i <= t.rows; i++) if (Math.max(...t.R.subarray(i * t.cols, (i + 1) * t.cols)) > 0.012) top = t.y0 + ((t.y1 - t.y0) * i) / t.rows;
  skullTable = Object.assign(t, { top });
  return skullTable;
}

/**
 * A hat, made at rest in the head's frame and carried by the head bone: a dome (the crown) from the apex down to the
 * band, and from the band out and back in again (the brim and its under side). `yb(a)` is the height of its band
 * at the angle `a` from the front, `rx`, `rz` its half-width and half-depth there, `h` the crown's height, `crown`
 * how it is rounded ([across, up] powers), `brim(a)` how far the brim stands out, `drop(a)`, `lift(a)` how far it
 * turns down and up at its edge, and `tail` the rows from the band out: [out (of the brim, 0 to 1), up, in].
 */
function hat(name, detail, spec) {
  const { material, yb, low = yb, rx, rz, h, crown = [1, 1], dent = 0, button = false, fit = 0, ease = 0.012, brim = () => 0, drop = () => 0, lift = () => 0, tail, ribbon = null } = spec;
  const part = new Part(name, material);
  const cols = name === 'beanie' ? 192 : Math.round(60 + 48 * detail), N = Math.round(16 + 10 * detail);
  // A fitted hat follows the skull itself (`h` is how far its top stands above it); the others are shaped by their own ellipse.
  const skullTop = fit ? skull().top : 0;
  const top = fit ? skullTop + ease + h : yb(0) + h;
  const rows = [];
  for (let i = 0; i <= N; i++) {
    const ang = (i / N) * (Math.PI / 2);
    // (A fitted hat's rows are close together at the top, where the skull turns quickly.)
    rows.push({ s: Math.pow(Math.sin(ang), crown[0]), c: fit ? 1 - (i / N) ** 1.6 : Math.pow(Math.cos(ang), crown[1]), dy: 0, o: 0, f: 0 });
  }
  for (const [f, dy, o = 0] of tail) rows.push({ s: 1, c: 0, dy, o, f });
  const fromFront = (th) => (th > Math.PI ? TAU - th : th);
  const w = { head: 1 };
  const point = (r, th) => {
    const a = fromFront(th);
    // Knit wales continue over the turned cuff. A six-panel cap
    // has a pressed channel flanked by two raised edges at each join.
    const channel = Math.sin(3 * th) ** 2;
    const seam = name === 'cap' ? 0.0014 * Math.exp(-channel * 36) - 0.0022 * Math.exp(-channel * 240) : 0;
    const rib = name === 'beanie' ? 0.00085 * Math.cos(48 * th) : 0;
    const add = r.o + r.f * brim(a) + r.s * (rib + seam * (1 - r.f));
    // (A crown's top creased along its length, lowest down the middle.)
    const y = yb(a) + r.c * (top - yb(a)) - dent * r.c ** 3 * Math.exp(-8 * (r.s * Math.sin(th)) ** 2) + r.dy - r.f * r.f * drop(a) + r.f * r.f * lift(a);
    if (!fit) {
      // Pinch the felt at the front of the crown above the ribbon.
      const pinch = dent * 0.44 * Math.exp(-((a - 0.64) ** 2) / 0.084) * r.s * smooth(0.4, 0.89, r.c);
      return [Math.sin(th) * (rx * r.s + add - pinch), y, HEAD.cz + Math.cos(th) * (rz * r.s + add - pinch)];
    }
    // The skull's reach at this height and bearing, and the hat's ease beyond it, drawn in to a point at the top.
    // The skull's reach (measured a little lower, so the hat stands off the top as it does off the sides), and over
    // the last 4 cm a quarter of an ellipse closing it to the top, rounded.
    const reach = (yy) => {
      const y0 = Math.min(yy, skullTop) - ease * 0.9;
      const skin = skull().at(y0, th);
      const side = 1 / Math.hypot(Math.sin(th) / rx, Math.cos(th) / rz);
      return Math.max(skin + ease, side * (1 - 0.18 * smooth(1.735, 1.815, yy)));
    };
    const ys = top - 0.04;
    const R = (y < ys ? reach(y) : reach(ys) * Math.sqrt(Math.max(0, 1 - ((y - ys) / (top - ys)) ** 2))) + add;
    return [Math.sin(th) * R, y, HEAD.cz + Math.cos(th) * R];
  };
  const edge = rows.findIndex((r) => r.f === 1);
  part.grid(rows.length - 1, cols, (i, k) => {
    const th = k / cols * TAU;
    const binding = edge > 0 && (i === edge || i === edge + 1);
    const tint = i > N + Math.floor(tail.length / 2) ? 0.67 : binding ? 0.74 : 1;
    return { p: point(rows[i], th), uv: [k / cols, i / (rows.length - 1)], w, tint };
  });
  const parts = [part];
  if (button) {
    part.grid(6, 24, (i, j) => {
      const a = i / 6 * 1.8, b = j / 24 * TAU, radius = 0.008 * Math.sin(a);
      return { p: [radius * Math.sin(b), top + 0.005 * Math.cos(a), HEAD.cz + radius * Math.cos(b)], w, tint: 0.82 };
    });
    // Embroidered eyelets are set into the centers of the panels.
    for (let panel = 0; panel < 6; panel++) {
      const th = (panel + 0.5) * TAU / 6, out = [Math.sin(th), 0, Math.cos(th)];
      const mid = Math.round(N * 0.64);
      const center = point(rows[mid], th);
      const tangent = norm(sub(point(rows[mid - 1], th), point(rows[mid + 1], th)));
      part.grid(3, 16, (i, j) => {
        const a = TAU * j / 16, radius = [0, 0.002, 0.003, 0.004][i];
        const side = [out[2], 0, -out[0]];
        const offset = add(scale(side, radius * Math.cos(a)), scale(tangent, radius * Math.sin(a)));
        return { p: add(add(center, offset), scale(out, i === 2 ? 0.002 : 0.0008)), w, tint: i < 2 ? 0.17 : 1.2 };
      });
    }
  }
  if (ribbon) {
    const band = new Part('hat band', ribbon.material);
    // The dome's width at `dy` above the band.
    const sAt = (dy) => Math.pow(Math.sin(Math.acos(clamp(Math.pow(dy / h, 1 / crown[1])))), crown[0]);
    band.grid(8, cols, (i, k) => {
      const th = (k / cols) * TAU, a = fromFront(th), dy = ribbon.from + (ribbon.to - ribbon.from) * i / 8;
      const s = sAt(dy) + (i === 1 || i === 7 ? 0.0037 : 0.0025) / rx;
      return { p: [Math.sin(th) * rx * s, yb(a) + dy, HEAD.cz + Math.cos(th) * rz * s], uv: [k / cols, i / 8], w, tint: i === 0 || i === 8 ? 0.7 : 1 };
    }, { flip: true });
    // Folded ribbon ends held by a keeper just behind the temple.
    const mid = (ribbon.from + ribbon.to) / 2, width = (ribbon.to - ribbon.from) / 2;
    const center = [rx * sAt(mid) + 0.004, yb(Math.PI / 2) + mid, HEAD.cz];
    const along = [0, 0, -1], up = [0, 1, 0], out = [1, 0, 0];
    if (name !== 'cowboy') for (const side of [-1, 1]) {
      box(band, add(center, [0, 0, side * 0.015]), along, up, out, [0.016, width * 0.88, 0.002], w);
    }
    box(band, add(center, [0.002, 0, 0]), along, up, out, [0.006, width, 0.003], w);
    parts.push(band);
  }
  const apex = top;
  const lowest = Math.min(low(0), low(Math.PI / 2), low(Math.PI));
  return {
    parts: tag(parts, name),
    // Hair this hat covers (in his rest shape): all of it above the band's height at that bearing, within the
    // reach of the hat's own hollow with room for his hair to stand off the head, or any above the crown.
    hairHides: (p) => {
      const a = Math.abs(Math.atan2(p[0], p[2] - HEAD.cz));
      if (p[1] < low(a) || p[1] < lowest) return false;
      return Math.hypot(p[0] / rx, (p[2] - HEAD.cz) / rz) < 1.7 || p[1] > apex - 0.02;
    },
  };
}

const HATS = {
  cap: (detail) => hat('cap', detail, {
    material: 'cap', rx: 0.099, rz: 0.121, fit: 1, ease: 0.02, h: 0.004, crown: [0.8, 0.5], button: true,
    yb: (a) => 1.714 - 0.014 * smooth(0.6, 2.8, a),
    brim: (a) => 0.082 * smooth(1.5, 0.45, a),
    drop: (a) => 0.026 * smooth(1.5, 0.3, a),
    tail: [[0.3, 0.0035], [0.65, 0.0045], [1, 0.004], [1, -0.0012], [0.65, -0.002], [0.3, -0.003], [0, -0.003], [0, 0.011, -0.004]],
  }),
  beanie: (detail) => hat('beanie', detail, {
    material: 'beanie', rx: 0.0985, rz: 0.123, fit: 1, ease: 0.014, h: 0.022, crown: [0.8, 0.5],
    yb: (a) => 1.766 - 0.046 * smooth(0, 2.3, a),
    low: (a) => 1.766 - 0.058 - 0.046 * smooth(0, 2.3, a),
    // A turned-up cuff: out, up and over, back down.
    tail: [[0, 0.0, 0.003], [0, -0.006, 0.0085], [0, -0.03, 0.0095], [0, -0.052, 0.0085], [0, -0.056, 0.004], [0, -0.052, -0.001], [0, -0.04, -0.004]],
  }),
  fedora: (detail) => hat('fedora', detail, {
    material: 'felt', rx: 0.1, rz: 0.123, h: 0.125, crown: [0.45, 0.6], dent: 0.02,
    yb: () => 1.706,
    brim: () => 0.052, drop: (a) => 0.016 * Math.cos(a) ** 2, lift: (a) => 0.024 * Math.sin(a) ** 2,
    tail: [[0.3, 0.004], [0.65, 0.0045], [1, 0.004], [1, -0.0015], [0.65, -0.002], [0.3, -0.0025], [0, -0.003], [0, 0.011, -0.004]],
    ribbon: { material: 'hatBand', from: 0.003, to: 0.03 },
  }),
  cowboy: (detail) => hat('cowboy', detail, {
    material: 'cowboyFelt', rx: 0.1, rz: 0.123, h: 0.14, crown: [0.5, 0.7], dent: 0.026,
    yb: () => 1.706,
    brim: (a) => 0.078 - 0.012 * Math.cos(a) ** 2, drop: (a) => 0.012 * Math.max(0, Math.cos(a)) ** 2, lift: (a) => 0.055 * Math.sin(a) ** 2,
    tail: [[0.3, 0.004], [0.65, 0.0045], [1, 0.004], [1, -0.0015], [0.65, -0.002], [0.3, -0.0025], [0, -0.003], [0, 0.011, -0.004]],
    ribbon: { material: 'hatBand', from: 0.003, to: 0.022 },
  }),
  topHat: (detail) => hat('topHat', detail, {
    material: 'topHatFelt', rx: 0.1, rz: 0.123, h: 0.2, crown: [0.08, 0.2],
    yb: () => 1.706,
    brim: () => 0.034, lift: (a) => 0.014 * Math.sin(a) ** 2,
    tail: [[0.4, 0.003], [1, 0.0035], [1, -0.001], [0.4, -0.002], [0, -0.003], [0, 0.011, -0.004]],
    ribbon: { material: 'hatBand', from: 0.003, to: 0.05 },
  }),
};

/** A hat as a garment: worn over everything (layer 8), one at a time (`slot` 'head'), hiding the hair it covers. */
function hatGarment(name, materials) {
  let built = null;
  const get = (detail) => (built = HATS[name](detail));
  return {
    layer: 8,
    slot: 'head',
    materials,
    build: (detail) => get(detail).parts,
    covers: () => false,
    // (The hair is his to hide: made on him, as everything is.)
    hairHides: (p) => (built ?? get(1)).hairHides(p),
  };
}

// ———————————————————————————————————————————————— trousers, shorts, the gi's pants

const legCovers = (hem, { shoes = false } = {}) => ({ zone, y }) => ((zone === 'leg' || zone === 'trunk') && y > hem + 0.1 && y < WAIST - OPEN)
  || (zone === 'briefs' && y < WAIST - OPEN) || (shoes && (zone === 'sneakers' || zone === 'dressShoes') && y > 0.12);

/** Legwear in the jeans' pattern: `opt` (see jeans in clothes.js) its hem, fullness and cloth, `slim` also hiding the socks as hers do. */
function legwear(name, layer, opt, { hem, shoes = false, slim = false, materials }) {
  const make = (women) => ({
    layer,
    slot: 'legs',
    materials,
    fits: true,
    build: (detail, { under, sex, layers = [] } = {}) => {
      const build = () => {
        const leg = jeansShell(detail, under, sex, { ...opt, name, boots: shoes && layers.includes('boots') });
        if (opt.cuff) leg.faceMaterial = (a, b, c) =>
          leg.pos[3 * a + 1] + leg.pos[3 * b + 1] + leg.pos[3 * c + 1] < opt.cuff * 3 ? 'fleeceRib' : leg.material;
        return tag([leg], name);
      };
      return women ? inCut(WOMENS_CUT, build) : build();
    },
    covers: slim && women ? (z) => legCovers(hem, { shoes })(z) || (z.zone === 'socks' && z.y > HEM_FRONT + 0.05) : legCovers(hem, { shoes }),
  });
  return { men: make(false), women: make(true) };
}

const PANTS = {
  chinos: legwear('chinos', 3, { hemAt: () => 0.088, flare: y => 0.003 + 0.009 * smooth(0.88, 0.55, y) * smooth(0.08, 0.38, y),
    ease: 0.003, folds: 0.72, material: 'chino' }, { hem: 0.088, shoes: true, slim: true, materials: ['chino'] }),
  joggers: legwear('joggers', 3, { hemAt: () => 0.093, flare: y => 0.003 + 0.016 * smooth(0.14, 0.24, y) * smooth(0.93, 0.76, y),
    ease: 0.004, folds: 1.2, material: 'fleece', cuff: 0.15 }, { hem: 0.093, shoes: true, slim: true, materials: ['fleece', 'fleeceRib'] }),
  trousers: legwear('trousers', 3, { hemAt: () => 0.058, flare: (y) => 0.004 + 0.011 * smooth(0.6, 0.06, y), ease: 0.0025, folds: 0.5, material: 'wool' }, { hem: 0.058, shoes: true, slim: true, materials: ['wool'] }),
  shorts: legwear('shorts', 3, { hemAt: () => 0.5, flare: (y) => 0.01 * smooth(0.75, 0.5, y), ease: 0.003, folds: 0.7, material: 'canvas' }, { hem: 0.5, materials: ['canvas'] }),
  giPants: legwear('giPants', 3, { hemAt: () => 0.3, flare: (y) => 0.02 + 0.03 * smooth(0.9, 0.3, y), ease: 0.006, folds: 1.5, material: 'gi' }, { hem: 0.3, materials: ['gi'] }),
};

// ———————————————————————————————————————————————— shoes

const footwear = (name, layer, opts) => ({
  layer,
  slot: 'shoes',
  materials: opts.materials,
  build: (detail) => shoes(detail, name, opts),
  covers: ({ zone, on, y, d }) => ((zone === 'foot' || on === 'foot') && (y < 0.05 || d > 0.05)) || ((zone === 'leg' || on === 'leg') && y < 0.04),
});

// ———————————————————————————————————————————————— the wardrobes

const shirtHang = { down: 0.35, across: 0.3, up: 1.2 };
/** How each one that is worn on the trunk hangs off her bust (see HANGS in human.js). */
export const OUTFIT_HANGS = Object.freeze({
  campShirt: shirtHang, fieldJacket: shirtHang, varsityJacket: shirtHang, rollneck: shirtHang,
  tank: { ball: 0.06, hem: 0.03 },
  dress: { ball: 0.06, hem: 0.03 },
  miniDress: { ball: 0.06, hem: 0.03 },
  denimJacket: shirtHang, denimJacketButtoned: shirtHang, blazer: shirtHang, blazerButtoned: shirtHang,
  sweater: shirtHang, hoodie: shirtHang, dressShirt: { down: 0.35, across: 0.35, up: 1.4 }, giTop: shirtHang,
});

/** Garments that hang from the hips behind, and are kept over what is under them as he sits (see clearTails in human.js). */
export const TAIL_GARMENTS = Object.freeze(['tank', 'skirt', 'miniSkirt', 'dress', 'miniDress', ...Object.keys(COATS).filter(n => n !== 'dressShirt')]);

/** Shared by the character viewer and the Blender fitting sequence. */
export function wardrobeLooks(sex) {
  return {
    Field: ['briefs', 'chinos', 'fieldJacket', 'boots'],
    Varsity: ['briefs', 'jeans', 'varsityJacket', 'socks', 'sneakers'],
    Coast: ['briefs', 'campShirt', 'shorts', 'sneakers'],
    Autumn: sex === 'female' ? ['briefs', 'rollneck', 'miniSkirt', 'boots']
      : ['briefs', 'rollneck', 'trousers', 'socks', 'dressShoes'],
    Track: ['briefs', 'hoodie', 'joggers', 'socks', 'sneakers'],
  };
}

const SHARED = {
  tank: {
    layer: 4, slot: 'top', materials: ['tank'], fits: true,
    build: (detail, { under, layers = [] } = {}) => {
      const tuck = layers.includes('skirt') || layers.includes('miniSkirt');
      const top = tank(detail, under, tuck ? { hem: 0.997, loose: false } : {});
      if (tuck) {
        // Draw the last few centimeters inward under the skirt band.
        for (let i = 0; i < top.pos.length; i += 3) {
          const k = 1 - 0.085 * smooth(1.056, 1.002, top.pos[i + 1]);
          top.pos[i] *= k;
          top.pos[i + 2] = SHIRT_Z + k * (top.pos[i + 2] - SHIRT_Z);
        }
      }
      return tag([top], 'tank');
    },
    covers: ({ zone, y, sx = 0, z = 0 }) => (zone === 'trunk' && y > 0.9 + OPEN && y < tankTop(sx, z) - 0.02)
      || (LEGWEAR.has(zone) && y > 0.9 + OPEN && !seated(z)) || zone === 'bra',
  },
  belt: { layer: 6, slot: 'belt', materials: ['belt'], fits: true, build: (detail, { under } = {}) => tag(belt(detail, under, 'belt', 'belt', false), 'belt'), covers: () => false },
  dressBelt: { layer: 3.5, slot: 'belt', materials: ['beltLeather', 'metal'], fits: true, build: (detail, { under } = {}) => tag(belt(detail, under, 'dressBelt', 'beltLeather', true), 'dressBelt'), covers: () => false },
  tie: { layer: 4.2, slot: 'tie', materials: ['tie'], fits: true, build: (detail, { under } = {}) => tag([tie(detail, under)], 'tie'), covers: (z) => z.zone === 'dressShirt' && z.on === 'button' && z.y > 1.035 },
  dressShoes: footwear('dressShoes', 2, { collar: 0.062, sole: 0.8, laces: 4, materials: ['dressShoe', 'dressShoe', 'dressShoe'] }),
  boots: footwear('boots', 2, { collar: 0.15, sole: 1.2, laces: 7, materials: ['boot', 'bootSole', 'boot'] }),
  cap: hatGarment('cap', ['cap']),
  beanie: hatGarment('beanie', ['beanie']),
  fedora: hatGarment('fedora', ['felt', 'hatBand']),
  cowboy: hatGarment('cowboy', ['cowboyFelt', 'hatBand']),
  topHat: hatGarment('topHat', ['topHatFelt', 'hatBand']),
};

/** His wardrobe: the first set, and all of the new but the dresses and skirts. */
export const GARMENTS = Object.freeze({
  ...BASE,
  sneakers: { ...BASE.sneakers, slot: 'shoes' },
  ...Object.fromEntries(Object.keys(COATS).map((n) => [n, coat(n)])),
  ...Object.fromEntries(Object.entries(PANTS).map(([n, v]) => [n, v.men])),
  ...SHARED,
});

const dressOf = (name, { hem, flare, pleats, bodiceHem = 0.972 }) => ({
  layer: 4,
  slot: ['top', 'legs'],
  materials: ['dress'],
  fits: true,
  build: (detail, { under } = {}) => tag([tank(detail, under, { hem: bodiceHem, loose: false, material: 'dress', name }), ...skirtParts(detail, name, { top: 1.055, hem, flare, pleats })], name),
  // The bodice hides the trunk and bra it is over; the skirt hides the briefs' waist (the legs under it stay: it is open below).
  covers: ({ zone, y, sx = 0, z = 0 }) => (zone === 'trunk' && y > bodiceHem - 0.04 + OPEN * 0.5 && y < tankTop(sx, z) - 0.02) || (zone === 'bra' && y > BRIEFS.waist) || (zone === 'briefs' && y > BRIEFS.waist - 0.04),
});

const skirtOf = (name, { hem, flare, pleats }) => ({
  layer: 3,
  slot: 'legs',
  materials: ['dress'],
  fits: true,
  build: (detail) => tag(skirtParts(detail, name, { top: 1.055, hem, flare, pleats, material: 'dress' }), name),
  covers: ({ zone, y }) => zone === 'briefs' && y > BRIEFS.waist - 0.04,
});

/** Her wardrobe: his in the women's cut where the cut differs, and the dresses and skirts. */
export const GARMENTS_FEMALE = Object.freeze({
  ...BASE_FEMALE,
  sneakers: { ...BASE_FEMALE.sneakers, slot: 'shoes' },
  ...Object.fromEntries(Object.keys(COATS).map((n) => [n, coat(n, true)])),
  ...Object.fromEntries(Object.entries(PANTS).map(([n, v]) => [n, v.women])),
  ...SHARED,
  dress: dressOf('dress', { hem: 0.52, flare: 0.36, pleats: 13 }),
  miniDress: dressOf('miniDress', { hem: 0.698, flare: 0.34, pleats: 11 }),
  skirt: skirtOf('skirt', { hem: 0.5, flare: 0.36, pleats: 13 }),
  miniSkirt: skirtOf('miniSkirt', { hem: 0.698, flare: 0.34, pleats: 11 }),
});

/** The wardrobe for the figure `sex`. */
export const garmentsFor = (sex) => (sex === 'female' ? GARMENTS_FEMALE : GARMENTS);

export { DEFAULT_OUTFIT };
