import { depthTerms, LENS_GLSL, lensLevels } from './lens.js';
import { METER, PICTURE_GLSL } from './picture-shaders.js';
import { TONES } from './picture.js';
import { MIST_GLSL, packMist } from './mist.js';
import { NOWHERE, SHUTTER_FAR, SHUTTER_GLSL } from './shutter.js';

const PASSES = { ...PICTURE_GLSL, ...MIST_GLSL, ...SHUTTER_GLSL };

/** The whole range of light (picture.js) in WebGL 2: where the scene and its depths are drawn, and what is done with them on the way to the canvas. */
export class WebGLPicture {
  constructor(gl, Uniforms) {
    Object.assign(this, { gl, Uniforms, targets: null, depths: null, meter: null, programs: {} });
    // (Without float targets there is nothing brighter than white to bring down, but the rest of it is done all the same.)
    this.float = Boolean(gl.getExtension('EXT_color_buffer_float')); gl.getExtension('OES_texture_float_linear');
    this.format = this.float ? gl.RGBA16F : gl.RGBA8;
  }

  _texture(internal, w, h, filter, levels = 1) {
    const gl = this.gl, o = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o); gl.texStorage2D(gl.TEXTURE_2D, levels, internal, w, h);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_NEAREST : filter]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return o;
  }

  _into(texture, attachment = this.gl.COLOR_ATTACHMENT0, depth = null) {
    const gl = this.gl, o = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, o); gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, texture, 0);
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    if (attachment === gl.DEPTH_ATTACHMENT) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); } return o;
  }

  /** The framebuffer the scene goes in, `width` by `height`, kept until the size changes. */
  target(width, height, spread) {
    const gl = this.gl, t = this.targets; if (t && t.width === width && t.height === height && t.spread === spread) return t.scene;
    this._drop(t);
    const samples = (internal) => { const o = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, o); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, internal, width, height); return o; };
    const color = samples(this.format), depth = samples(gl.DEPTH_COMPONENT24), scene = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const plate = (w, h) => { const texture = this._texture(this.format, w, h, gl.LINEAR); return { width: w, height: h, texture, framebuffer: this._into(texture) }; };
    const picture = this._texture(this.format, width, height, gl.LINEAR), far = this._texture(gl.DEPTH_COMPONENT24, width, height, gl.NEAREST), resolve = this._into(picture, gl.COLOR_ATTACHMENT0, far);
    const sizes = lensLevels(width, height, spread), down = sizes.map(([w, h]) => plate(w, h)), up = sizes.slice(0, -1).map(([w, h]) => plate(w, h));
    this.targets = { width, height, spread, scene, resolve, picture, far, down, up, plate, spare: [], mist: null, copy: null, buffers: [color, depth], framebuffers: [scene, resolve], textures: [picture, far] };
    return scene;
  }

  /** The framebuffer the depths go in ahead of the scene; with `moves`, one that keeps how everything went as well. */
  depthTarget(width, height, moves = false) {
    const gl = this.gl, t = this._depths(width, height); if (!moves) return t.framebuffer;
    if (!t.moved) { t.moved = this._texture(gl.RG16F, width, height, gl.NEAREST); t.moving = this._into(t.moved, gl.COLOR_ATTACHMENT0, t.depth); t.textures.push(t.moved); t.framebuffers.push(t.moving); }
    return t.moving;
  }

  /** (What stands for the sky there, which goes as the camera turns.) */
  clearMoved() { this.gl.clearBufferfv(this.gl.COLOR, 0, [NOWHERE, NOWHERE, 0, 0]); }

  _depths(width, height) {
    const gl = this.gl, t = this.depths; if (t && t.width === width && t.height === height) return t;
    this._drop(t); const depth = this._texture(gl.DEPTH_COMPONENT24, width, height, gl.NEAREST), open = [0, 1].map(() => this._texture(gl.R8, width, height, gl.LINEAR)), framebuffer = this._into(depth, gl.DEPTH_ATTACHMENT), into = open.map((o) => this._into(o));
    this.depths = { width, height, depth, open, into, framebuffer, textures: [depth, ...open], framebuffers: [framebuffer, ...into] }; return this.depths;
  }

  /** A copy of what is drawn so far, for what is drawn next to reflect: { texture, levels }. */
  copy() {
    const gl = this.gl, t = this.targets, all = [0, 0, t.width, t.height];
    if (!t.copy) { const levels = Math.max(1, Math.floor(Math.log2(Math.min(t.width, t.height))) - 1), texture = this._texture(this.format, t.width, t.height, gl.LINEAR, levels); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); t.copy = { texture, levels, framebuffer: this._into(texture) }; }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.scene); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.copy.framebuffer); gl.blitFramebuffer(...all, ...all, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, t.copy.texture); gl.generateMipmap(gl.TEXTURE_2D); gl.bindFramebuffer(gl.FRAMEBUFFER, t.scene); return t.copy;
  }

  _program(name) {
    if (this.programs[name]) return this.programs[name];
    const gl = this.gl, handle = gl.createProgram(), shaders = [[gl.VERTEX_SHADER, LENS_GLSL.vertex], [gl.FRAGMENT_SHADER, PASSES[name]]].map(([type, source]) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(handle, s); return s; });
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(`gfx: the picture's ${name} failed to link\n${[...shaders.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(handle)].filter(Boolean).join('\n')}`);
    for (const s of shaders) gl.deleteShader(s);
    return (this.programs[name] = { handle, uniforms: new this.Uniforms(gl, handle) });
  }

  _begin() { const gl = this.gl; gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.colorMask(true, true, true, true); }

  _draw(name, framebuffer, width, height, textures, set = []) {
    const gl = this.gl, program = this._program(name); gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.viewport(0, 0, width, height); gl.useProgram(program.handle);
    Object.entries(textures).forEach(([key, texture], unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); program.uniforms.set(key, unit, 'i'); });
    for (const [key, value, type] of set) program.uniforms.set(key, value, type);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Nothing is drawn into what is still bound to be read.
  _end() { const gl = this.gl; for (let unit = 0; unit < 5; unit++) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, null); } gl.depthMask(true); }

  /** How open to the light each place on the screen is, from the depths drawn: a texture. The context is left to be set again (`_forget`). */
  occlude({ radius, strength }, p) {
    const t = this.depths, size = [t.width, t.height], terms = depthTerms(p); this._begin();
    this._draw('occlude', t.into[0], ...size, { depth: t.depth }, [['size', size, 'v2'], ['terms', terms, 'v2'], ['lens', [1 / p[0], 1 / p[5], p[8], p[9]], 'v4'], ['shut', [radius, strength, (t.height * p[5]) / 2], 'v3']]);
    this._draw('soften', t.into[1], ...size, { depth: t.depth, source: t.open[0] }, [['size', size, 'v2'], ['terms', terms, 'v2']]);
    this._end(); return t.open[1];
  }

  /** What was drawn in the target, onto the canvas. The context is left to be set again (`_forget`). */
  finish(p, projection) {
    const gl = this.gl, t = this.targets, all = [0, 0, t.width, t.height], size = [t.width, t.height]; gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.scene); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.resolve); gl.blitFramebuffer(...all, ...all, gl.COLOR_BUFFER_BIT | (p.focus === null ? 0 : gl.DEPTH_BUFFER_BIT), gl.NEAREST); this._begin();
    let source = t.picture;
    // (What is done over is read from one plate and written to the other.)
    let turn = 0;
    const over = (name, textures, set) => { const to = (t.spare[turn] ??= t.plate(...size)); turn = 1 - turn; this._draw(name, to.framebuffer, ...size, { source, ...textures }, set); source = to.texture; }, seen = this.depths?.depth;
    if (p.mist) {
      const small = size.map((n) => Math.max(1, Math.ceil(n / 2))), m = (t.mist ??= t.plate(...small));
      this._draw('mist', m.framebuffer, ...small, { depth: seen, lampShadowMap: p.mist.frame.lampShadow?.texture.texture ?? null, sunShadowMap: p.mist.sun?.texture.texture ?? null }, [['m', packMist(p.mist, projection, size), 'v4']]);
      over('settle', { depth: seen, mist: m.texture }, [['terms', depthTerms(projection), 'v2'], ['small', small, 'v2']]);
    }
    if (p.focus !== null) { over('defocus', { depth: t.far }, [['size', size, 'v2'], ['terms', depthTerms(projection), 'v2'], ['focus', [p.focus, p.range, p.blur * t.height], 'v3']]); }
    if (p.moved && this.depths?.moved) over('smear', { depth: seen, moved: this.depths.moved }, [['sky', p.moved.sky, 'm4'], ['open', [...size, p.motion, SHUTTER_FAR * t.height], 'v4'], ['terms', depthTerms(projection), 'v2']]);
    const eye = this._eye(p, source);
    let spill = null;
    if (p.bloom > 0 && t.down.length) {
      let from = { width: t.width, height: t.height, texture: source };
      t.down.forEach((to, i) => { this._draw('down', to.framebuffer, to.width, to.height, { source: from.texture }, [['texel', [1 / from.width, 1 / from.height], 'v2'], ['first', i ? 0 : 1, 'f']]); from = to; });
      for (let i = t.up.length - 1; i >= 0; i--) { const to = t.up[i]; this._draw('up', to.framebuffer, to.width, to.height, { source: from.texture, level: t.down[i].texture }, [['texel', [1 / from.width, 1 / from.height], 'v2']]); from = to; }
      spill = from.texture;
    }
    this._draw('finish', null, ...size, { source, spill: spill ?? source, eye }, [['size', size, 'v2'], ['let_', [p.exposure, spill ? p.bloom : 0, p.contrast, p.saturation], 'v4'], ['white', [...p.white, p.frame % 1024], 'v4'], ['last', [p.vignette, p.grain, TONES.indexOf(p.tone)], 'v3'], ['shadows', [...p.shadows, p.fringe], 'v4'], ['highlights', [...p.highlights, p.sharpen], 'v4']]);
    this._end();
  }

  /** How far the eye has opened, a texture of one pixel. */
  _eye(p, source) {
    const gl = this.gl;
    if (!this.meter) {
      const light = this._texture(this.format, METER, METER, gl.LINEAR, Math.log2(METER) + 1), eyes = [0, 1].map(() => this._texture(this.format, 1, 1, gl.NEAREST));
      this.meter = { light, eyes, into: this._into(light), eye: eyes.map((o) => this._into(o)), at: 0, open: false };
      for (const o of this.meter.eye) { gl.bindFramebuffer(gl.FRAMEBUFFER, o); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    }
    const m = this.meter; if (!(p.auto > 0) || !this.float) { if (m.open) { for (const o of m.eye) { gl.bindFramebuffer(gl.FRAMEBUFFER, o); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } m.open = false; } return m.eyes[m.at]; }
    this._draw('measure', m.into, METER, METER, { source }); gl.bindTexture(gl.TEXTURE_2D, m.light); gl.generateMipmap(gl.TEXTURE_2D);
    const to = 1 - m.at; this._draw('adapt', m.eye[to], 1, 1, { source: m.light, before: m.eyes[m.at] }, [['eye', [p.auto, m.open ? 1 - Math.exp(-p.dt * p.speed) : 1, p.stops, 0], 'v4']]);
    m.at = to; m.open = true; return m.eyes[to];
  }

  _drop(t) {
    if (!t) return; const gl = this.gl, plates = [...(t.down ?? []), ...(t.up ?? []), ...(t.spare ?? []), ...[t.mist, t.copy].filter(Boolean)];
    for (const o of [...t.framebuffers, ...plates.map((p) => p.framebuffer)]) gl.deleteFramebuffer(o); for (const o of [...t.textures, ...plates.map((p) => p.texture)]) gl.deleteTexture(o); for (const o of t.buffers ?? []) gl.deleteRenderbuffer(o);
  }

  dispose() { this._drop(this.targets); this._drop(this.depths); if (this.meter) this._drop({ framebuffers: [this.meter.into, ...this.meter.eye], textures: [this.meter.light, ...this.meter.eyes] }); this.targets = this.depths = this.meter = null; }
}
