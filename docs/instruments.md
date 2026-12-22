# Instruments

`madness-engine/instruments` holds musical instruments at real size (one world unit is one meter), made to be looked at
closely, customized, and worn and played by the [people](people.md).

## Claudecaster

An electric guitar with a synchronized tremolo, to the measurements of an early sixties Stratocaster.

```js
import * as GFX from 'madness-engine/gfx';
import { createClaudecaster } from 'madness-engine/instruments';
import { createHuman } from 'madness-engine/people';

const guitar = createClaudecaster(GFX, { color: 'sonic blue', pickups: 'HSS' });
const man = createHuman(GFX);
scene.add(man.group);

man.putOn(guitar);                       // on its strap, his hands on it
man.pose({ clip: 'play', time });        // every frame
guitar.setFinish('three-tone burst');    // changed at any time, worn or not
man.remove(guitar);                      // or man.remove('claudecaster')
```

On its own, `guitar.group` stands on its end strap button at the origin, neck up (+y), its front to +z.

### Measurements

| | |
|---|---:|
| Overall length | 985 mm |
| Body | 461 × 320 × 44.5 mm |
| Scale | 647.7 mm (25½ in), 21 frets in equal temperament |
| Nut | 42.0 mm (1.65 in) |
| Fingerboard radius | 184 mm (7¼ in) |
| Strings | .010 to .046 in, E standard |

The scale, nut, radius, pickup and string spacings are published figures. The outlines of the body, pickguard and headstock are
traced from square-on photographs, scaled by the frets; they are not from a factory drawing. Every number is in
`src/instruments/claudecaster/layout.js`, in millimeters.

The body is a single skin with its forearm bevel and belly cut, rounded over at the edge. The nut is slotted, the strings
break over the saddles and are wound on the tuners under a string tree, and the wound strings and the plain ones are
their own gauges.

### Choices

Each is an option of `createClaudecaster` and has a setter to change it later. A name that does not exist throws an
error listing those that do.

| Option | Setter | Choices |
|---|---|---|
| `color` | `setColor(name or '#rrggbb')` | `COLORS`: Claude terracotta (the default), and the classic custom colors, each in the finish it is known in; or any hex color |
| `finish`, `burst` | `setFinish(name, colors)` | `FINISHES`: solid, metallic, transparent (the wood through the color), natural, two-tone burst, three-tone burst. A burst takes its own colors, from the middle out |
| `bodyWood` | `setBodyWood` | `BODY_WOODS`: alder, swamp ash, mahogany, walnut, koa, maple, flame maple |
| `neckWood` | `setNeckWood` | `NECK_WOODS`: maple, flame maple, roasted maple, mahogany |
| `fretboard` | `setFretboard` | `FRETBOARDS`: rosewood, maple, roasted maple, pau ferro, ebony |
| `pickups` | `setPickups(layout or { neck, middle, bridge })` | `PICKUP_LAYOUTS`: SSS, HSS, HSH, SSH, HH, P90s, lipsticks, rails; or any of `PICKUPS` in any slot |
| `pickupColor`, `knobColor` | `setPickupColor`, `setKnobColor` | hex colors |
| `pickguard` | `setPickguard` | `PICKGUARDS` |
| `hardware` | `setHardware` | any of the engine's `METALS` |
| `arm` | `setArm(on)` | the tremolo arm in or out |
| `strap` | `setStrap` | a hex color |
| | `setControls({ volume, tone, tone2, selector })` | the knobs from 1 to 10, the five-way selector from 1 (bridge) to 5 (neck) |

The body's wood shows under a transparent, natural or burst finish. `guitar.info` reports it all, along with the `mass`
worked out from the volume of each wooden part and the density of its wood (3.07 kg in alder), the pickups the selector
has on, and each string's note, frequency and diameter.

### Worn and played

Every person in `madness-engine/people` wears it the same way: `createHuman` (either figure), `createRobot`,
`createShonen` (any figure) and `createZenithHero`, with `putOn(guitar)`, `remove(guitar)` and `instrument` (what is worn,
or null). (The human's `wear` takes one too; a shonen figure's `wear` is what clothes are on.)

- **It hangs on whoever wears it.** Each pose, it is laid against the belly of the skin or clothes as they are, so it sits
  as well over a jacket as over a bare chest or a robot's shell. It keeps its real size on someone tall or short, and rides
  up on the thighs of someone sitting.
- **The strap is pulled taut** over the left shoulder and round the back, between the two buttons, over whatever is worn.
- **The left hand frets chords.** The hand, wrist and fingers are solved so that each fingertip comes down on its string
  behind its fret, with the thumb on the back of the neck. The `play` clip goes round A minor, C, G and D.
- **The right hand strums** with a pick, across all six strings, down on the beats and up between them.
- **The hands leave it when a move needs them.** In `idle`, `walk`, `run`, `jump`, `leap`, `talk`, `yell` and `sit` they rest on
  the strings; in `play`, and the `headbang` dance, they play; in `wave` one hand stays; in the rest (attacks, stances, casting,
  other dances) the clip has both. A hand that holds something does not play. Crossfades ease the hands on and off.

`play` with no guitar worn is air guitar.

### Making another instrument

`putOn` takes anything with `kind: 'instrument'`, a `name`, a `group`, `info.strap`, and `sling`: what the player needs to know
about it, in its own frame (neck to +y, front to +z). `sling` has the strap buttons (`horn` and `end`, each `{ at, dir }`), the
`middle` of the body, its `outline` and `backAt(x, y)`, and `string(i, y)`, `fretted(i, fret)`, `neckBack(fret)` and `top` for
the hands. A `pick` (a mesh) is optional.

### Files

| File | What it is |
|---|---|
| `instruments/claudecaster.js` | `createClaudecaster`: the parts, materials, setters and `sling`. |
| `instruments/claudecaster/layout.js` | Every measurement. |
| `instruments/claudecaster/shape.js` | The modeling kit: outlines, beveled plates, lathes, swept grids. |
| `instruments/claudecaster/body.js`, `neck.js`, `hardware.js`, `pickups.js` | The parts. |
| `instruments/claudecaster/finish.js`, `tonewood.js` | Colors, bursts, celluloid, lettering; the woods' grain. |
| `people/sling.js`, `people/sling/` | Wearing and playing: where it hangs, the hands, the strap. |

The asset viewer lists it under **Instruments** with every choice, and each person there has it under **Guitar**.
