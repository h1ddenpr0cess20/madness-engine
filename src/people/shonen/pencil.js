/**
 * The shonen figures drawn as a pencil sketch, live: the look scripts/shonen/pencil.py draws in Grease Pencil for the
 * Blender renders, made in the shaders so it plays in the game and the asset viewer.
 *
 * Each surface is a wash of its color on warm, toothy paper, split loosely in two tones where it turns from the light,
 * the paper's grain showing through. Where it turns away it is hatched in short parallel strokes, each its own length
 * and weight and lifted at the ends, crossed where it is deepest (the skin hatched lightly, one way only). The ink
 * shell round each form is drawn twice in graphite, each pass wavering a little off the other, broken by the grain.
 * A few times a second the hand draws it all again, as an animated pencil drawing boils. `mono` draws it in black and
 * white: each color as the gray a pencil gives it, by its lightness.
 *
 * The light comes from the drawer's side (high on the left, toward the page), however the figure is turned: the
 * shading is of the view, as a drawing's is.
 *
 * The paper is the screen's, as it is in a film drawn frame by frame. Where the view goes about in a place (a game), `anchored`
 * lays it on what is drawn instead (page.js), so that grain and strokes keep to their surface and are not looked at through.
 *
 *     const look = pencilMaterials(GFX, mats);   // mats: the figure's cel materials, whose colors it shares
 *     mesh.material = look.surface('gi');         // look.lines('skin') is a line's two passes
 *     look.set({ mono: true, boil: Math.floor(time * 6), pixelRatio: 2 });
 */
import { baseSurface } from './customize.js';
import { PAGE_GLSL, PAGE_WGSL } from './page.js';
import { HELD_GLSL, HELD_WGSL, flatColor, heldUniforms, kindOf, lay } from './held.js';

// The paper (linear), and the graphite of the lines and the hatching: in color and in black and white (pencil.py's).
export const PAPER = Object.freeze([0.80, 0.735, 0.615]);
const LINE = Object.freeze({
  cloth: [0.040, 0.026, 0.030], skin: [0.110, 0.022, 0.012], hair: [0.008, 0.010, 0.026],
});
const LINE_MONO = Object.freeze({ cloth: [0.030, 0.030, 0.034], skin: [0.040, 0.039, 0.042], hair: [0.016, 0.016, 0.019] });
const HATCH = Object.freeze([0.18, 0.15, 0.30]);
const HATCH_MONO = Object.freeze([0.22, 0.22, 0.24]);
// The painted-on ink (brows, lashes, the mouth): graphite pressed hard.
const INK = Object.freeze([0.014, 0.012, 0.018]);

// How each surface is shaded: where its light gives way (the cos of the light to its normal, as the cel ramp has it),
// how much it is hatched, and crossed where deepest, and how far its light is lifted toward the paper.
const SHADING = {
  skin: { hatch: 0.6, cross: 0, lift: 0 },
  gi: { threshold: 0.30 }, pants: { threshold: 0.30 },
  teeth: { hatch: 0.25, cross: 0 }, tongue: { hatch: 0.4, cross: 0 },
  eye: { hatch: 0.3, cross: 0, lift: 0 },
  light: { hatch: 0, cross: 0, lift: 0, flat: true },
  tattoo: { hatch: 0.3, cross: 0, lift: 0 }, tattooColor: { hatch: 0.4, cross: 0, lift: 0 },
};

// ---------------------------------------------------------------- GLSL

const GLSL_COMMON = `
const vec3 PAPER = vec3(${PAPER.join(', ')});
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
`;

// (`page`: the paper is laid on the surface, by where each point of it is: `position`, or at rest, given as its `color`.)
const glslSurfaceVertex = (held, page) => `varying vec3 vN; varying vec2 vUv; varying vec3 vView;${HELD_GLSL.varying(held)}${page ? ' varying vec3 vAt; varying vec3 vOut;' : ''}
void main() {${HELD_GLSL.vertex(held)}${page ? `\n  vAt = ${page === 'rest' ? 'color' : 'position'}; vOut = normal;` : ''}
  vN = normalize(normalMatrix * normal);
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

function glslSurface(eye, held = null, page = null) {
  return `uniform vec3 uColor; uniform vec3 uShade; uniform float uThreshold; uniform float uHatch; uniform float uCross;
uniform float uLift; uniform float uFlat; uniform float uMono; uniform float uBoil; uniform float uPixel;
uniform vec3 uHatchColor; uniform vec3 uContour; uniform float uHaze; uniform vec3 uHazeColor; uniform vec3 uTint;
${eye ? 'uniform sampler2D uData;' : ''}${HELD_GLSL.uniforms(held)}
varying vec3 vN; varying vec2 vUv; varying vec3 vView;${HELD_GLSL.varying(held)}${page ? ' varying vec3 vAt; varying vec3 vOut;' : ''}
${GLSL_COMMON}${page ? PAGE_GLSL : ''}
vec3 graphite(vec3 c) { float l = pow(max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0), 1.0 / 2.2); return PAPER * (pow(l, 1.5) * 0.82 + 0.16); }
float paperGrain(vec2 px) { return (vnoise(px * 0.75) * 0.22 + 0.85) * (vnoise(px / 110.0) * 0.14 + 0.93); }
// Short parallel strokes at \`angle\`, \`spacing\` px apart, laid where \`amount\` asks (a stroke drawn or not by its own
// share, so they thin out toward the light), each its own length, wander and weight, tapered at both ends.
float hatchSet(vec2 px, float angle, float spacing, float seed, float amount) {
  vec2 d = vec2(cos(angle), sin(angle)); vec2 n = vec2(-d.y, d.x);
  float s = dot(px, n) / spacing; float t = dot(px, d);
  float row = floor(s);
  float len = spacing * (4.0 + 3.0 * hash12(vec2(row, seed + 9.0)));
  float shift = hash12(vec2(row, seed)) * len;
  float seg = floor((t + shift) / len); float u = fract((t + shift) / len);
  float pick = hash12(vec2(row * 7.0 + seg, seed + 3.1));
  if (pick > amount * 1.15 || pick < 0.06) return 0.0;
  float wander = (hash12(vec2(seg, row + seed)) - 0.5) * 0.35 + (u - 0.5) * (hash12(vec2(row, seg + seed * 2.0)) - 0.5) * 0.5;
  float dist = abs(fract(s + wander) - 0.5) * spacing;
  float press = pow(max(sin(3.14159 * u), 0.0), 0.7) * (0.7 + 0.3 * hash12(vec2(seg, row * 3.0 + seed)));
  float width = 0.7 + 0.5 * press;
  float ink = (1.0 - smoothstep(width * 0.25, width, dist)) * press;
  return ink * (0.55 + 0.45 * vnoise(vec2(t * 0.9, s * spacing * 2.0)));
}
void main() {
${HELD_GLSL.surface(held)}  vec2 px = gl_FragCoord.xy / uPixel;
  vec2 again = vec2(hash12(vec2(uBoil, 1.7)), hash12(vec2(uBoil, 4.3))) * 64.0;${page ? '\n  Page page = pageOn(vAt, vOut); px = page.at;' : ''}
  vec2 drawn = px + again;
  vec3 N = normalize(vN);${HELD_GLSL.facing(held)}
  // Where a form turns from the eye, inside the outline (an arm before the body, a fold): a line drawn along it,
  // a couple of pixels wide whatever the form's size (by how fast it turns, pixel to pixel), broken by the grain.
  float facing = dot(N, normalize(-vView));
  float contour = (1.0 - smoothstep(1.2, 2.6 + 1.4 * vnoise(drawn * 0.05), facing / max(fwidth(facing), 1e-4) / uPixel)) * (1.0 - uFlat);
  contour *= 0.55 + 0.45 * smoothstep(0.2, 0.55, vnoise(drawn * 0.9));
  float ndl = dot(N, normalize(vec3(-0.42, 0.62, 0.66)));
  float lit = uFlat > 0.5 ? 1.0 : smoothstep(uThreshold - 0.09, uThreshold + 0.09, ndl);
  float deep = 1.0 - smoothstep(-0.45, -0.05, ndl);
  vec3 base = uColor${eye ? ' * texture(uData, vUv).rgb' : ''}${held ? ' * own.rgb' : ''};
  vec3 litC = base; vec3 shadeC = base * uShade;
  if (uMono > 0.5) { litC = graphite(litC); shadeC = graphite(shadeC); }
  vec3 light = mix(litC, PAPER, uLift);
  vec3 dark = mix(shadeC, litC, uLift * 2.5);
  vec3 color = mix(dark, light, lit) * ${page ? 'pageGrain(page)' : 'paperGrain(px)'};
  float ink = hatchSet(drawn, 1.02, 5.0, 1.0, (1.0 - lit) * uHatch);
  ink = max(ink, 0.9 * hatchSet(drawn, -0.5, 5.5, 2.0, deep * uCross));${page ? `
  float over = hatchSet(page.next + again, 1.02, 5.0, 1.0, (1.0 - lit) * uHatch);
  ink = pageMix(ink, max(over, 0.9 * hatchSet(page.next + again, -0.5, 5.5, 2.0, deep * uCross)), page);` : ''}
  color *= mix(vec3(1.0), uHatchColor, ink * 0.85);
  color = mix(color, uContour, contour * 0.9) * uTint;
  color = mix(uHazeColor * ${page ? 'pageGrain(page)' : 'paperGrain(px)'}, color, exp(-pow(length(vView) * uHaze, 1.4)));
  gl_FragColor = vec4(OUTPUT_SRGB ? toSRGB(color) : color, ${held?.clear ? 'own.a' : '1.0'});
}`;
}

const GLSL_LINE_VERTEX = `uniform float uWobble; uniform float uBoil;
${GLSL_COMMON}
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec2 b = vec2(uBoil * 3.1, uBoil * 1.7);
  vec2 j = vec2(vnoise(position.xy * 14.0 + b), vnoise(position.zy * 14.0 + b + 5.0)) - 0.5;
  gl_Position.xy += j * uWobble * gl_Position.w;
}`;

const GLSL_LINE_FRAGMENT = `uniform float uWobble; uniform float uBoil; uniform vec3 uLine; uniform float uAlpha; uniform float uPixel; uniform float uHaze;
${GLSL_COMMON}
void main() {
  vec2 px = gl_FragCoord.xy / uPixel + uBoil * 17.0;
  float a = uAlpha * (0.7 + 0.3 * vnoise(px * 0.08)) * (0.55 + 0.45 * smoothstep(0.15, 0.45, vnoise(px * 1.3))) * exp(-pow(uHaze / gl_FragCoord.w, 1.4));
  gl_FragColor = vec4(OUTPUT_SRGB ? toSRGB(uLine) : uLine, a);
}`;

// ---------------------------------------------------------------- WGSL (its framebuffer's y runs down: turned up, so
// the strokes lean as they do in GLSL)

const WGSL_COMMON = `
const PAPER = vec3f(${PAPER.join(', ')});
fn hash12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2f(1.0, 0.0)), f.x), mix(hash12(i + vec2f(0.0, 1.0)), hash12(i + vec2f(1.0, 1.0)), f.x), f.y);
}
fn toSRGB(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(0.0)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308)); }
`;

function wgslSurface(eye, held = null, page = null) {
  return `${WGSL_COMMON}${page ? PAGE_WGSL : ''}
struct Varyings { @builtin(position) position: vec4f, @location(0) vN: vec3f, @location(1) vUv: vec2f, @location(2) vView: vec3f${HELD_WGSL.varying(held)}${page ? ', @location(4) vAt: vec3f, @location(5) vOut: vec3f' : ''} };
@vertex fn vs(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f${HELD_WGSL.input(held)}${page === 'rest' ? ', @location(3) color: vec3f' : ''}) -> Varyings {
  var out: Varyings;${HELD_WGSL.vertex(held)}${page ? `\n  out.vAt = ${page === 'rest' ? 'color' : 'position'}; out.vOut = normal;` : ''}
  out.vN = normalize(object.normalMatrix * normal);
  out.vUv = uv;
  let mv = object.modelViewMatrix * vec4f(position, 1.0);
  out.vView = mv.xyz;
  out.position = object.projectionMatrix * mv;
  return out;
}
fn graphite(c: vec3f) -> vec3f { let l = pow(max(dot(c, vec3f(0.2126, 0.7152, 0.0722)), 0.0), 1.0 / 2.2); return PAPER * (pow(l, 1.5) * 0.82 + 0.16); }
fn paperGrain(px: vec2f) -> f32 { return (vnoise(px * 0.75) * 0.22 + 0.85) * (vnoise(px / 110.0) * 0.14 + 0.93); }
fn hatchSet(px: vec2f, angle: f32, spacing: f32, seed: f32, amount: f32) -> f32 {
  let d = vec2f(cos(angle), sin(angle)); let n = vec2f(-d.y, d.x);
  let s = dot(px, n) / spacing; let t = dot(px, d);
  let row = floor(s);
  let len = spacing * (4.0 + 3.0 * hash12(vec2f(row, seed + 9.0)));
  let shift = hash12(vec2f(row, seed)) * len;
  let seg = floor((t + shift) / len); let u = fract((t + shift) / len);
  let pick = hash12(vec2f(row * 7.0 + seg, seed + 3.1));
  if (pick > amount * 1.15 || pick < 0.06) { return 0.0; }
  let wander = (hash12(vec2f(seg, row + seed)) - 0.5) * 0.35 + (u - 0.5) * (hash12(vec2f(row, seg + seed * 2.0)) - 0.5) * 0.5;
  let dist = abs(fract(s + wander) - 0.5) * spacing;
  let press = pow(max(sin(3.14159 * u), 0.0), 0.7) * (0.7 + 0.3 * hash12(vec2f(seg, row * 3.0 + seed)));
  let width = 0.7 + 0.5 * press;
  let ink = (1.0 - smoothstep(width * 0.25, width, dist)) * press;
  return ink * (0.55 + 0.45 * vnoise(vec2f(t * 0.9, s * spacing * 2.0)));
}
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let m = material;
${page ? '  let dx = dpdx(in.vAt); let dy = dpdy(in.vAt);\n' : ''}${HELD_WGSL.surface(held)}${page ? '  let page = pageOn(in.vAt, in.vOut, dx, dy, m.uPixel); let px = page.at;' : '  let px = vec2f(in.position.x, -in.position.y) / m.uPixel;'}
  let again = vec2f(hash12(vec2f(m.uBoil, 1.7)), hash12(vec2f(m.uBoil, 4.3))) * 64.0; let drawn = px + again;
  ${held ? 'var' : 'let'} N = normalize(in.vN);${HELD_WGSL.facing(held)}
  let facing = dot(N, normalize(-in.vView));
  var contour = (1.0 - smoothstep(1.2, 2.6 + 1.4 * vnoise(drawn * 0.05), facing / max(fwidth(facing), 1e-4) / m.uPixel)) * (1.0 - m.uFlat);
  contour *= 0.55 + 0.45 * smoothstep(0.2, 0.55, vnoise(drawn * 0.9));
  let ndl = dot(N, normalize(vec3f(-0.42, 0.62, 0.66)));
  let lit = select(smoothstep(m.uThreshold - 0.09, m.uThreshold + 0.09, ndl), 1.0, m.uFlat > 0.5);
  let deep = 1.0 - smoothstep(-0.45, -0.05, ndl);
  let base = m.uColor${eye ? ' * textureSampleLevel(dataTex, dataSamp, in.vUv, 0.0).rgb' : ''}${held ? ' * own.rgb' : ''};
  var litC = base; var shadeC = base * m.uShade;
  if (m.uMono > 0.5) { litC = graphite(litC); shadeC = graphite(shadeC); }
  let light = mix(litC, PAPER, m.uLift);
  let dark = mix(shadeC, litC, m.uLift * 2.5);
  var color = mix(dark, light, lit) * ${page ? 'pageGrain(page)' : 'paperGrain(px)'};
  var ink = hatchSet(drawn, 1.02, 5.0, 1.0, (1.0 - lit) * m.uHatch);
  ink = max(ink, 0.9 * hatchSet(drawn, -0.5, 5.5, 2.0, deep * m.uCross));${page ? `
  let over = hatchSet(page.next + again, 1.02, 5.0, 1.0, (1.0 - lit) * m.uHatch);
  ink = mix(ink, max(over, 0.9 * hatchSet(page.next + again, -0.5, 5.5, 2.0, deep * m.uCross)), page.blend);` : ''}
  color *= mix(vec3f(1.0), m.uHatchColor, ink * 0.85);
  color = mix(color, m.uContour, contour * 0.9) * m.uTint;
  color = mix(m.uHazeColor * ${page ? 'pageGrain(page)' : 'paperGrain(px)'}, color, exp(-pow(length(in.vView) * m.uHaze, 1.4)));
  return vec4f(select(color, toSRGB(color), OUTPUT_SRGB), ${held?.clear ? 'own.a' : '1.0'});
}`;
}

const WGSL_LINE = `${WGSL_COMMON}
struct Varyings { @builtin(position) position: vec4f };
@vertex fn vs(@location(0) position: vec3f) -> Varyings {
  var out: Varyings;
  var p = object.projectionMatrix * object.modelViewMatrix * vec4f(position, 1.0);
  let b = vec2f(material.uBoil * 3.1, material.uBoil * 1.7);
  let j = vec2f(vnoise(position.xy * 14.0 + b), vnoise(position.zy * 14.0 + b + 5.0)) - 0.5;
  p = vec4f(p.xy + j * material.uWobble * p.w, p.z, p.w);
  out.position = p;
  return out;
}
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let px = vec2f(in.position.x, -in.position.y) / material.uPixel + material.uBoil * 17.0;
  let a = material.uAlpha * (0.7 + 0.3 * vnoise(px * 0.08)) * (0.55 + 0.45 * smoothstep(0.15, 0.45, vnoise(px * 1.3))) * exp(-pow(material.uHaze / in.position.w, 1.4));
  let c = material.uLine;
  return vec4f(select(c, toSRGB(c), OUTPUT_SRGB), a);
}`;

// ---------------------------------------------------------------- the materials

const colorOf = (GFX, c) => new GFX.Color(c[0], c[1], c[2]);
// Which line a surface is drawn round with: the skin's warm, the hair's blue-black, the cloth's (and anything else's).
const lineKind = (key) => (key === 'skin' || key === 'hair' ? key : 'cloth');

/**
 * The pencil's materials for a figure whose cel materials are `mats` (keyed by surface, as shonen.js makes them): a
 * surface's shares its cel material's color and shadow tone, so a recolor shows in both. `surface(key)` is a
 * surface's (the gi's for one it does not know), `lines(key)` the two passes of its ink shell ('skin', 'hair' or the
 * cloth's), `sketch(material)` one for any other material (what he holds), and `set({ mono, boil, pixelRatio })` draws them all in black and white or color, redrawn for frame
 * `boil`, with lines and strokes sized to CSS pixels. `anchored` lays the paper on the surfaces: the figure's own (`mats`) by where they
 * are at rest, which their geometry gives as its `color`, and other things by where they are, unless `sketch` is told they too have a `rest`.
 */
export function pencilMaterials(GFX, mats, { anchored = false } = {}) {
  const all = [];
  const state = { mono: false, boil: 0, pixelRatio: 1, haze: 0 };
  // (Shared by every material, so that setting them sets them all.)
  const hazeColor = new GFX.Color(...PAPER), tint = new GFX.Color(1, 1, 1);
  const hatch = new GFX.Color(...HATCH);
  const surfaces = {};
  /** Sets `m` as they are all to be drawn now. */
  const tune = (m) => {
    const u = m.uniforms;
    u.uPixel.value = state.pixelRatio;
    u.uHaze.value = state.haze;
    // (An eye's map is another when the two are colored apart.)
    if (u.uData && m.cel.map) u.uData.value = m.cel.map;
    if (u.uMono) u.uMono.value = state.mono ? 1 : 0;
    (u.uLine ?? u.uContour).value.setRGB(...(state.mono ? LINE_MONO : LINE)[m.kind]);
    u.uBoil.value = state.boil + (m.pass ?? 0) * 5;
  };
  const plainShade = new GFX.Color(0.55, 0.5, 0.62);
  const make = (key, cel, shading, held = null, rest = !held) => {
    const base = baseSurface(key), ink = base === 'ink';
    const eye = base === 'eye' && !!cel.map, page = !anchored ? null : rest ? 'rest' : 'here';
    const uniforms = {
      uColor: { value: key === 'ink' ? colorOf(GFX, INK) : cel.color },
      uShade: { value: cel.toonShade ?? new GFX.Color(1, 1, 1) },
      uThreshold: { value: shading.threshold ?? 0.08 },
      uHatch: { value: ink ? 0 : shading.hatch ?? 1 },
      uCross: { value: ink ? 0 : shading.cross ?? 1 },
      uLift: { value: ink ? 0 : shading.lift ?? 0.06 },
      uFlat: { value: ink || shading.flat || !cel.toonShade ? 1 : 0 },
      uMono: { value: 0 },
      uBoil: { value: 0 },
      uPixel: { value: 1 },
      uHatchColor: { value: hatch },
      uContour: { value: colorOf(GFX, LINE[lineKind(key)]) },
      uHaze: { value: state.haze }, uHazeColor: { value: hazeColor }, uTint: { value: tint },
    };
    if (eye) uniforms.uData = { value: cel.map };
    if (held) Object.assign(uniforms, heldUniforms(GFX, held));
    const m = new GFX.ShaderMaterial({
      name: `shonen pencil ${key}`, uniforms,
      glsl: { vertex: glslSurfaceVertex(held, page), fragment: glslSurface(eye, held, page) },
      wgsl: wgslSurface(eye, held, page), vertexColors: page === 'rest',
    });
    m.ink = ink; m.atRest = page === 'rest';
    m.cel = cel;
    m.kind = lineKind(key);
    all.push(m);
    return m;
  };
  for (const [key, cel] of Object.entries(mats)) if (key !== 'line') surfaces[key] = make(key, cel, SHADING[baseSurface(key)] ?? {});
  // Anything else drawn with him (what he holds): its color and its map washed and hatched as his cloth is, a shadow of its own.
  const others = new WeakMap();
  const sketch = (material, { rest: asked = false } = {}) => {
    // (Its vertex colors are its colors, if it has any: then where it is at rest is not there to be had.)
    const kind = kindOf(material), rest = anchored && asked && !kind.tint, was = others.get(material);
    const laid = (m) => { lay(m, material); if (rest) m.vertexColors = m.atRest = true; return m; };
    if (was?.kind === kind.name && was.rest === rest) { flatColor(was.m.cel.color, material); return laid(was.m); }
    if (was) all.splice(all.indexOf(was.m), 1);
    const cel = { color: flatColor(new GFX.Color(1, 1, 1), material), toonShade: material.toonShade ?? plainShade };
    const m = make(`for ${material.name || material.type}`, cel, {}, kind, rest);
    others.set(material, { kind: kind.name, rest, m });
    tune(m);
    return laid(m);
  };
  const lines = {};
  for (const kind of Object.keys(LINE)) {
    lines[kind] = [{ wobble: 0.0022, alpha: 1 }, { wobble: 0.0045, alpha: 0.6 }].map(({ wobble, alpha }, i) => {
      const m = new GFX.ShaderMaterial({
        name: `shonen pencil ${kind} line ${i + 1}`,
        uniforms: {
          uWobble: { value: wobble }, uBoil: { value: i * 5 }, uLine: { value: colorOf(GFX, LINE[kind]) },
          uAlpha: { value: alpha }, uPixel: { value: 1 }, uHaze: { value: 0 },
        },
        glsl: { vertex: GLSL_LINE_VERTEX, fragment: GLSL_LINE_FRAGMENT },
        wgsl: WGSL_LINE,
        side: GFX.BackSide, transparent: true, depthWrite: false,
      });
      m.kind = kind;
      m.pass = i;
      all.push(m);
      return m;
    });
  }
  const api = {
    materials: all,
    surface: (key) => surfaces[key] ?? surfaces.gi,
    /** The pencil's material for any other material (one of what he holds), its color shared. */
    sketch,
    lines: (key) => lines[lineKind(key)],
    /** The line round something held. */
    heldLine: () => lines.cloth[0],
    get mono() { return state.mono; },
    /** `haze`: how fast what is far off fades to `hazeColor` (one over the meters it takes); `tint`, the light of the hour over all of it (linear colors). */
    set({ mono = state.mono, boil = state.boil, pixelRatio = state.pixelRatio, haze = state.haze, hazeColor: far = null, tint: light = null } = {}) {
      Object.assign(state, { mono, boil, pixelRatio, haze });
      if (far) hazeColor.setRGB(...far);
      if (light) tint.setRGB(...light);
      hatch.setRGB(...(mono ? HATCH_MONO : HATCH));
      for (const m of all) tune(m);
      return api;
    },
  };
  return api;
}
