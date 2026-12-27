#!/usr/bin/env python3
"""Build the rabab-like audition samples from two CC0 recordings (development only).

Usage: make-blend.py GUITAR_DIR BANJO_DIR OUT_DIR [CURRENT_SYNTH_F32]
Needs numpy, scipy and ffmpeg. Sources are listed in samples/README.md.
"""
import glob, os, re, subprocess, sys
import numpy as np
from scipy.signal import lfilter

SR = 48000
SA = 277.18  # Medium sur
NOTES = [('Pa-low', 3/4), ('Dha-low', 5/6), ('Ni-low', 15/16), ('Sa', 1), ('Re', 9/8), ('Ga', 5/4),
         ('Ma', 4/3), ('Pa', 3/2), ('Dha', 5/3), ('Ni', 15/8), ('Sa-high', 2), ('Re-high', 9/4)]
NAMES = 'C C# D D# E F F# G G# A A# B'.split()


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, 'f4').astype(float)


def save(path, x):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-c:a', 'libvorbis', '-q:a', '6', path], input=x.astype('f4').tobytes(), check=True)


def onset(x):
    return int(np.argmax(np.abs(x) > 0.08 * np.abs(x).max()))


def pitch(x, guess):
    """Return (f0, disagreement in cents) from the strong low partials."""
    s = x[onset(x) + 2400:][:28800]
    n = 1 << 20
    X = np.abs(np.fft.rfft(s * np.hanning(len(s)), n))
    fr = np.arange(len(X)) * SR / n
    cents, w = [], []
    for h in (1, 2, 3):
        m = (fr > guess * h * 0.955) & (fr < guess * h * 1.045)
        cents.append(1200 * np.log2(fr[m][X[m].argmax()] / guess / h))
        w.append(X[m].max())
    cents, w = np.array(cents), np.array(w)
    keep = w > 0.12 * w.max()
    c = (cents[keep] * w[keep]).sum() / w[keep].sum()
    return guess * 2 ** (c / 1200), np.ptp(cents[keep]), w.max() / X.max()


def scan(files):
    out = []
    for p in sorted(files):
        m = re.search(r'([A-G]#?)(\d)(_\d+)?\.\w+$', p)
        if not m:
            continue
        g = 440 * 2 ** ((NAMES.index(m[1]) + 12 * (int(m[2]) + 1) - 69) / 12)
        if 150 < g < 900:
            x = load(p)
            f, spread, conf = pitch(x, g)
            out.append(dict(path=p, x=x / np.abs(x).max(), f=f, spread=spread, conf=conf, dur=len(x) / SR))
    return out


def pick(bank, f):
    ok = [b for b in bank if b['conf'] > 0.5 and b['spread'] < 20 and b['dur'] > 0.6]
    return min(ok, key=lambda b: abs(1200 * np.log2(b['f'] / f)) + 3 * b['spread'])


def at_pitch(b, f, seconds=2.0):
    """Resample to the exact pitch, with 3 ms before the pluck."""
    x, r = b['x'], f / b['f']
    pos = max(0, onset(x) - int(0.003 * SR)) + np.arange(int(seconds * SR)) * r
    i = np.floor(pos).astype(int)
    t = pos - i
    p = np.concatenate([np.zeros(1), x, np.zeros(int(3 * SR * max(1, r)))])
    a, b0, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    y = b0 + 0.5 * t * (c - a + t * (2 * a - 5 * b0 + 4 * c - d + t * (3 * (b0 - c) + d - a)))
    n = int(0.001 * SR)
    y[:n] *= np.linspace(0, 1, n)
    end = min(len(y), int((len(x) - pos[0]) / r))
    n = min(end, int(0.15 * SR))
    y[end - n:end] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, n))
    y[end:] = 0
    return y


def biquad(kind, x, f, q, db=0):
    w = 2 * np.pi * f / SR
    c, s = np.cos(w), np.sin(w)
    a = s / (2 * q)
    if kind == 'peak':
        A = 10 ** (db / 40)
        b, d = [1 + a * A, -2 * c, 1 - a * A], [1 + a / A, -2 * c, 1 - a / A]
    elif kind == 'low':
        b, d = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + a, -2 * c, 1 - a]
    else:
        b, d = [(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + a, -2 * c, 1 - a]
    return lfilter(np.array(b) / d[0], np.array(d) / d[0], x)


def loudness(x):
    """Phone-weighted level of the first half second, in dB."""
    y = biquad('high', x, 300, 0.7)[:SR // 2]
    return 10 * np.log10(np.mean(y ** 2) + 1e-12)


def level(x, target=-20.0):
    return x * 10 ** ((target - loudness(x)) / 20)


def blend(gtr, bnj, amount, bnj_decay, gtr_decay):
    t = np.arange(len(gtr)) / SR
    x = level(gtr) * np.exp(-t / gtr_decay) + amount * level(bnj) * np.exp(-t / bnj_decay)
    x = biquad('peak', x, 240, 0.8, 3)     # broad hollow-wood warmth
    x = biquad('peak', x, 480, 0.9, 2)     # skin and bridge
    x = biquad('peak', x, 2600, 0.8, -3)   # less steel edge
    x = biquad('low', x, 5200, 0.7)
    n = int(0.2 * SR)
    x[-n:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, n))
    return x


def phrase(notes, step=0.75):
    out = np.zeros(int((step * (len(notes) - 1) + 2.0) * SR))
    for k, x in enumerate(notes):
        i = int(k * step * SR)
        out[i:i + len(x)] += x[:len(out) - i]
    return out


def main():
    gdir, bdir, out = sys.argv[1:4]
    guitar = scan(glob.glob(os.path.join(gdir, 'samples', '*.flac')))
    banjo = scan(glob.glob(os.path.join(bdir, 'Common', '*.wav')))
    sets = {'guitar': [], 'banjo': [], 'blend-warm': [], 'blend-skin': []}
    for name, ratio in NOTES:
        f = SA * ratio
        g, b = pick(guitar, f), pick(banjo, f)
        gx, bx = at_pitch(g, f), at_pitch(b, f)
        print(f"{name:8s} {f:6.1f} Hz  guitar {os.path.basename(g['path'])} {1200*np.log2(f/g['f']):+.0f}c   "
              f"banjo {os.path.basename(b['path'])} {1200*np.log2(f/b['f']):+.0f}c")
        sets['guitar'].append(level(gx))
        sets['banjo'].append(level(bx))
        sets['blend-warm'].append(level(blend(gx, bx, 0.45, 0.10, 0.55)))
        sets['blend-skin'].append(level(blend(gx, bx, 1.0, 0.28, 0.40)))
    phrases = {k: phrase(v[3:8]) for k, v in sets.items()}
    if len(sys.argv) > 4:
        cur = np.fromfile(sys.argv[4], 'f4').astype(float)
        ref = np.sqrt(np.mean(phrases['guitar'] ** 2))
        phrases['current'] = cur * ref / np.sqrt(np.mean(cur ** 2))
    # One shared gain so level differences are kept and nothing clips.
    peak = max(np.abs(x).max() for x in list(phrases.values()) + sum(sets.values(), []))
    gain = 0.89 / peak
    print('shared gain %.2f' % gain)
    for k, x in phrases.items():
        save(os.path.join(out, 'audition', f'{k}-v1.ogg'), x * gain)
    for k in ('blend-warm', 'blend-skin'):
        for (name, ratio), x in zip(NOTES, sets[k]):
            save(os.path.join(out, k, name + '.ogg'), x * gain)


if __name__ == '__main__':
    main()
