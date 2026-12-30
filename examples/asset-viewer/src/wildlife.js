import * as GFX from '../../../src/gfx/index.js';
import { BIRDS, BUTTERFLIES, createBird, createButterfly } from '../../../src/wildlife/index.js';

const slug = (kind) => kind.replaceAll(' ', '-');
const cm = (m) => `${(m * 100).toFixed(m < 0.2 ? 1 : 0)} cm`;

/** What a clip has a bird of each pose do, as `update` takes it. */
const BIRD_CLIPS = { perched: { perched: {} }, flying: { flying: {}, gliding: { flap: 0 } } };

/** A length of branch, for a bird that perches to have its feet round: `round` is its radius, and its top is at y = 0. */
function branchOf(round, length) {
  const branch = new GFX.Mesh(new GFX.CylinderGeometry(round, round, length, 24), new GFX.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.95 }));
  branch.name = 'branch';
  branch.rotation.z = Math.PI / 2;
  branch.position.y = -round;
  return branch;
}

/** Moves `it` on as clip time does: `step(seconds, clip)`. */
const stepper = (step) => {
  let last = 0;
  return ({ clip, time = 0 }) => { step(Math.max(0, time - last), clip); last = time; };
};

/** The birds and the butterflies, each at its own size. (`closest` lets the camera come in to something this small, and `elevation` starts it over a butterfly's wings.) */
export const wildlifeItems = (countOf) => [
  ...Object.entries(BIRDS).map(([kind, { label, latin }]) => ({
    id: `wildlife/${slug(kind)}`, category: 'Wildlife', group: 'birds', name: label, source: 'wildlife/bird', kind: 'object',
    options: { pose: Object.keys(BIRD_CLIPS) },
    async build({ pose = 'perched' } = {}) {
      const bird = await createBird(GFX, { kind, pose }), object = new GFX.Group(), clips = BIRD_CLIPS[pose];
      const { low, high, stand } = bird.info, triangles = countOf(bird.group), branch = pose === 'perched' ? branchOf(stand.round, 1.6 * (high[0] - low[0])) : null;
      object.add(bird.group);
      if (branch) object.add(branch);
      return {
        object, closest: 0.01, clips: Object.keys(clips), pose: stepper((seconds, clip) => bird.update(seconds, clips[clip] ?? {})),
        info: { Source: `wildlife#createBird('${kind}')`, Species: latin, [pose === 'flying' ? 'Wingspan' : 'Width']: cm(high[0] - low[0]), ...triangles },
        dispose() { bird.dispose(); branch?.geometry.dispose(); branch?.material.dispose(); },
      };
    },
  })),
  ...Object.entries(BUTTERFLIES).map(([kind, { label, latin }]) => ({
    id: `wildlife/${slug(kind)}`, category: 'Wildlife', group: 'butterflies', name: label, source: 'wildlife/butterfly', kind: 'object',
    // (The license of the wings' pictures asks that their photographer be named wherever they are shown.)
    credit: 'Wings adapted from photographs by Didier Descouens, CC BY-SA 4.0',
    async build() {
      const butterfly = await createButterfly(GFX, { kind });
      const pose = stepper((seconds, clip = 'open') => { if (clip !== butterfly.info.pose) butterfly.setPose(clip); butterfly.update(seconds); });
      return {
        object: butterfly.group, closest: 0.01, elevation: 0.95, clips: ['open', 'closed', 'flying'], pose, dispose: butterfly.dispose,
        info: { Source: `wildlife#createButterfly('${kind}')`, Species: latin, Wingspan: cm(butterfly.info.high[0] - butterfly.info.low[0]), ...countOf(butterfly.group) },
      };
    },
  })),
];
