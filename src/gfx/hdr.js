import { DataTexture, RepeatWrapping } from './core.js';

/**
 * Pictures with the whole range of light in them, for the sky and what shiny things reflect: { width, height, data }, linear RGBA floats, the bottom row first. They
 * come out of a `.hdr` file here, or are worked out (atmosphere.js).
 *
 *     stage.setRoom(await loadHDR('studio.hdr'));
 */

const word = new Float32Array(1), bits = new Uint32Array(word.buffer);
/** A number as a 16-bit float. What is too big is the biggest there is, and what is no number is 0. */
export function half(v) {
  if (Number.isNaN(v)) return 0;
  word[0] = Math.max(-65504, Math.min(65504, v)); const x = bits[0], sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 112, m = x & 0x7fffff;
  if (e <= 0) { if (e < -10) return sign; const k = m | 0x800000, s = 14 - e; return sign | ((k + (1 << (s - 1))) >> s); }
  return sign | Math.min(0x7bff, ((e << 10) | (m >> 13)) + ((m >> 12) & 1));
}
export const halves = (data) => { const out = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) out[i] = half(data[i]); return out; };

/** A `.hdr` (Radiance RGBE) file's bytes as a picture. */
export function parseHDR(buffer) {
  const bytes = new Uint8Array(buffer); let at = 0; const line = () => { let s = ''; while (at < bytes.length && bytes[at] !== 10) s += String.fromCharCode(bytes[at++]); at++; return s.trim(); };
  if (!/^#\?/.test(line())) throw new Error('hdr: not a Radiance picture');
  let exposure = 1;
  for (let s = line(); s !== ''; s = line()) { const m = /^EXPOSURE=\s*([\d.eE+-]+)/.exec(s); if (m) exposure *= +m[1]; if (/^FORMAT=/.test(s) && !/32-bit_rle_rgbe/.test(s)) throw new Error(`hdr: cannot read ${s}`); if (at >= bytes.length) throw new Error('hdr: it ends before it begins'); }
  const size = /^([+-])Y (\d+) \+X (\d+)$/.exec(line()); if (!size) throw new Error('hdr: its rows run a way that is not read');
  const height = +size[2], width = +size[3], down = size[1] === '-', data = new Float32Array(width * height * 4), row = new Uint8Array(width * 4);
  for (let y = 0; y < height; y++) {
    if (width >= 8 && width < 32768 && bytes[at] === 2 && bytes[at + 1] === 2 && ((bytes[at + 2] << 8) | bytes[at + 3]) === width) {
      at += 4;
      for (let c = 0; c < 4; c++) for (let x = 0; x < width;) {
        const n = bytes[at++]; if (n === undefined) throw new Error('hdr: it is cut short');
        if (n > 128) { const v = bytes[at++]; for (let k = n - 128; k > 0; k--) row[x++ * 4 + c] = v; } else { if (n === 0) throw new Error('hdr: it is damaged'); for (let k = n; k > 0; k--) row[x++ * 4 + c] = bytes[at++]; }
      }
    } else { if (at + width * 4 > bytes.length) throw new Error('hdr: it is cut short'); row.set(bytes.subarray(at, at + width * 4)); at += width * 4; }
    const to = (down ? height - 1 - y : y) * width * 4;
    for (let x = 0; x < width; x++) { const e = row[x * 4 + 3], k = e ? 2 ** (e - 136) / exposure : 0; for (let c = 0; c < 3; c++) data[to + x * 4 + c] = row[x * 4 + c] * k; data[to + x * 4 + 3] = 1; }
  }
  return { width, height, data };
}

export async function loadHDR(url) {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`hdr: ${url}: ${answer.status}`);
  return parseHDR(await answer.arrayBuffer());
}

/** A picture as a texture in 16-bit floats, going round from side to side. */
export function hdrTexture({ width, height, data }) {
  const texture = new DataTexture(data instanceof Uint16Array ? data : halves(data), width, height, 'rgba16float');
  texture.wrapS = RepeatWrapping; texture.needsUpdate = true; return texture;
}

/** Which way a place in the picture lies: `u` across, `v` up, 0 to 1. */
export const directionAt = (u, v) => { const a = (u - 0.5) * 2 * Math.PI, b = (v - 0.5) * Math.PI; return [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)]; };

/**
 * Takes the sun out of a picture: { direction, color, picture }. A sun in what is reflected casts no shadow and makes sparks of every rough thing, so what is brighter
 * than `most` is cut to it, and what was cut comes back as a light: `direction` the way to it, `color` its color and strength together (null for a sky without one).
 */
export function splitSun({ width, height, data }, { most = 24 } = {}) {
  const out = Float32Array.from(data), sum = [0, 0, 0], way = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height, area = ((2 * Math.PI) / width) * (Math.PI / height) * Math.cos((v - 0.5) * Math.PI);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, top = Math.max(data[i], data[i + 1], data[i + 2]); if (!(top > most)) continue;
      const k = most / top, d = directionAt((x + 0.5) / width, v); let lum = 0;
      for (let c = 0; c < 3; c++) { const cut = data[i + c] * (1 - k) * area; sum[c] += cut; lum += cut; out[i + c] = data[i + c] * k; }
      for (let c = 0; c < 3; c++) way[c] += d[c] * lum;
    }
  }
  const n = Math.hypot(...way);
  return { direction: n > 0 ? way.map((v) => v / n) : null, color: n > 0 ? sum : null, picture: { width, height, data: out } };
}
