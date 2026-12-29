import { createAthlete } from './athlete.js';
import { PARTS, TRAINER_COLORS, TRAINER_GEAR } from './trainer/gear.js';

export { TRAINER_COLORS, TRAINER_GEAR };

const look = (Shirt, Shorts, Stripe, Shoes, more = {}) => Object.freeze({ Shirt, Collar: Shirt, Shorts, Stripe, Socks: '#f2f1ec', Shoes, Trim: Stripe, Soles: '#f4f3ee', ...more });
/** Finished colors: something to train in for each day. */
export const TRAINER_LOOKS = Object.freeze({
  Gray: look('#8b9097', '#1d2026', '#f2f1ec', '#23262d'), Navy: look('#22335c', '#8b9097', '#22335c', '#e9e8e2'), Red: look('#b32a2a', '#1d2026', '#b32a2a', '#1d2026', { Trim: '#f2f1ec' }), White: look('#efeee8', '#2b4c8f', '#efeee8', '#efeee8', { Trim: '#2b4c8f' }),
});
/** How he is built. */
export const TRAINER_BUILDS = Object.freeze({ Muscular: { features: { Muscle: 0.14, Mass: 0.04, 'V taper': 0.12 } }, Lean: { features: { Muscle: -0.12, Mass: -0.06 } }, Heavy: { features: { Muscle: 0.2, Mass: 0.26 } } });

/**
 * Somebody in a T-shirt, shorts and running shoes: a hero's body (createHero) dressed to train, his forearms and legs bare. He has a hero's clips; what he
 * trains is up to whoever poses him (examples/full-range).
 *
 *     const trainer = await createTrainer(GFX, { look: 'Navy' });
 *     trainer.pose({ clip: 'idle', time });
 * @param {object} options `figure`, 'male' unless said; `look`, one of TRAINER_LOOKS; and any part of the design.
 */
export async function createTrainer(GFX, options = {}) {
  const { look: named = 'Gray', ...wanted } = options;
  if (!Object.hasOwn(TRAINER_LOOKS, named)) throw new RangeError(`trainer: no look ${named}; choose ${Object.keys(TRAINER_LOOKS).join(', ')}`);
  const { player, start } = await createAthlete(GFX, {
    name: 'training', who: 'trainer', gear: TRAINER_GEAR, parts: PARTS, teams: TRAINER_LOOKS, positions: TRAINER_BUILDS, build: TRAINER_BUILDS.Muscular.features, hair: () => true, legs: true,
  }, { ...wanted, team: named });
  Object.assign(player, { setLook: (key) => player.setTeam(key), setBuild: (key) => player.setPosition(key) });
  return start();
}
