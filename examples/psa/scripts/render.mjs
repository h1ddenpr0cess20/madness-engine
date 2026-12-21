#!/usr/bin/env node
/**
 * Shoot the PSA to a video, frame by frame, with its voice track.
 *
 *     npm run dev                                   # in another terminal
 *     node scripts/render.mjs --url http://localhost:5173/ --out guardrails.mp4
 *
 * Needs Playwright (with a Chromium) and ffmpeg. `--width` and `--height`
 * set the frame (1280 × 720); `--renderer webgl` or `webgpu` picks the
 * backend (webgl, which headless Chromium always has).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const argv = process.argv.slice(2);
const arg = (name, fallback) => (argv.includes('--' + name) ? argv[argv.indexOf('--' + name) + 1] : fallback);
const url = new URL(arg('url', 'http://localhost:5173/'));
const out = resolve(arg('out', 'guardrails.mp4'));
const width = Number(arg('width', 1280)), height = Number(arg('height', 720));
url.searchParams.set('capture', '1');
url.searchParams.set('renderer', arg('renderer', 'webgl'));

// Playwright may be installed here, globally, or beside the user's tools.
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch {
  playwright = createRequire(join(execFileSync('npm', ['root', '-g']).toString().trim(), 'x.js'))('playwright');
}

const frames = mkdtempSync(join(tmpdir(), 'psa-frames-'));
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.error('page:', e.message));
  await page.goto(url.href, { waitUntil: 'load' });
  await page.waitForFunction(() => globalThis.psa, null, { timeout: 300000 });
  const { duration, fps } = await page.evaluate(() => ({ duration: globalThis.psa.duration, fps: globalThis.psa.fps }));
  const count = Math.ceil(duration * fps);
  for (let i = 0; i < count; i++) {
    await page.evaluate((t) => globalThis.psa.seek(t), i / fps);
    await page.screenshot({ path: join(frames, String(i).padStart(5, '0') + '.png') });
    if (i % fps === 0) process.stdout.write(`\r${(i / fps).toFixed(0)} / ${duration.toFixed(0)} s`);
  }
  process.stdout.write('\n');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', join(frames, '%05d.png'),
    '-i', join(root, 'public/guardrails.mp3'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out], { stdio: 'inherit' });
  console.log('Wrote', out);
} finally {
  await browser.close();
  rmSync(frames, { recursive: true, force: true });
}
