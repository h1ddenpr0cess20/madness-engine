# Zenith wardrobe playback

Solan and Vesper have optional clothing packs exported directly from the Blender 4.3 wardrobe scenes. The packs include the skinned surfaces, material groups, sparse shape changes, garment visibility rules and ten looks. They depend on the corresponding Zenith hero modules in this checkout.

In the asset viewer, choose either hero under People and open **Style**. Select an outfit, switch individual items or change fabric colors. Save design and Load design preserve the choices. **Return to hero suit** switches back to the original suit. A previously saved design with its own Top selection enables the pack automatically when passed to createZenithHero.

```js
import * as GFX from 'madness-engine/gfx';
import { createZenithHero } from 'madness-engine/people';

const hero = await createZenithHero(GFX, { name: 'solan', includeWardrobe: true });
hero.customize(hero.looks.Varsity);
hero.customize({ Bottom: 'Jeans', Eyewear: 'Dark acetate' });
hero.pose({ clip: 'front-kick', t: 0.47 });
// Add hero.group to a scene. Call hero.dispose() when finished.
```

Use Object.keys(hero.looks) for named outfits. Inspect hero.choices for the Top, Outer, Bottom, Footwear, Neck, Eyewear and Bag options. Calling hero.customize({ Top: hero.defaults.Top }) restores the suit while keeping body edits. Calling hero.reset() resets the whole design.

## Re-export

Run from the root of a checkout with the original src/people/zenith/solan.js and vesper.js. The exporter reads the original rig order and texture references. It writes only the two wardrobe modules. Give it the editable Wardrobe files. Keep the embedded control names, visibility drivers and panel presets when editing the clothing.

```
blender -b --factory-startup --python-exit-code 1 -P scripts/export_wardrobe.py -- Solan-Wardrobe.blend src/people/zenith
blender -b --factory-startup --python-exit-code 1 -P scripts/export_wardrobe.py -- Vesper-Wardrobe.blend src/people/zenith
node --test test/zenith.test.js test/wardrobe.test.js
```

The engine uses its standard material shader with the exported colors, roughness, texture references and metalness. Blender's procedural fabric grain, pinstripes and studio lighting remain in the authoring scenes. The two optional modules are about 21 MB each before HTTP compression. Games using the original default configuration load just the base hero. The viewer loads both the chosen character and that character's clothing pack.

## Build editable Blender scenes

Use the original Zenith Blender kit described in [People](people.md). Generate the two base scenes and the alternate hair scenes for the morph exporter. Run the following from a separate local build directory. Copy the three Python files from `scripts/zenith/` into that directory first. Replace SCENES with the directory containing the base and alternate hair scenes.

```
blender -b --factory-startup --python-exit-code 1 -P prep_groom.py -- SCENES
blender -b --factory-startup --python-exit-code 1 -P tailor.py -- SCENES/male.blend Solan-Wardrobe.blend
blender -b --factory-startup --python-exit-code 1 -P tailor.py -- SCENES/female.blend Vesper-Wardrobe.blend
```

Each file contains the editable clothing, control object, fitted hair, original rig and named actions. For named outfit buttons run the embedded Wardrobe panel in the Text Editor, then open Wardrobe in the 3D View sidebar. The WARDROBE object's custom properties also work without running a script.
