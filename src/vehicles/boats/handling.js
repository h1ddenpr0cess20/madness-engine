/**
 * How a boat goes: pushed by its motors (or paddles) against the water, up on plane when it is fast enough, leaning into
 * its turns and sliding wide in them, coasting down when the throttle is let go. Meters, seconds, radians.
 */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const toward = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));

/** The top speed (m/s) of a boat of `info` (its data's INFO) with `hp` horsepower and `count` motors. */
export function topSpeed(info, hp, count = 1) {
  if (!info.maxHp) return info.speed;
  return info.speed * Math.min(1.25, Math.sqrt((hp * count) / info.maxHp));
}

/**
 * Puts driving on `boat`: `update(dt, { throttle, steer, brake })` with throttle −1 to 1 and steer −1 (starboard) to 1 (port).
 * `level(x, z)`, if given, is how high the water is there. `blocked(x, z)`, if given, keeps it out of where that is true.
 */
export function attachHandling(boat, info, motorOf) {
  const s = { x: 0, z: 0, heading: 0, speed: 0, slide: 0, turn: 0, throttle: 0, steer: 0, pitch: 0, roll: 0, rise: 0, plane: 0, time: 0 };
  const bow = info.length * 0.42, side = info.beam * 0.4;
  function update(dt, { throttle = 0, steer = 0, level = null, blocked = null } = {}) {
    let left = Math.min(dt, 0.1);
    const { hp, count } = motorOf(), top = topSpeed(info, hp, count), paddled = !info.maxHp;
    s.time += left;
    while (left > 1e-6) {
      const h = Math.min(left, 1 / 60);
      left -= h;
      s.throttle = toward(s.throttle, clamp(throttle, -0.35, 1), throttle > s.throttle ? 2.4 : 4, h);
      s.steer = toward(s.steer, clamp(steer, -1, 1), 5, h);
      // Paddled, it is pushed in strokes.
      const stroke = paddled ? 0.65 + 0.7 * Math.max(0, Math.sin(s.time * 4.4)) : 1;
      const want = s.throttle * top * stroke, k = paddled ? 0.9 : want > s.speed ? (0.42 + 0.30 * s.plane) : 0.55 + 0.35 * (1 - s.plane);
      s.speed = toward(s.speed, want, k, h);
      s.plane = info.planes ? clamp((Math.abs(s.speed) - 4.2) / 4.5, 0, 1) : 0;
      // It answers its helm by the water going past it, and by the motor's push at a crawl.
      const way = clamp(Math.abs(s.speed) / 3.2, 0, 1), push = paddled ? 0.5 * Math.abs(s.steer) : 0.35 * Math.abs(s.throttle);
      const rate = (paddled ? 0.75 : 0.95 - 0.38 * s.plane) * Math.max(way, push) * (s.speed < -0.2 ? -1 : 1);
      s.turn = toward(s.turn, s.steer * rate, 2.6, h);
      s.heading += s.turn * h;
      // Turning at speed it slides out across the turn.
      s.slide = toward(s.slide, -s.turn * s.speed * 0.17, 2.2, h);
      s.speed -= Math.abs(s.turn) * s.speed * 0.16 * h;
      const sn = Math.sin(s.heading), cs = Math.cos(s.heading), nx = s.x + (sn * s.speed + cs * s.slide) * h, nz = s.z + (cs * s.speed - sn * s.slide) * h;
      const tip = Math.sign(s.speed || 1) * info.length * 0.46;
      if (blocked && (blocked(nx + sn * tip, nz + cs * tip) || blocked(nx, nz)) && !blocked(s.x, s.z)) { s.speed *= -0.22; s.slide *= -0.3; s.hit = Math.abs(s.speed); }
      else { s.x = nx; s.z = nz; }
      // Climbing onto plane the bow comes up, and settles once it is there.
      const hump = info.planes ? Math.max(0, 1 - Math.abs(s.speed - 4.4) / 3.6) * clamp(s.throttle * 1.6, 0, 1) : 0;
      s.pitch = toward(s.pitch, -(0.115 * hump + 0.030 * s.plane) + (s.throttle < 0.1 ? 0.018 * s.plane : 0), 2.4, h);
      s.roll = toward(s.roll, clamp(-s.turn * Math.abs(s.speed) * 0.024, -0.36, 0.36), 3.2, h);
      s.rise = toward(s.rise, info.planes ? 0.13 * s.plane + 0.02 * hump : 0.01, 2, h);
    }
    // Riding the water: its height under the bow, the stern and each side.
    let y = 0, pitch = 0, roll = 0;
    if (level) {
      const sn = Math.sin(s.heading), cs = Math.cos(s.heading), at = (f, p) => level(s.x + sn * f + cs * p, s.z + cs * f - sn * p);
      const a = at(bow, 0), b = at(-bow, 0), l = at(0, side), r = at(0, -side);
      y = (a + b + l + r) / 4;
      pitch = -Math.atan2(a - b, 2 * bow); roll = Math.atan2(l - r, 2 * side);
    }
    const { group } = boat;
    group.position.set(s.x, y + s.rise, s.z);
    group.rotation.order = 'YXZ';
    group.rotation.set(s.pitch + pitch, s.heading, s.roll + roll);
    boat.steerTo(s.steer, s.throttle, dt);
  }
  Object.assign(boat, {
    state: s, update,
    /** Puts it at (x, z), pointed at `heading`, still. */
    place(x, z, heading = 0) { Object.assign(s, { x, z, heading, speed: 0, slide: 0, turn: 0, throttle: 0, steer: 0, pitch: 0, roll: 0, rise: 0 }); update(0); return boat; },
  });
  // (Getters, which Object.assign would read once and leave as they were.)
  return Object.defineProperties(boat, {
    mph: { enumerable: true, get: () => Math.abs(s.speed) * 2.23694 },
    topSpeed: { enumerable: true, get() { const { hp, count } = motorOf(); return topSpeed(info, hp, count); } },
  });
}
