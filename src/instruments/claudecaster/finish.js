import { canvas, fractal, pixels, random, texture } from '../../textures/painters.js';
import { HEADSTOCK_FACE, SCALE } from './layout.js';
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

/** What scratchplates are cut from: the color of the face (or how it is painted), and of the ply that shows in the bevel. */
export const PICKGUARDS = Object.freeze({
  white: { face: '#f1efe8', ply: '#17171a' }, 'mint green': { face: '#dbe6d0', ply: '#1b1c1b' }, parchment: { face: '#e6dcc3', ply: '#1c1a18' }, black: { face: '#0f0f11', ply: '#dcdad4' },
  'brown tortoise': { face: 'tortoise', ply: '#ece6d6' }, 'white pearl': { face: 'pearl', ply: '#19191b' }, 'gold anodized': { face: '#d3a552', ply: '#d3a552', metal: true },
});

const drawn = typeof document !== 'undefined';
const caches = new WeakMap();
/** What `make` gives, made once per renderer and shared by every guitar. */
function shared(GFX, key, make) {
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

/** Where the headstock's decal lies: up from the nut, and across to the treble side (millimeters). */
export const DECAL = Object.freeze({ from: SCALE + 34, to: SCALE + 148, bass: -8, treble: 52, z: HEADSTOCK_FACE + 0.06 });
/** The name, in script along the treble side and read with the tuners at the top. `ink` is the color it is printed in. */
export function headDecal(GFX, ink) {
  if (!drawn) return null;
  return shared(GFX, `decal ${ink}`, () => {
    const k = 16, w = DECAL.to - DECAL.from, h = DECAL.treble - DECAL.bass, [c, ctx] = canvas(w * k, h * k);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = ink;
    ctx.save();
    // (Set up the edge's own slant, in from it, clear of the strings.)
    ctx.translate(18.5, 49);
    ctx.rotate(-0.2);
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'italic 700 13.2px "Snell Roundhand", "Brush Script MT", "URW Chancery L", "Palatino Linotype", Palatino, Georgia, serif';
    ctx.strokeStyle = ink; ctx.lineWidth = 0.22;
    const name = 'Claudecaster', long = ctx.measureText(name).width;
    ctx.scale(72 / long, 1);
    ctx.fillText(name, 0, 0);
    ctx.strokeText(name, 0, 0);
    ctx.scale(long / 72, 1);
    ctx.font = '600 2.7px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.letterSpacing = '0.42px';
    ctx.fillText('SYNCHRONIZED TREMOLO', 10, 3.9);
    ctx.restore();
    return texture(GFX, c);
  });
}

/** The numbers round a knob's skirt, one to ten, and the word on top. */
export function knobNumbers(GFX, ink) {
  if (!drawn) return null;
  return shared(GFX, `numbers ${ink}`, () => {
    const [c, ctx] = canvas(2048, 176);
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 118px "Helvetica Neue", Helvetica, Arial, sans-serif';
    for (let n = 1; n <= 10; n++) ctx.fillText(String(n), ((n - 0.5) / 11 + 0.045) * 2048, 92);
    return texture(GFX, c);
  });
}
export function knobLabel(GFX, word, ink) {
  if (!drawn) return null;
  return shared(GFX, `${word} ${ink}`, () => {
    const [c, ctx] = canvas(256);
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 46px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText(word, 128, 132);
    return texture(GFX, c);
  });
}
