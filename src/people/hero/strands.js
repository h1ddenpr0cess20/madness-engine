/**
 * What the cuts grown on the hero (hero/cuts.js) are painted with: strands, a rope's lay and coils on one sheet, side by
 * side, their gaps left clear; and the stubble and shadow of hair on the scalp under them. All of it is made here, in
 * grays: the hair's color goes over it.
 */

/** A small seeded generator, so that a cut comes out the same every time. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WIDE = 128, TALL = 1024, CLUMPS = 6;
/** The columns of the sheet: clumps of straight strands, a column with no gaps in it, and coils. */
export const COLUMNS = Object.freeze({ clumps: CLUMPS, solid: CLUMPS, coils: CLUMPS + 1, count: CLUMPS + 2 });
/** Where on the sheet a column is, `u` across it from 0 to 1. */
export const across = (column, u) => (column + 0.03 + 0.94 * u) / COLUMNS.count;

let sheet = null;
function texels() {
  if (sheet) return sheet;
  const width = WIDE * COLUMNS.count, height = TALL, light = new Float32Array(width * height), cover = new Float32Array(width * height), rnd = random(71);
  /** A dab of a strand: `r` px wide, at `x` in `column`. The latest lies over the rest. */
  const dab = (column, x, y, r, shade) => {
    if (y < 0 || y >= height) return;
    const from = Math.max(0, Math.floor(x - r - 1)), to = Math.min(WIDE - 1, Math.ceil(x + r + 1));
    for (let i = from; i <= to; i++) {
      const a = Math.min(1, Math.max(0, r + 0.5 - Math.abs(i - x))), k = y * width + column * WIDE + i;
      if (a <= 0) continue;
      // Round: darker toward its sides.
      const s = shade * (1 - 0.35 * Math.min(1, Math.abs(i - x) / (r + 0.5)) ** 2);
      light[k] += (s - light[k]) * a;
      cover[k] = Math.max(cover[k], a);
    }
  };
  for (let c = 0; c < CLUMPS; c++) {
    // A clump thins out to its tip, where its strands draw together: the first are thick with hair, the last are wisps.
    const many = [64, 56, 48, 38, 24, 12][c], spread = [0.46, 0.46, 0.45, 0.44, 0.44, 0.4][c];
    for (let n = 0; n < many; n++) {
      const x0 = (rnd() + rnd() - 1) * spread * 0.6 + (rnd() - 0.5) * spread, ends = 1 - (0.02 + 0.3 * rnd() ** 2 + 0.25 * Math.abs(x0)), begins = 0.05 * rnd() * rnd(), draw = 0.25 + 0.3 * rnd(), phase = rnd() * 6.28, sway = 0.012 + 0.03 * rnd(), shade = 0.3 + 0.7 * rnd(), r = 0.7 + 1.5 * rnd() ** 2;
      for (let y = Math.floor(begins * height); y < ends * height; y++) {
        const t = y / height, x = x0 * (1 - draw * t * t) + sway * Math.sin(phase + t * (5 + 3 * sway * 30)) * t;
        dab(c, (0.5 + x) * WIDE, y, r * Math.min(1, (ends - t) * 14), shade * (0.82 + 0.18 * Math.min(1, t * 6)));
      }
    }
  }
  // No gaps: a lock with others behind it, to go round a braid or a loc.
  for (let y = 0; y < height; y++) for (let i = 0; i < WIDE; i++) { const k = y * width + COLUMNS.solid * WIDE + i; light[k] = 0.42; cover[k] = 1; }
  for (let n = 0; n < 130; n++) {
    // (It comes round to itself, across and along.)
    const x0 = rnd() * WIDE, phase = rnd() * 6.28, sway = 1 + 4 * rnd(), turns = 1 + Math.floor(rnd() * 3), shade = 0.5 + 0.5 * rnd(), r = 0.6 + 0.8 * rnd();
    for (let y = 0; y < height; y++) { const x = x0 + sway * Math.sin(phase + turns * 6.2832 * y / height); dab(COLUMNS.solid, ((x % WIDE) + WIDE) % WIDE, y, r, shade); }
  }
  // Coils: each strand a spring seen from the side, a few millimeters across.
  for (let n = 0; n < 46; n++) {
    const x0 = 0.5 + (rnd() + rnd() - 1) * 0.36, from = rnd() * 0.3, to = 1 - 0.35 * rnd() ** 2, wide = 0.045 + 0.07 * rnd(), turns = 11 + 9 * rnd(), phase = rnd() * 6.28, lean = (rnd() - 0.5) * 0.24, shade = 0.5 + 0.5 * rnd(), steps = 2600;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, a = phase + turns * 6.2832 * t, y = from + (to - from) * t + 0.018 * Math.cos(a), x = x0 + lean * t + wide * Math.sin(a) * (1 - 0.4 * t);
      if (x > 0.03 && x < 0.97) dab(COLUMNS.coils, x * WIDE, Math.round(y * height), 0.95, shade * (0.72 + 0.28 * Math.cos(a)));
    }
  }
  const data = new Uint8Array(4 * width * height);
  for (let c = 0; c < COLUMNS.count; c++) {
    let total = 0, weight = 0;
    for (let y = 0; y < height; y++) for (let i = 0; i < WIDE; i++) { const k = y * width + c * WIDE + i; total += light[k] * cover[k]; weight += cover[k]; }
    const mean = total / weight;
    // (As the hero's own hair is: about 214 on the whole, and what is clear no darker than what is not, so that no edge is dark.)
    for (let y = 0; y < height; y++) for (let i = 0; i < WIDE; i++) {
      const k = y * width + c * WIDE + i, v = Math.max(60, Math.min(255, 205 + 120 * ((cover[k] > 0 ? light[k] : mean) / mean - 1)));
      data[4 * k] = data[4 * k + 1] = data[4 * k + 2] = v; data[4 * k + 3] = 255 * cover[k];
    }
  }
  return (sheet = { data, width, height });
}

const sheets = new WeakMap();
/** The sheet for `GFX`, made once: the strands run up it, from their roots at 0. */
export function strandTexture(GFX) {
  if (!sheets.has(GFX)) { const { data, width, height } = texels(); sheets.set(GFX, textureOf(GFX, data, width, height)); }
  return sheets.get(GFX);
}

export function textureOf(GFX, data, width, height) {
  const map = new GFX.DataTexture(data, width, height);
  map.colorSpace = GFX.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  map.magFilter = GFX.LinearFilter;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}
