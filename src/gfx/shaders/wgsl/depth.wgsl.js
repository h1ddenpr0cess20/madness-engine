export default `// Shadow-map depth: the position through the light's view, nothing else. An alpha-tested material (leaves,
// needles, hair cards) is cut by its map's alpha as well, so it casts the shadow of what it draws, not of its cards.

#ifdef USE_ALPHA_CUT
struct Depth { modelViewMatrix: mat4x4f, projectionMatrix: mat4x4f, mapTransform: mat3x3f, alphaTest: f32 };
#else
struct Depth { modelViewMatrix: mat4x4f, projectionMatrix: mat4x4f };
#endif
@group(0) @binding(0) var<uniform> u_depth: Depth;

#ifdef USE_INSTANCING
#include <instancing>
#endif

#ifdef USE_ALPHA_CUT
@group(0) @binding(1) var cutMap: texture_2d<f32>;
@group(0) @binding(2) var cutSampler: sampler;

struct Cut { @builtin(position) position: vec4f, @location(0) uv: vec2f };

#ifdef USE_INSTANCING
@vertex
fn vs(@location(0) position: vec3f, @location(2) uv: vec2f, @location(5) instancePlace: vec4f, @location(6) instanceLook: vec4f) -> Cut {
  let transformed = instanceTurn(position, instancePlace.w) * instanceLook.x + instancePlace.xyz;
  var out: Cut;
  out.position = u_depth.projectionMatrix * (u_depth.modelViewMatrix * vec4f(transformed, 1.0));
  out.uv = (u_depth.mapTransform * vec3f(uv, 1.0)).xy;
  return out;
}
#else
@vertex
fn vs(@location(0) position: vec3f, @location(2) uv: vec2f) -> Cut {
  var out: Cut;
  out.position = u_depth.projectionMatrix * (u_depth.modelViewMatrix * vec4f(position, 1.0));
  out.uv = (u_depth.mapTransform * vec3f(uv, 1.0)).xy;
  return out;
}
#endif

@fragment
fn fs(in: Cut) {
  let alpha = textureSample(cutMap, cutSampler, in.uv).a;
  if (alpha < u_depth.alphaTest) {
    discard;
  }
}
#else
#ifdef USE_INSTANCING
@vertex
fn vs(@location(0) position: vec3f, @location(5) instancePlace: vec4f, @location(6) instanceLook: vec4f) -> @builtin(position) vec4f {
  let transformed = instanceTurn(position, instancePlace.w) * instanceLook.x + instancePlace.xyz;
  return u_depth.projectionMatrix * (u_depth.modelViewMatrix * vec4f(transformed, 1.0));
}
#else
@vertex
fn vs(@location(0) position: vec3f) -> @builtin(position) vec4f {
  return u_depth.projectionMatrix * (u_depth.modelViewMatrix * vec4f(position, 1.0));
}
#endif
#endif
`;
