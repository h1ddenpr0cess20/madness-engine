/**
 * Plays examples/showdown a frame at a time and writes what Blender finishes (post.py): for each frame the picture, the
 * light alone and the motion and distance, as `beauty/0001.jpg`, `glow/0001.jpg` and `data/0001.png`, and `film.json`.
 *
 *     node scripts/showdown/render.mjs <folder> [--fps 24] [--from 0] [--to 60] [--workers 3] [--size 1920x1080] [--only beauty] [--every 1]
 *
 * Frames that are there already are left alone, so it can be stopped and started again.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { HITS, LENGTH, LINES, SHOTS } from '../../examples/showdown/src/script.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, ...rest] = process.argv.slice(2), option = (name, otherwise) => { const i = rest.indexOf(`--${name}`); return i < 0 ? otherwise : rest[i + 1]; };
if (!folder) throw new Error('Where should the frames go?');
const fps = Number(option('fps', 24)), from = Number(option('from', 0)), to = Number(option('to', LENGTH)), workers = Number(option('workers', 3)), every = Number(option('every', 1)), only = option('only', null);
const [width, height] = option('size', '1920x1080').split('x').map(Number), port = 5310 + Math.floor(process.pid % 200);
const file = (kind, f) => path.join(folder, kind, `${String(f).padStart(4, '0')}.${kind === 'data' ? 'png' : 'jpg'}`);
const kinds = only ? [only] : ['beauty', 'glow', 'data'];
for (const kind of kinds) mkdirSync(path.join(folder, kind), { recursive: true });
writeFileSync(path.join(folder, 'film.json'), JSON.stringify({ fps, length: LENGTH, width, height, shots: SHOTS, lines: LINES, hits: HITS }, null, 2));

const wanted = [];
for (let f = Math.round(from * fps); f < Math.round(to * fps); f += every) if (!kinds.every((k) => existsSync(file(k, f)))) wanted.push(f);
const root = fileURLToPath(new URL('../../examples/showdown', import.meta.url));
const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
const start = Date.now();
let done = 0;

// A second of film at a time to whoever is free: what moved is told from the frame before.
const blocks = [];
for (let i = 0; i < wanted.length; i += 24) blocks.push(wanted.slice(i, i + 24));

async function work() {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(300000);
  page.on('pageerror', (e) => console.error(e.stack));
  page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
  for (let tries = 0; ; tries++) { try { await page.goto(`http://localhost:${port}/?render`); break; } catch (e) { if (tries > 40) throw e; await new Promise((r) => { setTimeout(r, 250); }); } }
  await page.waitForFunction(() => globalThis.showdown?.ready);
  let last = -9;
  while (blocks.length) for (const f of blocks.shift()) {
    const shots = await page.evaluate(({ f, fps, kinds, on }) => {
      const { stage, film, passes } = globalThis.showdown, canvas = stage.renderer.domElement, draw = () => stage.render(), made = {};
      const shot = film.shotAt(f / fps), before = (f - 1) / fps;
      if (before < shot.from) passes.cut(); else if (!on && kinds.includes('data')) { passes.cut(); film.seek(before); passes.note(); }
      film.seek(f / fps);
      for (const kind of kinds) {
        if (kind === 'beauty') draw(); else passes[kind](draw);
        made[kind] = canvas.toDataURL(kind === 'data' ? 'image/png' : 'image/jpeg', 0.96);
      }
      return made;
    }, { f, fps, kinds, on: f === last + 1 });
    last = f;
    for (const [kind, url] of Object.entries(shots)) writeFileSync(file(kind, f), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    if (++done % 10 === 0) console.log(`${done} of ${wanted.length}, ${((Date.now() - start) / done / 1000).toFixed(2)} s a frame`);
  }
  await browser.close();
}
await Promise.all(Array.from({ length: Math.min(workers, blocks.length) }, work));
console.log(`${done} frames in ${((Date.now() - start) / 1000).toFixed(0)} s`);
server.kill();
