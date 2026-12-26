#!/usr/bin/env node
/**
 * Photographs examples/training-montage, or any page that has `globalThis.film` ({ canvas, duration, cuts, seek(t), sound(rate) }: src/film.js).
 *   node scripts/training-montage/film.mjs sheet <url> <out.png> [--size 960x540] [--each 2] [--cols 4]
 *   node scripts/training-montage/film.mjs video <url> <out.mp4> [--size 1920x1080] [--fps 60] [--jobs 2] [--crf 20] [--from 0] [--to seconds] [--fade 0.6]
 * Needs Playwright with Chromium, and for video ffmpeg. `?still` is added to the address, so a page can leave its own loop off.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const [mode, url, out, ...rest] = process.argv.slice(2), opt = {};
for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
if (!['sheet', 'video'].includes(mode) || !out) { console.error('film.mjs sheet|video <url> <out> [options]: see the top of this file'); process.exit(1); }
const { chromium } = createRequire(import.meta.url)('playwright'), [W, H] = (opt.size ?? (mode === 'sheet' ? '960x540' : '1920x1080')).split('x').map(Number);

async function open() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  // (Twice the pixels of a page half the size: lines keep the weight they have on a laptop.)
  const half = mode === 'video' && W % 2 === 0 && H % 2 === 0, page = await browser.newPage({ viewport: { width: half ? W / 2 : W, height: half ? H / 2 : H }, deviceScaleFactor: half ? 2 : 1 });
  page.on('pageerror', (e) => { console.error(e.stack); process.exitCode = 1; });
  const at = new URL(url); at.searchParams.set('still', '');
  await page.goto(at.href);
  await page.waitForFunction(() => globalThis.film, null, { timeout: 60000 });
  return { browser, page, film: await page.evaluate(() => { const { film } = globalThis; return { duration: film.duration, cuts: film.cuts ?? [0], sound: Boolean(film.sound), size: [film.canvas.width, film.canvas.height] }; }) };
}

async function sheet() {
  const { browser, page, film } = await open(), each = +(opt.each ?? 2), cols = +(opt.cols ?? 4);
  const times = film.cuts.flatMap((from, i) => { const to = film.cuts[i + 1] ?? film.duration; return Array.from({ length: each }, (_, j) => from + ((to - from) * (j + 0.7)) / each); });
  const png = await page.evaluate(({ times, cols }) => {
    const { film, document } = globalThis, c = film.canvas, w = 480, h = Math.round((w * c.height) / c.width), s = document.createElement('canvas'), g = s.getContext('2d');
    s.width = w * cols; s.height = h * Math.ceil(times.length / cols); g.font = '16px sans-serif';
    times.forEach((t, i) => {
      film.seek(t);
      const x = (i % cols) * w, y = Math.floor(i / cols) * h;
      g.drawImage(c, x, y, w, h); g.strokeStyle = '#888'; g.strokeRect(x, y, w, h); g.fillStyle = '#888'; g.fillText(t.toFixed(1), x + 8, y + 20);
    });
    return s.toDataURL('image/png');
  }, { times, cols });
  fs.writeFileSync(out, Buffer.from(png.split(',')[1], 'base64'));
  await browser.close();
  console.log(`${times.length} pictures in ${out}`);
}

async function video() {
  const fps = +(opt.fps ?? 60), jobs = Math.max(1, +(opt.jobs ?? 2)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-')), first = await open(), { film } = first;
  if (film.size[0] !== W || film.size[1] !== H) console.warn(`The canvas is ${film.size.join('x')}, not ${W}x${H}: it will be scaled.`);
  const a = Math.round(+(opt.from ?? 0) * fps), b = Math.round(Math.min(film.duration, +(opt.to ?? film.duration)) * fps), marks = [a, ...film.cuts.map((c) => Math.ceil(c * fps - 1e-6)).filter((n) => n > a && n < b), b];
  const parts = marks.slice(1).map((to, i) => ({ from: marks[i], to, file: path.join(dir, `${String(i).padStart(4, '0')}.mp4`) })), queue = [...parts].sort((p, q) => q.to - q.from - (p.to - p.from));
  let drawn = 0;
  // Each scene is a clip of its own, so that several browsers can work at once.
  const work = async (mine) => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-vf', `scale=${W}:${H}`, '-c:v', 'libx264', '-threads', '1', '-preset', 'ultrafast', '-crf', '5', '-pix_fmt', 'yuv420p', p.file], { stdio: ['pipe', 'inherit', 'inherit'] });
      const done = new Promise((ok, no) => { enc.on('error', no); enc.on('close', (code) => (code ? no(new Error(`ffmpeg gave ${code}`)) : ok())); });
      for (let n = p.from; n < p.to; n++) {
        const png = await mine.page.evaluate((t) => { const { film } = globalThis; film.seek(t); return film.canvas.toDataURL('image/jpeg', 0.97).split(',')[1]; }, n / fps);
        if (!enc.stdin.write(Buffer.from(png, 'base64'))) await new Promise((k) => enc.stdin.once('drain', k));
        if (++drawn % 200 === 0) console.log(`${drawn} of ${b - a} frames`);
      }
      enc.stdin.end(); await done;
    }
  };
  let sound = [];
  if (film.sound) {
    const raw = await first.page.evaluate(async () => {
      const [l, r] = await globalThis.film.sound(48000), x = new Float32Array(l.length * 2); for (let i = 0; i < l.length; i++) { x[2 * i] = l[i]; x[2 * i + 1] = r[i]; }
      const by = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < by.length; i += 32768) s += String.fromCharCode(...by.subarray(i, i + 32768)); return btoa(s);
    });
    const file = path.join(dir, 'sound.f32'); fs.writeFileSync(file, Buffer.from(raw, 'base64'));
    sound = ['-ss', String(a / fps), '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', file];
  }
  const others = await Promise.all(Array.from({ length: Math.min(jobs, parts.length) - 1 }, open));
  await Promise.all([first, ...others].map(async (o) => { await work(o); await o.browser.close(); }));
  const list = path.join(dir, 'list.txt'), long = (b - a) / fps, fade = +(opt.fade ?? 0.6);
  fs.writeFileSync(list, parts.map((p) => `file '${p.file}'`).join('\n'));
  const made = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, ...sound, ...(fade ? ['-vf', `fade=t=out:st=${long - fade}:d=${fade}`] : []), '-c:v', 'libx264', '-preset', 'medium', '-crf', String(opt.crf ?? 20), '-pix_fmt', 'yuv420p',
    ...(sound.length ? ['-af', `alimiter=limit=0.84:level=false${fade ? `,afade=t=out:st=${long - fade}:d=${fade}` : ''}`, '-c:a', 'aac', '-b:a', '256k'] : []), '-t', String(long), '-movflags', '+faststart', out], { stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true });
  if (made.status) process.exit(1);
  console.log(`${b - a} frames, ${long.toFixed(2)} s, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB in ${out}`);
}
(mode === 'sheet' ? sheet() : video()).catch((e) => { console.error(e); process.exit(1); });
