# Harmonium sounds

Real recordings of a harmonium, cut into seamless loops for this app.

- **Recording:** [Harmonium Samples - All Keys and Drones](https://freesound.org/people/donyaquick/sounds/330410/) by donyaquick, Euterpea Studio, Yale University. Licence: CC0 1.0.
- **Single-note files:** [euterpea-harmonium](https://github.com/evanyerburgh/euterpea-harmonium) by evanyerburgh. Repository licence: CC0 1.0.
- **Pitch:** each key sounds two reeds an octave apart. The app treats the lower reed as the note.
- **Range:** the highest recorded key is D5 (590 Hz). Higher pads stretch it, by up to 4 semitones for `रें` in the High sur.

To rebuild, save the notes listed in `SOURCES` as `C2.wav`, `D#2.wav` and so on, then run:

```bash
python3 tools/make-harmonium.py WAV_DIR
```
