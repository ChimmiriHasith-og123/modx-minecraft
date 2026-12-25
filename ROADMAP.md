# MODX Roadmap

## Completed (v2.0.0-rc1)
- [x] Live Modrinth v2 catalog integration with caching & rate-limit awareness
- [x] Unified CurseForge v1 server adapter & verified cross-provider duplicate grouping
- [x] Deterministic backtracking dependency resolver with non-semver version support
- [x] Contextual Add-to-Pack preview drawer & Undo buffer
- [x] Interactive zoom/pan SVG Dependency Graph & accessible table view
- [x] MODX Journey & Guide (adaptive roadmap, offline HTML, `modx.guide.json`, vanilla datapack export)
- [x] MODX Recall (local history, familiarity tags, notes, collections, privacy controls)
- [x] 9 dynamic biome themes, performance modes & opt-in Web Audio sound engine
- [x] Downloadable Modpack Presentation Card PNG

## Planned / Requires External Infrastructure
- [ ] **Native MODX Companion Mod JAR** (Fabric/NeoForge/Forge via separate Gradle/Java toolchain) for automatic in-game advancement tracking and custom GUI overlay
- [ ] **Live CurseForge CI Verification** (requires licensed `CURSEFORGE_API_KEY` secret in CI environment)
- [ ] **Real-World Minecraft Launch Matrix** (automated headless launch verification against Prism/Modrinth launchers)
- [ ] **Optional Cloud Sync & Team Workspaces** (only with explicit user opt-in; local-first remains default)
- [ ] **Expanded Community Compatibility Rules DB** (community-submitted evidence-backed PRs)
