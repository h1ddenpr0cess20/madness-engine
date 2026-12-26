/**
 * How a motorcycle goes: driven by its engine, held up by its speed, leaned over into its turns as far as they need, sitting down on its
 * forks under the brakes, and stood on its stand (or on its rider's foot) when it stops. Meters, seconds, radians.
 */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const toward = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));
const GRAVITY = 9.81;
/** How far over it goes, and how far to the left it is held with a foot down. */
export const LEAN = Object.freeze({ most: 0.6, foot: 0.08 });

/** The top speed (m/s) of a motorcycle of `info` (its data's INFO) with an engine of `cubes` cubic inches. */
export const topSpeed = (info, cubes) => 50 * Math.cbrt((cubes / 96) * (330 / info.weight) ** 0.5);

/** How high the ground is up a wheel at `axle` [x, y, z], leaned over `lean`: what the machine is to be raised for it to stand on its tire. */
export function riseOf({ at, profile }, lean) {
  const c = Math.cos(lean), s = Math.abs(Math.sin(lean));
  let low = Infinity;
  for (const [x, r] of profile) low = Math.min(low, (at[1] - r) * c - x * s);
  return -low;
}
/** How far over to the left the machine is on its stand. */
export function standing(info) {
  const [x, y] = info.stand.foot;
  let a = 0, b = 0.5;
  for (let i = 0; i < 30; i++) {
    const lean = (a + b) / 2, rise = (riseOf(info.front, lean) + riseOf(info.rear, lean)) / 2;
    if (y * Math.cos(lean) - x * Math.sin(lean) + rise > 0) a = lean; else b = lean;
  }
  return (a + b) / 2;
}

/**
 * Puts riding on `bike`: `update(dt, { throttle, brake, steer })` with throttle -1 (walked backward) to 1, brake 0 to 1 and steer -1 (right) to
 * 1 (left). `level(x, z)`, if given, is how high the ground is there. `blocked(x, z)`, if given, keeps it out of where that is true.
 */
export function attachHandling(bike, info, cubesOf) {
  const s = { x: 0, z: 0, heading: 0, speed: 0, turn: 0, lean: 0, steer: 0, throttle: 0, brake: 0, front: 0, rear: 0, stand: 1, foot: 0, rolled: 0, hit: 0, wheels: { front: 0, rear: 0 } };
  const parked = standing(info), base = info.wheelbase, [zf, zr] = [info.front.at[2], info.rear.at[2]], rake = Math.cos(info.steer.rake);
  function step(h, throttle, brake, steer, blocked) {
    const top = topSpeed(info, cubesOf()), ridden = Boolean(bike.rider), going = Math.abs(throttle) > 0.01 || Math.abs(s.speed) > 0.05;
    s.throttle = toward(s.throttle, clamp(throttle, -1, 1), 6, h);
    s.brake = toward(s.brake, clamp(brake, 0, 1), 10, h);
    // It pulls hardest from low down, and less as the wind builds up against it; walked, it only creeps back.
    const pull = s.throttle > 0 ? 6.4 * s.throttle * Math.cbrt(cubesOf() / 96) : 0, was = s.speed;
    if (s.throttle < -0.02 && s.speed < 0.3) s.speed = toward(s.speed, 0.9 * s.throttle, 3, h);
    else {
      const drag = 6.4 * Math.cbrt(cubesOf() / 96) * (s.speed / top) ** 2, roll = s.throttle > 0.02 ? 0 : 0.55 + 0.35 * clamp(s.speed / 8, 0, 1);
      s.speed += (pull - drag * Math.sign(s.speed)) * h;
      const slow = (roll + 8.2 * s.brake) * h;
      s.speed = Math.abs(s.speed) <= slow ? 0 : s.speed - Math.sign(s.speed) * slow;
    }
    // Slow, it goes round as tight as its bars turn; fast, as hard as it can be leaned.
    const v = Math.abs(s.speed), tight = Math.tan(info.steer.lock) / base, most = Math.min(v * tight, (GRAVITY * Math.tan(LEAN.most)) / Math.max(v, 0.1));
    s.steer = toward(s.steer, clamp(steer, -1, 1), 4.2, h);
    s.turn = toward(s.turn, s.steer * most * Math.sign(s.speed || 1), 5, h);
    s.heading += s.turn * h;
    const dx = Math.sin(s.heading) * s.speed * h, dz = Math.cos(s.heading) * s.speed * h, tip = Math.sign(s.speed || 1) * (info.length / 2);
    const nx = s.x + dx, nz = s.z + dz, sn = Math.sin(s.heading), cs = Math.cos(s.heading);
    s.hit = 0;
    if (blocked && (blocked(nx + sn * tip, nz + cs * tip) || blocked(nx, nz)) && !blocked(s.x, s.z)) { s.hit = v; s.speed *= -0.12; } else { s.x = nx; s.z = nz; }
    // Its rider's left foot, or its stand, takes it as it stops.
    s.foot = toward(s.foot, ridden && v < 0.9 && !(s.throttle > 0.12) ? 1 : 0, 5, h);
    s.stand = toward(s.stand, !ridden && !going ? 1 : 0, 7, h);
    if (s.foot < 1e-3) s.foot = 0;
    if (s.stand < 1e-3) s.stand = 0; else if (s.stand > 0.999) s.stand = 1;
    const lean = Math.atan((s.speed * s.turn) / GRAVITY);
    s.lean = toward(s.lean, lean * (1 - s.stand) + parked * s.stand + LEAN.foot * s.foot, s.stand > 0.99 ? 30 : 6, h);
    // The forks go down under the brakes, and the back under the throttle.
    const dive = clamp((was - s.speed) / h / 9, -0.6, 1), weight = ridden ? 0.22 : 0;
    s.front = toward(s.front, clamp(weight * 0.6 + Math.max(0, dive) * 0.72 * Math.sign(was || 1), 0, 1), 7, h);
    s.rear = toward(s.rear, clamp(weight + Math.max(0, -dive) * 0.9, 0, 1), 7, h);
    s.wheels.front += (s.speed * h) / Math.cos(s.steer * 0.1) / info.front.at[1];
    s.wheels.rear += (s.speed * h) / info.rear.at[1];
    s.rolled += s.speed * h;
  }
  function stand(level) {
    const { group, machine } = bike, rear = info.swingarm ? s.rear * info.swingarm.travel : 0, front = s.front * info.fork * rake;
    // Where each wheel stands on its tire, with its suspension as far down as it is.
    const yf = riseOf(info.front, s.lean) - front * Math.cos(s.lean), yr = riseOf(info.rear, s.lean) - rear * Math.cos(s.lean), pitch = Math.atan2(yr - yf, base);
    machine.position.set(0, yr + zr * Math.sin(pitch), 0);
    machine.rotation.order = 'XYZ';
    machine.rotation.set(pitch, 0, -s.lean);
    let y = 0, slope = 0;
    if (level) {
      const sn = Math.sin(s.heading), cs = Math.cos(s.heading), a = level(s.x + sn * zf, s.z + cs * zf), b = level(s.x + sn * zr, s.z + cs * zr);
      slope = -Math.atan2(a - b, base); y = b + ((a - b) * -zr) / base;
    }
    group.position.set(s.x, y, s.z);
    group.rotation.order = 'YXZ';
    group.rotation.set(slope, s.heading, 0);
    // The bars turned as the curve has them (and as far as they will go, at a stand).
    const v = Math.abs(s.speed), turned = v > 0.05 ? Math.atan((Math.abs(s.turn) / v) * base) * Math.sign(s.turn * (s.speed < 0 ? -1 : 1)) : 0, still = clamp(1 - v / 1.2, 0, 1);
    bike.work({ steer: clamp(turned * (1 - still) + (s.steer * 0.9 + 0.35 * s.stand * (Math.abs(s.steer) < 0.02 ? 1 : 0)) * info.steer.lock * still, -info.steer.lock, info.steer.lock), front: s.front, rear: s.rear, stand: s.stand, wheels: s.wheels, mph: Math.abs(s.speed) * 2.23694, brake: s.brake, throttle: s.throttle });
  }
  function update(dt, { throttle = 0, brake = 0, steer = 0, level = null, blocked = null } = {}) {
    for (let left = Math.min(Math.max(dt, 0), 0.1); left > 1e-6;) { const h = Math.min(left, 1 / 120); left -= h; step(h, throttle, brake, steer, blocked); }
    stand(level);
    return bike;
  }
  Object.assign(bike, {
    state: s, update,
    /** Puts it at (x, z), pointed at `heading`, still: on its stand, or held up by whoever is on it. */
    place(x, z, heading = 0) {
      const ridden = Boolean(bike.rider);
      Object.assign(s, { x, z, heading, speed: 0, turn: 0, steer: 0, throttle: 0, brake: 0, stand: ridden ? 0 : 1, foot: ridden ? 1 : 0, lean: ridden ? LEAN.foot : parked, front: ridden ? 0.132 : 0, rear: ridden ? 0.22 : 0, hit: 0 });
      stand(null);
      return bike;
    },
  });
  return Object.defineProperties(bike, {
    mph: { enumerable: true, get: () => Math.abs(s.speed) * 2.23694 },
    topSpeed: { enumerable: true, get: () => topSpeed(info, cubesOf()) },
  });
}
