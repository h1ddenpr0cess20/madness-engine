import * as GFX from 'madness-engine/gfx';
import { createActor } from './cast.js';
import { see } from './ink.js';
import { TRUCK, drawStop } from './stops.js';
import { createTruck } from './truck.js';

/**
 * The world as it is played in: the stop that is up, who is standing in it, the truck, where the camera is, and who has the controls
 * (a drive or a mini-game; or nobody, while people talk and he reads the map).
 */
const YAW = 0.16, PITCH = 0.12;

export async function createGame({ stage, input, ui, sound }) {
  const actors = new Map(), v = new GFX.Vector3(), eye = { x: 0, y: 1.6, z: 0, zoom: 1, yaw: YAW, pitch: PITCH };
  let speaker = null, playing = null, shot = null, ring = 0, drift = 0;
  const truck = await createTruck(stage.renderer.getPixelRatio?.() ?? 1);
  stage.scene.add(truck.rig);
  const still = stage.look.bind(stage);

  const game = {
    GFX, stage, input, ui, sound, actors, truck, set: null, cam: 'chase', bot: false, look: { turn: 0 },
    /** Puts the camera where the drive wants it, while there is one. */
    eye: null,
    get nicky() { return game.actor('nicky'); },
    actor(who) {
      let a = actors.get(who);
      if (!a) { a = createActor(GFX, who); a.group.visible = false; actors.set(who, a); stage.scene.add(a.group); }
      return a;
    },
    get here() { return [...actors.values()].filter((a) => a.group.visible); },
    /** Puts up a stop: `with` whoever is about, by spot ({ one: 'lupe' }). The truck stands across it, unless there is `noTruck`. */
    go(kind, { with: who = {}, truck: parked = true, ...sign } = {}) {
      see(GFX, 60, 190);
      game.eye = null;
      if (game.set) game.clear();
      game.set = drawStop(kind, sign);
      stage.scene.add(game.set.group);
      for (const a of actors.values()) a.group.visible = false;
      truck.rig.visible = parked;
      truck.semi.open({ hood: 0 });
      if (parked) truck.park(TRUCK.x, TRUCK.z, TRUCK.heading);
      stage.shake = 0; speaker = null; shot = null;
      game.stand('nicky', 'nicky');
      for (const [spot, name] of Object.entries(who)) game.stand(name, spot);
      camera(0, true);
    },
    clear() {
      const s = game.set;
      if (!s) return;
      stage.scene.remove(s.group);
      for (const m of s.group.children) if (m.name.startsWith('stop: ')) m.geometry.dispose(); else if (m.userData.sign) { m.material.map.dispose(); m.material.dispose(); m.geometry.dispose(); }
      game.set = null;
    },
    stand(who, spot) { const [x, z, yaw] = game.set.spots[spot], a = game.actor(who); a.act(null); a.goal = null; a.place(x, z, yaw, 0); a.group.visible = true; return a; },
    /** Somebody who has to be here to speak: walked in, if they are not. */
    bring(who) {
      const a = game.actor(who);
      if (a.group.visible) return a;
      const taken = game.here.map((o) => o.goal ?? [o.x, o.z]), at = ['one', 'two', 'three'].map((s) => game.set.spots[s]).find(([x, z]) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 0.5)) ?? [2.6, 0.9, -1];
      a.act(null);
      a.place(at[0] + (at[0] < 0 ? -3.4 : 3.4), at[1] + 0.3, at[2], 0);
      a.goal = [at[0], at[1]];
      a.group.visible = true;
      return a;
    },
    /** The two of them in the picture, turned to each other (and a little to us); null, back to the whole of it. */
    talkTo(who) {
      speaker = who && who !== 'nicky' ? game.bring(who) : who ? speaker ?? game.nicky : null;
      if (!speaker || speaker === game.nicky) return;
      const n = game.nicky, [sx, sz] = speaker.goal ?? [speaker.x, speaker.z];
      const cheat = (a, x, z, X, Z) => { const at = Math.atan2(X - x, Z - z); a.want = Math.atan2(Math.sin(at) + Math.sin(YAW) * 0.8, Math.cos(at) + Math.cos(YAW) * 0.8); };
      cheat(n, n.x, n.z, sx, sz); cheat(speaker, sx, sz, n.x, n.z);
    },
    onPage(x, y, z) { v.set(x, y, z).project(stage.camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, behind: v.z > 1 }; },
    overHead(who) { const p = game.actor(who).top(v); return game.onPage(p.x, p.y, p.z); },
    /** A drive or a mini-game has the controls: `update(dt)` and `press(name)`, until `finish` is called with what came of it. */
    run({ update, press = () => {} }) { return new Promise((done) => { playing = { update, press, done: (r) => { playing = null; done(r); } }; }); },
    get playing() { return playing; },
    finish(r) { playing?.done(r); },
    /** Holds the camera: { x, y, z, zoom, yaw, pitch }; null lets it go. At once, with `cut`. */
    shot(next, cut = false) { shot = next; if (cut) camera(0, true); },
    update, press,
  };
  stage.look = () => { if (game.eye) game.eye(); else still(); };

  function press(name) {
    if (name === 'mute') { sound.audio.wake(); ui.muted(sound.audio.toggleMute()); return; }
    if (ui.press(name)) return;
    playing?.press(name);
  }

  function camera(dt, cut = false) {
    const n = game.nicky, k = cut ? 1 : 1 - Math.exp(-dt * 3.6), tall = innerHeight > innerWidth;
    let to = shot;
    if (!to && speaker && speaker !== n) { const [sx, sz] = speaker.goal ?? [speaker.x, speaker.z], gap = Math.abs(sx - n.x); to = { x: (n.x + sx) / 2, y: 1.5, z: (n.z + sz) / 2, zoom: (tall ? 0.95 : 0.52) + gap * 0.09, yaw: YAW, pitch: 0.1 }; }
    if (!to && speaker) to = { x: n.x, y: 1.52, z: n.z, zoom: tall ? 0.8 : 0.52, yaw: YAW, pitch: 0.1 };
    to ??= { x: tall ? 0.8 : 1.3, y: tall ? 1.6 : 1.35, z: 0, zoom: tall ? 2.5 : 1.85, yaw: YAW + Math.sin(drift * 0.12) * 0.05, pitch: PITCH };
    drift += dt;
    for (const key of ['x', 'y', 'z', 'zoom', 'yaw', 'pitch']) eye[key] += ((to[key] ?? { yaw: YAW, pitch: PITCH }[key]) - eye[key]) * k;
    stage.target.set(eye.x, eye.y, eye.z);
    Object.assign(stage.view.aim, { yaw: eye.yaw, pitch: eye.pitch, zoom: eye.zoom });
    stage.view.step(1, true);
  }

  function update(dt) {
    for (const name of input.take()) press(name);
    game.look = input.view(dt);
    if (playing) playing.update(dt);
    for (const a of game.here) if (a.goal) {
      const dx = a.goal[0] - a.x, dz = a.goal[1] - a.z, d = Math.hypot(dx, dz), go = Math.min(d, 2.1 * dt);
      if (d < 0.04) { a.goal = null; a.speed = 0; if (speaker === a) game.talkTo(a.who); } else { a.x += (dx / d) * go; a.z += (dz / d) * go; a.speed = 2.1; a.want = Math.atan2(dx, dz); }
    }
    // Whoever is talking is posed every frame, and he is; the rest take turns, which nobody has noticed.
    const others = game.here.filter((a) => a !== game.nicky), turn = others.length ? others[ring++ % others.length] : null;
    if (game.nicky.group.visible) game.nicky.update(dt);
    for (const a of others) a.update(dt, a === turn || a.talking || a.goal || a.always);
    if (!game.eye) { camera(dt); if (truck.rig.visible && !playing) truck.pose(0, false); }
    stage.shake = Math.max(0, stage.shake - dt * 0.6);
    ui.update(dt);
    sound.update();
  }
  return game;
}
