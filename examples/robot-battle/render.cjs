/**
 * Renders frames [from, to) of the film to JPEGs in a folder, with headless Chromium (WebGL 2).
 *   node render.js <outdir> <from> <to>
 * Run several at once on different ranges, then join with ffmpeg (see render.sh).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const [out, a, b] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const failed = new Promise((_, rej) => page.on('pageerror', (e) => rej(new Error(e.message))));
  await page.goto('file://' + path.resolve(__dirname, 'index.html'));
  await Promise.race([page.waitForFunction('window.__ok', null, { timeout: 300000 }), failed]);
  const fps = await page.evaluate('window.FPS');
  await page.evaluate((t) => window.warmUp(t), +a / fps);
  const t0 = Date.now();
  for (let f = +a; f < +b; f++) {
    const file = `${out}/f${String(f).padStart(5, '0')}.jpg`;
    if (fs.existsSync(file)) continue;
    await page.evaluate((t) => window.renderFrame(t), f / fps);
    await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
    if ((f - a) % 24 === 23) console.log(`${out}: frame ${f} (${((Date.now() - t0) / (f - a + 1) / 1000).toFixed(2)} s/frame)`);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
