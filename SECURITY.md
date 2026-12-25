# Security Policy & Architecture Safeguards

## Core Protections
- **Server-side API keys**: `GEMINI_API_KEY` stays strictly inside server-side `process.env` in `server.ts` and is never exposed in client bundles or browser UI.
- **No arbitrary external fetching**: Backend provider routes strictly target `https://api.modrinth.com/v2` with validated path segments and Zod query schemas.
- **Safe archive & JAR inspection**: `packages/core/importers.ts` enforces file size limits (50 MB), entry count limits (2,500), metadata read caps (512 KB), and path traversal rejection. Imported JAR code is never executed.
- **Safe Markdown rendering**: Project descriptions render via `react-markdown` without raw HTML injection; links and images are validated against `http:` / `https:` schemes only.
- **Crash log privacy**: `redactSensitiveLogData` strips usernames, user home paths, IPv4 addresses, emails, JWTs, and access tokens before any optional consent-gated AI diagnosis call.
- **No authentication bypass or unauthorized redistribution**: MODX does not store Minecraft credentials, bypass authentication, or rehost mod JAR files.
