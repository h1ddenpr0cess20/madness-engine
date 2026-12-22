import { createOutfit } from './football/outfit.js';
import { GEAR, GEAR_COLORS } from './football/gear.js';
import { createFigure, unzip } from './zenith.js';

/**
 * An American football player: the Zenith heroes' body in a helmet and pads, every piece of which can be changed.
 *
 *     const player = await createFootballPlayer(GFX, { number: 12, nameplate: 'RIVERA', team: 'Comets' });
 *     stage.scene.add(player.group);
 *     player.pose({ clip: 'run', time });
 *     player.setGear({ Facemask: 'Lineman', Visor: 'Smoke', Gloves: 'Fingerless' });
 *     player.setColors({ Jersey: '#0c4a3e' });
 *     localStorage.player = JSON.stringify(player.design);   // and createFootballPlayer(GFX, JSON.parse(...)) puts him back
 *
 * He moves as the heroes do (zenith.js): `pose`, `livePose`, `freeze`, `hold`, `follow` and the rest are theirs. The gear
 * is cut from his own body (football/gear.js), so it bends with him and is refitted when his figure changes. See docs/people.md.
 */

/** The two figures, and the hero each is made from. */
const FIGURES = Object.freeze({
  male: { hero: 'solan', skin: () => import('./football/solan.js') },
  female: { hero: 'vesper', skin: () => import('./football/vesper.js') },
});
export const FOOTBALL_FIGURES = Object.freeze(Object.keys(FIGURES));
export const FOOTBALL_GEAR = GEAR;
export { GEAR_COLORS as FOOTBALL_COLORS };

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

const HEX = /^#?[\da-f]{6}$/i;
/** What the body takes, of a design: the hero under the gear is customized with these. */
const BODY = ['callsign', 'features', 'hairStyle', 'eyes'];

function merged(base, patch, what, valid) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new TypeError(`football player: ${what} must be an object`);
  for (const [k, v] of Object.entries(patch)) if (!Object.hasOwn(base, k) || !valid(v, k)) throw new RangeError(`football player: no ${what} ${k}: ${v}`);
  return { ...base, ...patch };
}

export async function createFootballPlayer(GFX, options = {}) {
  const { figure = 'male', team = 'Comets', ...wanted } = options;
  if (!Object.hasOwn(FIGURES, figure)) throw new RangeError(`football player: no figure ${figure}; choose ${FOOTBALL_FIGURES.join(' or ')}`);
  if (!Object.hasOwn(FOOTBALL_TEAMS, team)) throw new RangeError(`football player: no team ${team}`);
  const { hero: name, skin } = FIGURES[figure];
  let outfit;
  const player = await createFigure(GFX, { name }, async (data) => {
    const { arms, extraLimits, portrait, suitShapes } = await unzip(await skin());
    // The portrait's shapes, and the body's sliders less those of the cape he does not wear.
    data.limits = { ...data.limits, ...extraLimits };
    delete data.limits.Wind;
    Object.assign(data.groups.find((g) => g.swatch === 'Skin').shapes, suitShapes);
    data.wardrobe = { portrait, defaults: {}, choices: {} };
    data.swatches = { Skin: data.swatches.Skin, Hair: data.swatches.Hair };
    outfit = createOutfit(GFX, data, { arms });
    return outfit;
  });
  const under = { customize: player.customize, choices: player.choices, limits: player.limits, defaults: player.defaults };

  const initial = {
    figure, callsign: 'Player', number: 12, nameplate: '',
    // Built for the game: broader than the hero.
    features: { ...under.defaults.features, Muscle: 0.12, Mass: 0.1 },
    gear: Object.fromEntries(Object.entries(GEAR).map(([k, v]) => [k, v[0]])),
    colors: { ...under.defaults.colors, ...FOOTBALL_TEAMS[team] },
    hairStyle: figure === 'male' ? 'crop' : under.defaults.hairStyle, eyes: under.defaults.eyes,
  };
  const clone = (d) => ({ ...d, features: { ...d.features }, gear: { ...d.gear }, colors: { ...d.colors } });
  let current = clone(initial);

  /** Changes any part of the design, all of it checked first. */
  function customize(patch) {
    const next = merged(current, patch, 'setting', (v, k) => {
      if (k === 'figure') return v === figure;
      if (k === 'number') return Number.isInteger(v) && v >= 0 && v <= 99;
      if (k === 'nameplate') return typeof v === 'string' && v.length <= 14;
      if (k === 'callsign') return typeof v === 'string' && v.trim().length > 0 && v.length <= 48;
      if (k === 'hairStyle' || k === 'eyes') return under.choices[k].includes(v);
      return true;
    });
    next.nameplate = next.nameplate.toUpperCase();
    if ('gear' in patch) next.gear = merged(current.gear, patch.gear, 'gear', (v, k) => GEAR[k].includes(v));
    if ('features' in patch) next.features = merged(current.features, patch.features, 'feature', (v, k) => Number.isFinite(v) && v >= under.limits[k][0] && v <= under.limits[k][1]);
    if ('colors' in patch) {
      next.colors = merged(current.colors, patch.colors, 'color', (v) => typeof v === 'string' && HEX.test(v));
      for (const [k, v] of Object.entries(next.colors)) next.colors[k] = `#${v.replace('#', '').toLowerCase()}`;
    }
    outfit.dress(next);
    under.customize({
      ...Object.fromEntries(BODY.map((k) => [k, next[k]])),
      colors: { Skin: next.colors.Skin, Hair: next.colors.Hair },
      // His hair is under the helmet.
      parts: { hair: next.gear.Helmet === 'None' },
    });
    current = next;
    return player;
  }

  for (const key of ['setCape', 'setPart', 'parts', 'looks']) delete player[key];
  Object.defineProperties(player, {
    name: { value: 'Football player', enumerable: true },
    figure: { value: figure, enumerable: true },
    design: { get: () => clone(current), enumerable: true },
    defaults: { get: () => clone(initial), enumerable: true },
    colors: { get: () => ({ ...current.colors }), enumerable: true },
    gear: { get: () => ({ ...current.gear }), enumerable: true },
    number: { get: () => current.number, enumerable: true },
    choices: { value: Object.freeze({ gear: GEAR, hairStyle: under.choices.hairStyle, eyes: under.choices.eyes }), enumerable: true },
  });
  Object.assign(player, {
    customize,
    setGear: (gear) => customize({ gear }),
    setColors: (colors) => customize({ colors }),
    setFeatures: (features) => customize({ features }),
    setNumber: (number) => customize({ number }),
    /** Puts him in a team's colors (FOOTBALL_TEAMS). */
    setTeam(key) {
      if (!Object.hasOwn(FOOTBALL_TEAMS, key)) throw new RangeError(`football player: no team ${key}`);
      return customize({ colors: FOOTBALL_TEAMS[key] });
    },
    /** Gives him a position's build, number and gear (FOOTBALL_POSITIONS). */
    setPosition(key) {
      if (!Object.hasOwn(FOOTBALL_POSITIONS, key)) throw new RangeError(`football player: no position ${key}`);
      return customize(FOOTBALL_POSITIONS[key]);
    },
    reset: () => customize(initial),
  });
  return customize(wanted);
}
