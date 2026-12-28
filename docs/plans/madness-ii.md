# Madness II: Midnight

A plan for the sequel to [Madness](https://github.com/h1ddenpr0cess20/madness). Nothing here is built yet.

> It is 11:48 on New Year's Eve. The marble is at the top of the sky, and it is due in the square by midnight. Everything between is downhill.

## The idea

*Madness* was made at the start of October. Nearly every game on the engine was made in the twelve weeks after it. The sequel rolls the same marble down through all of them, in one night and one unbroken descent: from orbit, through the clouds, down a mountain, along a river, into a house, across a city, to the top of a tower. There it turns out what the marble has been late for. **It is the ball that drops at midnight.**

Three things hold it together:

1. **One descent.** The games are not levels picked from a menu. They are places on the way down, and each runs into the next.
2. **One clock.** Twelve places, twelve minutes. The arcade clock from *Madness* is now the time of night, and time saved in one place is still carried into the next.
3. **One marble.** Every place is drawn by a different hand: watercolor, colored pencil, manga ink, banknote engraving, full 3D light. The marble never changes. It is the one constant thing in the picture, so the eye always finds it, and each world shows through its glass.

## Rules for the whole project

- **The marble is not altered.** `createMarble(GFX)` with its defaults: the same glass, the same spark, the same size. No skins, no restyling in the drawn worlds, no power-ups that change it. A test compares its geometry and materials with the engine's.
- **No tiles.** No grid, square slabs, checkered floors or stepped blocks. The ground is always something: a snowfield, a river, a countertop, a guitar neck, a road.
- **It is still *Madness*.** Roll, don't fall, beat the clock, reach the goal. No combat, health, shop or jump button. The controls are the original's.
- **A fall costs seconds, not progress.** The marble goes back to the last safe ground, as before.
- **Obstacles belong to the place.** If something in the way could be moved to another world unnoticed, it is the wrong obstacle.
- **People are the hero-based ones** (`createHero` and the athletes), except where a world is drawn in another figure's own style. No caricatures of real people.

## The way down

| Clock | Place | Drawn as | Made from | What you roll on, and what is in the way |
|---|---|---|---|---|
| 11:48 | **Orbit** | Full 3D, black sky | Space Slam, Tunnel II, Alan | The rings of a glass Jupiter, past the glass Moon and Mars. A satellite pitches baseballs across the track and the spaceman hits them back. |
| 11:49 | **The Cloud Sea** | Full 3D, moonlight | Alan, Krystal, Vibey, Slimey | Banks of cloud that sag and spring under the marble. Alan's eye fills the sky, and where he looks, the cloud thins. |
| 11:50 | **The Mountain** | Full 3D, snow | Rock 'n' Roller III and V, Tunnel IV, Figure H8, Hockeyfight | A natural half-pipe of snow, then out over a frozen lake where hockey players and a figure skater are mid-game. A snowplow goes the other way. |
| 11:51 | **The Wet Valley** | Watercolor | Open Sourcery I and II, Moat I and II, Vince | A road still being painted. Wet paint drags, dry paper runs fast, and spilled washes creep over the track. A castle, its moat, and a very large penguin. |
| 11:52 | **The River** | Colored pencil | Endless River, Endless Ocean, Pro Fishin', Pencil Band | The marble floats. Canal, bends, then rapids, between boats, lures and a bass that wants it. |
| 11:53 | **The Harbor** | Manga ink | Manga Man, Swords Man, Kenta, Drummer Boy | A brushstroke across black water. Swordsmen duel over it, each cut slices the road, and the pieces slide apart. |
| 11:54 | **The Undercroft** | Full 3D, torchlight | Dungeon Roller, Nat, Blubber | A spiral stair worn smooth by feet, over the lava. Nat's d20 comes down behind you, and the number it lands on opens a gate. |
| 11:55 | **The House** | Full 3D, lamplight | Catroller, Short Order, Grill'n'Chill, Cake'n'Bake, Marc, Tater, Runny Egg, Eggscape | At last a marble at its real size: floorboards, a table's edge, a marble counter. Cats bat at it, eggs roll into it, butter is slick, the pan is hot. |
| 11:56 | **The Show** | Full 3D, stage light | Rock 'n' Roller I, II and IV, Metroll, Robobowl, Rock | The neck of a giant Claudecaster, its strings for rails, onto a mirror-black stage. Everything that slams does it on the band's drums. Rock and the mace are on the track too. |
| 11:57 | **The Vault** | Banknote engraving | Ram Stealin' Sam, Past Due, Capital Adventures, Bodega | Inside a banknote, along the ribbons of its own lathe-work. Coins roll, stamps come down, and Sam's wall of RAM has a gap in it. |
| 11:58 | **The City** | Neon rain, television static | 3d-city, Petroll, Metrlol, Dario Kart, Crazy Cat Lady, Moat III and IV, ROFL, Robat, HORSE, Tunnel V, Up Late | Gutters, traffic, karts and rooftops on wet asphalt, past lit windows with the smaller games going on inside them. |
| 11:59 | **Midnight** | Full 3D, every light on | All of them | See below. |

Four places are drawn and eight are lit in 3D, and each one changes the light, the scale or the ground from the last.

### Midnight

The last roll is around the crown of the tower, reached by its elevator, with the whole route visible behind it: river, mountain, moon. The marble settles into a ring of lights at the top of the pole. In *Madness* a long drop breaks the marble. **This is the one drop it is meant to take.**

You ride it down for the last ten seconds, steering the ring's sway through the streamers. The crowd in the square is the cast of everything you rolled through, and the nearest of them count it down aloud, their faces lit by the marble. At zero, confetti in all the drawing styles at once, and the new year's number.

Miss midnight and the marble still gets there, to a square being swept, with one person left who is delighted to see it. You can finish the game late. You cannot fail to finish it.

## How it plays

- **Ground does the talking.** Each place changes one thing about rolling, through the options `stepBall` already takes (`push`, `airPush`, `topSpeed`, `drag`): snow glides, wet paint drags, butter does nothing you ask. It is learned in the first five seconds and tested in the last fifteen.
- **The old hazards, recast.** Steelies become hockey players, eggs, coins and the d20. Slimes become spilled paint and lava. Hammers become stamps, drums and paws. Lifts become clouds, boats and a guitar slide. Chutes and bowls become the land itself.
- **A short way and a long way.** *Madness* did this in two of its races. Here every place has one fork: narrow and quick, or wide and slow.
- **Twelve sparks.** One is hidden off the short way in each place. Each lights a lamp on the ring at the end. They are for finding, and nothing needs them.
- **After midnight.** Any place reached can be played alone against its best time, and the whole descent can be run with a ghost of your best night.

One descent is about twelve minutes, and longer for a first try, so the game saves on entering each place.

## What the engine needs

Checked against the source, December 28.

| Piece | State | Work |
|---|---|---|
| Smooth track | `World` takes any triangles, so the tile grid was only ever the course format. In a quick test a marble of the original's size rolled a banked, curving trough end to end on today's physics, with some bouncing. | New `madness-engine/track`: a cross-section swept along a curve, with banking, changing width, forks and open ground, giving the mesh and the collision together. Smooth out the bounces. |
| Loops | The same test did not get round one. | Left out. Nothing in the plan depends on them. |
| Handing over between places | `Worlds` already adds and removes patches as the ball moves. | Load the next place during the current one, and free the last. |
| Watercolor, pencil and manga worlds | `sketch.js` redraws a whole scene, but only in pencil. The watercolor and manga materials offer the same two calls it uses. | Let `createSketch` take any of them. They were made for figures, so landscapes will need tuning. |
| Engraved world | `engrave.js` draws a whole view, but on a WebGL 2 canvas of its own. | **The main risk.** The marble has to sit in that picture and refract it. Prove it early. If it fails, the Vault becomes 3D engraved metal. |
| Water | `ocean` and `river` exist, and Endless River floats the marble on them. | Join a river to a track at each end. |
| Hazards on the beat | [#187](https://github.com/h1ddenpr0cess20/madness-engine/pull/187) reads the real drum hits out of every band's songs. | Merge it, and move `listen.js` from the example into `src/music`. |
| Faces for the countdown | [#202](https://github.com/h1ddenpr0cess20/madness-engine/pull/202) adds 22 expressions and speech shaped from the words, for the hero-based people. | Merge it before Midnight is built. Without it the crowd cannot shout "ten". |
| A crowd | A hero is heavy. | A few real ones near the camera, and the library's lighter characters behind them. |

Of the other open pull requests, [#199](https://github.com/h1ddenpr0cess20/madness-engine/pull/199) has a motorcycle joust in manga ink that would make a fine crossing in the Harbor, but the plan does not need it. #185 and #126 are not relevant.

**Budget to hold:** 60 frames a second on a laptop with integrated graphics and 30 on a recent phone, in every place, on WebGL 2 as well as WebGPU. Nothing here has been measured yet. Glass draws what is behind it a second time, so every place has to be measured with the marble in it.

## How it is built

A repository of its own, `madness-ii`, with the engine pinned to a commit like the other games. Anything another game could use goes into the engine: the track, the styles, the beat. The places stay in the game.

```
src/
  night.js        the clock, the order of places, saves
  run.js          the rules, with nothing drawn (as race.js was)
  places/         one folder each: track, hazards, dressing, light, music
  handover.js     loading, freeing and crossing between places
  midnight/       the tower, the drop, the crowd
test/
  autopilot       finishes every place inside its minute, by both ways
  marble          the marble is the engine's, untouched
```

## Order of work

Each step ends in something playable, and the riskiest questions come first.

1. **Prove it.** Gray tracks, no dressing. The smooth track, one handover from a 3D place to a drawn one, and the marble in an engraved view. *Done when rolling feels at least as good as* Madness *and the engraving question is answered.*
2. **The slice: the Mountain into the Wet Valley.** Both finished to final quality, with the clock, hazards, sound and saves. *Done when it could be shown to somebody.*
3. **Midnight.** The tower, the drop, the countdown. It comes early because everything leads to it, and it works after any number of places.
4. **The rest, in pairs:** River and Harbor, House and Show, Orbit and Cloud Sea, Undercroft and City, and the Vault last.
5. **Finish.** Sparks, ghosts, the late ending, tuning on phones, and a trailer made with the director and the film scripts.

If something should be live on New Year's Eve, it is steps 1 to 3: a mountain, a painted valley and the ball drop. That is a complete small game with the whole idea in it, and the other places can open through January.

## Still to decide

- **The name.** *Madness II: Midnight* is a working title.
- **New Year's Eve.** Release the three-place version then, or hold everything until all twelve are done.
- **What is missing.** This covers the public games. The private ones are left out because this repository is public. Any of them could have a lit window in the City.
