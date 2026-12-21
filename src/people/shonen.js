/**
 * The shonen fighter: an anime hero in a training gi, his own figure (not the human's), sculpted, sewn, rigged and
 * weighted in Blender (scripts/shonen) and drawn as cel animation is drawn: each surface in two flat tones, light
 * and shadow, split clean where it turns from the light, and an ink line round every form (a shell of it pushed a
 * little out along its normals, its inside showing).
 *
 * He has the human's skeleton (the same bones, by name, at his own joints), so every clip the human plays poses him
 * (motion.js), stances, attacks, dances and all; his fingers curl about their own axes (shonen/hands.js).
 *
 *     const hero = createShonen(GFX);
 *     scene.add(hero.group);
 *     hero.pose({ clip: 'stance', t, time, stance: 'karate' });   // every frame
 *     hero.hold(createMadnessGiantSword(GFX));                    // in his right hand; both hands on it to swing it
 */
import { Skeleton, skinDual } from '../models/rig.js';
import { CLIPS, moveHuman } from './human/motion.js';
import { BLADE_MOVES, MOVES, stanceTakesBoth } from './human/martial.js';
import { BONES, BOUNDS, FINGERS, PARTS } from './shonen/data.js';
import { applyMatrix, boneMatrix, centerOn, compose, fistRound, gripRadius, heldRest, invert, reachHand, wrapShape } from './shonen/grip.js';
import { SHONEN_HANDS, curlFingers } from './shonen/hands.js';

export { CLIPS, SHONEN_HANDS };

/**
 * His colors, linear: each surface's lit tone and its shadow's (the lit tone times `shade`), and a rim of light
 * round the edge where it has one. Warm skin, black hair with a blue cast, amber eyes, a navy gi, a crimson belt.
 */
export const SHONEN_PALETTE = Object.freeze({
  skin: { lit: [0.90, 0.62, 0.48], shade: [0.69, 0.53, 0.56] },
  hair: { lit: [0.070, 0.078, 0.140], shade: [0.20, 0.19, 0.23], rim: [0.012, 0.016, 0.034] },
  eye: { lit: [1, 1, 1], shade: [0.75, 0.75, 0.85] },
  ink: { lit: [0.020, 0.012, 0.012] },
  teeth: { lit: [0.92, 0.90, 0.86], shade: [0.65, 0.62, 0.67] },
  tongue: { lit: [0.62, 0.22, 0.22], shade: [0.56, 0.45, 0.55] },
  gi: { lit: [0.080, 0.115, 0.32], shade: [0.30, 0.29, 0.33] },
  pants: { lit: [0.068, 0.098, 0.28], shade: [0.29, 0.29, 0.33] },
  belt: { lit: [0.50, 0.035, 0.030], shade: [0.40, 0.29, 0.47] },
  wraps: { lit: [0.80, 0.76, 0.66], shade: [0.56, 0.53, 0.61] },
  sandals: { lit: [0.20, 0.10, 0.05], shade: [0.35, 0.35, 0.50] },
  cord: { lit: [0.50, 0.40, 0.20], shade: [0.44, 0.40, 0.40] },
});

// The swings made with a weapon (a swing the motion does not know is a slash), and the one always made with both
// hands; how far a wrist bends toward the little finger, and how much more of a clip's bend a grip takes across the
// palm (as the human's: see human.js).
const WEAPON_SWINGS = new Set(['slash', 'chop', 'thrust', 'smite', ...BLADE_MOVES]);
const UNARMED = new Set(['punch', 'shove', ...MOVES.filter((m) => !BLADE_MOVES.includes(m))]);
const WRIST = Object.freeze({ ulnar: 0.62, diagonal: 0.5 });
// How far below the first hand on a grip the second takes it (meters, between their middles).
const SECOND_GRIP = 0.09;
const unitOf = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// How thick his ink line is round each part (meters); none round the eyes, lashes, brows and mouth's insides,
// which are drawn in ink or lie inside him.
const LINE = { skin: 0.0013, hair: 0.0012, gi: 0.0015, pants: 0.0015, belt: 0.0012, wraps: 0.0010, sandals: 0.0010, cord: 0.0008 };

/** The bytes a base64 string holds, in a buffer of their own (so any typed array may view them). */
function bytes(s) {
  const b = atob(s), out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

/** A part's rest data, decoded: positions, normals, the triangles, its bones and their weights, its UVs. */
export function decodePart(part, bounds = BOUNDS) {
  const [lo, hi] = bounds;
  const q = new Int16Array(bytes(part.position).buffer);
  const position = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) {
    const a = i % 3;
    position[i] = lo[a] + ((q[i] + 32768) / 65535) * (hi[a] - lo[a]);
  }
  const n8 = new Int8Array(bytes(part.normal).buffer);
  const normal = new Float32Array(n8.length);
  for (let v = 0; v < n8.length; v += 3) {
    const x = n8[v], y = n8[v + 1], z = n8[v + 2], l = Math.hypot(x, y, z) || 1;
    normal[v] = x / l; normal[v + 1] = y / l; normal[v + 2] = z / l;
  }
  const index = new Uint16Array(bytes(part.index).buffer);
  const skinIndex = Uint16Array.from(bytes(part.bone));
  const w8 = bytes(part.weight), skinWeight = new Float32Array(w8.length);
  for (let i = 0; i < w8.length; i++) skinWeight[i] = w8[i] / 255;
  const uv = part.uv ? Float32Array.from(new Uint16Array(bytes(part.uv).buffer), (u) => u / 65535) : null;
  return { name: part.name, material: part.material, count: part.count, position, normal, index, skinIndex, skinWeight, uv };
}

const toSRGB = (c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));

/**
 * His eyes' texture (by the eye's UV, a disc seen from the front, its middle at 0.5, 0.5): the white, a dark ring
 * round the iris, the iris amber (bright low, dark under the lid's shadow above), the pupil, two highlights high
 * on the side the light comes from.
 */
export function irisTexels(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const bright = [0.90, 0.42, 0.06], dark = [0.30, 0.07, 0.01];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = 1 - (y + 0.5) / size;
      // (Measured a little short up and down: the iris an upright oval, as anime draws it, filling the eye's height.)
      const du = u - 0.5, dv = v - 0.5, r = Math.hypot(du, dv * 0.86);
      let c;
      if (r < 0.125) c = [0.01, 0.005, 0.005];
      else if (r < 0.285) {
        const t = Math.min(1, Math.max(0, ((dv + 0.34) * 1.47 - 0.15) / 0.7));
        c = bright.map((b, i) => b + (dark[i] - b) * t);
      } else if (r < 0.325) c = [0.01, 0.005, 0.005];
      else c = [0.92, 0.92, 0.95];
      if (Math.hypot(u - 0.60, v - 0.63) < 0.06 || Math.hypot(u - 0.43, v - 0.42) < 0.026) c = [1, 1, 1];
      const o = (y * size + x) * 4;
      data[o] = toSRGB(c[0]); data[o + 1] = toSRGB(c[1]); data[o + 2] = toSRGB(c[2]); data[o + 3] = 255;
    }
  }
  return { data, width: size, height: size };
}

function materials(GFX) {
  const out = {};
  const iris = irisTexels();
  const map = new GFX.DataTexture(iris.data, iris.width, iris.height);
  map.colorSpace = GFX.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  for (const [key, c] of Object.entries(SHONEN_PALETTE)) {
    if (!c.shade) {
      out[key] = new GFX.MeshBasicMaterial({ color: new GFX.Color(...c.lit) });
      continue;
    }
    // (The gi and the pants are single sheets of cloth, open at the neck, the armholes and the hems: their inside shows.)
    const side = key === 'gi' || key === 'pants' ? GFX.DoubleSide : GFX.FrontSide;
    const m = new GFX.MeshStandardMaterial({ color: new GFX.Color(...c.lit), roughness: 1, metalness: 0, map: key === 'eye' ? map : null, side });
    Object.assign(m, { toon: true, toonThreshold: 0.08, toonSoft: 0.025 });
    m.toonShade.setRGB(...c.shade);
    m.toonRim.setRGB(...(c.rim ?? [0, 0, 0]));
    m.name = `shonen ${key}`;
    out[key] = m;
  }
  out.line = new GFX.MeshBasicMaterial({ color: new GFX.Color(...SHONEN_PALETTE.ink.lit), side: GFX.BackSide });
  out.line.name = 'shonen ink line';
  return out;
}

/**
 * The shonen fighter. `outline` scales his ink lines (0 for none). Returns { group, skeleton, parts, pose(state),
 * setStyle(style), style, hold(weapon, { hand }), release(hand), held(hand) }: `pose` takes the human's states (clip,
 * t, time, from/mix to crossfade; stance, attack), and `style` his fighting style for them (stance, attack, dance,
 * bow) and `hands` (a SHONEN_HANDS key) to hold his hands so whatever the clip. A weapon (anything with a
 * `gripBounds`, as weapons/ builds them) is held in his fist; one made for two hands takes both in the swings and
 * the two-handed stances (kendo, hasso, jodan), as the human wields it.
 */
export function createShonen(GFX, { outline = 1 } = {}) {
  const skeleton = new Skeleton(BONES);
  const group = new GFX.Group();
  group.name = 'shonen';
  const mats = materials(GFX);
  const parts = PARTS.map((p) => {
    const data = decodePart(p);
    const geometry = new GFX.BufferGeometry();
    const position = new GFX.BufferAttribute(data.position.slice(), 3);
    const normal = new GFX.BufferAttribute(data.normal.slice(), 3);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    if (data.uv) geometry.setAttribute('uv', new GFX.BufferAttribute(data.uv, 2));
    geometry.setIndex(new GFX.BufferAttribute(data.index, 1));
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius *= 1.6;
    const mesh = new GFX.Mesh(geometry, mats[data.material] ?? mats.gi);
    mesh.name = data.name;
    mesh.castShadow = data.material !== 'skin';
    mesh.receiveShadow = true;
    group.add(mesh);
    const part = { name: data.name, mesh, data, position, normal, line: null };
    const width = (LINE[data.material] ?? 0) * outline;
    if (LINE[data.material]) {
      const lg = new GFX.BufferGeometry();
      const lp = new GFX.BufferAttribute(new Float32Array(data.position.length), 3);
      lg.setAttribute('position', lp);
      lg.setIndex(geometry.index);
      lg.boundingSphere = geometry.boundingSphere;
      const line = new GFX.Mesh(lg, mats.line);
      line.name = `${data.name} line`;
      line.castShadow = false;
      group.add(line);
      line.visible = width > 0;
      part.line = { mesh: line, position: lp, width, base: LINE[data.material] };
    }
    return part;
  });

  let style = { stance: 'karate' };
  let ink = outline, last = { clip: 'idle', t: 0, time: 0 };
  const fromPose = new Float32Array(skeleton.names.length * 9);
  // What each hand holds: { thing, object, y (where up its grip the fist is), second (where a second hand takes
  // it), hands, fist (fistRound's), scale, slant }.
  const held = { L: null, R: null };
  const handOf = { L: skeleton.index.get('handL'), R: skeleton.index.get('handR') };
  const wrist = skeleton.pivots[handOf.L];
  const own = (s) => ({ ...style, ...(s.attack ? { attack: s.attack } : {}), ...(s.stance ? { stance: s.stance } : {}) });

  /** The clip `state` names, posed; `mix` of the way on from the clip in `state.from`, if it has one. */
  function move(state) {
    const mix = state.from ? Math.min(1, Math.max(0, state.mix ?? 1)) : 1;
    // Only a weapon in his hand puts him in a fighting stance with it; one made for two hands is swung with both.
    const armed = held.R && held.L ? 'both' : held.R ? 'R' : held.L ? 'L' : null;
    const both = armed === 'R' || armed === 'L' ? held[armed].hands === 'two-handed' : false;
    const styled = (s) => ({ ...own(s), ...(armed ? { armed, both } : {}), heavy: style.heavy ?? 0 });
    if (mix < 1 && typeof state.from === 'object') {
      moveHuman(skeleton, state.from, styled(state.from));
      skeleton.pose.forEach((p, b) => { fromPose.set(p.rot, b * 9); fromPose.set(p.move, b * 9 + 3); fromPose.set(p.scale, b * 9 + 6); });
      skeleton.reset();
    }
    moveHuman(skeleton, state, styled(state));
    if (mix >= 1 || typeof state.from !== 'object') return;
    skeleton.pose.forEach((p, b) => {
      const o = b * 9;
      for (let a = 0; a < 3; a++) {
        p.rot[a] = fromPose[o + a] + (p.rot[a] - fromPose[o + a]) * mix;
        p.move[a] = fromPose[o + 3 + a] + (p.move[a] - fromPose[o + 3 + a]) * mix;
        p.scale[a] = fromPose[o + 6 + a] + (p.scale[a] - fromPose[o + 6 + a]) * mix;
      }
    });
  }

  /**
   * How much the other hand takes the weapon in hand `side` too, in `state`: in the stances made with both hands,
   * and in every swing of a weapon made for two (on as the swing starts, off as it ends).
   */
  function twoHanded(state, side) {
    const other = side === 'R' ? 'L' : 'R';
    if (!held[side] || held[other]) return 0;
    const o = own(state);
    if ((state.clip === 'stance' || state.clip === 'attack') && stanceTakesBoth(state, o)) return 1;
    if (state.clip !== 'attack') return 0;
    const swing = WEAPON_SWINGS.has(o.attack) || UNARMED.has(o.attack) ? o.attack : 'slash';
    if (!(swing === 'chop' || (WEAPON_SWINGS.has(swing) && held[side].hands === 'two-handed'))) return 0;
    const t = state.t ?? 0;
    return Math.min(1, Math.max(0, (t - 0.04) / 0.12)) * Math.min(1, Math.max(0, (0.88 - t) / 0.12));
  }

  /** Where the thing in hand `S` is (3×4, its own frame to his), the hand as it is posed now. */
  const heldMatrix = (S) => compose(boneMatrix(skeleton, handOf[S]), heldRest(held[S].fist, S, held[S].y, held[S].scale, held[S].slant));

  function pose(state = {}) {
    last = state;
    skeleton.reset();
    move(state);
    // A grip turns across the palm as far as a clip bends the wrist past what a wrist does (as the human's).
    for (const S of ['L', 'R']) {
      const h = held[S];
      if (!h) continue;
      const rot = skeleton.bone(`hand${S}`).rot;
      h.slant = Math.min(WRIST.diagonal, Math.max(0, rot[0] - WRIST.ulnar * 0.5));
      rot[0] -= h.slant;
    }
    // The other hand on the grip of a weapon made for two (part way, crossfading in or out of a move that takes it).
    const holder = held.R && !held.L ? 'R' : held.L && !held.R ? 'L' : null;
    const mix = state.from ? Math.min(1, Math.max(0, state.mix ?? 1)) : 1;
    const grip = !holder ? 0 : twoHanded(state, holder) * mix + (mix < 1 && typeof state.from === 'object' ? twoHanded(state.from, holder) * (1 - mix) : 0);
    skeleton.compute();
    if (grip > 0) {
      const h = held[holder], O = holder === 'R' ? 'L' : 'R';
      // The holding hand brought in front of him first, the grip's middle (between the fists) over his breastbone.
      // (In a stance, the blade straight ahead of him too: a swing goes where the swing takes it.)
      const W = heldMatrix(holder), mid = applyMatrix(W, [0, (h.y + h.second) / 2, 0]);
      const heading = state.clip === 'stance' ? unitOf([W[1], W[5], W[9]]) : null;
      centerOn(skeleton, holder, mid, heading, grip);
      // The second hand's matrix that puts its fist round the grip at `second`: the weapon where the first has it.
      const target = compose(heldMatrix(holder), invert(heldRest(h.fist, O, h.second, h.scale)));
      reachHand(skeleton, O, target, grip);
    }
    const fighting = state.clip === 'stance' || state.clip === 'attack';
    for (const S of ['L', 'R']) {
      const O = S === 'R' ? 'L' : 'R';
      const shape = held[S] ? wrapShape(FINGERS, held[S].fist, held[S].slant)
        : held[O] && grip > 0.5 ? wrapShape(FINGERS, held[O].fist) : style.hands ?? (fighting ? 'fist' : 'relaxed');
      curlFingers(skeleton, FINGERS, shape, S);
    }
    skeleton.compute();
    for (const S of ['L', 'R']) {
      const h = held[S];
      if (!h) continue;
      const M = heldMatrix(S);
      h.object.matrix.set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1);
      h.object.matrixWorldNeedsUpdate = true;
    }
    for (const p of parts) {
      const P = p.position.array, N = p.normal.array;
      skinDual(p.data, skeleton, P, N);
      p.position.needsUpdate = p.normal.needsUpdate = true;
      if (!p.line) continue;
      const L = p.line.position.array, w = p.line.width;
      for (let i = 0; i < P.length; i++) L[i] = P[i] + N[i] * w;
      p.line.position.needsUpdate = true;
    }
  }

  /** Puts down what hand `S` holds (nothing is posed again). */
  function letGo(S) {
    const h = held[S];
    if (!h) return;
    group.remove(h.object);
    h.object.matrixAutoUpdate = true;
    held[S] = null;
  }

  /**
   * Takes weapon `thing` (anything weapons/ builds: its `gripBounds` say where its grip is) in hand `hand` ('R' or
   * 'L'), by its grip just under its guard, his fingers closed round it as thick as it is. One made for two hands
   * (its `handling`) takes the other hand too, in the moves that call for it: what that hand held is put down.
   */
  function hold(thing, { hand = 'R' } = {}) {
    const S = hand === 'L' || hand === 'left' ? 'L' : 'R', O = S === 'R' ? 'L' : 'R';
    const object = thing.group ?? thing;
    const bounds = thing.gripBounds;
    if (!bounds) throw new Error('shonen: hold takes a weapon (something with gripBounds)');
    letGo(S);
    const hands = thing.handling?.hands ?? 'one-handed';
    if (held[O] && (hands === 'two-handed' || held[O].hands === 'two-handed')) letGo(O);
    const y = Math.max((bounds.bottom + bounds.top) / 2, bounds.top - 0.05);
    const gap = typeof thing.secondGrip === 'number' ? thing.secondGrip : SECOND_GRIP;
    const fist = fistRound(FINGERS, wrist, gripRadius(GFX, object, bounds));
    object.matrixAutoUpdate = false;
    group.add(object);
    held[S] = { thing, object, y, second: Math.max(bounds.bottom + 0.035, y - gap), hands, fist, scale: [object.scale.x, object.scale.y, object.scale.z], slant: 0 };
    pose(last);
    return api;
  }

  pose({ clip: 'idle', t: 0, time: 0 });
  const api = {
    group, skeleton, parts, pose, hold,
    /** Puts down what hand `hand` holds ('R' or 'L'; both, if none is named). */
    release(hand = null) {
      for (const S of hand ? [hand === 'L' || hand === 'left' ? 'L' : 'R'] : ['L', 'R']) letGo(S);
      pose(last);
      return api;
    },
    /** What hand `hand` holds ('R' or 'L'), or null. */
    held(hand = 'R') { return held[hand === 'L' || hand === 'left' ? 'L' : 'R']?.thing ?? null; },
    get style() { return style; },
    setStyle(next) { style = { stance: 'karate', ...next }; return api; },
    /** How thick his ink lines are, as a share of their own (0 hides them). */
    get ink() { return ink; },
    setInk(v) {
      ink = Math.max(0, v);
      for (const p of parts) if (p.line) { p.line.width = p.line.base * ink; p.line.mesh.visible = ink > 0; }
      pose(last);
      return api;
    },
  };
  return api;
}
