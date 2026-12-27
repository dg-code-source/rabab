# Implementation Plan: Offline Android Gurbani Rabab Practice PWA

A lightweight, dependency-free Progressive Web App (plain HTML, CSS, vanilla ES modules; no frameworks, no build tools, no external CDNs) designed for complete beginners to learn and play Gurbani shabads on Android with a warm, woody rabab-like plucked sound.

- **Target Host:** GitHub Pages (`https://dg-code-source.github.io/rabab/`)
- **Primary Device:** Android Chrome (Landscape-first, installed via "Add to Home Screen", offline-capable)
- **Repository Root Layout:** Flat, static, relative-path (`./`) assets with `.nojekyll`

---

## 1. Repository & File Structure

All application files live directly at the repository root:

| File | Responsibility |
| --- | --- |
| `PLAN.md` | This architecture and implementation plan |
| `index.html` | Semantic shell: compact top bar, lyric/swar guide bar, pad deck container, Paste/Edit modal, Settings drawer |
| `styles.css` | Warm parchment/wood/saffron theme, landscape-first single-row deck, portrait responsive fallback, touch-safe CSS |
| `audio-engine.js` | Pre-rendered Karplus-Strong woody rabab synthesizer, fractional delay tuning, meend glide handler, tanpura drone, pitch presets, optional `.wav` loader |
| `shabads.js` | Pre-loaded warm-ups and *Main Banjaaran Raam Ki* starter arrangement, dynamic pad-range builder, forgiving Devanagari/English swar parser |
| `app.js` | Application state, Wait-for-Me guided engine, Demo auto-player, Pointer Event touch/slide controller, modal/drawer bindings, Service Worker registration |
| `manifest.json` | PWA metadata with `./` relative `start_url` and `scope`, embedded local SVG icon reference |
| `sw.js` | Versioned cache-first Service Worker pre-caching all local assets for offline use under any repo subpath |
| `icon.svg` | Vector app icon styled in parchment, warm wood, and saffron |
| `.nojekyll` | Empty file disabling GitHub Pages Jekyll processing |
| `README.md` | Overview, local run command, and GitHub Pages deployment steps for `https://github.com/dg-code-source` |

> **Module strategy:** Use native ES modules (`<script type="module" src="./app.js">`) with relative `./` imports so modules stay cleanly scoped without globals or bundlers.

---

## 2. Core UX & Visual Architecture

### Visual Aesthetic
- **Palette:** Soft parchment/cream background (`#f6efe2` / `#efe3cd`), carved-wood pad faces (warm walnut/teak gradients with soft inner bevel and tactile `translateY`/shadow press state), soft saffron/gold active highlight (`#d9821f` / `#f0b44a`), dark espresso ink for Devanagari legibility.
- **Typography:** System font stack prioritizing Android's built-in `Noto Sans Devanagari` and `Kohinoor Devanagari` with zero external webfont requests.
- **Accessibility & Clarity:** Prominent Devanagari labels on pads with carefully spaced octave/komal/tivra indicators so combining glyphs (`़`, `ं`, `॒`, `॑`) remain unmistakable on small screens. Subtle visual-only wobble/dim feedback for wrong taps (no harsh audio buzzers, gentle motion honoring `prefers-reduced-motion`).

### Minimalist Main Screen
Only essential controls remain visible during practice:
1. **Shabad Selector** — compact dropdown at top (defaults to *मैं बंजारन राम की* so it is immediately ready to practice).
2. **▶ Play Demo / Stop** — calm Kirtan-paced auto-playback highlighting each pad and swar token in sync.
3. **तानपूरा (Tanpura)** — On/Off toggle for the continuous Sa–Pa background drone.
4. **Pitch / Sur** — 1-tap cycle button: `Low` (A#3) → `Medium` (C#4 / Kali 1, default) → `High` (E4). Retunes plucked notes and tanpura together.
5. **Paste / Edit Shabad** — opens clean overlay to paste/edit custom shabad lines.
6. **Settings (gear icon)** — slide-over drawer containing only secondary controls:
   - Demo Speed slider (calm range around slow–moderate Kirtan pace, no BPM/metronome numbers).
   - **Reset Audio** button (tears down and rebuilds `AudioContext` cleanly if Android audio stalls).
   - **Load Custom `.wav` Sound** (`<input type="file" accept="audio/wav,audio/*">`), fine-tune pitch slider (semitones/cents) to align with the tanpura drone, inline error status for invalid files, and **Revert to Built-In Rabab** button.

Explicitly excluded: metronome, BPM counter, taal controls, persistent database/library management.

### Layout & Orientation
- **Landscape-first (`orientation: landscape` / wide short viewports):** Single horizontal row of large, thumb-friendly pads filling the lower ~60% of `100dvh`; compact single-line top bar and lyric/swar guide bar above; `env(safe-area-inset-*)` padding for camera cutouts and gesture bars.
- **Portrait fallback:** Tightened top bar wrapping cleanly, lyric/swar bar above, and a balanced two-row grid (or scaled deck) so every pad remains reachable with **zero clipping and zero scrolling**.
- **Modal safety:** Paste/Edit overlay uses scrollable internal textarea only, remaining usable when the Android soft keyboard appears.

---

## 3. Data Model, Shabad Library & Forgiving Parser (`shabads.js`)

### Canonical Swar Representation
Define a single canonical table mapping pitch slots across 3 octaves (`octave: -1 | 0 | 1`):
- **Degrees & Just Intonation ratios relative to Sa (`1/1`):**
  - `सा` (`Sa`): `1/1` (0 st)
  - `रे॒` (`re`): `16/15` (1 st)
  - `रे` (`Re`): `9/8` (2 st)
  - `ग॒` (`ga`): `6/5` (3 st)
  - `ग` (`Ga`): `5/4` (4 st)
  - `म` (`Ma`): `4/3` (5 st)
  - `म॑` (`Ma#`): `45/32` (6 st)
  - `प` (`Pa`): `3/2` (7 st)
  - `ध॒` (`dha`): `8/5` (8 st)
  - `ध` (`Dha`): `5/3` (9 st)
  - `नि॒` (`ni`): `9/5` (10 st)
  - `नि` (`Ni`): `15/8` (11 st)
- **Octave scaling:** Lower octave (`-1`) × `0.5`, middle octave (`0`) × `1`, upper octave (`1`) × `2`.
- **Token shapes:**
  - Swar token: `{ kind: 'swar', id, degree, accidental, octave, semitone, ratio, label }`
  - Hold token: `{ kind: 'hold', raw: '-' }` (rendered subtly in the swar bar; skipped as a tap requirement in Wait-for-Me mode; adds one extra beat duration during Demo Playback).

### Pre-Loaded Pieces (Verbatim from Specification)
1. **अलंकार 1 — सरल सरगम (Finger Warm-Up 1)**
   - Line 1: `आरोह — ऊपर जाएं` / `सा रे ग म प ध नि सां`
   - Line 2: `अवरोह — नीचे आएं` / `सां नि ध प म ग रे सा`
2. **अलंकार 2 — तीन स्वर अभ्यास (Finger Warm-Up 2)**
   - Line 1: `आरोह अभ्यास` / `सा रे ग | रे ग म | ग म प | म प ध | प ध नि | ध नि सां`
   - Line 2: `अवरोह अभ्यास` / `सां नि ध | नि ध प | ध प म | प म ग | म ग रे | ग रे सा`
3. **मैं बंजारन राम की (Starter Arrangement — Sthayi & Antara 1, default selected)**
   - Subtle subtitle label noting it is a beginner starter melody inspired by Bhai Nirmal Singh Ji Khalsa's rendition, editable anytime in Paste/Edit.
   - Line 1 (स्थायी): `मैं बंजारन राम की` — `सा सा रे ग म - प - म ग रे सा`
   - Line 2 (स्थायी): `तेरा नाम बखर वा पार जी` — `सा नि़ ध़ नि़ सा - रे ग रे सा -`
   - Line 3 (अंतरा 1): `हरनी होवां बन बसां` — `प प ध नि सां - नि ध प -`
   - Line 4 (अंतरा 1): `कंद मूल चुण खाउं` — `प ध नि सां - रें सां नि ध प -`
   - Line 5 (अंतरा 1): `गुर परसादी मेरा सहु मिलै` — `म प ध प - म ग रे ग म -`
   - Line 6 (अंतरा 1): `वार वार हउ जाउं जीओ` — `ग म प म - ग रे सा -`

### Dynamic Beginner-Safe Pad Deck Builder
Given the active shabad's parsed swar tokens:
1. Find lowest and highest `semitone` (with middle `सा = 0`).
2. Start from a natural (shuddha) span covering at least `सा` (0) through `सां` (12), expanding to include the shabad's actual lowest/highest natural degrees (e.g., *मैं बंजारन राम की* spans `ध़` to `रें`, yielding `प़ ध़ नि़ सा रे ग म प ध नि सां रें` — 12 pads, matching the beginner-friendly 1.5-octave layout; Alankar 1 & 2 can show `सा`–`सां` or a comfortable 10-pad `ध़`–`रें` / `प़`–`सां` deck — settle on a clean rule targeting 10–12 pads max for standard ranges).
3. Include every shuddha swar inside that span.
4. Automatically insert any komal (`रे॒`, `ग॒`, `ध॒`, `नि॒`) or tivra (`म॑`) swars actually used in the active shabad, sorted ascending by pitch.
5. For extreme custom pasted ranges beyond 12 pads, include all used swars without dropping any and let CSS adapt pad widths cleanly.

### Forgiving Text Parser
- Apply `.normalize('NFC')` to all input before tokenizing.
- Strip/ignore `|`, `,`, extra whitespace; treat `-`, `–`, `—` as hold tokens.
- Handle Devanagari tokens and combining marks carefully regardless of order (specifically testing `नि़` = U+0928 U+093F U+093C, `ध़`, `प़`, `सां`, `रें`, `गं`, `ग॒`, `नि॒`, `म॑`), plus ASCII fallbacks (`.` or `़` lower octave, `ं` or `'` upper octave, `_` or `॒` komal, `॑` or `#` tivra).
- Handle English tokens: full names (`Sa Re Ga Ma Pa Dha Ni`) and shorthand (`S R G M P D N`), lowercase `r g d n` for komal, `M` for shuddha Ma and `M#` / `Ma#` / `m#` for tivra Ma (avoiding ambiguity with lowercase `m`), `.` for lower octave and `'` for upper octave.
- Classify lines as swar lines when a high share (e.g., ≥ 75%) of non-separator tokens parse as valid swars/holds; otherwise treat as a lyric line paired with the following swar line. Standalone swar lines are accepted without lyrics.
- On zero valid swars, preserve the currently loaded shabad and show a friendly inline hint inside the Paste modal. Include a concise 2-line format example directly inside the modal.
- Keep pasted/edited shabads session-only (no `localStorage`).

---

## 4. Audio Engine (`audio-engine.js`)

### Pre-Rendered Karplus-Strong Woody Rabab Synthesizer
- **Zero live feedback loops:** Synthesize every pad note offline into an `AudioBuffer` (`Float32Array`) at `ctx.sampleRate` to avoid Web Audio's 128-sample `DelayNode` block floor detuning upper swars.
- **Exact tuning with fractional delay:**
  - Compute `delaySamples = sampleRate / freq - 0.5` (compensating for the ~0.5-sample phase lag of the 2-point averaging filter).
  - Read the delay line with linear (or first-order allpass) interpolation so upper swars (`सां`, `रें`, `गं`) stay accurately in tune.
- **Woody gut-string timbre:**
  - Short filtered noise burst for a soft wooden plectrum pluck (warm low-passed excitation, slight pluck-position shaping to avoid brittle hiss).
  - Strong high-frequency damping inside the Karplus-Strong averaging loop (`y[n] = decay * (a * x[n] + (1 - a) * x[n-1])`) tuned per register for a dry gut-string decay instead of metallic sitar buzz.
  - Natural amplitude envelope: ~3 ms fade-in (click-free), natural ~1.3–2.0 s woody decay, smooth tail fade to zero.
- **Shared woody resonator bus:**
  - Subtle peaking warmth around `220–320 Hz` (e.g., `270 Hz`, gentle Q).
  - Smooth low-pass roll-off around `2.2–2.8 kHz`.
  - Gentle `DynamicsCompressorNode` / master gain headroom so overlapping plucks + tanpura never clip on phone speakers.
  - Bypass heavy body coloration when playing a user-supplied custom `.wav` (route through clean gain + soft master ceiling).
- **Caching & retuning:**
  - Key synthesized buffers by `${sur}:${swarId}` so each pitch keeps its authentic timbre without stretching across octaves.
  - Switching `Low` / `Medium` / `High` lazily or eagerly regenerates buffers for the active deck and smoothly retunes the tanpura drone.

### Meend (Pitch Glide)
- On active note glide between neighboring pads (within 2–3 semitones of the note's anchor pitch):
  - Cancel prior scheduled rate changes, anchor the current rate with `setValueAtTime`, and call `playbackRate.exponentialRampToValueAtTime(targetFreq / anchorFreq, now + glideSeconds)` (e.g., ~45–65 ms).
  - Guard all rates > 0 to avoid Web Audio errors.
  - If sliding farther than 3 semitones, gracefully release the old voice and trigger a fresh soft pluck at the destination pad so timbre never stretches unnaturally.

### Tanpura Drone
- Gentle, low-volume continuous `Sa` (lower octave) + `Pa` (`3/2`) + `Sa` (`1/1`) harmonic hum built from softly weighted sine/triangle partials (no harsh sawtooth buzz).
- Route through a soft low-pass filter modulated by a very slow LFO (~0.08–0.15 Hz) plus subtle amplitude breathing for a soothing organic bed.
- Fade in/out smoothly (`setTargetAtTime` / linear ramp) when toggled on/off; ramp frequencies smoothly when `Pitch / Sur` cycles.

### Pitch / Sur Presets
| Preset | Base `Sa` Frequency | Musical Reference |
| --- | --- | --- |
| `Low` | `233.08 Hz` | A#3 |
| `Medium` (default) | `277.18 Hz` | C#4 / Kali 1 |
| `High` | `329.63 Hz` | E4 |

Using Just Intonation ratios ensures beatless consonance against the Sa–Pa tanpura drone.

### Optional Custom `.wav` Loader (Settings Only)
- Read selected file locally via `file.arrayBuffer()` and `ctx.decodeAudioData(...)` (never `fetch()`).
- Treat the custom sample as anchored to `Sa`; compute each pad's `playbackRate` as `(swar.ratio) * Math.pow(2, fineTuneSemitones / 12)`.
- Provide a fine-tune slider (e.g., `-12` to `+12` semitones in fine steps, or semitones + cents display) so the sample aligns cleanly with the tanpura drone, plus a **Use Built-In Rabab** button to revert.

### Android Audio Lifecycle Resilience
- Strictly create/unlock/resume `AudioContext` inside the first user gesture.
- Listen to `visibilitychange` and resume if `state === 'suspended'` or `'interrupted'` after screen sleep.
- `Reset Audio` tears down the active context cleanly (`close()` wrapped in try/catch), drops old buffers/nodes, rebuilds the graph, and restarts the tanpura if previously active.

---

## 5. Practice Engine & Touch Controller (`app.js`)

### Wait-for-Me Guided Mode
- State tracks: `activeShabad`, `lineIndex`, `tokenIndex` (skipping `hold` tokens for required taps), `isDemoPlaying`, `tanpuraOn`, `sur`, `demoSpeed`.
- Highlight current line lyrics, current target swar token, and matching target pad in saffron/gold.
- **Correct tap:** Play full warm pluck, mark current swar completed, advance `tokenIndex` (auto-skipping `-` holds). At line end, pause briefly and advance calmly to the next line; at shabad end, show a soft completion indicator with quick replay.
- **Wrong tap:** Play that pad softly (~0.45× gain) so the ear learns the pitch difference, trigger subtle dim/wobble CSS class on the tapped pad, keep the target pad glowing and waiting.
- **Restart Line / Restart Shabad:** Dedicated icon controls beside the lyric bar.

### Demo Auto-Player
- Cancels automatically if the user taps a pad, changes shabad, opens Paste/Edit, or clicks Stop.
- Steps through tokens including `-` holds (extending the pause calmly without re-plucking), highlighting both the lyric swar pill and matching pad in sync, scaled by the Settings Demo Speed control.

### Pointer Events & Touch Safety
- Bind `pointerdown`, `pointermove`, `pointerup`, `pointercancel` on the pad deck (zero `click` listeners for playing notes).
- Apply `touch-action: none`, `user-select: none`, `-webkit-user-select: none`, `-webkit-touch-callout: none` on pads/deck and `overscroll-behavior: none` to prevent zoom, text selection, or pull-to-refresh.
- Track active pointer state (`pointerId -> { voice, anchorSwar, currentSwar }`) and resolve the hovered pad during `pointermove` via cached pad bounding rects (or `document.elementFromPoint`) so touch sliding works reliably even under implicit pointer capture.
- Gliding onto the current target swar satisfies the Wait-for-Me step smoothly.

---

## 6. Offline PWA & GitHub Pages Guardrails

- **`manifest.json`:** Relative `"start_url": "./"` and `"scope": "./"`, `"display": "standalone"`, `"orientation": "any"`, parchment `background_color`, warm saffron/wood `theme_color`, local `./icon.svg` entry.
- **`sw.js`:** Cache key `rabab-pwa-v1`, pre-caches `./`, `./index.html`, `./styles.css`, `./audio-engine.js`, `./shabads.js`, `./app.js`, `./manifest.json`, `./icon.svg`; cleans old caches on `activate`; cache-first strategy for same-origin GET requests so everything works offline under `https://dg-code-source.github.io/rabab/`.
- **Registration:** Register `./sw.js` with `{ scope: './' }` when `'serviceWorker' in navigator` and protocol is `https:` or `localhost` / `127.0.0.1`.
- **`.nojekyll`:** Empty root file so GitHub Pages serves static files directly.
- **Strict relative-path rule:** Never use leading `/` URLs, external CDNs, remote fonts, or remote analytics anywhere.

---

## 7. Implementation Milestones

1. **Scaffold & Static Assets:** Create `.nojekyll`, `icon.svg`, `manifest.json`, `sw.js`, and `README.md`.
2. **Shabad Data & Parser (`shabads.js`):** Implement canonical swar table, pre-loaded warm-ups + *Main Banjaaran Raam Ki*, dynamic pad-range builder, and forgiving Devanagari/English parser; verify parser edge cases with Node script.
3. **Audio Engine (`audio-engine.js`):** Implement fractional-delay pre-rendered Karplus-Strong synthesis, woody resonator bus, meend pitch glide, tanpura drone, `Low`/`Medium`/`High` retuning, custom `.wav` decode + fine-tune slider, and Reset Audio teardown/rebuild.
4. **UI Shell & Styling (`index.html`, `styles.css`):** Build minimalist top bar, lyric/swar guide, carved-wood pad deck (landscape-first + portrait fallback), Paste/Edit modal, and Settings drawer with touch-safe rules.
5. **App Controller (`app.js`):** Wire state, Wait-for-Me progression, Demo auto-player, Pointer Event tap/glide handler, modal/drawer actions, lifecycle resilience, and Service Worker registration.
6. **Verification & Polish:** Audit paths, syntax, offline caching, subpath hosting, and interactive playback on desktop + Android Chrome.

---

## 8. Verification Checklist

- [ ] **Zero external dependencies & secrets:** Grep confirms no `http(s)://` asset/CDN URLs, no leading `/` local asset paths, and no hardcoded tokens.
- [ ] **Syntax & manifest checks:** Validate `manifest.json` JSON and check JS syntax across `audio-engine.js`, `shabads.js`, `app.js`, and `sw.js`.
- [ ] **Parser tests:** Verify Devanagari (`नि़`, `ध़`, `प़`, `सां`, `रें`, `ग॒`, `म॑`), English full/shorthand (`Sa Re Ga`, `S r G M M# P d N`), bars `|`, commas, holds `-`, lyric+swar alternating lines, swar-only lines, and invalid-input recovery.
- [ ] **Pitch accuracy tests:** Verify `Low`/`Medium`/`High` base frequencies, JI ratios, and fractional Karplus-Strong delay line tuning across all pads including `रें`.
- [ ] **Local & subpath serving:** Test both `http://localhost:8000/` and `http://localhost:8000/rabab/` to confirm `./` assets and `sw.js` register cleanly with zero 404s.
- [ ] **Offline reload:** Load once, go offline in DevTools/Android airplane mode, reload, and confirm UI + plucked audio + tanpura continue working.
- [ ] **Android Chrome UX checks:** Landscape & portrait layouts (zero clipping/scroll), instant first-tap audio unlock, warm woody pluck tone, smooth adjacent-pad meend glide, Wait-for-Me flow + gentle wrong-pad wobble, Demo playback sync & speed control, Tanpura toggle + Pitch retune, custom `.wav` upload + pitch slider + revert, Paste/Edit modal, Reset Audio recovery, and Add to Home Screen installability.
