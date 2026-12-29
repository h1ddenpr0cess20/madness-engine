/**
 * GLSL ES 3.00 for the WebGL 2 backend. The shaders are the modules in `glsl/` (each `.glsl.js` is the text of
 * a shader and nothing else, so that no bundler has to know how to read one);
 * this puts them together.
 *
 * Every program is assembled from a key the renderer derives per draw (see
 * `programKey` in renderer.js), as `#define`s in front of the program's file,
 * so a program only carries the terms its material actually uses. The shading
 * itself — the GGX specular, the multiple-scattering compensation, clearcoat,
 * sheen, thin-film iridescence, transmission, the cube-UV environment lookup
 * and the PCF shadow taps — is kept term for term, so that nothing a scene
 * was tuned against moves. The shadow's taps keep to one pattern, so that a
 * shadow's edge does not crawl with dots as the camera moves. `wgsl/` is the
 * same model for WebGPU; keep the two in step.
 *
 * Adapted from three.js (MIT, © 2010-2026 three.js authors; see LICENSE).
 */

import { include } from './preprocess.js';

import { LAMP_TAPS, MIRROR_STEPS } from './taps.js';
import PRELUDE from './glsl/prelude.glsl.js';
import common from './glsl/chunks/common.glsl.js';
import cube_uv from './glsl/chunks/cube_uv.glsl.js';
import instancing from './glsl/chunks/instancing.glsl.js';
import iridescence from './glsl/chunks/iridescence.glsl.js';
import fog from './glsl/chunks/fog.glsl.js';
import lamp_shadow from './glsl/chunks/lamp_shadow.glsl.js';
import mirror from './glsl/chunks/mirror.glsl.js';
import water from './glsl/chunks/water.glsl.js';
import output from './glsl/chunks/output.glsl.js';
import physical_lighting from './glsl/chunks/physical_lighting.glsl.js';
import shadow_pars_fragment from './glsl/chunks/shadow_pars_fragment.glsl.js';
import shadow_pars_vertex from './glsl/chunks/shadow_pars_vertex.glsl.js';
import shadow_vertex from './glsl/chunks/shadow_vertex.glsl.js';
import transmission from './glsl/chunks/transmission.glsl.js';

import basicFragment from './glsl/basic.frag.glsl.js';
import basicVertex from './glsl/basic.vert.glsl.js';
import customFragment from './glsl/custom.frag.glsl.js';
import customVertex from './glsl/custom.vert.glsl.js';
import depthFragment from './glsl/depth.frag.glsl.js';
import depthVertex from './glsl/depth.vert.glsl.js';
import pmremEquirectFragment from './glsl/pmrem_equirect.frag.glsl.js';
import pmremGGXFragment from './glsl/pmrem_ggx.frag.glsl.js';
import pmremVertex from './glsl/pmrem.vert.glsl.js';
import shadowFragment from './glsl/shadow.frag.glsl.js';
import shadowVertex from './glsl/shadow.vert.glsl.js';
import spriteFragment from './glsl/sprite.frag.glsl.js';
import spriteVertex from './glsl/sprite.vert.glsl.js';
import standardFragment from './glsl/standard.frag.glsl.js';
import standardVertex from './glsl/standard.vert.glsl.js';

const CHUNKS = {
  common, cube_uv, fog, instancing, iridescence, lamp_shadow, mirror, output, physical_lighting,
  shadow_pars_fragment, shadow_pars_vertex, shadow_vertex, transmission, water,
};

/** The version line, then the program's defines, then the file. */
const program = (defines, source) => PRELUDE + defines + include(source, CHUNKS);

const defines = (flags) => Object.entries(flags).filter(([, on]) => on).map(([name]) => `#define ${name}\n`).join('');

const fragmentFlags = (key) => ({ OPAQUE: key.opaque, SRGB_OUTPUT: key.output === 'srgb' });

function cubeUVDefines(env) {
  return `#define CUBEUV_TEXEL_WIDTH ${env.texelWidth}\n#define CUBEUV_TEXEL_HEIGHT ${env.texelHeight}\n#define CUBEUV_MAX_MIP ${env.maxMip}.0\n`;
}

function standardDefines(key) {
  return defines({
    SRGB_OUTPUT: key.output === 'srgb',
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
    USE_SHADOWMAP: key.numDirShadows > 0,
    OPAQUE: key.opaque,
    HAS_NORMAL: key.hasNormal,
    USE_INSTANCING: key.instanced,
    USE_STRANDS: key.strands,
    USE_ANTITILE: key.antiTile,
    USE_DETAILMAP: key.detailMap,
    USE_EMISSIVEMAP: key.emissiveMap,
    USE_SUBSURFACE: key.subsurface,
    USE_TOON: key.toon,
    MAP_KEEPS_COVER: key.keptCover,
    USE_OPENMAP: key.occluded,
    USE_LAMP_SHADOWS: key.lampShadows && key.numSpots > 0,
    USE_WATER: key.wet,
    USE_MIRROR: key.mirror,
  }) + `#define NUM_CASCADES ${key.cascades ?? 0}\n#define NUM_SPOT_LIGHTS ${key.numSpots ?? 0}\n` + `#define LAMP_TAPS ${LAMP_TAPS}\n#define MIRROR_STEPS ${MIRROR_STEPS}\n` + `#define NUM_DIR_LIGHTS ${key.numDir}\n#define NUM_POINT_LIGHTS ${key.numPoint}\n`
    + `#define NUM_HEMI_LIGHTS ${key.numHemi}\n#define NUM_DIR_LIGHT_SHADOWS ${key.numDirShadows}\n`
    + (key.envMap ? cubeUVDefines(key.env) : '')
    + (key.alphaTest > 0 ? `#define USE_ALPHATEST\n#define ALPHA_TEST ${key.alphaTest.toFixed(4)}\n` : '')
    + (key.emissiveScatter > 0 ? `#define EMISSIVE_SCATTER ${key.emissiveScatter.toFixed(3)}\n` : '')
    + (key.emissiveCells ? `#define EMISSIVE_CELLS vec2( ${key.emissiveCells[0].toFixed(1)}, ${key.emissiveCells[1].toFixed(1)} )\n` : '');
}

// What a shader that writes the screen's own colors, whatever it is drawn into, comes to in linear light: it looks under a picture (gfx/picture.js) as it was painted.
const SHOWN = `void main() {
  shownMain();
  vec3 c = clamp( pc_fragColor.rgb, 0.0, 1.0 );
  pc_fragColor.rgb = mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, c ) );
}
`;

export function programSources(key, material) {
  switch (key.kind) {
    case 'standard': {
      const flags = standardDefines(key);
      return [program(flags, standardVertex), program(flags, standardFragment)];
    }
    case 'basic': {
      const flags = { USE_MAP: key.map, USE_COLOR: key.vertexColors, USE_INSTANCING: key.instanced };
      return [program(defines(flags), basicVertex), program(defines({ ...flags, ...fragmentFlags(key) }), basicFragment)];
    }
    case 'sprite': {
      const flags = { USE_MAP: key.map };
      return [program(defines(flags), spriteVertex), program(defines({ ...flags, ...fragmentFlags(key) }), spriteFragment)];
    }
    case 'shadow': {
      const flags = standardDefines({ ...key, envMap: false });
      return [program(flags, shadowVertex), program(flags, shadowFragment)];
    }
    case 'depth': return [
      program(defines({ USE_INSTANCING: key.instanced, USE_ALPHA_CUT: key.alpha, USE_MOVED: key.moved }), depthVertex),
      program(defines({ USE_ALPHA_CUT: key.alpha, USE_MOVED: key.moved }), depthFragment),
    ];
    // A hand-written ShaderMaterial: its own bodies, with the standard inputs declared.
    // `OUTPUT_SRGB` says what the target stores, for the shader to encode for: sRGB for the canvas, linear for anything read back.
    case 'custom': return [
      program(defines({ USE_COLOR: key.vertexColors }), customVertex) + material.glsl.vertex + '\n',
      program('', customFragment) + `const bool OUTPUT_SRGB = ${key.output === 'srgb'};\n`
        + (key.shown ? `#define main shownMain\n${material.glsl.fragment}\n#undef main\n${SHOWN}` : material.glsl.fragment + '\n'),
    ];
    default: throw new Error(`gfx: no GLSL for ${key.kind}`);
  }
}

// ---------------------------------------------------------------- PMREM

/** The studio, sampled onto six cube faces laid out as the atlas wants them. */
export const pmremEquirect = () => [program('', pmremVertex), program('', pmremEquirectFragment)];

/** GGX importance-sampled prefilter of one level of the atlas into the next. */
export const pmremGGX = (env) => [program('', pmremVertex), program(cubeUVDefines(env), pmremGGXFragment)];
