/**
 * Nicky's truck, as the game has it: the engine's semi in black and white, drawn in pen because he is in it. On the back of its trailer is the X, which
 * opens without end, a step for every beat.
 */
import * as GFX from 'madness-engine/gfx';
import { createSemi } from 'madness-engine/vehicles/semi';
import { PARTS as ENGINE } from 'madness-engine/vehicles/semi/engine';
import { createPerson } from './people.js';
import { clamp01, ease, TAU } from './sums.js';

/** Meters gone in a beat: the length of one lane line and the gap after it. */
export const HAUL = 12.2;
/** The X, on the trailer's side: from `front` back, off its foot (m). */
const SIGN = { front: -9.35, long: 5.3, foot: 1.42, high: 2.5, out: 1.325 };

function sign() {
  const m = new GFX.ShaderMaterial({
    name: 'the X', side: GFX.FrontSide, uniforms: { uGone: { value: 0 }, uHit: { value: 0 } },
    glsl: {
      vertex: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // How far from the X's two strokes a point is, up and across: rows of that are chevrons, falling away from it on all four sides.
      fragment: `varying vec2 vAt; uniform float uGone; uniform float uHit;
void main() {
  vec2 p = abs(vAt - 0.5) * 2.0; float d = abs(p.x - p.y), v = d * 4.0 - uGone, w = max(fwidth(v), 1e-4), f = abs(fract(v) - 0.5);
  float band = mix(smoothstep(0.25 - w, 0.25 + w, f), 0.5, smoothstep(0.35, 0.7, w)), core = 1.0 - smoothstep(0.0, fwidth(d) * 1.5, d - 0.13 - 0.13 * uHit);
  float c = mix(band, 0.0, core), rim = max(p.x, p.y); c = mix(c, 0.0, step(0.965, rim)); gl_FragColor = vec4(vec3(c), 1.0);
}`,
    },
    wgsl: '',
  });
  const group = new GFX.Group();
  for (const s of [1, -1]) { const plate = new GFX.Mesh(new GFX.PlaneGeometry(SIGN.long, SIGN.high), m); plate.position.set(s * SIGN.out, SIGN.foot + SIGN.high / 2, SIGN.front - SIGN.long / 2); plate.rotation.y = (s * Math.PI) / 2; plate.name = 'the X'; plate.userData.ink = 0; group.add(plate); }
  return { group, m };
}

/** `whole` false leaves the engine undrawn while the hood is down and nobody is under it. */
export async function createRig({ pixelRatio = 1 } = {}) {
  const semi = await createSemi(GFX, {
    colors: { body: '#ffffff', panel: '#141414', stripe: '#141414' }, scheme: 'sweep', finish: 'matte', wheels: 'polished', brightwork: 'satin', grille: 'chrome', bumper: 'chrome', gear: { stacks: true, visor: true }, interior: 'slate',
    name: 'X COUNTRY', line: 'CALIFORNIA ONLY', number: '455', plateText: 'EX PM', engine: { hp: 605 }, trailer: { kind: 'van', name: 'X COUNTRY', line: 'the X is for "cross"', livery: 'plain', plateText: 'H0NK', payload: 9000 },
  });
  const nicky = createPerson('nicky'), group = new GFX.Group(), x = sign(), { info, joints, state } = semi, axis = new GFX.Vector3();
  group.add(semi.group, nicky.group); nicky.man.setPixelRatio(pixelRatio); nicky.man.sitAt(semi); semi.trailer.add(x.group);
  const under = new Set(ENGINE.map((p) => p.name)), engine = []; semi.group.traverse((o) => { if (o.userData.parts?.every((p) => under.has(p))) engine.push(o); });
  const lamps = ['turn lamp left', 'turn lamp right', 'low beam', 'high beam'].map((k) => semi.materials[k]);
  return {
    group, semi, nicky, engine,
    /** The truck `beat` beats down the road. `kick` and `snare` are how much is left of the last of each. */
    pose(act, beat, { kick = 0, snare = 0, second = 0.577 } = {}) {
      const gone = beat * HAUL, sway = act === 'snake' ? 1 : 0, turn = (beat / 16) * TAU;
      Object.assign(state, {
        x: 0, z: 0, heading: 0, speed: 21, throttle: 0.6, brake: 0, rpm: 1500, gear: 9, reversing: false, rolled: (gone / info.radius) % TAU, trailerRolled: (gone / info.radius) % TAU, bend: sway * 0.62 * Math.sin(turn),
        steer: sway ? 0.34 * Math.cos(turn) : 0.035 * Math.sin(turn / 2), pitch: 0.006 * kick, roll: sway * 0.012 * Math.cos(turn), lean: sway * 0.018 * Math.cos(turn), time: Math.floor(beat * second * 12) * 0.75,
      });
      // The hood comes up and is there on the one; it goes down with a bang for the fill, and up again.
      const up = act === 'hood' ? (() => { const b = ((beat % 32) + 32) % 32; return b < 2 ? 0 : b < 4 ? ease((b - 2) / 2) : b < 27.5 ? 1 : b < 28 ? 1 - ease((b - 27.5) * 2) : b < 29 ? 0 : b < 30 ? ease(b - 29) : 1; })() : 0;
      // The doors go like wings: out by the one, in by the three; the trailer's, half as often.
      const flap = (n) => { const u = (((beat % n) + n) % n) / n; return u < 0.5 ? 1 - ease(u * 2) : ease(u * 2 - 1); }, wide = act === 'doors' ? 1 : 0;
      semi.open({ hood: up, left: wide * flap(4), right: wide * flap(4), gates: wide * flap(8) * 0.5 });
      semi.update(0, {});
      // (What the engine turns by the second is turned by the beat here.)
      const spin = beat * TAU * 1.5; joints.crank.rotation.z = -spin; joints.fan.rotation.z = -spin * 0.9;
      for (const k of ['wiper left', 'wiper right']) joints[k].quaternion.setFromAxisAngle(axis.set(...info.wipers[k].way), -0.72 * (1 - Math.cos(act === 'cab' ? (beat * TAU) / 2 : 0)));
      // Its turn lamps are white paper or black, so they are blinked in that.
      const right = Math.floor(beat) % 4 === 1; lamps[0].color.set(snare > 0.35 && !right ? '#ffffff' : '#000000'); lamps[1].color.set(snare > 0.35 && right ? '#ffffff' : '#000000'); lamps[2].color.set('#ffffff'); lamps[3].color.set('#ffffff');
      const into = beat - Math.floor(beat); x.m.uniforms.uGone.value = (Math.floor(beat) + 0.35 * into + 0.65 * ease(clamp01(into / 0.35))) * 0.5; x.m.uniforms.uHit.value = kick;
      nicky.pose({ clip: 'sit', time: beat * second });
    },
    /** The engine is only drawn when there is any seeing it. */
    show(all) { for (const m of engine) m.visible = all; },
  };
}
