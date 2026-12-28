# Audio

`madness-engine/audio` makes every sound on the spot with Web Audio. There are no recordings to load.

```js
import { createAudio } from 'madness-engine/audio';

const audio = createAudio({ storageKey: 'my-game.muted', space: 'street' });
addEventListener('pointerdown', () => audio.wake());
```

Browsers play nothing before the first click or key, so every call does nothing until `wake()`.

## The output

| Option | Default | What it does |
|---|---|---|
| `limit` | `true` | A limiter on the whole mix, so that it can't clip. Below about −3 dBFS it leaves the sound alone. |
| `glue` | `false` | A compressor on the sound effects alone. |
| `voices` | `48` | How many struck and played sounds there can be at once. Past it, the oldest is let go. |
| `space` | `null` | The room to begin in. |
| `level`, `volume` | `0.8`, `{ music: 0.8, sfx: 0.9 }` | Levels. `setVolume('music', 0.5)` changes one later. |

## Things that make a sound

```js
audio.hit('steel', { hard: 0.8, size: 0.4 });       // struck: a material, how hard, and how many meters across
audio.step('gravel', { hard: 0.6 });                // a footstep, from a creep (0) to a sprint (1)
audio.shatter('glass', { size: 1 });
audio.blast({ size: 2 });                           // 0.1 is a shot, 1 a grenade, 4 a building
audio.whoosh({ speed: 0.7 });
const rain = audio.bed('rain');                     // or wind, fire, sea; silent until set
rain.set({ gain: 0.3 });
```

The materials are `MATERIALS` in `madness-engine/audio/foley`: oak, pine, hollow, steel, sheet, brass, glass, ceramic, stone, concrete, plastic, rubber, leather, body, dirt, grass, gravel, snow, carpet, and water. A harder blow is brighter as well as louder, and a bigger thing is lower and rings longer. There are four takes of each sound, and the same one is never played twice in a row.

A sound is worked out the first time it is asked for, which takes from a few milliseconds to about a tenth of a second. Do it ahead of time while the game loads:

```js
audio.onWake(() => audio.prepare(() => { audio.hit('steel', { hard: 1 }); audio.blast({ size: 2 }); }));
```

`burst`, `tone`, `jingle` and `loop` are the simple filtered noises and oscillators, for menus and toys. `play(buffer, …)` plays a buffer of your own.

## Places

Anything above takes a `position`, and is then heard from there. Say where the listener is every frame:

```js
audio.listen(stage.camera, dt);
audio.hit('oak', { position: crate.position });
```

For something that goes on, keep a place and move it:

```js
const place = audio.place(car.position, { size: 3 });   // full loudness within three meters
const motor = createMotor(audio, { ...MOTORS.v8, out: place.input });
// every frame
place.move(car.position, dt);
place.muffle(behindWall ? 0.7 : 0);
motor.set({ rpm, load: throttle, doppler: place.doppler });
```

Farther off, a sound is quieter and duller, and more of what is heard is the room. The game decides what is behind a wall: the audio does not know the level.

## Rooms

`audio.setSpace(name)` takes `room`, `hall`, `cathedral`, `cave`, `tunnel`, `street`, `forest`, or `null` for none, or a shape of your own like those in `SPACES`. The music is not in the room. `audio.duck()` gets the music out of the way for a moment; a blast does so by itself.

## Engines

`madness-engine/audio/motor` works out every firing of every cylinder on the audio thread. `MOTORS` has a single, a V-twin, a four, a six, a V8, and a diesel. It needs a secure page (`https` or `localhost`); elsewhere `motor.ready` gives `false` and it is silent.

## The band

`madness-engine/audio/band` plays drums, bass, two guitars, and a singer.

```js
import { arrangement, Player } from 'madness-engine/audio/band';

const song = arrangement({ bpm: 128, beats: 4, events: [
  { beat: 0, who: 'drums', kind: 'kick' },
  { beat: 1, who: 'drums', kind: 'snare' },
  { beat: 0, who: 'rhythm', driven: true, long: 2, strings: [{ note: 40 }, { note: 47 }] },
] });
audio.onWake(() => new Player(audio).play(song));
```

`renderSound(song, seconds)` gives the same as an `AudioBuffer`. The [Pencil Band](../../examples/pencil-band) example writes whole songs for it.

## Older games

The sound engine and the bands of the rolling games are in [madness-classics](https://github.com/h1ddenpr0cess20/madness-classics), as they were.
