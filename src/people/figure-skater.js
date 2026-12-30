import { ATHLETE_FIGURES, createAthlete } from './athlete.js';
import { smooth } from './athlete/cloth.js';
import { createLimbs, euler, ofEuler, part } from './athlete/limbs.js';
import { createRoom } from './athlete/room.js';
import { FIGURE_PARTS, FIGURE_SKATER_COLORS, FIGURE_SKATER_GEAR } from './figure/gear.js';
import { FIGURE_PLAYS } from './figure/plays.js';
import { createPoser } from './figure/pose.js';
import { LIFT } from './hockey/gear.js';
import { createStance } from './hockey/stance.js';

export const FIGURE_SKATER_FIGURES = ATHLETE_FIGURES;
export { FIGURE_PLAYS, FIGURE_SKATER_COLORS, FIGURE_SKATER_GEAR };

const look = (Costume, Skirt, Lining, Trim, more = {}) => Object.freeze({ Costume, Skirt, Lining, Trim, Crystals: '#f6fbff', Mesh: '#c9835f', Tights: '#c9835f', Trousers: '#15161b', Gloves: Costume, Skates: '#f7f5f0', Soles: '#8a5a34', Laces: '#fbfaf7', ...more });
/** Finished colors: a program each. */
export const FIGURE_SKATER_LOOKS = Object.freeze({
  'Black Swan': look('#141319', '#1c1a24', '#5a1626', '#c9ccd6', { Mesh: '#2a2733', Laces: '#e8e6e0' }),
  Firebird: look('#c3161d', '#ef5a1c', '#ffb62b', '#ffcf4a', { Crystals: '#fff0c2' }),
  'Moonlight Sonata': look('#27408f', '#3f66c4', '#a9c4f2', '#dfe7f5', { Trousers: '#141b34' }),
  Snowdrop: look('#f7f8fb', '#eef2fa', '#d7e2f2', '#cfd8e6', { Trousers: '#2b3040', Gloves: '#ffffff' }),
  'Rose Adagio': look('#e0718f', '#f3a6b8', '#ffd9e0', '#fbe7ea', { Trousers: '#4a1f33' }),
  Emerald: look('#0c6b4a', '#128a5d', '#083c2c', '#e0b84c', { Crystals: '#e9fff4', Trousers: '#0b1f19' }),
  Showtime: look('#6a1fa0', '#8b34c9', '#f0c23a', '#f0c23a', { Trousers: '#1d1029', Crystals: '#fff3cf' }),
});

const SLIGHT = { Muscle: -0.24, Mass: -0.06, 'V taper': -0.16 };
/** How each is built, unless told otherwise. */
const BUILD = Object.freeze({ female: { ...SLIGHT, Height: 1.66 }, male: { ...SLIGHT, 'V taper': 0, Height: 1.8 } });
/** What each skates, and so how each is built and dressed. */
export const FIGURE_SKATER_STYLES = Object.freeze({
  Singles: Object.freeze({ features: SLIGHT, gear: { Costume: 'Dress', Skirt: 'Flared' } }),
  Showgirl: Object.freeze({ features: SLIGHT, gear: { Costume: 'Dress', Skirt: 'Petals', Neckline: 'Sweetheart', Crystals: 'Swirl', Headpiece: 'Tiara' } }),
  Powerhouse: Object.freeze({ features: { ...SLIGHT, Muscle: 0.14, Mass: 0.12 }, gear: { Costume: 'Dress', Skirt: 'Short', Neckline: 'V-neck' } }),
  Avant: Object.freeze({ features: SLIGHT, gear: { Costume: 'Catsuit', Neckline: 'One shoulder', Crystals: 'Swirl' } }),
  Classic: Object.freeze({ features: { ...SLIGHT, Muscle: -0.08 }, gear: { Costume: 'Shirt', Crystals: 'None', Sash: 'On' } }),
});

/** He is dressed for his own program, unless told otherwise. */
const HIS = { Costume: 'Shirt', Crystals: 'None' };
/** The list with `first` at its head: a default. */
const led = (list, first) => (first ? [first, ...list.filter((v) => v !== first)] : list);
/** How thick the arm is, from the shoulder down, for the room it needs. */
const THICK = [0.042, 0.031, 0.03];
/** How far she leans and sits as she strokes: upright, to a hockey player's crouch. */
const STROKE = Object.freeze({ lean: 0.24, low: 0.1 });
const SIDES = { left: 1, L: 1, right: -1, R: -1 };

/**
 * A figure skater, her or him: a hero (createHero) in costume, on figure skates. She has a hero's clips and
 * FIGURE_PLAYS: strokes, spins, jumps, and what the rules have nothing to say about. She strokes as the hockey player does
 * (hockey/stance.js), standing up straight. In a pose, `side` is the leg (or arm) that does the work, the right unless
 * said; `foe`, another player, is whom a blow is aimed at.
 * @param {object} options `figure`, 'female' unless said; `look`, one of FIGURE_SKATER_LOOKS; and any part of the design.
 */
export async function createFigureSkater(GFX, options = {}) {
  const { look: named = 'Black Swan', figure = 'female', ...wanted } = options;
  if (!Object.hasOwn(FIGURE_SKATER_LOOKS, named)) throw new RangeError(`figure skater: no look ${named}; choose ${Object.keys(FIGURE_SKATER_LOOKS).join(', ')}`);
  const gear = Object.fromEntries(Object.entries(FIGURE_SKATER_GEAR).map(([k, list]) => [k, led(list, figure === 'male' ? HIS[k] : null)]));
  const { player, outfit, body, ground, start } = await createAthlete(GFX, {
    name: 'figure', who: 'figure skater', gear, parts: FIGURE_PARTS, teams: FIGURE_SKATER_LOOKS, positions: FIGURE_SKATER_STYLES, lift: LIFT, build: BUILD[figure], hair: () => true,
  }, { ...wanted, figure, team: named });
  const hero = { ...player }, k = player.skeleton, limbs = createLimbs(k), stance = createStance(limbs, k, ground), poser = createPoser(limbs, k, ground), room = createRoom(limbs, k, THICK);
  limbs.keepOut(room);

  const playOf = (clip) => (typeof clip === 'string' && Object.hasOwn(FIGURE_PLAYS, clip.toLowerCase()) ? clip.toLowerCase() : null);
  const sideOf = (state) => { if (state.side == null) return -1; if (!Object.hasOwn(SIDES, state.side)) throw new RangeError(`figure skater: no side ${state.side}; choose left or right`); return SIDES[state.side]; };
  let last = {}, frozen = null, striking = null;

  const inverse = new GFX.Matrix4(), point = new GFX.Vector3();
  /** Where a part of whoever she is after is, in her own skeleton's frame. */
  function targetOf(foe) {
    if (!foe?.skeleton) return null;
    const theirs = foe.group.children[0], S = foe.skeleton, y = { chin: ['head', 0.02, 0.09], cheek: ['head', 0.06, 0.09], gut: ['spine', 0.06, 0.13], chest: ['chest', 0.04, 0.12] };
    return (what) => {
      const [bone, up, ahead] = y[what], i = S.index.get(bone), P = S.pivots[i], M = S.matrices, o = i * 12, p = [P[0], P[1] + up, P[2] + ahead];
      theirs.updateWorldMatrix(true, false); body.updateWorldMatrix(true, false);
      point.set(...[0, 4, 8].map((r) => M[o + r] * p[0] + M[o + r + 1] * p[1] + M[o + r + 2] * p[2] + M[o + r + 3])).applyMatrix4(theirs.matrixWorld).applyMatrix4(inverse.copy(body.matrixWorld).invert());
      return [point.x, point.y, point.z];
    };
  }

  function act(clip, t, state) {
    const play = FIGURE_PLAYS[clip], m = sideOf(state);
    if (clip === 'skate' || clip === 'backskate') {
      const root = k.pose[k.index.get('root')];
      root.rot.fill(0); root.move.fill(0);
      stance.skate(clip === 'skate' ? t : 1 - t, clip === 'skate' ? STROKE : { lean: 0.12, low: 0.13 });
      poser.carry(t);
      poser.land();
    } else poser.act(clip, play, t, m, targetOf(state.foe));
  }
  const snapshot = () => k.pose.map(({ rot, move }) => ({ turn: ofEuler(rot), move: move.slice() }));
  /** Part way from how she was when she was frozen. */
  function mixed(amount) {
    const a = smooth(0, 1, amount);
    k.pose.forEach((p, i) => {
      const was = frozen[i];
      p.rot.splice(0, 3, ...euler(part(was.turn, ofEuler(p.rot), a)));
      for (let c = 0; c < 3; c++) p.move[c] = was.move[c] + (p.move[c] - was.move[c]) * a;
    });
    k.compute();
    poser.land();
  }

  /** The state a hero is posed in, and what is made of it after. */
  function called(state = {}) {
    const clip = playOf(state.clip), from = state.from, blending = from === 'frozen' && frozen;
    if (!clip && !playOf(from?.clip)) return { ...state, after(skeleton) { state.after?.(skeleton); striking = null; if (blending && frozen) mixed(state.mix ?? 1); }, ...(blending ? { from: undefined } : {}) };
    sideOf(state);
    const at = (s) => { const { seconds } = FIGURE_PLAYS[playOf(s.clip)], turns = (s.time ?? 0) * (s.speed ?? 1) / seconds; return s.t != null ? Math.min(1, Math.max(0, s.t)) : turns - Math.floor(turns); };
    const t = clip ? at(state) : 0, plain = (s) => (playOf(s?.clip) ? { ...s, clip: 'idle', t: undefined, time: s.time ?? 0 } : s);
    return {
      ...plain(state), from: undefined,
      after(skeleton) {
        state.after?.(skeleton);
        striking = null;
        if (!clip) return;
        act(clip, t, state);
        if (FIGURE_PLAYS[clip].strike) striking = poser.striking(FIGURE_PLAYS[clip], sideOf(state));
        if (blending) mixed(state.mix ?? 1);
      },
    };
  }
  Object.assign(player, {
    clips: [...player.clips, ...Object.keys(FIGURE_PLAYS)],
    duration: (clip) => (playOf(clip) ? FIGURE_PLAYS[playOf(clip)].seconds : hero.duration(clip)),
    pose(state = {}) { hero.pose(called(state)); last = state; return player; },
    livePose(state = {}) { hero.livePose(called(state)); last = state; return player; },
    freeze() { frozen = snapshot(); hero.freeze(); return player; },
    /** How far either arm is into what she wears as she stands now, in meters. */
    armsIn: () => Math.max(room.depth(1), room.depth(-1)),
    /** The two ends of each blade now, in the world: { left: [heel, pick], right }. */
    blades() { body.updateWorldMatrix(true, false); const of = (m) => poser.steel(m).map((p) => new GFX.Vector3(...p).applyMatrix4(body.matrixWorld)); return { left: of(1), right: of(-1) }; },
    /** Puts her in a program's colors. */
    setLook: (key) => player.setTeam(key),
    // (A name is one of hers; { stance, attack, ... } is how anybody fights, as on every other figure.)
    setStyle: (style) => (typeof style === 'string' ? player.setPosition(style) : hero.setStyle(style)),
  });
  /** Where what she is hitting with is now, in the world, or null. */
  Object.defineProperty(player, 'strike', { get() { if (!striking) return null; body.updateWorldMatrix(true, false); return new GFX.Vector3(...striking).applyMatrix4(body.matrixWorld); }, enumerable: true });
  return start(() => { room.fit(...outfit.worn()); player.pose(last); });
}
