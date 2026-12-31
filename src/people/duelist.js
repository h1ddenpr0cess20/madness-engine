import { createHero, unzip } from './hero.js';

import { harnessMaps } from './hero/harness.js';

const forms = {
  male: () => import('../props/regalia/male.js'),
  female: () => import('../props/regalia/female.js'),
};
const cache = new Map();
const defaults = { mail: '#353639', plate: '#515963', trim: '#d5a04c', leather: '#43291c', cloth: '#a32c2d' };

/** Dress the selected hero in a fluted harness, using the Blender pattern
 * with the exact topology of the figure. One continuous surface replaces
 * the covered suit. Borders share positions and weights across materials. */
export async function createDuelist(GFX, { armor = {}, figure = 'male', ...options } = {}) {
  if (!Object.hasOwn(forms, figure)) throw new RangeError('Unknown figure ' + figure);
  if (!cache.has(figure)) cache.set(figure, forms[figure]().then(unzip));
  const [hero, [lift, groups]] = await Promise.all([
    createHero(GFX, {
      ...options,
      figure,
      cape: false,
      crest: false,
      parts: { collar: false, bracers: false, belt: false, cuffs: false },
    }),
    cache.get(figure),
  ]);
  const body = hero.group.children[0],
    part = (name) => body.children.find((m) => m.name === 'body / ' + name);
  const suit = part('Suit'),
    surface = suit.userData.surface;
  if (lift.length * 3 !== surface.position.length) throw new Error('Re-export armor for this hero revision');
  const old = suit.material,
    base = surface.position.slice();
  const maps = harnessMaps(GFX, figure, suit.geometry, base, { ...defaults, ...armor }, options.textureSize);
  const harness = new GFX.MeshPhysicalMaterial({
    name: 'Gilt lamellar',
    side: GFX.DoubleSide,
    ...maps,
    metalness: 1,
    roughness: 1,
    bumpScale: 0.0035,
  });
  const index = [];
  suit.geometry.clearGroups();
  groups.forEach((faces, i) => {
    suit.geometry.addGroup(index.length, faces.length, i);
    for (const v of faces) index.push(v);
  });
  suit.geometry.setIndex(index);
  surface.index = suit.geometry.index.array;
  function dress() {
    for (let i = 0; i < base.length; i++)
      surface.position[i] = base[i] + (surface.normal[i] * lift[Math.floor(i / 3)]) / 100000;
    suit.material = harness;
    part('Armor').visible = false;
    part('Boots').material.color.set(armor.leather ?? defaults.leather);
    hero.repose();
  }
  dress();
  const { dispose, customize } = hero;
  hero.customize = (patch) => {
    suit.material = old;
    surface.position.set(base);
    try {
      customize(patch);
      base.set(surface.position);
    } finally {
      dress();
    }
    return hero;
  };
  for (const [method, key] of Object.entries({
    setColors: 'colors',
    setFeatures: 'features',
    setPiercings: 'piercings',
    setTattoos: 'tattoos',
  })) {
    hero[method] = (value) => hero.customize({ [key]: value });
  }
  hero.setPart = (slot, on) => hero.customize({ parts: { [slot]: on } });
  hero.setCape = (on) => hero.setPart('cape', on);
  const initial = hero.design;
  hero.reset = () => hero.customize(initial);
  hero.dispose = () => {
    suit.material = old;
    Object.values(maps).forEach((t) => t.dispose());
    harness.dispose();
    dispose();
  };
  hero.armor = { ...defaults, ...armor };
  return hero;
}
