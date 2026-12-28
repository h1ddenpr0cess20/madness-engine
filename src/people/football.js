import { createBallHandling, FOOTBALL_HOLDS, FOOTBALL_PLAYS, isFootball } from './football/ball.js';
import { ATHLETE_FIGURES, createAthlete } from './athlete.js';
import { ARMOR_SETTINGS, FOOTBALL_ARMORS } from './football/armor.js';
import { GEAR, GEAR_COLORS, PARTS } from './football/gear.js';

/**
 * An American football player: the heroes' body in a helmet and pads, every piece of which can be changed.
 *
 *     const player = await createFootballPlayer(GFX, { number: 12, nameplate: 'RIVERA', team: 'Comets' });
 *     stage.scene.add(player.group);
 *     player.pose({ clip: 'run', time });
 *     player.setGear({ Facemask: 'Lineman', Visor: 'Smoke', Gloves: 'Fingerless' });
 *     player.setColors({ Jersey: '#0c4a3e' });
 *     localStorage.player = JSON.stringify(player.design);   // and createFootballPlayer(GFX, JSON.parse(...)) puts him back
 *
 *     player.hold(createFootball(GFX));                     // tucked under his arm, whatever he does
 *     player.pose({ clip: 'throw', t });                    // and 'catch' (see FOOTBALL_PLAYS)
 *
 * He moves as the heroes do (hero.js): `pose`, `livePose`, `freeze`, `hold`, `follow` and the rest are theirs. The gear
 * is cut from his own body (football/gear.js), so it bends with him and is refitted when his figure changes. See docs/people.md.
 */

export const FOOTBALL_FIGURES = ATHLETE_FIGURES;
export const FOOTBALL_GEAR = GEAR;
export { FOOTBALL_ARMORS, FOOTBALL_HOLDS, FOOTBALL_PLAYS, GEAR_COLORS as FOOTBALL_COLORS };

const kit = (Jersey, Numbers, Trim, Pants, Stripe, Helmet, Facemask, Decal, Socks, extra = {}) => Object.freeze({
  Jersey, Numbers, Trim, Pants, Stripe, Helmet, Facemask, Decal, Socks,
  Belt: Trim, Undershirt: '#17191e', Sleeves: Jersey, Gloves: '#f2f2ef', Grip: Jersey, Cleats: '#f2f2ef', Soles: Jersey, Pads: '#f0f0ec', ...extra,
});
/** Finished colors, for teams nobody has heard of. */
export const FOOTBALL_TEAMS = Object.freeze({
  Comets: kit('#14284f', '#ffffff', '#f0a22e', '#e4e6ea', '#14284f', '#14284f', '#f0a22e', '#f0a22e', '#14284f'),
  Badgers: kit('#7d1626', '#ffffff', '#d8b46a', '#d8b46a', '#7d1626', '#d8b46a', '#7d1626', '#7d1626', '#7d1626'),
  Pines: kit('#0f4a34', '#ffffff', '#f2c33b', '#f2c33b', '#0f4a34', '#f2c33b', '#0f4a34', '#0f4a34', '#0f4a34'),
  Ravagers: kit('#17191e', '#d9dde3', '#c8202f', '#17191e', '#c8202f', '#17191e', '#17191e', '#c8202f', '#17191e', { Gloves: '#17191e', Grip: '#c8202f', Cleats: '#17191e', Soles: '#c8202f', Undershirt: '#c8202f' }),
  Marlins: kit('#0d8a94', '#ffffff', '#ff7a3c', '#f3f5f6', '#0d8a94', '#f3f5f6', '#0d8a94', '#ff7a3c', '#0d8a94'),
  Royals: kit('#4a1f7d', '#f6d04a', '#ffffff', '#f3f3f0', '#4a1f7d', '#4a1f7d', '#f6d04a', '#f6d04a', '#4a1f7d'),
  Road: kit('#f4f5f6', '#14284f', '#f0a22e', '#14284f', '#f0a22e', '#14284f', '#f4f5f6', '#f0a22e', '#f4f5f6', { Sleeves: '#14284f', Grip: '#14284f', Soles: '#14284f' }),
});

/** Builds and gear to suit where he plays. */
export const FOOTBALL_POSITIONS = Object.freeze({
  Quarterback: { number: 12, features: { Muscle: 0, Mass: 0, 'V taper': 0.05, Waist: 0, Hips: 0 }, gear: { Facemask: 'Skill', Visor: 'None', Pads: 'Standard', Gloves: 'None', Wrists: 'Playbook', Towel: 'Front', Sleeves: 'Bare', Elbows: 'None', Cleats: 'Mid' } },
  Receiver: { number: 84, features: { Muscle: -0.05, Mass: -0.1, 'V taper': 0.2, Waist: -0.1, Hips: -0.05 }, gear: { Facemask: 'Skill', Visor: 'Smoke', Pads: 'Skill', Gloves: 'Full', Wrists: 'None', Towel: 'Back', Sleeves: 'Left', Elbows: 'None', Cleats: 'Low' } },
  Back: { number: 27, features: { Muscle: 0.16, Mass: 0.06, 'V taper': 0.1, Waist: 0, Hips: 0.05 }, gear: { Facemask: 'Skill', Visor: 'Clear', Pads: 'Standard', Gloves: 'Full', Wrists: 'Bands', Towel: 'None', Sleeves: 'Bare', Elbows: 'Bands', Cleats: 'Mid' } },
  Lineman: { number: 72, features: { Muscle: 0.2, Mass: 0.32, 'V taper': -0.15, Waist: 0.42, Hips: 0.25 }, gear: { Facemask: 'Lineman', Visor: 'None', Pads: 'Lineman', Gloves: 'Fingerless', Wrists: 'Bands', Towel: 'None', Sleeves: 'Both', Elbows: 'Pads', Cleats: 'High' } },
  Kicker: { number: 3, features: { Muscle: -0.12, Mass: -0.05, 'V taper': 0, Waist: 0, Hips: 0 }, gear: { Facemask: 'Kicker', Visor: 'None', Pads: 'Skill', Gloves: 'None', Wrists: 'None', Towel: 'None', Sleeves: 'Bare', Elbows: 'None', Cleats: 'Low' } },
});

export async function createFootballPlayer(GFX, options = {}) {
  const { player, outfit, body, start } = await createAthlete(GFX, { name: 'football', gear: GEAR, parts: PARTS, teams: FOOTBALL_TEAMS, positions: FOOTBALL_POSITIONS, settings: ARMOR_SETTINGS, hair: (gear) => gear.Helmet === 'None' && gear.Helm === 'None' }, options);

  // The ball goes in his hands over whatever he is doing; the two plays with it are clips of their own.
  const handling = createBallHandling(GFX, { skeleton: player.skeleton, body, girth: outfit.girth, worn: outfit.worn, grips: () => grips() });
  const hero = { ...player }, playOf = (clip) => (typeof clip === 'string' && Object.hasOwn(FOOTBALL_PLAYS, clip.toLowerCase()) ? clip.toLowerCase() : null);
  function withBall(state = {}) {
    const play = playOf(state.clip), seconds = play && FOOTBALL_PLAYS[play].seconds;
    const standing = (s) => (playOf(s?.clip) ? { ...s, clip: 'idle', t: undefined, time: s.time ?? 0 } : s);
    const turns = play ? (state.time ?? 0) * (state.speed ?? 1) / seconds : 0, t = Math.min(1, Math.max(0, state.t ?? turns - Math.floor(turns)));
    const blend = state.from === 'frozen' ? Math.min(1, Math.max(0, state.mix ?? 1)) : 1;
    return { ...standing(state), from: standing(state.from), after(skeleton, laid) { state.after?.(skeleton, laid); handling.pose(play, t, blend, laid); } };
  }
  /** Whether what is in his right hand is held by a grip, with nothing in his left: the left may take it too. */
  const grips = () => Boolean(hero.held('R')?.handling && !hero.held('L'));
  /** Puts the ball away, if `needed` (or always) of the hand it is in. */
  const clear = (needed = true) => { if (handling.ball && needed) handling.drop(); };
  const side = (hand) => (hand === 'L' || hand === 'left' ? 'L' : 'R');
  Object.assign(player, {
    clips: [...player.clips, ...Object.keys(FOOTBALL_PLAYS)],
    duration: (clip) => (playOf(clip) ? FOOTBALL_PLAYS[playOf(clip)].seconds : hero.duration(clip)),
    pose(state) { hero.pose(withBall(state)); return player; },
    livePose(state) { hero.livePose(withBall(state)); return player; },
    freeze() { handling.freeze(); hero.freeze(); return player; },
    /** Takes a football (`how`: one of FOOTBALL_HOLDS, tucked if not said), or anything else as a hero does. */
    hold(thing, options = {}) {
      const hand = side(options.hand);
      if (!isFootball(thing)) {
        clear(handling.uses(hand) || thing?.handling?.hands === 'two-handed' || options.how === 'book');
        hero.hold(thing, options);
        return player;
      }
      const { how = 'tuck' } = options;
      if (!FOOTBALL_HOLDS.includes(how)) throw new RangeError(`football player: no way to hold a ball called ${how}; choose ${FOOTBALL_HOLDS.join(', ')}`);
      if (handling.ball !== thing) clear();
      player.leaveMic(); player.getUp(); player.getOff();
      if (player.instrument) hero.remove(player.instrument);
      for (const S of how === 'ready' ? ['L', 'R'] : [hand]) hero.release(S);
      handling.take(thing, hand, how);
      hero.repose();
      return player;
    },
    /** How far either arm is into what he wears as he stands now, in meters. */
    armsIn: () => Math.max(handling.room.depth(1), handling.room.depth(-1)),
    /** Moves his arms out of what he wears, `sides` of them (1 his left, -1 his right): for whoever turns his bones after a pose. */
    clearArms(sides) { player.skeleton.compute(); handling.both.clear(sides ?? [1, -1], 0, grips()); player.skeleton.compute(); return player; },
    held: (hand) => (handling.uses(side(hand)) ? handling.ball : hero.held(side(hand))),
    /** Lets go of what the hand has. A football is left where it was in the world, to add to a scene and throw. */
    release(hand = 'R') {
      if (!handling.uses(side(hand))) return hero.release(side(hand));
      const thing = handling.drop();
      hero.repose();
      return thing;
    },
    dispose() { clear(); hero.dispose(); },
  });
  for (const key of ['putOn', 'sitAt', 'ride', 'singAt']) player[key] = (...args) => { clear(); hero[key](...args); return player; };

  Object.defineProperty(player, 'ball', { get: () => handling.ball, enumerable: true });
  /** Puts him in one of FOOTBALL_ARMORS, in `metal` with its edges in `trim` (any of METALS). */
  player.setArmor = (key, { metal = player.design.metal, trim = player.design.armorTrim } = {}) => {
    if (!Object.hasOwn(FOOTBALL_ARMORS, key)) throw new RangeError(`football player: no armor ${key}; choose ${Object.keys(FOOTBALL_ARMORS).join(', ')}`);
    return player.customize({ gear: FOOTBALL_ARMORS[key], metal, armorTrim: trim });
  };
  return start(() => {
    handling.refit();
    player.repose();
  });
}
