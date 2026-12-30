export default `// MeshStandardMaterial and MeshPhysicalMaterial: the physically based model (adapted from three.js; see LICENSE).

#ifdef PHYSICAL
  #define IOR
  #define USE_SPECULAR
#endif

#include <common>
#include <output>

uniform mat4 viewMatrix;
uniform mat4 modelMatrix;
uniform mat4 projectionMatrix;
uniform vec3 cameraPosition;
uniform bool isOrthographic;
uniform bool receiveShadow;

uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
  uniform float ior;
#endif
#ifdef USE_SPECULAR
  uniform float specularIntensity;
  uniform vec3 specularColor;
#endif
#ifdef USE_CLEARCOAT
  uniform float clearcoat;
  uniform float clearcoatRoughness;
#endif
#ifdef USE_IRIDESCENCE
  uniform float iridescence;
  uniform float iridescenceIOR;
  uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
  uniform vec3 sheenColor;
  uniform float sheenRoughness;
#endif
#ifdef USE_TRANSMISSION
  uniform float transmission;
  uniform float thickness;
  uniform float attenuationDistance;
  uniform vec3 attenuationColor;
  in vec3 vWorldPosition;
#endif

in vec3 vViewPosition;
#ifndef FLAT_SHADED
  in vec3 vNormal;
#endif
#if defined( USE_COLOR ) || defined( USE_INSTANCING )
  in vec4 vColor;
#endif
#ifdef USE_MAP
  uniform sampler2D map;
#endif
#ifdef USE_MAPUV
  in vec2 vMapUv;
#endif
#ifdef USE_ORMMAP
  uniform sampler2D ormMap;
  uniform float aoMapIntensity;
#endif
#ifdef USE_NORMALMAP
  uniform sampler2D normalMap;
  uniform float normalScale;

  // A baked normal, from the frame the surface and its UVs make across the pixel (scripts/hero/maps.py bakes to this very
  // frame, so nothing is lost between them, and a mirrored half needs no tangents of its own).
  vec3 bakedNormal( vec3 surf_pos, vec3 N, vec2 uv, float side ) {
    vec3 q0 = dFdx( surf_pos ), q1 = dFdy( surf_pos );
    vec2 st0 = dFdx( uv ), st1 = dFdy( uv );
    vec3 q1perp = cross( q1, N ), q0perp = cross( N, q0 );
    vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
    float det = max( dot( T, T ), dot( B, B ) );
    float scale = det < 1e-30 ? 0.0 : inversesqrt( det ); // (not == 0.0: of the edge of a sliver it is next to nothing, and its root past all numbers)
    vec3 n = texture( normalMap, uv ).xyz * 2.0 - 1.0;
    n.xy *= normalScale * side;
    return normalize( T * ( n.x * scale ) + B * ( n.y * scale ) + N * n.z );
  }
#endif
#ifdef USE_EMISSIVEMAP
  uniform sampler2D emissiveMap;
#endif
#ifdef USE_DETAILMAP
  uniform sampler2D detailMap;
  uniform float detailScale;
#endif
#ifdef USE_ANTITILE
  // A tile repeated over a street or a lawn shows as a grid from any height. Here each lookup takes the tile twice,
  // shifted by amounts a slow noise picks (one of eight), and blends them: the pattern never lines up the same way
  // twice, and the mip level follows the true layout, so there are no seams (after Inigo Quilez's texture repetition).
  float antiTileHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float antiTileNoise( vec2 p ) {
    vec2 i = floor( p ), f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( antiTileHash( i ), antiTileHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( antiTileHash( i + vec2( 0.0, 1.0 ) ), antiTileHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
  }
  vec4 untiled( sampler2D s, vec2 uv, vec2 dx, vec2 dy ) {
    float l = antiTileNoise( uv * 0.37 ) * 8.0;
    float ia = floor( l ), f = fract( l );
    vec2 offA = sin( vec2( 3.0, 7.0 ) * ia ), offB = sin( vec2( 3.0, 7.0 ) * ( ia + 1.0 ) );
    return mix( textureGrad( s, uv + offA, dx, dy ), textureGrad( s, uv + offB, dx, dy ), smoothstep( 0.2, 0.8, f ) );
  }
  #define TILED( s, uv ) untiled( s, uv, dFdx( uv ), dFdy( uv ) )
#else
  #define TILED( s, uv ) texture( s, uv )
#endif
#ifdef USE_SUBSURFACE
  uniform vec3 subsurfaceColor;

  // Light carried under the surface past where it falls: each color wrapped round the form as far as
  // it travels (skin's red furthest), over the smooth shape, not the pores'.
  vec3 subsurfaceScatter( vec3 L, vec3 lightColor, vec3 N, vec3 albedo ) {
    float nl = dot( N, L );
    vec3 wrapped = clamp( ( nl + subsurfaceColor ) / ( 1.0 + subsurfaceColor ), 0.0, 1.0 );
    return lightColor * albedo * RECIPROCAL_PI * ( wrapped - clamp( nl, 0.0, 1.0 ) );
  }
#endif
#ifdef USE_BUMPMAP
  uniform sampler2D bumpMap;
  uniform float bumpScale;
  in vec2 vBumpMapUv;

  vec2 dHdxy_fwd() {
    vec2 dSTdx = dFdx( vBumpMapUv );
    vec2 dSTdy = dFdy( vBumpMapUv );
    float Hll = bumpScale * TILED( bumpMap, vBumpMapUv ).x;
    float dBx = bumpScale * TILED( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
    float dBy = bumpScale * TILED( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
    vec2 dH = vec2( dBx, dBy );
    #ifdef USE_DETAILMAP
      // The detail map, on the color map's layout: how much of the fine bump shows here (b), and a
      // relief of its own (r) for what the tile cannot hold: creases, wrinkles, folds.
      vec3 detail = texture( detailMap, vMapUv ).xyz;
      dH *= detail.z;
      dH += detailScale * ( vec2( texture( detailMap, vMapUv + dFdx( vMapUv ) ).x, texture( detailMap, vMapUv + dFdy( vMapUv ) ).x ) - detail.x );
    #endif
    return dH;
  }

  vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
    // Detail heights are in world units. Preserve the pixel footprint so
    // their slope is independent of camera distance. Legacy bumps use pixels.
    #ifdef USE_DETAILMAP
    vec3 vSigmaX = dFdx( surf_pos.xyz );
    vec3 vSigmaY = dFdy( surf_pos.xyz );
    #else
    vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
    vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
    #endif
    vec3 vN = surf_norm;
    vec3 R1 = cross( vSigmaY, vN );
    vec3 R2 = cross( vN, vSigmaX );
    float fDet = dot( vSigmaX, R1 ) * faceDirection;
    vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
    return normalize( abs( fDet ) * surf_norm - vGrad );
  }
#endif

uniform sampler2D dfgLUT;
uniform vec3 ambientLightColor;
#include <fog>
#ifdef USE_OPENMAP
  uniform sampler2D openMap;
#endif
#if NUM_SPOT_LIGHTS > 0
  uniform vec4 spotLightCone[ NUM_SPOT_LIGHTS ];
  uniform float spotLightWhole[ NUM_SPOT_LIGHTS ];
#endif
#if NUM_DIR_LIGHTS > 0
  uniform vec3 directionalLightDirection[ NUM_DIR_LIGHTS ];
  uniform vec3 directionalLightColor[ NUM_DIR_LIGHTS ];
#endif
#if NUM_POINT_LIGHTS > 0
  uniform vec3 pointLightPosition[ NUM_POINT_LIGHTS ];
  uniform vec3 pointLightColor[ NUM_POINT_LIGHTS ];
  uniform float pointLightDistance[ NUM_POINT_LIGHTS ];
  uniform float pointLightDecay[ NUM_POINT_LIGHTS ];

  float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
    float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
    if ( cutoffDistance > 0.0 ) {
      distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
    }
    return distanceFalloff;
  }
#endif
#if NUM_HEMI_LIGHTS > 0
  uniform vec3 hemisphereLightDirection[ NUM_HEMI_LIGHTS ];
  uniform vec3 hemisphereLightSkyColor[ NUM_HEMI_LIGHTS ];
  uniform vec3 hemisphereLightGroundColor[ NUM_HEMI_LIGHTS ];
#endif

#ifdef USE_TOON
  uniform vec3 toonShade;
  uniform float toonThreshold;
  uniform float toonSoft;
  uniform vec3 toonRim;

  // Cel shading, as anime is drawn: a light falls on the form or it does not, in two flat tones split where the
  // form turns from it (and where a shadow falls), the edge a little soft; the shadow side is the color darkened by
  // its own tint (skin to a warm rose, not to grey), not the light's falloff.
  void toonDirect( vec3 L, vec3 lightColor, float shadow, vec3 N, vec3 albedo, inout ReflectedLight light ) {
    float lit = smoothstep( toonThreshold - toonSoft, toonThreshold + toonSoft, dot( N, L ) ) * smoothstep( 0.3, 0.7, shadow );
    light.directDiffuse += lightColor * albedo * RECIPROCAL_PI * 0.9 * mix( toonShade, vec3( 1.0 ), lit );
  }
#endif
#ifdef USE_ENVMAP
  uniform sampler2D envMap;
  uniform float envMapIntensity;
  uniform mat3 envMapRotation;
  #include <cube_uv>

  vec3 getIBLIrradiance( const in vec3 normal ) {
    vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
    vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
    return PI * envMapColor.rgb * envMapIntensity;
  }

  vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
    vec3 reflectVec = reflect( - viewDir, normal );
    reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
    reflectVec = transformNormalByInverseViewMatrix( reflectVec, viewMatrix );
    vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
    return envMapColor.rgb * envMapIntensity;
  }
#endif

  // What a shiny surface reflects of the light all round as the lights have it (over any environment map's): the
  // ambient everywhere, and each hemisphere light's sky above its horizon and its ground below (the step whose
  // irradiance falls off as the hemisphere light's does), the horizon sharp in a mirror and softer as the surface
  // roughens; and the ground below the horizon lit by the lights from above as well (the hemisphere's ground is only
  // what the ground throws back of the sky), as much of each as falls on level ground, given back as a common ground
  // gives it (a fifth). As radiance: the irradiance a whole sky of it would give, over pi. (The diffuse has always
  // taken the light all round; without it in the reflections too a metal, which has no diffuse color, was black but
  // for its highlights and whatever bright the map had.)
  vec3 getLightsRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
    vec3 reflectVec = reflect( - viewDir, normal );
    reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
    vec3 radiance = ambientLightColor;
    float edge = mix( 0.04, 1.0, roughness );
    #if NUM_HEMI_LIGHTS > 0
      for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
        float above = smoothstep( - edge, edge, dot( reflectVec, hemisphereLightDirection[ i ] ) );
        radiance += mix( hemisphereLightGroundColor[ i ], hemisphereLightSkyColor[ i ], above );
      }
    #endif
    #if NUM_DIR_LIGHTS > 0
      vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
      vec3 sunlit = vec3( 0.0 );
      for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) sunlit += directionalLightColor[ i ] * saturate( dot( directionalLightDirection[ i ], up ) );
      radiance += 0.2 * sunlit * ( 1.0 - smoothstep( - edge, edge, dot( reflectVec, up ) ) );
    #endif
    return radiance * RECIPROCAL_PI;
  }

#include <iridescence>
#include <physical_lighting>
#include <transmission>
#include <shadow_pars_fragment>

out highp vec4 pc_fragColor;

#ifdef USE_STRANDS
  // Hair's two highlights (Kajiya and Kay's model, as Scheuermann shifts it): light glancing off each
  // strand's surface, white and tight, toward the root; and light that went into the strand and back out,
  // colored by it and broader, toward the tip. Both run across the strands, not along them, as hair's do.
  vec3 strandSpecular( vec3 L, vec3 lightColor, vec3 N, vec3 V, vec3 T, float jitter, vec3 tint ) {
    vec3 H = normalize( L + V );
    vec3 T1 = normalize( T + N * ( 0.1 + jitter ) ), T2 = normalize( T - N * ( 0.12 - jitter ) );
    float d1 = dot( T1, H ), d2 = dot( T2, H );
    float s1 = pow( sqrt( max( 0.0, 1.0 - d1 * d1 ) ), 260.0 );
    float s2 = pow( sqrt( max( 0.0, 1.0 - d2 * d2 ) ), 90.0 );
    float lit = smoothstep( -0.15, 0.35, dot( N, L ) );
    return lightColor * lit * ( 0.035 * s1 + 0.18 * s2 * tint );
  }
#endif

#include <lamp_shadow>
#include <water>
#include <mirror>
void main() {
  vec4 diffuseColor = vec4( diffuse, opacity );
  ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
  vec3 totalEmissiveRadiance = emissive;
  #ifdef USE_EMISSIVEMAP
    totalEmissiveRadiance *= texture( emissiveMap, vMapUv ).rgb;
  #endif
  #if defined( EMISSIVE_SCATTER ) && defined( USE_MAP )
    {
      // Each repeat of the map (a window) by its own chance; the vertex color (a building's tint) shuffles them.
      #ifdef EMISSIVE_CELLS
        float seed = dot( floor( vMapUv * EMISSIVE_CELLS ), vec2( 12.9898, 78.233 ) );
      #else
        float seed = dot( floor( vMapUv ), vec2( 12.9898, 78.233 ) );
      #endif
      #if defined( USE_COLOR ) || defined( USE_INSTANCING )
        seed += dot( vColor.rgb, vec3( 39.3, 11.1, 23.7 ) ) * 17.0;
      #endif
      float on = fract( sin( seed ) * 43758.5453 ), bright = fract( sin( seed * 1.7 + 3.1 ) * 24634.6345 );
      totalEmissiveRadiance *= step( on, EMISSIVE_SCATTER ) * ( 0.6 + 0.8 * bright );
    }
  #endif

  #ifdef USE_MAP
    diffuseColor *= TILED( map, vMapUv );
    #ifdef USE_ANTITILE
      // And the whole drifts a little lighter and darker over tens of tiles, as a real surface weathers.
      diffuseColor.rgb *= 0.86 + 0.28 * antiTileNoise( vMapUv * 0.045 + 17.0 );
    #endif
  #endif
  #if defined( USE_COLOR ) || defined( USE_INSTANCING )
    diffuseColor *= vColor;
  #endif
  #ifdef USE_ALPHATEST
    #if defined( USE_MAP ) && !defined( MAP_KEEPS_COVER )
      // A mip averages thin texels away; scaled back up by how far down the chain this lookup is, a
      // strand keeps the coverage it had up close.
      vec2 texel = vMapUv * vec2( textureSize( map, 0 ) );
      vec2 tdx = dFdx( texel ), tdy = dFdy( texel );
      float mipLevel = max( 0.0, 0.5 * log2( max( dot( tdx, tdx ), dot( tdy, tdy ) ) ) );
      diffuseColor.a = min( 1.0, diffuseColor.a * ( 1.0 + mipLevel * 0.25 ) );
    #endif
    if ( diffuseColor.a < ALPHA_TEST ) discard;
  #endif
  float roughnessFactor = roughness;
  #ifdef USE_DETAILMAP
    // The detail map's g: rougher or glossier than the material, 0.5 as it is.
    roughnessFactor *= texture( detailMap, vMapUv ).y * 2.0;
  #endif
  float metalnessFactor = metalness;
  #ifdef USE_ORMMAP
    vec3 orm = texture( ormMap, vMapUv ).rgb;
    float occlusion = mix( 1.0, orm.r, aoMapIntensity );
    roughnessFactor *= orm.g;
    metalnessFactor *= orm.b;
  #endif

  float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
  #ifdef FLAT_SHADED
    vec3 fdx = dFdx( vViewPosition );
    vec3 fdy = dFdy( vViewPosition );
    vec3 normal = normalize( cross( fdx, fdy ) );
  #else
    vec3 normal = normalize( vNormal );
    #ifdef DOUBLE_SIDED
      normal *= faceDirection;
    #endif
  #endif
  vec3 nonPerturbedNormal = normal;
  #ifdef USE_NORMALMAP
    #ifdef DOUBLE_SIDED
      normal = bakedNormal( - vViewPosition, normal, vMapUv, faceDirection );
    #else
      normal = bakedNormal( - vViewPosition, normal, vMapUv, 1.0 );
    #endif
  #endif
  #ifdef USE_BUMPMAP
    normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
  #endif
  #ifdef USE_CLEARCOAT
    vec3 clearcoatNormal = nonPerturbedNormal;
  #endif
  #ifdef USE_WATER
  {
    vec2 ground = ( cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz ).xz;
    vec3 up = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz;
    float level = smoothstep( 0.9, 0.985, dot( nonPerturbedNormal, up ) ), low = 0.5, damp = wet.x, still = 0.0; // (how far its surface is water's own, still and level)
    #ifdef USE_BUMPMAP
      low = TILED( bumpMap, vBumpMapUv ).x;
    #endif
    if ( wet.y > 0.0 ) {
      float deep = waterLie( ground / wet.w ) + ( 0.5 - low ) * 0.12, brim = mix( 0.95, 0.05, wet.y );
      still = level * smoothstep( brim, brim + 0.07, deep );
      // It is wetter toward the water's edge.
      damp = max( damp, level * smoothstep( brim - 0.22, brim, deep ) );
    }
    // Water fills the pores and takes the light in: darker, and of a deeper color.
    float soaked = damp * ( 1.0 - metalnessFactor );
    diffuseColor.rgb = mix( diffuseColor.rgb, pow( diffuseColor.rgb, vec3( 1.12 ) ) * 0.52, soaked ) * mix( 1.0, 0.8, still );
    roughnessFactor = mix( mix( roughnessFactor, min( roughnessFactor, 0.3 ), damp ), 0.03, still );
    normal = normalize( mix( normal, nonPerturbedNormal, max( damp * 0.45, still ) ) );
    vec2 dx = dFdx( ground ), dy = dFdy( ground );
    float pixel = sqrt( max( dot( dx, dx ), dot( dy, dy ) ) );
    vec2 slope = ( vec2( waterNoise( ground * 1.7 + sceneTime * 0.35 ), waterNoise( ground * 1.7 + vec2( 41.0, 13.0 ) - sceneTime * 0.3 ) ) - 0.5 ) * 0.012 * still;
    if ( wet.z > 0.0 && level > 0.0 ) {
      float seen = level * max( still, damp * 0.35 ) * ( 1.0 - smoothstep( 0.008, 0.05, pixel ) );
      if ( seen > 0.0 ) slope += ( waterRings( ground, 0.31, wet.z, 0.0 ) + waterRings( ground + 7.77, 0.19, wet.z, 53.0 ) * 0.7 + waterRings( ground + 3.1, 0.47, wet.z, 91.0 ) ) * 0.2 * seen;
    }
    normal = normalize( normal + ( viewMatrix * vec4( slope.x, 0.0, slope.y, 0.0 ) ).xyz );
    // Grain finer than a pixel is a rougher shine, not a glitter (Kaplanyan's filter).
    vec3 nx = dFdx( normal ), ny = dFdy( normal );
    roughnessFactor = sqrt( sqrt( pow4( roughnessFactor ) + min( ( dot( nx, nx ) + dot( ny, ny ) ) * 0.5, 0.12 ) ) );
  }
  #endif
  #ifdef USE_STRANDS
    // Which way the strand runs here (the texture's v), from how the place and the UV change across the pixel.
    vec3 sq0 = dFdx( - vViewPosition ), sq1 = dFdy( - vViewPosition );
    vec2 sst0 = dFdx( vMapUv ), sst1 = dFdy( vMapUv );
    vec3 strand = cross( sq1, normal ) * sst0.y + cross( normal, sq0 ) * sst1.y;
    strand *= inversesqrt( max( dot( strand, strand ), 1e-20 ) );
    // Each strand's highlight a little off its neighbors', by its own shade in the texture.
    float strandJitter = ( texture( map, vMapUv ).g - 0.9 ) * 0.5;
    // The second highlight has been through the strand: it is the hair's own color, as bright as the hair is.
    vec3 strandTint = diffuseColor.rgb;
  #endif

  PhysicalMaterial material;
  material.diffuseColor = diffuseColor.rgb;
  material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
  material.metalness = metalnessFactor;
  vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
  float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
  material.roughness = max( roughnessFactor, 0.0525 );
  material.roughness += geometryRoughness;
  material.roughness = min( material.roughness, 1.0 );
  #ifdef IOR
    material.ior = ior;
    float specularIntensityFactor = specularIntensity;
    vec3 specularColorFactor = specularColor;
    material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
    material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
    material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
  #else
    material.specularColor = vec3( 0.04 );
    material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
    material.specularF90 = 1.0;
  #endif
  #ifdef USE_CLEARCOAT
    material.clearcoat = clearcoat;
    material.clearcoatRoughness = clearcoatRoughness;
    material.clearcoatF0 = vec3( 0.04 );
    material.clearcoatF90 = 1.0;
    material.clearcoat = saturate( material.clearcoat );
    material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
    material.clearcoatRoughness += geometryRoughness;
    material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
  #endif
  #ifdef USE_IRIDESCENCE
    material.iridescence = iridescence;
    material.iridescenceIOR = iridescenceIOR;
    material.iridescenceThickness = iridescenceThicknessMaximum;
  #endif
  #ifdef USE_SHEEN
    material.sheenColor = sheenColor;
    material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
  #endif

  vec3 geometryPosition = - vViewPosition;
  vec3 geometryNormal = normal;
  vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
  vec3 geometryClearcoatNormal = vec3( 0.0 );
  #ifdef USE_CLEARCOAT
    geometryClearcoatNormal = clearcoatNormal;
  #endif

  #ifdef USE_IRIDESCENCE
    float dotNVi = saturate( dot( normal, geometryViewDir ) );
    if ( material.iridescenceThickness == 0.0 ) {
      material.iridescence = 0.0;
    } else {
      material.iridescence = saturate( material.iridescence );
    }
    if ( material.iridescence > 0.0 ) {
      vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
      vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
      material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
      material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
      material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
    }
  #endif

  float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
  material.dfg = textureLod( dfgLUT, vec2( material.roughness, dotNVms ), 0.0 ).rg;
  #if ( NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 )
    float EssMs = material.dfg.x + material.dfg.y;
    material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
  #endif

  #if NUM_POINT_LIGHTS > 0
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      vec3 lVector = pointLightPosition[ i ] - geometryPosition;
      vec3 lightDirection = normalize( lVector );
      float lightDistance = length( lVector );
      if ( pointLightDistance[ i ] > 0.0 && lightDistance >= pointLightDistance[ i ] ) continue;
      vec3 lightColor = pointLightColor[ i ];
      lightColor *= getDistanceAttenuation( lightDistance, pointLightDistance[ i ], pointLightDecay[ i ] );
      #if NUM_SPOT_LIGHTS > 0
        if ( i < NUM_SPOT_LIGHTS ) lightColor *= smoothstep( spotLightCone[ i ].w, spotLightWhole[ i ], dot( lightDirection, spotLightCone[ i ].xyz ) );
        #ifdef USE_LAMP_SHADOWS
          if ( i < NUM_SPOT_LIGHTS && receiveShadow && dot( lightColor, lightColor ) > 0.0 ) lightColor *= lampShadow( spotLightShade[ i ], geometryPosition, nonPerturbedNormal, lightDistance );
        #endif
      #endif
      #ifdef USE_TOON
        toonDirect( lightDirection, lightColor, 1.0, geometryNormal, material.diffuseContribution, reflectedLight );
      #else
        RE_Direct_Physical( lightDirection, lightColor, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      #endif
      #ifdef USE_SUBSURFACE
        reflectedLight.directDiffuse += subsurfaceScatter( lightDirection, lightColor, nonPerturbedNormal, material.diffuseContribution );
      #endif
      #ifdef USE_STRANDS
        reflectedLight.directSpecular += strandSpecular( lightDirection, lightColor, geometryNormal, geometryViewDir, strand, strandJitter, strandTint );
      #endif
    }
  #endif

  #if NUM_DIR_LIGHTS > 0
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
      vec3 lightColor = directionalLightColor[ i ];
      #ifdef USE_TOON
        // (The shadow cut as the light's own edge is: the cel shading takes it whole.)
        float toonShadow = 1.0;
        #if NUM_DIR_LIGHT_SHADOWS > 0
          if ( i == 0 && receiveShadow ) toonShadow = directionalShadow();
        #endif
        toonDirect( directionalLightDirection[ i ], lightColor, toonShadow, geometryNormal, material.diffuseContribution, reflectedLight );
      #else
      #if NUM_DIR_LIGHT_SHADOWS > 0
        if ( i == 0 ) lightColor *= receiveShadow ? directionalShadow() : 1.0;
      #endif
      RE_Direct_Physical( directionalLightDirection[ i ], lightColor, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      #endif
      #ifdef USE_SUBSURFACE
        reflectedLight.directDiffuse += subsurfaceScatter( directionalLightDirection[ i ], lightColor, nonPerturbedNormal, material.diffuseContribution );
      #endif
      #ifdef USE_STRANDS
        reflectedLight.directSpecular += strandSpecular( directionalLightDirection[ i ], lightColor, geometryNormal, geometryViewDir, strand, strandJitter, strandTint );
      #endif
    }
  #endif

  vec3 iblIrradiance = vec3( 0.0 );
  vec3 irradiance = ambientLightColor;
  // The normal the light all round is taken by: the form's own, or under cel shading one turned mostly to the eye,
  // so that it lifts the whole form evenly and draws no soft gradient over the flat tones.
  vec3 indirectNormal = geometryNormal;
  #ifdef USE_TOON
    indirectNormal = normalize( mix( geometryNormal, geometryViewDir, 0.75 ) );
  #endif
  #if NUM_HEMI_LIGHTS > 0
    for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
      float dotNL = dot( indirectNormal, hemisphereLightDirection[ i ] );
      float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
      irradiance += mix( hemisphereLightGroundColor[ i ], hemisphereLightSkyColor[ i ], hemiDiffuseWeight );
    }
  #endif

  vec3 radiance = vec3( 0.0 );
  vec3 clearcoatRadiance = vec3( 0.0 );
  #ifdef USE_ENVMAP
    iblIrradiance += getIBLIrradiance( indirectNormal );
    #ifndef USE_TOON
      radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
    #endif
    #ifdef USE_CLEARCOAT
      clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
    #endif
  #endif
  #ifndef USE_TOON
    // The lights all round reflected too, and the light taken from them (diffuse, and reflected more than once)
    // reckoned with an environment's, below.
    radiance += getLightsRadiance( geometryViewDir, geometryNormal, material.roughness );
    #ifdef USE_CLEARCOAT
      clearcoatRadiance += getLightsRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
    #endif
    iblIrradiance += irradiance;
    irradiance = vec3( 0.0 );
    #ifdef USE_MIRROR
      // What is there to be seen in it, over what the light all round would be. (A clear coat has it, where there is one.)
      #ifdef USE_CLEARCOAT
        vec4 seenIn = mirrored( geometryPosition, geometryClearcoatNormal, geometryViewDir, material.clearcoatRoughness );
        clearcoatRadiance = mix( clearcoatRadiance, seenIn.rgb, seenIn.a );
      #else
        vec4 seenIn = mirrored( geometryPosition, geometryNormal, geometryViewDir, material.roughness );
        radiance = mix( radiance, seenIn.rgb, seenIn.a );
      #endif
    #endif
  #endif

  RE_IndirectDiffuse_Physical( irradiance, geometryPosition, indirectNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #ifdef USE_TOON
    // The diffuse light all round, as the physical model would have it with no reflection taken from it.
    reflectedLight.indirectDiffuse += iblIrradiance * BRDF_Lambert( material.diffuseContribution );
    // A rim of light round the edge of the form, where it turns from the eye.
    totalEmissiveRadiance += toonRim * smoothstep( 0.32, 0.22, saturate( dot( geometryNormal, geometryViewDir ) ) );
  #else
    RE_IndirectSpecular_Physical( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #endif

  #if defined( USE_OPENMAP ) && ! defined( USE_TOON )
    // (What the picture shows to be shut in, picture.js, as well as what the map says is.)
    float open_ = texelFetch( openMap, ivec2( gl_FragCoord.xy ), 0 ).r;
    #ifdef USE_ORMMAP
      occlusion = min( occlusion, open_ );
    #else
      float occlusion = open_;
    #endif
  #endif
  #if defined( USE_ORMMAP ) || ( defined( USE_OPENMAP ) && ! defined( USE_TOON ) )
    // What is shut in takes less of the light all round: the diffuse by the occlusion itself, the reflections by how much
    // of their cone it closes (Lagarde and de Rousiers), a glossy one less than a rough one.
    reflectedLight.indirectDiffuse *= occlusion;
    float specularOcclusion = saturate( pow( dotNVms + occlusion, exp2( - 16.0 * material.roughness - 1.0 ) ) - 1.0 + occlusion );
    reflectedLight.indirectSpecular *= specularOcclusion;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= specularOcclusion;
    #endif
    #ifdef USE_SHEEN
      sheenSpecularIndirect *= occlusion;
    #endif
  #endif

  vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;

  #ifdef USE_TRANSMISSION
    material.transmission = transmission;
    material.transmissionAlpha = 1.0;
    material.thickness = thickness;
    material.attenuationDistance = attenuationDistance;
    material.attenuationColor = attenuationColor;
    vec3 pos = vWorldPosition;
    vec3 v = normalize( cameraPosition - pos );
    vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
    vec4 transmitted = getIBLVolumeRefraction(
      n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
      pos, modelMatrix, viewMatrix, projectionMatrix, material.ior, material.thickness,
      material.attenuationColor, material.attenuationDistance );
    material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
    totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
  #endif

  vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
  #ifdef USE_SHEEN
    outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
  #endif
  #ifdef USE_CLEARCOAT
    float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
    vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
    outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
  #endif

  #ifdef OPAQUE
    diffuseColor.a = 1.0;
  #endif
  #ifdef USE_TRANSMISSION
    diffuseColor.a *= material.transmissionAlpha;
  #endif
  // Fog: into the haze with distance (nothing where the scene has none).
  outgoingLight = mix( outgoingLight, fogColor, fogAmount( - vViewPosition ) );
  pc_fragColor = linearToOutputTexel( vec4( outgoingLight, diffuseColor.a ) );
}
`;
