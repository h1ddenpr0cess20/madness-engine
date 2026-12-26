/**
 * Captain Claude trains for the morning: a midnight montage, printed in three inks.
 *
 *     npm install && npm run dev
 *
 * `?at=12.5` holds one moment. `?still` leaves the clock alone, for scripts/film.cjs. `?stream` plays with nothing on the page but him.
 */
import { AMOUNTS, createFilm } from './film.js';

const params = new URLSearchParams(location.search), canvas = document.querySelector('#page'), strip = document.querySelector('#strip');
const size = () => { const d = Math.min(params.has('still') ? 2 : 1.5, devicePixelRatio); canvas.width = Math.round(innerWidth * d); canvas.height = Math.round(innerHeight * d); };
size();
const film = await createFilm(canvas, { textureSize: Math.min(innerWidth, innerHeight) < 600 && !params.has('still') ? 1024 : 2048 }).catch((e) => {
  document.querySelector('#wait').textContent = /WebGL/.test(e.message) ? 'This film is drawn with WebGL 2, which this browser does not have.' : 'The film could not be loaded. Reload the page to try again.';
  throw e;
});
if (matchMedia('(prefers-reduced-motion: reduce)').matches) film.amount = 'clean';
globalThis.film = film;
document.body.classList.add('ready');

if (params.has('still') || params.has('at')) film.seek(Number(params.get('at') ?? 0));
else {
  addEventListener('resize', size);
  const [play, sound, amount] = strip.querySelectorAll('button');
  let from = performance.now(), held = null, audio = null, source = null, loud = null;
  // With sound on, the picture keeps to what is heard, not to what has been sent.
  const clock = () => (held ?? (source ? audio.currentTime - loud - (audio.outputLatency || audio.baseLatency || 0) : (performance.now() - from) / 1000));
  const wrap = (t) => ((t % film.duration) + film.duration) % film.duration;
  function hush() { source?.stop(); source = null; }
  async function listen(at) { hush(); source = audio.createBufferSource(); source.buffer = await film.music(audio.sampleRate); source.loop = true; source.connect(audio.destination); source.start(0, at); loud = audio.currentTime - at; }
  function label() { play.textContent = held === null ? 'Pause' : 'Play'; sound.textContent = audio ? 'Sound off' : 'Sound on'; amount.textContent = `Ink: ${film.amount}`; }
  play.onclick = async () => { const t = wrap(clock()); if (held === null) { held = t; hush(); } else { if (audio) await listen(t); held = null; from = performance.now() - t * 1000; } label(); };
  sound.onclick = async () => {
    sound.disabled = true;
    // (The sound is the start of it, so it starts from the start.)
    if (audio) { const t = wrap(clock()); hush(); audio.close(); audio = null; from = performance.now() - t * 1000; } else { audio = new AudioContext(); await film.music(audio.sampleRate); if (held === null) { await listen(0); } }
    sound.disabled = false; label();
  };
  amount.onclick = () => { const names = Object.keys(AMOUNTS); film.amount = names[(names.indexOf(film.amount) + 1) % names.length]; label(); };
  if (params.has('stream')) strip.remove(); else label();
  requestAnimationFrame(function turn() { film.seek(wrap(clock())); requestAnimationFrame(turn); });
}
