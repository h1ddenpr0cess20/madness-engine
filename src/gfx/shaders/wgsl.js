/**
 * WGSL for the WebGPU backend. The shaders are the files in `wgsl/`; this
 * puts them together. It is the same shading model as `glsl/`, term for
 * term. Keep the two in step: the WebGL and WebGPU paths are meant to be
 * pixel-for-pixel the same picture.
 *
 * Adapted from three.js (MIT, © 2010-2026 three.js authors; see LICENSE).
 *
 * WGSL has no preprocessor, so the `#if`s and `#include`s in the files are
 * resolved here (see preprocess.js) against the same defines glsl.js uses.
 *
 * Two things differ from GLSL by nature, and both are folded back so the
 * maths can stay written the OpenGL way:
 *   - WebGPU's framebuffer y runs down. `u_frame.derivYSign` turns `dpdy` into
 *     GLSL's `dFdy`, and `glFragCoord()` rebuilds `gl_FragCoord`.
 *   - Offscreen passes are drawn upside down (projection y negated) so their
 *     textures come out in OpenGL's row order, which every texture lookup
 *     assumes.
 */

import { preprocess } from './preprocess.js';
import { LAMP_TAPS, MIRROR_STEPS } from './taps.js';

import antitile from './wgsl/chunks/antitile.wgsl.js';
import bindings from './wgsl/chunks/bindings.wgsl.js';
import bump from './wgsl/chunks/bump.wgsl.js';
import common from './wgsl/chunks/common.wgsl.js';
import cube_uv from './wgsl/chunks/cube_uv.wgsl.js';
import draw from './wgsl/chunks/draw.wgsl.js';
import fog from './wgsl/chunks/fog.wgsl.js';
import frame from './wgsl/chunks/frame.wgsl.js';
import instancing from './wgsl/chunks/instancing.wgsl.js';
import iridescence from './wgsl/chunks/iridescence.wgsl.js';
import lamp_shadow from './wgsl/chunks/lamp_shadow.wgsl.js';
import mirror from './wgsl/chunks/mirror.wgsl.js';
import water from './wgsl/chunks/water.wgsl.js';
import output from './wgsl/chunks/output.wgsl.js';
import physical_lighting from './wgsl/chunks/physical_lighting.wgsl.js';
import pmrem_vertex from './wgsl/chunks/pmrem_vertex.wgsl.js';
import shadow_vertex from './wgsl/chunks/shadow_vertex.wgsl.js';
import shadowmap from './wgsl/chunks/shadowmap.wgsl.js';
import transmission from './wgsl/chunks/transmission.wgsl.js';

import basicModule from './wgsl/basic.wgsl.js';
import customModule from './wgsl/custom.wgsl.js';
import depthMovedModule from './wgsl/depth_moved.wgsl.js';
import depthModule from './wgsl/depth.wgsl.js';
import mipmapModule from './wgsl/mipmap.wgsl.js';
import pmremEquirectModule from './wgsl/pmrem_equirect.wgsl.js';
import pmremGGXModule from './wgsl/pmrem_ggx.wgsl.js';
import presentModule from './wgsl/present.wgsl.js';
import shadowModule from './wgsl/shadow.wgsl.js';
import spriteModule from './wgsl/sprite.wgsl.js';
import standardModule from './wgsl/standard.wgsl.js';

export const MAX_DIR_LIGHTS = 8;
export const MAX_POINT_LIGHTS = 32;
export const MAX_HEMI_LIGHTS = 4;

const CHUNKS = {
  antitile, bindings, bump, common, cube_uv, draw, fog, frame, instancing, iridescence, lamp_shadow, mirror, output,
  physical_lighting, pmrem_vertex, shadow_vertex, shadowmap, transmission, water,
};

const assemble = (source, defines = {}) => preprocess(source, { MAX_DIR_LIGHTS, MAX_POINT_LIGHTS, MAX_HEMI_LIGHTS, LAMP_TAPS, MIRROR_STEPS, ...defines }, CHUNKS);

const cubeUVDefines = (env) => ({
  CUBEUV_TEXEL_WIDTH: env.texelWidth,
  CUBEUV_TEXEL_HEIGHT: env.texelHeight,
  CUBEUV_MAX_MIP: `${env.maxMip}.0`,
});

/** What every built-in material's fragment stage is built with. */
const fragmentDefines = (key) => ({ OPAQUE: key.opaque, SRGB_OUTPUT: key.output === 'srgb' });

function standardDefines(key) {
  return {
    ...fragmentDefines(key),
    PHYSICAL: key.physical,
    USE_MAP: key.map,
    USE_BUMPMAP: key.bumpMap,
    USE_NORMALMAP: key.normalMap,
    USE_ORMMAP: key.ormMap,
    USE_MAPUV: key.map || key.normalMap || key.ormMap,
    USE_COLOR: key.vertexColors,
    FLAT_SHADED: key.flat,
    DOUBLE_SIDED: key.doubleSided,
    FLIP_SIDED: key.flipSided,
    USE_ENVMAP: key.envMap,
    USE_CLEARCOAT: key.clearcoat,
    USE_SHEEN: key.sheen,
    USE_IRIDESCENCE: key.iridescence,
    USE_TRANSMISSION: key.transmission,
    HAS_NORMAL: key.hasNormal,
    USE_INSTANCING: key.instanced,
    NUM_DIR_LIGHTS: key.numDir,
    NUM_POINT_LIGHTS: key.numPoint,
    NUM_HEMI_LIGHTS: key.numHemi,
    NUM_DIR_LIGHT_SHADOWS: key.numDirShadows,
    USE_ALPHATEST: key.alphaTest > 0,
    USE_STRANDS: key.strands,
    USE_ANTITILE: key.antiTile,
    USE_DETAILMAP: key.detailMap,
    USE_EMISSIVEMAP: key.emissiveMap,
    USE_SUBSURFACE: key.subsurface,
    USE_TOON: key.toon,
    MAP_KEEPS_COVER: key.keptCover,
    USE_OPENMAP: key.occluded,
    USE_LAMP_SHADOWS: Boolean(key.lampShadows && key.numSpots > 0),
    USE_WATER: key.wet === true,
    USE_MIRROR: key.mirror === true,
    NUM_CASCADES: key.cascades ?? 0,
    NUM_SPOT_LIGHTS: key.numSpots ?? 0,
    ALPHA_TEST: key.alphaTest > 0 ? key.alphaTest.toFixed(4) : null,
    EMISSIVE_SCATTER: key.emissiveScatter > 0 ? key.emissiveScatter.toFixed(3) : null,
    EMISSIVE_CELLS: key.emissiveCells ? `vec2f(${key.emissiveCells[0].toFixed(1)}, ${key.emissiveCells[1].toFixed(1)})` : null,
    ...(key.envMap ? cubeUVDefines(key.env) : {}),
  };
}

/** The whole module for one program key. Custom materials bring their own `vs`/`fs`. */
export function moduleSource(key, material) {
  switch (key.kind) {
    case 'standard': return assemble(standardModule, standardDefines(key));
    case 'basic': return assemble(basicModule, { ...fragmentDefines(key), USE_MAP: key.map, USE_COLOR: key.vertexColors, USE_INSTANCING: key.instanced });
    case 'sprite': return assemble(spriteModule, { ...fragmentDefines(key), USE_MAP: key.map });
    case 'shadow': return assemble(shadowModule, standardDefines({ ...key, envMap: false }));
    case 'custom': return customSource(key, material);
    default: throw new Error(`gfx: no WGSL for ${key.kind}`);
  }
}

/** The WGSL types a custom material's uniforms are declared with, in order. */
export function customFields(material) {
  return Object.entries(material.uniforms).filter(([, { value }]) => !value?.isTexture).map(([name, { value }]) => {
    if (typeof value === 'number') return [name, 'f32'];
    if (value.isColor || value.isVector3) return [name, 'vec3f'];
    if (value.isVector2) return [name, 'vec2f'];
    if (value.isVector4) return [name, 'vec4f'];
    if (value.isMatrix4) return [name, 'mat4x4f'];
    throw new Error(`gfx: unsupported uniform ${name}`);
  });
}

// `OUTPUT_SRGB` says what the target stores, for a hand-written shader to encode for: sRGB for the canvas, linear for anything read back.
function customSource(key, material) {
  const fields = customFields(material).map(([name, type]) => `  ${name}: ${type},`).join('\n');
  return assemble(customModule, { MATERIAL_FIELDS: fields }) + `const OUTPUT_SRGB = ${key.output === 'srgb'};\n` + (key.shown ? shown(material.wgsl) : material.wgsl);
}

/** The module with its fragment stage's colors, which are the screen's own, brought to linear light (as glsl.js does it). */
export function shown(wgsl) {
  const entry = /@fragment\s*fn fs\(([^@)]*)\)\s*->\s*@location\(0\)\s*vec4f/;
  if (!entry.test(wgsl)) return wgsl;
  const [, params] = entry.exec(wgsl), names = params.split(',').map((p) => p.split(':')[0].trim()).filter(Boolean).join(', ');
  return `${wgsl.replace(entry, (_, p) => `fn shownFs(${p}) -> vec4f`)}
@fragment
fn fs(${params}) -> @location(0) vec4f {
  let shown = shownFs(${names});
  let c = clamp(shown.rgb, vec3f(0.0), vec3f(1.0));
  return vec4f(select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c < vec3f(0.04045)), shown.a);
}
`;
}

// ---------------------------------------------------------------- PMREM, depth and mipmaps

export const pmremEquirectWGSL = () => assemble(pmremEquirectModule);
export const pmremGGXWGSL = (env) => assemble(pmremGGXModule, cubeUVDefines(env));
export const depthWGSL = (instanced = false, alpha = false, moved = false) => assemble(moved ? depthMovedModule : depthModule, { USE_INSTANCING: instanced, USE_ALPHA_CUT: alpha });
export const mipmapWGSL = () => assemble(mipmapModule);
export const presentWGSL = () => assemble(presentModule);
