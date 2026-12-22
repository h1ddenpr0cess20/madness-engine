import { noise } from '../../models/sdf.js';
import { emblem, lettering } from '../athlete/art.js';
import { add, armAlong, barePads, block, capsule, cross, dot, legAt, lerp, mix, neckHole, oval, padField, patch, range, rounded, shareOf, SIDES, sub, undershirt, unit, within } from '../athlete/body.js';
import { band, blown, both, clamp, cut, even, flip, grid, join, lining, melt, nets, shade, smooth, split, swell, tube } from '../athlete/cloth.js';

/**
 * An ice hockey player's gear, piece by piece, as the football player's is (football/gear.js): every builder takes the
 * player's measured body and his choices, and returns [{ name, piece, color, finish, bone, uv, art }, ...]. At rest, in
 * meters, in his own frame: he stands facing +z, his left toward +x.
 */

/** What can be chosen of the gear, its default first. */
export const GEAR = Object.freeze({
  Kit: ['Skater', 'Goalie'],
  Helmet: ['Gloss', 'Matte', 'Metallic', 'Chrome', 'None'],
  Face: ['Visor', 'Cage', 'Full shield', 'None'],
  'Visor tint': ['Clear', 'Smoke', 'Gold', 'Ice'],
  'Ear guards': ['On', 'None'],
  Chinstrap: ['On', 'None'],
  Decals: ['Numbers', 'Emblem', 'Both', 'None'],
  Jersey: ['Game', 'Practice', 'None'],
  Crest: ['Peak', 'Flame', 'Sticks', 'Star', 'Bolt', 'Wing', 'Claws', 'None'],
  Letter: ['None', 'C', 'A'],
  Collar: ['Laced', 'V-neck'],
  Pads: ['Standard', 'Light', 'Heavy', 'None'],
  Stripes: ['Classic', 'Bold', 'Yoke', 'None'],
  Gloves: ['Four-roll', 'Tapered', 'None'],
  Pants: ['Plain', 'Side stripe', 'Panel'],
  Socks: ['Striped', 'Bold', 'Plain'],
  'Sock tape': ['Clear', 'White', 'Black', 'None'],
  Skates: ['Pro', 'Classic'],
  Steel: ['Steel', 'Black', 'Gold'],
});

/** The colors of the gear, and what each is on. */
export const GEAR_COLORS = Object.freeze({
  Jersey: 'the jersey', Numbers: 'the numbers and the name', Trim: 'the first stripe, the numbers\' edge, the collar, the gloves\' cuffs',
  Stripe: 'the second stripe, the yoke, the stripe on the pants', Crest: 'the emblem',
  Helmet: 'the shell', Cage: 'the cage', Pants: 'the pants', Socks: 'the socks',
  Gloves: 'the gloves', Palms: 'their palms', Skates: 'the boots', Holders: 'what holds the steel', Laces: 'the laces',
  Undershirt: 'what is under the pads', Pads: 'the shoulder and elbow pads, when they show',
});

/** How far the skates stand him off the ice past the hero's boots, in meters. */
export const LIFT = 0.058;

/** Every point's weights by the bones named: `share(x, y, z)` gives { bone: how much }. */
export function boneWeights({ skeleton, bones }, p, share) {
  const w = Array.from({ length: p.pos.length / 3 }, (_, i) => {
    const own = new Float32Array(bones);
    for (const [bone, k] of Object.entries(share(p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2]))) own[skeleton.index.get(bone)] = k;
    return own;
  });
  return { ...p, w };
}
const mirrored = (p) => { const out = flip({ ...p, pos: p.pos.map((v, i) => (i % 3 ? v : -v)), nor: p.nor.map((v, i) => (i % 3 ? v : -v)) }); return { ...out, nor: out.nor.map((v) => -v) }; };

// ———————————————————————————————————————————————— the helmet

/**
 * The helmet's frame, fitted to the head. Places on it are `u` ahead of its middle and `v` up from the eyes, in meters on a
 * head of average size.
 */
export function helmetOf(body) {
  const { head, joints: J } = body, eye = J.eye[1];
  const k = (head.front - head.back) / 0.218, up = (head.top - eye) / 0.11, low = (eye - head.chin[1]) / 0.122;
  const c = [0, eye + 0.012, (head.front + head.back) / 2 - 0.002], a = head.wide + 0.0245, b = (head.front - head.back) / 2 + 0.021, top = head.top + 0.0225 - c[1];
  const height = (v) => eye + v * (v > 0 ? up : low);
  const place = (x, y, z) => [(z - c[2]) / k, (y - eye) / (y > eye ? up : low)];
  /** Below nothing inside the hull: close to the head, square in the shoulders and flat on top. */
  const field = (x, y, z) => {
    const dy = y - c[1], dz = z - c[2], under = smooth(0, -0.1, dy);
    const w = a * (1 - 0.07 * under) * (1 - 0.09 * smooth(0, b, dz)), d = dz > 0 ? b : b * (1 - 0.1 * smooth(0, -0.09, dy));
    const flat = (Math.abs(x / w) ** 2.35 + Math.abs(dz / d) ** 2.35) ** (2.6 / 2.35);
    return flat + (dy > 0 ? (dy / top) ** 2.6 : (-dy / 0.3) ** 2.6) - 1;
  };
  const reach = (o, d) => {
    let lo = 0, hi = 0.4;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (field(o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m) < 0) lo = m; else hi = m; }
    return lo;
  };
  const normal = (p) => unit([0, 1, 2].map((i) => { const q = p.slice(), r = p.slice(); q[i] += 1e-4; r[i] -= 1e-4; return field(...q) - field(...r); }));
  /** (x, y, z) moved out, level, until it clears the hull by `gap`. */
  const clear = (p, gap) => {
    const o = [0, p[1], c[2]], d = sub(p, o), l = Math.hypot(...d), way = unit(d), r = reach(o, way) + gap;
    return l < r ? add(o, way, r) : p;
  };
  /** The point of the hull at (u, v) on side `m`, `out` of it. */
  const side = (u, v, m = 1, out = 0) => { const o = [0, height(v), c[2] + u * k], p = add(o, [m, 0, 0], reach(o, [1, 0, 0])); return out ? add(p, normal(p), out) : p; };
  /** What is worn over the face: `th` round from straight ahead toward the left, at `v`, `out` of it. It comes down plumb from the brow, in to the chin. */
  const nose = head.nose - c[2], chin = head.chin[2] - c[2];
  const round = (th, v, out = 0) => {
    const y = height(v), q = 0.84, sn = Math.sin(th), cs = Math.max(0, Math.cos(th));
    const plumb = mix(Math.max(b + 0.004, nose + 0.011), b + 0.0045, smooth(-0.02, 0.05, v)), front = mix(plumb, chin + 0.033, smooth(-0.035, -0.125, v)), w = (a + 0.003) * mix(1, 0.78, smooth(-0.03, -0.125, v));
    const p = [(w + out) * Math.sign(sn) * Math.abs(sn) ** q, y, c[2] + (front + out) * cs ** q];
    return v > 0 ? clear(p, 0.0042 + out) : p;
  };
  return { c, a, b, k, eye, height, place, field, reach, normal, clear, side, round };
}

/** From the side, going round the open part: the brow, the temple, over the ear, down behind it, the nape. */
const EDGE = rounded([
  [0.4, 0.05], [0.09, 0.05], [0.062, 0.043], [0.05, 0.02], [0.034, 0.008], [0.014, 0.016], [-0.012, 0.022], [-0.036, 0.012], [-0.047, -0.018], [-0.056, -0.05], [-0.075, -0.06], [-0.4, -0.06],
  [-0.4, -0.5], [0.4, -0.5],
], 2);
/** The vents, as slots: [across, from, to] along the crown, on each side. */
const VENTS = [[0.017, 0.012, 0.05], [0.047, 0.002, 0.036], [0.017, -0.066, -0.032], [0.046, -0.06, -0.03]];
const vent = (x, u) => Math.min(...VENTS.map(([at, from, to]) => { const n = clamp(u, from, to); return Math.hypot(Math.abs(x) - at - 0.05 * (0.03 - Math.abs(n)), (u - n) * 0.9); }));
/** Where the back half goes under the front: how far ahead of the line between them. */
const ahead = (u, v) => u + 0.014 - 0.1 * (v - 0.06);

function shellOf(body) {
  if (body.shell) return body.shell;
  const H = helmetOf(body), { c, place } = H;
  const hull = (n) => blown(n, (d) => add(c, d, H.reach(c, d)));
  // The ribs over the crown, the vents' troughs between them, a step down to the brow, and the crease above the ear.
  const whole = shade(swell(hull(64), (x, y, z) => {
    const [u, v] = place(x, y, z), above = smooth(0.066, 0.09, v), ax = Math.abs(x);
    const rib = smooth(0.0075, 0.0025, Math.abs(ax - 0.032 - 0.03 * (0.03 - Math.abs(u)))) + smooth(0.0075, 0.0035, ax) * 0.7;
    const trough = smooth(0.0125, 0.0055, vent(x, u));
    const crease = smooth(0.006, -0.003, v - 0.05 + 0.9 * Math.abs(u + 0.01) ** 1.5) * smooth(0.02, 0.05, ax);
    return above * (0.0034 * rib - 0.002 * trough) + 0.003 * crease * smooth(-0.13, -0.05, u) + 0.0035 * smooth(-0.001, 0.0008, ahead(u, v));
  }));
  // Above nothing where there is shell.
  const open = (x, y, z) => -within(EDGE, ...place(x, y, z));
  return (body.shell = { H, open, whole, faced: cut(whole, open), pads: cut(hull(30), (...p) => open(...p) + 0.004) });
}

export function helmet(body, { gear, number }) {
  if (gear.Helmet === 'None') return [];
  const { H, open, faced, pads } = shellOf(body), { c, k, height, place, round, normal, side } = H;
  const items = [], finish = `shell ${gear.Helmet}`;
  const put = (name, piece, color, how, more = {}) => { if (piece.idx.length) items.push({ name, piece, color, finish: how, bone: 'head', ...more }); };
  const holes = cut(faced, (x, y, z) => { const [u, v] = place(x, y, z); return v > 0.07 ? vent(x, u) - 0.0046 : 1; });
  const [front, rear] = split(holes, (x, y, z) => ahead(...place(x, y, z)));
  for (const [name, half] of [['front', front], ['back', rear]]) {
    const { rim } = lining(half, 0.0038);
    put(`shell ${name}`, join(half, rim), 'Helmet', finish);
  }
  const padding = swell(pads, (x, y, z) => { const [u, v] = place(x, y, z), deep = smooth(0, 0.014, open(x, y, z)); return -0.0042 - deep * (0.0065 + 0.0016 * Math.sin(u * 150) * Math.sin(v * 150)); });
  put('padding', flip(shade(padding)), '#1b1d21', 'foam');

  // Screws where the halves slide, and where what is over the face is hung.
  const screws = [], clips = [];
  const screw = (p, r = 0.0042) => { const n = normal([Math.abs(p[0]), p[1], p[2]]), out = [n[0] * Math.sign(p[0]), n[1], n[2]]; screws.push(tube([add(p, out, 0.001), add(p, out, 0.0032)], r, 12)); };
  for (const m of SIDES) { screw(side(-0.03, 0.052, m, 0.003)); screw(side(0.004, 0.06, m, 0.0062)); }

  if (gear['Ear guards'] === 'On') {
    // A clear plate over each ear, and the frame round it.
    const loop = rounded([[0.02, 0.026], [0.024, -0.018], [0.012, -0.052], [-0.018, -0.056], [-0.036, -0.03], [-0.038, 0.026]], 3);
    for (const m of SIDES) {
      const at = ([u, v], out) => side(u, v, m, out + 0.0075 * smooth(0.02, -0.01, v) - 0.003);
      const ring = [...loop, loop[0]].map((p) => at(p, 0));
      put(`ear guard ${m > 0 ? 'L' : 'R'}`, tube(ring, 0.0021, 8), '#dfe6ea', 'plastic');
      const mid = [-0.008, -0.014], sheet = grid(5, 28, (p, q) => { const f = q * (loop.length), i = Math.floor(f) % loop.length, e = lerp(loop[i], loop[(i + 1) % loop.length], f - Math.floor(f)); return at(lerp(mid, e, mix(0.32, 1, p)), 0); });
      put(`ear plate ${m > 0 ? 'L' : 'R'}`, sheet, '#eaf4ff', 'visor Clear');
    }
  }

  const { Decals: decals } = gear;
  if (decals === 'Emblem' || decals === 'Both') {
    if (gear.Crest !== 'None') {
      const mid = [c[2] - 0.055 * k, height(0.062)], r = 0.026;
      for (const m of SIDES) {
        const on = cut(faced, (x, y, z) => (x * m < 0.02 ? -1 : r - Math.max(Math.abs(z - mid[0]), Math.abs(y - mid[1]))));
        const uv = (x, y, z) => [0.5 - m * (z - mid[0]) / (2 * r), 0.5 + (y - mid[1]) / (2 * r)];
        put(`decal ${m > 0 ? 'L' : 'R'}`, swell(on, 0.0006), null, 'decal', { uv, art: (colors) => emblem(256, gear.Crest, { fill: colors.Crest, edge: colors.Numbers, back: m > 0 }) });
      }
    }
  }
  if (decals === 'Numbers' || decals === 'Both') {
    const two = String(number).length > 1, art = (colors) => lettering(two ? 256 : 160, 192, String(number), { fill: colors.Numbers, weight: 0.16 });
    for (const m of SIDES) {
      const v = m > 0 ? 0.071 : 0.05, at = [0, height(v), c[2] + m * 0.09];
      const { piece, uv } = patch(faced, at, [0, m > 0 ? 0.45 : 0.15, m], two ? 0.04 : 0.025, 0.03, 0.0006);
      put(`helmet number ${m > 0 ? 'front' : 'back'}`, piece, null, 'decal', { uv, art });
    }
  }

  // ——— over the face
  const hung = (v, th) => {
    for (const m of SIDES) {
      const p = round(m * th, v, 0.002), q = round(m * (th - 0.08), v, 0.002), t = unit(sub(p, q)), n = unit(cross([0, m, 0], t)).map((x) => -x);
      clips.push(block(add(p, n, 0.0005), [t, [0, 1, 0], n], [0.0085, 0.0068, 0.0032]));
      screws.push(tube([add(p, n, 0.003), add(p, n, 0.0052)], 0.0038, 12));
    }
  };
  if (gear.Face === 'Visor' || gear.Face === 'Full shield') {
    const full = gear.Face === 'Full shield', most = full ? 1.36 : 1.42, foot = full ? -0.122 : -0.036, tint = `visor ${gear['Visor tint']}`;
    const line = (p, q) => {
      const e = Math.abs(2 * q - 1), low = full ? mix(foot, -0.03, smooth(0.45, 1, e)) : mix(foot, -0.012, e ** 3.2);
      return [mix(-most, most, q), mix(low, mix(0.058, 0.05, e ** 2), p)];
    };
    put('visor', flip(grid(full ? 22 : 12, 60, (p, q) => round(...line(p, q)))), '#ffffff', tint);
    // Its edge catches the light.
    put('visor edge', tube(range(60, 0, 1).map((q) => round(...line(0, q))), 0.0013, 6), '#dfe9f2', 'plastic');
    if (full) put('shield frame', tube(range(60, 0, 1).map((q) => round(...line(1, q), 0.001)), 0.0028, 8), 'Cage', 'coated');
    hung(0.049, 1.3);
    hung(0.054, 0.5);
  } else if (gear.Face === 'Cage') {
    const most = 1.34, wires = [], frame = [];
    const topOf = (th) => mix(0.05, 0.036, smooth(0.6, most, Math.abs(th))), footOf = (th) => mix(-0.124, -0.05, smooth(0.62, most, Math.abs(th)));
    const loop = [...range(50, -most, most).map((th) => round(th, topOf(th), 0.001)), ...range(14, 0, 1).slice(1, -1).map((t) => round(most, mix(topOf(most), footOf(most), t))), ...range(50, most, -most).map((th) => round(th, footOf(th))), ...range(14, 0, 1).slice(1, -1).map((t) => round(-most, mix(footOf(most), topOf(most), t)))];
    frame.push(tube([...loop, loop[0]], 0.0026, 8));
    for (const v of [0.03, 0.0085, -0.013, -0.0345, -0.056, -0.0785, -0.101]) {
      // (Each as far round as the frame lets it.)
      let end = most;
      while (footOf(end) > v) end -= 0.01;
      wires.push(tube(range(44, -end, end).map((th) => round(th, v, -0.0016)), 0.0015, 6));
    }
    for (const th of [0, 0.27, 0.54, 0.81, 1.08]) for (const m of th ? SIDES : [1]) wires.push(tube(range(18, footOf(th), topOf(th)).map((v) => round(m * th, v, 0.0006)), 0.0015, 6));
    put('cage', join(...frame, ...wires), 'Cage', 'coated');
    // The cup the chin sits in.
    const cup = grid(8, 20, (p, q) => { const th = mix(-0.5, 0.5, q); return round(th, mix(-0.122, -0.092, p), -0.005 - 0.004 * Math.sin(Math.PI * p)); });
    const { back, rim } = lining(flip(cup), 0.006);
    put('cage cup', join(flip(cup), back, rim), '#e9e9e6', 'foam');
    hung(0.05, 0.42);
    hung(0.036, 1.3);
  }
  if (clips.length) put('clips', join(...clips), '#1c1d20', 'plastic');
  put('screws', join(...screws), '#b9bcc2', 'metal');
  return items;
}

/** The strap: down in front of either ear and under the jaw, a soft cup at the chin. */
export function chinstrap(body, { gear }) {
  if (gear.Helmet === 'None' || gear.Chinstrap === 'None') return [];
  const { H } = shellOf(body), { side } = H, { skeleton, bones, head: { chin }, face } = body;
  // How far out the cheek is at (y, z), so the strap lies on it.
  const cheek = (y, z) => { let w = 0; for (let i = 0; i < face.pos.length; i += 3) if (Math.abs(face.pos[i + 1] - y) < 0.009 && Math.abs(face.pos[i + 2] - z) < 0.009) w = Math.max(w, Math.abs(face.pos[i])); return w; };
  const from = side(0.026, 0.02, 1, 0.001), under = [0, chin[1] - 0.012, chin[2] - 0.028], n = 26;
  const jaw = range(n, 0, 1).map((t) => {
    const y = mix(from[1], under[1], Math.sin(t * Math.PI / 2) ** 1.05), z = mix(from[2], under[2], t ** 1.3), free = mix(from[0], 0, smooth(0.35, 1, t) ** 1.2);
    return [t < 0.96 ? Math.max(free, cheek(y, z) * smooth(0.98, 0.8, t) + 0.0032) : free, y, z];
  });
  for (let k = 0; k < 3; k++) for (let i = 1; i < n; i++) jaw[i] = jaw[i].map((v, a) => (jaw[i - 1][a] + 2 * v + jaw[i + 1][a]) / 4);
  const all = [...jaw.map(([x, y, z]) => [-x, y, z]), ...jaw.slice(0, -1).reverse()], half = 0.0062;
  const strapOf = (list, w, lift) => {
    const sheet = grid(list.length - 1, 2, (t, q) => {
      const i = Math.round(t * (list.length - 1)), p = list[i], along = unit(sub(list[Math.min(list.length - 1, i + 1)], list[Math.max(0, i - 1)]));
      const out = unit([p[0], (p[1] - chin[1] - 0.05) * 0.8, 0.004]), wide = unit(cross(along, out));
      return add(add(p, out, lift), wide, (q - 0.5) * 2 * w);
    });
    const { back, rim } = lining(sheet, 0.0022);
    return join(sheet, back, rim);
  };
  const strap = strapOf(all, half, 0.0012), cup = strapOf(all.slice(n - 6, n + 7), 0.0115, 0.0034), id = (name) => skeleton.index.get(name);
  const weigh = (p) => ({ ...p, w: Array.from({ length: p.pos.length / 3 }, (_, i) => { const w = new Float32Array(bones), h = smooth(chin[1] + 0.03, from[1], p.pos[3 * i + 1]); w[id('head')] = h; w[id('jaw')] = 1 - h; return w; }) });
  return [
    { name: 'chinstrap', piece: weigh(strap), color: '#1d1e22', finish: 'cloth' },
    { name: 'chin cup', piece: weigh(cup), color: '#e9e9e6', finish: 'foam' },
  ];
}

// ———————————————————————————————————————————————— the jersey and the pads

/** What each set of shoulder pads adds: how high over the shoulder, how far out past it, how much on the chest. */
const PADS = Object.freeze({
  None: null,
  Light: { up: 0.012, out: 0.012, chest: 0.012, r: 0.064 },
  Standard: { up: 0.018, out: 0.02, chest: 0.018, r: 0.069 },
  Heavy: { up: 0.027, out: 0.034, chest: 0.026, r: 0.074 },
});
/** A goalie's: a chest and arm protector, thick all down the front. */
const CHEST = Object.freeze({
  None: null,
  Light: { up: 0.018, out: 0.024, chest: 0.034, r: 0.074 },
  Standard: { up: 0.022, out: 0.032, chest: 0.044, r: 0.079 },
  Heavy: { up: 0.028, out: 0.042, chest: 0.054, r: 0.084 },
});
const shareSleeve = 0.066;

/** How far below the hips' joint the jersey hangs, and the pants' waist is above it. */
const HEM = 0.125;

/** The trunk's section at `y`, in cloth: hung from the chest rather than drawn in at the waist, clear of the pants. */
function hungOf(body, chest) {
  const { joints: J, size: s } = body, at = J.arm[1] - 0.17 * s, bust = body.torso(at);
  return (y) => {
    const r = body.torso(Math.max(y, J.hips[1] - 0.01)), k = 0.8 * smooth(at, at - 0.12 * s, y), low = smooth(J.hips[1] + 0.14 * s, J.hips[1], y);
    const ease = mix(0.022, 0.032, k) * s + 0.03 * s * low + 0.018 * s * smooth(J.hips[1] - 0.02 * s, J.hips[1] - HEM * s, y), c = chest * smooth(J.arm[1] - 0.28 * s, J.arm[1] - 0.15 * s, y);
    return { w: Math.max(mix(r.w, bust.w * 0.97, k), r.w) + ease + c * 0.4, front: Math.max(mix(r.front, bust.front, k * 0.8), r.front) + ease + c, back: Math.min(mix(r.back, bust.back, k * 0.75), r.back) - ease - c * 0.7 };
  };
}

/**
 * A sweater, loose over what is under it: its trunk and its sleeves, and how far a point is from its edges. `pads`: one of
 * PADS, or null; `sleeve`: how far down the arm it comes; `below`: how far below the
 * hips it hangs; `tuck`: how high above them it is gathered into a belt, or null.
 */
export function sweater(body, { pads: P = null, sleeve = body.reach - shareSleeve * body.size, below = HEM, tuck = null }) {
  const { joints: J, size: s, hang, bones, skeleton, upper, reach } = body, A = J.arm;
  const hung = hungOf(body, (P?.chest ?? 0) * s), top = A[1] + 0.03 * s;
  const trunk = tuck === null ? hung : (y) => {
    const r = hung(y), q = body.torso(y), t = smooth(J.hips[1] + (tuck + 0.085) * s, J.hips[1] + (tuck + 0.012) * s, y);
    return t ? { ...r, w: mix(r.w, q.w + 0.007 * s, t), front: mix(r.front, q.front + 0.007 * s, t), back: mix(r.back, q.back - 0.007 * s, t) } : r;
  };
  const torso = (x, y, z) => { const r = trunk(y); return both(oval(x, z - (r.front + r.back) / 2, r.w, (r.front - r.back) / 2, 2.45), y - top, 0.06 * s); };
  const inner = 0.06 * s, outer = A[0] * 0.86, r = [0.062 * s, 0.076 * s];
  const from = [inner, body.traps(inner) + 0.014 - r[0], A[2] - 0.008], to = [outer, body.traps(outer) + 0.014 - r[1], A[2]];
  const nape = [0, A[1] + 0.058 * s, body.spine(A[1] + 0.07 * s) - 0.012 + 0.05 * s];
  const slope = (x, y, z) => melt(capsule(Math.abs(x), y, z, from, to, ...r, 1.2), capsule(Math.abs(x), y, z, nape, [inner, nape[1], nape[2]], 0.05 * s, 0.05 * s), 0.03 * s);
  const arch = P && padField(body, P), pads = P ? (x, y, z) => melt(arch(x, y, z), slope(x, y, z), 0.03 * s) : slope;
  const fold = (x, y, z) => 0.0042 * noise(x * 15, y * 21, z * 15 + 9) * smooth(A[1] + 0.02 * s, A[1] - 0.06 * s, y);
  const field = (x, y, z) => {
    // It hangs in long folds from the chest and the shoulder blades, loosest at the hem.
    const low = smooth(A[1] - 0.12 * s, J.hips[1], y) * (tuck === null ? 1 : smooth(J.hips[1] + tuck * s, J.hips[1] + (tuck + 0.08) * s, y)), turn = Math.atan2(x, z);
    const drape = 0.0075 * noise(x * 19 + y * 3, y * 4.5 + 3, z * 19) + 0.0045 * Math.sin(turn * 9 + 3.2 * noise(x * 4, y * 3 + 5, z * 4)) * low;
    return melt(torso(x, y, z), pads(x, y, z), 0.07 * s) - low * drape - fold(x, y, z);
  };

  // The sleeves: down the whole arm over the elbow pads, wide, gathered into the gloves.
  const down = unit(sub(J.fore, A)), low = unit(sub(J.hand, J.fore)), wrist = sleeve;
  const root = [A[0] + (P?.out ?? 0) * 0.55, A[1] + (P?.up ?? 0) * 0.3, A[2]], elbow = add(J.fore, [0.004, 0, -0.004], s), tip = add(J.fore, low, reach - upper);
  const far = (x, y, z) => armAlong(body, x, y, z);
  const straight = (x, y, z) => dot(sub([Math.abs(x), y, z], A), down);
  const cap = (x, y, z) => pads(x, y, z) + 0.08 * s * smooth(0, -0.03 * s, torso(x, y, z));
  const cloth = (x, y, z) => {
    const a = far(x, y, z), bend = smooth(0.1 * s, 0.015 * s, Math.abs(a - upper));
    return fold(x, y, z) + 0.0055 * s * bend * noise(x * 24, y * 34, z * 24) + 0.004 * s * Math.sin(a * 150 / s + 4 * noise(x * 12, y * 12, z * 12)) * smooth(wrist - 0.12 * s, wrist - 0.02 * s, a);
  };
  const tubes = (x, y, z) => {
    const ax = Math.abs(x), arm = melt(capsule(ax, y, z, root, elbow, 0.081 * s, 0.069 * s, 1.08), capsule(ax, y, z, elbow, tip, 0.069 * s, 0.041 * s, 1.05), 0.02 * s);
    return melt(arm, cap(x, y, z), 0.05 * s) - cloth(x, y, z);
  };
  const hem = J.hips[1] - below * s, span = A[0] + (P?.out ?? 0) + 0.13 * s, wide = J.hand[0] + 0.1 * s;
  let whole = nets(field, [-span, hem - 0.03, -0.29 * s], [span, A[1] + 0.2 * s, 0.31 * s], 0.0125);
  // (Longer behind.)
  const drop = (x, y, z) => y - hem - (tuck === null ? 0.022 : 0) * s * smooth(-0.05 * s, 0.1 * s, z);
  whole = cut(whole, drop);
  let sleeves = nets(tubes, [-wide, J.hand[1] - 0.02 * s, -0.17 * s], [wide, A[1] + 0.2 * s, 0.2 * s], 0.0115);
  sleeves = cut(sleeves, (x, y, z) => Math.min(wrist - far(x, y, z), cap(x, y, z) - fold(x, y, z) - 0.0009, Math.abs(x) - A[0] * 0.5));
  const open = neckHole(body, P ? 0.069 : 0.066, 0.004);
  // (Close about the back of the neck.)
  const hole = (x, y, z) => Math.max(open(x, y, z), Math.min(A[1] + 0.112 * s - y, J.neck[2] - 0.012 * s - z));
  whole = cut(whole, hole);

  const id = (n) => skeleton.index.get(n), side = SIDES.map((m) => ['arm', 'fore', 'clavicle'].map((n) => id(`${n}${m > 0 ? 'L' : 'R'}`)));
  const follow = (own) => (w, x, y, z) => {
    const [arm, fore] = side[x > 0 ? 0 : 1], want = w[arm] + w[fore], a = straight(x, y, z);
    let share = want * smooth(0.075 * s, 0.01 * s, a);
    if (own) share = mix(share, 1, smooth(0.002 * s, 0.022 * s, cap(x, y, z)));
    // (The hands hang by the hem: none of it is theirs.)
    if (!own) { for (const b of body.sets.arm) if (b !== arm && b !== fore) w[b] = 0; share *= smooth(A[1] - 0.24 * s, A[1] - 0.1 * s, y); }
    let others = 0;
    for (let b = 0; b < bones; b++) if (b !== arm && b !== fore) others += w[b];
    const k = others ? (1 - share) / others : 0;
    if (!others && !own) { w.fill(0); w[id('hips')] = 1; return; }
    if (!others) share = 1;
    for (let b = 0; b < bones; b++) w[b] *= k;
    const bent = own ? smooth(-0.05 * s, 0.05 * s, far(x, y, z) - upper) : 0;
    w[fore] = share * bent;
    w[arm] = share * (1 - bent);
  };
  whole = even(hang(whole, 0.03), body, bones, 8, follow(false));
  sleeves = even(hang(sleeves, 0.03), body, bones, 2, follow(true));
  whole = even(whole, body, bones, 4, P && ((w, x, y, z) => {
    const [arm, , clavicle] = side[x > 0 ? 0 : 1], give = w[arm] * 0.5 * smooth(0.06 * s, -0.03 * s, straight(x, y, z)) * smooth(A[1] - 0.09 * s, A[1], y);
    w[arm] -= give;
    w[clavicle] += give;
  }));
  return { whole, sleeves, field, hole, drop, up: (x, y, z) => wrist - far(x, y, z), straight, trunk };
}

export function jersey(body, { gear, number, nameplate }) {
  const { joints: J, size: s, hang } = body, P = (gear.Kit === 'Goalie' ? CHEST : PADS)[gear.Pads], A = J.arm;
  if (gear.Jersey === 'None') return P ? [...barePads(body, P), ...elbowPads(body)] : [];
  const { whole, sleeves, field, hole, drop, up, straight } = sweater(body, { pads: P });
  const items = [], weave = gear.Jersey === 'Practice' ? 'mesh' : 'jersey', style = gear.Stripes;
  const put = (name, piece, color, finish = weave, more = {}) => { if (piece.idx.length) items.push({ name, piece, color, finish, ...more }); };
  let rest = whole;
  const zone = (name, color, inside, lift = 0) => { const [a, b] = split(rest, inside); rest = b; put(name, lift ? swell(a, lift) : a, color); };
  const strip = (name, color, along, a, b) => { const [on, off] = band(rest, along, a, b); rest = off; put(name, on, color); };
  zone('collar', 'Trim', (x, y, z) => 0.017 * s - hole(x, y, z), 0.0014);
  if (style === 'Yoke') zone('yoke', 'Stripe', (x, y) => y - A[1] + 0.045 * s - 0.1 * Math.max(0, Math.abs(x) - 0.06));
  const stripes = { Classic: [[0.05, 0.068, 'Trim'], [0.074, 0.11, 'Stripe'], [0.116, 0.134, 'Trim']], Bold: [[-0.05, 0.075, 'Stripe'], [0.075, 0.1, 'Trim']], Yoke: [[0.045, 0.065, 'Trim']], None: [] }[style];
  stripes.forEach(([a, b, color], i) => strip(`hem stripe ${i + 1}`, color, drop, a * s, b * s));
  const back = rest;
  rest = sleeves;
  if (style === 'Yoke') zone('yoke sleeves', 'Stripe', (x, y, z) => 0.075 * s - straight(x, y, z));
  stripes.forEach(([a, b, color], i) => strip(`sleeve stripe ${i + 1}`, color, up, (a + (style === 'Bold' ? 0 : 0.045)) * s, (b + 0.045) * s));
  put('jersey', join(rest, back), 'Jersey');
  // The hem and the cuffs, turned.
  put('jersey hems', join(lining(cut(whole, (x, y, z) => 0.02 * s - drop(x, y, z)), 0.005).rim, lining(cut(sleeves, (x, y, z) => 0.02 * s - up(x, y, z)), 0.005).rim), style === 'Bold' ? 'Stripe' : 'Jersey');

  const print = (name, on, at, out, w, h, art) => { const { piece, uv } = patch(on, at, out, w, h); put(name, piece, null, 'print', { uv, art }); };
  const text = String(number), two = text.length > 1;
  const letters = (w, h, what, weight, edge = true) => (colors) => lettering(w, h, what, { fill: colors.Numbers, edge: edge && colors.Trim !== colors.Numbers ? colors.Trim : null, weight });
  const chest = A[1] - 0.17 * s;
  if (gear.Crest !== 'None') print('crest', whole, [0, chest, 0.1], [0, 0, 1], 0.27 * s, 0.27 * s, (colors) => emblem(768, gear.Crest, { fill: colors.Crest, edge: colors.Numbers, outer: colors.Trim }));
  if (gear.Letter !== 'None') print('letter', whole, [0.135 * s, A[1] - 0.055 * s, 0.1], [0.12, 0.1, 1], 0.05 * s, 0.062 * s, letters(200, 248, gear.Letter, 0.2));
  print('back number', whole, [0, A[1] - 0.215 * s, -0.1], [0, 0, -1], (two ? 0.34 : 0.2) * s, 0.27 * s, letters(two ? 640 : 392, 508, text, 0.155));
  if (nameplate && gear.Jersey === 'Game') print('name plate', whole, [0, A[1] - 0.03 * s, -0.1], [0, 0.08, -1], 0.31 * s, 0.05 * s, letters(1024, 165, nameplate, 0.19, false));
  for (const m of SIDES) {
    const at = [m * (A[0] + 0.05 * s), A[1] - (style === 'Yoke' ? 0.13 : 0.105) * s, A[2]];
    print(`sleeve number ${m > 0 ? 'L' : 'R'}`, sleeves, at, [m, 0.18, 0.05], (two ? 0.115 : 0.075) * s, 0.095 * s, letters(two ? 384 : 256, 317, text, 0.155));
  }
  if (gear.Collar === 'Laced') {
    // Up the front, from the point of the V.
    let point = [0, Infinity, 0];
    for (let i = 0; i < whole.pos.length; i += 3) if (Math.abs(whole.pos[i]) < 0.012 && whole.pos[i + 2] > J.neck[2] && whole.pos[i + 1] > A[1] - 0.12 * s && hole(whole.pos[i], whole.pos[i + 1], whole.pos[i + 2]) < 0.004 && whole.pos[i + 1] < point[1]) point = [0, whole.pos[i + 1], whole.pos[i + 2]];
    if (Number.isFinite(point[1])) {
      const onCloth = (x, y) => { let z = 0.3, l = J.neck[2]; for (let i = 0; i < 20; i++) { const m = (z + l) / 2; if (field(x, y, m) < 0) l = m; else z = m; } return l; };
      const lace = [], knots = [];
      for (let i = 0; i < 4; i++) {
        const y = point[1] + (0.004 + 0.0135 * i) * s, w = (0.0075 + 0.0088 * i) * s;
        for (const m of SIDES) {
          const p = [m * (w + 0.004 * s), y], q = [-m * (w + 0.0115 * s), y + 0.0135 * s], z = Math.max(onCloth(...p), onCloth(...q));
          if (i < 3) lace.push(tube([[...p, onCloth(...p) + 0.0018], [0, (p[1] + q[1]) / 2, z + 0.0035 + m * 0.0012], [...q, onCloth(...q) + 0.0018]], 0.0019 * s, 6));
          knots.push(tube([[...p, onCloth(...p) + 0.0008], [...p, onCloth(...p) + 0.0024]], 0.0032 * s, 10));
        }
      }
      for (const m of SIDES) lace.push(tube(range(8, 0, 1).map((t) => { const x = m * (0.006 + 0.02 * t) * s, y = point[1] + (0.004 - 0.075 * t) * s; return [x, y, onCloth(x, y) + 0.003]; }), 0.0019 * s, 6));
      put('collar laces', hang(join(...lace), 0.02), 'Laces', 'cloth');
      put('collar eyelets', hang(join(...knots), 0.02), '#b9bcc2', 'metal');
    }
  }
  return items;
}

/** What is on the elbows, when no jersey covers them. */
function elbowPads(body) {
  const { size: s, arms: skin, upper, joints: J } = body, items = [], half = 0.088 * s;
  for (const m of SIDES) {
    const mid = (x, y, z) => Math.abs(armAlong(body, x, y, z) - upper - 0.012 * s), S = m > 0 ? 'left' : 'right';
    const sleeve = cut(skin, (x, y, z) => Math.min(x * m, half - mid(x, y, z)));
    const made = shade(swell(sleeve, (x, y, z, i, p) => 0.007 + 0.006 * smooth(0, 0.014 * s, half - mid(x, y, z)) + 0.012 * s * smooth(-0.1, 0.6, -p.nor[3 * i + 2]) * smooth(0.08 * s, 0.03 * s, mid(x, y, z))));
    items.push({ name: `${S} elbow pad`, piece: join(made, lining(made, 0.006).rim), color: 'Undershirt', finish: 'foam' });
    const shell = blown(14, (d) => add(add(J.fore, [0, 0, -0.036 * s]), [d[0] * 0.036, d[1] * 0.05, d[2] * 0.021], s)), one = m > 0 ? shell : mirrored(shell);
    items.push({ name: `${S} elbow cap`, piece: one, color: 'Pads', finish: 'shell Gloss', bone: `fore${m > 0 ? 'L' : 'R'}` });
  }
  return items;
}

const shirt = (body, { gear }) => undershirt(body, gear.Jersey === 'None' ? null : 0.4 * body.size, true);

// ———————————————————————————————————————————————— the hands

export function gloves(body, { gear }) {
  const { size: s, arms: skin, bareArms, joints: J, reach, skeleton } = body, items = [];
  const put = (name, piece, color, finish) => { if (piece.idx.length) items.push({ name, piece, color, finish }); };
  const far = (x, y, z) => armAlong(body, x, y, z), cuff = reach - 0.03 * s, gloved = gear.Gloves !== 'None';
  // (All of the arm that no jersey covers, and a little of it inside the sleeve's end.)
  const from = gear.Jersey === 'None' ? -1 : reach - 0.16 * s;
  put('arms', cut(bareArms, (x, y, z) => { const a = far(x, y, z); return Math.min(a - from, gloved ? cuff + 0.006 - a : 1); }), 'Skin', 'skin');
  if (!gloved) return items;

  const at = (n) => skeleton.pivots[skeleton.index.get(n)], roll = gear.Gloves === 'Four-roll';
  const wrist = at('handL'), knuckle = at('middle1L'), run = unit(sub(knuckle, wrist));
  let palm = unit(cross(run, sub(at('index1L'), at('pinky1L'))));
  if (palm[0] > 0) palm = palm.map((v) => -v);
  const across = unit(cross(palm, run)), behind = palm.map((v) => -v);

  // The pads: a block on the back of every bone of the hand, each moved by its own.
  const pads = [], trims = [];
  const pad = (bone, middle, axes, size, list = pads) => list.push(boneWeights(body, block(middle, axes, size), () => ({ [bone]: 1 })));
  for (const finger of ['index', 'middle', 'ring', 'pinky']) {
    const points = [1, 2, 3].map((n) => at(`${finger}${n}L`)), small = finger === 'pinky' ? 0.9 : 1;
    points.push(add(points[2], sub(points[2], points[1]), 0.95));
    for (let n = 0; n < 3; n++) {
      const d = unit(sub(points[n + 1], points[n])), long = Math.hypot(...sub(points[n + 1], points[n])), out = unit(add(behind, d, -dot(behind, d)));
      const start = n === 0 ? 0.16 : 0.03, mid = lerp(points[n], points[n + 1], (1 + start) / 2);
      pad(`${finger}${n + 1}L`, add(mid, out, 0.0088 * s * small), [d, unit(cross(out, d)), out], [long * (1 - start) * 0.485, 0.0104 * s * small, (0.0112 - 0.0012 * n) * s * small]);
    }
  }
  const thumb = [1, 2, 3].map((n) => at(`thumb${n}L`));
  thumb.push(add(thumb[2], sub(thumb[2], thumb[1]), 0.95));
  for (const n of [1, 2]) {
    const d = unit(sub(thumb[n + 1], thumb[n])), long = Math.hypot(...sub(thumb[n + 1], thumb[n]));
    // (Its back is turned from the fingers': out to its own side.)
    const out = unit(add(add(behind, unit(sub(at('index1L'), at('pinky1L'))), 0.9), d, -dot(add(behind, unit(sub(at('index1L'), at('pinky1L'))), 0.9), d)));
    pad(`thumb${n + 1}L`, add(lerp(thumb[n], thumb[n + 1], 0.5), out, 0.008 * s), [d, unit(cross(out, d)), out], [long * 0.5, 0.0118 * s, 0.0105 * s]);
  }
  const long = Math.hypot(...sub(knuckle, wrist)), palmMid = (t, w) => add(add(wrist, run, long * t), across, w * s), slope = dot(sub(lerp(at('index1L'), at('pinky1L'), 0.5), wrist), across) / s;
  if (roll) {
    for (const t of [0.3, 0.575, 0.85]) pad('handL', add(palmMid(t, slope * t), behind, 0.0135 * s), [run, across, behind], [long * 0.134, (0.034 + 0.008 * t) * s, 0.0155 * s]);
  } else {
    for (const w of SIDES) pad('handL', add(palmMid(0.66, slope * 0.66 + w * 0.0215), behind, 0.0135 * s), [run, across, behind], [long * 0.31, 0.0198 * s, 0.0145 * s]);
    pad('handL', add(palmMid(0.2, slope * 0.2), behind, 0.0125 * s), [run, across, behind], [long * 0.125, 0.033 * s, 0.0145 * s], trims);
  }

  // The cuff: it flares over the sleeve's end, rolled, open enough for the wrist.
  const axis = unit(sub(J.hand, J.fore)), ox = unit(cross([0, 0, 1], axis)), oz = cross(axis, ox), length = (roll ? 0.108 : 0.088) * s;
  const sheet = grid(30, 40, (u, v) => {
    const a = v * Math.PI * 2, base2 = mix(0.034, roll ? 0.063 : 0.058, u ** 0.8) * s, ridge = 0.0055 * s * Math.sqrt(Math.abs(Math.sin(Math.PI * (roll ? 3 : 2) * clamp(u, 0.001, 0.999))));
    const o = add(J.hand, axis, 0.012 * s - u * length), c = Math.cos(a), d = Math.sin(a);
    return add(add(o, ox, c * (base2 + ridge) * 0.98), oz, d * (base2 + ridge) * 1.08);
  });
  const turned = dot([sheet.nor[3 * 600], sheet.nor[3 * 600 + 1], sheet.nor[3 * 600 + 2]], sub([sheet.pos[3 * 600], sheet.pos[3 * 600 + 1], sheet.pos[3 * 600 + 2]], add(J.hand, axis, -0.05 * s))) > 0 ? sheet : flip(sheet);
  const { back, rim } = lining(turned, 0.006 * s);
  const cuffed = (p) => boneWeights(body, p, (x, y, z) => { const h = 0.75 * smooth(reach - 0.06 * s, reach + 0.004 * s, far(x, y, z)); return { handL: h, foreL: 1 - h }; });
  const along = (x, y, z) => dot(sub([x, y, z], J.hand), axis) - 0.012 * s + length;

  for (const m of SIDES) {
    const S = m > 0 ? 'left' : 'right', turn = (p) => (m > 0 ? p : other(body, p));
    const base = cut(skin, (x, y, z) => Math.min(x * m, far(x, y, z) - cuff));
    const [inside, outside] = split(base, (x, y, z, i, p) => dot([p.nor[3 * i] * m, p.nor[3 * i + 1], p.nor[3 * i + 2]], palm) - 0.1);
    put(`${S} glove palm`, swell(inside, 0.0026), 'Palms', 'grip');
    put(`${S} glove`, swell(outside, 0.0042), 'Gloves', 'leather');
    put(`${S} glove pads`, turn(join(...pads)), 'Gloves', 'leather');
    if (trims.length) put(`${S} glove trim`, turn(join(...trims)), 'Trim', 'leather');
    const [end, rest] = split(turned, (x, y, z) => length * (roll ? 0.335 : 0.5) - along(x, y, z));
    put(`${S} glove cuff`, turn(cuffed(rest)), 'Gloves', 'leather');
    put(`${S} glove cuff trim`, turn(cuffed(end)), 'Trim', 'leather');
    put(`${S} glove lining`, turn(cuffed(join(back, rim))), '#22252b', 'foam');
  }
  return items;
}

/** The right-hand side's copy of a piece made for the left, on the bones there. */
export function other({ skeleton, bones }, p) {
  const out = mirrored(p);
  const across = Array.from({ length: bones }, (_, b) => { const n = skeleton.names[b], to = n.endsWith('L') ? `${n.slice(0, -1)}R` : n; return skeleton.index.get(to); });
  return { ...out, w: p.w.map((w) => { const v = new Float32Array(bones); w.forEach((k, b) => { if (k) v[across[b]] += k; }); return v; }) };
}

// ———————————————————————————————————————————————— the legs

/** The left leg's section at `y`, from the ankle to the hip: its middle and its half-sizes, evened out. */
export function legOf(body) {
  if (body.legSection) return body.legSection;
  const { joints: J, suit } = body, lo = body.ankle.y, hi = J.thigh[1] + 0.02, rows = 40, rings = Array.from({ length: rows + 1 }, () => [9, -9, 9, -9]);
  for (let i = 0; i < suit.pos.length; i += 3) {
    const [x, y, z] = [suit.pos[i], suit.pos[i + 1], suit.pos[i + 2]], r = Math.round((y - lo) / (hi - lo) * rows);
    if (x < 0 || r < 0 || r > rows || shareOf(body, suit, i / 3, body.sets.arm) > 0.25) continue;
    const q = rings[r];
    q[0] = Math.min(q[0], x); q[1] = Math.max(q[1], x); q[2] = Math.min(q[2], z); q[3] = Math.max(q[3], z);
  }
  for (let r = 1; r <= rows; r++) if (rings[r][0] > 8) rings[r] = rings[r - 1].slice();
  for (let k = 0; k < 4; k++) { const was = rings.map((q) => q.slice()); for (let r = 1; r < rows; r++) rings[r] = rings[r].map((v, a) => (was[r - 1][a] + 2 * v + was[r + 1][a]) / 4); }
  return (body.legSection = (y) => {
    const f = clamp((y - lo) / (hi - lo), 0, 1) * rows, r = Math.min(rows - 1, Math.floor(f)), [x0, x1, z0, z1] = lerp(rings[r], rings[r + 1], f - r);
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2 };
  });
}

/** Padded, to just over the knee: a girdle about the hips, and a stiff wide leg over each thigh. */
export function pants(body, { gear }) {
  const { joints: J, size: s, hang, bones, skeleton } = body, leg = legOf(body), items = [];
  const knee = J.shin[1], hem = knee + 0.032 * s, top = J.hips[1] + 0.075 * s, crotch = J.thigh[1] - 0.085 * s, bulk = gear.Kit === 'Goalie' ? 0.014 : 0;
  const field = (x, y, z) => {
    const ax = Math.abs(x), q = leg(y), e = (mix(0.041, 0.027, smooth(hem, crotch, y)) + bulk) * s;
    // The plates in it: over the front of the thigh, down the outside, over the hip and the tail.
    const front = smooth(0.0, 0.05 * s, z - q.z), out = smooth(0.0, 0.05 * s, ax - q.x), high = smooth(hem + 0.02 * s, hem + 0.05 * s, y) * smooth(crotch + 0.06 * s, crotch, y);
    const plate = 0.008 * s * high * Math.max(front * smooth(0.062, 0.05, Math.abs(ax - q.x)), out * smooth(0.055, 0.045, Math.abs(z - q.z)));
    const seam = 0.003 * s * smooth(0.017 * s, 0, Math.abs(y - hem - 0.11 * s)) * front;
    const limb = both(oval(ax - q.x - 0.006 * s, z - q.z, q.rx + e, q.rz + e, 2.3), 0.0035 * s + 0.012 * s * smooth(crotch, crotch - 0.05 * s, y) - ax, 0.008 * s) - plate + seam;
    const r = body.torso(Math.max(y, J.hips[1] - 0.02)), g = (0.016 + bulk * 0.6) * s + 0.005 * s * smooth(J.hips[1] + 0.04 * s, J.hips[1] - 0.03 * s, y);
    const girdle = both(oval(x, z - (r.front + r.back) / 2, r.w + g, (r.front - r.back) / 2 + g, 2.4), crotch + 0.012 * s - y, 0.03 * s);
    const wrinkle = 0.0035 * noise(x * 24, y * 20, z * 24) + 0.004 * noise(x * 12, y * 30 + 4, z * 12) * smooth(0.09 * s, 0, Math.abs(y - crotch - 0.02 * s));
    return melt(both(limb, y - J.thigh[1] - 0.04 * s, 0.05 * s), girdle, 0.035 * s) - wrinkle;
  };
  const w = 0.32 * s;
  let made = cut(nets(field, [-w, hem - 0.03, -0.26 * s], [w, top + 0.03, 0.26 * s], 0.0115), (x, y) => Math.min(y - hem, top - y));
  const id = (n) => skeleton.index.get(n), names = SIDES.map((m) => ['thigh', 'shin', 'thigh'].map((n, i) => id(n + ((i === 2) === m > 0 ? 'R' : 'L'))));
  made = even(hang(made, 0.03), body, bones, 6, (v, x, y) => {
    // Each leg of it is its own thigh's; it does not bend at the knee.
    const [thigh, shin, across] = names[x > 0 ? 0 : 1], low = smooth(crotch + 0.03 * s, crotch - 0.03 * s, y);
    v[thigh] += v[shin] + v[across] * low;
    v[shin] = 0;
    v[across] *= 1 - low;
    // (Wide enough to be by his hands, it is still none of theirs.)
    for (const b of body.sets.arm) v[b] = 0;
    for (let b = 0; b < bones; b++) v[b] *= b === thigh ? 1 : 1 - low;
    let sum = 0;
    for (let b = 0; b < bones; b++) if (b !== thigh) sum += v[b];
    v[thigh] = 1 - sum;
  });
  const put = (name, piece, color, finish = 'nylon') => { if (piece.idx.length) items.push({ name, piece, color, finish }); };
  let [outside, inside] = split(made, (x, y) => Math.abs(x) - leg(y).x);
  const out = (x, y, z) => z - mix(leg(y).z, J.hips[2] + 0.004, smooth(J.thigh[1] - 0.06, J.hips[1], y));
  const stripe = (name, color, a, b) => { const [on, off] = band(outside, out, a * s, b * s); put(name, on, color); outside = off; };
  if (gear.Pants === 'Side stripe') { stripe('pants stripe', 'Stripe', -0.017, 0.017); stripe('pants piping', 'Trim', -0.025, 0.025); }
  if (gear.Pants === 'Panel') stripe('pants panel', 'Stripe', -0.052, 0.052);
  put('pants', join(outside, inside), 'Pants');
  const { back, rim } = lining(cut(made, (x, y) => hem + 0.05 * s - y), 0.007);
  put('pants lining', join(back, rim), '#22252b', 'foam');
  // The lace at the waist.
  const front = () => { let z = -1; for (let i = 0; i < made.pos.length; i += 3) if (Math.abs(made.pos[i]) < 0.015 && Math.abs(made.pos[i + 1] - top + 0.02) < 0.012) z = Math.max(z, made.pos[i + 2]); return z; }, z = front() + 0.002;
  put('pants laces', hang(join(...[0, 1, 2].flatMap((k) => SIDES.map((m) => tube([[m * 0.011 * s, top - (0.008 + 0.011 * k) * s, z], [-m * 0.011 * s, top - (0.019 + 0.011 * k) * s, z]], 0.0018 * s, 6)))), 0.02), 'Laces', 'cloth');
  return items;
}

/** The knitted socks, over the shin guards. */
function socks(body, { gear }) {
  const { joints: J, size: s, suit, hang, bones, skeleton } = body, knee = J.shin[1], top = knee + 0.115 * s, boot = body.ankle.y + 0.036 * s, items = [];
  const put = (name, piece, color, finish = 'wool') => { if (piece.idx.length) items.push({ name, piece, color, finish }); };
  const guard = (x, y, z, i, p) => {
    const [cx] = legAt(body, y), ax = Math.abs(x), n = p.nor[3 * i + 2], shin = smooth(boot + 0.035 * s, boot + 0.1 * s, y) * smooth(top, knee + 0.05 * s, y);
    const front = smooth(-0.25, 0.65, n), ridge = smooth(0.03 * s, 0, Math.abs(ax - cx));
    // The cap over the knee, and the plate down the shin under it.
    const cap = smooth(1.15, 0.6, Math.hypot((ax - cx) / (0.056 * s), (y - knee - 0.008 * s) / (0.068 * s))) * front;
    return mix(0.004, 0.0105, shin) + shin * front * (0.011 + 0.004 * ridge) * s + 0.0095 * s * cap + 0.0012 * noise(x * 40, y * 26, z * 40);
  };
  let made = shade(swell(cut(suit, (x, y, z, i, p) => (shareOf(body, p, i, body.sets.arm) > 0.3 ? -1 : Math.min(top - y, y - boot))), guard));
  // (The guard is stiff: the shin's from the cap down.)
  const id = (n) => skeleton.index.get(n), names = SIDES.map((m) => ['thigh', 'shin', 'foot'].map((n) => id(n + (m > 0 ? 'L' : 'R'))));
  made = even(made, body, bones, 3, (w, x, y) => { const [thigh, shin, foot] = names[x > 0 ? 0 : 1], k = smooth(knee + 0.02 * s, knee - 0.03 * s, y); w[shin] += w[thigh] * k + w[foot] * 0.7; w[thigh] *= 1 - k; w[foot] *= 0.3; });
  let rest = made;
  const mid = boot + (knee - boot) * 0.52;
  const ring = (name, color, a, b) => { const [on, off] = band(rest, (x, y) => y - mid, a * s, b * s); put(name, on, color); rest = off; };
  if (gear.Socks === 'Striped') { ring('sock stripe 1', 'Stripe', -0.024, 0.024); ring('sock stripe 2', 'Trim', -0.044, 0.044); }
  if (gear.Socks === 'Bold') { ring('sock stripe 1', 'Stripe', -0.06, 0.06); ring('sock stripe 2', 'Trim', -0.082, 0.082); }
  put('socks', rest, 'Socks');
  if (gear['Sock tape'] !== 'None') {
    const tape = [knee - 0.085 * s, boot + 0.09 * s].map((y) => shade(swell(cut(made, (x, yy) => 0.0125 * s - Math.abs(yy - y)), 0.0018)));
    const [color, finish] = { Clear: ['#ffffff', 'clear tape'], White: ['#f1f1ee', 'cloth'], Black: ['#17181b', 'cloth'] }[gear['Sock tape']];
    put('sock tape', join(...tape), color, finish);
  }
  // On down into the boot.
  const { x: cx, y: low, z: cz, rx, rz } = body.ankle;
  put('sock ankles', join(...SIDES.map((m) => hang(grid(6, 24, (u, v) => { const a = v * Math.PI * 2, e = mix(0.0045, 0.002, u); return [m * cx + (rx + e) * Math.cos(a), mix(boot + 0.012 * s, low - 0.05 * s, u), cz + (rz + e) * Math.sin(a)]; }), 0.02))), 'Socks');
  return items;
}

/** The skates, built over each foot from its joints. */
export function skates(body, { gear }) {
  const { joints: J, size: s, hang, ground } = body, items = [], pro = gear.Skates === 'Pro';
  const heel = [J.foot[0], J.foot[2]], ball = [J.toes[0], J.toes[2]];
  const dir = unit([ball[0] - heel[0], ball[1] - heel[1]]), L = Math.hypot(ball[0] - heel[0], ball[1] - heel[1]);
  /** In the left foot's frame: how far forward of the ankle, how far out to his left, how high off the ice. */
  const local = (x, y, z) => { const a = [x - heel[0], z - heel[1]]; return [a[0] * dir[0] + a[1] * dir[1], a[0] * dir[1] - a[1] * dir[0], y - ground]; };
  const world = (t, u, v) => [heel[0] + dir[0] * t + dir[1] * u, ground + v, heel[1] + dir[1] * t - dir[0] * u];
  // (The sole is as far under the foot as the football player's cleats are.)
  const bed = LIFT + 0.02 * s, toe = L + 0.086 * s, back = -0.064 * s;
  const wide = (t) => { const k = clamp((t - back) / (toe - back), 0, 1); return s * (0.0335 + 0.0165 * smooth(0.3, 0.72, k) - 0.004 * smooth(0.12, 0.38, k) * smooth(0.6, 0.4, k)); };
  const mid = (t) => s * 0.007 * smooth(0, L, t) - s * 0.011 * smooth(L * 0.9, toe, t);
  const foot = (t, u, grow = 0) => { const r = wide(t) + grow, a = back + wide(back), b = toe - wide(toe) * 0.95, c = clamp(t, a, b); return Math.hypot(t - c, u - mid(c)) - r; };
  const at = body.ankle, lean = local(at.x, at.y, at.z), long = at.rz + 0.016 * s, broad = at.rx + 0.013 * s;
  const upper = (x, y, z) => {
    const [t, u, v] = local(x, y, z), over = Math.max(0, v - bed);
    const h = s * mix(0.056, 0.105, smooth(toe - 0.04 * s, 0.05 * s, t) ** 1.3), k = clamp(over / h, 0, 1);
    const low = both(foot(t, u, -0.011 * s * k ** 2), over - h, 0.026 * s);
    // The ankle's cups, and the shaft leaning a little ahead.
    const f = t - lean[0] - 0.12 * (over - 0.08 * s), bone = 0.0065 * s * smooth(0.035 * s, 0, Math.hypot(f, over - 0.078 * s));
    const shaft = (Math.hypot(f / (long * (f > 0 ? 1.06 : 1)), (u - lean[1]) / broad) - 1) * broad;
    return melt(low, shaft, 0.04 * s) - bone;
  };
  const lo = world(back, 0, 0).map((v, a) => v - [0.085, 0.01, 0.03][a] * s), hi = world(toe, 0, bed + 0.24 * s).map((v, a) => v + [0.085, 0, 0.03][a] * s);
  // Its top: low in front, up behind the tendon.
  const rim = (x, y, z) => { const [t, , v] = local(x, y, z), f = t - lean[0]; return bed + (0.148 + 0.05 * smooth(-0.012 * s, -0.05 * s, f) - 0.006 * smooth(0, 0.05 * s, f)) * s - v; };
  const boot = cut(nets(upper, lo, hi, 0.0062), (x, y, z) => Math.min(rim(x, y, z), local(x, y, z)[2] - bed + 0.001));
  const put = (name, piece, color, finish) => { if (piece.idx.length) items.push({ name, piece: pair(piece), color, finish }); };
  const pair = (p) => {
    // All the foot's, but for the top of the shaft, which gives a little to the shin.
    const one = boneWeights(body, p, (x, y) => { const k = 0.3 * smooth(bed + ground + 0.1 * s, bed + ground + 0.2 * s, y); return { footL: 1 - k, shinL: k }; });
    return hang(join(one, other(body, one)), 0.012);
  };

  // From inside the ankle, how far to the boot's surface at `angle` up from ahead, `u` to the side.
  const eye = [lean[0] + 0.012 * s, 0.062 * s];
  const face = (angle, u, out = 0) => {
    const c = Math.cos(angle), d = Math.sin(angle), spot = (r) => world(eye[0] + c * r, lean[1] * 0.6 + mid(eye[0] + c * r) * 0.4 + u, bed + eye[1] + d * r);
    let a = 0, b = 0.2 * s;
    for (let k = 0; k < 20; k++) { const r = (a + b) / 2; if (upper(...spot(r)) < 0) a = r; else b = r; }
    return spot(a + out);
  };
  const angleOf = (x, y, z) => { const [t, , v] = local(x, y, z); return Math.atan2(v - bed - eye[1], t - eye[0]); };
  const aside = (x, y, z) => { const [t, u] = local(x, y, z); return Math.abs(u - lean[1] * 0.6 - mid(t) * 0.4); };
  const LACED = [0.02, 1.02];
  // The gap down the front, the tongue in it, the facings either side with their eyelets.
  const gap = (x, y, z) => { const a = angleOf(x, y, z), [t] = local(x, y, z); return t < eye[0] ? -1 : Math.min(0.0115 * s + 0.004 * s * a - aside(x, y, z), (a + 0.06) * 0.06); };
  const [tongueLow, closed] = split(boot, gap);
  const [facing, plain] = split(closed, (x, y, z) => gap(x, y, z) + 0.0145 * s);
  const [cap, rest] = split(plain, (x, y, z) => { const [t, , v] = local(x, y, z); return t - (toe - 0.052 * s) + 0.35 * (v - bed - 0.03 * s); });
  put('skate toe caps', swell(cap, 0.0016), pro ? 'Skates' : '#f1f1ee', 'plastic');
  if (pro) {
    // Paneled: the heel's counter, and a flash along the side.
    const [counter, quarter] = split(rest, (x, y, z) => { const [t, , v] = local(x, y, z); return lean[0] - 0.012 * s - t + 0.42 * (v - bed - 0.09 * s); });
    const [flash, side] = band(quarter, (x, y, z) => { const [t, , v] = local(x, y, z); return (v - bed) - 0.42 * (toe - 0.05 * s - t); }, 0.012 * s, 0.02 * s);
    put('skate boots', side, 'Skates', 'composite');
    put('skate counters', swell(counter, 0.0013), 'Skates', 'leather');
    put('skate flashes', flash, 'Trim', 'coated');
  } else put('skate boots', rest, 'Skates', 'leather');
  put('skate facings', swell(facing, 0.0014), 'Skates', 'leather');
  put('skate collars', join(lining(boot, 0.006).rim, lining(cut(boot, (x, y, z) => 0.03 * s - rim(x, y, z)), 0.006).back), '#24272d', 'foam');
  // The tongue stands up out of the top and folds a little ahead.
  const tongue = grid(16, 12, (p, q) => {
    const a = mix(0.35, 1.02, Math.min(1, p / 0.55)), u = (q - 0.5) * 2, w = mix(0.0165, 0.034, smooth(0.2, 1, p)) * s;
    const b = face(a, 0, -0.002), more = Math.max(0, p - 0.55) / 0.45, [t, , v] = local(...b);
    return world(t + 0.034 * s * more ** 1.7 - 0.017 * s * u * u * (0.5 + 0.5 * more), lean[1] + u * w, v + 0.06 * s * more - 0.012 * s * more * u * u);
  });
  const front = local(tongue.pos[3 * 110], tongue.pos[3 * 110 + 1], tongue.pos[3 * 110 + 2]), ahead2 = add([0, 0, 0], world(front[0] + 1, front[1], front[2]).map((v, i) => v - tongue.pos[3 * 110 + i]));
  const faced = dot([tongue.nor[330], tongue.nor[331], tongue.nor[332]], ahead2) > 0 ? tongue : flip(tongue), lined = lining(faced, 0.007 * s);
  put('skate tongues', join(tongueLow, faced, lined.back, lined.rim), pro ? '#e8e8e4' : '#c9a572', 'felt');
  const laces = [], eyelets = [];
  const rows = 7;
  for (let i = 0; i < rows; i++) {
    const a = mix(...LACED, i / (rows - 1)), next = mix(...LACED, Math.min(1, (i + 1) / (rows - 1))), w = (0.0185 + 0.004 * a) * s;
    for (const m of SIDES) {
      const p = face(a, m * w, 0.002), q = face(a, m * w, 0.0042);
      eyelets.push(tube([p, q], 0.0031 * s, 10));
      if (i < rows - 1) laces.push(tube(range(6, -1, 1).map((k) => face(mix(a, next, (k + 1) / 2), -m * k * w, 0.0042 + 0.0016 * (1 - k * k) + 0.0009 * m)), 0.0021 * s, 6));
    }
    if (i === rows - 1) laces.push(tube(range(6, -1, 1).map((k) => face(a, k * w, 0.0046)), 0.0021 * s, 6));
  }
  // The bow.
  const knot = face(LACED[1], 0, 0.008), [kt, ku, kv] = local(...knot);
  for (const m of SIDES) {
    laces.push(tube(range(14, 0, 1).map((t) => { const a = t * Math.PI * 2; return world(kt + (0.006 + 0.006 * Math.sin(a / 2)) * s, ku + m * 0.021 * s * (1 - Math.cos(a)) / 2 * 1.25, kv + (0.0085 * Math.sin(a) - 0.011 * (1 - Math.cos(a)) / 2) * s); }), 0.0019 * s, 6));
    laces.push(tube([world(kt + 0.004 * s, ku, kv), world(kt + 0.014 * s, ku + m * 0.009 * s, kv - 0.012 * s), world(kt + 0.018 * s, ku + m * 0.014 * s, kv - 0.034 * s)], 0.0019 * s, 6));
  }
  laces.push(tube([world(kt + 0.003 * s, ku - 0.004 * s, kv), world(kt + 0.003 * s, ku + 0.004 * s, kv)], 0.0042 * s, 8));
  put('skate laces', join(...laces), 'Laces', 'cloth');
  put('skate eyelets', join(...eyelets), '#b9bcc2', 'metal');

  // The outsole, and the holder: two towers under the heel and the ball, joined low, closed on the steel.
  const box = [lo, hi];
  const plate = 0.0075 * s, sole = nets((x, y, z) => { const [t, u, v] = local(x, y, z); return both(foot(t, u, -0.001 * s), Math.abs(v - bed + plate * 0.4) - plate * 0.6, 0.005 * s); }, ...box, 0.0045);
  put('skate soles', sole, '#1b1d21', 'composite');
  const foot0 = back + 0.016 * s, foot1 = toe - 0.012 * s, steelTop = 0.026, high = bed - plate * 0.7;
  const holder = cut(nets((x, y, z) => {
    const [t, u, v] = local(x, y, z), up = clamp((v - steelTop) / (high - steelTop), 0, 1);
    const half = mix(0.0052, pro ? 0.027 : 0.024, up ** 2.2) * s, ends = Math.max(foot0 - 0.004 * s + 0.012 * s * (1 - up) - t, t - foot1 + 0.016 * s * (1 - up) - 0.004 * s);
    const arch = 1 - Math.hypot((t - (foot0 + foot1) / 2 + 0.006 * s) / (0.068 * s), (v - high - 0.004 * s) / ((high - steelTop) * 0.8));
    return both(both(Math.abs(u - mid(t) * 0.7) - half, ends, 0.006 * s), arch * 0.03 * s, 0.004 * s);
  }, world(back - 0.01, 0, 0).map((v, a) => v - [0.06, 0, 0.02][a]), world(toe, 0, bed).map((v, a) => v + [0.06, 0, 0.02][a]), 0.0036), (x, y) => { const v = y - ground; return Math.min(v - steelTop + 0.006, high + 0.002 - v); });
  put('skate holders', holder, 'Holders', 'plastic');
  // The steel: rockered, its ends swept up.
  const sharp = (t) => { const k = (t - (foot0 + foot1) / 2) / ((foot1 - foot0) / 2 + 0.004); return 0.0012 * k * k + 0.016 * smooth(0.86, 1.03, Math.abs(k)) ** 1.6; };
  const t0 = foot0 - 0.002 * s, t1 = foot1 + 0.004 * s, thick = 0.0017;
  const wall = (m) => grid(3, 70, (p, q) => { const t = mix(t0, t1, q), low = sharp(t); return world(t, mid(t) * 0.7 + m * thick, mix(low, Math.max(low + 0.002, steelTop - 0.003), p)); });
  const under = grid(70, 1, (p, q) => { const t = mix(t0, t1, p); return world(t, mid(t) * 0.7 + (q - 0.5) * 2 * thick, sharp(t)); });
  put('skate steel', join(wall(1), wall(-1), under), { Steel: '#d3d7dd', Black: '#26282d', Gold: '#e0ae4a' }[gear.Steel], 'metal');
  return items;
}

/** Each part of the gear: what builds it and which choices it is built from, so a change rebuilds only what it touches. */
export const PARTS = Object.freeze({
  helmet: { build: helmet, from: ['Helmet', 'Face', 'Visor tint', 'Ear guards', 'Decals', 'Crest', 'number'] },
  chinstrap: { build: chinstrap, from: ['Helmet', 'Chinstrap'] },
  jersey: { build: jersey, from: ['Jersey', 'Pads', 'Stripes', 'Crest', 'Letter', 'Collar', 'number', 'nameplate'] },
  undershirt: { build: shirt, from: ['Jersey'] },
  gloves: { build: gloves, from: ['Gloves', 'Jersey'] },
  pants: { build: pants, from: ['Pants'] },
  socks: { build: socks, from: ['Socks', 'Sock tape'] },
  skates: { build: skates, from: ['Skates', 'Steel'] },
});
