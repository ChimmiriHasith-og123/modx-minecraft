import React from 'react';
import { Code2, Crown, ShieldCheck, Terminal, ArrowRight } from 'lucide-react';
import { COMPATIBILITY_RULES, getCompatibilityDbSchemaDoc } from '../../packages/core/index.ts';
import { CREATOR_PROFILE } from '../data/creator.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { OgMascot } from '../components/OgMascot.tsx';
import { Button } from '../components/UI.tsx';

export const DeveloperPage: React.FC = () => {
  const { setRoute } = useWorkspace();
  const schemaDoc = getCompatibilityDbSchemaDoc();

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Developer Center</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          MODX Core SDK, CLI commands, reproducible lockfile format, and open-source compatibility rules database.
        </p>
      </div>

      {/* Developers Section */}
      <section className="relative overflow-hidden rounded-xl border border-[#A56AEF]/30 bg-gradient-to-br from-[#171222] via-[#13101B] to-[#111518] p-5 sm:p-6 text-[#F5F1FA]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-[#A56AEF]/18 blur-3xl"
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="shrink-0 mx-auto sm:mx-0">
            <OgMascot
              expression="cool"
              animation="idle"
              variant="bust"
              size={96}
              interactive
              showRing
              showSparkles={false}
              forceShow
            />
          </div>
          <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F6CA66]">
              <Crown className="w-3.5 h-3.5" />
              <span>Developers · Creator &amp; Lead Developer</span>
            </div>
            <h2 className="text-xl font-bold text-white">
              {CREATOR_PROFILE.fullName}{' '}
              <span className="text-sm font-medium text-[#C69AF9]">({CREATOR_PROFILE.handle})</span>
            </h2>
            <p className="text-xs text-[#D6CBE6] leading-relaxed max-w-2xl">
              {CREATOR_PROFILE.bio} Projects include MODX, Build A Laptop Empire, Greenfield ISP Simulator, and Unreal Engine experiments.
            </p>
            <div className="pt-1">
              <Button
                size="sm"
                variant="secondary"
                className="!bg-[#20182E] !border-[#A56AEF]/45 !text-[#E8D5FF] hover:!bg-[#2C2040]"
                onClick={() => setRoute('creator')}
              >
                View Creator Profile
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* SDK Example */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
          <Code2 className="w-4 h-4 text-[var(--accent)]" />
          @modx/core SDK
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Located in <code className="font-mono text-[var(--text)]">packages/core/</code> with zero dependency on React, Gemini, or browser DOM APIs.
        </p>
        <pre className="p-4 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text-secondary)] overflow-x-auto leading-relaxed">
{`import { ModpackBuilder } from './packages/core/index.ts';

const builder = new ModpackBuilder({
  minecraftVersion: '1.21.1',
  loader: 'fabric',
  allocatedRamMB: 3072,
  provider: yourModrinthAdapter,
});

const pack = builder.createPack('Ember Survival');
const resolved = await builder.resolve(pack);
const lockfile = builder.lockfile({ ...pack, mods: resolved.resolvedMods });
const archive = await builder.exportMrpack({ ...pack, mods: resolved.resolvedMods });`}
        </pre>
      </section>

      {/* CLI */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
          <Terminal className="w-4 h-4 text-[var(--accent)]" />
          CLI usage
        </h2>
        <pre className="p-4 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text-secondary)] overflow-x-auto leading-relaxed">
{`npx tsx packages/core/cli.ts search sodium
npx tsx packages/core/cli.ts diagnose latest.log
npx tsx packages/core/cli.ts validate my-pack.modx.lock.json`}
        </pre>
      </section>

      {/* Multi-Provider & Guide Bundle APIs */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <h2 className="text-base font-semibold text-[var(--text)]">Unified Provider & Guide Endpoints</h2>
        <pre className="p-4 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text-secondary)] overflow-x-auto leading-relaxed">
{`GET  /api/providers/status
GET  /api/unified/search?query=sodium&provider=all&limit=24
GET  /api/curseforge/search?query=create&loader=neoforge&gameVersion=1.21.1
GET  /api/curseforge/mod/:id
GET  /api/curseforge/mod/:id/files
POST /api/ai/guide-assistant   # Grounded Q&A strictly on installed mods

# Environment variable (server-side only, never exposed to client):
CURSEFORGE_API_KEY="your-curseforge-studios-api-key"`}
        </pre>
        <p className="text-xs text-[var(--text-muted)]">
          Portable guides export using <code className="font-mono text-[var(--text)]">modx.guide.json</code> schema v1.0.0 with Zod validation, HTML-escaped offline exports, and vanilla datapack generation. Native in-game Companion JAR integration requires a separate Gradle/Java toolchain.
        </p>
      </section>

      {/* Compatibility Database Viewer */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
            Community compatibility rules ({schemaDoc.totalRules})
          </h2>
          <span className="text-xs text-[var(--text-muted)] font-mono">
            Schema v{schemaDoc.schemaVersion}
          </span>
        </div>
        <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg)]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                <th className="py-2.5 px-3 font-medium">Rule</th>
                <th className="py-2.5 px-3 font-medium">Projects</th>
                <th className="py-2.5 px-3 font-medium">Type</th>
                <th className="py-2.5 px-3 font-medium">Verification</th>
                <th className="py-2.5 px-3 font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {COMPATIBILITY_RULES.map((rule) => (
                <tr key={rule.id}>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-[var(--text)]">{rule.title}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{rule.suggestedResolution}</div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[var(--text-secondary)]">{rule.projects.join(', ')}</td>
                  <td className="py-2.5 px-3 text-[var(--text-secondary)]">{rule.conflictType}</td>
                  <td className="py-2.5 px-3 text-[var(--text-secondary)]">{rule.verificationStatus}</td>
                  <td className="py-2.5 px-3 text-[var(--text-muted)]">{rule.evidenceSource}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
