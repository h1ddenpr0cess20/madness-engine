import { see } from '../ink.js';
import { prop, vehicle } from '../props.js';
import { route } from '../road.js';
import { LANE, SHOULDER, createWorld } from '../world.js';
import { parse } from '../commands.js';

/**
 * Driving a leg of the trip (legs.js: `leg`). The truck is the engine's own, with its weight, its gears and its trailer; what the wheel does is
 * eased, so that letting go keeps to the road and a push goes across it. Everything else on the road is a place along it and a lane.
 */
const MPH = 2.23694, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** The truck, from the middle of its drive axles: how far its bumper is ahead, and its trailer's doors behind. */
const AHEAD = 7.1, BEHIND = 15.4, HALF = 1.3;
/** What the engine brake takes, a notch, as power for each kilogram (so it holds better the slower the truck goes). */
const JAKE = 2.45;

export async function play({ game, GFX, ui, sound, add, begin, change, log, trip }, { leg }) {
  const { truck, input, stage } = game, road = route(leg.road), fog = leg.fog ?? null;
  const signs = [...(leg.signs ?? [])].map((b) => ({ ...b, s: b.at * road.length }));
  see(GFX, ...(fog ? [fog * 0.35, fog] : [230, 520]));
  const world = createWorld(road, leg.country, { signs, seed: leg.seed ?? 11 }), { lanes } = world.country;
  add(world.group);
  world.haze(Boolean(fog));
  ui.night(false);

  const start = leg.lane ?? lanes - 1, s0 = 40, p0 = road.point(s0, world.lane(start));
  truck.semi.place(p0[0], p0[2], road.at(s0).heading);
  truck.state.speed = (leg.from ?? 40) / MPH;
  truck.state.gear = 9;
  let lit = !leg.night || trip.lit === 'yes', wipers = false, dark = 0;
  truck.semi.lights({ park: lit, low: lit });
  truck.rig.visible = true;
  game.nicky.group.visible = false;

  const me = { s: s0, left: world.lane(start), lane: start, speed: truck.state.speed };
  const cars = [], things = [], tally = { hits: 0, cones: 0, geese: 0, honks: 0, tail: 0, over: 0, ticket: false, top: 0, ramp: false, hot: 0, passed: 0 };
  let done = false, clock = 0, honked = -9, jake = 0, heat = 0.12, faded = 0, view = game.cam ?? 'chase', turned = 0, tailing = 0, left3 = 0, easing = 0, quiet = false, caught = null, bumped = -9, cruise = truck.state.speed;
  const wait = [...(leg.radio ?? [])].map((r) => ({ ...r, s: r.at * road.length })).sort((a, b) => a.s - b.s), air = [];

  // ———————————————————————————————————————————— what is on the road
  const put = (o, s, l, yaw) => { world.stand(o, s, l, yaw); return add(o); };
  function spawn(kind, s, lane, { speed = 24, parked = false, dir = 1 } = {}) {
    const v = vehicle(kind);
    add(v.group);
    const c = { ...v, s, lane, want: lane, speed: parked ? 0 : speed, cruise: speed, parked, dir, shoved: 0, hurry: 0, long: v.ahead + v.back, still: 0 };
    cars.push(c);
    return c;
  }
  const zones = (leg.zones ?? []).map((z) => ({ ...z, s: z.at * road.length }));
  const closed = (lane, s, ahead = 0) => zones.some((z) => z.lanes.includes(lane) && s > z.s - ahead && s < z.s + z.long + 8);
  for (const z of zones) {
    // Cones across the lanes that are shut, slanting in, and then along them.
    const inner = z.lanes.includes(0), edge = inner ? -(Math.max(...z.lanes) + 1) * LANE + 0.35 : -Math.min(...z.lanes) * LANE - 0.35, from = inner ? 0.2 : -lanes * LANE - 0.2;
    for (let d = 0; d < 55; d += 5.5) things.push({ kind: 'cone', s: z.s - 55 + d, left: from + ((edge - from) * d) / 55 });
    for (let d = 0; d < z.long; d += 8) things.push({ kind: 'cone', s: z.s + d, left: edge });
    for (const [kind, d, l] of z.has ?? []) spawn(kind, z.s + d, l, { parked: true });
  }
  for (const g of leg.geese ?? []) for (let i = 0; i < g.many; i++) things.push({ kind: 'goose', s: g.at * road.length + (i % 3) * 1.6, left: -1 - i * ((lanes * LANE - 2) / g.many), up: 0, fly: 0 });
  for (const j of leg.jams ?? []) j.has.forEach(([kind, d, l]) => { spawn(kind, j.at * road.length + d, l, { parked: true }); });
  for (const t of things) { t.o = put(prop(t.kind), t.s, t.left, t.kind === 'goose' ? -Math.PI / 2 : 0); t.spin = 0; }
  if (leg.lead) spawn(leg.lead.kind, s0 + leg.lead.gap, leg.lead.lane, { speed: leg.lead.speed / MPH }).lead = true;

  // The ramp for a truck with no brakes left: gravel, going up the hill beside the road.
  const ramps = (leg.ramps ?? []).map((at) => at * road.length);
  if (ramps.length) {
    const { createKit } = await import('../ink.js');
    for (const r of ramps) {
      const k = createKit(GFX, { seed: 8, line: 0.05 }), up = (d) => 0.05 + Math.max(0, d - 25) ** 1.25 * 0.035;
      const at = (d, l) => { const [x, y, z] = road.point(r + d, -lanes * LANE - SHOULDER - Math.min(9, d * 0.14) + l); return [x, y + up(d), z]; };
      for (let d = 0; d < 170; d += 5) { k.patch('paper', [at(d, 0), at(d, 5.5), at(d + 5, 5.5), at(d + 5, 0)]); k.stroke([at(d, 0), at(d + 5, 0)], { w: 0.07 }); k.stroke([at(d, 5.5), at(d + 5, 5.5)], { w: 0.07 }); }
      for (let i = 0; i < 420; i++) { const d = k.rand() * 165, l = 0.2 + k.rand() * 5.1, a = at(d, l); k.stroke([[a[0], a[1] + 0.02, a[2]], [a[0] + 0.25, a[1] + 0.1, a[2] + 0.1]], { w: 0.05 }); }
      add(k.build('ramp'));
    }
  }

  // The blind spots, laid on the road round the truck.
  let zone = null;
  if (leg.noZone) {
    const { createKit } = await import('../ink.js'), k = createKit(GFX, { seed: 2, line: 0.03 });
    const hatch = (x0, x1, z0, z1) => { for (let t = z0 - (x1 - x0); t < z1; t += 1.1) { const a = Math.max(z0, t), b = Math.min(z1, t + (x1 - x0)); if (b > a) k.stroke([[x0 + (a - t), 0.06, a], [x0 + (b - t), 0.06, b]], { w: 0.04, shake: 0 }); } for (const [a, b] of [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]]) k.stroke([[a[0], 0.07, a[1]], [b[0], 0.07, b[1]]], { w: 0.06 }); };
    hatch(-1.7, 1.7, 7.4, 13.5); hatch(-1.7, 1.7, -24, -15.8); hatch(1.75, 5.2, -7, 3.4); hatch(-8.6, -1.75, -13, 6);
    zone = k.build('no-zone');
    truck.semi.group.add(zone);
  }
  const inZone = (c) => { const ds = c.s - me.s, dl = laneLeft(c) - me.left; return (Math.abs(dl) < 1.7 && ((ds > 7 && ds < 13.5) || (ds < -15 && ds > -24))) || (dl > 1.5 && dl < 5.4 && ds > -7 && ds < 3.4) || (dl < -1.5 && dl > -8.6 && ds > -13 && ds < 6); };

  const laneLeft = (c) => (c.dir > 0 ? world.lane(c.lane) + c.shoved : world.other(c.lane));
  /** Who is next ahead of `c` in lane `l` ({ gap, speed }), the truck being one of them. */
  function ahead(c, l) {
    let gap = Infinity, speed = 0;
    for (const o of cars) if (o !== c && o.dir > 0 && Math.abs(o.lane - l) < 0.62) { const d = o.s - o.back - (c.s + c.ahead); if (o.s > c.s && d < gap) { gap = d; speed = o.speed; } }
    if (c !== me && Math.abs(-me.left / LANE - 0.5 - l) < 0.72) { const d = me.s - BEHIND - (c.s + c.ahead); if (me.s > c.s && d < gap) { gap = d; speed = me.speed; } }
    return { gap, speed };
  }
  function room(c, l) {
    if (l < 0 || l >= lanes || closed(l, c.s, 160)) return false;
    for (const o of cars) if (o !== c && o.dir > 0 && Math.abs(o.lane - l) < 0.7 && Math.abs(o.s - c.s) < (o.long + c.long) / 2 + 7) return false;
    return !(Math.abs(-me.left / LANE - 0.5 - l) < 1.05 && c.s - c.back < me.s + AHEAD + 7 && c.s + c.ahead > me.s - BEHIND - 6);
  }
  const mix = leg.traffic ?? { cars: ['sedan', 'dark', 'suv', 'pickup', 'hauler'], many: 9, other: 5 };
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  function fill(first = false) {
    const ours = cars.filter((c) => c.dir > 0 && !c.parked && !c.lead).length;
    if (ours < mix.many) {
      const kind = pick(mix.cars), heavy = kind === 'hauler' || kind === 'produce', lane = heavy ? lanes - 1 - Math.floor(Math.random() * Math.min(2, lanes - 1)) : Math.floor(Math.random() * lanes), fast = heavy ? 23 : 26 + (lanes - lane) * 1.3 + Math.random() * 3 - (mix.slow ?? 0);
      const out = Math.min(fog ? fog * 1.2 : 420, 420), s = first ? me.s - 60 + Math.random() * 380 : fast > me.speed + 1.5 ? me.s - 95 - Math.random() * 30 : me.s + out;
      if (s > 20 && s < road.length + 60 && !closed(lane, s, 60) && Math.abs(s - me.s) > 34 && !cars.some((c) => c.dir > 0 && Math.abs(c.s - s) < 26 && Math.abs(c.lane - lane) < 0.8)) spawn(kind, s, lane, { speed: fast });
    }
    if (world.country.other && cars.filter((c) => c.dir < 0).length < mix.other) spawn(pick(mix.cars), me.s + (first ? Math.random() * 400 : 430), Math.floor(Math.random() * world.country.other), { dir: -1, speed: 27 });
  }
  for (let i = 0; i < mix.many * 3; i++) fill(true);

  function traffic(dt) {
    for (const c of [...cars]) {
      if (c.dir < 0) c.s -= c.speed * dt;
      else if (!c.parked) {
        c.hurry = Math.max(0, c.hurry - dt);
        const a = ahead(c, c.want), here = ahead(c, c.lane), next = a.gap < here.gap ? a : here;
        let want = c.cruise * (c.hurry > 0 ? 1.3 : 1);
        if (next.gap < 60) want = Math.min(want, Math.max(0, next.speed + (next.gap - 7) / 1.7));
        for (const t of things) if (t.kind === 'goose' && !t.fly && t.s > c.s && t.s - c.s < 45) want = Math.min(want, Math.max(0, (t.s - c.s - 9) / 2));
        if (c.lead && leg.lead.stops && c.s > leg.lead.stops * road.length) { want = 0; }
        c.speed += clamp(want - c.speed, -7 * dt, 2.4 * dt);
        if (c.speed < 0.02) c.speed = 0;
        c.still = c.speed < 1 ? c.still + dt : 0;
        if (Math.abs(c.lane - c.want) < 0.02 && !c.lead) {
          const shut = closed(c.want, c.s, 150), slow = next.gap < 38 && next.speed < c.cruise - 2;
          if (shut || slow || c.move) { const by = [c.want - 1, c.want + 1].filter((l) => room(c, l)).sort((x, y) => ahead(c, y).gap - ahead(c, x).gap)[0]; if (by !== undefined) { c.want = by; c.move = false; } else if (shut && closed(c.want, c.s, 40)) c.speed = Math.max(0, c.speed - 9 * dt); }
        }
        c.lane += clamp(c.want - c.lane, -0.55 * dt, 0.55 * dt) * (c.speed > 2 ? 1 : 0.4);
        c.s += c.speed * dt;
      }
      c.shoved *= Math.exp(-dt * 0.5);
      world.stand(c.group, c.s, laneLeft(c), (c.dir < 0 ? Math.PI : 0) + (c.want - c.lane) * -0.09 + (c.spin ?? 0));
      if (!c.lead && !c.parked && (c.s < me.s - 135 || c.s > me.s + 450) || (c.parked && c.s < me.s - 120)) { game.stage.scene.remove(c.group); cars.splice(cars.indexOf(c), 1); }
    }
    fill();
  }

  // ———————————————————————————————————————————— what goes wrong
  function bump(c, dt) {
    if (clock - bumped < 1.6) { c.s += Math.sign(c.s - me.s) * 6 * dt; return; }
    bumped = clock;
    tally.hits++;
    stage.shake = 0.5;
    sound.hurt(); sound.crunch();
    c.shoved += (laneLeft(c) >= me.left ? 1 : -1) * 1.2;
    c.speed = Math.max(c.speed, me.speed * 0.9); c.hurry = 3;
    if (c.parked) { c.spin = 0.25; truck.state.speed *= 0.25; } else truck.state.speed *= 0.72;
    change({ safety: c.parked ? -14 : -8 });
    ui.toast(c.parked ? 'You found the traffic' : inZone(c) ? 'Blind spot' : 'Paint traded');
  }
  function meet(dt) {
    for (const c of cars) if (c.dir > 0 && Math.abs(laneLeft(c) - me.left) < HALF + c.wide / 2 - 0.12 && c.s + c.ahead > me.s - BEHIND && c.s - c.back < me.s + AHEAD) bump(c, dt);
    for (const t of things) {
      if (t.fly) { t.up += t.v * dt; t.v -= t.kind === 'goose' ? -3 * dt : 14 * dt; t.spin += dt * (t.kind === 'cone' ? 9 : 0); t.s += t.along * dt; t.left += t.side * dt; if (t.kind === 'cone' && t.up < 0) { t.up = 0; t.fly = 0; t.dead = true; } world.stand(t.o, t.s, t.left, t.kind === 'goose' ? -Math.PI / 2 + t.up * 0.1 : 0); t.o.position.y += t.up; t.o.rotation.x = t.kind === 'cone' ? t.spin : -0.3; if (t.up > 40) t.o.visible = false; continue; }
      if (t.kind === 'goose' && !t.dead) { t.left += Math.sin(clock * 0.7 + t.s) * dt * 0.35; world.stand(t.o, t.s, t.left, -Math.PI / 2 + Math.sin(clock + t.left) * 0.5); }
      if (t.dead || t.s < me.s - BEHIND || t.s > me.s + AHEAD || Math.abs(t.left - me.left) > HALF + 0.25) continue;
      Object.assign(t, { fly: 1, v: 5, along: me.speed * 0.9, side: (t.left - me.left) * 3 + (Math.random() - 0.5) * 3 });
      if (t.kind === 'cone') { tally.cones++; sound.slam(); if (tally.cones === 1) { ui.toast('That was a cone'); } change({ safety: -1 }); } else { tally.geese++; sound.honk(); change({ safety: -2 }); ui.toast('The goose will remember'); }
    }
  }
  function honk() {
    if (clock - honked < 0.5) return;
    honked = clock; tally.honks++;
    change({ honks: 1 });
    sound.horn();
    for (const c of cars) if (c.dir > 0 && !c.parked && !c.lead && c.s > me.s && c.s - me.s < 60 && Math.abs(laneLeft(c) - me.left) < 2.6) { c.hurry = 4; c.move = true; if (c.name === 'cabbot') { c.cruise = Math.max(c.cruise, 20); setTimeout(() => sound.honk(), 350 + Math.random() * 500); } }
    let flew = 0;
    for (const t of things) if (t.kind === 'goose' && !t.fly && !t.dead && t.s - me.s > 0 && t.s - me.s < 75) { Object.assign(t, { fly: 1, v: 2 + Math.random() * 2, along: 6, side: -5 + Math.random() * 10 }); flew++; }
    if (flew) { sound.honk(); setTimeout(() => sound.honk(), 420); ui.toast('They honked back'); }
  }

  // ———————————————————————————————————————————— the wheel
  /** For trying it all without hands (`?bot`): keeps its lane and its distance. */
  const bot = game.bot ? { x: 0, y: 0 } : null;
  function steerBot() {
    const lane = -me.left / LANE - 0.5;
    if (bot.lane === undefined) bot.lane = start;
    const shut = (l) => closed(l, me.s, 190) || cars.some((c) => c.parked && Math.abs(c.lane - l) < 0.6 && c.s > me.s - 10 && c.s - me.s < 150);
    if (shut(bot.lane)) for (const l of [bot.lane + 1, bot.lane - 1, bot.lane + 2, bot.lane - 2]) if (l >= 0 && l < lanes && !shut(l)) { bot.lane = l; break; }
    bot.x = clamp((lane - bot.lane) * -1.6, -1, 1);
    const a = ahead({ ...me, ahead: AHEAD }, Math.round(lane)), cap = (leg.fog ? 32 : leg.ramps ? 34 : leg.limit) / MPH;
    const want = Math.min(cap, a.gap < 70 ? a.speed + (a.gap - 14) / 3 : 99);
    bot.y = clamp((want - me.speed) * 0.6, -1, 1);
    if (leg.ramps) jake = 2;
    if (things.some((t) => t.kind === 'goose' && !t.fly && !t.dead && t.s - me.s > 0 && t.s - me.s < 60)) honk();
    if (leg.honkers && clock - honked > 1.4 && a.gap < 40) honk();
    return bot;
  }
  function wheel(dt) {
    const raw = input.stick(), pad = ui.pedals?.() ?? null, stick = bot ? steerBot() : pad?.on ? { x: pad.x, y: pad.y } : raw, st = truck.state, v = Math.max(1, st.speed), here = road.locate(st.x, st.z, me.s);
    Object.assign(me, { s: here.s, left: here.left, speed: st.speed, lane: -here.left / LANE - 0.5 });
    // A push of the wheel is so much across the road; with none, it goes the way the road does.
    const across = -stick.x * clamp(v * 0.24, 0.8, 4.4), off = Math.atan2(Math.sin(here.heading - st.heading), Math.cos(here.heading - st.heading));
    const edge = me.left < -world.wide - 2.4 && !caught ? 1.6 : me.left > -1 ? -1.6 : 0;
    const go = Math.asin(clamp((across + edge) / v, -0.45, 0.45)), bend = here.bend + clamp((off + go) * 0.9, -0.5, 0.5) * clamp(6 / v, 0.12, 1);
    const most = 0.72 * (1 - 0.88 * clamp(v / 24, 0, 1) ** 0.7), steer = clamp(Math.atan(bend * 5.8) / most, -1, 1);
    let throttle = Math.max(0, stick.y), brake = Math.max(0, -stick.y);
    // Cruise control holds what it was let go at, but not down a mountain.
    if (easing > 0) { easing -= dt; brake = Math.max(brake, st.speed > cruise ? 0.35 : 0); }
    if (stick.y > 0.05 || stick.y < -0.05) cruise = st.speed; else if (!leg.ramps && st.speed > 6) throttle = clamp((cruise - st.speed) * 1.2 + 0.28, 0, 1);
    const pull = -9.81 * here.grade;
    if (caught) { throttle = 0; brake = 0; st.speed = Math.max(0, st.speed - 6.5 * dt); } else if (me.speed > 0.5) {
      st.speed += pull * dt;
      if (leg.ramps) {
        st.speed -= Math.min(st.speed, ((jake * JAKE) / Math.max(5, st.speed)) * dt);
        // Heat goes in with every foot-pound the shoes take out, and leaks away slowly. Hot shoes grip less.
        heat += brake * st.speed * 0.0068 * dt - (heat - 0.1) * 0.03 * dt;
        faded = clamp((heat - 0.72) / 0.4, 0, 0.93);
        if (heat > 0.95 && !tally.hot) { tally.hot = 1; ui.toast('Brakes are smoking'); sound.bad(); log('grade'); }
        brake *= 1 - faded;
      }
    }
    if (st.speed < 0.3 && brake > 0) { brake = 0; st.speed = 0; }
    truck.semi.update(dt, { throttle, brake, steer });
    if (leg.ramps) st.speed = Math.min(st.speed, 42);
    truck.ground(here.y + (caught ? Math.max(0, me.s - caught - 25) ** 1.25 * 0.035 : 0), here.grade + (caught ? 0.12 : 0));
    if (me.left < -world.wide - 0.4 && me.speed > 4) { stage.shake = Math.max(stage.shake, 0.035); if (Math.floor(clock * 14) !== Math.floor((clock - dt) * 14)) sound.rumble(); }
    // Into the gravel.
    if (!caught) for (const r of ramps) if (me.s > r - 6 && me.s < r + 34 && me.left < -world.wide - 1.9) { caught = r; tally.ramp = true; sound.whoosh(); sound.crunch(); stage.shake = 0.6; ui.toast('Runaway ramp'); log('grade'); }
    // What it costs to be in a hurry.
    const mph = me.speed * MPH; tally.top = Math.max(tally.top, mph);
    if (mph > leg.limit + (leg.ramps ? 26 : 6) && !tally.ticket) { tally.over += dt; if (tally.over > 6) { tally.ticket = true; sound.siren(); change({ cash: -225, safety: -5 }); ui.toast('Ticketed'); air.unshift({ who: 'patrol', words: 'Truck with a trailer: the limit is 55, whatever the sign says to everybody else. Two hundred twenty-five dollars.', log: 'limit' }); } } else tally.over = Math.max(0, tally.over - dt * 0.5);
    const a = ahead({ ...me, ahead: AHEAD }, Math.round(clamp(me.lane, 0, lanes - 1))), gap = me.speed > 4 ? a.gap / me.speed : 99;
    if (gap < 1.1 && a.speed > 1) { tailing += dt; if (tailing > 4) { tailing = 0; tally.tail++; change({ safety: -2 }); ui.toast('Too close'); } } else tailing = Math.max(0, tailing - dt);
    if (lanes > 2 && me.lane < lanes - 2.6 && !zones.length && !leg.jams) { left3 += dt; if (left3 > 7) { left3 = -20; change({ safety: -2 }); ui.toast('Trucks: right two lanes'); } } else if (left3 > 0) left3 = 0;
    return { mph, gap, here };
  }

  function camera() {
    const st = truck.state, cam = stage.camera, w = innerWidth, h = innerHeight, up = h > w;
    if (view === 'cab') {
      truck.eyes(cam.position, -0.05); truck.eyes(stage.target, 12, -Math.sin(turned) * 12, 0.9);
      cam.fov = up ? 78 : 62; stage.focus = truck.eyes(new GFX.Vector3(), 2.5);
    } else {
      const side = view === 'side', a = eye.heading + (side ? 2.15 : Math.PI - 0.09) + turned, back = side ? 17 : up ? 38 : 29, high = side ? 3.4 : up ? 15 : 10.5, f = side ? 1 : 10;
      cam.position.set(st.x + Math.sin(a) * back, eye.y + high, st.z + Math.cos(a) * back);
      stage.target.set(st.x + Math.sin(st.heading) * f, eye.y + (side ? 1.9 : 1.6), st.z + Math.cos(st.heading) * f);
      cam.fov = side ? 40 : up ? 52 : 44; stage.focus = null;
    }
    if (stage.shake > 0.002) { cam.position.x += (Math.random() - 0.5) * stage.shake; cam.position.y += (Math.random() - 0.5) * stage.shake; }
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    cam.lookAt(stage.target);
    cam.updateMatrixWorld();
  }
  const eye = { heading: truck.state.heading, y: road.at(s0).y };
  game.eye = camera;

  world.update(me.s, stage.camera, { all: true });
  truck.ground(road.at(s0).y, road.at(s0).grade);
  truck.pose(0);
  traffic(0);
  ui.dash({ mph: me.speed * MPH, limit: leg.limit ?? 55, share: 0, miles: leg.miles, notes: [] });
  sound.mood(leg.mood ?? 'road');
  camera();

  let words = null;
  function radio(dt) {
    while (wait.length && wait[0].s <= me.s) { const r = wait.shift(); if (r.log) log(r.log); if (r.words && !quiet) air.push(r); }
    if (words) { words.left -= dt; if (words.left <= 0) { words = null; ui.radio(null); } } else if (air.length) { const r = air.shift(); words = { left: 1.6 + r.words.length * 0.052 }; if (r.who === 'patrol') log('limit'); ui.radio(r.who, r.words); }
  }

  /** What he types on the way (commands.js), or presses a button for. */
  function told(line) {
    const { verb, on, n } = parse(line), tell = (w) => ui.tell(w);
    if (verb === 'honk') honk();
    else if (verb === 'lights') { lit = on; truck.semi.lights({ park: on, low: on }); trip.lit = on ? 'yes' : 'no'; ui.night(leg.night, lit); sound.tick(); tell(on ? 'The headlights are on. There was a road here the whole time.' : 'The headlights are off. Bold.'); }
    else if (verb === 'wipers') { wipers = on; truck.semi.wipers(on ? 1 : 0); sound.tick(); tell(on ? (leg.weather ? 'The wipers are on. The problem has moved to the sides.' : 'The wipers are on. The windshield is dry. It is squeaking about it.') : 'The wipers are off.'); }
    else if (verb === 'jake') { if (!leg.ramps) tell('The engine brake is for hills. This is a road with self-esteem.'); else { jake = n ?? (jake + 1) % 4; sound.tick(); tell(jake ? `Engine brake: ${jake}. It sounds like a motorcycle being told the truth.` : 'Engine brake off.'); } }
    else if (verb === 'view') turn_();
    else if (verb === 'slow') { cruise = Math.max(8, cruise - 5 / MPH * 2); easing = 1.6; tell('You ease off. The people behind you begin a podcast about it.'); }
    else if (verb === 'faster') { cruise = Math.min(24.6, cruise + 5 / MPH * 2); tell('You press the pedal. A dentist feels it.'); }
    else if (verb === 'there') tell(`Not yet. ${Math.ceil(leg.miles * (1 - clamp((me.s - s0) / (road.length - s0), 0, 1)))} miles.`);
    else if (verb === 'eat') tell('You eat something from between the seats. It was a receipt.');
    else if (verb === 'sleep') tell('No. And please never type that again while driving.');
    else if (verb === 'radio') { quiet = !on; if (quiet) { words = null; ui.radio(null); } tell(on ? 'The radio is on.' : 'The radio is off. Now you can hear the truck. Turn it back on.'); }
    else if (verb === 'engine' && !on) tell('At this speed? It declines.');
    else if (verb === 'pivot') tell('You pivot. The trailer does not pivot. Please stop pivoting.');
    else if (verb === 'quit') tell('You cannot quit a truck that is moving. People have tried. It is called an exit interview.');
    else if (['fuel', 'load', 'deliver', 'shower', 'map', 'go', 'hint', 'list', 'log', 'open'].includes(verb)) tell('That will have to wait until you stop.');
    else tell('While driving: HONK, TURN ON HEADLIGHTS, TURN ON WIPERS, JAKE 2, VIEW, SLOW DOWN.');
  }
  const turn_ = () => { view = { chase: 'cab', cab: 'side', side: 'chase' }[view]; game.cam = view; turned = 0; };

  let started = false;
  const over = game.run({
    update(dt) {
      if (!started) return;
      clock += dt;
      const now = wheel(dt);
      traffic(dt); meet(dt);
      const s = truck.state;
      eye.heading += Math.atan2(Math.sin(s.heading - eye.heading), Math.cos(s.heading - eye.heading)) * (1 - Math.exp(-dt * 2.6));
      eye.y += (now.here.y - eye.y) * (1 - Math.exp(-dt * 6));
      turned = clamp(turned + game.look.turn, -2.6, 2.6);
      truck.pose(dt, view !== 'cab', words?.who === 'nicky' ? { speaking: true } : {});
      if (leg.weather) ui.weather({ kind: leg.weather, wipers }, dt);
      if (leg.night && !lit) { dark += dt; if (dark > 7) { dark = 0; change({ safety: -4 }); ui.toast('Headlights'); } }
      world.update(me.s, stage.camera);
      radio(dt);
      sound.engine(s.rpm, s.throttle, me.speed, leg.ramps ? jake : 0);
      const blind = leg.noZone ? cars.filter((c) => c.dir > 0 && inZone(c)).length : 0;
      const notes = [now.gap < 20 ? `gap ${now.gap.toFixed(1)} s` : 'gap: clear'];
      if (leg.ramps) notes.push(`engine brake ${jake}`);
      if (leg.noZone) notes.push(blind ? `${blind} you can't see` : 'no-zones clear');
      ui.dash({ mph: now.mph, limit: leg.limit ?? 55, share: clamp((me.s - s0) / (road.length - s0 - 30), 0, 1), miles: leg.miles, notes, heat: leg.ramps ? heat : null, gear: truck.semi.gearName });
      if (!done && caught && s.speed < 0.2) { done = true; setTimeout(() => game.finish(), 1700); }
      if (!done && me.s > road.length - 30) { done = true; game.finish(); }
    },
    press(key) {
      if (!started) return;
      if (key === 'act' || key === 'honk') honk();
      else if (key === 'view') turn_();
      else if (key === 'jake' && leg.ramps) { jake = (jake + 1) % 4; sound.tick(); }
    },
  });
  game.nudge = (to) => { const p = road.point(to * road.length, me.left); truck.semi.place(p[0], p[2], road.at(to * road.length).heading); truck.state.speed = 20; me.s = to * road.length; };
  ui.night(leg.night, lit);
  if (leg.weather) ui.weather({ kind: leg.weather, wipers }, 0);
  await begin(leg.title, [leg.how, ...(leg.night && !lit ? ['It is dark out. You will want to TURN ON HEADLIGHTS.'] : []), ui.touch ? 'Hold ◀ and ▶ to steer. Let go, and it keeps its lane.' : 'Arrow keys to steer, speed up and brake. Let go, and it keeps its lane. Space honks. Tab changes the view. You can type at it, too.']);
  ui.talkback(told, [['honk', 'honk'], ...(leg.night ? [['headlights', 'turn on headlights']] : []), ...(leg.weather ? [['wipers', 'turn on wipers']] : []), ...(leg.ramps ? [['jake', 'jake']] : []), ['view', 'view']]);
  if (bot && leg.night) told('turn on headlights');
  started = true;
  if (leg.noZone) log('nozone');
  await over;
  sound.engine(null);
  game.eye = null; game.nudge = null; stage.focus = null;
  if (zone) truck.semi.group.remove(zone);
  ui.dash(null); ui.radio(null); ui.talkback(null); ui.weather(null); ui.night(false);
  truck.semi.wipers(0);
  see(GFX, 230, 520);
  world.dispose();
  return tally;
}
