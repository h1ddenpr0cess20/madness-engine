/**
 * Paint Guy's paint, and Open Source Jesus's: watercolor on cold-pressed paper, worked out in the shaders so that it stays on him as he moves.
 *
 * Each surface is a wash: a color laid over the paper as pigment is, thinner or thicker (so it goes from a tint of itself to
 * its full depth, never to gray). It pools in blotches and dries with an edge, settles into the tooth of the paper, and is
 * laid again where he turns from the light. Where it lies on him is by each point's place at rest (its `color`), so a blotch goes
 * with the arm it is on; the paper's tooth is the page's. The strokes are the brush's own: streaked along its hairs,
 * running dry toward the end. The line round him is a pen's, and comes and goes (how much of one there is, is baked in his uv).
 *
 * The light is the painter's, high on the left, however he is turned; nothing in the scene shades him.
 */
import { HELD_GLSL, HELD_WGSL, flatColor, heldUniforms, kindOf, lay } from '../shonen/held.js';
import { outline, stroke } from './line.js';

/** The paper (linear). */
export const WATERCOLOR_PAPER = Object.freeze([0.492, 0.476, 0.458]);

/** How each kind of surface takes the paint: how far its blotches go, its dried edge, the paper's tooth, its shadow, and `hair`, streaks down it, `white` how much whiter than the paper (white mixed in, for cloth that is); `thin` and `thick` are how deep it is laid where it is baked thinnest and thickest. */
const WASHES = {
  head: { blotch: 0, edge: -0.35, tooth: 0.12, shade: 0.10 },
  lining: { whole: true, blotch: 0, edge: 0, tooth: 0.12, shade: 0.10 },
  skin: { thin: 0.75, thick: 1.35, blotch: 0.10, edge: -0.35, tooth: 0.12, shade: 0.16 },
  shirt: { thin: 0.35, thick: 1.45, blotch: 0.95, edge: 0.45, tooth: 0.30, shade: 0.45 },
  trousers: { blotch: 0.70, edge: 0.55, tooth: 0.45, shade: 0.45 },
  shoe: { blotch: 0.55, edge: 0.40, tooth: 0.45, shade: 0.35 },
  sole: { blotch: 0.40, edge: 0.60, tooth: 0.30, shade: 0.30 },
  robe: { white: 1.62, thin: 0.02, thick: 0.62, blotch: 0.42, edge: 0.30, tooth: 0.20, shade: 0.95 },
  mantle: { thin: 0.60, thick: 1.30, blotch: 0.60, edge: 0.45, tooth: 0.30, shade: 0.45 },
  hair: { thin: 0.70, thick: 1.30, blotch: 0.35, edge: 0.35, tooth: 0.25, shade: 0.40, hair: 0.75 },
  beard: { thin: 0.70, thick: 1.25, blotch: 0.35, edge: 0.35, tooth: 0.25, shade: 0.30, hair: 0.75 },
  gold: { thin: 0.55, thick: 1.25, blotch: 0.55, edge: 0.50, tooth: 0.25, shade: 0.55 },
  strap: { thin: 0.70, thick: 1.30, blotch: 0.40, edge: 0.40, tooth: 0.30, shade: 0.35 },
  foot: { thin: 0.60, thick: 1.10, blotch: 0.45, edge: 0.35, tooth: 0.20, shade: 0.45, warm: 1 },
};
/** Those that are not the color they are named for. */
const WASH_COLOR = { foot: 'skin' };
/** Which have the painting's own paint on them: his head all round, and more of its skin on the rest of him. */
const OWN = { head: 'round', lining: 'round', skin: 'patch' };
/** And each kind of stroke: how soon the brush runs dry, and how streaked it is. */
const STROKES = {
  brush: { dry: 0, streak: 0.30 }, fold: { dry: 0.6, streak: 0.5, depth: 1.45 }, crease: { dry: 0.6, streak: 0.5, depth: 1.4 },
  mouth: { dry: 0, streak: 0.1 }, lace: { dry: 0.2, streak: 0.2 }, pleat: { dry: 0.5, streak: 0.5, depth: 0.95, white: 1.62 }, drape: { dry: 0.5, streak: 0.5, depth: 1.75 },
};
const STROKE_COLOR = { brush: 'brush', fold: 'shirt', crease: 'trousers', mouth: 'mouth', lace: 'sole', pleat: 'robe', drape: 'mantle' };

/**
 * The edge of a wash, as it dries on rough paper: broken up over its last few millimeters, more in some places than others, and never
 * a clean line round him (but where the pen went, uv.x). Only where the cloth itself turns out of sight: a sharp fold, whose shading
 * turns away while it still faces the eye, is not his edge, and is not worn through.
 */
const RAGGED = {
  glsl: (own) => `  float broken = clamp(0.0045 / max(length(fwidth(vView.xy)), 1e-6), 0.8, 26.0) * (0.25 + 1.5 * smoothstep(0.35, 0.8, lump(vRest * 21.0 + 5.0)))${own ? '' : ' * (1.0 - vUv.x)'};
  float turnedAway = 1.0 - abs(dot(normalize(cross(dFdx(vView), dFdy(vView)) + vec3(0.0, 0.0, 1e-12)), normalize(vView)));
  if (turnedAway > 0.55 && rim * uPixel < broken * (0.35 * tooth(px * 0.8) + 0.65 * lump(vRest * 95.0 + 9.0))) discard;
  depth += uTake.y * 0.5 * step(uTake.y, 0.0) * (1.0 - smoothstep(0.0, broken * 2.2, rim * uPixel));
`,
  wgsl: (own) => `  let broken = clamp(0.0045 / max(length(fwidth(in.vView.xy)), 1e-6), 0.8, 26.0) * (0.25 + 1.5 * smoothstep(0.35, 0.8, lump(in.vRest * 21.0 + 5.0)))${own ? '' : ' * (1.0 - in.vUv.x)'};
  let turnedAway = 1.0 - abs(dot(normalize(cross(dpdx(in.vView), dpdy(in.vView)) + vec3f(0.0, 0.0, 1e-12)), normalize(in.vView)));
  if (turnedAway > 0.55 && rim * m.uPixel < broken * (0.35 * tooth(px * 0.8) + 0.65 * lump(in.vRest * 95.0 + 9.0))) { discard; }
  depth += m.uTake.y * 0.5 * step(m.uTake.y, 0.0) * (1.0 - smoothstep(0.0, broken * 2.2, rim * m.uPixel));
`,
};
const F = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);

// ---------------------------------------------------------------- GLSL

const GLSL_COMMON = `
const vec3 PAPER = vec3(${WATERCOLOR_PAPER.map(F).join(', ')});
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p) { vec3 p3 = fract(p * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float lump(vec3 p) {
  vec3 i = floor(p) + 64.0; vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(1.0, 0.0);
  return mix(mix(mix(hash13(i), hash13(i + e.xyy), f.x), mix(hash13(i + e.yxy), hash13(i + e.xxy), f.x), f.y),
    mix(mix(hash13(i + e.yyx), hash13(i + e.xyx), f.x), mix(hash13(i + e.yxx), hash13(i + e.xxx), f.x), f.y), f.z);
}
float tooth(vec2 px) { return vnoise(px * 0.42) * 0.55 + vnoise(px * 0.95 + 7.0) * 0.45; }
// (The paper's own hills, a few millimeters across, as light from one side shows them.)
float relief(vec3 p) { return lump(vec3(p.x * 210.0 + p.y * 60.0, p.y * 330.0, p.z * 210.0)) * 0.65 + lump(p.yzx * 520.0 + 17.0) * 0.35; }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
// Pigment on the paper: how deep each color of light is taken by a wash that dries to \`c\`, so that half of it is a tint and twice of it a shade.
vec3 pigment(vec3 c, float depth) { return PAPER * exp(log(clamp(c / PAPER, vec3(0.012), vec3(1.0))) * max(depth, 0.0)); }
`;

const glslVertex = (held) => `varying vec3 vN; varying vec2 vUv; varying vec3 vView; varying vec3 vRest;${HELD_GLSL.varying(held)}
void main() {${HELD_GLSL.vertex(held)}
  vN = normalize(normalMatrix * normal);
  vUv = uv;
  vRest = ${held ? 'position' : 'color'};
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const glslWash = (held, own, whole) => `${own ? 'uniform sampler2D uPaint; uniform vec3 uBeard; uniform vec3 uMiddle; uniform vec4 uPatch; uniform vec4 uSize;\n' : ''}uniform vec3 uColor; uniform vec4 uTake; ${held ? '' : 'uniform vec2 uDeep; '}uniform float uHair; uniform float uWarm; uniform float uWhite; uniform float uBoil; uniform float uPixel;${HELD_GLSL.uniforms(held)}
varying vec3 vN; varying vec2 vUv; varying vec3 vView; varying vec3 vRest;${HELD_GLSL.varying(held)}
${GLSL_COMMON}
${own ? GLSL_PAINT : ''}void main() {
${HELD_GLSL.surface(held)}  vec2 px = gl_FragCoord.xy / uPixel;
  vec3 N = normalize(vN);${HELD_GLSL.facing(true)}
  float broad = lump(vRest * 8.5 + 3.0), fine = lump(vRest * 24.0 + 11.0), grit = lump(vRest * 70.0);
  float blotch = broad * 0.6 + fine * 0.28 + grit * 0.12;
  // Where one wash dried before the next ran into it: a thin line along the edge of a blotch, here and there.
  float dried = (1.0 - smoothstep(0.0, 0.035, abs(broad + fine * 0.25 - 0.66))) * smoothstep(0.45, 0.7, lump(vRest * 5.0 + 20.0));
  float facing = dot(N, normalize(-vView));
  float rim = facing / max(fwidth(facing), 1e-4) / uPixel;
  float edge = 1.0 - smoothstep(0.6, 3.2 + 2.6 * vnoise(px * 0.045 + uBoil * 3.0), rim);
  float turned = 1.0 - smoothstep(-0.55, 0.62, dot(N, normalize(vec3(-0.46, 0.62, 0.62))) + (fine - 0.5) * 0.5);
  float depth = ${held ? '0.92' : 'mix(uDeep.x, uDeep.y, vUv.y)'};
  depth *= 1.0 + uTake.x * 1.7 * (blotch - 0.5);
  // (A second wash over the first, that stops at an edge.)
  depth += uTake.x * 0.26 * smoothstep(0.52, 0.56, lump(vRest * 4.6 + vRest.yzx * 2.9 - vRest.zxy * 1.7 + 55.0) * 0.82 + fine * 0.18);
  depth += uTake.x * 0.22 * dried + uTake.y * edge + uTake.w * turned + uTake.z * (tooth(px) - 0.52);
  float hairs = lump(vec3(vRest.x * 190.0, vRest.y * 16.0, vRest.z * 190.0));
  depth *= mix(1.0, 0.45 + 1.15 * hairs, uHair);
  vec3 c = uColor${held ? ' * own.rgb' : ''};
  // (A skin wash is never one color: rust runs into it, and ochre.)
  c = mix(c, c * vec3(1.02, 0.80, 0.68), uWarm * smoothstep(0.46, 0.78, lump(vRest * 13.0 + 40.0)) * 0.8);
  c = mix(c, c * vec3(1.03, 1.08, 0.92), uWarm * smoothstep(0.5, 0.8, lump(vRest * 10.0 + 70.0)) * 0.6);
${held || whole ? '' : RAGGED.glsl(own)}${own ? `  vec3 color = PAPER * pow(${own === 'round' ? 'roundHead()' : 'patchOf()'}, vec3(${own === 'round' ? '1.0 + (depth - mix(uDeep.x, uDeep.y, vUv.y))' : 'depth'})) * uWhite;` : '  vec3 color = pigment(c, depth) * uWhite;'}
  color *= (1.0 + ${own ? '0.05' : '0.12'} * (tooth(px * 0.7 + 31.0) - tooth(px * 0.7 + vec2(31.9, 30.1))));${own || held ? '' : `
  float close = 1.0 - smoothstep(0.0012, 0.0045, length(fwidth(vRest)));
  color *= 1.0 + 0.42 * close * (relief(vRest) - relief(vRest + vec3(-0.0011, 0.0011, 0.0011)));`}
  gl_FragColor = vec4(OUTPUT_SRGB ? toSRGB(color) : color, ${held?.clear ? 'own.a' : '1.0'});
}`;

const GLSL_PAINT = `
// The paint as it is on the painting: uColor and uBeard are how his skin and beard are tinted from it.
vec3 paintAt(vec2 at) {
  vec3 q = texture(uPaint, at).rgb; vec3 t = q * q * 1.15;
  return clamp(t * mix(uBeard, uColor, smoothstep(0.10, 0.30, dot(t, vec3(0.3, 0.5, 0.2)))), vec3(0.004), vec3(1.15));
}
vec3 roundHead() { vec3 d = normalize(vRest - uMiddle); return paintAt(vec2(atan(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5)); }
// (More of his skin, laid round a limb: uv.x is how far round it, from in front to behind.)
vec3 patchOf() {
  vec2 q = vec2(vUv.x * 0.30 + 0.013 * sin(vRest.y * 23.0), vRest.y + 0.01 * sin(vRest.y * 31.0 + vUv.x * 4.0)) / uSize.xy;
  return paintAt(uPatch.xy + (abs(fract(q / 4.0) * 4.0 - 2.0) - 1.0) * uPatch.zw);
}
`;

const GLSL_STROKE = `uniform vec3 uColor; uniform float uDry; uniform float uStreak; uniform float uDepth; uniform float uWhite; uniform float uPixel;
varying vec3 vN; varying vec2 vUv; varying vec3 vView; varying vec3 vRest;
${GLSL_COMMON}
void main() {
  vec2 px = gl_FragCoord.xy / uPixel;
  float side = abs(vUv.y - 0.5) * 2.0;
  float seed = lump(vRest * 9.0) * 5.0;
  float bristle = vnoise(vec2(vUv.y * 9.0 + seed, vUv.x * 2.2 + seed * 3.0)) * 0.65 + vnoise(vec2(vUv.y * 21.0, vUv.x * 5.0 + seed)) * 0.35;
  // The paper is left bare between the brush's hairs, more as it runs dry, and first at its sides.
  float dry = uDry * smoothstep(0.25, 1.0, vUv.x) + 0.18 * uStreak * side;
  if (bristle * 0.7 + (1.0 - tooth(px)) * 0.3 < dry * 0.72 || side > 0.80 + 0.35 * bristle) discard;
  float depth = uDepth + uStreak * (bristle - 0.55) * 1.1 + 0.2 * (tooth(px) - 0.5);
  vec3 color = pigment(uColor, depth) * uWhite;
  gl_FragColor = vec4(OUTPUT_SRGB ? toSRGB(color) : color, 1.0);
}`;

// ---------------------------------------------------------------- WGSL (the framebuffer's y runs down: turned up, as in GLSL)

const WGSL_COMMON = `
const PAPER = vec3f(${WATERCOLOR_PAPER.map(F).join(', ')});
fn hash12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn hash13(p: vec3f) -> f32 { var p3 = fract(p * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2f(1.0, 0.0)), f.x), mix(hash12(i + vec2f(0.0, 1.0)), hash12(i + vec2f(1.0, 1.0)), f.x), f.y);
}
fn lump(p: vec3f) -> f32 {
  let i = floor(p) + 64.0; var f = fract(p); f = f * f * (3.0 - 2.0 * f); let e = vec2f(1.0, 0.0);
  return mix(mix(mix(hash13(i), hash13(i + e.xyy), f.x), mix(hash13(i + e.yxy), hash13(i + e.xxy), f.x), f.y),
    mix(mix(hash13(i + e.yyx), hash13(i + e.xyx), f.x), mix(hash13(i + e.yxx), hash13(i + e.xxx), f.x), f.y), f.z);
}
fn tooth(px: vec2f) -> f32 { return vnoise(px * 0.42) * 0.55 + vnoise(px * 0.95 + 7.0) * 0.45; }
fn relief(p: vec3f) -> f32 { return lump(vec3f(p.x * 210.0 + p.y * 60.0, p.y * 330.0, p.z * 210.0)) * 0.65 + lump(p.yzx * 520.0 + 17.0) * 0.35; }
fn toSRGB(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(0.0)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308)); }
fn pigment(c: vec3f, depth: f32) -> vec3f { return PAPER * exp(log(clamp(c / PAPER, vec3f(0.012), vec3f(1.0))) * max(depth, 0.0)); }
`;

const wgslVertex = (held) => `
struct Varyings { @builtin(position) position: vec4f, @location(0) vN: vec3f, @location(1) vUv: vec2f, @location(2) vView: vec3f${HELD_WGSL.varying(held)}, @location(4) vRest: vec3f };
@vertex fn vs(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f${held ? HELD_WGSL.input(held) : ', @location(3) color: vec3f'}) -> Varyings {
  var out: Varyings;${HELD_WGSL.vertex(held)}
  out.vN = normalize(object.normalMatrix * normal);
  out.vUv = uv;
  out.vRest = ${held ? 'position' : 'color'};
  let mv = object.modelViewMatrix * vec4f(position, 1.0);
  out.vView = mv.xyz;
  out.position = object.projectionMatrix * mv;
  return out;
}`;

const wgslWash = (held, own, whole) => `${WGSL_COMMON}${own ? WGSL_PAINT : ''}${wgslVertex(held)}
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let m = material;
${HELD_WGSL.surface(held)}  let px = vec2f(in.position.x, -in.position.y) / m.uPixel;
  var N = normalize(in.vN);${HELD_WGSL.facing(true)}
  let broad = lump(in.vRest * 8.5 + 3.0); let fine = lump(in.vRest * 24.0 + 11.0); let grit = lump(in.vRest * 70.0);
  let blotch = broad * 0.6 + fine * 0.28 + grit * 0.12;
  let dried = (1.0 - smoothstep(0.0, 0.035, abs(broad + fine * 0.25 - 0.66))) * smoothstep(0.45, 0.7, lump(in.vRest * 5.0 + 20.0));
  let facing = dot(N, normalize(-in.vView));
  let rim = facing / max(fwidth(facing), 1e-4) / m.uPixel;
  let edge = 1.0 - smoothstep(0.6, 3.2 + 2.6 * vnoise(px * 0.045 + m.uBoil * 3.0), rim);
  let turned = 1.0 - smoothstep(-0.55, 0.62, dot(N, normalize(vec3f(-0.46, 0.62, 0.62))) + (fine - 0.5) * 0.5);
  var depth = ${held ? '0.92' : 'mix(m.uDeep.x, m.uDeep.y, in.vUv.y)'};
  depth *= 1.0 + m.uTake.x * 1.7 * (blotch - 0.5);
  depth += m.uTake.x * 0.26 * smoothstep(0.52, 0.56, lump(in.vRest * 4.6 + in.vRest.yzx * 2.9 - in.vRest.zxy * 1.7 + 55.0) * 0.82 + fine * 0.18);
  depth += m.uTake.x * 0.22 * dried + m.uTake.y * edge + m.uTake.w * turned + m.uTake.z * (tooth(px) - 0.52);
  let hairs = lump(vec3f(in.vRest.x * 190.0, in.vRest.y * 16.0, in.vRest.z * 190.0));
  depth *= mix(1.0, 0.45 + 1.15 * hairs, m.uHair);
  var c = m.uColor${held ? ' * own.rgb' : ''};
  c = mix(c, c * vec3f(1.02, 0.80, 0.68), m.uWarm * smoothstep(0.46, 0.78, lump(in.vRest * 13.0 + 40.0)) * 0.8);
  c = mix(c, c * vec3f(1.03, 1.08, 0.92), m.uWarm * smoothstep(0.5, 0.8, lump(in.vRest * 10.0 + 70.0)) * 0.6);
${held || whole ? '' : RAGGED.wgsl(own)}${own ? `  var color = PAPER * pow(${own === 'round' ? 'roundHead(in.vRest)' : 'patchOf(in.vRest, in.vUv.x)'}, vec3f(${own === 'round' ? '1.0 + (depth - mix(m.uDeep.x, m.uDeep.y, in.vUv.y))' : 'depth'})) * m.uWhite;` : '  var color = pigment(c, depth) * m.uWhite;'}
  color *= (1.0 + ${own ? '0.05' : '0.12'} * (tooth(px * 0.7 + 31.0) - tooth(px * 0.7 + vec2f(31.9, 30.1))));${own || held ? '' : `
  let close = 1.0 - smoothstep(0.0012, 0.0045, length(fwidth(in.vRest)));
  color *= 1.0 + 0.42 * close * (relief(in.vRest) - relief(in.vRest + vec3f(-0.0011, 0.0011, 0.0011)));`}
  return vec4f(select(color, toSRGB(color), OUTPUT_SRGB), ${held?.clear ? 'own.a' : '1.0'});
}`;

const WGSL_PAINT = `
fn paintAt(at: vec2f) -> vec3f {
  let q = textureSampleLevel(dataTex, dataSamp, at, 0.0).rgb; let t = q * q * 1.15;
  return clamp(t * mix(material.uBeard, material.uColor, smoothstep(0.10, 0.30, dot(t, vec3f(0.3, 0.5, 0.2)))), vec3f(0.004), vec3f(1.15));
}
fn roundHead(rest: vec3f) -> vec3f { let d = normalize(rest - material.uMiddle); return paintAt(vec2f(atan2(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5)); }
fn patchOf(rest: vec3f, round: f32) -> vec3f {
  let q = vec2f(round * 0.30 + 0.013 * sin(rest.y * 23.0), rest.y + 0.01 * sin(rest.y * 31.0 + round * 4.0)) / material.uSize.xy;
  return paintAt(material.uPatch.xy + (abs(fract(q / 4.0) * 4.0 - 2.0) - 1.0) * material.uPatch.zw);
}
`;

const WGSL_STROKE = `${WGSL_COMMON}${wgslVertex(null)}
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let m = material;
  let px = vec2f(in.position.x, -in.position.y) / m.uPixel;
  let side = abs(in.vUv.y - 0.5) * 2.0;
  let seed = lump(in.vRest * 9.0) * 5.0;
  let bristle = vnoise(vec2f(in.vUv.y * 9.0 + seed, in.vUv.x * 2.2 + seed * 3.0)) * 0.65 + vnoise(vec2f(in.vUv.y * 21.0, in.vUv.x * 5.0 + seed)) * 0.35;
  let dry = m.uDry * smoothstep(0.25, 1.0, in.vUv.x) + 0.18 * m.uStreak * side;
  if (bristle * 0.7 + (1.0 - tooth(px)) * 0.3 < dry * 0.72 || side > 0.80 + 0.35 * bristle) { discard; }
  let depth = m.uDepth + m.uStreak * (bristle - 0.55) * 1.1 + 0.2 * (tooth(px) - 0.5);
  let color = pigment(m.uColor, depth) * m.uWhite;
  return vec4f(select(color, toSRGB(color), OUTPUT_SRGB), 1.0);
}`;

// ---------------------------------------------------------------- the materials

/** How thick the pen's line round him is (meters); finer round his hands, whose fingers it would fill, and what he holds. */
const LINE = 0.0044, FINE = 0.0030;

/** data.js's PAINT as a texture. */
function paintTexture(GFX, { width: W, height: H, light, red, blue }) {
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)), Y = bytes(light), R = bytes(red), B = bytes(blue), out = new Uint8Array(W * H * 4);
  const h = H / 2, w = W / 2;
  // (Its color is half the size: taken between the four about each cell, round behind him at the sides.)
  const between = (c, x, y) => {
    const u = (x - 0.5) / 2, v = Math.min(h - 1, Math.max(0, (y - 0.5) / 2)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = Math.min(h - 1, j + 1);
    const a = (i + w) % w, b = (i + 1) % w;
    return ((c[j * w + a] * (1 - f) + c[j * w + b] * f) * (1 - g) + (c[k * w + a] * (1 - f) + c[k * w + b] * f) * g - 128) / 127 * 255;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, r = Y[i] + between(R, x, y), b = Y[i] + between(B, x, y), g = (Y[i] - 0.25 * (r + b)) / 0.5;
    out.set([r, g, b].map((q) => Math.min(255, Math.max(0, Math.round(q)))), i * 4);
    out[i * 4 + 3] = 255;
  }
  const t = new GFX.DataTexture(out, W, H);
  t.wrapS = GFX.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** The painter's way of drawing a figure (drawn.js), his colors `colors`, his head's own paint `paint` (data.js's PAINT); `plain` is what colors that is in. */
export function watercolor(GFX, colors, paint, plain) {
  const all = [], state = { boil: 0, pixelRatio: 1 }, tints = {};
  const tint = (key) => (tints[key] ??= new GFX.Color(colors[key]));
  const make = (title, uniforms, glsl, wgsl, more = {}) => {
    const m = new GFX.ShaderMaterial({ name: `watercolor ${title}`, uniforms: { ...uniforms, uBoil: { value: state.boil }, uPixel: { value: state.pixelRatio } }, glsl, wgsl, ...more });
    m.atRest = more.vertexColors === true; // (print.js: his `color` is a place, not a dye.)
    all.push(m);
    return m;
  };
  const picture = paintTexture(GFX, paint), was = Object.fromEntries(['skin', 'beard'].map((k) => [k, new GFX.Color(plain[k])])), tinted = { skin: new GFX.Color(), beard: new GFX.Color() };
  const retint = () => { for (const k of ['skin', 'beard']) { const c = tint(k); tinted[k].setRGB(c.r / was[k].r, c.g / was[k].g, c.b / was[k].b); } };
  retint();
  const wash = (title, color, { blotch, edge, tooth, shade, hair = 0, warm = 0, white = 1, thin = 0.42, thick = 1.55, whole = false }, held = null, own = null) => {
    const uniforms = { uColor: { value: color }, uTake: { value: new GFX.Vector4(blotch, edge, tooth, shade) }, uHair: { value: hair }, uWarm: { value: warm }, uWhite: { value: white }, uDeep: { value: new GFX.Vector2(thin, thick) }, ...(own ? { uPaint: { value: picture }, uBeard: { value: tinted.beard }, uMiddle: { value: new GFX.Vector3(...paint.middle) }, uPatch: { value: new GFX.Vector4(...paint.patch.slice(0, 4)) }, uSize: { value: new GFX.Vector4(...paint.patch.slice(4), 0, 0) } } : {}), ...(held ? heldUniforms(GFX, held) : {}) };
    return make(title, uniforms, { vertex: glslVertex(held), fragment: glslWash(held, own, whole) }, wgslWash(held, own, whole), held ? {} : { vertexColors: true, side: GFX.DoubleSide });
  };
  const pen = outline(GFX, { color: tint('ink'), width: LINE, masked: true, worn: true }), about = outline(GFX, { color: tint('ink'), width: FINE });
  const lines = [[pen, LINE], [about, FINE]], nib = stroke(GFX, { color: tint('ink') });
  const surfaces = {}, others = new WeakMap();

  /** `material`, one of what he holds, painted: its own color, map and tint in a wash. */
  function sketch(material) {
    const kind = kindOf(material), was = others.get(material);
    if (was?.kind === kind.name) { flatColor(was.color, material); return lay(was.m, material); }
    if (was) all.splice(all.indexOf(was.m), 1);
    const color = flatColor(new GFX.Color(1, 1, 1), material), m = wash(`for ${material.name || material.type}`, color, { blotch: 0.55, edge: 0.45, tooth: 0.40, shade: 0.55 }, kind);
    others.set(material, { kind: kind.name, m, color });
    return lay(m, material);
  }

  return {
    rest: true,
    surface({ material: key }) {
      if (surfaces[key]) return surfaces[key];
      if (WASHES[key]) return (surfaces[key] = wash(key, OWN[key] ? tinted.skin : tint(WASH_COLOR[key] ?? key), WASHES[key], null, OWN[key]));
      const { dry, streak, depth = 1, white = 1 } = STROKES[key];
      return (surfaces[key] = make(`${key} strokes`, { uColor: { value: tint(STROKE_COLOR[key]) }, uDry: { value: dry }, uStreak: { value: streak }, uDepth: { value: depth }, uWhite: { value: white } }, { vertex: glslVertex(null), fragment: GLSL_STROKE }, WGSL_STROKE, { vertexColors: true, side: GFX.DoubleSide }));
    },
    line: ({ material: key }) => (!WASHES[key] || OWN[key] ? null : pen),
    stroke: ({ material: key }) => (key === 'ink' ? nib : null),
    held: { sketch, heldLine: () => about },
    set({ color = null, boil = state.boil, pixelRatio = state.pixelRatio, ink = null }) {
      if (ink !== null) for (const [m, width] of lines) m.uniforms.uWidth.value = width * ink;
      if (color) { tint(color[0]).set(color[1]); retint(); }
      Object.assign(state, { boil, pixelRatio });
      for (const m of all) { m.uniforms.uBoil.value = boil % 97; m.uniforms.uPixel.value = pixelRatio; }
    },
  };
}
