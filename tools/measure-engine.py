#!/usr/bin/env python3
"""Measure the app's rabab sound (development only; the app never loads this).

Usage: python3 tools/measure-engine.py [--clip OUT.f32]
Needs node, numpy and scipy. Renders 12 pads x 3 surs x 2 variants with audio-engine.js,
then applies a copy of the _buildGraph() filters, WITHOUT the compressor and master gain.
If _buildGraph() or TARAF_RATIOS changes, update chain() below to match.
--clip writes "Sa Re Ga Ma Pa" as 48 kHz mono float32, usable by make-blend.py.
"""
import json, os, shutil, subprocess, sys, tempfile
import numpy as np
from scipy.signal import fftconvolve, lfilter

SR = 48000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RENDER = r"""
import { synthesizeRababNote as note, synthesizeRababBodyIR as ir, SUR_PRESETS as P } from './engine.mjs';
import fs from 'fs';
const sr = 48000, meta = [];
const R = { 'P-': 3/4, 'D-': 5/6, 'N-': 15/16, S: 1, R: 9/8, G: 5/4, M: 4/3, P: 3/2, D: 5/3, N: 15/8, "S'": 2, "R'": 9/4 };
const put = (name, x) => fs.writeFileSync(name, Buffer.from(x.buffer));
put('ir.f32', ir(sr));
for (const sur in P) for (const swar in R) for (const variant of [0, 1]) {
  const freq = P[sur].freq * R[swar], t = performance.now(), x = note(freq, sr, 1337, variant);
  const ms = performance.now() - t, file = `n${meta.length}.f32`;
  put(file, x);
  meta.push({ sur, sa: P[sur].freq, swar, variant, freq, ms, file });
}
fs.writeFileSync('meta.json', JSON.stringify(meta));
"""


def biquad(kind, f, q, db=0):
    w = 2 * np.pi * f / SR
    c, s = np.cos(w), np.sin(w)
    if kind == 'low':  # Web Audio reads lowpass Q in dB
        a = s / (2 * 10 ** (q / 20))
        b, d = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + a, -2 * c, 1 - a]
    elif kind == 'peak':
        a, A = s / (2 * q), 10 ** (db / 40)
        b, d = [1 + a * A, -2 * c, 1 - a * A], [1 + a / A, -2 * c, 1 - a / A]
    else:
        a = s / (2 * q)
        b, d = [a, 0, -a], [1 + a, -2 * c, 1 - a]
    return np.array(b) / d[0], np.array(d) / d[0]


TARAF = [(1, 26, .30), (1.5, 28, .24), (2, 30, .22), (2.25, 32, .14), (2.5, 32, .15), (3, 34, .16)]


def chain(x, ir, sa):
    y = .44 * x + .62 * fftconvolve(x, ir)[:len(x)]
    y = lfilter(*biquad('low', 2550, .7), lfilter(*biquad('peak', 265, 1.25, 2.6), y))
    t = sum(g * lfilter(*biquad('band', sa * m, q), .14 * x) for m, q, g in TARAF)
    return y, .22 * lfilter(*biquad('low', 3000, .6), t)


def db(v):
    return 20 * np.log10(v + 1e-12)


def level(x):
    return db(np.sqrt(np.mean(x[:SR // 2] ** 2)))


def cents_off(x, f):
    s, n = x[int(.15 * SR):int(.75 * SR)], 1 << 20
    X, fr = np.abs(np.fft.rfft(s * np.hanning(len(s)), n)), np.arange(n // 2 + 1) * SR / n
    m = (fr > f * .96) & (fr < f * 1.04)
    return 1200 * np.log2(fr[m][X[m].argmax()] / f)


def bright95(x):
    X = np.abs(np.fft.rfft(x[:SR // 2])) ** 2
    return np.fft.rfftfreq(SR // 2, 1 / SR)[np.searchsorted(np.cumsum(X) / X.sum(), .95)]


def t60(x):
    e = np.cumsum(x[::-1] ** 2)[::-1]
    d = 10 * np.log10(e / e[0] + 1e-12)
    return (np.argmax(d < -25) - np.argmax(d < -5)) / SR * 3


def partials(x, f):
    s, n = x[int(.1 * SR):int(.25 * SR)], 1 << 17
    X, w = np.abs(np.fft.rfft(s * np.hanning(len(s)), n)), int(20 * n / SR)
    o = np.array([X[int(h * f * n / SR) - w:int(h * f * n / SR) + w].max() for h in range(1, 7)])
    return ' '.join('%4.0f' % v for v in db(o / o.max()))


def main():
    tmp = tempfile.mkdtemp()
    try:
        shutil.copy(os.path.join(ROOT, 'audio-engine.js'), os.path.join(tmp, 'engine.mjs'))
        shutil.copy(os.path.join(ROOT, 'harmonium-samples.js'), tmp)
        with open(os.path.join(tmp, 'package.json'), 'w') as fh:
            fh.write('{"type": "module"}')
        with open(os.path.join(tmp, 'render.mjs'), 'w') as fh:
            fh.write(RENDER)
        subprocess.run(['node', 'render.mjs'], cwd=tmp, check=True)
        read = lambda n: np.fromfile(os.path.join(tmp, n), 'f4').astype(float)
        ir, meta = read('ir.f32'), json.load(open(os.path.join(tmp, 'meta.json')))
        impulse = np.zeros(SR)
        impulse[0] = 1
        H = db(np.abs(np.fft.rfft(chain(impulse, ir, 277.18)[0])))
        print('Body response dB:', ' '.join(f'{f}Hz:{H[f]:+.0f}' for f in (196, 250, 312, 400, 540, 700, 830, 1000, 1500, 2500, 4000)))
        print('sur    swar v    Hz  cents  level   peak  t60  95%<Hz taraf ms | partials 1-6 dB at 100 ms')
        raw, out, clip = {}, {}, np.zeros(5 * SR)
        for m in meta:
            x = read(m['file'])
            y, t = chain(x, ir, m['sa'])
            z = y + t
            raw.setdefault(m['sur'], []).append(level(x))
            out.setdefault(m['sur'], []).append(level(z))
            print(f"{m['sur']:6s} {m['swar']:3s} {m['variant']} {m['freq']:6.1f} {cents_off(z, m['freq']):+5.1f} {level(z):6.1f} "
                  f"{np.abs(z).max():6.2f} {t60(z):4.1f} {bright95(z):6.0f} {db(t.std() / y.std()):5.0f} {m['ms']:4.0f} | {partials(z, m['freq'])}")
            if m['sur'] == 'medium' and m['variant'] == 0 and m['swar'] in 'SRGMP':
                i = int('SRGMP'.index(m['swar']) * .75 * SR)
                z = z[:min(2 * SR, len(clip) - i)]
                clip[i:i + len(z)] += z
        for s in out:
            print(f'{s}: level spread {np.ptp(out[s]):.1f} dB after body, {np.ptp(raw[s]):.1f} dB before')
        if '--clip' in sys.argv:
            clip.astype('f4').tofile(sys.argv[sys.argv.index('--clip') + 1])
    finally:
        shutil.rmtree(tmp)


if __name__ == '__main__':
    main()
