/**
 * What the ink man has with him (what he holds, carries, plays, sits at, rides or sings into) drawn by the pen that draws him: each
 * surface flat paper or solid ink by how light it is, hatched if it is between the two, and a line round every part
 * (the shells of shonen/held.js). It has its own materials again when he puts it down.
 *
 *     const pen = penMaterials(GFX);
 *     mesh.material = pen.sketch(mesh.material);
 */
import { HELD_GLSL, HELD_WGSL, heldUniforms, kindOf, lay } from '../shonen/held.js';

/**
 * How light (linear) a surface is that is left paper, and how dark one that is filled in; between them it is hatched. (One
 * with something to read on it, a sign, says where its own lie, so that what is written is told from what it is written on: a material's
 * `userData.tones`, [dark, pale].)
 */
const DARK = 0.07, PALE = 0.3;
const LUMA = '0.2126, 0.7152, 0.0722';

const GLSL_VERTEX = (held) => `varying vec3 vN; varying vec2 vUv; varying vec3 vView;${HELD_GLSL.varying(held)}
void main() {${HELD_GLSL.vertex(held)}
  vN = normalize(normalMatrix * normal);
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

// (The hatching is ruled on the page, not on the thing, as a pen's is. The output's encoding is known only to a fragment shader.)
const GLSL_FRAGMENT = (held) => `uniform vec3 uColor; uniform vec2 uTones; uniform vec3 uPaper; uniform vec3 uInk; uniform float uPixel;${HELD_GLSL.uniforms(held)}
varying vec3 vN; varying vec2 vUv; varying vec3 vView;${HELD_GLSL.varying(held)}
vec3 encoded(vec3 c) { return OUTPUT_SRGB ? mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)) : c; }
void main() {
${HELD_GLSL.surface(held)}  float light = dot(uColor * own.rgb, vec3(${LUMA}));
  vec2 px = gl_FragCoord.xy / uPixel;
  vec3 N = normalize(vN);${HELD_GLSL.facing(held)}
  float facing = dot(N, normalize(-vView));
  float turn = facing / max(fwidth(facing), 1e-4) / uPixel;
  float row = abs(fract((px.x * 0.5 + px.y) / 5.0) - 0.5);
  float hatch = smoothstep(0.13, 0.27, row);
  float v = light < uTones.x ? 0.0 : light < uTones.y ? hatch : 1.0;
  // A line where a form turns away: ink on what is pale, and scratched out of what is black.
  float edge = 1.0 - smoothstep(0.7, 1.7, turn);
  v = light < uTones.x ? edge * 0.9 : v * (1.0 - edge);
  gl_FragColor = vec4(encoded(mix(uInk, uPaper, v)), ${held.clear ? 'own.a' : '1.0'});
}`;

const WGSL = (held) => `struct Varyings { @builtin(position) position: vec4f, @location(0) vN: vec3f, @location(1) vUv: vec2f, @location(2) vView: vec3f${HELD_WGSL.varying(held)} };
@vertex fn vs(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f${HELD_WGSL.input(held)}) -> Varyings {
  var out: Varyings;${HELD_WGSL.vertex(held)}
  out.vN = normalize(object.normalMatrix * normal);
  out.vUv = uv;
  let mv = object.modelViewMatrix * vec4f(position, 1.0);
  out.vView = mv.xyz;
  out.position = object.projectionMatrix * mv;
  return out;
}
fn encoded(c: vec3f) -> vec3f { return select(c, mix(c * 12.92, 1.055 * pow(max(c, vec3f(1e-5)), vec3f(1.0 / 2.4)) - 0.055, step(vec3f(0.0031308), c)), OUTPUT_SRGB); }
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let m = material;
${HELD_WGSL.surface(held)}  let light = dot(m.uColor * own.rgb, vec3f(${LUMA}));
  let px = vec2f(in.position.x, -in.position.y) / m.uPixel;
  var N = normalize(in.vN);${HELD_WGSL.facing(held)}
  let facing = dot(N, normalize(-in.vView));
  let turn = facing / max(fwidth(facing), 1e-4) / m.uPixel;
  let row = abs(fract((px.x * 0.5 + px.y) / 5.0) - 0.5);
  let hatch = smoothstep(0.13, 0.27, row);
  let edge = 1.0 - smoothstep(0.7, 1.7, turn);
  var v = select(1.0, hatch, light < m.uTones.y) * (1.0 - edge);
  if (light < m.uTones.x) { v = edge * 0.9; }
  return vec4f(encoded(mix(m.uInk, m.uPaper, v)), ${held.clear ? 'own.a' : '1.0'});
}`;

/**
 * The pen's materials for anything drawn beside him: `sketch(material)` is `material` as he would be drawn, kept as that is
 * changed, and `line` the line round it. `set({ paper, ink, pixelRatio })` changes the page and the pen; pixelRatio, the
 * device pixels to a CSS pixel, keeps the hatching the same size on every screen. With `hatched` false nothing is: what is not dark is paper.
 */
export function penMaterials(GFX, { paper = '#ffffff', ink = '#000000', pixelRatio = 1, hatched = true } = {}) {
  const pale = hatched ? PALE : DARK;
  const others = new WeakMap(), white = new GFX.Color(1, 1, 1);
  const shared = { uPaper: { value: new GFX.Color(paper) }, uInk: { value: new GFX.Color(ink) }, uPixel: { value: pixelRatio } };
  const line = new GFX.MeshBasicMaterial({ color: ink, side: GFX.BackSide });
  line.toneMapped = false;
  line.name = 'pen line';
  const api = {
    line,
    sketch(material) {
      const kind = kindOf(material);
      let was = others.get(material);
      if (was?.kind !== kind.name) {
        const m = new GFX.ShaderMaterial({
          name: `pen for ${material.name || material.type}`,
          uniforms: { ...shared, uColor: { value: material.color ?? white }, uTones: { value: new GFX.Vector2(DARK, pale) }, ...heldUniforms(GFX, kind) },
          glsl: { vertex: GLSL_VERTEX(kind), fragment: GLSL_FRAGMENT(kind) },
          wgsl: WGSL(kind),
        });
        others.set(material, (was = { kind: kind.name, m }));
      }
      was.m.uniforms.uColor.value = material.color ?? white;
      was.m.uniforms.uTones.value.set(...(material.userData?.tones ?? [DARK, pale]));
      return lay(was.m, material);
    },
    heldLine: () => line,
    set({ paper: p, ink: i, pixelRatio: r } = {}) {
      if (p !== undefined) shared.uPaper.value.set(p);
      if (i !== undefined) { shared.uInk.value.set(i); line.color.set(i); }
      if (r !== undefined) shared.uPixel.value = r;
      return api;
    },
  };
  return api;
}
