# Rabab-like blended samples

> **Rejected after listening (2026-12-28).** Kept only as a record; see [AUDIO-NOTES.md](../AUDIO-NOTES.md).

These are **not recordings of a rabab**. They blend two CC0 (public domain) recordings, retuned and shaped to sound closer to one. The app does not use them.

| Source | Used for | Licence |
| --- | --- | --- |
| [FreePats Spanish classical guitar](https://github.com/freepats/spanish-classical-guitar) | String tone | CC0 1.0 |
| [Ganjo, 6-string banjo, by itsclipping](https://github.com/sfzinstruments/ganjo) | Pluck and skin attack | CC0 1.0 |

- `listen.html`: comparison page
- `audition/`: `सा रे ग म प` clips
- `blend-warm/`, `blend-skin/`: 12 single notes each, `प़` to `रें`, Medium sur (Sa = 277.18 Hz)

In the audition set, `current-v1.ogg` is an offline model of the app's sound without its final compressor.

Rebuild from local copies of both repositories (needs numpy, scipy and ffmpeg):

```bash
python3 tools/make-blend.py GUITAR_DIR BANJO_DIR samples
```

To rebuild `current-v1.ogg` too, first run `python3 tools/measure-engine.py --clip OUT.f32`, then add `OUT.f32` as the last argument.
