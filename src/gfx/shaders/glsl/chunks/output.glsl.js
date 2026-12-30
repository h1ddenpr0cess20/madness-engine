export default `// Linear to what the target stores: sRGB for the canvas, linear for anything read back.
#ifdef SRGB_OUTPUT
  vec4 linearToOutputTexel( vec4 value ) { return sRGBTransferOETF( value ); }
#else
  // (What is no number would spread through all that is made of the picture: its spill, its reflections. By its bits, for a compiler may take it that there are none.)
  vec4 linearToOutputTexel( vec4 value ) { return mix( min( value, vec4( 60000.0 ) ), vec4( 0.0, 0.0, 0.0, 1.0 ), equal( floatBitsToUint( value ) & uvec4( 0x7f800000u ), uvec4( 0x7f800000u ) ) ); }
#endif
`;
