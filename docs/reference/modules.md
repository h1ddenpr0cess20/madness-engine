# Module map

The engine is distributed as JavaScript ES modules. Import a module by its path under the package name:

```js
import { createStage } from 'madness-engine/stage';
import { World, createBall } from 'madness-engine/physics';
import * as GFX from 'madness-engine/gfx';
```

## Main entry points

| Import path | Purpose |
|---|---|
| `madness-engine/gfx` | Scene, geometry, material, texture, and math types. |
| `madness-engine/stage` | Renderer, scene, camera, lighting, and frame loop. |
| `madness-engine/physics` | Ball physics and collision worlds. |
| `madness-engine/input` | Keyboard, pointer, touch, and gamepad controls. |
| `madness-engine/gamepad` | The controller rules: buttons by place, dead zones, the active pad, button labels, rumble. |
| `madness-engine/audio` | Sound with no recordings: impacts, footsteps, blasts, weather, rooms, and places in the world. See [audio](audio.md). |
| `madness-engine/audio/band` | A rock band that plays and sings any arrangement. |
| `madness-engine/audio/motor` | Engines that run on the audio thread. |
| `madness-engine/effects` | Particles, weather, and visual effects. |
| `madness-engine/rain` | Rain and spray that catch the light of the scene's lamps. |
| `madness-engine/view` | Camera view helpers and coordinate conversion. |
| `madness-engine/director` | Says where the camera goes in a scene of people talking: shots by name, one side of the line, a clear view. See [filming a scene](director.md). |
| `madness-engine/people` | Human and robot characters. |
| `madness-engine/weapons` | Measured weapon factories and categories. |
| `madness-engine/instruments` | Instruments people can wear, sit at, play and sing into. |
| `madness-engine/props` | Shared props and prop factories. |
| `madness-engine/props/dice` | Dice definitions and constructors. |
| `madness-engine/vehicles` | Drivable vehicle models, a customizable [semi and its trailers](../semi.md), [motorcycles](../motorcycles.md), and fishing boats. |
| `madness-engine/fishing` | Rods and reels, lures, fish, and fishing line. |
| `madness-engine/wildlife` | [Birds and butterflies](../wildlife.md), true to their species and life-size. |
| `madness-engine/sketch` | Draws a whole scene in pencil. |
| `madness-engine/drawings` | Draws any model (a hero, a vehicle, a prop, an animal) in the shonen figures' drawings: cel, pencil, black-and-white pencil, manga and noir (`createDrawing`, `DRAWINGS`). |
| `madness-engine/print` | Prints models as a screen-printed poster, in three inks on a colored page (WebGL 2). |
| `madness-engine/printable` | Makes models into closed solids to 3D print, in millimeters on the plate, saved as 3MF or STL. See [3D printing](../3d-printing.md). |
| `madness-engine/engrave` | Prints models engraved like a banknote, in two inks and a bright one for what glows, with the lathe's fine lines to go behind them (WebGL 2). |
| `madness-engine/crosshatch` | Draws models in six colored pencils, crosshatched, on paper with or without a weave of its own (WebGL 2). |

## Submodules

Many systems expose smaller modules for focused imports. Examples include:

- `madness-engine/models/model` — sculpted model baking and instantiation.
- `madness-engine/models/rig` — skeleton and skinning utilities.
- `madness-engine/mesher` — low-level mesh building and batching.
- `madness-engine/flora/trees` — broadleaf trees and spruces of limbs and painted leaf cards.
- `madness-engine/props/glass-planets` — glass planet assets and their maps.
- `madness-engine/textures/wood` — shared wood texture materials.
- `madness-engine/flora/grove` — whole trees of the Ryukyus (Ryukyu pine, fukugi, Okinawan cherry, banyan, itajii): a grown skeleton with bark tubes and alpha-cut foliage cards, their textures painted in workers (`prepareTrees`), geometry from `treeGeometry` and materials from `treeMaterials`.

The rolling games' characters, scenery, venues, moods and bands, and the Moat series' buildings, are a package of their own: [Madness Classics](https://github.com/h1ddenpr0cess20/madness-classics).

The package export map is in `package.json`. Its wildcard subpath exports make source modules importable by path, but they do not create aggregate entry points for every directory. For example, import `madness-engine/models/model`, not `madness-engine/models`.

## Related documentation

- [Getting started](../guides/getting-started.md)
- [Stage and rendering](stage.md)
- [Physics](physics.md)
- [Input](input.md)
- [Graphics API](gfx.md)
