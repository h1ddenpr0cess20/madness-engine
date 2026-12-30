import { createAthlete } from './athlete.js';
import { GEAR, GEAR_COLORS, LIFT, PARTS } from './spaceman/gear.js';

export const SPACEMAN_COLORS = GEAR_COLORS;
export const SPACEMAN_GEAR = GEAR;

const kit = (Suit, Pinstripes, Panels, Numbers, Trim, extra = {}) => Object.freeze({
  Suit, Pinstripes, Panels, Numbers, Trim, Joints: '#2b2c31', Helmet: Suit, Pack: Suit, Metal: '#e2b36b', Gloves: Suit, Palms: Panels,
  Boots: Suit, Soles: '#222327', Crest: Panels, Glow: '#ffb27a', Hair: '#f1efec', ...extra,
});
/** Finished colors, each for a club of its own. */
export const SPACEMAN_TEAMS = Object.freeze({
  Captains: kit('#f3eee4', '#d97757', '#d3602f', '#c9501f', '#2a2624'),
  Nebulas: kit('#e9e4f5', '#7a4fd0', '#5b2fb0', '#5b2fb0', '#17122b', { Metal: '#cfd4de', Glow: '#8ff0ff', Joints: '#241f38' }),
  Eclipse: kit('#1d1f26', '#e2b34e', '#e2b34e', '#f2c65c', '#0b0c10', { Glow: '#ffd978', Joints: '#0f1014', Soles: '#0f1014', Palms: '#2c2e36' }),
  Pulsars: kit('#dfe9ef', '#0f6f8c', '#0b5a78', '#ff5a36', '#0a2b3a', { Metal: '#cfd4de', Glow: '#5fffe0' }),
});

/** Where he plays: a right-hander's flap is on his left ear, toward the pitch, and a left-hander's on his right. */
export const SPACEMAN_POSITIONS = Object.freeze({
  'Bats right': { number: 42, gear: { Helmet: 'On', 'Ear flap': 'Left' } },
  'Bats left': { number: 7, gear: { Helmet: 'On', 'Ear flap': 'Right' } },
  Fielder: { number: 19, gear: { Helmet: 'On', 'Ear flap': 'None' } },
});

/**
 * A ballplayer in a spacesuit: Captain Claude (createHero) under a batting helmet with a visor, in pinstripes and life
 * support. He takes a baseball bat and does whatever a hero does. See docs/people.md.
 *
 *     const batter = await createSpaceman(GFX, { team: 'Captains', number: 42 });
 *     batter.hold(createBaseballBat(GFX));
 *     batter.pose({ clip: 'attack', attack: 'swing', t: 0.4 });
 * @param {object} options `figure`; `team`, one of SPACEMAN_TEAMS; and any part of the design.
 */
export async function createSpaceman(GFX, options = {}) {
  const { start } = await createAthlete(GFX, {
    name: 'space', who: 'spaceman', gear: GEAR, parts: PARTS, teams: SPACEMAN_TEAMS, positions: SPACEMAN_POSITIONS, lift: LIFT, build: {}, hair: (gear) => (gear.Helmet === 'None' ? true : 'tucked'),
  }, { number: 42, callsign: options.figure === 'female' ? 'Lovelace' : 'Captain Claude', ...(options.figure !== 'female' && { hairStyle: 'quiff' }), ...options });
  return start();
}
