import { createHero } from './hero.js';

/**
 * Ram Stealin' Sam: Captain Claude's nemesis, who means to have every stick of memory there is. Black and white, trimmed
 * in green, a knot on his chest and a cowl with lit lenses. A cartoon villain, and a parody.
 */
export const RAM_STEALIN_SAM = Object.freeze({
  figure: 'male', callsign: 'Ram Stealin\' Sam',
  mask: 'cowl', lens: 'lit', emblem: 'knot',
  features: Object.freeze({ Height: 1.88, Muscle: -0.05, 'V taper': 0.2, Jaw: -0.2, Chin: 0.25, Cheekbones: 0.3, Smile: 0.16 }),
  colors: Object.freeze({
    Suit: '#131417', Panels: '#e9ebe8', Leather: '#090a0b', Alloy: '#12a57f', Core: '#4dffc4', Cape: '#101113', Skin: '#fbe0d0', Hair: '#2a211c',
    Mask: '#17181b', 'Mask trim': '#12a57f', 'Mask accent': '#e9ebe8', Lens: '#4dffc4', Emblem: '#131417',
  }),
});

/**
 * He is a hero in every way but the one (createHero), and takes whatever one does.
 *
 *     const sam = await createRamStealinSam(GFX);
 *     sam.pose({ clip: 'fly', flight: 'charge', time });
 */
export const createRamStealinSam = (GFX, options = {}) => createHero(GFX, {
  ...RAM_STEALIN_SAM, ...options,
  features: { ...RAM_STEALIN_SAM.features, ...options.features }, colors: { ...RAM_STEALIN_SAM.colors, ...options.colors },
});
