import * as GFX from '../../../src/gfx/index.js';
import {
  BODY_WOODS, COLORS, createClaudecaster, FINISHES, FRETBOARDS, NECK_WOODS, PICKGUARDS, PICKUP_LAYOUTS, PICKUP_SLOTS, PICKUPS,
} from '../../../src/instruments/index.js';
import { METALS, studioEnvironment } from '../../../src/props/metalglobe.js';

const names = (table) => (Array.isArray(table) ? [...table] : Object.keys(table));
const nice = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const choices = (table) => names(table).map((n) => [n, nice(n)]);
const CUSTOM = '(custom)';

/**
 * Every choice there is on a Claudecaster, as the viewer's controls. `guitar()` gives the one they change (made, and put on
 * whoever is to wear it, when the first is touched), `now()` the one there is, or null.
 */
function controls(guitar, now) {
  const info = () => now()?.info;
  const pick = (label, options, get, set) => ({ type: 'select', label, options, get, set: (v) => { set(guitar(), v); } });
  const tint = (label, get, set) => ({ type: 'color', label, get, set: (v) => { set(guitar(), v); } });
  const layout = () => { const p = info()?.pickups; return p ? Object.keys(PICKUP_LAYOUTS).find((k) => PICKUP_LAYOUTS[k].every((kind, i) => p[PICKUP_SLOTS[i]] === kind)) ?? CUSTOM : 'SSS'; };
  const colorName = () => { const i = info(); return i ? Object.keys(COLORS).find((k) => COLORS[k].hex === i.color && COLORS[k].finish === i.finish) ?? CUSTOM : 'Claude terracotta'; };
  // A burst's own colors, from the middle out: the last is its edge.
  const burst = (label, at) => tint(label, () => { const b = info()?.burst; return (b && (at === 'edge' ? b[b.length - 1] : b[0])) ?? '#000000'; }, (g, v) => {
    const { finish, burst: b } = g.info;
    if (!b) return;
    const next = [...b];
    next[at === 'edge' ? next.length - 1 : 0] = v;
    g.setFinish(finish, next);
  });
  return [
    { type: 'heading', label: 'Finish' },
    pick('Color', [[CUSTOM, CUSTOM], ...choices(COLORS)], colorName, (g, v) => { if (v !== CUSTOM) g.setColor(v); }),
    tint('Color (custom)', () => info()?.color ?? COLORS['Claude terracotta'].hex, (g, v) => g.setColor(v)),
    pick('Finish', choices(FINISHES), () => info()?.finish ?? COLORS['Claude terracotta'].finish, (g, v) => g.setFinish(v)),
    burst('Burst, middle', 'middle'), burst('Burst, edge', 'edge'),
    { type: 'heading', label: 'Woods' },
    pick('Body', choices(BODY_WOODS), () => info()?.bodyWood ?? 'alder', (g, v) => g.setBodyWood(v)),
    pick('Neck', choices(NECK_WOODS), () => info()?.neckWood ?? 'maple', (g, v) => g.setNeckWood(v)),
    pick('Fingerboard', choices(FRETBOARDS), () => info()?.fretboard ?? 'rosewood', (g, v) => g.setFretboard(v)),
    { type: 'heading', label: 'Pickups' },
    pick('Layout', [[CUSTOM, CUSTOM], ...Object.keys(PICKUP_LAYOUTS)], layout, (g, v) => { if (v !== CUSTOM) g.setPickups(v); }),
    ...PICKUP_SLOTS.map((slot, i) => pick(nice(slot), choices(PICKUPS), () => info()?.pickups[slot] ?? PICKUP_LAYOUTS.SSS[i], (g, v) => g.setPickups({ [slot]: v }))),
    tint('Covers', () => info()?.pickupColor ?? '#f1efe8', (g, v) => g.setPickupColor(v)),
    { type: 'heading', label: 'Parts' },
    pick('Pickguard', choices(PICKGUARDS), () => info()?.pickguard ?? 'white', (g, v) => g.setPickguard(v)),
    pick('Hardware', choices(METALS), () => info()?.hardware ?? 'chrome', (g, v) => g.setHardware(v)),
    tint('Knobs', () => info()?.knobColor ?? '#f1efe8', (g, v) => g.setKnobColor(v)),
    { type: 'check', label: 'Tremolo arm', get: () => info()?.arm ?? true, set: (on) => { guitar().setArm(on); } },
  ];
}

/** The Claudecaster on its own. */
export function claudecasterItem() {
  return {
    id: 'instruments/claudecaster',
    category: 'Instruments',
    group: 'guitars',
    name: 'Claudecaster',
    source: 'instruments/claudecaster',
    kind: 'object',
    async build() {
      const guitar = createClaudecaster(GFX), info = () => guitar.info;
      const set = (key) => ({ get: () => info().controls[key], set: (v) => guitar.setControls({ [key]: v }) });
      let triangles = 0;
      guitar.group.traverse((o) => { if (o.isMesh && o.geometry.index) triangles += o.geometry.index.count / 3; });
      return {
        object: guitar.group,
        environment: studioEnvironment(GFX, globalThis.assetViewer?.renderer ?? null),
        ui: [
          ...controls(() => guitar, () => guitar),
          { type: 'heading', label: 'Controls' },
          { type: 'range', label: 'Volume', min: 1, max: 10, step: 0.1, ...set('volume') },
          { type: 'range', label: 'Tone (neck)', min: 1, max: 10, step: 0.1, ...set('tone') },
          { type: 'range', label: 'Tone (middle)', min: 1, max: 10, step: 0.1, ...set('tone2') },
          { type: 'range', label: 'Selector', min: 1, max: 5, step: 1, ...set('selector') },
        ],
        info: {
          Source: 'instruments/claudecaster#createClaudecaster',
          Length: `${(guitar.dimensions.overallLength * 1000).toFixed(0)} mm`,
          Scale: `${(guitar.dimensions.scaleLength * 1000).toFixed(1)} mm`,
          get Weight() { return `${info().mass.toFixed(2)} kg`; },
          get 'Pickups on'() { return info().controls.on.join(' + ') || 'none'; },
          Triangles: Math.round(triangles),
        },
        dispose() { guitar.dispose(); },
      };
    },
  };
}

/** Controls that put a Claudecaster on `person` (any of the people: they all `putOn` one) and change it there. */
export function guitarUi(person) {
  let guitar = null;
  const worn = () => person.instrument && person.instrument === guitar;
  const put = () => { guitar ??= createClaudecaster(GFX); if (!worn()) person.putOn(guitar); return guitar; };
  return [
    { type: 'heading', label: 'Guitar' },
    { type: 'check', label: 'Claudecaster', title: 'Worn on its strap; the play clip plays it', get: () => Boolean(worn()), set: (on) => { if (on) put(); else person.remove('claudecaster'); } },
    { type: 'color', label: 'Strap', get: () => guitar?.info.strap ?? '#1b1a1c', set: (v) => put().setStrap(v) },
    ...controls(put, () => guitar).map((c) => (c.type === 'heading' ? { ...c, label: `Guitar: ${c.label.toLowerCase()}` } : c)),
  ];
}
