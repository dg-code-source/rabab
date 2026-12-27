# Gurbani Rabab Practice (Offline PWA)

A lightweight, offline-capable Progressive Web App built with plain HTML, CSS, and vanilla JavaScript (no frameworks, no build tools, no external CDNs) to help beginners learn and practice Gurbani shabads on Android with a warm, woody rabab-like plucked sound.

## Live Hosting (GitHub Pages)

- Repository: `https://github.com/dg-code-source/rabab`
- Target URL: `https://dg-code-source.github.io/rabab/`

To enable GitHub Pages:
1. Open repository **Settings** → **Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose branch `main` and folder `/ (root)`, then click **Save**.
4. Wait about a minute and open `https://dg-code-source.github.io/rabab/` on Android Chrome.
5. Tap the browser menu (`⋮`) → **Add to Home Screen** (or **Install app**) to use offline.

## Local Testing

Serve the repository root with any static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/` in your browser. All paths are relative (`./`) so the app also works under any repository subpath such as `/rabab/`.

## Plan

See [PLAN.md](./PLAN.md) for the full architecture and incremental implementation plan.
