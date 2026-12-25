import { hairDetail } from './hair.js';

/** What a base64 string holds, as bytes. */
export function bytes(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const binary = atob(text), result = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i);
  return result;
}

/** The pose and geometry also work in a headless simulation, which has no images to decode. */
const headless = () => typeof Image === 'undefined' || typeof document === 'undefined';

function canvasOf(image, width = image.width, height = image.height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, width, height);
  return { canvas, ctx };
}

/** A packed picture (webp or avif), no more than `most` pixels across. */
async function decode(encoded, most = Infinity) {
  const image = new Image();
  image.src = `data:image/${encoded.startsWith('UklG') ? 'webp' : 'avif'};base64,${encoded}`;
  await image.decode();
  const k = most / Math.max(image.width, image.height);
  return k < 1 ? canvasOf(image, Math.round(image.width * k), Math.round(image.height * k)).canvas : image;
}

function textureOf(GFX, image, color) {
  const map = new GFX.Texture(image);
  if (color) map.colorSpace = GFX.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

/** One of the figure's pictures as a texture: `color` for what is seen as it is; `hair` for a groom's cards, made neutral to be dyed. */
export async function picture(GFX, encoded, { color = false, hair = false, most } = {}) {
  if (headless()) return null;
  let image = await decode(encoded, most);
  if (hair) {
    const { canvas, ctx } = canvasOf(image);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    hairDetail(pixels.data);
    ctx.putImageData(pixels, 0, 0);
    image = canvas;
  }
  return textureOf(GFX, image, color);
}

/** The tone is packed with this much of its range below 1, the rest kept for what is lighter than its dye. */
const TONE = 0.8;

/**
 * Dyes an atlas: `mask` (RGBA) has how much of each texel is the first, second and third color of the `palette`
 * ([r, g, b], 0 to 255), and what is left is the last; `tone` how light or dark it is worn. Rows are turned over, as a
 * picture has its top first and a DataTexture its bottom.
 */
export function dye(mask, tone, palette, out, width) {
  const row = 4 * width, rows = out.length / row, last = palette[palette.length - 1];
  const [a, b, c] = [0, 1, 2].map((i) => palette[i] ?? last);
  for (let y = 0; y < rows; y++) {
    let i = y * row, o = (rows - 1 - y) * row;
    for (let x = 0; x < width; x++, i += 4, o += 4) {
      const u = mask[i], v = mask[i + 1], w = mask[i + 2], rest = Math.max(0, 255 - u - v - w);
      const k = tone[i] / (255 * 255 * TONE);
      for (let n = 0; n < 3; n++) out[o + n] = Math.min(255, (a[n] * u + b[n] * v + c[n] * w + last[n] * rest) * k + 0.5);
      out[o + 3] = 255;
    }
  }
  return out;
}

export const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };

/**
 * What a set of pieces is made of: one color map, painted in the design's colors, and the normal map and the occlusion,
 * roughness and metalness baked from their sculpt. A pattern but the first is laid over the first where it differs.
 */
export function createAtlas(GFX, { swatches, patterns }, most) {
  const names = Object.keys(patterns), first = names[0];
  const map = new GFX.DataTexture(new Uint8Array(4).fill(255), 1, 1);
  map.colorSpace = GFX.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  map.anisotropy = 8;
  const relief = headless() ? {} : { normal: textureOf(GFX, null, false), orm: textureOf(GFX, null, false) };
  const kept = new Map(), base = {};
  let wanted, shown, gone = false;

  function show(texture, image) {
    texture.image = image;
    texture.needsUpdate = true;
  }

  async function read(pattern) {
    const { mask, tone, normal, orm } = patterns[pattern];
    const [m, t, ...over] = await Promise.all([decode(mask, most), decode(tone, most), decode(normal, most), decode(orm, most)]);
    const pixels = (image) => { const { canvas, ctx } = canvasOf(image); return ctx.getImageData(0, 0, canvas.width, canvas.height).data; };
    return { width: m.width, height: m.height, mask: pixels(m), tone: pixels(t), normal: over[0], orm: over[1] };
  }

  function lay({ pattern, palette }, art) {
    if (map.image.width !== art.width) map.image = { data: new Uint8Array(4 * art.width * art.height), width: art.width, height: art.height };
    dye(art.mask, art.tone, palette, map.image.data, art.width);
    map.needsUpdate = true;
    if (shown === pattern) return;
    shown = pattern;
    for (const kind of ['normal', 'orm']) {
      if (pattern === first) show(relief[kind], base[kind]);
      else {
        const { canvas, ctx } = canvasOf(base[kind]);
        ctx.drawImage(art[kind], 0, 0, canvas.width, canvas.height);
        show(relief[kind], canvas);
      }
    }
  }

  const atlas = {
    map, normal: relief.normal ?? null, orm: relief.orm ?? null, swatches, patterns: names,
    /** Resolves once what was last asked for is on it. */
    ready: Promise.resolve(),
    paint(colors, pattern = first) {
      const palette = swatches.map((name) => rgb(colors[name]));
      wanted = { pattern, palette };
      if (headless()) {
        map.image.data.set([...palette[0], 255]);
        map.needsUpdate = true;
        return;
      }
      const art = kept.get(pattern);
      if (art && !(art instanceof Promise)) { lay(wanted, art); return; }
      const asked = wanted;
      atlas.ready = (async () => {
        for (const name of [first, pattern]) {
          if (!kept.has(name)) kept.set(name, read(name));
          const got = await kept.get(name);
          kept.set(name, got);
          if (name === first) Object.assign(base, { normal: got.normal, orm: got.orm });
        }
        // Another pattern or color may have been asked for since.
        if (!gone && (asked === wanted || wanted.pattern === pattern)) lay(wanted, kept.get(pattern));
      })();
    },
    dispose() {
      gone = true;
      map.dispose();
      relief.normal?.dispose();
      relief.orm?.dispose();
    },
  };
  return atlas;
}
