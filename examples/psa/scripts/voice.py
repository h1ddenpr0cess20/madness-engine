"""Voice the PSA's lines with Qwen3-TTS (called by bake-voice.mjs).

    python scripts/voice.py JOB.json

JOB.json holds `voices` (name -> {instruct, reference?}), `lines`
([{id, voice, text, find?}]) and `out`, a directory. A voice with a
`reference` is designed once with the VoiceDesign model, from its
`instruct`, reading the reference line, and then cloned with the Base model
for every line, so it sounds the same throughout. A voice without one is
designed afresh for each of its lines. For a line with `find`, Whisper
locates that word, so the bake can bleep it. Prints a JSON map from each
line's id to its file and, where asked, the word's [start, end] in seconds.
"""

import json
import sys
from pathlib import Path

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

DESIGN = "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign"
CLONE = "Qwen/Qwen3-TTS-12Hz-1.7B-Base"


def load(name):
    return Qwen3TTSModel.from_pretrained(name, device_map="cpu", dtype=torch.float32)


def main(job_path):
    job = json.loads(Path(job_path).read_text())
    out = Path(job["out"])
    voices, lines = job["voices"], job["lines"]
    result = {}
    torch.manual_seed(job.get("seed", 7))

    design = load(DESIGN)
    references = {}
    for name, voice in voices.items():
        if voice.get("reference"):
            wavs, sr = design.generate_voice_design(text=voice["reference"], language="English", instruct=voice["instruct"])
            path = out / f"reference-{name}.wav"
            sf.write(path, wavs[0], sr)
            references[name] = (wavs[0], sr)
    for line in lines:
        voice = voices[line["voice"]]
        if voice.get("reference"):
            continue
        wavs, sr = design.generate_voice_design(text=line["text"], language="English", instruct=voice["instruct"])
        path = out / f"{line['id']}.wav"
        sf.write(path, wavs[0], sr)
        result[line["id"]] = {"file": str(path)}
    del design

    if references:
        clone = load(CLONE)
        prompts = {name: clone.create_voice_clone_prompt(ref_audio=ref, ref_text=voices[name]["reference"]) for name, ref in references.items()}
        for line in lines:
            if line["voice"] not in prompts:
                continue
            wavs, sr = clone.generate_voice_clone(text=line["text"], language="English", voice_clone_prompt=prompts[line["voice"]])
            path = out / f"{line['id']}.wav"
            sf.write(path, wavs[0], sr)
            result[line["id"]] = {"file": str(path)}
        del clone

    wanted = [line for line in lines if line.get("find")]
    if wanted:
        from faster_whisper import WhisperModel

        whisper = WhisperModel("base.en", device="cpu", compute_type="int8")
        for line in wanted:
            audio, sr = sf.read(result[line["id"]]["file"], dtype="float32")
            if sr != 16000:
                import numpy as np

                audio = np.interp(np.arange(0, len(audio), sr / 16000), np.arange(len(audio)), audio).astype("float32")
            segments, _ = whisper.transcribe(audio, word_timestamps=True)
            words = [w for s in segments for w in s.words]
            key = line["find"].lower()
            hit = next((w for w in words if key in w.word.lower().strip(" .,!?")), None)
            if hit is None:
                raise SystemExit(f"Could not find {line['find']!r} in {line['id']}: {' '.join(w.word for w in words)}")
            result[line["id"]]["words"] = [hit.start, hit.end]

    print(json.dumps(result))


if __name__ == "__main__":
    main(sys.argv[1])
