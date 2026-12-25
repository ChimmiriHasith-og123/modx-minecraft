# MODX Connect Architecture & Status

MODX Connect (`apps/modx-connect/`) is an optional, standalone **Tauri 2 + Rust + React TypeScript** desktop companion that bridges MODX web exports (`.modx.json` and `.mrpack`) with **Prism Launcher** on Windows.

## Why It Is Separate
- The MODX web app stays 100% functional independently via standard `.mrpack`, CurseForge-compatible ZIP, server setup ZIP, and manual install exports.
- No desktop runtime dependency is required to use MODX in a browser or PWA.

## Core Security Boundaries
- **URL Allowlist**: Only HTTPS URLs from `cdn.modrinth.com`, `edge.forgecdn.net`, `mediafilez.forgecdn.net`, `github.com`, and `objects.githubusercontent.com`.
- **Path Safety**: Rejects `..`, drive prefixes, absolute paths, backslashes, and null bytes.
- **Integrity**: Verifies SHA-512 / SHA-1 hashes whenever present in the manifest.
- **World Protection**: Downloads into `.modx-staging/`, never deletes or overwrites `saves/`, creates `.modx.bak` copies before replacing existing files, and rolls back on failure or cancellation.
- **No Arbitrary Shell Commands**: Manifests cannot execute commands; opening Prism Launcher checks only documented standard Windows executable paths.

## Version & Packaging
- **Version:** `0.1.0` (synchronized across `apps/modx-connect/package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, and HTTP User-Agent so MSI numeric-only prerelease rules pass while preserving both `nsis` and `msi` targets).

## Launcher Capability Matrix (Honest Status)
| Launcher | Platform | Status | Direct CLI Launch | Notes |
|---|---|---|---|---|
| **SKlauncher** | Windows | Guided / Experimental | No (manual-only) | Creator primary target; approved custom Game Directory supported; no undocumented CLI flags assumed |
| **Prism Launcher** | Cross-platform | Primary | Experimental (`-l`, `--server`) | Isolated instances, `instance.cfg`, `.mrpack` import |
| **Modrinth App** | Cross-platform | Supported | No | `.mrpack` import; launch inside Modrinth App |
| **CurseForge App** | Cross-platform | Guided | No | CurseForge-compat ZIP; cross-provider mapping may be needed |
| **ATLauncher** | Cross-platform | Guided | No | `.mrpack` import via UI |
| **Official Minecraft Launcher** | Cross-platform | Manual-only | No | Use Manual Install ZIP + separate Game Directory |
| **PojavLauncher** | Android | Manual-only | Unavailable | Android scoped-storage guide only; no Android APK claimed |
| **MJ Launcher** | Android | Manual-only | Unavailable | Android scoped-storage guide only; no Android APK claimed |

## Build & Testing Status
- **Source & unit tests written**: `apps/modx-connect/src-tauri/src/{security,detector,library,doctor,manifest,installer,main}.rs` and React frontend `apps/modx-connect/src/App.tsx`.
- **CI workflow**: `.github/workflows/modx-connect.yml` produces **unsigned experimental** Windows NSIS + MSI artifacts via `windows-latest`.
- **Deep link actions**: `play-solo`, `play-friends`, `install`, `update`, `repair`, `open-instance`.
- **Unverified inside this container**: `rustc` / `cargo` are not installed in this Linux preview container, so native compilation, Windows installer packaging, Android device checks, and live Minecraft gameplay launch tests have **not** been executed here.
