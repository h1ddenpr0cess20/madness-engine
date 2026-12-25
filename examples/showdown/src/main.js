/**
 * Captain Claude vs. Ram Stealin' Sam: a minute of a longer war, played by the engine.
 *
 *     npm install && npm run dev
 *
 * It plays in a loop. `?at=23.4` holds one moment, `?from=16` starts there. `scripts/showdown` renders it a frame at a
 * time and finishes it in Blender, for which `?render` leaves the clock alone.
 */
import * as GFX from 'madness-engine/gfx';
import { createStage } from 'madness-engine/stage';
import { createHero } from 'madness-engine/people/hero';
import { createRamStealinSam } from 'madness-engine/people/ram-stealin-sam';

import { createCity, paintRoom, paintSky } from './set.js';
import { createFilm } from './film.js';
import { createPasses } from './passes.js';
import { LENGTH, LINES } from './script.js';

const params = new URLSearchParams(location.search), rendering = params.has('render');
const stage = await createStage(document.querySelector('#game'), {
  preference: 'webgl', pixelRatio: rendering ? 1 : 1.5, shadowSize: 2048, sky: paintSky(), room: paintRoom(), depth: { far: 1500, most: 0.5 },
  lights: { hemisphere: { sky: '#8fb0f0', ground: '#3a3f58', intensity: 0.75 }, key: { color: '#ffc392', intensity: 2.3 }, fill: { color: '#6fa8ff', intensity: 0.9 } },
});
const city = createCity(GFX, stage.scene);
const [cap, sam] = await Promise.all([createHero(GFX), createRamStealinSam(GFX)]);
const film = createFilm(GFX, stage, { city, cap, sam });
globalThis.showdown = { stage, film, passes: createPasses(stage), ready: true };

if (params.has('at')) { film.seek(Number(params.get('at'))); stage.render(); } else if (!rendering) {
  const start = performance.now() - 1000 * Number(params.get('from') ?? 0), line = document.querySelector('#line');
  const turn = () => {
    const t = ((performance.now() - start) / 1000) % LENGTH;
    film.seek(t);
    stage.render();
    line.textContent = LINES.find((l) => t >= l.from && t < l.to)?.text ?? '';
    requestAnimationFrame(turn);
  };
  turn();
}
