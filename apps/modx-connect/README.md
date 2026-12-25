# MODX Connect (Experimental Desktop Companion)

MODX Connect is a lightweight, standalone **Tauri 2 + Rust + React TypeScript** desktop companion for the MODX ecosystem. It bridges exported `.modx.json` and `.mrpack` manifests with existing installed Minecraft launchers — starting with **Windows** and **Prism Launcher**.

MODX Connect does **not** rebuild Minecraft, replace launchers, bypass authentication/ownership, or execute arbitrary manifest commands.

## Status

- **Phase**: Experimental source workspace (unsigned builds)
- **Supported target**: Windows 10/11 + Prism Launcher (`%APPDATA%\PrismLauncher\instances`) + manual instance directory selection
- **Build environment note**: Rust (`rustc`/`cargo`) is not installed inside the web preview container, so native compilation, Windows installer packaging, and live Minecraft gameplay launch tests were **not** executed there. Run the GitHub Actions workflow `.github/workflows/modx-connect.yml` or build locally on Windows with Rust + WebView2.

## Security Guarantees

- Only HTTPS download URLs from authorized hosts (`cdn.modrinth.com`, `edge.forgecdn.net`, `mediafilez.forgecdn.net`, `github.com`, `objects.githubusercontent.com`) are permitted.
- Relative archive paths are strictly validated against traversal (`..`, drive letters, absolute paths, null bytes).
- Files are downloaded into a staging folder, verified by SHA-512 / SHA-1 hash when provided, and committed only after verification.
- Existing instance worlds are never overwritten without backup; failed installations roll back cleanly.
- Zero arbitrary shell/command execution from manifests.

## Local Build (Windows)

```bash
cd apps/modx-connect
npm ci
npm run tauri build
```

Prerequisites: Node.js 22+, Rust stable toolchain (MSVC), WebView2 runtime. The repository folder/name must **not** end with a trailing period (`.`), as Windows NTFS disallows trailing periods in directory names and breaks `actions/checkout@v4`.

---

Created by **Hasith Chimmiri (CreativeOG123)** — Creator & Lead Developer of MODX.
