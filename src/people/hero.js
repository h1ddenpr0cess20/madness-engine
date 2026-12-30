import { liveMotion } from './hero/live.js';
import { airOf, drape, grounded } from './hero/cape.js';
import { streamOf } from './human/flight.js';
import { Skeleton, skinDual } from '../models/rig.js';
import { creator, sculptor } from './hero/creator.js';
import { createBeard } from './hero/beard.js';
import { createCuts } from './hero/cuts.js';
import { meetLids } from './hero/lids.js';
import { createMouth, partLips } from './hero/mouth.js';
import { prepareHair } from './hero/hair.js';
import { createMarks, MARK_LIMITS } from './hero/marks.js';
import { createTrappings } from './hero/mask.js';
import { createPiercings } from './hero/piercings.js';
import { landmarks, SHAPE_LIMITS, shaped, SIZES } from './hero/shape.js';
import { createTattoos } from './hero/tattoos.js';
import { bytes, createAtlas, picture } from './hero/maps.js';
import { FIGURES } from './human/skeleton.js';
import { skinFace } from './human/muscles.js';
import { createMusic, isInstrument, isMicrophone, isMotorcycle, isSeat } from './music.js';
import { blendPose, pacer } from '../motion.js';

// Keep the Blender data out of the initial bundle, even on a page that lists both heroes.
const loaders = {
  male: () => import('./hero/male.js'),
  female: () => import('./hero/female.js'),
};
export const HERO_FIGURES = Object.freeze(Object.keys(loaders));

const wardrobes = {
  male: () => import('./hero/male-wardrobe.js'),
  female: () => import('./hero/female-wardrobe.js'),
};

async function load(figure, source = loaders) {
  if (!Object.hasOwn(loaders, figure)) throw new RangeError('Unknown hero figure: ' + figure);
  return unzip(await source[figure]());
}

/** What is packed in a baked module. */
export async function unzip({ default: encoded }) {
  const stream = new Blob([bytes(encoded)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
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

/** The surface of one group of the figure's ({ material, swatch, color, map, metalness, roughness }): what it is made of, from its atlas or its pictures (`textures`, by name). */
export function materialOf(GFX, data, atlas, textures, more = {}) {
  const { material: name, swatch, roughness } = data;
  const look = { name, color: parseInt(data.color, 16), side: GFX.DoubleSide, map: textures[data.map] ?? null };
  if (swatch === 'Core') {
    // Cut stone, lit from within.
    return new GFX.MeshPhysicalMaterial({ ...look, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, emissiveIntensity: 0.12, iridescence: 0.35, normalMap: atlas.normal });
  }
  if (atlas) {
    const cloth = atlas.swatches[0] === 'Cape' ? { sheen: 0.12, sheenColor: new GFX.Color('#ffd0c0'), sheenRoughness: 0.6 } : {};
    return new GFX.MeshPhysicalMaterial({ ...look, map: atlas.map, normalMap: atlas.normal, ormMap: atlas.orm, roughness: 1, metalness: atlas.orm ? 1 : 0, ...cloth });
  }
  if (swatch === 'Skin' && data.map) return skinMaterial(GFX, name, look.map, textures, look);
  if (name.startsWith('Iris')) {
    return new GFX.MeshPhysicalMaterial({
      ...look, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, ormMap: textures['eyes-orm'] ?? null,
      subsurface: 0.6, subsurfaceColor: new GFX.Color().setRGB(0.4, 0.3, 0.26),
    });
  }
  if (name.startsWith('Groom')) {
    return new GFX.MeshPhysicalMaterial({ ...look, normalMap: textures[data.map?.replace('_diffuse.png', '-normal')] ?? null, roughness: 0.46, alphaTest: 0.5, specularIntensity: 0.6, ...more });
  }
  return new GFX.MeshStandardMaterial({ ...look, metalness: Math.min(data.metalness, 0.57), roughness });
}

/** Skin, with the pores and creases of its sculpt, light carried under it and a little oil over it. */
export function skinMaterial(GFX, name, map, textures, more = {}) {
  const orm = textures['skin-orm'] ?? null;
  return new GFX.MeshPhysicalMaterial({
    name, map, normalMap: textures['skin-normal'] ?? null, ormMap: orm, roughness: orm ? 1 : 0.49,
    subsurface: 0.8, subsurfaceColor: new GFX.Color().setRGB(0.42, 0.16, 0.09),
    sheen: 0.15, sheenColor: new GFX.Color('#e8a090'), sheenRoughness: 0.4, specularIntensity: 0.8, ...more,
  });
}

function part(GFX, data, atlases, textures, marks, bones) {
  const geometry = new GFX.BufferGeometry();
  const { rest, uv, index } = surfaceOf(data.under ? { ...data, index: data.under } : data);
  // (Before anything is made of them: the lips of a face, whichever of his skins it is on.)
  const seam = data.shapes['Lip volume'] && data.swatch === 'Skin' ? partLips({ ...rest, index }, bones) : null;
  const position = new GFX.BufferAttribute(rest.position.slice(), 3);
  const normal = new GFX.BufferAttribute(rest.normal.slice(), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('uv', new GFX.BufferAttribute(uv, 2));
  geometry.setIndex(new GFX.BufferAttribute(index, 1));
  // The rest bounds of a small part, such as a cuff, do not include its full reach.
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 2;
  const material = materialOf(GFX, data, atlases[data.atlas], textures);
  const mesh = new GFX.Mesh(geometry, material);
  mesh.name = data.name;
  mesh.castShadow = mesh.receiveShadow = true;
  let edges = null, soft = null;
  if (material.name.startsWith('Groom')) {
    // Hair, in two passes: its strands solid where there is one, then their soft edges blended over.
    edges = materialOf(GFX, data, null, textures, { alphaTest: 0.04, transparent: true, depthWrite: false });
    soft = new GFX.Mesh(geometry, edges);
    soft.name = data.name + ' edges';
    soft.receiveShadow = true;
    mesh.add(soft);
  }
  let hang = null;
  // The face has muscles besides its bones (human/muscles.js).
  const skinned = /^body\s+\/\s+(Skin|Brows)/.test(data.name) ? skinFace : skinDual;
  function deform(skeleton, air) {
    hang?.fasten(skeleton);
    skinned(rest, skeleton, position.array, normal.array);
    hang?.({ ...air, position: position.array, normal: normal.array, skeleton });
    position.needsUpdate = normal.needsUpdate = true;
  }
  const grown = shaped(rest, marks, /^body\s+\/\s+Brows/.test(data.name)), sculpt = sculptor(rest, data.shapes, bytes, grown);
  // How it lies at rest, and how it is drawn now, for what is worn over it.
  const surface = { ...rest, index: geometry.index.array, posed: position.array, version: 0 };
  mesh.userData.surface = surface;
  return {
    surface, seam, mesh, uv, grown, deform, hangOver(clasps, body, version) { hang = drape(rest, index, clasps, body, version); }, visibility: data.visibility, shade: data.shade, slot: data.slot, swatch: data.swatch, edges, soft,
    cut: data.cut, iris: data.material.startsWith('Iris'),
    keys: Object.keys(data.shapes), sculpt(...shape) { sculpt(...shape); surface.version++; },
  };
}

/** How much of each point of a face is a lip's, 0 to 1. */
function lipsOf({ position }, [ids, moves], seam) {
  const at = new Uint16Array(bytes(ids).buffer), by = new Int16Array(bytes(moves).buffer), out = seam?.slice() ?? new Float32Array(position.length / 3);
  // (They are moved less and less toward the corners, and are lips there as much.)
  at.forEach((v, i) => { const wide = Math.min(1, Math.abs(position[3 * v]) / 0.026), k = 1 - 0.8 * wide * wide; out[v] = Math.min(1, Math.max(out[v], (Math.hypot(by[3 * i], by[3 * i + 1], by[3 * i + 2]) - 9 * k) / (9 * k))); });
  return out;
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
    if (!list) throw new RangeError('Unknown hero action: ' + key);
    return list;
  }
  const duration = (clip) => (frames(clip).length - 1) / 30;
  const cycles = new Set(['idle', 'walk', 'run', 'dance', 'guard'].map((clip) => frames(clip)));

  function sample({ clip = 'idle', time = 0, t, speed = 1, drift = 0, attack, loop = t == null }) {
    const list = frames(clip, attack), end = list.length - 1;
    const at = t == null ? (((time * speed + drift) * 30 % end) + end) % end : Math.min(1, Math.max(0, t)) * end;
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
        channel[axis] = value * (channel === bone.move ? ratio : 1);
      }
    }
  }

  const pace = pacer(0), fromPose = new Float64Array(skeleton.pose.length * 9);
  function pose(given = {}) {
    const state = pace(given), mix = Math.min(1, Math.max(0, state.mix ?? 1));
    const blending = state.from && mix < 1;
    skeleton.reset();
    if (blending) {
      sample(state.from);
      skeleton.pose.forEach((p, b) => { fromPose.set(p.rot, b * 9); fromPose.set(p.move, b * 9 + 3); fromPose.set(p.scale, b * 9 + 6); });
      skeleton.reset();
    }
    sample(state);
    if (blending) blendPose(skeleton, fromPose, mix);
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
    Object.assign(skeleton.muscles, source.muscles);
    skin(after, state);
  }

  return { clips: [...actions.keys()], pose, follow, duration };
}

/** What each hero is dressed in, and the color of their hair. (Whoever else borrows the body keeps the hair it came with.) */
const LIVERY = {
  male: { Hair: 'f1efec', Suit: 'c96442', Panels: 'd97757', Leather: '262523', Alloy: 'f0eee6', Core: 'ffd9c4', Cape: 'faf9f5', Mask: '262523', 'Mask trim': 'f0eee6', 'Mask accent': 'c96442', Lens: 'fff4ea', Emblem: 'f0eee6' },
  female: { Hair: '7a2f1b', Suit: '0f3f45', Panels: '1d7a78', Leather: '15191d', Alloy: 'd99a6c', Core: 'b6fff0', Cape: '0c2a35', Mask: '0c2a35', 'Mask trim': 'd99a6c', 'Mask accent': '1d7a78', Lens: 'b6fff0', Emblem: 'd99a6c' },
};

/**
 * A real-size, rigged comic-book hero: Captain Claude or, if `figure` is 'female', Lovelace. See docs/people.md.
 *
 *     const hero = await createHero(GFX, { figure: 'female' });
 *     scene.add(hero.group);
 *     hero.pose({ clip: 'attack', attack: 'roundhouse', t: 0.45 });
 *     hero.setColors({ Suit: '#13264a' });
 */
export const createHero = (GFX, options = {}) => createFigure(GFX, options);

/**
 * The hero, or somebody else on his body: `dress(data)` (football.js) takes the baked data before anything is made of it,
 * to leave out what is not worn, and returns what is worn instead: { wear({ body, skeleton, textures }), deform(), surfaces(), dispose() }.
 */
export async function createFigure(GFX, options = {}, dress = null) {
  const { figure = 'male', textureSize, cape = true, crest = true, hair = true, includeWardrobe = false, ...settings } = options;
  const data = await load(figure);
  Object.assign(data.limits, SHAPE_LIMITS, MARK_LIMITS);
  const outfit = await dress?.(data);
  if (!outfit && (includeWardrobe || settings.Top !== undefined || ['fade','coils','sweep','knot','waves'].includes(settings.hairStyle))) {
    // The Blender export owns the meshes, shapes, palettes and visibility rules.
    const { groups, colors, ...catalog } = await load(figure, wardrobes);
    data.wardrobe = catalog;
    Object.assign(data.limits, catalog.extraLimits);
    Object.assign(data.groups.find((p) => p.swatch === 'Skin').shapes, catalog.suitShapes);
    data.groups.push(...groups);
    Object.assign(data.swatches, colors);
  }
  if (!outfit) Object.assign(data.swatches, LIVERY[figure]);
  settings.features = { ...data.portrait, ...data.wardrobe?.portrait, ...settings.features };
  const group = new GFX.Group(), body = new GFX.Group();
  group.name = data.name;
  body.position.y = data.offset;
  group.add(body);
  const skeleton = new Skeleton(data.rig);
  const textures = {};
  const hairMaps = prepareHair(data.groups);
  await Promise.all(Object.entries(data.textures).map(async ([key, encoded]) => {
    textures[key] = await picture(GFX, encoded, { hair: hairMaps.has(key), color: !/-(normal|orm)$/.test(key), most: textureSize });
  }));
  const atlases = outfit ? {} : Object.fromEntries(Object.entries(data.atlases).map(([key, atlas]) => [key, createAtlas(GFX, atlas, textureSize)]));
  const places = landmarks(data.rig), parts = data.groups.map((p) => part(GFX, p, atlases, textures, places, skeleton));
  const lidded = parts.find((p) => /^body\s+\/\s+Skin/.test(p.mesh.name));
  if (lidded) skeleton.lids = meetLids(lidded.surface, parts.filter((p) => /^body\s+\/\s+Brows/.test(p.mesh.name)).map((p) => p.surface), skeleton);
  for (const p of parts) body.add(p.mesh);
  outfit?.wear({ body, skeleton, textures });
  // The mask and the emblem go on the baked costume; the players have headgear of their own.
  const surface = (test) => parts.find((p) => test.test(p.mesh.name))?.surface;
  const worn = outfit ? null : createTrappings(GFX, { skin: surface(/^body\s+\/\s+Skin/), face: parts.find((p) => /^body\s+\/\s+Skin/.test(p.mesh.name)).mesh, suit: surface(/^body\s+\/\s+Suit/), crest: surface(/^crest\s+\/\s+Armor/).position.slice(), skeleton, body });
  if (data.wardrobe) worn?.offWhen((design) => design.Top !== data.wardrobe.defaults.Top);

  // A beard is the man's.
  const beards = figure === 'male' ? createBeard(GFX, { skin: surface(/^body\s+\/\s+Skin/), skeleton, body }) : null;
  // What hair that hangs has to lie over: all that is worn, or his suit (his cape is under it).
  const cuts = createCuts(GFX, { skin: surface(/^body\s+\/\s+Skin/), skeleton, body, tucked: () => !!outfit?.tucks, over: () => (outfit ? outfit.surfaces() : parts.filter((p) => p.mesh.visible && !p.cut && !/^body\s+\/\s+(Skin|Iris|Brows)/.test(p.mesh.name)).map((p) => p.surface)) });
  // His skin, and whatever of it other clothes show: the lips of each are what the shape that fills them out moves.
  const marks = createMarks(GFX, {
    skins: parts.flatMap((p, i) => (p.swatch === 'Skin' && data.groups[i].shapes['Lip volume'] ? [{ mesh: p.mesh, rest: p.surface, uv: p.uv, index: p.surface.index, lips: lipsOf(p.surface, data.groups[i].shapes['Lip volume'], p.seam) }] : [])),
    brows: (({ mesh, surface }) => ({ mesh, rest: surface }))(parts.find((p) => /^body\s+\/\s+Brows/.test(p.mesh.name))), eyes: (name) => textures[name + '_eye.png'], at: places,
  });
  const faces = parts.filter((p, i) => p.swatch === 'Skin' && data.groups[i].shapes['Lip volume']).map((p) => ({ mesh: p.mesh, rest: p.surface }));
  const piercings = createPiercings(GFX, { skins: faces, brows: parts.find((p) => /^body\s+\/\s+Brows/.test(p.mesh.name)).surface, at: places, body });
  // (As it was modeled, whatever the sliders say: that is what is drawn on.)
  const bare = parts.filter((p) => p.swatch === 'Skin').map(({ mesh, surface }) => ({ mesh, rest: { ...surface, position: surface.position.slice(), normal: surface.normal.slice(), count: surface.position.length / 3 } }));
  const tattoos = createTattoos(GFX, { skins: () => [...bare, ...outfit?.skins() ?? []], skeleton, at: places });
  const art = { iris: (design) => marks.iris(design), show(design) { marks.show(design); tattoos.show(design); piercings.show(design, !!outfit?.covered); } };
  const mouth = createMouth(GFX, { skeleton, body });

  const music = createMusic(GFX, {
    skeleton, root: group, parent: body, scale: () => body.scale.x,
    surfaces: () => [...parts.filter((p) => p.mesh.visible).map((p) => ({ ...p.surface })), ...outfit?.surfaces() ?? [], ...worn?.surfaces() ?? []],
  });
  let posed = {};
  const air = { amount: 0, time: 0, stream: 0, ground: 1, floor: -data.offset };
  const under = parts.filter((p) => /^(body \/ (Suit|Boots|Armor)|belt|cuffs)/.test(p.mesh.name.replace(/\s+/g, ' ')));
  for (const p of parts) if (p.mesh.name.endsWith('Mantle')) p.hangOver(parts.find((q) => /^cape\s+\/\s+Armor/.test(q.mesh.name)).surface, () => under.map((q) => q.surface), () => under.reduce((n, q) => n + q.surface.version, p.surface.version));
  function deform() {
    if (music.active) music.pose(posed, { L: hero.held('L'), R: hero.held('R') });
    // The very last word on the bones, after what is sat on, ridden or played: a pose set by hand (diorama.js's `turnedBy`).
    if (posed.adjust) { posed.adjust(skeleton); skeleton.compute(); }
    // (On a motorcycle the cape has the wind of that, and the machine under it.)
    const blown = music.air ? { ...air, ...music.air } : air;
    for (const part of parts) if (part.mesh.visible) part.deform(skeleton, blown);
    outfit?.deform();
    worn?.deform();
    beards?.deform();
    cuts.deform();
    tattoos.deform();
    piercings.deform();
    mouth.deform();
    music.lay();
  }

  function skin(after, state = posed) {
    posed = state;
    // Counter the trunk's pitch and roll so the cape still hangs down. (Bent forward, it lies along his back first.)
    const angle = (axis) => skeleton.bone('spine').rot[axis] + skeleton.bone('chest').rot[axis] + skeleton.bone('hips').rot[axis];
    const mantle = skeleton.bone('Mantle');
    // (In flight the air has it: it lies out along the back, clear of it.)
    const mix = state.from && state.from !== 'frozen' ? state.mix ?? 1 : 1, stream = streamOf(state) * mix + (mix < 1 ? streamOf(state.from) * (1 - mix) : 0);
    mantle.rot[0] = 0.084 - (angle(0) > 0 ? 0.12 : 0.94) * angle(0) * (1 - stream) + 0.06 * stream;
    const between = (f) => (mix < 1 ? f(state.from) * (1 - mix) : 0) + f(state) * mix;
    Object.assign(air, { amount: between((s) => airOf(s, stream)), time: state.time ?? 0, stream, ground: between(grounded) });
    mantle.rot[2] = -0.8 * angle(2);
    after?.(skeleton);
    for (const [key, [bones, much]] of Object.entries(SIZES)) { const more = hero.features[key]; if (more) for (const b of bones) skeleton.bone(b).scale.fill(1 + more * much); }
    skeleton.compute();
    // The last word on where the bones are, whatever put them there: for a game to keep him out of what he stands against.
    state.settle?.(skeleton);
    deform();
  }

  function dispose() {
    live.disposeDriver();
    music.dispose();
    group.parent?.remove(group);
    for (const { mesh, edges } of parts) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      edges?.dispose();
    }
    for (const map of Object.values(textures)) map?.dispose();
    for (const atlas of Object.values(atlases)) atlas.dispose();
    outfit?.dispose();
    worn?.dispose();
    beards?.dispose();
    cuts.dispose();
    marks.dispose();
    tattoos.dispose();
    piercings.dispose();
    mouth.dispose();
  }

  const animation = motion(skeleton, data.clips, data.height / FIGURES[data.sex].height, skin);
  const hero = creator(data, parts, group, body, skeleton, textures, atlases, () => { if (music.active) deform(); }, worn, beards, cuts, art);
  hero.customize({ ...settings, parts: { cape, crest, hair, ...settings.parts } });
  await hero.painted();
  animation.pose();
  Object.assign(hero, { name: data.name, figure, sex: data.sex, group, skeleton, dispose, steady: () => music.freeze() });
  const live = liveMotion(GFX, hero, body, animation, data.height / FIGURES[data.sex].height);
  Object.defineProperty(hero, 'instrument', { get: () => music.thing, enumerable: true });
  Object.defineProperty(hero, 'kit', { get: () => music.kit, enumerable: true });
  Object.defineProperty(hero, 'riding', { get: () => music.bike, enumerable: true });
  Object.defineProperty(hero, 'microphone', { get: () => music.microphone, enumerable: true });
  return Object.assign(hero, live.api, {
    /** Puts on an instrument (from instruments/), on its strap, the hands on it. */
    putOn(thing) {
      if (!isInstrument(thing)) throw new TypeError('Hero: putOn takes an instrument (from madness-engine/instruments)');
      music.put(thing);
      return hero.repose();
    },
    /** Sits down at a drum kit (from instruments/), a stick in each hand, or in a truck (vehicles/semi.js) or one of its `seats`, until `getUp`. */
    sitAt(kit) {
      if (!isSeat(kit)) throw new TypeError('Hero: sitAt takes a drum kit (from madness-engine/instruments), a truck with a cabin (from madness-engine/vehicles) or a seat (madness-engine/people/seat)');
      music.sit(kit, () => hero.repose());
      return hero.repose();
    },
    /** Gets up from it, back to where the hero was. */
    getUp() {
      return music.up() ? hero.repose() : hero;
    },
    /** Gets on a motorcycle (from vehicles/motorcycles.js), the hands on its bars and the feet up, until `getOff`. */
    ride(bike) {
      if (!isMotorcycle(bike)) throw new TypeError('Hero: ride takes a motorcycle (from madness-engine/vehicles/motorcycles)');
      music.ride(bike, () => hero.repose());
      return hero.repose();
    },
    /** Gets off it, back to where the hero was. */
    getOff() {
      return music.off() ? hero.repose() : hero;
    },
    /** Takes a loose microphone (from instruments/) in the `hand`, or steps up to one on a stand, which is set to the hero's mouth. */
    singAt(mic, { hand } = {}) {
      if (!isMicrophone(mic)) throw new TypeError('Hero: singAt takes a microphone (from madness-engine/instruments)');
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
