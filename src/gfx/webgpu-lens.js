import { depthTerms, LENS_WGSL, lensLevels } from './lens.js';

const FORMAT = 'rgba16float';
/** The uniforms of one pass, and how far apart they lie. */
const STRIDE = 256, SIZE = 48;

/** The lens (lens.js) in WebGPU: somewhere to draw the scene, and what is done with it on its way to the canvas. */
export class WebGPULens {
  constructor(device, canvasFormat, samples, depthFormat) {
    Object.assign(this, { device, canvasFormat, samples, depthFormat, targets: null, pipelines: null });
    this.format = FORMAT;
    this.sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.buffer = device.createBuffer({ size: STRIDE * 16, usage: globalThis.GPUBufferUsage.UNIFORM | globalThis.GPUBufferUsage.COPY_DST });
  }

  /** What the scene is drawn in, `width` by `height`, kept until the size changes: { msaa, resolve, depth }. */
  target(width, height, spread) {
    const t = this.targets, d = this.device, T = globalThis.GPUTextureUsage;
    if (t && t.width === width && t.height === height && t.spread === spread) return t;
    this.dispose();
    const made = [], texture = (size, format, sampleCount, usage) => { const o = d.createTexture({ size, format, sampleCount, usage }); made.push(o); return o; };
    const level = ([w, h]) => ({ width: w, height: h, texture: texture([w, h], FORMAT, 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING) }), sizes = lensLevels(width, height, spread), size = [width, height];
    this.targets = {
      width, height, spread, made,
      msaa: texture(size, FORMAT, this.samples, T.RENDER_ATTACHMENT),
      depth: texture(size, this.depthFormat, this.samples, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING),
      resolve: texture(size, FORMAT, 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING),
      down: sizes.map(level), up: sizes.slice(0, -1).map(level),
    };
    return this.targets;
  }

  _pipelines() {
    const d = this.device, module = d.createShaderModule({ code: LENS_WGSL });
    const make = (entryPoint, format) => d.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint, targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
    return { down: make('down', FORMAT), up: make('up', FORMAT), finish: make('finish', this.canvasFormat) };
  }

  /** What was drawn in the target, through the lens, onto `view`: the passes are added to `encoder`. */
  finish(encoder, view, lens, projection) {
    this.pipelines ??= this._pipelines();
    const t = this.targets, d = this.device, [a, b] = depthTerms(projection), focus = lens.focus === null ? [0, 0, 0] : [lens.focus, lens.range, lens.blur * t.height];
    let n = 0;
    const draw = (name, to, texel, source, level = null, threshold = 0, bloom = 0) => {
      const pipeline = this.pipelines[name], offset = STRIDE * n++;
      d.queue.writeBuffer(this.buffer, offset, new Float32Array([...texel, t.width, t.height, a, b, threshold, bloom, ...focus, 0]));
      const entries = [{ binding: 0, resource: { buffer: this.buffer, offset, size: SIZE } }, { binding: 1, resource: this.sampler }, { binding: 2, resource: source.createView() }];
      if (level) entries.push({ binding: 3, resource: level.createView() });
      if (name === 'finish') entries.push({ binding: 4, resource: t.depth.createView() });
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: to, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, d.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }));
      pass.draw(3);
      pass.end();
    };
    let spill = null;
    if (lens.bloom > 0 && t.down.length > 0) {
      let from = { width: t.width, height: t.height, texture: t.resolve };
      t.down.forEach((to, i) => { draw('down', to.texture.createView(), [1 / from.width, 1 / from.height], from.texture, null, i ? 0 : lens.threshold); from = to; });
      for (let i = t.up.length - 1; i >= 0; i--) { draw('up', t.up[i].texture.createView(), [0.5 / from.width, 0.5 / from.height], from.texture, t.down[i].texture); from = t.up[i]; }
      spill = from.texture;
    }
    draw('finish', view, [0, 0], t.resolve, spill ?? t.resolve, 0, spill ? lens.bloom : 0);
  }

  dispose() {
    for (const o of this.targets?.made ?? []) o.destroy();
    this.targets = null;
  }
}
