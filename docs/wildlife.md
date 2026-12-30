# Birds and butterflies

Eight birds and eight butterflies, each a particular species at its own size, in meters. They are modeled in Blender's Python (`scripts/wildlife`) and come from `madness-engine/wildlife`.

```js
import * as GFX from 'madness-engine/gfx';
import { createBird, createButterfly } from 'madness-engine/wildlife';

const owl = await createBird(GFX, { kind: 'barn owl' });               // perched
const eagle = await createBird(GFX, { kind: 'bald eagle', pose: 'flying' });
const morpho = await createButterfly(GFX, { kind: 'blue morpho', pose: 'flying' });
scene.add(owl.group, eagle.group, morpho.group);

stage.run((dt) => {
  owl.update(dt);                     // breathes and looks about
  eagle.update(dt, { flap: 0.2 });    // 0 glides, 1 beats its wings in full
  morpho.update(dt);
});
```

**Wherever the butterflies are shown, their photographs' author must be named: see [below](#the-butterflies-photographs).**

They all face +z. They are life-size, so a scene measured in something other than meters should scale their `group`. Look at them closely with a camera whose near plane is near enough.

## Birds

![The eight birds](wildlife-birds.jpg)

`createBird(GFX, { kind, pose })`, where `pose` is `'perched'` or `'flying'`.

| `kind` | Species | Wingspan | Wingbeats a second |
|---|---|---|---|
| `cardinal` | Northern cardinal (*Cardinalis cardinalis*), male | 27 cm | 10 |
| `blue jay` | Blue jay (*Cyanocitta cristata*) | 38 cm | 6 |
| `robin` | American robin (*Turdus migratorius*) | 37 cm | 8 |
| `kingfisher` | Common kingfisher (*Alcedo atthis*) | 24 cm | 11 |
| `hummingbird` | Ruby-throated hummingbird (*Archilochus colubris*), male | 10 cm | 53 |
| `macaw` | Scarlet macaw (*Ara macao*) | 101 cm | 4.5 |
| `barn owl` | Barn owl (*Tyto alba*) | 92 cm | 3.6 |
| `bald eagle` | Bald eagle (*Haliaeetus leucocephalus*), adult | 201 cm | 2.8 |

The wingbeats are typical figures, not measurements.

Each is built feather by feather over a lofted body: thousands of contour feathers that follow the body and take their color from where they grow, and ten primaries, the secondaries and the tail feathers, each painted with its own markings, shaft and barbs. To place a branch in a perched bird’s feet, run a cylinder along x with radius `r = bird.info.stand.round` and center it at `(0, -r, 0)` in the bird’s group.

- `update(seconds, { flap })` advances the animation. Set `flap` between 0 (glide) and 1 (full stroke). In flight the wrists fold on the recovery stroke and the tail balances the body. The hummingbird sweeps its wings in a shallow figure eight. A perched bird breathes, blinks and glances around while keeping its grip.
- `look(yaw, pitch)` has it look somewhere, in radians; `look()` lets it look where it likes.
- `bones` includes `body`, `head`, `tail`, `lid left` and `lid right`. Flying birds also have `arm`, `forearm` and `hand` bones on each side.

The two poses are separate models: a wing does not fold from one to the other.

## Butterflies

![The eight butterflies (wings after photographs by Didier Descouens, CC BY-SA 4.0)](wildlife-butterflies.jpg)

`createButterfly(GFX, { kind, pose })`, where `pose` is `'open'`, `'closed'` or `'flying'`; `setPose(pose)` changes it, and `setWings(open)` puts the wings anywhere from shut (0) to spread (1).

Their wings are cut from photographs of museum specimens, above and below, and measured by the scale in each. The strip of each wing that the other covers in the photographs is filled in from beside it. The bodies are modeled to the specimens' and colored from them: compound eyes, palps, a coiled tongue, clubbed antennae, a furred thorax and a ringed abdomen. The brush-footed butterflies stand on four legs, with the first pair held to the chest, and the swallowtail family on six, as they do in life.

At rest, `update(seconds)` makes the butterfly fan its wings occasionally. In flight the forewing leads the hindwing, the abdomen balances the stroke and the legs trail behind. Calling `setPose` resets the animation and all body parts to the start of the selected pose. For a fixed wing angle, call `setWings` after advancing the clock.

`bones` are `body`, `head`, `abdomen`, `fore` and `hind` wings, and `leg 1` to `leg 3`, `left` and `right`.

### The butterflies' photographs

All sixteen are by Didier Descouens, of specimens in the Muséum de Toulouse, from Wikimedia Commons, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

| `kind` | Species | Photographs |
|---|---|---|
| `monarch` | Monarch (*Danaus plexippus*) | [above](https://commons.wikimedia.org/wiki/File:Danaus_plexippus_MHNT_dos.jpg), [below](https://commons.wikimedia.org/wiki/File:Danaus_plexippus_MHNT_ventre.jpg) |
| `peacock` | European peacock (*Aglais io*) | [above](https://commons.wikimedia.org/wiki/File:Paon-du-jour_MHNT_CUT_2013_3_14_Cahors_Dos.jpg), [below](https://commons.wikimedia.org/wiki/File:Paon-du-jour_MHNT_CUT_2013_3_14_Cahors_Ventre.jpg) |
| `blue morpho` | Blue morpho (*Morpho menelaus*), male | [above](https://commons.wikimedia.org/wiki/File:Morpho_menelaus_huebneri_MHNT_Male_Dos.jpg), [below](https://commons.wikimedia.org/wiki/File:Morpho_menelaus_huebneri_MHNT_Male_ventre.jpg) |
| `scarce swallowtail` | Scarce swallowtail (*Iphiclides podalirius*), male | [above](https://commons.wikimedia.org/wiki/File:Iphiclides_podalirius_MHNT_CUT_2013_3_9_Male_Dos_Cahors.jpg), [below](https://commons.wikimedia.org/wiki/File:Iphiclides_podalirius_MHNT_CUT_2013_3_9_Male_Ventre_Cahors.jpg) |
| `red admiral` | Red admiral (*Vanessa atalanta*) | [above](https://commons.wikimedia.org/wiki/File:Vanessa_atalanta_MHNT_CUT_2013_3_14_Grisolle_Dos.jpg), [below](https://commons.wikimedia.org/wiki/File:Vanessa_atalanta_MHNT_CUT_2013_3_14_Grisolle_ventre.jpg) |
| `apollo` | Small apollo (*Parnassius phoebus*), female | [above](https://commons.wikimedia.org/wiki/File:Parnassius_phoebus_MHNT_CUT_2013_3_6_Arvieux_female_dos.jpg), [below](https://commons.wikimedia.org/wiki/File:Parnassius_phoebus_MHNT_CUT_2013_3_6_Arvieux_female_ventre.jpg) |
| `glassy bluebottle` | Glassy bluebottle (*Graphium cloanthus*) | [above](https://commons.wikimedia.org/wiki/File:Graphium_cloanthus_MHNT_dos.jpg), [below](https://commons.wikimedia.org/wiki/File:Graphium_cloanthus_MHNT_ventre.jpg) |
| `emerald cattleheart` | Emerald-patched cattleheart (*Parides sesostris*) | [above](https://commons.wikimedia.org/wiki/File:Parides_sesostris_MHNT_dos.jpg), [below](https://commons.wikimedia.org/wiki/File:Parides_sesostris_MHNT_ventre.jpg) |

They were cut out, the one from below was mirrored and laid over the one from above, their light was evened, and the wings were laid out in one picture. **The wings' pictures (`src/wildlife/data/*-pictures.js` of the butterflies, and `scripts/wildlife/specimens`) are adaptations, under the same license: keep this attribution with them, and share changes to them alike.** The birds use no photographs.

## Watching a wingbeat

The asset viewer reframes a butterfly when you change clips. The closed pose shows the underside of its wings in profile. At normal playback speed, the viewer and its animation GIFs slow fast strokes to show at least five frames per beat. This keeps the wings visible even when the frame rate matches the wingbeat frequency. In a game, `update(seconds)` always follows the elapsed time you pass in.

## What it costs

A bird is 61 000 to 157 000 triangles and a butterfly 79 000 to 128 000, for looking at closely. That is far too many for a flock; use a few, or something simpler far away. Every part is rigid on one bone, so moving them costs next to nothing, and copies of a kind share geometry and pictures. Each species is a module of its own (2 to 10 MB), fetched when it is first asked for.

## Building them

```sh
pip install bpy numpy scipy pillow
python scripts/wildlife/export.py "barn owl" monarch        # the engine's modules; all of them with no names
python scripts/wildlife/export.py --blend out "barn owl"    # a .blend and a .glb, with every pose, rigged
python scripts/wildlife/studio.py "barn owl" perched owl.png 20 5 2.5    # a picture: azimuth, height, how close
```

`birds.py` says what each bird is built like and how it is colored, `bird.py` builds one, `plumage.py` paints the feathers; `register.py` prepares a specimen's photographs and `butterfly.py` builds from them.
