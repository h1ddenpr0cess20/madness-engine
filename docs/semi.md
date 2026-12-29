# The semi

`vehicles/semi` is a highway tractor and its trailer at real size: the Freightclauder Cascadence, a conventional with a raised-roof sleeper, modeled on the 2018-and-later Freightliner Cascadia. The make is made up, as the boats' motors are, and its lettering is yours to change. All of it is there: a fifteen-liter diesel, its cooling pack and transmission under a hood that tilts; a cab and sleeper behind doors that open; frame, axles, brakes, tanks and fifth wheel below; and a 53-foot dry van, refrigerated trailer or flatbed behind.

```js
import { createSemi } from 'madness-engine/vehicles';

const semi = await createSemi(GFX, { palette: 'terracotta', scheme: 'sweep', wheels: 'chrome', gear: { stacks: true }, trailer: { kind: 'reefer' } });
scene.add(semi.group);
semi.set({ colors: { body: '#0b5d5a' }, finish: 'metallic', trailer: { livery: 'bands' } });   // anything, at any time
semi.open({ hood: 1, left: 0.8 });
semi.lights({ low: true, turn: 'left' });
stage.run((dt) => semi.update(dt, { throttle, brake, steer, handbrake }));
```

It faces +z and stands on y = 0, with the middle of its drive axles at the origin. The trailer is in `semi.group` too, and swings on the fifth wheel.

## Its measurements

| | |
| --- | --- |
| Wheelbase | 5.80 m (228 in) |
| Bumper to the back of the cab | 4.80 m |
| Tractor's height | 4.0 m |
| Tires | 1.02 m tall (295/75R22.5) |
| Fifth wheel | 1.20 m up, 0.30 m ahead of the middle of the drive axles |
| Trailer | 16.15 m × 2.59 m × 4.11 m (53 ft × 102 in × 13 ft 6 in), kingpin 0.91 m (36 in) back |
| Tractor and trailer | 22 m |

## Its design

`createSemi(GFX, design)` and `semi.set(patch)` take the same things; `semi.design` gives them all back. A patch is checked whole before any of it is put on.

| | |
| --- | --- |
| `palette` | A set of colors (`SEMI_PALETTES`); a new one takes the place of any `colors` set before it. |
| `colors` | Any surface's color by name (`SEMI_SURFACES`, `TRAILER_SURFACES`), and `panel` and `stripe`, which the schemes use. `null` puts it back. |
| `scheme` | `plain`, `sweep`, `bands`, `two-tone`, `fade`, `flames`, `sunburst` |
| `finish` | `gloss`, `metallic`, `pearl`, `satin`, `matte` |
| `brightwork` | `chrome`, `satin`, `black`, `gold`, `copper` |
| `grille` | `chrome`, `black`, `mesh`, `billet` |
| `bumper` | `painted`, `chrome`, `black` |
| `wheels` | `polished`, `chrome`, `black`, `steel`, `aero` |
| `gear` | `fairings` (without them, open steps and bare tanks), `stacks`, `visor`, `bullbar`: true or false |
| `interior` | The upholstery (`SEMI_INTERIORS`) |
| `screens` | `digital` or `gauges`: both work |
| `bunk` | The upper bunk, `up` or `down` |
| `engine` | `hp`, `color` (`ENGINE_COLORS`) and the `name` on its cover |
| `name`, `line`, `number`, `make`, `plateText`, `face` | The lettering on its doors, sleeper, badge and plates, and the face it is in |
| `trailer` | `kind` (`van`, `reefer`, `flatbed`, `none`), `name`, `line`, `livery` (a scheme), `plateText`, `skirts`, `tail`, `load` (on a flatbed: `none`, `lumber`, `coils`) and `payload` (kg, in a box) |

A flatbed and the boxes are models of their own. The one it is built with is loaded with it; changed to the other, it arrives a moment later, and `semi.ready` resolves when it has.

Two things are settled when it is built. `cabin: false` or `drivetrain: false` leaves out what is inside the cab or under the hood, for trucks only ever seen going by: with everything it is some 750,000 triangles. `apart: true` keeps every part a mesh of its own.

## What it does

- `update(dt, { throttle, brake, steer, handbrake })` drives it: the throttle and brake are 0 to 1, and the brake backs it up once it is stopped; `steer` is 1 to the left. It goes by its horsepower and its weight, through twelve gears, and is governed at 75 mph. The trailer follows by its own axles, cuts corners, and jackknifes when it is backed carelessly.
- `state` has its position, heading, `bend` (how far it is out of line with its trailer), `rpm` and `gear`; `mph`, `gearName`, `mass` and `length` read as they are now. `place(x, z, heading, bend)` puts it somewhere.
- `open({ hood, left, right, gates })` opens the hood, the doors and the trailer's doors, 0 to 1.
- `lights({ park, low, high, fog, turn, cabin, beams })` works its lamps; `turn` is `'left'`, `'right'`, `'hazard'` or `null`. `beams: true` has the headlamps light the road. The brake and reversing lamps work by themselves. `wipers(on)` runs the wipers.
- `uncouple()` lets the trailer down on its legs and leaves it; `couple()` takes it again when the fifth wheel is under its kingpin, and says whether it did.
- `driver` and `passenger` say where each sits (`seat`, `floor`, `eyes`), in the group's space: `eyes` is where a driver's view goes.

## Who drives it

Every person in `madness-engine/people` can (not the small cast of `madness-classics/characters`):

```js
scene.add(semi.group, man.group, woman.group);   // in the same parent
man.sitAt(semi);                                 // in the driver's seat; the same as semi.seats.driver
woman.sitAt(semi.seats.passenger);
stage.run((dt, time) => {
  semi.update(dt, { throttle, brake, steer });
  man.pose({ clip: 'sit', time });               // after the truck, every frame
  woman.pose({ clip: 'sit', time });
});
man.getUp();                                     // out, and standing by the door
```

The seat slides and rises to suit whoever is in it. The driver's hands go hand over hand round the wheel as it turns, and the right foot goes from the throttle to the brake as they are pressed. `man.kit` is the seat somebody is in, or null; whoever takes a seat puts the last one out of it. A truck built with `cabin: false` has no `seats`.

**It matches their drawing.** With somebody in it who is drawn in a style of their own, the truck and its trailer are drawn in that style too: the ink man's pen, the Paint Guy's watercolor, the Accountant's and the senators' line, and a shonen figure's cel, pencil or manga, whichever `setDrawing` has it in. When the people in it are drawn differently, or one of them is not drawn at all (the human, the robot, the heroes and the players), it keeps its own look, as it does when it is empty. `semi.art` names the style, or is null. It can still be changed with `set` while it is drawn.

## Making it

The models are built in Blender by `scripts/semi`, one file for each: `body.py`, `engine.py`, `chassis.py`, `interior.py`, `wheels.py`, `trailer.py`. With Blender's Python (`pip install bpy numpy`):

```bash
python scripts/semi/export.py
```

writes the data the engine reads (`src/vehicles/semi/*.js`; do not edit it by hand),

```bash
python scripts/semi/export.py --blend work
```

saves the whole truck as `.blend` files, a collection for each model, and

```bash
python scripts/semi/preview.py truck.png body+interior+engine+chassis+"steer wheels"+"drive wheels"+trailer+"trailer wheels" hero hood=1
```

renders it as it is built.
