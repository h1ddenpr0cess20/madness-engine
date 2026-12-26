/**
 * The press: draws engine meshes as a screen print. Three inks (cream, clay, black) and one see-through shadow ink, each a plate of its own,
 * laid a hair out of register, on nothing at all: the page shows through wherever nobody is.
 *
 * It takes the scene in two passes. The first notes, at twice the size, what each pixel is (its paint, which way it faces, how lit it is, how
 * far off). The second decides which plates print there, and cuts the key line where one thing ends and another begins.
 */
import { projectionOf, viewOf } from './montage.js';

/** What a surface is printed as; `kind` in a mesh's userData. */
export const KIND = { cloth: 1, skin: 2, eye: 3, hair: 4, brow: 5, gear: 6 };

const SHADOW = 2048;
const head = `#version 300 es
precision highp float;
precision highp int;
`;
const solidVertex = `${head}
layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec2 uv;
uniform mat4 model, view, projection, sun;
out vec3 vAt, vNormal, vSun; out vec2 vUv;
void main() {
  vec4 at = model * vec4(position, 1.0), seen = view * at, lit = sun * vec4(at.xyz + 0.012 * normalize(mat3(model) * normal), 1.0);
  vAt = seen.xyz; vNormal = mat3(model) * normal; vUv = uv; vSun = lit.xyz * 0.5 + 0.5;
  gl_Position = projection * seen;
}`;
const solidFragment = `${head}
precision highp sampler2DShadow;
in vec3 vAt, vNormal, vSun; in vec2 vUv;
uniform sampler2D map, relief; uniform sampler2DShadow shade;
uniform mat4 view; uniform vec3 key, tint; uniform float kind, bumps, cut, level;
layout(location=0) out vec4 paint; layout(location=1) out vec4 form;
void main() {
  vec4 c = texture(map, vUv); if (c.a < cut) discard;
  vec3 n = normalize(vNormal), eye = normalize(-vAt), dx = dFdx(vAt), dy = dFdy(vAt), flat_ = normalize(cross(dx, dy));
  vec3 seen = normalize(mat3(view) * n);
  if (dot(seen, flat_) < 0.0) { seen = -seen; n = -n; }
  if (bumps > 0.0) {
    // (Its folds and seams, not its weave: that would print as dirt.)
    vec2 du = dFdx(vUv), dv = dFdy(vUv), wide = vec2(textureSize(relief, 0)); vec3 px = cross(dy, seen), py = cross(seen, dx), t = px * du.x + py * dv.x, b = px * du.y + py * dv.y;
    float l = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-20)); vec3 m = textureLod(relief, vUv, max(level, 0.5 * log2(max(dot(du * wide, du * wide), dot(dv * wide, dv * wide))) + 1.0)).xyz * 2.0 - 1.0; m.xy *= bumps;
    seen = normalize(t * l * m.x + b * l * m.y + seen * m.z);
    n = transpose(mat3(view)) * seen;
  }
  float s = 0.0;
  for (int i = 0; i < 16; i++) s += texture(shade, vec3(vSun.xy + (vec2(i & 3, i >> 2) - 1.5) * 1.7 / ${SHADOW}.0, vSun.z - 0.0016)) / 16.0;
  float turned = dot(n, key), lit = min(turned, mix(-0.3, 1.0, s));
  // What glints, for the black leather and the cloth's edge: a hard light over the eye's shoulder, and one from behind.
  float edge = pow(1.0 - max(0.0, dot(seen, eye)), 2.0) * smoothstep(-0.1, 0.5, seen.y * 0.6 - n.x * sign(key.x) * 0.9);
  float glint = max(edge, pow(max(0.0, dot(n, normalize(key + transpose(mat3(view)) * eye))), 24.0) * s * 0.55);
  paint = vec4(c.rgb * tint, (kind + 0.5) / 16.0); form = vec4(seen.xy * 0.5 + 0.5, lit * 0.5 + 0.5, glint);
}`;
const shadeVertex = `${head} layout(location=0) in vec3 position; uniform mat4 model, sun; void main() { gl_Position = sun * model * vec4(position, 1.0); }`;
const shadeFragment = `${head} void main() {}`;
const inkVertex = `${head} void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
const inkFragment = `${head}
uniform highp sampler2D paint, form, depth;
uniform vec3 cream, clay, black, shadow; uniform vec4 flat_; uniform vec2 range, slip, lean; uniform float line, boil, unit, flash;
out vec4 ink;
ivec2 most;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
float far(vec2 p) { float d = texelFetch(depth, clamp(ivec2(p), ivec2(0), most), 0).r; return range.x * range.y / (range.y - d * (range.y - range.x)); }
vec4 paintAt(vec2 p) { return texelFetch(paint, clamp(ivec2(p), ivec2(0), most), 0); }
vec4 formAt(vec2 p) { return texelFetch(form, clamp(ivec2(p), ivec2(0), most), 0); }
int kindOf(vec4 c) { return int(c.a * 16.0); }
/** Which plates print here: (somebody is here, clay, shadow, black). */
vec4 plates(vec2 p) {
  vec4 c = paintAt(p); int k = kindOf(c); if (k == 0) return vec4(0.0);
  // (Each tone smoothed a little over its own surface, so that its edge is a line and not a scatter.)
  vec4 f = formAt(p); float many = 1.0, hairs = 0.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; vec2 q = p + vec2(cos(a), sin(a)) * unit * (i % 2 == 0 ? 2.6 : 1.4) * (k == ${KIND.hair} ? 0.6 : 1.0); int near = kindOf(paintAt(q)); if (near == k) { f += formAt(q); many += 1.0; } else if (near == ${KIND.brow}) hairs += 1.0; }
  f /= many; float lit = f.z * 2.0 - 1.0, lum = dot(c.rgb, vec3(0.3, 0.59, 0.11)), warm = c.r - c.b;
  float orange = 0.0, dark = 0.0, shade = lit < 0.2 ? 1.0 : 0.0;
  if (k == ${KIND.eye}) { dark = lum < 0.42 ? 1.0 : 0.0; shade = 0.0; }
  else if (k == ${KIND.brow}) { dark = 1.0; shade = 0.0; }
  else if (k == ${KIND.skin}) { shade = lit < 0.24 ? 1.0 : 0.0; orange = shade; dark = lit < -0.22 || hairs > 2.5 ? 1.0 : 0.0; }
  else if (k == ${KIND.hair}) { shade = lit < 0.56 ? 1.0 : 0.0; dark = lit < -0.4 ? 1.0 : 0.0; }
  else {
    orange = warm > 0.2 && lum > 0.12 ? 1.0 : 0.0; dark = orange < 0.5 && lum < 0.3 ? 1.0 : 0.0;
    if (dark > 0.5) { if (f.w > 0.42) { dark = 0.0; shade = 1.0; orange = 0.0; } if (f.w > 0.62) shade = 0.0; }
    else { if (orange > 0.5 && f.w > 0.72 && lit > 0.2) orange = 0.0; if (lit < -0.34) dark = 1.0; }
  }
  return vec4(1.0, orange, shade, dark);
}
void main() {
  most = textureSize(paint, 0) - 1;
  vec2 at = gl_FragCoord.xy, wob = (vec2(noise(at / (26.0 * unit) + boil * 7.1), noise(at / (26.0 * unit) + 40.0 + boil * 3.7)) - 0.5) * 2.2 * unit;
  vec2 o = (at + wob) * 2.0; ink = vec4(0.0);
  float w = line * unit * (0.7 + 0.8 * noise(at / (46.0 * unit) + boil)) * 2.0, reach = w + 2.0 + length(slip) * 2.0; bool any = kindOf(paintAt(o)) != 0;
  for (int i = 0; i < 8 && !any; i++) { float a = float(i) * 0.7853982; any = kindOf(paintAt(o + vec2(cos(a), sin(a)) * reach)) != 0; }
  if (!any) return;
  if (flat_.a > 0.5) { float on = 0.0; for (int i = 0; i < 4; i++) on += kindOf(paintAt(o + vec2(i & 1, i >> 1) - 0.5)) != 0 ? 0.25 : 0.0; ink = vec4(flat_.rgb, 1.0) * on; return; }
  vec4 got = vec4(0.0); float slipped = 0.0, key = 0.0;
  for (int s = 0; s < 4; s++) {
    vec2 q0 = o + vec2(s & 1, s >> 1) - 0.5; got += plates(q0) * 0.25; slipped += plates(q0 + slip * 2.0).y * 0.25;
    // The key line, thick and thin.
    float mid = far(q0), cut = 0.0; vec4 pc = paintAt(q0), fc = formAt(q0); int kc = kindOf(pc);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982 + float(s) * 0.19635; vec2 q = q0 + vec2(cos(a), sin(a)) * w; vec4 pq = paintAt(q); int kq = kindOf(pq);
      if (kc == 0) { if (kq != 0) cut += 1.0; continue; }
      if (kq == 0) continue;
      if ((far(q) - mid) / max(0.3, mid) > 0.035) cut += 1.0;
      if (kc == ${KIND.hair} || kq == ${KIND.hair}) continue;
      if (kc != kq && kc < 4 && kq < 4) cut += 0.6;
      if (distance(formAt(q).xy, fc.xy) > 0.36) cut += 0.35;
    }
    key += smoothstep(0.8, 1.9, cut) * 0.25;
  }
  float grain = noise(at / (1.6 * unit)) * noise(at / (5.0 * unit) + 9.0);
  vec4 c = vec4(cream, 1.0) * got.x;
  float o2 = max(slipped, 0.0); c = mix(c, vec4(clay, 1.0), o2 * (1.0 - 0.5 * smoothstep(0.66, 0.8, grain)));
  c.rgb = mix(c.rgb, c.rgb * shadow, got.z * step(0.01, c.a));
  c.rgb = mix(c.rgb, black * c.a, got.x > 0.0 ? got.w / got.x : 0.0);
  c = mix(c, vec4(black, 1.0), clamp(key, 0.0, 1.0));
  if (flash > 0.5) c = got.x > 0.0 || key > 0.0 ? vec4(mix(black, cream, max(key, got.w)), 1.0) * max(got.x, key) : vec4(0.0);
  ink = c;
}`;

/** The view matrix and the box of a sun shining from `key` on a ball `reach` wide about `at`. */
function sunOf(key, at, reach) {
  const v = viewOf({ at: at.map((a, i) => a + key[i] * 10), look: at }), m = v.slice(), s = [1 / reach, 1 / reach, -1 / 10];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) m[c * 4 + r] = v[c * 4 + r] * s[r];
  m[14] -= 1;
  return m;
}

export function createPress() {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('This needs WebGL 2.');
  const program = (vertex, fragment) => {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return { p, at: Object.fromEntries(Array.from({ length: gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) }, (_, i) => { const { name } = gl.getActiveUniform(p, i); return [name, gl.getUniformLocation(p, name)]; })) };
  };
  const solid = program(solidVertex, solidFragment), shade = program(shadeVertex, shadeFragment), ink = program(inkVertex, inkFragment), blank = gl.createVertexArray();
  const texture = (format, w, h, kind, type, filter = gl.NEAREST) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, kind, type, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const dark = texture(gl.DEPTH_COMPONENT24, SHADOW, SHADOW, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR), under = gl.createFramebuffer();
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, under); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dark, 0);
  let notes = null;
  function size(w, h) {
    if (canvas.width === w && canvas.height === h && notes) return;
    canvas.width = w; canvas.height = h;
    if (notes) { [notes.paint, notes.form, notes.depth].forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(notes.frame); }
    const [a, b] = [2 * w, 2 * h];
    notes = { w: a, h: b, paint: texture(gl.RGBA8, a, b, gl.RGBA, gl.UNSIGNED_BYTE), form: texture(gl.RGBA8, a, b, gl.RGBA, gl.UNSIGNED_BYTE), depth: texture(gl.DEPTH_COMPONENT24, a, b, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT), frame: gl.createFramebuffer() };
    gl.bindFramebuffer(gl.FRAMEBUFFER, notes.frame);
    [[gl.COLOR_ATTACHMENT0, notes.paint], [gl.COLOR_ATTACHMENT1, notes.form], [gl.DEPTH_ATTACHMENT, notes.depth]].forEach(([k, t]) => gl.framebufferTexture2D(gl.FRAMEBUFFER, k, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  }

  const meshes = new Map(), pictures = new Map(), plain = pixel([255, 255, 255, 255]), level = pixel([128, 128, 255, 255]);
  function pixel(c) { const t = texture(gl.RGBA8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c)); return t; }
  function pictureOf(map, otherwise) {
    const image = map?.image;
    if (!image) return otherwise;
    let t = pictures.get(map);
    if (t && t.version === map.version && t.image === image) return t.at;
    t = { at: t?.at ?? gl.createTexture(), version: map.version, image };
    // (On a unit of its own, so as not to put out one that is in use.)
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t.at); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, map.flipY);
    if (image.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, image.width, image.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.byteLength));
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    pictures.set(map, t);
    return t.at;
  }
  function shapeOf(mesh) {
    const { geometry } = mesh, { position, normal, uv } = geometry.attributes;
    let s = meshes.get(geometry);
    if (!s) {
      s = { vao: gl.createVertexArray(), buffers: [position, normal, uv].map(() => gl.createBuffer()), versions: [-1, -1, -1], count: geometry.index.count, wide: geometry.index.array instanceof Uint32Array };
      gl.bindVertexArray(s.vao);
      s.buffers.forEach((b, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.index.array, gl.STATIC_DRAW);
      meshes.set(geometry, s);
    }
    gl.bindVertexArray(s.vao);
    [position, normal, uv].forEach((a, i) => { if (s.versions[i] !== a.version) { s.versions[i] = a.version; gl.bindBuffer(gl.ARRAY_BUFFER, s.buffers[i]); gl.bufferData(gl.ARRAY_BUFFER, a.array, gl.DYNAMIC_DRAW); } });
    return s;
  }
  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };

  return {
    canvas,
    /** Prints `scene` (its meshes, their matrices up to date) as `view` has it, on a clear sheet w by h, in `inks` { cream, clay, black, shadow } (0 to 1), or all in the one ink `flat`. */
    print(scene, view, w, h, { inks, key = [-0.5, 0.62, 0.6], line = 1.5, boil = 0, slip = [1.3, 0.9], flash = false, flat = null }) {
      size(w, h);
      const long = Math.hypot(...key), sun = key.map((v) => v / long), at = view.look, gone = Math.hypot(...view.at.map((v, i) => v - at[i]));
      const near = Math.max(0.03, Math.min(0.2, gone * 0.06)), far = gone + 40, unit = Math.min(w, h) / 1080 * 1.35;
      const seen = viewOf(view), lens = projectionOf(view, w / h, near, far), light = sunOf(sun, scene.userData.middle ?? [0, 1, 0], scene.userData.reach ?? 1.9), list = [];
      scene.traverseVisible((m) => { if (m.isMesh && m.userData.kind) list.push(m); });
      const triangles = (s) => gl.drawElements(gl.TRIANGLES, s.count, s.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); bind(2, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, under); gl.drawBuffers([gl.NONE]); gl.viewport(0, 0, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shade.p); gl.uniformMatrix4fv(shade.at.sun, false, light);
      for (const m of list) { if (m.userData.kind === KIND.brow) continue; gl.uniformMatrix4fv(shade.at.model, false, m.matrixWorld.elements); triangles(shapeOf(m)); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, notes.frame); gl.viewport(0, 0, notes.w, notes.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(solid.p); bind(2, dark);
      const u = solid.at;
      gl.uniform1i(u.map, 0); gl.uniform1i(u.relief, 1); gl.uniform1i(u.shade, 2); gl.uniformMatrix4fv(u.view, false, seen); gl.uniformMatrix4fv(u.projection, false, lens); gl.uniformMatrix4fv(u.sun, false, light); gl.uniform3fv(u.key, sun);
      for (const m of list) {
        const { material } = m, s = (() => { bind(0, pictureOf(material.map, plain)); bind(1, pictureOf(material.normalMap, level)); return shapeOf(m); })();
        gl.uniformMatrix4fv(u.model, false, m.matrixWorld.elements); gl.uniform1f(u.kind, m.userData.kind); gl.uniform1f(u.cut, material.alphaTest || 0); gl.uniform1f(u.level, m.userData.level ?? 3); gl.uniform1f(u.bumps, material.normalMap?.image ? m.userData.bumps ?? 1 : 0);
        gl.uniform3f(u.tint, ...(material.map?.image ? [1, 1, 1] : m.userData.tint ?? [1, 1, 1]));
        triangles(s);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(ink.p); gl.bindVertexArray(blank); bind(0, notes.paint); bind(1, notes.form); bind(2, notes.depth);
      const k = ink.at;
      gl.uniform1i(k.paint, 0); gl.uniform1i(k.form, 1); gl.uniform1i(k.depth, 2);
      for (const name of ['cream', 'clay', 'black', 'shadow']) gl.uniform3fv(k[name], inks[name]);
      gl.uniform2f(k.range, near, far); gl.uniform2f(k.slip, slip[0] * unit, slip[1] * unit); gl.uniform1f(k.line, line); gl.uniform1f(k.boil, boil); gl.uniform1f(k.unit, unit); gl.uniform1f(k.flash, flash ? 1 : 0); gl.uniform4f(k.flat_, ...(flat ?? [0, 0, 0]), flat ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return canvas;
    },
  };
}
