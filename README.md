# WISHME — Holographic New Year 2027

An interactive New Year celebration site: a holographic 3D stage, live fireworks,
synthesized music, a countdown, dress-up studio, VR/WebXR mode, QR-shared wish
cards and a live cards gallery backed by Firebase.

## Tech stack

- React 19 + TypeScript, built with Vite 8
- Tailwind CSS 4 (`@tailwindcss/vite`)
- three.js for the holographic stage
- Firebase Auth + Firestore for the live cards gallery and admin controls
- `vite-plugin-pwa` for installable offline support

## Requirements

- Node.js 20+ (tested on Node 24)
- npm 10+, or [Bun](https://bun.sh) 1.5+ (the repo ships a `bun.lock`)

## Getting started

```bash
git clone https://github.com/metooa179/wishme.git
cd wishme
npm install          # or: bun install
npm run dev          # http://localhost:3000
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the dev server on port 3000 (host `0.0.0.0`) |
| `npm run build` | Production build into `dist/` (also generates the service worker) |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Type-check with `tsc --noEmit` |
| `npm run clean` | Remove `dist/` and `server.js` |

## Configuration

Firebase is configured through `firebase-applet-config.json`, which is committed
because the web API key is a public client identifier. Access to data is enforced
by `firestore.rules`, so keep those rules in sync with any schema change.

There is no other required environment variable. `GEMINI_API_KEY` and `APP_URL`
in `.env.example` are only needed if you add server-side AI calls.

## Deployment

The build is a static bundle, so any static host works. Serve `dist/` and rewrite
unknown paths to `index.html`.

To host on GitHub Pages under a repository subpath, set the base path before
building, because the app is served from `/<repo>/`:

```bash
npx vite build --base=/wishme/
```

Then publish `dist/` (for example with `gh-pages -d dist`). A custom domain or a
user site (`<user>.github.io`) needs no base override.

## Project layout

```
src/
  App.tsx              page composition, hero, countdown, global state
  components/          stage, fireworks, cards gallery, studio, modals
  audio/               Web Audio synthesized music and reel audio
  services/cloudSync.ts Firestore reads/writes for cards, pages, config
  utils/               export (poster/reel/VR), QR parsing, image helpers
  types.ts             presets, themes, dress and card types
public/                PWA icons and static assets
firestore.rules        security rules for every collection
```
