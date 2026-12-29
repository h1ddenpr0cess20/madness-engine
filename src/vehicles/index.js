/**
 * The vehicles you drive, built at real size, in meters: the semi and its trailers, cars, a tank, motorcycles and
 * fishing boats.
 *
 *     import { createSemi } from 'madness-engine/vehicles';
 */
export * from './boats.js';
export * from './semi.js';
export { createMotorcycle, ENGINE_FINISHES, ENGINE_SIZES, isMotorcycle, METALWORK, MOTORCYCLE_FINISHES, MOTORCYCLE_PALETTES, MOTORCYCLE_SCHEMES, MOTORCYCLES } from './motorcycles.js';
export { createTank, TANK_DIMENSIONS } from './tank.js';
export { createCar, CAR_FINISHES, CAR_KINDS, CAR_PAINTS } from './cars.js';
