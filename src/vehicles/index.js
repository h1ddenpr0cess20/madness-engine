/**
 * The vehicles you drive: built at real size, in meters, with their wheels that roll and steer and the model
 * they drive by. (The traffic that fills the town's streets is `scenery/vehicles`: sculpted, and driven by the
 * game.)
 *
 *     import { createFreighter } from 'madness-engine/vehicles';
 */
export * from './freighter.js';
export * from './electric-car.js';
export * from './electric-bus.js';
export * from './boats.js';
export * from './semi.js';
export { createMotorcycle, ENGINE_FINISHES, ENGINE_SIZES, isMotorcycle, METALWORK, MOTORCYCLE_FINISHES, MOTORCYCLE_PALETTES, MOTORCYCLE_SCHEMES, MOTORCYCLES } from './motorcycles.js';
export { createTank, TANK_DIMENSIONS } from './tank.js';
export { createCar, CAR_FINISHES, CAR_KINDS, CAR_PAINTS } from './cars.js';
