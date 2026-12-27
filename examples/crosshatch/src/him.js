/**
 * Angst, as something to be drawn: not colors but what a hand with six pencils needs to know, in the three channels of a picture. Red and green are
 * which way his surface faces (right, up), blue is how light it is of itself. A direction no surface can face names a pencil instead (`PENCIL`), which
 * is how his outlines, his irises and the end of his cigarette are asked for.
 */
import * as GFX from 'madness-engine/gfx';
import { createShonen } from 'madness-engine/people/shonen.js';
import * as ANGST from 'madness-engine/people/shonen/angst_male.js';
import { hold, moveAt } from './moves.js';

/** The corners of red and green, and with blue under a half or over it, a pencil each. */
export const PENCIL = Object.freeze({ navy: [0, 0, 0], violet: [0, 0, 1], olive: [0, 1, 0], white: [0, 1, 1], teal: [1, 0, 0], orange: [1, 1, 0] });
export const inkOf = (name) => `rgb(${PENCIL[name].map((v) => v * 255).join()})`;

const VERTEX = `varying vec3 vN; varying vec2 vUv;
void main() { vN = normalMatrix * normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const facing = `vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;`;
const material = (body, uniforms, more = {}) => new GFX.ShaderMaterial({ uniforms, glsl: { vertex: VERTEX, fragment: `varying vec3 vN; varying vec2 vUv;\n${body}` }, ...more });
const plain = (tone) => material(`uniform float uTone; void main() { ${facing} gl_FragColor = vec4(n.xy * 0.5 + 0.5, uTone, 1.0); }`, { uTone: { value: tone } });
const pencil = (name, more) => material(`uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`, { uInk: { value: new GFX.Vector3(...PENCIL[name]) } }, more);
// (White, a teal iris, and its dark ring and pupil by how dark the map has them.)
const eye = (map) => material(`uniform sampler2D uMap; void main() {
  vec3 c = texture(uMap, vUv).rgb; float l = max(c.r, max(c.g, c.b)), s = l - min(c.r, min(c.g, c.b));
  gl_FragColor = l > 0.80 ? vec4(0.5, 0.6, 1.0, 1.0) : l < 0.30 ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(1.0, 0.0, 0.0, 1.0); }`, { uMap: { value: map } });

/** How light cloth of `color` (linear) is said to be, which picks its pencil too: black, denim, rust, teal, or as pale as paper. */
function cloth([r, g, b]) {
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b, tone = Math.min(1, light ** 0.4);
  if (light > 0.30) return 0.93; if (light < 0.017) return 0.03;
  return (r > 1.35 * b ? 0.34 : b > 1.8 * r ? 0.49 : 0.17) + 0.12 * tone;
}
/** What of him is a line rather than a surface, and what has a lightness that is not its color's. */
const DRAWN = { ink: 'navy', brow: 'navy', umber: 'navy', ember: 'orange' }, TONE = { skin: 0.80, light: 0.90, teeth: 1, paper: 1, filter: 0.72, glint: 0.20, hair: 0.05, roots: 0.0 };

export function createHim() {
  const man = createShonen(GFX, { figure: ANGST, drawing: 'cel', outline: 1.25 }), scene = new GFX.Scene(), line = pencil('navy', { side: GFX.BackSide }), made = new Map();
  scene.add(man.group);
  function cover() {
    for (const p of man.parts) {
      const key = p.surface ?? p.data.material, cel = p.mesh.material, c = cel.color;
      const tone = TONE[key] ?? cloth([c.r, c.g, c.b]);
      if (!made.has(key)) made.set(key, DRAWN[key] ? pencil(DRAWN[key]) : key.startsWith('eye') ? eye(cel.map) : plain(tone));
      if (made.get(key).uniforms.uTone) made.get(key).uniforms.uTone.value = tone;
      p.mesh.material = made.get(key); if (p.line) p.line.mesh.material = line;
    }
  }
  /** Puts something else on him: `look` and `gear` as customize has them. */
  function dress(design) { man.customize(design); man.setDrawing('cel'); cover(); }
  cover();
  let posed = null; const k = man.skeleton, at = (bone, d = [0, 0, 0]) => { const p = k.pivots[k.index.get(bone)]; return k.point(bone, p.map((v, i) => v + d[i])); };
  return {
    man, scene, dress(design) { dress(design); posed = null; },
    /** Holds him as he is at `beat`, and says where the parts of him are that things come from. */
    play(score, beat) {
      const key = `${score.seed} ${beat}`; if (posed?.key === key) return posed; const p = moveAt(score, beat);
      man.pose({ clip: 'idle', t: 0, time: 0, gaze: [0.05 * Math.sin(beat * 0.4), -0.04], keys: { blink: p.blink, speak: p.speak, focus: p.focus }, posed: (q) => { hold(q, p); return p.hands; } });
      for (const part of man.parts) if (part.name.startsWith('cigarette') && (part.where ?? 'lips') === 'lips') { part.mesh.visible = p.smoking; if (part.line) part.line.mesh.visible = p.smoking; }
      scene.updateMatrixWorld(true);
      posed = { key, ...p, head: at('head', [0, 0.07, 0.03]), eyes: at('head', [0, 0.063, 0.085]), mouth: at('head', [0, -0.006, 0.105]), ember: p.smoking ? tip() : null, chest: at('chest', [0, 0.06, 0]), handL: at('handL'), handR: at('handR'), palmL: at('middle1L'), palmR: at('middle1R'), footL: at('footL', [0, -0.05, 0.05]), footR: at('footR', [0, -0.05, 0.05]) };
      return posed;
    },
  };
  /** The burning end. */
  function tip() { const p = man.parts.find((q) => q.name === 'cigarette ash' && (q.where ?? 'lips') === 'lips'), P = p.position.array, out = [0, 0, 0], n = P.length / 3; for (let i = 0; i < P.length; i++) out[i % 3] += P[i] / n; return out; }
}
