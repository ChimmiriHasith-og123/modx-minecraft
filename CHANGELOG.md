# Changelog

All notable changes to MODX are documented in this file.

## [0.1.0-beta] — 2026-12-25 (Stabilization Pass)

**Created by Hasith Chimmiri (CreativeOG123)**

### Fixed & Stabilized
- **MODX Connect MSI Packaging Version Fix**: Changed MODX Connect version from `0.1.0-alpha.1` to `0.1.0` across `apps/modx-connect/package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, and `src-tauri/src/installer.rs` User-Agent (matching `Cargo.toml`) to satisfy Windows MSI numeric-only prerelease rules while keeping both `nsis` and `msi` targets.
- **Search & Discovery Performance**: Added server- and client-side stale-while-revalidate caching with `X-Cache` / `Server-Timing` headers, tighter 6.5s search timeouts, in-flight request deduplication, progressive concurrent Modrinth + CurseForge rendering, non-flashing pagination, `sessionStorage` filter/scroll restoration, idle next-page prefetching, and `decoding="async"` thumbnails.
- **Launcher Capability Registry & Manual Install Wizard**: Added `SKlauncher` (Windows), `PojavLauncher` (Android), and `MJ Launcher` (Android) with honest capability statuses, added the `open-instance` deep-link action, added an interactive Windows/Android **Manual Installation Wizard** inside **Play & Export** and **My Modpacks**, and added Android RAM/renderer/scoped-storage notes in **MODX Boost**.
- **Export Transparency**: Added empty-modpack warnings (still permitting intentional vanilla/loader-only exports), honest export classification labels, and manifest-derived `README-FIRST.md` guides inside Manual Install ZIP and Server Package ZIP exports.

### Added (2026-12-24)
- **Universal Project Workspace & Quick Create (`+`) Menu**: Header `+` menu for Custom modpack (minimal Name/MC/Loader form), AI-generated modpack, Import existing modpack, and Multiplayer server project; new Studio tabs for **Worlds & Assets** (safe local ZIP inspection for worlds, data packs, resource packs, and shaders with priority reorder) and **Hosting**, plus Simple/Advanced view toggle.
- **Unified Play & Export Flow (`PlayExportModal`)**: Clean **Play Solo** vs **Play With Friends** first choice with `.mrpack`, `.modx.json` (MODX Connect handoff), CurseForge-compatible ZIP, manual install ZIP, matching client + dedicated server exports, uncertain-env flagging, and tailored post-export setup guides.
- **Hosting Hub (Verified Official Docs)**: Capability matrix and manual server profile editor for **FalixNodes**, **Aternos**, **exaroton**, **Minehut**, **Pterodactyl Panel (Generic)**, and **Self-Hosted**, with explicit **MCSRVR** non-identification note, honest resource estimates, and hosting-aware AI Builder planning (`serverProfile` in `/api/ai/plan-pack`).
- **Server Doctor & Performance Intelligence (`DoctorPage`)**: Sub-tabs for **Crash Logs**, **Server Doctor & Performance** (real Spark `?raw=1` JSON parser, manual measured metrics, server log clues, zero fabricated telemetry), and **Performance Guide** (beginner/advanced knowledge base).
- **MODX Connect Desktop Companion Workspace (`apps/modx-connect/`)**: Standalone experimental Tauri 2 + Rust + React TypeScript workspace targeting Windows + Prism Launcher with HTTPS allowlist, path-traversal guard, SHA-512/SHA-1 checks, staging/backup/rollback, cancel/retry, and `.github/workflows/modx-connect.yml` (unsigned experimental builds; Rust toolchain not available in web container).
- **Permanent Header Creator Link & Cinematic `/creator` Transition**: Compact purple-and-gold crown `"Creator"` link right beside the MODX logo (desktop + mobile touch target), session-aware skippable emerald→purple/gold intro, `Person` & `ProfilePage` JSON-LD structured data, exact return-route and scroll-position restoration, ambient particles, funny OG gag buttons (Bonk, Catch Crown, Tumble, Headphones, Celebrate), and updated Developer Desk controls.
- **Developers Section Card**: Added creator attribution card in Developer Center linking to `/creator`.
- **Interface Sounds Enabled by Default**: Subtle Web Audio cues now default to enabled at 25% master volume for new installs with automatic first-interaction unlock, 120ms hover cooldown, header Master Mute toggle, and preserved mute choices for returning users.
- **Honest Authentication Interface (`/auth` + Header Account Menu)**: Full UI for Sign in, Sign up, Password reset, Email verification, password visibility toggle, validation, OAuth provider buttons, data deletion info, and Guest mode backed by live `GET /api/auth/status`—never fakes login or cloud sync.
- **Dismissible Continue Card (`OverviewPage`)**: Validated `"Continue where you left off"` banner shown only when a real resumable modpack, AI draft, or guide milestone exists, with persistent dismissal.
- **Easy GitHub Installation**: Added cross-platform `scripts/setup.mjs` (`npm run setup`), `Start MODX.bat` Windows launcher, optional `Dockerfile`, `docker-compose.yml`, and `.dockerignore`.
- **Release Readiness & Attribution**: Updated `LICENSE`, `README.md`, `package.json` (`0.1.0-beta`), and added `RELEASE_READINESS.md` plus `tests/release.test.ts`.

### Earlier Beta Milestones (formerly `2.0.0-rc1`)
- **Unified Multi-Provider Ecosystem**: Live Modrinth v2 and server-side CurseForge v1 integration with verified cross-provider duplicate grouping.
- **Global Command Palette (`Ctrl+K` / `Cmd+K`)** and **Contextual Add-to-Pack Drawer**.
- **Interactive SVG Dependency Graph**, backtracking resolver, and Undo toast support.
- **MODX Journey & Guide**, portable `modx.guide.json`, HTML-escaped offline export, and vanilla datapack generator.
- **MODX Recall (`My Mods`)**, 9 biome themes, downloadable 1200×630 pack PNG card, and OG mascot SVG + 64×64 Minecraft skin generator.
- **MODX Doctor** drag-and-drop analyzer, PII redaction, and `.md`/`.json` report exports.

### Known Limitations
- Firebase Authentication and cross-device cloud sync are unconfigured by default (guest local-first IndexedDB mode is active).
- Native desktop Minecraft launching and Java Companion JAR integration are not yet implemented.
- Windows/macOS native launcher execution has not been tested in this Linux build environment.
