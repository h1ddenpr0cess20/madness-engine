# People

> **Which to use.** For a new game, use the hero-based people: [`createHero`](#heroes), or the athletes built on the same body,
> [`createFootballPlayer`](#football-player), [`createHockeyPlayer`](#hockey-player), [`createFigureSkater`](#figure-skater),
> [`createReferee`](#referee), [`createSpaceman`](#spaceman) and [`createSoldier`](#soldier). They are the newer and better model. `createHuman`, which this
> page describes first, is the older one: use it only for what is built on it already, or when it is asked for.

`madness-engine/people` holds a real-size human, built to be dressed,
posed and animated, and to carry the weapons. He is his own model: none
of the cast's code is used to build him. He moves to the same clip
vocabulary the cast does, so a game drives him the way it drives them.

His anatomy is real: the MakeHuman project's base mesh, morph targets,
skeleton and skin weights (all CC0, public domain). `scripts/bake-human.mjs`
blends its young-male targets (three ancestries, equally) with an athletic
build, scales him to 1.76 m, re-poses him into our A-pose with MakeHuman's
own weights, maps its 163 bones onto our 64 (the lips get two more, weighted round the mouth), bakes ambient occlusion, and
writes `src/people/human/data/base.js`. At runtime the quads are smoothed
by Catmull–Clark subdivision (detail ≥ 0.8), the skin is painted onto its
UV layout from where each texel is on the body, and every garment is cut
by casting rays onto that body.

## Contents

- [The woman](#the-woman)
- [Scale and proportions](#scale-and-proportions)
- [The robot](#the-robot)
- [The shonen fighter](#the-shonen-fighter)
- [The ink man](#the-ink-man)
- [Paint Guy and the Accountant](#paint-guy-and-the-accountant)
- [Open Source Jesus](#open-source-jesus)
- [Senator Banhammer](#senator-banhammer)
- [Senator Burnout](#senator-burnout)
- [Horsejak](#horsejak)
- [Heroes](#heroes)
- [Football player](#football-player)
- [Hockey player](#hockey-player)
- [Figure skater](#figure-skater)
- [Referee](#referee)
- [Spaceman](#spaceman)
- [Soldier](#soldier)
- [Use](#use)
- [Dressing](#dressing)
- [The later wardrobe](#the-later-wardrobe)
- [Checking the wardrobe in Blender](#checking-the-wardrobe-in-blender)
- [Character creator](#character-creator)
- [Hair](#hair)
- [Arms clear of the body](#arms-clear-of-the-body)
- [The rig](#the-rig)
- [Moving](#moving)
- [Face](#face)
- [Hands](#hands)
- [Holding](#holding)
- [Playing an instrument](#playing-an-instrument)
- [Fighting](#fighting)
- [Files](#files)

## The woman

`createHuman(GFX, { sex: 'female' })` (or `features: { sex: 'female' }`)
makes a woman: MakeHuman's own young woman, baked by `scripts/bake-human.mjs
--female` into `src/people/human/data/female.js`. Her targets blend the
young-female of the same three ancestries, an average-to-toned build,
ideal proportions, a moderate bust, and a finer face (a narrower nose,
jaw and chin, fuller lips, an oval head, higher cheekbones), scaled to
1.65 m. She is the man's own mesh, vertex for vertex (MakeHuman's targets
only move its points), so the file keeps only where her points are and
her joints: her UVs, quads, bones and skin weights are his.

| Measure | Value |
|---|---:|
| Height | 1.65 m |
| Head height | 0.21 m |
| Shoulder width | 0.37 m |
| Inseam | 0.76 m |
| Shoulder to wrist | 0.56 m |
| Hand / foot length | 0.175 / 0.245 m |

`DIMENSIONS.female` (and `her.dimensions`) give these; `FIGURES` gives each
figure's joints, face and fingers.

Everything worn or grown is made on him, as it always is, and carried onto
her (`people/human/fit.js`): each point moves as the skin under it moves
from his body to hers, the skin it follows chosen by how near it is and how
alike its bone weights are (so a point on the left thigh follows the left
thigh), wider the further the point stands off the skin. Normals turn with
the move's gradient; the eyes go whole, to hers and at her size. Their
weights, UVs and the zones they say they cover are his, so coverage,
layering and skinning work as they do on him. Cloth on the trunk then hangs
as it does over a bust (`hang`): from the fullest of it nearly straight
down, across between the breasts, and only ever outward, so hems and layers
keep their thickness. Cloth folded into the crease under the bust comes out
to bridge it, and where the lifting stops (round the side of the bust,
under it) the cloth falls back to her in a slope rather than a fold; below
the bust, out past its side, it keeps to her ribs, where her arms pass. Her skeleton is his bones at her joints; the clips
read her legs' lengths off it, and a weapon is held at the same place in
her hand.

She starts in `DEFAULT_OUTFIT_FEMALE`: his outfit with a sports bra (`bra`,
cut from the chest, a band held close round her ribs and straps) under the
t-shirt. The bra is not hung but wrapped (`wrap`): kept clear of her skin,
then filled out between her breasts and under them as far as a 5 cm ball
rolled over her front cannot reach, as a stretched knit lies; past the
fullest of them it follows her round her sides. The bra and the tank are
cut along a smooth line through the skin's faces (`clip` in `skinShell`),
not along its edges, so their armholes, necklines and bands are clean. The bra is hers only, and a beard his: `wear('bra')`
on him and a beard for her are refused. Her wardrobe (`GARMENTS_FEMALE`, used
by `wear` on her; `garmentsFor(sex)` gives either) is his in the
women's cut (`WOMENS_CUT`, said in his measures, since it is cut on him and
carried onto her): a fitted t-shirt, a little shorter, its sleeves shorter
and close; slim jeans, close down the whole leg (over the socks' cuffs and
the briefs, which they hide); the bomber cropped to the waist and fitted,
not bloused. Her briefs lie flat in front. Her t-shirt and bomber hang off
her bust and come back in to her waist; the bomber never comes in faster
than the shirt under it, and hides the shirt nearly to its hem. `FEMALE_FEATURES` are her defaults:
long blonde hair, blue eyes, groomed brows, no beard. Her skin has no
shaved shadow, and her lips are a little rosier. The figure is fixed when
she is made; `customize({ sex })` refuses to change it.

## Scale and proportions

One world unit is one meter, the same as the weapons. He is a stylized,
game-ready adult man:

| Measure | Value |
|---|---:|
| Height | 1.76 m |
| Head height | 0.22 m (about 7.75 heads) |
| Shoulder width | 0.46 m |
| Chest / waist / hip (round) | 1.00 / 0.78 / 0.94 m |
| Inseam | 0.80 m |
| Shoulder to wrist | 0.62 m |
| Hand / foot length | 0.19 / 0.27 m |

He stands on y = 0, facing +z, his left toward +x, in a 12° A-pose (arms
out from the sides) for rigging; every clip brings the arms down to hang.

## The robot

`createRobot(GFX, options)` is a separate model: a humanoid machine (smooth shells, exposed actuators, black five-fingered hands) built from
machine components, with the man's joints, limbs and trunk as the shape guide
and his rig to move it, so it plays the same clips. His own skin is hidden. The
components are laid out in `people/robot-build.js`, from the rigid-part builder
in `people/robot-parts.js` (chamfered boxes, lathed shells and joints, each
bound whole to one bone).

Outside resin, inside metal. The shell and trim panels are resin in any color
(`RESIN_COLORS`, or any `#rrggbb`); the shell can instead be any of the engine's
metals (`METALS`, the dice and globes' list) or wood (`WOOD_SPECIES`, lacquered).
The frame inside (joints, actuators, rods) is a metal of its own.

Two builds (`ROBOT_BUILDS`, `createRobot(GFX, { build })` or `bot.setBuild(name)`, which keeps the finish):
`standard` is the slim, smooth frame (an egg-shaped torso, round shoulder caps, a plain oval head a little tilted on
the neck); `heavy` is the same machine built stouter and angular (a V-shaped torso, flat armored shoulders, a plain
wedge head set forward), with thicker limbs, bigger hands and feet, and armor plating (trim bands on every limb, hip plates, knee guards).

```js
const bot = createRobot(GFX);                  // white resin, black trim, a titanium frame: the defaults
bot.setShell('resin', { color: '#c8202a' });   // glossy red resin
bot.setShell('metal', { metal: 'chrome' });    // any METALS finish
bot.setShell('wood', { wood: 'walnut' });      // any WOOD_SPECIES
bot.setTrim('orange');
bot.setFrame('gold');
bot.setAccent('#39d0ff');
bot.setBuild('heavy');                         // a stouter, armored build
bot.setGear('football', { number: 12 });       // helmet, pads with the number in LEDs, cleats
bot.finish;                                    // what it is made of now
```

It holds together in any pose: each shoulder hangs on a strut that starts deep in the chest, so a shrug never parts it from the body, and
the toes are a part of their own, bending at the ball of the foot.

Its hands are whole: every finger is set in the palm by a bone of the hand that runs out to its knuckle, a plate of the shell covers the back, and every finger turns on a metal ball at each joint, so
a finger stays in one piece however it bends.

Gear (`ROBOT_GEAR`, `createRobot(GFX, { gear, number })` or `bot.setGear(name, { number })`, `bot.setNumber(n)`;
`null` takes it off) is built over the machine from the same rigid parts, in the robot's own finish, and kept through
`setBuild`. Under gear the chest's black panel and status light are left off.

- `football`: a helmet (a shell of the finish over the head, a stripe of the trim down the crown, a smoked visor, rubber
  edging and ear holes, and a facemask of the frame's metal: two bars on the standard build, a lineman's cage on the
  heavy), shoulder pads (a shell of the finish over the chest, rubber edged, a collar, a cap over each shoulder) with
  the robot's `number` (0 to 99) in LEDs set into them front and back, lit in its accent and following the pads round,
  and metal cleats under the feet.
- `referee`: a shirt striped in the shell and the trim (in a white shell with black trim, the referee's), with a black
  collar and hem and short striped sleeves over the shoulders, the actuators they would cover left off; black pants (the pelvis and thighs made of the trim); a
  ball cap of the shell piped in the trim; a whistle of the frame's metal on a lanyard; and a penalty flag tucked in the
  belt, in the accent (make it yellow).

```js
const lineman = createRobot(GFX, { build: 'heavy', gear: 'football', number: 99, color: '#b3202a', accent: '#ffffff' });
const ref = createRobot(GFX, { gear: 'referee', color: '#ececee', trim: '#121215', frame: 'silver', accent: '#ffd21f' });
```

## The shonen fighter

`createShonen(GFX, options)` creates a cel-shaded martial artist in an orange crossover gi with a navy
undershirt, tied sash and trousers gathered into boots. He stands about 1.78 m tall including his hair.
His 66-bone rig uses the human's bone names, so he can play all the human clips. The sleeves, sash ends
and trousers use skin weights to follow his movements. The engine does not simulate collisions between garments.

### Editing the fighter in Blender

With Blender installed as the Python module `bpy` (`pip install bpy`) and NumPy available, run the following from
the root of the repository. Use an empty working directory for the intermediate files.

```sh
python scripts/shonen/export.py work/shonen --from-asset
python scripts/shonen/pose.py work/shonen stance 0.35 0.6 --stance karate
python scripts/shonen/render.py work/shonen --file posed.blend --view hero
```

The first command reuses the sculpted hands, finger axes and skeleton in the existing game asset. It builds
`fighter.blend` with editable vertex groups, an armature modifier on each part, UVs, materials and facial shape
keys. It writes `fighter.npz` and `bones.json` for the pose script and regenerates `src/people/shonen/data.js`.
The pose script makes a static Blender study of the selected skeletal pose. The viewer also applies the animated
face keys and weapon grip solver.

Edit the Blender sources before regenerating. `model.py` builds the meshes and weights. `finish.py` fits the
arms to the sculpted hands. `portrait.py` defines the face, eyelids, ears and mouth. `mane.py` builds the layered
locks, cap and glints. `uniform.py` defines the jacket, sash, embroidery, trousers, wraps and footwear.
`export.py` packs the positions and indices at 16 bits, normals and weights at 8 bits and the face keys as
signed 16-bit displacements. Each key is stored only on the parts it changes.

#### The Grease Pencil sketch

`render.py --look pencil` draws him as a loose pencil sketch in Grease Pencil, on paper:

```sh
python scripts/shonen/render.py work/shonen --file posed.blend --look pencil
python scripts/shonen/render.py work/shonen --file posed.blend --look pencil --mono --save sketch.blend
```

Line Art finds his lines: the outer silhouette, and each form's contour, creases, material borders and
intersections. `pencil.py` then redraws every line by hand. It breaks lines at their corners and into short
strokes, draws each one in two to four offset, wavering passes that overshoot their ends, and gives each stroke
pressure that tapers off at the end. The shadows the key light casts, and the forms turned away from it, get short
parallel hatching strokes, found by casting rays from the camera. The deepest shadows are cross-hatched. His skin
is hatched lightly and in one direction only. The strokes carry a graphite grain, and the color is a wash with the
paper's grain showing through. `--mono` draws him in black and white: graphite lines and a gray wash set by each
color's lightness. `--seed` draws him differently.

The strokes are real Grease Pencil strokes, baked, on the layers `silhouette`, `hair`, `skin`, `cloth` and
`hatching` (which multiplies). `--save` writes the scene with the drawing in it, ready to redraw by hand.
`python scripts/shonen/pencil.py work/shonen [--mono]` only builds the drawing and saves `pencil.blend`.
Rendering without a display needs an EGL library (Mesa's, with `EGL_PLATFORM=surfaceless`).

To redo the underlying sculpt and the hand rig, run the original high-resolution stages in order with the
same working directory. `sculpt.py` creates the figure, `features.py` adds the initial face and hair, `sew.py`
and `trim.py` fit the pattern study, and `rig.py` generates the skeleton and bone heat weights. Then run
`export.py` without `--from-asset` to take the hands and skeleton from that new sculpt. The final game meshes
for the face, hair and uniform are authored in the last stage.

### Posing and appearance

`SHONEN_PALETTE` defines the linear colors and shadow tints for the cel shader. Each fighter owns its materials.
Use `setLook` to change individual colors in sRGB. The roots and highlights follow the hair color.
The two eyes share an iris map, leaving the pupils and whites unchanged when the iris changes.

```js
import { createShonen } from 'madness-engine/people';

const hero = createShonen(GFX);
scene.add(hero.group);
hero.setLook({ hair: '#862733', iris: '#11cccc', gi: '#fbecc6', pants: '#fbecc6', belt: '#196c81', emblem: '#571324' });
hero.setStyle({ stance: 'karate', attack: 'jab' });
// every frame, the human's states:
hero.pose({ clip: 'stance', t, time });
hero.pose({ clip: 'attack', t, time, from: { clip: 'stance', t, time }, mix });   // crossfade
```

- `pose(state)` takes the human's states (`clip`, `t`, `time`; `from` and `mix` to crossfade from another state;
  `stance` and `attack` to override the style for this state).
- For a pose no clip has, give the state `posed(skeleton)`: it is called after the clip and turns any bones it likes, and what it returns
  (`{ L, R }`, each a `SHONEN_HANDS` key or a shape of the same kind) is how the hands are held. His arms are left where it puts them.
  `keys: { blink, speak, focus }`, 0 to 1, sets his face over the expression (`blink: 0.4` is half asleep).
- `freeze()` keeps the pose as it is shown, to crossfade from with `pose({ ...state, from: 'frozen', mix })`, so a move that
  cuts in on another never snaps (as the human's does). `point(bone, p)` says where a point of a bone is as he is posed.
- `setStyle({ stance, attack, dance, bow, hands })`: his fighting style for the clips (`STANCES`, `MOVES`, `DANCES`,
  `BOWS`), and `hands` (a `SHONEN_HANDS` key: `relaxed`, `fist`, `open`, `flat` or `smoke`, two fingers held out for a cigarette) to hold his hands so whatever the
  clip. By default they make fists in a stance or an attack, lie flat kneeling (in `seiza` and the `zarei` bow) and
  hang relaxed otherwise. Each finger curls about its own axis (`people/shonen/hands.js`).
- `setLook(patch)` sets his colors, `eyes`, the shape of his eyes (`SHONEN_EYES`): `bright` (the
  default: broad, arched and open), `sharp` (long, narrow and heavy-lidded, winged), `calm` (half-lidded, drooping
  outward), `round` (big and wide open, lashes ticked under it), `fierce` (tilted up hard, winged), `bold` (a
  thick flat line with lashes standing off it) or `doe` (big and soft, a lifted wing with long lashes swept off the
  outer corner, the heroine's default). Both [Angsts](#angst-male-and-female-noir) have their own set,
  starting with `cold`. The list for the current figure is `hero.eyes`. Each shape has its own opening, eyeball, lash lines, lid crease and
  blink (`EYE_STYLES` in `portrait.py`), and only the chosen shape is drawn and posed. Read the current colors and
  eye shape from `hero.look`, or supply `{ look }` when creating the fighter. The colors, and everything else that can
  be changed of him, are under [designing a figure](#designing-a-figure).
- `expression` in `setStyle` or a pose state accepts `auto`, `smirk`, `focused`, `shout` or `closed`. Automatic
  expressions follow the clip. Speech uses a timed mouth cycle, and the face keys blend during crossfades.
- `setInk(v)` scales his ink lines (0 hides them); `createShonen(GFX, { outline })` sets it at the start.
- `setDrawing(mode, { pixelRatio })` changes how he is drawn (`SHONEN_DRAWINGS`): `cel` (the default), `pencil` or
  `pencil-mono` ([drawn in pencil](#drawn-in-pencil), below), `manga` ([Model XX](#model-xx-manga)) or `noir`
  ([Angst, male and female](#angst-male-and-female-noir)). `hero.drawing` reads it, and
  `createShonen(GFX, { drawing })` sets it at the start.
- `hold(thing, { hand })` puts a weapon in his hand (`'R'`, the default, or `'L'`): anything `weapons/` builds (its
  `gripBounds` say where its grip is; anything without them throws). It is added to his `group`. His fist closes round the grip
  as it is, each finger curled until it meets it and the thumb laid over them (`people/shonen/grip.js`), and the
  weapon is carried by the hand from then on. `release(hand)` lets it go (both hands with no argument), `held(hand)`
  says what he holds.
- `group`, `skeleton` and `parts` (each `{ name, mesh, line }`) are there to place, read or recolor him.

His arms are kept out of his body, his gi, its collar, the sash and his trousers in every clip, as the human's are
([arms clear of the body](#arms-clear-of-the-body)): measured off his own rest meshes, down to each finger (his
curled fingers reach past his palm), up to the root of his neck (an arm crossing his chest meets the gi's high
collar) and down each shin as well as each thigh (his trousers bag out below the knee, where a hand is laid on the
floor in the kneeling bow). An arm the turn at the shoulder cannot clear, and would leave further in, is left where
the clip has it. Kneeling, his hands are not turned away but laid on what they rest on (below), on his thighs where
his own trousers stand over them as he sits (measured once, posing him so).

A weapon made for two hands (a greatsword, a staff, the giant Madness sword) takes his other hand too, as the human
does: in a stance made for both (`kendo`, `hasso`, `jodan`, `batter`) and in an attack, from its start to its end,
the other fist closes on the grip below the first, the arm reaching there by its own two bones, and in a stance the
grip is drawn to the middle of his chest with the blade turned straight ahead. In any other stance it stays in one
hand. A weapon held in his left hand frees his right, and one for two hands frees the other.

```js
import { createMadnessGiantSword } from 'madness-engine/weapons';

const sword = createMadnessGiantSword(GFX);
hero.hold(sword);                    // in his group, placed by his hand from now on
hero.setStyle({ stance: 'kendo', attack: 'slash' });
```

### Designing a figure

All the figures (the fighter, [the heroine](#the-heroine), [Model XX](#model-xx-manga), and [Angst, male and
female](#angst-male-and-female-noir)) are customized the same way, live, with no trip through Blender:

```js
import { createShonen, SHONEN_BUILDS, SHONEN_OUTFITS } from 'madness-engine/people';
import * as HEROINE from 'madness-engine/people/shonen/heroine.js';

const hero = createShonen(GFX, { hairstyles: { ponytail: HEROINE } });
hero.setLook({ ...SHONEN_OUTFITS.jade, hair: '#e8c860', irisR: '#d03050', hairstyle: 'ponytail' });
hero.setFace({ shape: 'square', nose: 'aquiline', eyeSize: 0.4 });
hero.setShape({ ...SHONEN_BUILDS.athletic, height: 1.05 });
hero.setWear({ crest: false });

const saved = JSON.stringify(hero.design);                          // only what was changed
const twin = createShonen(GFX, { hairstyles: { ponytail: HEROINE }, design: JSON.parse(saved) });
```

`hero.design` is all that has been changed, as plain data: `{ look, shape, face, wear, gear, piercings, tattoos, tones, ink }`.
`customize(design)` puts any part of one on and leaves the rest. `resetDesign()` takes all of it off. Each group has a
setter of its own (below), and in any of them `null` puts a value back to the figure's own. A name the figure has not
got (an eye shape, a hairstyle, a piece) throws, and nothing of that design is put on. Numbers are kept within their range.

**Colors** (`setLook`, sRGB):

- `skin`, `hair`, `iris`, `gi`, `pants`, `belt`, `wraps` (wristbands), `midnight` (base layer), `gold` (trim),
  `emblem` (chest and back crests), `ring` (the crest's pale ring), `soles`, `brows`, `pins` (Model XX's hairpins) and
  `line` (the cel's ink line).
- These follow another until they are set: `roots` and `highlights` (the hair), `irisR` (his right eye; `iris`),
  `boots` and `piping` (the base layer), `seams` (the gi) and `beads` (the jewelry).
- `jewelry` is the piercings' metal and `beads` a captive ring's bead. `tattoo` is the tattoos' ink and `tattooColor` what they are filled with.
- A pale dye softens the shadow of a surface made black, so blond hair does not have black shadows.
- `SHONEN_OUTFITS` has whole sets for the clothes: `crimson`, `frost`, `jade`, `violet`, `shadow`, `ivory`, and `own`.

**Uniform** (`setLook({ uniform })`, `SHONEN_UNIFORMS`): `gi`, the training gi; or `tracksuit`, a zipped jacket with a
standing collar and the crest, and straight trousers over the shoes. The track suit is cut to the figure the first time
it is put on, from its own measurements (`people/shonen/tracksuit.js`), so it needs no model of its own; it moves, takes
a build and is drawn in every style as the gi is. It wears the same colors: `gi` is the jacket, `pants` the trousers,
`belt` the collar, hem and cuffs, `ring` the stripes, `gold` the zip and `boots` the shoes.

Three more are for a stage, cut the same way, all with a studded `belt`: `tee`, a printed T-shirt (`gi`, its print `ring` and `emblem`) and slim
jeans (`pants`) rolled at the ankle; `biker`, an open leather jacket (`gi`) with wide lapels and zips (`gold`) over a shirt (`midnight`); and `skirt`, a shirt
(`midnight`) with a star (`emblem`) and a pleated skirt (`gi`) over leggings (`pants`).

`street` is plain clothes, cut the same way: a T-shirt with nothing on it (`gi`) and straight jeans (`pants`), with bare arms and neck.

**Shoes** (`setLook({ shoes })`, `SHONEN_SHOES`): `own`, or `skate`, low skate shoes with a pale sole and laces (`people/shonen/shoes.js`), under any
of the trousers.

**Gear** (`customize({ gear: { name: true } })`, `SHONEN_GEAR`; `hero.gear` reads what is on): `cap`, `glasses`, `vest`, `whistle`
and `cigarette`, which is `true` or `'lips'` between the lips, `'R'` or `'L'` in that hand, or `false`. A hand that takes up a weapon
gives it back to the lips until the weapon is put down.

**Piercings** (`setPiercings({ place: type })`, `SHONEN_PIERCINGS`; `hero.piercings` reads them): none but what the figure comes with, until they are
put in. `L` is the figure's left and `R` its right. A value is a type, or `{ type, size }` with `size` from 0.5 to 2.5; `true` is the usual one there,
`false` none, and `null` the figure's own. The jewelry is fitted to the brow, nose, lips and ears as they were modeled, and follows the face sliders.

| Places | What can be worn there |
| --- | --- |
| `browL`, `browR` | `barbell`, `curved`, `captive`, `hoop`, `horseshoe`, `clicker`, `spike` |
| `bridge` | `barbell`, `curved`, `spike` |
| `nostrilL`, `nostrilR` | `hoop`, `captive`, `horseshoe`, `stud`, `gem`, `spike` |
| `septum` | `horseshoe`, `captive`, `hoop`, `clicker`, `barbell`, `spike` |
| `labret` (under the lip), `lipL`, `lipR` | `stud`, `gem`, `spike`, `captive`, `hoop`, `horseshoe`, `barbell` |
| `medusa` (over the lip), `monroeL`, `monroeR`, `cheekL`, `cheekR` | `stud`, `gem`, `spike` |
| `lobeL`, `lobeR` | `captive`, `hoop`, `horseshoe`, `clicker`, `stud`, `gem`, `spike`, `barbell`, `plug`, `tunnel`, `cross`, `drop` |
| `lobe2L`, `lobe2R` | The same, without `plug` and `tunnel` |
| `lobe3L`, `lobe3R`, `helixL`, `helixR`, `helix2L`, `helix2R` | `captive`, `hoop`, `horseshoe`, `clicker`, `stud`, `gem`, `spike`, `barbell` |
| `industrialL`, `industrialR` | `barbell`, `spike` |
| `tragusL`, `tragusR`, `conchL`, `conchR` | `stud`, `gem`, `spike`, `barbell` |

`captive` is a captive bead ring, `horseshoe` a circular barbell and `clicker` a hinged ring set with beads.

**Tattoos** (`setTattoos({ place: drawing })`, `SHONEN_TATTOOS`; `hero.tattoos` reads them): none, until they are put on. A value is what it is of, or
`{ of, size, turn, text }` with `size` from 0.4 to 2 and `turn` in degrees; `false` takes it off. They are cut to the skin's own
triangles, so they bend with it, and clothes cover them.

| Places | What it can be of |
| --- | --- |
| `sleeveL`, `sleeveR` | `patchwork`, `blackwork`, `roses` |
| `upperL`, `forearmL`, `innerL`, `handL`, `neckL` and their `R`; `throat`, `nape` | `heart`, `dagger`, `rose`, `skull`, `snake`, `swallow`, `spider`, `web`, `star`, `bolt`, `flame`, `moon`, `moth`, `anchor`, `cross`, `eye`, `text` |
| `bandL`, `wristL` and their `R` | `bands`, `barbed`, `tribal`, `thorns` |
| `knucklesL`, `knucklesR` | `text` (a letter to a finger), `cross`, `star`, `heart`, `bolt` |
| `cheekL`, `templeL` and their `R` | `tear`, `cross`, `star`, `heart`, `bolt`, `moon`, `text`; on a cheek `spider` and `dagger` too |

```js
him.setPiercings({ lipL: 'captive', septum: 'horseshoe', lobeL: { type: 'tunnel', size: 1.4 }, industrialR: true });
him.setTattoos({ sleeveL: 'patchwork', neckR: 'swallow', knucklesL: { text: 'LOUD' }, forearmR: { text: 'Madness' } });
him.setLook({ jewelry: '#d8b060', beads: '#a01818', tattooColor: '#2f6f8f' });
```

Read `hero.choices` for the current figure's `hair`, `face`, `builds`, `uniforms`, `outfits` (color sets) and `shoes`.
The fighter, heroine and Model XX have the options below. [Angst](#angst-male-and-female-noir) has a separate set.

**Hair** (`setLook({ hairstyle })`) can be `own`, a cut from `SHONEN_HAIRSTYLES` (`buzz`,
`undercut`, `mohawk`, `windswept`, `bob`, `long`, `twintails`, `braid`, `topknot`, `afro`, `curly`, `spiky`, `flattop`,
`pompadour`, `slickback`, `curtains`, `sidepart`, `mullet`, `ponytail`, `cornrows` and `dreads`) or another figure's,
given by name in `createShonen`'s `hairstyles` or later with `addHairstyle(name, figure)`. It is grown on this figure's
head, fitted by the cap under it, in this figure's hair color. The haircuts are laid out lock by lock in
`people/shonen/hairstyles.js`, with no model to load. `hero.hairstyles` lists them all. `setShape({ hair })` makes any
of them fuller or closer.

**Face** (`setFace`):

| Key | Choices |
| --- | --- |
| `shape` (`SHONEN_FACES`) | `own`, `oval`, `round`, `square`, `heart`, `long`, `diamond`, `chiseled` |
| `nose` (`SHONEN_NOSES`) | `own`, `button`, `dot`, `snub`, `straight`, `pointed`, `broad`, `aquiline` |
| `ears` (`SHONEN_EARS`) | `own`, `pointed` |
| sliders, -1 to 1 (`SHONEN_FACE`) | `faceWidth`, `cheeks`, `jaw`, `chinWidth`, `chinLength`, `noseWidth`, `noseLength`, `noseSize`, `noseBridge`, `noseTilt`, `eyeSize`, `eyeSpacing`, `eyeTilt`, `browHeight`, `mouthWidth` |

The sliders are added to the styles', so a `straight` nose can be made shorter. Each nose has its own profile and its
own lines (a bridge, nostrils, a wedge), drawn on the skin, as from the front a drawn nose is mostly its lines. The
whole head is bent as one (`people/shonen/face.js`), so the eyes, lashes, mouth and scars stay on the skin, and he
still blinks and speaks. The eyes' own shape is `setLook({ eyes })`.

**Proportions** (`setShape`), each a share of the figure's own, in the ranges of `SHONEN_SHAPE`: `height`, `head`,
`neck` (its length), `shoulders`, `chest`, `waist`, `hips`, `arms`, `legs`, `legLength`, `hands` and `hair`. `SHONEN_BUILDS` has whole
builds: `lean`, `athletic`, `powerhouse`, `tall`, `young`, and `own`. The clothes, joints, fingers and grip are refitted
with the body, his feet stay on the ground, and his arms are kept clear of the body he then has. This costs around a
tenth of a second, so set it when he is designed, not every frame.

The necks in the baked data are short and upright, so every figure's is lengthened, slimmed and leaned a little forward
when it is made (`NECK` in `people/shonen/customize.js`); `neck` is a share of that.

**Pieces** (`setWear({ piece: false })`): `stripes` (the track suit's), `crest`, `shoulders` (the gi's shoulder rolls), `seams`, `wristbands`, `tails`
(the sash's), `bootTrim`, `highlights`, `cheekLines`, `clothFolds` and `jeanSeams` (the plain clothes'), `laces`, and where
the figure has them `hairTie`, `pins` and `stitches`.
`hero.pieces` lists those he has.

**Manga tones** (`setTones`): colors do not show in manga, so there a surface is filled `black`, `dark` or `tone` (a
heavy or a light halftone) or `white` (`SHONEN_TONES`): `setTones({ hair: 'white', gi: 'dark' })`. The keys are the
colors' names. The crest, seams and trim turn black or white to show against what they are on.

### Drawn in pencil

`setDrawing('pencil')` draws him live as the Blender renders' pencil sketch is drawn (`people/shonen/pencil.js`), in
the game and the asset viewer alike. `setDrawing('pencil-mono')` draws the same sketch in black and white, each color
as the gray a pencil gives it by its lightness:

- Each surface is a wash of its own color on warm paper. It splits loosely into two tones where it turns from the
  light, with the paper's tooth showing through. A recolor with `setLook` shows in the sketch too.
- Where a surface turns away from the light it is hatched in short parallel strokes. Each stroke has its own
  length and weight and tapers at its ends, and the strokes thin out toward the light. The deepest shadow is
  cross-hatched. His skin is hatched lightly, one way only.
- His ink shell is drawn twice in graphite, heavier than the cel's ink, each pass wavering a little off the other
  and broken by the grain. Inside the outline, a line a couple of pixels wide follows wherever a form turns from the
  eye: an arm before his body, a fold of the gi.
- Six times a second the whole drawing is redrawn a little differently, so it boils as a hand-drawn film does.
- The light comes from the drawer's side, high on the left, however he is turned, as a drawing's does.
- The paper is the screen's, as in a film drawn frame by frame. In a game whose view goes about, that reads as a film of grain
  stuck to the glass: `createShonen(GFX, { drawing: 'pencil', anchored: true })` lays the grain and the hatching on him instead,
  and `createSketch(GFX, { anchored: true })` on a whole scene. A shader of the game's own can do the same with `PAGE_GLSL`
  (`PAGE_WGSL`) from `madness-engine/sketch`.
- What he holds is sketched with him, in its own colors, and gets its own materials back when he puts it down or
  returns to cel.

Pass the renderer's `getPixelRatio()` as `pixelRatio`, so the strokes and the grain are the same size on every
screen. The shaders are written for both backends, GLSL for WebGL 2 and WGSL for WebGPU.

```js
import { createShonen, SHONEN_DRAWINGS } from 'madness-engine/people';

const hero = createShonen(GFX, { drawing: 'pencil' });
hero.setDrawing('pencil-mono', { pixelRatio: renderer.getPixelRatio() });
```

The asset viewer lists him under **People** as **Shonen fighter (anime, training gi)**, with the drawing, attack,
stance, dance, bow, hand pose, weapon, expression and ink controls, and his whole design: face, hair, body, clothes,
colors and manga tones, a random one (**Surprise me**), and **Copy design** and **Paste a design** as JSON. **Drawing** chooses **Cel
(inked)**, **Pencil sketch** or **Pencil, black and white**, and hangs a sheet of paper round the stage while he is
drawn in pencil. `render.py --eyes` renders any eye shape
in Blender.
A weapon for two hands puts him in `kendo` from his fists' stance, and its attacks in place of the unarmed ones.

### Any other model in these drawings

The same drawings work on any other model: a hero, an athlete, a vehicle, a boat, a weapon, a prop, an animal.
`createDrawing` (`madness-engine/drawings`) gives each of its surfaces what the fighter gives what he holds: its
color, its map, its vertex colors and what is clear or cut out of it are kept, and every part thick enough for one
gets an ink line round it, heavier on something bigger than a figure (up to twelve times). Nothing changes until a
drawing is chosen, and `setDrawing(null)` gives the model its own materials back.

```js
import { createDrawing, DRAWINGS } from 'madness-engine/drawings';

const look = createDrawing(GFX, { drawing: 'manga' }).draw([car.group, driver.group]);
// each frame, after posing: drawn for the frame, the lines boiling and following what moved
look.render(time, () => stage.render());
look.setDrawing('pencil', { pixelRatio: renderer.getPixelRatio() });
look.setInk(0.5); // 0 for no lines
```

The drawing's materials and lines are on the model only while `render` draws the frame. Between frames every mesh
has its own material again, so whatever changes a model through its meshes' materials (a hero's skin tone or eye
color from `customize`, a car's paint) changes the model itself, and the next frame draws it so. (`update(time)`
puts the drawing on and leaves it there, and `lift()` takes it off, for a game that renders some other way.)

What is drawn by a shader of its own (a sky, a figure that is drawn already) and what is instanced (leaves, a
motorcycle's chain) keep their own look. In manga, a surface is black, screened or white by how light its color is,
so a dark model on the black page reads mostly by its white lines: the white page suits it better. In the asset
viewer they are art styles (**View** > **Art style**), beside the screen print, the engraving and the colored pencils:
**Anime cel (inked)**, **Anime pencil sketch**, **Anime pencil, black and white**, **Manga** (on a black page or a
white one) and **Anime noir, low light**. Every model is drawn in the one chosen, the shonen figures too, and the style
stays as one model gives way to the next.

### The heroine

His female counterpart is built by the same pipeline from his design, and drawn, posed and dressed by the same
`createShonen`, given her data as its `figure`:

```js
import { createShonen } from 'madness-engine/people';
import * as HEROINE from 'madness-engine/people/shonen/heroine.js';

const heroine = createShonen(GFX, { figure: HEROINE });
heroine.setStyle({ stance: 'boxing', attack: 'cross' });
```

She stands about 1.62 m with her hair, has his 66 bones by name at her own joints, and plays every clip, stance,
move, dance and bow he does, and holds what he holds. She has her own face (a narrower jaw and a smaller chin, fine
arched brows), the `doe` eyes by default (any of his shapes can be set with `setLook({ eyes })`; `heroine.eyes`
lists them, hers first), a bust under the gi, and her hair combed back to a high ponytail tied with a band, a fringe
swept across the brow from a side part, and long locks framing her face. The tail turns with her head where it is
tied and with her chest at its tip. Her colors are his to start, changed as his are.

`scripts/shonen/heroine.py` draws her: `configure` sets the face, eyes and bust in the modules she shares with him,
`tresses` builds her hair, and `retarget` then moves her rest skeleton and every vertex, normal and face key to her
proportions together, bone by bone through the skin weights (her scale, 0.94 of his, and each bone's own scale about
its joint: narrower shoulders and waist, wider hips, slimmer arms, smaller hands and feet, a head a little large for
her height). Build her, and study her in Blender, as him:

```sh
python scripts/shonen/export.py work/heroine --figure heroine
python scripts/shonen/pose.py work/heroine attack 0.4 1 --attack punch
python scripts/shonen/render.py work/heroine --file posed.blend --view hero --eyes doe
```

The first command writes `src/people/shonen/heroine.js`. The asset viewer lists her under **People** as **Shonen
heroine (anime, training gi)**, with his controls.

### Model XX (manga)

A third figure, separate from both, made to be drawn as a black-and-white manga panel, in Blender and live: shaggy black hair
over a pale face, hollow eyes turned up under their lids, stitches down one cheek, a slight build, and black clothes
with a white sash and wraps. `scripts/shonen/model_xx.py` designs him (his face, the `sunken` eyes, his hair and
proportions). In the engine he is `createShonen` given his data, and plays everything the fighter does:

```js
import { createShonen } from 'madness-engine/people';
import * as MODEL_XX from 'madness-engine/people/shonen/model_xx.js';

const xx = createShonen(GFX, { figure: MODEL_XX });                          // drawn as manga unless `drawing` says
xx.setDrawing('manga', { pixelRatio: renderer.getPixelRatio() });
```

`setDrawing('manga')` (`people/shonen/manga.js`) draws any of the figures so: the dark surfaces solid black with
broken white lines toward the light, the skin a halftone screen fixed to the page, the shadows feathered, the sash,
wraps and trim white, and what he holds black, toned or white by its lightness. It is drawn for a black page or a white
one: the scene's background is the page. `setLook` colors do not show in it (`setTones` says which surfaces
are black, toned or white instead: [designing a figure](#designing-a-figure)), and it has no loose hairs or cast
shadows, which only the Blender drawing has. The asset viewer lists him under **People** as **Model XX (manga, black
gi)**, and offers **Manga, black page** and **Manga, white page** under **Drawing** for all of them.

To rebuild him and ink him in Blender:

```sh
python scripts/shonen/export.py work/model-xx --figure model_xx
python scripts/shonen/pose.py work/model-xx idle 0 0.4 --figure model_xx
python scripts/shonen/render.py work/model-xx --file posed.blend --look manga --eyes sunken --view upturned --save panel.blend
```

`--look manga` (`manga.py`) fills everything dark with solid black, on a black page (`--page white` for a white one),
and the skin with a halftone screen. The rest is Grease Pencil strokes, on a layer each: `feathering`, the shadows in
strokes that close to black and are drawn out to points toward the light; `ink`, the black lines round what is pale;
`scratches`, broken white lines where a dark form's edge catches the light; and `strays`, loose hairs. `--save` keeps
them in the scene to redraw by hand. `--seed` inks him differently. The strokes are laid for the view they are drawn
from, so draw each view anew.

The first command writes `src/people/shonen/model_xx.js` and, in the work directory, his rigged `fighter.blend`.

### Angst, male and female (noir)

Two figures in a darker hand than the fighter's, for low light: narrow cold eyes under straight brows, shaggy black hair, a black
T-shirt, jeans and skate shoes, and a barbell through the left eyebrow. The male Angst has a cigarette between his lips as well. The
female Angst is his female counterpart: finer brows, longer lashes and a smaller chin, a bust and a waist, the shirt cut closer, and
her black hair in layers down to her collarbones. In the engine each is `createShonen` given the figure's data. They play
everything the fighter does, and all of them can be changed as [his design](#designing-a-figure) can:

```js
import { createShonen } from 'madness-engine/people';
import * as ANGST_MALE from 'madness-engine/people/shonen/angst_male.js';
import * as ANGST_FEMALE from 'madness-engine/people/shonen/angst_female.js';

const him = createShonen(GFX, { figure: ANGST_MALE });                          // drawn in noir unless `drawing` says
him.customize({
  look: { ...him.choices.outfits.petrol, uniform: 'bomber', shoes: 'highTops', hairstyle: 'splitFringe', eyes: 'guarded' },
  face: { shape: 'lean', nose: 'fine' },
  gear: { cigarette: 'R' },
});

const her = createShonen(GFX, { figure: ANGST_FEMALE, hairstyles: { messy: ANGST_MALE } });
her.setLook({ hair: '#e8c860' });                                            // blond; `null` is her own black again
```

Both figures start with the traced `cold` eyes. `guarded`, `weary`, `intent` and `steady` change the corners,
lids and lashes around the same size iris. The haircuts `splitFringe`, `sideSwept`, `choppy`, `grownOut` and
`looseLayers` move individual locks of the figure's own hair, keeping its cap, ridges and glints. Long ends
rest on the shoulders as the head turns. The viewer also lets each wear the other's cut.

The jaw can be `own`, `tapered`, `angular`, `lean` or `softJaw`. The nose can be `own`, `fine`, `highBridge`,
`lowBridge` or `blunt`. The face sliders have a smaller range here and the original ink stays on the nose.
Older designs that named fighter features load with the closest Angst styles or the figure's own.

Their clothes are `street` (the original tee), `layered`, `henley`, `hoodie`, `bomber` and `overshirt`, with `skate` or
`highTops` shoes. The jeans come down onto the shoes and bend with them at the ankle, over ribbed socks. The fighter's clothes
are cut round another build and are not worn here: a design that names one loads with the nearest of these. Set `wraps` for the
socks and `piping` for their stripes and the shoe stitching. The color sets are `own`, `charcoal`, `oxblood`, `petrol`, `fatigue` and `ash`.
Use `resetDesign()` for the original portrait and clothes.

`setDrawing('noir', { pixelRatio })` (`people/shonen/noir.js`) draws any of the figures so: two flat tones with a crisp edge, one
low lamp from the left, thin ink, the dark of the page in every shadow, and a film's grain. The light on the face, neck and hair is
not computed from the mesh: it is laid on in the shapes it has in the drawing the male Angst was traced from, as distance fields
(`people/shonen/noir-face.js`), and moves over to a computed one as the head turns from the lamp. `NOIR_PAPER` is the color of the
page behind.

`setStyle({ gaze: [x, y] })` turns the eyes to the side and up, by shares of the iris's width, whatever the clip.

`scripts/shonen/angst_trace.py` reads the drawing: the locks of the fringe and the outline of the hair, the eyes, brows, nose and
lips, and the shapes of the light, into `angst_trace.json`. `shade.py` makes the light's distance fields of that. `angst_male.py`
builds him from it, and `angst_female.py` builds her from the same, with her own profile, eyes and hair and the heroine's bust. To
rebuild them (the drawing itself is needed only for the first line, and is not in the repository):

```sh
python scripts/shonen/angst_trace.py drawing.jpg
python scripts/shonen/shade.py
python scripts/shonen/export.py work/angst_male --figure angst_male
python scripts/shonen/export.py work/angst_female --figure angst_female
```

The asset viewer lists them under **People** as **Angst (male)** and **Angst (female)**, and offers **Noir, low light** under **Drawing** for every figure.

## The ink man

A pen drawing of a man in a striped t-shirt, stood up in three dimensions: paper white, his hair and shoes solid black, a line
round every form and the pen's own strokes lying on him. He has the human's bones by name, at his own joints, so he plays every
clip, stance, move, dance and bow the human does.

```js
import { createInkMan } from 'madness-engine/people/ink';

const man = createInkMan(GFX);
scene.add(man.group);
man.pose({ clip: 'walk', time });                                      // every frame
man.pose({ clip: 'run', time, from: { clip: 'walk', time }, mix });    // crossfading
```

- `setStyle({ stance, attack, dance, bow, hands })`, `freeze()`, `point(bone, p)`, `release(hand)` and `held(hand)` work as the
  shonen fighter's do.
- `hold(thing, { hand, how, open })` takes all the human's does: a weapon by its grip, a ball on his `palm`, a coin in a `pinch` (the
  `flip` clip flips it), a `bowl`ing ball, a `book` open in both hands or (`open: false`) shut in one (`people/carrier.js`). A shield goes on that forearm (`strap`).
- `ride(bike)` and `getOff()` are everybody's: see [Motorcycles](motorcycles.md).
- `putOn(guitar)`, `remove(guitar)`, `sitAt(kit)`, `getUp()`, `singAt(mic)` and `leaveMic()` are everybody's: see
  [instruments](instruments.md#worn-and-played).
- What he has is drawn as he is while he has it: paper, solid ink or hatching by how light it is, with a line round each part
  (`people/ink/held.js`). `setPixelRatio(renderer.getPixelRatio())` keeps the hatching the same size on every screen.
- `setInk(v)` scales the line round him (0 hides it); `setLook({ paper, ink, hair, shoe, lace })` changes his colors.
- He blinks, and his mouth opens as he talks, sings and yells. He is drawn flat, so lights do not shade him; he casts shadows.
- `?you=ink` plays him in Human World (in [Madness Classics](https://github.com/h1ddenpr0cess20/madness-classics)).

`scripts/ink-portrait` builds him in Blender from the drawing, his face's lines traced off it. `python build.py out.blend` makes
the Grease Pencil version; `python export.py` stands him square, weights him to the bones and regenerates `src/people/ink/data.js`.
Both need Python with `bpy`, `numpy`, `scipy` and `scikit-image`.

## Paint Guy and the Accountant

Two more men out of pictures, stood up in three dimensions. Paint Guy is a watercolor: a bald head in blotched orange washes, a big
black beard, a grin, a blue t-shirt. His head has the painting's own paint laid round it, and the rest of him is painted in the
shaders, the blotches staying on him as he moves. The Accountant is a pen drawing, traced line for line: a cap with a bent bill, round
wire glasses, stubble, a sweatshirt. The pictures show only their heads; the bodies are made to match. Both have the human's bones
by name, so they play every clip, stance, move, dance and bow he does.

```js
import { createAccountant, createPaintGuy } from 'madness-engine/people';

const man = createPaintGuy(GFX);          // or createAccountant(GFX)
scene.add(man.group);
man.hold(sword);
man.pose({ clip: 'attack', attack: 'slash', t });
```

- They hold, carry, wear, play and sing into all the ink man does, by the same calls, and it is drawn as they are: painted, or in pen.
- `setLook({ ... })` changes their colors (`PAINT_LOOK`, `ACCOUNTANT_LOOK`), and `setInk(v)` scales the line round them (0 hides it).
  `setPixelRatio(renderer.getPixelRatio())` keeps the paper's grain the same size on every screen.
- Lights do not shade them: Paint Guy's light is the painter's, high on the left. Both cast shadows.
- `?you=paint` and `?you=accountant` play them in Human World (in [Madness Classics](https://github.com/h1ddenpr0cess20/madness-classics)).

`scripts/drawn-people` builds them in Python with `bpy`, `numpy`, `scipy` and `scikit-image`. `python export.py paint_guy` (or
`accountant`) regenerates `src/people/{paint,accountant}/data.js`. For a Blender file to animate, his strokes and outline live Grease
Pencil on the engine's skeleton and an action for every move, run `node moves.mjs paint work/paint.json` and then
`python blend.py paint_guy work/paint.json work/paint_guy.blend`.

## Open Source Jesus

`createOpenSourceJesus(GFX)` is Paint Guy in an off-white robe and a red mantle, with long hair, more beard, sandals and a ring of gold behind
his head. His face, arms and feet are Paint Guy's own, painted in his colors, and his clothes are painted in the same washes.

```js
import { createOpenSourceJesus } from 'madness-engine/people';

const jesus = createOpenSourceJesus(GFX);
scene.add(jesus.group);
jesus.setPixelRatio(renderer.getPixelRatio()).pose({ clip: 'walk', time });
```

- He works as [Paint Guy](#paint-guy-and-the-accountant) does: every clip, stance, move, dance and bow, everything he holds, wears, plays
  and rides, and `setLook` (`OPEN_SOURCE_JESUS_LOOK`), `setInk` and `setPixelRatio`.
- His robe goes with his legs. On a motorcycle it is hitched up to the saddle and hangs round each leg.
- He is 1.94 m to the top of the ring, and 1.79 m without it.
- `?you=jesus` plays him in Human World.

`node scripts/open-source-jesus/bake.mjs` lays his clothes round Paint Guy and writes `src/people/open-source-jesus/data.js`. It needs only Node.

## Senator Banhammer

`createSenatorBanhammer(GFX)` is a paint-program drawing of a shouting man in a suit, stood up in three dimensions. Every line of the
drawing was traced, wobbles and all, and laid on him from where it was drawn: his face, scribbled hair, collar, tie, lapels and
pin. The back of his hair and the suit below the lapels are made to match. He is black on white; the drawing's colors are left out.

```js
import { createSenatorBanhammer, SENATOR_DRAWN } from 'madness-engine/people';

const senator = createSenatorBanhammer(GFX);
scene.add(senator.group);
senator.hold(sword);
senator.pose({ clip: 'yell', time });
senator.pose({ clip: 'idle', time, turns: SENATOR_DRAWN });   // seen from in front, the drawing itself
```

- He works as [the Accountant](#paint-guy-and-the-accountant) does: every clip, stance, move, dance and bow, everything they hold,
  wear and play, and `setLook` (`SENATOR_LOOK`), `setInk` and `setPixelRatio`.
- His mouth is open at rest, as he was drawn. It shuts between words as he talks or sings, and opens wider as he yells. He blinks.
- `?you=senator` plays him in Human World.

To rebuild him, run `python export.py senator` in `scripts/drawn-people`. For his Blender file, run `node moves.mjs senator work/senator.json`
and then `python blend.py senator work/senator.json work/senator.blend`. `python trace.py <drawing> senator_trace.json --sorted` traced him.

## Senator Burnout

`createSenatorBurnout(GFX)` is a drawing of a tired man in glasses, a scarf and a heavy coat, stood up in three dimensions. Every line of
the drawing was traced and laid on him from where it was drawn: his face, glasses, ragged hair, scarf, collar and coat. The back of him,
and everything below his pockets, is made to match. The drawing was colored in; he is black on white.

```js
import { BURNOUT_DRAWN, createSenatorBurnout } from 'madness-engine/people';

const senator = createSenatorBurnout(GFX);
scene.add(senator.group);
senator.pose({ clip: 'walk', time });
senator.pose({ clip: 'idle', time, turns: BURNOUT_DRAWN });   // seen from in front, turned as he was drawn
```

- He works as [the Accountant](#paint-guy-and-the-accountant) does: every clip, stance, move, dance and bow, everything they hold,
  wear and play, and `setLook` (`BURNOUT_LOOK`), `setInk` and `setPixelRatio`.
- He was drawn with his hands in his pockets. Here his arms hang, so that he can use them.
- His mouth is one line, as it was drawn, until he speaks: then it opens. He blinks.
- Some of his lines are only drawn from one side of his head, and thin away as the camera leaves it: the traced outline of his hair is an
  edge from where he was drawn and nowhere else, and his ears and jaw are drawn again for each side. Senator Banhammer's and the Accountant's ears and jaws are too, and the edge of the Accountant's cap.
  (`Figure.view` in `scripts/drawn-people/kit.py` says from where; `VIEWS` in his data carries it.) In Blender the empty `eye` stands for
  the camera; parent it to your own camera if you add one.
- `?you=burnout` plays him in Human World.

To rebuild him, run `python export.py burnout` in `scripts/drawn-people`. For his Blender file, run `node moves.mjs burnout work/burnout.json`
and then `python blend.py burnout work/burnout.json work/burnout.blend`. `python trace.py <drawing> burnout_trace.json --colored` traced him.

## Horsejak

`createHorsejak(GFX)` is a full-body, inked horse with the same 66 bones as the ink man. His body pivots and the parent
of every bone are unchanged. His face has its own pivots for the long muzzle, short jaw travel and half-closed eyes.
His teeth stay with the upper lip, his tongue moves separately, and his glasses stay in place when he blinks.

```js
import { createHorsejak, horsejakPortrait } from 'madness-engine/people';

const actor = createHorsejak(GFX);
scene.add(actor.group);
actor.pose({ clip: 'idle', adjust: horsejakPortrait });
```

Call `actor.pose({ clip: 'talk', time })` each frame for speech. As with the other drawn people, he can take a stance,
fight, dance, bow and hold things in either hand. The tail follows the hips and sweeps back when the knees fold.
The shirt gathers over the waistband in a deep bend. The Blender actions key both shapes through the rig properties
`trail` and `gather`. The portrait pose places the free hand behind the hip so both hands stay articulated.
The hands have separate finger surfaces beyond the webbing. A grip limits each finger's curl to leave room for its pad.

In the asset viewer, choose **People → Horsejak**. Try **Right hand item → Bowling ball** for vertex colors,
or **Book of Madness, open** for printed pages. The Studio drawing keeps the objects' original finishes under
its ink outlines. Cel, pencil, manga and noir redraw the character and the item together. Studio restores both.
The same styles work through `createDrawing(GFX).draw(actor.group)`.

[Open the Blender source](../scripts/drawn-people/horsejak/Horsejak.blend) or see the
[portrait](../scripts/drawn-people/horsejak/Portrait.png) and [turnaround](../scripts/drawn-people/horsejak/Turnaround.png).
The source drawing was traced by hand in its 1024 × 1536 view. The points in `horsejak_trace.json` pair landmarks on the
sculpt with their targets on the drawing. `horsejak_pose.json` holds the bone transforms for fitting them in that view.
The profile, back and hidden surfaces were modeled to continue the visible forms.

To rebuild, run these commands in `scripts/drawn-people` using the drawn people Python environment with Blender 5.2.

```sh
mkdir -p work
python export.py horsejak
node moves.mjs horsejak work/horsejak.json
python blend.py horsejak work/horsejak.json work/Horsejak.blend
```

Horsejak samples each action directly at 24 fps. To check all 163 surface pairs in the saved file, run
`blender --background work/Horsejak.blend --python check_horsejak.py` from the same directory.
Append `-- --hands portrait "attack high-block"` to check those two actions and include intersections within
each forearm and hand. The checks cover the selected mesh pairs and whole frames of the baked actions.
Props, blends between actions and custom poses can change the clearances.

## Heroes

Two fully costumed, rigged heroes: Captain Claude (`'male'`, 1.91 m), white-haired, in orange with a sunburst on his chest, and
Lovelace (`'female'`, 1.79 m), in teal and copper. Every surface is a game mesh with its
own UVs and maps baked in Cycles from a sculpt: normals, ambient occlusion, roughness and metalness. The
[football player](#football-player), the [hockey player](#hockey-player), the [referee](#referee) and the
[figure skater](#figure-skater) are dressed on the same bodies.
In the [asset viewer](../examples/asset-viewer/), choose **People → Captain Claude** or **Lovelace**. Use the Body, Face, Hair, Mask, Suit and [Style](hero-wardrobe.md) tabs in the right sidebar.
Choose a clip under Animation to check the fit in motion. Face and Hair
switch to an idle close-up. Double-click a slider to restore its default.

```js
import * as GFX from 'madness-engine/gfx';
import { createHero } from 'madness-engine/people';

const hero = await createHero(GFX, {
  figure: 'male',   // Captain Claude; 'female' is Lovelace
  colors: { Suit: '#13264a', Alloy: '#e8bc74' },
});
stage.scene.add(hero.group);
let time = 0;
stage.run((dt) => {
  time += dt;
  hero.pose({ clip: 'run', time });
});
```

`textureSize` caps every texture's width. The largest are 4096 px; pass `{ textureSize: 2048 }` for a phone or a crowd.

Each model loads on demand with 32 original sampled clips and a live motion driver. The loader needs `DecompressionStream` (gzip). Games can also import
`createHero` and `HERO_FIGURES` from `madness-engine/people/hero`.
The actor faces +z. Move its group to travel through the world.

- **Play a clip.** `hero.clips` lists the names. `hero.duration('jab')` returns
  seconds. Pass elapsed seconds as `time` for looping or a fraction from 0
  to 1 as `t` to play a move once. For example,
  `hero.pose({ clip: 'attack', attack: 'roundhouse', t: 0.45 })` samples a kick.
  To blend into the next clip, pass the outgoing pose as `from` and raise
  `mix` from 0 to 1. An optional `after(skeleton)` callback can adjust bones before skinning.
  An optional `settle(skeleton)` runs once their matrices are final, live clips
  included: change `skeleton.matrices` there to keep a pose clear of a wall or of
  another person.
  Automatic repeats include a recovery for actions such as sitting, winning
  and falling. To hold a final pose, use an explicit fraction, for example
  `hero.pose({ clip: 'knockdown', t: 1 })`.
  The viewer blends between actions over 160 ms. In a game, call
  `hero.freeze()` once when switching actions, then use
  `hero.livePose({ clip: 'run', time, from: 'frozen', mix })`. This starts
  from the displayed pose even when a previous transition is in progress.
- **Use the human moves.** `hero.actions` lists attacks, stances, hand poses, dances, flights and bows.
  The 32 original tracks are in `hero.bakedClips`. The live driver starts automatically
  when holding a prop, applying a style or using an additional move. Use
  `hero.livePose(state)` to force the live solver, or `hero.follow(human.skeleton)`
  to retarget an external rig. The cape follows either way.
- **Equip a weapon.** In the viewer select **Holds** or **Left holds**.
  Selecting an attack, stance, dance or bow switches the animation. Set the hand
  to **Nothing** to release the item. Use two one-handed weapons for dual wielding.
  A two-handed weapon clears the other weapon. The solver places the support
  hand when the chosen stance or swing calls for it.

```js
import { createKatana } from 'madness-engine/weapons';

const sword = createKatana(GFX);
hero.hold(sword, { hand: 'R' });
hero.pose({ clip: 'stance', stance: 'kendo', time: 0 });
hero.freeze();
hero.pose({ clip: 'attack', attack: 'men', t: 0.4, from: 'frozen', mix: 0.8 });
hero.release('R');
```

Use `hero.held('L')` or `hero.held('R')` to inspect a grip. Weapons and props
remain owned by the caller. A game is responsible for locomotion through
the world, contact events, hit detection and damage.

- **Customize.** `hero.setColors({ Cape: '#702043' })` accepts any subset of
  `hero.colors` (Suit, Panels, Leather, Alloy, Core, Cape, Skin, Hair, Mask, Mask trim, Mask accent, Lens, Emblem).
  Toggle parts with `hero.setCape(false)`, `hero.setPart('crest', false)`
  or `hero.setPart('hair', false)`. These switches are also factory options.
  Colors repaint at once. A suit pattern's maps are decoded the first time it is worn: `await hero.painted()`
  to be sure they are on.
  Use `hero.dispose()` when finished to detach it and release its resources.

### Beards

Captain Claude can grow a beard, in the color of his `Hair`. `beard` is `'none'` (the default) or any of the
[human's](#hair): `'full'`, `'stubble'`, `'goatee'`, `'long'` and the rest, listed in `hero.choices.beard`.

```js
const hero = await createHero(GFX, { beard: 'long', colors: { Hair: '#d8d5ce' } });
hero.customize({ beard: 'full' });
```

It is grown on his own face, so it follows the face sliders, his jaw and his lips. The man's football player, hockey player
and referee take `beard` too. The female figures have no such choice.

### Hair

`hairStyle` is one of `hero.choices.hairStyle`. Four cuts are baked in Blender with the heads: `'quiff'`, `'crop'`, `'bob'` and
`'ponytail'` (and five more with the [wardrobe](hero-wardrobe.md), for a hero). Nine more are grown on the head in code, for
both figures, and need nothing loaded:

| Cut | What it is |
| --- | --- |
| `buzz` | Clipped to about 4 mm all over |
| `receding` | Short and combed back, gone at the temples and thin on top |
| `mohawk` | A standing strip from the forehead to the nape, up to 8 cm tall, over shaved sides |
| `curls` | Loose ringlets, about 7 cm long |
| `afro` | A round cloud of tight coils |
| `cornrows` | Eleven rows plaited along the head, their ends loose on the neck |
| `braids` | Box braids, each from its own square of the scalp: to the neck at the sides, down the back behind |
| `locs` | Ropes of matted hair, to the neck at the sides and the shoulders behind |
| `long` | Loose, parted in the middle, over the ears and down the back |

```js
const player = await createFootballPlayer(GFX, { hairStyle: 'cornrows', gear: { Helmet: 'None' }, colors: { Hair: '#1d1512' } });
player.customize({ hairStyle: 'long' });
```

They work for every hero and everyone on a hero's body: the football and hockey players, the figure skater, the referee, the
soldier and the spaceman. They take the `Hair` color, follow the face sliders and are hidden by whatever hides the baked
cuts. Where a scalp shows, along a parting or a shaved side, there is hair growing out of it. What hangs lies over whatever is
worn, pads or a cape, and is laid again when that changes; it goes with the head, the neck and the back, and has no swing of
its own. The spaceman's closed helmet has no room for the big ones (`mohawk`, `curls`, `afro`, `braids`, `locs`, `long`): he
has them tucked away in it.

A cut is made the first time it is worn, which takes about half a second (up to one), then kept. It adds up to 2 ms to a pose. `braids` is
the heaviest, at some 90,000 points, then `afro`, `locs` and `long` at 45,000 to 70,000: draw those on the people near the camera.

### Masks

`mask` is `'none'` (the default), `'domino'`, `'wing'` or `'cowl'`, and `lens` is `'open'`, showing his own eyes, or `'lit'`.

```js
const hero = await createHero(GFX, { figure: 'female', mask: 'wing', lens: 'lit', colors: { Mask: '#0c2a35', 'Mask trim': '#d99a6c', Lens: '#b6fff0' } });
hero.customize({ mask: 'cowl' });
```

A mask is cut from the hero's own head, so it fits either figure and follows the face sliders and every pose. It is leather,
grained and stitched, bound in metal at its edges; the cowl covers the ears, with an earpiece over each, and goes in under
the collar. The brows under a mask are put away, as the hair is under a cowl and the irises are behind lit lenses. The
leather's maps are worked out when a mask is first put on (about a second, a few for the cowl), so do it while loading.
`emblem: 'knot'` puts a raised knot on the chest in place of the baked crest.

### Flight

The `fly` clip has a flight for each part of being in the air (`FLIGHTS`, or `hero.actions.flights`):

```js
hero.pose({ clip: 'fly', flight: 'cruise', time });                  // held for as long as it is wanted
hero.pose({ clip: 'fly', flight: 'land', t });                       // made once, t from 0 to 1
hero.pose({ clip: 'attack', attack: 'hook', t, aloft: true });       // a blow struck in the air, the legs left to hang
```

`hover`, `cruise`, `charge`, `dive` and `brake` are held; `launch`, `land` and `tumble` (struck out of the air) are made
once. The pose lays him out along +z over his own spot: carrying him through the air, and pitching him up or down, is the
game's, about his hips rather than his feet. `bank` leans him into a turn, in radians. The cape streams out behind and
ripples with `time`.

The cape hangs as cloth in every clip: over his back and legs, onto the floor when he kneels, back from him when he runs.
`gust` (0 to about 1) sets the wind in it. It is worked out from the pose and `time` alone, so pass `time` as it goes by.

### Ram Stealin' Sam

Captain Claude's nemesis, who means to have every stick of memory there is: black and white with green trim, a knot on his
chest, and a cowl with lit lenses. A parody. He is a hero in every way but the one, and takes whatever one does.

```js
import { createRamStealinSam } from 'madness-engine/people';

const sam = await createRamStealinSam(GFX);
sam.pose({ clip: 'fly', flight: 'charge', time });
```

`RAM_STEALIN_SAM` is his design, as data. What he steals is `createRam` in `madness-engine/props/ram`. The two of them fight
it out in [Showdown](../examples/showdown/).

### Character creator

The same controls work on a paused pose or during motion. The body and
face sliders use the Blender shape keys. The fitted costume, eyes, brows,
lashes and hair are updated before the skin is posed.

| Tab | Controls |
| --- | --- |
| Body | Six build presets and the skin tone; height (1.55–2.15 m), muscle, mass and taper; chest, waist, belly, hips and glutes; head, neck, arm, hand and leg size |
| Face | Three irises, and the eyes in any color; the head (shape, forehead, cheekbones, cheeks, cheek plane, jaw, chin, dimple), eyes (size, spacing, tilt, blink), brows (height, slope, thickness), nose (width, bridge, length, tip), mouth (width, lip volume, each lip, smile, half smile) and ears (size, angle, point) |
| Hair | Quiff, crop, bob, ponytail, buzz, receding, mohawk, curls, afro, cornrows, braids, locs, long; with the wardrobe, fade, coils, sweep, knot and waves; the color of the hair, the brows and the beard, each its own |
| Skin | Age, freckles, a mole and a scar |
| Piercings | Jewelry in the brows, nose, lips, cheeks and ears, left and right, its size, and the colors of the metal and the beads |
| Tattoos | The whole face, temples, cheeks, neck, arms, hands and knuckles, each with its size and turn; lettering; the colors of the ink and the fill |
| Makeup | Lip color, eyeshadow, eyeliner and blush, each in any color |
| Mask | A domino, a winged mask or a full cowl, open eyes or lit lenses, the emblem on the chest, and their colors |
| Suit | Four suit patterns, six palettes, individual fabric and trim colors, cape wind and switches for cape, crest, belt, collar, bracers and boot cuffs |
| [Clothes](hero-wardrobe.md) | 21 outfits including the gi, individual garments, footwear, accessories and fabric colors. Available when the wardrobe is loaded. |

The players, the skater, the referee, the soldier and the spaceman have the first seven tabs too, and tabs of their own for
their role and their gear. The asset viewer has one creator for them all (`examples/asset-viewer/src/creator.js`): every
change can be undone, `Surprise me` makes somebody new, and each tab can be shuffled or reset alone.

**Save** downloads a small JSON design, **Copy** puts it on the clipboard, and **Load** applies one
to the same base hero. A game can pass the saved data directly to
`createHero(GFX, design)`. Changes are local to each instance.

```js
hero.customize({
  callsign: 'Aurora',
  features: { Height: 1.88, Muscle: 0.15, Jaw: 0.18, Smile: 0.22, Wind: 0.4 },
  eyes: 'brown',
  hairStyle: 'crop',
  pattern: 'nova',
  parts: { belt: false, bracers: true },
  colors: { Suit: '#173742', Alloy: '#e7b660' },
});
const saved = JSON.stringify(hero.design);
hero.reset();
hero.customize(JSON.parse(saved));
```

`hero.limits` gives each feature's [minimum, maximum, default] values.
`hero.choices` lists the available styles. Use `hero.setFeatures({ Blink: 1 })`
to update a single control. `hero.design` returns a snapshot, including
the `figure`. The engine applies height to the inner model, leaving
`hero.group` free for placement. Check the fit of accessories when combining
extreme sliders and poses. Wind controls a rigged cape shape. Cloth
simulation remains in Blender.

#### Marks and colors

What is on the skin is part of the design, for the heroes and for everybody on their bodies:

```js
player.customize({
  features: { Age: 0.6, Freckles: 0.4, Eyeshadow: 0.5, Eyeliner: 0.7, Blush: 0.3 },   // 0 to 1, none unless said
  scar: 'brow', mole: 'cheek',                                                          // see player.choices
  colors: { Eyes: '#7a5a1c', Lips: '#a3142a', Brows: '#8d5a34', Beard: null },
});
```

`Eyes`, `Lips` and `Beard` are `null` unless they are given a color: his iris as it is, his lips bare, and a beard the
color of his hair. The marks are one layer drawn over the skin's own points (`people/hero/marks.js`), made when there is first
something to draw. So they move with every expression, cannot flicker against the skin, and show in their own colors on any tone.

#### Piercings and tattoos

The [shonen figures' piercings and tattoos](#designing-a-figure), in the same places, of the same kinds and set the same way, on
everybody with the hero's body:

```js
player.setPiercings({ septum: 'clicker', lobeL: { type: 'tunnel', size: 1.4 }, industrialR: true });
player.setTattoos({ face: 'bars', sleeveL: 'patchwork', neckR: 'swallow', forearmR: { text: 'Madness' } });
player.customize({ colors: { Jewelry: '#d8b060', Beads: '#a01818', Tattoo: '#17242c', 'Tattoo fill': '#2f6f8f' } });
player.setTattoos({ neckR: null });                                                       // off again
```

- `player.choices.piercings` and `player.choices.tattoos` are what each place takes; `player.piercings` and `player.tattoos` what
  is there. `face` is theirs alone: `tribal`, `bars`, `dots` or `chin lines`, over the whole of it. Both are in `design`.
- The jewelry is made to its real size (`people/hero/piercings.js`). Each piece is stiff, and goes with the bit of skin its hole is
  in: with the sliders, the bones and the muscles of the face. A helmet or a cowl covers the ears, and a mask the brows and the bridge. A
  piercing in a lobe is worn instead of the wardrobe's earrings.
- A tattoo is drawn on the skin's own points (`people/hero/tattoos.js`), so it bends with it and cannot flicker. Clothes
  and gloves cover it: it is laid again on whatever skin an outfit shows.

The sliders that were not sculpted in Blender are fields over the body at rest (`people/hero/shape.js`). Clothes, gear, hair and
beard lie in the same fields, so they follow. `Head size` and `Hands` are the bones', and so is whatever hangs on them.

### How they are made

The checked-in modules are ready to use. `scripts/hero/rebuild.py` makes them, with Blender as a Python module
(`bpy`) and no other files than this repository:

```
pip install -r scripts/hero/requirements.txt
python scripts/hero/rebuild.py                          # both, about 25 minutes on four cores and 13 GB of memory
python scripts/hero/rebuild.py male --parts gear        # one part again, the rest as last baked
```

It starts from the Blender export (rig, weights, shape keys, face, hair and motion), which it reads out of the
repository's history. For each part it makes a game mesh and a sculpt of up to three million points over it, bakes the
one onto the other, and packs the result into `src/people/hero/`:

| Part | File | What is made |
| --- | --- | --- |
| `suit` | `suit.py` | New UVs along the seams of the pattern; muscles, folds, piping, seams and gloves sculpted; the knit, twill, ribs, stitches and wear at the texel |
| `boots` | `boots.py` | Armored boots lofted over a last: shin plate, instep lames, toe cap, ankle strap, welt and cleats |
| `gear` | `trappings.py` | Belt, collar, bracers, boot cuffs, the crest (his sunburst, her winged gem) and cape clasps, laid on the body where they sit |
| `cape` | `cape.py` | The cape on an even grid, clear of the suit, with folds, creases and a hem with a woven ribbon, lined in the suit's panel color |
| `skin` | `skin.py` | Relief, pores, lips and occlusion for the skin atlas, and the shade in the eye sockets |
| `hair` | `hair.py` | Strands combed along the painted hair cards: their shade, their broken edges and a normal map |

Each atlas has a normal map, one map of occlusion, roughness and metalness (as glTF packs them), a mask that says
which color dyes what, and a tone map of wear. `src/people/hero/maps.js` decodes them and paints the colors.
The normals are baked to the tangent frame the engine derives from the UVs (`Texels.frame` in `maps.py`), so
nothing but the UVs has to be stored with the mesh. The new pieces take their weights and shape keys from the
surface under them, so they bend and reshape with the body.

### A new export from Blender

The export itself comes from an external Blender kit (the builder, data, and exporter), with the scripts in
`scripts/hero/source/`. Use one Blender version for both the .zen export and shape sampling so
evaluated vertices have the same order. Keep the generated scenes in a
separate SCENES folder.

1. Generate `male.blend` and `female.blend` with the default HAIR setting.
   Use the kit's `export.py` to write their matching `runtime/male.zen`
   and `runtime/female.zen` files. These include 30 fps human motion samples.
2. Build the other HAIR settings on each figure. Name the scenes
   `maleshort04.blend`, `malebob01.blend`, `maleponytail01.blend`,
   `femaleshort01.blend`, `femaleshort04.blend` and `femaleponytail01.blend`.
3. Run `blender -b --factory-startup --python-exit-code 1 -P scripts/hero/source/morphs.py -- KIT SCENES`
   using those two directory paths. This sculpts the face, samples the shape
   keys and bakes the portrait materials in Cycles. It writes expanded .zen
   files into SCENES, preserving the original exports in KIT.
4. Run `node scripts/hero/source/sample-actions.mjs SCENES` to refresh the 32
   standard takes and the wardrobe actions with the current motion solver.
5. With NumPy and Pillow installed, run `python3 scripts/hero/source/pack.py SCENES`.
   It batches compatible materials, packs sparse shape deltas and compresses the
   textures into `SCENES/male.js` and `SCENES/female.js`.
6. Run `python scripts/hero/rebuild.py --source SCENES`.

The base, targets, weights, eyes, shoes and hair use the
[MakeHuman Community](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data)
and [system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html).
The [skin pack](https://static.makehumancommunity.org/assets/assetpacks/skins01.html)
includes Toigo's skin, and Mindfront made the
[brows](https://static.makehumancommunity.org/assets/assetpacks/eyebrows01.html)
and [lashes](https://static.makehumancommunity.org/assets/assetpacks/eyelashes01.html).
These MakeHuman assets are CC0.

## Football player

An American football player on the [heroes'](#heroes) body, male or female, in a helmet, pads, jersey, pants, gloves and
cleats. He is a separate model: the hero's suit, cape and wardrobe are left out, and all of the gear can be changed.
In the [asset viewer](../examples/asset-viewer/), choose **People → Football player**. The Player, Head, Top, Arms,
Legs and Body tabs hold the controls. He starts with a football; **Motion → Football** changes how he holds it, and the
`throw` and `catch` clips are in the preview list.

```js
import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer } from 'madness-engine/people';

const player = await createFootballPlayer(GFX, {
  figure: 'male',            // or 'female'
  team: 'Pines', number: 12, nameplate: 'RIVERA',
  gear: { Facemask: 'Lineman', Visor: 'Smoke' },
  colors: { Socks: '#ffffff' },
});
stage.scene.add(player.group);
player.pose({ clip: 'run', time });

player.setPosition('Receiver');                       // build, number and gear
player.setTeam('Royals');                             // every color of the uniform
player.setGear({ Pads: 'Skill', Gloves: 'Fingerless' });
player.setColors({ Helmet: '#f4f5f6' });
player.setFeatures({ Muscle: 0.2, Height: 1.95 });    // the gear is refitted
player.hold(createFootball(GFX));                     // from madness-engine/props; see The ball, below
const saved = JSON.stringify(player.design);          // createFootballPlayer(GFX, JSON.parse(saved)) brings him back
```

He moves, holds things and plays instruments as [the heroes](#heroes) do: `pose`, `livePose`, `freeze`, `hold`,
`release`, `follow`, `putOn` and `dispose` are the same. `customize(patch)` takes any part of the design at once and
`reset()` restores the defaults. A patch with anything unknown or out of range throws, and nothing is changed.

| Gear (`FOOTBALL_GEAR`) | Choices, the default first |
| --- | --- |
| Helmet | Gloss, Matte, Metallic, Chrome, None |
| Facemask | Skill, Lineman, Classic, Kicker, None |
| Visor | None, Clear, Smoke, Gold, Ice |
| Chinstrap | On, None |
| Helmet stripe | Single, Triple, Wide, None |
| Decal | Bolt, Star, Wing, Claws, Number, None |
| Jersey | Game, Practice, None |
| Pads | Standard, Skill, Lineman, None |
| Jersey stripes | Sleeve, Shoulder, Side, None |
| Sleeves | Bare, Both, Left, Right |
| Elbows | None, Pads, Bands |
| Wrists | Bands, Playbook, None |
| Gloves | Full, Fingerless, None |
| Pants | Side stripe, Triple stripe, Wide panel, Plain |
| Towel | Front, Back, None |
| Socks | Striped, Plain, Two-tone |
| Cleats | Mid, Low, High |
| Eye black | Strips, Smears, None |
| Helm | None, Gridiron, Barbute, Great helm |
| Crest | None, Comb, Plume |
| Cuirass | None, Breastplate, Full |
| Pauldrons | None, Plate, Spiked |
| Arm plate | None, Vambraces, Full |
| Leg plate | None, Greaves, Full |

The last six are plate armor, forged to go on over the pads. `setArmor` puts on a whole suit of it (`FOOTBALL_ARMORS`: None, Half,
Full, Knight, Warlord), and says what it is made of: any of `METALS` for the plates, and another for their edges and rivets. A helm
takes the helmet's place. Each plate is made over what he has on under it (the jersey and pads, sleeves, elbow and knee pads, socks,
the collars of his cleats) and is refitted with the rest of his gear when his build changes, so a lineman's plate is a lineman's.

```js
player.setArmor('Half', { metal: 'iron', trim: 'bronze' });
player.setGear({ Crest: 'Plume' });                   // any piece can be changed by itself
player.customize({ metal: 'steel' });
```

| Colors (`FOOTBALL_COLORS`) | On |
| --- | --- |
| Jersey | The jersey |
| Numbers | The numbers and the name |
| Trim | The stripes, the numbers' edge, the towel's hem, the glove cuffs |
| Pants | The pants |
| Stripe | The stripe on them |
| Belt | The belt |
| Helmet | The shell |
| Facemask | The bars |
| Decal | The emblem and the helmet's stripe |
| Undershirt | What is under the pads |
| Sleeves | Compression sleeves |
| Gloves | The gloves and wristbands |
| Grip | The gloves' palms |
| Socks | The socks |
| Cleats | The cleats |
| Soles | Their soles and laces |
| Pads | The shoulder pads, when they show |

`Skin` and `Hair` can be colored too. Hair is hidden under the helmet and shows with `Helmet: 'None'`. Numbers are 0 to
99, and a nameplate has up to 14 characters. Without a jersey the shoulder pads show.

- **Teams** (`FOOTBALL_TEAMS`): Comets, Badgers, Pines, Ravagers, Marlins, Royals and Road. All invented.
- **Positions** (`FOOTBALL_POSITIONS`): Quarterback, Receiver, Back, Lineman and Kicker.

### The ball

`hold(ball, { hand, how })` puts a football ([`createFootball`](library.md)) in his hands over whatever clip he is in.
The fingers close on the leather, and the wrists and forearms turn no further than real ones do. It fits either figure,
any build and either `hand` (`'R'`, or `'L'`).

| `how` (`FOOTBALL_HOLDS`) | |
| --- | --- |
| `tuck` (the default) | Under the arm, the hand over the nose: for running |
| `ready` | In both hands at the chest: before a pass |
| `grip` | In one hand by the laces, the arm free to swing with the clip |

`throw` and `catch` are clips of their own, 1.5 seconds each, played with `t` (0 to 1) or `time`. By themselves they show
the ball in flight as well. `FOOTBALL_PLAYS` has when the ball leaves (`throw.release`) or arrives (`catch.catch`), as a
fraction of the clip, and its `velocity` then in m/s, as [his left, up, ahead]. To throw it for real, take it from him at
the release: `release()` leaves the ball where it was in the world, out of any scene.

```js
import { FOOTBALL_PLAYS } from 'madness-engine/people';

const { seconds, release, velocity } = FOOTBALL_PLAYS.throw;
const t = Math.min(1, (time - started) / seconds);
if (t >= release && passer.ball) {
  passer.pose({ clip: 'throw', t: release });
  ball = passer.release(passer.held('R') ? 'R' : 'L');
  stage.scene.add(ball.group);
  flight = new GFX.Vector3(...velocity).applyQuaternion(passer.group.quaternion);   // then your own physics
}
passer.pose({ clip: 'throw', t });

// The receiver is given it as it arrives, `catch.catch` of the way through his clip.
receiver.hold(ball);
receiver.pose({ clip: 'catch', t: FOOTBALL_PLAYS.catch.catch });
```

`player.ball` is the football he has, or null. Taking anything else in that hand, playing an instrument or sitting down
puts it away. There is no kick or punt yet.

The gear is built in the browser from the player's own measurements, so it follows his build and bends with him. Building
him takes a few seconds. Later changes rebuild only the pieces concerned: a color is immediate, a glove takes tens of
milliseconds, a jersey over half a second, so change the jersey between plays rather than during one.

The bare arms and the portrait come out of the wardrobe. After exporting it again, run
`node scripts/hero/source/athlete-skin.mjs` to refresh `src/people/athlete/male.js` and `female.js`.

## Hockey player

An ice hockey player on the same body as the [football player](#football-player), in a helmet, jersey,
pants, socks, gloves and skates. He skates, handles a puck, shoots, checks and fights. In the
[asset viewer](../examples/asset-viewer/), choose **People → Hockey player**; **Motion → Hockey** has his stick, the puck,
his gloves, and an opponent to check and to fight. **People → Hockey goalie** is [the same player in goal](#the-goalie).

```js
import * as GFX from 'madness-engine/gfx';
import { createHockeyPlayer } from 'madness-engine/people';
import { createHockeyStick, createPuck } from 'madness-engine/props';

const player = await createHockeyPlayer(GFX, { team: 'Embers', number: 19, nameplate: 'LIND' });
stage.scene.add(player.group);
player.setPosition('Enforcer');                       // build, number and gear
player.setGear({ Face: 'Cage', Letter: 'C' });
player.hold(createHockeyStick(GFX, { shoots: 'left', length: player.stickLength }));
player.control(createPuck(GFX));                      // on his blade
player.pose({ clip: 'skate', time });
```

The design, `customize`, `setGear`, `setColors`, `setFeatures`, `setTeam`, `setPosition` and `reset` work as the football
player's do (he comes in one figure, the man's), and he moves and holds things as [the heroes](#heroes) do.

| Gear (`HOCKEY_GEAR`) | Choices, the default first |
| --- | --- |
| Kit | Skater, Goalie |
| Helmet | Gloss, Matte, Metallic, Chrome, None |
| Face | Visor, Cage, Full shield, None |
| Visor tint | Clear, Smoke, Gold, Ice |
| Ear guards | On, None |
| Chinstrap | On, None |
| Decals | Numbers, Emblem, Both, None |
| Jersey | Game, Practice, None |
| Crest | Peak, Flame, Sticks, Star, Bolt, Wing, Claws, None |
| Letter | None, C, A |
| Collar | Laced, V-neck |
| Pads | Standard, Light, Heavy, None |
| Stripes | Classic, Bold, Yoke, None |
| Gloves | Four-roll, Tapered, None |
| Pants | Plain, Side stripe, Panel |
| Socks | Striped, Bold, Plain |
| Sock tape | Clear, White, Black, None |
| Skates | Pro, Classic |
| Steel | Steel, Black, Gold |
| Catches | Left, Right (the goalie's from here down) |
| Mask cage | Cat eye, Bars |
| Mask paint | Flames, Bolt, Stripes, Plain |
| Throat guard | On, None |
| Leg pads | Chevron, Bars, Blocks, Plain |

| Colors (`HOCKEY_COLORS`) | On |
| --- | --- |
| Jersey | The jersey |
| Numbers | The numbers and the name |
| Trim | The first stripe, the numbers' edge, the collar, the gloves' cuffs |
| Stripe | The second stripe, the yoke, the stripe on the pants |
| Crest | The emblem |
| Helmet | The shell |
| Cage | The cage |
| Pants | The pants |
| Socks | The socks |
| Gloves | The gloves |
| Palms | Their palms |
| Skates | The boots |
| Holders | What holds the steel |
| Laces | The laces |
| Undershirt | What is under the pads |
| Pads | The shoulder and elbow pads, when they show |
| Mask | A goalie's mask |
| Mask paint | What is painted on it |
| Leg pads | His leg pads, blocker and catching glove |
| Pad marks | The marks on those |

- **Teams** (`HOCKEY_TEAMS`): Icebreakers, Lumberjacks, Embers, Polars, Reds, Amethysts and Pond. All invented.
- **Positions** (`HOCKEY_POSITIONS`): Center, Wing, Defense, Enforcer, College and Goalie.

### The stick and the puck

`hold(stick, { how })` puts a stick in both his gloves (`ready`, the default) or in one, carried (`carry`). The stick's own
`shoots` says which hand is low, and `player.stickLength` is the length that suits him. The hands close round the shaft
wherever a play takes it, and the wrists turn no further than real ones do. `control(puck)` puts a puck on the blade, and
`losePuck()` takes it away, left where it was in the world. `player.stick` and `player.puck` are what he has.

### Plays

Each is a clip, played with `t` (0 to 1) or `time`. `HOCKEY_PLAYS` has how long each takes (`seconds`), what `kind` it is,
and when what matters in it happens, as a fraction of it.

| Kind | Clips | |
| --- | --- | --- |
| `skating` | `ready`, `skate`, `glide`, `stop` | `speed`: about how fast he would be going, in m/s |
| `puck` | `dangle`, `pass`, `receive`, `wrister`, `slapshot` | `release` or `receive`: when the puck leaves the blade or comes to it; `velocity`: in m/s, as [his left, up, ahead] |
| `check` | `check`, `hipcheck`, `crosscheck`, `pokecheck` | `contact`: when it lands; `hits`: what with; `reach`: how far off the other should be, in meters |
| `fight` | `squareoff`, `jab`, `grab`, `clinch`, `overhand`, `hook`, `uppercut`, `flurry`, `takedown`, `cover` | The same, and `aim`: where on the other it goes; `grips`: he has him by the jersey |
| `goal` | `crease`, `shuffle`, `drop`, `butterfly`, `rise`, `glovesave`, `blockersave`, `padsave`, `sticksave`, `smother` | A goalie's: see [below](#the-goalie) |
| `hurt` | `rocked`, `checked`, `fall`, `down`, `getup`, `turtle` | What a hit does to him; `down`: whether it `begins` or `ends` on the ice |

He does not move over the ice by himself: move `player.group` at the play's `speed`.

### Checking and fighting

A pose takes `foe`, another player, and `side`, `'left'` or `'right'`, the arm or shoulder he leads with. His fists then
go to the other's own chin or jersey wherever he is, on any build. `player.strike` is where what he is hitting with is now,
a `Vector3` in the world, or null. `dropGloves()` throws off the gloves and returns the stick; `pullGloves()` puts the
gloves back on.

```js
import { HOCKEY_PLAYS } from 'madness-engine/people';

player.dropGloves();
foe.dropGloves();
const { seconds, contact, reach } = HOCKEY_PLAYS.overhand;     // stand them `reach` apart, face to face
const t = Math.min(1, (time - started) / seconds);
foe.pose(t < contact ? { clip: 'clinch', time, foe: player } : { clip: 'rocked', t: Math.min(1, (t - contact) * seconds / HOCKEY_PLAYS.rocked.seconds) });
player.pose({ clip: 'overhand', t, side: 'right', foe });      // after the other, whose chin it goes to
if (t >= contact && !landed) { landed = true; sparks(player.strike); }
```

`flurry` goes round and round, one punch after another. `takedown` hauls him down by the jersey: from its `contact` the other
is in `fall`, half a meter further off. One who wants no part of it is in `turtle`, on his knees with his arms over his head.

These are the moves only. Who wins, and what a punch costs, is for the game to say.

### The goalie

`setPosition('Goalie')`, or `Kit: 'Goalie'` in the gear, puts him in a mask, leg pads, a blocker, a catching glove and a
heavier chest protector. `Helmet` is then the mask's finish, `Pads` its chest protector's thickness, and `Gloves: 'None'`
bares both hands. `Catches` is the hand with the glove; the stick goes in the other.

```js
import { createGoalieStick, createPuck } from 'madness-engine/props';

const goalie = await createHockeyPlayer(GFX, { ...HOCKEY_POSITIONS.Goalie, team: 'Reds' });
goalie.hold(createGoalieStick(GFX));                  // { shoots: 'right' } for one who catches with his right
goalie.control(createPuck(GFX));
goalie.pose({ clip: 'crease', time });
goalie.pose({ clip: 'padsave', t, side: 'left' });    // the leg he throws out
```

| Clip | |
| --- | --- |
| `crease` | Set for a shot; also how he stands (`ready`, `idle`) |
| `shuffle` | Across the crease, toward `side` |
| `drop`, `butterfly`, `rise` | Down on his knees with the pads along the ice, held there, and up again |
| `glovesave`, `blockersave`, `padsave`, `sticksave` | A stop. The shot comes in at `velocity`, is met at `receive` by what `stops` it, and is kept (`keeps`) or sent off at `rebound` |
| `smother` | Down over a loose puck; `covers` is when the glove is on it |

The puck he was given with `control` flies in and is stopped as the play says. For a shot of the game's own, take it from
him and use `player.strike`: during a save it is where the puck has to be met. He skates and falls as the others do,
and fights in his pads: `dropGloves()` takes his mask off too, and `pullGloves()` puts it back.

## Figure skater

A figure skater, in both figures, on the same body as the players: she strokes as the hockey player does, upright, and has
a program of her own of spins, jumps and spirals, and what the judges do not mark, attacks done with the blades. In the asset viewer they are
**People → Figure skater** and **Figure skater, male**; pick a rival under **Attacks** to see a blow land.

```js
import { createFigureSkater, FIGURE_PLAYS } from 'madness-engine/people';

const skater = await createFigureSkater(GFX, { figure: 'female', look: 'Firebird', gear: { Skirt: 'Petals', Headpiece: 'Tiara' } });
skater.pose({ clip: 'camel', t: 0.5 });
skater.pose({ clip: 'skate', time });
skater.pose({ clip: 'bladekick', t: 0.5, side: 'left', foe: rival });   // with the left leg; rival is another player
skater.strike;                                                          // where the blade is, in the world
skater.blades();                                                        // { left: [heel, pick], right }, in the world
```

`look` is one of `FIGURE_SKATER_LOOKS` (`setLook` changes it), and `FIGURE_SKATER_STYLES` are builds and costumes: Singles, Showgirl,
Powerhouse, Avant and Classic (`setStyle`). She comes in a dress and he in a shirt and trousers unless told otherwise; either can wear either. The
rest of the design works as the players' does. `FIGURE_SKATER_COLORS` has what each color is on.

| Gear | Choices, the default first |
| --- | --- |
| Costume | Dress, Catsuit, Shirt |
| Skirt | Flared, Petals, Short, None |
| Neckline | Sweetheart, V-neck, One shoulder, High |
| Sleeves | Long, Sheer, Cap, None |
| Crystals | Scattered, Edged, Swirl, None |
| Sash | None, On |
| Gloves | None, Short |
| Headpiece | None, Tiara, Headband |
| Legs | Tights, Over the boots |
| Steel | Steel, Black, Gold |

`FIGURE_PLAYS` says what each clip is: its `kind`, its `seconds`, whether it loops, and `how` it looks. An attack also has
its `contact` (or its `hits`, if it lands more than once), as a share of it, the `reach` it lands best at, in meters, and what
it is a `strike` with. A turn is made about the ice she stands on, so she spins on the spot, and a clip leaves off facing as it began.

| Kind | Clips |
| --- | --- |
| Skating | `ready`, `skate`, `backskate`, `glide`, `stop`, `dodge` |
| Tricks | `spiral`, `eagle`, `scratch`, `sitspin`, `camel`, `layback`, `biellmann`, `waltz`, `axel`, `lutz`, `splitjump`, `butterfly`, `bow` |
| Hands and head | `slap`, `backhand`, `headbutt`, `grab`, `whack` |
| Blades | `pick`, `bladekick`, `camelstorm` (the spinning blade kick), `sweep`, `axelkick`, `splitkick`, `highkick`, `illusion`, `butterflykick`, `guillotine`, `snowplow` |
| Spins | `twizzle`, `deathspiral` (the other of the pair is `spiraled`) |
| Hurt | `cover`, `hit`, `hitlow`, `dizzy`, `fall`, `spinout`, `down`, `getup`, `sob` |
| For the crowd | `win`, `lace`, `blowkiss` |

A play is keys, `[[when, pose], ...]`, in `people/figure/plays.js`; a pose says where the hips are, how the back is bent,
which foot is on the ice and how high the other is swung, and is mirrored for the left. A new trick is a new row.

## Referee

A referee for either game, on the same body, who gives the real signals. In the asset viewer they are **People → Football
referee** and **Hockey referee**.

```js
import { createReferee } from 'madness-engine/people';

const referee = await createReferee(GFX, { sport: 'hockey', figure: 'female', number: 9 });
referee.pose({ clip: 'tripping', time });
referee.pose({ clip: 'goal', t: 0.5, side: 'left' });   // with the left arm
referee.setPosition('Linesman');                      // no armbands
```

`sport` is `'football'` (the default) or `'hockey'`, whose referee is on skates and also has the clips `skate` and `glide`.
`look` is one of `REFEREE_LOOKS`: Classic, Throwback or Charity. `REFEREE_POSITIONS` are Referee, Umpire and Judge in
football, Referee and Linesman in hockey. The design and what changes it work as the players' do. With `Whistle: 'Finger'`,
`whistle` brings it to the lips; one on a lanyard stays on the chest.

| Football gear | Choices, the default first |
| --- | --- |
| Cap | On, None |
| Sleeves | Short, Long |
| Whistle | Finger, Lanyard, None |
| Flag | Belt, None |
| Trousers | Side stripe, Plain |
| Shoes | Low, Mid |

| Hockey gear | Choices, the default first |
| --- | --- |
| Helmet | Gloss, Matte, None |
| Face | Visor, None |
| Armbands | On, None |
| Whistle | Finger, Lanyard, None |
| Trousers | Plain, Side stripe |
| Skates | Pro, Classic |
| Steel | Steel, Black, Gold |

`REFEREE_COLORS` has the colors of each. A signal is raised, held and lowered over its `seconds` in `REFEREE_SIGNALS`,
which also says what it `means`.

| Football signals | |
| --- | --- |
| `whistle` | Blows the whistle |
| `touchdown` | Touchdown, field goal, or a good try |
| `first down` | First down |
| `incomplete` | Incomplete pass, penalty declined, or no good |
| `time out` | Time out |
| `safety` | Safety |
| `dead ball` | Dead ball |
| `start clock` | Start the clock |
| `false start` | False start or illegal formation |
| `offside` | Offside or encroachment |
| `holding` | Holding |
| `pass interference` | Pass interference |
| `personal foul` | Personal foul |
| `unsportsmanlike` | Unsportsmanlike conduct |
| `delay of game` | Delay of game |

| Hockey signals | |
| --- | --- |
| `whistle` | Blows the whistle |
| `goal` | Goal |
| `washout` | No goal, or play on |
| `delayed` | A penalty is coming |
| `icing` | Icing |
| `faceoff` | Drops the puck |
| `tripping` | Tripping |
| `hooking` | Hooking |
| `slashing` | Slashing |
| `holding` | Holding |
| `high-sticking` | High-sticking |
| `cross-checking` | Cross-checking |
| `boarding` | Boarding |
| `roughing` | Roughing |
| `fighting` | Fighting |
| `interference` | Interference |
| `misconduct` | Misconduct |
| `penalty shot` | Penalty shot |

## Spaceman

A ballplayer in a pressure suit: Captain Claude on his own build, white hair and all, or Lovelace (`figure: 'female'`).
He wears a batting helmet with a visor, a bill and an ear flap, pinstripes with bellows at the elbows, knees and waist,
a life-support pack with his number on it, gauntlets and Moon boots. The lamps, the pack's light bar and the line round
the soles are lit. In the [asset viewer](../examples/asset-viewer/), choose **People → Spaceman**.

```js
import * as GFX from 'madness-engine/gfx';
import { createSpaceman } from 'madness-engine/people';
import { createBaseballBat } from 'madness-engine/weapons';

const batter = await createSpaceman(GFX, { team: 'Captains', number: 42 });
stage.scene.add(batter.group);
batter.hold(createBaseballBat(GFX));
batter.pose({ clip: 'attack', attack: 'swing', t: 0.396 });   // square to the pitch
batter.setGear({ Visor: 'Gold' });
batter.setTeam('Eclipse');
```

- `SPACEMAN_TEAMS`: Captains, Nebulas, Eclipse, Pulsars. `SPACEMAN_POSITIONS`: Bats right, Bats left, Fielder.
- `SPACEMAN_GEAR` lists what can be chosen and `SPACEMAN_COLORS` what each color is on.
- `design`, `customize`, `setColors`, `setNumber` and the rest are as the other athletes have them.

## Soldier

A soldier of no army in particular, on the hero's body: fatigues, a plate carrier with its pouches and radio, a helmet in
its cover, gloves and boots, with a rifle in both hands. In the asset viewer, choose **People → Soldier**.

```js
import { createSoldier } from 'madness-engine/people';
import { createRifle } from 'madness-engine/weapons';

const soldier = await createSoldier(GFX, { figure: 'female', army: 'Snow' });
soldier.hold(createRifle(GFX));
soldier.pose({ clip: 'march', time });
soldier.setArmy('Desert');
soldier.setRole('Medic');
```

- `SOLDIER_ARMIES`: Green, Gray, Desert, Snow. `SOLDIER_ROLES`: Rifleman, Sergeant (with a radio), Medic.
- `SOLDIER_DRILL`, the clips that take a rifle: `ready`, `aim`, `fire`, `kneel`, `kneel fire`, `march`, `charge`, `advance`,
  `empty` (it clicks, and he looks into it) and `attention`. `aim` and `fire` take a `pitch`. In every other clip he
  carries it across his chest.
- The camouflage is not a picture: the cloth is cut along the edges of the blotches, so they are sharp from any distance.
- `design`, `customize`, `setColors` and the rest are as the other athletes have them.

## Use

```js
import * as GFX from 'madness-engine/gfx';
import { createHuman } from 'madness-engine/people';
import { createKrystalSword } from 'madness-engine/weapons';

const man = createHuman(GFX);                  // briefs, t-shirt, jeans, sneakers
scene.add(man.group);
man.hold(createKrystalSword(GFX));             // right hand, by the grip, under the guard

let elapsed = 0;
stage.run((dt) => {
  elapsed += dt;
  man.pose({ clip: 'walk', t: elapsed, time: elapsed, speed: 1 });
});
```

`createHuman(GFX, { detail, outfit, look, style })`:

- `detail`: `1` (default) smooths the body once (about 110k triangles
  for the body, about 37k drawn for the clothes) with a 2048² skin map;
  below `0.8` the baked quads are used as they are (about 27k) with a
  1024² map, for crowds.
- `outfit`: garment names to start in (default `['briefs', 'tshirt',
  'jeans', 'sneakers']`).
- `look`: `{ skin, iris, shirt, denim, shoe, sole, briefs }` colors.
- `style`: `{ attack, heavy, after }`, as for `setStyle`.

## Dressing

The base body is a whole body (head, trunk, arms, hands, legs and bare
feet) drawn as one skinned mesh. Every garment is another skinned mesh on
the same skeleton, worn over it.

```js
man.remove('tshirt');            // bare chest
man.wear('tshirt');
man.dress(['briefs']);           // just the base and briefs
man.outfit;                      // what he has on
man.garment('jeans');            // that garment's mesh
```

Each vertex on the body and garments carries a `{ zone, y, d }` tag.
It identifies a region and a position, such as the distance down an arm
from the shoulder. Each garment's `covers` function hides triangles on the
body and inner layers when all three vertices are covered. Skin extends
inside openings at the collar, cuffs and hems, usually by 6 cm. The
shoulder caps stay under the sleeves as the arms lift.

The tails are the exception to moving as the skin does. A t-shirt's tail
behind the hips, and a jacket's bottom all round, hang from the hips and
not the thighs. When he sits, the skin of the seat stretches down under
him, and cloth that followed it was dragged down over the seat until the
layers cut through each other. Where the seat and the tops of the thighs
then swell out under a tail (sitting, a knee lifted high), `pose` pushes
the tail's cloth back out over whatever is under it: skin, jeans, or
shirt. It goes only as far out as it stands at rest, at most 5 mm, and the
push is spread over the cloth around it so a turned edge or a knit band
moves out in one piece. Behind the hips the jeans' waist is not hidden
under the shirt, so no cut edge shows as the seat drops away.

The briefs, t-shirt and jeans are cut from the skin itself (`people/human/shell.js`):
the part of the body they cover, cut along a clean outline, lifted off by
an ease and hung as cloth hangs (off the chest and shoulder blades, straight
down from the seat and thighs), with turned edges at the hems, cuffs, collar
and waistband. Every point of them is a point of the skin moved outward, so
they carry the skin's own weights: however he moves, they move with the
skin under them, and never tear at a seam. They are painted on the body's
UV layout by position, as the skin is. The sneakers are built on a last
measured off the foot.

Layers: briefs 1, shoes 2, jeans (and any trousers, shorts or skirt) 3, t-shirt
(and any shirt, tank or dress) 4, a sweater or hoodie 4.5, jackets 5, belts 6, hats 8
(worn untucked over the jeans). A garment of your own has the same shape as those in `GARMENTS`:

```js
man.wear('apron', {
  layer: 5,
  materials: ['shirt'],
  build: (detail) => [/* Parts from people/human/kit.js */],
  covers: ({ zone, y }) => zone === 'tshirt' && y < 1.2,
});
```

colors change live: `setSkin`, `setEyeColor`, `setShirtColor`,
`setJeansColor` (a tint over the indigo), `setShoeColor`, `setHairColor`,
or `setLook({...})`.

## The later wardrobe

More to wear, all from the same patterns, in `people/human/outfits.js` (`garmentsFor(sex)` lists
either wardrobe):

| | Names |
|---|---|
| Martial | `giTop` (a crossed front, wide sleeves), `giPants` (loose, to mid-calf), `belt` (a cloth belt with a knot and ends: its color is `look.belt`) |
| The business suit | `dressShirt`, `tie`, `blazer` / `blazerButtoned` (notch lapels), `trousers`, `dressBelt`, `dressShoes` |
| Casual | `tank`, `sweater`, `hoodie` (hood down), `denimJacket` / `denimJacketButtoned`, `shorts`, `boots` |
| Outerwear | `fieldJacket` with four flapped pockets, `varsityJacket` with contrast sleeves |
| Separates | `campShirt`, `rollneck`, `chinos`, `joggers` |
| Hats | `cap`, `beanie`, `fedora`, `cowboy`, `topHat` |
| Hers only | `dress`, `miniDress`, `skirt`, `miniSkirt` |

Nothing is a new way of making cloth. The shirts, jackets, sweater and hoodie are the
bomber's pattern with other measures (`JACKET`: length, sleeves, collar, trims, and
the cloth). The trousers, shorts and the gi's pants are the jeans with other hems and
fullness. The tank and the dress's bodice are cut from the skin like the sports bra;
the belt and the tie are cut from the skin and fitted over whatever is under them, so
they stand off it by what it stands off the skin. So they layer by the same rules.

Each garment has a `slot` (`top`, `legs`, `outer`, `mid`, `shoes`, `belt`, `tie`,
`head`) and wearing one takes off what is in the same slot; a dress is in two, `top`
and `legs`. A sweater or hoodie (`mid`) goes under a jacket (`outer`) and over a
shirt (`top`). After the cut is fitted, `fitLayers` measures how far the
shirt and knit extend at each height and angle around the torso. The
outer layer, its pockets and its trim move outward together. The measurements
are cached with the cut and recomputed when the layers change.

The skirts are the one new shape: a loft hung from the hips that bridges the legs and
is kept outside the widest the body is at each height. Near the body it takes the
skin's own weights, so it moves as the skin does at the hip's crease; farther out it
rides on the thighs, each side on its own, so a stride or a kick lifts it with the leg.
As the knees bend, `drapeSkirt` lifts the front over the lap and draws the back
away from the calves. The surface normals follow the corrected triangles.
The arm clearance check includes the fingertips with a skirt or dress.

A hat is carried by the head as the hair is, and hides the hair it covers: it says
which points of the hair it lies over (`hairHides`, in his rest shape), and the cards
touching them are not drawn while it is worn; take it off and the hair is whole.

colors: `setLook({ wool, poplin, tie, tank, knit, hoodie, gi, canvas, dress, belt,
beltLeather, dressShoe, boot, cap, beanie, felt, cowboyFelt, topHatFelt, hatBand })`.

## Checking the wardrobe in Blender

Build the fitting scene from this checkout with Node 22.12 or newer and Blender
4.3. Run these commands from the repository root. The exporter uses Canvas
to run the same texture painters as the viewer.

```sh
npm install --prefix scripts/human --no-save --package-lock=false @napi-rs/canvas@1.2.1
node scripts/human/export.mjs scripts/human/.work
blender -b --factory-startup --python-exit-code 1 -P scripts/human/blend.py -- scripts/human/.work scripts/human/.work/Human.blend
```

Open the resulting file and choose **F | Outfit control** or **M | Outfit control**
in the Outliner. In **Object Properties → Custom Properties**, set **Outfit**
to a number from 1 to 9. Each rig has its own selector.

| Outfit | Female | Male |
|---|---|---|
| 1 | Skirt, tank, cropped denim jacket and boots | Sweater under a leather jacket, jeans and sneakers |
| 2 | T-shirt, jeans, sneakers and leather jacket | T-shirt, jeans, sneakers and leather jacket |
| 3 | Shirt, tie, blazer and trousers | Shirt, tie, blazer and trousers |
| 4 | Dress and dress shoes | Gi and belt |
| 5 | Field jacket, chinos and boots | Field jacket, chinos and boots |
| 6 | Varsity jacket, jeans and sneakers | Varsity jacket, jeans and sneakers |
| 7 | Camp shirt, shorts and sneakers | Camp shirt, shorts and sneakers |
| 8 | Rollneck, mini skirt and boots | Rollneck, trousers and dress shoes |
| 9 | Hoodie, joggers and sneakers | Hoodie, joggers and sneakers |

The viewer also offers looks 5–9 as **Field**, **Varsity**, **Coast**,
**Autumn** and **Track**. Import `wardrobeLooks(sex)` from
`src/people/human.js` for the garment lists. The two interfaces add
the sports bra for the female rig. Adjust colors with
`setLook({ field, varsity, sleeves, linen, chino, fleece, knit })`.

Play the marked sequence at 24 fps to check a stride, run, seated bend and
overhead reach. Use **Rendered** shading or press **F12** to see the studio
lighting, skin detail and cloth folds. Solid view uses simplified colors
for playback. The file includes all textures. The two rigs turn slightly
inward for the camera. Their eyes turn partway back toward the lens and
their blinks are staggered. Set object Z rotations to zero for a front view.
The **Fine strands** modifier adds tapered hairs along the edges of the
animated hair cards. Disable it on the hair, brows or beard to see the
original game geometry.

Each figure shares one 66-bone rig across its nine looks. The arm motion
comes from look 1. The **Floor contact** channel adjusts each rig's height
from the soles of that look, including during the transition to sitting.
Each outfit has its own fitted cuts, face masks and corrective shape keys
for this sequence. Disable the **Covered** modifiers
to inspect hidden geometry. For a different animation, clear the fitting
actions on the rig and shape keys and check the fit again.

Run the following command to check outfit switching, material maps, floor
contact, camera headroom and the skirt against the body and briefs on each
frame of look 1.

```sh
blender -b scripts/human/.work/Human.blend --python-exit-code 1 -P scripts/human/check.py
```

The exporter reads the shared rest buffers through the optional
`createHuman` callback `onBind(mesh, data)`. Treat the data as read-only.
The engine builds clothes from the JavaScript patterns, so edit those
patterns and rebuild to carry a Blender adjustment into games. The scene
does not write back into the engine.

## Character creator

`CUSTOMIZATION` lists everything a character creator offers, group by group,
as a screen would show it: the body (build, height, muscle, weight,
shoulders, chest, waist, hips, belly, buttocks, arm and leg size, arm, leg,
torso and neck length, neck size, hands, feet; her bust), the skin (tone, age, freckles, scars, a face tattoo), the head
(face shape, size, jaw, chin, cheekbones, forehead), the eyes (shape, size,
spacing, tilt, depth, color), the brows (style, thickness, height, arch), the
nose (shape, width, length, bridge, tip), the mouth (shape, width, each lip,
color), the ears (shape, size, angle), the hair and the facial hair. Each
slot is a choice, a slider (−1 to 1, 0 the average) or a color, with its
default, and `ready` says whether it is built to show yet. A group with a
`figure` is that figure's only (the facial hair is his);
`customizationFor(sex)` leaves out the other's.

```js
const him = createHuman(GFX, { features: { build: 'athletic', height: 0.4, noseShape: 'roman', beard: 'full' } });
him.customize({ eyeShape: 'hooded', jaw: 0.5, earShape: 'pointed' });   // live
him.features;   // every slot's value
him.height;     // current standing height in meters
him.weight;     // about how much he weighs, kg
```

Build presets add to individual sliders. Start with average for direct
control, or make small adjustments to a preset. Height scales the fitted
figure around the soles by up to 12 cm in either direction. Shoulder
width moves the arms laterally, and torso length moves the shoulders
and arms together. Limb length controls use a smaller range than earlier
versions. Saved features still load, but the resulting proportions can
change. In the asset viewer, check Standing height after edits or use
Reset proportions to return to the base build while keeping the outfit,
face and grooming.

Weight runs from −1 (thin) through 1 (heavy) on to 3, morbidly obese: past 1
each step lays fat on all over (the belly most, the waist, hips, thighs and
upper arms, a double chin, full cheeks). `weight` is worked out from the
volume his skin closes round, at a person's density: about 68 kg (150 lb) as
baked, 82 kg at 1, 126 kg at 2 and 179 kg (395 lb) at 3; she is 53 kg as
baked and 162 kg at 3.

The face and body slots are made of the MakeHuman project's own modeling
targets (CC0), the ones its modeling tab moves: each slot's `shape` in
`people/human/features.js` names which targets make it and how much of each
(a slider has an `up` and a `down` recipe, a choice one for each option, the
default leaving him as he is). `node scripts/bake-human.mjs --shapes-only`
bakes them into `data/shapes.js`, each target turned into his pose and scaled
to his size, along with how far it moves each of his joints and how much it
grows each eye. A build (`BUILDS`: slim, athletic, stocky, heavy) is a set of
the body sliders' values, added to where they are set.

Shaping him moves:

- the skin, exactly, through the same subdivision that smooths it, with its
  normals worked out again;
- his joints, as MakeHuman's move, so he bends where his new shape bends (a
  taller man's knees are higher), and what he holds stays in his hand;
- the eyeballs, moved and grown whole, and the lids turning about them;
- everything over the skin: clothes, hair, beard, brows, glasses, teeth and
  tongue each move as the skin nearest them does, so a heavier man's shirt
  goes out over his belly;
- him back onto the ground, however much taller or shorter he has become.

The woman has shapes of her own (`data/shapes-female.js`, baked with
`--female --shapes-only`): the same recipes in her pose and at her size, with
MakeHuman's female build and height targets in place of the male ones (and
`forFemale` where her recipe differs, as for muscle, since she is baked less
muscular). Her long hair goes with her head and back, not with the arms it
hangs beside.

Brow thickness widens the brows' cards about the line they run along. The
skin details (age, freckles, scars, a tattoo), the lip color, the mustache
and stubble are not built yet: they are kept and handed back, so a game can
offer them now, and the asset viewer grays them out.

## Hair

```js
const man = createHuman(GFX, { hair: 'sidePart', beard: 'full', look: { hair: '#3b2a1f' } });
man.setHair({ beard: null });          // shaved; { hair: null } for a bald head, { brows: null } for none
```

The hair is made as games make it: hair cards, narrow strips each grown
from a root along the way the hair is combed, lying on the hair under
them, with a texture of a clump of strands cut out by the alpha test. Under
them the skin is painted the hair's color where it grows, so no scalp shows
through. They are drawn twice: solid where the strands are, then their
soft edges blended over. Their highlights run across the strands, as hair's
do: two of them (Kajiya and Kay's model, shifted as Scheuermann shifts it),
a tight white one off the strands' surface and a broader one in the hair's
own color (the material's `strands` flag).

- `sidePart` (the default): about 5 cm on top, combed across from a parting
  over the left eye, tapering to a few millimeters over the ears and at the
  nape; the sideburns a band from the temple down the front of the ear.
- `full` (`beard`): about 2 cm, 2.5 at the chin, in a barber's outline:
  from behind the top of the ear down and forward to the throat, from above
  the front of the ear across the cheek to the corner of the mouth, trimmed
  level under the chin; the mustache down and out over the lip.

More haircuts, all for either figure (`hair`), each grown by the same cards:

- Short: `buzz` (a few millimeters, a little more on top), `crew` (2.5 cm on
  top, standing, tapered), `texturedCrop` (4 cm, tousled, brought forward in
  a fringe), `slickBack` (6 cm, combed straight back), `pompadour` (8 cm at
  the front, swept up and back), `mohawk` (a 7 cm strip of spikes, the sides shaved),
  `afro` (a round cloud, its tips on a sphere about 17 cm across), `pixie`
  (a side fringe over a short, soft nape), `undercut` (6 cm swept back over
  shaved sides), `caesar` (3 cm, a short level fringe), `flatTop`, `curtains`
  (middle-parted, to the ears), `bowl`, `curly` (5 cm of loose curls) and
  `balding` (a horseshoe round the sides and back).
- Falling like `long`, skinned to the neck and back: `bob` (side-parted, to
  the jaw), `shoulder` (to the tops of the shoulders), `longSide` (long, parted
  at the side), `longBangs` (long, with a fringe) and `ponytail` (drawn back
  and tied high at the back of the head).

More facial hair (`beard`, the man's), all inside the full beard's outline,
so the cheek line, the ear, the lips and the neckline hold: `stubble` (3 mm),
`goatee` (chin and mustache joined), `vanDyke` (a pointed chin beard and a
mustache apart), `soulPatch`, `chevron`, `pencil`, `handlebar` (ends waxed
out and up), `walrus`, `muttonChops` and `long` (6 cm on the cheeks, 9 at the
chin, over the throat).

- `natural` (`brows`, on unless `brows: null`): about 9 mm at the head of
  each brow, swept up there, then lying out along the arch and turning down
  toward the tail.
- `fine` (`brows`, the woman's): the natural brows shaped and plucked: the
  same hairs at the same density, kept to a narrower line with a clean edge
  under it, lifted to an arch two-thirds out and tapered to a fine tail; a
  shade darker than the hair.
- `long` (`hair`, the woman's): parted in the middle, off the face and
  behind the ears, falling over the shoulders and down the back to below
  the shoulder blades, cut in a soft U, round a full hairline. Its strands
  are grown along the head, then fall and lie where they fall, on the
  neck, shoulders and back (kept out over a jacket). It is skinned (to the
  head, then the neck and chest down the back) rather than carried whole.

The hair rides the head bone whole; the beard and brows are skinned, so they
move with the jaw, the lips and the brows.

## Arms clear of the body

A clip is written for one body; on a heavier one, or in a thicker jacket, a
hand hanging at the side would go into the thigh. So, as he is shaped and
dressed, what the arms must keep out of is measured off his own rest surfaces
(the skin and everything worn over it): the trunk height by height, round
the body's own middle (cloth hung out in front does not move it), and each
thigh along its length (`people/human/clearance.js`). Every frame, an arm that
would pass inside is turned at the shoulder as little as clears it: out to
the side, or, for a hand swung across the front, straight out of the body
where it is deepest in. With both hands on a grip, the swinging arm is
cleared before the other hand takes the grip, and the other hand's arm is
kept out of him as it takes it, in every swing, thrust and stance (not only
the named moves). Where the grip would be across his body from the other
shoulder (a sword drawn back at the far hip), the holding arm is moved over,
in front of him, just far enough for the other hand to meet it there, and the
hand turned back by as much so the weapon points the way the clip aims it;
where the hand cannot have the grip without coming through him, it comes off
the grip a little, not through him. `man.armDepth()` says how far each arm is
in (0 when clear).

The athletes (football, hockey, referee, soldier) measure their pads and clothes instead, all the way round from the thighs to the collar (`people/athlete/room.js`). Where
an arm with a football in it would be in him, the ball goes further out, and the hands with it. With
both hands on one thing, the thing goes out from the body with both hands still on it (`people/athlete/both.js`); neither
hand is moved off the grip. `player.armsIn()` says how far an arm is in, in meters, and `player.clearArms()` does it again after
a game has turned bones itself.

## The rig

66 bones. The engine's movement vocabulary (`root`, `hips`, `spine`,
`chest`, `neck`, `head`, `arm`/`fore`/`hand`, `thigh`/`shin`/`foot`, each
`L` and `R`) and everything else on a person that moves:

- `clavicleL/R`, the collarbones over the arms (shrugs).
- Three bones a finger and thumb: `index1L` … `pinky3R`, `thumb1L` … .
- `toesL/R`.
- `jaw` (the lips are parted along the mouth's line; inside are a mouth,
  teeth on each jaw, and a tongue) and `tongue`.
- `eyeL/R`, `lidUpL/R`, `lidLowL/R` (the lids turn over the eyeball to
  blink), `browL/R`, `lipCornerL/R`, `lipUpper`, `lipLower` (on the jaw).

The collarbones follow the arms on their own: as an arm goes past level
they lift, and as it reaches forward they come forward. The skin is moved
by dual-quaternion skinning (`skinDual` in models/rig.js), which keeps a
joint's volume where it bends far: the shoulders stay round with the arms
overhead, and the elbows and knees don't pinch thin. The weights round the
armpits are smoothed over the mesh, so the skin there stretches evenly.

`man.skeleton` is the engine's `Skeleton` (models/rig.js); turn any bone
yourself in `style.after(skeleton, state)`, which runs after the clip.

## Moving

`man.pose({ clip, t, time, seed, speed })`, every frame. Clips (`CLIPS`):
`idle`, `walk`, `run`, `jump`, `leap`, `attack`, `cast`, `hit`, `ko`,
`win`, `sit`, `slouch`, `read`, `flip`, `talk`, `yell`, `stance`, `bow`, `dance`, `wave`, `play`. Their cadences match the cast's (a walk's stride at
9 rad/s × speed, a run's at 15), worked out for his real size. With a
weapon in his right hand the idle, walk, run and jump hold it ready; with
one in each hand, both. `sit` is upright with the hands held out in front, to be put on a wheel, a rod or an oar.
`slouch` is sitting with nothing to hold, on a seat of the same height: slumped, the arms down by the sides, the hands lying
on the thighs and the feet on the floor, one drawn back. Given `t` he sits down over the first half of it and stays; with no `t`
he is sitting already. `read` is `sit`, a little forward, the head bowed
to a book held open in both hands. `flip` flips the coin he holds: off the
thumb from a palm-up hand at the waist, up about 45 cm turning over and over,
caught again and held up to look at, his head and eyes following it.
`wave` is a hello: one arm lifted out, the elbow bent to put the open hand up by the shoulder, the forearm rocking
side to side (the right unless it holds a weapon; `hand: 'L'` for the left). It goes on while you give no `t`; give one and the arm is raised and
lowered over it. The robot, on the same rig, waves too.
`play` is playing the instrument he has ([Playing an instrument](#playing-an-instrument)): feet apart, his weight and his head going with the beat. `sing` is singing on the same beat, and plays it too.

`man.setStyle({ attack, heavy })`: `attack` is `'slash'`, `'chop'`,
`'thrust'`, `'smite'`, `'punch'` or `'shove'`. Each is a keyed swing from
ready: wind-up, strike, follow-through, recovery.

Keyed clips (the swings, the martial moves, `hit` and `ko`) are played as one
smooth curve through their keys (`people/human/curve.js`, a monotone cubic),
not eased to a stop at each key: a strike carries its speed through to the
blow, and a bone comes to rest only where its motion turns back, where two
keys hold it, and at the ends. The curve never overshoots a key, so a joint
never turns further than a key says.

When clearing a shirt or jacket over a lifted knee, the search along the
cloth starts at the same cached rest point on every frame. Seeking directly
to a stride and playing into it from a seated posture give the same hem.

A weapon made for two hands (its `handling.hands` is `'two-handed'`, see
[Categories](weapons.md#categories)), such as a greatsword, is swung with
both: in a slash, chop, thrust or smite the sword arm keeps the grip nearer
the middle and the left hand closes on it below the right, then lets go for
the recovery. A chop takes both hands whatever is held; a one-handed weapon
is otherwise swung with one.

`talk` moves his mouth as he speaks: syllables at a talking pace, each an
open, spread, rounded or closed shape, in phrases with breaths between, the
brows lifting on stressed ones. `man.pose({ clip: 'talk', time, yell: true })`
shouts it instead (or `loud: 0..1`); `speaking: true` makes any clip talk.
`yell` is a sustained shout: planted, chest out, head driven forward,
fists clenched, the mouth wide and squared and the brows down.

### Face

```js
man.face({ jaw: 0.6, smile: 0.4, brows: 0.3, look: [0.2, -0.05] });
man.face({ blink: 1 });          // or blinkL / blinkR
man.face({ auto: false });       // stop his own blinking and glances
```

`jaw` 0..1, `blink` 0..1, `look` [yaw, pitch] radians, `smile` −1..1,
`brows` −1 (frown) .. 1 (raised), `tongue` 0..1, and the lips: `lipUp`,
`lipDown`, `pucker`, `wide`, each 0..1. Held until changed. `speech(time,
{ amount, loud })` and `yelling(time)` give the mouth's values for a moment
of speech, to drive a face yourself.

The rest of the range, for the human, the heroes and the athletes alike: `smileL`/`smileR`, `browsL`/`browsR`, `worry`, `cheeks`,
`sneer` (and `sneerL`/`sneerR`), `chin`, `press`, `squint`, `wideEyes`, `jawSide`, `jawOut` and `tongueUp`. Some of these are not bones but
muscles (`people/human/muscles.js`): patches of skin that `skeleton.pull(name, amount)` moves before the bones do.

```js
import { EXPRESSIONS, expressionOf, sayingOf } from 'madness-engine/people';

man.face(expressionOf('contempt', 0.7));       // one of EXPRESSIONS, at 0.7 of itself
const say = sayingOf('Up the middle!', { loud: 0.6 });
man.face({ ...expressionOf('anger'), ...say(t) });   // his mouth at `t` seconds into the words; say.seconds is how long they take
```

`mixFaces(a, b, u)` is the face `u` of the way from one to another. `sayingOf` works out the sounds from the spelling and shapes the mouth for each. For figures of your own that have the bones,
`poseFace` drives them and `musclesOf` finds the muscles in their skin. The heroes have teeth, gums and a tongue
(`people/hero/mouth.js`), drawn when the mouth is open.
Their lids are fitted to their eyes (`people/hero/lids.js`): `skeleton.lids` is how much of the usual turn shuts them, and `poseFace` goes by it.

### Hands

```js
man.hands('fist', { hand: 'L' });     // 'relaxed', 'open', 'grip', 'fist', 'point'
man.hands({ curl: [0.5, 0.6, 0.3], thumb: 0.4, spread: 0.2 }, { hand: 'R' });
```

A hand holding something takes the grip shape.

### Holding

`man.hold(thing, { hand = 'R', grip, how })` puts something in a hand,
`how` it is held (told by what it is when not said):

- `'grip'`: a weapon (anything from `madness-engine/weapons`, the staves
  too), taken by its grip just under the guard, or any object taken at
  `grip` along its own y. Its +y points out of the fist on the thumb's side;
  a blade's edge leads. One in each hand, he wields both: ready in both,
  and an attack is a one-two, the right striking then the left, the same
  swing mirrored. Only one-handed weapons are wielded in pairs: a weapon
  made for two hands (its `handling.hands`, a greatsword or a staff) takes
  both, so a weapon in the other hand is put down when one is taken, and
  it is put down when a second weapon is taken. Where a stance or a swing
  cocks the hand toward the little finger further than a wrist bends, the
  grip takes the rest: it lies across the palm on a slant (as a sword's
  does, from the forefinger's root to the heel of the hand), up to about
  30°, so the blade points where the clip aims it and the wrist stays a
  wrist.
  The second hand on a two-handed grip comes to it by a way a wrist can go: past
  about 35° of fold between its forearm and its hand the reach is eased (the
  arm kept clear of him first), so the left wrist does not fold back on itself
  whatever the clip asks of the right.
- `'strap'`: a shield ([Shield](weapons.md#shield)), or anything whose `strap` has `loops`, worn on that forearm. It is carried at his
  side and brought up before him in a stance or an attack, whatever the clip does with that arm (`people/shield.js`).
- `'palm'`: a ball (a hero, say) on the upturned palm, out in front, the
  fingers cupped under it.
- `'pinch'`: a coin between the thumb and forefinger, held up to be looked
  at, its faces against them (the `flip` clip flips it).
- `'bowl'`: a bowling ball (`createBowlingBall` from
  `madness-engine/props/bowling-ball`, at its real size, `radius: 0.108`) on
  the hand as a bowler holds it, its holes turned into the palm.
- `'book'`: a book (`createBook` from `madness-engine/props/book`, or
  anything with `turnTo`) opened at its middle and held in both hands, a
  reading distance below the eyes with its pages turned to face them, the
  head bowed and the eyes down to it. Standing, walking, or with the `read`
  clip, sitting. Open, it is kept clear of the fingers holding it: every
  joint of them is checked against it each frame, and it is moved off them
  just as far as keeps them out of it. With `open: false` it is shut and
  carried in one hand at his side, gripped by its top edge. The fingers lie
  flat down its outside board, and the thumb turns out of the palm just far
  enough, for that book's thickness, to rest on the board toward his leg.
  Its top edge sits up in the hand above the thumb's tip, its spine just
  past the thumb, and the book hangs below. The arm keeps the clip's swing,
  held out from the thigh by the book's thickness and room for the thumb.

What is held keeps the size it was given (scale a hero to fit the hand
first), and is held still: a globe or coin that turns on its own
(`spinRate`) stops. The carrying hands are brought where they carry it by turning the
arm, forearm and hand as little as gets them there, starting from where
they were the frame before, so they move smoothly (`people/human/carry.js`).
`man.release(hand)` gives it back; `man.held(hand)` says what is there.

### Carrying a sign

```js
import { createStrikeSign, STRIKE_SIGNS } from 'madness-engine/props/strike-sign';

const sign = createStrikeSign(GFX, { message: 'ON\n*STRIKE*', back: 'FAIR PAY NOW' });
man.hold(sign);                                    // in either hand; the other is free to wave
man.pose({ clip: 'walk', time });
sign.setMessage('NO CONTRACT\n*NO WORK*');         // whenever you like
man.hold(createStrikeSign(GFX, { ...STRIKE_SIGNS.solidarity, hands: 'two-handed' }));
```

A picket sign is held by its grip but carried up: the fist before the shoulder, the stick upright, the board clear of
the head (hair, hat and all, on any build) and facing the way its holder does, whatever the clip does with that arm.
They walk, talk, sit and dance under it, and pump it up and down in `yell` and `win`. For an attack it is brought down, swung with the flat
of the board leading, and put up again. Every figure carries it the same way (`people/raise.js`), and so they do anything else with a grip and a
`raised: { clear }`, how far above the fist the lowest part that must clear the head is, in meters.

The people drawn in ink have only black and white, so a sign's materials say where one becomes the other
(`userData.tones`, `[dark, pale]`, as linear lightness) and the message is legible whatever colors it is in. A material of your own can do the same.

### Playing an instrument

```js
import { createClaudecaster } from 'madness-engine/instruments';

const guitar = createClaudecaster(GFX, { color: 'fiesta red' });
man.putOn(guitar);
man.pose({ clip: 'play', time });
man.remove(guitar);
```

The robot, the shonen figures and the heroes have the same `putOn`, `remove` and `instrument`. It hangs on its strap over whatever he has on, his left hand fretting chords and his
right strumming with a pick; a `createClaudegear` bass goes on the same way, and `man.sitAt(kit)` and `man.getUp()` are for a `createDrumKit` drum kit or a [truck](semi.md#who-drives-it), `man.singAt(mic)` and `man.leaveMic()` for a `createMicrophone` microphone. See [Instruments](instruments.md#worn-and-played).

### Sitting on furniture

```js
import { seatsOf } from 'madness-engine/people/seat';

const [left, right] = seatsOf(GFX, bench.group);   // createParkBench: room for two
man.sitAt(left);
man.pose({ clip: 'sit', time });                  // any clip; what the hands hold stays in them
man.getUp();                                       // stood up in front of it
```

`seatsOf(GFX, object)` finds where anything can be sat on: a chair, a stool, a bench, a podium, a table. It measures
the top over the middle of it, a back if something stands up behind that (and how far that leans), and, for something much wider
than it is deep, a seat for each that fits side by side. A prop can say instead, in `userData.seats`: a list of { at: [x, top, z],
turn, back: { y, z, lean } or null, out: [x, 0, z] } in its own frame. Everybody's `sitAt` takes such a seat: the hips go down on
it, the back against its back, the feet on the floor in front and the hands on the knees, as a truck's passenger sits
(`people/driver.js`); whoever sits on a seat that is taken puts the one on it off. `madness-engine/diorama` says what somebody
can do with any thing (ride it, drive it, sit on it, play it, sing into it, hold it, stand on it) and puts them to it: it is what
the asset viewer's scene builder is made of.

### Posing by hand

```js
import { turnedBy, nearestJoint, JOINTS } from 'madness-engine/diorama';

man.pose({ clip: 'sit', time, adjust: turnedBy({ head: [-15, 30, 0], armR: [0, 0, 70], thighL: [-40, 0, 0] }) });
```

Every figure's `pose` takes `adjust`, a function given the skeleton after everything else has posed it (the clip, a seat, a
bike, an instrument, what is held); it is the last word on the bones before they are drawn, so what is held goes with the
hand. `turnedBy(turns)` makes one from { joint: [x, y, z] }, degrees each joint of `JOINTS` (head, neck, chest, spine, hips,
and each side's clavicle, arm, fore, hand, thigh, shin and foot) is turned about its own axes on top of that.
`nearestJoint(GFX, person, point)` is which of them is nearest a point in the world. The scene builder's **Pose by hand** is
made of these.

## Fighting

![Thirty-six poses: boxing, kung fu, karate, kendo, iaido and dance](i-know-kung-fu.png)

![Krav Maga, Jeet Kune Do, capoeira, wrestling, sumo and more, on the human and the robot](i-know-krav-maga.png)

`people/human/martial.js` is the human's martial vocabulary: stances to stand in, moves to make from
them, and a bow. They are written as absolute poses of the rig's own bones, laid over each other, so a
move leaves from its stance and ends in it, and one flows into the next.

```js
man.setStyle({ stance: 'boxing', attack: 'cross' });
man.pose({ clip: 'stance', time });          // held, bobbing on his feet
man.pose({ clip: 'attack', t, time });       // the cross, from that stance
man.pose({ clip: 'bow', t, bow: 'rei' });    // 0..1: down, held, up
```

A state can name its own `attack` and `stance`, over the style's. A game that chains moves gives each
its own, so a crossfade from one into the next leaves the first as itself:

```js
man.pose({ clip: 'attack', t, attack: 'thrust', stance: 'kendo', from: { clip: 'attack', t: 0.6, attack: 'slash' }, mix });
```

**Stances** (`STANCES`, `style.stance`, the `stance` clip), by tradition:

- Boxing and kickboxing: `boxing` (orthodox, chin down behind the lead shoulder), `muaythai`, `taekwondo` (bladed and bouncy).
- Karate: `karate` (front stance, zenkutsu-dachi, lead forearm blocking, the other fist at the hip).
- Kung fu: `horse` (ma bu: feet two shoulder widths apart, thighs near level, fists at the hips), `tiger`
  (a long bow stance, claw hands), `cat` (xu bu: the weight sunk on the back leg, the front foot light),
  `crane` (all the weight on one leg, the other knee drawn high, one hand a beak, one arm a wing),
  `wingchun` (yi ji kim yeung ma: knees turned in, tan sao before the chest) and `beckon` (come on: the
  lead hand drawing you in); and `taiji`, a bow stance with the arm rounded in ward-off.
- Swordplay, with a blade in the hand: `fencing` (en garde), `kendo` (chudan-no-kamae, both hands on the grip,
  the point at the throat), `hasso` (the blade upright by the shoulder), `jodan` (held high above the head),
  `waki` (the blade hidden behind the hip), `gedan` (the point low) and `iai` (crouched to draw, the other
  hand on the scabbard).
- Krav Maga: `krav` (the fighting stance: square enough to hit with either hand, the knees soft, the open hands
  up before the face) and `fence` (the passive stance: upright, the palms raised as if talking a fight down, the
  feet already set).
- Jeet Kune Do: `jkd` (narrow, bladed and bouncing, the lead hand low; `style.lead: 'R'` puts the strong side forward).
- Capoeira: `ginga` (low and wide, the rear arm across the face, the trunk always swaying).
- Grappling: `wrestling` (crouched, the hips back, the head up, the hands out to hand-fight) and `sumo` (the feet
  very wide and turned out, the knees pressed out over them, the hands at the knees).
- `seiza`: kneeling, sat back on the heels, the hands on the thighs.
- With a baseball bat (`createBaseballBat`): `batter`, side-on to the pitcher (who is where he faces, +z) with the feet
  wide and square to the plate, the knees soft, both hands on the handle back by the rear shoulder, the bat up and
  tilted back toward the catcher, the head turned over the front shoulder at the pitch. It waggles the bat as he waits.
  It is written for a right-handed batter, as the blade stances are, and a bat in the left hand (`style.armed: 'L'`,
  `man.hold(bat, { hand: 'L' })`) mirrors it.

A blade stance is written for the right hand and mirrored for a blade in the left; the others are written
for a left lead, and `style.lead: 'R'` stands him southpaw.

**Moves** (`MOVES`, `style.attack`, the `attack` clip, `t` 0..1, beside `slash`, `chop`, `thrust`, `smite`,
`punch` and `shove`):

- Strikes: `jab`, `cross`, `hook`, `uppercut`, `elbow`, `palm`, `shuto` (a knife-hand).
- Kicks: `front-kick`, `roundhouse`, `side-kick`, `knee`, the spinning `back-kick`, and the low `sweep-kick`.
  The standing foot stays where it is and turns on it.
- Kung fu: `chain-punch` (Wing Chun's three up the center line), `tiger-claw`, `crane-strike`, and the blocks
  `high-block` and `low-block`.
- Krav Maga: `hammerfist` (the rear fist raised high and brought straight down), `groin-kick`, `burst` (the 360
  defense and a straight counter in one beat: the lead forearm thrown up beside the head as the rear hand drives
  in with a step), `headbutt` (from a two-handed hold on the head) and `teep` (the lead-leg push kick Muay Thai
  shares). Krav Maga's other tools are the strikes above, and they can be made from `krav` and `fence`.
- Boxing's defense and flash: `slip` (off the line to the outside), `weave` (a U under a hook), the `superman`
  punch and the spinning `backfist`.
- `axe-kick` (taekwondo: up high, down on the heel), Jeet Kune Do's `straight-lead` and `stop-kick` (a low
  stamp at the knee), and capoeira's `meia-lua` (a straight leg swept in a half moon) and `esquiva` (dropped
  low out from under a kick).
- Grappling: `sprawl`, the double-leg `shoot`, and sumo's `shiko` (the leg raised high and stamped) and
  `tsuppari` (open-hand thrusts, right, left, right).
- With a blade (`BLADE_MOVES`): the rising cut `rising`, the horizontal `sweep`, the fencing `lunge`, `parry` and
  `riposte` (a parry answered by a lunge), the full-turn `whirl`, and the Japanese `nukitsuke` (the draw cut),
  `chiburi` (the flick that shakes the blood off), `noto` (back into the scabbard) and `men` (the kendo strike to the head).
- With a bat (`BLADE_MOVES` too, as they need a weapon in the hand), made from `batter`: `swing` (the hands cocked
  back, a coil, then the hips driven round first, the shoulders after and the hands last: the bat is level and out
  across the plate at contact, about `t = 0.42`, sweeps round through the pitcher's side, and is carried up and back
  over the front shoulder; the feet stay put) and `bunt` (squared round to the pitcher, the bat held out level at the
  top of the zone, contact at about `t = 0.46`).

A move is made from its own stance, or from the one he is in if the move can be made from it (a punch from any
guard). With a two-handed weapon (or from kendo's, hasso's and jodan's guards) the left hand closes on the grip,
kept out of his body as it goes. The moves are written for any sword, the katana ([weapons](weapons.md#katana)) above all, and a two-handed blade is
taken in both hands from the guards that call for it.

**Bows** (`BOWS`, `style.bow` or `state.bow`): `rei` (a standing bow of about thirty degrees, hands sliding down
the thighs), `deep` (the formal bow, lower and held longer), `salute` (the fist in the palm at the chest, a nod)
and `zarei` (the kneeling bow, from seiza, the hands laid on the floor).

Kneeling, the hands are put where they rest rather than posed by turns and left to fall where they may: in `seiza`
palm down on the thighs, most of the way to the knee, the fingers turned in a little and the elbows out by the
sides; in `zarei` they leave the thighs, go up over the knees and come down flat on the floor before them, the
fingers turned in to make a triangle, the elbows out past the thighs, and come back the same way. Each arm reaches
its hand by its own two bones, worked out exactly (the elbow bending only as an elbow does, out toward a point
beside him; half of the hand's turn over taken by the forearm, half at the wrist), so the arms move smoothly however
the hand moves. The hand is then let down until the lowest of its heel, its thumb and its fingertips is just on
the floor, or on the thigh. How high the thigh stands, with what is worn on it, a figure can give in its style
(`lap`: over the line from the hip to the knee where the knuckles lie; `thigh`: that height a tenth of the way down
the thigh at a time, as the shonen does from his trousers); a human is taken to be 0.1 m.

**Dances** (`DANCES`, `style.dance` or `state.dance`, the `dance` clip):

- On the floor: `disco` (the full strut: the right hand thrown up high to the sky and slung down across to the
  floor, the left on the cocked hip; the forearms rolled round each other while stepping side to side; the fingers
  jabbed up overhead in turn with the knees popping in; and a spin on one foot that ends back pointing),
  `twist`, `robot` (square poses, snapped on), `moonwalk`, `sidestep` (a step-touch), `bounce` (loose knees on
  the beat), `sprinkler` (a hand behind the head, the other arm ticked round and swept back), `charleston`,
  `running-man`, `vogue` (sharp poses framing the face), `swim`, `headbang` (with air guitar), `salsa` (the basic
  step), `cabbage-patch`, `shimmy`, `cossack` (squatting, kicking out), `can-can`, `chicken` and `jig`.
- Breaking (`people/human/breaking.js`): `toprock` (the Indian step: a foot crossed in front as the arms are flung
  wide, and home as they cross on his chest), `six-step` (the feet running a circle round his hands), `coffee-grinder`
  (squatting, one leg swept right round him), `flare` (up on his hands, the legs swung round in a wide V), `windmill`
  (rolled round over his back and chest by the swing of his legs), `backspin`, `headspin`, `worm`, and two freezes,
  `baby-freeze` and `air-freeze` (upside down on one arm), each changing its legs over twice in its loop.

Each loops in exactly its own `period` of the clip's `time` (`speed` plays it faster or slower). Standing dances keep
their feet on the floor; those done on his back, head or chest (`ground: 'body'`) are laid on the floor by whatever of
him is lowest and kept over the spot; and the rest of the breaking (`ground: 'spots'`) is made from the floor up, his
hands and feet put at spots on it and the arms and legs bent to reach, so that what his weight is on does not slide. Longer dances are routines of parts cross-faded into each other.

Feet stay on the floor whatever the legs do (`plant` in martial.js): the hips are lowered or raised to put
the lowest sole on the ground, and a foot that is nearly down has its leg straightened to meet it, less and less
so the higher it is, so a kick's lifted foot is left alone. A woman's shorter legs are measured off
her skeleton, so every stance and kick fits her too. Hands take the shape the stance or move calls for
(`HAND_POSES`: fists, an open palm, `blade` for a knife-hand) unless something is held.

## Files

| File | What it is |
|---|---|
| `people/human/face.js` | Expressions, speech from words, and what a face does with its bones. |
| `people/human/muscles.js` | The muscles of the face: what moves skin and no bone. |
| `people/hero/mouth.js` | The heroes' teeth, gums and tongue, and their lips let apart. |
| `people/human.js` | `createHuman`: meshes, wardrobe, face, hands, holding, posing. |
| `people/human/skeleton.js` | Proportions, joints, bones and the skin-weight rules. |
| `people/human/data/base.js` | The baked body (generated by `scripts/bake-human.mjs`). |
| `people/human/data/female.js` | The woman's points and joints on the same mesh (`scripts/bake-human.mjs --female`). |
| `people/human/fit.js` | Carrying what is made on him onto her; cloth hung over her bust. |
| `people/human/basemesh.js` | Unpacks it; Catmull–Clark subdivision. |
| `people/human/head.js` | Eyes, tongue, the mouth's corners and lips. |
| `people/human/features.js` | The character creator's slots: what can be chosen, its options and defaults, and the MakeHuman targets each shape is made of. |
| `people/human/data/shapes.js` | The creator's shapes, baked (generated by `scripts/bake-human.mjs --shapes-only`). |
| `people/human/carry.js` | Carrying in the hands: the hand's frame, reaching a hand to a place and turning it, where a book is held to be read. |
| `people/human/clearance.js` | Keeping the arms out of the body: what they must clear, measured as he is shaped and dressed, and the turn that clears them. |
| `people/human/lap.js` | The hands laid on the thighs, sitting or kneeling: how high what is on the legs stands under them, how far out the elbows go, what may lie on him then. |
| `people/human/shape.js` | Puts the shapes on him: the skin, the joints, the eyes, and all that is worn or grown over the skin. |
| `people/hero/shape.js` | The heroes' sliders that no one sculpted: the fields that move the body, and all that is on it. |
| `people/hero/marks.js` | Makeup, freckles, lines, scars and ink on a hero's face, and the colors of the eyes and the brows. |
| `people/hero/cuts.js`, `strands.js` | The cuts grown on the heroes: where each grows and how it lies; the strands and the scalp they are painted with. |
| `people/human/hair.js` | Hair and beards: where each grows, its length and combing, the cards, the strand texture. |
| `people/human/teeth.js` | The teeth and gums, tooth by tooth, sized from average adult crowns. |
| `people/human/body.js` | Measuring the body: rays onto its skin, zones, skin weights for cloth, the feet. |
| `people/human/clothes.js` | The first wardrobe: briefs, sports bra, socks, t-shirt, jeans, sneakers, bomber; the patterns the rest are made from. |
| `people/human/outfits.js` | The later wardrobe: gi, suit, jackets, dresses and skirts, hats. |
| `people/human/shell.js` | Garments cut from the skin: outline, ease, drape, turned edges. |
| `people/human/textures.js` | Skin painted on the body's UVs, eyes, jersey, denim and sneakers. |
| `people/human/motion.js` | The clips. |
| `people/sling.js`, `people/sling/` | An instrument worn on a strap: where it hangs, the hands on it, the strap. |
| `people/drummer.js`, `people/singer.js`, `people/music.js` | Sitting at a drum kit and playing it; singing into a microphone; whichever of these somebody has. |
| `people/rider.js`, `people/sitting.js` | Riding a motorcycle ([Motorcycles](motorcycles.md)); what a rider and a drummer share. |
| `people/seat.js`, `diorama.js` | Seats on furniture, measured or said; what somebody can do with each thing in a scene, and putting them to it. |
| `people/human/curve.js` | Keyed motion played as one smooth curve through the keys. |
| `people/human/kit.js` | The modeling kit: grids, normals, assembly. |
| `people/athlete.js` | What the players and the referee share: the design and what changes it, on the heroes' bodies. |
| `people/athlete/body.js`, `cloth.js` | The measures the gear is made to, and the kit it is cut with: fields, cutting, linings, skin weights. |
| `people/athlete/outfit.js` | Finishes and weaves, making the pieces into meshes, and moving them with him. |
| `people/athlete/limbs.js`, `room.js` | Putting a hand or a foot where a play wants it, and keeping the arms out of what he wears. |
| `people/athlete/art.js` | Numbers, names and emblems. |
| `people/hero/piercings.js`, `tattoos.js` | The shonen figures' piercings and tattoos, on the heroes' faces and skin. |
| `people/athlete/male.js`, `female.js` | Bare arms and the portrait (generated by `scripts/hero/source/athlete-skin.mjs`). |
| `people/football.js` | `createFootballPlayer`: his teams and positions. |
| `people/football/ball.js` | How he holds, throws and catches a football. |
| `people/football/gear.js` | Every piece of the gear: its choices and colors, and how each is cut to the player. |
| `people/hockey.js` | `createHockeyPlayer`: his teams and positions, his stick, his puck and his gloves. |
| `people/hockey/plays.js`, `stance.js`, `stick.js` | What he does on the ice, as data; how he stands, skates and fights; how he handles the stick. |
| `people/hockey/gear.js` | Every piece of his gear. |
| `people/hockey/goalie.js`, `crease.js` | A goalie's gear; what he does in his crease, as data and as poses. |
| `people/figure-skater.js` | `createFigureSkater`: her looks and styles, and posing her. |
| `people/figure/plays.js`, `pose.js`, `gear.js` | Her tricks and attacks, as data; how a pose is put on her; her costume and skates. |
| `people/soldier.js`, `soldier/gear.js` | `createSoldier`: a soldier, his drill with a rifle, and what he wears. |
| `people/athlete/both.js` | Keeps both hands on what they hold while the arms are kept clear of the pads. |
| `people/referee.js` | `createReferee`: the referee of either game, giving signals. |
| `people/referee/gear.js`, `signals.js` | The stripes and the rest of the gear; the signals, as data. |
| `people/paint.js`, `people/accountant.js`, `people/senator.js`, `people/burnout.js` | `createPaintGuy`, `createAccountant`, `createSenatorBanhammer`, `createSenatorBurnout`: their colors and how their faces move. |
| `people/open-source-jesus.js` | `createOpenSourceJesus`: what of Paint Guy he is made of, his colors, and how his robe lies on a motorcycle. |
| `people/drawn.js`, `people/drawn/` | What those share: posing, holding and carrying; the watercolor, the pen, and their lines. |
| `people/shield.js` | A shield on the forearm, for every figure: where it goes, at his side and up before him. |
| `people/raise.js` | A sign on a stick, for every figure: held up over the head and facing forward, and brought down to swing. |
| `people/human/keep.js` | Keeping what is held, and the arms that hold it, out of him, with the least turn from where the move has them. |
| `people/shonen.js` | `createShonen`: the shonen fighter's parts, cel-shaded materials and ink lines, posing. |
| `people/shonen/hands.js` | His hand shapes (`SHONEN_HANDS`) and how each finger curls. |
| `people/shonen/customize.js` | What can be changed of a figure: colors, proportions, builds, outfits, pieces, and refitting the mesh to them. |
| `people/shonen/face.js` | The face shapes, noses, ears and face sliders, and the nose lines. |
| `people/shonen/collar.js` | The gi's collar, laid round the back of the neck from lapel to lapel. |
| `people/shonen/tracksuit.js` | The track suit, the stage clothes and the plain T-shirt and jeans, cut to a figure from its own parts. |
| `people/shonen/gear.js` | The angler's cap, glasses, vest and whistle, and the cigarette (`SHONEN_GEAR`). |
| `people/shonen/piercings.js` | The piercings (`SHONEN_PIERCINGS`): the jewelry, fitted to a figure's own face and ears. |
| `people/shonen/tattoos.js` | The tattoos (`SHONEN_TATTOOS`): what they are of, and laying them in a figure's skin. |
| `people/shonen/solids.js` | The balls, tubes and sheets that the gear, the clothes and the jewelry are made of. |
| `people/shonen/shoes.js` | The skate shoes (`SHONEN_SHOES`), cut to a figure's own feet. |
| `people/angling.js` | `createAngling`, `atHelm`: fishing with a rod, and driving a boat ([Boats and fishing](fishing.md)). |
| `people/shonen/pencil.js` | The pencil sketch's materials (`setDrawing`): wash, hatching, contours, lines. |
| `people/shonen/manga.js` | The manga panel's materials (`setDrawing('manga')`): blacks, screentone, feathering, lines. |
| `people/shonen/noir.js` | The noir drawing's materials (`setDrawing('noir')`): two tones in lamplight, grain, lines. |
| `people/shonen/noir-face.js` | The light traced from the male Angst's drawing, as distance fields (generated by `scripts/shonen/shade.py`). |
| `people/shonen/model_xx.js` | Model XX's data (generated). |
| `people/shonen/angst.js` | Angst presets, haircuts and older design names. |
| `people/shonen/angst_male.js`, `people/shonen/angst_female.js` | Both Angsts' data (generated). |
| `people/shonen/grip.js` | How he holds: the fist round a grip, each finger's curl to it, his arm's reach. |
| `people/shonen/data.js` | His baked parts, skeleton and weights (generated by `scripts/shonen/export.py`). |
| `people/shonen/heroine.js` | The heroine's, his female counterpart's (`export.py --figure heroine`), for `createShonen`'s `figure`. |

The asset viewer lists him, and her (**Human, female**), under **People**, with his wardrobe, colors,
what each hand holds (**Holds**: a weapon, a staff, the book open or shut, a hero, a planet or a coin; **Left
holds**: a second weapon to wield both, the book shut, a hero, a planet or a coin), the attack, his left hand and his face to set.
