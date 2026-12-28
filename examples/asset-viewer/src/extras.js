/**
 * The assets that are made by code rather than listed in a file of their own:
 * the sea and the rivers, weather and the things that fly, and the lava and
 * the bog. Each is an item
 * as in catalog.js; the ones that move give `pose({ time })`, and the ones that
 * want a dark room say so with `dark` (the viewer dims the sun for them).
 *
 * A build may also say `frame: { center, radius }` where its bounds would be
 * the whole horizon (the sea), and `noFloor` where it is its own ground.
 */
import * as GFX from '../../../src/gfx/index.js';
import { createOcean, SEAS, SKIES } from '../../../src/ocean.js';
import { createRiver, RIVERS, riverOf } from '../../../src/river.js';
import { createEffects, CONFETTI, WEATHER, shardGeometry } from '../../../src/effects.js';
import { createLavaPit } from '../../../src/textures/lavapit.js';
import { createBogMaterial } from '../../../src/textures/bog.js';

/** The seconds since the last call, from a clock that may be reset to 0. */
const ticker = () => {
  let last = null;
  return (time) => {
    const dt = last === null || time < last ? 0 : Math.min(0.1, time - last);
    last = time;
    return dt;
  };
};

// ———————————————————————————————————————————————— water

const SEA_FRAME = { center: [0, 1, 0], radius: 14 };

function seaItem(id, name, sea, sky, source, category = 'Water', group = 'sea') {
  return {
    id, category, group, name, source, kind: 'object',
    build({ stage }) {
      const ocean = createOcean(GFX, { sea, sky, reach: 600, rings: 120, segments: 160 });
      const group = new GFX.Group();
      group.add(ocean.group);
      if (stage) ocean.dress(stage);
      const tick = ticker();
      return {
        object: group, frame: SEA_FRAME, noFloor: true,
        pose: ({ time }) => ocean.update(tick(time)),
        info: { Source: source, Sea: typeof sea === 'string' ? sea : 'river', Sky: sky },
      };
    },
  };
}

const waterItems = () => [
  ...Object.keys(SEAS).map((s) => seaItem(`water/sea/${s}`, `Sea · ${s}`, s, 'noon', 'ocean.js')),
  // The ocean's skies are skies: filed with the others, over a breeze of a sea.
  ...Object.keys(SKIES).map((s) => seaItem(`water/sky/${s}`, `Ocean sky · ${s}`, 'breeze', s, 'ocean/sky.js', 'Skies', 'ocean')),
  ...Object.entries(RIVERS).map(([name, wild]) => ({
    id: `water/river/${name}`, category: 'Water', group: 'river', name: `River · ${name}`, source: 'river.js', kind: 'object',
    build({ stage }) {
      const group = new GFX.Group();
      const preset = riverOf(wild);
      const river = createRiver(GFX, group, preset);
      const sea = { ...preset.sea, wind: river.flow(0) };
      const ocean = createOcean(GFX, { sea, river, sky: 'noon', reach: 600, rings: 120, segments: 160 });
      group.add(ocean.group);
      ocean.sea.run = preset.run;
      river.place(0);
      if (stage) ocean.dress(stage);
      const tick = ticker();
      return {
        object: group, frame: { center: [0, 1, 0], radius: river.width * 0.42, azimuth: -Math.PI / 2 - river.flow(0) }, noFloor: true,
        pose: ({ time }) => ocean.update(tick(time)),
        info: { Source: 'river.js', Wildness: wild, Width: river.width },
      };
    },
  })),
];

// ———————————————————————————————————————————————— weather and things that fly

const effectItem = (id, name, start) => ({
  id: `effects/${id}`, category: 'Effects', group: 'effects', name, source: 'effects.js', kind: 'object',
  build() {
    const holder = new GFX.Group();
    const effects = createEffects(GFX, holder, { ground: { heightAt: () => 0 } });
    const tick = ticker();
    const act = start(effects) ?? (() => {});
    let since = 99;
    return {
      object: holder, frame: { center: [0, 2, 0], radius: 6 },
      pose: ({ time }) => {
        const dt = tick(time);
        since += dt;
        act(dt, since > 2.2 ? (since = 0, true) : false);
        effects.update(dt);
      },
      info: { Source: 'effects.js' },
    };
  },
});

const effectItems = () => [
  ...Object.keys(WEATHER).map((w) => effectItem(w, `Weather · ${w}`, (fx) => {
    fx.setWeather(w);
    return (dt) => fx.weather(dt, 0, 1, 0);
  })),
  effectItem('confetti', 'Confetti burst', (fx) => {
    const bit = () => new GFX.Mesh(new GFX.BoxGeometry(0.07, 0.012, 0.05), new GFX.MeshBasicMaterial({ color: CONFETTI[Math.floor(Math.random() * CONFETTI.length)], side: GFX.DoubleSide }));
    return (dt, now) => { if (now) fx.burst({ at: [0, 0.3, 0], count: 60, mesh: bit, speed: 3, up: 6, life: 1.8 }); };
  }),
  effectItem('shards', 'Shard burst', (fx) => {
    const geometry = shardGeometry(GFX);
    const glass = new GFX.MeshStandardMaterial({ color: '#9ad0ff', roughness: 0.1, metalness: 0.2, flatShading: true });
    return (dt, now) => { if (now) fx.burst({ at: [0, 0.4, 0], count: 30, mesh: () => new GFX.Mesh(geometry, glass), speed: 4, up: 5, life: 1.5 }); };
  }),
  effectItem('ring', 'Shock ring', (fx) => (dt, now) => { if (now) fx.ring(0, 0.05, 0, { color: '#ffffff', reach: 3, life: 0.8 }); }),
];

// ———————————————————————————————————————————————— shaders

/** The lava by itself: a pool of it three tiles across in a rim of dark stone, moving as it does in the dungeon. */
const lavaItem = () => ({
  id: 'textures/lava', category: 'Textures', group: 'shaders', name: 'Lava pit', source: 'textures/lavapit.js', kind: 'object',
  build() {
    const pit = createLavaPit(GFX, { width: 3, depth: 3, sink: 0.6 });
    const pose = ({ time }) => pit.update(time);
    pose({ time: 0 });
    return { object: pit.group, pose, dark: true, info: { Source: 'textures/lavapit.js', Kind: 'shader (GLSL and WGSL), stone rim, walls and a flickering light', Size: '3 × 3 tiles, 0.6 deep' } };
  },
});

const bogItem = () => ({
  id: 'textures/bog', category: 'Textures', group: 'shaders', name: 'Bog (shader)', source: 'textures/bog.js', kind: 'object',
  build() {
    const material = createBogMaterial(GFX);
    const pool = new GFX.Mesh(new GFX.PlaneGeometry(3, 3, 1, 1), material);
    pool.rotation.x = -Math.PI / 2;
    pool.frustumCulled = false;
    const pose = ({ time }) => { if (material.uniforms?.uTime) material.uniforms.uTime.value = time; };
    pose({ time: 0 });
    return { object: pool, pose, dark: true, info: { Source: 'textures/bog.js' } };
  },
});

export const extraItems = () => [...waterItems(), ...effectItems(), lavaItem(), bogItem()];
