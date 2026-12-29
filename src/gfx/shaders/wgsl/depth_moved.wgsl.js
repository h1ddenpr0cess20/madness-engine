export default `// The depths drawn ahead of the scene (depth.wgsl.js), and with them how far everything has gone over the picture since the one before, for the
// shutter's blur (picture.js, motion).

struct Depth {
  modelViewMatrix: mat4x4f, projectionMatrix: mat4x4f, nowMatrix: mat4x4f, beforeMatrix: mat4x4f,
  #ifdef USE_ALPHA_CUT
  mapTransform: mat3x3f, alphaTest: f32,
  #endif
};
@group(0) @binding(0) var<uniform> u_depth: Depth;
#ifdef USE_ALPHA_CUT
@group(0) @binding(1) var cutMap: texture_2d<f32>;
@group(0) @binding(2) var cutSampler: sampler;
#endif
#ifdef USE_INSTANCING
#include <instancing>
#endif

struct In {
  @location(0) position: vec3f,
  #ifdef USE_ALPHA_CUT
  @location(2) uv: vec2f,
  #endif
  #ifdef USE_INSTANCING
  @location(5) instancePlace: vec4f,
  @location(6) instanceLook: vec4f,
  #endif
};
struct Moved { @builtin(position) position: vec4f, @location(0) uv: vec2f, @location(1) now: vec4f, @location(2) before: vec4f };

@vertex
fn vs(in: In) -> Moved {
  var place = in.position;
  #ifdef USE_INSTANCING
  place = instanceTurn(place, in.instancePlace.w) * in.instanceLook.x + in.instancePlace.xyz;
  #endif
  var out: Moved;
  out.position = u_depth.projectionMatrix * (u_depth.modelViewMatrix * vec4f(place, 1.0));
  out.now = u_depth.nowMatrix * vec4f(place, 1.0);
  out.before = u_depth.beforeMatrix * vec4f(place, 1.0);
  out.uv = vec2f(0.0);
  #ifdef USE_ALPHA_CUT
  out.uv = (u_depth.mapTransform * vec3f(in.uv, 1.0)).xy;
  #endif
  return out;
}

@fragment
fn fs(in: Moved) -> @location(0) vec4f {
  #ifdef USE_ALPHA_CUT
  if (textureSample(cutMap, cutSampler, in.uv).a < u_depth.alphaTest) { discard; }
  #endif
  return vec4f(select(vec2f(0.0), (in.now.xy / in.now.w - in.before.xy / in.before.w) * 0.5, in.before.w > 0.0), 0.0, 1.0);
}
`;
