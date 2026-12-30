export default `// Depth only, for the shadow map: the rasterizer writes it. An alpha-tested material (leaves, needles, hair cards)
// leaves out where its map is clear, so it casts the shadow of what it draws, not of its cards.

#ifdef USE_ALPHA_CUT
  uniform sampler2D map;
  uniform float alphaTest;
  in vec2 vMapUv;
#endif
#ifdef USE_MOVED
  // How far it has gone over the picture since the one before, for the shutter's blur (picture.js, motion).
  in vec4 vNow;
  in vec4 vBefore;
  out vec4 pc_fragColor;
#endif
void main() {
  #ifdef USE_ALPHA_CUT
    if ( texture( map, vMapUv ).a < alphaTest ) discard;
  #endif
  #ifdef USE_MOVED
    pc_fragColor = vec4( vBefore.w > 0.0 ? ( vNow.xy / vNow.w - vBefore.xy / vBefore.w ) * 0.5 : vec2( 0.0 ), 0.0, 1.0 );
  #endif
}
`;
