/**
 * Who the winter one is about: a man with a white beard down his front, and his truck. `pose(state)` puts them as they are at one moment, worked out from that alone:
 * { time, speed, rolled, steer, bend (the trailer out of line), nose (radians up: it can leave the road), bank, up (m), look, wave (0 to 1), sway, chase (which bulb is lit), glow }.
 */
import * as GFX from 'madness-engine/gfx';
import { createHero } from 'madness-engine/people/hero';
import { createSemi } from 'madness-engine/vehicles';
import { createHat, longBeard, onHead } from './worn.js';

export const BULBS = ['#ff2a2a', '#ffb21e', '#19b35a', '#1f7bff'];

export async function createHauler({ textureSize = 1024 } = {}) {
  const scene = new GFX.Scene(), tilt = new GFX.Group();
  const [man, semi] = await Promise.all([
    createHero(GFX, { figure: 'male', textureSize, cape: false, hairStyle: 'waves', beard: 'full', Top: 'Henley', Outer: 'Hooded jacket', Bottom: 'Jeans', Footwear: 'Combat boots', Neck: 'None', Eyewear: 'Wire frames', Bag: 'None', Earrings: 'None', Wrist: 'None', features: { Mass: 0.32, Waist: 0.46, Smile: 0.45, Cheekbones: 0.4 },
      colors: { Coat: '#a3141d', Sleeve: '#f3f0e8', Shirt: '#f3f0e8', Pants: '#2b2f3a', Shoe: '#17130f', Accent: '#e2b24a', Hair: '#f7f6f2' } }),
    createSemi(GFX, { drivetrain: false, palette: 'oxblood', scheme: 'sweep', finish: 'gloss', colors: { body: '#a80f1a', panel: '#f4f1e8', stripe: '#e2b24a' }, wheels: 'chrome', grille: 'chrome', bumper: 'chrome', gear: { stacks: true, visor: true, fairings: false, bullbar: false }, name: 'Ho Ho Hauling', line: 'North Pole', number: '1225', plateText: 'SLEIGH 1',
      trailer: { kind: 'van', name: 'HO HO HAULING', line: 'North Pole to your place, overnight', livery: 'plain', plateText: 'REINDR', skirts: false, tail: false } }),
  ]);
  tilt.add(semi.group, man.group); scene.add(tilt);
  man.group.traverse((m) => { if (m.isMesh && m.material.name.startsWith('Brows')) m.material.color.set('#e9e7e2'); });
  const hat = createHat(), follow = onHead(man, hat.group), beard = longBeard(man);
  man.sitAt(semi); semi.lights({ park: true, low: true, cabin: true });
  man.group.traverse((m) => { if (m.isMesh && m.material.name.endsWith('glass') && /Wire/.test(m.name)) Object.assign(m.material, { transparent: true, opacity: 0.12, depthWrite: false }); });
  const s = semi.state, v = new GFX.Vector3();
  let was = '';
  return {
    scene, man, semi, hat, top: tilt,
    pose({ time = 0, speed = 24, rolled = 0, steer = 0, bend = 0, nose = 0, bank = 0, up = 0, look = 0, nod = 0, wave = 0, laugh = 0, sway = 0, shake = 0, roll = 0 } = {}) {
      const key = [time, rolled, steer, bend, nose, bank, up, look, nod, wave, laugh, sway, shake].map((q) => q.toFixed(4)).join(); if (key === was) return; was = key;
      Object.assign(s, { x: 0, z: 0, heading: 0, time, speed, steer, bend, rolled: rolled / 0.51, trailerRolled: rolled / 0.51, rpm: 1350, gear: 9, throttle: 0.5, brake: 0, pitch: 0, roll, lean: -roll });
      semi.update(0);
      tilt.rotation.set(-nose, 0, bank); tilt.position.set(0, up + shake, 0); scene.updateMatrixWorld();
      man.pose({ clip: laugh > 0 ? 'talk' : wave > 0 ? 'wave' : 'idle', time, ...(wave > 0 && wave < 1 && { from: { clip: 'idle', time }, mix: wave }), after(k) { const r = k.bone('head').rot; r[1] += look; r[0] += nod; k.bone('jaw').rot[0] += 0.30 * laugh; } });
      follow(); beard(sway * 0.12); hat.flop(0.17 - sway * 0.6, -0.05 - 0.4 * nod); scene.updateMatrixWorld();
    },
    on(p) { v.set(...p).applyMatrix4(semi.group.matrixWorld); return [v.x, v.y, v.z]; },
    behind(p) { v.set(...p).applyMatrix4(semi.trailer.matrixWorld); return [v.x, v.y, v.z]; },
    head() { v.set(0, 1.76, 0.08).applyMatrix4(hat.group.matrixWorld); return [v.x, v.y, v.z]; },
  };
}
