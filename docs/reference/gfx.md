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

## A picture of a scene, as a texture

`renderer.capture(scene, camera, texture, { scale })` draws the scene and keeps the frame in a `FrameTexture`, `scale` of
the canvas's size, for a hand-written material to read in the frame after: a mirror, or the reflections in a lake.

```js
const picture = new GFX.FrameTexture();
renderer.capture(scene, mirrored, picture, { scale: 0.5 });
```

A `ShaderMaterial`'s uniforms may be numbers, `Color`, `Vector2`, `Vector3`, `Vector4`, `Matrix4` and textures.
