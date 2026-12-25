import * as GFX from 'madness-engine/gfx';

/**
 * What the finishing in Blender needs besides the picture (scripts/showdown/post.py), a frame at a time:
 *
 * - `glow`: only what gives off light, everything else black in front of it: what blooms and streaks.
 * - `data`: how far each pixel moves by the next frame, across and up, in red and green (half is none), and its distance in blue.
 */
export const MOST = 96; // The most pixels a frame, of 1920, that are told apart.
export const FAR = 400;

const vertex = `
uniform mat4 before;
varying vec4 vNow;
varying vec4 vThen;
varying float vFar;
void main() {
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vFar = -seen.z;
  vNow = projectionMatrix * seen;
  vThen = before * vec4(normal, 1.0);
  gl_Position = vNow;
}`;
const fragment = `
precision highp float;
uniform float most;
uniform float far;
uniform float still;
varying vec4 vNow;
varying vec4 vThen;
varying float vFar;
void main() {
  vec2 d = vThen.w > 0.01 ? (vNow.xy / vNow.w - vThen.xy / vThen.w) * 0.5 : vec2(0.0);
  d *= vec2(1920.0, 1080.0) / most * (1.0 - still);
  float l = length(d);
  if (l > 1.0) d /= l;
  gl_FragColor = vec4(sign(d) * sqrt(abs(d)) * 0.5 + 0.5, sqrt(clamp(vFar / far, 0.0, 1.0)), 1.0);
}`;

export function createPasses(stage) {
  const { scene, camera, renderer } = stage, stand = new WeakMap();
  const black = new GFX.Color(0, 0, 0);
  const viewed = new GFX.Matrix4();
  let cut = true, turn = 0;

  /** The stand-in that draws `mesh` as data: where each point was a frame ago goes in as its normal. */
  function standIn(mesh) {
    let s = stand.get(mesh);
    if (s && s.source === mesh.geometry.attributes.position) return s;
    const source = mesh.geometry.attributes.position, geometry = new GFX.BufferGeometry(), skinned = Boolean(mesh.userData.surface);
    const last = skinned ? new GFX.BufferAttribute(source.array.slice(), 3) : source;
    geometry.setAttribute('position', source);
    geometry.setAttribute('normal', last);
    geometry.setAttribute('uv', mesh.geometry.attributes.uv ?? new GFX.BufferAttribute(new Float32Array(source.count * 2), 2));
    if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index);
    geometry.boundingSphere = mesh.geometry.boundingSphere;
    const material = new GFX.ShaderMaterial({ glsl: { vertex, fragment }, side: GFX.DoubleSide, uniforms: { before: { value: new GFX.Matrix4() }, most: { value: MOST }, far: { value: FAR }, still: { value: 1 } } });
    s = { source, geometry, material, last, skinned, was: new GFX.Matrix4(), noted: -1 };
    stand.set(mesh, s);
    return s;
  }
  const drawn = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const moves = (o) => o.isMesh && o.material.name !== 'backdrop' && o.material.blending !== GFX.AdditiveBlending && (!o.material.transparent || o.name.startsWith('hair')) && !o.name.endsWith(' edges');
  const look = () => { camera.updateMatrixWorld(); scene.updateMatrixWorld(true); return new GFX.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); };
  /** Where it is now is where it was. */
  function keep(o, s, position) {
    s.was.copy(o.matrixWorld); s.noted = turn;
    if (s.skinned) { s.last.array.set(position.array); s.last.needsUpdate = true; }
  }
  /** Whether it is the same thing as a frame ago (a stick may stand for another by now). */
  const same = (o, s) => s.noted === turn - 1 && Math.hypot(...[12, 13, 14].map((i) => s.was.elements[i] - o.matrixWorld.elements[i])) < 8;
  const seen = (visit) => scene.traverse((o) => { if (o.isMesh) visit(o); });

  return {
    /** A shot begins: nothing in it has moved yet. */
    cut() { cut = true; },
    glow(draw) {
      const lights = [], fog = scene.fog, room = scene.environment, hidden = [];
      scene.traverse((o) => { if (o.isLight) { lights.push([o, o.intensity]); o.intensity = 0; } });
      seen((o) => { if (o.material.name === 'backdrop') { hidden.push([o, o.material]); o.material = dark; } });
      scene.environment = null;
      if (fog) scene.fog = night(fog);
      const shadows = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = false;
      draw();
      renderer.shadowMap.enabled = shadows;
      for (const [o, k] of lights) o.intensity = k;
      for (const [o, m] of hidden) o.material = m;
      scene.fog = fog; scene.environment = room;
    },
    /** Takes down where everything is, to be told from in the next `data`. */
    note() {
      viewed.copy(look());
      turn++;
      seen((o) => { if (moves(o) && drawn(o)) keep(o, standIn(o), o.geometry.attributes.position); });
      cut = false;
    },
    data(draw) {
      const put = [], hidden = [], view = look();
      turn++;
      seen((o) => {
        if (!drawn(o)) return;
        if (!moves(o)) { hidden.push(o); return; }
        const s = standIn(o);
        put.push([o, o.geometry, o.material, s]);
        s.material.uniforms.still.value = cut || !same(o, s) ? 1 : 0;
        s.material.uniforms.before.value.multiplyMatrices(viewed, s.was);
        o.geometry = s.geometry; o.material = s.material;
      });
      for (const o of hidden) o.visible = false;
      const shadows = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = false;
      draw();
      renderer.shadowMap.enabled = shadows;
      for (const o of hidden) o.visible = true;
      for (const [o, g, m, s] of put) { o.geometry = g; o.material = m; keep(o, s, g.attributes.position); }
      viewed.copy(view); cut = false;
    },
  };

  function night(fog) { const f = Object.create(Object.getPrototypeOf(fog)); return Object.assign(f, fog, { color: black }); }
}
const dark = new GFX.MeshBasicMaterial({ name: 'night', color: new GFX.Color(0, 0, 0), side: GFX.BackSide, depthWrite: false });
