/**
 * The shonen figures drawn as a black-and-white manga panel, live: the look scripts/shonen/manga.py inks in Grease
 * Pencil for the Blender renders, made in the shaders so it plays in the game and the asset viewer. Model XX
 * (shonen/model_xx.js) is designed for it, and drawn so unless asked otherwise.
 *
 * What is dark (hair, clothes) is solid black, told apart only by white lines, broken and scratched, where a form's
 * edge is turned to the light behind it. The skin is one flat halftone screen, fixed to the page. Its shadows are
 * feathered: strokes side by side that close to black in the dark and are drawn out to points toward the light. What is
 * pale (the sash, the wraps, the trim) is paper white, lined in black.
 *
 * The page is whatever is behind the figure: black, as the panels are, or white. The light is of the view, as the
 * pencil's is (pencil.js), and the lines are inked again a few times a second.
 *
 *     const look = mangaMaterials(GFX, mats);     // mats: the figure's cel materials (for the names of its surfaces)
 *     mesh.material = look.surface('gi');           // look.lines('skin') is a line's two passes
 *     look.set({ boil: Math.floor(time * 6), pixelRatio: 2 });
 */
import { COLORS, baseSurface } from './customize.js';
import { HELD_GLSL, HELD_WGSL, heldUniforms, kindOf, lay } from './held.js';

// What each surface is filled with: 0 black, 1 a screen (the skin's), 2 paper white, 3 the eye. (Any other is black.)
const BLACK = 0, TONE = 1, WHITE = 2, EYE = 3;
const FILL = Object.freeze({
  skin: TONE, tongue: TONE, eye: EYE,
  belt: WHITE, wraps: WHITE, ivory: WHITE, emblem: WHITE, light: WHITE, teeth: WHITE, selvedge: WHITE, gold: WHITE, edge: WHITE,
  mesh: WHITE, patch: WHITE, bass: TONE, stitch: WHITE, vest: WHITE, lanyard: WHITE, frames: TONE, steel: WHITE, paper: WHITE, filter: TONE, ash: TONE, ember: WHITE,
  jewelry: WHITE, bead: WHITE, tattooColor: TONE,
});
// The pale surfaces broad enough to be shaded (the trim and the crests stay clean).
const SHADED = new Set(['skin', 'belt', 'wraps', 'vest']);
// The dark ones that take no white lines: the cap under the locks, and what is ink already.
const PLAIN = new Set(['roots', 'glint', 'ink', 'umber', 'letters', 'bassDark', 'flecks', 'tattoo']);
// What is held is filled by its lightness, point by point: under the first of these black, under the second screened, and white over it.
const DARK = 0.10, PALE = 0.35;
/** (Something with writing on it says where these lie for it: its material's `userData.tones`, as for the ink man's pen, ink/held.js.) */
const TONED = [DARK, PALE];
const fillOf = (l, [dark, pale] = TONED) => (l < dark ? BLACK : l < pale ? TONE : WHITE);
const LUMA_GLSL = 'vec3(0.2126, 0.7152, 0.0722)', LUMA_WGSL = 'vec3f(0.2126, 0.7152, 0.0722)';

// How much of the page each screen covers, and the fills and screens a surface can be given (SHONEN_TONES).
const SCREEN = 0.40, DARK_SCREEN = 0.68;
const TONES = Object.freeze({ black: [BLACK, SCREEN], dark: [TONE, DARK_SCREEN], tone: [TONE, SCREEN], white: [WHITE, SCREEN] });
// What goes with a surface given another fill: the same (its locks' highlights), or whichever shows on it (its trim).
const SAME = Object.freeze({ glint: 'hair', roots: 'hair', boots: 'midnight' });
const OVER = Object.freeze({ selvedge: 'gi', emblem: 'gi', ivory: 'gi', pins: 'hair', edge: 'midnight', gold: 'midnight' });

/** The page's white (linear). */
export const MANGA_WHITE = 0.90;

// ---------------------------------------------------------------- GLSL

const GLSL_COMMON = `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

// (The page's white, by how much of it shows; the output's encoding is known only to a fragment shader.)
const GLSL_PAGE = `
vec4 page(float v) { float c = v * ${MANGA_WHITE.toFixed(2)}; return vec4(vec3(OUTPUT_SRGB ? 1.055 * pow(c, 1.0 / 2.4) - 0.055 * step(0.0031308, c) : c), 1.0); }
`;

const glslSurfaceVertex = (held) => `varying vec3 vN; varying vec2 vUv; varying vec3 vView;${HELD_GLSL.varying(held)}
void main() {${HELD_GLSL.vertex(held)}
  vN = normalize(normalMatrix * normal);
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

function glslSurface(eye, held = null) {
  return `uniform float uFill; uniform float uGray; uniform float uShaded; uniform float uScratch; uniform float uBoil; uniform float uPixel;
${eye ? 'uniform sampler2D uData;' : ''}${held ? 'uniform vec3 uColor; uniform vec2 uTones;' : ''}${HELD_GLSL.uniforms(held)}
varying vec3 vN; varying vec2 vUv; varying vec3 vView;${HELD_GLSL.varying(held)}
${GLSL_COMMON}${GLSL_PAGE}
float fillOf(float l, vec2 tones) { return l < tones.x ? 0.0 : l < tones.y ? 1.0 : 2.0; }
// The halftone: dots set at 45 degrees, covering \`gray\` of the page.
float halftone(vec2 px, float gray) {
  vec2 q = vec2(px.x + px.y, px.x - px.y) * 0.7071 / 3.3;
  float d = length(fract(q) - 0.5), r = sqrt(gray / 3.14159);
  return smoothstep(r - 0.11, r + 0.11, d);
}
// The shadow's strokes, side by side: each as wide as it is dark, so they close to black and taper out to points.
float feather(vec2 px, float dark) {
  vec2 d = vec2(0.788, 0.616); vec2 n = vec2(-d.y, d.x);
  float s = dot(px, n) / 3.6, row = floor(s);
  float reach = (hash12(vec2(row, 3.0)) - 0.5) * 0.30;
  float w = 0.72 * smoothstep(0.24, 0.85, dark + reach);
  return 1.0 - smoothstep(w - 0.12, w + 0.12, abs(fract(s) - 0.5) + 0.12);
}
void main() {
${HELD_GLSL.surface(held)}  float fill = ${held ? `fillOf(dot(uColor * own.rgb, ${LUMA_GLSL}), uTones)` : 'uFill'};
  vec2 px = gl_FragCoord.xy / uPixel;
  vec3 N = normalize(vN);${HELD_GLSL.facing(held)}
  float facing = dot(N, normalize(-vView));
  float turn = facing / max(fwidth(facing), 1e-4) / uPixel;
  float ndl = dot(N, normalize(vec3(-0.55, 0.48, 0.62)));
  float broken = vnoise(px * 0.035 + uBoil * 3.7);
  float v = 0.0;
  if (fill < 0.5) {
    // Black: a white line where the form turns away toward the light behind.
    float rim = dot(N.xy, vec2(-0.88, 0.48));
    v = (1.0 - smoothstep(0.7, 1.7, turn)) * smoothstep(0.35, 0.6, rim) * smoothstep(0.42, 0.56, broken) * uScratch;
  } else if (fill < 2.5) {
    v = fill < 1.5 ? halftone(px, uGray) : 1.0;
    float dark = 1.0 - smoothstep(-0.28, 0.30, ndl);
    v *= 1.0 - feather(px, dark) * uShaded;
    v *= mix(1.0, smoothstep(0.8, 1.9, turn), uShaded);
  } else {
    float k = ${eye ? 'texture(uData, vUv).r' : '0.5'};
    v = max(min(k * 2.0, 1.0) * halftone(px, 0.12), max(k * 2.0 - 1.0, 0.0));
  }
  gl_FragColor = page(clamp(v, 0.0, 1.0));${held?.clear ? '\n  gl_FragColor.a = own.a;' : ''}
}`;
}

// The ink shell: black round what is pale; round what is dark, white, and only toward the light, broken as it goes.
const GLSL_LINE_VERTEX = `uniform float uWobble; uniform float uBoil; varying vec3 vView;
${GLSL_COMMON}
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
  vec2 b = vec2(uBoil * 3.1, uBoil * 1.7);
  vec2 j = vec2(vnoise(position.xy * 14.0 + b), vnoise(position.zy * 14.0 + b + 5.0)) - 0.5;
  gl_Position.xy += j * uWobble * gl_Position.w;
}`;

const GLSL_LINE_FRAGMENT = `uniform float uWobble; uniform float uBoil; uniform float uWhite; uniform float uPixel; varying vec3 vView;
${GLSL_COMMON}${GLSL_PAGE}
void main() {
  vec2 px = gl_FragCoord.xy / uPixel;
  // (The shell's inside shows: its normal, from the surface itself, turned away from the eye is the way out.)
  vec3 N = normalize(cross(dFdx(vView), dFdy(vView)));
  if (dot(N, vView) < 0.0) N = -N;
  float rim = dot(normalize(N.xy + 1e-5), vec2(-0.88, 0.48));
  float broken = vnoise(px * 0.035 + uBoil * 3.7);
  float white = smoothstep(0.45, 0.7, rim + (broken - 0.5) * 1.3);
  gl_FragColor = page(uWhite * white);
}`;

// ---------------------------------------------------------------- WGSL (its framebuffer's y runs down: turned up, so
// the strokes lean as they do in GLSL)

const WGSL_COMMON = `
fn hash12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2f(1.0, 0.0)), f.x), mix(hash12(i + vec2f(0.0, 1.0)), hash12(i + vec2f(1.0, 1.0)), f.x), f.y);
}
fn page(v: f32) -> vec4f {
  let c = v * ${MANGA_WHITE.toFixed(2)};
  return vec4f(vec3f(select(c, 1.055 * pow(c, 1.0 / 2.4) - 0.055 * step(0.0031308, c), OUTPUT_SRGB)), 1.0);
}
`;

function wgslSurface(eye, held = null) {
  return `${WGSL_COMMON}
struct Varyings { @builtin(position) position: vec4f, @location(0) vN: vec3f, @location(1) vUv: vec2f, @location(2) vView: vec3f${HELD_WGSL.varying(held)} };
@vertex fn vs(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f${HELD_WGSL.input(held)}) -> Varyings {
  var out: Varyings;${HELD_WGSL.vertex(held)}
  out.vN = normalize(object.normalMatrix * normal);
  out.vUv = uv;
  let mv = object.modelViewMatrix * vec4f(position, 1.0);
  out.vView = mv.xyz;
  out.position = object.projectionMatrix * mv;
  return out;
}
fn fillOf(l: f32, tones: vec2f) -> f32 { return select(select(2.0, 1.0, l < tones.y), 0.0, l < tones.x); }
fn halftone(px: vec2f, gray: f32) -> f32 {
  let q = vec2f(px.x + px.y, px.x - px.y) * 0.7071 / 3.3;
  let d = length(fract(q) - 0.5); let r = sqrt(gray / 3.14159);
  return smoothstep(r - 0.11, r + 0.11, d);
}
fn feather(px: vec2f, dark: f32) -> f32 {
  let d = vec2f(0.788, 0.616); let n = vec2f(-d.y, d.x);
  let s = dot(px, n) / 3.6; let row = floor(s);
  let reach = (hash12(vec2f(row, 3.0)) - 0.5) * 0.30;
  let w = 0.72 * smoothstep(0.24, 0.85, dark + reach);
  return 1.0 - smoothstep(w - 0.12, w + 0.12, abs(fract(s) - 0.5) + 0.12);
}
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let m = material;
${HELD_WGSL.surface(held)}  let fill = ${held ? `fillOf(dot(m.uColor * own.rgb, ${LUMA_WGSL}), m.uTones)` : 'm.uFill'};
  let px = vec2f(in.position.x, -in.position.y) / m.uPixel;
  ${held ? 'var' : 'let'} N = normalize(in.vN);${HELD_WGSL.facing(held)}
  let facing = dot(N, normalize(-in.vView));
  let turn = facing / max(fwidth(facing), 1e-4) / m.uPixel;
  let ndl = dot(N, normalize(vec3f(-0.55, 0.48, 0.62)));
  let broken = vnoise(px * 0.035 + m.uBoil * 3.7);
  var v = 0.0;
  if (fill < 0.5) {
    let rim = dot(N.xy, vec2f(-0.88, 0.48));
    v = (1.0 - smoothstep(0.7, 1.7, turn)) * smoothstep(0.35, 0.6, rim) * smoothstep(0.42, 0.56, broken) * m.uScratch;
  } else if (fill < 2.5) {
    v = select(1.0, halftone(px, m.uGray), fill < 1.5);
    let dark = 1.0 - smoothstep(-0.28, 0.30, ndl);
    v *= 1.0 - feather(px, dark) * m.uShaded;
    v *= mix(1.0, smoothstep(0.8, 1.9, turn), m.uShaded);
  } else {
    let k = ${eye ? 'textureSampleLevel(dataTex, dataSamp, in.vUv, 0.0).r' : '0.5'};
    v = max(min(k * 2.0, 1.0) * halftone(px, 0.12), max(k * 2.0 - 1.0, 0.0));
  }
  return ${held?.clear ? 'vec4f(page(clamp(v, 0.0, 1.0)).rgb, own.a)' : 'page(clamp(v, 0.0, 1.0))'};
}`;
}

const WGSL_LINE = `${WGSL_COMMON}
struct Varyings { @builtin(position) position: vec4f, @location(0) vView: vec3f };
@vertex fn vs(@location(0) position: vec3f) -> Varyings {
  var out: Varyings;
  let mv = object.modelViewMatrix * vec4f(position, 1.0);
  out.vView = mv.xyz;
  let p = object.projectionMatrix * mv;
  let b = vec2f(material.uBoil * 3.1, material.uBoil * 1.7);
  let j = vec2f(vnoise(position.xy * 14.0 + b), vnoise(position.zy * 14.0 + b + 5.0)) - 0.5;
  out.position = vec4f(p.xy + j * material.uWobble * p.w, p.z, p.w);
  return out;
}
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let px = vec2f(in.position.x, -in.position.y) / material.uPixel;
  var N = normalize(cross(dpdx(in.vView), dpdy(in.vView)));
  if (dot(N, in.vView) < 0.0) { N = -N; }
  let rim = dot(normalize(N.xy + 1e-5), vec2f(-0.88, 0.48));
  let broken = vnoise(px * 0.035 + material.uBoil * 3.7);
  let white = smoothstep(0.45, 0.7, rim + (broken - 0.5) * 1.3);
  return page(material.uWhite * white);
}`;

// ---------------------------------------------------------------- the eye

// The light in the eye: a heart torn at its point, and a chip of it (millimeters from the iris's middle, y up).
const SHARDS = [
  [[-12, 4.6], [-8.4, 9.8], [-2.6, 6.4], [3, 9.6], [7.4, 4.4], [4.4, -1.6], [0.8, -8.6], [-3, -3.6], [-8.4, -2]],
  [[5.6, -5.6], [9, -4.4], [7.8, -8.6]],
];

const within = (poly, x, y) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x0, y0] = poly[j], [x1, y1] = poly[i];
    if ((y0 > y) !== (y1 > y) && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) inside = !inside;
  }
  return inside;
};

/**
 * The eye by its UV, as manga.py paints it: a big rough-edged black iris rolled up under the lid, light caught in the
 * bottom of it, and a torn shard of light. Gray (0.5) is the white of the eye, which is toned.
 */
export function mangaEyeTexels(size = 512) {
  const data = new Uint8Array(size * size * 4);
  const aa = (44 / size) * 1.5, below = (d) => Math.min(1, Math.max(0, 0.5 - d / aa));
  const mod = (a, n) => ((a % n) + n) % n;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = ((col + 0.5) / size - 0.5) * 44 + 1.5, y = (0.5 - (row + 0.5) / size) * 46 - 3.2;
      const a = Math.atan2(y, x), r = Math.hypot(x / 0.93, y);
      const ragged = 0.35 * Math.sin(23 * a) + 0.3 * Math.sin(41 * a + 1) + 0.2 * Math.sin(67 * a + 2);
      let v = 0.5;
      // The lid's shadow on the white, strokes falling off downward, and the iris.
      v *= 1 - below(9.5 + 2.2 * Math.sin(2.9 * x) - y) * below(Math.abs(mod(x * 1.15, 1.5) - 0.75) - 0.42);
      v *= 1 - below(r - 16.2 - ragged);
      const ray = Math.abs(mod((a * 19) / Math.PI, 1) - 0.5) * r * (Math.PI / 19) - 0.34 * Math.min(1, Math.max(0, (r - 9.5) / 4));
      v = Math.max(v, below(ray) * below(11.2 + 1.3 * Math.sin(9 * a) - r) * below(r - 14.2) * below(y + 7));
      if (SHARDS.some((s) => within(s, x, y))) v = 1;
      const o = (row * size + col) * 4;
      data[o] = data[o + 1] = data[o + 2] = Math.round(v * 255);
      data[o + 3] = 255;
    }
  }
  return { data, width: size, height: size };
}

// ---------------------------------------------------------------- the materials

/**
 * The manga's materials for a figure whose cel materials are `mats` (keyed by surface, as shonen.js makes them), with
 * the pencil's interface (pencil.js): `surface(key)`, `lines(key)`, `sketch(material)` for what the figure holds (black,
 * toned or white by its color's lightness) and `set({ boil, pixelRatio })`. The figure's colors do not show in it: `setTones(tones)`
 * says which surfaces are black, screened or white instead.
 */
export function mangaMaterials(GFX, mats) {
  const all = [];
  const state = { boil: 0, pixelRatio: 1 };
  const painted = mangaEyeTexels();
  const map = new GFX.DataTexture(painted.data, painted.width, painted.height);
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  const tune = (m) => { m.uniforms.uPixel.value = state.pixelRatio; m.uniforms.uBoil.value = state.boil + (m.pass ?? 0) * 5; };
  const make = (name, fill, shaded, scratched, held = null, color = null) => {
    const eye = fill === EYE;
    const uniforms = {
      uFill: { value: fill }, uGray: { value: SCREEN }, uShaded: { value: shaded ? 1 : 0 }, uScratch: { value: scratched ? 1 : 0 },
      uBoil: { value: 0 }, uPixel: { value: 1 },
    };
    if (eye) uniforms.uData = { value: map };
    if (held) Object.assign(uniforms, { uColor: { value: color }, uTones: { value: new GFX.Vector2(...TONED) } }, heldUniforms(GFX, held));
    const m = new GFX.ShaderMaterial({
      name: `shonen manga ${name}`, uniforms,
      glsl: { vertex: glslSurfaceVertex(held), fragment: glslSurface(eye, held) },
      wgsl: wgslSurface(eye, held),
    });
    all.push(m);
    return m;
  };
  const surfaces = {};
  for (const key of Object.keys(mats)) {
    const base = baseSurface(key);
    if (key !== 'line') surfaces[key] = make(key, FILL[base] ?? BLACK, SHADED.has(base), !PLAIN.has(base));
  }
  /** Fills each surface as `tones` says (by its color's name: { hair: 'white' }), the rest as they are of themselves. */
  function setTones(tones = {}) {
    const asked = {};
    for (const [name, tone] of Object.entries(tones)) asked[COLORS[name]] = tone;
    for (const [key, m] of Object.entries(surfaces)) {
      const base = baseSurface(key), over = asked[OVER[key]];
      const tone = asked[key] ?? asked[SAME[key]] ?? (over && (over === 'black' || over === 'dark' ? 'white' : 'black'));
      const [fill, gray] = TONES[tone] ?? [FILL[base] ?? BLACK, SCREEN];
      m.uniforms.uFill.value = fill;
      m.uniforms.uGray.value = gray;
      m.uniforms.uShaded.value = SHADED.has(base) || (tone && fill !== BLACK && !OVER[key]) ? 1 : 0;
    }
  }
  const others = new WeakMap();
  const lightness = (c) => (c ? 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b : 1);
  const sketch = (material) => {
    const kind = kindOf(material), was = others.get(material);
    const tones = material.userData?.tones ?? TONED;
    if (was?.kind === kind.name) {
      was.m.uniforms.uFill.value = fillOf(lightness(material.color), tones);
      was.m.uniforms.uTones.value.set(...tones);
      return lay(was.m, material);
    }
    if (was) all.splice(all.indexOf(was.m), 1);
    const m = make(`for ${material.name || material.type}`, fillOf(lightness(material.color), tones), true, true, kind, material.color ?? new GFX.Color(1, 1, 1));
    m.uniforms.uTones.value.set(...tones);
    others.set(material, { kind: kind.name, m });
    tune(m);
    return lay(m, material);
  };
  const line = (name, white) => [0.0012, 0.0026].map((wobble, i) => {
    const m = new GFX.ShaderMaterial({
      name: `shonen manga ${name} line ${i + 1}`,
      uniforms: { uWobble: { value: wobble }, uBoil: { value: i * 5 }, uWhite: { value: white }, uPixel: { value: 1 } },
      glsl: { vertex: GLSL_LINE_VERTEX, fragment: GLSL_LINE_FRAGMENT },
      wgsl: WGSL_LINE,
      side: GFX.BackSide,
    });
    m.pass = i;
    all.push(m);
    return m;
  });
  const lines = { black: line('black', 0), white: line('white', 1) };
  const api = {
    materials: all,
    surface: (key) => surfaces[key] ?? surfaces.gi,
    sketch,
    setTones,
    /** The line round something held, its material `material`: white round what is black, black round the rest. */
    heldLine: (material) => (fillOf(lightness(material.color)) === BLACK ? lines.white : lines.black)[0],
    lines: (key) => (surfaces[key]?.uniforms.uFill.value === BLACK && !PLAIN.has(baseSurface(key)) ? lines.white : lines.black),
    set({ boil = state.boil, pixelRatio = state.pixelRatio } = {}) {
      Object.assign(state, { boil, pixelRatio });
      for (const m of all) tune(m);
      return api;
    },
  };
  return api;
}
