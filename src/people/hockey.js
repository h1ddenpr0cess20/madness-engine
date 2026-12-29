import { createAthlete } from './athlete.js';
import { GEAR_COLORS, LIFT } from './hockey/gear.js';
import { GOALIE_COLORS, HOCKEY_GEAR, HOCKEY_PARTS } from './hockey/goalie.js';
import { HOCKEY_PLAYS } from './hockey/plays.js';
import { createStickHandling, HOCKEY_HOLDS, isHockeyStick, isPuck } from './hockey/stick.js';
import { HOCKEY_STICK_LENGTHS } from '../props/hockey.js';

export const HOCKEY_COLORS = Object.freeze({ ...GEAR_COLORS, ...GOALIE_COLORS });
export { HOCKEY_GEAR, HOCKEY_HOLDS, HOCKEY_PLAYS };

const kit = (Jersey, Numbers, Trim, Stripe, Crest, Helmet, Pants, extra = {}) => Object.freeze({
  Jersey, Numbers, Trim, Stripe, Crest, Helmet, Pants, Cage: '#e8eaed', Socks: Jersey, Gloves: Pants, Palms: '#d9d4c6',
  Skates: '#17181c', Holders: '#f1f2f3', Laces: '#f3f3ef', Undershirt: '#17191e', Pads: '#f0f0ec',
  Mask: Helmet, 'Mask paint': Stripe, 'Leg pads': '#f2f2ee', 'Pad marks': Jersey, ...extra,
});
/** Finished colors, for teams nobody has heard of. */
export const HOCKEY_TEAMS = Object.freeze({
  Icebreakers: kit('#12305c', '#ffffff', '#ffffff', '#c8202f', '#c8202f', '#12305c', '#12305c'),
  Lumberjacks: kit('#0f4a34', '#ffffff', '#ffffff', '#d9a13a', '#d9a13a', '#0f4a34', '#4a2a18', { Gloves: '#4a2a18', Palms: '#c9a572' }),
  Embers: kit('#17181c', '#ffffff', '#ff6a1c', '#ffffff', '#ff6a1c', '#17181c', '#17181c'),
  Polars: kit('#f4f6f8', '#14284f', '#14284f', '#58a9dc', '#58a9dc', '#f4f6f8', '#14284f', { 'Pad marks': '#14284f' }),
  Reds: kit('#b3182a', '#ffffff', '#ffffff', '#17305c', '#17305c', '#b3182a', '#17305c'),
  Amethysts: kit('#46207a', '#ffffff', '#c3c8d0', '#17181c', '#c3c8d0', '#17181c', '#17181c'),
  Pond: kit('#e9dcc0', '#5a2017', '#5a2017', '#5a2017', '#5a2017', '#5a2017', '#5b3a22', { Gloves: '#9a6a3c', Palms: '#c9a572', Skates: '#2a1c14', Holders: '#c3c8d0', Laces: '#e9dcc0' }),
});

/** Builds and gear to suit where he plays. */
export const HOCKEY_POSITIONS = Object.freeze({
  Center: { number: 19, features: { Muscle: 0.08, Mass: 0.05, 'V taper': 0.05, Waist: 0, Hips: 0 }, gear: { Kit: 'Skater', Face: 'Visor', 'Visor tint': 'Clear', Pads: 'Standard', Gloves: 'Tapered', Letter: 'C', Skates: 'Pro' } },
  Wing: { number: 88, features: { Muscle: 0, Mass: -0.04, 'V taper': 0.15, Waist: -0.08, Hips: 0 }, gear: { Kit: 'Skater', Face: 'Visor', 'Visor tint': 'Smoke', Pads: 'Light', Gloves: 'Tapered', Letter: 'None', Skates: 'Pro' } },
  Defense: { number: 4, features: { Muscle: 0.16, Mass: 0.16, 'V taper': 0, Waist: 0.08, Hips: 0.05 }, gear: { Kit: 'Skater', Face: 'Visor', 'Visor tint': 'Clear', Pads: 'Heavy', Gloves: 'Four-roll', Letter: 'A', Skates: 'Pro' } },
  Enforcer: { number: 27, features: { Muscle: 0.24, Mass: 0.24, 'V taper': 0.1, Waist: 0.1, Hips: 0.05 }, gear: { Kit: 'Skater', Face: 'None', 'Visor tint': 'Clear', Pads: 'Heavy', Gloves: 'Four-roll', Letter: 'None', Skates: 'Classic' } },
  College: { number: 11, features: { Muscle: 0, Mass: 0, 'V taper': 0.05, Waist: 0, Hips: 0 }, gear: { Kit: 'Skater', Face: 'Cage', 'Visor tint': 'Clear', Pads: 'Standard', Gloves: 'Four-roll', Letter: 'None', Skates: 'Pro' } },
  Goalie: { number: 31, features: { Muscle: 0.02, Mass: 0.04, 'V taper': 0.05, Waist: 0, Hips: 0 }, gear: { Kit: 'Goalie', Face: 'Cage', 'Visor tint': 'Clear', Pads: 'Standard', Gloves: 'Tapered', Letter: 'None', Skates: 'Pro' } },
});

export async function createHockeyPlayer(GFX, options = {}) {
  const { player, outfit, body, ground, start } = await createAthlete(GFX, { name: 'hockey', figures: ['male'], gear: HOCKEY_GEAR, parts: HOCKEY_PARTS, teams: HOCKEY_TEAMS, positions: HOCKEY_POSITIONS, lift: LIFT }, options);

  // The stick goes in his hands over whatever he is doing; what he does on the ice are clips of their own.
  const handling = createStickHandling(GFX, { skeleton: player.skeleton, body, ground, worn: outfit.worn, grips: () => grips(), goalie: () => (player.gear.Kit === 'Goalie' ? (player.gear.Catches === 'Left' ? 1 : -1) : 0) });
  const hero = { ...player }, playOf = (clip) => (typeof clip === 'string' && Object.hasOwn(HOCKEY_PLAYS, clip.toLowerCase()) ? clip.toLowerCase() : null);
  const sides = { left: 1, L: 1, right: -1, R: -1 }, isPlayer = (foe) => Boolean(foe?.skeleton?.index && foe.group?.children[0]);
  let last = {};
  const again = () => player.pose(last);
  function onIce(state = {}) {
    if (state.side != null && !Object.hasOwn(sides, state.side)) throw new RangeError(`hockey player: no side ${state.side}; choose left or right`);
    if (state.foe && (!isPlayer(state.foe) || state.foe === player)) throw new TypeError('hockey player: foe is another player');
    const side = sides[state.side] ?? null, foe = state.foe && { skeleton: state.foe.skeleton, group: state.foe.group, body: state.foe.group.children[0] };
    const play = playOf(state.clip), seconds = play && HOCKEY_PLAYS[play].seconds;
    const standing = (s) => (playOf(s?.clip) ? { ...s, clip: 'idle', t: undefined, time: s.time ?? 0 } : s);
    const turns = (state.time ?? 0) * (state.speed ?? 1) / (seconds ?? HOCKEY_PLAYS.glide.seconds), t = play && state.t != null ? Math.min(1, Math.max(0, state.t)) : turns - Math.floor(turns);
    const blend = state.from === 'frozen' ? Math.min(1, Math.max(0, state.mix ?? 1)) : 1, still = (state.clip ?? 'idle') === 'idle';
    return { ...standing(state), from: standing(state.from), after(skeleton, laid) { state.after?.(skeleton, laid); handling.pose(play, t, { still, blend, side, foe, laid }); } };
  }
  let gloves = HOCKEY_GEAR.Gloves[0], mask = null;
  /** Whether what is in his right hand is held by a grip, with nothing in his left: the left may take it too. */
  const grips = () => Boolean(hero.held('R')?.handling && !hero.held('L'));
  const clear = (needed = true) => { if (handling.stick && needed) handling.drop(); };
  const side = (hand) => (hand === 'L' || hand === 'left' ? 'L' : 'R');
  Object.assign(player, {
    clips: [...player.clips, ...Object.keys(HOCKEY_PLAYS)],
    duration: (clip) => (playOf(clip) ? HOCKEY_PLAYS[playOf(clip)].seconds : hero.duration(clip)),
    pose(state = {}) { hero.pose(onIce(state)); last = state; return player; },
    livePose(state = {}) { hero.livePose(onIce(state)); last = state; return player; },
    freeze() { handling.freeze(); hero.freeze(); return player; },
    /** Takes a hockey stick (`how`: one of HOCKEY_HOLDS; which hand is low is the stick's own `shoots`), or anything else as a hero does. */
    hold(thing, options = {}) {
      if (!isHockeyStick(thing)) {
        clear(handling.uses(side(options.hand)) || thing?.handling?.hands === 'two-handed' || options.how === 'book');
        hero.hold(thing, options);
        return player;
      }
      const { how = 'ready' } = options;
      if (!HOCKEY_HOLDS.includes(how)) throw new RangeError(`hockey player: no way to hold a stick called ${how}; choose ${HOCKEY_HOLDS.join(', ')}`);
      if (handling.stick !== thing) clear();
      player.leaveMic(); player.getUp(); player.getOff();
      if (player.instrument) hero.remove(player.instrument);
      for (const S of handling.wants(thing, how)) hero.release(S);
      handling.take(thing, how);
      again();
      return player;
    },
    /** How far either arm is into what he wears as he stands now, in meters. */
    armsIn: () => Math.max(handling.room.depth(1), handling.room.depth(-1)),
    /** Moves his arms out of what he wears, `sides` of them (1 his left, -1 his right): for whoever turns his bones after a pose. */
    clearArms(sides) { player.skeleton.compute(); handling.both.clear(sides ?? [1, -1], 0, grips()); player.skeleton.compute(); return player; },
    held: (hand) => (handling.uses(side(hand)) ? handling.stick : hero.held(side(hand))),
    /** Lets go of what the hand has. A stick is left where it was in the world. */
    release(hand = 'R') {
      if (!handling.uses(side(hand))) return hero.release(side(hand));
      const thing = handling.drop();
      again();
      return thing;
    },
    /** Puts a puck on his blade, for as long as he has a stick in both hands and is on the ice. */
    control(puck) {
      if (!isPuck(puck)) throw new TypeError('hockey player: control takes a puck (createPuck, from madness-engine/props)');
      if (handling.puck !== puck) handling.dropPuck();
      handling.give(puck);
      again();
      return player;
    },
    /** Takes the puck from him: it is left where it was in the world, to add to a scene and send on its way. */
    losePuck() {
      const puck = handling.dropPuck();
      if (puck) again();
      return puck;
    },
    /** Off with the gloves, a goalie's mask with them, and the stick on the ice: returns the stick, or null if he had none. */
    dropGloves() {
      const stick = handling.drop();
      if (player.gear.Gloves !== 'None') {
        gloves = player.gear.Gloves;
        mask = player.gear.Kit === 'Goalie' && player.gear.Helmet !== 'None' ? player.gear.Helmet : null;
        player.setGear({ Gloves: 'None', ...(mask && { Helmet: 'None' }) });
      }
      again();
      return stick;
    },
    /** On with them again. */
    pullGloves() { player.setGear({ Gloves: gloves, ...(mask && { Helmet: mask }) }); mask = null; return player; },
    dispose() { handling.dropPuck(); clear(); hero.dispose(); },
  });
  for (const key of ['putOn', 'sitAt', 'ride', 'singAt']) player[key] = (...args) => { clear(); hero[key](...args); return player; };
  Object.defineProperties(player, {
    stick: { get: () => handling.stick, enumerable: true },
    puck: { get: () => handling.puck, enumerable: true },
    /** Where what he is hitting with is now, in the world, or null. */
    strike: { get() { const at = handling.strike; if (!at) return null; body.updateWorldMatrix(true, false); return new GFX.Vector3(...at).applyMatrix4(body.matrixWorld); }, enumerable: true },
    /** How long a stick suits him, in meters: to his chin on his skates. */
    stickLength: { get: () => Math.min(HOCKEY_STICK_LENGTHS.max, Math.max(HOCKEY_STICK_LENGTHS.min, Math.round(player.height * 78) / 100)), enumerable: true },
  });
  return start(() => { handling.refit(); again(); });
}
