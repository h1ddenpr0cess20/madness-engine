import * as fresh from './groceries/fresh.js';
import * as packets from './groceries/packets.js';

/**
 * A corner store's stock, everything the shop sells, made to be looked at from as near as a hand holds it. What grows
 * (`groceries/fresh.js`) has its own skin: streaked Gala apples, pored navel oranges, a hand of bananas, a truss of tomatoes, a
 * head of lettuce leaf by leaf, russets, carrots with their tops on, yellow onions, bell peppers, green grapes, an open carton of
 * brown eggs, and chicken, beef and turkey on trays under film, and bacon. What comes in a packet (`groceries/packets.js`) is
 * printed: boxes of cereal, cookies, spaghetti and pizza; gable cartons of milk and orange juice; bags of chips, rice, coffee and
 * bread; sacks of flour and sugar; butter, cheddar and a candy bar; tubs of yogurt, sour cream and ice cream; jars, a can and a
 * canister; a 2 L cola and a 1 L water; and the shipping carton they arrive in. The brands on them are nobody's.
 *
 * Each stands on y = 0 facing +z, sized a little larger than life against a person (a 2 L bottle is nearly half a tile tall) so
 * that it reads from across a shop. `GROCERIES` is the stock by name; `createStatic(GFX, GROCERIES.milk)` (models/model.js) is
 * one of it, and `detail` as for any model.
 */
export * from './groceries/fresh.js';
export * from './groceries/packets.js';

/** The whole stock, by name. */
export const GROCERIES = { ...fresh, ...packets };
