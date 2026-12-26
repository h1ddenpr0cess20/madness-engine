import { createKit, see } from '../ink.js';

/** Backing up: the trailer goes the other way from the wheel, and then it goes further. From above, to the door that says so. */
const DOOR = { x: 0, z: -30 }, WIDE = 3.4, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export async function play({ game, GFX, ui, sound, add, begin, change }) {
  const { truck, stage, input } = game, { semi } = truck, k = createKit(GFX, { seed: 12, line: 0.05 });
  see(GFX, 300, 600);
  for (const a of game.here) a.group.visible = false;
  if (game.set) game.set.group.visible = false;
  // The building, its doors, who is parked at them, and the yard.
  k.patch('paper', [[-90, -0.03, -40], [90, -0.03, -40], [90, -0.03, 80], [-90, -0.03, 80]]);
  k.box([0, 0, -42], [96, 9, 24], { w: 0.08 });
  for (let i = -5; i <= 5; i++) {
    const x = i * 5.4;
    k.box([x, 1.1, -29.9], [3.1, 3.3, 0.1], { fill: i ? 'paper' : 'ink' }); k.text(String(i + 14), [x, 6.4, -29.9], { height: 1.4 }); k.text(i ? String(i + 14) : 'YOU', [x, 9.1, -34], { height: 2.2, tilt: -Math.PI / 2 });
    for (const s of [-1, 1]) k.stroke([[x + s * 2.7, 0.02, -29.6], [x + s * 2.7, 0.02, -13]], { w: 0.07 });
    if (i && Math.abs(i) !== 4 && i !== 2) { k.box([x, 1.1, -22.4], [2.55, 2.9, 14.6], { w: 0.05 }); k.stroke([[x - 1.2, 4.05, -29], [x + 1.2, 4.05, -15.4]], { w: 0.04 }); }
  }
  for (let i = 0; i < 9; i++) k.stroke([[-40 + i * 10, 0.02, 52], [-40 + i * 10, 0.02, 66]], { w: 0.07 });
  add(k.build('dock'));
  truck.rig.visible = true;
  semi.place(5.2, 8, 0.12, 0); truck.ground(0, 0); truck.state.speed = 0; semi.lights({ park: true });
  let done = false, bumps = 0, hit = 0, beep = 0, pulls = 0, was = 0, began = false;
  const back = { x: 0, z: 0, yaw: 0 };
  /** Where the trailer's doors are, and the way it points. */
  function tail() {
    const s = truck.state, h = s.heading, hz = 0.35, L = 15.2, t = h - s.bend;
    back.yaw = Math.atan2(Math.sin(t), Math.cos(t));
    back.x = s.x + Math.sin(h) * hz - Math.sin(t) * L; back.z = s.z + Math.cos(h) * hz - Math.cos(t) * L;
    return back;
  }
  game.eye = () => {
    // (From the door to the bumper, and no more: it comes down as he backs in. The panel is over the top of it, so the door is let down a bit.)
    const cam = stage.camera, s = truck.state, b = tail(), far = DOOR.z - 9, near = Math.max(s.z, b.z) + (ui.touch && innerHeight > innerWidth ? 24 : 13), x = (s.x + b.x + DOOR.x) / 3, z = (far + near) / 2;
    cam.fov = 40; cam.aspect = innerWidth / innerHeight;
    const high = Math.max((near - far) * 1.32, 24 / cam.aspect * 1.37);
    cam.position.set(x, high, z + high * 0.3); stage.target.set(x, 0, z);
    cam.updateProjectionMatrix(); cam.lookAt(stage.target); cam.updateMatrixWorld();
  };
  const running = game.run({
    update(dt) {
      if (!began || done) return;
      const pad = ui.pedals(), stick = pad?.on ? pad : input.stick(), s = truck.state;
      let throttle = Math.max(0, stick.y), brake = Math.max(0, -stick.y), x = stick.x;
      if (game.bot) { const b = tail(), aim = clamp((b.x - DOOR.x) * 0.09, -0.32, 0.32); brake = 0.55; throttle = 0; x = clamp((b.yaw - aim) * 4, -1, 1); }
      const going = brake > 0.05 ? -1 : throttle > 0.05 ? 1 : 0;
      if (!going && Math.abs(s.speed) > 0.05) { if (s.speed > 0) brake = 0.5; else throttle = 0.4; } else if (!going) { s.speed = 0; }
      // (Going back, the wheel asks for so much of a bend, and with nobody on it the trailer straightens: kinder than the real thing.)
      const steer = going < 0 && s.speed < 0.05 ? clamp((s.bend - x * 0.6) * 4, -1, 1) : -x;
      const fast = Math.abs(s.speed) > (s.speed < 0 ? 2.2 : 3.4);
      semi.update(dt, { throttle: fast ? 0 : throttle * 0.5, brake: fast ? 0 : brake * 0.7, steer, handbrake: !going && Math.abs(s.speed) < 0.1 });
      truck.ground(0, 0); truck.pose(dt, true);
      if (s.speed < -0.2) { beep += dt; if (beep > 0.75) { beep = 0; sound.beep(); } if (was > 0) pulls++; }
      if (Math.abs(s.speed) > 0.2) was = Math.sign(s.speed);
      sound.engine(s.rpm, Math.abs(going), Math.abs(s.speed), 0);
      const b = tail(), off = Math.abs(b.x - DOOR.x), straight = Math.abs(b.yaw);
      hit = Math.max(0, hit - dt);
      if (b.z < DOOR.z + 0.55) {
        if (off < 1.15 && straight < 0.16) { done = true; sound.slam(); stage.shake = 0.4; ui.toast('Thunk'); setTimeout(() => game.finish(), 900); return; }
        s.speed = Math.max(s.speed, 1.2);
        if (!hit) { hit = 2; bumps++; sound.crunch(); change({ safety: -2 }); ui.toast('That was the building'); }
      }
      // The trailers either side.
      if (b.z < DOOR.z + 15 && off > WIDE / 2 + 0.4) { s.speed = Math.max(s.speed, 1.2); if (!hit) { hit = 2; bumps++; sound.crunch(); change({ safety: -2 }); ui.toast('That was somebody\'s trailer'); } }
      ui.panel(`${Math.max(0, b.z - DOOR.z).toFixed(0)} m to the door  ·  ${off < 1.15 ? 'lined up' : b.x > 0 ? 'door is to the left' : 'door is to the right'}  ·  ${straight < 0.16 ? 'straight' : 'crooked'}`);
    },
  });
  game.eye(); truck.pose(0, true);
  await begin('Door 14', [ui.touch ? 'BRAKE backs up. GAS pulls forward. ◀ ▶ turn the wheel.' : 'Down backs up. Up pulls forward. Left and right turn the wheel.', 'In reverse the trailer goes the other way from the wheel. Steer toward the problem. Small moves. Pull up as often as you like. Everybody is watching.']);
  ui.talkback((line) => { if (/yard dog|help|skip|give up/i.test(line)) { done = true; pulls = 99; game.finish(); } else ui.tell('The dock guy did not hear you. He heard the crunch.'); }, [['let the yard dog do it', 'yard dog']]);
  began = true;
  await running;
  game.eye = null; sound.engine(null); ui.talkback(null); ui.panel(null);
  return { bumps, helped: pulls >= 99 };
}
