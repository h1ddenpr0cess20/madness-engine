# Boats and fishing

Eight fishing boats, four kinds of rod and reel, nine lures, the fish, and an angler to use them. All of it is at real size (1 unit is 1 meter) and can be changed while a game runs.

## Boats

```js
import { createBoat } from 'madness-engine/vehicles/boats';

const boat = await createBoat(GFX, 'bass', {
  palette: 'sunrise', scheme: 'blade', finish: 'flake', name: 'Reel Talk',
  motor: { make: 'Yamahaha', hp: 250, count: 2, blades: 4, prop: 'gold' },
});
scene.add(boat.group);
boat.place(0, 0, Math.PI);
stage.run((dt) => boat.update(dt, { throttle, steer, level: (x, z) => 0, blocked: (x, z) => false }));
boat.set({ gear: { bowSeat: false }, motor: { hp: 300 } });   // anything, at any time
```

| Kind | What it is | Goes by |
| --- | --- | --- |
| `bass` | 21 ft bass boat | up to two outboards |
| `deepv` | 18 ft aluminum deep-vee | an outboard |
| `center` | 24 ft center console | up to three outboards |
| `pontoon` | 22 ft pontoon | an outboard |
| `jon` | 14 ft aluminum jon boat | an outboard with a tiller |
| `drift` | 16 ft wooden drift boat | oars |
| `kayak` | 12 ft fishing kayak | a paddle |
| `canoe` | 16 ft canoe | a paddle |

- `BOAT_PALETTES`, `BOAT_SCHEMES` and `BOAT_FINISHES` are the paint; `colors` sets any one surface of `BOAT_SURFACES`. `name` is lettered on both sides in one of `LETTER_FACES`.
- `MOTOR_MAKES`, `MOTOR_POWERS`, `PROP_BLADES` and `PROP_METALS` are the motors. A boat takes no more power than `boat.info.maxHp`, nor more motors than `boat.info.motors`. The power chooses the size of the cowl, and how fast the boat goes.
- `boat.gear` lists the extras it has that can be left off with `set({ gear })`.
- `boat.helm`, `boat.spots`, `boat.seats` and `boat.stow` say where people sit, stand to fish, and put rods, in the boat's own space. `boat.tiller` is where a hand-steered motor's grip is now.
- `boat.state`, `boat.mph` and `boat.topSpeed` (m/s) say how it is going.

The models are made in Blender by `scripts/boats/`.

## Tackle and fish

```js
import { createRod, createLure, createFish } from 'madness-engine/fishing';

const rod = createRod(GFX, { type: 'casting', power: 'heavy', action: 'fast', grip: 'split cork', palette: 'whistle' });
rod.load([0, -1, 0.2], 0.6);   // which way the line pulls, and how hard: it bends where its action has it
rod.crank(dt * 9);             // winds the reel

const lure = createLure(GFX, 'crankbait', { pattern: 'firetiger' });
lure.update(dt, 1.2);          // drawn through the water at 1.2 m/s

const fish = createFish(GFX, 'largemouth', { length: 0.52 });
fish.swim(dt, 1.4);
```

Rods are `casting`, `spinning`, `spincast` or `fly`. `createStrand` draws a line that stays visible far off, and `hang` gives the curve of a slack one.

## The angler

A shonen figure (see [People and characters](people.md)) can be dressed for it, and holds and works any of the rods:

```js
import { createShonen } from 'madness-engine/people/shonen';
import { atHelm, createAngling } from 'madness-engine/people/angling';

const him = createShonen(GFX);
him.customize({ look: { uniform: 'angler', hairstyle: 'cropped' }, gear: { cap: true, glasses: true, vest: false, whistle: true, patch: ['Reel', 'Talk'] } });

const angling = createAngling(him, rod);
angling.pose({ pitch: 0.6, yaw: 0.2, work: 'reel', lean: 0.4, time });   // work: one of ANGLING_WORK
atHelm(him, { seat: 0.38, wheel, throttle, steer, time });              // or tiller: [x, y, z]
```

The rod is held off from the body just as far as clears it. `lowSeat(seat)` gives the turns that stretch a seated figure's legs out from a seat lower than the knees, as a canoe's is.

## Drawing the whole scene in pencil

`madness-engine/sketch` draws any scene as `setDrawing('pencil')` draws a figure: washes, hatching and contours, with haze and the light of the hour.

## Credits

Lettering is drawn from Kaushan Script and Racing Sans One (SIL Open Font License 1.1) and Permanent Marker (Apache License 2.0). The makes of boat and motor are made up.
