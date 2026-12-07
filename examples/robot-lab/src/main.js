/**
 * Robot Lab: the engine's robot let loose in a city that is made up from a hidden seed each time the page loads.
 *
 * Nothing here reads the keyboard. `window.lab` is the control surface, and it deliberately tells the driver
 * nothing about the map: what the robot knows is what the camera shows and what `sense()` reports within a
 * few meters of itself. `?seed=n` fixes the city for a test; the seed is never shown.
 *
 *   lab.mission                 what to do (a kind of building to reach the door of)
 *   lab.say(text)               a caption on screen
 *   lab.turn(radians)           turn in place (positive: toward +yaw, which is to the screen's left from home view)
 *   lab.forward(meters, gait)   walk/run straight ahead, stopping at anything in the way; resolves when done
 *   lab.walkTo(x, z, gait)      go to a spot in the robot's own dead-reckoned coordinates; resolves when done or blocked
 *   lab.clip(name, opts)        play a clip in place (wave, dance, bow, ...)
 *   lab.sense(radius)           what is near: buildings, obstacles, people, cars: with distance and bearing
 *   lab.look({yaw,pitch,zoom})  aim the camera; lab.follow(bool)
 *   lab.paint / trim / frame / accent / build   the robot's finish
 *   lab.wait(seconds)           resolves after that much simulated time
 *   lab.state()                 pose, speed, bumps, mission status
 */
import * as GFX from 'madness-engine/gfx';
import { createStage } from 'madness-engine/stage';
import { createRobot } from 'madness-engine/people/robot';
import { CLIPS } from 'madness-engine/people';
import { MOODS } from 'madness-engine/moods';
import { defineView } from 'madness-engine/view';
import { resolve } from '../../human-world/src/collide.js';
import { buildCity } from './city.js';

const params = new URLSearchParams(location.search);
const host = document.getElementById('game');
const hud = document.getElementById('hud');

const seed = params.has('seed') ? Number(params.get('seed')) : (Math.random() * 2 ** 32) >>> 0;
const { createView } = defineView({ home: { pitch: 0.62, zoom: 0.8 }, limits: { zoom: [0.2, 14], pitch: [0.15, 1.55] } });
const stage = await createStage(host, { view: createView(), label: 'robot-lab', fixtures: 4 });
const DAY = ['london', 'paris', 'spain', 'berlin', 'tampa', 'sydney', 'rio', 'norway'].filter((m) => MOODS[m]);
const mood = MOODS[params.get('mood') ?? DAY[seed % DAY.length]];
if (mood) stage.setMood(mood);
const { scene } = stage;

const city = buildCity(seed);
scene.add(city.group);

// The mission: reach the door of one kind of building that the city has few of.
const counts = new Map();
for (const b of city.buildings) counts.set(b.name, (counts.get(b.name) ?? 0) + 1);
const wanted = [...counts].filter(([n, c]) => c >= 1 && !['house', 'cottage', 'castle'].includes(n)).sort((a, b) => a[1] - b[1]);
const target = wanted[(seed >>> 3) % Math.min(3, wanted.length)][0];
let reached = false;

// The robot, at the south-west of the middle, wherever the road grid put it.
const bot = createRobot(GFX, { color: 'white', trim: 'black', frame: 'titanium', accent: '#39d0ff' });
scene.add(bot.group);
bot.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });

// Dead reckoning: the robot's own coordinates start at (0, 0), facing 0, wherever that is in the city.
const home = { x: city.center[0] + 12, z: city.center[1] + 12 };
const P = { x: home.x, z: home.z };
const S = { clip: 'idle', opts: {}, heading: 0, time: 0, clipStart: 0, caption: '', job: null, follow: true, waiters: [], bumps: 0, travelled: 0, ever: new Set() };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const local = (x, z) => ({ x: +(x - home.x).toFixed(2), z: +(z - home.z).toFixed(2) });
const fromLocal = (x, z) => [x + home.x, z + home.z];
const bearing = (x, z) => +wrap(Math.atan2(x - P.x, z - P.z) - S.heading).toFixed(2);
const dist = (x, z) => +Math.hypot(x - P.x, z - P.z).toFixed(1);
// If the start was inside something, step out of it.
resolve(P, 0.35, city.colliders, city.bounds);
const WALKER_R = 0.35;

const finish = (kind) => { const j = S.job; S.job = null; S.clip = 'idle'; S.opts = {}; j?.resolve({ ok: kind === 'done', result: kind, ...pose() }); };
const pose = () => ({ ...local(P.x, P.z), heading: +S.heading.toFixed(2), bumps: S.bumps });

const lab = globalThis.lab = {
  mission: `Walk up to the door of the ${target}.`,
  clips: Object.keys(CLIPS),
  say(text) { S.caption = text; },
  turn(angle) { S.heading += angle; },
  clip(name, opts = {}) { if (S.job) finish('interrupted'); S.clip = name; S.opts = opts; S.clipStart = S.time; },
  forward(meters, gait = 'walk') {
    const [x, z] = [P.x + Math.sin(S.heading) * meters, P.z + Math.cos(S.heading) * meters];
    return lab.walkTo(...Object.values(local(x, z)), gait, true);
  },
  walkTo(lx, lz, gait = 'walk', keepHeading = false) {
    if (S.job) finish('interrupted');
    const [x, z] = fromLocal(lx, lz);
    return new Promise((resolve) => { S.job = { x, z, gait, keepHeading, resolve, stuck: 0, last: [P.x, P.z] }; });
  },
  wait(seconds) {
    const end = S.time + seconds;
    return new Promise((resolve) => S.waiters.push({ until: () => S.time >= end, resolve }));
  },
  look(v) { Object.assign(stage.view.aim, v); },
  follow(on = true) { S.follow = on; },
  paint(kind, o) { bot.setShell(kind, o); },
  trim: (c) => bot.setTrim(c), frame: (m) => bot.setFrame(m), accent: (c) => bot.setAccent(c), build: (b) => bot.setBuild(b),

  /** What is within `radius` m: near things only, each with a distance and a bearing (0 ahead, +left in the picture from home view). */
  sense(radius = 9) {
    const out = { me: pose(), buildings: [], obstacles: [], people: [], cars: [] };
    for (const b of city.buildings) {
      const cx = Math.max(b.box.x0, Math.min(P.x, b.box.x1)), cz = Math.max(b.box.z0, Math.min(P.z, b.box.z1));
      const d = Math.hypot(P.x - cx, P.z - cz);
      if (d > radius) continue;
      const near = Math.hypot(b.door.x - P.x, b.door.z - P.z);
      out.buildings.push({ type: b.name, wall: dist(cx, cz), wallBearing: bearing(cx, cz), door: +near.toFixed(1), doorBearing: bearing(b.door.x, b.door.z), height: +b.height.toFixed(1) });
    }
    city.colliders.near(P.x, P.z, radius, (c) => { if (c.r !== undefined) out.obstacles.push({ r: +c.r.toFixed(1), dist: dist(c.x, c.z), bearing: bearing(c.x, c.z) }); });
    for (const p of city.people) if (Math.hypot(p.x - P.x, p.z - P.z) < radius) out.people.push({ dist: dist(p.x, p.z), bearing: bearing(p.x, p.z) });
    for (const c of city.cars) { const q = c.car.group.position; if (Math.hypot(q.x - P.x, q.z - P.z) < radius) out.cars.push({ dist: dist(q.x, q.z), bearing: bearing(q.x, q.z), moving: c.speed > 0 }); }
    for (const k of ['buildings', 'obstacles']) out[k].sort((a, b) => (a.wall ?? a.dist) - (b.wall ?? b.dist));
    return out;
  },
  state: () => ({ ...pose(), clip: S.clip, time: +S.time.toFixed(1), busy: !!S.job, travelled: +S.travelled.toFixed(1), mission: lab.mission, reached, finish: bot.finish }),
};

stage.target.set(P.x, 0.9, P.z);
const posedAt = new Map();

stage.run((dt) => {
  dt = Math.min(dt, 0.1);
  S.time += dt;

  // --- the robot ---
  const j = S.job;
  if (j) {
    const d = Math.hypot(j.x - P.x, j.z - P.z);
    if (d < 0.12) finish('done');
    else {
      const aim = Math.atan2(j.x - P.x, j.z - P.z);
      S.heading += wrap(aim - S.heading) * (1 - Math.exp(-9 * dt));
      const facing = Math.abs(wrap(aim - S.heading)) < 0.5;
      const pace = j.gait === 'run' ? 3.8 : 1.45;
      if (facing) {
        const step = Math.min(d, pace * dt);
        const before = [P.x, P.z];
        P.x += Math.sin(S.heading) * step; P.z += Math.cos(S.heading) * step;
        if (resolve(P, WALKER_R, city.colliders, city.bounds)) S.bumps++;
        for (const h of [...city.cars.map((c) => c.hit), ...city.people.map((q) => q.hit)]) {   // the moving ones
          const dx = P.x - h.x, dz = P.z - h.z, dd = Math.hypot(dx, dz), need = WALKER_R + h.r;
          if (dd < need && dd > 1e-6) { P.x = h.x + dx / dd * need; P.z = h.z + dz / dd * need; S.bumps++; }
        }
        S.travelled += Math.hypot(P.x - before[0], P.z - before[1]);
      }
      S.clip = facing ? j.gait : 'walk'; S.opts = facing ? {} : { speed: 0.4 };
      // Stuck: hardly moved in a second.
      j.stuck += dt;
      if (j.stuck > 1) { if (Math.hypot(P.x - j.last[0], P.z - j.last[1]) < 0.25 * (j.gait === 'run' ? 2 : 1)) { finish('blocked'); } j.last = [P.x, P.z]; j.stuck = 0; }
    }
  }
  bot.group.position.set(P.x, 0, P.z);
  bot.group.rotation.y = S.heading;
  bot.pose({ clip: S.clip, t: S.opts.t ?? S.time - S.clipStart, time: S.time, speed: 1, ...S.opts });

  // --- the mission ---
  if (!reached) for (const b of city.buildings) {
    if (b.name === target && Math.hypot(b.door.x - P.x, b.door.z - P.z) < 3.2) { reached = true; S.caption = `Arrived at the ${target}.`; }
  }

  // --- the city's life ---
  for (const c of city.cars) {
    c.t += c.dir * c.speed * dt;
    if (c.t > city.size - 4 || c.t < 4) c.dir *= -1, c.side = c.dir * 1.5;
    city.placeCar(c);
  }
  for (const p of city.people) {
    p.t += dt;
    const here = Math.hypot(p.x - P.x, p.z - P.z);
    if (!p.goal || Math.hypot(p.goal[0] - p.x, p.goal[1] - p.z) < 1) {
      const along = p.x * 0 + (p.road.axis === 'x' ? p.z : p.x) + (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 22);
      const off = (Math.random() - 0.5) * 5;
      p.goal = p.road.axis === 'x' ? [p.road.at + off, Math.max(8, Math.min(city.size - 8, along))] : [Math.max(8, Math.min(city.size - 8, along)), p.road.at + off];
    }
    const aim = Math.atan2(p.goal[0] - p.x, p.goal[1] - p.z);
    p.heading += wrap(aim - p.heading) * (1 - Math.exp(-5 * dt));
    p.x += Math.sin(p.heading) * p.speed * dt; p.z += Math.cos(p.heading) * p.speed * dt;
    p.hit.x = p.x; p.hit.z = p.z;
    p.man.group.position.set(p.x, 0, p.z); p.man.group.rotation.y = p.heading;
    // Posing is the costly part: only the people near enough to see, and not every frame.
    p.man.group.visible = here < 70;
    if (here < 45 && (S.frame = (S.frame ?? 0) + 1) % 2 === 0 || here < 14) p.man.pose({ clip: 'walk', t: p.t, time: p.t, speed: p.speed / 1.3 });
  }

  // --- the camera ---
  stage.view.step(dt);
  if (S.follow) { const k = 1 - Math.exp(-5 * dt); stage.target.x += (P.x - stage.target.x) * k; stage.target.z += (P.z - stage.target.z) * k; }
  stage.target.y = 0.9;
  hud.textContent = `ROBOT LAB · ${mood?.name ?? ''}\nmission: ${lab.mission}\n${S.caption}`;
  S.waiters = S.waiters.filter((w) => (w.until() ? (w.resolve(), false) : true));
});
