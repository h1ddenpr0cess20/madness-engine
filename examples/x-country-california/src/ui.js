import { CAST } from './text.js';
import { FACTS, CHECKED } from './facts.js';

/** Everything drawn on the page over the world: speech, choices, his phone, the numbers, what the narrator says, and the line he types on. One thing at a time has the buttons. */

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const touch = matchMedia('(pointer: coarse)').matches;
const NEXT = touch ? 'tap to go on' : 'Space to go on';
/** Letters a second. */
const TALK = 46;

export function createUi(root, sound) {
  /** What has the buttons: { act(), move(by), pick(n) }. */
  let focus = null;
  const press = (name) => {
    if (!focus) return false;
    if (name === 'act' || name === 'tap') focus.act?.(name);
    else if (name === 'up' || name === 'left') focus.move?.(-1);
    else if (name === 'down' || name === 'right') focus.move?.(1);
    else if (/^\d$/.test(name)) focus.pick?.(Number(name) - 1);
    return true;
  };
  // (A button that was clicked would keep the keyboard: Space would press it again, and the line would lose its place.)
  root.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  document.body.classList.toggle('thumbs', touch);
  const show = (e) => { root.append(e); return e; };
  /** Until the button is pressed. */
  const next = (after = 0.15) => new Promise((done) => { const from = performance.now() + after * 1000; focus = { act() { if (performance.now() < from) return; focus = null; sound.tick(); done(); } }; });
  /** A click on an overlay is the button too. */
  const clicks = (e) => { e.addEventListener('pointerdown', (ev) => { if (ev.target.closest('button')) return; ev.preventDefault(); press('act'); }); return e; };

  /** Lets one of `buttons` be picked, with the arrows, a number or a click: which, by its place. */
  const pickOne = (buttons, { start = 0, shut = -1 } = {}) => new Promise((done) => {
    let on = start;
    const from = performance.now() + 180;
    const mark = () => buttons.forEach((b, i) => b.classList.toggle('on', i === on));
    const take = (i) => { if (!buttons[i] || performance.now() < from) return; focus = null; sound.pick(); done(i); };
    buttons.forEach((b, i) => { b.tabIndex = -1; b.addEventListener('pointerenter', () => { on = i; mark(); }); b.addEventListener('click', () => take(i)); });
    focus = { act(name) { if (name === 'act') take(on); }, close: shut < 0 ? null : () => take(shut), move(by) { on = (on + by + buttons.length) % buttons.length; sound.tick(); mark(); }, pick: take };
    mark();
  });

  // The numbers, and the needles.
  const stats = {}, gauges = {}, hud = show(el('div', { id: 'hud', hidden: true }));
  for (const [key, label] of [['cash', 'Cash'], ['safety', 'Safety'], ['honks', 'Honks']]) { const b = el('b', { textContent: '0' }); hud.append((stats[key] = Object.assign(el('div', { className: `stat pen ${key}` }, b, el('small', { textContent: label })), { b, shown: 0, goal: 0 }))); }
  const needles = el('div', { className: 'pen', id: 'gauges' });
  for (const [key, label] of [['fuel', 'Fuel'], ['food', 'Food'], ['hours', 'Legal hours']]) { const bar = el('i'), n = el('span'); needles.append(el('div', {}, el('small', { textContent: label }), el('u', {}, bar), n)); gauges[key] = { bar, n }; }
  const clock = el('div', { id: 'clock', className: 'pen' }, el('b'), el('small'));
  hud.append(needles, clock);
  const dash = show(el('div', { id: 'dash', hidden: true, innerHTML: '<div class="pen mph"><b>0</b><small>mph</small><em></em></div><div class="pen way"><i></i><svg viewBox="0 0 30 16"><path d="M1 12V3h17v9zM18 12V6h6l4 3v3z" fill="#fff" stroke="#000" stroke-width="2"/><circle cx="6" cy="13" r="2.5"/><circle cx="23" cy="13" r="2.5"/></svg><span></span></div><div class="notes"></div><div class="pen heat" hidden><small>Brakes</small><u><i></i></u></div>' }));
  const radio = show(el('div', { id: 'radio', className: 'pen', hidden: true })), sky = show(el('canvas', { id: 'sky', hidden: true }));
  const mute = el('button', { className: 'pen', tabIndex: -1 }), book = el('button', { className: 'pen', textContent: 'logbook', tabIndex: -1, hidden: true });
  show(el('div', { id: 'corner' }, book, mute));
  const notes_ = show(el('div', { id: 'notes' }));
  const wiper = el('div', { id: 'wipe' }), panel = show(el('div', { id: 'panel', className: 'pen', hidden: true }));
  const money = { cash: (n) => `${n < 0 ? '-' : ''}$${Math.round(Math.abs(n)).toLocaleString('en-US')}`, safety: (n) => String(Math.round(n)), honks: (n) => String(Math.round(n)) };

  // What the narrator says, and the line under it. Letters go to the line whatever has the focus; the arrows go to the truck.
  const said = el('div', { id: 'said' }), chips = el('div', { id: 'chips' }), line = el('input', { id: 'line', type: 'text', autocomplete: 'off', spellcheck: false, maxLength: 40, ariaLabel: 'Type a command' });
  line.setAttribute('autocapitalize', 'off');
  const deck = show(el('div', { id: 'deck', hidden: true }, said, chips, el('label', { className: 'pen' }, el('span', { textContent: '>' }), line)));
  let typing = null, fresh = null, fading = 0;
  const enter = (words) => { const w = words.trim(), t = typing; line.value = ''; if (!w || !t) return; if (touch) line.blur(); sound.tick(); t(w); };
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && focus?.close) { e.stopImmediatePropagation(); focus.close(); return; }
    if (!typing || focus || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') { if (line.value.trim()) { e.stopImmediatePropagation(); e.preventDefault(); enter(line.value); } return; }
    if (e.key === ' ' && !line.value.trim()) { line.value = ''; return; }
    if (e.key === 'Escape') { line.value = ''; return; }
    if (e.key.length === 1 || e.key === 'Backspace') { if (document.activeElement !== line) line.focus(); e.stopImmediatePropagation(); }
  }, true);

  // The pedals, for thumbs.
  const push = { left: false, right: false, up: false, down: false, on: false }, pedals = show(el('div', { id: 'pedals', hidden: true }));
  for (const [key, label] of [['left', '◀'], ['right', '▶'], ['down', 'brake'], ['up', 'gas']]) {
    const b = el('button', { className: `pen ${key}`, textContent: label, tabIndex: -1 }), set = (on) => (e) => { e.preventDefault(); push[key] = on; b.classList.toggle('on', on); };
    b.addEventListener('pointerdown', set(true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, set(false));
    pedals.append(b);
  }

  let bubble = null, card = null;
  const drops = [];
  const ui = {
    root, el, show, next, pickOne, clicks, press, touch,
    get busy() { return focus !== null; },
    unfocus() { focus = null; },
    mute, book, hud, stats: (on) => { hud.hidden = !on; book.hidden = !on; },
    muted(on) { mute.textContent = `sound: ${on ? 'off' : 'on'}`; },

    /** The numbers as they are, without a fuss. */
    set(trip) { for (const [key, s] of Object.entries(stats)) { s.goal = s.shown = trip[key]; s.b.textContent = money[key](s.shown); } },
    /** ... and as they change. */
    change(key, by) {
      const s = stats[key];
      if (!s) return;
      s.goal += by;
      s.querySelector('i')?.remove();
      s.append(el('i', { className: by < 0 ? 'down' : '', textContent: `${by < 0 ? '-' : '+'}${money[key](Math.abs(by))}` }));
    },
    /** The needles: how full each is (0 to 1), and what it says; and the time, and when he is due. */
    needles(all, now, due) { for (const [key, [full, words]] of Object.entries(all)) { const g = gauges[key]; g.bar.style.width = `${Math.max(0, Math.min(1, full)) * 100}%`; g.n.textContent = words; g.bar.parentElement.parentElement.classList.toggle('low', full < 0.25); } clock.firstChild.textContent = now; clock.lastChild.textContent = due; },

    /** The narrator says `words` (a line, or some); `him` is what he typed. */
    tell(words, him = false) {
      const lines = [words].flat().map((w) => el('p', { className: him ? 'him' : '', textContent: him ? `> ${w}` : w }));
      said.append(...lines);
      // What is new is read from its start: from what he typed, or the first thing said since.
      if (him || !fresh?.isConnected) fresh = lines[0];
      while (said.children.length > 40) said.firstChild.remove();
      ui.toFresh();
      clearTimeout(fading);
      if (deck.classList.contains('driving')) fading = setTimeout(() => ui.hush(), 7000);
    },
    toFresh() { if (fresh) said.scrollTop += fresh.getBoundingClientRect().top - said.getBoundingClientRect().top - 8; },
    hush() { clearTimeout(fading); fresh = null; said.replaceChildren(); },
    /** The next thing he types, or one of `options` ([what is on the button, what it types]) he presses. */
    command(options = []) {
      return new Promise((done) => {
        deck.hidden = false; deck.classList.remove('driving');
        const take = (w) => { typing = null; chips.replaceChildren(); ui.tell(w.toUpperCase(), true); done(w); };
        chips.replaceChildren(...options.map(([label, words]) => { const b = el('button', { className: 'pen', textContent: label, tabIndex: -1 }); b.addEventListener('click', () => { sound.pick(); take(words); }); return b; }));
        typing = take; line.value = ''; hud.classList.remove('talking');
        ui.toFresh();
        if (!touch) line.focus({ preventScroll: true });
      });
    },
    undeck() { deck.hidden = true; typing = null; line.blur(); },
    /** While he drives: what he types goes to `heard`; null, no more of that. */
    talkback(heard, options = []) {
      if (!heard) { ui.undeck(); pedals.hidden = true; Object.assign(push, { on: false, left: false, right: false, up: false, down: false }); return; }
      ui.hush();
      deck.hidden = false; deck.classList.add('driving');
      typing = (w) => { ui.tell(w.toUpperCase(), true); heard(w); };
      chips.replaceChildren(...options.map(([label, words]) => { const b = el('button', { className: 'pen', textContent: label, tabIndex: -1 }); b.addEventListener('pointerdown', (e) => { e.preventDefault(); heard(words); }); return b; }));
      pedals.hidden = !touch; push.on = touch;
      if (!touch) line.focus({ preventScroll: true });
    },
    pedals: () => (push.on ? { on: push.left || push.right || push.up || push.down, x: Number(push.right) - Number(push.left), y: Number(push.up) - Number(push.down) } : null),
    /** The dashboard, while there is driving: { mph, limit, share (of the way), miles, notes, heat, gear }. */
    dash(d) {
      dash.hidden = !d;
      if (!d) return;
      const [mph, way, notes, heat] = dash.children, n = Math.round(d.mph);
      mph.children[0].textContent = n; mph.children[2].textContent = d.gear ? `${d.limit} max · gear ${d.gear}` : `${d.limit} max`; mph.classList.toggle('over', n > d.limit + 4);
      way.children[0].style.width = `${d.share * 100}%`; way.children[1].style.left = `${d.share * 100}%`; way.children[2].textContent = `${Math.max(0, Math.ceil(d.miles * (1 - d.share)))} mi to go`;
      const words = d.notes.join('  ·  '); if (notes.textContent !== words) notes.textContent = words;
      heat.hidden = d.heat === null || d.heat === undefined; if (!heat.hidden) { heat.querySelector('i').style.width = `${Math.min(1, d.heat) * 100}%`; heat.classList.toggle('over', d.heat > 0.7); }
    },
    radio(who, words) { radio.hidden = !who; if (who) { sound.squelch(); radio.replaceChildren(el('b', { textContent: CAST[who]?.radio ?? CAST[who]?.name ?? who }), words); } },
    /** What is between him and the road: { kind: 'rain' | 'snow', wipers }; null, nothing. */
    weather(w, dt = 0) {
      sky.hidden = !w;
      if (!w) return;
      if (sky.width !== innerWidth || sky.height !== innerHeight) { sky.width = innerWidth; sky.height = innerHeight; }
      const g = sky.getContext('2d'), W = sky.width, H = sky.height, snow = w.kind === 'snow';
      g.clearRect(0, 0, W, H);
      drops.length = Math.min(drops.length, w.wipers ? 90 : 210);
      while (drops.length < (w.wipers ? 90 : 210)) drops.push({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.7 });
      g.strokeStyle = '#000'; g.fillStyle = '#fff'; g.lineWidth = snow ? 1.5 : 1.8; g.beginPath();
      for (const p of drops) {
        p.y += p.v * dt * (snow ? 0.35 : 1.7); p.x += dt * (snow ? Math.sin(p.y * 9 + p.v * 20) * 0.05 : 0.08);
        if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
        const x = (p.x % 1) * W, y = p.y * H;
        if (snow) { g.moveTo(x + 3.5 * p.v, y); g.arc(x, y, 3.5 * p.v * (w.wipers ? 1 : 1.9), 0, 7); } else { g.moveTo(x, y); g.lineTo(x + 5, y + 26 * p.v * (w.wipers ? 1 : 1.7)); }
      }
      if (snow) g.fill();
      g.stroke();
    },
    /** Night turns the paper over; without the headlights there is not much on it. */
    night(on, lights = true) { document.body.classList.toggle('night', Boolean(on)); document.body.classList.toggle('blind', Boolean(on) && !lights); },
    /** What he has learned so far, with where it is from. */
    async logbook(ids) {
      const list = el('div', { className: 'entries' }, ...(ids.length ? [...ids].reverse().map((id) => { const f = FACTS[id]; return el('section', {}, el('h3', { textContent: f.title }), el('p', { textContent: f.words }), el('p', { className: 'from' }, 'From: ', ...f.from.flatMap((u, i) => [i ? ', ' : '', el('a', { href: u, target: '_blank', rel: 'noopener', textContent: new URL(u).hostname.replace(/^www\./, '') })]))); }) : [el('p', { textContent: 'Nothing yet. Things you find out on the road go here, with where they are from.' })]));
      const close = el('button', { className: 'pen', textContent: 'close', tabIndex: -1 }), over = show(el('div', { className: 'over', id: 'logbook' }, el('div', { className: 'pen' }, el('h2', { textContent: `Logbook: ${ids.length} of ${Object.keys(FACTS).length}` }), list, el('p', { className: 'small', textContent: `Looked up in ${CHECKED}. The people are made up. The facts are not.` }), close)));
      await new Promise((done) => { const end = () => { focus = null; done(); }; close.addEventListener('click', end); focus = { act: (n) => { if (n === 'act') end(); }, close: end, move: (by) => { list.scrollTop += by * 120; } }; });
      over.remove();
    },
    panel(words) { panel.hidden = !words; if (words && panel.textContent !== words) panel.textContent = words; },
    toast(words) { root.querySelector('#toast')?.remove(); const t = show(el('div', { id: 'toast', textContent: words })); t.addEventListener('animationend', () => t.remove()); },

    /** A slip of paper in the corner. */
    note(words) { const t = el('div', { className: 'pen', textContent: words }); notes_.append(t); sound.ding(); t.addEventListener('animationend', () => t.remove()); },

    update(dt) {
      for (const [key, s] of Object.entries(stats)) if (s.shown !== s.goal) { s.shown += (s.goal - s.shown) * (1 - Math.exp(-dt * 4)); if (Math.abs(s.goal - s.shown) < 0.6) s.shown = s.goal; s.b.textContent = money[key](s.shown); }
      if (!bubble) return;
      if (bubble.said < bubble.words.length) {
        const was = Math.floor(bubble.said);
        bubble.said = Math.min(bubble.words.length, bubble.said + dt * TALK);
        const n = Math.floor(bubble.said);
        if (n !== was) {
          bubble.head.textContent = bubble.words.slice(0, n);
          bubble.rest.textContent = bubble.words.slice(n);
          if (Math.floor(n / 3) !== Math.floor(was / 3) && /\w/.test(bubble.words[n - 1])) sound.voice(CAST[bubble.who]?.pitch ?? 150);
        }
        if (bubble.said >= bubble.words.length) { bubble.more.hidden = false; bubble.quiet(); }
      }
      const at = bubble.at(), w = bubble.e.offsetWidth, h = bubble.e.offsetHeight;
      const x = Math.max(10, Math.min(innerWidth - w - 10, at.x - w / 2)), y = Math.max(hud.hidden ? 26 : hud.getBoundingClientRect().bottom + 24, Math.min(innerHeight - h - 40, at.y - h - 26));
      bubble.e.style.transform = `translate(${x}px, ${y}px)`;
      bubble.tail.style.left = `${Math.max(40, Math.min(w - 40, at.x - x))}px`;
      bubble.tail.hidden = at.y - 60 < y;
    },
    /** `who` says `words` from `at()` on the page; resolves when it has been read. `quiet()` when they stop talking. */
    say({ who, words, at, quiet = () => {} }) {
      return new Promise((done) => {
        const head = el('span'), rest = el('span', { className: 'rest', textContent: words }), more = el('span', { className: 'more', textContent: '▼', hidden: true });
        const tail = el('div', { className: 'tail', innerHTML: '<svg viewBox="0 0 30 25"><path d="M3 0C7 10 10 17 11 24 17 18 23 9 26 0" fill="#fff" stroke="#000" stroke-width="2.5"/><path d="M4 0h21" stroke="#fff" stroke-width="5"/></svg>' });
        const e = el('div', { id: 'bubble', className: 'pen' }, el('div', { className: 'who', textContent: CAST[who]?.name ?? who }), el('div', { className: 'words' }, head, rest), tail, more);
        hud.classList.add('talking');
        bubble = { who, words, at, quiet, head, rest, more, tail, e, said: 0 };
        clicks(show(e));
        ui.update(0);
        focus = { act() {
          if (bubble.said < words.length) { bubble.said = words.length - 0.001; return; }
          focus = null; bubble = null; e.remove(); sound.tick(); done();
        } };
      });
    },
    async choose(options) {
      const list = el('div', { id: 'choices' }, ...options.map((o) => el('button', { className: 'pen', textContent: o })));
      show(list);
      const i = await pickOne([...list.children]);
      list.remove();
      return i;
    },
    /** A page between scenes; it stays over the world until `uncard()`. */
    async card(title, line) {
      card?.remove();
      card = clicks(show(el('div', { id: 'card', className: 'over' }, el('h1', { textContent: title }), el('p', { textContent: line }))));
      sound.page();
      await Promise.race([wait(2.3), next(0.4)]);
      focus = null;
    },
    get carded() { return card !== null; },
    uncard() { card?.remove(); card = null; },
    /** The page turned over the world (`true`), and off it. */
    async wipe(over) {
      if (!wiper.isConnected) show(wiper);
      wiper.style.visibility = 'visible';
      sound.page();
      const at = (x) => `translateX(${x}%) skewX(-8deg)`;
      await wiper.animate([{ transform: at(over ? -105 : 0) }, { transform: at(over ? 0 : 105) }], { duration: 330, easing: over ? 'ease-out' : 'ease-in', fill: 'forwards' }).finished;
      if (!over) wiper.style.visibility = 'hidden';
    },
    async message(from, lines) {
      const list = el('div', { id: 'phone' }, el('header', { textContent: from })), over = clicks(show(el('div', { className: 'over' }, list)));
      sound.buzz();
      await wait(0.45);
      for (const line of lines) {
        list.append(el('div', { className: 'msg pen', textContent: line }));
        sound.ding();
        await Promise.race([wait(0.35 + line.length * 0.028), next(0.12)]);
      }
      list.append(el('div', { className: 'go-on', textContent: NEXT }));
      await next();
      over.remove();
    },
    /** What a game is and how it is played, until he is ready. */
    async howto(title, lines) {
      sound.page();
      const over = clicks(show(el('div', { id: 'howto', className: 'over' }, el('div', { className: 'pen' }, el('h2', { textContent: title }), ...lines.map((l) => el('p', { textContent: l })), el('div', { className: 'go-on', textContent: touch ? 'tap to start' : 'Space to start' })))));
      await next(0.3);
      over.remove();
    },
  };
  return ui;
}
