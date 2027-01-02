/**
 * What the people drawn in Blender's Grease Pencil and stood up in three dimensions share (Paint Guy, paint.js, the
 * Accountant, accountant.js, Senator Banhammer, senator.js, and Senator Burnout, burnout.js; scripts/drawn-people builds them), and
 * Open Source Jesus (open-source-jesus.js), who is made of Paint Guy: how one is put together from his data, posed, and given things.
 *
 * Each has the human's skeleton (the same bones, by name, at his own joints), so every clip the human plays poses him
 * (human/motion.js), and his strokes move with the skin, hair and cloth they are drawn on. He can use whatever the library
 * has for a person's hands: weapons and tools by their grips, one in each hand or both hands on one; a ball, a coin or a book;
 * a guitar or a bass on its strap, a drum kit, a microphone; a fishing rod, a wheel or a tiller (angling.js).
 *
 * A figure gives this his name, data and colors, how he is drawn (`drawing`) and what his face does (`face`).
 */
import { Skeleton, skinDual } from '../models/rig.js';
import { createCarrying, holdOf, HOLDS } from './drawn/carry.js';
import { strokeGeometry } from './drawn/line.js';
import { singing, speech, yelling } from './human.js';
import { armDepth, clearArms, inBody, measure } from './human/clearance.js';
import { onHands } from './human/dance.js';
import { BLADE_MOVES, BOWS, STANCE_DATA, stanceTakesBoth } from './human/martial.js';
import { createKeeper, pointsOf, ROOM } from './human/keep.js';
import { elbowsOf, laidIn, laidOn } from './human/lap.js';
import { CLIPS, moveHuman } from './human/motion.js';
import { createMusic, isInstrument, isMicrophone, isMotorcycle, isSeat } from './music.js';
import { decodePart } from './shonen.js';
import { crownOf, flatPoints, gripIn, isRaised, RAISED_SLANT, raisedIn, raiseArm, turnedFront } from './raise.js';
import { guardArm, hasStraps, holdAside, shieldPoints, shieldUp, STRAP, strapPlace } from './shield.js';
import { applyMatrix, boneMatrix, centerOn, compose, easeWrist, fistRound, gripRadius, heldRest, invert, pinchWrist, reachHand, wrapShape } from './shonen/grip.js';
import { SHONEN_HANDS, curlFingers } from './shonen/hands.js';
import { createDresser } from './shonen/held.js';
import { blendPose, pacer } from '../motion.js';

export { CLIPS };

/** The hand shapes `setStyle({ hands })` takes. */
export const DRAWN_HANDS = Object.freeze(Object.keys(SHONEN_HANDS));

/** The swings made with a weapon (any other attack, with one made for two hands, is swung as a slash). */
const SWINGS = new Set(['slash', 'chop', 'thrust', 'smite', ...BLADE_MOVES]);
/** How far below the first hand on a grip the second takes it (meters), and how far a wrist bends and a grip slants (as the shonen's). */
const SECOND_GRIP = 0.09, ULNAR = 0.62, DIAGONAL = 0.5;
/** What he holds is let out this little for its line (the line's shader does the rest). */
const HELD_SHELL = 0.02;
/** How many times a second he is drawn again, a little differently. */
const BOIL = 6;
const SIDES = ['L', 'R'], otherOf = (S) => (S === 'R' ? 'L' : 'R');
const sideOf = (hand) => (hand === 'L' || hand === 'left' ? 'L' : 'R');
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease01 = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const unitOf = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const crossOf = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Several parts' data as one, for measuring. */
const joined = (all) => {
  const of = (key, size) => { const out = new Float32Array(all.reduce((n, d) => n + d.count * size, 0)); let at = 0; for (const d of all) { out.set(d[key], at); at += d.count * size; } return out; };
  return { count: all.reduce((n, d) => n + d.count, 0), position: of('position', 3), skinIndex: of('skinIndex', 4), skinWeight: of('skinWeight', 4) };
};

/** What a face does in `state`, each 0 to 1: `open` (the jaw), `stern` (the brows drawn down), `lift` (or up) and `blink` (his eyes shut, if he has any); and whether he is `speaking`. */
function faceOf(state) {
  const { clip, time = 0, t = 0 } = state;
  const swing = clip === 'attack' ? Math.sin(Math.PI * clamp(t)) ** 2 : 0;
  const said = clip === 'yell' || state.yell ? yelling(time) : clip === 'sing' ? singing(time, state.tune) : clip === 'talk' || state.speaking ? speech(time) : null;
  const shut = Math.max(0, 1 - Math.abs(((time + 0.78) % 3.7) - 1.85) / 0.095);
  return {
    speaking: Boolean(said),
    blink: clip === 'ko' ? clamp(t * 2) : ease01(shut),
    open: Math.max(clamp(said?.jaw ?? 0), 0.45 * swing, clip === 'hit' ? 0.5 * Math.sin(Math.PI * clamp(t)) : 0, clip === 'win' ? 0.45 : 0),
    stern: clip === 'attack' || clip === 'stance' ? 1 : clip === 'yell' || state.yell ? 0.8 : clip === 'read' ? 0.3 : 0,
    lift: clip === 'win' || clip === 'wave' ? 0.8 : clip === 'hit' || clip === 'leap' ? 1 : clip === 'sing' ? 0.5 + 0.4 * Math.sin(time * 3.1) : clip === 'talk' ? 0.35 + 0.35 * Math.sin(time * 2.3) : 0,
  };
}

/**
 * Puts a figure together. `data` is his module's ({ BONES, BOUNDS, FINGERS, PARTS }; a part measured in `bounds` of its own says so); `palette` his colors, which `look` changes;
 * `astride(data, skeleton)`, if he wears a skirt, how a part (its rest data) lies on him on a motorcycle; `solid` the forms his arms are kept out of, the first his face, and `hat` those on his head. `drawing(GFX, colors, VIEWS)` gives how he is drawn: `surface(part)` its
 * material, `line(part)` the material of the line round it and `stroke(part)` the one its pen strokes are drawn with (or null; drawn/line.js), `rest`
 * whether its shaders want each point's place at rest (as `color`), `held` the materials of what he has (shonen/held.js), and
 * `set({ color: [key, value], ink, boil, pixelRatio, head })`, `head` where his head is now ({ matrix, at }). `face(skeleton, { open, stern, lift, speaking, blink }, state)` moves his face and fits the pose. `fitHand(shape)` fits the curl to the thickness of the fingers.
 */
export function createDrawnFigure(GFX, { name, data: { BONES, BOUNDS, FINGERS, PARTS, VIEWS }, palette, look = {}, outline = 1, solid, hat = [], art = 'pen', drawing, face, fitHand = null, gearFit = {}, astride = null, drape = null, clothing = null }) {
  const skeleton = new Skeleton(BONES), group = new GFX.Group(), colors = { ...palette }, drawn = drawing(GFX, colors, VIEWS);
  group.name = name;

  // One sphere round all of him, with room to be posed, to be culled by.
  const tall = BOUNDS[1][1], sphere = new GFX.Sphere(new GFX.Vector3(0, tall / 2, 0), tall);
  const add = (title, geometry, material, shadow) => {
    const mesh = new GFX.Mesh(geometry, material);
    mesh.name = title;
    mesh.castShadow = shadow;
    geometry.boundingSphere = sphere;
    group.add(mesh);
    return mesh;
  };
  const parts = PARTS.map((part) => {
    const data = decodePart(part, part.bounds ?? BOUNDS), index = new GFX.BufferAttribute(data.index, 1);
    const position = new GFX.BufferAttribute(data.position.slice(), 3), normal = new GFX.BufferAttribute(data.normal.slice(), 3);
    const p = { name: data.name, data, position, normal, mesh: null, line: null, strokes: null };
    if (drawn.stroke(data)) {
      p.strokes = strokeGeometry(GFX, data);
      p.mesh = add(data.name, p.strokes.geometry, drawn.stroke(data), false);
      return p;
    }
    const geometry = new GFX.BufferGeometry();
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    if (data.uv) geometry.setAttribute('uv', new GFX.BufferAttribute(data.uv, 2));
    if (drawn.rest) geometry.setAttribute('color', new GFX.BufferAttribute(data.position, 3));
    geometry.setIndex(index);
    const line = drawn.line(data);
    p.mesh = add(data.name, geometry, drawn.surface(data), solid.includes(data.name) || Boolean(line));
    if (line) p.line = add(`${data.name} line`, geometry, line, false);
    return p;
  });
  // (His head is all that is on it: a cap and its bill as much as his face.)
  const dataOf = (n) => parts.find((p) => p.name === n).data, [skinned, ...others] = solid;
  const body = measure([joined([skinned, ...hat].map(dataOf)), ...others.map(dataOf)], skeleton.names, skeleton.pivots, 1, { fingers: true, shins: true });
  // (And with his shoulders to the root of his neck, for what is in his hands: his own arms are where they belong there.)
  const whole = measure([joined([skinned, ...hat].map(dataOf)), ...others.map(dataOf)], skeleton.names, skeleton.pivots, 1, { fingers: true, shins: true, toNeck: true });

  let style = { stance: 'boxing' }, last = { clip: 'idle', t: 0, time: 0 }, ink = outline;
  const size = skeleton.names.length * 9, fromPose = new Float32Array(size), frozen = { pose: new Float32Array(size), state: null };
  const store = (into) => skeleton.pose.forEach((p, b) => { into.set(p.rot, b * 9); into.set(p.move, b * 9 + 3); into.set(p.scale, b * 9 + 6); });
  // What each fist holds: { thing, object, y (where up its grip the fist is), second (where the other hand takes it), bar, hands, fist, radius, scale, slant, place }.
  const held = { L: null, R: null }, carrying = createCarrying(GFX, { skeleton, fingers: FINGERS, group, bowlOffset: gearFit.bowlOffset });
  const handOf = { L: skeleton.index.get('handL'), R: skeleton.index.get('handR') }, wrist = skeleton.pivots[handOf.L], fists = {};
  const keep = createKeeper(skeleton, whole);
  const styleOf = (s) => ({ ...style, ...(s.attack ? { attack: s.attack } : {}), ...(s.stance ? { stance: s.stance } : {}) });
  const cameFrom = (s) => (s.from === 'frozen' ? frozen.state : typeof s.from === 'object' ? s.from : null);
  const mixOf = (s) => (cameFrom(s) ? clamp(s.mix ?? 1) : 1);
  /** Whether hand `S` has something to fight with in it (a shield leaves him as he fights without one). */
  const wields = (S) => Boolean(held[S] && !held[S].strapped);
  const heldMatrix = (S) => {
    const h = held[S];
    if (h.place) return h.place;
    const M = compose(boneMatrix(skeleton, handOf[S]), heldRest(h.fist, S, h.y, h.scale, h.slant));
    return h.turned ? compose(M, h.turned) : M;
  };
  const insideHim = (p, r = 0) => inBody(skeleton, body, p, r);
  const crown = crownOf(parts.map((p) => p.data.position));
  const music = createMusic(GFX, {
    skeleton, root: group, parent: group, art: () => art, instrumentFit: gearFit.instrument,
    surfaces: () => parts.filter((p) => solid.includes(p.name) || /^(sole|shoe)/.test(p.name)).map((p) => ({ position: p.data.position, skinIndex: p.data.skinIndex, skinWeight: p.data.skinWeight, index: p.data.index, posed: p.position.array })),
  });
  const dresser = createDresser(GFX);

  /** How far out his elbows go, sitting with his hands on his thighs: worked out when he first does. */
  let elbows = null;
  /** The clip `state` names, posed, his face too; `mix` of the way on from what it crossfades from. */
  function move(state) {
    const armed = wields('R') && wields('L') ? 'both' : wields('R') ? 'R' : wields('L') ? 'L' : null;
    const both = armed === 'R' || armed === 'L' ? held[armed].hands === 'two-handed' : false;
    const play = (s) => {
      skeleton.reset();
      moveHuman(skeleton, s, { ...styleOf(s), ...(armed ? { armed, both } : {}), heavy: style.heavy ?? 0, ...(elbows ? { elbows } : {}) });
      face(skeleton, faceOf(s), { ...style, ...s });
    };
    const from = cameFrom(state), mix = mixOf(state);
    if (laidIn(state, from, mix)) elbows ??= elbowsOf(body, skeleton);
    if (mix < 1 && state.from === 'frozen') fromPose.set(frozen.pose);
    else if (mix < 1) { play(from); store(fromPose); }
    play(state);
    if (mix >= 1) return;
    blendPose(skeleton, fromPose, mix);
  }

  /** How much the other hand takes the weapon in hand `S` too, in `state`: in stances made for both, and in swings of one made for two. */
  function twoHanded(state, S) {
    const o = styleOf(state);
    if ((state.clip === 'stance' || state.clip === 'attack') && stanceTakesBoth(state, o)) return 1;
    if (state.clip !== 'attack' || !(o.attack === 'chop' || (SWINGS.has(o.attack) && held[S].hands === 'two-handed'))) return 0;
    const t = state.t ?? 0;
    // (A shovel's bar is further from his other hand than the rest of a sword's grip, and he is longer going to it and coming back.)
    return held[S].bar ? ease01((t - 0.02) / 0.24) * ease01((0.96 - t) / 0.26) : clamp((t - 0.04) / 0.12) * clamp((0.88 - t) / 0.12);
  }

  /** Where hand `S` is `amount` of the way from where it is to `target` (3×4): its wrist straight there, whatever its arm does about it. */
  function toward(S, target, amount) {
    if (amount >= 1) return target;
    const b = skeleton.index.get(`hand${S}`), from = Array.from(boneMatrix(skeleton, b)), at = skeleton.pivots[b];
    const turnOf = (M) => new GFX.Quaternion().setFromRotationMatrix(new GFX.Matrix4().set(M[0], M[1], M[2], 0, M[4], M[5], M[6], 0, M[8], M[9], M[10], 0, 0, 0, 0, 1));
    const e = new GFX.Matrix4().makeRotationFromQuaternion(turnOf(from).slerp(turnOf(target), amount)).elements;
    const p = applyMatrix(from, at), q = applyMatrix(target, at), M = [e[0], e[4], e[8], 0, e[1], e[5], e[9], 0, e[2], e[6], e[10], 0], o = applyMatrix(M, at);
    for (let k = 0; k < 3; k++) M[k * 4 + 3] = p[k] + (q[k] - p[k]) * amount - o[k];
    return M;
  }

  /**
   * Hand `S` closed round a grip at `at` (in his group's space) running `along`, its knuckles leading `out`; `radius` thick, `slant` across
   * the palm. With `place` (3×4), what that hand holds is put there, and the hand goes to it. With `ease`, how it is turned about the
   * grip is only where to start from, and `ease: 'loose'` is for something small enough to lie any way in the fingers. Gives the hand's shape.
   */
  function takeGrip(S, { at, along, out, radius = 0.012, slant = 0, place = null, amount = 1, ease = false }) {
    const y = unitOf(along), d = out[0] * y[0] + out[1] * y[1] + out[2] * y[2], x = unitOf(out.map((v, i) => v - d * y[i])), z = crossOf(x, y);
    const h = held[S], fist = h ? h.fist : (fists[radius] ??= fistRound(FINGERS, wrist, radius));
    const make = (roll, sl) => {
      const c = Math.cos(roll), q = Math.sin(roll), X = x.map((v, i) => v * c + z[i] * q), Z = z.map((v, i) => v * c - x[i] * q);
      return compose([X[0], y[0], Z[0], at[0], X[1], y[1], Z[1], at[1], X[2], y[2], Z[2], at[2]], invert(heldRest(fist, S, 0, [1, 1, 1], sl)));
    };
    if (ease === 'loose') {
      const { target, swivel } = pinchWrist(skeleton, S, fist, at, { inside: insideHim });
      reachHand(skeleton, S, target, amount, swivel);
      return wrapShape(FINGERS, fist, slant, { over: true });
    }
    const way = ease ? easeWrist(skeleton, S, make, { slant, inside: insideHim }) : { roll: 0, slant, swivel: 0 };
    reachHand(skeleton, S, toward(S, make(way.roll, way.slant), amount), 1, way.swivel * amount);
    if (h && place) h.place = place;
    return wrapShape(FINGERS, fist, way.slant, { over: Boolean(ease) });
  }

  /** The second hand on what hand `holder` has, `grip` of the way. Gives its shape. */
  function takeBoth(state, holder, grip) {
    const h = held[holder], O = otherOf(holder), W = heldMatrix(holder);
    centerOn(skeleton, holder, applyMatrix(W, [0, (h.y + (h.bar ? h.bar.at[1] : h.second)) / 2, 0]), state.clip === 'stance' ? unitOf([W[1], W[5], W[9]]) : null, grip);
    keep.both(holder, { points: h.points, at: h.bar?.at ?? [0, h.second, 0], middle: [0, (h.y + h.second) / 2, 0], room: h.bar ? null : 0.045, matrix: () => heldMatrix(holder), amount: grip });
    const M = heldMatrix(holder);
    if (!h.bar) {
      reachHand(skeleton, O, compose(M, invert(heldRest(h.fist, O, h.second, h.scale))), grip);
      return wrapShape(FINGERS, h.fist);
    }
    // (A tool whose second hand has a place of its own, as a shovel's on the bar of its handle.)
    const way = ([a, b, c]) => unitOf([0, 1, 2].map((r) => M[r * 4] * a + M[r * 4 + 1] * b + M[r * 4 + 2] * c));
    return takeGrip(O, { at: applyMatrix(M, h.bar.at), along: way(h.bar.axis ?? [0, 1, 0]), out: way([0, -1, 0]), radius: h.radius, amount: grip, ease: true });
  }

  /** Keeps his arms out of his body: one that would pass into it is swung out from the shoulder just enough. */
  function clear(sides, him = body) {
    if (!sides.length) return;
    const was = armDepth(skeleton, him), clip = sides.map((S) => skeleton.bone(`arm${S}`).rot.slice());
    if (!clearArms(skeleton, him, skeleton.pivots, sides)) return;
    skeleton.compute();
    for (let pass = 0; pass < 3; pass++) {
      const deep = armDepth(skeleton, him), inside = sides.filter((S) => deep[S] > 0.002);
      if (!inside.length || !clearArms(skeleton, him, skeleton.pivots, inside, 0.16)) break;
      skeleton.compute();
    }
    // (An arm the turn left further in, across the chest say, goes back to where the clip has it.)
    const now = armDepth(skeleton, him), worse = sides.filter((S) => now[S] > was[S] + 0.01);
    for (const S of worse) skeleton.bone(`arm${S}`).rot.splice(0, 3, ...clip[sides.indexOf(S)]);
    if (worse.length) skeleton.compute();
  }

  /** Keeps his stride as his speed changes. */
  const pace = pacer();
  /**
   * Poses him: the human's states ({ clip, t, time, speed, seed, stance, attack, dance, bow, speaking, yell }), and `from` and `mix` to
   * crossfade from another (or from 'frozen'). `turns` ({ bone: [x, y, z] }) and `shift` are added to the clip, and `grips` puts his hands
   * where they are told to be ({ L, R }, or a function of (point, inside) that gives them): what angling.js works him by.
   */
  function pose(given = {}) {
    const state = pace(given);
    last = state;
    move(state);
    for (const [bone, by] of Object.entries(state.turns ?? {})) { const { rot } = skeleton.bone(bone); for (let a = 0; a < 3; a++) rot[a] += by[a] ?? 0; }
    if (state.shift) { const { move: at } = skeleton.bone('hips'); for (let a = 0; a < 3; a++) at[a] += state.shift[a]; }
    // (A sign on a stick is carried up over his head, but in a fight: raise.js.)
    const raised = raisedIn(state, style, cameFrom(state), mixOf(state));
    // A grip turns across the palm as far as a clip bends the wrist past what a wrist does.
    for (const S of SIDES) {
      if (!held[S]) continue;
      const { rot } = skeleton.bone(`hand${S}`);
      held[S].place = null;
      if (held[S].strapped) continue;
      const slant = clamp(rot[0] - ULNAR * 0.5, 0, DIAGONAL);
      rot[0] -= slant;
      held[S].slant = isRaised(held[S]) ? slant + (RAISED_SLANT - slant) * raised : slant;
      if (isRaised(held[S])) held[S].turned = null;
    }
    skeleton.compute();
    keep.next();
    const holder = wields('R') && !held.L && !carrying.has('L') ? 'R' : wields('L') && !held.R && !carrying.has('R') ? 'L' : null, mix = mixOf(state);
    const grip = holder ? twoHanded(state, holder) * mix + (mix < 1 ? twoHanded(cameFrom(state), holder) * (1 - mix) : 0) : 0;
    const closed = {};
    if (holder && held[holder].slide) { const { slide: [one, both] } = held[holder]; held[holder].y = one + (both - one) * grip; }
    if (grip > 0) { const shape = takeBoth(state, holder, grip); if (grip > 0.5) closed[otherOf(holder)] = shape; }
    const grips = (typeof state.grips === 'function' ? state.grips((bone, p) => skeleton.point(bone, p), insideHim) : state.grips) ?? {};
    for (const S of ['R', 'L']) if (grips[S]) closed[S] = takeGrip(S, grips[S]);
    const fighting = state.clip === 'stance' || state.clip === 'attack';
    const kneeling = state.clip === 'stance' ? Boolean(STANCE_DATA[state.stance ?? style.stance]?.kneeling) : state.clip === 'bow' && Boolean(BOWS[state.bow ?? style.bow]?.kneeling) || onHands(state, style);
    /** What has hand `S` up: what is in it, or in the other one if that is carried in both. */
    const lifts = (S) => { const O = otherOf(S); return isRaised(held[S]) ? held[S] : isRaised(held[O]) && held[O].hands === 'two-handed' && !carrying.has(S) && !held[S] && !grips[O] ? held[O] : null; };
    for (const S of SIDES) {
      const shape = closed[S] ?? (raised > 0.5 && !held[S] && lifts(S) ? wrapShape(FINGERS, lifts(S).fist, lifts(S).slant) : null) ?? (held[S] ? wrapShape(FINGERS, held[S].fist, held[S].slant) : carrying.shape(S) ?? style.hands ?? (kneeling || state.clip === 'slouch' ? 'flat' : fighting ? 'fist' : 'relaxed'));
      curlFingers(skeleton, FINGERS, fitHand ? fitHand(shape) : shape, S);
    }
    skeleton.compute();
    // (Not arms on a grip held in both hands, nor laid on his thighs or the floor: they are where they should be.)
    const placed = (S) => Boolean(grips[S]), up = (S) => raised >= 1 && Boolean(lifts(S));
    const laid = laidIn(state, cameFrom(state), mix);
    if (!(grip > 0) && !kneeling) clear(SIDES.filter((S) => !placed(S) && !up(S)), laidOn(body, laid, SIDES.filter((S) => !held[S])));
    // (A shield is carried at his side, and brought up before him in a fight, whatever that arm would have done.)
    for (const S of SIDES) {
      if (!held[S]?.strapped || placed(S)) continue;
      guardArm(skeleton, FINGERS, S, shieldUp(state, cameFrom(state), mix));
    }
    if (grip > 0) {
      // (Its other hand, still on its way there or back, kept out of him too.)
      if (grip < 0.98 && keep.handDepth(otherOf(holder)) > 0) { keep.hand(otherOf(holder)); skeleton.compute(); }
      SIDES.forEach((S) => keep.elbow(S));
    }
    else {
      keep.clear(kneeling ? [] : SIDES.filter((S) => !placed(S) && !up(S) && !carrying.has(S) && (held[S] ? !held[S].strapped : !laid)),
        Object.fromEntries(SIDES.filter((S) => held[S] && !placed(S) && !up(S)).map((S) => [S, { points: held[S].points, strapped: held[S].strapped, matrix: () => heldMatrix(S), aside: () => holdAside(skeleton, FINGERS, S) }])));
    }
    for (const S of SIDES) {
      const h = held[S];
      if (!isRaised(h) || placed(S)) continue;
      const both = Boolean(!held[otherOf(S)] && lifts(otherOf(S)));
      if (raised > 0) raiseArm(skeleton, FINGERS, S, { ...h.thing.raised, crown, state, from: cameFrom(state), mix, up: raised, both, gap: h.y - h.second, grip: (T) => gripIn(heldRest(h.fist, T, 0, [1, 1, 1], h.slant)) });
      h.turned = turnedFront(skeleton, heldMatrix(S), raised);
    }
    carrying.reach(state);
    keep.clear([], Object.fromEntries(SIDES.map((S) => [S, carrying.solid(S)])));
    for (const S of SIDES) if (carrying.has(S)) keep.elbow(S);
    // What he plays, laid against him as he stands now, and his hands on it.
    const full = { L: held.L ?? carrying.thing('L'), R: held.R ?? carrying.thing('R') };
    music.pose({ ...state, dance: state.dance ?? style.dance }, full);
    // The very last word on the bones, after what is sat on, ridden or played: a pose set by hand (diorama.js's `turnedBy`).
    if (state.adjust) { state.adjust(skeleton); skeleton.compute(); }
    for (const S of SIDES) {
      if (!held[S]) continue;
      held[S].object.matrix.set(...heldMatrix(S), 0, 0, 0, 1);
      held[S].object.matrixWorldNeedsUpdate = true;
    }
    carrying.place(state);
    const headBone = skeleton.index.get('head');
    drawn.set({ boil: Math.floor((state.time ?? 0) * BOIL), head: { matrix: boneMatrix(skeleton, headBone), at: skeleton.pivots[headBone] } });
    skin();
    music.lay();
    dresser.draw([...SIDES.flatMap((S) => (held[S] ? [held[S].object] : [])), ...carrying.objects, ...music.objects].map((object) => ({ object, lines: true })), drawn.held, ink > 0 ? HELD_SHELL : 0);
    return api;
  }

  /** A top as it lies on somebody sitting: the front of its hem let down between the thighs, not held up over the lap by the two of them. */
  function tucked(p) {
    if (!/^(coat|jacket|shirt)/.test(p.name)) return p.data;
    if (!p.tucked) {
      const position = p.data.position.slice(), [, hip, back] = skeleton.pivots[skeleton.index.get('hips')];
      for (let i = 0; i < position.length; i += 3) {
        const ahead = position[i + 2] - back;
        if (ahead <= 0) continue;
        const low = ease01((hip + 0.045 - position[i + 1]) / 0.10), middle = 1 - ease01((Math.abs(position[i]) - 0.02) / 0.075);
        position[i + 2] = back + ahead * (1 - low * (0.12 + 0.95 * middle));
      }
      p.tucked = { ...p.data, position };
    }
    return p.tucked;
  }

  function skin() {
    const sat = Boolean(music.bike || music.kit), fit = drape?.(skeleton);
    for (const p of parts) {
      skinDual(music.bike && astride ? (p.astride ??= astride(p.data, skeleton)) : sat ? tucked(p) : clothing ? clothing(p, fit) : p.data, skeleton, p.position.array, p.normal.array);
      p.position.needsUpdate = p.normal.needsUpdate = true;
      p.strokes?.lay(p.position.array);
    }
  }

  /** Puts down what hand `S` has (nothing is posed again); an open book leaves both. */
  function letGo(S) {
    if (carrying.has(S)) { carrying.drop(S); if (carrying.has(S)) carrying.drop('R'); }
    if (!held[S]) return;
    group.remove(held[S].object);
    held[S].object.matrixAutoUpdate = true;
    held[S] = null;
  }
  /** Points spread over a thing, in the frame its matrix takes to his (its own scale left out), but for those `skip` says to leave. */
  const pointsIn = (object, skip) => pointsOf(GFX, object, { skip }).map((p) => [...p, ROOM]);
  /** A shield on forearm `S` (shield.js). */
  function strapOn(thing, S) {
    const object = thing.group ?? thing;
    object.matrixAutoUpdate = false;
    group.add(object);
    held[S] = {
      thing, object, y: 0, second: 0, bar: null, hands: 'one-handed', radius: STRAP, fist: fistRound(FINGERS, wrist, STRAP), scale: object.scale.toArray(), slant: 0, place: null,
      strapped: true, turned: strapPlace(thing, S), points: shieldPoints(GFX, object),
    };
  }
  const check = (ok, what) => { if (!ok) throw new Error(`${name}: ${what}`); };
  const show = () => { for (const p of parts) if (p.line) p.line.visible = ink > 0; drawn.set({ ink }); };

  const api = {
    group, skeleton, parts, pose,
    /** Keeps the pose as it is shown now, to crossfade from (`pose({ ...state, from: 'frozen', mix })`): a move that cuts in on another never snaps. */
    freeze() {
      music.freeze();
      store(frozen.pose);
      frozen.state = last.from === 'frozen' && (last.mix ?? 1) < 0.5 ? frozen.state : { ...last, from: undefined };
    },
    /** Where point `p` of bone `bone` (at rest) is as he is posed, in his group's space. */
    point: (bone, p) => skeleton.point(bone, p),
    get style() { return style; },
    /** How he moves: `stance`, `attack`, `dance`, `bow`, `heavy`, and `hands` (DRAWN_HANDS) to hold his hands so whatever the clip. */
    setStyle(next) { style = { stance: 'boxing', ...next }; return api; },
    get look() { return { ...colors }; },
    /** Changes any of his colors; null puts one back. */
    setLook(patch) {
      for (const key of Object.keys(patch)) check(Object.hasOwn(palette, key), `no color ${key}; choose ${Object.keys(palette).join(', ')}`);
      for (const [key, color] of Object.entries(patch)) { colors[key] = color ?? palette[key]; drawn.set({ color: [key, colors[key]] }); }
      return api;
    },
    /** How thick the line round him is, as a share of its own (0 hides it). */
    get ink() { return ink; },
    setInk(v) { ink = Math.max(0, v); show(); return pose(last); },
    /** The renderer's `getPixelRatio()`, so that what is drawn on the page (its grain, his line) is the same size on every screen. */
    setPixelRatio(v) { drawn.set({ pixelRatio: v }); return api; },
    /**
     * Takes `thing` in hand `hand` ('R' or 'L'). Anything with a grip (`gripBounds`: weapons/, a shovel, a putter, a rod) he closes his fist on, and
     * one made for two hands takes the other in the moves that call for it. Anything else he carries, `how` HOLDS says: a ball on the `palm`,
     * a coin in a `pinch`, a bowling ball (`bowl`), a `book` open in both hands (or, with `open` false, shut in one).
     */
    hold(thing, { hand = 'R', how = null, open = true } = {}) {
      let S = sideOf(hand), as = how ?? holdOf(thing);
      check(HOLDS.includes(as), `hold how '${as}'? choose ${HOLDS.join(', ')}`);
      if (as === 'book' && !open) as = 'tome';
      check(as !== 'grip' || thing.gripBounds, 'to be held by its grip a thing needs gripBounds');
      check(as !== 'strap' || hasStraps(thing), 'to be worn on the forearm a thing needs a strap with loops');
      const O = otherOf(S);
      letGo(S);
      if (as === 'book') { letGo(O); S = 'R'; }
      if (as === 'strap') { strapOn(thing, S); return pose(last); }
      if (as !== 'grip') { carrying.take(thing, S, as); return pose(last); }
      const object = thing.group ?? thing, bounds = thing.gripBounds, hands = thing.handling?.hands ?? 'one-handed';
      if (hands === 'two-handed' || held[O]?.hands === 'two-handed') letGo(O);
      const second = thing.secondGrip, gap = typeof second === 'number' ? second : SECOND_GRIP, bar = second && typeof second === 'object' ? second : null;
      // (One whose other hand has a place of its own is taken near enough to it, when both have it, for both arms to reach.)
      const y = Math.max((bounds.bottom + bounds.top) / 2, bounds.top - (gearFit.guardSpace ?? 0.05)), near = bar ? bounds.bottom + 0.05 : y;
      const radius = gripRadius(GFX, object, bounds) + (gearFit.gripPadding ?? 0);
      object.matrixAutoUpdate = false;
      group.add(object);
      held[S] = {
        thing, object, y, slide: [y, near], second: Math.max(bounds.bottom + 0.035, y - gap), bar, hands, radius, fist: fistRound(FINGERS, wrist, radius), scale: object.scale.toArray(), slant: 0, place: null, turned: null, strapped: false,
        points: (thing.raised ? flatPoints : (p) => p)(pointsIn(object, (p) => Math.hypot(p[0], Math.max(near - p[1], p[1] - y, 0), p[2]) < 0.08)),
      };
      return pose(last);
    },
    /** Puts down what hand `hand` has (both, if none is named). */
    release(hand = null) {
      for (const S of hand ? [sideOf(hand)] : SIDES) letGo(S);
      return pose(last);
    },
    held: (hand = 'R') => held[sideOf(hand)]?.thing ?? carrying.thing(sideOf(hand)),
    /** Puts on an instrument (from instruments/), on its strap, his hands on it; `remove` takes it off. */
    putOn(thing) {
      check(isInstrument(thing), 'putOn takes an instrument (from madness-engine/instruments)');
      api.remove(music.thing).getUp();
      music.put(thing);
      return pose(last);
    },
    remove(what) {
      if (!music.is(what)) return api;
      music.take();
      return pose(last);
    },
    /** The instrument he wears, or null. */
    get instrument() { return music.thing; },
    /** Sits him down at a drum kit, a stick in each hand (what they held put down), or in a truck (vehicles/semi.js) or one of its `seats`, until he gets up. */
    sitAt(kit) {
      check(isSeat(kit), 'sitAt takes a drum kit (from madness-engine/instruments), a truck with a cabin (from madness-engine/vehicles) or a seat (madness-engine/people/seat)');
      api.remove(music.thing).getUp().leaveMic();
      SIDES.forEach(letGo);
      music.sit(kit, () => pose(last));
      return pose(last);
    },
    getUp() {
      if (!music.kit) return api;
      music.up();
      return pose(last);
    },
    /** The drum kit he is at, or null. */
    get kit() { return music.kit; },
    /** Puts him on a motorcycle (from vehicles/motorcycles.js), his hands on its bars and his feet up (what they held put down), until he gets off. */
    ride(bike) {
      check(isMotorcycle(bike), 'ride takes a motorcycle (from madness-engine/vehicles/motorcycles)');
      api.remove(music.thing).getUp().leaveMic();
      SIDES.forEach(letGo);
      music.ride(bike, () => pose(last));
      return pose(last);
    },
    getOff() {
      if (!music.bike) return api;
      music.off();
      return pose(last);
    },
    /** The motorcycle he is on, or null. */
    get riding() { return music.bike; },
    /** Takes a loose microphone in his `hand`, or steps up to one on a stand, which is set to his mouth. */
    singAt(mic, { hand } = {}) {
      check(isMicrophone(mic), 'singAt takes a microphone (from madness-engine/instruments)');
      api.getUp().leaveMic();
      music.sing(mic, { hand, left: () => pose(last) });
      return pose(last);
    },
    leaveMic() {
      if (!music.microphone) return api;
      music.hush();
      return pose(last);
    },
    /** The microphone he sings into, or null. */
    get microphone() { return music.microphone; },
  };
  show();
  api.setLook(look);
  return pose(last);
}
