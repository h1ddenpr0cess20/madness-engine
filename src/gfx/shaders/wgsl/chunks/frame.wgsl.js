export default `
struct Frame {
  viewMatrix: mat4x4f,
  projectionMatrix: mat4x4f,
  glProjectionMatrix: mat4x4f,
  shadowMatrix: mat4x4f,
  cameraPosition: vec3f,
  isOrthographic: f32,
  ambientLightColor: vec3f,
  derivYSign: f32,
  shadowParams: vec4f,
  shadowMapSize: vec2f,
  transmissionSamplerSize: vec2f,
  viewportHeight: f32,
  fragYFlip: f32,
  shadowNormalBias: f32,
  transmissionMaxLod: f32,
  dirLightDirection: array<vec4f, MAX_DIR_LIGHTS>,
  dirLightColor: array<vec4f, MAX_DIR_LIGHTS>,
  pointLightPosition: array<vec4f, MAX_POINT_LIGHTS>,
  pointLightColor: array<vec4f, MAX_POINT_LIGHTS>,
  hemiLightDirection: array<vec4f, MAX_HEMI_LIGHTS>,
  hemiLightSkyColor: array<vec4f, MAX_HEMI_LIGHTS>,
  hemiLightGroundColor: array<vec4f, MAX_HEMI_LIGHTS>,
  fogColor: vec3f,
  fogDensity: f32,
  // Where the rays may leave the glass, [u0, v0, u1, v1] of the transmission map; all zero where all of it was drawn.
  transmissionBounds: vec4f,
  // The key light's shadow slice by slice (cascades.js): from the camera's space to the map, where each ends, its texel and its depth in the world.
  cascadeMatrix: array<mat4x4f, 4>,
  cascadeSplit: vec4f,
  cascadeTexel: vec4f,
  cascadeDepth: vec4f,
  shadowSoft: vec4f,
  fogShape: vec4f,
  spotLightCone: array<vec4f, MAX_POINT_LIGHTS>,
  // Where it begins to die away; then, of its shadow (lamp_shadow.wgsl.js), which quarter of the map it is in counted from 1, how dark, how wide a texel is a unit away.
  spotLightWhole: array<vec4f, MAX_POINT_LIGHTS>,
  lampShadowMatrix: array<mat4x4f, 4>,
  lampShadowNear: vec4f,
  // The map's width in pixels, how wide the soft edge is; and what time it is.
  lampShadowShape: vec4f,
  // What the picture shows of itself (mirror.wgsl.js): how far, how strong, how deep things are taken to be, the smallest level; and its size.
  mirrorShape: vec4f,
  mirrorSize: vec4f,
};
`;
