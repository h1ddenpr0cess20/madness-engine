/** The page: one picture, one strip of controls, and the clock that both are drawn to, which is the sound's own. */
import { createFilm } from './film.js';
import { BEAT, LENGTH, SCENES } from './score.js';

const $ = (id) => document.getElementById(id), canvas = $('page'), asked = new URLSearchParams(location.search), still = asked.has('still'), DURATION = LENGTH * BEAT;
/** What the page shows before it is played. */
const POSTER = 116.6 * BEAT;
document.documentElement.classList.toggle('still', still);
const lost = (said) => { document.body.dataset.said = said; document.body.classList.add('lost'); };

/** The whole tune, as two sides of tape. */
function sound(rate = 48000) {
  return new Promise((done, failed) => {
    const w = new Worker(new URL('./recorder.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => { w.terminate(); done(data); }; w.onerror = (e) => { w.terminate(); failed(new Error(e.message || 'the recorder stopped')); }; w.postMessage(rate);
  });
}

// ——— The size of the page: fewer dots if the machine cannot keep up.
let film = null, sharp = 1;
/** (A picture that stands still is as sharp as it can be.) */
function size() {
  const r = canvas.getBoundingClientRect(), d = still ? devicePixelRatio : Math.min(devicePixelRatio, 2, 1600 / Math.max(1, r.width)) * (playing ? sharp : 1), W = Math.max(2, Math.round(r.width * d)), H = Math.max(2, Math.round(r.height * d));
  if (canvas.width === W && canvas.height === H) return false;
  canvas.width = W; canvas.height = H; return true;
}

// ——— The clock. The place in the film is worked out from what is heard, not from what has been sent to be heard.
const audio = still ? null : new AudioContext(), volume = audio?.createGain(); volume?.connect(audio.destination);
let tape = null, source = null, playing = false, from = 0, began = 0, begun = false;
const now = () => (tape ? audio.currentTime - (audio.outputLatency || audio.baseLatency || 0) : performance.now() / 1000);
const place = () => (playing ? Math.min(DURATION, Math.max(from, from + now() - began)) : from);
function halt() { if (!playing) return; from = place(); playing = false; source?.stop(); source = null; }
async function go() {
  if (from >= DURATION - 0.05) from = 0;
  begun = true; await audio.resume(); if (playing) return;
  if (tape) { source = audio.createBufferSource(); source.buffer = tape; source.connect(volume); source.start(audio.currentTime + 0.06, from); began = audio.currentTime + 0.06; } else began = now();
  playing = true; show(); requestAnimationFrame(frame);
}
function rest() { size(); film?.seek(from); show(); }
function seek(t) { const was = playing; halt(); from = Math.min(DURATION, Math.max(0, t)); begun = true; if (was && from < DURATION) go(); else rest(); }
const toggle = () => { if (!film || $('play').disabled) return; if (playing) { halt(); rest(); } else go(); };

let last = 0, slow = 0, quick = 0;
function frame(at) {
  if (!playing) return;
  const took = at - last; last = at;
  // (Judged over about a second, and never in the middle of a pause.)
  if (took < 250) { slow = took > 26 ? slow + 1 : Math.max(0, slow - 0.5); quick = took < 18 ? quick + 1 : 0; }
  if (slow > 30 && sharp > 0.45) { sharp *= 0.8; slow = 0; } else if (quick > 900 && sharp < 1) { sharp = Math.min(1, sharp / 0.9); quick = 0; }
  size(); const t = place(); film.seek(t);
  if (t >= DURATION) { halt(); rest(); return; }
  show(); requestAnimationFrame(frame);
}

// ——— The strip.
const reel = $('reel'), pin = document.createElement('b'), scraps = SCENES.map((s) => { const i = document.createElement('i'); i.style.cssText = `left:${(100 * s.from) / LENGTH}%;width:calc(${(100 * (s.to - s.from)) / LENGTH}% - 2px);background:var(--${s.page === 'black' ? 'bone' : s.page})`; reel.append(i); return i; });
reel.append(pin); reel.setAttribute('aria-valuemax', Math.round(DURATION));
function show() {
  const t = begun ? place() : 0, said = playing ? 'Pause' : t >= DURATION ? 'Again' : 'Play';
  if (!$('play').disabled && $('play').textContent !== said) $('play').textContent = said;
  pin.style.left = `${(100 * t) / DURATION}%`; SCENES.forEach((s, i) => scraps[i].classList.toggle('gone', t > s.from * BEAT));
  if (+reel.getAttribute('aria-valuenow') !== Math.round(t)) { reel.setAttribute('aria-valuenow', Math.round(t)); reel.setAttribute('aria-valuetext', `${Math.round(t)} seconds of ${Math.round(DURATION)}`); }
}
function mute() { const on = $('sound').getAttribute('aria-pressed') !== 'true'; $('sound').setAttribute('aria-pressed', on); $('sound').textContent = on ? 'Sound on' : 'Sound off'; volume.gain.setTargetAtTime(on ? 1 : 0, audio.currentTime, 0.015); }
const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());

function controls() {
  const to = (e) => { const r = reel.getBoundingClientRect(); return (DURATION * Math.min(1, Math.max(0, e.clientX - r.left) / r.width)); };
  let was = false, held = false;
  reel.addEventListener('pointerdown', (e) => { if (!film) return; reel.setPointerCapture(e.pointerId); held = true; was = playing; halt(); seek(to(e)); });
  reel.addEventListener('pointermove', (e) => { if (held) seek(to(e)); });
  for (const end of ['pointerup', 'pointercancel']) reel.addEventListener(end, () => { if (held && was) go(); held = false; });
  $('play').addEventListener('click', toggle); canvas.addEventListener('click', toggle); $('sound').addEventListener('click', mute); $('full').addEventListener('click', full);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !film) return;
    const k = e.key.toLowerCase();
    if (k === ' ' && e.target.tagName !== 'BUTTON') toggle(); else if (k === 'arrowright') seek(place() + 4 * BEAT); else if (k === 'arrowleft') seek(place() - 4 * BEAT); else if (k === 'home') seek(0); else if (k === 'end') seek(DURATION); else if (k === 'm') mute(); else if (k === 'f') full(); else return;
    e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) { halt(); rest(); } });
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
size(); if (!still) controls(); show();
const recorded = still ? null : sound(audio.sampleRate).catch((e) => { console.warn('No sound:', e); return null; });
addEventListener('film-lost', () => { halt(); lost('The graphics stopped. Reload the page to go on.'); });
try {
  film = await createFilm(canvas, { sound });
  film.calm = calm.matches && !still; calm.addEventListener('change', () => { film.calm = calm.matches && !still; });
  const at = asked.has('at') ? Math.min(DURATION, Math.max(0, Number(asked.get('at')) || 0)) : null;
  if (at !== null) { from = at; begun = true; }
  film.seek(still ? from : at ?? POSTER); globalThis.film = film;
  addEventListener('resize', () => { if (!playing && size()) film.seek(begun ? from : POSTER); });
  if (!still) {
    $('play').textContent = 'Tuning up'; const sides = await recorded;
    if (sides) { tape = audio.createBuffer(2, sides[0].length, audio.sampleRate); sides.forEach((x, i) => tape.copyToChannel(x, i)); } else { $('sound').disabled = true; $('sound').textContent = 'No sound'; }
    $('play').disabled = false; show();
  }
} catch (e) { console.error(e); lost('This film needs a browser with WebGL 2.'); $('play').textContent = 'No film'; }
