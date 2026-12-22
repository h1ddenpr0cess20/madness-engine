import { fractal, pixels, random, texture } from '../textures/painters.js';
import { smooth } from './shape.js';

/** Colors by name, most of them the custom colors of the early sixties, and the finish each is sprayed in. */
export const COLORS = Object.freeze(Object.fromEntries(Object.entries({
  'Claude terracotta': ['#c9603f', 'solid'], 'Olympic white': ['#efe6cc', 'solid'], black: ['#0b0b0c', 'solid'], 'fiesta red': ['#c8321f', 'solid'],
  'Dakota red': ['#9c1119', 'solid'], 'sonic blue': ['#a9ccd3', 'solid'], 'Daphne blue': ['#77b3cc', 'solid'], 'surf green': ['#a5d3bb', 'solid'],
  'seafoam green': ['#7fb693', 'solid'], 'shell pink': ['#eeb6a4', 'solid'], 'graffiti yellow': ['#ecc92f', 'solid'],
  'candy apple red': ['#a80c12', 'metallic'], 'Lake Placid blue': ['#1c5a93', 'metallic'], 'shoreline gold': ['#b39a63', 'metallic'],
  'burgundy mist': ['#6d3a42', 'metallic'], 'Inca silver': ['#a7abab', 'metallic'], 'Sherwood green': ['#1f4a3a', 'metallic'],
}).map(([name, [hex, finish]]) => [name, Object.freeze({ hex, finish })])));

/**
 * How the body is finished. `solid` and `metallic` hide the wood under a color, `transparent` stains it with one, `natural`
 * leaves it clear, and the bursts shade it from an amber middle (`burst` gives their colors, from the middle out).
 */
export const FINISHES = Object.freeze(['solid', 'metallic', 'transparent', 'natural', 'two-tone burst', 'three-tone burst']);
export const BURSTS = Object.freeze({ 'two-tone burst': ['#ffc25a', '#160b06'], 'three-tone burst': ['#ffbc4c', '#96200e', '#0d0706'] });
// Where each color of a burst has given way to the next, in millimeters in from the edge.
const REACH = { 'two-tone burst': [[17, 58]], 'three-tone burst': [[36, 62], [12, 33]] };

/** Colors for each of the body's points, `depths` in from its edge. */
export function burstColors(GFX, finish, colors, depths) {
  const out = new Float32Array(depths.length * 3), rgb = colors.map((c) => new GFX.Color(c)), reach = REACH[finish];
  depths.forEach((d, i) => {
    let c = [rgb[0].r, rgb[0].g, rgb[0].b];
    reach.forEach(([outer, inner], k) => {
      const t = 1 - smooth(outer, inner, d), n = rgb[k + 1];
      c = [c[0] + (n.r - c[0]) * t, c[1] + (n.g - c[1]) * t, c[2] + (n.b - c[2]) * t];
    });
    out.set(c, i * 3);
  });
  return out;
}

export const drawn = typeof document !== 'undefined';
const caches = new WeakMap();
/** What `make` gives, made once per renderer and shared by every instrument. */
export function shared(GFX, key, make) {
  let cache = caches.get(GFX);
  if (!cache) caches.set(GFX, (cache = new Map()));
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/** The celluloid patterns: tortoiseshell's red and black clouds, and pearl's folded sheen. */
export function celluloid(GFX, kind) {
  if (!drawn) return null;
  return shared(GFX, kind, () => {
    const a = fractal(41, 7, 4), b = fractal(43, 12, 3), c = fractal(47, 5, 3);
    const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
    return texture(GFX, pixels(512, kind === 'tortoise'
      ? (u, v) => {
        const n = a(u * 2 + 0.1 * b(u, v), v * 2), cloud = smooth(0.4, 0.62, n), glow = smooth(0.35, 0.7, b(v * 2, u * 2));
        return mix(mix([92, 20, 10], [158, 56, 22], glow), [18, 7, 6], cloud);
      }
      : (u, v) => {
        const fold = Math.sin((a(u, v) * 9 + c(v, u) * 5) * Math.PI), sheen = 0.5 + 0.5 * fold;
        return mix([214, 215, 212], [250, 249, 244], smooth(0.05, 0.85, sheen * 0.75 + b(u, v) * 0.35));
      }), { wrap: true });
  });
}

/** The fine flake in a metallic finish: grains that each lie at their own angle. Read by the roughness and the bump. */
export function flake(GFX) {
  if (!drawn) return null;
  return shared(GFX, 'flake', () => {
    const rnd = random(97), t = texture(GFX, pixels(512, () => { const v = 105 + rnd() * 150; return [v, v, v]; }), { srgb: false, wrap: true });
    t.repeat.set(9, 9);
    return t;
  });
}
