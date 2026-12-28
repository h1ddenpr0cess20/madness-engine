# Motorcycles

Two motorcycles at real size (1 unit is 1 meter), modeled in Blender by `scripts/motorcycles/`, that any of the characters can ride. Every part, color and finish can be changed while a game runs.

```js
import { createMotorcycle } from 'madness-engine/vehicles/motorcycles';

const bike = await createMotorcycle(GFX, 'cruiser', { palette: 'oxblood', scheme: 'flames', engine: { heads: 'knuckle' }, bars: 'apes' });
scene.add(bike.group);
bike.place(0, 0, Math.PI);
man.ride(bike);                                                         // any of the people; man.getOff() gets off
stage.run((dt, time) => {
  bike.update(dt, { throttle, brake, steer, level: (x, z) => 0, blocked: (x, z) => false });
  man.pose({ clip: 'idle', time });                                     // after the bike has moved
});
bike.set({ colors: { body: '#0b5d5a' }, finish: 'flake', wheels: 'starburst' });   // anything, at any time
```

| Kind | What it is | Made by |
| --- | --- | --- |
| `cruiser` | Heritage Softclaude, a V-twin cruiser in the classic softail style | Claudely-Davidson |
| `chopper` | The Long Context, a raked and rigid chopper | Claude County Choppers |

## What can be changed

`MOTORCYCLES[kind]` lists what each can have (`choices`, `gear`) and how it comes (`design`). `bike.design` is what it is now, and can be given back to `set`. A name that is not there throws a `RangeError` that lists those that are, and nothing is changed.

| Key | What it takes |
| --- | --- |
| `palette`, `colors` | `MOTORCYCLE_PALETTES`; or any one of `MOTORCYCLE_SURFACES` by itself, in any hex color (`null` puts back the palette's) |
| `scheme`, `finish` | `MOTORCYCLE_SCHEMES`: plain, two-tone, flames, scallops, sunburst, pinstripe; `MOTORCYCLE_FINISHES` |
| `metal`, `pipes` | `METALWORK`, for the brightwork and for the exhaust |
| `engine` | `heads` (pan, knuckle, shovel, twin), `air` (round, teardrop, stack), `primary` (closed, open), `finish` (`ENGINE_FINISHES`) and `cubes`, its cubic inches: more of them go faster |
| `wheels`, `tires` | spoke, starburst, mag, solid; black, whitewall, wide whitewall |
| `bars` | cruiser: beach, buckhorn, apes, drag. Chopper: apes, zed, beach, drag |
| `exhaust` | cruiser: fishtail, slash, drag. Chopper: drag, shotgun, turnout |
| `seat`, `tank` | solo, two-up, king and queen; for the chopper, a stretched, peanut or coffin tank |
| `gear` | cruiser: windshield, saddlebags, backrest, lightbar, guard, mirrors, plate. Chopper: sissybar, frontfender, mirrors, plate |
| `name`, `face`, `plateText` | the lettering on the tank, in one of `LETTER_FACES`, and on the plate; unless `colors.lettering` says, it is in a color that reads against all of the paint it is on |

## Riding

- `bike.update(dt, input)` takes `throttle` (-1 to 1, walked backward below 0), `brake` (0 to 1) and `steer` (-1 right to 1 left). `level(x, z)` is how high the road is, and `blocked(x, z)` where it cannot go.
- It leans as far as the speed and the curve need, dives under the brakes and squats under the throttle. The wheels, chain, sprocket and clock all turn as the road goes by. With nobody on it, it stands on its stand.
- `bike.state`, `bike.mph` and `bike.topSpeed` (m/s) say how it is going. `bike.lights(on)` turns its lamps on.
- What leans is `bike.machine`, in `bike.group`: a camera that should not lean follows the group.

Every person has `ride(bike)`, `getOff()` and `riding`. How somebody sits is worked out once from their own size: how far down the seat gives, how far out the knees go round the tank, and where each hand closes on its grip. The left foot goes down when it stops. Any clip can be played while riding; `wave` takes a hand off the bars. One person has the seat at a time, and whoever gets on takes it.

A shonen fighter can also take a hand off the bars for what he holds. `pose({ mounted: (point, inside) => ({ R: grip }) })` is asked once he is seated, when it is known where
he is, and gives grips as `grips` does: `{ at, along, out, place, ease, firm }`. `firm: true` shuts every finger and the thumb hard round a thick grip, such as a sword's that he
swings. [Full Tilt](../examples/full-tilt/) is a joust done that way.

**Drawn as its rider is.** Under a figure drawn in a style of its own, the motorcycle is drawn in it too: in ink and hatching for the ink man, in watercolor for Paint Guy, in pen for the Accountant and the senators, and in cel, pencil or manga for a shonen figure, whichever is set with `setDrawing`. It has its own materials again when they get off.

## Modules

| Module | What is in it |
| --- | --- |
| `vehicles/motorcycles.js` | `createMotorcycle`, `MOTORCYCLES`, `ENGINE_SIZES`, `isMotorcycle` |
| `vehicles/motorcycles/` | `finish.js`: colors and materials; `paint.js`: paint schemes and the clock; `chain.js`; `handling.js`; `engine.js`, `cruiser.js`, `chopper.js`: the models |
| `people/rider.js`, `people/sitting.js` | Somebody in the saddle; what they share with the drummer |

To change a model, edit `scripts/motorcycles/` and run `python scripts/motorcycles/export.py [engine] [cruiser] [chopper]` with Blender's `bpy` installed.

## Credits

Both makes are made up. Lettering is drawn from the same typefaces as the [boats'](fishing.md#credits).
