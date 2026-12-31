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
const stock = { iron: '#42404a', gold: '#d9a54e', velvet: '#872132', wood: '#4c2819', gem: '#d33b19', stone: '#686361', light: '#ffaf48' };
const baked = new Map();

/** Blender assets in meters, at the floor, facing +z. Each instance owns its materials. */
async function piece(GFX, name, { colors = {}, scale = 1 } = {}) {
  if (!(Number.isFinite(scale) && scale > 0)) throw new RangeError('Expected a positive scale');
  if (!baked.has(name)) baked.set(name, loaders[name]().then(unzip));
  const data = await baked.get(name);
  const group = new GFX.Group(), materials = {};
  group.name = name;
  group.scale.setScalar(scale);
  for (const [key, [p, n, faces]] of Object.entries(data)) {
    const geometry = new GFX.BufferGeometry();
    geometry.setAttribute('position', new GFX.BufferAttribute(Float32Array.from(p, x => x / 100000), 3));
    geometry.setAttribute('normal', new GFX.BufferAttribute(Float32Array.from(n, x => x / 127), 3));
    geometry.setIndex(faces);
    const metal = ['gold', 'iron'].includes(key);
    const material = new GFX.MeshPhysicalMaterial({
      name: key, color: stock[key], roughness: metal ? 0.32 : key === 'gem' ? 0.12 : 0.77,
      metalness: metal ? 0.83 : 0, clearcoat: key === 'gem' ? 1 : 0,
      emissive: key === 'light' ? '#ff8025' : '#000000', emissiveIntensity: 4,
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
      if (!Object.hasOwn(materials, k) || !/^#[0-9a-f]{6}$/i.test(v)) throw new RangeError('Invalid ' + name + ' finish ' + k);
      materials[k].color.set(v);
    }
  }
  setColors(colors);
  function dispose() {
    group.parent?.remove(group);
    for (const mesh of group.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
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
