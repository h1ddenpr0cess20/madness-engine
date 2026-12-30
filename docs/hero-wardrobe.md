# Hero wardrobe

Both heroes have optional clothing packs exported directly from the Blender wardrobe scenes. The packs include the skinned surfaces, material groups, sparse shape changes, garment visibility rules and 21 looks. They depend on the corresponding hero modules in this checkout.

In the asset viewer, choose either hero under People and open **Style**. Select an outfit, switch individual items or change fabric colors. Save design and Load design preserve the choices. **Return to hero suit** switches back to the original suit. A previously saved design with its own Top selection enables the pack automatically when passed to createHero.

```js
import * as GFX from 'madness-engine/gfx';
import { createHero } from 'madness-engine/people';

const hero = await createHero(GFX, { figure: 'male', includeWardrobe: true });
hero.customize(hero.looks.Varsity);
hero.customize({ Bottom: 'Jeans', Eyewear: 'Dark acetate' });
hero.pose({ clip: 'front-kick', t: 0.47 });
// Add hero.group to a scene. Call hero.dispose() when finished.
```

Use Object.keys(hero.looks) for named outfits. Inspect hero.choices for the Top, Outer, Bottom, Footwear, Neck, Eyewear, Bag, Earrings and Wrist options. Calling hero.customize({ Top: hero.defaults.Top }) restores the suit while keeping body edits. Calling hero.reset() resets the whole design.

**Style → Outfits → Gi** equips the wrap jacket, training pants and bare feet together. Each is also a separate garment choice. The Gi jacket, Belt and Belt stripes controls use the existing Shirt, Tie and Accent colors in saved designs.

The pleated skirt includes fitted shorts that follow each thigh during kicks. Trouser and short hems have an inner lining. These pieces switch with the bottom and use its fabric color.

```js
hero.customize(hero.looks.Gi);
hero.setColors({ Tie: '#284b93' });
hero.livePose({ clip: 'roundhouse', t: 0.46 });
```

## Re-export

Run from the root of a checkout with the original src/people/hero/male.js and female.js. The exporter reads the original rig order and texture references. It writes only the two wardrobe modules. Give it the editable Wardrobe files. Keep the embedded control names, visibility drivers and panel presets when editing the clothing.

```
blender -b --factory-startup --python-exit-code 1 -P scripts/hero/source/export_wardrobe.py -- male-studio.blend src/people/hero
blender -b --factory-startup --python-exit-code 1 -P scripts/hero/source/export_wardrobe.py -- female-studio.blend src/people/hero
node --test test/hero.test.js test/hero-wardrobe.test.js test/hero-live.test.js
```

The [football player](people.md#football-player), the [hockey player](people.md#hockey-player) and the [referee](people.md#referee) borrow the bare arms and the portrait. Run `node scripts/hero/source/athlete-skin.mjs` after exporting to refresh them.

Both the suit and civilian faces use the same Cycles portrait bake. The 3072 px
skin atlas includes the default complexion, lip tint, freckles and beard shadow.
A baked normal map and an occlusion and roughness map add the pores, creases and lips
(see [How they are made](people.md#how-they-are-made)). The three iris maps use the same coordinates on each eye.
Skin dye, eye color, expressions and face shape remain adjustable in the engine.
To change the baked complexion, edit the defaults in `scripts/hero/source/portrait.py`
and make a new export before exporting the wardrobe.

The engine uses its standard material shader with the exported colors, roughness, texture references and metalness. Blender's procedural fabric grain, pinstripes and studio lighting remain in the authoring scenes. The two optional modules are about 36 MB each before HTTP compression. Games using the original default configuration load just the base hero. The viewer loads both the chosen character and that character's clothing pack.

## Build editable Blender scenes

From the repository root run `node scripts/hero/source/sample-actions.mjs BUILD`
where BUILD is an existing directory. This samples the human motion solver
and hand transforms for each rig. Keep both compressed JSON files beside
`tailor.py`. Regenerate these samples after changing the motion solver.
The same files supply the 32 standard actions for the base hero export.

Use the original Blender kit described in [People](people.md). Generate the two base scenes and the alternate hair scenes for the morph exporter. Run the following from a separate local build directory. Copy the Python files from `scripts/hero/source/` into that directory first. Replace SCENES with the directory containing the base and alternate hair scenes.

```
blender -b --factory-startup --python-exit-code 1 -P prep_groom.py -- SCENES
blender -b --factory-startup --python-exit-code 1 -P tailor.py -- SCENES/male.blend male-studio.blend
blender -b --factory-startup --python-exit-code 1 -P tailor.py -- SCENES/female.blend female-studio.blend
```

Each file contains the editable clothing, control object, fitted hair, original rig and named actions. Press Space to play the sword reel. For outfit and motion buttons run the embedded Wardrobe panel in the Text Editor, then open Wardrobe in the 3D View sidebar. The WARDROBE object's custom properties also work without running a script.

Use the armature's **Hair** color control for all nine Blender cuts. For a quick color check in Solid view, set Color to Material. Material Preview also shows the strand shading and transparency.
