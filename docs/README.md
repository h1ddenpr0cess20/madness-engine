# Documentation

This index separates practical guides, API references, asset specifications, and development workflows. The repository root [README](../README.md) is the project overview; it is not intended to be a changelog or a complete API reference.

## Start here

- [Getting started](guides/getting-started.md) — install the engine, create a stage, and run a small game loop.
- [Stage and rendering](reference/stage.md) — renderer selection, stage setup, lighting, camera, and frame loop.
- [Audio](reference/audio.md) — impacts, footsteps, engines, weather, rooms, sound with a place in the world, and the band.
- [Physics](reference/physics.md) — worlds, collision geometry, balls, and simulation steps.
- [Input](reference/input.md) — keyboard, pointer, touch, gamepad, and custom actions.
- [Graphics API](reference/gfx.md) — the engine's scene, geometry, material, and math layer.
- [Director](reference/director.md) — camera shots for scenes with people in them, chosen so nothing is in the way.
- [Module map](reference/modules.md) — import paths and the main public entry points.

## Guides and API reference

The guides explain how the systems fit together. The reference pages describe the current interfaces and their options.

- [People and characters](people.md) — human and robot models, clothing, customization, animation, fighting, and object handling.
- [Weapons](weapons.md) — weapon categories, dimensions, variants, and construction options.
- [Instruments](instruments.md) — the Claudecaster guitar, the Claudegear bass, the Claudewig drum kit and the Claudiophone microphone: their measurements, finishes, woods and pickups, and how people play them.
- [The semi](semi.md) — a highway tractor with its engine and interior, its trailers, their customization and how they drive.
- [Boats and fishing](fishing.md) — fishing boats and their motors, rods, lures, fish, and the angler.
- [Motorcycles](motorcycles.md) — a classic cruiser and a custom chopper, their parts and paint, and riding them.
- [Birds and butterflies](wildlife.md) — sixteen species at their own size, how they move, and the attribution the butterflies' photographs require.
- [3D printing](3d-printing.md) — any model as a closed solid to print, saved as 3MF or STL, and printing it on a Bambu Lab P1S.

## Assets and materials

- [Library catalog](library.md) — the engine's props, heroes, and textures.
- [Madness Classics](https://github.com/h1ddenpr0cess20/madness-classics) — the rolling games' and the Moat series' characters, scenery, buildings, moods, and music, in a package of their own.
- [Granite kitchen](granite-kitchen.md) — counter, sink, dimensions, and material options.
- [Wood textures](wood.md) — source photographs, sampling notes, and attribution requirements.

## Development workflows

- [Adding the engine to an existing game](https://github.com/h1ddenpr0cess20/madness-classics/blob/main/docs/dropping-in.md) — migration approach, current game status, and compatibility verification.
- [Asset ideas backlog](development/asset-backlog.md) — an internal planning list, not a catalog of assets already in the engine.

## Keeping the documentation accurate

The source code and package export map are authoritative. When an API changes, update its reference page and examples in the same change. Avoid copying full API descriptions into the root README.
