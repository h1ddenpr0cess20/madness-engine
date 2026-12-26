import { readMap, rideMap } from './atlas.js';
import { CITIES } from './map.js';
import { FACTS } from './facts.js';
import { SHIFT, TANK, rankOf, settle, when } from './trip.js';

/** What the story asks for (story.js), done in the world and on the page. */

/** The drive and the mini-games, each fetched when it is wanted: `play(tools, options)` resolves with what came of it. */
const GAMES = {
  drive: () => import('./games/drive.js'), inspect: () => import('./games/inspect.js'), dock: () => import('./games/dock.js'),
  scale: () => import('./games/scale.js'), signs: () => import('./games/signs.js'),
};

export function createDirector(game, trip) {
  const { ui } = game;
  let covered = false, up = null;

  const needles = () => ui.needles({ fuel: [trip.fuel / TANK, `${Math.max(0, Math.round(trip.fuel))} gal`], food: [trip.food / 100, trip.food < 20 ? 'hungry' : trip.food < 55 ? 'peckish' : 'fine'], hours: [1 - trip.driven / SHIFT, `${Math.max(0, SHIFT - trip.driven).toFixed(1)} h`] }, when(trip.clock), `due ${when(trip.due)}`);
  async function cover() { ui.undeck(); if (!covered) { covered = true; await ui.wipe(true); } }
  async function uncover() { if (covered) { covered = false; await ui.wipe(false); } }
  const settled = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const d = {
    async card(title, line) { await cover(); ui.stats(false); await ui.card(title, line); },
    /** Puts up a stop (stops.js): `kind`, and `with` whoever is there. */
    async go(kind, more = {}) {
      await cover();
      game.go(kind, { price: '6.29', ...more });
      up = [kind, more];
      game.sound.mood(more.mood ?? 'lobby');
      // (All of it drawn once before the page is turned.)
      await settled();
      ui.uncard(); ui.hud.classList.remove('driving', 'talking'); ui.stats(kind !== 'curb'); ui.set(trip); needles();
      ui.night(more.night, true);
      await uncover();
    },
    /** The town he is in. */
    town() { const c = CITIES[trip.city]; return d.go(c.kind, { name: c.name, motto: c.motto, night: more_(trip) }); },
    async say(who, words) {
      ui.undeck();
      game.talkTo(who);
      const a = game.actor(who);
      a.talking = true;
      await ui.say({ who, words, at: () => game.overHead(who), quiet: () => { a.talking = false; } });
      a.talking = false;
    },
    /** They have finished talking: the whole place again, without `who`, if they are off. */
    leave(...who) { game.talkTo(null); for (const w of who) { const a = game.actor(w); a.goal = [a.x + (a.x < 0 ? -9 : 9), a.z + 0.4]; const gone = setInterval(() => { if (!a.goal) { clearInterval(gone); a.group.visible = false; } }, 200); } },
    choose: async (options) => { ui.undeck(); ui.hud.classList.add('talking'); return ui.choose(options); },
    async message(from, lines) { ui.undeck(); game.talkTo(null); await ui.message(from, lines); },
    tell: (words) => ui.tell(words), hush: () => ui.hush(),
    command: (options) => { game.talkTo(null); return ui.command(options); },
    map: () => readMap(ui, trip), ride: (road, words) => { ui.undeck(); return rideMap(ui, trip, road, words, () => { game.sound.horn(); d.change({ honks: 1 }); }); },
    book: () => ui.logbook(trip.log),
    honk() { game.sound.horn(); d.change({ honks: 1 }); },
    act(who, clip, how) { game.actor(who).act(clip, how); },
    sound: (name) => game.sound[name]?.(),
    /** Writes `id` (facts.js) in the logbook, the first time. */
    log(id) { if (!FACTS[id]) throw new Error(`no fact: ${id}`); if (trip.log.includes(id)) return; trip.log.push(id); ui.note(`Logged: ${FACTS[id].title}`); },
    change(by) {
      let sum = 0;
      for (const [key, n] of Object.entries(by)) if (n) { trip[key] = key === 'safety' ? Math.max(0, Math.min(100, trip[key] + n)) : key === 'food' ? Math.max(1, Math.min(100, trip[key] + n)) : trip[key] + n; ui.change(key, n); if (key !== 'honks') sum += n; }
      needles();
      if (sum) game.sound[sum < 0 ? 'bad' : 'good']();
    },
    refresh() { ui.set(trip); needles(); },
    async play(name, options = {}) {
      const { play } = await GAMES[name]();
      await cover();
      game.talkTo(null);
      ui.stats(name === 'drive'); ui.hud.classList.toggle('driving', name === 'drive'); ui.uncard(); needles();
      const props = [], add = (o) => { props.push(o); game.stage.scene.add(o); return o; }, set = game.set;
      if (name === 'drive') { game.sound.mood(null); game.clear(); for (const a of game.here) a.group.visible = false; }
      const result = await play({ game, GFX: game.GFX, ui, sound: game.sound, add, trip, say: d.say, log: d.log, change: d.change, async begin(title, lines) { await settled(); await uncover(); await ui.howto(title, lines); } }, options);
      await cover();
      for (const o of props) game.stage.scene.remove(o);
      ui.panel(null);
      if (name !== 'drive' && set && up) { game.go(up[0], { price: '6.29', ...up[1] }); await settled(); ui.stats(true); ui.night(up[1].night, true); needles(); await uncover(); }
      return result;
    },
    async ending({ title, line }) {
      ui.undeck(); ui.stats(false);
      const { el } = ui, { lines, net, hourly } = settle(trip), again = el('button', { className: 'pen', textContent: 'Another load' }), book = el('button', { className: 'pen', textContent: 'Read the logbook' });
      const dollars = (n) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
      const bill = el('table', { className: 'bill' }, ...[['What was in your pocket', trip.cash], ...lines, ['You made', Math.round(net)]].map(([a, b]) => el('tr', {}, el('td', { textContent: a }), el('td', { textContent: dollars(b) }))));
      game.sound.win();
      const over = ui.show(el('div', { id: 'end', className: 'over' }, el('p', { textContent: 'Ending: one of three' }), el('h1', { textContent: title }), el('p', { textContent: line }), bill,
        el('p', { textContent: `${Math.round(trip.miles).toLocaleString('en-US')} miles (it could be done in ${trip.best.toLocaleString('en-US')}) · ${dollars(Math.round(hourly * 100) / 100)} an hour, counting the hours · ${trip.honks} honks · ${trip.log.length} of ${Object.keys(FACTS).length} things learned` }),
        el('p', { className: 'big', textContent: `You are now: ${rankOf(trip)}` }), el('div', { className: 'row' }, book, again),
        el('p', { className: 'fine', textContent: 'The people in this are made up. The facts in the logbook are not, and each says where it is from.' })));
      for (;;) { if (await ui.pickOne([book, again], { start: 1 }) === 1) break; await ui.logbook(trip.log); }
      over.remove();
    },
  };
  const more_ = (t) => { const h = (t.clock + 6) % 24; return h < 6 || h >= 17.5; };
  ui.book.addEventListener('click', () => { if (!ui.busy && !game.playing) d.book(); });
  return d;
}
