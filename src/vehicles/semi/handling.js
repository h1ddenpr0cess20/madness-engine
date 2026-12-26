/**
 * How a truck and its trailer go: pushed by a diesel through twelve gears, heavy to start and to stop, the trailer drawn (or backed) by its
 * kingpin about its own axles. Meters, seconds, radians.
 */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const toward = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));
const lerp = (a, b, t) => a + (b - a) * t;
const about = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** The gearbox's ratios, low to high, and the axles'. */
export const GEARS = Object.freeze([14.93, 11.64, 9.02, 7.04, 5.64, 4.4, 3.39, 2.65, 2.05, 1.6, 1.28, 1]);
export const DRIVE = Object.freeze({ axle: 2.41, idle: 600, shift: 1500, lug: 950, most: 2100, governed: 33.5, reverse: 4, lock: 0.72, brake: 5.2, handbrake: 3.4, drag: 6.1, roll: 0.0062 });
/** How far it can bend at the hitch before the trailer meets the cab. */
export const JACKKNIFE = 1.2;

/**
 * Puts driving on `semi`: `update(dt, { throttle, brake, steer, handbrake })`, throttle and brake 0 to 1 (the brake backs it up once it is
 * stopped), steer -1 (right) to 1 (left). `now()` says what it is like: { hp, mass (kg), reach (hitch to the trailer's axles, m; 0 with none) }.
 */
export function attachHandling(semi, { wheelbase, radius, hitch, pull, now }) {
  const s = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, throttle: 0, brake: 0, rpm: DRIVE.idle, gear: 0, bend: 0, pitch: 0, roll: 0, lean: 0, rolled: 0, trailerRolled: 0, time: 0, reversing: false, shifting: 0 };
  const ratio = (i) => GEARS[i] * DRIVE.axle, rpmAt = (v, i) => (Math.abs(v) / radius) * ratio(i) * (30 / Math.PI);
  /** The trailer's own heading. */
  const trail = { heading: 0 };
  function step(h, input) {
    const { hp, mass, reach } = now();
    s.throttle = toward(s.throttle, clamp(input.throttle ?? 0, 0, 1), 3.2, h);
    const pressed = clamp(input.brake ?? 0, 0, 1);
    s.reversing = s.speed < -0.05 || (pressed > 0 && s.speed <= 0.05 && !(input.throttle > 0) && !input.handbrake);
    s.brake = s.reversing ? (input.throttle > 0 ? 1 : 0) : toward(s.brake, pressed, 9, h);
    // Its power is what it has at any speed; its tires and the hand on it bound how hard it can pull away.
    const v = Math.abs(s.speed), force = s.shifting > 0 ? 0 : Math.min((hp * 745.7 * 0.86) / Math.max(v, 0.8), mass * 1.6, 95000);
    let a = 0;
    if (s.reversing) a = v < DRIVE.reverse * pressed ? -0.9 * pressed : 0;
    else if (v < DRIVE.governed) a = (force * s.throttle) / mass;
    if (s.reversing && input.throttle > 0) a = DRIVE.brake * 0.5;
    const drag = (DRIVE.drag * 0.6 * v * v) / mass + 9.81 * DRIVE.roll + (s.throttle < 0.05 ? 0.10 : 0) + (s.reversing ? 0 : DRIVE.brake * s.brake) + (input.handbrake ? DRIVE.handbrake : 0);
    const was = s.speed;
    s.speed += a * h;
    if (!(s.reversing && a < 0)) s.speed -= Math.sign(s.speed) * Math.min(Math.abs(s.speed), drag * h);
    // It changes up as the engine runs out, and down before it lugs.
    s.shifting = Math.max(0, s.shifting - h);
    if (s.reversing) s.gear = 0;
    else if (!s.shifting) {
      const up = lerp(1250, DRIVE.shift + 250, s.throttle);
      if (s.gear < GEARS.length - 1 && rpmAt(s.speed, s.gear) > up) { s.gear += rpmAt(s.speed, Math.min(s.gear + 2, GEARS.length - 1)) > 1050 && s.gear < GEARS.length - 2 ? 2 : 1; s.shifting = 0.28; } else if (s.gear > 0 && rpmAt(s.speed, s.gear) < DRIVE.lug) { s.gear--; }
    }
    s.rpm = toward(s.rpm, clamp(Math.max(rpmAt(s.speed, s.gear), DRIVE.idle + s.throttle * (s.shifting ? 0 : 300)), DRIVE.idle, DRIVE.most), 7, h);
    s.steer = toward(s.steer, clamp(input.steer ?? 0, -1, 1) * DRIVE.lock * (1 - 0.88 * clamp(v / 24, 0, 1) ** 0.7), 2.6, h);
    const turn = (s.speed / wheelbase) * Math.tan(s.steer), from = { x: s.x, z: s.z, heading: s.heading }, trailed = trail.heading, bent = s.bend;
    s.heading += turn * h;
    s.x += Math.sin(s.heading) * s.speed * h; s.z += Math.cos(s.heading) * s.speed * h;
    if (reach) {
      trail.heading += ((s.speed * Math.sin(bent) + turn * hitch * Math.cos(bent)) / reach) * h;
      s.bend = about(s.heading - trail.heading);
      // Bent as far as it goes: ahead, it is dragged round on its tires; backing, it stops there.
      if (Math.abs(s.bend) > JACKKNIFE && Math.abs(s.bend) > Math.abs(bent)) {
        if (s.speed > 0) { s.bend = Math.sign(s.bend) * JACKKNIFE; trail.heading = s.heading - s.bend; s.speed -= Math.min(s.speed, 0.8 * h); } else { Object.assign(s, from, { speed: 0, bend: bent }); trail.heading = trailed; }
      }
      s.trailerRolled += (s.speed * Math.cos(s.bend) * h) / radius;
    } else s.bend = 0;
    s.rolled += (s.speed * h) / radius;
    // The cab rides on air: back on its haunches as it pulls, down on its nose as it stops, out of a turn.
    const g = (s.speed - was) / h;
    s.pitch = toward(s.pitch, clamp(-g * 0.0016, -0.005, 0.006), 4, h);
    s.roll = toward(s.roll, clamp(turn * s.speed * 0.005, -0.012, 0.012), 3, h);
    s.lean = toward(s.lean, clamp(turn * s.speed * 0.007, -0.018, 0.018), 1.8, h);
  }
  function update(dt, input = {}) {
    let left = Math.min(Math.max(dt, 0), 0.1);
    s.time += left;
    while (left > 1e-6) { const h = Math.min(left, 1 / 60); left -= h; step(h, input); }
    const { group } = semi;
    group.position.x = s.x; group.position.z = s.z;
    group.rotation.y = s.heading;
    pull(s, dt);
    return s.speed;
  }
  Object.assign(semi, {
    state: s, update,
    /** Puts it at (x, z), pointed at `heading`, still, its trailer `bend` radians out of line. */
    place(x = 0, z = 0, heading = 0, bend = 0) {
      Object.assign(s, { x, z, heading, speed: 0, steer: 0, throttle: 0, brake: 0, rpm: DRIVE.idle, gear: 0, pitch: 0, roll: 0, lean: 0, bend, reversing: false, shifting: 0 });
      trail.heading = heading - bend;
      update(0);
      return semi;
    },
    /** Hitches it at `bend` radians out of line, as it stands. */
    align(bend = 0) { s.bend = bend; trail.heading = s.heading - bend; },
  });
  // (Getters, which Object.assign would read once and leave as they were.)
  return Object.defineProperties(semi, {
    mph: { enumerable: true, get: () => Math.abs(s.speed) * 2.23694 },
    /** The gear it is in, as its dash has it: 'R', 'N' or 'D1' to 'D12'. */
    gearName: { enumerable: true, get: () => (s.reversing ? 'R' : Math.abs(s.speed) < 0.05 && s.throttle < 0.05 ? 'N' : `D${s.gear + 1}`) },
  });
}
