/**
 * Birds, modeled feather by feather in Blender's Python (scripts/wildlife) at their own size, in meters. They face +z. A perched one
 * stands with its feet round a perch whose top is at y = 0 (`info.stand.round` is its radius); a flying one is about its own middle.
 */
import { assemble, oneOf, partsOf, picturesOf } from './creature.js';

/** The species, each with its names, how often it beats its wings (a second), and how far: up and down from level, in radians. */
export const BIRDS = Object.freeze({
  cardinal: { label: 'Northern cardinal', latin: 'Cardinalis cardinalis', beat: 10, swing: 0.85 },
  'blue jay': { label: 'Blue jay', latin: 'Cyanocitta cristata', beat: 6, swing: 0.75 },
  robin: { label: 'American robin', latin: 'Turdus migratorius', beat: 8, swing: 0.8 },
  kingfisher: { label: 'Common kingfisher', latin: 'Alcedo atthis', beat: 11, swing: 0.8 },
  hummingbird: { label: 'Ruby-throated hummingbird', latin: 'Archilochus colubris', beat: 53, swing: 1.05, hovers: true },
  macaw: { label: 'Scarlet macaw', latin: 'Ara macao', beat: 4.5, swing: 0.6 },
  'barn owl': { label: 'Barn owl', latin: 'Tyto alba', beat: 3.6, swing: 0.62 },
  'bald eagle': { label: 'Bald eagle', latin: 'Haliaeetus leucocephalus', beat: 2.8, swing: 0.5 },
});
export const BIRD_KINDS = Object.freeze(Object.keys(BIRDS));
export const BIRD_POSES = Object.freeze(['perched', 'flying']);

const LOAD = {
  cardinal: { pictures: () => import('./data/cardinal-pictures.js'), perched: () => import('./data/cardinal-perched.js'), flying: () => import('./data/cardinal-flying.js') },
  'blue jay': { pictures: () => import('./data/blue-jay-pictures.js'), perched: () => import('./data/blue-jay-perched.js'), flying: () => import('./data/blue-jay-flying.js') },
  robin: { pictures: () => import('./data/robin-pictures.js'), perched: () => import('./data/robin-perched.js'), flying: () => import('./data/robin-flying.js') },
  kingfisher: { pictures: () => import('./data/kingfisher-pictures.js'), perched: () => import('./data/kingfisher-perched.js'), flying: () => import('./data/kingfisher-flying.js') },
  hummingbird: { pictures: () => import('./data/hummingbird-pictures.js'), perched: () => import('./data/hummingbird-perched.js'), flying: () => import('./data/hummingbird-flying.js') },
  macaw: { pictures: () => import('./data/macaw-pictures.js'), perched: () => import('./data/macaw-perched.js'), flying: () => import('./data/macaw-flying.js') },
  'barn owl': { pictures: () => import('./data/barn-owl-pictures.js'), perched: () => import('./data/barn-owl-perched.js'), flying: () => import('./data/barn-owl-flying.js') },
  'bald eagle': { pictures: () => import('./data/bald-eagle-pictures.js'), perched: () => import('./data/bald-eagle-perched.js'), flying: () => import('./data/bald-eagle-flying.js') },
};

function materialsOf(GFX, kind, { map, normalMap }) {
  const make = (name, options) => Object.assign(new GFX.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, ...options }), { name: `${kind} ${name}` });
  // (A hummingbird's feathers shine: their color is in how they are built.)
  const shiny = kind === 'hummingbird' ? { roughness: 0.4, metalness: 0.3 } : { roughness: 0.66, metalness: 0 };
  const feathers = make('feathers', { ...shiny, map, normalMap, normalScale: 0.6, side: GFX.DoubleSide, alphaTest: map ? 0.45 : 0 });
  return { feathers, bare: make('skin', { roughness: 0.55 }), bill: make('bill', { roughness: 0.42 }), eye: make('eye', { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }) };
}

/**
 * @param {object} GFX the engine
 * @param {object} [options]
 * @param {string} [options.kind] a name of BIRD_KINDS
 * @param {'perched'|'flying'} [options.pose]
 * @returns {Promise<object>} `{ group, bones, materials, info, update(seconds, { flap }), look(yaw, pitch), dispose() }`
 */
export async function createBird(GFX, { kind = 'cardinal', pose = 'perched' } = {}) {
  oneOf(kind, BIRD_KINDS, 'bird'); oneOf(pose, BIRD_POSES, 'bird pose');
  const spec = BIRDS[kind], load = LOAD[kind];
  const [model, pictures] = await Promise.all([partsOf(GFX, `${kind} ${pose}`, load[pose]), picturesOf(GFX, kind, load.pictures)]);
  const materials = materialsOf(GFX, kind, pictures), { group, bones } = assemble(GFX, `${kind} ${pose}`, model, materials);
  const { info } = model;
  if (pose === 'perched') bones.body.position.y -= info.stand.at[1];
  const rest = bones.body.position.clone();
  let phase = 0, time = 0, glance = 0, wait = 1.5, chance = 1;
  const roll = () => { chance = (Math.imul(chance, 1103515245) + 12345) >>> 0; return (chance >>> 8) / 0xffffff; };
  let aim = [0, 0], held = false;
  const bird = {
    group, bones, materials, info: { ...info, ...spec, kind, pose },
    /** Moves it on by `seconds`: a flying bird beats its wings, `flap` of the way (0: it glides); a perched one breathes, and looks about in quick turns. */
    update(seconds, { flap = 1 } = {}) {
      time += seconds;
      if (pose === 'flying') {
        phase += seconds * spec.beat * 2 * Math.PI;
        const s = Math.sin(phase), late = Math.sin(phase - 0.9), rising = Math.max(0, Math.cos(phase - 0.3));
        for (const [side, m] of [['left', 1], ['right', -1]]) {
          const arm = bones[`arm ${side}`].rotation, fore = bones[`forearm ${side}`].rotation, hand = bones[`hand ${side}`].rotation;
          if (spec.hovers) {
            // It sweeps its stiff wings forward and back, and turns them over at each end.
            arm.set(0.5 * Math.cos(phase) * flap, -m * 0.95 * s * flap, m * 0.12 * flap);
          } else {
            arm.set(-0.10 * Math.cos(phase) * flap, 0, m * (spec.swing * 0.62 * s + 0.06) * flap);
            // (The wing is drawn in and the hand trails as it comes up.)
            fore.set(0, m * 0.16 * rising * flap, m * (spec.swing * 0.22 * late - 0.16 * rising) * flap);
            hand.set(0, m * 0.34 * rising * flap, m * (spec.swing * 0.30 * late - 0.22 * rising) * flap);
          }
        }
        const heave = spec.hovers ? 0 : -0.035 * (info.high[2] - info.low[2]) * s * flap;
        bones.body.position.y = rest.y + heave;
        bones.tail.rotation.x = 0.05 * Math.sin(phase - 0.6) * flap;
      } else {
        bones.body.scale.setScalar(1 + 0.004 * Math.sin(time * 5));
        if (!held && (wait -= seconds) < 0) { aim = [(roll() - 0.5) * 1.1, (roll() - 0.5) * 0.35]; wait = 0.5 + 2.8 * roll(); }
        glance = Math.min(1, seconds * 16);
        bones.head.rotation.y += (aim[0] - bones.head.rotation.y) * glance;
        bones.head.rotation.x += (aim[1] - bones.head.rotation.x) * glance;
      }
      return bird;
    },
    /** Has it look `yaw` to its left and `pitch` down, in radians, until told otherwise: `look()` lets it look where it likes. */
    look(yaw, pitch = 0) {
      held = yaw !== undefined;
      if (held) { aim = [yaw, pitch]; if (pose === 'flying') bones.head.rotation.set(pitch, yaw, 0); }
      return bird;
    },
    /** Lets go of its materials. (Its geometry and pictures are shared by every bird of the kind, and kept.) */
    dispose() { for (const m of Object.values(materials)) m.dispose(); group.removeFromParent?.(); },
  };
  return bird;
}
