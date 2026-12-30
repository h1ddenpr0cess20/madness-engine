import * as GFX from '../../../src/gfx/index.js';
import { paintBark } from '../../../src/flora/grove/paint.js';
import { BIRDS, BUTTERFLIES, createBird, createButterfly } from '../../../src/wildlife/index.js';

const slug = (kind) => kind.replaceAll(' ', '-');
const cm = (m) => `${(m * 100).toFixed(m < 0.2 ? 1 : 0)} cm`;

/** What a clip has a bird of each pose do, as `update` takes it. */
const BIRD_CLIPS = { perched: { perched: {} }, flying: { flying: {}, gliding: { flap: 0 } } };

// Use the grove's bark on every perch. Only the geometry belongs to the item.
let bark;
function branchOf(round, length) {
  if (!bark) {
    const { color, size } = paintBark('pine', { size: 256 });
    const map = new GFX.DataTexture(color, size, size);
    map.colorSpace = GFX.SRGBColorSpace;
    map.wrapT = GFX.RepeatWrapping;
    map.generateMipmaps = true;
    map.minFilter = GFX.LinearMipmapLinearFilter;
    map.needsUpdate = true;
    bark = new GFX.MeshStandardMaterial({ map, roughness: 0.92 });
  }
  // Keep the grip cylindrical. Taper and bend the wood beyond the toes.
  const g = new GFX.CylinderGeometry(round, round, length, 32, 36);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getY(i) * 2 / length;
    const end = Math.max(0, Math.abs(x) - 0.46);
    const r = 1 + x * end * 0.32;
    position.setXYZ(i, position.getX(i) * r + round * end * Math.sin(6 * x), position.getY(i), position.getZ(i) * r);
    uv.setXY(i, uv.getX(i), uv.getY(i) * length / (2 * Math.PI * round));
  }
  g.computeVertexNormals();
  const branch = new GFX.Mesh(g, bark);
  branch.name = 'branch';
  branch.castShadow = branch.receiveShadow = true;
  branch.rotation.z = Math.PI / 2;
  branch.position.y = -round;
  return branch;
}

/** Follow the viewer clock, including the rewind after a capture. */
const stepper = (step) => {
  let last = 0;
  return ({ clip, time = 0 }) => { step(time - last, clip); last = time; };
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
        object, closest: 0.01, beat: bird.info.beat,
        floorY: branch ? low[1] - stand.at[1] - stand.round : -high[0],
        elevation: branch ? 0.17 : 0.57, clips: Object.keys(clips), pose: stepper((seconds, clip) => bird.update(seconds, clips[clip] ?? {})),
        info: { Source: `wildlife#createBird('${kind}')`, Species: latin, [pose === 'flying' ? 'Wingspan' : 'Width']: cm(high[0] - low[0]), ...triangles },
        dispose() { bird.dispose(); branch?.geometry.dispose(); },
      };
    },
  })),
  ...Object.entries(BUTTERFLIES).map(([kind, { label, latin }]) => ({
    id: `wildlife/${slug(kind)}`, category: 'Wildlife', group: 'butterflies', name: label, source: 'wildlife/butterfly', kind: 'object',
    // (The license of the wings' pictures asks that their photographer be named wherever they are shown.)
    credit: 'Wings adapted from photographs by Didier Descouens, CC BY-SA 4.0',
    async build() {
      const butterfly = await createButterfly(GFX, { kind });
      const pose = stepper((seconds, clip = 'open') => {
        if (clip !== butterfly.info.pose) butterfly.setPose(clip);
        else butterfly.update(seconds);
      });
      return {
        object: butterfly.group, closest: 0.01, beat: butterfly.info.beat,
        clipViews: {
          open: { azimuth: 2.95, elevation: 1.22 },
          closed: { azimuth: 1.38, elevation: 0.13 },
          flying: { azimuth: 0.44, elevation: 0.64, floorY: -butterfly.info.high[0] },
        },
        clips: ['open', 'closed', 'flying'], pose, dispose: butterfly.dispose,
        info: { Source: `wildlife#createButterfly('${kind}')`, Species: latin, Wingspan: cm(butterfly.info.high[0] - butterfly.info.low[0]), ...countOf(butterfly.group) },
      };
    },
  })),
];
