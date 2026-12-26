import { sign } from '../ink.js';
import { TRUCK } from '../stops.js';

/**
 * The walk round the truck before it goes anywhere: five things to look at, each fine or not, and he says which. What makes it not fine
 * is the real rule. Three of the five are wrong, for his is that kind of truck.
 */
export const CHECKS = Object.freeze([
  { at: 'Steer tire', see: 'The tread is 2/32 of an inch deep. There is a face in it.', bad: true, why: 'Front tires need at least 4/32. The other tires can go to 2/32. Lupe changes it, and sighs.', shot: { along: 5.8, y: 0.6, zoom: 0.62 } },
  { at: 'Air brakes', see: 'You pump the pedal. The low-air alarm goes off at 40 psi. Until then it had been thinking.', bad: true, why: 'It has to warn you by about 55. Below that, the brakes start making decisions. Lupe replaces the switch.', shot: { along: 3.4, y: 1.0, zoom: 0.8 } },
  { at: 'Fifth wheel', see: 'The trailer sits flat on the plate. You can see no gap. You tug it. It tugs back.', bad: false, why: 'No gap means the trailer is actually attached. This is considered a plus.', shot: { along: 0.2, y: 1.1, zoom: 0.8 } },
  { at: 'Trailer lights', see: 'Left lamp works. Right lamp has a sticker of a lamp.', bad: true, why: 'Every required light has to light. The sticker is well drawn. Lupe keeps the sticker.', shot: { along: -14.6, y: 1.2, zoom: 0.85 } },
  { at: 'Mud flap', see: 'There is a goose on the mud flap. The goose is winking.', bad: false, why: 'Mud flaps are required. There is no rule about what is on them. The goose rides.', shot: { along: -1.6, y: 0.7, zoom: 0.62 } },
]);

export async function play({ game, GFX, ui, sound, add, begin, log }) {
  const { el } = ui, [hx, hz] = [Math.sin(TRUCK.heading), Math.cos(TRUCK.heading)];
  game.truck.semi.open({ hood: 1 }); game.truck.pose(0, false); game.truck.semi.update(0.6, { handbrake: true });
  game.truck.park(TRUCK.x, TRUCK.z, TRUCK.heading);
  const goose = sign(GFX, 'HONK', { height: 0.3, paper: '#fff', border: true });
  goose.position.set(TRUCK.x + hx * -1.75, 0.55, TRUCK.z + 1.32);
  add(goose);
  const put = (c, cut) => game.shot({ x: TRUCK.x + hx * c.shot.along, y: c.shot.y, z: TRUCK.z + hz * c.shot.along + 1.2, zoom: c.shot.zoom, yaw: 0.35, pitch: 0.12 }, cut);
  game.nicky.group.visible = false;
  put(CHECKS[0], true);
  await begin('Pre-trip inspection', ['Walk round the truck and decide, for each thing: is it fine, or is it a red tag?', 'It is the law, it takes half an hour, and it is the last time today that anything holds still.']);
  let right = 0;
  for (const [i, c] of CHECKS.entries()) {
    put(c);
    sound.step();
    const fine = el('button', { className: 'pen', textContent: 'It is fine' }), tag = el('button', { className: 'pen', textContent: 'Red tag' }), page = el('div', { className: 'job pen low-down' }, el('h2', { textContent: `${i + 1}. ${c.at}` }), el('p', { textContent: c.see }), el('div', { className: 'row' }, fine, tag));
    ui.show(page);
    if (c.at === 'Air brakes') { sound.air(); sound.beep(); }
    const said = await ui.pickOne([fine, tag]) === 1, ok = said === c.bad;
    if (ok) { right++; sound.good(); } else sound.bad();
    page.replaceChildren(el('h2', { textContent: ok ? 'Right.' : c.bad ? 'It was not fine.' : 'It was fine.' }), el('p', { textContent: c.why }), el('div', { className: 'go-on', textContent: ui.touch ? 'tap to go on' : 'Space to go on' }));
    page.style.cursor = 'pointer';
    ui.clicks(page);
    await ui.next(0.3);
    page.remove();
  }
  log('hours');
  game.shot(null);
  return { right, of: CHECKS.length };
}
