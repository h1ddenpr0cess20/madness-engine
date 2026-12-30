import { BEARDS, growBeard, hairTexture, headOf } from '../human/hair.js';
import { skinFace } from '../human/muscles.js';

/**
 * A beard for the baked man: the human's own (human/hair.js), grown strand by strand on this face, so it lies on his cheeks
 * and jaw, moves with his lips and follows the face sliders.
 */
export const HERO_BEARDS = Object.freeze(['none', ...Object.keys(BEARDS)]);

/** Heights that match, his and the human's (m): under the chin, its tip, the mouth, under the nose, the pupils, the crown. */
const LEVELS = [[1.64, 1.507], [1.671, 1.537], [1.722, 1.5866], [1.74, 1.6035], [1.7989, 1.6595], [1.909, 1.7758]];

function along(from, to, y) {
  let i = 1;
  while (i < LEVELS.length - 1 && y > LEVELS[i][from]) i++;
  const a = LEVELS[i - 1], b = LEVELS[i];
  return a[to] + (y - a[from]) * (b[to] - a[to]) / (b[from] - a[from]);
}
/** Where on the human's face a point of his is. */
const here = ([x, y, z]) => [x / 1.05, along(0, 1, y), 0.04 + (z - 0.04) * 0.905];
const there = (y) => along(1, 0, y);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** His ears are bare: they lie farther forward than the human's, so the sideburn starts in front of them, and the rest under the lobe. */
export const clearOfEar = ([, y, z]) => Math.max(smooth(0.078, 0.084, z), smooth(1.738, 1.732, y));

/** What a beard is made of, in two passes, as his hair is: the strands solid, then their soft edges blended over. Its points have shades of their own. */
export function beardMaterials(GFX) {
  const look = { name: 'Beard', side: GFX.DoubleSide, vertexColors: true, roughness: 0.6, strands: true, specularIntensity: 0.15, sheen: 0.15, sheenRoughness: 0.5, map: hairTexture(GFX) };
  return { solid: new GFX.MeshPhysicalMaterial({ ...look, alphaTest: 0.5 }), edges: new GFX.MeshPhysicalMaterial({ ...look, alphaTest: 0.04, transparent: true, depthWrite: false }) };
}

/** `skin`: the surface of his face as it lies now (hero.js moves it with the sliders); `skeleton`: his bones; `body`: what it goes in. */
export function createBeard(GFX, { skin, skeleton, body }) {
  const still = skin.position.slice(), { skinIndex, skinWeight } = skin;
  const grown = new Map();
  let head = null, solid = null, edges = null, worn = null;

  function grow(name) {
    head ??= (() => {
      const faces = [];
      for (let t = 0; t < skin.index.length; t += 3) faces.push(skin.index[t], skin.index[t + 1], skin.index[t + 2], skin.index[t + 2]);
      // (Each point is known by its own number: what it rides on is copied from there.)
      return headOf(still, faces, (v) => v);
    })();
    const part = growBeard(name, head, here, there, clearOfEar), n = part.count;
    const root = Uint16Array.from(part.weights), color = new Float32Array(3 * n), index = n > 65535 ? Uint32Array.from(part.idx) : Uint16Array.from(part.idx);
    const rest = { over: skin, position: Float32Array.from(part.pos), normal: Float32Array.from(part.given.flat()), skinIndex: new Uint8Array(4 * n), skinWeight: new Float32Array(4 * n) };
    for (let i = 0; i < n; i++) {
      // (As light as his hair, whose cards are lighter than the human's.)
      color.fill(1.6 * part.tint[i], 3 * i, 3 * i + 3);
      for (let k = 0; k < 4; k++) { rest.skinIndex[4 * i + k] = skinIndex[4 * root[i] + k]; rest.skinWeight[4 * i + k] = skinWeight[4 * root[i] + k]; }
    }
    const geometry = new GFX.BufferGeometry(), position = new GFX.BufferAttribute(rest.position.slice(), 3), normal = new GFX.BufferAttribute(rest.normal.slice(), 3);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('uv', new GFX.BufferAttribute(Float32Array.from(part.uv), 2));
    geometry.setAttribute('color', new GFX.BufferAttribute(color, 3));
    geometry.setIndex(new GFX.BufferAttribute(index, 1));
    geometry.boundingSphere = new GFX.Sphere(new GFX.Vector3(0, 1, 0), 3);
    if (!solid) ({ solid, edges } = beardMaterials(GFX));
    const mesh = new GFX.Mesh(geometry, solid), soft = new GFX.Mesh(geometry, edges);
    mesh.name = 'beard';
    // (For whatever bakes him.)
    mesh.userData.surface = { ...rest, index, posed: position.array, version: 0 };
    soft.name = 'beard edges';
    mesh.castShadow = mesh.receiveShadow = soft.receiveShadow = true;
    mesh.add(soft);
    body.add(mesh);
    return {
      mesh, soft, version: -1,
      fit() {
        for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rest.position[3 * i + c] = part.pos[3 * i + c] + skin.position[3 * root[i] + c] - still[3 * root[i] + c];
        this.version = skin.version;
      },
      deform() {
        if (this.version !== skin.version) this.fit();
        skinFace(rest, skeleton, position.array, normal.array);
        position.needsUpdate = normal.needsUpdate = true;
      },
    };
  }

  return {
    show({ beard, colors }) {
      if (beard !== 'none' && !grown.has(beard)) grown.set(beard, grow(beard));
      worn = grown.get(beard) ?? null;
      for (const b of grown.values()) b.mesh.visible = b.soft.visible = b === worn;
      for (const m of [solid, edges]) if (m) { m.color.set(colors.Beard ?? colors.Hair); m.sheenColor.copy(m.color); }
      worn?.deform();
    },
    deform() { worn?.deform(); },
    dispose() {
      for (const { mesh } of grown.values()) { body.remove(mesh); mesh.geometry.dispose(); }
      solid?.dispose();
      edges?.dispose();
    },
  };
}
