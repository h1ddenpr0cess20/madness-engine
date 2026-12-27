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

## Claudegear

A four-string electric bass after the Ibanez SR: a slim five-ply neck, two octaves of frets, and a small, deeply cut away body
carved thin toward its edges.

```js
import { createClaudegear } from 'madness-engine/instruments';

const bass = createClaudegear(GFX, { color: 'transparent teal', bodyWood: 'swamp ash', pickups: 'soapbars' });
woman.putOn(bass);
woman.pose({ clip: 'play', time });      // the line under the Claudecaster's chords
bass.setNeckWood('maple and walnut').setPickups({ bridge: 'music humbucker' });
```

| | |
|---|---:|
| Scale | 864 mm (34″), 24 frets |
| Nut | 38 mm |
| Neck, with its fingerboard | 19.5 mm deep at the 1st fret, 21.5 mm at the 12th |
| Fingerboard | 62 mm wide at its end, 305 mm radius |
| Strings | .045, .065, .085, .105; 19 mm apart at the bridge |
| Body | 328 × 468 × 38 mm |

The sizes are those published for the SR; the outlines of the body and headstock, and where the pickups and bridge sit, are traced
from one photograph scaled by its frets. All of it is in `src/instruments/claudegear/layout.js`, in millimeters.

| Option | Setter | Choices |
|---|---|---|
| `color`, `finish`, `burst` | `setColor`, `setFinish(name, colors)` | `BASS_COLORS`: brown mahogany (the default), transparent teal and others, and all of `COLORS`; or any hex color. The same `FINISHES` as the Claudecaster |
| `bodyWood` | `setBodyWood` | `BASS_BODY_WOODS`: okoume, mahogany, swamp ash, walnut, flame maple, bubinga, wenge |
| `neckWood` | `setNeckWood` | `BASS_NECK_WOODS`, the wide plies and the stripes: jatoba and walnut, maple and walnut, roasted maple and bubinga, wenge and maple, maple |
| `fretboard` | `setFretboard` | `BASS_FRETBOARDS`: rosewood, jatoba, wenge, ebony, maple, roasted maple, pau ferro |
| `pickups` | `setPickups(layout or { neck, bridge })` | `BASS_PICKUP_LAYOUTS`: soapbars, PJ, JJ, P, music, JM; or any of `BASS_PICKUPS` (soapbar, music humbucker, jazz single, split coil, none) in either slot |
| `pickupColor`, `knobColor` | `setPickupColor`, `setKnobColor` | hex colors; `knobColor` null for the hardware's metal |
| `hardware` | `setHardware` | black, or any of `METALS` |
| `strap` | `setStrap` | a hex color |
| | `setControls({ volume, balance, bass, mid, treble, eq, frequency })` | the knobs from 0 to 10; the preamp on or off; which mid it works on, 1 to 3 |

## Claudewig

A five-piece drum kit (kick, snare, two toms on the kick, a floor tom) with hi-hats, a crash and a ride, two pedals, stands, a
throne and a pair of sticks.

```js
import { createDrumKit } from 'madness-engine/instruments';

const kit = createDrumKit(GFX, { color: 'champagne sparkle', size: 'fusion' });
scene.add(kit.group, man.group);
man.sitAt(kit);                          // moved to its throne, a stick in each hand
man.pose({ clip: 'play', time });        // every frame
man.getUp();                             // back where he was
```

It stands on y = 0, its front to +z. `kit.pose({ clip: 'play', time })` works its pedals, cymbals and hi-hats with nobody at it.

| Option | Setter | Choices |
|---|---|---|
| `size` | `setSize` | `KIT_SIZES`, in inches: rock (22, 14, 12, 13, 16), fusion (20, 14, 10, 12, 14), power (24, 14, 13, 14, 18) |
| `color`, `finish` | `setColor`, `setFinish` | `DRUM_COLORS`, or any hex color; `DRUM_FINISHES`: lacquer, sparkle, pearl, stain, natural, burst |
| `shellWood` | `setShellWood` | `SHELL_WOODS`: maple, birch, mahogany, walnut, bubinga, flame maple |
| `snare` | `setSnare` | `matching` the rest, or one of `SNARE_METALS`: steel, brass, copper, black nickel |
| `heads`, `frontHead` | `setHeads`, `setFrontHead` | `HEADS`: coated, clear, ebony; `FRONT_HEADS` |
| `cymbals`, `sticks` | `setCymbals`, `setSticks` | `CYMBAL_FINISHES`, `STICKS` |
| `hardware` | `setHardware` | any of `METALS` |
| `seat` | `setSeat` | the throne's height in meters (set for whoever sits down) |

**Sitting at it.** Every person has `sitAt(kit)`, `getUp()` and `kit` (what is sat at, or null); they are how a [truck](semi.md#who-drives-it) is driven too. The throne is set to the length of
their legs, their feet go on the pedals and their fingers round the sticks. `play` plays four bars: eighths on the hi-hat, a bar on
the ride, and a fill round the drums into the crash, each stick on its drum when the note falls. One person has the seat at a time,
and plays one instrument at a time. The kit and the person need a common parent, such as the scene.

**Playing something else.** `createGroove` makes anything two hands and two feet can play, and `play` plays it if it is given one:

```js
import { createGroove } from 'madness-engine/instruments';

const groove = createGroove({
  round: 4,                                                     // beats, played over and over
  hits: [
    { limb: 'kick', on: 'kick', beat: 0 }, { limb: 'L', on: 'snare', beat: 1, force: 0.9 },
    { limb: 'R', on: 'hihat', beat: 0, force: 0.6 }, { limb: 'R', on: 'hihat', beat: 3.5, open: true },
  ],
});
man.pose({ clip: 'play', time: beat / 2, groove });             // `time` runs at two beats a second: any tempo is a matter of `time`
```

A hand (`L`, `R`) plays any drum or cymbal but the kick; the feet (`kick`, `hihat`) their own pedals. The hats open for a hit that is
`open`, and shut on the next thing they do. A limb with no hits waits. To change grooves
while he plays without his hands jumping, pass `leaving: { groove, mix }`, the one before and how far over (0 to 1) he is (and the `beat` he is at in it, if
it is not the same). `kit.pose` takes `groove` as well.

## Claudiophone

A stage vocal microphone after the Shure SM58, in the hand or on a stand.

```js
import { createMicrophone } from 'madness-engine/instruments';

const mic = createMicrophone(GFX);                          // loose, and wireless
woman.singAt(mic);                                          // in her hand
woman.pose({ clip: 'sing', time });                         // brought to her mouth

const stood = createMicrophone(GFX, { stand: 'boom' });     // on a stand, its cable down to the floor
scene.add(stood.group, man.group);
man.putOn(guitar).singAt(stood);                            // steps up to it, and it is set to his mouth
man.pose({ clip: 'sing', time });                           // sings, and plays the guitar
man.leaveMic();                                             // back where he was
```

It is 162 mm long and 51 mm across its ball; the wireless handle is 91 mm longer. On a stand it stands on y = 0, the middle of the ball
over the origin, for somebody behind it (at −z) who faces +z.

| Option | Setter | Choices |
|---|---|---|
| `stand` | `setStand` | `MICROPHONE_STANDS`: none, straight (a round cast base), boom (a tripod) |
| `height` | `setHeight` | the ball's, in meters (set for whoever steps up) |
| `color` | `setColor` | `MICROPHONE_COLORS`, or any hex color |
| `metal`, `standMetal` | `setMetal`, `setStandMetal` | black, or any of `METALS`: the grille and collar, the stand's tubes |
| `windscreen` | `setWindscreen` | a foam ball's color, or null |
| `wireless` | `setWireless` | true, false, or null: wireless loose, wired on a stand |

**Singing into it.** Every person has `singAt(mic, { hand })`, `leaveMic()` and `microphone` (what is sung into, or null). A loose one
is carried in the right hand (or `hand: 'L'`) and comes up to the mouth in `sing`, `talk` and `yell`. On a stand, the mouth is kept
to it however the body moves, and a free hand goes round the straight stand (a boom leaves both hands free); with a guitar or bass
on, both hands play. `sing` moves as `play` does
and plays what is worn, the mouth on the same beat. The kit's player has no microphone.

## Playing anything on a guitar or a bass

`createPart` writes a part for either, as `createGroove` does for the drums, and `play` plays it:

```js
import { createPart, createTune } from 'madness-engine/instruments';

const part = createPart({
  round: 4,                                                       // beats, played over and over
  notes: [
    { beat: 0, frets: [5, 7, 7, null, null, null], mute: true },  // a chord: each string's fret from the lowest, 0 open, null not played
    { beat: 1, frets: [0, 2, 2, 1, 0, 0], long: 1 },
    { beat: 2, string: 3, fret: 14, long: 1.5, shake: true },     // one note
    { beat: 3.5, string: 4, fret: 12, stroke: 'up' },
  ],
});
man.putOn(guitar).pose({ clip: 'play', time: beat / 2, part });   // `time` runs at two beats a second: any tempo is a matter of `time`

const low = createPart({ round: 4, strings: 4, notes: [{ beat: 0, string: 0, fret: 5 }, { beat: 1.5, string: 1, fret: 7 }] });
woman.putOn(bass).pose({ clip: 'play', time: beat / 2, part: low });
```

The hands are worked out from the notes. Chords are fingered as the books have them, with a barre when there are not fingers enough; a run is
played in the place on the neck that needs the least moving about, a finger to a fret. Each finger is on its fret as its note sounds, and
leaves early for a long way. The pick crosses the first string of each stroke on the beat, down on the beats and up between them (or by turns, for
anything quicker than eighths) unless `stroke` says. On a bass the first two fingers take turns. A single note with a `hold` (the frets of a
chord) is picked out of that chord, the hand staying on all of it. A chord no hand could hold is refused. The hands' places
are worked out when a part is first played, about a twentieth of a second for each different one: pose it once before it is wanted.

`createTune` is the same for a singer: `pose({ clip: 'sing', time, tune })`, `tune` made of `{ round, notes: [{ beat, long, sound }] }`,
each `sound` one of `SUNG_SOUNDS` (`ah`, `ee`, `oo`, `eh`, `oh`, `m`, `s`). Someone who sings and plays takes a `tune` and a `part` together.

## The band together

A guitar, a bass, a drum kit and a singer posed with the same `time` keep together: `play` and `sing` are eight seconds long, sixteen
beats, on the same four chords.

## Worn and played

Every person in `madness-engine/people` wears a Claudecaster or a Claudegear the same way: `createHuman` (either figure), `createRobot`,
`createShonen` (any figure), `createInkMan` and `createHero`, with `putOn(guitar)`, `remove(guitar)` and `instrument` (what is worn,
or null). (The human's `wear` takes one too; a shonen figure's `wear` is what clothes are on.)

A shonen figure has whatever he plays drawn as he is: the guitar and bass, the drum kit he sits at and the microphone with its
stand are in flat tones and ink in `cel`, sketched in `pencil`, and black, screened and white in `manga`. They have their own
materials again when he puts them down (`people/shonen/held.js`). The ink man's, the Accountant's, Senator Banhammer's and Senator Burnout's is drawn in pen
(`people/ink/held.js`), and Paint Guy's is painted (`people/drawn/watercolor.js`).

- **It hangs on whoever wears it.** Each pose, it is laid against the belly of the skin or clothes as they are, so it sits
  as well over a jacket as over a bare chest or a robot's shell. It keeps its real size on someone tall or short, and rides
  up on the thighs of someone sitting.
- **The strap is pulled taut** over the left shoulder and round the back, between the two buttons, over whatever is worn.
- **The left hand frets chords.** The hand, wrist and fingers are solved so that each fingertip comes down on its string
  behind its fret, with the thumb on the back of the neck. The `play` clip goes round A minor, C, G and D, or plays [whatever it is given](#playing-anything-on-a-guitar-or-a-bass).
- **The right hand strums** with a pick, across all six strings, down on the beats and up between them. On the bass it plucks instead: the thumb
  set down beside the low string, the first two fingers taking turns, while the left hand holds the root, its fifth and its octave.
- **The hands leave it when a move needs them.** In `idle`, `walk`, `run`, `jump`, `leap`, `talk`, `yell`, `sit` and `slouch` they rest on
  the strings; in `play`, `sing`, and the `headbang` dance, they play; in `wave` one hand stays; in the rest (attacks, stances, casting,
  other dances) the clip has both. A hand that holds something does not play. Crossfades ease the hands on and off.

`play` with no guitar worn is air guitar.

## Making another instrument

`putOn` takes anything with `kind: 'instrument'`, a `name`, a `group`, `info.strap`, and `sling`: what the player needs to know
about it, in its own frame (neck to +y, front to +z). `sling` has the strap buttons (`horn` and `end`, each `{ at, dir }`), the
`middle` of the body, its `outline` and `backAt(x, y)`, and `string(i, y)`, `fretted(i, fret)`, `neckBack(fret)` and `top` for
the hands; `strings`, how many it has, and `played`, `'strummed'` or `'fingers'`. A `pick` (a mesh) is optional.

## Files

| File | What it is |
|---|---|
| `instruments/claudecaster.js`, `claudegear.js`, `drumkit.js` | `createClaudecaster`, `createClaudegear`, `createDrumKit`: the parts, materials, setters, and what a player needs to know. |
| `instruments/<name>/layout.js` | Every measurement. |
| `instruments/claudecaster/`, `claudegear/` | `body.js`, `neck.js`, `hardware.js`, `pickups.js`: the parts; `finish.js`: colors and lettering. |
| `instruments/microphone.js`, `instruments/microphone/` | `createMicrophone`: `layout.js`, `parts.js` (it, its clip, stands and cable), `finish.js` (the weave, the name). |
| `instruments/drumkit/` | `shells.js`, `stands.js`: the parts; `finish.js`: wraps, heads, bronze; `groove.js`: what is played. |
| `instruments/part.js` | What is played on strings and sung: `createPart`, `createTune`, and the fingering. |
| `instruments/shape.js` | The modeling kit: outlines, beveled plates, lathes, swept grids. |
| `instruments/slab.js`, `fittings.js` | A guitar's body from its outline; screws and strap buttons. |
| `instruments/finish.js`, `tonewood.js` | Colors, bursts, celluloid; the woods' grain. |
| `people/music.js`, `people/drummer.js`, `people/singer.js` | Which instrument somebody has; sitting at the drums; singing. |
| `people/sling.js`, `people/sling/` | Wearing and playing: where it hangs, the hands, the strap. |

The asset viewer lists all of them under **Instruments** with every choice, and each person there has them under **Music**.
