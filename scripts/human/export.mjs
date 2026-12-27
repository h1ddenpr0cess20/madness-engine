// Export the same rest meshes, skinning and cuts that the viewer draws.
// See docs/people.md. Canvas is only needed when baking the painted maps.
import { mkdirSync, openSync, closeSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, ImageData } from '@napi-rs/canvas';
import * as GFX from '../../src/gfx/index.js';
import { skinDual } from '../../src/models/rig.js';
import { createHuman, DEFAULT_OUTFIT, wardrobeLooks } from '../../src/people/human.js';

const path = process.argv[2] || 'human-bake';
mkdirSync(path, { recursive: true });
globalThis.document = { createElement: () => createCanvas(1, 1) };
const file = openSync(join(path, 'meshes.bin'), 'w');
let offset = 0;
function store(array) {
  const start = offset;
  offset += writeSync(file, array);
  return [start, array.length];
}

const images = new Map();
function texture(map) {
  if (!map) return null;
  if (!images.has(map)) {
    let image = map.image;
    if (map.isDataTexture) {
      const { width, height, data } = image;
      image = createCanvas(width, height);
      const pixels = new ImageData(new Uint8ClampedArray(data), width, height);
      image.getContext('2d').putImageData(pixels, 0, 0);
    }
    const name = 'map-' + images.size + '.png';
    writeFileSync(join(path, name), image.toBuffer('image/png'));
    images.set(map, name);
  }
  return { file: images.get(map), scale: [map.repeat.x, map.repeat.y], invertV: !map.flipY };
}
function material(m) {
  const rgb = c => [c.r, c.g, c.b];
  return {
    name: m.name.slice(6), color: rgb(m.color),
    roughness: m.roughness, metalness: m.metalness, opacity: m.opacity,
    map: texture(m.map), bump: texture(m.bumpMap), depth: m.bumpScale,
    detail: texture(m.detailMap), relief: m.detailScale,
    specular: m.specularIntensity, coat: m.clearcoat, coatRoughness: m.clearcoatRoughness,
    sheen: m.sheen, sheenColor: rgb(m.sheenColor), sheenRoughness: m.sheenRoughness,
    subsurface: m.subsurface, scatter: rgb(m.subsurfaceColor),
  };
}

// A single continuous fitting sequence. Sample the running and walking
// cycles twice as often as the slower movements and include both endpoints.
const markers = { 1: 'Stand', 13: 'Walk', 37: 'Run', 61: 'Settle', 73: 'Sit', 97: 'Rise', 109: 'Reach', 133: 'Return' };
const frames = [];
for (let f = 1; f <= 145; f += f >= 13 && f < 61 ? 1 : 2) {
  const time = (f - 1) / 24;
  const clip = (name, t = time) => ({ clip: name, t, time });
  const fade = (from, to, start, duration) => {
    const k = Math.min(1, (f - start) / duration);
    return { ...to, from, mix: k * k * (3 - 2 * k) };
  };
  const idle = clip('idle'), walk = clip('walk'), run = clip('run');
  const state = f < 13 ? idle : f < 37 ? fade(idle, walk, 13, 8)
    : f < 61 ? fade(walk, run, 37, 8) : f < 73 ? fade(run, idle, 61, 10)
      : f < 97 ? fade(idle, clip('sit', 1), 73, 14)
        : f < 109 ? fade(clip('sit', 1), idle, 97, 12)
          : f < 133 ? fade(idle, clip('win', 0.55), 109, 12)
            : fade(clip('win', 0.55), idle, 133, 12);
  frames.push({ f, state });
}

// Invert the blended rotation of each cloth vertex. Only the residual
// after skinning belongs in a Blender shape key, in bind space. Applying
// the whole posed mesh as a key would move the garment twice.
function corrective(mesh, data, skeleton, visible) {
  const p = mesh.geometry.attributes.position.array;
  const plain = new Float32Array(p.length), axes = [];
  const basis = data.normal;
  for (let axis = 0; axis < 3; axis++) {
    basis.fill(0);
    for (const v of visible) basis[3 * v + axis] = 1;
    axes.push(new Float32Array(p.length));
    skinDual(data, skeleton, plain, axes[axis], visible);
  }
  const delta = [];
  for (const v of visible) {
    const i = v * 3, x = p[i] - plain[i], y = p[i + 1] - plain[i + 1], z = p[i + 2] - plain[i + 2];
    if (x * x + y * y + z * z < 1e-9) continue;
    delta.push(v);
    for (const a of axes) delta.push(x * a[i] + y * a[i + 1] + z * a[i + 2]);
  }
  return store(Float32Array.from(delta));
}

function figure(sex) {
  const female = sex === 'female';
  const sets = {
    ...(female
      ? { Denim: ['briefs', 'tank', 'skirt', 'denimJacket', 'boots'] }
      : { Layers: ['briefs', 'tshirt', 'sweater', 'jeans', 'socks', 'jacket', 'sneakers'] }),
    Casual: DEFAULT_OUTFIT,
    Tailored: ['briefs', 'dressShirt', 'tie', 'trousers', 'dressBelt', 'blazer', 'socks', 'dressShoes'],
    ...(female ? { Dress: ['briefs', 'dress', 'dressShoes'] } : { Training: ['briefs', 'giTop', 'giPants', 'belt'] }),
    ...wardrobeLooks(sex),
  };
  const binds = new WeakMap();
  const h = createHuman(GFX, {
    sex, detail: 1, glasses: null, outfit: [], onBind: (mesh, data) => binds.set(mesh, data),
    hair: female ? 'bob' : 'sidePart', beard: female ? null : 'full',
    look: female ? { denim: '#ded6c8', dress: '#344d47', tank: '#e9dfce', boot: '#50352b',
      varsity: '#254244', linen: '#dcaa88', field: '#8b6649', chino: '#49443e', hoodie: '#855c60' }
      : { denim: '#b5afa7', jacket: '#42312a', knit: '#673a31', shirt: '#746458' },
  });
  const { names, parents, pivots } = h.skeleton;
  const base = { sex, names, parents, pivots, animation: [], pieces: [], looks: Object.keys(sets) };
  function piece(mesh, look) {
    const d = binds.get(mesh);
    const item = {
      name: mesh.name.slice(6), look, groups: d.groups, materials: mesh.material.map(material),
      skirtStart: d.skirt?.start,
      p: store(d.position), uv: store(d.uv), color: store(d.color), triangles: store(d.index),
      joints: store(d.skinIndex), weights: store(d.skinWeight), masks: {}, keys: [],
    };
    base.pieces.push(item);
    return item;
  }
  const body = piece(h.body, 0);
  for (const child of h.group.children) if (child !== h.body && binds.has(child)) piece(child, 0);
  for (const [i, [name, outfit]] of Object.entries(sets).entries()) {
    const look = i + 1;
    console.log(sex, name);
    h.dress(female ? ['bra', ...outfit] : outfit);
    body.masks[look] = store(h.body.geometry.index.array);
    const cloth = [];
    for (const garment of h.outfit) {
      const mesh = h.garment(garment), idx = mesh.geometry.index.array;
      if (!idx.length) continue;
      const item = piece(mesh, look), d = binds.get(mesh);
      if (idx.length !== d.index.length) item.masks[look] = store(idx);
      if (d.skirt || d.sleeveShell || d.band || garment === 'tank') {
        // Keep the engine's cached weight sets across frames. The temporary
        // normal array holds a basis vector, leaving the shared cut intact.
        const rest = { ...d, normal: new Float32Array(d.normal.length) };
        cloth.push({ mesh, item, rest, visible: Uint32Array.from(new Set(idx)) });
      }
    }
    for (const { state, f } of frames) {
      h.pose(state);
      if (look === 1) base.animation.push([f, store(h.skeleton.matrices)]);
      for (const { mesh, item, rest, visible } of cloth) {
        item.keys.push([f, corrective(mesh, rest, h.skeleton, visible)]);
      }
    }
  }
  return base;
}
const people = ['female', 'male'].map(figure);
closeSync(file);
writeFileSync(join(path, 'index.json'), JSON.stringify({ people, markers }));
