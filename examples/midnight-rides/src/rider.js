/**
 * Who it is about: a man in a black leather jacket and a black helmet, on a black motorcycle. `pose(state)` puts them as they are at one moment,
 * worked out from nothing but that: { time, speed (m/s), rolled (m), lean, way (how fast it turns), rear (0 to 1: the front wheel up), look (where his head turns), foot, shake }.
 */
import * as GFX from 'madness-engine/gfx';
import { createHero } from 'madness-engine/people/hero';
import { createMotorcycle } from 'madness-engine/vehicles/motorcycles';
import { createHelmet, onHead } from './worn.js';

export async function createRider({ textureSize = 1024 } = {}) {
  const scene = new GFX.Scene(), both = new GFX.Group(), tilt = new GFX.Group();
  const [man, bike] = await Promise.all([
    createHero(GFX, { figure: 'male', textureSize, cape: false, hair: false, Top: 'Mock neck', Outer: 'Moto', Bottom: 'Jeans', Footwear: 'Combat boots', Neck: 'None', Eyewear: 'None', Bag: 'None', Earrings: 'None', Wrist: 'None', colors: { Coat: '#0d0d0f', Shirt: '#0b0b0c', Pants: '#0c0d11', Shoe: '#0a0a0b', Accent: '#c9ccd1' } }),
    createMotorcycle(GFX, 'cruiser', { palette: 'midnight oil', scheme: 'plain', finish: 'gloss', colors: { body: '#060607', panel: '#060607', stripe: '#d8d4ca', frame: '#060607', seat: '#0c0b0b', bags: '#0c0b0b', piping: '#1b1b1d', lettering: '#d8d4ca' }, name: 'Midnight', face: 'brush', plateText: 'NOIR 1',
      engine: { heads: 'knuckle', air: 'teardrop', primary: 'closed', finish: 'black and chrome', cubes: 124 }, wheels: 'spoke', tires: 'black', bars: 'drag', exhaust: 'drag', seat: 'solo', gear: { windshield: false, saddlebags: false, backrest: false, lightbar: false, guard: false, mirrors: true, plate: true } }),
  ]);
  // Leather is oiled: it takes a light along every fold. His gloves are of the same hide.
  const hide = new GFX.MeshPhysicalMaterial({ color: '#0b0b0d', roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.28, side: GFX.DoubleSide });
  man.group.traverse((m) => {
    if (!m.isMesh) return; const name = `${m.name} ${m.material.name}`;
    if (/hide|lapel/.test(m.material.name) || /Skin\s+\/\s+(hands|wrists|forearms)/.test(name)) m.material = hide;
    else if (/head and nape|Brows|Iris/i.test(name)) m.visible = false;
    else if (/zip|metal/.test(m.material.name)) { m.material.color.set('#c9ccd1'); m.material.metalness = 1; m.material.roughness = 0.2; }
  });
  const helmet = createHelmet(), follow = onHead(man, helmet);
  tilt.add(both); scene.add(tilt); both.add(bike.group, man.group);
  bike.lights?.(true); man.ride(bike);
  const axle = bike.info.rear.at, s = bike.state, tmp = new GFX.Vector3();
  const stood = new GFX.Vector3();
  let was = '';
  const api = {
    scene, man, bike, helmet, top: tilt,
    pose({ time = 0, speed = 0, rolled = 0, lean = 0, way = 0, rear = 0, look = 0, nod = 0, foot = 0, throttle = 0.4, brake = 0, shake = 0 } = {}) {
      const key = [time, speed, rolled, lean, rear, look, nod, foot, shake].map((v) => v.toFixed(4)).join(); if (key === was) { tilt.position.copy(stood); return; } was = key;
      Object.assign(s, { x: 0, z: 0, heading: 0, speed, turn: way, lean, steer: 0, throttle, brake, front: 0.13 - 0.13 * rear, rear: 0.22 + 0.4 * rear, stand: 0, foot, rolled });
      s.wheels.front = rolled / bike.info.front.at[1]; s.wheels.rear = rolled / axle[1];
      bike.update(0);
      // It rears up about its back axle, and the whole of it trembles with the engine.
      const a = -0.62 * rear, c = Math.cos(a), n = Math.sin(a), [, y, z] = axle;
      tilt.rotation.x = a; tilt.position.set(shake * 0.4, y - (y * c - z * n) + shake, z - (y * n + z * c)); stood.copy(tilt.position);
      man.pose({ clip: 'idle', time, after(k) { const r = k.bone('head').rot; r[1] += look; r[0] += nod; } });
      follow(); scene.updateMatrixWorld();
    },
    /** Where a point of the machine is now. */
    on(p) { tmp.set(...p).applyMatrix4(bike.machine.matrixWorld); return [tmp.x, tmp.y, tmp.z]; },
    head() { tmp.set(0, 1.785, 0.05).applyMatrix4(helmet.matrixWorld); return [tmp.x, tmp.y, tmp.z]; },
  };
  return api;
}
