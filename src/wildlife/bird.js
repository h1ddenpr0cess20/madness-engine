/**
 * Birds, modeled feather by feather in Blender's Python (scripts/wildlife) at their own size, in meters. They face +z. A perched one
 * stands with its feet round a perch along x whose top is at y = z = 0 (`info.stand.round` is its radius); a flying one is about its own middle.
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
  const shiny = kind === 'hummingbird' ? { roughness: 0.38, metalness: 0.28, iridescence: 0.22, iridescenceThicknessRange: [100, 320] } : { roughness: 0.72, specularIntensity: 0.55 };
  const feathers = make('feathers', { ...shiny, map, normalMap, normalScale: 0.8, sheen: 0.16, sheenColor: '#b1a697', sheenRoughness: 0.7, side: GFX.DoubleSide, alphaTest: map ? 0.45 : 0 });
  return { feathers, bare: make('skin', { roughness: 0.55 }), bill: make('bill', { roughness: 0.42 }), eye: make('eye', { roughness: 0.12, specularIntensity: 0.35, clearcoat: 0.55, clearcoatRoughness: 0.055 }) };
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
  const { body, head, tail } = bones, flying = pose === 'flying';
  if (!flying) {
    body.position.y -= info.stand.at[1];
    body.position.z -= info.stand.at[2];
  }
  const rest = body.position.clone();
  // Smaller birds breathe more quickly. Vary the timing of blinks and glances
  // with size too, keeping each pose repeatable when the clock is scrubbed.
  const cadence = Math.min(1.8, (0.22 / (info.high[2] - info.low[2])) ** 0.32);
  const sides = ['left', 'right'].map((side, i) => {
    const m = i ? -1 : 1, [x, y, z] = info.lid;
    return {
      m, lid: bones[`lid ${side}`], axis: new GFX.Vector3(x, m * y, m * z),
      arm: bones[`arm ${side}`], fore: bones[`forearm ${side}`], hand: bones[`hand ${side}`],
    };
  });
  let time = 0, aim = null, turn = null;
  const smooth = (x) => x * x * (3 - 2 * x);

  function fly(flap) {
    const phase = time * spec.beat * 2 * Math.PI;
    const s = Math.sin(phase), c = Math.cos(phase);
    // Fold on the recovery stroke, then extend the wrist before the power stroke.
    const recovery = Math.max(0, Math.cos(phase + 0.12)) ** 2;
    for (const { m, arm, fore, hand } of sides) {
      if (spec.hovers) {
        // Bring the wing out of the pitched body's plane, then sweep in a shallow
        // figure eight. Twist about the span, so the tips turn over without jumping.
        const twist = -0.49 + 1.02 * Math.tanh(1.8 * c);
        arm.rotation.set(twist * flap, -m * spec.swing * s * flap, m * (0.12 + 0.14 * Math.sin(2 * phase)) * flap, 'YXZ');
      } else {
        const lift = spec.swing * flap;
        arm.rotation.set(-0.13 * c * flap, m * 0.07 * s * flap, m * (0.76 * s + 0.07) * lift);
        fore.rotation.set(0, -m * 0.15 * recovery * flap, m * (0.20 * Math.sin(phase - 0.55) - 0.17 * recovery) * lift);
        hand.rotation.set(-0.15 * c * flap, m * 0.51 * recovery * flap, m * (0.32 * Math.sin(phase - 1.05) - 0.26 * recovery) * lift);
      }
    }
    const pitch = spec.hovers ? 0 : 0.042 * c * flap;
    body.rotation.x = pitch;
    body.position.y = rest.y - (spec.hovers ? 0.003 : 0.027) * (info.high[2] - info.low[2]) * s * flap;
    tail.rotation.x = 0.085 * Math.sin(phase - 0.65) * flap - pitch;
    if (!aim) head.rotation.x = -pitch;
  }

  function perch() {
    // Breathe about the contact point. The feet stay centered around the branch.
    const cycle = time * 4.1 * cadence;
    const breath = Math.sin(cycle) + 0.22 * Math.sin(cycle * 2);
    body.scale.y = 1 + 0.006 * breath;
    body.position.y = rest.y * body.scale.y;
    tail.rotation.x = 0.024 * Math.sin(time * 2.1) - 0.014 * breath;

    // Short, eased saccades between held directions, independent of frame rate.
    const beat = time / (2.1 - 0.65 * cadence) + 0.12 * Math.sin(time * 1.61), i = Math.floor(beat);
    const f = smooth(Math.max(0, (beat - i - 0.90) * 10));
    const glance = (rate) => Math.sin(i * rate) * (1 - f) + Math.sin((i + 1) * rate) * f;
    const yaw = aim?.yaw ?? 0.44 * glance(2.37);
    const pitch = aim?.pitch ?? 0.12 * glance(3.81) + 0.018 * breath;
    const roll = aim ? 0 : 0.07 * glance(1.67);
    if (turn && time < turn.start + 0.14) {
      const t = smooth(Math.max(0, (time - turn.start) / 0.14));
      head.rotation.set(turn.pitch + t * (pitch - turn.pitch), turn.yaw + t * (yaw - turn.yaw), turn.roll + t * (roll - turn.roll), 'YXZ');
    } else head.rotation.set(pitch, yaw, roll, 'YXZ');
  }

  const bird = {
    group, bones, materials, info: { ...info, ...spec, kind, pose },
    /** Advance by seconds. A flying bird glides at flap = 0 and beats fully at 1. */
    update(seconds, { flap = 1 } = {}) {
      time = Math.max(0, time + seconds);
      if (flying) fly(Math.min(1, Math.max(0, flap)));
      else perch();
      const blink = Math.max(0, 1 - Math.abs((time % (4.5 - 0.7 * cadence)) - (3.25 - 0.45 * cadence)) / 0.085);
      for (const { lid, axis } of sides) lid.setRotationFromAxisAngle(axis, -2.32 * smooth(blink));
      return bird;
    },
    /** Look left by yaw and down by pitch in radians. look() releases the gaze. */
    look(yaw, pitch = 0) {
      aim = yaw === undefined ? null : { yaw, pitch };
      if (flying) head.rotation.set(aim?.pitch ?? -body.rotation.x, aim?.yaw ?? 0, 0, 'YXZ');
      else turn = { start: time, pitch: head.rotation.x, yaw: head.rotation.y, roll: head.rotation.z };
      return bird;
    },
    /** Lets go of its materials. (Its geometry and pictures are shared by every bird of the kind, and kept.) */
    dispose() { for (const m of Object.values(materials)) m.dispose(); group.removeFromParent?.(); },
  };
  return bird;
}
