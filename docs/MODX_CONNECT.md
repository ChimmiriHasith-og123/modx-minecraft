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

## Build & Testing Status
- **Source & unit tests written**: `apps/modx-connect/src-tauri/src/{security,manifest,installer,main}.rs` and React frontend `apps/modx-connect/src/App.tsx`.
- **CI workflow**: `.github/workflows/modx-connect.yml` produces **unsigned experimental** Windows artifacts via `windows-latest`.
- **Unverified inside this container**: `rustc` / `cargo` are not installed in this Linux preview container, so native compilation, Windows installer packaging, and live Minecraft gameplay launch tests have **not** been executed here.
