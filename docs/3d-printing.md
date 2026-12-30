# 3D printing

Any model of the engine's can be printed: a hero in the pose you choose, a prop, a car, one of Madness Classics' cast. `madness-engine/printable` turns what is drawn into one closed solid in millimeters, standing on the plate, and saves it as **3MF** (what Bambu Studio prefers) or **STL** (what every slicer opens).

It was made for a Bambu Lab P1S (a 256 × 256 × 256 mm plate, a 0.4 mm nozzle), and works the same for the X1, the A1 and other printers.

## Why a game model needs changing first

A model made for a screen only has to look right. A printer needs a solid it can fill, and game models are rarely that:

- **Parts pass through one another.** A sleeve goes into an arm, a helmet over a head. A printer needs one surface round the whole thing.
- **Some parts are open sheets** with no inside: a cape, a card of hair. Some are thinner than the nozzle: a strand, a blade's edge.
- **Sizes are in the game's units**, and a person stands up the engine's y, where a printer's up is z.
- **A person stands on two small feet.** On the plate they would come loose, or fall over as the nozzle pushes them.

So the exporter fills the model in on a fine grid and draws one new surface round it all:

| What it does | Why |
|---|---|
| Joins every part into one closed solid (every edge between exactly two triangles, all facing out) | So the slicer has nothing to repair |
| Makes everything at least `wall` thick (0.8 mm, two lines of a 0.4 mm nozzle) | A sheet becomes a plate, a strand something that can print |
| Scales it to `size` mm, its longest side (100) | Real-world size |
| Turns it z up, its front to the printer's front, its middle over the plate's | It lands where it should |
| Cuts the bottom flat, and gives a round stand to what stands on a little of itself (`base: 'auto'`) | It stays on the plate |
| Or puts one plinth under all of it (`base: 'plinth'`) | A scene of many things prints as one piece |
| Fills what is closed inside (an eye in its socket) | No hollows the slicer would have to guess at |
| Leaves out what is hidden, glows, decals, see-through surfaces, and eyelashes | They are light or too fine to print |
| Prints a cut-out card (a tree's leaves, a pine's needles) as its picture's shape, not its square, its leaves closed into the outline of their spray | Trees that look like trees |
| Joins a piece that floats free (a cluster of leaves off its twig) to the rest by a thin strut, when it is within 8 mm | Nothing comes loose on the plate |
| Smooths out the little steps the grid leaves along crisp edges (`smoothing`), and leaves the bottom and the stand as they are | Surfaces that print smooth, without rounding off the face |
| Makes the triangles fewer where the surface is flat, while it moves less than 0.03 mm | Files that open fast; a person is about 300 000 triangles |

The pose printed is the pose it is in. Colors are not kept: it is one solid, to print in one filament (see below to paint it in more).

## Saving a model to print

### In the asset viewer

1. Start the viewer: `cd examples/asset-viewer && npm install && npm run dev`, and open the address it prints.
2. Choose the model. For a person, pick a clip under **Preview** and **Pause** it at the pose you want.
3. Open **View**, then **3D print**. Set the **Size** in millimeters (its longest side), the **Detail**, the **Smoothing** and the **Base**. For a sculpted model (a chair, a Classics character), set **Model → Detail** to **Print (2×)** first, so it is meshed finely enough.
4. Press **Save .3mf**. It takes some seconds; the line under the buttons says how big it came out and anything to know.

### A whole scene, in the scene builder

The asset viewer has a second page for putting things together: **Scene builder**. Switch between the two pages with the tabs at the top left of either one (or open `scene.html`).

1. Pick things from the list on the left: each is put down near the middle. Click one to choose it, drag it to move it, Shift-drag (or <kbd>Q</kbd>/<kbd>E</kbd>) to turn it, and set its size, tip and lean on the right. What is put on something else comes to rest on its top: a book on a table, a person on a podium (**Rest on what is under it**).
2. For a person, choose what they do under **Use**: sit on a chair, a bench, a stool or anything with a seat, ride a motorcycle, drive a truck or ride along in it, play the drums, a guitar or a bass, sing into a microphone, or stand on something; and what each hand holds (a sword, a ball, a coin: anything small enough). A book is read open in both hands, or carried shut in one; sat down with one open, they read it. Things the viewer shows big on their shelves are held at the size its people hold them: a book 20 cm high, a coin 25 mm across, a bowling ball at its real size. If a seat is the wrong size for its sitter (the sculpted props are smaller than the people), **Make the seat fit** sizes it to them. Choose the **Pose** and the **Moment** of it to print.
3. To pose a person any way you like, open **Pose by hand**: pick a **Joint** (head, neck, chest, waist, hips, and each shoulder, upper arm, forearm, hand, thigh, shin and foot), or double-click it on the figure, and turn it **Forward / back**, **Twist** and **Side to side**. The turns go on top of the pose and of what they are doing, so start from the nearest one (sitting, riding, reading) and change what you want; what they hold goes with the hand. The people that have hand shapes (Captain Claude, the human, the robot, the athletes) can also have each empty hand made into a fist, a point, an open hand and so on. **Reset this joint** and **Reset the whole pose** take the turns off. The pose is kept with the scene and is what is printed.
4. For the sculpted props, set **Sculpted detail** to **Print (2×)**.
5. Under **3D print**, set the size of the whole scene and keep **Base** at **One plinth under it all**: every person and thing is joined to one slab (a rounded rectangle, a disc, or the outline of the scene from above), so it all prints, and comes off the plate, as one piece. The line under the buttons says how many pieces it came out as: anything that touches neither the plinth nor anything on it (a thing put in the air) is a piece of its own.

The scene is kept in the browser as you go; **Save scene** and **Open scene** keep it as a file.

### From the command line

```sh
node scripts/print-model.mjs hero                                   # the hero, 100 mm tall: hero.3mf
node scripts/print-model.mjs heroine --clip stance --t 0.4 --size 150
node scripts/print-model.mjs src/props/chair.js --size 80
node scripts/print-model.mjs ../madness-classics/src/props/pumpkin.js jack --size 80
node scripts/print-model.mjs src/vehicles/index.js createCar --options '{"kind":"pickup"}' --size 120
node scripts/print-model.mjs ../madness-classics/src/characters/punk.js --clip walk --t 0.25
```

It takes a module and the export to print (a definition, a function `(GFX, options)` that makes the thing, or a GFX object; `TABLE.name` for one of a table). Options: `--size` or `--height` (mm), `--detail standard|fine|finest`, `--smoothing off|low|medium|high`, `--base auto|stand|flat|none`, `--wall` (mm), `--bake` (how finely a sculpted model is meshed first: 2), `--step` (mm, in place of `--detail`), `--clip` and `--t` (the pose), `--options` (JSON, for the function), `--stl`, `--out`.

**Madness Classics:** its models are reached the same way, by their file. The script gives them this engine, so the Classics checkout needs nothing installed.

### In code

```js
import * as GFX from 'madness-engine/gfx';
import { createHero } from 'madness-engine/people';
import { makePrintable, to3MF, toSTL } from 'madness-engine/printable';

const hero = await createHero(GFX);
hero.pose({ clip: 'stance', t: 0.3, time: 0.3 });
const solid = makePrintable(hero.group, { size: 120 });
solid.report;   // { size: [x, y, z] mm, volume (mm³), triangles, pieces, floating, watertight, outward, base, notes, … }
const file = await to3MF(solid, { name: 'hero' });   // Uint8Array
```

`makePrintable(object, options)` takes `size`, `height` or `scale` (mm a unit), `detail`, `smoothing`, `step`, `wall`, `base` (`'auto'`, `'stand'`, `'flat'`, `'plinth'`, `'none'`), `stand` (`{ thickness: 3, margin: 4 }`), `plinth` (`{ thickness: 3, margin: 4, shape: 'rect' }`, or `'round'` or `'hull'`: one slab under everything, for a scene), `flat` (how much of the bottom is cut away), `at` (where its middle goes on the plate), `tolerance` (how far the fewer triangles may stray; 0 keeps them all), `crumbs` (pieces smaller than this many mm³ are left out: 1), `foliage` (`{ close: 0.6, open: 0.3 }`, below), `fasten` (how far in mm a floating piece may be to get a strut: 8, or 0 for none), `budget` (most triangles: a million) and `skip(mesh)` (more to leave out). The parts are there on their own as well: `gather`, `solidify`, `smooth`, `simplify`, `checkSolid`, `toSTL`, `to3MF`.

## Detail and smoothing

The two settings that decide how it looks:

| Detail | Grid step at 100 mm | A hero takes | Triangles |
|---|---|---|---|
| Standard | 0.33 mm | about 11 s | about 225 000 |
| **Fine** (the default) | 0.22 mm | about 25 s | about 310 000 |
| Finest | 0.17 mm | about 40 s | about 420 000 |

A finer grid keeps more: the eyelids, the lips, the gaps between fingers. Past Finest a 0.4 mm nozzle shows no more, but a 0.2 mm one would.

**Smoothing** takes out the steps, a grid step high, that the grid leaves where the model's surface is crisp: along a rim of armor, the edge of a cape, a car's panels. Each round of it reaches about a grid step, so it takes out the steps and leaves the model's own shapes, which are many steps across; the finer the grid, the less of the model it touches. *Low* is 3 rounds, *Medium* (the default) 6, *High* 12. *Off* leaves the grid's surface as it is. The flat bottom and the stand are never smoothed.

Everything is also made half the `wall` fuller (0.4 mm at the default 0.8). That is what turns capes and hair into something printable and joins a suit to the body under it; a smaller wall keeps more of the finest detail, if your nozzle can print it.

## Printing it on the P1S, the first time

1. **Open it.** In Bambu Studio, *File → Import → Import 3MF/STL* (or drag the file in). If it asks whether to load it as one object, say yes.
2. **Choose the printer and the filament.** Top left: *Bambu Lab P1S 0.4 nozzle*, plate *Textured PEI* (or whichever came with it), and the filament you loaded (*Bambu PLA Basic* is the easiest to start with).
3. **Look at it on the plate.** It should sit in the middle, flat side down. If it is too big, select it and set the size in the *Object* panel on the right (keep *Uniform scale* on).
4. **Supports.** A person's arms, a cape, a chin and the brim of a hat hang over air, and plastic cannot be laid on nothing. In *Support*, turn on *Enable support* and pick type **tree(auto)**: it grows thin branches that come off easily. The exporter's notes say when parts float altogether.
5. **Quality.** The *0.20mm Standard* profile is fine for a first print. For a small figure (under about 80 mm), *0.12mm Fine* shows the face better, and takes longer.
6. **Slice**, top right. The preview shows every layer and how long it will take: a 100 mm figure is roughly 3 to 5 hours.
7. **Print.** Send it to the printer (*Print plate*), over the network or on the microSD card. Watch the first layer go down: it should be flat and stuck. If it is not, clean the plate with dish soap and water (no fingers on it after), and try again.
8. **Afterwards**, let the plate cool and flex it to take the print off. Pull the supports away with pliers or a flush cutter.

**More than one color.** With an AMS, use Bambu Studio's paint tool (*Color painting*, the brush on the left) to paint the solid in up to four filaments before slicing.

## Trees and other cut-out cards

A game draws a tree's leaves as flat cards, each a picture of a spray of leaves or a brush of needles whose clear parts are not drawn. The exporter reads each card's picture and prints only its solid parts, with their edges where the picture has them.

A leaf shrunk with its tree to sit on a desk is a few hundredths of a millimeter across, too small to print alone. So each card's picture is first made printable at the size it will print (`foliage`): gaps between its leaves narrower than `close` (0.6 mm) are filled, and strands thinner than `open` (0.3 mm) are taken off. A pine prints as its pads of needles, a fukugi as its leaves, a spruce as its feathered boughs. Clusters left floating clear of their twig get a strut to the nearest branch.

A tree is a lot of surface: expect a minute or two to make one, and up to the budget of a million triangles. Turn on tree supports in Bambu Studio: the crown hangs over air.

## Limits

- Detail finer than the grid's step (the size / 450 at Fine: a fifth of a millimeter for 100 mm) is softened, and every surface is made about half the wall fuller.
- Detail that is only painted on (skin pores, the weave of cloth, from texture and normal maps) is not in the shape, so it does not print; at figure sizes it would be finer than the nozzle anyway.
- A model whose parts are open sheets that leave big gaps (more than a couple of millimeters at the printed size) can come out hollow there. The report says if it is not one closed piece.
- Hair and capes print as the shapes they are drawn as, thickened: a bob of hair cards becomes a helmet of hair.
- It takes a few seconds for a prop and 10 to 40 for a person, by the detail (in the viewer, off the page's thread).
- Bits smaller than 1 mm³ that would print on their own are left out: they would only come loose.
- A cut-out card's picture is read where the page can read it: always for the engine's own trees, and for a picture drawn on a canvas in the browser. One it cannot read prints as its whole card.
