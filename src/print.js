/**
 * The press: draws engine meshes as a screen print. Three inks (cream, clay, black) and one see-through shadow ink, each a plate of its own,
 * laid a hair out of register, on nothing at all: the page shows through wherever nobody is.
 *
 * It takes the scene in two passes. The first notes, at twice the size, what each pixel is (its paint, which way it faces, how lit it is, how
 * far off). The second decides which plates print there, and cuts the key line where one thing ends and another begins.
 *
 *     const press = createPress();
 *     press.print(object, view, width, height, { every: true, inks: { ...four of them } });  // its canvas, clear where nothing is
 *
 * A mesh whose `userData.kind` is one of KIND is printed as that. With `every`, any other is printed too, by the colors its material has:
 * strong ones in clay (or whatever that ink is), the rest from cream to black. Glass is only its rim, a hand-written shader is taken by
 * the color it is given, and lines, sprites and glows are left out.
 *
 * `createPress({ finish })` puts another look in place of the inks: a fragment shader that begins with FINISH, which says what it can read.
 * What it needs told each time goes to `print` as `told`, { name of a uniform: a number, or a list of two to four }.
 */
const TAU = 2 * Math.PI, sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unitOf = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The right, up and back of a view: a camera { at, look, fov (degrees, up and down), roll } and a place on the page { x, y (its middle, in half pages right and up of the page's), k (its size) }. */
export function axes({ at, look, roll = 0 }) {
  const back = unitOf(sub(at, look)), r = unitOf(cross(Math.abs(back[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], back)), u = cross(back, r), c = Math.cos(roll), s = Math.sin(roll);
  return [r.map((v, i) => v * c + u[i] * s), u.map((v, i) => v * c - r[i] * s), back];
}
/** The view matrix, by columns. */
export function viewOf(view) { const [r, u, b] = axes(view); return [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, view.at), -dot(u, view.at), -dot(b, view.at), 1]; }
/** The projection, by columns, for clip depths -1 to 1: an ordinary lens, its picture moved to (x, y) and made k times as big. */
export function projectionOf({ fov, x = 0, y = 0, k = 1 }, aspect, near, far) {
  const f = k / Math.tan((fov * TAU) / 720);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, -x, -y, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}

/** The inks it was made for, and pages to print on: { paper, shadow (the see-through ink that shades him on it) }. Colors as '#rrggbb'. */
export const INKS = { cream: '#f7edda', clay: '#e2683c', black: '#0e0b16' };
export const PAGES = {
  night: { paper: '#12163a', shadow: '#7b80c4' }, blue: { paper: '#1c46b8', shadow: '#8197e0' }, violet: { paper: '#5b2a92', shadow: '#a98ad6' },
  berry: { paper: '#a81e56', shadow: '#dc92ac' }, teal: { paper: '#0b5f66', shadow: '#7fb4b3' }, gold: { paper: '#f8b62d', shadow: '#eba765' },
};
/** '#rrggbb' as `print` takes it, 0 to 1. */
export const inkOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** What a surface is printed as; `kind` in a mesh's userData. */
export const KIND = { cloth: 1, skin: 2, eye: 3, hair: 4, brow: 5, gear: 6, any: 7 };

const SHADOW = 2048;
const head = `#version 300 es
precision highp float;
precision highp int;
`;
// Where each copy of an instanced mesh is (x, y, z and its turn), and its scale and tint.
const COPIES = `layout(location=4) in vec4 place; layout(location=5) in vec4 look;
vec3 turned(vec3 v) { float c = cos(place.w), s = sin(place.w); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }`;
const solidVertex = `${head}
layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec2 uv; layout(location=3) in vec3 color; ${COPIES}
uniform mat4 model, view, projection, sun; uniform mat3 lay; uniform float off;
out vec3 vAt, vNormal, vSun, vColor; out vec2 vUv;
void main() {
  vec3 n = mat3(model) * turned(normal);
  vec4 at = model * vec4(turned(position) * look.x + place.xyz, 1.0), seen = view * at, lit = sun * vec4(at.xyz + off * normalize(n + 1e-9), 1.0);
  vAt = seen.xyz; vNormal = n; vUv = (lay * vec3(uv, 1.0)).xy; vColor = pow(max(color * look.yzw, 0.0), vec3(0.4545)); vSun = lit.xyz * 0.5 + 0.5;
  gl_Position = projection * seen;
}`;
const solidFragment = `${head}
precision highp sampler2DShadow;
in vec3 vAt, vNormal, vSun, vColor; in vec2 vUv;
uniform sampler2D map, relief; uniform sampler2DShadow shade;
uniform mat4 view; uniform vec3 key, tint; uniform float kind, bumps, cut, level, glass, soft, glow;
layout(location=0) out vec4 paint; layout(location=1) out vec4 form;
void main() {
  vec4 c = texture(map, vUv, soft); if (c.a < cut) discard;
  vec3 n = normalize(vNormal), eye = normalize(-vAt), dx = dFdx(vAt), dy = dFdy(vAt), flat_ = normalize(cross(dx, dy));
  vec3 seen = normalize(mat3(view) * n);
  if (dot(seen, flat_) < 0.0) { seen = -seen; n = -n; }
  if (glass > 0.5 && dot(seen, eye) > 0.42) discard;
  if (bumps > 0.0) {
    // (Its folds and seams, not its weave: that would print as dirt.)
    vec2 du = dFdx(vUv), dv = dFdy(vUv), wide = vec2(textureSize(relief, 0)); vec3 px = cross(dy, seen), py = cross(seen, dx), t = px * du.x + py * dv.x, b = px * du.y + py * dv.y;
    float l = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-20)); vec3 m = textureLod(relief, vUv, max(level, 0.5 * log2(max(dot(du * wide, du * wide), dot(dv * wide, dv * wide))) + 1.0)).xyz * 2.0 - 1.0; m.xy *= bumps;
    seen = normalize(t * l * m.x + b * l * m.y + seen * m.z);
    n = transpose(mat3(view)) * seen;
  }
  float s = 0.0;
  for (int i = 0; i < 16; i++) s += texture(shade, vec3(vSun.xy + (vec2(i & 3, i >> 2) - 1.5) * 1.7 / ${SHADOW}.0, vSun.z - 0.0016)) / 16.0;
  float turned = dot(n, key), lit = max(glow, min(turned, mix(-0.3, 1.0, s)));
  // What glints, for the black leather and the cloth's edge: a hard light over the eye's shoulder, and one from behind.
  float edge = pow(1.0 - max(0.0, dot(seen, eye)), 2.0) * smoothstep(-0.1, 0.5, seen.y * 0.6 - n.x * sign(key.x) * 0.9);
  float glint = max(edge, pow(max(0.0, dot(n, normalize(key + transpose(mat3(view)) * eye))), 24.0) * s * 0.55);
  paint = vec4(c.rgb * tint * vColor, (kind + 0.5) / 16.0); form = vec4(seen.xy * 0.5 + 0.5, lit * 0.5 + 0.5, glint);
}`;
const shadeVertex = `${head} layout(location=0) in vec3 position; layout(location=2) in vec2 uv; ${COPIES} uniform mat4 model, sun; uniform mat3 lay; out vec2 vUv; void main() { vUv = (lay * vec3(uv, 1.0)).xy; gl_Position = sun * model * vec4(turned(position) * look.x + place.xyz, 1.0); }`;
const shadeFragment = `${head} in vec2 vUv; uniform sampler2D map; uniform float cut; void main() { if (cut > 0.0 && texture(map, vUv).a < cut) discard; }`;
/** How the second pass's shader begins: what the first noted of each pixel, on a sheet twice the size, and how to read it. */
export const FINISH = `${head}
uniform highp sampler2D paint, form, depth; // Its color and kind (a, as kindOf reads it); which way it faces (xy), how lit (z, 0.5 is edge on to the light) and its glint (w).
uniform vec2 range; uniform float unit; // How near and far the lens sees; a thousandth of the page's short side or so, in pixels.
out vec4 ink; ivec2 most;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
float far(vec2 p) { float d = texelFetch(depth, clamp(ivec2(p), ivec2(0), most), 0).r; return range.x * range.y / (range.y - d * (range.y - range.x)); }
vec4 paintAt(vec2 p) { return texelFetch(paint, clamp(ivec2(p), ivec2(0), most), 0); }
vec4 formAt(vec2 p) { return texelFetch(form, clamp(ivec2(p), ivec2(0), most), 0); }
int kindOf(vec4 c) { return int(c.a * 16.0); }
`;
const inkVertex = `${head} void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
const inkFragment = `${FINISH}
uniform vec3 cream, clay, black, shadow; uniform vec4 flat_; uniform vec2 slip, lean; uniform float line, boil, flash;
/** Which plates print here: (somebody is here, clay, shadow, black). */
vec4 plates(vec2 p) {
  vec4 c = paintAt(p); int k = kindOf(c); if (k == 0) return vec4(0.0);
  // (Each tone smoothed a little over its own surface, so that its edge is a line and not a scatter.)
  vec4 f = formAt(p); float many = 1.0, hairs = 0.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; vec2 q = p + vec2(cos(a), sin(a)) * unit * (i % 2 == 0 ? 2.6 : 1.4) * (k == ${KIND.hair} ? 0.6 : 1.0); int near = kindOf(paintAt(q)); if (near == k) { f += formAt(q); if (k == ${KIND.any}) c.rgb += paintAt(q).rgb; many += 1.0; } else if (near == ${KIND.brow}) hairs += 1.0; }
  f /= many; if (k == ${KIND.any}) c.rgb /= many; float lit = f.z * 2.0 - 1.0, lum = dot(c.rgb, vec3(0.3, 0.59, 0.11)), warm = c.r - c.b;
  float orange = 0.0, dark = 0.0, shade = lit < 0.2 ? 1.0 : 0.0;
  if (k == ${KIND.eye}) { dark = lum < 0.42 ? 1.0 : 0.0; shade = 0.0; }
  else if (k == ${KIND.brow}) { dark = 1.0; shade = 0.0; }
  else if (k == ${KIND.skin}) { shade = lit < 0.24 ? 1.0 : 0.0; orange = shade; dark = lit < -0.22 || hairs > 2.5 ? 1.0 : 0.0; }
  else if (k == ${KIND.hair}) { shade = lit < 0.56 ? 1.0 : 0.0; dark = lit < -0.4 ? 1.0 : 0.0; }
  else if (k == ${KIND.any}) {
    // By its color: the strong ones in the one bright ink, the others in four steps from cream to black.
    float hi = max(c.r, max(c.g, c.b)), chroma = hi - min(c.r, min(c.g, c.b));
    orange = chroma > 0.24 && hi > 0.3 && (lum < 0.66 || chroma > 0.5) ? 1.0 : 0.0; dark = orange < 0.5 && lum < 0.2 ? 1.0 : 0.0; shade = lit < 0.2 || lum < (orange > 0.5 ? 0.24 : 0.46) ? 1.0 : 0.0;
    if (dark > 0.5) { if (f.w > 0.34 || lit > 0.86) { dark = 0.0; shade = 1.0; } } else if (lit < -0.34 || (shade > 0.5 && lum < 0.34 && lit < 0.05)) dark = 1.0;
  } else {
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
  const long = (reach / 1.9) * 10, v = viewOf({ at: at.map((a, i) => a + key[i] * long), look: at }), m = v.slice(), s = [1 / reach, 1 / reach, -1 / long];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) m[c * 4 + r] = v[c * 4 + r] * s[r];
  m[14] -= 1;
  return m;
}

/** What a mesh is printed as when nobody has said. */
function guess(mesh, material) {
  const name = `${mesh.name} ${material.name ?? ''}`;
  return / edges\b/.test(name) ? 0 : /\bskin/i.test(name) ? KIND.skin : /\b(iris|eyes?)\b/i.test(name) ? KIND.eye : /\bbrows?\b/i.test(name) ? KIND.brow : /\b(groom|hair)\b/i.test(name) ? KIND.hair : KIND.any;
}
const NONE = [1, 0, 0, 0, 1, 0, 0, 0, 1], tones = new WeakMap();
const toneOf = (color) => { const was = tones.get(color), key = color.getHexString(); if (was?.key === key) return was.rgb; const rgb = inkOf(`#${key}`); tones.set(color, { key, rgb }); return rgb; };

/**
 * The color and the picture of a material somebody wrote the shader of, as far as its uniforms tell: { color, tone, map }. (It may say itself: `picture` is
 * its map, or null for none, and `atRest`, that the `color` of its shape is where each point is at rest, and nothing to dye it with.)
 */
function writtenIn({ uniforms: u = {}, picture }) {
  const fill = u.uFill?.value, color = u.uColor?.value, map = picture !== undefined ? picture : (u.uData ?? u.uPaint ?? u.uMap)?.value;
  return { color: color?.isColor && typeof fill !== 'number' ? color : null, tone: map || typeof fill !== 'number' ? [1, 1, 1] : [[0.1, 0.1, 0.1], [0.42, 0.42, 0.42], [1, 1, 1]][Math.min(2, Math.max(0, Math.round(fill)))], map: map?.isTexture ? map : null };
}

export function createPress({ finish = inkFragment } = {}) {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('This needs WebGL 2.');
  const program = (vertex, fragment) => {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return { p, at: Object.fromEntries(Array.from({ length: gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) }, (_, i) => { const { name } = gl.getActiveUniform(p, i); return [name, gl.getUniformLocation(p, name)]; })) };
  };
  const solid = program(solidVertex, solidFragment), shade = program(shadeVertex, shadeFragment), ink = program(inkVertex, finish), blank = gl.createVertexArray();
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

  const meshes = new WeakMap(), pictures = new WeakMap(), copies = new WeakMap(), plain = pixel([255, 255, 255, 255]), level = pixel([128, 128, 255, 255]);
  function pixel(c) { const t = texture(gl.RGBA8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c)); return t; }
  function pictureOf(map, otherwise) {
    const image = map?.image;
    if (!image) return otherwise;
    let t = pictures.get(map);
    if (t && t.version === map.version && t.image === image) return t.at;
    t = { at: t?.at ?? gl.createTexture(), version: map.version, image };
    // (On a unit of its own, so as not to put out one that is in use.)
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t.at); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, map.flipY);
    const raw = image.data && new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.byteLength), all = image.width * image.height;
    if (raw && raw.length !== all && raw.length < all * 4) return otherwise;
    if (raw?.length === all) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, image.width, image.height, 0, gl.RED, gl.UNSIGNED_BYTE, raw); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const c of [gl.TEXTURE_SWIZZLE_G, gl.TEXTURE_SWIZZLE_B]) gl.texParameteri(gl.TEXTURE_2D, c, gl.RED); }
    else if (raw) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, image.width, image.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    pictures.set(map, t);
    return t.at;
  }
  const IS = new Map([[Float32Array, gl.FLOAT], [Uint8Array, gl.UNSIGNED_BYTE], [Uint8ClampedArray, gl.UNSIGNED_BYTE], [Int8Array, gl.BYTE], [Uint16Array, gl.UNSIGNED_SHORT], [Int16Array, gl.SHORT]]);
  /** Sends `attribute` to place `i`, if it has changed, and says how it is laid out. */
  function send(s, i, attribute, each = 0) {
    if (!attribute) return;
    s.buffers[i] ??= gl.createBuffer(); if (s.arrays[i] === attribute.array && s.versions[i] === attribute.version) return;
    s.arrays[i] = attribute.array; s.versions[i] = attribute.version;
    gl.bindBuffer(gl.ARRAY_BUFFER, s.buffers[i]); gl.bufferData(gl.ARRAY_BUFFER, attribute.array, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, attribute.itemSize, IS.get(attribute.array.constructor) ?? gl.FLOAT, attribute.normalized === true, 0, 0); gl.vertexAttribDivisor(i, each);
  }
  function shapeOf(mesh) {
    // (An instanced mesh has a shape of its own, since its copies are part of it.)
    const { geometry } = mesh, { position, normal, uv, color } = geometry.attributes, of = mesh.isInstancedMesh ? copies : meshes, by = mesh.isInstancedMesh ? mesh : geometry, { index } = geometry;
    let s = of.get(by);
    if (!s) { s = { vao: gl.createVertexArray(), buffers: [], arrays: [], versions: [] }; of.set(by, s); }
    gl.bindVertexArray(s.vao);
    [position, normal, uv, color].forEach((a, i) => send(s, i, a));
    if (mesh.isInstancedMesh) { send(s, 4, mesh.instancePlace, 1); send(s, 5, mesh.instanceLook, 1); }
    if (index && (s.index !== index.array || s.indexed !== index.version)) { s.index = index.array; s.indexed = index.version; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.element ??= gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index.array, gl.DYNAMIC_DRAW); }
    s.count = index ? index.array.length : position.count; s.size = !index ? 0 : index.array instanceof Uint32Array ? 4 : 2;
    return s;
  }
  /** What there is to draw of `scene`: { mesh, material, kind, start, count }. */
  function listOf(scene, every) {
    const list = [];
    scene.traverseVisible((mesh) => {
      const { geometry } = mesh; if (!mesh.isMesh || !(every || mesh.userData.kind) || !geometry?.attributes.position || !geometry.attributes.normal || (mesh.isInstancedMesh && !mesh.count)) return;
      const { start, count } = geometry.drawRange, many = Array.isArray(mesh.material);
      for (const g of many ? geometry.groups : [{ start: 0, count: Infinity }]) {
        const material = many ? mesh.material[g.materialIndex] : mesh.material, kind = mesh.userData.kind ?? (material && every ? guess(mesh, material) : 0);
        if (!material || !kind || (mesh.userData.kind === undefined && (!material.visible || !material.colorWrite || material.isShadowMaterial || material.blending === 2 || (material.isShaderMaterial && (material.transparent || material.side === 1))))) continue;
        const from = Math.max(start, g.start), to = Math.min(start + count, g.start + g.count), glass = kind === KIND.any && (material.transmission > 0.4 || (material.transparent && material.opacity < 0.6));
        if (to > from) list.push({ mesh, material, kind, start: from, count: to - from, glass });
      }
    });
    return list;
  }
  function triangles(s, { mesh, start, count }) {
    const n = Math.min(count, s.count - start), at = start * s.size, type = s.size === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; if (n <= 0) return;
    if (mesh.isInstancedMesh) { if (s.size) gl.drawElementsInstanced(gl.TRIANGLES, n, type, at, mesh.count); else gl.drawArraysInstanced(gl.TRIANGLES, start, n, mesh.count); } else if (s.size) gl.drawElements(gl.TRIANGLES, n, type, at); else gl.drawArrays(gl.TRIANGLES, start, n);
  }
  /** How its picture is laid on. */
  const layOf = (map) => { if (!map?.updateMatrix) return NONE; map.updateMatrix(); return map.matrix.elements; };
  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };

  return {
    canvas,
    /**
     * Prints `scene` (its meshes, their matrices up to date) as `view` has it, on a clear sheet w by h, in `inks` { cream, clay, black, shadow } (0 to 1), or all in the one ink `flat`.
     * `key` is the way to the light, `line` how thick the key line is, `boil` a number that redraws the hand's wobble, `slip` how far out of register clay is. `middle` and `reach` are the ball its
     * shadows are worked out in. `lamps` is a kind of the finish's own for whatever glows by itself, in the color it glows.
     */
    print(scene, view, w, h, { every = false, middle = [0, 1, 0], reach = 1.9, inks, key = [-0.5, 0.62, 0.6], line = 1.5, boil = 0, slip = [1.3, 0.9], flash = false, flat = null, lamps = 0, told = {} }) {
      size(w, h);
      const long = Math.hypot(...key), sun = key.map((v) => v / long), at = view.look, gone = Math.hypot(...view.at.map((v, i) => v - at[i]));
      const big = reach / 1.9, near = every ? Math.max(gone * 0.02, gone - reach * 1.5) : Math.max(0.03, Math.min(0.2, gone * 0.06)), far = every ? gone + reach * 2 : gone + 40, unit = Math.min(w, h) / 1080 * 1.35;
      const seen = viewOf(view), lens = projectionOf(view, w / h, near, far), light = sunOf(sun, middle, reach), list = listOf(scene, every);
      // (What a shape has none of: white, and one copy where it stands.)
      gl.vertexAttrib2f(2, 0, 0); gl.vertexAttrib3f(3, 1, 1, 1); gl.vertexAttrib4f(4, 0, 0, 0, 0); gl.vertexAttrib4f(5, 1, 1, 1, 1);
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); bind(2, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, under); gl.drawBuffers([gl.NONE]); gl.viewport(0, 0, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shade.p); gl.uniformMatrix4fv(shade.at.sun, false, light);
      gl.uniform1i(shade.at.map, 0);
      for (const d of list) { if (d.kind === KIND.brow || d.glass) continue; const { mesh, material } = d, cut = material.alphaTest || 0; bind(0, cut ? pictureOf(material.map, plain) : plain); gl.uniform1f(shade.at.cut, cut); gl.uniformMatrix3fv(shade.at.lay, false, layOf(material.map)); gl.uniformMatrix4fv(shade.at.model, false, mesh.matrixWorld.elements); triangles(shapeOf(mesh), d); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, notes.frame); gl.viewport(0, 0, notes.w, notes.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(solid.p); bind(2, dark);
      const u = solid.at;
      gl.uniform1i(u.map, 0); gl.uniform1i(u.relief, 1); gl.uniform1i(u.shade, 2); gl.uniformMatrix4fv(u.view, false, seen); gl.uniformMatrix4fv(u.projection, false, lens); gl.uniformMatrix4fv(u.sun, false, light); gl.uniform3fv(u.key, sun);
      gl.uniform1f(u.off, 0.012 * big);
      for (const d of list) {
        const { mesh, material, kind, glass } = d, any = kind === KIND.any, glows = any && material.emissive && Math.max(...toneOf(material.emissive)) * material.emissiveIntensity > 0.35 && !material.emissiveMap, { userData } = mesh, own = material.isShaderMaterial ? writtenIn(material) : material; bind(0, pictureOf(own.map, plain)); bind(1, pictureOf(material.normalMap, level)); const s = shapeOf(mesh);
        // (One side of it only, if that is all there is: a hull turned inside out is somebody's outline.)
        if (any && material.side !== 2) { gl.enable(gl.CULL_FACE); gl.cullFace((material.side === 1) !== mesh.matrixWorld.determinant() < 0 ? gl.FRONT : gl.BACK); } else gl.disable(gl.CULL_FACE);
        gl.uniformMatrix4fv(u.model, false, mesh.matrixWorld.elements); gl.uniformMatrix3fv(u.lay, false, layOf(own.map)); gl.uniform1f(u.kind, glows && lamps ? lamps : kind); gl.uniform1f(u.cut, material.alphaTest || 0); gl.uniform1f(u.level, userData.level ?? (any ? 1 : 3)); gl.uniform1f(u.bumps, material.normalMap?.image ? userData.bumps ?? material.normalScale ?? 1 : 0);
        gl.uniform1f(u.glass, glass ? 1 : 0); gl.uniform1f(u.soft, any ? 1.5 : 0); gl.uniform1f(u.glow, glows ? 1 : -1);
        gl.uniform3f(u.tint, ...(glows && lamps ? toneOf(material.emissive) : any ? (own.color ? toneOf(own.color) : own.tone ?? [1, 1, 1]) : material.map?.image ? [1, 1, 1] : userData.tint ?? (userData.kind === undefined && own.color ? toneOf(own.color) : [1, 1, 1])));
        if (s.arrays[3] && (!material.vertexColors || material.atRest)) gl.disableVertexAttribArray(3); else if (s.arrays[3]) gl.enableVertexAttribArray(3);
        triangles(s, d);
      }
      gl.disable(gl.CULL_FACE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(ink.p); gl.bindVertexArray(blank); bind(0, notes.paint); bind(1, notes.form); bind(2, notes.depth);
      const k = ink.at;
      gl.uniform1i(k.paint, 0); gl.uniform1i(k.form, 1); gl.uniform1i(k.depth, 2);
      for (const [name, v] of Object.entries({ ...inks, ...told })) gl[`uniform${v.length ?? 1}f`](k[name] ?? null, ...[v].flat());
      gl.uniform2f(k.range, near, far); gl.uniform2f(k.slip, slip[0] * unit, slip[1] * unit); gl.uniform1f(k.line, line); gl.uniform1f(k.boil, boil); gl.uniform1f(k.unit, unit); gl.uniform1f(k.flash, flash ? 1 : 0); gl.uniform4f(k.flat_, ...(flat ?? [0, 0, 0]), flat ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return canvas;
    },
  };
}
