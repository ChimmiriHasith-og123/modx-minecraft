# Contributing to MODX

Thank you for helping improve MODX — an open-source Minecraft Java Edition modding platform.

## Getting Started

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and optionally configure:
   - `GEMINI_API_KEY` (optional — enables AI Builder, Doctor AI review, and Guide Assistant)
   - `CURSEFORGE_API_KEY` (optional — enables live CurseForge v1 API queries alongside Modrinth)
   All core catalog browsing, deterministic dependency resolution, crash diagnosis, optimization advice, and `.mrpack` exports work without either key.
3. Run the development server:
   ```bash
   npm run dev
   ```

## Verification Checklist

Before opening a pull request, run:

```bash
npm test
npm run lint
npm run build
```

## Guidelines

- Keep `packages/core/` framework-agnostic (zero React, DOM, or AI SDK imports).
- Never fabricate API data, reviews, download counts, FPS benchmarks, or compatibility claims.
- Keep all external provider API keys strictly server-side (`server.ts`). Never expose secrets or create API-key input forms in client UI.
- Preserve existing security protections: Zod request validation, safe archive extraction limits, path traversal rejection, HTML escaping on offline exports, and log redaction prior to optional AI calls.
- Respect reduced motion preferences and keep interface sound effects opt-in (disabled by default).
