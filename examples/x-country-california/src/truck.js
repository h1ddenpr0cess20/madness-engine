import * as GFX from 'madness-engine/gfx';
import { createInkMan } from 'madness-engine/people/ink';
import { createSemi } from 'madness-engine/vehicles/semi';

/**
 * The truck, drawn by the pen because an ink man is at its wheel: there always is one, seen or not (a truck with nobody in it goes back
 * to its own paint). `rig` holds the two of them, and tips with the road they are on.
 */
export async function createTruck(pixelRatio = 1) {
  const rig = new GFX.Group(), driver = createInkMan(GFX);
  rig.name = 'rig';
  const semi = await createSemi(GFX, {
    colors: { body: '#ffffff', panel: '#141414', stripe: '#141414' }, scheme: 'sweep', finish: 'matte', wheels: 'polished', brightwork: 'satin', grille: 'chrome', bumper: 'chrome', gear: { stacks: true, visor: true },
    interior: 'slate', name: 'X COUNTRY', line: 'CALIFORNIA ONLY', number: '455', plateText: 'EX PM', engine: { hp: 605 },
    trailer: { kind: 'van', name: 'X COUNTRY', line: 'the X is for "cross"', livery: 'plain', plateText: 'H0NK', payload: 9000 },
  });
  rig.add(semi.group, driver.group);
  driver.setPixelRatio(pixelRatio);
  driver.sitAt(semi);
  const q = new GFX.Quaternion(), axis = new GFX.Vector3(), p = new GFX.Vector3(), v = new GFX.Vector3();
  const engine = [];
  semi.group.traverse((o) => { if (o.isMesh && o.userData.parts && /turbo|block|piston|injector|valve|head|crank|fan|alternator|radiator|hose/i.test(o.userData.parts.join())) engine.push(o); });
  let clock = 0;
  const truck = {
    rig, semi, driver, engine,
    get state() { return semi.state; },
    /** Puts the two of them on a road at height `y`, climbing at `grade`. */
    ground(y = 0, grade = 0) {
      const s = semi.state;
      axis.set(Math.cos(s.heading), 0, -Math.sin(s.heading));
      q.setFromAxisAngle(axis, -Math.atan(grade));
      rig.quaternion.copy(q);
      p.set(s.x, 0, s.z);
      rig.position.copy(p).sub(p.clone().applyQuaternion(q));
      rig.position.y += y;
    },
    /** Stands it at (x, z), pointed at `heading`, with nobody in it to be seen. */
    park(x, z, heading, { bend = 0, driven = false } = {}) { semi.place(x, z, heading, bend); truck.ground(); truck.pose(0, driven); },
    /** Poses whoever is driving; `shown`, whether he is to be seen. */
    pose(dt, shown = true, state = {}) { clock += dt; driver.group.visible = shown; driver.pose({ clip: 'sit', time: clock, ...state }); },
    /** Where the driver's eyes are, and a point `ahead` of them, in the world. */
    eyes(into, ahead = 0, side = 0, down = 0) { const [x, y, z] = semi.driver.eyes; v.set(x + side, y - down, z + ahead); return into.copy(v).applyMatrix4(semi.group.matrixWorld); },
  };
  return truck;
}
