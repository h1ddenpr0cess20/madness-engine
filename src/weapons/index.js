/** The measured, display-ready weapon catalog. All dimensions are in meters. */
export { METALS } from '../props/metalglobe.js';
export { bladeGeometry, buildWeapon, createWeaponHandleAssembly, createWeaponPommelMarble, MARBLE_POMMEL, MARBLE_POMMEL_RADIUS, WEAPON_WORLD_UNITS_PER_METER } from './common.js';
export { BROADSWORD_DIMENSIONS, BROADSWORD_SPEC, createBroadsword } from './broadsword.js';
export { DAGGER_DIMENSIONS, DAGGER_SPEC, BANANA_DAGGER_SPEC, BANANA_BROADSWORD_SPEC, createDagger } from './dagger.js';
export { GREATSWORD_DIMENSIONS, GREATSWORD_SPEC, createGreatsword } from './greatsword.js';
export { STAFF_DIMENSIONS, STAFF_HANDLING, STAFF_TOPPERS, createStaff, sweepTube } from './staff.js';
export { HANDS, RANGE, HAND_LABELS, RANGE_LABELS, REACH_BANDS, assertHands, handlingInfo, handlingOf, reachOf, strikingRange } from './categories.js';
export { MORNINGSTAR_DIMENSIONS, MORNINGSTAR_SPEC, createMorningstar } from './morningstar.js';
export { BAT_DIMENSIONS, BAT_SPEC, createBaseballBat } from './bat.js';
export { BAT_ALLOYS, createMetalBat } from './metal-bat.js';
export { createKatana, KATANA_DIMENSIONS, KATANA_HAMON, KATANA_HANDLE_STYLES, KATANA_SPEC, KATANA_MENUKI_STYLES, TSUBA_FINISHES } from './katana.js';

export {
  createMadnessSword, createMadnessDagger, createMadnessGreatsword, createMadnessMorningstar,
  createMadnessGiantSword, GIANT_SCALE, GIANT_SWORD_SPEC,
  createRegularSword, createRegularDagger, createRegularGreatsword, createRegularMorningstar,
  createMarcsSword, createMarcsDagger, createMarcsGreatsword, createMarcsMorningstar,
  createKrystalSword, createKrystalDagger,
  createMatthewsBlade, MATTHEWS_BLADE_COLORS,
  createMagicEggSword, createMagicEggDagger, createMagicEggGreatsword,
  createBananaDagger, createBananaBroadsword,
  createGraniteSword, createGraniteDagger,
} from './variants.js';
export { createSpear, SPEAR_DIMENSIONS, SPEAR_HEADS } from './spear.js';
export { createShield, SHIELD_SHAPES } from './shield.js';
export { createRifle, RIFLE_DIMENSIONS, RIFLE_POINTS, RIFLE_SPEC } from './rifle.js';
