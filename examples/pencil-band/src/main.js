/**
 * Five people in colored pencil, and their songs.
 *
 *     npm install && npm run dev
 *
 * `#live` is stream mode: the picture and nothing else, one track after another. For film.mjs: `?still` leaves the clock alone, `?track=2` chooses, `?at=12.5` holds a moment.
 */
import './style.css';
import { arrange } from './arrange.js';
import { ROLES, WHO } from './band.js';
import { createFilm } from './film.js';
import { buildMaker, buildWardrobe, savedLineup, savedSongs } from './panels.js';
import { CAMERAS } from './scenes.js';
import { SONGS } from './songs.js';
import { Player, rehearse, renderSound } from 'madness-engine/audio/band';

start();

async function start() {
  const params = new URLSearchParams(location.search), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList, breathe = () => new Promise((r) => setTimeout(r, 0));
  const still = params.has('still') || params.has('at'), calm = matchMedia('(prefers-reduced-motion: reduce)'); if (still) body.add('still');
  let dpr = Math.min(still ? 2 : 1.25, devicePixelRatio || 1);
  const size = () => { const { clientWidth: w, clientHeight: h } = stage; if (w && h) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); } };
  size();
  const film = await createFilm(canvas, { pixelRatio: Math.max(1, Math.min(innerWidth, innerHeight) * dpr / 900), lineup: still ? undefined : savedLineup(), rested: (who) => { note.textContent = `${ROLES[who]} ${WHO.indexOf(who) < 4 ? 'is on. Next, ' + ROLES[WHO[WHO.indexOf(who) + 1]].toLowerCase() : 'is on. Tuning up'}…`; return breathe(); } }).catch((e) => { note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : `It could not start: ${e.message}`; throw e; });
  const known = new Map(), arrOf = (song) => { const key = JSON.stringify(song); if (!known.has(key)) known.set(key, arrange(song)); return known.get(key); };
  const learnt = new WeakSet();
  /** They run through it once with the sound off, a player at a time. */
  async function learn(arr) { if (learnt.has(arr)) return; for (const job of film.band.learn(arr)) { job(); await breathe(); } learnt.add(arr); }

  let songs = [...SONGS, ...(still ? [] : savedSongs())], now = Math.min(songs.length - 1, Number(params.get('track') ?? 0) || 0), arr = arrOf(songs[now]);
  await learn(arr);
  if (still) {
    const amount = params.get('amount') ?? 'lines', camera = params.get('camera') ?? 'auto', seek = (t) => film.draw(arr, Math.max(0, t / arr.second), { amount, camera });
    globalThis.film = { canvas, duration: arr.round * arr.second, cuts: film.director(arr).cuts.map((b) => b * arr.second), reset: film.reset, seek, band: film.band, director: film.director, arr, async sound(rate = 48000) { const b = await renderSound(arr, this.duration, rate); return [b.getChannelData(0), b.getChannelData(1)]; } };
    seek(Number(params.get('at') ?? 0)); note.remove(); body.add('ready');
  } else run();

  function run() {
    const player = new Player(), play = $('#play'), track = $('#track'), camera = $('#camera'), amount = $('#amount'); let held = 72, dirty = true, busy = false, laps = 0;
    const icon = { play: 'M6 4l14 8-14 8z', stop: 'M6 6h12v12H6z' }, show = () => { play.setAttribute('aria-label', player.playing ? 'Stop' : 'Play'); play.querySelector('path').setAttribute('d', player.playing ? icon.stop : icon.play); };
    const say = (text) => { if (text) { note.textContent = text; stage.append(note); } else note.remove(); };
    const list = () => { track.replaceChildren(...songs.map((s, i) => new Option(s.name, i, false, i === now))); track.title = songs[now].by ?? ''; };
    camera.replaceChildren(...Object.entries(CAMERAS).map(([k, v]) => new Option(v, k))); if (calm.matches) amount.value = 'clean';
    /** Puts on track `i`, and goes on playing if they were. */
    async function choose(i, { from = 0, start = player.playing } = {}) {
      if (busy) return; busy = true; now = (i + songs.length) % songs.length; list(); if (player.playing) player.stop(); show(); const next = arrOf(songs[now]);
      if (!learnt.has(next)) { say('Tuning up…'); await breathe(); await learn(next); }
      // (Its sounds too, a few at a time.)
      if (start) { player.open(); const jobs = rehearse(player.ctx, next); if (jobs.length > 6) say('Tuning up…'); for (let k = 0; k < jobs.length; k++) { jobs[k](); if (k % 4 === 3) await breathe(); } }
      say(null); arr = next; held = start ? 0 : 72; laps = 0; film.reset(); if (start) player.play(arr, from); dirty = true; busy = false; show();
    }
    const toggle = () => { if (busy) return; if (player.playing) { held = player.beat(); player.stop(); dirty = true; show(); } else { player.open(); choose(now, { start: true }); } };
    play.addEventListener('click', toggle); $('#prev').addEventListener('click', () => choose(now - 1)); $('#next').addEventListener('click', () => choose(now + 1)); track.addEventListener('change', () => choose(Number(track.value)));
    $('#volume').addEventListener('input', (e) => player.setVolume(Number(e.target.value))); for (const el of [camera, amount]) el.addEventListener('change', () => { film.reset(); dirty = true; });
    addEventListener('keydown', (e) => { if (live) { if (e.key === 'Escape') leave(); else player.open(); } else if (e.key === ' ' && !e.target.closest('button, select, input')) { e.preventDefault(); toggle(); } });

    // ——— The two sheets: one at a time.
    const sheets = { write: $('#maker'), dress: $('#wardrobe') }, open = (which) => { for (const [k, el] of Object.entries(sheets)) { const on = k === which && el.hidden; el.hidden = !on; $(`#${k}`).setAttribute('aria-expanded', on); } };
    for (const k of Object.keys(sheets)) $(`#${k}`).addEventListener('click', () => open(k));
    buildMaker(sheets.write, { current: () => songs[now], put(song, at) { if (at === undefined || at < SONGS.length) { songs.push(song); at = songs.length - 1; } else songs[at] = song; choose(at, { start: true }); return at; }, remove(at) { songs.splice(at, 1); choose(0, { start: false }); }, index: () => now, own: () => songs.slice(SONGS.length), first: SONGS.length, open: () => player.open() });
    buildWardrobe(sheets.dress, { band: film.band, changed: () => { dirty = true; } });

    // ——— Stream mode: it starts itself, plays one track after another, and picks itself up if the sound or the graphics die.
    let live = null; const mark = (url) => { try { history.replaceState(null, '', url); } catch { /* (A framed page may not.) */ } };
    function goLive() {
      if (live) return; live = { was: -1, still: 0, heard: false }; open(null); body.add('live'); if (location.hash !== '#live') mark('#live'); if (!player.playing) choose(now, { start: true });
      live.timer = setInterval(() => {
        const { ctx } = player; if (!ctx || busy) return; const t = ctx.currentTime; if (ctx.state === 'running' && t !== live.was) { Object.assign(live, { was: t, still: 0, heard: true }); say(null); return; }
        live.still += 0.5; ctx.resume().catch(() => {}); if (live.heard) { if (live.still > 15) location.reload(); } else if (live.still > 1.5) say('Click anywhere to start the stream');
      }, 500);
      if (navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.().catch(() => {});
    }
    function leave() { if (!live) return; clearInterval(live.timer); live = null; body.remove('live'); say(null); mark(location.pathname + location.search); if (document.fullscreenElement) document.exitFullscreen(); if (player.playing) toggle(); }
    $('#live').addEventListener('click', goLive); addEventListener('pointerdown', () => { if (live) player.open(); }); addEventListener('hashchange', () => (location.hash === '#live' ? goLive() : leave())); addEventListener('film-lost', () => setTimeout(() => location.reload(), 1500));

    let slow = 0, before = 0, sized = false;
    requestAnimationFrame(function turn() {
      requestAnimationFrame(turn); const wall = performance.now() / 1000, took = wall - before; before = wall; if (sized && !busy) { sized = false; size(); film.reset(); dirty = true; } if (busy || (!player.playing && !dirty)) return; dirty = false;
      const beat = player.playing ? player.beat() : held; film.draw(arr, beat, { amount: amount.value, camera: camera.value });
      if (live && Math.floor(beat / arr.round) !== laps) { laps = Math.floor(beat / arr.round); if (laps >= 2) choose(now + 1, { start: true }); }
      // A machine that cannot keep up is given fewer pixels, not fewer pictures.
      if (took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.030 ? 0.04 : 0); if (slow > 0.6 && dpr > 0.5) { dpr = Math.max(0.5, dpr - 0.2); slow = 0; size(); }
    });
    new ResizeObserver(() => { sized = true; }).observe(stage); list(); say(null); body.add('ready'); if (location.hash === '#live') goLive();
    Object.assign(globalThis, { band: { player, film, choose, toggle, goLive, leave, songs: () => songs } });
  }
}
