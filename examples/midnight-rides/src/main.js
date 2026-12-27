/**
 * Two short films about a machine and whoever is on it, played and cut live, with no end.
 *
 *     npm install && npm run dev
 *
 * `?film=hauler` is the winter one. `#live` is stream mode: the picture and nothing else, for as long as it is left on. For film.mjs: `?still` leaves the
 * clock alone, `?at=12.5` holds a moment, `?amount=clean` how much is done to it.
 */
import './style.css';
import { createFilm } from './film.js';
import { night } from './night.js';
import { Player } from './sound.js';
import { winter } from './winter.js';

const params = new URLSearchParams(location.search), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList;
const still = params.has('still') || params.has('at'), which = params.get('film') === 'hauler' ? 'hauler' : 'rider', make = { rider: night, hauler: winter }[which], calm = matchMedia('(prefers-reduced-motion: reduce)');
document.title = `${make.name} · Midnight Rides`; canvas.setAttribute('aria-label', make.name); document.documentElement.style.setProperty('--page', make.paper); body.add(which); if (still) body.add('still');
for (const a of document.querySelectorAll('[data-film]')) if (a.dataset.film === which) a.setAttribute('aria-current', 'page');

let dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1);
const size = () => { const { clientWidth: w, clientHeight: h } = stage; if (w && h) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); } };
size();
const film = await createFilm(canvas, make, { textureSize: Math.min(innerWidth, innerHeight) < 600 && !still ? 1024 : 2048 }).catch((e) => { note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : 'It could not be loaded. Reload the page to try again.'; throw e; });
film.amount = ['clean', 'lines', 'fried'].includes(params.get('amount')) ? params.get('amount') : 'lines';
globalThis.film = film; note.remove(); body.add('ready');
if (still) film.seek(Number(params.get('at') ?? 0)); else run();

function run() {
  const player = new Player(make), play = $('#play'), amount = $('#amount'), icon = { play: 'M6 4l14 8-14 8z', stop: 'M6 6h12v12H6z' };
  // Before it is started it stands at a moment worth looking at.
  const poster = { rider: 12, hauler: 23.6 }[which] / make.score.second; let held = poster, dirty = true;
  const show = () => { play.setAttribute('aria-label', player.playing ? 'Stop' : 'Play'); play.querySelector('path').setAttribute('d', player.playing ? icon.stop : icon.play); };
  const toggle = () => { if (player.playing) { held = player.beat(); player.stop(); } else { film.reset(); player.play(0); } dirty = true; show(); };
  play.addEventListener('click', toggle); $('#volume').addEventListener('input', (e) => player.setVolume(Number(e.target.value))); amount.addEventListener('change', () => { dirty = true; });
  if (calm.matches) amount.value = 'clean';
  addEventListener('keydown', (e) => { if (live) { if (e.key === 'Escape') leave(); else player.open(); } else if (e.key === ' ' && !e.target.closest('button, a, select, input')) { e.preventDefault(); toggle(); } });

  // ——— Stream mode: it starts itself, and picks itself up if the sound or the graphics die.
  let live = null;
  function goLive() {
    if (live) return; live = { was: -1, still: 0, heard: false }; body.add('live'); if (location.hash !== '#live') history.replaceState(null, '', '#live');
    if (!player.playing) { film.reset(); player.play(0); } show();
    live.timer = setInterval(() => {
      const { ctx } = player, t = ctx.currentTime;
      if (ctx.state === 'running' && t !== live.was) { Object.assign(live, { was: t, still: 0, heard: true }); note.remove(); return; }
      live.still += 0.5; ctx.resume().catch(() => {});
      // (A browser wants a click before the first sound. OBS does not.)
      if (live.heard) { if (live.still > 15) location.reload(); } else if (live.still > 1.5 && !note.isConnected) { note.textContent = 'Click anywhere to start the stream'; stage.append(note); }
    }, 500);
    if (navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function leave() { if (!live) return; clearInterval(live.timer); live = null; body.remove('live'); note.remove(); history.replaceState(null, '', location.pathname + location.search); if (document.fullscreenElement) document.exitFullscreen(); if (player.playing) toggle(); }
  $('#live').addEventListener('click', goLive); addEventListener('pointerdown', () => { if (live) player.open(); }); addEventListener('hashchange', () => (location.hash === '#live' ? goLive() : leave()));
  addEventListener('film-lost', () => setTimeout(() => location.reload(), 1500));

  let slow = 0, before = 0;
  requestAnimationFrame(function turn() {
    requestAnimationFrame(turn);
    const wall = performance.now() / 1000, took = wall - before; before = wall;
    if (!player.playing && !dirty) return; dirty = false;
    const plan = film.draw(player.playing ? player.beat() : held, { amount: amount.value }); document.documentElement.style.setProperty('--page', plan.paper);
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.028 ? 0.04 : 0);
    if (slow > 0.6 && dpr > 0.6) { dpr = Math.max(0.6, dpr - 0.2); slow = 0; size(); }
  });
  new ResizeObserver(() => { size(); dirty = true; }).observe(stage);
  if (location.hash === '#live') goLive();
  Object.assign(globalThis, { ride: { player, toggle, goLive, leave } });
}
