import { ATHLETE_FIGURES, createAthlete } from './athlete.js';
import { add, sub, unit } from './athlete/body.js';
import { smooth } from './athlete/cloth.js';
import { along, back, between, createLimbs, frame, square, turn } from './athlete/limbs.js';
import { createRoom } from './athlete/room.js';
import { LIFT } from './hockey/gear.js';
import { createStance } from './hockey/stance.js';
import { PARTS, REFEREE_COLORS, REFEREE_GEAR } from './referee/gear.js';
import { REFEREE_SIGNALS } from './referee/signals.js';

export const REFEREE_FIGURES = ATHLETE_FIGURES;
export { REFEREE_COLORS, REFEREE_GEAR, REFEREE_SIGNALS };
export const REFEREE_SPORTS = Object.freeze(Object.keys(REFEREE_GEAR));

const striped = (Shirt, Stripes, Trousers, football, hockey) => {
  const shared = { Shirt, Stripes, Numbers: Stripes, Trousers, Piping: '#f4f4f1', Belt: '#17181b', Undershirt: '#17191e', Whistle: '#1b1d21', Laces: '#f1f1ed' };
  return {
    football: Object.freeze({ ...shared, Cap: '#17181b', Shoes: '#17181b', Soles: '#17181b', Flag: '#f5c518', ...football }),
    hockey: Object.freeze({ ...shared, Whistle: '#c3c8d0', Helmet: '#17181b', Armbands: '#f0561d', Skates: '#17181c', Holders: '#f1f2f3', ...hockey }),
  };
};
const LOOKS = {
  Classic: striped('#f4f4f1', '#17181b', '#17181b'),
  Throwback: striped('#ece0c6', '#2b211b', '#e6dcc4', { Cap: '#ece0c6', Piping: '#2b211b', Shoes: '#3a2418', Belt: '#3a2418' }, { Trousers: '#2b211b', Armbands: '#8f2a20', Helmet: '#ece0c6', Skates: '#3a2418' }),
  Charity: striped('#fbeef3', '#d6387f', '#17181b', { Cap: '#d6387f', Flag: '#ff8fbd' }, { Armbands: '#d6387f', Helmet: '#17181b' }),
};
/** Finished colors, for each game. */
export const REFEREE_LOOKS = Object.freeze(Object.fromEntries(REFEREE_SPORTS.map((sport) => [sport, Object.freeze(Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, v[sport]])))])));

const BUILD = { Muscle: 0.02, Mass: 0.04, 'V taper': 0, Waist: 0.06 };
/** Who is who in a crew: the football referee's cap is white and the others' black; the hockey referee has the armbands. */
export const REFEREE_POSITIONS = Object.freeze({
  football: Object.freeze({
    Referee: { number: 12, features: BUILD, gear: { Cap: 'On' }, colors: { Cap: '#f4f4f1' } },
    Umpire: { number: 43, features: { ...BUILD, Mass: 0.14, Waist: 0.14 }, gear: { Cap: 'On' }, colors: { Cap: '#17181b' } },
    Judge: { number: 81, features: { ...BUILD, Mass: 0, Waist: 0 }, gear: { Cap: 'On' }, colors: { Cap: '#17181b' } },
  }),
  hockey: Object.freeze({
    Referee: { number: 9, features: BUILD, gear: { Armbands: 'On' } },
    Linesman: { number: 74, features: { ...BUILD, Muscle: 0.08 }, gear: { Armbands: 'None' } },
  }),
});

/** How the hockey referee gets about; everything else he does, he does as a hero. */
const SKATING = Object.freeze({ skate: 1.25, glide: 3 });
/** How thick his arms are, from the shoulder down, for the room they need. */
const THICK = [0.05, 0.036, 0.034];

/**
 * A referee, for a football or a hockey game: a hero (createHero) in the stripes, who gives the signals of his game
 * as clips (REFEREE_SIGNALS). `side`, in a pose, is the arm that gives one, his right unless said.
 * @param {object} options `sport`: 'football' or 'hockey'; `figure`; `look`, one of REFEREE_LOOKS; and any part of the design.
 */
export async function createReferee(GFX, options = {}) {
  const { sport = 'football', look = 'Classic', ...wanted } = options;
  if (!REFEREE_SPORTS.includes(sport)) throw new RangeError(`referee: no sport ${sport}; choose ${REFEREE_SPORTS.join(' or ')}`);
  const looks = REFEREE_LOOKS[sport], signals = REFEREE_SIGNALS[sport], skates = sport === 'hockey', positions = REFEREE_POSITIONS[sport];
  if (!Object.hasOwn(looks, look)) throw new RangeError(`referee: no look ${look}; choose ${Object.keys(looks).join(', ')}`);
  const { player, outfit, ground, start } = await createAthlete(GFX, {
    name: sport, who: `${sport} referee`, gear: REFEREE_GEAR[sport], parts: PARTS[sport], teams: looks, positions, lift: skates ? LIFT : 0,
    hair: (gear) => (gear.Helmet ?? gear.Cap) === 'None',
  }, { ...wanted, team: look, colors: { ...(skates ? {} : positions.Referee.colors), ...wanted.colors } });
  const hero = { ...player }, k = player.skeleton, limbs = createLimbs(k), { id, pivot, letter, hands, worldTurn, through, reach, fist, eased } = limbs;
  const room = createRoom(limbs, k, THICK), stance = createStance(limbs, k, ground), scale = pivot('armL')[1] / 1.524;
  limbs.keepOut(room);

  const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((n) => `${f}${n}`));
  const armOf = (S) => ['clavicle', 'arm', 'fore', 'hand', ...FINGERS].map((n) => n + S);
  const key = (keys, t) => (typeof keys === 'function' ? keys(t) : Array.isArray(keys[0]) ? along(keys, t) : keys);
  const lips = () => { const eye = pivot('eyeL'); return through(id('head'), [0, eye[1] - 0.066 * scale, eye[2] + 0.052 * scale]); };
  /** Where the whistle on his fingers is. */
  const blown = () => { const n = id('middle1R'), rest = hands[-1], a = pivot('middle1R'); return through(n, add(add(a, rest.palm, -0.02 * scale), rest.run, 0.012 * scale)); };
  function gesture(m, keys, t, point, clip) {
    const [x, y, z, a, b, c, d, e, f, shut, cock] = key(keys, t), S = letter(m), chest = worldTurn(id('chest')), rest = pivot(`arm${S}`);
    const to = through(id('chest'), [m * x * scale, rest[1] + y * scale, rest[2] + z * scale]), palm = turn(chest, [m * a, b, c]), up = turn(chest, [0, 1, 0]);
    const put = (at, set = null) => { reach(m, at, (fore) => { const run = set ?? (cock ? square(add(fore, up, cock), square(palm, up)) : fore); return between(hands[m].frame, frame(run, square(palm, run))); }, turn(chest, [m * d, e, f])); fist(m, shut); k.compute(); };
    put(() => to);
    // The whistle itself goes to his lips, if it is that hand that has it.
    if (clip === 'whistle' && m < 0 && player.gear.Whistle === 'Finger') {
      const n = id('handR'), held = back(worldTurn(n), sub(blown(), through(n, pivot('handR')))), mouth = lips();
      put((R) => add(mouth, turn(R, held), -1), turn(worldTurn(id('head')), unit([0.45, 0.8, -0.35])));
    }
    if (point) for (const n of [1, 2, 3]) k.pose[id(`index${n}${S}`)].rot.fill(0);
    k.compute();
  }
  function act(clip, t, m, blend) {
    if (skates && Object.hasOwn(SKATING, clip)) {
      if (clip === 'skate') { stance.skate(t); stance.swing(t, 1); } else { stance.skate(0.12); stance.swing(0, 0); }
      room.clear([1, -1]);
      return;
    }
    const { main, other, point = false, lean = 0, sink = 0 } = signals[clip], much = blend * smooth(0, 0.2, t) * smooth(1, 0.84, t);
    if (lean) limbs.stand({ lean: lean * much, sink: sink * much * scale });
    for (const [side, keys] of [[m, main], [-m, other]]) if (keys) eased(armOf(letter(side)), much, () => gesture(side, keys, t, point, clip));
    k.compute();
    // (On the way up and down, both keep out of him; two hands that meet are left to.)
    room.clear(much < 1 ? [m, -m] : main && other ? [] : [-m]);
  }

  const seconds = { ...(skates ? SKATING : {}), ...Object.fromEntries(Object.entries(signals).map(([n, s]) => [n, s.seconds])) };
  const mine = (clip) => (typeof clip === 'string' && Object.hasOwn(seconds, clip.toLowerCase()) ? clip.toLowerCase() : null);
  const sides = { left: 1, L: 1, right: -1, R: -1 };
  let last = {};
  function called(state = {}) {
    if (state.side != null && !Object.hasOwn(sides, state.side)) throw new RangeError(`referee: no side ${state.side}; choose left or right`);
    const clip = mine(state.clip), standing = (s) => (mine(s?.clip) ? { ...s, clip: 'idle', t: undefined, time: s.time ?? 0 } : s);
    const turns = (state.time ?? 0) * (state.speed ?? 1) / (seconds[clip] ?? 1), t = state.t != null ? Math.min(1, Math.max(0, state.t)) : turns - Math.floor(turns);
    const blend = state.from === 'frozen' ? Math.min(1, Math.max(0, state.mix ?? 1)) : 1;
    return { ...standing(state), from: standing(state.from), after(skeleton, laid) { state.after?.(skeleton, laid); if (clip) act(clip, t, sides[state.side] ?? -1, blend); else { k.compute(); room.clear([1, -1], laid); } } };
  }
  Object.assign(player, {
    clips: [...player.clips, ...Object.keys(seconds)],
    duration: (clip) => seconds[mine(clip)] ?? hero.duration(clip),
    pose(state = {}) { hero.pose(called(state)); last = state; return player; },
    livePose(state = {}) { hero.livePose(called(state)); last = state; return player; },
    /** How far either arm is into what he wears as he stands now, in meters. */
    armsIn: () => Math.max(room.depth(1), room.depth(-1)),
    /** Moves his arms out of what he wears, `sides` of them (1 his left, -1 his right): for whoever turns his bones after a pose. */
    clearArms(sides) { k.compute(); room.clear(sides); k.compute(); return player; },
  });
  Object.defineProperty(player, 'sport', { value: sport, enumerable: true });
  return start(() => { room.fit(...outfit.worn()); player.pose(last); });
}
