import { unzip } from '../people/hero.js';

const loaders = {
  throne: () => import('./regalia/throne.js'),
  dawn: () => import('./regalia/dawn.js'),
  thorn: () => import('./regalia/thorn.js'),
  oath: () => import('./regalia/oath.js'),
  arcade: () => import('./regalia/arcade.js'),
  brazier: () => import('./regalia/brazier.js'),
};
export const CROWNS = Object.freeze(['dawn', 'thorn', 'oath']);
const stock = {
  iron: '#42404a',
  gold: '#d9a54e',
  velvet: '#872132',
  wood: '#4c2819',
  gem: '#d33b19',
  stone: '#686361',
  light: '#e93306',
};
const baked = new Map();

/** Blender assets in meters, at the floor, facing +z. Each instance owns its materials. */
async function piece(GFX, name, { colors = {}, scale = 1 } = {}) {
  if (!(Number.isFinite(scale) && scale > 0)) throw new RangeError('Expected a positive scale');
  if (!baked.has(name)) baked.set(name, loaders[name]().then(unzip));
  const data = await baked.get(name);
  const group = new GFX.Group(),
    materials = {};
  group.name = name;
  group.scale.setScalar(scale);
  for (const [key, [p, n, faces]] of Object.entries(data)) {
    const geometry = new GFX.BufferGeometry();
    geometry.setAttribute(
      'position',
      new GFX.BufferAttribute(
        Float32Array.from(p, (x) => x / 100000),
        3,
      ),
    );
    geometry.setAttribute(
      'normal',
      new GFX.BufferAttribute(
        Float32Array.from(n, (x) => x / 127),
        3,
      ),
    );
    geometry.setIndex(faces);
    const metal = ['gold', 'iron'].includes(key);
    const material = new GFX.MeshPhysicalMaterial({
      name: key,
      color: stock[key],
      roughness: metal ? 0.32 : key === 'gem' ? 0.12 : 0.77,
      metalness: metal ? 0.83 : 0,
      clearcoat: key === 'gem' ? 1 : 0,
      emissive: key === 'light' ? '#e42303' : '#000000',
      emissiveIntensity: 1.6,
      side: GFX.DoubleSide,
    });
    const mesh = new GFX.Mesh(geometry, material);
    mesh.name = name + ' / ' + key;
    materials[key] = material;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  function setColors(patch) {
    for (const [k, v] of Object.entries(patch)) {
      if (!Object.hasOwn(materials, k) || !/^#[0-9a-f]{6}$/i.test(v))
        throw new RangeError('Invalid ' + name + ' finish ' + k);
      materials[k].color.set(v);
    }
  }
  setColors(colors);
  function dispose() {
    group.parent?.remove(group);
    for (const mesh of group.children)
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
  }
  return { group, materials, setColors, dispose };
}

export function createThrone(GFX, options = {}) {
  return piece(GFX, 'throne', options);
}
export function createCrown(GFX, { style = 'dawn', ...options } = {}) {
  if (!CROWNS.includes(style)) throw new RangeError('Unknown crown ' + style);
  return piece(GFX, style, options);
}
export const createCourtArcade = (GFX, options) => piece(GFX, 'arcade', options);
export const createBrazier = (GFX, options) => piece(GFX, 'brazier', options);

// A tiling field moving upwards through a plume, shared by all the hearths.
// The phase wraps at the same height in every octave. Each basket has its own clock.
let fire;
function fireSheet() {
  if (fire) return fire;
  const n = 112,
    size = 8,
    w = n * size;
  const pixels = new Uint8Array(w * w * 4);
  const grain = new Float32Array(4096);
  let seed = 147;
  for (let i = 0; i < grain.length; i++)
    grain[i] = (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
  function noise(x, y, p) {
    const i = Math.floor(x),
      j = Math.floor(y);
    const a = (i & 63) + 64 * (j & (p - 1)),
      b = (i & 63) + 64 * ((j + 1) & (p - 1)),
      r = (i & 63) === 63 ? -63 : 1;
    return mix(mix(grain[a], grain[a + r], x - i), mix(grain[b], grain[b + r], x - i), y - j);
  }
  const sat = (t) => Math.min(1, Math.max(0, t));
  for (let f = 0; f < 64; f++)
    for (let v = 0; v < n; v++)
      for (let u = 0; u < n; u++) {
        const y = v / n,
          x = u / n - 0.5,
          t = y * 4 - f * 0.125;
        const X = x + 0.14 * (noise(12 * x + 2, t, 8) - 0.5) + 0.17 * y * (noise(4 * x + 3, t + 1, 8) - 0.5);
        const twist =
          noise(9 * X + 28, t + 3, 8) * 0.62 +
          noise(21 * X + 12, t * 2, 16) * 0.29 +
          noise(44 * X, t * 4, 32) * 0.09;
        const heat = sat(0.88 + 1.14 * (twist - 0.5) - 1.45 * Math.abs(X) - 1.17 * y);
        const at = 4 * ((f >> 3) * n * w + (f & 7) * n + v * w + u);
        pixels[at] = 255;
        pixels[at + 1] = 255 * sat(0.09 + 1.34 * heat);
        pixels[at + 2] = 216 * sat(1.83 * heat - 0.6);
        pixels[at + 3] = 255 * sat(heat * 5) * sat(y * 18) * sat((0.48 - Math.abs(x)) * 24) * sat((1 - y) * 9);
      }
  return (fire = pixels);
}
export function createFlame(GFX, phase = 0) {
  const map = new GFX.DataTexture(fireSheet(), 896, 896);
  map.colorSpace = GFX.SRGBColorSpace;
  map.repeat.set(1 / 8, 1 / 8);
  map.needsUpdate = true;
  const material = new GFX.SpriteMaterial({ map, transparent: true, depthWrite: false });
  material.color.setRGB(1.85, 1.18, 1.02);
  const group = new GFX.Sprite(material);
  group.scale.set(0.89, 0.75, 1);
  group.position.y = 1.218;
  function step(time) {
    const f = Math.floor(46 * time + phase) & 63;
    map.offset.set((f & 7) / 8, (f >> 3) / 8);
    map.updateMatrix();
  }
  step(0);
  return {
    group,
    step,
    dispose() {
      group.removeFromParent();
      material.dispose();
      map.dispose();
    },
  };
}
