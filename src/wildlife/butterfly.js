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
  'blue morpho': { label: 'Blue morpho', latin: 'Morpho menelaus', beat: 6, shine: true },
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
  const wings = make('wings', { roughness: BUTTERFLIES[kind].shine ? 0.45 : 0.7, metalness: BUTTERFLIES[kind].shine ? 0.35 : 0, map, normalMap, normalScale: 0.6, alphaTest: map ? 0.5 : 0 });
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
  let now = pose, phase = 0, time = 0;
  /** Turns the forewings and the hind wings: each swung `back` in its own plane, and then raised by `up`. */
  const wing = (up, back) => {
    for (const [side, m] of [['left', 1], ['right', -1]]) for (const [i, which] of ['fore', 'hind'].entries()) {
      const y = m * back[i] / 2, z = m * up[i] / 2, sy = Math.sin(y), cy = Math.cos(y), sz = Math.sin(z), cz = Math.cos(z);
      bones[`${which} ${side}`].quaternion.set(-sz * sy, cz * sy, sz * cy, cz * cy);
    }
  };
  const butterfly = {
    group, bones, materials, info: { ...info, ...spec, kind, get pose() { return now; } },
    /** Its wings, from shut over its back (0) to spread flat (1). */
    setWings(open) {
      const t = Math.min(1, Math.max(0, open)), of = (shut, spread) => shut + (spread - shut) * t;
      wing([of(1.51, 0.10), of(1.525, 0.07)], [of(info.folded, 0.18), of(0.05, 0.03)]);
      return butterfly;
    },
    setPose(to) {
      oneOf(to, BUTTERFLY_POSES, 'butterfly pose');
      now = to;
      const flying = now === 'flying';
      body.position.set(rest.x, rest.y - (flying ? 0 : info.stand), rest.z);
      body.rotation.set(0, 0, 0);
      bones.abdomen.rotation.set(0, 0, 0);
      // In the air its legs are drawn up behind it.
      for (const side of ['left', 'right']) for (const i of [1, 2, 3]) bones[`leg ${i} ${side}`].rotation.x = flying ? [0, 0.9, 0.7][i - 1] + (info.legs === 6 && i === 1 ? 1.1 : 0) : 0;
      if (flying) wing([0.30, 0.24], [0, 0]); else butterfly.setWings(now === 'open' ? 1 : 0);
      return butterfly;
    },
    /** Moves it on by `seconds`: it flutters if it is flying, and at rest opens and closes its wings a little, slowly. */
    update(seconds) {
      time += seconds;
      if (now === 'flying') {
        phase += seconds * spec.beat * 2 * Math.PI;
        // Up until they all but meet, and down past level; the hind wings follow the forewings.
        const s = Math.sin(phase), late = Math.sin(phase - 0.35);
        wing([0.50 + 0.88 * s, 0.46 + 0.82 * late], [0.10 * Math.cos(phase), 0]);
        body.rotation.x = -0.10 + 0.13 * Math.cos(phase);
        body.position.y = rest.y - s * 0.12 * info.high[0];
        bones.abdomen.rotation.x = -0.12 * Math.cos(phase - 0.5);
      } else {
        const slow = 0.5 + 0.5 * Math.sin(time * 0.9);
        butterfly.setWings(now === 'open' ? 1 - 0.22 * slow ** 3 : 0.05 * slow ** 3);
      }
      return butterfly;
    },
    /** Lets go of its materials. (Its geometry and pictures are shared by every butterfly of the kind, and kept.) */
    dispose() { for (const m of Object.values(materials)) m.dispose(); group.removeFromParent?.(); },
  };
  return butterfly.setPose(pose);
}
