# Audio Investigation Notes

**Status (2026-12-28): paused. The rabab sound is unchanged.** Harmonium was added as a second sound instead, from real CC0 recordings (see [harmonium/README.md](./harmonium/README.md)); the owner's listening check is pending. Read this first when resuming, then [PLAN.md, Section 9](./PLAN.md#9-audio-quality-upgrade).

## Start here next time

1. Ask whether either of these is now available:
   - **Real rabab notes** with written permission to publish. If so, go to increment 14 (after increments 9 and 10).
   - **A solo rabab recording** to use as a private reference. If so, follow "Reference trial" below.
2. If neither is available, start with increments 9 and 10. They fix measured faults and need no recording.
3. Run `python3 tools/measure-engine.py` for the baseline before changing `audio-engine.js`.

**Open questions for the project owner**
- Which target sound: the deeper Sikh rabab or the brighter Afghan rabab?
- What was wrong with the blended clips? The only feedback so far is "doesn't sound good".

## What we know

### Current engine (measured)
Details are in PLAN.md, Section 9.1. In short:
- Tuning is good, within about 2 cents.
- Pads differ in level by 21–29 dB. The body impulse response causes most of it: about +25 dB at 196 and 312 Hz, −17 dB at 400 Hz.
- Pads near 312 Hz (Medium `रे`, Low `म`) are almost a pure hum.
- The random noise excitation gives each pitch a different tone.
- The taraf is too quiet to hear.
- Distortion on loud pads and first-tap delay are likely, but not confirmed on a phone.

### Guitar and banjo blends (tried, rejected)
- Two blends of CC0 guitar and banjo were built. They measured well (in tune, even level, no clipping), but the owner listened and said they do not sound good.
- **Do not continue with this approach** unless the owner asks.
- `samples/` and `tools/make-blend.py` are kept only as a record. The app does not use them, so they can be deleted.
- **Lesson:** good measurements do not mean a good sound. Get a listening check on one note before building more.

### Free recordings (searched 2026-12-28)
No usable set of clean, single rabab notes was found. The search covered Freesound, Wikimedia Commons, Internet Archive and open sample libraries (VCSL, sfzinstruments, FreePats). It was not exhaustive.

| Source | Licence shown | Result |
| --- | --- | --- |
| [Acoustic String Instrument Sample Library](https://archive.org/details/a-gt-85) | CC BY 4.0 | Described as a "lofied" mix of guitar, "mongolian Rubab" and ukulele. File names seen do not identify the instrument. Not listened to. |
| [Ustad Mohammad Omar](https://archive.org/details/lpmr-mohammad-omar) | Public domain mark | Real rabab, but described as a commercial album. Label looks unreliable. **Do not use in the app.** |
| [SampleFocus rabab](https://samplefocus.com/samples/afghanistan-sand-rabab-open) | Site's own licence | Page blocked automated access, so terms are unchecked. Do not use unless they allow redistribution. |
| [Oud G2](https://freesound.org/people/hammondman/sounds/172682/), [A2](https://freesound.org/people/hammondman/sounds/172683/), [C3](https://freesound.org/people/hammondman/sounds/172684/) | CC0 | Only three notes, below the app's range |
| [Bağlama D](https://freesound.org/people/fcerim/sounds/719281/) | CC0 | Only one note checked |
| [Tanpura](https://freesound.org/people/sankalp/sounds/153262/) | CC0 | 2 min 13 s from a tuning demonstration. Possible drone source; not listened to. |

## Ways forward

### A. Record a real rabab (best result)
- `सा रे ग म प ध नि सां`, one note at a time, each ringing for 3 seconds, two takes each.
- Quiet room, no echo, no other instruments. A phone is enough. Prefer WAV.
- Note the player's `सा` pitch.
- Get written permission to publish the notes in a free public app and repository, and how the player wants to be credited.

### B. Reference trial (code only)
1. Get 10–20 seconds of slow, solo rabab: no singing, tabla or heavy echo.
2. **Keep the reference outside the repository. Never commit or publish it.**
3. Measure fade time, brightness, skin thump and the balance of partials.
4. Build **one note only** (`सा`) and let the owner compare it with the real one.
5. Continue to all pads only if it is convincing. Otherwise stop and pursue A.

Expect something rabab-like, not an exact match. An AI assistant working from measurements cannot hear the result, so the owner's ear decides.

## Tools

| Command | Purpose |
| --- | --- |
| `python3 tools/measure-engine.py` | Tuning, level, decay, brightness, partials and render time for every pad |
| `python3 tools/measure-engine.py --clip OUT.f32` | Also writes the current `सा रे ग म प` sound |
| `python3 tools/make-harmonium.py WAV_DIR` | Rebuilds the harmonium loops |
| `python3 tools/make-blend.py GUITAR_DIR BANJO_DIR OUT_DIR [CLIP.f32]` | Rebuilds the rejected blends |

They need Node, Python 3, numpy and scipy; the blend tool also needs ffmpeg. `measure-engine.py` copies the filter settings from `_buildGraph()` and leaves out the compressor, so update it when the graph changes. It is a starting point for increment 9, which also needs pass/fail checks.
