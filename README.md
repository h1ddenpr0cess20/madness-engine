# Madness Engine

Madness Engine is a reusable JavaScript engine and shared asset library for browser-based games. It grew out of the Madness games, bringing their renderer, physics, game systems, tools, and accumulated art assets into one place so projects can build on the same foundation instead of maintaining separate copies.

The engine is made of small ES modules. A game imports the systems and assets it needs, and can combine them with its own code and content. The renderer uses **WebGPU** when available and falls back to **WebGL 2**.

## What it provides

Madness Engine covers the common parts of a 3D game, from drawing and simulation to the content used to build a world.

| Area | Included systems |
|---|---|
| **Rendering** | The engine's graphics API, WebGPU/WebGL 2 renderers, materials, lighting, shadows, transmission, and instancing. |
| **Simulation** | Ball physics, collision against world geometry and moving objects, rolling behavior, and shared world utilities. |
| **Game framework** | Stage setup, cameras and views, keyboard/mouse/touch/gamepad input, browser storage, and common game settings. |
| **Audio and effects** | Procedural audio (impacts by material, engines, weather, rooms, 3D sound, and a band), particle effects, and weather. |
| **Environment** | Ocean, river and sky systems, film treatments, and lighting setups. |
| **Modeling tools** | Signed-distance-field modeling, skeletons, skinned models, animation, background baking, and a low-poly mesher for building geometry. |

These systems are intended to work together, but they are not tied to one game structure. Projects can use the full stage and rendering setup or import individual modules where that makes more sense.

## Shared asset library

The engine also collects reusable content created across the games. Assets are organized by type rather than by the project they originally came from, which makes it possible to use the same content in different games.

| Asset area | Contents |
|---|---|
| **People** | Heroes, athletes, a soldier, robots and drawn figures, with their clothing, gear and animation. |
| **Heroes and props** | Playable rolling characters, dice, weapons, pickups, furniture, and general-purpose props. |
| **The semi** | A highway tractor with its engine, cab and sleeper, and a van, refrigerated or flatbed trailer, customizable and drivable ([guide](docs/semi.md)). |
| **Boats and fishing** | Eight fishing boats with a choice of motors, rods and reels, lures, freshwater fish, and an angler ([guide](docs/fishing.md)). |
| **Tank** | A main battle tank with a turret, gun and tracks that move (`createTank` from `madness-engine/vehicles`). |
| **Motorcycles** | A classic V-twin cruiser and a custom chopper, with their parts, paint and engines to choose, that every character can ride ([guide](docs/motorcycles.md)). |
| **Birds and butterflies** | Eight species of each, life-size, perched and in flight ([guide](docs/wildlife.md)). |
| **Flora** | Whole trees. |
| **Textures and materials** | Surface painters, floors and walls, foliage, facades, roofing, roads, reflective rooms, and skies. |

The library is intentionally shared: a project can use an existing character, prop, texture, or environment instead of creating and maintaining another copy.

The [library catalog](docs/library.md) lists the shared props, heroes and textures. It does not inventory every engine module or every standalone asset.

### Madness Classics

The assets of the games the engine grew out of are a package of their own, **[Madness Classics](https://github.com/h1ddenpr0cess20/madness-classics)**: the rolling games' characters, venues, moods, bands and pickups, and the Moat series' buildings and trees. A game that imported them from `madness-engine` keeps working on the engine it has installed; to update it, run that repository's `scripts/migrate.mjs` on the game.

## Installation

Install the repository from GitHub:

```sh
npm install github:h1ddenpr0cess20/madness-engine
```

Madness Engine is distributed as plain JavaScript ES modules. It has no separate build step; the consuming game can bundle the modules with Vite.

## Using the engine

Import the modules a game needs. For example:

```js
import * as GFX from 'madness-engine/gfx';
import { createStage } from 'madness-engine/stage';
import { World, createBall, stepBall } from 'madness-engine/physics';
import { createMarble } from 'madness-engine/heroes/marble';
import { createHero } from 'madness-engine/people/hero';
```

A stage brings together the renderer, scene, camera, and lighting. The physics, input, audio, effects, modeling tools, and asset libraries can be used alongside it or independently.

## 3D printing

Any model can be printed: a hero in the pose you choose, a prop, a vehicle, a Madness Classics character. `madness-engine/printable` makes it into one closed solid in millimeters, on a stand if it would fall over, and saves it as a 3MF (for Bambu Studio) or STL file. Its parts are joined, sheets like capes are given a printable thickness, the grid's little steps are smoothed out while the face and fingers keep their detail, trees' leaf cards print as their leaves (not as squares), and it is turned z up and set down in the middle of the plate.

- **In the asset viewer:** pick the model (pause a person at the pose you want), open **View → 3D print**, set the size in millimeters (and the detail and smoothing, if you like), press **Save .3mf**.
- **A whole scene:** the asset viewer's **Scene builder** puts as many people and props together as you like (sat on chairs and benches, riding motorcycles, at the wheel of a truck, holding swords), poses each person joint by joint, and saves all of it as one piece on a plinth.
- **From the command line:** `node scripts/print-model.mjs hero --size 120`, or any model's file and export, such as `node scripts/print-model.mjs src/props/chair.js`.

Then open the file in Bambu Studio, turn on tree supports, slice, and print. The [3D printing guide](docs/3d-printing.md) goes through it step by step for a first print on a Bambu Lab P1S.

## Examples

The repository includes working projects that demonstrate different parts of the engine.

- **[Starter game](examples/starter/)** — A small playable project with a board, marble, moving character, collectibles, effects, and sound. It is the best starting point for a new game.
- **[Showdown](examples/showdown/)** — Captain Claude vs. Ram Stealin' Sam: a one-minute film played by the engine and finished in Blender.
- **[Training Montage](examples/training-montage/)** — Captain Claude trains to a beat with no end, printed as a three-ink poster. Write his combos, change his workout, or leave it streaming.
- **[Past Due](examples/past-due/)** — Ram Stealin' Sam holds his fortified compound against everybody he owes: an endless siege engraved like a banknote, fought with keys, buttons or orders on a grid, to live music.
- **[Up Late](examples/up-late/)** — Angst cannot sleep, and it is 2005: cigarettes, a tube television, an away message, an open fridge. An endless night of it, cut to a dusty loop.
- **[Pencil Band](examples/pencil-band/)** — A five-piece manga band in colored pencil that plays its songs note for note under stage lights, with a track list, a song maker and a wardrobe.
- **[Night Rain](examples/night-rain/)** — A wet square after dark to look at light in: lit mist and shafts, puddles that reflect, rain in the lamps, motion blur and a graded picture, each with its own switch.
- **[Asset viewer](examples/asset-viewer/)** — A browser-based way to inspect the engine's assets, and a scene builder (`scene.html`) for putting them together and printing them as one.

Run the starter example:

```sh
cd examples/starter
npm install
npm run dev
```

The other examples are standalone projects and have their own package files and run instructions.

## Documentation

The README describes the project and its main parts. Practical guides, API references, asset specifications, and development workflows are organized in the **[documentation index](docs/README.md)**.

- **[Getting started](docs/guides/getting-started.md)** — Create a stage, run the frame loop, and add physics.
- **[API references](docs/reference/)** — Stage, graphics, physics, input, and module imports.
- **[Library catalog](docs/library.md)** — The shared props, heroes and textures.
- **[Adding an existing game to the engine](https://github.com/h1ddenpr0cess20/madness-classics/blob/main/docs/dropping-in.md)** — Integration and migration process.
- **[People and characters](docs/people.md)** — New games use the hero-based people (`createHero`, `createFootballPlayer` and the other athletes), not the older `createHuman`. Human models, clothing, animation, the heroes [Captain Claude and Lovelace](docs/people.md#heroes), their [masks](docs/people.md#masks) and [flight](docs/people.md#flight), the villain [Ram Stealin' Sam](docs/people.md#ram-stealin-sam), a [football player](docs/people.md#football-player) and a [figure skater](docs/people.md#figure-skater), a [hockey player](docs/people.md#hockey-player), [referees](docs/people.md#referee) and a [ballplayer in a spacesuit](docs/people.md#spaceman) with customizable gear.
- **[Weapons](docs/weapons.md)** — Weapon assets and their construction.
- **[Instruments](docs/instruments.md)** — A guitar, a bass, a drum kit and a microphone, which people can wear, sit at, play and sing into.

See the **[docs directory](docs/)** for the other subject-specific notes.

## Development

Development requires Node.js 22.12 or newer.

```sh
npm test
npm run lint
```
