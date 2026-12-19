import { Skeleton, skinDual } from '../models/rig.js';
import { FIGURES } from './human/skeleton.js';

// Keep the Blender data out of the initial bundle, even on a page that lists both heroes.
const loaders = {
  solan: () => import('./zenith/solan.js'),
  vesper: () => import('./zenith/vesper.js'),
};
export const ZENITH_HEROES = Object.freeze(Object.keys(loaders));

function bytes(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const binary = atob(text), result = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i);
  return result;
}

async function load(name) {
  if (!Object.hasOwn(loaders, name)) throw new RangeError('Unknown Zenith hero: ' + name);
  const { default: encoded } = await loaders[name]();
  const stream = new Blob([bytes(encoded)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

async function imageMap(GFX, encoded) {
  // The pose and geometry also work in a headless simulation without DOM images.
  if (typeof Image === 'undefined') return null;
  const image = new Image();
  image.src = 'data:image/webp;base64,' + encoded;
  await image.decode();
  const map = new GFX.Texture(image);
  map.colorSpace = GFX.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

const fabrics = ['Suit', 'Panels', 'Leather', 'Alloy'];

/** Repaint the four fabrics in the same texture. The mask follows the suit's rest UVs. */
function knit(GFX, { width, height, mask }) {
  const index = bytes(mask), pixels = new Uint8Array(width * height * 4);
  const map = new GFX.DataTexture(pixels, width, height);
  map.colorSpace = GFX.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  function paint(colors) {
    const palette = fabrics.map((name) => parseInt(colors[name].slice(1), 16));
    for (let i = 0; i < index.length; i++) {
      const color = palette[index[i]];
      pixels[4 * i] = color >> 16;
      pixels[4 * i + 1] = color >> 8;
      pixels[4 * i + 2] = color;
      pixels[4 * i + 3] = 255;
    }
    map.needsUpdate = true;
  }
  return { map, paint };
}

const unpack = (data, Type, scale) => Float32Array.from(new Type(bytes(data).buffer), (x) => x / scale);

function part(GFX, data, suit, textures) {
  const geometry = new GFX.BufferGeometry();
  const rest = {
    position: unpack(data.p, Int16Array, 10000),
    normal: unpack(data.n, Int8Array, 127),
    skinIndex: bytes(data.bones),
    skinWeight: unpack(data.weights, Uint8Array, 255),
  };
  const position = new GFX.BufferAttribute(rest.position.slice(), 3);
  const normal = new GFX.BufferAttribute(rest.normal.slice(), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('uv', new GFX.BufferAttribute(unpack(data.uv, Uint16Array, 65535), 2));
  geometry.setIndex(new GFX.BufferAttribute(new Uint16Array(bytes(data.index).buffer), 1));
  // The rest bounds of a small part, such as a cuff, do not include its full reach.
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 2;
  const pattern = data.swatch === 'Suit';
  const material = new GFX.MeshStandardMaterial({
    name: data.material, color: pattern ? 0xffffff : parseInt(data.color, 16),
    metalness: Math.min(data.metalness, 0.57), roughness: data.roughness,
    side: GFX.DoubleSide, alphaTest: /^(Iris|Groom)/.test(data.material) ? 0.38 : 0,
    map: pattern ? suit.map : textures[data.map] ?? null,
  });
  const mesh = new GFX.Mesh(geometry, material);
  mesh.name = data.name;
  mesh.castShadow = mesh.receiveShadow = true;
  function deform(skeleton) {
    skinDual(rest, skeleton, position.array, normal.array);
    position.needsUpdate = normal.needsUpdate = true;
  }
  return { mesh, deform, slot: data.slot, swatch: pattern ? null : data.swatch };
}

const slug = (name) => name.toLowerCase().replaceAll(' ', '-');
const aliases = { stance: 'guard', ko: 'knockdown', punch: 'cross', block: 'high-block', kick: 'front-kick', dodge: 'slip' };

/** The motion samples are in the human's local space, at 30 fps. Only translations scale with height. */
function motion(skeleton, clips, ratio, skin) {
  const actions = new Map(Object.entries(clips).map(([name, frames]) => [slug(name), frames]));
  const names = skeleton.names.filter((n) => n !== 'Mantle');
  function frames(clip, attack = 'cross') {
    const key = slug(clip === 'attack' ? attack : clip);
    const list = actions.get(aliases[key] ?? key);
    if (!list) throw new RangeError('Unknown Zenith action: ' + key);
    return list;
  }
  const duration = (clip) => (frames(clip).length - 1) / 30;

  function sample({ clip = 'idle', time = 0, t, speed = 1, attack }, mix) {
    const list = frames(clip, attack), end = list.length - 1;
    const at = t == null ? ((time * 30 * speed % end) + end) % end : Math.min(1, Math.max(0, t)) * end;
    const i = Math.floor(at), left = list[i], right = list[Math.min(i + 1, end)];
    for (let j = 0; j < names.length; j++) {
      const bone = skeleton.pose[j], a = left[j], b = right[j];
      for (let axis = 0; axis < 3; axis++) {
        const rot = a[axis] + (b[axis] - a[axis]) * (at - i);
        const move = (a[axis + 3] + (b[axis + 3] - a[axis + 3]) * (at - i)) * ratio;
        const scale = a[axis + 6] + (b[axis + 6] - a[axis + 6]) * (at - i);
        bone.rot[axis] = bone.rot[axis] * (1 - mix) + rot * mix;
        bone.move[axis] = bone.move[axis] * (1 - mix) + move * mix;
        bone.scale[axis] = bone.scale[axis] * (1 - mix) + scale * mix;
      }
    }
  }

  function pose(state = {}) {
    const mix = Math.min(1, Math.max(0, state.mix ?? 1));
    skeleton.reset();
    if (state.from && mix < 1) sample(state.from, 1);
    sample(state, state.from ? mix : 1);
    skin(state.after);
  }

  // A live human can drive any clip, facial pose and finger articulation.
  function follow(source, scale = ratio) {
    skeleton.reset();
    for (const name of names) {
      const from = source.bone(name), to = skeleton.bone(name);
      for (let i = 0; i < 3; i++) {
        to.rot[i] = from.rot[i];
        to.move[i] = from.move[i] * scale;
        to.scale[i] = from.scale[i];
      }
    }
    skin();
  }

  return { clips: [...actions.keys()], pose, follow, duration };
}

/**
 * A real-size, rigged comic-book hero. See docs/people.md.
 *
 *     const hero = await createZenithHero(GFX, { name: 'vesper' });
 *     scene.add(hero.group);
 *     hero.pose({ clip: 'attack', attack: 'roundhouse', t: 0.45 });
 *     hero.setColors({ Suit: '#13264a' });
 */
export async function createZenithHero(GFX, { name = 'solan', colors = {}, cape = true, crest = true, hair = true } = {}) {
  const data = await load(name);
  const group = new GFX.Group(), body = new GFX.Group();
  group.name = data.name;
  body.position.y = data.offset;
  group.add(body);
  const skeleton = new Skeleton(data.rig);
  const textures = {};
  await Promise.all(Object.entries(data.textures).map(async ([key, encoded]) => {
    textures[key] = await imageMap(GFX, encoded);
  }));
  const suit = knit(GFX, data.suit);
  const parts = data.groups.map((p) => part(GFX, p, suit, textures));
  for (const p of parts) body.add(p.mesh);

  const swatches = Object.fromEntries(Object.entries(data.swatches).map(([key, value]) => [key, '#' + value]));
  function setColors(changes) {
    const entries = Object.entries(changes);
    for (const [key, value] of entries) {
      if (!Object.hasOwn(swatches, key) || typeof value !== 'string' || !/^#?[\da-f]{6}$/i.test(value)) {
        throw new RangeError('Expected a known swatch and an sRGB hex color for ' + key);
      }
    }
    for (const [key, value] of entries) swatches[key] = '#' + value.replace('#', '');
    if (entries.some(([key]) => fabrics.includes(key))) suit.paint(swatches);
    for (const { mesh, swatch } of parts) {
      if (!Object.hasOwn(swatches, swatch)) continue;
      mesh.material.color.set(swatches[swatch]);
      if (swatch === 'Core') mesh.material.emissive.copy(mesh.material.color);
    }
  }

  const visible = { cape, crest, hair };
  function setPart(slot, on) {
    if (!Object.hasOwn(visible, slot)) throw new RangeError('Unknown Zenith part: ' + slot);
    visible[slot] = Boolean(on);
    for (const part of parts) {
      if (part.slot !== slot) continue;
      part.mesh.visible = visible[slot];
      if (part.mesh.visible) part.deform(skeleton);
    }
  }

  function skin(after) {
    // Counter the trunk's pitch and roll so the cape still hangs down.
    const angle = (axis) => skeleton.bone('spine').rot[axis] + skeleton.bone('chest').rot[axis] + skeleton.bone('hips').rot[axis];
    const mantle = skeleton.bone('Mantle');
    mantle.rot[0] = 0.084 - 0.94 * angle(0);
    mantle.rot[2] = -0.8 * angle(2);
    after?.(skeleton);
    skeleton.compute();
    for (const part of parts) if (part.mesh.visible) part.deform(skeleton);
  }

  function dispose() {
    group.parent?.remove(group);
    for (const { mesh } of parts) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const map of Object.values(textures)) map?.dispose();
    suit.map.dispose();
  }

  const animation = motion(skeleton, data.clips, data.height / FIGURES[data.sex].height, skin);
  setColors({ ...swatches, ...colors });
  for (const part of parts) part.mesh.visible = visible[part.slot] ?? true;
  animation.pose();
  return {
    name: data.name, sex: data.sex, height: data.height, group, skeleton, ...animation,
    get colors() { return { ...swatches }; },
    get parts() { return { ...visible }; },
    setColors, setPart, setCape: (on) => setPart('cape', on), dispose,
  };
}
