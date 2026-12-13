export default `// Depth only, for the shadow map: the rasterizer writes it. An alpha-tested material (leaves, needles, hair cards)
// leaves out where its map is clear, so it casts the shadow of what it draws, not of its cards.

#ifdef USE_ALPHA_CUT
  uniform sampler2D map;
  uniform float alphaTest;
  in vec2 vMapUv;
#endif
void main() {
  #ifdef USE_ALPHA_CUT
    if ( texture( map, vMapUv ).a < alphaTest ) discard;
  #endif
}
`;
