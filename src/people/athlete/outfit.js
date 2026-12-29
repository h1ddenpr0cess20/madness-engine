import { skinDual } from '../../models/rig.js';
import { noise } from '../../models/sdf.js';
import { skinMaterial, surfaceOf } from '../hero.js';
import { skinFace } from '../human/muscles.js';
import { bytes } from '../hero/maps.js';
import { sculptor } from '../hero/creator.js';
import { K, rack, skinOf, weld } from './cloth.js';
import { measure } from './body.js';
import { METALS } from '../../props/metalglobe.js';

/**
 * What an athlete wears, on the body: his gear's pieces (`parts`, football/gear.js) made into meshes, posed with his skeleton, refitted when
 * his figure changes, and recolored. Only what a change touches is made again.
 */

/** How each kind of thing takes the light: { bump: its weave, tile: how big one repeat is (m), depth, ...the material's own }. */
const FINISHES = {
  jersey: { bump: 'knit', tile: 0.012, depth: 0.00035, roughness: 0.62, sheen: 0.25 },
  mesh: { bump: 'holes', tile: 0.018, depth: 0.0009, roughness: 0.72, sheen: 0.25 },
  spandex: { bump: 'knit', tile: 0.006, depth: 0.00012, roughness: 0.46, sheen: 0.3 },
  stretch: { bump: 'knit', tile: 0.006, depth: 0.0002, roughness: 0.78, sheen: 0.2 },
  knit: { bump: 'ribs', tile: 0.008, depth: 0.0006, roughness: 0.9, sheen: 0.2 },
  terry: { bump: 'pebbles', tile: 0.012, depth: 0.0012, roughness: 1, sheen: 0.3 },
  cloth: { bump: 'ribs', tile: 0.004, depth: 0.0003, roughness: 0.85 },
  leather: { bump: 'pebbles', tile: 0.01, depth: 0.0002, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 },
  nylon: { bump: 'knit', tile: 0.005, depth: 0.00015, roughness: 0.66, sheen: 0.15 },
  wool: { bump: 'ribs', tile: 0.011, depth: 0.0007, roughness: 0.95, sheen: 0.25 },
  felt: { bump: 'pebbles', tile: 0.008, depth: 0.0003, roughness: 1, sheen: 0.3 },
  composite: { bump: 'pebbles', tile: 0.004, depth: 0.0001, roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.35 },
  'clear tape': { color: '#eef4f8', opacity: 0.4, roughness: 0.14, clearcoat: 1 },
  grip: { bump: 'pebbles', tile: 0.006, depth: 0.0004, roughness: 0.5 },
  foam: { bump: 'pebbles', tile: 0.01, depth: 0.0004, roughness: 0.95 },
  rubber: { roughness: 0.62 },
  plastic: { roughness: 0.38, clearcoat: 0.3 },
  metal: { roughness: 0.28, metalness: 0.95 },
  coated: { roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25 },
  greasepaint: { roughness: 0.85 },
  'shell Gloss': { roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 },
  'shell Matte': { roughness: 0.74 },
  'shell Metallic': { roughness: 0.36, metalness: 0.62, clearcoat: 1, clearcoatRoughness: 0.08 },
  'shell Chrome': { roughness: 0.07, metalness: 1 },
  'visor Clear': { color: '#eaf4ff', opacity: 0.16, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 },
  'visor Smoke': { color: '#0b0d11', opacity: 0.8, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 },
  'visor Gold': { color: '#e8a63a', opacity: 0.9, roughness: 0.1, metalness: 0.9 },
  'visor Ice': { color: '#58b4ff', opacity: 0.88, roughness: 0.1, metalness: 0.85, iridescence: 0.8 },
  decal: { print: true, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.1 },
  print: { print: true, roughness: 0.55 },
  striped: { roughness: 0.66, sheen: 0.2 },
  velvet: { bump: 'knit', tile: 0.004, depth: 0.0001, roughness: 0.55, sheen: 0.7 },
  satin: { roughness: 0.3, sheen: 0.4, clearcoat: 0.2, clearcoatRoughness: 0.4 },
  chiffon: { bump: 'ribs', tile: 0.004, depth: 0.0001, roughness: 0.5, sheen: 0.5 },
  tights: { bump: 'knit', tile: 0.003, depth: 0.00006, roughness: 0.42, sheen: 0.35 },
  illusion: { bump: 'holes', tile: 0.0035, depth: 0.00008, roughness: 0.6, sheen: 0.2 },
  'boot leather': { bump: 'pebbles', tile: 0.008, depth: 0.0001, roughness: 0.34, clearcoat: 0.4, clearcoatRoughness: 0.3 },
  crystal: { roughness: 0.04, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.6 },
  card: { print: true, roughness: 0.25, clearcoat: 0.8 },
  pressure: { bump: 'knit', tile: 0.005, depth: 0.0002, roughness: 0.7, sheen: 0.3 },
  bellows: { bump: 'ribs', tile: 0.006, depth: 0.0004, roughness: 0.8, sheen: 0.15 },
  polished: { roughness: 0.2, metalness: 1 },
  // Lit from inside, in its own color.
  glow: { glow: 1.6, roughness: 0.4 },
};

// Plate, in any of the engine's metals: beaten out by hand, so its planishing shows; its edges and rivets filed smooth.
for (const [name, { color, roughness }] of Object.entries(METALS)) {
  FINISHES[`plate ${name}`] = { color, bump: 'hammered', tile: 0.045, depth: 0.0005, roughness: Math.min(0.62, roughness + 0.08), metalness: 1 };
  FINISHES[`trim ${name}`] = { color, roughness: Math.min(0.55, roughness + 0.02), metalness: 1 };
}

const WEAVES = {
  hammered: (u, v) => { let least = 9; for (let i = 0; i < 9; i++) { const x = (i * 0.381 + 0.13) % 1, y = (i * 0.617 + 0.29) % 1; least = Math.min(least, Math.hypot(((u - x + 1.5) % 1) - 0.5, ((v - y + 1.5) % 1) - 0.5)); } return Math.min(1, (least / 0.24) ** 2); },
  knit: (u, v) => 0.5 + 0.25 * Math.sin(u * 4 * Math.PI * 2) + 0.25 * Math.sin((v * 4 + u * 4) * Math.PI * 2),
  ribs: (u) => 0.5 + 0.5 * Math.cos(u * 3 * Math.PI * 2),
  holes: (u, v) => { const d = (a, b) => Math.hypot(((u - a + 1.5) % 1) - 0.5, ((v - b + 1.5) % 1) - 0.5); return Math.min(1, Math.max(0, (Math.min(d(0, 0), d(0.5, 0.5)) - 0.17) * 9)); },
  pebbles: (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2; return 0.5 + 0.7 * noise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + Math.cos(b) * 2, Math.sin(b) * 2 + 3); },
};

/** The weaves, each made when it is first asked for: `weaver(GFX)('knit')`, and `dispose()` for them all. */
export function weaver(GFX) {
  const weaves = new Map();
  const weave = (name) => {
    if (!weaves.has(name)) {
      const n = 64, pixels = new Uint8Array(n * n * 4);
      for (let i = 0; i < n * n; i++) {
        const v = Math.round(255 * Math.min(1, Math.max(0, WEAVES[name]((i % n) / n, Math.floor(i / n) / n))));
        pixels.set([v, v, v, 255], 4 * i);
      }
      const map = new GFX.DataTexture(pixels, n, n);
      map.wrapS = map.wrapT = GFX.RepeatWrapping;
      map.generateMipmaps = true;
      map.minFilter = GFX.LinearMipmapLinearFilter;
      map.needsUpdate = true;
      weaves.set(name, map);
    }
    return weaves.get(name);
  };
  return Object.assign(weave, { dispose() { for (const map of weaves.values()) map.dispose(); weaves.clear(); } });
}

/** How big one repeat of a finish's weave is (m), or none: what `wovenUv` lays it out by. */
export const tileOf = (finish) => FINISHES[finish]?.tile ?? null;
/** What `finish` is made of, in white (or its own color): `weave` is a `weaver`. For the gear, and for whoever bakes it and wants it back as it was. */
export function finishMaterial(GFX, finish, weave, name = finish) {
  const { bump, depth, print, opacity, glow, color, sheen = 0, ...look } = FINISHES[finish];
  delete look.tile;
  const m = new GFX.MeshPhysicalMaterial({ name, side: GFX.DoubleSide, metalness: 0, ...look });
  if (sheen) { m.sheen = sheen; m.sheenRoughness = 0.5; }
  if (bump) { m.bumpMap = weave(bump); m.bumpScale = depth; }
  if (color) m.color.set(color);
  if (glow) m.emissiveIntensity = glow;
  if (opacity) Object.assign(m, { transparent: true, opacity, depthWrite: false });
  if (print) Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return m;
}
/** Where a garment's weave lies on it: round and up, without a seam. */
export function wovenUv(position, normal, tile) {
  const uv = new Float32Array(position.length / 3 * 2);
  for (let i = 0; i < uv.length / 2; i++) {
    const x = Math.abs(position[3 * i]), y = position[3 * i + 1], z = position[3 * i + 2];
    uv[2 * i] = (x + z * Math.sign(normal[3 * i] * position[3 * i] || 1)) / tile;
    uv[2 * i + 1] = (y - 0.4 * x) / tile;
  }
  return uv;
}

const HEX = /^#[\da-f]{6}$/i;

/** The points of a piece (`P`, where they are at rest) that are pulled straight between their bones, not kept round, and by how much of the way: `by(x, y, z, w)`, `w(b)` how much of the point goes with bone `b`. */
function tautOf(P, { skinIndex: I, skinWeight: W }, by) {
  const which = [], much = [];
  for (let i = 0; i < P.length / 3; i++) {
    const v = by(P[3 * i], P[3 * i + 1], P[3 * i + 2], (b) => { let s = 0; for (let k = 0; k < 4; k++) if (I[4 * i + k] === b) s += W[4 * i + k]; return s; });
    if (v > 0.001) { which.push(i); much.push(v); }
  }
  return { which, much };
}

/**
 * Pulls those points from where skinDual put them toward the straight mean of where their bones do. skinDual swings what is shared by two bones round
 * the joint at its full distance from it, which keeps the top of a shoulder round but throws the cloth under a raised arm out to the side.
 */
function tighten({ position: P, normal: N, skinIndex: I, skinWeight: W }, { which, much }, { matrices: M }, position, normal) {
  for (let j = 0; j < which.length; j++) {
    const v = 3 * which[j], q = 4 * which[j], k = much[j];
    for (let c = 0; c < 3; c++) {
      let at = 0, way = 0;
      for (let b = 0; b < 4; b++) {
        const w = W[q + b], o = 12 * I[q + b] + 4 * c; if (!w) continue;
        at += w * (M[o] * P[v] + M[o + 1] * P[v + 1] + M[o + 2] * P[v + 2] + M[o + 3]); way += w * (M[o] * N[v] + M[o + 1] * N[v + 1] + M[o + 2] * N[v + 2]);
      }
      position[v + c] += (at - position[v + c]) * k; normal[v + c] += (way - normal[v + c]) * k;
    }
    const l = Math.hypot(normal[v], normal[v + 1], normal[v + 2]) || 1; for (let c = 0; c < 3; c++) normal[v + c] /= l;
  }
}

/**
 * @param {object} data The hero's baked data (hero.js).
 * @param {object} options `parts`: each part of the gear, what builds it and which choices it is built `from`; `lift`: how
 *   far his shoes stand him off the ground (m, at rest) past the hero's own; `arms`: his bare arms' surface, and `legs` his legs', if he shows them.
 */
export function createOutfit(GFX, data, { arms, legs = null, parts, lift = 0 }) {
  // What of the hero's body the gear is cut from. His suit, boots and trappings are not worn.
  const group = (test) => data.groups.find((g) => test.test(g.name));
  const kept = ['face', 'suit', 'arms', 'boots', 'legs'];
  const sources = [group(/^body\s+\/\s+Skin/), group(/^body\s+\/\s+Suit/), arms, group(/^body\s+\/\s+Boot/), ...(legs ? [legs] : [])].map((g) => ({ data: g, ...surfaceOf(g) }));
  data.groups = data.groups.filter((g) => g.name.startsWith('hair') || /^body\s+\/\s+(Skin|Iris|Brows)/.test(g.name));

  let base = 0;
  const at = {};
  sources.forEach((s, i) => { at[kept[i]] = s.base = base; base += s.rest.position.length / 3; });
  const all = (Type, size, from) => { const out = new Type(base * size); for (const s of sources) out.set(from(s), s.base * size); return out; };
  const still = { position: all(Float32Array, 3, (s) => s.rest.position), normal: all(Float32Array, 3, (s) => s.rest.normal) };
  const now = { position: still.position.slice(), normal: still.normal.slice() };
  const uvs = all(Float32Array, 2, (s) => s.uv);
  const skin = { skinIndex: all(Uint8Array, 4, (s) => s.rest.skinIndex), skinWeight: all(Float32Array, 4, (s) => s.rest.skinWeight) };
  const sculpts = sources.map((s) => sculptor(s.rest, s.data.shapes, bytes));
  const neutral = Object.fromEntries(Object.entries(data.limits).map(([k, r]) => [k, r[2]]));
  const listed = (name, every = 1) => { const s = sources[kept.indexOf(name)]; return Array.from({ length: Math.floor(s.rest.position.length / 3 / every) }, (_, i) => s.base + i * every); };
  const piece = (name, options) => { const s = sources[kept.indexOf(name)]; return weld({ ...s.rest, index: s.index }, s.base, options); };

  let parent, body, textures, design = null;
  const made = new Map(), weave = weaver(GFX), materials = new Map();

  function wear(on) {
    parent = on.body;
    textures = on.textures;
    const { skeleton } = on, [face, suit] = sources, n = suit.base;
    body = measure({
      ...skin, skeleton, bones: skeleton.names.length, ground: -data.offset - lift,
      suit: piece('suit'), face: piece('face'), arms: piece('arms'), bareArms: piece('arms', { merge: false }), ...(legs && { bareLegs: piece('legs', { merge: false }) }),
      // The two together: they meet round the neck.
      neck: weld({
        position: still.position.subarray(0, 3 * n + suit.rest.position.length), normal: still.normal,
        index: [...face.index, ...Array.from(suit.index, (i) => i + n)],
      }),
      hang: rack(still.position, [...listed('suit', 3), ...listed('boots', 2)]),
      onFace: rack(still.position, listed('face', 2)),
    });
  }

  /** The material of `finish` in `color` (a design's color, or its own), one for all that share it. */
  function material(finish, color) {
    const key = `${finish}|${color}`;
    if (!materials.has(key)) materials.set(key, dyed(finish, color));
    return materials.get(key);
  }
  function dyed(finish, color) {
    let m;
    if (finish === 'skin') {
      m = skinMaterial(GFX, 'Arms', textures[arms.map] ?? null, textures);
    } else {
      const { print, color: own } = FINISHES[finish];
      m = finishMaterial(GFX, finish, weave, `${finish} ${color ?? ''}`);
      m.userData.fixed = Boolean(own || print || finish === 'striped');
    }
    return m;
  }

  function sew(item) {
    const { piece: p, name, finish, color, bone = null, uv, art, taut } = item, n = p.pos.length / 3;
    const rest = { position: new Float32Array(3 * n), normal: new Float32Array(3 * n), ...skinOf(p, skin, body.bones, bone === null ? null : body.skeleton.index.get(bone)) };
    if (finish === 'greasepaint') rest.over = sources[0].rest;
    const pulled = taut ? tautOf(p.pos, rest, taut) : null;
    let map = new Float32Array(2 * n);
    if (finish === 'skin') {
      for (let i = 0; i < n; i++) for (let a = 0; a < K; a++) for (let c = 0; c < 2; c++) map[2 * i + c] += p.share[K * i + a] * uvs[2 * p.src[K * i + a] + c];
    } else if (uv) {
      for (let i = 0; i < n; i++) map.set(uv(p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2]), 2 * i);
    } else if (FINISHES[finish].tile) map = wovenUv(p.pos, p.nor, FINISHES[finish].tile);
    const geometry = new GFX.BufferGeometry();
    const position = new GFX.BufferAttribute(new Float32Array(3 * n), 3), normal = new GFX.BufferAttribute(new Float32Array(3 * n), 3);
    const index = n > 65535 ? Uint32Array.from(p.idx) : Uint16Array.from(p.idx);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('uv', new GFX.BufferAttribute(map, 2));
    geometry.setIndex(new GFX.BufferAttribute(index, 1));
    geometry.boundingSphere = new GFX.Sphere(new GFX.Vector3(0, 1, 0), 3);
    // A print has a material of its own, for its own picture.
    const mesh = new GFX.Mesh(geometry, art ? dyed(finish, null) : material(finish, color));
    mesh.name = name;
    mesh.castShadow = (!art || finish === 'striped') && !finish.startsWith('visor');
    mesh.receiveShadow = true;
    if (art) mesh.visible = false;
    const surface = { ...rest, index, posed: position.array, version: 0 };
    // (For whatever bakes him: how it lies at rest, and the bones it goes with.)
    mesh.userData.surface = surface;
    return {
      mesh, art, surface, worn: (!art || finish === 'striped') && bone === null,
      fit() {
        for (let i = 0; i < n; i++) {
          for (let c = 0; c < 3; c++) {
            let d = 0, e = 0;
            for (let a = 0; a < K; a++) {
              const v = 3 * p.src[K * i + a] + c, s = p.share[K * i + a];
              if (s) { d += s * (now.position[v] - still.position[v]); e += s * (now.normal[v] - still.normal[v]); }
            }
            rest.position[3 * i + c] = p.pos[3 * i + c] + d;
            rest.normal[3 * i + c] = p.nor[3 * i + c] + e;
          }
        }
        surface.version++;
      },
      deform() {
        // (What is painted on his face goes with the muscles under it.)
        (rest.over ? skinFace : skinDual)(rest, body.skeleton, position.array, normal.array);
        if (pulled) tighten(rest, pulled, body.skeleton, position.array, normal.array);
        position.needsUpdate = normal.needsUpdate = true;
      },
      drop() {
        parent.remove(mesh);
        geometry.dispose();
        if (art) { mesh.material.map?.dispose(); mesh.material.dispose(); }
      },
    };
  }

  function print({ mesh, art }, colors) {
    // (There is nothing to paint on in a headless simulation.)
    if (typeof document === 'undefined') return;
    const map = new GFX.CanvasTexture(art(colors));
    map.colorSpace = GFX.SRGBColorSpace;
    mesh.material.map?.dispose();
    mesh.material.map = map;
    mesh.material.needsUpdate = true;
    mesh.visible = true;
  }

  const pieces = () => [...made.values()].flat();

  return {
    wear,
    /** Dresses him as `next` says: { gear, colors, number, nameplate, features }. */
    dress(next) {
      const say = (key) => next.gear[key] ?? next[key];
      const reshaped = !design || Object.keys(neutral).some((k) => next.features[k] !== design.features[k]);
      if (reshaped) {
        sculpts.forEach((sculpt, i) => {
          const s = sources[i];
          sculpt({ ...neutral, ...next.features }, neutral);
          now.position.set(s.rest.position, 3 * s.base);
          now.normal.set(s.rest.normal, 3 * s.base);
        });
      }
      const recolored = !design || Object.keys(next.colors).some((k) => next.colors[k] !== design.colors[k]);
      for (const [name, { build, from }] of Object.entries(parts)) {
        const stale = !design || from.some((k) => say(k) !== (design.gear[k] ?? design[k]));
        if (stale) {
          for (const piece of made.get(name) ?? []) piece.drop();
          made.set(name, build(body, next).filter(({ piece }) => piece.idx.length).map(sew));
          for (const { mesh } of made.get(name)) { mesh.userData.part = name; parent.add(mesh); }
        }
        for (const piece of made.get(name)) {
          if (stale || reshaped) { piece.fit(); piece.deform(); }
          if (piece.art && (stale || recolored)) print(piece, next.colors);
        }
      }
      for (const [key, m] of materials) {
        const color = key.slice(key.indexOf('|') + 1);
        if (m.userData.fixed) continue;
        if (color === 'Skin') m.color.set(next.colors.Skin);
        else m.color.set(HEX.test(color) ? color : next.colors[color]);
        if (key.startsWith('glow|')) m.emissive.copy(m.color);
      }
      design = { ...next, gear: { ...next.gear }, colors: { ...next.colors }, features: { ...next.features } };
    },
    deform() { for (const piece of pieces()) piece.deform(); },
    surfaces: () => pieces().filter((p) => p.worn).map((p) => ({ ...p.surface })),
    /** How far out and how far ahead what he wears comes at `y`, at rest, his arms left out. */
    girth(y) {
      const out = { side: 0, front: 0 }, { sets } = body;
      for (const { surface, worn } of pieces()) {
        if (!worn) continue;
        const { position: P, skinIndex: I, skinWeight: W } = surface;
        for (let i = 0; i < P.length / 3; i++) {
          if (Math.abs(P[3 * i + 1] - y) > 0.03) continue;
          let arm = 0;
          for (let b = 0; b < 4; b++) if (sets.arm.has(I[4 * i + b])) arm += W[4 * i + b];
          if (arm > 0.25) continue;
          out.side = Math.max(out.side, Math.abs(P[3 * i]));
          if (Math.abs(P[3 * i]) < 0.06) out.front = Math.max(out.front, P[3 * i + 2]);
        }
      }
      return out;
    },
    /** What is worn, as it is at rest, and which bones are the arms': see room.js. */
    worn: () => [pieces().filter((p) => p.worn).map((p) => p.surface), body.sets.arm],
    meshes: () => pieces().map((p) => p.mesh),
    dispose() {
      for (const piece of pieces()) piece.drop();
      made.clear();
      for (const m of materials.values()) m.dispose();
      weave.dispose();
    },
  };
}
