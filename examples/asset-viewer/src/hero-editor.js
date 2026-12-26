import './hero-editor.css';

/** The viewer edits the same serializable design a game can give createHero. */
const builds = {
  Lean: [-0.32, -0.13, 0.12, -0.24, -0.12],
  Athletic: [0.15, 0.05, 0.29, -0.14, 0.02],
  Power: [0.23, 0.23, 0.26, 0.19, 0.15],
};
const palettes = {
  'Captain': ['#c96442', '#d97757', '#262523', '#f0eee6', '#ffd9c4', '#faf9f5'],
  'Lovelace': ['#0f3f45', '#1d7a78', '#15191d', '#d99a6c', '#b6fff0', '#0c2a35'],
  'Solar': ['#10233e', '#29557a', '#111628', '#e9b654', '#ffeca4', '#961d27'],
  'Frost': ['#c5dae0', '#497998', '#1c263d', '#dfecff', '#6bfdff', '#264869'],
  'Orchid': ['#251346', '#6f3683', '#141025', '#fcac96', '#ff74c4', '#4d1650'],
  'Jade': ['#0c292d', '#177169', '#0e141d', '#d1ad71', '#a3ffcd', '#103634'],
  'Ember': ['#461722', '#ab3026', '#22141c', '#ffb661', '#fff6c0', '#201a26'],
  'Shadow': ['#141926', '#343a45', '#0d1017', '#8195a6', '#8deaff', '#171a24'],
};
const buildKeys = ['Muscle', 'Mass', 'V taper', 'Waist', 'Hips'];
const dyeKeys = ['Suit', 'Panels', 'Leather', 'Alloy', 'Core', 'Cape'];
const giLabels = { Shirt: 'Gi jacket', Tie: 'Belt', Accent: 'Belt stripes' };
const keyed = (names, values) => Object.fromEntries(names.map((k, i) => [k, values[i]]));
const label = (key) => ({ bluegreen: 'Sea green', lightblue: 'Ice blue', cuffs: 'Boot cuffs', Wind: 'Cape wind' })[key] ?? key[0].toUpperCase() + key.slice(1);

export function editHero(hero, root, { el, focus }) {
  const panel = el('div', { className: 'hero-editor' });
  const tabs = el('div', { className: 'zen-tabs' });
  const fields = el('div', { className: 'zen-fields' });
  const status = el('output', { className: 'zen-status' });
  const callsign = el('input', { type: 'text', value: hero.design.callsign, maxLength: 48 });
  const row = (name, control, ...rest) => el('label', { className: 'zen-row' }, el('span', {}, name), control, ...rest);
  const button = (text, onclick) => el('button', { type: 'button', onclick }, text);
  const buttons = (...items) => el('div', { className: 'zen-actions' }, ...items);
  const heading = (title) => el('div', { className: 'heading' }, title);
  const set = (patch) => { hero.customize(patch); status.value = ''; };
  callsign.onchange = () => {
    const value = callsign.value.trim() || hero.name;
    callsign.value = value;
    set({ callsign: value });
  };

  function range(key) {
    const [min, max, original] = hero.limits[key];
    const input = el('input', { type: 'range', min, max, step: 0.01, value: hero.features[key] });
    const value = el('output', {}, Number(input.value).toFixed(2));
    input.oninput = () => {
      set({ features: { [key]: Number(input.value) } });
      value.value = Number(input.value).toFixed(2);
    };
    input.ondblclick = () => { input.value = original; input.oninput(); };
    input.title = 'Double-click to reset';
    return row(key === 'Height' ? 'Height (m)' : label(key), input, value);
  }

  function color(key) {
    const input = el('input', { type: 'color', value: hero.colors[key] });
    const value = el('code', {}, input.value);
    input.oninput = () => {
      set({ colors: { [key]: input.value } });
      value.textContent = input.value;
    };
    const title = hero.design.Top === 'Gi jacket' ? giLabels[key] ?? key : key;
    return row(title, input, value);
  }

  function choose(key, title) {
    const menu = el('select', {}, ...hero.choices[key].map((v) => el('option', { value: v }, label(v))));
    menu.value = hero.design[key];
    menu.onchange = () => {
      set({ [key]: menu.value });
      if (key === 'Top') render();
    };
    return row(title, menu);
  }

  function toggle(slot) {
    const input = el('input', { type: 'checkbox', checked: hero.parts[slot] });
    input.onchange = () => set({ parts: { [slot]: input.checked } });
    return el('label', {}, input, label(slot));
  }

  const pages = {
    Body: () => [
      buttons(...Object.entries(builds).map(([name, v]) => button(name, () => {
        set({ features: keyed(buildKeys, v) }); render();
      }))),
      ...['Height', ...buildKeys].map(range), color('Skin'),
    ],
    Face: () => [
      ...['Face shape', 'Jaw', 'Chin', 'Cheekbones', 'Chin dimple', 'Cheek plane'].filter((k) => k in hero.limits).map(range),
      heading('Eyes and brows'), choose('eyes', 'Iris'),
      ...['Eye size', 'Eye spacing', 'Brow slope', 'Brow height', 'Blink'].map(range),
      heading('Nose and mouth'),
      ...['Nose width', 'Nose bridge', 'Mouth width', 'Lip volume', 'Smile', 'Nose tip', 'Half smile'].filter((k) => k in hero.limits).map(range),
    ],
    Hair: () => [
      toggle('hair'), choose('hairStyle', 'Cut'), ...(hero.choices.beard ? [choose('beard', 'Beard')] : []), color('Hair'),
      buttons(...['#f1efec', '#271815', '#6d3824', '#b76534', '#e7c892', '#eae3dc', '#376592', '#981554'].map((hex) => {
        const b = button('', () => { set({ colors: { Hair: hex } }); render(); });
        b.className = 'zen-dye';
        b.style.background = hex;
        b.setAttribute('aria-label', 'Hair ' + hex);
        return b;
      })),
    ],
    Mask: () => [
      choose('mask', 'Mask'), choose('lens', 'Eyes'), choose('emblem', 'Emblem'), heading('Colors'),
      ...['Mask', 'Mask trim', 'Mask accent', 'Lens', 'Emblem'].map(color),
    ],
    Suit: () => [
      choose('pattern', 'Pattern'), heading('Equipment'),
      el('div', { className: 'zen-parts' }, ...['cape', 'crest', 'belt', 'collar', 'bracers', 'cuffs'].map(toggle)),
      range('Wind'), heading('Palettes'),
      el('div', { className: 'zen-palettes' }, ...Object.entries(palettes).map(([name, values]) => {
        const b = button(name, () => { set({ colors: keyed(dyeKeys, values) }); render(); });
        b.prepend(...values.slice(0, 3).map((v) => el('i', { style: 'background:' + v })));
        return b;
      })),
      ...dyeKeys.map(color),
    ],
  };

  if (hero.looks) {
    pages.Style = () => {
      const presets = el('select', {}, ...['Select a look', ...Object.keys(hero.looks)]
        .map((v) => el('option', { value: v }, v)));
      presets.onchange = () => {
        if (Object.hasOwn(hero.looks, presets.value)) {
          set(hero.looks[presets.value]);
          render();
        }
      };
      const look = Object.values(hero.looks)[0];
      return [
        heading('Blender wardrobe'), row('Outfits', presets),
        ...Object.keys(look).filter((k) => k !== 'colors').map((k) => choose(k, k)),
        heading('Fabric colors'), ...Object.keys(look.colors).map(color),
        button('Return to hero suit', () => { set({ Top: hero.defaults.Top }); render(); }),
      ];
    };
  }

  let current = 'Body';
  function render() {
    fields.replaceChildren(...pages[current]());
    for (const tab of tabs.children) tab.classList.toggle('on', tab.textContent === current);
  }
  for (const page of Object.keys(pages)) {
    tabs.append(button(page, () => {
      current = page;
      render();
      focus(['Hair', 'Face', 'Mask'].includes(page), hero.height);
    }));
  }

  const file = el('input', { type: 'file', accept: '.json', hidden: true });
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    file.value = '';
    try {
      if (selected.size > 65536) throw new Error('Choose a hero design (JSON) under 64 KB.');
      const data = JSON.parse(await selected.text());
      if (!panel.isConnected) return;
      if (data.figure !== hero.figure) throw new Error('Select the matching hero first.');
      set(data);
      callsign.value = hero.design.callsign;
      render();
      focus(['Hair', 'Face', 'Mask'].includes(current), hero.height);
      status.value = 'Loaded ' + hero.design.callsign;
    } catch (e) { status.value = e.message; }
  };
  function save() {
    const blob = new Blob([JSON.stringify(hero.design, null, 2)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    el('a', { href, download: hero.design.callsign + '.json' }).click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  const actions = buttons(button('Save design', save), button('Load design', () => file.click()));
  panel.append(row('Name', callsign), tabs, fields, actions, file, status);
  root.append(panel);
  render();
}
