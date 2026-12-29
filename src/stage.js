import { createFilm } from './film.js';
import * as GFX from './gfx/index.js';
import { hdrTexture } from './gfx/hdr.js';
import { paintAtmosphere } from './gfx/atmosphere.js';
import { Renderer } from './gfx/renderer.js';
import { WebGLBackend } from './gfx/webgl.js';
import { WebGPUBackend } from './gfx/webgpu.js';
import { createView } from './views/arcade.js';

/**
 * The screen: the renderer, the scene, the lights, the sky and the camera,
 * set up the way every one of the rolling games does it, with what differs
 * from game to game as options.
 *
 *     const stage = await createStage(document.querySelector('#game'), {
 *       sky: paintSky(),     // textures/skies/*: what is round the scene
 *       room: paintRoom(),   // textures/rooms/*: what shiny things reflect
 *     });
 *     stage.setMood(noir);  // madness-classics/moods: a set's light, sky, reflections and film at once
 *     // every frame:
 *     stage.target.set(ball.x, ball.y, ball.z);
 *     stage.view.step(dt);
 *     stage.look();
 *     stage.render();
 *
 * The renderer is WebGPU where the browser has it and WebGL 2 where it
 * doesn't; `?renderer=webgl` (or `webgpu`) in the page's address pins it. If
 * the GPU goes away under WebGPU, the stage carries on in WebGL 2.
 */

/** How far back the camera sits at zoom 1, in tiles, and its lens. */
export const LENS = Object.freeze({ distance: 10, fov: 36 });

/** Where the key light comes from: high, behind the camera's left shoulder. */
export const KEY = Object.freeze(new GFX.Vector3(-0.3, 1, 0.6).normalize());

/** The light every game starts from: a soft wash, a warm key that casts the shadows, a dim fill from behind. */
export const LIGHTS = Object.freeze({
  hemisphere: { sky: '#dfe4ff', ground: '#2a2630', intensity: 0.9 },
  key: { color: '#fff4e8', intensity: 2.4, from: KEY },
  fill: { color: '#fff4e6', intensity: 0.5, offset: [6, 3, -5] },
});

/** Round the sky dome (a SphereGeometry's u) and round the reflections (equirectangular): where direction (dx, dz) lands across a painted sky. */
export const domeU = (dx, dz) => ((Math.atan2(dz, -dx) / (Math.PI * 2)) % 1 + 1) % 1;

/** The renderer the address asks for: 'webgl', 'webgpu', or null for whichever is best. */
export const preferredRenderer = () => new URLSearchParams(globalThis.location?.search ?? '').get('renderer');

/**
 * A renderer on a canvas of its own: WebGPU unless `preference` is 'webgl'
 * or the browser has none, WebGL 2 otherwise. `label` names the game in
 * what it says on the console.
 */
export async function createRenderer(preference = preferredRenderer(), { label = 'madness-engine' } = {}) {
  if (preference !== 'webgl' && typeof navigator !== 'undefined' && navigator.gpu) {
    const canvas = document.createElement('canvas');
    try {
      return new Renderer(await WebGPUBackend.create(canvas), canvas);
    } catch (err) {
      if (preference === 'webgpu') throw err;
      console.warn(`${label}: WebGPU unavailable, falling back to WebGL 2.`, err);
    }
  }
  const canvas = document.createElement('canvas');
  return new Renderer(new WebGLBackend(canvas), canvas);
}

/** How far a shadow's lookup is moved off the surface, along its normal: so many texels of the shadow map, and at least so many world units: less than a texel and a surface turned from the light shades itself in speckles. */
const NORMAL_BIAS = Object.freeze({ texels: 1.2, least: 0.02 });

const UP = new GFX.Vector3(0, 1, 0);
const _x = new GFX.Vector3(), _y = new GFX.Vector3(), _z = new GFX.Vector3(), _shift = new GFX.Vector3();

/**
 * Moves the key light, and the point it looks at, along the plane of its own
 * shadow map to the nearest whole `texel`. The shadow camera follows the
 * target, and a shadow's edge falls on the map's texels a little differently
 * for every step it takes, so left to follow smoothly the edges of every
 * shadow crawl with dots as the camera moves. Held to the grid they stay put.
 */
export function snapShadow(key, texel) {
  const to = key.target.position;
  _z.subVectors(key.position, to).normalize();
  _x.crossVectors(UP, _z);
  // A light straight overhead has no sideways to speak of.
  if (_x.lengthSq() < 1e-8) return;
  _x.normalize();
  _y.crossVectors(_z, _x);
  const x = to.dot(_x), y = to.dot(_y);
  _shift.set(0, 0, 0).addScaledVector(_x, Math.round(x / texel) * texel - x).addScaledVector(_y, Math.round(y / texel) * texel - y);
  key.position.add(_shift);
  to.add(_shift);
}

/** A painted canvas, or nothing, as a texture in sRGB. */
const canvasTexture = (canvas) => {
  if (!canvas) return null;
  const map = new GFX.CanvasTexture(canvas);
  map.colorSpace = GFX.SRGBColorSpace;
  return map;
};

/**
 * @param host  the element the canvas goes in; the stage fills it and follows its size
 * @param options
 *   - `lens`: { distance, fov } (LENS)
 *   - `view`: where the camera is round the target (views/*; the arcade's by default)
 *   - `sky`: a painted canvas round everything, or a color (`backdrop`)
 *   - `room`: a painted canvas the reflections come from, or null for none
 *   - `lights`: any of LIGHTS' parts to change; `fill: null` for no fill
 *   - `fixtures`: how many real lights a light show (`madness-classics/scenery/lightshow`) may set at once (0).
 *     The count is fixed, so no shader ever has to change; hand `stage.fixtureLights` to the show's `update`
 *   - `picture`: how the whole range of light is brought to the screen (gfx/picture.js), or null to draw straight to it
 *   - `shadow`: set on the key's shadow: `{ cascades, softness, distance, casters, spread }` (gfx/cascades.js)
 *   - `shadows`: whether the key casts them (true); `shadowSize`, the map's size (2048), of one slice of it with cascades
 *   - `pixelRatio`: the most device pixels a CSS pixel gets (2)
 *   - `ui`: elements shot on the same film as the picture where a film says so (film.js)
 *   - `label`: the game's name, for the console
 *   - `depth`: the camera's depth range: { ratio, min, most } for the near plane (0.02 of the distance, between
 *     0.005 and 0.3), { far, reach } for the far plane (400, and `reach` times the distance past it: 0)
 * @returns the stage: { GFX, renderer, scene, camera, view, target, key, keyFrom, hemi, fill,
 *   film, lantern, fixtureLights, shake, look(), render(), setSky(canvas), setRoom(canvas), setMood(mood) }
 */
export async function createStage(host, {
  lens = LENS,
  view = createView(),
  sky = null,
  backdrop = '#0b0e1d',
  room = null,
  lights = {},
  fixtures = 0,
  shadows = true,
  shadowSize = 2048,
  pixelRatio = 2,
  ui = [],
  preference = preferredRenderer(),
  label = 'madness-engine',
  depth = {},
  picture = null,
  shadow = {},
} = {}) {
  // The depth range: the near plane a `ratio` of the way to what the camera looks at, kept between `min` and `most`; the
  // far plane at `far`, or, for a camera that goes far out (a whole city from above), `reach` times its distance past that.
  const range = { ratio: 0.02, min: 0.005, most: 0.3, far: 400, reach: 0, ...depth };
  const renderer = await createRenderer(preference, { label });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, pixelRatio));
  renderer.picture = picture;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = GFX.PCFShadowMap;
  host.appendChild(renderer.domElement);
  const film = createFilm(host, { canvas: () => renderer.domElement, ui });

  const scene = new GFX.Scene();
  const camera = new GFX.PerspectiveCamera(lens.fov, 1, Math.min(range.most, 0.3), range.far);

  if (renderer.isWebGPU && preference !== 'webgpu') {
    renderer.backend.onLost = () => {
      const old = renderer.domElement;
      const canvas = document.createElement('canvas');
      try {
        renderer.setBackend(new WebGLBackend(canvas), canvas);
        old.replaceWith(canvas);
        film.set(film.current);
        console.warn(`${label}: the GPU went away; carrying on with WebGL 2.`);
      } catch (err) {
        console.error(`${label}: the GPU went away and WebGL 2 is not available.`, err);
      }
    };
  }

  const rig = {
    hemisphere: { ...LIGHTS.hemisphere, ...lights.hemisphere },
    key: { ...LIGHTS.key, ...lights.key },
    fill: lights.fill === null ? null : { ...LIGHTS.fill, ...lights.fill },
  };
  const hemi = new GFX.HemisphereLight(new GFX.Color(rig.hemisphere.sky), new GFX.Color(rig.hemisphere.ground), rig.hemisphere.intensity);
  scene.add(hemi);
  const key = new GFX.DirectionalLight(new GFX.Color(rig.key.color), rig.key.intensity);
  key.castShadow = shadows;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = NORMAL_BIAS.least;
  Object.assign(key.shadow, shadow);
  // The shadows cover what's in view: further out, a wider square.
  let span = 0;
  const shadowSpan = (zoom) => {
    const want = Math.ceil(14 * Math.max(1, zoom));
    if (want === span) return;
    span = want;
    Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 100 + span * 2 });
    key.shadow.camera.updateProjectionMatrix();
  };
  shadowSpan(1);
  scene.add(key, key.target);
  let fill = null;
  if (rig.fill) {
    fill = new GFX.DirectionalLight(new GFX.Color(rig.fill.color), rig.fill.intensity);
    scene.add(fill, fill.target);
  }

  // Opaque all round: glass refracts whatever is behind it, and over nothing at all it would bend the renderer's stand-in gray.
  const backdropMaterial = new GFX.MeshBasicMaterial({ name: 'backdrop', color: new GFX.Color(backdrop), side: GFX.BackSide, depthWrite: false });
  const dome = new GFX.Mesh(new GFX.SphereGeometry(300, 64, 32), backdropMaterial);
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  dome.onBeforeRender = (r, s, cam) => {
    dome.position.copy(cam.position);
    dome.updateMatrixWorld();
  };
  scene.add(dome);

  // The fixtures nearest the ball: a light show sets where they are, what color and how bright.
  const fixtureLights = Array.from({ length: fixtures }, () => {
    const light = new GFX.PointLight(0xffffff, 0, 7, 1.1);
    scene.add(light);
    return light;
  });

  const pmrem = new GFX.PMREMGenerator(renderer);
  let lanternHeight = 0, hdrSky = null;

  const stage = {
    GFX, renderer, scene, camera, view, key, hemi, fill, film, fixtureLights,
    /** The light a mood hangs over the target, or null. */
    lantern: null,
    /** What the camera looks at; set it every frame (the ball, usually). */
    target: new GFX.Vector3(),
    /** How hard the camera is being shaken, in tiles. The game sets it and lets it die away. */
    shake: 0,
    /** Where the key light comes from (a unit vector toward it, `lights.key.from`): move it to move the sun. */
    keyFrom: new GFX.Vector3().copy(rig.key.from),

    /** Paints the sky round everything with `canvas` (or the backdrop color if null), or with a picture of the whole range of light (gfx/hdr.js). */
    setSky(canvas) {
      let map;
      if (canvas?.data) {
        map = hdrTexture(canvas);
        // (Those are laid out as reflections are; the dome's own go round the other way.)
        map.repeat.x = -1;
        map.offset.x = 1;
      } else map = canvasTexture(canvas);
      hdrSky?.dispose();
      hdrSky = canvas?.data ? map : null;
      backdropMaterial.map = map;
      backdropMaterial.color.set(map ? '#ffffff' : backdrop);
      backdropMaterial.needsUpdate = true;
    },

    /** What shiny things reflect: an equirectangular `canvas` or picture (gfx/hdr.js), or null for nothing. */
    setRoom(canvas) {
      if (!canvas) { scene.environment = null; return; }
      const texture = canvas.data ? hdrTexture(canvas) : new GFX.Texture(canvas);
      texture.mapping = GFX.EquirectangularReflectionMapping;
      if (!canvas.data) texture.colorSpace = GFX.SRGBColorSpace;
      texture.needsUpdate = true;
      scene.environment = pmrem.fromEquirectangular(texture).texture;
    },

    /**
     * A clear sky at some time of day (gfx/atmosphere.js; `options` are its own): what is overhead, what is reflected, the light all round and the
     * sun, all from the same air. Its light has the whole range in it, so it wants `renderer.picture`. Returns what was painted.
     */
    setAtmosphere(options) {
      const air = paintAtmosphere(options), { direction: way, color } = air.sun, most = Math.max(...color);
      stage.setSky(air);
      stage.setRoom(air);
      hemi.intensity = 0;
      if (fill) fill.visible = false;
      stage.keyFrom.set(...way);
      key.intensity = most;
      if (most > 0) key.color.setRGB(...color.map((v) => v / most));
      return air;
    },

    /**
     * Dresses the stage in a mood (`madness-classics/moods`): its light, its sky, what its
     * chrome reflects and the film it is shot on, whichever of them the
     * mood has. Its light is the whole light of its set: the wash, the key,
     * and a lantern hung over `target` (the rock games hang one over Rock),
     * and no fill, which those games don't have. Its weather and its music
     * are the game's to start (`effects.setWeather(mood.weather)`, and
     * `mood.music.theme` at `mood.music.tempo` on the band in
     * `mood.music.band`).
     */
    setMood(mood) {
      if (mood.light) {
        const { hemisphere, key: k, lantern: l } = mood.light;
        hemi.color.set(hemisphere.sky);
        hemi.groundColor.set(hemisphere.ground);
        hemi.intensity = hemisphere.intensity;
        key.color.set(k.color);
        key.intensity = k.intensity;
        if (fill) fill.visible = false;
        if (l && !stage.lantern) {
          stage.lantern = new GFX.PointLight(new GFX.Color(l.color));
          scene.add(stage.lantern);
        }
        if (stage.lantern) {
          stage.lantern.visible = Boolean(l);
          if (l) {
            stage.lantern.color.set(l.color);
            Object.assign(stage.lantern, { intensity: l.intensity, distance: l.distance, decay: l.decay });
            lanternHeight = l.height;
          }
        }
      }
      if (mood.paintSky) stage.setSky(mood.paintSky());
      if (mood.paintRoom) stage.setRoom(mood.paintRoom());
      if ('film' in mood) film.set(mood.film);
    },
  };
  stage.setSky(sky);
  stage.setRoom(room);

  const direction = new GFX.Vector3();
  const offset = new GFX.Vector3(...(rig.fill?.offset ?? [0, 0, 0]));

  /** Point the camera and the lights at `stage.target`, from where the view is; once a frame. */
  stage.look = () => {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    camera.aspect = w / h;
    // An upright phone sees as much across as a wide screen does.
    camera.fov = lens.fov * Math.max(1, Math.min(1.75, 0.8 * h / w));
    camera.updateProjectionMatrix();
    direction.set(...stage.view.direction());
    camera.position.copy(stage.target).addScaledVector(direction, lens.distance * stage.view.zoom);
    shadowSpan(stage.view.zoom);
    if (stage.shake > 0.002) {
      camera.position.x += (Math.random() - 0.5) * stage.shake;
      camera.position.y += (Math.random() - 0.5) * stage.shake;
      camera.position.z += (Math.random() - 0.5) * stage.shake;
    }
    camera.lookAt(stage.target);
    camera.updateMatrixWorld();
    key.position.copy(stage.target).addScaledVector(stage.keyFrom, 45 + span);
    key.target.position.copy(stage.target);
    const texel = (2 * span) / key.shadow.mapSize.x;
    key.shadow.normalBias = Math.max(NORMAL_BIAS.least, texel * NORMAL_BIAS.texels);
    snapShadow(key, texel);
    key.target.updateMatrixWorld();
    if (fill) {
      fill.position.copy(stage.target).add(offset);
      fill.target.position.copy(stage.target);
      fill.target.updateMatrixWorld();
    }
    if (stage.lantern) stage.lantern.position.set(stage.target.x, stage.target.y + lanternHeight, stage.target.z);
  };

  const fit = () => renderer.setSize(host.clientWidth || 1, host.clientHeight || 1);
  fit();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(host);

  /**
   * The near plane follows the camera in: a fiftieth of the way to what it
   * looks at (`stage.focus`, or `stage.target`), between 5 mm and 30 cm, so
   * a close look never cuts into a model and a far one keeps its depth
   * (`depth` sets the ratio and the limits). A 24-bit depth buffer tells
   * apart surfaces about d² / (near × 2²⁴) apart at a distance d: a near
   * plane held at 30 cm while the camera backs off hundreds of tiles leaves
   * surfaces laid a few centimeters apart (a road on the ground, a decal)
   * flickering through each other, so a game that zooms far out lets it go
   * out with the camera (`most: Infinity`). With `reach`, the far plane goes
   * out too, so what the camera backs away from stays in the picture.
   */
  const fitNear = () => {
    const focus = stage.focus ?? stage.target;
    if (!focus) return;
    const d = camera.position.distanceTo(focus);
    const near = Math.min(range.most, Math.max(range.min, d * range.ratio));
    const far = Math.max(range.far, d * range.reach + range.far);
    if (Math.abs(near - camera.near) > camera.near * 0.05 || Math.abs(far - camera.far) > camera.far * 0.05) {
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
  };
  stage.render = () => { fitNear(); renderer.render(scene, camera); };

  /**
   * The game's loop: `update(dt)` once a frame (dt in seconds, never more
   * than `most`, so a tab coming back from the background doesn't throw
   * everything across the board), then the camera and the picture. Returns
   * a function that stops it. `fps`, if given, is the most frames a second
   * it draws (a screen that refreshes faster has frames skipped, evenly, so
   * the game does no more work on it than on a 60 Hz one); 0 for every one.
   */
  stage.run = (update, { most = 0.1, fps = 0 } = {}) => {
    let last = null, due = 0;
    renderer.setAnimationLoop((now) => {
      if (fps > 0) {
        // (A millisecond early counts, so a screen at that rate draws every frame.)
        if (now < due - 1) return;
        due = Math.max(due + 1000 / fps, now - 1000 / fps);
      }
      const dt = last === null ? 0 : Math.min(most, Math.max(0, (now - last) / 1000));
      last = now;
      update(dt);
      stage.look();
      stage.render();
    });
    return () => renderer.setAnimationLoop(null);
  };
  return stage;
}
