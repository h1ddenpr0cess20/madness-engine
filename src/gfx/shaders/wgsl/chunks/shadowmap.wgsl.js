export default `// The PCF lookup into the key light's shadow map: five taps on a disc, in a fixed pattern. (Turning the disc a
// different amount at each pixel softens the edge with noise that stays put on the screen while the shadow moves
// under it, so a shadow edge crawls with dots as the camera moves.)

fn vogelDiskSample(sampleIndex: i32, samplesCount: i32) -> vec2f {
  let goldenAngle = 2.399963229728653;
  let r = sqrt((f32(sampleIndex) + 0.5) / f32(samplesCount));
  let theta = f32(sampleIndex) * goldenAngle;
  return vec2f(cos(theta), sin(theta)) * r;
}

fn getShadow(shadowMapSize: vec2f, shadowIntensity: f32, shadowBias: f32, shadowRadius: f32, shadowCoordIn: vec4f) -> f32 {
  var shadow = 1.0;
  var shadowCoord = vec4f(shadowCoordIn.xyz / shadowCoordIn.w, shadowCoordIn.w);
  shadowCoord.z += shadowBias;
  let inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
  let frustumTest = inFrustum && shadowCoord.z <= 1.0;
  if (frustumTest) {
    let texelSize = vec2f(1.0) / shadowMapSize;
    let radius = shadowRadius * texelSize.x;
    shadow = (
      textureSampleCompareLevel(t_shadow, s_shadow, shadowCoord.xy + vogelDiskSample(0, 5) * radius, shadowCoord.z) +
      textureSampleCompareLevel(t_shadow, s_shadow, shadowCoord.xy + vogelDiskSample(1, 5) * radius, shadowCoord.z) +
      textureSampleCompareLevel(t_shadow, s_shadow, shadowCoord.xy + vogelDiskSample(2, 5) * radius, shadowCoord.z) +
      textureSampleCompareLevel(t_shadow, s_shadow, shadowCoord.xy + vogelDiskSample(3, 5) * radius, shadowCoord.z) +
      textureSampleCompareLevel(t_shadow, s_shadow, shadowCoord.xy + vogelDiskSample(4, 5) * radius, shadowCoord.z)
    ) * 0.2;
  }
  return mix(1.0, shadow, shadowIntensity);
}

#if NUM_CASCADES > 0
const SHADOW_TAPS = 24;
// Slice by slice (cascades.js); as shadow_pars_fragment.glsl.js has it.
fn cascadeShadow(i: i32, place: vec3f, N: vec3f) -> f32 {
  let M = u_frame.cascadeMatrix[i];
  let texel = u_frame.cascadeTexel[i];
  let deep = u_frame.cascadeDepth[i];
  let at = (M * vec4f(place + N * texel * 1.5, 1.0)).xyz;
  if (at.z >= 1.0) { return 1.0; }
  let n = vec3f(dot(normalize(vec3f(M[0].x, M[1].x, M[2].x)), N), dot(normalize(vec3f(M[0].y, M[1].y, M[2].y)), N), dot(normalize(vec3f(M[0].z, M[1].z, M[2].z)), N));
  let slope = clamp(-n.xy / select(n.z, -0.05, abs(n.z) < 0.05), vec2f(-6.0), vec2f(6.0));
  let size = u_frame.shadowMapSize;
  #if NUM_CASCADES > 1
  let corner = vec2f(f32(i & 1), f32(i >> 1u)) * 0.5;
  let high = corner + 0.5 - 1.0 / size;
  #else
  let corner = vec2f(0.0);
  let high = 1.0 - 1.0 / size;
  #endif
  let low = corner + 1.0 / size;
  var wide = max(u_frame.shadowParams.z, 1.5) * texel;
  let bias = texel * 0.35;
  let soft = u_frame.shadowSoft;
  if (soft.x > 0.0) {
    var before = 0.0;
    var found = 0.0;
    for (var k = 0; k < 16; k++) {
      let far = f32(k) / 15.0 * max(soft.y, wide);
      let o = far * vec2f(cos(f32(k) * 2.39996323), sin(f32(k) * 2.39996323));
      let there = textureLoad(t_shadow, vec2i(clamp(at.xy + o / (texel * size), low, high) * size), 0);
      let gap = (at.z - there) * deep + dot(slope, o) - bias - texel;
      if (gap > 0.0 && far <= gap * soft.x + wide) { before += gap; found += 1.0; }
    }
    wide = clamp(before / max(found, 1.0) * soft.x, wide, max(soft.y, wide));
  }
  var lit = 0.0;
  for (var k = 0; k < SHADOW_TAPS; k++) {
    let o = vogelDiskSample(k, SHADOW_TAPS) * wide;
    lit += textureSampleCompareLevel(t_shadow, s_shadow, clamp(at.xy + o / (texel * size), low, high), at.z + (dot(slope, o) - bias) / deep);
  }
  return lit / f32(SHADOW_TAPS);
}

fn directionalShadow(shadowCoord: vec4f) -> f32 {
  let place = shadowCoord.xyz;
  var N = normalize(cross(dpdx(place), dpdy(place)));
  if (dot(N, place) > 0.0) { N = -N; }
  let off = -place.z;
  if (off >= u_frame.cascadeSplit[NUM_CASCADES - 1]) { return 1.0; }
  var i = 0;
  while (i < NUM_CASCADES - 1 && off > u_frame.cascadeSplit[i]) { i++; }
  var lit = cascadeShadow(i, place, N);
  let into = smoothstep(0.9, 1.0, off / u_frame.cascadeSplit[i]);
  if (into > 0.0) {
    var next = 1.0;
    if (i < NUM_CASCADES - 1) { next = cascadeShadow(i + 1, place, N); }
    lit = mix(lit, next, into);
  }
  return mix(1.0, lit, u_frame.shadowParams.x);
}
#else
fn directionalShadow(shadowCoord: vec4f) -> f32 {
  return getShadow(u_frame.shadowMapSize, u_frame.shadowParams.x, u_frame.shadowParams.y, u_frame.shadowParams.z, shadowCoord);
}
#endif
`;
