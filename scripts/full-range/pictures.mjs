/** Prints the small picture of every move that the list of moves shows. `node scripts/full-range/pictures.mjs http://localhost:5173/` with `npm run dev` going. */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright'), url = process.argv[2] ?? 'http://localhost:5173/', src = fileURLToPath(new URL('../../examples/full-range/src/', import.meta.url));
const browser = await chromium.launch(), page = await browser.newPage(); await page.goto(`${url}?still`, { waitUntil: 'commit' }); await page.waitForFunction(() => globalThis.film, null, { timeout: 60000 });
const { ids, cols, data } = await page.evaluate(async () => {
  const [{ LIST }, { fit, keyOf }, { PAGES }] = await Promise.all(['moves', 'camera', 'press'].map((n) => import(`/src/${n}.js`))), { cast, press } = globalThis.film, W = 264, H = 231, S = 2, cols = 10, sheet = Object.assign(globalThis.document.createElement('canvas'), { width: W * cols, height: H * Math.ceil(LIST.length / cols) }), g = sheet.getContext('2d'); g.fillStyle = PAGES.silver.paper; g.fillRect(0, 0, sheet.width, sheet.height);
  LIST.forEach((m, i) => { const seen = cast.seenOf(m), t = m.stretch ? 1 : m.still ? 0 : m.shot ?? 0.42, view = fit(seen[m.focus && !/^shin/.test(m.focus) ? 'bust' : 'all'], { round: m.angle[0], up: m.angle[1], fov: 28, far: 7.5, roll: 0, rect: { x: 0.07, y: 0.07, w: 0.86, h: 0.86 }, aspect: W / H }); cast.floor.visible = false; cast.play({ move: m, t }); g.drawImage(press.print(cast.scene, view, W * S, H * S, { page: 'silver', flow: 0, pull: 0.6, rings: 2, key: keyOf(view), flat: null, middle: view.look }), (i % cols) * W, Math.floor(i / cols) * H, W, H); });
  return { ids: LIST.map((m) => m.id), cols, data: sheet.toDataURL('image/webp', 0.86) };
});
writeFileSync(`${src}pictures.webp`, Buffer.from(data.split(',')[1], 'base64')); writeFileSync(`${src}pictures.json`, `${JSON.stringify({ cols, ids })}\n`); console.log(ids.length, 'moves'); await browser.close();
