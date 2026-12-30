export default `// MeshStandardMaterial and MeshPhysicalMaterial: the physically based model (adapted from three.js; see LICENSE).

#include <frame>
#include <draw>
#include <bindings>
#include <common>
#include <output>
#ifdef USE_INSTANCING
#include <instancing>
#endif
#ifdef USE_ENVMAP
#include <cube_uv>
#endif
#if NUM_DIR_LIGHT_SHADOWS > 0
#include <shadowmap>
#include <shadow_vertex>
#endif

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) viewPosition: vec3f,
  #ifndef FLAT_SHADED
  @location(1) normal: vec3f,
  #endif
  #ifdef USE_MAPUV
  @location(2) mapUv: vec2f,
  #endif
  #ifdef USE_BUMPMAP
  @location(3) bumpMapUv: vec2f,
  #endif
  #if defined(USE_COLOR) || defined(USE_INSTANCING)
  @location(4) color: vec4f,
  #endif
  #if NUM_DIR_LIGHT_SHADOWS > 0
  @location(5) shadowCoord: vec4f,
  #endif
  #ifdef USE_TRANSMISSION
  @location(6) worldPosition: vec3f,
  #endif
};

struct VertexInput {
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  #if defined(USE_MAPUV) || defined(USE_BUMPMAP)
  @location(2) uv: vec2f,
  #endif
  #ifdef USE_COLOR
  @location(3) color: vec3f,
  #endif
  #ifdef USE_INSTANCING
  @location(5) instancePlace: vec4f,
  @location(6) instanceLook: vec4f,
  #endif
};

@vertex
fn vs(in: VertexInput) -> Varyings {
  var out: Varyings;
  #ifdef USE_MAPUV
  out.mapUv = (u_draw.mapTransform * vec3f(in.uv, 1.0)).xy;
  #endif
  #ifdef USE_BUMPMAP
  out.bumpMapUv = (u_draw.bumpMapTransform * vec3f(in.uv, 1.0)).xy;
  #endif
  #if defined(USE_COLOR) || defined(USE_INSTANCING)
  out.color = vec4f(1.0);
  #endif
  #ifdef USE_COLOR
  out.color = vec4f(out.color.rgb * in.color, 1.0);
  #endif
  var objectNormal = in.normal;
  var transformed = in.position;
  #ifdef USE_INSTANCING
  out.color = vec4f(out.color.rgb * in.instanceLook.yzw, 1.0);
  objectNormal = instanceTurn(objectNormal, in.instancePlace.w);
  transformed = instanceTurn(transformed, in.instancePlace.w) * in.instanceLook.x + in.instancePlace.xyz;
  #endif
  var transformedNormal = u_draw.normalMatrix * objectNormal;
  #ifdef FLIP_SIDED
  transformedNormal = -transformedNormal;
  #endif
  #ifndef FLAT_SHADED
  out.normal = normalize(transformedNormal);
  #endif
  let mvPosition = u_draw.modelViewMatrix * vec4f(transformed, 1.0);
  out.position = u_frame.projectionMatrix * mvPosition;
  out.viewPosition = -mvPosition.xyz;
  #if defined(USE_ENVMAP) || NUM_DIR_LIGHT_SHADOWS > 0 || defined(USE_TRANSMISSION)
  let worldPosition = u_draw.modelMatrix * vec4f(transformed, 1.0);
  #endif
  #if NUM_DIR_LIGHT_SHADOWS > 0
  #ifdef HAS_NORMAL
  out.shadowCoord = shadowCoordOf(worldPosition, transformedNormal);
  #else
  out.shadowCoord = shadowCoordOf(worldPosition, vec3f(0.0) * transformedNormal);
  #endif
  #endif
  #ifdef USE_TRANSMISSION
  out.worldPosition = worldPosition.xyz;
  #endif
  return out;
}

#ifdef USE_IRIDESCENCE
#include <iridescence>
#endif
#include <physical_lighting>
#ifdef USE_TRANSMISSION
#include <transmission>
#endif
#ifdef USE_ANTITILE
#include <antitile>
#endif
#ifdef USE_BUMPMAP
#include <bump>
#endif
#ifdef USE_NORMALMAP
// A baked normal, from the frame the surface and its UVs make across the pixel (scripts/hero/maps.py bakes to this very
// frame, so nothing is lost between them, and a mirrored half needs no tangents of its own).
fn bakedNormal(surf_pos: vec3f, N: vec3f, uv: vec2f, side: f32) -> vec3f {
  let q0 = dpdx(surf_pos);
  let q1 = dFdy3(surf_pos);
  let st0 = dpdx(uv);
  let st1 = dFdy2(uv);
  let q1perp = cross(q1, N);
  let q0perp = cross(N, q0);
  let T = q1perp * st0.x + q0perp * st1.x;
  let B = q1perp * st0.y + q0perp * st1.y;
  let det = max(dot(T, T), dot(B, B));
  let scale = select(inverseSqrt(max(det, 1e-30)), 0.0, det < 1e-30);
  let n = textureSample(t_normal, s_normal, uv).xyz * 2.0 - 1.0;
  let tilt = n.xy * u_draw.center.x * scale * side;
  return normalize(T * tilt.x + B * tilt.y + N * n.z);
}
#endif
#ifdef USE_SUBSURFACE
// Light carried under the surface past where it falls: each color wrapped round the form as far as
// it travels (skin's red furthest), over the smooth shape, not the pores'.
fn subsurfaceScatter(L: vec3f, lightColor: vec3f, N: vec3f, albedo: vec3f) -> vec3f {
  let nl = dot(N, L);
  let wrapped = clamp((vec3f(nl) + u_draw.subsurfaceColor) / (vec3f(1.0) + u_draw.subsurfaceColor), vec3f(0.0), vec3f(1.0));
  return lightColor * albedo * RECIPROCAL_PI * (wrapped - vec3f(clamp(nl, 0.0, 1.0)));
}
#endif

#ifdef USE_TOON
// Cel shading, as anime is drawn: a light falls on the form or it does not, in two flat tones split where the form
// turns from it (and where a shadow falls), the edge a little soft; the shadow side is the color darkened by its own
// tint (skin to a warm rose, not to grey), not the light's falloff.
fn toonDirect(L: vec3f, lightColor: vec3f, shadow: f32, N: vec3f, albedo: vec3f) {
  let lit = smoothstep(u_draw.toonThreshold - u_draw.toonSoft, u_draw.toonThreshold + u_draw.toonSoft, dot(N, L)) * smoothstep(0.3, 0.7, shadow);
  directDiffuse += lightColor * albedo * RECIPROCAL_PI * 0.9 * mix(u_draw.toonShade, vec3f(1.0), lit);
}
#endif

#ifdef USE_ENVMAP
fn getIBLIrradiance(normal: vec3f) -> vec3f {
  let worldNormal = transformNormalByInverseViewMatrix(normal, u_frame.viewMatrix);
  let envMapColor = textureCubeUV(t_env, u_draw.envMapRotation * worldNormal, 1.0);
  return PI * envMapColor.rgb * u_draw.envMapIntensity;
}

fn getIBLRadiance(viewDir: vec3f, normal: vec3f, roughness: f32) -> vec3f {
  var reflectVec = reflect(-viewDir, normal);
  reflectVec = normalize(mix(reflectVec, normal, pow4(roughness)));
  reflectVec = transformNormalByInverseViewMatrix(reflectVec, u_frame.viewMatrix);
  let envMapColor = textureCubeUV(t_env, u_draw.envMapRotation * reflectVec, roughness);
  return envMapColor.rgb * u_draw.envMapIntensity;
}
#endif
// What a shiny surface reflects of the light all round as the lights have it (over any environment map's): the ambient
// everywhere, and each hemisphere light's sky above its horizon and its ground below (the step whose irradiance falls
// off as the hemisphere light's does), the horizon sharp in a mirror and softer as the surface roughens; and the ground
// below the horizon lit by the lights from above as well (the hemisphere's ground is only what the ground throws back
// of the sky), as much of each as falls on level ground, given back as a common ground gives it (a fifth). As radiance:
// the irradiance a whole sky of it would give, over pi. (The diffuse has always taken the light all round; without it
// in the reflections too a metal, which has no diffuse color, was black but for its highlights and whatever bright the
// map had.)
fn getLightsRadiance(viewDir: vec3f, normal: vec3f, roughness: f32) -> vec3f {
  var reflectVec = reflect(-viewDir, normal);
  reflectVec = normalize(mix(reflectVec, normal, pow4(roughness)));
  var radiance = u_frame.ambientLightColor;
  let edge = mix(0.04, 1.0, roughness);
  #if NUM_HEMI_LIGHTS > 0
  for (var i = 0; i < NUM_HEMI_LIGHTS; i++) {
    let above = smoothstep(-edge, edge, dot(reflectVec, u_frame.hemiLightDirection[i].xyz));
    radiance += mix(u_frame.hemiLightGroundColor[i].xyz, u_frame.hemiLightSkyColor[i].xyz, above);
  }
  #endif
  #if NUM_DIR_LIGHTS > 0
  let up = normalize((u_frame.viewMatrix * vec4f(0.0, 1.0, 0.0, 0.0)).xyz);
  var sunlit = vec3f(0.0);
  for (var i = 0; i < NUM_DIR_LIGHTS; i++) {
    sunlit += u_frame.dirLightColor[i].xyz * saturate1(dot(u_frame.dirLightDirection[i].xyz, up));
  }
  radiance += 0.2 * sunlit * (1.0 - smoothstep(-edge, edge, dot(reflectVec, up)));
  #endif
  return radiance * RECIPROCAL_PI;
}
#include <fog>
#ifdef USE_LAMP_SHADOWS
#include <lamp_shadow>
#endif
#ifdef USE_WATER
#include <water>
#endif
#ifdef USE_MIRROR
#include <mirror>
#endif
#if NUM_POINT_LIGHTS > 0
fn getDistanceAttenuation(lightDistance: f32, cutoffDistance: f32, decayExponent: f32) -> f32 {
  var distanceFalloff = 1.0 / max(pow(lightDistance, decayExponent), 0.01);
  if (cutoffDistance > 0.0) {
    distanceFalloff *= pow2(saturate1(1.0 - pow4(lightDistance / cutoffDistance)));
  }
  return distanceFalloff;
}
#endif

#ifdef USE_STRANDS
// Hair's two highlights (Kajiya and Kay's model, as Scheuermann shifts it): light glancing off each
// strand's surface, white and tight, toward the root; and light that went into the strand and back out,
// colored by it and broader, toward the tip. Both run across the strands, not along them, as hair's do.
fn strandSpecular(L: vec3f, lightColor: vec3f, N: vec3f, V: vec3f, T: vec3f, jitter: f32, tint: vec3f) -> vec3f {
  let H = normalize(L + V);
  let T1 = normalize(T + N * (0.1 + jitter));
  let T2 = normalize(T - N * (0.12 - jitter));
  let d1 = dot(T1, H);
  let d2 = dot(T2, H);
  let s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), 260.0);
  let s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), 90.0);
  let lit = smoothstep(-0.15, 0.35, dot(N, L));
  return lightColor * lit * (0.035 * s1 + 0.18 * s2 * tint);
}
#endif

@fragment
fn fs(in: Varyings, @builtin(front_facing) frontFacing: bool) -> @location(0) vec4f {
  var diffuseColor = vec4f(u_draw.diffuse, u_draw.opacity);
  var totalEmissiveRadiance = u_draw.emissive;
  #ifdef USE_EMISSIVEMAP
  totalEmissiveRadiance *= textureSample(t_emissive, s_emissive, in.mapUv).rgb;
  #endif
  #ifdef EMISSIVE_SCATTER
  #ifdef USE_MAP
  {
    // Each repeat of the map (a window) by its own chance; the vertex color (a building's tint) shuffles them.
    #ifdef EMISSIVE_CELLS
    var seed = dot(floor(in.mapUv * EMISSIVE_CELLS), vec2f(12.9898, 78.233));
    #else
    var seed = dot(floor(in.mapUv), vec2f(12.9898, 78.233));
    #endif
    #if defined(USE_COLOR) || defined(USE_INSTANCING)
    seed += dot(in.color.rgb, vec3f(39.3, 11.1, 23.7)) * 17.0;
    #endif
    let on = fract(sin(seed) * 43758.5453);
    let bright = fract(sin(seed * 1.7 + 3.1) * 24634.6345);
    totalEmissiveRadiance *= step(on, EMISSIVE_SCATTER) * (0.6 + 0.8 * bright);
  }
  #endif
  #endif
  #ifdef USE_MAP
  #ifdef USE_ANTITILE
  diffuseColor *= untiled(t_map, s_map, in.mapUv, dpdx(in.mapUv), dpdy(in.mapUv));
  // And the whole drifts a little lighter and darker over tens of tiles, as a real surface weathers.
  diffuseColor = vec4f(diffuseColor.rgb * (0.86 + 0.28 * antiTileNoise(in.mapUv * 0.045 + 17.0)), diffuseColor.a);
  #else
  diffuseColor *= textureSample(t_map, s_map, in.mapUv);
  #endif
  #endif
  #if defined(USE_COLOR) || defined(USE_INSTANCING)
  diffuseColor *= in.color;
  #endif
  #ifdef USE_ALPHATEST
  #ifdef USE_MAP
  #ifndef MAP_KEEPS_COVER
  // A mip averages thin texels away; scaled back up by how far down the chain this lookup is, a
  // strand keeps the coverage it had up close.
  let texel = in.mapUv * vec2f(textureDimensions(t_map, 0));
  let tdx = dpdx(texel);
  let tdy = dpdy(texel);
  let mipLevel = max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
  diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + mipLevel * 0.25));
  #endif
  #endif
  if (diffuseColor.a < ALPHA_TEST) {
    discard;
  }
  #endif
  var roughnessFactor = u_draw.roughness;
  #ifdef USE_DETAILMAP
  // The detail map's g: rougher or glossier than the material, 0.5 as it is.
  roughnessFactor *= textureSample(t_detail, s_detail, in.mapUv).y * 2.0;
  #endif
  var metalnessFactor = u_draw.metalness;
  #ifdef USE_ORMMAP
  let orm = textureSample(t_orm, s_orm, in.mapUv).rgb;
  var occlusion = mix(1.0, orm.r, u_draw.center.y);
  roughnessFactor *= orm.g;
  metalnessFactor *= orm.b;
  #endif

  let faceDirection = select(-1.0, 1.0, frontFacing);
  #ifdef FLAT_SHADED
  let fdx = dpdx(in.viewPosition);
  let fdy = dFdy3(in.viewPosition);
  var normal = normalize(cross(fdx, fdy));
  #else
  var normal = normalize(in.normal);
  #ifdef DOUBLE_SIDED
  normal *= faceDirection;
  #endif
  #endif
  let nonPerturbedNormal = normal;
  #ifdef USE_NORMALMAP
  #ifdef DOUBLE_SIDED
  normal = bakedNormal(-in.viewPosition, normal, in.mapUv, faceDirection);
  #else
  normal = bakedNormal(-in.viewPosition, normal, in.mapUv, 1.0);
  #endif
  #endif
  #ifdef USE_BUMPMAP
  #ifdef USE_MAPUV
  normal = perturbNormalArb(-in.viewPosition, normal, dHdxy_fwd(in.bumpMapUv, in.mapUv), faceDirection);
  #else
  normal = perturbNormalArb(-in.viewPosition, normal, dHdxy_fwd(in.bumpMapUv, in.bumpMapUv), faceDirection);
  #endif
  #endif
  let clearcoatNormal = nonPerturbedNormal;
  #ifdef USE_WATER
  {
    let wet = vec4f(u_draw.toonShade, u_draw.toonThreshold);
    let time = u_frame.lampShadowShape.z;
    let ground = (u_frame.cameraPosition + (vec4f(-in.viewPosition, 0.0) * u_frame.viewMatrix).xyz).xz;
    let up = (u_frame.viewMatrix * vec4f(0.0, 1.0, 0.0, 0.0)).xyz;
    let level = smoothstep(0.9, 0.985, dot(nonPerturbedNormal, up));
    var low = 0.5;
    var damp = wet.x;
    var still = 0.0; // how far its surface is water's own, still and level
    #ifdef USE_BUMPMAP
    #ifdef USE_ANTITILE
    low = untiled(t_bump, s_bump, in.bumpMapUv, dpdx(in.bumpMapUv), dpdy(in.bumpMapUv)).x;
    #else
    low = textureSample(t_bump, s_bump, in.bumpMapUv).x;
    #endif
    #endif
    let dx = dpdx(ground);
    let dy = dpdy(ground);
    let pixel = sqrt(max(dot(dx, dx), dot(dy, dy)));
    if (wet.y > 0.0) {
      let deep = waterLie(ground / wet.w) + (0.5 - low) * 0.12;
      let brim = mix(0.95, 0.05, wet.y);
      still = level * smoothstep(brim, brim + 0.07, deep);
      // It is wetter toward the water's edge.
      damp = max(damp, level * smoothstep(brim - 0.22, brim, deep));
    }
    // Water fills the pores and takes the light in: darker, and of a deeper color.
    let soaked = damp * (1.0 - metalnessFactor);
    diffuseColor = vec4f(mix(diffuseColor.rgb, pow(max(diffuseColor.rgb, vec3f(0.0)), vec3f(1.12)) * 0.52, soaked) * mix(1.0, 0.8, still), diffuseColor.a);
    roughnessFactor = mix(mix(roughnessFactor, min(roughnessFactor, 0.3), damp), 0.03, still);
    normal = normalize(mix(normal, nonPerturbedNormal, max(damp * 0.45, still)));
    var slope = (vec2f(waterNoise(ground * 1.7 + time * 0.35), waterNoise(ground * 1.7 + vec2f(41.0, 13.0) - time * 0.3)) - 0.5) * 0.012 * still;
    if (wet.z > 0.0 && level > 0.0) {
      let seen = level * max(still, damp * 0.35) * (1.0 - smoothstep(0.008, 0.05, pixel));
      if (seen > 0.0) { slope += (waterRings(ground, 0.31, wet.z, 0.0) + waterRings(ground + 7.77, 0.19, wet.z, 53.0) * 0.7 + waterRings(ground + 3.1, 0.47, wet.z, 91.0)) * 0.2 * seen; }
    }
    normal = normalize(normal + (u_frame.viewMatrix * vec4f(slope.x, 0.0, slope.y, 0.0)).xyz);
    // Grain finer than a pixel is a rougher shine, not a glitter (Kaplanyan's filter).
    let nx = dpdx(normal);
    let ny = dpdy(normal);
    roughnessFactor = sqrt(sqrt(pow4(roughnessFactor) + min((dot(nx, nx) + dot(ny, ny)) * 0.5, 0.12)));
  }
  #endif
  #ifdef USE_STRANDS
  // Which way the strand runs here (the texture's v), from how the place and the UV change across the pixel.
  let sq0 = dpdx(-in.viewPosition);
  let sq1 = dFdy3(-in.viewPosition);
  let sst0 = dpdx(in.mapUv);
  let sst1 = dFdy2(in.mapUv);
  var strand = cross(sq1, normal) * sst0.y + cross(normal, sq0) * sst1.y;
  strand *= inverseSqrt(max(dot(strand, strand), 1e-20));
  // Each strand's highlight a little off its neighbors', by its own shade in the texture.
  let strandJitter = (textureSample(t_map, s_map, in.mapUv).g - 0.9) * 0.5;
  // The second highlight has been through the strand: it is the hair's own color, as bright as the hair is.
  let strandTint = diffuseColor.rgb;
  #endif

  var material: PhysicalMaterial;
  material.diffuseColor = diffuseColor.rgb;
  material.diffuseContribution = diffuseColor.rgb * (1.0 - metalnessFactor);
  material.metalness = metalnessFactor;
  let dxy = max(abs(dpdx(nonPerturbedNormal)), abs(dFdy3(nonPerturbedNormal)));
  let geometryRoughness = max(max(dxy.x, dxy.y), dxy.z);
  material.roughness = max(roughnessFactor, 0.0525);
  material.roughness += geometryRoughness;
  material.roughness = min(material.roughness, 1.0);
  #ifdef PHYSICAL
  material.ior = u_draw.ior;
  let specularIntensityFactor = u_draw.specularIntensity;
  let specularColorFactor = u_draw.specularColor;
  material.specularF90 = mix(specularIntensityFactor, 1.0, metalnessFactor);
  material.specularColor = min(pow2((material.ior - 1.0) / (material.ior + 1.0)) * specularColorFactor, vec3f(1.0)) * specularIntensityFactor;
  material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);
  #else
  material.specularColor = vec3f(0.04);
  material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);
  material.specularF90 = 1.0;
  #endif
  #ifdef USE_CLEARCOAT
  material.clearcoat = u_draw.clearcoat;
  material.clearcoatRoughness = u_draw.clearcoatRoughness;
  material.clearcoatF0 = vec3f(0.04);
  material.clearcoatF90 = 1.0;
  material.clearcoat = saturate1(material.clearcoat);
  material.clearcoatRoughness = max(material.clearcoatRoughness, 0.0525);
  material.clearcoatRoughness += geometryRoughness;
  material.clearcoatRoughness = min(material.clearcoatRoughness, 1.0);
  #endif
  #ifdef USE_IRIDESCENCE
  material.iridescence = u_draw.iridescence;
  material.iridescenceIOR = u_draw.iridescenceIOR;
  material.iridescenceThickness = u_draw.iridescenceThicknessMaximum;
  #endif
  #ifdef USE_SHEEN
  material.sheenColor = u_draw.sheenColor;
  material.sheenRoughness = clamp(u_draw.sheenRoughness, 0.0001, 1.0);
  #endif

  let geometryPosition = -in.viewPosition;
  let geometryNormal = normal;
  let geometryViewDir = select(normalize(in.viewPosition), vec3f(0.0, 0.0, 1.0), u_frame.isOrthographic > 0.5);
  #ifdef USE_CLEARCOAT
  let geometryClearcoatNormal = clearcoatNormal;
  #else
  let geometryClearcoatNormal = vec3f(0.0);
  #endif

  #ifdef USE_IRIDESCENCE
  let dotNVi = saturate1(dot(normal, geometryViewDir));
  if (material.iridescenceThickness == 0.0) {
    material.iridescence = 0.0;
  } else {
    material.iridescence = saturate1(material.iridescence);
  }
  if (material.iridescence > 0.0) {
    let iridescenceFresnelDielectric = evalIridescence(1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor);
    let iridescenceFresnelMetallic = evalIridescence(1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor);
    material.iridescenceFresnel = mix(iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness);
    material.iridescenceF0Dielectric = Schlick_to_F0(iridescenceFresnelDielectric, 1.0, dotNVi);
    material.iridescenceF0Metallic = Schlick_to_F0(iridescenceFresnelMetallic, 1.0, dotNVi);
  }
  #endif

  let dotNVms = saturate1(dot(geometryNormal, geometryViewDir));
  material.dfg = textureSampleLevel(t_dfg, s_linear, vec2f(material.roughness, dotNVms), 0.0).rg;
  #if NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0
  let EssMs = material.dfg.x + material.dfg.y;
  material.multiScatteringCompensation = 1.0 + material.specularColorBlended * (1.0 / EssMs - 1.0);
  #endif

  #if NUM_POINT_LIGHTS > 0
  for (var i = 0; i < NUM_POINT_LIGHTS; i++) {
    let lVector = u_frame.pointLightPosition[i].xyz - geometryPosition;
    let lightDirection = normalize(lVector);
    let lightDistance = length(lVector);
    if (u_frame.pointLightPosition[i].w > 0.0 && lightDistance >= u_frame.pointLightPosition[i].w) { continue; }
    var lightColor = u_frame.pointLightColor[i].xyz;
    lightColor *= getDistanceAttenuation(lightDistance, u_frame.pointLightPosition[i].w, u_frame.pointLightColor[i].w);
    #if NUM_SPOT_LIGHTS > 0
    if (i < NUM_SPOT_LIGHTS) { lightColor *= smoothstep(u_frame.spotLightCone[i].w, u_frame.spotLightWhole[i].x, dot(lightDirection, u_frame.spotLightCone[i].xyz)); }
    #ifdef USE_LAMP_SHADOWS
    if (i < NUM_SPOT_LIGHTS && u_draw.receiveShadow > 0.5 && dot(lightColor, lightColor) > 0.0) {
      let whole = u_frame.spotLightWhole[i];
      lightColor *= lampShadow(vec4f(whole.y - 1.0, whole.z, whole.w, u_frame.lampShadowNear[u32(max(whole.y - 1.0, 0.0))]), geometryPosition, nonPerturbedNormal, lightDistance);
    }
    #endif
    #endif
    #ifdef USE_TOON
    toonDirect(lightDirection, lightColor, 1.0, geometryNormal, material.diffuseContribution);
    #else
    RE_Direct_Physical(lightDirection, lightColor, geometryNormal, geometryViewDir, geometryClearcoatNormal, material);
    #endif
    #ifdef USE_SUBSURFACE
    directDiffuse += subsurfaceScatter(lightDirection, lightColor, nonPerturbedNormal, material.diffuseContribution);
    #endif
    #ifdef USE_STRANDS
    directSpecular += strandSpecular(lightDirection, lightColor, geometryNormal, geometryViewDir, strand, strandJitter, strandTint);
    #endif
  }
  #endif

  #if NUM_DIR_LIGHT_SHADOWS > 0
  let shadow = select(1.0, directionalShadow(in.shadowCoord), u_draw.receiveShadow > 0.5);
  #endif
  #if NUM_DIR_LIGHTS > 0
  for (var i = 0; i < NUM_DIR_LIGHTS; i++) {
    var lightColor = u_frame.dirLightColor[i].xyz;
    #ifdef USE_TOON
    // (The shadow cut as the light's own edge is: the cel shading takes it whole.)
    var toonShadow = 1.0;
    #if NUM_DIR_LIGHT_SHADOWS > 0
    if (i == 0) { toonShadow = shadow; }
    #endif
    toonDirect(u_frame.dirLightDirection[i].xyz, lightColor, toonShadow, geometryNormal, material.diffuseContribution);
    #else
    #if NUM_DIR_LIGHT_SHADOWS > 0
    if (i == 0) { lightColor *= shadow; }
    #endif
    RE_Direct_Physical(u_frame.dirLightDirection[i].xyz, lightColor, geometryNormal, geometryViewDir, geometryClearcoatNormal, material);
    #endif
    #ifdef USE_SUBSURFACE
    directDiffuse += subsurfaceScatter(u_frame.dirLightDirection[i].xyz, lightColor, nonPerturbedNormal, material.diffuseContribution);
    #endif
    #ifdef USE_STRANDS
    directSpecular += strandSpecular(u_frame.dirLightDirection[i].xyz, lightColor, geometryNormal, geometryViewDir, strand, strandJitter, strandTint);
    #endif
  }
  #endif

  var iblIrradiance = vec3f(0.0);
  var irradiance = u_frame.ambientLightColor;
  // The normal the light all round is taken by: the form's own, or under cel shading one turned mostly to the eye,
  // so that it lifts the whole form evenly and draws no soft gradient over the flat tones.
  var indirectNormal = geometryNormal;
  #ifdef USE_TOON
  indirectNormal = normalize(mix(geometryNormal, geometryViewDir, 0.75));
  #endif
  #if NUM_HEMI_LIGHTS > 0
  for (var i = 0; i < NUM_HEMI_LIGHTS; i++) {
    let dotNL = dot(indirectNormal, u_frame.hemiLightDirection[i].xyz);
    let hemiDiffuseWeight = 0.5 * dotNL + 0.5;
    irradiance += mix(u_frame.hemiLightGroundColor[i].xyz, u_frame.hemiLightSkyColor[i].xyz, hemiDiffuseWeight);
  }
  #endif

  var radiance = vec3f(0.0);
  var clearcoatRadiance = vec3f(0.0);
  #ifdef USE_ENVMAP
  iblIrradiance += getIBLIrradiance(indirectNormal);
  #ifndef USE_TOON
  radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
  #endif
  #ifdef USE_CLEARCOAT
  clearcoatRadiance += getIBLRadiance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness);
  #endif
  #endif
  #ifndef USE_TOON
  // The lights all round reflected too, and the light taken from them (diffuse, and reflected more than once)
  // reckoned with an environment's, below.
  radiance += getLightsRadiance(geometryViewDir, geometryNormal, material.roughness);
  #ifdef USE_CLEARCOAT
  clearcoatRadiance += getLightsRadiance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness);
  #endif
  iblIrradiance += irradiance;
  irradiance = vec3f(0.0);
  #ifdef USE_MIRROR
  // What is there to be seen in it, over what the light all round would be. (A clear coat has it, where there is one.)
  #ifdef USE_CLEARCOAT
  let seenIn = mirrored(geometryPosition, geometryClearcoatNormal, geometryViewDir, material.clearcoatRoughness, in.position.xy);
  clearcoatRadiance = mix(clearcoatRadiance, seenIn.rgb, seenIn.a);
  #else
  let seenIn = mirrored(geometryPosition, geometryNormal, geometryViewDir, material.roughness, in.position.xy);
  radiance = mix(radiance, seenIn.rgb, seenIn.a);
  #endif
  #endif
  #endif

  RE_IndirectDiffuse_Physical(irradiance, indirectNormal, geometryViewDir, material);
  #ifdef USE_TOON
  // The diffuse light all round, as the physical model would have it with no reflection taken from it.
  indirectDiffuse += iblIrradiance * BRDF_Lambert(material.diffuseContribution);
  // A rim of light round the edge of the form, where it turns from the eye.
  totalEmissiveRadiance += u_draw.toonRim * smoothstep(0.32, 0.22, saturate1(dot(geometryNormal, geometryViewDir)));
  #else
  RE_IndirectSpecular_Physical(radiance, iblIrradiance, clearcoatRadiance, geometryNormal, geometryViewDir, geometryClearcoatNormal, material);
  #endif

  #if defined(USE_OPENMAP) && !defined(USE_TOON)
  // (What the picture shows to be shut in, picture.js, as well as what the map says is.)
  let open_ = textureLoad(t_open, vec2i(in.position.xy), 0).r;
  #ifdef USE_ORMMAP
  occlusion = min(occlusion, open_);
  #else
  let occlusion = open_;
  #endif
  #endif
  #if defined(USE_ORMMAP) || (defined(USE_OPENMAP) && !defined(USE_TOON))
  // What is shut in takes less of the light all round: the diffuse by the occlusion itself, the reflections by how much
  // of their cone it closes (Lagarde and de Rousiers), a glossy one less than a rough one.
  indirectDiffuse *= occlusion;
  let specularOcclusion = saturate1(pow(dotNVms + occlusion, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + occlusion);
  indirectSpecular *= specularOcclusion;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= specularOcclusion;
  #endif
  #ifdef USE_SHEEN
  sheenSpecularIndirect *= occlusion;
  #endif
  #endif

  var totalDiffuse = directDiffuse + indirectDiffuse;
  let totalSpecular = directSpecular + indirectSpecular;

  #ifdef USE_TRANSMISSION
  material.transmission = u_draw.transmission;
  material.transmissionAlpha = 1.0;
  material.thickness = u_draw.thickness;
  material.attenuationDistance = u_draw.attenuationDistance;
  material.attenuationColor = u_draw.attenuationColor;
  let pos = in.worldPosition;
  let v = normalize(u_frame.cameraPosition - pos);
  let n = transformNormalByInverseViewMatrix(normal, u_frame.viewMatrix);
  let transmitted = getIBLVolumeRefraction(
    n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
    pos, u_draw.modelMatrix, u_frame.viewMatrix, u_frame.glProjectionMatrix, material.ior, material.thickness,
    material.attenuationColor, material.attenuationDistance);
  material.transmissionAlpha = mix(material.transmissionAlpha, transmitted.a, material.transmission);
  totalDiffuse = mix(totalDiffuse, transmitted.rgb, material.transmission);
  #endif

  var outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
  #ifdef USE_SHEEN
  outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
  #endif
  #ifdef USE_CLEARCOAT
  let dotNVcc = saturate1(dot(geometryClearcoatNormal, geometryViewDir));
  let Fcc = F_Schlick(material.clearcoatF0, material.clearcoatF90, dotNVcc);
  outgoingLight = outgoingLight * (1.0 - material.clearcoat * Fcc) + (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat;
  #endif

  #ifdef OPAQUE
  diffuseColor.a = 1.0;
  #endif
  #ifdef USE_TRANSMISSION
  diffuseColor.a *= material.transmissionAlpha;
  #endif
  // Fog: into the haze with distance (nothing where the scene has none).
  outgoingLight = mix(outgoingLight, u_frame.fogColor, fogAmount(-in.viewPosition));
  return linearToOutputTexel(vec4f(outgoingLight, diffuseColor.a));
}
`;
