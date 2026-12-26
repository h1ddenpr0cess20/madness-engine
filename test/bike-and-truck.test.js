import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createDrumKit } from '../src/instruments/index.js';
import { createAccountant, createHero, createHuman, createInkMan, createShonen } from '../src/people/index.js';
import { createMotorcycle, createSemi } from '../src/vehicles/index.js';

const FIGURES = { man: () => createHuman(GFX), hero: () => createHero(GFX, { figure: 'male' }), shonen: () => createShonen(GFX), 'ink man': () => createInkMan(GFX), accountant: () => createAccountant(GFX) };

for (const [name, make] of Object.entries(FIGURES)) {
  test(`${name}: goes from a motorcycle to a truck to a drum kit and back, and is only ever on one`, async () => {
    const person = await make(), bike = await createMotorcycle(GFX, 'cruiser'), semi = await createSemi(GFX, { drivetrain: false, trailer: { kind: 'none' } }), kit = await createDrumKit(GFX), scene = new GFX.Group();
    semi.place(10, 0, 0.5);
    scene.add(person.group, bike.group, semi.group, kit.group);
    const drawn = [];
    const own = bike.drawn; bike.drawn = (on) => { drawn.push(on); own?.call(bike, on); };
    const on = (riding, sat) => { person.pose({ clip: 'idle', time: 0 }); assert.equal(person.riding, riding); assert.equal(person.kit, sat); };
    on(null, null);
    person.ride(bike); on(bike, null);
    // (It is drawn as whoever is on it, if they are drawn at all.)
    assert.deepEqual(drawn, [!['man', 'hero'].includes(name)]);
    person.sitAt(semi); on(null, semi.seats.driver); assert.equal(drawn.at(-1), false);
    person.ride(bike); on(bike, null);
    person.sitAt(kit); on(null, kit);
    person.ride(bike); on(bike, null);
    person.getOff(); on(null, null);
  });
}
