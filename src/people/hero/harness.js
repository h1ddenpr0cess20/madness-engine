// Project the fitted Blender pattern onto the UV islands once in the rest pose.
// The gilded edges stay continuous across individual triangles as the rig moves.
const names = ['mail', 'plate', 'trim', 'leather', 'cloth'];
const patterns = new WeakMap();
const { abs, min, max, cos, sin, hypot, atan2 } = Math;
const mod = (n, d) => n - d * Math.floor(n / d);
export const HARNESSES = ['cairn', 'rime', 'sundial', 'rook'];
function stamp(x, y, z, female, house) {
  const left = x > 0;
  const cairn = house === 'cairn',
    ice = house === 'rime',
    sun = house === 'sundial';
  x = abs(x);
  if (female) {
    y *= 1.087;
    x *= 1.09;
    z -= 0.016;
  }
  let k = 0,
    seam = 0.09,
    relief = 0;
  // The harness is mapped in metres, before a limb bends. House-specific
  // devices sit on a surcoat, quilted velvet, scales, or blackened plate.
  const wing = x > 0.207 && y > 0.7;
  const stud = (at, period, size = 0.005) => hypot(mod(x + 0.5 * period, period) - 0.5 * period, y - at) < size;
  const bands = (v, step) => min(mod(v, step), step - mod(v, step));
  if (wing) {
    const t = y - 0.36 * (x - 0.22);
    if (t > 1.323) {
      const w = ice ? 0.048 : sun ? 0.061 : 0.074;
      seam = mod(t - 1.32 + 0.008 * cos(z * 31), w);
      const edge = seam < 0.007 || abs(seam - 0.013) < 0.0012;
      const pin = hypot(bands(z, 0.036), seam - 0.023) < 0.0038;
      k = pin || edge ? 2 : (cairn && !left) || ice || (sun && left) ? 4 : 1;
      relief = pin ? 1.9 : 1 - seam / w;
    } else if (t > 1 && t < 1.16) {
      seam = min(t - 1, 1.16 - t);
      k = seam < 0.009 || abs(seam - 0.015) < 0.0015 ? 2 : sun || ice ? 3 : 1;
    } else if (t < 1) k = 3;
  } else if (y > 1.535 + 0.31 * x) {
    k = 4;
    relief = 0.15 * sin(y * 210 + x * 16);
  } else if (y > 1.264 - 0.5 * x) {
    const v = y - 1.411;
    const r = hypot(x, v),
      a = atan2(x, v);
    seam = min(1.535 + 0.31 * x - y, y - 1.264 + 0.5 * x);
    if (cairn) {
      // Four white grave markers beneath a broken arch, on a split
      // oxblood and coal field. Two leather straps run up to the collar.
      const arch = abs(r - 0.092) < 0.004 && v > -0.014 && x > 0.007;
      const tomb =
        (abs(x - 0.019) < 0.012 && v < 0.041 && v > -0.04) || (abs(x - 0.054) < 0.011 && v < 0.021 && v > -0.04);
      const bar = (v < -0.046 && v > -0.054 && x < 0.079) || (v < -0.059 && v > -0.064 && x < 0.091);
      const notch =
        abs(v - 0.011) < 0.005 ||
        ((abs(x - 0.019) < 0.0035 || abs(x - 0.054) < 0.0035) && v < 0.022 && v > -0.017);
      const strap = abs(x - 0.146 - 0.145 * v);
      const rivet = hypot(strap, bands(v, 0.053)) < 0.005;
      k = left ? 4 : 1;
      if (x < 0.003 || abs(x - 0.009) < 0.0014) k = 3;
      if (strap < 0.021) k = rivet || abs(strap - 0.016) < 0.0015 ? 2 : 3;
      if (z > 0.08 && (arch || bar || (tomb && !notch))) k = 2;
      relief = k === 2 ? 0.98 : k === 3 ? 0.54 : 0.06 * cos(314 * x);
    } else if (ice) {
      // Stacked silver flight feathers with a blue enamel lozenge.
      const feather = mod(v - 0.62 * x, 0.044);
      k = x < 0.041 && abs(v) + 1.62 * x < 0.095 ? 4 : feather < 0.005 ? 2 : 1;
      if (abs(abs(v) + 1.62 * x - 0.095) < 0.006 || abs(abs(v) + 1.62 * x - 0.113) < 0.0018) k = 2;
      if (x > 0.123 && v < 0.063) k = 4;
      relief = k === 2 ? 1 : 1 - feather / 0.044;
    } else if (sun) {
      const scallop = mod(v + 0.009 * cos(221 * x + Math.PI * Math.floor(v / 0.032)), 0.032);
      const ray = r < 0.033 + 0.044 * Math.pow(0.5 + 0.5 * cos(16 * a), 3) * (0.76 + 0.24 * cos(8 * a));
      const solar = z > 0.08 && (ray || abs(r - 0.081) < 0.003 || abs(r - 0.088) < 0.0016);
      k = solar ? 2 : r < 0.09 ? 4 : scallop < 0.003 ? 2 : 1;
      relief = solar ? 0.85 : 1 - scallop / 0.032;
    } else {
      // A tower with a pointed doorway on a field of chevrons.
      const gate = x < 0.017 && v < -0.011 - x * 0.9;
      const stone = x < 0.05 && v < 0.034 && v > -0.068 && !gate && mod(v + 0.061, 0.025) > 0.002;
      const battlement = x < 0.068 && v > 0.033 && v < 0.071 && (v < 0.048 || mod(x + 0.014, 0.045) < 0.023);
      k = abs(x - 0.113) < 0.005 || abs(x - 0.122) < 0.002 ? 2 : x > 0.12 ? 4 : 1;
      if (z > 0.06 && (battlement || stone || (x < 0.071 && abs(v + 0.071) < 0.005))) k = 2;
      relief = k === 2 ? 1 : 0.23 * cos(188 * (v + 0.65 * x));
    }
    if (seam < 0.009 || abs(seam - 0.015) < 0.0018 || stud(1.51 + 0.31 * x, 0.035)) k = 2;
  } else if (y > 1.128) {
    seam = mod(y + 0.23 * x, 0.051);
    k = seam < 0.007 ? 2 : 1;
    relief = 1 - seam / 0.051;
  } else if (y > 1.043) {
    seam = min(1.128 - y, y - 1.043);
    k = seam < 0.007 || (z > 0.065 && x < 0.049 && (x > 0.037 || seam < 0.021)) ? 2 : 3;
  } else if (y > 0.808) {
    if (z > 0.048 && x < 0.075) k = x > 0.068 ? 2 : 4;
    else {
      seam = mod(y + 0.055 * cos(21 * x), 0.078);
      k = seam < 0.008 ? 2 : 1;
      relief = 1 - seam / 0.078;
    }
  } else if (y > 0.655) k = 3;
  else if (y > 0.19 && z > -0.015) {
    seam = min(abs(y - 0.506), abs(y - 0.623), y - 0.19);
    k = seam < 0.009 ? 2 : 1;
  } else if (y < 0.35) k = 3;
  const grain = sin(y * 1245) * sin(x * 1019 + z * 1237);
  const scale = k === 0 ? 0.62 + 0.29 * grain : k === 4 ? 0.85 + grain * 0.13 : 0.89 + 0.06 * relief;
  const groove = seam < 0.003 ? 0.43 : seam < 0.006 ? 0.78 : 1;
  return [k, scale * groove, 0.37 + 0.22 * relief + grain * 0.04 + (k === 2 ? 0.22 : 0) - 0.34 * (1 - groove)];
}
function pattern(figure, geom, rest, n, house) {
  const key = figure + n + house;
  if (!patterns.has(geom)) patterns.set(geom, new Map());
  const memo = patterns.get(geom);
  if (memo.has(key)) return memo.get(key);
  const texels = new Uint8Array(n * n * 3),
    uv = geom.attributes.uv.array,
    I = geom.index.array;
  let seed = 573;
  for (let j = 0; j < I.length; j += 3) {
    const a = I[j],
      b = I[j + 1],
      c = I[j + 2];
    const x = uv[a * 2] * n - 0.5,
      y = uv[a * 2 + 1] * n - 0.5,
      u = uv[b * 2] * n - 0.5,
      v = uv[b * 2 + 1] * n - 0.5,
      s = uv[c * 2] * n - 0.5,
      t = uv[c * 2 + 1] * n - 0.5;
    const det = (v - t) * (x - s) + (s - u) * (y - t);
    if (abs(det) < 1e-7) continue;
    const right = min(n - 1, Math.ceil(max(x, u, s)) + 2),
      top = min(n - 1, Math.ceil(max(y, v, t)) + 2);
    for (let py = max(0, Math.floor(min(y, v, t)) - 2); py <= top; py++)
      for (let px = max(0, Math.floor(min(x, u, s)) - 2); px <= right; px++) {
        const idx = 3 * (py * n + px);
        let A = ((v - t) * (px - s) + (s - u) * (py - t)) / det,
          B = ((t - y) * (px - s) + (x - s) * (py - t)) / det,
          C = 1 - A - B;
        if (min(A, B, C) < 0) {
          if (texels[idx + 1]) continue;
          A = max(0, A);
          B = max(0, B);
          C = max(0, C);
          const sum = A + B + C;
          A /= sum;
          B /= sum;
          C /= sum;
        }
        const point = (d) => rest[a * 3 + d] * A + rest[b * 3 + d] * B + rest[c * 3 + d] * C;
        const [k, shade, h] = stamp(point(0), point(1), point(2), figure === 'female', house);
        const noise = ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5) * 19;
        texels[idx] = k;
        texels[idx + 1] = min(255, shade * 251 + noise);
        texels[idx + 2] = max(0, min(255, h * 249 + noise));
      }
  }
  memo.set(key, texels);
  return texels;
}
export function harnessMaps(G, figure, geom, rest, colors, size) {
  const n = size >= 2048 ? 2048 : 1024;
  const house = colors.house ?? 'sundial';
  if (!HARNESSES.includes(house)) throw new RangeError('Unknown harness ' + house);
  const texels = pattern(figure, geom, rest, n, house),
    rgb = new Uint8Array(n * n * 4),
    surface = rgb.slice(),
    height = rgb.slice();
  const palette = names.map((k) => new G.Color(colors[k]).getHex());
  for (let i = 0, j = 0; i < rgb.length; i += 4, j += 3) {
    const k = texels[j],
      color = palette[k],
      f = texels[j + 1] / 255;
    rgb[i] = (color >> 16) * f;
    rgb[i + 1] = ((color >> 8) & 255) * f;
    rgb[i + 2] = (color & 255) * f;
    surface[i] = 255;
    surface[i + 1] = [163, 127, 89, 168, 213][k];
    surface[i + 2] = [135, 202, 212, 0, 0][k];
    height[i] = texels[j + 2];
    rgb[i + 3] = surface[i + 3] = height[i + 3] = 255;
  }
  function map(bytes, srgb = false) {
    const t = new G.DataTexture(bytes, n, n);
    if (srgb) t.colorSpace = G.SRGBColorSpace;
    t.minFilter = G.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  return { map: map(rgb, true), ormMap: map(surface), bumpMap: map(height) };
}
