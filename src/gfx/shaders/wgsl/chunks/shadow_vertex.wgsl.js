export default `// The shadow-map coordinate of a vertex, nudged along its normal by the normal bias.
fn shadowCoordOf(worldPosition: vec4f, transformedNormal: vec3f) -> vec4f {
  #if NUM_CASCADES > 0
  return vec4f((u_frame.viewMatrix * worldPosition).xyz, 1.0);
  #else
  let shadowWorldNormal = transformNormalByInverseViewMatrix(transformedNormal, u_frame.viewMatrix);
  let shadowWorldPosition = worldPosition + vec4f(shadowWorldNormal * u_frame.shadowNormalBias, 0.0);
  return u_frame.shadowMatrix * shadowWorldPosition;
  #endif
}
`;
