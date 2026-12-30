export default `// Linear to what the target stores: sRGB for the canvas, linear for anything read back.
#ifdef SRGB_OUTPUT
fn linearToOutputTexel(value: vec4f) -> vec4f { return sRGBTransferOETF(value); }
#else
// (What is no number would spread through all that is made of the picture: its spill, its reflections. By its bits, for a compiler may take it that there are none.)
fn linearToOutputTexel(value: vec4f) -> vec4f { return select(min(value, vec4f(60000.0)), vec4f(0.0, 0.0, 0.0, 1.0), (bitcast<vec4u>(value) & vec4u(0x7f800000u)) == vec4u(0x7f800000u)); }
#endif
`;
