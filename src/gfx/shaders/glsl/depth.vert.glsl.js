export default `// Depth only, for the shadow map (and, for an alpha-tested material, the map's coordinates, to cut it by).

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
#ifdef USE_ALPHA_CUT
  in vec2 uv;
  uniform mat3 mapTransform;
  out vec2 vMapUv;
#endif
#include <instancing>
void main() {
  vec3 transformed = position;
  #ifdef USE_INSTANCING
    transformed = instanceTurn( transformed, instancePlace.w ) * instanceLook.x + instancePlace.xyz;
  #endif
  #ifdef USE_ALPHA_CUT
    vMapUv = ( mapTransform * vec3( uv, 1 ) ).xy;
  #endif
  gl_Position = projectionMatrix * ( modelViewMatrix * vec4( transformed, 1.0 ) );
}
`;
