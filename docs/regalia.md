# Regalia and tournament harness

The models in the asset viewer under Props → Regalia use meters and face +z. Load only what you need.

```js
import * as GFX from 'madness-engine/gfx';
import { createThrone, createCrown } from 'madness-engine/props/regalia';
import { createDuelist } from 'madness-engine/people/duelist';

const throne = await createThrone(GFX, { scale: 1.1, colors: { wood: '#382119', velvet: '#681725' } });
throne.setColors({ gold: '#e0b869', iron: '#2a303e', gem: '#007799' });
const crown = await createCrown(GFX, { style: 'thorn', colors: { gem: '#aa0011' } });
const knight = await createDuelist(GFX, {
  figure: 'male', hair: false, beard: 'full', scar: 'brow',
  armor: { plate: '#46566c', trim: '#ca9942', leather: '#412d22', mail: '#292a31', cloth: '#903644' },
});
```

Add each group to the scene. The throne starts on the ground and the crown starts at the base of its band. Crown styles are dawn, thorn and oath. The dark iron channel is specific to thorn. Change group transforms freely, use setColors for finishes and dispose each instance after use. The court arcade and brazier have the same interface.

The duelist uses the hero API with a replacement harness on the exact topology of the base suit. Keep the base suit active and the superhero accessories off. Select a figure at construction. The harness uses the same weights on both sides of a material seam. Its fluting is part of the skin, so the metal flexes on a bend. Test each design with its grips and poses. The football player's plate remains a separate uniform.

Rebuild from the repository root with Node 22.12+ and Blender 4.3.

```sh
node scripts/regalia/forms.mjs .work/last-court
blender -b --factory-startup --python-exit-code 1 -P scripts/regalia/forge.py -- .work/last-court
node --test test/regalia.test.js
```

The recipe writes scripts/regalia/Regalia.blend and gzip-backed ES modules. Edit the recipe to retain changes on regeneration. The valley panorama is separate original background art.
