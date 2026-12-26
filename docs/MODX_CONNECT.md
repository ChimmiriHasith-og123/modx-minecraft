# MODX Connect — Architecture, Compatibility & Release Guide

MODX Connect (`apps/modx-connect/`) is the standalone **Tauri 2 + Rust + React TypeScript** companion for the MODX ecosystem on **Windows** and **Android**. It installs verified `.modx.json` and `.mrpack` modpacks, respects your preferred Minecraft launcher, embeds the optional **Full MODX Studio** web interface, and checks official GitHub Releases safely.

## Why It Stays Modular
- The MODX web app works 100% independently in any browser or PWA using standard `.mrpack`, CurseForge-compatible ZIP, server setup ZIP, and manual install exports.
- API keys (`CURSEFORGE_API_KEY`, `GEMINI_API_KEY`) stay strictly server-side. Inside MODX Connect's **Full MODX Studio** tab, you point to your `https://` or `http://localhost:3000` MODX server rather than bundling secrets inside desktop or mobile binaries.

## Core Security & Data-Safety Safeguards
- **Download Source Allowlist**: Downloads only over HTTPS from `cdn.modrinth.com`, `edge.forgecdn.net`, `mediafilez.forgecdn.net`, `github.com`, and `objects.githubusercontent.com`.
- **Path Safety & Staging**: Rejects `..`, drive prefixes, absolute paths, backslashes, and null bytes. Downloads stage into `.modx-staging/` before committing.
- **Integrity & Cache Reuse**: Verifies SHA-512 / SHA-1 digests when provided and reuses verified files from a shared SHA-512 cache across modpacks.
- **World & Profile Protection**: Never overwrites `saves/`, backs up modified launcher profile JSON as `.modx.bak`, and rolls back cleanly on cancellation or failure.
- **Safe Update Checking**: Queries `api.github.com/repos/<owner>/<repo>/releases/latest` only for validated `owner/repo` slugs, filters links to `github.com` / `objects.githubusercontent.com`, and **never auto-installs unverified binaries**. Your modpacks, worlds, launcher preferences, and download cache stay preserved across updates.
- **Android Scoped Storage**: Never requests `MANAGE_EXTERNAL_STORAGE`. Uses explicit `<queries>` visibility plus standard `ACTION_VIEW` / `ACTION_SEND` intents with `content:` / `file:` validation.

## Version & Packaging
- **Version:** `0.1.0` (synchronized across `apps/modx-connect/package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` so Windows MSI/NSIS packaging rules pass cleanly).
- **Windows Artifacts** (`jobs.build-windows` in `.github/workflows/modx-connect.yml`): Unsigned **NSIS** (`.exe`) and **MSI** installers built on `windows-latest`.
- **Android Artifact** (`jobs.build-android` in `.github/workflows/modx-connect.yml`): **Debug-signed ARM64 APK** (`aarch64`) built with `android-actions/setup-android@v4`, `cmdline-tools;latest`, `platform-tools`, `platforms;android-34`, `build-tools;34.0.0`, and `ndk;27.0.12077973`, then verified with `apksigner`.

## Launcher Compatibility Matrix (Honest Status)
| Launcher | Platform | Status | Profile / Import Automation | Direct Launch | Notes |
|---|---|---|---|---|---|
| **SKlauncher** | Windows | Supported (primary Windows option) | Non-destructive `launcher_profiles.json` merge + `.modx.bak` backup | Guided / `--workDir` where supported | Checks running process before profile edits; never assumes undocumented flags |
| **Prism Launcher** | Cross-platform | Supported | Isolated instances + `instance.cfg` + `.mrpack` import | Experimental (`-l`, `--server`) | Only used when installed or explicitly selected |
| **Modrinth App** | Cross-platform | Supported | `.mrpack` import | Inside Modrinth App | Keeps authentication inside Modrinth App |
| **CurseForge App** | Cross-platform | Guided | CurseForge-compatible ZIP | Inside CurseForge App | Cross-provider mapping may be needed |
| **ATLauncher** | Cross-platform | Guided | `.mrpack` import via UI | Inside ATLauncher | Preserves existing ATLauncher profiles |
| **Official Minecraft Launcher** | Cross-platform | Manual-only | Manual ZIP + separate Game Directory | Inside Official Launcher | Documentation-only guide where direct import is unavailable |
| **MJ Launcher** | Android | Experimental (pending physical device test) | `ACTION_VIEW` / `ACTION_SEND` `.mrpack` handoff (`git.artdeell.mjlaunch`) | Standard Android launch intent | Requires physical Android test; keep 2–3 GB RAM free |
| **PojavLauncher** | Android | Experimental (pending physical device test) | Guided `.mrpack` handoff (`net.kdt.pojavlaunch`) | Standard Android launch intent | Test without heavy desktop shaders first |

## Android Bridge Integration
- Kotlin bridge source: `apps/modx-connect/android-bridge/ModxLauncherBridge.kt`
- Manifest snippet reference: `apps/modx-connect/android-bridge/AndroidManifest.modx.xml`
- During CI, `.github/workflows/modx-connect.yml` injects `android.permission.INTERNET`, `<queries>` visibility for `net.kdt.pojavlaunch` and `git.artdeell.mjlaunch`, the `modx://connect` deep-link filter, and `ACTION_VIEW` / `ACTION_SEND` filters for `.mrpack` and `.modx.json`, then validates XML syntax before compiling the ARM64 debug APK.

## Multiplayer & Server Export Distinction
- **Ready-to-Run Exports**: Client `.mrpack` archives and verified server modpacks containing resolved downloadable server mods.
- **Documentation-Only / Guided Exports**: Aternos checklists and manual install guides where host platforms restrict direct file uploads.

## Installation & Testing
1. **Windows**: Download the unsigned NSIS `.exe` or `.msi` artifact from GitHub Actions (`modx-connect.yml`), run SmartScreen "More info → Run anyway" only if you trust the build, choose your preferred installed launcher during onboarding, and approve your instances folder.
2. **Android (ARM64)**: Download the debug-signed APK artifact (`modx-connect-android-arm64-debug-apk`), enable "Install unknown apps" for your file manager/browser on your test device, install, and confirm MJ Launcher or PojavLauncher appears under **Launchers & Java**.
3. **Update Checks**: Open **Settings → Application Updates**, enter your GitHub repository (`owner/repo`), and click **Check for Updates**. Downloads open on GitHub for manual review.

## Troubleshooting & Known Limitations
- **Launcher not detected**: Click **Locate** next to any desktop launcher inside **Launchers & Java** to select its executable manually.
- **Android launch reports "pending confirmation"**: Android only confirms the intent was accepted; MODX intentionally never fakes "Minecraft running" status.
- **Low-memory crashes on mobile**: Leave 2–3 GB of device RAM free for Android OS and test modpacks without heavy desktop shaders first.
- **SmartScreen / Play Protect warnings**: Community CI builds use unsigned Windows installers and a debug-signed Android APK rather than commercial signing certificates.
- **Environment verification note**: This web build container has no `rustc`/`cargo`, Windows toolchain, or Android SDK. Rust unit tests, Windows NSIS/MSI packaging, Android APK compilation, and physical Windows/Android gameplay verification must be executed via GitHub Actions and real devices.

---
**Created by Hasith Chimmiri (CreativeOG123)** — Not affiliated with Mojang, Microsoft, SKlauncher, Prism Launcher, PojavLauncher, or MJ Launcher.
