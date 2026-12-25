"""The showdown's music and sound, made from nothing but numbers: `python scripts/showdown/score.py <folder>/film.json out.wav`.

Two beats a second, so every cut is on one. The captain has a rising fifth, Sam a tritone that never resolves until the end.
What lands is heard when the film says it lands (`hits`, from examples/showdown/src/script.js).
"""
import json
import sys
import wave

import numpy as np

film = json.load(open(sys.argv[1]))
SR, LENGTH = 44100, film['length']
N = int(SR * (LENGTH + 0.5))
rng = np.random.default_rng(3)
buses = {name: np.zeros((N, 2)) for name in ('dry', 'room', 'drums', 'fx')}
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
time = lambda d: np.arange(int(SR * d)) / SR


def put(bus, at, sound, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N or i < 0:
        return
    sound = sound[:N - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    if sound.ndim == 1:
        sound = np.stack([sound * l, sound * r], 1) * 1.414
    buses[bus][i:i + len(sound)] += sound * gain


def band(x, lo=0.0, hi=20000.0, slope=2):
    """Cut below `lo` and above `hi`, in hertz."""
    f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-6
    k = 1 / np.sqrt(1 + (f / hi) ** (2 * slope))
    if lo:
        k = k / np.sqrt(1 + (lo / f) ** (2 * slope))
    return np.fft.irfft(np.fft.rfft(x, axis=0) * (k if x.ndim == 1 else k[:, None]), len(x), axis=0)


def env(d, attack=0.01, release=0.1, hold=1.0, fall=0.0):
    t = time(d)
    return np.clip(t / attack, 0, 1) * np.clip((d - t) / release, 0, 1) * (hold + (1 - hold) * np.exp(-t * fall))


def sweep(d, lo, hi, shape=1.0):
    """Noise whose pitch travels from `lo` to `hi`: blocks of it, each filtered to where it has got to, overlapped."""
    n, size = int(SR * d), 2048
    out, x, win = np.zeros(n + size), rng.normal(0, 1, n + size), np.hanning(size)
    f = np.fft.rfftfreq(size, 1 / SR) + 1
    for i in range(0, n, size // 4):
        c = lo * (hi / lo) ** ((i / n) ** shape)
        out[i:i + size] += np.fft.irfft(np.fft.rfft(x[i:i + size] * win) * np.exp(-(np.log(f / c) / 0.45) ** 2), size) * win
    return out[:n] / 1.5


def saws(note, d, voices=7, spread=0.12, bright=2500.0):
    """A choir of saws a hair apart, each side its own."""
    t, out = time(d), np.zeros((int(SR * d), 2))
    for v in range(voices):
        f = hz(note + spread * (v / max(1, voices - 1) * 2 - 1))
        p = (t * f + rng.random()) % 1
        out[:, v % 2] += 2 * p - 1
        out[:, 1 - v % 2] += 0.4 * (2 * p - 1)
    return band(out / voices, 30, bright)


def brass(at, note, d, gain=0.3, bright=1900.0):
    s = saws(note, d + 0.15, 7, 0.1, bright) + 0.6 * saws(note - 12, d + 0.15, 5, 0.07, bright * 0.7)
    e = env(d + 0.15, 0.045, 0.16, 0.75, 5)
    put('room', at, s * e[:, None], gain)


def strings(at, note, d, gain=0.2, attack=0.35, bright=3200.0):
    put('room', at, saws(note, d + 0.5, 9, 0.16, bright) * env(d + 0.5, attack, 0.5)[:, None], gain)


def pluck(at, note, gain=0.22, pan=0.0, d=0.17, bright=2600.0):
    """A bow bounced on the string."""
    put('room', at, (saws(note, d, 5, 0.1, bright).mean(1)) * env(d, 0.006, 0.05, 0.25, 22), gain, pan)


def bass(at, note, d, gain=0.4):
    t = time(d)
    x = np.sin(2 * np.pi * hz(note) * t) + 0.5 * np.tanh(3 * saws(note, d, 3, 0.05, 500).mean(1))
    put('dry', at, x * env(d, 0.008, 0.06, 0.6, 6), gain)


def drum(at, gain=0.8, low=52, d=0.7, pan=0.0):
    """A big skin."""
    t = time(d)
    x = np.sin(2 * np.pi * (low * t + 26 * (1 - np.exp(-t * 26)) / 26 * 3)) * np.exp(-t * 6.5) + 0.35 * band(rng.normal(0, 1, len(t)), 90, 900) * np.exp(-t * 38)
    put('drums', at, np.tanh(1.7 * x), gain, pan)


def snare(at, gain=0.4):
    t = time(0.32)
    put('drums', at, (band(rng.normal(0, 1, len(t)), 700, 8500) * np.exp(-t * 17) + 0.5 * np.sin(2 * np.pi * 185 * t) * np.exp(-t * 28)), gain)


def tick(at, gain=0.09, pan=0.0):
    t = time(0.05)
    put('drums', at, band(rng.normal(0, 1, len(t)), 6500) * np.exp(-t * 95), gain, pan)


def boom(at, force=1.0, long=2.6):
    """Everything at once, and the floor going out."""
    t = time(long)
    sub = np.sin(2 * np.pi * (29 * t + 75 * (1 - np.exp(-t * 7)) / 7)) * np.exp(-t * 1.9)
    crack = band(rng.normal(0, 1, len(t)), 60, 3200) * np.exp(-t * 11)
    rumble = band(rng.normal(0, 1, len(t)), 25, 170) * np.exp(-t * 1.7) * 1.8
    put('fx', at, np.tanh(1.5 * (sub + 0.6 * crack + rumble)), 0.95 * force)
    put('room', at, crack, 0.32 * force)


def blow(at, force=1.0):
    """A fist: a smack with a body behind it."""
    t = time(0.45)
    x = band(rng.normal(0, 1, len(t)), 250, 5200) * np.exp(-t * 42) * 1.3 + np.sin(2 * np.pi * (62 * t + 100 * (1 - np.exp(-t * 32)) / 32)) * np.exp(-t * 11)
    put('fx', at, np.tanh(2 * x), 0.9 * force)
    put('room', at, x, 0.25 * force)


def smash(at, force=1.0, pan=0.0):
    """A stick of memory coming apart: glass and tin."""
    t, x = time(0.9), 0
    for k in range(15):
        f = 1400 * (1 + rng.random() * 4.2)
        x = x + np.sin(2 * np.pi * f * t + rng.random() * 6) * np.exp(-t * (7 + 22 * rng.random())) * rng.random()
    x = x / 5 + band(rng.normal(0, 1, len(t)), 1800, 11000) * np.exp(-t * 26)
    put('fx', at, x, 0.42 * force, pan)
    put('room', at, x, 0.14 * force, pan)


def whoosh(at, d, lo, hi, gain=0.4, start=-0.8, stop=0.8, peak=0.55):
    x, u = sweep(d, lo, hi), np.linspace(0, 1, int(SR * d))
    x = x * np.where(u < peak, (u / peak) ** 2, ((1 - u) / (1 - peak)) ** 1.4)
    pan = (start + (stop - start) * u + 1) * np.pi / 4
    put('fx', at, np.stack([x * np.cos(pan), x * np.sin(pan)], 1), gain * 1.4)


def zap(at, d=0.3, gain=0.2, low=70.0, pan=0.0):
    """Current looking for a way out."""
    t = time(d)
    gate = np.repeat(rng.random(int(d * 60) + 1) > 0.35, SR // 60 + 1)[:len(t)]
    put('fx', at, band(np.tanh(6 * np.sin(2 * np.pi * low * t + 5 * np.sin(2 * np.pi * low * 3.02 * t))) * gate + 0.4 * rng.normal(0, 1, len(t)) * gate, 500, 7000) * env(d, 0.004, 0.08), gain, pan)


def down(at, gain=0.3, pan=0.0):
    """A district losing its power."""
    t = time(0.8)
    put('fx', at, band(np.tanh(2 * np.sin(2 * np.pi * (35 * t + 330 * (1 - np.exp(-t * 5)) / 5))), 0, 900) * np.exp(-t * 3.4), gain, pan)
    put('fx', at, band(rng.normal(0, 1, 2600), 900, 5000) * np.exp(-np.arange(2600) / 380), gain * 0.7, pan)


def riser(at, d, gain=0.35, top=5200):
    u = np.linspace(0, 1, int(SR * d))
    put('fx', at, sweep(d, 180, top) * u ** 2.2, gain)
    t = time(d)
    put('room', at, np.sin(2 * np.pi * np.cumsum(110 * 2 ** (2 * u)) / SR) * u ** 3, gain * 0.35)


D = 38  # D2.
beat = lambda a, b, step=0.5: np.arange(a, b - 1e-6, step)


def run(a, b, notes, step=0.125, gain=0.17, grow=1.0, bright=2600.0):
    """The strings' engine: `notes` over and over, leaning on the beat."""
    for i, t in enumerate(beat(a, b, step)):
        k = (t - a) / (b - a)
        pluck(t, notes[i % len(notes)], gain * (1 + (grow - 1) * k) * (1.35 if i % 4 == 0 else 1), 0.35 * (-1) ** i, bright=bright)


def kit(a, b, gain=1.0):
    for i, t in enumerate(beat(a, b, 0.25)):
        k = i % 8
        if k in (0, 3, 6):
            drum(t, 0.62 * gain, 50)
        if k in (2, 6):
            snare(t, 0.3 * gain)
        drum(t + 0.125, 0.13 * gain, 88, 0.25, 0.5 * (-1) ** i)
        tick(t, 0.07 * gain, 0.4)
        tick(t + 0.125, 0.1 * gain, -0.4)


HERO = [(0, 0, 1), (1, 7, 1), (2, 12, 0.75), (2.75, 10, 0.25), (3, 9, 1), (4, 5, 1), (5, 7, 1.9)]  # Beats, steps up from D, beats long.
SAM = [(0, 0, 0.45), (0.5, 6, 0.95), (1.5, 5, 0.45), (2, 6, 1.4)]


def theme(at, tune, root=50, gain=0.26, beats=0.5, **more):
    for b, up, d in tune:
        brass(at + b * beats, root + up, d * beats * 0.95, gain, **more)


# 0: the lights go out, a ring at a time.
strings(0, D - 12, 5, 0.34, 0.8, 420); strings(0.4, D, 4.7, 0.2, 1.5, 700); strings(2, D + 6, 3, 0.09, 1.5, 1500)
for r in range(6):
    down(3.5 - r * 0.42, 0.2 + 0.05 * (6 - r), 0.7 * (-1) ** r)
for t in beat(0, 5, 1):
    drum(t, 0.3, 44)
whoosh(3.0, 1.9, 300, 2400, 0.34, 0.9, 0)
# 5: the heist.
run(5, 9, [D + 12, D + 12, D + 24, D + 12, D + 18, D + 12, D + 17, D + 15], 0.125, 0.09, 2.0); riser(5, 4, 0.2)
for t in beat(5, 9):
    drum(t, 0.4, 48); bass(t, D - 12, 0.4, 0.3)
for i in range(22):
    zap(5.5 + i * 0.12 + 0.05 * rng.random(), 0.1 + 0.15 * rng.random(), 0.045 + 0.03 * rng.random(), 55 + 60 * rng.random(), rng.random() * 1.6 - 0.8); whoosh(5.6 + i * 0.13, 0.45, 700, 3000, 0.06, rng.random() * 2 - 1, 0)
for t in (7.45, 7.6, 7.9, 8.25):
    down(t, 0.14)
# 9: his line.
theme(9, SAM, 38, 0.3); strings(9, D - 12, 2.5, 0.3, 0.05, 500); strings(9, D + 18, 2.5, 0.07, 0.6, 2400)
# 11.5: he comes down.
riser(11.5, 0.8, 0.4); whoosh(11.5, 0.82, 3500, 250, 0.55, 0.4, 0, 0.93)
strings(12.5, D + 12, 4, 0.12, 0.8, 1500); strings(12.5, D + 19, 4, 0.1, 0.8, 1900)
# 14: the captain's fifth, quietly.
theme(14, HERO[:3], 50, 0.22, bright=1300); strings(14, D, 2.5, 0.22, 0.2, 700)
# 16.5: the volley, and through it.
run(16.5, 22, [D + 12, D + 12, D + 15, D + 12, D + 19, D + 12, D + 18, D + 15], 0.125, 0.16, 1.5); kit(17, 22, 0.8); riser(19.5, 2.5, 0.22)
for t in beat(16.5, 22, 0.25):
    bass(t, D - 12 if t < 19 else D - 12 + (0, 0, 3, 5)[int((t - 19) * 4) % 4], 0.2, 0.32)
for i in range(30):
    whoosh(17.2 + i * 0.145, 0.32, 900, 3800, 0.11, rng.random() * 2 - 1, rng.random() * 2 - 1)
theme(19, [(0, 0, 1), (1, 7, 1), (2, 8, 1), (3, 10, 1), (4, 12, 1.9)], 50, 0.26)
# 22: the blow, and the world stops for it.
whoosh(22.1, 0.46, 250, 2600, 0.5, -0.6, 0.2, 0.92)
strings(22.6, D + 24, 1.6, 0.08, 0.3, 2600); strings(22.6, D - 12, 1.8, 0.35, 0.02, 380); whoosh(23.4, 1.1, 500, 3000, 0.4, 0, 0.8, 0.4)
# 24.5: the chase.
CHORDS = [(24.5, 0), (26.5, -4), (28.5, 3), (30.5, -2)]
for at, up in CHORDS:
    b = min(at + 2, 32)
    run(at, b, [D + 12 + up, D + 12 + up, D + 24 + up, D + 12 + up, D + 19 + up, D + 12 + up, D + 24 + up, D + 19 + up], 0.125, 0.2)
    for t in beat(at, b, 0.25):
        bass(t, D - 12 + up + (12 if int(t * 4) % 4 == 3 else 0), 0.2, 0.36)
    strings(at, D + 12 + up, b - at, 0.1, 0.1); strings(at, D + 19 + up, b - at, 0.09, 0.1)
kit(24.5, 32, 1.0); theme(24.5, HERO, 50, 0.3); theme(28.5, [(b, u + 3, d) for b, u, d in HERO], 50, 0.3)
whoosh(24.5, 1.4, 400, 1800, 0.3); whoosh(27.75, 1.1, 260, 2600, 0.75, -1, 1, 0.48); whoosh(27.95, 1.1, 340, 3000, 0.55, -1, 1, 0.48); whoosh(29.5, 1.6, 500, 1500, 0.3, 0.6, -0.6)
for i in range(9):
    whoosh(25.1 + i * 0.78, 0.36, 3400, 900, 0.16, 0.6 * (-1) ** i, 0); smash(25.6 + i * 0.78, 0.3, 0.7 * (-1) ** i)
# 32: fists.
for a, b in ((32, 32.95), (33.25, 34), (34.3, 35.35)):
    run(a, b, [D + 12, D + 13, D + 12, D + 18], 0.125, 0.17, 1.3)
for t in beat(32, 36.5):
    drum(t, 0.5, 46); bass(t, D - 12, 0.35, 0.34)
for t in (32.78, 33.83, 35.17):
    whoosh(t, 0.26, 400, 2400, 0.34, -0.4, 0.3, 0.88)
theme(35.5, SAM[:2], 38, 0.24)
# 36.5: what he made of it.
run(36.5, 39, [D + 12, D + 18, D + 13, D + 18], 0.125, 0.1, 2.6); riser(36.6, 2.55, 0.5, 6500); strings(36.5, D - 12, 2.6, 0.32, 0.4, 500)
for i, t in enumerate(np.cumsum(np.linspace(0.3, 0.05, 17)) + 36.5):
    zap(t, 0.12, 0.05 + 0.007 * i, 60 + 5 * i, 0.5 * (-1) ** i)
t = time(1.95)
roar = np.tanh(3 * (np.sin(2 * np.pi * 55 * t + 4 * np.sin(2 * np.pi * 82.7 * t)) + 0.7 * np.sin(2 * np.pi * 110.7 * t) + 0.8 * rng.normal(0, 1, len(t))))
put('fx', 39.2, band(roar, 40, 2600) * env(1.95, 0.01, 0.5), 0.42); strings(39.2, D + 13, 1.8, 0.16, 0.02, 3800); strings(39.2, D + 18, 1.8, 0.16, 0.02, 3800)
# 41: the fall.
strings(41, D + 24, 4.1, 0.14, 0.7, 2200); strings(41, D + 27, 2, 0.12, 0.7, 2200); strings(43, D + 25, 2.1, 0.12, 0.4, 2200); strings(41, D + 8, 2, 0.16, 0.5, 900); strings(43, D + 6, 2.1, 0.16, 0.4, 900)
t = time(4.2)
put('fx', 41, band(rng.normal(0, 1, (len(t), 2)), 180, 1300) * (0.25 + 0.75 * (t / 4.2)[:, None] ** 2) * env(4.2, 0.3, 0.03)[:, None], 0.36)
for t in (41, 41.25, 42, 42.25, 43, 43.25, 44, 44.25):
    drum(t, 0.42, 40, 0.4)
# 45: he does not hit the ground.
strings(45.4, D, 1.6, 0.22, 0.5, 700); theme(45.5, [(0, 0, 1), (1, 7, 1.9)], 50, 0.2, bright=1400); riser(45.6, 1.5, 0.3)
# 47: up.
run(47, 51, [D + 12, D + 19, D + 24, D + 19], 0.125, 0.2, 1.7, 3400); kit(47, 50.5, 1.1); theme(47, [(0, 0, 1), (1, 7, 1), (2, 12, 1), (3, 14, 1), (4, 15, 1), (5, 17, 1), (6, 19, 1.8)], 50, 0.32)
for t in beat(47, 51, 0.25):
    bass(t, D - 12 + (0, 0, 3, 3, 5, 5, 8, 10)[int((t - 47) * 2) % 8], 0.2, 0.36)
whoosh(47.1, 1.5, 250, 2600, 0.6, 0, 0, 0.3); whoosh(48.5, 1.6, 2600, 500, 0.5, 0.5, -0.5); riser(49.5, 2.18, 0.55, 7000)
for i, t in enumerate(beat(50.5, 51, 0.0625)):
    drum(t, 0.3 + 0.05 * i, 60, 0.2)
whoosh(51.1, 0.62, 200, 4200, 0.6, 0, 0, 0.96)
# 51.7: and there the two of them are.
boom(51.7, 1.15, 4.5); strings(51.7, D + 24, 1.9, 0.12, 0.02, 4200); strings(51.7, D + 31, 1.9, 0.1, 0.02, 4200); strings(51.7, D - 12, 1.9, 0.4, 0.02, 420)
for i in range(16):
    zap(51.8 + i * 0.11, 0.14, 0.07, 50 + 50 * rng.random(), rng.random() * 1.6 - 0.8)
# 53.5: the lights come back, and it is in the major.
boom(53.5, 0.7, 3)
for at, notes, d in ((53.5, (0, 7, 12, 16, 19), 1.5), (55, (5, 12, 17, 21), 1), (56, (0, 7, 12, 16), 2)):
    for up in notes:
        strings(at, D + up, d, 0.15 if at < 56 else 0.09, 0.04 if at < 56 else 0.2, 3000 if at < 56 else 1700)
theme(53.5, [(0, 0, 1), (1, 7, 1), (2, 12, 0.95), (3, 14, 0.95), (4, 16, 1.6)], 62, 0.24); kit(53.5, 55.5, 0.7)
for r in range(6):
    at = 53.5 + max(0.12, 1.75 * r * 92 / 420)
    t = time(0.7)
    put('fx', at, np.sin(2 * np.pi * np.cumsum(120 + 500 * np.minimum(1, t * 6)) / SR) * np.exp(-t * 6), 0.09, 0.6 * (-1) ** r)
for i in range(16):
    smash(53.9 + i * 0.13 + 0.08 * rng.random(), 0.07, rng.random() * 1.8 - 0.9)
# 56: one of them, caught.
t = time(0.25)
put('fx', 56.62, band(rng.normal(0, 1, len(t)), 300, 2500) * np.exp(-t * 40) + 0.4 * np.sin(2 * np.pi * 1318 * t) * np.exp(-t * 16), 0.5); theme(57, [(0, 7, 0.9), (1, 12, 1)], 50, 0.14, bright=1200)
# 58: the one he kept.
drum(58, 0.7, 42, 1.2); theme(58, SAM, 38, 0.32); strings(58, D - 12, 1.9, 0.34, 0.03, 480); strings(58, D + 30, 1.6, 0.05, 0.5, 3000)
boom(59.5, 0.6, 1)

for h in film['hits']:
    at, force = h['at'], h['force']
    if h['kind'] == 'land':
        boom(at, force); smash(at + 0.02, 0.5)
    elif h['kind'] == 'punch':
        blow(at, force); boom(at, 0.5 * force, 1.2)
    elif h['kind'] == 'smash':
        smash(at, 2.6 * force); blow(at, 0.6 * force)
    elif h['kind'] in ('beam', 'launch'):
        boom(at, 0.85 * force, 1.8)
    elif h['kind'] == 'clash':
        blow(at, 1.2)

# The room: a big one, dark at the back.
t = time(2.6)
echo = np.stack([band(rng.normal(0, 1, len(t)), 150, 5200) * np.exp(-t * 2.7) for _ in range(2)], 1)
echo /= np.sqrt((echo ** 2).sum(0))
size = 1 << int(np.ceil(np.log2(N + len(t))))
into = buses['room'] + 0.22 * buses['drums'] + 0.18 * buses['fx']
wet = np.fft.irfft(np.fft.rfft(into, size, axis=0) * np.fft.rfft(echo, size, axis=0), size, axis=0)[:N]
music = buses['dry'] + buses['room'] + 0.34 * wet
# Everything else makes way for what lands.
duck = np.ones(N)
for h in film['hits']:
    i = int(h['at'] * SR)
    d = np.arange(N - i) / SR
    duck[i:] *= 1 - 0.6 * h['force'] * np.exp(-3.2 * d)
mix = music * duck[:, None] * 0.95 + buses['drums'] * 0.85 + buses['fx'] * 0.9
mix = band(mix, 26, 17000)
level = np.sqrt(np.convolve((mix ** 2).mean(1)[::64], np.hanning(700) / np.hanning(700).sum(), 'same'))
level = np.interp(np.arange(N), np.arange(len(level)) * 64, level)
mix = mix * (0.2 / (0.2 + level))[:, None] * 2.4
mix = np.tanh(mix / np.percentile(np.abs(mix), 99.7) * 0.95)
fade = np.clip((LENGTH - np.arange(N) / SR) / 0.25, 0, 1)
mix = (mix * fade[:, None] * 0.93)[:int(LENGTH * SR)]
with wave.open(sys.argv[2], 'wb') as f:
    f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR)
    f.writeframes((mix * 32767).astype('<i2').tobytes())
print(f'{sys.argv[2]}: {len(mix) / SR:.1f} s, peak {np.abs(mix).max():.2f}, by second', ' '.join(f'{np.sqrt((mix[i * SR:(i + 1) * SR] ** 2).mean()):.2f}' for i in range(int(LENGTH))))
