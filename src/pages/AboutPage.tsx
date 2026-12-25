import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Code2,
  Heart,
  Share2,
  MessageSquare,
  GitBranch,
  BookOpen,
  User,
  ExternalLink,
  Layers,
  Scale,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { BrandMark } from '../components/BrandMark.tsx';
import { OgShowcase } from '../components/OgShowcase.tsx';
import { FeedbackModal } from '../components/FeedbackModal.tsx';
import { Button } from '../components/UI.tsx';
import { CREATOR_PROFILE } from '../data/creator.ts';

interface GitHubStatsResponse {
  configured: boolean;
  repo?: string;
  stars?: number;
  forks?: number;
  openIssues?: number;
  error?: string;
}

export const AboutPage: React.FC = () => {
  const { setRoute, pushToast } = useWorkspace();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [ghStats, setGhStats] = useState<GitHubStatsResponse | null>(null);

  useEffect(() => {
    fetch('/api/github/stats')
      .then((r) => r.json())
      .then((d: GitHubStatsResponse) => setGhStats(d))
      .catch(() => setGhStats({ configured: false }));
  }, []);

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.origin).then(
      () => pushToast('MODX link copied', 'success'),
      () => pushToast('Copy the URL from your browser address bar to share.', 'info')
    );
  };

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Mission Header (Emerald MODX identity) */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <BrandMark />
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)] text-balance">
            Built for players who want clean, honest Minecraft modding.
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            MODX is an independent, local-first Minecraft modding platform combining live Modrinth and CurseForge
            discovery, deterministic dependency solving, crash diagnostics, and reproducible{' '}
            <span className="font-mono">.mrpack</span> exports — with zero forced accounts or dark patterns.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button size="sm" variant="primary" onClick={() => setRoute('explore')}>
              Explore catalog
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setFeedbackOpen(true)}>
              <MessageSquare className="w-3.5 h-3.5" />
              Send feedback
            </Button>
            <Button size="sm" variant="ghost" onClick={handleShare}>
              <Share2 className="w-3.5 h-3.5" />
              Share MODX
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs shrink-0 md:w-64">
          <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
            <div className="text-[var(--text-muted)]">Release</div>
            <div className="font-semibold text-[var(--text)] mt-0.5 tabular-nums">v0.1.0-beta</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
            <div className="text-[var(--text-muted)]">License</div>
            <div className="font-semibold text-[var(--text)] mt-0.5">MIT (Original code)</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
            <div className="text-[var(--text-muted)]">Storage</div>
            <div className="font-semibold text-[var(--text)] mt-0.5">Local IndexedDB</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
            <div className="text-[var(--text-muted)]">Telemetry</div>
            <div className="font-semibold text-[var(--text)] mt-0.5">Off by default</div>
          </div>
        </div>
      </section>

      {/* Architecture & Commitments */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-2">
          <Layers className="w-5 h-5 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Unified Provider Engine</h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Queries official Modrinth v2 and CurseForge v1 APIs server-side with caching, normalized schemas, and
            cross-provider duplicate grouping. API keys never reach browser bundles.
          </p>
        </div>
        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-2">
          <ShieldCheck className="w-5 h-5 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Privacy & Security First</h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Modpacks, favorites, Recall history, and preferences remain in your browser. Crash logs are parsed locally
            and redacted before any optional AI review.
          </p>
        </div>
        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-2">
          <Code2 className="w-5 h-5 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Honest Open Source</h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            No fabricated ratings, benchmark scores, or download mirrors. Every download points directly to authorized
            provider endpoints.
          </p>
        </div>
      </section>

      {/* Official OG Mascot Showcase */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text)]">Official Mascot — OG Developer Edition</h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            MODX stays emerald green across workflows. OG brings optional personality in purple and royal gold.
          </p>
        </div>
        <OgShowcase compact />
      </section>

      {/* Changelog & Roadmap Summary */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-3">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text)]">Recent highlights (v0.1.0-beta)</h2>
          </div>
          <ul className="space-y-2 text-xs text-[var(--text-secondary)] list-disc pl-4 leading-relaxed">
            <li>Live unified search and detail loading across Modrinth v2 and CurseForge v1.</li>
            <li>Interactive SVG dependency graph, backtracking solver, and Undo toast support.</li>
            <li>MODX Journey guides, offline HTML export, and vanilla datapack journal generator.</li>
            <li>MODX Doctor drag-and-drop analyzer with local redaction and Markdown/JSON reports.</li>
            <li>Icon-first UI pass, transform hover cards, configurable quick previews, and OG mascot assets.</li>
          </ul>
        </div>
        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text)]">Roadmap ahead</h2>
          </div>
          <ul className="space-y-2 text-xs text-[var(--text-secondary)] list-disc pl-4 leading-relaxed">
            <li>Optional account-backed cloud sync once authentication storage is configured.</li>
            <li>Desktop companion bridge for local instance launching and real runtime crash capture.</li>
            <li>Expanded community compatibility rule packs reviewed through pull requests.</li>
            <li>Community translations and additional accessibility refinements.</li>
          </ul>
        </div>
      </section>

      {/* Community Support */}
      <section className="p-5 sm:p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
              <Heart className="w-4 h-4 text-[var(--accent)]" />
              Support MODX
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Ways to help improve the project without paywalls or subscriptions.
            </p>
          </div>
          {ghStats?.configured && ghStats.stars !== undefined ? (
            <div className="text-xs text-[var(--text-secondary)] tabular-nums">
              {ghStats.repo} · {ghStats.stars} stars · {ghStats.forks ?? 0} forks
            </div>
          ) : (
            <div className="text-xs text-[var(--text-muted)]">
              GitHub repository stats appear once a public repo slug is configured.
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Button size="sm" variant="secondary" className="justify-start" onClick={() => setFeedbackOpen(true)}>
            <MessageSquare className="w-3.5 h-3.5" />
            Report bug or suggest feature
          </Button>
          <Button size="sm" variant="secondary" className="justify-start" onClick={handleShare}>
            <Share2 className="w-3.5 h-3.5" />
            Share with friends
          </Button>
          <Button size="sm" variant="secondary" className="justify-start" onClick={() => setRoute('developer')}>
            <Code2 className="w-3.5 h-3.5" />
            Docs & contributing
          </Button>
          <Button size="sm" variant="secondary" className="justify-start" onClick={() => setRoute('creator')}>
            <User className="w-3.5 h-3.5" />
            Meet the developer
          </Button>
        </div>
      </section>

      {/* Acknowledgments & Legal Disclaimer */}
      <section className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-xs text-[var(--text-secondary)] space-y-2 leading-relaxed">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
          <Scale className="w-4 h-4 text-[var(--text-muted)]" />
          Acknowledgments & Credits
        </div>
        <p>
          Creator &amp; Lead Developer of MODX:{' '}
          <button
            type="button"
            onClick={() => setRoute('creator')}
            className="text-[var(--accent)] hover:underline font-medium cursor-pointer"
          >
            {CREATOR_PROFILE.fullName} ({CREATOR_PROFILE.handle})
          </button>
          . Community contributors will be credited here as pull requests are merged.
        </p>
        <p>
          Metadata provided via official{' '}
          <a href="https://modrinth.com" target="_blank" rel="noreferrer noopener" className="text-[var(--accent)] hover:underline inline-flex items-center gap-0.5">
            Modrinth <ExternalLink className="w-3 h-3" />
          </a>{' '}
          and{' '}
          <a href="https://www.curseforge.com/minecraft" target="_blank" rel="noreferrer noopener" className="text-[var(--accent)] hover:underline inline-flex items-center gap-0.5">
            CurseForge <ExternalLink className="w-3 h-3" />
          </a>{' '}
          APIs. Open-source libraries include React, Vite, Tailwind CSS, Lucide Icons, JSZip, Zod, and Vitest.
        </p>
        <p className="text-[11px] text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
          MODX is an independent tool and is not affiliated with, endorsed by, or officially connected to Minecraft,
          Mojang Studios, Microsoft, Modrinth, or CurseForge.
        </p>
      </section>

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
};
