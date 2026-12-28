# Gurbani Rabab Practice (Offline PWA)

A lightweight, offline-capable Progressive Web App built with plain HTML, CSS, and vanilla JavaScript (no frameworks, no build tools, no external CDNs) to help beginners learn and practice Gurbani shabads on Android with a warm, woody rabab-like plucked sound.

## Highlights

- **Minimalist Warm Theme:** Parchment cream, carved-wood touch pads, saffron/gold target glow, landscape-first single row with a clean portrait fallback.
- **Built-In Woody Rabab Engine:** Pre-rendered fractional-delay Karplus-Strong physical model featuring paired gut-string courses, wooden *jawa*/goatskin attack transient, synthesized mulberry-wood chamber `ConvolverNode` body IR, subtle scale-tuned sympathetic *taraf* shimmer, pluck pitch-settle, alternating organic pluck variants, Just Intonation (`Low` A#3, `Medium` C#4 / Kali 1 default, `High` E4), soft Sa–Pa tanpura drone, and smooth meend pitch glides.
- **Harmonium:** Choose **Settings → Sound → Harmonium** for real harmonium recordings. Notes ring while a pad is held. Works offline; sources are in [harmonium/README.md](./harmonium/README.md).
- **Want Real Recorded Rabab Audio?** Open **Settings → Custom `.wav` Sound** to load a dry, real single-note rabab pluck (recorded yourself or from a verified CC0 source such as Freesound filtered to *Creative Commons 0*) and align it with the **Pitch Match** slider.
- **Beginner-Friendly Practice:** Pre-loaded *मैं बंजारन राम की* (starter melody inspired by Bhai Nirmal Singh Ji Khalsa, ready to edit anytime) plus two finger warm-up alankars, guided "Wait for Me" mode, gentle wrong-pad audio/wobble, and listen-first Demo playback.
- **Forgiving Paste / Edit Parser:** Paste Devanagari or English swars (full names or shorthand, komal/tivra/octave marks, holds `-`, bar lines `|`) for session-only practice.
- **Settings Drawer:** Demo speed slider, Android audio recovery (`Reset Audio`), and optional local `.wav` uploader with pitch-match fine-tuning and one-tap revert to the built-in rabab sound.
- **Offline First:** Relative `./` asset paths and a versioned cache-first Service Worker (`sw.js`) so the app installs and plays offline under any GitHub Pages subpath.

## Local Testing

Serve the repository root with any static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/` in your browser. All paths are relative (`./`) so the app also works under any repository subpath such as `http://localhost:8000/rabab/`.

## Enable GitHub Pages (`https://github.com/dg-code-source/rabab`)

1. Open repository **Settings** → **Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose branch `main` and folder `/ (root)`, then click **Save**.
4. Wait about a minute and open `https://dg-code-source.github.io/rabab/` on Android Chrome.
5. Tap the browser menu (`⋮`) → **Add to Home Screen** (or **Install app**) to launch full-screen and practice offline.

## Plan

See [PLAN.md](./PLAN.md) for the architecture and incremental execution plan.

Work on the rabab sound is paused. See [AUDIO-NOTES.md](./AUDIO-NOTES.md) for findings and how to resume.
