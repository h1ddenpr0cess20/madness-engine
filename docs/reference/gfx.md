# Graphics API

The graphics module provides the scene and drawing types used by Madness Engine assets and games. It includes math, scene objects, geometries, materials, textures, cameras, lights, and buffer attributes.

Import it as a namespace:

```js
import * as GFX from 'madness-engine/gfx';
```

## What is included

The public `GFX` entry point re-exports the engine's math, core scene types, and geometry helpers. Common types include:

- Scene graph: `Scene`, `Group`, `Object3D`, and `Mesh`.
- Geometry: `BufferGeometry`, `BufferAttribute`, and the built-in geometry constructors.
- Materials: basic, standard, and physical material classes, plus the engine's custom shader material support.
- Cameras and lighting: perspective and orthographic cameras, directional, point, and hemisphere lights.
- Math: vectors, matrices, quaternions, colors, and bounding volumes.
- Baked maps: a standard or physical material's `normalMap` (tangent space, green up; the frame comes from the UVs, so a mesh stores no tangents) with `normalScale`, and `ormMap`, one texture of ambient occlusion in red, roughness in green and metalness in blue, as glTF packs them. Green and blue multiply `roughness` and `metalness`; `aoMapIntensity` sets how far the red darkens ambient light.
- Textures: texture objects and canvas textures, wrapping modes, mapping modes, and color-space constants. A texture's `mipmaps` (every level from the image down, `{ data, width, height }` as RGBA8) are uploaded in place of generated ones; an alpha-tested material whose map has them trusts them to keep their cover and does not raise its alpha further down the chain.

The stage constructs and manages the renderer. Most games should use `createStage` rather than constructing the renderer and GPU backend directly.

## Engine implementation, not a general Three.js installation

The API is intentionally familiar to developers who have worked with Three.js, and parts of the renderer are adapted from Three.js under its MIT license. However, `madness-engine/gfx` is the engine's own graphics layer and renderer. It is not a dependency on the full Three.js package, and compatibility with arbitrary Three.js addons or examples should not be assumed.

Use the classes and methods exported by `madness-engine/gfx` and the engine's own helpers. If a feature is not present in the engine's exports, it should not be assumed to exist simply because a similarly named Three.js API has it.

## Renderer backends

The stage uses the engine's WebGPU backend when available and WebGL 2 otherwise. You can pin a backend during testing with the `renderer` URL parameter; see the [stage reference](stage.md).

## Basic scene example

```js
import * as GFX from 'madness-engine/gfx';
import { createStage } from 'madness-engine/stage';

const stage = await createStage(document.querySelector('#game'));
const geometry = new GFX.SphereGeometry(0.5, 32, 20);
const material = new GFX.MeshPhysicalMaterial({
  color: '#4d9bd6',
  roughness: 0.28,
  metalness: 0.1,
});
const sphere = new GFX.Mesh(geometry, material);

stage.scene.add(sphere);
const stop = stage.run((dt) => {
  sphere.rotation.y += dt * 0.4;
});
```

For custom geometry and asset construction, use the engine's geometry and modeling helpers rather than relying on unexported implementation details.

## Reflections of the light all round

A shiny surface reflects the light all round it and not only what lights it straight on: without that a metal (which
has no diffuse color to take the light) would go black wherever no light glints on it. `MeshStandardMaterial` and
`MeshPhysicalMaterial` reflect the ambient light, a hemisphere light's sky above the horizon and its ground below,
the step between them as sharp as the surface is smooth, and below the horizon a floor lit by the directional lights
(the more so the higher they stand). It is added to what the environment map reflects, so chrome reads as polished
silver with or without one, in a dark room as in the open. The clearcoat reflects it too; `toon` materials take
none. It works the same in both backends.

## Cel shading

`MeshStandardMaterial` (and so `MeshPhysicalMaterial`) can be drawn as anime is: `toon: true` puts the light in two
flat tones instead of the physical falloff, and takes no reflections. Where the form turns from a light past
`toonThreshold` (its N·L, default 0.05), or a shadow falls on it, it takes the shadow tone: its color times
`toonShade` (a `Color`, a tint, so that skin darkens to a warm rose and not to grey). `toonSoft` is how soft that edge
is (default 0.03); `toonRim` a rim of light round the form's edge, where it turns from the eye (black, the default,
for none). The light all round lifts the whole form evenly, with no soft gradient over the tones. It works the same in
both backends.

```js
const skin = new GFX.MeshStandardMaterial({
  color: new GFX.Color(0.90, 0.62, 0.48),
  toon: true,
  toonShade: new GFX.Color(0.69, 0.53, 0.56),
  toonThreshold: 0.08,
  toonSoft: 0.025,
});
```

For the ink line round a form, draw a second mesh of it a little larger (each point pushed out along its normal) in a
dark `MeshBasicMaterial` with `side: GFX.BackSide`: only its inside shows, as a line round the edge. The shonen
fighter (`createShonen`, see [people](../people.md#the-shonen-fighter)) is drawn so.

## The lens: bloom and depth of field

`renderer.lens` is what is done to the finished picture before it is shown, on both backends. It is `null` until set, and
costs nothing then. Set it again whenever it should change; a `capture` is taken without it.

```js
stage.renderer.lens = { bloom: 0.6 };                         // embers, lamps and hot metal spill light
stage.renderer.lens = { bloom: 0.6, focus: 2.4, range: 0.3 }; // and only what is about 2.4 away is sharp
stage.renderer.lens = null;
```

| Setting | Meaning | Default |
|---|---|---|
| `bloom` | How much of the spilled light is added. | `0` |
| `threshold` | How bright a color is, as shown, before it spills. An emissive color past 1 spills more. | `0.86` |
| `spread` | How far it spills: how many times the picture is halved, 1 to 7. | `5` |
| `focus` | How far from the camera is sharp, in world units; `null` for everything. Not for an orthographic camera. | `null` |
| `range` | How far before and behind that is sharp too. | `0.35` |
| `blur` | The radius of the softest blur, as a part of the picture's height. | `0.011` |

Focus looks at 36 points round every pixel, so keep it for scenes and leave it off in play. What blends (smoke, glass) is
blurred by what is behind it.

## The whole range of light

Left to itself the renderer draws straight to what a screen can show, and whatever is brighter than white is cut off at it. With
`renderer.picture` set, the scene is drawn in floats, in linear light, and then exposed, spilled, graded and brought down to the
screen by a film's curve, on both backends. It is `null` until set, and then nothing is drawn differently from before. **Colors do
not come out the same with it as without**, so set a game's lights with it on.

```js
stage.renderer.picture = {};                                                   // the defaults
stage.renderer.picture = { auto: 0.6, bloom: 0.08, focus: 2.4, vignette: 0.3 };
stage.renderer.picture = null;
```

| Setting | Meaning | Default |
|---|---|---|
| `exposure` | How much light is let in; 2 is a stop more. | `1` |
| `auto` | How far the eye gets used to the light there is: 0 not at all, 1 wholly. | `0` |
| `speed`, `stops` | How fast it does (parts a second), and the most it opens or closes. | `1.6`, `3` |
| `tone` | `'agx'` (soft; bright colors go to white as film's do), `'aces'` (hard and rich), `'neutral'` (colors as painted, only the brightest pressed), `'none'` (cut off). | `'agx'` |
| `bloom`, `spread` | How much of the light spills, 0 to 1, and how far, 1 to 8. There is no threshold: what is bright spills more because it is brighter. | `0.05`, `6` |
| `occlusion` | What is shut in (a corner, under a car) takes less of the light all round: `{ radius, strength }`, `radius` in world units, or `false`. | `{ radius: 0.6, strength: 1.2 }` |
| `contrast`, `saturation` | 1 is as it is. | `1` |
| `temperature`, `tint` | -1 to 1: cooler to warmer, greener to pinker. | `0` |
| `shadows`, `highlights` | A color each, to tint what is dark and what is bright (cool shadows, warm lamps); how light it is stays as it was. | `null` |
| `vignette`, `grain` | How dark the corners go; how much grain there is. | `0` |
| `fringe` | How far the lens parts red from blue toward the corners, 0 to 1. | `0` |
| `sharpen` | How much crisper fine detail is made, 0 to 1. | `0` |
| `motion` | How long the shutter is open, as a part of a frame: what moves, or is passed by, blurs along its way. 0.5 is a film camera's. | `0` |
| `reflections` | What materials with `reflects` do with the picture itself: `{ distance, strength, thickness }`, or `false` (see below). | `{ distance: 60, strength: 1, thickness: 0.6 }` |
| `focus`, `range`, `blur` | As the lens's. | `null`, `0.35`, `0.011` |

It takes the place of `renderer.lens`. A `capture` is taken without it. `occlusion` draws what is solid once more, for its depths;
set it to `false` where that costs too much. The edge of something many times brighter than white is less smooth than other edges.
A `ShaderMaterial` that writes linear light where `OUTPUT_SRGB` is false may write past 1, and spills; one that never looks at
`OUTPUT_SRGB` is taken to write the screen's colors, and looks as it was painted.

`motion` knows how far each mesh moved, and each instanced mesh as a whole; the bend of a skinned body within it, and what is see-through,
go by what is behind them. For a film drawn frame by frame, set `renderer.clock` (seconds) before each: rain, mist and ripples go by it.

## Wet ground, and what it reflects

A standard or physical material takes on water, over whatever maps it has:

```js
const road = new GFX.MeshStandardMaterial({ map, bumpMap, wetness: 0.85, puddles: 0.5, puddleSize: 2.6, rain: 0.7, reflects: true });
```

| On the material | Meaning | Default |
|---|---|---|
| `wetness` | 0 dry to 1 soaked: darker, and shinier, most of all in its low places. | `0` |
| `puddles` | How much of what lies level is under standing water, 0 to 1. | `0` |
| `puddleSize` | How far across the pools are, in world units. | `3` |
| `rain` | How hard it rains on the pools: rings going out in them. | `0` |
| `reflects` | Whether it reflects the picture itself, where there is a `renderer.picture`. | `false` |

What `reflects` is drawn after everything else that is solid, and shows what is on the screen: a sign over a wet road, a wall in a polished floor. Where
the reflection would be of something out of the picture, it falls back to the room's (`stage.setRoom`). Things that reflect do not show in each other. It is
meant for smooth surfaces (a `roughness` under about 0.5, or wet ones) and fades out over rougher ones. Nothing is spent on it unless a material in view asks.

### Skies and reflections with the whole range in them

`stage.setAtmosphere({ height, turn, haze })` works out a clear sky from the air (`gfx/atmosphere`): what is overhead,
what is reflected, the light all round, and the key light as its sun, from noon to after sunset. `stage.setSky` and `stage.setRoom` also take
a picture in floats, `{ width, height, data }`, as `loadHDR` reads from a Radiance `.hdr` file:

```js
import { loadHDR, splitSun } from 'madness-engine/gfx/hdr';

const { direction, color, picture } = splitSun(await loadHDR('field.hdr'));  // the sun, as a light that casts shadows
stage.setRoom(picture);
```

## Shadows over a whole landscape

By default the key light has one shadow map over what is near. Its shadow can instead be fitted to what the camera sees, in up to
four slices, sharp near and coarser farther off, with edges that go softer the farther the shadow falls:

```js
const stage = await createStage(host, { shadow: { cascades: 4, softness: 0.02, distance: 120 } });
Object.assign(stage.key.shadow, { cascades: 3, softness: 0 });                                    // or at any time
```

| On `light.shadow` | Meaning | Default |
|---|---|---|
| `cascades` | How many slices, 1 to 4. The map is twice `mapSize` each way with more than one. | `1` |
| `softness` | How wide the light is for how far off it is; the sun is 0.0047, and more looks softer. | `0` |
| `spread` | The softest an edge gets, in world units. | `0.5` |
| `distance` | How far off there are shadows at all. | `80` |
| `casters` | How far toward the light something may be and still cast one. | `100` |

With `cascades` over 1 or any `softness`, the shadow's `camera`, `bias` and `normalBias` are not used. As before, only the first light that casts a shadow has it drawn.

## Spotlights, and more lamps than there is room for

`new GFX.SpotLight(color, intensity, distance, angle, penumbra, decay)` shines from its `position` toward its `target` (add both to
the scene), within `angle` of the way there, dying away over the outer `penumbra` of it. Both backends take 32 point lights and spots
together, and WebGPU eight directional lights; of more, the brightest and nearest to the camera are drawn, so one may come or go as the
camera moves. Give lamps a `distance`: past it one costs next to nothing.

With `light.castShadow = true` (and `renderer.shadowMap.enabled`) a spot casts a shadow, from whatever has `castShadow`. The four that matter most from where the
camera is have one at a time. On `light.shadow`: `mapSize` (1024), `radius` (how soft the edge is, 1.6), `near` (0.1; keep it past the lamp's own housing) and
`intensity` (1). Point lights cast none.

## Mist that lies low

`scene.fog = new GFX.FogExp2(color, density)` is as thick at any height. Give it a `falloff` and it thins going up, by e every
`1 / falloff`, from `density` at the height `base`: mist in a valley, with the hilltops clear.

### Mist that takes the light

With a `renderer.picture` set, give the fog `lit` and lamps shine in it: halos round street lamps, the beams of a car, and shafts wherever something stands in
a spot's light or the key light's, by their shadows.

```js
scene.fog = Object.assign(new GFX.FogExp2('#12161f', 0.03), { lit: 0.9, falloff: 0.22, patchy: 0.55, size: 5 });
```

| On the fog | Meaning | Default |
|---|---|---|
| `lit` | How much of the light it scatters, 0 (none; the fog is its color and no more) to 1. | `0` |
| `reach` | How far off it is lit at all, in world units. | `80` |
| `forward` | How much of the light goes on the way it was going: near 0.9 a lamp glares only when looked toward, at 0 it glows the same from every side. | `0.55` |
| `patchy`, `size` | How uneven it is, 0 to 1, and how large the banks are. | `0`, `9` |
| `drift` | Which way the banks go, a `Vector3` in units a second. | `(0.5, 0, 0.2)` |

It is worked out at half the picture's size and laid over it without spilling past edges. Orthographic cameras do without it.

## Rain and spray in the light

`madness-engine/rain.js` has rain that is seen by the light it catches: faint in the dark, bright in a beam. (The rain of `effects` is plain lines, for a
course seen from far off.)

```js
import { createRain, createSpray } from 'madness-engine/rain.js';

const rain = createRain(GFX, scene, { ground: 0, wind: [0.9, 0, 0.35], under: (x, y, z) => y < roofAt(x, z) });
const spray = createSpray(GFX, scene);
// every frame, once the camera and the lamps are where they are:
spray.emit({ at: [x, 0.1, z], velocity: [0, 1, -3], count: 2 });   // off a wheel, a boot in a puddle, a breath in the cold
rain.update(dt, camera);
spray.update(dt, camera);
```

`rain.amount` (0 to 1) and `rain.wind` may change as it falls; `RAINFALL` has the rest. Both work in meters.
[Night Rain](../../examples/night-rain/) has all of this in one square, with each part to be put out by itself.

## A picture of a scene, as a texture

`renderer.capture(scene, camera, texture, { scale })` draws the scene and keeps the frame in a `FrameTexture`, `scale` of
the canvas's size, for a hand-written material to read in the frame after: a mirror, or the reflections in a lake.

```js
const picture = new GFX.FrameTexture();
renderer.capture(scene, mirrored, picture, { scale: 0.5 });
```

A `ShaderMaterial`'s uniforms may be numbers, `Color`, `Vector2`, `Vector3`, `Vector4`, `Matrix4` and textures.
