"""
The film's sound, synthesized from the script's events (no samples): lava rumble and torch crackle, taiko drums
that drive the fight, sword-on-bat clangs, wood cracks, body blows, and the big stingers.

    python3 score.py events.json out.wav
"""
import json, sys
import numpy as np

SR = 44100
DUR = 120.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
mix = np.zeros((N, 2))


def add(sig, t, pan=0.0, gain=1.0):
    i = int(t * SR)
    if i < 0 or i >= N:
        return
    n = min(len(sig), N - i)
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    mix[i:i + n, 0] += sig[:n] * gain * l
    mix[i:i + n, 1] += sig[:n] * gain * r


def tt(d):
    return np.arange(int(d * SR)) / SR


def lowpass(x, k):
    # one-pole low-pass, k in 0..1 (bigger = brighter)
    y = np.empty_like(x)
    a = 0.0
    for i in range(len(x)):
        a += k * (x[i] - a)
        y[i] = a
    return y


def fast_lp(x, width):
    w = np.ones(width) / width
    return np.convolve(x, w, mode='same')


def noise(d):
    return rng.standard_normal(int(d * SR))


def taiko(accent=1.0):
    t = tt(0.9)
    f = 48 + 90 * np.exp(-t * 28)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4.5)
    slap = fast_lp(noise(0.9), 6) * np.exp(-t * 60) * 0.9
    return (body + slap) * accent


def clang(big=0, pitch=1.0):
    d = 1.6 + 0.5 * big
    t = tt(d)
    parts = [(1210, 1.0, 5.5), (1830, 0.8, 6.5), (2780, 0.6, 7.5), (3630, 0.5, 9), (5120, 0.35, 12), (640, 0.7, 4)]
    s = sum(a * np.sin(2 * np.pi * f * pitch * t + rng.uniform(0, 6)) * np.exp(-t * dec) for f, a, dec in parts)
    s += noise(d) * np.exp(-t * 70) * 1.6
    return s * 0.35


def wood_crack(big=0):
    t = tt(0.5)
    s = np.sin(2 * np.pi * (260 + 120 * np.exp(-t * 40)) * t) * np.exp(-t * 18)
    s += fast_lp(noise(0.5), 3) * np.exp(-t * 90) * 1.4
    s += np.sin(2 * np.pi * 900 * t) * np.exp(-t * 40) * 0.4
    return s * (0.8 + 0.3 * big)


def thump(big=0):
    d = 1.0 + 0.9 * big
    t = tt(d)
    f = 38 + 60 * np.exp(-t * 20)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * (6 - big))
    s += fast_lp(noise(d), 5) * np.exp(-t * 45) * 1.2
    return s * (0.9 + 0.35 * big)


def whoosh(d=0.6):
    n = noise(d)
    t = tt(d)
    env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    s = fast_lp(n, 18) - fast_lp(n, 80)
    return s * env * 1.6


def pad(freqs, d, gain=0.12):
    t = tt(d)
    env = np.minimum(1, t / 1.5) * np.minimum(1, (d - t) / 2.0)
    s = sum(np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 2.005 * t) for f in freqs)
    return s * env * gain / len(freqs)


events = json.load(open(sys.argv[1]))

# ---- bed: lava rumble (brown noise) all through, torch crackle, and a low drone that swells with the fight
rum = np.cumsum(rng.standard_normal(N)) / SR
rum = rum - fast_lp(rum, SR // 2)
rum = rum / (np.abs(rum).max() + 1e-9)
tt_all = np.arange(N) / SR
swell = np.interp(tt_all, [0, 10, 15, 60, 66, 100, 108, 120], [0.6, 0.8, 1.0, 1.2, 0.7, 1.4, 0.8, 0.5])
mix[:, 0] += rum * 0.20 * swell
mix[:, 1] += np.roll(rum, 3000) * 0.20 * swell
for f, g in ((55.0, 0.16), (82.4, 0.08), (110.0, 0.05)):
    d = np.sin(2 * np.pi * f * tt_all + 0.6 * np.sin(2 * np.pi * 0.12 * tt_all)) * g * swell
    mix[:, 0] += d
    mix[:, 1] += d
for _ in range(900):
    t = rng.uniform(0, DUR)
    c = fast_lp(noise(0.03), 4) * np.exp(-tt(0.03) * 120) * rng.uniform(0.2, 0.8)
    add(c, t, rng.uniform(-1, 1), 0.10)

# ---- the music: taiko on a 92 bpm grid, thin before the fight, driving through it
bpm = 92.0
beat = 60.0 / bpm
phases = [(3, 15, 'sparse'), (15, 37, 'drive'), (37, 53.4, 'hard'), (53.4, 57.5, 'rest'), (57.5, 67.5, 'sparse'), (67.5, 106, 'hard'), (106, 118, 'rest')]
t = 3.0
k = 0
while t < 118:
    mode = next((m for a, b, m in phases if a <= t < b), 'rest')
    bar = k % 8
    if mode == 'sparse':
        if bar in (0, 4):
            add(taiko(0.8), t, 0, 0.55)
    elif mode == 'drive':
        add(taiko(1.0 if bar % 4 == 0 else 0.55), t, 0, 0.6)
        if bar % 2 == 1:
            add(taiko(0.4), t + beat / 2, 0.3, 0.45)
    elif mode == 'hard':
        add(taiko(1.1 if bar % 4 == 0 else 0.7), t, 0, 0.7)
        add(taiko(0.5), t + beat / 2, -0.3, 0.5)
        if bar % 2 == 1:
            add(taiko(0.6), t + beat * 0.75, 0.3, 0.45)
    t += beat
    k += 1

# a minor chord bed that opens up for the finish and the win
add(pad([55, 82.4, 110, 130.8], 14, 1.0), 2, 0, 0.5)
add(pad([55, 65.4, 98, 131], 17, 1.0), 53, 0, 0.5)
add(pad([73.4, 110, 146.8, 185], 12, 1.0), 95, 0, 0.5)
add(pad([130.8, 164.8, 196, 261.6, 329.6], 13, 1.0), 105.5, 0, 0.55)  # the win: a major chord

# ---- the fight, event by event
for e in events:
    k, t0, big = e['kind'], e['t'], e.get('big', 0)
    by = e.get('by')
    pan = rng.uniform(-0.3, 0.3)
    if k == 'clash':
        add(clang(big), t0, pan, 0.7)
        if by == 'O' and e.get('move') in ('swing', 'bunt'):
            add(wood_crack(big), t0, pan, 0.5)
    elif k in ('hit', 'ko'):
        add(clang(big, 0.8) if by == 'C' else wood_crack(big), t0, pan, 0.8)
        add(thump(big), t0, 0, 0.8 + 0.1 * big)
        if big >= 2:
            add(thump(3), t0 + 0.05, 0, 1.0)
    elif k == 'miss':
        add(whoosh(0.5), t0 - 0.15, pan, 0.6)
    elif k == 'none':
        add(whoosh(0.6), t0 - 0.25, pan, 0.5)
    elif k == 'drop':
        add(wood_crack(), t0, 0.6, 0.6)
        for i, dt in enumerate((0.9, 1.25, 1.5)):
            add(wood_crack() * 0.5 / (i + 1), t0 + dt, 0.6, 0.5)
    elif k == 'burst':
        add(thump(2), t0, 0, 0.9)
        add(pad([110, 164.8, 220], 4, 1.0), t0 - 0.2, 0, 0.5)
    elif k == 'confetti':
        add(clang(1, 0.5), t0, 0, 0.4)
# whooshes for every swing's wind-up
for e in events:
    if e['kind'] in ('clash', 'hit', 'ko') and e.get('dur'):
        d = min(0.6, e['dur'] * 0.4)
        add(whoosh(d), e['t'] - d + 0.05, rng.uniform(-0.4, 0.4), 0.45)

# ---- footsteps for the walk-in
for tw in np.arange(3.0, 10.0, 0.62):
    add(thump(0) * 0.25, tw, -0.5, 0.3)
    add(thump(0) * 0.25, tw + 0.31, 0.5, 0.3)

# ---- master: soft clip, fades, normalize
mix = np.tanh(mix * 0.9)
fade = np.minimum(1, np.minimum(tt_all / 1.2, (DUR - tt_all) / 2.2))
mix *= fade[:, None]
mix /= max(1e-9, np.abs(mix).max()) / 0.92
pcm = (mix * 32767).astype('<i2')
import wave
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('wrote', sys.argv[2])
