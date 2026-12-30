export default `// Water on a surface: a film over its grain, pools in its low places, and rain ringing in them. (How wet, how much of it is under water, how hard
// it rains there and how large the pools are come in the cel shading's places, which water is never drawn with.)
fn waterHash(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn waterNoise(p: vec2f) -> f32 {
  let i = floor(p);
  var f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(waterHash(i), waterHash(i + vec2f(1.0, 0.0)), f.x), mix(waterHash(i + vec2f(0.0, 1.0)), waterHash(i + vec2f(1.0, 1.0)), f.x), f.y);
}
// How deep the ground lies here, 0 to 1 about 0.5: broad hollows, and smaller ones in them.
fn waterLie(p: vec2f) -> f32 { return clamp((waterNoise(p) * 0.55 + waterNoise(p * 2.17 + 31.7) * 0.3 + waterNoise(p * 5.3 + 7.1) * 0.15 - 0.5) * 1.5 + 0.5, 0.0, 1.0); }
// One lot of drops: each square of the ground has a drop of its own, which rings out and is gone, and falls somewhere else in it the next time.
fn waterRings(p: vec2f, cell: f32, much: f32, seed: f32) -> vec2f {
  let i = floor(p / cell);
  let f = fract(p / cell);
  let own = waterHash(i + seed);
  var t = u_frame.lampShadowShape.z * (1.3 + own * 0.9) + own * 17.0;
  let turn = floor(t);
  t -= turn;
  let id = i + seed + turn * vec2f(3.7, 9.1);
  if (waterHash(id + 5.3) > much) { return vec2f(0.0); }
  let o = f - (0.32 + 0.36 * vec2f(waterHash(id + 1.7), waterHash(id + 2.9)));
  let d = length(o);
  let w = (d - t * 0.32) * 42.0;
  return o / max(d, 1e-3) * sin(w) * exp(-w * w * 0.09) * (1.0 - t) * (1.0 - t) * smoothstep(0.0, 0.06, t);
}
`;
