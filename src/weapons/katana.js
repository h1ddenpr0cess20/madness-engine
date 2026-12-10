import { METALS } from '../props/metalglobe.js';
import { canvas as paintCanvas, random, texture } from '../textures/painters.js';
import { metalMaterial, shadeHex } from './common.js';
import { HANDS, handlingInfo, handlingOf, reachOf } from './categories.js';

/**
 * A katana, built at real size in meters (one engine unit is one meter), as the swords are, and standing on the
 * bottom of its kashira (the pommel cap) at the origin with the point up (+y). The edge is on the +x side, curving
 * toward it as a cut leads with the edge:
 *
 *   - the blade is shinogi-zukuri, as nearly every katana is: a flat back (mune), the shinogi ridge, the broad flat
 *     of the side (hira), the bevel to the edge (ha), and a point (kissaki) closed off from the blade by the
 *     yokote line. It is 70 cm from the habaki to the point (2.3 shaku), curved 17 mm (sori) with its curve
 *     deepest low down (koshi-zori), and tapers from 30.5 mm wide and 7.2 mm thick at the habaki to 21 mm and
 *     4.8 mm at the yokote. The hardened edge (hamon) is painted on its sides as the temper line, with the grain
 *     of the soft steel (ji-hada) above it.
 *   - the fittings: the habaki (the collar that locks the blade in the scabbard), two seppa (spacers) and the tsuba
 *     (the guard, a round plate with its hitsu-ana openings and a rolled rim), the fuchi (the collar at the top of
 *     the grip) and the kashira (the pommel cap).
 *   - the tsuka (the grip): an oval of wood wrapped in white ray skin (same), a menuki ornament on each face,
 *     and the ito (a flat cord) wound over it crossing diagonally, over and under, to leave the diamonds
 *     (tsuka-maki, hishimaki).
 *
 *     const katana = createKatana(GFX, { bladeMetal: 'steel', hiltMetal: 'brass', gripColor: '#1b1c20' });
 *     scene.add(katana.group);
 *     man.hold(katana);                         // two-handed: the right hand by the tsuba, the left at the kashira
 *     katana.setHamon('gunome').setGripColor('#7a1f1f');
 */
const SORI = 0.017;
const NAGASA = 0.70;
const KISSAKI = 0.036;
const MOTOHABA = 0.0305;
const SAKIHABA = 0.0212;
const MOTOKASANE = 0.0072;
const SAKIKASANE = 0.0048;

// Where things are along the sword, in meters from the bottom of the kashira.
const Y = Object.freeze({
  kashiraTop: 0.021,
  tsukaBottom: 0.014,
  tsukaTop: 0.284,
  fuchiBottom: 0.266,
  fuchiTop: 0.2885,
  seppaLow: 0.2885,
  tsubaBottom: 0.2900,
  tsubaTop: 0.2950,
  seppaHigh: 0.2950,
  habakiBottom: 0.2965,
  habakiTop: 0.3240,
});
/** The blade starts inside the habaki, which hides its first stretch: the visible blade (the nagasa) starts at the habaki's top. */
const BLADE_ROOT = 0.2985;
const HIDDEN = Y.habakiTop - BLADE_ROOT;
const BLADE_LENGTH = HIDDEN + NAGASA;
const YOKOTE = NAGASA - KISSAKI;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const HEX = /^#[0-9a-f]{6}$/i;
const hex = (value, label) => { if (!HEX.test(value)) throw new TypeError(`${label} must be a six-digit hex color`); return value; };

/**
 * The line of the back (mune), by arclength from the blade's root: straight through the hidden stretch, then leaning
 * toward the back (-x, as the engine's other curved blades do), the point bending away from the edge as a hardened edge
 * makes a blade do, more at the root than at the point (koshi-zori), by `bend` radians in all. Returns samples of [x, y, heading].
 */
function muneLine(bend, samples = 400) {
  const line = [[-MOTOHABA / 2, BLADE_ROOT, 0]];
  const heading = (s) => { const u = clamp((s - HIDDEN) / NAGASA, 0, 1); return bend * (1 - (1 - u) ** 1.8); };
  for (let i = 1; i <= samples; i++) {
    const s0 = ((i - 1) / samples) * BLADE_LENGTH, s1 = (i / samples) * BLADE_LENGTH, phi = heading((s0 + s1) / 2);
    const [x, y] = line[i - 1];
    line.push([x - Math.sin(phi) * (s1 - s0), y + Math.cos(phi) * (s1 - s0), heading(s1)]);
  }
  return line;
}

/** How far the back is from the straight line between the habaki and the point, at its deepest (the sori), in meters. */
function soriOf(line) {
  const k = Math.round((HIDDEN / BLADE_LENGTH) * (line.length - 1)), a = line[k], b = line[line.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  let deepest = 0;
  for (let i = k; i < line.length; i++) deepest = Math.max(deepest, Math.abs((line[i][0] - a[0]) * dy - (line[i][1] - a[1]) * dx) / len);
  return deepest;
}

/** The bend that gives the blade its sori. */
const BEND = (() => {
  let lo = 0, hi = 0.6;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (soriOf(muneLine(mid, 200)) < SORI) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
})();
const LINE = muneLine(BEND);
const OVERALL = LINE[LINE.length - 1][1];

export const KATANA_DIMENSIONS = Object.freeze({
  overallLength: OVERALL,
  bladeLength: NAGASA,
  bladeWidth: MOTOHABA,
  bladeThickness: MOTOKASANE,
  sori: SORI,
  gripLength: 0.27,
  guardSpan: 0.077,
  unit: 'm',
});

export const KATANA_SPEC = Object.freeze({ name: 'katana', hands: HANDS.TWO, ...KATANA_DIMENSIONS });

/** The temper lines (hamon) a blade can be given, and how each runs: the boundary's height across the blade, 0 to 1, along it. */
export const KATANA_HAMON = Object.freeze(['suguha', 'notare', 'gunome', 'choji', 'togari', 'midare']);

/** The finishes the tsuba may be given: the engine's metals, and the blackened iron they are usually made of. */
export const TSUBA_FINISHES = Object.freeze({ ...METALS, 'blackened iron': { color: '#34302d', roughness: 0.5 } });

/** The handle styles: the cord alone, or the cord with accent bands. */
export const KATANA_HANDLE_STYLES = Object.freeze(['plain', 'banded']);
const HANDLE_STYLES = KATANA_HANDLE_STYLES;

/** The menuki the grip may carry: the coiled creature, or a puffy cloud in the accent color. */
export const KATANA_MENUKI_STYLES = Object.freeze(['creature', 'cloud']);

/** The blade's station at arclength `s` from its root: how wide and thick it is, and where its ridge and bevel are. */
function sectionAt(s) {
  const a = Math.max(0, s - HIDDEN);
  const body = Math.min(1, a / YOKOTE);
  let width = lerp(MOTOHABA, SAKIHABA, body), half = lerp(MOTOKASANE, SAKIKASANE, body) / 2;
  let ridge = 0.36, back = 0.58;
  if (a > YOKOTE) {
    const k = clamp((a - YOKOTE) / KISSAKI, 0, 1), turn = smooth(0, 0.14, k);
    // The point: the edge sweeps up to meet the back in a rounded curve (fukura), and the faces close over it. The ridge
    // ends at the yokote, and the back is thickened in the turn so no step is left there.
    const close = Math.sqrt(Math.max(0, 1 - k * k));
    width = SAKIHABA * close ** 1.15 + 0.00004;
    half = half * (0.35 + 0.65 * close) + 0.00002;
    ridge = lerp(0.36, 0.1, turn);
    back = lerp(0.58, 0.88, turn);
  }
  return { width, half, ridge, back, u: clamp(a / NAGASA, 0, 1) };
}

const HA = 0.8;
/** The seven points round a section as [across (0 back, 1 edge), up (−1 to 1 of the half thickness)], from the back's lower corner. */
const ring = ({ ridge, back }) => [[0, -back], [ridge, -1], [HA, -0.55], [1, 0], [HA, 0.55], [ridge, 1], [0, back]];

/** The blade's mesh: each of its seven faces its own strip, so the ridges and the edge stay sharp while the faces shade smoothly along. */
function bladeGeometry(GFX, stations) {
  const positions = [], uvs = [], indices = [];
  const faces = 7;
  const lines = LINE;
  const rows = [];
  for (let i = 0; i <= stations; i++) {
    const s = (i / stations) * BLADE_LENGTH, f = (s / BLADE_LENGTH) * (lines.length - 1), k = Math.min(lines.length - 2, Math.floor(f)), t = f - k;
    const x = lerp(lines[k][0], lines[k + 1][0], t), y = lerp(lines[k][1], lines[k + 1][1], t), phi = lerp(lines[k][2], lines[k + 1][2], t);
    rows.push({ x, y, nx: Math.cos(phi), ny: Math.sin(phi), sec: sectionAt(s) });
  }
  for (let face = 0; face < faces; face++) {
    const base = positions.length / 3;
    for (let i = 0; i <= stations; i++) {
      const r = rows[i], pts = ring(r.sec);
      for (const p of [pts[face], pts[(face + 1) % faces]]) {
        positions.push(r.x + p[0] * r.sec.width * r.nx, r.y + p[0] * r.sec.width * r.ny, p[1] * r.sec.half);
        uvs.push(r.sec.u, 1 - clamp((p[0] - 0.36) / 0.64, 0, 1));
      }
    }
    for (let i = 0; i < stations; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new GFX.BufferGeometry();
  geometry.setAttribute('position', new GFX.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// ———————————————————————————————————————————————— the temper line

/** The height (0 the ridge to 1 the edge) of the boundary between the hardened edge and the soft steel, at `u` along the blade. */
function hamonLine(name, u, rnd) {
  const wave = (cycles, phase = 0) => Math.sin(u * Math.PI * 2 * cycles + phase);
  let v;
  if (name === 'suguha') v = 0.58 + 0.006 * wave(90) + 0.008 * wave(13, 1);
  else if (name === 'notare') v = 0.56 + 0.05 * wave(5.5, 0.6) + 0.025 * wave(11, 2);
  else if (name === 'gunome') v = 0.46 + 0.085 * Math.abs(Math.sin(u * Math.PI * 14 + 0.4)) ** 0.7 * (0.75 + 0.25 * wave(3.1, 1));
  else if (name === 'togari') v = 0.46 + 0.12 * (1 - Math.abs(((u * 12 + 0.3) % 1) * 2 - 1)) ** 1.6 * (0.8 + 0.2 * wave(2.3));
  else if (name === 'choji') {
    const bump = (c, w) => Math.exp(-(((u - c) / w) ** 2));
    v = 0.48 + 0.01 * wave(60);
    for (let i = 0; i < 22; i++) v += (0.05 + 0.06 * rnd.lobes[i % 12]) * bump(0.03 + i * 0.044 + 0.01 * rnd.lobes[(i * 5) % 12], 0.013 + 0.007 * rnd.lobes[(i * 7) % 12]);
  } else {
    // midare: irregular, small and large, running together
    v = 0.52 + 0.05 * wave(4.3) + 0.04 * wave(9.7, 1.3) + 0.03 * wave(23, 0.2) + 0.015 * wave(51, 2.2);
    v += 0.035 * Math.max(0, wave(7.9, 0.5)) ** 2;
  }
  // At the point the line turns back toward the edge (the boshi).
  return lerp(v, 0.96, smooth(0.9, 0.985, u));
}

const mapCache = new WeakMap();
/** The side of the blade as a map (grey values the metal's color is multiplied by): the soft steel with its grain, the hardened edge, its haze (nioi) and its fine grains (nie) on the line. */
function hamonMap(GFX, name) {
  if (typeof document === 'undefined') return null;
  let cache = mapCache.get(GFX);
  if (!cache) mapCache.set(GFX, cache = new Map());
  if (cache.has(name)) return cache.get(name);
  const W = 2048, H = 256, rnd = random(9173);
  const lobes = Array.from({ length: 12 }, () => rnd());
  const [c, ctx] = paintCanvas(W, H);
  const image = ctx.createImageData(W, H), data = image.data;
  const line = Float32Array.from({ length: W }, (_, i) => hamonLine(name, i / (W - 1), { lobes }));
  // The grain of the soft steel runs along the blade: lines of random strength across it.
  const grain = Float32Array.from({ length: H }, () => rnd() - 0.5);
  const smoothGrain = grain.map((_, j) => (grain[j] + grain[(j + 1) % H] + grain[(j + H - 1) % H]) / 3);
  for (let i = 0; i < W; i++) {
    const u = i / (W - 1);
    for (let j = 0; j < H; j++) {
      const v = j / (H - 1), d = v - line[i];
      const soft = 0.6 + 0.035 * smoothGrain[j] + 0.012 * Math.sin(u * 190 + j * 0.45) + 0.008 * Math.sin(u * 61 - j * 0.2);
      const edge = smooth(-0.012, 0.012, d);
      // A haze on the soft side of the line, brightest at it (nioi), and a bright thread along the line itself (nie).
      const nioi = 0.2 * smooth(-0.06, 0, d) * (1 - edge) + 0.12 * Math.exp(-((d / 0.005) ** 2));
      const hard = 0.97 + 0.03 * Math.sin(u * 410 + j) * 0.4;
      let g = lerp(soft, hard, edge) + nioi;
      if (Math.abs(d) < 0.03 && rnd() < 0.05) g += 0.2 * rnd();
      // The soft steel takes a cool cast, the hardened edge is white.
      const k = (j * W + i) * 4, cool = (1 - edge) * 0.5 + 0.0, value = clamp(g, 0, 1) * 255;
      data[k] = value * (1 - 0.1 * cool); data[k + 1] = value * (1 - 0.03 * cool); data[k + 2] = Math.min(255, value * (1 + 0.04 * cool)); data[k + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const map = texture(GFX, c);
  cache.set(name, map);
  return map;
}

// ———————————————————————————————————————————————— the fittings

/** A lathe of points [radius, height] turned to an oval: its x radius is `ratio` times its z radius. */
function ovalLathe(GFX, points, ratio, segments = 64) {
  const geometry = new GFX.LatheGeometry(points.map(([r, y]) => new GFX.Vector2(r, y)), segments);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * ratio);
  geometry.computeVertexNormals();
  return geometry;
}

const TSUKA_RATIO = 1.3;
/** The z radius of the grip at height y: a little fuller in the middle. */
const tsukaRadius = (y) => 0.0119 + 0.0009 * Math.sin(Math.PI * clamp((y - Y.tsukaBottom) / (Y.tsukaTop - Y.tsukaBottom), 0, 1));

/** The habaki, turned oval and wedged: broad at the tsuba, narrower toward the blade, with a rib and a groove or two. */
function habakiGeometry(GFX) {
  const h = Y.habakiTop - Y.habakiBottom, r0 = 0.0050, r1 = 0.0046;
  const pts = [[0, 0], [r0 * 0.9, 0], [r0, 0.0006]];
  for (let i = 1; i <= 24; i++) {
    const t = i / 24, y = 0.0006 + (h - 0.0012) * t;
    let r = lerp(r0, r1, t ** 0.8);
    if (t > 0.46 && t < 0.54) r += 0.00022 * Math.cos(((t - 0.5) / 0.04) * Math.PI / 2);
    if (t > 0.72 && t < 0.77) r -= 0.00018;
    pts.push([r, y]);
  }
  pts.push([r1 * 0.96, h - 0.0003], [r1 * 0.9, h]);
  return ovalLathe(GFX, pts, 3.5, 72);
}

function kashiraGeometry(GFX) {
  const pts = [[0, 0], [0.0030, 0.0002], [0.0068, 0.0011], [0.0098, 0.0034], [0.0118, 0.0074], [0.0129, 0.0125], [0.0131, 0.0165], [0.0127, 0.0198], [0.0121, 0.0210]];
  return ovalLathe(GFX, pts, 1.32, 72);
}

function fuchiGeometry(GFX) {
  const pts = [[0.0123, 0], [0.0132, 0.0005], [0.0135, 0.0024], [0.0134, 0.0075], [0.0139, 0.0092], [0.0134, 0.0108], [0.0134, 0.0168], [0.0129, 0.0191], [0.0123, 0.0202], [0.0118, 0.0222]];
  return ovalLathe(GFX, pts, 1.32, 72);
}

function seppaGeometry(GFX) {
  return ovalLathe(GFX, [[0, 0], [0.0135, 0], [0.0140, 0.0004], [0.0140, 0.0011], [0.0135, 0.0015], [0, 0.0015]], 1.45, 56);
}

/**
 * The tsuba: a round plate with its two hitsu-ana (the openings either side of the middle, each a slot along the plate's
 * thickness direction), set horizontal, with its rim rolled and a raised ring on each face. Each opening is reached from
 * the rim by a slit a fraction of a millimeter wide, so the plate is one simple outline for the extrusion.
 */
function tsubaGeometries(GFX) {
  const R = 0.0382, thick = Y.tsubaTop - Y.tsubaBottom, eps = 0.00003;
  const cx = 0.0265, half = 0.0075, w = 0.0035;
  const pts = [];
  const arc = (centerX, centerY, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); pts.push([centerX + w * Math.cos(a), centerY + w * Math.sin(a)]); } };
  const rim = (a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); pts.push([R * Math.cos(a), R * Math.sin(a)]); } };
  const rimEps = Math.asin(eps / R);
  rim(rimEps, Math.PI - rimEps, 72);
  // The slot on the -x side: in by the upper edge of the slit, up the outer side, over the top, down the inner side, under the bottom, up the outer side and out.
  pts.push([-cx - w, eps]);
  arc(-cx, half, Math.PI, 0, 14);
  arc(-cx, -half, 0, -Math.PI, 14);
  pts.push([-cx - w, -eps]);
  rim(Math.PI + rimEps, 2 * Math.PI - rimEps, 72);
  // And on the +x side: in by the lower edge, down the outer side, under the bottom, up the inner side, over the top, down and out.
  pts.push([cx + w, -eps]);
  arc(cx, -half, 0, -Math.PI, 14);
  arc(cx, half, Math.PI, 0, 14);
  pts.push([cx + w, eps]);
  const shape = new GFX.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  const plate = new GFX.ExtrudeGeometry(shape, { depth: thick - 0.0004, bevelEnabled: false, curveSegments: 1 });
  // Lay it flat: its extrusion (z) becomes up (y), and its outline's y becomes z.
  const p = plate.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x, Y.tsubaBottom + 0.0002 + z, -y); }
  plate.computeVertexNormals();
  const torus = (radius, tube, segments = 96) => {
    const g = new GFX.TorusGeometry(radius, tube, 12, segments);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i); q.setXYZ(i, x, z, -y); }
    g.computeVertexNormals();
    return g;
  };
  return { plate, rim: torus(R - 0.0025, 0.0025), ring: torus(0.0205, 0.00075, 72), thick };
}

// ———————————————————————————————————————————————— the grip

/** The ray skin: cream, with a lattice of round nodules, a few large among many small. */
function skinMaps(GFX) {
  if (typeof document === 'undefined') return { map: null, bump: null };
  let cache = mapCache.get(skinMaps);
  if (!cache) mapCache.set(skinMaps, cache = new WeakMap());
  if (cache.has(GFX)) return cache.get(GFX);
  const S = 512, rnd = random(4421);
  const [c, ctx] = paintCanvas(S);
  const [b, bctx] = paintCanvas(S);
  ctx.fillStyle = '#d9d4c4'; ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#3a3a3a'; bctx.fillRect(0, 0, S, S);
  const grain = (cx, cy, r, shade) => {
    for (const [ox, oy] of [[0, 0], [-S, 0], [S, 0], [0, -S], [0, S]]) {
      const x = cx + ox, y = cy + oy;
      if (x < -r || x > S + r || y < -r || y > S + r) continue;
      const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r);
      g.addColorStop(0, `rgba(255,252,242,${shade})`); g.addColorStop(0.75, 'rgba(235,230,214,0.9)'); g.addColorStop(1, 'rgba(160,152,132,0.9)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      const h = bctx.createRadialGradient(x, y, 0, x, y, r);
      h.addColorStop(0, '#ffffff'); h.addColorStop(0.7, '#cfcfcf'); h.addColorStop(1, '#3a3a3a');
      bctx.fillStyle = h; bctx.beginPath(); bctx.arc(x, y, r, 0, Math.PI * 2); bctx.fill();
    }
  };
  // The big nodules in a lattice, the small ones scattered between them.
  const pitch = 64;
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) grain(((col + (row % 2) * 0.5) * pitch) % S + pitch / 2, row * pitch + pitch / 2, 20 + rnd() * 3, 1);
  for (let i = 0; i < 360; i++) grain(rnd() * S, rnd() * S, 4 + rnd() * 5, 0.8);
  return (cache.set(GFX, { map: texture(GFX, c, { wrap: true }), bump: texture(GFX, b, { srgb: false, wrap: true }) }), cache.get(GFX));
}

/**
 * The ito: a flat cord in two courses crossing diagonally over the grip, each going over and under the other as it
 * passes, so the ray skin shows through as diamonds, two columns of them (omote and ura) down its length. It is a
 * grid over the grip's surface lifted by the cord's height wherever a cord lies, cut away where none does.
 */
function itoGeometry(GFX, { from = 0.0205, to = 0.2685, around = 144, along = 470, pitch = 0.0178, width = 0.64, lift = 0.0017 } = {}) {
  const pos = [], idx = [], height = new Float32Array((around + 1) * (along + 1));
  const heightAt = (psi, y) => {
    const columns = 2;
    const uA = columns * psi + y / pitch, uB = columns * psi - y / pitch;
    const k1 = Math.round(uA), k2 = Math.round(uB), dA = Math.abs(uA - k1) / (width / 2), dB = Math.abs(uB - k2) / (width / 2);
    const cap = (d) => (d < 1 ? (1 - d ** 4) ** 0.5 : 0);
    const a = cap(dA), b = cap(dB);
    const aOver = (((k1 - k2) % 4) + 4) % 4 < 2;
    // Where both lie, the one over is lifted by the other's thickness.
    let h;
    if (a > 0 && b > 0) h = aOver ? Math.max(a, 0.45 * b + 0.55 * a) : Math.max(b, 0.45 * a + 0.55 * b);
    else h = Math.max(a, b);
    // The cord tucks under the kashira and the fuchi.
    const edge = Math.min(y - from, to - y);
    return h * lift * smooth(0, 0.004, edge);
  };
  for (let j = 0; j <= along; j++) {
    const y = lerp(from, to, j / along), b = tsukaRadius(y), a = b * TSUKA_RATIO;
    for (let i = 0; i <= around; i++) {
      const psi = i / around, th = Math.PI / 2 - psi * Math.PI * 2;
      const c = Math.cos(th), s = Math.sin(th);
      const nx = c / a, nz = s / b, nl = Math.hypot(nx, nz);
      const h = heightAt(psi, y);
      height[j * (around + 1) + i] = h;
      pos.push(a * c + (nx / nl) * (h + 0.00012), y, b * s + (nz / nl) * (h + 0.00012));
    }
  }
  for (let j = 0; j < along; j++) for (let i = 0; i < around; i++) {
    const a = j * (around + 1) + i, b = a + 1, c = a + around + 1, d = c + 1;
    if (Math.max(height[a], height[b], height[c], height[d]) <= 0) continue;
    idx.push(a, b, c, b, d, c);
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geometry: g, pitch, from };
}

/**
 * A flat accent band round the grip from `y` up `width`, standing a little proud of the cord, and a ring round the
 * kashira's shoulder: the 'banded' handle style's contrast pieces.
 */
function accentBandGeometry(GFX, y, width = 0.007) {
  const r = (v) => tsukaRadius(v) + 0.0023, h = width, e = 0.0008;
  return ovalLathe(GFX, [[r(y) - 0.0006, y], [r(y), y + e], [r(y + h / 2), y + h / 2], [r(y + h), y + h - e], [r(y + h) - 0.0006, y + h]], TSUKA_RATIO, 72);
}
function kashiraRingGeometry(GFX) {
  return ovalLathe(GFX, [[0.0128, 0.0075], [0.0136, 0.0082], [0.0138, 0.0092], [0.0136, 0.0102], [0.0128, 0.0109]], 1.32, 72);
}

/** A menuki: a small ornament in the form of a coiled, tapering creature, an S along its length with a swell at the head, flat on the back. */
const menukiGeometry = (GFX, length = 0.027, around = 20, along = 40) => {
  const positions = [], indices = [];
  for (let j = 0; j <= along; j++) {
    const t = j / along, cx = 0.0034 * Math.sin(2 * Math.PI * t) * (1 - 0.3 * t), cy = (t - 0.5) * length;
    const width = 0.0036 * Math.sin(Math.PI * t) ** 0.55 * (1 + 0.55 * Math.exp(-(((t - 0.2) / 0.1) ** 2)));
    const height = 0.0021 * Math.sin(Math.PI * t) ** 0.5 * (1 + 0.5 * Math.exp(-(((t - 0.2) / 0.1) ** 2)));
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      positions.push(cx + width * Math.cos(a), cy, Math.max(Math.sin(a), -0.35) * height);
    }
  }
  for (let j = 0; j < along; j++) for (let i = 0; i < around; i++) {
    const a = j * (around + 1) + i, b = a + 1, c = a + around + 1, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(positions), 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
};

/**
 * A cloud menuki: overlapping flattened puffs on a flat base, long along the grip (y) with the puffs rising toward +x,
 * bent to lie on the oval grip's face (the face at z = `b`, the grip `TSUKA_RATIO` times as wide in x) and standing
 * `lift` proud of the ray skin, so it sits over the cord. One geometry per puff, all in the mesh's own frame.
 */
function cloudMenukiGeometries(GFX, b, lift = 0.0016, size = 1.4) {
  // [y, x, radius] in meters at size 1: a flat bar for the base and four puffs, the largest off center.
  const puffs = [[-0.009, -0.0012, 0.0046], [-0.0015, 0.0018, 0.0062], [0.0075, 0.0008, 0.0052], [0.0128, -0.0022, 0.0034]]
    .map((v) => v.map((n) => n * size));
  const base = -0.0055 * size, a = b * TSUKA_RATIO;
  const bend = (g, flat) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = Math.max(p.getX(i), base), z = Math.max(p.getZ(i) * flat, 0);
      p.setXYZ(i, x, p.getY(i), b * Math.sqrt(1 - (x / a) ** 2) - b + lift + z);
    }
    g.computeVertexNormals();
    return g;
  };
  const geometries = puffs.map(([y, x, r]) => {
    const g = new GFX.SphereGeometry(r, 28, 18);
    g.translate(x, y, 0);
    return bend(g, 0.42);
  });
  // The base: a long, low pill under the puffs, so the bottom edge is one straight line.
  const bar = new GFX.SphereGeometry(1, 32, 16);
  bar.scale(0.0032 * size, 0.0155 * size, 0.0032 * size);
  bar.translate(base + 0.0022 * size, 0.0012 * size, 0);
  geometries.push(bend(bar, 0.5));
  return geometries;
}

// ———————————————————————————————————————————————— the katana

/**
 * @param {object} GFX The engine's graphics module.
 * @param {object} [options]
 * @param {string} [options.bladeMetal] One of `METALS` (default 'steel').
 * @param {string} [options.hiltMetal] The habaki, seppa, fuchi, kashira and menuki: one of `METALS` (default 'brass').
 * @param {string} [options.guardMetal] The tsuba: one of `TSUBA_FINISHES` (default 'blackened iron').
 * @param {string} [options.gripColor] The ito, a six-digit hex color (default a near black).
 * @param {string} [options.threadColor] The ray skin showing between the ito, a six-digit hex color (default its natural cream).
 * @param {string} [options.handleStyle] 'plain' (default: the cord alone) or 'banded', which adds two flat accent bands (menuki-ate
 *   rings) round the grip, one by the fuchi and one by the kashira, and a ring round the kashira's shoulder.
 * @param {string} [options.accentColor] The color of those bands and ring, and of a cloud menuki, a six-digit hex color (default a light gold).
 * @param {string} [options.menukiStyle] 'creature' (default: a coiled creature in the hilt metal) or 'cloud' (a puffy cloud in the accent color).
 * @param {string} [options.hamon] The temper line, one of `KATANA_HAMON`, or `false` for a plain blade (default 'notare').
 * @param {number} [options.detail] A multiple of the blade's and grip's resolution (default 1).
 */
export function createKatana(GFX, options = {}) {
  if (!GFX?.Group || !GFX?.Mesh || !GFX?.MeshPhysicalMaterial) throw new TypeError('createKatana requires the Madness Engine GFX module');
  let { bladeMetal = 'steel', hiltMetal = 'brass', guardMetal = 'blackened iron', gripColor = '#17181c', threadColor, hamon = 'notare', detail = 1, handleStyle = 'plain', accentColor = '#c9a24a', menukiStyle = 'creature' } = options;
  if (!KATANA_MENUKI_STYLES.includes(menukiStyle)) throw new Error(`no menuki style called ${menukiStyle}; choose ${KATANA_MENUKI_STYLES.join(', ')}`);
  if (!HANDLE_STYLES.includes(handleStyle)) throw new Error(`no handle style called ${handleStyle}; choose ${HANDLE_STYLES.join(', ')}`);
  hex(accentColor, 'accentColor');
  if (!METALS[bladeMetal]) throw new Error(`no metal called ${bladeMetal}`);
  if (!METALS[hiltMetal]) throw new Error(`no metal called ${hiltMetal}`);
  const checkGuard = (name) => { if (!TSUBA_FINISHES[name]) throw new Error(`no tsuba finish called ${name}; choose ${Object.keys(TSUBA_FINISHES).join(', ')}`); };
  checkGuard(guardMetal);
  hex(gripColor, 'gripColor');
  if (threadColor !== undefined) hex(threadColor, 'threadColor');
  const checkHamon = (name) => { if (name !== false && !KATANA_HAMON.includes(name)) throw new Error(`no temper line called ${name}; choose ${KATANA_HAMON.join(', ')} or false`); };
  checkHamon(hamon);
  if (!Number.isFinite(detail) || detail <= 0) throw new RangeError('detail must be a positive number');

  const group = new GFX.Group();
  group.name = 'katana display';
  const hilt = new GFX.Group();
  hilt.name = 'katana fittings and grip';
  group.add(hilt);
  const mesh = (name, geometry, material, parent = hilt) => {
    const m = new GFX.Mesh(geometry, material);
    m.name = name; m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const at = (m, y) => { m.position.y = y; return m; };

  // The blade.
  const bladeMaterial = metalMaterial(GFX, 'blade steel', bladeMetal);
  // A katana is polished by hand to a finish far finer than a forged blade's: the roughness is under half the metal's.
  const polished = (finish) => finish.roughness * 0.45;
  bladeMaterial.roughness = polished(METALS[bladeMetal]);
  const applyHamon = () => { bladeMaterial.map = hamon ? hamonMap(GFX, hamon) : null; bladeMaterial.needsUpdate = true; };
  applyHamon();
  const blade = mesh('shinogi-zukuri blade', bladeGeometry(GFX, Math.max(80, Math.round(260 * detail))), bladeMaterial, group);

  // The fittings.
  const fittingMaterial = metalMaterial(GFX, 'fittings', hiltMetal);
  const tsubaMaterial = (() => { const f = TSUBA_FINISHES[guardMetal]; const m = metalMaterial(GFX, 'tsuba', 'iron'); m.color.set(f.color); m.roughness = f.roughness; return m; })();
  const habaki = at(mesh('habaki', habakiGeometry(GFX), fittingMaterial), Y.habakiBottom);
  const kashira = mesh('kashira', kashiraGeometry(GFX), fittingMaterial);
  const fuchi = at(mesh('fuchi', fuchiGeometry(GFX), fittingMaterial), Y.fuchiBottom);
  const seppa = new GFX.Group();
  seppa.name = 'seppa';
  hilt.add(seppa);
  const seppaGeom = seppaGeometry(GFX);
  at(mesh('seppa below the tsuba', seppaGeom, fittingMaterial, seppa), Y.seppaLow);
  at(mesh('seppa above the tsuba', seppaGeom, fittingMaterial, seppa), Y.seppaHigh);
  const tsubaParts = tsubaGeometries(GFX);
  const tsuba = new GFX.Group();
  tsuba.name = 'tsuba';
  hilt.add(tsuba);
  mesh('tsuba plate', tsubaParts.plate, tsubaMaterial, tsuba);
  at(mesh('tsuba rim', tsubaParts.rim, tsubaMaterial, tsuba), (Y.tsubaBottom + Y.tsubaTop) / 2);
  at(mesh('tsuba ring (above)', tsubaParts.ring, tsubaMaterial, tsuba), Y.tsubaTop - 0.0001);
  at(mesh('tsuba ring (below)', tsubaParts.ring, tsubaMaterial, tsuba), Y.tsubaBottom + 0.0001);

  // The grip: oval, in ray skin; the ito over it; a menuki on each face.
  const skin = skinMaps(GFX);
  const skinMaterial = new GFX.MeshPhysicalMaterial({
    name: 'ray skin', color: threadColor ?? '#ffffff', map: skin.map, bumpMap: skin.bump, bumpScale: 0.6, roughness: 0.55, metalness: 0,
    clearcoat: 0.25, clearcoatRoughness: 0.35, ...(skin.map ? {} : { color: threadColor ?? '#e8e3d3' }),
  });
  const tsukaPoints = [];
  for (let i = 0; i <= 40; i++) { const y = lerp(Y.tsukaBottom, Y.tsukaTop, i / 40); tsukaPoints.push([tsukaRadius(y), y]); }
  const handleGeometry = ovalLathe(GFX, [[0, Y.tsukaBottom], ...tsukaPoints, [0, Y.tsukaTop]], TSUKA_RATIO, Math.max(32, Math.round(96 * detail)));
  const handle = mesh('tsuka (ray skin)', (() => {
    // Turn the pebbles round and along: u is round the oval (a whole number of tiles), v along it.
    const p = handleGeometry.attributes.position, uv = handleGeometry.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, Math.atan2(p.getZ(i), p.getX(i) / TSUKA_RATIO) / (Math.PI * 2) * 4, p.getY(i) / 0.022);
    return handleGeometry;
  })(), skinMaterial);
  const itoMaterial = new GFX.MeshPhysicalMaterial({
    name: 'ito cord', color: gripColor, roughness: 0.86, metalness: 0, sheen: 0.45, sheenColor: new GFX.Color('#ffffff'), sheenRoughness: 0.7,
  });
  const itoParts = itoGeometry(GFX, { around: Math.max(48, Math.round(108 * detail)), along: Math.max(160, Math.round(360 * detail)) });
  const ito = mesh('tsuka-ito', itoParts.geometry, itoMaterial);
  // The menuki sit in the diamond that is half a pitch above a crossing (the crossings are at multiples of the pitch), one per face.
  const menukiY = Math.round(0.13 / itoParts.pitch) * itoParts.pitch + itoParts.pitch / 2;
  const menuki = new GFX.Group();
  menuki.name = 'menuki';
  hilt.add(menuki);
  // The accent color's material: the banded handle's bands and ring, and a cloud menuki.
  const accentMaterial = new GFX.MeshPhysicalMaterial({ name: 'accent bands', color: accentColor, roughness: 0.5, metalness: 0.2 });
  if (menukiStyle === 'cloud') {
    const b = tsukaRadius(menukiY);
    const parts = cloudMenukiGeometries(GFX, b);
    for (const [face, name] of [[1, 'omote'], [-1, 'ura']]) {
      // One group per face; the ura's turned end over end, so its puffs still rise the same way.
      const cloud = new GFX.Group();
      cloud.name = `menuki (${name}, cloud)`;
      cloud.position.set(0, menukiY, 0);
      if (face < 0) cloud.rotation.x = Math.PI;
      menuki.add(cloud);
      parts.forEach((g, i) => { mesh(`cloud puff ${i + 1}`, g, accentMaterial, cloud).position.z = b; });
    }
  } else {
    const menukiGeom = menukiGeometry(GFX);
    for (const [face, name] of [[1, 'omote'], [-1, 'ura']]) {
      const m = mesh(`menuki (${name})`, menukiGeom, fittingMaterial, menuki);
      const b = tsukaRadius(menukiY);
      m.position.set(0, menukiY, face * (b + 0.0004));
      if (face < 0) m.rotation.y = Math.PI;
      m.rotation.z = face * 0.35;
    }
  }

  // The banded handle: two flat bands over the cord, one low by the kashira and one high by the fuchi, and a ring on the kashira.
  const accents = new GFX.Group();
  accents.name = 'handle accents';
  hilt.add(accents);
  if (handleStyle === 'banded') {
    mesh('accent band (low)', accentBandGeometry(GFX, 0.05), accentMaterial, accents);
    mesh('accent band (high)', accentBandGeometry(GFX, 0.238), accentMaterial, accents);
    mesh('kashira ring', kashiraRingGeometry(GFX), accentMaterial, accents);
  }

  // Where the hands take it: the right by the tsuba, the left at the kashira.
  const gripBounds = Object.freeze({ bottom: 0.03, top: 0.276 });
  const handleBounds = Object.freeze({ bottom: Y.tsukaBottom, top: Y.tsukaTop, length: Y.tsukaTop - Y.tsukaBottom });
  const reach = reachOf({ overallLength: OVERALL, gripLength: KATANA_DIMENSIONS.gripLength });
  const handling = handlingOf({ hands: HANDS.TWO, reach });
  const mm = (m) => `${(m * 1000).toFixed(0)} mm`;

  const api = {
    group, blade, hilt, habaki, tsuba, guard: tsuba, seppa, fuchi, kashira, handle, ito, menuki, accents,
    gripBounds, handleBounds, guardY: (Y.tsubaBottom + Y.tsubaTop) / 2,
    /** Where the point of the blade is, in the katana's own frame: well off the axis of the grip, as the blade leans toward its back. */
    bladeTip: Object.freeze([LINE[LINE.length - 1][0], OVERALL, 0]),
    /** The left hand takes the grip this far (meters) below the right: a hand's breadth and a little, the length of the grip. */
    secondGrip: 0.17,
    handling,
    dimensions: Object.freeze({ ...KATANA_DIMENSIONS, overallLength: OVERALL, reach }),
    get info() {
      return {
        'Weapon length': `${OVERALL.toFixed(3)} m`,
        ...handlingInfo(handling, reach),
        'Blade length': `${NAGASA.toFixed(3)} m (nagasa, 2.3 shaku)`,
        'Blade width': `${(MOTOHABA * 1000).toFixed(1)} mm at the habaki, ${(SAKIHABA * 1000).toFixed(1)} mm at the yokote`,
        'Blade thickness': `${(MOTOKASANE * 1000).toFixed(1)} mm at the habaki`,
        'Curve': `${mm(SORI)} (sori)`,
        'Temper line': hamon || 'none',
        'Grip length': mm(KATANA_DIMENSIONS.gripLength),
        'Guard': `${mm(KATANA_DIMENSIONS.guardSpan)} tsuba, ${guardMetal}`,
        'Scale': '1 world unit = 1 meter',
      };
    },
    get bladeMetal() { return bladeMetal; },
    get hiltMetal() { return hiltMetal; },
    get guardMetal() { return guardMetal; },
    get gripColor() { return gripColor; },
    get threadColor() { return threadColor ?? '#e8e3d3'; },
    get hamon() { return hamon; },
    get handleStyle() { return handleStyle; },
    get accentColor() { return accentColor; },
    get menukiStyle() { return menukiStyle; },
    /** The color of the accent bands (they exist only in the 'banded' handle style). */
    setAccentColor(color) {
      hex(color, 'accentColor');
      accentMaterial.color.set(color);
      accentColor = color;
      return api;
    },
    setBladeMetal(name) {
      const f = METALS[name];
      if (!f) throw new Error(`no metal called ${name}`);
      bladeMaterial.color.set(f.color); bladeMaterial.roughness = polished(f);
      bladeMetal = name;
      return api;
    },
    setHiltMetal(name) {
      const f = METALS[name];
      if (!f) throw new Error(`no metal called ${name}`);
      fittingMaterial.color.set(f.color); fittingMaterial.roughness = f.roughness;
      hiltMetal = name;
      return api;
    },
    setGuardMetal(name) {
      checkGuard(name);
      const f = TSUBA_FINISHES[name];
      tsubaMaterial.color.set(f.color); tsubaMaterial.roughness = f.roughness;
      tsubaMaterial.metalness = name === 'blackened iron' ? 0.7 : 1;
      guardMetal = name;
      return api;
    },
    /** The ito's color. */
    setGripColor(color) {
      hex(color, 'gripColor');
      itoMaterial.color.set(color);
      gripColor = color;
      return api;
    },
    /** The ray skin's color: what shows between the ito. */
    setThreadColor(color) {
      hex(color, 'threadColor');
      skinMaterial.color.set(skin.map ? shadeHex(color, 1) : color);
      threadColor = color;
      return api;
    },
    /** The temper line: one of `KATANA_HAMON`, or false for none. */
    setHamon(name) {
      checkHamon(name);
      hamon = name;
      applyHamon();
      return api;
    },
    dispose() {
      group.traverse((o) => o.geometry?.dispose?.());
      for (const m of [bladeMaterial, fittingMaterial, tsubaMaterial, skinMaterial, itoMaterial, accentMaterial]) { m.dispose?.(); }
    },
  };
  return api;
}
