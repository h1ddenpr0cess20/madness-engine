export default `// The PCF lookup into the key light's shadow map: five taps on a disc, in a fixed pattern. (Turning the disc a
// different amount at each pixel softens the edge with noise that stays put on the screen while the shadow moves
// under it, so a shadow edge crawls with dots as the camera moves.)
#if NUM_DIR_LIGHT_SHADOWS > 0
  uniform sampler2DShadow directionalShadowMap;
  uniform vec4 directionalShadowParams; // intensity, bias, radius, depth to a meter
  uniform vec2 directionalShadowMapSize;
  in vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];

  vec2 vogelDiskSample( int sampleIndex, int samplesCount ) {
    const float goldenAngle = 2.399963229728653;
    float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
    float theta = float( sampleIndex ) * goldenAngle;
    return vec2( cos( theta ), sin( theta ) ) * r;
  }

  float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    float shadow = 1.0;
    shadowCoord.xyz /= shadowCoord.w;
    shadowCoord.z += shadowBias;
    bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
    bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
    if ( frustumTest ) {
      vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
      float radius = shadowRadius * texelSize.x;
      shadow = (
        texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5 ) * radius, shadowCoord.z ) ) +
        texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5 ) * radius, shadowCoord.z ) ) +
        texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5 ) * radius, shadowCoord.z ) ) +
        texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5 ) * radius, shadowCoord.z ) ) +
        texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5 ) * radius, shadowCoord.z ) )
      ) * 0.2;
    }
    return mix( 1.0, shadow, shadowIntensity );
  }

  float directionalShadow() {
    return getShadow( directionalShadowMap, directionalShadowMapSize, directionalShadowParams.x,
      directionalShadowParams.y, directionalShadowParams.z, vDirectionalShadowCoord[ 0 ] );
  }

  // The same as it is \`through\` meters nearer the light: what is in the way beyond that thickness.
  float directionalShadowThrough( float through ) {
    return getShadow( directionalShadowMap, directionalShadowMapSize, directionalShadowParams.x,
      directionalShadowParams.y - through * directionalShadowParams.w, directionalShadowParams.z, vDirectionalShadowCoord[ 0 ] );
  }
#endif
`;
