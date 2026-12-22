import { liveMotion } from './zenith/live.js';
import { Skeleton, skinDual } from '../models/rig.js';
import { creator, sculptor } from './zenith/creator.js';
import { hairDetail, prepareHair } from './zenith/hair.js';
import { FIGURES } from './human/skeleton.js';
import { createMusic, isDrumKit, isInstrument, isMicrophone } from './music.js';

// Keep the Blender data out of the initial bundle, even on a page that lists both heroes.
const loaders = {
  solan: () => import('./zenith/solan.js'),
  vesper: () => import('./zenith/vesper.js'),
};
export const ZENITH_HEROES = Object.freeze(Object.keys(loaders));

export function bytes(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const binary = atob(text), result = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i);
  return result;
}

const wardrobes = {
  solan: () => import('./zenith/solan-wardrobe.js'),
  vesper: () => import('./zenith/vesper-wardrobe.js'),
};

async function load(name, source = loaders) {
  if (!Object.hasOwn(loaders, name)) throw new RangeError('Unknown Zenith hero: ' + name);
  return unzip(await source[name]());
}

/** What is packed in a baked module. */
export async function unzip({ default: encoded }) {
  const stream = new Blob([bytes(encoded)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

async function imageMap(GFX, encoded, hair, linear) {
  // The pose and geometry also work in a headless simulation without DOM images.
  if (typeof Image === 'undefined') return null;
  const image = new Image();
  image.src = 'data:image/webp;base64,' + encoded;
  await image.decode();
  let source = image;
  if (hair) {
    source = document.createElement('canvas');
    source.width = image.width;
    source.height = image.height;
    const ctx = source.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height);
    hairDetail(pixels.data);
    ctx.putImageData(pixels, 0, 0);
  }
  const map = new GFX.Texture(source);
  if (!linear) map.colorSpace = GFX.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

const fabrics = ['Suit', 'Panels', 'Leather', 'Alloy'];

/** Repaint the four fabrics in the same texture. The mask follows the suit's rest UVs. */
function knit(GFX, { width, height, patterns }) {
  const masks = new Map();
  const pixels = new Uint8Array(width * height * 4);
  const map = new GFX.DataTexture(pixels, width, height);
  map.colorSpace = GFX.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  function paint(colors, pattern) {
    if (!masks.has(pattern)) masks.set(pattern, bytes(patterns[pattern]));
    const index = masks.get(pattern);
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
  return { map, paint, fabrics };
}

const unpack = (data, Type, scale) => Float32Array.from(new Type(bytes(data).buffer), (x) => x / scale);

/** A baked group's points as they lie at rest, its faces and its texture's place on them. */
export function surfaceOf(data) {
  const rest = {
    position: unpack(data.p, Int16Array, data.origin ? 100000 : 10000),
    normal: unpack(data.n, Int8Array, 127),
    skinIndex: bytes(data.bones),
    skinWeight: unpack(data.weights, Uint8Array, 255),
  };
  // Brow and lash strands are stored relative to the head at finer precision.
  if (data.origin) {
    for (let i = 0; i < rest.position.length; i++) rest.position[i] += data.origin[i % 3];
  }
  return { rest, uv: unpack(data.uv, Uint16Array, 65535), index: new Uint16Array(bytes(data.index).buffer) };
}

function part(GFX, data, suit, textures) {
  const geometry = new GFX.BufferGeometry();
  const { rest, uv, index } = surfaceOf(data);
  const position = new GFX.BufferAttribute(rest.position.slice(), 3);
  const normal = new GFX.BufferAttribute(rest.normal.slice(), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('uv', new GFX.BufferAttribute(uv, 2));
  geometry.setIndex(new GFX.BufferAttribute(index, 1));
  // The rest bounds of a small part, such as a cuff, do not include its full reach.
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 2;
  const pattern = data.swatch === 'Suit';
  const material = new GFX.MeshStandardMaterial({
    name: data.material, color: pattern ? 0xffffff : parseInt(data.color, 16),
    metalness: Math.min(data.metalness, 0.57), roughness: data.roughness,
    side: GFX.DoubleSide, alphaTest: data.material.startsWith('Groom') ? 0.38 : 0,
    map: pattern ? suit.map : textures[data.map] ?? null,
  });
  if (data.swatch === 'Skin' && data.map) {
    material.bumpMap = textures['pores.png'];
    material.bumpScale = 0.0001;
  }
  if (data.material.startsWith('Iris') && textures['gleam.png']) {
    material.emissiveMap = textures['gleam.png'];
    material.emissive.set(0xf4f8ff);
    material.emissiveIntensity = 1.4;
  }
  const mesh = new GFX.Mesh(geometry, material);
  mesh.name = data.name;
  mesh.castShadow = mesh.receiveShadow = true;
  function deform(skeleton) {
    skinDual(rest, skeleton, position.array, normal.array);
    position.needsUpdate = normal.needsUpdate = true;
  }
  const sculpt = sculptor(rest, data.shapes, bytes);
  // How it lies at rest, and how it is drawn now, for what is worn over it.
  const surface = { ...rest, index: geometry.index.array, posed: position.array, version: 0 };
  mesh.userData.surface = surface;
  return {
    surface, mesh, deform, visibility: data.visibility, shade: data.shade, slot: data.slot, swatch: pattern ? null : data.swatch,
    cut: data.cut, iris: data.material.startsWith('Iris'),
    keys: Object.keys(data.shapes), sculpt(...shape) { sculpt(...shape); surface.version++; },
  };
}

const slug = (name) => name.toLowerCase().replaceAll(' ', '-');
const aliases = { stance: 'guard', ko: 'knockdown', punch: 'cross', block: 'high-block', kick: 'front-kick', dodge: 'slip' };

// Uniformly spaced samples. A harmonic tangent carries speed through
// each frame and goes flat at an extremum, without overshooting a joint.
function tangent(before, after) {
  return before * after > 0 ? 2 * before * after / (before + after) : 0;
}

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
  const cycles = new Set(['idle', 'walk', 'run', 'dance', 'guard'].map((clip) => frames(clip)));

  function sample({ clip = 'idle', time = 0, t, speed = 1, attack, loop = t == null }, mix) {
    const list = frames(clip, attack), end = list.length - 1;
    const at = t == null ? ((time * 30 * speed % end) + end) % end : Math.min(1, Math.max(0, t)) * end;
    const i = Math.min(Math.floor(at), end - 1), left = list[i], right = list[i + 1];
    const wrap = cycles.has(list);
    const before = list[i - 1] ?? (wrap ? list[end - 1] : left);
    const after = list[i + 2] ?? (wrap ? list[1] : right);
    const u = at - i, v = 1 - u, blend = u * u * (3 - 2 * u);
    const incoming = u * v * v, outgoing = u * u * v;
    // Breathing and finger tracks can end slightly off their initial
    // values even when the action returns to its stance. Close that drift
    // during recovery without retiming the strike or an explicit pose.
    const finish = loop && !wrap ? Math.max(0, at / end * 5 - 4) : 0;
    const close = finish * finish * (3 - 2 * finish);
    for (let j = 0; j < names.length; j++) {
      const bone = skeleton.pose[j], a = left[j], b = right[j];
      for (let c = 0; c < 9; c++) {
        const d = b[c] - a[c], axis = c % 3;
        const channel = c < 3 ? bone.rot : c < 6 ? bone.move : bone.scale;
        let value = d === 0 ? a[c] : a[c] + d * blend
          + incoming * tangent(a[c] - before[j][c], d) - outgoing * tangent(d, after[j][c] - b[c]);
        if (close) value += close * (list[0][j][c] - list[end][j][c]);
        channel[axis] = channel[axis] * (1 - mix) + value * (channel === bone.move ? ratio : 1) * mix;
      }
    }
  }

  function pose(state = {}) {
    const mix = Math.min(1, Math.max(0, state.mix ?? 1));
    skeleton.reset();
    if (state.from && mix < 1) sample(state.from, 1);
    sample(state, state.from ? mix : 1);
    skin(state.after, state);
  }

  // A live human can drive any clip, facial pose and finger articulation.
  function follow(source, scale = ratio, after, state) {
    skeleton.reset();
    for (const name of names) {
      const from = source.bone(name), to = skeleton.bone(name);
      for (let i = 0; i < 3; i++) {
        to.rot[i] = from.rot[i];
        to.move[i] = from.move[i] * scale;
        to.scale[i] = from.scale[i];
      }
    }
    skin(after, state);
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
export const createZenithHero = (GFX, options = {}) => createFigure(GFX, options);

/**
 * The hero, or somebody else on his body: `dress(data)` (football.js) takes the baked data before anything is made of it,
 * to leave out what is not worn, and returns what is worn instead: { wear({ body, skeleton, textures }), deform(), surfaces(), dispose() }.
 */
export async function createFigure(GFX, options = {}, dress = null) {
  const { name = 'solan', cape = true, crest = true, hair = true, includeWardrobe = false, ...settings } = options;
  const data = await load(name);
  const outfit = await dress?.(data);
  if (outfit) {
    settings.features = { ...data.wardrobe.portrait, ...settings.features };
  } else if (includeWardrobe || settings.Top !== undefined || ['fade','coils','sweep','knot','waves'].includes(settings.hairStyle)) {
    // The Blender export owns the meshes, shapes, palettes and visibility rules.
    const { groups, colors, ...catalog } = await load(name, wardrobes);
    data.wardrobe = catalog;
    Object.assign(data.limits, catalog.extraLimits);
    Object.assign(data.groups.find((p) => p.swatch === 'Skin').shapes, catalog.suitShapes);
    settings.features = { ...catalog.portrait, ...settings.features };
    data.groups.push(...groups);
    Object.assign(data.swatches, colors);
  }
  const group = new GFX.Group(), body = new GFX.Group();
  group.name = data.name;
  body.position.y = data.offset;
  group.add(body);
  const skeleton = new Skeleton(data.rig);
  const textures = {};
  const hairMaps = prepareHair(data.groups);
  await Promise.all(Object.entries(data.textures).map(async ([key, encoded]) => {
    textures[key] = await imageMap(GFX, encoded, hairMaps.has(key), key === 'pores.png' || key === 'gleam.png');
  }));
  const suit = outfit ? { map: null, fabrics: [], paint() {} } : knit(GFX, data.suit);
  const parts = data.groups.map((p) => part(GFX, p, suit, textures));
  for (const p of parts) body.add(p.mesh);
  outfit?.wear({ body, skeleton, textures });

  const music = createMusic(GFX, {
    skeleton, root: group, parent: body, scale: () => body.scale.x,
    surfaces: () => [...parts.filter((p) => p.mesh.visible).map((p) => ({ ...p.surface })), ...outfit?.surfaces() ?? []],
  });
  let posed = {};
  function deform() {
    if (music.active) music.pose(posed, { L: hero.held('L'), R: hero.held('R') });
    for (const part of parts) if (part.mesh.visible) part.deform(skeleton);
    outfit?.deform();
    music.lay();
  }

  function skin(after, state = posed) {
    posed = state;
    // Counter the trunk's pitch and roll so the cape still hangs down.
    const angle = (axis) => skeleton.bone('spine').rot[axis] + skeleton.bone('chest').rot[axis] + skeleton.bone('hips').rot[axis];
    const mantle = skeleton.bone('Mantle');
    mantle.rot[0] = 0.084 - 0.94 * angle(0);
    mantle.rot[2] = -0.8 * angle(2);
    after?.(skeleton);
    skeleton.compute();
    // The last word on where the bones are, whatever put them there: for a game to keep him out of what he stands against.
    state.settle?.(skeleton);
    deform();
  }

  function dispose() {
    live.disposeDriver();
    music.dispose();
    group.parent?.remove(group);
    for (const { mesh } of parts) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const map of Object.values(textures)) map?.dispose();
    suit.map?.dispose();
    outfit?.dispose();
  }

  const animation = motion(skeleton, data.clips, data.height / FIGURES[data.sex].height, skin);
  const hero = creator(data, parts, group, body, skeleton, textures, suit, () => { if (music.active) deform(); });
  hero.customize({ ...settings, parts: { cape, crest, hair, ...settings.parts } });
  animation.pose();
  Object.assign(hero, { name: data.name, sex: data.sex, group, skeleton, dispose, steady: () => music.freeze() });
  const live = liveMotion(GFX, hero, body, animation, data.height / FIGURES[data.sex].height);
  Object.defineProperty(hero, 'instrument', { get: () => music.thing, enumerable: true });
  Object.defineProperty(hero, 'kit', { get: () => music.kit, enumerable: true });
  Object.defineProperty(hero, 'microphone', { get: () => music.microphone, enumerable: true });
  return Object.assign(hero, live.api, {
    /** Puts on an instrument (from instruments/), on its strap, the hands on it. */
    putOn(thing) {
      if (!isInstrument(thing)) throw new TypeError('Zenith: putOn takes an instrument (from madness-engine/instruments)');
      music.put(thing);
      return hero.repose();
    },
    /** Sits down at a drum kit (from instruments/), a stick in each hand, until `getUp`. */
    sitAt(kit) {
      if (!isDrumKit(kit)) throw new TypeError('Zenith: sitAt takes a drum kit (from madness-engine/instruments)');
      music.sit(kit, () => hero.repose());
      return hero.repose();
    },
    /** Gets up from it, back to where the hero was. */
    getUp() {
      return music.up() ? hero.repose() : hero;
    },
    /** Takes a loose microphone (from instruments/) in the `hand`, or steps up to one on a stand, which is set to the hero's mouth. */
    singAt(mic, { hand } = {}) {
      if (!isMicrophone(mic)) throw new TypeError('Zenith: singAt takes a microphone (from madness-engine/instruments)');
      music.sing(mic, { hand, left: () => hero.repose() });
      return hero.repose();
    },
    /** Puts it down, or steps away from it, back to where the hero was. */
    leaveMic() {
      return music.hush() ? hero.repose() : hero;
    },
    /** Takes off the instrument worn, by its name or itself. */
    remove(what) {
      if (!music.is(what)) return hero;
      music.take();
      return hero.repose();
    },
  });
}
