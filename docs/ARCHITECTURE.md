# MODX Architecture

## High-Level Layers

1. **`packages/core/` (Framework-Agnostic Engine)**
   - Zero dependency on React, browser DOM, or AI SDKs.
   - `schemas.ts`: Zod schemas & canonical domain types (`Modpack`, `PackModEntry`, `ModProjectSummary`, `ModVersion`).
   - `providers.ts`: CurseForge v1 normalization (game ID `432`), verified cross-provider duplicate detection (`slug + author`), restricted-download metadata preservation.
   - `resolver.ts`: Deterministic backtracking dependency resolver supporting non-semver strings, circular dependencies, pinned versions, loader/MC checks, and cross-provider duplicate alerts.
   - `knowledge.ts`: Knowledge Engine for "How to Play" guides, adaptive branching roadmaps, JEI/REI/EMI/Patchouli/FTB Quests detection, `modx.guide.json` bundle validation, HTML-escaped offline exports, and safe vanilla datapack generation.
   - `exporters.ts`: `.mrpack` archive builder, lockfile generator, universal/CurseForge manifests, and datapack ZIP packager.
   - `compatibilityDb.ts`: Evidence-backed community compatibility rule evaluator.
   - `doctor.ts` / `importers.ts` / `redaction.ts`: Offline crash diagnosis, safe archive inspection with path-traversal protection, and privacy redaction.

2. **`server.ts` (Express Backend Proxy & AI Gateway)**
   - Proxies Modrinth v2 (`/api/modrinth/*`) and CurseForge v1 (`/api/curseforge/*`) with strict allowlists, TTL caching, and independent error isolation (`/api/unified/search`).
   - Keeps `GEMINI_API_KEY` and `CURSEFORGE_API_KEY` strictly server-side.
   - Provides rate-limited, Zod-validated AI routes using `@google/genai` Interactions API (`gemini-helium`, `store: false`): `/api/ai/plan-pack`, `/api/ai/edit-pack`, `/api/ai/diagnose`, and `/api/ai/guide-assistant`.

3. **`src/` (React 19 + Vite + Tailwind v4 Frontend)**
   - Local-first IndexedDB persistence (`src/lib/storage.ts`) with schema v2 migration.
   - Centralized `WorkspaceContext` exposing Undo buffer, Recall history, Command Palette (`Ctrl+K`), contextual `AddToPackDrawer`, notification center, 9 biome themes, and opt-in Web Audio sound engine (`src/lib/sound.ts`).
   - Lazy-loaded feature pages including `ExplorePage`, `StudioPage` (with interactive SVG `DependencyGraph`), `GuidePage`, `MyModsPage`, `AIBuilderPage`, `DoctorPage`, `BoostPage`, `SyncPage`, `ComparePage`, `DownloadsPage`, `SettingsPage`, and `DeveloperPage`.

## Security & Trust Boundaries
- All client API inputs are validated with Zod before reaching external services.
- Never executes JAR bytecode or untrusted scripts inside uploaded archives.
- Offline HTML exports escape all dynamic fields; datapack book strings are sanitized.
- Crash logs are redacted before optional user-consented AI review.
- No fabricated reviews, benchmarks, or live verification claims.
