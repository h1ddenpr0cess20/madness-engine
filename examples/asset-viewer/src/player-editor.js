import './hero-editor.css';

/** The viewer edits the same serializable design a game can give createFootballPlayer, createHockeyPlayer, createFigureSkater, createReferee, createSpaceman, createSoldier or createTrainer. */

/** The gear's tabs: what is chosen on each, and the colors that go with it. */
const PAGES = {
  football: {
    Head: { gear: ['Helmet', 'Facemask', 'Visor', 'Chinstrap', 'Helmet stripe', 'Decal', 'Eye black'], colors: ['Helmet', 'Facemask', 'Decal'] },
    Top: { gear: ['Jersey', 'Pads', 'Jersey stripes'], colors: ['Jersey', 'Numbers', 'Trim', 'Undershirt', 'Pads'] },
    Arms: { gear: ['Sleeves', 'Elbows', 'Wrists', 'Gloves'], colors: ['Sleeves', 'Gloves', 'Grip'] },
    Legs: { gear: ['Pants', 'Towel', 'Socks', 'Cleats'], colors: ['Pants', 'Stripe', 'Belt', 'Socks', 'Cleats', 'Soles'] },
  },
  hockey: {
    Head: { gear: ['Helmet', 'Face', 'Visor tint', 'Ear guards', 'Chinstrap', 'Decals'], colors: ['Helmet', 'Cage'] },
    Top: { gear: ['Jersey', 'Stripes', 'Collar', 'Crest', 'Letter', 'Pads'], colors: ['Jersey', 'Numbers', 'Trim', 'Stripe', 'Crest', 'Undershirt', 'Pads'] },
    Hands: { gear: ['Gloves'], colors: ['Gloves', 'Palms'] },
    Legs: { gear: ['Pants', 'Socks', 'Sock tape', 'Skates', 'Steel'], colors: ['Pants', 'Socks', 'Skates', 'Holders', 'Laces'] },
  },
  'hockey goalie': {
    Head: { gear: ['Helmet', 'Mask cage', 'Mask paint', 'Throat guard', 'Decals'], colors: ['Mask', 'Mask paint', 'Cage'] },
    Top: { gear: ['Jersey', 'Stripes', 'Collar', 'Crest', 'Letter', 'Pads'], colors: ['Jersey', 'Numbers', 'Trim', 'Stripe', 'Crest', 'Undershirt', 'Pads'] },
    Hands: { gear: ['Gloves'], colors: ['Leg pads', 'Pad marks', 'Gloves', 'Palms'] },
    Legs: { gear: ['Leg pads', 'Pants', 'Socks', 'Skates', 'Steel'], colors: ['Leg pads', 'Pad marks', 'Pants', 'Socks', 'Skates', 'Holders', 'Laces'] },
  },
  'figure skater': {
    Head: { gear: ['Headpiece'], colors: ['Trim', 'Crystals'] },
    Costume: { gear: ['Costume', 'Skirt', 'Neckline', 'Sleeves', 'Crystals', 'Sash', 'Gloves'], colors: ['Costume', 'Skirt', 'Lining', 'Trim', 'Crystals', 'Mesh', 'Gloves'] },
    Legs: { gear: ['Legs', 'Steel'], colors: ['Tights', 'Trousers', 'Skates', 'Soles', 'Laces'] },
  },
  spaceman: {
    Head: { gear: ['Helmet', 'Visor', 'Bill', 'Ear flap'], colors: ['Helmet', 'Panels', 'Crest', 'Metal', 'Glow'] },
    Suit: { gear: ['Pinstripes', 'Script', 'Pack', 'Chest box'], colors: ['Suit', 'Pinstripes', 'Panels', 'Joints', 'Numbers', 'Trim', 'Pack'] },
    'Gloves and boots': { gear: [], colors: ['Gloves', 'Palms', 'Boots', 'Soles'] },
  },
  soldier: {
    Head: { gear: ['Helmet', 'Mount'], colors: ['Helmet'] },
    Top: { gear: ['Pattern', 'Vest', 'Pouches', 'Radio', 'Gloves'], colors: ['Base', 'Patch', 'Dark', 'Undershirt', 'Vest', 'Webbing', 'Pouches', 'Gloves', 'Grip'] },
    Legs: { gear: ['Knees', 'Boots'], colors: ['Belt', 'Pads', 'Boots', 'Soles'] },
  },
  trainer: {
    Clothes: { gear: ['Shorts', 'Socks', 'Shoes'], colors: ['Shirt', 'Collar', 'Shorts', 'Stripe', 'Socks', 'Shoes', 'Trim', 'Soles'] },
  },
  'football referee': {
    Head: { gear: ['Cap'], colors: ['Cap'] },
    Top: { gear: ['Sleeves', 'Whistle'], colors: ['Shirt', 'Stripes', 'Numbers', 'Undershirt', 'Whistle'] },
    Legs: { gear: ['Trousers', 'Flag', 'Shoes'], colors: ['Trousers', 'Piping', 'Belt', 'Flag', 'Shoes', 'Soles', 'Laces'] },
  },
  'hockey referee': {
    Head: { gear: ['Helmet', 'Face'], colors: ['Helmet'] },
    Top: { gear: ['Armbands', 'Whistle'], colors: ['Shirt', 'Stripes', 'Numbers', 'Armbands', 'Undershirt', 'Whistle'] },
    Legs: { gear: ['Trousers', 'Skates', 'Steel'], colors: ['Trousers', 'Piping', 'Belt', 'Skates', 'Holders', 'Laces'] },
  },
};
/** What of a team's colors its button shows. */
const SWATCHES = { football: ['Helmet', 'Jersey', 'Pants'], hockey: ['Jersey', 'Trim', 'Pants'], 'hockey goalie': ['Jersey', 'Trim', 'Leg pads'], 'figure skater': ['Costume', 'Skirt', 'Trim'], spaceman: ['Suit', 'Panels', 'Glow'], soldier: ['Base', 'Patch', 'Vest'], trainer: ['Shirt', 'Shorts', 'Shoes'], 'football referee': ['Shirt', 'Stripes', 'Trousers'], 'hockey referee': ['Shirt', 'Stripes', 'Armbands'] };
const BODY = ['Height', 'Muscle', 'Mass', 'V taper', 'Waist', 'Hips'];
const FACE = ['Face shape', 'Jaw', 'Chin', 'Cheekbones', 'Chin dimple', 'Brow slope', 'Brow height', 'Eye size', 'Eye spacing', 'Nose width', 'Nose bridge', 'Mouth width', 'Lip volume', 'Smile'];
const IRIS = { brown: 'Brown', lightblue: 'Ice blue', bluegreen: 'Sea green' };

export function editPlayer(player, root, { el, focus }, { teams, positions, sport = 'football' }) {
  const skater = sport === 'figure skater', referee = skater || sport.endsWith('referee'), soldier = sport === 'soldier', trainer = sport === 'trainer', plain = soldier || trainer, named = referee || plain || sport.endsWith('goalie');
  const panel = el('div', { className: 'hero-editor' });
  const tabs = el('div', { className: 'zen-tabs' });
  const fields = el('div', { className: 'zen-fields' });
  const status = el('output', { className: 'zen-status' });
  const row = (name, control, ...rest) => el('label', { className: 'zen-row' }, el('span', {}, name), control, ...rest);
  const button = (text, onclick) => el('button', { type: 'button', onclick }, text);
  const heading = (title) => el('div', { className: 'heading' }, title);
  const title = (key) => key[0].toUpperCase() + key.slice(1);

  function menu(name, options, value, set) {
    const select = el('select', {}, ...options.map((v) => el('option', { value: v }, IRIS[v] ?? title(v))));
    select.value = value;
    select.onchange = () => set(select.value);
    return row(name, select);
  }
  const gear = (key) => menu(key, player.choices.gear[key], player.gear[key], (v) => player.setGear({ [key]: v }));

  function range(key) {
    const [min, max] = player.limits[key], original = player.defaults.features[key];
    const input = el('input', { type: 'range', min, max, step: 0.01, value: player.design.features[key], title: 'Double-click to reset' });
    const value = el('output', {}, Number(input.value).toFixed(2));
    input.oninput = () => {
      player.setFeatures({ [key]: Math.min(max, Math.max(min, Number(input.value))) });
      value.value = Number(input.value).toFixed(2);
    };
    input.ondblclick = () => { input.value = original; input.oninput(); };
    return row(key === 'Height' ? 'Height (m)' : key, input, value);
  }
  function color(key) {
    const input = el('input', { type: 'color', value: player.colors[key] });
    const value = el('code', {}, input.value);
    input.oninput = () => { player.setColors({ [key]: input.value }); value.textContent = input.value; };
    return row(key, input, value);
  }

  const pages = {
    Player: () => {
      const { number, nameplate } = player.design;
      const digits = el('input', { type: 'number', min: 0, max: 99, step: 1, value: number });
      digits.onchange = () => {
        digits.value = Math.min(99, Math.max(0, Math.round(Number(digits.value) || 0)));
        player.setNumber(Number(digits.value));
      };
      const plate = el('input', { type: 'text', value: nameplate, maxLength: 14 });
      plate.onchange = () => { player.customize({ nameplate: plate.value }); plate.value = player.design.nameplate; };
      return [
        ...(skater || plain ? [] : [row('Number', digits)]), ...(referee || plain ? [] : [row('Name on back', plate)]),
        heading(skater ? 'Style' : trainer ? 'Build' : soldier ? 'Role' : 'Position'),
        el('div', { className: 'zen-palettes' }, ...Object.keys(positions).map((name) => button(name, () => { player.setPosition(name); render(); }))),
        heading(referee || trainer ? 'Look' : soldier ? 'Army' : 'Team colors'),
        el('div', { className: 'zen-palettes' }, ...Object.entries(teams).map(([name, values]) => {
          const b = button(name, () => { player.setTeam(name); render(); });
          b.prepend(...SWATCHES[sport].map((k) => el('i', { style: `background:${values[k]}` })));
          return b;
        })),
      ];
    },
    ...Object.fromEntries(Object.entries(PAGES[sport]).map(([name, page]) => [name, () => [...page.gear.map(gear), heading('Colors'), ...page.colors.map(color)]])),
    Body: () => [
      ...BODY.map(range), color('Skin'),
      heading('Face'), menu('Iris', player.choices.eyes, player.design.eyes, (v) => player.customize({ eyes: v })), ...FACE.map(range),
      heading(skater || trainer ? 'Hair' : `Hair (${sport === 'football referee' ? 'cap' : 'helmet'} off)`), menu('Cut', player.choices.hairStyle, player.design.hairStyle, (v) => player.customize({ hairStyle: v })),
      ...(player.choices.beard ? [menu('Beard', player.choices.beard, player.design.beard, (v) => player.customize({ beard: v }))] : []), color('Hair'),
    ],
  };

  let current = 'Player';
  function render() {
    fields.replaceChildren(...pages[current]());
    for (const tab of tabs.children) tab.classList.toggle('on', tab.textContent === current);
  }
  for (const page of Object.keys(pages)) {
    tabs.append(button(page, () => {
      current = page;
      render();
      focus(page === 'Head', player.height);
    }));
  }

  const file = el('input', { type: 'file', accept: '.json', hidden: true });
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    file.value = '';
    try {
      if (selected.size > 65536) throw new Error('Choose a player JSON design under 64 KB.');
      const data = JSON.parse(await selected.text());
      if (!panel.isConnected) return;
      if (Object.keys(data.gear ?? {}).some((k) => !Object.hasOwn(player.gear, k))) throw new Error(`That design is not a ${sport}${named ? '' : ' player'}'s.`);
      if (data.figure !== player.figure) throw new Error('That design is for the other figure.');
      player.customize(data);
      render();
      status.value = `Loaded number ${player.number}`;
    } catch (e) { status.value = e.message; }
  };
  function save() {
    const href = URL.createObjectURL(new Blob([JSON.stringify(player.design, null, 2)], { type: 'application/json' }));
    el('a', { href, download: `${named ? sport.replace(' ', '-') : `${sport}-player`}-${player.number}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  panel.append(tabs, fields, el('div', { className: 'zen-actions' }, button('Save design', save), button('Load design', () => file.click()), button('Reset', () => { player.reset(); render(); })), file, status);
  root.append(panel);
  render();
}
