import test from 'node:test';
import assert from 'node:assert/strict';

import { DataTexture, LinearMipmapLinearFilter, SRGBColorSpace } from '../src/gfx/core.js';
import { WebGLBackend } from '../src/gfx/webgl.js';
import { WebGPUBackend } from '../src/gfx/webgpu.js';
import { TREE_KINDS, growTree, paintTreeTextures } from '../src/flora/grove.js';
import { LEAF_CUTOFF, paintBark, paintFoliage } from '../src/flora/grove/paint.js';

const triangles = (part) => part.index.length / 3;

test('every kind of tree grows into bark and leaves that are whole, upright and within budget', () => {
  // Most a tree can cost, in triangles: a banyan, the most, is a whole grove in itself.
  const budget = { pine: [24000, 12000], fukugi: [16000, 10000], cherry: [16000, 8000], banyan: [60000, 26000], itajii: [40000, 22000], spruce: [40000, 40000], 'spruce-snow': [40000, 40000] };
  assert.deepEqual([...TREE_KINDS].sort(), Object.keys(budget).sort());
  for (const kind of TREE_KINDS) for (const seed of [1, 2]) {
    const t = growTree(kind, { seed }), label = `${kind} ${seed}`;
    assert.ok(t.height > 4 && t.height < 20, `${label}: ${t.height} m tall`);
    assert.ok(t.radius > 1 && t.radius < 14, `${label}: ${t.radius} m across`);
    for (const [name, part] of Object.entries(t.parts)) {
      const vertices = part.position.length / 3;
      assert.ok(vertices > 0, `${label} ${name}`);
      assert.equal(part.normal.length, part.position.length, `${label} ${name}: a normal for each vertex`);
      assert.equal(part.uv.length, vertices * 2, `${label} ${name}: a uv for each vertex`);
      assert.equal(part.color.length, part.position.length, `${label} ${name}: a color for each vertex`);
      for (const v of part.position) assert.ok(Number.isFinite(v), `${label} ${name}: positions`);
      for (const i of part.index) assert.ok(i >= 0 && i < vertices, `${label} ${name}: index ${i} of ${vertices}`);
      for (const c of part.color) assert.ok(c >= 0 && c <= 1.2, `${label} ${name}: shade ${c}`);
    }
    // Each leaf card on its square of the atlas; the bark's uvs go round and up the limbs, past 1.
    for (const u of t.parts.leaves.uv) assert.ok(u >= 0 && u <= 1, `${label}: leaf uv ${u}`);
    // Standing on the ground (the trunk set half a meter into it), the leaves off it (a fukugi's come near).
    let low = Infinity, top = -Infinity, leavesLow = Infinity;
    for (let i = 1; i < t.parts.bark.position.length; i += 3) { low = Math.min(low, t.parts.bark.position[i]); top = Math.max(top, t.parts.bark.position[i]); }
    for (let i = 1; i < t.parts.leaves.position.length; i += 3) leavesLow = Math.min(leavesLow, t.parts.leaves.position[i]);
    assert.ok(low > -1, `${label}: bark down to ${low}`);
    assert.ok(leavesLow > 0.1, `${label}: leaves down to ${leavesLow}`);
    const [bark, leaves] = budget[kind];
    assert.ok(triangles(t.parts.bark) < bark, `${label}: ${triangles(t.parts.bark)} bark triangles`);
    assert.ok(triangles(t.parts.leaves) < leaves, `${label}: ${triangles(t.parts.leaves)} leaf triangles`);
    assert.ok(triangles(t.parts.leaves) > 1000, `${label}: a real crown, ${triangles(t.parts.leaves)} leaf triangles`);
  }
});

test('a kind the grove does not have is refused, whatever its name', () => {
  for (const kind of ['oak', 'constructor', 'toString', '__proto__', 'hasOwnProperty', undefined]) {
    assert.throws(() => growTree(kind), /grove: no tree/, String(kind));
    assert.throws(() => paintBark(kind, { size: 8 }), /grove: no bark/, String(kind));
    assert.throws(() => paintFoliage(kind, { size: 8 }), /grove: no foliage/, String(kind));
  }
});

test('the same seed grows the same tree, and another seed another', () => {
  const a = growTree('fukugi', { seed: 3 }), b = growTree('fukugi', { seed: 3 }), c = growTree('fukugi', { seed: 4 });
  assert.deepEqual(a.parts.leaves.position.slice(0, 30), b.parts.leaves.position.slice(0, 30));
  assert.notDeepEqual(a.parts.leaves.position.slice(0, 30), c.parts.leaves.position.slice(0, 30));
});

test('each kind paints a foliage atlas with leaves and clear ground, and bark with its relief', () => {
  for (const kind of TREE_KINDS) {
    const { foliage, bark } = paintTreeTextures(kind, { foliage: 256, bark: 64 });
    assert.equal(foliage.size, 256);
    assert.equal(foliage.data.length, 256 * 256 * 4);
    let clear = 0, drawn = 0;
    for (let i = 3; i < foliage.data.length; i += 4) { if (foliage.data[i] === 0) clear++; if (foliage.data[i] >= LEAF_CUTOFF * 255) drawn++; }
    assert.ok(clear > 256 * 256 * 0.2 && drawn > 256 * 256 * 0.05, `${kind}: ${clear} clear, ${drawn} drawn`);
    assert.equal(bark.size, 64);
    assert.equal(bark.color.length, 64 * 64 * 4);
    assert.equal(bark.height.length, 64 * 64 * 4);
    let lo = 255, hi = 0;
    for (let i = 0; i < bark.height.length; i += 4) { lo = Math.min(lo, bark.height[i]); hi = Math.max(hi, bark.height[i]); }
    assert.ok(hi - lo > 60, `${kind}: bark relief from ${lo} to ${hi}`);
  }
});

test('a foliage atlas keeps its cover all the way down its mips', () => {
  const { size, data, mipmaps } = paintFoliage('pine', { size: 256 });
  assert.equal(mipmaps.length, 9);
  assert.equal(mipmaps[0].data, data);
  mipmaps.forEach((m, level) => {
    assert.equal(m.width, size >> level);
    assert.equal(m.height, size >> level);
    assert.equal(m.data.length, m.width * m.height * 4);
  });
  const cover = ({ data: d }) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] >= LEAF_CUTOFF * 255) n++; return n / (d.length / 4); };
  const full = cover(mipmaps[0]);
  for (const level of [1, 2, 3, 4]) {
    const kept = cover(mipmaps[level]);
    assert.ok(Math.abs(kept - full) < full * 0.25, `level ${level}: ${kept.toFixed(3)} of the texels pass, ${full.toFixed(3)} at full size`);
  }
  // Its colors stay the leaves' own, not the clear ground's.
  const [r, g, b] = [0, 1, 2].map((c) => { let s = 0, n = 0; const d = mipmaps[3].data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 102) { s += d[i + c]; n++; } return s / n; });
  assert.ok(g > r && g > b, `level 3 leaves ${r.toFixed(0)}, ${g.toFixed(0)}, ${b.toFixed(0)}`);
});

test('bark paints the same tile from the same seed', () => {
  const a = paintBark('itajii', { size: 32, seed: 2 }), b = paintBark('itajii', { size: 32, seed: 2 });
  assert.deepEqual(a.color, b.color);
});

function mipTexture() {
  const levels = [8, 4, 2, 1].map((n, level) => ({ data: new Uint8Array(n * n * 4).fill(level * 40 + 1), width: n, height: n }));
  const texture = new DataTexture(levels[0].data, 8, 8);
  texture.mipmaps = levels;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return { texture, levels };
}

test('WebGPU writes a texture\'s own mip levels in place of making them', () => {
  const writes = [];
  let generated = 0;
  const backend = Object.create(WebGPUBackend.prototype);
  backend.textures = new WeakMap();
  backend.drawGroups = new Map();
  backend.samplers = new Map();
  backend._generateMipmaps = () => { generated++; };
  backend.device = {
    createTexture(descriptor) { return { descriptor, destroy() {} }; },
    createSampler(descriptor) { return { descriptor }; },
    queue: { writeTexture(destination, bytes, layout, size) { writes.push({ level: destination.mipLevel, size, bytes }); } },
  };
  const { texture, levels } = mipTexture();
  const entry = backend._texture(texture);
  assert.equal(entry.texture.descriptor.mipLevelCount, 4);
  assert.equal(generated, 0, 'the whole chain was given: nothing to make');
  assert.deepEqual(writes.map((w) => w.level), [0, 1, 2, 3]);
  assert.deepEqual(writes.map((w) => w.size), [[8, 8], [4, 4], [2, 2], [1, 1]]);
  assert.equal(writes[2].bytes[0], levels[2].data[0]);
});

test('WebGL uploads a texture\'s own mip levels, making only those not given', () => {
  const calls = [];
  const gl = {
    TEXTURE_2D: 1, UNPACK_FLIP_Y_WEBGL: 2, UNPACK_PREMULTIPLY_ALPHA_WEBGL: 3,
    UNPACK_ALIGNMENT: 4, UNPACK_COLORSPACE_CONVERSION_WEBGL: 5, NONE: 0,
    SRGB8_ALPHA8: 6, RGBA8: 7, RGBA: 8, UNSIGNED_BYTE: 9,
    TEXTURE_WRAP_S: 10, TEXTURE_WRAP_T: 11, REPEAT: 12, CLAMP_TO_EDGE: 13,
    TEXTURE_MAG_FILTER: 14, TEXTURE_MIN_FILTER: 15, LINEAR: 16, LINEAR_MIPMAP_LINEAR: 17,
    createTexture() { return {}; },
    deleteTexture() {},
    bindTexture() {},
    pixelStorei() {},
    texStorage2D(...args) { calls.push(['texStorage2D', ...args]); },
    texSubImage2D(...args) { calls.push(['texSubImage2D', ...args]); },
    texParameteri() {},
    generateMipmap() { calls.push(['generateMipmap']); },
  };
  const backend = Object.create(WebGLBackend.prototype);
  backend.gl = gl;
  backend.textures = new Map();
  backend.anisotropy = null;
  const { texture, levels } = mipTexture();
  backend._texture(texture);
  assert.equal(calls.find((c) => c[0] === 'texStorage2D')[2], 4);
  assert.ok(!calls.some((c) => c[0] === 'generateMipmap'));
  const uploads = calls.filter((c) => c[0] === 'texSubImage2D');
  assert.deepEqual(uploads.map((c) => c[2]), [0, 1, 2, 3]);
  assert.equal(uploads[3].at(-1), levels[3].data);

  // Only some levels given: the rest are made first, then the given ones written over them.
  calls.length = 0;
  texture.mipmaps = levels.slice(0, 2);
  texture.needsUpdate = true;
  backend._texture(texture);
  const order = calls.filter((c) => c[0] !== 'texStorage2D').map((c) => (c[0] === 'generateMipmap' ? 'make' : c[2]));
  assert.deepEqual(order, [0, 'make', 1]);
});
