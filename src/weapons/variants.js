import { buildWeapon } from './common.js';
import { handlingInfo, handlingOf, reachOf } from './categories.js';
import { BROADSWORD_SPEC, createBroadsword } from './broadsword.js';
import { DAGGER_SPEC, BANANA_DAGGER_SPEC, BANANA_BROADSWORD_SPEC, createDagger } from './dagger.js';
import { GREATSWORD_SPEC, createGreatsword } from './greatsword.js';
import { createMorningstar } from './morningstar.js';
import { createKatana } from './katana.js';
import { GRANITES } from '../heroes/rock-granite.js';
import { SPARK } from '../heroes/marble.js';

function named(weapon, name) {
  weapon.name = name;
  weapon.group.name = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')} display`;
  return weapon;
}

function swordVariant(GFX, spec, name, pommelStyle, guardStyle = 'swept', wrapStyle = 'banded', options = {}) {
  return named(buildWeapon(GFX, {
    ...spec,
    name: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    pommelStyle,
    guardStyle,
    wrapStyle,
  }, options), name);
}

/** The marble-pommel Madness family defaults to rose-gold metal and white leather. */
const MADNESS_DEFAULTS = Object.freeze({
  bladeMetal: 'rose gold',
  hiltMetal: 'rose gold',
  gripColor: '#ffffff',
});

export function createMadnessSword(GFX, options = {}) {
  return named(createBroadsword(GFX, { ...MADNESS_DEFAULTS, ...options }), 'Madness Sword');
}

export function createMadnessDagger(GFX, options = {}) {
  return named(createDagger(GFX, { ...MADNESS_DEFAULTS, ...options }), 'Madness Dagger');
}

export function createMadnessGreatsword(GFX, options = {}) {
  return named(createGreatsword(GFX, { ...MADNESS_DEFAULTS, ...options }), 'Madness Greatsword');
}

/** How much larger the giant sword is made than the greatsword: all of it, blade, hilt, grip and marble. */
export const GIANT_SCALE = 1.5;

/**
 * The giant sword's spec before it is enlarged: the greatsword's, its blade made broader and thicker for its length
 * (an anime hero's giant sword is a slab of steel). Enlarged by GIANT_SCALE, the blade is 1.77 m long, 225 mm wide
 * and 21 mm thick.
 */
export const GIANT_SWORD_SPEC = Object.freeze({
  ...GREATSWORD_SPEC,
  name: 'giant sword',
  bladeWidth: 0.150,
  bladeThickness: 0.018,  // (at its root, its section at its thickest a little under: 21 mm, enlarged)
  gripDiameter: 0.025,  // (37 mm enlarged: a big sword's grip, but still one a hand closes round)
});

/**
 * A weapon made `scale` times larger, all of it: its parts in one group scaled, and everything it reports of itself
 * (where its grip is, its dimensions, its reach and handling) at the new size, so that a hand holds it by its grip
 * as it holds any other.
 */
function enlarge(weapon, scale) {
  const inner = new weapon.group.constructor();
  inner.name = `${weapon.group.name} (x${scale})`;
  for (const child of [...weapon.group.children]) inner.add(child);
  inner.scale.setScalar(scale);
  weapon.group.add(inner);
  const grown = (b) => (b ? Object.freeze(Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === 'number' ? v * scale : v]))) : b);
  for (const key of ['gripBounds', 'handleBounds', 'bezelBounds', 'bossSeatBounds']) weapon[key] = grown(weapon[key]);
  weapon.guardY *= scale;
  const d = weapon.dimensions;
  const lengths = ['overallLength', 'bladeLength', 'bladeWidth', 'gripLength', 'guardSpan', 'guardThickness', 'fullerLength', 'marbleDiameter', 'pommelDiameter'];
  weapon.dimensions = Object.freeze({ ...d, ...Object.fromEntries(lengths.filter((k) => typeof d[k] === 'number').map((k) => [k, d[k] * scale])) });
  const D = weapon.dimensions;
  const reach = reachOf({ overallLength: D.overallLength, gripLength: D.gripLength });
  weapon.handling = handlingOf({ hands: weapon.handling.hands, reach });
  weapon.info = {
    ...weapon.info,
    'Weapon length': `${D.overallLength.toFixed(3)} m`,
    ...handlingInfo(weapon.handling, reach),
    'Blade length': `${D.bladeLength.toFixed(3)} m`,
    'Blade width': `${(D.bladeWidth * 1000).toFixed(0)} mm`,
    'Grip length': `${(D.gripLength * 1000).toFixed(0)} mm`,
    'Guard span': `${(D.guardSpan * 1000).toFixed(0)} mm`,
    'Fuller length': `${(D.fullerLength * 1000).toFixed(0)} mm (75%)`,
  };
  return weapon;
}

/**
 * The Giant Madness Sword: the Madness Greatsword grown to an anime hero's giant sword, taller than he is (2.3 m),
 * its blade a broad slab, all in mirror chrome, with the set's glass marble, its grip wrapped in the marble's own
 * color (its spark's terracotta). Two-handed.
 */
export function createMadnessGiantSword(GFX, options = {}) {
  const sword = buildWeapon(GFX, GIANT_SWORD_SPEC, { bladeMetal: 'chrome', hiltMetal: 'chrome', gripColor: SPARK.color, ...options });
  return named(enlarge(sword, GIANT_SCALE), 'Giant Madness Sword');
}

export function createMadnessMorningstar(GFX, options = {}) {
  return named(createMorningstar(GFX, {
    metal: 'rose gold',
    gripColor: '#ffffff',
    ...options,
  }), 'Madness Morningstar');
}

/** Same sword geometry and banded grip; the glass marble is a metal ball. */
export function createRegularSword(GFX, options = {}) {
  return swordVariant(GFX, BROADSWORD_SPEC, 'Regular Sword', 'metal-ball', 'swept', 'banded', options);
}

export function createRegularDagger(GFX, options = {}) {
  return swordVariant(GFX, DAGGER_SPEC, 'Regular Dagger', 'metal-ball', 'swept', 'banded', options);
}

export function createRegularGreatsword(GFX, options = {}) {
  return swordVariant(GFX, GREATSWORD_SPEC, 'Regular Greatsword', 'metal-ball', 'swept', 'banded', options);
}

/** Granite-pommel variants use regular profiles and a chipped-rock guard. */
const GRANITE_DEFAULTS = Object.freeze({ gripColor: '#101010', graniteColor: 'gray' });
function graniteWeapon(GFX, spec, label, options = {}) {
  const color = options.graniteColor ?? options.graniteColor ?? GRANITE_DEFAULTS.graniteColor;
  if (!Object.hasOwn(GRANITES, color)) throw new Error(`no granite called ${color}; choose ${Object.keys(GRANITES).join(', ')}`);
  return swordVariant(GFX, { ...spec, guardThickness: 0.024 }, label, 'granite', 'granite-shards', 'banded', {
    ...GRANITE_DEFAULTS, ...options,
    graniteColor: color,
  });
}
export function createGraniteSword(GFX, options = {}) {
  return graniteWeapon(GFX, BROADSWORD_SPEC, 'Granite Sword', options);
}
export function createGraniteDagger(GFX, options = {}) {
  return graniteWeapon(GFX, DAGGER_SPEC, 'Granite Dagger', options);
}

export function createRegularMorningstar(GFX, options = {}) {
  return named(createMorningstar(GFX, {
    ...options,
    pommelStyle: 'metal-ball',
    guardStyle: 'swept',
    wrapStyle: 'banded',
  }), 'Regular Morningstar');
}

/**
 * Krystal's sword and dagger retain the Madness blade, swept guard and
 * banded grip, replacing the marble with her crystal orb and adding her
 * animated mist as an optional sheath around the blade.
 */
const KRYSTAL_GRIP_COLOR = '#25364a';
const KRYSTAL_THREAD_COLOR = '#a7e6ff';

function createKrystalVariant(GFX, spec, slug, label, options) {
  return named(buildWeapon(GFX, {
    ...spec,
    name: slug,
    pommelStyle: 'krystal',
    guardStyle: 'lightning',
    guardThickness: 0.016,
    wrapStyle: 'diamond',
  }, {
    bladeMetal: 'platinum',
    hiltMetal: 'platinum',
    gripColor: KRYSTAL_GRIP_COLOR,
    threadColor: KRYSTAL_THREAD_COLOR,
    ...options,
    bladeMist: true,
  }), label);
}

export function createKrystalSword(GFX, options = {}) {
  return createKrystalVariant(GFX, BROADSWORD_SPEC, 'krystal-sword', 'Krystal Sword', options);
}

export function createKrystalDagger(GFX, options = {}) {
  return createKrystalVariant(GFX, DAGGER_SPEC, 'krystal-dagger', 'Krystal Dagger', options);
}

/** The inverted lightning-guard Magic Egg Sword with glass egg and white/yellow mist. */
function createMagicEggVariant(GFX, spec, slug, label, options = {}) {
  return named(buildWeapon(GFX, {
    ...spec,
    name: slug,
    pommelStyle: 'magic-egg',
    guardStyle: 'lightning',
    guardInverted: true,
    guardThickness: 0.016,
    wrapStyle: 'diamond',
    bladeMistPalette: 'egg',
  }, {
    bladeMetal: 'silver',
    hiltMetal: 'gold',
    gripColor: '#c0c0c0',
    threadColor: '#ffd264',
    ...options,
    bladeMist: true,
  }), label);
}

/** Magic Egg sword, dagger and greatsword share the same glass egg construction and finish palette. */
export function createMagicEggSword(GFX, options = {}) {
  return createMagicEggVariant(GFX, BROADSWORD_SPEC, 'magic-egg-sword', 'Magic Egg Sword', options);
}

export function createMagicEggDagger(GFX, options = {}) {
  return createMagicEggVariant(GFX, DAGGER_SPEC, 'magic-egg-dagger', 'Magic Egg Dagger', options);
}

export function createMagicEggGreatsword(GFX, options = {}) {
  return createMagicEggVariant(GFX, GREATSWORD_SPEC, 'magic-egg-greatsword', 'Magic Egg Greatsword', options);
}

const MARC_DEFAULTS = Object.freeze({
  bladeMetal: 'gold',
  hiltMetal: 'gold',
  gripColor: '#101010',
});

/** Marc's family uses the engine metal egg, upward horn guard and diagonal grip wrap. */
function marcsVariant(GFX, spec, label, options) {
  return swordVariant(GFX, spec, label, 'metal-egg', 'horns', 'diagonal', { ...MARC_DEFAULTS, ...options });
}

export function createMarcsSword(GFX, options = {}) {
  return marcsVariant(GFX, BROADSWORD_SPEC, "Marc's Sword", options);
}

export function createMarcsDagger(GFX, options = {}) {
  return marcsVariant(GFX, DAGGER_SPEC, "Marc's Dagger", options);
}

export function createMarcsGreatsword(GFX, options = {}) {
  return marcsVariant(GFX, GREATSWORD_SPEC, "Marc's Greatsword", options);
}

export function createMarcsMorningstar(GFX, options = {}) {
  return named(createMorningstar(GFX, {
    metal: 'gold',
    gripColor: '#101010',
    ...options,
    pommelStyle: 'metal-egg',
    guardStyle: 'none',
    wrapStyle: 'diagonal',
  }), "Marc's Morningstar");
}

/**
 * A half-peeled banana: the dagger blade out of peel flaps over a curved brass grip.
 * The blade, the inside of the peel and the tip of the grip are one metal (platinum),
 * so `bladeMetal` and `setBladeMetal()` change all of them; the brass follows `hiltMetal`.
 * It can be a magic blade, like the Magic Egg dagger: a white and yellow mist along the
 * curve of the blade, off to start with. Show it with `setBladeMist(true)` or the option
 * `bladeMistVisible: true`; `bladeMist: false` leaves the mist out altogether.
 */
export function createBananaDagger(GFX, options = {}) {
  return named(buildWeapon(GFX, BANANA_DAGGER_SPEC, {
    bladeMetal: 'platinum',
    hiltMetal: 'brass',
    // A magic blade when you want one: the mist is built in, and starts off.
    bladeMist: true,
    bladeMistVisible: false,
    ...options,
  }), 'Banana Dagger');
}


/**
 * Broadsword-sized counterpart to the banana dagger. It retains the original
 * banana construction, materials, hooked blade and optional soft magic mist.
 */
export function createBananaBroadsword(GFX, options = {}) {
  return named(buildWeapon(GFX, BANANA_BROADSWORD_SPEC, {
    bladeMetal: 'platinum',
    hiltMetal: 'brass',
    bladeMist: true,
    bladeMistVisible: false,
    ...options,
  }), 'Banana Broadsword');
}

/**
 * Matthew's Blade: the katana in Cloudflare's colors. The grip is orange and white: orange ito (#F38020) over white
 * ray skin, the 'banded' handle (two white bands and a kashira ring) and a white cloud menuki on each face in place
 * of the coiled creature. Gold fittings on a blackened-iron tsuba. The grip's dimensions are the stock katana's,
 * so it is held the same way.
 */
export const MATTHEWS_BLADE_COLORS = Object.freeze({ orange: '#F38020', lightOrange: '#FAAE40', charcoal: '#404041', white: '#FFFFFF' });

export function createMatthewsBlade(GFX, options = {}) {
  return named(createKatana(GFX, {
    hiltMetal: 'gold',
    guardMetal: 'blackened iron',
    gripColor: MATTHEWS_BLADE_COLORS.orange,
    threadColor: MATTHEWS_BLADE_COLORS.white,
    accentColor: MATTHEWS_BLADE_COLORS.white,
    handleStyle: 'banded',
    menukiStyle: 'cloud',
    ...options,
  }), "Matthew's Blade");
}
