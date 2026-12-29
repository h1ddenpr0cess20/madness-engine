/**
 * A sample of the page playing, upright, as on a phone: `node scripts/full-range/reel.mjs <url of the built page> <out.mp4> [--sheet out.png] [--jobs 3]`.
 * It is the page as it is, with nothing added. It runs on a clock of ours, a sixtieth of a second to a picture, so that a slow machine films it as evenly as a fast one;
 * the sound is the page's own for the same moments, and every take starts and ends on a bar line. Needs Playwright with Chromium, and ffmpeg.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const [url, out, ...rest] = process.argv.slice(2), opt = {}; for (let i = 0; i < rest.length; i += 2) opt[rest[i].slice(2)] = rest[i + 1];
const { chromium } = createRequire(import.meta.url)('playwright'), FPS = 60, RATE = 48000, W = 432, H = 768, K = 2.5;

/** What is filmed: where in which session, { program, one, kind, move, scene, bar (bars into it; from its end if less than none) }, and for how many bars. */
const TAKES = [
  { from: { program: 'bell', kind: 'work', move: 'swings', bar: 0 }, bars: 1 },
  { from: { program: 'reset', kind: 'ready', move: 'neck', bar: -0.5 }, bars: 1.25 },
  { from: { program: 'one', one: 'goblets', kind: 'work', move: 'goblets', scene: 'plain', bar: 1 }, bars: 1 },
  { from: { program: 'one', one: 'goblets', kind: 'work', move: 'goblets', scene: 'muscle', bar: 0 }, bars: 1 },
  { from: { program: 'reset', kind: 'hold', move: 'chairtwist|chairham', bar: 2 }, bars: 0.75 },
  { from: { program: 'barbell', kind: 'work', move: 'bardeadlifts', bar: 1 }, bars: 1 },
  { from: { program: 'everything', kind: 'ready', scene: 'tunnel', bar: 0 }, bars: 1 },
  { from: { program: 'one', one: 'barpushups', kind: 'work', move: 'barpushups', bar: 1 }, bars: 1 },
  { from: { program: 'one', one: 'dbpress', kind: 'work', move: 'dbpress', scene: 'two', bar: 0 }, bars: 1 },
  { from: { program: 'one', one: 'burpees', kind: 'work', move: 'burpees', bar: 1 }, bars: 2 },
  { from: { program: 'one', one: 'rollouts', kind: 'work', move: 'rollouts', bar: 1 }, bars: 1 },
  { from: { program: 'everything', kind: 'ready', scene: 'mirror', bar: 0 }, bars: 1 },
  { from: { program: 'one', one: 'crushes', kind: 'work', move: 'crushes', bar: 1 }, bars: 1 },
  { from: { program: 'stretch', kind: 'hold', move: 'worlds|downdog|childs', bar: 1.5 }, bars: 1.25 },
];

async function open() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: K, hasTouch: true });
  page.on('pageerror', (e) => { console.error(e.stack); process.exitCode = 1; });
  const at = new URL(url); at.searchParams.set('fine', String(K)); at.searchParams.set('seed', '1'); await page.goto(at.href); await page.waitForFunction(() => globalThis.range, null, { timeout: 60000 });
  await page.evaluate(() => {
    let now = performance.now(), dice = 7, asked = []; performance.now = () => now; Math.random = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
    globalThis.requestAnimationFrame = (f) => asked.push(f); globalThis.cancelAnimationFrame = () => {};
    globalThis.reel = { tick(ms) { now += ms; const was = asked; asked = []; for (const f of was) f(now); } };
  });
  await page.evaluate(async () => {
    const { reel, range } = globalThis, { player, ui } = range;
    // The speakers stay shut, or he would keep time with them and not with us; the sound is made afterwards.
    player.open = () => {};
    Object.assign(reel, {
      /** Puts the page where a take begins, and says how long a bar is, and from when it is, in the session. */
      go({ program, one, minutes = 10, seed = 1, kind, move, nth = 0, scene, bar = 0 }) {
        range.begin({ ...globalThis.film.sessions.options, program, one, minutes, ...(program === 'reset' || program === 'one' ? {} : { level: 'standard' }) });
        const { film } = globalThis, want = move?.split('|'); let left = nth;
        for (let s = seed; s < seed + 40; s++) {
          if (s > seed) range.begin(film.sessions.options); for (let g = film.sessions.at(0); g.session === film.sessions.at(0).session; g = film.sessions.next(g)) {
            if (g.kind !== kind || (want && !want.includes(g.move?.id)) || g.change || g.other) continue; const beat = 60 / g.bpm; let from = bar < 0 ? g.beats + 4 * bar : 4 * bar;
            if (scene) { let found = -1; for (let b = 0; b < g.beats && found < 0; b += 4) if (film.draw(g.at + b * beat + 0.01).name === scene && film.draw(g.at + (b + 3.9) * beat).name === scene) found = b; if (found < 0) continue; from = found + 4 * bar; }
            if (left-- > 0) continue; player.seek(g.at + from * beat); player.loud = true; ui.close(); ui.refresh(); return { at: g.at + from * beat, bar: 4 * beat };
          }
        } throw new Error(`Nothing to film: ${JSON.stringify({ program, kind, move, scene })}`);
      },
      async sound(from, seconds) { const { film } = globalThis; film.start = from; film.duration = seconds; const [l, r] = await film.sound(48000), x = new Float32Array(l.length * 2); for (let i = 0; i < l.length; i++) { x[2 * i] = l[i]; x[2 * i + 1] = r[i]; } const by = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < by.length; i += 32768) s += String.fromCharCode(...by.subarray(i, i + 32768)); return btoa(s); },
    });
  });
  return { browser, page };
}

/** Goes through a take: `shot(i, n)` at each of its pictures that `keep` is for. */
async function film(page, take, keep, shot) {
  const { at, bar } = await page.evaluate((f) => globalThis.reel.go(f), take.from), n = Math.round(take.bars * bar * FPS); let was = 0;
  for (let i = 0; i < n; i++) {
    if (shot.silent && !keep(i, n)) continue;
    await page.evaluate((ms) => globalThis.reel.tick(ms), ((i - was) * 1000) / FPS); was = i; await shot(await page.screenshot({ type: 'jpeg', quality: 96, scale: 'device' }), i);
  }
  return { n, sound: shot.silent ? null : Buffer.from(await page.evaluate((q) => globalThis.reel.sound(...q), [at, n / FPS]), 'base64') };
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-')), queue = TAKES.map((take, i) => ({ take, i })), made = [], cells = [];
async function work() {
  const { browser, page } = await open();
  for (let q = queue.shift(); q; q = queue.shift()) {
    const { take, i } = q, file = path.join(dir, `${String(i).padStart(2, '0')}`);
    if (opt.sheet) { const shot = async (jpg, k) => { const f = `${file}-${String(k).padStart(4, '0')}.jpg`; fs.writeFileSync(f, jpg); cells.push(f); }; shot.silent = true; const { n } = await film(page, take, (k, all) => [0.12, 0.5, 0.9].some((x) => k === Math.round(x * all)), shot); made[i] = { n }; continue; }
    const enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-threads', '1', '-preset', 'ultrafast', '-crf', '5', '-pix_fmt', 'yuv420p', `${file}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }), closed = new Promise((ok, no) => enc.on('close', (code) => (code ? no(new Error(`ffmpeg gave ${code}`)) : ok())));
    const { n, sound } = await film(page, take, () => true, async (jpg) => { if (!enc.stdin.write(jpg)) await new Promise((k) => enc.stdin.once('drain', k)); });
    enc.stdin.end(); await closed; made[i] = { n, file: `${file}.mp4`, sound }; console.log(`take ${i + 1} of ${TAKES.length}: ${(n / FPS).toFixed(2)} s`);
  }
  await browser.close();
}
await Promise.all(Array.from({ length: Math.min(+(opt.jobs ?? 3), TAKES.length) }, work));
const seconds = made.reduce((s, m) => s + m.n, 0) / FPS; let edge = 0; console.log(`cuts at ${made.map((m) => { const e = edge; edge += m.n; return (e / FPS).toFixed(2); }).join(' ')}; ${seconds.toFixed(2)} s`);
if (opt.sheet) { cells.sort(); const list = path.join(dir, 'list.txt'); fs.writeFileSync(list, cells.map((f) => `file '${f}'\nduration 1`).join('\n')); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=1,scale=270:-1,tile=12x${Math.ceil(cells.length / 12)}`, '-frames:v', '1', opt.sheet], { stdio: 'inherit' }); } else {
  // The sound of each take, let go over a hundredth of a second where it is cut.
  const total = new Float32Array(Math.round(seconds * RATE) * 2); let to = 0; for (const { n, sound } of made) { const x = new Float32Array(sound.buffer.slice(sound.byteOffset, sound.byteOffset + sound.length)), many = Math.round((n / FPS) * RATE), e = RATE / 100; for (let i = 0; i < many && i * 2 + 1 < x.length; i++) { const g = Math.min(1, i / (e / 8), (many - i) / e); total[2 * (to + i)] += x[2 * i] * g; total[2 * (to + i) + 1] += x[2 * i + 1] * g; } to += many; }
  const raw = path.join(dir, 'sound.f32'), list = path.join(dir, 'list.txt'); fs.writeFileSync(raw, Buffer.from(total.buffer)); fs.writeFileSync(list, made.map((m) => `file '${m.file}'`).join('\n'));
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', raw, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-af', `aresample=192000,alimiter=limit=0.6:attack=2:release=60:level=false,aresample=${RATE},afade=t=out:st=${seconds - 0.8}:d=0.8`, '-c:a', 'aac', '-b:a', '256k', '-t', String(seconds), '-movflags', '+faststart', out], { stdio: 'inherit' }); if (r.status) process.exitCode = 1;
}
fs.rmSync(dir, { recursive: true });
