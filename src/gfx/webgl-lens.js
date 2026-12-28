import { depthTerms, LENS_GLSL, lensLevels } from './lens.js';

/** The lens (lens.js) in WebGL 2: somewhere to draw the scene, and what is done with it on its way to the canvas. */
export class WebGLLens {
  constructor(gl, Uniforms) {
    this.gl = gl;
    this.Uniforms = Uniforms;
    this.targets = null;
    this.programs = null;
    // (Without float targets the picture is kept as the canvas would have it: what is past white spills as white does.)
    this.float = Boolean(gl.getExtension('EXT_color_buffer_float'));
  }

  /** The framebuffer the scene goes in, `width` by `height`, kept until the size changes. */
  target(width, height, spread) {
    const gl = this.gl, t = this.targets;
    if (t && t.width === width && t.height === height && t.spread === spread) return t.scene;
    this.dispose();
    const format = this.float ? gl.RGBA16F : gl.RGBA8, textures = [], buffers = [], framebuffers = [];
    const texture = (internal, w, h, filter) => {
      const o = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, o);
      gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_MIN_FILTER, filter]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      textures.push(o);
      return o;
    };
    const framebuffer = (attach) => {
      const o = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, o);
      attach();
      framebuffers.push(o);
      return o;
    };
    const samples = (internal) => {
      const o = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, o);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, internal, width, height);
      buffers.push(o);
      return o;
    };
    const color = samples(format), depth = samples(gl.DEPTH_COMPONENT24);
    const scene = framebuffer(() => {
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    });
    const picture = texture(format, width, height, gl.LINEAR), far = texture(gl.DEPTH_COMPONENT24, width, height, gl.NEAREST);
    const resolve = framebuffer(() => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, far, 0);
    });
    const level = ([w, h]) => {
      const o = texture(format, w, h, gl.LINEAR);
      return { width: w, height: h, texture: o, framebuffer: framebuffer(() => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o, 0)) };
    };
    const sizes = lensLevels(width, height, spread);
    this.targets = { width, height, spread, scene, resolve, picture, far, down: sizes.map(level), up: sizes.slice(0, -1).map(level), textures, buffers, framebuffers };
    return scene;
  }

  _link(fragment) {
    const gl = this.gl, handle = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, LENS_GLSL.vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(handle, shader);
      return shader;
    });
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(`gfx: a lens program failed to link\n${[...shaders.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(handle)].filter(Boolean).join('\n')}`);
    for (const s of shaders) gl.deleteShader(s);
    return { handle, uniforms: new this.Uniforms(gl, handle) };
  }

  /** What was drawn in the target, through the lens, onto the canvas. The context is left to be set again (`_forget`). */
  finish(lens, projection) {
    const gl = this.gl, t = this.targets, all = [0, 0, t.width, t.height];
    this.programs ??= { down: this._link(LENS_GLSL.down), up: this._link(LENS_GLSL.up), finish: this._link(LENS_GLSL.finish) };
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.scene);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.resolve);
    gl.blitFramebuffer(...all, ...all, gl.COLOR_BUFFER_BIT | (lens.focus === null ? 0 : gl.DEPTH_BUFFER_BIT), gl.NEAREST);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.colorMask(true, true, true, true);
    const draw = (program, to, width, height, textures, set) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to);
      gl.viewport(0, 0, width, height);
      gl.useProgram(program.handle);
      Object.entries(textures).forEach(([name, texture], unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        program.uniforms.set(name, unit, 'i');
      });
      for (const [name, value, type] of set) program.uniforms.set(name, value, type);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    let spill = null;
    if (lens.bloom > 0 && t.down.length > 0) {
      let from = { width: t.width, height: t.height, texture: t.picture };
      t.down.forEach((to, i) => {
        draw(this.programs.down, to.framebuffer, to.width, to.height, { source: from.texture }, [['texel', [1 / from.width, 1 / from.height], 'v2'], ['threshold', i ? 0 : lens.threshold, 'f']]);
        from = to;
      });
      for (let i = t.up.length - 1; i >= 0; i--) {
        const to = t.up[i];
        draw(this.programs.up, to.framebuffer, to.width, to.height, { source: from.texture, level: t.down[i].texture }, [['texel', [0.5 / from.width, 0.5 / from.height], 'v2']]);
        from = to;
      }
      spill = from.texture;
    }
    const focus = lens.focus === null ? [0, 0, 0] : [lens.focus, lens.range, lens.blur * t.height];
    draw(this.programs.finish, null, t.width, t.height, { scene: t.picture, depth: t.far, spill: spill ?? t.picture }, [
      ['size', [t.width, t.height], 'v2'], ['terms', depthTerms(projection), 'v2'], ['focus', focus, 'v3'], ['bloom', spill ? lens.bloom : 0, 'f'],
    ]);
    // Nothing is drawn into what is still bound to be read.
    for (let unit = 0; unit < 3; unit++) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, null); }
    gl.depthMask(true);
  }

  dispose() {
    const gl = this.gl, t = this.targets;
    if (!t) return;
    for (const o of t.framebuffers) gl.deleteFramebuffer(o);
    for (const o of t.textures) gl.deleteTexture(o);
    for (const o of t.buffers) gl.deleteRenderbuffer(o);
    this.targets = null;
  }
}
