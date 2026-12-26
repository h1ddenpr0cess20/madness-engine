import '@fontsource/patrick-hand';
import './style.css';
import { createStage } from 'madness-engine/stage';
import { createInput } from 'madness-engine/input';
import { defineView } from 'madness-engine/view';
import { saveSlot } from 'madness-engine/storage';
import { createGame } from './game.js';
import { createDirector } from './director.js';
import { createSound } from './sound.js';
import { createUi } from './ui.js';
import { tell } from './story.js';
import { newTrip, sound as whole } from './trip.js';
import { CITIES } from './map.js';

const params = new URLSearchParams(location.search), host = document.getElementById('game'), root = document.getElementById('ui'), loading = document.getElementById('loading');
const slot = saveSlot('x-country-california.v1');

async function open() {
  // The lettering is drawn into the world, so it has to be here first.
  await Promise.race([document.fonts.load('40px "Patrick Hand"'), new Promise((r) => setTimeout(r, 3000))]);
  const { createView } = defineView({ home: { yaw: 0.16, pitch: 0.12, zoom: 1.6 }, limits: { pitch: [0.02, 1.55], zoom: [0.2, 9] } });
  const stage = await createStage(host, { view: createView(), backdrop: '#ffffff', shadows: false, lens: { distance: 8, fov: 34 }, depth: { far: 1400 }, label: 'X Country California' });
  const sound = createSound(), ui = createUi(root, sound);
  const input = createInput(host, {
    anchor: () => null,
    presses: { Enter: 'act', Space: 'act', Tab: 'view', ArrowLeft: 'left', ArrowDown: 'down', ArrowUp: 'up', ArrowRight: 'right', Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5' },
    padPresses: (b, sx, sy) => ({ act: b(0), view: b(3), jake: b(2), up: b(12) || sy < -0.6, down: b(13) || sy > 0.6, left: b(14) || sx < -0.6, right: b(15) || sx > 0.6 }),
  });
  addEventListener('keydown', (e) => { if (e.code === 'Tab') e.preventDefault(); });
  const game = await createGame({ stage, input, ui, sound });
  game.bot = params.has('bot');
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => sound.audio.wake());
  ui.mute.addEventListener('click', () => { sound.audio.wake(); ui.muted(sound.audio.toggleMute()); });
  ui.muted(sound.audio.muted);

  const before = whole(slot.read()) ? slot.read() : null;
  game.go('desert', { name: 'California', motto: 'You are already in it' });
  game.nicky.act({ clip: 'idle' }, { stay: true });
  const tall = innerWidth < innerHeight;
  game.shot(tall ? { x: 1.4, y: 3.2, z: 0, zoom: 2.9, yaw: 0.2, pitch: 0.08 } : { x: 0.2, y: 2.6, z: 0, zoom: 2.05, yaw: 0.24, pitch: 0.07 }, true);
  stage.run(game.update);

  async function title() {
    const { el } = ui, b = (words) => el('button', { className: 'pen', textContent: words }), sizes = [[2, 'Short haul: 2 pickups'], [3, 'Regular haul: 3 pickups'], [5, 'Long haul: 5 pickups']];
    const buttons = [...(before ? [b(`Continue: ${CITIES[before.city].name}, ${before.got.length} of ${before.want.length} loaded`)] : []), ...sizes.map((s) => b(s[1]))];
    const page = ui.show(el('div', { id: 'title' }, el('h1', { innerHTML: 'X Country<br>California' }), el('div', { className: 'sub', textContent: 'He ran product. He ran a fund. Now he runs lettuce.' }), el('nav', {}, ...buttons), el('footer', { textContent: 'The people are made up. The facts are looked up. The potholes are to scale.' })));
    loading.remove();
    const which = await ui.pickOne(buttons, { start: before ? 0 : 1 });
    page.remove();
    return before && which === 0 ? before : newTrip({ pickups: sizes[which - (before ? 1 : 0)][0], seed: 1 + Math.floor(Math.random() * 1e6) });
  }
  const asked = params.get('from'), seed = Number(params.get('seed')) || 7;
  const trip = asked ? { ...newTrip({ pickups: 3, seed }), city: CITIES[asked] ? asked : 'longbeach', beats: ['fired', 'yard'] } : await title();
  loading.remove?.();
  sound.audio.wake();
  ui.set(trip);
  const director = createDirector(game, trip);
  // For looking into from the console, and for driving in a test.
  globalThis.xcc = { game, trip, director, ui };
  if (params.get('test')) return;
  await director.ending(await tell(director, trip, (t) => slot.write(t)));
  slot.write(null);
  if (location.search) location.search = ''; else location.reload();
}
open().catch((err) => {
  console.error(err);
  loading.textContent = 'The pen ran out. This needs a browser with WebGL 2 or WebGPU.';
  root.append(loading);
});
