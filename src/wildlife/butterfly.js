/**
 * Butterflies at their own size, in meters: their wings cut from photographs of museum specimens, above and below, and their bodies
 * modeled to those (scripts/wildlife). They face +z, and stand on y = 0. Whose the photographs are, and the license that comes
 * with them (CC BY-SA 4.0), is in docs/wildlife.md: say so wherever these are shown.
 */
import { assemble, oneOf, partsOf, picturesOf } from './creature.js';

/** The species, each with its names and how often it beats its wings (a second). */
export const BUTTERFLIES = Object.freeze({
  monarch: { label: 'Monarch', latin: 'Danaus plexippus', beat: 9 },
  peacock: { label: 'European peacock', latin: 'Aglais io', beat: 12 },
  'blue morpho': { label: 'Blue morpho', latin: 'Morpho menelaus', beat: 6, shine: true, hindSweep: -0.20 },
  'scarce swallowtail': { label: 'Scarce swallowtail', latin: 'Iphiclides podalirius', beat: 9 },
  'red admiral': { label: 'Red admiral', latin: 'Vanessa atalanta', beat: 13 },
  apollo: { label: 'Small apollo', latin: 'Parnassius phoebus', beat: 9 },
  'glassy bluebottle': { label: 'Glassy bluebottle', latin: 'Graphium cloanthus', beat: 13 },
  'emerald cattleheart': { label: 'Emerald-patched cattleheart', latin: 'Parides sesostris', beat: 9 },
});
export const BUTTERFLY_KINDS = Object.freeze(Object.keys(BUTTERFLIES));
export const BUTTERFLY_POSES = Object.freeze(['open', 'closed', 'flying']);

const LOAD = {
  monarch: { pictures: () => import('./data/monarch-pictures.js'), model: () => import('./data/monarch.js') },
  peacock: { pictures: () => import('./data/peacock-pictures.js'), model: () => import('./data/peacock.js') },
  'blue morpho': { pictures: () => import('./data/blue-morpho-pictures.js'), model: () => import('./data/blue-morpho.js') },
  'scarce swallowtail': { pictures: () => import('./data/scarce-swallowtail-pictures.js'), model: () => import('./data/scarce-swallowtail.js') },
  'red admiral': { pictures: () => import('./data/red-admiral-pictures.js'), model: () => import('./data/red-admiral.js') },
  apollo: { pictures: () => import('./data/apollo-pictures.js'), model: () => import('./data/apollo.js') },
  'glassy bluebottle': { pictures: () => import('./data/glassy-bluebottle-pictures.js'), model: () => import('./data/glassy-bluebottle.js') },
  'emerald cattleheart': { pictures: () => import('./data/emerald-cattleheart-pictures.js'), model: () => import('./data/emerald-cattleheart.js') },
};

function materialsOf(GFX, kind, { map, normalMap }) {
  const make = (name, options) => Object.assign(new GFX.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, ...options }), { name: `${kind} ${name}` });
  // (The morpho's blue is made by the build of its scales, and has something of a metal's shine.)
  const scales = BUTTERFLIES[kind].shine
    ? { roughness: 0.42, metalness: 0.28, iridescence: 0.35, iridescenceThicknessRange: [100, 325] }
    : { roughness: 0.74, specularIntensity: 0.46 };
  const wings = make('wings', { ...scales, map, normalMap, normalScale: 0.42, alphaTest: map ? 0.64 : 0 });
  return { wings, body: make('body', { roughness: 0.6 }), eyes: make('eyes', { roughness: 0.16, clearcoat: 0.4 }), fur: make('fur', { roughness: 0.75, side: GFX.DoubleSide }) };
}

/**
 * @param {object} GFX the engine
 * @param {object} [options]
 * @param {string} [options.kind] a name of BUTTERFLY_KINDS
 * @param {'open'|'closed'|'flying'} [options.pose] at rest with its wings spread or shut over its back, or in the air
 * @returns {Promise<object>} `{ group, bones, materials, info, setWings(open), setPose(pose), update(seconds), dispose() }`
 */
export async function createButterfly(GFX, { kind = 'monarch', pose = 'open' } = {}) {
  oneOf(kind, BUTTERFLY_KINDS, 'butterfly'); oneOf(pose, BUTTERFLY_POSES, 'butterfly pose');
  const spec = BUTTERFLIES[kind], load = LOAD[kind];
  const [model, pictures] = await Promise.all([partsOf(GFX, kind, load.model), picturesOf(GFX, kind, load.pictures)]);
  const materials = materialsOf(GFX, kind, pictures), { group, bones } = assemble(GFX, kind, model, materials), { info } = model;
  const { body } = bones, rest = body.position.clone();
  let now = pose, time = 0;
  // Sweep in the wing's own plane, then raise the pair about the thorax.
  // Mirror the two rotations together (qZ * qY).
  function wing(which, up, back) {
    const sy = Math.sin(back / 2), cy = Math.cos(back / 2), sz = Math.sin(up / 2), cz = Math.cos(up / 2);
    bones[`${which} left`].quaternion.set(-sz * sy, cz * sy, sz * cy, cz * cy);
    bones[`${which} right`].quaternion.set(-sz * sy, -cz * sy, -sz * cy, cz * cy);
  }

  function fly() {
    const phase = time * spec.beat * 2 * Math.PI;
    const s = Math.sin(phase), c = Math.cos(phase);
    // Fore- and hindwings overlap and move as one. A small change of incidence
    // lets the trailing edge flex without passing through the forewing on reversal.
    const up = 0.48 + 0.91 * s;
    wing('fore', up, 0.18 + 0.055 * c);
    wing('hind', up - 0.037 - 0.014 * c, spec.hindSweep ?? 0);
    body.rotation.x = -0.16 + 0.11 * c;
    body.position.y = rest.y - s * 0.085 * info.high[0];
    bones.head.rotation.x = -0.08 * c;
    bones.abdomen.rotation.x = -0.16 * Math.cos(phase - 0.55);
  }

  const butterfly = {
    group, bones, materials, info: { ...info, ...spec, kind, get pose() { return now; } },
    /** Its wings, from shut over its back (0) to spread flat (1). */
    setWings(open) {
      const t = Math.min(1, Math.max(0, open)), of = (shut, spread) => shut + (spread - shut) * t;
      wing('fore', of(1.49, 0.10), of(info.folded, 0.18));
      // The morpho's broad inner margins need extra clearance along the abdomen.
      wing('hind', of(1.46, 0.07), spec.hindSweep ?? 0);
      return butterfly;
    },
    setPose(to) {
      oneOf(to, BUTTERFLY_POSES, 'butterfly pose');
      now = to;
      time = 0;
      const flying = now === 'flying';
      body.position.set(rest.x, rest.y - (flying ? 0 : info.low[1]), rest.z);
      body.rotation.set(0, 0, 0);
      bones.head.rotation.set(0, 0, 0);
      bones.abdomen.rotation.set(0, 0, 0);
      // Trail the legs under the abdomen. Leave the reduced forelegs on the chest.
      for (const [side, m] of [['left', 1], ['right', -1]]) for (const i of [1, 2, 3]) {
        const tuck = flying && (i !== 1 || info.legs === 6);
        bones[`leg ${i} ${side}`].rotation.set(tuck ? [1.45, 1.1, 0.40][i - 1] : 0, tuck ? m * 0.4 : 0, 0, 'YXZ');
      }
      if (flying) fly();
      else butterfly.setWings(now === 'open' ? 1 : 0);
      return butterfly;
    },
    /** Flutter in flight, or fan the wings slowly at rest. */
    update(seconds) {
      if (!seconds) return butterfly;
      time = Math.max(0, time + seconds);
      if (now === 'flying') fly();
      else {
        const slow = (0.5 - 0.5 * Math.cos(time * (0.45 + spec.beat * 0.05))) ** 3;
        butterfly.setWings(now === 'open' ? 1 - 0.22 * slow : 0.05 * slow);
        bones.head.rotation.set(0.044 * Math.sin(time * 1.7), 0.09 * Math.sin(time * 1.15), 0);
      }
      return butterfly;
    },
    /** Lets go of its materials. (Its geometry and pictures are shared by every butterfly of the kind, and kept.) */
    dispose() { for (const m of Object.values(materials)) m.dispose(); group.removeFromParent?.(); },
  };
  return butterfly.setPose(pose);
}
