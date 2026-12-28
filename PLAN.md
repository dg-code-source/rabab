# Implementation Plan: Offline Android Gurbani Rabab Practice PWA

A lightweight, dependency-free Progressive Web App (plain HTML, CSS, vanilla ES modules; no frameworks, no build tools, no external CDNs) designed for complete beginners to learn and play Gurbani shabads on Android with a warm, woody rabab-like plucked sound.

- **Target Host:** GitHub Pages (`https://dg-code-source.github.io/rabab/`)
- **Primary Device:** Android Chrome (Landscape-first, installed via "Add to Home Screen", offline-capable)
- **Repository Root Layout:** Flat, static, relative-path (`./`) assets with `.nojekyll`
- **Current work:** Audio quality upgrade, see [Section 9](#9-audio-quality-upgrade). It supersedes Section 4 where they differ.
- **Execution Strategy:** Incremental vertical slices — after each phase passes its exit gate, commit and push upstream to `origin/main` before starting the next phase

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

## 7. Incremental Execution Plan

Execute strictly one increment (phase) at a time. **Rule:** do not start increment `N+1` until increment `N` runs cleanly, passes its exit gate, and is committed and pushed upstream to `origin/main` (`git commit` + `git push origin main`).

```mermaid
flowchart LR
  I0["0. Scaffold"] --> I1["1. Playable Pluck"]
  I1 --> I2["2. Shabads & Deck"]
  I2 --> I3["3. Wait-for-Me"]
  I3 --> I4["4. Demo & Tanpura"]
  I4 --> I5["5. Meend Glide"]
  I5 --> I6["6. Paste Parser"]
  I6 --> I7["7. Settings & .wav"]
  I7 --> I8["8. Offline PWA"]
```

| Inc. | Deliverable (User-Visible State) | Files Touched | Key Dependency |
| --- | --- | --- | --- |
| **0** | Static parchment shell ready for GitHub Pages subpath | `.nojekyll`, `icon.svg`, `manifest.json`, `README.md`, minimal `index.html`, `styles.css` | — |
| **1** | Tap `सा`–`सां` pads and hear warm woody Karplus-Strong plucks | `audio-engine.js` (core), minimal `index.html`, `styles.css`, `app.js` | Inc. 0 |
| **2** | Select pre-loaded pieces; dynamic 1.5-octave landscape/portrait deck | `shabads.js` (data + deck builder), `index.html`, `styles.css`, `app.js` | Inc. 1 |
| **3** | Guided Wait-for-Me practice with soft wrong-pad feedback & restart icons | `index.html`, `styles.css`, `app.js` | Inc. 2 |
| **4** | Listen-first Demo mode, Sa–Pa tanpura drone, & `Low`/`Medium`/`High` retune | `audio-engine.js`, `index.html`, `styles.css`, `app.js` | Inc. 3 |
| **5** | Smooth adjacent-pad meend pitch glide (no extra controls) | `audio-engine.js`, `app.js` | Inc. 4 |
| **6** | Forgiving Devanagari/English Paste & Edit Shabad modal (session-only) | `shabads.js` (parser), `index.html`, `styles.css`, `app.js` | Inc. 5 |
| **7** | Settings drawer: Demo speed, custom `.wav` + pitch slider, Reset Audio | `audio-engine.js`, `index.html`, `styles.css`, `app.js` | Inc. 6 |
| **8** | Cache-first Service Worker, subpath & offline audit, final polish | `sw.js`, `app.js`, `README.md` | Inc. 7 |

---

### Increment 0 — Repo & Static Hosting Scaffold
- **Goal:** Establish a valid, zero-dependency static shell that works under any `./` subpath.
- **Files:** `.nojekyll`, `icon.svg`, `manifest.json`, `README.md`, minimal `index.html` and `styles.css` (warm parchment background, title, centered placeholder deck container).
- **Scope:** Relative `./` links only; `manifest.json` configured with `"start_url": "./"`, `"scope": "./"`, `"display": "standalone"`, `"orientation": "any"`, and `./icon.svg`.
- **Exit Gate:**
  - `manifest.json` parses as valid JSON; zero external URLs or leading `/` paths.
  - `python3 -m http.server 8000` serves both `/` and `/rabab/` with HTTP 200 and zero console/404 errors.
- **Commit & Push Checkpoint:** `Scaffold static PWA shell and GitHub Pages assets` → push upstream to `origin/main`

### Increment 1 — First Playable Woody Pluck (Core Audio Proof)
- **Goal:** Validate the rabab sound quality, tuning accuracy, and touch latency early on a real Android phone before investing in higher-level UI.
- **Files:** `audio-engine.js` (core), updates to `index.html`, `styles.css`, and `app.js`.
- **Scope:**
  - `AudioContext` lazy unlock strictly on first user gesture.
  - `Medium` (C#4 / `277.18 Hz`) Just Intonation ratios (`सा`–`सां`).
  - Pre-rendered fractional-delay Karplus-Strong synthesis (`sampleRate / freq - 0.5`), damped gut-string decay, woody resonator bus (`~270 Hz` peaking + `2.2–2.8 kHz` low-pass), gentle soft limiter.
  - Minimal carved-wood horizontal row of 8 pads (`सा`–`सां`) using `pointerdown` with `touch-action: none` and `user-select: none`.
- **Exit Gate:**
  - Node check verifies JS syntax and pitch/delay math for `सा`–`सां`.
  - Browser/Android tap produces an immediate, warm, dry woody pluck with no metallic buzz, no click/pop, accurate `सां` octave tuning, and no scroll/zoom.
  - **Pause for quick ear-check:** adjust damping, pluck brightness, or body EQ now while `audio-engine.js` is tiny.
- **Commit & Push Checkpoint:** `Add Karplus-Strong rabab audio engine and basic playable pads` → push upstream to `origin/main`

### Increment 2 — Pre-Loaded Shabads & Dynamic Pad Deck
- **Goal:** Load the full starter repertoire and deliver the responsive landscape-first / portrait-safe carved-wood deck.
- **Files:** `shabads.js` (canonical swar table, the 3 pre-loaded pieces verbatim, dynamic beginner-safe pad-range builder), updates to `index.html`, `styles.css`, and `app.js`.
- **Scope:**
  - Pre-load *अलंकार 1*, *अलंकार 2*, and *मैं बंजारन राम की* (default active).
  - Compact top-bar Shabad selector dropdown; subtle starter-melody attribution label.
  - Dynamic deck sizing (~10–12 pads in normal ranges, e.g., `प़ ध़ नि़`–`रें` for *मैं बंजारन राम की*, automatically including komal/tivra tokens if present).
  - Full parchment/wood/saffron styling with `100dvh`, `env(safe-area-inset-*)`, landscape single row, and portrait two-row fallback.
  - Clear Devanagari mark rendering (`नि़`, `ध़`, `प़`, `सां`, `रें`, `ग॒`, `म॑`).
- **Exit Gate:**
  - Node check validates every pre-loaded piece's tokens, semitones, and JI ratios, plus dynamic deck outputs.
  - Landscape and portrait views fit all pads with zero clipping, zero scrolling, and readable combining marks on mobile viewport sizes.
  - Switching shabads updates the deck and plays accurate notes on every pad.
- **Commit & Push Checkpoint:** `Add pre-loaded shabads and dynamic responsive pad deck` → push upstream to `origin/main`

### Increment 3 — Guided "Wait for Me" Practice Mode
- **Goal:** Complete the core beginner learn-by-tapping loop.
- **Files:** `index.html`, `styles.css`, `app.js`.
- **Scope:**
  - Lyric bar showing current Devanagari line and corresponding swar pills directly beneath, highlighting the active target swar.
  - Matching pad glows softly in saffron/gold and waits for the user to tap it.
  - `-` hold tokens render subtly and auto-skip as tap requirements.
  - Wrong tap plays softly (~0.45× gain) with gentle dim/wobble CSS (honoring `prefers-reduced-motion`), keeping target glowing.
  - **Restart Line** and **Restart Shabad** icon buttons beside the lyric bar.
  - Calm transition between lines and gentle completion state with quick replay.
- **Exit Gate:**
  - Play through *मैं बंजारन राम की* lines 1–6 start-to-finish purely by following highlighted pads.
  - Confirm wrong taps never advance, never buzz harshly, and always sound noticeably softer.
  - Confirm Restart Line and Restart Shabad reset state and glow immediately.
- **Commit & Push Checkpoint:** `Implement Wait-for-Me guided practice mode` → push upstream to `origin/main`

### Increment 4 — Demo Playback, Tanpura Drone & Pitch / Sur Selector
- **Goal:** Finish all minimalist main-screen controls so the user can listen first, sing along, and match their vocal range.
- **Files:** `audio-engine.js`, `index.html`, `styles.css`, `app.js`.
- **Scope:**
  - `Low` (`233.08 Hz` / A#3), `Medium` (`277.18 Hz` / C#4, default), and `High` (`329.63 Hz` / E4) presets with buffer caching keyed by `${sur}:${swarId}`.
  - Continuous low-volume Sa–Pa (+ lower Sa) tanpura drone with slow LFO filter/amplitude breathing and click-free fades on toggle and retune.
  - **▶ Play Demo / Stop** auto-player stepping at a calm Kirtan pace, honoring `-` holds as extra beat pauses and syncing both swar pills and pad glows.
  - Clean cancellation: tapping any pad, switching shabad, or cycling sur stops Demo playback cleanly.
- **Exit Gate:**
  - Node check verifies `Low`/`Medium`/`High` frequencies and ratios.
  - Demo plays all 3 pre-loaded pieces in sync with visible holds.
  - Tanpura feels soothing with zero clicks on toggle; cycling Pitch/Sur smoothly retunes drone and plucks together.
- **Commit & Push Checkpoint:** `Add demo playback, tanpura drone, and pitch presets` → push upstream to `origin/main`

### Increment 5 — Effortless Meend (Pitch Glide)
- **Goal:** Enable expressive rabab-like slides between neighboring pads without any extra UI controls.
- **Files:** `audio-engine.js`, `app.js`.
- **Scope:**
  - Active voice tracking in `audio-engine.js` with `playbackRate.exponentialRampToValueAtTime(targetFreq / anchorFreq, now + glideSeconds)` (anchored via `setValueAtTime`, guarded > 0).
  - Multi-touch-safe `pointerId` tracking on the pad deck using cached pad bounding rects (refreshed on resize/orientation/render) or `document.elementFromPoint`.
  - Smooth glide within 2–3 semitones of anchor note; graceful release + soft re-pluck if sliding farther.
  - Gliding onto the current target swar advances Wait-for-Me naturally; clean cleanup on `pointerup`/`pointercancel`.
- **Exit Gate:**
  - Tap produces crisp normal pluck.
  - Dragging smoothly across adjacent pads glides pitch continuously on Android Chrome without page scroll, zoom, pull-to-refresh, or stuck notes.
  - Dragging > 3 semitones transitions cleanly to a fresh pluck without cartoonish stretching.
- **Commit & Push Checkpoint:** `Add pointer-tracked meend pitch glide` → push upstream to `origin/main`

### Increment 6 — Forgiving Paste / Edit Shabad Overlay
- **Goal:** Let beginners paste or edit custom shabad lines in real-world Devanagari or English formats.
- **Files:** `shabads.js` (parser), `index.html`, `styles.css`, `app.js`.
- **Scope:**
  - Clean session-only overlay with a 2-line format example and keyboard-safe scrollable textarea.
  - `.normalize('NFC')` input normalization, bar/comma/whitespace tolerance, `-`/`–`/`—` hold tokens.
  - Devanagari marks (`़`, `.`, `ं`, `'`, `॒`, `_`, `॑`, `#`) regardless of combining order, plus English full (`Sa Re Ga Ma Pa Dha Ni`) and shorthand (`S R G M P D N`, lowercase `r g d n`, `M` shuddha, `M#`/`Ma#`/`m#` tivra).
  - Alternating lyric+swar pairing and standalone swar-only support; ≥ 75% token match heuristic.
  - Invalid/empty input preserves current shabad and shows a gentle inline hint.
- **Exit Gate:**
  - Automated Node parser test suite passes covering `नि़`, `ध़`, `प़`, `सां`, `रें`, `ग॒`, `म॑`, English full/shorthand, messy separators, holds, alternating/swar-only lines, and invalid input.
  - Pasting a line containing `ग॒`, `नि॒`, and `म॑` automatically adds those pads to the deck and plays accurate pitches.
- **Commit & Push Checkpoint:** `Add forgiving Devanagari/English shabad parser and editor overlay` → push upstream to `origin/main`

### Increment 7 — Settings Drawer, Custom `.wav` & Android Audio Resilience
- **Goal:** Deliver secondary controls and robust recovery from phone sleep/audio stalls without crowding the main screen.
- **Files:** `audio-engine.js`, `index.html`, `styles.css`, `app.js`.
- **Scope:**
  - Gear icon opening a clean slide-over Settings drawer.
  - Demo Speed slider (calm Kirtan range, no BPM/metronome jargon).
  - Optional local `.wav` loader (`file.arrayBuffer()` + `ctx.decodeAudioData`), fine-tune pitch slider (`-12` to `+12` semitones/cents), body-EQ bypass for custom samples, inline error message on corrupt/unsupported files, and **Revert to Built-In Rabab** button.
  - `visibilitychange` resume for `suspended`/`interrupted` contexts.
  - **Reset Audio** button tearing down (`close()` in try/catch), clearing buffers/nodes, rebuilding `AudioContext`, and restoring tanpura if it was on.
- **Exit Gate:**
  - Demo Speed visibly scales playback pace while keeping holds proportional.
  - Local `.wav` loads offline, tracks pitch across pads, aligns to tanpura via slider, handles invalid files gracefully, and reverts cleanly to built-in rabab.
  - Locking/unlocking phone and clicking Reset Audio both recover sound cleanly with no duplicate tanpura drones.
- **Commit & Push Checkpoint:** `Add settings drawer, custom wav loader, and audio recovery` → push upstream to `origin/main`

### Increment 8 — Offline PWA, Subpath Audit & Final Polish
- **Goal:** Ship an installable, fully offline PWA verified locally, under a subpath, and on GitHub Pages.
- **Files:** `sw.js`, `app.js` (SW registration), `README.md` (final test & install instructions).
- **Scope:**
  - Versioned cache-first Service Worker (`rabab-pwa-v1`) pre-caching `./`, `./index.html`, `./styles.css`, `./audio-engine.js`, `./shabads.js`, `./app.js`, `./manifest.json`, `./icon.svg` and pruning stale caches on `activate`.
  - Safe `./sw.js` registration scoped to `./` only on `https:` or `localhost`/`127.0.0.1` (graceful no-op on `file://`).
  - Complete path, offline, and documentation audit; enable GitHub Pages on `dg-code-source/rabab` and verify live URL.
- **Exit Gate:** Every item in Section 8 passes.
- **Commit & Push Checkpoint:** `Add offline service worker and finalize PWA polish` → push upstream to `origin/main`

---

## 8. Final Verification Checklist

- [ ] **Inc. 0 — Zero external dependencies & secrets:** Grep confirms no `http(s)://` asset/CDN URLs, no leading `/` local asset paths, and no hardcoded tokens.
- [ ] **Inc. 0–8 — Syntax & manifest checks:** Validate `manifest.json` JSON and check JS syntax across `audio-engine.js`, `shabads.js`, `app.js`, and `sw.js`.
- [ ] **Inc. 1 & 4 — Pitch accuracy tests:** Verify `Low`/`Medium`/`High` base frequencies, JI ratios, and fractional Karplus-Strong delay line tuning across all pads including `रें`.
- [ ] **Inc. 2 & 6 — Parser & deck tests:** Verify pre-loaded pieces, dynamic pad builder, Devanagari (`नि़`, `ध़`, `प़`, `सां`, `रें`, `ग॒`, `म॑`), English full/shorthand (`Sa Re Ga`, `S r G M M# P d N`), bars `|`, commas, holds `-`, lyric+swar alternating lines, swar-only lines, and invalid-input recovery.
- [ ] **Inc. 8 — Local & subpath serving:** Test both `http://localhost:8000/` and `http://localhost:8000/rabab/` to confirm `./` assets and `sw.js` register cleanly with zero 404s.
- [ ] **Inc. 8 — Offline reload:** Load once, go offline in DevTools/Android airplane mode, reload, and confirm UI + plucked audio + tanpura continue working.
- [ ] **Inc. 1–8 — Android Chrome UX checks:** Landscape & portrait layouts (zero clipping/scroll), instant first-tap audio unlock, warm woody pluck tone, smooth adjacent-pad meend glide, Wait-for-Me flow + gentle wrong-pad wobble, Demo playback sync & speed control, Tanpura toggle + Pitch retune, custom `.wav` upload + pitch slider + revert, Paste/Edit modal, Reset Audio recovery, and Add to Home Screen installability.

---

## 9. Audio Quality Upgrade

> **Rabab sound work paused 2026-12-28, not started in the app.** Harmonium was added as a second sound: `harmonium-samples.js`, `harmonium/`, and `_playHarmonium()` in `audio-engine.js`. Start with [AUDIO-NOTES.md](./AUDIO-NOTES.md) for findings, open questions and next steps.

Increments 0–8 are built. This section covers only the sound.

### 9.1 What is wrong today (measured)

Every pad from `प़` to `रें` was rendered in all three surs with both pluck variants at 48 kHz, then passed through an offline model of the graph in `_buildGraph()`, up to but not including the compressor.

| Finding | Measurement | Cause in `audio-engine.js` |
| --- | --- | --- |
| **Volume jumps between pads** | 21–29 dB spread across pads in each sur. Before the body stage it is only 5–6 dB. | Body IR: +25 dB at 196 and 312 Hz, −17 dB at 400 Hz |
| **Some pads sound like a plain hum** | Medium `रे` (311.8 Hz) and Low `म` (310.8 Hz) sit on the 312 Hz body mode. Their overtones are 30 dB or more below the fundamental. | Same |
| **Tone changes at random from pad to pad** | The seed alone moves the level of one note by 5–6 dB. | The excitation is one period of random noise, so each pitch gets different overtones |
| **Dull sound** | In most notes 95% of the energy is below about 1.5 kHz. | Several low-pass stages in series, ending at 2550 Hz |
| **Taraf cannot be heard** | 43–79 dB below the main string. | Low send gain, and Q of 26–34 rings for only about 0.1–0.3 s |
| **Likely distortion on loud pads** | Single notes peak at up to 3.7× full scale before the compressor. | Notes are normalized before the body stage; the 5 ms compressor attack lets the pluck through |
| **Likely delay on first tap** | A 12-pad preload blocks for about 72 ms on the development machine; phone not measured. Variant 1 is not preloaded, so it renders on the second tap of a pad. | `preload()` runs on the main thread inside `pointerdown` |

Tuning is good (within about 2 cents), so the delay-line pitch math stays as it is.

### 9.2 Increments

The order is by expected benefit. Each increment ends with the automated check and an ear check on the phone.

#### Increment 9 — Audio check script
- Turn the existing `tools/measure-engine.py` into a pass/fail check with the targets below. Keep it out of the `sw.js` asset list.
- Render every pad, sur and variant through the same body and filter chain. Report tuning, loudness, peak, overtone levels, decay and render time.
- Write before/after `.wav` files outside the repo for listening.
- **Exit gate:** reproduces the 9.1 figures on the current engine.

#### Increment 10 — Even body and loudness (biggest fix)
- Redesign the body IR: lower, broader modes that add colour to a flat direct path, with no deep cancellation. Remove the direct impulse from the IR, because `dryGain` already supplies it.
- Set each note's level from its loudness **after** the body stage, not from its raw peak.
- Set headroom for four overlapping notes plus tanpura. Use the compressor only as a safety limiter.
- Fade the old voice when the same pad is struck again, and cap the number of ringing voices.
- **Exit gate:** body response varies by at most 12 dB from 180 to 1500 Hz; pads within 3 dB of each other; variants within 1.5 dB; no clipping in a rendered four-note overlap with tanpura.

#### Increment 11 — Realistic pluck
- Replace the noise burst with a shaped pluck: a string displaced at a set position, softened by plectrum width, plus a small amount of noise for texture.
- Keep pluck position and brightness consistent across the range, varying smoothly with pitch.
- Replace linear interpolation in the string loop, which dulls each pitch by a different amount, with a tuned all-pass or higher-order interpolator.
- Give the paired strings a fast early decay and a longer quiet tail.
- Raise the final low-pass from 2550 Hz to about 4.5–5 kHz, adjusted by ear so it stays woody and not sitar-like.
- Use 3–4 subtle variants without immediate repeats. Make soft plucks darker, not just quieter.
- **Exit gate:** tuning within 3 cents; overtones 2–5 within 25 dB of the strongest partial on every pad, except nulls due to pluck position; no pad stands out when playing `सा`–`सां`.

#### Increment 12 — No render delay
- Render notes in a module Web Worker, current sur first, then the others. Fall back to small main-thread chunks.
- Begin at page load, before the first tap. This needs a fixed render rate, since `AudioContext` is created on the first gesture; the browser resamples if the device rate differs.
- Prepare all variants, and never synthesize inside a touch handler once ready.
- **Exit gate:** no synthesis during `pointerdown` after warm-up; no audible delay or glitch in fast tapping on the phone.

#### Increment 13 — Taraf, tanpura and space
- **Taraf:** ring for about 1.5–3 s, tuned to `सा`, `प` and the swars used in the shabad, at roughly 25–30 dB below the main string.
- **Tanpura:** replace the steady oscillator hum with a pre-rendered, looping `प सा सा सा़` pluck cycle with gentle jivari shimmer, one loop per sur.
- **Space:** add a short, quiet stereo room to the rabab only.
- **Exit gate:** taraf is noticeable when muted and unmuted but never masks the melody; the tanpura loop has no audible seam; no crackle on the phone with everything on.

#### Increment 14 — Recorded rabab samples (optional)
- Synthesis can become even, warm and convincing, but real recordings are the best route to a true rabab sound.
- Needs 5–6 dry single notes across the range, 2 takes each, self-recorded or with a verified CC0 licence. Record the source and licence in `README.md`.
- Shift each sample by at most 2–3 semitones, bypass the synthetic body, and match loudness to 9.2 targets. Keep the synth as fallback.
- Budget: about 1.5 MB in total, cached by `sw.js` for offline use.
- **Update 2026-12-28:** no free set of single rabab notes was found, and blends of CC0 guitar and banjo were tried and rejected by ear. This increment now needs a real player's recording with permission.
- **Exit gate:** preferred over the Increment 13 synth in a blind A/B on the phone; otherwise do not ship it.

### 9.3 Rules for every increment
- Change `audio-engine.js` and, where needed, `app.js`. No frameworks, build step or CDN.
- Bump `CACHE_NAME` in `sw.js` each time (currently `rabab-pwa-v6`), or installed phones keep the old sound. Add any new runtime file to `ASSETS`.
- Recheck meend, demo, custom `.wav`, sur change and Reset Audio.
- Ear check on both the phone speaker and headphones. The numeric targets are starting points; if they conflict with the ear check, the ear wins and the target is updated here.
