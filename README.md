# AURA LOG OS — 100% Offline, On-Device Psychological Voice Brain

A single-file React PWA (`src/App.tsx`) that turns your spoken daily dump into a psychological
diagnostic dashboard — **with zero external APIs, zero cloud calls, and zero telemetry.**
Everything (speech-to-text, vocal DSP, NLP root-cause analysis, memory scoring, the 365-day
pattern graph) runs locally on your device.

## Feature map (all inside `src/App.tsx`)

| Layer | Implementation |
| --- | --- |
| Real-time vocal biomarkers | `AudioContext` + `AnalyserNode`, 60 fps RMS/frequency sampling → energy, variance, pause ratio |
| Living Fluid Orb | 3 rotating plasma rings + amp-reactive core; Cyan=Calm, Emerald=Peak Flow, Amber=Stress, Violet=Fatigue |
| Speech-to-text | Native `SpeechRecognition` (en-US, continuous+interim) with full fallbacks |
| Fallbacks | `⚡ Simulate Realistic Day Dump` + `⌨️ Type / Paste Routine` — app works even with zero mic permissions |
| Local NLP brain | `analyzeEntryLocally()` — time-slot extraction (subah/dopahar/shaam/raat), same-day causal chains, cognitive bias mirror (all-or-nothing, external locus, decision fatigue, dopamine loop) |
| Memory scoring | Yesterday's promises vs today's transcript, stemmed matching + negation-aware recall + filler density penalty |
| Pattern graph | `localStorage` (`aura_offline_db_v1`) indexed by weekday / day-of-month / MM-DD → weekly loops + 1-year-ago comparison |
| Morning briefing | Script generated on-device, spoken via native `speechSynthesis` |
| PWA | Blob-URL manifest + service worker (`public/sw.js`) + `beforeinstallprompt` → installable, fully offline |

On first load it auto-seeds 6 realistic historical entries (Yesterday, 3 days ago, same weekday
last week, 15 days ago, 6 months ago, 1 year ago today) so every engine has data immediately.

## Run locally

```bash
npm install
npm run dev        # dev server
npm run build      # type-checks (tsc) + production build to dist/
npm run preview    # serve the production build
```

## Deploy to GitHub Pages (installable offline app)

1. Create a repo and push this project.
2. Build: `npm run build` (the Vite config already uses `base: './'`, so it works from a project subpath).
3. Publish `dist/` — easiest via GitHub Actions:

```yaml
# .github/workflows/deploy.yml
name: Deploy
on: { push: { branches: [main] } }
permissions: { contents: read, pages: write, id-token: write }
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with: { path: dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment: github-pages
    steps:
      - uses: actions/deploy-pages@v4
```

4. Repo → Settings → Pages → Source: **GitHub Actions**.
5. Open the site on Android Chrome → **Install App / Add to Home Screen** → launches fullscreen
   with no browser chrome and works with airplane mode on.

> Note: the in-sandbox Arena preview runs in a locked iframe (no storage/mic permissions), so
> `localStorage` transparently falls back to in-memory storage and the mic path shows its visual
> simulation — the `⚡ Simulate` and `⌨️ Type/Paste` flows always work. Once deployed/opened as a
> real origin, full persistence, mic capture, and live speech recognition activate automatically.
