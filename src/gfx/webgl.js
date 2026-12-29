/**
 * The WebGL 2 backend: compiles the GLSL in shaders/glsl.js per program key,
 * keeps geometry and textures resident, and draws what the renderer hands it.
 * Where WebGPU is not available this is what runs, and it is meant to be
 * indistinguishable from it.
 */

import { LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from './core.js';
import { DFG_DATA, DFG_SIZE } from './dfg.js';
import { keyString } from './renderer.js';
import { pmremEquirect, pmremGGX, programSources } from './shaders/glsl.js';
import { pmremLayout, pmremPlanes, pmremSchedule } from './pmrem.js';
import { WebGLLens } from './webgl-lens.js';
import { WebGLPicture } from './webgl-picture.js';

const ATTRIBUTES = ['position', 'normal', 'uv', 'color', 'outputDirection', 'instancePlace', 'instanceLook'];
/** The attributes that step once a copy rather than once a vertex: an instanced mesh's. */
const PER_INSTANCE = new Set(['instancePlace', 'instanceLook']);
/** The keys of the shadow map's programs. */
const DEPTH = { kind: 'depth', instanced: false, alpha: false };
const DEPTH_INSTANCED = { kind: 'depth', instanced: true, alpha: false };
/** The same, cut by an alpha-tested map. */
const DEPTH_CUT = { kind: 'depth', instanced: false, alpha: true };
const DEPTH_CUT_INSTANCED = { kind: 'depth', instanced: true, alpha: true };
/** The same again, that keep how far everything went as well (shutter.js). */
const MOVED = new Map([DEPTH, DEPTH_INSTANCED, DEPTH_CUT, DEPTH_CUT_INSTANCED].map((key) => [key, { ...key, moved: true }]));

export class WebGLBackend {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      depth: true,
      stencil: false,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.canvas = canvas;
    /** The most lamps a pass takes: the renderer keeps the ones that matter most. */
    this.maxLamps = 32;
    this.isWebGL = true;
    gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('EXT_color_buffer_half_float');
    this.anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
    this.maxAnisotropy = this.anisotropy ? gl.getParameter(this.anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;

    this.programs = new Map();
    this.buffers = new WeakMap();
    this.textures = new WeakMap();
    // The vertex array everything but a geometry's own draws uses (the environment's prefiltering); each geometry
    // gets one of its own for each set of attributes a program reads (`_attributes`).
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    ATTRIBUTES.forEach((name, location) => { if (PER_INSTANCE.has(name)) gl.vertexAttribDivisor(location, 1); });
    this.vaos = new WeakMap();
    this.boundVao = this.vao;
    // What the context is set to, so a draw sets only what changes (`_forget` when anything else sets it).
    this._forget();
    this.width = canvas.width;
    this.height = canvas.height;
    this.transmission = null;
    this.shadowMaps = {};
    this.dfg = this._dfgTexture();
    this.pass = null;
    gl.depthFunc(gl.LEQUAL);
  }

  setSize(width, height) {
    this.width = width;
    this.height = height;
  }

  beginFrame() {}
  endFrame() {}

  /**
   * What the draws keep of the context's state (the program, the switches, the textures on each unit) is let go:
   * after anything else has set the context directly.
   */
  _forget() {
    this.st = { program: null, blending: null, depthTest: null, depthWrite: null, colorWrite: null, cull: null, scissor: null };
    this.units = [];
    this.activeUnit = -1;
  }

  /** A texture onto a unit for a draw, unless it is there already. */
  _bindUnit(unit, texture) {
    if (this.units[unit] === texture) return;
    const gl = this.gl;
    if (this.activeUnit !== unit) { gl.activeTexture(gl.TEXTURE0 + unit); this.activeUnit = unit; }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    this.units[unit] = texture;
  }

  /** A texture bound to set it up (an upload, mipmaps): the active unit no longer holds what a draw left there. */
  _touchUnit() {
    if (this.activeUnit >= 0) this.units[this.activeUnit] = undefined;
    else this.units = [];
  }

  _scissor(rect) {
    const gl = this.gl;
    const id = rect ? rect.join(',') : '';
    if (this.st.scissor === id) return;
    if (rect) { gl.enable(gl.SCISSOR_TEST); gl.scissor(rect[0], rect[1], rect[2], rect[3]); }
    else gl.disable(gl.SCISSOR_TEST);
    this.st.scissor = id;
  }

  // ------------------------------------------------------------ passes

  /** `scissor`: for the transmission map, the pixels [x, y, width, height] (from the bottom left) that are drawn and kept; the rest is left as it was. */
  beginPass({ target, clear, frame, scissor = null, lens = null, picture = null }) {
    const gl = this.gl;
    if (target === 'canvas') {
      let to = null;
      if (picture) {
        to = this._picture().target(this.width, this.height, picture.spread);
        this._touchUnit();
      } else if (lens) {
        this.lens ??= new WebGLLens(gl, Uniforms);
        to = this.lens.target(this.width, this.height, lens.spread);
        this._touchUnit();
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, to);
      gl.viewport(0, 0, this.width, this.height);
    } else {
      const rt = this._transmissionTarget();
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.msaaFramebuffer);
      gl.viewport(0, 0, rt.width, rt.height);
    }
    this._scissor(target === 'canvas' ? null : scissor);
    gl.colorMask(true, true, true, true);
    gl.depthMask(true);
    this.st.colorWrite = true;
    this.st.depthWrite = true;
    gl.clearColor(clear[0], clear[1], clear[2], clear[3]);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.pass = { target, frame, lens, picture };
  }

  _picture() { return (this.picture ??= new WebGLPicture(this.gl, Uniforms)); }

  /** The depths of what is solid, ahead of the scene (`drawDepth`), for `occlude` and the rest of the picture; with `moves`, how everything went too. */
  beginDepthPass({ moves = false } = {}) {
    const gl = this.gl, picture = this._picture(), moving = moves && picture.float, to = picture.depthTarget(this.width, this.height, moving);
    this._touchUnit();
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.viewport(0, 0, this.width, this.height);
    this._scissor(null);
    gl.depthMask(true);
    this.st.depthWrite = true;
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (moving) {
      gl.disable(gl.BLEND);
      gl.colorMask(true, true, true, true);
      this.st.blending = 'none';
      this.st.colorWrite = true;
      picture.clearMoved();
    }
    this.pass = { target: 'depth', moving };
  }

  /** What is drawn after this may reflect what was before it (`frame.mirror`): a copy of that is kept for it. */
  beginMirrors() {
    this._scissor(null);
    this.mirror = this._picture().copy();
    this._touchUnit();
  }

  /** How open to the light each place on the screen is (picture.js): a texture the draws read by pixel. */
  occlude(occlusion, projection) {
    this._bare();
    const open = this._picture().occlude(occlusion, projection);
    this._forget();
    return open;
  }

  /** A vertex array with nothing in it, for a pass whose three corners come from no buffer. */
  _bare() {
    this.bare ??= this.gl.createVertexArray();
    this.gl.bindVertexArray(this.bare);
    this.boundVao = this.bare;
  }

  /** The part of the shadow map the draws after this go in: [x, y, width, height]. */
  shadowTile(tile) { this.gl.viewport(...tile); }

  /** `name`: whose map it goes in, the key light's own or the spots' (`lamps`). */
  beginShadowPass(light, size, name = 'key') {
    const gl = this.gl;
    const map = this._shadowTarget(size, name);
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.framebuffer);
    gl.viewport(0, 0, size[0], size[1]);
    this._scissor(null);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    this.st.depthWrite = true;
    this.st.blending = 'none';
    this.pass = { target: 'shadow' };
    return map;
  }

  endPass() {
    const gl = this.gl;
    if (this.pass?.target === 'transmission') {
      const rt = this.transmission;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rt.msaaFramebuffer);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rt.resolveFramebuffer);
      // (Where the pass was cut to a rectangle, the scissor keeps the blit to it too.)
      gl.blitFramebuffer(0, 0, rt.width, rt.height, 0, 0, rt.width, rt.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this._scissor(null);
      gl.bindTexture(gl.TEXTURE_2D, rt.texture);
      this._touchUnit();
      gl.generateMipmap(gl.TEXTURE_2D);
    } else if (this.pass?.picture) {
      this._bare();
      this.picture.finish(this.pass.picture, this.pass.frame.camera.projectionMatrix);
      this._forget();
    } else if (this.pass?.lens) {
      this._bare();
      this.lens.finish(this.pass.lens, this.pass.frame.camera.projectionMatrix);
      this._forget();
    }
    this.pass = null;
  }

  // ------------------------------------------------------------ drawing

  draw(call) {
    const frame = this.pass.frame;
    const program = this._program(call.key, call.material);
    this._use(program);
    this._state(call.state);

    const u = program.uniforms;
    u.set('modelMatrix', call.object.modelMatrix, 'm4');
    u.set('modelViewMatrix', call.object.modelViewMatrix, 'm4');
    u.set('normalMatrix', call.object.normalMatrix, 'm3');
    // What every draw in a pass shares (the camera, the lights, the shadow)
    // goes up once per program per pass: a program keeps its uniforms.
    const fresh = program.frame !== frame;
    program.frame = frame;
    if (fresh) {
      u.set('projectionMatrix', frame.camera.projectionMatrix, 'm4');
      u.set('viewMatrix', frame.camera.viewMatrix, 'm4');
      u.set('cameraPosition', frame.camera.position, 'v3');
      u.set('isOrthographic', frame.camera.isOrthographic ? 1 : 0, 'i');
      u.set('fogColor', frame.fog ? frame.fog.color : [0, 0, 0], 'v3');
      u.set('fogDensity', frame.fog ? frame.fog.density : 0, 'f');
      u.set('fogShape', frame.fog ? [frame.fog.base ?? 0, frame.fog.falloff ?? 0] : [0, 0], 'v2');
    }

    // Uploads bind whatever unit is active, so every texture is made resident
    // before any unit is assigned.
    const map = call.textures.map ? this._texture(call.textures.map) : null;
    const bumpMap = call.textures.bumpMap ? this._texture(call.textures.bumpMap) : null;
    const detailMap = call.textures.detailMap ? this._texture(call.textures.detailMap) : null;
    const emissiveMap = call.textures.emissiveMap ? this._texture(call.textures.emissiveMap) : null;
    const normalMap = call.textures.normalMap ? this._texture(call.textures.normalMap) : null;
    const ormMap = call.textures.ormMap ? this._texture(call.textures.ormMap) : null;
    let unit = 0;
    const bindTexture = (name, texture) => {
      if (!u.has(name)) return;
      this._bindUnit(unit, texture);
      u.set(name, unit, 'i');
      unit++;
    };

    if (call.key.kind === 'custom') {
      const gpu = new Map();
      for (const [name, { value }] of Object.entries(call.material.uniforms)) if (value?.isTexture) gpu.set(name, this._texture(value));
      for (const [name, { value }] of Object.entries(call.material.uniforms)) {
        if (value?.isTexture) bindTexture(name, gpu.get(name));
        else { const sent = customUniform(value); if (sent) u.set(name, ...sent); }
      }
    } else {
      for (const [name, value] of Object.entries(call.params)) u.set(name, value, uniformType(value));
      if (fresh) this._lights(u, frame);
      if (map) bindTexture('map', map);
      if (bumpMap) bindTexture('bumpMap', bumpMap);
      if (detailMap) bindTexture('detailMap', detailMap);
      if (emissiveMap) bindTexture('emissiveMap', emissiveMap);
      if (normalMap) bindTexture('normalMap', normalMap);
      if (ormMap) bindTexture('ormMap', ormMap);
      if (frame.env && call.key.envMap) bindTexture('envMap', frame.env.gpu.texture);
      bindTexture('dfgLUT', this.dfg);
      if (frame.open) bindTexture('openMap', frame.open);
      if (fresh) u.set('sceneTime', frame.time ?? 0, 'f');
      if (frame.lampShadow && u.has('lampShadowMap')) {
        bindTexture('lampShadowMap', frame.lampShadow.texture.texture);
        if (fresh) {
          u.set('lampShadowMatrix[0]', frame.lampShadow.matrices, 'm4');
          u.set('lampShadowShape', [frame.lampShadow.size, frame.lampShadow.radius], 'v2');
        }
      }
      if (frame.mirror && call.key.mirror) {
        bindTexture('mirrorDepth', this.picture.depths.depth);
        bindTexture('mirrorPicture', this.mirror.texture);
        if (fresh) {
          u.set('mirrorShape', [frame.mirror.distance, frame.mirror.strength, frame.mirror.thickness, this.mirror.levels - 1], 'v4');
          u.set('mirrorSize', [this.width, this.height], 'v2');
        }
      }
      if (frame.shadow && u.has('directionalShadowMap')) {
        bindTexture('directionalShadowMap', frame.shadow.texture.texture);
        if (fresh) {
          u.set('directionalShadowMatrix[0]', frame.shadow.matrix, 'm4');
          u.set('directionalShadowNormalBias[0]', frame.shadow.normalBias, 'f');
          u.set('directionalShadowParams', [frame.shadow.intensity, frame.shadow.bias, frame.shadow.radius, 0], 'v4');
          u.set('directionalShadowMapSize', frame.shadow.mapSize, 'v2');
          const c = frame.shadow.cascades;
          if (c) {
            u.set('cascadeMatrix[0]', c.matrices, 'm4');
            u.set('cascadeSplit', c.splits, 'v4');
            u.set('cascadeTexel', c.texels, 'v4');
            u.set('cascadeDepth', c.depths, 'v4');
            u.set('shadowSoft', c.soft, 'v2');
          }
        }
        if (frame.shadow.cascades && u.has('shadowDepth')) {
          // The same map again, its depths as they are: on a unit of its own, whose sampler does not compare.
          if (!this.plainDepth) {
            this.plainDepth = plainSampler(this.gl);
            this.gl.bindSampler(PLAIN_DEPTH_UNIT, this.plainDepth);
          }
          this._bindUnit(PLAIN_DEPTH_UNIT, frame.shadow.texture.texture);
          u.set('shadowDepth', PLAIN_DEPTH_UNIT, 'i');
        }
      }
      if (frame.transmission && u.has('transmissionSamplerMap')) {
        bindTexture('transmissionSamplerMap', this.transmission.texture);
        if (fresh) {
          u.set('transmissionSamplerSize', frame.transmission.size, 'v2');
          u.set('transmissionBounds', frame.transmission.bounds ?? [0, 0, 0, 0], 'v4');
          u.set('transmissionMaxLod', frame.transmission.maxLod ?? 0, 'f');
        }
      }
    }

    this._attributes(program, call.geometry, call.instances);
    this._submit(call.geometry, call.topology, call.start, call.count, call.instances);
  }

  drawDepth(call) {
    const cut = call.alpha ?? null;
    const key = cut ? (call.instances ? DEPTH_CUT_INSTANCED : DEPTH_CUT) : (call.instances ? DEPTH_INSTANCED : DEPTH), moved = this.pass.moving && call.moved;
    const program = this._program(moved ? MOVED.get(key) : key);
    // (Made resident before the program is used: an upload binds whatever unit is active.)
    const map = cut ? this._texture(cut.map) : null;
    this._use(program);
    this._state({ blending: 'none', depthTest: true, depthWrite: true, colorWrite: Boolean(moved), cull: call.cull });
    program.uniforms.set('modelViewMatrix', call.modelViewMatrix, 'm4');
    program.uniforms.set('projectionMatrix', call.projectionMatrix, 'm4');
    if (moved) {
      program.uniforms.set('nowMatrix', moved.now, 'm4');
      program.uniforms.set('beforeMatrix', moved.before, 'm4');
    }
    if (cut) {
      this._bindUnit(0, map);
      program.uniforms.set('map', 0, 'i');
      program.uniforms.set('alphaTest', cut.test, 'f');
      program.uniforms.set('mapTransform', cut.transform, 'm3');
    }
    this._attributes(program, call.geometry, call.instances);
    this._submit(call.geometry, call.topology, call.start, call.count, call.instances);
  }

  _submit(geometry, topology, start, count, instances = null) {
    const gl = this.gl;
    const mode = topology === 'lines' ? gl.LINES : topology === 'line-strip' ? gl.LINE_STRIP : gl.TRIANGLES;
    const index = geometry.index;
    if (index !== null) {
      const buffer = this._buffer(index, gl.ELEMENT_ARRAY_BUFFER);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
      const bytes = index.array.BYTES_PER_ELEMENT;
      const type = bytes === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      if (instances) gl.drawElementsInstanced(mode, count, type, start * bytes, instances.count);
      else gl.drawElements(mode, count, type, start * bytes);
    } else if (instances) {
      gl.drawArraysInstanced(mode, start, count, instances.count);
    } else {
      gl.drawArrays(mode, start, count);
    }
  }

  _use(program) {
    if (this.st.program === program) return;
    this.gl.useProgram(program.handle);
    this.st.program = program;
  }

  /** The switches a draw needs, set where they differ from the last draw's. */
  _state({ blending, depthTest, depthWrite, colorWrite, cull }) {
    const gl = this.gl, st = this.st;
    if (st.blending !== blending) {
      if (blending === 'none') {
        gl.disable(gl.BLEND);
      } else {
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        if (blending === 'additive') gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE);
        else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      st.blending = blending;
    }
    if (st.depthTest !== depthTest) {
      if (depthTest) gl.enable(gl.DEPTH_TEST);
      else gl.disable(gl.DEPTH_TEST);
      st.depthTest = depthTest;
    }
    if (st.depthWrite !== depthWrite) { gl.depthMask(depthWrite); st.depthWrite = depthWrite; }
    if (st.colorWrite !== colorWrite) { gl.colorMask(colorWrite, colorWrite, colorWrite, colorWrite); st.colorWrite = colorWrite; }
    if (st.cull !== cull) {
      if (cull === 'none') {
        gl.disable(gl.CULL_FACE);
        gl.frontFace(gl.CCW);
      } else {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        gl.frontFace(cull === 'front' ? gl.CW : gl.CCW);
      }
      st.cull = cull;
    }
  }

  _lights(u, frame) {
    u.set('ambientLightColor', frame.ambient, 'v3');
    frame.directional.forEach((l, i) => {
      u.set(`directionalLightDirection[${i}]`, l.direction, 'v3');
      u.set(`directionalLightColor[${i}]`, l.color, 'v3');
    });
    frame.point.forEach((l, i) => {
      u.set(`pointLightPosition[${i}]`, l.position, 'v3');
      u.set(`pointLightColor[${i}]`, l.color, 'v3');
      u.set(`pointLightDistance[${i}]`, l.distance, 'f');
      u.set(`pointLightDecay[${i}]`, l.decay, 'f');
      if (l.cone) {
        u.set(`spotLightCone[${i}]`, l.cone.slice(0, 4), 'v4');
        u.set(`spotLightWhole[${i}]`, l.cone[4], 'f');
        if (frame.lampShadow) u.set(`spotLightShade[${i}]`, l.shade ?? NO_SHADE, 'v4');
      }
    });
    frame.hemi.forEach((l, i) => {
      u.set(`hemisphereLightDirection[${i}]`, l.direction, 'v3');
      u.set(`hemisphereLightSkyColor[${i}]`, l.skyColor, 'v3');
      u.set(`hemisphereLightGroundColor[${i}]`, l.groundColor, 'v3');
    });
  }

  /**
   * The geometry's buffers onto the attributes the program reads: through a vertex array of the geometry's own for
   * that set of attributes (and copies), made once, so a draw binds one thing rather than pointing every attribute.
   */
  _attributes(program, geometry, instances = null) {
    const gl = this.gl;
    const place = instances?.place, look = instances?.look;
    const sources = ATTRIBUTES.map((name, location) => (!program.attributes[location] ? undefined
      : name === 'instancePlace' ? place : name === 'instanceLook' ? look : geometry.attributes[name]));
    let entries = this.vaos.get(geometry);
    if (!entries) {
      entries = [];
      this.vaos.set(geometry, entries);
      geometry.addEventListener?.('dispose', () => {
        for (const e of this.vaos.get(geometry) ?? []) gl.deleteVertexArray(e.vao);
        this.vaos.delete(geometry);
        if (this.boundVao !== this.vao) { gl.bindVertexArray(this.vao); this.boundVao = this.vao; }
      });
    }
    let entry = null;
    for (const e of entries) {
      if (e.mask !== program.mask) continue;
      let same = true;
      for (let k = 0; k < sources.length; k++) if (e.sources[k] !== sources[k]) { same = false; break; }
      if (same) { entry = e; break; }
    }
    if (!entry) {
      // (A geometry given other attributes, or drawn with other copies, gets another; the oldest few are let go.)
      if (entries.length >= 8) gl.deleteVertexArray(entries.shift().vao);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      this.boundVao = vao;
      for (let location = 0; location < ATTRIBUTES.length; location++) {
        const attribute = sources[location];
        if (PER_INSTANCE.has(ATTRIBUTES[location])) gl.vertexAttribDivisor(location, 1);
        if (attribute === undefined) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, this._buffer(attribute, gl.ARRAY_BUFFER));
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, attribute.itemSize, gl.FLOAT, attribute.normalized, 0, 0);
      }
      entries.push({ mask: program.mask, sources, vao });
      return;
    }
    if (this.boundVao !== entry.vao) { gl.bindVertexArray(entry.vao); this.boundVao = entry.vao; }
  }

  // ------------------------------------------------------------ resources

  _program(key, material) {
    const id = keyString(key) + (key.kind === 'custom' ? `#${material.version}` : '');
    let program = this.programs.get(id);
    if (program) return program;
    const gl = this.gl;
    const [vs, fs] = programSources(key, material);
    const handle = gl.createProgram();
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(handle, shader);
      return shader;
    };
    const v = compile(gl.VERTEX_SHADER, vs);
    const f = compile(gl.FRAGMENT_SHADER, fs);
    ATTRIBUTES.forEach((name, location) => gl.bindAttribLocation(handle, location, name));
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      const log = [gl.getShaderInfoLog(v), gl.getShaderInfoLog(f), gl.getProgramInfoLog(handle)].filter(Boolean).join('\n');
      throw new Error(`gfx: ${key.kind} program failed to link\n${log}`);
    }
    const attributes = ATTRIBUTES.map((name) => gl.getAttribLocation(handle, name) !== -1);
    const mask = attributes.reduce((m, on, k) => (on ? m | (1 << k) : m), 0);
    program = { handle, attributes, mask, uniforms: new Uniforms(gl, handle) };
    this.programs.set(id, program);
    return program;
  }

  /** Uploads whatever changed since the last sync; draws use what is resident. */
  syncGeometry(geometry) {
    const gl = this.gl;
    for (const name of ATTRIBUTES) {
      const attribute = geometry.attributes[name];
      if (attribute) this._buffer(attribute, gl.ARRAY_BUFFER, true);
    }
  }

  /** The same for one attribute on its own: an instanced mesh's copies. */
  syncAttribute(attribute) {
    this._buffer(attribute, this.gl.ARRAY_BUFFER, true);
  }

  _buffer(attribute, target, sync = false) {
    const gl = this.gl;
    let entry = this.buffers.get(attribute);
    if (!entry) {
      entry = { buffer: gl.createBuffer(), version: -1, byteLength: 0 };
      this.buffers.set(attribute, entry);
    }
    if (entry.version !== attribute.version && (sync || entry.version === -1 || target === gl.ELEMENT_ARRAY_BUFFER)) {
      const data = attribute.array instanceof Float64Array ? new Float32Array(attribute.array) : attribute.array;
      gl.bindBuffer(target, entry.buffer);
      if (entry.byteLength === data.byteLength) gl.bufferSubData(target, 0, data);
      else gl.bufferData(target, data, entry.version === -1 ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
      entry.byteLength = data.byteLength;
      entry.version = attribute.version;
      if (attribute.freeAfterUpload) attribute.array = new attribute.array.constructor(0);
    }
    return entry.buffer;
  }

  /** Draws smaller from here to `endCapture`: for a picture that is kept, not shown. */
  beginCapture(scale) {
    this.whole = [this.width, this.height];
    this.width = Math.max(1, Math.round(this.width * scale));
    this.height = Math.max(1, Math.round(this.height * scale));
  }

  endCapture() { [this.width, this.height] = this.whole; }

  /** Copies what was just drawn on the canvas into `texture`. */
  keepFrame(texture) {
    const gl = this.gl, handle = this._texture(texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, handle);
    this._touchUnit();
    const entry = this.textures.get(texture);
    if (entry.width === this.width && entry.height === this.height) gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, this.width, this.height);
    else {
      gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 0, 0, this.width, this.height, 0);
      for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      entry.width = this.width; entry.height = this.height;
    }
  }

  _texture(texture) {
    const gl = this.gl;
    let entry = this.textures.get(texture);
    if (!entry) {
      entry = { handle: gl.createTexture(), version: -1 };
      this.textures.set(texture, entry);
      texture.addEventListener('dispose', () => {
        gl.deleteTexture(entry.handle);
        this.textures.delete(texture);
      });
    }
    if (entry.version !== texture.version && texture.image) {
      const image = texture.image;
      const given = texture.mipmaps ?? [];
      const mipmaps = (texture.generateMipmaps || given.length > 1) && texture.minFilter === LinearMipmapLinearFilter;
      const levels = mipmaps ? Math.floor(Math.log2(Math.max(image.width, image.height))) + 1 : 1;
      if (entry.handle && entry.version !== -1) {
        gl.deleteTexture(entry.handle);
        entry.handle = gl.createTexture();
      }
      gl.bindTexture(gl.TEXTURE_2D, entry.handle);
      this._touchUnit();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, texture.flipY);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, texture.premultiplyAlpha);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      const wide = image.data instanceof Uint16Array;
      const internal = wide ? gl.RGBA16F : texture.colorSpace === SRGBColorSpace ? gl.SRGB8_ALPHA8 : gl.RGBA8;
      gl.texStorage2D(gl.TEXTURE_2D, levels, internal, image.width, image.height);
      if (image.data && ArrayBuffer.isView(image.data)) {
        // DataTexture stores tightly packed RGBA8 texels (or 16-bit floats, gfx/hdr.js), not a DOM image.
        if (image.data.byteLength !== image.width * image.height * (wide ? 8 : 4)) {
          throw new Error('WebGL DataTexture expects RGBA8 texels');
        }
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, image.width, image.height, gl.RGBA, wide ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, image.data);
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, texture.wrapS === RepeatWrapping ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, texture.wrapT === RepeatWrapping ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      if (this.anisotropy && texture.anisotropy > 1) {
        gl.texParameterf(gl.TEXTURE_2D, this.anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(texture.anisotropy, this.maxAnisotropy));
      }
      if (mipmaps) {
        // The levels not given are made from the image; those given then take their places.
        if (given.length < levels) gl.generateMipmap(gl.TEXTURE_2D);
        for (let level = 1; level < Math.min(given.length, levels); level++) {
          const m = given[level];
          gl.texSubImage2D(gl.TEXTURE_2D, level, 0, 0, m.width, m.height, gl.RGBA, gl.UNSIGNED_BYTE, m.data);
        }
      }
      entry.version = texture.version;
    }
    return entry.handle;
  }

  _dfgTexture() {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    this._touchUnit();
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, DFG_SIZE, DFG_SIZE, 0, gl.RG, gl.HALF_FLOAT, DFG_DATA);
    setLinearClamp(gl, false);
    return texture;
  }

  _transmissionTarget() {
    const gl = this.gl;
    const width = this.width, height = this.height;
    let rt = this.transmission;
    if (rt && rt.width === width && rt.height === height) return rt;
    if (rt) {
      gl.deleteTexture(rt.texture);
      gl.deleteRenderbuffer(rt.color);
      gl.deleteRenderbuffer(rt.depth);
      gl.deleteFramebuffer(rt.msaaFramebuffer);
      gl.deleteFramebuffer(rt.resolveFramebuffer);
    }
    const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    this._touchUnit();
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, width, height);
    setLinearClamp(gl, true);
    const color = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, color);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA16F, width, height);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, width, height);
    const msaaFramebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFramebuffer);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const resolveFramebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, resolveFramebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    rt = { width, height, texture, color, depth, msaaFramebuffer, resolveFramebuffer };
    this.transmission = rt;
    return rt;
  }

  _shadowTarget([width, height], name) {
    const gl = this.gl, was = this.shadowMaps[name];
    if (was && was.width === width && was.height === height) return was;
    if (was) {
      gl.deleteTexture(was.texture);
      gl.deleteFramebuffer(was.framebuffer);
      this.units = [];
    }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    this._touchUnit();
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    setLinearClamp(gl, false);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return (this.shadowMaps[name] = { width, height, texture, framebuffer });
  }

  // ------------------------------------------------------------ environment

  /** Studio texture in, prefiltered cube-UV atlas out — see pmrem.js for the schedule. */
  prefilterEquirectangular(texture) {
    const gl = this.gl;
    // This sets the context itself, on the vertex array of its own.
    gl.bindVertexArray(this.vao);
    this.boundVao = this.vao;
    // (Its source is made resident first, while the unit it lands on is still known.)
    this._texture(texture);
    const layout = pmremLayout(texture.image.width);
    const planes = pmremPlanes(layout.lodMax);
    const target = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, layout.width, layout.height);
      setLinearClamp(gl, false);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { texture: t, framebuffer: fb };
    };
    const atlas = target();
    const pingPong = target();

    const link = ([vs, fs]) => {
      const handle = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(handle, shader);
      }
      ATTRIBUTES.forEach((name, location) => gl.bindAttribLocation(handle, location, name));
      gl.linkProgram(handle);
      return { handle, uniforms: new Uniforms(gl, handle) };
    };
    const equirect = link(pmremEquirect());
    const ggx = link(pmremGGX(layout));

    const drawPlane = (plane) => {
      const position = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, position);
      gl.bufferData(gl.ARRAY_BUFFER, plane.position, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      const direction = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, direction);
      gl.bufferData(gl.ARRAY_BUFFER, plane.outputDirection, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 0, 0);
      for (const location of [1, 2, 3, 5, 6]) gl.disableVertexAttribArray(location);
      gl.drawArrays(gl.TRIANGLES, 0, 36);
      gl.disableVertexAttribArray(4);
      gl.deleteBuffer(position);
      gl.deleteBuffer(direction);
    };

    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.colorMask(true, true, true, true);
    gl.enable(gl.SCISSOR_TEST);
    const viewport = (v) => { gl.viewport(v[0], v[1], v[2], v[3]); gl.scissor(v[0], v[1], v[2], v[3]); };

    gl.bindFramebuffer(gl.FRAMEBUFFER, atlas.framebuffer);
    viewport([0, 0, 3 * layout.cubeSize, 2 * layout.cubeSize]);
    gl.useProgram(equirect.handle);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._texture(texture));
    equirect.uniforms.set('envMap', 0, 'i');
    drawPlane(planes[0]);

    gl.useProgram(ggx.handle);
    ggx.uniforms.set('envMap', 0, 'i');
    for (const pass of pmremSchedule(layout, planes)) {
      const from = pass.source === 'atlas' ? atlas : pingPong;
      const to = pass.target === 'atlas' ? atlas : pingPong;
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer);
      viewport(pass.viewport);
      gl.bindTexture(gl.TEXTURE_2D, from.texture);
      ggx.uniforms.set('roughness', pass.roughness, 'f');
      ggx.uniforms.set('mipInt', pass.mipInt, 'f');
      drawPlane(planes[pass.plane]);
    }

    gl.disable(gl.SCISSOR_TEST);
    gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this._forget();
    gl.deleteFramebuffer(atlas.framebuffer);
    gl.deleteFramebuffer(pingPong.framebuffer);
    gl.deleteTexture(pingPong.texture);
    gl.deleteProgram(equirect.handle);
    gl.deleteProgram(ggx.handle);

    return {
      isCubeUVTexture: true,
      texelWidth: layout.texelWidth,
      texelHeight: layout.texelHeight,
      maxMip: layout.maxMip,
      gpu: { texture: atlas.texture },
      dispose: () => gl.deleteTexture(atlas.texture),
    };
  }
}

/** A spot that has no shadow of its own. */
const NO_SHADE = [-1, 0, 0, 1];
/** The unit the shadow map is read plainly on, past any the draws hand out. */
const PLAIN_DEPTH_UNIT = 15;
function plainSampler(gl) {
  const s = gl.createSampler();
  for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.NONE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(s, k, v);
  return s;
}

function setLinearClamp(gl, mipmaps) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
}

function uniformType(value) {
  if (typeof value === 'number') return 'f';
  switch (value.length) {
    case 2: return 'v2';
    case 3: return 'v3';
    case 4: return 'v4';
    case 9: return 'm3';
    case 16: return 'm4';
    default: throw new Error('gfx: unexpected uniform value');
  }
}

/** What a hand-written material's uniform is sent as: [its numbers, their type], or null for what cannot be. */
export function customUniform(value) {
  if (typeof value === 'number') return [value, 'f'];
  if (value?.isColor) return [[value.r, value.g, value.b], 'v3'];
  if (value?.isVector2) return [[value.x, value.y], 'v2'];
  if (value?.isVector3) return [[value.x, value.y, value.z], 'v3'];
  if (value?.isVector4) return [[value.x, value.y, value.z, value.w], 'v4'];
  if (value?.isMatrix4) return [value.elements, 'm4'];
  return null;
}

/** Uniform locations, looked up once per program and name; and the value each was last set to, so it is set again only when it changes. */
export class Uniforms {
  constructor(gl, program) {
    this.gl = gl;
    this.program = program;
    this.locations = new Map();
    this.values = new Map();
  }

  location(name) {
    let location = this.locations.get(name);
    if (location === undefined) {
      location = this.gl.getUniformLocation(this.program, name);
      this.locations.set(name, location);
    }
    return location;
  }

  has(name) { return this.location(name) !== null; }

  set(name, value, type) {
    const location = this.location(name);
    if (location === null) return;
    // A program keeps its uniforms: what is already there is not sent again.
    const last = this.values.get(name);
    if (type === 'f' || type === 'i') {
      if (last === value) return;
      this.values.set(name, value);
    } else {
      const n = value.length;
      if (last !== undefined && last.length === n) {
        let k = 0;
        while (k < n && last[k] === value[k]) k++;
        if (k === n) return;
        for (let j = k; j < n; j++) last[j] = value[j];
      } else {
        this.values.set(name, Float64Array.from(value));
      }
    }
    const gl = this.gl;
    switch (type) {
      case 'f': gl.uniform1f(location, value); break;
      case 'i': gl.uniform1i(location, value); break;
      case 'v2': gl.uniform2fv(location, value); break;
      case 'v3': gl.uniform3fv(location, value); break;
      case 'v4': gl.uniform4fv(location, value); break;
      case 'm3': gl.uniformMatrix3fv(location, false, value); break;
      case 'm4': gl.uniformMatrix4fv(location, false, value); break;
    }
  }
}
