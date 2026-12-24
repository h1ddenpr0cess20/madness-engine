/**
 * The pen's line, for the people drawn in it: round a form (`outline`) and along a stroke on it (`stroke`). Both are drawn on the
 * page, not on him: turned to the camera, as wide edge on as face on, as a line on paper is. Near, a line is as thick as it was drawn
 * (meters); far off it stops thinning at a share of the picture's height (LEAST), so it never breaks up, nor grows past `most` of its own width.
 */

/** The least a line is drawn, as a share of half the picture's height. */
const LEAST = 0.0046;

const GLSL_WIDTH = `
float across(float own, float most, float z) {
  float reach = (projectionMatrix[2][3] != 0.0 ? -z : 1.0) / projectionMatrix[1][1];
  return clamp(${LEAST} * reach, own, own * most);
}`;
const WGSL_WIDTH = `
fn across(own: f32, most: f32, z: f32) -> f32 {
  let reach = select(1.0, -z, object.projectionMatrix[2][3] != 0.0) / object.projectionMatrix[1][1];
  return clamp(${LEAST} * reach, own, own * most);
}`;
const GLSL_END = `
uniform vec3 uColor;
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
void main() { gl_FragColor = vec4(OUTPUT_SRGB ? toSRGB(uColor) : uColor, 1.0); }`;
const WGSL_END = `
fn toSRGB(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(0.0)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308)); }
@fragment fn fs() -> @location(0) vec4f { let c = material.uColor; return vec4f(select(c, toSRGB(c), OUTPUT_SRGB), 1.0); }`;

/**
 * The line round a form, drawn on its own geometry: its far side, let out all round by the line's width. `masked`, only as much of it as
 * the form's uv.x says there is. `worn` is for a form that bends: where it folds in on itself (an armpit) its far side comes to the front with
 * its normals still toward the eye, and is sunk out of sight there, or it would be a patch of ink and no line.
 */
export function outline(GFX, { color, width, most = 3.2, masked = false, worn = false }) {
  return new GFX.ShaderMaterial({
    name: masked ? 'pen line, broken' : 'pen line', side: GFX.BackSide,
    uniforms: { uColor: { value: color }, uWidth: { value: width }, uMost: { value: most } },
    glsl: {
      vertex: `uniform float uWidth; uniform float uMost;${masked ? ' varying float vMask;' : ''}${GLSL_WIDTH}
void main() {${masked ? '\n  vMask = uv.x;' : ''}
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vec3 N = normalize(normalMatrix * normal); vec2 n = N.xy;
  float w = uWidth > 0.0 ? across(uWidth, uMost, p.z)${masked ? ' * uv.x' : ''} : 0.0;
  p.xy += n / max(length(n), 1e-5) * w;
  p.z -= w * 0.9;${worn ? '\n  p.z -= 0.05 * smoothstep(0.10, 0.45, dot(N, normalize(-p.xyz)));' : ''}
  gl_Position = projectionMatrix * p;
}`,
      fragment: masked ? `varying float vMask;${GLSL_END.replace('main() {', 'main() { if (vMask < 0.15) discard;')}` : GLSL_END,
    },
    wgsl: `${WGSL_WIDTH}
struct Out { @builtin(position) position: vec4f, @location(0) mask: f32 };
@vertex fn vs(@location(0) position: vec3f, @location(1) normal: vec3f${masked ? ', @location(2) uv: vec2f' : ''}) -> Out {
  var p = object.modelViewMatrix * vec4f(position, 1.0);
  let N = normalize(object.normalMatrix * normal); let n = N.xy;
  let w = select(0.0, across(material.uWidth, material.uMost, p.z)${masked ? ' * uv.x' : ''}, material.uWidth > 0.0);
  p = vec4f(p.xy + n / max(length(n), 1e-5) * w, p.z - w * 0.9, p.w);${worn ? '\n  p.z -= 0.05 * smoothstep(0.10, 0.45, dot(N, normalize(-p.xyz)));' : ''}
  return Out(object.projectionMatrix * p, ${masked ? 'uv.x' : '1.0'});
}${WGSL_END.replace('fs()', 'fs(in: Out)').replace('{ let c', '{ if (in.mask < 0.15) { discard; } let c')}`,
  });
}

/** Strokes: geometry with `position` down their middles (each point twice), `normal` the way each runs there and uv its side (-1 or 1) and half its width. */
export function stroke(GFX, { color, most = 2.2, full = 0.0017 }) {
  return new GFX.ShaderMaterial({
    name: 'pen stroke', side: GFX.DoubleSide,
    uniforms: { uColor: { value: color }, uMost: { value: most }, uFull: { value: full } },
    glsl: {
      vertex: `uniform float uMost; uniform float uFull;${GLSL_WIDTH}
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vec2 t = (modelViewMatrix * vec4(normal, 0.0)).xy;
  float w = uv.y * across(uFull, uMost, p.z) / uFull;
  p.xy += vec2(-t.y, t.x) / max(length(t), 1e-5) * uv.x * w;
  p.z += 0.0012;
  gl_Position = projectionMatrix * p;
}`,
      fragment: GLSL_END,
    },
    wgsl: `${WGSL_WIDTH}
@vertex fn vs(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f) -> @builtin(position) vec4f {
  var p = object.modelViewMatrix * vec4f(position, 1.0);
  let t = (object.modelViewMatrix * vec4f(normal, 0.0)).xy;
  let w = uv.y * across(material.uFull, material.uMost, p.z) / material.uFull;
  p = vec4f(p.xy + vec2f(-t.y, t.x) / max(length(t), 1e-5) * uv.x * w, p.z + 0.0012, p.w);
  return object.projectionMatrix * p;
}${WGSL_END}`,
  });
}

/**
 * The geometry `stroke` draws, from a part whose strokes are ribbons two points wide (`data`, decoded): { geometry, lay(posed) }, `lay`
 * putting it where the ribbon's points have been moved to.
 */
export function strokeGeometry(GFX, data) {
  const { count, index, position } = data, rows = count / 2, first = new Uint8Array(rows).fill(1), g = new GFX.BufferGeometry();
  // (A row no triangle ties to the one before it starts a stroke.)
  for (let i = 0; i < index.length; i += 3) { const r = [index[i] >> 1, index[i + 1] >> 1, index[i + 2] >> 1]; first[Math.max(...r)] = 0; }
  const middle = new GFX.BufferAttribute(new Float32Array(count * 3), 3), way = new GFX.BufferAttribute(new Float32Array(count * 3), 3), uv = new Float32Array(count * 2);
  for (let r = 0; r < rows; r++) {
    const a = r * 6, half = Math.hypot(position[a] - position[a + 3], position[a + 1] - position[a + 4], position[a + 2] - position[a + 5]) / 2;
    uv.set([-1, half, 1, half], r * 4);
  }
  g.setAttribute('position', middle);
  g.setAttribute('normal', way);
  g.setAttribute('uv', new GFX.BufferAttribute(uv, 2));
  g.setIndex(new GFX.BufferAttribute(index, 1));
  return {
    geometry: g,
    lay(P) {
      const M = middle.array, W = way.array;
      for (let r = 0; r < rows; r++) for (let a = 0; a < 3; a++) M[r * 6 + a] = M[r * 6 + 3 + a] = (P[r * 6 + a] + P[r * 6 + 3 + a]) / 2;
      for (let r = 0; r < rows; r++) {
        const from = first[r] ? r : r - 1, to = r + 1 < rows && !first[r + 1] ? r + 1 : r;
        for (let a = 0; a < 3; a++) W[r * 6 + a] = W[r * 6 + 3 + a] = M[to * 6 + a] - M[from * 6 + a];
      }
      middle.needsUpdate = way.needsUpdate = true;
    },
  };
}
