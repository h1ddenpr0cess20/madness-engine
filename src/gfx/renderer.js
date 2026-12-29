/**
 * What is drawn, in what order, with which lights — the part of rendering that
 * does not care which GPU API is underneath. It walks the scene, culls,
 * sorts, works out the lights and shadows, and hands each draw to a backend
 * (`webgpu.js` or `webgl.js`) as a program key plus plain uniform values.
 *
 * The order of operations matters because it is visible: which transparent
 * layer lands on top, whether a mesh is culled, when `onBeforeRender` runs
 * relative to the shadow pass, all of it shows up in the picture.
 *
 * Adapted from three.js (MIT, © 2010-2026 three.js authors; see LICENSE).
 */

import {
  AdditiveBlending, BackSide, DoubleSide, FrontSide, NormalBlending, Object3D, PCFShadowMap,
} from './core.js';
import { Euler, Frustum, Matrix3, Matrix4, Sphere, Vector3, Vector4 } from './math.js';
import { pmremLayout } from './pmrem.js';
import { fitCascades } from './cascades.js';
import { lensOf } from './lens.js';
import { pictureOf } from './picture.js';

const _projScreenMatrix = new Matrix4();
const _envEuler = new Euler();
const _envMatrix = new Matrix4();
const _envRotation = new Matrix3();
const _frustum = new Frustum();
const _vector4 = new Vector4();
const _vector3 = new Vector3();
const _sphere = new Sphere();
const _within = new Frustum();
const _crop = new Matrix4();
const _cropped = new Matrix4();
const _defaultBeforeRender = Object3D.prototype.onBeforeRender;
/**
 * Where only part of the transmission map is drawn (`_transmissionRect`), the blurriest of it a transmissive draw
 * reads (a mip level: the shader's lookup is capped there), and so how far past where its rays leave it the map is
 * drawn: its bicubic taps reach up to three of that level's texels out, each 2^level pixels, and a texel of it holds
 * the pixels of its own block.
 */
const CROP_LOD = 4;
const CROP_MARGIN = 4 * 2 ** CROP_LOD + 2;

/** How many spotlights cast a shadow at once: the ones that matter most from where the camera is. */
export const LAMP_SHADOWS = 4;

function painterSortStable(a, b) {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  if (a.material.id !== b.material.id) return a.material.id - b.material.id;
  if (a.z !== b.z) return a.z - b.z;
  return a.id - b.id;
}

function reversePainterSortStable(a, b) {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  if (a.z !== b.z) return b.z - a.z;
  return a.id - b.id;
}

/** Shadow casters first, so the shadow maps line up with the first lights. */
const shadowCastingLightsFirst = (a, b) => (b.castShadow ? 2 : 0) - (a.castShadow ? 2 : 0);

const SHADOW_SIDE = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };

const colorArray = (c, scale = 1) => [c.r * scale, c.g * scale, c.b * scale];

/**
 * The renderer the stage drives: `render(scene, camera)` once a frame, the
 * canvas at `domElement`. Build one with `createRenderer()`.
 */

/** A material's emissive cells as [across, up], whole and at least 1; null for one cell a repeat. */
const cellsOf = (c) => {
  const a = Math.max(1, Math.round(c?.[0] ?? 1)), b = Math.max(1, Math.round(c?.[1] ?? 1));
  return a === 1 && b === 1 ? null : [a, b];
};

export class Renderer {
  constructor(backend, canvas) {
    this.backend = backend;
    this.domElement = canvas;
    this.shadowMap = { enabled: false, type: PCFShadowMap };
    this.sortObjects = true;
    /** Whether the transmission map is drawn only around the transmissive draws (`_transmissionRect`), or whole. */
    this.cropTransmission = true;
    this._pixelRatio = 1;
    this._width = canvas.width;
    this._height = canvas.height;
    this._animation = null;
    this._frame = 0;
    this._environments = new WeakMap();
    /** What is done to the picture before it is shown (lens.js): { bloom, threshold, spread, focus, range, blur }, or null for nothing. */
    this.lens = null;
    /** The whole range of light, exposed and graded for the screen (picture.js), in place of `lens`; null to draw straight to what the screen can show. */
    this.picture = null;
    /** What time it is, in seconds, for what moves by itself (rain on a wet road, mist going by), or null for the clock's: set it for a film that is drawn frame by frame. */
    this.clock = null;
    this._capturing = false;
    this._time = null;
    /** Where the camera and everything solid was in the picture before, for what the shutter blurs. */
    this._shot = 0;
    this._was = new WeakMap();
    this._seen = null;
  }

  /**
   * Carry on drawing through a different backend and canvas — the stage uses
   * it to drop to WebGL 2 when a WebGPU device is lost. Everything on the GPU
   * is rebuilt from the scene on the next frame.
   */
  setBackend(backend, canvas) {
    this.backend = backend;
    this.domElement = canvas;
    this._environments = new WeakMap();
    this.setSize(this._width, this._height);
  }

  get isWebGPU() { return this.backend.isWebGPU === true; }

  getPixelRatio() { return this._pixelRatio; }

  setPixelRatio(value) {
    this._pixelRatio = value;
    this.setSize(this._width, this._height, false);
  }

  /** CSS size in pixels; the drawing buffer is that times the pixel ratio. */
  setSize(width, height, updateStyle = true) {
    this._width = width;
    this._height = height;
    this.domElement.width = Math.floor(width * this._pixelRatio);
    this.domElement.height = Math.floor(height * this._pixelRatio);
    if (updateStyle !== false) {
      this.domElement.style.width = width + 'px';
      this.domElement.style.height = height + 'px';
    }
    this.backend.setSize(this.domElement.width, this.domElement.height);
  }

  setAnimationLoop(callback) {
    if (this._animation !== null) cancelAnimationFrame(this._animation);
    this._animation = null;
    if (!callback) return;
    const loop = (time) => {
      this._animation = requestAnimationFrame(loop);
      callback(time);
    };
    this._animation = requestAnimationFrame(loop);
  }

  /**
   * An equirectangular texture as a prefiltered (PMREM) environment for
   * `scene.environment`. The prefiltering itself runs on whichever backend
   * draws with it, the first time it does.
   */
  prefilterEquirectangular(texture) {
    const layout = pmremLayout(texture.image.width);
    const environment = {
      isCubeUVTexture: true,
      source: texture,
      texelWidth: layout.texelWidth,
      texelHeight: layout.texelHeight,
      maxMip: layout.maxMip,
      dispose: () => {
        this._environments.get(environment)?.dispose();
        this._environments.delete(environment);
      },
    };
    return environment;
  }

  _environment(environment) {
    let prefiltered = this._environments.get(environment);
    if (!prefiltered) {
      prefiltered = this.backend.prefilterEquirectangular(environment.source);
      this._environments.set(environment, prefiltered);
    }
    return prefiltered;
  }

  render(scene, camera) {
    scene.updateMatrixWorld();
    if (camera.parent === null) camera.updateMatrixWorld();

    _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMatrix);

    const lists = { opaque: [], transmissive: [], transparent: [], lights: [], shadows: [], beams: [] };
    this._project(scene, camera, 0, lists);
    if (this.sortObjects) {
      lists.opaque.sort(painterSortStable);
      lists.transmissive.sort(reversePainterSortStable);
      lists.transparent.sort(reversePainterSortStable);
    }

    const shadowsOn = this.shadowMap.enabled && lists.shadows.length > 0;
    lists.lights.sort(shadowCastingLightsFirst);
    const env = scene.environment ? this._environment(scene.environment) : null;
    // The lookup is turned back the other way, so the studio turns as asked.
    const turn = scene.environmentRotation;
    if (turn) _envEuler.set(-turn.x, -turn.y, -turn.z, turn.order);
    else _envEuler.set(0, 0, 0);
    const envRotation = _envRotation.setFromMatrix4(_envMatrix.makeRotationFromEuler(_envEuler)).elements;
    this.backend.beginFrame();

    let shadow = null;
    if (shadowsOn) shadow = this._renderShadows(scene, camera, lists.shadows);
    if (!this._capturing) this._shot++;
    const picture = this._capturing ? null : pictureOf(this.picture, { orthographic: camera.isOrthographicCamera === true });

    const lighting = this._setupLights(lists.lights, shadowsOn, camera);
    if (this.shadowMap.enabled && lists.beams.length > 0) lighting.lampShadow = this._renderLampShadows(scene, camera, lighting.point.filter((p) => p.spot && p.light.castShadow));
    // What the picture needs to know of what is solid before any of it is drawn: how far off it is, and where it was.
    const mirrors = picture?.reflections ? lists.opaque.filter(({ material }) => material.reflects === true && material.isMeshStandardMaterial && !material.toon) : [];
    const lit = picture && scene.fog?.lit > 0 && scene.fog.density > 0 && !camera.isOrthographicCamera;
    if (picture && !mirrors.length) picture.reflections = null;
    const context = { scene, camera, env, envRotation, lighting, shadow, open: null, time: this.clock ?? (globalThis.performance?.now() ?? 0) / 1000 % 3600 };
    if (picture && (picture.occlusion || picture.reflections || picture.motion > 0 || lit)) context.open = this._renderDepths(lists.opaque, camera, picture);

    if (lists.transmissive.length > 0) {
      const size = [this.domElement.width, this.domElement.height];
      const frame = this._frame_(context, 'linear', null);
      // Only what the glass can see through itself is drawn behind it: the part of the screen its refraction can
      // reach (`_transmissionRect`), and what is in view there. A marble is a few percent of the picture, and the
      // rest of the city would be drawn twice for nothing.
      const cut = this._transmissionRect(lists.transmissive, camera, size);
      // Cleared to white at half alpha, premultiplied by the context: where nothing opaque
      // is behind a transmissive surface, that gray is what it refracts.
      this.backend.beginPass({ target: 'transmission', clear: [0.5, 0.5, 0.5, 0.5], frame, scissor: cut?.scissor ?? null });
      this._renderItems(cut ? this._inRect(lists.opaque, cut.scissor, size) : lists.opaque, context, frame);
      this.backend.endPass();
      // `bounds`: where the glass's rays may leave it, [u0, v0, u1, v1] of the map ([0, 0, 0, 0] where all of it was
      // drawn); a ray from the very edge of a silhouette, whose position is reckoned past the surface, can be sent far
      // outside it, and reads the nearest of what was drawn this frame rather than what an earlier one left there.
      context.transmission = { size, bounds: cut?.bounds ?? [0, 0, 0, 0], maxLod: CROP_LOD };
    }

    // (The same time a frame as the eye has had to get used to the light.)
    if (picture) { const now = globalThis.performance?.now() ?? 0; Object.assign(picture, { dt: this._time === null ? 0 : Math.min(0.25, Math.max(0, (now - this._time) / 1000)), frame: this._frame }); this._time = now; }
    const frame = this._frame_(context, picture ? 'linear' : 'srgb', context.transmission ?? null);
    frame.open = context.open;
    frame.picture = picture !== null;
    const lens = this._capturing || picture ? null : lensOf(this.lens, { orthographic: camera.isOrthographicCamera === true });
    if (lit) picture.mist = this._mist(scene.fog, camera, frame);
    if (picture?.motion > 0) picture.moved = this._moved(camera);
    this.backend.beginPass({ target: 'canvas', clear: [0, 0, 0, 0], frame, ...(lens ? { lens } : {}), ...(picture ? { picture } : {}) });
    if (picture?.reflections) {
      // What reflects is drawn last of what is solid, over a copy of all the rest for it to look in.
      const last = new Set(mirrors);
      this._renderItems(lists.opaque.filter((item) => !last.has(item)), context, frame);
      frame.mirror = { ...picture.reflections };
      this.backend.beginMirrors();
      this._renderItems(mirrors, context, frame);
    } else this._renderItems(lists.opaque, context, frame);
    this._renderItems(lists.transmissive, context, frame);
    this._renderItems(lists.transparent, context, frame);
    this.backend.endPass();
    this.backend.endFrame();
    this._frame++;
  }

  /**
   * Draws `scene` as `camera` sees it and keeps the picture in `texture` (a FrameTexture) for a ShaderMaterial to read: the
   * other side of a mirror or a lake, a screen in the scene. The picture is sRGB, as it goes to the screen, its first row the
   * lowest. Call it before the frame's own `render`, which draws over it on the canvas. `scale` (0 to 1) draws it smaller,
   * where the backend can (WebGL 2).
   */
  capture(scene, camera, texture, { scale = 1 } = {}) {
    this.backend.beginCapture?.(scale);
    this._capturing = true;
    try { this.render(scene, camera); this.backend.keepFrame(texture); } finally { this._capturing = false; this.backend.endCapture?.(); }
    return texture;
  }

  /**
   * The pixels of the transmission map the transmissive draws can read: `scissor`, [x, y, width, height] counted
   * from the bottom left of the drawing buffer, and `bounds`, [u0, v0, u1, v1], where their rays can leave them,
   * before the blur; or null for all of it. A transmissive surface samples the map where its
   * refracted ray leaves it: a point inside its bounding sphere grown by its thickness (shaders' getVolumeTransmissionRay:
   * at most `thickness` times the model's largest scale from the surface), blurred by its roughness (the mip level
   * getTransmissionSample reads, whose bicubic taps reach about three of that level's texels out, at most four, of
   * 2^level pixels each). Its lookups are kept to that: their coordinates to where the rays can leave (`bounds`),
   * their blur to CROP_LOD, so the very edge of a silhouette, which the shader blurs further (its geometry roughness)
   * and whose position it reckons past the surface, reads what is around the glass this frame, not a whole picture
   * that was not drawn. Anything that cannot be bounded that way (no bounding sphere, a mesh that moves or reshapes
   * itself just before it draws, one that reaches behind the camera, glass rough enough to blur past CROP_LOD) gets
   * the whole map, as does a set of them that covers half the screen or more; and all of them do with
   * `renderer.cropTransmission = false`.
   */
  _transmissionRect(items, camera, [width, height]) {
    if (!this.cropTransmission || !(width > 0 && height > 0)) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
    const view = camera.matrixWorldInverse.elements, proj = camera.projectionMatrix.elements;
    for (const { object, geometry, material } of items) {
      if (object.onBeforeRender !== _defaultBeforeRender || object.isSprite) return null;
      const sphere = object.isInstancedMesh ? object.boundingSphere : geometry?.boundingSphere;
      if (!sphere) return null;
      // The blur the material asks for itself (the shader's floor on roughness included).
      const lod = Math.log2(width) * Math.max(material.roughness ?? 0, 0.0525) * Math.min(1, Math.max(0, (material.ior ?? 1.5) * 2 - 2));
      if (!(lod <= CROP_LOD)) return null;
      _sphere.copy(sphere).applyMatrix4(object.matrixWorld);
      const reach = _sphere.radius + Math.max(0, material.thickness ?? 0) * object.matrixWorld.getMaxScaleOnAxis();
      if (!Number.isFinite(reach)) return null;
      // The sphere's middle in view space.
      const { x, y, z } = _sphere.center;
      const vx = view[0] * x + view[4] * y + view[8] * z + view[12];
      const vy = view[1] * x + view[5] * y + view[9] * z + view[13];
      const vz = view[2] * x + view[6] * y + view[10] * z + view[14];
      if (!camera.isOrthographicCamera && vz + reach >= -camera.near) return null;
      // The corners of the cube around it, in view space, onto the screen: the cube holds the sphere, and in front of
      // the camera the picture of a cube is held by the pictures of its corners.
      for (let k = 0; k < 8; k++) {
        const cx = vx + (k & 1 ? reach : -reach), cy = vy + (k & 2 ? reach : -reach), cz = vz + (k & 4 ? reach : -reach);
        const w = proj[3] * cx + proj[7] * cy + proj[11] * cz + proj[15];
        if (!(w > 0)) return null;
        const nx = (proj[0] * cx + proj[4] * cy + proj[8] * cz + proj[12]) / w;
        const ny = (proj[1] * cx + proj[5] * cy + proj[9] * cz + proj[13]) / w;
        const px = (nx + 1) * 0.5 * width, py = (ny + 1) * 0.5 * height;
        u0 = Math.min(u0, px); u1 = Math.max(u1, px); v0 = Math.min(v0, py); v1 = Math.max(v1, py);
        x0 = Math.min(x0, px - CROP_MARGIN); x1 = Math.max(x1, px + CROP_MARGIN);
        y0 = Math.min(y0, py - CROP_MARGIN); y1 = Math.max(y1, py + CROP_MARGIN);
      }
    }
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(width, Math.ceil(x1)); y1 = Math.min(height, Math.ceil(y1));
    if (!(x1 > x0 && y1 > y0)) return { scissor: [0, 0, 1, 1], bounds: [0, 0, 1 / width, 1 / height] };
    if ((x1 - x0) * (y1 - y0) >= 0.5 * width * height) return null;
    return { scissor: [x0, y0, x1 - x0, y1 - y0], bounds: [u0 / width, v0 / height, u1 / width, v1 / height] };
  }

  /** The opaque draws that can show in `rect` (pixels, from the bottom left), in the order they came. */
  _inRect(items, [x, y, w, h], [width, height]) {
    // The view's frustum cut down to the rectangle: the projection stretched so that the rectangle fills it.
    const nx0 = (x / width) * 2 - 1, nx1 = ((x + w) / width) * 2 - 1;
    const ny0 = (y / height) * 2 - 1, ny1 = ((y + h) / height) * 2 - 1;
    const sx = 2 / (nx1 - nx0), sy = 2 / (ny1 - ny0);
    _crop.set(
      sx, 0, 0, -(nx1 + nx0) / (nx1 - nx0),
      0, sy, 0, -(ny1 + ny0) / (ny1 - ny0),
      0, 0, 1, 0,
      0, 0, 0, 1,
    );
    _within.setFromProjectionMatrix(_cropped.multiplyMatrices(_crop, _projScreenMatrix));
    return items.filter(({ object }) => object.frustumCulled === false || !(object.isMesh || object.isLine) || _within.intersectsObject(object));
  }

  _project(object, camera, groupOrder, lists) {
    if (object.visible === false) return;
    if (object.layers.test(camera.layers)) {
      if (object.isGroup) {
        groupOrder = object.renderOrder;
        if (object.boundingSphere !== null && object.frustumCulled && !sphereInView(_frustum, object)) return;
      } else if (object.isLight) {
        lists.lights.push(object);
        if (object.castShadow && object.isDirectionalLight) lists.shadows.push(object);
        if (object.castShadow && object.isSpotLight && object.intensity > 0) lists.beams.push(object);
      } else if (object.isSprite) {
        if (!object.frustumCulled || _frustum.intersectsSprite(object)) {
          this._sync(object.geometry);
          if (this.sortObjects) _vector4.setFromMatrixPosition(object.matrixWorld).applyMatrix4(_projScreenMatrix);
          if (object.material.visible) this._push(lists, object, object.geometry, object.material, groupOrder, _vector4.z, null);
        }
      } else if ((object.isMesh || object.isLine) && !(object.isInstancedMesh && object.count === 0)) {
        if (!object.frustumCulled || _frustum.intersectsObject(object)) {
          const geometry = object.geometry;
          const material = object.material;
          this._sync(geometry);
          if (object.isInstancedMesh) this._syncInstances(object);
          if (this.sortObjects) {
            if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
            const sphere = object.isInstancedMesh ? object.boundingSphere ?? geometry.boundingSphere : geometry.boundingSphere;
            _vector4.copy(sphere.center).applyMatrix4(object.matrixWorld).applyMatrix4(_projScreenMatrix);
          }
          if (Array.isArray(material)) {
            for (const group of geometry.groups) {
              const groupMaterial = material[group.materialIndex];
              if (groupMaterial && groupMaterial.visible) this._push(lists, object, geometry, groupMaterial, groupOrder, _vector4.z, group);
            }
          } else if (material.visible) {
            this._push(lists, object, geometry, material, groupOrder, _vector4.z, null);
          }
        }
      }
    }
    const children = object.children;
    for (let i = 0, l = children.length; i < l; i++) this._project(children[i], camera, groupOrder, lists);
  }

  /**
   * Vertex data goes up once a frame, as objects are gathered — before any
   * `onBeforeRender` runs. A mesh that reshapes itself in its own
   * `onBeforeRender` is therefore drawn with last frame's shape; the
   * slime's wobble is timed to that.
   */
  _sync(geometry) {
    if (geometry._syncedFrame === this._frame) return;
    geometry._syncedFrame = this._frame;
    this.backend.syncGeometry(geometry);
  }

  /** The copies of an instanced mesh go up with its geometry, once a frame. */
  _syncInstances(object) {
    if (object._syncedFrame === this._frame) return;
    object._syncedFrame = this._frame;
    this.backend.syncAttribute(object.instancePlace);
    this.backend.syncAttribute(object.instanceLook);
  }

  _push(lists, object, geometry, material, groupOrder, z, group) {
    const item = { id: object.id, object, geometry, material, groupOrder, renderOrder: object.renderOrder, z, group };
    if (material.transmission > 0.0) lists.transmissive.push(item);
    else if (material.transparent === true) lists.transparent.push(item);
    else lists.opaque.push(item);
  }

  /** The depths of what is solid, drawn ahead of it (and, where the shutter blurs, how it moved), and from them how open to the light each place is: whatever the backend keeps that in, or null where that is not asked for. */
  _renderDepths(items, camera, { occlusion, motion }) {
    const projection = camera.projectionMatrix.elements, moves = motion > 0, shot = this._shot, seen = moves ? new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse) : null;
    // (Nothing has moved yet in the first picture, nor in the first after some that were taken without.)
    this._before = moves ? (this._seen?.shot === shot - 1 ? this._seen.matrix : seen) : null;
    if (moves) this._seen = { shot, matrix: seen };
    this.backend.beginDepthPass({ moves });
    for (const { object, geometry, material, group } of items) {
      // (What moves its own vertices, or leaves no depth, is not where its geometry says.)
      if (!object.isMesh || material.isShaderMaterial || !material.depthWrite || !material.depthTest || !material.colorWrite) continue;
      const draw = this._geometryRange(object, geometry, group);
      if (draw === null || draw.count === 0) continue;
      object.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
      const moved = moves ? this._path(object, seen, shot) : null;
      this.backend.drawDepth({ geometry, ...draw, modelViewMatrix: object.modelViewMatrix.elements, projectionMatrix: projection, cull: cullMode(material.side, object), instances: instancesOf(object), alpha: alphaCutOf(material), ...(moved ? { moved } : {}) });
    }
    this.backend.endPass();
    return occlusion ? this.backend.occlude(occlusion, projection) : null;
  }

  /** From an object's own frame to the screen, in this picture and in the one before: { now, before }. */
  _path(object, seen, shot) {
    let was = this._was.get(object);
    if (!was) this._was.set(object, was = { shot: 0, last: new Matrix4(), here: new Matrix4() });
    if (was.shot !== shot) {
      if (was.shot === shot - 1) was.last.copy(was.here); else was.last.copy(object.matrixWorld);
      was.here.copy(object.matrixWorld);
      was.shot = shot;
    }
    return { now: new Matrix4().multiplyMatrices(seen, object.matrixWorld).elements, before: new Matrix4().multiplyMatrices(this._before, was.last).elements };
  }

  /** For what is not solid (the sky): from where it is on the screen to where it was, for a place as far off as can be. */
  _moved(camera) {
    const back = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    return { sky: new Matrix4().multiplyMatrices(this._before, back).elements };
  }

  /** What the light in the mist is worked out from (mist.js), beside the frame's lamps. */
  _mist(fog, camera, frame) {
    const t = frame.time, d = fog.drift;
    return {
      density: fog.density, base: fog.base, falloff: fog.falloff, lit: Math.min(1, fog.lit), reach: fog.reach, forward: Math.min(0.9, Math.max(0, fog.forward)), patchy: Math.min(1, Math.max(0, fog.patchy)), size: Math.max(0.01, fog.size),
      drift: [d.x * t, d.y * t, d.z * t], back: camera.matrixWorld.elements, eye: frame.camera.position, frame,
      // The key light's own shadow over it, from the camera's space to the map: the shafts between trees, or through a window.
      sun: this._sunOf(frame, camera),
    };
  }

  _sunOf(frame, camera) {
    const sun = frame.directional[0], shadow = frame.shadow;
    if (!sun || !shadow || !frame.numDirShadows) return null;
    const c = shadow.cascades, matrices = new Float32Array(64);
    if (c) matrices.set(c.matrices);
    else { const m = new Matrix4().fromArray(shadow.matrix).multiply(camera.matrixWorld).elements; for (let i = 0; i < 4; i++) matrices.set(m, i * 16); }
    return { direction: sun.direction, color: sun.color, matrices, splits: c ? c.splits : [1e9, 1e9, 1e9, 1e9], texture: shadow.texture, intensity: shadow.intensity };
  }

  /** The spots' shadows, each in a square of one map; which has which is kept with the lamp (`shade`). */
  _renderLampShadows(scene, camera, lamps) {
    if (!lamps.length) return null;
    const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld), far = (p) => Math.max(...p.color) / (1 + _vector3.setFromMatrixPosition(p.light.matrixWorld).distanceToSquared(eye));
    const chosen = [...lamps].sort((a, b) => far(b) - far(a)).slice(0, LAMP_SHADOWS), size = Math.max(...chosen.map((p) => p.light.shadow.mapSize.x)), across = size * 2, matrices = new Float32Array(16 * LAMP_SHADOWS);
    const texture = this.backend.beginShadowPass(chosen[0].light, [across, across], 'lamps'), crop = new Matrix4(), back = camera.matrixWorld;
    chosen.forEach((lamp, i) => {
      const { light } = lamp, { shadow } = light, column = i & 1, row = i >> 1;
      light.target.updateMatrixWorld();
      shadow.updateMatrices(light);
      this.backend.shadowTile([column * size, row * size, size, size]);
      const view = shadow.camera.matrixWorldInverse, projection = shadow.camera.projectionMatrix.elements;
      const visit = (object) => {
        if (object.visible === false) return;
        if (object.isGroup && object.boundingSphere && object.frustumCulled && !sphereInView(shadow.frustum, object)) return;
        if (object.layers.test(camera.layers) && object.isMesh && object.castShadow && !(object.isInstancedMesh && object.count === 0) && (!object.frustumCulled || shadow.frustum.intersectsObject(object))) {
          this._sync(object.geometry);
          if (object.isInstancedMesh) this._syncInstances(object);
          object.modelViewMatrix.multiplyMatrices(view, object.matrixWorld);
          for (const [material, group] of Array.isArray(object.material) ? object.geometry.groups.map((g) => [object.material[g.materialIndex], g]) : [[object.material, null]]) {
            if (!material?.visible) continue;
            const draw = this._geometryRange(object, object.geometry, group);
            if (draw !== null) this.backend.drawDepth({ geometry: object.geometry, ...draw, modelViewMatrix: object.modelViewMatrix.elements, projectionMatrix: projection, cull: 'none', instances: instancesOf(object), alpha: alphaCutOf(material) });
          }
        }
        for (const child of object.children) visit(child);
      };
      visit(scene);
      // From the camera's space to this lamp's quarter of the map.
      crop.set(0.5, 0, 0, column * 0.5, 0, 0.5, 0, row * 0.5, 0, 0, 1, 0, 0, 0, 0, 1);
      matrices.set(crop.multiply(shadow.matrix).multiply(back).elements, i * 16);
      // Which square, how dark, how wide a texel is a unit away, how near it starts.
      lamp.shade = [i, shadow.intensity, (2 * Math.tan((shadow.camera.fov * Math.PI) / 360)) / size, shadow.camera.near];
      lamp.soft = shadow.radius;
    });
    this.backend.endPass();
    return { texture, matrices, size: across, count: chosen.length, radius: Math.max(...chosen.map((p) => p.soft)) };
  }

  /** Intensities folded into colors; view-space directions are done per pass. */
  _setupLights(lights, shadowsOn, camera = null) {
    const ambient = [0, 0, 0];
    const directional = [], point = [], hemi = [], spot = [];
    for (const light of lights) {
      if (light.isAmbientLight) {
        ambient[0] += light.color.r * light.intensity;
        ambient[1] += light.color.g * light.intensity;
        ambient[2] += light.color.b * light.intensity;
      } else if (light.isDirectionalLight) {
        directional.push({ light, color: colorArray(light.color, light.intensity), castShadow: shadowsOn && light.castShadow });
      } else if (light.isSpotLight) {
        spot.push({ light, color: colorArray(light.color, light.intensity), distance: light.distance, decay: light.decay, spot: true });
      } else if (light.isPointLight) {
        point.push({ light, color: colorArray(light.color, light.intensity), distance: light.distance, decay: light.decay });
      } else if (light.isHemisphereLight) {
        hemi.push({ light, skyColor: colorArray(light.color, light.intensity), groundColor: colorArray(light.groundColor, light.intensity) });
      }
    }
    const numDirShadows = directional.filter((d) => d.castShadow).length;
    // Spots go first among the points; where a backend takes only so many, the ones that matter most from here are kept.
    const lamps = strongest([...spot, ...point], this.backend.maxLamps ?? Infinity, camera);
    return { ambient, directional: strongest(directional, this.backend.maxDirectional ?? Infinity), point: lamps, hemi, numDirShadows, numSpots: lamps.filter((p) => p.spot).length };
  }

  /** Everything a pass shares: the camera, the lights seen from it, the maps. */
  _frame_(context, output, transmission) {
    const { camera, lighting, env, shadow, scene } = context;
    const view = camera.matrixWorldInverse;
    const fog = scene?.fog ? { color: [scene.fog.color.r, scene.fog.color.g, scene.fog.color.b], density: scene.fog.density, base: scene.fog.base ?? 0, falloff: scene.fog.falloff ?? 0 } : null;
    const directional = lighting.directional.map((d) => {
      const direction = new Vector3().setFromMatrixPosition(d.light.matrixWorld);
      _vector3.setFromMatrixPosition(d.light.target.matrixWorld);
      direction.sub(_vector3).transformDirection(view);
      return { direction: direction.toArray(), color: d.color };
    });
    const point = lighting.point.map((p) => ({
      position: new Vector3().setFromMatrixPosition(p.light.matrixWorld).applyMatrix4(view).toArray(),
      color: p.color, distance: p.distance, decay: p.decay, ...(p.spot ? { cone: this._cone(p.light, view), ...(p.shade ? { shade: p.shade } : {}) } : {}),
    }));
    const hemi = lighting.hemi.map((h) => ({
      direction: new Vector3().setFromMatrixPosition(h.light.matrixWorld).transformDirection(view).toArray(),
      skyColor: h.skyColor, groundColor: h.groundColor,
    }));
    return {
      output,
      camera: {
        viewMatrix: view.elements,
        projectionMatrix: camera.projectionMatrix.elements,
        position: new Vector3().setFromMatrixPosition(camera.matrixWorld).toArray(),
        isOrthographic: camera.isOrthographicCamera === true,
      },
      ambient: lighting.ambient,
      fog,
      directional,
      point,
      hemi,
      numDirShadows: lighting.numDirShadows,
      numSpots: lighting.numSpots,
      open: null,
      shadow,
      env,
      transmission,
      lampShadow: lighting.lampShadow ?? null,
      time: context.time ?? 0,
      mirror: null,
    };
  }

  /** Which way a spot shines, seen from the camera, and the cosines of its edge and of where it begins to die away: [x, y, z, edge, whole]. */
  _cone(light, view) {
    light.target.updateMatrixWorld();
    const way = new Vector3().setFromMatrixPosition(light.matrixWorld).sub(_vector3.setFromMatrixPosition(light.target.matrixWorld)).transformDirection(view), edge = Math.cos(light.angle);
    return [...way.toArray(), edge, Math.max(edge + 1e-4, Math.cos(light.angle * (1 - light.penumbra)))];
  }

  _renderShadows(scene, camera, shadowLights) {
    let result = null;
    for (const light of shadowLights) {
      const shadow = light.shadow;
      if (shadow.cascades > 1 || shadow.softness > 0) {
        // (Only the first is sampled.)
        if (result === null) result = this._renderCascades(scene, camera, light);
        continue;
      }
      shadow.updateMatrices(light);
      const items = [];
      const collect = (object) => {
        if (object.visible === false) return;
        if (object.isGroup && object.boundingSphere && object.frustumCulled && !sphereInView(shadow.frustum, object)) return;
        if (object.layers.test(camera.layers) && (object.isMesh || object.isLine) && object.castShadow
          && !(object.isInstancedMesh && object.count === 0)
          && (!object.frustumCulled || shadow.frustum.intersectsObject(object))) {
          this._sync(object.geometry);
          if (object.isInstancedMesh) this._syncInstances(object);
          object.modelViewMatrix.multiplyMatrices(shadow.camera.matrixWorldInverse, object.matrixWorld);
          const material = object.material;
          if (Array.isArray(material)) {
            for (const group of object.geometry.groups) {
              const m = material[group.materialIndex];
              if (m && m.visible) items.push({ object, geometry: object.geometry, material: m, group });
            }
          } else if (material.visible) {
            items.push({ object, geometry: object.geometry, material, group: null });
          }
        }
        for (const child of object.children) collect(child);
      };
      collect(scene);

      const size = [shadow.mapSize.x, shadow.mapSize.y];
      const texture = this.backend.beginShadowPass(light, size);
      const projection = shadow.camera.projectionMatrix.elements;
      for (const item of items) {
        const side = SHADOW_SIDE[item.material.side];
        const draw = this._geometryRange(item.object, item.geometry, item.group);
        if (draw === null) continue;
        this.backend.drawDepth({
          geometry: item.geometry, ...draw,
          modelViewMatrix: item.object.modelViewMatrix.elements,
          projectionMatrix: projection,
          cull: cullMode(side, item.object),
          instances: instancesOf(item.object),
          alpha: alphaCutOf(item.material),
        });
      }
      this.backend.endPass();
      // Only the first directional shadow is sampled; that is all the stage casts.
      if (result === null) {
        result = {
          texture, matrix: shadow.matrix.elements, normalBias: shadow.normalBias,
          intensity: shadow.intensity, bias: shadow.bias, radius: shadow.radius, mapSize: size,
        };
      }
    }
    return result;
  }

  /** The light's shadow over what the camera sees, slice by slice (cascades.js), side by side in one map. */
  _renderCascades(scene, camera, light) {
    const { shadow } = light, size = shadow.mapSize.x, toward = new Vector3().setFromMatrixPosition(light.matrixWorld).sub(_vector3.setFromMatrixPosition(light.target.matrixWorld));
    const slices = fitCascades(camera, toward, { cascades: shadow.cascades, distance: shadow.distance, casters: shadow.casters, size }), across = slices.length > 1 ? 2 * size : size;
    const texture = this.backend.beginShadowPass(light, [across, across]);
    for (const slice of slices) {
      this.backend.shadowTile(slice.tile);
      const projection = slice.projection.elements;
      const visit = (object) => {
        if (object.visible === false) return;
        if (object.isGroup && object.boundingSphere && object.frustumCulled && !sphereInView(slice.frustum, object)) return;
        if (object.layers.test(camera.layers) && (object.isMesh || object.isLine) && object.castShadow && !(object.isInstancedMesh && object.count === 0) && (!object.frustumCulled || slice.frustum.intersectsObject(object))) {
          this._sync(object.geometry);
          if (object.isInstancedMesh) this._syncInstances(object);
          object.modelViewMatrix.multiplyMatrices(slice.view, object.matrixWorld);
          for (const [material, group] of Array.isArray(object.material) ? object.geometry.groups.map((g) => [object.material[g.materialIndex], g]) : [[object.material, null]]) {
            if (!material?.visible) continue;
            const draw = this._geometryRange(object, object.geometry, group);
            // (Both sides: with the backs alone, light gets in where a thing stands on the ground. The lookup keeps a surface off itself.)
            if (draw !== null) this.backend.drawDepth({ geometry: object.geometry, ...draw, modelViewMatrix: object.modelViewMatrix.elements, projectionMatrix: projection, cull: 'none', instances: instancesOf(object), alpha: alphaCutOf(material) });
          }
        }
        for (const child of object.children) visit(child);
      };
      visit(scene);
    }
    this.backend.endPass();
    const four = (f) => [0, 1, 2, 3].map((i) => f(slices[Math.min(i, slices.length - 1)])), matrices = new Float32Array(64);
    four((s) => s).forEach((s, i) => matrices.set(s.matrix.elements, i * 16));
    return {
      texture, matrix: slices[0].matrix.elements, normalBias: 0, intensity: shadow.intensity, bias: shadow.bias, radius: shadow.radius, mapSize: [across, across],
      cascades: { count: slices.length, matrices, splits: four((s) => s.split), texels: four((s) => s.texel), depths: four((s) => s.depth), soft: [shadow.softness, shadow.spread] },
    };
  }

  _renderItems(items, context, frame) {
    for (const item of items) {
      const { object, geometry, group } = item;
      const material = item.material;
      object.onBeforeRender(this, context.scene, context.camera, geometry, material, group);
      object.modelViewMatrix.multiplyMatrices(context.camera.matrixWorldInverse, object.matrixWorld);
      object.normalMatrix.getNormalMatrix(object.modelViewMatrix);
      if (material.transparent === true && material.side === DoubleSide && material.forceSinglePass === false) {
        this._draw(object, geometry, material, group, context, frame, BackSide);
        this._draw(object, geometry, material, group, context, frame, FrontSide);
      } else {
        this._draw(object, geometry, material, group, context, frame, material.side);
      }
      object.onAfterRender(this, context.scene, context.camera, geometry, material, group);
    }
  }

  /** Which slice of the buffers a draw covers. */
  _geometryRange(object, geometry, group) {
    const index = geometry.index;
    const position = geometry.attributes.position;
    const drawRange = geometry.drawRange;
    let drawStart = drawRange.start;
    let drawEnd = drawRange.start + drawRange.count;
    if (group !== null) {
      drawStart = Math.max(drawStart, group.start);
      drawEnd = Math.min(drawEnd, group.start + group.count);
    }
    if (index !== null) {
      drawStart = Math.max(drawStart, 0);
      drawEnd = Math.min(drawEnd, index.count);
    } else if (position !== undefined) {
      drawStart = Math.max(drawStart, 0);
      drawEnd = Math.min(drawEnd, position.count);
    }
    const count = drawEnd - drawStart;
    if (count < 0 || count === Infinity) return null;
    const topology = object.isLineSegments ? 'lines' : object.isLine ? 'line-strip' : 'triangles';
    return { start: drawStart, count, topology };
  }

  _draw(object, geometry, material, group, context, frame, side) {
    const range = this._geometryRange(object, geometry, group);
    if (range === null || range.count === 0) return;
    const { key, params, textures } = describe(object, geometry, material, side, context, frame);
    this.backend.draw({
      key, params, textures, material, geometry, ...range,
      instances: key.instanced ? instancesOf(object) : null,
      object: {
        modelMatrix: object.matrixWorld.elements,
        modelViewMatrix: object.modelViewMatrix.elements,
        normalMatrix: object.normalMatrix.elements,
      },
      state: {
        blending: material.blending === NormalBlending && material.transparent === false ? 'none'
          : material.blending === AdditiveBlending ? 'additive' : material.blending === NormalBlending ? 'normal' : 'none',
        depthTest: material.depthTest,
        depthWrite: material.depthWrite,
        colorWrite: material.colorWrite,
        cull: cullMode(side, object),
      },
    });
  }
}

/** The `most` lights that matter most, in the order they came: the brightest, and nearest to the camera. Shadow casters are always among them. */
function strongest(lights, most, camera = null) {
  if (lights.length <= most) return lights;
  const eye = camera ? new Vector3().setFromMatrixPosition(camera.matrixWorld) : null;
  const matter = new Map(lights.map((l) => [l, l.castShadow ? Infinity : Math.max(...l.color) / (eye ? 1 + _vector3.setFromMatrixPosition(l.light.matrixWorld).distanceToSquared(eye) : 1)]));
  const kept = new Set([...lights].sort((a, b) => matter.get(b) - matter.get(a)).slice(0, most));
  return lights.filter((l) => kept.has(l));
}

/** Whether a group's bounding sphere, where it is in the world, is in `frustum`. */
function sphereInView(frustum, group) {
  _sphere.copy(group.boundingSphere).applyMatrix4(group.matrixWorld);
  return frustum.intersectsSphere(_sphere);
}

/** What an instanced mesh's draw needs to know of its copies (null for any other object). */
function instancesOf(object) {
  if (!object.isInstancedMesh) return null;
  return { place: object.instancePlace, look: object.instanceLook, count: object.count };
}

/** Culling for a side, turned round for a mirrored object. */
function cullMode(side, object) {
  if (side === DoubleSide) return 'none';
  let flip = side === BackSide;
  if (object.isMesh && object.matrixWorld.determinant() < 0) flip = !flip;
  return flip ? 'front' : 'back';
}

const transformOf = (texture) => {
  if (!texture) return IDENTITY3;
  texture.updateMatrix();
  return texture.matrix.elements;
};

const IDENTITY3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/**
 * What a shadow caster cuts itself by: an alpha-tested material's map and test (leaves, needles, hair cards), so
 * it casts the shadow of what it draws, not of its cards. Null for a solid one.
 */
const alphaCutOf = (material) => (material.alphaTest > 0 && material.map
  ? { map: material.map, test: material.alphaTest, transform: transformOf(material.map) }
  : null);

/**
 * The program a draw needs and the values it reads, for the materials the
 * scenes use.
 */
function describe(object, geometry, material, side, context, frame) {
  const output = frame.output;
  const hasNormal = geometry.attributes.normal !== undefined;
  const opaque = material.transparent === false && material.blending === NormalBlending;
  const lights = { numDir: frame.directional.length, numPoint: frame.point.length, numHemi: frame.hemi.length, ...(frame.numSpots ? { numSpots: frame.numSpots } : {}), ...(frame.shadow?.cascades ? { cascades: frame.shadow.cascades.count } : {}), ...(frame.lampShadow ? { lampShadows: true } : {}) };
  const instanced = object.isInstancedMesh === true;
  if (instanced && !(material.isMeshStandardMaterial || material.isMeshBasicMaterial)) {
    throw new Error(`gfx: an InstancedMesh draws with standard and basic materials, not ${material.type}`);
  }

  if (material.isMeshStandardMaterial) {
    const physical = material.isMeshPhysicalMaterial === true;
    const env = context.env;
    const key = {
      kind: 'standard', physical, output, opaque, hasNormal, instanced,
      map: !!material.map,
      bumpMap: !!material.bumpMap,
      // Baked maps, over the color map's layout: the sculpt's normals; and its occlusion, roughness and metalness.
      normalMap: !!material.normalMap,
      ormMap: !!material.ormMap,
      // Fragments under this alpha are not drawn: hair cards, leaves. 0 for none.
      alphaTest: material.alphaTest > 0 ? material.alphaTest : 0,
      // Its map's own mip levels already keep what passes the test (as the leaves of a tree do): the lookup is not
      // raised further down the chain as it is for a map whose mips the card made.
      keptCover: material.alphaTest > 0 && material.map?.mipmaps?.length > 1,
      // Hair: highlights across the strands, which run along the map's v.
      strands: material.strands === true && !!material.map,
      // Ground and walls tiled over a big area: each lookup blends two copies of the tile shifted by a slow noise, so
      // the repeat does not show as a grid, and the color drifts a little across the whole.
      antiTile: material.antiTile === true && !!material.map,
      // Skin and the like: a detail map over the color map's layout (it needs both the map and the bump), and light scattered under the surface.
      detailMap: !!material.detailMap && !!material.map && !!material.bumpMap,
      // Where it glows, over the color map's layout (lit windows on a facade, the letters of a sign).
      emissiveMap: !!material.emissiveMap && !!material.map,
      // Which of the map's repeats glow: a share, each repeat (a window) by its own chance.
      emissiveScatter: material.emissiveScatter > 0 && !!material.map ? Math.min(1, material.emissiveScatter) : 0,
      // How many cells each repeat is split into for it: [across, up], as whole numbers.
      emissiveCells: material.emissiveScatter > 0 && !!material.map ? cellsOf(material.emissiveCells) : null,
      subsurface: physical && material.subsurface > 0,
      toon: material.toon === true,
      vertexColors: material.vertexColors === true,
      flat: material.flatShading === true || !hasNormal,
      doubleSided: side === DoubleSide,
      flipSided: side === BackSide,
      envMap: !!env,
      env: env ? { texelWidth: env.texelWidth, texelHeight: env.texelHeight, maxMip: env.maxMip } : null,
      clearcoat: physical && material.clearcoat > 0,
      sheen: physical && material.sheen > 0,
      iridescence: physical && material.iridescence > 0,
      transmission: physical && material.transmission > 0,
      ...lights,
      numDirShadows: frame.numDirShadows,
      ...(!material.toon && (material.wetness > 0 || material.puddles > 0) ? { wet: true } : {}),
      ...(frame.mirror && material.reflects === true && opaque && !material.toon ? { mirror: true } : {}),
      ...(frame.open && opaque && !(physical && material.transmission > 0) && material.depthWrite ? { occluded: true } : {}),
    };
    const params = {
      diffuse: colorArray(material.color),
      opacity: material.opacity,
      emissive: colorArray(material.emissive, material.emissiveIntensity),
      roughness: material.roughness,
      metalness: material.metalness,
      envMapIntensity: context.scene.environmentIntensity ?? 1,
      envMapRotation: Array.from(context.envRotation ?? IDENTITY3),
      receiveShadow: object.receiveShadow ? 1 : 0,
      mapTransform: transformOf(material.map ?? material.normalMap ?? material.ormMap),
      normalScale: material.normalScale,
      aoMapIntensity: material.aoMapIntensity,
      bumpMapTransform: transformOf(material.bumpMap),
      bumpScale: material.bumpMap ? (side === BackSide ? -material.bumpScale : material.bumpScale) : 1,
      ior: 1.5, specularIntensity: 1, specularColor: [1, 1, 1],
      clearcoat: 0, clearcoatRoughness: 0,
      iridescence: 0, iridescenceIOR: 1.3, iridescenceThicknessMaximum: 400,
      sheenColor: [0, 0, 0], sheenRoughness: 1,
      detailScale: material.detailMap ? (side === BackSide ? -material.detailScale : material.detailScale) : 0,
      subsurfaceColor: [0, 0, 0],
      transmission: 0, thickness: 0, attenuationDistance: Infinity, attenuationColor: [1, 1, 1],
      toonShade: [1, 1, 1], toonThreshold: 0, toonSoft: 0.03, toonRim: [0, 0, 0],
    };
    if (material.toon === true) {
      params.toonShade = colorArray(material.toonShade);
      params.toonThreshold = material.toonThreshold;
      params.toonSoft = Math.max(1e-4, material.toonSoft);
      params.toonRim = colorArray(material.toonRim);
    }
    if (key.wet) params.wet = [Math.min(1, Math.max(0, material.wetness)), Math.min(1, Math.max(0, material.puddles)), Math.min(1, Math.max(0, material.rain)), Math.max(0.01, material.puddleSize)];
    if (physical) {
      params.ior = material.ior;
      params.specularIntensity = material.specularIntensity;
      params.specularColor = colorArray(material.specularColor);
      if (material.sheen > 0) {
        params.sheenColor = colorArray(material.sheenColor, material.sheen);
        params.sheenRoughness = material.sheenRoughness;
      }
      if (material.subsurface > 0) params.subsurfaceColor = colorArray(material.subsurfaceColor, material.subsurface);
      if (material.clearcoat > 0) {
        params.clearcoat = material.clearcoat;
        params.clearcoatRoughness = material.clearcoatRoughness;
      }
      if (material.iridescence > 0) {
        params.iridescence = material.iridescence;
        params.iridescenceIOR = material.iridescenceIOR;
        params.iridescenceThicknessMaximum = material.iridescenceThicknessRange[1];
      }
      if (material.transmission > 0) {
        params.transmission = material.transmission;
        params.thickness = material.thickness;
        params.attenuationDistance = material.attenuationDistance;
        params.attenuationColor = colorArray(material.attenuationColor);
      }
    }
    return { key, params, textures: { map: material.map, bumpMap: material.bumpMap, detailMap: material.detailMap, emissiveMap: material.map ? material.emissiveMap : null, normalMap: material.normalMap, ormMap: material.ormMap } };
  }

  if (material.isMeshBasicMaterial || material.isLineBasicMaterial) {
    const map = material.isMeshBasicMaterial ? material.map : null;
    return {
      key: { kind: 'basic', output, opaque, map: !!map, vertexColors: material.vertexColors === true, instanced },
      params: { diffuse: colorArray(material.color), opacity: material.opacity, mapTransform: transformOf(map) },
      textures: { map },
    };
  }

  if (material.isSpriteMaterial) {
    return {
      key: { kind: 'sprite', output, opaque, map: !!material.map },
      params: {
        diffuse: colorArray(material.color), opacity: material.opacity, rotation: material.rotation,
        center: [object.center.x, object.center.y], mapTransform: transformOf(material.map),
      },
      textures: { map: material.map },
    };
  }

  if (material.isShadowMaterial) {
    return {
      key: { kind: 'shadow', output, opaque, hasNormal, ...lights, numDirShadows: frame.numDirShadows },
      params: { color: colorArray(material.color), opacity: material.opacity, receiveShadow: object.receiveShadow ? 1 : 0 },
      textures: {},
    };
  }

  if (material.isShaderMaterial) {
    return { key: { kind: 'custom', output, material: material.id, ...(frame.picture && !material.glsl.fragment.includes('OUTPUT_SRGB') ? { shown: true } : {}), ...(material.vertexColors === true ? { vertexColors: true } : {}) }, params: {}, textures: {} };
  }

  throw new Error(`gfx: cannot draw ${material.type}`);
}

/** A canonical string for a key, for program and pipeline caches. */
export function keyString(key) {
  return JSON.stringify(key);
}
