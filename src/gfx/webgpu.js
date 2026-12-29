/**
 * The WebGPU backend: builds a render pipeline per program key and draw
 * state from the WGSL in shaders/wgsl.js, keeps geometry and textures
 * resident, and records what the renderer hands it — one command buffer per
 * pass, so a pass sees exactly the uniforms written for it.
 *
 * Every pass is drawn with clip-space y negated, which stores it in OpenGL's
 * row order: the shadow map, the transmission buffer and the environment
 * atlas are then read with the same maths as the WebGL backend's, and the
 * frame itself is rasterized (multisample coverage included) exactly as
 * WebGL rasterizes it, then turned the right way up as it is presented.
 */

import { LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from './core.js';
import { DFG_DATA, DFG_SIZE } from './dfg.js';
import { keyString } from './renderer.js';
import {
  MAX_DIR_LIGHTS, MAX_HEMI_LIGHTS, MAX_POINT_LIGHTS, customFields, depthWGSL, mipmapWGSL, moduleSource,
  pmremEquirectWGSL, pmremGGXWGSL, presentWGSL,
} from './shaders/wgsl.js';
import { pmremLayout, pmremPlanes, pmremSchedule } from './pmrem.js';
import { WebGPULens } from './webgpu-lens.js';
import { WebGPUPicture } from './webgpu-picture.js';

const SAMPLES = 4;
const DEPTH_FORMAT = 'depth24plus';
/** The bytes of a cut shadow caster's uniforms: two 4 by 4 matrices, a 3 by 3 (a column to 16 bytes), and the test. */
const DEPTH_CUT_SIZE = 192;
/** The same where how everything went is kept as well (depth_moved.wgsl.js): four matrices, and what cuts it. */
const MOVED_SIZE = 256, MOVED_CUT_SIZE = 320;
/** Where each part of a pass's uniforms starts (shaders/wgsl/chunks/frame.wgsl.js), counted in floats. */
export const FRAME = (() => {
  const at = {}, P = MAX_POINT_LIGHTS * 4, H = MAX_HEMI_LIGHTS * 4;
  let o = 84;
  for (const [name, floats] of [['dirDirection', MAX_DIR_LIGHTS * 4], ['dirColor', MAX_DIR_LIGHTS * 4], ['pointPosition', P], ['pointColor', P], ['hemiDirection', H], ['hemiSky', H], ['hemiGround', H], ['fog', 4], ['bounds', 4],
    ['cascades', 64], ['splits', 4], ['texels', 4], ['depths', 4], ['soft', 4], ['fogShape', 4], ['cone', P], ['whole', P], ['lampMatrix', 64], ['lampNear', 4], ['lampShape', 4], ['mirrorShape', 4], ['mirrorSize', 4]]) { at[name] = o; o += floats; }
  return Object.freeze({ ...at, floats: o });
})();
const FRAME_SIZE = FRAME.floats * 4;
const DRAW_SIZE = 512;
const OBJECT_SIZE = 320;
const ARENA_SIZE = 16 << 20;
const ALIGN = 256;

const LOCATIONS = { position: 0, normal: 1, uv: 2, color: 3 };
/** An instanced mesh's copies, a vec4 each per copy: where and how turned, and the scale and tint. */
const INSTANCE_LOCATIONS = { instancePlace: 5, instanceLook: 6 };
const INSTANCE_BUFFERS = Object.values(INSTANCE_LOCATIONS).map((shaderLocation) => ({
  arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation, offset: 0, format: 'float32x4' }],
}));
// The WebGPU flags, by the values the spec gives them: a browser without WebGPU (Firefox, for one) has no GPUBufferUsage
// and the like, and reading them here would throw as the module loads, before the renderer could fall back to WebGL.
const U = globalThis.GPUBufferUsage ?? { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
const T = globalThis.GPUTextureUsage ?? { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };
const STAGE = globalThis.GPUShaderStage ?? { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const COLOR_WRITE_ALL = globalThis.GPUColorWrite?.ALL ?? 15;

/** OpenGL clip space (z in −1..1) to WebGPU's (z in 0..1), optionally upside down. */
function toWebGPUProjection(m, flipY) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    out[c * 4] = m[c * 4];
    out[c * 4 + 1] = flipY ? -m[c * 4 + 1] : m[c * 4 + 1];
    out[c * 4 + 2] = 0.5 * m[c * 4 + 2] + 0.5 * m[c * 4 + 3];
    out[c * 4 + 3] = m[c * 4 + 3];
  }
  return out;
}

const alignTo = (n, a) => Math.ceil(n / a) * a;

export class WebGPUBackend {
  static async create(canvas) {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error('no WebGPU adapter');
    const device = await adapter.requestDevice();
    const context = canvas.getContext('webgpu');
    if (!context) throw new Error('no WebGPU canvas context');
    const backend = new WebGPUBackend(canvas, device, context);
    await backend._probe();
    return backend;
  }

  /**
   * Some browsers offer WebGPU and then lose the device the first time a
   * canvas is presented. Present one empty frame and give a loss a moment to
   * arrive, so the stage can fall back before anything has been built.
   */
  async _probe() {
    let lost = false;
    this.device.lost?.then(() => { lost = true; });
    const encoder = this.device.createCommandEncoder();
    encoder.beginRenderPass({
      colorAttachments: [{
        view: this.context.getCurrentTexture().createView(),
        loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 },
      }],
    }).end();
    this.device.queue.submit([encoder.finish()]);
    await Promise.race([this.device.lost, new Promise((resolve) => setTimeout(resolve, 150))]);
    this._probing = false;
    if (lost) throw new Error('the WebGPU device was lost on its first frame');
  }

  constructor(canvas, device, context) {
    this.isWebGPU = true;
    /** The most lights a pass takes: the renderer keeps the ones that matter most. */
    this.maxLamps = MAX_POINT_LIGHTS;
    this.maxDirectional = MAX_DIR_LIGHTS;
    this.canvas = canvas;
    this.device = device;
    this.context = context;
    this.format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format: this.format, alphaMode: 'premultiplied' });
    /** Called when the device is gone for good (not by `dispose`); the stage falls back to WebGL 2. */
    this.onLost = null;
    this._probing = true;
    device.lost?.then((info) => {
      if (info.reason === 'destroyed' || this._probing) return;
      console.error('three-d-stage: WebGPU device lost', info.message);
      this.onLost?.(info);
    });
    device.addEventListener?.('uncapturederror', (event) => console.error('three-d-stage:', event.error.message));

    this.width = canvas.width;
    this.height = canvas.height;
    this.pipelines = new Map();
    this.modules = new Map();
    this.buffers = new WeakMap();
    this.textures = new WeakMap();
    this.drawGroups = new Map();
    this.shadowMaps = {};
    this.zero = device.createBuffer({ size: 64, usage: U.VERTEX });

    this.arena = device.createBuffer({ size: ARENA_SIZE, usage: U.UNIFORM | U.COPY_DST });
    this.arenaData = new ArrayBuffer(ARENA_SIZE);
    this.arenaF32 = new Float32Array(this.arenaData);
    this.arenaUsed = 0;
    this.frameBuffers = [0, 1, 2].map(() => device.createBuffer({ size: FRAME_SIZE, usage: U.UNIFORM | U.COPY_DST }));

    this.linear = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.trilinear = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    this.comparison = device.createSampler({ magFilter: 'linear', minFilter: 'linear', compare: 'less-equal' });
    this.samplers = new Map();

    this.dfg = this._dfgTexture();
    this.dummy2D = this._solidTexture();
    this.dummyDepth = device.createTexture({ size: [1, 1], format: DEPTH_FORMAT, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT });
    this._clearDepth(this.dummyDepth);

    this._layouts();
    this.mipPipelines = new Map();
    this.pass = null;
  }

  _layouts() {
    const d = this.device;
    const F = STAGE.FRAGMENT, V = STAGE.VERTEX;
    this.frameLayout = d.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: V | F, buffer: { type: 'uniform' } },
        { binding: 1, visibility: F, texture: { sampleType: 'float' } },
        { binding: 2, visibility: F, sampler: { type: 'filtering' } },
        { binding: 3, visibility: F, texture: { sampleType: 'float' } },
        { binding: 4, visibility: F, texture: { sampleType: 'depth' } },
        { binding: 5, visibility: F, sampler: { type: 'comparison' } },
        { binding: 6, visibility: F, texture: { sampleType: 'float' } },
        { binding: 7, visibility: F, sampler: { type: 'filtering' } },
        { binding: 8, visibility: F, texture: { sampleType: 'float' } },
        { binding: 9, visibility: F, texture: { sampleType: 'depth' } },
        { binding: 10, visibility: F, texture: { sampleType: 'depth' } },
        { binding: 11, visibility: F, texture: { sampleType: 'float' } },
      ],
    });
    this.drawLayout = d.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: V | F, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: DRAW_SIZE } },
        { binding: 1, visibility: F, texture: { sampleType: 'float' } },
        { binding: 2, visibility: F, sampler: { type: 'filtering' } },
        { binding: 3, visibility: F, texture: { sampleType: 'float' } },
        { binding: 4, visibility: F, sampler: { type: 'filtering' } },
        { binding: 5, visibility: F, texture: { sampleType: 'float' } },
        { binding: 6, visibility: F, sampler: { type: 'filtering' } },
        { binding: 7, visibility: F, texture: { sampleType: 'float' } },
        { binding: 8, visibility: F, sampler: { type: 'filtering' } },
        { binding: 9, visibility: F, texture: { sampleType: 'float' } },
        { binding: 10, visibility: F, sampler: { type: 'filtering' } },
        { binding: 11, visibility: F, texture: { sampleType: 'float' } },
        { binding: 12, visibility: F, sampler: { type: 'filtering' } },
      ],
    });
    this.builtinLayout = d.createPipelineLayout({ bindGroupLayouts: [this.frameLayout, this.drawLayout] });
    this.customLayout = d.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: V | F, buffer: { type: 'uniform', hasDynamicOffset: true } },
        { binding: 1, visibility: V | F, buffer: { type: 'uniform', hasDynamicOffset: true } },
        { binding: 2, visibility: F, texture: {} },
        { binding: 3, visibility: F, sampler: {} },
      ],
    });
    this.depthLayout = d.createBindGroupLayout({
      entries: [{ binding: 0, visibility: V, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 128 } }],
    });
    this.depthGroup = d.createBindGroup({
      layout: this.depthLayout,
      entries: [{ binding: 0, resource: { buffer: this.arena, size: 128 } }],
    });
    // A shadow caster cut by its alpha-tested map: the matrices, the map's transform and the test, and the map.
    this.depthCutLayout = d.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: V | F, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: DEPTH_CUT_SIZE } },
        { binding: 1, visibility: F, texture: {} },
        { binding: 2, visibility: F, sampler: {} },
      ],
    });
    this.depthCutGroups = new WeakMap();
    this.movedLayout = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: V | F, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: MOVED_SIZE } }] });
    this.movedGroup = d.createBindGroup({ layout: this.movedLayout, entries: [{ binding: 0, resource: { buffer: this.arena, size: MOVED_SIZE } }] });
    this.movedCutLayout = d.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: V | F, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: MOVED_CUT_SIZE } },
        { binding: 1, visibility: F, texture: {} },
        { binding: 2, visibility: F, sampler: {} },
      ],
    });
    this.movedCutGroups = new WeakMap();
  }

  setSize(width, height) {
    this.width = width;
    this.height = height;
  }

  beginFrame() {}
  endFrame() {}

  // ------------------------------------------------------------ passes

  /** `scissor`: for the transmission map, the pixels [x, y, width, height] (from the bottom left, as WebGL counts them) that are drawn; the rest is cleared and left. */
  beginPass({ target, clear, frame, scissor = null, lens = null, picture = null }) {
    const d = this.device;
    // Every pass is drawn upside down, the canvas included: that is what
    // ANGLE does under WebGL, and it puts the multisample pattern — which
    // decides every anti-aliased edge — the same way up. The canvas pass is
    // flipped the right way round on its way to the screen (`_present`).
    const flipped = true;
    let colorView, resolveTarget, depthView, format, height;
    if (target === 'canvas' && picture) {
      const t = this._picture().target(this.width, this.height, picture.spread);
      colorView = t.msaa.createView();
      resolveTarget = t.resolve.createView();
      depthView = t.depth.createView();
      format = this.picture.format;
      height = this.height;
    } else if (target === 'canvas' && lens) {
      this.lens ??= new WebGPULens(d, this.format, SAMPLES, DEPTH_FORMAT);
      const t = this.lens.target(this.width, this.height, lens.spread);
      colorView = t.msaa.createView();
      resolveTarget = t.resolve.createView();
      depthView = t.depth.createView();
      format = this.lens.format;
      height = this.height;
    } else if (target === 'canvas') {
      const t = this._canvasTargets();
      colorView = t.msaa.createView();
      resolveTarget = t.resolve.createView();
      depthView = t.depth.createView();
      format = this.format;
      height = this.height;
    } else {
      const rt = this._transmissionTarget();
      colorView = rt.msaa.createView();
      resolveTarget = rt.texture.createView({ baseMipLevel: 0, mipLevelCount: 1 });
      depthView = rt.depth.createView();
      format = 'rgba16float';
      height = rt.height;
    }

    const frameBuffer = this.frameBuffers[target === 'canvas' ? 0 : 1];
    d.queue.writeBuffer(frameBuffer, 0, this._packFrame(frame, flipped, height));
    const frameGroup = this._frameGroup(frameBuffer, frame, target);

    const encoder = d.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: colorView, resolveTarget,
        clearValue: { r: clear[0], g: clear[1], b: clear[2], a: clear[3] },
        // (Kept where the pass may be broken off for a copy of it, `beginMirrors`.)
        loadOp: 'clear', storeOp: picture?.reflections ? 'store' : 'discard',
      }],
      depthStencilAttachment: { view: depthView, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: lens || picture ? 'store' : 'discard' },
    });
    // Drawn upside down, the rows of the pass are WebGL's, bottom first: its scissor is counted the same way.
    if (scissor && target !== 'canvas') pass.setScissorRect(scissor[0], scissor[1], scissor[2], scissor[3]);
    this.arenaUsed = 0;
    this.pass = { target, frame, flipped, encoder, pass, frameGroup, format, samples: SAMPLES, depth: true, lens, picture };
  }

  _frameGroup(buffer, frame, target, mirror = null) {
    return this.device.createBindGroup({
      layout: this.frameLayout,
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: this.dfg.createView() },
        { binding: 2, resource: this.linear },
        { binding: 3, resource: (frame.env ? frame.env.gpu.texture : this.dummy2D).createView() },
        { binding: 4, resource: (frame.shadow ? frame.shadow.texture : this.dummyDepth).createView() },
        { binding: 5, resource: this.comparison },
        { binding: 6, resource: (target === 'canvas' && frame.transmission ? this.transmission.texture : this.dummy2D).createView() },
        { binding: 7, resource: this.trilinear },
        { binding: 8, resource: (frame.open ?? this.dummy2D).createView() },
        { binding: 9, resource: (frame.lampShadow ? frame.lampShadow.texture : this.dummyDepth).createView() },
        { binding: 10, resource: (mirror ? this.picture.depths.depth : this.dummyDepth).createView() },
        { binding: 11, resource: (mirror ?? this.dummy2D).createView() },
      ],
    });
  }

  /** What is drawn after this may reflect what was before it (`frame.mirror`): the pass is broken off, a copy of it made, and taken up again. */
  beginMirrors() {
    const d = this.device, p = this.pass, { targets } = this.picture, copy = this.picture.copy(), size = [targets.width, targets.height];
    p.pass.end();
    p.encoder.copyTextureToTexture({ texture: targets.resolve }, { texture: copy }, size);
    if (this.arenaUsed > 0) d.queue.writeBuffer(this.arena, 0, this.arenaData, 0, this.arenaUsed);
    d.queue.submit([p.encoder.finish()]);
    this._generateMipmaps(copy, this.picture.format);
    // (All of it has been sent on its way, so its uniforms are free to be written over.)
    this.arenaUsed = 0;
    const buffer = this.frameBuffers[0];
    d.queue.writeBuffer(buffer, 0, this._packFrame({ ...p.frame, mirror: { ...p.frame.mirror, levels: copy.mipLevelCount, size } }, p.flipped, this.height));
    p.frameGroup = this._frameGroup(buffer, p.frame, p.target, copy);
    p.encoder = d.createCommandEncoder();
    p.pass = p.encoder.beginRenderPass({
      colorAttachments: [{ view: targets.msaa.createView(), resolveTarget: targets.resolve.createView(), loadOp: 'load', storeOp: 'discard' }],
      depthStencilAttachment: { view: targets.depth.createView(), depthLoadOp: 'load', depthStoreOp: 'store' },
    });
  }

  _picture() { return (this.picture ??= new WebGPUPicture(this.device, this.format, SAMPLES, DEPTH_FORMAT, (texture, format) => this._generateMipmaps(texture, format))); }

  /** The depths of what is solid, ahead of the scene (`drawDepth`), for `occlude` and the rest of the picture; with `moves`, how everything went too. */
  beginDepthPass({ moves = false } = {}) {
    const picture = this._picture(), to = moves ? picture.movedTarget(this.width, this.height) : null, view = (to ? to.depth : picture.depthTarget(this.width, this.height)).createView(), encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({ colorAttachments: to ? [{ view: to.moved.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: to.nowhere, g: to.nowhere, b: 0, a: 0 } }] : [], depthStencilAttachment: { view, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    this.arenaUsed = 0;
    this.pass = { target: 'depth', flipped: true, encoder, pass, samples: 1, moving: to?.format ?? null };
  }

  /** How open to the light each place on the screen is (picture.js): a texture the draws read by pixel. */
  occlude(occlusion, projection) { return this.picture.occlude(occlusion, projection); }

  /** The part of the shadow map the draws after this go in: [x, y, width, height]. */
  shadowTile([x, y, w, h]) { this.pass.pass.setViewport(x, y, w, h, 0, 1); }

  /** `name`: whose map it goes in, the key light's own or the spots' (`lamps`). */
  beginShadowPass(light, [width, height], name = 'key') {
    const d = this.device;
    let map = this.shadowMaps[name];
    if (!map || map.width !== width || map.height !== height) {
      map?.destroy();
      map = this.shadowMaps[name] = d.createTexture({ size: [width, height], format: DEPTH_FORMAT, usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING });
    }
    const encoder = d.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [],
      depthStencilAttachment: { view: map.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
    });
    this.arenaUsed = 0;
    this.pass = { target: 'shadow', flipped: true, encoder, pass, samples: 1 };
    return map;
  }

  endPass() {
    const { encoder, pass, target, lens, frame, picture } = this.pass;
    pass.end();
    if (target === 'canvas' && picture) {
      // (The uniforms first: the picture may send what is drawn so far on its way before it is done.)
      if (this.arenaUsed > 0) this.device.queue.writeBuffer(this.arena, 0, this.arenaData, 0, this.arenaUsed);
      this.device.queue.submit([this.picture.finish(encoder, this.context.getCurrentTexture().createView(), picture, frame.camera.projectionMatrix).finish()]);
      this.pass = null;
      return;
    }
    if (target === 'canvas' && lens) this.lens.finish(encoder, this.context.getCurrentTexture().createView(), lens, frame.camera.projectionMatrix);
    else if (target === 'canvas') this._present(encoder);
    if (this.arenaUsed > 0) this.device.queue.writeBuffer(this.arena, 0, this.arenaData, 0, this.arenaUsed);
    this.device.queue.submit([encoder.finish()]);
    if (target === 'transmission') this._generateMipmaps(this.transmission.texture, 'rgba16float');
    this.pass = null;
  }

  // ------------------------------------------------------------ drawing

  draw(call) {
    const p = this.pass;
    const pipeline = this._pipeline(call);
    p.pass.setPipeline(pipeline);
    if (call.key.kind === 'custom') {
      const objectOffset = this._alloc(OBJECT_SIZE);
      this._packObject(objectOffset, call);
      const fields = customFields(call.material);
      const size = Math.max(16, structSize(fields));
      const materialOffset = this._alloc(size);
      this._packCustom(materialOffset, fields, call.material);
      const data = Object.values(call.material.uniforms).find((u) => u.value?.isTexture)?.value;
      p.pass.setBindGroup(0, this._customGroup(customWindow(size), data ? this._texture(data) : null), [objectOffset, materialOffset]);
    } else {
      const offset = this._alloc(DRAW_SIZE);
      this._packDraw(offset, call);
      p.pass.setBindGroup(0, p.frameGroup);
      p.pass.setBindGroup(1, this._drawGroup(call.textures), [offset]);
    }
    this._geometry(pipeline.attributes, call.geometry, call.instances);
    this._submit(call);
  }

  drawDepth(call) {
    const p = this.pass;
    // (Cut only once its map is resident: a map not loaded yet casts the whole card.)
    const map = call.alpha ? this._texture(call.alpha.map) : null, cut = map?.texture ? call.alpha : null;
    const pipeline = this._depthPipeline(call.cull, Boolean(call.instances), Boolean(cut), p.moving ?? null);
    p.pass.setPipeline(pipeline);
    const offset = this._alloc(p.moving ? (cut ? MOVED_CUT_SIZE : MOVED_SIZE) : cut ? DEPTH_CUT_SIZE : 128);
    this.arenaF32.set(call.modelViewMatrix, offset / 4);
    this.arenaF32.set(toWebGPUProjection(call.projectionMatrix, true), offset / 4 + 16);
    if (p.moving) { this.arenaF32.set(call.moved.now, offset / 4 + 32); this.arenaF32.set(call.moved.before, offset / 4 + 48); }
    if (cut) {
      // The map's 3 by 3 transform, a column to each 16 bytes; then the test.
      const m = cut.transform, at = offset / 4 + (p.moving ? 64 : 32);
      for (let c = 0; c < 3; c++) this.arenaF32.set([m[c * 3], m[c * 3 + 1], m[c * 3 + 2], 0], at + c * 4);
      this.arenaF32[at + 12] = cut.test;
      p.pass.setBindGroup(0, this._depthCutGroup(map, p.moving), [offset]);
      this._geometry(['position', 'uv'], call.geometry, call.instances);
    } else {
      p.pass.setBindGroup(0, p.moving ? this.movedGroup : this.depthGroup, [offset]);
      this._geometry(['position'], call.geometry, call.instances);
    }
    this._submit(call);
  }

  /** The bind group for a shadow caster cut by `map` (a resident texture): one for each upload of it. */
  _depthCutGroup(map, moving = null) {
    const groups = moving ? this.movedCutGroups : this.depthCutGroups;
    let group = groups.get(map.texture);
    if (!group) {
      group = this.device.createBindGroup({
        layout: moving ? this.movedCutLayout : this.depthCutLayout,
        entries: [
          { binding: 0, resource: { buffer: this.arena, size: moving ? MOVED_CUT_SIZE : DEPTH_CUT_SIZE } },
          { binding: 1, resource: map.texture.createView() },
          { binding: 2, resource: map.sampler },
        ],
      });
      groups.set(map.texture, group);
    }
    return group;
  }

  _submit({ geometry, start, count, instances }) {
    const pass = this.pass.pass;
    const index = geometry.index;
    const copies = instances ? instances.count : 1;
    if (index !== null) {
      const entry = this._buffer(index, U.INDEX, true);
      pass.setIndexBuffer(entry.buffer, index.array.BYTES_PER_ELEMENT === 4 ? 'uint32' : 'uint16');
      pass.drawIndexed(count, copies, start);
    } else {
      pass.draw(count, copies, start);
    }
  }

  _geometry(attributes, geometry, instances = null) {
    const pass = this.pass.pass;
    attributes.forEach((name, slot) => {
      const attribute = geometry.attributes[name];
      if (attribute) pass.setVertexBuffer(slot, this._buffer(attribute, U.VERTEX, false).buffer);
      else pass.setVertexBuffer(slot, this.zero);
    });
    // The copies follow the vertex buffers, in the slots after them.
    if (instances) {
      pass.setVertexBuffer(attributes.length, this._buffer(instances.place, U.VERTEX, false).buffer);
      pass.setVertexBuffer(attributes.length + 1, this._buffer(instances.look, U.VERTEX, false).buffer);
    }
  }

  _alloc(size) {
    const offset = this.arenaUsed;
    this.arenaUsed = alignTo(offset + size, ALIGN);
    if (this.arenaUsed > ARENA_SIZE) throw new Error('gfx: too many draws in one pass');
    return offset;
  }

  // ------------------------------------------------------------ uniforms

  _packFrame(frame, flipped, viewportHeight) {
    const f = new Float32Array(FRAME_SIZE / 4);
    const cam = frame.camera;
    f.set(cam.viewMatrix, 0);
    f.set(toWebGPUProjection(cam.projectionMatrix, flipped), 16);
    f.set(cam.projectionMatrix, 32);
    if (frame.shadow) f.set(frame.shadow.matrix, 48);
    f.set(cam.position, 64);
    f[67] = cam.isOrthographic ? 1 : 0;
    f.set(frame.ambient, 68);
    f[71] = flipped ? 1 : -1;
    if (frame.shadow) {
      f.set([frame.shadow.intensity, frame.shadow.bias, frame.shadow.radius, 0], 72);
      f.set(frame.shadow.mapSize, 76);
      f[82] = frame.shadow.normalBias;
    }
    if (frame.transmission) f.set(frame.transmission.size, 78);
    f[80] = viewportHeight;
    f[81] = flipped ? 1 : 0;
    if (frame.directional.length > MAX_DIR_LIGHTS || frame.point.length > MAX_POINT_LIGHTS || frame.hemi.length > MAX_HEMI_LIGHTS) {
      throw new Error('gfx: too many lights');
    }
    frame.directional.forEach((l, i) => { f.set(l.direction, FRAME.dirDirection + i * 4); f.set(l.color, FRAME.dirColor + i * 4); });
    frame.point.forEach((l, i) => {
      f.set([...l.position, l.distance], FRAME.pointPosition + i * 4);
      f.set([...l.color, l.decay], FRAME.pointColor + i * 4);
    });
    frame.hemi.forEach((l, i) => {
      f.set(l.direction, FRAME.hemiDirection + i * 4);
      f.set(l.skyColor, FRAME.hemiSky + i * 4);
      f.set(l.groundColor, FRAME.hemiGround + i * 4);
    });
    if (frame.fog) { f.set(frame.fog.color, FRAME.fog); f[FRAME.fog + 3] = frame.fog.density; }
    if (frame.transmission?.bounds) f.set(frame.transmission.bounds, FRAME.bounds);
    if (frame.transmission) f[83] = frame.transmission.maxLod ?? 0;
    const c = frame.shadow?.cascades;
    if (c) { f.set(c.matrices, FRAME.cascades); f.set(c.splits, FRAME.splits); f.set(c.texels, FRAME.texels); f.set(c.depths, FRAME.depths); f.set(c.soft, FRAME.soft); }
    if (frame.fog) f.set([frame.fog.base ?? 0, frame.fog.falloff ?? 0], FRAME.fogShape);
    frame.point.forEach((l, i) => { if (l.cone) { f.set(l.cone.slice(0, 4), FRAME.cone + i * 4); f[FRAME.whole + i * 4] = l.cone[4]; } });
    const s = frame.lampShadow, m = frame.mirror;
    if (s) {
      f.set(s.matrices, FRAME.lampMatrix);
      f.set([s.size, s.radius], FRAME.lampShape);
      frame.point.forEach(({ shade }, i) => { if (shade) { f.set([shade[0] + 1, shade[1], shade[2]], FRAME.whole + i * 4 + 1); f[FRAME.lampNear + shade[0]] = shade[3]; } });
    }
    f[FRAME.lampShape + 2] = frame.time ?? 0;
    if (m?.size) { f.set([m.distance, m.strength, m.thickness, m.levels - 1], FRAME.mirrorShape); f.set(m.size, FRAME.mirrorSize); }
    return f;
  }

  _packDraw(offset, { object, params: p }) {
    const f = this.arenaF32;
    const o = offset / 4;
    f.fill(0, o, o + DRAW_SIZE / 4);
    f.set(object.modelMatrix, o);
    f.set(object.modelViewMatrix, o + 16);
    setMat3(f, o + 32, object.normalMatrix);
    setMat3(f, o + 44, p.mapTransform ?? IDENTITY3);
    setMat3(f, o + 56, p.bumpMapTransform ?? IDENTITY3);
    f.set(p.diffuse ?? p.color, o + 68);
    f[o + 71] = p.opacity;
    if (p.emissive) f.set(p.emissive, o + 72);
    f[o + 75] = p.roughness ?? 1;
    f.set(p.specularColor ?? [1, 1, 1], o + 76);
    f[o + 79] = p.metalness ?? 0;
    f.set(p.sheenColor ?? [0, 0, 0], o + 80);
    f[o + 83] = p.sheenRoughness ?? 1;
    f.set(p.attenuationColor ?? [1, 1, 1], o + 84);
    const finite = Number.isFinite(p.attenuationDistance);
    f[o + 87] = finite ? p.attenuationDistance : 0;
    f[o + 88] = p.ior ?? 1.5;
    f[o + 89] = p.specularIntensity ?? 1;
    f[o + 90] = p.clearcoat ?? 0;
    f[o + 91] = p.clearcoatRoughness ?? 0;
    f[o + 92] = p.iridescence ?? 0;
    f[o + 93] = p.iridescenceIOR ?? 1.3;
    f[o + 94] = p.iridescenceThicknessMaximum ?? 400;
    f[o + 95] = p.transmission ?? 0;
    f[o + 96] = p.thickness ?? 0;
    f[o + 97] = p.bumpScale ?? 1;
    f[o + 98] = p.envMapIntensity ?? 1;
    f[o + 99] = p.receiveShadow ?? 0;
    f.set(p.center ?? [p.normalScale ?? 1, p.aoMapIntensity ?? 1], o + 100);
    f[o + 102] = p.rotation ?? 0;
    f[o + 103] = finite ? 1 : 0;
    setMat3(f, o + 104, p.envMapRotation ?? IDENTITY3);
    f.set(p.subsurfaceColor ?? [0, 0, 0], o + 116);
    f[o + 119] = p.detailScale ?? 0;
    // (Nothing drawn in bands is wet: how wet it is goes where the bands would.)
    if (p.wet) f.set(p.wet, o + 120);
    else { f.set(p.toonShade ?? [1, 1, 1], o + 120); f[o + 123] = p.toonThreshold ?? 0; }
    f.set(p.toonRim ?? [0, 0, 0], o + 124);
    f[o + 127] = p.toonSoft ?? 0.03;
  }

  _packObject(offset, call) {
    const f = this.arenaF32;
    const o = offset / 4;
    const frame = this.pass.frame;
    f.set(call.object.modelMatrix, o);
    f.set(call.object.modelViewMatrix, o + 16);
    f.set(toWebGPUProjection(frame.camera.projectionMatrix, this.pass.flipped), o + 32);
    f.set(frame.camera.viewMatrix, o + 48);
    setMat3(f, o + 64, call.object.normalMatrix);
    f.set(frame.camera.position, o + 76);
  }

  _packCustom(offset, fields, material) {
    const f = this.arenaF32;
    let o = offset;
    for (const [name, type] of fields) {
      const { value } = material.uniforms[name];
      o = alignTo(o, ALIGNMENT[type]);
      const i = o / 4;
      if (type === 'f32') f[i] = value;
      else if (type === 'vec2f') f.set([value.x, value.y], i);
      else if (type === 'vec4f') f.set([value.x, value.y, value.z, value.w], i);
      else if (type === 'vec3f') f.set(value.isColor ? [value.r, value.g, value.b] : [value.x, value.y, value.z], i);
      else if (type === 'mat4x4f') f.set(value.elements, i);
      o += SIZE[type];
    }
  }

  // ------------------------------------------------------------ pipelines

  _module(code) {
    let module = this.modules.get(code);
    if (!module) {
      module = this.device.createShaderModule({ code });
      this.modules.set(code, module);
    }
    return module;
  }

  _pipeline(call) {
    const { key, state, topology, geometry, material } = call;
    const p = this.pass;
    const frontFlip = (state.cull === 'front') !== p.flipped;
    const attributes = attributesFor(key);
    const layoutKey = attributes.map((name) => (geometry.attributes[name] ? geometry.attributes[name].itemSize : 0)).join(',');
    const id = `${keyString(key)}|${key.kind === 'custom' ? material.version : ''}|${state.blending}|${state.depthTest}|${state.depthWrite}`
      + `|${state.colorWrite}|${state.cull}|${frontFlip}|${topology}|${p.format}|${layoutKey}`;
    let pipeline = this.pipelines.get(id);
    if (pipeline) return pipeline;

    const module = this._module(moduleSource(key, material));
    const blend = state.blending === 'normal'
      ? { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } }
      : state.blending === 'additive'
        ? { color: { srcFactor: 'src-alpha', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } }
        : undefined;
    pipeline = this.device.createRenderPipeline({
      layout: key.kind === 'custom'
        ? this.device.createPipelineLayout({ bindGroupLayouts: [this.customLayout] })
        : this.builtinLayout,
      vertex: {
        module,
        entryPoint: 'vs',
        buffers: [...attributes.map((name) => {
          const attribute = geometry.attributes[name];
          const size = attribute ? attribute.itemSize : (name === 'uv' ? 2 : 3);
          return {
            arrayStride: attribute ? size * 4 : 0,
            attributes: [{ shaderLocation: LOCATIONS[name], offset: 0, format: size === 2 ? 'float32x2' : size === 4 ? 'float32x4' : 'float32x3' }],
          };
        }), ...(key.instanced ? INSTANCE_BUFFERS : [])],
      },
      fragment: {
        module,
        entryPoint: 'fs',
        targets: [{ format: p.format, blend, writeMask: state.colorWrite ? COLOR_WRITE_ALL : 0 }],
      },
      primitive: {
        topology: topology === 'lines' ? 'line-list' : topology === 'line-strip' ? 'line-strip' : 'triangle-list',
        cullMode: state.cull === 'none' ? 'none' : 'back',
        frontFace: frontFlip ? 'cw' : 'ccw',
      },
      depthStencil: {
        format: DEPTH_FORMAT,
        // OpenGL writes no depth at all while the test is off.
        depthWriteEnabled: state.depthTest && state.depthWrite,
        depthCompare: state.depthTest ? 'less-equal' : 'always',
      },
      multisample: { count: p.samples },
    });
    pipeline.attributes = attributes;
    this.pipelines.set(id, pipeline);
    return pipeline;
  }

  _depthPipeline(cull, instanced = false, cut = false, moving = null) {
    const id = `depth|${cull}|${instanced}|${cut}|${moving}`;
    let pipeline = this.pipelines.get(id);
    if (pipeline) return pipeline;
    const module = this._module(depthWGSL(instanced, cut, moving !== null));
    const position = { arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] };
    const uv = { arrayStride: 8, attributes: [{ shaderLocation: 2, offset: 0, format: 'float32x2' }] };
    pipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [moving ? (cut ? this.movedCutLayout : this.movedLayout) : cut ? this.depthCutLayout : this.depthLayout] }),
      vertex: {
        module, entryPoint: 'vs',
        buffers: [position, ...(cut ? [uv] : []), ...(instanced ? INSTANCE_BUFFERS : [])],
      },
      ...(cut || moving ? { fragment: { module, entryPoint: 'fs', targets: moving ? [{ format: moving }] : [] } } : {}),
      primitive: {
        topology: 'triangle-list',
        cullMode: cull === 'none' ? 'none' : 'back',
        // Drawn flipped, so the winding reads the other way round.
        frontFace: cull === 'front' ? 'ccw' : 'cw',
      },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less-equal' },
    });
    this.pipelines.set(id, pipeline);
    return pipeline;
  }

  _drawGroup(textures) {
    const map = textures.map ? this._texture(textures.map) : null;
    const bump = textures.bumpMap ? this._texture(textures.bumpMap) : null;
    const detail = textures.detailMap ? this._texture(textures.detailMap) : null;
    const glow = textures.emissiveMap ? this._texture(textures.emissiveMap) : null;
    const tilt = textures.normalMap ? this._texture(textures.normalMap) : null;
    const orm = textures.ormMap ? this._texture(textures.ormMap) : null;
    const id = [map, bump, detail, glow, tilt, orm].map((t) => t?.id ?? '-').join('|');
    let group = this.drawGroups.get(id);
    if (!group) {
      group = this.device.createBindGroup({
        layout: this.drawLayout,
        entries: [
          { binding: 0, resource: { buffer: this.arena, size: DRAW_SIZE } },
          { binding: 1, resource: (map ? map.texture : this.dummy2D).createView() },
          { binding: 2, resource: map ? map.sampler : this.linear },
          { binding: 3, resource: (bump ? bump.texture : this.dummy2D).createView() },
          { binding: 4, resource: bump ? bump.sampler : this.linear },
          { binding: 5, resource: (detail ? detail.texture : this.dummy2D).createView() },
          { binding: 6, resource: detail ? detail.sampler : this.linear },
          { binding: 7, resource: (glow ? glow.texture : this.dummy2D).createView() },
          { binding: 8, resource: glow ? glow.sampler : this.linear },
          { binding: 9, resource: (tilt ? tilt.texture : this.dummy2D).createView() },
          { binding: 10, resource: tilt ? tilt.sampler : this.linear },
          { binding: 11, resource: (orm ? orm.texture : this.dummy2D).createView() },
          { binding: 12, resource: orm ? orm.sampler : this.linear },
        ],
      });
      this.drawGroups.set(id, group);
    }
    return group;
  }

  /** The bind group for a hand-written material whose uniforms take up to `window` bytes: one for each size there is. */
  _customGroup(window, data = null) {
    this.customGroups ??= new Map();
    const id = `${window}|${data?.id ?? '-'}`;
    let group = this.customGroups.get(id);
    if (!group) {
      group = this.device.createBindGroup({
        layout: this.customLayout,
        entries: [
          { binding: 0, resource: { buffer: this.arena, size: OBJECT_SIZE } },
          { binding: 1, resource: { buffer: this.arena, size: window } },
          { binding: 2, resource: (data?.texture ?? this.dummy2D).createView() },
          { binding: 3, resource: data?.sampler ?? this.linear },
        ],
      });
      this.customGroups.set(id, group);
    }
    return group;
  }

  // ------------------------------------------------------------ resources

  /** Uploads whatever changed since the last sync; draws use what is resident. */
  syncGeometry(geometry) {
    for (const name of Object.keys(LOCATIONS)) {
      const attribute = geometry.attributes[name];
      if (attribute) this._buffer(attribute, U.VERTEX, true);
    }
  }

  /** The same for one attribute on its own: an instanced mesh's copies. */
  syncAttribute(attribute) {
    this._buffer(attribute, U.VERTEX, true);
  }

  _buffer(attribute, usage, sync) {
    let entry = this.buffers.get(attribute);
    // Its array let go once it was uploaded (freeAfterUpload): the buffer is all there is.
    if (entry && attribute.freeAfterUpload && entry.version !== -1) return entry;
    const array = attribute.array instanceof Float64Array ? new Float32Array(attribute.array) : attribute.array;
    const size = alignTo(array.byteLength, 4);
    if (!entry || entry.size !== size) {
      entry?.buffer.destroy();
      entry = { buffer: this.device.createBuffer({ size, usage: usage | U.COPY_DST }), version: -1, size };
      this.buffers.set(attribute, entry);
    }
    if (entry.version !== attribute.version && (sync || entry.version === -1)) {
      if (array.byteLength % 4 === 0) {
        this.device.queue.writeBuffer(entry.buffer, 0, array.buffer, array.byteOffset, array.byteLength);
      } else {
        const padded = new Uint8Array(size);
        padded.set(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
        this.device.queue.writeBuffer(entry.buffer, 0, padded);
      }
      entry.version = attribute.version;
      if (attribute.freeAfterUpload) attribute.array = new attribute.array.constructor(0);
    }
    return entry;
  }

  /** Copies what was just drawn into `texture`, its rows as WebGL has them. */
  keepFrame(texture) {
    this._entry(texture);
    const { resolve, width, height } = this._canvasTargets(), entry = this.textures.get(texture);
    if (entry.width !== width || entry.height !== height) {
      entry.texture?.destroy();
      entry.texture = this.device.createTexture({ size: [width, height], format: this.format, usage: T.TEXTURE_BINDING | T.COPY_DST });
      entry.sampler = this._sampler(false, 1, texture.wrapS, texture.wrapT);
      Object.assign(entry, { width, height, id: `${texture.id}.${width}x${height}` });
      this.drawGroups.clear();
      this.customGroups?.clear();
    }
    const encoder = this.device.createCommandEncoder();
    encoder.copyTextureToTexture({ texture: resolve }, { texture: entry.texture }, [width, height]);
    this.device.queue.submit([encoder.finish()]);
  }

  /** What this backend keeps of `texture`, made the first time. */
  _entry(texture) {
    let entry = this.textures.get(texture);
    if (!entry) {
      entry = { id: texture.id, version: -1 };
      this.textures.set(texture, entry);
      texture.addEventListener('dispose', () => {
        entry.texture?.destroy();
        this.textures.delete(texture);
      });
    }
    return entry;
  }

  _texture(texture) {
    const entry = this._entry(texture);
    // (A frame that has not been kept yet is read as nothing.)
    if (texture.isFrameTexture && !entry.texture) {
      entry.texture = this.device.createTexture({ size: [1, 1], format: this.format, usage: T.TEXTURE_BINDING | T.COPY_DST });
      entry.sampler = this._sampler(false, 1, texture.wrapS, texture.wrapT);
    }
    if (entry.version !== texture.version && texture.image) {
      const image = texture.image;
      const given = texture.mipmaps ?? [];
      const mipmaps = (texture.generateMipmaps || given.length > 1) && texture.minFilter === LinearMipmapLinearFilter;
      const levels = mipmaps ? Math.floor(Math.log2(Math.max(image.width, image.height))) + 1 : 1;
      const wide = image.data instanceof Uint16Array;
      const format = wide ? 'rgba16float' : texture.colorSpace === SRGBColorSpace ? 'rgba8unorm-srgb' : 'rgba8unorm';
      entry.texture?.destroy();
      entry.texture = this.device.createTexture({
        size: [image.width, image.height], format, mipLevelCount: levels,
        usage: T.TEXTURE_BINDING | T.COPY_DST | T.RENDER_ATTACHMENT,
      });
      if (image.data && ArrayBuffer.isView(image.data)) {
        // DataTexture is raw RGBA bytes, not an external image/canvas source.
        // WebGPU's copyExternalImageToTexture accepts DOM image sources only;
        // upload typed texels with writeTexture and pad rows to 256 bytes.
        if (image.data.byteLength !== image.width * (wide ? 8 : 4) * image.height) {
          throw new Error('WebGPU DataTexture expects RGBA8 texels');
        }
        this._writeTexels(entry.texture, image, 0);
      } else {
        try {
          this.device.queue.copyExternalImageToTexture(
            { source: image, flipY: texture.flipY },
            { texture: entry.texture, premultipliedAlpha: texture.premultiplyAlpha },
            [image.width, image.height],
          );
        } catch (err) {
          // The browser could not copy the picture (out of memory on the card, a canvas it lost): the frame goes on
          // with a plain gray texel in its place, rather than the whole loop stopping on one texture.
          if (!this._copyWarned) { console.warn(`gfx: a texture could not be uploaded (${err.message}); drawn plain instead.`); this._copyWarned = true; }
          entry.texture.destroy();
          entry.texture = this.device.createTexture({ size: [1, 1], format, usage: T.TEXTURE_BINDING | T.COPY_DST });
          this.device.queue.writeTexture({ texture: entry.texture }, new Uint8Array([200, 200, 200, 255]), { bytesPerRow: 4 }, [1, 1]);
          entry.sampler = this._sampler(false, 1, texture.wrapS, texture.wrapT);
          entry.version = texture.version;
          entry.id = `${texture.id}.${texture.version}`;
          this.drawGroups.clear();
          this.customGroups?.clear();
          return entry;
        }
      }
      if (mipmaps) {
        // The levels not given are made from the image; those given then take their places.
        if (given.length < levels) this._generateMipmaps(entry.texture, format);
        for (let level = 1; level < Math.min(given.length, levels); level++) this._writeTexels(entry.texture, given[level], level);
      }
      entry.sampler = this._sampler(mipmaps, texture.anisotropy, texture.wrapS, texture.wrapT);
      entry.version = texture.version;
      entry.id = `${texture.id}.${texture.version}`;
      this.drawGroups.clear();
      this.customGroups?.clear();
    }
    return entry;
  }

  /** Writes `{ data, width, height }`, tightly packed RGBA8 texels (or 16-bit floats), into `level` of `texture`, its rows padded as WebGPU asks. */
  _writeTexels(texture, { data: texels, width, height }, level) {
    const tightBytesPerRow = width * (texels instanceof Uint16Array ? 8 : 4), bytesPerRow = alignTo(tightBytesPerRow, 256);
    let data = new Uint8Array(texels.buffer, texels.byteOffset, texels.byteLength);
    if (bytesPerRow !== tightBytesPerRow) {
      const padded = new Uint8Array(bytesPerRow * height);
      for (let row = 0; row < height; row++) padded.set(data.subarray(row * tightBytesPerRow, (row + 1) * tightBytesPerRow), row * bytesPerRow);
      data = padded;
    }
    this.device.queue.writeTexture({ texture, mipLevel: level }, data, { offset: 0, bytesPerRow, rowsPerImage: height }, [width, height]);
  }

  _sampler(mipmaps, anisotropy, wrapS, wrapT) {
    const address = (wrap) => (wrap === RepeatWrapping ? 'repeat' : 'clamp-to-edge');
    const id = `${mipmaps}|${anisotropy}|${address(wrapS)}|${address(wrapT)}`;
    let sampler = this.samplers.get(id);
    if (!sampler) {
      sampler = this.device.createSampler({
        addressModeU: address(wrapS), addressModeV: address(wrapT),
        magFilter: 'linear', minFilter: 'linear', mipmapFilter: mipmaps ? 'linear' : 'nearest',
        maxAnisotropy: mipmaps && anisotropy > 1 ? Math.min(16, anisotropy) : 1,
        lodMaxClamp: mipmaps ? 32 : 0,
      });
      this.samplers.set(id, sampler);
    }
    return sampler;
  }

  _generateMipmaps(texture, format) {
    const d = this.device;
    let pipeline = this.mipPipelines.get(format);
    if (!pipeline) {
      const module = this._module(mipmapWGSL());
      pipeline = d.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: 'fs', targets: [{ format }] },
        primitive: { topology: 'triangle-list' },
      });
      this.mipPipelines.set(format, pipeline);
    }
    const encoder = d.createCommandEncoder();
    for (let level = 1; level < texture.mipLevelCount; level++) {
      const group = d.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: texture.createView({ baseMipLevel: level - 1, mipLevelCount: 1 }) },
          { binding: 1, resource: this.linear },
        ],
      });
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: texture.createView({ baseMipLevel: level, mipLevelCount: 1 }),
          loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 },
        }],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
    }
    d.queue.submit([encoder.finish()]);
  }

  _dfgTexture() {
    const texture = this.device.createTexture({ size: [DFG_SIZE, DFG_SIZE], format: 'rg16float', usage: T.TEXTURE_BINDING | T.COPY_DST });
    this.device.queue.writeTexture({ texture }, DFG_DATA, { bytesPerRow: DFG_SIZE * 4 }, [DFG_SIZE, DFG_SIZE]);
    return texture;
  }

  _solidTexture() {
    const texture = this.device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: T.TEXTURE_BINDING | T.COPY_DST });
    this.device.queue.writeTexture({ texture }, new Uint8Array([0, 0, 0, 0]), { bytesPerRow: 4 }, [1, 1]);
    return texture;
  }

  _clearDepth(texture) {
    const encoder = this.device.createCommandEncoder();
    encoder.beginRenderPass({
      colorAttachments: [],
      depthStencilAttachment: { view: texture.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
    }).end();
    this.device.queue.submit([encoder.finish()]);
  }

  _canvasTargets() {
    const t = this.canvasTargets;
    if (t && t.width === this.width && t.height === this.height) return t;
    t?.msaa.destroy();
    t?.depth.destroy();
    t?.resolve.destroy();
    const size = [this.width, this.height];
    const resolve = this.device.createTexture({ size, format: this.format, usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING | T.COPY_SRC });
    this.canvasTargets = {
      width: this.width, height: this.height, resolve,
      msaa: this.device.createTexture({ size, format: this.format, sampleCount: SAMPLES, usage: T.RENDER_ATTACHMENT }),
      depth: this.device.createTexture({ size, format: DEPTH_FORMAT, sampleCount: SAMPLES, usage: T.RENDER_ATTACHMENT }),
      presentGroup: null,
    };
    return this.canvasTargets;
  }

  /** The resolved frame, turned right way up, onto the canvas. */
  _present(encoder) {
    const d = this.device;
    if (!this.presentPipeline) {
      const module = this._module(presentWGSL());
      this.presentPipeline = d.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: 'fs', targets: [{ format: this.format }] },
        primitive: { topology: 'triangle-list' },
      });
    }
    const t = this.canvasTargets;
    t.presentGroup ??= d.createBindGroup({
      layout: this.presentPipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: t.resolve.createView() }],
    });
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: this.context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
    });
    pass.setPipeline(this.presentPipeline);
    pass.setBindGroup(0, t.presentGroup);
    pass.draw(3);
    pass.end();
  }

  _transmissionTarget() {
    const rt = this.transmission;
    if (rt && rt.width === this.width && rt.height === this.height) return rt;
    rt?.texture.destroy();
    rt?.msaa.destroy();
    rt?.depth.destroy();
    const size = [this.width, this.height];
    const levels = Math.floor(Math.log2(Math.max(this.width, this.height))) + 1;
    this.transmission = {
      width: this.width, height: this.height,
      texture: this.device.createTexture({ size, format: 'rgba16float', mipLevelCount: levels, usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING }),
      msaa: this.device.createTexture({ size, format: 'rgba16float', sampleCount: SAMPLES, usage: T.RENDER_ATTACHMENT }),
      depth: this.device.createTexture({ size, format: DEPTH_FORMAT, sampleCount: SAMPLES, usage: T.RENDER_ATTACHMENT }),
    };
    return this.transmission;
  }

  // ------------------------------------------------------------ environment

  /** Studio texture in, prefiltered cube-UV atlas out — see pmrem.js for the schedule. */
  prefilterEquirectangular(texture) {
    const d = this.device;
    const layout = pmremLayout(texture.image.width);
    const planes = pmremPlanes(layout.lodMax);
    const target = () => d.createTexture({
      size: [layout.width, layout.height], format: 'rgba16float', usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING,
    });
    const atlas = target();
    const pingPong = target();
    const source = this._texture(texture);

    const vertexBuffers = planes.map((plane) => {
      const position = d.createBuffer({ size: plane.position.byteLength, usage: U.VERTEX | U.COPY_DST });
      d.queue.writeBuffer(position, 0, plane.position);
      const direction = d.createBuffer({ size: plane.outputDirection.byteLength, usage: U.VERTEX | U.COPY_DST });
      d.queue.writeBuffer(direction, 0, plane.outputDirection);
      return [position, direction];
    });
    const buffers = [
      { arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] },
      { arrayStride: 12, attributes: [{ shaderLocation: 4, offset: 0, format: 'float32x3' }] },
    ];
    const pipelineFor = (code) => {
      const module = this._module(code);
      return d.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'vs', buffers },
        fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba16float' }] },
        primitive: { topology: 'triangle-list' },
      });
    };
    const equirect = pipelineFor(pmremEquirectWGSL());
    const ggx = pipelineFor(pmremGGXWGSL(layout));

    const run = (pipeline, to, entries, plane, viewport, load) => {
      const encoder = d.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: to.createView(), loadOp: load ? 'load' : 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, d.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }));
      pass.setViewport(viewport[0], viewport[1], viewport[2], viewport[3], 0, 1);
      pass.setScissorRect(viewport[0], viewport[1], viewport[2], viewport[3]);
      pass.setVertexBuffer(0, vertexBuffers[plane][0]);
      pass.setVertexBuffer(1, vertexBuffers[plane][1]);
      pass.draw(36);
      pass.end();
      d.queue.submit([encoder.finish()]);
    };

    run(equirect, atlas, [
      { binding: 0, resource: source.texture.createView() },
      { binding: 1, resource: source.sampler },
    ], 0, [0, 0, 3 * layout.cubeSize, 2 * layout.cubeSize], false);

    let pingPongTouched = false;
    for (const pass of pmremSchedule(layout, planes)) {
      const from = pass.source === 'atlas' ? atlas : pingPong;
      const to = pass.target === 'atlas' ? atlas : pingPong;
      const params = d.createBuffer({ size: 16, usage: U.UNIFORM | U.COPY_DST });
      d.queue.writeBuffer(params, 0, new Float32Array([pass.roughness, pass.mipInt, 0, 0]));
      run(ggx, to, [
        { binding: 0, resource: from.createView() },
        { binding: 1, resource: this.linear },
        { binding: 2, resource: { buffer: params } },
      ], pass.plane, pass.viewport, to === atlas || pingPongTouched);
      if (to === pingPong) pingPongTouched = true;
    }

    for (const [a, b] of vertexBuffers) { a.destroy(); b.destroy(); }
    pingPong.destroy();
    return {
      isCubeUVTexture: true,
      texelWidth: layout.texelWidth,
      texelHeight: layout.texelHeight,
      maxMip: layout.maxMip,
      gpu: { texture: atlas },
      dispose: () => atlas.destroy(),
    };
  }
}

const IDENTITY3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const ALIGNMENT = { f32: 4, vec2f: 8, vec3f: 16, vec4f: 16, mat4x4f: 16 };
const SIZE = { f32: 4, vec2f: 8, vec3f: 12, vec4f: 16, mat4x4f: 64 };

/**
 * How much of the arena a hand-written material's uniforms are bound through:
 * all of their struct, in whole blocks of ALIGN. `_alloc` reserves whole
 * blocks, so the window never runs past what was reserved.
 */
export function customWindow(size) {
  return Math.max(ALIGN, alignTo(size, ALIGN));
}

export function structSize(fields) {
  let o = 0, align = 4;
  for (const [, type] of fields) {
    o = alignTo(o, ALIGNMENT[type]) + SIZE[type];
    align = Math.max(align, ALIGNMENT[type]);
  }
  return alignTo(o, align);
}

/** A column-major mat3 into WGSL's mat3x3f, whose columns are padded to vec4. */
function setMat3(f, o, m) {
  f[o] = m[0]; f[o + 1] = m[1]; f[o + 2] = m[2];
  f[o + 4] = m[3]; f[o + 5] = m[4]; f[o + 6] = m[5];
  f[o + 8] = m[6]; f[o + 9] = m[7]; f[o + 10] = m[8];
}

/** The vertex streams a program reads, in slot order. */
function attributesFor(key) {
  switch (key.kind) {
    case 'standard': return ['position', 'normal', ...(key.map || key.bumpMap || key.normalMap || key.ormMap ? ['uv'] : []), ...(key.vertexColors ? ['color'] : [])];
    case 'basic': return ['position', ...(key.map ? ['uv'] : []), ...(key.vertexColors ? ['color'] : [])];
    case 'sprite': return ['position', ...(key.map ? ['uv'] : [])];
    case 'shadow': return ['position', 'normal'];
    case 'custom': return ['position', 'normal', 'uv', ...(key.vertexColors ? ['color'] : [])];
    default: return ['position'];
  }
}
