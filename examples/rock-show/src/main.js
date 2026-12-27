/**
 * Rock, alone in the dark with the Rock'n'roller light show, to the games' own songs.
 *
 *     npm install && npm run dev
 *
 * `#live` is stream mode: him and nothing else, from venue to venue, for as long as it is left on. For film.mjs: `?still` leaves the clock alone,
 * `?at=12.5` holds a moment, `?venue=tokyo&for=30` is that venue's song from the top in place of the film made by hand.
 */
import './style.css';
import { createFilm, TOUR } from './film.js';
import { Player } from './sound.js';
import { GAMES, venueOf, VENUES } from './venues.js';

const params = new URLSearchParams(location.search), still = params.has('still') || params.has('at'), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList;
if (still) body.add('still');
let dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1);
const size = () => { const { clientWidth: w, clientHeight: h } = stage; if (w && h) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); } };
size();
await new Promise((ok) => setTimeout(ok, 30));
let film;
try { film = createFilm(canvas, { tour: still && !params.has('venue') ? TOUR : null, venue: params.has('venue') || !still ? venueOf(params.get('venue')) : undefined, ...(params.has('for') && { seconds: Number(params.get('for')) }) }); } catch (e) {
  note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : 'Rock could not be loaded. Reload the page to try again.';
  throw e;
}
globalThis.film = film;
note.remove(); body.add('ready');
if (still) film.seek(Number(params.get('at') ?? 0)); else run();

function run() {
  const player = new Player(), calm = matchMedia('(prefers-reduced-motion: reduce)'), venues = $('#venue'), kept = (() => { try { return JSON.parse(localStorage.getItem('rock-show')) ?? {}; } catch { return {}; } })();
  const keep = () => { try { localStorage.setItem('rock-show', JSON.stringify({ venue: venues.value, volume: $('#volume').value, amount: $('#amount').value, stone: $('#stone').value })); } catch {} };
  for (const [game, title] of Object.entries(GAMES)) { const group = document.createElement('optgroup'); group.label = title; for (const v of VENUES.filter((q) => q.game === game)) group.append(new Option(v.title, v.id)); venues.append(group); }
  $('#stone').append(new Option("Venue's", ''), ...film.lamp.granites.map((n) => new Option(n[0].toUpperCase() + n.slice(1), n)));
  venues.value = venueOf(params.get('venue') ?? kept.venue).id; $('#volume').value = kept.volume ?? 80; $('#stone').value = film.lamp.granites.includes(kept.stone) ? kept.stone : ''; $('#amount').value = calm.matches ? 'clean' : ['clean', 'show', 'fried'].includes(kept.amount) ? kept.amount : 'show';
  player.volume($('#volume').value / 100);
  let times = 0, live = null;
  const refresh = () => { $('#play').setAttribute('aria-label', player.playing ? 'Stop' : 'Play'); $('#playIcon').setAttribute('d', player.playing ? 'M5 4h14v16H5z' : 'M5 2l17 10L5 22z'); };
  const begin = (v) => { venues.value = v.id; film.play(v, times++); player.play(v); refresh(); keep(); }, stop = () => { player.stop(); refresh(); };
  const step = (n) => { const v = VENUES[(VENUES.findIndex((q) => q.id === venues.value) + n + VENUES.length) % VENUES.length]; if (player.playing || live) begin(v); else { venues.value = v.id; film.play(v, times); keep(); } };
  film.play(venueOf(venues.value));
  $('#play').onclick = () => (player.playing ? stop() : begin(venueOf(venues.value)));
  $('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1); venues.onchange = () => { if (player.playing) begin(venueOf(venues.value)); else { film.play(venueOf(venues.value), times); keep(); } };
  $('#volume').oninput = () => { player.volume($('#volume').value / 100); keep(); }; $('#amount').onchange = $('#stone').onchange = keep; $('#live').onclick = () => goLive();
  addEventListener('keydown', (e) => { if (live || e.target.closest('select, input, button') || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === ' ') { e.preventDefault(); $('#play').click(); } else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); });

  // ——— Stream mode. A song to a venue, and it picks itself up if the sound or the graphics die.
  const wanted = () => location.hash === '#live';
  function goLive() {
    if (live) return;
    live = { was: -1, still: 0, heard: false }; body.add('live'); if (!wanted()) history.replaceState(null, '', '#live');
    if (!player.playing) begin(venueOf(venues.value));
    live.timer = setInterval(tend, 500);
    if (navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function tend() {
    const { ctx } = player, t = ctx.currentTime;
    if (ctx.state === 'running' && t !== live.was) { live.was = t; live.still = 0; live.heard = true; note.remove(); return; }
    live.still += 0.5; ctx.resume().catch(() => {});
    // (A browser wants a click before the first sound. OBS does not.)
    if (!live.heard) { if (live.still > 1.5 && !note.isConnected) { note.textContent = 'Click anywhere to start the stream'; stage.append(note); } } else if (live.still > 15) location.reload();
  }
  function leave() { if (!live) return; clearInterval(live.timer); live = null; body.remove('live'); note.remove(); stop(); history.replaceState(null, '', location.pathname + location.search); if (document.fullscreenElement) document.exitFullscreen(); }
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, (e) => { if (!live) return; if (e.key === 'Escape') leave(); else player.open().catch(() => {}); });
  addEventListener('hashchange', () => (wanted() ? goLive() : leave()));
  addEventListener('film-lost', () => { if (live) setTimeout(() => location.reload(), 1500); });

  let slow = 0, before = 0;
  requestAnimationFrame(function turn() {
    requestAnimationFrame(turn);
    const wall = performance.now() / 1000, took = wall - before; before = wall;
    let beat = player.beat(); if (beat !== null && beat < 0) beat = null;
    // The song is over: on to the next venue, so that nothing is seen twice.
    if (beat !== null && beat >= film.score.lap) { step(1); beat = null; }
    film.draw(beat, { wall, amount: calm.matches ? 'clean' : $('#amount').value, flashing: !calm.matches && $('#amount').value !== 'clean', stone: $('#stone').value || null });
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.028 ? 0.04 : 0);
    if (slow > 0.6 && dpr > 0.5) { dpr = Math.max(0.5, dpr - 0.25); slow = 0; size(); }
  });
  new ResizeObserver(size).observe(stage);
  if (wanted()) goLive();
  Object.assign(globalThis, { show: { player, begin, stop, goLive, leave } });
}
