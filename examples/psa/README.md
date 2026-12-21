# Guardrails: a PSA

This is a 30-second, deadpan public service announcement starring Gloomfist. He is a new [Zenith hero](../../docs/people.md#zenith-heroes) design in black, built on Solan's body, and he would like AI kept on a leash, because ending the world is his job. The full shooting script is in [SCRIPT.md](SCRIPT.md).

```sh
npm install
npm run dev
```

Open the page and press **Play the PSA**. Add `?t=19` to the address to start 19 seconds in.

## How it is put together

- `src/gloomfist.js` contains the hero design. It is a plain Zenith preset, so `createZenithHero(GFX, GLOOMFIST)` builds him in any game, and the asset viewer's **Load design** accepts it as JSON. `SCOWL` is the face he holds between lines.
- `src/script.js` contains the cut: each line, who says it, the shot, the move and the pause after it. It also defines the two voices and the camera positions.
- `src/timing.json` and `public/guardrails.mp3` are baked from the script. They hold the start and end of each cue, and the voice's loudness at 30 frames per second, which drives his mouth. The page plays against the audio clock, so the picture and sound cannot drift apart.
- `src/main.js` sets up the stage with a fist on the wall, banners, red back light and Gary's empty chair. It poses the hero through the engine's live face and motion, cuts the camera on each cue and draws the captions, lower thirds and cards.

## Re-voicing it

The voices come from [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS). Each voice is described in words in `src/script.js`. Gloomfist is designed once with the VoiceDesign model reading a reference line, then cloned with the Base model for every line, so he sounds the same throughout. Gary is designed afresh for his one line. Whisper finds the swear word in "we don't all want to … die", and the bake replaces it with the bleep.

To bake again, use Python 3.12 or newer with ffmpeg on the PATH. The two 1.7B models download from Hugging Face on the first run. They run on a GPU or, slowly, on a CPU.

```sh
python3 -m venv .venv
.venv/bin/pip install qwen-tts soundfile faster-whisper
node scripts/bake-voice.mjs --python .venv/bin/python --keep voiced
```

`--keep voiced` saves the generated lines. After changing only the pauses, rerun with `--reuse voiced`, which remixes the saved lines in seconds. The bake trims each line, adds weight and a short room to Gloomfist, and puts Gary across the room. It then lays out the cues with their pauses, adds a low drone and two sub hits, and writes the track and timings.

## Rendering a video

Start the dev server, then shoot the page frame by frame with Playwright and mux it with the track:

```sh
node scripts/render.mjs --url http://localhost:5173/ --out guardrails.mp4
```
