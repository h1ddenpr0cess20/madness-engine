#!/usr/bin/env node
/**
 * Voice the PSA with Qwen3-TTS and mix it to one track.
 *
 *     node scripts/bake-voice.mjs --python PATH/TO/python
 *
 * The Python is one with `qwen-tts`, `soundfile` and `faster-whisper`
 * installed (see README.md). It runs scripts/voice.py, which downloads the
 * models from Hugging Face the first time. ffmpeg must be on the PATH.
 * `--keep DIR` voices the lines into DIR and keeps them; `--reuse DIR`
 * mixes the lines already voiced into DIR again without voicing them (to
 * retime the cut). Writes public/guardrails.mp3 and src/timing.json: when
 * each cue starts and ends, and the voice's loudness at 30 frames a second
 * for the mouth.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CUES, VOICES } from '../src/script.js';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const argv = process.argv.slice(2);
const arg = (name) => (argv.includes('--' + name) ? argv[argv.indexOf('--' + name) + 1] : null);
const reuse = arg('reuse'), keep = arg('keep');
if (!arg('python') && !reuse) {
  console.error('Usage: node scripts/bake-voice.mjs --python PATH/TO/python [--keep DIR | --reuse DIR]');
  process.exit(1);
}

const RATE = 48000, FPS = 30;
const work = resolve(reuse ?? keep ?? mkdtempSync(join(tmpdir(), 'psa-voice-')));
mkdirSync(work, { recursive: true });
const run = (cmd, list) => execFileSync(cmd, list, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 30 });
/** A sound file as 48 kHz mono floats, through `filters` if any. */
function decode(file, filters = []) {
  const raw = run('ffmpeg', ['-v', 'error', '-i', file, ...(filters.length ? ['-af', filters.join(',')] : []),
    '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-']);
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

// ———————————————————————————————————————————————— voicing

const lines = CUES.filter((c) => VOICES[c.who] && !c.of)
  .map((c) => ({ id: c.id, voice: c.who, text: c.say ?? c.text, find: c.bleep }));
let voiced;
if (reuse) {
  voiced = JSON.parse(readFileSync(join(work, 'voiced.json'), 'utf8'));
} else {
  const job = join(work, 'job.json');
  writeFileSync(job, JSON.stringify({ voices: VOICES, lines, out: work }));
  voiced = JSON.parse(run(arg('python'), [join(root, 'scripts/voice.py'), job]).toString().trim().split('\n').at(-1));
  writeFileSync(join(work, 'voiced.json'), JSON.stringify(voiced));
}

// On the mic: some weight low down, less hiss up top, evened out, in a short dry room.
const close = ['highpass=f=50', 'equalizer=f=120:t=q:w=1:g=3', 'equalizer=f=6500:t=q:w=1.5:g=-2',
  'acompressor=threshold=-20dB:ratio=2.5:attack=10:release=150', 'aecho=0.9:0.4:22|41:0.06|0.035'];
// Across the room: thin, roomy, quieter.
const far = ['highpass=f=240', 'lowpass=f=4200', 'aecho=0.8:0.7:55|95:0.2|0.11'];

/** A line at its voice's tempo, with the silence trimmed off both ends. `offset` is how much came off the front, in seconds. */
function prepare(cue) {
  const v = VOICES[cue.who];
  const tempo = v.tempo ? [`atempo=${v.tempo}`] : [];
  const samples = decode(voiced[cue.id].file, [...tempo, ...(v.offMic ? far : close), `volume=${v.gain}`]);
  const loud = (x) => Math.abs(x) > 0.012;
  const first = Math.max(0, samples.findIndex(loud) - Math.round(RATE * 0.03));
  const last = Math.min(samples.length, samples.findLastIndex(loud) + Math.round(RATE * 0.06));
  return { samples: samples.subarray(first, last), offset: first / RATE };
}

// ———————————————————————————————————————————————— the cut

const at = (t) => +t.toFixed(3);
let clock = 0;
const timing = [], clips = [], bleeps = [];
for (const cue of CUES) {
  if (cue.of) continue;
  let length = cue.hold ?? 0;
  if (VOICES[cue.who]) {
    const clip = { ...prepare(cue), at: clock, cue };
    length = clip.samples.length / RATE;
    clips.push(clip);
    if (cue.bleep) {
      // The word's span, moved for the trim and a little wider on each side. The parts of the line follow it.
      const speed = VOICES[cue.who].tempo ?? 1;
      const [a, b] = voiced[cue.id].words.map((t) => t / speed - clip.offset);
      const from = Math.max(0, a - 0.02), to = Math.min(length, b + 0.03);
      const [word, rest] = CUES.filter((c) => c.of === cue.id);
      timing.push({ id: cue.id, start: at(clock), end: at(clock + from) },
        { id: word.id, start: at(clock + from), end: at(clock + to) },
        { id: rest.id, start: at(clock + to), end: at(clock + length) });
      bleeps.push({ clip, from, to });
      clock += length + cue.after;
      continue;
    }
  }
  timing.push({ id: cue.id, start: at(clock), end: at(clock + length) });
  clock += length + cue.after;
}
const total = clock, size = Math.ceil(total * RATE);

const voice = new Float32Array(size);
for (const { samples, at: start } of clips) {
  const from = Math.round(start * RATE);
  for (let i = 0; i < samples.length && from + i < size; i++) voice[from + i] += samples[i];
}
// Under a bleep the word goes, and a 1 kHz tone takes its place.
const tone = new Float32Array(size);
for (const { clip, from, to } of bleeps) {
  const a = Math.round((clip.at + from) * RATE), b = Math.round((clip.at + to) * RATE), edge = RATE * 0.006;
  for (let i = a; i < b; i++) {
    const fade = Math.min(1, (i - a) / edge, (b - i) / edge);
    voice[i] *= 1 - fade;
    tone[i] = 0.3 * fade * Math.sin((2 * Math.PI * 1000 * (i - a)) / RATE);
  }
}

// ———————————————————————————————————————————————— the bed and the mix

// A low drone under the whole thing, and a sub hit on each card.
const last = timing.at(-1).start;
const drone = '0.05*sin(2*PI*41.2*t)*(0.7+0.3*sin(2*PI*0.25*t))+0.03*sin(2*PI*61.7*t)+0.018*sin(2*PI*82.4*t+sin(2*PI*0.1*t))';
const hit = (t0) => `if(gte(t,${t0}),(0.5*sin(2*PI*36*(t-${t0}))+0.25*sin(2*PI*54*(t-${t0}))+0.12*sin(2*PI*72.5*(t-${t0})))*exp(-2.4*(t-${t0})),0)`;
const bedFile = join(work, 'bed.wav');
run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `aevalsrc='${drone}+${hit(0.02)}+${hit(last)}':s=${RATE}:d=${total.toFixed(3)}`,
  '-af', `afade=t=in:d=0.8,afade=t=out:st=${(total - 1.2).toFixed(3)}:d=1.2,lowpass=f=400`, bedFile]);
const bed = decode(bedFile);

const mix = new Float32Array(size);
for (let i = 0; i < size; i++) mix[i] = Math.max(-1, Math.min(1, voice[i] + tone[i] + (bed[i] ?? 0)));
const mixFile = join(work, 'mix.f32');
writeFileSync(mixFile, Buffer.from(mix.buffer));
run('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', mixFile,
  '-af', 'alimiter=limit=0.95', '-b:a', '128k', join(root, 'public/guardrails.mp3')]);

// The mouth follows his voice alone: not the bleep, and not Gary.
const step = RATE / FPS, mouth = [];
const quiet = clips.filter((c) => VOICES[c.cue.who].offMic).map((c) => [c.at * RATE, c.at * RATE + c.samples.length]);
for (let i = 0; i < size; i += step) {
  let sum = 0;
  if (!quiet.some(([a, b]) => i >= a && i < b)) for (let j = i; j < Math.min(size, i + step); j++) sum += voice[j] ** 2;
  mouth.push(Math.sqrt(sum / step));
}
const peak = Math.max(...mouth);
writeFileSync(join(root, 'src/timing.json'), JSON.stringify({
  duration: at(total), fps: FPS, cues: timing,
  mouth: mouth.map((v) => +Math.min(1, (v / peak) * 1.4).toFixed(2)),
}) + '\n');
if (!reuse && !keep) rmSync(work, { recursive: true, force: true });
console.log(`Baked ${timing.length} cues, ${total.toFixed(2)} s`);
for (const t of timing) console.log(`  ${t.id.padEnd(9)} ${t.start.toFixed(2)}–${t.end.toFixed(2)}`);
