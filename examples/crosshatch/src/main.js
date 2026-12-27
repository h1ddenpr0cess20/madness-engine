/**
 * Angst and six colored pencils.
 *
 *     npm install && npm run dev
 *
 * `#live` is stream mode: the picture and nothing else. For film.mjs: `?still` leaves the clock alone, `?seed=3` is another page, `?wears=bomber`,
 * `?amount=fried`, `?rounds=2`, and `?at=12.5` holds a moment.
 */
import './style.css';
import { finely } from 'madness-engine/crosshatch';
import { createFilm } from './film.js';
import { createScore, ROUND, SECOND } from './score.js';
import { Player, renderSound } from './sound.js';
import { CLOTHES, lookOf } from './wardrobe.js';

start();

async function start() {
  const params = new URLSearchParams(location.search), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList, breathe = () => new Promise((r) => setTimeout(r, 0));
  const still = params.has('still') || params.has('at'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches; if (still) body.add('still');
  const dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1); let share = 1; // (How much of all that a slow machine is let off.)
  // A small page is drawn bigger than it is shown: see `finely`.
  const size = () => { const { clientWidth: w, clientHeight: h } = stage, k = dpr * finely(w * dpr, h * dpr) * share; if (w && h) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); } };
  size(); await breathe();
  const film = await createFilm(canvas).catch((e) => { note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : `It could not start: ${e.message}`; throw e; });
  const names = Object.keys(CLOTHES), dress = (id) => film.him.dress(lookOf(id, film.him.man.choices.outfits)), has = (v, list, or) => (list.includes(v) ? v : or); let worn = has(params.get('wears'), names, 'hoodie'); dress(worn);
  let score = createScore(Math.abs(Math.floor(Number(params.get('seed')) || 0)));

  if (still) {
    const amount = has(params.get('amount'), ['clean', 'lines', 'fried'], 'lines'), rounds = Math.min(8, Math.max(1, Number(params.get('rounds')) || 1)), seek = (t) => film.draw(score, Math.max(0, t * SECOND), { amount });
    globalThis.film = { canvas, duration: (rounds * ROUND) / SECOND, cuts: film.director(score).cuts(rounds).map((b) => b / SECOND), reset: film.reset, seek, score, him: film.him, async sound(rate = 48000) { const b = await renderSound(score, this.duration, rate); return [b.getChannelData(0), b.getChannelData(1)]; } };
    seek(Number(params.get('at') ?? 0)); note.remove(); body.add('ready'); return;
  }

  const player = new Player(), play = $('#play'), wears = $('#wears'), amount = $('#amount'); let held = 100.4, dirty = true, live = null, round = 0;
  wears.replaceChildren(...names.map((id) => new Option(CLOTHES[id].name, id, false, id === worn))); if (calm) amount.value = 'clean';
  const show = () => { play.setAttribute('aria-label', player.playing ? 'Stop' : 'Play'); play.querySelector('path').setAttribute('d', player.playing ? 'M6 6h12v12H6z' : 'M6 4l14 8-14 8z'); }, say = (text) => { if (text) { note.textContent = text; stage.append(note); } else note.remove(); };
  let begun = false; const go = () => { player.play(score, begun ? held : 0); begun = true; show(); }, toggle = () => { if (player.playing) { held = player.beat(); player.stop(); dirty = true; show(); } else go(); };
  const change = (id) => { worn = id; wears.value = id; dress(id); film.reset(); dirty = true; };
  /** Another of everything: the tune, the beat, and the way it is all seen. */
  const another = () => { score = createScore(score.seed + 1); film.reset(); held = 0; begun = true; dirty = true; round = 0; if (player.playing) player.play(score, 0); };
  play.addEventListener('click', toggle); $('#another').addEventListener('click', () => { another(); if (!player.playing) go(); }); wears.addEventListener('change', () => change(wears.value)); amount.addEventListener('change', () => { dirty = true; }); $('#volume').addEventListener('input', (e) => player.setVolume(Number(e.target.value)));
  addEventListener('keydown', (e) => { if (live) { if (e.key === 'Escape') leave(); else player.open(); } else if (e.key === ' ' && !e.target.closest('button, select, input')) { e.preventDefault(); toggle(); } });

  // Stream mode: it starts itself, changes his clothes between rounds, and picks itself up if the sound or the graphics die.
  const mark = (url) => { try { history.replaceState(null, '', url); } catch { /* (A framed page may not.) */ } };
  function goLive() {
    if (live) return; live = { was: -1, still: 0, heard: false }; body.add('live'); sized = true; if (location.hash !== '#live') mark('#live'); if (!player.playing) go();
    live.timer = setInterval(() => {
      const { ctx } = player, t = ctx.currentTime; if (ctx.state === 'running' && t !== live.was) { Object.assign(live, { was: t, still: 0, heard: true }); say(null); return; }
      live.still += 0.5; ctx.resume().catch(() => {}); if (live.heard) { if (live.still > 15) location.reload(); } else if (live.still > 1.5) say('Click anywhere to start the stream');
    }, 500);
    if (navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function leave() { if (!live) return; clearInterval(live.timer); live = null; body.remove('live'); say(null); mark(location.pathname + location.search); if (document.fullscreenElement) document.exitFullscreen(); if (player.playing) toggle(); }
  $('#live').addEventListener('click', goLive); addEventListener('pointerdown', () => { if (live) player.open(); }); addEventListener('hashchange', () => (location.hash === '#live' ? goLive() : leave())); addEventListener('film-lost', () => setTimeout(() => location.reload(), 1500));

  let slow = 0, before = 0, sized = false;
  requestAnimationFrame(function turn() {
    requestAnimationFrame(turn); const wall = performance.now() / 1000, took = wall - before; before = wall; if (sized) { sized = false; size(); film.reset(); dirty = true; } if (!player.playing && !dirty) return; dirty = false;
    const beat = player.playing ? player.beat() : held, now = Math.floor(beat / ROUND); if (live && now !== round) { round = now; change(names[(names.indexOf(worn) + 1) % names.length]); }
    film.draw(score, beat, { amount: amount.value });
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.030 ? 0.04 : 0); if (slow > 0.6 && share > 0.4) { share = Math.max(0.4, share - 0.15); slow = 0; sized = true; }
  });
  new ResizeObserver(() => { sized = true; }).observe(stage); say(null); body.add('ready'); if (location.hash === '#live') goLive();
  globalThis.crosshatch = { player, film, get score() { return score; } };
}
