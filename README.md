<div align="center">
  <img src="public/icon.svg" alt="MODX Logo" width="72" height="72" />
  <h1>MODX — Minecraft Modding. Without Limits.</h1>
  <p><strong>Created by Hasith Chimmiri (CreativeOG123)</strong></p>
  <p>
    Open-source, local-first Minecraft Java Edition modding platform featuring live Modrinth v2 and CurseForge v1 discovery, deterministic dependency solving, crash diagnostics, hardware optimization, multiplayer sync splitting, and reproducible <code>.mrpack</code> exports.
  </p>
  <p>
    <em>Current release: <code>v0.1.0-beta</code> · License: MIT (original source code)</em>
  </p>
</div>

---

## Overview

MODX runs as a web application and installable Progressive Web App (PWA) backed by a lightweight Express server that proxies third-party APIs safely server-side. All modpacks, favorites, collections, Recall history, and settings stay privately in your browser's IndexedDB—no forced accounts or subscriptions.

### Official Mascot — OG Developer Edition

<p align="center">
  <img src="public/assets/aistudio/image_48d1fa51.png" alt="OG Developer Edition mascot concept" width="220" />
</p>

MODX uses an emerald green interface across core workflows. The purple-and-gold **Creator** crown link in the header opens `/creator`, a dedicated, non-intrusive profile for **Hasith Chimmiri (CreativeOG123)** and the interactive **OG Developer Edition** mascot (complete with crown wobble, cartoon bonk, tumble, headphone adjust, sleeping desk mode, and downloadable 64×64 Minecraft skin).

---

## Features & Honest Platform Distinction

| Area | Status | Notes |
|---|---|---|
| **Browser / Web App** | Verified | Full local-first workspace powered by IndexedDB |
| **PWA Installability** | Verified | Web App Manifest, service worker, offline shell |
| **Self-Hosted Server** | Verified | Node.js 20+ (`npm run setup` / `npm run dev` / `npm start`) or Docker |
| **Modrinth API v2** | Verified | Live search, project details, versions, dependency graph, rate-limit headers |
| **CurseForge API v1** | Optional key | Requires server-side `CURSEFORGE_API_KEY`; disabled cleanly if unset |
| **Deterministic Solver (`@modx/core`)** | Verified | Recursive solving, cycle handling, pinning, backtracking, `.mrpack` export |
| **AI Builder & Guide Assistant** | Optional key | Server-side Gemini (`GEMINI_API_KEY`); non-AI workflows work without it |
| **MODX Doctor & Server Doctor** | Verified | Crash log diagnosis, PII redaction, Spark `?raw=1` JSON parser, manual metrics, performance guide |
| **MODX Boost, Sync & Hosting Hub** | Verified | Hardware presets, client/server split, verified host registry (FalixNodes, Aternos, exaroton, Minehut, Pterodactyl, Self-Hosted) |
| **Play & Export (`Play Solo` / `Friends`)** | Verified | `.mrpack`, `.modx.json`, CurseForge-compat ZIP, Manual ZIP, Server ZIP, Aternos checklist |
| **Accounts & Cloud Sync (`/auth`)** | Requires config | Honest guest-only mode until Firebase Auth/Firestore is configured |
| **MODX Connect (`apps/modx-connect/`)** | Ready for CI / device test | Tauri 2 + Rust + React app (`v0.1.0`) for Windows (NSIS/MSI, SKlauncher/Prism/Modrinth/CurseForge/ATLauncher) & Android (debug-signed ARM64 APK, MJ Launcher/PojavLauncher), Full Studio tab, and safe GitHub Releases updater; see [docs/MODX_CONNECT.md](docs/MODX_CONNECT.md) |

---

## Quick Start (GitHub Installation)

### Prerequisites
- **Node.js 20 or newer** (Node 22 LTS recommended)
- **npm** (bundled with Node.js)

### Option 1 — Cross-Platform Setup Script (Recommended)
```bash
git clone <your-repo-url>
cd <repo-folder>
npm run setup
npm run dev
```
Then open **http://localhost:3000** in your browser.

### Option 2 — Windows One-Click Launcher
Double-click **`Start MODX.bat`** after cloning. It verifies Node.js/npm, runs the setup helper, displays the local URL, and keeps error messages visible if anything needs attention.

### Option 3 — Production Build
```bash
npm run build
NODE_ENV=production npm start
```
On Node 20 without native TypeScript stripping, run:
```bash
NODE_ENV=production npx tsx server.ts
```

### Option 4 — Docker (Optional)
```bash
docker compose up --build
```
Then open **http://localhost:3000**.

---

## Optional Environment Configuration

Copy `.env.example` to `.env` (automatically done by `npm run setup`). All API keys remain strictly server-side and are never bundled into browser code.

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | No | Server port (defaults to `3000`) |
| `CURSEFORGE_API_KEY` | No | Enables live CurseForge v1 search & metadata |
| `GEMINI_API_KEY` | No | Enables server-side AI Pack Architect, Guide Assistant, and optional redacted log review |
| `GITHUB_REPO` | No | Optional `owner/repo` slug for live GitHub repository stats on `/about` |
| `VITE_FIREBASE_*` | No | Not yet wired into client SDK; see `/api/auth/status` for current guest-only status |

Never commit `.env` files or real API keys.

---

## Interface Sounds & Accessibility
- Subtle Web Audio synthesized interface sounds are **enabled by default at 25% master volume** for new installations.
- Web Audio automatically unlocks on your first click, tap, or key press, respecting browser autoplay rules.
- Click the **speaker icon in the header** anytime to mute/unmute instantly; saved mute choices are preserved.
- Cooldowns prevent rapid hover spam, and `prefers-reduced-motion` is respected across transitions and mascot animations.

---

## Scripts
- `npm run setup` — Check Node 20+, install dependencies if missing, create `.env`, report optional key status
- `npm run dev` — Run Express + Vite dev server on port 3000
- `npm run build` — Build production frontend bundle to `dist/`
- `npm start` — Run server (`node server.ts` on Node 22+, or `npx tsx server.ts`)
- `npm run test` — Run Vitest unit test suite
- `npm run lint` — TypeScript check (`tsc --noEmit`)

---

## Attribution & License

Original source code is licensed under the **MIT License** — see [LICENSE](LICENSE).

**Creator & Lead Developer of MODX:** [Hasith Chimmiri (CreativeOG123)](/creator)

MODX is an independent open-source project and is not affiliated with, endorsed by, or officially connected to Minecraft, Mojang Studios, Microsoft, Modrinth, or CurseForge. Third-party mod metadata, icons, and downloads remain subject to their respective creators' and providers' licenses.
