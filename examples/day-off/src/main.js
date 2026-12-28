/**
 * Day Off: Captain Claude, who could be saving the world, does the dishes. It is played and drawn live, and has no end.
 *
 *     npm install && npm run dev
 *
 * `#live` is stream mode: him and nothing else, for as long as it is left on. For scripts/training-montage/film.mjs: `?still` leaves the clock alone, `?at=12.5` holds a moment,
 * `?seed=7` is another night than the one made by hand, `?for=30` how many seconds of it, `?tape=2` what is playing (tapes.js; -1 for only the house), `?picture=fried` how it is drawn, `?cut=reel` a short one to be held upright.
 */
import './style.css';
import { AMOUNTS, createFilm } from './film.js';
import { Player } from './player.js';
import { beatsOf, createScore, SECOND } from './score.js';
import { TAPES } from './tapes.js';

const params = new URLSearchParams(location.search), still = params.has('still') || params.has('at'), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList;
if (still) body.add('still');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), tapeOf = (v) => { const n = Number(v); return v === null || v === '' || !Number.isInteger(n) || n < -1 || n >= TAPES.length ? null : n; };
let dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1);
const size = () => { const { clientWidth: w, clientHeight: h } = stage; if (w && h) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); } };
size();
const cut = params.get('cut') === 'reel' ? 'reel' : 'film';
const film = await createFilm(canvas, { score: createScore({ seed: Number(params.get('seed') ?? 0), cut }), seconds: Number(params.get('for')) || beatsOf(cut) * SECOND, tape: tapeOf(params.get('tape')), most: still ? 2 : 1.25 }).catch((e) => {
  note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : 'He could not be loaded. Reload the page to try again.';
  throw e;
});
if (Object.hasOwn(AMOUNTS, params.get('picture') ?? '')) film.amount = params.get('picture');
globalThis.film = film;
note.remove(); body.add('ready');
if (still) film.seek(Number(params.get('at') ?? 0)); else run();

function run() {
  const player = new Player(), PLAY = 'M5 2l17 10L5 22z', STOP = 'M4 4h16v16H4z', kept = (() => { try { return JSON.parse(localStorage.getItem('day-off') ?? '{}'); } catch { return {}; } })();
  $('#tape').append(new Option('Whatever is on', ''), ...TAPES.map((t, i) => new Option(t.name, i)), new Option('Just the house', -1));
  if (tapeOf(kept.tape ?? '') !== null) $('#tape').value = kept.tape; if (Object.hasOwn(AMOUNTS, kept.picture ?? '')) $('#picture').value = kept.picture; if (kept.volume >= 0) $('#volume').value = kept.volume;
  const keep = () => { player.tape = tapeOf($('#tape').value); player.setVolume($('#volume').value / 100); try { localStorage.setItem('day-off', JSON.stringify({ tape: $('#tape').value, picture: $('#picture').value, volume: Number($('#volume').value) })); } catch { /* It is only forgotten. */ } };
  keep(); for (const id of ['#tape', '#picture', '#volume']) $(id).addEventListener('input', keep);
  const icon = () => { $('#playIcon').setAttribute('d', player.playing ? STOP : PLAY); $('#play').setAttribute('aria-label', player.playing ? 'Stop' : 'Play'); $('#another').disabled = !player.playing; };
  // The first is the night made by hand; after that, whatever comes.
  let played = 0; const begin = () => player.play(createScore({ seed: played++ ? 1 + Math.floor(Math.random() * 1e5) : Number(params.get('seed') ?? 0), cut })), toggle = () => { if (player.playing) player.stop(); else begin(); icon(); };
  $('#play').onclick = toggle; $('#another').onclick = () => player.skip(); $('#live').onclick = () => goLive(); icon();
  addEventListener('keydown', (e) => { if (live || e.altKey || e.metaKey || e.ctrlKey || e.repeat || e.target.matches?.('select, button')) return; if (e.key === ' ') { e.preventDefault(); toggle(); } if (e.key === 'ArrowRight' && !e.target.matches?.('input')) player.skip(); });

  // ——— Stream mode. It goes on from night to night, and picks itself up if the sound or the graphics die.
  let live = null;
  const wanted = () => location.hash === '#live';
  function goLive() {
    if (live) return;
    live = { was: -1, still: 0, heard: false }; player.alone = true; body.add('live'); if (!wanted()) history.replaceState(null, '', '#live');
    live.timer = setInterval(tend, 500); played++; begin();
    if (navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function tend() {
    const { ctx } = player, t = ctx.currentTime;
    if (ctx.state === 'running' && t !== live.was) { live.was = t; live.still = 0; live.heard = true; note.remove(); return; }
    live.still += 0.5; ctx.resume().catch(() => {});
    // (A browser wants a click before the first sound. OBS does not.)
    if (!live.heard) { if (live.still > 1.5 && !note.isConnected) { note.textContent = 'Click anywhere to start the stream'; stage.append(note); } } else if (live.still > 15) location.reload();
  }
  function leave() { if (!live) return; clearInterval(live.timer); live = null; player.alone = false; player.stop(); body.remove('live'); note.remove(); icon(); history.replaceState(null, '', location.pathname + location.search); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, (e) => { if (!live) return; if (e.key === 'Escape') leave(); else player.open(); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) leave(); });
  addEventListener('hashchange', () => (wanted() ? goLive() : leave()));
  addEventListener('film-lost', () => { if (live) setTimeout(() => location.reload(), 1500); });

  let slow = 0, before = 0;
  requestAnimationFrame(function turn() {
    requestAnimationFrame(turn);
    const wall = performance.now() / 1000, took = wall - before, beat = player.playing ? player.beat() : -1; before = wall;
    if (player.score) film.score = player.score;
    film.draw(beat < 0 ? null : beat, { wall, amount: calm.matches ? 'clean' : $('#picture').value });
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.034 ? 0.04 : 0);
    if (slow > 0.6 && dpr > 0.5) { dpr = Math.max(0.5, dpr - 0.25); slow = 0; size(); }
  });
  new ResizeObserver(size).observe(stage);
  if (wanted()) goLive();
  Object.assign(globalThis, { dayOff: { player, goLive, leave } });
}
