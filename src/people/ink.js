/**
 * The ink man: a pen drawing of a man in a striped t-shirt, stood up in three dimensions (scripts/ink-portrait builds him
 * in Blender from the drawing). He is paper white, his hair and shoes solid black, with an ink line round every form (a
 * shell of it pushed out along the normals, its inside showing) and the pen's own strokes lying on him: the brows, eyes,
 * mouth and stubble of the drawing, the shirt's stripes, the creases of his jeans.
 *
 * He has the human's skeleton (the same bones, by name, at his own joints), so every clip the human plays poses him
 * (human/motion.js), and his strokes move with the skin and cloth they are drawn on.
 *
 *     const man = createInkMan(GFX);
 *     scene.add(man.group);
 *     man.pose({ clip: 'walk', time });                                      // every frame
 *     man.pose({ clip: 'run', time, from: { clip: 'walk', time }, mix });    // crossfading
 *     man.putOn(createClaudecaster(GFX));                                    // and { clip: 'play' } plays it
 *
 * He holds, carries, wears, sits at and sings into what the human does, and it is drawn as he is while he has it (ink/held.js).
 */
import { Skeleton, skinDual } from '../models/rig.js';
import { singing, speech, yelling } from './human.js';
import { armDepth, clearArms, measure } from './human/clearance.js';
import { onHands } from './human/dance.js';
import { BLADE_MOVES, BOWS, STANCE_DATA, stanceTakesBoth } from './human/martial.js';
import { createKeeper, pointsOf } from './human/keep.js';
import { elbowsOf, laidIn, laidOn } from './human/lap.js';
import { CLIPS, moveHuman } from './human/motion.js';
import { CARRIES, carriedAs, createCarrier } from './carrier.js';
import { BONES, BOUNDS, FINGERS, PARTS } from './ink/data.js';
import { penMaterials } from './ink/held.js';
import { createMusic, isInstrument, isMicrophone, isMotorcycle, isSeat } from './music.js';
import { decodePart } from './shonen.js';
import { crownOf, flatPoints, gripIn, isRaised, RAISED_SLANT, raisedIn, raiseArm, turnedFront } from './raise.js';
import { guardArm, hasStraps, holdAside, shieldPoints, shieldUp, STRAP, strapPlace } from './shield.js';
import { applyMatrix, boneMatrix, centerOn, compose, fistRound, gripRadius, heldRest, invert, reachHand, wrapShape } from './shonen/grip.js';
import { SHONEN_HANDS, curlFingers } from './shonen/hands.js';
import { createDresser } from './shonen/held.js';
import { blendPose, pacer } from '../motion.js';

export { CLIPS };

/** His colors (sRGB): the paper he is drawn on, the ink he is drawn in, his hair, shoes and laces. */
export const INK_LOOK = Object.freeze({ paper: '#ffffff', ink: '#000000', hair: '#000000', shoe: '#000000', lace: '#ffffff' });

/** The hand shapes `setStyle({ hands })` takes. */
export const INK_HANDS = Object.freeze(Object.keys(SHONEN_HANDS));

/** How thick his outline is (meters), as heavy as the drawing's; finer round his hands and arms, whose fingers it would fill. */
const LINE = 0.0052, FINE = 0.0036;
/** What the arms are kept out of, and measured off (the face first: the head is measured off it). */
const SURFACES = ['face', 'neck', 'shirt', 'jeans', 'sleeve left', 'sleeve right', 'arm left', 'arm right'];
/** The swings made with a weapon (any other attack, with one made for two hands, is swung as a slash). */
const SWINGS = new Set(['slash', 'chop', 'thrust', 'smite', ...BLADE_MOVES]);
/** How far below the first hand on a grip the second takes it (meters), and how far a wrist bends and a grip slants (as the shonen's). */
const SECOND_GRIP = 0.09, ULNAR = 0.62, DIAGONAL = 0.5;
/** How much heavier the line round what he has is than the shonen's (whose shells it is drawn on): nearer his own. */
const HELD_LINE = 1.7;
const sideOf = (hand) => (hand === 'L' || hand === 'left' ? 'L' : 'R');
const unitOf = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** What his face does in `state`: how far his eyes are shut, and his mouth open. */
function faceOf(state) {
  const { clip, time = 0 } = state;
  const shut = Math.max(0, 1 - Math.abs(((time + 0.78) % 3.7) - 1.85) / 0.095);
  const said = clip === 'yell' || state.yell ? yelling(time) : clip === 'sing' ? singing(time, state.tune) : clip === 'talk' || state.speaking ? speech(time) : null;
  return { blink: clip === 'ko' ? Math.min(1, (state.t ?? 1) * 2) : shut * shut * (3 - 2 * shut), open: Math.min(1, Math.max(0, said?.jaw ?? 0)) };
}

/**
 * The ink man. `look` changes his colors (INK_LOOK), `outline` scales the line round him (0 for none). Returns
 * { group, skeleton, parts, pose(state), freeze(), point(bone, p), setStyle(style), setLook(look), setInk(v),
 * hold(thing, { hand, how, open }), release(hand), held(hand), putOn(guitar), remove(guitar), sitAt(kit), getUp(), ride(bike), getOff(), singAt(mic),
 * leaveMic() }, which work as the human's and the shonen fighter's do.
 */
export function createInkMan(GFX, { look = {}, outline = 1 } = {}) {
  const skeleton = new Skeleton(BONES), group = new GFX.Group(), colors = { ...INK_LOOK }, mats = {};
  group.name = 'ink man';
  // (Flat, and as they are given: a drawing is not lit, nor its white toned down.)
  for (const [key, side] of [['paper', GFX.FrontSide], ['hair', GFX.FrontSide], ['shoe', GFX.FrontSide], ['ink', GFX.DoubleSide], ['lace', GFX.DoubleSide], ['line', GFX.BackSide]]) {
    mats[key] = new GFX.MeshBasicMaterial({ color: INK_LOOK[key] ?? INK_LOOK.ink, side });
    mats[key].toneMapped = false;
    mats[key].name = `ink man ${key}`;
  }

  // One sphere round all of him, with room to be posed, to be culled by.
  const tall = BOUNDS[1][1], sphere = new GFX.Sphere(new GFX.Vector3(0, tall / 2, 0), tall);
  const add = (name, geometry, material, shadow) => {
    const mesh = new GFX.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = shadow;
    group.add(mesh);
    return mesh;
  };
  const parts = PARTS.map((part) => {
    const data = decodePart(part, BOUNDS), drawn = data.material === 'ink' || data.material === 'lace';
    const geometry = new GFX.BufferGeometry(), index = new GFX.BufferAttribute(data.index, 1);
    const position = new GFX.BufferAttribute(data.position.slice(), 3), normal = new GFX.BufferAttribute(data.normal.slice(), 3);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setIndex(index);
    geometry.boundingSphere = sphere;
    const p = { name: data.name, data, position, normal, mesh: add(data.name, geometry, mats[data.material], !drawn), line: null };
    if (!drawn) {
      const shell = new GFX.BufferGeometry(), at = new GFX.BufferAttribute(new Float32Array(data.position.length), 3);
      shell.setAttribute('position', at);
      shell.setIndex(index);
      shell.boundingSphere = sphere;
      p.line = { mesh: add(`${data.name} line`, shell, mats.line, false), position: at, width: data.name.startsWith('arm') ? FINE : LINE };
    }
    return p;
  });
  const body = measure(SURFACES.map((n) => parts.find((p) => p.name === n).data), skeleton.names, skeleton.pivots, 1, { fingers: true, shins: true });
  // (And with his shoulders to the root of his neck, for what is in his hands: his own arms are where they belong there.)
  const whole = measure(SURFACES.map((n) => parts.find((p) => p.name === n).data), skeleton.names, skeleton.pivots, 1, { fingers: true, shins: true, toNeck: true });

  let style = { stance: 'boxing' }, last = {}, ink = outline;
  const size = skeleton.names.length * 9, fromPose = new Float32Array(size), frozen = { pose: new Float32Array(size), state: null };
  const store = (into) => skeleton.pose.forEach((p, b) => { into.set(p.rot, b * 9); into.set(p.move, b * 9 + 3); into.set(p.scale, b * 9 + 6); });
  const carrier = createCarrier(GFX, { skeleton, parent: group }), pen = penMaterials(GFX), dresser = createDresser(GFX);
  const music = createMusic(GFX, {
    skeleton, root: group, parent: group, art: () => 'ink',
    surfaces: () => parts.filter((p) => p.line && p.mesh.visible).map(({ data, position }) => ({ ...data, posed: position.array, version: 0 })),
  });
  // What each hand holds by a grip: { thing, object, y (where up its grip the fist is), second (where another hand takes it), hands, fist, radius, scale, slant }, or a shield on that forearm (`how` 'strap'), or what it carries (carrier.js's `take`). All have a `how`.
  const held = { L: null, R: null };
  /** What hand `S` holds by its grip, or null. */
  const gripped = (S) => (held[S]?.how === 'grip' ? held[S] : null);
  /** Whether hand `S` has something carried in it (an open book is in both). */
  const carries = (S) => held.R?.how === 'book' || Boolean(held[S] && !placed(S));
  /** What hand `S` holds by its grip, or has on that forearm: what goes just where the hand has it. */
  const placed = (S) => (held[S]?.how === 'grip' || held[S]?.how === 'strap' ? held[S] : null);
  const handOf = { L: skeleton.index.get('handL'), R: skeleton.index.get('handR') };
  const styleOf = (s) => ({ ...style, ...(s.attack ? { attack: s.attack } : {}), ...(s.stance ? { stance: s.stance } : {}) });
  const cameFrom = (s) => (s.from === 'frozen' ? frozen.state : typeof s.from === 'object' ? s.from : null);
  const mixOf = (s) => (cameFrom(s) ? Math.min(1, Math.max(0, s.mix ?? 1)) : 1);
  const keep = createKeeper(skeleton, whole), crown = crownOf(parts.map((p) => p.data.position));
  const heldMatrix = (S) => { const h = held[S], M = compose(boneMatrix(skeleton, handOf[S]), heldRest(h.fist, S, h.y, h.scale, h.slant)); return h.turned ? compose(M, h.turned) : M; };

  /** How far out his elbows go, sitting with his hands on his thighs: worked out when he first does. */
  let elbows = null;
  /** The clip `state` names, posed, his face too; `mix` of the way on from what it crossfades from. */
  function move(state) {
    const armed = gripped('R') && gripped('L') ? 'both' : gripped('R') ? 'R' : gripped('L') ? 'L' : null;
    const both = armed === 'R' || armed === 'L' ? held[armed].hands === 'two-handed' : false;
    const play = (s) => {
      skeleton.reset();
      moveHuman(skeleton, s, { ...styleOf(s), ...(armed ? { armed, both } : {}), heavy: style.heavy ?? 0, ...(elbows ? { elbows } : {}) });
      const { blink, open } = faceOf(s);
      for (const S of ['L', 'R']) skeleton.scale(`eye${S}`, 1, 1 - 0.85 * blink, 1);
      skeleton.move('lipLower', 0, -0.014 * open, 0);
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
    return Math.min(1, Math.max(0, (t - 0.04) / 0.12)) * Math.min(1, Math.max(0, (0.88 - t) / 0.12));
  }

  /** Keeps his arms out of his body: one that would pass into it is swung out from the shoulder just enough. */
  function clear(sides, him = body) {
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
  /** Poses him: the human's states ({ clip, t, time, speed, seed, stance, attack, dance }), and `from` and `mix` to crossfade from another (or from 'frozen'). */
  function pose(given = {}) {
    const state = pace(given);
    last = state;
    move(state);
    // (A sign on a stick is carried up over his head, but in a fight: raise.js.)
    const raised = raisedIn(state, style, cameFrom(state), mixOf(state));
    /** What has hand `S` up: what is in it, or in the other one if that is carried in both. */
    const lifts = (S) => { const h = held[S === 'R' ? 'L' : 'R']; return isRaised(held[S]) ? held[S] : isRaised(h) && h.hands === 'two-handed' && !carries(S) && !held[S] ? h : null; };
    const up = (S) => raised >= 1 && Boolean(lifts(S));
    // A grip turns across the palm as far as a clip bends the wrist past what a wrist does.
    for (const S of ['L', 'R']) {
      if (!gripped(S)) continue;
      const { rot } = skeleton.bone(`hand${S}`);
      const slant = Math.min(DIAGONAL, Math.max(0, rot[0] - ULNAR * 0.5));
      rot[0] -= slant;
      held[S].slant = isRaised(held[S]) ? slant + (RAISED_SLANT - slant) * raised : slant;
      if (isRaised(held[S])) held[S].turned = null;
    }
    skeleton.compute();
    keep.next();
    const holder = gripped('R') && !held.L ? 'R' : gripped('L') && !held.R ? 'L' : null, mix = mixOf(state);
    const grip = holder ? twoHanded(state, holder) * mix + (mix < 1 ? twoHanded(cameFrom(state), holder) * (1 - mix) : 0) : 0;
    if (grip > 0) {
      const h = held[holder], O = holder === 'R' ? 'L' : 'R', W = heldMatrix(holder);
      centerOn(skeleton, holder, applyMatrix(W, [0, (h.y + h.second) / 2, 0]), state.clip === 'stance' ? unitOf([W[1], W[5], W[9]]) : null, grip);
      keep.both(holder, { points: h.points, at: [0, h.second, 0], middle: [0, (h.y + h.second) / 2, 0], room: 0.045, matrix: () => heldMatrix(holder), amount: grip });
      reachHand(skeleton, O, compose(heldMatrix(holder), invert(heldRest(h.fist, O, h.second, h.scale))), grip);
    }
    const fighting = state.clip === 'stance' || state.clip === 'attack';
    const kneeling = state.clip === 'stance' ? !!STANCE_DATA[state.stance ?? style.stance]?.kneeling : state.clip === 'bow' && !!BOWS[state.bow ?? style.bow]?.kneeling || onHands(state, style);
    for (const S of ['L', 'R']) {
      const h = placed(S), other = gripped(S === 'R' ? 'L' : 'R');
      const shape = h ? wrapShape(FINGERS, h.fist, h.slant) : other && grip > 0.5 ? wrapShape(FINGERS, other.fist) : raised > 0.5 && lifts(S) ? wrapShape(FINGERS, lifts(S).fist, lifts(S).slant)
        : style.hands ?? (kneeling || state.clip === 'slouch' ? 'flat' : fighting ? 'fist' : 'relaxed');
      curlFingers(skeleton, FINGERS, shape, S);
    }
    skeleton.compute();
    // (Not arms on a grip held in both hands, nor laid on his thighs or the floor: they are where they should be.)
    const laid = laidIn(state, cameFrom(state), mix);
    if (!(grip > 0) && !kneeling) clear(['L', 'R'].filter((S) => !up(S)), laidOn(body, laid, ['L', 'R'].filter((S) => !held[S])));
    for (const S of ['L', 'R']) if (held[S]?.how === 'strap') guardArm(skeleton, FINGERS, S, shieldUp(state, cameFrom(state), mix));
    if (grip > 0) {
      const O = holder === 'R' ? 'L' : 'R';
      if (grip < 0.98 && keep.handDepth(O) > 0) { keep.hand(O); skeleton.compute(); }
      for (const S of ['L', 'R']) keep.elbow(S);
    } else keep.clear(kneeling ? [] : ['L', 'R'].filter((S) => !carries(S) && !up(S) && (held[S] ? held[S].how !== 'strap' : !laid)), Object.fromEntries(['L', 'R'].filter((S) => placed(S) && !up(S)).map((S) => [S, { points: held[S].points, strapped: held[S].how === 'strap', matrix: () => heldMatrix(S), aside: () => holdAside(skeleton, FINGERS, S) }])));
    for (const S of ['L', 'R']) {
      const h = held[S], O = S === 'R' ? 'L' : 'R';
      if (!isRaised(h)) continue;
      const both = Boolean(!held[O] && lifts(O));
      if (raised > 0) raiseArm(skeleton, FINGERS, S, { ...h.thing.raised, crown, state, from: cameFrom(state), mix, up: raised, both, gap: h.y - h.second, grip: (T) => gripIn(heldRest(h.fist, T, 0, [1, 1, 1], h.slant)) });
      h.turned = turnedFront(skeleton, heldMatrix(S), raised);
    }
    carrier.pose(state, held);
    // What he plays, laid against him as he stands now, and his hands on it.
    music.pose({ ...state, dance: state.dance ?? style.dance }, { L: held.L ?? (carries('L') ? held.R : null), R: held.R });
    // The very last word on the bones, after what is sat on, ridden or played: a pose set by hand (diorama.js's `turnedBy`).
    if (state.adjust) { state.adjust(skeleton); skeleton.compute(); }
    carrier.place(state, held);
    for (const S of ['L', 'R']) {
      const h = placed(S);
      if (!h) continue;
      const M = heldMatrix(S);
      h.object.matrix.set(...M, 0, 0, 0, 1);
      h.object.matrixWorldNeedsUpdate = true;
    }
    for (const p of parts) {
      const P = p.position.array, N = p.normal.array;
      skinDual(p.data, skeleton, P, N);
      p.position.needsUpdate = p.normal.needsUpdate = true;
      if (!p.line || !p.line.mesh.visible) continue;
      const L = p.line.position.array, w = p.line.width * ink;
      for (let i = 0; i < P.length; i++) L[i] = P[i] + N[i] * w;
      p.line.position.needsUpdate = true;
    }
    music.lay();
    dresser.draw([...Object.values(held).filter(Boolean).map((h) => h.object), ...music.objects].map((object) => ({ object, lines: true })), pen, HELD_LINE * ink);
  }

  function letGo(S) {
    if (!held[S]) return;
    group.remove(held[S].object);
    held[S].object.matrixAutoUpdate = true;
    held[S] = null;
  }

  function show() {
    for (const p of parts) if (p.line) p.line.mesh.visible = ink > 0;
  }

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
    /** How he moves: `stance`, `attack`, `dance`, `bow`, `heavy`, and `hands` (INK_HANDS) to hold his hands so whatever the clip. */
    setStyle(next) { style = { stance: 'boxing', ...next }; return api; },
    get look() { return { ...colors }; },
    /** Changes any of his colors (INK_LOOK); null puts one back. */
    setLook(patch) {
      for (const key of Object.keys(patch)) if (!Object.hasOwn(INK_LOOK, key)) throw new Error(`ink man: no color ${key}; choose ${Object.keys(INK_LOOK).join(', ')}`);
      for (const [key, color] of Object.entries(patch)) {
        colors[key] = color ?? INK_LOOK[key];
        mats[key].color.set(colors[key]);
        if (key === 'ink') mats.line.color.set(colors.ink);
      }
      pen.set({ paper: colors.paper, ink: colors.ink });
      return api;
    },
    /** How thick the line round him is, as a share of its own (0 hides it). */
    get ink() { return ink; },
    setInk(v) { ink = Math.max(0, v); show(); pose(last); return api; },
    /** The device pixels to a CSS pixel he is drawn at (the renderer's getPixelRatio()): it keeps the hatching on what he has the same size on every screen. */
    setPixelRatio(ratio) { pen.set({ pixelRatio: ratio }); return api; },
    /**
     * Takes a weapon (anything with `gripBounds`, as weapons/ builds them) in his fist, 'R' or 'L'; one made for two hands takes the
     * other hand in the moves that call for it. Anything else he carries, `how` the human does: on his `palm`, in a `pinch` (a coin, which
     * the `flip` clip flips), a `book` open in both hands or (`open: false`) shut in one, or a `bowl`ing ball. A shield goes on that forearm, by its straps (`strap`).
     */
    hold(thing, { hand = 'R', how = !thing.holdAs && hasStraps(thing) ? 'strap' : carriedAs(thing), open = true } = {}) {
      const S = sideOf(hand), O = S === 'R' ? 'L' : 'R', object = thing.group ?? thing, bounds = thing.gripBounds;
      if (how !== 'grip' && how !== 'strap' && !CARRIES.includes(how)) throw new Error(`ink man: hold how ${how}? choose grip, ${CARRIES.join(', ')} or strap`);
      if (!object.isObject3D || (how === 'grip' && !bounds)) throw new Error('ink man: hold takes a weapon (something with gripBounds), or an object to carry');
      letGo(S);
      if (held.R?.how === 'book') letGo('R');
      if (how === 'strap') {
        if (!hasStraps(thing)) throw new Error('ink man: to be worn on the forearm a thing needs a strap with loops');
        object.matrixAutoUpdate = false;
        group.add(object);
        held[S] = { thing, object, how, y: 0, second: 0, hands: 'one-handed', fist: fistRound(FINGERS, skeleton.pivots[handOf.L], STRAP), scale: object.scale.toArray(), slant: 0, turned: strapPlace(thing, S), points: shieldPoints(GFX, object) };
        pose(last);
        return api;
      }
      if (how !== 'grip') {
        if (how === 'book' && open) letGo(O);
        const side = how === 'book' && open ? 'R' : S;
        held[side] = carrier.take(thing, how === 'book' && !open ? 'tome' : how, side);
        pose(last);
        return api;
      }
      const hands = thing.handling?.hands ?? 'one-handed';
      if (held[O] && (hands === 'two-handed' || held[O].hands === 'two-handed')) letGo(O);
      const y = Math.max((bounds.bottom + bounds.top) / 2, bounds.top - 0.05), gap = typeof thing.secondGrip === 'number' ? thing.secondGrip : SECOND_GRIP;
      const fist = fistRound(FINGERS, skeleton.pivots[handOf.L], gripRadius(GFX, object, bounds));
      object.matrixAutoUpdate = false;
      group.add(object);
      held[S] = { thing, object, how, y, second: Math.max(bounds.bottom + 0.035, y - gap), hands, fist, scale: object.scale.toArray(), slant: 0, points: (thing.raised ? flatPoints : (p) => p)(pointsOf(GFX, object, { skip: (p) => Math.hypot(p[0], p[1] - y, p[2]) < 0.08 })) };
      pose(last);
      return api;
    },
    /** Puts down what hand `hand` holds (both, if none is named). */
    release(hand = null) {
      for (const S of hand ? [sideOf(hand)] : ['L', 'R']) letGo(S);
      pose(last);
      return api;
    },
    held: (hand = 'R') => held[sideOf(hand)]?.thing ?? null,
    /** The instrument he wears on a strap, the drum kit he is at and the microphone he sings into, or null for each. */
    get instrument() { return music.thing; },
    get kit() { return music.kit; },
    get microphone() { return music.microphone; },
    /** Puts on an instrument (from instruments/), on its strap, his hands on it; `remove` takes it off, by its name or itself. */
    putOn(thing) {
      if (!isInstrument(thing)) throw new Error('ink man: putOn takes an instrument (from madness-engine/instruments)');
      music.put(thing);
      pose(last);
      return api;
    },
    remove(what) {
      if (!music.is(what)) return api;
      music.take();
      pose(last);
      return api;
    },
    /** Sits him down at a drum kit (from instruments/), a stick in each hand, or in a truck (vehicles/semi.js) or one of its `seats`, until `getUp`. */
    sitAt(kit) {
      if (!isSeat(kit)) throw new Error('ink man: sitAt takes a drum kit (from madness-engine/instruments), a truck with a cabin (from madness-engine/vehicles) or a seat (madness-engine/people/seat)');
      music.sit(kit, () => pose(last));
      pose(last);
      return api;
    },
    getUp() {
      if (music.kit) { music.up(); pose(last); }
      return api;
    },
    /** Puts him on a motorcycle (from vehicles/motorcycles.js), his hands on its bars and his feet up, until `getOff`. */
    ride(bike) {
      if (!isMotorcycle(bike)) throw new Error('ink man: ride takes a motorcycle (from madness-engine/vehicles/motorcycles)');
      music.ride(bike, () => pose(last));
      pose(last);
      return api;
    },
    getOff() {
      if (music.bike) { music.off(); pose(last); }
      return api;
    },
    /** The motorcycle he is on, or null. */
    get riding() { return music.bike; },
    /** Takes a loose microphone (from instruments/) in his `hand`, or steps up to one on a stand, which is set to his mouth; `leaveMic` puts it down. */
    singAt(mic, { hand: S } = {}) {
      if (!isMicrophone(mic)) throw new Error('ink man: singAt takes a microphone (from madness-engine/instruments)');
      music.sing(mic, { hand: S, left: () => pose(last) });
      pose(last);
      return api;
    },
    leaveMic() {
      if (music.microphone) { music.hush(); pose(last); }
      return api;
    },
  };
  show();
  api.setLook(look);
  pose({ clip: 'idle', t: 0, time: 0 });
  return api;
}
