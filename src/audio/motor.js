/**
 * An engine that runs: not a loop played faster, but every firing of every cylinder, worked out as it is heard, on the audio thread. Each one is a push of gas down
 * a pipe, which rings back off the open end of it; what is heard is the pipe, the air going in, and the valves.
 *
 *     const motor = createMotor(audio, { ...MOTORS.v8, out: place.input });
 *     // every frame:
 *     motor.set({ rpm: 900 + 5200 * throttle, load: throttle });
 *     motor.stop();
 */

/**
 * How each is built: `fire` where in its two turns each cylinder goes off, 0 to 1 (that is the whole of a V-twin's limp, or a V8's burble); `pipe` meters of exhaust;
 * `bark` how open the pipe is; `rough` how unlike each other the firings are; `valves` and `intake` how much of each is heard.
 */
export const MOTORS = Object.freeze({
  single: { fire: [0], pipe: 0.9, bark: 0.75, rough: 0.16, valves: 0.22, intake: 0.35 },
  vtwin: { fire: [0, 0.4375], pipe: 1.5, bark: 0.9, rough: 0.14, valves: 0.16, intake: 0.3 },
  four: { fire: [0, 0.25, 0.5, 0.75], pipe: 2.6, bark: 0.45, rough: 0.07, valves: 0.14, intake: 0.4 },
  six: { fire: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6], pipe: 2.4, bark: 0.5, rough: 0.05, valves: 0.12, intake: 0.4 },
  v8: { fire: [0, 0.115, 0.26, 0.375, 0.5, 0.64, 0.74, 0.885], pipe: 2.9, bark: 0.8, rough: 0.08, valves: 0.09, intake: 0.35 },
  diesel: { fire: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6], pipe: 3.6, bark: 0.4, rough: 0.10, valves: 0.55, intake: 0.5 },
});

/** The engine itself: `run(out, rpm, load)` fills `out` with what comes next. It uses nothing outside itself, since it is sent as it is to the audio thread. */
export function motorCore(rate, { fire = [0], pipe = 2, bark = 0.6, rough = 0.08, valves = 0.15, intake = 0.35, seed = 1 } = {}) {
  let s = (seed * 2654435761) >>> 0 || 1; const say = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; };
  const line = new Float32Array(Math.ceil((rate * pipe * 2) / 480) + 4), long = Math.max(2, (rate * pipe * 2) / 520), pushes = fire.map(() => ({ age: 1e9, a: 0 })), next = fire.map((f) => f);
  let turn = 0, at = 0, back = 0, low = 0, smooth = 0, breath = 0, breath2 = 0, click = 0, tick = 0, dc = 0, speed = 0, pull = 0, warm = 0;
  return {
    run(out, rpm, load) {
      for (let i = 0; i < out.length; i++) {
        // (It has a flywheel: it goes where it is sent, and not at once.)
        speed += (rpm - speed) * (1.2 / (rate * 0.05)); pull += (load - pull) * (1 / (rate * 0.03)); warm = Math.min(1, warm + 1 / (rate * 0.06));
        const step = speed / 120 / rate, was = turn; turn += step; let push = 0, wrapped = false; if (turn >= 1) { turn -= 1; wrapped = true; }
        for (let c = 0; c < next.length; c++) {
          const f = next[c], p = pushes[c]; if (wrapped ? f >= was || f < turn : f >= was && f < turn) { p.age = 0; p.a = (0.35 + 0.65 * pull) * (1 + rough * say() * 2 + (pull < 0.12 ? rough * 2 * say() : 0)); click = 0.6 + 0.4 * say(); }
          const t = p.age / rate; if (t < 0.03) { const wide = 0.0011 + 0.0016 * (1 - pull); push += p.a * (t / wide) * Math.exp(1 - t / wide) - p.a * 0.35 * (t / (wide * 3)) * Math.exp(1 - t / (wide * 3)); } p.age++;
        }
        // Down the pipe and back, upside down, and a little duller each time.
        const whole = Math.floor(long), k = long - whole, n = line.length, a = line[(at - whole + n) % n], b = line[(at - whole - 1 + n) % n], heard = a + (b - a) * k;
        back += (heard - back) * (0.25 + 0.45 * bark); const x = push + say() * 0.05 * push - back * (0.55 + 0.25 * bark); line[at] = x; at = (at + 1) % n;
        low += (x - low) * (0.10 + 0.5 * bark * (0.35 + 0.65 * pull));
        // The air it draws, in gulps; and the valves, which are only ticks.
        const gulp = 0.5 + 0.5 * Math.sin(6.283185307 * turn * next.length); breath += (say() * gulp * pull - breath) * 0.22; breath2 += (breath - breath2) * 0.03; click *= 1 - 1 / (rate * 0.0009); tick += (say() * click - tick) * 0.6;
        const all = low * 0.8 + (breath - breath2) * intake * 0.9 + (say() * click * 0.5 + tick * 0.5) * valves * 0.35; dc += (all - dc) * 0.002; smooth = Math.tanh((all - dc) * (1.1 + 0.9 * pull));
        out[i] = smooth * warm;
      }
      return out;
    },
  };
}

const WORKLET = () => `const motorCore = ${motorCore.toString()};
registerProcessor('madness-motor', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'rpm', defaultValue: 800, minValue: 0, maxValue: 24000, automationRate: 'k-rate' }, { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor(o) { super(); this.core = motorCore(sampleRate, o.processorOptions); this.on = true; this.port.onmessage = () => { this.on = false; }; }
  process(_, outs, p) { this.core.run(outs[0][0], p.rpm[0], p.load[0]); return this.on; }
});`;
const loaded = new WeakMap();
/** Makes the audio thread ready for motors; once for each context. */
export function loadMotors(ctx) {
  if (!loaded.has(ctx)) {
    const url = URL.createObjectURL(new Blob([WORKLET()], { type: 'text/javascript' }));
    loaded.set(ctx, ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)));
  }
  return loaded.get(ctx);
}

/**
 * A motor for a game's `audio`, on its sound effects' bus or into `out`. It starts silent and is turned up by the first `set`. `set` takes { rpm, load (0 to 1),
 * gain, doppler }. Null before `audio.wake()`. `ready` is a promise of whether it runs: it can't where there is no AudioWorklet (a page that isn't secure).
 */
export function createMotor(audio, { out = audio.sfx, gain = 0.5, ...build } = {}) {
  const { ctx } = audio; if (!ctx) return null;
  const loud = ctx.createGain(); loud.gain.value = 0; loud.connect(out);
  const now = { rpm: 800, load: 0, gain, doppler: 1 }; let node = null, stopped = false;
  const send = (smooth) => { const t = ctx.currentTime; loud.gain.setTargetAtTime(now.gain, t, 0.05); node?.parameters.get('rpm').setTargetAtTime(now.rpm * now.doppler, t, smooth); node?.parameters.get('load').setTargetAtTime(now.load, t, smooth); };
  const ready = !ctx.audioWorklet ? Promise.resolve(false) : loadMotors(ctx).then(() => {
    if (stopped) return false; node = new AudioWorkletNode(ctx, 'madness-motor', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: build });
    node.parameters.get('rpm').value = now.rpm; node.connect(loud); send(0.02); return true;
  }, () => false);
  return {
    ready,
    set({ rpm = now.rpm, load = now.load, gain: g = now.gain, doppler = now.doppler, smooth = 0.03 } = {}) { const ok = (v, or) => (Number.isFinite(v) ? v : or); now.rpm = Math.max(0, ok(rpm, now.rpm)); now.load = Math.max(0, Math.min(1, ok(load, now.load))); now.gain = Math.max(0, ok(g, now.gain)); now.doppler = ok(doppler, 1); send(smooth); },
    stop() { if (stopped) return; stopped = true; loud.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => { node?.port.postMessage('stop'); node?.disconnect(); loud.disconnect(); }, 250); },
  };
}
