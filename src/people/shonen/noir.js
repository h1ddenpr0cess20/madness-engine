/**
 * The shonen figures drawn as the darker anime films are, live: the look of the drawing the male Angst (shonen/angst_male.js) is made from.
 *
 * Everything is let down into the dark: colors muted and a little green, black cloth and hair next to nothing, one lamp off to his right.
 * What it lights is one flat tone and what it does not another, split by a hard edge. On a face that edge is not where the skin turns
 * from the lamp but where it was drawn: down the ridge of the nose, under the eye, round the chin. It is traced off the drawing
 * (noir-face.js, made by scripts/shonen/shade.py), and moved as the head turns: out over the face as it comes round to the lamp, in off
 * it as it goes away. The eyes stay in the shade of the brow. The hair is black, with its strands in it where the lamp catches them,
 * combed from the crown. The ink is thin, and there is grain over all of it.
 *
 *     const look = noirMaterials(GFX, mats);      // mats: the figure's cel materials (whose colors it is drawn in)
 *     mesh.material = look.surface('gi');           // look.lines('skin') is a line's two passes
 *     look.set({ boil, pixelRatio, frame, head, at });   // frame: face.js's headFrame, head: the head's bone as it is posed (3×4), at: between its eyes
 *     look.set({ combed: true });                   // the hair is the drawing's own, and lit where that is
 *
 * What it draws needs its place at rest in its geometry's `color`.
 */
import { baseSurface } from './customize.js';
import { HELD_GLSL, HELD_WGSL, heldUniforms, kindOf, lay } from './held.js';
import { FACE_LIGHT, HAIR_LIGHT, NECK_LIGHT } from './noir-face.js';

/** The lamp, in the view's own axes, and where round the head it was in the drawing (radians from straight ahead, toward his right). */
const LAMP = [-0.80, 0.18, 0.57], DRAWN = 0.838;
// Everything's color as it is let down; and how much of it is left in the shade, and under the chin.
const GRADE = [0.65, 0.645, 0.56], SKIN = [0.263, 0.235, 0.204], CLOTH = [0.40, 0.43, 0.42], HAIR = [0.34, 0.40, 0.36];
/** The color of the ink, and of what is behind him (linear). */
const INK = [0.0011, 0.0018, 0.0012];
export const NOIR_PAPER = Object.freeze([0.0028, 0.0046, 0.0032]);

// How each surface is drawn: 0 cloth, 1 skin (the face by the drawing's own light), 2 hair, 3 an eye, 4 a line on the skin, 5 metal, 6 something burning.
const CLOTHS = 0, FLESH = 1, STRANDS = 2, EYE = 3, STROKE = 4, METAL = 5, GLOW = 6;
const KIND = Object.freeze({ skin: FLESH, tongue: FLESH, light: FLESH, hair: STRANDS, roots: STRANDS, glint: STRANDS, eye: EYE, umber: STROKE, ink: STROKE, steel: METAL, gold: METAL, jewelry: METAL, bead: METAL, tattoo: STROKE, tattooColor: STROKE, ember: GLOW });

const v3 = (a, f = '') => `vec3${f}(${a.map((v) => v.toFixed(4)).join(', ')})`;

// ———————————————————————————————————————————————— GLSL

const GLSL_NOISE = `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}`;
// (The grain of the film, and the weave of what it was painted on.)
const GLSL_PAGE = `
vec4 page(vec3 c, vec2 px, float boil) {
  float g = hash12(floor(px) + boil * 17.0) - 0.5, h = vnoise(px * 0.55 + boil * 5.3) - 0.5, w = sin(px.x * 1.9) * sin(px.y * 1.9);
  c = max(c * (1.0 + 0.17 * g + 0.15 * h + 0.04 * w) + 0.0010 * (g + h), 0.0);
  return vec4(OUTPUT_SRGB ? mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)) : c, 1.0);
}
vec3 let_down(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 0.96) * ${v3(GRADE)}; l *= 0.62;
  return c * (l / (l + 0.0065)) * mix(vec3(0.90, 1.06, 0.94), vec3(1.0), smoothstep(0.02, 0.12, l));
}`;

const glslVertex = (held) => `varying vec3 vN; varying vec2 vUv; varying vec3 vView; varying vec3 vRest; varying vec3 vHead; varying vec3 vX; varying vec3 vY; varying vec3 vZ;${HELD_GLSL.varying(held)}
uniform vec3 uHeadX; uniform vec3 uHeadY; uniform vec3 uHeadZ; uniform vec3 uHeadAt; uniform vec4 uFrame;
void main() {${HELD_GLSL.vertex(held)}
  vN = normalize(normalMatrix * normal);
  vX = normalize(normalMatrix * uHeadX); vY = normalize(normalMatrix * uHeadY); vZ = normalize(normalMatrix * uHeadZ);
  vHead = vec3(dot(position - uHeadAt, uHeadX), dot(position - uHeadAt, uHeadY), dot(position - uHeadAt, uHeadZ)) / uFrame.x;
  vRest = ${held ? 'vec3(0.0)' : 'color'};
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

function glslFragment(kind, held = null) {
  const face = kind === FLESH && !held;
  return `uniform vec3 uColor; uniform vec3 uShade; uniform float uBoil; uniform float uPixel; uniform vec4 uFrame; uniform float uCombed;
${kind === EYE || face || kind === STRANDS ? 'uniform sampler2D uData;' : ''}${HELD_GLSL.uniforms(held)}
varying vec3 vN; varying vec2 vUv; varying vec3 vView; varying vec3 vRest; varying vec3 vHead; varying vec3 vX; varying vec3 vY; varying vec3 vZ;${HELD_GLSL.varying(held)}
${GLSL_NOISE}${GLSL_PAGE}
// A line drawn from \`a\` to \`b\`, thin at either end (all in the drawing's pixels).
float scratch(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0), w = 1.1 * sqrt(max(4.0 * t * (1.0 - t), 0.0)); return 1.0 - smoothstep(w - 0.6, w + 0.4, length(p - a - d * t)); }
void main() {
${HELD_GLSL.surface(held)}  vec2 px = gl_FragCoord.xy / uPixel;
  vec3 N = normalize(vN);${HELD_GLSL.facing(held)}
  const vec3 LAMP = normalize(${v3(LAMP)});
  float ndl = dot(N, LAMP);
  vec3 base = let_down(uColor${held ? ' * own.rgb' : ''});
  vec3 c = base;
${kind === CLOTHS ? `  float lit = smoothstep(-0.012, 0.012, ndl - 0.16);
  c = mix(base * uShade, base, lit);` : ''}${kind === FLESH ? `  float lit = ndl - 0.14, soft = 0.012;
${face ? `  // On the head's own scale and from the height of its eyes, the lamp by how far round to his right it is.
  vec3 p = vec3(vRest.x, vRest.yz - uFrame.yz) / uFrame.x;
  vec3 L = vec3(dot(LAMP, vX), dot(LAMP, vY), dot(LAMP, vZ));
  float az = atan(-L.x, L.z), side = az < 0.0 ? -1.0 : 1.0;
  float front = smoothstep(-0.076, -0.034, p.z) * smoothstep(-0.1215, -0.1185, p.y) * (1.0 - step(p.y, -0.096) * step(p.z, -0.018)) * (1.0 - smoothstep(0.095, 0.115, p.y));
  vec2 at = (vec2(p.x * side, p.y) - ${`vec2(${FACE_LIGHT.box[0].toFixed(4)}, ${FACE_LIGHT.box[1].toFixed(4)})`}) / ${`vec2(${(FACE_LIGHT.box[2] - FACE_LIGHT.box[0]).toFixed(4)}, ${(FACE_LIGHT.box[3] - FACE_LIGHT.box[1]).toFixed(4)})`};
  float drawn = (texture(uData, at).r * 255.0 - 128.0) / 127.0 * ${FACE_LIGHT.reach.toFixed(4)} + (${DRAWN.toFixed(4)} - abs(az)) * 0.085;
  // (The head is between the lamp and the ear on its other side.)
  if (p.x * L.x < 0.0 && abs(p.x) > 0.070 && p.y > -0.085) { lit = -1.0; }
  // (Past the temple the light is his head's own: the one runs into the other, so there is no edge between them.)
  lit = mix(clamp(lit * 0.03, -0.02, 0.02), drawn, front); soft = mix(0.0004, 0.0007, front);
  // The neck: his chin's shadow on it, which goes with his head, and the cords of it.
  float inked = 0.0, deep = 0.0;
  if (front < 0.5 && p.y < -0.020 && p.y > -0.290 && abs(p.x) < 0.095) {
    vec3 q = vec3(vHead.x * side, vHead.y + ${(HAIR_LIGHT.below).toFixed(5)}, vHead.z + 0.0654);
    vec2 px2 = vec2(${(HAIR_LIGHT.at[0]).toFixed(5)} + ${(HAIR_LIGHT.scale).toFixed(5)} * dot(q, ${v3(HAIR_LIGHT.turn[0])}), ${(HAIR_LIGHT.at[1]).toFixed(5)} - ${(HAIR_LIGHT.scale).toFixed(5)} * dot(q, ${v3(HAIR_LIGHT.turn[1])}));
    vec2 on = (px2 - vec2(${(NECK_LIGHT.box[0]).toFixed(5)}, ${(NECK_LIGHT.box[1]).toFixed(5)})) / vec2(${(NECK_LIGHT.box[2] - NECK_LIGHT.box[0]).toFixed(5)}, ${(NECK_LIGHT.box[3] - NECK_LIGHT.box[1]).toFixed(5)});
    float own = 1.0 - smoothstep(-0.060, -0.020, p.y);
    lit = mix(lit, ((texture(uData, on).g * 255.0 - 128.0) / 127.0 * ${(NECK_LIGHT.reach).toFixed(5)} + (${DRAWN.toFixed(4)} - abs(az)) * 40.0) / 800.0, own); soft = mix(soft, 0.0009, own);
    deep = own * smoothstep(-0.7, 0.7, (texture(uData, on).b * 255.0 - 128.0) / 127.0 * ${(NECK_LIGHT.reach).toFixed(5)});
    if (q.z > -0.02) { inked = min(1.0, scratch(px2, vec2(371.0, 640.0), vec2(404.0, 715.0)) + scratch(px2, vec2(533.0, 650.0), vec2(506.0, 711.0)) + scratch(px2, vec2(432.0, 668.0), vec2(447.0, 684.0)) + scratch(px2, vec2(591.0, 520.0), vec2(589.0, 592.0))); }
  }
` : ''}  c = mix(base * uShade${face ? ' * (1.0 - 0.5 * deep)' : ''}, base, smoothstep(-soft, soft, lit));${face ? '\n  c *= 1.0 - 0.8 * inked;' : ''}` : ''}${kind === STRANDS ? `  // Combed from the crown: fine lines running out from it all round, thicker and thinner.
  vec3 p = vec3(vRest.x, vRest.yz - uFrame.yz) / uFrame.x - vec3(0.017, 0.0, -0.080);
  float a = atan(p.x, p.z), down = p.y * 9.0;
  float fine = vnoise(vec2(a * 62.0 + down * 0.5, down * 0.7)), broad = vnoise(vec2(a * 17.0, down * 0.35 + 9.0));
  // (Hard-edged, as it is painted: the locks part it into points.)
  float lit = smoothstep(0.30, 0.36, ndl * 0.85 - 0.6 * (1.0 - smoothstep(-0.05, 0.02, p.y)) + (broad - 0.5) * 0.75 + (fine - 0.5) * 0.12);
  // The male Angst's own is lit where the drawing's is, laid on it from where it was drawn.
  vec3 q = vec3(vRest.x, vRest.yz - uFrame.yz) / uFrame.x + vec3(0.0, ${HAIR_LIGHT.below.toFixed(5)}, 0.0654), e = vec3(dot(q, ${v3(HAIR_LIGHT.turn[0])}), dot(q, ${v3(HAIR_LIGHT.turn[1])}), dot(q, ${v3(HAIR_LIGHT.turn[2])}));
  vec2 at = (vec2(${HAIR_LIGHT.at[0].toFixed(5)} + ${HAIR_LIGHT.scale.toFixed(5)} * e.x, ${HAIR_LIGHT.at[1].toFixed(5)} - ${HAIR_LIGHT.scale.toFixed(5)} * e.y) - vec2(${HAIR_LIGHT.box[0].toFixed(5)}, ${HAIR_LIGHT.box[1].toFixed(5)})) / vec2(${(HAIR_LIGHT.box[2] - HAIR_LIGHT.box[0]).toFixed(5)}, ${(HAIR_LIGHT.box[3] - HAIR_LIGHT.box[1]).toFixed(5)});
  float az = atan(-dot(LAMP, vX), dot(LAMP, vZ));
  if (uCombed > 0.5 && e.z > -0.035 && az > 0.0) {
    float d = (texture(uData, at).r * 255.0 - 128.0) / 127.0 * ${HAIR_LIGHT.reach.toFixed(5)} + min((${DRAWN.toFixed(5)} - az) * 12.0, 2.0);
    lit = at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0 ? smoothstep(-0.6, 0.6, d) : 0.0;
  }
  float strands = 0.80 + 0.40 * smoothstep(0.2, 0.8, fine);
  c = mix(base * uShade * (0.75 + 0.75 * fine * smoothstep(-0.4, 0.8, ndl)), base * 2.0 * strands, lit) + vec3(0.0002, 0.0007, 0.0003);` : ''}${kind === EYE ? `  vec3 t = texture(uData, vUv).rgb;
  c = let_down(t * uColor) * uShade;` : ''}${kind === STROKE ? `  c = uColor * uShade;` : ''}${kind === METAL ? `  float glint = dot(N, normalize(LAMP + vec3(0.25, 0.35, 0.9)));
  c = mix(base * 0.16, base * 0.75, smoothstep(0.30, 0.34, glint)) + vec3(0.55, 0.60, 0.60) * smoothstep(0.93, 0.95, glint);` : ''}${kind === GLOW ? `  c = uColor * (0.55 + 0.25 * vnoise(px * 0.3 + uBoil));` : ''}
  gl_FragColor = page(c, px, uBoil);${held?.clear ? '\n  gl_FragColor.a = own.a;' : ''}
}`;
}

const GLSL_LINE_VERTEX = `uniform float uWobble; uniform float uBoil;
${GLSL_NOISE}
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec2 b = vec2(uBoil * 3.1, uBoil * 1.7);
  gl_Position.xy += (vec2(vnoise(position.xy * 14.0 + b), vnoise(position.zy * 14.0 + b + 5.0)) - 0.5) * uWobble * gl_Position.w;
}`;
const GLSL_LINE_FRAGMENT = `uniform float uBoil; uniform float uPixel; uniform float uWobble;
${GLSL_NOISE}${GLSL_PAGE}
void main() { gl_FragColor = page(${v3(INK)}, gl_FragCoord.xy / uPixel, uBoil); }`;

// ———————————————————————————————————————————————— WGSL (its framebuffer's y runs down: turned up, as the other drawings' is)

const WGSL_COMMON = `
fn hash12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2f(1.0, 0.0)), f.x), mix(hash12(i + vec2f(0.0, 1.0)), hash12(i + vec2f(1.0, 1.0)), f.x), f.y);
}
fn page(ink: vec3f, px: vec2f, boil: f32) -> vec4f {
  let g = hash12(floor(px) + boil * 17.0) - 0.5; let h = vnoise(px * 0.55 + boil * 5.3) - 0.5; let w = sin(px.x * 1.9) * sin(px.y * 1.9);
  let c = max(ink * (1.0 + 0.17 * g + 0.15 * h + 0.04 * w) + 0.0010 * (g + h), vec3f(0.0));
  return vec4f(select(c, mix(c * 12.92, 1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, step(vec3f(0.0031308), c)), OUTPUT_SRGB), 1.0);
}
fn scratch(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let d = b - a; let t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); let w = 1.1 * sqrt(max(4.0 * t * (1.0 - t), 0.0));
  return 1.0 - smoothstep(w - 0.6, w + 0.4, length(p - a - d * t));
}
fn let_down(color: vec3f) -> vec3f {
  var l = dot(color, vec3f(0.2126, 0.7152, 0.0722));
  let c = mix(vec3f(l), color, 0.96) * ${v3(GRADE, 'f')}; l *= 0.62;
  return c * (l / (l + 0.0065)) * mix(vec3f(0.90, 1.06, 0.94), vec3f(1.0), smoothstep(0.02, 0.12, l));
}`;

function wgslSurface(kind, held = null) {
  const face = kind === FLESH && !held;
  return `${WGSL_COMMON}
struct Varyings { @builtin(position) position: vec4f, @location(0) vN: vec3f, @location(1) vUv: vec2f, @location(2) vView: vec3f${HELD_WGSL.varying(held)}, @location(4) vRest: vec3f, @location(5) vX: vec3f, @location(6) vY: vec3f, @location(7) vZ: vec3f, @location(8) vHead: vec3f };
@vertex fn vs(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f${held ? HELD_WGSL.input(held) : ', @location(3) color: vec3f'}) -> Varyings {
  var out: Varyings;${HELD_WGSL.vertex(held)}
  out.vN = normalize(object.normalMatrix * normal);
  out.vX = normalize(object.normalMatrix * material.uHeadX); out.vY = normalize(object.normalMatrix * material.uHeadY); out.vZ = normalize(object.normalMatrix * material.uHeadZ);
  let from_eyes = position - material.uHeadAt;
  out.vHead = vec3f(dot(from_eyes, material.uHeadX), dot(from_eyes, material.uHeadY), dot(from_eyes, material.uHeadZ)) / material.uFrame.x;
  out.vRest = ${held ? 'vec3f(0.0)' : 'color'};
  out.vUv = uv;
  let mv = object.modelViewMatrix * vec4f(position, 1.0);
  out.vView = mv.xyz;
  out.position = object.projectionMatrix * mv;
  return out;
}
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let m = material;
${HELD_WGSL.surface(held)}  let px = vec2f(in.position.x, -in.position.y) / m.uPixel;
  ${held ? 'var' : 'let'} N = normalize(in.vN);${HELD_WGSL.facing(held)}
  let LAMP = normalize(${v3(LAMP, 'f')});
  let ndl = dot(N, LAMP);
  let base = let_down(m.uColor${held ? ' * own.rgb' : ''});
  var c = base;
${kind === CLOTHS ? `  c = mix(base * m.uShade, base, smoothstep(-0.012, 0.012, ndl - 0.16));` : ''}${kind === FLESH ? `  var lit = ndl - 0.14; var soft = 0.012;
${face ? `  let p = vec3f(in.vRest.x, in.vRest.y - m.uFrame.y, in.vRest.z - m.uFrame.z) / m.uFrame.x;
  let L = vec3f(dot(LAMP, in.vX), dot(LAMP, in.vY), dot(LAMP, in.vZ));
  let az = atan2(-L.x, L.z); let side = select(1.0, -1.0, az < 0.0);
  let front = smoothstep(-0.076, -0.034, p.z) * smoothstep(-0.1215, -0.1185, p.y) * (1.0 - step(p.y, -0.096) * step(p.z, -0.018)) * (1.0 - smoothstep(0.095, 0.115, p.y));
  let at = (vec2f(p.x * side, p.y) - ${`vec2f(${FACE_LIGHT.box[0].toFixed(4)}, ${FACE_LIGHT.box[1].toFixed(4)})`}) / ${`vec2f(${(FACE_LIGHT.box[2] - FACE_LIGHT.box[0]).toFixed(4)}, ${(FACE_LIGHT.box[3] - FACE_LIGHT.box[1]).toFixed(4)})`};
  let drawn = (textureSampleLevel(dataTex, dataSamp, at, 0.0).r * 255.0 - 128.0) / 127.0 * ${FACE_LIGHT.reach.toFixed(4)} + (${DRAWN.toFixed(4)} - abs(az)) * 0.085;
  // (The head is between the lamp and the ear on its other side.)
  if (p.x * L.x < 0.0 && abs(p.x) > 0.070 && p.y > -0.085) { lit = -1.0; }
  // (Past the temple the light is his head's own: the one runs into the other, so there is no edge between them.)
  lit = mix(clamp(lit * 0.03, -0.02, 0.02), drawn, front); soft = mix(0.0004, 0.0007, front);
  // The neck: his chin's shadow on it, which goes with his head, and the cords of it.
  var inked = 0.0; var deep = 0.0;
  if (front < 0.5 && p.y < -0.020 && p.y > -0.290 && abs(p.x) < 0.095) {
    let q = vec3f(in.vHead.x * side, in.vHead.y + ${(HAIR_LIGHT.below).toFixed(5)}, in.vHead.z + 0.0654);
    let px2 = vec2f(${(HAIR_LIGHT.at[0]).toFixed(5)} + ${(HAIR_LIGHT.scale).toFixed(5)} * dot(q, ${v3(HAIR_LIGHT.turn[0], 'f')}), ${(HAIR_LIGHT.at[1]).toFixed(5)} - ${(HAIR_LIGHT.scale).toFixed(5)} * dot(q, ${v3(HAIR_LIGHT.turn[1], 'f')}));
    let on = (px2 - vec2f(${(NECK_LIGHT.box[0]).toFixed(5)}, ${(NECK_LIGHT.box[1]).toFixed(5)})) / vec2f(${(NECK_LIGHT.box[2] - NECK_LIGHT.box[0]).toFixed(5)}, ${(NECK_LIGHT.box[3] - NECK_LIGHT.box[1]).toFixed(5)});
    let own = 1.0 - smoothstep(-0.060, -0.020, p.y);
    lit = mix(lit, ((textureSampleLevel(dataTex, dataSamp, on, 0.0).g * 255.0 - 128.0) / 127.0 * ${(NECK_LIGHT.reach).toFixed(5)} + (${DRAWN.toFixed(4)} - abs(az)) * 40.0) / 800.0, own); soft = mix(soft, 0.0009, own);
    deep = own * smoothstep(-0.7, 0.7, (textureSampleLevel(dataTex, dataSamp, on, 0.0).b * 255.0 - 128.0) / 127.0 * ${(NECK_LIGHT.reach).toFixed(5)});
    if (q.z > -0.02) { inked = min(1.0, scratch(px2, vec2f(371.0, 640.0), vec2f(404.0, 715.0)) + scratch(px2, vec2f(533.0, 650.0), vec2f(506.0, 711.0)) + scratch(px2, vec2f(432.0, 668.0), vec2f(447.0, 684.0)) + scratch(px2, vec2f(591.0, 520.0), vec2f(589.0, 592.0))); }
  }
` : ''}  c = mix(base * m.uShade${face ? ' * (1.0 - 0.5 * deep)' : ''}, base, smoothstep(-soft, soft, lit));${face ? '\n  c *= 1.0 - 0.8 * inked;' : ''}` : ''}${kind === STRANDS ? `  let p = vec3f(in.vRest.x, in.vRest.y - m.uFrame.y, in.vRest.z - m.uFrame.z) / m.uFrame.x - vec3f(0.017, 0.0, -0.080);
  let a = atan2(p.x, p.z); let down = p.y * 9.0;
  let fine = vnoise(vec2f(a * 62.0 + down * 0.5, down * 0.7)); let broad = vnoise(vec2f(a * 17.0, down * 0.35 + 9.0));
  // (Hard-edged, as it is painted: the locks part it into points.)
  var lit = smoothstep(0.30, 0.36, ndl * 0.85 - 0.6 * (1.0 - smoothstep(-0.05, 0.02, p.y)) + (broad - 0.5) * 0.75 + (fine - 0.5) * 0.12);
  // The male Angst's own is lit where the drawing's is, laid on it from where it was drawn.
  let q = vec3f(in.vRest.x, in.vRest.y - m.uFrame.y, in.vRest.z - m.uFrame.z) / m.uFrame.x + vec3f(0.0, ${HAIR_LIGHT.below.toFixed(5)}, 0.0654); let e = vec3f(dot(q, ${v3(HAIR_LIGHT.turn[0], 'f')}), dot(q, ${v3(HAIR_LIGHT.turn[1], 'f')}), dot(q, ${v3(HAIR_LIGHT.turn[2], 'f')}));
  let at = (vec2f(${HAIR_LIGHT.at[0].toFixed(5)} + ${HAIR_LIGHT.scale.toFixed(5)} * e.x, ${HAIR_LIGHT.at[1].toFixed(5)} - ${HAIR_LIGHT.scale.toFixed(5)} * e.y) - vec2f(${HAIR_LIGHT.box[0].toFixed(5)}, ${HAIR_LIGHT.box[1].toFixed(5)})) / vec2f(${(HAIR_LIGHT.box[2] - HAIR_LIGHT.box[0]).toFixed(5)}, ${(HAIR_LIGHT.box[3] - HAIR_LIGHT.box[1]).toFixed(5)});
  let az = atan2(-dot(LAMP, in.vX), dot(LAMP, in.vZ));
  if (m.uCombed > 0.5 && e.z > -0.035 && az > 0.0) {
    let d = (textureSampleLevel(dataTex, dataSamp, at, 0.0).r * 255.0 - 128.0) / 127.0 * ${HAIR_LIGHT.reach.toFixed(5)} + min((${DRAWN.toFixed(5)} - az) * 12.0, 2.0);
    lit = select(0.0, smoothstep(-0.6, 0.6, d), at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0);
  }
  let strands = 0.80 + 0.40 * smoothstep(0.2, 0.8, fine);
  c = mix(base * m.uShade * (0.75 + 0.75 * fine * smoothstep(-0.4, 0.8, ndl)), base * 2.0 * strands, lit) + vec3f(0.0002, 0.0007, 0.0003);` : ''}${kind === EYE ? `  let t = textureSampleLevel(dataTex, dataSamp, in.vUv, 0.0).rgb;
  c = let_down(t * m.uColor) * m.uShade;` : ''}${kind === STROKE ? `  c = m.uColor * m.uShade;` : ''}${kind === METAL ? `  let glint = dot(N, normalize(LAMP + vec3f(0.25, 0.35, 0.9)));
  c = mix(base * 0.16, base * 0.75, smoothstep(0.30, 0.34, glint)) + vec3f(0.55, 0.60, 0.60) * smoothstep(0.93, 0.95, glint);` : ''}${kind === GLOW ? `  c = m.uColor * (0.55 + 0.25 * vnoise(px * 0.3 + m.uBoil));` : ''}
  return ${held?.clear ? 'vec4f(page(c, px, m.uBoil).rgb, own.a)' : 'page(c, px, m.uBoil)'};
}`;
}

const WGSL_LINE = `${WGSL_COMMON}
@vertex fn vs(@location(0) position: vec3f) -> @builtin(position) vec4f {
  let p = object.projectionMatrix * object.modelViewMatrix * vec4f(position, 1.0);
  let b = vec2f(material.uBoil * 3.1, material.uBoil * 1.7);
  let j = vec2f(vnoise(position.xy * 14.0 + b), vnoise(position.zy * 14.0 + b + 5.0)) - 0.5;
  return vec4f(p.xy + j * material.uWobble * p.w, p.z, p.w);
}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f { return page(${v3(INK, 'f')}, vec2f(at.x, -at.y) / material.uPixel, material.uBoil); }`;

// ———————————————————————————————————————————————— the materials

/** A traced light (noir-face.js's), as a map: how far inside its edge each point is (red; and in green and blue, by the data of a `second` and a `third` of the same size). */
export function lightTexels({ data: packed, size: [width, height] }, second = null, third = null) {
  const s = atob(packed), [g, b] = [second, third].map((l) => (l ? atob(l) : s)), data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) { data.set([s, g, b].map((c) => c.charCodeAt(i)), i * 4); data[i * 4 + 3] = 255; }
  return { data, width, height };
}

/**
 * The materials of the noir drawing for a figure whose cel materials are `mats` (keyed by surface, as shonen.js makes them), with the
 * pencil's interface (pencil.js): `surface(key)`, `lines(key)`, `sketch(material)` for what the figure holds, and `set({ boil, pixelRatio, frame, head })`.
 */
export function noirMaterials(GFX, mats) {
  const all = [], state = { boil: 0, pixelRatio: 1 };
  const [onFace, onHair] = [[FACE_LIGHT, NECK_LIGHT.data, NECK_LIGHT.deep], [HAIR_LIGHT]].map((lights) => {
    const { data, width, height } = lightTexels(...lights), map = new GFX.DataTexture(data, width, height);
    map.minFilter = map.magFilter = GFX.LinearFilter;
    map.needsUpdate = true;
    return map;
  });
  // (Shared by all of them: where the face is on the head at rest, and which way the head is turned.)
  const frame = new GFX.Vector4(1, 1.55, 0, 0), axes = [new GFX.Vector3(1, 0, 0), new GFX.Vector3(0, 1, 0), new GFX.Vector3(0, 0, 1)], eyes = new GFX.Vector3(0, 1.55, 0.063);
  const tune = (m) => { m.uniforms.uPixel.value = state.pixelRatio; m.uniforms.uBoil.value = state.boil + (m.pass ?? 0) * 5; };
  const make = (name, kind, color, shade, held = null, eye = null) => {
    const uniforms = {
      uColor: { value: color }, uShade: { value: new GFX.Vector3(...shade) }, uBoil: { value: 0 }, uPixel: { value: 1 }, uFrame: { value: frame }, uCombed: { value: 0 },
      uHeadX: { value: axes[0] }, uHeadY: { value: axes[1] }, uHeadZ: { value: axes[2] }, uHeadAt: { value: eyes },
    };
    if (eye) uniforms.uData = { value: eye.map };
    else if (kind === FLESH && !held) uniforms.uData = { value: onFace };
    else if (kind === STRANDS) uniforms.uData = { value: onHair };
    if (held) Object.assign(uniforms, heldUniforms(GFX, held));
    const m = new GFX.ShaderMaterial({
      name: `shonen noir ${name}`, uniforms, vertexColors: held ? held.tint : true,
      glsl: { vertex: glslVertex(held), fragment: glslFragment(kind, held) }, wgsl: wgslSurface(kind, held),
    });
    // (For the press, print.js: his `color` is where he is at rest, and the light on his face is no picture of it.)
    m.eye = eye; m.atRest = !held; if (!held) m.picture = eye ? eye.map : null;
    all.push(m);
    return m;
  };
  const surfaces = {};
  for (const [key, mat] of Object.entries(mats)) {
    if (key === 'line') continue;
    const base = baseSurface(key), kind = KIND[base] ?? CLOTHS;
    // (The locks' highlights are hair like the rest: the lamp makes its own.)
    const color = kind === STRANDS ? mats.hair.color : base === 'light' ? mats.skin.color : mat.color;
    const shade = kind === FLESH ? SKIN : kind === STRANDS ? HAIR : kind === EYE ? [0.36, 0.36, 0.34] : kind === STROKE ? (base === 'umber' ? [0.10, 0.10, 0.09] : base === 'tattooColor' ? [0.34, 0.34, 0.32] : [0.20, 0.24, 0.22]) : CLOTH;
    surfaces[key] = make(key, kind, color, shade, null, kind === EYE ? mat : null);
  }
  const others = new WeakMap();
  const sketch = (material) => {
    const kind = kindOf(material), was = others.get(material);
    if (was?.kind === kind.name) return lay(was.m, material);
    if (was) all.splice(all.indexOf(was.m), 1);
    const m = make(`for ${material.name || material.type}`, material.metalness > 0.6 ? METAL : CLOTHS, material.color ?? new GFX.Color(1, 1, 1), CLOTH, kind);
    others.set(material, { kind: kind.name, m });
    tune(m);
    return lay(m, material);
  };
  const line = [0.0004, 0.0010].map((wobble, i) => {
    const m = new GFX.ShaderMaterial({
      name: `shonen noir line ${i + 1}`, uniforms: { uWobble: { value: wobble }, uBoil: { value: i * 5 }, uPixel: { value: 1 } },
      glsl: { vertex: GLSL_LINE_VERTEX, fragment: GLSL_LINE_FRAGMENT }, wgsl: WGSL_LINE, side: GFX.BackSide,
    });
    m.pass = i;
    all.push(m);
    return m;
  });
  const api = {
    materials: all,
    surface: (key) => surfaces[key] ?? surfaces.gi,
    sketch,
    heldLine: () => line[0],
    lines: () => line,
    set({ boil = state.boil, pixelRatio = state.pixelRatio, frame: f, head, at, combed } = {}) {
      Object.assign(state, { boil, pixelRatio });
      if (f) frame.set(f.k, f.eye[1], f.eye[2], 0);
      if (combed !== undefined) for (const m of all) if (m.uniforms.uCombed) m.uniforms.uCombed.value = combed ? 1 : 0;
      if (head) axes.forEach((a, i) => a.set(head[i], head[4 + i], head[8 + i]).normalize());
      if (at) eyes.set(...at);
      // (The eyes are painted again, and may each have a map of its own, when they are colored.)
      for (const m of all) { tune(m); if (m.eye) m.uniforms.uData.value = m.eye.map; }
      return api;
    },
  };
  return api;
}
