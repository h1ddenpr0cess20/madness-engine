import { depthTerms, lensLevels } from './lens.js';
import { depthWGSL, METER, PICTURE_WGSL } from './picture-shaders.js';
import { TONES } from './picture.js';

const FORMAT = 'rgba16float', OPEN = 'r8unorm';
/** The uniforms of one pass, and how far apart they lie. */
const STRIDE = 256, SIZE = 80, SEE = 64;

/** The whole range of light (picture.js) in WebGPU: where the scene and its depths are drawn, and what is done with them on the way to the canvas. */
export class WebGPUPicture {
  constructor(device, canvasFormat, samples, depthFormat, mipmaps) {
    Object.assign(this, { device, canvasFormat, samples, depthFormat, mipmaps, format: FORMAT, targets: null, depths: null, meter: null, pipelines: {}, modules: {} });
    this.sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.buffer = device.createBuffer({ size: STRIDE * 32, usage: globalThis.GPUBufferUsage.UNIFORM | globalThis.GPUBufferUsage.COPY_DST }); this.used = 0;
  }

  _texture(size, format, { samples = 1, levels = 1 } = {}) { const T = globalThis.GPUTextureUsage; return this.device.createTexture({ size, format, sampleCount: samples, mipLevelCount: levels, usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING }); }

  /** What the scene is drawn in, `width` by `height`, kept until the size changes: { msaa, resolve, depth }. */
  target(width, height, spread) {
    const t = this.targets; if (t && t.width === width && t.height === height && t.spread === spread) return t; this._drop(t);
    const size = [width, height], sizes = lensLevels(width, height, spread), plate = ([w, h]) => ({ width: w, height: h, texture: this._texture([w, h], FORMAT) });
    return (this.targets = { width, height, spread, plate, msaa: this._texture(size, FORMAT, { samples: this.samples }), depth: this._texture(size, this.depthFormat, { samples: this.samples }), resolve: this._texture(size, FORMAT), down: sizes.map(plate), up: sizes.slice(0, -1).map(plate), soft: null });
  }

  /** What the depths go in ahead of the scene, for what is shut in. */
  depthTarget(width, height) {
    const t = this.depths; if (t && t.width === width && t.height === height) return t.depth; this._drop(t);
    this.depths = { width, height, depth: this._texture([width, height], this.depthFormat), open: [0, 1].map(() => this._texture([width, height], OPEN)) }; return this.depths.depth;
  }

  _pipeline(name, group, format) {
    const code = { see: () => depthWGSL(false), far: () => depthWGSL(true), last: () => PICTURE_WGSL }[group], module = (this.modules[group] ??= this.device.createShaderModule({ code: code() }));
    return (this.pipelines[name] ??= this.device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: name, targets: [{ format }] }, primitive: { topology: 'triangle-list' } }));
  }

  _draw(encoder, name, to, data, textures, { group = 'last', format = FORMAT, size = SIZE } = {}) {
    const d = this.device, pipeline = this._pipeline(name, group, format), offset = STRIDE * (this.used++ % 32), entries = [];
    if (data) { d.queue.writeBuffer(this.buffer, offset, new Float32Array(data)); entries.push({ binding: 0, resource: { buffer: this.buffer, offset, size } }); }
    for (const [binding, o] of Object.entries(textures)) entries.push({ binding: +binding, resource: o === 'sampler' ? this.sampler : o.createView() });
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: to, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
    pass.setPipeline(pipeline); pass.setBindGroup(0, d.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries })); pass.draw(3); pass.end();
  }

  /** How open to the light each place on the screen is, from the depths drawn: a texture. */
  occlude({ radius, strength }, p) {
    const t = this.depths, encoder = this.device.createCommandEncoder(), see = [t.width, t.height, ...depthTerms(p), 1 / p[0], 1 / p[5], p[8], p[9], radius, strength, (t.height * p[5]) / 2, 0, 0, 0, 0, 0], how = { group: 'see', format: OPEN, size: SEE };
    this._draw(encoder, 'occlude', t.open[0].createView(), see, { 1: t.depth }, how); this._draw(encoder, 'soften', t.open[1].createView(), see, { 1: t.depth, 2: t.open[0], 3: 'sampler' }, how);
    this.device.queue.submit([encoder.finish()]); return t.open[1];
  }

  /** What was drawn in the target, onto `view`, once the scene in `encoder` is drawn. */
  finish(encoder, view, p, projection) {
    const t = this.targets, d = this.device; let source = t.resolve;
    if (p.focus !== null) { t.soft ??= t.plate([t.width, t.height]); this._draw(encoder, 'defocus', t.soft.texture.createView(), [t.width, t.height, ...depthTerms(projection), 0, 0, 0, 0, 0, 0, 0, 0, p.focus, p.range, p.blur * t.height, 0], { 1: t.depth, 2: source, 3: 'sampler' }, { group: 'far', size: SEE }); source = t.soft.texture; }
    const m = (this.meter ??= { light: this._texture([METER, METER], FORMAT, { levels: Math.log2(METER) + 1 }), eyes: [0, 1].map(() => this._texture([1, 1], FORMAT)), at: 0, open: false });
    const last = ({ texel = [0, 0], eye = [0, 0, 0, 0], spill = 0 }) => [t.width, t.height, ...texel, ...eye, p.exposure, spill, p.contrast, p.saturation, ...p.white, p.frame % 1024, p.vignette, p.grain, TONES.indexOf(p.tone), 0];
    if (p.auto > 0) {
      this._draw(encoder, 'measure', m.light.createView({ baseMipLevel: 0, mipLevelCount: 1 }), null, { 1: 'sampler', 2: source });
      // (The levels under it are made between one lot of passes and the next.)
      d.queue.submit([encoder.finish()]); this.mipmaps(m.light, FORMAT); encoder = d.createCommandEncoder();
      const to = 1 - m.at; this._draw(encoder, 'adapt', m.eyes[to].createView(), last({ eye: [p.auto, m.open ? 1 - Math.exp(-p.dt * p.speed) : 1, p.stops, 0] }), { 2: m.light, 4: m.eyes[m.at] }); m.at = to; m.open = true;
    } else if (m.open) { m.eyes.forEach((o) => o.destroy()); m.eyes = [0, 1].map(() => this._texture([1, 1], FORMAT)); m.open = false; }
    let spill = null;
    if (p.bloom > 0 && t.down.length) {
      let from = { width: t.width, height: t.height, texture: source };
      t.down.forEach((to, i) => { this._draw(encoder, 'down', to.texture.createView(), last({ texel: [1 / from.width, 1 / from.height], eye: [0, 0, 0, i ? 0 : 1] }), { 1: 'sampler', 2: from.texture }); from = to; });
      for (let i = t.up.length - 1; i >= 0; i--) { this._draw(encoder, 'up', t.up[i].texture.createView(), last({ texel: [1 / from.width, 1 / from.height] }), { 1: 'sampler', 2: from.texture, 3: t.down[i].texture }); from = t.up[i]; }
      spill = from.texture;
    }
    this._draw(encoder, 'finish', view, last({ spill: spill ? p.bloom : 0 }), { 1: 'sampler', 2: source, 3: spill ?? source, 4: m.eyes[m.at] }, { format: this.canvasFormat });
    return encoder;
  }

  _drop(t) { if (t) for (const o of [t.msaa, t.depth, t.resolve, t.soft?.texture, ...(t.open ?? []), ...(t.down ?? []).map((p) => p.texture), ...(t.up ?? []).map((p) => p.texture)]) o?.destroy(); }
  dispose() { this._drop(this.targets); this._drop(this.depths); if (this.meter) for (const o of [this.meter.light, ...this.meter.eyes]) o.destroy(); this.targets = this.depths = this.meter = null; }
}
