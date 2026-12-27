/** The picture, worked out from the beat alone: `draw(beat)` draws that moment of the song, whatever was drawn before. */
import { hash } from './camera.js';
import { createLamp, RADIUS } from './lamp.js';
import { rigOf } from './rig.js';
import { createDirector } from './scenes.js';
import { createScore } from './score.js';
import { renderSong } from './sound.js';
import { venueOf } from './venues.js';

/** How much is done: how thick the haze, how hard the page is knocked, how much the lamps bleed, whether the lights kick. */
export const AMOUNTS = { clean: { thick: 0.6, jolt: 0, bleed: 0.25, kicks: false }, show: { thick: 1, jolt: 1, bleed: 0.42, kicks: true }, fried: { thick: 1.9, jolt: 2, bleed: 0.75, kicks: true } };

/** The film made by hand: 22 bars at the Stadium, a venue of the tour's lights to a scene, and nothing twice. */
export const TOUR = {
  venue: 'stadium', bars: 21, end: 80, seconds: 42,
  reel: [
    ['ember', 2, 'dive'], ['horizon', 2, 'egypt'],
    ['giant', 1, 'garage'], ['grain', 1, 'studio'], ['phases', 2, 'western'], ['ricochet', 1, 'club'], ['eclipse', 2, 'festival'], ['rollover', 1, 'dock'],
    ['slam', 1, 'stadium'], ['spiral', 2, 'scifi'], ['cuts1', 1, 'tokyo'], ['ballroom', 2, 'musical'], ['quarry', 1, 'rio'], ['encore', 1, 'arena'],
    ['bow', 1, 'stadium'], ['far', 2, 'dive'],
  ],
};

/** `tour` is a film as above, or null for `venue`'s own song from the top, with no end. */
export function createFilm(canvas, { tour = null, venue = venueOf(tour?.venue), seed = 0, seconds = tour?.seconds ?? 60 } = {}) {
  const g = canvas.getContext('2d', { alpha: false }), lamp = createLamp(), small = document.createElement('canvas'), s = small.getContext('2d');
  let score, director;
  function play(v, n = 0) { venue = v; score = createScore(v, tour ? { bars: tour.bars, end: tour.end } : {}); director = createDirector({ score, reel: tour?.reel, seed: n }); }
  play(venue, seed);
  lamp.canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));

  /** `beat` null: the song has not started, and he waits under the lantern, `wall` seconds in. `stone` is a granite to keep him in. */
  function draw(beat, { amount = 'show', wall = 0, flashing = true, stone = null } = {}) {
    const a = AMOUNTS[amount], W = canvas.width, H = canvas.height, idle = beat === null, size = Math.min(W, H), tall = H > W * 1.1; if (idle) beat = wall * 0.8;
    const still = { y: 0, squash: 0, pitch: wall * 0.12, yaw: wall * 0.17, lean: 0, slam: null };
    const plan = idle ? { cue: 'lantern', pose: still, view: { at: [0.5, -0.4, 5], look: [0, 0, 0], fov: 38, roll: 0, x: 0, y: -0.06, k: 0.78 }, scene: { venue: null } } : director.plan(beat, { pose: score.pose(beat), tall });
    const { pose } = plan, at = [0, pose.y * RADIUS, pose.z ?? 0], lit = plan.scene.venue ? venueOf(plan.scene.venue) : venue, feel = (kind, tau) => (idle ? 0 : score.feel(kind, beat, tau) * a.jolt), crash = feel('crash', 0.2), kick = feel('kick', 0.07), sharp = feel('sharp', 0.07);
    const view = { ...plan.view, at: plan.view.at.map((v) => v * RADIUS), look: plan.view.look.map((v) => v * RADIUS), k: plan.view.k * (1 + 0.03 * kick + 0.05 * crash) }, seconds = idle ? wall : beat * score.second, shake = Math.floor(seconds * 30);
    // On a page that stands up he is fitted to its width.
    if (tall) view.k *= Math.min(1, (W / H) * 1.4);
    const rig = rigOf({ cue: plan.cue, venue: lit, score: idle ? null : score, beat, t: plan.t ?? 0, view, at, flashing, kicks: a.kicks, shift: plan.shift ?? 0, drawn: plan.drawn, tall }), slam = pose.slam && plan.ring ? [0.85 + 5.2 * pose.slam.age, 2.6 * pose.slam.height * Math.exp(-pose.slam.age * 5) * (a.jolt ? 1 : 0.4) * score.heat(beat)] : null;
    const picture = lamp.draw(view, W, H, { ...pose, rig, at, slam, time: seconds, thick: a.thick, exposure: 1.25, granite: stone ?? plan.granite ?? lit.granite });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    // The whole page is knocked, by the big hits only.
    g.translate(W / 2 + 0.008 * sharp * size * (shake % 2 ? 1 : -1), H / 2 + (0.009 * kick + 0.012 * crash) * size); g.rotate(0.008 * crash * (hash(shake) - 0.5)); g.translate(-W / 2, -H / 2);
    g.drawImage(picture, 0, 0);
    // What is bright bleeds into what is round it: the picture, small, times itself, laid over soft.
    const w = Math.max(2, Math.round(W / 12)), h = Math.max(2, Math.round(H / 12)); if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
    s.globalCompositeOperation = 'source-over'; s.fillStyle = '#000'; s.fillRect(0, 0, w, h); s.imageSmoothingQuality = 'high'; s.drawImage(picture, 0, 0, w, h); s.globalCompositeOperation = 'multiply'; s.drawImage(small, 0, 0);
    g.globalCompositeOperation = 'lighter'; g.imageSmoothingQuality = 'high';
    for (const [k, n] of [[1, 0.6], [1.03, 0.25], [0.97, 0.25]]) { g.globalAlpha = a.bleed * n; g.drawImage(small, (W * (1 - k)) / 2, (H * (1 - k)) / 2, W * k, H * k); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    return { ...plan, lit };
  }
  let made = null;
  const film = {
    canvas, draw, play, get score() { return score; }, get venue() { return venue; }, amount: 'show', duration: seconds, lamp,
    seek: (t) => draw(Math.max(0, t) / score.second, { amount: film.amount }),
    get cuts() { return director.cuts(seconds / score.second).map((b) => b * score.second); },
    async sound(rate = 48000) { const b = await (made ??= renderSong(venue, rate, seconds, tour)); return [b.getChannelData(0), b.getChannelData(1)]; },
  };
  return film;
}
