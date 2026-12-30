export default `// The spotlights' shadows (renderer.js, _renderLampShadows): each lamp's in its own quarter of one map, looked up from the camera's space.
#ifdef USE_LAMP_SHADOWS
  uniform highp sampler2DShadow lampShadowMap;
  uniform mat4 lampShadowMatrix[ 4 ];
  uniform vec2 lampShadowShape; // the map's width in pixels, and how wide the soft edge is
  uniform vec4 spotLightShade[ NUM_SPOT_LIGHTS ]; // which quarter (- 1 for none), how dark, how wide a texel is a unit away, how near it starts

  // How much of the lamp's light gets to a place whose surface faces N (or, in mid-air, no way at all).
  float lampShadow( vec4 shade, vec3 place, vec3 N, float off ) {
    if ( shade.x < 0.0 ) return 1.0;
    int i = int( shade.x + 0.5 );
    vec4 c = lampShadowMatrix[ i ] * vec4( place + N * ( off * shade.z * 2.0 + 0.004 ), 1.0 );
    if ( c.w <= 0.0 ) return 1.0;
    vec3 at = c.xyz / c.w;
    vec2 corner = vec2( float( i & 1 ), float( i >> 1 ) ) * 0.5, low = corner + 1.5 / lampShadowShape.x, high = corner + 0.5 - 1.5 / lampShadowShape.x;
    if ( at.z >= 1.0 || any( lessThan( at.xy, corner ) ) || any( greaterThan( at.xy, corner + 0.5 ) ) ) return 1.0;
    // (Depth is packed toward the lamp: the same hair's breadth counts for less of it the farther off.)
    float z = at.z - 0.015 * shade.w / max( off * off, 0.01 ), lit = 0.0;
    for ( int k = 0; k < LAMP_TAPS; k ++ ) {
      float r = sqrt( ( float( k ) + 0.5 ) / float( LAMP_TAPS ) ) * lampShadowShape.y / lampShadowShape.x, a = float( k ) * 2.39996323;
      lit += texture( lampShadowMap, vec3( clamp( at.xy + r * vec2( cos( a ), sin( a ) ), low, high ), z ) );
    }
    return mix( 1.0, lit / float( LAMP_TAPS ), shade.y );
  }
#endif
`;
