export default `// The PCF lookup into the key light's shadow map: five taps on a disc, in a fixed pattern. (Turning the disc a
// different amount at each pixel softens the edge with noise that stays put on the screen while the shadow moves
// under it, so a shadow edge crawls with dots as the camera moves.)
#define SHADOW_TAPS 24
#if NUM_DIR_LIGHT_SHADOWS > 0
  uniform sampler2DShadow directionalShadowMap;
  uniform vec4 directionalShadowParams; // intensity, bias, radius, 0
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

  #if NUM_CASCADES > 0
  // Slice by slice (cascades.js). The coordinate is the place itself, in the camera's space.
  uniform mat4 cascadeMatrix[ 4 ];
  uniform vec4 cascadeSplit, cascadeTexel, cascadeDepth;
  uniform vec2 shadowSoft; // how wide the light is, and the softest a shadow gets
  uniform highp sampler2D shadowDepth;

  float cascadeShadow( int i, vec3 place, vec3 N ) {
    mat4 M = cascadeMatrix[ i ];
    float texel = cascadeTexel[ i ], deep = cascadeDepth[ i ], side = NUM_CASCADES > 1 ? 0.5 : 1.0;
    vec3 at = ( M * vec4( place + N * texel * 1.5, 1.0 ) ).xyz;
    if ( at.z >= 1.0 ) return 1.0;
    // How the surface runs away from the light across the map, so that a wide look round does not find the surface itself.
    vec3 n = vec3( dot( normalize( vec3( M[ 0 ].x, M[ 1 ].x, M[ 2 ].x ) ), N ), dot( normalize( vec3( M[ 0 ].y, M[ 1 ].y, M[ 2 ].y ) ), N ), dot( normalize( vec3( M[ 0 ].z, M[ 1 ].z, M[ 2 ].z ) ), N ) );
    vec2 slope = clamp( - n.xy / ( abs( n.z ) < 0.05 ? - 0.05 : n.z ), - 6.0, 6.0 );
    vec2 size = directionalShadowMapSize, low = NUM_CASCADES > 1 ? vec2( float( i & 1 ), float( i >> 1 ) ) * 0.5 : vec2( 0.0 ), high = low + side - 1.0 / size;
    low += 1.0 / size;
    float wide = max( directionalShadowParams.z, 1.5 ) * texel, bias = texel * 0.35;
    if ( shadowSoft.x > 0.0 ) {
      // How far before the surface what shuts out the light is: the farther, the wider the light round its edge.
      float before = 0.0, found = 0.0;
      for ( int k = 0; k < 16; k ++ ) {
        // (Closer together toward the middle, or a thin thing's shadow has holes in it.)
        float far = float( k ) / 15.0 * max( shadowSoft.y, wide );
        vec2 o = far * vec2( cos( float( k ) * 2.39996323 ), sin( float( k ) * 2.39996323 ) );
        float there = texelFetch( shadowDepth, ivec2( clamp( at.xy + o / ( texel * size ), low, high ) * size ), 0 ).r, gap = ( at.z - there ) * deep + dot( slope, o ) - bias - texel;
        // Only what is far enough off for its edge to be as soft as this counts.
        if ( gap > 0.0 && far <= gap * shadowSoft.x + wide ) { before += gap; found += 1.0; }
      }
      wide = clamp( before / max( found, 1.0 ) * shadowSoft.x, wide, max( shadowSoft.y, wide ) );
    }
    float lit = 0.0;
    for ( int k = 0; k < SHADOW_TAPS; k ++ ) {
      vec2 o = vogelDiskSample( k, SHADOW_TAPS ) * wide;
      lit += texture( directionalShadowMap, vec3( clamp( at.xy + o / ( texel * size ), low, high ), at.z + ( dot( slope, o ) - bias ) / deep ) );
    }
    return lit / float( SHADOW_TAPS );
  }

  float directionalShadow() {
    vec3 place = vDirectionalShadowCoord[ 0 ].xyz, N = normalize( cross( dFdx( place ), dFdy( place ) ) );
    if ( dot( N, place ) > 0.0 ) N = - N;
    float off = - place.z, end = cascadeSplit[ NUM_CASCADES - 1 ];
    if ( off >= end ) return 1.0;
    int i = 0;
    while ( i < NUM_CASCADES - 1 && off > cascadeSplit[ i ] ) i ++;
    float lit = cascadeShadow( i, place, N ), into = smoothstep( 0.9, 1.0, off / cascadeSplit[ i ] );
    // One slice goes into the next, and the last into none.
    if ( into > 0.0 ) lit = mix( lit, i < NUM_CASCADES - 1 ? cascadeShadow( i + 1, place, N ) : 1.0, into );
    return mix( 1.0, lit, directionalShadowParams.x );
  }
  #else
  float directionalShadow() {
    return getShadow( directionalShadowMap, directionalShadowMapSize, directionalShadowParams.x,
      directionalShadowParams.y, directionalShadowParams.z, vDirectionalShadowCoord[ 0 ] );
  }
  #endif
#endif
`;
