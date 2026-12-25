# MODX Connect (Windows & Android)

MODX Connect is the unified **Tauri 2 + Rust + React TypeScript** companion for the MODX ecosystem. It validates `.modx.json` and `.mrpack` manifests, downloads verified files with resumable HTTP Range support and SHA-512 caching, preserves existing worlds, and dispatches every Play action through an extensible **Launcher Adapter Registry** (never defaulting to an unavailable Prism Launcher).

## Supported Launcher Adapters

| Launcher | Platform | Package / Format | Automation Level |
| --- | --- | --- | --- |
| **SKlauncher** | Windows | `launcher_profiles.json` + `--workDir` | Auto-detection, safe non-destructive profile merge (when closed), opens SKlauncher cleanly |
| **Prism Launcher** | Cross-platform | `instance.cfg` + `.mrpack` | Auto-detection, isolated instance, documented `-l` & `--server` CLI launch |
| **Modrinth App** | Cross-platform | `.mrpack` | Auto-detection & guided handoff |
| **CurseForge App** | Cross-platform | CurseForge ZIP | Auto-detection & guided handoff |
| **ATLauncher** | Cross-platform | `.mrpack` | Auto-detection & guided handoff |
| **Official Minecraft Launcher** | Cross-platform | `launcher_profiles.json` | Manual-only / isolated Game Directory |
| **MJ Launcher** | Android | `git.artdeell.mjlaunch` | `.mrpack` share handoff + standard Android launch intent (`ModxLauncherBridge.kt`) |
| **PojavLauncher** | Android | `net.kdt.pojavlaunch` | `launcher_profiles.json` compatibility + standard Android launch intent (`ModxLauncherBridge.kt`) |

## Security & Honesty Principles

- Never invents undocumented CLI flags or Android intents.
- Never bypasses Android scoped storage or requests `MANAGE_EXTERNAL_STORAGE`.
- Never collects Minecraft passwords or redistributes third-party JARs.
- Always distinguishes opening a launcher window from confirming Minecraft booted (`launch_confirmed: false`).
- Always backs up `launcher_profiles.json` to `launcher_profiles.json.modx.bak` before non-destructive merging.

## Builds (GitHub Actions)

Workflow: `.github/workflows/modx-connect.yml`
- **Windows:** Unsigned NSIS (`.exe`) and MSI (`.msi`) installers (`v0.1.0`).
- **Android:** Unsigned arm64 `.apk` initialized via Tauri 2 Android + `android-bridge/`.

> Physical Windows launch tests (SKlauncher/Prism) and physical Android device tests (MJ Launcher/PojavLauncher) remain required before claiming runtime automation is verified.
