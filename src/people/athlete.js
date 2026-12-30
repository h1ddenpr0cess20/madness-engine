import { createOutfit } from './athlete/outfit.js';
import { createFigure, unzip } from './hero.js';
import { BODY_ART, colorable, marked, unmarked } from './hero/creator.js';
import { MARK_COLORS, MARKS } from './hero/marks.js';

/**
 * What the football player (football.js), the hockey player (hockey.js), and the referee (referee.js) share: a hero's body (hero.js) in a uniform cut to
 * it, and the design, plain data, that says what of it he wears, in which colors, on what build.
 */

/** The two figures, the hero's own, and what each shows of itself that the hero's suit covers. */
const FIGURES = Object.freeze({
  male: { skin: () => import('./athlete/male.js') },
  female: { skin: () => import('./athlete/female.js') },
});
export const ATHLETE_FIGURES = Object.freeze(Object.keys(FIGURES));

const MARKED = Object.keys(MARKS);
/** What the body takes, of a design: the hero under the gear is customized with these. */
const BODY = ['callsign', 'features', 'hairStyle', 'beard', 'eyes', ...MARKED, ...Object.keys(BODY_ART)];

/**
 * @param {object} sport What sport he plays: `name` ('football'), `who` he is in it (its player, unless said), the `figures` he comes in (both, unless said), its `gear` (each choice's list, the default first), the
 *   `parts` that build it, its `teams` (finished colors) and `positions` (builds, numbers and gear), and `lift`, how far
 *   his shoes stand him off the ground. `settings` are what else his design has, { key: [default, valid(value)] }; `hair(gear)`, whether his shows ('tucked' if it does, but there is no room for more than a head of short hair); `build`, his features where they are not the hero's (broader, unless said).
 * @param {object} options `figure`, `team` and any part of the design.
 * @returns {Promise<object>} `player`, the hero with the design's API; his `outfit`; and `start(changed)`, which puts the
 *   options on him. `changed` is called after every change.
 */
export async function createAthlete(GFX, sport, options = {}) {
  const { name: game, who = `${game} player`, figures = ATHLETE_FIGURES, gear: GEAR, parts, teams, positions, lift = 0, settings = {}, build = { Muscle: 0.12, Mass: 0.1 }, hair = (gear) => gear.Helmet === 'None' } = sport;
  const { figure = 'male', team = Object.keys(teams)[0], ...wanted } = options;
  if (!figures.includes(figure)) throw new RangeError(`${who}: no figure ${figure}; choose ${figures.join(' or ')}`);
  if (!Object.hasOwn(teams, team)) throw new RangeError(`${who}: no team ${team}`);
  function merged(base, patch, what, valid) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new TypeError(`${who}: ${what} must be an object`);
    for (const [k, v] of Object.entries(patch)) if (!Object.hasOwn(base, k) || !valid(v, k)) throw new RangeError(`${who}: no ${what} ${k}: ${v}`);
    return { ...base, ...patch };
  }

  const { skin } = FIGURES[figure];
  let outfit, offset;
  const player = await createFigure(GFX, { figure }, async (data) => {
    const { arms, extraLimits, portrait, suitShapes } = await unzip(await skin());
    offset = data.offset + lift;
    // The portrait's shapes, and the body's sliders less those of the cape he does not wear.
    data.limits = { ...data.limits, ...extraLimits };
    delete data.limits.Wind;
    Object.assign(data.groups.find((g) => g.swatch === 'Skin').shapes, suitShapes);
    data.wardrobe = { portrait, defaults: {}, choices: {} };
    data.swatches = { Skin: data.swatches.Skin, Hair: data.swatches.Hair };
    outfit = createOutfit(GFX, data, { arms, parts, lift });
    return outfit;
  });
  const under = { customize: player.customize, choices: player.choices, limits: player.limits, defaults: player.defaults };
  const body = player.group.children[0];

  const initial = {
    figure, callsign: 'Player', number: 12, nameplate: '', ...Object.fromEntries(Object.entries(settings).map(([k, [v]]) => [k, v])),
    // Built for the game.
    features: { ...under.defaults.features, ...build },
    gear: Object.fromEntries(Object.entries(GEAR).map(([k, v]) => [k, v[0]])),
    colors: { ...under.defaults.colors, ...teams[team] },
    hairStyle: figure === 'male' ? 'crop' : under.defaults.hairStyle, ...(under.choices.beard && { beard: 'none' }), eyes: under.defaults.eyes,
    ...Object.fromEntries(MARKED.map((k) => [k, 'none'])), ...unmarked(),
  };
  const clone = (d) => ({ ...d, features: { ...d.features }, gear: { ...d.gear }, colors: { ...d.colors }, piercings: { ...d.piercings }, tattoos: { ...d.tattoos } });
  let current = clone(initial), changed = () => {};

  /** Changes any part of the design, all of it checked first. */
  function customize(patch) {
    const next = merged(current, patch, 'setting', (v, k) => {
      if (k === 'figure') return v === figure;
      if (k === 'number') return Number.isInteger(v) && v >= 0 && v <= 99;
      if (k === 'nameplate') return typeof v === 'string' && v.length <= 14;
      if (k === 'callsign') return typeof v === 'string' && v.trim().length > 0 && v.length <= 48;
      if (k === 'hairStyle' || k === 'beard' || k === 'eyes' || MARKED.includes(k)) return under.choices[k].includes(v);
      return settings[k]?.[1](v) ?? true;
    });
    next.nameplate = next.nameplate.toUpperCase();
    for (const kind of Object.keys(BODY_ART)) if (kind in patch) next[kind] = marked(kind, current[kind], patch[kind]);
    if ('gear' in patch) next.gear = merged(current.gear, patch.gear, 'gear', (v, k) => GEAR[k].includes(v));
    if ('features' in patch) next.features = merged(current.features, patch.features, 'feature', (v, k) => Number.isFinite(v) && v >= under.limits[k][0] && v <= under.limits[k][1]);
    if ('colors' in patch) {
      next.colors = merged(current.colors, patch.colors, 'color', colorable);
      for (const [k, v] of Object.entries(next.colors)) if (v !== null) next.colors[k] = `#${v.replace('#', '').toLowerCase()}`;
    }
    outfit.dress(next);
    outfit.covered = !hair(next.gear);
    outfit.tucks = hair(next.gear) === 'tucked';
    under.customize({
      ...Object.fromEntries(BODY.filter((k) => k in next).map((k) => [k, next[k]])),
      colors: Object.fromEntries(['Skin', 'Hair', ...Object.keys(MARK_COLORS)].map((k) => [k, next.colors[k]])),
      parts: { hair: !!hair(next.gear) },
    });
    body.position.y = offset * body.scale.y;
    current = next;
    changed();
    return player;
  }

  for (const key of ['setCape', 'setPart', 'parts', 'looks']) delete player[key];
  Object.defineProperties(player, {
    name: { value: who[0].toUpperCase() + who.slice(1), enumerable: true },
    figure: { value: figure, enumerable: true },
    design: { get: () => clone(current), enumerable: true },
    defaults: { get: () => clone(initial), enumerable: true },
    colors: { get: () => ({ ...current.colors }), enumerable: true },
    gear: { get: () => ({ ...current.gear }), enumerable: true },
    piercings: { get: () => ({ ...current.piercings }), enumerable: true },
    tattoos: { get: () => ({ ...current.tattoos }), enumerable: true },
    number: { get: () => current.number, enumerable: true },
    choices: { value: Object.freeze({ gear: GEAR, hairStyle: under.choices.hairStyle, ...(under.choices.beard && { beard: under.choices.beard }), eyes: under.choices.eyes, ...MARKS, ...Object.fromEntries(Object.entries(BODY_ART).map(([k, [places]]) => [k, places])) }), enumerable: true },
  });
  Object.assign(player, {
    customize,
    setGear: (gear) => customize({ gear }),
    setColors: (colors) => customize({ colors }),
    setFeatures: (features) => customize({ features }),
    setPiercings: (piercings) => customize({ piercings }),
    setTattoos: (tattoos) => customize({ tattoos }),
    setNumber: (number) => customize({ number }),
    /** Puts him in a team's colors. */
    setTeam(key) {
      if (!Object.hasOwn(teams, key)) throw new RangeError(`${who}: no team ${key}`);
      return customize({ colors: teams[key] });
    },
    /** Gives him a position's build, number and gear. */
    setPosition(key) {
      if (!Object.hasOwn(positions, key)) throw new RangeError(`${who}: no position ${key}`);
      return customize(positions[key]);
    },
    reset: () => customize(initial),
  });
  return { player, outfit, body, ground: -offset, start(then = changed) { changed = then; return customize(wanted); } };
}
