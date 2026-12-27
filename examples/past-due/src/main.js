/**
 * Past Due: he is not going to pay. A siege with no end, engraved like a banknote, and cut as it is played.
 *
 *     npm install && npm run dev
 *
 * `#live` is stream mode: him and them and nothing else, for as long as it is left on. For scripts/training-montage/film.mjs: `?still` leaves the clock alone, `?at=12.5`
 * holds a moment, `?seed=7` is another siege, `?for=30` how many seconds of it, `?defense=2` which way he fights, `?music=surf` to what (music.js), `?camera=low` from
 * where, `?picture=fried` how much is done to it, `?cut=reel` the short one for a phone, and `?size=640x360` a page of just that many pixels.
 */
import './style.css';
import { DEFENSES, partOf } from './defenses.js';
import { AMOUNTS, createFilm } from './film.js';
import { musicOf } from './music.js';
import { Player } from './player.js';
import { ANGLES } from './scenes.js';
import { createScore, REEL_LENGTH, SECOND } from './score.js';
import { createControls } from './ui.js';

const params = new URLSearchParams(location.search), still = params.has('still') || params.has('at'), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList;
if (still) body.add('still');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const [fixedW, fixedH] = (params.get('size') ?? '').split('x').map(Number);
let dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1);
const size = () => { const w = fixedW || Math.round(stage.clientWidth * dpr), h = fixedH || Math.round(stage.clientHeight * dpr); if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; } };
size();
const film = await createFilm(canvas, {
  music: musicOf(params.get('music')), foot: params.get('cut') === 'reel' ? 0.2 : 0,
  textureSize: Math.min(innerWidth, innerHeight) < 600 && !still ? 1024 : 2048,
  score: createScore({ seed: Number(params.get('seed') ?? 1), defense: partOf(DEFENSES[Number(params.get('defense') ?? 0)] ?? DEFENSES[0]), cut: params.get('cut') }), seconds: Number(params.get('for')) || (params.get('cut') === 'reel' ? REEL_LENGTH * SECOND : 60),
}).catch((e) => {
  note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : 'It could not be loaded. Reload the page to try again.';
  throw e;
});
if (Object.hasOwn(AMOUNTS, params.get('picture') ?? '')) film.amount = params.get('picture');
if (Object.hasOwn(ANGLES, params.get('camera') ?? '')) film.angle = params.get('camera');
globalThis.film = film;
note.remove(); body.add('ready');
if (still) film.seek(Number(params.get('at') ?? 0)); else run();

function run() {
  const player = new Player(), begin = (d, into) => player.play(createScore({ seed: 1 + Math.floor(Math.random() * 1e5), defense: partOf(d) }), player.paceOf(d), into);
  const ui = createControls({ angles: ANGLES, player, play: begin, stop: () => player.stop(), live: goLive, strike: (act, how) => player.strike(act, how), tempo: (bpm) => player.setTempo(bpm), changed(d, how) { player.setTempo(player.paceOf(d)); player.change(partOf(d), how); }, music: (into) => { if (player.playing) begin(ui.now, into); } });

  // ——— Stream mode. It goes from one defense to another, a couple of minutes each, and picks itself up if the sound or the graphics die.
  let live = null;
  const wanted = () => location.hash === '#live';
  function goLive() {
    if (live) return;
    live = { was: -1, still: 0, heard: false, next: 0, bag: [] }; player.alone = true; body.add('live'); if (!wanted()) history.replaceState(null, '', '#live');
    live.timer = setInterval(tend, 500); begin(another()); live.next = 90 + 90 * Math.random();
    if (navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function another() { if (!live.bag.length) live.bag = [...ui.mine, ...DEFENSES].sort(() => Math.random() - 0.5); return live.bag.pop(); }
  function tend() {
    const { ctx } = player, t = ctx.currentTime;
    if (ctx.state === 'running' && t !== live.was) { live.was = t; live.still = 0; live.heard = true; note.remove(); live.next -= 0.5; if (live.next < 0) { const d = another(); player.setTempo(player.paceOf(d)); player.change(partOf(d)); live.next = 90 + 90 * Math.random(); } return; }
    live.still += 0.5; ctx.resume().catch(() => {});
    // (A browser wants a click before the first sound. OBS does not.)
    if (!live.heard) { if (live.still > 1.5 && !note.isConnected) { note.textContent = 'Click anywhere to start the stream'; stage.append(note); } } else if (live.still > 15) location.reload();
  }
  function leave() { if (!live) return; clearInterval(live.timer); live = null; player.alone = false; player.stop(); body.remove('live'); note.remove(); history.replaceState(null, '', location.pathname + location.search); if (document.fullscreenElement) document.exitFullscreen(); ui.refresh(); }
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, (e) => { if (!live) return; if (e.key === 'Escape') leave(); else player.open(); });
  addEventListener('hashchange', () => (wanted() ? goLive() : leave()));
  addEventListener('film-lost', () => { if (live) setTimeout(() => location.reload(), 1500); });

  let slow = 0, before = 0;
  requestAnimationFrame(function turn() {
    requestAnimationFrame(turn);
    const wall = performance.now() / 1000, took = wall - before, beat = player.playing ? player.beat() : -1; before = wall;
    // (A slow machine is played to from further ahead, so that the sound does not break up.)
    if (took < 0.4) player.ahead += (Math.min(0.32, Math.max(0.13, took * 2.6)) - player.ahead) * 0.1;
    film.score = player.score ?? film.score;
    const plan = film.draw(beat < 0 ? null : beat, { wall, amount: calm.matches ? 'clean' : live ? 'fried' : ui.picture, angle: live ? 'auto' : ui.angle });
    document.documentElement.style.setProperty('--page', plan.paper);
    ui.at(beat < 0 ? null : beat, plan.at);
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.034 ? 0.04 : 0);
    if (slow > 0.6 && dpr > 0.5) { dpr = Math.max(0.5, dpr - 0.25); slow = 0; size(); }
  });
  new ResizeObserver(size).observe(stage);
  if (wanted()) goLive();
  Object.assign(globalThis, { montage: { player, ui, goLive, leave } });
}
