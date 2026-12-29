/**
 * Deadhead: X Country California, late at night, with nothing in the trailer. See README.md.
 *
 * `#live` is stream mode: the picture and nothing else. For a contact sheet or a film: `?still` leaves the clock alone and gives `window.film`; `&seed=7` is another
 * night, `&who=owner` holds one of them, `&from=6000` starts that many beats in, `&amount=fried` and `&camera=low` are the controls'.
 */
import '@fontsource/patrick-hand/latin-400.css';
import './style.css';
import { createFilm } from './film.js';
import { BAR, BPM, CAST, TURN, whoHas } from './roster.js';
import { cutsOf } from './scenes.js';
import { createScore } from './score.js';
import { Player, renderSound } from './sound.js';

const CAMERAS = { '': 'Director', low: 'Low', front: 'Front', side: 'Side', orbit: 'Around', behind: 'Behind', bird: 'From above', worm: 'From below', part: 'Close' };
const $ = (id) => document.getElementById(id), LONG = BAR * TURN, { classList } = document.body, breathe = () => new Promise((r) => setTimeout(r, 0));

start().catch((e) => { console.error(e); $('say').textContent = 'It will not start here. It needs a browser with WebGL 2.'; classList.remove('ready'); });

async function start() {
  const ask = new URLSearchParams(location.search), still = ask.has('still'), seed = ask.has('seed') ? Number(ask.get('seed')) || 0 : still ? 3 : Math.floor(Math.random() * 99991), canvas = $('page'), stage = $('stage');
  const picked = new Map(), held = CAST.findIndex((c) => c.id === ask.get('who')), whoOf = (turn) => picked.get(turn) ?? (held >= 0 ? held : whoHas(seed, turn)), score = createScore(seed, whoOf);
  let dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1); if (still) classList.add('still');
  const size = () => { const { clientWidth: w, clientHeight: h } = stage; if (w && h) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); } };
  size(); await document.fonts.load('96px "Patrick Hand"').catch(() => {}); await breathe();
  let n = 0; const film = await createFilm(canvas, { seed, whoOf, score, pixelRatio: Math.max(1, dpr), rested: async (_, it) => { n++; $('say').textContent = it ? `Loading ${n} of ${CAST.length}: ${it.name}` : `Checking the lights: ${Math.min(CAST.length, n - CAST.length)} of ${CAST.length}`; await breathe(); } });
  await film.warm();
  if (still) {
    const second = 60 / BPM, from = Number(ask.get('from') ?? 0) || 0, long = LONG * (Number(ask.get('turns') ?? 3) || 3), amount = ask.get('amount') ?? 'lines', only = ask.get('camera') || null;
    const cuts = cutsOf(seed, from + long, (turn) => CAST[whoOf(turn)].kind, amount !== 'clean').filter((c) => c.beat >= from).map((c) => (c.beat - from) * second);
    globalThis.film = { canvas, duration: long * second, cuts, reset: film.reset, seek: (t) => film.draw(from + t / second, { amount, only }), sound: (rate) => renderSound(score, from, long, rate), inside: film, score, whoOf, CAST };
    $('wait').remove(); classList.add('ready'); film.draw(from + (Number(ask.get('at') ?? 0) || 0), { amount, only }); return;
  }

  // ———————————————————————————————————————————— live
  const player = new Player(score), who = $('who'), amount = $('amount'), camera = $('camera'), ICONS = { play: 'M6 4l14 8-14 8z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z' };
  let dirty = true, shown = -1, live = null, opening = false; const note = $('wait'), say = (text) => { if (text) { $('say').textContent = text; note.hidden = false; note.style.display = ''; } else note.style.display = 'none'; };
  CAST.forEach((c, i) => who.add(new Option(c.name, i))); for (const [k, v] of Object.entries(CAMERAS)) camera.add(new Option(v, k)); if (matchMedia('(prefers-reduced-motion: reduce)').matches) amount.value = 'clean';
  const turnNow = () => Math.floor(player.beat() / LONG + 1e-9), icon = () => { $('play').setAttribute('aria-label', player.playing ? 'Pause' : 'Play'); $('play').querySelector('path').setAttribute('d', player.playing ? ICONS.pause : ICONS.play); };
  const go = (turn) => { player.go(Math.max(0, turn) * LONG); film.reset(); dirty = true; }, toggle = () => { player.setPlaying(!player.playing); icon(); dirty = true; };
  /** Puts `i` on now: this turn over again, theirs. */
  const put = (i) => { const turn = turnNow(); picked.set(turn, i); score.forget(); go(turn); };
  async function hear(on) {
    if (opening) return; const button = $('hear');
    if (on) { opening = true; button.disabled = true; button.textContent = 'Tuning up'; try { await player.open(async (much) => { button.textContent = `Tuning ${Math.round(much * 100)}%`; await breathe(); }); } catch (e) { console.error(e); on = false; } opening = false; button.disabled = false; }
    player.setSounding(on); button.textContent = on ? 'Sound off' : 'Sound on'; button.setAttribute('aria-pressed', on);
  }
  $('play').onclick = toggle; $('prev').onclick = () => go(turnNow() - 1); $('next').onclick = () => go(turnNow() + 1); who.onchange = () => put(Number(who.value)); $('hear').onclick = () => hear(!player.sounding);
  $('volume').oninput = (e) => player.setVolume(Number(e.target.value)); $('tempo').oninput = (e) => player.setTempo(Number(e.target.value)); for (const el of [amount, camera]) el.onchange = () => { film.reset(); dirty = true; }; $('controls').onsubmit = (e) => e.preventDefault();
  addEventListener('keydown', (e) => { if (live) { if (e.key === 'Escape') leave(); return; } if (e.target.closest('button, select, input')) return; if (e.key === ' ') { e.preventDefault(); toggle(); } else if (e.key === 'ArrowRight') go(turnNow() + 1); else if (e.key === 'ArrowLeft') go(turnNow() - 1); });

  // Stream mode: it starts itself, and picks itself up if the sound or the graphics die.
  const mark = (hash) => { try { if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search); } catch { /* (A framed page may not.) */ } };
  function stream() {
    if (live) return; live = { was: -1, still: 0, heard: false }; classList.add('live'); mark('#live'); if (!player.playing) toggle(); if (!player.sounding) hear(true);
    live.timer = setInterval(() => { const { ctx } = player; if (!ctx || opening) return; const t = ctx.currentTime; if (ctx.state === 'running' && t !== live.was) { Object.assign(live, { was: t, still: 0, heard: true }); return; } live.still += 0.5; ctx.resume().catch(() => {}); if (live.heard && live.still > 15) location.reload(); if (!live.heard && live.still > 1 && player.sounding) hear(false); }, 500);
    if (navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.()?.catch(() => {});
  }
  function leave() { if (!live) return; clearInterval(live.timer); live = null; classList.remove('live'); mark(''); if (document.fullscreenElement) document.exitFullscreen(); }
  // (A browser lets nothing be heard before a click. Without one the stream goes on in silence, and the first click brings the strip back.)
  $('live').onclick = stream; stage.onclick = () => (live ? leave() : null); addEventListener('hashchange', () => (location.hash === '#live' ? stream() : leave())); addEventListener('film-lost', () => setTimeout(() => location.reload(), 1500));

  let sized = false, before = 0, slow = 0; new ResizeObserver(() => { sized = true; }).observe(stage);
  player.setPlaying(true); icon(); say(null); classList.add('ready');
  requestAnimationFrame(function frame() {
    requestAnimationFrame(frame); const wall = performance.now() / 1000, took = wall - before; before = wall; if (sized) { sized = false; size(); film.reset(); dirty = true; } if (!player.playing && !dirty) return; dirty = false;
    const beat = player.beat(), turn = Math.floor(beat / LONG + 1e-9); film.draw(beat, { amount: amount.value, only: camera.value || null });
    if (turn !== shown) { shown = turn; for (const k of picked.keys()) if (k < turn - 40) picked.delete(k); } if (document.activeElement !== who) who.value = whoOf(turn);
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.030 ? 0.04 : 0); if (slow > 0.6 && dpr > 0.6) { dpr = Math.max(0.6, dpr - 0.2); slow = 0; size(); film.reset(); }
  });
  Object.assign(globalThis, { deadhead: { player, film, score, whoOf, go, put, seed } }); if (location.hash === '#live') stream();
}
